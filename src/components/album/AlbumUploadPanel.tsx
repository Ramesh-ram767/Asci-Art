import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type {
  UploadMemoryDraft,
  UploadProgressState,
} from '../../services/memoriesService';
import type { CoupleMemory } from '../../types/ascii';
import {
  computeFileHash,
  deriveMemoryTitleFromFilename,
  formatFileSize,
  inspectAndPreparePhoto,
  isSupportedImageFile,
  MAX_PHOTO_FILE_BYTES,
} from '../../utils/imageProcessing';
import { Button } from '../ui/Button';
import './AlbumUploadPanel.css';

export interface StagedPhoto {
  tempId: string;
  file: File;
  previewUrl: string;
  fileHash: string;
  width: number;
  height: number;
  title: string;
  caption: string;
  date: string;
}

interface UploadNotice {
  id: string;
  kind: 'warning' | 'error';
  message: string;
  duplicateFiles?: File[];
}

export interface AlbumUploadPanelProps {
  existingMemories: CoupleMemory[];
  isEmptyAlbum: boolean;
  onUploadDrafts: (
    drafts: UploadMemoryDraft[],
    onProgress: (state: UploadProgressState) => void
  ) => Promise<void>;
}

export function AlbumUploadPanel({
  existingMemories,
  isEmptyAlbum,
  onUploadDrafts,
}: AlbumUploadPanelProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const stagedRef = useRef<StagedPhoto[]>([]);

  const [staged, setStaged] = useState<StagedPhoto[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] =
    useState<UploadProgressState | null>(null);
  const [notices, setNotices] = useState<UploadNotice[]>([]);

  stagedRef.current = staged;

  useEffect(() => {
    return () => {
      for (const item of stagedRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  const addNotice = (notice: Omit<UploadNotice, 'id'>) => {
    setNotices((prev) => [
      ...prev.slice(-3),
      {
        ...notice,
        id: `notice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      },
    ]);
  };

  const dismissNotice = (id: string) => {
    setNotices((prev) => prev.filter((n) => n.id !== id));
  };

  const processFiles = async (fileList: File[], allowDuplicates = false) => {
    if (fileList.length === 0) return;

    setIsProcessing(true);
    const existingHashes = new Set(
      existingMemories.map((m) => m.fileHash).filter((h): h is string => Boolean(h))
    );
    const stagedHashes = new Set(stagedRef.current.map((s) => s.fileHash));

    const nextStaged: StagedPhoto[] = [];
    const invalidMessages: string[] = [];
    const oversizedNames: string[] = [];
    const duplicateFiles: File[] = [];

    for (const file of fileList) {
      if (!isSupportedImageFile(file)) {
        invalidMessages.push(
          `"${file.name}" is not a supported JPG, PNG, or WEBP photo.`
        );
        continue;
      }

      if (file.size === 0) {
        invalidMessages.push(`"${file.name}" is empty and cannot be added.`);
        continue;
      }

      if (file.size > MAX_PHOTO_FILE_BYTES) {
        oversizedNames.push(`"${file.name}" (${formatFileSize(file.size)})`);
        continue;
      }

      try {
        const fileHash = await computeFileHash(file);
        const isDup =
          !allowDuplicates &&
          (existingHashes.has(fileHash) || stagedHashes.has(fileHash));

        if (isDup) {
          duplicateFiles.push(file);
          continue;
        }

        const { width, height, previewBlob } = await inspectAndPreparePhoto(file);
        const previewUrl = URL.createObjectURL(previewBlob ?? file);
        stagedHashes.add(fileHash);

        nextStaged.push({
          tempId: `stage-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          previewUrl,
          fileHash,
          width,
          height,
          title: deriveMemoryTitleFromFilename(file.name),
          caption: '',
          date: '',
        });
      } catch (err) {
        invalidMessages.push(
          err instanceof Error
            ? `${file.name}: ${err.message}`
            : `Could not read "${file.name}".`
        );
      }
    }

    if (nextStaged.length > 0) {
      setStaged((prev) => [...prev, ...nextStaged]);
    }

    if (oversizedNames.length > 0) {
      addNotice({
        kind: 'error',
        message: `Large file limit (25 MB) exceeded for ${oversizedNames.join(
          ', '
        )}. Please resize before uploading.`,
      });
    }

    if (invalidMessages.length > 0) {
      addNotice({
        kind: 'error',
        message: invalidMessages.join(' '),
      });
    }

    if (duplicateFiles.length > 0) {
      const names = duplicateFiles.map((f) => `"${f.name}"`).join(', ');
      addNotice({
        kind: 'warning',
        message:
          duplicateFiles.length === 1
            ? `${names} is already queued.`
            : `${duplicateFiles.length} duplicate photographs (${names}) are already queued.`,
        duplicateFiles,
      });
    }

    setIsProcessing(false);
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    void processFiles(files);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    void processFiles(files);
  };

  const handleUpdateStaged = (
    tempId: string,
    field: 'title' | 'caption' | 'date',
    value: string
  ) => {
    setStaged((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveStaged = (tempId: string) => {
    setStaged((prev) => {
      const target = prev.find((item) => item.tempId === tempId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.tempId !== tempId);
    });
  };

  const handleClearStaged = () => {
    for (const item of staged) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setStaged([]);
  };

  const handleCommitToAlbum = async () => {
    if (staged.length === 0) return;
    setIsUploading(true);
    setUploadProgress({
      completed: 0,
      total: staged.length,
      currentTitle: staged[0].title,
      percent: 5,
    });

    try {
      const drafts: UploadMemoryDraft[] = staged.map((item) => ({
        file: item.file,
        title: item.title.trim() || 'Untitled Memory',
        caption: item.caption.trim(),
        date: item.date.trim() || undefined,
      }));

      await onUploadDrafts(drafts, setUploadProgress);
      handleClearStaged();
      setNotices([]);
    } catch (err) {
      console.error('[AlbumUploadPanel] Upload failed:', err);
      addNotice({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to upload photographs to Supabase.',
      });
    } finally {
      setIsUploading(false);
      setUploadProgress(null);
    }
  };

  return (
    <div className="album-upload">
      <div
        className={`album-dropzone ${isDragging ? 'is-dragging' : ''} ${
          isEmptyAlbum && staged.length === 0 ? 'is-heroic' : ''
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="album-dropzone__input"
          onChange={handleFileInputChange}
          aria-label="Upload photographs to Our Memories"
        />

        <div className="album-dropzone__content">
          <div className="album-dropzone__icon" aria-hidden="true">
            {isProcessing || isUploading ? (
              <Loader2 size={20} className="album-spin" />
            ) : isDragging ? (
              <Upload size={20} />
            ) : (
              <ImagePlus size={20} />
            )}
          </div>

          <div className="album-dropzone__copy">
            <h3 className="album-dropzone__title">
              {isUploading
                ? 'Uploading to your private cloud album…'
                : isProcessing
                ? 'Preparing your photographs…'
                : isDragging
                ? 'Release to add photographs'
                : isEmptyAlbum
                ? 'Begin your private collection'
                : 'Add photographs to your collection'}
            </h3>
            <p className="album-dropzone__sub">
              Drag &amp; drop multiple photographs here, or browse from your device.
              Encrypted and stored privately in your Supabase vault.
            </p>
          </div>
        </div>

        <div className="album-dropzone__actions">
          <Button
            variant="primary"
            size="sm"
            icon={<Plus size={15} />}
            onClick={() => inputRef.current?.click()}
            disabled={isProcessing || isUploading}
          >
            Choose Photographs
          </Button>
          <span className="tech-label album-dropzone__hint">
            MULTI-UPLOAD · JPG, PNG, WEBP · UP TO 25 MB
          </span>
        </div>
      </div>

      {notices.length > 0 && (
        <div className="album-notices" role="status" aria-live="polite">
          {notices.map((notice) => (
            <div
              key={notice.id}
              className={`album-notice album-notice--${notice.kind}`}
            >
              <div className="album-notice__left">
                <AlertCircle size={15} className="album-notice__icon" />
                <span>{notice.message}</span>
              </div>
              <div className="album-notice__right">
                {notice.duplicateFiles && notice.duplicateFiles.length > 0 && (
                  <button
                    type="button"
                    className="album-notice__override"
                    onClick={() => {
                      const files = notice.duplicateFiles ?? [];
                      dismissNotice(notice.id);
                      void processFiles(files, true);
                    }}
                  >
                    Add anyway
                  </button>
                )}
                <button
                  type="button"
                  className="album-notice__close"
                  onClick={() => dismissNotice(notice.id)}
                  aria-label="Dismiss notice"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {staged.length > 0 && (
        <div className="album-staging" aria-label="Photographs ready to add">
          <div className="album-staging__header">
            <div>
              <span className="eyebrow">READY TO CURATE · {staged.length} SELECTED</span>
              <h3 className="card-title album-staging__title">
                Name &amp; caption your moments
              </h3>
            </div>
            <div className="album-staging__header-actions">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => inputRef.current?.click()}
                disabled={isUploading}
                icon={<Plus size={14} />}
              >
                Add More
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearStaged}
                disabled={isUploading}
              >
                Clear
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={
                  isUploading ? (
                    <Loader2 size={14} className="album-spin" />
                  ) : (
                    <Check size={14} />
                  )
                }
                onClick={handleCommitToAlbum}
                disabled={isUploading}
              >
                {isUploading
                  ? 'Uploading…'
                  : `Add ${staged.length === 1 ? 'Photo' : `${staged.length} Photos`} to Album`}
              </Button>
            </div>
          </div>

          {uploadProgress && (
            <div className="album-upload-progress" role="status" aria-live="polite">
              <div className="album-upload-progress__row">
                <span className="tech-label">
                  Uploading “{uploadProgress.currentTitle}” ({uploadProgress.completed}/
                  {uploadProgress.total})
                </span>
                <span className="tech-label">{uploadProgress.percent}%</span>
              </div>
              <div className="album-upload-progress__track">
                <div
                  className="album-upload-progress__fill"
                  style={{ width: `${uploadProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          <div className="album-staging__grid">
            {staged.map((item) => (
              <div key={item.tempId} className="staged-card">
                <div className="staged-card__thumb">
                  <img src={item.previewUrl} alt={item.title} />
                  <button
                    type="button"
                    className="staged-card__remove"
                    onClick={() => handleRemoveStaged(item.tempId)}
                    disabled={isUploading}
                    aria-label={`Remove ${item.title} from upload queue`}
                    title="Remove"
                  >
                    <X size={14} />
                  </button>
                  <span className="staged-card__specs">
                    {item.width}×{item.height} · {formatFileSize(item.file.size)}
                  </span>
                </div>

                <div className="staged-card__fields">
                  <label className="staged-card__field">
                    <span className="tech-label">Memory Name</span>
                    <input
                      type="text"
                      maxLength={64}
                      disabled={isUploading}
                      value={item.title}
                      onChange={(e) =>
                        handleUpdateStaged(item.tempId, 'title', e.target.value)
                      }
                      placeholder="Give this moment a name"
                    />
                  </label>

                  <label className="staged-card__field">
                    <span className="tech-label">Caption</span>
                    <textarea
                      rows={2}
                      maxLength={240}
                      disabled={isUploading}
                      value={item.caption}
                      onChange={(e) =>
                        handleUpdateStaged(item.tempId, 'caption', e.target.value)
                      }
                      placeholder="Write a caption or feeling (optional)…"
                    />
                  </label>

                  <label className="staged-card__field">
                    <span className="tech-label staged-card__date-label">
                      <Calendar size={11} /> Date (Optional)
                    </span>
                    <input
                      type="date"
                      disabled={isUploading}
                      value={item.date}
                      onChange={(e) =>
                        handleUpdateStaged(item.tempId, 'date', e.target.value)
                      }
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="album-staging__footer">
            <span className="album-staging__privacy">
              <Sparkles size={13} /> Original photographs are stored privately in your
              Supabase vault.
            </span>
            <Button
              variant="primary"
              size="md"
              icon={
                isUploading ? (
                  <Loader2 size={15} className="album-spin" />
                ) : (
                  <Check size={15} />
                )
              }
              onClick={handleCommitToAlbum}
              disabled={isUploading}
            >
              {isUploading
                ? `Uploading (${uploadProgress?.percent ?? 0}%)…`
                : `Add ${staged.length === 1 ? 'Memory' : `${staged.length} Memories`} to Album`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
