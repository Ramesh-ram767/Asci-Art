import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye } from 'lucide-react';
import { prefersReducedMotion } from '../../animations/motion';
import { paintAsciiToCanvas } from '../../engine/asciiEngine';
import type {
  AsciiFrame,
  AsciiRenderSettings,
  TransitionRevealStyle,
  TransitionSettings,
} from '../../types/ascii';
import './CinematicAsciiStage.css';

export type StageMode = 'ascii' | 'original' | 'split' | 'transform';

interface TransitionCell {
  x: number;
  y: number;
  char: string;
  r: number;
  g: number;
  b: number;
  origR: number;
  origG: number;
  origB: number;
  lum: number;
  driftX: number;
  driftY: number;
  curlX: number;
  curlY: number;
  delay: number;
}

interface AmbientStageParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  color: string;
}

export interface CinematicAsciiStageProps {
  image: HTMLImageElement;
  imageSrc: string;
  frame: AsciiFrame;
  settings: AsciiRenderSettings;
  transitionSettings: TransitionSettings;
  mode: StageMode;
  transitionRunId: number;
  splitPercent: number;
  magicRunId?: number;
  magicWhisper?: string | null;
  onSplitPercentChange: (val: number) => void;
  onTransitionComplete?: () => void;
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  alt: string;
}

type PhaseStep = 1 | 2 | 3 | 4 | 5;

const PHASE_LABELS: Record<PhaseStep, string> = {
  1: '01 · PHOTO REVEAL',
  2: '02 · PIXEL DISINTEGRATION',
  3: '03 · CHARACTER FORMATION',
  4: '04 · RECONSTRUCTION',
  5: 'A MEMORY, WRITTEN IN LIGHT',
};

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutSine(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

function computeDelayFactor(
  x: number,
  y: number,
  w: number,
  h: number,
  lum: number,
  style: TransitionRevealStyle
): number {
  switch (style) {
    case 'shadows-first':
      return lum * 0.85;
    case 'radial-bloom': {
      const dx = x / Math.max(1, w) - 0.5;
      const dy = y / Math.max(1, h) - 0.5;
      return Math.min(1, Math.hypot(dx, dy) * 1.45);
    }
    case 'scan-sweep':
      return (y / Math.max(1, h)) * 0.85;
    case 'highlights-first':
    default:
      return (1 - lum) * 0.85;
  }
}

function interpolateAsciiFrames(
  from: AsciiFrame,
  to: AsciiFrame,
  t: number
): AsciiFrame {
  if (from.width !== to.width || from.height !== to.height) {
    return to;
  }
  const eased = easeInOutSine(t);
  const rows = to.rows.map((toRow, y) => {
    const fromRow = from.rows[y];
    return toRow.map((cell, x) => {
      const prev = fromRow[x];
      return {
        ...cell,
        r: Math.round(prev.r + (cell.r - prev.r) * eased),
        g: Math.round(prev.g + (cell.g - prev.g) * eased),
        b: Math.round(prev.b + (cell.b - prev.b) * eased),
      };
    });
  });

  return {
    ...to,
    rows,
  };
}

export function CinematicAsciiStage({
  image,
  imageSrc,
  frame,
  settings,
  transitionSettings,
  mode,
  transitionRunId,
  splitPercent,
  magicRunId = 0,
  magicWhisper = null,
  onSplitPercentChange,
  onTransitionComplete,
  onCanvasReady,
  alt,
}: CinematicAsciiStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prevFrameRef = useRef<AsciiFrame | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0.5,
    y: 0.5,
    active: false,
  });
  const rippleRef = useRef<{ x: number; y: number; startAt: number } | null>(null);
  const magicUntilRef = useRef<number>(0);

  const [phaseStep, setPhaseStep] = useState<PhaseStep>(5);
  const [showFinalTag, setShowFinalTag] = useState(true);
  const [touchPulse, setTouchPulse] = useState(false);
  const [rippleWake, setRippleWake] = useState(0);
  const [isPeekingOriginal, setIsPeekingOriginal] = useState(false);

  const stageParticles = useMemo<AmbientStageParticle[]>(() => {
    const colors = ['168, 85, 247', '255, 79, 216', '66, 232, 255', '244, 242, 255'];
    return Array.from({ length: 26 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      vx: ((i % 7) - 3) * 0.008,
      vy: -(0.012 + (i % 5) * 0.006),
      size: 1.0 + (i % 3) * 0.55,
      phase: i * 0.9,
      color: colors[i % colors.length],
    }));
  }, []);

  useEffect(() => {
    onCanvasReady?.(canvasRef.current);
    return () => onCanvasReady?.(null);
  }, [onCanvasReady, mode]);

  useEffect(() => {
    if (magicRunId > 0) {
      magicUntilRef.current = performance.now() + 4400;
    }
  }, [magicRunId]);

  const transitionCells = useMemo<TransitionCell[]>(() => {
    const cells: TransitionCell[] = [];
    for (let y = 0; y < frame.height; y++) {
      const row = frame.rows[y];
      for (let x = 0; x < frame.width; x++) {
        const cell = row[x];
        if (cell.char === ' ' || cell.lum < 0.03) continue;

        const seed = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const frac = seed - Math.floor(seed);
        const angle = frac * Math.PI * 2;
        const dist = 5 + frac * 13 * (0.4 + settings.particleIntensity * 0.85);
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist - 4;

        cells.push({
          x,
          y,
          char: cell.char,
          r: cell.r,
          g: cell.g,
          b: cell.b,
          origR: cell.origR,
          origG: cell.origG,
          origB: cell.origB,
          lum: cell.lum,
          driftX: dx,
          driftY: dy,
          // Gentle perpendicular curl component for fluid Active-Theory-inspired drift
          curlX: -dy * 0.45,
          curlY: dx * 0.45,
          delay: computeDelayFactor(
            x,
            y,
            frame.width,
            frame.height,
            cell.lum,
            transitionSettings.revealStyle
          ),
        });
      }
    }
    return cells;
  }, [frame, transitionSettings.revealStyle, settings.particleIntensity]);

  // Smooth color transitions + interactive pointer spotlight + click ripple + magic burst
  useEffect(() => {
    if (mode !== 'ascii' && mode !== 'split') {
      prevFrameRef.current = frame;
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;

    const reduced = prefersReducedMotion();
    const fromFrame = prevFrameRef.current;
    const shouldAnimateColors =
      !reduced &&
      fromFrame &&
      fromFrame !== frame &&
      fromFrame.width === frame.width &&
      fromFrame.height === frame.height;

    const colorAnimStart = performance.now();
    const colorAnimDuration = 380;
    const rippleDuration = 850;
    let animId = 0;
    let lastDraw = 0;

    const renderStaticOrLive = (now: number) => {
      if (document.hidden) {
        animId = window.requestAnimationFrame(renderStaticOrLive);
        return;
      }

      const colorProgress = shouldAnimateColors
        ? Math.min(1, (now - colorAnimStart) / colorAnimDuration)
        : 1;

      const activeFrame =
        shouldAnimateColors && colorProgress < 1
          ? interpolateAsciiFrames(fromFrame, frame, colorProgress)
          : frame;

      const magicRemaining = Math.max(0, magicUntilRef.current - now);
      const magicBoost =
        magicRemaining > 0
          ? Math.sin((1 - magicRemaining / 4400) * Math.PI) * 0.95
          : 0;

      let activeRipple: { x: number; y: number; progress: number } | null = null;
      if (rippleRef.current) {
        const rp = (now - rippleRef.current.startAt) / rippleDuration;
        if (rp < 1) {
          activeRipple = {
            x: rippleRef.current.x,
            y: rippleRef.current.y,
            progress: easeOutCubic(rp),
          };
        } else {
          rippleRef.current = null;
        }
      }

      const hasFastDriver =
        colorProgress < 1 ||
        pointerRef.current.active ||
        magicRemaining > 0 ||
        activeRipple !== null;

      const hasAnyAmbient =
        !reduced && (hasFastDriver || settings.particleIntensity > 0.05);

      if (now - lastDraw >= 38 || hasFastDriver) {
        lastDraw = now;
        paintAsciiToCanvas(canvas, activeFrame, {
          targetWidth: 1040,
          cosmicBackdrop: true,
          charSize: settings.charSize,
          glowEnabled: settings.glowEnabled,
          glowStrength: settings.glowStrength,
          bloom: settings.bloom,
          scanlines: settings.scanlines,
          filmGrain: settings.filmGrain,
          chromaticAberration: settings.chromaticAberration,
          vignette: settings.vignette,
          pointerLight: pointerRef.current,
          ripple: activeRipple,
          timeSec: now * 0.001,
          magicBoost,
        });

        if (settings.particleIntensity > 0.05 || magicBoost > 0.05) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const w = canvas.width / dpr;
            const h = canvas.height / dpr;
            const count = Math.min(
              stageParticles.length,
              Math.round(
                stageParticles.length *
                  Math.min(1, settings.particleIntensity + magicBoost * 0.6)
              )
            );
            const tSec = now * 0.001;
            ctx.save();
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            for (let i = 0; i < count; i++) {
              const p = stageParticles[i];
              const px = (((p.x + p.vx * tSec) % 1) + 1) % 1;
              const py = (((p.y + p.vy * tSec) % 1) + 1) % 1;
              const alpha =
                (0.12 + 0.14 * Math.sin(tSec * 1.8 + p.phase) + magicBoost * 0.35) *
                Math.max(0.25, settings.particleIntensity);
              ctx.fillStyle = `rgba(${p.color}, ${Math.min(0.72, alpha).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(px * w, py * h, p.size + magicBoost * 0.75, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        }
      }

      if (colorProgress >= 1) {
        prevFrameRef.current = frame;
      }

      if (hasAnyAmbient) {
        animId = window.requestAnimationFrame(renderStaticOrLive);
      }
    };

    setPhaseStep(5);
    setShowFinalTag(true);

    if (reduced) {
      paintAsciiToCanvas(canvas, frame, {
        targetWidth: 1040,
        cosmicBackdrop: true,
        charSize: settings.charSize,
        glowEnabled: settings.glowEnabled,
        glowStrength: settings.glowStrength,
        bloom: settings.bloom,
        scanlines: settings.scanlines,
        filmGrain: settings.filmGrain,
        chromaticAberration: settings.chromaticAberration,
        vignette: settings.vignette,
      });
      prevFrameRef.current = frame;
      return;
    }

    animId = window.requestAnimationFrame(renderStaticOrLive);

    return () => {
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, [
    mode,
    frame,
    magicRunId,
    rippleWake,
    stageParticles,
    settings.charSize,
    settings.glowEnabled,
    settings.glowStrength,
    settings.bloom,
    settings.scanlines,
    settings.filmGrain,
    settings.chromaticAberration,
    settings.particleIntensity,
    settings.vignette,
  ]);

  // 5-Step Cinematic Image-to-ASCII Transformation loop
  useEffect(() => {
    if (mode !== 'transform') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    prevFrameRef.current = frame;

    if (prefersReducedMotion()) {
      paintAsciiToCanvas(canvas, frame, {
        targetWidth: 1040,
        cosmicBackdrop: true,
        charSize: settings.charSize,
        glowEnabled: settings.glowEnabled,
        glowStrength: settings.glowStrength,
        bloom: settings.bloom,
        scanlines: settings.scanlines,
        filmGrain: settings.filmGrain,
        chromaticAberration: settings.chromaticAberration,
        vignette: settings.vignette,
      });
      setPhaseStep(5);
      setShowFinalTag(true);
      onTransitionComplete?.();
      return;
    }

    const targetWidth = 1040;
    const cellWidth = targetWidth / frame.width;
    const cellHeight = cellWidth / 0.54;
    const targetHeight = Math.round(frame.height * cellHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.round(targetWidth * dpr);
    canvas.height = Math.round(targetHeight * dpr);
    canvas.style.aspectRatio = `${targetWidth} / ${targetHeight}`;

    const durationMs = Math.max(
      2000,
      Math.min(5000, transitionSettings.durationSec * 1000)
    );
    const fontSize = Math.max(5.5, cellHeight * 0.92 * settings.charSize);
    const fontString = `500 ${fontSize}px "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;

    let animId = 0;
    let startTs = 0;
    let lastPhase: PhaseStep = 1;
    setPhaseStep(1);
    setShowFinalTag(false);

    const tick = (now: number) => {
      if (document.hidden) {
        animId = window.requestAnimationFrame(tick);
        return;
      }

      if (!startTs) startTs = now;
      const elapsed = now - startTs;
      const p = Math.min(1, elapsed / durationMs);

      let nextPhase: PhaseStep = 1;
      if (p >= 0.98) nextPhase = 5;
      else if (p >= 0.76) nextPhase = 4;
      else if (p >= 0.44) nextPhase = 3;
      else if (p >= 0.18) nextPhase = 2;

      if (nextPhase !== lastPhase) {
        lastPhase = nextPhase;
        setPhaseStep(nextPhase);
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#050508';
      ctx.fillRect(0, 0, targetWidth, targetHeight);

      // STEP 1 & 2: Breathing photograph reveal & soft disintegration fade
      if (p < 0.46) {
        const photoAlpha =
          p < 0.18
            ? easeOutCubic(p / 0.18)
            : 1 - easeInOutSine((p - 0.18) / 0.28);

        if (photoAlpha > 0.01) {
          const zoom = 1.028 - easeOutCubic(Math.min(1, p / 0.35)) * 0.028;
          const dw = targetWidth * zoom;
          const dh = targetHeight * zoom;
          const dx = (targetWidth - dw) * 0.5;
          const dy = (targetHeight - dh) * 0.5;

          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, photoAlpha));
          if (p > 0.2) {
            const blurPx = ((p - 0.2) / 0.26) * 4;
            ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
          }
          ctx.drawImage(image, dx, dy, dw, dh);
          ctx.restore();
        }
      }

      // STEP 2, 3, 4: Curl-flow particles -> Character Formation -> Reconstruction
      if (p >= 0.16) {
        const particlePresence =
          p < 0.44
            ? easeInOutSine((p - 0.16) / 0.28)
            : p < 0.72
            ? 1 - easeInOutSine((p - 0.44) / 0.28)
            : 0;

        const charFormGlobal =
          p < 0.42 ? 0 : Math.min(1, (p - 0.42) / 0.36);

        const settleGlobal =
          p < 0.72 ? 0 : easeOutCubic((p - 0.72) / 0.26);

        const colorBlend =
          p < 0.7 ? 0 : easeInOutSine((p - 0.7) / 0.28);

        ctx.font = fontString;
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';

        for (let i = 0; i < transitionCells.length; i++) {
          const c = transitionCells[i];
          const baseX = c.x * cellWidth;
          const baseY = c.y * cellHeight;

          const driftEnvelope =
            p < 0.44
              ? easeInOutSine((p - 0.16) / 0.28)
              : 1 - easeOutCubic((p - 0.44) / 0.5);

          const curlWave = Math.sin(driftEnvelope * Math.PI);
          const curX = baseX + c.driftX * driftEnvelope + c.curlX * curlWave;
          const curY = baseY + c.driftY * driftEnvelope + c.curlY * curlWave;

          const r = Math.round(c.origR + (c.r - c.origR) * colorBlend);
          const g = Math.round(c.origG + (c.g - c.origG) * colorBlend);
          const b = Math.round(c.origB + (c.b - c.origB) * colorBlend);

          if (particlePresence > 0.04 && settings.particleIntensity > 0.04) {
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(
              particlePresence *
              0.8 *
              Math.max(0.35, settings.particleIntensity)
            ).toFixed(2)})`;
            const radius = Math.max(1.0, cellWidth * 0.24);
            ctx.beginPath();
            ctx.arc(
              curX + cellWidth * 0.4,
              curY + cellHeight * 0.45,
              radius,
              0,
              Math.PI * 2
            );
            ctx.fill();
          }

          if (charFormGlobal > 0) {
            const staggered = Math.max(
              0,
              Math.min(1, (charFormGlobal - c.delay * 0.55) / 0.45)
            );
            const charAlpha = Math.max(settleGlobal, easeOutCubic(staggered));

            if (charAlpha > 0.02) {
              ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${charAlpha.toFixed(3)})`;
              ctx.fillText(c.char, curX, curY);
            }
          }
        }

        // Luminous wavefront filaments matching reveal style
        if (
          transitionSettings.revealStyle === 'scan-sweep' &&
          p >= 0.42 &&
          p <= 0.84
        ) {
          const scanY = ((p - 0.42) / 0.42) * targetHeight;
          const grad = ctx.createLinearGradient(0, scanY - 24, 0, scanY + 6);
          grad.addColorStop(0, 'rgba(66, 232, 255, 0)');
          grad.addColorStop(0.75, 'rgba(66, 232, 255, 0.14)');
          grad.addColorStop(1, 'rgba(255, 79, 216, 0.22)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, scanY - 24, targetWidth, 30);
        } else if (
          transitionSettings.revealStyle === 'radial-bloom' &&
          p >= 0.4 &&
          p <= 0.84
        ) {
          const rp = (p - 0.4) / 0.44;
          const rad = rp * Math.hypot(targetWidth, targetHeight) * 0.56;
          const ringAlpha = Math.sin(rp * Math.PI) * 0.22;
          ctx.strokeStyle = `rgba(255, 110, 216, ${ringAlpha.toFixed(3)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(targetWidth * 0.5, targetHeight * 0.5, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      ctx.restore();

      if (p < 1) {
        animId = window.requestAnimationFrame(tick);
      } else {
        paintAsciiToCanvas(canvas, frame, {
          targetWidth,
          cosmicBackdrop: true,
          charSize: settings.charSize,
          glowEnabled: settings.glowEnabled,
          glowStrength: settings.glowStrength,
          bloom: settings.bloom,
          scanlines: settings.scanlines,
          filmGrain: settings.filmGrain,
          chromaticAberration: settings.chromaticAberration,
          vignette: settings.vignette,
        });
        setPhaseStep(5);
        setShowFinalTag(true);
        onTransitionComplete?.();
      }
    };

    animId = window.requestAnimationFrame(tick);

    return () => {
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, [
    mode,
    transitionRunId,
    image,
    frame,
    transitionCells,
    settings.charSize,
    settings.glowEnabled,
    settings.glowStrength,
    settings.bloom,
    settings.scanlines,
    settings.filmGrain,
    settings.chromaticAberration,
    settings.particleIntensity,
    settings.vignette,
    transitionSettings.durationSec,
    transitionSettings.revealStyle,
    onTransitionComplete,
  ]);

  const stageAspectStyle = {
    aspectRatio: `${frame.sourceWidth} / ${frame.sourceHeight}`,
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    pointerRef.current = {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
      active: true,
    };
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
  };

  const handleStageTapOrClick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'ascii' && mode !== 'split') return;
    // Do not trigger ripple when interacting with split slider or buttons
    if ((e.target as HTMLElement).closest('button, input')) return;

    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    rippleRef.current = { x: nx, y: ny, startAt: performance.now() };
    setRippleWake((n) => n + 1);

    if (e.pointerType !== 'mouse') {
      pointerRef.current = { x: nx, y: ny, active: true };
      setTouchPulse(true);
      window.setTimeout(() => {
        pointerRef.current.active = false;
        setTouchPulse(false);
      }, 1100);
    }
  };

  return (
    <div
      className={`cinematic-stage ${
        mode === 'transform' && phaseStep === 1 ? 'has-photo-aura' : ''
      } ${touchPulse ? 'has-touch-pulse' : ''}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onPointerDown={handleStageTapOrClick}
    >
      {/* Subtle Awwwards exhibition hairline corner ticks */}
      <span className="cinematic-stage__corner cinematic-stage__corner--tl" aria-hidden="true" />
      <span className="cinematic-stage__corner cinematic-stage__corner--tr" aria-hidden="true" />
      <span className="cinematic-stage__corner cinematic-stage__corner--bl" aria-hidden="true" />
      <span className="cinematic-stage__corner cinematic-stage__corner--br" aria-hidden="true" />

      {mode === 'original' && (
        <div className="cinematic-stage__original" style={stageAspectStyle}>
          <img src={imageSrc} alt={alt} className="cinematic-stage__img" />
        </div>
      )}

      {(mode === 'ascii' || mode === 'transform') && (
        <div className="cinematic-stage__canvas-wrap">
          <canvas
            ref={canvasRef}
            className="cinematic-stage__canvas"
            role="img"
            aria-label={alt}
          />
          {mode === 'ascii' && (
            <img
              src={imageSrc}
              alt=""
              aria-hidden="true"
              className={`cinematic-stage__peek-img ${
                isPeekingOriginal ? 'is-visible' : ''
              }`}
            />
          )}
        </div>
      )}

      {mode === 'split' && (
        <div className="cinematic-split">
          <canvas
            ref={canvasRef}
            className="cinematic-stage__canvas"
            role="img"
            aria-label={`ASCII side of ${alt}`}
          />
          <div
            className="cinematic-split__overlay"
            style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
          >
            <img
              src={imageSrc}
              alt={`Original photograph side of ${alt}`}
              className="cinematic-split__img"
            />
          </div>
          <div
            className="cinematic-split__divider"
            style={{ left: `${splitPercent}%` }}
            aria-hidden="true"
          >
            <span className="cinematic-split__handle">⇄</span>
          </div>
          <input
            type="range"
            min={4}
            max={96}
            value={splitPercent}
            onChange={(e) => onSplitPercentChange(Number(e.target.value))}
            className="cinematic-split__scrubber"
            aria-label="Drag to compare original photograph and ASCII art"
          />
        </div>
      )}

      {magicWhisper && (
        <div className="cinematic-stage__magic-whisper" role="status">
          <span className="cinematic-stage__magic-spark" aria-hidden="true">
            ✦
          </span>
          <p>{magicWhisper}</p>
        </div>
      )}

      <div className="cinematic-stage__status-bar">
        <span
          className={`tech-label cinematic-stage__phase ${
            showFinalTag ? 'is-final' : ''
          }`}
        >
          {PHASE_LABELS[phaseStep]}
        </span>

        <div className="cinematic-stage__status-right">
          {mode === 'ascii' && (
            <button
              type="button"
              className={`cinematic-stage__peek-btn ${
                isPeekingOriginal ? 'is-peeking' : ''
              }`}
              onPointerDown={() => setIsPeekingOriginal(true)}
              onPointerUp={() => setIsPeekingOriginal(false)}
              onPointerLeave={() => setIsPeekingOriginal(false)}
              onPointerCancel={() => setIsPeekingOriginal(false)}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  setIsPeekingOriginal(true);
                }
              }}
              onKeyUp={() => setIsPeekingOriginal(false)}
              title="Press and hold to compare with original photograph"
            >
              <Eye size={12} aria-hidden="true" />
              <span>Hold to Peek Photo</span>
            </button>
          )}
          <span className="tech-label cinematic-stage__dims">
            {frame.width} × {frame.height} GLYPHS
          </span>
        </div>
      </div>
    </div>
  );
}
