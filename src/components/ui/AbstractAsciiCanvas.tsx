import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../animations/motion';
import './AbstractAsciiCanvas.css';

export interface AbstractAsciiCanvasProps {
  variant?: 'constellation' | 'nebula';
  label?: string;
}

const RAMP = ' .·:*+=?%#@✦';

/**
 * Purely procedural, animated abstract ASCII composition (no photographs).
 * Used on the landing page showcase and studio empty state.
 */
export function AbstractAsciiCanvas({
  variant = 'nebula',
  label = 'GENERATIVE ASCII COMPOSITION · NO PHOTO LOADED',
}: AbstractAsciiCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    const cols = 74;
    const rows = 36;
    const width = 860;
    const cellW = width / cols;
    const cellH = cellW / 0.56;
    const height = Math.round(rows * cellH);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.aspectRatio = `${width} / ${height}`;

    let animId = 0;
    let t = 0;
    let isVisibleInViewport = true;

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisibleInViewport = entries[0]?.isIntersecting ?? true;
            },
            { threshold: 0.05 }
          )
        : null;
    observer?.observe(canvas);

    const render = () => {
      if (document.hidden || !isVisibleInViewport) {
        if (!reduced) {
          animId = window.requestAnimationFrame(render);
        }
        return;
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#050508';
      ctx.fillRect(0, 0, width, height);

      ctx.font = `500 ${Math.max(8, cellH * 0.88)}px "JetBrains Mono", monospace`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';

      for (let y = 0; y < rows; y++) {
        const ny = (y / rows) * 2 - 1;
        for (let x = 0; x < cols; x++) {
          const nx = (x / cols) * 2 - 1;

          let intensity = 0;
          let colorMix = 0;

          if (variant === 'constellation') {
            // Twin orbital rings + gentle harmonic ribbon
            const d1 = Math.hypot(nx + 0.24, ny * 1.15);
            const d2 = Math.hypot(nx - 0.24, ny * 1.15);
            const ring1 = Math.exp(-Math.pow((d1 - 0.52) * 7.5, 2));
            const ring2 = Math.exp(-Math.pow((d2 - 0.52) * 7.5, 2));
            const wave =
              Math.exp(-Math.pow((ny - Math.sin(nx * 3.1 + t * 0.9) * 0.28) * 6.5, 2)) *
              0.65;
            intensity = Math.min(1, ring1 * 0.92 + ring2 * 0.92 + wave);
            colorMix = (nx + 1) * 0.5;
          } else {
            // Serene celestial nebula interference field
            const v1 = Math.sin(nx * 2.9 + t * 0.65) * Math.cos(ny * 2.4 - t * 0.45);
            const dist = Math.hypot(nx * 0.9, ny * 1.15);
            const core = Math.exp(-dist * dist * 2.1);
            const ripple = 0.5 + 0.5 * Math.sin(dist * 6.5 - t * 1.1 + v1 * 1.6);
            intensity = Math.max(0, Math.min(1, core * 0.78 + ripple * core * 0.52));
            colorMix = 0.5 + 0.5 * Math.sin(nx * 1.8 - ny * 1.3 + t * 0.35);
          }

          if (intensity < 0.09) continue;

          const charIdx = Math.min(
            RAMP.length - 1,
            Math.max(1, Math.floor(intensity * (RAMP.length - 1)))
          );
          const char = RAMP[charIdx];

          // Interpolate subtly between violet (#6d28d9), pink (#ff4fd8), cyan (#42e8ff)
          const r = Math.round(109 + colorMix * 146 - intensity * 20);
          const g = Math.round(40 + intensity * 145 + colorMix * 45);
          const b = Math.round(217 + intensity * 38);

          ctx.fillStyle = `rgba(${Math.min(255, r)}, ${Math.min(255, g)}, ${Math.min(255, b)}, ${Math.min(1, 0.25 + intensity * 0.8)})`;
          ctx.fillText(char, x * cellW, y * cellH);
        }
      }

      ctx.restore();

      if (!reduced) {
        t += 0.018;
        animId = window.requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      if (animId) window.cancelAnimationFrame(animId);
      observer?.disconnect();
    };
  }, [variant]);

  return (
    <div className="abstract-ascii">
      <canvas
        ref={canvasRef}
        className="abstract-ascii__canvas"
        role="img"
        aria-label="Animated abstract ASCII light composition"
      />
      <div className="abstract-ascii__caption">
        <span className="tech-label">{label}</span>
      </div>
    </div>
  );
}
