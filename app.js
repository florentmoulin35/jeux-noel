{
// ============ Outils ============
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rid = n => Array.from({length: n}, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
let audio = null;
function beep(f = 660, d = 0.15) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = f; o.connect(g); g.connect(audio.destination);
    g.gain.setValueAtTime(0.15, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + d);
    o.start(); o.stop(audio.currentTime + d);
  } catch (e) {}
}

// ============ Firebase ============
let db = null;
try {
  if (window.FIREBASE_CONFIG && window.firebase) { firebase.initializeApp(window.FIREBASE_CONFIG); db = firebase.database(); }
} catch (e) { console.warn('Firebase indisponible', e); db = null; }

const params = new URLSearchParams(location.search);
const roomParam = (params.get('salle') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const app = $('#app');

if (roomParam) startPhone(roomParam); else startHost();

// =====================================================================
//                              TÉLÉ (hôte)
// =====================================================================
function startHost() {
  const fresh = () => ({
    code: rid(4),
    teams: [{n: 'Rennes', b: 0}, {n: 'Lutins', b: 0}],
    P: {},
    view: 'accueil',
    quiz: {ord: shuffle(QUIZ.map((_, i) => i)), i: 0, rev: false, ans: {}, turn: 0},
    mime: {mode: 'hasard', deck: shuffle(CARTES.map((_, i) => i)), d: 0, card: null, m: 'mime', who: null, end: 0, show: false, turn: 0, found: 0},
    roue: {rot: 0, idx: null, who: null, turn: 0},
    esc: {on: false, start: 0, T: [{st: 0, h: 0, fin: 0, hint: false, err: 0}, {st: 0, h: 0, fin: 0, hint: false, err: 0}], rank: []}
  });
  let S = store.get('noel-host', null);
  if (!S || !S.teams || !S.quiz) S = fresh();
  let spinning = false;

  const VIEWS = [['accueil', 'Joueurs'], ['quiz', 'Quiz'], ['mime', 'Mimes & mots interdits'], ['roue', 'Roue des défis'], ['esc', 'Escape game'], ['final', 'Grand Prix final']];
  const tot = t => S.teams[t].b + Object.values(S.P).filter(p => p.t === t).reduce((a, p) => a + p.s, 0);
  const pls = t => Object.entries(S.P).filter(([, p]) => t === undefined || p.t === t);
  const online = () => Object.entries(S.P).filter(([, p]) => p.on);
  const whoName = w => !w ? '' : w[0] === 'T' && w.length === 2 ? 'Équipe ' + S.teams[+w[1]].n : (S.P[w] ? S.P[w].n : '?');
  const whoTeam = w => !w ? 0 : w[0] === 'T' && w.length === 2 ? +w[1] : (S.P[w] ? S.P[w].t : 0);
  function add(w, n) { if (!w) return; if (w[0] === 'T' && w.length === 2) S.teams[+w[1]].b += n; else if (S.P[w]) S.P[w].s += n; }
  // Prochain joueur en alternant les équipes ; sans joueurs inscrits : on alterne les équipes.
  function nextWho(turn) {
    const a = pls(0).map(([id]) => id), b = pls(1).map(([id]) => id);
    if (!a.length && !b.length) return 'T' + (turn % 2);
    const t = turn % 2, list = t === 0 ? (a.length ? a : b) : (b.length ? b : a);
    return list[Math.floor(turn / 2) % list.length];
  }

  // ---------- Synchro avec les téléphones ----------
  let room = null, lastPush = '';
  const joinUrl = () => location.origin + location.pathname + '?salle=' + S.code;
  function connectRoom() {
    if (!db) return;
    if (room) { room.child('players').off(); room.child('inbox').off(); }
    room = db.ref('rooms/' + S.code);
    room.child('meta').set({created: firebase.database.ServerValue.TIMESTAMP});
    room.child('players').on('value', snap => {
      const v = snap.val() || {};
      for (const [id, p] of Object.entries(v)) {
        if (!p || typeof p.name !== 'string') continue;
        const t = p.team === 1 ? 1 : 0, name = p.name.slice(0, 20);
        if (!S.P[id]) S.P[id] = {n: name, t, s: 0, on: !!p.online};
        else Object.assign(S.P[id], {n: name, t, on: !!p.online});
      }
      for (const id of Object.keys(S.P)) if (!v[id]) S.P[id].on = false;
      render();
    });
    room.child('inbox').on('child_added', snap => { const m = snap.val(); snap.ref.remove(); if (m) act(m); });
    lastPush = '';
  }
  function screens() {
    const out = {};
    for (const id of Object.keys(S.P)) out[id] = screenFor(id);
    return out;
  }
  function screenFor(id) {
    const p = S.P[id], hdr = {n: p.n, team: S.teams[p.t].n, t: p.t, s: p.s, ts: [tot(0), tot(1)], tn: [S.teams[0].n, S.teams[1].n]};
    const att = msg => ({s: 'att', msg, hdr});
    switch (S.view) {
      case 'quiz': {
        const q = QUIZ[S.quiz.ord[S.quiz.i]];
        if (!q) return att('Le quiz est terminé ! Regarde la télé.');
        if (!S.quiz.rev) return {s: 'quiz', n: S.quiz.i + 1, tot: S.quiz.ord.length, q: q[0], o: q[1], mine: S.quiz.ans[id] ?? -1, hdr};
        const mine = S.quiz.ans[id];
        return {s: 'quizr', ok: mine === q[2], none: mine === undefined, good: q[1][q[2]], hdr};
      }
      case 'mime': {
        const m = S.mime;
        if (m.card === null) return att('Mimes & mots interdits : regarde la télé.');
        const c = CARTES[m.card];
        if (m.who === id) return {s: 'carte', w: c[0], f: c[1], m: m.m, hdr};
        return att(whoName(m.who) + ' fait deviner pour l\u2019équipe ' + S.teams[whoTeam(m.who)].n + (whoTeam(m.who) === p.t ? '. À toi de trouver !' : '. Chut, c\u2019est à l\u2019autre équipe !'));
      }
      case 'roue': {
        const r = S.roue;
        if (r.idx === null) return att('Roue des défis : ' + (r.who ? whoName(r.who) + ' va tourner la roue !' : 'regarde la télé.'));
        return att((r.who === id ? 'Ton défi : ' : whoName(r.who) + ' doit : ') + DEFIS[r.idx][1]);
      }
      case 'esc': {
        const e = S.esc, T = e.T[p.t];
        if (!e.on) return att('Escape game : attendez le signal de départ sur la télé.');
        if (T.st >= ENIGMES.length) return att('Bravo, votre équipe a ouvert les 6 coffres ! Place ' + (e.rank.indexOf(p.t) + 1) + '.');
        const g = ENIGMES[T.st];
        return {s: 'esc', k: T.st, tot: ENIGMES.length, titre: g.titre, texte: g.texte, indice: T.hint ? g.indice : '', err: T.err, hdr};
      }
      case 'final': {
        const w = tot(0) === tot(1) ? 'Égalité parfaite !' : 'L\u2019équipe ' + S.teams[tot(0) > tot(1) ? 0 : 1].n + ' gagne le Grand Prix !';
        return att(w + ' Tu as marqué ' + p.s + ' point' + (p.s > 1 ? 's' : '') + '.');
      }
      default: return att('Tu es dans l\u2019équipe ' + S.teams[p.t].n + '. Le jeu va commencer, regarde la télé !');
    }
  }
  let pushTimer = 0;
  function push() {
    if (!room) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      const s = screens(), j = JSON.stringify(s);
      if (j !== lastPush) { lastPush = j; room.child('screens').set(s); }
    }, 120);
  }

  // ---------- Actions venant des téléphones ----------
  function act(m) {
    const id = m.pid, p = S.P[id];
    if (!p) return;
    if (m.a === 'ans' && S.view === 'quiz' && !S.quiz.rev && Number.isInteger(m.i) && m.i >= 0 && m.i < 4) {
      if (S.quiz.ans[id] === undefined) { S.quiz.ans[id] = m.i; beep(880, .08); }
    }
    if (m.a === 'code' && S.view === 'esc') tryCode(p.t, m.v);
    if (m.a === 'hint' && S.view === 'esc') hint(p.t);
    save(); render();
  }

  // ---------- Escape game ----------
  function tryCode(t, v) {
    const e = S.esc, T = e.T[t];
    if (!e.on || T.st >= ENIGMES.length) return false;
    const g = ENIGMES[T.st];
    if (g.rep.some(r => norm(r) === norm(v))) {
      T.st++; T.hint = false; T.err = 0; beep(990, .2);
      if (T.st >= ENIGMES.length) {
        T.fin = Date.now(); e.rank.push(t);
        S.teams[t].b += e.rank.length === 1 ? 5 : 3;
      }
      return true;
    }
    T.err++; beep(200, .25); return false;
  }
  function hint(t) {
    const T = S.esc.T[t];
    if (!S.esc.on || T.hint || T.st >= ENIGMES.length) return;
    T.hint = true; T.h++; S.teams[t].b -= 1;
  }

  // ---------- Rendu ----------
  function save() { store.set('noel-host', S); window.claude?.hot?.snapshot?.(() => S); }
  function render() {
    renderTop();
    if (!(S.view === 'roue' && spinning)) renderView();
    push();
  }
  function shell() {
    app.innerHTML = `
      <header class="top">
        <h1>Soirée jeux de Noël</h1>
        <div id="scores" class="row"></div>
        <button class="ghost" id="fs">Plein écran</button>
      </header>
      <nav id="nav"></nav>
      <main id="main"></main>`;
    $('#fs').onclick = () => { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (e) {} };
  }
  function renderTop() {
    $('#scores').innerHTML = [0, 1].map(t => `
      <div class="score"><span class="dot d${t}"></span><span class="nm">${esc(S.teams[t].n)}</span><b>${tot(t)}</b>
      <button data-sc="${t}:-1" aria-label="Retirer un point">−</button><button data-sc="${t}:1" aria-label="Ajouter un point">+</button></div>`).join('');
    $('#nav').innerHTML = VIEWS.map(([k, l]) => `<button data-v="${k}" aria-current="${S.view === k}">${l}</button>`).join('');
  }
  function renderView() {
    const main = $('#main');
    const keep = {}; main.querySelectorAll('input[id]').forEach(i => keep[i.id] = i.value);
    const focus = document.activeElement && document.activeElement.id;
    main.innerHTML = ({accueil: vAccueil, quiz: vQuiz, mime: vMime, roue: vRoue, esc: vEsc, final: vFinal}[S.view] || vAccueil)();
    for (const [k, v] of Object.entries(keep)) { const i = document.getElementById(k); if (i) i.value = v; }
    if (focus) { const f = document.getElementById(focus); if (f && f.tagName === 'INPUT') f.focus(); }
    if (S.view === 'accueil') drawQR();
    if (S.view === 'roue') { const w = $('.wheel'); if (w) w.style.transform = `rotate(${S.roue.rot}deg)`; }
    tick();
  }
  const plChip = ([id, p], extra = '') => `<span class="pl ${p.on ? '' : 'off'} ${extra}"><span class="dot d${p.t}"></span>${esc(p.n)} <span class="muted">${p.s}</span></span>`;

  function vAccueil() {
    const phones = !!db;
    return `<div class="grid2">
      <section class="card">
        ${phones ? `<h2 class="big">Scannez pour jouer</h2>
          <p class="mid">Chaque joueur scanne le QR code avec l'appareil photo de son téléphone, tape son prénom et choisit son équipe.</p>
          <div class="row" style="align-items:flex-start;gap:24px"><div class="qr" id="qr"></div>
          <div><p class="muted" style="margin:0">Code de la salle</p><p class="big" style="margin:0;letter-spacing:.1em">${S.code}</p>
          <p class="muted" style="overflow-wrap:anywhere">${esc(joinUrl())}</p></div></div>`
        : `<h2 class="big">Mode télé</h2>
          <p class="mid">Firebase n'est pas encore configuré : on joue à la souris sur le PC, et les points vont aux équipes avec les boutons + et −. Pour jouer avec les téléphones, suivez l'étape 1 du fichier README.</p>`}
        <form id="addp" class="row" style="margin-top:20px">
          <input id="addn" placeholder="Ajouter un joueur sans téléphone" maxlength="20" style="flex:1 1 220px">
          <button type="submit" data-addt="0" class="alt" style="background:var(--t0);color:#fff">${esc(S.teams[0].n)}</button>
          <button type="submit" data-addt="1" class="alt" style="background:var(--t1);color:#fff">${esc(S.teams[1].n)}</button>
        </form>
      </section>
      <section class="card">
        <h2 class="big">Les équipes</h2>
        <p class="muted">Astuce : mettez un ado capitaine dans chaque équipe, avec 3 adultes.</p>
        ${[0, 1].map(t => `<div style="margin-top:18px"><div class="row"><span class="dot d${t}"></span>
          <input id="tn${t}" value="${esc(S.teams[t].n)}" maxlength="16" aria-label="Nom de l'équipe" style="max-width:240px;font-weight:900">
          <span class="mid"><b>${tot(t)}</b> pts</span></div>
          <div class="players">${pls(t).map(e => plChip(e) + `<button class="ghost" style="min-height:32px;padding:0 10px;color:var(--ink);border-color:#0002" data-sw="${e[0]}" title="Changer d'équipe">⇄</button>`).join('') || '<span class="muted">Personne pour l\u2019instant</span>'}</div></div>`).join('')}
        <div class="row" style="margin-top:28px">
          <button data-go="quiz">Commencer par le quiz</button>
          <button class="alt" data-reset="1">Nouvelle partie (scores à zéro)</button>
        </div>
      </section></div>`;
  }
  function drawQR() {
    const el = $('#qr'); if (!el || !window.qrcode) return;
    try { const q = qrcode(0, 'M'); q.addData(joinUrl()); q.make(); el.innerHTML = q.createSvgTag({cellSize: 8, margin: 2, scalable: true}); } catch (e) {}
  }

  function vQuiz() {
    const Q = S.quiz, q = QUIZ[Q.ord[Q.i]];
    if (!q) return `<section class="card"><h2 class="big">Quiz terminé !</h2><p class="mid">${esc(S.teams[0].n)} : ${tot(0)} · ${esc(S.teams[1].n)} : ${tot(1)}</p>
      <div class="row"><button data-qrestart="1">Rejouer avec un nouvel ordre</button><button class="alt" data-go="mime">Jeu suivant : mimes</button></div></section>`;
    const n = online().length, a = Object.keys(Q.ans).length, turnT = Q.turn % 2;
    const who = n ? `<span class="tag">${a} / ${n} réponses</span>` : `<span class="tag" style="background:var(--t${turnT});color:#fff">Au tour de l'équipe ${esc(S.teams[turnT].n)}</span>`;
    const opts = q[1].map((o, i) => {
      const cls = Q.rev ? (i === q[2] ? 'good' : 'dim') : '';
      const voters = Q.rev ? pls().filter(([id]) => Q.ans[id] === i).map(([, p]) => esc(p.n)).join(', ') : '';
      return `<${n || Q.rev ? 'div' : 'button'} class="opt o${i} ${cls}" ${n || Q.rev ? '' : `data-tv="${i}"`}><i>${'ABCD'[i]}</i><span>${esc(o)}${voters ? `<br><small style="font-size:16px;opacity:.9">${voters}</small>` : ''}</span></${n || Q.rev ? 'div' : 'button'}>`;
    }).join('');
    return `<section class="card">
      <div class="row"><span class="tag">Question ${Q.i + 1} / ${Q.ord.length}</span><span class="tag" style="background:#0001">${q[3]}</span>${who}</div>
      <p class="big" style="margin:18px 0 0">${esc(q[0])}</p>
      <div class="opts">${opts}</div>
      <div class="row" style="margin-top:24px">
        ${Q.rev ? `<button data-qnext="1">Question suivante</button>` : `<button data-qrev="1">Révéler la réponse</button>`}
        ${Q.rev && !n ? `<span class="mid">Sans téléphones : cliquez sur une réponse avant de révéler, l'équipe gagne 1 point si c'est juste.</span>` : ''}
      </div></section>`;
  }

  function vMime() {
    const m = S.mime, c = m.card === null ? null : CARTES[m.card];
    const modes = [['hasard', 'Au hasard'], ['mime', 'Mime'], ['dessin', 'Dessin'], ['mots', 'Mots interdits']];
    const lbl = {mime: 'Mime sans parler', dessin: 'Dessine sans écrire de lettres', mots: 'Fais deviner sans dire les mots interdits'};
    const hasPhone = m.who && S.P[m.who] && S.P[m.who].on && db;
    return `<div class="grid2">
      <section class="card">
        <div class="row">${modes.map(([k, l]) => `<button class="${m.mode === k ? '' : 'alt'}" data-mm="${k}">${l}</button>`).join('')}</div>
        ${c ? `<p class="mid" style="margin-top:22px"><span class="dot d${whoTeam(m.who)}"></span> <b>${esc(whoName(m.who))}</b> fait deviner à l'équipe ${esc(S.teams[whoTeam(m.who)].n)}</p>
          <p class="big" style="margin:4px 0">${lbl[m.m]}</p>
          <p class="mid">${hasPhone ? 'Le mot secret est affiché sur son téléphone.' : 'Pas de téléphone ? Seul le joueur regarde l\u2019écran en cliquant sur « Voir le mot ».'}</p>
          ${m.show ? `<p class="secret">${esc(c[0])}</p>${m.m === 'mots' ? `<div class="forbid">${c[1].map(f => `<span>${esc(f)}</span>`).join('')}</div>` : ''}` : ''}
          <div class="row" style="margin-top:20px">
            <button data-mfound="1" style="background:var(--ok);color:#fff">Trouvé ! +1</button>
            <button class="alt" data-mpass="1">Passer (autre carte)</button>
            ${hasPhone ? '' : `<button class="alt" data-mshow="1">${m.show ? 'Cacher le mot' : 'Voir le mot'}</button>`}
            <button class="ghost" style="color:var(--ink);border-color:#0003" data-mstop="1">Fin du tour</button>
          </div>`
        : `<h2 class="big" style="margin-top:22px">Mimes & mots interdits</h2>
          <p class="mid">Chacun son tour, un joueur reçoit un mot secret sur son téléphone et le fait deviner à son équipe en 60 secondes. Chaque mot trouvé rapporte 1 point au joueur.</p>
          <p class="mid">Prochain joueur : <b>${esc(whoName(nextWho(m.turn)))}</b></p>
          <button data-mstart="1">Lancer le tour</button>`}
      </section>
      <section class="card" style="text-align:center">
        <p class="muted" style="margin:0">Temps restant</p>
        <p class="timer" id="timer">${c ? '' : '60'}</p>
        ${c ? `<p class="mid">Mots trouvés ce tour : <b>${m.found}</b></p>` : ''}
      </section></div>`;
  }

  function wheelSVG() {
    const N = DEFIS.length, R = 250, cols = ['#c8202f', '#fbf7f0', '#2f9e5a', '#f3c244'];
    let g = '';
    DEFIS.forEach((d, i) => {
      const a0 = (i * 360 / N - 90) * Math.PI / 180, a1 = ((i + 1) * 360 / N - 90) * Math.PI / 180, am = (a0 + a1) / 2;
      const col = cols[i % 4], txt = col === '#fbf7f0' || col === '#f3c244' ? '#2a1a12' : '#fff';
      g += `<path d="M0 0 L${R * Math.cos(a0)} ${R * Math.sin(a0)} A${R} ${R} 0 0 1 ${R * Math.cos(a1)} ${R * Math.sin(a1)}Z" fill="${col}" stroke="#540a15" stroke-width="3"/>`;
      const deg = am * 180 / Math.PI, flip = Math.cos(am) < 0;
      g += `<text transform="rotate(${flip ? deg + 180 : deg}) translate(${flip ? -(R - 18) : R - 18} 0)" text-anchor="${flip ? 'start' : 'end'}" dominant-baseline="middle" fill="${txt}" font-family="Nunito" font-weight="900" font-size="22">${esc(d[0])}</text>`;
    });
    return `<svg class="wheel" viewBox="-260 -260 520 520" role="img" aria-label="Roue des défis"><circle r="258" fill="#540a15"/>${g}<circle r="34" fill="#f3c244" stroke="#540a15" stroke-width="6"/></svg>`;
  }
  function vRoue() {
    const r = S.roue;
    return `<div class="grid2">
      <section class="card" style="padding:clamp(24px,3vw,48px) 16px"><div class="wheelbox"><div class="pointer"></div>${wheelSVG()}</div></section>
      <section class="card">
        <h2 class="big">Roue des défis</h2>
        <p class="mid">À tourner entre deux plats. Défi réussi = 1 point.</p>
        <p class="mid">Joueur : <b>${esc(whoName(r.who || nextWho(r.turn)))}</b> <span class="dot d${whoTeam(r.who || nextWho(r.turn))}"></span></p>
        ${r.idx !== null ? `<p class="big" style="margin:16px 0;color:var(--bg)">${esc(DEFIS[r.idx][1])}</p>
          <div class="row"><button data-rok="1" style="background:var(--ok);color:#fff">Défi réussi ! +1</button><button class="alt" data-rko="1">Raté</button></div>`
        : `<button data-spin="1" style="margin-top:12px">Tourner la roue</button>`}
      </section></div>`;
  }

  function vEsc() {
    const e = S.esc;
    const el = t => e.start ? Math.floor(((e.T[t].fin || Date.now()) - e.start) / 1000) : 0;
    const fmt = s => Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0');
    if (!e.on) return `<section class="card"><h2 class="big">Le Grinch a volé la hotte du Père Noël !</h2>
      <p class="mid">Il l'a enfermée derrière 6 coffres. Chaque équipe résout les énigmes sur ses téléphones (ou ici, sur la télé) et tape le code de chaque coffre. Première équipe à tout ouvrir : +5 points, la seconde : +3. Chaque indice coûte 1 point.</p>
      <button data-estart="1">Lancer le chrono</button></section>`;
    return `<div class="grid2">${[0, 1].map(t => {
      const T = e.T[t], g = ENIGMES[T.st], done = T.st >= ENIGMES.length;
      return `<section class="card">
        <div class="row"><span class="dot d${t}"></span><h2 class="big" style="font-family:Nunito">${esc(S.teams[t].n)}</h2><span class="tag" id="et${t}">${fmt(el(t))}</span></div>
        <div class="track">${ENIGMES.map((_, i) => `<span class="${i < T.st ? 'on' : ''}"></span>`).join('')}</div>
        <p class="muted">${T.st} coffre${T.st > 1 ? 's' : ''} ouvert${T.st > 1 ? 's' : ''} sur ${ENIGMES.length} · ${T.h} indice${T.h > 1 ? 's' : ''}</p>
        ${done ? `<p class="big okc">Hotte retrouvée ! ${e.rank[0] === t ? '1re place, +5' : '2e place, +3'}</p>`
        : `<p class="mid" style="margin-bottom:4px"><b>${esc(g.titre)}</b></p><p class="mid" style="margin-top:0">${esc(g.texte)}</p>
          ${T.hint ? `<p class="mid"><b>Indice :</b> ${esc(g.indice)}</p>` : ''}
          ${T.err ? `<p class="err">Mauvais code (${T.err} essai${T.err > 1 ? 's' : ''})</p>` : ''}
          <form class="row" data-ecode="${t}"><input id="ec${t}" placeholder="Code du coffre" autocomplete="off" style="flex:1 1 160px"><button type="submit">Ouvrir</button>
          ${T.hint ? '' : `<button type="button" class="alt" data-ehint="${t}">Indice (−1)</button>`}</form>`}
      </section>`;
    }).join('')}</div>
    <div class="row" style="margin-top:20px"><button class="ghost" data-ereset="1">Recommencer l'escape game</button></div>`;
  }

  function vFinal() {
    const a = tot(0), b = tot(1), w = a === b ? -1 : a > b ? 0 : 1;
    const max = Math.max(a, b, 1), top = pls().sort((x, y) => y[1].s - x[1].s).slice(0, 3);
    return `<section class="card" style="text-align:center">
      <h2 class="fest" style="font-size:clamp(44px,6vw,96px);color:var(--bg)">${w < 0 ? 'Égalité parfaite !' : 'Victoire des ' + esc(S.teams[w].n) + ' !'}</h2>
      <div class="podium">${[0, 1].map(t => `<div style="height:${170 + 200 * Math.max(0, tot(t)) / max}px;background:var(--t${t})"><span style="font-size:clamp(40px,5vw,80px)">${tot(t)}</span><span>${esc(S.teams[t].n)}</span></div>`).join('')}</div>
      ${top.length ? `<p class="mid" style="margin-top:28px">Meilleurs joueurs : ${top.map(([, p], i) => `<b>${i + 1}. ${esc(p.n)}</b> (${p.s})`).join(' · ')}</p>` : ''}
      <button data-conf="1" style="margin-top:16px">Lancer les confettis</button>
    </section>`;
  }
  function confetti() {
    const c = document.createElement('div'); c.className = 'conf';
    const cols = ['#f3c244', '#fbf7f0', '#2f9e5a', '#d6453d', '#d9822b'];
    c.innerHTML = Array.from({length: 120}, () => `<i style="left:${Math.random() * 100}%;background:${cols[Math.floor(Math.random() * 5)]};animation-delay:${Math.random() * 1.5}s"></i>`).join('');
    document.body.appendChild(c); setTimeout(() => c.remove(), 5500);
  }

  // ---------- Chrono (mime + escape) ----------
  let lastSec = -1;
  function tick() {
    if (S.view === 'mime' && S.mime.card !== null) {
      const left = Math.max(0, Math.ceil((S.mime.end - Date.now()) / 1000)), el = $('#timer');
      if (el) el.textContent = left;
      if (left !== lastSec) { if (left <= 5 && left > 0) beep(520, .08); if (left === 0 && lastSec > 0) beep(300, .6); lastSec = left; }
    }
    if (S.view === 'esc' && S.esc.on) for (const t of [0, 1]) {
      const el = document.getElementById('et' + t), T = S.esc.T[t];
      if (el) { const s = Math.floor(((T.fin || Date.now()) - S.esc.start) / 1000); el.textContent = Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0'); }
    }
  }
  setInterval(tick, 250);

  // ---------- Clics ----------
  app.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.v) { S.view = d.v; }
    else if (d.go) { S.view = d.go; }
    else if (d.sc) { const [t, n] = d.sc.split(':').map(Number); S.teams[t].b += n; }
    else if (d.sw) { const p = S.P[d.sw]; if (p) { p.t = 1 - p.t; if (room) room.child('players/' + d.sw + '/team').set(p.t); } }
    else if (d.reset) { if (b.dataset.confirm) { const keepP = S.P; S = fresh(); S.P = keepP; for (const p of Object.values(S.P)) p.s = 0; connectRoom(); } else { b.dataset.confirm = '1'; b.textContent = 'Cliquez encore pour confirmer'; return; } }
    // Quiz
    else if (d.tv !== undefined) { S.quiz.tv = +d.tv; S.quiz.rev = true; const q = QUIZ[S.quiz.ord[S.quiz.i]]; if (+d.tv === q[2]) { S.teams[S.quiz.turn % 2].b++; beep(990, .2); } else beep(200, .3); }
    else if (d.qrev) { const q = QUIZ[S.quiz.ord[S.quiz.i]]; S.quiz.rev = true; for (const [id, a] of Object.entries(S.quiz.ans)) if (a === q[2] && S.P[id]) S.P[id].s++; beep(990, .2); }
    else if (d.qnext) { S.quiz.i++; S.quiz.rev = false; S.quiz.ans = {}; S.quiz.turn++; }
    else if (d.qrestart) { S.quiz = {ord: shuffle(QUIZ.map((_, i) => i)), i: 0, rev: false, ans: {}, turn: 0}; }
    // Mimes
    else if (d.mm) { S.mime.mode = d.mm; }
    else if (d.mstart) { const m = S.mime; m.who = nextWho(m.turn); m.turn++; m.found = 0; m.end = Date.now() + 60000; drawCard(); lastSec = 61; }
    else if (d.mfound) { add(S.mime.who, 1); S.mime.found++; beep(990, .15); drawCard(); }
    else if (d.mpass) { drawCard(); }
    else if (d.mshow) { S.mime.show = !S.mime.show; }
    else if (d.mstop) { S.mime.card = null; S.mime.who = null; }
    // Roue
    else if (d.spin) { spin(); return; }
    else if (d.rok) { add(S.roue.who, 1); S.roue.idx = null; S.roue.who = null; beep(990, .2); }
    else if (d.rko) { S.roue.idx = null; S.roue.who = null; }
    // Escape
    else if (d.estart) { S.esc = {on: true, start: Date.now(), T: [0, 1].map(() => ({st: 0, h: 0, fin: 0, hint: false, err: 0})), rank: []}; }
    else if (d.ehint) { hint(+d.ehint); }
    else if (d.ereset) { S.esc.on = false; S.esc.start = 0; S.esc.rank = []; }
    // Final
    else if (d.conf) { confetti(); beep(660, .1); setTimeout(() => beep(880, .1), 120); setTimeout(() => beep(1320, .3), 240); return; }
    else return;
    if (d.v === 'final' || d.go === 'final') setTimeout(confetti, 300);
    save(); render();
  });
  app.addEventListener('submit', ev => {
    ev.preventDefault();
    const f = ev.target;
    if (f.id === 'addp') {
      const n = $('#addn').value.trim().slice(0, 20); if (!n) return;
      const t = +(ev.submitter && ev.submitter.dataset.addt || 0);
      S.P['tv' + rid(5)] = {n, t, s: 0, on: false}; $('#addn').value = '';
    } else if (f.dataset.ecode !== undefined) {
      const t = +f.dataset.ecode, i = $('#ec' + t);
      if (tryCode(t, i.value)) i.value = '';
    }
    save(); render();
  });
  app.addEventListener('change', ev => {
    const m = /^tn([01])$/.exec(ev.target.id);
    if (m) { S.teams[+m[1]].n = ev.target.value.trim().slice(0, 16) || (m[1] === '0' ? 'Rennes' : 'Lutins'); save(); render(); }
  });
  function drawCard() {
    const m = S.mime;
    if (m.d >= m.deck.length) { m.deck = shuffle(CARTES.map((_, i) => i)); m.d = 0; }
    m.card = m.deck[m.d++]; m.show = false;
    m.m = m.mode === 'hasard' ? ['mime', 'dessin', 'mots'][Math.floor(Math.random() * 3)] : m.mode;
  }
  function spin() {
    if (spinning) return;
    const r = S.roue, N = DEFIS.length;
    r.who = nextWho(r.turn); r.turn++; r.idx = null;
    const i = Math.floor(Math.random() * N), seg = 360 / N;
    const target = 360 - (i * seg + seg / 2) + (Math.random() - .5) * seg * .6;
    r.rot = r.rot - (r.rot % 360) + 360 * 6 + target;
    renderView();
    spinning = true;
    const w = $('.wheel');
    requestAnimationFrame(() => requestAnimationFrame(() => { if (w) w.style.transform = `rotate(${r.rot}deg)`; }));
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => { spinning = false; r.idx = i; beep(880, .25); save(); render(); }, reduce ? 50 : 5200);
    push();
  }

  // ---------- Démarrage ----------
  shell();
  connectRoom();
  save(); render();
}

// =====================================================================
//                              TÉLÉPHONE
// =====================================================================
function startPhone(code) {
  const pid = store.get('noel-pid', null) || ('p' + rid(10));
  store.set('noel-pid', pid);
  let me = store.get('noel-me-' + code, null);
  let screen = null, team = me ? me.team : 0;
  if (!db) {
    app.innerHTML = `<div class="phone"><div class="card"><h1 class="fest" style="color:var(--bg)">Oups</h1><p class="mid">La connexion au jeu n'est pas configurée. Préviens l'organisateur (fichier config.js).</p></div></div>`;
    return;
  }
  const room = db.ref('rooms/' + code);
  const send = m => room.child('inbox').push(Object.assign({pid, t: firebase.database.ServerValue.TIMESTAMP}, m));

  function join() {
    const ref = room.child('players/' + pid);
    ref.set({name: me.name, team: me.team, online: true});
    ref.child('online').onDisconnect().set(false);
    db.ref('.info/connected').on('value', s => { if (s.val() === true) { ref.child('online').set(true); ref.child('online').onDisconnect().set(false); } });
    room.child('screens/' + pid).on('value', s => { screen = s.val(); draw(); });
    room.child('players/' + pid + '/team').on('value', s => { if (s.val() === 0 || s.val() === 1) { me.team = s.val(); store.set('noel-me-' + code, me); } });
  }

  function form() {
    app.innerHTML = `<div class="phone">
      <div class="ph-h"><h1>Jeux de Noël</h1><span class="tag">Salle ${esc(code)}</span></div>
      <form class="card" id="jf">
        <label for="nm" class="mid"><b>Ton prénom</b></label>
        <input id="nm" maxlength="20" autocomplete="given-name" required style="margin-top:8px" value="${esc(me ? me.name : '')}">
        <p class="mid" style="margin:18px 0 0"><b>Ton équipe</b></p>
        <div class="pick">
          <button type="button" data-t="0" style="background:var(--t0)" class="${team === 0 ? 'sel' : ''}">Rennes</button>
          <button type="button" data-t="1" style="background:var(--t1)" class="${team === 1 ? 'sel' : ''}">Lutins</button>
        </div>
        <button type="submit" style="width:100%">C'est parti !</button>
      </form></div>`;
    app.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { team = +b.dataset.t; app.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('sel', x === b)); });
    $('#jf').onsubmit = e => {
      e.preventDefault();
      const name = $('#nm').value.trim().slice(0, 20); if (!name) return;
      me = {name, team}; store.set('noel-me-' + code, me);
      app.innerHTML = `<div class="phone"><div class="card"><p class="mid">Connexion…</p></div></div>`;
      join();
    };
  }

  function draw() {
    const s = screen;
    if (!s) { app.innerHTML = `<div class="phone"><div class="card"><p class="mid">Connecté ! Regarde la télé, le jeu va commencer.</p></div></div>`; return; }
    const h = s.hdr || {};
    const head = `<div class="ph-h"><div><b style="font-size:20px">${esc(h.n)}</b><br><span class="dot d${h.t}"></span> ${esc(h.team)} · ${h.s ?? 0} pt${h.s > 1 ? 's' : ''}</div>
      <div style="text-align:right;font-weight:900">${esc((h.tn || [])[0])} ${(h.ts || [])[0] ?? 0}<br>${esc((h.tn || [])[1])} ${(h.ts || [])[1] ?? 0}</div></div>`;
    let body = '';
    if (s.s === 'quiz') {
      body = `<div class="card"><span class="tag">Question ${s.n} / ${s.tot}</span><p class="mid"><b>${esc(s.q)}</b></p>
        ${s.mine >= 0 ? `<p class="mid okc">Réponse envoyée : ${'ABCD'[s.mine]}. Attends la révélation !</p>` : ''}</div>
        <div class="opts">${(s.o || []).map((o, i) => `<button class="opt o${i} ${s.mine >= 0 && s.mine !== i ? 'dim' : ''}" data-a="${i}" ${s.mine >= 0 ? 'disabled' : ''}><i>${'ABCD'[i]}</i><span>${esc(o)}</span></button>`).join('')}</div>`;
    } else if (s.s === 'quizr') {
      body = `<div class="card" style="text-align:center"><p class="big ${s.ok ? 'okc' : 'err'}">${s.ok ? 'Bonne réponse ! +1' : s.none ? 'Pas de réponse…' : 'Raté !'}</p><p class="mid">La réponse était : <b>${esc(s.good)}</b></p></div>`;
    } else if (s.s === 'carte') {
      const lbl = {mime: 'Mime sans parler', dessin: 'Dessine sans écrire de lettres', mots: 'Fais deviner sans dire ces mots'};
      body = `<div class="card" style="text-align:center"><p class="tag">C'est ton tour ! Cache ton écran</p><p class="mid"><b>${lbl[s.m] || ''}</b></p>
        <p class="secret" style="color:var(--bg)">${esc(s.w)}</p>${s.m === 'mots' ? `<div class="forbid" style="justify-content:center">${(s.f || []).map(f => `<span>${esc(f)}</span>`).join('')}</div>` : ''}</div>`;
    } else if (s.s === 'esc') {
      body = `<div class="card"><span class="tag">${esc(s.titre)}</span>
        <div class="track">${Array.from({length: s.tot}, (_, i) => `<span class="${i < s.k ? 'on' : ''}"></span>`).join('')}</div>
        <p class="mid">${esc(s.texte)}</p>${s.indice ? `<p class="mid"><b>Indice :</b> ${esc(s.indice)}</p>` : ''}
        ${s.err ? `<p class="err">Mauvais code (${s.err} essai${s.err > 1 ? 's' : ''})</p>` : ''}
        <form id="cf"><input id="cv" placeholder="Code du coffre" autocomplete="off" autocapitalize="characters"><button type="submit" style="width:100%;margin-top:10px">Ouvrir le coffre</button></form>
        ${s.indice ? '' : `<button class="alt" id="hb" style="width:100%;margin-top:10px">Indice (coûte 1 point à l'équipe)</button>`}</div>`;
    } else {
      body = `<div class="card"><p class="mid">${esc(s.msg)}</p></div>`;
    }
    const keep = $('#cv') ? $('#cv').value : '';
    app.innerHTML = `<div class="phone">${head}${body}<p style="text-align:center;margin-top:20px"><button class="ghost" id="chg">Changer de prénom ou d'équipe</button></p></div>`;
    if ($('#cv')) $('#cv').value = keep;
    app.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { send({a: 'ans', i: +b.dataset.a}); if (navigator.vibrate) navigator.vibrate(40); });
    if ($('#cf')) $('#cf').onsubmit = e => { e.preventDefault(); const v = $('#cv').value.trim(); if (v) { send({a: 'code', v: v.slice(0, 30)}); $('#cv').value = ''; } };
    if ($('#hb')) $('#hb').onclick = () => send({a: 'hint'});
    $('#chg').onclick = () => { room.child('screens/' + pid).off(); form(); };
  }

  if (me) { app.innerHTML = `<div class="phone"><div class="card"><p class="mid">Connexion…</p></div></div>`; join(); }
  else form();
}
}
