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
const APP_STAND = 'v31 · 20. Dezember'; // mit CACHE in sw.js und ?v= in index.html hochzählen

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
  let tage = correct ? INTERVALS[it.box] : 0;
  if (correct && typeof Markieren !== 'undefined') tage = Markieren.abstand(key, tage); // Markiertes kommt früher wieder
  it.due = addDays(today(), tage);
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
let kategorien = [];
let aktuellCfg = { ids: [], platzhalter: [] };
async function loadTopics() {
  const j = await getJSON('content/topics.json');
  builtinTopics = j.topics.map(t => Object.assign({}, t, { _src: 'eingebaut' }));
  kategorien = j.kategorien || [];
  aktuellCfg = Object.assign({ ids: [], platzhalter: [] }, j.aktuell);
  mergeTopics();
}
/* Kategorie eines Moduls: Feld kategorie, sonst über die alte Gruppe, sonst „Weitere“. */
const GRUPPE_ZU_KATEGORIE = { Software: 'software', Robotik: 'robotik', Hardware: 'hardware', Werkzeuge: 'werkzeuge', Grundlagen: 'systeme', Mathematik: 'grundlagen', Prüfung: 'weitere' };
function kategorieOf(t) {
  const k = t.kategorie || GRUPPE_ZU_KATEGORIE[t.group];
  return kategorien.find(x => x.id === k) || { id: 'weitere', title: 'Weitere Module', icon: '📦', text: 'Importierte und sonstige Module.' };
}
/* „Aktuell dran“: Vorgabe aus topics.json (und Prüfungspakete) plus eigene Änderungen (store.pins: id → true angeheftet / false gelöst). */
function aktuellIds() {
  const pins = store.pins || {};
  const vorgabe = topics.filter(t => aktuellCfg.ids.includes(t.id) || t.aktuell === true || (t._src === 'import' && t.group === 'Prüfung'))
    .sort((a, b) => (aktuellCfg.ids.indexOf(a.id) + 1 || 99) - (aktuellCfg.ids.indexOf(b.id) + 1 || 99)).map(t => t.id);
  const eigene = Object.keys(pins).filter(id => pins[id] && !vorgabe.includes(id) && topicById(id));
  return vorgabe.filter(id => pins[id] !== false).concat(eigene);
}
function isAktuell(id) { return aktuellIds().includes(id); }
function toggleAktuell(id) { store.pins = Object.assign({}, store.pins, { [id]: !isAktuell(id) }); save(); }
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
  const formeln = Array.isArray(p.formeln) ? p.formeln.filter(f => f && typeof f === 'object') : [];
  const begriffe = Array.isArray(p.begriffe) ? p.begriffe.filter(b => b && typeof b === 'object') : [];
  const felder = Array.isArray(p.felder) ? p.felder.filter(f => f && typeof f === 'object') : [];
  return { topic: t, files: p.files, szenarien: szen, formeln, begriffe, felder, version: String(p.version || '1'), quelle: quelle || '', importiert: today() };
}
function installPack(p, quelle) { const pk = checkPack(p, quelle); packs[pk.topic.id] = pk; savePacks(); mergeTopics(); formelnNeu(); return pk; }
async function installFromUrl(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Laden fehlgeschlagen (${r.status}).`);
  return installPack(await r.json(), url);
}
/* Im Hintergrund alle fertigen Module laden, damit sie offline da sind (der Service Worker speichert mit). */
/* Importierte Pakete mit Link im Hintergrund aktuell halten: neue Version → still neu installieren (Fortschritt bleibt). */
async function packsAktualisieren() {
  let neu = false;
  for (const p of Object.values(packs)) {
    if (!/^https?:|^pakete\//.test(p.quelle || '')) continue;
    try {
      const r = await fetch(p.quelle, { cache: 'no-store' });
      if (!r.ok) continue;
      const j = await r.json();
      if (String(j.version || '1') !== p.version) { installPack(j, p.quelle); neu = true; }
    } catch { /* offline: alte Version bleibt */ }
  }
  if (neu) route();
}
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
      // Zeilen mit „- “ werden zur Liste, auch wenn ein Einleitungssatz direkt darüber steht.
      const out = [];
      for (const l of lines) {
        const li = /^\s*- /.test(l), last = out[out.length - 1];
        if (last && last.li === li) last.rows.push(l); else out.push({ li, rows: [l] });
      }
      return out.map(g => g.li ? `<ul>${g.rows.map(l => `<li>${inline(l.replace(/^\s*- /, ''))}</li>`).join('')}</ul>` : `<p>${g.rows.map(inline).join('<br>')}</p>`).join('');
    }).join('');
  }).join('');
}
/* Nur Inline-Formatierung (für Fragen und Kartenvorderseiten). */
function inline(s) {
  const html = esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  const mitFormeln = typeof Formeln !== 'undefined' ? Formeln.ersetze(html) : html; // {f:id} und Formeln in Backticks → antippbare Formel
  return typeof Glossar !== 'undefined' ? Glossar.ersetze(mitFormeln) : mitFormeln; // {g:id}, Funktionen, Adressen, Begriffe → antippbar
}
const formelZeile = (feld, text) => (typeof Formeln !== 'undefined' ? Formeln.zeile(feld, text) : '');
const begriffZeile = (feld, text) => (typeof Glossar !== 'undefined' ? Glossar.zeile(feld, text) : '');
const formelnNeu = () => Promise.all([typeof Formeln !== 'undefined' ? Formeln.laden(packs) : null, typeof Glossar !== 'undefined' ? Glossar.laden(packs) : null, typeof Gesetze !== 'undefined' ? Gesetze.laden() : null]);
/* Markieren: Stern ☆ an einer Einheit, Bezug eines Leitfaden-Abschnitts. */
const mkStern = (ref, info) => (typeof Markieren !== 'undefined' ? Markieren.stern(ref, info) : '');
const slug = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
const guideRef = (c, s) => `${c.id}:${c.level}:guide:${s.id || slug(s.title)}`;
const MK_ART = { card: 'karte', quiz: 'quiz', cheat: 'spick', build: 'befehl' };
function mkInfo(it) {
  const x = it.data;
  const titel = it.kind === 'quiz' ? x.q : it.kind === 'cheat' ? x.cmd : it.kind === 'build' ? x.aufgabe : x.front;
  const text = it.kind === 'quiz' ? x.explain : it.kind === 'cheat' ? x.what : it.kind === 'build' ? x.loesung : x.back;
  const tab = it.kind === 'quiz' ? 'quiz' : it.kind === 'build' ? 'bauen' : it.kind === 'cheat' ? 'spickliste' : 'karten';
  return { art: MK_ART[it.kind], modul: it.topic, titel, text, pfad: `#/t/${it.topic}/${tab}` };
}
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
  let wpInfo = '';
  if (typeof Wochenplan !== 'undefined') { try { await Wochenplan.laden(); wpInfo = Wochenplan.kurzinfo(); } catch { /* Wochenplan ist optional */ } }

  const tile = (t, showKat) => {
    const ok = readyLevels(t).length > 0;
    const pct = mastered.get(t.id) || 0;
    return `<div class="tile ${ok ? '' : 'locked'}" ${ok ? `data-go="#/t/${t.id}"` : ''}>
      <span class="prio">${ok ? pct + ' %' : 'bald'}</span>
      <div class="ic">${esc(t.icon)}</div><div class="name">${esc(t.title)}</div>
      ${showKat ? `<div class="muted small">${esc(kategorieOf(t).title)}</div>` : ''}
      ${ok ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}
    </div>`;
  };
  const byPrio = (a, b) => a.prio - b.prio;
  const akt = aktuellIds().map(topicById).filter(Boolean);
  const slots = (aktuellCfg.platzhalter || []).map(p => `<div class="tile slot"><div class="ic">${esc(p.icon || '🎓')}</div>
      <div><div class="name">${esc(p.title)}</div><div class="muted small">${esc(p.text || '')}</div></div></div>`).join('');
  const aktBox = `<section class="kat aktuell"><div class="kat-head"><span class="kat-ic">📌</span><div><h3>Aktuell dran</h3>
      <p class="muted small">Was du jetzt angehen willst. Neue Fragen in der Runde kommen zuerst von hier. Anheften und lösen im Thema über 📌.</p></div></div>
      <div class="grid">${akt.map(t => tile(t, true)).join('')}${slots}</div>
      ${!akt.length && !slots ? '<p class="muted small">Noch nichts angeheftet.</p>' : ''}</section>`;
  const groups = katGroups();
  const katCards = [...groups.entries()].filter(([, list]) => list.length).map(([k, list]) => {
    const kat = kategorieOf(list[0]);
    const readyList = list.filter(t => readyLevels(t).length);
    const avg = readyList.length ? Math.round(readyList.reduce((a, t) => a + (mastered.get(t.id) || 0), 0) / readyList.length) : 0;
    return `<div class="katcard" data-go="#/k/${esc(k)}"><div class="kat-ic">${esc(kat.icon)}</div>
      <div class="kc-body"><h3>${esc(kat.title)}</h3><p class="muted small">${esc(kat.text || '')}</p>
      <div class="kc-icons">${list.slice().sort(byPrio).map(t => `<span title="${esc(t.title)}">${esc(t.icon)}</span>`).join('')}</div>
      <div class="kc-meta muted small">${list.length} Lerngebiete · ${avg} % sicher</div><div class="bar"><i style="width:${avg}%"></i></div></div>
      <span class="kc-go">›</span></div>`;
  }).join('');

  h(`<div class="hero">
      <div class="muted small">Heute</div>
      <div class="big">${due} fällig · ${Math.min(fresh, NEW_PER_SESSION)} neu</div>
      <p class="muted small">Eine Runde = ${SESSION_SIZE} Fragen, gemischt aus Karten, Quiz und Befehlen. Dauert etwa 3 Minuten.</p>
      <button class="btn primary" data-go="#/mix">Runde starten</button>
      <button class="btn" data-go="#/terminal" style="margin-top:10px">🐧 Terminal-Training mit Kreismenü</button>
      <button class="btn" data-go="#/markiert" style="margin-top:10px">⭐ Markiert: Liste, Zusammenfassung, Üben (${typeof Markieren !== 'undefined' ? Markieren.anzahl() : 0})</button>
      <button class="btn" data-go="#/woche" style="margin-top:10px">🗓️ Wochenplan${wpInfo ? `<span class="muted small wp-home"> · ${esc(wpInfo)}</span>` : ''}</button>
      <button class="btn" data-go="#/labor" style="margin-top:10px">🔬 Entdecker-Labor: Kräfte und Elektronik zum Anfassen</button>
      ${typeof Quest !== 'undefined' ? '<button class="btn" data-go="#/quest" style="margin-top:10px">🗺️ Quest-Karte: Kräfte Schritt für Schritt freischalten <span class="q-entwurf">Entwurf</span></button>' : ''}
      ${typeof HwRaum !== 'undefined' ? '<button class="btn" data-go="#/hw" style="margin-top:10px">🧠 Hardware-Raum: Rechner Schicht für Schicht aufklappen <span class="q-entwurf">Entwurf</span></button>' : ''}
      <button class="btn" data-go="#/glossar" style="margin-top:10px">📖 Glossar, Naturgesetze und Mein Lexikon${typeof Lexikon !== 'undefined' && Lexikon.offen() ? ` (${Lexikon.offen()} offen)` : ''}</button>
    </div>
    ${aktBox}
    <h2>Lernbereiche</h2>
    <div class="katgrid">${katCards}</div>
    <h2>Mehr</h2>
    <button class="btn" data-go="#/module">📦 Module verwalten und hinzufügen</button>
    <button class="btn" data-go="#/kommentare" style="margin-top:10px">💬 Meine Kommentare zur App (${typeof Kommentare !== 'undefined' ? Kommentare.anzahl() : 0})</button>
    ${typeof Hilfreich !== 'undefined' ? `<button class="btn" data-go="#/hilfreich" style="margin-top:10px">${Hilfreich.BALKEN(3)} Wie gut hilft es? (${Hilfreich.anzahl()} bewertet${Hilfreich.kaum() ? `<span class="hf-kaum"> · ${Hilfreich.kaum()} ${Hilfreich.kaum() === 1 ? 'Stelle hilft' : 'Stellen helfen'} kaum</span>` : ''})</button>` : ''}
    <button class="btn" data-go="#/daten" style="margin-top:10px">Fortschritt sichern oder zurücksetzen</button>
    <p class="muted small" style="margin-top:14px">Alles bleibt auf diesem Gerät. Graue Themen sind geplant. Neue Module kommen automatisch mit Updates der App oder per Link unter „Module“.</p>
    <p class="muted small">App-Stand ${esc(APP_STAND)}</p>`);
}

/* Topics nach Kategorie, in der Reihenfolge der Kategorien. */
function katGroups() {
  const groups = new Map(kategorien.map(k => k.id).concat('weitere').map(k => [k, []]));
  topics.forEach(t => { const k = kategorieOf(t).id; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(t); });
  return groups;
}

/* Sammelfenster einer Kategorie: wofür sie steht, darin die Lerngebiete. */
async function viewKategorie(k) {
  const list = katGroups().get(k) || [];
  if (!list.length) return viewHome();
  const kat = kategorieOf(list[0]);
  setHeader(kat.title, '#/');
  const ready = list.filter(t => readyLevels(t).length);
  const contents = new Map((await Promise.all(ready.map(t => loadContent(t.id)))).map(c => [c.id, c]));
  const rows = list.slice().sort((a, b) => a.prio - b.prio).map(t => {
    const c = contents.get(t.id), ok = !!c, pct = ok ? mastery(itemsOf(c)) : 0;
    const kurz = ok ? String(c.intro || '').replace(/\*\*|`/g, '').split(/(?<=[.!?])\s/)[0] : 'Kommt bald.';
    return `<div class="card lg ${ok ? '' : 'locked'}" ${ok ? `data-go="#/t/${t.id}"` : ''}>
      <div class="lg-head"><span class="lg-ic">${esc(t.icon)}</span><b>${esc(t.title)}</b>${isAktuell(t.id) ? '<span class="badge akt">📌 aktuell</span>' : ''}<span class="muted small lg-pct">${ok ? pct + ' %' : 'bald'}</span></div>
      <p class="muted small">${esc(kurz)}</p>${ok ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}</div>`;
  }).join('');
  h(`<div class="kat-intro"><div class="kat-ic big">${esc(kat.icon)}</div><div><h3>${esc(kat.title)}</h3><p>${esc(kat.text || '')}</p>
      ${kat.wofuer ? `<p class="muted small">${esc(kat.wofuer)}</p>` : ''}</div></div>
    <h2>${list.length} Lerngebiete</h2>${rows}
    <button class="btn" data-go="#/">Zur Übersicht</button>`);
}

async function viewTopic(id, tab = 'leitfaden') {
  const t = topicById(id);
  if (!t) return viewHome();
  const c = await loadContent(id);
  setHeader(t.title, `#/k/${kategorieOf(t).id}`);
  const tabs = c.tree
    ? [['leitfaden', 'Leitfaden'], ['baum', 'Befehlsbaum'], ['bauen', 'Befehle bauen'], ['karten', 'Lernkarten'], ['quiz', 'Quiz'], ['spickliste', 'Spickliste']]
    : [['leitfaden', 'Leitfaden'], ['karten', 'Lernkarten'], ['quiz', 'Quiz'], ['spickliste', 'Spickliste']];
  const nav = `<div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" data-go="#/t/${id}/${k}">${l}</button>`).join('')}</div>`;
  const pct = mastery(itemsOf(c));
  const pinned = isAktuell(id);
  const head = `<div class="topic-head"><p class="muted small"><span class="badge">${LEVELS[c.level]}</span>${pct} % sicher · ${itemsOf(c).length} Einheiten · ${esc(kategorieOf(t).title)}</p>
    <button class="pin ${pinned ? 'on' : ''}" id="pin" title="Aktuell dran">📌 ${pinned ? 'Aktuell dran' : 'Anheften'}</button></div>`;
  const wirePin = () => { const b = document.getElementById('pin'); if (b) b.onclick = () => { toggleAktuell(id); const on = isAktuell(id); b.classList.toggle('on', on); b.textContent = `📌 ${on ? 'Aktuell dran' : 'Anheften'}`; }; };

  if (tab === 'leitfaden') {
    const figs = [];
    const fig = f => (f && typeof Anschauung !== 'undefined') ? `<div class="fig" data-fig="${figs.push(f) - 1}"></div>` : '';
    h(nav + head + `<div class="card"><p>${md(c.intro)}</p></div>` +
      (c.guide || []).map((s, i) => `<div class="card guide-sec" data-mk-ref="${esc(guideRef(c, s))}">${mkStern(guideRef(c, s), { art: 'abschnitt', modul: c.id, titel: s.title, text: s.body, pfad: `#/t/${id}/leitfaden` })}<h3>${i + 1}. ${esc(s.title)}</h3>${md(s.body)}${fig(s.figur)}${s.mehr ? md(s.mehr) : ''}
        ${s.bezug ? `<div class="bezug">${md(s.bezug)}</div>` : ''}</div>`).join('') +
      `<button class="btn primary" data-go="#/t/${id}/karten">Weiter zu den Lernkarten</button>`);
    if (figs.length) Anschauung.mountAll($view, figs);
    wirePin();
  } else if (tab === 'spickliste') {
    h(nav + head + `<input class="search" id="q" placeholder="Suchen, z. B. commit" autocomplete="off">
      <div id="list"></div>`);
    const renderList = (q = '') => {
      const ql = q.toLowerCase();
      const rows = (c.cheats || []).filter(x => !ql || JSON.stringify(x).toLowerCase().includes(ql));
      document.getElementById('list').innerHTML = rows.map(x => { const key = `${c.id}:${c.level}:cheat:${x.id}`; return `<div class="card cheat" data-mk-ref="${esc(key)}">
        ${mkStern(key, mkInfo({ kind: 'cheat', topic: c.id, data: x }))}<div class="cmd mono">${esc(x.cmd)}</div>
        <div>${esc(x.what)}</div>${formelZeile(x.formel, x.cmd)}${begriffZeile(x.begriff, x.cmd)}
        <div class="detail">
          ${x.name ? `<div class="label">Warum heißt das so?</div><div>${esc(x.name)}</div>` : ''}
          ${x.example ? `<div class="label">Beispiel</div><pre><code>${esc(x.example)}</code></pre>` : ''}
          ${x.mnemonic ? `<div class="memo">${esc(x.mnemonic)}</div>` : ''}
        </div></div>`; }).join('') || '<p class="muted">Nichts gefunden.</p>';
    };
    renderList();
    wirePin();
    document.getElementById('q').addEventListener('input', e => renderList(e.target.value));
    document.getElementById('list').addEventListener('click', e => { const el = e.target.closest('.cheat'); if (el) el.classList.toggle('open'); });
  } else if (tab === 'baum' && c.tree) {
    h(nav + `<p class="muted small">Wische durch die Zweige und baue frei einen Befehl. Darunter siehst du den ganzen Baum.</p><div id="bld"></div>
      <h2>Farbschlüssel</h2>${legend(c.tree)}<h2>Ganzer Baum</h2><div class="card">${fullTree(c.tree)}</div>`);
    mountBuilder(document.getElementById('bld'), c.tree, null, null);
    wirePin();
  } else {
    const kind = tab === 'karten' ? ['card', 'cheat'] : tab === 'bauen' ? ['build'] : ['quiz'];
    const items = itemsOf(c).filter(i => kind.includes(i.kind));
    runSession(shuffle(items), `#/t/${id}/${tab}`, nav + head);
    wirePin();
  }
}

async function viewMix() {
  setHeader('Runde', '#/');
  const ready = topics.filter(t => readyLevels(t).length);
  const all = (await Promise.all(ready.map(t => loadContent(t.id)))).flatMap(itemsOf);
  const due = shuffle(all.filter(i => !isNew(i.key) && isDue(i.key)))
    .sort((a, b) => (store.items[a.key].box - store.items[b.key].box));
  // Neue Einheiten reihum aus den Themen (nach Priorität), innerhalb eines Themas in Lernreihenfolge.
  // „Aktuell dran“ zuerst, danach nach Priorität.
  const akt = aktuellIds();
  const rank = t => (akt.includes(t.id) ? -1000 + akt.indexOf(t.id) : t.prio);
  const ordered = ready.slice().sort((a, b) => rank(a) - rank(b));
  const aktNew = ordered.filter(t => akt.includes(t.id)).map(t => all.filter(i => i.topic === t.id && isNew(i.key)));
  const restNew = ordered.filter(t => !akt.includes(t.id)).map(t => all.filter(i => i.topic === t.id && isNew(i.key)));
  const byTopic = aktNew.some(l => l.length) ? aktNew.concat([interleave(restNew)]) : restNew;
  const fresh = [];
  for (let r = 0; byTopic.some(l => l.length > r); r++) byTopic.forEach(l => { if (l[r]) fresh.push(l[r]); });
  // Markiertes: fester Anteil der Runde (Regler unter „Markiert“), fällige und wichtigste zuerst.
  const mk = markiertFuerRunde(all);
  const mkKeys = new Set(mk.map(i => i.key));
  const pick = mk.concat(due.filter(i => !mkKeys.has(i.key)).slice(0, SESSION_SIZE - mk.length));
  for (const f of fresh) {
    if (mkKeys.has(f.key)) continue;
    if (pick.length >= SESSION_SIZE || pick.filter(p => isNew(p.key)).length >= NEW_PER_SESSION) break;
    pick.push(f);
  }
  if (!pick.length) {
    h(`<div class="done"><div class="big">✅</div><h3>Alles erledigt</h3><p class="muted">Heute ist nichts mehr fällig. Stöbere in der Spickliste oder lies einen Leitfaden.</p></div>
      <button class="btn primary" data-go="#/">Zur Übersicht</button>`);
    return;
  }
  runSession(shuffle(pick), '#/mix', '');
}

/* Markierte Einheiten und Merk-Karten für die Tagesrunde: fällige zuerst, dann höchste Stufe, dann am längsten nicht gesehen. */
const MK_ANTEIL_START = 30;
const mkAnteil = () => (typeof store.mkAnteil === 'number' ? store.mkAnteil : MK_ANTEIL_START);
function mkStufe(i) {
  if (typeof Markieren === 'undefined') return 0;
  return i.kind === 'mark' ? i.data.stufe : Markieren.ziel(i.key, 'runde') ? Markieren.stufe(i.key) : 0;
}
function markiertFuerRunde(all) {
  if (typeof Markieren === 'undefined') return [];
  const quote = Math.round(SESSION_SIZE * mkAnteil() / 100);
  if (!quote) return [];
  const kand = all.filter(i => mkStufe(i) > 0).concat(Markieren.merkKarten('runde'))
    .filter(i => isDue(i.key) || (store.items[i.key] || {}).last !== today());
  const faellig = i => (isDue(i.key) ? 0 : 1);
  return shuffle(kand).sort((a, b) => faellig(a) - faellig(b) || mkStufe(b) - mkStufe(a)
    || String((store.items[a.key] || {}).last || '').localeCompare(String((store.items[b.key] || {}).last || ''))).slice(0, quote);
}

function interleave(lists) { const out = []; for (let r = 0; lists.some(l => l.length > r); r++) lists.forEach(l => { if (l[r]) out.push(l[r]); }); return out; }

/* Eine Lernrunde: zeigt Einheiten nacheinander, falsch Beantwortetes kommt am Ende noch einmal. */
function runSession(queue, restartHash, header) {
  let idx = 0, right = 0, total = queue.length;
  const again = new Set();

  const next = () => {
    if (idx >= queue.length) return finish();
    const it = queue[idx];
    const t = topicById(it.topic);
    const top = header + `<div class="progress"><span>${idx + 1} / ${queue.length}</span><span>${esc(t ? t.icon + ' ' + t.title : it.kind === 'mark' ? '⭐ Markiert' : '')}</span></div>`;
    if (it.kind === 'quiz') showQuiz(it, top);
    else if (it.kind === 'build') showBuild(it, top);
    else if (it.kind === 'mark') showMerk(it, top);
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
      ? `<div>${esc(x.what)}</div>${x.name ? `<div class="label">Warum heißt das so?</div><div>${esc(x.name)}</div>` : ''}${x.example ? `<div class="label">Beispiel</div><pre><code>${esc(x.example)}</code></pre>` : ''}${x.mnemonic ? `<div class="memo">${esc(x.mnemonic)}</div>` : ''}${formelZeile(x.formel, x.cmd)}${begriffZeile(x.begriff, x.cmd)}`
      : `<div>${md(x.back)}</div>${x.figur && typeof Anschauung !== 'undefined' ? '<div class="fig" data-fig="0"></div>' : ''}${x.mnemonic ? `<div class="memo">${esc(x.mnemonic)}</div>` : ''}${formelZeile(x.formel)}${begriffZeile(x.begriff)}`;
    h(top + `<div class="card flash" id="fc" data-mk-ref="${esc(it.key)}">${mkStern(it.key, mkInfo(it))}<div class="front">${front}</div><div class="muted small tap">Tippen zum Umdrehen</div></div><div id="ans"></div>`);
    document.getElementById('fc').onclick = e => {
      const fc = document.getElementById('fc');
      if (e.target.closest('.fig, .mk-stern, .hf-knopf, mark.mk-mark')) return;
      if (fc.querySelector('.back')) return;
      fc.querySelector('.tap').remove();
      fc.insertAdjacentHTML('beforeend', `<div class="back">${back}</div>`);
      if (x.figur && typeof Anschauung !== 'undefined') Anschauung.mountAll(fc, [x.figur]);
      fc.style.cursor = 'default';
      document.getElementById('ans').innerHTML = `<div class="row"><button class="btn bad" id="no">Wusste ich nicht</button><button class="btn good" id="yes">Wusste ich</button></div>`;
      document.getElementById('no').onclick = () => answered(it, false);
      document.getElementById('yes').onclick = () => answered(it, true);
    };
  };
  const showQuiz = (it, top) => {
    const x = it.data;
    const opts = shuffle(x.options.map((o, i) => ({ o, ok: i === x.answer })));
    h(top + `<div class="card mk-karte" data-mk-ref="${esc(it.key)}">${mkStern(it.key, mkInfo(it))}<h3>${inline(x.q)}</h3>${opts.map((o, i) => `<button class="opt" data-i="${i}">${esc(o.o)}</button>`).join('')}<div id="ex"></div></div><div id="ans"></div>`);
    $view.querySelectorAll('.opt').forEach(b => b.onclick = () => {
      const ok = opts[+b.dataset.i].ok;
      $view.querySelectorAll('.opt').forEach((bb, i) => { bb.disabled = true; if (opts[i].ok) bb.classList.add('right'); });
      if (!ok) b.classList.add('wrong');
      document.getElementById('ex').innerHTML = `<div class="explain">${ok ? '✅ Richtig. ' : '❌ Nicht ganz. '}${md(x.explain)}</div>${x.mnemonic ? `<div class="memo">${esc(x.mnemonic)}</div>` : ''}${formelZeile(x.formel)}${begriffZeile(x.begriff)}`;
      document.getElementById('ans').innerHTML = `<button class="btn primary" id="go">Weiter</button>`;
      document.getElementById('go').onclick = () => answered(it, ok);
    });
  };
  /* Merk-Karte: markierter Abschnitt, Textstelle, Formel oder Begriff. Vorne die Frage nach dem Wichtigen, hinten die Stelle. */
  const showMerk = (it, top) => {
    const m = it.data;
    const v = merkInhalt(m);
    h(top + `<div class="card flash merk" id="fc"><button type="button" class="mk-stern s${m.stufe} mk-fest" data-mk-edit="${m.id}" title="Markierung bearbeiten">${Markieren.STERNE(m.stufe)}</button><div class="label">⭐ Merk-Karte · ${esc(Markieren.ARTEN[m.art] || '')}</div><div class="front">${v.vorne}</div><div class="muted small tap">Tippen zum Umdrehen</div></div><div id="ans"></div>`);
    document.getElementById('fc').onclick = e => {
      const fc = document.getElementById('fc');
      if (e.target.closest('[data-mk-edit]')) { Markieren.oeffne({ eintrag: m }); return; }
      if (e.target.closest('.gchip, .fchip, [data-go]') || fc.querySelector('.back')) return;
      fc.querySelector('.tap').remove();
      fc.insertAdjacentHTML('beforeend', `<div class="back">${v.hinten}${m.notiz ? `<div class="mk-notiz">${esc(m.notiz)}</div>` : ''}
        ${m.pfad ? `<button class="link" data-go="${esc(m.pfad)}">Im Zusammenhang öffnen</button>` : ''}</div>`);
      fc.style.cursor = 'default';
      document.getElementById('ans').innerHTML = `<div class="row"><button class="btn bad" id="no">Wusste ich nicht</button><button class="btn good" id="yes">Wusste ich</button></div>`;
      document.getElementById('no').onclick = () => answered(it, false);
      document.getElementById('yes').onclick = () => answered(it, true);
    };
  };
  const showBuild = (it, top) => {
    h(top + `<div class="mk-zeile">${mkStern(it.key, mkInfo(it))}</div><div id="bld"></div>`);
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
      <p class="muted small">${n} Einheiten mit Fortschritt${typeof Markieren !== 'undefined' ? `, ${Markieren.anzahl()} Markierungen` : ''}${typeof Hilfreich !== 'undefined' ? `, ${Hilfreich.anzahl()} Bewertungen` : ''}, dazu dein Wochenplan. Kopiere den Text und bewahre ihn auf, zum Beispiel beim Wechsel des Handys.</p>
      <textarea id="exp" readonly>${esc(JSON.stringify(Object.assign({}, store, typeof Markieren !== 'undefined' ? { markierungen: Markieren.liste() } : {}, typeof Hilfreich !== 'undefined' ? { bewertungen: Hilfreich.liste() } : {}, typeof Wochenplan !== 'undefined' && Wochenplan.sicherung() ? { wochenplan: Wochenplan.sicherung() } : {})))}</textarea></div>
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
      const { markierungen, bewertungen, wochenplan, ...rest } = s;
      store = Object.assign({ items: {}, days: [], version: 1 }, rest); save(); renderStreak();
      if (markierungen && typeof Markieren !== 'undefined') Markieren.setzeAlle(markierungen);
      if (bewertungen && typeof Hilfreich !== 'undefined') Hilfreich.setzeAlle(bewertungen);
      if (wochenplan && typeof Wochenplan !== 'undefined') { try { Wochenplan.ausSicherung(wochenplan); } catch { /* Wochenplan nicht lesbar: Rest gilt trotzdem */ } }
      document.getElementById('impmsg').textContent = 'Übernommen.';
    } catch { document.getElementById('impmsg').textContent = 'Das ist kein gültiger Sicherungstext.'; }
  };
  let armed = false;
  document.getElementById('reset').onclick = () => {
    if (!armed) { armed = true; document.getElementById('resetmsg').textContent = 'Wirklich? Zum Bestätigen noch einmal tippen.'; return; }
    store = { items: {}, days: [], version: 1, mkAnteil: store.mkAnteil }; save(); renderStreak(); // Markierungen bleiben
    document.getElementById('resetmsg').textContent = 'Zurückgesetzt.';
  };
}

function viewModules() {
  setHeader('Module', '#/');
  const row = t => {
    const p = packs[t.id];
    const lv = readyLevels(t).map(l => LEVELS[l]).join(', ') || 'geplant';
    return `<div class="card"><b>${esc(t.icon)} ${esc(t.title)}</b> <span class="badge">${t._src === 'import' ? 'importiert' : 'eingebaut'}</span>
      <div class="muted small">${esc(kategorieOf(t).title)} · ${esc(lv)}${p ? ` · Version ${esc(p.version)} · seit ${esc(fmtDate(p.importiert))}` : ''}</div>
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
      delete packs[b.dataset.del]; savePacks(); mergeTopics(); formelnNeu(); viewModules();
    };
  });
}

/* ---------- Markiert: Liste, Zusammenfassung, Üben ---------- */
const mkFilter = { modul: '', stufe: 0, sammlung: '', ziel: '', feld: '' };
/* Lernfeld einer Markierung: bei Glossar-Einträgen das Aufgabenfeld (z. B. „Anwendungsprotokolle“), sonst leer. */
function mkGlossarEintrag(m) { return m.art === 'begriff' && typeof Glossar !== 'undefined' ? Glossar.get(String(m.ref).slice(8)) : null; }
function mkFeld(m) { const b = mkGlossarEintrag(m); return b ? Glossar.feldVon(b) : null; }
function mkGefiltert() {
  return Markieren.liste().filter(m => (!mkFilter.modul || m.modul === mkFilter.modul) && m.stufe >= mkFilter.stufe
    && (!mkFilter.feld || (mkFeld(m) || {}).id === mkFilter.feld)
    && (!mkFilter.sammlung || (m.sammlungen || []).includes(mkFilter.sammlung)) && (!mkFilter.ziel || (m.ziele || {})[mkFilter.ziel]))
    .sort((a, b) => b.stufe - a.stufe || String(b.geaendert || b.erstellt).localeCompare(String(a.geaendert || a.erstellt)));
}
const mkModulName = id => { const t = topicById(id); return t ? `${t.icon} ${t.title}` : id ? id : 'Formeln und Glossar'; };
/* Lerneinheit zu einem Schlüssel suchen (lädt das Modul). */
async function mkEinheit(m) {
  if (!['karte', 'quiz', 'spick', 'befehl', 'abschnitt'].includes(m.art) || !topicById(m.modul)) return null;
  const [, level] = m.ref.split(':');
  const c = await loadContent(m.modul, level).catch(() => null);
  if (!c) return null;
  if (m.art === 'abschnitt') { const s = (c.guide || []).find(g => guideRef(c, g) === m.ref); return s ? { kind: 'guide', data: s } : null; }
  return itemsOf(c).find(i => i.key === m.ref) || null;
}
/* Merk-Karte: Vorder- und Rückseite. */
function merkInhalt(m) {
  if (m.art === 'formel') {
    const id = m.ref.slice(7), f = typeof Formeln !== 'undefined' && Formeln.get(id);
    return { vorne: `Wie lautet die Formel <b>${esc(f ? f.name : m.titel)}</b>, und was sagt sie?`,
      hinten: `${f ? Formeln.chip(id) : esc(m.titel)}${f && f.kurz ? `<p>${esc(f.kurz)}</p>` : ''}` };
  }
  if (m.art === 'begriff') {
    const id = m.ref.slice(8), b = typeof Glossar !== 'undefined' && Glossar.get(id);
    return { vorne: `Was ist <b>${esc(b ? b.wort : m.titel)}</b>?`, hinten: `${b ? Glossar.chip(id) : ''}<p>${b && b.kurz ? inline(b.kurz) : esc(m.text)}</p>` };
  }
  if (m.art === 'textstelle') return { vorne: `Was war in <b>${esc(m.titel || 'diesem Abschnitt')}</b> wichtig?`, hinten: `<blockquote class="mk-zitat">${inline(m.text)}</blockquote>` };
  if (m.art === 'abschnitt') return { vorne: `Was ist das Wichtigste zu <b>${esc(m.titel)}</b>?`, hinten: md(m.text) };
  if (m.art === 'gesetz') return { vorne: `Was steckt hinter <b>${esc(m.titel)}</b>, und wo gilt es überall?`, hinten: m.text ? md(m.text) : '' };
  return { vorne: `Was hast du dir bei <b>${esc(m.titel || m.pfad)}</b> gemerkt?`, hinten: m.text ? md(m.text) : '' };
}
/* Zusammenfassung: ein Block je Markierung, mit dem echten Inhalt. */
async function mkBlock(m) {
  const it = await mkEinheit(m);
  const x = it && it.data;
  let html, mdText;
  if (it && it.kind === 'guide') { html = `<h4>${esc(x.title)}</h4>${md(x.body)}`; mdText = `**${x.title}**\n\n${x.body}`; }
  else if (it && it.kind === 'card') { html = `<h4>${inline(x.front)}</h4>${md(x.back)}`; mdText = `**${x.front}**\n\n${x.back}`; }
  else if (it && it.kind === 'quiz') {
    const a = x.options[x.answer];
    html = `<h4>${inline(x.q)}</h4><p>✅ ${esc(a)}</p>${x.explain ? md(x.explain) : ''}`; mdText = `**${x.q}**\n\nAntwort: ${a}\n\n${x.explain || ''}`;
  } else if (it && it.kind === 'cheat') { html = `<h4 class="mono">${esc(x.cmd)}</h4><p>${esc(x.what)}</p>${x.example ? `<pre><code>${esc(x.example)}</code></pre>` : ''}`; mdText = `\`${x.cmd}\`: ${x.what}`; }
  else if (it && it.kind === 'build') { html = `<h4>${esc(x.aufgabe)}</h4><pre><code>${esc(x.loesung)}</code></pre>${x.erklaerung ? `<p>${esc(x.erklaerung)}</p>` : ''}`; mdText = `**${x.aufgabe}**\n\n\`${x.loesung}\`\n\n${x.erklaerung || ''}`; }
  else { const v = merkInhalt(m); html = m.art === 'textstelle' ? `<h4>${esc(m.titel)}</h4>${v.hinten}` : `<h4>${esc(m.titel || '')}</h4>${v.hinten}`;
    mdText = m.art === 'textstelle' ? `> ${m.text}\n\n(aus „${m.titel}“)` : `**${m.titel || ''}**${m.text ? `\n\n${m.text}` : ''}`; }
  return { html, md: mdText.trim() };
}
function mkMarkdown(blocks) {
  const d = today();
  let s = `---\ntyp: lern-zusammenfassung\nquelle: RoboLernen Markierungen\nexportiert: ${d}\nanzahl: ${blocks.length}\n---\n\n# Meine Markierungen\n\n`;
  let modul = null;
  for (const { m, b } of blocks) {
    if (m.modul !== modul) { modul = m.modul; s += `## ${mkModulName(modul).replace(/^\S+ /, '')}\n\n`; }
    s += `### ${Markieren.STERNE(m.stufe)} ${Markieren.ARTEN[m.art] || ''}\n\n${b.md}\n\n`;
    if (m.notiz) s += `Notiz: ${m.notiz}\n\n`;
    if ((m.sammlungen || []).length) s += `Sammlung: ${m.sammlungen.join(', ')}\n\n`;
  }
  const gl = blocks.filter(({ m }) => (m.ziele || {}).glossar);
  if (gl.length) s += `## Fürs Glossar ausarbeiten\n\n${gl.map(({ m }) => `- [ ] ${m.art === 'textstelle' ? m.text : m.titel}${m.notiz ? ` (${m.notiz})` : ''}`).join('\n')}\n`;
  return s;
}
/* ---------- Markiert: neu erklären lassen ----------
 * Baut aus den gefilterten Markierungen einen fertigen Auftrag an Claude (Markdown). Caio kopiert, speichert oder teilt ihn.
 * Die Antwort kommt als Glossar-Eintrag im gleichen Format zurück und kann den bestehenden ersetzen (gleiche id). */
const MK_AUFTRAEGE = {
  zusammenfassung: { name: '📝 Zusammenfassung', text: 'Fasse die markierten Inhalte zu einer kompakten Lernzusammenfassung zusammen. Gliedere nach Lernfeld, das Wichtigste (★★★) zuerst. Zeige Zusammenhänge zwischen den Einträgen.' },
  tiefer: { name: '🔬 Tiefer erklären', text: 'Erkläre jeden markierten Inhalt tiefer und von Grund auf: Was passiert im Inneren, warum ist es so gebaut, was sind typische Missverständnisse. Knüpfe an Bekanntes an und zeige den Bezug zur Robotik.' },
  lernideen: { name: '🎲 Neue Lernideen', text: 'Entwickle neue Wege, die markierten Inhalte zu lernen: Lernkarten, Quizfragen mit Erklärung, eine interaktive Anschauung (was man antippt, was man sieht), eine Eselsbrücke und eine Analogie vom Kleinen (im Rechner) zum Großen (im verteilten System).' },
  austausch: { name: '🔁 Bessere Fassung zum Austauschen', text: 'Schreibe für jeden markierten Glossar-Eintrag eine bessere Fassung. Behalte die id bei, damit die neue Fassung die alte ersetzen kann. Liefere sie als JSON im Glossar-Format der Lern-App (Felder wort, art, feld, ebene, name, kurz, warum, vorstellen, regeln, aufbau, beispiel, fallstricke, robotik, analogie, verwandt), dazu je Eintrag einen Satz, was besser ist.' },
};
const mkErklaerWahl = { auftrag: 'zusammenfassung', wunsch: '' };
function mkGlossarMd(b) {
  const z = [];
  if (b.name) z.push(`*${b.name}*`);
  if (b.kurz) z.push(b.kurz);
  if (b.warum) z.push(`Wozu: ${b.warum}`);
  if (b.vorstellen) z.push(`Vorstellen: ${b.vorstellen}`);
  if ((b.regeln || []).length) z.push('Kernregeln:\n' + b.regeln.map(r => `- ${r}`).join('\n'));
  if (b.beispiel && b.beispiel.code) z.push('```\n' + b.beispiel.code + '\n```');
  if ((b.analogie || []).length) z.push('Im Kleinen wie im Großen: ' + b.analogie.join(' '));
  return z.join('\n\n');
}
async function mkErklaeren(nav, filter, wireFilter, liste, leer) {
  if (!liste.length) { h(nav + filter + leer); wireFilter(); return; }
  const blocks = await Promise.all(liste.map(async m => ({ m, b: await mkBlock(m), g: mkGlossarEintrag(m) })));
  const text = () => {
    const a = MK_AUFTRAEGE[mkErklaerWahl.auftrag];
    const felderTxt = [...new Set(blocks.map(({ m }) => (mkFeld(m) || {}).name || mkModulName(m.modul).replace(/^\S+ /, '')))].join(', ');
    let s = `---\ntyp: auftrag-claude\nquelle: RoboLernen Markierungen\nexportiert: ${today()}\nauftrag: ${mkErklaerWahl.auftrag}\nanzahl: ${blocks.length}\n---\n\n`;
    s += `# Auftrag: ${a.name.replace(/^\S+ /, '')}\n\n${a.text}\n\n`;
    if (mkErklaerWahl.wunsch.trim()) s += `Mein Wunsch dazu: ${mkErklaerWahl.wunsch.trim()}\n\n`;
    s += `Lernfelder: ${felderTxt}\n\nRegeln für die Antwort: Deutsch, kurze klare Sätze, visuell denken (was würde man zeichnen oder antippen?), Bezug zur Robotik, zu jeder Abkürzung wofür sie steht.\n\n# Markierte Inhalte\n\n`;
    for (const { m, b, g } of blocks) {
      s += `## ${Markieren.STERNE(m.stufe)} ${g ? `${g.wort} (Glossar, id \`${g.id}\`)` : `${Markieren.ARTEN[m.art] || ''}: ${m.titel || ''}`}\n\n`;
      s += (g ? mkGlossarMd(g) : b.md) + '\n\n';
      if (m.notiz) s += `Meine Notiz: ${m.notiz}\n\n`;
    }
    return s;
  };
  h(nav + filter + `<div class="card"><h3>🧠 Neu erklären lassen</h3>
      <p class="muted small">${blocks.length} Markierungen im Filter oben. Wähle, was daraus werden soll. Die App baut einen fertigen Auftrag mit allen Inhalten. Kopieren und in Claude einfügen, teilen oder nach <span class="mono">S:\\AI_Workspace\\_eingang</span> speichern.</p>
      <div class="label">Was soll entstehen?</div>
      <div class="kp-arten mk-auftraege">${Object.entries(MK_AUFTRAEGE).map(([k, a]) => `<button type="button" data-auftrag="${k}" class="${k === mkErklaerWahl.auftrag ? 'on' : ''}">${esc(a.name)}</button>`).join('')}</div>
      <p class="small" id="mk-auftrag-text">${esc(MK_AUFTRAEGE[mkErklaerWahl.auftrag].text)}</p>
      <textarea id="mk-wunsch" placeholder="Eigener Wunsch (optional), z. B. „mit Vergleich zu UART“">${esc(mkErklaerWahl.wunsch)}</textarea>
      <div class="row"><button class="btn primary" id="mk-e-copy">Auftrag kopieren</button><button class="btn" id="mk-e-md">Als Markdown speichern</button></div>
      ${navigator.share ? '<button class="btn" id="mk-e-share" style="margin-top:10px">Teilen …</button>' : ''}<p class="small" id="mk-e-msg"></p>
      <p class="muted small">Die bessere Fassung kommt mit derselben id zurück und ersetzt beim nächsten Update den alten Eintrag.</p></div>
    <details class="card"><summary class="small">Vorschau des Auftrags</summary><pre class="mk-vorschau"><code id="mk-e-vorschau"></code></pre></details>`);
  wireFilter();
  const vorschau = () => { document.getElementById('mk-e-vorschau').textContent = text(); };
  vorschau();
  $view.querySelectorAll('[data-auftrag]').forEach(b => b.onclick = () => {
    mkErklaerWahl.auftrag = b.dataset.auftrag;
    $view.querySelectorAll('[data-auftrag]').forEach(x => x.classList.toggle('on', x === b));
    document.getElementById('mk-auftrag-text').textContent = MK_AUFTRAEGE[mkErklaerWahl.auftrag].text;
    vorschau();
  });
  document.getElementById('mk-wunsch').oninput = e => { mkErklaerWahl.wunsch = e.target.value; vorschau(); };
  const msg = t => { document.getElementById('mk-e-msg').textContent = t; };
  const name = () => `${today()}-auftrag-${mkErklaerWahl.auftrag}.md`;
  document.getElementById('mk-e-copy').onclick = async () => { try { await navigator.clipboard.writeText(text()); msg('Kopiert. Jetzt in Claude einfügen.'); } catch { msg('Kopieren nicht erlaubt, bitte Datei speichern.'); } };
  document.getElementById('mk-e-md').onclick = () => Markieren.datei(name(), text(), 'text/markdown');
  const sh = document.getElementById('mk-e-share');
  if (sh) sh.onclick = async () => { try { await navigator.share({ title: MK_AUFTRAEGE[mkErklaerWahl.auftrag].name, text: text() }); } catch (e) { if (e.name !== 'AbortError') msg('Teilen hat nicht geklappt.'); } };
}

async function viewMarkiert(tab = 'liste', modus) {
  setHeader('⭐ Markiert', '#/');
  if (typeof Markieren === 'undefined') { h('<p class="muted">Markieren ist nicht geladen.</p>'); return; }
  const alle = Markieren.liste();
  const nav = `<div class="tabs">${[['liste', 'Liste'], ['zusammenfassung', 'Zusammenfassung'], ['ueben', 'Üben'], ['erklaeren', '🧠 Neu erklären']].map(([k, l]) =>
    `<button class="tab ${k === tab ? 'on' : ''}" data-go="#/markiert/${k}">${l}</button>`).join('')}</div>`;
  const module = [...new Set(alle.map(m => m.modul))].filter(Boolean);
  const opt = (wert, aktiv, text) => `<option value="${esc(wert)}" ${String(wert) === String(aktiv) ? 'selected' : ''}>${esc(text)}</option>`;
  const felder = [...new Map(alle.map(mkFeld).filter(Boolean).map(f => [f.id, f])).values()];
  if (mkFilter.feld && !felder.some(f => f.id === mkFilter.feld)) mkFilter.feld = '';
  const filter = `<div class="mk-filter">
      ${felder.length ? `<select id="f-feld">${opt('', mkFilter.feld, 'Alle Lernfelder')}${felder.map(f => opt(f.id, mkFilter.feld, `${f.icon} ${f.name}`)).join('')}</select>` : ''}
      <select id="f-modul">${opt('', mkFilter.modul, 'Alle Module')}${module.map(id => opt(id, mkFilter.modul, mkModulName(id))).join('')}</select>
      <select id="f-stufe">${[0, 1, 2, 3].map(n => opt(n, mkFilter.stufe, n ? `ab ${Markieren.STERNE(n)}` : 'Alle Stufen')).join('')}</select>
      <select id="f-samml">${opt('', mkFilter.sammlung, 'Alle Sammlungen')}${Markieren.sammlungen().map(x => opt(x, mkFilter.sammlung, x)).join('')}</select>
      <select id="f-ziel">${opt('', mkFilter.ziel, 'Jeder Zweck')}${Object.entries(Markieren.ZIELE).map(([k, l]) => opt(k, mkFilter.ziel, l)).join('')}</select>
    </div>`;
  const wireFilter = () => {
    const set = (id, k, num) => { const el = document.getElementById(id); if (el) el.onchange = () => { mkFilter[k] = num ? +el.value : el.value; route(); }; };
    set('f-feld', 'feld'); set('f-modul', 'modul'); set('f-stufe', 'stufe', true); set('f-samml', 'sammlung'); set('f-ziel', 'ziel');
  };
  const leer = `<div class="card"><h3>Noch nichts markiert</h3><p class="muted small">Tippe auf das ☆ oben rechts an einer Lernkarte, Quizfrage, einem Spicklisten-Eintrag, Leitfaden-Abschnitt oder im Fenster einer Formel. Jedes Antippen erhöht die Stufe: ★ wichtig, ★★ sehr wichtig, ★★★ Kern. Für einen einzelnen Satz: Text lange drücken und auswählen, dann unten rechts ⭐ tippen.</p></div>`;
  const liste = mkGefiltert();
  const erklaerKnopf = n => (n ? `<button class="btn mk-erkl-knopf" data-go="#/markiert/erklaeren">🧠 Diese ${n} neu erklären lassen</button>` : '');

  if (tab === 'erklaeren') { await mkErklaeren(nav, filter, wireFilter, liste, leer); return; }

  if (tab === 'zusammenfassung') {
    const teil = liste.filter(m => (m.ziele || {}).zusammenfassung);
    h(nav + filter + '<p class="muted small">Wird zusammengestellt …</p>');
    wireFilter();
    const sortiert = teil.slice().sort((a, b) => String(a.modul).localeCompare(String(b.modul)) || b.stufe - a.stufe);
    const blocks = await Promise.all(sortiert.map(async m => ({ m, b: await mkBlock(m) })));
    let modul = null, inhalt = '';
    for (const { m, b } of blocks) {
      if (m.modul !== modul) { modul = m.modul; inhalt += `<h2>${esc(mkModulName(modul))}</h2>`; }
      inhalt += `<div class="card mk-block mk-s${m.stufe}"><div class="kp-meta small"><span class="mk-st s${m.stufe}">${Markieren.STERNE(m.stufe)}</span><span class="muted">${esc(Markieren.ARTEN[m.art] || '')}</span></div>
        ${b.html}${m.notiz ? `<div class="mk-notiz">${esc(m.notiz)}</div>` : ''}</div>`;
    }
    h(nav + filter + (blocks.length ? `<div class="card"><h3>Zusammenfassung</h3><p class="muted small">${blocks.length} markierte Stellen, ★★★ zuerst. Speichern zum Beispiel nach <span class="mono">S:\\AI_Workspace\\_eingang</span>.</p>
        <div class="row"><button class="btn primary" id="mk-md">Als Markdown speichern</button><button class="btn" id="mk-copy">Text kopieren</button></div>
        ${navigator.share ? '<button class="btn" id="mk-share" style="margin-top:10px">Teilen …</button>' : ''}<p class="small" id="mk-msg"></p></div>` + inhalt + erklaerKnopf(blocks.length) : leer));
    wireFilter();
    if (!blocks.length) return;
    const text = mkMarkdown(blocks), name = `${today()}-robolernen-markierungen.md`;
    const msg = t => { document.getElementById('mk-msg').textContent = t; };
    document.getElementById('mk-md').onclick = () => Markieren.datei(name, text, 'text/markdown');
    document.getElementById('mk-copy').onclick = async () => { try { await navigator.clipboard.writeText(text); msg('Kopiert.'); } catch { msg('Kopieren nicht erlaubt, bitte Datei speichern.'); } };
    const sh = document.getElementById('mk-share');
    if (sh) sh.onclick = async () => {
      try {
        const f = new File([text], name, { type: 'text/markdown' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: 'Meine Markierungen' });
        else await navigator.share({ title: 'Meine Markierungen', text });
      } catch (e) { if (e.name !== 'AbortError') msg('Teilen hat nicht geklappt.'); }
    };
    return;
  }

  if (tab === 'ueben') {
    const teil = liste.filter(m => (m.ziele || {}).deck);
    const einheiten = (await Promise.all(teil.map(mkEinheit))).filter(i => i && i.kind !== 'guide');
    const merk = Markieren.merkKarten('deck', m => teil.includes(m));
    const arten = { alles: ['Alles gemischt', einheiten.concat(merk)], quiz: ['Nur Quiz', einheiten.filter(i => i.kind === 'quiz')],
      karten: ['Nur Karten und Spickliste', einheiten.filter(i => i.kind === 'card' || i.kind === 'cheat' || i.kind === 'build')], merk: ['Nur Merk-Karten', merk] };
    if (modus && arten[modus]) {
      // Wichtigstes zuerst, innerhalb der Stufe gemischt.
      const q = shuffle(arten[modus][1]).sort((a, b) => mkStufe(b) - mkStufe(a));
      runSession(q, `#/markiert/ueben/${modus}`, nav);
      return;
    }
    h(nav + filter + (teil.length ? `<div class="card"><h3>Eigenes Übungsdeck</h3><p class="muted small">Eine Runde nur aus deinen Markierungen im Filter oben (${teil.length}), ★★★ zuerst. Abschnitte, Textstellen, Formeln und Begriffe kommen als Merk-Karten.</p></div>
      ${Object.entries(arten).map(([k, [l, items]]) => `<button class="btn ${k === 'alles' ? 'primary' : ''}" style="margin-top:10px" ${items.length ? `data-go="#/markiert/ueben/${k}"` : 'disabled'}>${l} (${items.length})</button>`).join('')}` : leer));
    wireFilter();
    return;
  }

  // Liste
  const zeile = m => `<div class="card mk-item mk-s${m.stufe}">
      <div class="kp-meta small"><span class="mk-st s${m.stufe}">${Markieren.STERNE(m.stufe)} ${esc(Markieren.STUFEN[m.stufe])}</span><span class="muted">${esc(m.geaendert || m.erstellt || '')}</span></div>
      <div class="muted small">${esc(Markieren.ARTEN[m.art] || '')} · ${mkFeld(m) ? esc(`${mkFeld(m).icon} ${mkFeld(m).name}`) : esc(mkModulName(m.modul))}</div>
      <div>${m.art === 'textstelle' ? `„${esc(Markieren.kurz(m.text, 220))}“ <span class="muted small">in ${esc(m.titel)}</span>` : `<b>${esc(Markieren.kurz(m.titel, 160))}</b>`}</div>
      ${m.notiz ? `<div class="mk-notiz">${esc(m.notiz)}</div>` : ''}
      <div class="mk-tags small">${(m.sammlungen || []).map(x => `<span class="badge">${esc(x)}</span>`).join('')}${Object.entries(m.ziele || {}).filter(([, v]) => v).map(([k]) => `<span class="badge mk-zb">${esc(Markieren.ZIELE[k])}</span>`).join('')}</div>
      <div class="row" style="margin-top:8px"><button class="btn" data-hin="${esc(m.pfad || '#/')}">Hingehen</button><button class="btn" data-edit="${m.id}">Bearbeiten</button></div></div>`;
  const anteil = mkAnteil();
  h(nav + `<div class="card"><h3>Wie oft in der Runde?</h3>
      <p class="muted small">Anteil Markiertes in jeder Runde: <b id="mk-ant">${anteil} %</b> (${Math.round(SESSION_SIZE * anteil / 100)} von ${SESSION_SIZE}). Dazu kommt Markiertes nach einer richtigen Antwort früher wieder: ★ nach 70 %, ★★ nach 50 %, ★★★ nach 35 % der üblichen Zeit.</p>
      <input type="range" id="mk-regler" min="0" max="60" step="10" value="${anteil}" class="mk-regler"></div>` + filter +
    `<h2>${liste.length} von ${alle.length} Markierungen</h2>` + (liste.length ? liste.map(zeile).join('') + erklaerKnopf(liste.length) : alle.length ? '<p class="muted">Nichts passt zum Filter.</p>' : leer));
  wireFilter();
  const r = document.getElementById('mk-regler');
  r.oninput = () => { document.getElementById('mk-ant').textContent = `${r.value} %`; };
  r.onchange = () => { store.mkAnteil = +r.value; save(); route(); };
  $view.querySelectorAll('[data-hin]').forEach(b => b.onclick = () => { location.hash = b.dataset.hin; });
  $view.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => { const m = Markieren.liste().find(x => x.id === b.dataset.edit); if (m) Markieren.oeffne({ eintrag: m }); });
}

/* ---------- Navigation ---------- */
async function route() {
  const parts = (location.hash || '#/').slice(2).split('/').filter(Boolean);
  document.body.classList.remove('term-mode');
  // Offene Fenster schließen. Ein Fehler hier darf die Navigation nicht blockieren.
  const fenster = [typeof Kommentare !== 'undefined' && Kommentare, typeof Markieren !== 'undefined' && Markieren, typeof Hilfreich !== 'undefined' && Hilfreich,
    typeof Formeln !== 'undefined' && Formeln, typeof Glossar !== 'undefined' && Glossar, typeof Lexikon !== 'undefined' && Lexikon, typeof Wochenplan !== 'undefined' && Wochenplan, typeof Quest !== 'undefined' && Quest, typeof HwRaum !== 'undefined' && HwRaum];
  for (const o of fenster) { try { if (o && o.schliesse) o.schliesse(); } catch (e) { zeigeFehler(e); } }
  try {
    if (parts[0] === 'terminal') await (parts[1] ? viewTerminal(parts[1]) : viewTerminalList());
    else if (parts[0] === 't' && parts[1]) await viewTopic(parts[1], parts[2]);
    else if (parts[0] === 'k' && parts[1]) await viewKategorie(parts[1]);
    else if (parts[0] === 'mix') await viewMix();
    else if (parts[0] === 'daten') viewData();
    else if (parts[0] === 'module') viewModules();
    else if (parts[0] === 'kommentare') Kommentare.ansicht($view, setHeader);
    else if (parts[0] === 'hilfreich' && typeof Hilfreich !== 'undefined') Hilfreich.ansicht($view, setHeader);
    else if (parts[0] === 'markiert') await viewMarkiert(parts[1], parts[2]);
    else if (parts[0] === 'woche' && typeof Wochenplan !== 'undefined') await Wochenplan.ansicht($view, setHeader, parts[1]);
    else if (parts[0] === 'glossar' && typeof Glossar !== 'undefined') Glossar.ansicht($view, setHeader, parts[1], parts[2]);
    else if (parts[0] === 'labor' && typeof Labor !== 'undefined') {
      await Labor.ansicht($view, setHeader, parts[1], parts[2]);
      if (parts[1] && !parts[2] && typeof Quest !== 'undefined') await Quest.einstieg($view, parts[1]);
    }
    else if (parts[0] === 'quest' && typeof Quest !== 'undefined') await Quest.ansicht($view, setHeader, parts[1], parts[2]);
    else if (parts[0] === 'hw' && typeof HwRaum !== 'undefined') await HwRaum.ansicht($view, setHeader, parts[1], parts[2]);
    else if (parts[0] === 'gesetze' && typeof Glossar !== 'undefined') Glossar.ansicht($view, setHeader, 'gesetze', parts[1], parts[2]);
    else await viewHome();
  } catch (e) {
    console.error(e);
    h(`<div class="card"><h3>Das hat nicht geklappt</h3><p class="muted small">${esc(e.message)}</p><p class="muted small">${esc(fehlerOrt(e))} · App-Stand ${esc(APP_STAND)}</p></div><button class="btn" data-go="#/">Zur Übersicht</button>`);
  }
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-go]');
  if (!el) return;
  if (location.hash === el.dataset.go) route(); else location.hash = el.dataset.go;
});
window.addEventListener('hashchange', route);

/* Fehleranzeige: Unerwartete Fehler erscheinen als Hinweis oben, damit man sie auf dem Handy sieht und melden kann. */
function fehlerOrt(e) {
  const zeile = String((e && e.stack) || '').split('\n').find(l => /\.js/.test(l)) || '';
  const m = zeile.match(/([a-z]+\.js)[^:]*:(\d+):(\d+)/i);
  return m ? `${m[1]} Zeile ${m[2]}` : '';
}
function zeigeFehler(e) {
  const msg = (e && (e.message || e.reason && e.reason.message)) || String(e);
  let box = document.getElementById('fehlerbox');
  if (!box) {
    box = document.createElement('div'); box.id = 'fehlerbox'; box.className = 'fehlerbox';
    box.addEventListener('click', () => box.remove());
    document.body.appendChild(box);
  }
  box.innerHTML = `<b>Fehler:</b> ${esc(msg)}<br><span class="small">${esc(fehlerOrt(e && e.reason ? e.reason : e))} · ${esc(location.hash || '#/')} · App-Stand ${esc(APP_STAND)} · Antippen schließt</span>`;
}
window.addEventListener('error', ev => zeigeFehler(ev.error || ev));
window.addEventListener('unhandledrejection', ev => zeigeFehler(ev.reason || ev));

(async function start() {
  renderStreak();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    // Neue App-Version: Der neue Service Worker übernimmt sofort, die Seite lädt sich einmal neu.
    const hatteAlten = !!navigator.serviceWorker.controller;
    let neuGeladen = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hatteAlten && !neuGeladen) { neuGeladen = true; location.reload(); } });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(err => console.warn('Service Worker:', err));
  }
  try { await loadTopics(); await formelnNeu(); setTimeout(warmCache, 1500); setTimeout(packsAktualisieren, 2500); } catch (e) { h(`<div class="card"><h3>Inhalte nicht gefunden</h3><p class="muted small">${esc(e.message)}</p></div>`); return; }
  route();
})();
