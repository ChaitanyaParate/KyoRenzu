import { useState, useEffect, useRef } from 'react';
import { API_BASE } from '../types';

interface UseLibraryOptions {
  systemState?: string;
  activeTab: string;
  showCommandPalette: boolean;
  selectedAnime: any | null;
  setSelectedAnime: React.Dispatch<React.SetStateAction<any | null>>;
  dynamicEpisodes: number | null;
  showToast: (msg: string, durationMs?: number) => void;
  setErrorMessage: (msg: string | null) => void;
}

export function useLibrary({
  systemState,
  activeTab,
  showCommandPalette,
  selectedAnime,
  setSelectedAnime,
  dynamicEpisodes,
  showToast,
  setErrorMessage,
}: UseLibraryOptions) {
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

  const [importFile, setImportFile] = useState<File | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showUniqueModal, setShowUniqueModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [uniqueCount, setUniqueCount] = useState(0);
  const [moviesCount, setMoviesCount] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      debounceTimers.current.forEach(timer => clearTimeout(timer));
    };
  }, []);

  useEffect(() => {
    setLibraryPage(1);
  }, [userLibraryStatusFilter, librarySearch, libraryGenre, libraryStudio, librarySeason, libraryYear, libraryScore, libraryScoreCondition, libraryFavoritesOnly]);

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
    if ((systemState === 'ready' || activeTab === 'library' || activeTab === 'discover' || showCommandPalette) && userLibrary.length === 0) {
      fetchUserLibrary();
    }
  }, [systemState, activeTab, showCommandPalette]);

  useEffect(() => {
    if (showStatsModal) {
      fetchLibraryInsights();
    }
  }, [showStatsModal]);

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
        showToast(`Successfully imported ${data.imported} items!`, 3500);
        fetchUserLibrary();
      } else {
        setErrorMessage(`Import failed: ${data.detail || 'Unknown error'}`);
      }
    } catch (err) {
      setErrorMessage(`Error during import: ${err}`);
    } finally {
      setImportFile(null);
      setShowImportModal(false);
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

  const handleDismissWatching = (item: any) => {
    updateLibraryItem(item.mal_id, { status: 'On-Hold' });
    showToast(`Moved "${item.title}" to On-Hold`, 2500);
  };

  const handleScrobbleEpisode = async (mal_id: number, episode: number) => {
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
        showToast(`✓ Auto-scrobbled Episode ${episode}`, 3000);
      }
    } catch (err) {
      console.error('Auto-scrobble failed:', err);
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
      showToast(`🎉 Completed ${targetItem?.title || 'anime'}!`, 3500);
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
        showToast(`Updated ${data.affected} items successfully.`, 3000);
        setSelectedMalIds([]);
        fetchUserLibrary();
      } else {
        setErrorMessage(`Batch update failed: ${data.detail || 'Unknown error'}`);
      }
    } catch (err) {
      console.error('Batch update error:', err);
      setErrorMessage(`Batch update failed: ${err}`);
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
        showToast(`✓ Added "${anime.title || anime.title_english || 'anime'}" to ${status}`, 3000);
      }
    } catch (err) {
      console.error('Failed to add to library:', err);
    }
  };

  return {
    userLibrary,
    setUserLibrary,
    userLibraryLoading,
    userLibraryStatusFilter,
    setUserLibraryStatusFilter,
    libraryPage,
    setLibraryPage,
    LIBRARY_ITEMS_PER_PAGE,
    librarySearch,
    setLibrarySearch,
    libraryGenre,
    setLibraryGenre,
    libraryStudio,
    setLibraryStudio,
    librarySort,
    setLibrarySort,
    libraryViewMode,
    setLibraryViewMode,
    librarySeason,
    setLibrarySeason,
    libraryYear,
    setLibraryYear,
    libraryScore,
    setLibraryScore,
    libraryScoreCondition,
    setLibraryScoreCondition,
    libraryFavoritesOnly,
    setLibraryFavoritesOnly,
    isBatchMode,
    setIsBatchMode,
    selectedMalIds,
    setSelectedMalIds,
    libraryInsights,
    importFile,
    setImportFile,
    showImportModal,
    setShowImportModal,
    isDragging,
    showUniqueModal,
    setShowUniqueModal,
    showStatsModal,
    setShowStatsModal,
    uniqueCount,
    moviesCount,
    fileInputRef,
    fetchUserLibrary,
    calculateUniqueAnime,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleImportChange,
    processImport,
    updateLibraryItem,
    handleDismissWatching,
    handleScrobbleEpisode,
    quickAddEpisode,
    toggleFavorite,
    handleBatchAction,
    deleteLibraryItem,
    addToLibrary,
  };
}
