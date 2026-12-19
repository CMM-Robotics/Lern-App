/* RoboLernen – Markieren mit Relevanz.
 * Karten, Quizfragen, Spicklisten-Einträge, Leitfaden-Abschnitte, Textstellen, Formeln und Glossar-Begriffe
 * lassen sich mit ★ (wichtig), ★★ (sehr wichtig) oder ★★★ (Kern, prüfungsrelevant) markieren.
 * Markiertes kommt öfter in der Runde, lässt sich gesammelt ansehen, zusammenfassen, exportieren und als eigenes Deck üben.
 * Speicher: localStorage, getrennt vom Lernfortschritt. Kommt mit in die Sicherung unter „Fortschritt“.
 *
 * Bezug (ref) einer Markierung:
 *   <modul>:<stufe>:card|quiz|cheat|build:<id>   Lerneinheit (gleicher Schlüssel wie der Fortschritt)
 *   <modul>:<stufe>:guide:<abschnitt>            Leitfaden-Abschnitt (guide[].id oder aus dem Titel)
 *   formel:<id>, begriff:<id>                    Formel- oder Glossar-Fenster
 *   seite:<pfad>                                 ganze Ansicht (wenn nichts anderes passt)
 * Textstellen haben den Bezug ihres Abschnitts und dazu den markierten Text.
 */
'use strict';
const Markieren = (() => {
  const KEY = 'robolernen.markierungen.v1';
  const STUFEN = { 1: 'wichtig', 2: 'sehr wichtig', 3: 'Kern / Prüfung' };
  const STERNE = n => (n ? '★'.repeat(n) : '☆');
  const ZIELE = { deck: 'Übungsdeck', zusammenfassung: 'Zusammenfassung', runde: 'Öfter in der Runde', glossar: 'Fürs Glossar ausarbeiten' };
  const ZIELE_START = { deck: true, zusammenfassung: true, runde: true, glossar: false };
  const ARTEN = { karte: 'Lernkarte', quiz: 'Quizfrage', spick: 'Spickliste', befehl: 'Befehl', abschnitt: 'Leitfaden', textstelle: 'Textstelle',
    formel: 'Formel', begriff: 'Glossar', gesetz: 'Naturgesetze', labor: 'Labor', seite: 'Ansicht' };
  // Abstand nach richtiger Antwort wird je Stufe verkürzt.
  const FAKTOR = { 1: 0.7, 2: 0.5, 3: 0.35 };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const pad = x => String(x).padStart(2, '0');
  const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const kurz = (s, n = 140) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const neueId = () => 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

  let list = (() => { try { const l = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(l) ? l : []; } catch { return []; } })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* Speicher gesperrt */ } neuZeichnen(); };

  /* Infos zu einem Bezug, beim Zeichnen hinterlegt (Titel, Text, Modul, Pfad). */
  const infos = new Map();
  const ganzer = ref => list.find(m => m.ref === ref && m.art !== 'textstelle');
  function stufe(ref) { const m = ganzer(ref); return m ? m.stufe : 0; }
  function ziel(ref, z) { const m = ganzer(ref); return !!(m && m.ziele && m.ziele[z]); }
  function artVonRef(ref) {
    const t = String(ref).split(':');
    if (t[0] === 'formel' || t[0] === 'begriff' || t[0] === 'seite' || t[0] === 'gesetz' || t[0] === 'labor') return t[0];
    return { card: 'karte', quiz: 'quiz', cheat: 'spick', build: 'befehl', guide: 'abschnitt' }[t[2]] || 'seite';
  }
  function modulVonRef(ref) { const t = String(ref).split(':'); return ['formel', 'begriff', 'seite', 'gesetz', 'labor'].includes(t[0]) ? '' : t[0]; }

  /* Ganze Einheit markieren oder Stufe ändern (0 = entfernen). */
  function setze(ref, n, extra) {
    let m = ganzer(ref);
    if (!n) { if (m) list = list.filter(x => x !== m); save(); return null; }
    const info = infos.get(ref) || {};
    if (!m) {
      m = { id: neueId(), art: info.art || artVonRef(ref), ref, modul: info.modul || modulVonRef(ref), stufe: n, ziele: Object.assign({}, ZIELE_START),
        titel: info.titel || '', text: info.text || '', notiz: '', sammlungen: [], pfad: info.pfad || location.hash || '#/', erstellt: stamp() };
      list.push(m);
    }
    m.stufe = n; m.geaendert = stamp();
    if (info.titel && !m.titel) m.titel = info.titel;
    if (extra) Object.assign(m, extra);
    save();
    return m;
  }

  /* ---------- Stern ☆ an Karten, Abschnitten und Fenstern ---------- */
  function stern(ref, info) {
    if (info) infos.set(ref, info);
    const n = stufe(ref);
    const s = `<button type="button" class="mk-stern s${n}" data-mk="${esc(ref)}" title="Markieren (lange drücken: Notiz und Sammlung)" aria-label="Markieren, Stufe ${n}">${STERNE(n)}</button>`;
    // Daneben der Balken-Knopf „Wie gut hilft es?“ (hilfreich.js), gleicher Bezug.
    return typeof Hilfreich !== 'undefined' ? `<span class="mk-knoepfe">${Hilfreich.knopf(ref, info)}${s}</span>` : s;
  }
  let langGedrueckt = false, timer = null;
  function wireSterne() {
    document.addEventListener('pointerdown', e => {
      const b = e.target.closest('.mk-stern[data-mk]');
      if (!b) return;
      langGedrueckt = false;
      clearTimeout(timer);
      timer = setTimeout(() => { langGedrueckt = true; oeffne({ ref: b.dataset.mk }); }, 550);
    }, true);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, () => clearTimeout(timer), true));
    document.addEventListener('contextmenu', e => { if (e.target.closest('.mk-stern')) e.preventDefault(); }, true);
    // Antippen schaltet weiter: ☆ → ★ → ★★ → ★★★ → ☆. Fängt den Tipp ab, bevor die Karte umdreht oder der Eintrag aufklappt.
    document.addEventListener('click', e => {
      if (document.body.classList.contains('kp-picking') || document.body.classList.contains('mk-picking')) return;
      const b = e.target.closest('.mk-stern[data-mk]');
      if (b) {
        e.preventDefault(); e.stopPropagation();
        if (langGedrueckt) { langGedrueckt = false; return; }
        const n = (stufe(b.dataset.mk) + 1) % 4;
        setze(b.dataset.mk, n);
        b.classList.add('mk-puls'); setTimeout(() => b.classList.remove('mk-puls'), 300);
        meldung(n ? `${STERNE(n)} ${STUFEN[n]}` : 'Markierung entfernt');
        return;
      }
      const mk = e.target.closest('mark.mk-mark');
      if (mk && !e.target.closest('[data-begriff], [data-formel], [data-formel-neu]')) {
        e.preventDefault(); e.stopPropagation();
        const m = list.find(x => x.id === mk.dataset.mkId);
        if (m) oeffne({ eintrag: m });
      }
    }, true);
  }
  let $toast, toastT;
  function meldung(t) {
    if (!$toast) { $toast = document.createElement('div'); $toast.id = 'mk-toast'; document.body.append($toast); }
    $toast.textContent = t; $toast.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { $toast.hidden = true; }, 1300);
  }

  /* ---------- Sichtbar machen: Stern-Zustand, Rand nach Stufe, Textmarker ---------- */
  let beobachter, geplant = false;
  function neuZeichnen() { if (!geplant) { geplant = true; requestAnimationFrame(() => { geplant = false; anwenden(document); }); } }
  function anwenden(root) {
    if (beobachter) beobachter.disconnect();
    try {
      root.querySelectorAll('.mk-stern[data-mk]').forEach(b => {
        const n = stufe(b.dataset.mk);
        if (b.textContent !== STERNE(n)) b.textContent = STERNE(n);
        b.className = `mk-stern s${n}`;
      });
      root.querySelectorAll('[data-mk-ref]').forEach(el => {
        const n = stufe(el.dataset.mkRef);
        el.classList.remove('mk-s1', 'mk-s2', 'mk-s3');
        if (n) el.classList.add('mk-s' + n);
        textmarker(el);
      });
    } finally { beobachte(); }
  }
  function beobachte() {
    if (!beobachter) beobachter = new MutationObserver(neuZeichnen);
    beobachter.observe(document.body, { childList: true, subtree: true });
  }
  function textmarker(el) {
    const stellen = list.filter(m => m.art === 'textstelle' && m.ref === el.dataset.mkRef && m.text);
    const sig = stellen.map(m => m.id + m.stufe).join(',');
    if ((el.dataset.mkSig || '') === sig) return;
    el.querySelectorAll('mark.mk-mark').forEach(mk => { mk.replaceWith(...mk.childNodes); });
    el.normalize();
    el.dataset.mkSig = sig;
    stellen.forEach(m => markiereText(el, m));
  }
  function markiereText(el, m) {
    const nodes = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement.closest('.mk-stern, .hf-knopf, math, script, style, textarea') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    let voll = '';
    for (let n; (n = w.nextNode());) { nodes.push({ n, von: voll.length }); voll += n.nodeValue; }
    const suche = m.text.replace(/\s+/g, ' ').trim();
    // Leerraum gleich behandeln: Position im normalisierten Text auf den echten Text zurückrechnen.
    const map = []; let norm = '', vorher = false;
    for (let i = 0; i < voll.length; i++) {
      const ws = /\s/.test(voll[i]);
      if (ws && (vorher || !norm.length)) continue;
      map.push(i); norm += ws ? ' ' : voll[i]; vorher = ws;
    }
    const p = norm.indexOf(suche);
    if (p < 0) return;
    const start = map[p], ende = map[p + suche.length - 1] + 1;
    for (const { n, von } of nodes) {
      const bis = von + n.nodeValue.length;
      if (bis <= start || von >= ende) continue;
      const a = Math.max(start, von) - von, b = Math.min(ende, bis) - von;
      if (!n.nodeValue.slice(a, b).trim()) continue;
      const r = document.createRange(); r.setStart(n, a); r.setEnd(n, b);
      const mk = document.createElement('mark'); mk.className = `mk-mark s${m.stufe}`; mk.dataset.mkId = m.id;
      try { r.surroundContents(mk); } catch { /* Bereich über Elementgrenzen: dieses Stück auslassen */ }
    }
  }

  /* ---------- Ausgewählter Text: merken, solange er frisch ist ---------- */
  let letzteAuswahl = null;
  function wireAuswahl() {
    document.addEventListener('selectionchange', () => {
      const sel = window.getSelection();
      const text = sel && !sel.isCollapsed ? sel.toString().replace(/\s+/g, ' ').trim() : '';
      if (text.length < 3) return;
      const node = sel.getRangeAt(0).commonAncestorContainer;
      const elx = node.nodeType === 1 ? node : node.parentElement;
      if (!elx || elx.closest('#mk-panel, #kp-panel, #hf-panel, textarea, input')) return;
      const box = elx.closest('[data-mk-ref]');
      letzteAuswahl = { text: text.slice(0, 600), ref: box ? box.dataset.mkRef : `seite:${location.hash || '#/'}`, zeit: Date.now() };
    });
  }

  /* ---------- Palette ⭐ ---------- */
  let $fab, $panel, ziel_ = null;
  function baue() {
    if ($fab) return;
    $fab = document.createElement('button');
    $fab.id = 'mk-fab'; $fab.type = 'button'; $fab.title = 'Markieren: Stelle wichtig machen'; $fab.textContent = '⭐';
    $panel = document.createElement('div'); $panel.id = 'mk-panel'; $panel.hidden = true;
    document.body.append($fab, $panel);
    $fab.addEventListener('click', () => ($panel.hidden ? oeffne() : schliesse()));
    wireSterne(); wireAuswahl(); beobachte(); neuZeichnen();
  }
  function infoVon(ref) {
    const i = infos.get(ref);
    if (i) return i;
    const el = document.querySelector(`[data-mk-ref="${CSS.escape(ref)}"]`);
    const h = el && el.querySelector('h3, .front, .cmd, h4');
    return { titel: h ? kurz(h.textContent, 100) : ((document.getElementById('title') || {}).textContent || ''), pfad: location.hash || '#/' };
  }
  /* Was soll markiert werden? Reihenfolge: ausdrücklich → frisch ausgewählter Text → Element in der Bildschirmmitte → ganze Ansicht. */
  function bestimmeZiel(arg) {
    if (arg && arg.eintrag) return { eintrag: arg.eintrag };
    if (arg && arg.ref) return { ref: arg.ref, text: arg.text || '' };
    if (letzteAuswahl && Date.now() - letzteAuswahl.zeit < 20000) { const a = letzteAuswahl; letzteAuswahl = null; return { ref: a.ref, text: a.text }; }
    const offen = document.querySelector('#fx-panel:not([hidden]) [data-mk], #gx-panel:not([hidden]) [data-mk]');
    if (offen) return { ref: offen.dataset.mk };
    const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight * 0.45);
    const box = el && el.closest('[data-mk-ref]');
    if (box) return { ref: box.dataset.mkRef };
    const st = el && el.closest('.card, .flash');
    const sb = st && st.querySelector('.mk-stern');
    if (sb) return { ref: sb.dataset.mk };
    return { ref: `seite:${location.hash || '#/'}` };
  }
  function beschreibung(z) {
    const m = z.eintrag;
    const ref = m ? m.ref : z.ref;
    const info = m ? m : infoVon(ref);
    const art = m ? m.art : (z.text ? 'textstelle' : artVonRef(ref));
    const titel = info.titel || '';
    if (art === 'textstelle') return `Textstelle „${esc(kurz(m ? m.text : z.text, 120))}“${titel ? ` <span class="muted">in ${esc(kurz(titel, 60))}</span>` : ''}`;
    return `${esc(ARTEN[art] || 'Stelle')}${titel ? `: ${esc(kurz(titel, 110))}` : ''}`;
  }
  function sammlungen() { return [...new Set(list.flatMap(m => m.sammlungen || []))].sort((a, b) => a.localeCompare(b, 'de')); }

  function oeffne(arg) {
    baue();
    ziel_ = bestimmeZiel(arg);
    const z = ziel_;
    // Vorhandene Markierung bearbeiten, sonst neue Werte.
    const vorhanden = z.eintrag || (z.text ? list.find(m => m.art === 'textstelle' && m.ref === z.ref && m.text === z.text) : ganzer(z.ref));
    const w = vorhanden ? { stufe: vorhanden.stufe, ziele: Object.assign({}, ZIELE_START, vorhanden.ziele), notiz: vorhanden.notiz || '', sammlungen: (vorhanden.sammlungen || []).slice() }
      : { stufe: 2, ziele: Object.assign({}, ZIELE_START), notiz: '', sammlungen: [] };
    z.vorhanden = vorhanden; z.werte = w;
    const alle = sammlungen();
    $panel.innerHTML = `<div class="kp-head"><b>⭐ Markieren</b><span class="muted small">${esc((document.getElementById('title') || {}).textContent || '')}</span><button type="button" class="kp-x" aria-label="Schließen">✕</button></div>
      <div class="kp-stelle small"><span class="muted">Stelle:</span> ${beschreibung(z)}</div>
      <button type="button" class="kp-pick mk-pick">📍 Andere Stelle antippen</button>
      <div class="mk-hilfe muted small">Tipp: Text lange drücken und markieren, dann ⭐ tippen. So merkst du dir genau einen Satz.</div>
      <div class="label">Wie wichtig?</div>
      <div class="kp-arten mk-stufen">${[1, 2, 3].map(n => `<button type="button" data-st="${n}" class="s${n} ${n === w.stufe ? 'on' : ''}">${STERNE(n)} ${STUFEN[n]}</button>`).join('')}</div>
      <div class="label">Wofür?</div>
      <div class="kp-arten mk-ziele">${Object.entries(ZIELE).map(([k, l]) => `<button type="button" data-z="${k}" class="${w.ziele[k] ? 'on' : ''}">${w.ziele[k] ? '✓ ' : ''}${l}</button>`).join('')}</div>
      <textarea id="mk-notiz" placeholder="Notiz (optional), z. B. „verwechsle ich mit …“">${esc(w.notiz)}</textarea>
      <div class="label">Sammlung (optional)</div>
      <div class="kp-arten mk-samml">${alle.map(s => `<button type="button" data-s="${esc(s)}" class="${w.sammlungen.includes(s) ? 'on' : ''}">${esc(s)}</button>`).join('')}</div>
      <input id="mk-neu" class="search" placeholder="Neue Sammlung, z. B. Klausur Elektronik" autocomplete="off">
      <div class="row"><button type="button" class="btn" data-go="#/markiert">Alle (${list.length})</button><button type="button" class="btn primary" id="mk-save">${vorhanden ? 'Ändern' : 'Markieren'}</button></div>
      ${vorhanden ? '<button type="button" class="btn bad" id="mk-del" style="margin-top:8px">Markierung entfernen</button>' : ''}`;
    $panel.hidden = false; $fab.classList.add('on');
    $panel.querySelector('.kp-x').onclick = schliesse;
    $panel.querySelector('.mk-pick').onclick = waehleStelle;
    $panel.querySelector('[data-go]').addEventListener('click', schliesse);
    $panel.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { w.stufe = +b.dataset.st; $panel.querySelectorAll('[data-st]').forEach(x => x.classList.toggle('on', x === b)); });
    $panel.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { const k = b.dataset.z; w.ziele[k] = !w.ziele[k]; b.classList.toggle('on', w.ziele[k]); b.textContent = (w.ziele[k] ? '✓ ' : '') + ZIELE[k]; });
    $panel.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
      const s = b.dataset.s; const i = w.sammlungen.indexOf(s);
      if (i < 0) w.sammlungen.push(s); else w.sammlungen.splice(i, 1);
      b.classList.toggle('on', i < 0);
    });
    $panel.querySelector('#mk-save').onclick = speichere;
    const del = $panel.querySelector('#mk-del');
    if (del) { let armed = false; del.onclick = () => { if (!armed) { armed = true; del.textContent = 'Sicher? Noch einmal tippen'; return; } list = list.filter(m => m !== vorhanden); save(); meldung('Markierung entfernt'); schliesse(); }; }
  }
  function speichere() {
    const z = ziel_, w = z.werte;
    const neu = $panel.querySelector('#mk-neu').value.trim();
    if (neu && !w.sammlungen.includes(neu)) w.sammlungen.push(neu);
    const werte = { stufe: w.stufe, ziele: w.ziele, notiz: $panel.querySelector('#mk-notiz').value.trim(), sammlungen: w.sammlungen, geaendert: stamp() };
    if (z.vorhanden) Object.assign(z.vorhanden, werte);
    else if (z.text) {
      const info = infoVon(z.ref);
      list.push(Object.assign({ id: neueId(), art: 'textstelle', ref: z.ref, modul: info.modul || modulVonRef(z.ref), titel: info.titel || '', text: z.text, pfad: info.pfad || location.hash || '#/', erstellt: stamp() }, werte));
      try { window.getSelection().removeAllRanges(); } catch { /* egal */ }
    } else {
      setze(z.ref, w.stufe, werte);
    }
    save();
    meldung(`${STERNE(w.stufe)} gespeichert`);
    schliesse();
  }
  function schliesse() { if (!$panel) return; $panel.hidden = true; $fab.classList.remove('on'); document.body.classList.remove('mk-picking'); }
  function waehleStelle() {
    $panel.hidden = true; document.body.classList.add('mk-picking');
    const hint = document.createElement('div'); hint.id = 'kp-hint'; hint.className = 'mk-hint'; hint.textContent = 'Tippe auf das, was du markieren willst';
    document.body.append(hint);
    const fang = e => {
      if (e.target.closest('#mk-fab')) return;
      e.preventDefault(); e.stopPropagation();
      document.removeEventListener('click', fang, true); hint.remove(); document.body.classList.remove('mk-picking');
      const st = e.target.closest('.mk-stern');
      const box = e.target.closest('[data-mk-ref]');
      const karte = e.target.closest('.card, .flash');
      const sb = karte && karte.querySelector('.mk-stern');
      const ref = st ? st.dataset.mk : box ? box.dataset.mkRef : sb ? sb.dataset.mk : `seite:${location.hash || '#/'}`;
      const hl = box || karte || e.target;
      hl.classList.add('kp-mark'); setTimeout(() => hl.classList.remove('kp-mark'), 2000);
      oeffne({ ref });
    };
    setTimeout(() => document.addEventListener('click', fang, true), 0);
  }

  /* ---------- Für die Runde und das Deck ---------- */
  /* Abstand in Tagen nach richtiger Antwort, verkürzt nach Stufe. */
  function abstand(ref, tage) {
    const m = String(ref).startsWith('mark:') ? list.find(x => x.id === ref.slice(5)) : ganzer(ref);
    if (!m || !m.ziele || !m.ziele.runde || !tage) return tage;
    const t = Math.max(1, Math.round(tage * FAKTOR[m.stufe]));
    return m.stufe === 3 ? Math.min(t, 30) : t;
  }
  /* Merk-Karten: Markiertes, das keine Frage ist (Abschnitt, Textstelle, Formel, Begriff, Ansicht). */
  const MERK = ['abschnitt', 'textstelle', 'formel', 'begriff', 'seite'];
  function merkKarten(zielK, filter) {
    return list.filter(m => MERK.includes(m.art) && (!zielK || (m.ziele && m.ziele[zielK])) && (!filter || filter(m)))
      .map(m => ({ kind: 'mark', key: `mark:${m.id}`, topic: m.modul || '', data: m }));
  }

  /* ---------- Sicherung ---------- */
  function setzeAlle(neu) { if (Array.isArray(neu)) { list = neu; save(); } }

  /* ---------- Export als Markdown ---------- */
  function datei(name, inhalt, typ) {
    const blob = new Blob([inhalt], { type: typ });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  document.addEventListener('DOMContentLoaded', baue);
  if (document.readyState !== 'loading') baue();
  return {
    STUFEN, ZIELE, ARTEN, STERNE, stern, stufe, ziel, setze, abstand, merkKarten, setzeAlle, sammlungen, datei, stamp, kurz,
    liste: () => list, anzahl: () => list.length, oeffne, schliesse, neuZeichnen, info: ref => infos.get(ref),
  };
})();
