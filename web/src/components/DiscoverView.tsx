import { useState } from 'react';
import { Compass, Dices, Star, Sparkles, Library, Tags, BookOpen, Music, CalendarRange, Filter, Sliders, FilterX, RefreshCw, Image as ImageIcon, Type, Play, Plus, Target, X, LayoutGrid, Columns2, Building2 } from 'lucide-react';
import {
  GENRE_CHIPS,
  PLOT_CHIPS,
  AUDIO_CHIPS,
  CURATED_AESTHETICS,
  resolveMediaUrl,
  getTasteBadgeTierClass,
  cleanSynopsis,
} from '../types';
import type { AnimeRecommendation, CustomPreset } from '../types';

interface DiscoverViewProps {
  userLibraryCount: number;
  useLibraryAsRef: boolean;
  setUseLibraryAsRef: (v: boolean) => void;
  seedChips: Array<{ title: string; isNegative: boolean }>;
  newAnchorInput: string;
  setNewAnchorInput: (v: string) => void;
  seedSuggestions: any[];
  showSeedSuggestions: boolean;
  setShowSeedSuggestions: (v: boolean) => void;
  seedInputContainerRef: React.RefObject<HTMLDivElement | null>;
  addSeedChip: (title: string, isNegative?: boolean) => void;
  toggleSeedChipSign: (title: string) => void;
  removeSeedChip: (title: string) => void;
  preference: string;
  setPreference: (v: string) => void;
  plotPreference: string;
  setPlotPreference: (v: string) => void;
  audioPreference: string;
  setAudioPreference: (v: string) => void;
  togglePromptChip: (chip: string, current: string, setter: (val: string) => void) => void;
  eraSelection: string;
  setEraSelection: (v: string) => void;
  customEraInput: string;
  setCustomEraInput: (v: string) => void;
  numRecommendations: number;
  setNumRecommendations: (v: number) => void;
  visualWeight: number;
  setVisualWeight: (v: number) => void;
  plotWeight: number;
  setPlotWeight: (v: number) => void;
  audioWeight: number;
  setAudioWeight: (v: number) => void;
  diversityLambda: number;
  setDiversityLambda: (v: number) => void;
  negativeAnimeInput: string;
  setNegativeAnimeInput: (v: string) => void;
  showTuningDrawer: boolean;
  setShowTuningDrawer: (v: boolean) => void;
  exclusionMode: 'completed' | 'watching_completed' | 'all_library' | 'none';
  setExclusionMode: (v: 'completed' | 'watching_completed' | 'all_library' | 'none') => void;
  minScoreFilter: number;
  setMinScoreFilter: (v: number) => void;
  formatFilter: 'ALL' | 'TV' | 'MOVIE' | 'OVA';
  setFormatFilter: (v: 'ALL' | 'TV' | 'MOVIE' | 'OVA') => void;
  genresExcludeInput: string;
  setGenresExcludeInput: (v: string) => void;
  genresIncludeInput: string;
  setGenresIncludeInput: (v: string) => void;
  consoleExpanded: boolean;
  setConsoleExpanded: (v: boolean) => void;
  discoverLoading: boolean;
  results: AnimeRecommendation[];
  setResults: (r: AnimeRecommendation[]) => void;
  error: string | null;
  customPresets: CustomPreset[];
  onSerendipityRoll: () => void;
  onSaveCurrentSetup: () => void;
  onApplyPreset: (preset: typeof CURATED_AESTHETICS[number]) => void;
  onApplyCustomPreset: (preset: CustomPreset) => void;
  onDeleteCustomPreset: (e: React.MouseEvent, id: string) => void;
  onResetWeights: () => void;
  onSubmitDiscover: (e?: React.FormEvent) => void;
  onSelectAnime: (anime: any) => void;
  onPlayVideo: (title: string, themeUrl?: string | null) => void;
  onAddToLibrary: (anime: any, status?: string) => void;
  onSeedAsAnchor: (anime: AnimeRecommendation) => void;
  showSavePresetModal: boolean;
  setShowSavePresetModal: (v: boolean) => void;
  presetNameInput: string;
  setPresetNameInput: (v: string) => void;
  onConfirmSavePreset: (e?: React.FormEvent) => void;
}

export default function DiscoverView({
  userLibraryCount,
  useLibraryAsRef,
  setUseLibraryAsRef,
  seedChips,
  newAnchorInput,
  setNewAnchorInput,
  seedSuggestions,
  showSeedSuggestions,
  setShowSeedSuggestions,
  seedInputContainerRef,
  addSeedChip,
  toggleSeedChipSign,
  removeSeedChip,
  preference,
  setPreference,
  plotPreference,
  setPlotPreference,
  audioPreference,
  setAudioPreference,
  togglePromptChip,
  eraSelection,
  setEraSelection,
  customEraInput,
  setCustomEraInput,
  numRecommendations,
  setNumRecommendations,
  visualWeight,
  setVisualWeight,
  plotWeight,
  setPlotWeight,
  audioWeight,
  setAudioWeight,
  diversityLambda,
  setDiversityLambda,
  negativeAnimeInput,
  setNegativeAnimeInput,
  showTuningDrawer,
  setShowTuningDrawer,
  exclusionMode,
  setExclusionMode,
  minScoreFilter,
  setMinScoreFilter,
  formatFilter,
  setFormatFilter,
  genresExcludeInput,
  setGenresExcludeInput,
  genresIncludeInput,
  setGenresIncludeInput,
  consoleExpanded,
  setConsoleExpanded,
  discoverLoading,
  results,
  setResults,
  error,
  customPresets,
  onSerendipityRoll,
  onSaveCurrentSetup,
  onApplyPreset,
  onApplyCustomPreset,
  onDeleteCustomPreset,
  onResetWeights,
  onSubmitDiscover,
  onSelectAnime,
  onPlayVideo,
  onAddToLibrary,
  onSeedAsAnchor,
  showSavePresetModal,
  setShowSavePresetModal,
  presetNameInput,
  setPresetNameInput,
  onConfirmSavePreset,
}: DiscoverViewProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'anichart'>('grid');

  return (
    <>
      <div className="page-header" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.75rem' }}>
              <Compass size={26} color="var(--accent-primary)" />
              AI Discover Studio
            </h1>
            <p className="page-subtitle" style={{ fontSize: '0.85rem' }}>
              Cross-modal aesthetic discovery blending genres, story tropes, and soundtrack vibes.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="studio-secondary-btn"
              onClick={onSerendipityRoll}
              title="Roll randomized high-novelty aesthetic combination"
              style={{ padding: '8px 14px', fontSize: '0.82rem' }}
            >
              <Dices size={15} /> Surprise Me
            </button>
            <button
              type="button"
              className="studio-secondary-btn"
              onClick={onSaveCurrentSetup}
              title="Save current setup as a custom preset"
              style={{ padding: '8px 14px', fontSize: '0.82rem' }}
            >
              <Star size={15} /> + Save Custom Preset
            </button>
          </div>
        </div>
      </div>

      {/* SYNTHESIS CONSOLE */}
      <div className="discover-studio-card">
        <form onSubmit={(e) => onSubmitDiscover(e)}>
          {results.length > 0 && !consoleExpanded ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.84rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                <span><strong>Seeds:</strong> {seedChips.length > 0 ? seedChips.map(c => `${c.isNegative ? '-' : '+'}${c.title}`).join(', ') : (useLibraryAsRef ? 'Library Baseline' : 'None (Pure Prompt)')}</span>
                <span>•</span>
                <span><strong>Vibe:</strong> {preference || 'Any'}</span>
                {plotPreference && <><span>•</span><span><strong>Story:</strong> {plotPreference}</span></>}
                {exclusionMode !== 'none' && <><span>•</span><span style={{ color: 'var(--accent-primary)' }}>✓ {exclusionMode === 'completed' ? 'Completed Hidden' : exclusionMode === 'watching_completed' ? 'Watched Hidden' : 'Library Hidden'}</span></>}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="studio-secondary-btn"
                  onClick={() => setConsoleExpanded(true)}
                  style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                >
                  Adjust Prompts ▾
                </button>
                <button
                  type="submit"
                  className="synthesize-cta-btn"
                  disabled={discoverLoading}
                  style={{ padding: '7px 16px', fontSize: '0.82rem' }}
                >
                  <Sparkles size={13} /> Re-Synthesize
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="anchor-deck-container">
                <div className="anchor-header">
                  <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '6px', margin: 0, fontSize: '0.8rem', letterSpacing: '0.04em' }}>
                    <Star size={13} color="var(--accent-primary)" />
                    <span>REFERENCE TASTE SEEDS</span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                      ({useLibraryAsRef ? `${userLibraryCount} library + ` : ''}{seedChips.length} seeds)
                    </span>
                  </label>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <select
                      value={exclusionMode}
                      onChange={(e: any) => setExclusionMode(e.target.value)}
                      className="studio-select"
                      title="Filter out completed or in-library anime"
                    >
                      <option value="completed" style={{ background: '#111318' }}>Hide Completed</option>
                      <option value="watching_completed" style={{ background: '#111318' }}>Hide Watched & Watching</option>
                      <option value="all_library" style={{ background: '#111318' }}>Hide Entire Library</option>
                      <option value="none" style={{ background: '#111318' }}>Show All (No Exclusions)</option>
                    </select>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Use Library</span>
                      <div
                        className={`toggle-switch ${useLibraryAsRef ? 'on' : 'off'}`}
                        onClick={() => setUseLibraryAsRef(!useLibraryAsRef)}
                        style={{
                          width: '32px', height: '17px', borderRadius: '10px',
                          background: useLibraryAsRef ? 'var(--accent-primary)' : 'rgba(255,255,255,0.2)',
                          position: 'relative', cursor: 'pointer', transition: '0.3s'
                        }}
                        title="Toggle personal library scoring simultaneously with custom anime seeds"
                      >
                        <div style={{
                          width: '13px', height: '13px', borderRadius: '50%', background: 'white',
                          position: 'absolute', top: '2px', left: useLibraryAsRef ? '17px' : '2px', transition: '0.3s'
                        }} />
                      </div>
                    </div>

                    {results.length > 0 && (
                      <button
                        type="button"
                        className="studio-toggle-link"
                        onClick={() => setConsoleExpanded(false)}
                      >
                        ▲ Minimize
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ position: 'relative', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', padding: '6px 12px', background: 'rgba(0,0,0,0.22)', border: '1px solid var(--border-specular)', borderRadius: '10px', minHeight: '40px' }}>
                  {useLibraryAsRef && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '2px 8px', borderRadius: '6px', background: 'rgba(255,255,255,0.06)', border: '1px dashed rgba(255,255,255,0.2)', fontSize: '0.74rem', color: 'var(--accent-primary)' }}>
                      <Library size={11} /> Library Baseline Active
                    </span>
                  )}

                  {seedChips.map(chip => (
                    <span key={chip.title} className={`seed-chip ${chip.isNegative ? 'negative' : 'positive'}`}>
                      <span
                        className="seed-chip-sign"
                        onClick={() => toggleSeedChipSign(chip.title)}
                        title={chip.isNegative ? 'Negative repulsor (click to toggle positive seed)' : 'Positive seed (click to toggle negative repulsor)'}
                      >
                        {chip.isNegative ? '−' : '+'}
                      </span>
                      <span>{chip.title}</span>
                      <span
                        className="seed-chip-remove"
                        onClick={() => removeSeedChip(chip.title)}
                        title="Remove seed"
                      >
                        ×
                      </span>
                    </span>
                  ))}

                  <div ref={seedInputContainerRef} style={{ position: 'relative', flex: 1, minWidth: '170px' }}>
                    <input
                      type="text"
                      placeholder={seedChips.length === 0 ? 'Type anime seed (or leave empty for pure-prompt) and press Enter...' : '+ add seed (+ / -)...'}
                      value={newAnchorInput}
                      onChange={(e) => setNewAnchorInput(e.target.value)}
                      onFocus={() => { if (seedSuggestions.length > 0 && newAnchorInput.trim().length >= 2) setShowSeedSuggestions(true); }}
                      onBlur={() => { setTimeout(() => setShowSeedSuggestions(false), 200); }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          if (newAnchorInput.trim()) {
                            addSeedChip(newAnchorInput.trim(), false);
                          }
                        } else if (e.key === 'Escape') {
                          setShowSeedSuggestions(false);
                        }
                      }}
                      style={{ width: '100%', background: 'transparent', border: 'none', color: '#FFFFFF', outline: 'none', fontSize: '0.85rem' }}
                    />

                    {showSeedSuggestions && seedSuggestions.length > 0 && (
                      <div className="seed-suggestions-dropdown">
                        {seedSuggestions.map(s => (
                          <div
                            key={s.mal_id}
                            className="seed-suggestion-item"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              addSeedChip(s.title_english || s.title, false);
                            }}
                          >
                            <span>{s.title_english || s.title}</span>
                            {s.year && <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{s.year}</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="multimodal-prompt-grid" style={{ marginTop: '12px', gap: '12px' }}>
                <div className="modality-card" style={{ padding: '12px 14px', gap: '6px' }}>
                  <div className="modality-title" style={{ fontSize: '0.78rem' }}>
                    <Tags size={13} color="var(--accent-primary)" />
                    <span>Genres & Aesthetic</span>
                  </div>
                  <input
                    type="text"
                    className="modality-input"
                    placeholder="e.g. Action, Cyberpunk, Watercolor Pastel, Sci-Fi..."
                    value={preference}
                    onChange={(e) => setPreference(e.target.value)}
                    style={{ fontSize: '0.85rem', padding: '5px 0' }}
                  />
                  <div className="prompt-chips-flow">
                    {GENRE_CHIPS.map(chip => (
                      <button
                        key={chip}
                        type="button"
                        className={`prompt-suggestion-chip ${preference.toLowerCase().includes(chip.toLowerCase()) ? 'active' : ''}`}
                        onClick={() => togglePromptChip(chip, preference, setPreference)}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="modality-card" style={{ padding: '12px 14px', gap: '6px' }}>
                  <div className="modality-title" style={{ fontSize: '0.78rem' }}>
                    <BookOpen size={13} color="var(--accent-primary)" />
                    <span>Story & Theme</span>
                  </div>
                  <input
                    type="text"
                    className="modality-input"
                    placeholder="e.g. Space bounty hunters, time loop..."
                    value={plotPreference}
                    onChange={(e) => setPlotPreference(e.target.value)}
                    style={{ fontSize: '0.85rem', padding: '5px 0' }}
                  />
                  <div className="prompt-chips-flow">
                    {PLOT_CHIPS.map(chip => (
                      <button
                        key={chip}
                        type="button"
                        className={`prompt-suggestion-chip ${plotPreference.toLowerCase().includes(chip.toLowerCase()) ? 'active' : ''}`}
                        onClick={() => togglePromptChip(chip, plotPreference, setPlotPreference)}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="modality-card" style={{ padding: '12px 14px', gap: '6px' }}>
                  <div className="modality-title" style={{ fontSize: '0.78rem' }}>
                    <Music size={13} color="var(--accent-secondary)" />
                    <span>Acoustic Vibe</span>
                  </div>
                  <input
                    type="text"
                    className="modality-input"
                    placeholder="e.g. Smooth jazz sax, melancholic piano..."
                    value={audioPreference}
                    onChange={(e) => setAudioPreference(e.target.value)}
                    style={{ fontSize: '0.85rem', padding: '5px 0' }}
                  />
                  <div className="prompt-chips-flow">
                    {AUDIO_CHIPS.map(chip => (
                      <button
                        key={chip}
                        type="button"
                        className={`prompt-suggestion-chip ${audioPreference.toLowerCase().includes(chip.toLowerCase()) ? 'active' : ''}`}
                        onClick={() => togglePromptChip(chip, audioPreference, setAudioPreference)}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="synthesis-control-bar" style={{ marginTop: '14px', paddingTop: '12px' }}>
                <div className="synthesis-left-controls" style={{ gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CalendarRange size={13} color="var(--text-muted)" />
                    <select
                      value={eraSelection}
                      onChange={(e) => setEraSelection(e.target.value)}
                      className="studio-select"
                      title="Filter recommendations by era or year"
                    >
                      <option value="" style={{ background: '#111318' }}>Any Era</option>
                      <option value="1995" style={{ background: '#111318' }}>80s & 90s Retro</option>
                      <option value="2006" style={{ background: '#111318' }}>2000s Classic</option>
                      <option value="2015" style={{ background: '#111318' }}>2010s Hits</option>
                      <option value="2023" style={{ background: '#111318' }}>2020s Modern</option>
                      <option value="custom" style={{ background: '#111318' }}>Custom Year / Range...</option>
                    </select>
                    {eraSelection === 'custom' && (
                      <input
                        type="text"
                        placeholder="e.g. 1998 or 1980-2026"
                        value={customEraInput}
                        onChange={(e) => setCustomEraInput(e.target.value)}
                        style={{ width: '120px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-specular)', borderRadius: '6px', color: '#FFFFFF', padding: '4px 8px', fontSize: '0.75rem' }}
                      />
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Filter size={13} color="var(--text-muted)" />
                    <div className="quick-pills-wrapper">
                      {[12, 24, 48].map(cnt => (
                        <button
                          key={cnt}
                          type="button"
                          className={`quick-pill-btn ${numRecommendations === cnt ? 'active' : ''}`}
                          onClick={() => setNumRecommendations(cnt)}
                          style={{ padding: '4px 9px', fontSize: '0.74rem' }}
                        >
                          {cnt}
                        </button>
                      ))}
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={numRecommendations}
                        onChange={(e) => setNumRecommendations(Math.max(1, Math.min(100, parseInt(e.target.value, 10) || 12)))}
                        className="studio-number-input"
                        title="Custom result count (1-100)"
                      />
                    </div>
                  </div>
                </div>

                <div className="synthesis-right-controls" style={{ gap: '8px' }}>
                  <button
                    type="button"
                    className={`quick-pill-btn ${showTuningDrawer ? 'active' : ''}`}
                    onClick={() => setShowTuningDrawer(!showTuningDrawer)}
                    title="Toggle neural weights & hard filters"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', fontSize: '0.78rem' }}
                  >
                    <Sliders size={12} />
                    AI Weights & Filters
                  </button>
                  <button
                    type="button"
                    className="quick-pill-btn"
                    onClick={onSaveCurrentSetup}
                    title="Save current prompts and weights as a custom preset"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', fontSize: '0.78rem' }}
                  >
                    <Star size={12} />
                    Save Preset
                  </button>
                  <button
                    type="submit"
                    className="synthesize-cta-btn"
                    disabled={discoverLoading}
                    style={{ padding: '8px 20px', fontSize: '0.88rem' }}
                  >
                    <Sparkles size={15} />
                    {discoverLoading ? 'Synthesizing...' : 'Synthesize Resonance'}
                  </button>
                </div>
              </div>

              {showTuningDrawer && (
                <div className="tuning-drawer-panel" style={{ marginTop: '14px', padding: '14px 18px', gap: '14px' }}>
                  <div className="slider-control-item">
                    <div className="slider-label-row">
                      <span>Genre Resonance Weight (CLIP)</span>
                      <span className="slider-value-badge">{Math.round(visualWeight * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={visualWeight}
                      onChange={(e) => setVisualWeight(parseFloat(e.target.value))}
                      className="studio-range-slider"
                    />
                  </div>

                  <div className="slider-control-item">
                    <div className="slider-label-row">
                      <span>Story Narrative Weight (MiniLM)</span>
                      <span className="slider-value-badge">{Math.round(plotWeight * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={plotWeight}
                      onChange={(e) => setPlotWeight(parseFloat(e.target.value))}
                      className="studio-range-slider"
                    />
                  </div>

                  <div className="slider-control-item">
                    <div className="slider-label-row">
                      <span>Acoustic Vibe Weight (CLAP)</span>
                      <span className="slider-value-badge">{Math.round(audioWeight * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={audioWeight}
                      onChange={(e) => setAudioWeight(parseFloat(e.target.value))}
                      className="studio-range-slider"
                    />
                  </div>

                  <div className="slider-control-item">
                    <div className="slider-label-row">
                      <span>Novelty / Discovery Horizon</span>
                      <span className="slider-value-badge">
                        {diversityLambda >= 0.75 ? 'Safe & Familiar' : diversityLambda <= 0.55 ? 'Bold & Adventurous' : 'Balanced (0.68)'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.45"
                      max="0.85"
                      step="0.05"
                      value={diversityLambda}
                      onChange={(e) => setDiversityLambda(parseFloat(e.target.value))}
                      className="studio-range-slider"
                    />
                  </div>

                  <div className="slider-control-item">
                    <div className="slider-label-row">
                      <span>Minimum MAL Score</span>
                      <span className="slider-value-badge">{minScoreFilter > 0 ? `${minScoreFilter.toFixed(1)}+` : 'Any'}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="8.5"
                      step="0.5"
                      value={minScoreFilter}
                      onChange={(e) => setMinScoreFilter(parseFloat(e.target.value))}
                      className="studio-range-slider"
                    />
                  </div>

                  <div className="slider-control-item">
                    <div className="slider-label-row">
                      <span>Format</span>
                      <span className="slider-value-badge">{formatFilter}</span>
                    </div>
                    <div style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
                      {(['ALL', 'TV', 'MOVIE', 'OVA'] as const).map(fmt => (
                        <button
                          key={fmt}
                          type="button"
                          className={`quick-pill-btn ${formatFilter === fmt ? 'active' : ''}`}
                          onClick={() => setFormatFilter(fmt)}
                          style={{ padding: '3px 8px', fontSize: '0.72rem', flex: 1 }}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ gridColumn: '1 / -1', paddingTop: '8px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
                    <div>
                      <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Tags size={12} color="var(--accent-primary)" />
                        <span>Require Genres (comma-separated):</span>
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Action, Fantasy, Sci-Fi..."
                        value={genresIncludeInput}
                        onChange={(e) => setGenresIncludeInput(e.target.value)}
                        style={{ width: '100%', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-specular)', borderRadius: '6px', color: '#FFFFFF', padding: '6px 10px', fontSize: '0.8rem', marginTop: '4px' }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <FilterX size={12} color="var(--accent-secondary)" />
                        <span>Exclude Genres (comma-separated):</span>
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Harem, Ecchi, Kids..."
                        value={genresExcludeInput}
                        onChange={(e) => setGenresExcludeInput(e.target.value)}
                        style={{ width: '100%', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-specular)', borderRadius: '6px', color: '#FFFFFF', padding: '6px 10px', fontSize: '0.8rem', marginTop: '4px' }}
                      />
                    </div>
                  </div>

                  <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', paddingTop: '8px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '240px' }}>
                      <FilterX size={13} color="var(--accent-secondary)" />
                      <input
                        type="text"
                        placeholder="Negative repulsor titles (e.g. Bleach, Naruto)..."
                        value={negativeAnimeInput}
                        onChange={(e) => setNegativeAnimeInput(e.target.value)}
                        style={{ flex: 1, background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border-specular)', borderRadius: '6px', color: '#FFFFFF', padding: '5px 8px', fontSize: '0.8rem' }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={onResetWeights}
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-specular)', color: 'var(--text-secondary)', padding: '5px 10px', borderRadius: '6px', fontSize: '0.75rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    >
                      <RefreshCw size={11} /> Reset Defaults
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {error && (
            <div style={{ marginTop: '12px', padding: '8px 12px', background: 'rgba(239, 68, 68, 0.15)', border: '1px solid #ef4444', borderRadius: '8px', color: '#fca5a5', fontSize: '0.82rem' }}>
              {error}
            </div>
          )}
        </form>
      </div>

      {results.length === 0 && !discoverLoading && (
        <div className="vibe-matrix-section">
          <div className="vibe-matrix-header">
            <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.15rem', margin: 0 }}>
              <Sparkles size={18} color="var(--accent-primary)" />
              Curated Aesthetic Presets
            </h2>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
              1-Click multimodal neural synthesis
            </span>
          </div>

          <div className="vibe-matrix-grid">
            {customPresets.map((preset) => (
              <div
                key={preset.id}
                className="vibe-preset-card"
                onClick={() => onApplyCustomPreset(preset)}
                title={`Custom preset: ${preset.title}`}
              >
                <div className="vibe-preset-title-row">
                  <span className="vibe-preset-title">{preset.title}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span className="vibe-preset-badge" style={{ color: 'var(--accent-primary)', borderColor: 'var(--accent-primary)' }}>
                      ★ {preset.badge}
                    </span>
                    <button
                      type="button"
                      className="custom-preset-delete-btn"
                      onClick={(e) => onDeleteCustomPreset(e, preset.id)}
                      title="Delete custom preset"
                    >
                      ×
                    </button>
                  </div>
                </div>

                <div className="vibe-preset-desc">
                  {preset.description}
                </div>

                <div className="vibe-preset-cta">
                  <span>Load Custom Setup</span>
                  <Sparkles size={13} />
                </div>
              </div>
            ))}

            {CURATED_AESTHETICS.map((preset, idx) => (
              <div
                key={idx}
                className="vibe-preset-card"
                onClick={() => onApplyPreset(preset)}
              >
                <div className="vibe-preset-title-row">
                  <span className="vibe-preset-title">{preset.title}</span>
                  <span className="vibe-preset-badge">
                    {preset.badge}
                  </span>
                </div>

                <div className="vibe-preset-desc">
                  {preset.description}
                </div>

                <div className="vibe-preset-cta">
                  <span>Synthesize Recipe</span>
                  <Sparkles size={13} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="results-section">
        {results.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
            <h2 className="section-title" style={{ margin: 0 }}>
              <Sparkles size={20} color="var(--accent-primary)" /> Synthesized Recommendations ({results.length})
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div className="view-toggle">
                <button type="button" className={`view-toggle-btn ${viewMode === 'grid' ? 'active' : ''}`} onClick={() => setViewMode('grid')} title="Grid View">
                  <LayoutGrid size={15} />
                </button>
                <button type="button" className={`view-toggle-btn ${viewMode === 'anichart' ? 'active' : ''}`} onClick={() => setViewMode('anichart')} title="Detailed AniChart View">
                  <Columns2 size={15} />
                </button>
              </div>
              <button
                type="button"
                className="studio-secondary-btn"
                onClick={() => setResults([])}
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
              >
                Clear Results
              </button>
            </div>
          </div>
        )}

        {discoverLoading ? (
          <div className="loader-container">
            <div className="spinner"></div>
            <p style={{ marginTop: '16px', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Synthesizing cross-modal vectors & calculating MMR diversity...
            </p>
          </div>
        ) : results.length > 0 && viewMode === 'anichart' ? (
          <div className="anichart-grid">
            {results.map((anime, idx) => {
              const overallPct = Math.round((anime.similarity || 0) * 100);
              const visPct = Math.round((anime.visual_similarity ?? anime.similarity ?? 0) * 100);
              const plotPct = anime.plot_similarity != null ? Math.round(anime.plot_similarity * 100) : null;
              const audioPct = anime.audio_similarity != null ? Math.round(anime.audio_similarity * 100) : null;
              const tierClass = getTasteBadgeTierClass(overallPct);

              return (
                <div key={anime.mal_id || idx} className="anichart-card" onClick={() => onSelectAnime(anime)}>
                  <div className="anichart-poster">
                    <div className="rank-badge" style={{ position: 'absolute', top: 0, left: 0, background: 'var(--accent-primary)', color: '#ffffff', fontWeight: 'bold', padding: '3px 7px', zIndex: 10, borderBottomRightRadius: '8px', fontSize: '0.8rem' }}>
                      #{anime.rank || idx + 1}
                    </div>
                    <div
                      className={`taste-match-badge ${tierClass}`}
                      style={{ position: 'absolute', bottom: '8px', right: '8px', zIndex: 10, padding: '2px 7px', borderRadius: '10px', fontSize: '0.72rem', fontWeight: 800 }}
                    >
                      {overallPct}%
                    </div>
                    {anime.cover_url ? (
                      <img src={resolveMediaUrl(anime.cover_url)} alt={anime.title} loading="lazy" />
                    ) : (
                      <div className="anime-card-placeholder" style={{ height: '100%' }}><ImageIcon size={28} /></div>
                    )}
                  </div>
                  <div className="anichart-body">
                    <div className="anichart-header">
                      <h3 className="anichart-title" title={anime.title}>{anime.title}</h3>
                      {anime.score && (
                        <span style={{ fontSize: '0.78rem', color: '#FBBF24', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}>
                          <Star size={12} fill="#FBBF24" color="#FBBF24" /> {anime.score.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <div className="anichart-submeta">
                      {anime.studio && (
                        <span className="anichart-studio"><Building2 size={12} /> {anime.studio}</span>
                      )}
                      <span>{anime.year || '?'}</span>
                      <span>• {anime.episodes === 1 ? 'Movie' : (anime.episodes ? `${anime.episodes} EP` : '? EP')}</span>
                    </div>
                    {anime.match_reason && (
                      <div className="match-reason-badge" style={{ margin: '2px 0' }}>
                        <Sparkles size={10} color="var(--accent-primary)" />
                        <span>{anime.match_reason}</span>
                      </div>
                    )}
                    <p className="anichart-synopsis">{cleanSynopsis(anime.synopsis)}</p>
                    <div style={{ display: 'flex', gap: '8px', fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                      <span>Vis {visPct}%</span>
                      {plotPct !== null && <span>• Plot {plotPct}%</span>}
                      {audioPct !== null && <span>• Audio {audioPct}%</span>}
                    </div>
                    {anime.genres && (
                      <div className="anichart-genres">
                        {anime.genres.split(',').slice(0, 4).map((g, gi) => (
                          <span key={gi} className="anichart-genre-pill">{g.trim()}</span>
                        ))}
                      </div>
                    )}
                    <div className="anichart-footer">
                      <button
                        type="button"
                        className="card-quick-action-btn"
                        onClick={(e) => { e.stopPropagation(); onPlayVideo(anime.title, anime.theme_url); }}
                      >
                        <Play size={11} fill="white" /> Play
                      </button>
                      <button
                        type="button"
                        className="card-quick-action-btn"
                        onClick={(e) => { e.stopPropagation(); onAddToLibrary(anime, 'Plan to Watch'); }}
                      >
                        <Plus size={11} /> Plan
                      </button>
                      <button
                        type="button"
                        className="card-quick-action-btn"
                        onClick={(e) => { e.stopPropagation(); onSeedAsAnchor(anime); }}
                      >
                        <Target size={11} /> Seed
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : results.length > 0 ? (
          <div className="anime-grid">
            {results.map((anime, idx) => {
              const overallPct = Math.round((anime.similarity || 0) * 100);
              const visPct = Math.round((anime.visual_similarity ?? anime.similarity ?? 0) * 100);
              const plotPct = anime.plot_similarity != null ? Math.round(anime.plot_similarity * 100) : null;
              const audioPct = anime.audio_similarity != null ? Math.round(anime.audio_similarity * 100) : null;
              const tierClass = getTasteBadgeTierClass(overallPct);

              return (
                <div key={anime.mal_id || idx} className="anikoto-card" onClick={() => onSelectAnime(anime)}>
                  <div className="poster-container">
                    <div className="rank-badge" style={{ position: 'absolute', top: 0, left: 0, background: 'var(--accent-primary)', color: '#ffffff', fontWeight: 'bold', padding: '4px 8px', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10, borderBottomRightRadius: '8px', fontSize: '0.88rem' }}>
                      #{anime.rank || idx + 1}
                    </div>

                    <div
                      className={`taste-match-badge ${tierClass}`}
                      style={{ position: 'absolute', top: '8px', right: '8px', zIndex: 10, padding: '3px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: 800 }}
                    >
                      {overallPct}%
                    </div>

                    {anime.cover_url ? (
                      <img src={resolveMediaUrl(anime.cover_url)} alt={anime.title} loading="lazy" />
                    ) : (
                      <div className="anime-card-placeholder">
                        <ImageIcon size={32} />
                      </div>
                    )}

                    <div className="ep-status-overlay">
                      <span className="ep-sub"><Type size={10} style={{ marginRight: '2px' }} />{anime.episodes || '?'}</span>
                      {anime.score && <span className="ep-dub" style={{ background: 'rgba(0,0,0,0.8)' }}><Star size={10} fill="gold" color="gold" style={{ marginRight: '2px' }} />{anime.score.toFixed(1)}</span>}
                    </div>

                    <div className="poster-hover-details">
                      <h4 className="hover-title">{anime.title}</h4>
                      <div className="hover-meta">
                        <span>{anime.year || '?'}</span>
                        <span>•</span>
                        <span>{anime.episodes === 1 ? 'Movie' : (anime.episodes ? `${anime.episodes} EPS` : '? EPS')}</span>
                      </div>

                      {anime.match_reason ? (
                        <div className="match-reason-badge">
                          <Sparkles size={11} color="var(--accent-primary)" />
                          <span>{anime.match_reason}</span>
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.82rem', color: 'var(--accent-primary)', marginBottom: '8px', fontWeight: 700 }}>
                          {overallPct}% Multimodal Match
                        </div>
                      )}

                      <div className="multimodal-dna-bars">
                        <div className="dna-meter-row">
                          <span>Visual</span>
                          <span>{visPct}%</span>
                        </div>
                        <div className="dna-meter-bar">
                          <div className="dna-meter-fill" style={{ width: `${Math.min(100, Math.max(5, visPct))}%` }} />
                        </div>

                        {plotPct !== null && (
                          <>
                            <div className="dna-meter-row" style={{ marginTop: '4px' }}>
                              <span>Narrative</span>
                              <span>{plotPct}%</span>
                            </div>
                            <div className="dna-meter-bar">
                              <div className="dna-meter-fill" style={{ width: `${Math.min(100, Math.max(5, plotPct))}%`, background: 'var(--accent-primary)' }} />
                            </div>
                          </>
                        )}

                        {audioPct !== null && (
                          <>
                            <div className="dna-meter-row" style={{ marginTop: '4px' }}>
                              <span>Acoustic</span>
                              <span>{audioPct}%</span>
                            </div>
                            <div className="dna-meter-bar">
                              <div className="dna-meter-fill" style={{ width: `${Math.min(100, Math.max(5, audioPct))}%`, background: 'var(--accent-secondary)' }} />
                            </div>
                          </>
                        )}
                      </div>

                      <div className="card-quick-actions-row">
                        <button
                          type="button"
                          className="card-quick-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayVideo(anime.title, anime.theme_url);
                          }}
                          title="Play theme song or trailer"
                        >
                          <Play size={11} fill="white" /> Play
                        </button>
                        <button
                          type="button"
                          className="card-quick-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddToLibrary(anime, 'Plan to Watch');
                          }}
                          title="Add to Plan to Watch"
                        >
                          <Plus size={11} /> Plan
                        </button>
                        <button
                          type="button"
                          className="card-quick-action-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSeedAsAnchor(anime);
                          }}
                          title="Seed as reference anchor and re-synthesize"
                        >
                          <Target size={11} /> Seed
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="card-info">
                    <h3 className="card-title" title={anime.title}>{anime.title}</h3>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {showSavePresetModal && (
        <div className="modal-overlay" onClick={() => setShowSavePresetModal(false)}>
          <div
            className="modal-content"
            onClick={e => e.stopPropagation()}
            style={{
              maxWidth: '520px',
              width: '92%',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-specular)',
              borderRadius: '20px',
              padding: '28px 24px',
              boxShadow: 'var(--shadow-elevated)',
              backdropFilter: 'blur(20px)',
              aspectRatio: 'auto',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  background: 'var(--accent-ai-gradient)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#FFFFFF',
                  boxShadow: 'var(--shadow-glow-blue)'
                }}>
                  <Star size={20} fill="#FFFFFF" />
                </div>
                <div>
                  <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.3px' }}>
                    Save Custom Setup as Preset
                  </h2>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                    Persists your prompt parameters, reference seeds, and AI weights
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSavePresetModal(false)}
                style={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid var(--border-specular)',
                  borderRadius: '10px',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s ease',
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={onConfirmSavePreset}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                  Preset Title
                </label>
                <input
                  type="text"
                  autoFocus
                  value={presetNameInput}
                  onChange={(e) => setPresetNameInput(e.target.value)}
                  placeholder="e.g. Cyberpunk Noir 2026..."
                  style={{
                    width: '100%',
                    background: 'rgba(255, 255, 255, 0.04)',
                    border: '1px solid var(--border-specular)',
                    borderRadius: '10px',
                    color: '#FFFFFF',
                    padding: '10px 14px',
                    fontSize: '0.92rem',
                    outline: 'none',
                  }}
                />
              </div>

              <div style={{
                background: 'rgba(0,0,0,0.22)',
                borderRadius: '12px',
                padding: '14px',
                marginBottom: '22px',
                border: '1px solid rgba(255,255,255,0.06)',
                fontSize: '0.8rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Genres:</span>
                  <span style={{ color: 'var(--accent-primary)', fontWeight: 600, maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {preference || 'None'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Story & Theme:</span>
                  <span style={{ color: 'var(--text-primary)', maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {plotPreference || 'None'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Acoustic Vibe:</span>
                  <span style={{ color: 'var(--accent-secondary)', maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {audioPreference || 'None'}
                  </span>
                </div>
                {seedChips.length > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Seeds:</span>
                    <span style={{ color: 'var(--text-primary)', maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {seedChips.map(c => (c.isNegative ? '− ' : '+ ') + c.title).join(', ')}
                    </span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '6px', borderTop: '1px solid rgba(255,255,255,0.05)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  <span>Weights: Genre {Math.round(visualWeight * 100)}% • Story {Math.round(plotWeight * 100)}% • Audio {Math.round(audioWeight * 100)}%</span>
                  <span>Era: {eraSelection || 'Any'}</span>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowSavePresetModal(false)}
                  className="studio-secondary-btn"
                  style={{ padding: '9px 18px', fontSize: '0.85rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="synthesize-cta-btn"
                  style={{ padding: '9px 22px', fontSize: '0.85rem' }}
                >
                  Save Preset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

