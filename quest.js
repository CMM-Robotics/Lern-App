/* RoboLernen – Quest-Karte (Entwurf): Die Labor-Experimente als Weg auf einer Karte.
 * Daten: content/quest.json (Karten mit Knoten, Lage und Voraussetzungen), Inhalte aus content/labor.json.
 * Ansicht: #/quest (alle Karten), #/quest/<karte> (Karte), #/quest/<karte>/<experiment> (Experiment aus der Karte heraus).
 * Regeln: Ein Experiment gilt als abgeschlossen, wenn es im Labor aufgelöst ist (store.labor.aufgeloest).
 * Ein Knoten ist offen, wenn alle seine Voraussetzungen abgeschlossen sind. Offene, noch nicht abgeschlossene Knoten
 * bilden die Lernfront. Gesperrte Knoten lassen sich mit „Trotzdem öffnen“ betreten, nichts ist hart verriegelt.
 * Das Labor selbst bleibt unverändert: Die Karte liest nur dessen Fortschritt und zeigt das Experiment über Labor.ansicht.
 * Eigener Speicher: store.quest.gesehen[<karte>] = Knoten, die schon als offen gezeigt wurden (für die Freischalt-Animation).
 */
'use strict';
const Quest = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const W = 340, R = 26;

  /* ---------- Daten ---------- */
  let quest = { karten: [] }, labor = { bereiche: [], experimente: [] }, geladen = false;
  async function laden() {
    if (geladen) return;
    const [q, l] = await Promise.all(['content/quest.json', 'content/labor.json'].map(async u => {
      const r = await fetch(u);
      if (!r.ok) throw new Error(`${u}: ${r.status}`);
      return r.json();
    }));
    quest = Object.assign(quest, q); labor = Object.assign(labor, l);
    geladen = true;
  }
  const karte = id => quest.karten.find(k => k.id === id);
  const exp = id => labor.experimente.find(e => e.id === id);
  const bereich = id => labor.bereiche.find(b => b.id === id);

  const laborStand = () => (typeof store !== 'undefined' && store.labor) || { aufgeloest: {}, aufgabe: {} };
  const questStand = () => {
    if (typeof store === 'undefined') return { gesehen: {} };
    store.quest = Object.assign({ gesehen: {} }, store.quest);
    return store.quest;
  };
  const speichere = () => { if (typeof save === 'function') save(); };

  /* Zustand aller Knoten einer Karte: done (abgeschlossen), front (offen, noch nicht abgeschlossen), zu (gesperrt). */
  function zustand(k) {
    const S = laborStand(), aufgeloest = S.aufgeloest || {}, aufgabe = S.aufgabe || {};
    const knoten = k.knoten.filter(kn => exp(kn.exp)).map(kn => {
      const done = !!aufgeloest[kn.exp], offen = (kn.voraus || []).every(v => aufgeloest[v]);
      return { ...kn, e: exp(kn.exp), done, offen, status: done ? 'done' : offen ? 'front' : 'zu', aufgabe: !!aufgabe[kn.exp] };
    });
    const fertig = knoten.filter(x => x.done).length;
    return { knoten, fertig, alle: knoten.length, front: knoten.filter(x => x.status === 'front'), tor: knoten.length > 0 && fertig === knoten.length };
  }
  /* Von einem gesperrten Knoten rückwärts zum offenen Knoten, mit dem man weitermachen sollte. */
  function wegZu(z, kn, tiefe = 0) {
    const fehlt = (kn.voraus || []).map(v => z.knoten.find(x => x.exp === v)).find(x => x && !x.done);
    if (!fehlt || tiefe > 20) return kn;
    return fehlt.offen ? fehlt : wegZu(z, fehlt, tiefe + 1);
  }

  /* ---------- Karte zeichnen ---------- */
  /* Weg von unterhalb der Beschriftung des Starts bis an den oberen Rand des Ziels, damit keine Schrift überdeckt wird. */
  const kurve = (a, b) => { const y1 = a.y + R + 26, y2 = b.y - R - 6, my = (y1 + y2) / 2; return `M${a.x},${y1} C${a.x},${my} ${b.x},${my} ${b.x},${y2}`; };
  function svgKarte(k, z, neu) {
    let wege = '', knoten = '';
    const nachfolger = new Set(z.knoten.flatMap(x => x.voraus || []));
    // Wege: gegangen (beide Enden fertig), zur Lernfront (Start fertig, Ziel offen), noch im Nebel
    for (const kn of z.knoten) for (const v of kn.voraus || []) {
      const a = z.knoten.find(x => x.exp === v); if (!a) continue;
      const art = a.done && kn.done ? 'gegangen' : a.done ? 'front' : 'zu';
      wege += `<path class="q-weg q-weg-${art}" d="${kurve(a, kn)}"/>`;
    }
    if (k.tor) {
      for (const kn of z.knoten.filter(x => !nachfolger.has(x.exp))) wege += `<path class="q-weg q-weg-${kn.done ? 'gegangen' : 'zu'}" d="${kurve(kn, k.tor)}"/>`;
    }
    z.knoten.forEach((kn, i) => {
      const zeichen = kn.status === 'done' ? '✓' : kn.status === 'front' ? String(i + 1) : '🔒';
      const titel = kn.e.titel.length > 22 ? kn.e.titel.slice(0, 21) + '…' : kn.e.titel;
      knoten += `<g class="q-knoten q-${kn.status}${neu.has(kn.exp) ? ' q-neu' : ''}" data-q="${esc(kn.exp)}" transform="translate(${kn.x},${kn.y})" role="button" tabindex="0" aria-label="${esc(kn.e.titel)}">
        ${kn.status === 'front' ? `<circle class="q-puls" r="${R}"/>` : ''}
        <circle class="q-kreis" r="${R}"/>
        <text class="q-zeichen" y="${kn.status === 'zu' ? 6 : 7}">${zeichen}</text>
        ${kn.aufgabe ? `<text class="q-bonus" x="${R - 4}" y="${-R + 8}">🧮</text>` : ''}
        <text class="q-titel" y="${R + 18}">${esc(titel)}</text>
      </g>`;
    });
    if (k.tor) {
      knoten += `<g class="q-knoten q-tor ${z.tor ? 'q-done' : 'q-zu'}" data-tor="1" transform="translate(${k.tor.x},${k.tor.y})" role="button" tabindex="0" aria-label="${esc(k.tor.titel)}">
        <circle class="q-kreis" r="${R + 4}"/><text class="q-zeichen" y="8">${z.tor ? '🏁' : '🚩'}</text>
        <text class="q-titel" y="${R + 22}">${esc(k.tor.titel)}</text></g>`;
    }
    return `<svg class="q-svg" viewBox="0 0 ${W} ${k.H || 600}" width="100%">${wege}${knoten}</svg>`;
  }

  /* ---------- Fenster „Gesperrt“ ---------- */
  function schliesse() { document.querySelectorAll('.q-sheet').forEach(x => x.remove()); }
  function sperrFenster(k, z, kn) {
    schliesse();
    const ziel = wegZu(z, kn);
    const fehlt = (kn.voraus || []).map(exp).filter((e, i) => e && !laborStand().aufgeloest?.[kn.voraus[i]]);
    const box = document.createElement('div');
    box.className = 'q-sheet';
    box.innerHTML = `<div class="q-sheet-box" role="dialog" aria-label="Noch gesperrt">
      <div class="label">🔒 Noch gesperrt</div>
      <h3>${esc(kn.e.titel)}</h3>
      <p class="small muted">${esc(kn.e.frage)}</p>
      <p class="small">Es baut auf ${fehlt.map(e => `<b>${esc(e.titel)}</b>`).join(' und ')} auf. Wenn du das vorher auflöst, ergibt es mehr Sinn.</p>
      ${ziel !== kn ? `<button class="btn primary" data-go="#/quest/${esc(k.id)}/${esc(ziel.exp)}">Zuerst: ${esc(ziel.e.titel)}</button>` : ''}
      <button class="btn" data-go="#/quest/${esc(k.id)}/${esc(kn.exp)}" style="margin-top:8px">Trotzdem öffnen</button>
      <button class="link small q-abbrechen" type="button">Abbrechen</button></div>`;
    box.addEventListener('click', ev => { if (ev.target === box || ev.target.closest('.q-abbrechen') || ev.target.closest('[data-go]')) schliesse(); });
    document.body.appendChild(box);
  }
  window.addEventListener('hashchange', schliesse);

  /* ---------- Ansichten ---------- */
  async function ansicht($view, setHeader, kid, eid) {
    await laden();
    const k = kid && karte(kid);
    if (k && eid && exp(eid)) return experiment($view, setHeader, k, eid);
    if (k) return kartenAnsicht($view, setHeader, k);
    if (quest.karten.length === 1) return kartenAnsicht($view, setHeader, quest.karten[0]);
    return uebersicht($view, setHeader);
  }
  const entwurf = () => (quest.entwurf ? '<span class="q-entwurf">Entwurf</span>' : '');

  function uebersicht($view, setHeader) {
    setHeader('Quest-Karte', '#/');
    $view.innerHTML = `<div class="hero"><div class="big">🗺️ Quest-Karte ${entwurf()}</div>
      <p class="muted small">Die Labor-Experimente als Weg. Ein abgeschlossenes Experiment schaltet das nächste frei.</p></div>
      <div class="katgrid">${quest.karten.map(k => {
        const z = zustand(k);
        return `<div class="katcard" data-go="#/quest/${esc(k.id)}"><div class="kat-ic">${esc(k.icon)}</div><div class="kc-body"><h3>${esc(k.titel)}</h3>
          <p class="muted small">${esc(k.untertitel || '')}</p><div class="kc-meta muted small">${z.fertig} von ${z.alle} erforscht</div>
          <div class="bar"><i style="width:${z.alle ? Math.round(100 * z.fertig / z.alle) : 0}%"></i></div></div><span class="kc-go">›</span></div>`;
      }).join('')}</div>`;
  }

  function kartenAnsicht($view, setHeader, k) {
    setHeader(`Quest: ${k.titel}`, quest.karten.length > 1 ? '#/quest' : '#/');
    const z = zustand(k), Q = questStand();
    // Neu freigeschaltet = offen, aber noch nie als offen gezeigt. Beim allerersten Besuch keine Animation.
    const erstbesuch = !Q.gesehen[k.id];
    const gesehen = new Set(Q.gesehen[k.id] || []);
    const neu = new Set(erstbesuch ? [] : z.knoten.filter(x => x.offen && !gesehen.has(x.exp)).map(x => x.exp));
    Q.gesehen[k.id] = z.knoten.filter(x => x.offen).map(x => x.exp);
    speichere();

    const b = bereich(k.bereich);
    const naechste = z.front[0];
    const ausblick = k.ausblick && b ? b.stufen.find(s => s.nr === k.ausblick.stufe) : null;
    const neuTitel = [...neu].map(id => exp(id).titel);
    $view.innerHTML = `${neuTitel.length ? `<div class="q-banner">🔓 Neu freigeschaltet: <b>${neuTitel.map(esc).join(', ')}</b></div>` : ''}
      <div class="card q-kopf"><div class="q-kopfzeile"><span class="q-icon">${esc(k.icon)}</span><div><b>${esc(k.titel)}</b> ${entwurf()}<div class="small muted">${esc(k.untertitel || '')}</div></div></div>
        <div class="kc-meta muted small">${z.fertig} von ${z.alle} erforscht${z.knoten.some(x => x.aufgabe) ? ` · ${z.knoten.filter(x => x.aufgabe).length} 🧮 gerechnet` : ''}</div>
        <div class="bar"><i style="width:${z.alle ? Math.round(100 * z.fertig / z.alle) : 0}%"></i></div>
        ${naechste ? `<button class="btn primary" data-go="#/quest/${esc(k.id)}/${esc(naechste.exp)}" style="margin-top:12px">Lernfront: ${esc(naechste.e.titel)}</button>`
          : z.tor ? `<div class="q-geschafft">🏁 ${esc(k.tor ? k.tor.text : 'Alles erforscht.')}</div>` : ''}</div>
      <div class="q-karte">${svgKarte(k, z, neu)}</div>
      <div class="q-legende small muted"><span><i class="q-l q-l-done"></i>erforscht</span><span><i class="q-l q-l-front"></i>Lernfront</span><span><i class="q-l q-l-zu"></i>gesperrt, trotzdem antippbar</span></div>
      ${ausblick ? `<div class="card q-nebel"><div class="label">☁️ Hinter dem Tor: Stufe ${ausblick.nr}</div><b>${esc(ausblick.name)}</b>
        <p class="small muted">${esc(ausblick.ziel)}</p>
        <div class="q-nebel-liste">${(ausblick.experimente || []).map(id => exp(id)).filter(Boolean).map(e => e.titel)
          .concat((ausblick.geplant || []).map(g => g.titel)).map(t => `<span>${esc(t)}</span>`).join('')}</div>
        ${(ausblick.geplant || []).length && !(ausblick.experimente || []).length ? '<p class="small muted">Die Experimente dieser Stufe sind noch in Arbeit.</p>' : ''}</div>` : ''}
      <button class="btn" data-go="#/labor/${esc(k.bereich)}" style="margin-top:10px">🔬 Als Liste im Entdecker-Labor</button>`;

    const tippe = el => {
      if (el.dataset.tor) { if (!z.tor) { const nx = z.front[0]; if (nx) location.hash = `#/quest/${k.id}/${nx.exp}`; } return; }
      const kn = z.knoten.find(x => x.exp === el.dataset.q);
      if (!kn) return;
      if (kn.status === 'zu') sperrFenster(k, z, kn);
      else location.hash = `#/quest/${k.id}/${kn.exp}`;
    };
    $view.querySelectorAll('.q-knoten').forEach(el => {
      el.addEventListener('click', () => tippe(el));
      el.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); tippe(el); } });
    });
  }

  /* Experiment aus der Karte: Das Labor zeichnet es wie immer, die Karte ersetzt nur Kopfzeile und Navigation. */
  async function experiment($view, setHeader, k, eid) {
    if (typeof Labor === 'undefined') throw new Error('Entdecker-Labor fehlt');
    await Labor.ansicht($view, t => setHeader(t, `#/quest/${k.id}`), k.bereich, eid);
    const vorher = zustand(k), kn = vorher.knoten.find(x => x.exp === eid);
    if (!kn) return; // Experiment gehört nicht zu dieser Karte: einfach die Labor-Ansicht lassen

    if (kn.status === 'zu') {
      const ziel = wegZu(vorher, kn);
      const hin = document.createElement('div');
      hin.className = 'q-hinweis small';
      hin.innerHTML = `🔒 Noch gesperrt, du hast es trotzdem geöffnet. Empfohlen vorher: <a href="#/quest/${esc(k.id)}/${esc(ziel.exp)}">${esc(ziel.e.titel)}</a>.`;
      $view.prepend(hin);
    }
    const $nav = $view.querySelector('.lab-nav');
    const zeigeNav = () => {
      if (!$nav) return;
      const z = zustand(k), self = z.knoten.find(x => x.exp === eid), weiter = z.front.find(x => x.exp !== eid);
      $nav.innerHTML = `<button class="btn" data-go="#/quest/${esc(k.id)}">‹ Zur Karte</button>
        ${self.done && weiter ? `<button class="btn primary q-weiter" data-go="#/quest/${esc(k.id)}/${esc(weiter.exp)}">Weiter: ${esc(weiter.e.titel)} ›</button>`
          : self.done && z.tor ? `<button class="btn primary q-weiter" data-go="#/quest/${esc(k.id)}">🏁 Stufe geschafft ›</button>`
          : '<span class="small muted q-nav-hin">Auflösen schaltet das Nächste frei.</span>'}`;
    };
    zeigeNav();

    // Nach „Auflösen“ oder „Noch mal raten“ (Knöpfe des Labors) Freischaltungen melden und Navigation anpassen.
    let stand = new Set(vorher.knoten.filter(x => x.offen).map(x => x.exp));
    const ac = new AbortController();
    window.addEventListener('hashchange', () => ac.abort(), { once: true });
    $view.addEventListener('click', ev => {
      if (!ev.target.closest('[data-aufl],[data-neu]')) return;
      const z = zustand(k), offen = z.knoten.filter(x => x.offen);
      const neu = offen.filter(x => !stand.has(x.exp));
      stand = new Set(offen.map(x => x.exp));
      zeigeNav();
      $view.querySelectorAll('.q-banner').forEach(x => x.remove());
      if (neu.length || (z.tor && !vorher.tor)) {
        const ban = document.createElement('div');
        ban.className = 'q-banner';
        ban.innerHTML = neu.length ? `🔓 Freigeschaltet: <b>${neu.map(x => esc(x.e.titel)).join(', ')}</b>` : `🏁 ${esc(k.tor ? k.tor.titel : 'Stufe geschafft')}`;
        $view.querySelector('.lab-aufl')?.before(ban);
      }
    }, { signal: ac.signal });
  }

  /* Einstieg aus dem Lernpfad des Labors: Knopf zur Karte, falls es für den Bereich eine gibt. */
  async function einstieg($view, bid) {
    try { await laden(); } catch (e) { return; }
    const k = quest.karten.find(x => x.bereich === bid);
    if (!k || $view.querySelector('.q-einstieg')) return;
    const btn = document.createElement('button');
    btn.className = 'btn q-einstieg';
    btn.dataset.go = `#/quest/${k.id}`;
    btn.textContent = `🗺️ Als Quest-Karte: ${k.titel}`;
    $view.prepend(btn);
  }

  return { ansicht, einstieg, schliesse, zustand: id => (karte(id) ? zustand(karte(id)) : null) };
})();
