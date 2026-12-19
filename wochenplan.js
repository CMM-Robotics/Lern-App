/* RoboLernen – Wochenplan: der Wochenplaner von Caio als eigene Ansicht (#/woche).
 * Raster Mo bis So mit Zeitlinie, Liste je Tag, Kategorien mit Farben, Affirmation des Tages.
 * Bearbeiten: Block antippen öffnet das Fenster. Verschieben: Block lange drücken und ziehen (Raster 15 Minuten).
 * Ein Block mit mehreren Tagen wird beim Ziehen für den gezogenen Tag abgetrennt, die anderen Tage bleiben.
 * Startwert: content/wochenplan.json (Export des Wochenplaners, Format version 1). Danach gilt die Fassung auf dem Gerät
 * (localStorage robolernen.wochenplan.v1). Import und Export im selben Format wie Wochenplaner.html.
 */
'use strict';
const Wochenplan = (() => {
  const KEY = 'robolernen.wochenplan.v1';
  const START = 'content/wochenplan.json';
  const TAGE = [['Mo', 'Montag'], ['Di', 'Dienstag'], ['Mi', 'Mittwoch'], ['Do', 'Donnerstag'], ['Fr', 'Freitag'], ['Sa', 'Samstag'], ['So', 'Sonntag']];
  const ALLE = TAGE.map(([k]) => k);
  const BASIS = { uni: 'Uni', hiwi: 'Hiwi', proj: 'Eigene Projekte', lern: 'Lernen', sport: 'Sport & Natur', rout: 'Routine' };
  const BASIS_FARBE = { uni: '#8fb1da', hiwi: '#e2b45e', proj: '#82cc9d', lern: '#b9a3e6', sport: '#ec9885', rout: '#a7aca4' };
  const HEX = /^#[0-9a-f]{6}$/i;
  const ZEIT = /^([01]\d|2[0-3]):[0-5]\d$/;
  const HPX = 44; // Pixel je Stunde im Raster
  const SNAP = 15;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const min = t => { if (!ZEIT.test(t || '')) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const dauer = m => { const h = Math.floor(m / 60), r = m % 60; return h ? `${h} h${r ? ` ${r} min` : ''}` : `${r} min`; };
  const uid = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const taeglich = b => ALLE.every(d => b.days.includes(d));
  const heuteKey = () => ALLE[(new Date().getDay() + 6) % 7];
  const nachZeit = (a, b) => min(a.from) - min(b.from);

  /* ---------- Daten ---------- */
  let plan = null; // { header, blocks, cats: {k: {name, color}}, affirmations, affData, opts }
  const leer = () => ({ header: { title: 'Wochenplan', sub: '' }, blocks: [], cats: Object.fromEntries(Object.entries(BASIS).map(([k, n]) => [k, { name: n, color: BASIS_FARBE[k] }])),
    affirmations: [], affData: [], opts: { line: true, glow: true, time: false, info: false } });

  function blockNorm(b) {
    const days = Array.isArray(b.days) ? b.days.filter(d => ALLE.includes(d)) : b.day === 'Täglich' ? ALLE.slice() : ALLE.includes(b.day) ? [b.day] : [];
    const out = { id: uid(), days: ALLE.filter(d => days.includes(d)), from: String(b.from || ''), to: String(b.to || ''), label: String(b.label || '').trim() || 'Ohne Titel', cat: String(b.cat || 'rout') };
    if (b.room) out.room = String(b.room);
    if (b.note) out.note = String(b.note);
    return out;
  }
  /* Export des Wochenplaners (version 1) → interner Plan. */
  function ausExport(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.blocks)) throw new Error('Keine Blöcke gefunden');
    const p = leer();
    const weg = new Set(Array.isArray(d.removedBaseCategories) ? d.removedBaseCategories : []);
    const namen = d.categoryNames && typeof d.categoryNames === 'object' ? d.categoryNames : {};
    p.cats = {};
    for (const [k, n] of Object.entries(BASIS)) if (!weg.has(k)) p.cats[k] = { name: String(namen[k] || n), color: BASIS_FARBE[k] };
    for (const [k, n] of Object.entries(d.categories || {})) p.cats[k] = { name: String(namen[k] || n), color: '#94a3b8' };
    for (const [k, c] of Object.entries(d.colors || {})) if (p.cats[k] && HEX.test(c)) p.cats[k].color = c;
    p.blocks = d.blocks.map(blockNorm).filter(b => b.days.length && min(b.from) != null && min(b.to) != null);
    p.blocks.forEach(b => { if (!p.cats[b.cat]) p.cats[b.cat] = { name: b.cat, color: '#94a3b8' }; });
    if (d.header && typeof d.header === 'object') p.header = { title: String(d.header.title || 'Wochenplan'), sub: String(d.header.sub || '') };
    if (Array.isArray(d.affirmations)) p.affirmations = d.affirmations.filter(t => typeof t === 'string' && t.trim());
    if (Array.isArray(d.affirmationsDatensatz)) p.affData = affPruefen(d.affirmationsDatensatz);
    if (d.anzeige && typeof d.anzeige === 'object') Object.assign(p.opts, d.anzeige);
    return p;
  }
  /* Interner Plan → Export im Format des Wochenplaners (lässt sich dort wieder einfügen). */
  function zuExport(mitAllem = false) {
    const cats = {}, names = {}, colors = {};
    for (const [k, c] of Object.entries(plan.cats)) {
      if (BASIS[k]) { if (c.name !== BASIS[k]) names[k] = c.name; } else cats[k] = c.name;
      colors[k] = c.color;
    }
    const out = { version: 1, header: plan.header, blocks: plan.blocks.map(({ id, ...r }) => r), categories: cats, categoryNames: names,
      removedBaseCategories: Object.keys(BASIS).filter(k => !plan.cats[k]), colors, affirmations: plan.affirmations };
    if (mitAllem) { out.affirmationsDatensatz = plan.affData; out.anzeige = plan.opts; }
    return out;
  }
  const speichern = () => { try { localStorage.setItem(KEY, JSON.stringify(plan)); } catch { /* Speicher voll oder gesperrt */ } };
  function ausSpeicher() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.blocks) && s.cats) { const p = leer(); Object.assign(p, s); p.opts = Object.assign(leer().opts, s.opts); return p; }
    } catch { /* kaputt: Startwert laden */ }
    return null;
  }
  async function startwert() {
    const res = await fetch(START, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Startwert nicht gefunden');
    return ausExport(await res.json());
  }
  async function laden() {
    if (plan) return plan;
    plan = ausSpeicher();
    if (!plan) { try { plan = await startwert(); } catch { plan = leer(); } speichern(); }
    return plan;
  }

  const farbe = k => (plan.cats[k] && plan.cats[k].color) || '#94a3b8';
  const katName = k => (plan.cats[k] && plan.cats[k].name) || k;
  const zeitOk = b => min(b.from) != null && min(b.to) != null && min(b.to) > min(b.from);

  /* Überschneidungen je Tag (tägliche Blöcke ausgenommen, wie im Wochenplaner). */
  function ueberschneidungen() {
    const ids = new Set();
    for (const d of ALLE) {
      const l = plan.blocks.filter(b => b.days.includes(d) && !taeglich(b) && zeitOk(b)).sort(nachZeit);
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && min(l[j].from) < min(l[i].to); j++) { ids.add(l[i].id); ids.add(l[j].id); }
    }
    return ids;
  }

  /* ---------- Affirmationen ---------- */
  function affPruefen(arr) {
    return (Array.isArray(arr) ? arr : []).filter(a => a && typeof a.text === 'string' && a.text.trim())
      .map(a => ({ category: String(a.category || 'Ohne Kategorie'), text: a.text.trim() }));
  }
  const affPool = () => [...plan.affData, ...plan.affirmations.map(t => ({ category: 'Eigene', text: t }))];
  let affPick = null;
  function affZiehen() {
    const l = affPool(); if (!l.length) return null;
    const cats = [...new Set(l.map(a => a.category))];
    const c = cats[Math.floor(Math.random() * cats.length)];
    const items = l.filter(a => a.category === c);
    return items[Math.floor(Math.random() * items.length)];
  }

  /* ---------- Ansicht ---------- */
  let $box = null, tab = 'woche', uhr = null, lo = 360, hi = 1380;
  const TABS = [['woche', '🗓️ Woche'], ['liste', '📋 Liste'], ['einstellungen', '⚙️ Einstellungen']];

  async function ansicht(view, setHeader, unter) {
    await laden();
    tab = TABS.some(([k]) => k === unter) ? unter : 'woche';
    setHeader(plan.header.title || 'Wochenplan', '#/');
    $box = view;
    zeichne();
  }
  function zeichne() {
    if (!$box) return;
    const nav = `<div class="tabs">${TABS.map(([k, l]) => `<button class="tab ${k === tab ? 'on' : ''}" data-go="#/woche/${k}">${l}</button>`).join('')}</div>`;
    const sub = plan.header.sub ? `<p class="muted small wp-sub">${esc(plan.header.sub)}</p>` : '';
    $box.innerHTML = nav + sub + (tab === 'liste' ? liste() : tab === 'einstellungen' ? einstellungen() : woche());
    if (tab === 'woche') woche_aktiv();
    else if (tab === 'liste') liste_aktiv();
    else einstellungen_aktiv();
  }

  /* --- Woche (Raster) --- */
  function woche() {
    const timed = plan.blocks.filter(zeitOk);
    lo = 6 * 60; hi = 22 * 60;
    timed.forEach(b => { lo = Math.min(lo, Math.floor(min(b.from) / 60) * 60); hi = Math.max(hi, Math.ceil(min(b.to) / 60) * 60); });
    const H = (hi - lo) / 60 * HPX;
    const heute = heuteKey();
    const ov = ueberschneidungen();
    const o = plan.opts;
    const blk = (b, d, l, n) => {
      const top = (min(b.from) - lo) / 60 * HPX, ht = (min(b.to) - min(b.from)) / 60 * HPX;
      const teile = [];
      if (o.time) teile.push(`${esc(b.from)}–${esc(b.to)}`);
      if (o.info) { if (b.room) teile.push(esc(b.room)); if (b.note) teile.push(esc(b.note)); }
      return `<div class="wp-b${taeglich(b) ? ' t' : ''}${ov.has(b.id) ? ' ov' : ''}" data-id="${esc(b.id)}" data-d="${d}" data-s="${min(b.from)}" data-e="${min(b.to)}"
        style="--c:${farbe(b.cat)};top:${top}px;height:${Math.max(ht - 2, 14)}px;left:calc(${l * 100 / n}% + 1px);width:calc(${100 / n}% - 2px)"
        title="${esc(b.label)} ${esc(b.from)}–${esc(b.to)}${b.room ? ' · ' + esc(b.room) : ''}"><b>${esc(b.label)}</b>${teile.length ? `<span>${teile.join(' · ')}</span>` : ''}</div>`;
    };
    let std = '';
    for (let m = lo; m < hi; m += 60) std += `<span style="top:${(m - lo) / 60 * HPX}px">${hhmm(m)}</span>`;
    const koepfe = TAGE.map(([k]) => `<div class="wp-kopf${k === heute ? ' heute' : ''}">${k}</div>`).join('');
    const spalten = TAGE.map(([k]) => {
      const l = timed.filter(b => b.days.includes(k)).sort(nachZeit);
      const out = []; let cluster = [], cEnde = -1, bahnen = [];
      const fertig = () => { const n = bahnen.length; cluster.forEach(p => out.push(Object.assign(p, { n }))); cluster = []; bahnen = []; };
      l.forEach(b => {
        if (min(b.from) >= cEnde) { fertig(); cEnde = -1; }
        let i = bahnen.findIndex(e => e <= min(b.from)); if (i < 0) { i = bahnen.length; bahnen.push(0); }
        bahnen[i] = min(b.to); cEnde = Math.max(cEnde, min(b.to)); cluster.push({ b, l: i });
      });
      fertig();
      return `<div class="wp-col${k === heute ? ' heute' : ''}" data-d="${k}" style="height:${H}px;--hpx:${HPX}px">${out.map(p => blk(p.b, k, p.l, p.n)).join('')}<div class="wp-jetzt" hidden></div></div>`;
    }).join('');
    const summe = {};
    timed.filter(b => !taeglich(b)).forEach(b => { summe[b.cat] = (summe[b.cat] || 0) + (min(b.to) - min(b.from)) * b.days.length; });
    const summen = Object.keys(plan.cats).filter(k => summe[k]).map(k => `<li style="--c:${farbe(k)}"><i></i>${esc(katName(k))} <b>${dauer(summe[k])}</b></li>`).join('');
    if (!affPick) affPick = affZiehen();
    const aff = affPick ? `<div class="card wp-aff"><div class="wp-aff-kopf"><span class="muted small">${esc(affPick.category)}</span><button type="button" class="link" id="wp-aff-neu" aria-label="Andere Affirmation ziehen">↻ andere</button></div><p>${esc(affPick.text)}</p></div>` : '';
    const pill = (k, l) => `<button type="button" class="wp-pill${o[k] ? ' on' : ''}" data-opt="${k}" aria-pressed="${!!o[k]}">${l}</button>`;
    return `${aff}${jetztKarte()}
      <div class="wp-pills">${pill('line', 'Zeitlinie')}${pill('glow', 'Jetzt leuchten')}${pill('time', 'Zeiten')}${pill('info', 'Infos')}</div>
      <div class="wp-wrap"><div class="wp-grid" style="grid-template-columns:34px ${TAGE.map(([k]) => k === heute ? 'minmax(64px, 1.7fr)' : 'minmax(40px, 1fr)').join(' ')}"><div class="wp-kopf"></div>${koepfe}<div class="wp-std" style="height:${H}px">${std}</div>${spalten}</div></div>
      <p class="muted small">Antippen: bearbeiten. Lange drücken und ziehen: verschieben (15-Minuten-Raster). Freie Stelle antippen: neuer Block.${ov.size ? ' <span class="wp-rot">Rot umrandet: überschneidet sich.</span>' : ''}</p>
      <button class="btn primary" type="button" id="wp-neu">＋ Neuer Block</button>
      ${summen ? `<h2>Stunden pro Woche</h2><ul class="wp-summen">${summen}</ul>` : ''}`;
  }
  /* Was gerade dran ist und was als Nächstes kommt (auch für die Startseite). */
  function jetztUndNaechstes() {
    if (!plan) return {};
    const d = new Date(), jetzt = d.getHours() * 60 + d.getMinutes(), k = heuteKey();
    const l = plan.blocks.filter(b => b.days.includes(k) && zeitOk(b)).sort(nachZeit);
    return { jetzt: l.filter(b => min(b.from) <= jetzt && jetzt < min(b.to)), naechstes: l.find(b => min(b.from) > jetzt) };
  }
  function jetztKarte() {
    const { jetzt = [], naechstes } = jetztUndNaechstes();
    if (!jetzt.length && !naechstes) return '';
    const z = b => `<span class="wp-dot" style="--c:${farbe(b.cat)}"></span><b>${esc(b.label)}</b> <span class="muted small">${esc(b.from)}–${esc(b.to)}${b.room ? ' · ' + esc(b.room) : ''}</span>`;
    return `<div class="card wp-jetztkarte">${jetzt.map(b => `<div class="wp-zeile" data-edit="${esc(b.id)}"><span class="badge akt">jetzt</span>${z(b)}</div>`).join('')}
      ${naechstes ? `<div class="wp-zeile" data-edit="${esc(naechstes.id)}"><span class="badge">danach</span>${z(naechstes)}</div>` : ''}</div>`;
  }
  function jetztAktualisieren() {
    if (!$box || !$box.isConnected || !$box.querySelector('.wp-grid')) { clearInterval(uhr); uhr = null; return; }
    const d = new Date(), jetzt = d.getHours() * 60 + d.getMinutes(), k = heuteKey();
    $box.querySelectorAll('.wp-col').forEach(col => {
      const heute = col.dataset.d === k, linie = col.querySelector('.wp-jetzt');
      const zeig = plan.opts.line && heute && jetzt >= lo && jetzt <= hi;
      linie.hidden = !zeig; if (zeig) linie.style.top = `${(jetzt - lo) / 60 * HPX}px`;
      col.querySelectorAll('.wp-b').forEach(b => b.classList.toggle('live', !!plan.opts.glow && heute && jetzt >= +b.dataset.s && jetzt < +b.dataset.e));
    });
  }
  function woche_aktiv() {
    jetztAktualisieren();
    clearInterval(uhr); uhr = setInterval(jetztAktualisieren, 30000);
    $box.querySelectorAll('[data-opt]').forEach(b => b.onclick = () => { plan.opts[b.dataset.opt] = !plan.opts[b.dataset.opt]; speichern(); zeichne(); });
    const neu = $box.querySelector('#wp-aff-neu'); if (neu) neu.onclick = () => { affPick = affZiehen(); zeichne(); };
    $box.querySelector('#wp-neu').onclick = () => fenster(null, { days: [heuteKey()] });
    $box.querySelectorAll('[data-edit]').forEach(z => z.onclick = () => fenster(z.dataset.edit));
    ziehenAn($box.querySelector('.wp-wrap'));
    // Heute sichtbar machen, falls das Raster breiter als der Bildschirm ist.
    const w = $box.querySelector('.wp-wrap'), h = $box.querySelector('.wp-col.heute');
    if (w && h && w.scrollWidth > w.clientWidth) w.scrollLeft = Math.max(0, h.offsetLeft - 60);
  }

  /* --- Verschieben per langem Drücken --- */
  function ziehenAn(wrap) {
    if (!wrap) return;
    let st = null, timer = null, sperreKlick = false;
    const spalteBei = (x, y) => { const el = document.elementsFromPoint(x, y).find(e => e.classList && e.classList.contains('wp-col')); return el || null; };
    const minuteBei = (col, y) => {
      const r = col.getBoundingClientRect();
      const m = lo + Math.round(((y - r.top - st.greif) / HPX * 60) / SNAP) * SNAP;
      return Math.max(lo, Math.min(hi - st.len, m));
    };
    const ende = übernehmen => {
      clearTimeout(timer); timer = null;
      if (!st) return;
      const s = st; st = null;
      document.body.classList.remove('wp-zieht');
      if (!s.aktiv) return;
      sperreKlick = true; setTimeout(() => { sperreKlick = false; }, 400);
      if (übernehmen && s.ziel && (s.ziel.d !== s.d || s.ziel.m !== min(s.b.from))) verschiebe(s.b, s.d, s.ziel.d, s.ziel.m);
      zeichne();
    };
    wrap.addEventListener('pointerdown', e => {
      const el = e.target.closest('.wp-b');
      if (!el || e.button > 0) return;
      const b = plan.blocks.find(x => x.id === el.dataset.id); if (!b) return;
      const r = el.getBoundingClientRect();
      st = { el, b, d: el.dataset.d, x: e.clientX, y: e.clientY, greif: e.clientY - r.top, len: min(b.to) - min(b.from), aktiv: false, id: e.pointerId };
      timer = setTimeout(() => {
        if (!st) return;
        st.aktiv = true; el.classList.add('zieht'); document.body.classList.add('wp-zieht');
        try { el.setPointerCapture(st.id); } catch { /* egal */ }
        if (navigator.vibrate) navigator.vibrate(15);
      }, 380);
    });
    wrap.addEventListener('pointermove', e => {
      if (!st) return;
      if (!st.aktiv) { if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) { clearTimeout(timer); st = null; } return; }
      e.preventDefault();
      const col = spalteBei(e.clientX, e.clientY); if (!col) return;
      const m = minuteBei(col, e.clientY);
      st.ziel = { d: col.dataset.d, m };
      if (st.el.parentElement !== col) col.appendChild(st.el);
      Object.assign(st.el.style, { top: `${(m - lo) / 60 * HPX}px`, left: '1px', width: 'calc(100% - 2px)' });
      st.el.dataset.zeit = `${st.ziel.d} ${hhmm(m)}–${hhmm(m + st.len)}`;
    });
    wrap.addEventListener('pointerup', () => ende(true));
    wrap.addEventListener('pointercancel', () => ende(false));
    // Während des Ziehens nicht scrollen (Chrome auf Android wartet auf diesen Listener).
    wrap.addEventListener('touchmove', e => { if (st && st.aktiv) e.preventDefault(); }, { passive: false });
    wrap.addEventListener('contextmenu', e => { if (e.target.closest('.wp-b')) e.preventDefault(); });
    wrap.addEventListener('click', e => {
      if (sperreKlick) { e.stopPropagation(); return; }
      const el = e.target.closest('.wp-b');
      if (el) { fenster(el.dataset.id); return; }
      const col = e.target.closest('.wp-col');
      if (col) {
        const r = col.getBoundingClientRect();
        const m = Math.max(lo, Math.min(hi - 60, lo + Math.floor(((e.clientY - r.top) / HPX * 60) / 30) * 30));
        fenster(null, { days: [col.dataset.d], from: hhmm(m), to: hhmm(m + 60) });
      }
    });
  }
  /* Block b von Tag von nach Tag nach / Beginn m. Mehrere Tage: nur dieser Tag wird abgetrennt. */
  function verschiebe(b, von, nach, m) {
    const len = min(b.to) - min(b.from);
    const neu = { from: hhmm(m), to: hhmm(m + len) };
    const einzeln = b.days.length === 1;
    if (einzeln) Object.assign(b, neu, { days: [nach] });
    else {
      b.days = b.days.filter(d => d !== von);
      plan.blocks.push(Object.assign({}, b, neu, { id: uid(), days: [nach] }));
    }
    speichern();
    hinweis(`${TAGE.find(([k]) => k === nach)[1]}, ${neu.from}–${neu.to}${einzeln ? '' : ' (nur dieser Tag)'}`);
  }

  /* --- Liste je Tag --- */
  function liste() {
    const ov = ueberschneidungen();
    const karte = b => `<div class="card wp-karte${ov.has(b.id) ? ' ov' : ''}" style="--c:${farbe(b.cat)}" data-edit="${esc(b.id)}">
      <div><b>${esc(b.label)}</b></div>
      <div class="muted small">${esc(b.from)}–${esc(b.to)} · ${dauer(min(b.to) - min(b.from))} · ${esc(katName(b.cat))}${b.room ? ' · ' + esc(b.room) : ''}${!taeglich(b) && b.days.length > 1 ? ' · ' + esc(b.days.join(', ')) : ''}</div>
      ${b.note ? `<div class="small">${esc(b.note)}</div>` : ''}
      ${ov.has(b.id) ? '<div class="small wp-rot">Überschneidet sich mit einem anderen Block</div>' : ''}</div>`;
    const tgl = plan.blocks.filter(b => taeglich(b) && zeitOk(b)).sort(nachZeit);
    const heute = heuteKey();
    const tage = TAGE.map(([k, n]) => {
      const l = plan.blocks.filter(b => b.days.includes(k) && !taeglich(b) && zeitOk(b)).sort(nachZeit);
      const sum = l.reduce((a, b) => a + min(b.to) - min(b.from), 0);
      return `<h2 class="wp-tag${k === heute ? ' heute' : ''}">${n}<span>${sum ? dauer(sum) : 'frei'}</span></h2>${l.map(karte).join('') || '<p class="muted small">Nichts geplant.</p>'}
        <button type="button" class="link" data-neu="${k}">＋ Block am ${n}</button>`;
    }).join('');
    return `<h2>Täglich</h2>${tgl.map(karte).join('') || '<p class="muted small">Keine täglichen Blöcke.</p>'}
      <button type="button" class="link" data-neu="alle">＋ Täglicher Block</button>${tage}`;
  }
  function liste_aktiv() {
    $box.querySelectorAll('[data-edit]').forEach(k => k.onclick = () => fenster(k.dataset.edit));
    $box.querySelectorAll('[data-neu]').forEach(k => k.onclick = () => fenster(null, { days: k.dataset.neu === 'alle' ? ALLE.slice() : [k.dataset.neu] }));
  }

  /* --- Einstellungen: Titel, Kategorien, Import/Export, Affirmationen --- */
  function einstellungen() {
    const genutzt = k => plan.blocks.filter(b => b.cat === k).length;
    const kats = Object.entries(plan.cats).map(([k, c]) => `<li><input type="color" value="${esc(c.color)}" data-farbe="${esc(k)}" aria-label="Farbe für ${esc(c.name)}">
      <input class="search" value="${esc(c.name)}" data-name="${esc(k)}" aria-label="Name der Kategorie">
      <button type="button" class="link" data-katweg="${esc(k)}">${genutzt(k) ? `${genutzt(k)} Blöcke` : 'Entfernen'}</button></li>`).join('');
    return `<div class="card"><h3>Titel</h3>
        <input class="search" id="wp-titel" value="${esc(plan.header.title)}" placeholder="Wochenplan">
        <textarea id="wp-untertitel" class="wp-text" placeholder="Untertitel (optional)">${esc(plan.header.sub)}</textarea></div>
      <div class="card"><h3>Kategorien</h3><p class="muted small">Farbe und Name ändern sich sofort. Eine Kategorie mit Blöcken lässt sich erst entfernen, wenn keine Blöcke mehr darin sind.</p>
        <ul class="wp-kats">${kats}</ul>
        <div class="row wp-katneu"><input type="color" id="wp-kfarbe" value="#38bdf8" aria-label="Farbe"><input class="search" id="wp-kname" placeholder="Neue Kategorie"><button type="button" class="btn" id="wp-kadd">＋</button></div>
        <p class="small wp-rot" id="wp-kmsg"></p></div>
      <div class="card"><h3>Exportieren</h3><p class="muted small">Im Format des Wochenplaners. Lässt sich hier oder in der alten Seite wieder einfügen.</p>
        <div class="row"><button type="button" class="btn" id="wp-kopie">📋 Kopieren</button><button type="button" class="btn" id="wp-teilen">📤 Teilen</button></div>
        <p class="small muted" id="wp-emsg"></p></div>
      <div class="card"><h3>Importieren</h3><p class="muted small">Export aus dem Wochenplaner (Datei oder Text). Ersetzt den Plan auf diesem Gerät.</p>
        <label class="btn" style="text-align:center">Datei wählen<input type="file" id="wp-datei" accept=".json,.txt,application/json,text/plain" hidden></label>
        <textarea id="wp-imp" placeholder="oder JSON hier einfügen"></textarea>
        <button type="button" class="btn" id="wp-imp-ok">Übernehmen</button><p class="small" id="wp-imsg"></p></div>
      <div class="card"><h3>Affirmationen</h3><p class="muted small">${plan.affData.length ? `${plan.affData.length} Affirmationen geladen.` : 'Noch kein Datensatz geladen.'} Format: Liste mit <span class="mono">category</span> und <span class="mono">text</span>.</p>
        <label class="btn" style="text-align:center">Datensatz wählen<input type="file" id="wp-affdatei" accept=".json,application/json" hidden></label>
        <textarea id="wp-affimp" placeholder="oder JSON hier einfügen"></textarea>
        <div class="row"><button type="button" class="btn" id="wp-aff-ok">Übernehmen</button><button type="button" class="btn bad" id="wp-aff-weg">Datensatz entfernen</button></div>
        <p class="small" id="wp-amsg"></p></div>
      <div class="card"><h3>Startwert</h3><p class="muted small">Setzt den Plan auf die Fassung aus der App zurück (Version 4). Deine Änderungen auf diesem Gerät gehen verloren.</p>
        <button type="button" class="btn bad" id="wp-reset">Auf Startwert zurücksetzen</button><p class="small" id="wp-rmsg"></p></div>`;
  }
  function einstellungen_aktiv() {
    const q = s => $box.querySelector(s);
    q('#wp-titel').onchange = e => { plan.header.title = e.target.value.trim() || 'Wochenplan'; speichern(); document.getElementById('title').textContent = plan.header.title; };
    q('#wp-untertitel').onchange = e => { plan.header.sub = e.target.value.trim(); speichern(); };
    $box.querySelectorAll('[data-farbe]').forEach(i => i.onchange = () => { plan.cats[i.dataset.farbe].color = i.value; speichern(); });
    $box.querySelectorAll('[data-name]').forEach(i => i.onchange = () => { plan.cats[i.dataset.name].name = i.value.trim() || i.dataset.name; speichern(); });
    $box.querySelectorAll('[data-katweg]').forEach(b => b.onclick = () => {
      const k = b.dataset.katweg, n = plan.blocks.filter(x => x.cat === k).length;
      if (n) { q('#wp-kmsg').textContent = `„${plan.cats[k].name}“ hat noch ${n} Blöcke.`; return; }
      if (Object.keys(plan.cats).length <= 1) { q('#wp-kmsg').textContent = 'Eine Kategorie muss bleiben.'; return; }
      delete plan.cats[k]; speichern(); zeichne();
    });
    q('#wp-kadd').onclick = () => {
      const name = q('#wp-kname').value.trim();
      if (!name) { q('#wp-kmsg').textContent = 'Bitte einen Namen eingeben.'; return; }
      if (Object.values(plan.cats).some(c => c.name === name)) { q('#wp-kmsg').textContent = 'Diese Kategorie gibt es schon.'; return; }
      plan.cats['c' + Date.now().toString(36)] = { name, color: q('#wp-kfarbe').value }; speichern(); zeichne();
    };
    const text = () => JSON.stringify(zuExport(), null, 2);
    q('#wp-kopie').onclick = async () => { try { await navigator.clipboard.writeText(text()); q('#wp-emsg').textContent = 'Kopiert.'; } catch { q('#wp-emsg').textContent = 'Kopieren ging nicht.'; } };
    q('#wp-teilen').onclick = async () => {
      const name = `${new Date().toISOString().slice(0, 10)}-wochenplan.json`;
      try {
        const f = new File([text()], name, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: 'Wochenplan' });
        else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text()], { type: 'application/json' })); a.download = name; document.body.append(a); a.click(); a.remove(); }
      } catch { /* abgebrochen */ }
    };
    const importiere = roh => {
      try { const p = ausExport(JSON.parse(roh)); p.opts = plan.opts; if (!p.affData.length) p.affData = plan.affData; plan = p; speichern(); affPick = null; hinweis(`${plan.blocks.length} Blöcke übernommen.`); tab = 'woche'; location.hash = '#/woche'; zeichne(); }
      catch (e) { q('#wp-imsg').textContent = `Nicht lesbar: ${e.message}`; q('#wp-imsg').classList.add('wp-rot'); }
    };
    q('#wp-datei').onchange = async e => { const f = e.target.files[0]; if (f) importiere(await f.text()); };
    q('#wp-imp-ok').onclick = () => importiere(q('#wp-imp').value);
    const affImport = roh => {
      try {
        const d = JSON.parse(roh); const l = affPruefen(Array.isArray(d) ? d : d && d.affirmations);
        if (!l.length) throw new Error('Keine Einträge gefunden');
        plan.affData = l; affPick = null; speichern(); zeichne();
      } catch (e) { q('#wp-amsg').textContent = `Nicht lesbar: ${e.message}`; q('#wp-amsg').classList.add('wp-rot'); }
    };
    q('#wp-affdatei').onchange = async e => { const f = e.target.files[0]; if (f) affImport(await f.text()); };
    q('#wp-aff-ok').onclick = () => affImport(q('#wp-affimp').value);
    q('#wp-aff-weg').onclick = () => { plan.affData = []; affPick = null; speichern(); zeichne(); };
    let scharf = false;
    q('#wp-reset').onclick = async () => {
      if (!scharf) { scharf = true; q('#wp-reset').textContent = 'Wirklich? Noch einmal tippen'; return; }
      try { const p = await startwert(); p.opts = plan.opts; p.affData = plan.affData; plan = p; speichern(); affPick = null; hinweis('Startwert geladen.'); zeichne(); }
      catch { q('#wp-rmsg').textContent = 'Startwert nicht erreichbar (offline?).'; }
    };
  }

  /* ---------- Bearbeiten-Fenster ---------- */
  let $bg, $panel;
  function fenster(id, vorgabe = {}) {
    const alt = id ? plan.blocks.find(b => b.id === id) : null;
    if (id && !alt) return;
    const b = alt ? Object.assign({}, alt, { days: alt.days.slice() }) : Object.assign({ label: '', from: '08:00', to: '09:00', cat: Object.keys(plan.cats)[0], days: [heuteKey()] }, vorgabe);
    const tagChips = () => TAGE.map(([k]) => `<button type="button" class="wp-chip${b.days.includes(k) ? ' on' : ''}" data-tag="${k}">${k}</button>`).join('')
      + `<button type="button" class="wp-chip${taeglich(b) ? ' on' : ''}" data-tag="alle">Täglich</button>`;
    $panel.innerHTML = `<div class="fx-head"><div class="fx-titel"><div class="lx-titel">${alt ? 'Block bearbeiten' : 'Neuer Block'}</div></div><button type="button" class="fx-x" aria-label="Schließen">✕</button></div>
      <div class="fx-body wp-form">
        <label>Bezeichnung<input class="search" id="wpf-label" value="${esc(b.label)}" placeholder="z. B. Lernen" autocomplete="off"></label>
        <div class="row"><label>Von<input class="search" type="time" step="300" id="wpf-from" value="${esc(b.from)}"></label><label>Bis<input class="search" type="time" step="300" id="wpf-to" value="${esc(b.to)}"></label></div>
        <div class="wp-chips" id="wpf-tage">${tagChips()}</div>
        <label>Kategorie<select class="search" id="wpf-cat">${Object.entries(plan.cats).map(([k, c]) => `<option value="${esc(k)}"${k === b.cat ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <div class="row"><label>Raum<input class="search" id="wpf-room" value="${esc(b.room || '')}" placeholder="optional" autocomplete="off"></label><label>Notiz<input class="search" id="wpf-note" value="${esc(b.note || '')}" placeholder="optional" autocomplete="off"></label></div>
        <p class="small wp-rot" id="wpf-msg"></p>
        <button type="button" class="btn primary" id="wpf-ok">Speichern</button>
        ${alt ? '<div class="row"><button type="button" class="btn bad" id="wpf-del">Löschen</button><button type="button" class="btn" id="wpf-dup">Duplizieren</button></div>' : ''}
      </div>`;
    const q = s => $panel.querySelector(s);
    q('.fx-x').onclick = schliesse;
    q('#wpf-tage').onclick = e => {
      const t = e.target.closest('[data-tag]'); if (!t) return;
      const k = t.dataset.tag;
      if (k === 'alle') b.days = taeglich(b) ? [] : ALLE.slice();
      else b.days = b.days.includes(k) ? b.days.filter(d => d !== k) : ALLE.filter(d => d === k || b.days.includes(d));
      q('#wpf-tage').innerHTML = tagChips();
    };
    const lesen = () => {
      const n = { label: q('#wpf-label').value.trim(), from: q('#wpf-from').value, to: q('#wpf-to').value, cat: q('#wpf-cat').value, days: b.days.slice(),
        room: q('#wpf-room').value.trim(), note: q('#wpf-note').value.trim() };
      if (!n.label) return 'Bitte eine Bezeichnung eingeben.';
      if (min(n.from) == null || min(n.to) == null || min(n.to) <= min(n.from)) return 'Das Ende muss nach dem Beginn liegen.';
      if (!n.days.length) return 'Bitte mindestens einen Tag wählen.';
      if (!n.room) delete n.room; if (!n.note) delete n.note;
      return n;
    };
    q('#wpf-ok').onclick = () => {
      const n = lesen(); if (typeof n === 'string') { q('#wpf-msg').textContent = n; return; }
      if (alt) { delete alt.room; delete alt.note; Object.assign(alt, n); } else plan.blocks.push(Object.assign({ id: uid() }, n));
      speichern(); schliesse(); zeichne();
    };
    if (alt) {
      q('#wpf-dup').onclick = () => { const n = lesen(); if (typeof n === 'string') { q('#wpf-msg').textContent = n; return; } const k = Object.assign({ id: uid() }, n); plan.blocks.push(k); speichern(); zeichne(); fenster(k.id); hinweis('Kopie angelegt, jetzt anpassen.'); };
      let scharf = false;
      q('#wpf-del').onclick = () => { if (!scharf) { scharf = true; q('#wpf-del').textContent = 'Sicher? Noch einmal tippen'; return; } plan.blocks = plan.blocks.filter(x => x.id !== alt.id); speichern(); schliesse(); zeichne(); };
    }
    $bg.hidden = false; $panel.hidden = false; $panel.scrollTop = 0;
    document.body.classList.add('fx-open');
    if (!alt) setTimeout(() => q('#wpf-label').focus(), 50);
  }
  function schliesse() {
    if (!$panel || $panel.hidden) return;
    $panel.hidden = true; $bg.hidden = true;
    document.body.classList.remove('fx-open');
  }
  let $toast, toastT;
  function hinweis(t) {
    if (!t) return;
    $toast.textContent = t; $toast.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { $toast.hidden = true; }, 2200);
  }
  function baue() {
    $bg = document.createElement('div'); $bg.id = 'wp-bg'; $bg.hidden = true;
    $panel = document.createElement('div'); $panel.id = 'wp-panel'; $panel.hidden = true;
    $panel.setAttribute('role', 'dialog'); $panel.setAttribute('aria-label', 'Block bearbeiten');
    $toast = document.createElement('div'); $toast.id = 'wp-toast'; $toast.hidden = true; $toast.setAttribute('role', 'status');
    document.body.append($bg, $panel, $toast);
    $bg.addEventListener('click', schliesse);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') schliesse(); });
  }

  /* ---------- Für Startseite und Sicherung ---------- */
  function kurzinfo() {
    const { jetzt = [], naechstes } = jetztUndNaechstes();
    if (jetzt.length) { const b = jetzt[jetzt.length - 1]; return `jetzt: ${b.label} bis ${b.to}`; }
    return naechstes ? `als Nächstes: ${naechstes.label} um ${naechstes.from}` : '';
  }
  function sicherung() { if (!plan) plan = ausSpeicher(); return plan ? zuExport(true) : null; }
  function ausSicherung(d) { const p = ausExport(d); plan = p; speichern(); affPick = null; }

  baue();
  return { ansicht, laden, schliesse, kurzinfo, sicherung, ausSicherung };
})();
