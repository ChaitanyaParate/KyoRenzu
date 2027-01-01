import { useState, useEffect } from 'react';
import { API_BASE, THEMES } from '../types';
import type { ThemeId } from '../types';

export function useTheme() {
  const [theme, setTheme] = useState<ThemeId>(() => {
    try {
      localStorage.removeItem('kyorenzu_theme');
      const explicit = localStorage.getItem('kyorenzu_color_theme');
      if (explicit === 'sunset' || explicit === 'crimson') {
        localStorage.removeItem('kyorenzu_color_theme');
      } else if (explicit) {
        const found = THEMES.find(t => t.id === explicit);
        if (found) return found.id as ThemeId;
      }
    } catch {
      // ignore storage failure
    }
    return 'azure';
  });
  const [showThemeModal, setShowThemeModal] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('kyorenzu_color_theme', theme);
    } catch {
      // ignore
    }

    fetch(`${API_BASE}/api/settings/theme`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme }),
    }).catch(() => {});
  }, [theme]);

  useEffect(() => {
    fetch(`${API_BASE}/api/settings/theme`)
      .then(res => res.json())
      .then(data => {
        if (data && data.theme) {
          const valid = THEMES.some(t => t.id === data.theme);
          if (valid) {
            setTheme(data.theme as ThemeId);
            document.documentElement.setAttribute('data-theme', data.theme);
            try {
              localStorage.setItem('kyorenzu_color_theme', data.theme);
            } catch {
              // ignore
            }
          }
        }
      })
      .catch(() => {});
  }, []);

  return {
    theme,
    setTheme,
    showThemeModal,
    setShowThemeModal,
  };
}
