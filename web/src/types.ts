export const THEMES = [
  { id: 'azure', name: 'Obsidian Azure', category: 'Default • Cyber Shonen', primary: '#00A3FF', secondary: '#FF2A85', bg: '#07080B' },
  { id: 'cyberpunk', name: 'Cyberpunk Syndicate', category: 'Neo-Tokyo Nightscape', primary: '#B026FF', secondary: '#FFDE59', bg: '#08060E' },
  { id: 'emerald', name: 'Emerald Kodama', category: 'Studio Ghibli Mystic', primary: '#00E5A3', secondary: '#F59E0B', bg: '#050B08' },
  { id: 'crimson', name: 'Blood Moon Crimson', category: 'Dark Gothic Fantasy', primary: '#FF2E56', secondary: '#A855F7', bg: '#0A0607' },
  { id: 'sunset', name: 'Sunset Mirage', category: '80s City Pop & Lo-Fi', primary: '#FF6B4A', secondary: '#A78BFA', bg: '#0A070D' },
  { id: 'titanium', name: 'Ghost Titanium', category: 'Tactical Stealth Mecha', primary: '#38BDF8', secondary: '#FB923C', bg: '#08090A' },
  { id: 'solar', name: 'Solar Flare', category: 'Super Saiyan Gold', primary: '#F59E0B', secondary: '#EF4444', bg: '#0B0804' },
  { id: 'vaporwave', name: 'Neo Tokyo Synth', category: 'Retrowave Pastel Neon', primary: '#EC4899', secondary: '#14B8A6', bg: '#09060E' },
  { id: 'amethyst', name: 'Abyssal Amethyst', category: 'Cursed Sorcery Void', primary: '#8B5CF6', secondary: '#06B6D4', bg: '#08050D' },
  { id: 'sakura', name: 'Neon Sakura Bloom', category: 'Spring Hanami Dream', primary: '#F472B6', secondary: '#38BDF8', bg: '#0A060A' },
  { id: 'arctic', name: 'Bifrost Arctic', category: 'Glacial Aurora Borealis', primary: '#38E1FF', secondary: '#818CF8', bg: '#05090F' },
  { id: 'inferno', name: "Dragon's Inferno", category: 'Molten Dragon Flame', primary: '#FF5722', secondary: '#FBBF24', bg: '#0B0604' },
  { id: 'oled', name: 'Pure OLED Black', category: 'Pitch Black • High Contrast', primary: '#38BDF8', secondary: '#F43F5E', bg: '#000000' },
] as const;

export type ThemeId = typeof THEMES[number]['id'];

export const THEME_CHART_COLORS: Record<string, string[]> = {
  azure: ['#00A3FF', '#38BDF8', '#FF2A85', '#0284C7', '#7DD3FC', '#FF66AA', '#0369A1', '#D60058'],
  cyberpunk: ['#B026FF', '#D946EF', '#FFDE59', '#9333EA', '#FACC15', '#A855F7', '#EAB308', '#7E22CE'],
  emerald: ['#00E5A3', '#34D399', '#F59E0B', '#059669', '#FBBF24', '#10B981', '#D97706', '#047857'],
  crimson: ['#FF2E56', '#FB7185', '#A855F7', '#E11D48', '#C084FC', '#BE123C', '#9333EA', '#881337'],
  sunset: ['#FF6B4A', '#FB923C', '#A78BFA', '#F97316', '#C4B5FD', '#EA580C', '#8B5CF6', '#C2410C'],
  titanium: ['#38BDF8', '#60A5FA', '#FB923C', '#0284C7', '#FDBA74', '#0369A1', '#EA580C', '#075985'],
  solar: ['#F59E0B', '#FBBF24', '#EF4444', '#D97706', '#F87171', '#B45309', '#DC2626', '#92400E'],
  vaporwave: ['#EC4899', '#F472B6', '#14B8A6', '#DB2777', '#2DD4BF', '#BE185D', '#0D9488', '#9D174D'],
  amethyst: ['#8B5CF6', '#A78BFA', '#06B6D4', '#7C3AED', '#22D3EE', '#6D28D9', '#0891B2', '#5B21B6'],
  sakura: ['#F472B6', '#F9A8D4', '#38BDF8', '#EC4899', '#7DD3FC', '#DB2777', '#0284C7', '#BE185D'],
  arctic: ['#38E1FF', '#7DD3FC', '#818CF8', '#0284C7', '#A5B4FC', '#0369A1', '#6366F1', '#075985'],
  inferno: ['#FF5722', '#FF7043', '#FBBF24', '#E64A19', '#FCD34D', '#D84315', '#F59E0B', '#BF360C'],
  oled: ['#38BDF8', '#0EA5E9', '#F43F5E', '#7DD3FC', '#FB7185', '#0284C7', '#E11D48', '#38BDF8'],
};

export const getTasteBadgeTierClass = (pct: number) => {
  if (pct >= 85) return 'tier-high';
  if (pct >= 70) return 'tier-mid';
  return 'tier-subtle';
};

const getInitialApiBase = () => {
  if (typeof window !== 'undefined') {
    const w = window as any;
    if (w.__KYORENZU_API_BASE__) return w.__KYORENZU_API_BASE__;
    const urlParams = new URLSearchParams(window.location.search);
    const qPort = urlParams.get('port');
    const port = w.__KYORENZU_PORT__ || qPort || '8000';
    return `http://localhost:${port}`;
  }
  return 'http://localhost:8000';
};

export const API_BASE = getInitialApiBase();

export const resolveMediaUrl = (url?: string | null) => {
  if (!url) return '';
  if (url.startsWith('http://localhost:8000/')) {
    return url.replace('http://localhost:8000', API_BASE);
  }
  return url;
};

export const computeCacheEpoch = (): string => {
  const epochMin = Math.floor(Date.now() / 60000);
  let hash = 0x811c9dc5;
  const str = `${epochMin}_0x43504B52`;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
};

if (typeof window !== 'undefined' && !(window as any).__cacheEpochPatched) {
  (window as any).__cacheEpochPatched = true;
  const origFetch = window.fetch;
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const epoch = computeCacheEpoch();
    if (!init) {
      init = { headers: { 'X-Cache-Epoch': epoch } };
    } else {
      init.headers = {
        ...(init.headers || {}),
        'X-Cache-Epoch': epoch,
      };
    }
    return origFetch(input, init);
  };
}

export interface AnimeRecommendation {
  mal_id?: number;
  rank?: number;
  title: string;
  title_original?: string;
  title_english?: string;
  score: number | null;
  members?: number;
  genres: string | null;
  studio?: string | null;
  synopsis?: string | null;
  year?: number | null | string;
  episodes?: number | null;
  similarity?: number;
  visual_similarity?: number | null;
  plot_similarity?: number | null;
  audio_similarity?: number | null;
  match_reason?: string | null;
  cover_url: string | null;
  theme_url?: string | null;
}

export interface CustomPreset {
  id: string;
  title: string;
  badge: string;
  description: string;
  visual: string;
  genres?: string;
  plot: string;
  audio: string;
  era: string;
  positiveSeeds: string[];
  negativeSeeds: string[];
  visualWeight?: number;
  plotWeight?: number;
  audioWeight?: number;
  diversityLambda?: number;
  minScore?: number;
  format?: string;
}

export interface CategoryRow {
  category: string;
  anime: AnimeRecommendation[];
}

export const QUICK_ANCHOR_SUGGESTIONS = [
  'Cowboy Bebop',
  'Steins;Gate',
  'Cyberpunk: Edgerunners',
  "Frieren: Beyond Journey's End",
  'Monster',
  'Akira',
];

export const GENRE_CHIPS = [
  'Action',
  'Sci-Fi',
  'Psychological',
  'Fantasy',
  'Romance',
  'Mystery',
  'Cyberpunk',
  'Slice of Life',
];
export const VISUAL_CHIPS = GENRE_CHIPS;

export const PLOT_CHIPS = [
  'Time Loop',
  'Psychological Mind Games',
  'Space Bounty Hunters',
  'Found Family',
];

export const AUDIO_CHIPS = [
  'Smooth Jazz',
  'Synthwave Electronic',
  'Melancholic Piano',
  'Lo-Fi City Pop',
];

export const ERA_PRESETS = [
  { label: 'Any Era', value: '' },
  { label: '80s/90s Retro', value: '1995' },
  { label: '2000s Classic', value: '2006' },
  { label: '2010s', value: '2015' },
  { label: '2020s Modern', value: '2023' },
];

export const RESULT_COUNT_PRESETS = [12, 24, 36, 48];

export const CURATED_AESTHETICS = [
  {
    title: 'Neo-Tokyo Cyberpunk',
    badge: 'Sci-Fi • Dystopian',
    description: 'Holographic rain, gritty alleyways, cybernetic corporate intrigue and analog synthwave.',
    visual: 'Cyberpunk Neon, holographic rain, gritty urban alleyways',
    plot: 'High-tech corporate espionage and cybernetic bounty hunters',
    audio: 'Synthwave Electronic, pulsing bass and analog synthesizers',
    era: '2022',
    anchor: 'Cyberpunk: Edgerunners, Akira',
  },
  {
    title: 'Ghibli Kodama Reverie',
    badge: 'Spiritual • Nature',
    description: 'Lush hand-painted forests, ancient nature spirits, gentle pastoral journey and nostalgic piano.',
    visual: 'Watercolor Pastel, lush green ancient forests, hand-painted skies',
    plot: 'Ancient forest spirits, gentle pastoral journey and healing',
    audio: 'Melancholic Piano, orchestral woodwinds and nostalgic strings',
    era: '',
    anchor: 'Princess Mononoke, Spirited Away',
  },
  {
    title: 'Dark Gothic Blood Moon',
    badge: 'Occult • Psychological',
    description: 'Victorian shadows, cursed vampires, dark pacts and operatic choral pipe organ darkwave.',
    visual: 'Dark Neo-Noir, Victorian shadows, crimson moonlight, gothic architecture',
    plot: 'Occult Detective, cursed vampires, psychological torment and dark pacts',
    audio: 'Orchestral Choir, pipe organ and operatic gothic darkwave',
    era: '2006',
    anchor: 'Hellsing Ultimate, Death Note',
  },
  {
    title: '80s City Pop Sunset',
    badge: 'Retro • Romance',
    description: 'Sunset convertible highway drives, seaside romance, and upbeat Rhodes chord grooves.',
    visual: '90s Cel Grain, sunset highway, retro convertible, warm pastel twilight',
    plot: 'Youthful summer love, seaside dreams and bittersweet farewells',
    audio: 'Lo-Fi City Pop, upbeat brass, slap bass and dreamy Rhodes chords',
    era: '1989',
    anchor: 'Kimagure Orange Road, City Hunter',
  },
  {
    title: 'Space Western Bebop',
    badge: 'Bebop • Adventure',
    description: 'Smoky neon interplanetary bars, ragtag bounty hunters, and acoustic blues harmonica jazz.',
    visual: 'Retro spaceship interiors, smoky neon bars, dusty planetary outposts',
    plot: 'Space Bounty Hunters, ragtag crew drifting across the solar system',
    audio: 'Smooth Jazz Sax, upbeat acoustic jazz and blues harmonica',
    era: '1998',
    anchor: 'Cowboy Bebop, Trigun',
  },
  {
    title: 'Psychological Paranoia',
    badge: 'Mind Games • Thriller',
    description: 'Liminal corridors, existential dread, serial investigation and discordant violin strings.',
    visual: 'Desaturated patterns, fractured reflections, liminal hospital corridors',
    plot: 'Psychological Mind Games, serial killer investigation and existential dread',
    audio: 'Ambient drone, discordant violin and heart-pounding tension strings',
    era: '2004',
    anchor: 'Monster, Paranoia Agent',
  },
  {
    title: 'Shonen Sakuga Ascent',
    badge: 'Action • High Stakes',
    description: 'Ufotable glow particle bursts, relentless willpower, and roaring anthemic electric J-Rock.',
    visual: 'Ufotable Glow, high-octane particle effects, dynamic kinetic perspective',
    plot: 'Overcoming insurmountable odds through relentless training and willpower',
    audio: 'High-Octane J-Rock, roaring electric guitar and anthemic drums',
    era: '2019',
    anchor: 'Demon Slayer: Kimetsu no Yaiba, Jujutsu Kaisen',
  },
  {
    title: 'Hanami Nostalgia',
    badge: 'Slice of Life • Romance',
    description: 'Makoto Shinkai skies, fluttering cherry petals, time loop youth and emotive acoustic strings.',
    visual: 'Makoto Shinkai Skies, fluttering cherry blossom petals, luminous lens flare',
    plot: 'Time Loop Mystery, bittersweet youth and enduring emotional connections',
    audio: 'Melancholic Piano, gentle acoustic guitar and warm emotive strings',
    era: '2016',
    anchor: 'Your Name., A Silent Voice',
  },
];

export const cleanSynopsis = (text?: string | null) => {
  if (!text) return 'No synopsis available.';
  return text.replace(/\[Written by MAL Rewrite\]/gi, '').trim();
};

export function levenshtein(a: string, b: string): number {
  const matrix = Array.from({ length: a.length + 1 }, () =>
    new Array(b.length + 1).fill(0)
  );
  for (let i = 0; i <= a.length; i++) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j++) matrix[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
}

export function fuzzyMatchTitle(query: string, ...titles: (string | null | undefined)[]): boolean {
  if (!query) return true;
  const qClean = query.trim().toLowerCase();
  if (!qClean) return true;

  const checkTitle = (t?: string | null) => {
    if (!t) return false;
    const tClean = t.toLowerCase();
    if (tClean.includes(qClean)) return true;

    const normalize = (str: string) => str.replace(/[^\w\s]/g, ' ').trim();
    const qWords = normalize(qClean).split(/\s+/).filter(w => w.length > 0);
    const tWords = normalize(tClean).split(/\s+/).filter(w => w.length > 0);

    if (qWords.length === 0) return true;

    for (const qWord of qWords) {
      let wordMatched = false;
      for (const tWord of tWords) {
        if (tWord.includes(qWord)) {
          wordMatched = true;
          break;
        }
        if (qWord.length > 3 && tWord.length > 3 && levenshtein(qWord, tWord) <= 1) {
          wordMatched = true;
          break;
        }
        if (qWord.length > 6 && tWord.length > 6 && levenshtein(qWord, tWord) <= 2) {
          wordMatched = true;
          break;
        }
      }
      if (!wordMatched) return false;
    }
    return true;
  };

  return titles.some(checkTitle);
}

export interface DesktopEntryStatus {
  supported: boolean;
  installed: boolean;
  pathMatchesCurrent: boolean;
  desktopFilePath: string;
  iconFilePath: string;
  appImagePath: string | null;
  reason: 'not-linux' | 'not-ubuntu' | 'not-appimage' | null;
}

export interface DesktopEntryActionResult {
  ok: boolean;
  error?: string;
  status: DesktopEntryStatus;
}

export interface DesktopEntryBridge {
  getStatus: () => Promise<DesktopEntryStatus>;
  install: () => Promise<DesktopEntryActionResult>;
  remove: () => Promise<DesktopEntryActionResult>;
}

export interface PlayerStreamOption {
  id: number;
  label: string;
  quality: string;
  server: string;
  isHls: boolean;
  hasAudioTrack: boolean;
  hasSubtitles: boolean;
  playUrl: string;
  subtitleUrl: string | null;
}

export interface ResolvedStreamResult {
  ok: boolean;
  error?: string;
  sessionId?: string;
  title?: string;
  episode?: number;
  dub?: boolean;
  requestedDub?: boolean;
  fallbackToSub?: boolean;
  fallbackToDub?: boolean;
  subAvailable?: boolean;
  dubAvailable?: boolean;
  selectedIndex?: number;
  streams?: PlayerStreamOption[];
}

export interface PlayerBridge {
  resolveStream: (params: {
    title: string;
    altTitle?: string | null;
    episode: number;
    dub: boolean;
    quality: string;
    incognito?: boolean;
  }) => Promise<ResolvedStreamResult>;
}

export interface PlayerModalState {
  title: string;
  altTitle?: string | null;
  episode: number;
  totalEpisodes?: number | null;
  malId?: number;
  dub: boolean;
  loading: boolean;
  statusText?: string;
  error?: string | null;
  streams: PlayerStreamOption[];
  initialStreamIndex: number;
  fallbackToSub?: boolean;
  fallbackToDub?: boolean;
  subAvailable?: boolean;
  dubAvailable?: boolean;
  initialResumeTime?: number;
  isVaultSession?: boolean;
}

export interface VaultItem {
  mal_id: number;
  title: string;
  title_original?: string | null;
  title_english?: string;
  cover_url?: string;
  genres?: string;
  studio?: string;
  year?: number | string | null;
  synopsis?: string;
  global_score?: number | null;
  total_episodes?: number | null;
  episodes_watched: number;
  status: string;
  score: number;
  notes: string;
  added_at?: string;
  updated_at?: string;
}

export interface VaultSettings {
  autoLockMinutes: number;
  lockNsfw: boolean;
}

export interface VaultData {
  items: VaultItem[];
  settings: VaultSettings;
}

export interface VaultStatus {
  configured: boolean;
  unlocked: boolean;
  lockNsfw: boolean;
  itemCount: number | null;
  settings: VaultSettings | null;
}

export interface VaultActionResult {
  ok: boolean;
  error?: string;
  status: VaultStatus;
  data?: VaultData;
  mergedDropCount?: number;
  mode?: 'direct' | 'dropbox';
  notConfigured?: boolean;
  needsUpgrade?: boolean;
}

export interface VaultExportResult {
  ok: boolean;
  canceled?: boolean;
  filePath?: string;
  format?: 'kzv' | 'json' | 'csv';
  count?: number;
  error?: string;
}

export interface VaultPickImportResult {
  ok: boolean;
  canceled?: boolean;
  filePath?: string;
  fileName?: string;
  format?: 'kzv' | 'json' | 'csv' | 'xml';
  needsPassword?: boolean;
  exportedAt?: string | null;
  error?: string;
}

export interface VaultImportResult {
  ok: boolean;
  format?: 'kzv' | 'json' | 'csv' | 'xml';
  mode?: 'merge' | 'replace';
  added?: number;
  updated?: number;
  total?: number;
  needsPassword?: boolean;
  error?: string;
  status?: VaultStatus;
  data?: VaultData;
}

export interface VaultBridge {
  getStatus: () => Promise<VaultStatus>;
  setup: (payload: { password: string; settings?: Partial<VaultSettings> }) => Promise<VaultActionResult>;
  unlock: (payload: { password: string }) => Promise<VaultActionResult>;
  lock: () => Promise<{ ok: boolean; status: VaultStatus }>;
  getData: () => Promise<VaultActionResult>;
  upsertItem: (item: Partial<VaultItem> & { mal_id: number }) => Promise<VaultActionResult>;
  stashItem: (item: Partial<VaultItem> & { mal_id: number }) => Promise<VaultActionResult>;
  removeItem: (payload: { mal_id: number }) => Promise<VaultActionResult>;
  updateSettings: (settings: Partial<VaultSettings>) => Promise<VaultActionResult>;
  changePassword: (payload: { currentPassword: string; newPassword: string }) => Promise<VaultActionResult>;
  reset: (payload: { password?: string; force?: boolean }) => Promise<VaultActionResult>;
  exportFile: (payload: { format: 'kzv' | 'json' | 'csv' }) => Promise<VaultExportResult>;
  pickImportFile: () => Promise<VaultPickImportResult>;
  importFile: (payload: { filePath: string; mode: 'merge' | 'replace'; password?: string }) => Promise<VaultImportResult>;
}

declare global {
  interface Window {
    __KYORENZU_DESKTOP__?: DesktopEntryBridge;
    __KYORENZU_PLAYER__?: PlayerBridge;
    __KYORENZU_VAULT__?: VaultBridge;
  }
}

export const getDesktopBridge = (): DesktopEntryBridge | null => {
  if (typeof window !== 'undefined' && window.__KYORENZU_DESKTOP__) {
    return window.__KYORENZU_DESKTOP__;
  }
  return null;
};

export const getPlayerBridge = (): PlayerBridge | null => {
  if (typeof window !== 'undefined' && window.__KYORENZU_PLAYER__) {
    return window.__KYORENZU_PLAYER__;
  }
  return null;
};

export const getVaultBridge = (): VaultBridge | null => {
  if (typeof window !== 'undefined' && window.__KYORENZU_VAULT__) {
    return window.__KYORENZU_VAULT__;
  }
  return null;
};

export const cleanErrorMessage = (msg: string | null | undefined): string => {
  if (!msg) return 'Playback error occurred';
  return msg
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-9:;<=>?]*[ -/]*[@-~]/g, '')
    .replace(/\x1b[0-9A-Za-z#%()=<>?@]/g, '')
    .replace(/\[[0-9;]*[a-zA-Z]/g, '')
    .replace(/Checking dependencies\.{0,3}/gi, '')
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '')
    .replace(/^\s*\d+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
};

