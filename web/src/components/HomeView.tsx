import { useRef } from 'react';
import {
  Sparkles, Image as ImageIcon, Play, Info, X,
  Type, Tv, ArrowDownWideNarrow, ChevronLeft, ChevronRight, Flame, Star,
} from 'lucide-react';
import { resolveMediaUrl, cleanSynopsis } from '../types';
import type { AnimeRecommendation, CategoryRow } from '../types';

interface HomeViewProps {
  libraryLoading: boolean;
  heroAnimes: AnimeRecommendation[];
  currentHeroIndex: number;
  setCurrentHeroIndex: React.Dispatch<React.SetStateAction<number>>;
  topAnimeTab: string;
  setTopAnimeTab: (tab: string) => void;
  categories: CategoryRow[];
  userLibrary: any[];
  onPlayEpisode: (title: string, altTitle: string | null, ep: number, malId?: number) => void;
  onSelectAnime: (anime: any) => void;
  onGenreQuickJump: (genre: string) => void;
  onOpenWatchingLibrary: () => void;
  onOpenSearch: () => void;
  onDismissWatching: (item: any) => void;
  onQuickAddEpisode: (malId: number, currentWatched: number, totalEpisodes?: number | null) => void;
}

const QUICK_GENRES = [
  'Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Horror',
  'Mecha', 'Mystery', 'Psychological', 'Romance', 'Sci-Fi',
  'Slice of Life', 'Sports', 'Supernatural', 'Thriller', 'Music',
];

export default function HomeView({
  libraryLoading,
  heroAnimes,
  currentHeroIndex,
  setCurrentHeroIndex,
  topAnimeTab,
  setTopAnimeTab,
  categories,
  userLibrary,
  onPlayEpisode,
  onSelectAnime,
  onGenreQuickJump,
  onOpenWatchingLibrary,
  onOpenSearch,
  onDismissWatching,
  onQuickAddEpisode,
}: HomeViewProps) {
  const genreScrollRef = useRef<HTMLDivElement>(null);

  if (libraryLoading) {
    return (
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
    );
  }

  const watchingItems = userLibrary.filter(item => (item.status || '').toLowerCase() === 'watching').slice(0, 12);
  const secondaryList = categories.find(c => c.category === 'Just Completed') || categories.find(c => c.category === 'Upcoming Anime');

  return (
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
                    <button className="btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', fontSize: '1.1rem', fontWeight: '700', borderRadius: '30px' }} onClick={() => onPlayEpisode(hero.title, hero.title_original, 1, hero.mal_id)}>
                      <Play size={20} fill="currentColor" /> Play Now
                    </button>
                    <button className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', fontSize: '1.1rem', fontWeight: '700', borderRadius: '30px', background: 'rgba(255,255,255,0.1)', color: 'white', border: 'none' }} onClick={() => onSelectAnime(hero)}>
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
          {QUICK_GENRES.map(g => (
            <button
              key={g}
              type="button"
              className="genre-pill-btn"
              onClick={() => onGenreQuickJump(g)}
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
      {watchingItems.length > 0 && (
        <section className="continue-watching-section">
          <div className="section-head">
            <h2 className="section-title">Continue Watching</h2>
            <span
              className="view-more"
              onClick={onOpenWatchingLibrary}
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
                <div key={item.mal_id || idx} className="cw-card" onClick={() => onSelectAnime(item)}>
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
                          onDismissWatching(item);
                        }}
                      >
                        <X size={13} />
                      </button>
                    </div>
                    <div
                      className="cw-play-overlay"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayEpisode(item.title, item.title_original || null, nextEp, item.mal_id);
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
                          onPlayEpisode(item.title, item.title_original || null, nextEp, item.mal_id);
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
                          onQuickAddEpisode(item.mal_id, watched, totalEps);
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
      )}

      <div className="home-content-sidebar-layout">
        <div className="home-main-column">
          {categories.filter(cat => ['Recently Updated', 'Upcoming Anime', 'New Release', 'Just Completed'].includes(cat.category)).map((cat, idx) => (
            <section key={`cat-${idx}`} className="category-section">
              <div className="section-head">
                <h2 className="section-title">{cat.category}</h2>
                <span className="view-more" onClick={onOpenSearch} style={{ cursor: 'pointer' }}>View more <ArrowDownWideNarrow size={14} /></span>
              </div>
              <div className="anime-grid">
                {cat.anime.slice(0, 12).map((anime: any, aIdx: number) => (
                  <div key={aIdx} className="anikoto-card" onClick={() => onSelectAnime(anime)}>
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
                <div key={`side-top-${idx}`} className="sidelist-card" onClick={() => onSelectAnime(anime)}>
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

          {secondaryList && secondaryList.anime?.length > 0 && (
            <div className="sidelist-panel">
              <div className="sidelist-header">
                <h2 className="sidelist-title"><Sparkles size={16} color="var(--accent-primary)" /> {secondaryList.category}</h2>
                <span className="view-more" style={{ cursor: 'pointer', fontSize: '0.78rem' }} onClick={onOpenSearch}>More →</span>
              </div>
              <div className="sidelist-list">
                {secondaryList.anime.slice(0, 6).map((anime: any, idx: number) => (
                  <div key={`side-sec-${idx}`} className="sidelist-card" onClick={() => onSelectAnime(anime)}>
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
          )}
        </aside>
      </div>
    </>
  );
}
