import { Sparkles, Play, X } from 'lucide-react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { THEME_CHART_COLORS, resolveMediaUrl, getTasteBadgeTierClass } from '../types';
import type { ThemeId } from '../types';

interface StatsModalProps {
  userLibrary: any[];
  libraryInsights: any | null;
  theme: ThemeId;
  onClose: () => void;
  onPlayEpisode: (title: string, altTitle: string | null, ep: number, malId?: number) => void;
}

export default function StatsModal({
  userLibrary,
  libraryInsights,
  theme,
  onClose,
  onPlayEpisode,
}: StatsModalProps) {
  let totalMinutes = 0;
  let totalEpisodes = 0;
  userLibrary.forEach(item => {
    totalEpisodes += (item.episodes_watched || 0);
    if (item.total_episodes === 1) {
      totalMinutes += (item.episodes_watched || 0) * 90;
    } else {
      totalMinutes += (item.episodes_watched || 0) * 22;
    }
  });
  const daysWasted = libraryInsights?.total_hours_watched !== undefined
    ? (libraryInsights.total_hours_watched / 24)
    : (totalMinutes / (60 * 24));

  const genreCounts: Record<string, number> = {};
  userLibrary.forEach(item => {
    if (item.genres) {
      const genresList = item.genres.split(',').map((g: string) => g.trim());
      genresList.forEach((g: string) => {
        genreCounts[g] = (genreCounts[g] || 0) + 1;
      });
    }
  });
  const genreData = Object.entries(genreCounts)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  const activeThemeChartColors = THEME_CHART_COLORS[theme] || THEME_CHART_COLORS.azure || THEME_CHART_COLORS.crimson;

  const scoreCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 };
  userLibrary.forEach(item => {
    if (item.score && item.score >= 1 && item.score <= 10) {
      scoreCounts[Math.round(item.score)]++;
    }
  });
  const scoreData = Object.entries(scoreCounts).map(([score, count]) => ({ score: `★ ${score}`, count }));

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="stats-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '850px' }}>
        <div className="stats-modal-header">
          <h2>Taste DNA & Analytics Hub</h2>
          <button className="stats-close-btn" onClick={onClose}><X size={20} /></button>
        </div>

        <div className="stats-metrics-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))' }}>
          <div className="stats-metric-card">
            <span className="stats-metric-label">Total Anime</span>
            <span className="stats-metric-value">{userLibrary.length}</span>
          </div>
          <div className="stats-metric-card">
            <span className="stats-metric-label">Total Episodes</span>
            <span className="stats-metric-value">{totalEpisodes}</span>
          </div>
          <div className="stats-metric-card highlight">
            <span className="stats-metric-label">Days Watched</span>
            <span className="stats-metric-value">{daysWasted.toFixed(1)}</span>
          </div>
          <div className="stats-metric-card">
            <span className="stats-metric-label">Completion Rate</span>
            <span className="stats-metric-value">
              {libraryInsights?.completion_rate !== undefined
                ? `${libraryInsights.completion_rate.toFixed(1)}%`
                : `${((userLibrary.filter(i => i.status === 'Completed').length / (userLibrary.length || 1)) * 100).toFixed(1)}%`}
            </span>
          </div>
          <div className="stats-metric-card">
            <span className="stats-metric-label">Mean Score</span>
            <span className="stats-metric-value" style={{ fontSize: '1.1rem' }}>
              {libraryInsights?.mean_score !== undefined
                ? `${libraryInsights.mean_score.toFixed(2)} ★`
                : 'N/A'}
            </span>
          </div>
          <div className="stats-metric-card">
            <span className="stats-metric-label">Critic Index</span>
            <span className="stats-metric-value" style={{ fontSize: '1rem', marginTop: '2px' }}>
              {libraryInsights?.global_delta !== undefined ? (
                <>
                  <span style={{ color: libraryInsights.global_delta >= 0 ? 'var(--accent-primary)' : 'var(--accent-secondary)', fontWeight: 'bold' }}>
                    {libraryInsights.global_delta >= 0 ? '+' : ''}{libraryInsights.global_delta.toFixed(2)}
                  </span>
                  <span className="critic-badge" style={{
                    display: 'block',
                    background: libraryInsights.global_delta >= 0 ? 'rgba(0, 163, 255, 0.16)' : 'rgba(255, 42, 133, 0.16)',
                    color: libraryInsights.global_delta >= 0 ? 'var(--accent-primary-hover)' : 'var(--accent-secondary)'
                  }}>
                    {libraryInsights.critic_label || (libraryInsights.global_delta < -0.3 ? 'Strict Critic' : 'Enthusiast')}
                  </span>
                </>
              ) : 'Calculating...'}
            </span>
          </div>
        </div>

        <div className="stats-charts-container">
          <div className="stats-chart-card">
            <h3>Top Genres</h3>
            <div className="chart-wrapper">
              <ResponsiveContainer width="100%" height={230}>
                <PieChart>
                  <Pie data={genreData} cx="50%" cy="50%" innerRadius={55} outerRadius={75} paddingAngle={5} dataKey="value">
                    {genreData.map((_entry, index) => (
                      <Cell key={`cell-${index}`} fill={activeThemeChartColors[index % activeThemeChartColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-highlight)', borderRadius: '8px', color: 'var(--text-primary)', boxShadow: 'var(--shadow-elevated)' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="stats-chart-card">
            <h3>Score Distribution</h3>
            <div className="chart-wrapper">
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={scoreData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="score" stroke="var(--text-secondary)" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="var(--text-secondary)" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-highlight)', borderRadius: '8px', color: 'var(--text-primary)', boxShadow: 'var(--shadow-elevated)' }} />
                  <Bar dataKey="count" fill="var(--accent-primary)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {libraryInsights?.era_distribution && (
            <div className="stats-chart-card" style={{ gridColumn: '1 / -1' }}>
              <h3>Era Distribution (Decades Watched)</h3>
              <div className="chart-wrapper">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={libraryInsights.era_distribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <XAxis dataKey="era" stroke="var(--text-secondary)" fontSize={12} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--text-secondary)" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                    <Tooltip cursor={{ fill: 'rgba(255,255,255,0.05)' }} contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-highlight)', borderRadius: '8px', color: 'var(--text-primary)', boxShadow: 'var(--shadow-elevated)' }} />
                    <Bar dataKey="count" fill="var(--accent-secondary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>

        {libraryInsights?.plan_to_watch_ranked && libraryInsights.plan_to_watch_ranked.length > 0 && (
          <div style={{ marginTop: '20px', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
              <Sparkles size={18} color="var(--accent-ai)" />
              <h3 style={{ margin: 0, color: 'white', fontSize: '1.05rem' }}>Smart Backlog Spotlight — Highest AI Taste Resonance</h3>
            </div>
            <div className="backlog-spotlight-container">
              {libraryInsights.plan_to_watch_ranked.slice(0, 3).map((item: any) => (
                <div key={item.mal_id} className="backlog-spotlight-card">
                  <img
                    src={resolveMediaUrl(item.cover_url)}
                    alt={item.title}
                    style={{ width: '48px', height: '64px', objectFit: 'cover', borderRadius: '6px', flexShrink: 0 }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ color: 'white', fontWeight: 600, fontSize: '0.85rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={item.title}>
                      {item.title}
                    </div>
                    <div style={{ marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span className={`taste-badge ${getTasteBadgeTierClass(item.taste_match_pct || 0)}`}>
                        <Sparkles size={11} /> {item.taste_match_pct}% Match
                      </span>
                    </div>
                    <button
                      className="library-play-btn"
                      style={{ marginTop: '6px', padding: '4px 10px', fontSize: '0.72rem' }}
                      onClick={() => {
                        onClose();
                        onPlayEpisode(item.title, item.title_original || null, 1, item.mal_id);
                      }}
                    >
                      <Play size={10} fill="currentColor" /> Start Ep 1
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

