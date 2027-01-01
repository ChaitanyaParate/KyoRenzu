import { useState, useEffect } from 'react';
import { getDesktopBridge } from '../types';
import type { DesktopEntryStatus } from '../types';

export function useDesktopEntry(showToast: (msg: string, durationMs?: number) => void) {
  const [desktopEntry, setDesktopEntry] = useState<DesktopEntryStatus | null>(null);
  const [desktopEntryBusy, setDesktopEntryBusy] = useState(false);

  useEffect(() => {
    const bridge = getDesktopBridge();
    if (!bridge) return;
    let cancelled = false;
    const refreshStatus = () => {
      bridge.getStatus()
        .then(status => {
          if (!cancelled) setDesktopEntry(status);
        })
        .catch(() => {
          if (!cancelled) setDesktopEntry(null);
        });
    };
    refreshStatus();
    window.addEventListener('focus', refreshStatus);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refreshStatus);
    };
  }, []);

  const toggleDesktopEntry = async () => {
    const bridge = getDesktopBridge();
    if (!bridge || !desktopEntry?.supported || desktopEntryBusy) return;
    setDesktopEntryBusy(true);
    const removing = desktopEntry.installed;
    try {
      const res = removing ? await bridge.remove() : await bridge.install();
      if (res?.status) {
        setDesktopEntry(res.status);
      }
      if (res?.ok) {
        showToast(
          removing
            ? 'Removed Ubuntu launcher shortcut (kyorenzu.desktop)'
            : 'Created Ubuntu launcher shortcut (~/.local/share/applications/kyorenzu.desktop)',
          3500
        );
      } else {
        showToast(`Failed to update .desktop file: ${res?.error || 'Unknown error'}`, 3500);
      }
    } catch (err: any) {
      showToast(`Failed to update .desktop file: ${err?.message || 'Unknown error'}`, 3500);
    } finally {
      setDesktopEntryBusy(false);
    }
  };

  return {
    desktopEntry,
    desktopEntryBusy,
    toggleDesktopEntry,
  };
}
