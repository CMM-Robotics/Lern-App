/* RoboLernen – Entdecker-Labor: Experimente zum Anfassen, erst raten, dann ausprobieren, dann verstehen.
 * Daten: content/labor.json (Bereiche mit Lernpfad, Einsichten, Experimente).
 * Ansicht: #/labor (Übersicht), #/labor/<bereich> (Lernpfad), #/labor/<bereich>/<experiment>.
 * Simulationen (SIMS) zeichnen SVG ohne Bibliothek. Punkte zum Ziehen (griffe) liefert jede Simulation selbst,
 * das Ziehen, die Regler und die Animation erledigt die Engine.
 * Fortschritt (Tipps, Auflösungen, Aufgaben) steht in store.labor (app.js) und kommt so mit in die Sicherung.
 * Bezüge für Stern und Balken: labor:exp:<id> (Experiment) und labor:sim:<id> (Spielfeld).
 */
'use strict';
const Labor = (() => {
  const C = { a: '#38bdf8', b: '#fb923c', r: '#c084fc', g: '#4ade80', bad: '#f87171', w: '#fbbf24',
    grid: '#1e2b40', axis: '#64748b', text: '#e2e8f0', muted: '#94a3b8', dim: '#334155', holz: '#a16207', seil: '#cbd5e1' };
  const DEG = Math.PI / 180, G_ERDE = 9.81;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const n = (x, d = 1) => (Math.abs(x) < 1e-9 ? 0 : x).toLocaleString('de-DE', { maximumFractionDigits: d });
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const line = (x1, y1, x2, y2, c, w = 1.5, dash) => `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>`;
  const txt = (x, y, s, c = C.text, size = 12, anchor = 'middle', weight = 600) =>
    `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${c}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" font-family="system-ui,sans-serif" paint-order="stroke" stroke="#0b1220" stroke-width="3">${esc(s)}</text>`;
  const poly = (pts, fill, stroke = 'none', op = 1, w = 1.5) => `<polygon points="${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${w}"/>`;
  const circ = (x, y, r, fill, stroke = 'none', op = 1, w = 2) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${w}"/>`;
  const path = (pts, c, w = 2, dash) => pts.length ? `<path d="M${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')}" fill="none" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linejoin="round"/>` : '';
  /* Pfeil in Bildschirmkoordinaten, optional mit Beschriftung an der Spitze. */
  function arrow(x1, y1, x2, y2, c, w = 3, label, dash) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
    if (L < 2) return circ(x1, y1, 2.5, c);
    const hl = Math.min(11, L * 0.45), ux = dx / L, uy = dy / L;
    const bx = x2 - ux * hl, by = y2 - uy * hl;
    let s = line(x1, y1, bx, by, c, w, dash) + poly([[x2, y2], [bx - uy * hl * 0.5, by + ux * hl * 0.5], [bx + uy * hl * 0.5, by - ux * hl * 0.5]], c);
    if (label) s += txt(x2 + ux * 12 + (Math.abs(uy) > 0.7 ? 14 : 0), y2 + uy * 12 + 4, label, c, 12);
    return s;
  }
  /* Kraft in Weltrichtung (y nach oben) als Bildschirmpfeil. */
  const kraft = (x, y, fx, fy, k, c, w, label, dash) => arrow(x, y, x + fx * k, y - fy * k, c, w, label, dash);
  const kasten = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#0f172a" fill-opacity=".85" stroke="${C.dim}"/>`;

  /* ---------- Simulationen ----------
   * Jede: W, H, state, controls (Regler), presets (optional), griffe(st) → [{k, x, y}], ziehe(st, k, x, y),
   * schritt(st, dt) → true, wenn sich etwas bewegt hat (optional), draw(st) → { svg, info, status: { art: 'ok'|'warn'|'bad', text }, neben }.
   * Regel: Im Spielfeld steht nur, was man anfassen kann, und die Pfeile daran. Auswertungen (Kurven, Krafteck, Messwerte)
   * kommen als neben: { titel, W, H, svg } in ein eigenes Feld unter dem Spielfeld, nie über die Zugfläche.
   */
  const SIMS = {
    /* K1: Kiste am Seil. Seilende ziehen, Kraft zerfällt in Vortrieb und Anheben. */
    kiste: {
      W: 340, H: 262,
      state: { px: 180, py: 95, m: 15, mu: 0.5 },
      controls: [{ k: 'm', label: 'Masse der Kiste', min: 5, max: 30, step: 1, unit: ' kg' }, { k: 'mu', label: 'Reibungszahl μ', min: 0.1, max: 1, step: 0.05, d: 2 }],
      presets: { waag: { label: 'Waagerecht 120 N', set: { px: 210, py: 105 } }, schraeg: { label: 'Schräg 27°', set: { px: 203.5, py: 77.8 } }, steil: { label: 'Steil 60°', set: { px: 180, py: 53 } } },
      K: 0.5, // Pixel pro Newton
      A: [150, 105],
      griffe: st => [{ k: 'seil', x: st.px, y: st.py }],
      ziehe(st, k, x, y) { st.px = clamp(x, this.A[0] + 8, 332); st.py = clamp(y, 10, 120); },
      draw(st) {
        const [ax, ay] = this.A, K = this.K, boden = 125;
        const fx = (st.px - ax) / K, fy = (ay - st.py) / K, F = Math.hypot(fx, fy), al = Math.atan2(fy, fx);
        const G = st.m * G_ERDE, N = G - fy, haft = st.mu * Math.max(N, 0);
        const rutscht = N > 0 && fx > haft, hebt = N <= 0;
        const R = hebt ? 0 : Math.min(fx, haft);
        let s = line(0, boden, 340, boden, C.axis, 2);
        for (let x = 6; x < 340; x += 14) s += line(x, boden + 2, x - 8, boden + 10, C.dim, 1);
        const lift = hebt ? 10 : 0;
        s += `<rect x="90" y="${85 - lift}" width="60" height="40" rx="3" fill="${C.holz}" stroke="#713f12" stroke-width="2"/>` + line(90, 105 - lift, 150, 105 - lift, '#713f12', 1) + line(120, 85 - lift, 120, 125 - lift, '#713f12', 1);
        s += line(ax, ay - lift, st.px, st.py, C.seil, 2);
        // Kräfte an der Kiste
        s += kraft(120, 105 - lift, 0, -G, K, C.w, 3, 'G');
        if (!hebt) s += kraft(120, boden, 0, N, K, C.g, 3, 'F_N');
        if (R > 1) s += kraft(96, boden - 3, -R, 0, K, C.bad, 3, 'F_R');
        s += line(ax, ay, ax + fx * K, ay, C.b, 2, '5 4') + line(ax + fx * K, ay, ax + fx * K, ay - fy * K, C.r, 2, '5 4');
        s += txt(ax + fx * K / 2, ay + 14, `F_x ${n(fx, 0)} N`, C.b, 11);
        if (Math.abs(fy) > 8) s += txt(ax + fx * K + 6, ay - fy * K / 2 + 4, `F_y ${n(fy, 0)}`, C.r, 11, 'start');
        s += arrow(ax, ay, st.px, st.py, C.a, 4);
        // Kleine Kurve: Mindestkraft je Winkel F_min(α) = μG / (cos α + μ sin α)
        const bx = 0, by = -12, bw = 340, bh = 120;
        let nb = line(8, by + bh - 8, 332, by + bh - 8, C.axis, 1) + txt(332, by + bh + 6, '80°', C.muted, 9, 'end', 500) + txt(8, by + bh + 6, '0° waagerecht', C.muted, 9, 'start', 500);
        const fmin = a => st.mu * G / (Math.cos(a) + st.mu * Math.sin(a)), f0 = fmin(0), fmax = fmin(80 * DEG);
        const top = Math.max(f0, fmax) * 1.08, X = a => bx + 8 + (a / (80 * DEG)) * (bw - 16), Y = f => by + bh - 8 - (f / top) * (bh - 26);
        const pts = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * 80 * DEG; pts.push([X(a), Y(fmin(a))]); }
        nb += path(pts, C.a, 2);
        const aopt = Math.atan(st.mu);
        nb += line(X(aopt), by + 20, X(aopt), by + bh - 8, C.g, 1, '3 3') + txt(X(aopt), by + bh + 6, `${n(aopt / DEG, 0)}° am leichtesten`, C.g, 9);
        if (al >= 0 && al <= 80 * DEG) nb += circ(X(al), Y(fmin(al)), 5, C.w) + txt(clamp(X(al), 40, 300), Math.max(Y(fmin(al)) - 9, 10), `du: ${n(fmin(al), 0)} N`, C.w, 10);
        const neben = { titel: 'Nötige Kraft je Seilwinkel', W: 340, H: 118, svg: nb };
        const status = hebt ? { art: 'warn', text: 'Die Kiste hebt ab: Das Seil hebt mehr, als sie wiegt.' }
          : rutscht ? { art: 'ok', text: `Die Kiste rutscht: Vortrieb ${n(fx, 0)} N ist größer als die Haftreibung ${n(haft, 0)} N.` }
            : { art: 'bad', text: `Die Kiste bleibt stehen: Die Reibung hält mit ${n(R, 0)} N dagegen, möglich wären bis ${n(haft, 0)} N.` };
        const info = `Seilkraft <b style="color:${C.a}">F = ${n(F, 0)} N</b> unter <b>${n(al / DEG, 0)}°</b>. Vorne <b style="color:${C.b}">F_x = F·cos α = ${n(fx, 0)} N</b>, nach oben <b style="color:${C.r}">F_y = F·sin α = ${n(fy, 0)} N</b>.<br>
          Gewicht <b style="color:${C.w}">G = ${n(G, 0)} N</b>, Andruck <b style="color:${C.g}">F_N = G − F_y = ${n(Math.max(N, 0), 0)} N</b>, Reibung höchstens μ·F_N = <b style="color:${C.bad}">${n(haft, 0)} N</b>.<br>
          <span class="muted">Mindestkraft bei diesem Winkel: ${al >= 0 && al < 89 * DEG ? n(fmin(al), 0) + ' N' : '–'}, am wenigsten bei ${n(aopt / DEG, 0)}° (${n(fmin(aopt), 0)} N).</span>`;
        return { svg: s, info, status, neben };
      }
    },

    /* K2: Zwei Seile tragen eine Last am Ring. Ring und Haken ziehen. */
    zweiseile: {
      W: 340, H: 290,
      state: { lx: 30, ly: 40, rx: 310, ry: 40, kx: 170, ky: 140, G: 50 },
      controls: [{ k: 'G', label: 'Last G', min: 10, max: 100, step: 5, unit: ' N' }],
      presets: { haengt: { label: 'Hängt durch', set: { lx: 30, ly: 40, rx: 310, ry: 40, kx: 170, ky: 170 } }, straff: { label: 'Fast straff', set: { lx: 30, ly: 40, rx: 310, ry: 40, kx: 170, ky: 52 } }, schief: { label: 'Schief', set: { lx: 30, ly: 40, rx: 270, ry: 110, kx: 110, ky: 160 } } },
      K: 1.2,
      griffe: st => [{ k: 'l', x: st.lx, y: st.ly }, { k: 'r', x: st.rx, y: st.ry }, { k: 'ring', x: st.kx, y: st.ky }],
      ziehe(st, k, x, y) {
        if (k === 'l') { st.lx = clamp(x, 10, st.kx - 10); st.ly = clamp(y, 15, st.ky - 6); }
        else if (k === 'r') { st.rx = clamp(x, st.kx + 10, 330); st.ry = clamp(y, 15, st.ky - 6); }
        else { st.kx = clamp(x, 40, 300); st.ky = clamp(y, Math.max(st.ly, st.ry) + 6, 200); st.lx = Math.min(st.lx, st.kx - 10); st.rx = Math.max(st.rx, st.kx + 10); }
      },
      draw(st) {
        const K = this.K;
        const u = (x, y) => { const dx = x - st.kx, dy = st.ky - y, L = Math.hypot(dx, dy); return [dx / L, dy / L]; };
        const u1 = u(st.lx, st.ly), u2 = u(st.rx, st.ry);
        const det = u1[0] * u2[1] - u2[0] * u1[1];
        const T1 = -u2[0] * st.G / det, T2 = u1[0] * st.G / det;
        const b1 = Math.asin(u1[1]) / DEG, b2 = Math.asin(u2[1]) / DEG;
        let s = '';
        for (const [x, y] of [[st.lx, st.ly], [st.rx, st.ry]]) s += `<rect x="${x - 9}" y="${y - 14}" width="18" height="8" rx="2" fill="${C.dim}"/>` + line(x, y - 6, x, y, C.axis, 2);
        s += line(st.lx, st.ly, st.kx, st.ky, C.seil, 2) + line(st.rx, st.ry, st.kx, st.ky, C.seil, 2);
        s += line(st.kx, st.ky, st.kx, st.ky + 34, C.seil, 2) + `<rect x="${st.kx - 14}" y="${st.ky + 34}" width="28" height="22" rx="3" fill="${C.w}" fill-opacity=".3" stroke="${C.w}"/>` + txt(st.kx, st.ky + 50, `${st.G} N`, C.w, 10);
        // Kraftpfeile am Ring, sehr lange Pfeile werden gekappt
        const MAX = 140;
        const pfeil = (T, uu, c, lab) => { const L = Math.abs(T) * K, f = L > MAX ? MAX / L : 1; return arrow(st.kx, st.ky, st.kx + uu[0] * T * K * f, st.ky - uu[1] * T * K * f, c, 3.5, lab + (f < 1 ? ' »' : '')); };
        const ok = T1 >= 0 && T2 >= 0;
        if (ok) {
          // Parallelogramm: Summe der Seilkräfte zeigt nach oben und ist so groß wie G
          const e1 = [st.kx + u1[0] * T1 * K, st.ky - u1[1] * T1 * K], e2 = [st.kx + u2[0] * T2 * K, st.ky - u2[1] * T2 * K];
          if (Math.abs(T1) * K < 260 && Math.abs(T2) * K < 260) s += line(e1[0], e1[1], st.kx, st.ky - st.G * K, C.dim, 1, '4 4') + line(e2[0], e2[1], st.kx, st.ky - st.G * K, C.dim, 1, '4 4');
          s += arrow(st.kx, st.ky, st.kx, st.ky - st.G * K, C.g, 2, '', '4 3');
          s += pfeil(T1, u1, C.a, 'T1') + pfeil(T2, u2, C.b, 'T2');
        }
        s += arrow(st.kx, st.ky, st.kx, st.ky + st.G * K * 0.6, C.w, 3) + circ(st.kx, st.ky, 6, '#0b1220', C.text, 1, 2.5);
        // Krafteck im Feld unter dem Spielfeld: G, dann T1, dann T2 zurück zum Start
        let neben = null;
        if (ok) {
          const bx = 0, by = -14, bw = 340, bh = 130;
          // Welt-Punkte (y nach oben): Start, nach G (unten), nach T1, zurück über T2
          const w = [[0, 0], [0, -st.G], [T1 * u1[0], -st.G + T1 * u1[1]]];
          const xs = w.map(q => q[0]), ys = w.map(q => q[1]);
          const k2 = Math.min((bw - 24) / (Math.max(...xs) - Math.min(...xs) + 1e-9), (bh - 56) / (Math.max(...ys) - Math.min(...ys) + 1e-9), 2.2);
          const mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2;
          const [p0, p1, p2] = w.map(q => [bx + bw / 2 + (q[0] - mx) * k2, by + 18 + (bh - 26) / 2 - (q[1] - my) * k2]);
          const nb = arrow(p0[0], p0[1], p1[0], p1[1], C.w, 2.5, 'G') + arrow(p1[0], p1[1], p2[0], p2[1], C.a, 2.5, 'T1') + arrow(p2[0], p2[1], p0[0], p0[1], C.b, 2.5, 'T2');
          neben = { titel: 'Krafteck: Pfeil an Pfeil', W: 340, H: 120, svg: nb };
        }
        const status = !ok ? { art: 'bad', text: 'Ein Seil müsste drücken. Seile können nur ziehen, der Ring würde zur Seite schwingen.' }
          : (T1 + T2) > 3 * st.G ? { art: 'warn', text: `Achtung: Die Seile ziehen zusammen mit ${n(T1 + T2, 0)} N, das ist ${n((T1 + T2) / st.G, 1)}-mal die Last.` }
            : { art: 'ok', text: 'Gleichgewicht: Die drei Pfeile schließen sich zum Dreieck.' };
        const info = ok ? `Seil links <b style="color:${C.a}">T1 = ${n(T1, 0)} N</b> (${n(b1, 0)}° über waagerecht), Seil rechts <b style="color:${C.b}">T2 = ${n(T2, 0)} N</b> (${n(b2, 0)}°), Last <b style="color:${C.w}">G = ${st.G} N</b>.<br>
          Senkrechte Teile: ${n(T1 * u1[1], 0)} + ${n(T2 * u2[1], 0)} = <b style="color:${C.g}">${n(T1 * u1[1] + T2 * u2[1], 0)} N</b> = G. Waagerechte Teile: ${n(T1 * u1[0], 0)} + ${n(T2 * u2[0], 0)} = 0.`
          : '<span class="muted">Zieh den Ring zwischen die beiden Haken.</span>';
        return { svg: s, info, status, neben };
      }
    },

    /* K3: Drei Kräfte am Ring, Gleichgewicht am geschlossenen Krafteck. Spitzen rasten auf 5 N ein. */
    kraftring: {
      W: 340, H: 290,
      state: { x1: 60, y1: 0, x2: 0, y2: 80, x3: -40, y3: -40 },
      controls: [],
      presets: { gg: { label: 'Gleichgewicht herstellen', fn: st => { st.x3 = -(st.x1 + st.x2); st.y3 = -(st.y1 + st.y2); } }, bsp: { label: '30 N und 40 N', set: { x1: 60, y1: 0, x2: 0, y2: 80, x3: -40, y3: -40 } }, drei: { label: 'Drei gleiche', set: { x1: 80, y1: 0, x2: -40, y2: 70, x3: -40, y3: -70 } } },
      O: [160, 150], K: 2, // 2 px pro Newton, Raster 10 px = 5 N
      griffe(st) { const [ox, oy] = this.O; return [1, 2, 3].map(i => ({ k: i, x: ox + st['x' + i], y: oy - st['y' + i] })); },
      ziehe(st, k, x, y) { const [ox, oy] = this.O; st['x' + k] = clamp(Math.round((x - ox) / 10) * 10, -150, 170); st['y' + k] = clamp(Math.round((oy - y) / 10) * 10, -130, 140); },
      draw(st) {
        const [ox, oy] = this.O, K = this.K, F = [1, 2, 3].map(i => [st['x' + i] / K, st['y' + i] / K]);
        const cols = [C.a, C.b, C.r], Rx = F.reduce((a, f) => a + f[0], 0), Ry = F.reduce((a, f) => a + f[1], 0), R = Math.hypot(Rx, Ry);
        let s = '';
        for (let x = ox % 20; x < 340; x += 20) s += line(x, 0, x, 290, C.grid, 1);
        for (let y = oy % 20; y < 290; y += 20) s += line(0, y, 340, y, C.grid, 1);
        F.forEach((f, i) => { s += kraft(ox, oy, f[0], f[1], K, cols[i], 3.5, `F${i + 1}`); });
        if (R > 0.5) s += kraft(ox, oy, Rx, Ry, K, C.bad, 2.5, 'R', '6 4');
        s += circ(ox, oy, 7, '#0b1220', C.text, 1, 2.5);
        // Krafteck im Feld unter dem Spielfeld, verkleinert
        const bx = 0, bw = 340, bh = 170;
        let nb = '';
        let pts = [[0, 0]]; F.forEach(f => { const p = pts[pts.length - 1]; pts.push([p[0] + f[0], p[1] + f[1]]); });
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        const k2 = Math.min(0.9, (bw - 60) / ((Math.max(...xs) - Math.min(...xs)) * K + 1e-9), (bh - 40) / ((Math.max(...ys) - Math.min(...ys)) * K + 1e-9));
        const cx = bx + bw / 2 - (Math.min(...xs) + Math.max(...xs)) / 2 * K * k2, cy = bh / 2 - 6 + (Math.min(...ys) + Math.max(...ys)) / 2 * K * k2;
        const P = p => [cx + p[0] * K * k2, cy - p[1] * K * k2];
        for (let i = 0; i < 3; i++) { const a = P(pts[i]), b = P(pts[i + 1]); nb += arrow(a[0], a[1], b[0], b[1], cols[i], 2.5, `F${i + 1}`); }
        const st0 = P(pts[0]), en = P(pts[3]);
        nb += circ(st0[0], st0[1], 3.5, C.text) + txt(st0[0] - 8, st0[1] + 4, 'Start', C.muted, 9, 'end', 500);
        if (R > 0.5) nb += arrow(st0[0], st0[1], en[0], en[1], C.bad, 2, '', '4 3');
        else nb += txt(bx + bw / 2, bh - 4, 'geschlossen ✓', C.g, 12);
        const neben = { titel: 'Krafteck: Pfeil an Pfeil', W: 340, H: bh, svg: nb };
        const status = R < 0.5 ? { art: 'ok', text: 'Gleichgewicht! Die Pfeilkette kommt wieder am Start an, der Ring bleibt stehen.' }
          : { art: 'bad', text: `Rest ${n(R, 1)} N: Der Ring würde in Richtung des roten Pfeils losgehen.` };
        const zeile = (f, i) => `<span style="color:${cols[i]}">F${i + 1} = (${n(f[0], 0)} | ${n(f[1], 0)}) N, Länge ${n(Math.hypot(...f), 1)} N</span>`;
        const info = `${F.map(zeile).join('<br>')}<br>Σx = <b>${n(Rx, 0)} N</b>, Σy = <b>${n(Ry, 0)} N</b> → Rest <b style="color:${R < 0.5 ? C.g : C.bad}">${n(R, 1)} N</b><br><span class="muted">Zwei getrennte Gleichungen: alle x-Teile zusammen null und alle y-Teile zusammen null.</span>`;
        return { svg: s, info, status, neben };
      }
    },

    /* K4: Dieselben Kräfte, gedrehte Achsen. Klotz auf glatter Schräge (30°) am Seil. */
    achsen: {
      W: 340, H: 290,
      state: { th: 0, S: 25 },
      controls: [{ k: 'th', label: 'Drehung der Achsen', min: -90, max: 90, step: 1, unit: '°', d: 0 }, { k: 'S', label: 'Seilkraft S', min: 0, max: 45, step: 1, unit: ' N' }],
      presets: { waag: { label: 'Achsen waagerecht', set: { th: 0 } }, schraeg: { label: 'Achsen entlang der Schräge', set: { th: 30 } }, gg: { label: 'Seil hält (25 N)', set: { S: 25 } } },
      M: [159, 138], K: 1.6, AL: 30,
      griffe(st) { const [mx, my] = this.M; return [{ k: 'achse', x: mx + 110 * Math.cos(st.th * DEG), y: my - 110 * Math.sin(st.th * DEG) }]; },
      ziehe(st, k, x, y) { const [mx, my] = this.M; let a = Math.atan2(my - y, x - mx) / DEG; if (a > 90) a -= 180; if (a < -90) a += 180; st.th = Math.round(clamp(a, -90, 90)); },
      draw(st) {
        const [mx, my] = this.M, K = this.K, al = this.AL * DEG, ca = Math.cos(al), sa = Math.sin(al);
        const Gw = 50, kr = [
          { n: 'G', f: [0, -Gw], c: C.w },
          { n: 'F_N', f: [-sa * Gw * ca, ca * Gw * ca], c: C.g },
          { n: 'S', f: [ca * st.S, sa * st.S], c: C.a }
        ];
        const Rx = kr.reduce((a, q) => a + q.f[0], 0), Ry = kr.reduce((a, q) => a + q.f[1], 0), R = Math.hypot(Rx, Ry);
        const th = st.th * DEG, ex = [Math.cos(th), Math.sin(th)], ey = [-Math.sin(th), Math.cos(th)];
        const comp = f => [f[0] * ex[0] + f[1] * ex[1], f[0] * ey[0] + f[1] * ey[1]];
        let s = '';
        // Schräge und Klotz
        const sy = x => 250 - (x - 10) * Math.tan(al);
        s += poly([[10, 250], [330, 250], [330, sy(330)]], '#1e293b', C.axis);
        const nx = -sa, ny = ca, hb = 22, wb = 26; // Normale (Welt), halbe Breite/Höhe
        const cxw = mx, cyw = my; // Klotzmitte auf dem Bildschirm
        const corner = (u, v) => [cxw + (u * ca + v * nx) * 1, cyw - (u * sa + v * ny) * 1];
        s += poly([corner(-wb, -hb), corner(wb, -hb), corner(wb, hb), corner(-wb, hb)], C.holz, '#713f12', 0.9);
        s += line(cxw + ca * wb, cyw - sa * wb, 330, sy(330) - 22 * ca - 18, C.seil, 1.5, '2 3');
        // Gedrehte Achsen
        s += arrow(mx - 110 * ex[0], my + 110 * ex[1], mx + 110 * ex[0], my - 110 * ex[1], C.axis, 1.5) + txt(mx + 122 * ex[0], my - 122 * ex[1] + 4, 'x', C.muted, 13);
        s += arrow(mx - 90 * ey[0], my + 90 * ey[1], mx + 90 * ey[0], my - 90 * ey[1], C.axis, 1.5) + txt(mx + 102 * ey[0], my - 102 * ey[1] + 4, 'y', C.muted, 13);
        // Komponenten gestrichelt, Kräfte voll
        for (const q of kr) {
          const [a, b] = comp(q.f);
          const p1 = [mx + a * ex[0] * K, my - a * ex[1] * K];
          if (Math.abs(a) > 0.3 && Math.abs(b) > 0.3) s += line(mx, my, p1[0], p1[1], q.c, 1.5, '3 3') + line(p1[0], p1[1], p1[0] + b * ey[0] * K, p1[1] - b * ey[1] * K, q.c, 1.5, '3 3');
        }
        for (const q of kr) if (Math.hypot(...q.f) > 0.3) s += kraft(mx, my, q.f[0], q.f[1], K, q.c, 3, q.n);
        if (R > 0.3) s += kraft(mx, my, Rx, Ry, K, C.bad, 2.5, 'R', '6 4');
        s += circ(mx, my, 3, C.text);
        let nullen = 0;
        const zeilen = kr.map(q => { const [a, b] = comp(q.f); if (Math.abs(a) > 0.05) nullen++; if (Math.abs(b) > 0.05) nullen++; return `<tr><td style="color:${q.c}">${q.n}</td><td>${n(a, 1)}</td><td>${n(b, 1)}</td></tr>`; }).join('');
        const [ra, rb] = comp([Rx, Ry]);
        const info = `<table class="lab-tab"><tr><th></th><th>x</th><th>y</th></tr>${zeilen}<tr class="sum"><td style="color:${C.bad}">Summe</td><td>${n(ra, 1)}</td><td>${n(rb, 1)}</td></tr></table>
          Betrag der Gesamtkraft √(Σx² + Σy²) = <b style="color:${C.bad}">${n(R, 1)} N</b>, bei jeder Achsendrehung gleich. Zahlen ungleich null: <b>${nullen}</b>.<br><span class="muted">Glatte Schräge 30°, Gewicht 50 N. Das Seil zieht entlang der Schräge.</span>`;
        const status = st.th === 30 ? { art: 'ok', text: 'Achsen entlang der Schräge: S und F_N liegen je auf einer Achse, nur G muss zerlegt werden.' }
          : st.th === 0 ? { art: 'warn', text: 'Achsen waagerecht: S und F_N müssen beide zerlegt werden.' }
            : { art: 'warn', text: `Achsen um ${st.th}° gedreht. Die Summe hat andere Zahlen, aber denselben Betrag.` };
        return { svg: s, info, status };
      }
    },

    /* K5: Schiefe Ebene mit Reibung. Rutscht der Klotz, fährt er los. */
    schiefe: {
      W: 340, H: 290,
      state: { al: 20, m: 5, mu: 0.5, s: 0.15, v: 0 },
      controls: [{ k: 'al', label: 'Neigung α', min: 0, max: 60, step: 1, unit: '°', d: 0 }, { k: 'm', label: 'Masse', min: 1, max: 20, step: 1, unit: ' kg' }, { k: 'mu', label: 'Reibungszahl μ', min: 0, max: 1, step: 0.05, d: 2 }],
      presets: { oben: { label: 'Klotz nach oben', set: { s: 0.15, v: 0 } }, grenze: { label: 'Auf die Grenze stellen', fn: st => { st.al = Math.floor(Math.atan(st.mu) / DEG); st.s = 0.15; st.v = 0; } } },
      L: 270, P0: [325, 255],
      griffe(st) { const a = st.al * DEG; return [{ k: 'ecke', x: this.P0[0] - this.L * Math.cos(a), y: this.P0[1] - this.L * Math.sin(a) }]; },
      ziehe(st, k, x, y) { const a = Math.atan2(this.P0[1] - y, this.P0[0] - x) / DEG; st.al = Math.round(clamp(a, 0, 60)); st.v = 0; },
      bewegt(st) { const a = st.al * DEG; return Math.sin(a) > st.mu * Math.cos(a) + 1e-9; },
      schritt(st, dt) {
        if (!this.bewegt(st) || st.s >= 0.86) { if (st.v) { st.v = 0; return true; } return false; }
        const a = st.al * DEG, acc = G_ERDE * (Math.sin(a) - st.mu * Math.cos(a));
        st.v += acc * dt; st.s = Math.min(0.86, st.s + st.v * dt / 2.5); // 2,5 m lange Rampe
        return true;
      },
      draw(st) {
        const a = st.al * DEG, ca = Math.cos(a), sa = Math.sin(a), [px, py] = this.P0, L = this.L;
        const top = [px - L * ca, py - L * sa];
        const G = st.m * G_ERDE, FH = G * sa, FN = G * ca, haft = st.mu * FN, rutscht = this.bewegt(st);
        const FR = rutscht ? haft : FH;
        let s = poly([[top[0], py], [px, py], top], '#1e293b', C.axis) + line(0, py, 340, py, C.axis, 2);
        if (st.al > 2) { const r = 34; s += path([[px - r, py], [px - r * ca, py - r * sa]], C.muted, 1) + txt(px - r - 12, py - 6, `${st.al}°`, C.muted, 11); }
        // Klotz entlang der Rampe: s = 0 oben, 1 unten
        const d = L * (0.08 + st.s * 0.84), bx = top[0] + d * ca, by = top[1] + d * sa;
        const nx = sa, ny = -ca; // Normale nach oben (Bildschirm)
        const hb = 16, wb = 20, cx = bx + nx * hb, cy = by + ny * hb;
        const cor = (u, v) => [cx + u * ca + v * nx, cy + u * sa + v * ny];
        s += poly([cor(-wb, -hb), cor(wb, -hb), cor(wb, hb), cor(-wb, hb)], C.holz, '#713f12', 0.95);
        const Lg = 40 + 4 * st.m, k = Lg / G; // Pfeile wachsen mit der Masse mit
        s += arrow(cx, cy, cx, cy + G * k, C.w, 3, 'G');
        s += line(cx, cy, cx + FH * k * ca, cy + FH * k * sa, C.b, 2, '5 4') + arrow(cx, cy, cx + FH * k * ca, cy + FH * k * sa, C.b, 2.5, 'F_H');
        s += arrow(cx, cy, cx - FN * k * nx, cy - FN * k * ny, C.r, 2.5, '', '5 4');
        s += arrow(bx, by, bx + FN * k * nx, by + FN * k * ny, C.g, 2.5, 'F_N');
        if (FR > 0.5) { const fx = cx - wb * ca * 0 - hb * nx, fy = cy - hb * ny; s += arrow(fx, fy, fx - FR * k * ca, fy - FR * k * sa, C.bad, 2.5, 'F_R'); }
        const grenze = Math.atan(st.mu) / DEG;
        const status = rutscht ? { art: 'ok', text: `Er rutscht: Hangabtrieb ${n(FH, 1)} N > Haftreibung ${n(haft, 1)} N. Beschleunigung ${n(G_ERDE * (sa - st.mu * ca), 2)} m/s².` }
          : { art: 'bad', text: `Er haftet: Die Reibung hält mit ${n(FH, 1)} N dagegen, möglich wären ${n(haft, 1)} N.` };
        const info = `Gewicht <b style="color:${C.w}">G = ${n(G, 1)} N</b>, Hangabtrieb <b style="color:${C.b}">F_H = G·sin α = ${n(FH, 1)} N</b>, Andruck <b style="color:${C.g}">F_N = G·cos α = ${n(FN, 1)} N</b>, Reibung höchstens <b style="color:${C.bad}">μ·F_N = ${n(haft, 1)} N</b>.<br>
          Verhältnis F_H / F_N = tan α = <b>${n(Math.tan(a), 2)}</b>, Rutschgrenze bei <b>α = arctan μ = ${n(grenze, 1)}°</b>.<br><span class="muted">Die Pfeile wachsen mit der Masse alle gleich mit. Das Verhältnis bleibt.</span>`;
        return { svg: s, info, status };
      }
    }
  };

  /* ---------- Simulation einbauen: Regler, Knöpfe, Ziehen, Animation ---------- */
  function mountSim(el, typ, ref, titel) {
    const def = SIMS[typ];
    if (!def) { el.innerHTML = `<p class="muted small">Simulation „${esc(typ)}“ gibt es in dieser App-Version noch nicht.</p>`; return; }
    const st = Object.assign({}, def.state);
    const fmt = c => n(st[c.k], c.d ?? 1) + (c.unit || '');
    el.innerHTML = `<div class="lab-kopf"><span>${def.griffe ? 'Spielfeld · Punkte ziehen' : 'Spielfeld'}</span></div><div class="lab-draw"></div>` +
      `<div class="lab-neben" hidden><div class="lab-neben-titel"></div><div class="lab-neben-bild"></div></div><div class="lab-status"></div><div class="fig-info"></div>` +
      (def.presets ? `<div class="fig-presets">${Object.entries(def.presets).map(([k, p]) => `<button type="button" data-p="${k}">${esc(p.label)}</button>`).join('')}</div>` : '') +
      (def.controls.length ? `<div class="fig-ctrl">${def.controls.map(c => `<label><span>${esc(c.label)}</span><output data-o="${c.k}"></output>
        <input type="range" data-k="${c.k}" min="${c.min}" max="${c.max}" step="${c.step}" value="${st[c.k]}"></label>`).join('')}</div>` : '');
    if (ref) el.dataset.hfRef = ref;
    if (typeof Hilfreich !== 'undefined') Hilfreich.anBild(el, { titel: titel || 'Spielfeld' });
    // Der Hilfreich-Knopf gehört in die Kopfzeile, nicht über die Zugfläche.
    const hk = el.querySelector(':scope > .hf-knopf'); if (hk) el.querySelector('.lab-kopf').appendChild(hk);
    const $d = el.querySelector('.lab-draw'), $s = el.querySelector('.lab-status'), $i = el.querySelector('.fig-info');
    const $n = el.querySelector('.lab-neben'), $nt = $n.querySelector('.lab-neben-titel'), $nb = $n.querySelector('.lab-neben-bild');
    let aktiv = null;
    const redraw = () => {
      const r = def.draw(st);
      const gr = def.griffe ? def.griffe(st) : [];
      const griffe = gr.map(g => `<g class="lab-griff${aktiv && aktiv.k === g.k ? ' an' : ''}">${circ(g.x, g.y, 17, C.a, 'none', 0.14)}${circ(g.x, g.y, 7, '#0b1220', C.a, 1, 2.5)}</g>`).join('');
      $d.innerHTML = `<svg viewBox="0 0 ${def.W} ${def.H}" class="fig-svg lab-svg" xmlns="http://www.w3.org/2000/svg">${r.svg}${griffe}</svg>`;
      $i.innerHTML = r.info || '';
      $n.hidden = !r.neben;
      if (r.neben) { $nt.textContent = r.neben.titel || 'Auswertung'; $nb.innerHTML = `<svg viewBox="0 0 ${r.neben.W} ${r.neben.H}" class="fig-svg" xmlns="http://www.w3.org/2000/svg">${r.neben.svg}</svg>`; }
      $s.className = `lab-status ${r.status ? r.status.art : ''}`;
      $s.textContent = r.status ? r.status.text : '';
      for (const c of def.controls) { el.querySelector(`[data-o="${c.k}"]`).textContent = fmt(c); el.querySelector(`[data-k="${c.k}"]`).value = st[c.k]; }
    };
    /* Bildschirm → SVG-Koordinaten über die aktuelle Transformationsmatrix. */
    const punkt = e => {
      const svgEl = $d.querySelector('svg'), m = svgEl && svgEl.getScreenCTM();
      if (!m) return null;
      const p = svgEl.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      const q = p.matrixTransform(m.inverse());
      return [q.x, q.y];
    };
    $d.addEventListener('pointerdown', e => {
      if (!def.griffe) return;
      const p = punkt(e); if (!p) return;
      let best = null, bd = 34;
      for (const g of def.griffe(st)) { const dd = Math.hypot(g.x - p[0], g.y - p[1]); if (dd < bd) { bd = dd; best = g; } }
      if (!best) return;
      aktiv = { k: best.k, dx: best.x - p[0], dy: best.y - p[1] };
      $d.setPointerCapture(e.pointerId);
      e.preventDefault();
      redraw();
    });
    $d.addEventListener('pointermove', e => {
      if (!aktiv) return;
      const p = punkt(e); if (!p) return;
      def.ziehe(st, aktiv.k, p[0] + aktiv.dx, p[1] + aktiv.dy);
      redraw(); starte();
    });
    const los = () => { if (aktiv) { aktiv = null; redraw(); } };
    $d.addEventListener('pointerup', los);
    $d.addEventListener('pointercancel', los);
    el.querySelectorAll('input[type=range]').forEach(inp => inp.addEventListener('input', () => { st[inp.dataset.k] = +inp.value; if ('v' in st) st.v = 0; redraw(); starte(); }));
    el.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => {
      const p = def.presets[b.dataset.p];
      if (p.set) Object.assign(st, p.set);
      if (p.fn) p.fn(st);
      redraw(); starte();
    }));
    /* Animation nur, solange sich etwas bewegt. */
    let laeuft = false, zuletzt = 0;
    function starte() {
      if (!def.schritt || laeuft) return;
      laeuft = true; zuletzt = performance.now();
      const tick = now => {
        if (!el.isConnected) { laeuft = false; return; }
        const dt = Math.min(0.05, (now - zuletzt) / 1000); zuletzt = now;
        if (def.schritt(st, dt)) { redraw(); requestAnimationFrame(tick); } else laeuft = false;
      };
      requestAnimationFrame(tick);
    }
    redraw(); starte();
  }

  /* ---------- Daten und Fortschritt ---------- */
  let daten = { bereiche: [], einsichten: [], experimente: [] };
  let geladen = false;
  async function laden() {
    if (geladen) return;
    const r = await fetch('content/labor.json');
    if (!r.ok) throw new Error(`content/labor.json: ${r.status}`);
    daten = Object.assign(daten, await r.json());
    geladen = true;
  }
  const exp = id => daten.experimente.find(e => e.id === id);
  const bereich = id => daten.bereiche.find(b => b.id === id);
  const fertigeIds = b => b.stufen.flatMap(s => (s.experimente || []).filter(exp));
  const stand = () => {
    if (typeof store === 'undefined') return { tipp: {}, aufgeloest: {}, aufgabe: {} };
    store.labor = Object.assign({ tipp: {}, aufgeloest: {}, aufgabe: {} }, store.labor);
    return store.labor;
  };
  const speichere = () => { if (typeof save === 'function') save(); };
  const naechstes = b => fertigeIds(b).find(id => !stand().aufgeloest[id]);
  const mdx = t => (typeof md === 'function' ? md(t) : `<p>${esc(t)}</p>`);
  const stern = (e) => (typeof Markieren !== 'undefined'
    ? Markieren.stern(`labor:exp:${e.id}`, { art: 'labor', modul: '', titel: e.titel, text: e.frage, pfad: `#/labor/${e.bereich}/${e.id}` }) : '');

  /* ---------- Ansichten ---------- */
  async function ansicht($view, setHeader, bid, eid) {
    await laden();
    if (bid && eid && exp(eid)) return experiment($view, setHeader, exp(eid));
    if (bid && bereich(bid)) return pfad($view, setHeader, bereich(bid));
    return uebersicht($view, setHeader);
  }

  function uebersicht($view, setHeader) {
    setHeader('Entdecker-Labor', '#/');
    const karten = daten.bereiche.map(b => {
      const ids = fertigeIds(b), done = ids.filter(id => stand().aufgeloest[id]).length, nx = naechstes(b);
      const alle = b.stufen.reduce((a, s) => a + (s.experimente || []).length + (s.geplant || []).length, 0);
      return `<div class="katcard lab-bereich" data-go="#/labor/${esc(b.id)}"><div class="kat-ic">${esc(b.icon)}</div>
        <div class="kc-body"><h3>${esc(b.name)}</h3><p class="muted small">${esc(b.text)}</p>
        <div class="kc-meta muted small">${ids.length ? `${done} von ${ids.length} Experimenten erforscht` : 'Experimente folgen'} · ${alle} geplant</div>
        ${ids.length ? `<div class="bar"><i style="width:${Math.round(100 * done / ids.length)}%"></i></div>` : ''}
        ${nx ? `<div class="lab-weiter small">Weiter bei: <b>${esc(exp(nx).titel)}</b></div>` : ''}</div><span class="kc-go">›</span></div>`;
    }).join('');
    $view.innerHTML = `<div class="hero"><div class="big">🔬 Entdecker-Labor</div>
      <p class="muted small">Jedes Experiment läuft gleich: Erst tippst du, was passieren wird. Dann probierst du es aus und ziehst an Seilen, Kräften und Reglern. Zum Schluss kommt die Erklärung, warum es so ist, und eine kleine Rechenaufgabe.</p></div>
      <div class="katgrid">${karten}</div>`;
  }

  function pfad($view, setHeader, b) {
    setHeader(`Labor: ${b.name}`, '#/labor');
    const nx = naechstes(b);
    const einsichten = b.id === 'kraefte' && daten.einsichten.length ? `<details class="card lab-einsichten"><summary><b>Warum Vektoren so gut funktionieren</b> <span class="muted small">vier Einsichten, der rote Faden</span></summary>
      ${daten.einsichten.map(x => `<div class="lab-einsicht"><span class="lab-nr">${x.nr}</span><div><b>${esc(x.titel)}</b><div class="small muted">${esc(x.text)}</div></div></div>`).join('')}</details>` : '';
    const stufen = b.stufen.map(s => {
      const ids = (s.experimente || []).filter(exp), geplant = !ids.length;
      const knoten = ids.map((id, i) => {
        const e = exp(id), done = stand().aufgeloest[id], auf = stand().aufgabe[id];
        return `<button type="button" class="lab-knoten${done ? ' done' : ''}${id === nx ? ' next' : ''}" data-go="#/labor/${esc(b.id)}/${esc(id)}">
          <span class="lab-nr">${done ? '✓' : i + 1}</span><span class="lab-kt"><b>${esc(e.titel)}</b><span class="small muted">${esc(e.frage)}</span></span>${auf ? '<span class="lab-auf" title="Aufgabe gelöst">🧮</span>' : ''}</button>`;
      }).join('') + (s.geplant || []).map(g => `<div class="lab-knoten geplant"><span class="lab-nr">·</span><span class="lab-kt"><b>${esc(g.titel)}</b></span></div>`).join('');
      return `<section class="lab-stufe${geplant ? ' geplant' : ''}"><div class="lab-stufe-kopf"><span class="lab-stufe-nr">Stufe ${s.nr}</span><h3>${esc(s.name)}</h3>${geplant ? '<span class="lab-bald">kommt bald</span>' : ''}</div>
        <p class="small muted">${esc(s.ziel)}</p><div class="lab-pfad">${knoten}</div></section>`;
    }).join('');
    $view.innerHTML = `${nx ? `<button class="btn primary" data-go="#/labor/${esc(b.id)}/${esc(nx)}">Weiter: ${esc(exp(nx).titel)}</button>` : ''}
      ${einsichten}${stufen}
      <p class="muted small">Die Reihenfolge ist eine Empfehlung, jedes fertige Experiment lässt sich jederzeit öffnen.</p>`;
  }

  function experiment($view, setHeader, e) {
    const b = bereich(e.bereich);
    setHeader(e.titel, `#/labor/${e.bereich}`);
    const ids = b ? fertigeIds(b) : [e.id], i = ids.indexOf(e.id);
    const prev = ids[i - 1], next = ids[i + 1];
    const S = stand();
    const v = e.vorhersage || { optionen: [] };
    const tipp = S.tipp[e.id];
    $view.innerHTML = `<div class="card lab-phaen" data-mk-ref="labor:exp:${esc(e.id)}">${stern(e)}<div class="label">Stufe ${e.stufe} · Experiment ${i + 1}</div>
        <p class="lab-frage">${esc(e.frage)}</p></div>
      <div class="card lab-tipp"><div class="label">1 · Deine Vorhersage</div><p>${esc(v.frage)}</p>
        <div class="lab-optionen">${v.optionen.map((o, k) => `<button type="button" class="lab-opt" data-opt="${k}">${esc(o)}</button>`).join('')}</div>
        <p class="small muted lab-tipp-hinweis"></p></div>
      <div class="card"><div class="label">2 · Ausprobieren</div><p class="small">${esc(e.auftrag)}</p><div class="fig lab-fig"></div></div>
      <div class="card lab-aufl"><div class="label">3 · Warum ist das so?</div><div class="lab-aufl-inhalt"></div></div>
      ${e.aufgabe ? `<div class="card lab-aufgabe"><div class="label">4 · Selbst rechnen</div><p>${esc(e.aufgabe.frage)}</p>
        <div class="lab-eingabe"><input type="text" inputmode="decimal" placeholder="Ergebnis" aria-label="Ergebnis"><span>${esc(e.aufgabe.einheit || '')}</span><button type="button" class="tab on" data-pruefe>Prüfen</button></div>
        <div class="lab-rueck small"></div><button type="button" class="link small" data-loesung>Lösung zeigen</button><div class="lab-loesung" hidden>${mdx(e.aufgabe.loesung)}</div></div>` : ''}
      <div class="lab-nav">${prev ? `<button class="btn" data-go="#/labor/${esc(e.bereich)}/${esc(prev)}">‹ ${esc(exp(prev).titel)}</button>` : '<span></span>'}
        ${next ? `<button class="btn" data-go="#/labor/${esc(e.bereich)}/${esc(next)}">${esc(exp(next).titel)} ›</button>` : `<button class="btn" data-go="#/labor/${esc(e.bereich)}">Zum Lernpfad ›</button>`}</div>`;

    mountSim($view.querySelector('.lab-fig'), e.sim, `labor:sim:${e.id}`, `Spielfeld: ${e.titel}`);

    /* Vorhersage */
    const $opts = $view.querySelectorAll('.lab-opt'), $hin = $view.querySelector('.lab-tipp-hinweis');
    const zeigeTipp = () => {
      const t = S.tipp[e.id], auf = S.aufgeloest[e.id];
      $opts.forEach(btn => {
        const k = +btn.dataset.opt;
        btn.classList.toggle('gewaehlt', k === t);
        btn.classList.toggle('richtig', !!auf && k === v.richtig);
        btn.classList.toggle('falsch', !!auf && k === t && t !== v.richtig);
      });
      $hin.textContent = t === undefined ? 'Tipp eine Antwort an. Es gibt kein Falsch, nur Überraschungen.' : auf ? '' : 'Dein Tipp ist gespeichert. Jetzt ausprobieren, dann auflösen.';
    };
    $opts.forEach(btn => btn.addEventListener('click', () => {
      if (S.aufgeloest[e.id]) return;
      S.tipp[e.id] = +btn.dataset.opt; speichere(); zeigeTipp(); zeigeAufl();
    }));

    /* Auflösung */
    const $aufl = $view.querySelector('.lab-aufl-inhalt');
    const chipsF = (e.formeln || []).filter(id => typeof Formeln !== 'undefined' && Formeln.get(id)).map(id => Formeln.chip(id)).join('');
    const einsicht = (e.einsichten || []).map(nr => daten.einsichten.find(x => x.nr === nr)).filter(Boolean)
      .map(x => `<div class="lab-einsicht"><span class="lab-nr">${x.nr}</span><div><b>${esc(x.titel)}</b><div class="small muted">${esc(x.text)}</div></div></div>`).join('');
    function zeigeAufl() {
      if (!S.aufgeloest[e.id]) {
        const hat = S.tipp[e.id] !== undefined;
        $aufl.innerHTML = `<p class="small muted">${hat ? 'Probier erst ein bisschen aus. Wenn du meinst, du hast es verstanden, löse auf.' : 'Erst tippen, dann ausprobieren, dann auflösen.'}</p>
          <button type="button" class="btn${hat ? ' primary' : ''}" data-aufl>${hat ? 'Auflösen' : 'Ohne Tipp auflösen'}</button>`;
        $aufl.querySelector('[data-aufl]').addEventListener('click', () => {
          S.aufgeloest[e.id] = true; speichere();
          if (typeof markLearnedToday === 'function') markLearnedToday();
          zeigeTipp(); zeigeAufl();
        });
        return;
      }
      const t = S.tipp[e.id];
      const urteil = t === undefined ? '' : t === v.richtig
        ? `<div class="lab-urteil ok">Dein Tipp stimmt: <b>${esc(v.optionen[v.richtig])}</b>.</div>`
        : `<div class="lab-urteil bad">Überraschung! Richtig ist: <b>${esc(v.optionen[v.richtig])}</b>. Genau solche Überraschungen bleiben hängen.</div>`;
      $aufl.innerHTML = `${urteil}${mdx(e.aufloesung)}
        ${einsicht ? `<div class="label">Welche Einsicht steckt drin?</div>${einsicht}` : ''}
        ${chipsF ? `<div class="label">Formeln dazu</div><div class="lab-chips">${chipsF}</div>` : ''}
        ${e.robotik ? `<div class="bezug">${esc(e.robotik)}</div>` : ''}
        ${(e.alltag || []).length ? `<div class="label">Wo siehst du das?</div><ul class="lab-alltag">${e.alltag.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
        <button type="button" class="link small" data-neu>Noch mal raten</button>`;
      $aufl.querySelector('[data-neu]').addEventListener('click', () => { delete S.aufgeloest[e.id]; delete S.tipp[e.id]; speichere(); zeigeTipp(); zeigeAufl(); });
    }
    zeigeTipp(); zeigeAufl();

    /* Rechenaufgabe */
    if (e.aufgabe) {
      const $box = $view.querySelector('.lab-aufgabe'), $in = $box.querySelector('input'), $r = $box.querySelector('.lab-rueck');
      const pruefe = () => {
        const wert = parseFloat(String($in.value).replace(/\s/g, '').replace(',', '.'));
        if (!isFinite(wert)) { $r.className = 'lab-rueck small'; $r.textContent = 'Bitte eine Zahl eingeben, Komma oder Punkt geht beide.'; return; }
        const ok = Math.abs(wert - e.aufgabe.antwort) <= (e.aufgabe.toleranz || 0.01 * Math.abs(e.aufgabe.antwort));
        $r.className = `lab-rueck small ${ok ? 'ok' : 'bad'}`;
        $r.textContent = ok ? `Richtig! ${n(e.aufgabe.antwort, 1)} ${e.aufgabe.einheit || ''}` : 'Noch nicht. Schau dir die Zerlegung im Spielfeld an oder öffne die Lösung.';
        if (ok && !S.aufgabe[e.id]) { S.aufgabe[e.id] = true; speichere(); if (typeof markLearnedToday === 'function') markLearnedToday(); }
      };
      $box.querySelector('[data-pruefe]').addEventListener('click', pruefe);
      $in.addEventListener('keydown', ev => { if (ev.key === 'Enter') pruefe(); });
      $box.querySelector('[data-loesung]').addEventListener('click', () => { $box.querySelector('.lab-loesung').hidden = false; });
      if (S.aufgabe[e.id]) { $r.className = 'lab-rueck small ok'; $r.textContent = 'Schon gelöst ✓'; }
    }
  }

  return { ansicht, laden, sims: Object.keys(SIMS) };
})();
