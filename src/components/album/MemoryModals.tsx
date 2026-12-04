import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, Trash2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import type { CoupleMemory } from '../../types/ascii';
import './MemoryModals.css';

export interface EditMemoryModalProps {
  memory: CoupleMemory | null;
  onClose: () => void;
  onSave: (
    id: string,
    patch: { title: string; caption: string; date: string }
  ) => Promise<void>;
}

export function EditMemoryModal({
  memory,
  onClose,
  onSave,
}: EditMemoryModalProps) {
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [date, setDate] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!memory) return;
    setTitle(memory.title);
    setCaption(memory.caption || memory.note || '');
    setDate(memory.date || '');
  }, [memory]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!memory) return;
    setIsSaving(true);
    try {
      await onSave(memory.id, {
        title: title.trim() || 'Untitled Memory',
        caption: caption.trim(),
        date: date.trim(),
      });
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(memory)}
      onClose={onClose}
      title="Edit Memory Details"
      subtitle="Our Memories"
      size="md"
    >
      {memory && (
        <form className="memory-edit-form" onSubmit={handleSubmit}>
          <div className="memory-edit-form__preview">
            <img
              src={memory.previewSrc || memory.imageSrc}
              alt={memory.title}
            />
          </div>

          <label className="memory-edit-form__field">
            <span className="tech-label">Memory Name</span>
            <input
              type="text"
              required
              maxLength={64}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give this memory a name"
            />
          </label>

          <label className="memory-edit-form__field">
            <span className="tech-label">Caption</span>
            <textarea
              rows={3}
              maxLength={240}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption, memory, or feeling…"
            />
          </label>

          <div className="memory-edit-form__field">
            <div className="memory-edit-form__date-row">
              <span className="tech-label memory-edit-form__date-label">
                <Calendar size={12} aria-hidden="true" /> Date (Optional)
              </span>
              {date && (
                <button
                  type="button"
                  className="memory-edit-form__clear-date"
                  onClick={() => setDate('')}
                >
                  Clear date
                </button>
              )}
            </div>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <div className="memory-edit-form__actions">
            <Button variant="ghost" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving ? 'Saving…' : 'Save Changes'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export interface DeleteMemoryModalProps {
  memory: CoupleMemory | null;
  onClose: () => void;
  onConfirmDelete: (id: string) => Promise<void>;
}

export function DeleteMemoryModal({
  memory,
  onClose,
  onConfirmDelete,
}: DeleteMemoryModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleConfirm = async () => {
    if (!memory) return;
    setIsDeleting(true);
    try {
      await onConfirmDelete(memory.id);
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      isOpen={Boolean(memory)}
      onClose={onClose}
      title="Remove this memory?"
      subtitle="Confirm Deletion"
      size="md"
    >
      {memory && (
        <div className="memory-delete-confirm">
          <div className="memory-delete-confirm__summary">
            <img
              src={memory.previewSrc || memory.imageSrc}
              alt={memory.title}
              className="memory-delete-confirm__thumb"
            />
            <div className="memory-delete-confirm__info">
              <h4 className="memory-delete-confirm__title">{memory.title}</h4>
              <p className="body-copy memory-delete-confirm__copy">
                This photograph and its caption will be permanently deleted from your
                local album storage.
              </p>
            </div>
          </div>

          <div className="memory-delete-confirm__actions">
            <Button variant="secondary" onClick={onClose} disabled={isDeleting}>
              Keep Memory
            </Button>
            <Button
              variant="danger"
              icon={<Trash2 size={14} />}
              onClick={handleConfirm}
              disabled={isDeleting}
            >
              {isDeleting ? 'Removing…' : 'Delete Memory'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
