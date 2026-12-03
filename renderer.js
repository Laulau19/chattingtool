'use strict';
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const PAL = ['#FF4D4D', '#FF8A3D', '#E6B800', '#4CD964', '#32ADE6', '#5E5CE6', '#BF5AF2', '#FF5C93', '#2EC4B6', '#A3D977'];
const DEF_PREFS = { theme: 'system', fontSize: 14, dockChannels: 'left', dockMod: 'head', dockW: 230, dockH: 50, paints: true, dividers: false };
const S = {
  cfg: {}, token: null, user: null, clientId: '',
  channels: new Map(), active: null,
  ws: null, joined: false, retry: 0,
  globalEmotes: new Map(), badges: new Map(), badgesLoaded: false,
  sent: [], sentIdx: 0,
  prefs: { ...DEF_PREFS, aliases: [] },
  mentionRe: null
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
  return { tags, prefix, cmd: parts[0], params: parts.slice(1), trailing };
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
  for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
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
  } catch {
    S.token = null; S.user = null;
    api.setConfig({ token: null });
  }
}
function updateAccount() {
  buildMention();
  $('#accName').textContent = S.user ? S.user.login : 'Nicht angemeldet';
  $('#accBtn').textContent = 'Anmelden';
  $('#accBtn').hidden = !!S.user;
}
async function doLogin() {
  const id = $('#clientId').value.trim();
  const err = $('#loginErr');
  err.hidden = true;
  $('#loginGo').disabled = true;
  const r = await api.login(id);
  $('#loginGo').disabled = false;
  if (r.error) { err.textContent = r.error; err.hidden = false; return; }
  await api.setConfig({ clientId: id, token: r.token });
  S.token = r.token;
  await validate();
  if (!S.user) { err.textContent = 'Das Token wurde nicht akzeptiert. Prüfe die Client-ID.'; err.hidden = false; return; }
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
    S.prefs = { ...DEF_PREFS, aliases: [], ...prof.prefs };
    applyPrefs();
  } else savePrefs();
  return prof;
}
function openLogin() { closeSettings(); $('#clientId').value = S.cfg.clientId || ''; $('#overlay').hidden = false; }
function logout() {
  S.token = null; S.user = null;
  api.setConfig({ token: null });
  updateAccount();
  for (const ch of S.channels.values()) { ch.me = {}; ch.box.classList.remove('is-mod'); }
  updateToolbar();
  connect();
}

/* ---------- Emotes & badges ---------- */
const mk7 = (e) => ({
  name: e.name,
  url: 'https:' + e.data.host.url + '/2x.webp',
  zw: ((e.flags || 0) & 256) !== 0
});
const ok7 = (e) => e && e.data && e.data.host && typeof e.data.host.url === 'string' && e.data.host.url.startsWith('//cdn.7tv.app/');
async function loadGlobalEmotes() {
  try {
    const j = await (await fetch('https://7tv.io/v3/emote-sets/global')).json();
    for (const e of j.emotes || []) if (ok7(e)) S.globalEmotes.set(e.name, mk7(e));
  } catch { /* offline */ }
}
async function loadChannelEmotes(ch) {
  try {
    const r = await fetch('https://7tv.io/v3/users/twitch/' + ch.id);
    if (!r.ok) { addSystem(ch, 'Kein 7TV-Profil für diesen Kanal gefunden.'); return; }
    const j = await r.json();
    for (const e of (j.emote_set && j.emote_set.emotes) || []) if (ok7(e)) ch.emotes.set(e.name, mk7(e));
    addSystem(ch, `${ch.emotes.size} 7TV-Emotes geladen.`);
  } catch { /* ignore */ }
}
const fillBadges = (map, j) => j.data.forEach((s) => s.versions.forEach((v) => map.set(s.set_id + '/' + v.id, v.image_url_2x)));
async function loadBadges(ch) {
  if (!S.user) return;
  try {
    if (!S.badgesLoaded) { S.badgesLoaded = true; fillBadges(S.badges, await helix('GET', '/chat/badges/global')); }
    fillBadges(ch.badges, await helix('GET', '/chat/badges', { broadcaster_id: ch.id }));
  } catch { /* ignore */ }
}

/* ---------- Message rendering ---------- */
function makeEmote(url, name, zw) {
  const i = el('img', 'emote' + (zw ? ' zw' : ''));
  i.src = url; i.alt = name; i.title = name; i.loading = 'lazy';
  return i;
}
function buildContent(ch, text, emotesTag) {
  const chars = Array.from(text), ranges = [], frag = document.createDocumentFragment();
  if (emotesTag) {
    for (const part of emotesTag.split('/')) {
      const [id, pos] = part.split(':');
      if (!pos) continue;
      for (const r of pos.split(',')) { const [a, b] = r.split('-').map(Number); ranges.push({ a, b, id }); }
    }
    ranges.sort((x, y) => x.a - y.a);
  }
  const pushText = (s) => s.split(/(\s+)/).forEach((w) => {
    if (!w) return;
    const e = ch.emotes.get(w) || S.globalEmotes.get(w);
    if (e) frag.append(makeEmote(e.url, e.name, e.zw));
    else if (/^https?:\/\/\S+$/i.test(w)) {
      const a = el('a', null, w); a.href = w;
      a.addEventListener('click', (ev) => { ev.preventDefault(); api.openExternal(w); });
      frag.append(a);
    } else frag.append(document.createTextNode(w));
  });
  let i = 0;
  for (const r of ranges) {
    if (r.a < i) continue;
    if (r.a > i) pushText(chars.slice(i, r.a).join(''));
    frag.append(makeEmote(`https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(r.id)}/default/dark/2.0`, chars.slice(r.a, r.b + 1).join(''), false));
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
    if (stick) ch.box.scrollTop = ch.box.scrollHeight; else $('#jump').hidden = false;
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
function addMessage(ch, m) {
  let text = m.text, action = false;
  if (text.startsWith('\x01ACTION ')) { action = true; text = text.slice(8).replace(/\x01$/, ''); }
  if (m.reply && m.reply.login) {
    const names = [m.reply.login, m.reply.name || m.reply.login].map(esc).join('|');
    text = text.replace(new RegExp('^@(?:' + names + ')\\s+', 'i'), '');
  }
  const row = el('div', 'msg' + (action ? ' action' : '') + (m.first ? ' first' : ''));
  if (m.id) row.dataset.id = m.id;
  row.dataset.login = m.login;
  if (m.uid) row.dataset.uid = m.uid;
  if (m.reply && m.reply.id) {
    const rl = el('div', 'replyline', '↩ Antwort an @' + (m.reply.name || m.reply.login) + ': ' + (m.reply.body || ''));
    rl.title = 'Zur Nachricht springen';
    rl.addEventListener('click', () => jumpTo(ch, m.reply.id));
    row.append(rl);
  }
  row.append(el('span', 'time', fmtTime(m.ts)));
  if (m.first) row.append(el('span', 'firstTag', 'Erste Nachricht'));
  const bw = el('span', 'badges');
  for (const b of (m.badges || '').split(',').filter(Boolean)) {
    const u = ch.badges.get(b) || S.badges.get(b);
    if (u) { const i = el('img', 'badge'); i.src = u; i.alt = ''; bw.append(i); }
  }
  row.append(bw);
  const color = fixColor(m.color, m.login);
  const name = el('button', 'name', m.name);
  name.type = 'button';
  name.dataset.raw = m.color || ''; name.dataset.login = m.login; name.dataset.uid = m.uid || '';
  clearPaint(name); applyPaint(name); queuePaint(m.uid);
  name.addEventListener('click', (e) => openUserMenu(e, ch, m));
  name.addEventListener('contextmenu', (e) => openUserCard(e, ch, m));
  row.append(name);
  row.append(document.createTextNode(action ? ' ' : ': '));
  const body = el('span', 'body');
  if (action) body.style.color = color;
  body.append(buildContent(ch, text, m.emotes));
  row.append(body);
  let mention = false;
  if (!m.self && S.mentionRe && S.mentionRe.test(text)) { row.classList.add('mention'); mention = true; }
  const acts = el('span', 'actions');
  const addBtn = (t, f, cls) => { const b = el('button', cls, t); b.type = 'button'; b.addEventListener('click', f); acts.append(b); };
  if (m.id && S.user) addBtn('↩ Antworten', () => startReply(ch, m, text));
  if (m.id && m.uid && (!S.user || m.login !== S.user.login)) {
    addBtn('Löschen', () => mod.del(ch, m.id), 'mod-btn');
    addBtn('10 Min', () => mod.timeout(ch, m.uid, 600), 'mod-btn');
    addBtn('Bann', () => mod.ban(ch, m.uid), 'mod-btn danger');
  }
  if (acts.childElementCount) row.append(acts);
  ch.chatters.add(m.login);
  if (mention && S.active !== ch.name) ch.mention = true;
  pushRow(ch, row, true);
}

/* ---------- Moderation (Twitch Helix) ---------- */
const base = (ch) => {
  if (!S.user) throw new Error('Bitte zuerst anmelden');
  if (!ch.id) throw new Error('Kanal ist noch nicht verbunden');
  return { broadcaster_id: ch.id, moderator_id: S.user.id };
};
const mod = {
  async run(ch, fn) {
    try { await fn(); } catch (e) { addSystem(ch, 'Fehlgeschlagen: ' + e.message, 'err'); }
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
async function runCommand(ch, text) {
  const [cmd, ...a] = text.slice(1).trim().split(/\s+/);
  const c = cmd.toLowerCase();
  const target = async () => {
    const l = (a[0] || '').replace(/^@/, '').toLowerCase();
    if (!l) throw new Error('Benutzername fehlt');
    const j = await helix('GET', '/users', { login: l });
    if (!j.data[0]) throw new Error('Benutzer nicht gefunden');
    return j.data[0].id;
  };
  await mod.run(ch, async () => {
    switch (c) {
      case 'timeout': await mod.timeout(ch, await target(), parseDur(a[1]) || 600, a.slice(2).join(' ')); break;
      case 'ban': await mod.ban(ch, await target(), a.slice(1).join(' ')); break;
      case 'unban': case 'untimeout': await mod.unban(ch, await target()); break;
      case 'delete': if (!a[0]) throw new Error('Nachrichten-ID fehlt'); await mod.del(ch, a[0]); break;
      case 'clear': await mod.del(ch); break;
      case 'slow': await mod.settings(ch, { slow_mode: true, slow_mode_wait_time: Math.min(Math.max(Number(a[0]) || 30, 3), 120) }); break;
      case 'slowoff': await mod.settings(ch, { slow_mode: false }); break;
      case 'subs': await mod.settings(ch, { subscriber_mode: true }); break;
      case 'subsoff': await mod.settings(ch, { subscriber_mode: false }); break;
      case 'emoteonly': await mod.settings(ch, { emote_mode: true }); break;
      case 'emoteonlyoff': await mod.settings(ch, { emote_mode: false }); break;
      case 'followers': await mod.settings(ch, { follower_mode: true, follower_mode_duration: parseDur(a[0] || '0m') ? Math.floor(parseDur(a[0]) / 60) : 0 }); break;
      case 'followersoff': await mod.settings(ch, { follower_mode: false }); break;
      default: throw new Error('Unbekannter Befehl /' + c);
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
function msgFromIrc(m, loginOverride) {
  const t = m.tags, login = loginOverride || m.prefix.split('!')[0];
  return {
    id: t.id, uid: t['user-id'], login, name: t['display-name'] || login,
    color: t.color, text: m.trailing || '', emotes: t.emotes, badges: t.badges,
    ts: Number(t['tmi-sent-ts']) || Date.now(), first: t['first-msg'] === '1',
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
      if (m.tags['room-id'] && !ch.id) { ch.id = m.tags['room-id']; loadChannelEmotes(ch); loadBadges(ch); refreshInfo(ch); }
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
      if (S.active === ch.name) updateToolbar();
      break;
    case 'PRIVMSG':
      if (ch) addMessage(ch, msgFromIrc(m));
      break;
    case 'USERNOTICE':
      if (!ch) break;
      if (m.tags['system-msg']) addSystem(ch, m.tags['system-msg'], m.tags['msg-id'] === 'raid' ? 'raid' : '');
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
  const ul = $('#chlist');
  ul.replaceChildren();
  for (const ch of S.channels.values()) {
    const li = el('li', ch.name === S.active ? 'sel' : '');
    li.append(el('span', 'nm', ch.name));
    if (ch.unread) li.append(el('span', 'dot' + (ch.mention ? ' m' : '')));
    const x = el('button', 'x', '×'); x.type = 'button'; x.title = 'Kanal entfernen';
    x.addEventListener('click', (e) => { e.stopPropagation(); removeChannel(ch.name); });
    li.append(x);
    li.addEventListener('click', () => selectChannel(ch.name));
    ul.append(li);
  }
  const sel = ul.querySelector('li.sel');
  if (sel) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  requestAnimationFrame(updateChev);
}
const horiz = () => S.prefs.dockChannels === 'top' || S.prefs.dockChannels === 'bottom';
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
  $('#input').placeholder = !ch ? 'Nachricht senden' : S.user ? `Nachricht an ${ch.name}` : 'Zum Schreiben bitte anmelden';
  $('#jump').hidden = true;
  hideSuggest();
  renderList();
  updateToolbar();
  renderReplyBar();
  renderInfo();
  if (ch && Date.now() - (ch.infoAt || 0) > 30000) refreshInfo(ch);
  if (ch) { if (ch.stick) ch.box.scrollTop = ch.box.scrollHeight; $('#input').focus(); }
}
function updateToolbar() {
  const ch = cur();
  const r = (ch && ch.room) || {};
  $('#modbar').hidden = !(ch && ch.me.mod);
  $('#bSlow').classList.toggle('on', Number(r.slow) > 0);
  $('#bSubs').classList.toggle('on', r['subs-only'] === '1');
  $('#bEmote').classList.toggle('on', r['emote-only'] === '1');
  $('#bFollow').classList.toggle('on', r['followers-only'] !== undefined && r['followers-only'] !== '-1');
}

/* ---------- User menu ---------- */
function closeMenu() { $('#menu').hidden = true; $('#usercard').hidden = true; }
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
  }
  menu.hidden = false;
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.min(e.clientX, innerWidth - w - 8) + 'px';
  menu.style.top = Math.min(e.clientY, innerHeight - h - 8) + 'px';
}

/* ---------- Input + autocomplete ---------- */
let sg = { items: [], i: 0, start: 0, end: 0 };
function hideSuggest() { sg.items = []; $('#suggest').hidden = true; }
function renderSuggest() {
  const box = $('#suggest');
  box.replaceChildren();
  sg.items.forEach((it, idx) => {
    const d = el('div', idx === sg.i ? 'sel' : '');
    if (it.url) { const i = el('img'); i.src = it.url; i.alt = ''; d.append(i); }
    d.append(el('span', null, it.text));
    d.addEventListener('mousedown', (e) => { e.preventDefault(); sg.i = idx; acceptSuggest(); });
    box.append(d);
  });
  box.hidden = false;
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
    const all = [...ch.emotes.values(), ...S.globalEmotes.values()];
    const starts = all.filter((e) => e.name.toLowerCase().startsWith(p));
    const inc = all.filter((e) => !e.name.toLowerCase().startsWith(p) && e.name.toLowerCase().includes(p));
    list = [...starts, ...inc].slice(0, 12).map((e) => ({ text: e.name, url: e.url }));
  }
  if (!list.length) return false;
  sg = { items: list, i: 0, start: pos - w.length, end: pos };
  renderSuggest();
  return true;
}
function moveSuggest(d) {
  sg.i = (sg.i + d + sg.items.length) % sg.items.length;
  renderSuggest();
}
function acceptSuggest() {
  const inp = $('#input'), it = sg.items[sg.i];
  if (!it) return;
  const v = inp.value;
  inp.value = v.slice(0, sg.start) + it.text + ' ' + v.slice(sg.end);
  const c = sg.start + it.text.length + 1;
  inp.setSelectionRange(c, c);
  hideSuggest();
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
  if (rt && !new RegExp('^@' + esc(rt.login) + '(?![\\w])', 'i').test(body)) body = '@' + rt.login + ' ' + body;
  S.ws.send((rt ? `@reply-parent-msg-id=${rt.id} ` : '') + `PRIVMSG #${ch.name} :${body}`);
  addMessage(ch, {
    login: S.user.login, name: S.user.login, color: ch.me.color, badges: ch.me.badges, text: body, ts: Date.now(), self: true,
    reply: rt ? { id: rt.id, login: rt.login, name: rt.name, body: rt.text } : null
  });
  ch.replyTo = null;
  renderReplyBar();
}

/* ---------- Wire up UI ---------- */
function bindUI() {
  $('#wMin').onclick = () => api.minimize();
  $('#wMax').onclick = () => api.maximize();
  api.onMaxState((v) => $('#winctl').classList.toggle('max', v));
  api.isMaximized().then((v) => $('#winctl').classList.toggle('max', v));
  $('#addform').addEventListener('submit', (e) => {
    e.preventDefault();
    if (addChannel($('#addch').value)) $('#addch').value = '';
    else $('#addch').select();
  });
  $('#accBtn').onclick = openLogin;
  $('#wClose').onclick = () => api.close();
  $('#loginLater').onclick = () => { $('#overlay').hidden = true; };
  $('#loginGo').onclick = doLogin;
  $('#clientId').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
  $('#devLink').addEventListener('click', (e) => { e.preventDefault(); api.openExternal('https://dev.twitch.tv/console/apps'); });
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
      if (e.key === 'Enter') { e.preventDefault(); acceptSuggest(); return; }
      if (e.key === 'Escape') { e.preventDefault(); hideSuggest(); return; }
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
}
const savePrefs = () => api.setConfig({ prefs: S.prefs, profileId: S.user ? S.user.id : null });
function recolor() {
  document.querySelectorAll('.name').forEach((b) => { clearPaint(b); applyPaint(b); });
}
function applySizes() {
  const r = document.documentElement.style;
  r.setProperty('--dockW', S.prefs.dockW + 'px');
  r.setProperty('--dockH', S.prefs.dockH + 'px');
  const vert = S.prefs.dockChannels === 'left' || S.prefs.dockChannels === 'right';
  const app = $('#app');
  if (vert && S.prefs.dockW < 160) app.dataset.narrow = ''; else delete app.dataset.narrow;
  requestAnimationFrame(updateChev);
}
function applyDocks() {
  const d = S.prefs.dockChannels;
  $('#app').dataset.dock = d;
  const mb = $('#modbar');
  if (S.prefs.dockMod === 'foot') { $('#composer').prepend(mb); mb.classList.add('foot'); }
  else { $('#chhead').append(mb); mb.classList.remove('foot'); }
}
function applyPrefs() {
  const p = S.prefs, root = document.documentElement;
  if (p.theme === 'system') delete root.dataset.theme; else root.dataset.theme = p.theme;
  root.style.setProperty('--fs', p.fontSize + 'px');
  if (p.dividers) root.dataset.dividers = '1'; else delete root.dataset.dividers;
  buildMention();
  applySizes();
  applyDocks();
  recolor();
  const ch = cur();
  if (ch && ch.stick) ch.box.scrollTop = ch.box.scrollHeight;
}
darkMq.addEventListener('change', () => { if (S.prefs.theme === 'system') recolor(); });

function renderSettings() {
  document.querySelectorAll('#segTheme button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.prefs.theme));
  $('#fsRange').value = S.prefs.fontSize;
  $('#paintsChk').checked = S.prefs.paints;
  $('#divChk').checked = S.prefs.dividers;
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
}
function changePrefs() { applyPrefs(); renderSettings(); savePrefs(); }
function openSettings() { renderSettings(); $('#settings').hidden = false; $('#setDone').focus(); }
function closeSettings() { $('#settings').hidden = true; }

function bindSettings() {
  $('#setBtn').onclick = openSettings;
  $('#setDone').onclick = closeSettings;
  $('#settings').addEventListener('mousedown', (e) => { if (e.target.id === 'settings') closeSettings(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSettings(); });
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
  $('#setLogout').onclick = () => { logout(); renderSettings(); };
  $('#setLogin').onclick = openLogin;
  $('#paintsChk').addEventListener('change', (e) => { S.prefs.paints = e.target.checked; changePrefs(); });
  $('#dockReset').onclick = () => { Object.assign(S.prefs, { dockChannels: 'left', dockMod: 'head', dockW: 230, dockH: 50 }); changePrefs(); };
  const rz = $('#sideResizer');
  rz.addEventListener('dblclick', () => { S.prefs.dockW = 230; S.prefs.dockH = 50; applySizes(); savePrefs(); });
  rz.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const d = S.prefs.dockChannels;
    document.body.classList.add('dragging');
    const move = (ev) => {
      const W = innerWidth, H = innerHeight;
      const v = d === 'left' ? ev.clientX : d === 'right' ? W - ev.clientX : d === 'top' ? ev.clientY : H - ev.clientY;
      if (d === 'left' || d === 'right') S.prefs.dockW = Math.round(Math.min(420, Math.max(110, v)));
      else S.prefs.dockH = Math.round(Math.min(160, Math.max(34, v)));
      applySizes();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      document.body.classList.remove('dragging');
      savePrefs();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
  });

  $('#dockHandle').addEventListener('pointerdown', (e) => startDockDrag('channels', e));
  $('#modGrip').addEventListener('pointerdown', (e) => startDockDrag('mod', e));
}

function startDockDrag(kind, e) {
  if (e.button !== 0) return;
  e.preventDefault();
  const pv = $('#dockPreview');
  let target = null, cancelled = false;
  document.body.classList.add('dragging');
  const place = (x, y, w, h) => Object.assign(pv.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
  const move = (ev) => {
    const W = innerWidth, H = innerHeight, x = ev.clientX, y = ev.clientY;
    if (kind === 'channels') {
      const d = { left: x, right: W - x, top: y, bottom: H - y };
      target = Object.keys(d).reduce((a, b) => (d[b] < d[a] ? b : a));
      if (target === 'left') place(0, 0, S.prefs.dockW, H);
      else if (target === 'right') place(W - S.prefs.dockW, 0, S.prefs.dockW, H);
      else if (target === 'top') place(0, 0, W, S.prefs.dockH);
      else place(0, H - S.prefs.dockH, W, S.prefs.dockH);
    } else {
      target = y < H / 2 ? 'head' : 'foot';
      if (target === 'head') place(0, 0, W, 46); else place(0, H - 80, W, 44);
    }
    pv.hidden = false;
  };
  const end = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('keydown', key);
    document.body.classList.remove('dragging');
    pv.hidden = true;
    if (target && !cancelled) {
      if (kind === 'channels') S.prefs.dockChannels = target; else S.prefs.dockMod = target;
      applyPrefs(); savePrefs();
    }
  };
  const key = (ev) => { if (ev.key === 'Escape') { cancelled = true; end(); } };
  window.addEventListener('pointermove', move);
  window.addEventListener('keydown', key);
  window.addEventListener('pointerup', end, { once: true });
}

/* ---------- Kanal-Titel / Live-Status ---------- */
async function refreshInfo(ch) {
  if (!S.user || !ch.id) return;
  try {
    const [c, st] = await Promise.all([
      helix('GET', '/channels', { broadcaster_id: ch.id }),
      helix('GET', '/streams', { user_id: ch.id })
    ]);
    const ci = c.data[0] || {}, live = st.data[0];
    ch.info = { title: ci.title || '', game: ci.game_name || '', live: !!live, viewers: live ? live.viewer_count : 0 };
    ch.infoAt = Date.now();
    if (S.active === ch.name) renderInfo();
  } catch { /* ignore */ }
}
function renderInfo() {
  const ch = cur(), box = $('#chinfo');
  box.replaceChildren();
  box.title = '';
  if (!ch) return;
  if (!ch.info) { if (!S.user) box.textContent = 'Titel nach der Anmeldung sichtbar'; return; }
  const i = ch.info;
  if (i.live) { box.append(el('span', 'livedot'), document.createTextNode(i.viewers.toLocaleString('de-DE') + ' · ')); }
  else box.append(document.createTextNode('Offline · '));
  const txt = [i.game, i.title].filter(Boolean).join(' — ');
  box.append(document.createTextNode(txt));
  box.title = txt;
}
setInterval(() => { const ch = cur(); if (ch) refreshInfo(ch); }, 60000);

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
async function openUserCard(e, ch, m) {
  e.preventDefault(); e.stopPropagation();
  $('#menu').hidden = true;
  const card = $('#usercard');
  card.replaceChildren();
  const head = el('div', 'uc-head');
  const av = el('img', 'uc-av'); av.alt = '';
  const names = el('div', 'uc-names');
  const nm = el('span', 'uc-name name', m.name);
  nm.dataset.raw = m.color || ''; nm.dataset.login = m.login; nm.dataset.uid = m.uid || '';
  clearPaint(nm); applyPaint(nm);
  const sub = el('div', 'uc-sub', m.login.toLowerCase() === m.name.toLowerCase() ? '' : '@' + m.login);
  names.append(nm, sub);
  head.append(av, names);
  card.append(head);
  const desc = el('div', 'uc-desc'); card.append(desc);

  const add = (parent, label, fn, cls) => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', () => { card.hidden = true; fn(); }); parent.append(b); };
  const sec = (title) => { const s = el('div', 'uc-sec'); s.append(el('h4', null, title)); card.append(s); return s; };

  const links = sec('Aktionen'), lb = el('div', 'uc-btns'); links.append(lb);
  add(lb, '@ erwähnen', () => { const i = $('#input'); i.value += (i.value && !i.value.endsWith(' ') ? ' ' : '') + '@' + m.login + ' '; i.focus(); });
  add(lb, 'Auf Twitch öffnen', () => api.openExternal('https://www.twitch.tv/' + encodeURIComponent(m.login)));
  if (ch.me.mod && m.uid && (!S.user || m.login !== S.user.login)) {
    const ms = sec('Moderation'), mb = el('div', 'uc-btns'); ms.append(mb);
    [['1 Min', 60], ['10 Min', 600], ['1 Std', 3600], ['1 Tag', 86400]].forEach(([t, secs]) => add(mb, 'Timeout ' + t, () => mod.timeout(ch, m.uid, secs)));
    add(mb, 'Bannen', () => mod.ban(ch, m.uid), 'danger');
    add(mb, 'Entbannen', () => mod.unban(ch, m.uid));
  }
  const rows = [...ch.box.querySelectorAll('.msg')].filter((r) => r.dataset.login === m.login).slice(-10);
  const hs = sec('Letzte Nachrichten (' + rows.length + ')'), hist = el('div', 'uc-hist'); hs.append(hist);
  if (!rows.length) hist.append(el('div', null, 'Keine Nachrichten im Verlauf.'));
  for (const r of rows) {
    const d = el('div', r.classList.contains('deleted') || r.classList.contains('purged') ? 'gone' : '');
    d.append(el('span', 't', r.querySelector('.time').textContent), document.createTextNode(r.querySelector('.body').textContent));
    hist.append(d);
  }
  card.hidden = false;
  const place = () => {
    const w = card.offsetWidth, h = card.offsetHeight;
    card.style.left = Math.max(8, Math.min(e.clientX, innerWidth - w - 8)) + 'px';
    card.style.top = Math.max(8, Math.min(e.clientY, innerHeight - h - 8)) + 'px';
  };
  place();
  if (S.user && m.uid) {
    try {
      const u = await userProfile(m.uid);
      if (u && !card.hidden && nm.dataset.uid === m.uid) {
        if (u.profile_image_url && u.profile_image_url.startsWith('https://static-cdn.jtvnw.net/')) av.src = u.profile_image_url;
        const bits = [];
        if (u.created_at) bits.push('Konto seit ' + new Date(u.created_at).toLocaleDateString('de-DE'));
        if (u.broadcaster_type === 'partner') bits.push('Partner');
        else if (u.broadcaster_type === 'affiliate') bits.push('Affiliate');
        sub.textContent = [sub.textContent, bits.join(' · ')].filter(Boolean).join(' · ');
        desc.textContent = u.description || '';
        place();
      }
    } catch { /* ignore */ }
  }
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
  S.prefs = { ...S.prefs, ...(S.cfg.prefs || {}) };
  bindUI();
  bindChev();
  bindSettings();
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
  if (!S.user && !S.cfg.channels.length) $('#overlay').hidden = false;
})();
