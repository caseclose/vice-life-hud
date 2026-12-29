'use strict';

const {
  app,
  BrowserWindow,
  Menu,
  Tray,
  ipcMain,
  nativeImage,
  nativeTheme,
  powerMonitor,
  screen,
  shell,
} = require('electron');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const https = require('https');
const os = require('os');
const path = require('path');

// Allow VICE FM radio playback without gesture lockouts inside tray popover
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const POPOVER_WIDTH = 384;
const DEFAULT_POPOVER_HEIGHT = 656;
const DEFAULT_URL = 'http://127.0.0.1:8765';
const DEMO_URL = 'https://caseclose.github.io/vice-life-hud/demo';

// Enforce single instance across Windows / Linux / macOS
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

let tray = null;
let popoverWindow = null;
let iconWindow = null;
let settingsWindow = null;
let iconRendererReady = false;
let isQuitting = false;
let startingLocalServer = false;
let lastBlurHideAt = 0;
let currentPopoverHeight = DEFAULT_POPOVER_HEIGHT;

const telemetry = {
  level: null,
  totalXp: null,
  progressPct: 68,
  vitalsDone: 0,
  vitalsTotal: 4,
  waterVal: 0,
  standVal: 0,
  standTarget: 10,
  teaHit: false,
  wantedStars: 0,
  isPlaying: false,
  stationName: '',
};

// MARK: - Tri-lingual Localization (Default: Follow OS System Language)

const VALID_LANG_PREFS = new Set(['auto', 'zh', 'en', 'ja']);
const LANG_NATIVE_NAMES = { zh: '中文', en: 'English', ja: '日本語' };

function detectSystemLang() {
  let raw = '';
  try {
    raw = app.getLocale() || '';
  } catch (_) {
    // ignore before ready
  }
  if (!raw) {
    raw = process.env.LC_ALL || process.env.LANG || 'en';
  }
  const lower = String(raw).toLowerCase();
  if (lower.startsWith('zh')) return 'zh';
  if (lower.startsWith('ja')) return 'ja';
  return 'en';
}

function getResolvedLang() {
  if (settings.language && settings.language !== 'auto' && VALID_LANG_PREFS.has(settings.language)) {
    return settings.language;
  }
  return detectSystemLang();
}

function tr(en, zh, ja) {
  const l = getResolvedLang();
  if (l === 'zh') return zh;
  if (l === 'ja') return ja;
  return en;
}

// MARK: - Settings Persistence

function settingsFilePath() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function detectRepoRoot(savedRoot) {
  const candidates = [
    process.env.HUD_REPO_ROOT,
    savedRoot,
    path.resolve(__dirname, '..', '..'),
  ].filter(Boolean);
  for (const dir of candidates) {
    try {
      if (fs.existsSync(path.join(dir, 'tools', 'start_hud.py'))) {
        return dir;
      }
    } catch (_) {
      // ignore
    }
  }
  return null;
}

function parseCliUrlOverride() {
  for (const arg of process.argv.slice(1)) {
    if (arg.startsWith('--url=')) {
      const val = arg.slice('--url='.length).trim();
      if (val) return val;
    }
  }
  if (process.env.VICE_HUD_URL && process.env.VICE_HUD_URL.trim()) {
    return process.env.VICE_HUD_URL.trim();
  }
  return null;
}

function loadSettings() {
  const defaults = {
    baseURL: DEFAULT_URL,
    iconStyle: 'neon', // 'neon' | 'mono'
    language: 'auto', // 'auto' | 'zh' | 'en' | 'ja'
    repoRoot: null,
  };
  try {
    const raw = fs.readFileSync(settingsFilePath(), 'utf-8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.baseURL === 'string' && parsed.baseURL.trim()) {
        defaults.baseURL = parsed.baseURL.trim();
      }
      if (parsed.iconStyle === 'mono' || parsed.iconStyle === 'neon') {
        defaults.iconStyle = parsed.iconStyle;
      }
      if (typeof parsed.language === 'string' && VALID_LANG_PREFS.has(parsed.language)) {
        defaults.language = parsed.language;
      }
      if (typeof parsed.repoRoot === 'string' && parsed.repoRoot.trim()) {
        defaults.repoRoot = parsed.repoRoot.trim();
      }
    }
  } catch (_) {
    // first launch
  }
  const cliUrl = parseCliUrlOverride();
  if (cliUrl) {
    defaults.baseURL = cliUrl;
  }
  defaults.repoRoot = detectRepoRoot(defaults.repoRoot);
  return defaults;
}

let settings = {
  baseURL: DEFAULT_URL,
  iconStyle: 'neon',
  language: 'auto',
  repoRoot: null,
};

function saveSettings(next) {
  settings = {
    ...settings,
    ...next,
  };
  if (!settings.baseURL || !String(settings.baseURL).trim()) {
    settings.baseURL = DEFAULT_URL;
  }
  settings.baseURL = String(settings.baseURL).trim().replace(/\/+$/, '');
  settings.iconStyle = settings.iconStyle === 'mono' ? 'mono' : 'neon';
  settings.language = VALID_LANG_PREFS.has(settings.language) ? settings.language : 'auto';
  try {
    fs.mkdirSync(path.dirname(settingsFilePath()), { recursive: true });
    fs.writeFileSync(settingsFilePath(), JSON.stringify(settings, null, 2) + '\n', 'utf-8');
  } catch (err) {
    console.error('[tray] failed to save settings:', err);
  }
}

function isLocalBaseURL(rawUrl) {
  try {
    const u = new URL(rawUrl);
    const h = (u.hostname || '').toLowerCase();
    return h === '127.0.0.1' || h === 'localhost' || h === '::1';
  } catch (_) {
    return false;
  }
}

function buildMenubarURL(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.searchParams.set('surface', 'menubar');
    if (settings.language && settings.language !== 'auto') {
      u.searchParams.set('lang', settings.language);
    } else {
      u.searchParams.delete('lang');
    }
    return u.toString();
  } catch (_) {
    return null;
  }
}

function buildFullHudURL(rawUrl) {
  try {
    const u = new URL(rawUrl);
    u.searchParams.delete('surface');
    u.searchParams.delete('menubar');
    if (settings.language && settings.language !== 'auto') {
      u.searchParams.set('lang', settings.language);
    } else {
      u.searchParams.delete('lang');
    }
    return u.toString();
  } catch (_) {
    return null;
  }
}

function syncLanguageToPopover(pref) {
  if (!popoverWindow || popoverWindow.isDestroyed()) return;
  const safePref = VALID_LANG_PREFS.has(pref) ? pref : 'auto';
  popoverWindow.webContents
    .executeJavaScript(`window.__viceSetLanguage && window.__viceSetLanguage(${JSON.stringify(safePref)});`)
    .catch(() => {});
}

function safeOpenExternal(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      shell.openExternal(u.toString());
    }
  } catch (_) {
    // ignore invalid or disallowed protocol
  }
}

// MARK: - Cross-Platform Launch at Login (Windows / Linux / macOS)

function linuxAutostartPath() {
  const cfgHome = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  return path.join(cfgHome, 'autostart', 'vice-life-hud.desktop');
}

function getLaunchAtLogin() {
  if (process.platform === 'linux') {
    return fs.existsSync(linuxAutostartPath());
  }
  try {
    return Boolean(app.getLoginItemSettings().openAtLogin);
  } catch (_) {
    return false;
  }
}

function setLaunchAtLogin(enabled) {
  if (process.platform === 'linux') {
    const desktopFile = linuxAutostartPath();
    if (!enabled) {
      try {
        fs.unlinkSync(desktopFile);
      } catch (_) {
        // ignore
      }
      return;
    }
    const execCmd = app.isPackaged
      ? (process.env.APPIMAGE || process.execPath)
      : `"${process.execPath}" "${__dirname}"`;
    const content = [
      '[Desktop Entry]',
      'Type=Application',
      'Name=VICE LIFE HUD',
      'Comment=Local-first AI-native Life OS & gamified HUD',
      `Exec=${execCmd}`,
      'Terminal=false',
      'X-GNOME-Autostart-enabled=true',
      '',
    ].join('\n');
    try {
      fs.mkdirSync(path.dirname(desktopFile), { recursive: true });
      fs.writeFileSync(desktopFile, content, 'utf-8');
    } catch (err) {
      console.error('[tray] failed to write Linux autostart file:', err);
    }
    return;
  }

  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(enabled),
      path: process.execPath,
      args: app.isPackaged ? [] : [__dirname],
    });
  } catch (err) {
    console.error('[tray] failed to update login item settings:', err);
  }
}

// MARK: - HTTP Probe & Telemetry Bootstrap

function httpGetJson(rawUrl, timeoutMs = 3000) {
  return new Promise((resolve) => {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch (_) {
      resolve({ ok: false, status: 0, json: null });
      return;
    }
    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.get(parsed, { timeout: timeoutMs }, (res) => {
      let body = '';
      res.setEncoding('utf-8');
      res.on('data', (chunk) => {
        if (body.length < 2 * 1024 * 1024) body += chunk;
      });
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(body);
        } catch (_) {
          // non-JSON
        }
        resolve({ ok: res.statusCode >= 200 && res.statusCode < 500, status: res.statusCode || 0, json });
      });
    });
    req.on('error', () => resolve({ ok: false, status: 0, json: null }));
    req.on('timeout', () => {
      req.destroy();
      resolve({ ok: false, status: 0, json: null });
    });
  });
}

async function fetchInitialTelemetry() {
  const base = settings.baseURL.replace(/\/+$/, '');
  const res = await httpGetJson(`${base}/api/state`, 3500);
  if (!res.ok || res.status !== 200 || !res.json || !res.json.profile) return;
  const p = res.json.profile;
  telemetry.level = typeof p.level === 'number' ? p.level : null;
  telemetry.totalXp = typeof p.total_xp === 'number' ? p.total_xp : null;
  if (typeof p.progress_pct === 'number') telemetry.progressPct = p.progress_pct;

  const cores = res.json.cores || {};
  if (cores.wanted && typeof cores.wanted.stars === 'number') {
    telemetry.wantedStars = cores.wanted.stars;
  }
  const dh = cores.daily_habits;
  if (dh && typeof dh === 'object') {
    let done = 0;
    if (dh.water) {
      telemetry.waterVal = Number(dh.water.value || 0);
      if (dh.water.hit) done += 1;
    }
    if (dh.stand) {
      telemetry.standVal = Number(dh.stand.value || 0);
      telemetry.standTarget = Number(dh.stand.target || 10);
      if (dh.stand.hit) done += 1;
    }
    if (dh.tea) {
      telemetry.teaHit = Boolean(dh.tea.hit);
      if (telemetry.teaHit) done += 1;
    }
    if (dh.steps && dh.steps.hit) done += 1;
    telemetry.vitalsDone = done;
  }
  await updateTrayAppearance();
}

// MARK: - Local Python Backend Auto-Start

function findPythonCommand() {
  const candidates =
    process.platform === 'win32'
      ? [
          ['py', ['-3']],
          ['python', []],
          ['python3', []],
        ]
      : [
          ['python3', []],
          ['python', []],
        ];
  for (const [cmd, prefix] of candidates) {
    const check = spawnSync(cmd, [...prefix, '--version'], {
      stdio: 'ignore',
      windowsHide: true,
      timeout: 2000,
    });
    if (check.status === 0) {
      return { cmd, prefix };
    }
  }
  return null;
}

function startLocalServerAndReload() {
  if (startingLocalServer) return;
  const root = settings.repoRoot;
  if (!root) {
    loadConfiguredURL();
    return;
  }
  const scriptPath = path.join(root, 'tools', 'start_hud.py');
  if (!fs.existsSync(scriptPath)) {
    loadConfiguredURL();
    return;
  }
  const py = findPythonCommand();
  if (!py) {
    showFallbackHTML(
      tr(
        'Python 3 was not found in PATH.',
        '未找到 Python 3 运行环境，请检查 PATH。',
        'PATH に Python 3 が見つかりませんでした。'
      )
    );
    return;
  }

  let port = '8765';
  try {
    const u = new URL(settings.baseURL);
    if (u.port) port = u.port;
  } catch (_) {
    // default 8765
  }

  startingLocalServer = true;
  showConnectingHTML(
    tr(
      'Starting local VICE LIFE HUD server in background...',
      '正在后台启动本地 VICE LIFE HUD 服务...',
      'ローカルの VICE LIFE HUD サーバーを起動中...'
    )
  );

  const child = spawn(
    py.cmd,
    [...py.prefix, scriptPath, '--background', '--no-open', '--port', port],
    {
      cwd: root,
      stdio: 'ignore',
      windowsHide: true,
    }
  );

  const finish = () => {
    startingLocalServer = false;
    setTimeout(() => {
      loadConfiguredURL();
      fetchInitialTelemetry();
    }, 350);
  };

  child.on('exit', finish);
  child.on('error', finish);
}

// MARK: - Dynamic Sculpted V-Ring Tray Icon Renderer

function createIconRendererWindow() {
  iconWindow = new BrowserWindow({
    show: false,
    width: 64,
    height: 64,
    skipTaskbar: true,
    webPreferences: {
      contextIsolation: false,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  iconWindow.webContents.once('did-finish-load', () => {
    iconRendererReady = true;
    updateTrayAppearance();
  });
  iconWindow.loadFile(path.join(__dirname, 'icon-renderer.html'));
}

async function renderDynamicTrayImage() {
  const baseSize = process.platform === 'win32' ? 16 : 22;
  if (!iconWindow || iconWindow.isDestroyed() || !iconRendererReady) {
    const fallbackPath = path.join(__dirname, 'assets', 'icon.png');
    if (fs.existsSync(fallbackPath)) {
      return nativeImage.createFromPath(fallbackPath).resize({ width: baseSize, height: baseSize });
    }
    return nativeImage.createEmpty();
  }

  const isDarkBar = nativeTheme.shouldUseDarkColors;

  const opts1x = {
    size: baseSize,
    progressPct: telemetry.progressPct,
    isDarkBar,
    iconStyle: settings.iconStyle,
    isPlaying: telemetry.isPlaying,
  };
  const opts2x = { ...opts1x, size: baseSize * 2 };

  try {
    const [data1x, data2x] = await Promise.all([
      iconWindow.webContents.executeJavaScript(`window.renderViceTrayIcon(${JSON.stringify(opts1x)})`),
      iconWindow.webContents.executeJavaScript(`window.renderViceTrayIcon(${JSON.stringify(opts2x)})`),
    ]);

    const img = nativeImage.createEmpty();
    const buf1 = Buffer.from(String(data1x).replace(/^data:image\/png;base64,/, ''), 'base64');
    const buf2 = Buffer.from(String(data2x).replace(/^data:image\/png;base64,/, ''), 'base64');
    img.addRepresentation({ scaleFactor: 1.0, width: baseSize, height: baseSize, buffer: buf1 });
    img.addRepresentation({ scaleFactor: 2.0, width: baseSize * 2, height: baseSize * 2, buffer: buf2 });
    if (process.platform === 'darwin' && settings.iconStyle === 'mono') {
      img.setTemplateImage(true);
    }
    return img;
  } catch (err) {
    console.error('[tray] icon render error:', err);
    const fallbackPath = path.join(__dirname, 'assets', 'icon.png');
    return nativeImage.createFromPath(fallbackPath).resize({ width: baseSize, height: baseSize });
  }
}

function buildTooltip() {
  if (telemetry.level !== null) {
    const xpPart =
      telemetry.totalXp !== null
        ? ` (${telemetry.totalXp} XP · ${Math.round(telemetry.progressPct)}%)`
        : '';
    const teaPart = telemetry.teaHit ? '✓' : '—';
    const fmPart =
      telemetry.isPlaying && telemetry.stationName ? ` · FM: ${telemetry.stationName}` : '';
    const waterLbl = tr('Water', '喝水', '水分');
    const standLbl = tr('Stand', '起立', 'スタンド');
    const teaLbl = tr('Tea', '下午茶', 'お茶');
    return `VICE LIFE HUD · LV.${telemetry.level}${xpPart} · ${waterLbl} ${telemetry.waterVal}ml · ${standLbl} ${telemetry.standVal}/${telemetry.standTarget} · ${teaLbl} ${teaPart}${fmPart}`;
  }
  return tr(
    'VICE LIFE HUD · Click to toggle dashboard',
    'VICE LIFE HUD · 左键打开看板，右键更多设置',
    'VICE LIFE HUD · クリックでダッシュボード切替'
  );
}

async function updateTrayAppearance() {
  if (!tray || tray.isDestroyed()) return;
  const img = await renderDynamicTrayImage();
  if (!tray || tray.isDestroyed()) return;
  tray.setImage(img);
  tray.setToolTip(buildTooltip());
  if (process.platform === 'darwin') {
    tray.setTitle(telemetry.level !== null ? ` ${telemetry.level}` : '');
  }
  refreshTrayContextMenu();
}

// MARK: - Taskbar-Aware Floating Popover Window

function computePopoverPosition(winW, winH) {
  const trayBounds = tray && !tray.isDestroyed() ? tray.getBounds() : { x: 0, y: 0, width: 0, height: 0 };
  const hasTrayBounds = trayBounds && trayBounds.width > 0 && trayBounds.height > 0;

  let display;
  if (hasTrayBounds) {
    display = screen.getDisplayNearestPoint({
      x: Math.round(trayBounds.x + trayBounds.width / 2),
      y: Math.round(trayBounds.y + trayBounds.height / 2),
    });
  } else {
    display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  }
  const wa = display.workArea;

  let x;
  let y;
  if (hasTrayBounds) {
    x = Math.round(trayBounds.x + trayBounds.width / 2 - winW / 2);
    const isTopBar = trayBounds.y < wa.y + wa.height / 2;
    if (isTopBar) {
      y = Math.round(Math.max(wa.y + 8, trayBounds.y + trayBounds.height + 6));
    } else {
      y = Math.round(Math.min(wa.y + wa.height - winH - 8, trayBounds.y - winH - 8));
    }
  } else {
    // Graceful fallback for Linux Wayland / GNOME AppIndicator where tray bounds are 0
    x = wa.x + wa.width - winW - 12;
    y = process.platform === 'win32' ? wa.y + wa.height - winH - 12 : wa.y + 10;
  }

  x = Math.max(wa.x + 8, Math.min(wa.x + wa.width - winW - 8, x));
  y = Math.max(wa.y + 8, Math.min(wa.y + wa.height - winH - 8, y));
  return { x, y };
}

function createPopoverWindow() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  popoverWindow = new BrowserWindow({
    width: POPOVER_WIDTH,
    height: currentPopoverHeight,
    show: false,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    transparent: false,
    backgroundColor: '#0d081d',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
    },
  });

  if (process.platform === 'darwin') {
    popoverWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  popoverWindow.on('blur', () => {
    if (!popoverWindow || popoverWindow.isDestroyed()) return;
    if (popoverWindow.isVisible()) {
      lastBlurHideAt = Date.now();
      popoverWindow.hide();
    }
  });

  popoverWindow.on('close', (e) => {
    if (!isQuitting) {
      e.preventDefault();
      popoverWindow.hide();
    }
  });

  popoverWindow.webContents.setWindowOpenHandler(({ url }) => {
    safeOpenExternal(url);
    return { action: 'deny' };
  });

  popoverWindow.webContents.on('did-fail-load', (_event, errorCode, errorDesc, _url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return; // ignore ERR_ABORTED
    const reason = errorDesc || errorCode;
    showFallbackHTML(
      tr(
        `Unable to connect to HUD server (${reason})`,
        `无法连接到 HUD 服务（${reason}）`,
        `HUD サーバーに接続できません（${reason}）`
      )
    );
  });
}

function showPopover() {
  if (!popoverWindow || popoverWindow.isDestroyed()) return;
  const pos = computePopoverPosition(POPOVER_WIDTH, currentPopoverHeight);
  popoverWindow.setBounds({
    x: pos.x,
    y: pos.y,
    width: POPOVER_WIDTH,
    height: currentPopoverHeight,
  });
  popoverWindow.show();
  popoverWindow.focus();
  popoverWindow.webContents
    .executeJavaScript('window.__viceMenubarRefresh && window.__viceMenubarRefresh();')
    .catch(() => {});
}

function togglePopover() {
  if (!popoverWindow || popoverWindow.isDestroyed()) return;
  if (popoverWindow.isVisible()) {
    popoverWindow.hide();
  } else {
    showPopover();
  }
}

function loadConfiguredURL() {
  if (!popoverWindow || popoverWindow.isDestroyed()) return;
  const target = buildMenubarURL(settings.baseURL);
  if (!target) {
    showFallbackHTML(
      tr(
        'Invalid data source URL — please check Settings.',
        '数据源 URL 格式无效，请检查设置。',
        'データソース URL の形式が無効です。設定を確認してください。'
      )
    );
    return;
  }
  popoverWindow.loadURL(target, { extraHeaders: 'Cache-Control: no-cache\n' });
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function showConnectingHTML(statusText) {
  if (!popoverWindow || popoverWindow.isDestroyed()) return;
  const html = `<!doctype html><html><head><meta charset="utf-8" /><style>
    :root { color-scheme: dark light; }
    body { margin:0; padding:28px 20px; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans",sans-serif;
      background:#0d081d; color:#f7f4ff; display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:280px; text-align:center; }
    @media (prefers-color-scheme: light) { body { background:#fff6ee; color:#1b112e; } .card { background:#fff; border-color:rgba(224,52,118,0.24); } .sub { color:#544670; } }
    .bar { position:fixed; top:0; left:0; right:0; height:3px; background:linear-gradient(90deg,#00f0ff,#ff2e93,#ffb84d); }
    .card { width:100%; box-sizing:border-box; padding:22px 18px; border-radius:14px; background:rgba(23,16,44,0.9); border:1px solid rgba(0,240,255,0.26); }
    .title { font-weight:900; letter-spacing:0.08em; font-size:16px; margin-bottom:8px; }
    .sub { font-size:12.5px; color:#b4a9d1; line-height:1.5; }
    .spinner { width:22px; height:22px; border-radius:999px; border:2.5px solid rgba(0,240,255,0.25); border-top-color:#00f0ff; animation:spin 0.8s linear infinite; margin:0 auto 12px; }
    @keyframes spin { to { transform:rotate(360deg); } }
  </style></head><body><div class="bar"></div><div class="card"><div class="spinner"></div><div class="title">VICE LIFE HUD</div><div class="sub">${escapeHtml(statusText)}</div></div></body></html>`;
  popoverWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

function showFallbackHTML(message) {
  if (!popoverWindow || popoverWindow.isDestroyed()) return;
  const startLbl = tr('Start Local Server', '一键启动本地服务', 'ローカル起動');
  const retryLbl = tr('Retry', '重试连接', '再試行');
  const settingsLbl = tr('Settings', '切换数据源', '設定を開く');
  const quitLbl = tr('Quit', '退出', '終了');
  const offlineTitle = tr('VICE LIFE HUD Disconnected', 'VICE LIFE HUD 未连接', 'VICE LIFE HUD 未接続');

  const localBtn = isLocalBaseURL(settings.baseURL)
    ? `<button class="btn primary" onclick="send('startLocal')">${escapeHtml(startLbl)}</button>`
    : '';
  const html = `<!doctype html><html><head><meta charset="utf-8" /><style>
    :root { color-scheme: dark light; }
    body { margin:0; padding:24px 18px; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans",sans-serif;
      background:#0d081d; color:#f7f4ff; display:flex; flex-direction:column; align-items:center; }
    @media (prefers-color-scheme: light) { body { background:#fff6ee; color:#1b112e; } .card { background:#fff; border-color:rgba(224,52,118,0.24); } .sub,.url { color:#544670; } .btn { background:rgba(27,17,46,0.06); color:#1b112e; } }
    .bar { position:fixed; top:0; left:0; right:0; height:3px; background:linear-gradient(90deg,#00f0ff,#ff2e93,#ffb84d); }
    .card { width:100%; box-sizing:border-box; padding:20px 16px; border-radius:14px; background:rgba(23,16,44,0.9); border:1px solid rgba(255,71,111,0.42); text-align:center; }
    .title { font-weight:900; font-size:15px; letter-spacing:0.06em; margin-bottom:6px; }
    .sub { font-size:12px; color:#b4a9d1; line-height:1.5; margin-bottom:10px; }
    .url { font-family:ui-monospace,Menlo,Consolas,monospace; font-size:11px; color:#00f0ff; background:rgba(0,240,255,0.1); padding:4px 8px; border-radius:6px; display:inline-block; margin-bottom:14px; word-break:break-all; }
    .actions { display:flex; flex-wrap:wrap; gap:8px; justify-content:center; }
    .btn { border:1px solid rgba(0,240,255,0.3); background:rgba(255,255,255,0.07); color:#f7f4ff; padding:7px 12px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer; }
    .btn.primary { background:linear-gradient(135deg,#00f0ff,#ff2e93); color:#090612; border:none; }
  </style></head><body><div class="bar"></div><div class="card">
    <div class="title">${escapeHtml(offlineTitle)}</div>
    <div class="sub">${escapeHtml(message)}</div>
    <div class="url">${escapeHtml(settings.baseURL)}</div>
    <div class="actions">
      ${localBtn}
      <button class="btn" onclick="send('reload')">${escapeHtml(retryLbl)}</button>
      <button class="btn" onclick="send('openSettings')">${escapeHtml(settingsLbl)}</button>
      <button class="btn" onclick="send('quit')">${escapeHtml(quitLbl)}</button>
    </div>
  </div><script>
    function send(type) { try { window.viceHudBridge && window.viceHudBridge.postMessage({ type }); } catch (e) {} }
  </script></body></html>`;
  popoverWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

// MARK: - Settings Modal Window

function openSettingsWindow() {
  if (popoverWindow && !popoverWindow.isDestroyed()) {
    popoverWindow.hide();
  }
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  settingsWindow = new BrowserWindow({
    width: 440,
    height: 458,
    resizable: false,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    title: tr('VICE LIFE HUD · Settings', 'VICE LIFE HUD · 设置', 'VICE LIFE HUD · 設定'),
    backgroundColor: '#0d081d',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'settings-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });
  settingsWindow.loadFile(path.join(__dirname, 'settings.html'));
}

// MARK: - System Tray & Context Menu

function applyLanguagePreference(pref) {
  const safePref = VALID_LANG_PREFS.has(pref) ? pref : 'auto';
  saveSettings({ language: safePref });
  syncLanguageToPopover(safePref);
  updateTrayAppearance();
}

function refreshTrayContextMenu() {
  if (!tray || tray.isDestroyed()) return;
  const lvLabel = telemetry.level !== null ? ` (LV.${telemetry.level})` : '';
  const sysLang = detectSystemLang();
  const sysName = LANG_NATIVE_NAMES[sysLang] || 'English';

  const menu = Menu.buildFromTemplate([
    {
      label: tr(
        `Toggle VICE LIFE HUD${lvLabel}`,
        `打开 / 收起 VICE LIFE HUD${lvLabel}`,
        `VICE LIFE HUD を開閉${lvLabel}`
      ),
      click: () => togglePopover(),
    },
    {
      label: tr(
        'Open Full Dashboard (Browser) ↗',
        '打开完整看板 (浏览器) ↗',
        'フルダッシュボードを開く ↗'
      ),
      click: () => {
        const full = buildFullHudURL(settings.baseURL);
        if (full) safeOpenExternal(full);
      },
    },
    {
      label: tr('Refresh Now', '立即刷新数据', '今すぐ更新'),
      click: () => loadConfiguredURL(),
    },
    { type: 'separator' },
    {
      label: tr('Tray Icon Style', '托盘图标配色', 'トレイアイコン配色'),
      submenu: [
        {
          label: tr('Vice Neon (Adaptive)', 'Vice 霓虹彩标 (推荐)', 'Vice ネオン（推奨）'),
          type: 'radio',
          checked: settings.iconStyle === 'neon',
          click: () => {
            saveSettings({ iconStyle: 'neon' });
            updateTrayAppearance();
          },
        },
        {
          label: tr('Monochrome Template', '极简黑白模板', 'モノクローム'),
          type: 'radio',
          checked: settings.iconStyle === 'mono',
          click: () => {
            saveSettings({ iconStyle: 'mono' });
            updateTrayAppearance();
          },
        },
      ],
    },
    {
      label: tr('Language', '界面语言', '表示言語'),
      submenu: [
        {
          label: tr(`System (${sysName})`, `跟随系统 (${sysName})`, `システム設定 (${sysName})`),
          type: 'radio',
          checked: settings.language === 'auto',
          click: () => applyLanguagePreference('auto'),
        },
        {
          label: '中文',
          type: 'radio',
          checked: settings.language === 'zh',
          click: () => applyLanguagePreference('zh'),
        },
        {
          label: 'English',
          type: 'radio',
          checked: settings.language === 'en',
          click: () => applyLanguagePreference('en'),
        },
        {
          label: '日本語',
          type: 'radio',
          checked: settings.language === 'ja',
          click: () => applyLanguagePreference('ja'),
        },
      ],
    },
    {
      label: tr('Data Source & Startup Settings…', '数据源与启动设置…', 'データソース・起動設定…'),
      click: () => openSettingsWindow(),
    },
    {
      label: tr('Launch at Login', '开机自动启动', 'ログイン時に自動起動'),
      type: 'checkbox',
      checked: getLaunchAtLogin(),
      click: (item) => setLaunchAtLogin(item.checked),
    },
    { type: 'separator' },
    {
      label: tr('Quit VICE LIFE HUD', '退出 VICE LIFE HUD', 'VICE LIFE HUD を終了'),
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  if (process.platform === 'linux') {
    tray.setContextMenu(menu);
  } else {
    tray._viceMenu = menu;
  }
}

function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  const baseSize = process.platform === 'win32' ? 16 : 22;
  const initialImg = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath).resize({ width: baseSize, height: baseSize })
    : nativeImage.createEmpty();

  tray = new Tray(initialImg);
  tray.setToolTip(buildTooltip());
  refreshTrayContextMenu();

  tray.on('click', () => {
    if (Date.now() - lastBlurHideAt < 250) {
      return;
    }
    togglePopover();
  });

  tray.on('right-click', () => {
    if (popoverWindow && !popoverWindow.isDestroyed() && popoverWindow.isVisible()) {
      popoverWindow.hide();
    }
    if (tray._viceMenu) {
      tray.popUpContextMenu(tray._viceMenu);
    }
  });
}

// MARK: - Bootstrap & IPC Handlers

async function bootstrapAndLoad() {
  if (!isLocalBaseURL(settings.baseURL)) {
    loadConfiguredURL();
    fetchInitialTelemetry();
    return;
  }
  const base = settings.baseURL.replace(/\/+$/, '');
  const probe = await httpGetJson(`${base}/api/state`, 1800);
  if (probe.ok) {
    loadConfiguredURL();
    fetchInitialTelemetry();
  } else {
    startLocalServerAndReload();
  }
}

function setupIpc() {
  ipcMain.on('vice-hud-message', (_event, body) => {
    if (!body || typeof body !== 'object') return;
    const type = String(body.type || '');
    switch (type) {
      case 'status': {
        telemetry.level = typeof body.level === 'number' ? body.level : telemetry.level;
        telemetry.totalXp = typeof body.totalXp === 'number' ? body.totalXp : telemetry.totalXp;
        if (typeof body.progressPct === 'number') telemetry.progressPct = body.progressPct;
        telemetry.vitalsDone = Number(body.vitalsDone || 0);
        telemetry.vitalsTotal = Number(body.vitalsTotal || 4);
        telemetry.waterVal = Number(body.waterVal || 0);
        telemetry.standVal = Number(body.standVal || 0);
        telemetry.standTarget = Number(body.standTarget || 10);
        telemetry.teaHit = Boolean(body.teaHit);
        telemetry.wantedStars = Number(body.wantedStars || 0);
        telemetry.isPlaying = Boolean(body.isPlaying);
        telemetry.stationName = String(body.stationName || '');
        updateTrayAppearance();
        break;
      }
      case 'setLanguage': {
        const nextLang = typeof body.lang === 'string' ? body.lang : 'auto';
        if (VALID_LANG_PREFS.has(nextLang)) {
          saveSettings({ language: nextLang });
          updateTrayAppearance();
        }
        break;
      }
      case 'resize': {
        const h = Number(body.height);
        if (Number.isFinite(h)) {
          const clamped = Math.min(740, Math.max(420, Math.round(h)));
          if (Math.abs(clamped - currentPopoverHeight) > 4) {
            currentPopoverHeight = clamped;
            if (popoverWindow && !popoverWindow.isDestroyed()) {
              const pos = computePopoverPosition(POPOVER_WIDTH, currentPopoverHeight);
              popoverWindow.setBounds({
                x: pos.x,
                y: pos.y,
                width: POPOVER_WIDTH,
                height: currentPopoverHeight,
              });
            }
          }
        }
        break;
      }
      case 'openFullHud': {
        if (popoverWindow && !popoverWindow.isDestroyed()) popoverWindow.hide();
        const raw = typeof body.url === 'string' && body.url ? body.url : buildFullHudURL(settings.baseURL);
        if (raw) safeOpenExternal(raw);
        break;
      }
      case 'openSettings':
        openSettingsWindow();
        break;
      case 'startLocal':
        startLocalServerAndReload();
        break;
      case 'reload':
        loadConfiguredURL();
        break;
      case 'quit':
        isQuitting = true;
        app.quit();
        break;
      default:
        break;
    }
  });

  ipcMain.handle('vice-settings-get', () => ({
    baseURL: settings.baseURL,
    iconStyle: settings.iconStyle,
    language: settings.language,
    systemLang: detectSystemLang(),
    resolvedLang: getResolvedLang(),
    launchAtLogin: getLaunchAtLogin(),
    platform: process.platform,
    demoURL: DEMO_URL,
  }));

  ipcMain.handle('vice-settings-save', (_event, next) => {
    const prevUrl = settings.baseURL;
    if (next && typeof next === 'object') {
      saveSettings({
        baseURL: next.baseURL,
        iconStyle: next.iconStyle,
        language: next.language,
      });
      if (typeof next.launchAtLogin === 'boolean') {
        setLaunchAtLogin(next.launchAtLogin);
      }
    }
    if (settingsWindow && !settingsWindow.isDestroyed()) {
      settingsWindow.close();
    }
    updateTrayAppearance();
    if (settings.baseURL !== prevUrl) {
      bootstrapAndLoad();
    } else {
      syncLanguageToPopover(settings.language);
    }
    return { ok: true };
  });

  ipcMain.on('vice-settings-close', () => {
    if (settingsWindow && !settingsWindow.isDestroyed()) {
      settingsWindow.close();
    }
  });
}

// MARK: - App Lifecycle

app.on('second-instance', () => {
  showPopover();
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('window-all-closed', (e) => {
  // Keep tray alive even when settings modal closes
  if (!isQuitting) {
    e.preventDefault();
  }
});

app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) {
    app.dock.hide();
  }

  settings = loadSettings();
  setupIpc();
  createIconRendererWindow();
  createPopoverWindow();
  createTray();

  nativeTheme.on('updated', () => {
    updateTrayAppearance();
  });

  powerMonitor.on('resume', () => {
    if (popoverWindow && !popoverWindow.isDestroyed()) {
      popoverWindow.webContents
        .executeJavaScript('window.__viceMenubarRefresh && window.__viceMenubarRefresh();')
        .catch(() => loadConfiguredURL());
    }
  });

  bootstrapAndLoad();
});
