/* RoboLernen – Formel-Erklärungen: An Formeln steht ein ❗. Antippen öffnet ein Fenster mit Größen, Herleitung,
 * Warum, Vorstellen (Analogie und interaktives Bild), Robotik-Bezug und den Zusammenhängen zu anderen Formeln.
 * Daten: content/formeln.json (eingebaut) und das Feld formeln in importierten Modulpaketen.
 * Verweis im Text: {f:<id>}. An Karten, Quizfragen und Spicklisten-Einträgen: Feld formel (eine id oder eine Liste).
 */
'use strict';
const Formeln = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const mdx = s => (typeof md === 'function' ? md(s) : `<p>${esc(s)}</p>`);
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
  const get = id => alle.get(id);
  const liste = () => [...alle.values()];

  /* Formel im Fließtext als Chip mit ❗ darüber. Unbekannte id: Text bleibt sichtbar. */
  function chip(id) {
    const f = alle.get(id);
    if (!f) return `<code>${esc(id)}</code>`;
    return `<button type="button" class="fchip" data-formel="${esc(id)}" title="Erklärung öffnen"><span class="fchip-f">${esc(f.formel)}</span><span class="fchip-x">❗</span></button>`;
  }
  /* Im Text: {f:id} ersetzen. Wird nach dem Escapen angewendet, darum nur auf die Klammerform. */
  const ersetze = html => String(html).replace(/\{f:([a-z0-9-]{1,60})\}/g, (_, id) => chip(id));
  /* Zeile mit Chips für ein formel-Feld (id oder Liste). */
  function zeile(feld) {
    const ids = (Array.isArray(feld) ? feld : feld ? [feld] : []).filter(id => alle.has(id));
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
    // Fängt Antippen von ❗ überall ab, bevor Karte umdreht oder Eintrag aufklappt.
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-formel]');
      if (!b || document.body.classList.contains('kp-picking')) return;
      e.preventDefault(); e.stopPropagation();
      oeffne(b.dataset.formel, $panel.contains(b));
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
    const gruppen = REIHE.map(art => {
      const ids = [...f._links].filter(([, a]) => a === art).map(([x]) => x);
      return ids.length ? `<div class="fx-link"><div class="label">${ARTEN[art].text}</div>${ids.map(chip).join('')}</div>` : '';
    }).join('');
    $panel.innerHTML = `<div class="fx-head">
        ${verlauf.length > 1 ? '<button type="button" class="fx-back" aria-label="Zurück">‹</button>' : ''}
        <div class="fx-titel"><div class="fx-formel mono">${esc(f.formel)}</div><div class="muted small">${esc(f.name || '')}</div></div>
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
        ${abschnitt('Zusammenhänge', gruppen)}
        ${f._quelle || f.quelle ? `<p class="muted small">Quelle: ${esc([f._quelle, f.quelle].filter(Boolean).join(', '))}</p>` : ''}
      </div>`;
    $panel.querySelector('.fx-x').onclick = schliesse;
    const back = $panel.querySelector('.fx-back');
    if (back) back.onclick = () => { verlauf.pop(); const prev = verlauf.pop(); oeffne(prev, true); };
    const fig = $panel.querySelector('#fx-fig');
    if (fig) Anschauung.mount(fig, f.figur);
    $bg.hidden = false; $panel.hidden = false;
    $panel.scrollTop = 0;
    document.body.classList.add('fx-open');
  }
  function schliesse() {
    if (!$panel) return;
    $panel.hidden = true; $bg.hidden = true; verlauf = [];
    document.body.classList.remove('fx-open');
  }
  baue();
  return { laden, setze, get, liste, chip, ersetze, zeile, oeffne, schliesse };
})();
