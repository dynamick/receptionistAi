
import React, { useEffect, useState } from 'react';
import { useProgress } from '@react-three/drei';

const Loader: React.FC = () => {
  const { active, progress } = useProgress();
  const [show, setShow] = useState(false);

  // Evitiamo flash veloci per caricamenti quasi istantanei
  useEffect(() => {
    if (active) {
      setShow(true);
    } else {
      const timeout = setTimeout(() => setShow(false), 500);
      return () => clearTimeout(timeout);
    }
  }, [active]);

  if (!show) return null;

  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#020918]/95 transition-opacity duration-500">
      <div className="w-64 md:w-80 space-y-6 text-center">
        <div className="relative w-20 h-20 mx-auto mb-8">
          <div className="absolute inset-0 border-4 border-cyan-500/20 rounded-full"></div>
          <div
            className="absolute inset-0 border-4 border-t-cyan-400 rounded-full animate-spin"
            style={{ animationDuration: '1.5s' }}
          ></div>
          <div className="absolute inset-0 flex items-center justify-center text-cyan-300 font-bold tabular-nums">
            {Math.round(progress)}%
          </div>
        </div>

        <div className="space-y-2">
          <h2 className="text-xl font-bold text-white tracking-tight">Preparazione Avatar</h2>
          <p className="text-sky-200/70 text-sm">
            Caricamento ambientazione futuristica e animazioni 3D...
          </p>
        </div>

        <div className="w-full h-1.5 bg-[#081b36] rounded-full overflow-hidden border border-cyan-500/25">
          <div
            className="h-full bg-cyan-400 transition-all duration-300 ease-out shadow-[0_0_12px_rgba(34,211,238,0.6)]"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="text-[11px] text-sky-300/60 tracking-wider pt-4">
          Receptionist AI · Three.js
        </div>
      </div>
    </div>
  );
};

export default Loader;
