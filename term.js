/* Terminal-Simulation mit Kreismenü (einhändig) und Storylines.
 * - Dateisystem und ein kleines Git laufen nur im Speicher, nichts verlässt das Handy.
 * - Befehle kommen aus den Befehlsbäumen (content/<thema>/tree.json), Werte (Dateien, Ordner) aus dem Dateisystem.
 * - Storylines: content/terminal/szenarien.json plus Szenarien aus importierten Modulpaketen
 */
'use strict';

const HOME = '/home/caio';
const HOST = 'robopi';
const RING_MAX = 8;

/* ---------- Dateisystem ---------- */
function mkFs(spec) {
  const dir = obj => ({ d: true, k: Object.fromEntries(Object.entries(obj || {}).map(([n, v]) => [n, typeof v === 'string' ? { d: false, c: v } : dir(v)])) });
  const root = dir({ home: { caio: {} } });
  root.k.home.k.caio = dir(spec);
  return root;
}
function norm(path, cwd) {
  if (!path) return cwd;
  let p = path.replace(/^~(?=\/|$)/, HOME);
  if (!p.startsWith('/')) p = cwd + '/' + p;
  const out = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop(); else out.push(part);
  }
  return '/' + out.join('/');
}
function getNode(root, abs) {
  let n = root;
  for (const part of abs.split('/').filter(Boolean)) { if (!n.d || !n.k[part]) return null; n = n.k[part]; }
  return n;
}
function parentOf(abs) { const i = abs.lastIndexOf('/'); return [abs.slice(0, i) || '/', abs.slice(i + 1)]; }
function pretty(abs) { return abs === HOME ? '~' : abs.startsWith(HOME + '/') ? '~' + abs.slice(HOME.length) : abs; }

/* ---------- Shell ---------- */
function newShell(start) {
  return { fs: mkFs(start.fs), cwd: norm(start.cwd || '~', HOME), git: null };
}
function splitArgs(line) {
  const out = []; let cur = '', q = null, has = false;
  for (const ch of line.trim()) {
    if (q) { if (ch === q) q = null; else cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; has = true; continue; }
    if (/\s/.test(ch)) { if (cur || has) { out.push(cur); cur = ''; has = false; } continue; }
    cur += ch;
  }
  if (cur || has) out.push(cur);
  return out;
}
/* Führt eine Zeile aus. Rückgabe: { out: Text, ok: bool, clear?: bool } */
function run(sh, line) {
  const a = splitArgs(line);
  if (!a.length) return { out: '', ok: true };
  const [cmd, ...rest] = a;
  const flags = rest.filter(x => /^-/.test(x)), args = rest.filter(x => !/^-/.test(x));
  const has = f => flags.some(x => x === f || (x.length > 2 && !x.startsWith('--') && x.includes(f.slice(1))));
  const err = m => ({ out: m, ok: false });
  const P = p => norm(p, sh.cwd);
  switch (cmd) {
    case 'pwd': return { out: sh.cwd, ok: true };
    case 'ls': {
      const target = args[0] ? P(args[0]) : sh.cwd, n = getNode(sh.fs, target);
      if (!n) return err(`ls: Zugriff auf '${args[0]}' nicht möglich: Datei oder Verzeichnis nicht gefunden`);
      if (!n.d) return { out: args[0], ok: true };
      let names = Object.keys(n.k).sort();
      if (has('-a')) names = ['.', '..', ...names]; else names = names.filter(x => !x.startsWith('.'));
      if (has('-l')) return { out: names.map(x => { const e = n.k[x] || { d: true }; return `${e.d ? 'drwxr-xr-x' : '-rw-r--r--'} 1 caio caio ${String(e.d ? 4096 : (e.c || '').length).padStart(5)} Dez 16 09:00 ${x}`; }).join('\n'), ok: true, html: true };
      return { out: names.map(x => (n.k[x] && n.k[x].d) || x === '.' || x === '..' ? `<dir>${x}</dir>` : x).join('  '), ok: true, html: true };
    }
    case 'cd': {
      const t = P(args[0] || '~'), n = getNode(sh.fs, t);
      if (!n) return err(`cd: ${args[0]}: Datei oder Verzeichnis nicht gefunden`);
      if (!n.d) return err(`cd: ${args[0]}: Ist kein Verzeichnis`);
      sh.cwd = t; return { out: '', ok: true };
    }
    case 'cat': {
      if (!args[0]) return err('cat: Dateiname fehlt');
      const n = getNode(sh.fs, P(args[0]));
      if (!n) return err(`cat: ${args[0]}: Datei oder Verzeichnis nicht gefunden`);
      if (n.d) return err(`cat: ${args[0]}: Ist ein Verzeichnis`);
      return { out: n.c, ok: true };
    }
    case 'echo': return { out: args.join(' '), ok: true };
    case 'mkdir': {
      if (!args.length) return err('mkdir: Operand fehlt');
      for (const x of args) {
        const t = P(x);
        if (getNode(sh.fs, t)) { if (has('-p')) continue; return err(`mkdir: das Verzeichnis „${x}“ kann nicht angelegt werden: Die Datei existiert bereits`); }
        if (has('-p')) { let cur = sh.fs; for (const part of t.split('/').filter(Boolean)) { cur.k[part] = cur.k[part] || { d: true, k: {} }; cur = cur.k[part]; } continue; }
        const [pp, name] = parentOf(t), par = getNode(sh.fs, pp);
        if (!par || !par.d) return err(`mkdir: das Verzeichnis „${x}“ kann nicht angelegt werden: Datei oder Verzeichnis nicht gefunden`);
        par.k[name] = { d: true, k: {} };
      }
      return { out: '', ok: true };
    }
    case 'touch': {
      if (!args.length) return err('touch: Dateioperand fehlt');
      for (const x of args) {
        const t = P(x); if (getNode(sh.fs, t)) continue;
        const [pp, name] = parentOf(t), par = getNode(sh.fs, pp);
        if (!par) return err(`touch: '${x}' kann nicht berührt werden: Datei oder Verzeichnis nicht gefunden`);
        par.k[name] = { d: false, c: '' };
      }
      return { out: '', ok: true };
    }
    case 'cp': case 'mv': {
      if (args.length < 2) return err(`${cmd}: Fehlender Zieldatei-Operand`);
      const src = P(args[0]), n = getNode(sh.fs, src);
      if (!n) return err(`${cmd}: Aufruf von stat für '${args[0]}' nicht möglich: Datei oder Verzeichnis nicht gefunden`);
      if (cmd === 'cp' && n.d && !has('-r')) return err(`cp: -r nicht angegeben; Verzeichnis '${args[0]}' wird ausgelassen`);
      let dst = P(args[1]); const dn = getNode(sh.fs, dst);
      if (dn && dn.d) dst = dst + '/' + parentOf(src)[1];
      if (dst === src || dst.startsWith(src + '/')) return err(`${cmd}: '${args[0]}' kann nicht in sich selbst verschoben werden`);
      const [pp, name] = parentOf(dst), par = getNode(sh.fs, pp);
      if (!par || !par.d) return err(`${cmd}: '${args[1]}': Datei oder Verzeichnis nicht gefunden`);
      par.k[name] = cmd === 'cp' ? JSON.parse(JSON.stringify(n)) : n;
      if (cmd === 'mv') { const [sp, sn] = parentOf(src); delete getNode(sh.fs, sp).k[sn]; }
      return { out: '', ok: true };
    }
    case 'rm': {
      if (!args.length) return err('rm: Operand fehlt');
      for (const x of args) {
        const t = P(x), n = getNode(sh.fs, t);
        if (!n) return err(`rm: '${x}' kann nicht entfernt werden: Datei oder Verzeichnis nicht gefunden`);
        if (n.d && !has('-r')) return err(`rm: '${x}' kann nicht entfernt werden: Ist ein Verzeichnis (dafür braucht es -r)`);
        const [pp, name] = parentOf(t); delete getNode(sh.fs, pp).k[name];
      }
      return { out: '', ok: true };
    }
    case 'clear': return { out: '', ok: true, clear: true };
    case 'git': return runGit(sh, rest);
    case 'help': return { out: 'Nutze das Kreismenü unten: Finger auflegen, in Richtung eines Befehls ziehen, loslassen.', ok: true };
    default: return err(`${cmd}: Befehl nicht gefunden`);
  }
}

/* ---------- Kleines Git ---------- */
function repoFiles(sh, root) {
  const out = [];
  const walk = (n, p) => { for (const [k, v] of Object.entries(n.k)) { if (k === '.git') continue; if (v.d) walk(v, p + k + '/'); else out.push(p + k); } };
  walk(getNode(sh.fs, root), '');
  return out;
}
function findRepo(sh) {
  if (!sh.git) return null;
  return (sh.cwd === sh.git.root || sh.cwd.startsWith(sh.git.root + '/')) ? sh.git : null;
}
function runGit(sh, a) {
  const [sub, ...rest] = a;
  const err = m => ({ out: m, ok: false });
  const flags = rest.filter(x => /^-/.test(x)), args = rest.filter(x => !/^-/.test(x));
  if (!sub) return { out: 'Verwendung: git <befehl> [<argumente>]', ok: false };
  if (sub === 'init') {
    if (findRepo(sh)) return { out: `Leeres Git-Repository in ${sh.git.root}/.git/ neu initialisiert`, ok: true };
    sh.git = { root: sh.cwd, staged: new Set(), tracked: new Set(), commits: [], branch: 'main', branches: { main: -1 } };
    getNode(sh.fs, sh.cwd).k['.git'] = { d: true, k: {} };
    return { out: `Leeres Git-Repository in ${sh.cwd}/.git/ initialisiert`, ok: true };
  }
  if (sub === 'config') return { out: '', ok: true };
  const g = findRepo(sh);
  if (!g) return err('fatal: Kein Git-Repository (oder irgendeines der Elternverzeichnisse): .git');
  const files = repoFiles(sh, g.root);
  const rel = p => norm(p, sh.cwd).slice(g.root.length + 1);
  switch (sub) {
    case 'status': {
      const st = [...g.staged], un = files.filter(f => !g.tracked.has(f) && !g.staged.has(f));
      if (flags.includes('-s') || flags.includes('--short')) return { out: [...st.map(f => `A  ${f}`), ...un.map(f => `?? ${f}`)].join('\n') || '', ok: true };
      let o = `Auf Branch ${g.branch}\n`;
      if (!g.commits.length) o += '\nNoch keine Commits\n';
      if (st.length) o += '\nZum Commit vorgemerkte Änderungen:\n' + st.map(f => `\tneue Datei:     ${f}`).join('\n') + '\n';
      if (un.length) o += '\nUnversionierte Dateien:\n' + un.map(f => `\t${f}`).join('\n') + '\n\n(benutze "git add <Datei>...", um sie vorzumerken)';
      if (!st.length && !un.length) o += '\nnichts zu committen, Arbeitsverzeichnis unverändert';
      return { out: o, ok: true };
    }
    case 'add': {
      if (!args.length) return err('Nichts angegeben, nichts hinzugefügt.');
      for (const x of args) {
        if (x === '.') { files.filter(f => !g.tracked.has(f)).forEach(f => g.staged.add(f)); continue; }
        const r = rel(x);
        if (!files.includes(r)) return err(`fatal: Pfadspezifikation '${x}' stimmt mit keinen Dateien überein`);
        if (!g.tracked.has(r)) g.staged.add(r);
      }
      return { out: '', ok: true };
    }
    case 'commit': {
      const mi = rest.indexOf('-m');
      if (mi < 0 || !rest[mi + 1]) return err('Abbruch: In der Simulation bitte eine Nachricht mit -m angeben.');
      if (!g.staged.size) return err(`Auf Branch ${g.branch}\nnichts zum Committen vorgemerkt (benutze "git add")`);
      const id = Math.random().toString(16).slice(2, 9);
      g.commits.push({ id, msg: rest[mi + 1], branch: g.branch, n: g.staged.size });
      g.staged.forEach(f => g.tracked.add(f));
      const n = g.staged.size; g.staged.clear();
      g.branches[g.branch] = g.commits.length - 1;
      return { out: `[${g.branch}${g.commits.length === 1 ? ' (Basis-Commit)' : ''} ${id}] ${rest[mi + 1]}\n ${n} Datei${n > 1 ? 'en' : ''} geändert`, ok: true };
    }
    case 'log': {
      if (!g.commits.length) return err(`fatal: Ihr aktueller Branch '${g.branch}' hat noch keine Commits`);
      const list = g.commits.slice().reverse();
      if (flags.includes('--oneline')) return { out: list.map((c, i) => `${c.id} ${i === 0 ? `(HEAD -> ${g.branch}) ` : ''}${c.msg}`).join('\n'), ok: true };
      return { out: list.map(c => `commit ${c.id}\nAuthor: Caio\n\n    ${c.msg}\n`).join('\n'), ok: true };
    }
    case 'switch': {
      if (flags.includes('-c')) {
        const name = args[0]; if (!name) return err('fatal: fehlender Branch-Name');
        if (g.branches[name] !== undefined) return err(`fatal: Ein Branch namens '${name}' existiert bereits.`);
        g.branches[name] = g.branches[g.branch]; g.branch = name;
        return { out: `Zu neuem Branch '${name}' gewechselt`, ok: true };
      }
      const name = args[0];
      if (g.branches[name] === undefined) return err(`fatal: ungültige Referenz: ${name}`);
      g.branch = name; return { out: `Zu Branch '${name}' gewechselt`, ok: true };
    }
    case 'branch': {
      if (flags.includes('-d')) { const n = args[0]; if (n === g.branch) return err(`Fehler: Branch '${n}' ist ausgecheckt`); delete g.branches[n]; return { out: `Branch ${n} entfernt.`, ok: true }; }
      if (args[0]) { g.branches[args[0]] = g.branches[g.branch]; return { out: '', ok: true }; }
      return { out: Object.keys(g.branches).map(b => (b === g.branch ? '* ' : '  ') + b).join('\n'), ok: true };
    }
    case 'merge': return { out: `Aktualisiere ... Fast-forward (in der Simulation vereinfacht)`, ok: true };
    case 'diff': return { out: '', ok: true };
    case 'restore': { if (flags.includes('--staged')) args.forEach(x => g.staged.delete(rel(x))); return { out: '', ok: true }; }
    case 'stash': return { out: 'Keine lokalen Änderungen zum Speichern', ok: true };
    case 'push': case 'pull': case 'fetch': case 'clone': case 'remote':
      return { out: `In der Simulation gibt es kein Netzwerk. git ${sub} würde hier mit GitHub sprechen.`, ok: true };
    default: return err(`git: '${sub}' ist kein Git-Befehl.`);
  }
}

/* ---------- Ziele der Storyline ---------- */
function goalMet(sh, z, lastArgv, lastOk) {
  const ex = p => !!getNode(sh.fs, norm(p, HOME));
  if (z.befehl) {
    const want = splitArgs(z.befehl);
    if (!lastOk || !lastArgv.length || lastArgv[0] !== want[0]) return false;
    if (!want.every(w => lastArgv.includes(w))) return false;
  }
  if (z.cwd && sh.cwd !== norm(z.cwd, HOME)) return false;
  if (z.existiert && !ex(z.existiert)) return false;
  if (z.ordner) { const n = getNode(sh.fs, norm(z.ordner, HOME)); if (!n || !n.d) return false; }
  if (z.fehlt && ex(z.fehlt)) return false;
  if (z.git_init && !(sh.git && sh.git.root === norm(z.git_init, HOME))) return false;
  if (z.staged_min && !(sh.git && sh.git.staged.size >= z.staged_min)) return false;
  if (z.commits_min && !(sh.git && sh.git.commits.length >= z.commits_min)) return false;
  if (z.branch && !(sh.git && sh.git.branch === z.branch)) return false;
  return true;
}

/* ---------- Optionen fürs Kreismenü ---------- */
function valuesFor(sh, quelle, scen) {
  const here = getNode(sh.fs, sh.cwd) || { k: {} };
  const ent = Object.entries(here.k).filter(([n]) => !n.startsWith('.'));
  const dirs = ent.filter(([, v]) => v.d).map(([n]) => n), files = ent.filter(([, v]) => !v.d).map(([n]) => n);
  const homeDirs = sh.cwd === HOME ? [] : Object.entries(getNode(sh.fs, HOME).k).filter(([n, v]) => v.d && !n.startsWith('.')).map(([n]) => '~/' + n);
  const names = (scen && scen.namen) || [], texts = (scen && scen.texte) || [];
  const uniq = a => [...new Set(a)];
  switch (quelle) {
    case 'ordner': return uniq([...dirs, '..', '~', ...homeDirs]);
    case 'dateien': return files;
    case 'eintraege': return [...files, ...dirs];
    case 'ziel': return uniq([...dirs, '..', '~', ...homeDirs, ...names.filter(n => !here.k[n])]);
    case 'neu': return names.filter(n => !here.k[n] && !(sh.git && sh.git.branches[n] !== undefined));
    case 'text': return texts.length ? texts : ['"Hallo"'];
    case 'branch': return sh.git ? Object.keys(sh.git.branches) : [];
    default: return [];
  }
}
/* Baut die Auswahl für den nächsten Ring. toks = [{n, v}] */
function ringItems(env, sh, toks, scen) {
  let raw;
  if (!toks.length) raw = env.roots;
  else {
    const last = toks[toks.length - 1].n;
    if (last.kids && last.kids.length) raw = last.kids;
    else {
      const ctx = [...toks].reverse().find(t => STRUCT.has(t.n.k));
      raw = ctx ? (ctx.n.kids || []).filter(n => !toks.some(t => t.n === n)) : [];
    }
    // Werte aus dem Dateisystem nur in Reihenfolge anbieten (erst Quelle, dann Ziel).
    const firstQ = raw.find(n => n.k === 'arg' && n.quelle);
    raw = raw.filter(n => !(n.k === 'arg' && n.quelle) || n === firstQ);
  }
  let items = [];
  for (const n of raw) {
    if (n.k === 'arg' && n.quelle) {
      valuesFor(sh, n.quelle, scen).forEach(v => items.push({ type: 'tok', n, v }));
      items.push({ type: 'type', n, label: '⌨ ' + n.t });
    } else items.push({ type: 'tok', n, v: n.t });
  }
  if (toks.length) items.unshift({ type: 'run', label: '⏎ Los' });
  // Zu viele für einen Ring: gruppieren (oben nach Kategorie, sonst nach Ebene).
  const room = RING_MAX;
  if (items.length > room) {
    const keep = items.filter(i => i.type !== 'tok');
    const toksI = items.filter(i => i.type === 'tok');
    const keyOf = i => i.n.k === 'arg' ? 'Werte' : i.n.k === 'flag' ? 'Flags' : (i.n._cat || i.n.t);
    const groups = new Map();
    toksI.forEach(i => { const k = keyOf(i); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); });
    items = [...keep];
    for (const [k, list] of groups) {
      if (list.length === 1) { items.push(list[0]); continue; }
      const cat = env.cats[k];
      const chunks = [];
      for (let i = 0; i < list.length; i += room - 1) chunks.push(list.slice(i, i + room - 1));
      chunks.forEach((ch, ci) => items.push({ type: 'group', label: (cat ? cat.name : k) + (chunks.length > 1 ? ` ${ci + 1}` : ''), color: cat ? cat.farbe : '#94a3b8', items: ch, cat }));
    }
  }
  return items;
}

/* ---------- Ansicht ---------- */
async function loadEnv(themen) {
  const trees = await Promise.all(themen.map(t => moduleFile(t, 'tree.json').then(prepTree)));
  const env = { roots: [], cats: {} };
  trees.forEach(tr => { env.roots.push(...tr.wurzeln.filter(r => r.t !== 'gh')); Object.assign(env.cats, tr.kategorien || {}); });
  env.color = n => (env.cats[n._cat] || {}).farbe || '#e2e8f0';
  return env;
}

async function viewTerminalList() {
  setHeader('Terminal-Training', '#/');
  const data = { szenarien: await loadSzenarien() };
  h(`<p class="muted">Ein simuliertes Linux-Terminal. Unten ist dein Kreismenü: Finger auflegen, in Richtung eines Befehls ziehen, loslassen. Weiter nach außen ziehen öffnet den nächsten Ring. Tippen geht natürlich auch.</p>
    ${data.szenarien.map(s => { const done = (store.items[`term:${s.id}`] || {}).right; return `<button class="btn" data-go="#/terminal/${s.id}"><b>${esc(s.titel)}</b> ${done ? '✅' : ''}<br><span class="muted small">${esc(s.intro)}</span></button>`; }).join('')}
    <button class="btn" data-go="#/terminal/frei"><b>Freies Terminal</b><br><span class="muted small">Ohne Aufgabe ausprobieren, Linux und Git.</span></button>`);
}

async function viewTerminal(id) {
  const data = { szenarien: await loadSzenarien() };
  const scen = data.szenarien.find(s => s.id === id) || null;
  const themen = scen ? scen.themen : ['linux', 'git'];
  const env = await loadEnv(themen);
  const start = scen ? scen.start : { cwd: '~', fs: { robo: { 'motor.py': 'print("Motor läuft")' }, downloads: { 'notizen.txt': 'Akku laden' } } };
  const sh = newShell(start);
  const free = scen || { namen: ['projekt', 'test.py', 'feature/neu'], texte: ['"Test"'] };
  setHeader(scen ? scen.titel : 'Freies Terminal', '#/terminal');
  document.body.classList.add('term-mode');
  let step = 0;
  const toks = [];

  $view.innerHTML = `<div class="term-wrap">
    ${scen ? `<div class="mission" id="t-mis"></div>` : ''}
    <div class="term mono" id="t-out"></div>
    <div class="pad" id="t-pad">
      <div class="pad-info" id="t-info"><span class="muted">Finger auflegen und ziehen. Doppeltippen auf ⌨ öffnet die Tastatur.</span></div>
      <div class="pad-btns">
        <button class="btn" id="t-del">⌫</button>
        <button class="btn" id="t-kb">⌨ Tippen</button>
        <button class="btn primary" id="t-run">⏎ Los</button>
      </div>
      <div class="ring" id="t-ring" hidden></div>
    </div></div>`;
  const $o = document.getElementById('t-out'), $pad = document.getElementById('t-pad'), $ring = document.getElementById('t-ring'), $info = document.getElementById('t-info');
  const prompt = () => `<span class="pr-u">caio@${HOST}</span>:<span class="pr-p">${esc(pretty(sh.cwd))}</span>$`;
  const tokHTML = t => `<span class="tok lv-${t.n.k}" style="--c:${env.color(t.n)}">${esc(t.v)}</span>`;
  const lineText = () => toks.map(t => /\s/.test(t.v) && !/^["']/.test(t.v) ? `"${t.v}"` : t.v).join(' ');

  const renderLine = () => {
    let cur = document.getElementById('t-cur');
    if (!cur) { $o.insertAdjacentHTML('beforeend', `<div class="tl" id="t-cur"></div>`); cur = document.getElementById('t-cur'); }
    cur.innerHTML = `${prompt()} ${toks.map(tokHTML).join(' ')}<span class="caret"></span><input id="t-in" class="t-in" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Befehl tippen">`;
    const inp = document.getElementById('t-in');
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const v = inp.value; inp.value = ''; execute(toks.length ? lineText() + (v ? ' ' + v : '') : v); } });
    $o.scrollTop = $o.scrollHeight;
  };
  const renderMission = (msg) => {
    if (!scen) return;
    const s = scen.schritte[step];
    document.getElementById('t-mis').innerHTML = s
      ? `<div class="small muted">Auftrag ${step + 1} von ${scen.schritte.length}${msg ? ' · ' + msg : ''}</div><div class="mis-text">${esc(s.auftrag)}</div><button class="link" id="t-tip">Tipp zeigen</button><span id="t-tipv" class="mono small"></span>`
      : `<div class="mis-text">🏆 Geschafft! ${esc(scen.titel)} ist abgeschlossen.</div><button class="btn primary" data-go="#/terminal" style="margin-top:8px">Zur Übersicht</button>`;
    const tip = document.getElementById('t-tip');
    if (tip) tip.onclick = () => { document.getElementById('t-tipv').textContent = ' ' + s.tipp; };
  };
  const execute = text => {
    const cur = document.getElementById('t-cur');
    if (cur) cur.remove();
    const argv = splitArgs(text);
    const r = run(sh, text);
    if (r.clear) $o.innerHTML = '';
    else {
      $o.insertAdjacentHTML('beforeend', `<div class="tl">${prompt()} ${toks.length ? toks.map(tokHTML).join(' ') : esc(text)}</div>`);
      if (r.out) $o.insertAdjacentHTML('beforeend', `<pre class="to ${r.ok ? '' : 'bad'}">${r.html ? esc(r.out).replace(/&lt;dir&gt;(.*?)&lt;\/dir&gt;/g, '<span class="dirn">$1</span>') : esc(r.out)}</pre>`);
    }
    toks.length = 0;
    if (scen && scen.schritte[step] && goalMet(sh, scen.schritte[step].ziel, argv, r.ok)) {
      step++;
      $o.insertAdjacentHTML('beforeend', `<div class="tok-ok">✅ Auftrag erfüllt</div>`);
      if (step >= scen.schritte.length) { const k = `term:${scen.id}`; store.items[k] = Object.assign(store.items[k] || {}, { right: 1, last: today() }); save(); markLearnedToday(); }
      renderMission();
    }
    renderLine();
    $info.innerHTML = `<span class="muted">${r.ok ? 'Ausgeführt.' : 'Fehler, lies die rote Meldung.'} Weiter mit dem Kreismenü.</span>`;
  };
  const addTok = (n, v) => { toks.push({ n, v }); renderLine(); };
  const askType = (n) => {
    const inp = document.getElementById('t-in'); inp.focus();
    inp.placeholder = n ? n.t : '';
    $info.innerHTML = `<span class="muted">Tippe ${n ? esc(n.full) : 'den Befehl'} und drücke Enter.</span>`;
  };

  /* --- Kreismenü --- */
  let ring = null; // { cx, cy, items, hi }
  const R = 92;
  const showInfo = it => {
    if (!it) { $info.innerHTML = '<span class="muted">Loslassen in der Mitte bricht ab.</span>'; return; }
    if (it.type === 'tok') {
      const c = env.cats[it.n._cat];
      $info.innerHTML = `<div class="info-head">${tokHTML(it)}<span class="badge">${LEVEL_NAMES[it.n.k]}</span>${c ? `<span class="badge" style="color:${c.farbe}">${esc(c.name)}</span>` : ''}</div>
        <div class="small"><b>${esc(it.n.full)}</b> · ${esc(it.n.why)}</div>`;
    } else if (it.type === 'group') $info.innerHTML = `<b style="color:${it.color}">${esc(it.label)}</b> <span class="muted small">${it.cat ? esc(it.cat.bedeutung) : ''} Weiter nach außen ziehen.</span>`;
    else if (it.type === 'run') $info.innerHTML = `<b>⏎ Ausführen:</b> <span class="mono">${esc(lineText())}</span>`;
    else $info.innerHTML = `<b>⌨ Selbst tippen</b> <span class="muted small">${esc(it.n.full)}</span>`;
  };
  const drawRing = () => {
    const { cx, cy, items, hi } = ring;
    const n = items.length;
    $ring.hidden = false;
    $ring.style.left = cx + 'px'; $ring.style.top = cy + 'px';
    $ring.innerHTML = `<div class="ring-center">${toks.length ? '✕' : '●'}</div>` + items.map((it, i) => {
      const ang = -Math.PI / 2 + i * 2 * Math.PI / n;
      const x = Math.cos(ang) * R, y = Math.sin(ang) * R;
      const color = it.type === 'tok' ? env.color(it.n) : it.type === 'group' ? it.color : '#e2e8f0';
      const label = it.type === 'tok' ? it.v : it.label;
      const cls = it.type === 'tok' ? `tok lv-${it.n.k}` : `tok ring-${it.type}`;
      return `<div class="ring-item ${i === hi ? 'hi' : ''}" style="transform:translate(calc(${x}px - 50%), calc(${y}px - 50%));--c:${color}"><span class="${cls}" style="--c:${color}">${esc(label)}</span></div>`;
    }).join('');
  };
  const openRing = (x, y, items) => {
    const rect = $pad.getBoundingClientRect();
    const m = R + 34;
    const cx = Math.max(m, Math.min(rect.width - m, x)), cy = Math.max(m - 20, Math.min(rect.height - m + 20, y));
    ring = { cx, cy, items, hi: -1 };
    if (!items.length) { $info.innerHTML = '<span class="muted">Hier geht es nicht weiter. ⏎ Los führt aus.</span>'; }
    drawRing();
  };
  const choose = it => {
    if (it.type === 'tok') { addTok(it.n, it.v); return 'next'; }
    if (it.type === 'group') return 'group';
    if (it.type === 'run') { execute(lineText()); return 'done'; }
    if (it.type === 'type') { askType(it.n); return 'done'; }
  };
  const local = e => { const r = $pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const hitIndex = (x, y) => {
    const dx = x - ring.cx, dy = y - ring.cy, d = Math.hypot(dx, dy);
    if (d < 34 || !ring.items.length) return [-1, d];
    let ang = Math.atan2(dy, dx) + Math.PI / 2; if (ang < 0) ang += 2 * Math.PI;
    const n = ring.items.length;
    return [Math.round(ang / (2 * Math.PI / n)) % n, d];
  };
  let active = false;
  $pad.addEventListener('pointerdown', e => {
    if (e.target.closest('button, .pad-info')) return;
    e.preventDefault();
    $pad.setPointerCapture(e.pointerId);
    active = true;
    const [x, y] = local(e);
    openRing(x, y, ringItems(env, sh, toks, free));
  });
  $pad.addEventListener('pointermove', e => {
    if (!active || !ring) return;
    const [x, y] = local(e);
    const [i, d] = hitIndex(x, y);
    if (i !== ring.hi) { ring.hi = i; drawRing(); showInfo(ring.items[i]); if (navigator.vibrate && i >= 0) try { navigator.vibrate(5); } catch { } }
    // Weit genug nach außen gezogen: auswählen und nächsten Ring an dieser Stelle öffnen.
    if (i >= 0 && d > R + 30) {
      const it = ring.items[i];
      if (it.type === 'run' || it.type === 'type') return; // erst beim Loslassen
      const res = choose(it);
      const ang = -Math.PI / 2 + i * 2 * Math.PI / ring.items.length;
      const nx = ring.cx + Math.cos(ang) * R, ny = ring.cy + Math.sin(ang) * R;
      openRing(nx, ny, res === 'group' ? it.items : ringItems(env, sh, toks, free));
    }
  });
  const end = e => {
    if (!active) return;
    active = false;
    if (ring && ring.hi >= 0) {
      const it = ring.items[ring.hi];
      const res = choose(it);
      if (res === 'group') { const [x, y] = local(e); openRing(ring.cx, ring.cy, it.items); ring.sticky = true; return; }
    }
    ring = null; $ring.hidden = true;
  };
  $pad.addEventListener('pointerup', end);
  $pad.addEventListener('pointercancel', () => { active = false; ring = null; $ring.hidden = true; });
  // Gruppe beim Loslassen gewählt: der Ring bleibt offen, nächster Druck wählt daraus.
  $pad.addEventListener('pointerdown', e => {
    if (ring && ring.sticky && !e.target.closest('button')) {
      const [x, y] = local(e); const [i] = hitIndex(x, y);
      if (i >= 0) { const it = ring.items[i]; ring.sticky = false; const res = choose(it); if (res === 'group') openRing(ring.cx, ring.cy, it.items); else { ring = null; $ring.hidden = true; } e.stopImmediatePropagation(); active = false; }
      else { ring = null; $ring.hidden = true; }
    }
  }, true);

  document.getElementById('t-del').onclick = () => { toks.pop(); renderLine(); };
  document.getElementById('t-run').onclick = () => { const inp = document.getElementById('t-in'); const v = inp ? inp.value : ''; execute(toks.length ? lineText() + (v ? ' ' + v : '') : v); };
  document.getElementById('t-kb').onclick = () => askType(null);

  if (scen) $o.insertAdjacentHTML('beforeend', `<div class="story">📖 ${esc(scen.intro)}</div>`);
  renderMission();
  renderLine();
}
