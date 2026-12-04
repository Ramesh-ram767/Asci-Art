import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../animations/motion';
import {
  DEFAULT_ATMOSPHERE_SETTINGS,
  type RomanticAtmosphereSettings,
} from '../../types/ascii';
import './AmbientField.css';

interface Star {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  baseAlpha: number;
  phase: number;
  twinkleSpeed: number;
}

interface FloatingParticle {
  x: number;
  y: number;
  vy: number;
  vx: number;
  size: number;
  alpha: number;
  color: string;
  char: string | null;
  isHeart: boolean;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  length: number;
}

interface CursorHeart {
  x: number;
  y: number;
  vy: number;
  alpha: number;
  size: number;
}

export interface AmbientFieldProps {
  atmosphere?: RomanticAtmosphereSettings;
}

const PARTICLE_COLORS = [
  '168, 85, 247',
  '255, 79, 216',
  '66, 232, 255',
  '244, 242, 255',
];

const MICRO_GLYPHS = ['·', '✦', ':', '+', '✧'];

export function AmbientField({
  atmosphere = DEFAULT_ATMOSPHERE_SETTINGS,
}: AmbientFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const atmosphereRef = useRef(atmosphere);
  atmosphereRef.current = atmosphere;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = prefersReducedMotion();
    const isFinePointer =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: fine)').matches;

    let animId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const starCount = Math.min(100, Math.max(44, Math.floor((width * height) / 18000)));
    const stars: Star[] = Array.from({ length: starCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 0.45 + Math.random() * 1.05,
      vx: (Math.random() - 0.5) * 0.04,
      vy: -0.02 - Math.random() * 0.045,
      baseAlpha: 0.14 + Math.random() * 0.36,
      phase: Math.random() * Math.PI * 2,
      twinkleSpeed: 0.004 + Math.random() * 0.008,
    }));

    const particleCount = Math.min(34, Math.max(16, Math.floor(width / 48)));
    const particles: FloatingParticle[] = Array.from({ length: particleCount }, (_, i) => {
      const isHeart = i % 6 === 0;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vy: 0.07 + Math.random() * 0.14,
        vx: (Math.random() - 0.5) * 0.06,
        size: 0.9 + Math.random() * 1.35,
        alpha: isHeart ? 0.14 + Math.random() * 0.14 : 0.1 + Math.random() * 0.2,
        color: isHeart ? '255, 110, 196' : PARTICLE_COLORS[i % PARTICLE_COLORS.length],
        char: isHeart ? '♡' : i % 3 === 0 ? MICRO_GLYPHS[i % MICRO_GLYPHS.length] : null,
        isHeart,
      };
    });

    let shootingStar: ShootingStar | null = null;
    let nextShootingStarAt = performance.now() + 4500;
    const cursorHearts: CursorHeart[] = [];
    let lastCursorEmit = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (
        reduced ||
        !isFinePointer ||
        !atmosphereRef.current.heartCursor ||
        e.pointerType !== 'mouse'
      ) {
        return;
      }
      const now = performance.now();
      if (now - lastCursorEmit < 75) return;
      lastCursorEmit = now;
      if (cursorHearts.length > 14) cursorHearts.shift();
      cursorHearts.push({
        x: e.clientX,
        y: e.clientY,
        vy: -0.45 - Math.random() * 0.35,
        alpha: 0.65,
        size: 10 + Math.random() * 4,
      });
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let frame = 0;

    const draw = (now: number) => {
      if (document.hidden) {
        animId = window.requestAnimationFrame(draw);
        return;
      }

      const opts = atmosphereRef.current;
      ctx.clearRect(0, 0, width, height);
      frame += 1;

      // Subtle moving starfield
      for (const s of stars) {
        if (!reduced) {
          s.x += s.vx;
          s.y += s.vy;
          if (s.y < -4) s.y = height + 4;
          if (s.x < -4) s.x = width + 4;
          if (s.x > width + 4) s.x = -4;
        }
        const twinkle = reduced
          ? 1
          : 0.65 + 0.35 * Math.sin(s.phase + frame * s.twinkleSpeed);
        ctx.fillStyle = `rgba(244, 242, 255, ${(s.baseAlpha * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Tiny floating light particles & subtle hearts
      ctx.font = '11px "JetBrains Mono", monospace';
      for (const p of particles) {
        if (p.isHeart && !opts.floatingHearts) continue;
        if (!p.isHeart && !opts.lightParticles) continue;

        if (!reduced) {
          p.y -= p.vy;
          p.x += p.vx;
          if (p.y < -18) {
            p.y = height + 18;
            p.x = Math.random() * width;
          }
          if (p.x < -18) p.x = width + 18;
          if (p.x > width + 18) p.x = -18;
        }

        ctx.fillStyle = `rgba(${p.color}, ${p.alpha})`;
        if (p.char) {
          ctx.fillText(p.char, p.x, p.y);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Delicate shooting stars
      if (!reduced && opts.shootingStars) {
        if (!shootingStar && now >= nextShootingStarAt) {
          shootingStar = {
            x: width * (0.15 + Math.random() * 0.65),
            y: height * (0.06 + Math.random() * 0.25),
            vx: 5.2 + Math.random() * 2.5,
            vy: 2.1 + Math.random() * 1.4,
            life: 0,
            maxLife: 48,
            length: 76,
          };
          nextShootingStarAt = now + 8000 + Math.random() * 6500;
        }

        if (shootingStar) {
          shootingStar.x += shootingStar.vx;
          shootingStar.y += shootingStar.vy;
          shootingStar.life += 1;

          const progress = shootingStar.life / shootingStar.maxLife;
          const alpha = Math.sin(progress * Math.PI) * 0.68;
          const norm = Math.hypot(shootingStar.vx, shootingStar.vy) || 1;
          const tx = shootingStar.x - (shootingStar.vx / norm) * shootingStar.length;
          const ty = shootingStar.y - (shootingStar.vy / norm) * shootingStar.length;

          const grad = ctx.createLinearGradient(tx, ty, shootingStar.x, shootingStar.y);
          grad.addColorStop(0, 'rgba(168, 85, 247, 0)');
          grad.addColorStop(0.7, `rgba(255, 110, 212, ${(alpha * 0.55).toFixed(3)})`);
          grad.addColorStop(1, `rgba(244, 242, 255, ${alpha.toFixed(3)})`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(shootingStar.x, shootingStar.y);
          ctx.stroke();

          if (shootingStar.life >= shootingStar.maxLife) {
            shootingStar = null;
          }
        }
      }

      // Optional glowing heart cursor trail
      if (!reduced && opts.heartCursor && cursorHearts.length > 0) {
        for (let i = cursorHearts.length - 1; i >= 0; i--) {
          const ch = cursorHearts[i];
          ch.y += ch.vy;
          ch.alpha -= 0.022;
          if (ch.alpha <= 0.02) {
            cursorHearts.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.font = `${Math.round(ch.size)}px sans-serif`;
          ctx.shadowColor = `rgba(255, 79, 216, ${ch.alpha.toFixed(2)})`;
          ctx.shadowBlur = 10;
          ctx.fillStyle = `rgba(255, 168, 232, ${ch.alpha.toFixed(2)})`;
          ctx.fillText('♡', ch.x - 4, ch.y - 4);
          ctx.restore();
        }
      }

      if (!reduced) {
        animId = window.requestAnimationFrame(draw);
      }
    };

    animId = window.requestAnimationFrame(draw);

    return () => {
      if (animId) window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return (
    <div className="ambient-field" aria-hidden="true">
      <div className="ambient-field__aura ambient-field__aura--purple" />
      <div className="ambient-field__aura ambient-field__aura--pink" />
      <div className="ambient-field__aura ambient-field__aura--cyan" />
      <canvas ref={canvasRef} className="ambient-field__canvas" />
      <div className="ambient-field__noise" />
    </div>
  );
}
