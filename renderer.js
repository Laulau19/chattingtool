'use strict';
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const PAL = ['#FF4D4D', '#FF8A3D', '#E6B800', '#4CD964', '#32ADE6', '#5E5CE6', '#BF5AF2', '#FF5C93', '#2EC4B6', '#A3D977'];
const S = {
  cfg: {}, token: null, user: null, clientId: '',
  channels: new Map(), active: null,
  ws: null, joined: false, retry: 0,
  globalEmotes: new Map(), badges: new Map(), badgesLoaded: false,
  sent: [], sentIdx: 0,
  prefs: { theme: 'system', fontSize: 14, aliases: [], dockChannels: 'left', dockMod: 'head' },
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
  $('#accBtn').textContent = S.user ? 'Abmelden' : 'Anmelden';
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
  connect();
  for (const ch of S.channels.values()) { ch.emotes.clear(); if (ch.id) loadBadges(ch); }
}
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
  pushRow(ch, el('div', 'sys' + (kind === 'err' ? ' err' : ''), text), false);
}
function addMessage(ch, m) {
  let text = m.text, action = false;
  if (text.startsWith('\x01ACTION ')) { action = true; text = text.slice(8).replace(/\x01$/, ''); }
  const row = el('div', 'msg' + (action ? ' action' : ''));
  if (m.id) row.dataset.id = m.id;
  row.dataset.login = m.login;
  if (m.uid) row.dataset.uid = m.uid;
  row.append(el('span', 'time', fmtTime(m.ts)));
  const bw = el('span', 'badges');
  for (const b of (m.badges || '').split(',').filter(Boolean)) {
    const u = ch.badges.get(b) || S.badges.get(b);
    if (u) { const i = el('img', 'badge'); i.src = u; i.alt = ''; bw.append(i); }
  }
  row.append(bw);
  const color = fixColor(m.color, m.login);
  const name = el('button', 'name', m.name);
  name.type = 'button'; name.style.color = color; name.dataset.raw = m.color || ''; name.dataset.login = m.login;
  name.addEventListener('click', (e) => openUserMenu(e, ch, m));
  row.append(name);
  if (!action) row.append(document.createTextNode(': '));
  else row.append(document.createTextNode(' '));
  const body = el('span', 'body');
  if (action) body.style.color = color;
  body.append(buildContent(ch, text, m.emotes));
  row.append(body);
  let mention = false;
  if (!m.self && S.mentionRe && S.mentionRe.test(text)) { row.classList.add('mention'); mention = true; }
  if (m.id && m.uid && (!S.user || m.login !== S.user.login)) {
    const act = el('span', 'mod-actions');
    [['Löschen', () => mod.del(ch, m.id)], ['10 Min', () => mod.timeout(ch, m.uid, 600)], ['Bann', () => mod.ban(ch, m.uid)]].forEach(([t, f]) => {
      const b = el('button', null, t); b.type = 'button'; b.addEventListener('click', f); act.append(b);
    });
    row.append(act);
  }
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
      if (m.tags['room-id'] && !ch.id) { ch.id = m.tags['room-id']; loadChannelEmotes(ch); loadBadges(ch); }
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
    case 'PRIVMSG': {
      if (!ch) break;
      const login = m.prefix.split('!')[0];
      addMessage(ch, {
        id: m.tags.id, uid: m.tags['user-id'], login, name: m.tags['display-name'] || login,
        color: m.tags.color, text: m.trailing || '', emotes: m.tags.emotes, badges: m.tags.badges,
        ts: Number(m.tags['tmi-sent-ts']) || Date.now()
      });
      break;
    }
    case 'USERNOTICE':
      if (!ch) break;
      if (m.tags['system-msg']) addSystem(ch, m.tags['system-msg']);
      if (m.trailing) {
        const login = m.tags.login || 'unbekannt';
        addMessage(ch, {
          id: m.tags.id, uid: m.tags['user-id'], login, name: m.tags['display-name'] || login,
          color: m.tags.color, text: m.trailing, emotes: m.tags.emotes, badges: m.tags.badges,
          ts: Number(m.tags['tmi-sent-ts']) || Date.now()
        });
      }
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
const saveChannels = () => api.setConfig({ channels: [...S.channels.keys()] });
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
function closeMenu() { $('#menu').hidden = true; }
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
function updateSuggest() {
  const inp = $('#input'), ch = cur();
  const pos = inp.selectionStart;
  const m = /(\S+)$/.exec(inp.value.slice(0, pos));
  if (!ch || !m || m[1].length < 2) return hideSuggest();
  const w = m[1], p = w.toLowerCase().replace(/^@/, '');
  let list;
  if (w[0] === '@') {
    list = [...ch.chatters].filter((n) => n.startsWith(p)).slice(0, 8).map((n) => ({ text: '@' + n }));
  } else {
    const all = [...ch.emotes.values(), ...S.globalEmotes.values()];
    const starts = all.filter((e) => e.name.toLowerCase().startsWith(p));
    const inc = all.filter((e) => !e.name.toLowerCase().startsWith(p) && e.name.toLowerCase().includes(p));
    list = [...starts, ...inc].slice(0, 8).map((e) => ({ text: e.name, url: e.url }));
  }
  if (!list.length) return hideSuggest();
  sg = { items: list, i: 0, start: pos - w.length, end: pos };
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
  const body = /^\/me\s/i.test(text) ? '\x01ACTION ' + text.slice(4) + '\x01' : text;
  S.ws.send(`PRIVMSG #${ch.name} :${body}`);
  addMessage(ch, { login: S.user.login, name: S.user.login, color: ch.me.color, badges: ch.me.badges, text: body, ts: Date.now(), self: true });
}

/* ---------- Wire up UI ---------- */
function bindUI() {
  $('#wClose').onclick = () => api.close();
  $('#wMin').onclick = () => api.minimize();
  $('#wMax').onclick = () => api.maximize();
  $('#addform').addEventListener('submit', (e) => {
    e.preventDefault();
    if (addChannel($('#addch').value)) $('#addch').value = '';
    else $('#addch').select();
  });
  $('#accBtn').onclick = () => { if (S.user) logout(); else { $('#clientId').value = S.cfg.clientId || ''; $('#overlay').hidden = false; } };
  $('#loginLater').onclick = () => { $('#overlay').hidden = true; };
  $('#loginGo').onclick = doLogin;
  $('#clientId').addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
  $('#devLink').addEventListener('click', (e) => { e.preventDefault(); api.openExternal('https://dev.twitch.tv/console/apps'); });
  $('#jump').onclick = () => { const ch = cur(); if (ch) { ch.box.scrollTop = ch.box.scrollHeight; ch.stick = true; } $('#jump').hidden = true; };
  document.addEventListener('click', closeMenu);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); hideSuggest(); } });

  const toggle = (btn, fn) => $(btn).addEventListener('click', () => { const ch = cur(); if (ch) fn(ch, ch.room); });
  toggle('#bSlow', (ch, r) => mod.settings(ch, Number(r.slow) > 0 ? { slow_mode: false } : { slow_mode: true, slow_mode_wait_time: 30 }));
  toggle('#bSubs', (ch, r) => mod.settings(ch, { subscriber_mode: r['subs-only'] !== '1' }));
  toggle('#bEmote', (ch, r) => mod.settings(ch, { emote_mode: r['emote-only'] !== '1' }));
  toggle('#bFollow', (ch, r) => mod.settings(ch, r['followers-only'] !== undefined && r['followers-only'] !== '-1' ? { follower_mode: false } : { follower_mode: true, follower_mode_duration: 0 }));
  toggle('#bClear', (ch) => { if (confirm('Den Chat von ' + ch.name + ' für alle leeren?')) mod.del(ch); });

  const inp = $('#input');
  inp.addEventListener('input', updateSuggest);
  inp.addEventListener('keydown', (e) => {
    const open = sg.items.length > 0 && !$('#suggest').hidden;
    if (open && e.key === 'Tab') { e.preventDefault(); acceptSuggest(); }
    else if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      sg.i = (sg.i + (e.key === 'ArrowDown' ? 1 : -1) + sg.items.length) % sg.items.length;
      renderSuggest();
    } else if (e.key === 'Enter') { e.preventDefault(); send(); }
    else if (!open && e.key === 'ArrowUp' && S.sent.length) { e.preventDefault(); S.sentIdx = Math.max(0, S.sentIdx - 1); inp.value = S.sent[S.sentIdx] || ''; }
    else if (!open && e.key === 'ArrowDown' && S.sent.length) { e.preventDefault(); S.sentIdx = Math.min(S.sent.length, S.sentIdx + 1); inp.value = S.sent[S.sentIdx] || ''; }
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
const savePrefs = () => api.setConfig({ prefs: S.prefs });
function recolor() {
  document.querySelectorAll('.name').forEach((b) => { b.style.color = fixColor(b.dataset.raw, b.dataset.login); });
}
function applyDocks() {
  const d = S.prefs.dockChannels;
  $('#app').dataset.dock = d;
  const lights = $('.lights');
  if (d === 'left' || d === 'top') $('.side-top').append(lights); else $('#chhead').prepend(lights);
  const mb = $('#modbar');
  if (S.prefs.dockMod === 'foot') { $('#composer').prepend(mb); mb.classList.add('foot'); }
  else { $('#chhead').append(mb); mb.classList.remove('foot'); }
}
function applyPrefs() {
  const p = S.prefs, root = document.documentElement;
  if (p.theme === 'system') delete root.dataset.theme; else root.dataset.theme = p.theme;
  root.style.setProperty('--fs', p.fontSize + 'px');
  buildMention();
  applyDocks();
  recolor();
  const ch = cur();
  if (ch && ch.stick) ch.box.scrollTop = ch.box.scrollHeight;
}
darkMq.addEventListener('change', () => { if (S.prefs.theme === 'system') recolor(); });

function renderSettings() {
  document.querySelectorAll('#segTheme button').forEach((b) => b.classList.toggle('on', b.dataset.v === S.prefs.theme));
  $('#fsRange').value = S.prefs.fontSize;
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
  $('#dockReset').onclick = () => { S.prefs.dockChannels = 'left'; S.prefs.dockMod = 'head'; changePrefs(); };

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
      if (target === 'left') place(0, 0, 230, H);
      else if (target === 'right') place(W - 230, 0, 230, H);
      else if (target === 'top') place(0, 0, W, 50);
      else place(0, H - 50, W, 50);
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
  bindSettings();
  bindUpdates();
  applyPrefs();
  if (S.token) await validate();
  updateAccount();
  for (const n of S.cfg.channels || []) addChannel(n, false, false);
  const first = [...S.channels.keys()][0];
  selectChannel(first || null);
  loadGlobalEmotes();
  connect();
  if (!S.user && !S.cfg.channels.length) $('#overlay').hidden = false;
})();
