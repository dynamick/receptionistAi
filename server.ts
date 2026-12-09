import http from 'node:http';
import type { Duplex } from 'node:stream';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocketServer, WebSocket, type RawData } from 'ws';
import { Modality, type LiveServerMessage } from '@google/genai';
import {
  AVATAR_FUNCTION_DECLARATIONS,
  ALLOWED_TOOL_NAMES,
  LIVE_MODEL,
  buildSystemInstruction,
  createGeminiClient,
  normalizeAvatar,
} from './server/gemini.ts';

dotenv.config({ path: '.env.local' });
dotenv.config();

interface ClientAudioMessage {
  type: 'audio';
  data: string;
}

interface ClientToolResponseMessage {
  type: 'toolResponse';
  functionResponse: {
    id: string;
    name: string;
    response: {
      result?: unknown;
    };
  };
}

type ClientLiveMessage = ClientAudioMessage | ClientToolResponseMessage;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');
const PORT = Number(process.env.PORT) || 3000;

const MAX_WS_PAYLOAD_BYTES = 128 * 1024;
const MAX_AUDIO_CHUNK_CHARS = 65536;
const MAX_TOOL_ID_CHARS = 128;
const MAX_TOOL_RESULT_CHARS = 500;
const BASE64_PATTERN = /^[A-Za-z0-9+/=]+$/;

const RATE_LIMIT_WINDOW_MS = 60_000;
const MAX_CONNECTIONS_PER_IP_PER_WINDOW = 15;
const MAX_CONCURRENT_SESSIONS_PER_IP = 2;
const MAX_GLOBAL_CONCURRENT_SESSIONS = 20;
const SESSION_IDLE_TIMEOUT_MS = 5 * 60_000;
const SESSION_MAX_DURATION_MS = 30 * 60_000;

const ipConnectionTimestamps = new Map<string, number[]>();
const activeSessionsByIp = new Map<string, number>();
let globalActiveSessions = 0;

function getClientIp(request: http.IncomingMessage): string {
  const forwarded = request.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return request.socket.remoteAddress || 'unknown';
}

function getAllowedHosts(request: http.IncomingMessage): Set<string> {
  const allowed = new Set<string>();
  const hostHeader = request.headers.host;
  if (typeof hostHeader === 'string' && hostHeader.trim()) {
    allowed.add(hostHeader.trim().toLowerCase());
  }
  const forwardedHost = request.headers['x-forwarded-host'];
  if (typeof forwardedHost === 'string' && forwardedHost.trim()) {
    const first = forwardedHost.split(',')[0].trim().toLowerCase();
    if (first) allowed.add(first);
  }
  return allowed;
}

function isAllowedOrigin(request: http.IncomingMessage): boolean {
  const originHeader = request.headers.origin;
  if (typeof originHeader !== 'string' || originHeader.trim().length === 0) {
    return false;
  }
  try {
    const parsedOrigin = new URL(originHeader);
    if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
      return false;
    }
    const allowedHosts = getAllowedHosts(request);
    return allowedHosts.has(parsedOrigin.host.toLowerCase());
  } catch {
    return false;
  }
}

function checkRateLimit(clientIp: string): boolean {
  const now = Date.now();
  const timestamps = (ipConnectionTimestamps.get(clientIp) ?? []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= MAX_CONNECTIONS_PER_IP_PER_WINDOW) {
    ipConnectionTimestamps.set(clientIp, timestamps);
    return false;
  }
  timestamps.push(now);
  ipConnectionTimestamps.set(clientIp, timestamps);
  if (ipConnectionTimestamps.size > 5000) {
    for (const [ip, list] of ipConnectionTimestamps.entries()) {
      const fresh = list.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (fresh.length === 0) {
        ipConnectionTimestamps.delete(ip);
      } else {
        ipConnectionTimestamps.set(ip, fresh);
      }
    }
  }
  return true;
}

function rejectUpgrade(socket: Duplex, statusCode: number, reason: string) {
  socket.write(
    `HTTP/1.1 ${statusCode} ${reason}\r\nConnection: close\r\nContent-Type: text/plain\r\nContent-Length: ${reason.length}\r\n\r\n${reason}`
  );
  socket.destroy();
}

function sanitizeErrorForLog(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/([?&]key=)[^&\s]+/gi, '$1[REDACTED]');
}

function toSafeClientError(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return 'Server API key is not configured.';
  }
  return 'Live session encountered an error. Please try again.';
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const isTsx = process.execArgv.some((arg) => arg.includes('tsx'));
  const isDev =
    process.env.NODE_ENV === 'development' ||
    (process.env.NODE_ENV !== 'production' && (isTsx || !fs.existsSync(path.join(distDir, 'index.html'))));

  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) {
        res.sendFile(path.join(distDir, 'index.html'));
        return;
      }
      next();
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_WS_PAYLOAD_BYTES,
  });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (reqUrl.pathname !== '/api/gemini/live') {
        return;
      }

      if (!isAllowedOrigin(request)) {
        rejectUpgrade(socket, 403, 'Forbidden');
        return;
      }

      const clientIp = getClientIp(request);
      if (!checkRateLimit(clientIp)) {
        rejectUpgrade(socket, 429, 'Too Many Requests');
        return;
      }

      const ipSessions = activeSessionsByIp.get(clientIp) ?? 0;
      if (ipSessions >= MAX_CONCURRENT_SESSIONS_PER_IP || globalActiveSessions >= MAX_GLOBAL_CONCURRENT_SESSIONS) {
        rejectUpgrade(socket, 429, 'Too Many Active Sessions');
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, request: http.IncomingMessage) => {
    const clientIp = getClientIp(request);
    const reqUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
    const avatar = normalizeAvatar(reqUrl.searchParams.get('avatar'));

    globalActiveSessions += 1;
    activeSessionsByIp.set(clientIp, (activeSessionsByIp.get(clientIp) ?? 0) + 1);

    let isClosed = false;
    let liveSession: Awaited<ReturnType<ReturnType<typeof createGeminiClient>['live']['connect']>> | null = null;
    const pendingClientMessages: ClientLiveMessage[] = [];

    const sendToClient = (payload: Record<string, unknown>) => {
      if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    let idleTimer: NodeJS.Timeout | null = null;
    let maxDurationTimer: NodeJS.Timeout | null = null;

    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        sendToClient({ type: 'error', message: 'Session closed due to inactivity.' });
        closeAll();
      }, SESSION_IDLE_TIMEOUT_MS);
    };

    const closeAll = () => {
      if (isClosed) return;
      isClosed = true;

      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      if (maxDurationTimer) {
        clearTimeout(maxDurationTimer);
        maxDurationTimer = null;
      }

      globalActiveSessions = Math.max(0, globalActiveSessions - 1);
      const remaining = (activeSessionsByIp.get(clientIp) ?? 1) - 1;
      if (remaining <= 0) {
        activeSessionsByIp.delete(clientIp);
      } else {
        activeSessionsByIp.set(clientIp, remaining);
      }

      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore errors during session teardown
        }
        liveSession = null;
      }
      if (clientWs.readyState === WebSocket.OPEN || clientWs.readyState === WebSocket.CONNECTING) {
        clientWs.close();
      }
    };

    resetIdleTimer();
    maxDurationTimer = setTimeout(() => {
      sendToClient({ type: 'error', message: 'Maximum session duration reached.' });
      closeAll();
    }, SESSION_MAX_DURATION_MS);

    const forwardClientMessage = (msg: ClientLiveMessage) => {
      if (!liveSession || isClosed) return;

      if (
        msg.type === 'audio' &&
        typeof msg.data === 'string' &&
        msg.data.length > 0 &&
        msg.data.length <= MAX_AUDIO_CHUNK_CHARS &&
        BASE64_PATTERN.test(msg.data)
      ) {
        resetIdleTimer();
        liveSession.sendRealtimeInput({
          audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
        });
      } else if (
        msg.type === 'toolResponse' &&
        msg.functionResponse &&
        typeof msg.functionResponse.id === 'string' &&
        msg.functionResponse.id.length > 0 &&
        msg.functionResponse.id.length <= MAX_TOOL_ID_CHARS &&
        typeof msg.functionResponse.name === 'string' &&
        ALLOWED_TOOL_NAMES.has(msg.functionResponse.name) &&
        msg.functionResponse.response &&
        typeof msg.functionResponse.response === 'object' &&
        !Array.isArray(msg.functionResponse.response) &&
        typeof msg.functionResponse.response.result === 'string'
      ) {
        resetIdleTimer();
        liveSession.sendToolResponse({
          functionResponses: {
            id: msg.functionResponse.id,
            name: msg.functionResponse.name,
            response: {
              result: msg.functionResponse.response.result.slice(0, MAX_TOOL_RESULT_CHARS),
            },
          },
        });
      }
    };

    clientWs.on('message', (raw: RawData) => {
      if (isClosed) return;
      try {
        const parsed = JSON.parse(raw.toString()) as ClientLiveMessage;
        if (!parsed || typeof parsed !== 'object') return;
        if (liveSession) {
          forwardClientMessage(parsed);
        } else if (pendingClientMessages.length < 100) {
          pendingClientMessages.push(parsed);
        }
      } catch {
        // Ignore malformed client payloads
      }
    });

    clientWs.on('close', closeAll);
    clientWs.on('error', closeAll);

    try {
      const ai = createGeminiClient();
      const session = await ai.live.connect({
        model: LIVE_MODEL,
        callbacks: {
          onopen: () => {
            sendToClient({ type: 'ready' });
          },
          onmessage: (message: LiveServerMessage) => {
            if (isClosed) return;
            resetIdleTimer();

            if (message.toolCall?.functionCalls?.length) {
              sendToClient({
                type: 'toolCall',
                functionCalls: message.toolCall.functionCalls,
              });
            }

            const parts = message.serverContent?.modelTurn?.parts ?? [];
            for (const part of parts) {
              if (part.inlineData?.data) {
                sendToClient({
                  type: 'audio',
                  data: part.inlineData.data,
                });
              }
            }

            if (message.serverContent?.outputTranscription?.text) {
              sendToClient({
                type: 'outputTranscription',
                text: message.serverContent.outputTranscription.text,
              });
            }

            if (message.serverContent?.inputTranscription?.text) {
              sendToClient({
                type: 'inputTranscription',
                text: message.serverContent.inputTranscription.text,
              });
            }

            if (message.serverContent?.turnComplete) {
              sendToClient({ type: 'turnComplete' });
            }

            if (message.serverContent?.interrupted) {
              sendToClient({ type: 'interrupted' });
            }
          },
          onerror: (err: unknown) => {
            console.error('Gemini Live error:', sanitizeErrorForLog(err));
            sendToClient({ type: 'error', message: toSafeClientError(err) });
            closeAll();
          },
          onclose: () => {
            sendToClient({ type: 'closed' });
            closeAll();
          },
        },
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: buildSystemInstruction(avatar),
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
          },
          tools: [{ functionDeclarations: AVATAR_FUNCTION_DECLARATIONS }],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      });

      if (isClosed) {
        try {
          session.close();
        } catch {
          // Ignore errors during session teardown
        }
        return;
      }

      liveSession = session;
      while (pendingClientMessages.length > 0) {
        const queued = pendingClientMessages.shift();
        if (queued) forwardClientMessage(queued);
      }
    } catch (err) {
      console.error('Gemini Live setup failed:', sanitizeErrorForLog(err));
      sendToClient({ type: 'error', message: toSafeClientError(err) });
      closeAll();
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', sanitizeErrorForLog(err));
  process.exit(1);
});
