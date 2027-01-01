const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { spawn } = require('child_process');

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_SESSIONS = 12;
const MAX_ALLOWED_URLS_PER_SESSION = 20000;
const RESOLVE_TIMEOUT_MS = 35000;
const MAX_REDIRECTS = 6;
const LOCAL_ORIGIN_REGEX = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

const sessions = new Map();
const activeResolvers = new Set();
let proxyServer = null;
let proxyOrigin = null;
let proxyStartPromise = null;

function terminateChildProcess(child) {
  if (!child) return;
  try {
    if (process.platform === 'win32' && child.pid) {
      spawn('taskkill', ['/F', '/T', '/PID', String(child.pid)], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // ignore
  }
}

function stripAnsi(text) {
  if (!text) return '';
  return String(text)
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-9:;<=>?]*[ -/]*[@-~]/g, '')
    .replace(/\x1b[0-9A-Za-z#%()=<>?@]/g, '')
    .replace(/\[[0-9;]*[a-zA-Z]/g, '')
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '');
}

function parseAssTimeToMs(ts) {
  const m = String(ts || '').trim().match(/^(\d+):(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const sec = parseInt(m[3], 10);
  const fracStr = m[4].padEnd(3, '0').slice(0, 3);
  const ms = parseInt(fracStr, 10);
  return ((h * 3600 + min * 60 + sec) * 1000) + ms;
}

function formatVttTime(ms) {
  const clamped = Math.max(0, Math.floor(ms));
  const h = Math.floor(clamped / 3600000);
  const min = Math.floor((clamped % 3600000) / 60000);
  const sec = Math.floor((clamped % 60000) / 1000);
  const rem = clamped % 1000;
  return (
    String(h).padStart(2, '0') + ':' +
    String(min).padStart(2, '0') + ':' +
    String(sec).padStart(2, '0') + '.' +
    String(rem).padStart(3, '0')
  );
}

function convertAssTextToVtt(text) {
  // Skip vector drawing commands
  if (/\{[^}]*\\p[1-9][^}]*\}/.test(text)) {
    return '';
  }
  let out = String(text || '');
  out = out.replace(/\{([^}]*)\}/g, (_match, tags) => {
    const html = [];
    if (/\\i1(?![0-9])/.test(tags)) html.push('<i>');
    if (/\\i0(?![0-9])/.test(tags)) html.push('</i>');
    if (/\\b1(?![0-9])/.test(tags) || /\\b[7-9]\d\d/.test(tags)) html.push('<b>');
    if (/\\b0(?![0-9])/.test(tags) || /\\b[1-4]\d\d/.test(tags)) html.push('</b>');
    return html.join('');
  });
  out = out.replace(/\\N/g, '\n').replace(/\\n/g, '\n').replace(/\\h/g, ' ');
  // Clean up accidental whitespace around newlines
  out = out
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join('\n')
    .trim();
  // Strip empty formatting tags
  out = out.replace(/<(i|b)>\s*<\/\1>/g, '').trim();
  return out;
}

function convertSubtitleToVtt(rawText) {
  if (!rawText) return 'WEBVTT\n\n';
  const normalized = String(rawText).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const trimmed = normalized.trim();
  if (!trimmed) return 'WEBVTT\n\n';

  if (trimmed.startsWith('WEBVTT')) {
    return trimmed + '\n';
  }

  // ASS / SSA detection
  if (/^\[Events\]/m.test(normalized) || /^Dialogue\s*:/m.test(normalized)) {
    const lines = normalized.split('\n');
    let inEvents = !/^\[Events\]/m.test(normalized);
    let startIdx = 1;
    let endIdx = 2;
    let textIdx = 9;
    const cues = [];

    for (const line of lines) {
      const sectionMatch = line.match(/^\[([^\]]+)\]\s*$/);
      if (sectionMatch) {
        inEvents = sectionMatch[1].trim().toLowerCase() === 'events';
        continue;
      }
      if (!inEvents) continue;

      if (/^Format\s*:/i.test(line)) {
        const cols = line
          .slice(line.indexOf(':') + 1)
          .split(',')
          .map((c) => c.trim().toLowerCase());
        const sIdx = cols.indexOf('start');
        const eIdx = cols.indexOf('end');
        const tIdx = cols.indexOf('text');
        if (sIdx !== -1) startIdx = sIdx;
        if (eIdx !== -1) endIdx = eIdx;
        if (tIdx !== -1) textIdx = tIdx;
        continue;
      }

      if (/^Dialogue\s*:/i.test(line)) {
        const body = line.slice(line.indexOf(':') + 1);
        const parts = [];
        let cursor = 0;
        for (let i = 0; i < textIdx; i++) {
          const comma = body.indexOf(',', cursor);
          if (comma === -1) break;
          parts.push(body.slice(cursor, comma));
          cursor = comma + 1;
        }
        parts.push(body.slice(cursor));

        if (parts.length <= Math.max(startIdx, endIdx)) continue;
        const startMs = parseAssTimeToMs(parts[startIdx]);
        const endMs = parseAssTimeToMs(parts[endIdx]);
        if (startMs === null || endMs === null || endMs <= startMs) continue;

        const rawDialogue = parts[textIdx] ?? parts[parts.length - 1] ?? '';
        const vttText = convertAssTextToVtt(rawDialogue);
        if (!vttText) continue;

        cues.push({ startMs, endMs, text: vttText });
      }
    }

    cues.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
    const out = ['WEBVTT', ''];
    for (const cue of cues) {
      out.push(`${formatVttTime(cue.startMs)} --> ${formatVttTime(cue.endMs)}`);
      out.push(cue.text);
      out.push('');
    }
    return out.join('\n');
  }

  // SRT detection
  if (/\d{2}:\d{2}:\d{2},\d{3}\s*-->\s*\d{2}:\d{2}:\d{2},\d{3}/.test(trimmed)) {
    const converted = trimmed.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    return `WEBVTT\n\n${converted}\n`;
  }

  return 'WEBVTT\n\n';
}

function cleanAniCliError(rawErr) {
  const cleaned = stripAnsi(rawErr)
    .replace(/\S*bash(\.exe)?: warning: could not find \/tmp, please create!?/gi, '')
    .replace(/checking dependencies\.{0,3}/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  const lower = cleaned.toLowerCase();

  if (lower.includes('no sources found for dub')) {
    return 'No English dub sources found for this episode.';
  }
  if (lower.includes('no sources found for sub')) {
    return 'No subbed sources found for this episode.';
  }
  if (lower.includes('no sources found') || lower.includes('no valid sources')) {
    return 'No stream sources found for this episode.';
  }
  if (lower.includes('episode not released') || lower.includes('episodes not released')) {
    return 'This episode has not been released yet.';
  }
  if (lower.includes('invalid episode') || lower.includes('out of range')) {
    return 'Requested episode is out of range or invalid.';
  }
  if (lower.includes('no results found')) {
    return 'Could not find this anime on the streaming provider.';
  }
  if (lower.includes('invalid anime selection')) {
    return 'Could not match this anime title on the streaming provider.';
  }
  if (lower.includes('blocked by cloudflare')) {
    return 'The streaming provider is temporarily blocking requests (Cloudflare protection).';
  }
  if (lower.includes('connection error') || lower.includes('request failed')) {
    return 'Network connection error while connecting to streaming provider.';
  }
  if (lower.includes('timed out')) {
    return 'Timed out while resolving streams from the provider.';
  }
  if (cleaned) {
    return cleaned.length > 180 ? cleaned.slice(-180) : cleaned;
  }
  return 'No stream source was returned by the provider.';
}

function parseAniCliDebugOutput(rawOutput, { preferSubtitles = false } = {}) {
  const text = stripAnsi(rawOutput).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = text.split('\n');

  let section = null;
  const rawLinks = [];
  let selectedLinkUrl = '';
  let selectedAudioUrl = '';
  let selectedSubUrl = '';

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line === 'All links:') {
      section = 'all';
      continue;
    }
    if (line === 'Selected link:') {
      section = 'selected';
      continue;
    }
    if (line === 'Audio:') {
      section = 'audio';
      continue;
    }
    if (line === 'Subtitles:') {
      section = 'subtitles';
      continue;
    }

    if (section === 'all') {
      rawLinks.push(line);
    } else if (section === 'selected' && !selectedLinkUrl) {
      selectedLinkUrl = line;
    } else if (section === 'audio' && !selectedAudioUrl) {
      selectedAudioUrl = line;
    } else if (section === 'subtitles' && !selectedSubUrl) {
      selectedSubUrl = line;
    }
  }

  const seen = new Set();
  const streams = [];

  for (const entry of rawLinks) {
    const gtIdx = entry.indexOf('>');
    if (gtIdx === -1) continue;

    const metaPart = entry.slice(0, gtIdx).trim();
    const pipePart = entry.slice(gtIdx + 1);
    const fields = pipePart.split('|');

    const videoUrl = (fields[0] || '').trim();
    if (!videoUrl || !/^https?:\/\//i.test(videoUrl)) continue;

    const referer = (fields[1] || '').trim();
    let origin = (fields[2] || '').trim();
    if (!origin && referer) {
      try {
        origin = new URL(referer).origin;
      } catch {
        origin = '';
      }
    }
    const hlsFlag = (fields[3] || '').trim();
    const audioUrl = (fields[4] || '').trim();
    const subUrl = (fields[5] || '').trim();

    const dedupeKey = `${videoUrl}|${audioUrl}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const spaceIdx = metaPart.indexOf(' ');
    const quality = spaceIdx === -1 ? (metaPart || 'default') : metaPart.slice(0, spaceIdx).trim();
    const server = spaceIdx === -1 ? 'Server' : metaPart.slice(spaceIdx + 1).trim();
    const isHls = hlsFlag === '1' || /\.m3u8(\?|$)/i.test(videoUrl);

    streams.push({
      id: streams.length,
      label: `${quality} • ${server}`,
      quality,
      server,
      videoUrl,
      audioUrl: /^https?:\/\//i.test(audioUrl) ? audioUrl : '',
      subUrl: /^https?:\/\//i.test(subUrl) ? subUrl : '',
      referer,
      origin,
      isHls,
    });
  }

  // Fallback if Selected link existed without matching All links
  if (streams.length === 0 && /^https?:\/\//i.test(selectedLinkUrl)) {
    streams.push({
      id: 0,
      label: 'best • Default',
      quality: 'best',
      server: 'Default',
      videoUrl: selectedLinkUrl,
      audioUrl: /^https?:\/\//i.test(selectedAudioUrl) ? selectedAudioUrl : '',
      subUrl: /^https?:\/\//i.test(selectedSubUrl) ? selectedSubUrl : '',
      referer: '',
      origin: '',
      isHls: /\.m3u8(\?|$)/i.test(selectedLinkUrl),
    });
  }

  let selectedIndex = 0;
  if (selectedLinkUrl && streams.length > 0) {
    const exactMatch = streams.findIndex(
      (s) => s.videoUrl === selectedLinkUrl && (!selectedAudioUrl || s.audioUrl === selectedAudioUrl)
    );
    const urlMatch = streams.findIndex((s) => s.videoUrl === selectedLinkUrl);
    if (exactMatch !== -1) selectedIndex = exactMatch;
    else if (urlMatch !== -1) selectedIndex = urlMatch;
  }

  if (preferSubtitles && streams.length > 0 && !streams[selectedIndex].subUrl) {
    const targetQuality = streams[selectedIndex].quality;
    const sameQualitySubIdx = streams.findIndex((s) => s.quality === targetQuality && Boolean(s.subUrl));
    if (sameQualitySubIdx !== -1) {
      selectedIndex = sameQualitySubIdx;
    }
  }

  return { streams, selectedIndex };
}

function findAniCliPath(resourcesPath, baseDir) {
  const candidates = [
    resourcesPath && path.join(resourcesPath, 'ani-cli-master', 'ani-cli'),
    baseDir && path.join(baseDir, 'ani-cli-master', 'ani-cli'),
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {
      // continue
    }
  }
  return null;
}

function findWindowsBash(resourcesPath, baseDir, userDataPath) {
  const candidates = [
    resourcesPath && path.join(resourcesPath, 'bin', 'sh', 'bash.exe'),
    resourcesPath && path.join(resourcesPath, 'bin', 'bash.exe'),
    baseDir && path.join(baseDir, 'bin', 'sh', 'bash.exe'),
    baseDir && path.join(baseDir, 'bin', 'bash.exe'),
    userDataPath && path.join(userDataPath, 'bin', 'sh', 'bash.exe'),
    userDataPath && path.join(userDataPath, 'bin', 'bash.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'KyoRenzu', 'KyoRenzuApp', 'bin', 'sh', 'bash.exe'),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'KyoRenzu', 'KyoRenzuApp', 'bin', 'bash.exe'),
    'C:\\Program Files\\Git\\bin\\bash.exe',
    'C:\\Program Files\\Git\\usr\\bin\\bash.exe',
    'C:\\Program Files (x86)\\Git\\bin\\bash.exe',
    'C:\\Program Files (x86)\\Git\\usr\\bin\\bash.exe',
  ].filter(Boolean);
  if (process.env.LOCALAPPDATA) {
    candidates.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'Git', 'bin', 'bash.exe'));
  }
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {
      // continue
    }
  }
  return null;
}

function findWindowsGitUsrBin(bashExe, resourcesPath, baseDir, userDataPath) {
  const candidates = [
    resourcesPath && path.join(resourcesPath, 'bin', 'sh'),
    resourcesPath && path.join(resourcesPath, 'bin'),
    baseDir && path.join(baseDir, 'bin', 'sh'),
    baseDir && path.join(baseDir, 'bin'),
    userDataPath && path.join(userDataPath, 'bin', 'sh'),
    userDataPath && path.join(userDataPath, 'bin'),
    'C:\\Program Files\\Git\\usr\\bin',
    'C:\\Program Files (x86)\\Git\\usr\\bin',
  ].filter(Boolean);
  if (process.env.LOCALAPPDATA) {
    candidates.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'Git', 'usr', 'bin'));
  }
  if (bashExe) {
    const gitRoot = path.dirname(path.dirname(bashExe));
    candidates.push(path.join(gitRoot, 'usr', 'bin'));
  }
  const seen = new Set();
  const existing = [];
  for (const c of candidates) {
    if (!c || seen.has(c)) continue;
    seen.add(c);
    try {
      if (fs.existsSync(c) && fs.statSync(c).isDirectory()) {
        existing.push(c);
      }
    } catch {
      // continue
    }
  }
  return existing;
}

function resolveAniCliDebug({ title, episode, dub, quality, resourcesPath, baseDir, userDataPath, incognito = false }) {
  return new Promise((resolve) => {
    const aniCliPath = findAniCliPath(resourcesPath, baseDir);
    if (!aniCliPath) {
      resolve({ ok: false, error: 'Bundled ani-cli script was not found.' });
      return;
    }

    let incogHistDir = null;
    let histDir;
    if (incognito) {
      try {
        incogHistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kyorenzu-incog-'));
        histDir = incogHistDir;
      } catch {
        histDir = os.tmpdir();
      }
    } else {
      histDir = path.join(userDataPath || os.tmpdir(), 'ani-cli-hist');
      try {
        fs.mkdirSync(histDir, { recursive: true });
      } catch {
        // ignore
      }
    }

    const env = { ...process.env };
    env.ANI_CLI_PLAYER = 'debug';
    env.ANI_CLI_MENU = 'none';
    env.TARGET_ANIME_TITLE = String(title || '');
    env.TARGET_EPISODE = String(episode || 1);
    env.ANI_CLI_HIST_DIR = histDir;

    const aniArgs = [
      String(title || ''),
      '-q',
      String(quality || 'best'),
      '-e',
      String(episode || 1),
      '--exit-after-play',
    ];
    if (dub) aniArgs.push('--dub');

    let cmd;
    let args;
    let cwd;

    if (process.platform === 'win32') {
      const bashExe = findWindowsBash(resourcesPath, baseDir, userDataPath);
      if (!bashExe) {
        resolve({
          ok: false,
          error: 'POSIX shell runtime (bash.exe) was not found. Please install Git for Windows or use the portable KyoRenzu release.',
        });
        return;
      }
      const gitUsrBins = findWindowsGitUsrBin(bashExe, resourcesPath, baseDir, userDataPath);
      const shDirs = [path.dirname(bashExe), ...gitUsrBins].filter((d, idx, arr) => {
        if (!d || arr.indexOf(d) !== idx) return false;
        try {
          return fs.existsSync(d);
        } catch {
          return false;
        }
      });
      const bundledTmp = path.join(path.dirname(bashExe), 'tmp');
      const parentTmp = path.join(path.dirname(path.dirname(bashExe)), 'tmp');
      for (const tDir of [bundledTmp, parentTmp]) {
        try {
          fs.mkdirSync(tDir, { recursive: true });
        } catch {
          // ignore
        }
      }
      if (!env.TMP) env.TMP = histDir;
      if (!env.TEMP) env.TEMP = histDir;
      env.PATH = `${shDirs.join(';')};${env.PATH || ''}`;
      cmd = bashExe;
      cwd = path.dirname(aniCliPath);
      args = [path.basename(aniCliPath), ...aniArgs];
    } else {
      cmd = '/bin/sh';
      cwd = undefined;
      args = [aniCliPath, ...aniArgs];
    }

    let output = '';
    let settled = false;
    let child;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (child) activeResolvers.delete(child);
      if (incogHistDir) {
        try {
          fs.rmSync(incogHistDir, { recursive: true, force: true });
        } catch {
          // ignore
        }
      }
      resolve(result);
    };

    try {
      child = spawn(cmd, args, {
        cwd,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      activeResolvers.add(child);
    } catch (err) {
      finish({ ok: false, error: err && err.message ? err.message : String(err) });
      return;
    }

    const timer = setTimeout(() => {
      terminateChildProcess(child);
      finish({ ok: false, error: 'Timed out while resolving streams from the provider.' });
    }, RESOLVE_TIMEOUT_MS);

    child.stdout.on('data', (chunk) => {
      output += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      output += chunk.toString('utf8');
    });
    child.on('error', (err) => {
      finish({ ok: false, error: err && err.message ? err.message : String(err) });
    });
    child.on('close', (code) => {
      const parsed = parseAniCliDebugOutput(output, { preferSubtitles: !dub });
      if (parsed.streams.length > 0) {
        finish({ ok: true, streams: parsed.streams, selectedIndex: parsed.selectedIndex });
        return;
      }
      const errMsg = cleanAniCliError(output);
      finish({ ok: false, error: errMsg || `Stream resolver exited with code ${code}.` });
    });
  });
}

function buildUpstreamHeaders(stream, incomingHeaders = {}, { forceIdentity = false } = {}) {
  const headers = {
    'User-Agent': DEFAULT_USER_AGENT,
    Accept: '*/*',
  };
  if (stream && stream.referer) headers.Referer = stream.referer;
  if (stream && stream.origin) headers.Origin = stream.origin;
  if (forceIdentity) {
    headers['Accept-Encoding'] = 'identity';
  }
  if (!forceIdentity && incomingHeaders.range) {
    headers.Range = incomingHeaders.range;
  }
  return headers;
}

function requestUpstream(targetUrl, headers, maxRedirects = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch (err) {
      reject(new Error(`Invalid upstream URL: ${targetUrl}`));
      return;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      reject(new Error(`Unsupported protocol: ${parsed.protocol}`));
      return;
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.request(
      parsed,
      {
        method: 'GET',
        headers,
        timeout: 20000,
      },
      (res) => {
        const status = res.statusCode || 0;
        const location = res.headers.location;
        if (
          [301, 302, 303, 307, 308].includes(status) &&
          location &&
          maxRedirects > 0
        ) {
          res.resume();
          let nextUrl;
          try {
            nextUrl = new URL(location, parsed.href).href;
          } catch {
            reject(new Error(`Invalid redirect URL: ${location}`));
            return;
          }
          requestUpstream(nextUrl, headers, maxRedirects - 1).then(resolve, reject);
          return;
        }
        resolve({ res, req, finalUrl: parsed.href });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Upstream request timed out'));
    });
    req.on('error', reject);
    req.end();
  });
}

async function fetchUpstreamText(targetUrl, headers) {
  const { res, finalUrl } = await requestUpstream(targetUrl, headers);
  return new Promise((resolve, reject) => {
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('error', reject);
    res.on('end', () => {
      resolve({
        statusCode: res.statusCode || 200,
        body: Buffer.concat(chunks).toString('utf8'),
        finalUrl,
        contentType: res.headers['content-type'] || '',
      });
    });
  });
}

function allowSessionUrl(sid, absUrl) {
  const session = sessions.get(sid);
  if (!session || !absUrl) return;
  if (!session.allowedUrls.has(absUrl) && session.allowedUrls.size < MAX_ALLOWED_URLS_PER_SESSION) {
    session.allowedUrls.add(absUrl);
  }
}

function makeProxiedUrl(origin, sid, idx, absUrl, isPlaylist = false) {
  allowSessionUrl(sid, absUrl);
  const suffix = isPlaylist ? '&kind=m3u8' : '';
  return `${origin}/proxy?sid=${encodeURIComponent(sid)}&idx=${encodeURIComponent(idx)}&url=${encodeURIComponent(absUrl)}${suffix}`;
}

function rewriteM3u8Playlist(body, baseUrl, origin, sid, idx) {
  const lines = String(body || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  return lines
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        const isMediaTag = /^#EXT-X-MEDIA:/i.test(trimmed) || /^#EXT-X-I-FRAME-STREAM-INF:/i.test(trimmed);
        return line.replace(/URI="([^"]+)"/g, (full, uriRef) => {
          try {
            const absUrl = new URL(uriRef, baseUrl).href;
            const looksM3u8 = isMediaTag || /\.m3u8(\?|$)/i.test(absUrl);
            return `URI="${makeProxiedUrl(origin, sid, idx, absUrl, looksM3u8)}"`;
          } catch {
            return full;
          }
        });
      }
      try {
        const absUrl = new URL(trimmed, baseUrl).href;
        const looksM3u8 = /\.m3u8(\?|$)/i.test(absUrl);
        return makeProxiedUrl(origin, sid, idx, absUrl, looksM3u8);
      } catch {
        return line;
      }
    })
    .join('\n');
}

function setCorsHeaders(req, res) {
  const origin = req && req.headers ? req.headers.origin : undefined;
  if (origin === 'null' || (origin && LOCAL_ORIGIN_REGEX.test(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Content-Type');
}

function lookupStream(sid, idxStr) {
  const session = sessions.get(sid);
  if (!session) return null;
  const idx = parseInt(idxStr, 10);
  if (!Number.isInteger(idx) || idx < 0 || idx >= session.streams.length) return null;
  return { session, stream: session.streams[idx], idx };
}

async function handleProxyRequest(req, res) {
  setCorsHeaders(req, res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  let parsedReqUrl;
  try {
    parsedReqUrl = new URL(req.url || '/', proxyOrigin || 'http://127.0.0.1');
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('Bad Request');
    return;
  }

  const pathname = parsedReqUrl.pathname;

  // GET /master/:sid/:idx.m3u8
  const masterMatch = pathname.match(/^\/master\/([^/]+)\/(\d+)\.m3u8$/);
  if (masterMatch) {
    const [, sid, idxStr] = masterMatch;
    const found = lookupStream(sid, idxStr);
    if (!found) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Stream session not found');
      return;
    }
    const { stream, idx } = found;
    if (stream.audioUrl) {
      const audioProxy = makeProxiedUrl(proxyOrigin, sid, idx, stream.audioUrl, true);
      const videoProxy = makeProxiedUrl(proxyOrigin, sid, idx, stream.videoUrl, true);
      const master = [
        '#EXTM3U',
        '#EXT-X-VERSION:3',
        `#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="audio",NAME="Default",DEFAULT=YES,AUTOSELECT=YES,URI="${audioProxy}"`,
        '#EXT-X-STREAM-INF:BANDWIDTH=3000000,AUDIO="audio"',
        videoProxy,
        '',
      ].join('\n');
      res.writeHead(200, {
        'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      res.end(master);
      return;
    }

    try {
      const headers = buildUpstreamHeaders(stream, req.headers, { forceIdentity: true });
      const fetched = await fetchUpstreamText(stream.videoUrl, headers);
      if (fetched.statusCode >= 400) {
        res.writeHead(fetched.statusCode, { 'Content-Type': 'text/plain' });
        res.end(`Upstream error: ${fetched.statusCode}`);
        return;
      }
      const rewritten = rewriteM3u8Playlist(fetched.body, fetched.finalUrl, proxyOrigin, sid, idx);
      res.writeHead(200, {
        'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      res.end(rewritten);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end(err && err.message ? err.message : 'Bad Gateway');
    }
    return;
  }

  // GET /subtitle/:sid/:idx.vtt
  const subMatch = pathname.match(/^\/subtitle\/([^/]+)\/(\d+)\.vtt$/);
  if (subMatch) {
    const [, sid, idxStr] = subMatch;
    const found = lookupStream(sid, idxStr);
    if (!found || !found.stream.subUrl) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Subtitle not found');
      return;
    }
    try {
      const headers = buildUpstreamHeaders(found.stream, req.headers, { forceIdentity: true });
      const fetched = await fetchUpstreamText(found.stream.subUrl, headers);
      if (fetched.statusCode >= 400) {
        res.writeHead(fetched.statusCode, { 'Content-Type': 'text/plain' });
        res.end(`Upstream subtitle error: ${fetched.statusCode}`);
        return;
      }
      const vtt = convertSubtitleToVtt(fetched.body);
      res.writeHead(200, {
        'Content-Type': 'text/vtt; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      res.end(vtt);
    } catch (err) {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
      res.end(err && err.message ? err.message : 'Bad Gateway');
    }
    return;
  }

  // GET /proxy?sid=...&idx=...&url=...&kind=m3u8?
  if (pathname === '/proxy') {
    const sid = parsedReqUrl.searchParams.get('sid') || '';
    const idxStr = parsedReqUrl.searchParams.get('idx') || '';
    const targetUrl = parsedReqUrl.searchParams.get('url') || '';
    const kind = parsedReqUrl.searchParams.get('kind') || '';

    const found = lookupStream(sid, idxStr);
    if (!found) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Stream session not found');
      return;
    }
    if (!/^https?:\/\//i.test(targetUrl)) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Invalid URL');
      return;
    }
    if (!found.session.allowedUrls.has(targetUrl)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden proxy target');
      return;
    }

    const { stream, idx } = found;
    const isM3u8 = kind === 'm3u8' || /\.m3u8(\?|$)/i.test(targetUrl);

    if (isM3u8) {
      try {
        const headers = buildUpstreamHeaders(stream, req.headers, { forceIdentity: true });
        const fetched = await fetchUpstreamText(targetUrl, headers);
        if (fetched.statusCode >= 400) {
          res.writeHead(fetched.statusCode, { 'Content-Type': 'text/plain' });
          res.end(`Upstream error: ${fetched.statusCode}`);
          return;
        }
        const rewritten = rewriteM3u8Playlist(fetched.body, fetched.finalUrl, proxyOrigin, sid, idx);
        res.writeHead(200, {
          'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
          'Cache-Control': 'no-cache',
        });
        res.end(rewritten);
      } catch (err) {
        res.writeHead(502, { 'Content-Type': 'text/plain' });
        res.end(err && err.message ? err.message : 'Bad Gateway');
      }
      return;
    }

    try {
      const headers = buildUpstreamHeaders(stream, req.headers, { forceIdentity: false });
      const { res: upRes, req: upReq } = await requestUpstream(targetUrl, headers);

      const outHeaders = {};
      for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
        if (upRes.headers[h] !== undefined) {
          outHeaders[h] = upRes.headers[h];
        }
      }
      res.writeHead(upRes.statusCode || 200, outHeaders);

      const onClientClose = () => {
        if (!upRes.destroyed) upRes.destroy();
        if (!upReq.destroyed) upReq.destroy();
      };
      req.on('close', onClientClose);
      upRes.on('error', () => {
        if (!res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'text/plain' });
        }
        res.end();
      });
      upRes.pipe(res);
    } catch (err) {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain' });
      }
      res.end(err && err.message ? err.message : 'Bad Gateway');
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
}

function ensureProxyServer() {
  if (proxyServer && proxyOrigin) {
    return Promise.resolve(proxyOrigin);
  }
  if (proxyStartPromise) {
    return proxyStartPromise;
  }
  proxyStartPromise = new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      handleProxyRequest(req, res).catch((err) => {
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'text/plain' });
        }
        res.end(err && err.message ? err.message : 'Internal proxy error');
      });
    });
    server.on('error', (err) => {
      proxyStartPromise = null;
      reject(err);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      proxyServer = server;
      proxyOrigin = `http://127.0.0.1:${addr.port}`;
      proxyStartPromise = null;
      resolve(proxyOrigin);
    });
  });
  return proxyStartPromise;
}

function stopStreamProxy() {
  for (const child of Array.from(activeResolvers)) {
    terminateChildProcess(child);
  }
  activeResolvers.clear();
  if (proxyServer) {
    try {
      proxyServer.close();
    } catch {
      // ignore
    }
    proxyServer = null;
    proxyOrigin = null;
    proxyStartPromise = null;
  }
  sessions.clear();
}

function registerSession(streams) {
  const sessionId = crypto.randomBytes(12).toString('hex');
  const allowedUrls = new Set();
  for (const s of streams || []) {
    if (s.videoUrl) allowedUrls.add(s.videoUrl);
    if (s.audioUrl) allowedUrls.add(s.audioUrl);
    if (s.subUrl) allowedUrls.add(s.subUrl);
  }
  sessions.set(sessionId, { streams, allowedUrls, createdAt: Date.now() });
  while (sessions.size > MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (oldestKey === undefined) break;
    sessions.delete(oldestKey);
  }
  return sessionId;
}

async function resolveAnimeStream(params = {}, opts = {}) {
  const title = String(params.title || '').trim();
  const altTitle = params.altTitle ? String(params.altTitle).trim() : '';
  const episode = Math.max(1, parseInt(params.episode, 10) || 1);
  const requestedDub = Boolean(params.dub);
  const incognito = Boolean(params.incognito);
  const quality = String(params.quality || 'best').trim() || 'best';
  const resolverFn = typeof opts.resolverFn === 'function' ? opts.resolverFn : resolveAniCliDebug;

  if (!title) {
    return { ok: false, error: 'Missing anime title.' };
  }

  const isNoSourcesError = (msg) =>
    /no (english dub |subbed |stream )?sources found|no valid sources/i.test(msg || '');

  let actualTitle = title;
  let actualDub = requestedDub;
  let fallbackToSub = false;
  let fallbackToDub = false;
  let subAvailable;
  let dubAvailable;

  let result = await resolverFn({
    title: actualTitle,
    episode,
    dub: actualDub,
    quality,
    incognito,
    ...opts,
  });

  if (
    !result.ok &&
    altTitle &&
    altTitle.toLowerCase() !== title.toLowerCase() &&
    /could not find|no results/i.test(result.error || '')
  ) {
    actualTitle = altTitle;
    result = await resolverFn({
      title: actualTitle,
      episode,
      dub: actualDub,
      quality,
      incognito,
      ...opts,
    });
  }

  if (result.ok && result.streams && result.streams.length > 0) {
    if (actualDub) dubAvailable = true;
    else subAvailable = true;
  } else if (!result.ok && isNoSourcesError(result.error)) {
    if (requestedDub) {
      // DUB unavailable -> try routing to SUB
      dubAvailable = false;
      const subResult = await resolverFn({
        title: actualTitle,
        episode,
        dub: false,
        quality,
        incognito,
        ...opts,
      });
      if (subResult.ok && subResult.streams && subResult.streams.length > 0) {
        result = subResult;
        actualDub = false;
        fallbackToSub = true;
        subAvailable = true;
      } else {
        subAvailable = false;
        return {
          ok: false,
          error: 'No Sub or Dub stream sources found for this episode.',
          requestedDub,
          subAvailable,
          dubAvailable,
        };
      }
    } else {
      // SUB unavailable -> try routing to DUB
      subAvailable = false;
      const dubResult = await resolverFn({
        title: actualTitle,
        episode,
        dub: true,
        quality,
        incognito,
        ...opts,
      });
      if (dubResult.ok && dubResult.streams && dubResult.streams.length > 0) {
        result = dubResult;
        actualDub = true;
        fallbackToDub = true;
        dubAvailable = true;
      } else {
        dubAvailable = false;
        return {
          ok: false,
          error: 'No Sub or Dub stream sources found for this episode.',
          requestedDub,
          subAvailable,
          dubAvailable,
        };
      }
    }
  }

  if (!result.ok || !result.streams || result.streams.length === 0) {
    return {
      ok: false,
      error: result.error || 'No playable stream found.',
      requestedDub,
      subAvailable,
      dubAvailable,
    };
  }

  let origin;
  try {
    origin = await ensureProxyServer();
  } catch (err) {
    return {
      ok: false,
      error: `Failed to start local stream proxy: ${err && err.message ? err.message : String(err)}`,
    };
  }

  const sessionId = registerSession(result.streams);
  const streams = result.streams.map((s, idx) => ({
    id: idx,
    label: `${s.quality} • ${s.server}`,
    quality: s.quality,
    server: s.server,
    isHls: s.isHls,
    hasAudioTrack: Boolean(s.audioUrl),
    hasSubtitles: Boolean(s.subUrl),
    playUrl: s.isHls
      ? `${origin}/master/${sessionId}/${idx}.m3u8`
      : `${origin}/proxy?sid=${sessionId}&idx=${idx}&url=${encodeURIComponent(s.videoUrl)}`,
    subtitleUrl: s.subUrl ? `${origin}/subtitle/${sessionId}/${idx}.vtt` : null,
  }));

  return {
    ok: true,
    sessionId,
    title: actualTitle,
    episode,
    dub: actualDub,
    requestedDub,
    fallbackToSub,
    fallbackToDub,
    subAvailable,
    dubAvailable,
    selectedIndex: result.selectedIndex,
    streams,
  };
}

module.exports = {
  convertSubtitleToVtt,
  parseAniCliDebugOutput,
  resolveAnimeStream,
  stopStreamProxy,
};
