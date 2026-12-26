import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, Home, Compass, Library, BarChart2, Palette, ShieldCheck, RefreshCw, Shuffle, X, Sparkles, ArrowRight, Monitor, Trash2
} from 'lucide-react';
import { API_BASE, fuzzyMatchTitle, resolveMediaUrl } from '../types';

interface CommandAction {
  id: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  userLibrary: any[];
  safeMode: boolean;
  onSelectAnime: (anime: any) => void;
  onNavigate: (tab: string) => void;
  onOpenStats: () => void;
  onOpenThemes: () => void;
  onToggleSafeMode: () => void;
  onTriggerOta: () => void;
  onRandomAnime: () => void;
  onSearchCatalog: (query: string) => void;
  desktopEntrySupported?: boolean;
  desktopEntryInstalled?: boolean;
  onToggleDesktopEntry?: () => void;
}

type PaletteEntry =
  | { kind: 'library'; item: any }
  | { kind: 'catalog'; item: any }
  | { kind: 'action'; action: CommandAction };

export default function CommandPalette({
  isOpen,
  onClose,
  userLibrary,
  safeMode,
  onSelectAnime,
  onNavigate,
  onOpenStats,
  onOpenThemes,
  onToggleSafeMode,
  onTriggerOta,
  onRandomAnime,
  onSearchCatalog,
  desktopEntrySupported = false,
  desktopEntryInstalled = false,
  onToggleDesktopEntry,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [catalogResults, setCatalogResults] = useState<any[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setCatalogResults([]);
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setCatalogResults([]);
      setLoadingCatalog(false);
      return;
    }

    const controller = new AbortController();
    setLoadingCatalog(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `${API_BASE}/api/search?q=${encodeURIComponent(trimmed)}&limit=8&nsfw=${!safeMode}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!controller.signal.aborted && data.status === 'success') {
          setCatalogResults(data.results || []);
        }
      } catch {
        // Ignore aborted or transient fetch errors
      } finally {
        if (!controller.signal.aborted) setLoadingCatalog(false);
      }
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, query, safeMode]);

  const actions: CommandAction[] = useMemo(() => {
    const baseActions: CommandAction[] = [
    {
      id: 'nav-home',
      label: 'Go to Home',
      hint: 'View feed',
      icon: <Home size={16} />,
      run: () => { onNavigate('home'); onClose(); },
    },
    {
      id: 'nav-discover',
      label: 'Open AI Discover Studio',
      hint: 'Multimodal search',
      icon: <Compass size={16} />,
      run: () => { onNavigate('discover'); onClose(); },
    },
    {
      id: 'nav-library',
      label: 'Open My Library',
      hint: `${userLibrary.length} items`,
      icon: <Library size={16} />,
      run: () => { onNavigate('library'); onClose(); },
    },
    {
      id: 'nav-search',
      label: 'Open Full Catalog Search',
      hint: 'Advanced filters',
      icon: <Search size={16} />,
      run: () => { onNavigate('search'); onClose(); },
    },
    {
      id: 'open-stats',
      label: 'Open Taste DNA & Analytics Hub',
      hint: 'Charts & Backlog AI',
      icon: <BarChart2 size={16} />,
      run: () => { onNavigate('library'); onOpenStats(); onClose(); },
    },
    {
      id: 'open-themes',
      label: 'Open Color Aesthetic Studio',
      hint: '12 OLED themes',
      icon: <Palette size={16} />,
      run: () => { onOpenThemes(); onClose(); },
    },
    {
      id: 'toggle-safe',
      label: safeMode ? 'Disable Safe Mode (Show 18+ NSFW)' : 'Enable Safe Mode (Hide 18+)',
      hint: safeMode ? 'Currently Safe' : 'Currently NSFW',
      icon: <ShieldCheck size={16} />,
      run: () => { onToggleSafeMode(); onClose(); },
    },
    {
      id: 'trigger-ota',
      label: 'Sync Catalog OTA',
      hint: 'AniList & live embeddings',
      icon: <RefreshCw size={16} />,
      run: () => { onTriggerOta(); onClose(); },
    },
    {
      id: 'random-anime',
      label: 'Surprise Me (Random Anime)',
      hint: 'O(1) instant roll',
      icon: <Shuffle size={16} />,
      run: () => { onRandomAnime(); onClose(); },
    },
  ];
    if (desktopEntrySupported && onToggleDesktopEntry) {
      baseActions.push({
        id: 'toggle-desktop-entry',
        label: desktopEntryInstalled ? 'Remove Ubuntu .desktop Shortcut' : 'Create Ubuntu .desktop Shortcut',
        hint: 'AppImage launcher',
        icon: desktopEntryInstalled ? <Trash2 size={16} /> : <Monitor size={16} />,
        run: () => { onToggleDesktopEntry(); onClose(); },
      });
    }
    return baseActions;
  }, [userLibrary.length, safeMode, onNavigate, onClose, onOpenStats, onOpenThemes, onToggleSafeMode, onTriggerOta, onRandomAnime, desktopEntrySupported, desktopEntryInstalled, onToggleDesktopEntry]);

  const libraryMatches = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return userLibrary.filter(item => item.status === 'Watching').slice(0, 4);
    }
    return userLibrary
      .filter(item =>
        fuzzyMatchTitle(trimmed, item.title, item.title_english, item.title_japanese, item.anime_title) ||
        (item.genres && item.genres.toLowerCase().includes(trimmed.toLowerCase()))
      )
      .slice(0, 5);
  }, [query, userLibrary]);

  const filteredActions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return actions;
    return actions.filter(a => a.label.toLowerCase().includes(trimmed) || (a.hint && a.hint.toLowerCase().includes(trimmed)));
  }, [query, actions]);

  const flatEntries: PaletteEntry[] = useMemo(() => {
    const list: PaletteEntry[] = [];
    for (const item of libraryMatches) list.push({ kind: 'library', item });
    for (const item of catalogResults) list.push({ kind: 'catalog', item });
    for (const action of filteredActions) list.push({ kind: 'action', action });
    return list;
  }, [libraryMatches, catalogResults, filteredActions]);

  useEffect(() => {
    setActiveIndex(0);
  }, [flatEntries.length, query]);

  if (!isOpen) return null;

  const activateEntry = (entry: PaletteEntry) => {
    if (entry.kind === 'action') {
      entry.action.run();
    } else {
      onSelectAnime(entry.item);
      onClose();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatEntries.length > 0) setActiveIndex(i => (i + 1) % flatEntries.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatEntries.length > 0) setActiveIndex(i => (i - 1 + flatEntries.length) % flatEntries.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (flatEntries[activeIndex]) {
        activateEntry(flatEntries[activeIndex]);
      } else if (query.trim()) {
        onSearchCatalog(query.trim());
        onClose();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  let cursor = 0;

  return (
    <div className="command-palette-overlay" onClick={onClose}>
      <div className="command-palette-modal" onClick={e => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="command-palette-input-row">
          <Search size={18} className="command-palette-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="command-palette-input"
            placeholder="Search library, catalog, or type a command..."
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="command-palette-clear" onClick={() => setQuery('')} aria-label="Clear">
              <X size={15} />
            </button>
          )}
          <kbd className="command-palette-esc" onClick={onClose}>ESC</kbd>
        </div>

        <div className="command-palette-results">
          {libraryMatches.length > 0 && (
            <div className="command-palette-group">
              <div className="command-palette-section-title">
                {query.trim() ? 'Your Library' : 'Continue Watching'}
              </div>
              {libraryMatches.map(item => {
                const idx = cursor++;
                return (
                  <button
                    key={`lib-${item.mal_id}`}
                    type="button"
                    className={`command-palette-item ${idx === activeIndex ? 'active' : ''}`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => activateEntry({ kind: 'library', item })}
                  >
                    {item.cover_url ? (
                      <img src={resolveMediaUrl(item.cover_url)} alt="" className="command-palette-thumb" />
                    ) : (
                      <div className="command-palette-thumb placeholder"><Library size={14} /></div>
                    )}
                    <div className="command-palette-item-main">
                      <span className="command-palette-item-title">{item.title}</span>
                      <span className="command-palette-item-sub">
                        {item.status} • {item.episodes_watched || 0}/{item.total_episodes || '?'} eps
                      </span>
                    </div>
                    {item.score > 0 && <span className="command-palette-pill">★ {item.score}</span>}
                  </button>
                );
              })}
            </div>
          )}

          {(catalogResults.length > 0 || loadingCatalog) && (
            <div className="command-palette-group">
              <div className="command-palette-section-title">
                Catalog Matches {loadingCatalog ? '…' : ''}
              </div>
              {catalogResults.map(item => {
                const idx = cursor++;
                return (
                  <button
                    key={`cat-${item.mal_id}`}
                    type="button"
                    className={`command-palette-item ${idx === activeIndex ? 'active' : ''}`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => activateEntry({ kind: 'catalog', item })}
                  >
                    {item.cover_url ? (
                      <img src={resolveMediaUrl(item.cover_url)} alt="" className="command-palette-thumb" />
                    ) : (
                      <div className="command-palette-thumb placeholder"><Sparkles size={14} /></div>
                    )}
                    <div className="command-palette-item-main">
                      <span className="command-palette-item-title">{item.title}</span>
                      <span className="command-palette-item-sub">
                        {item.year || 'Unknown year'} • {item.episodes ? `${item.episodes} eps` : 'Series'}
                      </span>
                    </div>
                    {item.score ? <span className="command-palette-pill">MAL {Number(item.score).toFixed(1)}</span> : null}
                  </button>
                );
              })}
            </div>
          )}

          {filteredActions.length > 0 && (
            <div className="command-palette-group">
              <div className="command-palette-section-title">Quick Actions</div>
              {filteredActions.map(action => {
                const idx = cursor++;
                return (
                  <button
                    key={action.id}
                    type="button"
                    className={`command-palette-item ${idx === activeIndex ? 'active' : ''}`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => activateEntry({ kind: 'action', action })}
                  >
                    <span className="command-palette-action-icon">{action.icon}</span>
                    <div className="command-palette-item-main">
                      <span className="command-palette-item-title">{action.label}</span>
                    </div>
                    {action.hint && <span className="command-palette-hint">{action.hint}</span>}
                    <ArrowRight size={13} className="command-palette-arrow" />
                  </button>
                );
              })}
            </div>
          )}

          {flatEntries.length === 0 && !loadingCatalog && (
            <div className="command-palette-empty">
              No matches found. Press Enter to run a full catalog search for "{query}".
            </div>
          )}
        </div>

        <div className="command-palette-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> Navigate</span>
          <span><kbd>Enter</kbd> Select</span>
          <span><kbd>Esc</kbd> Close</span>
        </div>
      </div>
    </div>
  );
}

