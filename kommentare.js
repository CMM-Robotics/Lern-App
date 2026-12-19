/* RoboLernen – Kommentar-Palette: an jeder Stelle der App eine Notiz hinterlassen (Anregung, gefällt, gefällt nicht, Fehler).
 * Kommentare bleiben lokal (localStorage) und lassen sich als Markdown- oder JSON-Datei exportieren oder teilen,
 * damit sie später als Grundlage für Verbesserungen der App dienen.
 */
'use strict';
const Kommentare = (() => {
  const KEY = 'robolernen.kommentare.v1';
  const ARTEN = { idee: '💡 Anregung', gut: '👍 Gefällt mir', schlecht: '👎 Gefällt mir nicht', fehler: '🐞 Fehler' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const save = list => localStorage.setItem(KEY, JSON.stringify(list));
  const pad = x => String(x).padStart(2, '0');
  const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const kurz = (s, n = 140) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  /* Was ist an einer Stelle zu sehen? Element → kurze Beschreibung. */
  function beschreibe(el) {
    if (!el) return '';
    const box = el.closest('.fchip, .fx-sec, #fx-panel, .fig, .guide-sec, .card, .tile, .katcard, .kat, .hero, .opt, .tab, .btn, .cheat, .term-wrap') || el;
    if (box.classList.contains('fchip')) return `Formel ${kurz(box.textContent)}`;
    if (box.closest('#fx-panel')) { const f = document.querySelector('#fx-panel .fx-formel'); const h4 = box.querySelector && box.querySelector('h4'); return `Formel-Erklärung ${f ? f.textContent : ''}${h4 ? ` (${h4.textContent})` : ''}`; }
    const head = box.querySelector && box.querySelector('h3, .name, .fig-title, .front, .cmd, b');
    let art = box.classList.contains('fig') ? 'Bild' : box.classList.contains('guide-sec') ? 'Leitfaden-Abschnitt'
      : box.classList.contains('flash') ? 'Lernkarte' : box.classList.contains('tile') || box.classList.contains('katcard') ? 'Kachel'
      : box.classList.contains('cheat') ? 'Spicklisten-Eintrag' : box.classList.contains('opt') ? 'Antwort' : 'Element';
    if (box.classList.contains('fig')) { const sec = box.closest('.guide-sec'); const h = sec && sec.querySelector('h3'); return h ? `${art} in „${kurz(h.textContent, 80)}“` : art; }
    return `${art}: ${kurz(head ? head.textContent : box.textContent)}`;
  }
  /* Ohne gewählte Stelle: was gerade in der Mitte des Bildschirms ist. */
  function stelleMitte() {
    const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight * 0.45);
    return el && !el.closest('#kp-panel') ? beschreibe(el) : '';
  }
  function ort() {
    return { ansicht: (document.getElementById('title') || {}).textContent || '', pfad: location.hash || '#/' };
  }

  /* ---------- Palette ---------- */
  let $fab, $panel, gewaehlt = null, art = 'idee';
  function baue() {
    $fab = document.createElement('button');
    $fab.id = 'kp-fab'; $fab.type = 'button'; $fab.title = 'Kommentar hinterlassen'; $fab.textContent = '💬';
    $panel = document.createElement('div');
    $panel.id = 'kp-panel'; $panel.hidden = true;
    document.body.append($fab, $panel);
    $fab.addEventListener('click', () => ($panel.hidden ? oeffne() : schliesse()));
  }
  function oeffne(stelle) {
    if (stelle === undefined) { gewaehlt = null; stelle = stelleMitte(); }
    const o = ort();
    $panel.innerHTML = `<div class="kp-head"><b>Kommentar</b><span class="muted small">${esc(o.ansicht)}</span><button type="button" class="kp-x" aria-label="Schließen">✕</button></div>
      <div class="kp-arten">${Object.entries(ARTEN).map(([k, l]) => `<button type="button" data-art="${k}" class="${k === art ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="kp-stelle small"><span class="muted">Stelle:</span> <span id="kp-st">${esc(stelle || 'ganze Ansicht')}</span></div>
      <button type="button" class="kp-pick">📍 Andere Stelle antippen</button>
      <textarea id="kp-text" placeholder="Was fällt dir auf? Was fehlt, was nervt, was ist gut?"></textarea>
      <div class="row"><button type="button" class="btn" data-go="#/kommentare">Alle (${load().length})</button><button type="button" class="btn primary" id="kp-save">Speichern</button></div>
      <p class="small muted" id="kp-msg"></p>`;
    $panel.dataset.stelle = stelle || '';
    $panel.hidden = false; $fab.classList.add('on');
    $panel.querySelector('.kp-x').onclick = schliesse;
    $panel.querySelectorAll('[data-art]').forEach(b => b.onclick = () => { art = b.dataset.art; $panel.querySelectorAll('[data-art]').forEach(x => x.classList.toggle('on', x === b)); });
    $panel.querySelector('.kp-pick').onclick = waehleStelle;
    $panel.querySelector('[data-go]').addEventListener('click', schliesse);
    $panel.querySelector('#kp-save').onclick = speichere;
    setTimeout(() => $panel.querySelector('#kp-text').focus(), 50);
  }
  function schliesse() { $panel.hidden = true; $fab.classList.remove('on'); document.body.classList.remove('kp-picking'); }
  /* Nächster Tipp irgendwo in der App wählt die Stelle, ohne dort etwas auszulösen. */
  function waehleStelle() {
    const text = $panel.querySelector('#kp-text').value;
    $panel.hidden = true; document.body.classList.add('kp-picking');
    const hint = document.createElement('div'); hint.id = 'kp-hint'; hint.textContent = 'Tippe auf die Stelle, um die es geht';
    document.body.append(hint);
    const fang = e => {
      if (e.target.closest('#kp-fab')) return;
      e.preventDefault(); e.stopPropagation();
      document.removeEventListener('click', fang, true); hint.remove(); document.body.classList.remove('kp-picking');
      document.querySelectorAll('.kp-mark').forEach(x => x.classList.remove('kp-mark'));
      const box = e.target.closest('.fchip, .fx-sec, #fx-panel, .fig, .guide-sec, .card, .tile, .katcard, .kat, .hero, .opt, .tab, .btn, .cheat') || e.target;
      box.classList.add('kp-mark'); setTimeout(() => box.classList.remove('kp-mark'), 2500);
      gewaehlt = beschreibe(e.target);
      oeffne(gewaehlt);
      $panel.querySelector('#kp-text').value = text;
    };
    setTimeout(() => document.addEventListener('click', fang, true), 0);
  }
  function speichere() {
    const text = $panel.querySelector('#kp-text').value.trim();
    if (!text) { $panel.querySelector('#kp-msg').textContent = 'Bitte erst etwas schreiben.'; return; }
    const list = load();
    list.push(Object.assign({ id: Date.now().toString(36), zeit: stamp(), art, text, stelle: $panel.dataset.stelle || '' }, ort(), { erledigt: false }));
    save(list);
    art = 'idee';
    $panel.querySelector('#kp-text').value = '';
    $panel.querySelector('#kp-msg').textContent = `Gespeichert (${list.length} insgesamt).`;
    $panel.querySelector('[data-go]').textContent = `Alle (${list.length})`;
    setTimeout(schliesse, 900);
  }

  /* ---------- Export ---------- */
  function alsMarkdown(list) {
    const d = stamp().slice(0, 10);
    const offen = list.filter(k => !k.erledigt);
    let s = `---\ntyp: app-rueckmeldung\nquelle: RoboLernen Kommentar-Palette\nexportiert: ${d}\nanzahl: ${list.length}\noffen: ${offen.length}\n---\n\n# Kommentare zur App RoboLernen\n\n`;
    for (const [k, l] of Object.entries(ARTEN)) {
      const teil = list.filter(x => x.art === k);
      if (!teil.length) continue;
      s += `## ${l}\n\n`;
      for (const x of teil) s += `- [${x.erledigt ? 'x' : ' '}] ${x.text.replace(/\n+/g, ' ')}\n  - Wo: ${x.ansicht || '?'} (\`${x.pfad}\`)${x.stelle ? `, ${x.stelle}` : ''}\n  - Wann: ${x.zeit}\n`;
      s += '\n';
    }
    // Bewertungen „Wie gut hilft es?“ gehören zur gleichen Arbeitsliste.
    if (typeof Hilfreich !== 'undefined' && Hilfreich.anzahl()) s += Hilfreich.alsMarkdown(true);
    return s;
  }
  function datei(name, inhalt, typ) {
    const blob = new Blob([inhalt], { type: typ });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---------- Ansicht „Kommentare“ ---------- */
  function ansicht($view, setHeader) {
    setHeader('Kommentare', '#/');
    const list = load();
    const d = stamp().slice(0, 10);
    const zeile = x => `<div class="card kp-item ${x.erledigt ? 'done-k' : ''}"><div class="kp-meta small"><span>${esc(ARTEN[x.art] || x.art)}</span><span class="muted">${esc(x.zeit)}</span></div>
      <div>${esc(x.text)}</div><div class="muted small">${esc(x.ansicht)}${x.stelle ? ' · ' + esc(x.stelle) : ''}</div>
      <div class="row" style="margin-top:8px"><button class="btn" data-hin="${esc(x.pfad)}">Hingehen</button><button class="btn" data-ok="${x.id}">${x.erledigt ? 'Wieder offen' : 'Erledigt'}</button><button class="btn bad" data-del="${x.id}">Löschen</button></div></div>`;
    $view.innerHTML = `${typeof Hilfreich !== 'undefined' ? Hilfreich.reiter('k') : ''}<div class="card"><h3>Sammeln und weitergeben</h3>
        <p class="muted small">Unten rechts ist immer 💬: Damit hältst du an jeder Stelle fest, was dir auffällt. Hier exportierst du alles als Datei, zum Beispiel nach <span class="mono">S:\\AI_Workspace\\_eingang</span>, damit wir daraus die nächsten Verbesserungen machen.</p>
        <div class="row"><button class="btn primary" id="kp-md">Als Markdown speichern</button><button class="btn" id="kp-json">Als JSON</button></div>
        ${navigator.share ? '<button class="btn" id="kp-share" style="margin-top:10px">Teilen …</button>' : ''}
        <button class="btn" id="kp-copy" style="margin-top:10px">Text kopieren</button><p class="small" id="kp-emsg"></p></div>
      <h2>${list.filter(k => !k.erledigt).length} offen · ${list.length} insgesamt</h2>
      ${list.slice().reverse().map(zeile).join('') || '<p class="muted">Noch keine Kommentare. Tippe unten rechts auf 💬.</p>'}`;
    const msg = t => { $view.querySelector('#kp-emsg').textContent = t; };
    $view.querySelector('#kp-md').onclick = () => datei(`${d}-robolernen-kommentare.md`, alsMarkdown(load()), 'text/markdown');
    $view.querySelector('#kp-json').onclick = () => datei(`${d}-robolernen-kommentare.json`, JSON.stringify(load(), null, 1), 'application/json');
    $view.querySelector('#kp-copy').onclick = async () => { try { await navigator.clipboard.writeText(alsMarkdown(load())); msg('Kopiert.'); } catch { msg('Kopieren nicht erlaubt, bitte Datei speichern.'); } };
    const sh = $view.querySelector('#kp-share');
    if (sh) sh.onclick = async () => {
      const text = alsMarkdown(load());
      try {
        const f = new File([text], `${d}-robolernen-kommentare.md`, { type: 'text/markdown' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: 'RoboLernen Kommentare' });
        else await navigator.share({ title: 'RoboLernen Kommentare', text });
      } catch (e) { if (e.name !== 'AbortError') msg('Teilen hat nicht geklappt.'); }
    };
    $view.querySelectorAll('[data-hin]').forEach(b => b.onclick = () => { location.hash = b.dataset.hin; });
    $view.querySelectorAll('[data-ok]').forEach(b => b.onclick = () => { const l = load(); const x = l.find(k => k.id === b.dataset.ok); if (x) x.erledigt = !x.erledigt; save(l); ansicht($view, setHeader); });
    $view.querySelectorAll('[data-del]').forEach(b => {
      let armed = false;
      b.onclick = () => { if (!armed) { armed = true; b.textContent = 'Sicher?'; return; } save(load().filter(k => k.id !== b.dataset.del)); ansicht($view, setHeader); };
    });
  }

  document.addEventListener('DOMContentLoaded', baue);
  if (document.readyState !== 'loading') baue();
  /* Von anderen Teilen der App: einen Kommentar direkt speichern (z. B. „Erklärung wünschen“ bei Formeln). */
  function merke(text, stelle, artK = 'idee') {
    const list = load();
    list.push(Object.assign({ id: Date.now().toString(36), zeit: stamp(), art: artK, text, stelle: stelle || '' }, ort(), { erledigt: false }));
    save(list);
    return true;
  }
  return { ansicht, merke, anzahl: () => load().length, schliesse: () => $panel && schliesse() };
})();
