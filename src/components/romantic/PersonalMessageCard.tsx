import { useState, type FormEvent } from 'react';
import { Check, Pencil, Sparkles, X } from 'lucide-react';
import { useRevealOnScroll } from '../../animations/motion';
import type { PersonalMessage } from '../../types/ascii';
import { Button } from '../ui/Button';
import './PersonalMessageCard.css';

export interface PersonalMessageCardProps {
  value: PersonalMessage;
  onSave: (next: PersonalMessage) => void;
}

export function PersonalMessageCard({
  value,
  onSave,
}: PersonalMessageCardProps) {
  const { ref, isVisible } = useRevealOnScroll<HTMLElement>(0.1);
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(value.title);
  const [message, setMessage] = useState(value.message);
  const [names, setNames] = useState(value.names ?? '');

  const startEditing = () => {
    setTitle(value.title);
    setMessage(value.message);
    setNames(value.names ?? '');
    setIsEditing(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      title:
        title.trim() ||
        'Somewhere between a thousand pixels and a million memories, I would still choose you.',
      message: message.trim(),
      names: names.trim() || undefined,
    });
    setIsEditing(false);
  };

  return (
    <section
      ref={ref}
      className={`personal-dedication reveal ${isVisible ? 'is-visible' : ''}`}
      aria-label="Personal dedication message"
    >
      <div className="personal-dedication__aura" aria-hidden="true" />

      {!isEditing ? (
        <div className="personal-dedication__view">
          <div className="personal-dedication__top">
            <span className="eyebrow">
              <Sparkles size={11} aria-hidden="true" /> DEDICATION NOTE
            </span>
            <button
              type="button"
              className="personal-dedication__edit-btn"
              onClick={startEditing}
              aria-label="Edit personal message"
            >
              <Pencil size={13} aria-hidden="true" />
              <span>Edit Note</span>
            </button>
          </div>

          <h3 className="personal-dedication__title">{value.title}</h3>

          {value.message && (
            <p className="personal-dedication__message">{value.message}</p>
          )}

          {value.names && value.names.trim() && (
            <span className="personal-dedication__names">— {value.names}</span>
          )}
        </div>
      ) : (
        <form className="personal-dedication__form" onSubmit={handleSubmit}>
          <div className="personal-dedication__top">
            <span className="eyebrow">EDIT DEDICATION</span>
            <button
              type="button"
              className="personal-dedication__close"
              onClick={() => setIsEditing(false)}
              aria-label="Cancel editing"
            >
              <X size={15} />
            </button>
          </div>

          <label className="personal-dedication__field">
            <span className="tech-label">Headline</span>
            <input
              type="text"
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Write your main dedication line…"
            />
          </label>

          <label className="personal-dedication__field">
            <span className="tech-label">Personal Message</span>
            <textarea
              rows={3}
              maxLength={400}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write something quiet and true…"
            />
          </label>

          <label className="personal-dedication__field">
            <span className="tech-label">Names (Optional)</span>
            <input
              type="text"
              maxLength={64}
              value={names}
              onChange={(e) => setNames(e.target.value)}
              placeholder="Leave blank if you prefer"
            />
          </label>

          <div className="personal-dedication__actions">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsEditing(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              icon={<Check size={14} />}
            >
              Save Dedication
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
