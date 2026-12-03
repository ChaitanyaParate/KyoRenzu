import { Palette, X, Check } from 'lucide-react';
import { THEMES } from '../types';
import type { ThemeId } from '../types';

interface ThemeModalProps {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  onClose: () => void;
}

export default function ThemeModal({ theme, setTheme, onClose }: ThemeModalProps) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={e => e.stopPropagation()}
        style={{
          maxWidth: '840px',
          width: '92%',
          maxHeight: '88vh',
          overflowY: 'auto',
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-specular)',
          borderRadius: '20px',
          padding: '28px 24px',
          boxShadow: 'var(--shadow-elevated)',
          backdropFilter: 'blur(20px)',
          aspectRatio: 'auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '22px' }}>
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
              <Palette size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.3px' }}>
                Color Aesthetic Studio
              </h2>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                Choose from {THEMES.length} curated, high-contrast dark anime themes. Live instantaneous preview.
              </p>
            </div>
          </div>
          <button
            className="close-btn"
            onClick={onClose}
            style={{
              position: 'static',
              background: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid var(--border-specular)',
              borderRadius: '50%',
              width: '36px',
              height: '36px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: 'var(--text-secondary)',
              transition: 'all 0.2s ease',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))',
          gap: '12px',
          marginBottom: '20px'
        }}>
          {THEMES.map((t) => {
            const isActive = theme === t.id;
            return (
              <div
                key={t.id}
                className="theme-card-option"
                onClick={() => setTheme(t.id as ThemeId)}
                style={{
                  background: isActive ? 'rgba(255, 255, 255, 0.08)' : 'var(--bg-glass-subtle)',
                  border: isActive ? `2px solid ${t.primary}` : '1px solid var(--border-specular)',
                  borderRadius: '14px',
                  padding: '14px 16px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  boxShadow: isActive ? `0 0 20px ${t.primary}33` : 'none',
                  transition: 'all 0.2s ease',
                  position: 'relative'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <div
                      title={`Canvas: ${t.bg}`}
                      style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        background: t.bg,
                        border: '1px solid rgba(255, 255, 255, 0.25)',
                        boxShadow: '0 2px 4px rgba(0,0,0,0.5)'
                      }}
                    />
                    <div
                      title={`Primary: ${t.primary}`}
                      style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        background: t.primary,
                        boxShadow: `0 0 8px ${t.primary}90`
                      }}
                    />
                    <div
                      title={`Secondary: ${t.secondary}`}
                      style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        background: t.secondary,
                        boxShadow: `0 0 8px ${t.secondary}90`
                      }}
                    />
                  </div>
                  {isActive && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      color: t.primary,
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: `${t.primary}18`,
                      padding: '2px 7px',
                      borderRadius: '10px',
                      border: `1px solid ${t.primary}50`
                    }}>
                      <Check size={11} strokeWidth={3} />
                      Active
                    </div>
                  )}
                </div>

                <div>
                  <div style={{
                    color: isActive ? t.primary : 'var(--text-primary)',
                    fontWeight: 700,
                    fontSize: '0.95rem',
                    marginBottom: '2px'
                  }}>
                    {t.name}
                  </div>
                  <div style={{
                    color: 'var(--text-muted)',
                    fontSize: '0.75rem',
                    fontWeight: 500
                  }}>
                    {t.category}
                  </div>
                </div>

                <div style={{
                  height: '4px',
                  borderRadius: '2px',
                  background: `linear-gradient(90deg, ${t.primary} 0%, ${t.secondary} 100%)`,
                  width: '100%',
                  opacity: isActive ? 1 : 0.65
                }} />
              </div>
            );
          })}
        </div>

        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingTop: '16px',
          borderTop: '1px solid var(--border-specular)',
          fontSize: '0.82rem',
          color: 'var(--text-muted)',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <span>Theme preferences automatically persist across restarts.</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {theme !== 'azure' && (
              <button
                type="button"
                onClick={() => setTheme('azure')}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid var(--border-specular)',
                  color: 'var(--text-secondary)',
                  padding: '7px 14px',
                  fontSize: '0.82rem',
                  borderRadius: '10px',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
              >
                Reset to Obsidian Azure
              </button>
            )}
            <button
              className="btn-primary"
              onClick={onClose}
              style={{ padding: '8px 20px', fontSize: '0.88rem', borderRadius: '10px' }}
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

