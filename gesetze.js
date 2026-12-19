/* RoboLernen – Naturgesetze verknüpfen: Elektrik, Mechanik, Drehung, Hydraulik und Wärme spielen dasselbe Stück.
 * Daten: content/gesetze.json (Gebiete, Größen, Gesetze als Zeilen mit Formel-IDs, Muster, Brücken, Eselsbrücken).
 * Formeln selbst stehen in content/formeln.json (Felder gebiet und rolle).
 * Hier: Laden und der Teil „Gleiches in anderen Gebieten“ im Formel-Fenster.
 */
'use strict';
const Gesetze = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  let daten = { gebiete: [], groessen: [], gesetze: [], muster: [], bruecken: [], eselsbruecken: [] };
  const gebiet = id => daten.gebiete.find(g => g.id === id);
  const zellIds = z => (typeof z === 'string' ? [z] : Array.isArray(z) ? z : []);

  async function laden() {
    try { const r = await fetch('content/gesetze.json'); if (r.ok) daten = Object.assign(daten, await r.json()); } catch { /* offline ohne Speicher: Teil fehlt dann */ }
  }
  /* Gebiets-Etikett für eine Formel (gebiet ist ein Wort oder bei Brücken eine Liste). */
  function etikett(f) {
    const gs = [].concat(f && f.gebiet || []).map(gebiet).filter(Boolean);
    if (!gs.length) return '';
    const bruecke = f.rolle === 'bruecke';
    return `<span class="gz-etikett">${bruecke ? '<span class="gz-tag">Brücke</span>' : ''}${gs.map(g => `<span class="gz-tag" style="--gz:${g.farbe}">${esc(g.icon)} ${esc(g.name)}</span>`).join(bruecke ? '<span class="muted">↔</span>' : '')}</span>`;
  }
  /* Zeile im Übersetzer, in der die Formel steht. */
  const zeileVon = id => daten.gesetze.find(z => Object.values(z.zellen || {}).some(c => zellIds(c).includes(id)));

  /* Für das Formel-Fenster: dieselbe Zeile in den anderen Gebieten. Liefert HTML und die gezeigten IDs. */
  function gleiches(id) {
    const z = zeileVon(id);
    if (!z || typeof Formeln === 'undefined') return { html: '', ids: new Set() };
    const ids = new Set();
    const zeilen = daten.gebiete.map(g => {
      const c = z.zellen[g.id];
      if (c === undefined) return '';
      const eigene = zellIds(c);
      if (eigene.includes(id) && eigene.length === 1) return '';
      const inhalt = eigene.length
        ? eigene.filter(x => x !== id && Formeln.get(x)).map(x => { ids.add(x); return Formeln.chip(x); }).join('')
        : `<span class="small muted">${esc(c.text || '')}</span>`;
      return inhalt ? `<div class="gz-gleich"><span class="gz-gl-gebiet" style="--gz:${g.farbe}">${esc(g.icon)} ${esc(g.name)}</span><span>${inhalt}</span></div>` : '';
    }).join('');
    if (!zeilen) return { html: '', ids };
    const mehr = typeof ansicht === 'function' ? `<button type="button" class="link small" data-go="#/gesetze/uebersetzer/${esc(z.id)}">Im Übersetzer ansehen ›</button>` : '';
    return { html: `<p class="small muted">${esc(z.name)}: ${esc(z.kurz || '')}</p>${zeilen}${mehr}`, ids };
  }
  const ansicht = null;

  return { laden, daten: () => daten, gebiet, etikett, gleiches, zeileVon };
})();
