/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * HI 3.0 HYDROGEN — GPU-Composited Ambient Backdrop & Dynamic Core Logo
 */

import React from 'react';

interface ParticleSpec {
  left: string;
  top: string;
  size: string;
  color: string;
  driftX: string;
  driftY: string;
  dur: string;
  delay: string;
}

const AMBIENT_PARTICLES: ParticleSpec[] = [
  { left: '10%', top: '18%', size: 'w-1.5 h-1.5', color: 'bg-cyan-400/70', driftX: '14px', driftY: '-28px', dur: '11s', delay: '0s' },
  { left: '22%', top: '72%', size: 'w-2 h-2', color: 'bg-purple-400/60', driftX: '-16px', driftY: '-24px', dur: '14s', delay: '1.2s' },
  { left: '34%', top: '26%', size: 'w-1 h-1', color: 'bg-sky-400/80', driftX: '10px', driftY: '-18px', dur: '9.5s', delay: '2.1s' },
  { left: '48%', top: '82%', size: 'w-1.5 h-1.5', color: 'bg-cyan-300/65', driftX: '-12px', driftY: '-30px', dur: '13s', delay: '0.6s' },
  { left: '63%', top: '14%', size: 'w-2 h-2', color: 'bg-purple-500/55', driftX: '18px', driftY: '-20px', dur: '15s', delay: '3s' },
  { left: '76%', top: '64%', size: 'w-1.5 h-1.5', color: 'bg-cyan-400/70', driftX: '-14px', driftY: '-26px', dur: '12s', delay: '1.7s' },
  { left: '86%', top: '28%', size: 'w-1 h-1', color: 'bg-violet-400/75', driftX: '12px', driftY: '-22px', dur: '10s', delay: '2.6s' },
  { left: '91%', top: '78%', size: 'w-1.5 h-1.5', color: 'bg-sky-400/60', driftX: '-18px', driftY: '-24px', dur: '13.5s', delay: '0.9s' },
  { left: '16%', top: '44%', size: 'w-1 h-1', color: 'bg-indigo-400/70', driftX: '15px', driftY: '-16px', dur: '12.5s', delay: '3.4s' },
  { left: '56%', top: '42%', size: 'w-1 h-1', color: 'bg-cyan-300/55', driftX: '-10px', driftY: '-20px', dur: '10.8s', delay: '1.5s' }
];

export const HydrogenBackdrop: React.FC<{ isGenerating?: boolean }> = ({ isGenerating = false }) => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Gentle drifting ambient blue & purple glows */}
      <div
        className={`absolute -top-28 left-1/4 w-[520px] h-[360px] rounded-full blur-[120px] hydrogen-ambient-drift transition-opacity duration-500 ${
          isGenerating ? 'bg-cyan-500/20 opacity-90' : 'bg-cyan-500/12 opacity-65'
        }`}
      />
      <div
        className={`absolute -bottom-24 right-1/5 w-[480px] h-[360px] rounded-full blur-[120px] hydrogen-ambient-drift transition-opacity duration-500 ${
          isGenerating ? 'bg-purple-600/22 opacity-90' : 'bg-purple-600/12 opacity-65'
        }`}
        style={{ animationDelay: '-6s' }}
      />

      {/* Subtle moving diagonal energy wave */}
      <div
        className={`absolute top-1/3 left-[-20%] w-[140%] h-40 bg-gradient-to-r from-transparent via-cyan-500/10 to-transparent blur-2xl hydrogen-energy-sweep ${
          isGenerating ? 'opacity-80' : 'opacity-45'
        }`}
      />
      <div
        className={`absolute top-2/3 left-[-20%] w-[140%] h-32 bg-gradient-to-r from-transparent via-purple-500/10 to-transparent blur-2xl hydrogen-energy-sweep ${
          isGenerating ? 'opacity-75' : 'opacity-35'
        }`}
        style={{ animationDelay: '-7s' }}
      />

      {/* Slowly floating blue and purple particles */}
      {AMBIENT_PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className={`absolute rounded-full ${p.size} ${p.color} hydrogen-particle`}
          style={
            {
              left: p.left,
              top: p.top,
              '--drift-x': p.driftX,
              '--drift-y': p.driftY,
              '--float-dur': p.dur,
              '--float-delay': p.delay
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};

interface HydrogenCoreLogoProps {
  size?: 'sm' | 'lg';
  isActive?: boolean;
}

export const HydrogenCoreLogo: React.FC<HydrogenCoreLogoProps> = ({
  size = 'lg',
  isActive = false
}) => {
  if (size === 'sm') {
    return (
      <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
        {/* Rotating orbital ring */}
        <div
          className={`absolute -inset-0.5 rounded-xl border border-cyan-400/50 border-t-purple-400/80 ${
            isActive ? 'hydrogen-ring-spin-fast' : 'hydrogen-ring-spin'
          }`}
        />
        {isActive && (
          <div className="absolute -inset-1 rounded-xl bg-cyan-400/20 blur-xs hydrogen-core-glow" />
        )}
        <div className="relative w-7 h-7 rounded-lg bg-gradient-to-tr from-cyan-400 via-sky-400 to-purple-500 text-slate-950 font-extrabold flex items-center justify-center text-[11px] shadow-md shadow-cyan-500/20">
          HI
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-28 h-28 sm:w-32 sm:h-32 flex items-center justify-center hydrogen-logo-enter">
      {/* Ambient core glow */}
      <div
        className={`absolute inset-1 rounded-full bg-gradient-to-tr from-cyan-500/35 via-sky-500/25 to-purple-600/35 blur-xl hydrogen-core-glow ${
          isActive ? 'opacity-100' : 'opacity-75'
        }`}
      />

      {/* Expanding radial energy waves */}
      <div
        className={`absolute inset-2 rounded-full border border-cyan-400/35 ${
          isActive ? 'hydrogen-wave-pulse-active' : 'hydrogen-wave-pulse'
        }`}
      />
      <div
        className={`absolute inset-2 rounded-full border border-purple-400/30 ${
          isActive ? 'hydrogen-wave-pulse-active' : 'hydrogen-wave-pulse'
        }`}
        style={{ animationDelay: '1.5s' }}
      />

      {/* Outer continuously rotating circular energy ring + orbital particles */}
      <div
        className={`absolute inset-0 rounded-full border border-cyan-400/30 ${
          isActive ? 'hydrogen-ring-spin-fast' : 'hydrogen-ring-spin'
        }`}
        style={{
          background:
            'conic-gradient(from 0deg, rgba(34,211,238,0.65), rgba(59,130,246,0.15) 35%, rgba(168,85,247,0.65) 70%, rgba(34,211,238,0.65))',
          WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 1.5px))',
          mask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 1.5px))'
        }}
      />

      {/* Orbiting glowing nodes on outer ring */}
      <div
        className={`absolute inset-0 ${
          isActive ? 'hydrogen-ring-spin-fast' : 'hydrogen-ring-spin'
        }`}
      >
        <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-cyan-300 shadow-[0_0_10px_2px_rgba(34,211,238,0.9)]" />
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-purple-400 shadow-[0_0_10px_2px_rgba(168,85,247,0.85)]" />
      </div>

      {/* Counter-rotating inner orbital arc */}
      <div
        className={`absolute inset-3 rounded-full border border-purple-400/40 border-b-cyan-300/70 border-l-transparent ${
          isActive ? 'hydrogen-ring-reverse-fast' : 'hydrogen-ring-reverse'
        }`}
      >
        <span className="absolute top-1.5 right-2 w-1.5 h-1.5 rounded-full bg-sky-300 shadow-[0_0_8px_rgba(56,189,248,0.9)]" />
      </div>

      {/* Central HI emblem */}
      <div
        className={`relative w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl bg-gradient-to-tr from-cyan-400 via-sky-400 to-purple-500 flex items-center justify-center font-black text-slate-950 text-xl sm:text-2xl tracking-tight shadow-[0_0_30px_-4px_rgba(34,211,238,0.65)] transition-transform duration-300 ${
          isActive ? 'scale-105' : 'scale-100'
        }`}
      >
        HI
      </div>
    </div>
  );
};
