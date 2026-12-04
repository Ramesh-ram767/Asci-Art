import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ImagePlus, Upload } from 'lucide-react';
import { isSupportedImageFile } from '../../utils/imageProcessing';
import './PhotoUploadDropzone.css';

export interface PhotoUploadDropzoneProps {
  onFileSelected: (file: File) => void;
  hasActivePhoto?: boolean;
  isLoading?: boolean;
  errorMessage?: string | null;
}

export function PhotoUploadDropzone({
  onFileSelected,
  hasActivePhoto = false,
  isLoading = false,
  errorMessage = null,
}: PhotoUploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const validateAndEmit = (file: File | undefined) => {
    if (!file) return;
    if (!isSupportedImageFile(file)) {
      setLocalError('Please choose a JPG, JPEG, PNG, or WEBP photograph.');
      return;
    }
    setLocalError(null);
    onFileSelected(file);
  };

  // Global clipboard paste support (Ctrl+V) while Studio is open
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            validateAndEmit(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  });

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    validateAndEmit(file);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    validateAndEmit(file);
  };

  const displayError = errorMessage || localError;

  return (
    <div className="upload-block">
      <div
        className={`upload-dropzone ${isDragging ? 'is-dragging' : ''} ${
          hasActivePhoto ? 'is-compact' : ''
        }`}
        role="button"
        tabIndex={0}
        aria-label="Drop a memory here or choose a photograph"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="upload-dropzone__input"
          onChange={handleChange}
        />

        <div className="upload-dropzone__icon">
          {isDragging ? <Upload size={20} /> : <ImagePlus size={20} />}
        </div>

        <div className="upload-dropzone__text">
          <p className="upload-dropzone__title">
            {isLoading ? 'Decoding photograph…' : 'Drop a memory here'}
          </p>
          <p className="upload-dropzone__subtitle">Let us turn it into art</p>
        </div>

        <span className="tech-label upload-dropzone__hint">
          JPG · JPEG · PNG · WEBP · PASTE (CTRL+V)
        </span>
      </div>

      {displayError && (
        <p className="upload-block__error" role="alert">
          {displayError}
        </p>
      )}
    </div>
  );
}
