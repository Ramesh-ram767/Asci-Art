import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  Download,
  Eye,
  Images,
  RefreshCw,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useRevealOnScroll } from '../animations/motion';
import { AlbumUploadPanel } from '../components/album/AlbumUploadPanel';
import {
  formatOptionalDate,
  MemoryCard,
  type EditorialCardSize,
} from '../components/album/MemoryCard';
import {
  DeleteMemoryModal,
  EditMemoryModal,
} from '../components/album/MemoryModals';
import { PhotoLightbox } from '../components/album/PhotoLightbox';
import { PersonalMessageCard } from '../components/romantic/PersonalMessageCard';
import { AsciiCanvasView } from '../components/ui/AsciiCanvasView';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import {
  exportAsciiText,
  normalizePaletteMode,
  PALETTE_MODES,
  renderAsciiFrame,
} from '../engine/asciiEngine';
import type {
  UploadMemoryDraft,
  UploadProgressState,
} from '../services/memoriesService';
import type { CoupleMemory, PersonalMessage } from '../types/ascii';
import { exportHighResAsciiPng } from '../utils/exportSystem';
import { loadImageFromUrl } from '../utils/imageProcessing';
import './AlbumSection.css';

export interface AlbumSectionProps {
  coupleName: string;
  memories: CoupleMemory[];
  asciiEditions: CoupleMemory[];
  personalMessage: PersonalMessage;
  onUpdatePersonalMessage: (next: PersonalMessage) => void;
  isLoadingMemories?: boolean;
  isSyncing?: boolean;
  storageError?: string | null;
  onDismissStorageError?: () => void;
  onRefreshMemories: () => Promise<void>;
  onUploadDrafts: (
    drafts: UploadMemoryDraft[],
    onProgress: (state: UploadProgressState) => void
  ) => Promise<void>;
  onUpdateMemory: (
    id: string,
    patch: { title: string; caption: string; date?: string }
  ) => Promise<void>;
  onDeleteMemory: (memory: CoupleMemory) => Promise<void>;
  onDeleteAsciiEdition: (id: string) => Promise<void>;
  onRefreshSignedUrl: (memory: CoupleMemory) => void;
  onLoadInStudio: (memory: CoupleMemory) => void;
  onOpenStudio: () => void;
  onNotify?: (msg: string) => void;
}

function getEditorialSize(index: number, total: number): EditorialCardSize {
  if (total < 3) return 'standard';
  if (index % 6 === 0 && index + 1 < total) {
    return 'featured';
  }
  return 'standard';
}

export function AlbumSection({
  coupleName,
  memories,
  asciiEditions,
  personalMessage,
  onUpdatePersonalMessage,
  isLoadingMemories = false,
  isSyncing = false,
  storageError = null,
  onDismissStorageError,
  onRefreshMemories,
  onUploadDrafts,
  onUpdateMemory,
  onDeleteMemory,
  onDeleteAsciiEdition,
  onRefreshSignedUrl,
  onLoadInStudio,
  onOpenStudio,
  onNotify,
}: AlbumSectionProps) {
  const { ref, isVisible } = useRevealOnScroll<HTMLElement>(0.04);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [editingMemory, setEditingMemory] = useState<CoupleMemory | null>(null);
  const [deletingMemory, setDeletingMemory] = useState<CoupleMemory | null>(null);

  // Saved ASCII Artwork inspector modal
  const [selectedArtwork, setSelectedArtwork] = useState<CoupleMemory | null>(null);
  const [showArtworkOriginal, setShowArtworkOriginal] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isExportingArtwork, setIsExportingArtwork] = useState(false);

  const photoIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    memories.forEach((m, i) => map.set(m.id, i));
    return map;
  }, [memories]);

  const handleOpenLightbox = (memory: CoupleMemory) => {
    const idx = photoIndexMap.get(memory.id);
    if (idx !== undefined) {
      setLightboxIndex(idx);
    }
  };

  const handleCreateAsciiFromAlbum = (memory: CoupleMemory) => {
    setLightboxIndex(null);
    setSelectedArtwork(null);
    onLoadInStudio(memory);
  };

  const handleConfirmDelete = async (id: string) => {
    const target =
      memories.find((m) => m.id === id) ??
      asciiEditions.find((m) => m.id === id) ??
      deletingMemory;
    if (!target) return;

    if (target.kind === 'ascii') {
      await onDeleteAsciiEdition(target.id);
      if (selectedArtwork?.id === target.id) {
        setSelectedArtwork(null);
      }
      return;
    }

    const deletedPhotoIdx = photoIndexMap.get(id);
    await onDeleteMemory(target);

    if (lightboxIndex !== null && deletedPhotoIdx !== undefined) {
      const remainingCount = memories.length - 1;
      if (remainingCount <= 0) {
        setLightboxIndex(null);
      } else if (deletedPhotoIdx < lightboxIndex) {
        setLightboxIndex(lightboxIndex - 1);
      } else if (deletedPhotoIdx === lightboxIndex) {
        setLightboxIndex(Math.min(lightboxIndex, remainingCount - 1));
      }
    }
  };

  const handleExportArtworkPng = async (artwork: CoupleMemory) => {
    setIsExportingArtwork(true);
    try {
      const img = await loadImageFromUrl(artwork.imageSrc);
      const frame = renderAsciiFrame(img, artwork.settings);
      const filename = await exportHighResAsciiPng(
        frame,
        artwork.settings,
        artwork.title,
        { transparentBackground: false, caption: artwork.caption || undefined }
      );
      onNotify?.(`Downloaded ${filename}`);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Unable to export artwork PNG.'
      );
    } finally {
      setIsExportingArtwork(false);
    }
  };

  const handleCopyArtworkText = async (artwork: CoupleMemory) => {
    try {
      const img = await loadImageFromUrl(artwork.imageSrc);
      const frame = renderAsciiFrame(img, artwork.settings);
      const text = exportAsciiText(frame);
      await navigator.clipboard.writeText(text);
      setCopiedId(artwork.id);
      onNotify?.('ASCII characters copied to clipboard.');
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify?.('Clipboard access was denied.');
    }
  };

  return (
    <section id="gallery" ref={ref} className="section album-section">
      <div className="container">
        <header className={`album-header reveal ${isVisible ? 'is-visible' : ''}`}>
          <div className="album-header__title-group">
            <span className="eyebrow">PRIVATE COLLECTION · {coupleName}</span>
            <h2 className="section-heading album-heading">
              Our <em>Memories</em>
            </h2>
            <p className="album-romantic-subtitle">
              Little moments. Infinite feelings.
            </p>
          </div>

          <div className="album-header__meta">
            <span className="album-sync-pill" title="Cloud synchronization status">
              <Cloud size={13} aria-hidden="true" />
              <span>{isSyncing ? 'Syncing…' : 'Synced'}</span>
            </span>

            <span className="album-count-pill">
              <Images size={14} aria-hidden="true" />
              <span>
                {memories.length}{' '}
                {memories.length === 1 ? 'Photograph' : 'Photographs'}
              </span>
            </span>

            <Button
              variant="ghost"
              size="sm"
              icon={
                <RefreshCw
                  size={13}
                  className={isSyncing ? 'album-spin' : undefined}
                />
              }
              onClick={() => void onRefreshMemories()}
              disabled={isSyncing}
              title="Refresh album from Supabase"
            >
              Refresh
            </Button>

            <Button
              variant="secondary"
              size="sm"
              icon={<Sparkles size={14} />}
              onClick={onOpenStudio}
            >
              ASCII Studio
            </Button>
          </div>
        </header>

        <PersonalMessageCard
          value={personalMessage}
          onSave={onUpdatePersonalMessage}
        />

        {storageError && (
          <div className="album-storage-alert" role="alert">
            <div className="album-storage-alert__content">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>{storageError}</span>
            </div>
            <div className="album-storage-alert__actions">
              <button
                type="button"
                className="album-storage-alert__dismiss"
                onClick={() => void onRefreshMemories()}
              >
                Retry
              </button>
              {onDismissStorageError && (
                <button
                  type="button"
                  className="album-storage-alert__dismiss"
                  onClick={onDismissStorageError}
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}

        <AlbumUploadPanel
          existingMemories={memories}
          isEmptyAlbum={memories.length === 0}
          onUploadDrafts={onUploadDrafts}
        />

        {isLoadingMemories && memories.length === 0 ? (
          <div className="album-skeleton-grid" aria-label="Loading album photographs">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="album-skeleton-card">
                <div className="album-skeleton-card__media" />
                <div className="album-skeleton-card__body">
                  <div className="album-skeleton-card__line album-skeleton-card__line--title" />
                  <div className="album-skeleton-card__line album-skeleton-card__line--sub" />
                </div>
              </div>
            ))}
          </div>
        ) : memories.length === 0 ? (
          <div className="album-empty-note">
            <p className="body-copy">
              Your private cloud album is waiting for its first photograph. Drag &amp;
              drop your favorite moments above—rename them, add captions or dates, view
              them across devices, or transform any memory into luminous ASCII art.
            </p>
          </div>
        ) : (
          <div className="album-editorial-grid">
            {memories.map((memory, idx) => (
              <MemoryCard
                key={memory.id}
                memory={memory}
                editorialSize={getEditorialSize(idx, memories.length)}
                revealDelayClass={`reveal-delay-${Math.min(4, idx % 4)}`}
                isVisible={isVisible}
                onViewPhoto={handleOpenLightbox}
                onCreateAscii={handleCreateAsciiFromAlbum}
                onEdit={setEditingMemory}
                onRequestDelete={setDeletingMemory}
                onRefreshSignedUrl={onRefreshSignedUrl}
              />
            ))}
          </div>
        )}

        {/* Phase G: Separate Section for Optional Saved ASCII Artworks */}
        {asciiEditions.length > 0 && (
          <div className="saved-ascii-section">
            <div className="saved-ascii-section__header">
              <div>
                <span className="eyebrow">
                  SAVED ASCII ARTWORKS · {asciiEditions.length}
                </span>
                <h3 className="section-heading saved-ascii-section__heading">
                  Editions in <em>Luminous Code</em>
                </h3>
              </div>
              <p className="body-copy saved-ascii-section__sub">
                Optional ASCII editions saved from the Studio appear separately here,
                keeping your original Supabase photographs untouched.
              </p>
            </div>

            <div className="saved-ascii-grid">
              {asciiEditions.map((artwork) => {
                const paletteKey = normalizePaletteMode(artwork.settings.palette);
                const formattedDate = formatOptionalDate(artwork.date);
                const caption = (artwork.caption || artwork.note || '').trim();
                return (
                  <Card
                    key={artwork.id}
                    interactive
                    padding="sm"
                    className="saved-ascii-card"
                    onClick={() => {
                      setShowArtworkOriginal(false);
                      setSelectedArtwork(artwork);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setShowArtworkOriginal(false);
                        setSelectedArtwork(artwork);
                      }
                    }}
                  >
                    <div className="saved-ascii-card__canvas">
                      <AsciiCanvasView
                        imageSrc={artwork.imageSrc}
                        settings={artwork.settings}
                        targetWidth={540}
                        alt={`Saved ASCII artwork: ${artwork.title}`}
                      />
                    </div>
                    <div className="saved-ascii-card__meta">
                      <div className="saved-ascii-card__top">
                        <span className="saved-ascii-card__style">
                          {PALETTE_MODES[paletteKey].label}
                        </span>
                        {formattedDate && (
                          <span className="tech-label saved-ascii-card__date">
                            {formattedDate}
                          </span>
                        )}
                      </div>
                      <h4 className="saved-ascii-card__title">{artwork.title}</h4>
                      {caption && (
                        <p className="saved-ascii-card__caption">{caption}</p>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Photo Viewer Lightbox */}
      <PhotoLightbox
        memories={memories}
        activeIndex={lightboxIndex}
        suspendKeyboard={Boolean(editingMemory || deletingMemory)}
        onClose={() => setLightboxIndex(null)}
        onNavigate={setLightboxIndex}
        onCreateAscii={handleCreateAsciiFromAlbum}
        onEdit={setEditingMemory}
        onRequestDelete={setDeletingMemory}
        onRefreshSignedUrl={onRefreshSignedUrl}
      />

      {/* Saved ASCII Artwork Inspector Modal */}
      <Modal
        isOpen={Boolean(selectedArtwork)}
        onClose={() => setSelectedArtwork(null)}
        title={selectedArtwork?.title}
        subtitle={
          selectedArtwork
            ? `${PALETTE_MODES[normalizePaletteMode(selectedArtwork.settings.palette)].label}${
                selectedArtwork.date
                  ? ` · ${formatOptionalDate(selectedArtwork.date)}`
                  : ''
              }`
            : undefined
        }
        size="xl"
      >
        {selectedArtwork && (
          <div className="ascii-modal">
            <div className="ascii-modal__visual">
              {showArtworkOriginal ? (
                <img
                  src={selectedArtwork.imageSrc}
                  alt={selectedArtwork.title}
                  className="ascii-modal__original"
                />
              ) : (
                <AsciiCanvasView
                  imageSrc={selectedArtwork.imageSrc}
                  settings={selectedArtwork.settings}
                  targetWidth={980}
                  alt={`Full resolution ASCII artwork of ${selectedArtwork.title}`}
                />
              )}
            </div>

            {(selectedArtwork.caption || selectedArtwork.note) && (
              <p className="ascii-modal__caption">
                “{selectedArtwork.caption || selectedArtwork.note}”
              </p>
            )}

            <div className="ascii-modal__actions">
              <div className="ascii-modal__row">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Eye size={14} />}
                  onClick={() => setShowArtworkOriginal((p) => !p)}
                >
                  {showArtworkOriginal ? 'View ASCII Art' : 'View Original'}
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  icon={
                    copiedId === selectedArtwork.id ? (
                      <Check size={14} />
                    ) : (
                      <Copy size={14} />
                    )
                  }
                  onClick={() => handleCopyArtworkText(selectedArtwork)}
                >
                  {copiedId === selectedArtwork.id ? 'Copied' : 'Copy ASCII'}
                </Button>

                <Button
                  variant="secondary"
                  size="sm"
                  icon={<Download size={14} />}
                  onClick={() => handleExportArtworkPng(selectedArtwork)}
                  disabled={isExportingArtwork}
                >
                  {isExportingArtwork ? 'Exporting…' : 'Export PNG'}
                </Button>
              </div>

              <div className="ascii-modal__row">
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Sliders size={14} />}
                  onClick={() => handleCreateAsciiFromAlbum(selectedArtwork)}
                >
                  Open in Studio
                </Button>

                <Button
                  variant="danger"
                  size="sm"
                  icon={<Trash2 size={14} />}
                  onClick={() => setDeletingMemory(selectedArtwork)}
                >
                  Delete
                </Button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <EditMemoryModal
        memory={editingMemory}
        onClose={() => setEditingMemory(null)}
        onSave={async (id, patch) => {
          await onUpdateMemory(id, patch);
        }}
      />

      <DeleteMemoryModal
        memory={deletingMemory}
        onClose={() => setDeletingMemory(null)}
        onConfirmDelete={handleConfirmDelete}
      />
    </section>
  );
}
