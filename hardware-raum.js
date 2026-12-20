/* RoboLernen – Hardware-Raum (Entwurf): Rechneraufbau als Schemata zum Aufklappen.
 * Daten: content/rechner.json (teile, arten, wege). Ansicht: #/hw (Start-Schema), #/hw/<teil>.
 * Ein Teil mit schema zeigt sein Innenleben als Raster aus antippbaren Bauteilen (Schicht für Schicht tiefer).
 * Ein Teil mit ansicht 'pyramide' (Speicherhierarchie) oder 'vergleich' (CPU-Varianten) hat eine eigene Darstellung.
 * Teile ohne Innenleben öffnen im Schema ihres Elternteils das Fachblatt.
 * Antippen eines Bauteils öffnet das Fachblatt (Fenster unten): Was, Warum, Wie, Kennzahlen, Fachbegriffe, Software,
 * Robotik, Zusammenhänge. Aus dem Fachblatt geht es mit „Hineingehen“ eine Schicht tiefer.
 * Wege (#/hw/weg/<id>): geordnete Kette von Teilen, z. B. vom Transistor bis zum ROS-2-Knoten.
 * Eigener Speicher: store.hw.gelesen[<teil>] = Tag, an dem das Fachblatt zuerst geöffnet wurde.
 */
'use strict';
const HwRaum = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const mdx = s => (typeof md === 'function' ? md(s) : `<p>${esc(s)}</p>`);
  const inl = s => (typeof inline === 'function' ? inline(s) : esc(s));

  /* ---------- Daten ---------- */
  let daten = { teile: [], arten: {}, wege: [] }, geladen = false;
  const teile = new Map(), eltern = new Map();
  async function laden() {
    if (geladen) return;
    const r = await fetch('content/rechner.json');
    if (!r.ok) throw new Error(`content/rechner.json: ${r.status}`);
    daten = Object.assign(daten, await r.json());
    for (const t of daten.teile) teile.set(t.id, t);
    // Eltern aus den Schemata: das erste Schema, in dem ein Teil vorkommt.
    for (const t of daten.teile) for (const k of (t.schema && t.schema.kinder) || []) if (!eltern.has(k.id)) eltern.set(k.id, t.id);
    for (const t of daten.teile) for (const id of t.stufen || t.varianten || []) if (!eltern.has(id)) eltern.set(id, t.id);
    geladen = true;
  }
  const teil = id => teile.get(id);
  const art = t => daten.arten[t && t.art] || { name: 'Teil', farbe: '#94a3b8' };
  const hatInnen = t => !!(t && (t.schema || t.ansicht));
  const kinderVon = t => (t.schema ? t.schema.kinder.map(k => k.id) : []).concat(t.stufen || [], t.varianten || []).filter(teil);
  function pfad(id) {
    const p = []; let x = id, n = 0;
    while (x && n++ < 20) { p.unshift(x); x = eltern.get(x); }
    if (p[0] !== daten.start) p.unshift(daten.start); // Querschnitte (Speicherhierarchie, Konzepte) hängen am Start
    return p;
  }

  const stand = () => {
    if (typeof store === 'undefined') return { gelesen: {} };
    store.hw = Object.assign({ gelesen: {} }, store.hw);
    return store.hw;
  };
  const gelesen = id => !!stand().gelesen[id];
  function merkeGelesen(id) {
    const S = stand();
    if (S.gelesen[id]) return;
    S.gelesen[id] = new Date().toISOString().slice(0, 10);
    if (typeof save === 'function') save();
  }
  const blaetter = () => daten.teile.filter(t => !t.ohneBlatt);
  const anzahlGelesen = () => blaetter().filter(t => gelesen(t.id)).length;

  /* ---------- Bausteine ---------- */
  const farbe = t => `--hc:${art(t).farbe}`;
  function box(t, extra = '') {
    const tief = hatInnen(t);
    return `<button type="button" class="hw-box${gelesen(t.id) ? ' hw-gelesen' : ''}" style="${farbe(t)};${extra}" data-hw="${esc(t.id)}">
      <span class="hw-box-ic">${esc(t.icon || '▫️')}</span><span class="hw-box-t">${esc(t.titel)}</span>
      ${t.unter ? `<span class="hw-box-u">${esc(t.unter)}</span>` : ''}
      ${tief ? '<span class="hw-tief" title="Hat Innenleben">⤵</span>' : ''}${gelesen(t.id) ? '<span class="hw-ok">✓</span>' : ''}</button>`;
  }
  const chip = id => { const t = teil(id); return t ? `<button type="button" class="hw-chip" style="${farbe(t)}" data-hw="${esc(id)}">${esc(t.icon || '')} ${esc(t.titel)}</button>` : ''; };
  function brotkrumen(id) {
    return `<nav class="hw-pfad small">${pfad(id).map((x, i, a) => i === a.length - 1
      ? `<b>${esc(teil(x).titel)}</b>` : `<a href="#/hw/${esc(x)}">${esc(teil(x).titel)}</a> ›`).join(' ')}</nav>`;
  }
  function legende(ids) {
    const arten = [...new Set(ids.map(id => teil(id) && teil(id).art).filter(Boolean))];
    return `<div class="hw-legende small">${arten.map(a => `<span style="--hc:${(daten.arten[a] || {}).farbe}"><i></i>${esc((daten.arten[a] || {}).name || a)}</span>`).join('')}</div>`;
  }

  /* ---------- Ansichten ---------- */
  async function ansicht($view, setHeader, a, b) {
    baue();
    await laden();
    if (a === 'weg') return wegAnsicht($view, setHeader, b);
    const id = a && teil(a) ? a : daten.start;
    const t = teil(id);
    if (!hatInnen(t) && id !== daten.start) { // Bauteil ohne Innenleben: im Schema des Elternteils (oder am Start) zeigen und Blatt öffnen
      await ansicht($view, setHeader, eltern.get(id) || daten.start);
      oeffne(id);
      return;
    }
    const zurueck = eltern.has(id) ? `#/hw/${eltern.get(id)}` : '#/';
    setHeader(id === daten.start ? 'Hardware-Raum' : t.titel, zurueck);
    const kopf = `<div class="card hw-kopf" style="${farbe(t)}">${id !== daten.start ? brotkrumen(id) : ''}
      <div class="hw-kopfzeile"><span class="hw-kopf-ic">${esc(t.icon || '')}</span><div><b>${esc(t.titel)}</b>${id === daten.start && daten.entwurf ? ' <span class="q-entwurf">Entwurf</span>' : ''}
      <div class="small muted">${inl(t.kurz || '')}</div></div></div>
      <button type="button" class="btn hw-blatt-btn" data-hw="${esc(id)}">📄 Fachblatt: ${esc(t.titel)}</button></div>`;
    let mitte = '';
    if (t.schema) mitte = schemaHTML(t);
    else if (t.ansicht === 'pyramide') mitte = pyramideHTML(t);
    else if (t.ansicht === 'vergleich') mitte = vergleichHTML(t);
    const start = id === daten.start ? startExtras() : '';
    const unten = `<p class="muted small hw-fort">${anzahlGelesen()} von ${blaetter().length} Fachblättern gelesen · ⤵ = lässt sich aufklappen</p>`;
    $view.innerHTML = (id === daten.start ? `<div class="hero"><div class="big">🧠 Hardware-Raum</div><p class="muted small">${inl(daten.intro || '')}</p></div>` : '')
      + kopf + mitte + start + (id !== daten.start ? weitere(id) : '') + unten;
  }

  function schemaHTML(t) {
    const s = t.schema;
    const kinder = s.kinder.filter(k => teil(k.id));
    return `${s.text ? `<p class="small muted hw-hinweis">${inl(s.text)}</p>` : ''}
      <div class="hw-rahmen" style="${farbe(t)}"><div class="hw-rahmen-t small">${esc(t.icon || '')} ${esc(s.rahmen || t.titel)}</div>
      <div class="hw-schema" style="grid-template-columns:repeat(${s.spalten || 4},1fr)">
      ${kinder.map(k => box(teil(k.id), `grid-column:${k.x} / span ${k.w || 1};grid-row:${k.y} / span ${k.h || 1}`)).join('')}
      </div></div>${legende(kinder.map(k => k.id))}`;
  }

  function pyramideHTML(t) {
    const n = t.stufen.length;
    return `${t.schema_text ? `<p class="small muted hw-hinweis">${inl(t.schema_text)}</p>` : ''}
      <div class="hw-pyr"><div class="hw-pyr-achse small"><span>▲ schneller, kleiner, teurer je Byte</span><span>▼ größer, billiger, langsamer</span></div>
      ${t.stufen.map(teil).filter(Boolean).map((s, i) => {
        const p = s.pyr || {};
        return `<button type="button" class="hw-pyr-st${gelesen(s.id) ? ' hw-gelesen' : ''}" style="${farbe(s)};width:${Math.round(42 + 58 * i / Math.max(1, n - 1))}%" data-hw="${esc(s.id)}">
          <b>${esc(s.icon || '')} ${esc(s.titel)}</b><span class="small">${esc(p.groesse || '')} · ${esc(p.zeit || '')}</span>
          ${p.gefuehl ? `<span class="small hw-pyr-g">≈ ${esc(p.gefuehl)}</span>` : ''}</button>`;
      }).join('')}</div>
      ${t.pyr_legende ? `<p class="small muted">${inl(t.pyr_legende)}</p>` : ''}`;
  }

  function vergleichHTML(t) {
    const sp = t.spalten || [];
    return `${t.schema_text ? `<p class="small muted hw-hinweis">${inl(t.schema_text)}</p>` : ''}
      ${t.achse ? `<div class="hw-achse small"><span>${esc(t.achse[0])}</span><span>${esc(t.achse[1])}</span></div>` : ''}
      <div class="hw-vgl">${t.varianten.map(teil).filter(Boolean).map(v => `<button type="button" class="hw-vgl-k${gelesen(v.id) ? ' hw-gelesen' : ''}" style="${farbe(v)}" data-hw="${esc(v.id)}">
        <div class="hw-vgl-kopf"><b>${esc(v.icon || '')} ${esc(v.titel)}</b>${gelesen(v.id) ? '<span class="hw-ok">✓</span>' : ''}</div>
        <div class="small muted">${esc(String(v.kurz || '').replace(/\*\*|`/g, ''))}</div>
        <table class="hw-vgl-t small">${sp.filter(([k]) => v.werte && v.werte[k]).map(([k, name]) => `<tr><th>${esc(name)}</th><td>${esc(v.werte[k])}</td></tr>`).join('')}</table></button>`).join('')}</div>`;
  }

  function startExtras() {
    const wege = (daten.wege || []).map(w => `<div class="katcard" data-go="#/hw/weg/${esc(w.id)}"><div class="kat-ic">${esc(w.icon)}</div><div class="kc-body"><h3>${esc(w.titel)}</h3>
      <p class="muted small">${inl(w.text || '')}</p><div class="kc-meta muted small">${w.schritte.filter(s => gelesen(s.id)).length} von ${w.schritte.length} gelesen</div></div><span class="kc-go">›</span></div>`).join('');
    const quer = (daten.quer || []).map(teil).filter(Boolean).map(t => `<div class="katcard" ${hatInnen(t) ? `data-go="#/hw/${esc(t.id)}"` : `data-hw="${esc(t.id)}"`} style="${farbe(t)}"><div class="kat-ic">${esc(t.icon)}</div><div class="kc-body"><h3>${esc(t.titel)}</h3>
      <p class="muted small">${esc(String(t.kurz || '').replace(/\*\*|`/g, ''))}</p></div><span class="kc-go">›</span></div>`).join('');
    return `<h2>Quer durch alle Schichten</h2><div class="katgrid">${quer}${wege}</div>`;
  }
  /* Unter jedem Schema: Wege, in denen das Teil vorkommt, und Querverbindungen. */
  function weitere(id) {
    const w = (daten.wege || []).filter(x => x.schritte.some(s => s.id === id));
    return w.length ? `<div class="row hw-wege">${w.map(x => `<button class="btn" data-go="#/hw/weg/${esc(x.id)}">${esc(x.icon)} ${esc(x.titel)}</button>`).join('')}</div>` : '';
  }

  let wegRichtung = 'vor';
  function wegAnsicht($view, setHeader, wid) {
    const w = (daten.wege || []).find(x => x.id === wid);
    if (!w) return ansicht($view, setHeader);
    setHeader(w.titel, '#/hw');
    const kn = w.knoepfe || ['⬆ Klein nach groß', '⬇ Groß nach klein'];
    const vor = wegRichtung === 'vor';
    const schritte = vor ? w.schritte : w.schritte.slice().reverse();
    // Der Text zwischen zwei Schritten beschreibt immer denselben Übergang, egal in welcher Richtung man liest.
    const zwischen = i => (vor ? schritte[i].weiter : schritte[i + 1].weiter);
    $view.innerHTML = `<div class="card"><div class="hw-kopfzeile"><span class="hw-kopf-ic">${esc(w.icon)}</span><div><b>${esc(w.titel)}</b><div class="small muted">${inl(w.text || '')}</div></div></div>
      <div class="row" style="margin-top:8px"><button class="btn${vor ? ' primary' : ''}" data-richtung="vor">${esc(kn[0])}</button><button class="btn${vor ? '' : ' primary'}" data-richtung="zurueck">${esc(kn[1])}</button></div></div>
      <div class="hw-weg">${schritte.map((s, i) => {
        const t = teil(s.id); if (!t) return '';
        const text = i < schritte.length - 1 ? zwischen(i) : '';
        return `${box(t)}${i < schritte.length - 1 ? `<div class="hw-pfeil small"><span>↓</span>${text ? `<span>${inl(text)}</span>` : ''}</div>` : ''}`;
      }).join('')}</div>`;
    $view.querySelectorAll('[data-richtung]').forEach(b => b.onclick = () => { wegRichtung = b.dataset.richtung; wegAnsicht($view, setHeader, wid); });
  }

  /* ---------- Bild: Zeitachse (Threads, Pipeline) ---------- */
  function zeitachse(b) {
    const W = 320, L = Math.max(60, Math.max(...b.spuren.map(s => s.name.length)) * 5.4 + 8), zeile = 26, ende = b.ende || 10, sx = (W - L - 6) / ende;
    const H = b.spuren.length * zeile + 22;
    const spuren = b.spuren.map((s, i) => {
      const y = i * zeile + 4;
      return `<text x="0" y="${y + 16}" class="hw-za-name">${esc(s.name)}</text><line x1="${L}" x2="${W - 4}" y1="${y + 11}" y2="${y + 11}" class="hw-za-linie"/>`
        + (s.bloecke || []).map(([von, bis, text, f]) => `<rect x="${L + von * sx}" y="${y}" width="${Math.max(2, (bis - von) * sx - 1)}" height="${zeile - 5}" rx="4" fill="${esc(f || '#38bdf8')}" fill-opacity=".85"/>
          <text x="${L + (von + bis) / 2 * sx}" y="${y + 15}" class="hw-za-t">${esc(text || '')}</text>`).join('');
    }).join('');
    return `<figure class="hw-bild">${b.titel ? `<figcaption class="small"><b>${esc(b.titel)}</b></figcaption>` : ''}
      <svg viewBox="0 0 ${W} ${H}" width="100%">${spuren}<text x="${W - 4}" y="${H - 4}" class="hw-za-achse">Zeit →</text></svg>
      ${b.text ? `<div class="small muted">${inl(b.text)}</div>` : ''}</figure>`;
  }
  const bild = b => (b.typ === 'zeitachse' ? zeitachse(b) : '');

  /* ---------- Fachblatt ---------- */
  let $bg, $panel, verlauf = [];
  function baue() {
    if ($panel) return;
    $bg = document.createElement('div'); $bg.className = 'sheet-bg hw-bg'; $bg.hidden = true;
    $panel = document.createElement('div'); $panel.id = 'hw-panel'; $panel.className = 'sheet'; $panel.hidden = true;
    $panel.setAttribute('role', 'dialog'); $panel.setAttribute('aria-label', 'Fachblatt');
    document.body.append($bg, $panel);
    $bg.addEventListener('click', schliesse);
    document.addEventListener('click', e => {
      if ($panel.contains(e.target) && e.target.closest('[data-begriff], [data-formel]')) { schliesse(); return; } // Glossar übernimmt
      const b = e.target.closest('[data-hw]');
      if (!b || document.body.classList.contains('kp-picking')) return;
      if (!$panel.contains(b) && !b.closest('#view')) return;
      e.preventDefault();
      oeffne(b.dataset.hw, $panel.contains(b));
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$panel.hidden) schliesse(); });
  }
  const abschnitt = (titel, inhalt) => (inhalt ? `<section class="fx-sec"><h4>${titel}</h4>${inhalt}</section>` : '');
  const BEZUG = [['teil-von', 'Gehört zu'], ['enthaelt', 'Enthält'], ['braucht', 'Baut auf'], ['fuehrt-zu', 'Darauf baut auf'], ['siehe', 'Siehe auch']];

  function oeffne(id, weiter) {
    const t = teil(id);
    if (!t) return;
    baue();
    if (typeof Glossar !== 'undefined' && Glossar.schliesse) Glossar.schliesse();
    if (!weiter) verlauf = [];
    if (verlauf[verlauf.length - 1] !== id) verlauf.push(id);
    merkeGelesen(id);
    // Zusammenhänge: aus dem Schema (Gehört zu, Enthält) und aus links (Baut auf, Darauf baut auf, Siehe auch, auch rückwärts).
    const L = t.links || {};
    const rueck = (feld) => daten.teile.filter(x => x.links && (x.links[feld] || []).includes(id)).map(x => x.id);
    const gruppen = {
      'teil-von': eltern.has(id) ? [eltern.get(id)] : [],
      'enthaelt': kinderVon(t),
      'braucht': [...new Set([...(L.braucht || []), ...rueck('fuehrt-zu')])],
      'fuehrt-zu': [...new Set([...(L['fuehrt-zu'] || []), ...rueck('braucht')])],
      'siehe': [...new Set([...(L.siehe || []), ...rueck('siehe')])],
    };
    const zus = BEZUG.map(([k, name]) => gruppen[k].filter(teil).length ? `<div class="fx-link"><div class="label">${name}</div>${gruppen[k].map(chip).join('')}</div>` : '').join('');
    const module = (t.module || []).map(m => { const tp = typeof topicById === 'function' ? topicById(m) : null; return tp ? `<button class="hw-chip hw-modul" data-go="#/t/${esc(m)}">${esc(tp.icon)} ${esc(tp.title)}</button>` : ''; }).join('');
    const kenn = (t.kennzahlen || []).length ? `<table class="fx-gr hw-kenn">${t.kennzahlen.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${inl(v)}</td></tr>`).join('')}</table>` : '';
    const begr = (t.begriffe || []).length ? `<dl class="hw-begr">${t.begriffe.map(b => `<dt><code>${esc(b.wort)}</code>${b.steht ? ` <span class="small muted">${esc(b.steht)}</span>` : ''}</dt><dd>${inl(b.text || '')}</dd>`).join('')}</dl>` : '';
    const a = art(t);
    $panel.style.setProperty('--gc', a.farbe);
    $panel.innerHTML = `<div class="fx-head">
        ${verlauf.length > 1 ? '<button type="button" class="fx-back" aria-label="Zurück">‹</button>' : ''}
        <div class="fx-titel"><div class="gx-wort">${esc(t.icon || '')} ${esc(t.titel)}</div>
          <div class="small"><span class="gx-art">${esc(a.name)}</span> <span class="muted">${esc(t.unter || '')}</span></div></div>
        ${typeof Markieren !== 'undefined' ? Markieren.stern(`hw:${id}`, { art: 'begriff', modul: 'hardware', titel: t.titel, text: String(t.kurz || ''), pfad: `#/hw/${id}` }) : ''}
        <button type="button" class="fx-x" aria-label="Schließen">✕</button></div>
      <div class="fx-body">
        ${t.kurz ? `<p class="fx-kurz">${inl(t.kurz)}</p>` : ''}
        ${hatInnen(t) ? `<button class="btn primary hw-rein" data-go="#/hw/${esc(id)}">🔍 Hineingehen: ${esc(t.titel)} von innen</button>` : ''}
        ${abschnitt('Was ist das?', t.was ? mdx(t.was) : '')}
        ${abschnitt('Warum ist es so gebaut?', t.warum ? mdx(t.warum) : '')}
        ${abschnitt('So arbeitet es', t.wie ? mdx(t.wie) : '')}
        ${(t.bilder || []).map(bild).join('')}
        ${abschnitt('Stell es dir so vor', t.vorstellen ? mdx(t.vorstellen) : '')}
        ${abschnitt('Kennzahlen', kenn)}
        ${abschnitt('Fachbegriffe und Zeichen', begr)}
        ${abschnitt('💻 Wo du es in Software triffst', t.software ? mdx(t.software) : '')}
        ${t.robotik ? `<div class="bezug">${mdx(t.robotik)}</div>` : ''}
        ${t.merke ? `<div class="memo">${esc(t.merke)}</div>` : ''}
        ${abschnitt('Zusammenhänge', zus)}
        ${abschnitt('Passende Lernmodule', module)}
      </div>`;
    $panel.querySelector('.fx-x').onclick = schliesse;
    const back = $panel.querySelector('.fx-back');
    if (back) back.onclick = e => { e.stopPropagation(); verlauf.pop(); oeffne(verlauf.pop(), true); };
    $bg.hidden = false; $panel.hidden = false; $panel.scrollTop = 0;
    document.body.classList.add('fx-open');
    // Box im Schema sofort als gelesen zeigen
    document.querySelectorAll(`#view [data-hw="${CSS.escape(id)}"]`).forEach(x => { if (!x.classList.contains('hw-blatt-btn')) x.classList.add('hw-gelesen'); });
  }
  function schliesse() {
    if (!$panel || $panel.hidden) return;
    $panel.hidden = true; $bg.hidden = true; verlauf = [];
    document.body.classList.remove('fx-open');
  }
  window.addEventListener('hashchange', schliesse);

  return { ansicht, laden, oeffne, schliesse, gelesen: () => (geladen ? anzahlGelesen() : 0) };
})();
