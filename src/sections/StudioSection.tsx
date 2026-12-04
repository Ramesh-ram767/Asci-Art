import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Film,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  RotateCw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useRevealOnScroll } from '../animations/motion';
import { StudioControls } from '../components/controls/StudioControls';
import {
  CinematicAsciiStage,
  type StageMode,
} from '../components/studio/CinematicAsciiStage';
import { AbstractAsciiCanvas } from '../components/ui/AbstractAsciiCanvas';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { PhotoUploadDropzone } from '../components/upload/PhotoUploadDropzone';
import {
  exportAsciiText,
  renderAsciiFrame,
} from '../engine/asciiEngine';
import type {
  AsciiFrame,
  AsciiRenderSettings,
  CoupleMemory,
  TransitionSettings,
} from '../types/ascii';
import {
  downloadOriginalPhoto,
  exportAsciiSvg,
  exportAsciiTxtFile,
  exportHighResAsciiPng,
  recordTransformationWebm,
} from '../utils/exportSystem';
import {
  computeFileHash,
  deriveMemoryTitleFromFilename,
  formatFileSize,
  inspectAndPreparePhoto,
  loadImageFromUrl,
  MAX_PHOTO_FILE_BYTES,
} from '../utils/imageProcessing';
import './StudioSection.css';

export interface StudioSectionProps {
  activeSourceSrc: string | null;
  activeSourceBlob?: Blob | null;
  activeTitle: string;
  isFetchingSource?: boolean;
  sourceFetchError?: string | null;
  personalWhisper?: string;
  settings: AsciiRenderSettings;
  transitionSettings: TransitionSettings;
  onSourceChange: (src: string, title?: string, blob?: Blob) => void;
  onSettingsChange: (next: AsciiRenderSettings) => void;
  onTransitionSettingsChange: (next: TransitionSettings) => void;
  onSaveMemory: (memory: CoupleMemory) => Promise<void>;
  onNotify?: (message: string) => void;
}

const MAGIC_WHISPERS = [
  'Some moments were meant to stay luminous forever.',
  'Two hearts, one quiet constellation of light.',
  'Even in monochrome or neon, every frame still remembers you.',
];

export function StudioSection({
  activeSourceSrc,
  activeSourceBlob = null,
  activeTitle,
  isFetchingSource = false,
  sourceFetchError = null,
  personalWhisper,
  settings,
  transitionSettings,
  onSourceChange,
  onSettingsChange,
  onTransitionSettingsChange,
  onSaveMemory,
  onNotify,
}: StudioSectionProps) {
  const { ref, isVisible } = useRevealOnScroll<HTMLElement>(0.05);
  const stageFullscreenRef = useRef<HTMLDivElement | null>(null);
  const magicTimerRef = useRef<number | null>(null);

  const [resolvedStageSrc, setResolvedStageSrc] = useState<string | null>(null);
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);
  const [frame, setFrame] = useState<AsciiFrame | null>(null);
  const [isDecoding, setIsDecoding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [stageMode, setStageMode] = useState<StageMode>('transform');
  const [transitionRunId, setTransitionRunId] = useState(0);
  const [splitPercent, setSplitPercent] = useState(50);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);

  // "Make it magical ✦" surprise state
  const [isMagicalDim, setIsMagicalDim] = useState(false);
  const [magicRunId, setMagicRunId] = useState(0);
  const [activeWhisper, setActiveWhisper] = useState<string | null>(null);

  // Save to Memories modal
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [memoryTitle, setMemoryTitle] = useState(activeTitle || 'Midnight Frame');
  const [memoryDate, setMemoryDate] = useState('');
  const [memoryCaption, setMemoryCaption] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Complete Export modal
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [pngTransparent, setPngTransparent] = useState(false);
  const [pngCaption, setPngCaption] = useState('');
  const [exportBusy, setExportBusy] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    setMemoryTitle(activeTitle || 'Untitled Memory');
  }, [activeTitle]);

  useEffect(() => {
    return () => {
      if (magicTimerRef.current) window.clearTimeout(magicTimerRef.current);
    };
  }, []);

  // Decode source image from preserved Blob or URL without mutating the original
  useEffect(() => {
    let createdObjectUrl: string | null = null;
    const sourceUrl = activeSourceBlob
      ? (createdObjectUrl = URL.createObjectURL(activeSourceBlob))
      : activeSourceSrc;

    if (!sourceUrl) {
      setResolvedStageSrc(null);
      setLoadedImage(null);
      setFrame(null);
      return;
    }

    let cancelled = false;
    setIsDecoding(true);
    setError(null);
    setResolvedStageSrc(sourceUrl);

    loadImageFromUrl(sourceUrl)
      .then((img) => {
        if (cancelled) return;
        setLoadedImage(img);
        setFrame(renderAsciiFrame(img, settings));
        setStageMode('transform');
        setTransitionRunId((n) => n + 1);
        setIsDecoding(false);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to decode photo.');
          setIsDecoding(false);
        }
      });

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSourceSrc, activeSourceBlob]);

  // Debounce pixel-to-ASCII regeneration when sliders/presets change
  useEffect(() => {
    if (!loadedImage) return;
    const timer = window.setTimeout(() => {
      setFrame(renderAsciiFrame(loadedImage, settings));
    }, 65);
    return () => window.clearTimeout(timer);
  }, [
    loadedImage,
    settings.columns,
    settings.contrast,
    settings.brightness,
    settings.colorIntensity,
    settings.palette,
    settings.charset,
    settings.invert,
  ]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleFileSelected = async (file: File) => {
    if (file.size === 0) {
      setError('This file appears empty.');
      return;
    }
    if (file.size > MAX_PHOTO_FILE_BYTES) {
      setError(
        `"${file.name}" is ${formatFileSize(file.size)}. Please choose a photograph under 25 MB.`
      );
      return;
    }

    setIsDecoding(true);
    setError(null);
    try {
      await inspectAndPreparePhoto(file);
      const baseName = deriveMemoryTitleFromFilename(file.name);
      onSourceChange('', baseName, file);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not decode image.');
      setIsDecoding(false);
    }
  };

  const triggerTransform = () => {
    if (!loadedImage) return;
    setStageMode('transform');
    setTransitionRunId((n) => n + 1);
  };

  const handleMakeItMagical = () => {
    if (!frame) return;
    if (stageMode === 'original' || stageMode === 'transform') {
      setStageMode('ascii');
    }
    const whisper =
      personalWhisper && personalWhisper.trim()
        ? personalWhisper.trim()
        : MAGIC_WHISPERS[magicRunId % MAGIC_WHISPERS.length];

    setIsMagicalDim(true);
    setActiveWhisper(whisper);
    setMagicRunId((n) => n + 1);

    if (magicTimerRef.current) window.clearTimeout(magicTimerRef.current);
    magicTimerRef.current = window.setTimeout(() => {
      setIsMagicalDim(false);
      setActiveWhisper(null);
    }, 4500);
  };

  const handleToggleFullscreen = async () => {
    const el = stageFullscreenRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  const handleCopyAscii = async () => {
    if (!frame) return;
    const text = exportAsciiText(frame);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify?.('ASCII characters copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Clipboard access was denied by your browser.');
    }
  };

  const runExport = async (
    key: string,
    task: () => Promise<string> | string
  ) => {
    setExportBusy(key);
    setExportError(null);
    try {
      const filename = await task();
      onNotify?.(`Downloaded ${filename}`);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Export failed. Please try again.'
      );
    } finally {
      setExportBusy(null);
    }
  };

  const handleConfirmSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeSourceBlob && !activeSourceSrc) return;
    setIsSaving(true);
    setSaveError(null);

    try {
      const cleanCaption = memoryCaption.trim();
      const cleanDate = memoryDate.trim() || undefined;
      let fileHash: string | undefined;
      let width = loadedImage?.naturalWidth;
      let height = loadedImage?.naturalHeight;
      let previewBlob: Blob | undefined;

      if (activeSourceBlob) {
        fileHash = await computeFileHash(activeSourceBlob);
        if (activeSourceBlob instanceof File) {
          const info = await inspectAndPreparePhoto(activeSourceBlob);
          width = info.width;
          height = info.height;
          previewBlob = info.previewBlob;
        }
      }

      // Saved ASCII artwork lives in the separate Saved ASCII Artworks section (kind: 'ascii')
      const memory: CoupleMemory = {
        id: `ascii-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'ascii',
        title: memoryTitle.trim() || 'Untitled ASCII Edition',
        caption: cleanCaption,
        note: cleanCaption,
        date: cleanDate,
        originalBlob: activeSourceBlob ?? undefined,
        previewBlob,
        imageSrc: activeSourceBlob ? '' : (activeSourceSrc ?? ''),
        fileName:
          activeSourceBlob instanceof File ? activeSourceBlob.name : undefined,
        fileSize: activeSourceBlob?.size,
        mimeType: activeSourceBlob?.type || undefined,
        fileHash,
        width,
        height,
        settings: { ...settings },
        createdAt: Date.now(),
      };

      await onSaveMemory(memory);
      setSaveModalOpen(false);
      setMemoryCaption('');
      setMemoryDate('');
    } catch (err) {
      console.error('[StudioSaveModal] Save failed:', err);
      setSaveError(
        err instanceof Error ? err.message : 'Could not save artwork.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const hasSource = Boolean(activeSourceBlob || activeSourceSrc);

  return (
    <section
      id="studio"
      ref={ref}
      className={`section studio-section ${isMagicalDim ? 'is-magical-dim' : ''}`}
    >
      <div className="container">
        <header className={`studio-header reveal ${isVisible ? 'is-visible' : ''}`}>
          <div>
            <span className="eyebrow">01 · RGB ASCII Studio</span>
            <h2 className="section-heading studio-heading">
              Transform a photograph into <em>light</em>
            </h2>
          </div>
          <p className="body-copy studio-subtitle">
            Every character is sampled live from your image&apos;s true RGB color and
            luminance—never faked, never uploaded to any server.
          </p>
        </header>

        <div className="studio-workspace">
          {/* Controls Column */}
          <Card
            padding="lg"
            className={`studio-sidebar reveal reveal-delay-1 ${
              isVisible ? 'is-visible' : ''
            }`}
          >
            <PhotoUploadDropzone
              onFileSelected={handleFileSelected}
              hasActivePhoto={hasSource}
              isLoading={isDecoding || isFetchingSource}
              errorMessage={sourceFetchError || error}
            />

            <div className="studio-sidebar__divider" />

            <StudioControls
              settings={settings}
              transitionSettings={transitionSettings}
              onChange={onSettingsChange}
              onTransitionChange={onTransitionSettingsChange}
            />
          </Card>

          {/* Artwork Stage Column */}
          <div
            ref={stageFullscreenRef}
            className={`studio-stage-wrap reveal reveal-delay-2 ${
              isVisible ? 'is-visible' : ''
            } ${isFullscreen ? 'is-css-fullscreen' : ''}`}
          >
            <Card padding="md" accent="purple" className="studio-stage-card">
              <div className="studio-stage__toolbar">
                <div className="studio-segmented" role="tablist" aria-label="Stage view">
                  {(
                    [
                      { id: 'ascii', label: 'ASCII Art' },
                      { id: 'original', label: 'Original Photo' },
                      { id: 'split', label: 'Split View' },
                    ] as Array<{ id: StageMode; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={stageMode === tab.id}
                      disabled={!frame}
                      className={`studio-segmented__btn ${
                        stageMode === tab.id ? 'is-active' : ''
                      }`}
                      onClick={() => setStageMode(tab.id)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="studio-stage__transition-btns">
                  <Button
                    variant="primary"
                    size="sm"
                    icon={
                      stageMode === 'ascii' || stageMode === 'transform' ? (
                        <RotateCw size={13} />
                      ) : (
                        <Sparkles size={14} />
                      )
                    }
                    onClick={triggerTransform}
                    disabled={!frame}
                    title="Run 5-step photo-to-ASCII transformation"
                  >
                    {stageMode === 'ascii' || stageMode === 'transform'
                      ? 'Replay Transform'
                      : 'Transform into Art'}
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Wand2 size={13} />}
                    onClick={handleMakeItMagical}
                    disabled={!frame}
                    className="studio-magic-btn"
                    title="Reveal glowing romantic surge"
                  >
                    Make it magical ✦
                  </Button>

                  <Button
                    variant="ghost"
                    size="sm"
                    icon={
                      isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />
                    }
                    onClick={handleToggleFullscreen}
                    aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                    title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  />
                </div>
              </div>

              <div className="studio-stage__viewport">
                {loadedImage && frame && resolvedStageSrc ? (
                  <CinematicAsciiStage
                    image={loadedImage}
                    imageSrc={resolvedStageSrc}
                    frame={frame}
                    settings={settings}
                    transitionSettings={transitionSettings}
                    mode={stageMode}
                    transitionRunId={transitionRunId}
                    splitPercent={splitPercent}
                    magicRunId={magicRunId}
                    magicWhisper={activeWhisper}
                    onSplitPercentChange={setSplitPercent}
                    alt={`ASCII artwork of ${activeTitle}`}
                  />
                ) : (
                  <div className="studio-empty-stage">
                    <AbstractAsciiCanvas
                      variant="nebula"
                      label="SAMPLE ABSTRACT COMPOSITION · UPLOAD A MEMORY TO BEGIN"
                    />
                  </div>
                )}
              </div>

              <div className="studio-stage__actions">
                <div className="studio-stage__action-group">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={copied ? <Check size={14} /> : <Copy size={14} />}
                    onClick={handleCopyAscii}
                    disabled={!frame}
                  >
                    {copied ? 'Copied Text' : 'Copy ASCII'}
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Download size={14} />}
                    onClick={() => {
                      setExportError(null);
                      setExportModalOpen(true);
                    }}
                    disabled={!frame}
                  >
                    Export Artwork
                  </Button>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  icon={<BookmarkPlus size={14} />}
                  onClick={() => {
                    setSaveError(null);
                    setSaveModalOpen(true);
                  }}
                  disabled={!frame}
                >
                  Save to Memories
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </div>

      {/* Export Options Modal */}
      <Modal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="Export Artwork & Memory"
        subtitle="Phase 7 · Lossless Local Export"
        size="md"
      >
        {frame && (
          <div className="studio-export-modal">
            <div className="studio-export-options">
              <label className="studio-export-check">
                <input
                  type="checkbox"
                  checked={pngTransparent}
                  onChange={(e) => setPngTransparent(e.target.checked)}
                />
                <span>Transparent background (PNG &amp; SVG)</span>
              </label>

              <label className="save-memory-form__field">
                <span className="tech-label">Optional Artwork Caption</span>
                <input
                  type="text"
                  maxLength={96}
                  value={pngCaption}
                  onChange={(e) => setPngCaption(e.target.value)}
                  placeholder="Optional poetic line at bottom of PNG / SVG…"
                />
              </label>
            </div>

            <div className="studio-export-grid">
              <button
                type="button"
                className="studio-export-card"
                disabled={exportBusy !== null}
                onClick={() =>
                  runExport('png', () =>
                    exportHighResAsciiPng(frame, settings, activeTitle, {
                      transparentBackground: pngTransparent,
                      caption: pngCaption,
                    })
                  )
                }
              >
                <ImageIcon size={18} />
                <div>
                  <strong>Color ASCII PNG</strong>
                  <span>1920px high-res · {pngTransparent ? 'Transparent' : 'Deep Cosmic'}</span>
                </div>
              </button>

              <button
                type="button"
                className="studio-export-card"
                disabled={exportBusy !== null}
                onClick={() =>
                  runExport('svg', () =>
                    exportAsciiSvg(frame, settings, activeTitle, {
                      transparentBackground: pngTransparent,
                      caption: pngCaption,
                    })
                  )
                }
              >
                <FileCode2 size={18} />
                <div>
                  <strong>Vector ASCII SVG</strong>
                  <span>Infinite-scale color glyph vector</span>
                </div>
              </button>

              <button
                type="button"
                className="studio-export-card"
                disabled={exportBusy !== null}
                onClick={() =>
                  runExport('txt', () => exportAsciiTxtFile(frame, activeTitle))
                }
              >
                <FileText size={18} />
                <div>
                  <strong>Plain ASCII Text (.txt)</strong>
                  <span>Pure characters &amp; line breaks</span>
                </div>
              </button>

              <button
                type="button"
                className="studio-export-card"
                disabled={exportBusy !== null}
                onClick={() =>
                  runExport('original', () =>
                    downloadOriginalPhoto(
                      activeSourceBlob,
                      resolvedStageSrc,
                      activeTitle
                    )
                  )
                }
              >
                <Download size={18} />
                <div>
                  <strong>Original Photograph</strong>
                  <span>Untouched source photo file</span>
                </div>
              </button>

              {loadedImage && (
                <button
                  type="button"
                  className="studio-export-card studio-export-card--wide"
                  disabled={exportBusy !== null}
                  onClick={() =>
                    runExport('webm', () =>
                      recordTransformationWebm(
                        loadedImage,
                        frame,
                        settings,
                        transitionSettings,
                        activeTitle
                      )
                    )
                  }
                >
                  <Film size={18} />
                  <div>
                    <strong>
                      {exportBusy === 'webm'
                        ? 'Recording 5-step animation…'
                        : 'Animated Transformation (WebM)'}
                    </strong>
                    <span>
                      Records the live photo-to-ASCII reveal smoothly (~
                      {transitionSettings.durationSec.toFixed(1)}s)
                    </span>
                  </div>
                </button>
              )}
            </div>

            {exportError && (
              <p className="upload-block__error" role="alert">
                {exportError}
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Save Artwork to Memories Modal */}
      <Modal
        isOpen={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title="Save to Memories"
        subtitle="Saved ASCII Artworks Edition"
        size="md"
      >
        <form className="save-memory-form" onSubmit={handleConfirmSave}>
          <div className="save-memory-form__field">
            <label htmlFor="memory-title" className="tech-label">
              Artwork Name
            </label>
            <input
              id="memory-title"
              type="text"
              required
              maxLength={64}
              value={memoryTitle}
              onChange={(e) => setMemoryTitle(e.target.value)}
              placeholder="e.g., Late Evening Walk (Galaxy)"
            />
          </div>

          <div className="save-memory-form__field">
            <label htmlFor="memory-caption" className="tech-label">
              Caption (Optional)
            </label>
            <textarea
              id="memory-caption"
              rows={3}
              maxLength={240}
              value={memoryCaption}
              onChange={(e) => setMemoryCaption(e.target.value)}
              placeholder="A quiet note about this ASCII artwork…"
            />
          </div>

          <div className="save-memory-form__field">
            <label htmlFor="memory-date" className="tech-label">
              Date (Optional)
            </label>
            <input
              id="memory-date"
              type="date"
              value={memoryDate}
              onChange={(e) => setMemoryDate(e.target.value)}
              style={{ colorScheme: 'dark' }}
            />
          </div>

          {saveError && (
            <p className="upload-block__error" role="alert">
              {saveError}
            </p>
          )}

          <div className="save-memory-form__actions">
            <Button
              variant="ghost"
              onClick={() => setSaveModalOpen(false)}
              disabled={isSaving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving ? 'Saving…' : 'Save to Memories'}
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
