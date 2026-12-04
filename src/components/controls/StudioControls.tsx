import { useState } from 'react';
import { ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react';
import {
  CHARSET_RAMPS,
  normalizePaletteMode,
  PALETTE_MODES,
} from '../../engine/asciiEngine';
import {
  DEFAULT_ASCII_SETTINGS,
  DEFAULT_TRANSITION_SETTINGS,
  type AsciiRenderSettings,
  type CharsetPreset,
  type ColorPaletteMode,
  type TransitionRevealStyle,
  type TransitionSettings,
} from '../../types/ascii';
import { Button } from '../ui/Button';
import './StudioControls.css';

export interface StudioControlsProps {
  settings: AsciiRenderSettings;
  transitionSettings: TransitionSettings;
  onChange: (next: AsciiRenderSettings) => void;
  onTransitionChange: (next: TransitionSettings) => void;
}

interface SliderControlProps {
  id: string;
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}

function SliderControl({
  id,
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  onChange,
}: SliderControlProps) {
  return (
    <div className="studio-slider">
      <div className="studio-slider__head">
        <label htmlFor={id} className="studio-slider__label">
          {label}
        </label>
        <span className="tech-label studio-slider__value">{valueLabel}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="studio-slider__range"
      />
    </div>
  );
}

const REVEAL_STYLES: Array<{ id: TransitionRevealStyle; label: string }> = [
  { id: 'highlights-first', label: 'Highlights First' },
  { id: 'shadows-first', label: 'Shadows First' },
  { id: 'radial-bloom', label: 'Radial Bloom' },
  { id: 'scan-sweep', label: 'Scan Sweep' },
];

export function StudioControls({
  settings,
  transitionSettings,
  onChange,
  onTransitionChange,
}: StudioControlsProps) {
  const [effectsOpen, setEffectsOpen] = useState(false);

  const activePalette = normalizePaletteMode(settings.palette);

  const update = <K extends keyof AsciiRenderSettings>(
    key: K,
    value: AsciiRenderSettings[K]
  ) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="studio-controls">
      {/* 8 Instant Art Style Presets */}
      <div className="studio-group">
        <div className="studio-group__header">
          <span className="eyebrow">Art Styles</span>
          <span className="tech-label studio-group__hint">1-Click Mood</span>
        </div>
        <div className="studio-palettes">
          {(Object.keys(PALETTE_MODES) as ColorPaletteMode[]).map((mode) => {
            const meta = PALETTE_MODES[mode];
            const active = activePalette === mode;
            return (
              <button
                key={mode}
                type="button"
                className={`studio-palette-btn ${active ? 'is-active' : ''}`}
                onClick={() => update('palette', mode)}
                title={meta.description}
                aria-pressed={active}
              >
                <span className="studio-palette-btn__swatches" aria-hidden="true">
                  {meta.swatches.map((hex) => (
                    <span
                      key={hex}
                      className="studio-palette-btn__dot"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
                <span className="studio-palette-btn__name">{meta.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Character Set */}
      <div className="studio-group">
        <div className="studio-group__header">
          <span className="eyebrow">Glyph Texture</span>
        </div>
        <div className="studio-charsets">
          {(Object.keys(CHARSET_RAMPS) as CharsetPreset[]).map((preset) => {
            const active = settings.charset === preset;
            return (
              <button
                key={preset}
                type="button"
                className={`studio-charset-btn ${active ? 'is-active' : ''}`}
                onClick={() => update('charset', preset)}
                aria-pressed={active}
              >
                {CHARSET_RAMPS[preset].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Essential Quick Sliders */}
      <div className="studio-group">
        <div className="studio-group__header">
          <span className="eyebrow">Core Calibration</span>
        </div>

        <div className="studio-sliders">
          <SliderControl
            id="ctrl-columns"
            label="Character Density"
            valueLabel={`${settings.columns} cols`}
            value={settings.columns}
            min={48}
            max={160}
            step={2}
            onChange={(val) => update('columns', val)}
          />

          <SliderControl
            id="ctrl-color-intensity"
            label="Color Saturation"
            valueLabel={`${Math.round(settings.colorIntensity * 100)}%`}
            value={settings.colorIntensity}
            min={0.4}
            max={1.75}
            step={0.05}
            onChange={(val) => update('colorIntensity', val)}
          />

          {settings.glowEnabled && (
            <SliderControl
              id="ctrl-glow"
              label="Glow Intensity"
              valueLabel={`${Math.round(settings.glowStrength * 100)}%`}
              value={settings.glowStrength}
              min={0.05}
              max={0.7}
              step={0.05}
              onChange={(val) => update('glowStrength', val)}
            />
          )}
        </div>
      </div>

      {/* Collapsible Effects & Optics Drawer */}
      <div className="studio-accordion">
        <button
          type="button"
          className="studio-accordion__trigger"
          aria-expanded={effectsOpen}
          onClick={() => setEffectsOpen((prev) => !prev)}
        >
          <span className="studio-accordion__label">
            <SlidersHorizontal size={14} aria-hidden="true" />
            <span>Effects &amp; Optics</span>
          </span>
          <ChevronDown
            size={15}
            className={`studio-accordion__chevron ${effectsOpen ? 'is-open' : ''}`}
            aria-hidden="true"
          />
        </button>

        {effectsOpen && (
          <div className="studio-accordion__body">
            <div className="studio-sliders">
              <SliderControl
                id="ctrl-bloom"
                label="Bloom"
                valueLabel={`${Math.round(settings.bloom * 100)}%`}
                value={settings.bloom}
                min={0}
                max={0.9}
                step={0.05}
                onChange={(val) => update('bloom', val)}
              />

              <SliderControl
                id="ctrl-particles"
                label="Particle Intensity"
                valueLabel={`${Math.round(settings.particleIntensity * 100)}%`}
                value={settings.particleIntensity}
                min={0}
                max={1}
                step={0.05}
                onChange={(val) => update('particleIntensity', val)}
              />

              <SliderControl
                id="ctrl-vignette"
                label="Vignette"
                valueLabel={`${Math.round(settings.vignette * 100)}%`}
                value={settings.vignette}
                min={0}
                max={0.9}
                step={0.05}
                onChange={(val) => update('vignette', val)}
              />

              <SliderControl
                id="ctrl-scanlines"
                label="Scanlines"
                valueLabel={`${Math.round(settings.scanlines * 100)}%`}
                value={settings.scanlines}
                min={0}
                max={0.85}
                step={0.05}
                onChange={(val) => update('scanlines', val)}
              />

              <SliderControl
                id="ctrl-grain"
                label="Film Grain"
                valueLabel={`${Math.round(settings.filmGrain * 100)}%`}
                value={settings.filmGrain}
                min={0}
                max={0.8}
                step={0.05}
                onChange={(val) => update('filmGrain', val)}
              />

              <SliderControl
                id="ctrl-aberration"
                label="Chromatic Aberration"
                valueLabel={`${Math.round(settings.chromaticAberration * 100)}%`}
                value={settings.chromaticAberration}
                min={0}
                max={0.8}
                step={0.05}
                onChange={(val) => update('chromaticAberration', val)}
              />

              <SliderControl
                id="ctrl-char-size"
                label="Character Size"
                valueLabel={`${settings.charSize.toFixed(2)}×`}
                value={settings.charSize}
                min={0.75}
                max={1.35}
                step={0.05}
                onChange={(val) => update('charSize', val)}
              />

              <SliderControl
                id="ctrl-contrast"
                label="Contrast"
                valueLabel={`${settings.contrast.toFixed(2)}×`}
                value={settings.contrast}
                min={0.65}
                max={1.8}
                step={0.05}
                onChange={(val) => update('contrast', val)}
              />

              <SliderControl
                id="ctrl-brightness"
                label="Brightness"
                valueLabel={
                  settings.brightness >= 0
                    ? `+${Math.round(settings.brightness * 100)}`
                    : `${Math.round(settings.brightness * 100)}`
                }
                value={settings.brightness}
                min={-0.25}
                max={0.25}
                step={0.02}
                onChange={(val) => update('brightness', val)}
              />
            </div>

            <div className="studio-group">
              <div className="studio-group__header">
                <span className="eyebrow">Light Transition</span>
              </div>

              <div className="studio-sliders">
                <SliderControl
                  id="ctrl-duration"
                  label="Duration"
                  valueLabel={`${transitionSettings.durationSec.toFixed(1)}s`}
                  value={transitionSettings.durationSec}
                  min={2.0}
                  max={5.0}
                  step={0.2}
                  onChange={(val) =>
                    onTransitionChange({ ...transitionSettings, durationSec: val })
                  }
                />
              </div>

              <div className="studio-charsets">
                {REVEAL_STYLES.map((style) => {
                  const active = transitionSettings.revealStyle === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      className={`studio-charset-btn ${active ? 'is-active' : ''}`}
                      onClick={() =>
                        onTransitionChange({
                          ...transitionSettings,
                          revealStyle: style.id,
                        })
                      }
                      aria-pressed={active}
                    >
                      {style.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Toggles */}
      <div className="studio-footer-bar">
        <div className="studio-toggles-row">
          <label className="studio-toggle">
            <input
              type="checkbox"
              checked={settings.glowEnabled}
              onChange={(e) => update('glowEnabled', e.target.checked)}
            />
            <span>Glow</span>
          </label>

          <label className="studio-toggle">
            <input
              type="checkbox"
              checked={settings.invert}
              onChange={(e) => update('invert', e.target.checked)}
            />
            <span>Invert</span>
          </label>
        </div>

        <Button
          variant="ghost"
          size="sm"
          icon={<RotateCcw size={13} />}
          onClick={() => {
            onChange({ ...DEFAULT_ASCII_SETTINGS });
            onTransitionChange({ ...DEFAULT_TRANSITION_SETTINGS });
          }}
        >
          Reset
        </Button>
      </div>
    </div>
  );
}
