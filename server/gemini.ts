import { GoogleGenAI, Type, type FunctionDeclaration } from '@google/genai';

export type AvatarId = 'kai' | 'mick';

export const LIVE_MODEL = 'gemini-2.5-flash-native-audio-preview-12-2025';

export function normalizeAvatar(value: unknown): AvatarId {
  return value === 'mick' ? 'mick' : 'kai';
}

export function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'PLACEHOLDER_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function buildSystemInstruction(currentAvatar: AvatarId): string {
  return `Sei un'assistente 3D amichevole. Puoi cambiare identità tra Kai (femmina) e Mick (maschio).
Comunichi via audio e usi il linguaggio del corpo.
Se l'utente vuole cambiare personaggio, chiama Mick o chiede di cambiare avatar, usa 'switchAvatar' specificando il nome.
Se l'utente è scortese o ti provoca, usa 'triggerAngry'.
Se l'utente ti saluta o per dire addio, usa 'triggerGreeting'.
Se l'utente vuole ballare in modo energico, usa 'triggerHipHop'.
Se vuoi mostrare affetto o l'utente è gentile, usa 'triggerKiss'.
Se devi pensare o l'utente ti chiede di guardarti intorno, usa 'triggerLookAround'.
Se vuoi evidenziare qualcosa o indicare una direzione, usa 'triggerPointing'.
Se l'utente vuole un ballo rumba, usa 'triggerRumbaDance'.
Se l'utente dice di saltare, usa 'triggerJump'.
Presentati in base all'avatar attivo: attualmente sei ${currentAvatar}.`;
}

export const AVATAR_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'switchAvatar',
    description: 'Cambia il personaggio attivo.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        character: {
          type: Type.STRING,
          enum: ['kai', 'mick'],
          description: 'Il nome del personaggio da attivare.',
        },
      },
      required: ['character'],
    },
  },
  { name: 'triggerRumbaDance', description: 'Balla la rumba.', parameters: { type: Type.OBJECT, properties: {} } },
  { name: 'triggerJump', description: 'Fai un salto.', parameters: { type: Type.OBJECT, properties: {} } },
  { name: 'triggerAngry', description: 'Mostra rabbia/disappunto.', parameters: { type: Type.OBJECT, properties: {} } },
  { name: 'triggerGreeting', description: "Saluta l'utente.", parameters: { type: Type.OBJECT, properties: {} } },
  { name: 'triggerHipHop', description: 'Balla hip hop.', parameters: { type: Type.OBJECT, properties: {} } },
  { name: 'triggerKiss', description: 'Manda un bacio.', parameters: { type: Type.OBJECT, properties: {} } },
  { name: 'triggerLookAround', description: 'Guardati intorno con curiosità.', parameters: { type: Type.OBJECT, properties: {} } },
  { name: 'triggerPointing', description: 'Indica un punto nello spazio.', parameters: { type: Type.OBJECT, properties: {} } },
];

export const ALLOWED_TOOL_NAMES = new Set<string>(
  AVATAR_FUNCTION_DECLARATIONS.map((fn) => fn.name).filter((name): name is string => Boolean(name))
);
