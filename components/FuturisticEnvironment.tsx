import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const BACKDROP_IMAGE_URL = '/assets/aistudio/Gemini_Generated_Image_szl4nnszl4nnszl4_96f08c94.jpeg';

const _dummyObj = new THREE.Object3D();
const _tempVecA = new THREE.Vector3();
const _tempVecB = new THREE.Vector3();

// Deterministic PRNG for stable, reproducible 3D layouts
function createRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Procedural studio IBL reflection map (zero external HDR dependencies).
 * Gives avatar eyes, hair, and metallic pedestal crisp physical reflections.
 */
export const StudioEnvironment: React.FC = () => {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const renderTarget = pmremGenerator.fromScene(roomEnv, 0.04);

    const prevEnv = scene.environment;
    const prevIntensity = scene.environmentIntensity;
    scene.environment = renderTarget.texture;
    scene.environmentIntensity = 0.65;

    roomEnv.dispose();
    pmremGenerator.dispose();

    return () => {
      scene.environment = prevEnv;
      scene.environmentIntensity = prevIntensity;
      renderTarget.dispose();
    };
  }, [gl, scene]);

  return null;
};

/**
 * 360-degree deep midnight-blue sci-fi sky dome + curved feathered backdrop
 * using the user's futuristic reference image so the scene matches its exact
 * palette and nebula/network mood from any camera angle.
 */
const FuturisticBackdrop: React.FC<{ audioAmplitude: number }> = ({ audioAmplitude }) => {
  const skyMatRef = useRef<THREE.ShaderMaterial>(null);
  const arcMatRef = useRef<THREE.ShaderMaterial>(null);
  const backdropTexture = useTexture(BACKDROP_IMAGE_URL);

  useEffect(() => {
    backdropTexture.colorSpace = THREE.SRGBColorSpace;
    backdropTexture.needsUpdate = true;
  }, [backdropTexture]);

  const skyUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPulse: { value: 0 },
    }),
    []
  );

  const arcUniforms = useMemo(
    () => ({
      uMap: { value: backdropTexture },
      uTime: { value: 0 },
      uPulse: { value: 0 },
    }),
    [backdropTexture]
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    if (skyMatRef.current) {
      skyMatRef.current.uniforms.uTime.value = t;
      skyMatRef.current.uniforms.uPulse.value = THREE.MathUtils.damp(
        skyMatRef.current.uniforms.uPulse.value,
        audioAmplitude,
        4,
        dt
      );
    }
    if (arcMatRef.current) {
      arcMatRef.current.uniforms.uTime.value = t;
      arcMatRef.current.uniforms.uPulse.value = THREE.MathUtils.damp(
        arcMatRef.current.uniforms.uPulse.value,
        audioAmplitude,
        4,
        dt
      );
    }
  });

  return (
    <group>
      {/* 360° Deep Space Cyber-Nebula Dome */}
      <mesh renderOrder={-10}>
        <sphereGeometry args={[28, 48, 32]} />
        <shaderMaterial
          ref={skyMatRef}
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
          uniforms={skyUniforms}
          vertexShader={`
            varying vec3 vWorldPos;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldPos = wp.xyz;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `}
          fragmentShader={`
            uniform float uTime;
            uniform float uPulse;
            varying vec3 vWorldPos;

            float hash(vec2 p) {
              return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
            }

            float noise(vec2 p) {
              vec2 i = floor(p);
              vec2 f = fract(p);
              vec2 u = f * f * (3.0 - 2.0 * f);
              return mix(
                mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
                mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
                u.y
              );
            }

            float fbm(vec2 p) {
              float v = 0.0;
              float a = 0.5;
              for (int i = 0; i < 4; i++) {
                v += a * noise(p);
                p = p * 2.03 + vec2(13.1, 7.7);
                a *= 0.5;
              }
              return v;
            }

            void main() {
              vec3 dir = normalize(vWorldPos);
              vec3 deepAbyss = vec3(0.008, 0.028, 0.075);
              vec3 midNavy = vec3(0.025, 0.115, 0.245);
              vec3 cyanGlow = vec3(0.03, 0.45, 0.72);

              // Vertical & directional halo behind avatar (-Z)
              float horizonBand = exp(-pow((dir.y - 0.08) * 3.0, 2.0));
              float backFocus = smoothstep(-0.2, 0.95, -dir.z);
              vec3 col = mix(deepAbyss, midNavy, horizonBand * 0.65 + backFocus * 0.35);

              // Subtle animated volumetric nebula wisps
              vec2 uv = vec2(atan(dir.x, -dir.z) * 1.4, dir.y * 2.6);
              float n1 = fbm(uv * 1.8 + vec2(uTime * 0.025, -uTime * 0.015));
              float n2 = fbm(uv * 3.1 - vec2(uTime * 0.02, uTime * 0.018));
              float nebula = smoothstep(0.45, 0.85, n1 * 0.65 + n2 * 0.45);
              col += cyanGlow * nebula * (0.18 + uPulse * 0.12) * (0.4 + 0.6 * horizonBand);

              // Soft diagonal futuristic light rays
              float rayCoord = dir.x * 3.2 - dir.y * 2.4;
              float rays = pow(max(0.0, sin(rayCoord * 2.5 + uTime * 0.15) * 0.5 + 0.5), 6.0);
              col += vec3(0.06, 0.48, 0.78) * rays * 0.07 * backFocus;

              gl_FragColor = vec4(col, 1.0);
            }
          `}
        />
      </mesh>

      {/* Curved Feathered Backdrop Arc incorporating the user's futuristic image */}
      <mesh position={[0, 1.55, 0.2]} rotation={[0, Math.PI * 0.62, 0]} renderOrder={-9}>
        <cylinderGeometry args={[6.4, 6.4, 6.2, 48, 1, true, 0, Math.PI * 0.76]} />
        <shaderMaterial
          ref={arcMatRef}
          side={THREE.BackSide}
          transparent
          depthWrite={false}
          fog={false}
          uniforms={arcUniforms}
          vertexShader={`
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            uniform sampler2D uMap;
            uniform float uTime;
            uniform float uPulse;
            varying vec2 vUv;

            void main() {
              // Subtle gentle drift so the backdrop feels alive
              vec2 sampleUv = vUv;
              sampleUv.x = 1.0 - sampleUv.x;
              sampleUv.y += sin(uTime * 0.25 + vUv.x * 3.14159) * 0.004;

              vec3 tex = texture2D(uMap, sampleUv).rgb;

              // Smooth edge feathering on all 4 sides so it blends invisibly into the 3D sky dome
              float edgeX = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.78, vUv.x);
              float edgeY = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
              float mask = edgeX * edgeY;

              float boost = 0.88 + 0.08 * sin(uTime * 0.6) + uPulse * 0.18;
              gl_FragColor = vec4(tex * boost, mask * 0.78);
            }
          `}
        />
      </mesh>
    </group>
  );
};

/**
 * 3D Neural Constellation Network (Plexus) floating in depth behind and around the avatar.
 * Mirrors the glowing interconnected node clusters in the reference image.
 */
const NeuralPlexus: React.FC<{ audioAmplitude: number }> = ({ audioAmplitude }) => {
  const nodesRef = useRef<THREE.InstancedMesh>(null);
  const linesGeomRef = useRef<THREE.BufferGeometry>(null);
  const haloPointsRef = useRef<THREE.Points>(null);

  const { baseNodes, edges, phases, scales } = useMemo(() => {
    const rng = createRng(42091);
    const list: THREE.Vector3[] = [];
    const nodePhases: number[] = [];
    const nodeScales: number[] = [];

    // Cluster 1: Upper-Right (matches reference image top-right plexus)
    for (let i = 0; i < 22; i++) {
      const x = 0.45 + rng() * 2.5;
      const y = 1.45 + rng() * 1.65;
      const z = -1.6 - rng() * 2.2;
      list.push(new THREE.Vector3(x, y, z));
      nodePhases.push(rng() * Math.PI * 2);
      nodeScales.push(0.55 + rng() * 0.95);
    }

    // Cluster 2: Lower-Left (matches reference image bottom-left plexus)
    for (let i = 0; i < 20; i++) {
      const x = -2.9 + rng() * 2.4;
      const y = 0.35 + rng() * 1.45;
      const z = -1.6 - rng() * 2.2;
      list.push(new THREE.Vector3(x, y, z));
      nodePhases.push(rng() * Math.PI * 2);
      nodeScales.push(0.55 + rng() * 0.9);
    }

    // Cluster 3: Ambient perimeter / deep background nodes for 360° depth
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const radius = 3.2 + rng() * 1.6;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius - 0.5;
      const y = 0.7 + rng() * 2.3;
      list.push(new THREE.Vector3(x, y, z));
      nodePhases.push(rng() * Math.PI * 2);
      nodeScales.push(0.5 + rng() * 0.75);
    }

    // Connect nearby nodes within threshold
    const edgePairs: [number, number][] = [];
    const maxDist = 1.28;
    for (let i = 0; i < list.length; i++) {
      let connections = 0;
      for (let j = i + 1; j < list.length; j++) {
        if (connections >= 4) break;
        if (list[i].distanceTo(list[j]) < maxDist) {
          edgePairs.push([i, j]);
          connections++;
        }
      }
    }

    return {
      baseNodes: list,
      edges: edgePairs,
      phases: nodePhases,
      scales: nodeScales,
    };
  }, []);

  const linePositions = useMemo(() => new Float32Array(edges.length * 6), [edges]);
  const haloPositions = useMemo(() => new Float32Array(baseNodes.length * 3), [baseNodes]);
  const currentPositions = useMemo(
    () => baseNodes.map((v) => v.clone()),
    [baseNodes]
  );

  const haloUniforms = useMemo(
    () => ({
      uPulse: { value: 0 },
    }),
    []
  );

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    const dt = Math.min(delta, 0.05);
    haloUniforms.uPulse.value = THREE.MathUtils.damp(haloUniforms.uPulse.value, audioAmplitude, 5, dt);

    for (let i = 0; i < baseNodes.length; i++) {
      const base = baseNodes[i];
      const phase = phases[i];
      const cur = currentPositions[i];
      cur.set(
        base.x + Math.sin(t * 0.35 + phase) * 0.06,
        base.y + Math.cos(t * 0.42 + phase * 1.3) * 0.055,
        base.z + Math.sin(t * 0.28 + phase * 0.7) * 0.05
      );

      haloPositions[i * 3] = cur.x;
      haloPositions[i * 3 + 1] = cur.y;
      haloPositions[i * 3 + 2] = cur.z;

      if (nodesRef.current) {
        const pulseScale = scales[i] * (0.022 + 0.005 * Math.sin(t * 1.8 + phase) + haloUniforms.uPulse.value * 0.008);
        _dummyObj.position.copy(cur);
        _dummyObj.scale.setScalar(pulseScale);
        _dummyObj.updateMatrix();
        nodesRef.current.setMatrixAt(i, _dummyObj.matrix);
      }
    }

    if (nodesRef.current) {
      nodesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (haloPointsRef.current) {
      const attr = haloPointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
      attr.needsUpdate = true;
    }

    if (linesGeomRef.current) {
      for (let e = 0; e < edges.length; e++) {
        const [a, b] = edges[e];
        const pa = currentPositions[a];
        const pb = currentPositions[b];
        const idx = e * 6;
        linePositions[idx] = pa.x;
        linePositions[idx + 1] = pa.y;
        linePositions[idx + 2] = pa.z;
        linePositions[idx + 3] = pb.x;
        linePositions[idx + 4] = pb.y;
        linePositions[idx + 5] = pb.z;
      }
      const posAttr = linesGeomRef.current.attributes.position as THREE.BufferAttribute;
      posAttr.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Crisp Bright Cyan Node Cores */}
      <instancedMesh ref={nodesRef} args={[undefined, undefined, baseNodes.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 10]} />
        <meshBasicMaterial color="#9eeeff" toneMapped={false} />
      </instancedMesh>

      {/* Soft Radial Glow Halos around Plexus Nodes */}
      <points ref={haloPointsRef} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[haloPositions, 3]} />
        </bufferGeometry>
        <shaderMaterial
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          uniforms={haloUniforms}
          vertexShader={`
            uniform float uPulse;
            void main() {
              vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
              gl_PointSize = (64.0 + uPulse * 24.0) / max(-mvPos.z, 0.5);
              gl_Position = projectionMatrix * mvPos;
            }
          `}
          fragmentShader={`
            void main() {
              float d = length(gl_PointCoord - vec2(0.5));
              float core = smoothstep(0.5, 0.0, d);
              float glow = pow(core, 2.8);
              vec3 col = mix(vec3(0.05, 0.65, 0.98), vec3(0.75, 0.97, 1.0), pow(core, 5.0));
              gl_FragColor = vec4(col, glow * 0.72);
            }
          `}
        />
      </points>

      {/* Geometric Connecting Constellation Lines */}
      <lineSegments frustumCulled={false}>
        <bufferGeometry ref={linesGeomRef}>
          <bufferAttribute attach="attributes-position" args={[linePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial
          color="#38bdf8"
          transparent
          opacity={0.28}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </lineSegments>
    </group>
  );
};

/**
 * Swirling 3D Stardust Nebula Ribbons (GPU-animated Points)
 * Echoes the luminous cyan stardust curves in the top-left and bottom-right of the reference image.
 */
const NebulaParticleRibbons: React.FC<{ audioAmplitude: number }> = ({ audioAmplitude }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);

  const { positions, colors, seeds, sizes } = useMemo(() => {
    const count = 1350;
    const rng = createRng(88421);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const seedArr = new Float32Array(count);
    const sizeArr = new Float32Array(count);

    const palette = [
      new THREE.Color('#0284c7'),
      new THREE.Color('#22d3ee'),
      new THREE.Color('#38bdf8'),
      new THREE.Color('#bae6fd'),
    ];

    for (let i = 0; i < count; i++) {
      const band = i % 3;
      const u = rng(); // 0..1 along curve
      let cx = 0;
      let cy = 0;
      let cz = 0;
      let spread = 0.28;

      if (band === 0) {
        // Upper-left sweeping stardust ribbon
        const angle = u * Math.PI * 1.9;
        cx = -1.65 + u * 1.55 + Math.sin(angle) * 0.35;
        cy = 1.35 + u * 1.75 + Math.cos(angle * 0.85) * 0.25;
        cz = -1.85 - Math.sin(u * Math.PI) * 0.9 - rng() * 0.5;
        spread = 0.14 + Math.sin(u * Math.PI) * 0.24;
      } else if (band === 1) {
        // Lower-right sweeping stardust ribbon
        const angle = u * Math.PI * 1.9 + 1.2;
        cx = 0.15 + u * 1.85 + Math.sin(angle) * 0.32;
        cy = 0.28 + u * 1.55 + Math.cos(angle * 0.9) * 0.22;
        cz = -1.85 - Math.sin(u * Math.PI) * 0.85 - rng() * 0.5;
        spread = 0.14 + Math.sin(u * Math.PI) * 0.24;
      } else {
        // Ambient cosmic dust floating softly throughout the 3D studio
        const theta = rng() * Math.PI * 2;
        const rad = 1.1 + rng() * 3.6;
        cx = Math.cos(theta) * rad;
        cz = Math.sin(theta) * rad - 0.6;
        cy = 0.25 + rng() * 3.1;
        spread = 0.15;
      }

      // Gaussian-like scatter around the curve
      const r1 = (rng() + rng() - 1.0) * spread;
      const r2 = (rng() + rng() - 1.0) * spread;
      const r3 = (rng() + rng() - 1.0) * spread;

      pos[i * 3] = cx + r1;
      pos[i * 3 + 1] = cy + r2;
      pos[i * 3 + 2] = cz + r3;

      const c = palette[Math.floor(rng() * palette.length)];
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;

      seedArr[i] = rng() * Math.PI * 2;
      sizeArr[i] = band === 2 ? 4.5 + rng() * 7.5 : 5.5 + rng() * 11.5;
    }

    return { positions: pos, colors: col, seeds: seedArr, sizes: sizeArr };
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uAudio: { value: 0 },
    }),
    []
  );

  useFrame((state, delta) => {
    if (!matRef.current) return;
    matRef.current.uniforms.uTime.value = state.clock.getElapsedTime();
    matRef.current.uniforms.uAudio.value = THREE.MathUtils.damp(
      matRef.current.uniforms.uAudio.value,
      audioAmplitude,
      5,
      Math.min(delta, 0.05)
    );
  });

  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-aColor" args={[colors, 3]} />
        <bufferAttribute attach="attributes-aSeed" args={[seeds, 1]} />
        <bufferAttribute attach="attributes-aSize" args={[sizes, 1]} />
      </bufferGeometry>
      <shaderMaterial
        ref={matRef}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        uniforms={uniforms}
        vertexShader={`
          attribute vec3 aColor;
          attribute float aSeed;
          attribute float aSize;
          uniform float uTime;
          uniform float uAudio;
          varying vec3 vColor;
          varying float vAlpha;

          void main() {
            vColor = aColor;
            vec3 p = position;
            float flow = uTime * 0.35 + aSeed;
            p.x += sin(flow) * 0.055;
            p.y += cos(flow * 0.85) * 0.065;
            p.z += sin(flow * 0.6) * 0.04;

            vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
            float twinkle = 0.55 + 0.45 * sin(uTime * 1.6 + aSeed * 3.0);
            vAlpha = twinkle * (0.68 + uAudio * 0.35);

            gl_PointSize = (aSize * (1.0 + uAudio * 0.3)) * (2.6 / max(-mvPosition.z, 0.6));
            gl_Position = projectionMatrix * mvPosition;
          }
        `}
        fragmentShader={`
          varying vec3 vColor;
          varying float vAlpha;

          void main() {
            float d = length(gl_PointCoord - vec2(0.5));
            if (d > 0.5) discard;
            float strength = pow(1.0 - d * 2.0, 2.2);
            gl_FragColor = vec4(vColor, strength * vAlpha);
          }
        `}
      />
    </points>
  );
};

interface CircuitPathDef {
  points: THREE.Vector3[];
  speed: number;
  offset: number;
}

/**
 * 3D Vertical Futuristic Circuit Traces framing the left & right flanks,
 * with glowing junction nodes and traveling cyan data packets.
 */
const CircuitRails: React.FC = () => {
  const pulseRef = useRef<THREE.InstancedMesh>(null);
  const beaconRef = useRef<THREE.InstancedMesh>(null);

  const { linePositions, paths, beacons } = useMemo(() => {
    const circuitPaths: CircuitPathDef[] = [
      // Left outer rail
      {
        points: [
          new THREE.Vector3(-2.15, 0.25, -1.8),
          new THREE.Vector3(-2.15, 1.15, -1.8),
          new THREE.Vector3(-1.85, 1.45, -1.75),
          new THREE.Vector3(-1.85, 2.35, -1.75),
          new THREE.Vector3(-2.15, 2.65, -1.8),
          new THREE.Vector3(-2.15, 3.15, -1.8),
        ],
        speed: 0.22,
        offset: 0.0,
      },
      // Left inner trace
      {
        points: [
          new THREE.Vector3(-1.65, 0.5, -2.1),
          new THREE.Vector3(-1.65, 1.55, -2.1),
          new THREE.Vector3(-1.95, 1.85, -2.05),
          new THREE.Vector3(-1.95, 2.8, -2.05),
        ],
        speed: 0.18,
        offset: 0.45,
      },
      // Right outer rail
      {
        points: [
          new THREE.Vector3(2.15, 0.25, -1.8),
          new THREE.Vector3(2.15, 1.15, -1.8),
          new THREE.Vector3(1.85, 1.45, -1.75),
          new THREE.Vector3(1.85, 2.35, -1.75),
          new THREE.Vector3(2.15, 2.65, -1.8),
          new THREE.Vector3(2.15, 3.15, -1.8),
        ],
        speed: 0.22,
        offset: 0.25,
      },
      // Right inner trace
      {
        points: [
          new THREE.Vector3(1.65, 0.5, -2.1),
          new THREE.Vector3(1.65, 1.55, -2.1),
          new THREE.Vector3(1.95, 1.85, -2.05),
          new THREE.Vector3(1.95, 2.8, -2.05),
        ],
        speed: 0.18,
        offset: 0.72,
      },
      // Horizontal side accent wings (mirroring the mid-height bright cyan crosshairs in the image)
      {
        points: [
          new THREE.Vector3(-2.75, 1.65, -1.78),
          new THREE.Vector3(-1.55, 1.65, -1.78),
        ],
        speed: 0.3,
        offset: 0.1,
      },
      {
        points: [
          new THREE.Vector3(1.55, 1.65, -1.78),
          new THREE.Vector3(2.75, 1.65, -1.78),
        ],
        speed: 0.3,
        offset: 0.6,
      },
    ];

    const segs: number[] = [];
    for (const p of circuitPaths) {
      for (let i = 0; i < p.points.length - 1; i++) {
        segs.push(
          p.points[i].x, p.points[i].y, p.points[i].z,
          p.points[i + 1].x, p.points[i + 1].y, p.points[i + 1].z
        );
      }
    }

    const beaconPoints = [
      new THREE.Vector3(-1.85, 1.65, -1.75),
      new THREE.Vector3(1.85, 1.65, -1.75),
      new THREE.Vector3(-2.15, 1.15, -1.8),
      new THREE.Vector3(2.15, 1.15, -1.8),
      new THREE.Vector3(-1.85, 2.35, -1.75),
      new THREE.Vector3(1.85, 2.35, -1.75),
    ];

    return {
      linePositions: new Float32Array(segs),
      paths: circuitPaths,
      beacons: beaconPoints,
    };
  }, []);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();

    // Update traveling data packets along each circuit path
    if (pulseRef.current) {
      for (let i = 0; i < paths.length; i++) {
        const path = paths[i];
        const segCount = path.points.length - 1;
        const progress = ((t * path.speed + path.offset) % 1) * segCount;
        const segIdx = Math.min(Math.floor(progress), segCount - 1);
        const frac = progress - segIdx;
        _tempVecA.copy(path.points[segIdx]);
        _tempVecB.copy(path.points[segIdx + 1]);
        _dummyObj.position.lerpVectors(_tempVecA, _tempVecB, frac);
        _dummyObj.scale.setScalar(0.022);
        _dummyObj.updateMatrix();
        pulseRef.current.setMatrixAt(i, _dummyObj.matrix);
      }
      pulseRef.current.instanceMatrix.needsUpdate = true;
    }

    // Subtle breathing on static junction beacons
    if (beaconRef.current) {
      for (let i = 0; i < beacons.length; i++) {
        const isMain = i < 2;
        const pulse = (isMain ? 0.036 : 0.02) * (0.9 + 0.18 * Math.sin(t * 2.1 + i * 1.1));
        _dummyObj.position.copy(beacons[i]);
        _dummyObj.scale.setScalar(pulse);
        _dummyObj.updateMatrix();
        beaconRef.current.setMatrixAt(i, _dummyObj.matrix);
      }
      beaconRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <lineSegments frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[linePositions, 3]} />
        </bufferGeometry>
        <lineBasicMaterial
          color="#0ea5e9"
          transparent
          opacity={0.38}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </lineSegments>

      {/* Traveling Data Light Pulses */}
      <instancedMesh ref={pulseRef} args={[undefined, undefined, paths.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshBasicMaterial color="#e0f7ff" toneMapped={false} />
      </instancedMesh>

      {/* Luminous Cyan Circuit Junction Beacons */}
      <instancedMesh ref={beaconRef} args={[undefined, undefined, beacons.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 12]} />
        <meshBasicMaterial color="#38e8ff" toneMapped={false} />
      </instancedMesh>
    </group>
  );
};

/**
 * Grounded Multi-Part Futuristic Reception Pedestal & Radial-Fade Tech Floor
 * Ensures the avatar stands solidly on an authentic sci-fi platform at y = 0.
 */
const FuturisticStage: React.FC<{ isSpeaking: boolean; audioAmplitude: number }> = ({
  isSpeaking,
  audioAmplitude,
}) => {
  const outerRingRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);
  const glowRingMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const floorMatRef = useRef<THREE.ShaderMaterial>(null);

  // Procedural radial HUD surface markings for the circular platform deck
  const daisTexture = useMemo(() => {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const cx = size / 2;
      const cy = size / 2;
      ctx.fillStyle = '#061224';
      ctx.fillRect(0, 0, size, size);

      const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.48);
      grad.addColorStop(0, '#0d2948');
      grad.addColorStop(0.55, '#07172d');
      grad.addColorStop(1, '#040c1a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Concentric technical rings
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 2;
      [0.18, 0.3, 0.41, 0.46].forEach((r) => {
        ctx.beginPath();
        ctx.arc(cx, cy, size * r, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Radial tick marks
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const inner = i % 4 === 0 ? size * 0.33 : size * 0.37;
        const outer = size * 0.41;
        ctx.lineWidth = i % 4 === 0 ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      daisTexture.dispose();
    };
  }, [daisTexture]);

  const floorUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPulse: { value: 0 },
    }),
    []
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.getElapsedTime();
    const speedBoost = isSpeaking ? 1 + audioAmplitude * 2.2 : 1;

    if (outerRingRef.current) {
      outerRingRef.current.rotation.z += dt * 0.22 * speedBoost;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z -= dt * 0.35 * speedBoost;
    }
    if (glowRingMatRef.current) {
      const targetEmissive = isSpeaking ? 2.1 + audioAmplitude * 2.0 : 1.35 + Math.sin(t * 2.0) * 0.2;
      glowRingMatRef.current.emissiveIntensity = THREE.MathUtils.damp(
        glowRingMatRef.current.emissiveIntensity,
        targetEmissive,
        6,
        dt
      );
    }
    if (floorMatRef.current) {
      floorMatRef.current.uniforms.uTime.value = t;
      floorMatRef.current.uniforms.uPulse.value = THREE.MathUtils.damp(
        floorMatRef.current.uniforms.uPulse.value,
        audioAmplitude,
        5,
        dt
      );
    }
  });

  return (
    <group>
      {/* Multi-part Futuristic Holographic Dais (flush with avatar feet at y = 0) */}
      <group position={[0, -0.04, 0]}>
        {/* Primary Base Plinth — anodized dark titanium */}
        <mesh position={[0, -0.02, 0]} receiveShadow>
          <cylinderGeometry args={[0.92, 1.08, 0.08, 64]} />
          <meshStandardMaterial color="#091526" metalness={0.82} roughness={0.28} />
        </mesh>

        {/* Inner Textured Tech Deck (flush at y = 0.022 -> world y = -0.018) */}
        <mesh position={[0, 0.021, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[0.84, 64]} />
          <meshStandardMaterial
            map={daisTexture}
            metalness={0.35}
            roughness={0.48}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>

        {/* Recessed Luminous Cyan Energy Trim Ring */}
        <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.84, 0.885, 64]} />
          <meshStandardMaterial
            ref={glowRingMatRef}
            color="#38bdf8"
            emissive="#00d4ff"
            emissiveIntensity={1.4}
            roughness={0.2}
            metalness={0.1}
            toneMapped={false}
          />
        </mesh>

        {/* Floating Counter-Rotating Holographic HUD Arcs */}
        <mesh ref={outerRingRef} position={[0, 0.055, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.02, 1.05, 64, 1, 0, Math.PI * 1.45]} />
          <meshBasicMaterial
            color="#38bdf8"
            transparent
            opacity={0.45}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>

        <mesh ref={innerRingRef} position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.15, 1.175, 64, 1, Math.PI * 0.4, Math.PI * 1.1]} />
          <meshBasicMaterial
            color="#0ea5e9"
            transparent
            opacity={0.32}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Expansive Futuristic Tech Floor with Radial-Fading Cyber Grid */}
      <mesh position={[0, -0.09, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[28, 28]} />
        <shaderMaterial
          ref={floorMatRef}
          transparent
          depthWrite={false}
          uniforms={floorUniforms}
          vertexShader={`
            varying vec3 vWorldPos;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldPos = wp.xyz;
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `}
          fragmentShader={`
            uniform float uTime;
            uniform float uPulse;
            varying vec3 vWorldPos;

            void main() {
              vec2 p = vWorldPos.xz;
              float dist = length(p);

              // Subtle Cartesian grid lines
              vec2 grid = abs(fract(p * 1.25 - 0.5) - 0.5) / max(fwidth(p * 1.25), vec2(0.001));
              float line = 1.0 - min(min(grid.x, grid.y), 1.0);

              // Concentric energy sonar ripples radiating from pedestal
              float ringWave = smoothstep(0.92, 1.0, sin(dist * 3.2 - uTime * 1.2));
              float radialFade = exp(-dist * 0.24);
              float centerCutout = smoothstep(0.95, 1.35, dist);

              vec3 baseCol = vec3(0.012, 0.045, 0.11);
              vec3 gridCol = vec3(0.04, 0.58, 0.88);

              float gridStrength = line * 0.28 + ringWave * (0.12 + uPulse * 0.18);
              vec3 col = mix(baseCol, gridCol, clamp(gridStrength, 0.0, 1.0));
              float alpha = radialFade * (0.75 * centerCutout + gridStrength * 0.6);

              gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
            }
          `}
        />
      </mesh>
    </group>
  );
};

interface FuturisticEnvironmentProps {
  isSpeaking: boolean;
  audioAmplitude: number;
}

export const FuturisticEnvironment: React.FC<FuturisticEnvironmentProps> = ({
  isSpeaking,
  audioAmplitude,
}) => {
  return (
    <group>
      <StudioEnvironment />
      <FuturisticBackdrop audioAmplitude={audioAmplitude} />
      <NeuralPlexus audioAmplitude={audioAmplitude} />
      <NebulaParticleRibbons audioAmplitude={audioAmplitude} />
      <CircuitRails />
      <FuturisticStage isSpeaking={isSpeaking} audioAmplitude={audioAmplitude} />
    </group>
  );
};

export default FuturisticEnvironment;
