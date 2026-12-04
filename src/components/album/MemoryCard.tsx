import { Calendar, Eye, Pencil, Sparkles, Trash2 } from 'lucide-react';
import type { CoupleMemory } from '../../types/ascii';
import './MemoryCard.css';

export type EditorialCardSize = 'standard' | 'featured';

export interface MemoryCardProps {
  memory: CoupleMemory;
  editorialSize?: EditorialCardSize;
  revealDelayClass?: string;
  isVisible?: boolean;
  onViewPhoto: (memory: CoupleMemory) => void;
  onCreateAscii: (memory: CoupleMemory) => void;
  onEdit: (memory: CoupleMemory) => void;
  onRequestDelete: (memory: CoupleMemory) => void;
  onRefreshSignedUrl?: (memory: CoupleMemory) => void;
}

export function formatOptionalDate(rawDate?: string): string | null {
  if (!rawDate || !rawDate.trim()) return null;
  const trimmed = rawDate.trim();
  // Format ISO YYYY-MM-DD nicely while leaving freeform dates intact
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }
  return trimmed;
}

export function MemoryCard({
  memory,
  editorialSize = 'standard',
  revealDelayClass = '',
  isVisible = true,
  onViewPhoto,
  onCreateAscii,
  onEdit,
  onRequestDelete,
  onRefreshSignedUrl,
}: MemoryCardProps) {
  const displaySrc = memory.previewSrc || memory.imageSrc;
  const caption = (memory.caption || memory.note || '').trim();
  const formattedDate = formatOptionalDate(memory.date);

  return (
    <article
      className={`memory-card memory-card--${editorialSize} reveal ${revealDelayClass} ${
        isVisible ? 'is-visible' : ''
      }`}
    >
      <div className="memory-card__glow" aria-hidden="true" />

      <div
        className="memory-card__media"
        role="button"
        tabIndex={0}
        aria-label={`View photograph: ${memory.title}`}
        onClick={() => onViewPhoto(memory)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onViewPhoto(memory);
          }
        }}
      >
        <img
          src={displaySrc}
          alt={memory.title}
          loading="lazy"
          className="memory-card__img"
          onError={() => onRefreshSignedUrl?.(memory)}
        />

        <div className="memory-card__scrim" aria-hidden="true" />

        {formattedDate && (
          <span className="memory-card__date-pill">
            <Calendar size={11} aria-hidden="true" />
            <span>{formattedDate}</span>
          </span>
        )}

        <div className="memory-card__top-tools">
          <button
            type="button"
            className="memory-card__icon-btn"
            aria-label={`Rename or edit ${memory.title}`}
            title="Rename, add caption or date"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(memory);
            }}
          >
            <Pencil size={13} />
          </button>
          <button
            type="button"
            className="memory-card__icon-btn memory-card__icon-btn--danger"
            aria-label={`Delete ${memory.title}`}
            title="Delete photograph"
            onClick={(e) => {
              e.stopPropagation();
              onRequestDelete(memory);
            }}
          >
            <Trash2 size={13} />
          </button>
        </div>

        <span className="memory-card__view-hint" aria-hidden="true">
          <Eye size={13} /> Open moment
        </span>
      </div>

      <div className="memory-card__body">
        <div className="memory-card__text">
          <h3 className="memory-card__title">{memory.title}</h3>
          {caption ? (
            <p className="memory-card__caption">{caption}</p>
          ) : (
            <button
              type="button"
              className="memory-card__add-caption"
              onClick={() => onEdit(memory)}
            >
              + Add a caption or date…
            </button>
          )}
        </div>

        <div className="memory-card__actions">
          <button
            type="button"
            className="memory-card__btn memory-card__btn--ascii"
            onClick={() => onCreateAscii(memory)}
            title="Transform this photo into ASCII art in the Studio"
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>Create ASCII Art</span>
          </button>

          <button
            type="button"
            className="memory-card__btn memory-card__btn--view"
            onClick={() => onViewPhoto(memory)}
          >
            <Eye size={14} aria-hidden="true" />
            <span>View photo</span>
          </button>

          <button
            type="button"
            className="memory-card__btn memory-card__btn--delete"
            onClick={() => onRequestDelete(memory)}
            aria-label={`Delete ${memory.title}`}
            title="Delete memory"
          >
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
