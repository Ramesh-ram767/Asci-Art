import { useEffect } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { CoupleMemory } from '../../types/ascii';
import { formatOptionalDate } from './MemoryCard';
import './PhotoLightbox.css';

export interface PhotoLightboxProps {
  memories: CoupleMemory[];
  activeIndex: number | null;
  suspendKeyboard?: boolean;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
  onCreateAscii: (memory: CoupleMemory) => void;
  onEdit: (memory: CoupleMemory) => void;
  onRequestDelete: (memory: CoupleMemory) => void;
  onRefreshSignedUrl?: (memory: CoupleMemory) => void;
}

export function PhotoLightbox({
  memories,
  activeIndex,
  suspendKeyboard = false,
  onClose,
  onNavigate,
  onCreateAscii,
  onEdit,
  onRequestDelete,
  onRefreshSignedUrl,
}: PhotoLightboxProps) {
  const isOpen =
    activeIndex !== null && activeIndex >= 0 && activeIndex < memories.length;
  const memory = isOpen ? memories[activeIndex] : null;
  const total = memories.length;

  // Lock background scroll while lightbox is open
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Keyboard navigation: ESC to close, Left/Right arrows for prev/next
  useEffect(() => {
    if (!isOpen || suspendKeyboard || activeIndex === null) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowLeft' && total > 1) {
        event.preventDefault();
        onNavigate((activeIndex - 1 + total) % total);
      } else if (event.key === 'ArrowRight' && total > 1) {
        event.preventDefault();
        onNavigate((activeIndex + 1) % total);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, suspendKeyboard, activeIndex, total, onClose, onNavigate]);

  if (!isOpen || !memory || activeIndex === null) return null;

  const formattedDate = formatOptionalDate(memory.date);
  const caption = (memory.caption || memory.note || '').trim();

  const handlePrev = () => {
    if (total <= 1) return;
    onNavigate((activeIndex - 1 + total) % total);
  };

  const handleNext = () => {
    if (total <= 1) return;
    onNavigate((activeIndex + 1) % total);
  };

  return (
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Viewing photograph: ${memory.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="lightbox-shell">
        <header className="lightbox-topbar">
          <div className="lightbox-counter tech-label">
            <span>
              {String(activeIndex + 1).padStart(2, '0')} /{' '}
              {String(total).padStart(2, '0')}
            </span>
            {formattedDate && (
              <span className="lightbox-counter__date">
                <Calendar size={12} aria-hidden="true" />
                {formattedDate}
              </span>
            )}
          </div>

          <button
            type="button"
            className="lightbox-close"
            onClick={onClose}
            aria-label="Close photo viewer"
          >
            <X size={20} />
          </button>
        </header>

        <div
          className="lightbox-stage"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
        >
          {total > 1 && (
            <button
              type="button"
              className="lightbox-nav lightbox-nav--prev"
              onClick={handlePrev}
              aria-label="Previous photograph"
            >
              <ChevronLeft size={22} />
            </button>
          )}

          <figure key={memory.id} className="lightbox-figure">
            <div className="lightbox-figure__aura" aria-hidden="true" />
            <img
              src={memory.imageSrc}
              alt={memory.title}
              className="lightbox-figure__img"
              onError={() => onRefreshSignedUrl?.(memory)}
            />
          </figure>

          {total > 1 && (
            <button
              type="button"
              className="lightbox-nav lightbox-nav--next"
              onClick={handleNext}
              aria-label="Next photograph"
            >
              <ChevronRight size={22} />
            </button>
          )}
        </div>

        <footer className="lightbox-footer">
          <div className="lightbox-meta">
            <h3 className="lightbox-title">{memory.title}</h3>
            {caption && <p className="lightbox-caption">“{caption}”</p>}
          </div>

          <div className="lightbox-actions">
            <button
              type="button"
              className="lightbox-btn lightbox-btn--primary"
              onClick={() => onCreateAscii(memory)}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>Create ASCII Art</span>
            </button>

            <button
              type="button"
              className="lightbox-btn lightbox-btn--secondary"
              onClick={() => onEdit(memory)}
            >
              <Pencil size={14} aria-hidden="true" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              className="lightbox-btn lightbox-btn--danger"
              onClick={() => onRequestDelete(memory)}
              aria-label={`Delete ${memory.title}`}
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
