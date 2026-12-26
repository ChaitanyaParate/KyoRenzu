const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const DESKTOP_FILE_NAME = 'kyorenzu.desktop';
const ICON_FILE_NAME = 'kyorenzu.png';

function parseOsRelease(content) {
  const fields = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    fields[key] = value;
  }
  return fields;
}

function isUbuntuLinux(options = {}) {
  const platform = options.platform ?? process.platform;
  if (platform !== 'linux') return false;

  const candidates = options.osReleasePath
    ? [options.osReleasePath]
    : ['/etc/os-release', '/usr/lib/os-release'];

  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const content = fs.readFileSync(candidate, 'utf8');
      const fields = parseOsRelease(content);
      return (fields.ID || '').toLowerCase() === 'ubuntu';
    } catch {
      // Try next candidate
    }
  }
  return false;
}

function escapeDesktopExecArg(arg) {
  const escaped = String(arg)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/`/g, '\\`')
    .replace(/\$/g, '\\$')
    .replace(/%/g, '%%');
  return `"${escaped}"`;
}

function buildDesktopEntryContent(appImagePath, iconPath) {
  const execLine = `${escapeDesktopExecArg(appImagePath)} --no-sandbox %U`;
  return [
    '[Desktop Entry]',
    'Version=1.0',
    'Type=Application',
    'Name=KyōRenzu',
    'GenericName=Anime Library & Recommender',
    'Comment=Personal anime library manager, streaming workstation, and multimodal AI recommendation engine.',
    `Exec=${execLine}`,
    `Icon=${iconPath}`,
    'Terminal=false',
    'Categories=AudioVideo;Video;Player;',
    'Keywords=anime;streaming;recommender;kyorenzu;mal;',
    'StartupNotify=true',
    'StartupWMClass=kyorenzu',
    'X-AppImage-Managed-By=kyorenzu',
    '',
  ].join('\n');
}

function resolvePaths(options = {}) {
  const env = options.env ?? process.env;
  const homeDir = options.homeDir ?? os.homedir();
  const dataHome = (env.XDG_DATA_HOME && env.XDG_DATA_HOME.trim()) || path.join(homeDir, '.local', 'share');
  const applicationsDir = path.join(dataHome, 'applications');
  const desktopFilePath = path.join(applicationsDir, DESKTOP_FILE_NAME);
  const hicolorDir = path.join(dataHome, 'icons', 'hicolor');
  const iconFilePath = path.join(hicolorDir, '512x512', 'apps', ICON_FILE_NAME);
  const appImagePath = env.APPIMAGE && env.APPIMAGE.trim() ? env.APPIMAGE.trim() : null;
  return { applicationsDir, desktopFilePath, hicolorDir, iconFilePath, appImagePath };
}

function getDesktopEntryStatus(options = {}) {
  const platform = options.platform ?? process.platform;
  const { desktopFilePath, iconFilePath, appImagePath } = resolvePaths(options);

  let supported = true;
  let reason = null;

  if (platform !== 'linux') {
    supported = false;
    reason = 'not-linux';
  } else if (!isUbuntuLinux({ platform, osReleasePath: options.osReleasePath })) {
    supported = false;
    reason = 'not-ubuntu';
  } else if (!appImagePath || !fs.existsSync(appImagePath)) {
    supported = false;
    reason = 'not-appimage';
  }

  let installed = false;
  try {
    installed = fs.existsSync(desktopFilePath);
  } catch {
    installed = false;
  }

  let pathMatchesCurrent = false;
  if (installed && supported && appImagePath) {
    try {
      const content = fs.readFileSync(desktopFilePath, 'utf8');
      const execLine = content.split(/\r?\n/).find((line) => line.startsWith('Exec='));
      if (execLine) {
        pathMatchesCurrent = execLine.includes(escapeDesktopExecArg(appImagePath));
      }
    } catch {
      pathMatchesCurrent = false;
    }
  }

  return {
    supported,
    installed,
    pathMatchesCurrent,
    desktopFilePath,
    iconFilePath,
    appImagePath,
    reason,
  };
}

function refreshDesktopCaches(applicationsDir, hicolorDir) {
  try {
    spawnSync('update-desktop-database', [applicationsDir], { timeout: 3000, stdio: 'ignore' });
  } catch {
    // Non-fatal
  }
  try {
    spawnSync('gtk-update-icon-cache', ['-f', '-t', hicolorDir], { timeout: 3000, stdio: 'ignore' });
  } catch {
    // Non-fatal
  }
}

function installDesktopEntry(options = {}) {
  const status = getDesktopEntryStatus(options);
  if (!status.supported) {
    return {
      ok: false,
      error: `Desktop shortcut is only supported when running the AppImage on Ubuntu (${status.reason})`,
      status,
    };
  }

  const { applicationsDir, desktopFilePath, hicolorDir, iconFilePath, appImagePath } = resolvePaths(options);
  const iconSourcePath = options.iconSourcePath ?? path.join(__dirname, 'logo.png');

  try {
    fs.mkdirSync(applicationsDir, { recursive: true });
    fs.mkdirSync(path.dirname(iconFilePath), { recursive: true });

    let iconRef = 'kyorenzu';
    try {
      // Read/write instead of copyFileSync so packaged app.asar sources work reliably
      const iconBytes = fs.readFileSync(iconSourcePath);
      fs.writeFileSync(iconFilePath, iconBytes);
      iconRef = iconFilePath;
    } catch {
      iconRef = 'kyorenzu';
    }

    const desktopContent = buildDesktopEntryContent(appImagePath, iconRef);
    fs.writeFileSync(desktopFilePath, desktopContent, 'utf8');
    fs.chmodSync(desktopFilePath, 0o755);

    if (options.runRefreshCommands !== false) {
      refreshDesktopCaches(applicationsDir, hicolorDir);
    }

    return { ok: true, status: getDesktopEntryStatus(options) };
  } catch (err) {
    return {
      ok: false,
      error: err && err.message ? err.message : String(err),
      status: getDesktopEntryStatus(options),
    };
  }
}

function removeDesktopEntry(options = {}) {
  const status = getDesktopEntryStatus(options);
  if (!status.supported) {
    return {
      ok: false,
      error: `Desktop shortcut is only supported when running the AppImage on Ubuntu (${status.reason})`,
      status,
    };
  }

  const { applicationsDir, desktopFilePath, hicolorDir, iconFilePath } = resolvePaths(options);

  try {
    if (fs.existsSync(desktopFilePath)) {
      fs.unlinkSync(desktopFilePath);
    }
    if (fs.existsSync(iconFilePath)) {
      fs.unlinkSync(iconFilePath);
    }

    if (options.runRefreshCommands !== false) {
      refreshDesktopCaches(applicationsDir, hicolorDir);
    }

    return { ok: true, status: getDesktopEntryStatus(options) };
  } catch (err) {
    return {
      ok: false,
      error: err && err.message ? err.message : String(err),
      status: getDesktopEntryStatus(options),
    };
  }
}

module.exports = {
  isUbuntuLinux,
  escapeDesktopExecArg,
  buildDesktopEntryContent,
  getDesktopEntryStatus,
  installDesktopEntry,
  removeDesktopEntry,
};
