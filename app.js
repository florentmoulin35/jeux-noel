{
// ============ Outils ============
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rid = n => Array.from({length: n}, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS3 = ['Janv.', 'Févr.', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
const HINT_MS = (window.INDICE_DELAI || 20) * 1000;
const PH_NB = window.PHOTOS_NB || 20;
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
// 20 questions équilibrées (environ 45 % faciles, 30 % moyennes, 25 % expertes), mélangées.
function pickQuiz() {
  const nb = window.QUIZ_NB || 20, idx = QUIZ.map((_, i) => i);
  const by = l => shuffle(idx.filter(i => QUIZ[i][3] === l));
  const f = Math.round(nb * .45), m = Math.round(nb * .3);
  let pick = [...by('Facile').slice(0, f), ...by('Moyen').slice(0, m), ...by('Expert').slice(0, nb - f - m)];
  if (pick.length < nb) pick = pick.concat(shuffle(idx.filter(i => !pick.includes(i))).slice(0, nb - pick.length));
  return shuffle(pick);
}

// ============ Photos : stockées uniquement sur ce PC (IndexedDB) ============
const pdb = {
  open() { return this.p || (this.p = new Promise((ok, ko) => { const r = indexedDB.open('noel-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); })); },
  async put(id, blob) { const d = await this.open(); return new Promise((ok, ko) => { const t = d.transaction('p', 'readwrite'); t.objectStore('p').put(blob, id); t.oncomplete = ok; t.onerror = () => ko(t.error); }); },
  async get(id) { const d = await this.open(); return new Promise(ok => { const r = d.transaction('p').objectStore('p').get(id); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); }); },
  async del(id) { const d = await this.open(); return new Promise(ok => { const t = d.transaction('p', 'readwrite'); t.objectStore('p').delete(id); t.oncomplete = ok; t.onerror = ok; }); }
};
// Date de prise de vue : EXIF d'abord, sinon le nom du fichier (IMG_20191224…, IMG-20191224-WA…).
async function photoDate(file) {
  try {
    const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (v.getUint16(0) === 0xFFD8) {
      let o = 2;
      while (o < v.byteLength - 10) {
        const mk = v.getUint16(o), len = v.getUint16(o + 2);
        if (mk === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) {
          const t = o + 10, le = v.getUint16(t) === 0x4949;
          const g16 = p => v.getUint16(t + p, le), g32 = p => v.getUint32(t + p, le);
          const ifd = p => { const n = g16(p), r = {}; for (let i = 0; i < n; i++) { const e = p + 2 + i * 12; r[g16(e)] = {cnt: g32(e + 4), off: g32(e + 8), pos: e + 8}; } return r; };
          const str = en => { if (!en) return ''; const p = en.cnt > 4 ? en.off : en.pos; let s = ''; for (let i = 0; i < en.cnt - 1 && t + p + i < v.byteLength; i++) s += String.fromCharCode(v.getUint8(t + p + i)); return s; };
          const i0 = ifd(g32(4)); let d = '';
          if (i0[0x8769]) { const ex = ifd(i0[0x8769].off); d = str(ex[0x9003]) || str(ex[0x9004]); }
          d = d || str(i0[0x0132]);
          const m = /^(\d{4}):(\d{2})/.exec(d);
          if (m && +m[1] > 1900 && +m[2] >= 1 && +m[2] <= 12) return {y: +m[1], m: +m[2]};
          break;
        }
        if ((mk & 0xFF00) !== 0xFF00) break;
        o += 2 + len;
      }
    }
  } catch (e) {}
  const n = /(19[5-9]\d|20[0-4]\d)[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])/.exec(file.name);
  if (n) return {y: +n[1], m: +n[2]};
  return null;
}
// Réduit les grandes photos pour que la télé les affiche vite.
async function shrink(file) {
  try {
    const bmp = await createImageBitmap(file, {imageOrientation: 'from-image'});
    const k = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise(ok => c.toBlob(b => ok(b || file), 'image/jpeg', .88));
  } catch (e) { return file; }
}


// ============ Musique originale du grand final (synthétisée, aucun fichier) ============
// Thème en sol majeur, 132 battements/min : grelots, célesta, basse, nappe et cuivres au moment du champion.
// cue(t) renvoie l'intensité voulue au temps t (ms) : 0 = calme, 1 = thème, 2 = apothéose ; on baisse pendant les roulements de tambour.
function noelMusic(cue, maxMs) {
  let ctx;
  try { ctx = audio = audio || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume && ctx.resume(); } catch (e) { return () => {}; }
  const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  master.gain.setTargetAtTime(.9, ctx.currentTime, .4);
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  const noise = ctx.createBuffer(1, ctx.sampleRate * .3, ctx.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const env = (g, t, a, v, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
  const osc = (type, f, t, a, v, dec, dest = master, filt) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; env(g, t, a, v, dec);
    if (filt) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = filt; o.connect(lp); lp.connect(g); } else o.connect(g);
    g.connect(dest); o.start(t); o.stop(t + a + dec + .05);
  };
  const bell = (m, t, v) => { osc('sine', hz(m), t, .005, v, 1.4); osc('sine', hz(m) * 2.76, t, .003, v * .25, .5); osc('sine', hz(m) * 5.4, t, .002, v * .08, .25); };
  const sleigh = (t, v) => { const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 7000; s.connect(hp); hp.connect(g); g.connect(master); env(g, t, .004, v, .09); s.start(t); s.stop(t + .15); };
  const kick = (t, v) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(45, t + .15); env(g, t, .004, v, .25); o.connect(g); g.connect(master); o.start(t); o.stop(t + .35); };
  // 8 mesures : accords et mélodie [note MIDI, durée en croches]
  const CH = [[55, 59, 62], [52, 55, 59], [48, 52, 55], [50, 54, 57], [55, 59, 62], [52, 55, 59], [45, 48, 52, 50, 54, 57], [55, 59, 62]];
  const BASS = [43, 40, 48, 50, 43, 40, 45, 43];
  const MEL = [[[71, 2], [74, 2], [79, 3], [78, 1]], [[76, 2], [74, 2], [71, 4]], [[72, 2], [76, 2], [79, 2], [76, 2]], [[74, 4], [69, 4]],
    [[71, 2], [74, 2], [79, 2], [81, 2]], [[83, 3], [81, 1], [79, 2], [76, 2]], [[76, 2], [72, 2], [74, 2], [78, 2]], [[79, 6], [0, 2]]];
  const E8 = 60 / 132 / 2, BAR = E8 * 8, t0 = ctx.currentTime + .1, ms0 = performance.now() + 100;
  let next = 0, stopped = false;
  const tick = () => {
    if (stopped) return;
    const now = ctx.currentTime;
    while (t0 + next * BAR < now + .6) {
      const bt = t0 + next * BAR, bar = next % 8, lvl = cue(next * BAR * 1000), loud = lvl >= 2;
      const ch = CH[bar], half = ch.length > 3;
      // nappe
      (half ? [ch.slice(0, 3), ch.slice(3)] : [ch]).forEach((c, k) => c.forEach(m => osc('triangle', hz(m), bt + k * BAR / 2, .25, lvl ? .035 : .05, (half ? BAR / 2 : BAR) - .1)));
      // célesta en arpèges
      for (let i = 0; i < 8; i++) { const c = half && i >= 4 ? ch.slice(3) : ch.slice(0, 3); bell(c[[0, 1, 2, 1][i % 4]] + 24, bt + i * E8, lvl ? .05 : .08); }
      // grelots
      for (let i = 0; i < 8; i++) sleigh(bt + i * E8, (i % 2 ? .04 : .08) * (lvl ? 1.2 : .8));
      if (lvl >= 1) {
        // basse et pulsation
        [0, 3, 4, 6].forEach(i => osc('triangle', hz(BASS[bar] + (i === 6 ? 7 : 0)), bt + i * E8, .01, .22, E8 * 1.6));
        [0, 4].forEach(i => kick(bt + i * E8, loud ? .5 : .3));
        // mélodie au carillon (doublée aux cuivres pendant l'apothéose)
        let p = 0;
        for (const [m, d] of MEL[bar]) {
          if (m) { bell(m, bt + p * E8, loud ? .16 : .13); if (loud) { osc('sawtooth', hz(m - 12), bt + p * E8, .03, .06, d * E8 * .95, master, 1800); bell(m + 12, bt + p * E8, .05); } }
          p += d;
        }
      }
      next++;
    }
    const el = performance.now() - ms0, lvl = cue(el);
    master.gain.setTargetAtTime(lvl < 0 ? .3 : .9, ctx.currentTime, .3);
    if (el > maxMs) { stop(); return; }
    setTimeout(tick, 120);
  };
  function stop() { if (stopped) return; stopped = true; master.gain.setTargetAtTime(0.0001, ctx.currentTime, .5); setTimeout(() => master.disconnect(), 3000); }
  tick();
  return stop;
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
  const newEsc = () => ({on: false, start: 0, T: [0, 1].map(() => ({st: 0, h: 0, fin: 0, hint: false, err: 0, since: 0})), rank: []});
  const newPh = () => ({ord: [], i: 0, phase: 'y', ans: {}, tv: [{}, {}]});
  const fresh = () => ({
    v: 2,
    code: rid(4),
    teams: [{n: 'Rennes', b: 0}, {n: 'Lutins', b: 0}],
    P: {},
    view: 'accueil',
    quiz: {ord: pickQuiz(), i: 0, rev: false, ans: {}, turn: 0},
    esc: newEsc(),
    photos: [],
    ph: newPh(),
    fx: null,
    done: {}
  });
  let S = store.get('noel-host', null);
  if (!S || S.v !== 2) { const old = S; S = fresh(); if (old && old.code) { S.code = old.code; S.P = old.P || {}; for (const p of Object.values(S.P)) p.s = 0; } }
  // Page de démo (demo.html) : joueurs fictifs, rien n'est enregistré.
  const DEMO = !!window.NOEL_DEMO;
  if (DEMO) {
    S = fresh(); S.view = 'final'; S.done = {quiz: true, esc: true, photos: true};
    [['Léa', 0, 78], ['Papa', 0, 66], ['Mamie', 0, 59], ['Tonton', 0, 41], ['Tom', 1, 74], ['Maman', 1, 63], ['Papi', 1, 52], ['Tata', 1, 35]]
      .forEach(([n, t, sc], i) => S.P['tvdemo' + i] = {n, t, s: sc, on: false});
  }

  const VIEWS = [['accueil', 'Joueurs'], ['quiz', 'Quiz de Noël'], ['esc', 'Escape game'], ['photos', 'Photos de famille'], ['final', 'Classement final']];
  // Score d'équipe = somme des scores individuels. Une équipe qui a moins de joueurs reçoit,
  // pour chaque joueur manquant, la moyenne (arrondie) des scores de ses propres joueurs.
  const members = t => Object.values(S.P).filter(p => p.t === t);
  const sumT = t => members(t).reduce((a, p) => a + p.s, 0);
  const bonusT = t => { const n = members(t).length, o = members(1 - t).length; return n && n < o ? Math.round(sumT(t) / n) * (o - n) : 0; };
  const tot = t => S.teams[t].b + sumT(t) + bonusT(t);
  // Nouvelle recrue : dans l'équipe qui a le moins de joueurs (au hasard en cas d'égalité).
  const autoTeam = () => { const a = members(0).length, b = members(1).length; return a === b ? Math.floor(Math.random() * 2) : a < b ? 0 : 1; };
  const pls = t => Object.entries(S.P).filter(([, p]) => t === undefined || p.t === t);
  const online = () => Object.entries(S.P).filter(([, p]) => p.on);
  // Classement individuel : rang partagé en cas d'égalité.
  function ranking() {
    const l = pls().map(([id, p]) => ({id, n: p.n, t: p.t, s: p.s})).sort((a, b) => b.s - a.s || a.n.localeCompare(b.n));
    l.forEach((x, i) => x.r = i && l[i - 1].s === x.s ? l[i - 1].r : i + 1);
    return l;
  }
  const urls = {};
  async function photoUrl(id) { if (urls[id]) return urls[id]; const b = await pdb.get(id); if (!b) return ''; return urls[id] = URL.createObjectURL(b); }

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
        const name = p.name.slice(0, 20);
        if (!S.P[id]) S.P[id] = {n: name, t: autoTeam(), s: 0, on: !!p.online};
        else Object.assign(S.P[id], {n: name, on: !!p.online});
        if (p.team !== S.P[id].t) room.child('players/' + id + '/team').set(S.P[id].t);
      }
      for (const id of Object.keys(S.P)) if (!v[id] && !id.startsWith('tv')) S.P[id].on = false;
      render();
    });
    room.child('inbox').on('child_added', snap => { const m = snap.val(); snap.ref.remove(); if (m) act(m); });
    lastPush = '';
  }
  function screens() { const out = {}; for (const id of Object.keys(S.P)) if (!id.startsWith('tv')) out[id] = screenFor(id); return out; }
  function phScore(g, p) {
    // Année juste : 1 point. Mois juste : 1 point, ou 2 si l'année était juste aussi (3 points pour la photo).
    const yOk = g.y !== undefined && g.y === p.y, mOk = g.m !== undefined && g.m === p.m;
    return {ys: yOk ? 1 : 0, ms: mOk ? (yOk ? 2 : 1) : 0};
  }
  function curPhoto() { const id = S.ph.ord[S.ph.i]; return S.photos.find(p => p.id === id) || null; }
  function yearRange() { const ys = S.photos.map(p => p.y).filter(Boolean); return ys.length ? [Math.min(...ys) - 3, Math.max(...ys) + 3] : [2000, 2026]; }
  function screenFor(id) {
    const p = S.P[id], hdr = {n: p.n, team: S.teams[p.t].n, t: p.t, s: p.s, ts: [tot(0), tot(1)], tn: [S.teams[0].n, S.teams[1].n]};
    const att = msg => ({s: 'att', msg, hdr});
    if (S.fx && S.fx.final && Date.now() < S.fx.until) return ({s: 'att', hdr: {...hdr, s: null, ts: null}, msg: 'Roulement de tambour\u2026 Regarde la télé, les résultats arrivent !'});
    if (S.fx) {
      const R = ranking(), me = R.find(x => x.id === id), a = tot(0), b = tot(1);
      return {s: 'rank', title: S.fx.title, r: me ? me.r : 0, of: R.length, sc: p.s, team: a === b ? 'Égalité entre les équipes' : 'Équipe ' + S.teams[a > b ? 0 : 1].n + (S.fx.final ? ' championne !' : ' en tête'), hdr};
    }
    switch (S.view) {
      case 'quiz': {
        const q = QUIZ[S.quiz.ord[S.quiz.i]];
        if (!q) return att('Le quiz est terminé ! Regarde la télé.');
        if (!S.quiz.rev) return {s: 'quiz', n: S.quiz.i + 1, tot: S.quiz.ord.length, q: q[0], o: q[1], mine: S.quiz.ans[id] ?? -1, hdr};
        const mine = S.quiz.ans[id];
        return {s: 'quizr', ok: mine === q[2], none: mine === undefined, good: q[1][q[2]], hdr};
      }
      case 'esc': {
        const e = S.esc, T = e.T[p.t];
        if (!e.on) return att('Escape game : attendez le signal de départ sur la télé.');
        if (T.st >= ENIGMES.length) return att('Bravo, votre équipe a ouvert les ' + ENIGMES.length + ' coffres ! Place ' + (e.rank.indexOf(p.t) + 1) + '.');
        const g = ENIGMES[T.st];
        return {s: 'esc', k: T.st, tot: ENIGMES.length, titre: g.titre, texte: g.texte, indice: T.hint ? g.indice : '', hs: T.since, hw: Math.max(0, HINT_MS - (Date.now() - T.since)), err: T.err, hdr};
      }
      case 'photos': {
        const ph = S.ph, cur = curPhoto(), a = ph.ans[id] || {};
        if (!cur) return att('Jeu des photos : regarde la télé.');
        const n = ph.i + 1, tt = ph.ord.length;
        if (ph.phase === 'y') return {s: 'py', n, tot: tt, mine: a.y ?? null, r: yearRange(), hdr};
        if (ph.phase === 'yr') { const sc = phScore(a, cur).ys; return att(`C'était en ${cur.y}. ` + (a.y === undefined ? 'Pas de réponse.' : sc ? 'Bonne année, +1 !' : `Tu avais dit ${a.y}.`)); }
        if (ph.phase === 'm') return {s: 'pm', n, tot: tt, y: cur.y, mine: a.m ?? null, hdr};
        const sc = phScore(a, cur).ms;
        return att(`C'était en ${MOIS[cur.m - 1]} ${cur.y}. ` + (a.m === undefined ? 'Pas de réponse.' : sc === 2 ? 'Année et mois justes : 3 points pour cette photo !' : sc ? 'Bon mois, +1 !' : `Tu avais dit ${MOIS[a.m - 1]}.`));
      }
      case 'final': {
        const me = ranking().find(x => x.id === id);
        return att('Classement : tu es ' + (me ? (me.r === 1 ? '1er' : me.r + 'e') : '?') + ' avec ' + p.s + ' point' + (Math.abs(p.s) > 1 ? 's' : '') + '.');
      }
      default: return att('Tu es dans l\u2019équipe ' + S.teams[p.t].n + '. Le jeu va commencer, regarde la télé !');
    }
  }
  let pushTimer = 0;
  function push() {
    if (!room) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      const s = screens(), j = JSON.stringify(s, (k, v) => k === 'hw' ? undefined : v);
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
    if (m.a === 'code' && S.view === 'esc') tryCode(p.t, m.v, id);
    if (m.a === 'hint' && S.view === 'esc') hint(p.t, id);
    if (m.a === 'py' && S.view === 'photos' && S.ph.phase === 'y' && Number.isInteger(m.v) && m.v > 1900 && m.v < 2100) { (S.ph.ans[id] = S.ph.ans[id] || {}).y = m.v; beep(880, .08); }
    if (m.a === 'pm' && S.view === 'photos' && S.ph.phase === 'm' && Number.isInteger(m.v) && m.v >= 1 && m.v <= 12) { (S.ph.ans[id] = S.ph.ans[id] || {}).m = m.v; beep(880, .08); }
    save(); render();
  }

  // ---------- Escape game ----------
  // Points individuels : +1 pour qui ouvre un coffre ; à l'arrivée, chaque membre de l'équipe gagne +3 (1re) ou +1 (2e).
  function tryCode(t, v, pid) {
    const e = S.esc, T = e.T[t];
    if (!e.on || T.st >= ENIGMES.length) return false;
    const g = ENIGMES[T.st];
    if (g.rep.some(r => norm(r) === norm(v))) {
      T.st++; T.hint = false; T.err = 0; T.since = Date.now(); beep(990, .2);
      // Chaque coffre : +1 pour chaque joueur de l'équipe, +1 de plus pour celui qui a trouvé le code.
      const mem = pls(t);
      if (mem.length) mem.forEach(([, p]) => p.s++); else S.teams[t].b += 4;
      if (pid && S.P[pid]) { S.P[pid].s++; T.by = S.P[pid].n; } else { S.teams[t].b++; T.by = ''; }
      if (T.st >= ENIGMES.length) {
        T.fin = Date.now(); e.rank.push(t);
        const bonus = e.rank.length === 1 ? 6 : 3;
        if (mem.length) mem.forEach(([, p]) => p.s += bonus); else S.teams[t].b += bonus * 4;
        if (e.rank.length === 2) setTimeout(() => celebrate('Fin de l\u2019escape game', 'esc'), 1500);
      }
      return true;
    }
    T.err++; beep(200, .25); return false;
  }
  function hint(t, pid) {
    const T = S.esc.T[t];
    if (!S.esc.on || T.hint || T.st >= ENIGMES.length || Date.now() - T.since < HINT_MS - 500) return;
    T.hint = true; T.h++;
    if (pid && S.P[pid]) S.P[pid].s -= 1; else S.teams[t].b -= 1;
  }

  // ---------- Jeu des photos ----------
  function phReveal() {
    const ph = S.ph, cur = curPhoto(); if (!cur) return;
    const yr = ph.phase === 'y';
    for (const [id, a] of Object.entries(ph.ans)) if (S.P[id]) { const sc = phScore(a, cur); S.P[id].s += yr ? sc.ys : sc.ms; }
    for (const t of [0, 1]) { const sc = phScore(ph.tv[t] || {}, cur); S.teams[t].b += yr ? sc.ys : sc.ms; }
    ph.phase = yr ? 'yr' : 'mr'; beep(990, .2);
  }

  // ---------- Rendu ----------
  function save() { if (!DEMO) store.set('noel-host', S); }
  function render() { renderTop(); renderView(); push(); }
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
      ${Object.keys(S.P).length ? '' : `<button data-sc="${t}:-1" aria-label="Retirer un point">−</button><button data-sc="${t}:1" aria-label="Ajouter un point">+</button>`}</div>`).join('');
    $('#nav').innerHTML = VIEWS.map(([k, l]) => `<button data-v="${k}" aria-current="${S.view === k}">${l}</button>`).join('');
  }
  function renderView() {
    const main = $('#main');
    const keep = {}; main.querySelectorAll('input[id]:not([type=file]),select[id]').forEach(i => keep[i.id] = i.value);
    const focus = document.activeElement && document.activeElement.id;
    main.innerHTML = ({accueil: vAccueil, quiz: vQuiz, esc: vEsc, photos: vPhotos, final: vFinal}[S.view] || vAccueil)();
    for (const [k, v] of Object.entries(keep)) { const i = document.getElementById(k); if (i && !i.dataset.fixed) i.value = v; }
    if (focus) { const f = document.getElementById(focus); if (f && /INPUT|SELECT/.test(f.tagName) && f.type !== 'file') f.focus(); }
    if (S.view === 'accueil') drawQR();
    main.querySelectorAll('img[data-pid]').forEach(async im => { im.src = await photoUrl(im.dataset.pid); });
    tick();
  }
  const plChip = ([id, p]) => `<span class="pl ${p.on || id.startsWith('tv') ? '' : 'off'}"><span class="dot d${p.t}"></span>${esc(p.n)} <span class="muted">${p.s}</span></span>`;

  function vAccueil() {
    return `<div class="grid2">
      <section class="card">
        ${db ? `<h2 class="big">Scannez pour jouer</h2>
          <p class="mid">Chaque joueur scanne le QR code avec l'appareil photo de son téléphone et tape son prénom. Les équipes se forment automatiquement ; le bouton ⇄ change un joueur d'équipe.</p>
          <div class="row" style="align-items:flex-start;gap:24px"><div class="qr" id="qr"></div>
          <div><p class="muted" style="margin:0">Code de la salle</p><p class="big" style="margin:0;letter-spacing:.1em">${S.code}</p>
          <p class="muted" style="overflow-wrap:anywhere">${esc(joinUrl())}</p></div></div>`
        : `<h2 class="big">Mode télé</h2>
          <p class="mid">Firebase n'est pas encore configuré : on joue à la souris sur le PC, et les points vont aux équipes. Pour jouer avec les téléphones, suivez l'étape 1 du fichier README.</p>`}
        <form id="addp" class="row" style="margin-top:20px">
          <input id="addn" placeholder="Ajouter un joueur sans téléphone" maxlength="20" style="flex:1 1 220px">
          <button type="submit">Ajouter</button>
        </form>
      </section>
      <section class="card">
        <h2 class="big">Les équipes</h2>
        <p class="muted">Le score d'une équipe est la somme des scores de ses joueurs. S'il manque un joueur à une équipe, elle reçoit en plus la moyenne de ses joueurs.</p>
        ${[0, 1].map(t => `<div style="margin-top:18px"><div class="row"><span class="dot d${t}"></span>
          <input id="tn${t}" value="${esc(S.teams[t].n)}" data-fixed="1" maxlength="16" aria-label="Nom de l'équipe" style="max-width:240px;font-weight:900">
          <span class="mid"><b>${tot(t)}</b> pts${bonusT(t) ? ` <span class="muted">(dont +${bonusT(t)} joueur manquant)</span>` : ''}</span></div>
          <div class="players">${pls(t).map(e => plChip(e) + `<button class="alt" style="min-height:32px;padding:0 10px" data-sw="${e[0]}" title="Changer d'équipe">⇄</button>`).join('') || '<span class="muted">Personne pour l\u2019instant</span>'}</div></div>`).join('')}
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
      <div class="row"><button data-qrestart="1">Rejouer avec d'autres questions</button><button class="alt" data-go="esc">Jeu suivant : escape game</button></div></section>`;
    const n = online().length, a = Object.keys(Q.ans).length, turnT = Q.turn % 2;
    const who = n ? `<span class="tag">${a} / ${n} réponses</span>` : `<span class="tag" style="background:var(--t${turnT});color:#fff">Au tour de l'équipe ${esc(S.teams[turnT].n)}</span>`;
    const tag = n || Q.rev ? 'div' : 'button';
    const opts = q[1].map((o, i) => {
      const cls = Q.rev ? (i === q[2] ? 'good' : 'dim') : '';
      const voters = Q.rev ? pls().filter(([id]) => Q.ans[id] === i).map(([, p]) => esc(p.n)).join(', ') : '';
      return `<${tag} class="opt o${i} ${cls}" ${tag === 'button' ? `data-tv="${i}"` : ''}><i>${'ABCD'[i]}</i><span>${esc(o)}${voters ? `<br><small style="font-size:16px;opacity:.9">${voters}</small>` : ''}</span></${tag}>`;
    }).join('');
    return `<section class="card">
      <div class="row"><span class="tag">Question ${Q.i + 1} / ${Q.ord.length}</span><span class="tag" style="background:#0001">${q[3]}</span>${who}</div>
      <p class="big" style="margin:18px 0 0">${esc(q[0])}</p>
      <div class="opts">${opts}</div>
      <div class="row" style="margin-top:24px">
        ${Q.rev ? `<button data-qnext="1">${Q.i + 1 < Q.ord.length ? 'Question suivante' : 'Voir le résultat'}</button>` : n ? `<button data-qrev="1">Révéler la réponse</button>` : `<span class="mid">Sans téléphones : l'équipe donne sa réponse, cliquez dessus.</span>`}
      </div></section>`;
  }

  function vEsc() {
    const e = S.esc, N = ENIGMES.length;
    const fmt = s => Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0');
    if (!e.on) return `<section class="card"><h2 class="big">Le Grinch a volé la hotte du Père Noël !</h2>
      <p class="mid">Il l'a enfermée derrière ${N} coffres. Chaque équipe résout les énigmes ensemble. Chaque coffre ouvert rapporte 1 point à chaque joueur de l'équipe, et 1 point de plus à celui qui a tapé le bon code. Au dernier coffre, chaque joueur gagne 6 points si son équipe arrive première, 3 points si elle est seconde.</p>
      <p class="mid">Un indice se débloque après ${HINT_MS / 1000} secondes sur un coffre. Il coûte 1 point à celui qui le demande.</p>
      <button data-estart="1">Lancer le chrono</button></section>`;
    return `<div class="grid2">${[0, 1].map(t => {
      const T = e.T[t], g = ENIGMES[T.st], done = T.st >= N;
      return `<section class="card">
        <div class="row"><span class="dot d${t}"></span><h2 class="big" style="font-family:Nunito">${esc(S.teams[t].n)}</h2><span class="tag" id="et${t}">${fmt(Math.floor(((T.fin || Date.now()) - e.start) / 1000))}</span></div>
        <div class="track">${ENIGMES.map((_, i) => `<span class="${i < T.st ? 'on' : ''}"></span>`).join('')}</div>
        <p class="muted">${T.st} coffre${T.st > 1 ? 's' : ''} ouvert${T.st > 1 ? 's' : ''} sur ${N} · ${T.h} indice${T.h > 1 ? 's' : ''}</p>
        ${T.by ? `<p class="okc" style="margin:0">Dernier coffre ouvert par ${esc(T.by)} (+1 bonus)</p>` : ''}
        ${done ? `<p class="big okc">Hotte retrouvée ! ${e.rank[0] === t ? '1re place, +6 par joueur' : '2e place, +3 par joueur'}</p>`
        : `<p class="mid" style="margin-bottom:4px"><b>${esc(g.titre)}</b></p><p class="mid" style="margin-top:0">${esc(g.texte)}</p>
          ${T.hint ? `<p class="mid"><b>Indice :</b> ${esc(g.indice)}</p>` : ''}
          ${T.err ? `<p class="err">Mauvais code (${T.err} essai${T.err > 1 ? 's' : ''})</p>` : ''}
          <form class="row" data-ecode="${t}"><input id="ec${t}" placeholder="Code du coffre" autocomplete="off" style="flex:1 1 160px"><button type="submit">Ouvrir</button>
          ${T.hint ? '' : `<button type="button" class="alt" id="eh${t}" data-ehint="${t}" disabled>Indice</button>`}</form>`}
      </section>`;
    }).join('')}</div>
    <div class="row" style="margin-top:20px"><button data-fx="Fin de l\u2019escape game" data-fxk="esc">Terminer et voir les scores</button><button class="ghost" data-ereset="1">Recommencer l'escape game</button></div>`;
  }

  function vPhotos() {
    const ph = S.ph, cur = curPhoto(), list = S.photos;
    const ready = list.filter(p => p.y && p.m);
    const setup = `<section class="card" style="margin-top:24px">
      <h2 class="big">Vos photos (${list.length})</h2>
      <p class="mid">Choisissez des photos de famille sur ce PC (JPEG de préférence). La date est lue dans la photo ou dans le nom du fichier ; corrigez-la si besoin. Les photos restent sur ce PC, rien n'est envoyé en ligne.</p>
      <div class="row"><label for="phf" class="upl">Ajouter des photos</label><input type="file" id="phf" accept="image/*" multiple class="vh"><span class="muted" id="phmsg"></span></div>
      <div class="phl">${list.map(p => `<div class="phi ${p.y && p.m ? '' : 'warn'}">
        <img data-pid="${p.id}" alt="">
        <div class="row" style="gap:6px;padding:8px"><input type="number" min="1950" max="2100" data-py="${p.id}" value="${p.y || ''}" placeholder="Année" aria-label="Année" style="width:96px;padding:8px">
        <select data-pm="${p.id}" aria-label="Mois">${['<option value="">Mois</option>', ...MOIS.map((m, i) => `<option value="${i + 1}" ${p.m === i + 1 ? 'selected' : ''}>${m}</option>`)].join('')}</select>
        <button class="alt" data-pdel="${p.id}" style="min-height:40px;padding:0 12px" aria-label="Retirer la photo">✕</button></div></div>`).join('')}</div>
    </section>`;
    if (!ph.ord.length || !cur) return `<section class="card"><h2 class="big">Quand a été prise cette photo ?</h2>
      <p class="mid">Une photo de famille s'affiche sur la télé. Chacun devine d'abord l'année sur son téléphone, puis le mois. Bonne année : 1 point. Bon mois : 1 point. Les deux justes : 3 points. Une partie compte ${PH_NB} photos tirées au sort parmi les vôtres : c'est le jeu décisif, jusqu'à ${PH_NB * 3} points.</p>${ready.length && ready.length < PH_NB ? `<p class="err">Il faut au moins ${PH_NB} photos datées pour une partie complète (vous en avez ${ready.length}).</p>` : ''}
      ${ph.ord.length && !cur ? `<p class="big okc">Partie terminée !</p>` : ''}
      <button data-pstart="1" ${ready.length ? '' : 'disabled'}>${ready.length ? `Lancer la partie (${Math.min(PH_NB, ready.length)} photo${Math.min(PH_NB, ready.length) > 1 ? 's' : ''})` : 'Ajoutez d\u2019abord des photos datées'}</button></section>${setup}`;
    const n = online().length, a = Object.values(ph.ans).filter(x => ph.phase.startsWith('y') ? x.y !== undefined : x.m !== undefined).length;
    const answers = key => pls().filter(([id]) => ph.ans[id] && ph.ans[id][key] !== undefined).map(([id, p]) => {
      const v = ph.ans[id][key], sc = phScore(ph.ans[id], cur)[key === 'y' ? 'ys' : 'ms'];
      return `<span class="pl ${sc ? 'yes' : ''}"><span class="dot d${p.t}"></span>${esc(p.n)} : <b>${key === 'y' ? v : MOIS[v - 1]}</b>${sc ? ` +${sc}` : ''}</span>`;
    }).join('') + (n ? '' : [0, 1].filter(t => ph.tv[t] && ph.tv[t][key] !== undefined).map(t => {
      const v = ph.tv[t][key], sc = phScore(ph.tv[t], cur)[key === 'y' ? 'ys' : 'ms'];
      return `<span class="pl ${sc ? 'yes' : ''}"><span class="dot d${t}"></span>${esc(S.teams[t].n)} : <b>${key === 'y' ? v : MOIS[v - 1]}</b>${sc ? ` +${sc}` : ''}</span>`;
    }).join(''));
    const tvIn = key => n ? '' : `<div class="row" style="margin-top:12px">${[0, 1].map(t => key === 'y'
      ? `<input type="number" id="pt${t}" placeholder="Année ${esc(S.teams[t].n)}" min="1950" max="2100" style="flex:1 1 160px">`
      : `<select id="pt${t}" style="flex:1 1 160px"><option value="">Mois ${esc(S.teams[t].n)}</option>${MOIS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('')}</select>`).join('')}</div>`;
    let side;
    if (ph.phase === 'y') side = `<p class="big">En quelle année ?</p>${n ? `<span class="tag">${a} / ${n} réponses</span>` : '<p class="mid">Chaque équipe donne son année :</p>'}${tvIn('y')}
      <div class="row" style="margin-top:20px"><button data-preveal="1">Révéler l'année</button></div>`;
    else if (ph.phase === 'yr') side = `<p class="muted" style="margin:0">L'année</p><p class="timer" style="margin:0">${cur.y}</p><div class="players">${answers('y')}</div>
      <div class="row" style="margin-top:20px"><button data-pnext="m">Et le mois ?</button></div>`;
    else if (ph.phase === 'm') side = `<p class="muted" style="margin:0">C'était en ${cur.y}</p><p class="big">Quel mois ?</p>${n ? `<span class="tag">${a} / ${n} réponses</span>` : '<p class="mid">Chaque équipe donne son mois :</p>'}${tvIn('m')}
      <div class="row" style="margin-top:20px"><button data-preveal="1">Révéler le mois</button></div>`;
    else side = `<p class="muted" style="margin:0">Prise en</p><p class="timer" style="margin:0;font-size:clamp(40px,5vw,84px)">${MOIS[cur.m - 1]} ${cur.y}</p><div class="players">${answers('m')}</div>
      <div class="row" style="margin-top:20px"><button data-pnext="next">${ph.i + 1 < ph.ord.length ? 'Photo suivante' : 'Terminer'}</button></div>`;
    return `<div class="phgame">
      <section class="phframe"><img data-pid="${cur.id}" alt="Photo de famille à dater"></section>
      <section class="card"><span class="tag">Photo ${ph.i + 1} / ${ph.ord.length}</span><div style="margin-top:14px">${side}</div>
        <p style="margin-top:24px"><button class="alt" data-pstop="1">Arrêter la partie</button></p></section>
    </div>`;
  }
  async function addPhotos(files) {
    let k = 0, nodate = 0;
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      k++; const msg = $('#phmsg'); if (msg) msg.textContent = `Import ${k} / ${files.length}…`;
      const d = await photoDate(f), id = 'ph' + rid(8);
      try { await pdb.put(id, await shrink(f)); } catch (e) { continue; }
      if (!d) nodate++;
      S.photos.push({id, y: d ? d.y : null, m: d ? d.m : null});
    }
    save(); render();
    const m2 = $('#phmsg'); if (m2) m2.textContent = nodate ? `${nodate} photo${nodate > 1 ? 's' : ''} sans date : complétez l'année et le mois.` : `${k} photo${k > 1 ? 's' : ''} ajoutée${k > 1 ? 's' : ''}.`;
  }

  function vFinal() {
    const a = tot(0), b = tot(1), w = a === b ? -1 : a > b ? 0 : 1, R = ranking();
    return `${DEMO ? '<p class="mid" style="margin:0 0 16px">Démo avec 8 joueurs fictifs : lancez le classement provisoire (fin d\u2019un jeu) ou la grande révélation finale (après les 3 jeux). Montez le son.</p>' : ''}<div class="grid2">
      <section class="card">
        <h2 class="big">Classement des équipes</h2>
        ${[0, 1].sort((x, y) => tot(y) - tot(x)).map((t, i) => `<div class="rk"><span class="rn">${w < 0 ? 1 : i + 1}</span><span class="dot d${t}"></span><b>${esc(S.teams[t].n)}</b><span class="rs">${tot(t)} pts</span></div>`).join('')}
        <p class="muted">Somme des scores individuels${[0, 1].some(bonusT) ? ` ; ${[0, 1].filter(bonusT).map(t => esc(S.teams[t].n) + ' reçoit +' + bonusT(t) + ' pour le joueur manquant').join(', ')}` : ''}.</p>
        <div class="row" style="margin-top:12px"><button data-grand="1">Grande révélation finale</button><button class="alt" data-fx="Point d\u2019étape">Classement provisoire</button></div>
        <p class="muted">Jeux terminés : ${['quiz', 'esc', 'photos'].filter(k => (S.done || {})[k]).length} sur 3.</p>
      </section>
      <section class="card">
        <h2 class="big">Classement individuel</h2>
        ${R.map(x => `<div class="rk"><span class="rn">${x.r}</span><span class="dot d${x.t}"></span><b>${esc(x.n)}</b><span class="rs">${x.s} pt${Math.abs(x.s) > 1 ? 's' : ''}</span></div>`).join('') || '<p class="muted">Aucun joueur pour l\u2019instant.</p>'}
      </section></div>`;
  }

  // ---------- Animation féerique de fin de jeu ----------
  function jingle() {
    const n = [659, 659, 659, 0, 659, 659, 659, 0, 659, 784, 523, 587, 659];
    n.forEach((f, i) => f && setTimeout(() => beep(f, .22), i * 190));
    setTimeout(() => [1047, 1319, 1568].forEach((f, i) => setTimeout(() => beep(f, .35), i * 90)), 4600);
  }
  function celebrate(title, key) {
    if (key) { S.done = S.done || {}; S.done[key] = true; }
    const allDone = ['quiz', 'esc', 'photos'].every(k => (S.done || {})[k]);
    S.fx = {title, at: Date.now()}; save(); push();
    const old = $('#fx'); if (old) old.remove();
    const R = ranking(), top = R.slice(0, 3), rest = R.slice(3);
    const order = [1, 0, 2].filter(i => top[i]);
    const a = tot(0), b = tot(1), wt = a === b ? -1 : a > b ? 0 : 1;
    const flakes = Array.from({length: 46}, () => `<i style="left:${Math.random() * 100}%;font-size:${10 + Math.random() * 22}px;animation-duration:${6 + Math.random() * 8}s;animation-delay:${-Math.random() * 10}s">\u2745</i>`).join('');
    const stars = Array.from({length: 30}, () => `<b style="left:${Math.random() * 100}%;top:${Math.random() * 60}%;animation-delay:${Math.random() * 3}s"></b>`).join('');
    const o = document.createElement('div'); o.id = 'fx'; o.className = 'fx';
    o.innerHTML = `<div class="fxsky">${stars}</div><div class="fxsnow">${flakes}</div>
      <div class="fxin">
        <h2 class="fest fxt">${esc(title)}</h2><p class="fxsub">Classement provisoire</p>
        <div class="fxteams">${[0, 1].map(t => `<div class="fxteam ${wt === t ? 'win' : ''}" style="--c:var(--t${t})"><span>${esc(S.teams[t].n)}</span><b data-count="${tot(t)}">0</b></div>`).join('<em>VS</em>')}</div>
        <p class="fxwin">${wt < 0 ? 'Égalité parfaite entre les équipes !' : 'L\u2019équipe ' + esc(S.teams[wt].n) + ' mène la danse !'}</p>
        ${top.length ? `<div class="fxpod">${order.map(i => `<div class="fxp p${i + 1}" style="--d:${[4.2, 3.4, 2.6][i]}s"><span class="fxn">${esc(top[i].n)}</span><span class="fxs">${top[i].s} pt${Math.abs(top[i].s) > 1 ? 's' : ''}</span><div class="fxstep"><span>${top[i].r}</span></div></div>`).join('')}</div>` : ''}
        ${rest.length ? `<div class="fxrest">${rest.map(x => `<span><b>${x.r}.</b> ${esc(x.n)} · ${x.s}</span>`).join('')}</div>` : ''}
        <div class="fxbtn row" style="justify-content:center">${allDone ? '<button data-grand="1" class="fxgo">Place à la grande révélation finale</button><button data-fxclose="1" class="alt">Plus tard</button>' : '<button data-fxclose="1">Continuer</button>'}</div>
      </div>`;
    document.body.appendChild(o);
    o.addEventListener('click', ev => { if (ev.target.closest('[data-grand]')) { o.remove(); grandReveal(); } });
    o.addEventListener('click', ev => { if (ev.target.closest('[data-fxclose]')) { S.fx = null; o.remove(); save(); render(); } });
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    o.querySelectorAll('[data-count]').forEach(el => {
      const end = +el.dataset.count, t0 = performance.now() + (reduce ? 0 : 900), dur = reduce ? 1 : 1400;
      const step = now => { const k = Math.min(1, Math.max(0, (now - t0) / dur)); el.textContent = Math.round(end * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
    jingle();
    if (!reduce) setTimeout(confetti, 4300);
  }

  // ---------- Grande révélation finale ----------
  function firework(layer, x, y, big) {
    const cols = ['#f3c244', '#fff4c2', '#ff6b6b', '#7ee3a0', '#9fd3ff', '#ffb3e6'], col = cols[Math.floor(Math.random() * cols.length)], n = big ? 36 : 24;
    const fw = document.createElement('div'); fw.className = 'fw'; fw.style.left = x + '%'; fw.style.top = y + '%';
    fw.innerHTML = Array.from({length: n}, (_, i) => `<i style="--a:${i * 360 / n}deg;--r:${(big ? 190 : 120) + Math.random() * 60}px;background:${Math.random() < .3 ? '#fff' : col}"></i>`).join('');
    layer.appendChild(fw); setTimeout(() => fw.remove(), 1900);
    beep(180 + Math.random() * 120, .25);
  }
  function drumroll(ms) { const end = Date.now() + ms; const go = () => { if (Date.now() > end || !$('#gr')) return; beep(110 + Math.random() * 30, .05); setTimeout(go, 70); }; go(); }
  let stopMusic = null;
  function grandReveal() {
    const R = ranking(), top = R.slice(0, 3), rest = R.slice(3).reverse();
    const a = tot(0), b = tot(1), wt = a === b ? -1 : a > b ? 0 : 1;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Chronologie (ms)
    const T = {title: 800, rest: 6500}; T.p3 = T.rest + rest.length * 1100 + 2600; T.p2 = T.p3 + 2400; T.p1 = T.p2 + 3600; T.teams = T.p1 + 5200; T.win = T.teams + 4200; T.end = T.win + 2500;
    S.fx = {title: 'Révélation finale', final: true, until: Date.now() + (reduce ? 0 : T.win)}; save(); push();
    setTimeout(push, (reduce ? 0 : T.win) + 300);
    ['#fx', '#gr'].forEach(i => { const e = $(i); if (e) e.remove(); });
    if (stopMusic) stopMusic();
    // Intensité de la musique : intro calme, thème, baisse pendant les roulements, apothéose au champion et à la victoire.
    const dips = [[T.p3 - 2400, T.p3], [T.p2 - 2200, T.p2], [T.p1 - 3400, T.p1], [T.teams, T.win]];
    const cue = ms => reduce ? 1 : dips.some(([a, b]) => ms >= a && ms < b) ? -1 : ms < T.rest ? 0 : ms >= T.win || (ms >= T.p1 && ms < T.teams) ? 2 : 1;
    stopMusic = noelMusic(cue, T.end + 30000);
    const stars = Array.from({length: 70}, () => `<b style="left:${Math.random() * 100}%;top:${Math.random() * 70}%;animation-delay:${Math.random() * 3}s;transform:scale(${.4 + Math.random()})"></b>`).join('');
    const flakes = Array.from({length: 60}, () => `<i style="left:${Math.random() * 100}%;font-size:${8 + Math.random() * 26}px;animation-duration:${7 + Math.random() * 9}s;animation-delay:${-Math.random() * 12}s">\u2745</i>`).join('');
    const sleigh = `<svg class="sleigh" viewBox="0 0 420 110" aria-hidden="true"><g fill="#f3c244">
      ${[0, 1, 2].map(k => `<g transform="translate(${255 + k * 55} ${18 + k * 4})"><ellipse cx="22" cy="40" rx="20" ry="10"/><path d="M36 34 L46 18 L52 20 L44 36Z"/><circle cx="50" cy="16" r="6"/><path d="M48 10 L44 0 M48 10 L54 1 M52 10 L60 2" stroke="#f3c244" stroke-width="3" fill="none"/><path d="M8 46 L2 64 M14 48 L14 66 M30 48 L32 66 M36 46 L42 63" stroke="#f3c244" stroke-width="4" stroke-linecap="round"/></g>`).join('')}
      <path d="M250 62 L205 70" stroke="#f3c244" stroke-width="2"/>
      <path d="M40 40 Q46 78 96 80 L190 80 Q206 80 206 60 L206 44 L150 52 Q120 56 100 40Z"/>
      <path d="M30 92 L196 92 Q214 92 220 78" stroke="#f3c244" stroke-width="5" fill="none" stroke-linecap="round"/>
      <circle cx="120" cy="30" r="18" fill="#d6453d"/><path d="M104 24 Q120 0 136 24Z" fill="#d6453d"/><circle cx="120" cy="6" r="5" fill="#fff"/>
      <rect x="150" y="18" width="26" height="26" rx="3" fill="#2f9e5a"/><rect x="160" y="18" width="6" height="26" fill="#fff"/></g>
      ${Array.from({length: 14}, (_, i) => `<circle cx="${30 - i * 14}" cy="${92 - Math.sin(i / 2) * 8}" r="${4 - i * .25}" fill="#fff4c2" opacity="${1 - i / 14}"/>`).join('')}</svg>`;
    const o = document.createElement('div'); o.id = 'gr'; o.className = 'fx gr';
    o.innerHTML = `<div class="aurora"><span></span><span></span><span></span></div><div class="fxsky">${stars}</div><div class="fxsnow">${flakes}</div>${sleigh}<div class="fwl"></div>
      <div class="fxin">
        <h2 class="fest grt">La grande révélation</h2>
        <p class="fxsub grs">Après 3 jeux, voici le classement final…</p>
        <div class="grrest">${rest.map(x => `<span class="gs"><b>${x.r}e</b> ${esc(x.n)} · ${x.s}</span>`).join('')}</div>
        <div class="fxpod">${[1, 0, 2].filter(i => top[i]).map(i => `<div class="fxp p${i + 1} gs" data-k="p${i + 1}"><span class="fxn">${esc(top[i].n)}</span><span class="fxs">${top[i].s} pt${Math.abs(top[i].s) > 1 ? 's' : ''}</span><div class="fxstep"><span>${top[i].r}</span></div></div>`).join('')}</div>
        <p class="grchamp gs" data-k="champ">${top[0] ? (top.filter(x => x.r === 1).map(x => esc(x.n)).join(' et ')) + (top.filter(x => x.r === 1).length > 1 ? ' : champions de Noël !' : ' : champion de Noël !') : ''}</p>
        <div class="grteams gs" data-k="teams"><p class="fxsub">Et l'équipe gagnante est…</p>
          <div class="fxteams" style="animation:none">${[0, 1].map(t => `<div class="fxteam" data-team="${t}" style="--c:var(--t${t})"><span>${esc(S.teams[t].n)}</span><b data-count="${tot(t)}">?</b></div>`).join('<em>VS</em>')}</div></div>
        <p class="grwin gs" data-k="win">${wt < 0 ? 'Égalité parfaite ! Tout le monde a gagné Noël !' : 'Victoire de l\u2019équipe ' + esc(S.teams[wt].n) + ' !'}</p>
        <div class="fxbtn row gs" data-k="end" style="justify-content:center"><button data-grclose="1">Joyeux Noël !</button><button class="alt" data-grre="1">Rejouer la révélation</button></div>
      </div>`;
    document.body.appendChild(o);
    o.addEventListener('click', ev => {
      if (ev.target.closest('[data-grclose]')) { if (stopMusic) stopMusic(); S.fx = null; o.remove(); save(); render(); }
      else if (ev.target.closest('[data-grre]')) grandReveal();
    });
    const show = sel => o.querySelectorAll(sel).forEach(e => e.classList.add('on'));
    const layer = o.querySelector('.fwl');
    const burst = (k, big) => { for (let i = 0; i < k; i++) setTimeout(() => $('#gr') && firework(layer, 10 + Math.random() * 80, 8 + Math.random() * 45, big), i * 260); };
    const count = () => o.querySelectorAll('[data-count]').forEach(el => {
      const end = +el.dataset.count, t0 = performance.now(), dur = reduce ? 1 : 3200;
      const step = now => { const k = Math.min(1, (now - t0) / dur); el.textContent = Math.round(end * (1 - (1 - k) ** 4)); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
    const crown = () => { o.querySelectorAll('[data-team]').forEach(e => e.classList.toggle('win', wt < 0 || +e.dataset.team === wt)); };
    if (reduce) { o.classList.add('still'); show('.gs'); o.querySelectorAll('.grrest .gs').forEach(e => e.classList.add('on')); count(); crown(); return; }
    const at = (ms, fn) => setTimeout(() => { if ($('#gr') === o) fn(); }, ms);
    o.classList.add('intro');
    at(T.rest - 600, () => o.classList.remove('intro'));
    o.querySelectorAll('.grrest .gs').forEach((e, i) => at(T.rest + i * 1100, () => { e.classList.add('on'); beep(520 + i * 40, .12); }));
    at(T.p3 - 2400, () => drumroll(2300)); at(T.p3, () => { show('[data-k=p3]'); burst(2); });
    at(T.p2 - 2200, () => drumroll(2100)); at(T.p2, () => { show('[data-k=p2]'); burst(3); });
    at(T.p1 - 3400, () => { drumroll(3300); o.classList.add('dim'); });
    at(T.p1, () => { o.classList.remove('dim'); show('[data-k=p1]'); show('[data-k=champ]'); burst(8, true); confetti(); });
    at(T.teams - 400, () => { o.querySelector('[data-k=teams]').scrollIntoView({behavior: 'smooth', block: 'center'}); });
    at(T.teams, () => { show('[data-k=teams]'); drumroll(3800); count(); });
    at(T.win, () => { crown(); show('[data-k=win]'); burst(12, true); confetti(); setTimeout(confetti, 1800); });
    at(T.win + 1200, () => { show('[data-k=end]'); o.querySelector('[data-k=end]').scrollIntoView({behavior: 'smooth', block: 'end'}); });
    for (let k = 0; k < 6; k++) at(T.win + 3000 + k * 1600, () => burst(3));
  }
  function confetti() {
    const c = document.createElement('div'); c.className = 'conf';
    const cols = ['#f3c244', '#fbf7f0', '#2f9e5a', '#d6453d', '#d9822b'];
    c.innerHTML = Array.from({length: 140}, () => `<i style="left:${Math.random() * 100}%;background:${cols[Math.floor(Math.random() * 5)]};animation-delay:${Math.random() * 1.5}s"></i>`).join('');
    document.body.appendChild(c); setTimeout(() => c.remove(), 5500);
  }

  // ---------- Chrono de l'escape game ----------
  function tick() {
    if (S.view !== 'esc' || !S.esc.on) return;
    for (const t of [0, 1]) {
      const T = S.esc.T[t], el = document.getElementById('et' + t), hb = document.getElementById('eh' + t);
      if (el) { const s = Math.floor(((T.fin || Date.now()) - S.esc.start) / 1000); el.textContent = Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0'); }
      if (hb) { const left = Math.ceil((HINT_MS - (Date.now() - T.since)) / 1000); hb.disabled = left > 0; hb.textContent = left > 0 ? `Indice dans ${left} s` : 'Indice (−1 point)'; }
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
    else if (d.sw) { const p = S.P[d.sw]; if (p) { p.t = 1 - p.t; if (room && !d.sw.startsWith('tv')) room.child('players/' + d.sw + '/team').set(p.t); } }
    else if (d.reset) {
      if (!d.confirm) { d.confirm = '1'; b.textContent = 'Cliquez encore pour confirmer'; return; }
      const keepP = S.P, keepPh = S.photos; S = fresh(); S.P = keepP; S.photos = keepPh; for (const p of Object.values(S.P)) p.s = 0; connectRoom();
    }
    // Quiz
    else if (d.tv !== undefined) { const q = QUIZ[S.quiz.ord[S.quiz.i]]; S.quiz.rev = true; if (+d.tv === q[2]) { S.teams[S.quiz.turn % 2].b++; beep(990, .2); } else beep(200, .3); }
    else if (d.qrev) { const q = QUIZ[S.quiz.ord[S.quiz.i]]; S.quiz.rev = true; for (const [id, a] of Object.entries(S.quiz.ans)) if (a === q[2] && S.P[id]) S.P[id].s++; beep(990, .2); }
    else if (d.qnext) { S.quiz.i++; S.quiz.rev = false; S.quiz.ans = {}; S.quiz.turn++; if (S.quiz.i >= S.quiz.ord.length) celebrate('Fin du quiz', 'quiz'); }
    else if (d.qrestart) { S.quiz = {ord: pickQuiz(), i: 0, rev: false, ans: {}, turn: 0}; }
    // Escape
    else if (d.estart) { S.esc = newEsc(); S.esc.on = true; S.esc.start = Date.now(); S.esc.T.forEach(T => T.since = S.esc.start); }
    else if (d.ehint) { hint(+d.ehint); }
    else if (d.ereset) { S.esc = newEsc(); }
    // Photos
    else if (d.pstart) { S.ph = newPh(); S.ph.ord = shuffle(S.photos.filter(p => p.y && p.m).map(p => p.id)).slice(0, PH_NB); }
    else if (d.preveal) {
      if (!online().length) for (const t of [0, 1]) { const i = document.getElementById('pt' + t), v = i ? parseInt(i.value, 10) : NaN; if (!isNaN(v)) S.ph.tv[t][S.ph.phase === 'y' ? 'y' : 'm'] = v; }
      phReveal();
    }
    else if (d.pnext === 'm') { S.ph.phase = 'm'; }
    else if (d.pnext === 'next') { S.ph.i++; S.ph.phase = 'y'; S.ph.ans = {}; S.ph.tv = [{}, {}]; if (S.ph.i >= S.ph.ord.length) celebrate('Fin du jeu des photos', 'photos'); }
    else if (d.pstop) { S.ph = newPh(); }
    else if (d.pdel) { const id = d.pdel; S.photos = S.photos.filter(p => p.id !== id); pdb.del(id); if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; } }
    // Classement
    else if (d.fx) { celebrate(d.fx, d.fxk); }
    else if (d.grand) { grandReveal(); return; }
    else if (d.fxclose) { S.fx = null; const o = $('#fx'); if (o) o.remove(); }
    else return;
    save(); render();
  });
  app.addEventListener('submit', ev => {
    ev.preventDefault();
    const f = ev.target;
    if (f.id === 'addp') {
      const n = $('#addn').value.trim().slice(0, 20); if (!n) return;
      S.P['tv' + rid(5)] = {n, t: autoTeam(), s: 0, on: false}; $('#addn').value = '';
    } else if (f.dataset.ecode !== undefined) {
      const t = +f.dataset.ecode, i = $('#ec' + t);
      if (tryCode(t, i.value)) i.value = '';
    }
    save(); render();
  });
  app.addEventListener('change', ev => {
    const el = ev.target, m = /^tn([01])$/.exec(el.id);
    if (m) { S.teams[+m[1]].n = el.value.trim().slice(0, 16) || (m[1] === '0' ? 'Rennes' : 'Lutins'); save(); render(); return; }
    if (el.id === 'phf') { const files = [...el.files]; el.value = ''; addPhotos(files); return; }
    if (el.dataset.py || el.dataset.pm) {
      const p = S.photos.find(x => x.id === (el.dataset.py || el.dataset.pm)); if (!p) return;
      const v = parseInt(el.value, 10);
      if (el.dataset.py) p.y = v > 1900 && v < 2100 ? v : null; else p.m = v >= 1 && v <= 12 ? v : null;
      save(); render();
    }
  });

  // ---------- Démarrage ----------
  shell();
  S.fx = null;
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
  let screen = null, hintAt = 0, hintKey = '', yGuess = null;
  if (!db) {
    app.innerHTML = `<div class="phone"><div class="card"><h1 class="fest" style="color:var(--bg)">Oups</h1><p class="mid">La connexion au jeu n'est pas configurée. Préviens l'organisateur (fichier config.js).</p></div></div>`;
    return;
  }
  const room = db.ref('rooms/' + code);
  const send = m => room.child('inbox').push(Object.assign({pid, t: firebase.database.ServerValue.TIMESTAMP}, m));

  function join() {
    const ref = room.child('players/' + pid);
    ref.update({name: me.name, online: true});
    ref.child('online').onDisconnect().set(false);
    db.ref('.info/connected').on('value', s => { if (s.val() === true) { ref.child('online').set(true); ref.child('online').onDisconnect().set(false); } });
    room.child('screens/' + pid).on('value', s => { screen = s.val(); draw(); });
  }

  function form() {
    app.innerHTML = `<div class="phone">
      <div class="ph-h"><h1>Jeux de Noël</h1><span class="tag">Salle ${esc(code)}</span></div>
      <form class="card" id="jf">
        <label for="nm" class="mid"><b>Ton prénom</b></label>
        <input id="nm" maxlength="20" autocomplete="given-name" required style="margin-top:8px" value="${esc(me ? me.name : '')}">
        <p class="muted">Ton équipe sera choisie automatiquement.</p>
        <button type="submit" style="width:100%">C'est parti !</button>
      </form></div>`;
    $('#jf').onsubmit = e => {
      e.preventDefault();
      const name = $('#nm').value.trim().slice(0, 20); if (!name) return;
      me = {name}; store.set('noel-me-' + code, me);
      app.innerHTML = `<div class="phone"><div class="card"><p class="mid">Connexion…</p></div></div>`;
      join();
    };
  }

  function hintTick() {
    const hb = $('#hb'); if (!hb) return;
    const left = Math.ceil((hintAt - Date.now()) / 1000);
    hb.disabled = left > 0; hb.textContent = left > 0 ? `Indice disponible dans ${left} s` : 'Indice (coûte 1 point à l\u2019équipe)';
  }
  setInterval(hintTick, 250);

  function draw() {
    const s = screen;
    if (!s) { app.innerHTML = `<div class="phone"><div class="card"><p class="mid">Connecté ! Regarde la télé, le jeu va commencer.</p></div></div>`; return; }
    const h = s.hdr || {};
    const head = `<div class="ph-h"><div><b style="font-size:20px">${esc(h.n)}</b><br><span class="dot d${h.t}"></span> ${esc(h.team)} · ${h.s ?? '?'} pt${h.s > 1 ? 's' : ''}</div>
      <div style="text-align:right;font-weight:900">${esc((h.tn || [])[0])} ${h.ts ? h.ts[0] : '?'}<br>${esc((h.tn || [])[1])} ${h.ts ? h.ts[1] : '?'}</div></div>`;
    let body = '';
    if (s.s === 'quiz') {
      body = `<div class="card"><span class="tag">Question ${s.n} / ${s.tot}</span><p class="mid"><b>${esc(s.q)}</b></p>
        ${s.mine >= 0 ? `<p class="mid okc">Réponse envoyée : ${'ABCD'[s.mine]}. Attends la révélation !</p>` : ''}</div>
        <div class="opts">${(s.o || []).map((o, i) => `<button class="opt o${i} ${s.mine >= 0 && s.mine !== i ? 'dim' : ''}" data-a="${i}" ${s.mine >= 0 ? 'disabled' : ''}><i>${'ABCD'[i]}</i><span>${esc(o)}</span></button>`).join('')}</div>`;
    } else if (s.s === 'quizr') {
      body = `<div class="card" style="text-align:center"><p class="big ${s.ok ? 'okc' : 'err'}">${s.ok ? 'Bonne réponse ! +1' : s.none ? 'Pas de réponse…' : 'Raté !'}</p><p class="mid">La réponse était : <b>${esc(s.good)}</b></p></div>`;
    } else if (s.s === 'esc') {
      const key = s.k + ':' + s.hs;
      if (key !== hintKey) { hintKey = key; hintAt = Date.now() + (s.hw || 0); }
      body = `<div class="card"><span class="tag">${esc(s.titre)}</span>
        <div class="track">${Array.from({length: s.tot}, (_, i) => `<span class="${i < s.k ? 'on' : ''}"></span>`).join('')}</div>
        <p class="mid">${esc(s.texte)}</p>${s.indice ? `<p class="mid"><b>Indice :</b> ${esc(s.indice)}</p>` : ''}
        ${s.err ? `<p class="err">Mauvais code (${s.err} essai${s.err > 1 ? 's' : ''})</p>` : ''}
        <form id="cf"><input id="cv" placeholder="Code du coffre" autocomplete="off" autocapitalize="characters"><button type="submit" style="width:100%;margin-top:10px">Ouvrir le coffre</button></form>
        ${s.indice ? '' : `<button class="alt" id="hb" style="width:100%;margin-top:10px" disabled>Indice</button>`}</div>`;
    } else if (s.s === 'py') {
      const [lo, hi] = s.r || [2000, 2026];
      if (yGuess === null || yGuess < lo || yGuess > hi) yGuess = Math.round((lo + hi) / 2);
      body = s.mine ? `<div class="card" style="text-align:center"><span class="tag">Photo ${s.n} / ${s.tot}</span><p class="mid">Tu as répondu</p><p class="big">${s.mine}</p><p class="mid">Attends la révélation sur la télé !</p></div>`
        : `<div class="card" style="text-align:center"><span class="tag">Photo ${s.n} / ${s.tot}</span><p class="mid"><b>En quelle année a été prise la photo ?</b></p>
          <div class="row" style="justify-content:center;flex-wrap:nowrap"><button class="alt" data-yd="-1" style="font-size:28px;width:64px" aria-label="Année précédente">−</button><span class="big" id="yv" style="min-width:4ch">${yGuess}</span><button class="alt" data-yd="1" style="font-size:28px;width:64px" aria-label="Année suivante">+</button></div>
          <input type="range" id="yr" min="${lo}" max="${hi}" value="${yGuess}" style="margin:18px 0;padding:0;border:0" aria-label="Année">
          <button id="ys" style="width:100%">Valider ${yGuess}</button></div>`;
    } else if (s.s === 'rank') {
      const medal = ['', 'Or', 'Argent', 'Bronze'][s.r] || '';
      body = `<div class="card" style="text-align:center"><span class="tag">${esc(s.title)}</span>
        <p class="mid" style="margin-bottom:0">Ta place</p><p class="timer" style="margin:4px 0">${s.r === 1 ? '1er' : s.r + 'e'}</p>
        <p class="mid" style="margin-top:0">sur ${s.of} joueurs · <b>${s.sc} pt${Math.abs(s.sc) > 1 ? 's' : ''}</b>${medal ? `<br><span class="tag">Médaille ${medal}</span>` : ''}</p>
        <p class="mid">${esc(s.team)}</p><p class="muted">Regarde la télé !</p></div>`;
    } else if (s.s === 'pm') {
      body = `<div class="card" style="text-align:center"><span class="tag">Photo ${s.n} / ${s.tot}</span><p class="mid">C'était en <b>${s.y}</b>. <b>Quel mois ?</b></p>
        ${s.mine ? `<p class="mid okc">Réponse envoyée : ${MOIS[s.mine - 1]}</p>` : ''}
        <div class="months">${MOIS3.map((m, i) => `<button class="${s.mine === i + 1 ? '' : 'alt'}" data-m="${i + 1}" ${s.mine ? 'disabled' : ''}>${m}</button>`).join('')}</div></div>`;
    } else {
      body = `<div class="card"><p class="mid">${esc(s.msg)}</p></div>`;
    }
    const keep = $('#cv') ? $('#cv').value : '';
    app.innerHTML = `<div class="phone">${head}${body}<p style="text-align:center;margin-top:20px"><button class="ghost" id="chg">Changer de prénom</button></p></div>`;
    if ($('#cv')) $('#cv').value = keep;
    app.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { send({a: 'ans', i: +b.dataset.a}); if (navigator.vibrate) navigator.vibrate(40); });
    if ($('#cf')) $('#cf').onsubmit = e => { e.preventDefault(); const v = $('#cv').value.trim(); if (v) { send({a: 'code', v: v.slice(0, 30)}); $('#cv').value = ''; } };
    if ($('#hb')) { $('#hb').onclick = () => send({a: 'hint'}); hintTick(); }
    const setY = v => { yGuess = v; $('#yv').textContent = v; $('#yr').value = v; $('#ys').textContent = 'Valider ' + v; };
    app.querySelectorAll('[data-yd]').forEach(b => b.onclick = () => { const r = $('#yr'); setY(Math.min(+r.max, Math.max(+r.min, yGuess + +b.dataset.yd))); });
    if ($('#yr')) $('#yr').oninput = e => setY(+e.target.value);
    if ($('#ys')) $('#ys').onclick = () => { send({a: 'py', v: yGuess}); if (navigator.vibrate) navigator.vibrate(40); };
    app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { send({a: 'pm', v: +b.dataset.m}); if (navigator.vibrate) navigator.vibrate(40); });
    $('#chg').onclick = () => { room.child('screens/' + pid).off(); form(); };
  }

  if (me) { app.innerHTML = `<div class="phone"><div class="card"><p class="mid">Connexion…</p></div></div>`; join(); }
  else form();
}
}
