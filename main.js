'use strict';
const { app, BrowserWindow, WebContentsView, session, ipcMain, shell, safeStorage, nativeTheme, clipboard, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { autoUpdater } = require('electron-updater');

// Einstellungen und Login bleiben im alten Ordner, damit beim Umbenennen nichts verloren geht
app.setPath('userData', path.join(app.getPath('appData'), 'Twitch Chat'));

const REDIRECT = 'http://localhost';

// Eingebaute Client-ID (config.json). Eine Client-ID ist öffentlich, kein Geheimnis.
let BUILTIN_CLIENT_ID = '';
try {
  const cj = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
  if (/^[a-z0-9]{20,40}$/i.test(cj.clientId || '')) BUILTIN_CLIENT_ID = cj.clientId;
} catch { /* keine eingebaute ID */ }
const SCOPES = [
  'chat:read', 'chat:edit',
  'user:write:chat', 'moderator:manage:suspicious_users', 'channel:read:hype_train', 'channel:read:charity', 'channel:read:goals',
  'moderator:manage:banned_users',
  'moderator:manage:chat_messages',
  'moderator:manage:chat_settings',
  'moderator:manage:warnings',
  'moderator:manage:announcements',
  'moderator:manage:shoutouts',
  'moderator:manage:shield_mode',
  'channel:manage:moderators',
  'channel:manage:vips',
  'moderator:read:moderators',
  'moderator:read:vips',
  'channel:manage:raids',
  'channel:manage:broadcast',
  'channel:edit:commercial',
  'user:manage:chat_color',
  'user:manage:whispers',
  'user:manage:blocked_users',
  'moderator:read:followers',
  'channel:manage:polls',
  'channel:manage:predictions',
  'moderator:manage:automod',
  'moderator:read:shoutouts',
  'channel:read:redemptions',
  'moderator:read:blocked_terms',
  'moderator:read:unban_requests',
  'moderator:manage:unban_requests',
  'moderator:read:suspicious_users',
  'channel:read:polls',
  'channel:read:predictions',
  'channel:manage:redemptions'
].join(' ');

let win;
const cfgFile = () => path.join(app.getPath('userData'), 'config.json');
const load = () => { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch { return {}; } };
const save = (c) => fs.writeFileSync(cfgFile(), JSON.stringify(c));

function cleanDocks(d) {
  if (!d || typeof d !== 'object') return undefined;
  const num = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : undefined);
  const out = {};
  for (const name of ['channels', 'account']) {
    const s = d[name];
    if (!s || typeof s !== 'object') continue;
    const o = {};
    if (['left', 'right', 'top', 'bottom'].includes(s.edge) || (name === 'account' && s.edge === 'composer')) o.edge = s.edge;
    const w = num(s.w, 90, 420), h = num(s.h, 30, 160);
    if (w !== undefined) o.w = w;
    if (h !== undefined) o.h = h;
    out[name] = o;
  }
  const m = d.mod;
  if (m && typeof m === 'object') {
    const o = {};
    if (['head', 'foot', 'left', 'right', 'top', 'bottom'].includes(m.edge)) o.edge = m.edge;
    if (Number.isFinite(m.scale)) o.scale = Math.min(1.8, Math.max(0.7, Math.round(m.scale * 100) / 100));
    out.mod = o;
  }
  return out;
}

function cleanPrefs(p) {
  const o = {};
  if (!p || typeof p !== 'object') return o;
  if (['system', 'light', 'dark'].includes(p.theme)) o.theme = p.theme;
  if (Number.isFinite(p.fontSize)) o.fontSize = Math.min(22, Math.max(11, Math.round(p.fontSize)));
  if (Array.isArray(p.aliases)) {
    o.aliases = [...new Set(p.aliases.filter((a) => typeof a === 'string')
      .map((a) => a.trim().replace(/^@/, '').toLowerCase().slice(0, 25)).filter(Boolean))].slice(0, 30);
  }
  if (Number.isFinite(p.dockW)) o.dockW = Math.min(420, Math.max(110, Math.round(p.dockW)));
  if (Number.isFinite(p.dockH)) o.dockH = Math.min(160, Math.max(34, Math.round(p.dockH)));
  if (Number.isFinite(p.layoutV)) o.layoutV = Math.min(99, Math.max(1, Math.round(p.layoutV)));
  const dk = cleanDocks(p.docks);
  if (dk) o.docks = dk;
  const uniq = (arr, max, len) => [...new Set(arr.filter((x) => typeof x === 'string').map((x) => x.trim().toLowerCase().slice(0, len)).filter(Boolean))].slice(0, max);
  if (Array.isArray(p.keywords)) o.keywords = uniq(p.keywords, 50, 40);
  if (p.pauseKey === null) o.pauseKey = null;
  else if (p.pauseKey && typeof p.pauseKey === 'object' && /^[A-Za-z0-9]{1,24}$/.test(String(p.pauseKey.code || ''))) {
    o.pauseKey = { code: p.pauseKey.code, label: String(p.pauseKey.label || p.pauseKey.code).slice(0, 24) };
  }
  if (Array.isArray(p.usercardButtons)) {
    o.usercardButtons = p.usercardButtons
      .filter((b) => b && typeof b === 'object' && ['timeout', 'ban', 'unban'].includes(b.type)).slice(0, 20)
      .map((b) => ({
        type: b.type,
        secs: b.type === 'timeout' ? Math.min(1209600, Math.max(1, Math.round(Number(b.secs) || 600))) : undefined,
        reason: typeof b.reason === 'string' ? b.reason.slice(0, 100) : '',
        label: typeof b.label === 'string' ? b.label.slice(0, 24) : ''
      }));
  }
  if (typeof p.mentionSound === 'boolean') o.mentionSound = p.mentionSound;
  if (Number.isFinite(p.soundVolume)) o.soundVolume = Math.min(100, Math.max(0, Math.round(p.soundVolume)));
  if (typeof p.modbar === 'boolean') o.modbar = p.modbar;
  for (const k of ['ucLeft', 'ucRight']) if (['twitch', 'quick', 'none'].includes(p[k])) o[k] = p[k];
  if (Number.isFinite(p.ucV)) o.ucV = Math.min(99, Math.max(0, Math.round(p.ucV)));
  if (Array.isArray(p.chatMsgs)) {
    o.chatMsgs = p.chatMsgs.filter((q) => q && typeof q === 'object' && typeof q.text === 'string' && q.text.trim()).slice(0, 30)
      .map((q) => ({ label: String(q.label || '').trim().slice(0, 30), text: q.text.trim().slice(0, 450) }));
  }
  if (Array.isArray(p.quickMsgs)) {
    o.quickMsgs = p.quickMsgs.filter((q) => q && typeof q === 'object' && typeof q.text === 'string' && q.text.trim()).slice(0, 30)
      .map((q) => ({ label: String(q.label || '').trim().slice(0, 30), text: q.text.trim().slice(0, 450) }));
  }
  for (const k of ['hoverBar', 'hoverReply', 'hoverMod', 'hoverDel', 'hoverTo', 'hoverBan', 'frontBar', 'frontDel', 'frontBan', 'frontT60', 'frontT120', 'frontT300', 'frontT600', 'frontT3600', 'frontT28800', 'frontT86400', 'frontT604800', 'frontT1209600', 'emBttv', 'emFfz']) if (typeof p[k] === 'boolean') o[k] = p[k];
  if (typeof p.accent2 === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.accent2)) o.accent2 = p.accent2.toLowerCase();
  if (typeof p.timestamps === 'boolean') o.timestamps = p.timestamps;
  if (typeof p.paints === 'boolean') o.paints = p.paints;
  if (typeof p.dividers === 'boolean') o.dividers = p.dividers;
  if (['left', 'right', 'top', 'bottom'].includes(p.dockChannels)) o.dockChannels = p.dockChannels;
  if (['head', 'foot'].includes(p.dockMod)) o.dockMod = p.dockMod;
  if (['chat', 'player'].includes(p.viewMode)) o.viewMode = p.viewMode;
  if (['basic', 'glass'].includes(p.look)) o.look = p.look;
  if (p.pdOn && typeof p.pdOn === 'object') {
    o.pdOn = {};
    for (const k of ['automod', 'activity', 'actions', 'side']) if (typeof p.pdOn[k] === 'boolean') o.pdOn[k] = p.pdOn[k];
  }
  if (p.pdW && typeof p.pdW === 'object') {
    o.pdW = {};
    for (const k of ['automod', 'activity', 'actions']) if (Number.isFinite(p.pdW[k])) o.pdW[k] = Math.min(8, Math.max(0.2, p.pdW[k]));
  }
  if (Number.isFinite(p.pdH)) o.pdH = Math.min(520, Math.max(110, Math.round(p.pdH)));
  if (Number.isFinite(p.playerChatW)) o.playerChatW = Math.min(900, Math.max(260, Math.round(p.playerChatW)));
  return o;
}

function openExternal(url) {
  if (/^https?:\/\//i.test(url)) shell.openExternal(url);
}


// ---- Video-Player (Full-Player-Modus) -------------------------------------
// Der Twitch-Player wird als eigene Ansicht ueber das Fenster gelegt. Eine
// eingebettete iframe geht nicht, weil Twitch eine echte Domain als "parent"
// verlangt; als eigene Seite geladen funktioniert der Player direkt.
let playerView = null, playerChannel = null;
function ensurePlayer() {
  if (playerView || !win) return playerView;
  playerView = new WebContentsView({
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' }
  });
  const wc = playerView.webContents;
  // ohne "Electron" im User-Agent, sonst behandelt Twitch den Player wie einen Bot
  wc.setUserAgent(wc.getUserAgent().replace(/\s(Electron|lauchat)\/\S+/gi, ''));
  wc.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => {
    let ok = false;
    try { const h = new URL(url).hostname; ok = h === 'twitch.tv' || h.endsWith('.twitch.tv'); } catch { /* ignore */ }
    if (!ok) { e.preventDefault(); openExternal(url); }
  });
  win.contentView.addChildView(playerView);
  return playerView;
}
function hidePlayer() {
  if (!playerView) return;
  playerView.setVisible(false);
  playerView.webContents.loadURL('about:blank');
  playerChannel = null;
}
ipcMain.handle('auth:clear', async () => {
  // Abmelden: Twitch-Cookies loeschen, damit auch der Player abgemeldet ist
  const ses = session.defaultSession;
  const cookies = await ses.cookies.get({});
  await Promise.all(cookies.filter((c) => /(^|\.)twitch\.tv$/.test((c.domain || '').replace(/^\./, '')))
    .map((c) => ses.cookies.remove('https://' + (c.domain || '').replace(/^\./, '') + (c.path || '/'), c.name).catch(() => {})));
  if (playerView && playerChannel) playerView.webContents.reload();
  for (const w of sideWins.values()) if (!w.isDestroyed()) w.close();
  return true;
});
ipcMain.on('player:set', (_e, o) => {
  if (!win || !o || typeof o !== 'object') return;
  const ch = typeof o.channel === 'string' && /^[a-z0-9_]{1,25}$/i.test(o.channel) ? o.channel.toLowerCase() : null;
  const b = o.bounds;
  if (o.hold && !o.show) { if (playerView) playerView.setVisible(false); return; }
  if (!o.show || !ch || !b || ![b.x, b.y, b.width, b.height].every(Number.isFinite) || b.width < 40 || b.height < 40) return hidePlayer();
  const v = ensurePlayer();
  v.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) });
  v.setVisible(true);
  if (playerChannel !== ch) {
    playerChannel = ch;
    v.webContents.loadURL('https://player.twitch.tv/?' + new URLSearchParams({ channel: ch, parent: 'twitch.tv', muted: 'false', autoplay: 'true' }));
  }
});

// ---- Twitch-Popups der Seitenleiste (Unban-Anfragen, Umfragen, ...) --------
// Die offiziellen Popout-Seiten von Twitch laufen in eigenen Fenstern im Programm.
// Sie teilen sich die Twitch-Anmeldung mit dem Player.
const SIDE_POP = {
  unban: { title: 'Unban-Anfragen', url: (c) => `https://www.twitch.tv/popout/moderator/${c}/unban-requests?id=11` },
  poll: { title: 'Umfragen', url: (c) => `https://www.twitch.tv/popout/${c}/poll` },
  pred: { title: 'Vorhersagen', url: (c) => `https://www.twitch.tv/popout/${c}/predictions` },
  rew: { title: 'Kanalbelohnungen', url: (c) => `https://www.twitch.tv/popout/${c}/reward-queue` },
  user: { title: 'Usercard', size: [400, 640], url: (c, u) => `https://www.twitch.tv/popout/${c}/viewercard/${u}` }
};
const sideWins = new Map();
ipcMain.on('side:open', (_e, o) => {
  if (!win || !o || typeof o !== 'object') return;
  const def = SIDE_POP[o.kind];
  const ch = typeof o.channel === 'string' && /^[a-z0-9_]{1,25}$/i.test(o.channel) ? o.channel.toLowerCase() : null;
  if (!def || !ch) return;
  const usr = typeof o.user === 'string' && /^[a-z0-9_]{1,25}$/i.test(o.user) ? o.user.toLowerCase() : null;
  if (o.kind === 'user' && !usr) return;
  const url = def.url(ch, usr), title = `${def.title} – ${o.kind === 'user' ? usr : ch}`;
  let w = sideWins.get(o.kind);
  if (w && !w.isDestroyed()) {
    w.setTitle(title);
    if (w.__url !== url) { w.__url = url; w.webContents.loadURL(url); }
    if (w.isMinimized()) w.restore();
    w.show(); w.focus();
    return;
  }
  w = new BrowserWindow({
    width: (def.size || [460, 720])[0], height: (def.size || [460, 720])[1], minWidth: 320, minHeight: 300, parent: win, autoHideMenuBar: true,
    title, backgroundColor: '#18181b', icon: path.join(__dirname, 'icon.ico'),
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false }
  });
  w.setMenuBarVisibility(false);
  w.__url = url;
  const wc = w.webContents;
  wc.setUserAgent(wc.getUserAgent().replace(/\s(Electron|lauchat)\/\S+/gi, ''));
  wc.setWindowOpenHandler(({ url: u }) => { openExternal(u); return { action: 'deny' }; });
  wc.on('will-navigate', (e2, u) => {
    let ok = false;
    try { const h = new URL(u).hostname; ok = h === 'twitch.tv' || h.endsWith('.twitch.tv'); } catch { /* ignore */ }
    if (!ok) { e2.preventDefault(); openExternal(u); }
  });
  wc.on('page-title-updated', (e2) => e2.preventDefault());
  // Twitch im Dark Mode: Theme-Einstellung der Seite setzen und einmal neu laden
  wc.on('dom-ready', () => {
    wc.executeJavaScript("(function(){try{if(localStorage.getItem('twilight.theme')!=='1'){localStorage.setItem('twilight.theme','1');return true;}}catch(e){}return false;})()")
      .then((changed) => { if (changed && !wc.isDestroyed()) wc.reload(); }).catch(() => {});
  });
  w.on('closed', () => { if (sideWins.get(o.kind) === w) sideWins.delete(o.kind); });
  sideWins.set(o.kind, w);
  wc.loadURL(url);
});

function createWindow() {
  win = new BrowserWindow({
    width: 1100, height: 720, minWidth: 760, minHeight: 480,
    frame: false, show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#1e1e20' : '#ffffff',
    title: 'LauChat',
    icon: path.join(__dirname, 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  });
  win.setMenuBarVisibility(false);
  win.loadFile('index.html');
  win.once('ready-to-show', () => win.show());
  win.on('maximize', () => win.webContents.send('win:max-state', true));
  win.on('unmaximize', () => win.webContents.send('win:max-state', false));
  win.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

ipcMain.handle('cfg:get', () => {
  const c = load();
  let token = null;
  if (c.token && safeStorage.isEncryptionAvailable()) {
    try { token = safeStorage.decryptString(Buffer.from(c.token, 'base64')); } catch { /* ignore */ }
  }
  return { clientId: c.clientId || '', defaultClientId: BUILTIN_CLIENT_ID, channels: c.channels || [], token, prefs: c.prefs || {} };
});

ipcMain.handle('cfg:set', (_e, patch) => {
  const c = load();
  patch = patch || {};
  const pid = (typeof patch.profileId === 'string' && /^\d{1,20}$/.test(patch.profileId)) ? patch.profileId : null;
  c.profiles = c.profiles || {};
  const target = pid ? (c.profiles[pid] = c.profiles[pid] || {}) : c;
  for (const [k, v] of Object.entries(patch)) {
    if (k === 'token') {
      c.token = (v && safeStorage.isEncryptionAvailable()) ? safeStorage.encryptString(String(v)).toString('base64') : undefined;
    } else if (k === 'clientId' && typeof v === 'string') {
      c.clientId = v.trim();
    } else if (k === 'prefs') {
      target.prefs = { ...(target.prefs || {}), ...cleanPrefs(v) };
    } else if (k === 'channels' && Array.isArray(v)) {
      target.channels = v.filter((x) => typeof x === 'string').slice(0, 50);
    }
  }
  save(c);
});
ipcMain.handle('cfg:profile', (_e, id) => {
  const c = load();
  return (typeof id === 'string' && c.profiles && c.profiles[id]) || null;
});

ipcMain.handle('auth:login', (_e, clientId) => new Promise((resolve) => {
  clientId = (typeof clientId === 'string' && clientId.trim()) || BUILTIN_CLIENT_ID;
  if (!/^[a-z0-9]{20,40}$/i.test(clientId || '')) return resolve({ error: 'Die Client-ID sieht ungültig aus.' });
  const state = crypto.randomBytes(12).toString('hex');
  const url = 'https://id.twitch.tv/oauth2/authorize?' + new URLSearchParams({
    client_id: clientId, redirect_uri: REDIRECT, response_type: 'token',
    scope: SCOPES, state, force_verify: 'true'
  });
  const w = new BrowserWindow({
    width: 520, height: 760, parent: win, modal: true, autoHideMenuBar: true,
    title: 'Bei Twitch anmelden',
    webPreferences: { sandbox: true, contextIsolation: true }
  });
  let done = false;
  const finish = (r) => { if (done) return; done = true; resolve(r); if (!w.isDestroyed()) w.close(); };
  const check = (e, navUrl) => {
    if (!navUrl.startsWith(REDIRECT)) return;
    e.preventDefault();
    const p = new URLSearchParams(new URL(navUrl).hash.slice(1));
    if (p.get('state') !== state) return finish({ error: 'Anmeldung konnte nicht bestätigt werden.' });
    if (p.get('access_token')) { finish({ token: p.get('access_token') }); if (playerView && playerChannel) playerView.webContents.reload(); }
    else finish({ error: p.get('error_description') || 'Anmeldung abgebrochen.' });
  };
  w.webContents.on('will-redirect', check);
  w.webContents.on('will-navigate', check);
  w.on('closed', () => finish({ error: 'Anmeldung abgebrochen.' }));
  w.loadURL(url);
}));

ipcMain.handle('player:snap', async () => {
  try {
    if (!playerView || !playerChannel) return null;
    const img = await playerView.webContents.capturePage();
    if (!img || img.isEmpty()) return null;
    return 'data:image/jpeg;base64,' + img.toJPEG(75).toString('base64');
  } catch { return null; }
});
ipcMain.handle('prefs:export', async (_e, prefs) => {
  if (!win || !prefs || typeof prefs !== 'object') return { error: 'Nichts zu exportieren.' };
  const r = await dialog.showSaveDialog(win, { title: 'Einstellungen exportieren', defaultPath: 'LauChat-Einstellungen.json', filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePath) return { canceled: true };
  try { fs.writeFileSync(r.filePath, JSON.stringify({ app: 'LauChat', version: app.getVersion(), prefs }, null, 2), 'utf8'); return { ok: true, path: r.filePath }; }
  catch (e) { return { error: 'Speichern fehlgeschlagen: ' + e.message }; }
});
ipcMain.handle('prefs:import', async () => {
  if (!win) return { error: 'Kein Fenster.' };
  const r = await dialog.showOpenDialog(win, { title: 'Einstellungen importieren', properties: ['openFile'], filters: [{ name: 'JSON', extensions: ['json'] }] });
  if (r.canceled || !r.filePaths[0]) return { canceled: true };
  try {
    const st = fs.statSync(r.filePaths[0]);
    if (st.size > 1024 * 1024) return { error: 'Die Datei ist zu groß.' };
    const j = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
    if (!j || j.app !== 'LauChat' || !j.prefs || typeof j.prefs !== 'object') return { error: 'Das ist keine LauChat-Einstellungsdatei.' };
    return { prefs: cleanPrefs(j.prefs) };
  } catch (e) { return { error: 'Datei konnte nicht gelesen werden: ' + e.message }; }
});
ipcMain.handle('clipboard:write', (_e, t) => { clipboard.writeText(String(t).slice(0, 20000)); });
ipcMain.handle('open:external', (_e, url) => openExternal(String(url)));
ipcMain.handle('win:is-max', (e) => { const w = BrowserWindow.fromWebContents(e.sender); return w ? w.isMaximized() : false; });
ipcMain.on('win:min', (e) => BrowserWindow.fromWebContents(e.sender)?.minimize());
ipcMain.on('win:max', (e) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w) w.isMaximized() ? w.unmaximize() : w.maximize();
});
ipcMain.on('win:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close());


/* ---------- Auto-Update (GitHub Releases) ---------- */
let upd = { state: 'idle', version: app.getVersion() };
const sendUpd = (patch) => {
  upd = { ...upd, ...patch };
  if (win && !win.isDestroyed()) win.webContents.send('update:state', upd);
};
const checkUpdate = () => autoUpdater.checkForUpdates().catch(() => {});
function setupUpdater() {
  if (!app.isPackaged) { upd.state = 'unsupported'; return; }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => sendUpd({ state: 'checking', error: '' }));
  autoUpdater.on('update-available', (i) => sendUpd({ state: 'downloading', next: i.version, percent: 0 }));
  autoUpdater.on('update-not-available', () => sendUpd({ state: 'current' }));
  autoUpdater.on('download-progress', (pr) => sendUpd({ state: 'downloading', percent: Math.round(pr.percent) }));
  autoUpdater.on('update-downloaded', (i) => sendUpd({ state: 'ready', next: i.version }));
  autoUpdater.on('error', (e) => {
    const msg = String((e && e.message) || e);
    if (/app-update\.yml/i.test(msg)) sendUpd({ state: 'unsupported' });
    else sendUpd({ state: 'error', error: msg.split('\n')[0].slice(0, 200) });
  });
  setTimeout(checkUpdate, 4000);
  setInterval(checkUpdate, 4 * 60 * 60 * 1000);
}
ipcMain.handle('update:get', () => upd);
ipcMain.handle('update:check', () => { if (app.isPackaged) checkUpdate(); });
ipcMain.handle('update:install', () => { if (upd.state === 'ready') autoUpdater.quitAndInstall(false, true); });

app.whenReady().then(() => { createWindow(); setupUpdater(); });
app.on('window-all-closed', () => app.quit());
