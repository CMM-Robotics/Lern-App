/* RoboLernen – Formelsatz: macht aus der einfachen Schreibweise der Module (z. B. `U_aus = U_ein · R2 / (R1 + R2)`)
 * eine gesetzte Formel in MathML: Brüche übereinander, Indizes tiefgestellt, Wurzeln mit Strich.
 * MathML zeichnet der Browser selbst (Chrome, Firefox, Safari), keine Bibliothek, keine Schriftdateien, offline.
 * Kann ein Text nicht gelesen werden, bleibt er unverändert (Rückgabe null).
 * Regeln: a_b und a_{bc} = Index, R1 = R mit Index 1, a^b und a^{bc} = Hochzahl, a / b = Bruch
 * (Zähler = Produkt links bis + − = Klammer, Nenner = nächstes Glied; Klammern um Zähler und Nenner fallen weg),
 * √x und √(…) = Wurzel. Funktionen (sin, cos, log, ln, exp) bleiben aufrecht.
 */
'use strict';
const Formelsatz = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const FUNK = new Set(['sin', 'cos', 'tan', 'log', 'ln', 'exp', 'lim', 'max', 'min', 'arctan', 'atan2']);
  const OP = new Set(['=', '+', '−', '-', '·', '×', '≈', '∝', '<', '>', '≤', '≥', '→', '±', ',', ';', '|', '∥', '≠']);
  const HOCH = { '²': '2', '³': '3', '⁻': '−', '¹': '1', '⁰': '0', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', 'ⁿ': 'n' };
  const BUCHST = /[A-Za-zÀ-ÖØ-öø-ÿΑ-Ωα-ωÛÂÎÔĈŨ∆Δ∑Σπτωρφφεμλσθη∞ħ]/;

  /* ---------- Zerlegen ---------- */
  function zerlege(t) {
    const out = []; let i = 0;
    while (i < t.length) {
      const c = t[i];
      if (c === ' ') { out.push({ k: 'sp' }); i++; continue; }
      if (/[0-9]/.test(c)) { let j = i; while (j < t.length && /[0-9.,]/.test(t[j]) && !(t[j] === ',' && !/[0-9]/.test(t[j + 1] || ''))) j++; out.push({ k: 'num', v: t.slice(i, j) }); i = j; continue; }
      if (c === 'Σ' || c === '∑') { out.push({ k: 'op', v: '∑', pre: true }); i++; continue; }
      if (BUCHST.test(c)) {
        let j = i + 1;
        while (j < t.length && /[A-Za-zÀ-ÖØ-öø-ÿ]/.test(t[j]) && BUCHST.test(c) && /[A-Za-z]/.test(c)) j++;
        let name = t.slice(i, j);
        // Mehrbuchstabige Namen: Funktion oder Wort (Tastgrad, Rate). Sonst Einzelbuchstaben.
        if (name.length > 1 && !FUNK.has(name) && name.length <= 2 && !/^(dt|di|du|dx|dy|dB)$/.test(name)) { name = c; j = i + 1; }
        if (t[j] === '\u0307') { name += '\u0307'; j++; } // Punkt darüber (V̇ = Volumenstrom) gehört zum Buchstaben
        out.push({ k: FUNK.has(name) ? 'fn' : 'id', v: name }); i = j; continue;
      }
      if (c in HOCH) { let j = i, s = ''; while (j < t.length && t[j] in HOCH) s += HOCH[t[j++]]; out.push({ k: 'hoch', v: s }); i = j; continue; }
      if ('_^'.includes(c)) { out.push({ k: c }); i++; continue; }
      if ('({['.includes(c)) { out.push({ k: 'auf', v: c }); i++; continue; }
      if (')}]'.includes(c)) { out.push({ k: 'zu', v: c }); i++; continue; }
      if (c === '/') { out.push({ k: '/' }); i++; continue; }
      if (c === '√') { out.push({ k: '√' }); i++; continue; }
      if (OP.has(c)) { out.push({ k: 'op', v: c === '-' ? '−' : c }); i++; continue; }
      out.push({ k: 'id', v: c }); i++;
    }
    return out;
  }

  /* ---------- Lesen ---------- */
  function lies(text) {
    const tk = zerlege(text); let p = 0;
    const peek = () => tk[p], next = () => tk[p++];
    const spaces = () => { while (peek() && peek().k === 'sp') p++; };
    const mrow = xs => xs.length === 1 ? xs[0] : `<mrow>${xs.join('')}</mrow>`;
    const ohneKlammer = n => n.klammer ? n.innen : n.ml;
    // Ein Glied: Zahl, Name, Funktion, Klammer, Wurzel, jeweils mit Index und Hochzahl.
    function glied() {
      spaces();
      const t = peek(); if (!t) return null;
      let n;
      if (t.k === 'num') { next(); n = { ml: `<mn>${esc(t.v)}</mn>` }; }
      else if (t.k === 'id') {
        next();
        const istD = /^d[a-zα-ω]$/.test(t.v);
        // Wörter ab 3 Buchstaben (bei, Wert, Tastgrad) als Text mit Abstand, sonst kursive Größe
        n = { ml: t.v.length > 2 ? `<mtext>&#160;${esc(t.v)}&#160;</mtext>` : t.v.length > 1 ? `<mi mathvariant="normal">${esc(t.v)}</mi>` : `<mi>${esc(t.v)}</mi>`, d: istD };
        // R1, R2: Ziffern direkt am Buchstaben werden Index
        if (peek() && peek().k === 'num' && t.v.length === 1) n = { ml: `<msub>${n.ml}<mn>${esc(next().v)}</mn></msub>` };
      }
      else if (t.k === 'fn') {
        next(); let f = `<mi>${esc(t.v)}</mi>`;
        if (peek() && peek().k === 'num') f = `<msub>${f}<mn>${esc(next().v)}</mn></msub>`;
        n = { ml: f, fn: true };
      }
      else if (t.k === 'auf') {
        next(); const innen = folge(t.v); spaces();
        const z = next(); if (!z || z.k !== 'zu') throw new Error('Klammer');
        const a = t.v === '{' ? '' : t.v, b = z.v === '}' ? '' : z.v;
        n = { ml: `<mrow><mo>${esc(a)}</mo>${innen}<mo>${esc(b)}</mo></mrow>`, klammer: true, innen };
        if (t.v === '{') n = { ml: innen, klammer: true, innen };
      }
      else if (t.k === '√') { next(); const g = glied(); if (!g) throw new Error('Wurzel'); n = { ml: `<msqrt>${ohneKlammer(g)}</msqrt>` }; }
      else if (t.k === 'op' && (t.v === '−' || t.v === '±')) { next(); return { ml: `<mo form="prefix">${t.v}</mo>`, op: true }; }
      else return null;
      // Index und Hochzahl
      for (;;) {
        const u = peek();
        if (u && u.k === '_') { next(); const g = indexGlied(); n = { ml: `<msub>${n.ml}${g}</msub>` }; }
        else if (u && u.k === '^') { next(); const g = glied(); if (!g) throw new Error('Hochzahl'); n = { ml: `<msup>${n.ml}${ohneKlammer(g)}</msup>` }; }
        else if (u && u.k === 'hoch') { next(); n = { ml: `<msup>${n.ml}<mn>${esc(u.v)}</mn></msup>` }; }
        else break;
      }
      return n;
    }
    // Index: {…} oder ein Wort/eine Zahl, aufrecht gesetzt (U_aus, R_L, f_g)
    function indexGlied() {
      const t = peek();
      if (t && t.k === 'auf' && t.v === '{') return ohneKlammer(glied());
      let s = '';
      while (peek() && (peek().k === 'id' || peek().k === 'num' || peek().k === 'fn')) s += next().v;
      if (!s) throw new Error('Index');
      return /^[0-9]+$/.test(s) ? `<mn>${esc(s)}</mn>` : s.length > 1 ? `<mi mathvariant="normal">${esc(s)}</mi>` : `<mi>${esc(s)}</mi>`;
    }
    // Folge: Glieder und Zeichen bis zur schließenden Klammer; „/“ baut Brüche.
    function folge() {
      const teile = []; // { ml, gl } – gl = gelesenes Glied (für Klammern), sonst Zeichen
      let start = -1;   // Beginn des laufenden Produkts (Zähler eines Bruchs)
      for (;;) {
        spaces();
        const t = peek();
        if (!t || t.k === 'zu') break;
        if (t.k === '/') {
          next();
          if (start < 0) throw new Error('Bruch ohne Zähler');
          // Differential (di/dt, du/dt): nur das d-Glied ist der Zähler, also L · di/dt = L · (di/dt)
          const letztes = teile[teile.length - 1];
          if (letztes && letztes.gl && letztes.gl.d) start = teile.length - 1;
          const nenner = glied(); if (!nenner || nenner.op) throw new Error('Bruch ohne Nenner');
          const zaehler = teile.splice(start);
          const z = zaehler.length === 1 && zaehler[0].gl ? ohneKlammer(zaehler[0].gl) : mrow(zaehler.map(x => x.ml));
          teile.push({ ml: `<mfrac>${z}${ohneKlammer(nenner)}</mfrac>`, gl: { ml: '' } });
          start = teile.length - 1;
          continue;
        }
        if (t.k === 'op') {
          next();
          const vorzeichen = t.pre || ((t.v === '−' || t.v === '±') && (!teile.length || !teile[teile.length - 1].gl));
          teile.push({ ml: vorzeichen ? `<mo form="prefix">${t.v}</mo>` : t.v === '|' ? '<mo fence="true">|</mo>' : `<mo>${esc(t.v)}</mo>` });
          if (t.v === ',' || t.v === ';') teile.push({ ml: '<mspace width="0.6em"/>' });
          if (!['·', '×'].includes(t.v)) start = -1;
          continue;
        }
        const g = glied();
        if (!g) { const x = next(); teile.push({ ml: `<mi>${esc(x.v || x.k)}</mi>`, gl: { ml: '' } }); continue; }
        teile.push({ ml: g.ml, gl: g });
        if (start < 0) start = teile.length - 1;
      }
      return mrow(teile.map(x => x.ml));
    }
    const ml = folge();
    spaces();
    if (p < tk.length) throw new Error('Rest');
    return ml;
  }

  /* Text → <math>…</math> oder null, wenn er nicht sicher lesbar ist. */
  function setze(text, block) {
    try {
      const t = String(text).trim();
      if (!t || t.length > 120) return null;
      return `<math${block ? ' display="block"' : ''}>${lies(t)}</math>`;
    } catch (e) { return null; }
  }
  return { setze };
})();
