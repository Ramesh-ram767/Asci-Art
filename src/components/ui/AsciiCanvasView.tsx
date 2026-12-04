import { useEffect, useRef, useState } from 'react';
import { paintAsciiToCanvas, renderAsciiFrame } from '../../engine/asciiEngine';
import type { AsciiFrame, AsciiRenderSettings } from '../../types/ascii';
import { loadImageFromUrl } from '../../utils/imageProcessing';
import './AsciiCanvasView.css';

export interface AsciiCanvasViewProps {
  frame?: AsciiFrame | null;
  imageSrc?: string;
  settings: AsciiRenderSettings;
  targetWidth?: number;
  className?: string;
  alt?: string;
}

export function AsciiCanvasView({
  frame,
  imageSrc,
  settings,
  targetWidth = 840,
  className = '',
  alt = 'Rendered ASCII artwork',
}: AsciiCanvasViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [computedFrame, setComputedFrame] = useState<AsciiFrame | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  useEffect(() => {
    if (frame) {
      setComputedFrame(frame);
      setStatus('ready');
      return;
    }

    if (!imageSrc) {
      setComputedFrame(null);
      setStatus('idle');
      return;
    }

    let cancelled = false;
    setStatus('loading');

    loadImageFromUrl(imageSrc)
      .then((img) => {
        if (cancelled) return;
        const nextFrame = renderAsciiFrame(img, settings);
        setComputedFrame(nextFrame);
        setStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [frame, imageSrc, settings]);

  useEffect(() => {
    const activeFrame = frame ?? computedFrame;
    const canvas = canvasRef.current;
    if (!activeFrame || !canvas) return;

    paintAsciiToCanvas(canvas, activeFrame, {
      targetWidth,
      cosmicBackdrop: true,
      charSize: settings.charSize,
      glowEnabled: settings.glowEnabled,
      glowStrength: settings.glowStrength,
      bloom: settings.bloom ?? 0.2,
      scanlines: settings.scanlines ?? 0,
      filmGrain: settings.filmGrain ?? 0,
      chromaticAberration: settings.chromaticAberration ?? 0,
      vignette: settings.vignette ?? 0.25,
    });
  }, [
    frame,
    computedFrame,
    targetWidth,
    settings.charSize,
    settings.glowEnabled,
    settings.glowStrength,
    settings.bloom,
    settings.scanlines,
    settings.filmGrain,
    settings.chromaticAberration,
    settings.vignette,
  ]);

  return (
    <div className={`ascii-canvas-view ${className}`.trim()}>
      <canvas
        ref={canvasRef}
        className="ascii-canvas-view__canvas"
        aria-label={alt}
        role="img"
      />
      {status === 'loading' && (
        <div className="ascii-canvas-view__overlay">
          <span className="eyebrow">Rendering glyphs…</span>
        </div>
      )}
      {status === 'error' && (
        <div className="ascii-canvas-view__overlay">
          <span className="eyebrow">Unable to render frame</span>
        </div>
      )}
    </div>
  );
}
