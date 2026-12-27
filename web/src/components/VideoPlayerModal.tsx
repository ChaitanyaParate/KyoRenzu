import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Subtitles,
  Maximize2,
  Minimize2,
  Loader2,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Server,
} from 'lucide-react';
import type { PlayerStreamOption } from '../types';

interface VideoPlayerModalProps {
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
  onClose: () => void;
  onChangeEpisode: (nextEp: number) => void;
  onToggleDub: (nextDub: boolean, resumeTime: number) => void;
  onRetry: () => void;
  onScrobble?: (malId: number, episode: number) => void;
}

export default function VideoPlayerModal({
  title,
  episode,
  totalEpisodes,
  malId,
  dub,
  loading,
  statusText,
  error,
  streams,
  initialStreamIndex,
  fallbackToSub,
  fallbackToDub,
  subAvailable,
  dubAvailable,
  initialResumeTime = 0,
  onClose,
  onChangeEpisode,
  onToggleDub,
  onRetry,
  onScrobble,
}: VideoPlayerModalProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const resumeTimeRef = useRef<number>(0);
  const triedIndicesRef = useRef<Set<number>>(new Set());
  const mediaRecoveredRef = useRef<boolean>(false);
  const scrobbledRef = useRef<boolean>(false);

  const safeInitial =
    streams.length > 0 && initialStreamIndex >= 0 && initialStreamIndex < streams.length
      ? initialStreamIndex
      : 0;

  const [streamIndex, setStreamIndex] = useState(safeInitial);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(!dub);
  const [streamNotice, setStreamNotice] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [scrobbled, setScrobbled] = useState(false);

  const currentStream = streams[streamIndex] || null;

  // Reset per-episode state when loading a new episode/stream list
  useEffect(() => {
    setStreamIndex(safeInitial);
    setPlaybackError(null);
    setStreamNotice(null);
    resumeTimeRef.current =
      initialResumeTime && Number.isFinite(initialResumeTime) && initialResumeTime > 0
        ? initialResumeTime
        : 0;
    triedIndicesRef.current = new Set([safeInitial]);
    mediaRecoveredRef.current = false;
    scrobbledRef.current = false;
    setScrobbled(false);
  }, [title, episode, dub, streams, safeInitial, initialResumeTime]);

  useEffect(() => {
    setSubtitlesEnabled(!dub);
  }, [dub, episode, title]);

  // Sync fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Attach HLS or native playback when stream changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !currentStream || loading || error) return;

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    setPlaybackError(null);
    setIsBuffering(true);
    mediaRecoveredRef.current = false;

    const tryNextMirror = (reason: string) => {
      const nextIdx = streams.findIndex((_, i) => !triedIndicesRef.current.has(i));
      if (nextIdx !== -1) {
        triedIndicesRef.current.add(nextIdx);
        resumeTimeRef.current = video.currentTime || resumeTimeRef.current;
        setStreamNotice(`${reason} Switching to ${streams[nextIdx].label}...`);
        setStreamIndex(nextIdx);
        setTimeout(() => setStreamNotice(null), 3500);
      } else {
        setIsBuffering(false);
        setPlaybackError('All available stream mirrors failed to play. Try switching Sub/Dub or retrying.');
      }
    };

    const restoreAndPlay = () => {
      if (resumeTimeRef.current > 0 && Number.isFinite(resumeTimeRef.current)) {
        try {
          video.currentTime = resumeTimeRef.current;
        } catch {
          // ignore seek failure before duration ready
        }
        resumeTimeRef.current = 0;
      }
      video.play().catch(() => {});
    };

    if (currentStream.isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        fragLoadingTimeOut: 20000,
        manifestLoadingTimeOut: 20000,
      });
      hlsRef.current = hls;

      hls.loadSource(currentStream.playUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setIsBuffering(false);
        restoreAndPlay();
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !mediaRecoveredRef.current) {
          mediaRecoveredRef.current = true;
          hls.recoverMediaError();
          return;
        }
        hls.destroy();
        if (hlsRef.current === hls) hlsRef.current = null;
        tryNextMirror('Mirror failed.');
      });

      return () => {
        hls.destroy();
        if (hlsRef.current === hls) hlsRef.current = null;
      };
    }

    // Native playback fallback (MP4 or native HLS)
    video.src = currentStream.playUrl;
    const onCanPlay = () => {
      setIsBuffering(false);
      restoreAndPlay();
    };
    const onNativeError = () => {
      tryNextMirror('Stream error.');
    };
    video.addEventListener('canplay', onCanPlay, { once: true });
    video.addEventListener('error', onNativeError);

    return () => {
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('error', onNativeError);
      video.removeAttribute('src');
      video.load();
    };
  }, [currentStream, streams, loading, error]);

  // Sync WebVTT subtitle track mode
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const applyTrackMode = () => {
      for (let i = 0; i < video.textTracks.length; i++) {
        video.textTracks[i].mode = subtitlesEnabled ? 'showing' : 'hidden';
      }
    };

    applyTrackMode();
    video.addEventListener('loadedmetadata', applyTrackMode);
    const timer = setTimeout(applyTrackMode, 300);
    return () => {
      clearTimeout(timer);
      video.removeEventListener('loadedmetadata', applyTrackMode);
    };
  }, [subtitlesEnabled, currentStream?.subtitleUrl]);

  const toggleFullscreen = async () => {
    const el = shellRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // ignore fullscreen errors
    }
  };

  // Player keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isInput) return;

      const video = videoRef.current;
      const key = e.key.toLowerCase();

      if (e.key === 'Escape') {
        if (!document.fullscreenElement) {
          e.preventDefault();
          onClose();
        }
        return;
      }
      if (!video) return;

      if (e.key === ' ' || key === 'k') {
        e.preventDefault();
        if (video.paused) video.play().catch(() => {});
        else video.pause();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        video.currentTime = Math.max(0, video.currentTime - 5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 5);
      } else if (key === 'j') {
        e.preventDefault();
        video.currentTime = Math.max(0, video.currentTime - 10);
      } else if (key === 'l') {
        e.preventDefault();
        video.currentTime = Math.min(video.duration || Infinity, video.currentTime + 10);
      } else if (key === 'm') {
        e.preventDefault();
        video.muted = !video.muted;
      } else if (key === 'f') {
        e.preventDefault();
        toggleFullscreen();
      } else if (key === 'c' && currentStream?.subtitleUrl) {
        e.preventDefault();
        setSubtitlesEnabled((prev) => !prev);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, currentStream?.subtitleUrl]);

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !malId || !onScrobble || scrobbledRef.current) return;
    if (video.duration > 30 && video.currentTime / video.duration >= 0.85) {
      scrobbledRef.current = true;
      setScrobbled(true);
      onScrobble(malId, episode);
    }
  };

  const handleSelectMirror = (idx: number) => {
    const video = videoRef.current;
    if (video && Number.isFinite(video.currentTime)) {
      resumeTimeRef.current = video.currentTime;
    }
    triedIndicesRef.current.add(idx);
    setPlaybackError(null);
    setStreamNotice(`Switching to ${streams[idx].label}...`);
    setStreamIndex(idx);
    setTimeout(() => setStreamNotice(null), 2000);
  };

  const canPrev = episode > 1;
  const canNext = !totalEpisodes || totalEpisodes <= 0 || episode < totalEpisodes;

  return (
    <div className="inapp-player-overlay" onClick={onClose}>
      <div
        ref={shellRef}
        className="inapp-player-shell"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="inapp-player-topbar">
          <div className="inapp-player-title-group">
            <span className="inapp-player-title" title={title}>
              {title}
            </span>
            <span className="inapp-player-ep-badge">Ep {episode}</span>
            <div className="inapp-player-mode-switch" role="group" aria-label="Audio track mode">
              <button
                type="button"
                className={`inapp-player-mode-btn ${!dub ? 'active-sub' : ''} ${subAvailable === false ? 'unavailable' : ''}`}
                disabled={loading || subAvailable === false}
                title={
                  subAvailable === false
                    ? 'Sub is not available for this episode'
                    : !dub
                      ? 'Currently playing Sub'
                      : 'Switch to Sub (preserves timestamp)'
                }
                onClick={() => {
                  if (dub && subAvailable !== false) {
                    onToggleDub(false, videoRef.current?.currentTime || 0);
                  }
                }}
              >
                SUB
              </button>
              <button
                type="button"
                className={`inapp-player-mode-btn ${dub ? 'active-dub' : ''} ${dubAvailable === false ? 'unavailable' : ''}`}
                disabled={loading || dubAvailable === false}
                title={
                  dubAvailable === false
                    ? 'Dub is not available for this episode'
                    : dub
                      ? 'Currently playing Dub'
                      : 'Switch to Dub (preserves timestamp)'
                }
                onClick={() => {
                  if (!dub && dubAvailable !== false) {
                    onToggleDub(true, videoRef.current?.currentTime || 0);
                  }
                }}
              >
                DUB
              </button>
            </div>
            {fallbackToSub && (
              <span className="inapp-player-notice-pill">Dub unavailable → Sub</span>
            )}
            {fallbackToDub && (
              <span className="inapp-player-notice-pill">Sub unavailable → Dub</span>
            )}
            {scrobbled && (
              <span className="inapp-player-scrobble-pill">
                <CheckCircle2 size={13} /> Scrobbled
              </span>
            )}
          </div>

          <div className="inapp-player-controls-group">
            <button
              type="button"
              className="inapp-player-icon-btn"
              disabled={!canPrev || loading}
              onClick={() => onChangeEpisode(episode - 1)}
              title="Previous Episode"
            >
              <ChevronLeft size={16} />
              <span>Prev</span>
            </button>
            <button
              type="button"
              className="inapp-player-icon-btn"
              disabled={!canNext || loading}
              onClick={() => onChangeEpisode(episode + 1)}
              title="Next Episode"
            >
              <span>Next</span>
              <ChevronRight size={16} />
            </button>

            {streams.length > 0 && (
              <div className="inapp-player-select-wrap" title="Stream quality & mirror">
                <Server size={14} />
                <select
                  className="inapp-player-select"
                  value={streamIndex}
                  onChange={(e) => handleSelectMirror(Number(e.target.value))}
                  disabled={loading}
                >
                  {streams.map((s, idx) => (
                    <option key={`${s.id}-${idx}`} value={idx}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {currentStream?.subtitleUrl && (
              <button
                type="button"
                className={`inapp-player-icon-btn ${subtitlesEnabled ? 'active' : ''}`}
                onClick={() => setSubtitlesEnabled((prev) => !prev)}
                title="Toggle Subtitles (C)"
              >
                <Subtitles size={16} />
                <span>CC</span>
              </button>
            )}

            <button
              type="button"
              className="inapp-player-icon-btn"
              onClick={toggleFullscreen}
              title="Toggle Fullscreen (F)"
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>

            <button
              type="button"
              className="inapp-player-icon-btn close"
              onClick={onClose}
              title="Close Player (Esc)"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="inapp-player-stage">
          {!loading && !error && !playbackError && currentStream && (
            <video
              ref={videoRef}
              className="inapp-player-video"
              controls
              autoPlay
              playsInline
              crossOrigin="anonymous"
              onTimeUpdate={handleTimeUpdate}
              onWaiting={() => setIsBuffering(true)}
              onPlaying={() => setIsBuffering(false)}
              onCanPlay={() => setIsBuffering(false)}
            >
              {currentStream.subtitleUrl && (
                <track
                  key={currentStream.subtitleUrl}
                  kind="subtitles"
                  label="English"
                  srcLang="en"
                  src={currentStream.subtitleUrl}
                  default={subtitlesEnabled}
                />
              )}
            </video>
          )}

          {loading && (
            <div className="inapp-player-state">
              <Loader2 size={40} className="spin-animation" style={{ color: 'var(--accent-primary)' }} />
              <h3>Resolving stream...</h3>
              <p>{statusText || `Finding ${dub ? 'Dub' : 'Sub'} streams for ${title} Episode ${episode}`}</p>
            </div>
          )}

          {!loading && isBuffering && !error && !playbackError && (
            <div className="inapp-player-buffering-badge">
              <Loader2 size={15} className="spin-animation" />
              <span>Buffering...</span>
            </div>
          )}

          {streamNotice && (
            <div className="inapp-player-toast">{streamNotice}</div>
          )}

          {!loading && (error || playbackError) && (
            <div className="inapp-player-state">
              <AlertCircle size={40} style={{ color: '#ef4444' }} />
              <h3>Playback Error</h3>
              <p>{error || playbackError}</p>
              <div className="inapp-player-error-actions">
                <button type="button" className="btn-primary" onClick={onRetry}>
                  <RefreshCw size={15} /> Retry
                </button>
                {((dub && subAvailable !== false) || (!dub && dubAvailable !== false)) && (
                  <button
                    type="button"
                    className="inapp-player-icon-btn"
                    onClick={() => onToggleDub(!dub, videoRef.current?.currentTime || initialResumeTime || 0)}
                  >
                    Try {dub ? 'Sub' : 'Dub'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="inapp-player-footer">
          <span>Space / K: Play-Pause</span>
          <span>← / →: ±5s</span>
          <span>J / L: ±10s</span>
          <span>M: Mute</span>
          <span>C: Subtitles</span>
          <span>F: Fullscreen</span>
          <span>Esc: Close</span>
        </div>
      </div>
    </div>
  );
}
