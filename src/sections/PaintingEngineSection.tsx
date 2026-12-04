import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import {
  InspirationCarousel,
  type InspirationItem,
} from '../components/painting-engine/InspirationCarousel';
import { KrishnaRadhaDemoModal } from '../components/painting-engine/KrishnaRadhaDemoModal';
import { SubscriptionBillingModal } from '../components/painting-engine/SubscriptionBillingModal';
import type { MainViewId } from '../components/navigation/Navbar';
import type {
  EngineArtStyle,
  EngineAspectRatio,
  OptionalSceneDetails,
  PaintedMemoryRecord,
  PaintedMemoryVersion,
  PaintingQuotaStatus,
  ReferenceCategory,
  ReferencePhotoItem,
  SceneConversationTurn,
  SceneInterpretationSummary,
  StoryFormat,
} from '../types/paintingEngine';
import { DEFAULT_OPTIONAL_SCENE_DETAILS } from '../types/paintingEngine';
import {
  deletePaintedMemoryRecord,
  editPaintingWithAI,
  fetchPaintedMemories,
  fetchPaintingQuota,
  generatePaintingWithAI,
  generateStoryWithAI,
  interpretSceneWithAI,
  PaintingEngineApiError,
  savePaintedMemoryRecord,
  uploadReferencePhotoToStorage,
} from '../services/paintingEngineService';
import './PaintingEngineSection.css';

interface PaintingEngineSectionProps {
  isAuthenticated: boolean;
  onOpenLogin: () => void;
  onNavigate: (view: MainViewId) => void;
  onNotify: (message: string) => void;
}

const ART_STYLES: EngineArtStyle[] = [
  'Cinematic Realism',
  'Digital Painting',
  'Oil Painting',
  'Watercolor',
  'Romantic Illustration',
  'Anime Art',
  'Fantasy Art',
  'Vintage Photography',
  'Storybook Illustration',
  'Photorealistic Reconstruction',
];

const ASPECT_RATIOS: EngineAspectRatio[] = ['16:9', '4:3', '1:1', '9:16'];

const STORY_FORMATS: StoryFormat[] = [
  'Short romantic story',
  'Detailed cinematic narration',
  'First-person memory',
  'Third-person storytelling',
  'Diary entry',
  'Poetic version',
  'Conversation between characters',
];

const EDIT_TAB_PRESETS: Record<
  'Composition' | 'Characters' | 'Environment' | 'Artistic Appearance',
  string[]
> = {
  Composition: [
    'Move couple slightly closer together toward center frame',
    'Zoom out to a wider scenic framing showing temple courtyard depth',
    'Shift camera angle slightly lower for cinematic presence',
  ],
  Characters: [
    'Make both expressions warmer with gentle eye contact',
    'Refine traditional silk folds and delicate jewelry details',
    'Keep poses slightly more relaxed and candid',
  ],
  Environment: [
    'Shift lighting to deep monsoon twilight with glowing brass diyas',
    'Add soft post-rain reflections and gentle golden rays',
    'Remove distracting background crowd for an intimate moment',
  ],
  'Artistic Appearance': [
    'Deepen painterly brushstroke richness and warm highlights',
    'Transform into luminous Romantic Watercolor texture',
    'Increase Cinematic Realism skin tones and ambient rim light',
  ],
};

export const PaintingEngineSection: React.FC<PaintingEngineSectionProps> = ({
  isAuthenticated,
  onOpenLogin,
  onNavigate,
  onNotify,
}) => {
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const inspirationRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  const [demoOpen, setDemoOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const [billingTab, setBillingTab] = useState<'plans' | 'dashboard'>('plans');

  const [quota, setQuota] = useState<PaintingQuotaStatus | null>(null);
  const [savedMemories, setSavedMemories] = useState<PaintedMemoryRecord[]>([]);
  const [loadingMemories, setLoadingMemories] = useState(false);

  // Inputs
  const [momentTitle, setMomentTitle] = useState('');
  const [description, setDescription] = useState('');
  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const [details, setDetails] = useState<OptionalSceneDetails>(
    DEFAULT_OPTIONAL_SCENE_DETAILS
  );
  const [aspectRatio, setAspectRatio] = useState<EngineAspectRatio>('16:9');

  // Reference photos & drag-and-drop / replace
  const [pendingCategory, setPendingCategory] = useState<ReferenceCategory>('Person');
  const [pendingLabel, setPendingLabel] = useState('');
  const [references, setReferences] = useState<ReferencePhotoItem[]>([]);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);

  // Memory Accuracy Mode & Interactive Conversation Block
  const [interpreting, setInterpreting] = useState(false);
  const [sceneSummary, setSceneSummary] =
    useState<SceneInterpretationSummary | null>(null);
  const [conversationTurns, setConversationTurns] = useState<SceneConversationTurn[]>([]);
  const [conversationDraft, setConversationDraft] = useState('');

  // Generation & Edit Studio
  const [generating, setGenerating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [engineError, setEngineError] = useState<{
    message: string;
    isSetupGap: boolean;
  } | null>(null);

  const [originalGeneratedPath, setOriginalGeneratedPath] = useState<string>('');
  const [versions, setVersions] = useState<PaintedMemoryVersion[]>([]);
  const [activeVersionIndex, setActiveVersionIndex] = useState<number>(-1);
  const [editTab, setEditTab] = useState<
    'Composition' | 'Characters' | 'Environment' | 'Artistic Appearance'
  >('Composition');
  const [editInstruction, setEditInstruction] = useState('');

  // Story Engine
  const [storyFormat, setStoryFormat] = useState<StoryFormat>('Short romantic story');
  const [storyText, setStoryText] = useState('');
  const [generatingStory, setGeneratingStory] = useState(false);

  // Saving & Viewing
  const [savingMemory, setSavingMemory] = useState(false);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [inspectMemory, setInspectMemory] = useState<PaintedMemoryRecord | null>(null);

  const loadAccountState = useCallback(async () => {
    if (!isAuthenticated) {
      setQuota(null);
      setSavedMemories([]);
      return;
    }
    setLoadingMemories(true);
    try {
      const [q, rows] = await Promise.all([
        fetchPaintingQuota(),
        fetchPaintedMemories(),
      ]);
      setQuota(q);
      setSavedMemories(rows);
    } catch {
      // Keep graceful UI if migration hasn't been applied yet
    } finally {
      setLoadingMemories(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void loadAccountState();
  }, [loadAccountState]);

  const scrollToWorkspace = () => {
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 30);
    });
  };

  const scrollToInspiration = () => {
    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        inspirationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 30);
    });
  };

  const handleLoadInspiration = (item: InspirationItem) => {
    setDescription(item.samplePrompt);
    setDetails((prev) => ({ ...prev, artisticStyle: item.style }));
    setEngineError(null);
    onNotify(`Starter memory loaded (${item.category}).`);
    scrollToWorkspace();
  };

  const addReferenceFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    if (!isAuthenticated) {
      onOpenLogin();
      return;
    }

    const nextItems: ReferencePhotoItem[] = [];
    for (let i = 0; i < fileList.length; i += 1) {
      const file = fileList[i];
      if (!file.type.startsWith('image/')) continue;
      const previewUrl = URL.createObjectURL(file);
      const label =
        pendingLabel.trim() ||
        (fileList.length > 1
          ? `${pendingCategory} ${references.length + nextItems.length + 1}`
          : `${pendingCategory} Reference`);
      nextItems.push({
        id: `ref-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl,
        category: pendingCategory,
        label,
      });
    }

    if (nextItems.length > 0) {
      setReferences((prev) => [...prev, ...nextItems]);
      setPendingLabel('');
    }
  };

  const handleReferenceFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    addReferenceFiles(e.target.files);
    e.target.value = '';
  };

  const handleReplaceReferenceSelected = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = replaceTargetId;
    setReplaceTargetId(null);
    if (!file || !targetId) return;

    const previewUrl = URL.createObjectURL(file);
    setReferences((prev) =>
      prev.map((item) => {
        if (item.id !== targetId) return item;
        if (item.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(item.previewUrl);
        }
        return {
          ...item,
          file,
          storagePath: undefined,
          previewUrl,
        };
      })
    );
  };

  const handleRemoveReference = (id: string) => {
    setReferences((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleApiError = (err: unknown) => {
    if (err instanceof PaintingEngineApiError) {
      const isSetupGap =
        err.code === 'PROVIDER_NOT_CONFIGURED' ||
        err.code === 'FUNCTION_NOT_DEPLOYED' ||
        err.code === 'GATEWAY_NOT_CONFIGURED' ||
        err.code === 'PROVIDER_AUTH_OR_PERMISSION_ERROR' ||
        err.code === 'MODEL_UNSUPPORTED_OR_NOT_FOUND';
      setEngineError({ message: err.message, isSetupGap });
      if (err.code === 'QUOTA_EXHAUSTED' || err.code === 'PLAN_UPGRADE_REQUIRED') {
        onNavigate('subscriptions');
      }
      return;
    }
    setEngineError({
      message: err instanceof Error ? err.message : 'Unexpected Painting Engine error.',
      isSetupGap: false,
    });
  };

  const ensureUploadedReferencePaths = async (): Promise<string[]> => {
    const updated = [...references];
    const paths: string[] = [];
    for (let i = 0; i < updated.length; i += 1) {
      const item = updated[i];
      if (item.storagePath) {
        paths.push(item.storagePath);
      } else if (item.file) {
        const uploaded = await uploadReferencePhotoToStorage(item.file);
        updated[i] = {
          ...item,
          storagePath: uploaded.storagePath,
          previewUrl: uploaded.signedUrl || item.previewUrl,
        };
        paths.push(uploaded.storagePath);
      }
    }
    setReferences(updated);
    return paths;
  };

  const formatAssistantSummaryBubble = (summary: SceneInterpretationSummary): string => {
    const lines = [
      `Understood ${summary.peopleCount || 1} person(s) in ${summary.location || 'your scene'} (${summary.timeAndLighting || 'specified lighting'}, mood: ${summary.mood || 'reflective'}).`,
    ];
    if (summary.missingDetails?.length) {
      lines.push(`Missing details: ${summary.missingDetails.join(', ')}.`);
    }
    if (summary.clarificationQuestion) {
      lines.push(summary.clarificationQuestion);
    } else {
      lines.push(
        'Everything important looks confirmed—you can refine anything here or click "Bring This Moment to Life ✨".'
      );
    }
    return lines.join(' ');
  };

  const handleInterpretScene = async () => {
    if (!isAuthenticated) {
      onOpenLogin();
      return;
    }
    if (!description.trim()) {
      setEngineError({
        message: 'Please describe the moment first so the AI can understand your scene.',
        isSetupGap: false,
      });
      return;
    }

    setInterpreting(true);
    setEngineError(null);
    try {
      const refPaths = await ensureUploadedReferencePaths();
      const summary = await interpretSceneWithAI({
        description: description.trim(),
        details,
        references: references.map((r) => ({ category: r.category, label: r.label })),
        referencePaths: refPaths,
        conversationHistory: conversationTurns.map((t) => ({
          role: t.role,
          text: t.text,
        })),
      });
      setSceneSummary(summary);
      setConversationTurns([
        {
          id: `turn-u-${Date.now()}`,
          role: 'user',
          text: description.trim(),
          createdAt: new Date().toISOString(),
        },
        {
          id: `turn-a-${Date.now() + 1}`,
          role: 'assistant',
          text: formatAssistantSummaryBubble(summary),
          createdAt: new Date().toISOString(),
        },
      ]);
      onNotify('Memory Accuracy summary ready — continue the conversation or paint now.');
    } catch (err) {
      handleApiError(err);
    } finally {
      setInterpreting(false);
    }
  };

  const handleConversationReply = async (replyText?: string) => {
    if (!isAuthenticated) {
      onOpenLogin();
      return;
    }
    const cleanReply = (replyText ?? conversationDraft).trim();
    if (!cleanReply) return;
    if (!description.trim()) {
      setDescription(cleanReply);
      setConversationDraft('');
      return;
    }

    const userTurn: SceneConversationTurn = {
      id: `turn-u-${Date.now()}`,
      role: 'user',
      text: cleanReply,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...conversationTurns, userTurn];
    setConversationTurns(nextHistory);
    setConversationDraft('');
    setInterpreting(true);
    setEngineError(null);

    try {
      const refPaths = await ensureUploadedReferencePaths();
      const mergedDescription = `${description.trim()}\nClarification: ${cleanReply}`;
      const summary = await interpretSceneWithAI({
        description: mergedDescription,
        details,
        references: references.map((r) => ({ category: r.category, label: r.label })),
        referencePaths: refPaths,
        conversationHistory: nextHistory.map((t) => ({
          role: t.role,
          text: t.text,
        })),
      });
      setDescription(mergedDescription);
      setSceneSummary(summary);
      setConversationTurns((prev) => [
        ...prev,
        {
          id: `turn-a-${Date.now() + 2}`,
          role: 'assistant',
          text: formatAssistantSummaryBubble(summary),
          createdAt: new Date().toISOString(),
        },
      ]);
      onNotify('Scene understanding updated from your conversation.');
    } catch (err) {
      handleApiError(err);
    } finally {
      setInterpreting(false);
    }
  };

  const handleGeneratePainting = async () => {
    if (!isAuthenticated) {
      onOpenLogin();
      return;
    }
    if (!description.trim()) {
      setEngineError({
        message: 'Describe the moment you want to recreate before generating.',
        isSetupGap: false,
      });
      return;
    }

    setGenerating(true);
    setEngineError(null);
    try {
      const refPaths = await ensureUploadedReferencePaths();
      const result = await generatePaintingWithAI({
        description: description.trim(),
        sceneSummary,
        referencePaths: refPaths,
        artStyle: details.artisticStyle,
        aspectRatio,
      });

      const initialVersion: PaintedMemoryVersion = {
        id: `v1-${Date.now()}`,
        storagePath: result.storagePath,
        signedUrl: result.signedUrl,
        label: 'V1 Original',
        createdAt: new Date().toISOString(),
      };

      setOriginalGeneratedPath(result.storagePath);
      setVersions([initialVersion]);
      setActiveVersionIndex(0);
      setActiveSavedId(null);
      await loadAccountState();
      onNotify('Your memory painting has been brought to life!');
    } catch (err) {
      handleApiError(err);
    } finally {
      setGenerating(false);
    }
  };

  const handleApplyEdit = async () => {
    if (!isAuthenticated) {
      onOpenLogin();
      return;
    }
    const currentCanvas = versions[activeVersionIndex];
    if (!editInstruction.trim() || !currentCanvas) return;

    setEditing(true);
    setEngineError(null);
    try {
      const refPaths = await ensureUploadedReferencePaths();
      const result = await editPaintingWithAI({
        sourceImagePath: currentCanvas.storagePath,
        description: description.trim(),
        sceneSummary,
        referencePaths: refPaths,
        artStyle: details.artisticStyle,
        aspectRatio,
        editInstruction: `${editTab}: ${editInstruction.trim()}`,
      });

      const nextVer: PaintedMemoryVersion = {
        id: `v-${Date.now()}`,
        storagePath: result.storagePath,
        signedUrl: result.signedUrl,
        label: `V${versions.length + 1} ${editTab}`,
        createdAt: new Date().toISOString(),
      };

      const sliced = versions.slice(0, activeVersionIndex + 1);
      const nextList = [...sliced, nextVer];
      setVersions(nextList);
      setActiveVersionIndex(nextList.length - 1);
      setEditInstruction('');
      await loadAccountState();
      onNotify('Artwork variation applied — Original V1 remains safely preserved.');
    } catch (err) {
      handleApiError(err);
    } finally {
      setEditing(false);
    }
  };

  const handleRegenerateVariation = async () => {
    if (!isAuthenticated) {
      onOpenLogin();
      return;
    }
    const currentCanvas = versions[activeVersionIndex];
    if (!currentCanvas) return;

    setEditing(true);
    setEngineError(null);
    try {
      const refPaths = await ensureUploadedReferencePaths();
      const result = await editPaintingWithAI({
        sourceImagePath: currentCanvas.storagePath,
        description: description.trim(),
        sceneSummary,
        referencePaths: refPaths,
        artStyle: details.artisticStyle,
        aspectRatio,
        editInstruction:
          'Create a refined subtle variation while keeping identical subjects, outfits, lighting mood, and setting.',
      });

      const nextVer: PaintedMemoryVersion = {
        id: `v-${Date.now()}`,
        storagePath: result.storagePath,
        signedUrl: result.signedUrl,
        label: `V${versions.length + 1} Variation`,
        createdAt: new Date().toISOString(),
      };

      const sliced = versions.slice(0, activeVersionIndex + 1);
      const nextList = [...sliced, nextVer];
      setVersions(nextList);
      setActiveVersionIndex(nextList.length - 1);
      onNotify('New variation generated — Original V1 remains safely preserved.');
    } catch (err) {
      handleApiError(err);
    } finally {
      setEditing(false);
    }
  };

  const handleGenerateStory = async (overrideFormat?: StoryFormat) => {
    const activeFormat = overrideFormat ?? storyFormat;
    if (!isAuthenticated) {
      onOpenLogin();
      return;
    }
    if (!description.trim()) {
      setEngineError({
        message: 'Describe your moment first so the companion story matches it.',
        isSetupGap: false,
      });
      return;
    }

    setGeneratingStory(true);
    setEngineError(null);
    try {
      const story = await generateStoryWithAI({
        description: description.trim(),
        format: activeFormat,
      });
      setStoryText(story);
      await loadAccountState();
      onNotify('Companion memory story crafted.');
    } catch (err) {
      handleApiError(err);
    } finally {
      setGeneratingStory(false);
    }
  };

  const handleSaveMemory = async () => {
    if (!isAuthenticated) {
      onOpenLogin();
      return;
    }
    const current = versions[activeVersionIndex];
    if (!current || !originalGeneratedPath) return;

    setSavingMemory(true);
    setEngineError(null);
    try {
      const title =
        momentTitle.trim() ||
        description.trim().slice(0, 48) ||
        'Reconstructed Memory';
      const saved = await savePaintedMemoryRecord({
        id: activeSavedId ?? undefined,
        title,
        originalPrompt: description.trim(),
        sceneSummary,
        generatedImagePath: current.storagePath,
        originalGeneratedPath,
        referenceImagePaths: references
          .map((r) => r.storagePath)
          .filter((p): p is string => Boolean(p)),
        versionHistory: versions,
        story: storyText.trim() || null,
        storyFormat: storyText.trim() ? storyFormat : null,
        style: details.artisticStyle,
      });
      setActiveSavedId(saved.id);
      await loadAccountState();
      onNotify('Saved to My Painted Memories.');
    } catch (err) {
      handleApiError(err);
    } finally {
      setSavingMemory(false);
    }
  };

  const handleLoadSavedIntoStudio = (rec: PaintedMemoryRecord) => {
    setActiveSavedId(rec.id);
    setMomentTitle(rec.title);
    setDescription(rec.originalPrompt);
    setSceneSummary(rec.sceneSummary);
    setOriginalGeneratedPath(rec.originalGeneratedPath);
    const list: PaintedMemoryVersion[] =
      rec.versionHistory && rec.versionHistory.length > 0
        ? rec.versionHistory
        : [
            {
              id: 'saved-v1',
              storagePath: rec.generatedImagePath,
              signedUrl: rec.generatedSignedUrl,
              label: 'Saved Version',
              createdAt: rec.createdAt,
            },
          ];
    setVersions(list);
    setActiveVersionIndex(list.length - 1);
    setStoryText(rec.story ?? '');
    if (rec.storyFormat && STORY_FORMATS.includes(rec.storyFormat as StoryFormat)) {
      setStoryFormat(rec.storyFormat as StoryFormat);
    }
    scrollToWorkspace();
    onNotify(`Loaded "${rec.title}" into the Painting Studio.`);
  };

  const handleDownloadUrl = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDownloadStoryTxt = () => {
    if (!storyText.trim()) return;
    const blob = new Blob([`${momentTitle || 'Painted Memory'}\n\n${storyText}`], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    handleDownloadUrl(url, 'painted-memory-story.txt');
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrintStoryPdf = () => {
    if (!storyText.trim()) return;
    const win = window.open('', '_blank', 'width=720,height=820');
    if (!win) return;
    win.document.write(
      `<html><head><title>${momentTitle || 'Painted Memory Story'}</title>` +
        `<style>body{font-family:Georgia,serif;padding:48px;line-height:1.8;color:#111;max-width:680px;margin:auto;}h1{font-size:26px;margin-bottom:8px;}small{color:#666;}</style>` +
        `</head><body><h1>${momentTitle || 'Painted Memory Story'}</h1><small>${storyFormat}</small><hr/>` +
        `<p>${storyText.replace(/</g, '&lt;').replace(/\n/g, '<br/>')}</p></body></html>`
    );
    win.document.close();
    win.focus();
    win.print();
  };

  const handleDeleteMemory = async (rec: PaintedMemoryRecord) => {
    try {
      await deletePaintedMemoryRecord(rec);
      setSavedMemories((prev) => prev.filter((item) => item.id !== rec.id));
      if (inspectMemory?.id === rec.id) setInspectMemory(null);
      onNotify('Painted memory deleted.');
    } catch (err) {
      handleApiError(err);
    }
  };

  const activeVersion =
    activeVersionIndex >= 0 && versions[activeVersionIndex]
      ? versions[activeVersionIndex]
      : null;

  const paintingsRemaining = quota
    ? Math.max(0, quota.freePaintingsLimit - quota.freePaintingsUsed)
    : 2;
  const storiesRemaining = quota
    ? Math.max(0, quota.freeStoriesLimit - quota.freeStoriesUsed)
    : 1;
  const hasActivePass =
    Boolean(quota?.activePlanType) &&
    Boolean(quota?.subscriptionExpiresAt) &&
    new Date(quota!.subscriptionExpiresAt!).getTime() > Date.now();

  return (
    <div className="pe-page">
      {/* 1. Hero Section */}
      <section className="pe-hero" aria-label="Painting Engine Hero">
        <div className="pe-hero__particles" aria-hidden="true" />
        <div className="pe-hero__content">
          <span className="pe-hero__eyebrow">
            Painting Engine — Bring Your Memories to Life
          </span>
          <h1 className="pe-hero__title">Every Moment Deserves a Masterpiece.</h1>
          <p className="pe-hero__subtitle">
            Some moments were never captured. Some memories deserve to be seen. Describe your imagination. We&apos;ll bring it to life.
          </p>
          <div className="pe-hero__ctas">
            <Button variant="primary" size="lg" onClick={scrollToWorkspace}>
              Create Your Masterpiece
            </Button>
            <Button variant="secondary" size="lg" onClick={scrollToInspiration}>
              Explore Artworks
            </Button>
            <Button variant="ghost" size="lg" onClick={() => setDemoOpen(true)}>
              See Demo
            </Button>
          </div>
        </div>

        <div className="pe-hero__visual">
          <img
            src="/painting-engine-hero.jpg"
            alt="Robotic artist delicately painting a luminous couple memory scene"
          />
          <div className="pe-hero__visual-caption">
            Memory Reconstruction Studio • Reference-Guided • Non-Destructive Edit History
          </div>
        </div>
      </section>

      {/* 2. Inspiration Carousel directly below Hero */}
      <div ref={inspirationRef} style={{ scrollMarginTop: '88px' }}>
        <InspirationCarousel onSelectInspiration={handleLoadInspiration} />
      </div>

      {/* 3. Studio + Sticky Help & Quota Sidebar */}
      <div className="pe-shell" ref={workspaceRef}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Credits & Access Header Bar */}
          <div className="pe-status-bar" aria-label="Painting Engine Credits Status">
            <div className="pe-status-bar__pills">
              {isAuthenticated ? (
                hasActivePass ? (
                  <span className="pe-status-pill">
                    Active Pass:{' '}
                    <strong>
                      {quota?.activePlanType === 'monthly'
                        ? 'Monthly ₹100 (30d)'
                        : 'Weekly ₹20 (7d)'}
                    </strong>
                  </span>
                ) : (
                  <>
                    <span className="pe-status-pill">
                      Paintings remaining: <strong>{paintingsRemaining} / 2</strong>
                    </span>
                    <span className="pe-status-pill">
                      Stories remaining: <strong>{storiesRemaining} / 1</strong>
                    </span>
                  </>
                )
              ) : (
                <span className="pe-status-pill">
                  Free Trial on Sign-In: <strong>2 Paintings • 1 Story</strong>
                </span>
              )}
              <span className="pe-status-pill">
                Demo: <strong>Unlimited Free</strong>
              </span>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('subscriptions')}
            >
              {hasActivePass ? 'Manage Plan' : 'View Monthly Plans'}
            </Button>
          </div>

          {engineError && (
            <div className={`pe-alert ${engineError.isSetupGap ? 'is-setup' : ''}`}>
              <strong>
                {engineError.isSetupGap
                  ? 'Server AI / Gateway Setup Needed'
                  : 'Painting Engine Notice'}
              </strong>
              <div>{engineError.message}</div>
            </div>
          )}

          <div className="pe-studio">
            {/* LEFT PANEL: Memory Description, Optional Fields, References, Accuracy */}
            <section className="pe-panel" aria-label="Memory Description Input">
              <div className="pe-panel__header">
                <h2 className="pe-panel__title">1. Describe Your Moment</h2>
                <span className="pe-panel__badge">Memory Input</span>
              </div>

              <div>
                <label htmlFor="pe-title" className="pe-field-label">
                  Memory Title (optional)
                </label>
                <input
                  id="pe-title"
                  className="pe-input"
                  value={momentTitle}
                  onChange={(e) => setMomentTitle(e.target.value)}
                  placeholder="e.g., Temple Steps After Rain"
                />
              </div>

              <div>
                <label htmlFor="pe-description" className="pe-field-label">
                  Tell us the moment you want to recreate.
                </label>
                <textarea
                  id="pe-description"
                  className="pe-textarea"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe who was there, what they wore, where you stood, the light, expressions, and the exact feeling you wish a camera had captured..."
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label htmlFor="pe-style" className="pe-field-label">
                    Artistic Style
                  </label>
                  <select
                    id="pe-style"
                    className="pe-select"
                    value={details.artisticStyle}
                    onChange={(e) =>
                      setDetails((prev) => ({
                        ...prev,
                        artisticStyle: e.target.value as EngineArtStyle,
                      }))
                    }
                  >
                    {ART_STYLES.map((style) => (
                      <option key={style} value={style}>
                        {style}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="pe-ratio" className="pe-field-label">
                    Canvas Aspect Ratio
                  </label>
                  <select
                    id="pe-ratio"
                    className="pe-select"
                    value={aspectRatio}
                    onChange={(e) =>
                      setAspectRatio(e.target.value as EngineAspectRatio)
                    }
                  >
                    {ASPECT_RATIOS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 12 Optional Scene Details */}
              <button
                type="button"
                className="pe-details-toggle"
                aria-expanded={showOptionalFields}
                onClick={() => setShowOptionalFields((prev) => !prev)}
              >
                <span>Optional Scene Details (12 fields for higher precision)</span>
                <span>{showOptionalFields ? 'Hide −' : 'Expand +'}</span>
              </button>

              {showOptionalFields && (
                <div className="pe-optional-grid">
                  <div>
                    <label className="pe-field-label">Location</label>
                    <input
                      className="pe-input"
                      value={details.location}
                      onChange={(e) =>
                        setDetails((p) => ({ ...p, location: e.target.value }))
                      }
                      placeholder="e.g., Ancient stone temple steps"
                    />
                  </div>
                  <div>
                    <label className="pe-field-label">Time of Day</label>
                    <input
                      className="pe-input"
                      value={details.timeOfDay}
                      onChange={(e) =>
                        setDetails((p) => ({ ...p, timeOfDay: e.target.value }))
                      }
                      placeholder="e.g., Golden sunset / dusk"
                    />
                  </div>
                  <div>
                    <label className="pe-field-label">Weather</label>
                    <input
                      className="pe-input"
                      value={details.weather}
                      onChange={(e) =>
                        setDetails((p) => ({ ...p, weather: e.target.value }))
                      }
                      placeholder="e.g., Soft drizzle just stopped"
                    />
                  </div>
                  <div>
                    <label className="pe-field-label">Season</label>
                    <input
                      className="pe-input"
                      value={details.season}
                      onChange={(e) =>
                        setDetails((p) => ({ ...p, season: e.target.value }))
                      }
                      placeholder="e.g., Early monsoon evening"
                    />
                  </div>
                  <div>
                    <label className="pe-field-label">Clothing / Attire</label>
                    <input
                      className="pe-input"
                      value={details.clothing}
                      onChange={(e) =>
                        setDetails((p) => ({ ...p, clothing: e.target.value }))
                      }
                      placeholder="e.g., Crimson half-saree & cream veshti"
                    />
                  </div>
                  <div>
                    <label className="pe-field-label">People &amp; Positions</label>
                    <input
                      className="pe-input"
                      value={details.peopleAndPositions}
                      onChange={(e) =>
                        setDetails((p) => ({
                          ...p,
                          peopleAndPositions: e.target.value,
                        }))
                      }
                      placeholder="e.g., Facing each other two steps apart"
                    />
                  </div>
                  <div>
                    <label className="pe-field-label">Facial Expressions</label>
                    <input
                      className="pe-input"
                      value={details.facialExpressions}
                      onChange={(e) =>
                        setDetails((p) => ({
                          ...p,
                          facialExpressions: e.target.value,
                        }))
                      }
                      placeholder="e.g., Surprised gentle smile"
                    />
                  </div>
                  <div>
                    <label className="pe-field-label">Background Objects</label>
                    <input
                      className="pe-input"
                      value={details.backgroundObjects}
                      onChange={(e) =>
                        setDetails((p) => ({
                          ...p,
                          backgroundObjects: e.target.value,
                        }))
                      }
                      placeholder="e.g., Brass oil lamps, jasmine garland"
                    />
                  </div>
                  <div>
                    <label className="pe-field-label">Lighting</label>
                    <input
                      className="pe-input"
                      value={details.lighting}
                      onChange={(e) =>
                        setDetails((p) => ({ ...p, lighting: e.target.value }))
                      }
                      placeholder="e.g., Warm flickering oil lamps"
                    />
                  </div>
                  <div>
                    <label className="pe-field-label">Camera Angle</label>
                    <input
                      className="pe-input"
                      value={details.cameraAngle}
                      onChange={(e) =>
                        setDetails((p) => ({ ...p, cameraAngle: e.target.value }))
                      }
                      placeholder="e.g., Eye-level medium shot"
                    />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label className="pe-field-label">Mood / Atmosphere</label>
                    <input
                      className="pe-input"
                      value={details.mood}
                      onChange={(e) =>
                        setDetails((p) => ({ ...p, mood: e.target.value }))
                      }
                      placeholder="e.g., Quiet devotion, warmth, cinematic stillness"
                    />
                  </div>
                </div>
              )}

              {/* Categorized Reference Uploader */}
              <div className="pe-upload-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '0.88rem', color: '#f3e8ff' }}>
                    Reference Photographs (Optional)
                  </strong>
                  <span style={{ fontSize: '0.75rem', color: 'rgba(248,250,252,0.62)' }}>
                    Private per-user storage
                  </span>
                </div>

                <div className="pe-upload-controls">
                  <select
                    aria-label="Reference category"
                    className="pe-select"
                    value={pendingCategory}
                    onChange={(e) =>
                      setPendingCategory(e.target.value as ReferenceCategory)
                    }
                  >
                    <option value="Person">Person</option>
                    <option value="Location">Location</option>
                    <option value="Clothing">Clothing</option>
                    <option value="Object">Object</option>
                    <option value="Inspiration">Inspiration</option>
                  </select>
                  <input
                    className="pe-input"
                    value={pendingLabel}
                    onChange={(e) => setPendingLabel(e.target.value)}
                    placeholder="Who/what is this? e.g. Radha's face"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Add Photo
                  </Button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  hidden
                  onChange={handleReferenceFileSelected}
                />

                <input
                  ref={replaceInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handleReplaceReferenceSelected}
                />

                <div
                  className={`pe-dropzone ${isDraggingFiles ? 'is-dragging' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFiles(true);
                  }}
                  onDragLeave={() => setIsDraggingFiles(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFiles(false);
                    addReferenceFiles(e.dataTransfer.files);
                  }}
                >
                  Drag &amp; drop JPG, PNG, or WEBP reference photos here, or click to browse
                </div>

                {references.length > 0 && (
                  <div className="pe-ref-list">
                    {references.map((item) => (
                      <div key={item.id} className="pe-ref-chip">
                        <img src={item.previewUrl} alt={item.label} />
                        <button
                          type="button"
                          className="pe-ref-chip__remove"
                          aria-label={`Remove ${item.label}`}
                          onClick={() => handleRemoveReference(item.id)}
                        >
                          ×
                        </button>
                        <div className="pe-ref-chip__meta">
                          <strong>{item.category}</strong>
                          <span>{item.label}</span>
                          <div className="pe-ref-chip__actions">
                            <button
                              type="button"
                              className="pe-ref-chip__mini-btn"
                              onClick={() => {
                                setReplaceTargetId(item.id);
                                replaceInputRef.current?.click();
                              }}
                            >
                              Replace
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Memory Accuracy Mode Summary */}
              {sceneSummary && (
                <div className="pe-accuracy-card">
                  <h4>Memory Accuracy Check — Edit Before Generating</h4>
                  <div className="pe-accuracy-facts">
                    <div className="pe-accuracy-fact">
                      <strong>People:</strong> {sceneSummary.peopleCount}{' '}
                      {sceneSummary.characters?.length
                        ? `(${sceneSummary.characters
                            .map((c) => `${c.name}: ${c.clothing || c.role}`)
                            .join('; ')})`
                        : ''}
                    </div>
                    <div className="pe-accuracy-fact">
                      <strong>Mood &amp; Style:</strong> {sceneSummary.mood} •{' '}
                      {sceneSummary.artisticStyle}
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                    <div>
                      <label className="pe-field-label">Location Summary</label>
                      <input
                        className="pe-input"
                        value={sceneSummary.location}
                        onChange={(e) =>
                          setSceneSummary((prev) =>
                            prev ? { ...prev, location: e.target.value } : prev
                          )
                        }
                      />
                    </div>
                    <div>
                      <label className="pe-field-label">Lighting &amp; Time</label>
                      <input
                        className="pe-input"
                        value={sceneSummary.timeAndLighting}
                        onChange={(e) =>
                          setSceneSummary((prev) =>
                            prev ? { ...prev, timeAndLighting: e.target.value } : prev
                          )
                        }
                      />
                    </div>
                  </div>
                  <div>
                    <label className="pe-field-label">Composition &amp; Framing</label>
                    <input
                      className="pe-input"
                      value={sceneSummary.composition}
                      onChange={(e) =>
                        setSceneSummary((prev) =>
                          prev ? { ...prev, composition: e.target.value } : prev
                        )
                      }
                    />
                  </div>
                  {sceneSummary.clarificationQuestion && (
                    <p style={{ margin: 0, fontSize: '0.8rem', color: '#fde68a' }}>
                      Clarification note: {sceneSummary.clarificationQuestion}
                    </p>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.7rem' }}>
                <Button
                  variant="secondary"
                  onClick={handleInterpretScene}
                  disabled={interpreting || generating}
                >
                  {interpreting ? 'Understanding Scene...' : 'Analyze Scene First'}
                </Button>
                <Button
                  variant="primary"
                  onClick={handleGeneratePainting}
                  disabled={generating || interpreting}
                >
                  {generating ? 'Painting Your Memory...' : 'Bring This Moment to Life ✨'}
                </Button>
              </div>
            </section>

            {/* RIGHT PANEL: Canvas, Artwork Editing Studio, Story Generator */}
            <section className="pe-panel" aria-label="Painting Output and Studio">
              <div className="pe-panel__header">
                <h2 className="pe-panel__title">2. Artwork &amp; Editing Studio</h2>
                <span className="pe-panel__badge">
                  {activeVersion ? activeVersion.label : 'Canvas Ready'}
                </span>
              </div>

              <div className="pe-canvas-frame">
                {(generating || editing) && (
                  <div className="pe-canvas-loader" role="status" aria-live="polite">
                    <div className="pe-canvas-loader__orb" aria-hidden="true" />
                    <strong style={{ color: '#fff', fontSize: '0.98rem' }}>
                      {generating
                        ? 'Painting particles gathering around your memory...'
                        : 'Applying non-destructive refinement...'}
                    </strong>
                    <span style={{ fontSize: '0.8rem', color: 'rgba(248,250,252,0.72)' }}>
                      Preserving specified outfits, lighting, and scene details
                    </span>
                  </div>
                )}
                {activeVersion ? (
                  <img
                    key={activeVersion.id}
                    src={activeVersion.signedUrl}
                    alt={momentTitle || 'Generated memory painting'}
                  />
                ) : (
                  <div className="pe-canvas-empty">
                    Your reconstructed painting will appear here with non-destructive version history, interactive AI edits, and an optional companion story. Want to see how it works first? Click <strong>See Demo</strong> above.
                  </div>
                )}
              </div>

              {/* Version History Strip + Undo / Redo / Restore Original */}
              {versions.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={activeVersionIndex <= 0}
                      onClick={() =>
                        setActiveVersionIndex((i) => Math.max(0, i - 1))
                      }
                    >
                      Undo
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={activeVersionIndex >= versions.length - 1}
                      onClick={() =>
                        setActiveVersionIndex((i) =>
                          Math.min(versions.length - 1, i + 1)
                        )
                      }
                    >
                      Redo
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={activeVersionIndex === 0}
                      onClick={() => setActiveVersionIndex(0)}
                    >
                      Restore Original V1
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        activeVersion &&
                        handleDownloadUrl(
                          activeVersion.signedUrl,
                          `${momentTitle || 'painted-memory'}.png`
                        )
                      }
                    >
                      Download Artwork
                    </Button>
                  </div>

                  <div className="pe-version-strip">
                    {versions.map((ver, idx) => (
                      <button
                        key={ver.id}
                        type="button"
                        className={`pe-version-pill ${
                          idx === activeVersionIndex ? 'is-active' : ''
                        }`}
                        onClick={() => setActiveVersionIndex(idx)}
                      >
                        {ver.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Artwork Editing Studio */}
              {versions.length > 0 && (
                <div className="pe-edit-studio">
                  <div className="pe-edit-tabs">
                    {(
                      [
                        'Composition',
                        'Characters',
                        'Environment',
                        'Artistic Appearance',
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        className={`pe-version-pill ${editTab === tab ? 'is-active' : ''}`}
                        onClick={() => setEditTab(tab)}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>

                  <div className="pe-chip-row">
                    {EDIT_TAB_PRESETS[editTab].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className="pe-chip"
                        onClick={() => setEditInstruction(preset)}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
                    <input
                      className="pe-input"
                      style={{ flex: 1, minWidth: '180px' }}
                      value={editInstruction}
                      onChange={(e) => setEditInstruction(e.target.value)}
                      placeholder={`Describe your ${editTab.toLowerCase()} refinement...`}
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={editing || !editInstruction.trim()}
                      onClick={handleApplyEdit}
                    >
                      {editing ? 'Editing...' : 'Apply Edit'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={editing}
                      onClick={handleRegenerateVariation}
                    >
                      Regenerate Variation
                    </Button>
                  </div>
                </div>
              )}

              {/* Companion Story Engine */}
              <div className="pe-story-box">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <strong style={{ color: '#fbcfe8', fontSize: '0.94rem' }}>
                    Turn This Moment Into a Story ❤️
                  </strong>
                  <span style={{ fontSize: '0.74rem', color: 'rgba(248,250,252,0.62)' }}>
                    Optional • 7 Narrative Styles
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <select
                    aria-label="Story format"
                    className="pe-select"
                    style={{ flex: 1, minWidth: '210px' }}
                    value={storyFormat}
                    onChange={(e) => setStoryFormat(e.target.value as StoryFormat)}
                  >
                    {STORY_FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={generatingStory}
                    onClick={() => void handleGenerateStory()}
                  >
                    {generatingStory
                      ? 'Writing Story...'
                      : storyText
                        ? 'Regenerate Story'
                        : 'Write Story'}
                  </Button>
                </div>

                {storyText && (
                  <>
                    {storyFormat === 'Conversation between characters' && (
                      <div className="pe-dialogue" aria-label="Character conversation view">
                        {storyText
                          .split('\n')
                          .map((line) => line.trim())
                          .filter(Boolean)
                          .slice(0, 12)
                          .map((line, idx) => {
                            const colonIdx = line.indexOf(':');
                            const hasSpeaker =
                              colonIdx > 0 && colonIdx < 28 && !line.startsWith('http');
                            return (
                              <div key={`${idx}-${line.slice(0, 12)}`} className="pe-dialogue__line">
                                {hasSpeaker ? (
                                  <>
                                    <span className="pe-dialogue__speaker">
                                      {line.slice(0, colonIdx)}:
                                    </span>
                                    <span>{line.slice(colonIdx + 1).trim()}</span>
                                  </>
                                ) : (
                                  line
                                )}
                              </div>
                            );
                          })}
                      </div>
                    )}
                    <textarea
                      className="pe-textarea"
                      style={{ fontFamily: 'var(--font-serif)', fontSize: '1.02rem' }}
                      value={storyText}
                      onChange={(e) => setStoryText(e.target.value)}
                    />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          void navigator.clipboard.writeText(storyText);
                          onNotify('Story copied to clipboard.');
                        }}
                      >
                        Copy Story
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleDownloadStoryTxt}
                      >
                        Download TXT
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handlePrintStoryPdf}
                      >
                        Export PDF
                      </Button>
                    </div>
                  </>
                )}
              </div>

                {activeVersion && (
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <Button
                    variant="primary"
                    disabled={savingMemory}
                    onClick={handleSaveMemory}
                  >
                    {savingMemory
                      ? 'Saving...'
                      : activeSavedId
                        ? 'Update Saved Painted Memory'
                        : 'Save to My Painted Memories'}
                  </Button>
                </div>
              )}
            </section>
          </div>

          {/* 3. Dedicated Memory Conversation & Character Dialogue Section */}
          <section
            className="pe-conversation-section"
            aria-label="Memory Conversation and Character Dialogue Section"
          >
            <div className="pe-panel__header">
              <h2 className="pe-panel__title">3. Memory Conversation Section</h2>
              <span className="pe-panel__badge">AI Scene Chat &amp; Character Dialogue</span>
            </div>

            <div className="pe-conversation-grid">
              {/* Left: Interactive AI Memory Clarification Chat */}
              <div className="pe-chat" aria-label="Memory Conversation Assistant">
                <div className="pe-chat__head">
                  <strong>Chat With Painting Engine AI</strong>
                  <span>0 Painting Credits Used</span>
                </div>

                <div className="pe-chat__messages">
                  <div className="pe-chat__bubble is-assistant">
                    <span className="pe-chat__role">Painting Engine AI</span>
                    Tell me any details that shouldn&apos;t be guessed—like shirt or saree colors, lighting mood, weather, or whether the background should stay private. You can also click <strong>Analyze Scene First</strong> so I inspect your prompt &amp; reference photos first.
                  </div>
                  {conversationTurns.map((turn) => (
                    <div
                      key={turn.id}
                      className={`pe-chat__bubble ${
                        turn.role === 'assistant' ? 'is-assistant' : 'is-user'
                      }`}
                    >
                      <span className="pe-chat__role">
                        {turn.role === 'assistant'
                          ? 'Painting Engine AI'
                          : 'Your Memory Note'}
                      </span>
                      {turn.text}
                    </div>
                  ))}
                </div>

                <div className="pe-chip-row">
                  {[
                    'Keep courtyard private & quiet',
                    'Warm sunset lamp lighting',
                    'Do not alter clothing colors',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      className="pe-chip"
                      onClick={() => setConversationDraft(chip)}
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <div className="pe-chat__input-row">
                  <input
                    className="pe-input"
                    value={conversationDraft}
                    onChange={(e) => setConversationDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleConversationReply();
                      }
                    }}
                    placeholder="Reply to AI or clarify missing memory details..."
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={interpreting || !conversationDraft.trim()}
                    onClick={() => void handleConversationReply()}
                  >
                    {interpreting ? '...' : 'Send'}
                  </Button>
                </div>
              </div>

              {/* Right: Character Conversation Block */}
              <div className="pe-character-conv" aria-label="Character Conversation Block">
                <div className="pe-chat__head">
                  <strong style={{ color: '#fbcfe8' }}>
                    Conversation Between Characters
                  </strong>
                  <span>Dialogue Block</span>
                </div>

                {storyText && storyFormat === 'Conversation between characters' ? (
                  <div className="pe-dialogue">
                    {storyText
                      .split('\n')
                      .map((line) => line.trim())
                      .filter(Boolean)
                      .slice(0, 12)
                      .map((line, idx) => {
                        const colonIdx = line.indexOf(':');
                        const hasSpeaker =
                          colonIdx > 0 && colonIdx < 28 && !line.startsWith('http');
                        return (
                          <div key={`conv-${idx}`} className="pe-dialogue__line">
                            {hasSpeaker ? (
                              <>
                                <span className="pe-dialogue__speaker">
                                  {line.slice(0, colonIdx)}:
                                </span>
                                <span>{line.slice(colonIdx + 1).trim()}</span>
                              </>
                            ) : (
                              line
                            )}
                          </div>
                        );
                      })}
                  </div>
                ) : (
                  <div className="pe-dialogue">
                    <div className="pe-dialogue__line">
                      <span className="pe-dialogue__speaker">Sample Preview — Krishna:</span>
                      <span>
                        &ldquo;After all these years, I never imagined meeting you again right here on these steps.&rdquo;
                      </span>
                    </div>
                    <div className="pe-dialogue__line">
                      <span className="pe-dialogue__speaker">Sample Preview — Radha:</span>
                      <span>
                        &ldquo;Some moments never needed a camera—they just waited for us to remember them.&rdquo;
                      </span>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginTop: 'auto' }}>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={generatingStory}
                    onClick={() => {
                      setStoryFormat('Conversation between characters');
                      if (!description.trim()) {
                        onNotify('Enter a moment description in Panel 1 first to generate character dialogue.');
                        scrollToWorkspace();
                        return;
                      }
                      void handleGenerateStory('Conversation between characters');
                    }}
                  >
                    {generatingStory
                      ? 'Generating Dialogue...'
                      : 'Generate Character Conversation'}
                  </Button>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Desktop / Top Mobile Sidebar */}
        <aside className="pe-sidebar" aria-label="Painting Engine Guide and Quota">
          <div className="pe-sidebar__card">
            <h3 className="pe-sidebar__heading">See How It Works</h3>
            <div className="pe-demo-thumb">
              <img
                src="/demo-temple-reunion.jpg"
                alt="Sample Krishna and Radha temple reunion painting preview"
              />
              <span>Sample Demo Preview</span>
            </div>
            <p style={{ margin: '0 0 0.85rem', fontSize: '0.83rem', color: 'rgba(248,250,252,0.75)', lineHeight: 1.5 }}>
              Experience how a simple memory description becomes a beautiful painting.
            </p>
            <ol className="pe-how-list">
              <li>
                <span className="pe-how-num">1</span>
                <span>Describe the uncaptured moment in natural language.</span>
              </li>
              <li>
                <span className="pe-how-num">2</span>
                <span>Tag optional portraits, outfits, or location photos.</span>
              </li>
              <li>
                <span className="pe-how-num">3</span>
                <span>Confirm scene details &amp; paint your memory artwork.</span>
              </li>
              <li>
                <span className="pe-how-num">4</span>
                <span>Refine variations non-destructively &amp; add a story.</span>
              </li>
            </ol>
            <Button
              variant="secondary"
              size="sm"
              fullWidth
              onClick={() => setDemoOpen(true)}
            >
              Launch Krishna &amp; Radha Demo
            </Button>
          </div>

          <div className="pe-sidebar__card">
            <h3 className="pe-sidebar__heading">Your Creative Quota</h3>
            {isAuthenticated ? (
              <>
                <div className="pe-quota-row">
                  <span>Plan Status</span>
                  <strong>
                    {hasActivePass
                      ? quota?.activePlanType === 'monthly'
                        ? 'Monthly Pass (₹100)'
                        : 'Weekly Pass (₹20)'
                      : 'Free Account Trial'}
                  </strong>
                </div>
                {!hasActivePass ? (
                  <>
                    <div className="pe-quota-row">
                      <span>Free Paintings Left</span>
                      <strong>{paintingsRemaining} of 2</strong>
                    </div>
                    <div className="pe-quota-row" style={{ borderBottom: 'none' }}>
                      <span>Free Stories Left</span>
                      <strong>{storiesRemaining} of 1</strong>
                    </div>
                  </>
                ) : (
                  <div className="pe-quota-row" style={{ borderBottom: 'none' }}>
                    <span>Valid Until</span>
                    <strong>
                      {quota?.subscriptionExpiresAt
                        ? new Date(quota.subscriptionExpiresAt).toLocaleDateString()
                        : 'Active'}
                    </strong>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.85rem' }}>
                  <Button
                    variant="primary"
                    size="sm"
                    fullWidth
                    onClick={() => {
                      setBillingTab('plans');
                      setBillingOpen(true);
                    }}
                  >
                    Unlock Your Creative Freedom
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    fullWidth
                    onClick={() => {
                      setBillingTab('dashboard');
                      setBillingOpen(true);
                    }}
                  >
                    Subscription Dashboard
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p style={{ margin: '0 0 0.85rem', fontSize: '0.84rem', color: 'rgba(248,250,252,0.74)', lineHeight: 1.55 }}>
                  Sign in to unlock <strong>2 free memory paintings</strong> &amp; <strong>1 free romantic story</strong> linked privately to your account, or upgrade anytime for ₹20 / 7 days or ₹100 / 30 days.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <Button variant="primary" size="sm" fullWidth onClick={onOpenLogin}>
                    Sign In for Free Credits
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    fullWidth
                    onClick={() => {
                      setBillingTab('plans');
                      setBillingOpen(true);
                    }}
                  >
                    View Weekly &amp; Monthly Plans
                  </Button>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {/* 4. My Painted Memories Gallery */}
      <section className="pe-memories" aria-label="My Painted Memories">
        <div className="pe-panel__header">
          <h2 className="pe-panel__title">My Painted Memories</h2>
          <span className="pe-panel__badge">
            {isAuthenticated
              ? `${savedMemories.length} Saved in Private Vault`
              : 'Sign In to Access Saved Vault'}
          </span>
        </div>

        {!isAuthenticated ? (
          <div className="pe-disclosure">
            Sign in to save generated memory paintings, version histories, and romantic companion stories privately to your account across devices.
          </div>
        ) : loadingMemories ? (
          <div className="pe-disclosure">Loading your Painted Memories...</div>
        ) : savedMemories.length === 0 ? (
          <div className="pe-disclosure">
            No saved painted memories yet. Generate a painting above and click <strong>Save to My Painted Memories</strong> to keep it here forever.
          </div>
        ) : (
          <div className="pe-memories__grid">
            {savedMemories.map((rec) => (
              <article key={rec.id} className="pe-memory-card">
                <img src={rec.generatedSignedUrl} alt={rec.title} />
                <div className="pe-memory-card__body">
                  <h3>{rec.title}</h3>
                  <p>{rec.originalPrompt}</p>
                  <div className="pe-memory-card__actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setInspectMemory(rec)}
                    >
                      Open
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleLoadSavedIntoStudio(rec)}
                    >
                      Edit / Variations
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        handleDownloadUrl(
                          rec.generatedSignedUrl,
                          `${rec.title || 'memory'}.png`
                        )
                      }
                    >
                      Download
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => handleDeleteMemory(rec)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 5. Privacy Disclosure & Dedicated Footer */}
      <div className="pe-disclosure">
        <strong>Privacy &amp; AI Processing Notice:</strong> Reference images and finished paintings are stored in your private per-user folder inside Supabase Storage (<code>file_storage</code>) and accessed via short-lived signed URLs. When you click <em>Analyze Scene First</em>, <em>Bring This Moment to Life</em>, <em>Apply Edit</em>, or <em>Write Story</em>, your prompt and tagged references are processed through our authenticated Supabase Edge Function using Google Gemini (scene analysis, prompt enhancement, and stories) and Cloudflare Workers AI (image generation and reference image-to-image editing). Review our full{' '}
        <button
          type="button"
          className="pe-footer__link"
          onClick={() => onNavigate('privacy')}
        >
          Privacy Policy
        </button>{' '}
        and{' '}
        <button
          type="button"
          className="pe-footer__link"
          onClick={() => onNavigate('terms')}
        >
          Terms of Service
        </button>
        .
      </div>

      <footer className="pe-footer">
        <span>© {new Date().getFullYear()} OUR LITTLE UNIVERSE — Painting Engine</span>
        <nav className="pe-footer__links" aria-label="Painting Engine Footer">
          <button
            type="button"
            className="pe-footer__link"
            onClick={() => onNavigate('about')}
          >
            About Painting Engine
          </button>
          <button
            type="button"
            className="pe-footer__link"
            onClick={() => onNavigate('privacy')}
          >
            Privacy Policy
          </button>
          <button
            type="button"
            className="pe-footer__link"
            onClick={() => onNavigate('terms')}
          >
            Terms of Service
          </button>
          <button
            type="button"
            className="pe-footer__link"
            onClick={() => onNavigate('contact')}
          >
            Contact
          </button>
          <button
            type="button"
            className="pe-footer__link"
            onClick={() => onNavigate('feedback')}
          >
            Feedback
          </button>
        </nav>
      </footer>

      {/* Modals */}
      <KrishnaRadhaDemoModal
        isOpen={demoOpen}
        onClose={() => setDemoOpen(false)}
        onTryOwnMemory={scrollToWorkspace}
      />

      <SubscriptionBillingModal
        isOpen={billingOpen}
        initialTab={billingTab}
        isAuthenticated={isAuthenticated}
        quota={quota}
        onClose={() => setBillingOpen(false)}
        onOpenLogin={onOpenLogin}
        onQuotaUpdated={loadAccountState}
      />

      <Modal
        isOpen={Boolean(inspectMemory)}
        onClose={() => setInspectMemory(null)}
        size="lg"
        title={inspectMemory?.title || 'Painted Memory'}
        subtitle={inspectMemory?.style}
      >
        {inspectMemory && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <img
              src={inspectMemory.generatedSignedUrl}
              alt={inspectMemory.title}
              style={{ width: '100%', borderRadius: '14px', maxHeight: '420px', objectFit: 'contain' }}
            />
            <p style={{ margin: 0, color: 'rgba(248,250,252,0.84)', lineHeight: 1.65 }}>
              {inspectMemory.originalPrompt}
            </p>
            {inspectMemory.story && (
              <div className="pe-story-box">
                <strong style={{ color: '#fbcfe8' }}>
                  Companion Story ({inspectMemory.storyFormat || 'Story'})
                </strong>
                <p style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: '1.05rem', lineHeight: 1.75 }}>
                  {inspectMemory.story}
                </p>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const rec = inspectMemory;
                  setInspectMemory(null);
                  handleLoadSavedIntoStudio(rec);
                }}
              >
                Open in Studio
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setInspectMemory(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
