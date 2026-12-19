/* RoboLernen – Mein Lexikon: Begriffe sammeln, die ich neu gefunden habe oder näher erklärt haben will.
 * Daraus werden nach und nach Glossar-Kärtchen (content/begriffe.json oder Feld begriffe im Modulpaket).
 * Sammeln: fette Begriffe ohne Glossar-Eintrag antippen (graue Punktlinie), Text markieren und „📖 Ins Lexikon“ tippen,
 * oder im Lexikon selbst eintippen. Speicher: localStorage, Export als Markdown wie bei den Kommentaren.
 * Status: neu → exportiert (nach dem Export) → ausgearbeitet (sobald es einen Glossar-Eintrag mit dem Wort gibt).
 */
'use strict';
const Lexikon = (() => {
  const KEY = 'robolernen.lexikon.v1';
  const WUNSCH = { sammeln: '📖 Gesammelt', erklaeren: '💡 Näher erklären' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const unesc = s => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const pad = x => String(x).padStart(2, '0');
  const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const kurz = (s, n = 160) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  // „2026-12-19 09:48“ → „19. Dezember, 09:48“ (anderes Jahr steht dabei)
  const lesbar = st => { const m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}:\d{2}))?/.exec(st || ''); if (!m) return st || '';
    const jahr = +m[1] !== new Date().getFullYear() ? ` ${m[1]}` : ''; return `${+m[3]}. ${MONATE[+m[2] - 1]}${jahr}${m[4] ? `, ${m[4]}` : ''}`; };
  const norm = s => String(s || '').replace(/\s+/g, ' ').trim().replace(/[:.,;]+$/, '').trim();

  let list = (() => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l : []; } catch { return []; } })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } };
  const finde = wort => list.find(x => norm(x.wort).toLowerCase() === norm(wort).toLowerCase());
  const glossarId = wort => (typeof Glossar !== 'undefined' ? Glossar.finde(wort) : null);
  function status(e) {
    if (glossarId(e.wort)) return 'fertig';
    return e.exportiert ? 'exportiert' : 'neu';
  }
  const STATUS = { neu: 'neu', exportiert: 'angefragt', fertig: 'ausgearbeitet' };

  function ort() {
    const parts = (location.hash || '#/').slice(2).split('/');
    const modul = parts[0] === 't' ? parts[1] || '' : '';
    return { pfad: location.hash || '#/', modul, ansicht: (document.getElementById('title') || {}).textContent || '' };
  }
  function hinzu(wort, extra = {}) {
    wort = norm(wort).slice(0, 120);
    if (!wort) return null;
    let e = finde(wort);
    if (!e) { e = Object.assign({ id: 'lx-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), wort, wunsch: 'sammeln', notiz: '', kontext: '', erstellt: stamp() }, ort()); list.unshift(e); }
    for (const [k, v] of Object.entries(extra)) if (v) e[k] = v;
    e.geaendert = stamp();
    save();
    return e;
  }
  function entferne(id) { list = list.filter(x => x.id !== id); save(); }

  /* ---------- Fette Begriffe im Text (ohne Glossar-Eintrag) ---------- */
  // Fett gedruckte Überschriften im Fließtext sind keine Begriffe.
  const KEIN_BEGRIFF = /^(merke|idee|tipp|achtung|wichtig|hinweis|beispiel|beispiele|lösung( \d+)?|vorteil|nachteil|problem|methoden|robotik-bezug|übung \d+|frage|antwort|ziel|fazit|kurz|regel|faustregel)(\b.*)?$/i;
  function strong(ganz, inner) {
    const wort = norm(unesc(inner));
    if (wort.length < 2 || wort.length > 48 || KEIN_BEGRIFF.test(wort) || /^\d/.test(wort)) return ganz;
    const dp = /:\s*$/.test(inner) ? ':' : '';
    const drin = finde(wort) ? ' drin' : '';
    return `<strong><span class="lx-wort${drin}" role="button" tabindex="0" data-lx="${esc(wort)}" title="Ins Lexikon oder näher erklären lassen">${inner.replace(/:\s*$/, '')}</span>${dp}</strong>`;
  }

  /* ---------- Kleines Fenster beim Antippen ---------- */
  let $bg, $panel, $selBtn, auswahl = null;
  function kontextVon(el) {
    const box = el && el.closest('li, p, .front, .explain, .card');
    return box ? kurz(box.textContent, 220) : '';
  }
  function zeige(wort, kontext) {
    const e = finde(wort);
    const gid = glossarId(wort);
    $panel.innerHTML = `<div class="fx-head"><div class="fx-titel"><div class="lx-titel">${esc(wort)}</div>
        <div class="muted small">${e ? `Im Lexikon seit ${esc(lesbar(e.erstellt))} · ${esc(STATUS[status(e)])}` : 'Noch nicht in deinem Lexikon'}</div></div>
        <button type="button" class="fx-x" aria-label="Schließen">✕</button></div>
      <div class="fx-body">
        ${gid ? `<p class="small">Dazu gibt es schon einen Glossar-Eintrag: ${Glossar.chip(gid)}</p>` : ''}
        ${kontext ? `<p class="muted small lx-kontext">„${esc(kontext)}“</p>` : ''}
        <textarea id="lx-notiz" placeholder="Was willst du genau wissen? (optional)">${esc(e ? e.notiz : '')}</textarea>
        <div class="row"><button type="button" class="btn" id="lx-sammeln">📖 Ins Lexikon</button><button type="button" class="btn primary" id="lx-erkl">💡 Näher erklären</button></div>
        ${e ? '<button type="button" class="btn bad" id="lx-del" style="margin-top:8px">Aus dem Lexikon entfernen</button>' : ''}
        <button type="button" class="link" data-go="#/glossar/lexikon" style="margin-top:12px">Mein Lexikon öffnen (${list.length})</button>
        <p class="small muted" id="lx-msg"></p></div>`;
    const fertig = t => { const m = $panel.querySelector('#lx-msg'); m.textContent = t; neuZeichnen(); setTimeout(() => { schliesse(); if (/^#\/glossar\/lexikon/.test(location.hash) && typeof route === 'function') route(); }, 700); };
    $panel.querySelector('.fx-x').onclick = schliesse;
    $panel.querySelector('[data-go]').addEventListener('click', schliesse);
    const notiz = () => $panel.querySelector('#lx-notiz').value.trim();
    $panel.querySelector('#lx-sammeln').onclick = () => { hinzu(wort, { kontext, notiz: notiz() }); fertig('Im Lexikon gespeichert.'); };
    $panel.querySelector('#lx-erkl').onclick = () => { hinzu(wort, { kontext, notiz: notiz(), wunsch: 'erklaeren' }); fertig('Gemerkt: kommt als Kärtchen ins Glossar.'); };
    const del = $panel.querySelector('#lx-del');
    if (del) { let armed = false; del.onclick = () => { if (!armed) { armed = true; del.textContent = 'Sicher? Noch einmal tippen'; return; } entferne(e.id); fertig('Entfernt.'); }; }
    $bg.hidden = false; $panel.hidden = false; $panel.scrollTop = 0;
    document.body.classList.add('fx-open');
  }
  function schliesse() {
    if (!$panel || $panel.hidden) return;
    $panel.hidden = true; $bg.hidden = true;
    document.body.classList.remove('fx-open');
  }
  /* Nach Änderungen: Punktlinie „drin“ an allen sichtbaren Wörtern nachziehen. */
  function neuZeichnen() { document.querySelectorAll('.lx-wort[data-lx]').forEach(el => el.classList.toggle('drin', !!finde(el.dataset.lx))); }

  function baue() {
    $bg = document.createElement('div'); $bg.id = 'lx-bg'; $bg.hidden = true;
    $panel = document.createElement('div'); $panel.id = 'lx-panel'; $panel.hidden = true;
    $panel.setAttribute('role', 'dialog'); $panel.setAttribute('aria-label', 'Mein Lexikon');
    $selBtn = document.createElement('button'); $selBtn.type = 'button'; $selBtn.id = 'lx-sel'; $selBtn.hidden = true; $selBtn.textContent = '📖 Ins Lexikon';
    document.body.append($bg, $panel, $selBtn);
    $bg.addEventListener('click', schliesse);
    document.addEventListener('click', e => {
      const w = e.target.closest('.lx-wort[data-lx]');
      if (!w || w.closest('.opt') || document.body.classList.contains('kp-picking') || document.body.classList.contains('mk-picking')) return; // Antwortknöpfe im Quiz bleiben Antworten
      e.preventDefault(); e.stopPropagation();
      zeige(w.dataset.lx, kontextVon(w));
    }, true);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !$panel.hidden) schliesse();
      const w = e.target.closest && e.target.closest('.lx-wort[data-lx]');
      if (w && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); zeige(w.dataset.lx, kontextVon(w)); }
    });
    // Markierter Text (ein bis sechs Wörter): Knopf „Ins Lexikon“ einblenden.
    document.addEventListener('selectionchange', () => {
      const sel = window.getSelection();
      const text = sel && !sel.isCollapsed ? norm(sel.toString()) : '';
      const node = text && sel.getRangeAt(0).commonAncestorContainer;
      const el = node && (node.nodeType === 1 ? node : node.parentElement);
      const ok = text.length >= 2 && text.length <= 80 && text.split(' ').length <= 6 && el && !el.closest('textarea, input, #lx-panel, #kp-panel, #mk-panel');
      auswahl = ok ? { wort: text, kontext: kontextVon(el) } : null;
      $selBtn.hidden = !ok;
    });
    $selBtn.addEventListener('pointerdown', e => e.preventDefault()); // Auswahl beim Tippen nicht verlieren
    $selBtn.addEventListener('click', () => {
      if (!auswahl) return;
      const a = auswahl; $selBtn.hidden = true;
      try { window.getSelection().removeAllRanges(); } catch { /* egal */ }
      zeige(a.wort, a.kontext);
    });
  }

  /* ---------- Reiter „Mein Lexikon“ in der Glossar-Ansicht ---------- */
  function alsMarkdown() {
    const modulName = id => { const t = typeof topicById === 'function' && topicById(id); return t ? t.title : id || 'allgemein'; };
    const zeile = e => `- [ ] **${e.wort}** (${modulName(e.modul)}, ${WUNSCH[e.wunsch] || ''}, ${lesbar(e.erstellt)})${e.notiz ? `\n  - Frage: ${e.notiz}` : ''}${e.kontext ? `\n  - Kontext: „${e.kontext}“` : ''}${e.pfad ? `\n  - Stelle: ${e.pfad}` : ''}`;
    const offen = list.filter(e => status(e) !== 'fertig'), fertig = list.filter(e => status(e) === 'fertig');
    const mk = typeof Markieren !== 'undefined' ? Markieren.liste().filter(m => m.ziele && m.ziele.glossar) : [];
    let s = `# Mein Lexikon – Export ${lesbar(stamp())}\n\nBegriffe, die ich gesammelt habe oder näher erklärt haben will. Bitte als Glossar-Kärtchen ausarbeiten.\n\n## Offen (${offen.length})\n\n${offen.map(zeile).join('\n') || '- nichts offen'}\n`;
    if (mk.length) s += `\n## Aus Markierungen „Fürs Glossar ausarbeiten“ (${mk.length})\n\n${mk.map(m => `- [ ] ${m.art === 'textstelle' ? m.text : m.titel}${m.notiz ? ` (${m.notiz})` : ''}`).join('\n')}\n`;
    if (fertig.length) s += `\n## Schon ausgearbeitet (${fertig.length})\n\n${fertig.map(e => `- [x] ${e.wort}`).join('\n')}\n`;
    return s;
  }
  function datei(name, inhalt) {
    const blob = new Blob([inhalt], { type: 'text/markdown' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function inhalt(box) {
    const offen = list.filter(e => status(e) !== 'fertig');
    const mk = typeof Markieren !== 'undefined' ? Markieren.liste().filter(m => m.ziele && m.ziele.glossar) : [];
    const karte = e => {
      const st = status(e), gid = glossarId(e.wort);
      return `<div class="card lx-karte lx-${st}"><div class="kp-meta small"><span class="badge lx-st">${esc(STATUS[st])}</span><span class="muted">${esc(WUNSCH[e.wunsch] || '')} · ${esc(lesbar(e.erstellt))}</span></div>
        <div class="lx-titel">${gid ? Glossar.chip(gid) : esc(e.wort)}</div>
        ${e.notiz ? `<div class="small">Frage: ${esc(e.notiz)}</div>` : ''}
        ${e.kontext ? `<div class="muted small lx-kontext">„${esc(kurz(e.kontext, 180))}“</div>` : ''}
        <div class="lx-links small">${e.pfad && e.pfad !== '#/glossar/lexikon' ? `<button type="button" class="link" data-go="${esc(e.pfad)}">Stelle öffnen</button>` : ''}<button type="button" class="link" data-lx-edit="${esc(e.id)}">Bearbeiten</button></div></div>`;
    };
    box.innerHTML = `<div class="card"><p class="small">Sammle hier Begriffe, die du neu gefunden hast oder näher verstehen willst. Im Text: <span class="lx-wort">fette Begriffe</span> antippen oder ein Wort lange drücken und „📖 Ins Lexikon“ wählen. Exportiere die Liste in deinen Eingang, dann werden daraus Glossar-Kärtchen.</p>
        <div class="row lx-add-row"><input id="lx-neu" class="search" placeholder="Neuer Begriff, z. B. Mutex" autocomplete="off" style="margin:0"><button type="button" class="btn primary" id="lx-add" style="width:auto">+</button></div></div>
      <div class="row"><button type="button" class="btn" id="lx-md">⬇️ Als Markdown</button><button type="button" class="btn" id="lx-share">📤 Teilen</button></div>
      <p class="small muted" id="lx-info">${list.length === 1 ? 'Ein Begriff' : `${list.length} Begriffe`}, davon ${offen.length} offen.</p>
      ${list.length ? list.map(karte).join('') : '<div class="card muted small">Noch leer.</div>'}
      ${mk.length ? `<h2>Aus Markierungen „Fürs Glossar ausarbeiten“</h2>${mk.map(m => `<div class="card small">${m.art === 'textstelle' ? `„${esc(kurz(m.text, 200))}“` : `<b>${esc(m.titel)}</b>`}${m.notiz ? `<div class="muted">${esc(m.notiz)}</div>` : ''}</div>`).join('')}` : ''}`;
    const neu = box.querySelector('#lx-neu');
    const add = () => { if (!neu.value.trim()) return; hinzu(neu.value, { pfad: '#/glossar/lexikon', modul: '' }); inhalt(box); };
    box.querySelector('#lx-add').onclick = add;
    neu.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
    const markiereExport = () => { list.forEach(e => { if (status(e) === 'neu') e.exportiert = stamp(); }); save(); };
    box.querySelector('#lx-md').onclick = () => { datei(`${stamp().slice(0, 10)}-robolernen-lexikon.md`, alsMarkdown()); markiereExport(); setTimeout(() => inhalt(box), 300); };
    box.querySelector('#lx-share').onclick = async () => {
      const text = alsMarkdown();
      try {
        const f = new File([text], `${stamp().slice(0, 10)}-robolernen-lexikon.md`, { type: 'text/markdown' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: 'Mein Lexikon' });
        else if (navigator.share) await navigator.share({ title: 'Mein Lexikon', text });
        else { await navigator.clipboard.writeText(text); box.querySelector('#lx-info').textContent = 'In die Zwischenablage kopiert.'; }
        markiereExport(); inhalt(box);
      } catch { /* abgebrochen */ }
    };
    box.querySelectorAll('[data-lx-edit]').forEach(b => b.onclick = () => { const e = list.find(x => x.id === b.dataset.lxEdit); if (e) zeige(e.wort, e.kontext); });
  }

  baue();
  return { hinzu, entferne, finde, strong, inhalt, alsMarkdown, liste: () => list, anzahl: () => list.length, offen: () => list.filter(e => status(e) !== 'fertig').length, schliesse, status };
})();
