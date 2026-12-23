'use strict';
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const PAL = ['#FF4D4D', '#FF8A3D', '#E6B800', '#4CD964', '#32ADE6', '#5E5CE6', '#BF5AF2', '#FF5C93', '#2EC4B6', '#A3D977'];
const DEF_PREFS = { theme: 'system', fontSize: 14, paints: true, dividers: false, timestamps: true, mentionSound: false, soundVolume: 60, viewMode: 'chat', playerChatW: 380, modbar: true, hoverBar: true, hoverReply: true, hoverDel: true, hoverTo: true, hoverBan: true, frontBar: false, frontDel: true, frontT60: true, frontT120: true, frontT300: true, frontT600: true, frontT3600: true, frontT28800: true, frontT86400: true, frontT604800: true, frontT1209600: true, frontBan: true, emBttv: true, emFfz: true, accent2: '#edc54f', look: 'basic' };
const defButtons = () => [60, 600, 3600, 86400].map((secs) => ({ type: 'timeout', secs, reason: '', label: '' }))
  .concat([{ type: 'ban', reason: '', label: '' }, { type: 'unban', reason: '', label: '' }]);
const defDocks = () => ({
  channels: { edge: 'top', w: 230, h: 46 },
  account: { edge: 'composer', w: 230, h: 38 },
  mod: { edge: 'head', scale: 1 }
});
const DOCK_LIM = { channels: { w: [110, 420], h: [34, 160] }, account: { w: [90, 320], h: [30, 80] } };
const clampN = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const EDGES = ['left', 'right', 'top', 'bottom'];
function normPrefs(p) {
  p = p || {};
  const out = { ...DEF_PREFS, aliases: [], ...p };
  ['dockChannels', 'dockMod', 'dockW', 'dockH'].forEach((k) => delete out[k]);
  const d = defDocks(), src = p.docks || {};
  if (!p.docks) {
    if (EDGES.includes(p.dockChannels)) d.channels.edge = p.dockChannels;
    if (Number.isFinite(p.dockW)) d.channels.w = clampN(p.dockW, 110, 420);
    if (Number.isFinite(p.dockH)) d.channels.h = clampN(p.dockH, 34, 160);
    if (['head', 'foot'].includes(p.dockMod)) d.mod.edge = p.dockMod;
  }
  for (const name of ['channels', 'account']) {
    const x = src[name] || {};
    if (name !== 'account' && EDGES.includes(x.edge)) d[name].edge = x.edge;
    for (const k of ['w', 'h']) if (Number.isFinite(x[k])) d[name][k] = clampN(x[k], ...DOCK_LIM[name][k]);
  }
  const m = src.mod || {};
  if ([...EDGES, 'head', 'foot'].includes(m.edge)) d.mod.edge = m.edge;
  if (Number.isFinite(m.scale)) d.mod.scale = clampN(m.scale, 0.7, 1.8);
  out.keywords = Array.isArray(p.keywords) ? p.keywords.slice() : [];
  out.usercardButtons = Array.isArray(p.usercardButtons) ? p.usercardButtons.map((b) => ({ ...b })) : defButtons();
  out.pauseKey = p.pauseKey && p.pauseKey.code ? p.pauseKey : null;
  if ((Number(p.layoutV) || 1) < 2 && d.account.edge === 'bottom') d.account.edge = 'composer';
  const lv = Number(p.layoutV) || 1;
  if (lv < 3) { d.channels.edge = 'top'; d.channels.h = 46; }
  out.layoutV = 4;
  out.modbar = p.modbar !== false;
  out.hoverBar = p.hoverBar !== false;
  out.emBttv = p.emBttv !== false;
  out.emFfz = p.emFfz !== false;
  out.accent2 = /^#[0-9a-f]{6}$/i.test(p.accent2 || '') ? p.accent2.toLowerCase() : '#edc54f';
  out.hoverReply = p.hoverReply !== false;
  out.ucLeft = ['twitch', 'lau', 'menu', 'none'].includes(p.ucLeft) ? p.ucLeft : 'twitch';
  out.ucRight = ['twitch', 'lau', 'menu', 'none'].includes(p.ucRight) ? p.ucRight : 'lau';
  out.frontBar = p.frontBar === true;
  for (const k of ['frontDel', 'frontBan', 'frontT60', 'frontT120', 'frontT300', 'frontT600', 'frontT3600', 'frontT28800', 'frontT86400', 'frontT604800', 'frontT1209600']) out[k] = p[k] !== false;
  for (const k of ['hoverDel', 'hoverTo', 'hoverBan']) out[k] = p[k] !== undefined ? p[k] !== false : p.hoverMod !== false;
  out.viewMode = p.viewMode === 'player' ? 'player' : 'chat';
  out.look = p.look === 'glass' ? 'glass' : 'basic';
  out.playerChatW = Number.isFinite(p.playerChatW) ? clampN(p.playerChatW, 260, 900) : 380;
  out.pdOn = { automod: true, activity: true, actions: true, side: true, ...(p.pdOn || {}) };
  out.pdW = { automod: 1, activity: 1, actions: 1, ...(p.pdW || {}) };
  out.pdH = Number.isFinite(p.pdH) && !(lv < 4 && (p.pdH === 170 || p.pdH === 260)) ? clampN(p.pdH, 110, 520) : 178;
  out.docks = d;
  return out;
}
const S = {
  cfg: {}, token: null, user: null, clientId: '',
  channels: new Map(), active: null,
  ws: null, joined: false, retry: 0,
  globalEmotes: new Map(), extraGlobal: new Map(), personal: new Map(), badges: new Map(), badgesP: null, roomBadges: new Map(), srcPending: new Set(),
  sent: [], sentIdx: 0,
  prefs: normPrefs({}),
  mentionRe: null, selfRe: null, keywordRe: null, pauseHeld: false
};
const cur = () => S.channels.get(S.active);
const darkMq = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => S.prefs.theme === 'dark' || (S.prefs.theme === 'system' && darkMq.matches);

/* ---------- IRC parsing ---------- */
const unesc = (v) => v.replace(/\\(.)/g, (_, c) => ({ s: ' ', ':': ';', r: '\r', n: '\n', '\\': '\\' }[c] ?? c));
function parse(line) {
  let rest = line, tags = {}, prefix = '', trailing = null;
  if (rest[0] === '@') {
    const i = rest.indexOf(' ');
    for (const p of rest.slice(1, i).split(';')) {
      const j = p.indexOf('=');
      tags[j < 0 ? p : p.slice(0, j)] = j < 0 ? '' : unesc(p.slice(j + 1));
    }
    rest = rest.slice(i + 1);
  }
  if (rest[0] === ':') {
    const i = rest.indexOf(' ');
    prefix = rest.slice(1, i);
    rest = rest.slice(i + 1);
  }
  const t = rest.indexOf(' :');
  if (t !== -1) { trailing = rest.slice(t + 2); rest = rest.slice(0, t); }
  const parts = rest.split(' ');
  // Der Verlaufsdienst lässt den Doppelpunkt vor Ein-Wort-Nachrichten weg ("PRIVMSG #kanal PUNCHOUT")
  if (trailing === null && parts.length > 2 && ['PRIVMSG', 'NOTICE', 'USERNOTICE', 'CLEARMSG', 'CLEARCHAT'].includes(parts[0])) {
    trailing = parts.slice(2).join(' ');
    parts.length = 2;
  }
  return { tags, prefix, cmd: parts[0], params: parts.slice(1), trailing, raw: line };
}

/* ---------- Helpers ---------- */
function fixColor(hex, name) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) hex = PAL[[...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PAL.length];
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const mix = (t, k) => [r, g, b] = [r, g, b].map((v) => Math.round(v + (t - v) * k));
  if (isDark() && L < 0.4) mix(255, 0.45);
  else if (!isDark() && L > 0.6) mix(0, 0.45);
  return `rgb(${r},${g},${b})`;
}
const fmtTime = (ts) => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

async function helix(method, path, params, body) {
  if (!S.token || !S.clientId) throw new Error('Nicht angemeldet');
  const u = new URL('https://api.twitch.tv/helix' + path);
  for (const [k, v] of Object.entries(params || {})) { if (Array.isArray(v)) v.forEach((x) => u.searchParams.append(k, x)); else u.searchParams.set(k, v); }
  const r = await fetch(u, {
    method,
    headers: { Authorization: 'Bearer ' + S.token, 'Client-Id': S.clientId, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!r.ok) {
    let m = '';
    try { m = (await r.json()).message; } catch { /* ignore */ }
    throw new Error(m || 'HTTP ' + r.status);
  }
  return r.status === 204 ? null : r.json();
}

/* ---------- Auth ---------- */
async function validate() {
  try {
    const r = await fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: 'OAuth ' + S.token } });
    if (!r.ok) throw new Error();
    const d = await r.json();
    S.user = { id: d.user_id, login: d.login };
    S.clientId = d.client_id;
    S.scopes = d.scopes || [];
  } catch {
    S.token = null; S.user = null;
    api.setConfig({ token: null });
  }
}
function updateInputState() {
  const ch = cur();
  $('#input').placeholder = !ch ? 'Nachricht senden' : S.user ? `Nachricht an ${ch.name}` : 'Zum Schreiben bitte anmelden';
}
function updateAccount() {
  buildMention();
  updateInputState();
  $('#accName').textContent = S.user ? S.user.login : 'Nicht angemeldet';
  $('#accBtn').textContent = 'Anmelden';
  $('#accBtn').hidden = !!S.user;
}
function showLoginOverlay(simple, errText) {
  S.loginSimple = simple;
  $('#loginIntro').hidden = false;
  if (!errText && !S.cfg.defaultClientId && !S.cfg.clientId) errText = 'Diese Version enthält keine Twitch-Client-ID (config.json). Bitte die Datei config.json mit der Client-ID ins Repo legen.';
  const err = $('#loginErr');
  err.hidden = !errText;
  err.textContent = errText || '';
  $('#overlay').hidden = false;
}
function loginFail(msg) {
  if (/abgebrochen/i.test(msg) && $('#overlay').hidden) return;
  showLoginOverlay(!!S.loginSimple, msg);
}
async function doLogin() {
  const simple = !!S.loginSimple;
  const id = S.cfg.clientId || '';
  $('#loginErr').hidden = true;
  $('#loginGo').disabled = true;
  const r = await api.login(id);
  $('#loginGo').disabled = false;
  if (r.error) { loginFail(r.error); return; }
  await api.setConfig({ token: r.token });
  S.token = r.token;
  await validate();
  if (!S.user) { loginFail('Das Token wurde nicht akzeptiert.' + (simple ? '' : ' Prüfe die Client-ID.')); return; }
  $('#overlay').hidden = true;
  updateAccount();
  const prof = await applyProfile();
  for (const n of (prof && prof.channels) || []) addChannel(n, false, false);
  saveChannels();
  connect();
  for (const ch of S.channels.values()) { if (ch.id) { loadBadges(ch); refreshInfo(ch); } }
}
async function applyProfile() {
  if (!S.user) return null;
  let prof = null;
  try { prof = await api.getProfile(S.user.id); } catch { /* ignore */ }
  if (prof && prof.prefs && Object.keys(prof.prefs).length) {
    S.prefs = normPrefs(prof.prefs);
    applyPrefs();
  } else savePrefs();
  return prof;
}
function openLogin() {
  closeSettings();
  if (S.cfg.defaultClientId || S.cfg.clientId) { S.loginSimple = true; doLogin(); }
  else showLoginOverlay(true);
}
function logout() {
  S.token = null; S.user = null;
  api.setConfig({ token: null });
  api.clearLogin();
  updateAccount();
  for (const ch of S.channels.values()) { ch.me = {}; ch.pdMod = false; ch.box.classList.remove('is-mod'); }
  updateToolbar();
  applyPD();
  connect();
}

/* ---------- Emotes & badges ---------- */
const mk7 = (e) => ({
  name: e.name,
  url: 'https:' + e.data.host.url + '/2x.webp',
  // 7TV: im Set steht Zero-Width als Flag 1, am Emote selbst als Flag 256
  zw: ((e.flags || 0) & 1) !== 0 || ((e.data.flags || 0) & 256) !== 0
});
const ok7 = (e) => e && e.data && e.data.host && typeof e.data.host.url === 'string' && e.data.host.url.startsWith('//cdn.7tv.app/');
async function loadGlobalEmotes() {
  loadExtraGlobal().catch(() => {});
  try {
    const j = await (await fetch('https://7tv.io/v3/emote-sets/global')).json();
    const map = new Map();
    for (const e of j.emotes || []) if (ok7(e)) map.set(e.name, mk7(e));
    if (map.size) { S.globalEmotes = map; rebuildAll(); }
  } catch { /* offline */ }
}

/* BetterTTV und FrankerFaceZ */
const BTTV_ZW = new Set(['SoSnowy', 'IceCold', 'SantaHat', 'TopHat', 'ReinDeer', 'CandyCane', 'cvMask', 'cvHazmat']);
const jget = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(String(r.status)); return r.json(); };
const bttvList = (arr, map) => { for (const e of arr || []) if (e && e.id && e.code) map.set(e.code, { name: e.code, url: `https://cdn.betterttv.net/emote/${encodeURIComponent(e.id)}/2x.webp`, zw: BTTV_ZW.has(e.code), src: 'bttv' }); };
const ffzList = (sets, map) => {
  for (const s of Object.values(sets || {})) for (const e of s.emoticons || []) {
    const u = e.urls && (e.urls['2'] || e.urls['1'] || e.urls['4']);
    if (e && e.name && u) map.set(e.name, { name: e.name, url: u.startsWith('//') ? 'https:' + u : u, zw: false, src: 'ffz' });
  }
};
async function loadExtraGlobal() {
  const map = new Map();
  await Promise.allSettled([
    jget('https://api.betterttv.net/3/cached/emotes/global').then((j) => bttvList(j, map)),
    jget('https://api.frankerfacez.com/v1/set/global').then((j) => { const m = new Map(); ffzList(j.sets, m); for (const [k, v] of m) if (!map.has(k)) map.set(k, v); })
  ]);
  if (map.size) { S.extraGlobal = map; rebuildAll(); }
}
async function loadExtraChannel(ch) {
  const map = new Map();
  await Promise.allSettled([
    jget('https://api.betterttv.net/3/cached/users/twitch/' + encodeURIComponent(ch.id)).then((j) => { bttvList(j.channelEmotes, map); bttvList(j.sharedEmotes, map); }),
    jget('https://api.frankerfacez.com/v1/room/id/' + encodeURIComponent(ch.id)).then((j) => { const m = new Map(); ffzList(j.sets, m); for (const [k, v] of m) if (!map.has(k)) map.set(k, v); })
  ]);
  ch.extra = map;
  if (map.size) rebuildRows(ch);
}
const extraEmote = (map, name) => { const e = map && map.get(name); return e && S.prefs[e.src === 'ffz' ? 'emFfz' : 'emBttv'] !== false ? e : null; };
/* 7TV Personal Emotes: pro Chatter einmal nachschlagen und zwischenspeichern */
const PQ = { queue: [], active: 0, seen: new Set() };
function ensurePersonal(uid) {
  if (PQ.seen.has(uid)) return;
  PQ.seen.add(uid);
  PQ.queue.push(uid);
  pumpPersonal();
}
function pumpPersonal() {
  while (PQ.active < 3 && PQ.queue.length) {
    const uid = PQ.queue.shift();
    PQ.active++;
    loadPersonal(uid).catch(() => {}).finally(() => { PQ.active--; setTimeout(pumpPersonal, 250); });
  }
}
async function loadPersonal(uid) {
  const r = await fetch('https://7tv.io/v3/users/twitch/' + encodeURIComponent(uid));
  if (!r.ok) return;
  const j = await r.json();
  const sets = ((j.user && j.user.emote_sets) || j.emote_sets || []).filter((s) => s && ((s.flags || 0) & 4) !== 0);
  if (!sets.length) return;
  const map = new Map();
  for (const s of sets) {
    const rs = await fetch('https://7tv.io/v3/emote-sets/' + encodeURIComponent(s.id));
    if (!rs.ok) continue;
    const js = await rs.json();
    for (const e of js.emotes || []) if (ok7(e)) map.set(e.name, mk7(e));
  }
  if (!map.size) return;
  S.personal.set(uid, map);
  for (const c of S.channels.values()) rebuildRows(c, (d) => d.uid === uid);
}
async function loadChannelEmotes(ch) {
  loadExtraChannel(ch).catch(() => {});
  try {
    const r = await fetch('https://7tv.io/v3/users/twitch/' + ch.id);
    if (!r.ok) { addSystem(ch, 'Kein 7TV-Profil für diesen Kanal gefunden.'); return; }
    const j = await r.json();
    const map = new Map();
    for (const e of (j.emote_set && j.emote_set.emotes) || []) if (ok7(e)) map.set(e.name, mk7(e));
    ch.emotes = map;
    rebuildRows(ch);
    addSystem(ch, `${ch.emotes.size} 7TV-Emotes geladen.`);
  } catch { /* ignore */ }
}
const fillBadges = (map, j) => j.data.forEach((s) => s.versions.forEach((v) => {
  map.set(s.set_id + '/' + v.id, v.image_url_2x);
  map.set(s.set_id + '/' + v.id + '#t', [v.title || '', v.description || '']);
}));
function loadGlobalBadges() {
  if (!S.badgesP) {
    S.badgesP = helix('GET', '/chat/badges/global').then((g) => { fillBadges(S.badges, g); })
      .catch(() => { S.badgesP = null; });
  }
  return S.badgesP;
}
async function loadBadges(ch) {
  if (!S.user) return;
  await loadGlobalBadges();
  try { fillBadges(ch.badges, await helix('GET', '/chat/badges', { broadcaster_id: ch.id })); } catch { /* ignore */ }
  rebuildRows(ch);
}
function loadRoomBadges(roomId) {
  if (!S.user || !roomId || S.roomBadges.has(roomId)) return;
  const map = new Map();
  S.roomBadges.set(roomId, map);
  helix('GET', '/chat/badges', { broadcaster_id: roomId })
    .then((j) => { fillBadges(map, j); for (const c of S.channels.values()) rebuildRows(c, (d) => d.srcRoom === roomId); })
    .catch(() => S.roomBadges.delete(roomId));
}
const BADGE_DE = { broadcaster: 'Streamer', moderator: 'Moderator', vip: 'VIP', staff: 'Twitch-Mitarbeiter', admin: 'Admin', partner: 'Verifiziert', turbo: 'Turbo', premium: 'Prime Gaming', 'sub-gifter': 'Sub-Schenker', 'sub-gift-leader': 'Top-Schenker', 'bits-leader': 'Bits-Rangliste', 'artist-badge': 'Künstler', 'founder': 'Gründer', predictions: 'Vorhersage', 'no_audio': 'Kein Ton', 'no_video': 'Kein Video' };
function badgeText(key, info, binfo) {
  const set = key.split('/')[0], ver = key.split('/')[1];
  let title = info[0] || set, desc = info[1] || '';
  const months = (binfo || '').split(',').map((p) => p.split('/')).find((p) => p[0] === 'subscriber' || p[0] === 'founder');
  if (set === 'subscriber' || set === 'founder') {
    const mo = months ? Number(months[1]) : 0;
    title = (set === 'founder' ? 'Gründer' : 'Abonnent') + (mo ? ' · ' + mo + (mo === 1 ? ' Monat' : ' Monate') : '');
    desc = '';
  } else if (BADGE_DE[set]) { title = BADGE_DE[set]; }
  else if (set === 'bits') { title = ver + ' Bits'; }
  return [title, desc];
}
function fillBadgeSpan(ch, bw, str, srcRoom, binfo) {
  bw.replaceChildren();
  const room = srcRoom ? S.roomBadges.get(srcRoom) : ch.badges;
  for (const b of (str || '').split(',').filter(Boolean)) {
    const u = (room && room.get(b)) || S.badges.get(b);
    if (u) {
      const i = el('img', 'badge'); i.src = u; i.alt = '';
      const t = badgeText(b, (room && room.get(b + '#t')) || S.badges.get(b + '#t') || [], binfo);
      i.dataset.btitle = t[0]; i.dataset.bdesc = t[1];
      bw.append(i);
    }
  }
}
function bindBadgeTip() {
  const tip = el('div'); tip.id = 'badgeTip'; tip.hidden = true;
  const img = el('img'), tt = el('div', 'bt-title'), dd = el('div', 'bt-desc');
  tip.append(img, tt, dd);
  document.body.append(tip);
  document.addEventListener('mouseover', (e) => {
    const b = e.target.closest && e.target.closest('img.badge');
    if (!b || !b.dataset.btitle) return;
    img.src = b.src; tt.textContent = b.dataset.btitle; dd.textContent = b.dataset.bdesc || ''; dd.hidden = !b.dataset.bdesc;
    tip.hidden = false;
    const r = b.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.top = (r.top - h - 8 < 4 ? r.bottom + 8 : r.top - h - 8) + 'px';
  });
  document.addEventListener('mouseout', (e) => { if (e.target.closest && e.target.closest('img.badge')) tip.hidden = true; });
}
function rebuildRows(ch, pred) {
  ch.box.querySelectorAll('.msg').forEach((row) => {
    const d = row._d;
    if (!d || (pred && !pred(d))) return;
    const bw = row.querySelector('.badges'), body = row.querySelector('.body');
    if (bw) fillBadgeSpan(ch, bw, d.badges, d.srcRoom, d.badgeInfo);
    if (body) body.replaceChildren(buildContent(ch, d.text, d.emotes, d.uid));
  });
}
function rebuildAll() { for (const c of S.channels.values()) rebuildRows(c); }
async function loadSrcAvatar(roomId) {
  if (!S.user || S.srcPending.has(roomId)) return;
  S.srcPending.add(roomId);
  try {
    const u = await userProfile(roomId);
    if (!u) return;
    document.querySelectorAll('.srcav[data-room="' + roomId + '"]').forEach((img) => paintSrcAvatar(img, u));
  } catch { /* ignore */ } finally { S.srcPending.delete(roomId); }
}
function paintSrcAvatar(img, u) {
  if (u.profile_image_url && u.profile_image_url.startsWith('https://static-cdn.jtvnw.net/')) { img.src = u.profile_image_url; img.hidden = false; }
  img.title = 'Gesendet in ' + (u.display_name || u.login);
}

/* ---------- Message rendering ---------- */
const INVIS = /[\u034F\u200B-\u200F\u2060\uFEFF\u{E0000}-\u{E007F}]/gu;
function makeEmote(url, name, zw, alts) {
  const i = el('img', 'emote' + (zw ? ' zw' : ''));
  i.src = url; i.alt = name; i.dataset.name = name; i.decoding = 'async';
  if (/cdn\.7tv\.app/.test(url)) { i.dataset.prov = '7TV'; i.dataset.big = url.replace(/2x\.webp$/, '4x.webp'); }
  else { i.dataset.prov = 'Twitch'; i.dataset.big = url.replace('/2.0', '/3.0'); }
  let n = 0;
  i.addEventListener('error', () => {
    const next = alts && alts[n++];
    if (next) i.src = next; else i.replaceWith(document.createTextNode(name));
  });
  return i;
}
const tvAlts = (u) => [u.replace(/2x\.webp$/, '1x.webp'), u.replace(/2x\.webp$/, '2x.png'), u.replace(/2x\.webp$/, '1x.png')];
const twAlts = (id) => ['light/2.0', 'dark/1.0', 'light/1.0'].map((p) => `https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(id)}/default/${p}`);
function shiftEmotes(tag, n) {
  const out = [];
  for (const part of tag.split('/')) {
    const [id, pos] = part.split(':');
    if (!pos) continue;
    const rs = pos.split(',').map((r) => r.split('-').map(Number)).map(([a, b]) => [a - n, b - n]).filter(([a]) => a >= 0);
    if (rs.length) out.push(id + ':' + rs.map(([a, b]) => a + '-' + b).join(','));
  }
  return out.join('/');
}
function buildContent(ch, text, emotesTag, uid) {
  const chars = Array.from(text), ranges = [], frag = document.createDocumentFragment();
  const personal = uid && S.personal.get(uid);
  if (emotesTag) {
    for (const part of emotesTag.split('/')) {
      const [id, pos] = part.split(':');
      if (!pos) continue;
      for (const r of pos.split(',')) { const [a, b] = r.split('-').map(Number); if (Number.isFinite(a) && Number.isFinite(b)) ranges.push({ a, b, id }); }
    }
    ranges.sort((x, y) => x.a - y.a);
  }
  let base = null; // letztes Emote, auf das ein Zero-Width-Emote gelegt werden kann
  const addEmote = (img, zw) => {
    if (zw && base && base.parentNode === frag) {
      while (frag.lastChild !== base && frag.lastChild && frag.lastChild.nodeType === 3 && !frag.lastChild.textContent.trim()) frag.lastChild.remove();
      if (frag.lastChild === base) {
        let stack = base;
        if (!base.classList.contains('zwstack')) {
          stack = el('span', 'zwstack');
          frag.replaceChild(stack, base);
          stack.append(base);
        }
        stack.append(img);
        base = stack;
        return;
      }
    }
    frag.append(img);
    base = zw ? null : img;
  };
  const pushText = (s) => s.split(/(\s+)/).forEach((w) => {
    if (!w) return;
    const clean = w.replace(INVIS, '');
    if (!clean) return;
    const e = (personal && personal.get(clean)) || ch.emotes.get(clean) || extraEmote(ch.extra, clean) || S.globalEmotes.get(clean) || extraEmote(S.extraGlobal, clean);
    if (e) addEmote(makeEmote(e.url, e.name, e.zw, tvAlts(e.url)), e.zw);
    else if (/^https?:\/\/\S+$/i.test(clean)) {
      const a = el('a', null, clean); a.href = clean;
      a.addEventListener('click', (ev) => { ev.preventDefault(); api.openExternal(clean); });
      frag.append(a); base = null;
    } else { frag.append(document.createTextNode(clean === w ? w : clean)); if (clean.trim()) base = null; }
  });
  let i = 0;
  for (const r of ranges) {
    if (r.a < i || r.a >= chars.length) continue;
    if (r.a > i) pushText(chars.slice(i, r.a).join(''));
    addEmote(makeEmote(`https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(r.id)}/default/dark/2.0`, chars.slice(r.a, r.b + 1).join(''), false, twAlts(r.id)), false);
    i = r.b + 1;
  }
  if (i < chars.length) pushText(chars.slice(i).join(''));
  return frag;
}
function pushRow(ch, row, count) {
  const stick = ch.stick;
  ch.box.append(row);
  while (ch.box.childElementCount > 600) ch.box.firstElementChild.remove();
  if (S.active === ch.name) {
    if (stick && !S.pauseHeld) ch.box.scrollTop = ch.box.scrollHeight; else $('#jump').hidden = false;
  } else if (count) { ch.unread++; scheduleList(); }
}
function addSystem(ch, text, kind) {
  pushRow(ch, el('div', 'sys' + (kind ? ' ' + kind : ''), text), false);
}
function jumpTo(ch, id) {
  const t = ch.box.querySelector('.msg[data-id="' + CSS.escape(id) + '"]');
  if (!t) return addSystem(ch, 'Die ursprüngliche Nachricht ist nicht mehr im Verlauf.');
  t.scrollIntoView({ block: 'center' });
  t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash');
}
function startReply(ch, m, text) {
  ch.replyTo = { id: m.id, login: m.login, name: m.name, text };
  renderReplyBar();
  $('#input').focus();
}
function renderReplyBar() {
  const ch = cur(), rb = $('#replybar');
  if (!ch || !ch.replyTo) { rb.hidden = true; return; }
  $('#replyText').textContent = `Antwort an @${ch.replyTo.name}: ${ch.replyTo.text}`;
  rb.hidden = false;
}
/* Schaltflaechen vor jeder Nachricht (Chatterino-Stil): Loeschen, Timeouts, Bann */
const MB_TO = [['1', 'm', 60, '1 Min'], ['2', 'm', 120, '2 Min'], ['sp', 'am', 300, 'Spam (5 Min)'], ['10', 'm', 600, '10 Min'], ['1', 'h', 3600, '1 Std'], ['8', 'h', 28800, '8 Std'], ['1', 'd', 86400, '1 Tag'], ['1', 'w', 604800, '1 Woche'], ['2', 'w', 1209600, '2 Wochen']];
const MBAR_HTML = `<button type="button" class="mb mb-del" data-a="del" title="Nachricht löschen">${pxSvg('trash', 14)}</button>`
  + MB_TO.map(([n, u, s2, t]) => `<button type="button" class="mb mb-to" data-a="to" data-s="${s2}" title="Timeout ${t}"><b>${n}</b><i>${u}</i></button>`).join('')
  + `<button type="button" class="mb mb-ban" data-a="ban" title="Bann">${pxSvg('ban', 14)}</button>`;
function addMessage(ch, m) {
  if (m.id && ch.susSynth && ch.susSynth.has(m.id)) { ch.susSynth.delete(m.id); return; } // schon aus dem Event angezeigt
  let text = m.text, action = false;
  if (text.startsWith('\x01ACTION ')) { action = true; text = text.slice(8).replace(/\x01$/, ''); }
  let emotesTag = m.emotes;
  if (m.reply && m.reply.login) {
    const names = [m.reply.login, m.reply.name || m.reply.login].map(esc).join('|');
    const before = Array.from(text).length;
    text = text.replace(new RegExp('^(?:@(?:' + names + ')\\s+)+', 'i'), '');
    const shift = before - Array.from(text).length;
    if (shift && emotesTag) emotesTag = shiftEmotes(emotesTag, shift);
  }
  const row = el('div', 'msg' + (action ? ' action' : '') + (m.first ? ' first' : ''));
  if (m.id) row.dataset.id = m.id;
  if (m.id && ch.susIds && ch.susIds.has(m.id)) { row.classList.add('sus'); row.title = ch.susIds.get(m.id); }
  row.dataset.login = m.login;
  if (m.uid) row.dataset.uid = m.uid;
  if (m.reply && m.reply.id) {
    const rl = el('div', 'replyline', '↩ Antwort an @' + (m.reply.name || m.reply.login) + ': ' + (m.reply.body || ''));
    rl.title = 'Zur Nachricht springen';
    rl.addEventListener('click', () => jumpTo(ch, m.reply.id));
    row.append(rl);
  }
  if (m.special) { row.classList.add(...m.special.cls.split(' ')); row.append(el('div', 'spLabel', m.special.label)); }
  row.append(el('span', 'time', fmtTime(m.ts)));
  if (m.first) row.append(el('span', 'firstTag', 'Erste Nachricht'));
  const foreign = !!(m.srcRoom && m.srcRoom !== ch.id);
  if (m.srcRoom && !m.hist) ch.sharedUntil = Date.now() + (ch.sharedApi === undefined ? 300000 : 90000);
  const badgesStr = foreign && m.srcBadges != null ? m.srcBadges : m.badges;
  if (m.srcRoom) {
    const av = el('img', 'srcav'); av.alt = ''; av.dataset.room = m.srcRoom; av.hidden = true;
    const known = uCache.get(m.srcRoom);
    if (known) paintSrcAvatar(av, known); else loadSrcAvatar(m.srcRoom);
    row.append(av);
    if (foreign) loadRoomBadges(m.srcRoom);
  }
  if (m.id && m.uid && !m.self && !(S.user && m.login === S.user.login)) {
    const mbEl = el('span', 'mbar'); mbEl.innerHTML = MBAR_HTML; row.append(mbEl);
    const bs = String(m.badges || '');
    if (/(^|,)(broadcaster|staff|admin|global_mod)\//.test(bs)) row.dataset.prot = 'b';
    else if (/(^|,)moderator\//.test(bs)) row.dataset.prot = 'm';
  }
  const bw = el('span', 'badges');
  fillBadgeSpan(ch, bw, badgesStr, foreign ? m.srcRoom : null, foreign ? m.srcBadgeInfo : m.badgeInfo);
  row.append(bw);
  const color = fixColor(m.color, m.login);
  const name = el('button', 'name', m.name);
  name.type = 'button';
  name.dataset.raw = m.color || ''; name.dataset.login = m.login; name.dataset.uid = m.uid || '';
  clearPaint(name); applyPaint(name); queuePaint(m.uid);
  name.addEventListener('click', (e) => nameAction(S.prefs.ucLeft, e, ch, m));
  name.addEventListener('contextmenu', (e) => nameAction(S.prefs.ucRight, e, ch, m));
  row.append(name);
  row.append(document.createTextNode(action ? ' ' : ': '));
  const body = el('span', 'body');
  if (action) body.style.color = color;
  body.append(buildContent(ch, text, emotesTag, m.uid));
  if (m.uid && !m.self) ensurePersonal(m.uid);
  row.append(body);
  row._d = { text, emotes: emotesTag, badges: badgesStr, srcRoom: foreign ? m.srcRoom : null, uid: m.uid, badgeInfo: foreign ? m.srcBadgeInfo : m.badgeInfo };
  row._raw = m.raw || '';
  body.addEventListener('contextmenu', (e) => openMsgMenu(e, row, text, ch));
  let mention = false;
  const replyToMe = !!(m.reply && m.reply.login && S.user && m.reply.login.toLowerCase() === S.user.login.toLowerCase());
  if (!m.self && ((S.mentionRe && S.mentionRe.test(text)) || replyToMe)) { row.classList.add('mention'); mention = true; }
  if (!m.self && S.keywordRe && S.keywordRe.test(text)) row.classList.add('keyword');
  const acts = el('span', 'actions');
  const addBtn = (t, f, cls, ic) => { const b = el('button', cls); b.type = 'button'; b.title = t; b.setAttribute('aria-label', t); b.innerHTML = pxSvg(ic, 16); b.addEventListener('click', f); acts.append(b); };
  if (m.id && S.user) addBtn('Antworten', () => startReply(ch, m, text), 'reply-btn', 'reply');
  if (m.id && m.uid && (!S.user || m.login !== S.user.login)) {
    addBtn('Löschen', () => mod.del(ch, m.id), 'mod-btn del-btn', 'trash');
    addBtn('10 Min Timeout', () => mod.timeout(ch, m.uid, 600), 'mod-btn to-btn', 'clock');
    addBtn('Bann', () => mod.ban(ch, m.uid), 'mod-btn ban-btn danger', 'ban');
  }
  else if (m.id && ch.me.mod && S.user && m.login === S.user.login) addBtn('Löschen', () => mod.del(ch, m.id), 'mod-btn del-btn', 'trash');
  if (acts.childElementCount) row.append(acts);
  ch.chatters.add(m.login);
  if (m.hist) { row.classList.add('hist'); return row; }
  if (!m.self && S.selfRe && S.selfRe.test(text) && S.active !== ch.name) ch.mention = true;
  if (S.prefs.mentionSound && !m.self && ((S.selfRe && S.selfRe.test(text)) || replyToMe)
      && (!document.hasFocus() || S.active !== ch.name)) playPing();
  pushRow(ch, row, true);
  if (S.card && S.card.ch === ch.name && S.card.login === m.login && !$('#usercard').hidden) addCardRow(row);
  return row;
}

/* ---------- Moderation (Twitch Helix) ---------- */
const base = (ch) => {
  if (!S.user) throw new Error('Bitte zuerst anmelden');
  if (!ch.id) throw new Error('Kanal ist noch nicht verbunden');
  return { broadcaster_id: ch.id, moderator_id: S.user.id };
};
const humanError = (m) => (/Missing scope/i.test(m) ? 'Berechtigung fehlt. Bitte in den Einstellungen abmelden und neu anmelden.'
  : /not one of the broadcaster's moderators|not a moderator/i.test(m) ? 'Du bist in diesem Kanal kein Moderator.' : m);
const mod = {
  async run(ch, fn) {
    try { await fn(); } catch (e) { addSystem(ch, 'Fehlgeschlagen: ' + humanError(e.message), 'err'); }
  },
  timeout: (ch, uid, secs, reason) => mod.run(ch, () =>
    helix('POST', '/moderation/bans', base(ch), { data: { user_id: uid, duration: Math.min(secs, 1209600), reason: reason || '' } })),
  ban: (ch, uid, reason) => mod.run(ch, () =>
    helix('POST', '/moderation/bans', base(ch), { data: { user_id: uid, reason: reason || '' } })),
  unban: (ch, uid) => mod.run(ch, () =>
    helix('DELETE', '/moderation/bans', { ...base(ch), user_id: uid })),
  del: (ch, id) => mod.run(ch, () =>
    helix('DELETE', '/moderation/chat', id ? { ...base(ch), message_id: id } : base(ch))),
  settings: (ch, patch) => mod.run(ch, () =>
    helix('PATCH', '/chat/settings', base(ch), patch))
};
const parseDur = (s) => {
  const m = /^(\d+)([smhdw]?)$/i.exec(s || '');
  return m ? Number(m[1]) * ({ s: 1, m: 60, h: 3600, d: 86400, w: 604800 }[(m[2] || 's').toLowerCase()]) : null;
};
const CMD_SCOPE = (() => {
  const m = {};
  const add = (names, scope) => names.split(' ').forEach((n) => { m[n] = [scope]; });
  add('timeout ban unban', 'moderator:manage:banned_users');
  add('delete clear', 'moderator:manage:chat_messages');
  add('slow slowoff subscribers subscribersoff emoteonly emoteonlyoff followers followersoff uniquechat uniquechatoff', 'moderator:manage:chat_settings');
  add('warn', 'moderator:manage:warnings');
  add('announce announceblue announcegreen announceorange announcepurple', 'moderator:manage:announcements');
  add('shoutout', 'moderator:manage:shoutouts');
  add('shield shieldoff', 'moderator:manage:shield_mode');
  add('mod unmod mods', 'channel:manage:moderators');
  add('vip unvip vips', 'channel:manage:vips');
  add('raid unraid', 'channel:manage:raids');
  add('marker', 'channel:manage:broadcast');
  add('commercial', 'channel:edit:commercial');
  add('color', 'user:manage:chat_color');
  add('w', 'user:manage:whispers');
  add('block unblock', 'user:manage:blocked_users');
  add('pin unpin', 'moderator:manage:chat_messages');
  add('poll endpoll', 'channel:manage:polls');
  add('prediction lockprediction cancelprediction resolveprediction', 'channel:manage:predictions');
  return m;
})();
const HELP_TEXT = 'Befehle: /pin [id] [30s-30m] [Text] /unpin /poll [60s] Frage | A | B /endpoll /prediction [2m] Frage | A | B /lockprediction /cancelprediction /resolveprediction <nr> /ban /unban /timeout /untimeout /delete /clear /warn /mod /unmod /vip /unvip /mods /vips '
  + '/announce (+blue|green|orange|purple) /shoutout /raid /unraid /marker /commercial /color /w /block /unblock '
  + '/shield /shieldoff /slow /slowoff /subscribers /subscribersoff /followers /followersoff /emoteonly /emoteonlyoff '
  + '/uniquechat /uniquechatoff /me /help';
async function runCommand(ch, text) {
  const [cmd, ...a] = text.slice(1).trim().split(/\s+/);
  const ALIAS = { subs: 'subscribers', subsoff: 'subscribersoff', untimeout: 'unban', whisper: 'w', commands: 'help' };
  const c0 = cmd.toLowerCase(), c = ALIAS[c0] || c0;
  if (c === 'help') { addSystem(ch, HELP_TEXT); return; }
  const need = CMD_SCOPE[c];
  if (need && S.scopes && S.scopes.length) {
    const miss = need.filter((x) => !S.scopes.includes(x));
    if (miss.length) { addSystem(ch, `Für /${c} fehlt die Berechtigung „${miss.join(', ')}“. Bitte in den Einstellungen abmelden und neu anmelden.`, 'err'); return; }
  }
  const info = (t) => addSystem(ch, t);
  const lookup = async (i = 0) => {
    const l = (a[i] || '').replace(/^@/, '').toLowerCase();
    if (!l) throw new Error('Benutzername fehlt (/' + c + ' <name>)');
    const j = await helix('GET', '/users', { login: l });
    if (!j.data[0]) throw new Error('Benutzer „' + l + '“ nicht gefunden');
    return j.data[0];
  };
  const owner = () => { if (!S.user || S.user.id !== ch.id) throw new Error('Das kann nur der Streamer dieses Kanals.'); };
  const settings = (patch) => helix('PATCH', '/chat/settings', base(ch), patch);
  await mod.run(ch, async () => {
    switch (c) {
      case 'timeout': {
        const u = await lookup();
        await helix('POST', '/moderation/bans', base(ch), { data: { user_id: u.id, duration: Math.min(parseDur(a[1]) || 600, 1209600), reason: a.slice(2).join(' ') } });
        break;
      }
      case 'ban': { const u = await lookup(); await helix('POST', '/moderation/bans', base(ch), { data: { user_id: u.id, reason: a.slice(1).join(' ') } }); break; }
      case 'unban': { const u = await lookup(); await helix('DELETE', '/moderation/bans', { ...base(ch), user_id: u.id }); info(u.display_name + ' wurde entbannt.'); break; }
      case 'delete': if (!a[0]) throw new Error('Nachrichten-ID fehlt (/delete <id>)'); await helix('DELETE', '/moderation/chat', { ...base(ch), message_id: a[0] }); break;
      case 'clear': await helix('DELETE', '/moderation/chat', base(ch)); break;
      case 'slow': await settings({ slow_mode: true, slow_mode_wait_time: Math.min(Math.max(Number(a[0]) || 30, 3), 120) }); break;
      case 'slowoff': await settings({ slow_mode: false }); break;
      case 'subscribers': await settings({ subscriber_mode: true }); break;
      case 'subscribersoff': await settings({ subscriber_mode: false }); break;
      case 'emoteonly': await settings({ emote_mode: true }); break;
      case 'emoteonlyoff': await settings({ emote_mode: false }); break;
      case 'followers': await settings({ follower_mode: true, follower_mode_duration: parseDur(a[0] || '0m') ? Math.min(Math.floor(parseDur(a[0]) / 60), 129600) : 0 }); break;
      case 'followersoff': await settings({ follower_mode: false }); break;
      case 'uniquechat': await settings({ unique_chat_mode: true }); break;
      case 'uniquechatoff': await settings({ unique_chat_mode: false }); break;
      case 'warn': {
        const u = await lookup();
        if (!a[1]) throw new Error('Ein Grund ist nötig: /warn <name> <grund>');
        await helix('POST', '/moderation/warnings', base(ch), { data: { user_id: u.id, reason: a.slice(1).join(' ').slice(0, 500) } });
        info(u.display_name + ' wurde verwarnt.');
        break;
      }
      case 'mod': { owner(); const u = await lookup(); await helix('POST', '/moderation/moderators', { broadcaster_id: ch.id, user_id: u.id }); info(u.display_name + ' ist jetzt Moderator.'); break; }
      case 'unmod': { owner(); const u = await lookup(); await helix('DELETE', '/moderation/moderators', { broadcaster_id: ch.id, user_id: u.id }); info(u.display_name + ' ist kein Moderator mehr.'); break; }
      case 'vip': { owner(); const u = await lookup(); await helix('POST', '/channels/vips', { broadcaster_id: ch.id, user_id: u.id }); info(u.display_name + ' ist jetzt VIP.'); break; }
      case 'unvip': { owner(); const u = await lookup(); await helix('DELETE', '/channels/vips', { broadcaster_id: ch.id, user_id: u.id }); info(u.display_name + ' ist kein VIP mehr.'); break; }
      case 'mods': { const j = await helix('GET', '/moderation/moderators', { broadcaster_id: ch.id, first: 100 }); info('Moderatoren: ' + (j.data.map((x) => x.user_name).join(', ') || 'keine')); break; }
      case 'vips': { const j = await helix('GET', '/channels/vips', { broadcaster_id: ch.id, first: 100 }); info('VIPs: ' + (j.data.map((x) => x.user_name).join(', ') || 'keine')); break; }
      case 'announce': case 'announceblue': case 'announcegreen': case 'announceorange': case 'announcepurple': {
        if (!a.length) throw new Error('Text fehlt (/' + c + ' <text>)');
        await helix('POST', '/chat/announcements', base(ch), { message: a.join(' ').slice(0, 500), color: c === 'announce' ? 'primary' : c.slice(8) });
        break;
      }
      case 'shoutout': { const u = await lookup(); await helix('POST', '/chat/shoutouts', { from_broadcaster_id: ch.id, to_broadcaster_id: u.id, moderator_id: S.user.id }); info('Shoutout für ' + u.display_name + ' gesendet.'); break; }
      case 'raid': { owner(); const u = await lookup(); await helix('POST', '/raids', { from_broadcaster_id: ch.id, to_broadcaster_id: u.id }); info('Raid auf ' + u.display_name + ' gestartet.'); break; }
      case 'unraid': owner(); await helix('DELETE', '/raids', { broadcaster_id: ch.id }); info('Raid abgebrochen.'); break;
      case 'marker': await helix('POST', '/streams/markers', null, { user_id: ch.id, description: a.join(' ').slice(0, 140) }); info('Marker gesetzt.'); break;
      case 'commercial': {
        owner();
        const len = [30, 60, 90, 120, 150, 180].includes(Number(a[0])) ? Number(a[0]) : 30;
        await helix('POST', '/channels/commercial', null, { broadcaster_id: ch.id, length: len });
        info('Werbung für ' + len + ' Sekunden gestartet.');
        break;
      }
      case 'color': {
        if (!a[0]) throw new Error('Farbe fehlt (/color <name oder #hex>)');
        const col = /^#?[0-9a-f]{6}$/i.test(a[0]) ? '#' + a[0].replace('#', '') : a[0].replace(/([a-z])([A-Z])/g, '$1_$2').replace(/[\s-]+/g, '_').toLowerCase();
        await helix('PUT', '/chat/color', { user_id: S.user.id, color: col });
        info('Namensfarbe geändert.');
        break;
      }
      case 'w': {
        const u = await lookup();
        if (!a[1]) throw new Error('Nachricht fehlt (/w <name> <text>)');
        await helix('POST', '/whispers', { from_user_id: S.user.id, to_user_id: u.id }, { message: a.slice(1).join(' ') });
        info('Flüsternachricht an ' + u.display_name + ' gesendet.');
        break;
      }
      case 'block': { const u = await lookup(); await helix('PUT', '/users/blocks', { target_user_id: u.id }); info(u.display_name + ' wurde blockiert.'); break; }
      case 'unblock': { const u = await lookup(); await helix('DELETE', '/users/blocks', { target_user_id: u.id }); info(u.display_name + ' wurde entblockt.'); break; }
      case 'shield': await helix('PUT', '/moderation/shield_mode', base(ch), { is_active: true }); info('Schutzmodus eingeschaltet.'); break;
      case 'shieldoff': await helix('PUT', '/moderation/shield_mode', base(ch), { is_active: false }); info('Schutzmodus ausgeschaltet.'); break;
      case 'pin': {
        let id = null, secs = null, txt = '';
        for (let i = 0; i < a.length; i++) {
          const x = a[i];
          if (/^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(x)) id = x;
          else if (/^\d+[sm]$/i.test(x) && !txt) secs = parseDur(x);
          else { txt = a.slice(i).join(' ').replace(/^["“„]\s*|\s*["”“]$/g, '').trim(); break; }
        }
        if (txt) {
          // /pin Text: Nachricht senden und anpinnen (ohne Dauer bis zum Stream-Ende)
          if (S.scopes && S.scopes.length && !S.scopes.includes('user:write:chat')) throw new Error('Dafür ist eine neue Berechtigung nötig: bitte einmal abmelden und neu anmelden.');
          const r = await helix('POST', '/chat/messages', null, { broadcaster_id: ch.id, sender_id: S.user.id, message: txt });
          const d = r && r.data && r.data[0];
          if (!d || d.is_sent === false) throw new Error((d && d.drop_reason && d.drop_reason.message) || 'Die Nachricht wurde nicht gesendet.');
          id = d.message_id;
          const pinParams = { ...base(ch), message_id: id };
          if (secs) pinParams.duration_seconds = Math.min(Math.max(secs, 30), 1800);
          let lastErr = null;
          for (let t = 0; t < 3; t++) {
            await new Promise((ok) => setTimeout(ok, t ? 1000 : 600));
            try { await helix('PUT', '/chat/pins', pinParams); lastErr = null; break; } catch (e) { lastErr = e; }
          }
          if (lastErr) throw lastErr;
          info(secs ? 'Nachricht gesendet und angepinnt.' : 'Nachricht gesendet und bis zum Stream-Ende angepinnt.');
          refreshPin(ch);
          break;
        }
        if (!id) {
          const last = [...ch.box.querySelectorAll('.msg[data-id]')].filter((r) => r.dataset.login !== S.user.login).pop();
          if (!last) throw new Error('Keine Nachricht zum Anpinnen gefunden.');
          id = last.dataset.id;
        }
        const params = { ...base(ch), message_id: id };
        if (secs) params.duration_seconds = Math.min(Math.max(secs, 30), 1800);
        await helix('PUT', '/chat/pins', params);
        info(secs ? 'Nachricht angepinnt.' : 'Nachricht bis zum Stream-Ende angepinnt.');
        refreshPin(ch);
        break;
      }
      case 'unpin': {
        const pin = await getPin(ch);
        if (!pin) throw new Error('Es ist nichts angepinnt.');
        await helix('DELETE', '/chat/pins', { ...base(ch), message_id: pin.message_id });
        info('Pin entfernt.');
        refreshPin(ch);
        break;
      }
      case 'poll': {
        const rest = a.slice();
        let dur = 60;
        if (/^\d+[sm]$/i.test(rest[0] || '')) dur = parseDur(rest.shift());
        const parts = rest.join(' ').split('|').map((x) => x.trim()).filter(Boolean);
        if (parts.length < 3) throw new Error('Format: /poll [60s|2m] Frage | Option 1 | Option 2 (bis 5 Optionen)');
        const [title, ...choices] = parts;
        if (title.length > 60) throw new Error('Die Frage darf höchstens 60 Zeichen haben.');
        if (choices.length > 5) throw new Error('Eine Umfrage hat höchstens 5 Optionen.');
        if (choices.some((x) => x.length > 25)) throw new Error('Jede Option darf höchstens 25 Zeichen haben.');
        try {
          await helix('POST', '/polls', null, { broadcaster_id: ch.id, title, choices: choices.map((t) => ({ title: t })), duration: Math.min(Math.max(dur, 15), 1800) });
        } catch (e) {
          if (S.user && S.user.id === ch.id) throw e;
          if (window.api && window.api.openSide) window.api.openSide({ kind: 'poll', channel: ch.name });
          throw new Error('Twitch lässt das per API nur den Streamer machen (' + e.message + '). Das Umfragen-Popup wurde geöffnet.');
        }
        info('Umfrage gestartet: ' + title);
        break;
      }
      case 'endpoll': {
        const j = await helix('GET', '/polls', { broadcaster_id: ch.id, first: 1 });
        const p = j.data && j.data[0];
        if (!p || p.status !== 'ACTIVE') throw new Error('Es läuft keine Umfrage.');
        try {
          await helix('PATCH', '/polls', null, { broadcaster_id: ch.id, id: p.id, status: 'TERMINATED' });
        } catch (e) {
          if (S.user && S.user.id === ch.id) throw e;
          if (window.api && window.api.openSide) window.api.openSide({ kind: 'poll', channel: ch.name });
          throw new Error('Twitch lässt das per API nur den Streamer machen (' + e.message + '). Das Umfragen-Popup wurde geöffnet.');
        }
        info('Umfrage beendet.');
        break;
      }
      case 'prediction': {
        owner();
        const rest = a.slice();
        let win = 120;
        if (/^\d+[sm]$/i.test(rest[0] || '')) win = parseDur(rest.shift());
        const parts = rest.join(' ').split('|').map((x) => x.trim()).filter(Boolean);
        if (parts.length < 3) throw new Error('Format: /prediction [2m] Frage | Ergebnis 1 | Ergebnis 2 (bis 10)');
        const [title, ...outs] = parts;
        if (title.length > 45) throw new Error('Die Frage darf höchstens 45 Zeichen haben.');
        if (outs.length > 10) throw new Error('Eine Vorhersage hat höchstens 10 Ergebnisse.');
        if (outs.some((x) => x.length > 25)) throw new Error('Jedes Ergebnis darf höchstens 25 Zeichen haben.');
        await helix('POST', '/predictions', null, { broadcaster_id: ch.id, title, outcomes: outs.map((t) => ({ title: t })), prediction_window: Math.min(Math.max(win, 30), 1800) });
        info('Vorhersage gestartet: ' + title);
        break;
      }
      case 'lockprediction': case 'cancelprediction': case 'resolveprediction': {
        owner();
        const j = await helix('GET', '/predictions', { broadcaster_id: ch.id, first: 1 });
        const p = j.data && j.data[0];
        if (!p || !['ACTIVE', 'LOCKED'].includes(p.status)) throw new Error('Es läuft keine Vorhersage.');
        const body = { broadcaster_id: ch.id, id: p.id };
        if (c === 'lockprediction') body.status = 'LOCKED';
        else if (c === 'cancelprediction') body.status = 'CANCELED';
        else {
          const n = Number(a[0]);
          const o = p.outcomes && p.outcomes[n - 1];
          if (!o) throw new Error('Gewinner fehlt: /resolveprediction <1-' + ((p.outcomes || []).length || 2) + '>');
          body.status = 'RESOLVED'; body.winning_outcome_id = o.id;
        }
        await helix('PATCH', '/predictions', null, body);
        info({ lockprediction: 'Vorhersage gesperrt.', cancelprediction: 'Vorhersage abgebrochen.', resolveprediction: 'Vorhersage aufgelöst.' }[c]);
        break;
      }
      default: throw new Error('Unbekannter Befehl /' + c0 + '. Mit /help siehst du alle Befehle.');
    }
  });
}

/* ---------- IRC connection ---------- */
function setStatus(t) { $('#conn').textContent = t; }
function connect() {
  if (S.ws) { S.ws.onclose = null; S.ws.close(); }
  S.joined = false;
  const ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
  S.ws = ws;
  setStatus('Verbinde …');
  ws.onopen = () => {
    ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
    ws.send('PASS ' + (S.user ? 'oauth:' + S.token : 'SCHMOOPIIE'));
    ws.send('NICK ' + (S.user ? S.user.login : 'justinfan' + (Math.floor(Math.random() * 80000) + 1000)));
  };
  ws.onmessage = (e) => String(e.data).split('\r\n').filter(Boolean).forEach(handleLine);
  ws.onclose = () => {
    S.joined = false;
    setStatus('Getrennt, verbinde neu …');
    setTimeout(() => { if (S.ws === ws) connect(); }, Math.min(30000, 1000 * 2 ** S.retry++));
  };
}
function specialOf(t) {
  const id = t['msg-id'];
  if (id === 'announcement') return { label: 'Ankündigung', cls: 'sp sp-ann sp-' + String(t['msg-param-color'] || 'primary').toLowerCase() };
  if (id === 'highlighted-message') return { label: 'Hervorgehobene Nachricht', cls: 'sp sp-hl' };
  if (t['custom-reward-id']) return { label: 'Kanalbelohnung eingelöst', cls: 'sp sp-reward' };
  if (id === 'animated-message') return { label: 'Animierte Nachricht', cls: 'sp sp-hl' };
  if (id === 'gigantified-emote-message') return { label: 'Riesen-Emote', cls: 'sp sp-hl' };
  if (id === 'skip-subs-mode-message') return { label: 'Subs-Modus übersprungen', cls: 'sp sp-hl' };
  if (id === 'user-intro') return { label: 'Vorstellung', cls: 'sp sp-hl' };
  if (Number(t.bits) > 0) return { label: t.bits + ' Bits', cls: 'sp sp-cheer' };
  return null;
}
function msgFromIrc(m, loginOverride) {
  const t = m.tags, login = loginOverride || m.prefix.split('!')[0];
  return {
    id: t.id, uid: t['user-id'], login, name: t['display-name'] || login, raw: m.raw,
    color: t.color, text: m.trailing || '', emotes: t.emotes, badges: t.badges,
    srcRoom: t['source-room-id'] || null,
    srcBadges: t['source-badges'], badgeInfo: t['badge-info'], srcBadgeInfo: t['source-badge-info'],
    ts: Number(t['tmi-sent-ts']) || Date.now(), first: t['first-msg'] === '1', special: specialOf(t),
    reply: t['reply-parent-msg-id'] ? {
      id: t['reply-parent-msg-id'], login: t['reply-parent-user-login'],
      name: t['reply-parent-display-name'], body: t['reply-parent-msg-body']
    } : null
  };
}
function handleLine(line) {
  const m = parse(line);
  const ch = m.params[0] && m.params[0][0] === '#' ? S.channels.get(m.params[0].slice(1)) : null;
  switch (m.cmd) {
    case 'PING': S.ws.send('PONG :' + (m.trailing || 'tmi.twitch.tv')); break;
    case '001':
      S.retry = 0; S.joined = true;
      setStatus(S.user ? 'Verbunden' : 'Verbunden (nur lesen)');
      for (const n of S.channels.keys()) S.ws.send('JOIN #' + n);
      break;
    case 'ROOMSTATE':
      if (!ch) break;
      if (m.tags['room-id'] && !ch.id) { ch.id = m.tags['room-id']; if (S.active === ch.name) applyPD(); Promise.allSettled([loadChannelEmotes(ch), loadBadges(ch)]).then(() => loadHistory(ch)); refreshInfo(ch); }
      for (const k of ['slow', 'subs-only', 'emote-only', 'followers-only']) if (k in m.tags) ch.room[k] = m.tags[k];
      if (S.active === ch.name) updateToolbar();
      break;
    case 'USERSTATE':
      if (!ch) break;
      ch.me = {
        color: m.tags.color, badges: m.tags.badges || '',
        mod: m.tags.mod === '1' || /broadcaster\//.test(m.tags.badges || '')
      };
      ch.box.classList.toggle('is-mod', ch.me.mod);
      if (S.active === ch.name && ch.pdMod !== ch.me.mod) { ch.pdMod = ch.me.mod; applyPD(); }
      if (ch.me.mod && !ch.pinChecked) { ch.pinChecked = true; refreshPin(ch); }
      if (S.active === ch.name) updateToolbar();
      break;
    case 'PRIVMSG':
      if (ch) {
        const mi = msgFromIrc(m);
        addMessage(ch, mi);
        if (Number(m.tags.bits) > 0) pushFeed(ch, 'activity', { kind: 'cheer', text: `${m.tags['display-name'] || ''} cheert ${m.tags.bits} Bits.`, user: { login: mi.login, name: mi.name, uid: mi.uid } });
      }
      break;
    case 'USERNOTICE':
      if (!ch) break;
      if (m.tags['system-msg']) { addSystem(ch, m.tags['system-msg'], m.tags['msg-id'] === 'raid' ? 'raid' : 'subn'); noticeFeed(ch, m); }
      if (m.trailing) addMessage(ch, msgFromIrc(m, m.tags.login || 'unbekannt'));
      break;
    case 'CLEARCHAT':
      if (!ch) break;
      if (m.trailing) {
        const dur = m.tags['ban-duration'];
        ch.box.querySelectorAll('.msg').forEach((r) => { if (r.dataset.login === m.trailing.toLowerCase()) r.classList.add('purged'); });
        addSystem(ch, dur ? `${m.trailing} wurde für ${dur} s stummgeschaltet.` : `${m.trailing} wurde gebannt.`);
      } else {
        ch.box.querySelectorAll('.msg').forEach((r) => r.classList.add('purged'));
        addSystem(ch, 'Der Chat wurde geleert.');
      }
      break;
    case 'CLEARMSG':
      if (!ch) break;
      ch.box.querySelectorAll('.msg').forEach((r) => { if (r.dataset.id === m.tags['target-msg-id']) r.classList.add('deleted'); });
      break;
    case 'NOTICE':
      if (m.trailing) {
        if (ch) addSystem(ch, m.trailing, /fail|invalid|error/i.test(m.trailing) ? 'err' : '');
        else if (cur()) addSystem(cur(), m.trailing, /fail|invalid|error/i.test(m.trailing) ? 'err' : '');
      }
      break;
    default:
  }
}

/* ---------- Channels & sidebar ---------- */
const saveChannels = () => api.setConfig({ channels: [...S.channels.keys()], profileId: S.user ? S.user.id : null });
let listQueued = false;
function scheduleList() { if (!listQueued) { listQueued = true; requestAnimationFrame(() => { listQueued = false; renderList(); }); } }
function renderList() {
  if (S.reordering) return;
  const ul = $('#chlist');
  ul.replaceChildren();
  for (const ch of S.channels.values()) {
    const li = el('li', (ch.name === S.active ? 'sel' : '') + (ch.mention && ch.name !== S.active ? ' ping' : ''));
    if (ch.live) { const lv = el('span', 'liv'); lv.title = 'Live'; li.append(lv); }
    li.append(el('span', 'nm', ch.name));
    if (ch.mention) li.append(el('span', 'dot m'));
    if (li.classList.contains('ping')) li.style.animationDelay = -(performance.now() % 1400) + 'ms';
    const x = el('button', 'x', '×'); x.type = 'button'; x.title = 'Kanal entfernen';
    x.addEventListener('click', (e) => { e.stopPropagation(); removeChannel(ch.name); });
    li.append(x);
    li.dataset.name = ch.name;
    li.addEventListener('click', () => { if (!S.suppressClick) selectChannel(ch.name); });
    li.addEventListener('pointerdown', (e) => startReorder(e, li));
    ul.append(li);
  }
  const sel = ul.querySelector('li.sel');
  if (sel) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  requestAnimationFrame(updateChev);
}
const horiz = () => S.prefs.docks.channels.edge === 'top' || S.prefs.docks.channels.edge === 'bottom';
function updateChev() {
  const ul = $('#chlist'), h = horiz();
  const pos = h ? ul.scrollLeft : ul.scrollTop, size = h ? ul.clientWidth : ul.clientHeight, total = h ? ul.scrollWidth : ul.scrollHeight;
  const over = total > size + 1;
  $('#chwrap .prev').hidden = !(over && pos > 1);
  $('#chwrap .next').hidden = !(over && pos + size < total - 1);
}
function bindChev() {
  const ul = $('#chlist');
  const step = (dir) => ul.scrollBy({ [horiz() ? 'left' : 'top']: dir * (horiz() ? ul.clientWidth : ul.clientHeight) * 0.6, behavior: 'smooth' });
  $('#chwrap .prev').onclick = () => step(-1);
  $('#chwrap .next').onclick = () => step(1);
  ul.addEventListener('scroll', updateChev, { passive: true });
  ul.addEventListener('wheel', (e) => {
    if (horiz() && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { ul.scrollLeft += e.deltaY; e.preventDefault(); }
  }, { passive: false });
  new ResizeObserver(updateChev).observe(ul);
  window.addEventListener('resize', updateChev);
}
function addChannel(name, persist = true, select = true) {
  name = name.trim().replace(/^#/, '').toLowerCase();
  if (!/^[a-z0-9_]{3,25}$/.test(name)) return false;
  if (S.channels.has(name)) { if (select) selectChannel(name); return true; }
  const box = el('div', 'msgs');
  box.hidden = true;
  $('#stage').append(box);
  const ch = { name, id: null, box, emotes: new Map(), badges: new Map(), room: {}, me: {}, chatters: new Set(), unread: 0, mention: false, stick: true };
  box.addEventListener('scroll', () => {
    ch.stick = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    if (ch.stick && S.active === ch.name) $('#jump').hidden = true;
  });
  S.channels.set(name, ch);
  if (S.ws && S.ws.readyState === 1 && S.joined) S.ws.send('JOIN #' + name);
  if (persist) saveChannels();
  if (select) selectChannel(name); else renderList();
  return true;
}
function removeChannel(name) {
  const ch = S.channels.get(name);
  if (!ch) return;
  if (S.ws && S.ws.readyState === 1) S.ws.send('PART #' + name);
  ch.box.remove();
  S.channels.delete(name);
  saveChannels();
  if (S.active === name) selectChannel([...S.channels.keys()][0] || null); else renderList();
}
function selectChannel(name) {
  S.active = name;
  for (const ch of S.channels.values()) ch.box.hidden = ch.name !== name;
  const ch = cur();
  if (ch) { ch.unread = 0; ch.mention = false; }
  $('#empty').hidden = !!ch;
  $('#chname').textContent = ch ? ch.name : '';
  $('#input').disabled = !ch;
  updateInputState();
  $('#jump').hidden = true;
  hideSuggest();
  renderList();
  updateToolbar();
  renderReplyBar();
  renderInfo();
  renderPin();
  applyPD();
  syncPlayer();
  if (ch) refreshPin(ch);
  if (ch && Date.now() - (ch.infoAt || 0) > 30000) refreshInfo(ch);
  if (ch) { if (ch.stick) ch.box.scrollTop = ch.box.scrollHeight; $('#input').focus(); }
}
function updateToolbar() {
  const ch = cur();
  const r = (ch && ch.room) || {};
  $('#modbar').hidden = !(ch && ch.me.mod && S.prefs.modbar !== false);
  $('#dockMod').hidden = $('#modbar').hidden;
  applyCorner();
  $('#bSlow').classList.toggle('on', Number(r.slow) > 0);
  $('#bSubs').classList.toggle('on', r['subs-only'] === '1');
  $('#bEmote').classList.toggle('on', r['emote-only'] === '1');
  $('#bFollow').classList.toggle('on', r['followers-only'] !== undefined && r['followers-only'] !== '-1');
}

/* ---------- User menu ---------- */
function closeCard() {
  const card = $('#usercard');
  if (card.hidden) return;
  card.hidden = true;
  S.card = null;
  const ch = cur();
  if (ch) { ch.stick = true; ch.box.scrollTop = ch.box.scrollHeight; }
  $('#jump').hidden = true;
}
function closeMenu() { $('#menu').hidden = true; closeCard(); }
async function getPin(ch) {
  const j = await helix('GET', '/chat/pins', base(ch));
  return (j.data && j.data[0]) || null;
}
async function refreshPin(ch) {
  if (!S.user || !ch.id || !ch.me || !ch.me.mod) {
    if (ch.pin) { ch.pin = null; if (S.active === ch.name) renderPin(); }
    return;
  }
  try { ch.pin = await getPin(ch); } catch { return; }
  if (S.active === ch.name) renderPin();
}
function renderPin() {
  const ch = cur(), bar = $('#pinbar');
  const pin = ch && ch.pin;
  if (!pin || (pin.ends_at && Date.parse(pin.ends_at) <= Date.now())) { bar.hidden = true; return; }
  bar.querySelector('.pin-who').textContent = (pin.sender_user_name || pin.sender_user_login || '') + ':';
  const body = bar.querySelector('.pin-body');
  body.replaceChildren();
  for (const f of (pin.message && pin.message.fragments) || []) {
    if (f.type === 'emote' && f.emote && f.emote.id) {
      body.append(makeEmote('https://static-cdn.jtvnw.net/emoticons/v2/' + encodeURIComponent(f.emote.id) + '/default/dark/2.0', f.text || '', false, twAlts(f.emote.id)));
    } else body.append(buildContent(ch, f.text || '', ''));
  }
  if (!body.firstChild) body.append(buildContent(ch, (pin.message && pin.message.text) || '', ''));
  bar.querySelector('.pin-until').textContent = pin.ends_at ? 'bis ' + new Date(pin.ends_at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : 'bis Stream-Ende';
  bar.title = 'Angepinnt von ' + (pin.pinned_by_user_name || pin.pinned_by_user_login || '?') + ': ' + ((pin.message && pin.message.text) || '');
  bar.hidden = false;
}
function pinMessage(ch, id) {
  return mod.run(ch, async () => {
    await helix('PUT', '/chat/pins', { ...base(ch), message_id: id });
    addSystem(ch, 'Nachricht angepinnt.');
    await refreshPin(ch);
  });
}
function openMsgMenu(e, row, text, ch) {
  e.preventDefault(); e.stopPropagation();
  $('#usercard').hidden = true;
  const menu = $('#menu');
  menu.replaceChildren(el('div', 'h', 'Nachricht'));
  const add = (t, f) => { const b = el('button', null, t); b.type = 'button'; b.addEventListener('click', () => { closeMenu(); f(); }); menu.append(b); };
  add('Nachricht kopieren', () => api.copy(text));
  if (ch && ch.me.mod && row.dataset.id) add('Nachricht anpinnen', () => pinMessage(ch, row.dataset.id));
  add('Rohdaten kopieren (Fehlersuche)', () => api.copy(row._raw || '(lokal erzeugte Nachricht, keine Rohdaten)'));
  menu.hidden = false;
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.min(e.clientX, innerWidth - w - 8) + 'px';
  menu.style.top = Math.min(e.clientY, innerHeight - h - 8) + 'px';
}
function openUserMenu(e, ch, m) {
  e.stopPropagation();
  const menu = $('#menu');
  menu.replaceChildren(el('div', 'h', m.name));
  const add = (t, f, danger) => {
    const b = el('button', danger ? 'danger' : null, t); b.type = 'button';
    b.addEventListener('click', () => { closeMenu(); f(); });
    menu.append(b);
  };
  add('@ erwähnen', () => { const i = $('#input'); i.value += (i.value && !i.value.endsWith(' ') ? ' ' : '') + '@' + m.login + ' '; i.focus(); });
  add('Auf Twitch öffnen', () => api.openExternal('https://www.twitch.tv/' + encodeURIComponent(m.login)));
  if (ch.me.mod && m.uid && (!S.user || m.login !== S.user.login)) {
    menu.append(document.createElement('hr'));
    [['1 Minute', 60], ['10 Minuten', 600], ['1 Stunde', 3600], ['1 Tag', 86400]].forEach(([t, s]) => add('Timeout: ' + t, () => mod.timeout(ch, m.uid, s)));
    menu.append(document.createElement('hr'));
    add('Bannen', () => mod.ban(ch, m.uid), true);
    add('Entbannen', () => mod.unban(ch, m.uid));
    if (m.id) add('Nachricht löschen', () => mod.del(ch, m.id));
  } else if (ch.me.mod && m.id && S.user && m.login === S.user.login) {
    menu.append(document.createElement('hr'));
    add('Eigene Nachricht löschen', () => mod.del(ch, m.id));
  }
  menu.hidden = false;
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.min(e.clientX, innerWidth - w - 8) + 'px';
  menu.style.top = Math.min(e.clientY, innerHeight - h - 8) + 'px';
}

/* ---------- Input + autocomplete ---------- */
let sg = { items: [], i: 0, start: 0, len: 0, orig: '' };
function hideSuggest() { sg.items = []; $('#suggest').hidden = true; }
function applySuggest() {
  const inp = $('#input'), it = sg.items[sg.i], v = inp.value;
  if (!it) return;
  const ins = it.text + ' ';
  inp.value = v.slice(0, sg.start) + ins + v.slice(sg.start + sg.len);
  sg.len = ins.length;
  const c = sg.start + ins.length;
  inp.setSelectionRange(c, c);
}
function cancelSuggest() {
  const inp = $('#input'), v = inp.value;
  inp.value = v.slice(0, sg.start) + sg.orig + v.slice(sg.start + sg.len);
  const c = sg.start + sg.orig.length;
  inp.setSelectionRange(c, c);
  hideSuggest();
}
function renderSuggest() {
  const box = $('#suggest');
  box.replaceChildren();
  sg.items.forEach((it, idx) => {
    const d = el('div', idx === sg.i ? 'sel' : '');
    if (it.url) { const i = el('img'); i.src = it.url; i.alt = ''; d.append(i); }
    d.append(el('span', null, it.text));
    d.addEventListener('mousedown', (e) => { e.preventDefault(); sg.i = idx; applySuggest(); hideSuggest(); $('#input').focus(); });
    box.append(d);
  });
  box.hidden = false;
  const sel = box.querySelector('.sel');
  if (sel) sel.scrollIntoView({ block: 'nearest' });
}
function openSuggest() {
  const inp = $('#input'), ch = cur();
  if (!ch) return false;
  const pos = inp.selectionStart;
  const m = /(\S+)$/.exec(inp.value.slice(0, pos));
  if (!m) return false;
  const w = m[1], p = w.toLowerCase().replace(/^@/, '');
  if (!p) return false;
  let list;
  if (w[0] === '@') {
    list = [...ch.chatters].filter((n) => n.startsWith(p)).slice(0, 12).map((n) => ({ text: '@' + n }));
  } else {
    const all = [...ch.emotes.values(), ...[...(ch.extra || new Map()).values()].filter((e) => extraEmote(ch.extra, e.name)), ...S.globalEmotes.values(), ...[...S.extraGlobal.values()].filter((e) => extraEmote(S.extraGlobal, e.name))];
    const starts = all.filter((e) => e.name.toLowerCase().startsWith(p));
    const inc = all.filter((e) => !e.name.toLowerCase().startsWith(p) && e.name.toLowerCase().includes(p));
    list = [...starts, ...inc].slice(0, 12).map((e) => ({ text: e.name, url: e.url }));
    if (list.length < 12) {
      const names = [...ch.chatters].filter((n) => n.startsWith(p)).slice(0, 12 - list.length).map((n) => ({ text: n }));
      list = list.concat(names);
    }
  }
  if (!list.length) return false;
  sg = { items: list, i: 0, start: pos - w.length, len: w.length, orig: w };
  applySuggest();
  renderSuggest();
  return true;
}
function moveSuggest(d) {
  sg.i = (sg.i + d + sg.items.length) % sg.items.length;
  applySuggest();
  renderSuggest();
}
async function send() {
  const inp = $('#input'), ch = cur(), text = inp.value.trim();
  if (!ch || !text) return;
  inp.value = '';
  hideSuggest();
  S.sent.push(text); S.sent = S.sent.slice(-50); S.sentIdx = S.sent.length;
  if (text[0] === '/' && !/^\/me\s/i.test(text)) return runCommand(ch, text);
  if (!S.user) return addSystem(ch, 'Zum Schreiben bitte anmelden.', 'err');
  if (!S.ws || S.ws.readyState !== 1) return addSystem(ch, 'Keine Verbindung zum Chat.', 'err');
  const rt = ch.replyTo;
  let body = /^\/me\s/i.test(text) ? '\x01ACTION ' + text.slice(4) + '\x01' : text;
  S.ws.send((rt ? `@reply-parent-msg-id=${rt.id} ` : '') + `PRIVMSG #${ch.name} :${body}`);
  addMessage(ch, {
    login: S.user.login, name: S.user.login, color: ch.me.color, badges: ch.me.badges, text: body, ts: Date.now(), self: true, srcRoom: isShared(ch) ? ch.id : null,
    reply: rt ? { id: rt.id, login: rt.login, name: rt.name, body: rt.text } : null
  });
  ch.replyTo = null;
  renderReplyBar();
}

/* ---------- Wire up UI ---------- */
function bindFrontBar() {
  $('#stage').addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.mbar .mb');
    if (!b) return;
    e.stopPropagation();
    const row = b.closest('.msg'), ch = cur();
    if (!row || !ch) return;
    const uid = row.dataset.uid, id = row.dataset.id, a = b.dataset.a;
    if (a === 'del' && id) mod.del(ch, id);
    else if (a === 'to' && uid) mod.timeout(ch, uid, Number(b.dataset.s), b.dataset.s === '300' ? 'Spam' : '');
    else if (a === 'ban' && uid) mod.ban(ch, uid);
  });
}
function bindEmotePop() {
  const pop = $('#emotePop'), big = pop.querySelector('img');
  const hide = () => { pop.hidden = true; };
  document.addEventListener('mouseover', (e) => {
    const img = e.target.closest && e.target.closest('img.emote');
    if (!img) return;
    big.onerror = () => { big.onerror = null; big.src = img.src; };
    big.src = img.dataset.big || img.src;
    pop.querySelector('.ep-name').textContent = img.dataset.name || img.alt || '';
    pop.querySelector('.ep-src').textContent = img.dataset.prov ? img.dataset.prov + '-Emote' : '';
    pop.hidden = false;
    const r = img.getBoundingClientRect(), w = pop.offsetWidth || 150, h = pop.offsetHeight || 160;
    let top = r.top - h - 8;
    if (top < 8) top = r.bottom + 8;
    pop.style.left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8)) + 'px';
    pop.style.top = Math.max(8, Math.min(top, innerHeight - h - 8)) + 'px';
  });
  document.addEventListener('mouseout', (e) => { if (e.target.closest && e.target.closest('img.emote')) hide(); });
  document.addEventListener('scroll', hide, true);
  window.addEventListener('blur', hide);
}
function bindUI() {
  bindEmotePop();
  bindFrontBar();
  $('#pinX').addEventListener('click', () => { const ch = cur(); if (ch) runCommand(ch, '/unpin'); });
  $('#wMin').onclick = () => api.minimize();
  $('#wMax').onclick = () => api.maximize();
  api.onMaxState((v) => $('#winctl').classList.toggle('max', v));
  api.isMaximized().then((v) => $('#winctl').classList.toggle('max', v));
  const addIn = $('#addch');
  const hideAdd = () => { addIn.hidden = true; addIn.value = ''; };
  $('#addBtn').onclick = () => { if (addIn.hidden) { addIn.hidden = false; addIn.focus(); } else hideAdd(); };
  $('#addform').addEventListener('submit', (e) => {
    e.preventDefault();
    if (addChannel(addIn.value)) hideAdd(); else addIn.select();
  });
  addIn.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); hideAdd(); } });
  addIn.addEventListener('blur', () => setTimeout(() => { if (!addIn.value) addIn.hidden = true; }, 150));
  $('#reloadBtn').onclick = reloadActive;
  $('#accBtn').onclick = openLogin;
  $('#wClose').onclick = () => api.close();
  $('#loginLater').onclick = () => { $('#overlay').hidden = true; };
  $('#loginGo').onclick = doLogin;
  $('#jump').onclick = () => { const ch = cur(); if (ch) { ch.box.scrollTop = ch.box.scrollHeight; ch.stick = true; } $('#jump').hidden = true; };
  document.addEventListener('click', closeMenu);
  $('#usercard').addEventListener('click', (e) => e.stopPropagation());
  $('#usercard').addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); hideSuggest(); } });

  const toggle = (btn, fn) => $(btn).addEventListener('click', () => { const ch = cur(); if (ch) fn(ch, ch.room); });
  toggle('#bSlow', (ch, r) => mod.settings(ch, Number(r.slow) > 0 ? { slow_mode: false } : { slow_mode: true, slow_mode_wait_time: 30 }));
  toggle('#bSubs', (ch, r) => mod.settings(ch, { subscriber_mode: r['subs-only'] !== '1' }));
  toggle('#bEmote', (ch, r) => mod.settings(ch, { emote_mode: r['emote-only'] !== '1' }));
  toggle('#bFollow', (ch, r) => mod.settings(ch, r['followers-only'] !== undefined && r['followers-only'] !== '-1' ? { follower_mode: false } : { follower_mode: true, follower_mode_duration: 0 }));
  toggle('#bClear', (ch) => { if (confirm('Den Chat von ' + ch.name + ' für alle leeren?')) mod.del(ch); });

  const inp = $('#input');
  inp.addEventListener('input', hideSuggest);
  $('#replyCancel').onclick = () => { const ch = cur(); if (ch) { ch.replyTo = null; renderReplyBar(); inp.focus(); } };
  inp.addEventListener('keydown', (e) => {
    const open = sg.items.length > 0 && !$('#suggest').hidden;
    if (e.key === 'Tab') {
      if (open) { e.preventDefault(); moveSuggest(e.shiftKey ? -1 : 1); }
      else if (!e.shiftKey && openSuggest()) e.preventDefault();
      return;
    }
    if (open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); moveSuggest(e.key === 'ArrowDown' ? 1 : -1); return; }
      if (e.key === 'Escape') { e.preventDefault(); cancelSuggest(); return; }
      if (e.key === 'Enter') hideSuggest();
    }
    if (e.key === 'Escape') { const ch = cur(); if (ch && ch.replyTo) { ch.replyTo = null; renderReplyBar(); } return; }
    if (e.key === 'Enter') { e.preventDefault(); send(); }
    else if (e.key === 'ArrowUp' && S.sent.length) { e.preventDefault(); S.sentIdx = Math.max(0, S.sentIdx - 1); inp.value = S.sent[S.sentIdx] || ''; }
    else if (e.key === 'ArrowDown' && S.sent.length) { e.preventDefault(); S.sentIdx = Math.min(S.sent.length, S.sentIdx + 1); inp.value = S.sent[S.sentIdx] || ''; }
  });
}

/* ---------- Preferences, docks, settings ---------- */
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function buildMention() {
  const names = [...new Set([...(S.user ? [S.user.login] : []), ...S.prefs.aliases])].filter(Boolean);
  S.mentionRe = names.length
    ? new RegExp('(?<![\\p{L}\\p{N}_])@?(?:' + names.map(esc).join('|') + ')(?![\\p{L}\\p{N}_])', 'iu')
    : null;
  S.selfRe = S.user
    ? new RegExp('(?<![\\p{L}\\p{N}_])@?' + esc(S.user.login) + '(?![\\p{L}\\p{N}_])', 'iu')
    : null;
}
const savePrefs = () => api.setConfig({ prefs: S.prefs, profileId: S.user ? S.user.id : null });
function recolor() {
  document.querySelectorAll('.name').forEach((b) => { clearPaint(b); applyPaint(b); });
}
const REG = { left: '#regLeft', right: '#regRight', top: '#regTop', bottom: '#regBottom' };
function placeDock(el, edge) {
  const reg = $(REG[edge]);
  if (el.parentElement !== reg) { if (edge === 'left' || edge === 'top') reg.prepend(el); else reg.append(el); }
  el.dataset.edge = edge;
  el.dataset.orient = (edge === 'left' || edge === 'right') ? 'v' : 'h';
}
function applyCorner() {
  document.querySelectorAll('.corner-h,.corner-v').forEach((e) => e.classList.remove('corner-h', 'corner-v'));
  const top = [...$('#regTop').children].find((e) => !e.hidden);
  const right = [...$('#regRight').children].reverse().find((e) => !e.hidden);
  if (top) top.classList.add('corner-h');
  else if (right) right.classList.add('corner-v');
  else $('#chhead').classList.add('corner-h');
}
function applyDocks() {
  const D = S.prefs.docks;
  for (const [name, id] of [['channels', '#dockChannels'], ['account', '#dockAccount']]) {
    const el = $(id), d = D[name];
    if (name === 'account' && d.edge === 'composer') {
      const row = $('#inputRow');
      if (el.parentElement !== row) row.append(el);
      el.dataset.edge = 'composer'; el.dataset.orient = 'h';
      el.style.width = ''; el.style.height = '';
      delete el.dataset.narrow;
      continue;
    }
    placeDock(el, d.edge);
    const vert = el.dataset.orient === 'v';
    el.style.width = vert ? d.w + 'px' : '';
    el.style.height = vert ? '' : d.h + 'px';
    if (vert && d.w < 160) el.dataset.narrow = ''; else delete el.dataset.narrow;
  }
  const m = D.mod, mb = $('#modbar'), dm = $('#dockMod');
  document.documentElement.style.setProperty('--modScale', m.scale);
  if (m.edge === 'head') { $('#chhead').append(mb); $('#dockStore').append(dm); }
  else if (m.edge === 'foot') { $('#composer').prepend(mb); $('#dockStore').append(dm); }
  else { dm.append(mb); placeDock(dm, m.edge); }
  mb.classList.toggle('foot', m.edge === 'foot');
  mb.classList.toggle('vert', m.edge === 'left' || m.edge === 'right');
  dm.hidden = mb.hidden;
  applyCorner();
  requestAnimationFrame(updateChev);
}

/* ---------- Mod-Docks unter dem Player (AutoMod, Aktivitaet, Mod-Aktionen) ---------- */
const PD = ['actions', 'activity', 'automod'];
const PD_DEF = { on: { automod: true, activity: true, actions: true, side: true }, w: { automod: 1, activity: 1, actions: 1 }, h: 178 };

/* kleine Linien-Symbole fuer die Mod-Docks (Feather-Stil) */
/* Pixel-Icons (icons.js); Namen der alten Linien-Symbole werden auf das Pixel-Set abgebildet */
const IC_MAP = {
  shield: 'shield', shieldok: 'shield', list: 'chat', zap: 'bolt', clock: 'clock', trash: 'trash', ban: 'ban', check: 'check', alert: 'bolt',
  sliders: 'gear', heart: 'heart', star: 'star', gift: 'gift', users: 'users', diamond: 'star', megaphone: 'bolt', award: 'gift', xbox: 'x', ghost: 'ghost'
};
function icon(name, cls) {
  const s = el('span', 'ic' + (cls ? ' ' + cls : ''));
  s.innerHTML = pxSvg(IC_MAP[name] || name, 14);
  return s;
}
const ACTION_ICON = {
  ban: ['ban', 'bad'], timeout: ['clock', 'warn'], unban: ['check', 'good'], untimeout: ['check', 'good'], delete: ['trash', ''],
  sus: ['eye', 'warn'], warn: ['alert', 'warn'], warnack: ['check', 'good'], vip: ['diamond', ''], unvip: ['diamond', ''], mod: ['shield', ''], unmod: ['shield', ''],
  raid: ['users', 'good'], unraid: ['users', ''], clear: ['xbox', 'bad'], approve_unban_request: ['check', 'good'], deny_unban_request: ['ban', 'bad'],
  add_blocked_term: ['shield', ''], remove_blocked_term: ['shield', ''], add_permitted_term: ['shield', ''], remove_permitted_term: ['shield', '']
};
const ACT_ICON = { shout: 'megaphone', reward: 'award', follow: 'heart', sub: 'star', gift: 'gift', raid: 'users', cheer: 'diamond', pinata: 'gift', hype: 'zap', charity: 'heart', goal: 'star', poll: 'list', pred: 'star', stream: 'zap', streak: 'zap', event: 'zap' };
const feedOf = (ch) => ch.feed || (ch.feed = { automod: new Map(), activity: [], actions: [], err: {} });
function pushFeed(ch, kind, item) {
  const a = feedOf(ch)[kind];
  a.unshift({ ts: Date.now(), ...item });
  if (a.length > 200) a.length = 200;
  if (S.active === ch.name) renderPD(kind);
}
const pdShown = () => S.prefs.viewMode === 'player' && [...PD, 'side'].some((k) => S.prefs.pdOn[k]) && !!S.user && !!cur() && !!cur().me && !!cur().me.mod;
const fmtSecs = (s) => { s = Math.max(1, Math.round(s)); return s < 60 || s % 60 ? s + ' Sek' : fmtDur(s); };

const planName = (p) => ({ Prime: 'Prime', '1000': 'Tier 1', '2000': 'Tier 2', '3000': 'Tier 3' }[p] || '');
/* Verschenkte Subs: eine Meldung je Verschenk-Aktion statt eine pro Empfaenger */
function giftFeed(ch, m) {
  const t = m.tags, id = t['msg-id'];
  const anon = !t.login || t.login === 'ananonymousgifter';
  const who = anon ? 'Anonym' : (t['display-name'] || t.login);
  const key = t['msg-param-origin-id'] || (who + ':' + Math.floor(Date.now() / 15000));
  const groups = ch.giftGroups || (ch.giftGroups = new Map());
  let g = groups.get(key);
  const plan = planName(t['msg-param-sub-plan']);
  const build = (x) => {
    const n = x.count;
    let txt = n === 1 && x.to ? `${x.who} hat ${x.to} ${x.plan ? 'einen ' + x.plan + '-Sub' : 'einen Sub'} geschenkt.`
      : `${x.who} hat ${n} ${x.plan ? x.plan + '-' : ''}${n === 1 ? 'Sub' : 'Subs'} verschenkt.`;
    if (x.total) txt += ` (insgesamt ${x.total})`;
    return txt;
  };
  if (id === 'submysterygift') {
    const n = Number(t['msg-param-mass-gift-count']) || 1;
    const total = Number(t['msg-param-sender-count']) || 0;
    if (g) { g.count = Math.max(g.count, n); g.total = total || g.total; g.fixed = true; g.item.text = build(g); if (S.active === ch.name) renderPD('activity'); return; }
    g = { who, count: n, plan, total, fixed: true, item: { kind: 'gift', text: '' } };
    g.item.text = build(g); g.item.user = anon ? null : { login: t.login, name: who, uid: t['user-id'] || '' }; groups.set(key, g);
    pushFeed(ch, 'activity', g.item);
    g.item = feedOf(ch).activity[0];
  } else { // subgift
    const to = t['msg-param-recipient-display-name'] || t['msg-param-recipient-user-name'] || '';
    if (g) {
      if (!g.fixed) { g.count += 1; g.to = ''; g.item.text = build(g); if (S.active === ch.name) renderPD('activity'); }
      return;
    }
    g = { who, count: 1, plan, to, total: 0, fixed: false, item: { kind: 'gift', text: '' } };
    g.item.text = build(g); g.item.user = anon ? null : { login: t.login, name: who, uid: t['user-id'] || '' }; groups.set(key, g);
    pushFeed(ch, 'activity', g.item);
    g.item = feedOf(ch).activity[0];
  }
  if (groups.size > 60) groups.delete(groups.keys().next().value);
}
const NOTICE_SKIP = new Set(['announcement', 'ritual', 'sharedchatnotice', 'unraid', 'modiversary']);
function noticeFeed(ch, m) {
  const id = m.tags['msg-id'], text = m.tags['system-msg'];
  if (!text) return;
  let kind = null;
  if (['subgift', 'submysterygift'].includes(id)) { giftFeed(ch, m); return; }
  if (/pi[nñ]ata/i.test(id + ' ' + text)) kind = 'pinata';
  else if (['sub', 'resub', 'primepaidupgrade', 'extendsub'].includes(id)) kind = 'sub';
  else if (['giftpaidupgrade', 'anongiftpaidupgrade', 'communitypayforward', 'standardpayforward', 'rewardgift'].includes(id)) kind = 'gift';
  else if (id === 'raid') kind = 'raid';
  else if (id === 'bitsbadgetier') kind = 'cheer';
  else if (id === 'viewermilestone') kind = 'streak';
  else if (!NOTICE_SKIP.has(id)) kind = 'event';
  const t = m.tags, anon = !t.login || t.login === 'ananonymousgifter';
  if (kind) pushFeed(ch, 'activity', { kind, text, user: anon ? null : { login: t.login, name: t['display-name'] || t.login, uid: t['user-id'] || '' } });
}
function fmtModAction(e, ts) {
  let a = e.action || '';
  if (a.startsWith('shared_chat_')) a = a.slice(12);
  const o = e[a] || e['shared_chat_' + a] || {}, t = o.user_login || o.user_name || '';
  const why = o.reason ? ' (' + o.reason + ')' : '';
  switch (a) {
    case 'ban': return `bannte ${t}${why}`;
    case 'timeout': return `Timeout für ${t}${o.expires_at ? ' · ' + fmtSecs((Date.parse(o.expires_at) - (Date.parse(ts) || Date.now())) / 1000) : ''}${why}`;
    case 'unban': return `entbannte ${t}`;
    case 'untimeout': return `hob den Timeout von ${t} auf`;
    case 'delete': return `löschte Nachricht von ${t}: „${(o.message_body || '').slice(0, 120)}“`;
    case 'warn': return `verwarnte ${t}${why}`;
    case 'vip': return `machte ${t} zum VIP`;
    case 'unvip': return `entfernte VIP von ${t}`;
    case 'mod': return `machte ${t} zum Mod`;
    case 'unmod': return `entfernte Mod von ${t}`;
    case 'raid': return `startete Raid auf ${t}`;
    case 'unraid': return `brach den Raid auf ${t} ab`;
    case 'clear': return 'leerte den Chat';
    case 'slow': return `Langsamer Modus (${o.wait_time_seconds} s)`;
    case 'slowoff': return 'Langsamer Modus aus';
    case 'followers': return `Follower-Modus (${o.follow_duration_minutes || 0} Min)`;
    case 'followersoff': return 'Follower-Modus aus';
    case 'subscribers': return 'Nur-Abonnenten an';
    case 'subscribersoff': return 'Nur-Abonnenten aus';
    case 'emoteonly': return 'Nur-Emotes an';
    case 'emoteonlyoff': return 'Nur-Emotes aus';
    case 'uniquechat': return 'Eindeutiger Chat an';
    case 'uniquechatoff': return 'Eindeutiger Chat aus';
    case 'approve_unban_request': return `genehmigte Entbannungsantrag von ${(e.unban_request || {}).user_login || ''}`;
    case 'deny_unban_request': return `lehnte Entbannungsantrag von ${(e.unban_request || {}).user_login || ''} ab`;
    case 'add_blocked_term': case 'add_permitted_term': case 'remove_blocked_term': case 'remove_permitted_term': {
      const at = e.automod_terms || {}, words = (at.terms || []).join(', ');
      return (a.startsWith('add') ? 'fügte hinzu' : 'entfernte') + (a.includes('blocked') ? ' (gesperrt): ' : ' (erlaubt): ') + words;
    }
    default: return a ? 'führte „' + a + '“ aus' : 'Aktion';
  }
}

function pdRow(kind, it) {
  const row = el('div', 'pi');
  if (kind === 'automod' && it.status === 'pending') row.classList.add('new');
  if (kind === 'automod') row.append(icon('ghost', 'bad'));
  else if (kind === 'activity') row.append(icon(ACT_ICON[it.kind] || 'zap', 'k-' + it.kind));
  else { const ai = ACTION_ICON[it.act] || ['sliders', '']; row.append(icon(ai[0], ai[1])); }
  row.append(el('span', 't', fmtTime(it.ts)));
  if (kind === 'automod') {
    const who = el('span', 'who', it.name + ': ');
    who.title = 'Rechtsklick: Usercard';
    who.addEventListener('contextmenu', (e) => { const c = cur(); if (c) nameAction(S.prefs.ucRight, e, c, { name: it.name, login: it.login || it.name, uid: it.uid || '', color: '' }); });
    row.append(who, document.createTextNode(it.text));
    row.append(el('span', 'why', it.why));
    if (it.status === 'pending') {
      const b = el('div', 'btns');
      for (const [cls, label, action] of [['ok', 'Annehmen', 'ALLOW'], ['no', 'Ablehnen', 'DENY']]) {
        const x = el('button', cls, label); x.type = 'button';
        x.addEventListener('click', () => resolveAutomod(it, action));
        b.append(x);
      }
      row.append(b);
    } else {
      row.classList.add('done');
      row.append(el('span', 'why', { approved: 'Zugelassen', denied: 'Abgelehnt', expired: 'Abgelaufen' }[it.status] + (it.by ? ' von ' + it.by : '')));
    }
  } else if (kind === 'activity') {
    row.classList.add('k-' + it.kind);
    row.append(document.createTextNode(it.text));
  } else {
    row.append(el('span', 'who', it.mod + ' '), document.createTextNode(it.text));
    if (it.act === 'sus') row.classList.add('a-sus');
  }
  if (kind !== 'automod') {
    // Rechtsklick: Usercard. Auf dem Moderator-Namen der Moderator, sonst der betroffene User
    const card = (u, e) => { const c = cur(); if (c && u && u.login) nameAction(S.prefs.ucRight, e, c, { name: u.name || u.login, login: u.login, uid: u.uid || '', color: '' }); };
    if (it.user || it.modUser) {
      row.classList.add('hasuser');
      row.title = 'Rechtsklick: Usercard';
      row.addEventListener('contextmenu', (e) => {
        const onWho = e.target.closest && e.target.closest('.who');
        card(onWho && it.modUser ? it.modUser : (it.user || it.modUser), e);
      });
    }
  }
  return row;
}
function renderPD(kind) {
  if (!kind) { PD.forEach(renderPD); renderSide(); return; }
  const dock = $('#pd-' + kind), body = dock.querySelector('.pbody'), cnt = dock.querySelector('.cnt');
  const ch = cur();
  body.replaceChildren();
  cnt.textContent = ''; cnt.classList.remove('hot');
  if (!ch) return;
  const f = feedOf(ch);
  if (f.err[kind]) body.append(el('div', 'pnote err', f.err[kind]));
  else if (!ES.sid || ES.subbed !== subKey(ch)) body.append(el('div', 'pnote', 'Verbindung zu Twitch wird aufgebaut …'));
  let items = kind === 'automod' ? [...f.automod.values()].sort((a, b) => b.ts - a.ts) : f[kind];
  if (kind === 'automod') {
    const now = Date.now();
    items.forEach((i) => { if (i.status === 'pending' && now - i.ts > 180000) i.status = 'expired'; });
    items.sort((a, b) => (b.status === 'pending') - (a.status === 'pending') || b.ts - a.ts);
    const n = items.filter((i) => i.status === 'pending').length;
    cnt.textContent = n ? String(n) : '';
    cnt.classList.toggle('hot', n > 0);
  } else cnt.textContent = items.length ? String(items.length) : '';
  if (!items.length && !f.err[kind]) {
    body.append(el('div', 'pnote', { automod: 'Keine gehaltenen Nachrichten.', activity: 'Noch keine Aktivität seit dem Öffnen.', actions: 'Noch keine Mod-Aktionen seit dem Öffnen.' }[kind]));
  }
  const frag = document.createDocumentFragment();
  items.slice(0, 100).forEach((it) => frag.append(pdRow(kind, it)));
  body.append(frag);
}
async function resolveAutomod(it, action) {
  const ch = cur();
  try {
    await helix('POST', '/moderation/automod/message', null, { user_id: S.user.id, msg_id: it.id, action });
    it.status = action === 'ALLOW' ? 'approved' : 'denied';
    it.by = S.user.login;
    renderPD('automod');
  } catch (e) {
    if (ch) addSystem(ch, 'AutoMod: ' + e.message, 'err');
  }
}

/* ===== Seitenleiste neben AutoMod: Unban-Anfragen, Verdaechtige, Umfragen, Vorhersagen, Belohnungen ===== */
const SIDE = {
  unban: { title: 'Unban-Anfragen', ic: 'ban' },
  pred: { title: 'Vorhersagen', ic: 'star' },
  rew: { title: 'Kanalbelohnungen', ic: 'gift' }
};
const SIDE_KEYS = Object.keys(SIDE);
const sideOf = (ch) => ch.side || (ch.side = { unban: [], susp: [], poll: null, pred: null, rew: [], loaded: {}, err: {}, busy: {} });
const sideStatus = (v) => String(v || '').toUpperCase();
const normPoll = (e, end) => ({
  id: e.id, title: e.title, status: end ? sideStatus(e.status) : (e.status ? sideStatus(e.status) : 'ACTIVE'),
  choices: (e.choices || []).map((c) => ({ id: c.id, title: c.title, votes: c.votes != null ? c.votes : (c.channel_points_votes || 0) + (c.bits_votes || 0) })),
  endsAt: e.ends_at ? Date.parse(e.ends_at) : (e.started_at && e.duration ? Date.parse(e.started_at) + e.duration * 1000 : 0)
});
const normPred = (e, status) => ({
  id: e.id, title: e.title, status: status || sideStatus(e.status) || 'ACTIVE', win: e.winning_outcome_id || null,
  outcomes: (e.outcomes || []).map((o) => ({ id: o.id, title: o.title, users: o.users || 0, points: o.channel_points || 0 })),
  locksAt: e.locks_at ? Date.parse(e.locks_at) : (e.created_at && e.prediction_window ? Date.parse(e.created_at) + e.prediction_window * 1000 : 0)
});
const normUnban = (e) => ({ id: e.id, uid: e.user_id, login: e.user_login, name: e.user_name || e.user_login, text: e.text || '', ts: Date.parse(e.created_at) || Date.now(), status: e.status || 'pending', by: e.moderator_login || e.moderator_user_login || '' });

async function sideLoad(key) {
  const ch = cur(); if (!ch || !S.user) return;
  const s = sideOf(ch);
  if (s.loaded[key]) return;
  s.loaded[key] = true;
  try {
    if (key === 'unban') {
      const j = await helix('GET', '/moderation/unban_requests', { broadcaster_id: ch.id, moderator_id: S.user.id, status: 'pending', first: 50 });
      const ids = new Set(s.unban.map((x) => x.id));
      for (const r of (j.data || [])) if (!ids.has(r.id)) s.unban.push(normUnban(r));
    } else if (key === 'poll') {
      const j = await helix('GET', '/polls', { broadcaster_id: ch.id, first: 1 });
      if (j.data && j.data[0] && !s.poll) s.poll = normPoll(j.data[0], true);
    } else if (key === 'pred') {
      const j = await helix('GET', '/predictions', { broadcaster_id: ch.id, first: 1 });
      if (j.data && j.data[0] && !s.pred) s.pred = normPred(j.data[0]);
    }
    delete s.err[key];
  } catch (e) { setTimeout(() => { s.loaded[key] = false; }, 30000); s.err[key] = /scope|permission|403|401/i.test(e.message) ? RELOGIN : e.message; }
  if (cur() === ch) renderSide();
}
/* Nachricht eines verdaechtigen Users: im Chat orange hinterlegen, ggf. selbst einfuegen */
function susMessage(ch, e, why) {
  const id = e.message.message_id, label = 'Verdächtiger User: ' + why;
  const ids = ch.susIds || (ch.susIds = new Map());
  ids.set(id, label);
  if (ids.size > 300) ids.delete(ids.keys().next().value);
  const mark = () => {
    for (const r of ch.box.querySelectorAll('.msg[data-id]')) if (r.dataset.id === id) { r.classList.add('sus'); r.title = label; return true; }
    return false;
  };
  if (mark()) return;
  setTimeout(() => {
    if (mark()) return;
    addMessage(ch, { id, uid: e.user_id, login: e.user_login, name: e.user_name || e.user_login, color: '', text: e.message.text || '', emotes: '', badges: '', ts: Date.now(), first: false, special: null, reply: null });
    (ch.susSynth || (ch.susSynth = new Set())).add(id); // spaeter eintreffende IRC-Kopie ignorieren
    const r = [...ch.box.querySelectorAll('.msg[data-id]')].find((x) => x.dataset.id === id);
    if (r) { r.classList.add('sus'); r.title = label; }
  }, 1500);
}
/* ---------- Verdaechtige Benutzeraktivitaet (Panel wie in Twitch, ueber der Chat-Spalte) ---------- */
S.susUI = { open: false, tab: 'RESTRICTED', filter: 'all', info: false, add: false, pop: null };
const SUS_FILTERS = [['all', 'Alle'], ['likely', 'Ban-Umgehung wahrscheinlich'], ['possible', 'Ban-Umgehung möglich'], ['shared', 'Gebannt in anderen Kanälen'], ['manual', 'Manuell markiert']];
const susLvlOf = (ch, x) => { const m = sideOf(ch).suspLvl || {}; return m[x.uid || x.login] || x.level; };
const susFilterOk = (x) => {
  const f = S.susUI.filter;
  return f === 'all' || (f === 'likely' && x.evas === 'likely') || (f === 'possible' && x.evas === 'possible')
    || (f === 'shared' && (x.tys || []).includes('bans_in_shared_channels')) || (f === 'manual' && (x.tys || []).includes('manual'));
};
function susEntries(ch, tab) {
  return sideOf(ch).susp.filter((x) => x.kind === 'msg' && (tab ? susLvlOf(ch, x) === tab : ['RESTRICTED', 'ACTIVE_MONITORING'].includes(susLvlOf(ch, x))) && susFilterOk(x));
}
function toggleSus(force) {
  S.susUI.open = force != null ? force : !S.susUI.open;
  S.susUI.pop = null;
  const ch = cur();
  if (S.susUI.open && ch) sideOf(ch).suspSeen = Date.now();
  renderSus(); renderSide();
}
async function susStatus(ch, x, status) {
  if (S.scopes && S.scopes.length && !S.scopes.includes('moderator:manage:suspicious_users')) { addSystem(ch, 'Dafür ist eine neue Berechtigung nötig: bitte einmal abmelden und neu anmelden.', 'err'); return; }
  await mod.run(ch, async () => {
    if (status === 'NONE') await helix('DELETE', '/moderation/suspicious_users', { ...base(ch), user_id: x.uid });
    else await helix('POST', '/moderation/suspicious_users', base(ch), { user_id: x.uid, status });
    (sideOf(ch).suspLvl || (sideOf(ch).suspLvl = {}))[x.uid || x.login] = status;
  });
  renderSus();
}
async function susAdd(ch, login, status) {
  login = String(login || '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_]{1,25}$/.test(login)) { addSystem(ch, 'Ungültiger Benutzername.', 'err'); return false; }
  let ok = false;
  await mod.run(ch, async () => {
    const u = await helix('GET', '/users', { login });
    const id = u.data && u.data[0] && u.data[0].id;
    if (!id) throw new Error('Benutzer nicht gefunden');
    await susStatus(ch, { uid: id, login }, status);
    (sideOf(ch).suspLvl || (sideOf(ch).suspLvl = {}))[id] = status;
    addSystem(ch, `${login} wird jetzt ${status === 'RESTRICTED' ? 'eingeschränkt' : 'beobachtet'}.`);
    ok = true;
  });
  return ok;
}
function susPop(anchor, items) {
  const pop = el('div', 'sp-pop');
  for (const [label, fn, on] of items) {
    const b = el('button', on ? 'on' : null, label); b.type = 'button';
    b.addEventListener('click', (e) => { e.stopPropagation(); S.susUI.pop = null; fn(); renderSus(); });
    pop.append(b);
  }
  anchor.append(pop);
}
function renderSus(fromSide) {
  const box = $('#susPanel'), ch = cur();
  const show = S.susUI.open && !!ch && pdShown();
  box.hidden = !show;
  if (!show) { if (S.susUI.open && !ch) S.susUI.open = false; return; }
  const sd = sideOf(ch);
  sd.suspSeen = Date.now();
  const sig = JSON.stringify([ch.name, S.susUI, sd.susp.length, sd.susp[0] && sd.susp[0].ts, sd.suspLvl]);
  if (fromSide === true && box._sig === sig) return; // nichts geaendert: Eingaben, Scrollposition und Menues behalten
  box._sig = sig;
  box.replaceChildren();
  const head = el('div', 'sp-head');
  head.append(el('b', null, 'Verdächtige Benutzeraktivität'));
  const mk = (cls, svg, title, fn) => { const b = el('button', cls); b.type = 'button'; b.title = title; b.innerHTML = svg; b.addEventListener('click', (e) => { e.stopPropagation(); fn(e); }); return b; };
  const bInfo = mk('sp-ic' + (S.susUI.info ? ' on' : ''), pxSvg('info', 16), 'Info', () => { S.susUI.info = !S.susUI.info; S.susUI.pop = null; renderSus(); });
  const fWrap = el('span', 'sp-wrap');
  const bFil = el('button', 'sp-txt' + (S.susUI.filter !== 'all' ? ' on' : ''), 'Filter'); bFil.type = 'button';
  bFil.addEventListener('click', (e) => { e.stopPropagation(); S.susUI.pop = S.susUI.pop === 'f' ? null : 'f'; renderSus(); });
  fWrap.append(bFil);
  if (S.susUI.pop === 'f') susPop(fWrap, SUS_FILTERS.map(([k, l]) => [l, () => { S.susUI.filter = k; }, S.susUI.filter === k]));
  const kWrap = el('span', 'sp-wrap');
  const bK = mk('sp-ic', pxSvg('dots', 16), 'Mehr', () => { S.susUI.pop = S.susUI.pop === 'k' ? null : 'k'; renderSus(); });
  kWrap.append(bK);
  if (S.susUI.pop === 'k') susPop(kWrap, [
    ['Nutzer manuell hinzufügen', () => { S.susUI.add = !S.susUI.add; }],
    ['Liste leeren', () => { sd.susp = []; }],
    ['Twitch-Popup öffnen', () => { if (window.api && window.api.openSide) window.api.openSide({ kind: 'susp', channel: ch.name }); }]
  ]);
  const bX = mk('sp-ic', pxSvg('x', 16), 'Schließen', () => toggleSus(false));
  head.append(bInfo, fWrap, kWrap, bX);
  box.append(head);
  if (S.susUI.info) box.append(el('div', 'sp-info', 'Twitch markiert Nutzer als verdächtig, zum Beispiel bei möglicher Ban-Umgehung oder Bans in anderen Kanälen. Nachrichten eingeschränkter Nutzer sehen nur du und deine Mods. Beobachtete Nutzer schreiben normal, ihre Nachrichten werden dir hier markiert. Die Liste zeigt Nachrichten ab dem Start des Programms.'));
  const nR = susEntries(ch, 'RESTRICTED').length, nM = susEntries(ch, 'ACTIVE_MONITORING').length;
  const tabs = el('div', 'sp-tabs');
  for (const [k, ic, label, n] of [['RESTRICTED', 'lock', 'Eingeschränkt', nR], ['ACTIVE_MONITORING', 'eye', 'Unter Beobachtung', nM]]) {
    const t = el('button', S.susUI.tab === k ? 'on' : null); t.type = 'button';
    t.innerHTML = pxSvg(ic, 14); t.append(document.createTextNode(` ${label} (${n})`));
    t.addEventListener('click', () => { S.susUI.tab = k; S.susUI.pop = null; renderSus(); });
    tabs.append(t);
  }
  box.append(tabs);
  if (S.susUI.add) {
    const f = el('form', 'sp-add');
    const inp = el('input'); inp.placeholder = 'Benutzername'; inp.maxLength = 26; inp.autocomplete = 'off'; inp.spellcheck = false;
    const sel = el('select');
    for (const [v, l] of [['ACTIVE_MONITORING', 'Beobachten'], ['RESTRICTED', 'Einschränken']]) { const o = el('option', null, l); o.value = v; sel.append(o); }
    const go = el('button', null, 'Hinzufügen'); go.type = 'submit';
    f.append(inp, sel, go);
    f.addEventListener('submit', async (e) => { e.preventDefault(); go.disabled = true; if (await susAdd(ch, inp.value, sel.value)) { S.susUI.add = false; renderSus(); } else go.disabled = false; });
    box.append(f);
    setTimeout(() => inp.focus(), 0);
  }
  const list = el('div', 'sp-list');
  const items = susEntries(ch, S.susUI.tab);
  if (!items.length) {
    const em = el('div', 'sp-empty');
    em.innerHTML = '<svg viewBox="0 0 200 72" width="200" height="72" aria-hidden="true"><rect x="2" y="12" width="196" height="48" rx="10" fill="var(--hover)"/><circle cx="34" cy="36" r="14" fill="var(--accent)" opacity=".85"/><rect x="58" y="24" width="52" height="8" rx="4" fill="var(--text)" opacity=".7"/><rect x="58" y="40" width="100" height="8" rx="4" fill="var(--line)"/><circle cx="168" cy="36" r="18" fill="none" stroke="var(--accent)" stroke-width="2"/><path d="M161 28v16M161 28h14l-3 5 3 5h-14" fill="none" stroke="var(--text)" stroke-width="2" stroke-linejoin="round"/></svg>';
    em.append(el('b', null, S.susUI.tab === 'RESTRICTED' ? 'Keine neuen Nachrichten von eingeschränkten Benutzern' : 'Keine neuen Nachrichten von beobachteten Benutzern'),
      el('p', null, 'Hier erscheinen Nachrichten verdächtiger Nutzer, damit diese einfacher beobachtet werden können. Du kannst auch manuell Nutzer hinzufügen, die du im Auge behalten willst.'));
    list.append(em);
  }
  for (const x of items) {
    const lvl = susLvlOf(ch, x);
    const it = el('div', 'sp-item ' + (lvl === 'RESTRICTED' ? 'r' : 'm'));
    const top = el('div', 'sp-top');
    const ico = el('span', 'sp-lv'); ico.innerHTML = pxSvg(lvl === 'RESTRICTED' ? 'lock' : 'eye', 14);
    const nm = el('button', 'sp-name', x.name); nm.type = 'button'; nm.title = 'Usercard öffnen';
    nm.addEventListener('click', (e) => openUserCard(e, ch, { name: x.name, login: x.login, uid: x.uid || '', color: '' }));
    top.append(ico, nm, el('span', 'sp-time', fmtTime(x.ts)));
    it.append(top);
    if (x.chips && x.chips.length) { const cw = el('div', 'sp-chips'); for (const c of x.chips) cw.append(el('span', 'sp-chip', c)); it.append(cw); }
    const msgEl = el('div', 'sp-msg'); msgEl.append(buildContent(ch, x.text || '', '')); it.append(msgEl);
    const act = el('div', 'sp-act');
    const ab = (label, title, fn, cls) => { const b = el('button', cls, label); b.type = 'button'; b.title = title; b.addEventListener('click', fn); act.append(b); return b; };
    if (lvl === 'RESTRICTED') ab('Beobachten', 'Nur beobachten statt einschränken', () => susStatus(ch, x, 'ACTIVE_MONITORING'));
    else ab('Einschränken', 'Nutzer einschränken', () => susStatus(ch, x, 'RESTRICTED'));
    ab('Entfernen', 'Verdächtig-Status entfernen', () => susStatus(ch, x, 'NONE'));
    if (x.mid) ab('Löschen', 'Nachricht löschen', () => mod.del(ch, x.mid), 'del');
    const sel = el('select', 'sp-to'); sel.title = 'Timeout-Dauer';
    for (const [sec, l] of [[600, '10 Min'], [60, '1 Min'], [3600, '1 Std'], [86400, '1 Tag'], [604800, '1 Woche'], [1209600, '2 Wochen']]) { const o = el('option', null, l); o.value = sec; sel.append(o); }
    act.append(sel);
    ab('Timeout', 'Timeout mit gewählter Dauer', () => mod.timeout(ch, x.uid, Number(sel.value), 'Verdächtiger User'), 'to');
    ab('Bann', 'Nutzer bannen', () => mod.ban(ch, x.uid, 'Verdächtiger User'), 'ban');
    it.append(act);
    list.append(it);
  }
  box.append(list);
}
function sideCount(key, ch) {
  const s = sideOf(ch);
  if (key === 'unban') return s.unban.filter((x) => x.status === 'pending').length;
  if (key === 'rew') return s.rew.filter((x) => x.status === 'UNFULFILLED').length;
  if (key === 'susp') return susEntries(ch).filter((x) => x.ts > (s.suspSeen || 0)).length;
  if (key === 'poll') return s.poll && s.poll.status === 'ACTIVE' ? 1 : 0;
  if (key === 'pred') return s.pred && ['ACTIVE', 'LOCKED'].includes(s.pred.status) ? 1 : 0;
  return 0;
}
/* Die Icons oeffnen das offizielle Twitch-Popup im Programm (eigenes Fenster) */
function renderSide() {
  const rail = $('#pdRail');
  if (!rail) return;
  const ch = cur();
  const on = pdShown() && S.prefs.pdOn.side !== false && !!ch;
  rail.hidden = !on;
  if (!on) { $('#susPanel').hidden = true; return; }
  renderSus(true);
  for (const k of ['unban', 'pred']) sideLoad(k);
  rail.replaceChildren();
  for (const k of SIDE_KEYS) {
    const b = el('button', 'rb');
    b.type = 'button'; b.title = SIDE[k].title + ' (Twitch-Popup)'; b.setAttribute('aria-label', SIDE[k].title);
    b.innerHTML = pxSvg(SIDE[k].ic, 18);
    const n = sideCount(k, ch);
    if (n) b.append(el('span', 'rn' + (k === 'unban' || k === 'rew' ? ' hot' : ''), String(Math.min(n, 99))));
    b.addEventListener('click', (ev) => { const c = cur(); if (!c) return; if (window.api && window.api.openSide) window.api.openSide({ kind: k, channel: c.name }); });
    rail.append(b);
  }
}

/* EventSub (WebSocket) - nur fuer den aktiven Kanal */
const ES = { ws: null, sid: null, ids: [], subbed: null, gen: 0, ka: null, retry: 0, timer: null };
const ES_TYPES = [
  { type: 'automod.message.hold', v: '2', dock: 'automod', scope: [['moderator:manage:automod']] },
  { type: 'automod.message.update', v: '2', dock: 'automod', scope: [['moderator:manage:automod']] },
  { type: 'channel.moderate', v: '2', dock: 'actions', scope: [
    ['moderator:read:blocked_terms', 'moderator:manage:blocked_terms'], ['moderator:read:chat_settings', 'moderator:manage:chat_settings'],
    ['moderator:read:unban_requests', 'moderator:manage:unban_requests'], ['moderator:read:banned_users', 'moderator:manage:banned_users'],
    ['moderator:read:chat_messages', 'moderator:manage:chat_messages'], ['moderator:read:warnings', 'moderator:manage:warnings'],
    ['moderator:read:moderators'], ['moderator:read:vips']] },
  { type: 'channel.warning.send', v: '1', dock: 'actions', scope: [['moderator:read:warnings', 'moderator:manage:warnings']] },
  { type: 'channel.warning.acknowledge', v: '1', dock: 'actions', scope: [['moderator:read:warnings', 'moderator:manage:warnings']] },
  { type: 'channel.unban_request.create', v: '1', dock: 'side', key: 'unban', scope: [['moderator:read:unban_requests', 'moderator:manage:unban_requests']] },
  { type: 'channel.unban_request.resolve', v: '1', dock: 'side', key: 'unban', scope: [['moderator:read:unban_requests', 'moderator:manage:unban_requests']] },
  { type: 'channel.suspicious_user.update', v: '1', dock: 'side', key: 'susp', scope: [['moderator:read:suspicious_users', 'moderator:manage:suspicious_users']] },
  { type: 'channel.suspicious_user.message', v: '1', dock: 'side', key: 'susp', scope: [['moderator:read:suspicious_users', 'moderator:manage:suspicious_users']] },
  { type: 'channel.prediction.begin', v: '1', dock: 'side', key: 'pred', cond: 'b', scope: [['channel:read:predictions', 'channel:manage:predictions']] },
  { type: 'channel.prediction.progress', v: '1', dock: 'side', key: 'pred', cond: 'b', scope: [['channel:read:predictions', 'channel:manage:predictions']] },
  { type: 'channel.prediction.lock', v: '1', dock: 'side', key: 'pred', cond: 'b', scope: [['channel:read:predictions', 'channel:manage:predictions']] },
  { type: 'channel.prediction.end', v: '1', dock: 'side', key: 'pred', cond: 'b', scope: [['channel:read:predictions', 'channel:manage:predictions']] },
  { type: 'channel.follow', v: '2', dock: 'activity', scope: [['moderator:read:followers']] },
  { type: 'channel.hype_train.begin', v: '2', dock: 'activity', soft: true, cond: 'b', scope: [['channel:read:hype_train']] },
  { type: 'channel.hype_train.end', v: '2', dock: 'activity', soft: true, cond: 'b', scope: [['channel:read:hype_train']] },
  { type: 'channel.charity_campaign.donate', v: '1', dock: 'activity', soft: true, cond: 'b', scope: [['channel:read:charity']] },
  { type: 'channel.goal.begin', v: '1', dock: 'activity', soft: true, cond: 'b', scope: [['channel:read:goals']] },
  { type: 'channel.goal.end', v: '1', dock: 'activity', soft: true, cond: 'b', scope: [['channel:read:goals']] },
  { type: 'channel.poll.begin', v: '1', dock: 'activity', soft: true, cond: 'b', scope: [['channel:read:polls', 'channel:manage:polls']] },
  { type: 'channel.poll.end', v: '1', dock: 'activity', soft: true, cond: 'b', scope: [['channel:read:polls', 'channel:manage:polls']] },
  { type: 'stream.online', v: '1', dock: 'activity', soft: true, cond: 'b', scope: [] },
  { type: 'stream.offline', v: '1', dock: 'activity', soft: true, cond: 'b', scope: [] },
  { type: 'channel.shoutout.create', v: '1', dock: 'chat', scope: [['moderator:read:shoutouts', 'moderator:manage:shoutouts']] },
  { type: 'channel.shoutout.receive', v: '1', dock: 'chat', scope: [['moderator:read:shoutouts', 'moderator:manage:shoutouts']] },
  { type: 'channel.channel_points_custom_reward_redemption.add', v: '1', dock: 'chat', scope: [['channel:read:redemptions', 'channel:manage:redemptions']] }
];
const RELOGIN = 'Berechtigung fehlt. Bitte in den Einstellungen abmelden und neu anmelden.';
const subKey = (ch) => ch.name + (pdShown() ? [...PD, 'side'].map((k) => (S.prefs.pdOn[k] ? 1 : 0)).join('') : 'x');
function esWanted() { const ch = cur(); return S.user && ch && ch.id && ch.me && ch.me.mod ? ch : null; }
function esSync() {
  const ch = esWanted();
  if (!ch) { esClose(); return; }
  if (ES.ws && !ES.sid && Date.now() - ES.connAt > 15000) esClose();
  if (!ES.ws) { esConnect(); return; }
  if (ES.sid && ES.subbed !== subKey(ch)) esSubscribe(ch);
}
function esClose() {
  clearTimeout(ES.timer); clearTimeout(ES.ka);
  const ws = ES.ws;
  ES.ws = null; ES.sid = null; ES.ids = []; ES.subbed = null; ES.gen++;
  if (ws) { try { ws.close(); } catch { /* ignore */ } }
}
function esKeep(sec) {
  clearTimeout(ES.ka);
  ES.ka = setTimeout(() => { const w = ES.ws; if (w) { try { w.close(); } catch { /* ignore */ } } }, ((sec || 10) + 8) * 1000);
}
function esConnect(url) {
  let ws;
  try { ws = new WebSocket(url || 'wss://eventsub.wss.twitch.tv/ws'); } catch { return; }
  const reconnect = !!url, old = ES.ws;
  if (!reconnect) ES.connAt = Date.now();
  if (!reconnect) ES.ws = ws;
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    const t = m.metadata && m.metadata.message_type, p = m.payload || {};
    if (t === 'session_welcome') {
      ES.kaSec = p.session.keepalive_timeout_seconds || 10;
      esKeep(ES.kaSec);
      if (reconnect) { ES.ws = ws; if (old) { try { old.close(); } catch { /* ignore */ } } return; }
      ES.sid = p.session.id; ES.retry = 0; ES.subbed = null; ES.ids = [];
      const ch = esWanted(); if (ch) esSubscribe(ch);
      renderPD();
    } else if (t === 'session_keepalive') esKeep(ES.kaSec);
    else if (t === 'session_reconnect') { esKeep(ES.kaSec); esConnect(p.session.reconnect_url); }
    else if (t === 'notification') { esKeep(ES.kaSec); esEvent(p.subscription.type, p.event || {}, m.metadata.message_timestamp); }
  };
  ws.onclose = () => {
    if (ES.ws !== ws) return;
    ES.ws = null; ES.sid = null; ES.ids = []; ES.subbed = null; clearTimeout(ES.ka);
    renderPD();
    if (!esWanted()) return;
    ES.retry = Math.min(ES.retry + 1, 6);
    ES.timer = setTimeout(esSync, Math.min(30000, 1500 * 2 ** ES.retry));
  };
  ws.onerror = () => { /* onclose uebernimmt */ };
}
async function esSubscribe(ch) {
  const gen = ++ES.gen, sid = ES.sid, old = ES.ids;
  ES.ids = []; ES.subbed = subKey(ch);
  await Promise.all(old.map((id) => helix('DELETE', '/eventsub/subscriptions', { id }).catch(() => {})));
  if (gen !== ES.gen) return;
  const f = feedOf(ch); f.err = {};
  for (const t of ES_TYPES) {
    const slot = t.dock === 'side' ? t.key : t.dock;
    if (t.dock === 'chat' ? (false) : !(pdShown() && S.prefs.pdOn[t.dock] !== false && S.prefs.pdOn[t.dock] !== undefined)) continue;
    if (S.scopes && S.scopes.length && !t.scope.every((anyOf) => anyOf.some((s) => S.scopes.includes(s)))) { if (t.dock !== 'chat' && !t.soft) f.err[slot] = RELOGIN; continue; }
    try {
      const r = await helix('POST', '/eventsub/subscriptions', null, {
        type: t.type, version: t.v,
        condition: t.cond === 'b' ? { broadcaster_user_id: ch.id } : { broadcaster_user_id: ch.id, moderator_user_id: S.user.id },
        transport: { method: 'websocket', session_id: sid }
      });
      const id = r && r.data && r.data[0] && r.data[0].id;
      if (id) { if (gen === ES.gen) ES.ids.push(id); else helix('DELETE', '/eventsub/subscriptions', { id }).catch(() => {}); }
    } catch (e) { if (t.dock !== 'chat' && !t.soft && !/already exists|409/i.test(e.message)) f.err[slot] = 'Nicht verfügbar: ' + e.message; }
    if (gen !== ES.gen) return;
  }
  if (S.active === ch.name) { renderPD(); }
}
/* Verwarnungen kommen sowohl als channel.moderate (warn) als auch als channel.warning.send: nur einmal anzeigen */
function warnSeen(ch, user) {
  const m = ch.warnSeen || (ch.warnSeen = new Map()), k = String(user || '').toLowerCase(), now = Date.now();
  const hit = m.get(k) && now - m.get(k) < 15000;
  if (!hit) m.set(k, now);
  if (m.size > 50) m.delete(m.keys().next().value);
  return hit;
}
function esEvent(type, e, ts) {
  const ch = S.channels.get((e.broadcaster_user_login || '').toLowerCase());
  if (!ch) return;
  if (type === 'automod.message.hold') {
    const lvl = e.automod && e.automod.level;
    const why = e.reason === 'automod' ? 'AutoMod: ' + (e.automod.category || '') + (lvl ? ' (Stufe ' + lvl + ')' : '')
      : e.reason === 'blocked_term' ? 'Gesperrter Begriff' : e.reason === 'blocked_link' ? 'Gesperrter Link' : 'Zur Prüfung gehalten';
    feedOf(ch).automod.set(e.message_id, {
      id: e.message_id, ts: Date.parse(e.held_at) || Date.now(), name: e.user_name || e.user_login, login: e.user_login, uid: e.user_id,
      text: (e.message && e.message.text) || '', why, status: 'pending'
    });
    if (S.active === ch.name) renderPD('automod');
  } else if (type === 'automod.message.update') {
    const it = feedOf(ch).automod.get(e.message_id);
    if (it) { it.status = e.status === 'approved' ? 'approved' : 'denied'; it.by = e.moderator_user_login; if (S.active === ch.name) renderPD('automod'); }
  } else if (type === 'channel.moderate') {
    const act = (e.action || '').replace(/^shared_chat_/, '');
    if (act === 'warn' && warnSeen(ch, (e.warn || {}).user_login || (e.warn || {}).user_name)) return;
    {
      const o = e[e.action] || e['shared_chat_' + e.action] || e[act] || {};
      pushFeed(ch, 'actions', { act, mod: e.moderator_user_name || e.moderator_user_login, modUser: { login: e.moderator_user_login, name: e.moderator_user_name, uid: e.moderator_user_id },
        user: o.user_login ? { login: o.user_login, name: o.user_name || o.user_login, uid: o.user_id || '' } : null, text: fmtModAction(e, ts) });
    }
  } else if (type === 'channel.warning.send') {
    if (warnSeen(ch, e.user_login || e.user_name)) return;
    const rules = (e.chat_rules_cited || []).length ? ' · Regeln: ' + e.chat_rules_cited.join(', ') : '';
    pushFeed(ch, 'actions', { act: 'warn', mod: e.moderator_user_name || e.moderator_user_login, modUser: { login: e.moderator_user_login, name: e.moderator_user_name, uid: e.moderator_user_id }, user: { login: e.user_login, name: e.user_name || e.user_login, uid: e.user_id || '' }, text: `verwarnte ${e.user_login || e.user_name}${e.reason ? ' (' + e.reason + ')' : ''}${rules}` });
  } else if (type === 'channel.warning.acknowledge') {
    pushFeed(ch, 'actions', { act: 'warnack', mod: e.user_name || e.user_login, modUser: { login: e.user_login, name: e.user_name, uid: e.user_id }, text: 'hat die Verwarnung bestätigt' });
  } else if (type === 'channel.shoutout.create') {
    const txt = `${e.moderator_user_name} hat einen Shoutout an ${e.to_broadcaster_user_name} gegeben${e.viewer_count != null ? ' (' + e.viewer_count + ' Zuschauer)' : ''}.`;
    addSystem(ch, txt, 'special shout');
    pushFeed(ch, 'activity', { kind: 'shout', text: txt });
  } else if (type === 'channel.shoutout.receive') {
    const txt = `${e.from_broadcaster_user_name} hat euch einen Shoutout gegeben${e.viewer_count != null ? ' (' + e.viewer_count + ' Zuschauer)' : ''}.`;
    addSystem(ch, txt, 'special shout');
    pushFeed(ch, 'activity', { kind: 'shout', text: txt });
  } else if (type === 'channel.channel_points_custom_reward_redemption.add') {
    const rw = e.reward || {};
    const txt = `${e.user_name} hat „${rw.title || 'Belohnung'}“ eingelöst (${rw.cost || 0} Punkte)${e.user_input ? ': ' + e.user_input : ''}`;
    addSystem(ch, txt, 'special reward');
    pushFeed(ch, 'activity', { kind: 'reward', text: txt, user: { login: e.user_login, name: e.user_name, uid: e.user_id } });
    const sd = sideOf(ch);
    sd.rew.unshift({ id: e.id, rewardId: rw.id, ts: Date.parse(e.redeemed_at) || Date.now(), name: e.user_name || e.user_login, title: rw.title || 'Belohnung', cost: rw.cost || 0, input: e.user_input || '', status: sideStatus(e.status) || 'UNFULFILLED' });
    if (sd.rew.length > 100) sd.rew.length = 100;
    if (S.active === ch.name) renderSide();
  } else if (type === 'channel.unban_request.create') {
    const s = sideOf(ch), it = normUnban(e);
    if (!s.unban.some((x) => x.id === it.id)) s.unban.unshift(it);
    pushFeed(ch, 'actions', { act: 'unban', mod: it.name, modUser: { login: it.login, name: it.name, uid: it.uid }, text: 'bittet um Entbannung: ' + (it.text || '(ohne Text)') });
    if (S.active === ch.name) renderSide();
  } else if (type === 'channel.unban_request.resolve') {
    const s = sideOf(ch), x = s.unban.find((r) => r.id === e.id);
    if (x) { x.status = e.status || 'denied'; x.by = e.moderator_user_login || ''; }
    if (S.active === ch.name) renderSide();
  } else if (type === 'channel.suspicious_user.update' || type === 'channel.suspicious_user.message') {
    const s = sideOf(ch), msg = type.endsWith('.message');
    const lvl = sideStatus(e.low_trust_status);
    const nShared = (e.shared_ban_channel_ids || []).length;
    const types = (e.types || []).map((x) => x === 'bans_in_shared_channels' && nShared ? `Gebannt in ${nShared} ${nShared === 1 ? 'Kanal' : 'Kanälen'}` : ({ manual: 'manuell markiert', ban_evader: 'Ban-Umgeher', bans_in_shared_channels: 'Bans in anderen Kanälen' }[x] || x));
    const ev2 = e.ban_evasion_evaluation && e.ban_evasion_evaluation !== 'unknown' ? ({ likely: 'wahrscheinlich Ban-Umgehung', possible: 'möglicherweise Ban-Umgehung' }[e.ban_evasion_evaluation] || '') : '';
    const status = ({ ACTIVE_MONITORING: 'Beobachtet', RESTRICTED: 'Eingeschränkt', NONE: 'Entfernt' }[lvl] || lvl);
    const why = [status].concat(types, ev2 ? [ev2] : []).filter(Boolean).join(' · ');
    (s.suspLvl || (s.suspLvl = {}))[e.user_id || e.user_login] = lvl;
    s.susp.unshift({
      ts: Date.now(), uid: e.user_id, login: e.user_login, name: e.user_name || e.user_login, level: lvl, why, text: msg && e.message ? e.message.text : '',
      kind: msg ? 'msg' : 'upd', mid: msg && e.message ? e.message.message_id : '', tys: e.types || [], evas: e.ban_evasion_evaluation || '', chips: types.concat(ev2 ? [ev2] : [])
    });
    if (s.susp.length > 300) s.susp.length = 300;
    if (msg && e.message && e.message.message_id) susMessage(ch, e, why);
    // auch in Mod Actions anzeigen
    { const u = { login: e.user_login, name: e.user_name || e.user_login, uid: e.user_id || '' };
      pushFeed(ch, 'actions', { act: 'sus', mod: u.name, modUser: u, user: u, text: msg ? `(${why}): „${((e.message && e.message.text) || '').slice(0, 200)}“` : 'Status geändert: ' + why }); }
    if (S.active === ch.name) renderSide();
  } else if (type.startsWith('channel.poll.')) {
    const s = sideOf(ch);
    s.poll = normPoll(e, type.endsWith('.end'));
    pushFeed(ch, 'activity', { kind: 'poll', text: (type.endsWith('.end') ? 'Umfrage beendet: ' : 'Umfrage gestartet: ') + (e.title || '') });
    if (type.endsWith('.end')) s.poll.status = sideStatus(e.status) || 'COMPLETED';
    if (S.active === ch.name) renderSide();
  } else if (type.startsWith('channel.prediction.')) {
    const s = sideOf(ch), k = type.split('.')[2];
    s.pred = normPred(e, k === 'lock' ? 'LOCKED' : k === 'end' ? sideStatus(e.status) : 'ACTIVE');
    if (k === 'begin') pushFeed(ch, 'activity', { kind: 'pred', text: 'Vorhersage gestartet: ' + (e.title || '') });
    else if (k === 'end') {
      const win = (e.outcomes || []).find((o) => o.id === e.winning_outcome_id);
      pushFeed(ch, 'activity', { kind: 'pred', text: 'Vorhersage beendet: ' + (e.title || '') + (win ? ' – Gewinner: ' + win.title : e.status === 'canceled' ? ' (abgebrochen)' : '') });
    }
    if (S.active === ch.name) renderSide();
  } else if (type === 'channel.hype_train.begin') {
    pushFeed(ch, 'activity', { kind: 'hype', text: 'Hype Train gestartet' + (e.level ? ' (Level ' + e.level + ')' : '') });
  } else if (type === 'channel.hype_train.end') {
    pushFeed(ch, 'activity', { kind: 'hype', text: 'Hype Train beendet' + (e.level ? ' bei Level ' + e.level : '') + (e.total ? ' (' + Number(e.total).toLocaleString('de-DE') + ' Punkte)' : '') });
  } else if (type === 'channel.charity_campaign.donate') {
    const am = e.amount || {}, val = (Number(am.value) || 0) / 10 ** (Number(am.decimal_places) || 0);
    pushFeed(ch, 'activity', { kind: 'charity', user: { login: e.user_login, name: e.user_name, uid: e.user_id }, text: `${e.user_name || e.user_login} spendet ${val.toLocaleString('de-DE')} ${am.currency || ''} an ${e.charity_name || 'die Spendenaktion'}` });
  } else if (type === 'channel.goal.begin' || type === 'channel.goal.end') {
    const end = type.endsWith('.end');
    pushFeed(ch, 'activity', { kind: 'goal', text: (end ? (e.is_achieved ? 'Ziel erreicht: ' : 'Ziel beendet: ') : 'Neues Ziel: ') + (e.description || e.type || '') + (e.target_amount ? ` (${e.current_amount || 0}/${e.target_amount})` : '') });
  } else if (type === 'stream.online') {
    ch.live = true; if (ch.info) ch.info.live = true; renderList(); if (S.active === ch.name) renderInfo();
    pushFeed(ch, 'activity', { kind: 'stream', text: 'Stream gestartet' });
  } else if (type === 'stream.offline') {
    ch.live = false; if (ch.info) ch.info.live = false; renderList(); if (S.active === ch.name) renderInfo();
    pushFeed(ch, 'activity', { kind: 'stream', text: 'Stream beendet' });
  } else if (type === 'channel.follow') {
    pushFeed(ch, 'activity', { kind: 'follow', text: (e.user_name || e.user_login) + ' folgt jetzt.', user: { login: e.user_login, name: e.user_name, uid: e.user_id } });
  }
}

/* Layout + Groessen */
function applyPD() {
  const show = pdShown(), wrap = $('#playerDocks');
  wrap.hidden = !show; $('#pdSplitH').hidden = !show;
  wrap.style.height = S.prefs.pdH + 'px';
  wrap.querySelectorAll('.pdsplit').forEach((e) => e.remove());
  let prev = null;
  for (const k of PD) {
    const d = $('#pd-' + k);
    d.hidden = !S.prefs.pdOn[k];
    d.style.flex = S.prefs.pdW[k] + ' 1 0';
    if (d.hidden) continue;
    if (prev) {
      const s = el('div', 'pdsplit');
      s.addEventListener('pointerdown', (e) => startPdSplit(s, prev, k, e));
      s.addEventListener('dblclick', () => { S.prefs.pdW = { ...PD_DEF.w }; applyPD(); savePrefs(); });
      d.before(s);
    }
    prev = k;
  }
  if (show) renderPD();
  esSync();
}
function startPdSplit(s, a, b, e) {
  if (e.button !== 0) return;
  e.preventDefault();
  const da = $('#pd-' + a), db = $('#pd-' + b);
  const pa = da.offsetWidth, pb = db.offsetWidth, wa = S.prefs.pdW[a], wb = S.prefs.pdW[b], x0 = e.clientX;
  s.setPointerCapture(e.pointerId); s.classList.add('drag');
  const move = (ev) => {
    const na = clampN(pa + ev.clientX - x0, 110, pa + pb - 110);
    S.prefs.pdW[a] = (na / (pa + pb)) * (wa + wb);
    S.prefs.pdW[b] = ((pa + pb - na) / (pa + pb)) * (wa + wb);
    da.style.flex = S.prefs.pdW[a] + ' 1 0'; db.style.flex = S.prefs.pdW[b] + ' 1 0';
  };
  const up = () => { s.classList.remove('drag'); s.removeEventListener('pointermove', move); s.removeEventListener('pointerup', up); savePrefs(); };
  s.addEventListener('pointermove', move); s.addEventListener('pointerup', up);
}
function showSetTab(t) {
  S.setTab = t;
  document.querySelectorAll('#settings section[data-tab]').forEach((s) => { s.hidden = s.dataset.tab !== t; });
  document.querySelectorAll('#setTabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
  const c = document.querySelector('#settings .card'); if (c) c.scrollTop = 0;
}
function initModalDrag() {
  // Ziehbereiche der Fensterleiste schlucken sonst Klicks auf Dialoge, die darüber liegen
  const sync = () => document.documentElement.classList.toggle('modal', !$('#settings').hidden || !$('#overlay').hidden);
  const mo = new MutationObserver(sync);
  ['#settings', '#overlay'].forEach((s) => mo.observe($(s), { attributes: true, attributeFilter: ['hidden'] }));
  sync();
}
function initPD() {
  initModalDrag();
  document.querySelectorAll('#setTabs button').forEach((b) => b.addEventListener('click', () => showSetTab(b.dataset.t)));
  showSetTab('view');
  const clr = el('button', 'pdclear'); clr.innerHTML = pxSvg('x', 12); clr.type = 'button'; clr.title = 'AutoMod-Liste leeren'; clr.setAttribute('aria-label', 'AutoMod-Liste leeren');
  clr.addEventListener('click', () => { const ch = cur(); if (ch) { feedOf(ch).automod.clear(); renderPD('automod'); } });
  $('#pd-automod header').append(clr);
  for (const [k, n] of [['actions', 'shield'], ['activity', 'bolt'], ['automod', 'ghost']]) $('#pd-' + k + ' header').prepend(icon(n, 'hic'));
  const h = $('#pdSplitH');
  h.addEventListener('dblclick', () => { S.prefs.pdH = PD_DEF.h; applyPD(); savePrefs(); });
  h.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const h0 = S.prefs.pdH, y0 = e.clientY, max = Math.max(110, $('#playerArea').offsetHeight - 220);
    h.setPointerCapture(e.pointerId); h.classList.add('drag');
    const move = (ev) => { S.prefs.pdH = clampN(Math.round(h0 + y0 - ev.clientY), 110, Math.min(520, max)); $('#playerDocks').style.height = S.prefs.pdH + 'px'; };
    const up = () => { h.classList.remove('drag'); h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); savePrefs(); };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up);
  });
  for (const k of [...PD, 'side']) {
    $('#pdChk' + k[0].toUpperCase() + k.slice(1)).addEventListener('change', (e) => { S.prefs.pdOn[k] = e.target.checked; changePrefs(); });
  }
  for (const [id, k] of [['hoverBarChk', 'hoverBar'], ['hoverReplyChk', 'hoverReply'], ['hoverDelChk', 'hoverDel'], ['hoverToChk', 'hoverTo'], ['hoverBanChk', 'hoverBan'], ['frontBarChk', 'frontBar'], ['frontDelChk', 'frontDel'], ['frontT60Chk', 'frontT60'], ['frontT120Chk', 'frontT120'], ['frontT300Chk', 'frontT300'], ['frontT600Chk', 'frontT600'], ['frontT3600Chk', 'frontT3600'], ['frontT28800Chk', 'frontT28800'], ['frontT86400Chk', 'frontT86400'], ['frontT604800Chk', 'frontT604800'], ['frontT1209600Chk', 'frontT1209600'], ['frontBanChk', 'frontBan']]) $('#' + id).addEventListener('change', (e) => { S.prefs[k] = e.target.checked; changePrefs(); });
  for (const [id, k] of [['emBttvChk', 'emBttv'], ['emFfzChk', 'emFfz']]) $('#' + id).addEventListener('change', (e) => { S.prefs[k] = e.target.checked; changePrefs(); rebuildAll(); });
  for (const [id, k] of [['ucLeftSel', 'ucLeft'], ['ucRightSel', 'ucRight']]) $('#' + id).addEventListener('change', (e) => { S.prefs[k] = e.target.value; changePrefs(); });
  $('#modbarChk').addEventListener('change', (e) => { S.prefs.modbar = e.target.checked; changePrefs(); });
  $('#pdReset').onclick = () => { S.prefs.pdW = { ...PD_DEF.w }; S.prefs.pdH = PD_DEF.h; changePrefs(); };
  setInterval(() => { if (pdShown() && S.prefs.pdOn.automod) renderPD('automod'); }, 15000);
  setInterval(() => { esSync(); if (pdShown() && ES.sid) renderPD(); }, 5000);
}

function applyView() {
  for (const [k, a] of [['hoverBar', 'hbar'], ['hoverReply', 'hreply'], ['hoverDel', 'hdel'], ['hoverTo', 'hto'], ['hoverBan', 'hban']]) document.documentElement.dataset[a] = S.prefs[k] === false ? 'off' : 'on';
  for (const [k, a] of [['frontBar', 'fbar'], ['frontDel', 'fbdel'], ['frontBan', 'fbban'], ['frontT60', 'fbt60'], ['frontT120', 'fbt120'], ['frontT300', 'fbt300'], ['frontT600', 'fbt600'], ['frontT3600', 'fbt3600'], ['frontT28800', 'fbt28800'], ['frontT86400', 'fbt86400'], ['frontT604800', 'fbt604800'], ['frontT1209600', 'fbt1209600']]) document.documentElement.dataset[a] = S.prefs[k] ? 'on' : 'off';
  const player = S.prefs.viewMode === 'player', root = document.documentElement;
  if (player) root.dataset.view = 'player'; else delete root.dataset.view;
  root.style.setProperty('--chatW', S.prefs.playerChatW + 'px');
  $('#playerArea').hidden = !player;
  $('#playerSplit').hidden = !player;
  applyPD();
  syncPlayer();
}
let playerKey = '';
function syncPlayer() {
  if (!window.api || !window.api.setPlayer) return;
  const ch = cur();
  // Usercard/Menue liegen im HTML, der Player ist ein natives Fenster darueber:
  // der Player wird um die Karte herum verkleinert; nur wenn kaum etwas uebrig bleibt, wird er ausgeblendet
  const r = $('#playerSlot').getBoundingClientRect();
  let bounds = { x: r.left, y: r.top, width: r.width, height: r.height }, covered = false;
  for (const id of ['#usercard', '#menu']) {
    const e = $(id);
    if (!e || e.hidden || covered) continue;
    const c = e.getBoundingClientRect();
    const b = bounds;
    if (!(c.width > 0 && c.left < b.x + b.width && c.right > b.x && c.top < b.y + b.height && c.bottom > b.y)) continue;
    const opts = [
      { x: b.x, y: b.y, width: b.width, height: c.top - b.y },
      { x: b.x, y: c.bottom, width: b.width, height: b.y + b.height - c.bottom },
      { x: b.x, y: b.y, width: c.left - b.x, height: b.height },
      { x: c.right, y: b.y, width: b.x + b.width - c.right, height: b.height }
    ].filter((o) => o.width >= 240 && o.height >= 135).sort((p, q) => q.width * q.height - p.width * p.height);
    if (opts.length) bounds = opts[0]; else covered = true;
  }
  const blocked = !$('#overlay').hidden || covered;
  const want = S.prefs.viewMode === 'player' && !!ch;
  const show = want && !blocked, hold = want && blocked;
  $('#playerHint').hidden = !!ch;
  const key = show ? ch.name + '|' + [bounds.x, bounds.y, bounds.width, bounds.height].map(Math.round).join(',') : hold ? 'hold' : '';
  if (key === playerKey) return;
  playerKey = key;
  window.api.setPlayer({ show, hold, channel: ch ? ch.name : null, bounds });
}
function initPlayer() {
  new ResizeObserver(syncPlayer).observe($('#playerSlot'));
  window.addEventListener('resize', syncPlayer);
  const mo = new MutationObserver(syncPlayer);
  ['#overlay'].forEach((s) => mo.observe($(s), { attributes: true, attributeFilter: ['hidden'] }));
  for (const id of ['#usercard', '#menu']) {
    mo.observe($(id), { attributes: true, attributeFilter: ['hidden', 'style'] });
    new ResizeObserver(syncPlayer).observe($(id));
  }
  const sp = $('#playerSplit');
  sp.addEventListener('dblclick', () => { S.prefs.playerChatW = 380; applyView(); savePrefs(); });
  sp.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    sp.setPointerCapture(e.pointerId);
    sp.classList.add('drag');
    const move = (ev) => {
      const rr = $('#regRight').offsetWidth ? $('#regRight').getBoundingClientRect().left : window.innerWidth;
      S.prefs.playerChatW = clampN(Math.round(rr - ev.clientX), 260, Math.max(260, Math.min(900, window.innerWidth - 360)));
      applyView();
    };
    const up = () => {
      sp.classList.remove('drag');
      sp.removeEventListener('pointermove', move);
      sp.removeEventListener('pointerup', up);
      savePrefs();
    };
    sp.addEventListener('pointermove', move);
    sp.addEventListener('pointerup', up);
  });
}
const A2_PRESETS = [['#edc54f', 'Gelb'], ['#f2994a', 'Orange'], ['#ef8fb7', 'Rosa'], ['#5fd3b0', 'Mint'], ['#6bb6ff', 'Himmelblau'], ['#c9ccd6', 'Silber']];
function renderA2() {
  const box = $('#a2Sw'); if (!box) return;
  box.replaceChildren();
  for (const [hex, name] of A2_PRESETS) {
    const b = el('button', 'sw' + (S.prefs.accent2 === hex ? ' on' : '')); b.type = 'button';
    b.style.setProperty('--c', hex); b.title = name; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(S.prefs.accent2 === hex)); b.setAttribute('aria-label', name);
    b.addEventListener('click', () => { S.prefs.accent2 = hex; changePrefs(); });
    box.append(b);
  }
}
function paintStaticIcons() {
  const set = (sel, name, size) => { const e = document.querySelector(sel); if (e) e.innerHTML = pxSvg(name, size); };
  set('#logo', 'chat', 24); set('#setBtn', 'winset', 24); set('#pinbar .pin-ic', 'pin', 13);
}
function applyPrefs() {
  const p = S.prefs, root = document.documentElement;
  root.style.setProperty('--accent2', p.accent2);
  root.dataset.look = p.look === 'glass' ? 'glass' : 'basic';
  if (p.theme === 'system') delete root.dataset.theme; else root.dataset.theme = p.theme;
  root.style.setProperty('--fs', p.fontSize + 'px');
  if (p.dividers) root.dataset.dividers = '1'; else delete root.dataset.dividers;
  if (p.timestamps) delete root.dataset.timestamps; else root.dataset.timestamps = '0';
  buildMention();
  buildKeywords();
  applyView();
  updateToolbar();
  applyDocks();
  recolor();
  const ch = cur();
  if (ch && ch.stick) ch.box.scrollTop = ch.box.scrollHeight;
}
darkMq.addEventListener('change', () => { if (S.prefs.theme === 'system') recolor(); });

function renderSettings() {
  document.querySelectorAll('#segTheme button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.prefs.theme));
  document.querySelectorAll('#segView button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.prefs.viewMode));
  document.querySelectorAll('#segLook button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.prefs.look));
  $('#modbarChk').checked = S.prefs.modbar !== false;
  $('#ucLeftSel').value = S.prefs.ucLeft; $('#ucRightSel').value = S.prefs.ucRight;
  $('#hoverBarChk').checked = S.prefs.hoverBar !== false;
  $('#emBttvChk').checked = S.prefs.emBttv !== false;
  $('#emFfzChk').checked = S.prefs.emFfz !== false;
  $('#hoverReplyChk').checked = S.prefs.hoverReply !== false;
  $('#hoverDelChk').checked = S.prefs.hoverDel !== false;
  $('#hoverToChk').checked = S.prefs.hoverTo !== false;
  $('#hoverBanChk').checked = S.prefs.hoverBan !== false;
  for (const [id, k] of [['frontBarChk', 'frontBar'], ['frontDelChk', 'frontDel'], ['frontBanChk', 'frontBan'], ['frontT60Chk', 'frontT60'], ['frontT120Chk', 'frontT120'], ['frontT300Chk', 'frontT300'], ['frontT600Chk', 'frontT600'], ['frontT3600Chk', 'frontT3600'], ['frontT28800Chk', 'frontT28800'], ['frontT86400Chk', 'frontT86400'], ['frontT604800Chk', 'frontT604800'], ['frontT1209600Chk', 'frontT1209600']]) $('#' + id).checked = !!S.prefs[k];
  for (const k of [...PD, 'side']) $('#pdChk' + k[0].toUpperCase() + k.slice(1)).checked = !!S.prefs.pdOn[k];
  renderA2();
  $('#fsRange').value = S.prefs.fontSize;
  $('#paintsChk').checked = S.prefs.paints;
  $('#divChk').checked = S.prefs.dividers;
  $('#tsChk').checked = S.prefs.timestamps;
  $('#acctText').textContent = S.user
    ? 'Angemeldet als ' + S.user.login + '. Einstellungen und Kanäle werden für dieses Konto gespeichert.'
    : 'Nicht angemeldet. Einstellungen gelten für diesen Computer.';
  $('#setLogout').hidden = !S.user;
  $('#setLogin').hidden = !!S.user;
  $('#fsOut').textContent = S.prefs.fontSize + ' px';
  const chips = $('#aliasChips');
  chips.replaceChildren();
  S.prefs.aliases.forEach((a) => {
    const c = el('span', 'chip');
    c.append(el('span', null, a));
    const x = el('button', null, '×'); x.type = 'button'; x.title = 'Alias entfernen';
    x.addEventListener('click', () => { S.prefs.aliases = S.prefs.aliases.filter((n) => n !== a); changePrefs(); });
    c.append(x);
    chips.append(c);
  });
  renderExtras();
}
function changePrefs() { applyPrefs(); renderSettings(); savePrefs(); }
function openSettings() {
  renderSettings(); $('#settings').hidden = false;
  $('#setDone').focus({ preventScroll: true });
  const c = document.querySelector('#settings .card'); if (c) c.scrollTop = 0;
}
function closeSettings() { $('#settings').hidden = true; }

function bindSettings() {
  $('#setBtn').onclick = openSettings;
  $('#setDone').onclick = closeSettings;
  $('#settings').addEventListener('mousedown', (e) => { if (e.target.id === 'settings') closeSettings(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSettings(); });
  document.querySelectorAll('#segView button').forEach((b) => b.addEventListener('click', () => { S.prefs.viewMode = b.dataset.v; changePrefs(); }));
  document.querySelectorAll('#segLook button').forEach((b) => b.addEventListener('click', () => { S.prefs.look = b.dataset.v; changePrefs(); }));
  document.querySelectorAll('#segTheme button').forEach((b) => b.addEventListener('click', () => { S.prefs.theme = b.dataset.v; changePrefs(); }));
  $('#fsRange').addEventListener('input', (e) => { S.prefs.fontSize = Number(e.target.value); changePrefs(); });
  $('#aliasIn').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const a = e.target.value.trim().replace(/^@/, '').toLowerCase().slice(0, 25);
    if (a && !S.prefs.aliases.includes(a) && S.prefs.aliases.length < 30) { S.prefs.aliases.push(a); changePrefs(); }
    e.target.value = '';
  });
  $('#divChk').addEventListener('change', (e) => { S.prefs.dividers = e.target.checked; changePrefs(); });
  $('#tsChk').addEventListener('change', (e) => { S.prefs.timestamps = e.target.checked; changePrefs(); });
  $('#setLogout').onclick = () => { logout(); renderSettings(); };
  $('#setLogin').onclick = openLogin;
  $('#paintsChk').addEventListener('change', (e) => { S.prefs.paints = e.target.checked; changePrefs(); });
  $('#dockReset').onclick = () => {
    ['#dockChannels', '#dockAccount', '#dockMod'].forEach((id) => $('#dockStore').append($(id)));
    S.prefs.docks = defDocks();
    changePrefs();
  };
  document.querySelectorAll('.dock .resizer').forEach((rz) => {
    const el = rz.parentElement, name = el.dataset.dock;
    rz.addEventListener('dblclick', () => {
      const d = defDocks()[name];
      Object.assign(S.prefs.docks[name], { w: d.w, h: d.h });
      applyDocks(); savePrefs();
    });
    rz.addEventListener('pointerdown', (e) => startResize(name, el, e));
  });
  $('#dockHandle').addEventListener('pointerdown', (e) => startDockDrag('channels', e));
  $('#modGrip').addEventListener('pointerdown', (e) => startDockDrag('mod', e));
  $('#modScale').addEventListener('pointerdown', startScale);
  $('#modScale').addEventListener('dblclick', () => { S.prefs.docks.mod.scale = 1; applyDocks(); savePrefs(); });
}

function startResize(name, el, e) {
  if (e.button !== 0) return;
  e.preventDefault();
  document.body.classList.add('dragging');
  const move = (ev) => {
    const r = el.getBoundingClientRect(), d = S.prefs.docks[name], edge = d.edge;
    const v = edge === 'left' ? ev.clientX - r.left : edge === 'right' ? r.right - ev.clientX
      : edge === 'top' ? ev.clientY - r.top : r.bottom - ev.clientY;
    const k = (edge === 'left' || edge === 'right') ? 'w' : 'h';
    d[k] = Math.round(clampN(v, ...DOCK_LIM[name][k]));
    applyDocks();
  };
  const up = () => { window.removeEventListener('pointermove', move); document.body.classList.remove('dragging'); savePrefs(); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up, { once: true });
}
function startScale(e) {
  if (e.button !== 0) return;
  e.preventDefault();
  const sx = e.clientX, sy = e.clientY, s0 = S.prefs.docks.mod.scale;
  document.body.classList.add('dragging');
  const move = (ev) => {
    S.prefs.docks.mod.scale = Math.round(clampN(s0 + ((ev.clientX - sx) + (ev.clientY - sy)) / 240, 0.7, 1.8) * 100) / 100;
    applyDocks();
  };
  const up = () => { window.removeEventListener('pointermove', move); document.body.classList.remove('dragging'); savePrefs(); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up, { once: true });
}
function dropTarget(name, x, y) {
  const W = innerWidth, H = innerHeight;
  if (name === 'mod') {
    if (x < 90) return 'left';
    if (x > W - 90) return 'right';
    if (y < 28) return 'top';
    if (y > H - 28) return 'bottom';
    return y < H / 2 ? 'head' : 'foot';
  }
  if (name === 'account' && y > H - 100 && y < H - 24) return 'composer';
  const d = { left: x, right: W - x, top: y, bottom: H - y };
  return Object.keys(d).reduce((a, b) => (d[b] < d[a] ? b : a));
}
function previewRect(name, t) {
  const W = innerWidth, H = innerHeight, d = S.prefs.docks[name];
  const tw = name === 'mod' ? 96 : d.w, th = name === 'mod' ? 40 : d.h;
  return {
    left: [0, 0, tw, H], right: [W - tw, 0, tw, H], top: [0, 0, W, th], bottom: [0, H - th, W, th],
    head: [0, 0, W, 46], foot: [0, H - 80, W, 44],
    composer: [Math.round(W * 0.45), H - 46, Math.round(W * 0.55) - 16, 40]
  }[t];
}
function startDockDrag(name, e) {
  if (e.button !== 0) return;
  e.preventDefault();
  const pv = $('#dockPreview');
  let target = null, cancelled = false;
  document.body.classList.add('dragging');
  const move = (ev) => {
    target = dropTarget(name, ev.clientX, ev.clientY);
    const [x, y, w, h] = previewRect(name, target);
    Object.assign(pv.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    pv.hidden = false;
  };
  const end = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('keydown', key);
    document.body.classList.remove('dragging');
    pv.hidden = true;
    if (target && !cancelled) { S.prefs.docks[name].edge = target; applyPrefs(); savePrefs(); }
  };
  const key = (ev) => { if (ev.key === 'Escape') { cancelled = true; end(); } };
  window.addEventListener('pointermove', move);
  window.addEventListener('keydown', key);
  window.addEventListener('pointerup', end, { once: true });
}

/* ---------- Kanäle sortieren (Ziehen) ---------- */
function startReorder(e, li) {
  if (e.button !== 0 || (e.target.closest && e.target.closest('.x'))) return;
  const ul = $('#chlist'), h = horiz(), sx = e.clientX, sy = e.clientY;
  let dragging = false, target = null, after = false;
  const items = () => [...ul.querySelectorAll('li')];
  const clearMarks = () => items().forEach((it) => it.classList.remove('drop-before', 'drop-after'));
  const move = (ev) => {
    if (!dragging) {
      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
      dragging = true; S.reordering = true;
      li.classList.add('dragging');
      document.body.classList.add('dragging');
    }
    const r = ul.getBoundingClientRect(), pos = h ? ev.clientX : ev.clientY;
    const lo = h ? r.left : r.top, hi = h ? r.right : r.bottom;
    if (pos < lo + 28) ul.scrollBy({ [h ? 'left' : 'top']: -12 });
    else if (pos > hi - 28) ul.scrollBy({ [h ? 'left' : 'top']: 12 });
    clearMarks();
    target = null;
    for (const it of items()) {
      if (it === li) continue;
      const b = it.getBoundingClientRect(), mid = h ? (b.left + b.right) / 2 : (b.top + b.bottom) / 2;
      target = it; after = pos >= mid;
      if (pos < mid) break;
    }
    if (target) target.classList.add(after ? 'drop-after' : 'drop-before');
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    if (!dragging) return;
    document.body.classList.remove('dragging');
    S.suppressClick = true;
    setTimeout(() => { S.suppressClick = false; }, 0);
    const names = items().map((it) => it.dataset.name).filter((n) => n !== li.dataset.name);
    if (target) names.splice(names.indexOf(target.dataset.name) + (after ? 1 : 0), 0, li.dataset.name);
    else names.push(li.dataset.name);
    S.channels = new Map(names.map((n) => [n, S.channels.get(n)]));
    S.reordering = false;
    saveChannels();
    renderList();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up, { once: true });
}

/* ---------- Kanal-Titel / Live-Status ---------- */
function isShared(ch) {
  if (ch.sharedApi === true) return true;
  return Date.now() < (ch.sharedUntil || 0);
}
async function refreshInfo(ch) {
  if (!S.user || !ch.id) return;
  const [c, st, sh] = await Promise.allSettled([
    helix('GET', '/channels', { broadcaster_id: ch.id }),
    helix('GET', '/streams', { user_id: ch.id }),
    helix('GET', '/shared_chat/session', { broadcaster_id: ch.id })
  ]);
  if (sh.status === 'fulfilled') ch.sharedApi = !!(sh.value && sh.value.data && sh.value.data.length);
  const prev = ch.info || {};
  const ci = c.status === 'fulfilled' ? (c.value.data[0] || {}) : null;
  const known = st.status === 'fulfilled';
  const live = known ? st.value.data[0] : null;
  ch.info = {
    title: ci ? ci.title || '' : prev.title || '',
    game: ci ? ci.game_name || '' : prev.game || '',
    live: known ? !!live : !!prev.live,
    known: known || !!prev.known,
    viewers: known ? (live ? live.viewer_count : 0) : prev.viewers || 0
  };
  ch.infoAt = Date.now();
  if (known && ch.live !== !!live) { ch.live = !!live; renderList(); }
  if (S.active === ch.name) renderInfo();
}
function renderInfo() {
  const ch = cur(), box = $('#chinfo');
  box.replaceChildren();
  box.title = '';
  if (!ch) return;
  if (!ch.info) { if (!S.user) box.textContent = 'Titel nach der Anmeldung sichtbar'; return; }
  const i = ch.info;
  let lead = false;
  if (i.live) {
    const v = el('span', 'viewers', Number(i.viewers).toLocaleString('de-DE'));
    v.title = 'Aktuelle Zuschauer';
    box.append(el('span', 'livedot'), v);
    lead = true;
  } else if (i.known) {
    box.append(document.createTextNode('Offline'));
    lead = true;
  }
  const txt = [i.game, i.title].filter(Boolean).join(' — ');
  box.append(document.createTextNode((lead && txt ? ' · ' : '') + txt));
  box.title = (i.live ? Number(i.viewers).toLocaleString('de-DE') + ' Zuschauer · ' : i.known ? 'Offline · ' : '') + txt;
}
setInterval(() => { const ch = cur(); if (ch) { refreshInfo(ch); refreshPin(ch); } }, 30000);

/* Live-Punkt in der Kanalliste: alle Kanaele in einer Abfrage (bis 100 pro Anfrage) */
async function refreshLive() {
  if (!S.user || !S.token || !S.channels.size) return;
  const names = [...S.channels.keys()];
  const live = new Set();
  try {
    for (let i = 0; i < names.length; i += 100) {
      const j = await helix('GET', '/streams', { user_login: names.slice(i, i + 100), first: 100 });
      for (const d of (j && j.data) || []) if (d.type === 'live' || !d.type) live.add(String(d.user_login).toLowerCase());
    }
  } catch { return; }
  let changed = false;
  for (const ch of S.channels.values()) {
    const v = live.has(ch.name);
    if (!!ch.live !== v) { ch.live = v; changed = true; if (ch.info) ch.info.live = v; }
  }
  if (changed) { renderList(); renderInfo(); }
}
setInterval(refreshLive, 60000);
setTimeout(refreshLive, 4000);

/* ---------- 7TV Paints ---------- */
const P = { map: new Map(), defs: new Map(), tried: new Set(), queue: [], active: 0, bulk: false };
const rgba = (c) => { c = Number(c) >>> 0; return `rgba(${(c >>> 24) & 255},${(c >>> 16) & 255},${(c >>> 8) & 255},${((c & 255) / 255).toFixed(3)})`; };
function paintCss(p) {
  const stops = (p.stops || []).map((s) => `${rgba(s.color)} ${Math.round((Number(s.at) || 0) * 100)}%`).join(',');
  const rep = p.repeat ? 'repeating-' : '';
  let image = '';
  if (p.function === 'URL' && typeof p.image_url === 'string' && p.image_url.startsWith('https://cdn.7tv.app/')) image = `url("${encodeURI(p.image_url)}")`;
  else if (stops && p.function === 'RADIAL_GRADIENT') image = `${rep}radial-gradient(${p.shape === 'ellipse' ? 'ellipse' : 'circle'},${stops})`;
  else if (stops) image = `${rep}linear-gradient(${Number(p.angle) || 0}deg,${stops})`;
  const color = p.color ? rgba(p.color) : '';
  const filter = (p.shadows || []).map((s) => `drop-shadow(${Number(s.x_offset) || 0}px ${Number(s.y_offset) || 0}px ${Number(s.radius) || 0}px ${rgba(s.color)})`).join(' ');
  return { image, color, filter };
}
function clearPaint(b) {
  const st = b.style;
  st.backgroundImage = ''; st.backgroundSize = ''; st.backgroundClip = ''; st.webkitBackgroundClip = ''; st.webkitTextFillColor = ''; st.filter = '';
  delete b.dataset.paint;
  st.color = fixColor(b.dataset.raw, b.dataset.login || 'x');
}
function applyPaint(b) {
  if (!S.prefs.paints) return;
  const p = P.map.get(b.dataset.uid);
  if (!p) return;
  const c = paintCss(p);
  if (!c.image && !c.color) return;
  if (c.image) {
    b.style.backgroundImage = c.image; b.style.backgroundSize = 'cover';
    b.style.backgroundClip = 'text'; b.style.webkitBackgroundClip = 'text';
    b.style.webkitTextFillColor = 'transparent'; b.style.color = 'transparent';
  } else b.style.color = c.color;
  if (c.filter) b.style.filter = c.filter;
  b.dataset.paint = '1';
}
const refreshPaintsFor = (uid) => document.querySelectorAll('.name[data-uid="' + uid + '"]').forEach((b) => { clearPaint(b); applyPaint(b); });
async function loadPaintsBulk() {
  try {
    const r = await fetch('https://7tv.io/v2/cosmetics?user_identifier=twitch_id');
    if (!r.ok) return;
    const j = await r.json();
    for (const p of j.paints || []) for (const u of p.users || []) P.map.set(String(u), p);
    P.bulk = P.map.size > 0;
    if (P.bulk) recolor();
  } catch { /* v2 nicht erreichbar -> Einzelabfrage */ }
}
async function fetchPaintDef(id) {
  if (P.defs.has(id)) return P.defs.get(id);
  const r = await fetch('https://7tv.io/v3/gql', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: 'query($l:[ObjectID!]){cosmetics(list:$l){paints{id name function color angle repeat image_url shape stops{at color} shadows{x_offset y_offset radius color}}}}',
      variables: { l: [id] }
    })
  });
  const j = await r.json();
  const p = j && j.data && j.data.cosmetics && j.data.cosmetics.paints && j.data.cosmetics.paints[0];
  if (p) P.defs.set(id, p);
  return p;
}
async function fetchUserPaint(uid) {
  try {
    const r = await fetch('https://7tv.io/v3/users/twitch/' + uid);
    if (!r.ok) return;
    const j = await r.json();
    const pid = j.user && j.user.style && j.user.style.paint_id;
    if (!pid) return;
    const p = await fetchPaintDef(pid);
    if (p) { P.map.set(uid, p); refreshPaintsFor(uid); }
  } catch { /* ignore */ }
}
function queuePaint(uid) {
  if (!S.prefs.paints || P.bulk || !uid || !/^\d+$/.test(uid) || P.tried.has(uid)) return;
  P.tried.add(uid);
  P.queue.push(uid);
  pumpPaints();
}
function pumpPaints() {
  while (P.active < 3 && P.queue.length) {
    P.active++;
    fetchUserPaint(P.queue.shift()).finally(() => { P.active--; pumpPaints(); });
  }
}

/* ---------- Usercard (Rechtsklick auf Namen) ---------- */
const uCache = new Map();
async function userProfile(uid) {
  if (uCache.has(uid)) return uCache.get(uid);
  const j = await helix('GET', '/users', { id: uid });
  const u = j.data[0] || null;
  uCache.set(uid, u);
  return u;
}
function ucHistRow(r) {
  const gone = r.classList.contains('deleted') || r.classList.contains('purged');
  const d = el('div', gone ? 'gone' : '');
  const body = r.querySelector('.body').cloneNode(true);
  body.querySelectorAll('a').forEach((a) => a.replaceWith(document.createTextNode(a.textContent)));
  d.append(el('span', 't', r.querySelector('.time').textContent), body);
  const ch = cur();
  if (!gone && ch && ch.me && ch.me.mod && r.dataset.id) {
    const b = el('button', 'uc-del'); b.type = 'button'; b.title = 'Nachricht löschen'; b.innerHTML = pxSvg('trash', 12);
    b.addEventListener('click', (ev) => { ev.stopPropagation(); mod.del(ch, r.dataset.id); d.classList.add('gone'); b.remove(); });
    d.append(b);
  }
  return d;
}
function addCardRow(row) {
  const c = S.card, hist = c.hist;
  const stick = hist.scrollHeight - hist.scrollTop - hist.clientHeight < 24;
  const none = hist.querySelector('.none');
  if (none) none.remove();
  hist.append(ucHistRow(row));
  while (hist.childElementCount > 30) hist.firstElementChild.remove();
  c.title.textContent = 'Letzte Nachrichten (' + hist.childElementCount + ')';
  if (stick) hist.scrollTop = hist.scrollHeight;
}
function fmtSince(iso) {
  const d = new Date(iso), now = new Date();
  let mths = (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth());
  if (now.getDate() < d.getDate()) mths--;
  const y = Math.floor(mths / 12), mo = mths % 12, parts = [];
  if (mths < 1) { const days = Math.max(0, Math.floor((now - d) / 86400000)); parts.push(days + (days === 1 ? ' Tag' : ' Tage')); }
  else { if (y) parts.push(y + (y === 1 ? ' Jahr' : ' Jahre')); if (mo) parts.push(mo + (mo === 1 ? ' Monat' : ' Monate')); }
  return d.toLocaleDateString('de-DE') + ' (' + parts.join(', ') + ')';
}
// Twitch nennt öffentlich nur die Monate des Abos (badge-info), kein genaues Startdatum
function subLine(info) {
  if (info == null) return '';
  const hit = /(?:^|,)(subscriber|founder)\/(\d+)/.exec(info);
  if (!hit) return 'Kein Abo';
  const n = Number(hit[2]), d = new Date();
  d.setMonth(d.getMonth() - n);
  const since = String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
  return (hit[1] === 'founder' ? 'Gründer-Abo: ' : 'Abonniert: ') + n + (n === 1 ? ' Monat' : ' Monate') + ' (seit ca. ' + since + ')';
}
/* Belegung der Maustasten auf einem Namen: twitch = offizielle Twitch-Usercard (Popup), lau = LauChat-Usercard, menu = kleines Menue, none = nichts */
function nameAction(what, e, ch, m) {
  if (what === 'twitch' && window.api && window.api.openSide && m.login && ch.name) {
    e.preventDefault(); e.stopPropagation();
    $('#menu').hidden = true;
    window.api.openSide({ kind: 'user', channel: ch.name, user: m.login });
  } else if (what === 'menu') openUserMenu(e, ch, m);
  else if (what === 'none') { e.preventDefault(); e.stopPropagation(); }
  else openUserCard(e, ch, m);
}
async function openUserCard(e, ch, m) {
  e.preventDefault(); e.stopPropagation();
  $('#menu').hidden = true;
  const card = $('#usercard');
  card.replaceChildren();
  const isMod = !!ch.me.mod, isSelf = !!(S.user && m.login === S.user.login);
  const foreign = !!(m.srcRoom && m.srcRoom !== ch.id);
  let binfo = foreign ? undefined : m.badgeInfo;
  if (binfo == null && !foreign) {
    const prev = [...ch.box.querySelectorAll('.msg')].reverse().find((r) => r.dataset.login === m.login && r._d && r._d.badgeInfo != null);
    if (prev) binfo = prev._d.badgeInfo;
  }
  const act = (fn) => () => { closeCard(); fn(); };
  const btn = (parent, label, fn, cls, title) => { const b = el('button', cls, label); b.type = 'button'; if (title) b.title = title; b.addEventListener('click', act(fn)); parent.append(b); return b; };

  /* Kopf (wie Twitch: Avatar, Name mit Abzeichen, Chips) */
  const band = el('div', 'uc-band');
  const av = el('img', 'uc-av'); av.alt = '';
  const names = el('div', 'uc-names');
  const line = el('div', 'uc-nameline');
  const nm = el('span', 'uc-name name', m.name);
  nm.dataset.raw = m.color || ''; nm.dataset.login = m.login; nm.dataset.uid = m.uid || '';
  clearPaint(nm); applyPaint(nm);
  const bw = el('span', 'badges uc-badges');
  fillBadgeSpan(ch, bw, m.badges || '', foreign ? m.srcRoom : null, binfo);
  line.append(nm, bw);
  const sub = el('div', 'uc-sub', m.login.toLowerCase() === m.name.toLowerCase() ? '' : '@' + m.login);
  const chips = el('div', 'uc-chips');
  const chip = (t, cls) => chips.append(el('span', 'uc-chip' + (cls ? ' ' + cls : ''), t));
  if (m.uid && ch.id && m.uid === ch.id) chip('Streamer dieses Kanals', 'a');
  const lv = (sideOf(ch).suspLvl || {})[m.uid || m.login];
  if (lv === 'RESTRICTED') chip('Eingeschränkt', 'warn'); else if (lv === 'ACTIVE_MONITORING') chip('Unter Beobachtung', 'warn');
  names.append(line, sub, chips);
  band.append(av, names);
  const x = el('button', 'uc-x'); x.type = 'button'; x.title = 'Schließen'; x.innerHTML = pxSvg('x', 14); x.addEventListener('click', closeCard);
  const more = el('button', 'uc-more'); more.type = 'button'; more.title = 'Mehr'; more.innerHTML = pxSvg('dots', 16);
  const menu = el('div', 'uc-menu'); menu.hidden = true;
  more.addEventListener('click', (ev) => { ev.stopPropagation(); menu.hidden = !menu.hidden; });
  card.addEventListener('click', () => { menu.hidden = true; }, { once: false });
  const mi = (label, fn, cls) => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', act(fn)); menu.append(b); };
  mi('@ erwähnen', () => { const i = $('#input'); i.value += (i.value && !i.value.endsWith(' ') ? ' ' : '') + '@' + m.login + ' '; i.focus(); });
  mi('Auf Twitch öffnen', () => api.openExternal('https://www.twitch.tv/' + encodeURIComponent(m.login)));
  const canMod = isMod && m.uid && !isSelf;
  if (canMod) {
    menu.append(el('div', 'sep'));
    if (lv !== 'ACTIVE_MONITORING') mi('Unter Beobachtung stellen', () => susStatus(ch, { uid: m.uid, login: m.login }, 'ACTIVE_MONITORING'));
    if (lv !== 'RESTRICTED') mi('Einschränken', () => susStatus(ch, { uid: m.uid, login: m.login }, 'RESTRICTED'));
    if (lv === 'RESTRICTED' || lv === 'ACTIVE_MONITORING') mi('Verdächtig-Status entfernen', () => susStatus(ch, { uid: m.uid, login: m.login }, 'NONE'));
    menu.append(el('div', 'sep'));
    mi('Alle Nachrichten löschen (1 Sek Timeout)', () => mod.timeout(ch, m.uid, 1, 'Nachrichten gelöscht'));
  }
  card.append(band, x, more, menu);

  const inner = el('div', 'uc-in');
  card.append(inner);
  /* Kennzahlen */
  const stats = el('div', 'uc-stats');
  const stat = (label) => { const c = el('div', 'uc-stat'), v = el('b', null, '…'); c.append(el('span', null, label), v); stats.append(c); return v; };
  const vCreated = stat('Konto erstellt'), vFollow = stat('Folgt seit'), vSub = stat('Abo');
  inner.append(stats);
  const desc = el('div', 'uc-desc'); inner.append(desc);
  const subText = subLine(binfo);
  vSub.textContent = subText ? (subText === 'Kein Abo' ? 'Kein Abo' : subText.replace(/^(Abonniert|Gründer-Abo): /, '').replace(/ \(seit ca\. .*\)$/, '')) : '–';
  if (subText) vSub.title = subText;

  const sec = (title) => { const s2 = el('div', 'uc-sec'); s2.append(el('h4', null, title)); inner.append(s2); return s2; };
  /* Moderation: Timeouts als Schnellwahl, Bann/Entbannen als eigene Knoepfe (Liste in den Einstellungen anpassbar) */
  if (canMod && S.prefs.usercardButtons.length) {
    const ms = sec('Moderation');
    const to = el('div', 'uc-btns'), other = el('div', 'uc-btns uc-big');
    for (const b of S.prefs.usercardButtons) {
      if (b.type === 'timeout') btn(to, btnLabel(b), () => mod.timeout(ch, m.uid, b.secs, b.reason), 'to');
      else btn(other, btnLabel(b), () => (b.type === 'ban' ? mod.ban(ch, m.uid, b.reason) : mod.unban(ch, m.uid)), b.type === 'ban' ? 'danger' : 'ok');
    }
    if (to.childElementCount) ms.append(to);
    if (other.childElementCount) ms.append(other);
  }
  const rows = [...ch.box.querySelectorAll('.msg')].filter((r) => r.dataset.login === m.login).slice(-10);
  const hs = sec('Letzte Nachrichten (' + rows.length + ')'), hist = el('div', 'uc-hist'); hs.append(hist);
  if (!rows.length) hist.append(el('div', 'none', 'Keine Nachrichten im Verlauf.'));
  for (const r of rows) hist.append(ucHistRow(r));
  S.card = { ch: ch.name, login: m.login, hist, title: hs.querySelector('h4') };
  card.hidden = false;
  hist.scrollTop = hist.scrollHeight;
  const place = () => {
    const w = card.offsetWidth, h = card.offsetHeight;
    card.style.left = Math.max(8, Math.min(e.clientX, innerWidth - w - 8)) + 'px';
    card.style.top = Math.max(8, Math.min(e.clientY, innerHeight - h - 8)) + 'px';
  };
  place();
  hist.scrollTop = hist.scrollHeight;
  if (m.uid && ch.id && m.uid === ch.id) vFollow.textContent = '–';
  else if (S.user && m.uid && ch.id) {
    if (S.scopes && S.scopes.length && !S.scopes.includes('moderator:read:followers')) {
      vFollow.textContent = '?'; vFollow.title = 'Berechtigung fehlt (einmal ab- und neu anmelden)';
    } else {
      helix('GET', '/channels/followers', { broadcaster_id: ch.id, user_id: m.uid }).then((j) => {
        const f = j.data && j.data[0];
        vFollow.textContent = f ? fmtSince(f.followed_at) : 'Kein Follower';
        if (f) vFollow.title = 'Seit ' + new Date(f.followed_at).toLocaleDateString('de-DE');
        place();
      }).catch((er) => {
        vFollow.textContent = '?';
        vFollow.title = /scope/i.test(er.message) ? 'Berechtigung fehlt (einmal ab- und neu anmelden)' : 'Nur für Mods sichtbar';
      });
    }
  } else vFollow.textContent = '–';
  if (S.user && m.uid) {
    try {
      const u = await userProfile(m.uid);
      if (u && !card.hidden && nm.dataset.uid === m.uid) {
        if (u.profile_image_url && u.profile_image_url.startsWith('https://static-cdn.jtvnw.net/')) av.src = u.profile_image_url;
        vCreated.textContent = u.created_at ? new Date(u.created_at).toLocaleDateString('de-DE') : '–';
        if (u.broadcaster_type === 'partner') chip('Partner', 'a');
        else if (u.broadcaster_type === 'affiliate') chip('Affiliate', 'a');
        desc.textContent = u.description || '';
        desc.hidden = !u.description;
        place();
        hist.scrollTop = hist.scrollHeight;
      }
    } catch { vCreated.textContent = '–'; }
  } else vCreated.textContent = '–';
}

/* ---------- Verlauf der letzten Stunde (recent-messages) ---------- */
async function loadHistory(ch) {
  if (ch.histDone) return;
  ch.histDone = true;
  try {
    const r = await fetch('https://recent-messages.robotty.de/api/v2/recent-messages/' + encodeURIComponent(ch.name) + '?limit=800');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const cutoff = Date.now() - 3600 * 1000;
    const seen = new Set([...ch.box.querySelectorAll('.msg[data-id]')].map((e) => e.dataset.id));
    const frag = document.createDocumentFragment(), byId = new Map();
    let n = 0;
    for (const line of j.messages || []) {
      if (typeof line !== 'string') continue;
      const m = parse(line);
      if (m.cmd === 'CLEARMSG') { const row = byId.get(m.tags['target-msg-id']); if (row) row.classList.add('deleted'); continue; }
      if (m.cmd === 'CLEARCHAT') {
        const who = (m.trailing || '').toLowerCase();
        if (who) frag.querySelectorAll('.msg').forEach((row) => { if (row.dataset.login === who) row.classList.add('purged'); });
        continue;
      }
      if (m.cmd !== 'PRIVMSG' && m.cmd !== 'USERNOTICE') continue;
      if ((Number(m.tags['tmi-sent-ts']) || 0) < cutoff) continue;
      if (m.params[0] !== '#' + ch.name) continue;
      if (m.tags.id && seen.has(m.tags.id)) continue;
      if (m.cmd === 'USERNOTICE' && m.tags['system-msg']) {
        frag.append(el('div', 'sys' + (m.tags['msg-id'] === 'raid' ? ' raid' : ''), m.tags['system-msg']));
        n++;
      }
      if (m.cmd === 'PRIVMSG' || m.trailing) {
        const row = addMessage(ch, { ...msgFromIrc(m, m.cmd === 'USERNOTICE' ? (m.tags.login || 'unbekannt') : undefined), hist: true });
        frag.append(row);
        if (m.tags.id) byId.set(m.tags.id, row);
        n++;
      }
    }
    if (!n) { addSystem(ch, 'Kein Verlauf der letzten Stunde verfügbar.'); return; }
    frag.prepend(el('div', 'sys', '— Nachrichten der letzten Stunde —'));
    frag.append(el('div', 'sys', '— Ab hier live —'));
    ch.box.prepend(frag);
    while (ch.box.childElementCount > 600) ch.box.firstElementChild.remove();
    if (S.active === ch.name && ch.stick) ch.box.scrollTop = ch.box.scrollHeight;
  } catch {
    addSystem(ch, 'Der Verlauf konnte nicht geladen werden.');
  }
}

/* ---------- Sound bei Erwähnung ---------- */
let audioCtx = null, lastPing = 0;
function playPing(vol, force) {
  const now = Date.now();
  if (!force && now - lastPing < 1500) return;
  lastPing = now;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const v = clampN(vol == null ? S.prefs.soundVolume : vol, 0, 100) / 100;
    const t0 = audioCtx.currentTime;
    [[880, 0], [1318.5, 0.14]].forEach(([f, dt]) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + dt);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.35 * v), t0 + dt + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.28);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0 + dt); o.stop(t0 + dt + 0.3);
    });
  } catch { /* kein Audio verfügbar */ }
}

/* ---------- Hotkey, Keywords, Usercard-Buttons, Neu laden ---------- */
function buildKeywords() {
  const k = S.prefs.keywords;
  S.keywordRe = k.length ? new RegExp('(?<![\\p{L}\\p{N}_])(?:' + k.map(esc).join('|') + ')(?![\\p{L}\\p{N}_])', 'iu') : null;
}
function fmtDur(s) {
  const f = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  if (s % 604800 === 0) return f(s / 604800, 'Woche', 'Wochen');
  if (s % 86400 === 0) return f(s / 86400, 'Tag', 'Tage');
  if (s % 3600 === 0) return s / 3600 + ' Std';
  if (s % 60 === 0) return s / 60 + ' Min';
  return s + ' Sek';
}
const btnLabel = (b) => b.label || (b.type === 'timeout' ? 'Timeout ' + fmtDur(b.secs) : b.type === 'ban' ? 'Bannen' : 'Entbannen');
const KEY_NAMES = {
  ControlLeft: 'Strg (links)', ControlRight: 'Strg (rechts)', AltLeft: 'Alt', AltRight: 'Alt Gr',
  ShiftLeft: 'Umschalt (links)', ShiftRight: 'Umschalt (rechts)', Space: 'Leertaste', Tab: 'Tab', CapsLock: 'Feststelltaste'
};
const keyLabel = (e) => KEY_NAMES[e.code] || (e.key && e.key.length === 1 ? e.key.toUpperCase() : e.key || e.code);

function setPause(v) {
  if (S.pauseHeld === v) return;
  S.pauseHeld = v;
  $('#pausePill').hidden = !v;
  if (!v) {
    const ch = cur();
    if (ch) { ch.stick = true; ch.box.scrollTop = ch.box.scrollHeight; $('#jump').hidden = true; }
  }
}
function captureKey() {
  const btn = $('#pauseKeyBtn');
  btn.textContent = 'Drücke eine Taste … (Esc bricht ab)';
  S.capturing = true;
  const done = (e) => {
    e.preventDefault(); e.stopPropagation();
    window.removeEventListener('keydown', done, true);
    S.capturing = false;
    if (e.key !== 'Escape') { S.prefs.pauseKey = { code: e.code, label: keyLabel(e) }; changePrefs(); }
    else renderSettings();
  };
  window.addEventListener('keydown', done, true);
}
async function reloadActive() {
  const ch = cur(), btn = $('#reloadBtn');
  btn.classList.remove('spin'); void btn.offsetWidth; btn.classList.add('spin');
  setTimeout(() => btn.classList.remove('spin'), 900);
  loadGlobalEmotes();
  if (!P.bulk) { P.tried.clear(); loadPaintsBulk(); }
  if (!ch) return;
  S.badgesP = null; S.badges.clear(); S.roomBadges.clear(); ch.badges.clear();
  if (ch.id) { loadChannelEmotes(ch); loadBadges(ch); refreshInfo(ch); }
  if (S.ws && S.ws.readyState === 1 && S.joined) {
    S.ws.send('PART #' + ch.name);
    setTimeout(() => { if (S.ws && S.ws.readyState === 1) S.ws.send('JOIN #' + ch.name); }, 400);
  } else connect();
  addSystem(ch, 'Kanal wird neu geladen …');
}

function renderUcList() {
  const box = $('#ucBtnList'), list = S.prefs.usercardButtons;
  box.replaceChildren();
  if (!list.length) box.append(el('p', null, 'Keine Buttons. Die Usercard zeigt dann keinen Moderations-Bereich.'));
  list.forEach((b, i) => {
    const row = el('div', 'ucItem');
    row.append(el('span', 'ucName', btnLabel(b)), el('span', 'ucDet', b.reason ? 'Grund: ' + b.reason : ''));
    const mv = (d) => { const t = list[i + d]; list[i + d] = b; list[i] = t; changePrefs(); };
    const mk = (txt, title, fn, cls, dis) => {
      const x = el('button', cls, txt); x.type = 'button'; x.title = title; x.disabled = !!dis;
      x.addEventListener('click', fn); row.append(x);
    };
    mk('▲', 'Nach oben', () => mv(-1), '', i === 0);
    mk('▼', 'Nach unten', () => mv(1), '', i === list.length - 1);
    mk('×', 'Entfernen', () => { list.splice(i, 1); changePrefs(); }, 'del');
    box.append(row);
  });
}
function renderExtras() {
  if (!S.capturing) $('#pauseKeyBtn').textContent = S.prefs.pauseKey ? 'Taste: ' + S.prefs.pauseKey.label + ' (ändern)' : 'Nicht gesetzt – Taste festlegen';
  $('#pauseKeyClear').hidden = !S.prefs.pauseKey;
  const chips = $('#kwChips');
  chips.replaceChildren();
  S.prefs.keywords.forEach((k) => {
    const c = el('span', 'chip kw');
    c.append(el('span', null, k));
    const x = el('button', null, '×'); x.type = 'button'; x.title = 'Keyword entfernen';
    x.addEventListener('click', () => { S.prefs.keywords = S.prefs.keywords.filter((n) => n !== k); changePrefs(); });
    c.append(x);
    chips.append(c);
  });
  $('#ucDur').hidden = $('#ucType').value !== 'timeout';
  $('#soundChk').checked = S.prefs.mentionSound;
  $('#soundVol').value = S.prefs.soundVolume;
  $('#soundOut').textContent = S.prefs.soundVolume + ' %';
  renderUcList();
}
function bindExtras() {
  window.addEventListener('keydown', (e) => {
    const k = S.prefs.pauseKey;
    if (S.capturing || !k || e.code !== k.code || e.repeat) return;
    setPause(true);
  }, true);
  window.addEventListener('keyup', (e) => { const k = S.prefs.pauseKey; if (k && e.code === k.code) setPause(false); }, true);
  window.addEventListener('blur', () => setPause(false));
  $('#pauseKeyBtn').onclick = captureKey;
  $('#pauseKeyClear').onclick = () => { S.prefs.pauseKey = null; setPause(false); changePrefs(); };
  $('#kwIn').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const k = e.target.value.trim().toLowerCase().slice(0, 40);
    if (k && !S.prefs.keywords.includes(k) && S.prefs.keywords.length < 50) { S.prefs.keywords.push(k); changePrefs(); }
    e.target.value = '';
  });
  $('#soundChk').addEventListener('change', (e) => { S.prefs.mentionSound = e.target.checked; changePrefs(); if (e.target.checked) playPing(S.prefs.soundVolume, true); });
  $('#soundVol').addEventListener('input', (e) => { S.prefs.soundVolume = Number(e.target.value); changePrefs(); });
  $('#soundVol').addEventListener('change', () => playPing(S.prefs.soundVolume, true));
  $('#soundTest').onclick = () => playPing(S.prefs.soundVolume, true);
  $('#ucType').addEventListener('change', () => { $('#ucDur').hidden = $('#ucType').value !== 'timeout'; });
  $('#ucAdd').onclick = () => {
    const type = $('#ucType').value, err = $('#ucErr');
    err.hidden = true;
    const b = { type, reason: $('#ucReason').value.trim().slice(0, 100), label: $('#ucLabel').value.trim().slice(0, 24) };
    if (type === 'timeout') {
      const secs = parseDur($('#ucDur').value.trim());
      if (!secs || secs > 1209600) { err.textContent = 'Bitte eine Dauer bis 2 Wochen angeben, z. B. 30s, 10m, 1h, 2d, 2w.'; err.hidden = false; return; }
      b.secs = secs;
    }
    if (S.prefs.usercardButtons.length >= 20) { err.textContent = 'Maximal 20 Buttons.'; err.hidden = false; return; }
    S.prefs.usercardButtons.push(b);
    $('#ucDur').value = ''; $('#ucReason').value = ''; $('#ucLabel').value = '';
    changePrefs();
  };
  $('#ucReset').onclick = () => { S.prefs.usercardButtons = defButtons(); changePrefs(); };
}

/* ---------- Updates ---------- */
function renderUpdate(u) {
  if (!u) return;
  $('#verOut').textContent = u.version || '';
  const t = {
    idle: 'Die App prüft beim Start automatisch auf Updates.',
    current: 'Du hast die neueste Version.',
    checking: 'Suche nach Updates …',
    downloading: `Version ${u.next || ''} wird geladen${u.percent ? ' (' + u.percent + ' %)' : ''} …`,
    ready: `Version ${u.next || ''} ist bereit. Sie wird beim nächsten Beenden automatisch installiert.`,
    error: 'Update-Prüfung fehlgeschlagen: ' + (u.error || 'unbekannter Fehler'),
    unsupported: 'Automatische Updates gibt es nur in der installierten Version (Setup aus den GitHub-Releases).'
  }[u.state] || '';
  $('#updText').textContent = t;
  $('#updInstall').hidden = u.state !== 'ready';
  $('#updCheck').hidden = u.state === 'unsupported' || u.state === 'downloading' || u.state === 'ready';
  $('#setBtn').classList.toggle('upd', u.state === 'ready');
}
function bindUpdates() {
  $('#updCheck').onclick = () => api.checkUpdate();
  $('#updInstall').onclick = () => api.installUpdate();
  api.onUpdate(renderUpdate);
  api.getUpdate().then(renderUpdate);
}

(async function init() {
  S.cfg = await api.getConfig();
  S.token = S.cfg.token || null;
  S.prefs = normPrefs(S.cfg.prefs);
  bindUI();
  bindChev();
  bindSettings();
  initPlayer();
  initPD();
  bindBadgeTip();
  bindExtras();
  paintStaticIcons();
  bindUpdates();
  applyPrefs();
  if (S.token) await validate();
  let chans = S.cfg.channels || [];
  if (S.user) {
    const prof = await applyProfile();
    if (prof && prof.channels && prof.channels.length) chans = prof.channels;
  }
  updateAccount();
  for (const n of chans) addChannel(n, false, false);
  if (S.user) saveChannels();
  const first = [...S.channels.keys()][0];
  selectChannel(first || null);
  loadGlobalEmotes();
  loadPaintsBulk();
  connect();
  if (!S.user && !S.cfg.channels.length) showLoginOverlay(true);
})();

/* Slider: gefuellter Teil in der Sekundaerfarbe (UI-Kit) */
(function(){
  const paint = (r) => { const mn = +r.min || 0, mx = +r.max || 100; r.style.setProperty('--p', ((+r.value - mn) / (mx - mn) * 100) + '%'); };
  document.addEventListener('input', (e) => { if (e.target && e.target.type === 'range') paint(e.target); }, true);
  const all = () => document.querySelectorAll('input[type=range]').forEach(paint);
  all(); setInterval(all, 1500);
})();
