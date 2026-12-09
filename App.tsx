
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, MessageSquare, Terminal, RefreshCcw, Power, Volume2, UserCircle2 } from 'lucide-react';
import Scene from './components/Scene';
import { decode, decodeAudioData, createPcmBlob } from './utils/audio-helpers';
import { Message, ConnectionStatus } from './types';
import { AVATARS } from './constants';

interface LiveFunctionCall {
  id?: string;
  name?: string;
  args?: Record<string, unknown>;
}

interface ServerLiveEvent {
  type: 'ready' | 'toolCall' | 'audio' | 'outputTranscription' | 'inputTranscription' | 'turnComplete' | 'interrupted' | 'error' | 'closed';
  functionCalls?: LiveFunctionCall[];
  data?: string;
  text?: string;
  message?: string;
}

const App: React.FC = () => {
  const [status, setStatus] = useState<ConnectionStatus>(ConnectionStatus.DISCONNECTED);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  
  // Character State
  const [currentAvatar, setCurrentAvatar] = useState<'kai' | 'mick'>('kai');
  
  // Animation States
  const [isRumbaCommanded, setIsRumbaCommanded] = useState(false);
  const [isJumpCommanded, setIsJumpCommanded] = useState(false);
  const [isAngryCommanded, setIsAngryCommanded] = useState(false);
  const [isGreetingCommanded, setIsGreetingCommanded] = useState(false);
  const [isHipHopCommanded, setIsHipHopCommanded] = useState(false);
  const [isKissCommanded, setIsKissCommanded] = useState(false);
  const [isLookAroundCommanded, setIsLookAroundCommanded] = useState(false);
  const [isPointingCommanded, setIsPointingCommanded] = useState(false);
  
  const [audioAmplitude, setAudioAmplitude] = useState(0);
  const [lastTranscript, setLastTranscript] = useState('');
  const [userTranscript, setUserTranscript] = useState('');

  const audioCtxRef = useRef<{
    input: AudioContext;
    output: AudioContext;
    inputNode: GainNode;
    outputNode: GainNode;
    sources: Set<AudioBufferSourceNode>;
  } | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const hadErrorRef = useRef(false);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const fullTranscriptRef = useRef({ user: '', model: '' });

  const initAudio = useCallback(async () => {
    if (audioCtxRef.current) {
      if (audioCtxRef.current.input.state === 'suspended') {
        await audioCtxRef.current.input.resume();
      }
      if (audioCtxRef.current.output.state === 'suspended') {
        await audioCtxRef.current.output.resume();
      }
      return audioCtxRef.current;
    }
    const inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
    const outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    const inputNode = inputAudioContext.createGain();
    const outputNode = outputAudioContext.createGain();
    const analyser = outputAudioContext.createAnalyser();
    analyser.fftSize = 256;
    outputNode.connect(analyser);
    outputNode.connect(outputAudioContext.destination);
    analyserRef.current = analyser;
    audioCtxRef.current = {
      input: inputAudioContext,
      output: outputAudioContext,
      inputNode,
      outputNode,
      sources: new Set<AudioBufferSourceNode>(),
    };
    return audioCtxRef.current;
  }, []);

  const cleanupMediaAndAudio = useCallback(() => {
    if (scriptProcessorRef.current) {
      scriptProcessorRef.current.onaudioprocess = null;
      try {
        scriptProcessorRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      scriptProcessorRef.current = null;
    }
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      micSourceRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.sources.forEach((s) => {
        try {
          s.stop();
        } catch {
          // Ignore stop errors
        }
      });
      audioCtxRef.current.sources.clear();
    }
    nextStartTimeRef.current = 0;
    setIsSpeaking(false);
  }, []);

  const connectToGemini = async () => {
    try {
      hadErrorRef.current = false;
      setStatus(ConnectionStatus.CONNECTING);
      const audio = await initAudio();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/api/gemini/live?avatar=${encodeURIComponent(currentAvatar)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      const startAudioStreaming = () => {
        if (scriptProcessorRef.current || !mediaStreamRef.current) return;
        const source = audio.input.createMediaStreamSource(mediaStreamRef.current);
        const scriptProcessor = audio.input.createScriptProcessor(4096, 1, 1);
        scriptProcessor.onaudioprocess = (e) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          const inputData = e.inputBuffer.getChannelData(0);
          const pcmBlob = createPcmBlob(inputData);
          ws.send(JSON.stringify({ type: 'audio', data: pcmBlob }));
        };
        source.connect(scriptProcessor);
        scriptProcessor.connect(audio.input.destination);
        micSourceRef.current = source;
        scriptProcessorRef.current = scriptProcessor;
      };

      ws.onmessage = async (event) => {
        let message: ServerLiveEvent;
        try {
          message = JSON.parse(event.data) as ServerLiveEvent;
        } catch {
          return;
        }

        if (message.type === 'ready') {
          setStatus(ConnectionStatus.CONNECTED);
          startAudioStreaming();
          return;
        }

        if (message.type === 'toolCall' && message.functionCalls) {
          for (const fc of message.functionCalls) {
            if (!fc.name) continue;
            let acknowledged = true;
            let responseText = 'Azione eseguita.';

            switch (fc.name) {
              case 'switchAvatar': {
                const target = fc.args?.character === 'mick' ? 'mick' : 'kai';
                setCurrentAvatar(target);
                responseText = `Avatar cambiato in ${target}.`;
                break;
              }
              case 'triggerRumbaDance':
                setIsRumbaCommanded(true);
                setTimeout(() => setIsRumbaCommanded(false), 8000);
                break;
              case 'triggerJump':
                setIsJumpCommanded(true);
                setTimeout(() => setIsJumpCommanded(false), 2000);
                break;
              case 'triggerAngry':
                setIsAngryCommanded(true);
                setTimeout(() => setIsAngryCommanded(false), 4000);
                break;
              case 'triggerGreeting':
                setIsGreetingCommanded(true);
                setTimeout(() => setIsGreetingCommanded(false), 3000);
                break;
              case 'triggerHipHop':
                setIsHipHopCommanded(true);
                setTimeout(() => setIsHipHopCommanded(false), 10000);
                break;
              case 'triggerKiss':
                setIsKissCommanded(true);
                setTimeout(() => setIsKissCommanded(false), 3000);
                break;
              case 'triggerLookAround':
                setIsLookAroundCommanded(true);
                setTimeout(() => setIsLookAroundCommanded(false), 5000);
                break;
              case 'triggerPointing':
                setIsPointingCommanded(true);
                setTimeout(() => setIsPointingCommanded(false), 3000);
                break;
              default:
                acknowledged = false;
            }

            if (acknowledged && fc.id && ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'toolResponse',
                  functionResponse: {
                    id: fc.id,
                    name: fc.name,
                    response: { result: responseText },
                  },
                })
              );
            }
          }
          return;
        }

        if (message.type === 'audio' && message.data) {
          setIsSpeaking(true);
          const bytes = decode(message.data);
          const buffer = await decodeAudioData(bytes, audio.output, 24000, 1);
          const source = audio.output.createBufferSource();
          source.buffer = buffer;
          source.connect(audio.outputNode);
          const startAt = Math.max(nextStartTimeRef.current, audio.output.currentTime);
          source.start(startAt);
          nextStartTimeRef.current = startAt + buffer.duration;
          audio.sources.add(source);
          source.onended = () => {
            audio.sources.delete(source);
            if (audio.sources.size === 0) setIsSpeaking(false);
          };
          return;
        }

        if (message.type === 'outputTranscription' && message.text) {
          fullTranscriptRef.current.model += message.text;
          setLastTranscript(fullTranscriptRef.current.model);
          return;
        }

        if (message.type === 'inputTranscription' && message.text) {
          fullTranscriptRef.current.user += message.text;
          setUserTranscript(fullTranscriptRef.current.user);
          return;
        }

        if (message.type === 'turnComplete') {
          const finalUser = fullTranscriptRef.current.user;
          const finalModel = fullTranscriptRef.current.model;
          if (finalUser || finalModel) {
            setMessages((prev) => [
              ...prev,
              { role: 'user', text: finalUser || '...', timestamp: Date.now() },
              { role: 'model', text: finalModel || '...', timestamp: Date.now() },
            ]);
          }
          fullTranscriptRef.current = { user: '', model: '' };
          setLastTranscript('');
          setUserTranscript('');
          return;
        }

        if (message.type === 'interrupted') {
          audio.sources.forEach((s) => s.stop());
          audio.sources.clear();
          nextStartTimeRef.current = 0;
          setIsSpeaking(false);
          fullTranscriptRef.current = { user: '', model: '' };
          setLastTranscript('');
          setUserTranscript('');
          return;
        }

        if (message.type === 'error') {
          console.error('Gemini error:', message.message || 'Unknown server error');
          hadErrorRef.current = true;
          cleanupMediaAndAudio();
          setStatus(ConnectionStatus.ERROR);
        }
      };

      ws.onerror = (e) => {
        console.error('WebSocket error:', e);
        hadErrorRef.current = true;
        cleanupMediaAndAudio();
        setStatus(ConnectionStatus.ERROR);
      };

      ws.onclose = () => {
        wsRef.current = null;
        cleanupMediaAndAudio();
        if (!hadErrorRef.current) {
          setStatus(ConnectionStatus.DISCONNECTED);
        }
      };
    } catch (error) {
      console.error('Connection failed:', error);
      cleanupMediaAndAudio();
      setStatus(ConnectionStatus.ERROR);
    }
  };

  const disconnect = useCallback(() => {
    hadErrorRef.current = false;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    cleanupMediaAndAudio();
    setStatus(ConnectionStatus.DISCONNECTED);
  }, [cleanupMediaAndAudio]);

  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      cleanupMediaAndAudio();
    };
  }, [cleanupMediaAndAudio]);

  useEffect(() => {
    let animationFrame: number;
    const updateAmplitude = () => {
      if (analyserRef.current && isSpeaking) {
        const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
        setAudioAmplitude(average / 128);
      } else {
        setAudioAmplitude(0);
      }
      animationFrame = requestAnimationFrame(updateAmplitude);
    };
    updateAmplitude();
    return () => cancelAnimationFrame(animationFrame);
  }, [isSpeaking]);

  return (
    <div className="flex flex-col md:flex-row h-screen w-full bg-slate-900 text-slate-100 overflow-hidden font-sans">
      <div className="relative flex-1 h-2/3 md:h-full">
        <Scene 
          modelUrl={AVATARS[currentAvatar]}
          isSpeaking={isSpeaking} 
          isRumbaCommanded={isRumbaCommanded} 
          isJumpCommanded={isJumpCommanded}
          isAngryCommanded={isAngryCommanded}
          isGreetingCommanded={isGreetingCommanded}
          isHipHopCommanded={isHipHopCommanded}
          isKissCommanded={isKissCommanded}
          isLookAroundCommanded={isLookAroundCommanded}
          isPointingCommanded={isPointingCommanded}
          audioAmplitude={audioAmplitude} 
        />
        
        <div className="absolute top-6 left-6 flex flex-col gap-2">
          <div className="flex items-center gap-4 bg-slate-900/60 backdrop-blur-md px-4 py-2 rounded-full border border-slate-700">
             <div className={`w-3 h-3 rounded-full ${
               status === ConnectionStatus.CONNECTED ? 'bg-green-500 shadow-[0_0_10px_#22c55e]' : 
               status === ConnectionStatus.CONNECTING ? 'bg-yellow-500 animate-pulse' : 
               'bg-red-500'
             }`} />
             <span className="text-sm font-medium uppercase tracking-wider">{status}</span>
          </div>
          <div className="flex items-center gap-2 bg-indigo-900/40 backdrop-blur-md px-4 py-2 rounded-full border border-indigo-700/50">
            <UserCircle2 size={16} className="text-indigo-400" />
            <span className="text-xs font-semibold uppercase">Avatar: {currentAvatar}</span>
          </div>
        </div>

        {(lastTranscript || userTranscript) && (
          <div className="absolute top-24 left-1/2 -translate-x-1/2 w-full max-w-lg px-4 pointer-events-none">
            <div className="bg-black/40 backdrop-blur-sm p-4 rounded-xl border border-white/10 text-center">
              {userTranscript && <p className="text-slate-400 text-sm mb-1 italic">Tu: {userTranscript}</p>}
              {lastTranscript && <p className="text-white text-lg font-medium capitalize">{currentAvatar}: {lastTranscript}</p>}
            </div>
          </div>
        )}

        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3">
          {status === ConnectionStatus.DISCONNECTED || status === ConnectionStatus.ERROR ? (
            <button 
              onClick={connectToGemini}
              className="bg-indigo-600 hover:bg-indigo-500 text-white px-8 py-4 rounded-full font-bold shadow-xl transition-all transform hover:scale-105 flex items-center gap-2"
            >
              <Power size={20} /> Connetti Avatar
            </button>
          ) : (
            <button 
              onClick={disconnect}
              className="bg-red-600 hover:bg-red-500 text-white px-8 py-4 rounded-full font-bold shadow-xl transition-all transform hover:scale-105 flex items-center gap-2"
            >
              <MicOff size={20} /> Disconnetti
            </button>
          )}
        </div>
      </div>

      <div className="w-full md:w-96 bg-slate-800/50 backdrop-blur-lg border-l border-slate-700 flex flex-col h-1/3 md:h-full">
        <div className="p-6 border-b border-slate-700 flex items-center justify-between">
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Terminal size={20} className="text-indigo-400" /> Attività Sessione
          </h2>
          <button onClick={() => setMessages([])} className="text-slate-400 hover:text-white transition-colors">
            <RefreshCcw size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-500 text-center px-4">
              <Volume2 size={48} className="mb-4 opacity-20" />
              <p>Connettiti e interagisci. Puoi chiederle di ballare, saltare o persino cambiare avatar chiamando "Mick"!</p>
            </div>
          ) : (
            messages.map((m, i) => (
              <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div className={`max-w-[85%] p-3 rounded-2xl text-sm ${
                  m.role === 'user' ? 'bg-indigo-600 text-white rounded-tr-none' : 'bg-slate-700 text-slate-100 rounded-tl-none border border-slate-600'
                }`}>
                  {m.text}
                </div>
                <span className="text-[10px] text-slate-500 mt-1 uppercase">
                  {m.role === 'user' ? 'Tu' : currentAvatar} • {new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default App;
