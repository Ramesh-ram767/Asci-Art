import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AmbientField } from './components/ambient/AmbientField';
import { LoginModal } from './components/auth/LoginModal';
import { Navbar, type MainViewId } from './components/navigation/Navbar';
import {
  isSupabaseConfigured,
  supabase,
  supabaseConfigError,
} from './lib/supabaseClient';
import { AboutSection } from './sections/AboutSection';
import { AlbumSection } from './sections/AlbumSection';
import { ArtPaintingSection } from './sections/ArtPaintingSection';
import { FeedbackSection, type FeedbackTabId } from './sections/FeedbackSection';
import { FooterSection } from './sections/FooterSection';
import { HeroSection } from './sections/HeroSection';
import { LandingOverviewSection } from './sections/LandingOverviewSection';
import { PaintingEngineSection } from './sections/PaintingEngineSection';
import { StudioSection } from './sections/StudioSection';
import { SubscriptionSection } from './sections/SubscriptionSection';
import {
  BugReportPage,
  ContactSupportPage,
  PrivacyPolicyPage,
  SecurityPolicyPage,
  TermsOfServicePage,
} from './sections/SupportPages';
import {
  deleteSupabaseMemory,
  downloadOriginalMemoryBlob,
  fetchUserMemories,
  refreshMemorySignedUrl,
  updateSupabaseMemoryCaption,
  uploadMemoriesToSupabase,
  type UploadMemoryDraft,
  type UploadProgressState,
} from './services/memoriesService';
import {
  clearLegacyLocalStorage,
  deleteAsciiEdition,
  loadSavedAsciiEditions,
  revokeMemoryUrls,
  saveAsciiEdition,
} from './storage/albumStorage';
import {
  DEFAULT_ASCII_SETTINGS,
  DEFAULT_ATMOSPHERE_SETTINGS,
  DEFAULT_PERSONAL_MESSAGE,
  DEFAULT_TRANSITION_SETTINGS,
  type AsciiRenderSettings,
  type CoupleMemory,
  type PersonalMessage,
  type RomanticAtmosphereSettings,
  type TransitionSettings,
} from './types/ascii';
import './App.css';

const DEDICATION_STORAGE_KEY = 'our_little_universe_dedication_v1';

const AUTH_REQUIRED_VIEWS = new Set<MainViewId>([
  'studio',
  'gallery',
  'painting',
]);

function loadPersonalMessage(): PersonalMessage {
  try {
    const raw = localStorage.getItem(DEDICATION_STORAGE_KEY);
    if (!raw) return DEFAULT_PERSONAL_MESSAGE;
    const parsed = JSON.parse(raw) as Partial<PersonalMessage>;
    return {
      title: parsed.title || DEFAULT_PERSONAL_MESSAGE.title,
      message: parsed.message ?? DEFAULT_PERSONAL_MESSAGE.message,
      names: parsed.names ?? '',
    };
  } catch {
    return DEFAULT_PERSONAL_MESSAGE;
  }
}

function getDisplayCoupleName(session: Session | null): string {
  if (!session?.user) return 'Private Space';
  const metaName = session.user.user_metadata?.couple_name;
  if (typeof metaName === 'string' && metaName.trim()) {
    return metaName.trim();
  }
  return session.user.email ?? 'Private Space';
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [isAuthChecking, setIsAuthChecking] = useState<boolean>(isSupabaseConfigured);
  const [authCallbackError, setAuthCallbackError] = useState<string | null>(
    supabaseConfigError
  );
  const [loginOpen, setLoginOpen] = useState(false);
  const [activeView, setActiveView] = useState<MainViewId>('home');
  const [feedbackFocus, setFeedbackFocus] = useState<FeedbackTabId>('all');

  const [memories, setMemories] = useState<CoupleMemory[]>([]);
  const [asciiEditions, setAsciiEditions] = useState<CoupleMemory[]>([]);
  const asciiEditionsRef = useRef<CoupleMemory[]>([]);
  const signedUrlRefreshTimesRef = useRef<Map<string, number>>(new Map());

  const [isLoadingMemories, setIsLoadingMemories] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  const [personalMessage, setPersonalMessage] = useState<PersonalMessage>(() =>
    loadPersonalMessage()
  );
  const [atmosphere, setAtmosphere] = useState<RomanticAtmosphereSettings>(
    DEFAULT_ATMOSPHERE_SETTINGS
  );

  const [activeSourceSrc, setActiveSourceSrc] = useState<string | null>(null);
  const [activeSourceBlob, setActiveSourceBlob] = useState<Blob | null>(null);
  const [activeSourceStoragePath, setActiveSourceStoragePath] = useState<
    string | null
  >(null);
  const [activeTitle, setActiveTitle] = useState<string>('Our Memory');
  const [isFetchingSource, setIsFetchingSource] = useState(false);
  const [sourceFetchError, setSourceFetchError] = useState<string | null>(null);
  const [studioSettings, setStudioSettings] = useState<AsciiRenderSettings>(
    DEFAULT_ASCII_SETTINGS
  );
  const [transitionSettings, setTransitionSettings] =
    useState<TransitionSettings>(DEFAULT_TRANSITION_SETTINGS);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const commitAsciiEditions = useCallback((next: CoupleMemory[]) => {
    const previous = asciiEditionsRef.current;
    asciiEditionsRef.current = next;
    setAsciiEditions(next);
    if (previous.length > 0) {
      window.setTimeout(() => revokeMemoryUrls(previous), 250);
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3000);
  }, []);

  // Initialize Supabase Auth & magic-link callback listener
  useEffect(() => {
    clearLegacyLocalStorage();

    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const urlError =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');

    if (urlError) {
      setAuthCallbackError(urlError.replace(/\+/g, ' '));
      setLoginOpen(true);
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    if (!supabase) {
      setIsAuthChecking(false);
      return;
    }

    let active = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setAuthCallbackError(error.message);
        }
        const initialSession = data.session ?? null;
        setSession(initialSession);
        if (initialSession) {
          setActiveView((prev) => (prev === 'home' ? 'studio' : prev));
        }
      })
      .finally(() => {
        if (active) setIsAuthChecking(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);

      if (event === 'SIGNED_IN' && nextSession) {
        setLoginOpen(false);
        setAuthCallbackError(null);
        setActiveView((prev) => (prev === 'home' ? 'studio' : prev));
        if (
          window.location.hash.includes('access_token') ||
          window.location.search.includes('code=')
        ) {
          window.history.replaceState({}, document.title, window.location.pathname);
        }
      }

      if (event === 'SIGNED_OUT') {
        setMemories([]);
        commitAsciiEditions([]);
        setActiveSourceSrc(null);
        setActiveSourceBlob(null);
        setActiveSourceStoragePath(null);
        setStorageError(null);
        setActiveView((prev) => (AUTH_REQUIRED_VIEWS.has(prev) ? 'home' : prev));
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      revokeMemoryUrls(asciiEditionsRef.current);
      asciiEditionsRef.current = [];
    };
  }, [commitAsciiEditions]);

  const loadAlbumForSession = useCallback(
    async (userId: string) => {
      setIsLoadingMemories(true);
      setIsSyncing(true);
      setStorageError(null);
      try {
        const [cloudMemories, localEditions] = await Promise.all([
          fetchUserMemories(),
          loadSavedAsciiEditions(userId),
        ]);
        setMemories(cloudMemories);
        commitAsciiEditions(localEditions);
      } catch (err) {
        setStorageError(
          err instanceof Error
            ? err.message
            : 'Unable to load your private album from Supabase.'
        );
      } finally {
        setIsLoadingMemories(false);
        setIsSyncing(false);
      }
    },
    [commitAsciiEditions]
  );

  useEffect(() => {
    const userId = session?.user?.id;
    if (!userId) {
      setMemories([]);
      commitAsciiEditions([]);
      return;
    }
    void loadAlbumForSession(userId);
  }, [session?.user?.id, loadAlbumForSession, commitAsciiEditions]);

  const scrollLanding = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setMemories([]);
    commitAsciiEditions([]);
    setActiveSourceSrc(null);
    setActiveSourceBlob(null);
    setActiveSourceStoragePath(null);
    setActiveView('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    showToast('Signed out of your private atelier.');
  };

  const handleSelectView = useCallback(
    (view: MainViewId, nextFeedbackFocus: FeedbackTabId = 'all') => {
      if (AUTH_REQUIRED_VIEWS.has(view) && !session) {
        setLoginOpen(true);
        return;
      }
      if (view === 'feedback') {
        setFeedbackFocus(nextFeedbackFocus);
      }
      setActiveView(view);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [session]
  );

  const handleRefreshMemories = async () => {
    if (!session?.user?.id) return;
    setIsSyncing(true);
    setStorageError(null);
    try {
      const refreshed = await fetchUserMemories();
      setMemories(refreshed);
      showToast('Album synced with Supabase.');
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Unable to refresh album.'
      );
    } finally {
      setIsSyncing(false);
    }
  };

  const handleUploadDrafts = async (
    drafts: UploadMemoryDraft[],
    onProgress: (state: UploadProgressState) => void
  ) => {
    if (!session?.user?.id) {
      const err = new Error('Please sign in before uploading photographs.');
      console.error('[AlbumUpload] Blocked unauthenticated upload attempt.');
      throw err;
    }
    setIsSyncing(true);
    setStorageError(null);
    try {
      const uploaded = await uploadMemoriesToSupabase(drafts, onProgress);
      const refreshed = await fetchUserMemories();

      const refreshedIds = new Set(refreshed.map((m) => m.id));
      const missing = uploaded.filter((u) => !refreshedIds.has(u.id));
      if (missing.length > 0) {
        console.error(
          '[AlbumUpload] Inserted records were not returned when refreshing public.memories:',
          missing.map((m) => m.id)
        );
        throw new Error(
          'Upload completed, but the new record could not be read back from public.memories. Check your SELECT RLS policy.'
        );
      }

      setMemories(refreshed);
      showToast(
        uploaded.length === 1
          ? `Uploaded "${uploaded[0].title}" to your private album.`
          : `Uploaded ${uploaded.length} photographs to your private album.`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to upload photographs to Supabase.';
      console.error('[AlbumUpload] Upload flow failed:', err);
      setStorageError(msg);
      showToast(msg);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  };

  const handleUpdateMemory = async (
    id: string,
    patch: { title: string; caption: string; date?: string }
  ) => {
    if (!session?.user?.id) {
      throw new Error('Authentication required to update memories.');
    }
    await updateSupabaseMemoryCaption(id, patch);
    setMemories((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              title: patch.title,
              caption: patch.caption,
              note: patch.caption,
              date: patch.date || undefined,
              updatedAt: Date.now(),
            }
          : m
      )
    );
    showToast('Memory details updated.');
  };

  const handleDeleteMemory = async (memory: CoupleMemory) => {
    if (!session?.user?.id) {
      throw new Error('Authentication required to delete memories.');
    }
    await deleteSupabaseMemory(memory);
    setMemories((prev) => prev.filter((m) => m.id !== memory.id));
    showToast('Photograph permanently deleted from album and storage.');
  };

  const handleSaveAsciiEdition = async (edition: CoupleMemory) => {
    const userId = session?.user?.id;
    if (!userId) {
      throw new Error('Please sign in to save memories.');
    }

    let linkedStoragePath = activeSourceStoragePath ?? edition.storagePath;

    if (!linkedStoragePath && activeSourceBlob) {
      const uploadFile =
        activeSourceBlob instanceof File
          ? activeSourceBlob
          : new File([activeSourceBlob], `${edition.title || 'memory'}.jpg`, {
              type: activeSourceBlob.type || 'image/jpeg',
            });

      setIsSyncing(true);
      try {
        const uploaded = await uploadMemoriesToSupabase([
          {
            file: uploadFile,
            title: edition.title,
            caption: edition.caption || '',
            date: edition.date,
          },
        ]);
        const refreshed = await fetchUserMemories();
        setMemories(refreshed);
        linkedStoragePath = uploaded[0]?.storagePath;
        setActiveSourceStoragePath(linkedStoragePath ?? null);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to save photograph to Supabase.';
        console.error('[StudioSave] Failed to persist photo to Supabase:', err);
        setStorageError(msg);
        throw err;
      } finally {
        setIsSyncing(false);
      }
    }

    const updated = await saveAsciiEdition(userId, {
      ...edition,
      storagePath: linkedStoragePath,
    });
    commitAsciiEditions(updated);
    showToast(`Saved "${edition.title}" to your Memories & ASCII Artworks.`);
    setActiveView('gallery');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteAsciiEdition = async (id: string) => {
    const userId = session?.user?.id;
    if (!userId) return;
    const updated = await deleteAsciiEdition(userId, id);
    commitAsciiEditions(updated);
    showToast('ASCII artwork edition removed.');
  };

  const handleRefreshSignedUrl = useCallback(async (memory: CoupleMemory) => {
    if (!memory.storagePath) return;
    const now = Date.now();
    const lastAttempt = signedUrlRefreshTimesRef.current.get(memory.id) ?? 0;
    if (now - lastAttempt < 15_000) return;
    signedUrlRefreshTimesRef.current.set(memory.id, now);

    try {
      const { signedUrl, expiresAt } = await refreshMemorySignedUrl(
        memory.storagePath
      );
      setMemories((prev) =>
        prev.map((m) =>
          m.id === memory.id
            ? {
                ...m,
                imageSrc: signedUrl,
                previewSrc: signedUrl,
                signedUrlExpiresAt: expiresAt,
              }
            : m
        )
      );
    } catch {
      // Leave current state untouched if refresh fails
    }
  }, []);

  const handleLoadInStudio = async (memory: CoupleMemory) => {
    if (!session) {
      setLoginOpen(true);
      return;
    }

    setActiveTitle(memory.title);
    setStudioSettings({ ...DEFAULT_ASCII_SETTINGS, ...memory.settings });
    setActiveSourceStoragePath(memory.storagePath ?? null);
    setSourceFetchError(null);
    setActiveView('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (memory.originalBlob) {
      setActiveSourceBlob(memory.originalBlob);
      setActiveSourceSrc(null);
      showToast(`Loaded "${memory.title}" in ASCII Studio.`);
      return;
    }

    if (memory.storagePath) {
      setIsFetchingSource(true);
      setActiveSourceBlob(null);
      setActiveSourceSrc(null);
      try {
        const blob = await downloadOriginalMemoryBlob(memory.storagePath);
        setActiveSourceBlob(blob);
        showToast(`Loaded "${memory.title}" from your private vault.`);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to load original photograph from Supabase Storage.';
        setSourceFetchError(msg);
        showToast(msg);
      } finally {
        setIsFetchingSource(false);
      }
      return;
    }

    setActiveSourceBlob(null);
    setActiveSourceSrc(memory.imageSrc);
  };

  const handleUpdatePersonalMessage = (next: PersonalMessage) => {
    setPersonalMessage(next);
    try {
      localStorage.setItem(DEDICATION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota error on tiny dedication text
    }
    showToast('Dedication note saved.');
  };

  const coupleName = getDisplayCoupleName(session);

  const renderMainContent = () => {
    if (isAuthChecking) {
      return (
        <main className="main-atelier">
          <div className="container" style={{ paddingBlock: '6rem', textAlign: 'center' }}>
            <span className="eyebrow">RESTORING PRIVATE SESSION…</span>
          </div>
        </main>
      );
    }

    const effectiveView: MainViewId =
      AUTH_REQUIRED_VIEWS.has(activeView) && !session ? 'home' : activeView;

    if (effectiveView === 'home') {
      return (
        <main>
          <HeroSection
            onLoginClick={() =>
              session ? handleSelectView('studio') : setLoginOpen(true)
            }
            onExploreInside={() => scrollLanding('inside')}
          />
          <LandingOverviewSection
            onOpenLogin={() =>
              session ? handleSelectView('studio') : setLoginOpen(true)
            }
          />
        </main>
      );
    }

    return (
      <main className="main-atelier">
        <div key={effectiveView} className="atelier-view-transition">
          {effectiveView === 'studio' && session && (
            <StudioSection
              activeSourceSrc={activeSourceSrc}
              activeSourceBlob={activeSourceBlob}
              activeTitle={activeTitle}
              isFetchingSource={isFetchingSource}
              sourceFetchError={sourceFetchError}
              personalWhisper={personalMessage.title}
              settings={studioSettings}
              transitionSettings={transitionSettings}
              onSourceChange={(src, title, blob) => {
                setSourceFetchError(null);
                setActiveSourceStoragePath(null);
                setActiveSourceBlob(blob ?? null);
                setActiveSourceSrc(blob ? null : src);
                if (title) setActiveTitle(title);
              }}
              onSettingsChange={setStudioSettings}
              onTransitionSettingsChange={setTransitionSettings}
              onSaveMemory={handleSaveAsciiEdition}
              onNotify={showToast}
            />
          )}

          {effectiveView === 'gallery' && session && (
            <AlbumSection
              coupleName={coupleName}
              memories={memories}
              asciiEditions={asciiEditions}
              personalMessage={personalMessage}
              onUpdatePersonalMessage={handleUpdatePersonalMessage}
              isLoadingMemories={isLoadingMemories}
              isSyncing={isSyncing}
              storageError={storageError}
              onDismissStorageError={() => setStorageError(null)}
              onRefreshMemories={handleRefreshMemories}
              onUploadDrafts={handleUploadDrafts}
              onUpdateMemory={handleUpdateMemory}
              onDeleteMemory={handleDeleteMemory}
              onDeleteAsciiEdition={handleDeleteAsciiEdition}
              onRefreshSignedUrl={(m) => void handleRefreshSignedUrl(m)}
              onLoadInStudio={(m) => void handleLoadInStudio(m)}
              onOpenStudio={() => handleSelectView('studio')}
              onNotify={showToast}
            />
          )}

          {effectiveView === 'painting' && session && (
            <ArtPaintingSection memories={memories} onNotify={showToast} />
          )}

          {effectiveView === 'painting-engine' && (
            <PaintingEngineSection
              isAuthenticated={Boolean(session)}
              onOpenLogin={() => setLoginOpen(true)}
              onNavigate={(v) => handleSelectView(v)}
              onNotify={showToast}
            />
          )}

          {effectiveView === 'subscriptions' && (
            <SubscriptionSection
              isAuthenticated={Boolean(session)}
              onOpenLogin={() => setLoginOpen(true)}
              onNavigateToStudio={() => handleSelectView('painting-engine')}
              onNotify={showToast}
            />
          )}

          {effectiveView === 'feedback' && (
            <FeedbackSection
              initialFocus={feedbackFocus}
              onNotify={showToast}
            />
          )}

          {effectiveView === 'privacy' && (
            <PrivacyPolicyPage
              isOwner={Boolean(session)}
              onNavigate={(v) => handleSelectView(v)}
              onNotify={showToast}
            />
          )}

          {effectiveView === 'security' && (
            <SecurityPolicyPage onNavigate={(v) => handleSelectView(v)} />
          )}

          {effectiveView === 'terms' && (
            <TermsOfServicePage onNavigate={(v) => handleSelectView(v)} />
          )}

          {effectiveView === 'contact' && (
            <ContactSupportPage onNotify={showToast} />
          )}

          {effectiveView === 'bug-report' && (
            <BugReportPage onNotify={showToast} />
          )}

          {effectiveView === 'about' && <AboutSection />}
        </div>
      </main>
    );
  };

  return (
    <div id="top" className="app-shell">
      <AmbientField atmosphere={atmosphere} />

      <Navbar
        isAuthenticated={Boolean(session)}
        coupleName={session ? coupleName : undefined}
        activeView={activeView}
        memoryCount={memories.length}
        atmosphere={atmosphere}
        onAtmosphereChange={setAtmosphere}
        onSelectView={(v) => handleSelectView(v)}
        onOpenLogin={() => setLoginOpen(true)}
        onLogout={() => void handleLogout()}
      />

      {renderMainContent()}

      <FooterSection onNavigate={handleSelectView} />

      <LoginModal
        isOpen={loginOpen}
        initialError={authCallbackError}
        onClose={() => setLoginOpen(false)}
        onAuthenticated={() => showToast('Signed in to your private atelier.')}
      />

      {toastMessage && (
        <div className="app-toast" role="status" aria-live="polite">
          <span className="app-toast__dot" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

export default App;
