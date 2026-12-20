/* RoboLernen – Engine „Anschauung“: interaktive Bilder mit Schiebereglern.
 * Module beschreiben ein Bild nur mit Daten, z. B. { "typ": "matrix", "start": "drehung", "text": "…" }.
 * Gezeichnet wird hier im Gerüst (SVG, ohne Bibliothek). Neue Bildtypen = neue Einträge in FIGUREN.
 */
'use strict';
const Anschauung = (() => {
  const C = { a: '#38bdf8', b: '#fb923c', r: '#c084fc', g: '#4ade80', bad: '#f87171', w: '#fbbf24',
    grid: '#1e2b40', axis: '#64748b', text: '#e2e8f0', muted: '#94a3b8', dim: '#334155' };
  const DEG = Math.PI / 180;

  /* ---------- Hilfen ---------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const n = (x, d = 2) => (Math.abs(x) < 1e-9 ? 0 : x).toLocaleString('de-DE', { maximumFractionDigits: d });
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const svg = (W, H, inner) => `<svg viewBox="0 0 ${W} ${H}" class="fig-svg" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
  const line = (x1, y1, x2, y2, c, w = 1.5, dash) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linecap="round"/>`;
  const txt = (x, y, s, c = C.text, size = 13, anchor = 'middle', weight = 600) =>
    `<text x="${x}" y="${y}" fill="${c}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" font-family="system-ui,sans-serif">${esc(s)}</text>`;
  const poly = (pts, fill, stroke = 'none', op = 1, w = 1.5) => `<polygon points="${pts.map(p => p.join(',')).join(' ')}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="${w}"/>`;
  const circ = (x, y, r, fill, stroke = 'none', op = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="2"/>`;
  const path = (pts, c, w = 2.5, dash) => pts.length ? `<path d="M${pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')}" fill="none" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''} stroke-linejoin="round"/>` : '';
  const rect = (x, y, w, h, fill, stroke = 'none', op = 1, rx = 4) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" fill-opacity="${op}" stroke="${stroke}" stroke-width="2"/>`;
  /* Pfeil in Bildschirmkoordinaten. */
  function arrow(x1, y1, x2, y2, c, w = 3) {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
    if (L < 2) return circ(x1, y1, 3, c);
    const hl = Math.min(12, L * 0.45), ux = dx / L, uy = dy / L;
    const bx = x2 - ux * hl, by = y2 - uy * hl;
    return line(x1, y1, bx, by, c, w) + poly([[x2, y2], [bx - uy * hl * 0.5, by + ux * hl * 0.5], [bx + uy * hl * 0.5, by - ux * hl * 0.5]], c);
  }
  /* Koordinatenebene: Weltkoordinaten nach SVG. */
  function plane(W, H, xmin, xmax, ymin, ymax, ox = 0, oy = 0) {
    const sx = W / (xmax - xmin), sy = H / (ymax - ymin);
    const P = { W, H, xmin, xmax, ymin, ymax, X: x => ox + (x - xmin) * sx, Y: y => oy + H - (y - ymin) * sy, sx, sy };
    P.pt = (x, y) => [P.X(x), P.Y(y)];
    P.arrow = (x1, y1, x2, y2, c, w) => arrow(P.X(x1), P.Y(y1), P.X(x2), P.Y(y2), c, w);
    P.line = (x1, y1, x2, y2, c, w, dash) => line(P.X(x1), P.Y(y1), P.X(x2), P.Y(y2), c, w, dash);
    P.grid = (step = 1) => {
      let s = '';
      for (let x = Math.ceil(xmin / step) * step; x <= xmax; x += step) s += line(P.X(x), oy, P.X(x), oy + H, x === 0 ? C.axis : C.grid, x === 0 ? 1.5 : 1);
      for (let y = Math.ceil(ymin / step) * step; y <= ymax; y += step) s += line(ox, P.Y(y), ox + W, P.Y(y), y === 0 ? C.axis : C.grid, y === 0 ? 1.5 : 1);
      return s;
    };
    P.fn = (f, a = xmin, b = xmax, c = C.a, w = 2.5, steps = 160) => {
      const pts = [];
      for (let i = 0; i <= steps; i++) { const x = a + (b - a) * i / steps; pts.push(P.pt(x, clamp(f(x), ymin - 10, ymax + 10))); }
      return path(pts, c, w);
    };
    return P;
  }
  const mat = (a, b, c, d, ca = C.bad, cb = C.g) => `<span class="mat"><span style="color:${ca}">${n(a)}</span><span style="color:${cb}">${n(b)}</span><span style="color:${ca}">${n(c)}</span><span style="color:${cb}">${n(d)}</span></span>`;
  const vec = (x, y, c = C.text) => `<span class="mat vec" style="color:${c}"><span>${n(x)}</span><span>${n(y)}</span></span>`;

  /* ---------- Bildtypen ----------
   * Jeder Typ: state (Startwerte), controls (Regler), presets (Knöpfe, optional), play (Animation, optional), draw(st) → { svg, info }.
   */
  const FIGUREN = {
    /* Skalar → Vektor → Matrix → Tensor */
    tensor: {
      state: { s: 1 },
      controls: [{ k: 's', label: 'Stufe (Anzahl Indizes)', min: 0, max: 3, step: 1 }],
      draw(st) {
        const W = 400, H = 190, names = ['Skalar', 'Vektor', 'Matrix', 'Tensor'], ex = ['Temperatur', 'Fahrbefehl', 'Drehung', 'Farbbild'];
        let s = '';
        const cell = (x, y, w, h, v, col, fs = 11) => rect(x, y, w, h, col, C.text, 0.25, 3) + (v !== '' ? txt(x + w / 2, y + h / 2 + 4, v, C.text, fs) : '');
        for (let i = 0; i < 4; i++) {
          const cx = 50 + i * 100, on = i === st.s, op = on ? 1 : 0.3;
          s += `<g opacity="${op}">`;
          if (on) s += rect(cx - 46, 8, 92, 175, 'none', C.a, 1, 10);
          if (i === 0) s += cell(cx - 18, 62, 36, 36, '21', C.a, 13);
          if (i === 1) ['0,5', '0', '0,2'].forEach((v, j) => { s += cell(cx - 16, 42 + j * 26, 32, 26, v, C.b); });
          if (i === 2) [['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']].forEach((r, j) => r.forEach((v, k) => { s += cell(cx - 36 + k * 24, 44 + j * 24, 24, 24, v, C.r); }));
          if (i === 3) ['#ef4444', '#22c55e', '#3b82f6'].forEach((col, l) => { for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) s += cell(cx - 38 + k * 20 + (2 - l) * 9, 40 + j * 20 + l * 9, 20, 20, '', col); });
          s += txt(cx, 140, names[i], on ? C.a : C.text, 14, 'middle', 700) + txt(cx, 157, `Stufe ${i}`, C.muted, 11) + txt(cx, 173, ex[i], C.muted, 11, 'middle', 400);
          s += '</g>';
        }
        const info = [
          'Eine <b>einzelne Zahl</b>, kein Index nötig. Beispiel: Temperatur 21 °C, Akkuspannung 11,8 V. In Python: <code>t = 21.0</code>.',
          'Eine <b>Liste von Zahlen</b>, ein Index: <code>v[i]</code>. Beispiel: Fahrbefehl <code>cmd_vel</code> = (vₓ; v_y; ω). In numpy: <code>shape (3,)</code>.',
          'Eine <b>Tabelle</b>, zwei Indizes: <code>R[zeile][spalte]</code>. Beispiel: Drehmatrix 3×3, Graustufenbild. In numpy: <code>shape (3, 3)</code>.',
          'Ein <b>Würfel aus Zahlen</b>, drei Indizes: <code>bild[y][x][kanal]</code>. Beispiel: Farbbild 480×640×3 = drei Matrizen (Rot, Grün, Blau) gestapelt. In PyTorch heißt jedes Zahlenfeld Tensor.'
        ][st.s];
        return { svg: svg(W, H, s), info };
      }
    },

    /* Ein Vektor als Pfeil und als Zahlenpaar */
    vektor: {
      state: { x: 3, y: 2 },
      controls: [{ k: 'x', label: 'x (nach rechts)', min: -4, max: 4, step: 0.5 }, { k: 'y', label: 'y (nach oben)', min: -3.5, max: 3.5, step: 0.5 }],
      draw(st) {
        const P = plane(320, 256, -5, 5, -4, 4);
        let s = P.grid();
        s += P.line(0, 0, st.x, 0, C.b, 2.5, '6 4') + P.line(st.x, 0, st.x, st.y, C.r, 2.5, '6 4');
        s += P.arrow(0, 0, st.x, st.y, C.a, 4);
        s += txt(P.X(st.x / 2), P.Y(0) + (st.y >= 0 ? 16 : -8), `x = ${n(st.x)}`, C.b, 12);
        s += txt(P.X(st.x) + (st.x >= 0 ? 8 : -8), P.Y(st.y / 2) + 4, `y = ${n(st.y)}`, C.r, 12, st.x >= 0 ? 'start' : 'end');
        const L = Math.hypot(st.x, st.y), phi = Math.atan2(st.y, st.x) / DEG;
        return { svg: svg(320, 256, s), info: `<b style="color:${C.a}">v</b> = ${vec(st.x, st.y, C.a)} &nbsp; Länge |v| = √(${n(st.x)}² + ${n(st.y)}²) = <b>${n(L)}</b> &nbsp; Richtung φ = <b>${n(phi, 0)}°</b>` };
      }
    },

    /* Vektoren addieren und mit einer Zahl strecken */
    addition: {
      state: { k: 1, bx: 1, by: 2 },
      controls: [{ k: 'k', label: 'Faktor k für a', min: -2, max: 2, step: 0.5 }, { k: 'bx', label: 'b: x', min: -3, max: 3, step: 0.5 }, { k: 'by', label: 'b: y', min: -3, max: 3, step: 0.5 }],
      draw(st) {
        const P = plane(320, 256, -5, 5, -4, 4), ax = 2 * st.k, ay = 1 * st.k, sx = ax + st.bx, sy = ay + st.by;
        let s = P.grid();
        s += P.line(0, 0, st.bx, st.by, C.b, 1.5, '4 4') + P.line(st.bx, st.by, sx, sy, C.a, 1.5, '4 4');
        s += P.arrow(0, 0, ax, ay, C.a, 4) + P.arrow(ax, ay, sx, sy, C.b, 4) + P.arrow(0, 0, sx, sy, C.g, 4);
        return { svg: svg(320, 256, s), info: `<span style="color:${C.a}">k·a</span> = ${n(st.k)}·${vec(2, 1)} = ${vec(ax, ay, C.a)} &nbsp; <span style="color:${C.b}">b</span> = ${vec(st.bx, st.by, C.b)} &nbsp; <span style="color:${C.g}">Summe</span> = ${vec(sx, sy, C.g)}<br><span class="muted">Komponentenweise rechnen: x mit x, y mit y. Bild: erst a laufen, dann b, das grüne ist der direkte Weg.</span>` };
      }
    },

    /* Skalarprodukt: Wie sehr zeigen zwei Pfeile in dieselbe Richtung? */
    skalar: {
      state: { phi: 40 },
      controls: [{ k: 'phi', label: 'Winkel φ zwischen a und b', min: 0, max: 180, step: 5, unit: '°' }],
      draw(st) {
        const P = plane(320, 200, -4, 4, -1, 4), bx = 2.5 * Math.cos(st.phi * DEG), by = 2.5 * Math.sin(st.phi * DEG);
        const dot = 3 * bx, col = Math.abs(dot) < 0.05 ? C.muted : dot > 0 ? C.g : C.bad;
        let s = P.grid();
        s += P.line(0, 0, bx, 0, col, 8) + P.line(bx, by, bx, 0, C.muted, 1.5, '4 4');
        s += P.arrow(0, 0, 3, 0, C.a, 4) + P.arrow(0, 0, bx, by, C.b, 4);
        s += txt(P.X(3), P.Y(0) + 18, 'a', C.a, 14) + txt(P.X(bx) + 8, P.Y(by) - 6, 'b', C.b, 14);
        const word = Math.abs(dot) < 0.05 ? 'senkrecht: Skalarprodukt 0, b hilft a gar nicht' : dot > 0 ? 'gleiche Richtung: positiv' : 'gegeneinander: negativ';
        return { svg: svg(320, 200, s), info: `a·b = |a|·|b|·cos φ = 3 · 2,5 · cos ${st.phi}° = <b style="color:${col}">${n(dot)}</b><br><span class="muted">${word}. Der dicke Balken ist der „Schatten“ von b auf a.</span>` };
      }
    },

    /* Kreuzprodukt: senkrechter Vektor, Länge = Fläche */
    kreuz: {
      state: { phi: 90 },
      controls: [{ k: 'phi', label: 'Winkel φ zwischen a und b', min: 0, max: 180, step: 5, unit: '°' }],
      draw(st) {
        const S = 38, cx = 110, cy = 190;
        const pr = (x, y, z) => [cx + S * (x + y * 0.55), cy - S * (z + y * 0.35)];
        const bx = 2.5 * Math.cos(st.phi * DEG), by = 2.5 * Math.sin(st.phi * DEG), cz = 3 * 2.5 * Math.sin(st.phi * DEG) / 3;
        let s = '';
        s += line(...pr(-1, 0, 0), ...pr(5, 0, 0), C.axis) + line(...pr(0, -1, 0), ...pr(0, 4, 0), C.axis) + line(...pr(0, 0, 0), ...pr(0, 0, 4), C.axis);
        s += poly([pr(0, 0, 0), pr(3, 0, 0), pr(3 + bx, by, 0), pr(bx, by, 0)], C.w, 'none', 0.18);
        s += arrow(...pr(0, 0, 0), ...pr(3, 0, 0), C.a, 4) + arrow(...pr(0, 0, 0), ...pr(bx, by, 0), C.b, 4) + arrow(...pr(0, 0, 0), ...pr(0, 0, cz), C.g, 4);
        s += txt(...pr(3.2, 0, -0.35), 'a', C.a, 14) + txt(...pr(bx * 1.15, by * 1.15, 0.1), 'b', C.b, 14) + txt(pr(0, 0, cz)[0] + 30, pr(0, 0, cz)[1] + 4, 'a × b', C.g, 13);
        const area = 3 * 2.5 * Math.sin(st.phi * DEG);
        return { svg: svg(320, 220, s), info: `|a × b| = |a|·|b|·sin φ = <b style="color:${C.g}">${n(area)}</b> = gelbe Fläche.<br><span class="muted">Steht immer senkrecht auf a und b (Rechte-Hand-Regel: Daumen a, Zeigefinger b, Mittelfinger a×b). Bei 0° und 180° ist es 0.</span>` };
      }
    },

    /* Matrix als Maschine, die die Ebene verformt */
    matrix: {
      state: { a: 1, b: 0, c: 0, d: 1 },
      controls: [{ k: 'a', label: 'a (Spalte 1 oben)', min: -2, max: 2, step: 0.1 }, { k: 'c', label: 'c (Spalte 1 unten)', min: -2, max: 2, step: 0.1 },
        { k: 'b', label: 'b (Spalte 2 oben)', min: -2, max: 2, step: 0.1 }, { k: 'd', label: 'd (Spalte 2 unten)', min: -2, max: 2, step: 0.1 }],
      presets: {
        einheit: { label: 'Nichts tun', set: { a: 1, b: 0, c: 0, d: 1 } },
        drehung: { label: 'Drehen 30°', set: { a: 0.87, b: -0.5, c: 0.5, d: 0.87 } },
        strecken: { label: 'Strecken', set: { a: 1.5, b: 0, c: 0, d: 0.7 } },
        scherung: { label: 'Scheren', set: { a: 1, b: 1, c: 0, d: 1 } },
        spiegeln: { label: 'Spiegeln', set: { a: -1, b: 0, c: 0, d: 1 } },
        platt: { label: 'Plattdrücken', set: { a: 1, b: 2, c: 0.5, d: 1 } }
      },
      draw(st) {
        const P = plane(300, 300, -4, 4, -4, 4), M = (x, y) => [st.a * x + st.b * y, st.c * x + st.d * y];
        let s = P.grid();
        for (let i = -6; i <= 6; i++) {
          s += P.line(...M(i, -8), ...M(i, 8), C.a, 1, null).replace('stroke-width="1"', 'stroke-width="1" stroke-opacity="0.35"');
          s += P.line(...M(-8, i), ...M(8, i), C.a, 1, null).replace('stroke-width="1"', 'stroke-width="1" stroke-opacity="0.35"');
        }
        s += poly([[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => P.pt(...M(x, y))), C.w, 'none', 0.22);
        const F = [[0, 0], [0, 2.2], [1.4, 2.2], [1.4, 1.8], [0.45, 1.8], [0.45, 1.3], [1.1, 1.3], [1.1, 0.9], [0.45, 0.9], [0.45, 0]].map(([x, y]) => [x + 1.6, y + 0.4]);
        s += poly(F.map(p => P.pt(...p)), 'none', C.muted, 1, 1).replace('<polygon', '<polygon stroke-dasharray="3 3"');
        s += poly(F.map(p => P.pt(...M(...p))), C.w, C.w, 0.35, 1.5);
        s += P.arrow(0, 0, st.a, st.c, C.bad, 4) + P.arrow(0, 0, st.b, st.d, C.g, 4);
        const det = st.a * st.d - st.b * st.c;
        const word = Math.abs(det) < 0.02 ? 'det = 0: alles liegt auf einer Linie, Information geht verloren (nicht umkehrbar).'
          : det < 0 ? `det negativ: das Bild ist gespiegelt, Flächen ×${n(Math.abs(det))}.` : `Flächen werden ×${n(det)} so groß.`;
        return { svg: svg(300, 300, s), info: `M = ${mat(st.a, st.b, st.c, st.d)} &nbsp; <span style="color:${C.bad}">Spalte 1</span> = wohin (1; 0) landet, <span style="color:${C.g}">Spalte 2</span> = wohin (0; 1) landet.<br>Determinante ad − bc = <b>${n(det)}</b>. <span class="muted">${word}</span>` };
      }
    },

    /* Zwei Koordinatensysteme: Welt und Roboter (wie tf2 in ROS 2) */
    koordinaten: {
      state: { th: 30, tx: 1.5, ty: 1 },
      controls: [{ k: 'th', label: 'Drehung θ des Roboters', min: -180, max: 180, step: 5, unit: '°' }, { k: 'tx', label: 'Position x', min: 0, max: 5, step: 0.25 }, { k: 'ty', label: 'Position y', min: 0, max: 4, step: 0.25 }],
      draw(st) {
        const P = plane(320, 280, -1, 7, -1, 6), c = Math.cos(st.th * DEG), si = Math.sin(st.th * DEG);
        const R = (x, y) => [c * x - si * y + st.tx, si * x + c * y + st.ty];
        const p = [2, 0.5], W = R(...p);
        let s = P.grid();
        s += P.arrow(0, 0, 1, 0, C.bad, 3) + P.arrow(0, 0, 0, 1, C.g, 3) + txt(P.X(0) - 4, P.Y(0) + 16, 'Welt (map)', C.muted, 11, 'start');
        s += poly([[-0.45, -0.35], [0.45, -0.35], [0.6, 0], [0.45, 0.35], [-0.45, 0.35]].map(q => P.pt(...R(...q))), C.a, C.a, 0.25);
        s += P.arrow(...R(0, 0), ...R(1, 0), C.bad, 3) + P.arrow(...R(0, 0), ...R(0, 1), C.g, 3);
        s += P.line(...R(0, 0), ...W, C.b, 1.5, '5 4') + circ(...P.pt(...W), 7, C.b);
        s += txt(P.X(W[0]) + 10, P.Y(W[1]) - 8, 'Hindernis', C.b, 12, 'start');
        return { svg: svg(320, 280, s), info: `Der LiDAR misst im Roboter-System: p = ${vec(...p, C.b)} (2 m vor, 0,5 m links).<br>In der Welt: P = R(θ)·p + t = ${mat(c, -si, si, c)}·${vec(...p)} + ${vec(st.tx, st.ty)} = <b>${vec(...W, C.b)}</b><br><span class="muted">Genau diese Rechnung macht tf2 in ROS 2 ständig, z. B. von <code>base_link</code> nach <code>map</code>.</span>` };
      }
    },

    /* Ableitung: Steigung der Kurve = Geschwindigkeit */
    ableitung: {
      state: { t: 2 },
      controls: [{ k: 't', label: 'Zeitpunkt t', min: 0, max: 10, step: 0.1, unit: ' s' }],
      draw(st) {
        const s_ = t => 3 - 3 * Math.cos(0.6 * t), v_ = t => 1.8 * Math.sin(0.6 * t);
        const A = plane(290, 140, 0, 10, 0, 6.5, 26, 8), B = plane(290, 110, 0, 10, -2.2, 2.2, 26, 172);
        let s = A.grid(1) + B.grid(1);
        s += txt(20, 18, 's', C.a, 13, 'end') + txt(20, 182, 'v', C.b, 13, 'end');
        s += A.fn(s_, 0, 10, C.a) + B.fn(v_, 0, 10, C.b);
        const t = st.t, m = v_(t), y = s_(t);
        s += A.line(t - 1.5, y - 1.5 * m, t + 1.5, y + 1.5 * m, C.w, 2.5);
        s += A.line(t, y, t + 1, y, C.text, 1.5, '3 3') + A.line(t + 1, y, t + 1, y + m, C.w, 1.5, '3 3');
        s += line(A.X(t), 8, A.X(t), 282, C.muted, 1, '2 4');
        s += circ(A.X(t), A.Y(y), 5, C.a) + circ(B.X(t), B.Y(m), 5, C.b);
        s += txt(306, 150, 't', C.muted, 12, 'end');
        return { svg: svg(320, 290, s), info: `Position s(t) = <b style="color:${C.a}">${n(y)} m</b>. Steigung der gelben Tangente = <b style="color:${C.b}">${n(m)} m/s</b> = Geschwindigkeit v(t) = s′(t).<br><span class="muted">Das kleine Dreieck: 1 s nach rechts, so viel nach oben. Steigt s, ist v positiv; am Gipfel ist v = 0.</span>` };
      }
    },

    /* Integral: Fläche unter der Kurve = aufsummierter Weg */
    integral: {
      state: { T: 5, k: 5 },
      controls: [{ k: 'T', label: 'bis Zeitpunkt T', min: 0.5, max: 10, step: 0.5, unit: ' s' }, { k: 'k', label: 'Anzahl Rechtecke', min: 1, max: 40, step: 1 }],
      draw(st) {
        const v_ = t => 1.8 * Math.sin(0.6 * t), P = plane(290, 200, 0, 10, -2.2, 2.2, 26, 6);
        let s = P.grid(1), sum = 0;
        const dt = st.T / st.k;
        for (let i = 0; i < st.k; i++) {
          const t0 = i * dt, h = v_(t0 + dt / 2); sum += h * dt;
          const y1 = P.Y(Math.max(0, h)), y2 = P.Y(Math.min(0, h));
          s += rect(P.X(t0), y1, Math.max(0.5, P.X(t0 + dt) - P.X(t0)), Math.max(0.5, y2 - y1), h >= 0 ? C.g : C.bad, h >= 0 ? C.g : C.bad, 0.3, 0).replace('stroke-width="2"', 'stroke-width="0.8"');
        }
        s += P.fn(v_, 0, 10, C.b) + line(P.X(st.T), 6, P.X(st.T), 206, C.w, 1.5, '4 3') + txt(20, 18, 'v', C.b, 13, 'end');
        const exact = 3 - 3 * Math.cos(0.6 * st.T);
        return { svg: svg(320, 214, s), info: `Summe der Rechtecke (v · Δt) = <b>${n(sum, 3)} m</b> &nbsp; exakt ∫₀<sup>T</sup> v dt = <b style="color:${C.a}">${n(exact, 3)} m</b><br><span class="muted">Mehr Rechtecke = genauer. Rot zählt negativ (rückwärts fahren). So rechnet die Odometrie aus Radgeschwindigkeiten den Weg.</span>` };
      }
    },

    /* Zeiger: komplexe Zahl, Drehung und Sinus */
    zeiger: {
      state: { phi: 45 },
      controls: [{ k: 'phi', label: 'Winkel φ', min: 0, max: 360, step: 1, unit: '°' }],
      play: { k: 'phi', speed: 1.5, wrap: 360 },
      draw(st) {
        const R = 55, cx = 75, cy = 95, x0 = 150, x1 = 390, phi = st.phi * DEG;
        const px = cx + R * Math.cos(phi), py = cy - R * Math.sin(phi);
        let s = line(cx - 68, cy, cx + 68, cy, C.axis) + line(cx, cy - 68, cx, cy + 68, C.axis) + circ(cx, cy, R, 'none', C.dim);
        s += txt(cx + 66, cy + 14, 'Re', C.muted, 11) + txt(cx + 12, cy - 60, 'Im', C.muted, 11);
        s += line(x0, cy, x1, cy, C.axis);
        const sine = []; for (let i = 0; i <= 120; i++) { const a = i / 120 * 2 * Math.PI; sine.push([x0 + (x1 - x0) * i / 120, cy - R * Math.sin(a)]); }
        s += path(sine, C.r, 2);
        const sx = x0 + (x1 - x0) * (st.phi / 360);
        s += line(px, py, sx, py, C.muted, 1, '3 4') + line(cx, cy, px, cy, C.b, 4) + line(px, cy, px, py, C.r, 3, '5 3');
        s += arrow(cx, cy, px, py, C.a, 3.5) + circ(sx, py, 5, C.r);
        s += txt(x0 + 4, cy + 72, '0°', C.muted, 11, 'start') + txt(x1, cy + 72, '360°', C.muted, 11, 'end');
        return { svg: svg(400, 190, s), info: `z = <span style="color:${C.b}">cos φ</span> + j·<span style="color:${C.r}">sin φ</span> = e<sup>jφ</sup> = <b>${n(Math.cos(phi))} + j·${n(Math.sin(phi))}</b><br><span class="muted">Dreht sich der Zeiger gleichmäßig, malt seine Höhe die Sinuskurve: so entsteht Wechselspannung. In der E-Technik schreibt man j statt i.</span>` };
      }
    },

    /* Wasser-Bild: Höhe = Spannung, Rohrweite = Leitwert, Durchfluss = Strom */
    wasser: {
      state: { h: 5, w: 2 },
      controls: [{ k: 'h', label: 'Wasserhöhe = Spannung U', min: 0, max: 10, step: 0.5, unit: ' V' }, { k: 'w', label: 'Rohrweite (weit = kleiner Widerstand)', min: 1, max: 5, step: 0.5 }],
      draw(st) {
        const R = 1000 / st.w, I = st.h / R, top = 170 - st.h * 13, pw = 4 + st.w * 4, py = 150;
        let s = rect(20, 30, 80, 140, 'none', C.dim, 1, 4) + rect(22, Math.min(top, 168), 76, Math.max(0, 168 - top), C.a, 'none', 0.45, 2);
        s += line(20, top, 100, top, C.a, 2) + txt(60, 24, 'Spannung = Höhe', C.muted, 11);
        s += rect(100, py - pw / 2, 160, pw, C.a, 'none', 0.35, 0) + line(100, py - pw / 2, 260, py - pw / 2, C.dim, 2) + line(100, py + pw / 2, 260, py + pw / 2, C.dim, 2);
        s += txt(180, py - pw / 2 - 10, `Rohr (R = ${n(R, 0)} Ω)`, C.b, 11);
        if (I > 0) s += arrow(130, py, 230, py, C.text, Math.max(1.5, Math.min(pw - 2, 2 + I * 400)));
        s += rect(262, 120, 50, 55, 'none', C.dim, 1, 4) + rect(264, 173 - Math.min(50, I * 2000), 46, Math.min(50, I * 2000), C.a, 'none', 0.45, 2);
        s += txt(287, 112, 'Fluss', C.muted, 11);
        return { svg: svg(320, 186, s), info: `Strom I = U / R = ${n(st.h)} V / ${n(R, 0)} Ω = <b style="color:${C.a}">${n(I * 1000, 1)} mA</b><br><span class="muted">Mehr Höhe (Spannung) drückt mehr durch. Ein weiteres Rohr (kleiner Widerstand) lässt mehr durch. Ohne Höhenunterschied fließt nichts.</span>` };
      }
    },

    /* Ohmsches Gesetz mit Stromstärke als Pfeildicke */
    ohm: {
      state: { U: 5, R: 220 },
      controls: [{ k: 'U', label: 'Spannung U', min: 0, max: 12, step: 0.5, unit: ' V' }, { k: 'R', label: 'Widerstand R', min: 10, max: 1000, step: 10, unit: ' Ω' }],
      draw(st) {
        const I = st.U / st.R, P = st.U * I, w = 1.5 + 12 * Math.sqrt(I / 1.2);
        let s = '';
        s += line(60, 40, 260, 40, C.muted, 3) + line(60, 170, 260, 170, C.muted, 3) + line(60, 40, 60, 85, C.muted, 3) + line(60, 125, 60, 170, C.muted, 3) + line(260, 40, 260, 70, C.muted, 3) + line(260, 140, 260, 170, C.muted, 3);
        s += line(40, 85, 80, 85, C.w, 4) + line(50, 125, 70, 125, C.w, 7) + txt(28, 92, '+', C.w, 16) + txt(28, 130, '−', C.w, 16) + txt(96, 110, `${n(st.U)} V`, C.w, 14, 'start');
        s += rect(245, 70, 30, 70, C.b, C.b, 0.25, 4) + txt(232, 110, `${n(st.R, 0)} Ω`, C.b, 14, 'end');
        s += arrow(110, 40, 210, 40, C.a, w) + arrow(210, 170, 110, 170, C.a, w);
        s += txt(160, 26, `I = ${I >= 1 ? n(I) + ' A' : n(I * 1000, 1) + ' mA'}`, C.a, 14);
        return { svg: svg(320, 190, s), info: `I = U / R = ${n(st.U)} V / ${n(st.R, 0)} Ω = <b style="color:${C.a}">${n(I * 1000, 1)} mA</b> &nbsp; Leistung P = U·I = <b>${n(P, 3)} W</b>` +
          (P > 0.25 ? `<br><b style="color:${C.bad}">Ein normaler ¼-Watt-Widerstand würde hier zu heiß.</b>` : '') + `<br><span class="muted">Pfeildicke = Stromstärke. Mehr Druck (U) oder dickeres Rohr (kleines R) = mehr Fluss.</span>` };
      }
    },

    /* Parallelschaltung: Knotenregel und Maschenregel */
    kirchhoff: {
      state: { R1: 40, R2: 120 },
      controls: [{ k: 'R1', label: 'R1', min: 10, max: 200, step: 10, unit: ' Ω' }, { k: 'R2', label: 'R2', min: 10, max: 200, step: 10, unit: ' Ω' }],
      draw(st) {
        const U = 12, I1 = U / st.R1, I2 = U / st.R2, I = I1 + I2, wd = x => 1.5 + 9 * Math.sqrt(x / 2.4);
        let s = '';
        s += line(40, 30, 280, 30, C.muted, 3) + line(40, 180, 280, 180, C.muted, 3) + line(40, 30, 40, 85, C.muted, 3) + line(40, 125, 40, 180, C.muted, 3);
        s += line(180, 30, 180, 70, C.muted, 3) + line(180, 140, 180, 180, C.muted, 3) + line(280, 30, 280, 70, C.muted, 3) + line(280, 140, 280, 180, C.muted, 3);
        s += line(22, 85, 58, 85, C.w, 4) + line(31, 125, 49, 125, C.w, 7) + txt(64, 110, '12 V', C.w, 13, 'start');
        s += rect(166, 70, 28, 70, C.b, C.b, 0.25) + rect(266, 70, 28, 70, C.r, C.r, 0.25);
        s += txt(160, 110, 'R1', C.b, 13, 'end') + txt(260, 110, 'R2', C.r, 13, 'end');
        s += circ(180, 30, 6, C.w) + txt(180, 18, 'Knoten', C.w, 11);
        s += arrow(70, 30, 150, 30, C.a, wd(I)) + arrow(180, 40, 180, 66, C.b, wd(I1)) + arrow(200, 30, 255, 30, C.r, wd(I2));
        s += txt(110, 52, `I = ${n(I)} A`, C.a, 12) + txt(188, 160, `I1 = ${n(I1)} A`, C.b, 12, 'start') + txt(288, 160, `I2`, C.r, 12, 'start');
        return { svg: svg(320, 200, s), info: `Knotenregel: was reinfließt, fließt raus: <b style="color:${C.a}">${n(I)} A</b> = <span style="color:${C.b}">${n(I1)} A</span> + <span style="color:${C.r}">${n(I2)} A</span><br>Maschenregel: in jeder Schleife summieren sich die Spannungen zu 0, also liegen an R1 und an R2 je 12 V. Gesamtwiderstand R1·R2/(R1+R2) = <b>${n(st.R1 * st.R2 / (st.R1 + st.R2), 1)} Ω</b>` };
      }
    },

    /* Kondensator laden: e-Funktion und Zeitkonstante τ */
    rc: {
      state: { R: 4.7, C: 470 },
      controls: [{ k: 'R', label: 'Widerstand R', min: 1, max: 10, step: 0.1, unit: ' kΩ' }, { k: 'C', label: 'Kapazität C', min: 100, max: 1000, step: 10, unit: ' µF' }],
      draw(st) {
        const tau = st.R * 1e3 * st.C * 1e-6, P = plane(280, 180, 0, 30, 0, 5.5, 32, 8);
        let s = P.grid(5) + P.line(0, 5, 30, 5, C.muted, 1, '4 4') + txt(P.X(30) - 2, P.Y(5) - 5, '5 V', C.muted, 11, 'end');
        s += P.fn(t => 5 * (1 - Math.exp(-t / tau)), 0, 30, C.a, 3);
        if (tau <= 30) s += P.line(tau, 0, tau, 5 * 0.632, C.w, 1.5, '4 3') + P.line(0, 5 * 0.632, tau, 5 * 0.632, C.w, 1.5, '4 3') + circ(P.X(tau), P.Y(3.16), 5, C.w) + txt(P.X(tau) + 6, P.Y(3.16) + 18, 'τ: 63 %', C.w, 12, 'start');
        if (5 * tau <= 30) s += P.line(5 * tau, 0, 5 * tau, 5, C.g, 1.5, '4 3') + txt(P.X(5 * tau), P.Y(0) - 6, '5τ', C.g, 12);
        s += txt(312, 186, 't in s', C.muted, 11, 'end') + txt(28, P.Y(2.5) + 4, 'u_C', C.a, 12, 'end');
        return { svg: svg(320, 196, s), info: `τ = R·C = ${n(st.R, 1)} kΩ · ${n(st.C, 0)} µF = <b style="color:${C.w}">${n(tau)} s</b>. Nach τ ist der Kondensator zu 63 % voll, nach 5τ ≈ ${n(5 * tau, 1)} s praktisch ganz.<br><span class="muted">Großes R = dünner Zulauf, großes C = großer Eimer: beides macht es langsamer.</span>` };
      }
    },

    /* Gleichstrommotor: Kennlinie Drehzahl über Drehmoment */
    motor: {
      state: { U: 12, M: 0.1 },
      controls: [{ k: 'U', label: 'Spannung U', min: 0, max: 12, step: 0.5, unit: ' V' }, { k: 'M', label: 'Last (Drehmoment) M', min: 0, max: 0.6, step: 0.01, unit: ' Nm' }],
      draw(st) {
        const Ra = 2, k = 0.0955, toRpm = 60 / (2 * Math.PI);
        const Is = st.U / Ra, Ms = k * Is, n0 = st.U / k * toRpm;
        const I = Math.min(st.M / k, Is), om = Math.max(0, (st.U - I * Ra) / k), rpm = om * toRpm, blocked = st.M >= Ms - 1e-9;
        const P = plane(270, 170, 0, 0.6, 0, 1300, 40, 8);
        let s = '';
        for (let m = 0; m <= 0.6001; m += 0.1) s += line(P.X(m), 8, P.X(m), 178, C.grid) + txt(P.X(m), 192, n(m, 1), C.muted, 10);
        for (let r = 0; r <= 1300; r += 400) s += line(40, P.Y(r), 310, P.Y(r), C.grid) + txt(36, P.Y(r) + 4, String(r), C.muted, 10, 'end');
        s += P.line(0, n0, Math.min(Ms, 0.6), Ms > 0.6 ? n0 * (1 - 0.6 / Ms) : 0, C.a, 3);
        s += circ(P.X(Math.min(st.M, 0.6)), P.Y(rpm), 7, blocked ? C.bad : C.w);
        s += txt(312, 206, 'M in Nm', C.muted, 11, 'end') + txt(44, 22, 'n in U/min', C.muted, 11, 'start');
        const Pm = st.M * om, Pe = st.U * I;
        return { svg: svg(320, 212, s), info: (blocked ? `<b style="color:${C.bad}">Blockiert:</b> Motor steht, es fließt der volle Strom U/R = ${n(Is)} A, alles wird Wärme.<br>`
          : `Drehzahl <b>${n(rpm, 0)} U/min</b> &nbsp; Strom I = M/k = <b>${n(I)} A</b> &nbsp; Wirkungsgrad ${Pe > 0 ? n(100 * Pm / Pe, 0) : 0} %<br>`) +
          `<span class="muted">Mehr Last = mehr Strom und weniger Drehzahl. Mehr Spannung schiebt die ganze Linie nach oben. Werte eines kleinen 12-V-Getriebemotors (R = 2 Ω).</span>` };
      }
    },

    /* PWM: Spannung „dosieren“ durch schnelles Ein- und Ausschalten */
    pwm: {
      state: { d: 30 },
      controls: [{ k: 'd', label: 'Tastgrad (Anteil „an“)', min: 0, max: 100, step: 5, unit: ' %' }],
      draw(st) {
        const P = plane(240, 150, 0, 4, 0, 5.8, 10, 10), d = st.d / 100;
        const pts = [];
        for (let i = 0; i < 4; i++) { pts.push([i, 0], [i, d > 0 ? 5 : 0], [i + d, d > 0 ? 5 : 0], [i + d, 0]); }
        pts.push([4, 0]);
        let s = P.grid(1) + path(pts.map(p => P.pt(...p)), C.a, 2.5);
        s += P.line(0, 5 * d, 4, 5 * d, C.w, 2.5, '6 4') + txt(P.X(4) - 2, P.Y(5 * d) - 6, `Mittel ${n(5 * d, 2)} V`, C.w, 12, 'end');
        s += circ(290, 70, 22, C.bad, C.bad, 0.1 + 0.9 * d) + circ(290, 70, 40, C.bad, 'none', 0.25 * d) + txt(290, 130, 'LED', C.muted, 11);
        return { svg: svg(330, 170, s), info: `U_mittel = Tastgrad · 5 V = <b style="color:${C.w}">${n(5 * d)} V</b>. Arduino: <code>analogWrite(pin, ${Math.round(d * 255)})</code><br><span class="muted">Der Pin kennt nur 0 V oder 5 V. Schaltet er schnell genug, sehen LED und Motor nur den Mittelwert.</span>` };
      }
    },

    /* RC-Tiefpass: hohe Frequenzen werden gedämpft */
    tiefpass: {
      state: { k: 33 },
      controls: [{ k: 'k', label: 'Frequenz f', min: 0, max: 100, step: 1, fmt: v => `${n(Math.pow(10, v * 0.03), Math.pow(10, v * 0.03) < 10 ? 1 : 0)} Hz` }],
      draw(st) {
        const f = Math.pow(10, st.k * 0.03), fg = 1 / (2 * Math.PI * 1e3 * 10e-6), A = 1 / Math.sqrt(1 + (f / fg) ** 2), ph = -Math.atan(f / fg);
        const P = plane(300, 150, 0, 2, -1.2, 1.2, 10, 8);
        let s = P.grid(0.5);
        s += P.fn(x => Math.sin(2 * Math.PI * x), 0, 2, C.muted, 2) + P.fn(x => A * Math.sin(2 * Math.PI * x + ph), 0, 2, C.a, 3);
        s += txt(16, 22, 'Eingang', C.muted, 11, 'start') + txt(16, 152, 'Ausgang', C.a, 11, 'start');
        return { svg: svg(320, 166, s), info: `Grenzfrequenz f_g = 1/(2π·R·C) = <b>${n(fg, 1)} Hz</b> (R = 1 kΩ, C = 10 µF). Bei ${n(f, f < 10 ? 1 : 0)} Hz kommen <b style="color:${C.a}">${n(100 * A, 0)} %</b> durch, verschoben um ${n(ph / DEG, 0)}°.<br><span class="muted">Langsame Signale passieren, schnelles Zittern (Rauschen) wird weggefiltert. So glättet man Sensorwerte.</span>` };
      }
    },

    /* Analog-Digital-Wandler: Auflösung in Bit */
    adc: {
      state: { b: 3 },
      controls: [{ k: 'b', label: 'Auflösung', min: 1, max: 12, step: 1, unit: ' Bit' }],
      draw(st) {
        const lv = 2 ** st.b, lsb = 5 / lv, u = t => 2.5 + 1.9 * Math.sin(2 * Math.PI * t) + 0.4 * Math.sin(6 * Math.PI * t);
        const P = plane(290, 170, 0, 1, 0, 5, 26, 8);
        let s = '';
        if (st.b <= 5) for (let i = 0; i <= lv; i++) s += P.line(0, i * lsb, 1, i * lsb, C.grid, 1);
        s += P.line(0, 0, 1, 0, C.axis) + P.line(0, 0, 0, 5, C.axis);
        s += P.fn(u, 0, 1, C.muted, 2);
        const pts = [], N = 48;
        for (let i = 0; i < N; i++) { const q = Math.min(lv - 1, Math.floor(u((i + 0.5) / N) / lsb)) * lsb; pts.push([i / N, q], [(i + 1) / N, q]); }
        s += path(pts.map(p => P.pt(...p)), C.a, 2.5) + txt(22, P.Y(5) + 4, '5 V', C.muted, 10, 'end') + txt(22, P.Y(0) + 4, '0', C.muted, 10, 'end');
        return { svg: svg(320, 186, s), info: `${st.b} Bit = 2<sup>${st.b}</sup> = <b>${lv.toLocaleString('de-DE')} Stufen</b>, eine Stufe = 5 V / ${lv.toLocaleString('de-DE')} = <b style="color:${C.a}">${n(lsb * 1000, 2)} mV</b><br><span class="muted">Arduino Uno: 10 Bit (1024 Stufen, 4,9 mV). ESP32: 12 Bit. Grau = echte Spannung, blau = was der Mikrocontroller als Zahl sieht.</span>` };
      }
    },

    /* ---------- Naturgesetze: ein Bild, mehrere Gebiete (gesetze.js) ---------- */
    /* Ausgleich: Widerstand und Speicher ergeben in jedem Gebiet dieselbe e-Kurve. g = Gebiet (Knöpfe oben). */
    ausgleich: {
      state: { g: 0, R: 4, K: 5, t: 0 },
      controls: [{ k: 'R', label: 'Bremse (Widerstand, Dämpfung)', min: 1, max: 10, step: 0.5, unit: '' },
        { k: 'K', label: 'Größe (Speicher, Masse)', min: 1, max: 10, step: 0.5, unit: '' },
        { k: 't', label: 'Zeit', min: 0, max: 60, step: 0.5, unit: ' s' }],
      presets: { elektrik: { label: '⚡ Kondensator', set: { g: 0, t: 0 } }, hydraulik: { label: '💧 Tank', set: { g: 1, t: 0 } },
        waerme: { label: '🔥 Teetasse', set: { g: 2, t: 0 } }, mechanik: { label: '🚗 Ausrollen', set: { g: 3, t: 0 } } },
      play: { k: 't', speed: 0.2, wrap: 60 },
      draw(st) {
        const G = [
          { name: 'Kondensator lädt über einen Widerstand', steigt: true, farbe: C.a, y: 'Spannung', r: 'Widerstand R', k: 'Kapazität C', tau: 'τ = R · C', wert: q => `${n(5 * q, 1)} V von 5 V` },
          { name: 'Tank füllt sich über ein dünnes Rohr', steigt: true, farbe: C.g, y: 'Füllhöhe', r: 'enges Rohr', k: 'breiter Tank', tau: 'τ = R<sub>h</sub> · C<sub>h</sub>', wert: q => `${n(100 * q, 0)} % voll` },
          { name: 'Tee kühlt ab', steigt: false, farbe: C.bad, y: 'Temperatur', r: 'Wärmewiderstand (Becherwand)', k: 'Wärmekapazität (Menge Tee)', tau: 'τ = R<sub>th</sub> · C<sub>th</sub>', wert: q => `${n(20 + 60 * q, 0)} °C` },
          { name: 'Roboter rollt ohne Motor aus', steigt: false, farbe: C.b, y: 'Geschwindigkeit', r: 'Dämpfung d (Reibung)', k: 'Masse m', tau: 'τ = m / d', wert: q => `${n(1.5 * q, 2)} m/s` }][st.g] || {};
        const tau = st.g === 3 ? 4 * st.K / st.R : st.R * st.K / 4;
        const f = t => (G.steigt ? 1 - Math.exp(-t / tau) : Math.exp(-t / tau)), q = f(st.t);
        const P = plane(190, 150, 0, 60, 0, 1, 122, 12);
        let s = P.line(0, 0, 60, 0, C.axis) + P.line(0, 0, 0, 1, C.axis) + P.fn(f, 0, 60, G.farbe, 3);
        for (const [m, lab] of [[1, 'τ'], [5, '5τ']]) if (m * tau <= 60) s += P.line(m * tau, 0, m * tau, f(m * tau), m === 1 ? C.w : C.g, 1.2, '4 3') + txt(P.X(m * tau), P.Y(0) + 13, lab, m === 1 ? C.w : C.g, 11);
        s += P.line(st.t, 0, st.t, 1, C.muted, 1, '2 3') + circ(P.X(st.t), P.Y(q), 6, C.w);
        s += txt(P.X(60), P.Y(0) + 26, 't in s', C.muted, 10, 'end') + txt(126, 22, G.y || '', G.farbe, 11, 'start');
        // Szene links (0 … 112)
        const by = 150;
        if (st.g === 0) {
          s += rect(14, 40, 18, 90, '#0b1220', C.muted) + txt(23, 34, '5 V', C.muted, 10) + line(32, 50, 50, 50, C.muted, 2);
          s += path([[50, 50], [56, 44], [62, 56], [68, 44], [74, 56], [80, 50]], C.text, 2) + line(80, 50, 92, 50, C.muted, 2) + line(92, 50, 92, 70, C.muted, 2);
          s += line(78, 70, 106, 70, C.a, 4) + line(78, 82, 106, 82, C.a, 4) + line(92, 82, 92, 130, C.muted, 2) + line(23, 130, 92, 130, C.muted, 2);
          s += rect(80, 92 + 36 * (1 - q), 24, 36 * q, C.a, 'none', 0.6, 2) + txt(92, by, `${n(5 * q, 1)} V`, C.a, 12);
        } else if (st.g === 1) {
          s += rect(6, 30, 30, 100, C.g, C.muted, 0.35, 2) + line(36, 120, 62, 120, C.g, 3) + rect(62, 50, 44, 80, '#0b1220', C.muted, 1, 2);
          s += rect(64, 50 + 78 * (1 - q), 40, 78 * q, C.g, 'none', 0.6, 0) + txt(84, by, `${n(100 * q, 0)} %`, C.g, 12);
        } else if (st.g === 2) {
          const T = 20 + 60 * q, rot = Math.round(80 + 170 * q), blau = Math.round(220 - 150 * q);
          s += poly([[24, 60], [92, 60], [84, 130], [32, 130]], `rgb(${rot},90,${blau})`, C.muted, 0.8) + path([[92, 75], [106, 80], [104, 104], [88, 110]], C.muted, 3);
          if (q > 0.25) for (const x of [42, 58, 74]) s += path([[x, 52], [x - 4, 42], [x + 2, 32], [x - 2, 22]], C.muted, 1.5);
          s += txt(58, by, `${n(T, 0)} °C`, C.bad, 12) + txt(58, by + 14, 'Zimmer 20 °C', C.muted, 9);
        } else {
          const weg = Math.min(1, tau * (1 - Math.exp(-st.t / tau)) / 30), x = 8 + 70 * weg;
          s += line(2, 122, 112, 122, C.axis, 2) + rect(x, 92, 30, 20, C.b, 'none', 0.85, 4) + circ(x + 7, 116, 6, C.text) + circ(x + 23, 116, 6, C.text);
          if (q > 0.03) s += arrow(x + 32, 102, x + 32 + 40 * q, 102, C.w, 3);
          s += txt(56, by, `${n(1.5 * q, 2)} m/s`, C.b, 12);
        }
        return { svg: svg(320, 192, s), info: `<b style="color:${G.farbe}">${esc(G.name)}</b>: ${esc(G.r)} mal ${esc(G.k)} → <b style="color:${C.w}">${G.tau} = ${n(tau, 1)} s</b>. Jetzt: ${G.wert ? G.wert(q) : ''}.<br><span class="muted">Nach τ sind 63 % geschafft, nach 5τ = ${n(5 * tau, 0)} s praktisch alles. Gleiche Kurve in jedem Gebiet, nur die Namen ändern sich.</span>` };
      }
    },

    /* Schwingung: Speicher und Trägheit schieben Energie hin und her, die Dämpfung macht Wärme daraus. */
    schwingung: {
      state: { g: 0, T: 5, S: 5, D: 0.15, t: 0 },
      controls: [{ k: 'T', label: 'Trägheit (Spule, Masse)', min: 1, max: 10, step: 0.5, unit: '' },
        { k: 'S', label: 'Speicher (Kondensator, weiche Feder)', min: 1, max: 10, step: 0.5, unit: '' },
        { k: 'D', label: 'Dämpfung (Widerstand, Reibung)', min: 0, max: 1, step: 0.05, unit: '' },
        { k: 't', label: 'Zeit', min: 0, max: 40, step: 0.1, unit: ' s' }],
      presets: { elektrik: { label: '⚡ Schwingkreis', set: { g: 0, t: 0 } }, mechanik: { label: '🚗 Feder und Masse', set: { g: 1, t: 0 } }, pendel: { label: '🕰️ Pendel', set: { g: 2, t: 0 } } },
      play: { k: 't', speed: 0.06, wrap: 40 },
      draw(st) {
        const w0 = 5 / Math.sqrt(st.T * st.S), d = 0.4 * st.D, wd = Math.sqrt(Math.max(1e-6, w0 * w0 - d * d));
        const x = t => Math.exp(-d * t) * Math.cos(wd * t);
        const v = t => Math.exp(-d * t) * (-d * Math.cos(wd * t) - wd * Math.sin(wd * t));
        const X = x(st.t), V = v(st.t) / w0, Es = X * X, Et = V * V, Ew = Math.max(0, 1 - Es - Et);
        const P = plane(186, 110, 0, 40, -1, 1, 124, 8);
        let s = P.line(0, 0, 40, 0, C.axis) + P.fn(t => Math.exp(-d * t), 0, 40, C.dim, 1.2) + P.fn(t => -Math.exp(-d * t), 0, 40, C.dim, 1.2) + P.fn(x, 0, 40, C.a, 2.5, 320);
        s += P.line(st.t, -1, st.t, 1, C.muted, 1, '2 3') + circ(P.X(st.t), P.Y(X), 5, C.w) + txt(P.X(40), P.Y(-1) + 14, 't in s', C.muted, 10, 'end');
        // Energie-Balken unten rechts
        const bar = (i, wert, c, lab) => { const bx = 134 + i * 62, h = 48 * Math.min(1, wert); return rect(bx, 186 - h, 40, h, c, 'none', 0.85, 3) + rect(bx, 138, 40, 48, 'none', C.dim, 1, 3) + txt(bx + 20, 200, lab, c, 10); };
        const nm = [['Kondensator', 'Spule'], ['Feder', 'Masse'], ['Höhe', 'Schwung']][st.g] || ['Speicher', 'Trägheit'];
        s += bar(0, Es, C.r, nm[0]) + bar(1, Et, C.b, nm[1]) + bar(2, Ew, C.bad, 'Wärme');
        // Szene links
        if (st.g === 0) {
          s += line(20, 50, 56, 50, C.a, 4) + line(20, 62, 56, 62, C.a, 4) + txt(38, 44, X > 0.05 ? '+ + +' : X < -0.05 ? '− − −' : '', C.w, 11) + txt(38, 78, X > 0.05 ? '− − −' : X < -0.05 ? '+ + +' : '', C.w, 11);
          s += line(38, 30, 38, 50, C.muted, 2) + line(38, 62, 38, 140, C.muted, 2) + line(38, 30, 96, 30, C.muted, 2) + line(38, 140, 96, 140, C.muted, 2);
          for (let i = 0; i < 4; i++) s += `<path d="M96,${44 + i * 22} a11,11 0 0 1 0,22" fill="none" stroke="${C.text}" stroke-width="2"/>`;
          s += line(96, 30, 96, 44, C.muted, 2) + line(96, 132, 96, 140, C.muted, 2);
          if (Math.abs(V) > 0.05) s += arrow(66, 140, 66 + 26 * Math.sign(V), 140, C.b, 3) + txt(66, 160, 'Strom', C.b, 10);
        } else if (st.g === 1) {
          const mx = 62 + 26 * X, coils = 8;
          s += line(6, 60, 6, 120, C.axis, 3);
          const pts = [[6, 95]]; for (let i = 1; i <= coils; i++) pts.push([6 + (mx - 10) * i / (coils + 1), 95 + (i % 2 ? -8 : 8)]); pts.push([mx, 95]);
          s += path(pts, C.r, 2) + rect(mx, 80, 30, 30, C.b, 'none', 0.9, 4) + line(2, 112, 118, 112, C.axis, 1.5) + line(62, 70, 62, 116, C.muted, 1, '2 3');
        } else {
          const a = 0.6 * X, px = 60 + 80 * Math.sin(a), py = 30 + 80 * Math.cos(a);
          s += line(30, 30, 90, 30, C.axis, 3) + line(60, 30, px, py, C.text, 2) + circ(px, py, 11, C.b) + line(60, 30, 60, 120, C.muted, 1, '2 3');
        }
        const nam = [['Spule L', 'Kondensator C', 'ω₀ = 1/√(L·C)'], ['Masse m', 'Feder 1/k', 'ω₀ = √(k/m)'], ['Länge (Trägheit)', 'Schwerkraft (Rückstellung)', 'ω₀ = √(g/l)']][st.g];
        return { svg: svg(320, 206, s), info: `Trägheit = <b style="color:${C.b}">${esc(nam[0])}</b>, Speicher = <b style="color:${C.r}">${esc(nam[1])}</b>, ${esc(nam[2])}. Periode hier <b>${n(2 * Math.PI / wd, 1)} s</b>.<br><span class="muted">Die Energie wandert zwischen Speicher und Trägheit hin und her. Die Dämpfung macht bei jedem Schwung etwas davon zu Wärme. Mehr Trägheit oder mehr Speicher: langsamer.</span>` };
      }
    },

    /* Energiekette eines Fahrroboters: Akku → Treiber → Motoren → Getriebe → Räder, an jeder Stufe zweigt Wärme ab. */
    energiekette: {
      state: { v: 1, L: 5, s: 0 },
      controls: [{ k: 'v', label: 'Geschwindigkeit', min: 0.2, max: 2, step: 0.1, unit: ' m/s' }, { k: 'L', label: 'Zuladung', min: 0, max: 30, step: 1, unit: ' kg' }, { k: 's', label: 'Steigung', min: 0, max: 20, step: 1, unit: ' %' }],
      draw(st) {
        const m = 8 + st.L, F = m * 9.81 * (0.03 + st.s / 100), Prad = F * st.v;
        const r = 0.05, i = 30, etaG = 0.85, k = 0.02, Rw = 0.8, U = 12, Ri = 0.1, Pel = 5;
        const Mm = F * r / 2 / (i * etaG), Iw = Mm / k, wm = st.v / r * i;
        const Pwelle = 2 * Mm * wm, Pcu = 2 * Iw * Iw * Rw, Pmot = Pwelle + Pcu, Ptr = Pmot / 0.95;
        const Iakku = (Ptr + Pel) / U, Pakku = Iakku * Iakku * Ri, Pges = Ptr + Pel + Pakku;
        const stufen = [['Akku', Pges, Pakku + Pel, C.w, `${n(Pakku, 1)} W`], ['Treiber', Ptr, Ptr - Pmot, C.a], ['Motoren', Pmot, Pcu, C.r], ['Getriebe', Pwelle, Pwelle - Prad, C.b], ['Räder', Prad, 0, C.g]];
        const sk = 70 / Math.max(Pges, 1), y0 = 70, xs = [6, 70, 134, 198, 262];
        let s = '';
        stufen.forEach(([lab, p, verl, c, vlab], j) => {
          const h = Math.max(2, p * sk), x = xs[j];
          if (j < 4) { const h2 = Math.max(2, stufen[j + 1][1] * sk); s += poly([[x + 44, y0 - h / 2], [xs[j + 1], y0 - h2 / 2], [xs[j + 1], y0 + h2 / 2], [x + 44, y0 + h / 2 - verl * sk]], c, 'none', 0.35); }
          s += rect(x, y0 - h / 2, 44, h, c, 'none', 0.9, 3) + txt(x + 22, y0 - h / 2 - 16, lab, c, 11) + txt(x + 22, y0 - h / 2 - 4, `${n(p, 0)} W`, C.text, 10);
          if (verl > 0.05) { const vh = Math.min(42, Math.max(1.5, verl * sk)); s += rect(x + 44 - vh, y0 + h / 2, vh, 150 - y0 - h / 2, C.bad, 'none', 0.5, 0) + txt(j ? x + 44 - vh / 2 : x, 164, vlab || `${n(verl, 1)} W`, C.bad, 10, j ? 'middle' : 'start') + (j ? '' : txt(x, 177, `+ ${Pel} W Elektronik`, C.muted, 10, 'start')); }
        });
        s += txt(316, 190, 'rot: wird Wärme', C.bad, 10, 'end');
        const eta = Prad / Pges, std = 5 / Iakku;
        return { svg: svg(320, 198, s), info: `Am Rad: <b style="color:${C.g}">${n(Prad, 1)} W</b> (Kraft ${n(F, 1)} N mal ${n(st.v, 1)} m/s). Aus dem Akku: <b style="color:${C.w}">${n(Pges, 1)} W</b>, Strom ${n(Iakku, 2)} A, davon ${Pel} W für Elektronik. Gesamtwirkungsgrad <b>${n(100 * eta, 0)} %</b>, ein 5-Ah-Akku reicht etwa <b>${n(std, 1)} h</b>.<br><span class="muted">Mehr Last heißt mehr Strom, und der Kupferverlust in den Motoren wächst mit I². Darum sinkt der Wirkungsgrad bei schwerer Last und am Berg. Beispielwerte: 12 V, 2 Motoren, Getriebe 1:30, Räder 5 cm.</span>` };
      }
    },
    /* Traceback lesen: Schritt für Schritt von unten nach oben */
    traceback: {
      state: { s: 0 },
      controls: [{ k: 's', label: 'Schritt', min: 0, max: 5, step: 1, fmt: v => ['Überblick', '1 Was?', '2 Wo?', '3 Welcher Teil?', '4 Wer hat gerufen?', '5 Wo ging es los?'][v] }],
      draw(st) {
        const Z = [
          ['Traceback (most recent call last):', 'k'],
          ['  File "roboter.py", line 8, in <module>', 'o'],
          ['    fahre(2.0)', 'c'],
          ['    ~~~~~^^^^^', 'z'],
          ['  File "roboter.py", line 5, in fahre', 'o'],
          ['    v = geschwindigkeit(strecke, 0)', 'c'],
          ['  File "roboter.py", line 2, in geschwindigkeit', 'o'],
          ['    return weg / zeit', 'c'],
          ['           ~~~~^~~~~~', 'z'],
          ['ZeroDivisionError: float division by zero', 'f'],
        ];
        const farbe = { k: C.muted, o: '#93c5fd', c: C.text, z: C.w, f: C.bad };
        const SCHRITTE = [
          null,
          { von: 9, bis: 9, c: C.bad, info: '<b>Was ist passiert?</b> Die letzte Zeile nennt Fehlertyp und Meldung: <code>ZeroDivisionError</code>, es wurde durch null geteilt. Hier fängst du immer an.' },
          { von: 6, bis: 7, c: '#93c5fd', info: '<b>Wo ist es passiert?</b> Die Stufe direkt darüber: Datei <code>roboter.py</code>, <b>Zeile 2</b>, in der Funktion <code>geschwindigkeit</code>. Darunter steht die Zeile selbst.' },
          { von: 8, bis: 8, c: C.w, info: '<b>Welcher Teil der Zeile?</b> Die <code>^</code> zeigen auf den Operator <code>/</code>, die <code>~</code> auf das, was links und rechts davon steht. Also: <code>zeit</code> ist 0.' },
          { von: 4, bis: 5, c: C.g, info: '<b>Wer hat gerufen?</b> Eine Stufe höher: <code>fahre</code> ruft <code>geschwindigkeit(strecke, 0)</code> auf. Hier steckt die eigentliche Ursache, die 0 wird mitgegeben. Oft musst du hier reparieren, nicht da, wo es knallt.' },
          { von: 0, bis: 3, c: C.a, info: '<b>Wo ging es los?</b> Ganz oben steht der Start: <code>&lt;module&gt;</code> heißt „die Datei selbst“, Zeile 8 ruft <code>fahre(2.0)</code> auf. Bis hierher liest du nur, wenn die Ursache weiter oben liegt.' },
        ];
        const lh = 16, y0 = 22, x0 = 30;
        const step = SCHRITTE[st.s];
        let svgS = '';
        if (step) svgS += rect(x0 - 6, y0 + step.von * lh - 11, 286, (step.bis - step.von + 1) * lh + 2, step.c, step.c, 0.16, 5);
        Z.forEach(([t, k], i) => {
          const aktiv = !step || (i >= step.von && i <= step.bis);
          svgS += `<text x="${x0}" y="${y0 + i * lh}" fill="${farbe[k]}" fill-opacity="${aktiv ? 1 : 0.3}" font-size="9.4" font-family="ui-monospace,Menlo,Consolas,monospace" font-weight="${k === 'f' || k === 'z' ? 700 : 500}" xml:space="preserve">${esc(t)}</text>`;
        });
        // Lesereihenfolge: Nummern links, Pfeil rechts nach oben
        const nr = [[9, 1], [6.5, 2], [8, 3], [4.5, 4], [1.5, 5]];
        nr.forEach(([zeile, n]) => {
          const on = st.s === n, y = y0 + zeile * lh - 3.5;
          svgS += circ(13, y, 7, on ? SCHRITTE[n].c : C.dim) + txt(13, y + 3.5, String(n), on ? '#0b1220' : C.muted, 10);
        });
        svgS += arrow(328, y0 + 9 * lh, 328, y0 - 6, C.muted, 2) + `<text x="322" y="${y0 + 5 * lh}" fill="${C.muted}" font-size="10" font-weight="600" font-family="system-ui,sans-serif" text-anchor="middle" transform="rotate(-90 322 ${y0 + 5 * lh})">so herum lesen</text>`;
        const info = step ? step.info : 'Ein Traceback ist der Weg des Programms bis zum Absturz. <b>Lies ihn von unten nach oben</b>: <span style="color:#f87171">Was</span> → <span style="color:#93c5fd">Wo</span> → <span style="color:#fbbf24">welcher Teil</span> → <span style="color:#4ade80">wer hat gerufen</span>. Schieb den Regler, um Schritt für Schritt zu lesen.';
        return { svg: svg(340, y0 + 10 * lh, svgS), info };
      }
    }
  };

  /* ---------- Einbau in eine Seite ---------- */
  function mount(el, fig) {
    const def = FIGUREN[fig && fig.typ];
    if (!def) { el.innerHTML = `<p class="muted small">Bildtyp „${esc(fig && fig.typ)}“ gibt es in dieser App-Version noch nicht.</p>`; return; }
    const st = Object.assign({}, def.state, def.presets && fig.start && def.presets[fig.start] ? def.presets[fig.start].set : {});
    for (const c of def.controls) if (fig[c.k] !== undefined && isFinite(+fig[c.k])) st[c.k] = clamp(+fig[c.k], c.min, c.max);
    const fmt = c => (c.fmt ? c.fmt(st[c.k]) : n(st[c.k]) + (c.unit || ''));
    el.innerHTML = (fig.titel ? `<div class="fig-title">${esc(fig.titel)}</div>` : '') + `<div class="fig-draw"></div><div class="fig-info"></div>` +
      (def.presets ? `<div class="fig-presets">${Object.entries(def.presets).map(([k, p]) => `<button type="button" data-p="${k}">${esc(p.label)}</button>`).join('')}</div>` : '') +
      `<div class="fig-ctrl">${def.controls.map(c => `<label><span>${esc(c.label)}</span><output data-o="${c.k}"></output>
        <input type="range" data-k="${c.k}" min="${c.min}" max="${c.max}" step="${c.step}" value="${st[c.k]}"></label>`).join('')}</div>` +
      (def.play ? `<button type="button" class="fig-play">▶ Abspielen</button>` : '') +
      (fig.text ? `<div class="fig-cap">${esc(fig.text)}</div>` : '');
    if (typeof Hilfreich !== 'undefined') Hilfreich.anBild(el, fig);
    const $d = el.querySelector('.fig-draw'), $i = el.querySelector('.fig-info');
    const redraw = () => {
      const r = def.draw(st);
      $d.innerHTML = r.svg; $i.innerHTML = r.info || '';
      for (const c of def.controls) { el.querySelector(`[data-o="${c.k}"]`).textContent = fmt(c); el.querySelector(`[data-k="${c.k}"]`).value = st[c.k]; }
    };
    el.querySelectorAll('input[type=range]').forEach(inp => inp.addEventListener('input', () => { st[inp.dataset.k] = +inp.value; redraw(); }));
    el.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { Object.assign(st, def.presets[b.dataset.p].set); redraw(); }));
    const $play = el.querySelector('.fig-play');
    if ($play) {
      let on = false;
      const tick = () => {
        if (!on || !el.isConnected) { on = false; return; }
        const p = def.play, c = def.controls.find(x => x.k === p.k);
        st[p.k] = (st[p.k] + p.speed) % p.wrap; st[p.k] = Math.round(st[p.k] / c.step) * c.step;
        redraw(); requestAnimationFrame(tick);
      };
      $play.addEventListener('click', () => { on = !on; $play.textContent = on ? '⏸ Anhalten' : '▶ Abspielen'; if (on) requestAnimationFrame(tick); });
    }
    redraw();
  }
  /* Alle Platzhalter <div class="fig" data-fig="…"> in einem Bereich füllen. figs = Liste der Bild-Beschreibungen. */
  function mountAll(root, figs) { root.querySelectorAll('[data-fig]').forEach(el => mount(el, figs[+el.dataset.fig])); }
  return { mount, mountAll, typen: Object.keys(FIGUREN) };
})();
