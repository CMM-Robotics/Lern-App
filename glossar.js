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
    fehler: { name: 'Fehlermeldung', farbe: '#f87171' },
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
  let felder = new Map();    // Aufgabenfelder: id → { id, name, icon, text }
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
    alle = new Map(); schluessel = new Map(); felder = new Map();
    for (const { felder: fl } of listen) for (const f of fl || []) {
      if (f && /^[a-z0-9-]{1,40}$/.test(f.id || '') && f.name && !felder.has(f.id)) felder.set(f.id, { id: f.id, name: String(f.name), icon: String(f.icon || '📁'), text: String(f.text || '') });
    }
    for (const { begriffe, quelle } of listen) for (const b of begriffe || []) {
      if (!b || !/^[a-z0-9-]{1,60}$/.test(b.id || '') || !b.wort) continue;
      alle.set(b.id, Object.assign({}, b, { art: ARTEN[b.art] ? b.art : 'begriff', feld: felder.has(b.feld) ? b.feld : 'sonstiges', _quelle: quelle || '', _links: new Map() }));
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
    let eingebaut = [], eingebautFelder = [];
    try { const r = await fetch('content/begriffe.json'); if (r.ok) { const j = await r.json(); eingebaut = j.begriffe || []; eingebautFelder = j.felder || []; } } catch { /* keine eingebauten Begriffe */ }
    const ausPaketen = Object.values(packs || {}).filter(p => Array.isArray(p.begriffe)).map(p => ({ begriffe: p.begriffe, felder: p.felder, quelle: p.topic && p.topic.title }));
    setze([{ begriffe: eingebaut, felder: eingebautFelder, quelle: '' }].concat(ausPaketen));
  }

  const get = id => alle.get(id);
  const liste = () => [...alle.values()];
  const arten = () => ARTEN;
  const SONSTIGES = { id: 'sonstiges', name: 'Sonstiges', icon: '📁', text: '' };
  const feldVon = b => felder.get(b.feld) || SONSTIGES;
  /* Von mir: ausdrücklich so im Paket (herkunft) oder als Wunsch im Lexikon (dort gespeichert, nur auf diesem Gerät). */
  function vonMirIds() {
    const ids = new Set([...alle.values()].filter(b => b.herkunft === 'caio').map(b => b.id));
    if (typeof Lexikon !== 'undefined') for (const e of Lexikon.liste()) { const id = finde(e.wort); if (id) ids.add(id); }
    return ids;
  }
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
  /* Ausgabe mit Fehlermeldung: Teile des Tracebacks einfärben (Kopf, Ort, Zeiger, Fehler), damit man sieht, wohin man schauen muss. */
  const TB = /Traceback|Error|Exception|Warning|Interrupt|command not found/;
  function ausgabeHTML(text) {
    if (!TB.test(text)) return pre(text, 'gx-out');
    const zeilen = String(text).split('\n').map(z => {
      if (/^\s*(\^C)?Traceback \(most recent call last\):/.test(z)) return `<span class="tb-kopf">${esc(z)}</span>`;
      const ort = z.match(/^(\s*File ")(.*)(", line )(\d+)(.*)$/);
      if (ort) return `<span class="tb-ort">${esc(ort[1])}<b>${esc(ort[2])}</b>${esc(ort[3])}<b>${esc(ort[4])}</b>${esc(ort[5])}</span>`;
      const kurzOrt = z.match(/^(\S+\.py):(\d+): (.*)$/);
      if (kurzOrt) return `<span class="tb-ort"><b>${esc(kurzOrt[1])}</b>:<b>${esc(kurzOrt[2])}</b>: </span><span class="tb-fehler">${esc(kurzOrt[3])}</span>`;
      if (/^\s*[~^]+[~^ ]*$/.test(z) && z.includes('^')) return `<span class="tb-zeiger">${esc(z)}</span>`;
      if (/^\s*\[Previous line repeated/.test(z) || /^\s*…$/.test(z)) return `<span class="tb-kopf">${esc(z)}</span>`;
      const f = z.match(/^([A-Za-z_][\w.]*(?:Error|Exception|Warning|Interrupt|Exit))(:.*)?$/);
      if (f) return `<span class="tb-fehler"><b>${esc(f[1])}</b>${esc(f[2] || '')}</span>`;
      if (/command not found|nicht .*erkannt|^error: /.test(z)) return `<span class="tb-fehler">${esc(z)}</span>`;
      return esc(z);
    });
    return `<pre class="gx-out gx-tb"><code>${zeilen.join('\n')}</code></pre>
      <div class="tb-legende small"><span class="tb-fehler">■ Was</span> <span class="tb-ort">■ Wo (Datei, Zeile)</span> <span class="tb-zeiger">■ Welcher Teil</span> <span class="tb-kopf">■ Weg dorthin</span></div>`;
  }
  const codeBlock = (x, titel) => {
    if (!x) return '';
    if (typeof x === 'string') return mdx(x);
    return (x.text ? mdx(x.text) : '') + (x.code ? pre(x.code) : '') + (x.ausgabe ? `<div class="label">${titel || 'Ausgabe'}</div>${ausgabeHTML(x.ausgabe)}` : '');
  };
  function oeffne(id, weiter) {
    const b = alle.get(id);
    if (!b) return;
    if (typeof Formeln !== 'undefined' && Formeln.schliesse) Formeln.schliesse();
    if (!weiter) verlauf = [];
    if (verlauf[verlauf.length - 1] !== id) verlauf.push(id);
    const art = ARTEN[b.art];
    const params = (b.parameter || []).length ? `<table class="fx-gr gx-par">${b.parameter.map(p => `<tr><td class="mono">${esc(p.name)}</td><td>${esc(p.text)}</td></tr>`).join('')}</table>` : '';
    const aufruf = (b.signatur ? pre(b.signatur, 'gx-sig') : '') + params + (b.rueckgabe ? `<p><b>Liefert:</b> ${esc(b.rueckgabe)}</p>` : '');
    const istFehler = b.art === 'fehler' || /^fehler-/.test(b.feld);
    const beispiel = codeBlock(b.beispiel, istFehler ? 'Das zeigt das Terminal' : 'Ausgabe');
    const korrektur = codeBlock(b.korrektur, 'Ausgabe danach');
    const suchen = (b.suchen || []).length ? `<ol class="gx-suchen">${b.suchen.map(f => `<li>${inline(f)}</li>`).join('')}</ol>` : '';
    const varianten = (b.varianten || []).length ? `<div class="gx-var">${b.varianten.map(v => `<div class="gx-var-z"><code class="tb-fehler">${esc(v.meldung)}</code><div class="small">${inline(v.text)}</div></div>`).join('')}</div>` : '';
    const fallen = (b.fallstricke || []).length ? `<ul class="gx-fallen">${b.fallstricke.map(f => `<li>${inline(f)}</li>`).join('')}</ul>` : '';
    const gruppen = REIHE.map(a => {
      const ids = [...b._links].filter(([, x]) => x === a).map(([x]) => x);
      return ids.length ? `<div class="fx-link"><div class="label">${VERWANDT[a].text}</div>${ids.map(chip).join('')}</div>` : '';
    }).join('');
    $panel.style.setProperty('--gc', art.farbe);
    $panel.innerHTML = `<div class="fx-head">
        ${verlauf.length > 1 ? '<button type="button" class="fx-back" aria-label="Zurück">‹</button>' : ''}
        <div class="fx-titel"><div class="gx-wort ${b.art === 'begriff' ? '' : 'mono'}">${esc(b.wort)}</div>
          <div class="small"><span class="gx-art">${esc(art.name)}</span> <span class="muted">${esc(b.name || '')}</span></div>
          <div class="small gx-etik"><span class="badge">${esc(feldVon(b).icon)} ${esc(feldVon(b).name)}</span>${vonMirIds().has(b.id) ? '<span class="badge gx-mir">von dir</span>' : ''}</div></div>
        ${typeof Markieren !== 'undefined' ? Markieren.stern(`begriff:${id}`, { art: 'begriff', modul: b._modul || b.modul || '', titel: b.wort, text: b.kurz || '', pfad: location.hash || '#/' }) : ''}
        <button type="button" class="fx-x" aria-label="Schließen">✕</button></div>
      <div class="fx-body">
        ${b.kurz ? `<p class="fx-kurz">${inline(b.kurz)}</p>` : ''}
        ${abschnitt('So rufst du es auf', aufruf)}
        ${abschnitt('Wozu gibt es das?', b.warum ? mdx(b.warum) : '')}
        ${abschnitt(b.art === 'fehler' ? 'Typische Ursachen' : 'Wozu gibt es das?', b.ursache ? mdx(b.ursache) : '')}
        ${abschnitt('Stell es dir so vor', b.vorstellen ? mdx(b.vorstellen) : '')}
        ${abschnitt(istFehler && b.korrektur ? 'So sieht es aus' : 'Beispiel', beispiel)}
        ${abschnitt('So behebst du es', korrektur)}
        ${abschnitt('🔎 So findest du die Stelle', suchen)}
        ${abschnitt('Weitere Meldungen dieser Art', varianten)}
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
  let suche = '', artFilter = '', feldFilter = '', herkunftFilter = '';
  const HERKUNFT = [['', 'Alle'], ['vorgeschlagen', 'Vorgeschlagen'], ['ich', 'Von mir']];
  const quelleVon = b => b._quelle || 'Allgemein';
  function treffer(b, q) {
    if (!q) return true;
    return [b.wort, b.name, b.kurz, ...(b.alias || [])].join(' ').toLowerCase().includes(q);
  }
  function zeileHTML(b, mir) {
    return `<div class="card gx-zeile" data-begriff="${esc(b.id)}" style="${stil(b)}"><div class="gx-z-kopf">${b.art === 'begriff' ? `<b class="gx-z-wort">${esc(b.wort)}</b>` : `<code class="gx-z-code">${esc(b.wort)}</code>`}${mir.has(b.id) ? '<span class="badge gx-mir">von dir</span>' : ''}<span class="gx-art small">${esc(ARTEN[b.art].name)}</span></div>
      ${b.kurz ? `<div class="small muted">${esc(b.kurz.replace(/`/g, ''))}</div>` : ''}</div>`;
  }
  /* Felder in der Reihenfolge des Pakets, „Sonstiges“ zuletzt; nur Felder mit Einträgen. */
  function gruppiere(eintraege) {
    const m = new Map();
    for (const b of eintraege) { const f = feldVon(b); if (!m.has(f.id)) m.set(f.id, { feld: f, liste: [] }); m.get(f.id).liste.push(b); }
    const reihe = [...felder.keys(), 'sonstiges'];
    return reihe.filter(id => m.has(id)).map(id => m.get(id));
  }
  /* Baum wie beim Befehlsbaum: Quelle → Feld → Einträge, Einträge mit „Enthält“ zeigen ihre Teile darunter. Farbe = Art. */
  function baumHTML(eintraege, mir) {
    const quellen = new Map();
    for (const b of eintraege) { const q = quelleVon(b); if (!quellen.has(q)) quellen.set(q, []); quellen.get(q).push(b); }
    const blatt = (b, tiefe) => {
      const kinder = tiefe < 2 ? [...b._links].filter(([id, a]) => a === 'enthaelt' && alle.get(id) && eintraege.includes(alle.get(id)) && feldVon(alle.get(id)).id === feldVon(b).id).map(([id]) => alle.get(id)) : [];
      const kopf = `<button type="button" class="gx-blatt" data-begriff="${esc(b.id)}" style="${stil(b)}">${b.art === 'begriff' ? esc(b.wort) : `<code>${esc(b.wort)}</code>`}</button>${mir.has(b.id) ? ' <span class="badge gx-mir">von dir</span>' : ''} <span class="muted small">${esc(b.name || '')}</span>`;
      return `<li style="--c:${ARTEN[b.art].farbe}">${kinder.length ? `<details><summary>${kopf}</summary><ul class="tree">${kinder.map(k => blatt(k, tiefe + 1)).join('')}</ul></details>` : kopf}</li>`;
    };
    return [...quellen].map(([q, liste]) => `<details class="kat gx-baum" open><summary class="kat-head"><b>${esc(q)}</b><span class="muted small">${liste.length} Einträge</span></summary>
      <ul class="tree root">${gruppiere(liste).map(({ feld, liste: l }) => `<li style="--c:#64748b"><details${eintraege.length < 40 || suche || feldFilter ? ' open' : ''}><summary><span class="gx-feld">${esc(feld.icon)} ${esc(feld.name)}</span> <span class="muted small">${l.length}</span></summary>
        <ul class="tree">${l.sort((x, y) => x.wort.localeCompare(y.wort, 'de')).filter(b => !l.some(pa => pa !== b && pa._links.get(b.id) === 'enthaelt')).map(b => blatt(b, 0)).join('')}</ul></details></li>`).join('')}</ul></details>`).join('');
  }
  function ansicht($view, setHeader, tab = 'liste', teil, auswahl) {
    setHeader('Glossar', '#/');
    const tabs = [['liste', 'Liste'], ['baum', 'Baum'], ['formeln', 'Formeln'], ...(typeof Gesetze !== 'undefined' ? [['gesetze', 'Naturgesetze']] : []), ['lexikon', `Mein Lexikon${typeof Lexikon !== 'undefined' && Lexikon.offen() ? ` (${Lexikon.offen()})` : ''}`]];
    const nav = `<div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" data-go="${k === 'gesetze' ? '#/gesetze' : `#/glossar/${k}`}">${esc(l)}</button>`).join('')}</div>`;
    if (tab === 'gesetze' && typeof Gesetze !== 'undefined') {
      $view.innerHTML = nav + '<div id="gx-gesetze"></div>';
      Gesetze.ansicht($view.querySelector('#gx-gesetze'), teil, auswahl);
      return;
    }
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
    const mir0 = vonMirIds();
    const vorhandeneArten = Object.keys(ARTEN).filter(a => [...alle.values()].some(b => b.art === a));
    const vorhandeneFelder = gruppiere([...alle.values()]).map(g => g.feld);
    const pin = (attr, wert, aktiv, text, stylePart) => `<button type="button" class="pin ${aktiv ? 'on' : ''}" data-${attr}="${esc(wert)}" ${stylePart ? `style="${stylePart}"` : ''}>${text}</button>`;
    $view.innerHTML = nav + `<input class="search" id="gx-q" placeholder="Suchen, z. B. gather oder Deadlock" value="${esc(suche)}" autocomplete="off">
      <div class="gx-herkunft" role="group" aria-label="Herkunft">${HERKUNFT.map(([k, l]) => `<button type="button" class="gx-hk ${k === herkunftFilter ? 'on' : ''}" data-hk="${k}">${esc(l)}${k === 'ich' ? ` (${mir0.size + (typeof Lexikon !== 'undefined' ? Lexikon.liste().filter(e => !finde(e.wort)).length : 0)})` : ''}</button>`).join('')}</div>
      <div class="label">Aufgabenfeld</div>
      <div class="gx-filter">${pin('feld', '', !feldFilter, 'Alle')}${vorhandeneFelder.map(f => pin('feld', f.id, feldFilter === f.id, `${esc(f.icon)} ${esc(f.name)}`)).join('')}</div>
      <details class="gx-artbox"${artFilter ? ' open' : ''}><summary class="label">Art${artFilter ? `: ${esc(ARTEN[artFilter].name)}` : ''}</summary>
      <div class="gx-filter">${pin('art', '', !artFilter, 'Alle')}${vorhandeneArten.map(a => pin('art', a, artFilter === a, esc(ARTEN[a].name), `--gc:${ARTEN[a].farbe}`)).join('')}</div></details>
      <div id="gx-list"></div>`;
    const zeichne = () => {
      const q = suche.trim().toLowerCase();
      const mir = vonMirIds();
      const rows = [...alle.values()].filter(b => (!artFilter || b.art === artFilter) && (!feldFilter || b.feld === feldFilter) && treffer(b, q)
        && (herkunftFilter === 'ich' ? mir.has(b.id) : herkunftFilter === 'vorgeschlagen' ? !mir.has(b.id) : true));
      const box = $view.querySelector('#gx-list');
      let kopf = '';
      if (herkunftFilter === 'ich' && typeof Lexikon !== 'undefined') {
        const offen = Lexikon.liste().filter(e => !finde(e.wort) && (!q || e.wort.toLowerCase().includes(q)));
        kopf = offen.length ? `<h2>Noch offen in Mein Lexikon</h2>${offen.map(e => `<div class="card gx-zeile gx-offen" data-go="#/glossar/lexikon"><div class="gx-z-kopf"><b class="gx-z-wort">${esc(e.wort)}</b><span class="badge gx-mir">von dir</span><span class="gx-art small">${esc(Lexikon.status(e) === 'exportiert' ? 'angefragt' : 'neu')}</span></div>${e.notiz ? `<div class="small muted">${esc(e.notiz)}</div>` : ''}</div>`).join('')}<h2>Ausgearbeitet</h2>` : '';
      }
      if (!alle.size) { box.innerHTML = '<div class="card muted small">Noch keine Glossar-Einträge. Sie kommen mit den Modulpaketen, z. B. Verteilte Software.</div>'; return; }
      if (!rows.length) {
        box.innerHTML = kopf + `<div class="card muted small">${herkunftFilter === 'ich' ? 'Noch nichts ausgearbeitet. Sammle Begriffe im Lexikon, dann werden daraus Kärtchen.' : 'Nichts gefunden.'}${q && herkunftFilter !== 'ich' && typeof Lexikon !== 'undefined' ? ` <button type="button" class="link" id="gx-lx">„${esc(suche.trim())}“ ins Lexikon aufnehmen</button>` : ''}</div>`;
        const b = box.querySelector('#gx-lx'); if (b) b.onclick = () => { Lexikon.hinzu(suche.trim(), { pfad: '#/glossar/lexikon', modul: '', wunsch: 'erklaeren' }); location.hash = '#/glossar/lexikon'; };
        return;
      }
      box.innerHTML = kopf + (tab === 'baum' ? baumHTML(rows, mir)
        : gruppiere(rows).map(({ feld, liste: l }) => `<h2 class="gx-h">${esc(feld.icon)} ${esc(feld.name)} <span class="muted small">${l.length}</span></h2>${feld.text ? `<p class="small muted gx-feldtext">${esc(feld.text)}</p>` : ''}${l.sort((x, y) => x.wort.localeCompare(y.wort, 'de')).map(b => zeileHTML(b, mir)).join('')}`).join(''));
    };
    $view.querySelector('#gx-q').addEventListener('input', e => { suche = e.target.value; zeichne(); });
    $view.querySelectorAll('[data-art]').forEach(b => b.onclick = () => { artFilter = b.dataset.art; $view.querySelectorAll('[data-art]').forEach(x => x.classList.toggle('on', x === b)); zeichne(); });
    $view.querySelectorAll('[data-feld]').forEach(b => b.onclick = () => { feldFilter = b.dataset.feld; $view.querySelectorAll('[data-feld]').forEach(x => x.classList.toggle('on', x === b)); zeichne(); });
    $view.querySelectorAll('[data-hk]').forEach(b => b.onclick = () => { herkunftFilter = b.dataset.hk; $view.querySelectorAll('[data-hk]').forEach(x => x.classList.toggle('on', x === b)); zeichne(); });
    zeichne();
  }

  baue();
  return { ansicht, laden, setze, get, liste, arten, finde, findeIn, chip, ersetze, zeile, oeffne, schliesse };
})();
