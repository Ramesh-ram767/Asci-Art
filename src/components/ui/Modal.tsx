import { useEffect, useRef, type ReactNode, type WheelEvent } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import './Modal.css';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  size?: 'md' | 'lg' | 'xl';
  children: ReactNode;
}

export function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  size = 'lg',
  children,
}: ModalProps) {
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyPaddingRight = body.style.paddingRight;

    const scrollbarWidth = window.innerWidth - html.clientWidth;
    if (scrollbarWidth > 0) {
      body.style.paddingRight = `${scrollbarWidth}px`;
    }
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.paddingRight = prevBodyPaddingRight;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  // Forward wheel events when pointer rests on modal header or backdrop padding
  // so mouse wheel & trackpad always scroll the modal body smoothly.
  const handleBackdropWheel = (event: WheelEvent<HTMLDivElement>) => {
    const scrollEl = bodyRef.current;
    if (!scrollEl) return;

    const target = event.target as HTMLElement | null;
    if (target && scrollEl.contains(target)) {
      return;
    }

    if (scrollEl.scrollHeight > scrollEl.clientHeight) {
      scrollEl.scrollTop += event.deltaY;
    }
  };

  return createPortal(
    <div
      className="ui-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialog'}
      onWheel={handleBackdropWheel}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`ui-modal ui-modal--${size}`}>
        <div className="ui-modal__header">
          <div className="ui-modal__heading-group">
            {subtitle && <span className="eyebrow">{subtitle}</span>}
            {title && <h3 className="card-title ui-modal__title">{title}</h3>}
          </div>
          <button
            type="button"
            className="ui-modal__close"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>
        <div ref={bodyRef} className="ui-modal__body">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
