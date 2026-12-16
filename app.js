/* RoboLernen – persönliche Lern-App (PWA, ohne Framework, ohne Build-Schritt).
 * Gerüst (Logik und Engines) ist fest, Inhalte kommen als Module: content/<thema>/<stufe>.json oder als importiertes Modulpaket.
 * Fortschritt bleibt lokal im Browser (localStorage).
 */
'use strict';

const STORE_KEY = 'robolernen.v1';
const LEVELS = { beginner: 'Beginner', fortgeschritten: 'Fortgeschritten', experte: 'Experte' };
// Leitner-Fächer 1..6: Abstand in Tagen bis zur nächsten Wiederholung nach richtiger Antwort.
const INTERVALS = [0, 1, 3, 7, 16, 35, 90];
const SESSION_SIZE = 10;
const NEW_PER_SESSION = 7;

const $view = document.getElementById('view');
const $title = document.getElementById('title');
const $back = document.getElementById('back');
const $streak = document.getElementById('streak');

let topics = [];
const contentCache = {};

/* ---------- Speicher ---------- */
function loadStore() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}
let store = Object.assign({ items: {}, days: [], version: 1 }, loadStore());
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch { /* Speicher gesperrt: Fortschritt gilt nur bis zum Schließen */ } }

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
function markLearnedToday() {
  const t = today();
  if (!store.days.includes(t)) { store.days.push(t); store.days = store.days.slice(-400); save(); }
  renderStreak();
}
function streakCount() {
  const set = new Set(store.days);
  let n = 0, d = today();
  if (!set.has(d)) d = addDays(d, -1); // heute noch nicht gelernt: Serie von gestern zählt weiter
  while (set.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
function renderStreak() { const n = streakCount(); $streak.textContent = n ? `🔥 ${n}` : ''; }

/* Antwort bewerten: richtig = ein Fach höher, falsch = zurück in Fach 1 (heute fällig). */
function grade(key, correct) {
  const it = store.items[key] || { box: 0, right: 0, wrong: 0 };
  if (correct) { it.box = Math.min(it.box + 1, INTERVALS.length - 1); it.right++; }
  else { it.box = 1; it.wrong++; }
  it.due = addDays(today(), correct ? INTERVALS[it.box] : 0);
  it.last = today();
  store.items[key] = it;
  save();
  markLearnedToday();
}
function isDue(key) { const it = store.items[key]; return !it || !it.due || it.due <= today(); }
function isNew(key) { return !store.items[key]; }

/* ---------- Inhalte und Module ----------
 * Ein Modul = ein Thema mit seinen Datendateien (<stufe>.json, optional tree.json, optional Szenarien).
 * Quellen:
 *  1. eingebaut: content/topics.json + content/<id>/... im Repository (kommt automatisch mit jedem Update der Seite)
 *  2. importiert: Modulpaket (eine JSON-Datei, Format "robolernen-modul") per Link oder Datei, lokal gespeichert
 * Engines (Leitfaden/Karten/Quiz, Befehlsbaum, Terminal) gehören zum festen Gerüst; Module liefern nur Daten.
 */
const PACK_KEY = 'robolernen.module.v1';
const PACK_FORMAT = 'robolernen-modul';
function loadPacks() { try { return JSON.parse(localStorage.getItem(PACK_KEY)) || {}; } catch { return {}; } }
let packs = loadPacks();
function fmtDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  if (!d) return iso;
  const mon = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][m - 1];
  return `${d}. ${mon}${y !== new Date().getFullYear() ? ' ' + y : ''}`;
}
function savePacks() { localStorage.setItem(PACK_KEY, JSON.stringify(packs)); }

async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}
let builtinTopics = [];
async function loadTopics() {
  builtinTopics = (await getJSON('content/topics.json')).topics.map(t => Object.assign({}, t, { _src: 'eingebaut' }));
  mergeTopics();
}
function mergeTopics() {
  const imported = Object.values(packs).map(p => Object.assign({ prio: 50, group: 'Importiert', icon: '📦', levels: {} }, p.topic, { _src: 'import' }));
  const ids = new Set(imported.map(t => t.id));
  topics = builtinTopics.filter(t => !ids.has(t.id)).concat(imported); // importiertes Modul ersetzt gleichnamiges eingebautes
  for (const k of Object.keys(contentCache)) delete contentCache[k];
}
function topicById(id) { return topics.find(t => t.id === id); }
function readyLevels(t) { return Object.keys(LEVELS).filter(l => t.levels && t.levels[l] === 'fertig'); }
/* Eine Datei eines Moduls lesen, egal woher es kommt. */
async function moduleFile(id, file) {
  const p = packs[id];
  if (p) {
    if (!p.files[file]) throw new Error(`Modul ${id}: ${file} fehlt im Paket`);
    return JSON.parse(JSON.stringify(p.files[file]));
  }
  return getJSON(`content/${id}/${file}`);
}
async function loadContent(id, level) {
  const t = topicById(id);
  level = level || (t && readyLevels(t)[0]) || 'beginner';
  const k = `${id}/${level}`;
  if (!contentCache[k]) {
    const c = await moduleFile(id, `${level}.json`);
    c.id = c.id || id; c.level = c.level || level;
    if (t && t.baum) c.tree = await moduleFile(id, 'tree.json');
    contentCache[k] = c;
  }
  return contentCache[k];
}
/* Terminal-Szenarien: eingebaute plus die aus importierten Modulen. */
async function loadSzenarien() {
  let base = [];
  try { base = (await getJSON('content/terminal/szenarien.json')).szenarien; } catch (e) { console.warn(e); }
  return base.concat(...Object.values(packs).map(p => p.szenarien || []));
}

/* Paket prüfen und säubern, bevor es gespeichert wird. */
function checkPack(p, quelle) {
  if (!p || p.format !== PACK_FORMAT) throw new Error('Das ist kein RoboLernen-Modulpaket (format fehlt).');
  const t = p.topic || {};
  if (!/^[a-z0-9-]{2,40}$/.test(t.id || '')) throw new Error('Modul-ID fehlt oder ist ungültig (nur a-z, 0-9, Bindestrich).');
  if (!t.title) throw new Error('Modul hat keinen Titel.');
  if (!p.files || typeof p.files !== 'object') throw new Error('Paket enthält keine Dateien.');
  for (const l of readyLevels(t)) if (!p.files[`${l}.json`]) throw new Error(`Stufe ${l} ist fertig, aber ${l}.json fehlt.`);
  if (t.baum && !p.files['tree.json']) throw new Error('baum ist gesetzt, aber tree.json fehlt.');
  // Farben landen in style-Attributen: nur echte Farbwerte zulassen.
  const tree = p.files['tree.json'];
  if (tree && tree.kategorien) for (const c of Object.values(tree.kategorien)) if (!/^#[0-9a-fA-F]{3,8}$/.test(c.farbe || '')) c.farbe = '#94a3b8';
  const szen = Array.isArray(p.szenarien) ? p.szenarien.map(s => Object.assign({}, s, { id: `${t.id}-${s.id}` })) : [];
  return { topic: t, files: p.files, szenarien: szen, version: String(p.version || '1'), quelle: quelle || '', importiert: today() };
}
function installPack(p, quelle) { const pk = checkPack(p, quelle); packs[pk.topic.id] = pk; savePacks(); mergeTopics(); return pk; }
async function installFromUrl(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Laden fehlgeschlagen (${r.status}).`);
  return installPack(await r.json(), url);
}
/* Im Hintergrund alle fertigen Module laden, damit sie offline da sind (der Service Worker speichert mit). */
async function warmCache() {
  for (const t of topics) for (const l of readyLevels(t)) { try { await loadContent(t.id, l); } catch (e) { console.warn(e); } }
  try { await loadSzenarien(); } catch { /* egal */ }
}

/* Alle abfragbaren Einheiten eines Themas: Lernkarten, Quizfragen und Spicklisten-Einträge. */
function itemsOf(c) {
  const out = [];
  // Befehle bauen zuerst: das ist die bevorzugte Lernform für CLI-Themen.
  if (c.tree) (c.tasks || []).forEach(x => out.push({ kind: 'build', key: `${c.id}:${c.level}:build:${x.id}`, topic: c.id, data: x, tree: c.tree }));
  (c.cards || []).forEach(x => out.push({ kind: 'card', key: `${c.id}:${c.level}:card:${x.id}`, topic: c.id, data: x }));
  (c.quiz || []).forEach(x => out.push({ kind: 'quiz', key: `${c.id}:${c.level}:quiz:${x.id}`, topic: c.id, data: x }));
  (c.cheats || []).forEach(x => out.push({ kind: 'cheat', key: `${c.id}:${c.level}:cheat:${x.id}`, topic: c.id, data: x }));
  return out;
}
function mastery(items) {
  if (!items.length) return 0;
  const m = items.filter(i => (store.items[i.key] || {}).box >= 3).length;
  return Math.round(100 * m / items.length);
}

/* ---------- Hilfen ---------- */
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
/* Kleines Markdown: `code`, **fett**, Codeblöcke mit ```, Listen mit "- ", Absätze. */
function md(src) {
  const blocks = String(src || '').split(/```/);
  return blocks.map((b, i) => {
    if (i % 2 === 1) return `<pre><code>${esc(b.replace(/^\w*\n/, '').replace(/\n$/, ''))}</code></pre>`;
    return b.split(/\n{2,}/).map(par => {
      const lines = par.split('\n').filter(l => l.trim() !== '');
      if (!lines.length) return '';
      if (lines.every(l => /^\s*- /.test(l))) return `<ul>${lines.map(l => `<li>${inline(l.replace(/^\s*- /, ''))}</li>`).join('')}</ul>`;
      return `<p>${lines.map(inline).join('<br>')}</p>`;
    }).join('');
  }).join('');
}
/* Nur Inline-Formatierung (für Fragen und Kartenvorderseiten). */
function inline(s) { return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'); }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function setHeader(title, backTo) {
  $title.textContent = title;
  $back.hidden = !backTo;
  $back.onclick = () => { location.hash = backTo; };
  window.scrollTo(0, 0);
}
function h(html) { $view.innerHTML = html; }

/* ---------- Ansichten ---------- */
async function viewHome() {
  setHeader('RoboLernen', null);
  const ready = topics.filter(t => readyLevels(t).length);
  const contents = await Promise.all(ready.map(t => loadContent(t.id)));
  const all = contents.flatMap(itemsOf);
  const due = all.filter(i => !isNew(i.key) && isDue(i.key)).length;
  const fresh = all.filter(i => isNew(i.key)).length;
  const mastered = new Map(contents.map(c => [c.id, mastery(itemsOf(c))]));

  const tiles = topics.slice().sort((a, b) => a.prio - b.prio).map(t => {
    const ok = readyLevels(t).length > 0;
    const pct = mastered.get(t.id) || 0;
    return `<div class="tile ${ok ? '' : 'locked'}" ${ok ? `data-go="#/t/${t.id}"` : ''}>
      <span class="prio">${ok ? pct + ' %' : 'bald'}</span>
      <div class="ic">${esc(t.icon)}</div><div class="name">${esc(t.title)}</div>
      <div class="muted small">${esc(t.group)}</div>
      ${ok ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}
    </div>`;
  }).join('');

  h(`<div class="hero">
      <div class="muted small">Heute</div>
      <div class="big">${due} fällig · ${Math.min(fresh, NEW_PER_SESSION)} neu</div>
      <p class="muted small">Eine Runde = ${SESSION_SIZE} Fragen, gemischt aus Karten, Quiz und Befehlen. Dauert etwa 3 Minuten.</p>
      <button class="btn primary" data-go="#/mix">Runde starten</button>
      <button class="btn" data-go="#/terminal" style="margin-top:10px">🐧 Terminal-Training mit Kreismenü</button>
    </div>
    <h2>Themen</h2>
    <div class="grid">${tiles}</div>
    <h2>Mehr</h2>
    <button class="btn" data-go="#/module">📦 Module verwalten und hinzufügen</button>
    <button class="btn" data-go="#/daten" style="margin-top:10px">Fortschritt sichern oder zurücksetzen</button>
    <p class="muted small" style="margin-top:14px">Alles bleibt auf diesem Gerät. Graue Themen sind geplant. Neue Module kommen automatisch mit Updates der App oder per Link unter „Module“.</p>`);
}

async function viewTopic(id, tab = 'leitfaden') {
  const t = topicById(id);
  if (!t) return viewHome();
  const c = await loadContent(id);
  setHeader(t.title, '#/');
  const tabs = c.tree
    ? [['leitfaden', 'Leitfaden'], ['baum', 'Befehlsbaum'], ['bauen', 'Befehle bauen'], ['karten', 'Lernkarten'], ['quiz', 'Quiz'], ['spickliste', 'Spickliste']]
    : [['leitfaden', 'Leitfaden'], ['karten', 'Lernkarten'], ['quiz', 'Quiz'], ['spickliste', 'Spickliste']];
  const nav = `<div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" data-go="#/t/${id}/${k}">${l}</button>`).join('')}</div>`;
  const pct = mastery(itemsOf(c));
  const head = `<p class="muted small"><span class="badge">${LEVELS[c.level]}</span>${pct} % sicher · ${itemsOf(c).length} Einheiten</p>`;

  if (tab === 'leitfaden') {
    h(nav + head + `<div class="card"><p>${md(c.intro)}</p></div>` +
      (c.guide || []).map((s, i) => `<div class="card guide-sec"><h3>${i + 1}. ${esc(s.title)}</h3>${md(s.body)}</div>`).join('') +
      `<button class="btn primary" data-go="#/t/${id}/karten">Weiter zu den Lernkarten</button>`);
  } else if (tab === 'spickliste') {
    h(nav + head + `<input class="search" id="q" placeholder="Suchen, z. B. commit" autocomplete="off">
      <div id="list"></div>`);
    const renderList = (q = '') => {
      const ql = q.toLowerCase();
      const rows = (c.cheats || []).filter(x => !ql || JSON.stringify(x).toLowerCase().includes(ql));
      document.getElementById('list').innerHTML = rows.map(x => `<div class="card cheat">
        <div class="cmd mono">${esc(x.cmd)}</div>
        <div>${esc(x.what)}</div>
        <div class="detail">
          ${x.name ? `<div class="label">Warum heißt das so?</div><div>${esc(x.name)}</div>` : ''}
          ${x.example ? `<div class="label">Beispiel</div><pre><code>${esc(x.example)}</code></pre>` : ''}
          ${x.mnemonic ? `<div class="memo">${esc(x.mnemonic)}</div>` : ''}
        </div></div>`).join('') || '<p class="muted">Nichts gefunden.</p>';
    };
    renderList();
    document.getElementById('q').addEventListener('input', e => renderList(e.target.value));
    document.getElementById('list').addEventListener('click', e => { const el = e.target.closest('.cheat'); if (el) el.classList.toggle('open'); });
  } else if (tab === 'baum' && c.tree) {
    h(nav + `<p class="muted small">Wische durch die Zweige und baue frei einen Befehl. Darunter siehst du den ganzen Baum.</p><div id="bld"></div>
      <h2>Farbschlüssel</h2>${legend(c.tree)}<h2>Ganzer Baum</h2><div class="card">${fullTree(c.tree)}</div>`);
    mountBuilder(document.getElementById('bld'), c.tree, null, null);
  } else {
    const kind = tab === 'karten' ? ['card', 'cheat'] : tab === 'bauen' ? ['build'] : ['quiz'];
    const items = itemsOf(c).filter(i => kind.includes(i.kind));
    runSession(shuffle(items), `#/t/${id}/${tab}`, nav + head);
  }
}

async function viewMix() {
  setHeader('Runde', '#/');
  const ready = topics.filter(t => readyLevels(t).length);
  const all = (await Promise.all(ready.map(t => loadContent(t.id)))).flatMap(itemsOf);
  const due = shuffle(all.filter(i => !isNew(i.key) && isDue(i.key)))
    .sort((a, b) => (store.items[a.key].box - store.items[b.key].box));
  // Neue Einheiten reihum aus den Themen (nach Priorität), innerhalb eines Themas in Lernreihenfolge.
  const byTopic = ready.slice().sort((a, b) => a.prio - b.prio).map(t => all.filter(i => i.topic === t.id && isNew(i.key)));
  const fresh = [];
  for (let r = 0; byTopic.some(l => l.length > r); r++) byTopic.forEach(l => { if (l[r]) fresh.push(l[r]); });
  const pick = due.slice(0, SESSION_SIZE);
  for (const f of fresh) { if (pick.length >= SESSION_SIZE || pick.filter(p => isNew(p.key)).length >= NEW_PER_SESSION) break; pick.push(f); }
  if (!pick.length) {
    h(`<div class="done"><div class="big">✅</div><h3>Alles erledigt</h3><p class="muted">Heute ist nichts mehr fällig. Stöbere in der Spickliste oder lies einen Leitfaden.</p></div>
      <button class="btn primary" data-go="#/">Zur Übersicht</button>`);
    return;
  }
  runSession(shuffle(pick), '#/mix', '');
}

/* Eine Lernrunde: zeigt Einheiten nacheinander, falsch Beantwortetes kommt am Ende noch einmal. */
function runSession(queue, restartHash, header) {
  let idx = 0, right = 0, total = queue.length;
  const again = new Set();

  const next = () => {
    if (idx >= queue.length) return finish();
    const it = queue[idx];
    const t = topicById(it.topic);
    const top = header + `<div class="progress"><span>${idx + 1} / ${queue.length}</span><span>${esc(t ? t.icon + ' ' + t.title : '')}</span></div>`;
    if (it.kind === 'quiz') showQuiz(it, top);
    else if (it.kind === 'build') showBuild(it, top);
    else showFlash(it, top);
  };
  const answered = (it, ok) => {
    if (!again.has(it.key)) { grade(it.key, ok); if (ok) right++; }
    if (!ok && !again.has(it.key)) { again.add(it.key); queue.push(it); }
    idx++; next();
  };
  const showFlash = (it, top) => {
    const x = it.data;
    const front = it.kind === 'cheat' ? `Was macht <span class="mono">${esc(x.cmd)}</span>?` : inline(x.front);
    const back = it.kind === 'cheat'
      ? `<div>${esc(x.what)}</div>${x.name ? `<div class="label">Warum heißt das so?</div><div>${esc(x.name)}</div>` : ''}${x.example ? `<div class="label">Beispiel</div><pre><code>${esc(x.example)}</code></pre>` : ''}${x.mnemonic ? `<div class="memo">${esc(x.mnemonic)}</div>` : ''}`
      : `<div>${md(x.back)}</div>${x.mnemonic ? `<div class="memo">${esc(x.mnemonic)}</div>` : ''}`;
    h(top + `<div class="card flash" id="fc"><div class="front">${front}</div><div class="muted small tap">Tippen zum Umdrehen</div></div><div id="ans"></div>`);
    document.getElementById('fc').onclick = () => {
      const fc = document.getElementById('fc');
      if (fc.querySelector('.back')) return;
      fc.querySelector('.tap').remove();
      fc.insertAdjacentHTML('beforeend', `<div class="back">${back}</div>`);
      fc.style.cursor = 'default';
      document.getElementById('ans').innerHTML = `<div class="row"><button class="btn bad" id="no">Wusste ich nicht</button><button class="btn good" id="yes">Wusste ich</button></div>`;
      document.getElementById('no').onclick = () => answered(it, false);
      document.getElementById('yes').onclick = () => answered(it, true);
    };
  };
  const showQuiz = (it, top) => {
    const x = it.data;
    const opts = shuffle(x.options.map((o, i) => ({ o, ok: i === x.answer })));
    h(top + `<div class="card"><h3>${inline(x.q)}</h3>${opts.map((o, i) => `<button class="opt" data-i="${i}">${esc(o.o)}</button>`).join('')}<div id="ex"></div></div><div id="ans"></div>`);
    $view.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      const ok = opts[+b.dataset.i].ok;
      $view.querySelectorAll('.opt').forEach((bb, i) => { bb.disabled = true; if (opts[i].ok) bb.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      document.getElementById('ex').innerHTML = `<div class="explain">${ok ? '✅ Richtig. ' : '❌ Nicht ganz. '}${md(x.explain)}</div>${x.mnemonic ? `<div class="memo">${esc(x.mnemonic)}</div>` : ''}`;
      document.getElementById('ans').innerHTML = `<button class="btn primary" id="go">Weiter</button>`;
      document.getElementById('go').onclick = () => answered(it, ok);
    });
  };
  const showBuild = (it, top) => {
    h(top + '<div id="bld"></div>');
    mountBuilder(document.getElementById('bld'), it.tree, it.data, ok => answered(it, ok));
  };
  const finish = () => {
    h(header + `<div class="done"><div class="big">${right === total ? '🏆' : '💪'}</div>
      <h3>${right} von ${total} beim ersten Versuch richtig</h3>
      <p class="muted">Falsches kommt morgen wieder, Sicheres erst in ein paar Tagen.</p></div>
      <button class="btn primary" id="again">Noch eine Runde</button>
      <button class="btn" data-go="#/">Zur Übersicht</button>`);
    document.getElementById('again').onclick = () => { route(true); };
  };
  if (!queue.length) { h(header + '<p class="muted">Hier gibt es noch nichts.</p>'); return; }
  next();
}

function viewData() {
  setHeader('Fortschritt', '#/');
  const n = Object.keys(store.items).length;
  h(`<div class="card"><h3>Sichern</h3>
      <p class="muted small">${n} Einheiten mit Fortschritt. Kopiere den Text und bewahre ihn auf, zum Beispiel beim Wechsel des Handys.</p>
      <textarea id="exp" readonly>${esc(JSON.stringify(store))}</textarea></div>
    <div class="card"><h3>Wiederherstellen</h3>
      <textarea id="imp" placeholder="Gesicherten Text hier einfügen"></textarea>
      <button class="btn" id="doimp">Übernehmen</button><p id="impmsg" class="small"></p></div>
    <div class="card"><h3>Zurücksetzen</h3>
      <p class="muted small">Löscht den gesamten Lernfortschritt auf diesem Gerät.</p>
      <button class="btn bad" id="reset">Alles zurücksetzen</button><p id="resetmsg" class="small"></p></div>`);
  document.getElementById('doimp').onclick = () => {
    try {
      const s = JSON.parse(document.getElementById('imp').value);
      if (!s || typeof s.items !== 'object') throw new Error();
      store = Object.assign({ items: {}, days: [], version: 1 }, s); save(); renderStreak();
      document.getElementById('impmsg').textContent = 'Übernommen.';
    } catch { document.getElementById('impmsg').textContent = 'Das ist kein gültiger Sicherungstext.'; }
  };
  let armed = false;
  document.getElementById('reset').onclick = () => {
    if (!armed) { armed = true; document.getElementById('resetmsg').textContent = 'Wirklich? Zum Bestätigen noch einmal tippen.'; return; }
    store = { items: {}, days: [], version: 1 }; save(); renderStreak();
    document.getElementById('resetmsg').textContent = 'Zurückgesetzt.';
  };
}

function viewModules() {
  setHeader('Module', '#/');
  const row = t => {
    const p = packs[t.id];
    const lv = readyLevels(t).map(l => LEVELS[l]).join(', ') || 'geplant';
    return `<div class="card"><b>${esc(t.icon)} ${esc(t.title)}</b> <span class="badge">${t._src === 'import' ? 'importiert' : 'eingebaut'}</span>
      <div class="muted small">${esc(t.group || '')} · ${esc(lv)}${p ? ` · Version ${esc(p.version)} · seit ${esc(fmtDate(p.importiert))}` : ''}</div>
      ${p ? `<div class="row" style="margin-top:8px">${p.quelle ? `<button class="btn" data-upd="${esc(t.id)}">Aktualisieren</button>` : ''}<button class="btn bad" data-del="${esc(t.id)}">Entfernen</button></div>` : ''}</div>`;
  };
  const sorted = topics.slice().sort((a, b) => (a._src === b._src ? a.prio - b.prio : a._src === 'import' ? -1 : 1));
  h(`<div class="card"><h3>Modul hinzufügen</h3>
      <p class="muted small">Link zu einem Modulpaket (Endung .json), zum Beispiel aus dem GitHub-Repository unter <span class="mono">pakete/</span>. Oder eine Paketdatei vom Handy wählen.</p>
      <input class="search" id="murl" placeholder="https://…/modul.json" autocomplete="off" inputmode="url">
      <button class="btn primary" id="mload">Per Link laden</button>
      <label class="btn" style="margin-top:10px;display:block;text-align:center">Datei wählen<input type="file" id="mfile" accept=".json,application/json" hidden></label>
      <p id="mmsg" class="small"></p></div>
    <h2>Installierte Module</h2>${sorted.map(row).join('')}
    <p class="muted small">Eingebaute Module kommen mit jedem Update der App von selbst. Importierte Module liegen nur auf diesem Gerät; der Lernfortschritt bleibt beim Aktualisieren erhalten.</p>`);
  const msg = (t, ok) => { const m = document.getElementById('mmsg'); m.textContent = t; m.style.color = ok ? '' : '#f87171'; };
  document.getElementById('mload').onclick = async () => {
    const url = document.getElementById('murl').value.trim();
    if (!/^https:\/\//.test(url)) return msg('Bitte einen https-Link eingeben.');
    msg('Lade …', true);
    try { const p = await installFromUrl(url); msg(`${p.topic.title} installiert.`, true); setTimeout(viewModules, 600); } catch (e) { msg(e.message); }
  };
  document.getElementById('mfile').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const p = installPack(JSON.parse(await f.text()), ''); msg(`${p.topic.title} installiert.`, true); setTimeout(viewModules, 600); } catch (err) { msg(err.message || 'Datei ist kein gültiges JSON.'); }
  };
  $view.querySelectorAll('[data-upd]').forEach(b => b.onclick = async () => {
    try { const p = await installFromUrl(packs[b.dataset.upd].quelle); msg(`${p.topic.title} aktualisiert (Version ${p.version}).`, true); setTimeout(viewModules, 600); } catch (e) { msg(e.message); }
  });
  $view.querySelectorAll('[data-del]').forEach(b => {
    let armed = false;
    b.onclick = () => {
      if (!armed) { armed = true; b.textContent = 'Wirklich entfernen?'; return; }
      delete packs[b.dataset.del]; savePacks(); mergeTopics(); viewModules();
    };
  });
}

/* ---------- Navigation ---------- */
async function route() {
  const parts = (location.hash || '#/').slice(2).split('/').filter(Boolean);
  document.body.classList.remove('term-mode');
  try {
    if (parts[0] === 'terminal') await (parts[1] ? viewTerminal(parts[1]) : viewTerminalList());
    else if (parts[0] === 't' && parts[1]) await viewTopic(parts[1], parts[2]);
    else if (parts[0] === 'mix') await viewMix();
    else if (parts[0] === 'daten') viewData();
    else if (parts[0] === 'module') viewModules();
    else await viewHome();
  } catch (e) {
    console.error(e);
    h(`<div class="card"><h3>Das hat nicht geklappt</h3><p class="muted small">${esc(e.message)}</p></div><button class="btn" data-go="#/">Zur Übersicht</button>`);
  }
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-go]');
  if (!el) return;
  if (location.hash === el.dataset.go) route(); else location.hash = el.dataset.go;
});
window.addEventListener('hashchange', route);

(async function start() {
  renderStreak();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service Worker:', err));
  }
  try { await loadTopics(); setTimeout(warmCache, 1500); } catch (e) { h(`<div class="card"><h3>Inhalte nicht gefunden</h3><p class="muted small">${esc(e.message)}</p></div>`); return; }
  route();
})();
