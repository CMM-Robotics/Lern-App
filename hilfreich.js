/* RoboLernen – Hilfreich bewerten und Hinweise geben.
 * Neben jedem ☆ sitzt ein Balken-Knopf ▁▃▅: Wie gut hilft mir diese Karte, dieser Abschnitt, dieses Bild, dieses Datenblatt?
 *   leer = noch nicht bewertet, 1 = hilft kaum, 2 = hilft, 3 = hilft sehr
 * Antippen schaltet weiter, lange drücken öffnet die Hinweis-Palette (Stufe, Schnell-Hinweise, Freitext).
 * Die Bewertungen sind die Arbeitsliste für Verbesserungen und kommen mit in den Kommentar-Export.
 * Speicher: localStorage, getrennt von Markierungen und Fortschritt. Kommt mit in die Sicherung unter „Fortschritt“.
 *
 * Bezug (ref) wie bei den Markierungen (siehe markieren.js), dazu Bilder:
 *   <ref des Abschnitts oder der Karte>:fig:<titel oder nr>, formel:<id>:fig
 *   Ein Bild mit data-hf-ref="…" nimmt genau diesen Bezug (z. B. gesetz:figur:<id>).
 * Andere Teile der App: Hilfreich.knopf(ref, { art, modul, titel, pfad }) liefert den Knopf als HTML, ref ist ein beliebiger Text.
 */
'use strict';
const Hilfreich = (() => {
  const KEY = 'robolernen.bewertungen.v1';
  const STUFEN = { 1: 'hilft kaum', 2: 'hilft', 3: 'hilft sehr' };
  const HINWEISE = { bild: '🖼 mehr Bild', beispiel: '🧩 Beispiel fehlt', eselsbruecke: '🧠 Eselsbrücke fehlt', bezug: '🔗 Bezug zu anderem Gebiet',
    robotik: '🤖 Robotik-Bezug fehlt', lang: '✂ zu lang', unklar: '❓ unklar oder Fehler' };
  const ARTEN = { karte: 'Lernkarte', quiz: 'Quizfrage', spick: 'Spickliste', befehl: 'Befehl', abschnitt: 'Leitfaden', bild: 'Bild',
    formel: 'Formel', begriff: 'Glossar', merk: 'Merk-Karte', gesetz: 'Naturgesetze', labor: 'Labor', seite: 'Ansicht' };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const pad = x => String(x).padStart(2, '0');
  const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const kurz = (s, n = 140) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const slug = s => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

  /* Drei Balken wie beim Empfang. Gefüllt bis zur Stufe, der Rest blass. */
  const BALKEN = n => `<svg viewBox="0 0 18 16" class="hf-svg" aria-hidden="true">${[[1, 10, 5], [7, 6, 9], [13, 1, 14]]
    .map(([x, y, h], i) => `<rect x="${x}" y="${y}" width="4" height="${h}" rx="1"${i < n ? ' class="an"' : ''}/>`).join('')}</svg>`;

  let list = (() => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l : []; } catch { return []; } })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* Speicher gesperrt */ } auffrischen(); };

  const infos = new Map();
  const eintrag = ref => list.find(b => b.ref === ref);
  const stufe = ref => { const b = eintrag(ref); return b ? b.hilft || 0 : 0; };
  function artVonRef(ref) {
    const t = String(ref).split(':');
    if (t.includes('fig')) return 'bild';
    if (t[0] === 'mark') return 'merk';
    if (t[0] === 'gesetz') return t[1] === 'figur' ? 'bild' : 'gesetz';
    if (t[0] === 'labor') return t[1] === 'sim' ? 'bild' : 'labor';
    if (t[0] === 'formel' || t[0] === 'begriff' || t[0] === 'seite') return t[0];
    return { card: 'karte', quiz: 'quiz', cheat: 'spick', build: 'befehl', guide: 'abschnitt' }[t[2]] || 'seite';
  }
  const modulVonRef = ref => { const t = String(ref).split(':'); return ['formel', 'begriff', 'seite', 'mark', 'gesetz', 'labor'].includes(t[0]) ? '' : t[0]; };
  function infoVon(ref) {
    const i = infos.get(ref);
    if (i) return i;
    const el = document.querySelector(`[data-mk-ref="${CSS.escape(ref)}"]`);
    const h = el && el.querySelector('h3, .front, .cmd, h4');
    return { titel: h ? kurz(h.textContent, 100) : ((document.getElementById('title') || {}).textContent || ''), pfad: location.hash || '#/' };
  }

  /* Stufe setzen (0 = Stufe entfernen). Hinweise und Text bleiben, solange es welche gibt. */
  function setze(ref, n, extra) {
    let b = eintrag(ref);
    const info = infoVon(ref);
    if (!b) {
      if (!n && !(extra && ((extra.hinweise || []).length || extra.text))) return null;
      b = { ref, art: ARTEN[info.art] ? info.art : artVonRef(ref), modul: info.modul || modulVonRef(ref), hilft: 0, hinweise: [], text: '',
        titel: info.titel || '', pfad: info.pfad || location.hash || '#/', erstellt: stamp(), verlauf: [] };
      list.push(b);
    }
    if (info.titel && !b.titel) b.titel = info.titel;
    if (extra) Object.assign(b, extra);
    if ((b.hilft || 0) !== n) {
      b.hilft = n;
      if (n) { b.verlauf = (b.verlauf || []).concat({ hilft: n, am: stamp().slice(0, 10) }).slice(-20); }
    }
    b.geaendert = stamp();
    if (!b.hilft && !(b.hinweise || []).length && !b.text) list = list.filter(x => x !== b);
    save();
    return b;
  }

  /* ---------- Knopf neben dem Stern ---------- */
  function knopf(ref, info) {
    if (info) infos.set(ref, info);
    const n = stufe(ref);
    return `<button type="button" class="hf-knopf h${n}" data-hf="${esc(ref)}" title="Wie gut hilft dir das? (lange drücken: Hinweis geben)" aria-label="Hilfreich, ${n ? STUFEN[n] : 'nicht bewertet'}">${BALKEN(n)}</button>`;
  }
  /* Bilder bekommen den Knopf oben rechts. Aufruf aus Anschauung.mount. */
  function anBild(el, fig) {
    let ref;
    const box = el.closest('[data-mk-ref]');
    const teil = fig && fig.titel ? slug(fig.titel) : (el.dataset.fig || '0');
    if (el.dataset.hfRef) ref = el.dataset.hfRef;
    else if (box) ref = `${box.dataset.mkRef}:fig:${teil}`;
    else {
      const p = el.closest('#fx-panel, #gx-panel');
      const s = p && p.querySelector('[data-mk]');
      ref = s ? `${s.dataset.mk}:fig` : `seite:${location.hash || '#/'}:fig:${teil}`;
    }
    const oben = box ? infoVon(box.dataset.mkRef) : {};
    const titel = fig && fig.titel ? fig.titel : `Bild${oben.titel ? ` in „${kurz(oben.titel, 60)}“` : ''}`;
    el.classList.add('hf-fig');
    el.insertAdjacentHTML('afterbegin', knopf(ref, { art: 'bild', modul: oben.modul || modulVonRef(ref), titel, pfad: location.hash || '#/' }));
  }
  function auffrischen() {
    document.querySelectorAll('.hf-knopf[data-hf]').forEach(k => {
      const n = stufe(k.dataset.hf);
      if (k.classList.contains('h' + n)) return;
      k.className = `hf-knopf h${n}`; k.innerHTML = BALKEN(n);
      k.setAttribute('aria-label', `Hilfreich, ${n ? STUFEN[n] : 'nicht bewertet'}`);
    });
  }

  let langGedrueckt = false, timer = null;
  function wire() {
    document.addEventListener('pointerdown', e => {
      const k = e.target.closest('.hf-knopf[data-hf]');
      if (!k) return;
      langGedrueckt = false;
      clearTimeout(timer);
      timer = setTimeout(() => { langGedrueckt = true; oeffne(k.dataset.hf); }, 550);
    }, true);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, () => clearTimeout(timer), true));
    document.addEventListener('contextmenu', e => { if (e.target.closest('.hf-knopf')) e.preventDefault(); }, true);
    // Antippen: leer → hilft kaum → hilft → hilft sehr → leer. Fängt den Tipp ab, bevor die Karte umdreht.
    document.addEventListener('click', e => {
      if (document.body.classList.contains('kp-picking') || document.body.classList.contains('mk-picking')) return;
      const k = e.target.closest('.hf-knopf[data-hf]');
      if (!k) return;
      e.preventDefault(); e.stopPropagation();
      if (langGedrueckt) { langGedrueckt = false; return; }
      const n = (stufe(k.dataset.hf) + 1) % 4;
      setze(k.dataset.hf, n);
      k.classList.add('hf-puls'); setTimeout(() => k.classList.remove('hf-puls'), 300);
      if (n === 1) frage(k.dataset.hf);
      else { if ($frage) $frage.hidden = true; meldung(n ? `${STUFEN[n]} · lange drücken für Hinweis` : 'Bewertung entfernt', n); }
    }, true);
  }

  let $toast, toastT;
  function meldung(t, n = 0) {
    if (!$toast) { $toast = document.createElement('div'); $toast.id = 'hf-toast'; document.body.append($toast); }
    $toast.className = `h${n}`; $toast.innerHTML = (n ? BALKEN(n) + ' ' : '') + esc(t); $toast.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { $toast.hidden = true; }, 1500);
  }
  /* Nach „hilft kaum“: kurz anbieten, einen Hinweis dazu zu geben. */
  let $frage, frageT;
  function frage(ref) {
    if ($toast) $toast.hidden = true;
    if (!$frage) { $frage = document.createElement('div'); $frage.id = 'hf-frage'; document.body.append($frage); }
    $frage.innerHTML = `<span>${BALKEN(1)} hilft kaum</span><button type="button" class="btn">Hinweis dazu?</button>`;
    $frage.hidden = false;
    $frage.querySelector('button').onclick = () => { $frage.hidden = true; oeffne(ref); };
    clearTimeout(frageT); frageT = setTimeout(() => { $frage.hidden = true; }, 5000);
  }

  /* ---------- Hinweis-Palette ---------- */
  let $panel, aktuell = null;
  function oeffne(ref) {
    if (!$panel) { $panel = document.createElement('div'); $panel.id = 'hf-panel'; $panel.hidden = true; document.body.append($panel); }
    if ($frage) $frage.hidden = true;
    if (typeof Markieren !== 'undefined') Markieren.schliesse();
    const b = eintrag(ref);
    const info = b || infoVon(ref);
    const w = { hilft: b ? b.hilft || 0 : 0, hinweise: b ? (b.hinweise || []).slice() : [] };
    aktuell = { ref, w };
    const art = (b && b.art) || info.art || artVonRef(ref);
    $panel.innerHTML = `<div class="kp-head"><b>${BALKEN(3)} Wie gut hilft dir das?</b><span class="muted small"></span><button type="button" class="kp-x" aria-label="Schließen">✕</button></div>
      <div class="kp-stelle small"><span class="muted">Stelle:</span> ${esc(ARTEN[art] || 'Stelle')}${info.titel ? `: ${esc(kurz(info.titel, 110))}` : ''}</div>
      <div class="kp-arten hf-stufen">${[1, 2, 3].map(n => `<button type="button" data-h="${n}" class="h${n} ${n === w.hilft ? 'on' : ''}">${BALKEN(n)} ${STUFEN[n]}</button>`).join('')}</div>
      <div class="label">Was würde es besser machen?</div>
      <div class="kp-arten hf-chips">${Object.entries(HINWEISE).map(([k, l]) => `<button type="button" data-c="${k}" class="${w.hinweise.includes(k) ? 'on' : ''}">${l}</button>`).join('')}</div>
      <textarea id="hf-text" placeholder="Eigener Hinweis (optional), z. B. „Vergleich mit Wasserleitung wäre gut“">${esc(b ? b.text || '' : '')}</textarea>
      <div class="row"><button type="button" class="btn" data-go="#/hilfreich">Alle (${list.length})</button><button type="button" class="btn primary" id="hf-save">Speichern</button></div>
      ${b ? '<button type="button" class="btn bad" id="hf-del" style="margin-top:8px">Bewertung und Hinweise entfernen</button>' : ''}`;
    $panel.hidden = false;
    $panel.querySelector('.kp-x').onclick = schliesse;
    $panel.querySelector('[data-go]').addEventListener('click', schliesse);
    $panel.querySelectorAll('[data-h]').forEach(x => x.onclick = () => {
      const n = +x.dataset.h; w.hilft = w.hilft === n ? 0 : n;
      $panel.querySelectorAll('[data-h]').forEach(y => y.classList.toggle('on', +y.dataset.h === w.hilft));
    });
    $panel.querySelectorAll('[data-c]').forEach(x => x.onclick = () => {
      const k = x.dataset.c, i = w.hinweise.indexOf(k);
      if (i < 0) w.hinweise.push(k); else w.hinweise.splice(i, 1);
      x.classList.toggle('on', i < 0);
    });
    $panel.querySelector('#hf-save').onclick = speichere;
    const del = $panel.querySelector('#hf-del');
    if (del) { let armed = false; del.onclick = () => { if (!armed) { armed = true; del.textContent = 'Sicher? Noch einmal tippen'; return; } list = list.filter(x => x.ref !== ref); save(); meldung('Bewertung entfernt'); schliesse(); }; }
  }
  function speichere() {
    const { ref, w } = aktuell;
    const text = $panel.querySelector('#hf-text').value.trim();
    const b = setze(ref, w.hilft, { hinweise: w.hinweise, text });
    meldung(b ? (w.hilft ? `${STUFEN[w.hilft]} · gespeichert` : 'Hinweis gespeichert') : 'Nichts zu speichern', w.hilft);
    schliesse();
  }
  function schliesse() { if ($panel) $panel.hidden = true; if ($frage) $frage.hidden = true; }

  /* ---------- Export ---------- */
  const sterne = b => (typeof Markieren !== 'undefined' && !b.ref.includes(':fig') ? Markieren.stufe(b.ref) : 0);
  const rang = b => [b.hilft === 1 ? 0 : b.hilft === 0 ? 1 : b.hilft === 2 ? 2 : 3, -sterne(b)];
  const sortiert = () => list.slice().sort((a, b) => { const x = rang(a), y = rang(b); return x[0] - y[0] || x[1] - y[1] || String(b.geaendert).localeCompare(String(a.geaendert)); });
  function alsMarkdown(alsTeil) {
    const l = sortiert();
    let s = alsTeil ? '' : `---\ntyp: app-rueckmeldung\nquelle: RoboLernen Hilfreich-Bewertung\nexportiert: ${stamp().slice(0, 10)}\nanzahl: ${l.length}\n---\n\n`;
    s += `${alsTeil ? '## ' : '# '}Wie gut hilft es mir? (${l.length} bewertet, ${l.filter(b => b.hilft === 1).length} davon helfen kaum)\n\n`;
    const gruppen = [[1, 'Hilft kaum (zuerst verbessern)'], [0, 'Nur Hinweis, ohne Stufe'], [2, 'Hilft'], [3, 'Hilft sehr (so lassen)']];
    for (const [n, titel] of gruppen) {
      const teil = l.filter(b => (b.hilft || 0) === n);
      if (!teil.length) continue;
      s += `${alsTeil ? '### ' : '## '}${titel}\n\n`;
      for (const b of teil) {
        const st = sterne(b);
        s += `- ${ARTEN[b.art] || b.art}: ${b.titel || b.ref}${st ? ` (${'★'.repeat(st)})` : ''}\n`;
        if ((b.hinweise || []).length) s += `  - Hinweise: ${b.hinweise.map(k => (HINWEISE[k] || k).replace(/^\S+\s/, '')).join(', ')}\n`;
        if (b.text) s += `  - Text: ${b.text.replace(/\n+/g, ' ')}\n`;
        if ((b.verlauf || []).length > 1) s += `  - Verlauf: ${b.verlauf.map(v => `${v.hilft} (${v.am})`).join(' → ')}\n`;
        s += `  - Wo: \`${b.pfad}\` · Bezug \`${b.ref}\` · ${b.geaendert || b.erstellt}\n`;
      }
      s += '\n';
    }
    return s;
  }
  function datei(name, inhalt, typ) {
    const blob = new Blob([inhalt], { type: typ });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---------- Ansicht „Hilfreich“ (#/hilfreich), Reiter neben den Kommentaren ---------- */
  const reiter = aktiv => `<div class="hf-reiter"><button class="btn ${aktiv === 'k' ? 'primary' : ''}" data-go="#/kommentare">💬 Kommentare</button><button class="btn ${aktiv === 'h' ? 'primary' : ''}" data-go="#/hilfreich">${BALKEN(3)} Hilfreich (${list.length})</button></div>`;
  let filter = 'alle';
  function ansicht($view, setHeader) {
    setHeader('Wie gut hilft es?', '#/');
    const d = stamp().slice(0, 10);
    const l = sortiert().filter(b => filter === 'alle' || String(b.hilft || 0) === filter);
    const zeile = b => {
      const st = sterne(b);
      return `<div class="card hf-item h${b.hilft || 0}"><div class="kp-meta small"><span class="hf-st h${b.hilft || 0}">${BALKEN(b.hilft || 0)} ${b.hilft ? STUFEN[b.hilft] : 'ohne Stufe'}${st ? ` <span class="mk-st s${st}">${'★'.repeat(st)}</span>` : ''}</span><span class="muted">${esc(ARTEN[b.art] || b.art)}</span></div>
        <div><b>${esc(b.titel || b.ref)}</b></div>
        ${(b.hinweise || []).length ? `<div class="hf-tags">${b.hinweise.map(k => `<span class="badge">${esc(HINWEISE[k] || k)}</span>`).join(' ')}</div>` : ''}
        ${b.text ? `<div class="hf-text">${esc(b.text)}</div>` : ''}
        ${(b.verlauf || []).length > 1 ? `<div class="muted small">Verlauf: ${b.verlauf.map(v => STUFEN[v.hilft]).map(esc).join(' → ')}</div>` : ''}
        <div class="row" style="margin-top:8px"><button class="btn" data-hin="${esc(b.pfad)}">Hingehen</button><button class="btn" data-edit="${esc(b.ref)}">Ändern</button><button class="btn bad" data-del="${esc(b.ref)}">Entfernen</button></div></div>`;
    };
    $view.innerHTML = `${reiter('h')}
      <div class="card"><h3>Was hilft, was nicht?</h3>
        <p class="muted small">Neben jedem ☆ sitzt ${BALKEN(2)}. Antippen bewertet: hilft kaum, hilft, hilft sehr. Lange drücken öffnet die Hinweise. „Hilft kaum“ und wichtig (★★★) steht oben: Das überarbeiten wir zuerst. Der Export landet zusammen mit den Kommentaren, zum Beispiel in <span class="mono">S:\\AI_Workspace\\_eingang</span>.</p>
        <div class="row"><button class="btn primary" id="hf-md">Als Markdown speichern</button><button class="btn" id="hf-copy">Text kopieren</button></div><p class="small" id="hf-emsg"></p></div>
      <div class="kp-arten hf-filter">${[['alle', 'Alle'], ['1', STUFEN[1]], ['2', STUFEN[2]], ['3', STUFEN[3]], ['0', 'nur Hinweis']].map(([k, t]) => `<button type="button" data-f="${k}" class="${filter === k ? 'on' : ''}">${t} (${k === 'alle' ? list.length : list.filter(b => String(b.hilft || 0) === k).length})</button>`).join('')}</div>
      ${l.map(zeile).join('') || `<p class="muted">${list.length ? 'Nichts in diesem Filter.' : 'Noch nichts bewertet. Tippe an einer Karte, einem Abschnitt oder Bild auf die Balken neben dem ☆.'}</p>`}`;
    const msg = t => { $view.querySelector('#hf-emsg').textContent = t; };
    $view.querySelector('#hf-md').onclick = () => datei(`${d}-robolernen-hilfreich.md`, alsMarkdown(false), 'text/markdown');
    $view.querySelector('#hf-copy').onclick = async () => { try { await navigator.clipboard.writeText(alsMarkdown(false)); msg('Kopiert.'); } catch { msg('Kopieren nicht erlaubt, bitte Datei speichern.'); } };
    $view.querySelectorAll('[data-f]').forEach(x => x.onclick = () => { filter = x.dataset.f; ansicht($view, setHeader); });
    $view.querySelectorAll('[data-hin]').forEach(x => x.onclick = () => { location.hash = x.dataset.hin; });
    $view.querySelectorAll('[data-edit]').forEach(x => x.onclick = () => oeffne(x.dataset.edit));
    $view.querySelectorAll('[data-del]').forEach(x => {
      let armed = false;
      x.onclick = () => { if (!armed) { armed = true; x.textContent = 'Sicher?'; return; } list = list.filter(b => b.ref !== x.dataset.del); save(); ansicht($view, setHeader); };
    });
  }

  function start() { if (start.done) return; start.done = true; wire(); }
  document.addEventListener('DOMContentLoaded', start);
  if (document.readyState !== 'loading') start();
  return {
    STUFEN, HINWEISE, BALKEN, knopf, anBild, stufe, setze, oeffne, schliesse, ansicht, reiter, alsMarkdown,
    liste: () => list, anzahl: () => list.length, kaum: () => list.filter(b => b.hilft === 1).length,
    setzeAlle: neu => { if (Array.isArray(neu)) { list = neu; save(); } },
  };
})();
