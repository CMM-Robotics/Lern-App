/* RoboLernen – Differentialgleichungen zum Anfassen (Labor-Bereich „Veränderung“).
 * Eine Gleichung ist ein Bedienfeld: Jedes Glied ist ein farbiger Chip. Antippen zeigt, was es bedeutet,
 * lässt seinen Beiwert verstellen oder das Glied ganz weglassen. Sein Pfeil leuchtet in der Szene.
 * Regel wie im ganzen Labor: Im Spielfeld stehen nur Szene, Pfeile und Griffe. Verlauf und Bilanz stehen darunter.
 *
 * Modell (MODELLE): ordnung 1 (Zustand y) oder 2 (Zustand y und v = ẏ).
 *   Änderung = Summe der Glieder / Trägheit. Ordnung 1: ẏ = Σ / T. Ordnung 2: v̇ = Σ / T, ẏ = v.
 *   terme: [{ id, formel, farbe, wert(z, p, t), regler }], z = { y, v }.
 *   Texte zu den Gliedern kommen aus content/labor.json (experiment.terme[id] = { titel, text, formel }).
 * Laufende Rechnung: Runge-Kutta 4 mit kleinem Schritt. Zeitlupe: Euler mit wählbarem Δt, jeder Schritt in Zahlen.
 */
'use strict';
const Dgl = (() => {
  const C = { a: '#38bdf8', b: '#fb923c', r: '#c084fc', g: '#4ade80', bad: '#f87171', w: '#fbbf24', pink: '#f472b6',
    grid: '#1e2b40', axis: '#64748b', text: '#e2e8f0', muted: '#94a3b8', dim: '#334155', holz: '#a16207', wasser: '#0ea5e9' };
  const G_ERDE = 9.81;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const n = (x, d = 1) => (Math.abs(x) < 1e-9 ? 0 : x).toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const vz = (x, d = 1) => (x > 1e-9 ? '+' : x < -1e-9 ? '−' : '') + n(Math.abs(x), d);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const line = (x1, y1, x2, y2, c, w = 1.5, dash, op = 1) => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}${op < 1 ? ` stroke-opacity="${op}"` : ''} stroke-linecap="round"/>`;
  const txt = (x, y, s, c = C.text, size = 12, anchor = 'middle', weight = 600) =>
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${c}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" font-family="system-ui,sans-serif" paint-order="stroke" stroke="#0b1220" stroke-width="3">${esc(s)}</text>`;
  const rect = (x, y, w, h, fill, stroke = 'none', op = 1, rx = 3) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0, w).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="${rx}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}"/>`;
  const circ = (x, y, r, fill, stroke = 'none', op = 1, w = 2) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${w}"/>`;
  const poly = (pts, fill, stroke = 'none', op = 1) => `<polygon points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}"/>`;
  const path = (pts, c, w = 2, dash, op = 1) => pts.length > 1 ? `<path d="M${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')}" fill="none" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}${op < 1 ? ` stroke-opacity="${op}"` : ''} stroke-linejoin="round"/>` : '';
  function arrow(x1, y1, x2, y2, c, w = 3, label, dash, op = 1) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
    if (L < 2) return '';
    const hl = Math.min(11, L * 0.45), ux = dx / L, uy = dy / L, bx = x2 - ux * hl, by = y2 - uy * hl;
    let s = `<g${op < 1 ? ` opacity="${op}"` : ''}>` + line(x1, y1, bx, by, c, w, dash) + poly([[x2, y2], [bx - uy * hl * 0.5, by + ux * hl * 0.5], [bx + uy * hl * 0.5, by - ux * hl * 0.5]], c);
    if (label) s += txt(x2 + ux * 13 + (Math.abs(uy) > 0.7 ? 16 : 0), y2 + uy * 13 + 4, label, c, 11);
    return s + '</g>';
  }
  /* Pfeil eines Glieds: hervorgehoben, wenn es im Fokus ist, blass, wenn ein anderes im Fokus ist. */
  /* Pfeillänge begrenzen, damit sehr große Kräfte im Bild bleiben. */
  const kap = (w, K, max = 110) => Math.sign(w) * Math.min(Math.abs(w) * K, max);
  const op = (ctx, id) => (!ctx.fokus || ctx.fokus === id ? 1 : 0.3);
  const bw = (ctx, id, w) => (ctx.fokus === id ? w + 1.5 : w);

  /* ---------- Modelle ---------- */
  const MODELLE = {
    /* D0: Tacho und Kilometerzähler. ẋ = v */
    tacho: {
      W: 340, H: 200, ordnung: 1,
      links: 'ẋ =', traeg: null,
      groesse: { sym: 'x', name: 'Weg', einheit: 'm', d: 0 },
      zeit: { einheit: 's', ende: 20, raffer: 1 },
      p: { v: 10 }, start: { y: 0 },
      terme: [{ id: 'tacho', formel: 'v', farbe: C.a, wert: (z, p) => p.v, regler: { k: 'v', label: 'Tacho v', min: -10, max: 30, step: 1, einheit: ' m/s', d: 0 } }],
      bilanzEinheit: 'm/s',
      presets: [{ label: 'Gleichmäßig 10 m/s', p: { v: 10 } }, { label: 'Stehen', p: { v: 0 } }, { label: 'Rückwärts', p: { v: -5 } }],
      ruhe: (p, on) => (on.tacho && Math.abs(p.v) > 1e-9 ? null : 'jede'),
      szene(ctx) {
        const { y, p } = ctx, wx = 20 + ((y % 300) + 300) % 300;
        let s = line(0, 150, 340, 150, C.axis, 2);
        for (let m = 0; m <= 300; m += 50) s += line(20 + m, 150, 20 + m, 156, C.dim, 1.5) + txt(20 + m, 170, `${m} m`, C.muted, 9, 'middle', 500);
        s += rect(wx - 22, 124, 44, 18, C.a, 'none', 0.85, 5) + circ(wx - 12, 144, 6, '#0b1220', C.text, 1, 2) + circ(wx + 12, 144, 6, '#0b1220', C.text, 1, 2);
        if (Math.abs(p.v) > 0.1) s += arrow(wx, 112, wx + p.v * 2.2, 112, C.a, bw(ctx, 'tacho', 3), 'v', '', op(ctx, 'tacho'));
        // Tacho: Nadel ist der Griff
        const [cx, cy, R] = [270, 74, 46], ang = a => Math.PI * (1 - (a + 10) / 40);
        s += `<path d="M${cx - R},${cy} A${R},${R} 0 0 1 ${cx + R},${cy}" fill="none" stroke="${C.dim}" stroke-width="7"/>`;
        for (let v = -10; v <= 30; v += 10) { const a = ang(v); s += line(cx + Math.cos(a) * (R - 6), cy - Math.sin(a) * (R - 6), cx + Math.cos(a) * (R + 3), cy - Math.sin(a) * (R + 3), C.muted, 1.5) + txt(cx + Math.cos(a) * (R + 13), cy - Math.sin(a) * (R + 13) + 4, String(v), C.muted, 9, 'middle', 500); }
        const a = ang(p.v);
        s += line(cx, cy, cx + Math.cos(a) * (R - 8), cy - Math.sin(a) * (R - 8), C.a, 3) + circ(cx, cy, 4, C.text) + txt(cx, cy + 18, `${n(p.v, 0)} m/s`, C.a, 12);
        s += txt(20, 24, `Kilometerzähler: ${n(y, 0)} m`, C.w, 13, 'start');
        return s;
      },
      griffe(ctx) { const a = Math.PI * (1 - (ctx.p.v + 10) / 40); return [{ k: 'nadel', x: 270 + Math.cos(a) * 38, y: 74 - Math.sin(a) * 38 }]; },
      ziehe(ctx, k, x, y) { let a = Math.atan2(74 - y, x - 270); if (a < -Math.PI / 2) a = Math.PI; if (a < 0) a = 0; ctx.p.v = Math.round(clamp(40 * (1 - a / Math.PI) - 10, -10, 30)); },
      info: (ctx) => `Tacho <b style="color:${C.a}">ẋ = v = ${n(ctx.p.v, 0)} m/s</b>: So viele Meter kommen pro Sekunde dazu. Kilometerzähler <b style="color:${C.w}">x = ${n(ctx.y, 0)} m</b> nach ${n(ctx.t, 1)} s.`
    },

    /* D1: Wachstum mit Grenze. ẏ = r·y − r·y²/K */
    wachstum: {
      W: 340, H: 200, ordnung: 1, feld: true, szeneIstFeld: true,
      links: 'ẏ =', traeg: null,
      groesse: { sym: 'y', name: 'Bewuchs', einheit: '%', d: 0 },
      zeit: { einheit: 'h', ende: 12, raffer: 1 },
      p: { r: 1, K: 100 }, start: { y: 5 },
      terme: [
        { id: 'wachsen', formel: '+r·y', farbe: C.g, wert: (z, p) => p.r * z.y, regler: { k: 'r', label: 'Wachstumsrate r', min: 0.2, max: 2, step: 0.1, einheit: ' /h', d: 1 } },
        { id: 'bremse', formel: '−r·y²/K', farbe: C.bad, wert: (z, p) => -p.r * z.y * z.y / p.K, regler: { k: 'K', label: 'Platz K', min: 20, max: 100, step: 5, einheit: ' %', d: 0 } }
      ],
      bilanzEinheit: '%/h',
      presets: [{ label: 'Klein anfangen (5 %)', y: 5 }, { label: 'Zu voll (95 %)', y: 95, p: { K: 60 } }, { label: 'Genau null', y: 0 }],
      ruhe: (p, on) => (on.wachsen && on.bremse ? p.K : on.wachsen ? null : 'jede'),
      szene(ctx) { return feldBild(ctx, this, ctx.W || 340, 200, true); },
      griffe(ctx) { return [{ k: 'start', x: 34, y: feldY(this, ctx, ctx.hist.length ? ctx.hist[0][1] : ctx.y, 200) }]; },
      ziehe(ctx, k, x, y) { const lo = 0, hi = 110; const v = clamp(lo + (200 - 18 - y) / (200 - 30) * (hi - lo), 0, 105); ctx.neuStart(Math.round(v)); },
      info: (ctx) => {
        const w = ctx.werte;
        return `Bewuchs <b>${n(ctx.y, 0)} %</b>. Wachsen <b style="color:${C.g}">${vz(w.wachsen ?? 0)} %/h</b>, Bremse durch Platzmangel <b style="color:${C.bad}">${vz(w.bremse ?? 0)} %/h</b>, zusammen <b>${vz(ctx.dy)} %/h</b>.<br><span class="muted">Die Pfeilchen zeigen an jeder Stelle, wie steil es dort weitergeht. Zieh den Startpunkt links oder tippe ins Feld.</span>`;
      }
    },

    /* D2: Roboter fährt an. m·v̇ = F − d·v */
    anfahren: {
      W: 340, H: 190, ordnung: 1, weg: true,
      links: 'm·v̇ =', traeg: { k: 'm', label: 'Masse m', min: 5, max: 60, step: 1, einheit: ' kg', d: 0 },
      groesse: { sym: 'v', name: 'Tempo', einheit: 'm/s', d: 2 },
      zeit: { einheit: 's', ende: 15, raffer: 1 },
      p: { m: 20, F: 40, d: 10 }, start: { y: 0 },
      terme: [
        { id: 'motor', formel: '+F', farbe: C.g, wert: (z, p) => p.F, regler: { k: 'F', label: 'Motorkraft F', min: 0, max: 80, step: 2, einheit: ' N', d: 0 } },
        { id: 'bremse', formel: '−d·v', farbe: C.bad, wert: (z, p) => -p.d * z.y, regler: { k: 'd', label: 'Bremsbeiwert d', min: 2, max: 30, step: 1, einheit: ' N·s/m', d: 0 } }
      ],
      bilanzEinheit: 'N',
      presets: [{ label: 'Aus dem Stand', y: 0 }, { label: 'Motor aus bei 4 m/s', y: 4, p: { F: 0 } }, { label: 'Zu schnell (8 m/s)', y: 8, p: { F: 40 } }],
      ruhe: (p, on) => (on.bremse ? (on.motor ? p.F / p.d : 0) : (on.motor && p.F > 0 ? null : 'jede')),
      szene(ctx) {
        const { p, werte } = ctx, K = 1.4, x0 = 40 + ((ctx.weg * 18) % 260 + 260) % 260, yb = 140;
        let s = line(0, yb + 14, 340, yb + 14, C.axis, 2);
        for (let x = -((ctx.weg * 18) % 20 + 20) % 20; x < 340; x += 20) s += line(x, yb + 16, x - 7, yb + 24, C.dim, 1);
        s += rect(x0 - 26, yb - 24, 52, 30, C.dim, C.axis, 1, 6) + circ(x0 - 16, yb + 8, 7, '#0b1220', C.text, 1, 2) + circ(x0 + 16, yb + 8, 7, '#0b1220', C.text, 1, 2) + circ(x0 + 12, yb - 10, 3, C.a);
        const yA = yb - 44;
        if (ctx.on.motor && werte.motor) s += arrow(x0, yA, x0 + kap(werte.motor, K), yA, C.g, bw(ctx, 'motor', 3.5), 'F', '', op(ctx, 'motor'));
        if (ctx.on.bremse && Math.abs(werte.bremse) > 0.5) s += arrow(x0, yA + 12, x0 + kap(werte.bremse, K), yA + 12, C.bad, bw(ctx, 'bremse', 3.5), 'd·v', '', op(ctx, 'bremse'));
        const sum = ctx.summe;
        if (Math.abs(sum) > 0.5) s += arrow(x0, yA - 18, x0 + kap(sum, K), yA - 18, C.w, 2, 'Σ', '5 4', ctx.fokus ? 0.4 : 1);
        else s += txt(x0, yA - 14, 'Σ = 0', C.w, 11);
        s += txt(10, 22, `Tempo ${n(ctx.y, 2)} m/s`, C.a, 13, 'start');
        return s;
      },
      griffe(ctx) { return ctx.on.motor ? [{ k: 'motor', x: 40 + ((ctx.weg * 18) % 260 + 260) % 260 + ctx.p.F * 1.4, y: 96 }] : []; },
      ziehe(ctx, k, x) { const x0 = 40 + ((ctx.weg * 18) % 260 + 260) % 260; ctx.p.F = Math.round(clamp((x - x0) / 1.4, 0, 80) / 2) * 2; },
      info: (ctx) => {
        const p = ctx.p, tau = p.m / p.d;
        return `Motor <b style="color:${C.g}">${n(p.F, 0)} N</b> nach vorne, Bremse <b style="color:${C.bad}">d·v = ${n(-(ctx.werte.bremse || 0), 1)} N</b> nach hinten, Rest <b style="color:${C.w}">${vz(ctx.summe)} N</b> beschleunigt: v̇ = Σ/m = <b>${vz(ctx.dy, 2)} m/s²</b>.<br>
          ${ctx.on.bremse ? `Endtempo, wenn Σ = 0: <b>v∞ = F/d = ${n(ctx.on.motor ? p.F / p.d : 0, 2)} m/s</b>. Zeitkonstante <b>τ = m/d = ${n(tau, 1)} s</b>: nach τ sind 63 % geschafft, nach 5 τ ist es fertig.` : 'Ohne Bremse gibt es kein Endtempo: Σ bleibt immer gleich, das Tempo wächst gleichmäßig.'}`;
      }
    },

    /* D3: Tank mit Zu- und Abfluss. A·ḣ = q − h/R */
    tank: {
      W: 340, H: 210, ordnung: 1,
      links: 'A·ḣ =', traeg: { k: 'A', label: 'Grundfläche A', min: 0.5, max: 3, step: 0.1, einheit: ' m²', d: 1 },
      groesse: { sym: 'h', name: 'Füllstand', einheit: 'm', d: 2 },
      zeit: { einheit: 's', ende: 240, raffer: 12 },
      p: { A: 1, q: 20, R: 0.04 }, start: { y: 0 },
      // q in Liter pro Sekunde, intern in m³/s umgerechnet
      terme: [
        { id: 'zu', formel: '+q', farbe: C.g, wert: (z, p) => p.q / 1000, regler: { k: 'q', label: 'Zufluss q', min: 0, max: 40, step: 1, einheit: ' l/s', d: 0 } },
        { id: 'ab', formel: '−h/R', farbe: C.bad, wert: (z, p) => -z.y / (p.R * 1000), regler: { k: 'R', label: 'Rohrwiderstand R', min: 0.01, max: 0.08, step: 0.005, einheit: ' m/(l/s)', d: 3 } }
      ],
      bilanzEinheit: 'l/s', bilanzSkala: 1000,
      presets: [{ label: 'Leer anfangen', y: 0 }, { label: 'Voll, Zulauf zu', y: 1.6, p: { q: 0 } }, { label: 'Zulauf verdoppeln', p: { q: 40 } }],
      ruhe: (p, on) => (on.ab ? (on.zu ? p.q * p.R : 0) : (on.zu && p.q > 0 ? null : 'jede')),
      szene(ctx) {
        const { p, y, werte } = ctx, tx = 110, tw = 120, tb = 180, th = 130, sk = th / 1.8;
        const hp = Math.min(y, 1.8) * sk;
        let s = rect(tx, tb - hp, tw, hp, C.wasser, 'none', 0.55, 0) + `<path d="M${tx},${tb - th} L${tx},${tb} L${tx + tw},${tb} L${tx + tw},${tb - th}" fill="none" stroke="${C.axis}" stroke-width="3"/>`;
        for (let m = 0; m <= 1.8; m += 0.5) s += line(tx + tw, tb - m * sk, tx + tw + 6, tb - m * sk, C.dim, 1.5) + txt(tx + tw + 9, tb - m * sk + 4, `${n(m, 1)} m`, C.muted, 9, 'start', 500);
        // Zulauf oben
        s += rect(tx - 50, 22, 80, 10, C.dim, 'none', 1, 2);
        const zu = ctx.on.zu ? p.q : 0;
        if (zu > 0) s += rect(tx + 22, 32, Math.max(2, zu / 5), tb - 32 - hp, C.wasser, 'none', 0.6, 1);
        if (ctx.on.zu && zu > 0) s += arrow(tx + 10, 40, tx + 10, 40 + zu * 2, C.g, bw(ctx, 'zu', 3.5), 'q', '', op(ctx, 'zu'));
        // Abfluss unten rechts
        s += rect(tx + tw, tb - 10, 60, 8, C.dim, 'none', 1, 2);
        const ab = -(werte.ab || 0) * 1000;
        if (ctx.on.ab && ab > 0.2) {
          s += `<path d="M${tx + tw + 60},${tb - 6} q ${8 + ab / 2},0 ${10 + ab / 2},26" fill="none" stroke="${C.wasser}" stroke-width="${Math.max(2, ab / 5)}" stroke-opacity=".6"/>`;
          s += arrow(tx + tw + 20, tb - 22, tx + tw + 20 + ab * 2, tb - 22, C.bad, bw(ctx, 'ab', 3.5), 'h/R', '', op(ctx, 'ab'));
        }
        const r = ctx.ruheWert;
        if (typeof r === 'number' && r <= 1.8) s += line(tx - 6, tb - r * sk, tx + tw, tb - r * sk, C.w, 1.5, '5 4') + txt(tx - 8, tb - r * sk + 4, 'Ruhe', C.w, 9, 'end', 500);
        s += txt(10, 60, `h = ${n(y, 2)} m`, C.a, 13, 'start');
        return s;
      },
      griffe(ctx) { const hp = Math.min(ctx.y, 1.8) * (130 / 1.8); return [{ k: 'pegel', x: 170, y: 180 - hp }]; },
      ziehe(ctx, k, x, y) { ctx.setze(clamp((180 - y) / (130 / 1.8), 0, 1.8)); },
      info: (ctx) => {
        const p = ctx.p;
        return `Zufluss <b style="color:${C.g}">${n(ctx.on.zu ? p.q : 0, 0)} l/s</b>, Abfluss <b style="color:${C.bad}">h/R = ${n(-(ctx.werte.ab || 0) * 1000, 1)} l/s</b>. Der Abfluss wächst mit dem Füllstand, weil mehr Wasser über dem Rohr mehr drückt.<br>
          Ruhe, wenn Zufluss = Abfluss: <b>h∞ = q·R = ${n(p.q * p.R, 2)} m</b>. Zeitkonstante <b>τ = A·R = ${n(p.A * p.R * 1000, 0)} s</b>. Die Zeit läuft hier 12-mal schneller.`;
      }
    },

    /* D4: Kondensator laden. C·U̇ = U₀/R − U/R */
    kondensator: {
      W: 340, H: 200, ordnung: 1,
      links: 'C·U̇ =', traeg: { k: 'C', label: 'Kapazität C', min: 20, max: 300, step: 10, einheit: ' µF', d: 0, skala: 1e-3 },
      groesse: { sym: 'U', name: 'Spannung am Kondensator', einheit: 'V', d: 2 },
      zeit: { einheit: 's', ende: 6, raffer: 0.5 },
      p: { C: 100, U0: 5, R: 10 }, start: { y: 0 },
      // Ströme in mA: U in V, R in kΩ. C in µF, als mF gerechnet (traeg.skala), damit mF·V/s = mA.
      terme: [
        { id: 'quelle', formel: '+U₀/R', farbe: C.g, wert: (z, p) => p.U0 / p.R, regler: { k: 'U0', label: 'Quelle U₀', min: 0, max: 10, step: 0.5, einheit: ' V', d: 1 } },
        { id: 'gegen', formel: '−U/R', farbe: C.bad, wert: (z, p) => -z.y / p.R, regler: { k: 'R', label: 'Widerstand R', min: 2, max: 30, step: 1, einheit: ' kΩ', d: 0 } }
      ],
      bilanzEinheit: 'mA',
      presets: [{ label: 'Laden', y: 0, p: { U0: 5 } }, { label: 'Entladen', y: 5, p: { U0: 0 } }, { label: 'Halb voll laden', y: 2.5, p: { U0: 5 } }],
      ruhe: (p, on) => (on.gegen ? (on.quelle ? p.U0 : 0) : (on.quelle && p.U0 > 0 ? null : 'jede')),
      szene(ctx) {
        const { p, y, werte } = ctx, I = ctx.summe; // mA
        let s = '';
        const L = 50, R = 290, T = 50, B = 160;
        s += path([[L, B], [L, T], [R, T], [R, B], [L, B]], C.axis, 2);
        // Quelle links
        s += rect(L - 14, 92, 28, 26, '#0b1220', 'none') + line(L - 12, 98, L + 12, 98, C.text, 3) + line(L - 7, 110, L + 7, 110, C.text, 3) + txt(L - 18, 108, `${n(ctx.on.quelle ? p.U0 : 0, 1)} V`, C.g, 11, 'end');
        // Widerstand oben
        s += rect(140, T - 9, 60, 18, '#0b1220', C.text, 1, 2) + txt(170, T - 14, `R = ${p.R} kΩ`, C.muted, 10, 'middle', 500);
        // Kondensator rechts
        s += rect(R - 16, 98, 32, 14, '#0b1220', 'none') + line(R - 16, 100, R + 16, 100, C.text, 3) + line(R - 16, 110, R + 16, 110, C.text, 3);
        const lad = clamp(Math.round(y * 1.4), 0, 14);
        for (let i = 0; i < lad; i++) s += txt(R - 14 + (i % 7) * 4.6, 95 - Math.floor(i / 7) * 8, '+', C.w, 9, 'middle', 700) + txt(R - 14 + (i % 7) * 4.6, 123 + Math.floor(i / 7) * 8, '−', C.a, 9, 'middle', 700);
        s += txt(R, 145, `U = ${n(y, 2)} V`, C.a, 11, 'middle');
        // Strom als Pfeile am Draht: grün = Antrieb der Quelle, rot = Gegendruck des Kondensators
        const K = 60;
        if (ctx.on.quelle && werte.quelle) s += arrow(90, T + 18, 90 + kap(werte.quelle, K, 100), T + 18, C.g, bw(ctx, 'quelle', 3.5), 'U₀/R', '', op(ctx, 'quelle'));
        if (ctx.on.gegen && Math.abs(werte.gegen) > 0.005) s += arrow(250, T + 36, 250 + kap(werte.gegen, K, 100), T + 36, C.bad, bw(ctx, 'gegen', 3.5), 'U/R', '', op(ctx, 'gegen'));
        if (Math.abs(I) > 0.005) s += arrow(150, B + 14, 150 + kap(I, K, 100), B + 14, C.w, 2.5, `I = ${n(I, 2)} mA`, '5 4'); else s += txt(170, B + 22, 'kein Strom mehr', C.w, 11);
        return s;
      },
      info: (ctx) => {
        const p = ctx.p, tau = p.R * p.C / 1000;
        return `Die Quelle drückt <b style="color:${C.g}">${n(ctx.on.quelle ? p.U0 / p.R : 0, 2)} mA</b>, der Kondensator drückt mit seiner eigenen Spannung <b style="color:${C.bad}">${n(-(ctx.werte.gegen || 0), 2)} mA</b> zurück. Es fließt der Rest: <b style="color:${C.w}">I = ${n(ctx.summe, 2)} mA</b>.<br>
          Ruhe, wenn U = U₀. Zeitkonstante <b>τ = R·C = ${n(tau, 2)} s</b>. Die Zeit läuft hier halb so schnell.`;
      }
    },

    /* D5: Tasse kühlt ab. C_th·Ṫ = −(T − T_R)/R_th + P */
    tasse: {
      W: 340, H: 200, ordnung: 1,
      links: 'C_th·Ṫ =', traeg: { k: 'Cth', label: 'Wärmekapazität C_th', min: 400, max: 2000, step: 50, einheit: ' J/K', d: 0 },
      groesse: { sym: 'T', name: 'Temperatur', einheit: '°C', d: 1 },
      zeit: { einheit: 'min', skala: 60, ende: 6000, raffer: 300 },
      p: { Cth: 1000, Rth: 1.2, TR: 20, P: 0 }, start: { y: 85 },
      terme: [
        { id: 'ab', formel: '−(T−T_R)/R_th', farbe: C.bad, wert: (z, p) => -(z.y - p.TR) / p.Rth, regler: { k: 'Rth', label: 'Wärmewiderstand R_th', min: 0.4, max: 4, step: 0.1, einheit: ' K/W', d: 1 } },
        { id: 'platte', formel: '+P', farbe: C.b, wert: (z, p) => p.P, regler: { k: 'P', label: 'Warmhalteplatte P', min: 0, max: 50, step: 1, einheit: ' W', d: 0 } },
        { id: 'raum', formel: '', farbe: C.a, nurRegler: true, wert: () => 0, regler: { k: 'TR', label: 'Raumtemperatur T_R', min: 0, max: 30, step: 1, einheit: ' °C', d: 0 } }
      ],
      bilanzEinheit: 'W',
      presets: [{ label: 'Frisch gebrüht (85 °C)', y: 85, p: { P: 0 } }, { label: 'Deckel drauf', p: { Rth: 3 } }, { label: 'Auf die Warmhalteplatte', p: { P: 30 } }],
      ruhe: (p, on) => (on.ab ? p.TR + (on.platte ? p.P * p.Rth : 0) : (on.platte && p.P > 0 ? null : 'jede')),
      szene(ctx) {
        const { p, y, werte } = ctx;
        let s = rect(90, 160, 120, 8, C.dim, 'none', 1, 2);
        if (ctx.on.platte && p.P > 0) s += rect(96, 168, 108, 8, C.b, 'none', 0.3 + p.P / 80, 2);
        const farbe = y > 60 ? C.bad : y > 35 ? C.b : C.a;
        s += `<path d="M110,70 L118,160 L182,160 L190,70 Z" fill="${farbe}" fill-opacity=".35" stroke="${C.text}" stroke-width="2.5"/>` + `<path d="M190,88 q 26,4 22,26 q -4,18 -26,18" fill="none" stroke="${C.text}" stroke-width="2.5"/>`;
        const ab = -(werte.ab || 0);
        if (ctx.on.ab && ab > 0.3) for (let i = 0; i < 3; i++) s += arrow(125 + i * 25, 62, 125 + i * 25 + (i - 1) * 6, 62 - kap(ab, 1.3, 55), C.bad, bw(ctx, 'ab', 2.5), i === 1 ? 'Wärme' : '', '', op(ctx, 'ab'));
        if (ctx.on.platte && p.P > 0) s += arrow(150, 184, 150, 184 - p.P * 1.2, C.b, bw(ctx, 'platte', 3), 'P', '', op(ctx, 'platte'));
        // Thermometer rechts, Griff am Pegel
        const ty = v => 170 - clamp(v, 0, 100) * 1.4;
        s += rect(266, 26, 14, 146, '#0b1220', C.axis, 1, 7) + rect(269, ty(y), 8, 170 - ty(y), C.bad, 'none', 0.85, 4);
        for (let v = 0; v <= 100; v += 20) s += line(282, ty(v), 288, ty(v), C.dim, 1.5) + txt(292, ty(v) + 4, `${v}°`, C.muted, 9, 'start', 500);
        const r = ctx.ruheWert;
        if (typeof r === 'number') s += line(250, ty(r), 286, ty(r), C.w, 1.5, '4 3') + txt(248, ty(r) + 4, 'Ruhe', C.w, 9, 'end', 500);
        s += line(250, ty(p.TR), 286, ty(p.TR), C.a, 1, '2 3') + txt(10, 194, `T = ${n(y, 1)} °C, Raum ${p.TR} °C`, C.text, 12, 'start');
        return s;
      },
      griffe(ctx) { return [{ k: 'temp', x: 273, y: 170 - clamp(ctx.y, 0, 100) * 1.4 }]; },
      ziehe(ctx, k, x, y) { ctx.setze(Math.round(clamp((170 - y) / 1.4, 0, 100))); },
      info: (ctx) => {
        const p = ctx.p, tau = p.Cth * p.Rth / 60;
        return `Wärmeverlust <b style="color:${C.bad}">${n(-(ctx.werte.ab || 0), 1)} W</b>, er hängt vom Unterschied zum Raum ab (${n(ctx.y - p.TR, 1)} K). ${ctx.on.platte && p.P ? `Platte <b style="color:${C.b}">+${p.P} W</b>. ` : ''}Änderung <b>${vz(ctx.dy * 60, 2)} K pro Minute</b>.<br>
          Ruhe bei <b>T∞ = T_R + P·R_th = ${n(p.TR + (ctx.on.platte ? p.P * p.Rth : 0), 1)} °C</b>. Zeitkonstante <b>τ = C_th·R_th = ${n(tau, 0)} min</b>. Die Zeit läuft hier 300-mal schneller.`;
      }
    },

    /* D6: Fallschirm. m·v̇ = m·g − c·v² */
    fallschirm: {
      W: 340, H: 220, ordnung: 1, weg: true,
      links: 'm·v̇ =', traeg: { k: 'm', label: 'Masse m', min: 50, max: 120, step: 5, einheit: ' kg', d: 0 },
      groesse: { sym: 'v', name: 'Fallgeschwindigkeit', einheit: 'm/s', d: 1 },
      zeit: { einheit: 's', ende: 30, raffer: 1 },
      p: { m: 80, c: 0.25 }, start: { y: 0 },
      terme: [
        { id: 'gewicht', formel: '+m·g', farbe: C.w, wert: (z, p) => p.m * G_ERDE, regler: null },
        { id: 'luft', formel: '−c·v²', farbe: C.bad, wert: (z, p) => -p.c * z.y * Math.abs(z.y), regler: { k: 'c', label: 'Luftbeiwert c', min: 0.1, max: 40, step: 0.05, einheit: ' kg/m', d: 2 } }
      ],
      bilanzEinheit: 'N',
      presets: [{ label: 'Absprung, Schirm zu', y: 0, p: { c: 0.25 } }, { label: 'Schirm auf bei vollem Tempo', p: { c: 30 } }, { label: 'Schirm von Anfang an', y: 0, p: { c: 30 } }],
      ruhe: (p, on) => (on.luft ? (on.gewicht ? Math.sqrt(p.m * G_ERDE / p.c) : 0) : null),
      szene(ctx) {
        const { p, werte } = ctx, x = 120, y = 110, K = 0.09;
        let s = '';
        for (let i = 0; i < 6; i++) { const cy = ((i * 47 - ctx.weg * 3) % 260 + 260) % 260 - 20; s += `<ellipse cx="${40 + (i * 97) % 280}" cy="${cy.toFixed(1)}" rx="26" ry="9" fill="${C.dim}" fill-opacity=".5"/>`; }
        const offen = p.c > 5;
        if (offen) s += `<path d="M${x - 46},${y - 50} Q${x},${y - 92} ${x + 46},${y - 50} Z" fill="${C.b}" fill-opacity=".7"/>` + line(x - 46, y - 50, x - 6, y - 12, C.muted, 1) + line(x + 46, y - 50, x + 6, y - 12, C.muted, 1);
        s += circ(x, y - 16, 7, C.text) + rect(x - 7, y - 9, 14, 26, C.a, 'none', 0.9, 4);
        if (ctx.on.gewicht) s += arrow(x, y + 4, x, y + 4 + kap(werte.gewicht, K, 95), C.w, bw(ctx, 'gewicht', 3.5), 'm·g', '', op(ctx, 'gewicht'));
        if (ctx.on.luft && Math.abs(werte.luft) > 2) s += arrow(x + 22, y + 4, x + 22, y + 4 + kap(werte.luft, K, 95), C.bad, bw(ctx, 'luft', 3.5), 'c·v²', '', op(ctx, 'luft'));
        if (Math.abs(ctx.summe) > 2) s += arrow(x - 26, y + 4, x - 26, y + 4 + kap(ctx.summe, K, 95), C.g, 2, 'Σ', '5 4', ctx.fokus ? 0.4 : 1);
        else s += txt(x - 30, y + 8, 'Σ = 0', C.g, 11, 'end');
        s += txt(230, 30, `${n(ctx.y, 1)} m/s`, C.a, 16, 'middle', 700) + txt(230, 48, `= ${n(ctx.y * 3.6, 0)} km/h`, C.muted, 11, 'middle', 500);
        return s;
      },
      info: (ctx) => {
        const p = ctx.p, vinf = Math.sqrt(p.m * G_ERDE / p.c);
        return `Gewicht <b style="color:${C.w}">${n(p.m * G_ERDE, 0)} N</b> nach unten, Luft <b style="color:${C.bad}">c·v² = ${n(-(ctx.werte.luft || 0), 0)} N</b> nach oben. Rest <b style="color:${C.g}">${vz(ctx.summe, 0)} N</b>.<br>
          Endtempo, wenn Luft = Gewicht: <b>v∞ = √(m·g/c) = ${n(vinf, 1)} m/s</b> (${n(vinf * 3.6, 0)} km/h). Doppeltes Tempo heißt vierfache Luftkraft.`;
      }
    }
  };

  /* ---------- Rechnen ---------- */
  function ableitung(M, p, on, z, t) {
    let sum = 0; const werte = {};
    for (const term of M.terme) { const w = on[term.id] && !term.nurRegler ? term.wert(z, p, t) : 0; werte[term.id] = w; sum += w; }
    const T = M.traeg ? p[M.traeg.k] * (M.traeg.skala || 1) : 1;
    return { werte, sum, T, dy: M.ordnung === 2 ? z.v : sum / T, dv: M.ordnung === 2 ? sum / T : 0 };
  }
  function rk4(M, p, on, s, h) {
    const f = (y, v, t) => { const a = ableitung(M, p, on, { y, v }, t); return [a.dy, a.dv]; };
    const [k1y, k1v] = f(s.y, s.v, s.t);
    const [k2y, k2v] = f(s.y + h / 2 * k1y, s.v + h / 2 * k1v, s.t + h / 2);
    const [k3y, k3v] = f(s.y + h / 2 * k2y, s.v + h / 2 * k2v, s.t + h / 2);
    const [k4y, k4v] = f(s.y + h * k3y, s.v + h * k3v, s.t + h);
    const y0 = s.y;
    s.y += h / 6 * (k1y + 2 * k2y + 2 * k3y + k4y);
    s.v += h / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
    s.weg += h * (y0 + s.y) / 2;
    s.t += h;
  }

  /* ---------- Verlauf und Richtungsfeld ---------- */
  const PAD = { l: 34, r: 8, t: 12, b: 18 };
  function bereichY(ctx, M) {
    const werte = [0, ctx.y, ...ctx.hist.map(q => q[1]), ...ctx.geist.map(q => q[1])];
    if (typeof ctx.ruheWert === 'number') werte.push(ctx.ruheWert);
    if (M.yFix) return M.yFix;
    let lo = Math.min(...werte), hi = Math.max(...werte);
    if (hi - lo < 1e-6) hi = lo + 1;
    const pad = (hi - lo) * 0.08;
    return [lo < 0 ? lo - pad : 0, hi + pad];
  }
  function feldY(M, ctx, v, H) { const [lo, hi] = M === MODELLE.wachstum ? [0, 110] : bereichY(ctx, M); return H - PAD.b - (v - lo) / (hi - lo) * (H - PAD.t - PAD.b); }
  function feldBild(ctx, M, W, H, mitGriff) {
    const zeit = M.zeit, tsk = zeit.skala || 1;
    const [lo, hi] = M === MODELLE.wachstum ? [0, 110] : bereichY(ctx, M);
    const X = t => PAD.l + t / zeit.ende * (W - PAD.l - PAD.r), Y = v => H - PAD.b - (v - lo) / (hi - lo) * (H - PAD.t - PAD.b);
    let s = line(PAD.l, H - PAD.b, W - PAD.r, H - PAD.b, C.axis, 1) + line(PAD.l, PAD.t, PAD.l, H - PAD.b, C.axis, 1);
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const v = lo + (hi - lo) * i / ticks, t = zeit.ende * i / ticks;
      s += line(PAD.l, Y(v), W - PAD.r, Y(v), C.grid, 1) + txt(PAD.l - 4, Y(v) + 3, n(v, Math.abs(hi - lo) < 5 ? 1 : 0), C.muted, 9, 'end', 500);
      s += txt(X(t), H - 4, `${n(t / tsk, 0)}${i === ticks ? ' ' + zeit.einheit : ''}`, C.muted, 9, i === 0 ? 'start' : i === ticks ? 'end' : 'middle', 500);
    }
    // Richtungsfeld (nur Ordnung 1): an jedem Punkt die Steigung als Pfeilchen
    if (M.feld && M.ordnung === 1) {
      for (let i = 0; i < 13; i++) for (let j = 0; j < 8; j++) {
        const t = zeit.ende * (i + 0.5) / 13, v = lo + (hi - lo) * (j + 0.5) / 8;
        const a = ableitung(M, ctx.p, ctx.on, { y: v, v: 0 }, t);
        const dxs = (W - PAD.l - PAD.r) / zeit.ende, dys = (H - PAD.t - PAD.b) / (hi - lo);
        let ux = dxs, uy = -a.dy * dys; const L = Math.hypot(ux, uy); ux /= L; uy /= L;
        s += arrow(X(t) - ux * 5, Y(v) - uy * 5, X(t) + ux * 6, Y(v) + uy * 6, C.muted, 1, '', '', 0.45);
      }
    }
    const r = ctx.ruheWert;
    if (typeof r === 'number' && r >= lo && r <= hi) s += line(PAD.l, Y(r), W - PAD.r, Y(r), C.w, 1.2, '5 4') + txt(W - PAD.r - 2, Y(r) - 4, `Ruhe ${n(r, M.groesse.d)}`, C.w, 9, 'end', 500);
    if (ctx.geist.length) s += path(ctx.geist.map(q => [X(q[0]), Y(q[1])]), C.muted, 1.5, '4 3', 0.7);
    s += path(ctx.hist.map(q => [X(q[0]), Y(q[1])]), C.a, 2.5);
    for (const q of ctx.zeitlupe) s += circ(X(q[0]), Y(q[1]), 3, C.pink);
    s += circ(X(Math.min(ctx.t, zeit.ende)), Y(ctx.y), 4.5, C.a, '#0b1220', 1, 1.5);
    return s;
  }
  function bilanzBild(ctx, M, W) {
    const terme = M.terme.filter(t => !t.nurRegler), sk = M.bilanzSkala || 1, d = M.bilanzD ?? 2;
    const rows = terme.map(t => ({ id: t.id, label: t.formel, c: t.farbe, v: ctx.on[t.id] ? ctx.werte[t.id] * sk : 0, aus: !ctx.on[t.id] }));
    rows.push({ id: 'summe', label: 'Σ', c: C.w, v: ctx.summe * sk });
    const max = Math.max(1e-9, ...rows.map(r => Math.abs(r.v))), mid = 250, half = 84, rh = 26;
    const H = rows.length * rh + 30;
    let s = line(mid, 4, mid, rows.length * rh + 2, C.axis, 1);
    rows.forEach((r, i) => {
      const y = 6 + i * rh, w = r.v / max * half;
      if (r.id === 'summe') s += line(10, y - 2, W - 10, y - 2, C.dim, 1);
      s += txt(8, y + 14, r.label, r.c, 11, 'start') + rect(Math.min(mid, mid + w), y + 3, Math.abs(w), 14, r.c, 'none', (!ctx.fokus || ctx.fokus === r.id || r.id === 'summe') ? 0.85 : 0.3, 2);
      s += txt(152, y + 14, r.aus ? 'weggelassen' : `${vz(r.v, d)} ${M.bilanzEinheit}`, r.aus ? C.muted : C.text, 10, 'end', 500);
    });
    const traeg = M.traeg ? M.links.split('·')[0] : '';
    const y = rows.length * rh + 22;
    s += txt(8, y, `Änderung ${M.groesse.sym}̇ = Σ${traeg ? ' / ' + traeg : ''} = ${vz(ctx.dy * (M.zeit.skala || 1), 3)} ${M.groesse.einheit} pro ${M.zeit.einheit}`, C.text, 11, 'start');
    return { svg: s, H };
  }

  /* ---------- Einbauen ---------- */
  function mount(el, e, ref, titel) {
    const M = MODELLE[e.dgl];
    if (!M) { el.innerHTML = `<p class="muted small">Gleichung „${esc(e.dgl)}“ gibt es in dieser App-Version noch nicht.</p>`; return; }
    const texte = e.terme || {};
    const p = Object.assign({}, M.p, e.p || {});
    const on = Object.fromEntries(M.terme.map(t => [t.id, true]));
    const s = { t: 0, y: M.start.y, v: M.start.v || 0, weg: 0 };
    let hist = [[0, s.y]], geist = [], zeitlupe = [], fokus = null, ansicht = 'verlauf', laeuft = false, lupe = false, lupeDt = M.zeit.ende / 12, rechnung = null;

    const chip = t => `<button type="button" class="dgl-term" data-t="${t.id}" style="--c:${t.farbe}">${esc(t.formel)}</button>`;
    const sichtbar = M.terme.filter(t => !t.nurRegler);
    el.innerHTML = `<div class="dgl-gl" role="group" aria-label="Gleichung zum Antippen">
        <button type="button" class="dgl-term dgl-links" data-t="_links" style="--c:${C.text}">${esc(M.links)}</button>${sichtbar.map(chip).join('')}</div>
      <p class="small muted dgl-hinweis">Tipp ein Glied an: Was bedeutet es, was passiert ohne es?</p>
      <div class="dgl-karte" hidden></div>
      <div class="lab-draw"></div>
      <div class="dgl-knoepfe"><button type="button" class="tab on" data-a="lauf">▶ Start</button><button type="button" class="tab" data-a="neu">↺ Neu</button><button type="button" class="tab" data-a="lupe">🔍 Zeitlupe</button></div>
      <div class="dgl-lupe" hidden><label class="dgl-lupe-dt"><span>Schrittweite Δt</span><output></output><input type="range" min="${M.zeit.ende / 80}" max="${M.zeit.ende / 4}" step="${M.zeit.ende / 160}" value="${lupeDt}"></label>
        <button type="button" class="btn primary" data-a="schritt">Einen Schritt rechnen</button><div class="dgl-rechnung small"></div></div>
      <div class="lab-neben dgl-neben"><div class="dgl-reiter"><button type="button" class="tab on" data-v="verlauf">Verlauf</button><button type="button" class="tab" data-v="bilanz">Bilanz der Glieder</button></div><div class="dgl-bild"></div></div>
      <div class="lab-status"></div><div class="fig-info"></div>
      ${M.presets ? `<div class="fig-presets">${M.presets.map((q, i) => `<button type="button" data-p="${i}">${esc(q.label)}</button>`).join('')}</div>` : ''}`;
    if (ref) el.dataset.hfRef = ref;
    if (typeof Hilfreich !== 'undefined') Hilfreich.anBild(el, { titel: titel || 'Spielfeld' });
    const $ = q => el.querySelector(q);
    const $d = $('.lab-draw'), $b = $('.dgl-bild'), $s = $('.lab-status'), $i = $('.fig-info'), $k = $('.dgl-karte'), $lauf = $('[data-a="lauf"]');
    const $lupe = $('.dgl-lupe'), $dt = $lupe.querySelector('input'), $dto = $lupe.querySelector('output'), $re = $('.dgl-rechnung');

    let aktiv = null;
    const ctx = () => {
      const a = ableitung(M, p, on, { y: s.y, v: s.v }, s.t), r = M.ruhe(p, on);
      return { y: s.y, v: s.v, t: s.t, weg: s.weg, p, on, fokus, werte: a.werte, summe: a.sum, dy: a.dy, hist, geist, zeitlupe, ruheWert: r,
        neuStart: y0 => { neu(); s.y = y0; hist = [[0, y0]]; },
        setze: y => { s.y = y; hist.push([s.t, y]); zeitlupe = []; } };
    };
    function karte() {
      if (!fokus) { $k.hidden = true; return; }
      const regler = [];
      let kopf = '', text = '', schalter = '';
      if (fokus === '_links') {
        const tx = texte._links || {};
        kopf = tx.titel || 'Linke Seite: die Änderung';
        text = tx.text || '';
        if (M.traeg) regler.push(M.traeg);
      } else {
        const t = M.terme.find(q => q.id === fokus), tx = texte[fokus] || {};
        kopf = `<span style="color:${t.farbe}">${esc(t.formel)}</span> · ${esc(tx.titel || '')}`;
        text = tx.text || '';
        if (t.regler) regler.push(t.regler);
        for (const q of M.terme) if (q.nurRegler && (tx.regler || []).includes(q.regler.k)) regler.push(q.regler);
        schalter = `<label class="dgl-weg"><input type="checkbox" data-weg ${on[fokus] ? '' : 'checked'}> Glied weglassen</label>`;
      }
      const chipF = (texte[fokus] || {}).formel && typeof Formeln !== 'undefined' && Formeln.get(texte[fokus].formel) ? Formeln.chip(texte[fokus].formel) : '';
      $k.hidden = false;
      $k.innerHTML = `<div class="dgl-karte-kopf"><b>${kopf}</b><button type="button" class="link small" data-zu>schließen</button></div>
        ${text ? `<div class="small">${typeof md === 'function' ? md(text) : esc(text)}</div>` : ''}
        ${chipF ? `<div class="lab-chips">${chipF}</div>` : ''}
        ${regler.length ? `<div class="fig-ctrl">${regler.map(c => `<label><span>${esc(c.label)}</span><output data-o="${c.k}"></output><input type="range" data-k="${c.k}" min="${c.min}" max="${c.max}" step="${c.step}" value="${p[c.k]}"></label>`).join('')}</div>` : ''}
        ${schalter}`;
      $k.querySelector('[data-zu]').addEventListener('click', () => { fokus = null; karte(); zeichne(); });
      $k.querySelectorAll('input[type=range]').forEach(inp => inp.addEventListener('input', () => { p[inp.dataset.k] = +inp.value; zeitlupe = []; zeichne(); }));
      const w = $k.querySelector('[data-weg]');
      if (w) w.addEventListener('change', () => { on[fokus] = !w.checked; zeitlupe = []; zeichne(); });
    }
    function zeichne() {
      const c = ctx();
      const griffe = M.griffe ? M.griffe(c) : [];
      const gs = griffe.map(g => `<g class="lab-griff${aktiv && aktiv.k === g.k ? ' an' : ''}">${circ(g.x, g.y, 17, C.a, 'none', 0.14)}${circ(g.x, g.y, 7, '#0b1220', C.a, 1, 2.5)}</g>`).join('');
      $d.innerHTML = `<svg viewBox="0 0 ${M.W} ${M.H}" class="fig-svg lab-svg" xmlns="http://www.w3.org/2000/svg">${M.szene(c)}${gs}</svg>`;
      if (ansicht === 'verlauf' && M.szeneIstFeld) ansicht = 'bilanz';
      $('[data-v="verlauf"]').hidden = !!M.szeneIstFeld;
      el.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === ansicht));
      if (ansicht === 'verlauf') $b.innerHTML = `<svg viewBox="0 0 340 170" xmlns="http://www.w3.org/2000/svg">${feldBild(c, M, 340, 170)}</svg>`;
      else { const bb = bilanzBild(c, M, 340); $b.innerHTML = `<svg viewBox="0 0 340 ${bb.H}" xmlns="http://www.w3.org/2000/svg">${bb.svg}</svg>`; }
      // Chips: weggelassene durchgestrichen, Fokus hervorgehoben
      el.querySelectorAll('.dgl-term').forEach(b => { b.classList.toggle('aus', b.dataset.t !== '_links' && !on[b.dataset.t]); b.classList.toggle('fokus', b.dataset.t === fokus); });
      $k.querySelectorAll('[data-o]').forEach(o => { const k = o.dataset.o, def = [M.traeg, ...M.terme.map(t => t.regler)].find(r => r && r.k === k); o.textContent = n(p[k], def.d ?? 1) + (def.einheit || ''); });
      $k.querySelectorAll('input[type=range]').forEach(inp => { if (document.activeElement !== inp) inp.value = p[inp.dataset.k]; });
      // Status
      const r = c.ruheWert;
      let st;
      if (r === null) st = { art: 'warn', text: 'Hier gibt es keine Ruhe: Nichts arbeitet gegen die Änderung, der Wert läuft immer weiter.' };
      else if (r === 'jede') st = { art: 'warn', text: Math.abs(c.dy) < 1e-9 ? 'Nichts ändert sich: Jeder Wert bleibt, wo er ist.' : 'Es ändert sich gleichmäßig weiter.' };
      else if (Math.abs(s.y - r) <= Math.max(0.01 * Math.abs(r), 1e-3 * (Math.abs(r) + 1))) st = { art: 'ok', text: `Eingependelt bei ${n(r, M.groesse.d)} ${M.groesse.einheit}: Die Glieder heben sich auf, die Summe ist null.` };
      else st = { art: '', text: `${s.y < r ? 'Steigt' : 'Fällt'} Richtung ${n(r, M.groesse.d)} ${M.groesse.einheit}. Je näher, desto kleiner die Summe, desto langsamer.` };
      $s.className = `lab-status ${st.art}`; $s.textContent = st.text;
      $i.innerHTML = M.info ? M.info.call(M, c) : '';
      $dto.textContent = `${n(lupeDt / (M.zeit.skala || 1), 2)} ${M.zeit.einheit}`;
      $re.innerHTML = rechnung || '<span class="muted">Jeder Schritt: Glieder ausrechnen, addieren, durch die Trägheit teilen, mal Δt dazuzählen. Genau so rechnet jede Simulation, nur mit viel kleineren Schritten.</span>';
      $lauf.textContent = laeuft ? '⏸ Pause' : s.t >= M.zeit.ende ? '▶ Weiter' : '▶ Start';
    }
    function neu() {
      if (hist.length > 2) geist = hist;
      s.t = 0; s.y = M.start.y; s.v = M.start.v || 0; s.weg = 0; hist = [[0, s.y]]; zeitlupe = []; rechnung = null;
    }
    function schritt() {
      const c = ctx(), h = lupeDt, tsk = M.zeit.skala || 1, gs = M.groesse, d = gs.d + 1;
      const tr = M.traeg ? M.links.split('·')[0] : '';
      const zeilen = M.terme.filter(t => !t.nurRegler).map(t => `<tr><td style="color:${t.farbe}">${esc(t.formel)}</td><td>${on[t.id] ? `${vz(c.werte[t.id] * (M.bilanzSkala || 1), 3)} ${M.bilanzEinheit}` : '<span class="muted">weggelassen</span>'}</td></tr>`).join('');
      const neuY = s.y + h * c.dy;
      if (!isFinite(neuY) || Math.abs(neuY) > 1e6) { rechnung = '<b>Der Schritt ist zu groß:</b> Die Rechnung schießt so weit über das Ziel hinaus, dass sie explodiert. Mach Δt kleiner.'; zeichne(); return; }
      rechnung = `<table class="lab-tab"><tr><th>Glied</th><th>jetzt</th></tr>${zeilen}<tr class="sum"><td>Σ</td><td>${vz(c.summe * (M.bilanzSkala || 1), 3)} ${M.bilanzEinheit}</td></tr></table>
        ${tr ? `Σ / ${esc(tr)} = ` : ''}Änderung <b>${vz(c.dy * tsk, 4)} ${gs.einheit}/${M.zeit.einheit}</b><br>
        ${gs.sym}_neu = ${n(s.y, d)} + ${n(h / tsk, 3)} · (${vz(c.dy * tsk, 4)}) = <b>${n(neuY, d)} ${gs.einheit}</b>`;
      s.weg += h * s.y; s.y = neuY; s.t += h; hist.push([s.t, s.y]); zeitlupe.push([s.t, s.y]);
      zeichne();
    }
    /* Laufen */
    let zuletzt = 0;
    function tick(now) {
      if (!el.isConnected) { laeuft = false; return; }
      if (!laeuft) return;
      const dt = Math.min(0.05, (now - zuletzt) / 1000); zuletzt = now;
      let rest = dt * M.zeit.raffer;
      const h = M.zeit.ende / 1500;
      while (rest > 1e-12 && s.t < M.zeit.ende) { const hh = Math.min(h, rest); rk4(M, p, on, s, hh); rest -= hh; }
      hist.push([s.t, s.y]);
      if (hist.length > 1600) hist = hist.filter((q, i) => i % 2 === 0 || i === hist.length - 1);
      if (s.t >= M.zeit.ende) laeuft = false;
      zeichne();
      if (laeuft) requestAnimationFrame(tick);
    }
    function start() { if (laeuft) return; if (s.t >= M.zeit.ende) { neu(); } laeuft = true; zuletzt = performance.now(); zeitlupe = []; rechnung = null; requestAnimationFrame(tick); }
    function stop() { laeuft = false; zeichne(); }

    el.querySelectorAll('.dgl-term').forEach(b => b.addEventListener('click', () => { fokus = fokus === b.dataset.t ? null : b.dataset.t; karte(); zeichne(); }));
    $lauf.addEventListener('click', () => { laeuft ? stop() : start(); });
    $('[data-a="neu"]').addEventListener('click', () => { laeuft = false; neu(); zeichne(); });
    $('[data-a="lupe"]').addEventListener('click', e2 => { lupe = !lupe; e2.currentTarget.classList.toggle('on', lupe); $lupe.hidden = !lupe; if (lupe) { laeuft = false; ansicht = M.szeneIstFeld ? ansicht : 'verlauf'; } zeichne(); });
    $('[data-a="schritt"]').addEventListener('click', () => { if (s.t < M.zeit.ende - 1e-9) schritt(); });
    $dt.addEventListener('input', () => { lupeDt = +$dt.value; zeichne(); });
    el.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => { ansicht = b.dataset.v; zeichne(); }));
    el.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => {
      const q = M.presets[+b.dataset.p];
      if (q.p) Object.assign(p, q.p);
      if (q.on) Object.assign(on, q.on);
      if (q.y !== undefined) { laeuft = false; neu(); s.y = q.y; hist = [[0, q.y]]; }
      karte(); zeichne(); start();
    }));
    /* Ziehen */
    const punkt = ev => {
      const svgEl = $d.querySelector('svg'), m = svgEl && svgEl.getScreenCTM();
      if (!m) return null;
      const pt = svgEl.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
      const q = pt.matrixTransform(m.inverse()); return [q.x, q.y];
    };
    $d.addEventListener('pointerdown', ev => {
      if (!M.griffe) return;
      const pt = punkt(ev); if (!pt) return;
      let best = null, bd = 34;
      for (const g of M.griffe(ctx())) { const dd = Math.hypot(g.x - pt[0], g.y - pt[1]); if (dd < bd) { bd = dd; best = g; } }
      if (!best && M.szeneIstFeld) best = M.griffe(ctx())[0];
      if (!best) return;
      aktiv = { k: best.k };
      $d.setPointerCapture(ev.pointerId); ev.preventDefault();
      M.ziehe(ctx(), aktiv.k, pt[0], pt[1]); zeichne();
    });
    $d.addEventListener('pointermove', ev => { if (!aktiv) return; const pt = punkt(ev); if (!pt) return; M.ziehe(ctx(), aktiv.k, pt[0], pt[1]); zeichne(); });
    const los = () => { if (aktiv) { aktiv = null; if (M.szeneIstFeld) start(); zeichne(); } };
    $d.addEventListener('pointerup', los); $d.addEventListener('pointercancel', los);
    zeichne();
  }

  return { mount, modelle: Object.keys(MODELLE) };
})();
