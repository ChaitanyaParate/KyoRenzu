import { useState, useEffect } from 'react';
import { Star, Tv, Play, Library, Sparkles, CalendarRange, MonitorPlay, Building2, Globe, Type, Hash, X, Check } from 'lucide-react';
import { resolveMediaUrl, cleanSynopsis, getTasteBadgeTierClass } from '../types';

interface AnimeDetailModalProps {
  selectedAnime: any;
  dynamicEpisodes: number | null;
  modalRecommendations: any[];
  userLibrary: any[];
  setUserLibrary: React.Dispatch<React.SetStateAction<any[]>>;
  quality: string;
  setQuality: (q: string) => void;
  isDub: boolean;
  setIsDub: (dub: boolean) => void;
  episodePage: number;
  setEpisodePage: (p: number) => void;
  onClose: () => void;
  onSelectAnime: (anime: any) => void;
  onPlayEpisode: (title: string, altTitle: string | null, ep: number, malId?: number) => void;
  onPlayVideo: (title: string, themeUrl?: string | null) => void;
  onAddToLibrary: (anime: any, status?: string) => void;
  onToggleFavorite: (malId: number, currentFav?: number) => void;
  onUpdateLibraryItem: (malId: number, updates: any) => void;
  onDeleteLibraryItem: (malId: number) => void;
  canSecretStash?: boolean;
  onSecretStash?: (anime: any, existingLibItem?: any) => void;
}

export default function AnimeDetailModal({
  selectedAnime,
  dynamicEpisodes,
  modalRecommendations,
  userLibrary,
  setUserLibrary,
  quality,
  setQuality,
  isDub,
  setIsDub,
  episodePage,
  setEpisodePage,
  onClose,
  onSelectAnime,
  onPlayEpisode,
  onPlayVideo,
  onAddToLibrary,
  onToggleFavorite,
  onUpdateLibraryItem,
  onDeleteLibraryItem,
  canSecretStash = false,
  onSecretStash,
}: AnimeDetailModalProps) {
  const libItem = userLibrary.find(item => item.mal_id === selectedAnime.mal_id);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const [episodeFilter, setEpisodeFilter] = useState('');

  useEffect(() => {
    setSynopsisExpanded(false);
    setEpisodeFilter('');
  }, [selectedAnime?.mal_id]);

  const totalEps = dynamicEpisodes || selectedAnime.episodes || selectedAnime.total_episodes || 12;
  const watchedCount = libItem?.episodes_watched || 0;
  const nextUpEp = watchedCount > 0 ? (totalEps > 0 ? Math.min(watchedCount + 1, totalEps) : watchedCount + 1) : 1;
  const synopsisText = cleanSynopsis(selectedAnime.synopsis);
  const isLongSynopsis = synopsisText.length > 260;
  const EPISODES_PER_CHUNK = 50;
  const numChunks = Math.max(1, Math.ceil(totalEps / EPISODES_PER_CHUNK));
  const safeEpisodePage = Math.min(Math.max(0, episodePage), numChunks - 1);

  const filteredEpisodes = (() => {
    const q = episodeFilter.trim();
    if (!q) {
      const start = safeEpisodePage * EPISODES_PER_CHUNK + 1;
      const count = Math.min(EPISODES_PER_CHUNK, Math.max(0, totalEps - safeEpisodePage * EPISODES_PER_CHUNK));
      return Array.from({ length: count }, (_, i) => start + i);
    }
    const matches: number[] = [];
    for (let ep = 1; ep <= totalEps; ep++) {
      if (String(ep).includes(q)) {
        matches.push(ep);
        if (matches.length >= 100) break;
      }
    }
    return matches;
  })();

  const handleJumpPlay = () => {
    const rawEp = parseInt(episodeFilter.trim(), 10);
    if (!isNaN(rawEp) && rawEp > 0) {
      const maxVal = selectedAnime.total_episodes || selectedAnime.episodes || totalEps;
      const ep = (maxVal && maxVal > 0) ? Math.min(rawEp, maxVal) : rawEp;
      onPlayEpisode(selectedAnime.title, selectedAnime.title_original, ep, selectedAnime.mal_id);
    } else if (filteredEpisodes.length === 1) {
      onPlayEpisode(selectedAnime.title, selectedAnime.title_original, filteredEpisodes[0], selectedAnime.mal_id);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-ambient-glow"
        style={{
          backgroundImage: `url(${resolveMediaUrl(selectedAnime.cover_url) || './no_image_cover.jpg'})`
        }}
      />
      <div className="anikoto-details-modal" onClick={e => e.stopPropagation()}>
        <div
          className="anikoto-modal-banner"
          style={{ backgroundImage: `url(${resolveMediaUrl(selectedAnime.cover_url) || './no_image_cover.jpg'})` }}
        >
          <div className="anikoto-banner-overlay"></div>
          <button className="anikoto-modal-close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="anikoto-modal-content">
          <div className="anikoto-modal-left">
            <img src={resolveMediaUrl(selectedAnime.cover_url) || './no_image_cover.jpg'} alt={selectedAnime.title} className="anikoto-modal-cover-img" />
          </div>

          <div className="anikoto-modal-center">
            <h1 className="anikoto-modal-title">{selectedAnime.title}</h1>

            <div className="anikoto-modal-stats">
              {selectedAnime.score && (
                <span className="stat-item"><Star size={16} className="text-accent" /> Rating: {Math.round(selectedAnime.score * 10)}%</span>
              )}
              <span className="stat-item"><Tv size={16} /> Format: {selectedAnime.type || ((selectedAnime.episodes || selectedAnime.total_episodes) === 1 ? 'Movie' : 'TV Series')}</span>
              <span className="stat-item"><Play size={16} /> Episodes: {dynamicEpisodes || selectedAnime.episodes || selectedAnime.total_episodes || '?'}</span>
              {selectedAnime.year && (
                <span className="stat-item"><CalendarRange size={16} /> Released: {selectedAnime.year}</span>
              )}
              {selectedAnime.members && (
                <span className="stat-item">Reviews: {selectedAnime.members?.toLocaleString() || 'N/A'}</span>
              )}
            </div>

            <div className="anikoto-modal-actions">
              <button className="anikoto-btn-play" onClick={() => onPlayEpisode(selectedAnime.title, selectedAnime.title_original, nextUpEp, selectedAnime.mal_id)}>
                <Play size={18} fill="currentColor" /> {watchedCount > 0 ? `Resume Ep ${nextUpEp}` : 'Watch Now'}
              </button>
              {!libItem && (
                <button
                  className="anikoto-btn-secondary"
                  onClick={(e) => {
                    if (e.shiftKey && canSecretStash && onSecretStash) {
                      e.preventDefault();
                      onSecretStash(selectedAnime);
                      return;
                    }
                    onAddToLibrary(selectedAnime);
                  }}
                >
                  <Library size={18} /> Add to Library
                </button>
              )}
              <button className="anikoto-btn-secondary" onClick={() => onPlayVideo(selectedAnime.title, selectedAnime.theme_url)}>
                <Play size={18} /> Trailer
              </button>
            </div>

            {libItem && (
              <div style={{ marginTop: '16px', background: 'rgba(255,255,255,0.05)', padding: '12px', borderRadius: '8px', display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div className="library-management-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: '4px' }}>
                  <div
                    style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-primary)', fontSize: '0.9rem', fontWeight: 'bold', userSelect: 'none' }}
                    onClick={(e) => {
                      if (e.shiftKey && canSecretStash && onSecretStash) {
                        e.preventDefault();
                        onSecretStash(selectedAnime, libItem);
                      }
                    }}
                  >
                    <Library size={16} /> In Your Library
                    {libItem.taste_match_pct !== undefined && libItem.taste_match_pct > 0 && (
                      <span className={`taste-badge ${getTasteBadgeTierClass(libItem.taste_match_pct)}`} style={{ marginLeft: '4px' }}>
                        <Sparkles size={11} /> {libItem.taste_match_pct}% Match
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <button
                      onClick={() => onToggleFavorite(libItem.mal_id, libItem.is_favorite || 0)}
                      style={{
                        padding: '4px 8px',
                        fontSize: '0.75rem',
                        background: libItem.is_favorite ? 'rgba(255, 45, 149, 0.22)' : 'rgba(255, 255, 255, 0.05)',
                        color: libItem.is_favorite ? '#FF2D95' : 'var(--text-secondary)',
                        border: '1px solid ' + (libItem.is_favorite ? '#FF2D95' : 'var(--border-color)'),
                        borderRadius: '4px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <Star size={12} fill={libItem.is_favorite ? '#FF2D95' : 'none'} color={libItem.is_favorite ? '#FF2D95' : 'currentColor'} />
                      {libItem.is_favorite ? 'Favorited' : 'Favorite'}
                    </button>
                    <button
                      onClick={() => onDeleteLibraryItem(libItem.mal_id)}
                      style={{ padding: '4px 8px', fontSize: '0.75rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '4px', cursor: 'pointer', transition: 'all 0.2s' }}
                      onMouseOver={(e) => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.2)'}
                      onMouseOut={(e) => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)'}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', width: '100%' }}>
                  <div style={{ flex: 1, minWidth: '100px' }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Status</label>
                    <select
                      className="input-field"
                      style={{ padding: '6px 12px', width: '100%' }}
                      value={libItem.status || 'Watching'}
                      onChange={(e) => onUpdateLibraryItem(libItem.mal_id, { status: e.target.value })}
                    >
                      <option value="Watching">Watching</option>
                      <option value="Completed">Completed</option>
                      <option value="On-Hold">On-Hold</option>
                      <option value="Dropped">Dropped</option>
                      <option value="Plan to Watch">Plan to Watch</option>
                    </select>
                  </div>
                  <div style={{ flex: 1, minWidth: '100px' }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Episodes</label>
                    <input
                      type="number"
                      min="0"
                      max={selectedAnime.total_episodes || 9999}
                      className="input-field"
                      style={{ padding: '6px 12px', width: '100%' }}
                      value={libItem.episodes_watched || 0}
                      onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        const maxEps = selectedAnime.total_episodes || selectedAnime.episodes;
                        const clampedVal = (maxEps && maxEps > 0) ? Math.min(val, maxEps) : val;
                        onUpdateLibraryItem(libItem.mal_id, { episodes_watched: clampedVal });
                      }}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: '150px' }}>
                    <label style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      <span>Score</span>
                      <span style={{ color: 'var(--accent-primary)', fontWeight: 'bold' }}>{libItem.score > 0 ? libItem.score : 'Unrated'}</span>
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="10"
                      step="0.5"
                      style={{ width: '100%', cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                      value={libItem.score || 0}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setUserLibrary(prev => prev.map(i => i.mal_id === libItem.mal_id ? { ...i, score: val } : i));
                      }}
                      onMouseUp={(e) => onUpdateLibraryItem(libItem.mal_id, { score: parseFloat(e.currentTarget.value) || 0 })}
                      onTouchEnd={(e) => onUpdateLibraryItem(libItem.mal_id, { score: parseFloat(e.currentTarget.value) || 0 })}
                    />
                  </div>

                  <div style={{ flex: '1 1 100%', minWidth: '100%', marginTop: '8px' }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>Personal Notes / Review</label>
                    <textarea
                      className="input-field"
                      style={{ width: '100%', minHeight: '60px', padding: '8px 12px', resize: 'vertical' }}
                      placeholder="Write your review or notes here..."
                      value={libItem.notes || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setUserLibrary(prev => prev.map(i => i.mal_id === libItem.mal_id ? { ...i, notes: val } : i));
                      }}
                      onBlur={(e) => onUpdateLibraryItem(libItem.mal_id, { notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="anikoto-modal-meta-row">
              {selectedAnime.season && selectedAnime.year && (
                <span><CalendarRange size={14} /> {selectedAnime.season} {selectedAnime.year}</span>
              )}
              {selectedAnime.status && <span><MonitorPlay size={14} /> {selectedAnime.status}</span>}
              {selectedAnime.studio && <span><Building2 size={14} /> {selectedAnime.studio}</span>}
              <span><Globe size={14} /> Japan</span>
              {selectedAnime.title_english && (
                <span><Type size={14} /> {selectedAnime.title_english}</span>
              )}
              {selectedAnime.title_japanese && (
                <span><Type size={14} /> {selectedAnime.title_japanese}</span>
              )}
            </div>

            {selectedAnime.genres && (
              <div className="anikoto-modal-genres">
                {selectedAnime.genres.split(',').map((g: string, i: number) => (
                  <span key={i} className="anikoto-genre-pill"><Hash size={14} /> {g.trim()}</span>
                ))}
              </div>
            )}

            <div className="anikoto-modal-synopsis-section">
              <div className="synopsis-divider">
                <span>Synopsis</span>
              </div>
              <p className={`synopsis-text ${isLongSynopsis && !synopsisExpanded ? 'collapsed' : ''}`}>
                {synopsisText}
              </p>
              {isLongSynopsis && (
                <button
                  type="button"
                  className="synopsis-toggle-btn"
                  onClick={() => setSynopsisExpanded(prev => !prev)}
                >
                  {synopsisExpanded ? 'Show less ▲' : 'Read more ▼'}
                </button>
              )}
            </div>

            <div className="anikoto-modal-recommendations-section">
              <div className="synopsis-divider">
                <span>Recommendations</span>
              </div>
              {modalRecommendations.length === 0 ? (
                <div className="recs-loading">Finding similar anime...</div>
              ) : (
                <div className="anikoto-recs-grid">
                  {modalRecommendations.map((rec, i) => (
                    <div key={i} className="anikoto-rec-card" onClick={() => onSelectAnime(rec)}>
                      <img src={resolveMediaUrl(rec.cover_url) || './no_image_cover.jpg'} alt={rec.title} />
                      <div className="rec-info">
                        <span className="rec-title">{rec.title}</span>
                        <span className="rec-meta">{rec.year || '?'} • {rec.episodes === 1 ? 'Movie' : (rec.episodes ? `${rec.episodes} Ep` : '? Ep')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="anikoto-modal-right">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ color: 'white', fontSize: '1.2rem', margin: 0 }}>Episodes</h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <select
                  value={quality}
                  onChange={(e) => setQuality(e.target.value)}
                  style={{
                    background: 'rgba(255,255,255,0.1)',
                    border: 'none',
                    color: 'white',
                    padding: '4px 8px',
                    borderRadius: '4px',
                    fontSize: '0.85rem',
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="best">Best Quality</option>
                  <option value="1080p">1080p</option>
                  <option value="720p">720p</option>
                  <option value="480p">480p</option>
                  <option value="360p">360p</option>
                </select>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }} onClick={() => setIsDub(!isDub)}>
                  <div style={{ width: '36px', height: '18px', borderRadius: '10px', background: isDub ? 'var(--primary)' : 'rgba(255,255,255,0.2)', position: 'relative', transition: '0.3s' }}>
                    <div style={{ width: '14px', height: '14px', borderRadius: '50%', background: 'white', position: 'absolute', top: '2px', left: isDub ? '20px' : '2px', transition: '0.3s' }} />
                  </div>
                  <span style={{ fontSize: '0.85rem', color: isDub ? 'white' : 'var(--text-secondary)' }}>Watch Dub</span>
                </div>
              </div>
            </div>

            <div className="episodes-list" style={{ borderTop: '1px solid rgba(255,255,255,0.05)' }}>
              <div className="episode-controls-bar">
                {totalEps > EPISODES_PER_CHUNK && (
                  numChunks <= 8 ? (
                    <div className="episode-range-pills">
                      {Array.from({ length: numChunks }).map((_, i) => {
                        const rangeStart = i * EPISODES_PER_CHUNK + 1;
                        const rangeEnd = Math.min((i + 1) * EPISODES_PER_CHUNK, totalEps);
                        return (
                          <button
                            key={i}
                            type="button"
                            className={`episode-range-pill ${safeEpisodePage === i && !episodeFilter.trim() ? 'active' : ''}`}
                            onClick={() => { setEpisodeFilter(''); setEpisodePage(i); }}
                          >
                            {rangeStart}–{rangeEnd}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <select
                      className="input-field"
                      style={{ padding: '6px 12px', width: '100%' }}
                      value={safeEpisodePage}
                      onChange={(e) => { setEpisodeFilter(''); setEpisodePage(Number(e.target.value)); }}
                    >
                      {Array.from({ length: numChunks }).map((_, i) => (
                        <option key={i} value={i}>
                          Episodes {i * EPISODES_PER_CHUNK + 1}–{Math.min((i + 1) * EPISODES_PER_CHUNK, totalEps)}
                        </option>
                      ))}
                    </select>
                  )
                )}

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="Filter or jump ep..."
                    className="input-field"
                    style={{ flex: 1, padding: '6px 12px', minWidth: 0 }}
                    value={episodeFilter}
                    onChange={(e) => setEpisodeFilter(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleJumpPlay();
                    }}
                  />
                  {watchedCount > 0 && totalEps > 1 && (
                    <button
                      type="button"
                      className="episode-next-jump-btn"
                      onClick={() => {
                        setEpisodeFilter('');
                        setEpisodePage(Math.floor((nextUpEp - 1) / EPISODES_PER_CHUNK));
                        onPlayEpisode(selectedAnime.title, selectedAnime.title_original, nextUpEp, selectedAnime.mal_id);
                      }}
                      title={`Jump to & play Episode ${nextUpEp}`}
                    >
                      <Play size={11} fill="currentColor" /> Ep {nextUpEp}
                    </button>
                  )}
                  {episodeFilter.trim() && (
                    <button
                      type="button"
                      className="anikoto-btn-primary"
                      style={{ padding: '6px 12px' }}
                      onClick={handleJumpPlay}
                    >
                      Play
                    </button>
                  )}
                </div>
              </div>

              <div className="episodes-grid">
                {selectedAnime.episodes === 1 ? (
                  <button
                    className={`episode-grid-btn ${watchedCount >= 1 ? 'watched' : ''}`}
                    onClick={() => onPlayEpisode(selectedAnime.title, selectedAnime.title_original, 1, selectedAnime.mal_id)}
                  >
                    1 (Movie)
                  </button>
                ) : filteredEpisodes.length > 0 ? (
                  filteredEpisodes.map((epNum) => {
                    const isWatched = watchedCount > 0 && epNum <= watchedCount;
                    const isNextUp = watchedCount > 0 && epNum === nextUpEp && epNum > watchedCount;
                    return (
                      <button
                        key={epNum}
                        className={`episode-grid-btn ${isWatched ? 'watched' : ''} ${isNextUp ? 'next-up' : ''}`}
                        onClick={() => onPlayEpisode(selectedAnime.title, selectedAnime.title_original, epNum, selectedAnime.mal_id)}
                        title={isWatched ? `Episode ${epNum} (Watched)` : isNextUp ? `Episode ${epNum} (Next Up)` : `Play Episode ${epNum}`}
                        style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '3px' }}
                      >
                        {isWatched && <Check size={11} />}
                        <span>{epNum}</span>
                      </button>
                    );
                  })
                ) : (
                  <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '16px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    No episodes match "{episodeFilter}"
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

