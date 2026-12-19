/* RoboLernen – Formel-Erklärungen: Formeln sind antippbar. Antippen öffnet ein Fenster mit Größen, Herleitung,
 * Warum, Vorstellen (Analogie und interaktives Bild), Robotik-Bezug und den Zusammenhängen zu anderen Formeln.
 * Daten: content/formeln.json (eingebaut) und das Feld formeln in importierten Modulpaketen.
 * Verweis im Text: {f:<id>}. An Karten, Quizfragen und Spicklisten-Einträgen: Feld formel (eine id oder eine Liste).
 * Zusätzlich wird jede Formel in `Backticks` erkannt: Passt sie zu einer bekannten Formel (auch über alias), öffnet sie deren Erklärung.
 * Formeln ohne Erklärung stehen nur gesetzt im Text (Klasse fsatz), ohne Kästchen und ohne Antippen.
 */
'use strict';
const Formeln = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const mdx = s => (typeof md === 'function' ? md(s) : `<p>${esc(s)}</p>`);
  /* Formel gesetzt (Brüche, Indizes) über formelsatz.js, sonst als Text. */
  const satz = (text, block) => (typeof Formelsatz !== 'undefined' && Formelsatz.setze(text, block)) || esc(text);
  let alle = new Map();
  /* Verknüpfungsarten: Text aus Sicht der geöffneten Formel und die Gegenrichtung. */
  const ARTEN = {
    'folgt-aus': { text: 'Entsteht aus', gegen: 'fuehrt-zu' },
    'fuehrt-zu': { text: 'Führt zu', gegen: 'folgt-aus' },
    'geschwister': { text: 'Gleiche Größe, anders ausgedrückt', gegen: 'geschwister' },
    'spezialfall': { text: 'Spezialfall von', gegen: 'allgemeiner' },
    'allgemeiner': { text: 'Spezialfälle', gegen: 'spezialfall' },
    'analog': { text: 'Gleich gebaut in einem anderen Gebiet', gegen: 'analog' },
  };
  const REIHE = ['folgt-aus', 'spezialfall', 'geschwister', 'fuehrt-zu', 'allgemeiner', 'analog'];

  /* Eingebaute Formeln und die aus Paketen zusammenführen, Gegenrichtungen ergänzen. */
  function setze(listen) {
    alle = new Map();
    for (const { formeln, quelle } of listen) for (const f of formeln || []) {
      if (!f || !/^[a-z0-9-]{1,60}$/.test(f.id || '') || !f.formel) continue;
      alle.set(f.id, Object.assign({}, f, { _quelle: quelle || '', _links: new Map() }));
    }
    const link = (a, b, art) => { const fa = alle.get(a); if (fa && alle.has(b) && !fa._links.has(b)) fa._links.set(b, art); };
    for (const f of alle.values()) for (const v of f.verwandt || []) {
      if (!ARTEN[v.art]) continue;
      link(f.id, v.id, v.art);
      link(v.id, f.id, ARTEN[v.art].gegen);
    }
  }
  async function laden(packs) {
    let eingebaut = [];
    try { const r = await fetch('content/formeln.json'); if (r.ok) eingebaut = (await r.json()).formeln || []; } catch { /* offline ohne Speicher: dann nur Pakete */ }
    const ausPaketen = Object.values(packs || {}).filter(p => Array.isArray(p.formeln)).map(p => ({ formeln: p.formeln, quelle: p.topic && p.topic.title }));
    setze([{ formeln: eingebaut, quelle: '' }].concat(ausPaketen));
  }
  /* ---------- Formeln im Text erkennen ---------- */
  const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  // Eine Seite einer Gleichung vergleichbar machen: Leerzeichen weg, Malzeichen vereinheitlicht.
  const norm = s => String(s).replace(/\s+/g, '').replace(/[*×⋅]/g, '·').replace(/−/g, '-');
  const seiten = s => String(s).split('=').map(norm).filter(Boolean);
  /* Bekannte Formeln, deren Seiten alle im Text vorkommen (auch über alias). Genaue Treffer zuerst. */
  function finde(text) {
    // Mehrere Formeln in einem Text („a = b, c = d“ oder „a | b“) einzeln prüfen.
    const teile = String(text).split(/,\s+|\s+\|\s+/);
    if (teile.length > 1) return [...new Set(teile.flatMap(einzeln))];
    return einzeln(text);
  }
  function einzeln(text) {
    const t = new Set(seiten(text));
    if (t.size < 2) return [];
    const treffer = [];
    for (const f of alle.values()) for (const form of [f.formel].concat(f.alias || [])) {
      const s = seiten(form);
      if (s.length >= 2 && s.every(x => t.has(x))) { treffer.push({ id: f.id, genau: s.length === t.size }); break; }
    }
    return treffer.sort((a, b) => b.genau - a.genau).map(x => x.id);
  }
  /* Sieht der Text wie eine physikalisch-mathematische Formel aus (und nicht wie Code)? */
  function istFormel(text) {
    const t = String(text);
    if (t.length > 70 || !/[^=!<>:]=[^=]/.test(' ' + t + ' ') || /==|:=|[+\-*]=|["'?&\[\]{}#$@\\]|\n/.test(t)) return false;
    if (/[A-Z]{3,}_|_[A-Z]{3,}|\b(export|set|let|const|var)\s|=\s*\/|\/\w+\/|--|\w\.\w+\(/.test(t)) return false; // Shell, Pfade, Code
    if (/[·×/²³√Σπωτρ∆Δ^≈−∝]/.test(t)) return true;
    // Schlichte Gleichungen wie „v = (3; 2)“ oder „f = 50 Hz“: nur Buchstaben, Zahlen, Klammern und Rechenzeichen, kurze Namen
    return t.length <= 40 && /^[\wÀ-žΑ-ω\s()|;,.+\-%]+=[\wÀ-žΑ-ω\s()|;,.+\-%]+$/.test(t) && !/[a-z]{3,}_|_[a-z]{4,}|\(\)|\.\w+\(/.test(t) && !/^\s*[a-z]{4,}\s*=/.test(t);
  }
  /* <code>…</code> mit Formel → Chip. */
  function codeChip(inner) {
    const text = unesc(inner);
    if (!istFormel(text) && !finde(text).length) return null;
    const ids = finde(text);
    if (ids.length) return `<button type="button" class="fchip" data-formel="${esc(ids[0])}" title="Erklärung öffnen"><span class="fchip-f">${satz(text)}</span></button>`;
    // Ohne Erklärung: nur sauber gesetzt im Text, ohne Kästchen und ohne Antippen
    return `<span class="fsatz">${satz(text)}</span>`;
  }

  const get = id => alle.get(id);
  const liste = () => [...alle.values()];

  /* Formel im Fließtext als antippbarer Chip. Unbekannte id: Text bleibt sichtbar. */
  function chip(id) {
    const f = alle.get(id);
    if (!f) return `<code>${esc(id)}</code>`;
    return `<button type="button" class="fchip" data-formel="${esc(id)}" title="Erklärung öffnen"><span class="fchip-f">${satz(f.formel)}</span></button>`;
  }
  /* Im Text: {f:id} ersetzen. Wird nach dem Escapen angewendet, darum nur auf die Klammerform. */
  const ersetze = html => String(html).replace(/\{f:([a-z0-9-]{1,60})\}/g, (_, id) => chip(id))
    .replace(/<code>([^<]{1,200})<\/code>/g, (ganz, inner) => codeChip(inner) || ganz);
  /* Zeile mit Chips für ein formel-Feld (id oder Liste). */
  function zeile(feld, text) {
    const ids = (Array.isArray(feld) ? feld : feld ? [feld] : text ? finde(text) : []).filter(id => alle.has(id));
    return ids.length ? `<div class="frow"><span class="label">Warum ist das so?</span>${ids.map(chip).join('')}</div>` : '';
  }

  /* ---------- Fenster ---------- */
  let $bg, $panel, verlauf = [];
  function baue() {
    $bg = document.createElement('div'); $bg.id = 'fx-bg'; $bg.hidden = true;
    $panel = document.createElement('div'); $panel.id = 'fx-panel'; $panel.hidden = true;
    $panel.setAttribute('role', 'dialog'); $panel.setAttribute('aria-label', 'Formel-Erklärung');
    document.body.append($bg, $panel);
    $bg.addEventListener('click', schliesse);
    // Fängt Antippen einer Formel überall ab, bevor Karte umdreht oder Eintrag aufklappt.
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-formel]');
      const n = !b && e.target.closest('[data-formel-neu]');
      if ((!b && !n) || document.body.classList.contains('kp-picking')) return;
      e.preventDefault(); e.stopPropagation();
      if (b) oeffne(b.dataset.formel, $panel.contains(b)); else oeffneNeu(n.dataset.formelNeu);
    }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$panel.hidden) schliesse(); });
  }
  function abschnitt(titel, inhalt) { return inhalt ? `<section class="fx-sec"><h4>${titel}</h4>${inhalt}</section>` : ''; }
  function oeffne(id, weiter) {
    const f = alle.get(id);
    if (!f) return;
    if (!weiter) verlauf = [];
    if (verlauf[verlauf.length - 1] !== id) verlauf.push(id);
    const groessen = (f.groessen || []).length ? `<table class="fx-gr">${f.groessen.map(g => `<tr><td class="mono">${esc(g.sym)}</td><td>${esc(g.name)}</td><td class="muted">${esc(g.einheit || '')}</td></tr>`).join('')}</table>` : '';
    const herl = (f.herleitung || []).length ? `<ol class="fx-steps">${f.herleitung.map(s => `<li>${mdx(s)}</li>`).join('')}</ol>` : '';
    const gleich = typeof Gesetze !== 'undefined' ? Gesetze.gleiches(id) : { html: '', ids: new Set() };
    const gruppen = REIHE.map(art => {
      const ids = [...f._links].filter(([x, a]) => a === art && !(art === 'analog' && gleich.ids.has(x))).map(([x]) => x);
      return ids.length ? `<div class="fx-link"><div class="label">${ARTEN[art].text}</div>${ids.map(chip).join('')}</div>` : '';
    }).join('');
    $panel.innerHTML = `<div class="fx-head">
        ${verlauf.length > 1 ? '<button type="button" class="fx-back" aria-label="Zurück">‹</button>' : ''}
        <div class="fx-titel"><div class="fx-formel">${satz(f.formel)}</div><div class="muted small">${esc(f.name || '')}</div>${typeof Gesetze !== 'undefined' ? Gesetze.etikett(f) : ''}</div>
        ${typeof Markieren !== 'undefined' ? Markieren.stern(`formel:${id}`, { art: 'formel', modul: '', titel: `${f.formel} (${f.name || ''})`, text: f.kurz || '', pfad: location.hash || '#/' }) : ''}
        <button type="button" class="fx-x" aria-label="Schließen">✕</button></div>
      <div class="fx-body">
        ${f.kurz ? `<p class="fx-kurz">${esc(f.kurz)}</p>` : ''}
        ${abschnitt('Was steht da?', groessen)}
        ${abschnitt('So entsteht die Formel', herl)}
        ${abschnitt('Warum ist das so?', f.warum ? mdx(f.warum) : '')}
        ${abschnitt('Stell es dir so vor', (f.vorstellen ? mdx(f.vorstellen) : '') + (f.figur && typeof Anschauung !== 'undefined' ? '<div class="fig" id="fx-fig"></div>' : ''))}
        ${abschnitt('Beispiel', f.beispiel ? mdx(f.beispiel) : '')}
        ${f.gilt ? `<div class="fx-gilt"><b>Gilt wann?</b> ${mdx(f.gilt)}</div>` : ''}
        ${f.robotik ? `<div class="bezug">${mdx(f.robotik)}</div>` : ''}
        ${f.merke ? `<div class="memo">${esc(f.merke)}</div>` : ''}
        ${abschnitt('Gleiches in anderen Gebieten', gleich.html)}
        ${abschnitt('Zusammenhänge', gruppen)}
        ${f._quelle || f.quelle ? `<p class="muted small">Quelle: ${esc([f._quelle, f.quelle].filter(Boolean).join(', '))}</p>` : ''}
      </div>`;
    $panel.querySelector('.fx-x').onclick = schliesse;
    const back = $panel.querySelector('.fx-back');
    if (back) back.onclick = () => { verlauf.pop(); const prev = verlauf.pop(); oeffne(prev, true); };
    // Zwischenschritte in der Herleitung: gesetzt, aber nicht als „Erklärung wünschen“ antippbar
    $panel.querySelectorAll('.fx-body .fchip.neu').forEach(b => { const sp = document.createElement('span'); sp.className = 'fsatz'; sp.innerHTML = b.innerHTML; b.replaceWith(sp); });
    const fig = $panel.querySelector('#fx-fig');
    if (fig) Anschauung.mount(fig, f.figur);
    $bg.hidden = false; $panel.hidden = false;
    $panel.scrollTop = 0;
    document.body.classList.add('fx-open');
  }
  /* Formel ohne ausführliche Erklärung: sagen, dass sie fehlt, und Wunsch merken. */
  function oeffneNeu(text) {
    verlauf = [];
    const nah = [...alle.values()].filter(f => {
      const sym = new Set((f.groessen || []).map(g => g.sym));
      return [...sym].some(x => x.length <= 3 && new RegExp(`(^|[^\\wÀ-ž])${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\wÀ-ž]|$)`).test(text));
    }).slice(0, 6);
    $panel.innerHTML = `<div class="fx-head"><div class="fx-titel"><div class="fx-formel">${satz(text)}</div><div class="muted small">Noch ohne ausführliche Erklärung</div></div>
        <button type="button" class="fx-x" aria-label="Schließen">✕</button></div>
      <div class="fx-body"><p class="fx-kurz">Zu dieser Formel gibt es noch keine ausführliche Erklärung. Tippe auf „Erklärung wünschen“, dann landet sie auf der Liste für das nächste Update.</p>
        <button type="button" class="btn primary" id="fx-wunsch">💡 Erklärung wünschen</button><p class="small muted" id="fx-msg"></p>
        ${nah.length ? `<section class="fx-sec"><h4>Erklärte Formeln mit denselben Größen</h4>${nah.map(f => chip(f.id)).join('')}</section>` : ''}</div>`;
    $panel.querySelector('.fx-x').onclick = schliesse;
    $panel.querySelector('#fx-wunsch').onclick = e => {
      const ok = typeof Kommentare !== 'undefined' && Kommentare.merke && Kommentare.merke(`Bitte ausführliche Erklärung zur Formel ${text}`, `Formel ${text}`);
      $panel.querySelector('#fx-msg').textContent = ok ? 'Gemerkt. Du findest den Wunsch unter „Meine Kommentare zur App“.' : 'Konnte nicht gespeichert werden.';
      e.target.disabled = true;
    };
    $bg.hidden = false; $panel.hidden = false; $panel.scrollTop = 0;
    document.body.classList.add('fx-open');
  }
  function schliesse() {
    if (!$panel) return;
    $panel.hidden = true; $bg.hidden = true; verlauf = [];
    document.body.classList.remove('fx-open');
  }
  baue();
  return { laden, setze, get, liste, finde, istFormel, chip, ersetze, zeile, oeffne, oeffneNeu, schliesse };
})();
