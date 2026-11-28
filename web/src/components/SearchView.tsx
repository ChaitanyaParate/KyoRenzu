import { Type, Search, Hash, CalendarRange, Tv, MonitorPlay, ArrowDownWideNarrow, Filter, FilterX, X, Image as ImageIcon, Star, Play } from 'lucide-react';
import { resolveMediaUrl } from '../types';
import type { AnimeRecommendation } from '../types';

interface SearchViewProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  searchGenres: string[];
  setSearchGenres: (genres: string[]) => void;
  searchSeason: string;
  setSearchSeason: (s: string) => void;
  searchYear: string;
  setSearchYear: (y: string) => void;
  searchFormat: string;
  setSearchFormat: (f: string) => void;
  searchStatus: string;
  setSearchStatus: (st: string) => void;
  searchSort: string;
  setSearchSort: (sort: string) => void;
  searchResults: AnimeRecommendation[];
  searchLoading: boolean;
  searchPage: number;
  hasMoreSearch: boolean;
  safeMode: boolean;
  onExecuteSearch: (page: number, reset?: boolean, queryOverride?: string) => void;
  onRemoveSearchFilter: (type: string, value?: string) => void;
  onClearSearchDebounce: () => void;
  onSelectAnime: (anime: any) => void;
}

export default function SearchView({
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
  searchSort,
  setSearchSort,
  searchResults,
  searchLoading,
  searchPage,
  hasMoreSearch,
  safeMode,
  onExecuteSearch,
  onRemoveSearchFilter,
  onClearSearchDebounce,
  onSelectAnime,
}: SearchViewProps) {
  const hasFilters = Boolean(searchGenres.length > 0 || searchSeason || searchYear || searchFormat || searchStatus || searchQuery);

  return (
    <div className="search-page">
      <div className="search-bar-container">
        {/* Title Search */}
        <div className="anikoto-filter-group">
          <div className="anikoto-filter-header">
            <Type size={20} />
            <span>Title</span>
          </div>
          <div className="search-input-group">
            <Search className="search-icon" size={20} />
            <input
              type="text"
              className="search-main-input"
              placeholder="Search anime..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onClearSearchDebounce();
                  onExecuteSearch(1, true, searchQuery);
                }
              }}
            />
          </div>
        </div>

        <div className="search-filters-row">
          <div className="anikoto-filter-group" style={{ flex: 1, minWidth: '160px' }}>
            <div className="anikoto-filter-header">
              <Hash size={20} />
              <span>Genres</span>
            </div>
            <select
              className="anikoto-select"
              onChange={e => {
                if (e.target.value && !searchGenres.includes(e.target.value)) {
                  setSearchGenres([...searchGenres, e.target.value]);
                }
                e.target.value = '';
              }}
            >
              <option value="">Any</option>
              {['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Romance', 'Sci-Fi', 'Slice of Life', 'Thriller', 'Mystery', 'Mecha', 'Sports', 'Music', 'Ecchi', ...(!safeMode ? ['Hentai', 'Erotica'] : [])].map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div className="anikoto-filter-group" style={{ flex: 1.5, minWidth: '220px' }}>
            <div className="anikoto-filter-header">
              <CalendarRange size={20} />
              <span>Season</span>
            </div>
            <div style={{ display: 'flex' }}>
              <select className="anikoto-select" style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRight: 'none' }} value={searchSeason} onChange={e => setSearchSeason(e.target.value)}>
                <option value="">Any</option>
                <option value="WINTER">Winter</option>
                <option value="SPRING">Spring</option>
                <option value="SUMMER">Summer</option>
                <option value="FALL">Fall</option>
              </select>
              <select className="anikoto-select" style={{ borderTopLeftRadius: 0, borderBottomLeftRadius: 0 }} value={searchYear} onChange={e => setSearchYear(e.target.value)}>
                <option value="">Any</option>
                {Array.from({ length: 40 }, (_, i) => 2026 - i).map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="anikoto-filter-group" style={{ flex: 1, minWidth: '140px' }}>
            <div className="anikoto-filter-header">
              <Tv size={20} />
              <span>Format</span>
            </div>
            <select className="anikoto-select" value={searchFormat} onChange={e => setSearchFormat(e.target.value)}>
              <option value="">Any</option>
              <option value="TV">TV Show</option>
              <option value="MOVIE">Movie</option>
              <option value="OVA">OVA</option>
            </select>
          </div>

          <div className="anikoto-filter-group" style={{ flex: 1, minWidth: '140px' }}>
            <div className="anikoto-filter-header">
              <MonitorPlay size={20} />
              <span>Status</span>
            </div>
            <select className="anikoto-select" value={searchStatus} onChange={e => setSearchStatus(e.target.value)}>
              <option value="">Any</option>
              <option value="Currently Airing">Releasing</option>
              <option value="Finished Airing">Finished</option>
              <option value="Not yet aired">Not Yet Released</option>
            </select>
          </div>

          <div className="anikoto-filter-group" style={{ flex: 1, minWidth: '140px' }}>
            <div className="anikoto-filter-header">
              <ArrowDownWideNarrow size={20} />
              <span>Sort</span>
            </div>
            <select className="anikoto-select" value={searchSort} onChange={e => setSearchSort(e.target.value)}>
              <option value="trending">Trending</option>
              <option value="popularity">Popularity</option>
              <option value="score">Score</option>
              <option value="title">Title</option>
              <option value="date">Release Date</option>
            </select>
          </div>

          <div className="anikoto-filter-group" style={{ flex: '0 0 auto', justifyContent: 'flex-end' }}>
            <button
              className={`reset-filters-btn ${hasFilters ? 'active' : ''}`}
              onClick={() => {
                setSearchQuery('');
                setSearchGenres([]);
                setSearchSeason('');
                setSearchYear('');
                setSearchFormat('');
                setSearchStatus('');
              }}
              title="Reset Filters"
            >
              {hasFilters ? <FilterX size={24} /> : <Filter size={24} />}
            </button>
          </div>
        </div>

        {(searchGenres.length > 0 || searchSeason || searchYear || searchFormat || searchStatus) && (
          <div className="active-badges-container">
            {searchGenres.map(g => (
              <div key={g} className="filter-badge">
                <span>{g}</span>
                <button onClick={() => onRemoveSearchFilter('genre', g)}><X size={14} /></button>
              </div>
            ))}
            {searchSeason && (
              <div className="filter-badge">
                <span>{searchSeason.toLowerCase()}</span>
                <button onClick={() => onRemoveSearchFilter('season')}><X size={14} /></button>
              </div>
            )}
            {searchYear && (
              <div className="filter-badge">
                <span>{searchYear}</span>
                <button onClick={() => onRemoveSearchFilter('year')}><X size={14} /></button>
              </div>
            )}
            {searchFormat && (
              <div className="filter-badge">
                <span>{searchFormat}</span>
                <button onClick={() => onRemoveSearchFilter('format')}><X size={14} /></button>
              </div>
            )}
            {searchStatus && (
              <div className="filter-badge">
                <span>{searchStatus}</span>
                <button onClick={() => onRemoveSearchFilter('status')}><X size={14} /></button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="search-results-container">
        {searchResults.length > 0 ? (
          <>
            <div className="carousel-container" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '24px', flexWrap: 'wrap' }}>
              {searchResults.map((anime, idx) => (
                <div key={idx} className="anime-card" onClick={() => onSelectAnime(anime)} style={{ minWidth: 'unset', width: '100%' }}>
                  {anime.cover_url ? (
                    <img src={resolveMediaUrl(anime.cover_url)} alt={anime.title} className="anime-cover" />
                  ) : (
                    <div className="anime-cover" style={{ backgroundColor: '#222', display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                      <ImageIcon size={48} opacity={0.3} />
                    </div>
                  )}
                  <div className="poster-hover-details">
                    <h4 className="hover-title">{anime.title}</h4>
                    <div className="hover-meta">
                      <span>{anime.year || '?'}</span>
                      <span>•</span>
                      <span>{anime.episodes === 1 ? 'Movie' : (anime.episodes ? `${anime.episodes} EPS` : '? EPS')}</span>
                    </div>
                    {anime.score && (
                      <div style={{ fontSize: '0.85rem', color: '#FF2D95', marginBottom: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Star size={12} fill="currentColor" /> {anime.score.toFixed(1)} Score
                      </div>
                    )}
                    <div className="hover-play-btn">
                      <Play size={24} fill="white" color="white" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            {hasMoreSearch && (
              <button
                className="load-more-btn"
                onClick={() => onExecuteSearch(searchPage + 1)}
                disabled={searchLoading}
              >
                {searchLoading ? 'Loading...' : 'Load More'}
              </button>
            )}
          </>
        ) : (
          <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-secondary)' }}>
            {searchLoading ? 'Searching...' : 'No results found.'}
          </div>
        )}
      </div>
    </div>
  );
}

