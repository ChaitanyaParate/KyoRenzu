import { Suspense, lazy, useState, useEffect, useRef, useCallback } from 'react';
import {
  Sparkles, Search, Home, Library, Bell, Menu, X,
  MonitorPlay, Download, Shuffle, Users, User, Compass,
  AlertCircle, RefreshCw, Palette, ShieldCheck, ShieldAlert,
  Monitor, Trash2, Unlock
} from 'lucide-react';
import './index.css';
import {
  THEMES,
  API_BASE,
  resolveMediaUrl,
  CURATED_AESTHETICS,
  cleanErrorMessage,
  getPlayerBridge,
  getVaultBridge,
} from './types';
import type {
  AnimeRecommendation,
  CategoryRow,
  PlayerModalState,
  VaultStatus,
  VaultData,
  VaultItem,
} from './types';
import CommandPalette from './components/CommandPalette';
import HomeView from './components/HomeView';
import { useTheme } from './hooks/useTheme';
import { useDesktopEntry } from './hooks/useDesktopEntry';
import { useLibrary } from './hooks/useLibrary';
import { useDiscover } from './hooks/useDiscover';
import { useSearch } from './hooks/useSearch';

const StatsModal = lazy(() => import('./components/StatsModal'));
const ThemeModal = lazy(() => import('./components/ThemeModal'));
const AnimeDetailModal = lazy(() => import('./components/AnimeDetailModal'));
const DiscoverView = lazy(() => import('./components/DiscoverView'));
const SearchView = lazy(() => import('./components/SearchView'));
const LibraryView = lazy(() => import('./components/LibraryView'));
const VideoPlayerModal = lazy(() => import('./components/VideoPlayerModal'));
const VaultModal = lazy(() => import('./components/VaultModal'));

export { THEMES, API_BASE, resolveMediaUrl, CURATED_AESTHETICS };

interface OtaStatus {
  status: 'idle' | 'running' | 'completed' | 'error';
  message: string;
  last_sync: string | null;
  synced_count: number;
  embedded_count: number;
  error: string | null;
}

function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [userName, setUserName] = useState<string>(localStorage.getItem('kyorenzu_username') || '');
  const [episodePage, setEpisodePage] = useState(0);
  const [showCommandPalette, setShowCommandPalette] = useState(false);

  // Toast & Error State
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string, durationMs: number = 3000) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage(msg);
    if (durationMs > 0) {
      toastTimerRef.current = setTimeout(() => {
        setToastMessage(null);
        toastTimerRef.current = null;
      }, durationMs);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Theme & Desktop Integration
  const { theme, setTheme, showThemeModal, setShowThemeModal } = useTheme();
  const { desktopEntry, desktopEntryBusy, toggleDesktopEntry } = useDesktopEntry(showToast);

  // Notifications & OTA Sync State
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const unreadCount = notifications.filter(n => !n.is_read).length;
  const [otaStatus, setOtaStatus] = useState<OtaStatus>({
    status: 'idle',
    message: 'OTA catalog up to date',
    last_sync: null,
    synced_count: 0,
    embedded_count: 0,
    error: null,
  });
  const [isSyncingOta, setIsSyncingOta] = useState(false);

  // Secret Encrypted Vault State (stealth: zero UI footprint while locked)
  const [vaultStatus, setVaultStatus] = useState<VaultStatus>({
    configured: false,
    unlocked: false,
    lockNsfw: false,
    itemCount: null,
    settings: null,
  });
  const [vaultData, setVaultData] = useState<VaultData | null>(null);
  const [showVaultModal, setShowVaultModal] = useState(false);
  const [secretDotPulseKey, setSecretDotPulseKey] = useState(0);
  const secretDotClicksRef = useRef<{ count: number; lastTime: number }>({ count: 0, lastTime: 0 });
  const vaultIdleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const bridge = getVaultBridge();
    if (!bridge) return;
    bridge.getStatus()
      .then((s) => {
        setVaultStatus(s);
        if (s.unlocked) {
          bridge.getData().then((d) => {
            if (d.ok && d.data) setVaultData(d.data);
          }).catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  const handleSecretDotClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    const bridge = getVaultBridge();
    if (!bridge) return;
    const now = Date.now();
    const prev = secretDotClicksRef.current;
    if (now - prev.lastTime > 2500) {
      secretDotClicksRef.current = { count: 1, lastTime: now };
      return;
    }
    const nextCount = prev.count + 1;
    if (nextCount >= 5) {
      secretDotClicksRef.current = { count: 0, lastTime: 0 };
      bridge.getStatus()
        .then((s) => {
          setVaultStatus(s);
          if (s.unlocked) {
            bridge.getData().then((d) => {
              if (d.ok && d.data) setVaultData(d.data);
            }).catch(() => {});
          }
          setShowVaultModal(true);
        })
        .catch(() => setShowVaultModal(true));
    } else {
      secretDotClicksRef.current = { count: nextCount, lastTime: now };
    }
  };

  // System & Home Feed State
  const [systemStatus, setSystemStatus] = useState<{ state: string; progress: number; message: string } | null>(null);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [heroAnimes, setHeroAnimes] = useState<AnimeRecommendation[]>([]);
  const [currentHeroIndex, setCurrentHeroIndex] = useState(0);
  const [topAnimeTab, setTopAnimeTab] = useState('Day');
  const [categories, setCategories] = useState<CategoryRow[]>([]);

  // Details Modal State
  const [selectedAnime, setSelectedAnime] = useState<any | null>(null);
  const [dynamicEpisodes, setDynamicEpisodes] = useState<number | null>(null);
  const [modalRecommendations, setModalRecommendations] = useState<any[]>([]);

  // Video Player State
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [inAppPlayer, setInAppPlayer] = useState<PlayerModalState | null>(null);
  const playerRequestIdRef = useRef(0);
  const [isDub, setIsDub] = useState(false);
  const [quality, setQuality] = useState('best');
  const [provider] = useState('anidb');

  // Safe Mode / NSFW State
  const [safeMode, setSafeMode] = useState<boolean>(() => {
    try {
      const s = localStorage.getItem('kyorenzu_safe_mode');
      return s !== null ? s === 'true' : true;
    } catch {
      return true;
    }
  });

  // Domain Hooks
  const library = useLibrary({
    systemState: systemStatus?.state,
    activeTab,
    showCommandPalette,
    selectedAnime,
    setSelectedAnime,
    dynamicEpisodes,
    showToast,
    setErrorMessage,
  });

  const discover = useDiscover({ safeMode, showToast });
  const search = useSearch({ activeTab, setActiveTab, safeMode, showToast });

  const toggleSafeMode = async () => {
    const nextMode = !safeMode;
    // Block disabling Safe Mode if Secret Vault NSFW lock is enabled and locked
    if (!nextMode && getVaultBridge() && vaultStatus.configured && vaultStatus.lockNsfw && !vaultStatus.unlocked) {
      showToast('Unlock Vault to disable Safe Mode', 3000);
      setShowVaultModal(true);
      return;
    }
    setSafeMode(nextMode);
    try {
      localStorage.setItem('kyorenzu_safe_mode', String(nextMode));
    } catch (e) {
      console.error('Failed to persist safe mode preference:', e);
    }
    showToast(
      nextMode
        ? 'Safe Mode: ON (18+ Adult content hidden; Ecchi allowed)'
        : 'Safe Mode: OFF (18+ Adult content visible)',
      3200
    );

    setLibraryLoading(true);
    setCurrentHeroIndex(0);
    try {
      const response = await fetch(`${API_BASE}/api/library?nsfw=${!nextMode}`);
      if (response.ok) {
        const data = await response.json();
        if (data.status === 'success') {
          setHeroAnimes(data.heroAnimes || []);
          setCategories(data.categories || []);
        }
      }
    } catch (err) {
      console.error('Failed to refresh library on Safe Mode toggle:', err);
    } finally {
      setLibraryLoading(false);
    }
  };

  const panicLockVault = async (silentToast?: string) => {
    const bridge = getVaultBridge();
    if (bridge) {
      try {
        const res = await bridge.lock();
        setVaultStatus(res.status);
      } catch {
        setVaultStatus((prev) => ({ ...prev, unlocked: false, itemCount: null, settings: null }));
      }
    }
    setVaultData(null);
    setShowVaultModal(false);

    setInAppPlayer((prev) => {
      if (prev && prev.isVaultSession) {
        playerRequestIdRef.current++;
        return null;
      }
      return prev;
    });

    if (!safeMode) {
      setSafeMode(true);
      try {
        localStorage.setItem('kyorenzu_safe_mode', 'true');
      } catch {
        // ignore
      }
      setLibraryLoading(true);
      setCurrentHeroIndex(0);
      fetch(`${API_BASE}/api/library?nsfw=false`)
        .then((r) => r.json())
        .then((d) => {
          if (d && d.status === 'success') {
            setHeroAnimes(d.heroAnimes || []);
            setCategories(d.categories || []);
          }
        })
        .catch(() => {})
        .finally(() => setLibraryLoading(false));
    }

    setActiveTab('home');
    if (silentToast) {
      showToast(silentToast, 2600);
    }
  };

  // Auto-lock idle timer while Vault is unlocked (paused during Vault playback)
  useEffect(() => {
    const timeoutMin = vaultData?.settings?.autoLockMinutes ?? 0;
    if (!vaultStatus.unlocked || timeoutMin <= 0) {
      if (vaultIdleTimerRef.current) {
        clearTimeout(vaultIdleTimerRef.current);
        vaultIdleTimerRef.current = null;
      }
      return;
    }

    const resetTimer = () => {
      if (vaultIdleTimerRef.current) clearTimeout(vaultIdleTimerRef.current);
      vaultIdleTimerRef.current = setTimeout(() => {
        if (!inAppPlayer?.isVaultSession) {
          panicLockVault('Vault locked due to inactivity');
        }
      }, timeoutMin * 60 * 1000);
    };

    resetTimer();
    const events = ['mousemove', 'keydown', 'mousedown'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      if (vaultIdleTimerRef.current) clearTimeout(vaultIdleTimerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [vaultStatus.unlocked, vaultData?.settings?.autoLockMinutes, inAppPlayer?.isVaultSession]);

  const hasOpenModal = Boolean(
    showVaultModal ||
    inAppPlayer ||
    showCommandPalette ||
    errorMessage ||
    videoUrl ||
    discover.showSavePresetModal ||
    showThemeModal ||
    library.showStatsModal ||
    library.showImportModal ||
    library.showUniqueModal ||
    selectedAnime
  );

  // Global Power-User Keyboard Shortcuts: Ctrl+K, '/', Esc, Ctrl+Shift+V (Vault), Ctrl+Shift+X (Panic Lock)
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'v') {
        if (getVaultBridge()) {
          e.preventDefault();
          setShowVaultModal((prev) => !prev);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'x') {
        if (getVaultBridge() && (vaultStatus.unlocked || showVaultModal || inAppPlayer?.isVaultSession)) {
          e.preventDefault();
          panicLockVault();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette(prev => !prev);
        return;
      }

      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const active = document.activeElement as HTMLElement | null;
        const isTyping = active && (
          active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable
        );
        if (!isTyping && !hasOpenModal) {
          e.preventDefault();
          setShowCommandPalette(true);
          return;
        }
      }

      if (e.key === 'Escape') {
        if (inAppPlayer) {
          playerRequestIdRef.current++;
          setInAppPlayer(null);
          return;
        }
        if (showVaultModal) { setShowVaultModal(false); return; }
        if (showCommandPalette) { setShowCommandPalette(false); return; }
        if (errorMessage) { setErrorMessage(null); return; }
        if (videoUrl) { setVideoUrl(null); return; }
        if (discover.showSavePresetModal) { discover.setShowSavePresetModal(false); return; }
        if (showThemeModal) { setShowThemeModal(false); return; }
        if (library.showStatsModal) { library.setShowStatsModal(false); return; }
        if (library.showImportModal) { library.setShowImportModal(false); library.setImportFile(null); return; }
        if (library.showUniqueModal) { library.setShowUniqueModal(false); return; }
        if (showNotifications) { setShowNotifications(false); return; }
        if (selectedAnime) { setSelectedAnime(null); return; }
      }
    };

    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [
    hasOpenModal,
    showVaultModal,
    vaultStatus.unlocked,
    inAppPlayer,
    showCommandPalette,
    errorMessage,
    videoUrl,
    discover.showSavePresetModal,
    showThemeModal,
    library.showStatsModal,
    library.showImportModal,
    library.showUniqueModal,
    showNotifications,
    selectedAnime,
  ]);

  useEffect(() => {
    setEpisodePage(0);
  }, [selectedAnime]);

  useEffect(() => {
    let mounted = true;
    let retryTimeout: ReturnType<typeof setTimeout>;

    const fetchStatusAndLibrary = async () => {
      try {
        const sysRes = await fetch(`${API_BASE}/api/system/status`);
        if (!sysRes.ok) throw new Error('Server not ready');

        const sysData = await sysRes.json();
        if (mounted) setSystemStatus(sysData);

        if (sysData.state !== 'ready') {
          if (mounted) retryTimeout = setTimeout(fetchStatusAndLibrary, 1000);
          return;
        }

        const response = await fetch(`${API_BASE}/api/library?nsfw=${!safeMode}`);
        if (!response.ok) throw new Error('Library fetch failed');

        const data = await response.json();
        if (data.status === 'success' && mounted) {
          setHeroAnimes(data.heroAnimes || []);
          setCategories(data.categories || []);
          setLibraryLoading(false);
        }
      } catch (err) {
        console.warn('Backend not ready, retrying in 2s...', err);
        if (mounted) {
          retryTimeout = setTimeout(fetchStatusAndLibrary, 2000);
        }
      }
    };

    fetchStatusAndLibrary();

    return () => {
      mounted = false;
      clearTimeout(retryTimeout);
    };
  }, [safeMode]);

  useEffect(() => {
    if (heroAnimes.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentHeroIndex((prev) => (prev + 1) % heroAnimes.length);
    }, 8000);
    return () => clearInterval(interval);
  }, [heroAnimes]);

  useEffect(() => {
    if (selectedAnime?.mal_id) {
      setDynamicEpisodes(selectedAnime.episodes || null);
      if (!selectedAnime.episodes) {
        fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: 'query($id: Int) { Media(idMal: $id) { episodes nextAiringEpisode { episode } } }',
            variables: { id: selectedAnime.mal_id }
          })
        }).then(res => res.json()).then(data => {
          const media = data?.data?.Media;
          if (media && (media.episodes || media.nextAiringEpisode)) {
            const eps = media.nextAiringEpisode ? media.nextAiringEpisode.episode - 1 : media.episodes;
            setDynamicEpisodes(eps);
          } else {
            fetch(`https://api.jikan.moe/v4/anime/${selectedAnime.mal_id}`)
              .then(res => res.json())
              .then(jikanData => {
                if (jikanData?.data?.episodes) {
                  setDynamicEpisodes(jikanData.data.episodes);
                } else {
                  fetch(`${API_BASE}/api/episodes_web_search?title=${encodeURIComponent(selectedAnime.title)}`)
                    .then(res => res.json())
                    .then(searchData => {
                      if (searchData.status === 'success' && searchData.episodes) {
                        setDynamicEpisodes(searchData.episodes);
                      } else {
                        setDynamicEpisodes(12);
                      }
                    }).catch(() => setDynamicEpisodes(12));
                }
              }).catch(() => {
                fetch(`${API_BASE}/api/episodes_web_search?title=${encodeURIComponent(selectedAnime.title)}`)
                  .then(res => res.json())
                  .then(searchData => {
                    if (searchData.status === 'success' && searchData.episodes) {
                      setDynamicEpisodes(searchData.episodes);
                    } else {
                      setDynamicEpisodes(12);
                    }
                  }).catch(() => setDynamicEpisodes(12));
              });
          }
        }).catch(() => {
          setDynamicEpisodes(12);
        });
      }

      setModalRecommendations([]);
      fetch(`${API_BASE}/api/recommendations/${selectedAnime.mal_id}?nsfw=${!safeMode}`)
        .then(res => res.json())
        .then(data => {
          if (data.status === 'success') {
            setModalRecommendations(data.recommendations);
          }
        })
        .catch(err => console.error('Failed to fetch modal recommendations:', err));
    }
  }, [selectedAnime, safeMode]);

  const playVideo = (title: string, themeUrl: string | null = null) => {
    if (themeUrl) {
      setVideoUrl(themeUrl);
    } else {
      window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(title + ' trailer'), '_blank');
    }
  };

  const handleRandomAnime = async () => {
    showToast('Finding a random anime...', 0);
    try {
      const response = await fetch(`${API_BASE}/api/random?nsfw=${!safeMode}`);
      const data = await response.json();
      if (response.ok) {
        setSelectedAnime(data);
        setToastMessage(null);
      } else {
        showToast('Failed to fetch random anime', 3000);
      }
    } catch (err) {
      console.error(err);
      showToast('Failed to fetch random anime', 3000);
    }
  };

  const handleScrobbleEpisode = async (mal_id: number, episode: number) => {
    // Private Vault scrobbling: write ONLY to encrypted vault.enc
    if (inAppPlayer?.isVaultSession) {
      const vBridge = getVaultBridge();
      if (!vBridge || !vaultStatus.unlocked) return;
      const existingVault = vaultData?.items.find((i) => i.mal_id === mal_id);
      const totalEps = existingVault?.total_episodes || inAppPlayer.totalEpisodes || 0;
      const rawNext = Math.max(existingVault?.episodes_watched || 0, episode);
      const nextWatched = totalEps > 0 ? Math.min(rawNext, totalEps) : rawNext;
      const nextStatus =
        totalEps > 0 && nextWatched >= totalEps
          ? 'Completed'
          : existingVault?.status === 'Completed'
            ? 'Completed'
            : 'Watching';
      const res = await vBridge.upsertItem({
        mal_id,
        episodes_watched: nextWatched,
        status: nextStatus,
      });
      if (res.ok && res.data) {
        setVaultStatus(res.status);
        setVaultData(res.data);
      }
      return;
    }

    await library.handleScrobbleEpisode(mal_id, episode);
  };

  const handleSecretStash = async (anime: any, existingLibItem?: any) => {
    const vBridge = getVaultBridge();
    if (!vBridge || !vaultStatus.configured) return;
    try {
      const res = await vBridge.stashItem({
        mal_id: anime.mal_id,
        title: anime.title || anime.title_english || `Anime ${anime.mal_id}`,
        title_original: anime.title_original || null,
        title_english: anime.title_english || '',
        cover_url: anime.cover_url || '',
        genres: anime.genres || '',
        studio: anime.studio || '',
        year: anime.year || null,
        synopsis: anime.synopsis || '',
        global_score: existingLibItem?.global_score ?? anime.score ?? null,
        total_episodes: existingLibItem?.total_episodes || anime.episodes || anime.total_episodes || null,
        episodes_watched: existingLibItem?.episodes_watched || 0,
        status: existingLibItem?.status || 'Plan to Watch',
        score: existingLibItem?.score || 0,
        notes: existingLibItem?.notes || '',
      });
      if (!res.ok) {
        if (res.needsUpgrade) {
          setShowVaultModal(true);
        }
        return;
      }
      setVaultStatus(res.status);
      if (res.data) {
        setVaultData(res.data);
      }
      if (existingLibItem) {
        await library.deleteLibraryItem(anime.mal_id);
      }
      setSelectedAnime(null);
      setTimeout(() => setSecretDotPulseKey((k) => k + 1), 80);
    } catch {
      // stay silent on stealth stash failure
    }
  };

  const handleMoveFromVaultToLibrary = async (item: VaultItem) => {
    const vBridge = getVaultBridge();
    if (!vBridge) return;
    try {
      const response = await fetch(`${API_BASE}/api/user_library`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mal_id: item.mal_id,
          status: item.status || 'Plan to Watch',
          episodes_watched: item.episodes_watched || 0,
          score: item.score || 0,
          notes: item.notes || '',
        }),
      });
      if (response.ok) {
        const rm = await vBridge.removeItem({ mal_id: item.mal_id });
        if (rm.ok) {
          setVaultStatus(rm.status);
          setVaultData(rm.data || null);
        }
        library.fetchUserLibrary();
        showToast(`Moved "${item.title}" back to Library`, 3000);
      }
    } catch (err) {
      console.error('Failed to move item from vault to library:', err);
    }
  };

  const playEpisode = async (
    title: string,
    alt_title: string | null,
    episode: number,
    mal_id?: number,
    overrideDub?: boolean,
    resumeTime: number = 0,
    isVaultSession: boolean = false
  ) => {
    const targetMalId = mal_id || (selectedAnime && (selectedAnime.title === title || selectedAnime.title_original === alt_title) ? selectedAnime.mal_id : undefined);
    const effectiveDub = overrideDub !== undefined ? overrideDub : isDub;
    const playerBridge = getPlayerBridge();

    // Built-in zero-dependency Electron HLS player
    if (playerBridge) {
      const reqId = ++playerRequestIdRef.current;
      const libItem = !isVaultSession && targetMalId ? library.userLibrary.find(item => item.mal_id === targetMalId) : undefined;
      const vaultItem = isVaultSession && targetMalId ? vaultData?.items.find(item => item.mal_id === targetMalId) : undefined;
      const totalEpisodes =
        vaultItem?.total_episodes ||
        libItem?.total_episodes ||
        (selectedAnime && targetMalId && selectedAnime.mal_id === targetMalId
          ? (dynamicEpisodes || selectedAnime.episodes || null)
          : null);
      const isSameEp = Boolean(
        inAppPlayer && inAppPlayer.title === title && inAppPlayer.episode === episode
      );
      const preservedSubAvail = isSameEp ? inAppPlayer?.subAvailable : undefined;
      const preservedDubAvail = isSameEp ? inAppPlayer?.dubAvailable : undefined;

      setInAppPlayer({
        title,
        altTitle: alt_title,
        episode,
        totalEpisodes,
        malId: targetMalId,
        dub: effectiveDub,
        loading: true,
        statusText: `Finding ${effectiveDub ? 'Dub' : 'Sub'} streams for ${title} Ep ${episode}...`,
        error: null,
        streams: [],
        initialStreamIndex: 0,
        fallbackToSub: false,
        fallbackToDub: false,
        subAvailable: preservedSubAvail,
        dubAvailable: preservedDubAvail,
        initialResumeTime: resumeTime,
        isVaultSession,
      });

      try {
        const res = await playerBridge.resolveStream({
          title,
          altTitle: alt_title,
          episode,
          dub: effectiveDub,
          quality,
          incognito: isVaultSession,
        });
        if (reqId !== playerRequestIdRef.current) return;

        if (res && res.ok && res.streams && res.streams.length > 0) {
          const resolvedDub = res.dub !== undefined ? res.dub : effectiveDub;
          const usedFallback = Boolean(res.fallbackToSub || res.fallbackToDub);
          if (overrideDub !== undefined && !usedFallback) {
            setIsDub(resolvedDub);
          }
          setInAppPlayer(prev => prev ? {
            ...prev,
            loading: false,
            error: null,
            dub: resolvedDub,
            fallbackToSub: Boolean(res.fallbackToSub),
            fallbackToDub: Boolean(res.fallbackToDub),
            subAvailable: res.subAvailable !== undefined ? res.subAvailable : prev.subAvailable,
            dubAvailable: res.dubAvailable !== undefined ? res.dubAvailable : prev.dubAvailable,
            streams: res.streams || [],
            initialStreamIndex: res.selectedIndex ?? 0,
            initialResumeTime: resumeTime,
          } : null);
          if (res.fallbackToSub) {
            showToast('Dub unavailable for this episode — playing in Sub', 3500);
          } else if (res.fallbackToDub) {
            showToast('Sub unavailable for this episode — playing in Dub', 3500);
          }
        } else {
          setInAppPlayer(prev => prev ? {
            ...prev,
            loading: false,
            subAvailable: res?.subAvailable !== undefined ? res.subAvailable : prev.subAvailable,
            dubAvailable: res?.dubAvailable !== undefined ? res.dubAvailable : prev.dubAvailable,
            error: cleanErrorMessage(res?.error || 'Failed to resolve stream.'),
          } : null);
        }
      } catch (err: any) {
        if (reqId !== playerRequestIdRef.current) return;
        setInAppPlayer(prev => prev ? {
          ...prev,
          loading: false,
          error: cleanErrorMessage(err?.message || 'Failed to resolve stream.'),
        } : null);
      }
      return;
    }

    // Fallback for standalone browser mode (external backend player)
    showToast(`Searching provider for ${title} Ep ${episode}...`, 0);
    try {
      const response = await fetch(`${API_BASE}/api/play?title=${encodeURIComponent(title)}&alt_title=${alt_title ? encodeURIComponent(alt_title) : ''}&episode=${episode}&dub=${effectiveDub}&quality=${quality}&provider=${provider}${targetMalId ? `&mal_id=${targetMalId}` : ''}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Failed to launch');
      if (data.fallback_to_sub) {
        showToast(`Dub unavailable for this title. Playing in Sub (Ep ${episode})`, 0);
      } else if (data.fallback_to_dub) {
        showToast(`Sub unavailable for this title. Playing in Dub (Ep ${episode})`, 0);
      } else {
        showToast(data.message || `Launching player for ${title} Ep ${episode}...`, 0);
      }

      let pollCount = 0;
      const pollTimer = setInterval(async () => {
        pollCount++;
        if (pollCount > 30) {
          clearInterval(pollTimer);
          setToastMessage(null);
          return;
        }
        try {
          const res = await fetch(`${API_BASE}/api/play/status`);
          if (res.ok) {
            const statusData = await res.json();
            if (statusData.status === 'playing') {
              showToast(statusData.message || `Now playing: ${title} Ep ${episode}`, 4000);
              clearInterval(pollTimer);
            } else if (statusData.status === 'error') {
              clearInterval(pollTimer);
              setToastMessage(null);
              setErrorMessage(cleanErrorMessage(statusData.message || 'Playback error occurred'));
            } else if (statusData.message) {
              showToast(statusData.message, 0);
            }
          }
        } catch {
          // ignore transient poll error
        }
      }, 1000);
    } catch (err: any) {
      setToastMessage(null);
      setErrorMessage(cleanErrorMessage(err.message || 'An unknown error occurred while launching the player.'));
    }
  };

  const fetchNotifications = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/notifications`);
      if (res.ok) {
        setNotifications(await res.json());
      }
    } catch {
      // ignore
    }
  };

  const markNotificationsRead = async () => {
    const unread = notifications.filter(n => !n.is_read).map(n => n.id);
    if (unread.length === 0) return;
    try {
      await fetch(`${API_BASE}/api/notifications/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notification_ids: unread })
      });
      setNotifications(notifications.map(n => ({ ...n, is_read: 1 })));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    fetchNotifications();
    const int = setInterval(fetchNotifications, 300000);
    return () => clearInterval(int);
  }, []);

  const fetchOtaStatus = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/system/ota-status`);
      if (res.ok) {
        const data = await res.json();
        setOtaStatus(data);
        setIsSyncingOta(data.status === 'running');
      }
    } catch {
      // ignore
    }
  };

  const triggerOtaSync = async () => {
    try {
      setIsSyncingOta(true);
      const res = await fetch(`${API_BASE}/api/system/ota-sync`, {
        method: 'POST'
      });
      if (res.ok) {
        fetchOtaStatus();
      }
    } catch (e) {
      console.error('Failed to trigger OTA sync:', e);
    }
  };

  useEffect(() => {
    fetchOtaStatus();
    const interval = setInterval(fetchOtaStatus, isSyncingOta ? 3000 : 30000);
    return () => clearInterval(interval);
  }, [isSyncingOta]);

  if (systemStatus && systemStatus.state !== 'ready') {
    return (
      <div className="app-container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', background: 'var(--bg-dark)', padding: '2rem', textAlign: 'center' }}>
        <div style={{
          background: 'rgba(15, 23, 42, 0.75)',
          backdropFilter: 'blur(20px)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          borderRadius: '24px',
          padding: '3rem 2.5rem',
          maxWidth: '680px',
          width: '100%',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5), 0 0 40px rgba(0, 163, 255, 0.15)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center'
        }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'var(--accent-ai-gradient)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '1.5rem',
            boxShadow: '0 0 24px rgba(0, 163, 255, 0.4)'
          }}>
            <Sparkles size={32} color="#ffffff" />
          </div>

          <h1 style={{ fontSize: '2.4rem', fontWeight: 700, marginBottom: '0.8rem', color: 'var(--text-light)', letterSpacing: '-0.02em' }}>
            KyōRenzu Setup
          </h1>
          <p style={{ fontSize: '1.05rem', color: 'var(--text-muted)', lineHeight: '1.6', marginBottom: '2rem', maxWidth: '540px' }}>
            To power offline multi-modal AI recommendations and full catalog search, KyōRenzu needs to download the core offline dataset (~2.6 GB: database, 30,000+ covers, and neural embeddings).
          </p>

          {systemStatus.state === 'missing' && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', width: '100%' }}>
              <button
                className="action-btn"
                style={{
                  fontSize: '1.15rem',
                  padding: '1rem 2.5rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  borderRadius: '12px',
                  background: 'var(--accent-ai-gradient)',
                  boxShadow: '0 4px 20px rgba(0, 163, 255, 0.35)',
                  cursor: 'pointer',
                  fontWeight: 600
                }}
                onClick={() => fetch(`${API_BASE}/api/system/download`, { method: 'POST' })}
              >
                <Download size={22} />
                Download Dataset (2.6 GB)
              </button>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Downloaded directly from Google Drive into your local AppData folder.
              </span>
            </div>
          )}

          {(systemStatus.state === 'downloading' || systemStatus.state === 'error') && (
            <div style={{ width: '100%', marginTop: '0.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', color: 'var(--text-light)', fontSize: '0.95rem' }}>
                <span style={{ textAlign: 'left', wordBreak: 'break-word', paddingRight: '1rem', color: systemStatus.state === 'error' ? '#ef4444' : 'var(--text-light)' }}>
                  {systemStatus.message}
                </span>
                <span style={{ fontWeight: 700, minWidth: '45px', textAlign: 'right', color: systemStatus.state === 'error' ? '#ef4444' : 'var(--accent-primary)' }}>
                  {systemStatus.progress}%
                </span>
              </div>
              <div style={{ width: '100%', height: '10px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '6px', overflow: 'hidden' }}>
                <div style={{
                  height: '100%',
                  width: `${Math.max(2, systemStatus.progress)}%`,
                  background: systemStatus.state === 'error' ? '#ef4444' : 'var(--accent-ai-gradient)',
                  borderRadius: '6px',
                  transition: 'width 0.3s ease',
                  boxShadow: systemStatus.state === 'error' ? 'none' : '0 0 12px rgba(0, 163, 255, 0.5)'
                }} />
              </div>

              {systemStatus.state === 'downloading' && (
                <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '1.2rem' }}>
                  Please keep KyōRenzu open. Downloads stream with real-time verification and resume automatically if network fluctuates.
                </p>
              )}

              {systemStatus.state === 'error' && (
                <div style={{ marginTop: '1.8rem', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.8rem' }}>
                  <button
                    className="action-btn"
                    style={{
                      fontSize: '1.05rem',
                      padding: '0.85rem 2rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                      borderRadius: '12px',
                      cursor: 'pointer',
                      fontWeight: 600,
                      boxShadow: '0 4px 16px rgba(239, 68, 68, 0.35)'
                    }}
                    onClick={() => fetch(`${API_BASE}/api/system/download`, { method: 'POST' })}
                  >
                    <RefreshCw size={18} />
                    Retry Download
                  </button>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Files already downloaded are saved and will not be re-downloaded.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <div className="sr-only">
        KyōRenzu, translated as Resonance Lens, acts as a lens to find the anime that perfectly resonates with your visual, auditory, and narrative preferences.
      </div>
      {/* Top Navigation Header */}
      <header className="top-header">
        <div className="header-container">
          <div className="header-left">
            <div className="menu-toggler" onClick={() => setIsSidebarExpanded(!isSidebarExpanded)}>
              <Menu size={24} />
            </div>
            <div className="brand" onClick={() => setActiveTab('home')} style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
              <div
                className="brand-logo-circle"
                style={{
                  width: '32px',
                  height: '32px',
                  minWidth: '32px',
                  minHeight: '32px',
                  borderRadius: '50%',
                  aspectRatio: '1 / 1',
                  background: 'var(--accent-ai-gradient)',
                  padding: '2px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  boxShadow: '0 0 14px var(--accent-primary-glow), 0 0 6px var(--accent-ai-glow)',
                }}
              >
                <div style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: '50%',
                  background: 'var(--bg-abyss)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="12" cy="12" r="9" stroke="url(#brand_logo_grad)" strokeWidth="2" strokeDasharray="13 4" />
                    <circle cx="12" cy="12" r="4" fill="url(#brand_logo_grad)" />
                    <defs>
                      <linearGradient id="brand_logo_grad" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
                        <stop stopColor="var(--accent-primary)" />
                        <stop offset="1" stopColor="var(--accent-secondary)" />
                      </linearGradient>
                    </defs>
                  </svg>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '2px', letterSpacing: '-0.3px', userSelect: 'none' }}>
                <span style={{ color: 'var(--text-primary)', fontWeight: 900, fontSize: '1.45rem', fontFamily: "'Nunito', sans-serif" }}>Kyō</span>
                <span style={{ color: 'var(--accent-primary)', fontWeight: 900, fontSize: '1.45rem', fontFamily: "'Nunito', sans-serif" }}>Renzu</span>
                <span
                  className="secret-dot-hitbox"
                  onClick={handleSecretDotClick}
                >
                  <span
                    key={secretDotPulseKey}
                    className={`secret-dot-trigger ${secretDotPulseKey > 0 ? 'secret-dot-pulse' : ''}`}
                  />
                </span>
              </div>
            </div>
            <nav className="header-nav">
              <span className={`nav-link ${activeTab === 'home' ? 'active' : ''}`} onClick={() => setActiveTab('home')}>Home</span>
              <span className={`nav-link ${activeTab === 'search' ? 'active' : ''}`} onClick={() => setActiveTab('search')}>Search</span>
              <span className={`nav-link ${activeTab === 'discover' ? 'active' : ''}`} onClick={() => setActiveTab('discover')}>Discover</span>
              <span className={`nav-link ${activeTab === 'library' ? 'active' : ''}`} onClick={() => setActiveTab('library')}>Library</span>
            </nav>
          </div>

          <div className="header-center">
            <div className="header-search-bar">
              <Search size={18} className="search-icon" />
              <input
                type="text"
                placeholder="Search anime..."
                value={search.searchQuery}
                onChange={(e) => search.setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    search.clearSearchDebounce();
                    if (activeTab !== 'search') {
                      setActiveTab('search');
                    }
                    search.executeSearch(1, true, search.searchQuery);
                  }
                }}
              />
              <kbd
                className="header-kbd-hint"
                onClick={() => setShowCommandPalette(true)}
                title="Open Command Palette (Ctrl+K or /)"
              >
                Ctrl K
              </kbd>
            </div>
          </div>

          <div className="header-right">
            <div
              className={`header-action header-pill safe-mode-action ${safeMode ? 'mode-safe' : 'mode-nsfw'}`}
              title={safeMode ? 'Safe Mode: ON (18+ Hentai/Erotica hidden; Ecchi allowed). Click to toggle NSFW mode.' : 'Safe Mode: OFF (18+ Explicit content visible). Click to enable Safe Mode.'}
              onClick={toggleSafeMode}
              style={{
                background: safeMode ? 'rgba(16, 185, 129, 0.12)' : 'rgba(244, 63, 94, 0.16)',
                border: safeMode ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid rgba(244, 63, 94, 0.55)',
                boxShadow: safeMode ? '0 0 10px rgba(16, 185, 129, 0.15)' : '0 0 12px rgba(244, 63, 94, 0.25)'
              }}
            >
              {safeMode ? (
                <ShieldCheck size={14} style={{ color: '#10B981' }} />
              ) : (
                <ShieldAlert size={14} style={{ color: '#F43F5E' }} />
              )}
              <span className="header-pill-label" style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                letterSpacing: '0.02em',
                color: safeMode ? '#34D399' : '#FB7185',
                whiteSpace: 'nowrap'
              }}>
                {safeMode ? 'Safe Mode' : '18+ NSFW'}
              </span>
            </div>

            <div
              className={`header-action header-pill ota-sync-action ${isSyncingOta ? 'syncing' : ''}`}
              title={otaStatus.message || 'OTA Database & Multimodal Sync'}
              onClick={triggerOtaSync}
              style={{
                background: isSyncingOta ? 'rgba(0, 163, 255, 0.18)' : 'var(--bg-glass-subtle)',
                border: isSyncingOta ? '1px solid var(--accent-primary)' : '1px solid var(--border-specular)',
              }}
            >
              <RefreshCw size={14} className={isSyncingOta ? 'spin-animation' : ''} style={{ color: isSyncingOta ? 'var(--accent-secondary)' : 'var(--text-muted)' }} />
              <span className="header-pill-label" style={{
                fontSize: '0.75rem',
                fontWeight: 500,
                color: isSyncingOta ? 'var(--text-primary)' : 'var(--text-secondary)',
                maxWidth: isSyncingOta ? '180px' : '65px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}>
                {isSyncingOta ? otaStatus.message : 'OTA Sync'}
              </span>
            </div>

            {desktopEntry?.supported && (
              <div
                className={`header-action header-pill desktop-entry-action ${desktopEntry.installed ? 'installed' : ''}`}
                title={
                  desktopEntry.installed
                    ? desktopEntry.pathMatchesCurrent
                      ? 'Remove Ubuntu application launcher (~/.local/share/applications/kyorenzu.desktop)'
                      : 'Existing .desktop points to a different AppImage path — click to remove it'
                    : 'Create Ubuntu application launcher (.desktop) for this AppImage'
                }
                onClick={toggleDesktopEntry}
                style={{
                  cursor: desktopEntryBusy ? 'wait' : 'pointer',
                  background: desktopEntry.installed
                    ? desktopEntry.pathMatchesCurrent
                      ? 'rgba(16, 185, 129, 0.12)'
                      : 'rgba(245, 158, 11, 0.14)'
                    : 'var(--bg-glass-subtle)',
                  border: desktopEntry.installed
                    ? desktopEntry.pathMatchesCurrent
                      ? '1px solid rgba(16, 185, 129, 0.45)'
                      : '1px solid rgba(245, 158, 11, 0.5)'
                    : '1px solid var(--border-specular)',
                  opacity: desktopEntryBusy ? 0.65 : 1,
                  pointerEvents: desktopEntryBusy ? 'none' : 'auto',
                }}
              >
                {desktopEntry.installed ? (
                  <Trash2
                    size={14}
                    style={{ color: desktopEntry.pathMatchesCurrent ? '#10B981' : '#F59E0B' }}
                  />
                ) : (
                  <Monitor size={14} style={{ color: 'var(--accent-secondary)' }} />
                )}
                <span className="header-pill-label" style={{
                  fontSize: '0.75rem',
                  fontWeight: 500,
                  color: desktopEntry.installed
                    ? desktopEntry.pathMatchesCurrent
                      ? '#34D399'
                      : '#FBBF24'
                    : 'var(--text-secondary)',
                  whiteSpace: 'nowrap'
                }}>
                  {desktopEntryBusy
                    ? 'Updating...'
                    : desktopEntry.installed
                      ? 'Remove .desktop'
                      : 'Create .desktop'}
                </span>
              </div>
            )}

            {vaultStatus.unlocked && (
              <div
                className="header-action header-pill"
                title="Secret Vault is unlocked — click to open (Ctrl+Shift+X to Panic Lock)"
                onClick={() => setShowVaultModal(true)}
                style={{
                  background: 'rgba(168, 85, 247, 0.16)',
                  border: '1px solid rgba(168, 85, 247, 0.5)',
                  color: '#d8b4fe',
                }}
              >
                <Unlock size={14} style={{ color: '#d8b4fe' }} />
                <span className="header-pill-label" style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                  Vault
                </span>
              </div>
            )}

            <div className="header-divider" aria-hidden="true" />

            <div className="header-action header-icon-btn" title="Random Anime" onClick={handleRandomAnime}>
              <Shuffle size={19} />
            </div>
            <div className="header-action header-icon-btn header-secondary-action" title="Watch2Gether" onClick={() => showToast('Watch2Gether is coming soon!', 3000)}>
              <Users size={19} />
            </div>
            <div className="header-action header-icon-btn notification-bell-container" title="Notifications" onClick={() => { setShowNotifications(!showNotifications); if (!showNotifications) markNotificationsRead(); }}>
              <Bell size={19} />
              {unreadCount > 0 && <span className="notification-badge">{unreadCount}</span>}
              {showNotifications && (
                <div className="notification-dropdown" onClick={e => e.stopPropagation()}>
                  <div className="notification-dropdown-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Notifications</span>
                    <button
                      onClick={(e) => { e.stopPropagation(); triggerOtaSync(); }}
                      disabled={isSyncingOta}
                      style={{
                        background: 'rgba(0, 163, 255, 0.18)',
                        border: '1px solid var(--accent-primary)',
                        color: '#FFFFFF',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '0.72rem',
                        cursor: isSyncingOta ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <RefreshCw size={12} className={isSyncingOta ? 'spin-animation' : ''} />
                      {isSyncingOta ? 'Syncing...' : 'Sync Catalog'}
                    </button>
                  </div>
                  <div className="notification-list">
                    {notifications.length > 0 ? notifications.map((n, i) => (
                      <div
                        key={i}
                        className={`notification-item ${!n.is_read ? 'unread' : ''}`}
                        onClick={() => {
                          setSelectedAnime(n);
                          setShowNotifications(false);
                          if (!n.is_read) {
                            markNotificationsRead();
                          }
                        }}
                      >
                        {n.message}
                        <div className="notification-time">{new Date(n.created_at).toLocaleString()}</div>
                      </div>
                    )) : (
                      <div style={{ padding: '16px', textAlign: 'center', color: '#666', fontSize: '0.9rem' }}>No new notifications</div>
                    )}
                  </div>
                </div>
              )}
            </div>
            <div
              className="header-action header-icon-btn"
              title="Color Aesthetics"
              onClick={() => setShowThemeModal(true)}
            >
              <Palette size={19} />
            </div>
            <div className="header-action user-profile" title="Profile" onClick={() => showToast('User Profiles coming soon!', 3000)}>
              <User size={18} />
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      {isSidebarExpanded && (
        <div className="mobile-menu-overlay" onClick={() => setIsSidebarExpanded(false)}>
          <div className="mobile-menu-content" onClick={(e) => e.stopPropagation()}>
            <nav className="mobile-nav">
              <div className={`mobile-nav-link ${activeTab === 'home' ? 'active' : ''}`} onClick={() => { setActiveTab('home'); setIsSidebarExpanded(false); }}>
                <Home size={20} /> Home
              </div>
              <div className={`mobile-nav-link ${activeTab === 'search' ? 'active' : ''}`} onClick={() => { setActiveTab('search'); setIsSidebarExpanded(false); }}>
                <Search size={20} /> Search
              </div>
              <div className={`mobile-nav-link ${activeTab === 'discover' ? 'active' : ''}`} onClick={() => { setActiveTab('discover'); setIsSidebarExpanded(false); }}>
                <Compass size={20} /> Discover
              </div>
              <div className={`mobile-nav-link ${activeTab === 'library' ? 'active' : ''}`} onClick={() => { setActiveTab('library'); setIsSidebarExpanded(false); }}>
                <Library size={20} /> My Library
              </div>
              <div className="mobile-nav-link" onClick={() => { setShowThemeModal(true); setIsSidebarExpanded(false); }}>
                <Palette size={20} /> Themes
              </div>
              <div className="mobile-nav-link" onClick={() => { toggleSafeMode(); setIsSidebarExpanded(false); }}>
                {safeMode ? <ShieldCheck size={20} style={{ color: '#10B981' }} /> : <ShieldAlert size={20} style={{ color: '#F43F5E' }} />}
                {safeMode ? 'Safe Mode: ON' : '18+ NSFW Mode'}
              </div>
              <div className="mobile-nav-link" onClick={() => { triggerOtaSync(); setIsSidebarExpanded(false); }}>
                <RefreshCw size={20} className={isSyncingOta ? 'spin-animation' : ''} />
                {isSyncingOta ? 'Syncing Catalog...' : 'OTA Sync'}
              </div>
              {desktopEntry?.supported && (
                <div
                  className="mobile-nav-link"
                  onClick={() => {
                    if (!desktopEntryBusy) {
                      toggleDesktopEntry();
                    }
                    setIsSidebarExpanded(false);
                  }}
                >
                  {desktopEntry.installed ? <Trash2 size={20} /> : <Monitor size={20} />}
                  {desktopEntry.installed ? 'Remove .desktop' : 'Create .desktop'}
                </div>
              )}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="main-content" style={{ padding: activeTab === 'home' ? '0' : '32px 48px' }}>
        {activeTab === 'home' && (
          <HomeView
            libraryLoading={libraryLoading}
            heroAnimes={heroAnimes}
            currentHeroIndex={currentHeroIndex}
            setCurrentHeroIndex={setCurrentHeroIndex}
            topAnimeTab={topAnimeTab}
            setTopAnimeTab={setTopAnimeTab}
            categories={categories}
            userLibrary={library.userLibrary}
            onPlayEpisode={playEpisode}
            onSelectAnime={setSelectedAnime}
            onGenreQuickJump={search.handleGenreQuickJump}
            onOpenWatchingLibrary={() => { library.setUserLibraryStatusFilter('Watching'); setActiveTab('library'); }}
            onOpenSearch={() => setActiveTab('search')}
            onDismissWatching={library.handleDismissWatching}
            onQuickAddEpisode={library.quickAddEpisode}
          />
        )}

        <Suspense fallback={<div className="loader-container"><div className="spinner"></div></div>}>
          {activeTab === 'discover' && (
            <DiscoverView
              userLibraryCount={library.userLibrary.length}
              useLibraryAsRef={discover.useLibraryAsRef}
              setUseLibraryAsRef={discover.setUseLibraryAsRef}
              seedChips={discover.seedChips}
              newAnchorInput={discover.newAnchorInput}
              setNewAnchorInput={discover.setNewAnchorInput}
              seedSuggestions={discover.seedSuggestions}
              showSeedSuggestions={discover.showSeedSuggestions}
              setShowSeedSuggestions={discover.setShowSeedSuggestions}
              seedInputContainerRef={discover.seedInputContainerRef}
              addSeedChip={discover.addSeedChip}
              toggleSeedChipSign={discover.toggleSeedChipSign}
              removeSeedChip={discover.removeSeedChip}
              preference={discover.preference}
              setPreference={discover.setPreference}
              plotPreference={discover.plotPreference}
              setPlotPreference={discover.setPlotPreference}
              audioPreference={discover.audioPreference}
              setAudioPreference={discover.setAudioPreference}
              togglePromptChip={discover.togglePromptChip}
              eraSelection={discover.eraSelection}
              setEraSelection={discover.setEraSelection}
              customEraInput={discover.customEraInput}
              setCustomEraInput={discover.setCustomEraInput}
              numRecommendations={discover.numRecommendations}
              setNumRecommendations={discover.setNumRecommendations}
              visualWeight={discover.visualWeight}
              setVisualWeight={discover.setVisualWeight}
              plotWeight={discover.plotWeight}
              setPlotWeight={discover.setPlotWeight}
              audioWeight={discover.audioWeight}
              setAudioWeight={discover.setAudioWeight}
              diversityLambda={discover.diversityLambda}
              setDiversityLambda={discover.setDiversityLambda}
              negativeAnimeInput={discover.negativeAnimeInput}
              setNegativeAnimeInput={discover.setNegativeAnimeInput}
              showTuningDrawer={discover.showTuningDrawer}
              setShowTuningDrawer={discover.setShowTuningDrawer}
              exclusionMode={discover.exclusionMode}
              setExclusionMode={discover.setExclusionMode}
              minScoreFilter={discover.minScoreFilter}
              setMinScoreFilter={discover.setMinScoreFilter}
              formatFilter={discover.formatFilter}
              setFormatFilter={discover.setFormatFilter}
              genresExcludeInput={discover.genresExcludeInput}
              setGenresExcludeInput={discover.setGenresExcludeInput}
              genresIncludeInput={discover.genresIncludeInput}
              setGenresIncludeInput={discover.setGenresIncludeInput}
              consoleExpanded={discover.consoleExpanded}
              setConsoleExpanded={discover.setConsoleExpanded}
              discoverLoading={discover.discoverLoading}
              results={discover.results}
              setResults={discover.setResults}
              error={discover.error}
              customPresets={discover.customPresets}
              onSerendipityRoll={discover.handleSerendipityRoll}
              onSaveCurrentSetup={discover.handleSaveCurrentSetup}
              onApplyPreset={discover.handleApplyPreset}
              onApplyCustomPreset={discover.handleApplyCustomPreset}
              onDeleteCustomPreset={discover.handleDeleteCustomPreset}
              onResetWeights={discover.resetWeightsToDefault}
              onSubmitDiscover={discover.handleDiscoverSubmit}
              onSelectAnime={setSelectedAnime}
              onPlayVideo={playVideo}
              onAddToLibrary={library.addToLibrary}
              onSeedAsAnchor={discover.seedAsAnchor}
              showSavePresetModal={discover.showSavePresetModal}
              setShowSavePresetModal={discover.setShowSavePresetModal}
              presetNameInput={discover.presetNameInput}
              setPresetNameInput={discover.setPresetNameInput}
              onConfirmSavePreset={discover.handleConfirmSavePreset}
            />
          )}

          {activeTab === 'library' && (
            <LibraryView
              userName={userName}
              userLibrary={library.userLibrary}
              userLibraryLoading={library.userLibraryLoading}
              userLibraryStatusFilter={library.userLibraryStatusFilter}
              setUserLibraryStatusFilter={library.setUserLibraryStatusFilter}
              libraryPage={library.libraryPage}
              setLibraryPage={library.setLibraryPage}
              itemsPerPage={library.LIBRARY_ITEMS_PER_PAGE}
              librarySearch={library.librarySearch}
              setLibrarySearch={library.setLibrarySearch}
              libraryGenre={library.libraryGenre}
              setLibraryGenre={library.setLibraryGenre}
              libraryStudio={library.libraryStudio}
              setLibraryStudio={library.setLibraryStudio}
              librarySort={library.librarySort}
              setLibrarySort={library.setLibrarySort}
              libraryViewMode={library.libraryViewMode}
              setLibraryViewMode={library.setLibraryViewMode}
              librarySeason={library.librarySeason}
              setLibrarySeason={library.setLibrarySeason}
              libraryYear={library.libraryYear}
              setLibraryYear={library.setLibraryYear}
              libraryScore={library.libraryScore}
              setLibraryScore={library.setLibraryScore}
              libraryScoreCondition={library.libraryScoreCondition}
              setLibraryScoreCondition={library.setLibraryScoreCondition}
              libraryFavoritesOnly={library.libraryFavoritesOnly}
              setLibraryFavoritesOnly={library.setLibraryFavoritesOnly}
              isBatchMode={library.isBatchMode}
              setIsBatchMode={library.setIsBatchMode}
              selectedMalIds={library.selectedMalIds}
              setSelectedMalIds={library.setSelectedMalIds}
              showImportModal={library.showImportModal}
              setShowImportModal={library.setShowImportModal}
              importFile={library.importFile}
              setImportFile={library.setImportFile}
              isDragging={library.isDragging}
              fileInputRef={library.fileInputRef}
              hasOpenModal={hasOpenModal}
              onCalculateUnique={library.calculateUniqueAnime}
              onShowStats={() => library.setShowStatsModal(true)}
              onDragOver={library.handleDragOver}
              onDragLeave={library.handleDragLeave}
              onDrop={library.handleDrop}
              onImportChange={library.handleImportChange}
              onProcessImport={library.processImport}
              onSelectAnime={setSelectedAnime}
              onQuickAddEpisode={library.quickAddEpisode}
              onToggleFavorite={library.toggleFavorite}
              onPlayEpisode={playEpisode}
              onBatchAction={library.handleBatchAction}
            />
          )}

          {activeTab === 'search' && (
            <SearchView
              searchQuery={search.searchQuery}
              setSearchQuery={search.setSearchQuery}
              searchGenres={search.searchGenres}
              setSearchGenres={search.setSearchGenres}
              searchSeason={search.searchSeason}
              setSearchSeason={search.setSearchSeason}
              searchYear={search.searchYear}
              setSearchYear={search.setSearchYear}
              searchFormat={search.searchFormat}
              setSearchFormat={search.setSearchFormat}
              searchStatus={search.searchStatus}
              setSearchStatus={search.setSearchStatus}
              searchStudio={search.searchStudio}
              setSearchStudio={search.setSearchStudio}
              searchSort={search.searchSort}
              setSearchSort={search.setSearchSort}
              searchResults={search.searchResults}
              searchLoading={search.searchLoading}
              searchPage={search.searchPage}
              hasMoreSearch={search.hasMoreSearch}
              safeMode={safeMode}
              onExecuteSearch={search.executeSearch}
              onRemoveSearchFilter={search.removeSearchFilter}
              onClearSearchDebounce={search.clearSearchDebounce}
              onSelectAnime={setSelectedAnime}
            />
          )}

          {selectedAnime && (
            <AnimeDetailModal
              selectedAnime={selectedAnime}
              dynamicEpisodes={dynamicEpisodes}
              modalRecommendations={modalRecommendations}
              userLibrary={library.userLibrary}
              setUserLibrary={library.setUserLibrary}
              quality={quality}
              setQuality={setQuality}
              isDub={isDub}
              setIsDub={setIsDub}
              episodePage={episodePage}
              setEpisodePage={setEpisodePage}
              onClose={() => setSelectedAnime(null)}
              onSelectAnime={setSelectedAnime}
              onPlayEpisode={playEpisode}
              onPlayVideo={playVideo}
              onAddToLibrary={library.addToLibrary}
              onToggleFavorite={library.toggleFavorite}
              onUpdateLibraryItem={library.updateLibraryItem}
              onDeleteLibraryItem={library.deleteLibraryItem}
              canSecretStash={Boolean(getVaultBridge() && vaultStatus.configured)}
              onSecretStash={handleSecretStash}
            />
          )}

          {library.showStatsModal && (
            <StatsModal
              userLibrary={library.userLibrary}
              libraryInsights={library.libraryInsights}
              theme={theme}
              onClose={() => library.setShowStatsModal(false)}
              onPlayEpisode={playEpisode}
            />
          )}

          {showThemeModal && (
            <ThemeModal
              theme={theme}
              setTheme={setTheme}
              onClose={() => setShowThemeModal(false)}
            />
          )}

          {inAppPlayer && (
            <VideoPlayerModal
              title={inAppPlayer.title}
              altTitle={inAppPlayer.altTitle}
              episode={inAppPlayer.episode}
              totalEpisodes={inAppPlayer.totalEpisodes}
              malId={inAppPlayer.malId}
              dub={inAppPlayer.dub}
              loading={inAppPlayer.loading}
              statusText={inAppPlayer.statusText}
              error={inAppPlayer.error}
              streams={inAppPlayer.streams}
              initialStreamIndex={inAppPlayer.initialStreamIndex}
              fallbackToSub={inAppPlayer.fallbackToSub}
              fallbackToDub={inAppPlayer.fallbackToDub}
              subAvailable={inAppPlayer.subAvailable}
              dubAvailable={inAppPlayer.dubAvailable}
              initialResumeTime={inAppPlayer.initialResumeTime}
              onClose={() => {
                playerRequestIdRef.current++;
                setInAppPlayer(null);
              }}
              onChangeEpisode={(nextEp) => {
                playEpisode(inAppPlayer.title, inAppPlayer.altTitle || null, nextEp, inAppPlayer.malId, inAppPlayer.dub, 0, Boolean(inAppPlayer.isVaultSession));
              }}
              onToggleDub={(nextDub, resumeTime) => {
                playEpisode(inAppPlayer.title, inAppPlayer.altTitle || null, inAppPlayer.episode, inAppPlayer.malId, nextDub, resumeTime, Boolean(inAppPlayer.isVaultSession));
              }}
              onRetry={() => {
                playEpisode(inAppPlayer.title, inAppPlayer.altTitle || null, inAppPlayer.episode, inAppPlayer.malId, inAppPlayer.dub, inAppPlayer.initialResumeTime || 0, Boolean(inAppPlayer.isVaultSession));
              }}
              onScrobble={handleScrobbleEpisode}
            />
          )}

          {showVaultModal && (
            <VaultModal
              status={vaultStatus}
              data={vaultData}
              onClose={() => setShowVaultModal(false)}
              onStatusAndData={(s, d) => {
                setVaultStatus(s);
                setVaultData(d);
              }}
              onPanicLock={() => panicLockVault()}
              onPlayVaultEpisode={(item, ep) => {
                playEpisode(item.title, item.title_original || null, ep, item.mal_id, undefined, 0, true);
              }}
              onMoveToLibrary={handleMoveFromVaultToLibrary}
              onToast={(msg) => showToast(msg, 3000)}
            />
          )}
        </Suspense>
      </main>

      {/* Command Palette (Ctrl+K / /) */}
      <CommandPalette
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        userLibrary={library.userLibrary}
        safeMode={safeMode}
        onSelectAnime={setSelectedAnime}
        onNavigate={setActiveTab}
        onOpenStats={() => library.setShowStatsModal(true)}
        onOpenThemes={() => setShowThemeModal(true)}
        onToggleSafeMode={toggleSafeMode}
        onTriggerOta={triggerOtaSync}
        onRandomAnime={handleRandomAnime}
        onSearchCatalog={(q) => {
          search.setSearchQuery(q);
          setActiveTab('search');
          search.executeSearch(1, true, q);
        }}
        desktopEntrySupported={Boolean(desktopEntry?.supported)}
        desktopEntryInstalled={Boolean(desktopEntry?.installed)}
        onToggleDesktopEntry={toggleDesktopEntry}
      />

      {/* Unique Anime Pop Up */}
      {library.showUniqueModal && (
        <div className="modal-overlay" onClick={() => library.setShowUniqueModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px', textAlign: 'center', padding: '32px', aspectRatio: 'auto', overflow: 'visible' }}>
            <div style={{ marginBottom: '16px', color: 'var(--accent-primary)', display: 'flex', justifyContent: 'center' }}>
              <MonitorPlay size={48} />
            </div>
            <h2 style={{ marginBottom: '12px', fontSize: '1.5rem', color: 'white' }}>Unique Watch Stats</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '12px', lineHeight: '1.5' }}>
              You have completed exactly <strong style={{ color: 'white', fontSize: '1.2rem' }}>{library.uniqueCount}</strong> unique TV series, carefully excluding all sequels and spin-offs!
            </p>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: '1.5' }}>
              You have also watched <strong style={{ color: 'white', fontSize: '1.2rem' }}>{library.moviesCount}</strong> total movies.
            </p>
            <button className="btn-primary" onClick={() => library.setShowUniqueModal(false)} style={{ width: '100%', justifyContent: 'center' }}>
              Awesome!
            </button>
          </div>
        </div>
      )}

      {/* Video Player Modal */}
      {videoUrl && (
        <div className="modal-overlay" onClick={() => setVideoUrl(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <button className="close-btn" onClick={() => setVideoUrl(null)}>
              <X size={24} />
            </button>
            <video src={videoUrl} autoPlay controls></video>
          </div>
        </div>
      )}

      {errorMessage && (
        <div onClick={() => setErrorMessage(null)} style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div onClick={e => e.stopPropagation()} style={{
            background: 'var(--surface)',
            border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '16px',
            maxWidth: '450px',
            width: '100%',
            textAlign: 'center',
            padding: '32px 24px',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)'
          }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px auto' }}>
              <AlertCircle size={32} />
            </div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: '700', marginBottom: '12px', color: '#f8fafc' }}>Playback Error</h2>
            <p style={{ fontSize: '1.05rem', color: 'var(--text-secondary)', lineHeight: '1.6', marginBottom: '28px' }}>
              {cleanErrorMessage(errorMessage)}
            </p>
            <button
              className="btn-primary"
              style={{ width: '100%', padding: '14px', borderRadius: '12px', fontSize: '1.05rem', fontWeight: '600' }}
              onClick={() => setErrorMessage(null)}
            >
              Okay, got it
            </button>
          </div>
        </div>
      )}

      {toastMessage && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          padding: '16px 24px',
          borderRadius: '8px',
          color: 'white',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
          zIndex: 9999,
          animation: 'slideUp 0.3s ease-out forwards'
        }}>
          <MonitorPlay size={20} color="var(--primary)" />
          {toastMessage}
        </div>
      )}

      {!userName && systemStatus?.state === 'ready' && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ width: '400px', height: 'auto', aspectRatio: 'auto', overflow: 'visible', textAlign: 'center', padding: '32px', background: 'var(--bg-dark)' }}>
            <h2 style={{ marginBottom: '12px' }}>Welcome to KyoRenzu!</h2>
            <p style={{ color: 'var(--text-muted)', marginBottom: '24px' }}>Please enter your username to personalize your profile.</p>
            <form onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const name = fd.get('username') as string;
              if (name && name.trim()) {
                setUserName(name.trim());
                localStorage.setItem('kyorenzu_username', name.trim());
              } else {
                setUserName('Guest');
                localStorage.setItem('kyorenzu_username', 'Guest');
              }
            }}>
              <input
                name="username"
                autoFocus
                placeholder="e.g. AnimeFan99"
                style={{ width: '100%', padding: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '8px', color: 'white', marginBottom: '16px' }}
              />
              <button type="submit" className="btn-primary" style={{ width: '100%', padding: '12px' }}>Continue</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
