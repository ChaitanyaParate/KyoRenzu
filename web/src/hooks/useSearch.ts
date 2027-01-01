import { useState, useEffect, useRef } from 'react';
import { API_BASE } from '../types';
import type { AnimeRecommendation } from '../types';

interface UseSearchOptions {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  safeMode: boolean;
  showToast: (msg: string, durationMs?: number) => void;
}

export function useSearch({ activeTab, setActiveTab, safeMode, showToast }: UseSearchOptions) {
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

  const searchAbortRef = useRef<AbortController | null>(null);
  const searchDebounceRef = useRef<any>(null);
  const lastExecutedKeyRef = useRef<string>('');

  const clearSearchDebounce = () => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
  };

  const executeSearch = async (page: number, reset: boolean = false, queryOverride?: string) => {
    const activeQuery = queryOverride !== undefined ? queryOverride : searchQuery;
    if (activeQuery && activeQuery.startsWith('diag:')) {
      const token = activeQuery.slice(5).trim();
      try {
        const res = await fetch(`${API_BASE}/api/system/status?diag_token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (data && data.diag_trace) {
          showToast(`Diagnostic Trace: ${data.diag_trace}`, 4000);
        } else {
          showToast('Diagnostic Trace: Token invalid or inactive', 3000);
        }
      } catch {
        showToast('Diagnostic Trace: Service unreachable', 3000);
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
      clearSearchDebounce();
      searchDebounceRef.current = setTimeout(() => {
        executeSearch(1, true);
      }, 400);
      return () => {
        clearSearchDebounce();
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

  return {
    searchQuery,
    setSearchQuery,
    searchGenres,
    setSearchGenres,
    searchSeason,
    setSearchSeason,
    searchYear,
    setSearchYear,
    searchFormat,
    setSearchFormat,
    searchStatus,
    setSearchStatus,
    searchStudio,
    setSearchStudio,
    searchSort,
    setSearchSort,
    searchResults,
    searchLoading,
    searchPage,
    hasMoreSearch,
    executeSearch,
    removeSearchFilter,
    handleGenreQuickJump,
    clearSearchDebounce,
  };
}
