import { useState, useEffect, useRef } from 'react';
import { API_BASE, CURATED_AESTHETICS } from '../types';
import type { AnimeRecommendation, CustomPreset } from '../types';

interface UseDiscoverOptions {
  safeMode: boolean;
  showToast: (msg: string, durationMs?: number) => void;
}

export function useDiscover({ safeMode, showToast }: UseDiscoverOptions) {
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
  const seedInputContainerRef = useRef<HTMLDivElement>(null);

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
    showToast('Reset AI neural weights and filters to default', 2500);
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
    showToast(`🎲 Serendipity Roll: Synthesizing "${randomPreset.title}"`, 3000);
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
    showToast(`🎯 Seeded "${anime.title}" as primary Reference Anchor`, 3000);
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
    showToast(`★ Saved custom preset "${name}"`, 3000);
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
    showToast('Deleted custom preset', 2500);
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
    showToast(`✦ Loaded preset "${preset.title}"`, 3000);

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

  return {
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
    showSavePresetModal,
    setShowSavePresetModal,
    presetNameInput,
    setPresetNameInput,
    handleSerendipityRoll,
    handleSaveCurrentSetup,
    handleApplyPreset,
    handleApplyCustomPreset,
    handleDeleteCustomPreset,
    resetWeightsToDefault,
    handleDiscoverSubmit,
    seedAsAnchor,
    handleConfirmSavePreset,
  };
}
