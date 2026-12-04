import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookmarkPlus,
  Check,
  Columns2,
  Crop,
  Download,
  Eye,
  ImagePlus,
  Info,
  Loader2,
  Paintbrush,
  Pencil,
  Redo2,
  RotateCcw,
  RotateCw,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import {
  ART_PAINTING_STYLES,
  computeOutputDimensions,
  renderPaintingCanvases,
  renderPaintingToBlob,
} from '../engine/paintingEngine';
import {
  deleteArtworkFromSupabase,
  downloadArtworkBlob,
  fetchUserArtworks,
  renameArtworkInSupabase,
  saveArtworkToSupabase,
} from '../services/artworksService';
import type { CoupleMemory } from '../types/ascii';
import {
  DEFAULT_PAINTING_STATE,
  type CropAspectPreset,
  type PaintingEditState,
  type SavedArtwork,
} from '../types/expansion';
import {
  deriveMemoryTitleFromFilename,
  isSupportedImageFile,
  loadImageFromFile,
  loadImageFromUrl,
  MAX_PHOTO_FILE_BYTES,
} from '../utils/imageProcessing';
import './ArtPaintingSection.css';

export interface ArtPaintingSectionProps {
  memories: CoupleMemory[];
  onNotify?: (message: string) => void;
}

const CROP_ASPECTS: Array<{ id: CropAspectPreset; label: string }> = [
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1' },
  { id: '4:3', label: '4:3' },
  { id: '3:4', label: '3:4' },
  { id: '16:9', label: '16:9' },
];

export function ArtPaintingSection({
  memories,
  onNotify,
}: ArtPaintingSectionProps) {
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const galleryRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [existingOriginalStoragePath, setExistingOriginalStoragePath] = useState<
    string | null
  >(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [sourceTitle, setSourceTitle] = useState('Untitled Painting');
  const [isLoadingSource, setIsLoadingSource] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);

  // Undo / Redo edit history stack
  const [history, setHistory] = useState<PaintingEditState[]>([
    DEFAULT_PAINTING_STATE,
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const editState = history[historyIndex];

  const [compareBeforeAfter, setCompareBeforeAfter] = useState(false);
  const [comparePercent, setComparePercent] = useState(50);
  const [isProcessingRender, setIsProcessingRender] = useState(false);

  // Save artwork modal
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [saveTitle, setSaveTitle] = useState('');
  const [isSavingArtwork, setIsSavingArtwork] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  // My Artworks Gallery state
  const [artworks, setArtworks] = useState<SavedArtwork[]>([]);
  const [isLoadingArtworks, setIsLoadingArtworks] = useState(true);
  const [artworksError, setArtworksError] = useState<string | null>(null);

  const [viewingArtwork, setViewingArtwork] = useState<SavedArtwork | null>(null);
  const [renamingArtwork, setRenamingArtwork] = useState<SavedArtwork | null>(
    null
  );
  const [renameDraft, setRenameDraft] = useState('');
  const [deletingArtwork, setDeletingArtwork] = useState<SavedArtwork | null>(
    null
  );
  const [isGalleryBusy, setIsGalleryBusy] = useState(false);

  const activeStyleMeta = useMemo(
    () =>
      ART_PAINTING_STYLES.find((s) => s.id === editState.style) ??
      ART_PAINTING_STYLES[0],
    [editState.style]
  );

  const outputDims = useMemo(() => {
    if (!loadedImage) return null;
    return computeOutputDimensions(loadedImage, editState);
  }, [loadedImage, editState]);

  const loadArtworks = async () => {
    setIsLoadingArtworks(true);
    setArtworksError(null);
    try {
      const list = await fetchUserArtworks();
      setArtworks(list);
    } catch (err) {
      setArtworksError(
        err instanceof Error ? err.message : 'Unable to load My Artworks.'
      );
    } finally {
      setIsLoadingArtworks(false);
    }
  };

  useEffect(() => {
    void loadArtworks();
  }, []);

  // Debounced Canvas image processing render
  useEffect(() => {
    const afterCanvas = afterCanvasRef.current;
    if (!loadedImage || !afterCanvas) return;

    setIsProcessingRender(true);
    const timer = window.setTimeout(() => {
      try {
        renderPaintingCanvases(
          loadedImage,
          editState,
          afterCanvas,
          beforeCanvasRef.current,
          820
        );
      } catch (err) {
        setEditorError(
          err instanceof Error ? err.message : 'Unable to process image on canvas.'
        );
      } finally {
        setIsProcessingRender(false);
      }
    }, 55);

    return () => window.clearTimeout(timer);
  }, [loadedImage, editState, compareBeforeAfter]);

  const pushState = (next: PaintingEditState) => {
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIndex + 1);
      const capped = [...sliced, next].slice(-30);
      setHistoryIndex(capped.length - 1);
      return capped;
    });
  };

  const updateField = <K extends keyof PaintingEditState>(
    key: K,
    value: PaintingEditState[K]
  ) => {
    pushState({ ...editState, [key]: value });
  };

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const handleUndo = () => {
    if (canUndo) setHistoryIndex((i) => i - 1);
  };

  const handleRedo = () => {
    if (canRedo) setHistoryIndex((i) => i + 1);
  };

  const handleResetEdits = () => {
    pushState({ ...DEFAULT_PAINTING_STATE, style: 'original' });
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!isSupportedImageFile(file)) {
      setEditorError('Please upload a JPG, JPEG, PNG, or WEBP photograph.');
      return;
    }
    if (file.size > MAX_PHOTO_FILE_BYTES) {
      setEditorError('Please choose a photograph under 25 MB.');
      return;
    }

    setIsLoadingSource(true);
    setEditorError(null);
    try {
      const img = await loadImageFromFile(file);
      const baseTitle = deriveMemoryTitleFromFilename(file.name);
      setSourceFile(file);
      setExistingOriginalStoragePath(null);
      setLoadedImage(img);
      setSourceTitle(baseTitle);
      setSaveTitle(`${baseTitle} Painting`);
      setHistory([DEFAULT_PAINTING_STATE]);
      setHistoryIndex(0);
    } catch (err) {
      setEditorError(
        err instanceof Error ? err.message : 'Unable to load photograph.'
      );
    } finally {
      setIsLoadingSource(false);
    }
  };

  const handleLoadMemoryIntoPainting = async (memory: CoupleMemory) => {
    setIsLoadingSource(true);
    setEditorError(null);
    try {
      let img: HTMLImageElement;
      if (memory.storagePath) {
        const blob = await downloadArtworkBlob(memory.storagePath);
        img = await loadImageFromFile(blob);
        setExistingOriginalStoragePath(memory.storagePath);
      } else {
        img = await loadImageFromUrl(memory.imageSrc);
        setExistingOriginalStoragePath(null);
      }
      setSourceFile(null);
      setLoadedImage(img);
      setSourceTitle(memory.title);
      setSaveTitle(`${memory.title} (${activeStyleMeta.label})`);
      setHistory([DEFAULT_PAINTING_STATE]);
      setHistoryIndex(0);
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      setEditorError(
        err instanceof Error ? err.message : 'Unable to load memory into painter.'
      );
    } finally {
      setIsLoadingSource(false);
    }
  };

  const handleEditSavedArtwork = async (artwork: SavedArtwork) => {
    setIsLoadingSource(true);
    setEditorError(null);
    try {
      const targetPath =
        artwork.originalStoragePath || artwork.artworkStoragePath;
      const blob = await downloadArtworkBlob(targetPath);
      const img = await loadImageFromFile(blob);

      setSourceFile(null);
      setExistingOriginalStoragePath(artwork.originalStoragePath);
      setLoadedImage(img);
      setSourceTitle(artwork.title);
      setSaveTitle(artwork.title);

      const matchedStyle =
        ART_PAINTING_STYLES.find(
          (s) => s.label.toLowerCase() === artwork.artStyle.toLowerCase()
        )?.id ?? 'oil-painting';
      const initial: PaintingEditState = {
        ...DEFAULT_PAINTING_STATE,
        style: matchedStyle,
      };
      setHistory([initial]);
      setHistoryIndex(0);
      setViewingArtwork(null);
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      onNotify?.(`Loaded "${artwork.title}" into Art Painting workspace.`);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Unable to open saved artwork for editing.'
      );
    } finally {
      setIsLoadingSource(false);
    }
  };

  const handleDownloadEdited = async (format: 'png' | 'jpeg') => {
    if (!loadedImage) return;
    setIsDownloading(true);
    try {
      const blob = await renderPaintingToBlob(
        loadedImage,
        editState,
        format === 'png' ? 'image/png' : 'image/jpeg',
        2048
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug =
        sourceTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'painting';
      a.href = url;
      a.download = `${slug}-${editState.style}.${format === 'png' ? 'png' : 'jpg'}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify?.(`Downloaded ${a.download}`);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Unable to download artwork.'
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSaveArtwork = async (e: FormEvent) => {
    e.preventDefault();
    if (!loadedImage) return;

    setIsSavingArtwork(true);
    setSaveError(null);
    try {
      const editedBlob = await renderPaintingToBlob(
        loadedImage,
        editState,
        'image/png',
        2048
      );
      const saved = await saveArtworkToSupabase({
        title: saveTitle.trim() || sourceTitle || 'Untitled Artwork',
        artStyle: activeStyleMeta.label,
        editedBlob,
        originalFile: sourceFile,
        existingOriginalStoragePath,
      });

      setArtworks((prev) => [saved, ...prev]);
      setSaveModalOpen(false);
      onNotify?.(`Saved "${saved.title}" to My Artworks.`);
      galleryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Unable to save artwork to Supabase.'
      );
    } finally {
      setIsSavingArtwork(false);
    }
  };

  const handleDownloadSavedArtwork = async (artwork: SavedArtwork) => {
    try {
      const blob = await downloadArtworkBlob(artwork.artworkStoragePath);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug =
        artwork.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'artwork';
      a.href = url;
      a.download = `${slug}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify?.(`Downloaded ${a.download}`);
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Unable to download artwork.'
      );
    }
  };

  const handleConfirmRename = async (e: FormEvent) => {
    e.preventDefault();
    if (!renamingArtwork) return;
    setIsGalleryBusy(true);
    try {
      const nextTitle = renameDraft.trim() || renamingArtwork.title;
      await renameArtworkInSupabase(renamingArtwork.id, nextTitle);
      setArtworks((prev) =>
        prev.map((a) =>
          a.id === renamingArtwork.id
            ? { ...a, title: nextTitle, updatedAt: new Date().toISOString() }
            : a
        )
      );
      setRenamingArtwork(null);
      onNotify?.('Artwork renamed.');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Unable to rename artwork.'
      );
    } finally {
      setIsGalleryBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingArtwork) return;
    setIsGalleryBusy(true);
    try {
      await deleteArtworkFromSupabase(deletingArtwork);
      setArtworks((prev) => prev.filter((a) => a.id !== deletingArtwork.id));
      if (viewingArtwork?.id === deletingArtwork.id) {
        setViewingArtwork(null);
      }
      setDeletingArtwork(null);
      onNotify?.('Artwork permanently removed.');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Unable to delete artwork.'
      );
    } finally {
      setIsGalleryBusy(false);
    }
  };

  return (
    <div className="art-painting-page">
      {/* Full-Width Expressive Hero */}
      <section className="painting-hero">
        <div
          className="painting-hero__bg"
          style={{ backgroundImage: 'url(/art-painting-hero.jpg)' }}
          aria-hidden="true"
        />
        <div className="painting-hero__overlay" aria-hidden="true" />
        <div className="painting-hero__glow" aria-hidden="true" />

        <div className="container painting-hero__content">
          <span className="eyebrow painting-hero__eyebrow">
            <Paintbrush size={12} aria-hidden="true" /> ART PAINTING
          </span>

          <h1 className="painting-hero__title">
            “Every picture has a story. Every <em>brushstroke</em> gives it another
            life.”
          </h1>

          <p className="painting-hero__desc">
            Explore your creativity, transform your favorite photographs into beautiful
            artwork, experiment with artistic styles, and preserve every creation in your
            personal art gallery.
          </p>

          <div className="painting-hero__actions">
            <Button
              variant="primary"
              size="lg"
              icon={<Sparkles size={16} />}
              onClick={() =>
                workspaceRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                })
              }
            >
              Start Creating
            </Button>
            <Button
              variant="secondary"
              size="lg"
              icon={<Eye size={16} />}
              onClick={() =>
                galleryRef.current?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start',
                })
              }
            >
              Explore My Artworks
            </Button>
          </div>
        </div>
      </section>

      {/* Creative Painting Workspace */}
      <section ref={workspaceRef} className="section painting-workspace-section">
        <div className="container">
          <header className="painting-section-header">
            <div>
              <span className="eyebrow">CANVAS ATELIER · REAL PIXEL ENGINE</span>
              <h2 className="section-heading painting-section-header__title">
                Shape light, <em>texture</em>, and brushwork
              </h2>
            </div>
            <p className="body-copy painting-section-header__sub">
              Every adjustment runs live on Canvas 2D pixel buffers. Originals stay
              untouched while finished paintings save separately to your private vault.
            </p>
          </header>

          <div className="painting-workspace">
            {/* Left Controls Rail */}
            <Card padding="lg" className="painting-controls">
              <div className="painting-upload-box">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  className="painting-upload-box__input"
                  onChange={handleFileChange}
                />
                <Button
                  variant="primary"
                  fullWidth
                  icon={
                    isLoadingSource ? (
                      <Loader2 size={15} className="painting-spin" />
                    ) : (
                      <ImagePlus size={15} />
                    )
                  }
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isLoadingSource}
                >
                  {isLoadingSource
                    ? 'Loading Photograph…'
                    : loadedImage
                    ? 'Choose Another Photo'
                    : 'Upload Photograph'}
                </Button>

                {memories.length > 0 && (
                  <div className="painting-memory-picker">
                    <span className="tech-label">Or paint from Memories</span>
                    <div className="painting-memory-chips">
                      {memories.slice(0, 6).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className="painting-memory-chip"
                          onClick={() => void handleLoadMemoryIntoPainting(m)}
                          title={`Load "${m.title}"`}
                        >
                          <img src={m.previewSrc || m.imageSrc} alt="" />
                          <span>{m.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {editorError && (
                  <p className="painting-error" role="alert">
                    {editorError}
                  </p>
                )}
              </div>

              <div className="painting-divider" />

              {/* 10+ Algorithmic Artistic Styles */}
              <div className="painting-group">
                <div className="painting-group__head">
                  <span className="eyebrow">Artistic Presets</span>
                  <span className="tech-label">{activeStyleMeta.label}</span>
                </div>
                <div className="painting-style-grid">
                  {ART_PAINTING_STYLES.map((style) => {
                    const active = editState.style === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        className={`painting-style-btn ${active ? 'is-active' : ''}`}
                        onClick={() => updateField('style', style.id)}
                        title={style.tagline}
                        aria-pressed={active}
                      >
                        <span
                          className="painting-style-btn__dot"
                          style={{ backgroundColor: style.accent }}
                        />
                        <span>{style.label}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="painting-algo-note">
                  <Info size={12} aria-hidden="true" />
                  <span>{activeStyleMeta.algorithmNote}</span>
                </p>
              </div>

              <div className="painting-divider" />

              {/* Geometry: Crop, Rotate, Resize */}
              <div className="painting-group">
                <div className="painting-group__head">
                  <span className="eyebrow">
                    <Crop size={11} aria-hidden="true" /> Crop, Rotate &amp; Resize
                  </span>
                </div>

                <div className="painting-rotate-row">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<RotateCcw size={13} />}
                    onClick={() =>
                      updateField(
                        'rotateDeg',
                        (((editState.rotateDeg + 270) % 360) as 0 | 90 | 180 | 270)
                      )
                    }
                    disabled={!loadedImage}
                  >
                    Rotate -90°
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<RotateCw size={13} />}
                    onClick={() =>
                      updateField(
                        'rotateDeg',
                        (((editState.rotateDeg + 90) % 360) as 0 | 90 | 180 | 270)
                      )
                    }
                    disabled={!loadedImage}
                  >
                    Rotate +90°
                  </Button>
                </div>

                <div className="painting-aspect-row">
                  {CROP_ASPECTS.map((aspect) => (
                    <button
                      key={aspect.id}
                      type="button"
                      className={`painting-chip ${
                        editState.cropAspect === aspect.id ? 'is-active' : ''
                      }`}
                      onClick={() => updateField('cropAspect', aspect.id)}
                      disabled={!loadedImage}
                    >
                      {aspect.label}
                    </button>
                  ))}
                </div>

                <label className="painting-slider">
                  <div>
                    <span>Crop Zoom</span>
                    <span className="tech-label">{editState.cropZoom.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={2.4}
                    step={0.05}
                    value={editState.cropZoom}
                    disabled={!loadedImage}
                    onChange={(e) => updateField('cropZoom', parseFloat(e.target.value))}
                  />
                </label>

                {editState.cropZoom > 1.02 && (
                  <div className="painting-pan-row">
                    <label className="painting-slider">
                      <div>
                        <span>Crop X</span>
                        <span className="tech-label">
                          {Math.round(editState.cropOffsetX * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-0.5}
                        max={0.5}
                        step={0.05}
                        value={editState.cropOffsetX}
                        onChange={(e) =>
                          updateField('cropOffsetX', parseFloat(e.target.value))
                        }
                      />
                    </label>
                    <label className="painting-slider">
                      <div>
                        <span>Crop Y</span>
                        <span className="tech-label">
                          {Math.round(editState.cropOffsetY * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-0.5}
                        max={0.5}
                        step={0.05}
                        value={editState.cropOffsetY}
                        onChange={(e) =>
                          updateField('cropOffsetY', parseFloat(e.target.value))
                        }
                      />
                    </label>
                  </div>
                )}

                <label className="painting-slider">
                  <div>
                    <span>Output Resize</span>
                    <span className="tech-label">
                      {Math.round(editState.resizeScale * 100)}%
                      {outputDims ? ` (${outputDims.width}×${outputDims.height})` : ''}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.25}
                    max={1}
                    step={0.05}
                    value={editState.resizeScale}
                    disabled={!loadedImage}
                    onChange={(e) =>
                      updateField('resizeScale', parseFloat(e.target.value))
                    }
                  />
                </label>
              </div>

              <div className="painting-divider" />

              {/* Tone & Sharpness */}
              <div className="painting-group">
                <div className="painting-group__head">
                  <span className="eyebrow">
                    <Sliders size={11} aria-hidden="true" /> Tone &amp; Clarity
                  </span>
                </div>

                {editState.style !== 'original' && (
                  <label className="painting-slider">
                    <div>
                      <span>Style Intensity</span>
                      <span className="tech-label">
                        {Math.round(editState.filterStrength * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={editState.filterStrength}
                      disabled={!loadedImage}
                      onChange={(e) =>
                        updateField('filterStrength', parseFloat(e.target.value))
                      }
                    />
                  </label>
                )}

                <label className="painting-slider">
                  <div>
                    <span>Brightness</span>
                    <span className="tech-label">
                      {editState.brightness >= 0
                        ? `+${editState.brightness}`
                        : editState.brightness}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-40}
                    max={40}
                    step={2}
                    value={editState.brightness}
                    disabled={!loadedImage}
                    onChange={(e) =>
                      updateField('brightness', parseFloat(e.target.value))
                    }
                  />
                </label>

                <label className="painting-slider">
                  <div>
                    <span>Contrast</span>
                    <span className="tech-label">{editState.contrast.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    value={editState.contrast}
                    disabled={!loadedImage}
                    onChange={(e) => updateField('contrast', parseFloat(e.target.value))}
                  />
                </label>

                <label className="painting-slider">
                  <div>
                    <span>Saturation</span>
                    <span className="tech-label">
                      {Math.round(editState.saturation * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={editState.saturation}
                    disabled={!loadedImage}
                    onChange={(e) =>
                      updateField('saturation', parseFloat(e.target.value))
                    }
                  />
                </label>

                <label className="painting-slider">
                  <div>
                    <span>Sharpness (3×3 Kernel)</span>
                    <span className="tech-label">
                      {Math.round(editState.sharpness * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={editState.sharpness}
                    disabled={!loadedImage}
                    onChange={(e) => updateField('sharpness', parseFloat(e.target.value))}
                  />
                </label>
              </div>
            </Card>

            {/* Right Canvas Stage */}
            <Card padding="md" accent="pink" className="painting-stage-card">
              <div className="painting-stage__toolbar">
                <div className="painting-stage__history">
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Undo2 size={14} />}
                    onClick={handleUndo}
                    disabled={!canUndo}
                  >
                    Undo
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Redo2 size={14} />}
                    onClick={handleRedo}
                    disabled={!canRedo}
                  >
                    Redo
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<RotateCcw size={13} />}
                    onClick={handleResetEdits}
                    disabled={!loadedImage}
                  >
                    Reset
                  </Button>
                </div>

                <Button
                  variant={compareBeforeAfter ? 'primary' : 'secondary'}
                  size="sm"
                  icon={<Columns2 size={14} />}
                  onClick={() => setCompareBeforeAfter((p) => !p)}
                  disabled={!loadedImage}
                >
                  {compareBeforeAfter ? 'Exit Compare' : 'Before / After'}
                </Button>
              </div>

              <div className="painting-stage__viewport">
                {!loadedImage ? (
                  <div
                    className="painting-empty-stage"
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                  >
                    <Paintbrush size={28} aria-hidden="true" />
                    <h3>Choose a photograph to paint</h3>
                    <p>
                      Upload any couple photo or pick one from your Memories above to
                      begin applying genuine Canvas brushstrokes and color grading.
                    </p>
                  </div>
                ) : (
                  <div className="painting-canvas-frame">
                    <canvas
                      ref={afterCanvasRef}
                      className="painting-canvas"
                      aria-label={`Painted artwork preview: ${sourceTitle}`}
                    />
                    <canvas
                      ref={beforeCanvasRef}
                      className={`painting-canvas painting-canvas--before ${
                        compareBeforeAfter ? 'is-active' : ''
                      }`}
                      style={
                        compareBeforeAfter
                          ? { clipPath: `inset(0 ${100 - comparePercent}% 0 0)` }
                          : undefined
                      }
                      aria-hidden={!compareBeforeAfter}
                    />
                    {compareBeforeAfter && (
                      <>
                        <div
                          className="painting-compare-divider"
                          style={{ left: `${comparePercent}%` }}
                          aria-hidden="true"
                        >
                          <span>⇄</span>
                        </div>
                        <input
                          type="range"
                          min={4}
                          max={96}
                          value={comparePercent}
                          onChange={(e) => setComparePercent(Number(e.target.value))}
                          className="painting-compare-range"
                          aria-label="Slide to compare before and after painting"
                        />
                      </>
                    )}
                    {isProcessingRender && (
                      <div className="painting-rendering-pill tech-label">
                        Processing pixels…
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="painting-stage__footer">
                <div className="painting-stage__downloads">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Download size={14} />}
                    onClick={() => void handleDownloadEdited('png')}
                    disabled={!loadedImage || isDownloading}
                  >
                    Download PNG
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Download size={14} />}
                    onClick={() => void handleDownloadEdited('jpeg')}
                    disabled={!loadedImage || isDownloading}
                  >
                    Download JPG
                  </Button>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  icon={<BookmarkPlus size={14} />}
                  onClick={() => {
                    setSaveError(null);
                    setSaveTitle(
                      saveTitle || `${sourceTitle} (${activeStyleMeta.label})`
                    );
                    setSaveModalOpen(true);
                  }}
                  disabled={!loadedImage}
                >
                  Save Artwork
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Personal Artwork Gallery ("My Artworks") */}
      <section ref={galleryRef} className="section section-divider painting-gallery-section">
        <div className="container">
          <header className="painting-section-header">
            <div>
              <span className="eyebrow">PRIVATE EXHIBITION · {artworks.length} SAVED</span>
              <h2 className="section-heading painting-section-header__title">
                My <em>Artworks</em>
              </h2>
            </div>
            <p className="body-copy painting-section-header__sub">
              Your finished paintings live separately in Supabase (`public.artworks`),
              preserving every original couple photograph untouched.
            </p>
          </header>

          {artworksError && (
            <div className="painting-gallery-error" role="alert">
              <span>{artworksError}</span>
              <Button variant="ghost" size="sm" onClick={() => void loadArtworks()}>
                Retry
              </Button>
            </div>
          )}

          {isLoadingArtworks ? (
            <div className="painting-gallery-loading">
              <span className="eyebrow">LOADING MY ARTWORKS…</span>
            </div>
          ) : artworks.length === 0 ? (
            <Card padding="lg" className="painting-gallery-empty">
              <span className="eyebrow">EXHIBITION EMPTY</span>
              <p className="card-title">No saved paintings yet</p>
              <p className="body-copy">
                Paint a photograph in the studio above and click “Save Artwork” to build
                your personal collection.
              </p>
            </Card>
          ) : (
            <div className="painting-artworks-grid">
              {artworks.map((artwork) => (
                <article key={artwork.id} className="artwork-card">
                  <div
                    className="artwork-card__media"
                    role="button"
                    tabIndex={0}
                    onClick={() => setViewingArtwork(artwork)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setViewingArtwork(artwork);
                      }
                    }}
                  >
                    <img
                      src={artwork.signedUrl}
                      alt={artwork.title}
                      loading="lazy"
                    />
                    <span className="artwork-card__style-pill">{artwork.artStyle}</span>
                  </div>

                  <div className="artwork-card__body">
                    <div>
                      <h3 className="artwork-card__title">{artwork.title}</h3>
                      <span className="tech-label artwork-card__dates">
                        Created {new Date(artwork.createdAt).toLocaleDateString()}
                        {artwork.updatedAt !== artwork.createdAt
                          ? ` · Updated ${new Date(artwork.updatedAt).toLocaleDateString()}`
                          : ''}
                      </span>
                    </div>

                    <div className="artwork-card__actions">
                      <button
                        type="button"
                        className="artwork-card__btn"
                        onClick={() => setViewingArtwork(artwork)}
                        title="View artwork"
                      >
                        <Eye size={13} />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        className="artwork-card__btn"
                        onClick={() => void handleEditSavedArtwork(artwork)}
                        title="Reopen in Art Painting studio"
                      >
                        <Paintbrush size={13} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        className="artwork-card__btn"
                        onClick={() => {
                          setRenameDraft(artwork.title);
                          setRenamingArtwork(artwork);
                        }}
                        title="Rename artwork"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        className="artwork-card__btn"
                        onClick={() => void handleDownloadSavedArtwork(artwork)}
                        title="Download PNG"
                      >
                        <Download size={13} />
                      </button>
                      <button
                        type="button"
                        className="artwork-card__btn artwork-card__btn--danger"
                        onClick={() => setDeletingArtwork(artwork)}
                        title="Delete artwork"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Save Artwork Modal */}
      <Modal
        isOpen={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title="Save to My Artworks"
        subtitle="Supabase Private Exhibition"
        size="md"
      >
        <form className="save-memory-form" onSubmit={handleSaveArtwork}>
          <label className="save-memory-form__field">
            <span className="tech-label">Artwork Title</span>
            <input
              type="text"
              required
              maxLength={120}
              value={saveTitle}
              onChange={(e) => setSaveTitle(e.target.value)}
              placeholder="e.g., Sunset Oil Portrait"
            />
          </label>
          <p className="body-copy" style={{ margin: 0, fontSize: '0.85rem' }}>
            Style: <strong>{activeStyleMeta.label}</strong>. Saved separately from your
            original photograph.
          </p>
          {saveError && (
            <p className="painting-error" role="alert">
              {saveError}
            </p>
          )}
          <div className="save-memory-form__actions">
            <Button
              variant="ghost"
              onClick={() => setSaveModalOpen(false)}
              disabled={isSavingArtwork}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSavingArtwork}
              icon={
                isSavingArtwork ? (
                  <Loader2 size={14} className="painting-spin" />
                ) : (
                  <Check size={14} />
                )
              }
            >
              {isSavingArtwork ? 'Saving…' : 'Save Artwork'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Saved Artwork Modal */}
      <Modal
        isOpen={Boolean(viewingArtwork)}
        onClose={() => setViewingArtwork(null)}
        title={viewingArtwork?.title}
        subtitle={viewingArtwork?.artStyle}
        size="xl"
      >
        {viewingArtwork && (
          <div className="painting-view-modal">
            <img
              src={viewingArtwork.signedUrl}
              alt={viewingArtwork.title}
              className="painting-view-modal__img"
            />
            <div className="painting-view-modal__actions">
              <Button
                variant="secondary"
                size="sm"
                icon={<Download size={14} />}
                onClick={() => void handleDownloadSavedArtwork(viewingArtwork)}
              >
                Download
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={<Paintbrush size={14} />}
                onClick={() => void handleEditSavedArtwork(viewingArtwork)}
              >
                Edit in Workspace
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Rename Artwork Modal */}
      <Modal
        isOpen={Boolean(renamingArtwork)}
        onClose={() => setRenamingArtwork(null)}
        title="Rename Artwork"
        size="md"
      >
        <form className="save-memory-form" onSubmit={handleConfirmRename}>
          <label className="save-memory-form__field">
            <span className="tech-label">New Artwork Title</span>
            <input
              type="text"
              required
              maxLength={120}
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
            />
          </label>
          <div className="save-memory-form__actions">
            <Button
              variant="ghost"
              onClick={() => setRenamingArtwork(null)}
              disabled={isGalleryBusy}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isGalleryBusy}>
              {isGalleryBusy ? 'Renaming…' : 'Save Name'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingArtwork)}
        onClose={() => setDeletingArtwork(null)}
        title="Delete this artwork?"
        subtitle="Confirm Deletion"
        size="md"
      >
        {deletingArtwork && (
          <div className="save-memory-form">
            <p className="body-copy" style={{ margin: 0 }}>
              Remove <strong>{deletingArtwork.title}</strong> from My Artworks? Your
              original couple photographs in Memories will remain safe.
            </p>
            <div className="save-memory-form__actions">
              <Button
                variant="secondary"
                onClick={() => setDeletingArtwork(null)}
                disabled={isGalleryBusy}
              >
                Keep Artwork
              </Button>
              <Button
                variant="danger"
                onClick={() => void handleConfirmDelete()}
                disabled={isGalleryBusy}
              >
                {isGalleryBusy ? 'Deleting…' : 'Delete Artwork'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
