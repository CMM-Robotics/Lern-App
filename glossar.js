/* RoboLernen – Glossar: Funktionen, Klassen, Adressen, Protokolle, Befehle und Fachbegriffe sind im Text farbig und antippbar.
 * Antippen öffnet ein Fenster mit Kurzinfo, Aufruf (Signatur, Parameter, Rückgabe), Warum, Vorstellen, Beispiel mit Ausgabe,
 * Fallstricken, Robotik-Bezug und verwandten Einträgen.
 * Daten: content/begriffe.json (eingebaut, optional) und das Feld begriffe in importierten Modulpaketen.
 * Erkannt wird Code in `Backticks` und **fetter** Text, wenn er zu wort oder alias eines Eintrags passt. Ausdrücklich: {g:<id>}.
 * An Karten, Quizfragen und Spicklisten-Einträgen: Feld begriff (eine id oder eine Liste), sonst Suche im Befehl.
 */
'use strict';
const Glossar = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const mdx = s => (typeof md === 'function' ? md(s) : `<p>${esc(s)}</p>`);

  /* Arten: Name und Farbe. Die Farbe steht als CSS-Variable am Chip. */
  const ARTEN = {
    funktion: { name: 'Funktion', farbe: '#22d3ee' },
    klasse: { name: 'Klasse / Objekt', farbe: '#4ade80' },
    modul: { name: 'Modul / Bibliothek', farbe: '#a3e635' },
    syntax: { name: 'Schlüsselwort', farbe: '#c084fc' },
    adresse: { name: 'Adresse / Pfad', farbe: '#fb923c' },
    protokoll: { name: 'Protokoll / Header', farbe: '#60a5fa' },
    befehl: { name: 'Befehl', farbe: '#94a3b8' },
    datei: { name: 'Datei', farbe: '#f472b6' },
    begriff: { name: 'Fachbegriff', farbe: '#fbbf24' },
  };
  const VERWANDT = {
    'geschwister': { text: 'Ähnlich, aber anders', gegen: 'geschwister' },
    'fuehrt-zu': { text: 'Baut darauf auf', gegen: 'braucht' },
    'braucht': { text: 'Braucht', gegen: 'fuehrt-zu' },
    'gegenteil': { text: 'Gegenstück', gegen: 'gegenteil' },
    'teil-von': { text: 'Gehört zu', gegen: 'enthaelt' },
    'enthaelt': { text: 'Enthält', gegen: 'teil-von' },
  };
  const REIHE = ['teil-von', 'braucht', 'geschwister', 'gegenteil', 'enthaelt', 'fuehrt-zu'];

  let alle = new Map();      // id → Eintrag
  let schluessel = new Map(); // normalisierter Text → id

  /* Text vergleichbar machen: Leerraum vereinheitlichen, Doppelpunkt am Ende und „await “ am Anfang weg. */
  function keys(text) {
    let t = String(text).replace(/\s+/g, ' ').trim().replace(/:$/, '').trim();
    const out = new Set([t, t.toLowerCase()]);
    const ohneAwait = t.replace(/^await\s+/, '');
    out.add(ohneAwait);
    // Aufruf mit Argumenten: asyncio.run(coro) → asyncio.run() und asyncio.run
    const m = ohneAwait.match(/^([A-Za-z_][\w.]*)\(.*\)$/);
    if (m) { out.add(m[1] + '()'); out.add(m[1]); }
    // Begriff mit Klammerzusatz: RPC (Remote Procedure Call) → RPC
    const k = t.match(/^(.+?)\s*\([^()]*\)$/);
    if (k && !/\($/.test(k[1])) { out.add(k[1]); out.add(k[1].toLowerCase()); }
    return [...out].filter(Boolean);
  }

  function setze(listen) {
    alle = new Map(); schluessel = new Map();
    for (const { begriffe, quelle } of listen) for (const b of begriffe || []) {
      if (!b || !/^[a-z0-9-]{1,60}$/.test(b.id || '') || !b.wort) continue;
      alle.set(b.id, Object.assign({}, b, { art: ARTEN[b.art] ? b.art : 'begriff', _quelle: quelle || '', _links: new Map() }));
    }
    // Erst die genauen Wörter, dann Aliasse, damit ein Alias kein Hauptwort überschreibt.
    for (const pass of [0, 1]) for (const b of alle.values()) {
      const woerter = pass === 0 ? [b.wort] : (b.alias || []);
      for (const w of woerter) for (const key of keys(w)) if (!schluessel.has(key)) schluessel.set(key, b.id);
    }
    const link = (a, z, art) => { const ba = alle.get(a); if (ba && alle.has(z) && a !== z && !ba._links.has(z)) ba._links.set(z, art); };
    for (const b of alle.values()) for (const v of b.verwandt || []) {
      const art = VERWANDT[v.art] ? v.art : 'geschwister';
      link(b.id, v.id, art); link(v.id, b.id, VERWANDT[art].gegen);
    }
  }
  async function laden(packs) {
    let eingebaut = [];
    try { const r = await fetch('content/begriffe.json'); if (r.ok) eingebaut = (await r.json()).begriffe || []; } catch { /* keine eingebauten Begriffe */ }
    const ausPaketen = Object.values(packs || {}).filter(p => Array.isArray(p.begriffe)).map(p => ({ begriffe: p.begriffe, quelle: p.topic && p.topic.title }));
    setze([{ begriffe: eingebaut, quelle: '' }].concat(ausPaketen));
  }

  const get = id => alle.get(id);
  const liste = () => [...alle.values()];
  const arten = () => ARTEN;
  function finde(text) {
    for (const key of keys(text)) if (schluessel.has(key)) return schluessel.get(key);
    return null;
  }
  /* Alle Einträge, deren Wort in einem längeren Text (z. B. Spicklisten-Befehl) vorkommt. */
  function findeIn(text) {
    const t = ' ' + String(text) + ' ';
    const out = [];
    for (const b of alle.values()) {
      if (b.art === 'begriff') continue;
      const ws = [b.wort].concat(b.alias || []).map(w => String(w).replace(/\(\)$/, '')).filter(w => w.length >= 3);
      if (ws.some(w => t.includes(w))) out.push(b.id);
    }
    return out;
  }

  const stil = b => `--gc:${ARTEN[b.art].farbe}`;
  /* Chip mit eigenem sichtbaren Text (z. B. dem Original aus dem Leitfaden). */
  function chipHTML(id, innerHTML, fett) {
    const b = alle.get(id);
    return `<button type="button" class="gchip${fett ? ' fett' : ''} art-${b.art}" style="${stil(b)}" data-begriff="${esc(id)}" title="${esc(ARTEN[b.art].name)}: Infos öffnen">${innerHTML}</button>`;
  }
  function chip(id) {
    const b = alle.get(id);
    if (!b) return `<code>${esc(id)}</code>`;
    return chipHTML(id, b.art === 'begriff' ? esc(b.wort) : `<code>${esc(b.wort)}</code>`, b.art === 'begriff');
  }
  /* Im bereits escapten HTML: {g:id}, <code>…</code> und <strong>…</strong> ersetzen. Formel-Chips sind dann schon Buttons. */
  function ersetze(html) {
    const lx = (ganz, inner) => (typeof Lexikon !== 'undefined' ? Lexikon.strong(ganz, inner) : ganz);
    return String(html)
      .replace(/\{g:([a-z0-9-]{1,60})\}/g, (_, id) => (alle.has(id) ? chip(id) : `<code>${esc(id)}</code>`))
      .replace(/<code>([^<]{1,200})<\/code>/g, (ganz, inner) => { const id = finde(unesc(inner)); return id ? chipHTML(id, ganz) : ganz; })
      .replace(/<strong>([^<]{1,80})<\/strong>/g, (ganz, inner) => {
        const id = finde(unesc(inner));
        if (!id) return lx(ganz, inner); // kein Glossar-Eintrag: als Begriff fürs Lexikon antippbar
        // Doppelpunkt bleibt außerhalb des Chips, damit „GET:“ wie vorher liest.
        const dp = /:\s*$/.test(inner) ? ':' : '';
        return `<strong>${chipHTML(id, inner.replace(/:\s*$/, ''), true)}${dp}</strong>`;
      });
  }
  /* Zeile mit Chips unter Karten, Quiz-Erklärungen und Spicklisten-Einträgen. */
  function zeile(feld, text) {
    const ids = (Array.isArray(feld) ? feld : feld ? [feld] : text ? findeIn(text) : []).filter(id => alle.has(id));
    return ids.length ? `<div class="frow"><span class="label">Nachschlagen</span>${ids.map(chip).join('')}</div>` : '';
  }

  /* ---------- Fenster ---------- */
  let $bg, $panel, verlauf = [];
  function baue() {
    $bg = document.createElement('div'); $bg.id = 'gx-bg'; $bg.className = 'sheet-bg'; $bg.hidden = true;
    $panel = document.createElement('div'); $panel.id = 'gx-panel'; $panel.className = 'sheet'; $panel.hidden = true;
    $panel.setAttribute('role', 'dialog'); $panel.setAttribute('aria-label', 'Glossar');
    document.body.append($bg, $panel);
    $bg.addEventListener('click', schliesse);
    // Fängt Antippen überall ab, bevor Karte umdreht oder Eintrag aufklappt.
    document.addEventListener('click', e => {
      if (e.target.closest('[data-formel], [data-formel-neu]')) { schliesse(); return; } // Formel-Fenster übernimmt
      const b = e.target.closest('[data-begriff]');
      if (!b || document.body.classList.contains('kp-picking')) return;
      e.preventDefault(); e.stopPropagation();
      oeffne(b.dataset.begriff, $panel.contains(b));
    }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$panel.hidden) schliesse(); });
  }
  const abschnitt = (titel, inhalt) => inhalt ? `<section class="fx-sec"><h4>${titel}</h4>${inhalt}</section>` : '';
  const pre = (code, cls) => `<pre class="${cls || ''}"><code>${esc(code)}</code></pre>`;
  function oeffne(id, weiter) {
    const b = alle.get(id);
    if (!b) return;
    if (typeof Formeln !== 'undefined' && Formeln.schliesse) Formeln.schliesse();
    if (!weiter) verlauf = [];
    if (verlauf[verlauf.length - 1] !== id) verlauf.push(id);
    const art = ARTEN[b.art];
    const params = (b.parameter || []).length ? `<table class="fx-gr gx-par">${b.parameter.map(p => `<tr><td class="mono">${esc(p.name)}</td><td>${esc(p.text)}</td></tr>`).join('')}</table>` : '';
    const aufruf = (b.signatur ? pre(b.signatur, 'gx-sig') : '') + params + (b.rueckgabe ? `<p><b>Liefert:</b> ${esc(b.rueckgabe)}</p>` : '');
    const bsp = b.beispiel || {};
    const beispiel = (typeof bsp === 'string' ? mdx(bsp) : '') + (bsp.text ? mdx(bsp.text) : '') + (bsp.code ? pre(bsp.code) : '') +
      (bsp.ausgabe ? `<div class="label">Ausgabe</div>${pre(bsp.ausgabe, 'gx-out')}` : '');
    const fallen = (b.fallstricke || []).length ? `<ul class="gx-fallen">${b.fallstricke.map(f => `<li>${inline(f)}</li>`).join('')}</ul>` : '';
    const gruppen = REIHE.map(a => {
      const ids = [...b._links].filter(([, x]) => x === a).map(([x]) => x);
      return ids.length ? `<div class="fx-link"><div class="label">${VERWANDT[a].text}</div>${ids.map(chip).join('')}</div>` : '';
    }).join('');
    $panel.style.setProperty('--gc', art.farbe);
    $panel.innerHTML = `<div class="fx-head">
        ${verlauf.length > 1 ? '<button type="button" class="fx-back" aria-label="Zurück">‹</button>' : ''}
        <div class="fx-titel"><div class="gx-wort ${b.art === 'begriff' ? '' : 'mono'}">${esc(b.wort)}</div>
          <div class="small"><span class="gx-art">${esc(art.name)}</span> <span class="muted">${esc(b.name || '')}</span></div></div>
        ${typeof Markieren !== 'undefined' ? Markieren.stern(`begriff:${id}`, { art: 'begriff', modul: b._modul || b.modul || '', titel: b.wort, text: b.kurz || '', pfad: location.hash || '#/' }) : ''}
        <button type="button" class="fx-x" aria-label="Schließen">✕</button></div>
      <div class="fx-body">
        ${b.kurz ? `<p class="fx-kurz">${inline(b.kurz)}</p>` : ''}
        ${abschnitt('So rufst du es auf', aufruf)}
        ${abschnitt('Wozu gibt es das?', b.warum ? mdx(b.warum) : '')}
        ${abschnitt('Stell es dir so vor', b.vorstellen ? mdx(b.vorstellen) : '')}
        ${abschnitt('Beispiel', beispiel)}
        ${abschnitt('Aufpassen', fallen)}
        ${b.robotik ? `<div class="bezug">${mdx(b.robotik)}</div>` : ''}
        ${b.merke ? `<div class="memo">${esc(b.merke)}</div>` : ''}
        ${abschnitt('Zusammenhänge', gruppen)}
        ${b._quelle || b.quelle ? `<p class="muted small">Quelle: ${esc([b._quelle, b.quelle].filter(Boolean).join(', '))}</p>` : ''}
        <button type="button" class="link" data-go="#/glossar">Alle Einträge im Glossar</button>
      </div>`;
    $panel.querySelector('.fx-x').onclick = schliesse;
    const back = $panel.querySelector('.fx-back');
    if (back) back.onclick = () => { verlauf.pop(); const prev = verlauf.pop(); oeffne(prev, true); };
    $bg.hidden = false; $panel.hidden = false; $panel.scrollTop = 0;
    document.body.classList.add('fx-open');
  }
  const inline = s => (typeof window.inline === 'function' ? window.inline(s) : esc(s));
  function schliesse() {
    if (!$panel || $panel.hidden) return;
    $panel.hidden = true; $bg.hidden = true; verlauf = [];
    document.body.classList.remove('fx-open');
  }

  /* ---------- Ansicht #/glossar: Liste, Baum, Formeln, Mein Lexikon ---------- */
  let suche = '', artFilter = '';
  const quelleVon = b => b._quelle || 'Allgemein';
  function treffer(b, q) {
    if (!q) return true;
    return [b.wort, b.name, b.kurz, ...(b.alias || [])].join(' ').toLowerCase().includes(q);
  }
  function zeileHTML(b) {
    return `<div class="card gx-zeile" data-begriff="${esc(b.id)}" style="${stil(b)}"><div class="gx-z-kopf">${b.art === 'begriff' ? `<b class="gx-z-wort">${esc(b.wort)}</b>` : `<code class="gx-z-code">${esc(b.wort)}</code>`}<span class="gx-art small">${esc(ARTEN[b.art].name)}</span></div>
      ${b.kurz ? `<div class="small muted">${esc(b.kurz.replace(/`/g, ''))}</div>` : ''}</div>`;
  }
  /* Baum wie beim Befehlsbaum: Quelle → Art → Einträge; Einträge mit „Enthält“ zeigen ihre Teile darunter. */
  function baumHTML(eintraege) {
    const quellen = new Map();
    for (const b of eintraege) { const q = quelleVon(b); if (!quellen.has(q)) quellen.set(q, new Map()); const m = quellen.get(q); if (!m.has(b.art)) m.set(b.art, []); m.get(b.art).push(b); }
    const blatt = (b, tiefe) => {
      const kinder = tiefe < 2 ? [...b._links].filter(([id, a]) => a === 'enthaelt' && alle.get(id) && eintraege.includes(alle.get(id))).map(([id]) => alle.get(id)) : [];
      const kopf = `<button type="button" class="gx-blatt" data-begriff="${esc(b.id)}" style="${stil(b)}">${b.art === 'begriff' ? esc(b.wort) : `<code>${esc(b.wort)}</code>`}</button> <span class="muted small">${esc(b.name || '')}</span>`;
      return `<li style="--c:${ARTEN[b.art].farbe}">${kinder.length ? `<details><summary>${kopf}</summary><ul class="tree">${kinder.map(k => blatt(k, tiefe + 1)).join('')}</ul></details>` : kopf}</li>`;
    };
    return [...quellen].map(([q, arten]) => `<details class="kat gx-baum" open><summary class="kat-head"><b>${esc(q)}</b><span class="muted small">${[...arten.values()].reduce((n, l) => n + l.length, 0)} Einträge</span></summary>
      <ul class="tree root">${Object.keys(ARTEN).filter(a => arten.has(a)).map(a => `<li style="--c:${ARTEN[a].farbe}"><details${eintraege.length < 40 || suche ? ' open' : ''}><summary><span class="gx-ast" style="--gc:${ARTEN[a].farbe}">${esc(ARTEN[a].name)}</span> <span class="muted small">${arten.get(a).length}</span></summary>
        <ul class="tree">${arten.get(a).sort((x, y) => x.wort.localeCompare(y.wort, 'de')).map(b => blatt(b, 0)).join('')}</ul></details></li>`).join('')}</ul></details>`).join('');
  }
  function ansicht($view, setHeader, tab = 'liste') {
    setHeader('Glossar', '#/');
    const tabs = [['liste', 'Liste'], ['baum', 'Baum'], ['formeln', 'Formeln'], ['lexikon', `Mein Lexikon${typeof Lexikon !== 'undefined' && Lexikon.offen() ? ` (${Lexikon.offen()})` : ''}`]];
    const nav = `<div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" data-go="#/glossar/${k}">${esc(l)}</button>`).join('')}</div>`;
    if (tab === 'lexikon') {
      $view.innerHTML = nav + '<div id="gx-lex"></div>';
      if (typeof Lexikon !== 'undefined') Lexikon.inhalt($view.querySelector('#gx-lex'));
      return;
    }
    if (tab === 'formeln') {
      const fs = typeof Formeln !== 'undefined' ? Formeln.liste() : [];
      $view.innerHTML = nav + `<input class="search" id="gx-q" placeholder="Formel oder Name suchen" value="${esc(suche)}" autocomplete="off"><div id="gx-list"></div>`;
      const zeichne = () => {
        const q = suche.toLowerCase();
        const rows = fs.filter(f => !q || [f.formel, f.name, f.kurz, ...(f.alias || [])].join(' ').toLowerCase().includes(q));
        $view.querySelector('#gx-list').innerHTML = rows.length ? rows.map(f => `<div class="card gx-zeile">${Formeln.chip(f.id)}<div class="small"><b>${esc(f.name || '')}</b></div>${f.kurz ? `<div class="small muted">${esc(f.kurz)}</div>` : ''}</div>`).join('') : '<div class="card muted small">Keine Formel gefunden.</div>';
      };
      $view.querySelector('#gx-q').addEventListener('input', e => { suche = e.target.value; zeichne(); });
      zeichne();
      return;
    }
    const vorhandeneArten = Object.keys(ARTEN).filter(a => [...alle.values()].some(b => b.art === a));
    $view.innerHTML = nav + `<input class="search" id="gx-q" placeholder="Suchen, z. B. gather oder Deadlock" value="${esc(suche)}" autocomplete="off">
      <div class="gx-filter">${['', ...vorhandeneArten].map(a => `<button type="button" class="pin ${a === artFilter ? 'on' : ''}" data-art="${a}" ${a ? `style="--gc:${ARTEN[a].farbe}"` : ''}>${a ? esc(ARTEN[a].name) : 'Alle'}</button>`).join('')}</div>
      <div id="gx-list"></div>`;
    const zeichne = () => {
      const q = suche.trim().toLowerCase();
      const rows = [...alle.values()].filter(b => (!artFilter || b.art === artFilter) && treffer(b, q));
      const box = $view.querySelector('#gx-list');
      if (!alle.size) { box.innerHTML = '<div class="card muted small">Noch keine Glossar-Einträge. Sie kommen mit den Modulpaketen, z. B. Verteilte Software.</div>'; return; }
      if (!rows.length) { box.innerHTML = `<div class="card muted small">Nichts gefunden.${q && typeof Lexikon !== 'undefined' ? ` <button type="button" class="link" id="gx-lx">„${esc(suche.trim())}“ ins Lexikon aufnehmen</button>` : ''}</div>`;
        const b = box.querySelector('#gx-lx'); if (b) b.onclick = () => { Lexikon.hinzu(suche.trim(), { pfad: '#/glossar/lexikon', modul: '', wunsch: 'erklaeren' }); location.hash = '#/glossar/lexikon'; };
        return; }
      box.innerHTML = tab === 'baum' ? baumHTML(rows) : rows.sort((x, y) => x.wort.localeCompare(y.wort, 'de')).map(zeileHTML).join('');
    };
    $view.querySelector('#gx-q').addEventListener('input', e => { suche = e.target.value; zeichne(); });
    $view.querySelectorAll('[data-art]').forEach(b => b.onclick = () => { artFilter = b.dataset.art; $view.querySelectorAll('[data-art]').forEach(x => x.classList.toggle('on', x === b)); zeichne(); });
    zeichne();
  }

  baue();
  return { ansicht, laden, setze, get, liste, arten, finde, findeIn, chip, ersetze, zeile, oeffne, schliesse };
})();
