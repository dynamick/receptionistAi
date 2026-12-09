<p align="center">
  <img src="public/assets/aistudio/Gemini_Generated_Image_ux22yaux22yaux22__1__c3ff47af.jpeg" alt="Receptionist AI Logo" width="280" />
</p>

<h1 align="center">Receptionist AI</h1>

<p align="center">
  <strong>Assistente vocale 3D interattivo in tempo reale alimentato da Gemini Live API, React Three Fiber e modelli Ready Player Me.</strong>
</p>

<p align="center">
  <a href="https://receptionist-ai.ai.studio/">
    <strong>Prova la Demo Live &rarr; https://receptionist-ai.ai.studio/</strong>
  </a>
</p>

---

## Demo Live

L'applicazione è pubblicata e immediatamente utilizzabile al seguente indirizzo:

**[https://receptionist-ai.ai.studio/](https://receptionist-ai.ai.studio/)**

> **Nota:** per interagire a voce con l'avatar è necessario consentire l'accesso al microfono nel browser.

---

## Descrizione del progetto

**Receptionist AI** è un'applicazione web full-stack che unisce grafica 3D interattiva nel browser e conversazione vocale naturale a bassa latenza tramite **Gemini Live API**.

L'utente può parlare direttamente con un avatar 3D realistico — **Kai** (personaggio predefinito) oppure **Mick** — ricevendo risposte vocali naturali in tempo reale, accompagnate da **lip-sync automatico**, battito di ciglia, regia dinamica della telecamera e **linguaggio del corpo guidato dall'intelligenza artificiale**. Grazie al *Function Calling* nativo di Gemini Live, l'assistente interpreta il contesto della conversazione ed esegue spontaneamente animazioni dedicate (salutare, indicare, ballare, saltare, guardarsi intorno, esprimere disappunto o mandare un bacio) oppure cambia identità passando da un avatar all'altro su richiesta vocale.

L'intera comunicazione con le API di Gemini è gestita lato server tramite un **proxy WebSocket sicuro**, evitando l'esposizione delle chiavi API nel client.

---

## Scopo

Il progetto nasce con l'obiettivo di:

- **Offrire un'accoglienza digitale naturale e coinvolgente**, superando i limiti dei tradizionali chatbot testuali attraverso voce, presenza visiva ed espressività corporea.
- **Fornire una base pronta per chioschi e reception interattive** in uffici, edifici pubblici, showroom, fiere ed eventi, dove i visitatori possono avviare una conversazione immediata con un assistente virtuale.
- **Dimostrare un'architettura production-ready** per l'integrazione di Gemini Live API (audio nativo bidirezionale + function calling) in un'app web 3D sicura e scalabile.

---

## Funzionalità principali

- **Conversazione vocale bidirezionale in tempo reale**: streaming audio continuo (microfono &rarr; server &rarr; Gemini Live &rarr; risposta audio) con gestione automatica delle interruzioni (*barge-in*).
- **Due avatar 3D intercambiabili**: **Kai** e **Mick**, selezionabili dinamicamente tramite comando vocale.
- **Animazioni e linguaggio del corpo AI-driven**: 10 clip di animazione (idle, parlato, saluto, rumba, hip-hop, salto, rabbia, bacio, guardarsi intorno, indicare) orchestrate tramite *Function Calling* e transizioni morbide.
- **Lip-sync e micro-espressioni facciali**: sincronizzazione labiale reattiva basata sull'analisi delle frequenze audio in tempo reale e battito di ciglia procedurale.
- **Camera dinamica**: passaggio fluido da un'inquadratura a mezzo busto (in attesa) a un primo piano ravvicinato sul volto mentre l'avatar parla, con supporto `OrbitControls`.
- **Trascrizione live e storico della sessione**: sottotitoli in sovrimpressione durante il dialogo e pannello laterale **Attività Sessione** con cronologia dei turni e pulsante di reset.
- **Sicurezza server-side**: protezione della `GEMINI_API_KEY`, controllo same-origin sui WebSocket, rate limiting, limiti di sessioni concorrenti, timeout automatici e validazione rigorosa dei payload.

---

## Come si usa

### 1. Utilizzo dalla Demo Online

1. Apri **[https://receptionist-ai.ai.studio/](https://receptionist-ai.ai.studio/)**.
2. Attendi il caricamento della scena 3D dell'avatar.
3. Clicca su **Connetti Avatar** nella parte inferiore dello schermo e autorizza l'uso del microfono.
4. Quando l'indicatore di stato diventa **CONNECTED** (verde), inizia a parlare naturalmente in italiano.
5. Puoi provare comandi vocali come:
   - *"Ciao, presentati!"* (attiva il saluto)
   - *"Fammi vedere un ballo rumba"* oppure *"Balla hip-hop"*
   - *"Fai un salto"* / *"Guardati intorno"* / *"Indica qualcosa"*
   - *"Chiama Mick"* o *"Vorrei parlare con Kai"* (cambia l'avatar 3D in tempo reale)
6. Clicca su **Disconnetti** per terminare la sessione e rilasciare il microfono.

### 2. Installazione e avvio in locale

#### Prerequisiti

- **Node.js** 18+ (consigliato Node.js 20+)
- **npm**
- Una chiave API valida di Google Gemini (`GEMINI_API_KEY`)
- Un browser moderno con microfono abilitato

#### Configurazione

1. Clona il repository e installa le dipendenze:
   ```bash
   git clone <URL_DEL_REPOSITORY>
   cd receptionist-ai
   npm install
   ```

2. Crea il file `.env.local` partendo dal template `.env.example`:
   ```bash
   cp .env.example .env.local
   ```
   Apri `.env.local` e inserisci la tua chiave API:
   ```env
   GEMINI_API_KEY=la_tua_chiave_api_gemini
   ```

3. Avvia il server in modalità sviluppo (Express + WebSocket + Vite middleware sulla porta `3000`):
   ```bash
   npm run dev
   ```
   L'applicazione sarà raggiungibile all'indirizzo `http://localhost:3000`.

#### Build e avvio in produzione

```bash
npm run build
npm start
```

> È possibile cambiare la porta impostando la variabile d'ambiente `PORT` (default: `3000`).

#### Script disponibili

| Comando | Descrizione |
| --- | --- |
| `npm run dev` | Avvia server Express + Vite middleware in sviluppo tramite `tsx server.ts` |
| `npm run build` | Compila il bundle frontend di produzione in `dist/` |
| `npm start` | Avvia il server Node.js in produzione servendo `dist/` e il proxy WebSocket |
| `npm run lint` | Esegue il controllo dei tipi TypeScript (`tsc --noEmit`) |

---

## Note tecniche

### Stack tecnologico

- **Frontend**: React 19, TypeScript, Vite 6, Three.js, React Three Fiber (`@react-three/fiber`), Drei (`@react-three/drei`), Lucide React, Tailwind CSS.
- **Backend**: Node.js, Express 5, `ws` (WebSocketServer), `@google/genai`, `dotenv`, `tsx`.
- **Modello AI**: `gemini-2.5-flash-native-audio-preview-12-2025` (Gemini Live API) con voce preconfigurata `Kore`, `Modality.AUDIO`, trascrizione audio input/output e *Function Calling*.

### Architettura della pipeline audio e WebSocket

```text
Browser (Web Audio API 16 kHz PCM Base64)
        │
        ▼  WebSocket (/api/gemini/live?avatar=kai|mick)
Server Express + ws (server.ts / server/gemini.ts)
        │
        ▼  @google/genai Live Session (GEMINI_API_KEY lato server)
Gemini Live API (Audio 24 kHz PCM + Trascrizioni + Tool Calls)
        │
        ▼
Browser (Playback AudioContext 24 kHz + AnalyserNode Lip-Sync + Animazioni 3D)
```

- **Input audio**: il client cattura il microfono tramite `AudioContext` a **16 kHz**, converte i campioni `Float32Array` in PCM Int16 codificato Base64 (`utils/audio-helpers.ts`) e li trasmette via WebSocket come eventi `{ type: "audio", data }`.
- **Output audio**: il server inoltra i pacchetti audio restituiti da Gemini al browser, che li decodifica e riproduce su un `AudioContext` a **24 kHz** schedulando i buffer senza interruzioni.
- **Function Calling**: quando Gemini invoca uno degli strumenti dichiarati (`switchAvatar`, `triggerRumbaDance`, `triggerJump`, `triggerAngry`, `triggerGreeting`, `triggerHipHop`, `triggerKiss`, `triggerLookAround`, `triggerPointing`), il server inoltra l'evento `toolCall` al client, che attiva l'animazione o il cambio avatar e risponde con `toolResponse`.
- **Health check**: disponibile su `GET /api/health` (restituisce `{ "ok": true }`).

### Pipeline 3D, animazioni e lip-sync

- **Asset 3D**: i modelli GLB (`kai` e `mick`) e le animazioni FBX sono definiti in `constants.ts` e precaricati all'avvio tramite `useGLTF.preload` e `useFBX.preload` (`components/Avatar.tsx`).
- **Retargeting Mixamo / Ready Player Me**: le tracce FBX vengono normalizzate automaticamente rimuovendo i prefissi `mixamorig` / `MixamoRig` / `Armature` così da applicarsi correttamente allo scheletro degli avatar.
- **Gestione priorità e transizioni**: le animazioni seguono una catena di priorità (azioni comandate &rarr; parlato &rarr; *auto look-around* periodico ogni 12 secondi in idle &rarr; standing idle) con crossfade fluido di `0.3s`.
- **Lip-sync e sguardo**: nel loop `useFrame`, l'ampiezza media estratta dall'`AnalyserNode` modula i morph target della bocca (`mouthOpen`, `jawOpen`, `viseme_aa`, `vrc.v_aa`), mentre una funzione periodica gestisce il battito di ciglia (`eyeBlinkLeft`, `eyeBlinkRight`).

### Sicurezza implementata

Il backend (`server.ts`) applica diverse misure di hardening per proteggere la chiave API e prevenire abusi:

- **Nessuna chiave nel client**: `GEMINI_API_KEY` è letta esclusivamente sul server (`server/gemini.ts`) e non viene mai esposta al bundle frontend.
- **Protezione Origin WebSocket**: l'upgrade su `/api/gemini/live` accetta solo richieste same-origin verificate rispetto agli header `Host` / `X-Forwarded-Host`.
- **Rate limiting e quote di sessione**:
  - Massimo **15 connessioni al minuto** per indirizzo IP.
  - Massimo **2 sessioni concorrenti per IP** e **20 sessioni concorrenti globali**.
  - Timeout automatico dopo **5 minuti di inattività** e durata massima di **30 minuti** per sessione.
- **Validazione rigorosa dei messaggi**: payload WebSocket limitato a `128 KB`, verifica formato Base64 e lunghezza massima sui chunk audio, allowlist dei nomi tool consentiti (`ALLOWED_TOOL_NAMES`).
- **Sanitizzazione di log ed errori**: mascheramento automatico di eventuali chiavi nei log server e messaggi generici sicuri inviati al client.
- **Header HTTP di sicurezza**: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: microphone=(self), camera=(), geolocation=()` e rimozione di `X-Powered-By`.

### Struttura del progetto

```text
.
├── App.tsx                 # UI principale, gestione WebSocket, audio e stati animazione
├── server.ts               # Server Express + proxy WebSocket sicuro per Gemini Live API
├── server/
│   └── gemini.ts           # Client Gemini, system instruction e function declarations
├── components/
│   ├── Avatar.tsx          # Caricamento GLB/FBX, state machine animazioni, lip-sync e blink
│   ├── Scene.tsx           # Scena 3D, luci, Environment, Sparkles e CameraController
│   └── Loader.tsx          # Schermata di caricamento asset 3D
├── utils/
│   └── audio-helpers.ts    # Codifica/decodifica Base64 e conversione PCM Int16/Float32
├── constants.ts            # URL dei modelli 3D degli avatar e delle animazioni FBX
├── types.ts                # Definizioni TypeScript condivise
├── public/
│   └── assets/aistudio/    # Logo del progetto
├── .env.example            # Template variabili d'ambiente
├── package.json            # Dipendenze e script npm
└── vite.config.ts          # Configurazione Vite
```
