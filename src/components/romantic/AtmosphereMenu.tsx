import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { RomanticAtmosphereSettings } from '../../types/ascii';
import './AtmosphereMenu.css';

export interface AtmosphereMenuProps {
  atmosphere: RomanticAtmosphereSettings;
  onChange: (next: RomanticAtmosphereSettings) => void;
}

export function AtmosphereMenu({ atmosphere, onChange }: AtmosphereMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = (key: keyof RomanticAtmosphereSettings) => {
    onChange({ ...atmosphere, [key]: !atmosphere[key] });
  };

  return (
    <div ref={wrapRef} className="atmosphere-menu">
      <button
        type="button"
        className={`atmosphere-menu__trigger ${open ? 'is-open' : ''}`}
        aria-expanded={open}
        aria-label="Atmosphere settings"
        onClick={() => setOpen((prev) => !prev)}
        title="Customize cosmic atmosphere & romantic details"
      >
        <Sparkles size={13} aria-hidden="true" />
        <span className="atmosphere-menu__label">Atmosphere</span>
      </button>

      {open && (
        <div className="atmosphere-menu__popover" role="dialog" aria-label="Atmosphere options">
          <span className="eyebrow atmosphere-menu__heading">Cosmic Atmosphere</span>

          <label className="atmosphere-menu__item">
            <span>Floating Hearts</span>
            <input
              type="checkbox"
              checked={atmosphere.floatingHearts}
              onChange={() => toggle('floatingHearts')}
            />
          </label>

          <label className="atmosphere-menu__item">
            <span>Shooting Stars</span>
            <input
              type="checkbox"
              checked={atmosphere.shootingStars}
              onChange={() => toggle('shootingStars')}
            />
          </label>

          <label className="atmosphere-menu__item">
            <span>Light Particles</span>
            <input
              type="checkbox"
              checked={atmosphere.lightParticles}
              onChange={() => toggle('lightParticles')}
            />
          </label>

          <label className="atmosphere-menu__item">
            <span>Glowing Heart Cursor</span>
            <input
              type="checkbox"
              checked={atmosphere.heartCursor}
              onChange={() => toggle('heartCursor')}
            />
          </label>
        </div>
      )}
    </div>
  );
}
