/* Befehlsbaum: Befehle als verbundene Pfade lernen und per Wischen zusammenbauen.
 * Datenformat: content/<thema>/tree.json (siehe "hinweis" dort). Gilt für jedes CLI-Thema gleich.
 * Ebenen (k): prog → cmd → sub → flag/arg. Kategorien (cat) geben die Farbe und damit den Zweck an.
 */
'use strict';

const LEVEL_NAMES = { prog: 'Programm', cmd: 'Befehl', sub: 'Unterbefehl', flag: 'Flag (Schalter)', arg: 'Wert' };
const STRUCT = new Set(['prog', 'cmd', 'sub']);

/* Eltern und Kategorie einmalig eintragen, damit Flags und Werte die Farbe ihres Befehls kennen. */
function prepTree(tree) {
  if (tree._prep) return tree;
  const walk = (n, parent) => {
    Object.defineProperty(n, '_parent', { value: parent, enumerable: false });
    if (!n.cat && parent) n._cat = parent.cat || parent._cat; else n._cat = n.cat;
    (n.kids || []).forEach(k => walk(k, n));
  };
  tree.wurzeln.forEach(r => walk(r, null));
  tree._prep = true;
  return tree;
}
function catOf(tree, n) { return (tree.kategorien || {})[n._cat] || null; }
function colorOf(tree, n) { const c = catOf(tree, n); return c ? c.farbe : '#e2e8f0'; }

/* Welche Zweige sind nach den bisher gewählten Teilen möglich? */
function treeOptions(tree, tokens) {
  if (!tokens.length) return tree.wurzeln;
  const last = tokens[tokens.length - 1];
  if (last.kids && last.kids.length) return last.kids;
  for (let i = tokens.length - 1; i >= 0; i--) {
    if (STRUCT.has(tokens[i].k)) return (tokens[i].kids || []).filter(n => !tokens.includes(n));
  }
  return [];
}
/* Lösungstext wie "git commit -m <nachricht>" in Knoten übersetzen (gleiche Regeln wie beim Bauen). */
function parseSolution(tree, text) {
  const out = [];
  for (const t of text.trim().split(/\s+/)) {
    const n = treeOptions(tree, out).find(o => o.t === t);
    if (!n) throw new Error(`Lösung passt nicht zum Baum: "${text}" bei "${t}"`);
    out.push(n);
  }
  return out;
}
/* Richtig, wenn Programm/Befehl/Unterbefehl in gleicher Reihenfolge und Flags/Werte vollständig (Reihenfolge egal). */
function sameCommand(a, b) {
  const s = x => x.filter(n => STRUCT.has(n.k));
  const sa = s(a), sb = s(b);
  if (sa.length !== sb.length || sa.some((n, i) => n !== sb[i])) return false;
  const ra = a.filter(n => !STRUCT.has(n.k)), rb = b.filter(n => !STRUCT.has(n.k));
  return ra.length === rb.length && ra.every(n => rb.includes(n));
}
function shown(n, task) { return n.k === 'arg' ? ((task && task.werte && task.werte[n.t]) || n.beispiel || n.t) : n.t; }

function chip(tree, n, task, extra = '') {
  return `<span class="tok lv-${n.k}" style="--c:${colorOf(tree, n)}" ${extra}>${esc(shown(n, task))}</span>`;
}
function cmdLine(tree, tokens, task) {
  return tokens.length ? tokens.map(n => chip(tree, n, task)).join(' ') : '<span class="muted">Wähle oben den ersten Teil</span>';
}
function infoHTML(tree, n) {
  const c = catOf(tree, n);
  return `<div class="info-head">${chip(tree, n, null)}<span class="badge">${LEVEL_NAMES[n.k]}</span>${c ? `<span class="badge" style="color:${c.farbe}">${esc(c.name)}</span>` : ''}</div>
    <div class="label">Steht für</div><div>${esc(n.full)}</div>
    <div class="label">Warum gibt es das?</div><div>${esc(n.why)}</div>
    ${n.where ? `<div class="label">Wann brauchst du es?</div><div>${esc(n.where)}</div>` : ''}`;
}
function legend(tree) {
  prepTree(tree);
  const cats = Object.values(tree.kategorien || {}).map(c =>
    `<div class="leg"><span class="dot" style="background:${c.farbe}"></span><b>${esc(c.name)}</b> <span class="muted">${esc(c.bedeutung)}</span></div>`).join('');
  const lv = ['prog', 'cmd', 'sub', 'flag', 'arg'].map(k =>
    `<span class="tok lv-${k}" style="--c:#4ade80">${esc({ prog: 'git', cmd: 'commit', sub: 'pop', flag: '-m', arg: '<wert>' }[k])}</span> <span class="muted small">${LEVEL_NAMES[k]}</span>`).join('<br>');
  return `<div class="card"><p class="small"><b>Farbe = wofür.</b> Jeder Befehl trägt die Farbe seiner Aufgabe, seine Flags und Werte erben sie.</p>${cats}
    <p class="small" style="margin-top:12px"><b>Form = Ebene.</b></p>${lv}</div>`;
}
function fullTree(tree) {
  prepTree(tree);
  const node = n => `<li style="--c:${colorOf(tree, n)}"><details><summary>${chip(tree, n, null)} <span class="muted small">${esc(n.full)}</span></summary>
      <div class="tree-info">${esc(n.why)}${n.where ? `<br><span class="muted">Wann: ${esc(n.where)}</span>` : ''}</div>
      ${n.kids ? `<ul class="tree">${n.kids.map(node).join('')}</ul>` : ''}</details></li>`;
  return `<ul class="tree root">${tree.wurzeln.map(node).join('')}</ul>`;
}

/* Der Baukasten. task = null: freies Üben. onDone(ok) wird nach dem Prüfen und "Weiter" aufgerufen. */
function mountBuilder(el, tree, task, onDone) {
  prepTree(tree);
  const tokens = [];
  let opts = [], focus = 0, checked = false;

  el.innerHTML = `
    ${task ? `<div class="card task"><div class="label">Aufgabe</div><h3>${esc(task.aufgabe)}</h3></div>` : ''}
    <div class="path" id="b-path"></div>
    <div class="fan-label"><span id="b-fan">Nächste Zweige</span><span class="muted small">wischen, dann wählen</span></div>
    <div class="car" id="b-car"></div>
    <div class="card info" id="b-info"></div>
    <div id="b-result"></div>
    <div class="cmdbar" id="b-bar">
      <div class="line mono"><span class="prompt">$</span> <span id="b-line"></span></div>
      <div class="row">
        <button class="btn" id="b-back" aria-label="Letzten Teil entfernen">⌫ Zurück</button>
        <button class="btn primary" id="b-ok">${task ? 'Prüfen' : 'Neu'}</button>
      </div>
    </div>`;
  const $ = id => el.querySelector('#' + id);
  const car = $('b-car');

  const renderPath = () => {
    $('b-path').innerHTML = tokens.map((n, i) => `<div class="step" style="--i:${Math.min(i, 5)};--c:${colorOf(tree, n)}">
        ${chip(tree, n, task)}<span class="muted small">${LEVEL_NAMES[n.k]} · ${esc(n.full)}</span></div>`).join('');
    $('b-line').innerHTML = cmdLine(tree, tokens, task);
  };
  const renderInfo = () => {
    const n = opts[focus];
    $('b-info').hidden = checked;
    $('b-info').innerHTML = n ? infoHTML(tree, n) + `<button class="btn primary" id="b-pick" style="margin-top:12px">Wählen: ${esc(shown(n, task))}</button>`
      : `<p class="muted">Hier geht der Pfad nicht weiter. ${task ? 'Tippe auf Prüfen.' : 'Fertig gebaut.'}</p>`;
    const b = $('b-pick'); if (b) b.onclick = () => pick(n);
    car.querySelectorAll('.opt-chip').forEach((c, i) => c.classList.toggle('on', i === focus));
  };
  const renderOptions = () => {
    opts = checked ? [] : treeOptions(tree, tokens);
    focus = 0;
    $('b-fan').textContent = tokens.length ? `Zweige nach „${shown(tokens[tokens.length - 1], task)}“` : 'Womit fängt der Befehl an?';
    car.innerHTML = opts.map((n, i) => `<button class="opt-chip" data-i="${i}" style="--c:${colorOf(tree, n)}">${chip(tree, n, task)}<span class="small muted">${LEVEL_NAMES[n.k]}</span></button>`).join('');
    car.scrollLeft = 0;
    renderInfo();
  };
  const pick = n => { if (checked) return; tokens.push(n); renderPath(); renderOptions(); };

  // Das Element in der Mitte des Wischbereichs ist ausgewählt.
  let raf = 0;
  car.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const mid = car.getBoundingClientRect().left + car.clientWidth / 2;
      let best = 0, d = Infinity;
      car.querySelectorAll('.opt-chip').forEach((c, i) => { const r = c.getBoundingClientRect(); const dd = Math.abs(r.left + r.width / 2 - mid); if (dd < d) { d = dd; best = i; } });
      if (best !== focus) { focus = best; renderInfo(); }
    });
  });
  car.addEventListener('click', e => {
    const c = e.target.closest('.opt-chip'); if (!c) return;
    const i = +c.dataset.i;
    if (i === focus) pick(opts[i]);
    else { focus = i; renderInfo(); c.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }
  });
  el.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      focus = Math.max(0, Math.min(opts.length - 1, focus + (e.key === 'ArrowRight' ? 1 : -1)));
      const c = car.querySelectorAll('.opt-chip')[focus]; if (c) c.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      renderInfo();
    }
  });
  $('b-back').onclick = () => { if (checked) return; tokens.pop(); renderPath(); renderOptions(); };
  $('b-ok').onclick = () => {
    if (!task) { tokens.length = 0; renderPath(); renderOptions(); return; }
    if (checked) { onDone && onDone(lastOk); return; }
    const sol = parseSolution(tree, task.loesung);
    lastOk = sameCommand(tokens, sol);
    checked = true;
    $('b-result').innerHTML = `<div class="card explain ${lastOk ? 'ok' : 'nok'}">
      <div>${lastOk ? '✅ Richtig.' : '❌ Nicht ganz. So geht es:'}</div>
      ${lastOk ? '' : `<div class="line mono" style="margin:8px 0"><span class="prompt">$</span> ${cmdLine(tree, sol, task)}</div>`}
      <div>${esc(task.erklaerung || '')}</div></div>`;
    $('b-ok').textContent = 'Weiter';
    $('b-back').disabled = true;
    renderOptions();
  };
  let lastOk = false;
  renderPath();
  renderOptions();
}
