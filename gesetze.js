/* RoboLernen – Naturgesetze verknüpfen: Elektrik, Mechanik, Drehung, Hydraulik und Wärme spielen dasselbe Stück.
 * Daten: content/gesetze.json (Gebiete, Größen, Gesetze als Zeilen mit Formel-IDs, Muster, Brücken, Eselsbrücken).
 * Formeln selbst stehen in content/formeln.json (Felder gebiet und rolle).
 * Hier: Laden, der Teil „Gleiches in anderen Gebieten“ im Formel-Fenster und der Reiter „Naturgesetze“ im Glossar
 * (#/gesetze/<teil>/<zeile>) mit Übersetzer, Mustern, Brücken und Eselsbrücken.
 * Jede Karte ist über den Bezug gesetz:<art>:<id> markierbar (☆) und bewertbar (Balken, hilfreich.js).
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

  /* ---------- Reiter „Naturgesetze“ ---------- */
  const mdx = t => (typeof md === 'function' ? md(t) : `<p>${esc(t)}</p>`);
  const chips = ids => (typeof Formeln === 'undefined' ? '' : (ids || []).filter(x => Formeln.get(x)).map(x => Formeln.chip(x)).join(''));
  const TEILE = [['uebersetzer', 'Übersetzer'], ['muster', 'Muster'], ['bruecken', 'Brücken'], ['eselsbruecken', 'Eselsbrücken']];
  let modus = 'groessen';                       // Übersetzer: Größen oder Gesetze
  let spalten = null;                           // sichtbare Gebiete im Übersetzer
  /* Stern ☆ und Balken an einer Karte (markieren.js / hilfreich.js). */
  const knoepfe = (art, id, titel, text) => (typeof Markieren !== 'undefined'
    ? Markieren.stern(`gesetz:${art}:${id}`, { art: 'gesetz', modul: '', titel, text, pfad: `#/gesetze/${art === 'zeile' || art === 'groesse' ? 'uebersetzer' : art === 'bruecke' ? 'bruecken' : art}/${id}` }) : '');
  /* Bild nur, wenn die App-Version den Bildtyp kennt. Bezug für die Bewertung: gesetz:figur:<id>. */
  const bild = (fig, id) => (fig && typeof Anschauung !== 'undefined' && Anschauung.typen.includes(fig.typ) ? `<div class="fig" data-gz-fig="${esc(JSON.stringify(fig))}" data-hf-ref="gesetz:figur:${esc(id)}"></div>` : '');
  const satz = t => (typeof Formelsatz !== 'undefined' && Formelsatz.setze(t)) || esc(t);
  const bezug = t => (t ? `<div class="bezug">${mdx(t)}</div>` : '');

  function zelleGroesse(c) {
    return c ? `<div class="gz-sym">${satz(c.sym)}</div><div class="gz-name">${esc(c.name)}</div>${c.einheit ? `<div class="gz-einheit">${esc(c.einheit)}</div>` : ''}${c.hinweis ? `<div class="gz-hinweis">${esc(c.hinweis)}</div>` : ''}` : '';
  }
  function zelleGesetz(c) {
    if (c === undefined) return '';
    const ids = zellIds(c);
    return ids.length ? chips(ids) : `<div class="gz-hinweis">${esc(c.text || '')}</div>`;
  }
  function uebersetzer(box, auswahl) {
    const gebiete = daten.gebiete;
    if (!spalten) spalten = new Set(gebiete.map(g => g.id));
    const zeilen = modus === 'groessen' ? daten.groessen : daten.gesetze;
    const sicht = gebiete.filter(g => spalten.has(g.id));
    const zeile = zeilen.find(z => z.id === auswahl);
    box.innerHTML = `<p class="small muted">Jedes Gebiet spielt dasselbe Stück. Tippe auf eine Rolle links, dann leuchtet die ganze Zeile: Das ist überall dasselbe.</p>
      <div class="gz-modus" role="group" aria-label="Ansicht">${[['groessen', 'Größen'], ['gesetze', 'Gesetze']].map(([k, l]) => `<button type="button" class="gx-hk ${k === modus ? 'on' : ''}" data-gz-modus="${k}">${l}</button>`).join('')}</div>
      <div class="gx-filter gz-spalten">${gebiete.map(g => `<button type="button" class="pin ${spalten.has(g.id) ? 'on' : ''}" data-gz-spalte="${esc(g.id)}" style="--gz:${g.farbe}">${esc(g.icon)} ${esc(g.name)}</button>`).join('')}</div>
      <div class="gz-raster-wrap"><table class="gz-raster ${modus}">
        <thead><tr><th class="gz-rolle"></th>${sicht.map(g => `<th style="--gz:${g.farbe}"><span>${esc(g.icon)}</span>${esc(g.name)}</th>`).join('')}</tr></thead>
        <tbody>${zeilen.map(z => `<tr class="${zeile && zeile.id === z.id ? 'on' : ''}" data-gz-zeile="${esc(z.id)}"><th class="gz-rolle"><b>${esc(z.name)}</b>${z.frage ? `<span>${esc(z.frage)}</span>` : ''}</th>
          ${sicht.map(g => `<td style="--gz:${g.farbe}">${modus === 'groessen' ? zelleGroesse(z.zellen[g.id]) : zelleGesetz(z.zellen[g.id])}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>
      <div id="gz-zeile-info"></div>
      <h2>Brücken zwischen den Gebieten</h2>
      <div class="gz-bruecken-leiste">${daten.bruecken.map(b => { const v = gebiet(b.von), n = gebiet(b.nach); return `<button type="button" class="gz-bruecke-chip" data-go="#/gesetze/bruecken/${esc(b.id)}">${v ? esc(v.icon) : ''}<span>→</span>${n ? esc(n.icon) : ''} ${esc(b.name)}</button>`; }).join('')}</div>`;
    const info = box.querySelector('#gz-zeile-info');
    const zeigeZeile = id => {
      const z = zeilen.find(x => x.id === id);
      box.querySelectorAll('tr[data-gz-zeile]').forEach(tr => tr.classList.toggle('on', tr.dataset.gzZeile === id));
      if (!z) { info.innerHTML = ''; return; }
      const art = modus === 'groessen' ? 'groesse' : 'zeile';
      const text = modus === 'groessen'
        ? `${z.kurz} ${daten.gebiete.map(g => z.zellen[g.id] && z.zellen[g.id].sym !== '–' ? `${g.name}: ${z.zellen[g.id].name} (${z.zellen[g.id].sym})` : '').filter(Boolean).join(', ')}.`
        : z.kurz;
      info.innerHTML = `<div class="card gz-karte" data-mk-ref="gesetz:${art}:${esc(z.id)}">${knoepfe(art, z.id, `${modus === 'groessen' ? 'Rolle' : 'Gesetz'}: ${z.name}`, text)}
        <h3>${esc(z.name)}</h3>${z.frage ? `<p class="gz-frage">${esc(z.frage)}</p>` : ''}<p>${esc(z.kurz || '')}</p>
        ${modus === 'groessen' ? `<div class="gz-kette">${daten.gebiete.map(g => z.zellen[g.id] && z.zellen[g.id].sym !== '–' ? `<span style="--gz:${g.farbe}"><b>${satz(z.zellen[g.id].sym)}</b> ${esc(z.zellen[g.id].name)}</span>` : '').filter(Boolean).join('<i>=</i>')}</div>`
          : `<div class="gz-gesetz-chips">${daten.gebiete.map(g => z.zellen[g.id] !== undefined ? `<div class="gz-gleich"><span class="gz-gl-gebiet" style="--gz:${g.farbe}">${esc(g.icon)} ${esc(g.name)}</span><span>${zelleGesetz(z.zellen[g.id])}</span></div>` : '').join('')}</div>`}</div>`;
    };
    box.querySelectorAll('[data-gz-modus]').forEach(b => b.onclick = () => { modus = b.dataset.gzModus; uebersetzer(box); });
    box.querySelectorAll('[data-gz-spalte]').forEach(b => b.onclick = () => {
      const id = b.dataset.gzSpalte;
      if (spalten.has(id)) { if (spalten.size > 2) spalten.delete(id); } else spalten.add(id);
      uebersetzer(box, (box.querySelector('tr.on') || {}).dataset ? box.querySelector('tr.on').dataset.gzZeile : '');
    });
    box.querySelectorAll('tr[data-gz-zeile] > th').forEach(th => th.onclick = () => zeigeZeile(th.parentElement.dataset.gzZeile));
    if (zeile) { zeigeZeile(zeile.id); }
    else if (auswahl && modus === 'groessen' && daten.gesetze.some(z => z.id === auswahl)) { modus = 'gesetze'; uebersetzer(box, auswahl); }
  }
  function karte(art, e, titel, inhalt) {
    return `<div class="card gz-karte" id="gz-${esc(e.id)}" data-mk-ref="gesetz:${art}:${esc(e.id)}">${knoepfe(art, e.id, titel, e.kurz || e.text || '')}${inhalt}</div>`;
  }
  function liste(box, teil, auswahl) {
    let html = '';
    if (teil === 'muster') {
      html = `<p class="small muted">Muster, die in jedem Gebiet gleich aussehen. Wer eines verstanden hat, erkennt es überall wieder.</p>` +
        daten.muster.map(m => karte('muster', m, m.name, `<h3><span class="gz-ic">${esc(m.icon || '')}</span> ${esc(m.name)}</h3><p class="gz-kurz">${esc(m.kurz || '')}</p>${mdx(m.text || '')}
          ${bild(m.figur, m.id)}<div class="gz-chips">${chips(m.formeln)}</div>${bezug(m.robotik)}`)).join('');
    } else if (teil === 'bruecken') {
      html = `<p class="small muted">Brücken wandeln von einem Gebiet ins andere. Die Leistung bleibt gleich, nur das Verhältnis von Antrieb zu Fluss ändert sich. Was fehlt, wurde Wärme.</p>` +
        daten.bruecken.map(b => {
          const v = gebiet(b.von), n = gebiet(b.nach);
          const pfeil = `<div class="gz-pfeil"><span style="--gz:${v ? v.farbe : '#64748b'}">${v ? `${esc(v.icon)} ${esc(v.name)}` : ''}</span><b>→ ${esc(b.name)} →</b><span style="--gz:${n ? n.farbe : '#64748b'}">${n ? `${esc(n.icon)} ${esc(n.name)}` : ''}</span></div>`;
          return karte('bruecke', b, b.name, `<h3>${esc(b.name)}</h3>${pfeil}<p class="gz-kurz">${esc(b.kurz || '')}</p><div class="gz-chips">${chips(b.formeln)}</div>
            ${b.merke ? `<div class="memo">${esc(b.merke)}</div>` : ''}${bild(b.figur, b.id)}${bezug(b.robotik)}`);
        }).join('');
    } else {
      html = `<p class="small muted">Eselsbrücken und Denkwerkzeuge, die in allen Gebieten helfen.</p>` +
        daten.eselsbruecken.map(e => karte('eselsbruecken', e, e.titel, `<h3>${esc(e.titel)}</h3>${mdx(e.text || '')}${e.beispiel ? `<p class="small"><b>Beispiel:</b> ${esc(e.beispiel)}</p>` : ''}
          ${bild(e.figur, e.id)}<div class="gz-chips">${chips(e.formeln)}</div>${bezug(e.robotik)}`)).join('');
    }
    box.innerHTML = html;
    box.querySelectorAll('[data-gz-fig]').forEach(el => { try { Anschauung.mount(el, JSON.parse(el.dataset.gzFig)); } catch (err) { console.warn(err); } });
    const ziel = auswahl && box.querySelector(`#gz-${CSS.escape(auswahl)}`);
    if (ziel) { ziel.classList.add('gz-ziel'); setTimeout(() => ziel.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50); }
  }
  /* Inhalt des Reiters. teil: uebersetzer | muster | bruecken | eselsbruecken, auswahl: Zeile oder Eintrag. */
  function ansicht(box, teil, auswahl) {
    if (!daten.gebiete.length) { box.innerHTML = '<div class="card muted small">Die Naturgesetze konnten nicht geladen werden. Einmal online öffnen, dann sind sie auch offline da.</div>'; return; }
    teil = TEILE.some(([k]) => k === teil) ? teil : 'uebersetzer';
    box.innerHTML = `<div class="gx-filter gz-teile">${TEILE.map(([k, l]) => `<button type="button" class="pin ${k === teil ? 'on' : ''}" data-go="#/gesetze/${k}">${l}</button>`).join('')}</div><div id="gz-inhalt"></div>`;
    const inhalt = box.querySelector('#gz-inhalt');
    if (teil === 'uebersetzer') uebersetzer(inhalt, auswahl); else liste(inhalt, teil, auswahl);
  }

  return { laden, daten: () => daten, gebiet, etikett, gleiches, zeileVon, ansicht };
})();
