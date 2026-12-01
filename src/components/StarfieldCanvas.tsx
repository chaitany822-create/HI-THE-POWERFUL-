/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Lightweight Canvas 2D Dynamic Star-Field for HI Home Workspace
 * Optimized for low-RAM Android devices: pre-rendered radial star sprites,
 * capped DPR (<=2), device-aware star count, visibility pause, and reduced-motion support.
 */

import React, { useEffect, useRef } from 'react';

interface Star {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number; // Depth factor 0.35..1.0
  radius: number;
  colorIndex: 0 | 1 | 2; // 0 = cool white, 1 = electric blue, 2 = soft purple
  baseAlpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
}

interface StarfieldCanvasProps {
  className?: string;
}

function createStarSprite(r: number, g: number, b: number, coreAlpha: number): HTMLCanvasElement {
  const size = 28;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return off;

  const half = size / 2;
  const grad = octx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, `rgba(255, 255, 255, ${coreAlpha})`);
  grad.addColorStop(0.22, `rgba(${r}, ${g}, ${b}, ${coreAlpha * 0.85})`);
  grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${coreAlpha * 0.25})`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);
  return off;
}

export const StarfieldCanvas: React.FC<StarfieldCanvasProps> = ({ className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reducedMotionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = Boolean(reducedMotionMq?.matches);

    // Cached offscreen glow sprites (avoids expensive per-frame shadowBlur on Android GPUs)
    const sprites = [
      createStarSprite(244, 248, 255, 0.98), // Cool starlight white
      createStarSprite(96, 185, 255, 0.96),  // Luminous blue
      createStarSprite(178, 138, 255, 0.95)  // Subtle cosmic purple
    ];

    let width = Math.max(container.clientWidth, 300);
    let height = Math.max(container.clientHeight, 300);
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const computeStarBudget = (w: number): number => {
      const lowMem =
        typeof (navigator as any).deviceMemory === 'number' &&
        (navigator as any).deviceMemory <= 4;
      if (w < 480) return lowMem ? 44 : 56;
      if (w < 840) return lowMem ? 60 : 76;
      return lowMem ? 78 : 104;
    };

    const seedStars = (w: number, h: number): Star[] => {
      const count = computeStarBudget(w);
      const list: Star[] = [];
      for (let i = 0; i < count; i++) {
        const z = 0.35 + Math.random() * 0.65; // Depth layer
        const angle = Math.random() * Math.PI * 2;
        // Varied speeds by depth: far stars drift gently, near stars move slightly faster
        const speed = (6 + Math.random() * 14) * z;
        const colorRoll = Math.random();
        const colorIndex: 0 | 1 | 2 =
          colorRoll < 0.44 ? 0 : colorRoll < 0.78 ? 1 : 2;

        list.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          z,
          radius: (0.85 + Math.random() * 1.65) * (0.65 + z * 0.6),
          colorIndex,
          baseAlpha: 0.38 + z * 0.54,
          twinklePhase: Math.random() * Math.PI * 2,
          twinkleSpeed: 0.8 + Math.random() * 1.9
        });
      }
      return list;
    };

    let stars: Star[] = seedStars(width, height);

    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      const nextW = Math.max(Math.round(rect.width), 280);
      const nextH = Math.max(Math.round(rect.height), 260);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      const widthRatio = nextW / Math.max(width, 1);
      const heightRatio = nextH / Math.max(height, 1);
      width = nextW;
      height = nextH;

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = computeStarBudget(width);
      if (Math.abs(stars.length - targetCount) > 12) {
        stars = seedStars(width, height);
      } else {
        for (let i = 0; i < stars.length; i++) {
          stars[i].x *= widthRatio;
          stars[i].y *= heightRatio;
        }
      }
    };

    resizeCanvas();

    let rafId = 0;
    let lastTime = performance.now();
    let isHidden = document.visibilityState === 'hidden';

    const renderFrame = (dtSec: number, elapsedSec: number) => {
      ctx.clearRect(0, 0, width, height);

      // Gentle cosmic nebula illumination behind stars (keeps text contrast dark & clean)
      const glowA = ctx.createRadialGradient(
        width * 0.28,
        height * 0.25,
        10,
        width * 0.28,
        height * 0.25,
        width * 0.55
      );
      glowA.addColorStop(0, 'rgba(56, 189, 248, 0.11)');
      glowA.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glowA;
      ctx.fillRect(0, 0, width, height);

      const glowB = ctx.createRadialGradient(
        width * 0.74,
        height * 0.72,
        10,
        width * 0.74,
        height * 0.72,
        width * 0.52
      );
      glowB.addColorStop(0, 'rgba(139, 92, 246, 0.12)');
      glowB.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = glowB;
      ctx.fillRect(0, 0, width, height);

      const count = stars.length;
      const avoidRadius = 26;
      const avoidRadiusSq = avoidRadius * avoidRadius;

      if (!prefersReducedMotion && dtSec > 0) {
        // Gentle local avoidance steering so stars glide dynamically past one another
        for (let i = 0; i < count; i++) {
          const a = stars[i];
          for (let j = i + 1; j < count; j++) {
            const b = stars[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const distSq = dx * dx + dy * dy;
            if (distSq > 0.5 && distSq < avoidRadiusSq) {
              const dist = Math.sqrt(distSq);
              const strength = ((avoidRadius - dist) / avoidRadius) * 9.5 * dtSec;
              const nx = dx / dist;
              const ny = dy / dist;
              // Tangential swirl + soft radial separation so stars pass smoothly around each other
              const tx = -ny * 0.65 - nx * 0.35;
              const ty = nx * 0.65 - ny * 0.35;
              a.vx += tx * strength;
              a.vy += ty * strength;
              b.vx -= tx * strength;
              b.vy -= ty * strength;
            }
          }
        }

        // Integrate positions & clamp speed softly
        for (let i = 0; i < count; i++) {
          const s = stars[i];
          const maxSpeed = 24 * s.z;
          const curSpeed = Math.hypot(s.vx, s.vy);
          if (curSpeed > maxSpeed) {
            const scale = maxSpeed / curSpeed;
            s.vx *= scale;
            s.vy *= scale;
          } else if (curSpeed < 4.5 * s.z) {
            const boost = (5.5 * s.z) / Math.max(curSpeed, 0.1);
            s.vx *= boost;
            s.vy *= boost;
          }

          s.x += s.vx * dtSec;
          s.y += s.vy * dtSec;

          // Seamless edge wraparound
          const pad = 16;
          if (s.x < -pad) s.x = width + pad;
          else if (s.x > width + pad) s.x = -pad;
          if (s.y < -pad) s.y = height + pad;
          else if (s.y > height + pad) s.y = -pad;
        }
      }

      // Render glowing stars sorted lightly by sprite cache
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < count; i++) {
        const s = stars[i];
        const twinkle = prefersReducedMotion
          ? 0.85
          : 0.7 + 0.3 * Math.sin(elapsedSec * s.twinkleSpeed + s.twinklePhase);
        const alpha = Math.min(1, s.baseAlpha * twinkle);
        const drawSize = s.radius * 8.2;
        ctx.globalAlpha = alpha;
        ctx.drawImage(
          sprites[s.colorIndex],
          s.x - drawSize * 0.5,
          s.y - drawSize * 0.5,
          drawSize,
          drawSize
        );
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };

    const tick = (now: number) => {
      if (isHidden || prefersReducedMotion) return;
      const dtSec = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      renderFrame(dtSec, now / 1000);
      rafId = window.requestAnimationFrame(tick);
    };

    renderFrame(0, lastTime / 1000);
    if (!prefersReducedMotion && !isHidden) {
      rafId = window.requestAnimationFrame(tick);
    }

    const resizeObserver = new ResizeObserver(() => {
      resizeCanvas();
      if (prefersReducedMotion || isHidden) {
        renderFrame(0, performance.now() / 1000);
      }
    });
    resizeObserver.observe(container);

    const handleVisibilityChange = () => {
      isHidden = document.visibilityState === 'hidden';
      if (isHidden) {
        window.cancelAnimationFrame(rafId);
      } else if (!prefersReducedMotion) {
        lastTime = performance.now();
        window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleReducedMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
      window.cancelAnimationFrame(rafId);
      if (prefersReducedMotion) {
        renderFrame(0, performance.now() / 1000);
      } else if (!isHidden) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionMq?.addEventListener?.('change', handleReducedMotionChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reducedMotionMq?.removeEventListener?.('change', handleReducedMotionChange);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
