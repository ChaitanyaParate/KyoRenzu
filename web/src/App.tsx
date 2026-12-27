import { Suspense, lazy, useState, useEffect, useRef } from 'react';
import {
  Sparkles, Search, Image as ImageIcon, Home, Library, Bell, Menu, Play, Info, X,
  Type, Tv, MonitorPlay, ArrowDownWideNarrow, Download, Shuffle, Users, User, Compass,
  AlertCircle, RefreshCw, Palette, ShieldCheck, ShieldAlert, ChevronLeft, ChevronRight, Flame, Star,
  Monitor, Trash2, Unlock
} from 'lucide-react';
import './index.css';
import {
  THEMES,
  API_BASE,
  resolveMediaUrl,
  CURATED_AESTHETICS,
  cleanSynopsis,
  cleanErrorMessage,
  getDesktopBridge,
  getPlayerBridge,
  getVaultBridge,
} from './types';
import type {
  ThemeId,
  AnimeRecommendation,
  CustomPreset,
  CategoryRow,
  DesktopEntryStatus,
  PlayerModalState,
  VaultStatus,
  VaultData,
  VaultItem,
} from './types';
import CommandPalette from './components/CommandPalette';

const StatsModal = lazy(() => import('./components/StatsModal'));
const ThemeModal = lazy(() => import('./components/ThemeModal'));
const AnimeDetailModal = lazy(() => import('./components/AnimeDetailModal'));
const DiscoverView = lazy(() => import('./components/DiscoverView'));
const SearchView = lazy(() => import('./components/SearchView'));
const LibraryView = lazy(() => import('./components/LibraryView'));
const VideoPlayerModal = lazy(() => import('./components/VideoPlayerModal'));
const VaultModal = lazy(() => import('./components/VaultModal'));

export { THEMES, API_BASE, resolveMediaUrl, CURATED_AESTHETICS };

function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(false);
  const [userName, setUserName] = useState<string>(localStorage.getItem('kyorenzu_username') || '');
  const [episodePage, setEpisodePage] = useState(0);
  const [showCommandPalette, setShowCommandPalette] = useState(false);

  // Theme State & Persistence (Default: Obsidian Azure)
  const [theme, setTheme] = useState<ThemeId>(() => {
    try {
      localStorage.removeItem('kyorenzu_theme');
      const explicit = localStorage.getItem('kyorenzu_color_theme');
      if (explicit === 'sunset' || explicit === 'crimson') {
        localStorage.removeItem('kyorenzu_color_theme');
      } else if (explicit) {
        const found = THEMES.find(t => t.id === explicit);
        if (found) return found.id as ThemeId;
      }
    } catch {
      // ignore storage failure
    }
    return 'azure';
  });
  const [showThemeModal, setShowThemeModal] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('kyorenzu_color_theme', theme);
    } catch {
      // ignore
    }

    fetch(`${API_BASE}/api/settings/theme`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme }),
    }).catch(() => {});
  }, [theme]);

  useEffect(() => {
    fetch(`${API_BASE}/api/settings/theme`)
      .then(res => res.json())
      .then(data => {
        if (data && data.theme) {
          const valid = THEMES.some(t => t.id === data.theme);
          if (valid) {
            setTheme(data.theme as ThemeId);
            document.documentElement.setAttribute('data-theme', data.theme);
            try {
              localStorage.setItem('kyorenzu_color_theme', data.theme);
            } catch {
              // ignore
            }
          }
        }
      })
      .catch(() => {});
  }, []);

  // Notifications State
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const unreadCount = notifications.filter(n => !n.is_read).length;

  interface OtaStatus {
    status: 'idle' | 'running' | 'completed' | 'error';
    message: string;
    last_sync: string | null;
    synced_count: number;
    embedded_count: number;
    error: string | null;
  }
  const [otaStatus, setOtaStatus] = useState<OtaStatus>({
    status: 'idle',
    message: 'OTA catalog up to date',
    last_sync: null,
    synced_count: 0,
    embedded_count: 0,
    error: null,
  });
  const [isSyncingOta, setIsSyncingOta] = useState(false);

  // Ubuntu AppImage .desktop Shortcut State
  const [desktopEntry, setDesktopEntry] = useState<DesktopEntryStatus | null>(null);
  const [desktopEntryBusy, setDesktopEntryBusy] = useState(false);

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

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge) return;
    let cancelled = false;
    const refreshStatus = () => {
      bridge.getStatus()
        .then(status => {
          if (!cancelled) setDesktopEntry(status);
        })
        .catch(() => {
          if (!cancelled) setDesktopEntry(null);
        });
    };
    refreshStatus();
    window.addEventListener('focus', refreshStatus);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refreshStatus);
    };
  }, []);

  const toggleDesktopEntry = async () => {
    const bridge = getDesktopBridge();
    if (!bridge || !desktopEntry?.supported || desktopEntryBusy) return;
    setDesktopEntryBusy(true);
    const removing = desktopEntry.installed;
    try {
      const res = removing ? await bridge.remove() : await bridge.install();
      if (res?.status) {
        setDesktopEntry(res.status);
      }
      if (res?.ok) {
        setToastMessage(
          removing
            ? 'Removed Ubuntu launcher shortcut (kyorenzu.desktop)'
            : 'Created Ubuntu launcher shortcut (~/.local/share/applications/kyorenzu.desktop)'
        );
      } else {
        setToastMessage(`Failed to update .desktop file: ${res?.error || 'Unknown error'}`);
      }
    } catch (err: any) {
      setToastMessage(`Failed to update .desktop file: ${err?.message || 'Unknown error'}`);
    } finally {
      setDesktopEntryBusy(false);
      setTimeout(() => setToastMessage(null), 3500);
    }
  };

  // Home Feed State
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
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Safe Mode / NSFW State
  const [safeMode, setSafeMode] = useState<boolean>(() => {
    try {
      const s = localStorage.getItem('kyorenzu_safe_mode');
      return s !== null ? s === 'true' : true;
    } catch {
      return true;
    }
  });

  const toggleSafeMode = async () => {
    const nextMode = !safeMode;
    // Block disabling Safe Mode if Secret Vault NSFW lock is enabled and locked
    if (!nextMode && getVaultBridge() && vaultStatus.configured && vaultStatus.lockNsfw && !vaultStatus.unlocked) {
      setToastMessage('Unlock Vault to disable Safe Mode');
      setTimeout(() => setToastMessage(null), 3000);
      setShowVaultModal(true);
      return;
    }
    setSafeMode(nextMode);
    try {
      localStorage.setItem('kyorenzu_safe_mode', String(nextMode));
    } catch (e) {
      console.error('Failed to persist safe mode preference:', e);
    }
    setToastMessage(nextMode ? 'Safe Mode: ON (18+ Adult content hidden; Ecchi allowed)' : 'Safe Mode: OFF (18+ Adult content visible)');
    setTimeout(() => setToastMessage(null), 3200);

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
      setToastMessage(silentToast);
      setTimeout(() => setToastMessage(null), 2600);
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

  // User Library State
  const [userLibrary, setUserLibrary] = useState<any[]>([]);
  const [userLibraryLoading, setUserLibraryLoading] = useState(false);
  const [userLibraryStatusFilter, setUserLibraryStatusFilter] = useState('All');
  const [libraryPage, setLibraryPage] = useState(1);
  const LIBRARY_ITEMS_PER_PAGE = 48;
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryGenre, setLibraryGenre] = useState('');
  const [libraryStudio, setLibraryStudio] = useState('');
  const [librarySort, setLibrarySort] = useState('updated_desc');
  const [libraryViewMode, setLibraryViewMode] = useState<'list' | 'grid' | 'anichart'>('list');
  const [librarySeason, setLibrarySeason] = useState('');
  const [libraryYear, setLibraryYear] = useState('');
  const [libraryScore, setLibraryScore] = useState('');
  const [libraryScoreCondition, setLibraryScoreCondition] = useState('>=');
  const [libraryFavoritesOnly, setLibraryFavoritesOnly] = useState(false);
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [selectedMalIds, setSelectedMalIds] = useState<number[]>([]);
  const [libraryInsights, setLibraryInsights] = useState<any | null>(null);
  const debounceTimers = useRef<Map<number, any>>(new Map());
  const pendingTargetEpisodes = useRef<Map<number, number>>(new Map());

  useEffect(() => {
    return () => {
      debounceTimers.current.forEach(timer => clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    setLibraryPage(1);
  }, [userLibraryStatusFilter, librarySearch, libraryGenre, libraryStudio, librarySeason, libraryYear, libraryScore, libraryScoreCondition, libraryFavoritesOnly]);

  const [importFile, setImportFile] = useState<File | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showUniqueModal, setShowUniqueModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [uniqueCount, setUniqueCount] = useState(0);
  const [moviesCount, setMoviesCount] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Discover State
  const [useLibraryAsRef, setUseLibraryAsRef] = useState(false);
  const [seedChips, setSeedChips] = useState<Array<{ title: string; isNegative: boolean }>>([
    { title: 'Death Note', isNegative: false }
  ]);
  const [newAnchorInput, setNewAnchorInput] = useState('');
  const [seedSuggestions, setSeedSuggestions] = useState<any[]>([]);
  const [showSeedSuggestions, setShowSeedSuggestions] = useState(false);
  const [preference, setPreference] = useState('');
  const [plotPreference, setPlotPreference] = useState('');
  const [audioPreference, setAudioPreference] = useState('');
  const [eraSelection, setEraSelection] = useState<string>('');
  const [customEraInput, setCustomEraInput] = useState<string>('');
  const [numRecommendations, setNumRecommendations] = useState(12);
  const [visualWeight, setVisualWeight] = useState(0.50);
  const [plotWeight, setPlotWeight] = useState(0.35);
  const [audioWeight, setAudioWeight] = useState(0.15);
  const [diversityLambda, setDiversityLambda] = useState(0.68);
  const [negativeAnimeInput, setNegativeAnimeInput] = useState('');
  const [showTuningDrawer, setShowTuningDrawer] = useState(false);
  const [exclusionMode, setExclusionMode] = useState<'completed' | 'watching_completed' | 'all_library' | 'none'>('completed');
  const [minScoreFilter, setMinScoreFilter] = useState<number>(0);
  const [formatFilter, setFormatFilter] = useState<'ALL' | 'TV' | 'MOVIE' | 'OVA'>('ALL');
  const [genresExcludeInput, setGenresExcludeInput] = useState('');
  const [genresIncludeInput, setGenresIncludeInput] = useState('');
  const [showSavePresetModal, setShowSavePresetModal] = useState(false);
  const [presetNameInput, setPresetNameInput] = useState('');
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>(() => {
    try {
      const stored = localStorage.getItem('kyorenzu_custom_presets');
      if (stored) return JSON.parse(stored);
    } catch {
      // ignore
    }
    return [];
  });
  const [consoleExpanded, setConsoleExpanded] = useState(true);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [results, setResults] = useState<AnimeRecommendation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [systemStatus, setSystemStatus] = useState<{ state: string; progress: number; message: string } | null>(null);
  const seedInputContainerRef = useRef<HTMLDivElement>(null);

  const hasOpenModal = Boolean(
    showVaultModal ||
    inAppPlayer ||
    showCommandPalette ||
    errorMessage ||
    videoUrl ||
    showSavePresetModal ||
    showThemeModal ||
    showStatsModal ||
    showImportModal ||
    showUniqueModal ||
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
        if (showSavePresetModal) { setShowSavePresetModal(false); return; }
        if (showThemeModal) { setShowThemeModal(false); return; }
        if (showStatsModal) { setShowStatsModal(false); return; }
        if (showImportModal) { setShowImportModal(false); setImportFile(null); return; }
        if (showUniqueModal) { setShowUniqueModal(false); return; }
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
    showSavePresetModal,
    showThemeModal,
    showStatsModal,
    showImportModal,
    showUniqueModal,
    showNotifications,
    selectedAnime,
  ]);

  const calculateUniqueAnime = () => {
    const bases = new Set();
    let movies = 0;
    userLibrary.filter(item => item.status === 'Completed').forEach(item => {
      if (item.total_episodes === 1) {
        movies++;
      } else {
        let title = item.title.toLowerCase();
        title = title.replace(/season \d+/g, '')
          .replace(/part \d+/g, '')
          .replace(/\d+nd season/g, '')
          .replace(/\d+rd season/g, '')
          .replace(/\d+th season/g, '')
          .replace(/the final season/g, '')
          .split(':')[0]
          .trim();
        bases.add(title);
      }
    });
    setUniqueCount(bases.size);
    setMoviesCount(movies);
    setShowUniqueModal(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  useEffect(() => {
    setEpisodePage(0);
  }, [selectedAnime]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setImportFile(e.dataTransfer.files[0]);
    }
  };

  const handleImportChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setImportFile(e.target.files[0]);
    }
    e.target.value = '';
  };

  const processImport = async (overwrite: boolean) => {
    if (!importFile) return;
    const formData = new FormData();
    formData.append('file', importFile);
    formData.append('overwrite', overwrite ? 'true' : 'false');

    try {
      const res = await fetch(`${API_BASE}/api/library/import`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (data.status === 'success') {
        alert(`Successfully imported ${data.imported} items!`);
        fetchUserLibrary();
      } else {
        alert(`Import failed: ${data.detail}`);
      }
    } catch (err) {
      alert(`Error during import: ${err}`);
    } finally {
      setImportFile(null);
      setShowImportModal(false);
    }
  };

  useEffect(() => {
    if ((systemStatus?.state === 'ready' || activeTab === 'library' || activeTab === 'discover' || showCommandPalette) && userLibrary.length === 0) {
      fetchUserLibrary();
    }
  }, [systemStatus?.state, activeTab, showCommandPalette]);

  async function fetchUserLibrary() {
    setUserLibraryLoading(true);
    try {
      const response = await fetch(`${API_BASE}/api/user_library`);
      const data = await response.json();
      if (data.status === 'success') {
        setUserLibrary(data.library || []);
      }
    } catch (err) {
      console.error('Failed to load user library:', err);
    } finally {
      setUserLibraryLoading(false);
    }
  }

  const fetchLibraryInsights = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/user_library/insights`);
      const data = await response.json();
      if (data.status === 'success') {
        setLibraryInsights(data);
      }
    } catch (err) {
      console.error('Failed to load library insights:', err);
    }
  };

  useEffect(() => {
    if (showStatsModal) {
      fetchLibraryInsights();
    }
  }, [showStatsModal]);

  // Search View State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchGenres, setSearchGenres] = useState<string[]>([]);
  const [searchSeason, setSearchSeason] = useState('');
  const [searchYear, setSearchYear] = useState('');
  const [searchFormat, setSearchFormat] = useState('');
  const [searchStatus, setSearchStatus] = useState('');
  const [searchStudio, setSearchStudio] = useState('');
  const [searchSort, setSearchSort] = useState('trending');
  const [searchResults, setSearchResults] = useState<AnimeRecommendation[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchPage, setSearchPage] = useState(1);
  const [hasMoreSearch, setHasMoreSearch] = useState(true);
  const genreScrollRef = useRef<HTMLDivElement>(null);

  const searchAbortRef = useRef<AbortController | null>(null);
  const searchDebounceRef = useRef<any>(null);
  const lastExecutedKeyRef = useRef<string>('');

  const executeSearch = async (page: number, reset: boolean = false, queryOverride?: string) => {
    const activeQuery = queryOverride !== undefined ? queryOverride : searchQuery;
    if (activeQuery && activeQuery.startsWith('diag:')) {
      const token = activeQuery.slice(5).trim();
      try {
        const res = await fetch(`${API_BASE}/api/system/status?diag_token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (data && data.diag_trace) {
          setToastMessage(`Diagnostic Trace: ${data.diag_trace}`);
        } else {
          setToastMessage('Diagnostic Trace: Token invalid or inactive');
        }
      } catch {
        setToastMessage('Diagnostic Trace: Service unreachable');
      }
      setSearchLoading(false);
      return;
    }

    if (searchAbortRef.current) {
      searchAbortRef.current.abort();
    }
    const controller = new AbortController();
    searchAbortRef.current = controller;

    const currentKey = `search:${activeQuery}:${searchGenres.join(',')}:${searchSeason}:${searchYear}:${searchFormat}:${searchStatus}:${searchStudio}:${searchSort}:${safeMode}:${page}`;
    lastExecutedKeyRef.current = currentKey;

    setSearchLoading(true);
    try {
      const params = new URLSearchParams();
      if (activeQuery) params.append('q', activeQuery);
      if (searchGenres.length > 0) params.append('genres', searchGenres.join(','));
      if (searchSeason) params.append('season', searchSeason);
      if (searchYear) params.append('year', searchYear);
      if (searchFormat) params.append('format', searchFormat);
      if (searchStatus) params.append('status', searchStatus);
      if (searchStudio) params.append('studio', searchStudio);
      if (searchSort) params.append('sort', searchSort);
      params.append('nsfw', (!safeMode).toString());
      params.append('page', page.toString());
      params.append('limit', '30');

      const res = await fetch(`${API_BASE}/api/search?${params.toString()}`, {
        signal: controller.signal
      });
      const data = await res.json();
      if (!controller.signal.aborted && data.status === 'success') {
        if (reset) {
          setSearchResults(data.results);
        } else {
          setSearchResults(prev => [...prev, ...data.results]);
        }
        setHasMoreSearch(data.results.length === 30);
        setSearchPage(page);
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        console.error('Search failed:', err);
      }
    } finally {
      if (!controller.signal.aborted) {
        setSearchLoading(false);
      }
    }
  };

  useEffect(() => {
    if (activeTab === 'search') {
      const currentKey = `search:${searchQuery}:${searchGenres.join(',')}:${searchSeason}:${searchYear}:${searchFormat}:${searchStatus}:${searchStudio}:${searchSort}:${safeMode}:1`;
      if (lastExecutedKeyRef.current === currentKey) {
        return;
      }
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
      searchDebounceRef.current = setTimeout(() => {
        executeSearch(1, true);
      }, 400);
      return () => {
        if (searchDebounceRef.current) {
          clearTimeout(searchDebounceRef.current);
        }
      };
    }
  }, [activeTab, searchQuery, searchGenres, searchSeason, searchYear, searchFormat, searchStatus, searchStudio, searchSort, safeMode]);

  const removeSearchFilter = (type: string, value: string = '') => {
    if (type === 'genre') {
      setSearchGenres(prev => prev.filter(g => g !== value));
    } else if (type === 'season') {
      setSearchSeason('');
    } else if (type === 'year') {
      setSearchYear('');
    } else if (type === 'format') {
      setSearchFormat('');
    } else if (type === 'status') {
      setSearchStatus('');
    } else if (type === 'studio') {
      setSearchStudio('');
    }
  };

  const handleGenreQuickJump = (genre: string) => {
    setSearchQuery('');
    setSearchGenres([genre]);
    setSearchSeason('');
    setSearchYear('');
    setSearchFormat('');
    setSearchStatus('');
    setSearchStudio('');
    setSearchSort('popularity');
    setActiveTab('search');
  };

  const handleDismissWatching = (item: any) => {
    updateLibraryItem(item.mal_id, { status: 'On-Hold' });
    setToastMessage(`Moved "${item.title}" to On-Hold`);
    setTimeout(() => setToastMessage(null), 2500);
  };

  useEffect(() => {
    const trimmed = newAnchorInput.trim();
    if (!trimmed || trimmed.length < 2) {
      setSeedSuggestions([]);
      setShowSeedSuggestions(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`${API_BASE}/api/search?q=${encodeURIComponent(trimmed)}&limit=5&nsfw=${!safeMode}`, {
          signal: controller.signal
        });
        const data = await res.json();
        if (!controller.signal.aborted && data.status === 'success' && data.results) {
          setSeedSuggestions(data.results.slice(0, 5));
          setShowSeedSuggestions(true);
        }
      } catch {
        // Ignore network errors or aborted fetches
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [newAnchorInput, safeMode]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (seedInputContainerRef.current && !seedInputContainerRef.current.contains(e.target as Node)) {
        setShowSeedSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

  const addSeedChip = (title: string, isNegative: boolean = false) => {
    if (!title.trim()) return;
    setSeedChips(prev => {
      if (prev.some(c => c.title.toLowerCase() === title.trim().toLowerCase())) return prev;
      return [...prev, { title: title.trim(), isNegative }];
    });
    setNewAnchorInput('');
    setSeedSuggestions([]);
    setShowSeedSuggestions(false);
  };

  const toggleSeedChipSign = (title: string) => {
    setSeedChips(prev => prev.map(c =>
      c.title.toLowerCase() === title.toLowerCase() ? { ...c, isNegative: !c.isNegative } : c
    ));
  };

  const removeSeedChip = (title: string) => {
    setSeedChips(prev => prev.filter(c => c.title.toLowerCase() !== title.toLowerCase()));
  };

  const togglePromptChip = (chip: string, current: string, setter: (val: string) => void) => {
    if (current.toLowerCase().includes(chip.toLowerCase())) {
      const updated = current
        .split(',')
        .map(s => s.trim())
        .filter(s => s.toLowerCase() !== chip.toLowerCase())
        .join(', ');
      setter(updated);
    } else {
      setter(current ? `${current}, ${chip}` : chip);
    }
  };

  const resetWeightsToDefault = () => {
    setVisualWeight(0.50);
    setPlotWeight(0.35);
    setAudioWeight(0.15);
    setDiversityLambda(0.68);
    setNegativeAnimeInput('');
    setMinScoreFilter(0);
    setFormatFilter('ALL');
    setGenresExcludeInput('');
    setGenresIncludeInput('');
    setToastMessage('Reset AI neural weights and filters to default');
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleApplyPreset = (preset: typeof CURATED_AESTHETICS[number]) => {
    setPreference(preset.visual);
    setPlotPreference(preset.plot);
    setAudioPreference(preset.audio);
    setEraSelection(preset.era || '');
    setCustomEraInput('');
    const newSeeds = preset.anchor.split(',').map(s => s.trim()).filter(Boolean).map(title => ({ title, isNegative: false }));
    setSeedChips(newSeeds);
    handleDiscoverSubmit(undefined, {
      animeInput: preset.anchor,
      preference: preset.visual,
      plotPreference: preset.plot,
      audioPreference: preset.audio,
      preferredYear: preset.era,
      useLibraryAsRef: false
    });
  };

  const handleSerendipityRoll = () => {
    const randomPreset = CURATED_AESTHETICS[Math.floor(Math.random() * CURATED_AESTHETICS.length)];
    const randomLambda = 0.52;
    setPreference(randomPreset.visual);
    setPlotPreference(randomPreset.plot);
    setAudioPreference(randomPreset.audio);
    setEraSelection(randomPreset.era || '');
    setCustomEraInput('');
    const newSeeds = randomPreset.anchor.split(',').map(s => s.trim()).filter(Boolean).map(title => ({ title, isNegative: false }));
    setSeedChips(newSeeds);
    setDiversityLambda(randomLambda);
    setToastMessage(`🎲 Serendipity Roll: Synthesizing "${randomPreset.title}"`);
    setTimeout(() => setToastMessage(null), 3000);
    handleDiscoverSubmit(undefined, {
      animeInput: randomPreset.anchor,
      preference: randomPreset.visual,
      plotPreference: randomPreset.plot,
      audioPreference: randomPreset.audio,
      preferredYear: randomPreset.era,
      useLibraryAsRef: false,
      diversityLambda: randomLambda
    });
  };

  const seedAsAnchor = (anime: AnimeRecommendation) => {
    setSeedChips(prev => {
      if (prev.some(c => c.title.toLowerCase() === anime.title.toLowerCase())) return prev;
      return [{ title: anime.title, isNegative: false }, ...prev];
    });
    setToastMessage(`🎯 Seeded "${anime.title}" as primary Reference Anchor`);
    setTimeout(() => setToastMessage(null), 3000);
    handleDiscoverSubmit(undefined, {
      animeInput: anime.title,
    });
  };

  const handleSaveCurrentSetup = () => {
    const defaultName = preference ? preference.split(',')[0].trim() : `Aesthetic Preset #${customPresets.length + 1}`;
    setPresetNameInput(defaultName);
    setShowSavePresetModal(true);
  };

  const handleConfirmSavePreset = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const name = presetNameInput.trim() || `Preset #${customPresets.length + 1}`;

    const newPreset: CustomPreset = {
      id: Date.now().toString(),
      title: name,
      badge: 'Custom',
      description: [preference, plotPreference, audioPreference].filter(Boolean).join(' • ') || 'Custom multimodal synthesis configuration',
      visual: preference,
      genres: preference,
      plot: plotPreference,
      audio: audioPreference,
      era: eraSelection === 'custom' ? customEraInput : eraSelection,
      positiveSeeds: seedChips.filter(c => !c.isNegative).map(c => c.title),
      negativeSeeds: seedChips.filter(c => c.isNegative).map(c => c.title),
      visualWeight,
      plotWeight,
      audioWeight,
      diversityLambda,
      minScore: minScoreFilter > 0 ? minScoreFilter : undefined,
      format: formatFilter !== 'ALL' ? formatFilter : undefined,
    };

    const updated = [newPreset, ...customPresets];
    setCustomPresets(updated);
    try {
      localStorage.setItem('kyorenzu_custom_presets', JSON.stringify(updated));
    } catch {
      // ignore
    }
    setShowSavePresetModal(false);
    setToastMessage(`★ Saved custom preset "${name}"`);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleDeleteCustomPreset = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const updated = customPresets.filter(p => p.id !== id);
    setCustomPresets(updated);
    try {
      localStorage.setItem('kyorenzu_custom_presets', JSON.stringify(updated));
    } catch {
      // ignore
    }
    setToastMessage('Deleted custom preset');
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleApplyCustomPreset = (preset: CustomPreset) => {
    const genreVal = preset.genres || preset.visual || '';
    setPreference(genreVal);
    setPlotPreference(preset.plot || '');
    setAudioPreference(preset.audio || '');
    setEraSelection(preset.era || '');
    if (preset.visualWeight !== undefined) setVisualWeight(preset.visualWeight);
    if (preset.plotWeight !== undefined) setPlotWeight(preset.plotWeight);
    if (preset.audioWeight !== undefined) setAudioWeight(preset.audioWeight);
    if (preset.diversityLambda !== undefined) setDiversityLambda(preset.diversityLambda);
    if (preset.minScore !== undefined) setMinScoreFilter(preset.minScore);
    if (preset.format) setFormatFilter(preset.format as any);

    const newSeeds = [
      ...(preset.positiveSeeds || []).map(t => ({ title: t, isNegative: false })),
      ...(preset.negativeSeeds || []).map(t => ({ title: t, isNegative: true }))
    ];
    setSeedChips(newSeeds);
    setToastMessage(`✦ Loaded preset "${preset.title}"`);
    setTimeout(() => setToastMessage(null), 3000);

    handleDiscoverSubmit(undefined, {
      animeInput: (preset.positiveSeeds || []).join(', '),
      negativeAnimeInput: (preset.negativeSeeds || []).join(', '),
      preference: genreVal,
      plotPreference: preset.plot,
      audioPreference: preset.audio,
      preferredYear: preset.era,
      visualWeight: preset.visualWeight,
      plotWeight: preset.plotWeight,
      audioWeight: preset.audioWeight,
      diversityLambda: preset.diversityLambda,
      minScore: preset.minScore,
    });
  };

  const handleDiscoverSubmit = async (
    e?: React.FormEvent,
    overrideParams?: {
      animeInput?: string;
      negativeAnimeInput?: string;
      preference?: string;
      plotPreference?: string;
      audioPreference?: string;
      preferredYear?: string;
      yearMin?: number;
      yearMax?: number;
      minScore?: number;
      formats?: string[];
      genresInclude?: string[];
      genresExclude?: string[];
      numRecommendations?: number;
      useLibraryAsRef?: boolean;
      visualWeight?: number;
      plotWeight?: number;
      audioWeight?: number;
      diversityLambda?: number;
      exclusionMode?: 'completed' | 'watching_completed' | 'all_library' | 'none';
    }
  ) => {
    if (e?.preventDefault) e.preventDefault();

    const activeUseLibrary = overrideParams?.useLibraryAsRef !== undefined ? overrideParams.useLibraryAsRef : useLibraryAsRef;

    if (newAnchorInput.trim()) {
      addSeedChip(newAnchorInput.trim(), false);
    }

    const posSeeds = seedChips.filter(c => !c.isNegative).map(c => c.title);
    const negSeeds = seedChips.filter(c => c.isNegative).map(c => c.title);

    const activeAnimeInput = overrideParams?.animeInput !== undefined
      ? overrideParams.animeInput
      : posSeeds.join(', ');

    const activeNegative = overrideParams?.negativeAnimeInput !== undefined
      ? overrideParams.negativeAnimeInput
      : [negSeeds.join(', '), negativeAnimeInput.trim()].filter(Boolean).join(', ');

    const activePref = overrideParams?.preference !== undefined ? overrideParams.preference : preference;
    const activePlot = overrideParams?.plotPreference !== undefined ? overrideParams.plotPreference : plotPreference;
    const activeAudio = overrideParams?.audioPreference !== undefined ? overrideParams.audioPreference : audioPreference;

    const hasAnyInput = activeUseLibrary || activeAnimeInput.trim() || activePref.trim() || activePlot.trim() || activeAudio.trim();
    if (!hasAnyInput) {
      setError('Please provide at least one input: an anime seed, personal library, or a multimodal prompt.');
      return;
    }

    setDiscoverLoading(true);
    setError(null);

    const rawEra = overrideParams?.preferredYear !== undefined ? overrideParams.preferredYear : (eraSelection === 'custom' ? customEraInput : eraSelection);
    let parsedYear: number | null = null;
    let parsedYearMin: number | null = overrideParams?.yearMin ?? null;
    let parsedYearMax: number | null = overrideParams?.yearMax ?? null;

    if (rawEra) {
      if (rawEra.includes('-') || rawEra.includes('–')) {
        const parts = rawEra.split(/[-–]/).map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n));
        if (parts.length >= 2) {
          parsedYearMin = parts[0];
          parsedYearMax = parts[1];
          parsedYear = Math.round((parts[0] + parts[1]) / 2);
        }
      } else {
        const y = parseInt(rawEra.trim(), 10);
        if (!isNaN(y)) parsedYear = y;
      }
    }

    const activeCount = overrideParams?.numRecommendations !== undefined ? overrideParams.numRecommendations : numRecommendations;
    const activeVisualW = overrideParams?.visualWeight !== undefined ? overrideParams.visualWeight : visualWeight;
    const activePlotW = overrideParams?.plotWeight !== undefined ? overrideParams.plotWeight : plotWeight;
    const activeAudioW = overrideParams?.audioWeight !== undefined ? overrideParams.audioWeight : audioWeight;
    const activeLambda = overrideParams?.diversityLambda !== undefined ? overrideParams.diversityLambda : diversityLambda;

    const activeExclusionMode = overrideParams?.exclusionMode !== undefined ? overrideParams.exclusionMode : exclusionMode;
    let excludeStatuses: string[] = ['Completed'];
    if (activeExclusionMode === 'watching_completed') {
      excludeStatuses = ['Completed', 'Watching', 'Dropped'];
    } else if (activeExclusionMode === 'all_library') {
      excludeStatuses = ['Completed', 'Watching', 'Plan to Watch', 'Dropped'];
    } else if (activeExclusionMode === 'none') {
      excludeStatuses = [];
    }

    const activeMinScore = overrideParams?.minScore !== undefined ? overrideParams.minScore : (minScoreFilter > 0 ? minScoreFilter : null);
    const activeFormats = overrideParams?.formats !== undefined ? overrideParams.formats : (formatFilter !== 'ALL' ? [formatFilter] : null);
    const activeIncGenres = overrideParams?.genresInclude !== undefined ? overrideParams.genresInclude : (genresIncludeInput.trim() ? genresIncludeInput.split(',').map(s => s.trim()).filter(Boolean) : null);
    const activeExcGenres = overrideParams?.genresExclude !== undefined ? overrideParams.genresExclude : (genresExcludeInput.trim() ? genresExcludeInput.split(',').map(s => s.trim()).filter(Boolean) : null);

    try {
      const response = await fetch(`${API_BASE}/api/recommend`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anime_input: activeAnimeInput,
          negative_anime_input: activeNegative,
          preference: activePref,
          plot_preference: activePlot,
          audio_preference: activeAudio,
          preferred_year: parsedYear,
          year_min: parsedYearMin,
          year_max: parsedYearMax,
          min_score: activeMinScore,
          formats: activeFormats,
          genres_include: activeIncGenres,
          genres_exclude: activeExcGenres,
          nsfw: !safeMode,
          top_n: activeCount,
          use_library: activeUseLibrary,
          visual_weight: activeVisualW,
          plot_weight: activePlotW,
          audio_weight: activeAudioW,
          diversity_lambda: activeLambda,
          exclude_completed: activeExclusionMode !== 'none',
          exclude_statuses: excludeStatuses,
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || data.message || 'An error occurred during synthesis');
      }

      if (data.status === 'success') {
        setResults(data.results || []);
      } else {
        setError(data.message || 'Failed to generate recommendations');
      }
    } catch (err: any) {
      setError(err.message || 'Network error');
    } finally {
      setDiscoverLoading(false);
    }
  };

  const playVideo = (title: string, themeUrl: string | null = null) => {
    if (themeUrl) {
      setVideoUrl(themeUrl);
    } else {
      window.open('https://www.youtube.com/results?search_query=' + encodeURIComponent(title + ' trailer'), '_blank');
    }
  };

  const handleRandomAnime = async () => {
    setToastMessage('Finding a random anime...');
    try {
      const response = await fetch(`${API_BASE}/api/random?nsfw=${!safeMode}`);
      const data = await response.json();
      if (response.ok) {
        setSelectedAnime(data);
        setToastMessage(null);
      } else {
        setToastMessage('Failed to fetch random anime');
        setTimeout(() => setToastMessage(null), 3000);
      }
    } catch (err) {
      console.error(err);
      setToastMessage('Failed to fetch random anime');
      setTimeout(() => setToastMessage(null), 3000);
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

    const existing = userLibrary.find(item => item.mal_id === mal_id);
    const totalEps =
      existing?.total_episodes ||
      (selectedAnime && selectedAnime.mal_id === mal_id ? (dynamicEpisodes || selectedAnime.episodes || 0) : 0);
    const rawNext = Math.max(existing?.episodes_watched || 0, episode);
    const nextWatched = totalEps > 0 ? Math.min(rawNext, totalEps) : rawNext;
    const status =
      totalEps > 0 && nextWatched >= totalEps
        ? 'Completed'
        : existing?.status === 'Completed'
          ? 'Completed'
          : 'Watching';

    setUserLibrary(prev => prev.map(item =>
      item.mal_id === mal_id ? { ...item, episodes_watched: nextWatched, status } : item
    ));
    if (selectedAnime && selectedAnime.mal_id === mal_id) {
      setSelectedAnime((prev: any) => prev ? { ...prev, episodes_watched: nextWatched, status } : prev);
    }

    try {
      const response = await fetch(`${API_BASE}/api/user_library`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mal_id, episodes_watched: nextWatched, status }),
      });
      if (response.ok) {
        fetchUserLibrary();
        setToastMessage(`✓ Auto-scrobbled Episode ${episode}`);
        setTimeout(() => setToastMessage(null), 3000);
      }
    } catch (err) {
      console.error('Auto-scrobble failed:', err);
    }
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
        await deleteLibraryItem(anime.mal_id);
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
        fetchUserLibrary();
        setToastMessage(`Moved "${item.title}" back to Library`);
        setTimeout(() => setToastMessage(null), 3000);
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
      const libItem = !isVaultSession && targetMalId ? userLibrary.find(item => item.mal_id === targetMalId) : undefined;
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
            setToastMessage('Dub unavailable for this episode — playing in Sub');
            setTimeout(() => setToastMessage(null), 3500);
          } else if (res.fallbackToDub) {
            setToastMessage('Sub unavailable for this episode — playing in Dub');
            setTimeout(() => setToastMessage(null), 3500);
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
    setToastMessage(`Searching provider for ${title} Ep ${episode}...`);
    try {
      const response = await fetch(`${API_BASE}/api/play?title=${encodeURIComponent(title)}&alt_title=${alt_title ? encodeURIComponent(alt_title) : ''}&episode=${episode}&dub=${effectiveDub}&quality=${quality}&provider=${provider}${targetMalId ? `&mal_id=${targetMalId}` : ''}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Failed to launch');
      if (data.fallback_to_sub) {
        setToastMessage(`Dub unavailable for this title. Playing in Sub (Ep ${episode})`);
      } else if (data.fallback_to_dub) {
        setToastMessage(`Sub unavailable for this title. Playing in Dub (Ep ${episode})`);
      } else {
        setToastMessage(data.message || `Launching player for ${title} Ep ${episode}...`);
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
              setToastMessage(statusData.message || `Now playing: ${title} Ep ${episode}`);
              clearInterval(pollTimer);
              setTimeout(() => setToastMessage(null), 4000);
            } else if (statusData.status === 'error') {
              clearInterval(pollTimer);
              setToastMessage(null);
              setErrorMessage(cleanErrorMessage(statusData.message || 'Playback error occurred'));
            } else if (statusData.message) {
              setToastMessage(statusData.message);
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

  const quickAddEpisode = (mal_id: number, currentWatched: number, totalEpisodes?: number | null) => {
    const prevPending = pendingTargetEpisodes.current.get(mal_id);
    const base = prevPending !== undefined ? prevPending : currentWatched;
    const nextWatched = base + 1;
    const finalWatched = totalEpisodes && totalEpisodes > 0 ? Math.min(nextWatched, totalEpisodes) : nextWatched;
    pendingTargetEpisodes.current.set(mal_id, finalWatched);

    const isNowCompleted = totalEpisodes !== undefined && totalEpisodes !== null && totalEpisodes > 0 && finalWatched >= totalEpisodes;

    setUserLibrary(prev => prev.map(item => {
      if (item.mal_id === mal_id) {
        return {
          ...item,
          episodes_watched: finalWatched,
          ...(isNowCompleted ? { status: 'Completed', completed_at: new Date().toISOString() } : {})
        };
      }
      return item;
    }));
    if (selectedAnime && selectedAnime.mal_id === mal_id) {
      setSelectedAnime((prev: any) => prev ? {
        ...prev,
        episodes_watched: finalWatched,
        ...(isNowCompleted ? { status: 'Completed', completed_at: new Date().toISOString() } : {})
      } : prev);
    }

    if (isNowCompleted) {
      const targetItem = userLibrary.find(i => i.mal_id === mal_id);
      setToastMessage(`🎉 Completed ${targetItem?.title || 'anime'}!`);
      setTimeout(() => setToastMessage(null), 3500);
    }

    if (debounceTimers.current.has(mal_id)) {
      clearTimeout(debounceTimers.current.get(mal_id));
    }
    const timer = setTimeout(async () => {
      debounceTimers.current.delete(mal_id);
      const targetCount = pendingTargetEpisodes.current.get(mal_id);
      pendingTargetEpisodes.current.delete(mal_id);
      if (targetCount === undefined) return;
      try {
        const response = await fetch(`${API_BASE}/api/user_library`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mal_id, episodes_watched: targetCount })
        });
        if (!response.ok) {
          fetchUserLibrary();
        }
      } catch (err) {
        console.error('Failed to commit quick +1:', err);
        fetchUserLibrary();
      }
    }, 300);
    debounceTimers.current.set(mal_id, timer);
  };

  const toggleFavorite = async (mal_id: number, currentFav: number = 0) => {
    const nextFav = currentFav === 1 ? 0 : 1;
    updateLibraryItem(mal_id, { is_favorite: nextFav });
  };

  const handleBatchAction = async (action: 'status' | 'delete' | 'favorite', value: any) => {
    if (selectedMalIds.length === 0) return;
    try {
      const response = await fetch(`${API_BASE}/api/user_library/batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mal_ids: selectedMalIds,
          action,
          value
        })
      });
      const data = await response.json();
      if (response.ok && data.status === 'success') {
        setToastMessage(`Updated ${data.affected} items successfully.`);
        setTimeout(() => setToastMessage(null), 3000);
        setSelectedMalIds([]);
        fetchUserLibrary();
      } else {
        alert(`Batch update failed: ${data.detail || 'Unknown error'}`);
      }
    } catch (err) {
      console.error('Batch update error:', err);
    }
  };

  const updateLibraryItem = async (mal_id: number, updates: any) => {
    setUserLibrary(prev => prev.map(item => item.mal_id === mal_id ? { ...item, ...updates } : item));
    if (selectedAnime && selectedAnime.mal_id === mal_id) {
      setSelectedAnime((prev: any) => prev ? { ...prev, ...updates } : prev);
    }
    try {
      const response = await fetch(`${API_BASE}/api/user_library`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mal_id, ...updates })
      });
      if (!response.ok) {
        fetchUserLibrary();
      }
    } catch (err) {
      console.error('Failed to update library item:', err);
      fetchUserLibrary();
    }
  };

  const deleteLibraryItem = async (mal_id: number) => {
    try {
      const response = await fetch(`${API_BASE}/api/user_library/${mal_id}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        fetchUserLibrary();
      }
    } catch (err) {
      console.error('Failed to delete library item:', err);
    }
  };

  const addToLibrary = async (anime: any, status: string = 'Plan to Watch') => {
    try {
      const response = await fetch(`${API_BASE}/api/user_library`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mal_id: anime.mal_id, status })
      });
      if (response.ok) {
        fetchUserLibrary();
        setToastMessage(`✓ Added "${anime.title || anime.title_english || 'anime'}" to ${status}`);
        setTimeout(() => setToastMessage(null), 3000);
      }
    } catch (err) {
      console.error('Failed to add to library:', err);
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
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (searchDebounceRef.current) {
                      clearTimeout(searchDebounceRef.current);
                    }
                    if (activeTab !== 'search') {
                      setActiveTab('search');
                    }
                    executeSearch(1, true, searchQuery);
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
            <div className="header-action header-icon-btn header-secondary-action" title="Watch2Gether" onClick={() => { setToastMessage('Watch2Gether is coming soon!'); setTimeout(() => setToastMessage(null), 3000); }}>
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
            <div className="header-action user-profile" title="Profile" onClick={() => { setToastMessage('User Profiles coming soon!'); setTimeout(() => setToastMessage(null), 3000); }}>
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
          <>
            {libraryLoading ? (
              <div style={{ maxWidth: '1600px', margin: '0 auto', padding: '0 32px 40px' }}>
                <div className="skeleton-hero skeleton-pulse" />
                <div className="anime-grid" style={{ marginTop: '24px' }}>
                  {Array.from({ length: 12 }).map((_, i) => (
                    <div key={i} className="skeleton-card">
                      <div className="skeleton-poster skeleton-pulse" />
                      <div className="skeleton-line skeleton-pulse" />
                      <div className="skeleton-line short skeleton-pulse" />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {heroAnimes.length > 0 && (
                  <div className="hero-banner">
                    <div
                      className="hero-ambilight-glow"
                      style={{
                        backgroundImage: `url(${resolveMediaUrl(heroAnimes[currentHeroIndex]?.cover_url || (heroAnimes[currentHeroIndex] as any)?.banner_url) || './no_image_cover.jpg'})`
                      }}
                    />
                    {heroAnimes.map((hero: any, idx: number) => (
                      <div key={idx} className={`hero-slide ${idx === currentHeroIndex ? 'active' : ''}`}>
                        {hero.banner_url ? (
                          <img src={hero.banner_url} alt={hero.title} className="hero-banner-image" />
                        ) : (
                          <>
                            <img src={resolveMediaUrl(hero.cover_url) || ''} alt={hero.title} className="hero-bg-blur" />
                            <img src={resolveMediaUrl(hero.cover_url) || ''} alt={hero.title} className="hero-banner-image-contain" />
                          </>
                        )}

                        <div className="hero-overlay">
                          <div className="hero-content">
                            <h1 className="hero-title">{hero.title}</h1>
                            <div className="hero-meta" style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '16px' }}>
                              <span style={{ background: 'var(--accent-primary)', padding: '2px 8px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 'bold', display: 'inline-flex', alignItems: 'center' }}>
                                <span className="airing-pulse-dot" />
                                HD
                              </span>
                              <span style={{ background: 'rgba(255,255,255,0.1)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}><Type size={12} /> {hero.episodes || '?'}</span>
                              <span style={{ background: 'rgba(255,255,255,0.1)', padding: '2px 6px', borderRadius: '4px', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}><Tv size={12} /> {hero.episodes || '?'}</span>
                              <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>• {hero.year || 'Unknown Year'}</span>
                            </div>
                            <p className="hero-synopsis" style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', lineHeight: '1.5', marginBottom: '24px', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{cleanSynopsis(hero.synopsis)}</p>

                            <div className="hero-actions" style={{ display: 'flex', gap: '16px' }}>
                              <button className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', fontSize: '1.1rem', fontWeight: '700', borderRadius: '30px' }} onClick={() => playEpisode(hero.title, hero.title_original, 1, hero.mal_id)}>
                                <Play size={20} fill="currentColor" /> Play Now
                              </button>
                              <button className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', fontSize: '1.1rem', fontWeight: '700', borderRadius: '30px', background: 'rgba(255,255,255,0.1)', color: 'white', border: 'none' }} onClick={() => setSelectedAnime(hero)}>
                                <Info size={20} /> Details
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                    <div className="hero-nav-controls">
                      <button
                        type="button"
                        className="hero-nav-btn"
                        aria-label="Previous slide"
                        onClick={() => setCurrentHeroIndex(prev => (prev - 1 + heroAnimes.length) % heroAnimes.length)}
                      >
                        <ChevronLeft size={16} />
                      </button>
                      <span className="hero-fraction">
                        {String(currentHeroIndex + 1).padStart(2, '0')} / {String(heroAnimes.length).padStart(2, '0')}
                      </span>
                      <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                        {heroAnimes.map((_, idx) => (
                          <button
                            key={idx}
                            aria-label={`Slide ${idx + 1}`}
                            style={{
                              width: idx === currentHeroIndex ? '20px' : '7px',
                              height: '7px',
                              borderRadius: '4px',
                              background: idx === currentHeroIndex ? 'var(--accent-primary)' : 'rgba(255,255,255,0.3)',
                              border: 'none',
                              cursor: 'pointer',
                              transition: '0.25s'
                            }}
                            onClick={() => setCurrentHeroIndex(idx)}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        className="hero-nav-btn"
                        aria-label="Next slide"
                        onClick={() => setCurrentHeroIndex(prev => (prev + 1) % heroAnimes.length)}
                      >
                        <ChevronRight size={16} />
                      </button>
                    </div>
                  </div>
                )}

                {/* Horizontal Scrollable Genre Quick-Jump Bar */}
                <div className="genre-bar-wrapper" aria-label="Quick genre filters">
                  <button
                    type="button"
                    className="genre-bar-arrow"
                    aria-label="Scroll genres left"
                    onClick={() => genreScrollRef.current?.scrollBy({ left: -300, behavior: 'smooth' })}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <div ref={genreScrollRef} className="genre-bar-scroll">
                    {['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Horror', 'Mecha', 'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller', 'Music'].map(g => (
                      <button
                        key={g}
                        type="button"
                        className="genre-pill-btn"
                        onClick={() => handleGenreQuickJump(g)}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="genre-bar-arrow"
                    aria-label="Scroll genres right"
                    onClick={() => genreScrollRef.current?.scrollBy({ left: 300, behavior: 'smooth' })}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>

                {/* Continue Watching Strip */}
                {(() => {
                  const watchingItems = userLibrary.filter(item => (item.status || '').toLowerCase() === 'watching').slice(0, 12);
                  if (watchingItems.length === 0) return null;
                  return (
                    <section className="continue-watching-section">
                      <div className="section-head">
                        <h2 className="section-title">Continue Watching</h2>
                        <span
                          className="view-more"
                          onClick={() => { setUserLibraryStatusFilter('Watching'); setActiveTab('library'); }}
                          style={{ cursor: 'pointer' }}
                        >
                          Open Library ({watchingItems.length}) <ArrowDownWideNarrow size={14} />
                        </span>
                      </div>
                      <div className="continue-watching-grid">
                        {watchingItems.map((item, idx) => {
                          const totalEps = item.total_episodes && item.total_episodes > 0 ? item.total_episodes : null;
                          const watched = item.episodes_watched || 0;
                          const pct = totalEps ? Math.min(100, Math.round((watched / totalEps) * 100)) : 0;
                          const nextEp = totalEps ? Math.min(Math.max(1, watched + 1), totalEps) : Math.max(1, watched + 1);
                          return (
                            <div key={item.mal_id || idx} className="cw-card" onClick={() => setSelectedAnime(item)}>
                              <div className="cw-poster">
                                {item.cover_url ? (
                                  <img src={resolveMediaUrl(item.cover_url)} alt={item.title} loading="lazy" />
                                ) : (
                                  <div className="anime-card-placeholder"><ImageIcon size={32} /></div>
                                )}
                                <div className="cw-top-bar">
                                  <span className="cw-ep-badge">Ep {watched} / {totalEps || '?'}</span>
                                  <button
                                    type="button"
                                    className="cw-dismiss-btn"
                                    title="Move to On-Hold"
                                    aria-label={`Move ${item.title} to On-Hold`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDismissWatching(item);
                                    }}
                                  >
                                    <X size={13} />
                                  </button>
                                </div>
                                <div
                                  className="cw-play-overlay"
                                  title="View anime details"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedAnime(item);
                                  }}
                                >
                                  <div className="hover-play-btn">
                                    <Play size={22} fill="white" color="white" />
                                  </div>
                                </div>
                                <div className="cw-progress-track">
                                  <div className="cw-progress-fill" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                              <div className="cw-footer">
                                <h3 className="card-title" title={item.title}>{item.title}</h3>
                                <div className="cw-actions">
                                  <button
                                    type="button"
                                    className="cw-resume-btn"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      playEpisode(item.title, item.title_original || null, nextEp, item.mal_id);
                                    }}
                                  >
                                    <Play size={11} fill="currentColor" /> Resume Ep {nextEp}
                                  </button>
                                  <button
                                    type="button"
                                    className="cw-plus-btn"
                                    title="Mark next episode watched"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      quickAddEpisode(item.mal_id, watched, totalEps);
                                    }}
                                  >
                                    +1
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })()}

                <div className="home-content-sidebar-layout">
                  <div className="home-main-column">
                    {categories.filter(cat => ['Recently Updated', 'Upcoming Anime', 'New Release', 'Just Completed'].includes(cat.category)).map((cat, idx) => (
                      <section key={`cat-${idx}`} className="category-section">
                        <div className="section-head">
                          <h2 className="section-title">{cat.category}</h2>
                          <span className="view-more" onClick={() => setActiveTab('search')} style={{ cursor: 'pointer' }}>View more <ArrowDownWideNarrow size={14} /></span>
                        </div>
                        <div className="anime-grid">
                          {cat.anime.slice(0, 12).map((anime: any, aIdx: number) => (
                            <div key={aIdx} className="anikoto-card" onClick={() => setSelectedAnime(anime)}>
                              <div className="poster-container">
                                {anime.cover_url ? (
                                  <img src={resolveMediaUrl(anime.cover_url)} alt={anime.title} loading="lazy" />
                                ) : (
                                  <div className="anime-card-placeholder">
                                    <ImageIcon size={32} />
                                  </div>
                                )}
                                <div className="ep-status-overlay">
                                  <span className="ep-sub"><Type size={10} style={{ marginRight: '2px' }} />{anime.episodes || '?'}</span>
                                  <span className="ep-dub"><Tv size={10} style={{ marginRight: '2px' }} />HD</span>
                                </div>
                                <div className="poster-hover-details">
                                  <h4 className="hover-title">{anime.title}</h4>
                                  <div className="hover-meta">
                                    <span>{anime.year || '?'}</span>
                                    <span>•</span>
                                    <span>{anime.episodes ? `${anime.episodes} EPS` : '? EPS'}</span>
                                  </div>
                                  <div className="hover-play-btn">
                                    <Play size={24} fill="white" color="white" />
                                  </div>
                                </div>
                              </div>
                              <div className="card-info">
                                <h3 className="card-title" title={anime.title}>{anime.title}</h3>
                              </div>
                            </div>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>

                  {/* Banner-Backed Ranked SideList Rail */}
                  <aside className="home-sidebar-column">
                    <div className="sidelist-panel">
                      <div className="sidelist-header">
                        <h2 className="sidelist-title"><Flame size={17} color="var(--accent-secondary)" /> Top Ranked</h2>
                        <div className="widget-tabs">
                          <span className={`tab ${topAnimeTab === 'Day' ? 'active' : ''}`} onClick={() => setTopAnimeTab('Day')}>Day</span>
                          <span className={`tab ${topAnimeTab === 'Week' ? 'active' : ''}`} onClick={() => setTopAnimeTab('Week')}>Week</span>
                          <span className={`tab ${topAnimeTab === 'Month' ? 'active' : ''}`} onClick={() => setTopAnimeTab('Month')}>Month</span>
                        </div>
                      </div>
                      <div className="sidelist-list">
                        {(categories[topAnimeTab === 'Day' ? 0 : topAnimeTab === 'Week' ? 1 : 2]?.anime || []).slice(0, 10).map((anime: any, idx: number) => (
                          <div key={`side-top-${idx}`} className="sidelist-card" onClick={() => setSelectedAnime(anime)}>
                            {(anime.banner_url || anime.cover_url) && (
                              <div
                                className="sidelist-banner-bg"
                                style={{ backgroundImage: `url(${anime.banner_url || resolveMediaUrl(anime.cover_url)})` }}
                              />
                            )}
                            <div className="sidelist-gradient" />
                            <span className={`sidelist-rank ${idx < 3 ? 'top-3' : ''}`}>{idx + 1}</span>
                            {anime.cover_url ? (
                              <img src={resolveMediaUrl(anime.cover_url)} alt={anime.title} className="sidelist-cover" loading="lazy" />
                            ) : (
                              <div className="sidelist-cover anime-card-placeholder"><ImageIcon size={18} /></div>
                            )}
                            <div className="sidelist-info">
                              <div className="sidelist-card-title" title={anime.title}>{anime.title}</div>
                              <div className="sidelist-meta">
                                {anime.score > 0 && <span style={{ color: '#FBBF24', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}><Star size={11} fill="#FBBF24" /> {anime.score.toFixed(1)}</span>}
                                <span>{anime.episodes ? `${anime.episodes} EP` : '? EP'}</span>
                                {anime.year && <span>{anime.year}</span>}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {(() => {
                      const secondaryList = categories.find(c => c.category === 'Just Completed') || categories.find(c => c.category === 'Upcoming Anime');
                      if (!secondaryList || !secondaryList.anime?.length) return null;
                      return (
                        <div className="sidelist-panel">
                          <div className="sidelist-header">
                            <h2 className="sidelist-title"><Sparkles size={16} color="var(--accent-primary)" /> {secondaryList.category}</h2>
                            <span className="view-more" style={{ cursor: 'pointer', fontSize: '0.78rem' }} onClick={() => setActiveTab('search')}>More →</span>
                          </div>
                          <div className="sidelist-list">
                            {secondaryList.anime.slice(0, 6).map((anime: any, idx: number) => (
                              <div key={`side-sec-${idx}`} className="sidelist-card" onClick={() => setSelectedAnime(anime)}>
                                {(anime.banner_url || anime.cover_url) && (
                                  <div
                                    className="sidelist-banner-bg"
                                    style={{ backgroundImage: `url(${anime.banner_url || resolveMediaUrl(anime.cover_url)})` }}
                                  />
                                )}
                                <div className="sidelist-gradient" />
                                <span className={`sidelist-rank ${idx < 3 ? 'top-3' : ''}`}>{idx + 1}</span>
                                {anime.cover_url ? (
                                  <img src={resolveMediaUrl(anime.cover_url)} alt={anime.title} className="sidelist-cover" loading="lazy" />
                                ) : (
                                  <div className="sidelist-cover anime-card-placeholder"><ImageIcon size={18} /></div>
                                )}
                                <div className="sidelist-info">
                                  <div className="sidelist-card-title" title={anime.title}>{anime.title}</div>
                                  <div className="sidelist-meta">
                                    {anime.score > 0 && <span style={{ color: '#FBBF24', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}><Star size={11} fill="#FBBF24" /> {anime.score.toFixed(1)}</span>}
                                    <span>{anime.episodes ? `${anime.episodes} EP` : '? EP'}</span>
                                    {anime.year && <span>{anime.year}</span>}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </aside>
                </div>
              </>
            )}
          </>
        )}

        <Suspense fallback={<div className="loader-container"><div className="spinner"></div></div>}>
          {activeTab === 'discover' && (
            <DiscoverView
              userLibraryCount={userLibrary.length}
              useLibraryAsRef={useLibraryAsRef}
              setUseLibraryAsRef={setUseLibraryAsRef}
              seedChips={seedChips}
              newAnchorInput={newAnchorInput}
              setNewAnchorInput={setNewAnchorInput}
              seedSuggestions={seedSuggestions}
              showSeedSuggestions={showSeedSuggestions}
              setShowSeedSuggestions={setShowSeedSuggestions}
              seedInputContainerRef={seedInputContainerRef}
              addSeedChip={addSeedChip}
              toggleSeedChipSign={toggleSeedChipSign}
              removeSeedChip={removeSeedChip}
              preference={preference}
              setPreference={setPreference}
              plotPreference={plotPreference}
              setPlotPreference={setPlotPreference}
              audioPreference={audioPreference}
              setAudioPreference={setAudioPreference}
              togglePromptChip={togglePromptChip}
              eraSelection={eraSelection}
              setEraSelection={setEraSelection}
              customEraInput={customEraInput}
              setCustomEraInput={setCustomEraInput}
              numRecommendations={numRecommendations}
              setNumRecommendations={setNumRecommendations}
              visualWeight={visualWeight}
              setVisualWeight={setVisualWeight}
              plotWeight={plotWeight}
              setPlotWeight={setPlotWeight}
              audioWeight={audioWeight}
              setAudioWeight={setAudioWeight}
              diversityLambda={diversityLambda}
              setDiversityLambda={setDiversityLambda}
              negativeAnimeInput={negativeAnimeInput}
              setNegativeAnimeInput={setNegativeAnimeInput}
              showTuningDrawer={showTuningDrawer}
              setShowTuningDrawer={setShowTuningDrawer}
              exclusionMode={exclusionMode}
              setExclusionMode={setExclusionMode}
              minScoreFilter={minScoreFilter}
              setMinScoreFilter={setMinScoreFilter}
              formatFilter={formatFilter}
              setFormatFilter={setFormatFilter}
              genresExcludeInput={genresExcludeInput}
              setGenresExcludeInput={setGenresExcludeInput}
              genresIncludeInput={genresIncludeInput}
              setGenresIncludeInput={setGenresIncludeInput}
              consoleExpanded={consoleExpanded}
              setConsoleExpanded={setConsoleExpanded}
              discoverLoading={discoverLoading}
              results={results}
              setResults={setResults}
              error={error}
              customPresets={customPresets}
              onSerendipityRoll={handleSerendipityRoll}
              onSaveCurrentSetup={handleSaveCurrentSetup}
              onApplyPreset={handleApplyPreset}
              onApplyCustomPreset={handleApplyCustomPreset}
              onDeleteCustomPreset={handleDeleteCustomPreset}
              onResetWeights={resetWeightsToDefault}
              onSubmitDiscover={handleDiscoverSubmit}
              onSelectAnime={setSelectedAnime}
              onPlayVideo={playVideo}
              onAddToLibrary={addToLibrary}
              onSeedAsAnchor={seedAsAnchor}
              showSavePresetModal={showSavePresetModal}
              setShowSavePresetModal={setShowSavePresetModal}
              presetNameInput={presetNameInput}
              setPresetNameInput={setPresetNameInput}
              onConfirmSavePreset={handleConfirmSavePreset}
            />
          )}

          {activeTab === 'library' && (
            <LibraryView
              userName={userName}
              userLibrary={userLibrary}
              userLibraryLoading={userLibraryLoading}
              userLibraryStatusFilter={userLibraryStatusFilter}
              setUserLibraryStatusFilter={setUserLibraryStatusFilter}
              libraryPage={libraryPage}
              setLibraryPage={setLibraryPage}
              itemsPerPage={LIBRARY_ITEMS_PER_PAGE}
              librarySearch={librarySearch}
              setLibrarySearch={setLibrarySearch}
              libraryGenre={libraryGenre}
              setLibraryGenre={setLibraryGenre}
              libraryStudio={libraryStudio}
              setLibraryStudio={setLibraryStudio}
              librarySort={librarySort}
              setLibrarySort={setLibrarySort}
              libraryViewMode={libraryViewMode}
              setLibraryViewMode={setLibraryViewMode}
              librarySeason={librarySeason}
              setLibrarySeason={setLibrarySeason}
              libraryYear={libraryYear}
              setLibraryYear={setLibraryYear}
              libraryScore={libraryScore}
              setLibraryScore={setLibraryScore}
              libraryScoreCondition={libraryScoreCondition}
              setLibraryScoreCondition={setLibraryScoreCondition}
              libraryFavoritesOnly={libraryFavoritesOnly}
              setLibraryFavoritesOnly={setLibraryFavoritesOnly}
              isBatchMode={isBatchMode}
              setIsBatchMode={setIsBatchMode}
              selectedMalIds={selectedMalIds}
              setSelectedMalIds={setSelectedMalIds}
              showImportModal={showImportModal}
              setShowImportModal={setShowImportModal}
              importFile={importFile}
              setImportFile={setImportFile}
              isDragging={isDragging}
              fileInputRef={fileInputRef}
              hasOpenModal={hasOpenModal}
              onCalculateUnique={calculateUniqueAnime}
              onShowStats={() => setShowStatsModal(true)}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onImportChange={handleImportChange}
              onProcessImport={processImport}
              onSelectAnime={setSelectedAnime}
              onQuickAddEpisode={quickAddEpisode}
              onToggleFavorite={toggleFavorite}
              onPlayEpisode={playEpisode}
              onBatchAction={handleBatchAction}
            />
          )}

          {activeTab === 'search' && (
            <SearchView
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              searchGenres={searchGenres}
              setSearchGenres={setSearchGenres}
              searchSeason={searchSeason}
              setSearchSeason={setSearchSeason}
              searchYear={searchYear}
              setSearchYear={setSearchYear}
              searchFormat={searchFormat}
              setSearchFormat={setSearchFormat}
              searchStatus={searchStatus}
              setSearchStatus={setSearchStatus}
              searchStudio={searchStudio}
              setSearchStudio={setSearchStudio}
              searchSort={searchSort}
              setSearchSort={setSearchSort}
              searchResults={searchResults}
              searchLoading={searchLoading}
              searchPage={searchPage}
              hasMoreSearch={hasMoreSearch}
              safeMode={safeMode}
              onExecuteSearch={executeSearch}
              onRemoveSearchFilter={removeSearchFilter}
              onClearSearchDebounce={() => {
                if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
              }}
              onSelectAnime={setSelectedAnime}
            />
          )}

          {selectedAnime && (
            <AnimeDetailModal
              selectedAnime={selectedAnime}
              dynamicEpisodes={dynamicEpisodes}
              modalRecommendations={modalRecommendations}
              userLibrary={userLibrary}
              setUserLibrary={setUserLibrary}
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
              onAddToLibrary={addToLibrary}
              onToggleFavorite={toggleFavorite}
              onUpdateLibraryItem={updateLibraryItem}
              onDeleteLibraryItem={deleteLibraryItem}
              canSecretStash={Boolean(getVaultBridge() && vaultStatus.configured)}
              onSecretStash={handleSecretStash}
            />
          )}

          {showStatsModal && (
            <StatsModal
              userLibrary={userLibrary}
              libraryInsights={libraryInsights}
              theme={theme}
              onClose={() => setShowStatsModal(false)}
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
              onToast={(msg) => {
                setToastMessage(msg);
                setTimeout(() => setToastMessage(null), 3000);
              }}
            />
          )}
        </Suspense>
      </main>

      {/* Command Palette (Ctrl+K / /) */}
      <CommandPalette
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        userLibrary={userLibrary}
        safeMode={safeMode}
        onSelectAnime={setSelectedAnime}
        onNavigate={setActiveTab}
        onOpenStats={() => setShowStatsModal(true)}
        onOpenThemes={() => setShowThemeModal(true)}
        onToggleSafeMode={toggleSafeMode}
        onTriggerOta={triggerOtaSync}
        onRandomAnime={handleRandomAnime}
        onSearchCatalog={(q) => {
          setSearchQuery(q);
          setActiveTab('search');
          executeSearch(1, true, q);
        }}
        desktopEntrySupported={Boolean(desktopEntry?.supported)}
        desktopEntryInstalled={Boolean(desktopEntry?.installed)}
        onToggleDesktopEntry={toggleDesktopEntry}
      />

      {/* Unique Anime Pop Up */}
      {showUniqueModal && (
        <div className="modal-overlay" onClick={() => setShowUniqueModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px', textAlign: 'center', padding: '32px', aspectRatio: 'auto', overflow: 'visible' }}>
            <div style={{ marginBottom: '16px', color: 'var(--accent-primary)', display: 'flex', justifyContent: 'center' }}>
              <MonitorPlay size={48} />
            </div>
            <h2 style={{ marginBottom: '12px', fontSize: '1.5rem', color: 'white' }}>Unique Watch Stats</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '12px', lineHeight: '1.5' }}>
              You have completed exactly <strong style={{ color: 'white', fontSize: '1.2rem' }}>{uniqueCount}</strong> unique TV series, carefully excluding all sequels and spin-offs!
            </p>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: '1.5' }}>
              You have also watched <strong style={{ color: 'white', fontSize: '1.2rem' }}>{moviesCount}</strong> total movies.
            </p>
            <button className="btn-primary" onClick={() => setShowUniqueModal(false)} style={{ width: '100%', justifyContent: 'center' }}>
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
