import { useEffect, useMemo } from 'react';
import {
  CheckSquare, BarChart2, Download, Upload, X, Star, LayoutGrid, List,
  Check, Image as ImageIcon, Sparkles, Play, Type, Search, Building2, Columns2
} from 'lucide-react';
import { API_BASE, fuzzyMatchTitle, resolveMediaUrl, getTasteBadgeTierClass, cleanSynopsis } from '../types';

const LIBRARY_STATUS_TABS = ['All', 'Watching', 'On-Hold', 'Planned', 'Dropped', 'Completed'] as const;

interface LibraryViewProps {
  userName: string;
  userLibrary: any[];
  userLibraryLoading: boolean;
  userLibraryStatusFilter: string;
  setUserLibraryStatusFilter: (s: string) => void;
  libraryPage: number;
  setLibraryPage: React.Dispatch<React.SetStateAction<number>>;
  itemsPerPage: number;
  librarySearch: string;
  setLibrarySearch: (s: string) => void;
  libraryGenre: string;
  setLibraryGenre: (g: string) => void;
  libraryStudio: string;
  setLibraryStudio: (s: string) => void;
  librarySort: string;
  setLibrarySort: (s: string) => void;
  libraryViewMode: 'list' | 'grid' | 'anichart';
  setLibraryViewMode: (m: 'list' | 'grid' | 'anichart') => void;
  librarySeason: string;
  setLibrarySeason: (s: string) => void;
  libraryYear: string;
  setLibraryYear: (y: string) => void;
  libraryScore: string;
  setLibraryScore: (s: string) => void;
  libraryScoreCondition: string;
  setLibraryScoreCondition: (c: string) => void;
  libraryFavoritesOnly: boolean;
  setLibraryFavoritesOnly: (f: boolean) => void;
  isBatchMode: boolean;
  setIsBatchMode: (b: boolean) => void;
  selectedMalIds: number[];
  setSelectedMalIds: React.Dispatch<React.SetStateAction<number[]>>;
  showImportModal: boolean;
  setShowImportModal: (v: boolean) => void;
  importFile: File | null;
  setImportFile: (f: File | null) => void;
  isDragging: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  hasOpenModal: boolean;
  onCalculateUnique: () => void;
  onShowStats: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onImportChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onProcessImport: (overwrite: boolean) => void;
  onSelectAnime: (item: any) => void;
  onQuickAddEpisode: (malId: number, currentWatched: number, totalEpisodes?: number | null) => void;
  onToggleFavorite: (malId: number, currentFav?: number) => void;
  onPlayEpisode: (title: string, altTitle: string | null, ep: number, malId?: number) => void;
  onBatchAction: (action: 'status' | 'delete' | 'favorite', value: any) => void;
}

export default function LibraryView({
  userName,
  userLibrary,
  userLibraryLoading,
  userLibraryStatusFilter,
  setUserLibraryStatusFilter,
  libraryPage,
  setLibraryPage,
  itemsPerPage,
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
  showImportModal,
  setShowImportModal,
  importFile,
  setImportFile,
  isDragging,
  fileInputRef,
  hasOpenModal,
  onCalculateUnique,
  onShowStats,
  onDragOver,
  onDragLeave,
  onDrop,
  onImportChange,
  onProcessImport,
  onSelectAnime,
  onQuickAddEpisode,
  onToggleFavorite,
  onPlayEpisode,
  onBatchAction,
}: LibraryViewProps) {
  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      All: userLibrary.length,
      Watching: 0,
      'On-Hold': 0,
      Planned: 0,
      Dropped: 0,
      Completed: 0,
    };
    for (const item of userLibrary) {
      const st = (item.status || '').toLowerCase().trim();
      if (st === 'watching') counts.Watching += 1;
      else if (st === 'on-hold') counts['On-Hold'] += 1;
      else if (st === 'plan to watch' || st === 'planned') counts.Planned += 1;
      else if (st === 'dropped') counts.Dropped += 1;
      else if (st === 'completed') counts.Completed += 1;
    }
    return counts;
  }, [userLibrary]);

  const tabItems = useMemo(() => {
    if (userLibraryStatusFilter === 'All') return userLibrary;
    const targetStatus = userLibraryStatusFilter.toLowerCase().trim();
    return userLibrary.filter(item => {
      const itemStatus = (item.status || '').toLowerCase().trim();
      if (itemStatus === targetStatus) return true;
      if (targetStatus === 'planned' && itemStatus === 'plan to watch') return true;
      return false;
    });
  }, [userLibrary, userLibraryStatusFilter]);

  const availableStudios = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of userLibrary) {
      const st = (item.studio || '').trim();
      if (st) counts.set(st, (counts.get(st) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 60)
      .map(([studio]) => studio);
  }, [userLibrary]);

  const filteredAndSorted = useMemo(() => {
    return tabItems
      .filter(item => !libraryFavoritesOnly || item.is_favorite === 1)
      .filter(item => {
        if (!librarySearch || !librarySearch.trim()) return true;
        const q = librarySearch.trim().toLowerCase();
        const matchTitle = fuzzyMatchTitle(q, item.title, item.title_english, item.title_japanese, item.anime_title);
        const matchGenre = item.genres && item.genres.toLowerCase().includes(q);
        const matchNotes = item.notes && item.notes.toLowerCase().includes(q);
        const matchStudio = item.studio && item.studio.toLowerCase().includes(q);
        const matchId = String(item.mal_id || '') === q;
        return matchTitle || matchGenre || matchNotes || matchStudio || matchId;
      })
      .filter(item => !libraryGenre || (item.genres && item.genres.includes(libraryGenre)))
      .filter(item => !libraryStudio || (item.studio && item.studio.toLowerCase().includes(libraryStudio.toLowerCase())))
      .filter(item => !librarySeason || (item.season && item.season === librarySeason))
      .filter(item => !libraryYear || (item.year && item.year.toString() === libraryYear))
      .filter(item => {
        if (!libraryScore) return true;
        if (!item.score) return false;
        const val = parseInt(libraryScore, 10);
        if (libraryScoreCondition === '>=') return item.score >= val;
        if (libraryScoreCondition === '<=') return item.score <= val;
        if (libraryScoreCondition === '=') return item.score === val;
        return true;
      })
      .sort((a, b) => {
        if (librarySort === 'taste_match_desc') return (b.taste_match_pct || 0) - (a.taste_match_pct || 0);
        if (librarySort === 'updated_desc') return (b.updated_at || 0) - (a.updated_at || 0);
        if (librarySort === 'user_score_desc') return (b.score || 0) - (a.score || 0);
        if (librarySort === 'global_score_desc') return (b.global_score || 0) - (a.global_score || 0);
        if (librarySort === 'progress_desc') return (b.episodes_watched || 0) - (a.episodes_watched || 0);

        const titleA = a.title_english || a.title || '';
        const titleB = b.title_english || b.title || '';

        if (librarySort === 'title_asc') return titleA.localeCompare(titleB);
        if (librarySort === 'title_desc') return titleB.localeCompare(titleA);

        return 0;
      });
  }, [
    tabItems,
    libraryFavoritesOnly,
    librarySearch,
    libraryGenre,
    libraryStudio,
    librarySeason,
    libraryYear,
    libraryScore,
    libraryScoreCondition,
    librarySort,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / itemsPerPage));
  const safeLibraryPage = Math.min(Math.max(1, libraryPage), totalPages);
  const startIdx = filteredAndSorted.length === 0 ? 0 : (safeLibraryPage - 1) * itemsPerPage + 1;
  const endIdx = Math.min(filteredAndSorted.length, safeLibraryPage * itemsPerPage);
  const pagedItems = filteredAndSorted.slice((safeLibraryPage - 1) * itemsPerPage, safeLibraryPage * itemsPerPage);

  // Power-user keyboard pagination: Left / Right arrows when no input/modal has focus
  useEffect(() => {
    const handlePageKey = (e: KeyboardEvent) => {
      if (hasOpenModal || e.ctrlKey || e.metaKey || e.altKey) return;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        if (safeLibraryPage > 1) {
          e.preventDefault();
          setLibraryPage(Math.max(1, safeLibraryPage - 1));
        }
      } else if (e.key === 'ArrowRight') {
        if (safeLibraryPage < totalPages) {
          e.preventDefault();
          setLibraryPage(Math.min(totalPages, safeLibraryPage + 1));
        }
      }
    };
    window.addEventListener('keydown', handlePageKey);
    return () => window.removeEventListener('keydown', handlePageKey);
  }, [hasOpenModal, safeLibraryPage, totalPages, setLibraryPage]);

  const clearAllFilters = () => {
    setLibrarySearch('');
    setLibraryFavoritesOnly(false);
    setLibraryGenre('');
    setLibraryStudio('');
    setLibrarySeason('');
    setLibraryYear('');
    setLibraryScore('');
    setLibraryScoreCondition('>=');
    setLibrarySort('updated_desc');
    setLibraryPage(1);
  };

  const activeFilterChips: Array<{ id: string; label: string; onRemove: () => void }> = [];
  if (librarySearch.trim()) {
    activeFilterChips.push({
      id: 'search',
      label: `Search: "${librarySearch.trim()}"`,
      onRemove: () => { setLibrarySearch(''); setLibraryPage(1); },
    });
  }
  if (libraryFavoritesOnly) {
    activeFilterChips.push({
      id: 'fav',
      label: 'Favorites Only',
      onRemove: () => { setLibraryFavoritesOnly(false); setLibraryPage(1); },
    });
  }
  if (libraryGenre) {
    activeFilterChips.push({
      id: 'genre',
      label: `Genre: ${libraryGenre}`,
      onRemove: () => { setLibraryGenre(''); setLibraryPage(1); },
    });
  }
  if (libraryStudio) {
    activeFilterChips.push({
      id: 'studio',
      label: `Studio: ${libraryStudio}`,
      onRemove: () => { setLibraryStudio(''); setLibraryPage(1); },
    });
  }
  if (librarySeason) {
    activeFilterChips.push({
      id: 'season',
      label: `Season: ${librarySeason}`,
      onRemove: () => { setLibrarySeason(''); setLibraryPage(1); },
    });
  }
  if (libraryYear) {
    activeFilterChips.push({
      id: 'year',
      label: `Year: ${libraryYear}`,
      onRemove: () => { setLibraryYear(''); setLibraryPage(1); },
    });
  }
  if (libraryScore) {
    activeFilterChips.push({
      id: 'score',
      label: `Score ${libraryScoreCondition} ${libraryScore}`,
      onRemove: () => { setLibraryScore(''); setLibraryPage(1); },
    });
  }

  const renderPagination = () => {
    if (totalPages <= 1) return null;

    const pages: Array<number | string> = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      if (safeLibraryPage <= 4) {
        for (let i = 1; i <= 5; i++) pages.push(i);
        pages.push('...', totalPages - 1, totalPages);
      } else if (safeLibraryPage >= totalPages - 3) {
        pages.push(1, 2, '...');
        for (let i = totalPages - 4; i <= totalPages; i++) pages.push(i);
      } else {
        pages.push(1, 2, '...', safeLibraryPage - 1, safeLibraryPage, safeLibraryPage + 1, '...', totalPages - 1, totalPages);
      }
    }

    return (
      <div className="pagination-container" style={{ display: 'flex', justifyContent: 'center', marginTop: '20px', gap: '4px', background: 'var(--bg-card)', padding: '10px', borderRadius: '8px', width: 'fit-content', margin: '20px auto' }}>
        <button
          onClick={() => setLibraryPage(Math.max(1, safeLibraryPage - 1))}
          disabled={safeLibraryPage === 1}
          title="Previous page (←)"
          style={{ padding: '6px 12px', background: 'transparent', border: 'none', color: safeLibraryPage === 1 ? 'var(--text-muted)' : 'var(--text-primary)', cursor: safeLibraryPage === 1 ? 'not-allowed' : 'pointer' }}
        >‹</button>

        {pages.map((p, i) => (
          <button
            key={i}
            onClick={() => typeof p === 'number' && setLibraryPage(p)}
            disabled={p === '...'}
            style={{
              padding: '6px 12px',
              background: p === safeLibraryPage ? 'var(--accent-primary)' : 'transparent',
              color: p === safeLibraryPage ? 'white' : 'var(--text-primary)',
              border: 'none',
              borderRadius: '4px',
              cursor: p === '...' ? 'default' : 'pointer'
            }}
          >{p}</button>
        ))}

        <button
          onClick={() => setLibraryPage(Math.min(totalPages, safeLibraryPage + 1))}
          disabled={safeLibraryPage === totalPages}
          title="Next page (→)"
          style={{ padding: '6px 12px', background: 'transparent', border: 'none', color: safeLibraryPage === totalPages ? 'var(--text-muted)' : 'var(--text-primary)', cursor: safeLibraryPage === totalPages ? 'not-allowed' : 'pointer' }}
        >›</button>
      </div>
    );
  };

  return (
    <div className="user-library-page">
      {/* Profile Header */}
      <div className="profile-header">
        <div
          className="profile-avatar"
          style={{
            width: '96px',
            height: '96px',
            minWidth: '96px',
            minHeight: '96px',
            maxWidth: '96px',
            maxHeight: '96px',
            borderRadius: '50%',
            aspectRatio: '1 / 1',
            flexShrink: 0,
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'linear-gradient(135deg, rgba(0, 163, 255, 0.25) 0%, rgba(255, 42, 133, 0.25) 100%)',
            border: '2px solid var(--accent-primary)',
            boxShadow: '0 0 0 4px rgba(0, 163, 255, 0.15), 0 0 24px rgba(0, 163, 255, 0.35)',
          }}
        >
          <img
            src={`https://ui-avatars.com/api/?name=${encodeURIComponent(userName || 'Guest')}&background=00A3FF&color=fff&size=128&bold=true&rounded=true`}
            alt={userName || 'Guest'}
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              objectFit: 'cover',
              display: 'block'
            }}
          />
        </div>
        <div className="profile-info">
          <h1 className="profile-name">{userName || 'Guest'}</h1>
          <span className="profile-rank">
            {statusCounts.Completed < 10 ? 'Newbie' :
              statusCounts.Completed < 50 ? 'Casual Watcher' :
              statusCounts.Completed < 150 ? 'Otaku' :
              statusCounts.Completed < 300 ? 'Anime Sage' : 'Anime God'}
          </span>

          <div className="profile-stats">
            <div className="stat"><span>Mana</span> <strong>{userLibrary.reduce((acc, item) => (item.status === 'Watching' || item.status === 'Completed') ? acc + (item.episodes_watched || 0) : acc, 0)}</strong></div>
            <div className="stat"><span>Join date</span> <strong>Jun 14, 2026</strong></div>
            <div className="stat"><span>Watch list</span> <strong>{userLibrary.length}</strong></div>
            <div className="stat" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span>Completed Anime</span>
              <strong>{statusCounts.Completed}</strong>
              <button onClick={onCalculateUnique} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', color: 'var(--text-secondary)', fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px', cursor: 'pointer' }}>Unique</button>
            </div>
          </div>
        </div>

        <div className="profile-actions" style={{ marginLeft: 'auto', display: 'flex', gap: '12px', alignItems: 'center' }}>
          <button
            className={`btn-secondary ${isBatchMode ? 'active' : ''}`}
            onClick={() => {
              setIsBatchMode(!isBatchMode);
              if (isBatchMode) setSelectedMalIds([]);
            }}
            style={isBatchMode ? { background: 'rgba(0, 163, 255, 0.22)', borderColor: 'var(--accent-primary)', color: 'white' } : {}}
          >
            <CheckSquare size={16} style={{ marginRight: '6px' }} /> {isBatchMode ? 'Exit Batch' : 'Batch Edit'}
          </button>
          <button className="btn-secondary" onClick={onShowStats}>
            <BarChart2 size={16} style={{ marginRight: '6px' }} /> View Stats
          </button>
          <button className="btn-secondary" onClick={() => window.location.href = `${API_BASE}/api/library/export?format=csv`}>
            <Download size={16} style={{ marginRight: '6px' }} /> Export CSV
          </button>
          <button className="btn-secondary" onClick={() => window.location.href = `${API_BASE}/api/library/export?format=xml`}>
            <Download size={16} style={{ marginRight: '6px' }} /> Export XML
          </button>
          <button className="btn-primary" onClick={() => setShowImportModal(true)}>
            <Upload size={16} style={{ marginRight: '6px' }} /> Import
          </button>
          <input type="file" accept=".xml,.csv" style={{ display: 'none' }} ref={fileInputRef} onChange={onImportChange} />
        </div>
      </div>

      {/* Import Modal */}
      {showImportModal && (
        <div className="import-modal-overlay">
          <div className="import-modal-card">
            <button className="import-modal-close" onClick={() => { setShowImportModal(false); setImportFile(null); }}>
              <X size={20} />
            </button>

            <h2 style={{ marginBottom: '8px', color: 'white', fontSize: '1.5rem' }}>Import Library</h2>
            <p style={{ color: 'var(--text-secondary)' }}>Restore your library from MyAnimeList XML or KyōRenzu CSV.</p>

            {!importFile ? (
              <div
                className={`import-dropzone ${isDragging ? 'active' : ''}`}
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onDrop={onDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="import-icon" size={48} />
                <h3 style={{ color: 'white', marginBottom: '8px' }}>Click or drag file to this area</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Supports .xml and .csv files</p>
              </div>
            ) : (
              <div className="import-confirm-box">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', marginBottom: '16px' }}>
                  <div style={{ background: 'var(--accent-primary)', padding: '8px', borderRadius: '8px' }}>
                    <Upload size={24} color="white" />
                  </div>
                  <div style={{ textAlign: 'left' }}>
                    <div style={{ color: 'white', fontWeight: 'bold' }}>{importFile.name}</div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Ready to import</div>
                  </div>
                </div>

                <p style={{ marginBottom: '24px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  Would you like to overwrite your existing library, or merge these items?
                </p>
                <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
                  <button className="btn-secondary" style={{ flex: 1 }} onClick={() => setImportFile(null)}>Change File</button>
                  <button className="btn-primary" style={{ flex: 1 }} onClick={() => onProcessImport(false)}>Merge</button>
                  <button className="btn-primary" style={{ background: '#ef4444', flex: 1 }} onClick={() => onProcessImport(true)}>Overwrite</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Status Tabs with Live Count Pills */}
      <div className="library-tabs">
        {LIBRARY_STATUS_TABS.map(status => (
          <button
            key={status}
            className={`library-tab ${userLibraryStatusFilter === status ? 'active' : ''}`}
            onClick={() => {
              setUserLibraryStatusFilter(status);
              setLibraryPage(1);
            }}
          >
            <span>{status}</span>
            <span className="library-tab-count">{statusCounts[status] ?? 0}</span>
          </button>
        ))}
      </div>

      {/* Tightened Filter Bar */}
      <div className="library-filters">
        <div className="library-search-box">
          <Search size={15} className="library-search-icon" />
          <input
            type="text"
            placeholder="Search title, genre, notes..."
            className="filter-input library-search-input"
            value={librarySearch}
            onChange={e => {
              setLibrarySearch(e.target.value);
              setLibraryPage(1);
            }}
          />
          {librarySearch && (
            <button
              type="button"
              className="library-search-clear"
              onClick={() => {
                setLibrarySearch('');
                setLibraryPage(1);
              }}
              aria-label="Clear library search"
              title="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <button
          className={`filter-btn ${libraryFavoritesOnly ? 'active' : ''}`}
          style={libraryFavoritesOnly ? { background: 'rgba(255, 45, 149, 0.22)', borderColor: '#FF2D95', color: '#FF2D95' } : {}}
          onClick={() => {
            setLibraryFavoritesOnly(!libraryFavoritesOnly);
            setLibraryPage(1);
          }}
        >
          <Star size={14} fill={libraryFavoritesOnly ? '#FF2D95' : 'none'} style={{ marginRight: '5px' }} />
          Favorites
        </button>

        <select
          className="filter-select"
          value={libraryGenre}
          onChange={e => {
            setLibraryGenre(e.target.value);
            setLibraryPage(1);
          }}
        >
          <option value="">All Genres</option>
          <option value="Action">Action</option>
          <option value="Adventure">Adventure</option>
          <option value="Comedy">Comedy</option>
          <option value="Drama">Drama</option>
          <option value="Fantasy">Fantasy</option>
          <option value="Horror">Horror</option>
          <option value="Mecha">Mecha</option>
          <option value="Mystery">Mystery</option>
          <option value="Romance">Romance</option>
          <option value="Sci-Fi">Sci-Fi</option>
          <option value="Slice of Life">Slice of Life</option>
          <option value="Sports">Sports</option>
          <option value="Supernatural">Supernatural</option>
          <option value="Thriller">Thriller</option>
        </select>

        {availableStudios.length > 0 && (
          <select
            className="filter-select"
            value={libraryStudio}
            onChange={e => {
              setLibraryStudio(e.target.value);
              setLibraryPage(1);
            }}
            title="Filter by animation studio"
          >
            <option value="">All Studios</option>
            {availableStudios.map(st => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
        )}

        <select
          className="filter-select"
          value={librarySeason}
          onChange={e => {
            setLibrarySeason(e.target.value);
            setLibraryPage(1);
          }}
        >
          <option value="">All Seasons</option>
          <option value="Winter">Winter</option>
          <option value="Spring">Spring</option>
          <option value="Summer">Summer</option>
          <option value="Fall">Fall</option>
        </select>

        <select
          className="filter-select"
          value={libraryYear}
          onChange={e => {
            setLibraryYear(e.target.value);
            setLibraryPage(1);
          }}
        >
          <option value="">All Years</option>
          {Array.from({ length: 30 }, (_, i) => new Date().getFullYear() - i).map(year => (
            <option key={year} value={year}>{year}</option>
          ))}
        </select>

        <div style={{ display: 'flex', alignItems: 'center' }}>
          <select
            className="filter-select"
            style={{ borderRight: 'none', borderTopRightRadius: 0, borderBottomRightRadius: 0, paddingRight: '6px', paddingLeft: '8px' }}
            value={libraryScoreCondition}
            onChange={e => {
              setLibraryScoreCondition(e.target.value);
              setLibraryPage(1);
            }}
          >
            <option value=">=">≥</option>
            <option value="<=">≤</option>
            <option value="=">=</option>
          </select>
          <input
            type="number"
            className="filter-select"
            style={{ borderTopLeftRadius: 0, borderBottomLeftRadius: 0, width: '74px', paddingLeft: '8px', paddingRight: '8px' }}
            placeholder="Score"
            min="0" max="10"
            value={libraryScore}
            onChange={e => {
              setLibraryScore(e.target.value);
              setLibraryPage(1);
            }}
          />
        </div>

        <select
          className="filter-select"
          value={librarySort}
          onChange={e => {
            setLibrarySort(e.target.value);
            setLibraryPage(1);
          }}
        >
          <option value="updated_desc">Recently Updated</option>
          <option value="taste_match_desc">✨ AI Taste Match %</option>
          <option value="user_score_desc">My Score (High - Low)</option>
          <option value="global_score_desc">Global Score (High - Low)</option>
          <option value="progress_desc">Episodes Watched</option>
          <option value="title_asc">Title (A-Z)</option>
          <option value="title_desc">Title (Z-A)</option>
        </select>

        <button className="filter-btn filter-clear-btn" onClick={clearAllFilters}>Clear Filters</button>

        <div className="view-toggle">
          <button className={`view-toggle-btn ${libraryViewMode === 'grid' ? 'active' : ''}`} onClick={() => setLibraryViewMode('grid')} title="Grid View"><LayoutGrid size={16} /></button>
          <button className={`view-toggle-btn ${libraryViewMode === 'list' ? 'active' : ''}`} onClick={() => setLibraryViewMode('list')} title="List View"><List size={16} /></button>
          <button className={`view-toggle-btn ${libraryViewMode === 'anichart' ? 'active' : ''}`} onClick={() => setLibraryViewMode('anichart')} title="Detailed AniChart View"><Columns2 size={16} /></button>
        </div>
      </div>

      {/* Live Result Counter + Removable Active-Filter Chips */}
      <div className="library-filter-summary">
        <div className="library-result-count">
          {filteredAndSorted.length === 0 ? (
            <span>Showing <strong>0</strong> of <strong>{tabItems.length}</strong></span>
          ) : (
            <span>
              Showing <strong>{startIdx}–{endIdx}</strong> of <strong>{filteredAndSorted.length}</strong>
              {filteredAndSorted.length !== tabItems.length && (
                <span className="library-filtered-from"> (filtered from {tabItems.length})</span>
              )}
            </span>
          )}
          {totalPages > 1 && (
            <span className="library-page-hint">Page {safeLibraryPage}/{totalPages} • Use ← / →</span>
          )}
        </div>

        {activeFilterChips.length > 0 && (
          <div className="active-filter-chips">
            {activeFilterChips.map(chip => (
              <button
                key={chip.id}
                type="button"
                className="active-filter-chip"
                onClick={chip.onRemove}
                title={`Remove ${chip.label} filter`}
              >
                <span>{chip.label}</span>
                <X size={12} />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* View Mode Rendering */}
      {userLibraryLoading ? (
        <div className="loader-container"><div className="spinner"></div></div>
      ) : (
        <>
          <div className={libraryViewMode === 'list' ? 'library-list' : libraryViewMode === 'anichart' ? 'anichart-grid' : 'anime-grid'} style={libraryViewMode === 'grid' ? { padding: '16px' } : {}}>
            {pagedItems.map((item, idx) => {
              const totalEps = (item.total_episodes && item.total_episodes > 0) ? item.total_episodes : null;
              const isCompleted = item.status === 'Completed' || (totalEps !== null && (item.episodes_watched || 0) >= totalEps);
              const nextEp = totalEps
                ? Math.min(Math.max(1, (item.episodes_watched || 0) + 1), totalEps)
                : Math.max(1, (item.episodes_watched || 0) + 1);
              const progressPct = totalEps ? Math.min(100, Math.round(((item.episodes_watched || 0) / totalEps) * 100)) : 0;
              const isSelected = selectedMalIds.includes(item.mal_id);
              if (libraryViewMode === 'anichart') {
                return (
                  <div
                    key={item.mal_id || idx}
                    className={`anichart-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      if (isBatchMode) {
                        setSelectedMalIds(prev => prev.includes(item.mal_id) ? prev.filter(id => id !== item.mal_id) : [...prev, item.mal_id]);
                      } else {
                        onSelectAnime(item);
                      }
                    }}
                  >
                    <div className="anichart-poster">
                      {isBatchMode && (
                        <div
                          className={`library-card-checkbox ${isSelected ? 'selected' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMalIds(prev => prev.includes(item.mal_id) ? prev.filter(id => id !== item.mal_id) : [...prev, item.mal_id]);
                          }}
                        >
                          {isSelected && <Check size={14} color="white" />}
                        </div>
                      )}
                      {item.cover_url ? (
                        <img src={resolveMediaUrl(item.cover_url)} alt={item.title} loading="lazy" />
                      ) : (
                        <div className="anime-card-placeholder" style={{ height: '100%' }}>
                          <ImageIcon size={28} opacity={0.35} />
                        </div>
                      )}
                      {totalEps && (item.episodes_watched || 0) > 0 && (
                        <div className="card-progress-track">
                          <div className="card-progress-fill" style={{ width: `${progressPct}%` }} />
                        </div>
                      )}
                    </div>
                    <div className="anichart-body">
                      <div className="anichart-header">
                        <h3 className="anichart-title" title={item.title}>{item.title}</h3>
                        <button
                          className={`library-fav-btn ${item.is_favorite ? 'favorited' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(item.mal_id, item.is_favorite || 0);
                          }}
                          title={item.is_favorite ? 'Remove from favorites' : 'Mark as favorite'}
                        >
                          <Star size={13} fill={item.is_favorite ? '#FF2D95' : 'none'} color={item.is_favorite ? '#FF2D95' : 'currentColor'} />
                        </button>
                      </div>
                      <div className="anichart-submeta">
                        {item.studio && (
                          <span className="anichart-studio"><Building2 size={12} /> {item.studio}</span>
                        )}
                        <span>{item.status}</span>
                        <span>• {item.episodes_watched || 0} / {totalEps || '?'} EP</span>
                        {item.score > 0 && <span style={{ color: 'var(--accent-primary)', fontWeight: 700 }}>★ {item.score}</span>}
                        {item.taste_match_pct !== undefined && item.taste_match_pct > 0 && (
                          <span className={`taste-badge ${getTasteBadgeTierClass(item.taste_match_pct)}`}>
                            <Sparkles size={10} /> {item.taste_match_pct}%
                          </span>
                        )}
                      </div>
                      <p className="anichart-synopsis">{cleanSynopsis(item.synopsis)}</p>
                      {item.genres && (
                        <div className="anichart-genres">
                          {item.genres.split(',').slice(0, 4).map((g: string, gi: number) => (
                            <span key={gi} className="anichart-genre-pill">{g.trim()}</span>
                          ))}
                        </div>
                      )}
                      <div className="anichart-footer">
                        <button
                          className="library-play-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayEpisode(item.title, item.title_original || null, nextEp, item.mal_id);
                          }}
                        >
                          <Play size={11} fill="currentColor" /> Play Ep {nextEp}
                        </button>
                        {item.status === 'Watching' && (
                          <button
                            className="cw-plus-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onQuickAddEpisode(item.mal_id, item.episodes_watched || 0, item.total_episodes);
                            }}
                          >
                            +1 Ep
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              } else if (libraryViewMode === 'list') {
                return (
                  <div
                    key={item.mal_id || idx}
                    className={`library-list-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      if (isBatchMode) {
                        setSelectedMalIds(prev => prev.includes(item.mal_id) ? prev.filter(id => id !== item.mal_id) : [...prev, item.mal_id]);
                      } else {
                        onSelectAnime(item);
                      }
                    }}
                    style={isSelected ? { outline: '2px solid var(--accent-primary)', background: 'rgba(0, 163, 255, 0.16)' } : {}}
                  >
                    {isBatchMode && (
                      <div
                        className={`library-card-checkbox ${isSelected ? 'selected' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMalIds(prev => prev.includes(item.mal_id) ? prev.filter(id => id !== item.mal_id) : [...prev, item.mal_id]);
                        }}
                      >
                        {isSelected && <Check size={14} color="white" />}
                      </div>
                    )}
                    <div className="library-item-cover-wrapper">
                      <div className="library-item-cover-placeholder">
                        <ImageIcon size={20} opacity={0.35} />
                      </div>
                      {item.cover_url ? (
                        <img
                          src={resolveMediaUrl(item.cover_url)}
                          alt=""
                          className="library-item-cover"
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : null}
                      {item.status === 'Watching' && (
                        <button
                          className="quick-add-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickAddEpisode(item.mal_id, item.episodes_watched || 0, item.total_episodes);
                          }}
                          title="Watched another episode"
                        >
                          +1
                        </button>
                      )}
                    </div>
                    <div className="library-item-details" style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <h3 className="library-item-title">{item.title}</h3>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                          {item.taste_match_pct !== undefined && item.taste_match_pct > 0 && (
                            <span className={`taste-badge ${getTasteBadgeTierClass(item.taste_match_pct)}`} title="AI Taste Match">
                              <Sparkles size={11} /> {item.taste_match_pct}% Match
                            </span>
                          )}
                          <button
                            className={`library-fav-btn ${item.is_favorite ? 'favorited' : ''}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(item.mal_id, item.is_favorite || 0);
                            }}
                            title={item.is_favorite ? 'Remove from favorites' : 'Mark as favorite'}
                          >
                            <Star size={14} fill={item.is_favorite ? '#FF2D95' : 'none'} color={item.is_favorite ? '#FF2D95' : 'currentColor'} />
                          </button>
                          <button
                            className="library-play-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPlayEpisode(item.title, item.title_original || null, nextEp, item.mal_id);
                            }}
                            title={isCompleted ? `Replay Episode ${nextEp}` : `Play Episode ${nextEp}`}
                          >
                            <Play size={12} fill="currentColor" /> Ep {nextEp}
                          </button>
                        </div>
                      </div>
                      <div className="library-item-meta">
                        <span className={`status-dot ${item.status.toLowerCase().replace(' ', '-')}`}></span>
                        <span>{item.status}</span>
                        <span className="meta-divider">•</span>
                        <span>{item.episodes_watched} / {item.total_episodes || '?'} EPS</span>
                        {item.unwatched_aired_episodes !== undefined && item.unwatched_aired_episodes > 0 && item.status === 'Watching' && (
                          <>
                            <span className="meta-divider">•</span>
                            <span style={{ color: '#0096C7', fontWeight: 600 }}>{item.unwatched_aired_episodes} new ep{item.unwatched_aired_episodes > 1 ? 's' : ''}</span>
                          </>
                        )}
                        {item.score > 0 && (
                          <>
                            <span className="meta-divider">•</span>
                            <span style={{ color: 'var(--accent-primary)', fontWeight: 'bold' }} title="My Score">My ★ {item.score}</span>
                          </>
                        )}
                        {item.global_score > 0 && (
                          <>
                            <span className="meta-divider">•</span>
                            <span style={{ color: 'var(--text-secondary)' }} title="MAL Global Score">MAL ★ {item.global_score.toFixed(2)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              } else {
                return (
                  <div
                    key={item.mal_id || idx}
                    className={`anikoto-card ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      if (isBatchMode) {
                        setSelectedMalIds(prev => prev.includes(item.mal_id) ? prev.filter(id => id !== item.mal_id) : [...prev, item.mal_id]);
                      } else {
                        onSelectAnime(item);
                      }
                    }}
                    style={isSelected ? { outline: '2px solid var(--accent-primary)', transform: 'translateY(-2px)' } : {}}
                  >
                    <div className="poster-container">
                      {isBatchMode && (
                        <div
                          className={`library-card-checkbox ${isSelected ? 'selected' : ''}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedMalIds(prev => prev.includes(item.mal_id) ? prev.filter(id => id !== item.mal_id) : [...prev, item.mal_id]);
                          }}
                        >
                          {isSelected && <Check size={14} color="white" />}
                        </div>
                      )}
                      <div className="anime-card-placeholder" style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
                        <ImageIcon size={32} opacity={0.35} />
                      </div>
                      {item.cover_url ? (
                        <img
                          src={resolveMediaUrl(item.cover_url)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          style={{ position: 'relative', zIndex: 1 }}
                          onError={(e) => {
                            (e.currentTarget as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : null}
                      <div className="ep-status-overlay">
                        <span className="ep-sub" style={{ background: 'rgba(0,0,0,0.7)', padding: '2px 6px', borderRadius: '4px' }}>
                          <Type size={10} style={{ marginRight: '2px' }} />{item.episodes_watched} / {item.total_episodes || '?'}
                        </span>
                        {item.taste_match_pct !== undefined && item.taste_match_pct > 0 && (
                          <span className={`taste-badge ${getTasteBadgeTierClass(item.taste_match_pct)}`} style={{ marginLeft: '4px' }}>
                            <Sparkles size={9} /> {item.taste_match_pct}%
                          </span>
                        )}
                      </div>
                      <button
                        className={`library-fav-btn ${item.is_favorite ? 'favorited' : ''}`}
                        style={{ position: 'absolute', top: '8px', right: '8px', zIndex: 12 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(item.mal_id, item.is_favorite || 0);
                        }}
                        title={item.is_favorite ? 'Remove from favorites' : 'Mark as favorite'}
                      >
                        <Star size={13} fill={item.is_favorite ? '#FF2D95' : 'none'} color={item.is_favorite ? '#FF2D95' : 'currentColor'} />
                      </button>
                      {item.status === 'Watching' && (
                        <button
                          className="quick-add-btn"
                          style={{ zIndex: 10, width: '32px', height: '32px', fontSize: '1rem', borderRadius: '8px 0 0 0' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickAddEpisode(item.mal_id, item.episodes_watched || 0, item.total_episodes);
                          }}
                          title="Watched another episode"
                        >
                          +1
                        </button>
                      )}
                      <div className="poster-hover-details">
                        <h4 className="hover-title">{item.title}</h4>
                        <div className="hover-meta">
                          <span>{item.status}</span>
                          <span>•</span>
                          <span>★ {item.score > 0 ? item.score : (item.global_score ? item.global_score.toFixed(1) : '?')}</span>
                        </div>
                        <div
                          className="hover-play-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayEpisode(item.title, item.title_original || null, nextEp, item.mal_id);
                          }}
                          title={isCompleted ? `Replay Episode ${nextEp}` : `Play Episode ${nextEp}`}
                        >
                          <Play size={24} fill="white" color="white" />
                        </div>
                      </div>
                      {totalEps && (item.episodes_watched || 0) > 0 && (
                        <div className="card-progress-track">
                          <div className="card-progress-fill" style={{ width: `${progressPct}%` }} />
                        </div>
                      )}
                    </div>
                    <div className="card-info">
                      <h3 className="card-title" title={item.title}>{item.title}</h3>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' }}>
                        <button
                          className="library-play-btn"
                          style={{ padding: '3px 8px', fontSize: '0.72rem' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayEpisode(item.title, item.title_original || null, nextEp, item.mal_id);
                          }}
                          title={isCompleted ? `Replay Episode ${nextEp}` : `Play Episode ${nextEp}`}
                        >
                          <Play size={10} fill="currentColor" /> Ep {nextEp}
                        </button>
                        {item.unwatched_aired_episodes !== undefined && item.unwatched_aired_episodes > 0 && (
                          <span style={{ fontSize: '0.7rem', color: '#0096C7', fontWeight: 600 }}>
                            +{item.unwatched_aired_episodes} new
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }
            })}
            {filteredAndSorted.length === 0 && (
              <div style={{ textAlign: 'center', padding: '48px 20px', color: 'var(--text-muted)', gridColumn: '1 / -1' }}>
                {activeFilterChips.length > 0 ? (
                  <div>
                    <p style={{ fontSize: '1.05rem', marginBottom: '12px', color: 'var(--text-primary)' }}>
                      No anime found matching your filter criteria.
                    </p>
                    <button
                      className="filter-btn"
                      style={{ display: 'inline-flex', alignItems: 'center', margin: '0 auto' }}
                      onClick={clearAllFilters}
                    >
                      Clear Filters
                    </button>
                  </div>
                ) : userLibraryStatusFilter !== 'All' ? (
                  <div>
                    <p style={{ fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                      No anime in the <strong>{userLibraryStatusFilter}</strong> section yet.
                    </p>
                    <p style={{ fontSize: '0.85rem', marginTop: '6px' }}>
                      Add titles from the Discover tab or change the status of existing anime.
                    </p>
                  </div>
                ) : (
                  <div>
                    <p style={{ fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                      Your watch list is empty.
                    </p>
                    <p style={{ fontSize: '0.85rem', marginTop: '6px' }}>
                      Add anime from the Discover tab!
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
          {renderPagination()}

          {isBatchMode && selectedMalIds.length > 0 && (
            <div className="batch-actions-bar">
              <span style={{ color: 'white', fontWeight: 600, fontSize: '0.85rem', marginRight: '4px' }}>
                {selectedMalIds.length} Selected
              </span>
              <button className="batch-btn" onClick={() => onBatchAction('status', 'Watching')}>
                Watching
              </button>
              <button className="batch-btn" onClick={() => onBatchAction('status', 'Completed')}>
                Completed
              </button>
              <button className="batch-btn" onClick={() => onBatchAction('status', 'On-Hold')}>
                On-Hold
              </button>
              <button className="batch-btn" onClick={() => onBatchAction('favorite', 1)}>
                <Star size={14} fill="#FF2D95" color="#FF2D95" /> Favorite
              </button>
              <button className="batch-btn danger" onClick={() => onBatchAction('delete', null)}>
                Delete
              </button>
              <button className="batch-btn" onClick={() => setSelectedMalIds([])}>
                Clear
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

