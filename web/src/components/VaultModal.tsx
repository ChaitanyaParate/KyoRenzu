import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Lock,
  Unlock,
  Shield,
  ShieldAlert,
  Eye,
  EyeOff,
  X,
  Search,
  Play,
  Plus,
  Trash2,
  Settings,
  ArrowUpRight,
  KeyRound,
  Image as ImageIcon,
  Download,
  Upload,
  FileLock2,
  FileJson,
  FileSpreadsheet,
} from 'lucide-react';
import { API_BASE, resolveMediaUrl, getVaultBridge } from '../types';
import type { VaultData, VaultItem, VaultStatus } from '../types';

const STATUS_TABS = ['All', 'Watching', 'Completed', 'Plan to Watch', 'On-Hold', 'Dropped'] as const;

interface VaultModalProps {
  status: VaultStatus;
  data: VaultData | null;
  onClose: () => void;
  onStatusAndData: (status: VaultStatus, data: VaultData | null) => void;
  onPanicLock: () => void;
  onPlayVaultEpisode: (item: VaultItem, episode: number) => void;
  onMoveToLibrary: (item: VaultItem) => void;
  onToast: (msg: string) => void;
}

export default function VaultModal({
  status,
  data,
  onClose,
  onStatusAndData,
  onPanicLock,
  onPlayVaultEpisode,
  onMoveToLibrary,
  onToast,
}: VaultModalProps) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Forgot-password reset flow (locked state)
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Unlocked workspace state
  const [activeStatusTab, setActiveStatusTab] = useState<string>('All');
  const [localFilter, setLocalFilter] = useState('');
  const [activePanel, setActivePanel] = useState<'none' | 'export' | 'import' | 'settings'>('none');

  // Export / Import state
  const [ioBusy, setIoBusy] = useState(false);
  const [exportMessage, setExportMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pickedImport, setPickedImport] = useState<{
    filePath: string;
    fileName: string;
    format: 'kzv' | 'json' | 'csv' | 'xml';
    needsPassword: boolean;
    exportedAt?: string | null;
  } | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importPassword, setImportPassword] = useState('');
  const [importMessage, setImportMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Add anime search
  const [addQuery, setAddQuery] = useState('');
  const [addResults, setAddResults] = useState<any[]>([]);
  const [addLoading, setAddLoading] = useState(false);

  // Change password state
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPwConfirm, setNewPwConfirm] = useState('');
  const [pwMessage, setPwMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Reset from settings
  const [showSettingsReset, setShowSettingsReset] = useState(false);

  // Notes editing map
  const [editingNotes, setEditingNotes] = useState<Record<number, string>>({});

  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!status.unlocked) {
      setPassword('');
      setConfirmPassword('');
      setAuthError(null);
      setTimeout(() => passwordInputRef.current?.focus(), 20);
    }
  }, [status.unlocked, status.configured]);

  // Debounced catalog search to add anime directly into Vault (includes 18+ NSFW)
  useEffect(() => {
    if (!status.unlocked) return;
    const trimmed = addQuery.trim();
    if (trimmed.length < 2) {
      setAddResults([]);
      setAddLoading(false);
      return;
    }

    const controller = new AbortController();
    setAddLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `${API_BASE}/api/search?q=${encodeURIComponent(trimmed)}&limit=8&nsfw=true`,
          { signal: controller.signal }
        );
        const json = await res.json();
        if (!controller.signal.aborted && json.status === 'success') {
          setAddResults(json.results || []);
        }
      } catch {
        // ignore abort/network error
      } finally {
        if (!controller.signal.aborted) setAddLoading(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [status.unlocked, addQuery]);

  const vaultItems = data?.items || [];
  const vaultIds = useMemo(() => new Set(vaultItems.map((i) => i.mal_id)), [vaultItems]);

  const filteredItems = useMemo(() => {
    const q = localFilter.trim().toLowerCase();
    return vaultItems.filter((item) => {
      if (activeStatusTab !== 'All' && item.status !== activeStatusTab) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.title_english || '').toLowerCase().includes(q) ||
        (item.genres || '').toLowerCase().includes(q) ||
        (item.notes || '').toLowerCase().includes(q)
      );
    });
  }, [vaultItems, activeStatusTab, localFilter]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const bridge = getVaultBridge();
    if (!bridge || busy) return;
    if (password.length < 4) {
      setAuthError('Password must be at least 4 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setAuthError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setAuthError(null);
    try {
      const res = await bridge.setup({ password });
      if (res.ok) {
        onStatusAndData(res.status, res.data || null);
        setPassword('');
        setConfirmPassword('');
        onToast('Secret Vault created & encrypted (AES-256-GCM)');
      } else {
        setAuthError(res.error || 'Failed to create vault.');
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Failed to create vault.');
    } finally {
      setBusy(false);
    }
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const bridge = getVaultBridge();
    if (!bridge || busy) return;
    if (!password) {
      setAuthError('Enter your vault password.');
      return;
    }
    setBusy(true);
    setAuthError(null);
    try {
      const res = await bridge.unlock({ password });
      if (res.ok) {
        onStatusAndData(res.status, res.data || null);
        setPassword('');
        if (res.mergedDropCount && res.mergedDropCount > 0) {
          onToast(
            `Synced ${res.mergedDropCount} stashed ${res.mergedDropCount === 1 ? 'item' : 'items'} into Vault`
          );
        }
      } else {
        setAuthError(res.error || 'Incorrect password.');
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Failed to unlock vault.');
    } finally {
      setBusy(false);
    }
  };

  const handleForceReset = async () => {
    const bridge = getVaultBridge();
    if (!bridge || busy) return;
    setBusy(true);
    try {
      const res = await bridge.reset({ force: true });
      if (res.ok) {
        onStatusAndData(res.status, null);
        setShowResetConfirm(false);
        setShowSettingsReset(false);
        setActivePanel('none');
        setPassword('');
        setConfirmPassword('');
        setAuthError(null);
        onToast('Vault wiped and reset');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddSearchResult = async (anime: any) => {
    const bridge = getVaultBridge();
    if (!bridge) return;
    const res = await bridge.upsertItem({
      mal_id: anime.mal_id,
      title: anime.title || anime.title_english || `Anime ${anime.mal_id}`,
      title_original: anime.title_original || null,
      title_english: anime.title_english || '',
      cover_url: anime.cover_url || '',
      genres: anime.genres || '',
      studio: anime.studio || '',
      year: anime.year || null,
      synopsis: anime.synopsis || '',
      global_score: anime.score ?? null,
      total_episodes: anime.episodes || null,
      episodes_watched: 0,
      status: 'Plan to Watch',
      score: 0,
      notes: '',
    });
    if (res.ok) {
      onStatusAndData(res.status, res.data || null);
      onToast(`Added "${anime.title}" to Secret Vault`);
    }
  };

  const handleUpdateItem = async (mal_id: number, patch: Partial<VaultItem>) => {
    const bridge = getVaultBridge();
    if (!bridge) return;
    const res = await bridge.upsertItem({ mal_id, ...patch });
    if (res.ok) {
      onStatusAndData(res.status, res.data || null);
    }
  };

  const handleRemoveItem = async (item: VaultItem) => {
    const bridge = getVaultBridge();
    if (!bridge) return;
    const res = await bridge.removeItem({ mal_id: item.mal_id });
    if (res.ok) {
      onStatusAndData(res.status, res.data || null);
      onToast(`Removed "${item.title}" from Vault`);
    }
  };

  const handleUpdateSettings = async (patch: { autoLockMinutes?: number; lockNsfw?: boolean }) => {
    const bridge = getVaultBridge();
    if (!bridge) return;
    const res = await bridge.updateSettings(patch);
    if (res.ok) {
      onStatusAndData(res.status, res.data || null);
    }
  };

  const handleExport = async (format: 'kzv' | 'json' | 'csv') => {
    const bridge = getVaultBridge();
    if (!bridge || ioBusy) return;
    setIoBusy(true);
    setExportMessage(null);
    try {
      const res = await bridge.exportFile({ format });
      if (res.canceled) return;
      if (res.ok) {
        const label = format === 'kzv' ? 'Encrypted .kzv backup' : format.toUpperCase();
        setExportMessage({ ok: true, text: `Exported ${res.count ?? 0} items (${label}).` });
        onToast(`Exported ${res.count ?? 0} vault items (${label})`);
      } else {
        setExportMessage({ ok: false, text: res.error || 'Export failed.' });
      }
    } catch (err: any) {
      setExportMessage({ ok: false, text: err?.message || 'Export failed.' });
    } finally {
      setIoBusy(false);
    }
  };

  const handlePickImportFile = async () => {
    const bridge = getVaultBridge();
    if (!bridge || ioBusy) return;
    setImportMessage(null);
    setImportPassword('');
    try {
      const res = await bridge.pickImportFile();
      if (res.canceled) return;
      if (res.ok && res.filePath && res.fileName && res.format) {
        setPickedImport({
          filePath: res.filePath,
          fileName: res.fileName,
          format: res.format,
          needsPassword: Boolean(res.needsPassword),
          exportedAt: res.exportedAt || null,
        });
      } else {
        setImportMessage({ ok: false, text: res.error || 'Could not read selected file.' });
      }
    } catch (err: any) {
      setImportMessage({ ok: false, text: err?.message || 'Could not open file picker.' });
    }
  };

  const handleRunImport = async () => {
    const bridge = getVaultBridge();
    if (!bridge || !pickedImport || ioBusy) return;
    if (pickedImport.needsPassword && !importPassword) {
      setImportMessage({ ok: false, text: 'Enter the password used when this backup was created.' });
      return;
    }
    setIoBusy(true);
    setImportMessage(null);
    try {
      const res = await bridge.importFile({
        filePath: pickedImport.filePath,
        mode: importMode,
        password: importPassword,
      });
      if (res.ok && res.status) {
        onStatusAndData(res.status, res.data || null);
        const summary =
          res.mode === 'replace'
            ? `Replaced vault with ${res.total ?? 0} imported items.`
            : `Imported: ${res.added ?? 0} added, ${res.updated ?? 0} updated.`;
        setImportMessage({ ok: true, text: summary });
        setPickedImport(null);
        setImportPassword('');
        onToast(summary);
      } else {
        if (res.needsPassword) {
          setPickedImport((prev) => (prev ? { ...prev, needsPassword: true } : prev));
        }
        setImportMessage({ ok: false, text: res.error || 'Import failed.' });
      }
    } catch (err: any) {
      setImportMessage({ ok: false, text: err?.message || 'Import failed.' });
    } finally {
      setIoBusy(false);
    }
  };

  const formatBadgeLabel = (fmt: 'kzv' | 'json' | 'csv' | 'xml') => {
    if (fmt === 'kzv') return 'Encrypted .kzv';
    if (fmt === 'xml') return 'MAL XML';
    return fmt.toUpperCase();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const bridge = getVaultBridge();
    if (!bridge) return;
    setPwMessage(null);
    if (newPw.length < 4) {
      setPwMessage({ ok: false, text: 'New password must be at least 4 characters.' });
      return;
    }
    if (newPw !== newPwConfirm) {
      setPwMessage({ ok: false, text: 'New passwords do not match.' });
      return;
    }
    const res = await bridge.changePassword({ currentPassword: curPw, newPassword: newPw });
    if (res.ok) {
      setCurPw('');
      setNewPw('');
      setNewPwConfirm('');
      setPwMessage({ ok: true, text: 'Password updated and vault re-encrypted.' });
      onStatusAndData(res.status, data);
    } else {
      setPwMessage({ ok: false, text: res.error || 'Failed to change password.' });
    }
  };

  // Locked / First-time Setup View
  if (!status.unlocked) {
    return (
      <div className="vault-overlay" onClick={onClose}>
        <div className="vault-auth-card" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="vault-close-btn" onClick={onClose} title="Close (Esc)">
            <X size={18} />
          </button>

          <div className="vault-auth-icon">
            {status.configured ? <Lock size={28} /> : <Shield size={28} />}
          </div>
          <h2 className="vault-auth-title">
            {status.configured ? 'Secret Vault' : 'Set Up Secret Vault'}
          </h2>
          <p className="vault-auth-subtitle">
            {status.configured
              ? 'Enter your password to decrypt your private library and zero-trace playback.'
              : 'Create a password to protect your hidden library with AES-256-GCM encryption.'}
          </p>

          <form
            className="vault-auth-form"
            onSubmit={status.configured ? handleUnlockSubmit : handleSetupSubmit}
          >
            <div className="vault-input-wrap">
              <input
                ref={passwordInputRef}
                type={showPassword ? 'text' : 'password'}
                className="vault-input"
                placeholder={status.configured ? 'Vault password' : 'Create password (min 4 chars)'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setAuthError(null);
                }}
                autoFocus
              />
              <button
                type="button"
                className="vault-eye-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                tabIndex={-1}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {!status.configured && (
              <div className="vault-input-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="vault-input"
                  placeholder="Confirm password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setAuthError(null);
                  }}
                />
              </div>
            )}

            {authError && (
              <div className="vault-error-banner">
                <ShieldAlert size={15} /> {authError}
              </div>
            )}

            <button type="submit" className="vault-submit-btn" disabled={busy}>
              {status.configured ? <Unlock size={16} /> : <Shield size={16} />}
              {busy
                ? 'Decrypting...'
                : status.configured
                  ? 'Unlock Vault'
                  : 'Create Encrypted Vault'}
            </button>
          </form>

          {status.configured && (
            <div className="vault-reset-section">
              {!showResetConfirm ? (
                <button
                  type="button"
                  className="vault-link-btn"
                  onClick={() => setShowResetConfirm(true)}
                >
                  Forgot password? Reset Vault
                </button>
              ) : (
                <div className="vault-reset-warning">
                  <p>Resetting permanently deletes <code>vault.enc</code> and all hidden items. This cannot be undone.</p>
                  <div className="vault-reset-actions">
                    <button
                      type="button"
                      className="vault-btn-danger"
                      onClick={handleForceReset}
                      disabled={busy}
                    >
                      Permanently Wipe Vault
                    </button>
                    <button
                      type="button"
                      className="vault-btn-ghost"
                      onClick={() => setShowResetConfirm(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="vault-auth-hint">
            Tip: Open via pink <code>•</code> dot ×5 or <kbd>Ctrl+Shift+V</kbd> • Panic lock <kbd>Ctrl+Shift+X</kbd>
          </div>
        </div>
      </div>
    );
  }

  // Unlocked Vault Workspace
  return (
    <div className="vault-overlay" onClick={onClose}>
      <div className="vault-workspace" onClick={(e) => e.stopPropagation()}>
        <div className="vault-header">
          <div className="vault-header-left">
            <div className="vault-header-badge">
              <Unlock size={18} />
            </div>
            <div>
              <h2>
                Secret Vault <span className="vault-enc-tag">AES-256-GCM</span>
              </h2>
              <p>
                {vaultItems.length} hidden {vaultItems.length === 1 ? 'item' : 'items'} • Zero-trace playback active
              </p>
            </div>
          </div>

          <div className="vault-header-actions">
            <button
              type="button"
              className={`vault-btn-ghost ${activePanel === 'export' ? 'active' : ''}`}
              onClick={() => {
                setExportMessage(null);
                setActivePanel((prev) => (prev === 'export' ? 'none' : 'export'));
              }}
            >
              <Download size={15} /> Export
            </button>
            <button
              type="button"
              className={`vault-btn-ghost ${activePanel === 'import' ? 'active' : ''}`}
              onClick={() => {
                setImportMessage(null);
                setActivePanel((prev) => (prev === 'import' ? 'none' : 'import'));
              }}
            >
              <Upload size={15} /> Import
            </button>
            <button
              type="button"
              className={`vault-btn-ghost ${activePanel === 'settings' ? 'active' : ''}`}
              onClick={() => setActivePanel((prev) => (prev === 'settings' ? 'none' : 'settings'))}
            >
              <Settings size={15} /> Settings
            </button>
            <button
              type="button"
              className="vault-btn-danger"
              onClick={onPanicLock}
              title="Lock Vault, stop private playback, restore Safe Mode (Ctrl+Shift+X)"
            >
              <Lock size={15} /> Panic Lock
            </button>
            <button type="button" className="vault-close-btn static" onClick={onClose} title="Close (Esc)">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Export Panel */}
        {activePanel === 'export' && (
          <div className="vault-settings-panel vault-io-panel">
            <div>
              <div className="vault-settings-label">
                Export {vaultItems.length} hidden {vaultItems.length === 1 ? 'item' : 'items'}
              </div>
              <div className="vault-settings-desc">
                Encrypted <code>.kzv</code> backups stay AES-256-GCM encrypted on disk. JSON/CSV exports are unencrypted.
              </div>
            </div>
            <div className="vault-export-grid">
              <button
                type="button"
                className="vault-btn-accent"
                disabled={ioBusy}
                onClick={() => handleExport('kzv')}
              >
                <FileLock2 size={15} /> Encrypted Backup (.kzv)
              </button>
              <button
                type="button"
                className="vault-btn-ghost"
                disabled={ioBusy}
                onClick={() => handleExport('json')}
              >
                <FileJson size={15} /> Export JSON (.json)
              </button>
              <button
                type="button"
                className="vault-btn-ghost"
                disabled={ioBusy}
                onClick={() => handleExport('csv')}
              >
                <FileSpreadsheet size={15} /> Export CSV (.csv)
              </button>
            </div>
            {exportMessage && (
              <div className={`vault-inline-msg ${exportMessage.ok ? 'ok' : 'err'}`}>
                {exportMessage.text}
              </div>
            )}
          </div>
        )}

        {/* Import Panel */}
        {activePanel === 'import' && (
          <div className="vault-settings-panel vault-io-panel">
            <div>
              <div className="vault-settings-label">Import Into Secret Vault</div>
              <div className="vault-settings-desc">
                Supports encrypted <code>.kzv</code> backups, Vault <code>.json</code> / <code>.csv</code>, KyōRenzu Library <code>.csv</code>, and MyAnimeList <code>.xml</code>. Never touches your public library.
              </div>
            </div>

            {!pickedImport ? (
              <div>
                <button
                  type="button"
                  className="vault-btn-accent"
                  disabled={ioBusy}
                  onClick={handlePickImportFile}
                >
                  <Upload size={15} /> Choose Backup / List File (.kzv, .json, .csv, .xml)
                </button>
              </div>
            ) : (
              <div className="vault-import-staged">
                <div className="vault-import-file-row">
                  <span className="vault-import-filename">{pickedImport.fileName}</span>
                  <span className="vault-format-badge">{formatBadgeLabel(pickedImport.format)}</span>
                  <div className="vault-mode-group">
                    <button
                      type="button"
                      className={`vault-mode-btn ${importMode === 'merge' ? 'active' : ''}`}
                      onClick={() => setImportMode('merge')}
                    >
                      Merge
                    </button>
                    <button
                      type="button"
                      className={`vault-mode-btn ${importMode === 'replace' ? 'active' : ''}`}
                      onClick={() => setImportMode('replace')}
                    >
                      Replace All
                    </button>
                  </div>
                </div>

                {pickedImport.needsPassword && (
                  <div className="vault-input-wrap">
                    <input
                      type="password"
                      className="vault-input compact"
                      placeholder="Backup password"
                      value={importPassword}
                      onChange={(e) => {
                        setImportPassword(e.target.value);
                        setImportMessage(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRunImport();
                      }}
                    />
                  </div>
                )}

                <div className="vault-reset-actions">
                  <button
                    type="button"
                    className="vault-btn-accent"
                    disabled={ioBusy}
                    onClick={handleRunImport}
                  >
                    <Upload size={14} /> {ioBusy ? 'Importing...' : 'Import Into Vault'}
                  </button>
                  <button
                    type="button"
                    className="vault-btn-ghost"
                    disabled={ioBusy}
                    onClick={() => {
                      setPickedImport(null);
                      setImportPassword('');
                      setImportMessage(null);
                    }}
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {importMessage && (
              <div className={`vault-inline-msg ${importMessage.ok ? 'ok' : 'err'}`}>
                {importMessage.text}
              </div>
            )}
          </div>
        )}

        {/* Settings Panel */}
        {activePanel === 'settings' && (
          <div className="vault-settings-panel">
            <div className="vault-settings-row">
              <div>
                <div className="vault-settings-label">Auto-Lock Idle Timeout</div>
                <div className="vault-settings-desc">Automatically locks the vault when idle (skipped while watching).</div>
              </div>
              <select
                className="vault-select"
                value={data?.settings.autoLockMinutes ?? 10}
                onChange={(e) => handleUpdateSettings({ autoLockMinutes: Number(e.target.value) })}
              >
                <option value={5}>5 minutes</option>
                <option value={10}>10 minutes</option>
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={0}>Off</option>
              </select>
            </div>

            <div className="vault-settings-row">
              <div>
                <div className="vault-settings-label">Lock 18+ NSFW Toggle</div>
                <div className="vault-settings-desc">Requires unlocking the Vault before turning Safe Mode OFF.</div>
              </div>
              <label className="vault-switch">
                <input
                  type="checkbox"
                  checked={Boolean(data?.settings.lockNsfw)}
                  onChange={(e) => handleUpdateSettings({ lockNsfw: e.target.checked })}
                />
                <span>{data?.settings.lockNsfw ? 'Locked' : 'Unlocked'}</span>
              </label>
            </div>

            <form className="vault-pw-change-form" onSubmit={handleChangePassword}>
              <div className="vault-settings-label" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <KeyRound size={14} /> Change Password
              </div>
              <div className="vault-pw-change-grid">
                <input
                  type="password"
                  className="vault-input compact"
                  placeholder="Current password"
                  value={curPw}
                  onChange={(e) => setCurPw(e.target.value)}
                />
                <input
                  type="password"
                  className="vault-input compact"
                  placeholder="New password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                />
                <input
                  type="password"
                  className="vault-input compact"
                  placeholder="Confirm new"
                  value={newPwConfirm}
                  onChange={(e) => setNewPwConfirm(e.target.value)}
                />
                <button type="submit" className="vault-btn-accent">Update</button>
              </div>
              {pwMessage && (
                <div className={`vault-inline-msg ${pwMessage.ok ? 'ok' : 'err'}`}>
                  {pwMessage.text}
                </div>
              )}
            </form>

            <div className="vault-settings-danger">
              {!showSettingsReset ? (
                <button
                  type="button"
                  className="vault-btn-danger subtle"
                  onClick={() => setShowSettingsReset(true)}
                >
                  <Trash2 size={14} /> Reset & Delete Vault
                </button>
              ) : (
                <div className="vault-reset-actions">
                  <span style={{ fontSize: '0.8rem', color: '#fca5a5' }}>Delete all encrypted vault data?</span>
                  <button type="button" className="vault-btn-danger" onClick={handleForceReset}>
                    Confirm Wipe
                  </button>
                  <button type="button" className="vault-btn-ghost" onClick={() => setShowSettingsReset(false)}>
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Add Anime Directly to Vault */}
        <div className="vault-add-bar">
          <div className="vault-search-wrap">
            <Search size={16} />
            <input
              type="text"
              className="vault-search-input"
              placeholder="Add anime directly to Secret Vault (includes 18+)..."
              value={addQuery}
              onChange={(e) => setAddQuery(e.target.value)}
            />
            {addQuery && (
              <button type="button" className="vault-clear-btn" onClick={() => setAddQuery('')}>
                <X size={14} />
              </button>
            )}
          </div>

          {(addLoading || addResults.length > 0) && (
            <div className="vault-add-dropdown">
              {addLoading && <div className="vault-add-empty">Searching catalog...</div>}
              {!addLoading && addResults.map((anime) => {
                const alreadyIn = vaultIds.has(anime.mal_id);
                return (
                  <div key={anime.mal_id} className="vault-add-row">
                    {anime.cover_url ? (
                      <img src={resolveMediaUrl(anime.cover_url)} alt="" className="vault-add-thumb" />
                    ) : (
                      <div className="vault-add-thumb placeholder"><ImageIcon size={14} /></div>
                    )}
                    <div className="vault-add-meta">
                      <div className="vault-add-title">{anime.title}</div>
                      <div className="vault-add-sub">
                        {anime.year || 'Unknown'} • {anime.episodes ? `${anime.episodes} eps` : 'Series'}
                        {anime.score ? ` • MAL ${Number(anime.score).toFixed(1)}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="vault-btn-accent"
                      disabled={alreadyIn}
                      onClick={() => handleAddSearchResult(anime)}
                    >
                      {alreadyIn ? 'In Vault' : <><Plus size={14} /> Add</>}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Status Tabs + Local Filter */}
        <div className="vault-toolbar">
          <div className="vault-tabs">
            {STATUS_TABS.map((tab) => {
              const count =
                tab === 'All'
                  ? vaultItems.length
                  : vaultItems.filter((i) => i.status === tab).length;
              return (
                <button
                  key={tab}
                  type="button"
                  className={`vault-tab ${activeStatusTab === tab ? 'active' : ''}`}
                  onClick={() => setActiveStatusTab(tab)}
                >
                  {tab} <span>{count}</span>
                </button>
              );
            })}
          </div>
          <input
            type="text"
            className="vault-input compact"
            style={{ width: '200px' }}
            placeholder="Filter vault..."
            value={localFilter}
            onChange={(e) => setLocalFilter(e.target.value)}
          />
        </div>

        {/* Vault Items List */}
        <div className="vault-items-scroll">
          {filteredItems.length === 0 ? (
            <div className="vault-empty-state">
              <Shield size={36} />
              <h3>{vaultItems.length === 0 ? 'Your Secret Vault is empty' : 'No matching vault entries'}</h3>
              <p>
                {vaultItems.length === 0
                  ? 'Use the search bar above or Shift+Click "Add to Library" on any anime (works even while locked).'
                  : 'Try clearing the filter or switching status tabs.'}
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const totalEps = item.total_episodes && item.total_episodes > 0 ? item.total_episodes : null;
              const nextEp = totalEps
                ? Math.min(Math.max(1, item.episodes_watched + 1), totalEps)
                : Math.max(1, item.episodes_watched + 1);
              const noteDraft = editingNotes[item.mal_id] !== undefined ? editingNotes[item.mal_id] : item.notes;

              return (
                <div key={item.mal_id} className="vault-item-card">
                  {item.cover_url ? (
                    <img src={resolveMediaUrl(item.cover_url)} alt="" className="vault-item-poster" />
                  ) : (
                    <div className="vault-item-poster placeholder"><ImageIcon size={20} /></div>
                  )}

                  <div className="vault-item-body">
                    <div className="vault-item-top">
                      <div>
                        <div className="vault-item-title">{item.title}</div>
                        <div className="vault-item-sub">
                          {item.year || '—'} • {item.episodes_watched}/{totalEps || '?'} eps
                          {item.studio ? ` • ${item.studio}` : ''}
                        </div>
                      </div>
                      <div className="vault-item-actions">
                        <button
                          type="button"
                          className="vault-btn-play"
                          onClick={() => onPlayVaultEpisode(item, nextEp)}
                          title="Play with zero-trace incognito history"
                        >
                          <Play size={13} fill="currentColor" /> Play Ep {nextEp}
                        </button>
                        <button
                          type="button"
                          className="vault-btn-ghost small"
                          onClick={() => onMoveToLibrary(item)}
                          title="Move back to public Library"
                        >
                          <ArrowUpRight size={13} /> To Library
                        </button>
                        <button
                          type="button"
                          className="vault-btn-danger small"
                          onClick={() => handleRemoveItem(item)}
                          title="Remove from Vault"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="vault-item-controls">
                      <select
                        className="vault-select small"
                        value={item.status}
                        onChange={(e) => handleUpdateItem(item.mal_id, { status: e.target.value })}
                      >
                        <option value="Watching">Watching</option>
                        <option value="Completed">Completed</option>
                        <option value="Plan to Watch">Plan to Watch</option>
                        <option value="On-Hold">On-Hold</option>
                        <option value="Dropped">Dropped</option>
                      </select>

                      <div className="vault-ep-stepper">
                        <span>Ep</span>
                        <input
                          type="number"
                          min={0}
                          max={totalEps || 9999}
                          className="vault-ep-input"
                          value={item.episodes_watched}
                          onChange={(e) =>
                            handleUpdateItem(item.mal_id, { episodes_watched: parseInt(e.target.value, 10) || 0 })
                          }
                        />
                        <span>/ {totalEps || '?'}</span>
                        <button
                          type="button"
                          className="vault-btn-ghost tiny"
                          onClick={() =>
                            handleUpdateItem(item.mal_id, { episodes_watched: (item.episodes_watched || 0) + 1 })
                          }
                        >
                          +1
                        </button>
                      </div>

                      <select
                        className="vault-select small"
                        value={item.score || 0}
                        onChange={(e) => handleUpdateItem(item.mal_id, { score: Number(e.target.value) })}
                      >
                        <option value={0}>Score: —</option>
                        {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((s) => (
                          <option key={s} value={s}>★ {s}</option>
                        ))}
                      </select>

                      <input
                        type="text"
                        className="vault-note-input"
                        placeholder="Private encrypted note..."
                        value={noteDraft}
                        onChange={(e) =>
                          setEditingNotes((prev) => ({ ...prev, [item.mal_id]: e.target.value }))
                        }
                        onBlur={() => {
                          if (noteDraft !== item.notes) {
                            handleUpdateItem(item.mal_id, { notes: noteDraft });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            (e.currentTarget as HTMLInputElement).blur();
                          }
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
