import React, { Suspense, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, ContactShadows, Sparkles } from '@react-three/drei';
import { Avatar } from './Avatar';
import { FuturisticEnvironment } from './FuturisticEnvironment';
import Loader from './Loader';
import * as THREE from 'three';

interface SceneProps {
  modelUrl: string;
  isSpeaking: boolean;
  isRumbaCommanded: boolean;
  isJumpCommanded: boolean;
  isAngryCommanded: boolean;
  isGreetingCommanded: boolean;
  isHipHopCommanded: boolean;
  isKissCommanded: boolean;
  isLookAroundCommanded: boolean;
  isPointingCommanded: boolean;
  audioAmplitude: number;
}

// Pre-allocated camera presets to avoid per-frame GC allocations
const NORMAL_CAM_POS = new THREE.Vector3(0, 1.6, 1.25);
const NORMAL_CAM_TARGET = new THREE.Vector3(0, 1.46, 0);
const SPEAKING_CAM_POS = new THREE.Vector3(0, 1.65, 0.68);
const SPEAKING_CAM_TARGET = new THREE.Vector3(0, 1.64, 0);

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

const CameraController: React.FC<{ isSpeaking: boolean; isSoftwareGl: boolean }> = ({
  isSpeaking,
  isSoftwareGl,
}) => {
  const controlsRef = useRef<any>(null);
  const isUserDraggingRef = useRef(false);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();

    if (!isUserDraggingRef.current) {
      const targetPos = isSpeaking ? SPEAKING_CAM_POS : NORMAL_CAM_POS;
      const targetLookAt = isSpeaking ? SPEAKING_CAM_TARGET : NORMAL_CAM_TARGET;
      const alpha = 1 - Math.exp(-3.2 * dt);

      state.camera.position.lerp(targetPos, alpha);

      // Subtle floating camera breath
      const floatFreq = 0.4;
      const floatAmp = 0.0012;
      state.camera.position.x += Math.sin(t * floatFreq) * floatAmp;
      state.camera.position.y += Math.cos(t * floatFreq * 0.7) * floatAmp;
      state.camera.rotation.z = Math.sin(t * 0.3) * 0.0003;

      if (controlsRef.current) {
        controlsRef.current.target.lerp(targetLookAt, alpha);
      }
    }

    if (controlsRef.current) {
      controlsRef.current.update();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      minDistance={0.35}
      maxDistance={2.8}
      minPolarAngle={Math.PI / 4}
      maxPolarAngle={Math.PI / 1.65}
      enableDamping={!isSoftwareGl}
      dampingFactor={0.05}
      onStart={() => {
        isUserDraggingRef.current = true;
      }}
      onEnd={() => {
        isUserDraggingRef.current = false;
      }}
    />
  );
};

const CyberSparkles: React.FC = () => {
  return (
    <group position={[0, 1.45, -0.35]}>
      {/* Luminous electric cyan floating data motes */}
      <Sparkles
        count={42}
        scale={[3.2, 2.8, 2.6]}
        size={2.2}
        speed={0.22}
        opacity={0.55}
        color="#38bdf8"
      />
      {/* Crisp ice-white ambient micro-glints */}
      <Sparkles
        count={18}
        scale={[3.6, 3.0, 2.8]}
        size={2.8}
        speed={0.38}
        noise={1}
        opacity={0.7}
        color="#e0f2fe"
      />
    </group>
  );
};

const Scene: React.FC<SceneProps> = ({
  modelUrl,
  isSpeaking,
  isRumbaCommanded,
  isJumpCommanded,
  isAngryCommanded,
  isGreetingCommanded,
  isHipHopCommanded,
  isKissCommanded,
  isLookAroundCommanded,
  isPointingCommanded,
  audioAmplitude,
}) => {
  const isSoftwareGl = useMemo(() => detectSoftwareWebGL(), []);
  const floorHeight = 0;

  return (
    <div className="relative w-full h-full bg-[#020918]">
      <Loader />
      <Canvas
        camera={{ position: [0, 1.6, 1.45], fov: 45, near: 0.1, far: 60 }}
        className="w-full h-full"
        shadows={!isSoftwareGl}
        dpr={isSoftwareGl ? 1 : [1, 2]}
        gl={{
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
      >
        <color attach="background" args={['#020918']} />
        <fogExp2 attach="fog" args={['#030d1f', 0.068]} />

        <Suspense fallback={null}>
          {/* Futuristic 3D Environment: Sky Dome, Reference Arc, Neural Plexus, Nebula Ribbons, Circuit Rails, Holographic Dais */}
          <FuturisticEnvironment isSpeaking={isSpeaking} audioAmplitude={audioAmplitude} />

          {/* Cinematic 3-Point Futuristic Studio Lighting */}
          <hemisphereLight args={['#7dd3fc', '#071429', 0.65]} />

          {/* Neutral-warm soft Key Light on avatar face for natural skin tones */}
          <spotLight
            position={[1.8, 3.3, 2.8]}
            angle={0.55}
            penumbra={0.95}
            intensity={2.4}
            color="#f8fafc"
            castShadow={!isSoftwareGl}
            shadow-mapSize={[1024, 1024]}
            shadow-bias={-0.0003}
            shadow-normalBias={0.02}
          />

          {/* Soft Cool Cyan Fill Light */}
          <directionalLight position={[-2.6, 2.1, 1.9]} intensity={0.65} color="#7dd3fc" />

          {/* Electric Cyan Rim / Backlight to carve a sci-fi silhouette edge */}
          <spotLight
            position={[0, 2.7, -2.2]}
            angle={0.8}
            penumbra={0.9}
            intensity={3.8}
            color="#00d4ff"
          />

          {/* Subtle Holographic Pedestal Uplight */}
          <pointLight position={[0, 0.35, 0.45]} intensity={0.85} distance={3.2} decay={2} color="#0ea5e9" />

          <group position={[0, floorHeight, 0]}>
            <Avatar
              key={modelUrl}
              modelUrl={modelUrl}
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
          </group>

          {/* Floating Cyan Ambient Data Motes */}
          <CyberSparkles />

          {/* Soft Grounding Contact Shadow on the Holographic Pedestal */}
          <ContactShadows
            position={[0, 0.002, 0]}
            opacity={0.55}
            scale={3.5}
            blur={2.2}
            far={1.6}
            resolution={256}
            color="#000510"
          />
        </Suspense>

        <CameraController isSpeaking={isSpeaking} isSoftwareGl={isSoftwareGl} />
      </Canvas>
    </div>
  );
};

export default Scene;
