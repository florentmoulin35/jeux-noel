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
const LOCK_MS = (window.BLOCAGE_ERREUR ?? 10) * 1000; // blocage de l'escape game après un mauvais code
const PH_NB = window.PHOTOS_NB || 20;
const QUIZ_MS = (window.QUIZ_CHRONO || 15) * 1000, PH_MS = (window.PHOTO_CHRONO || 30) * 1000;
const PP_MS = (window.PROCHE_CHRONO || 30) * 1000, VF_MS = (window.VF_CHRONO || 15) * 1000;
const GAMES = ['quiz', 'pp', 'vf', 'esc', 'photos'];
// Nombre lisible : 1946 reste 1946, 25000 devient 25 000.
const fmtN = n => Math.abs(n) >= 10000 ? Number(n).toLocaleString('fr-FR') : String(n).replace('.', ',');
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
// Ajuste la taille d'un bloc pour qu'il tienne dans la hauteur disponible (pas de défilement sur la télé).
function fitBox(el, avail, min = 0.45) {
  if (!el) return;
  el.style.zoom = '';
  const fits = z => { el.style.zoom = z; return el.getBoundingClientRect().height <= avail + 1; };
  if (fits(1)) { el.style.zoom = ''; return; }
  let lo = min, hi = 1;
  for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
  el.style.zoom = lo;
}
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

// Musique originale du générique : valse en fa majeur (boîte à musique, cordes, grelots, cuivres).
// cue(ms) donne l'intensité : 0 boîte à musique seule, 1 + nappe et basse, 2 + valse et grelots, 3 + cuivres.
function introMusic(cue, maxMs) {
  let ctx;
  try { ctx = audio = audio || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume && ctx.resume(); } catch (e) { return () => {}; }
  const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  master.gain.setTargetAtTime(.85, ctx.currentTime, .6);
  // petite réverbération (échos) pour l'ambiance
  const dl = ctx.createDelay(); dl.delayTime.value = .29; const fb = ctx.createGain(); fb.gain.value = .32; const wet = ctx.createGain(); wet.gain.value = .35;
  dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(master);
  const bus = ctx.createGain(); bus.connect(master); bus.connect(dl);
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  const noise = ctx.createBuffer(1, ctx.sampleRate * .3, ctx.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const env = (g, t, a, v, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
  const osc = (type, f, t, a, v, dec, filt) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; env(g, t, a, v, dec);
    if (filt) { const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = filt; o.connect(lp); lp.connect(g); } else o.connect(g);
    g.connect(bus); o.start(t); o.stop(t + a + dec + .05);
  };
  const box = (m, t, v) => { osc('sine', hz(m), t, .004, v, 1.8); osc('sine', hz(m) * 3.01, t, .002, v * .18, .35); osc('sine', hz(m) * 5.2, t, .002, v * .05, .15); };
  const pad = (m, t, v, d) => { osc('triangle', hz(m), t, .5, v, d); osc('sawtooth', hz(m) * 1.003, t, .6, v * .25, d, 1200); };
  const sleigh = (t, v) => { const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 7500; s.connect(hp); hp.connect(g); g.connect(bus); env(g, t, .004, v, .08); s.start(t); s.stop(t + .14); };
  const timp = (t, v) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(52, t + .3); env(g, t, .006, v, .5); o.connect(g); g.connect(bus); o.start(t); o.stop(t + .6); };
  // Thème A et B (8 mesures à 3 temps), accords et basse ; [note MIDI, durée en temps]
  const F = [53, 57, 60], Dm = [50, 53, 57], Bb = [46, 50, 53], C = [48, 52, 55], Am = [45, 48, 52];
  const A = {ch: [F, Dm, Bb, C, F, Am, [Bb, C], F], bass: [41, 38, 46, 48, 41, 45, 46, 41],
    mel: [[[72, 1], [77, 2]], [[76, 1], [74, 1], [69, 1]], [[70, 1], [74, 1], [77, 1]], [[76, 3]], [[72, 1], [77, 1], [81, 1]], [[79, 1], [76, 1], [72, 1]], [[74, 1], [77, 1], [76, 1]], [[77, 3]]]};
  const B = {ch: [Bb, C, Am, Dm, Bb, C, [Bb, C], F], bass: [46, 48, 45, 38, 46, 48, 46, 41],
    mel: [[[74, 2], [77, 1]], [[79, 2], [76, 1]], [[72, 2], [76, 1]], [[74, 3]], [[70, 1], [74, 1], [77, 1]], [[79, 1], [81, 1], [79, 1]], [[77, 1], [76, 1], [74, 1]], [[77, 3]]]};
  const SEQ = [A, A, B, A, A];
  const BEAT = 60 / 92, BAR = BEAT * 3, t0 = ctx.currentTime + .15, ms0 = performance.now() + 150;
  let next = 0, stopped = false;
  const tick = () => {
    if (stopped) return;
    while (t0 + next * BAR < ctx.currentTime + .7) {
      const bt = t0 + next * BAR, sec = SEQ[Math.floor(next / 8)];
      if (!sec) { // coda : accord final et cascade de clochettes
        [41, 53, 57, 60, 65, 69, 72].forEach((m, i) => { pad(m, bt, .05, BAR * 3); box(m + 12, bt + i * .09, .07); });
        timp(bt, .5); next = 1e9; break;
      }
      const b = next % 8, lvl = cue(next * BAR * 1000), ch = sec.ch[b], split = Array.isArray(ch[0]);
      const chords = split ? ch : [ch];
      // boîte à musique : arpège doux
      for (let i = 0; i < 3; i++) { const c = chords[split && i >= 2 ? 1 : 0]; box(c[i % 3] + 24, bt + i * BEAT + BEAT / 2, lvl ? .035 : .05); }
      // mélodie
      let p = 0;
      for (const [m, d] of sec.mel[b]) {
        const t = bt + p * BEAT;
        box(m, t, lvl >= 2 ? .16 : .13);
        if (lvl >= 2) box(m + 12, t, .04);
        if (lvl >= 3) { osc('sawtooth', hz(m - 12), t, .05, .07, d * BEAT * .95, 1600); osc('square', hz(m), t, .04, .025, d * BEAT * .9, 2200); }
        p += d;
      }
      if (lvl >= 1) {
        chords.forEach((c, k) => c.forEach(m => pad(m, bt + k * BAR * 2 / 3, .028, (split ? BAR * 2 / 3 : BAR) + .2)));
        osc('triangle', hz(sec.bass[b] - (lvl >= 2 ? 0 : 0)), bt, .01, .2, BEAT * 1.4);
      }
      if (lvl >= 2) {
        // valse : basse sur 1, accord pincé sur 2 et 3, grelots
        [1, 2].forEach(i => chords[split && i >= 2 ? 1 : 0].forEach(m => osc('triangle', hz(m + 12), bt + i * BEAT, .005, .045, .25)));
        for (let i = 0; i < 6; i++) sleigh(bt + i * BEAT / 2, i % 2 ? .03 : .06);
      }
      if (lvl >= 3) timp(bt, b % 2 ? .3 : .45);
      next++;
    }
    if (performance.now() - ms0 > maxMs) { stop(); return; }
    setTimeout(tick, 120);
  };
  function stop() { if (stopped) return; stopped = true; master.gain.setTargetAtTime(0.0001, ctx.currentTime, .8); setTimeout(() => master.disconnect(), 4000); }
  tick();
  return stop;
}

// ============ Firebase ============
let db = null;
try {
  if (window.FIREBASE_CONFIG && window.firebase) { firebase.initializeApp(window.FIREBASE_CONFIG); db = firebase.database(); }
} catch (e) { console.warn('Firebase indisponible', e); db = null; }
// Connexion anonyme : chaque appareil reçoit un identifiant secret. Les règles de la base s'en servent
// pour que chaque téléphone n'écrive que ses propres réponses, et que seule la télé pilote la partie.
let authUid = null;
const authReady = !db || !firebase.auth ? Promise.resolve(null) : new Promise(ok => {
  let done = false; const fin = u => { if (done) return; done = true; authUid = u ? u.uid : null; ok(authUid); };
  const t = setTimeout(() => fin(null), 10000);
  try {
    const a = firebase.auth();
    a.onAuthStateChanged(u => { if (u) { clearTimeout(t); fin(u); } });
    a.signInAnonymously().catch(e => { console.warn('Connexion anonyme impossible', e); clearTimeout(t); fin(null); });
  } catch (e) { console.warn('Connexion anonyme impossible', e); fin(null); }
});

const params = new URLSearchParams(location.search);
const roomParam = (params.get('salle') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const app = $('#app');

if (roomParam) startPhone(roomParam); else startHost();

// =====================================================================
//                              TÉLÉ (hôte)
// =====================================================================
function startHost() {
  const newEsc = () => ({on: false, start: 0, T: [0, 1].map(() => ({st: 0, h: 0, fin: 0, hint: false, err: 0, since: 0})), rank: []});
  const newPh = () => ({ord: [], i: 0, phase: 'ask', ans: {}, tv: [{}, {}], end: 0});
  const newQuiz = () => ({ord: pickQuiz(), i: -1, rev: false, ans: {}, turn: 0, end: 0});
  const newPP = () => ({ord: shuffle((window.PROCHE || []).map((_, i) => i)).slice(0, window.PROCHE_NB || 5), i: -1, rev: false, ans: {}, pts: {}, list: [], end: 0, msg: ''});
  const newVF = () => ({ord: shuffle((window.VF || []).map((_, i) => i)).slice(0, window.VF_NB || 10), i: -1, rev: false, ans: {}, at: {}, end: 0, msg: ''});
  const fresh = () => ({
    v: 3,
    code: rid(4),
    teams: [{n: 'Rennes', b: 0}, {n: 'Lutins', b: 0}],
    P: {},
    view: 'accueil',
    quiz: newQuiz(),
    pp: newPP(),
    vf: newVF(),
    esc: newEsc(),
    photos: [],
    ph: newPh(),
    fx: null,
    done: {}
  });
  let S = store.get('noel-host', null);
  if (!S || S.v !== 3) { const old = S; S = fresh(); if (old && old.code) { S.code = old.code; S.P = old.P || {}; for (const p of Object.values(S.P)) p.s = 0; } }
  if (!S.pp || (S.pp.i < 0 && S.pp.ord.length !== Math.min((window.PROCHE || []).length, window.PROCHE_NB || 5))) S.pp = newPP(); if (!S.vf) S.vf = newVF();
  // Page de démo (demo.html) : joueurs fictifs, rien n'est enregistré.
  const DEMO = !!window.NOEL_DEMO;
  if (DEMO) {
    S = fresh(); S.view = 'final'; S.done = {quiz: true, pp: true, vf: true, esc: true, photos: true};
    [['Léa', 0, 78], ['Papa', 0, 66], ['Mamie', 0, 59], ['Tonton', 0, 41], ['Tom', 1, 74], ['Maman', 1, 63], ['Papi', 1, 52], ['Tata', 1, 35]]
      .forEach(([n, t, sc], i) => S.P['tvdemo' + i] = {n, t, s: sc, on: false});
  }

  const VIEWS = [['gen', '🎬 Générique'], ['accueil', 'Joueurs'], ['quiz', 'Quiz de Noël'], ['pp', 'Le plus proche'], ['vf', 'Vrai ou faux'], ['esc', 'Escape game'], ['photos', 'Photos de famille'], ['prov', 'Classement provisoire'], ['final', 'Classement final']];
  // Score d'équipe = somme des scores individuels. Une équipe qui a moins de joueurs reçoit,
  // pour chaque joueur manquant, la moyenne (arrondie) des scores de ses propres joueurs.
  const members = t => Object.values(S.P).filter(p => p.t === t);
  const sumT = t => members(t).reduce((a, p) => a + p.s, 0);
  const bonusT = t => { const n = members(t).length, o = members(1 - t).length; return n && n < o ? Math.round(sumT(t) / n) * (o - n) : 0; };
  const tot = t => S.teams[t].b + sumT(t) + bonusT(t);
  // Joueur virtuel « Le Père Noël » : complète l'équipe qui a un joueur de moins, avec la moyenne (arrondie) de ses coéquipiers.
  const santas = () => [0, 1].flatMap(t => { const n = members(t).length, o = members(1 - t).length; if (!n || n >= o) return [];
    const avg = Math.round(sumT(t) / n); return Array.from({length: o - n}, (_, k) => ({id: 'santa' + t + k, n: '🎅 Le Père Noël' + (k ? ' ' + (k + 1) : ''), t, s: avg, santa: true})); });
  // Nom long des équipes (générique et classements) : « Les Rennes », « Les Lutins ».
  const TL = t => { const n = S.teams[t].n; return /^(rennes|lutins)$/i.test(n) ? 'Les ' + n : n; };
  const TLES = t => /^les /i.test(TL(t));
  // Nouvelle recrue : dans l'équipe qui a le moins de joueurs (au hasard en cas d'égalité).
  const autoTeam = () => { const a = members(0).length, b = members(1).length; return a === b ? Math.floor(Math.random() * 2) : a < b ? 0 : 1; };
  const pls = t => Object.entries(S.P).filter(([, p]) => t === undefined || p.t === t);
  const online = () => Object.entries(S.P).filter(([, p]) => p.on);
  // Classement individuel : rang partagé en cas d'égalité.
  function ranking() {
    const l = pls().map(([id, p]) => ({id, n: p.n, t: p.t, s: p.s})).concat(santas()).sort((a, b) => b.s - a.s || a.n.localeCompare(b.n));
    l.forEach((x, i) => x.r = i && l[i - 1].s === x.s ? l[i - 1].r : i + 1);
    return l;
  }
  const urls = {};
  async function photoUrl(id) { if (urls[id]) return urls[id]; const b = await pdb.get(id); if (!b) return ''; return urls[id] = URL.createObjectURL(b); }

  // ---------- Synchro avec les téléphones ----------
  let room = null, lastPush = '';
  const joinUrl = () => location.origin + location.pathname + '?salle=' + S.code;
  let tries = 0;
  function connectRoom() {
    if (!db) return;
    if (room) { room.child('players').off(); room.child('inbox').off(); }
    const code = S.code;
    room = db.ref('rooms/' + code);
    authReady.then(uid => room.child('meta').set({created: firebase.database.ServerValue.TIMESTAMP, host: uid, open: S.open !== false}).then(() => { if (S.code === code) listen(); }, e => {
      // Salle déjà prise par un autre appareil (autre navigateur) : on en crée une nouvelle.
      console.warn('Salle refusée', e);
      if (S.code === code && tries++ < 5) { S.code = rid(4); save(); connectRoom(); render(); }
    }));
  }
  function listen() {
    tries = 0;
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
    lastPush = ''; push();
  }
  function screens() { const out = {}; for (const id of Object.keys(S.P)) if (!id.startsWith('tv')) out[id] = screenFor(id); return out; }
  // Photos : bonne année 1 point, bon mois 1 point, les deux 3 points.
  function phPts(g, p) { const yOk = g.y === p.y, mOk = g.m === p.m; return yOk && mOk ? 3 : (yOk ? 1 : 0) + (mOk ? 1 : 0); }
  function curPhoto() { const id = S.ph.ord[S.ph.i]; return S.photos.find(p => p.id === id) || null; }
  function yearRange() { const ys = S.photos.map(p => p.y).filter(Boolean); return ys.length ? [Math.min(...ys) - 3, Math.max(...ys) + 3] : [2000, 2026]; }
  function screenFor(id) {
    const p = S.P[id], hdr = {n: p.n, team: S.teams[p.t].n, t: p.t, s: p.s, ts: [tot(0), tot(1)], tn: [S.teams[0].n, S.teams[1].n]};
    const att = msg => ({s: 'att', msg, hdr});
    if (S.fx && S.fx.intro) return att('🎬 Le générique commence : regarde la télé et monte le son !');
    if (S.fx && S.fx.final && Date.now() < S.fx.until) return ({s: 'att', hdr: {...hdr, s: null, ts: null}, msg: 'Roulement de tambour\u2026 Regarde la télé, les résultats arrivent !'});
    if (S.fx) {
      const R = ranking(), me = R.find(x => x.id === id), a = tot(0), b = tot(1);
      return {s: 'rank', title: S.fx.title, r: me ? me.r : 0, of: R.length, sc: p.s, team: a === b ? 'Égalité entre les équipes' : 'Équipe ' + S.teams[a > b ? 0 : 1].n + (S.fx.final ? ' championne !' : ' en tête'), ttl: S.fx.final ? titles()[id] || '' : '', hdr};
    }
    switch (S.view) {
      case 'quiz': {
        const Q = S.quiz, q = QUIZ[Q.ord[Q.i]];
        if (Q.i < 0) return att('Quiz de Noël : ' + Q.ord.length + ' questions, ' + QUIZ_MS / 1000 + ' secondes par question. Prépare-toi !');
        if (!q) return att('Le quiz est terminé ! Regarde la télé.');
        if (!Q.rev) return {s: 'quiz', n: Q.i + 1, tot: Q.ord.length, q: q[0], o: q[1], mine: Q.ans[id] ?? -1, k: Q.end, left: Math.max(0, Q.end - Date.now()), hdr};
        const mine = Q.ans[id];
        return {s: 'quizr', ok: mine === q[2], none: mine === undefined, good: q[1][q[2]], hdr};
      }
      case 'pp': {
        const G = S.pp, q = PROCHE[G.ord[G.i]];
        if (G.i < 0) return att('Le plus proche gagne : ' + G.ord.length + ' questions. Tape le nombre qui te semble le plus proche ! Les 3 plus proches marquent 3, 2 et 1 points.');
        if (!q) return att('Le plus proche gagne est terminé ! Regarde la télé.');
        if (!G.rev) return {s: 'pp', n: G.i + 1, tot: G.ord.length, q: q[0], u: q[2], mine: G.ans[id] ?? null, k: G.end, left: Math.max(0, G.end - Date.now()), hdr};
        const mine = G.ans[id], pts = (G.pts || {})[id] || 0;
        return att(`La réponse était ${fmtN(q[1])}${q[2] ? ' ' + q[2] : ''}. ` + (mine === undefined ? 'Pas de réponse.' : `Tu avais dit ${fmtN(mine)}` + (pts ? ` : +${pts} !` : '.')));
      }
      case 'vf': {
        const G = S.vf, q = VF[G.ord[G.i]];
        if (G.i < 0) return att('Vrai ou faux de Noël : ' + G.ord.length + ' affirmations, ' + VF_MS / 1000 + ' secondes pour chacune. Prépare-toi !');
        if (!q) return att('Le vrai ou faux est terminé ! Regarde la télé.');
        if (!G.rev) return {s: 'vf', n: G.i + 1, tot: G.ord.length, q: q[0], mine: G.ans[id] ?? null, k: G.end, left: Math.max(0, G.end - Date.now()), hdr};
        const mine = G.ans[id];
        return {s: 'quizr', ok: mine === q[1], none: mine === undefined, good: q[1] ? 'Vrai' : 'Faux', ex: q[2], hdr};
      }
      case 'esc': {
        const e = S.esc, T = e.T[p.t];
        if (!e.on) return att('Escape game : attendez le signal de départ sur la télé.');
        if (T.st >= ENIGMES.length) return att('Bravo, votre équipe a ouvert les ' + ENIGMES.length + ' coffres ! Place ' + (e.rank.indexOf(p.t) + 1) + '.');
        const g = ENIGMES[T.st];
        return {s: 'esc', k: T.st, tot: ENIGMES.length, titre: g.titre, texte: g.texte, indice: T.hint ? g.indice : '', hs: T.since, hw: Math.max(0, HINT_MS - (Date.now() - T.since)), err: T.err, ls: T.lock || 0, lw: Math.max(0, (T.lock || 0) - Date.now()), hdr};
      }
      case 'photos': {
        const ph = S.ph, cur = curPhoto(), a = ph.ans[id];
        if (!cur) return att('Jeu des photos : regarde la télé.');
        const n = ph.i + 1, tt = ph.ord.length;
        if (ph.phase === 'ask') return {s: 'ph', n, tot: tt, mine: a || null, r: yearRange(), k: ph.end, left: Math.max(0, ph.end - Date.now()), hdr};
        const sc = a ? phPts(a, cur) : 0;
        return att(`C'était en ${MOIS[cur.m - 1]} ${cur.y}. ` + (!a ? 'Pas de réponse.' : sc === 3 ? 'Année et mois justes : +3 !' : sc ? (a.y === cur.y ? 'Bonne année, +1 !' : 'Bon mois, +1 !') : `Tu avais dit ${MOIS[a.m - 1]} ${a.y}.`));
      }
      case 'final': {
        const me = ranking().find(x => x.id === id);
        return att('Classement : tu es ' + (me ? (me.r === 1 ? '1er' : me.r + 'e') : '?') + ' avec ' + p.s + ' point' + (Math.abs(p.s) > 1 ? 's' : '') + '. Ton titre : ' + (titles()[id] || '') + ' !');
      }
      default: return att('Tu es dans l\u2019équipe ' + S.teams[p.t].n + '. Le jeu va commencer, regarde la télé !');
    }
  }
  let pushTimer = 0;
  function push() {
    if (!room) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      const s = screens(), j = JSON.stringify(s, (k, v) => k === 'hw' || k === 'left' || k === 'lw' ? undefined : v);
      if (j !== lastPush) { lastPush = j; room.child('screens').set(s); }
    }, 120);
  }

  // ---------- Actions venant des téléphones ----------
  function act(m) {
    const id = m.pid, p = S.P[id];
    if (!p) return;
    if (m.a === 'ans' && S.view === 'quiz' && S.quiz.i >= 0 && !S.quiz.rev && Date.now() <= S.quiz.end + 800 && Number.isInteger(m.i) && m.i >= 0 && m.i < 4) {
      if (S.quiz.ans[id] === undefined) { S.quiz.ans[id] = m.i; S.quiz.at = S.quiz.at || {}; S.quiz.at[id] = Date.now() - (S.quiz.end - QUIZ_MS); beep(880, .08); autoReveal(); }
    }
    if (m.a === 'pp' && S.view === 'pp' && S.pp.i >= 0 && !S.pp.rev && Date.now() <= S.pp.end + 800 && typeof m.v === 'number' && Number.isFinite(m.v) && S.pp.ans[id] === undefined) { S.pp.ans[id] = m.v; beep(880, .08); autoReveal(); }
    if (m.a === 'vf' && S.view === 'vf' && S.vf.i >= 0 && !S.vf.rev && Date.now() <= S.vf.end + 800 && typeof m.v === 'boolean' && S.vf.ans[id] === undefined) { S.vf.ans[id] = m.v; S.vf.at[id] = Date.now() - (S.vf.end - VF_MS); beep(880, .08); autoReveal(); }
    if (m.a === 'code' && S.view === 'esc') tryCode(p.t, m.v, id);
    if (m.a === 'hint' && S.view === 'esc') hint(p.t, id);
    if (m.a === 'ph' && S.view === 'photos' && S.ph.phase === 'ask' && Date.now() <= S.ph.end + 800 && !S.ph.ans[id]
      && Number.isInteger(m.y) && m.y > 1900 && m.y < 2100 && Number.isInteger(m.m) && m.m >= 1 && m.m <= 12) { S.ph.ans[id] = {y: m.y, m: m.m}; beep(880, .08); autoReveal(); }
    save(); render();
  }

  // ---------- Escape game ----------
  // Points individuels : +1 pour qui ouvre un coffre ; à l'arrivée, chaque membre de l'équipe gagne +3 (1re) ou +1 (2e).
  function tryCode(t, v, pid) {
    const e = S.esc, T = e.T[t];
    if (!e.on || T.st >= ENIGMES.length) return false;
    if (Date.now() < (T.lock || 0) - 300) return false; // équipe bloquée après un mauvais code
    const g = ENIGMES[T.st];
    if (g.rep.some(r => norm(r) === norm(v))) {
      T.st++; T.hint = false; T.err = 0; T.lock = 0; T.since = Date.now(); beep(990, .2);
      // Chaque coffre : +1 pour chaque joueur de l'équipe, +1 de plus pour celui qui a trouvé le code.
      const mem = pls(t);
      if (mem.length) mem.forEach(([mid]) => gain('esc', mid, 1)); else gainT('esc', t, 4);
      if (pid && S.P[pid]) { gain('esc', pid, 1); T.by = S.P[pid].n; stat(pid, 'c'); } else { gainT('esc', t, 1); T.by = ''; }
      if (T.st >= ENIGMES.length) {
        T.fin = Date.now(); e.rank.push(t);
        const bonus = e.rank.length === 1 ? 6 : 3;
        if (mem.length) mem.forEach(([mid]) => gain('esc', mid, bonus)); else gainT('esc', t, bonus * 4);
      }
      return true;
    }
    T.err++; T.lock = Date.now() + LOCK_MS; beep(200, .25); return false;
  }
  function hint(t, pid) {
    const T = S.esc.T[t];
    if (!S.esc.on || T.hint || T.st >= ENIGMES.length || Date.now() - T.since < HINT_MS - 500) return;
    T.hint = true; T.h++;
    if (pid && S.P[pid]) { gain('esc', pid, -1); stat(pid, 'h'); } else gainT('esc', t, -1);
  }

  // ---------- Quiz et photos : chronos et révélations ----------
  const waiting = ans => online().filter(([id]) => !ans[id]  && ans[id] !== 0);
  // ---------- Statistiques individuelles (titres du classement final) et messages à la télé ----------
  const stat = (id, k, n = 1) => { const p = S.P[id]; if (!p) return; p.st = p.st || {}; p.st[k] = (p.st[k] || 0) + n; };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  // Points gagnés, notés jeu par jeu : on peut ainsi remettre un seul jeu à zéro.
  const gain = (g, id, n) => { const p = S.P[id]; if (!p) return; p.s += n; p.g = p.g || {}; p.g[g] = (p.g[g] || 0) + n; };
  const gainT = (g, t, n) => { S.teams[t].b += n; S.tg = S.tg || {}; S.tg[g] = S.tg[g] || [0, 0]; S.tg[g][t] += n; };
  const GSTATS = {quiz: ['q', 'qf'], pp: ['pp'], vf: ['vf'], esc: ['c', 'h'], photos: ['px', 'py', 'pm']};
  const gameStarted = g => g === 'quiz' ? S.quiz.i >= 0 : g === 'pp' ? S.pp.i >= 0 : g === 'vf' ? S.vf.i >= 0 : g === 'esc' ? S.esc.on || S.esc.rank.length > 0 : g === 'photos' ? S.ph.ord.length > 0 : false;
  const gamePts = g => Object.values(S.P).reduce((a, p) => a + ((p.g || {})[g] || 0), 0) + ((S.tg || {})[g] || [0, 0]).reduce((a, b) => a + b, 0);
  function resetGame(g) {
    for (const p of Object.values(S.P)) {
      p.s -= (p.g || {})[g] || 0; if (p.g) delete p.g[g];
      if (p.st) for (const k of GSTATS[g] || []) delete p.st[k];
    }
    const tg = (S.tg || {})[g]; if (tg) { S.teams[0].b -= tg[0]; S.teams[1].b -= tg[1]; delete S.tg[g]; }
    if (g === 'quiz') S.quiz = newQuiz(); if (g === 'pp') S.pp = newPP(); if (g === 'vf') S.vf = newVF(); if (g === 'esc') S.esc = newEsc();
    if (g === 'photos') { S.ph = newPh(); phManage = false; }
    if (S.done) S.done[g] = false;
  }
  const nm = id => S.P[id] ? S.P[id].n : '';
  const list = ids => { const n = ids.map(nm); return n.length < 2 ? n.join('') : n.slice(0, -1).join(', ') + ' et ' + n[n.length - 1]; };
  function quizQuip(q) {
    const Q = S.quiz, ids = online().map(([id]) => id), answered = ids.filter(id => Q.ans[id] !== undefined);
    if (!ids.length) return '';
    const good = answered.filter(id => Q.ans[id] === q[2]).sort((a, b) => (Q.at[a] || 0) - (Q.at[b] || 0));
    const none = ids.filter(id => Q.ans[id] === undefined);
    const out = [];
    const hot = good.filter(id => (Q.streak[id] || 0) >= 3).sort((a, b) => Q.streak[b] - Q.streak[a])[0];
    if (good.length === ids.length && ids.length > 1) out.push(pick(['🎉 Sans faute pour tout le monde ! Le Père Noël est fier de vous.', '🎉 100 % de bonnes réponses : la famille est en forme !']));
    else if (!good.length) out.push(pick(['😅 Personne n\u2019a trouvé… même le renne Rudolph hésite !', '🎁 Question piège : personne n\u2019a trouvé !', '❄️ Grand froid : zéro bonne réponse !']));
    else if (hot) out.push(`🔥 ${nm(hot)} enchaîne ${Q.streak[hot]} bonnes réponses d\u2019affilée !`);
    else if (good.length === 1) out.push(pick([`🌟 Une seule bonne réponse : bravo ${nm(good[0])} !`, `🌟 ${nm(good[0])} a sauvé l\u2019honneur !`]));
    else out.push(pick([`⚡ ${nm(good[0])} a dégainé le plus vite : ${Math.max(1, Math.round((Q.at[good[0]] || 0) / 1000))} s !`, `⚡ Plus rapide que le traîneau : ${nm(good[0])} !`]));
    if (none.length && none.length < ids.length && none.length <= 2) out.push(pick([`😴 ${list(none)}, on se réveille ?`, `⏰ ${list(none)} : le chrono n\u2019attend pas !`, `🦌 ${list(none)}, perdu dans la neige ?`]));
    return out.join('  ');
  }
  function photoQuip(cur) {
    const ph = S.ph, ids = online().map(([id]) => id).filter(id => ph.ans[id]);
    if (!ids.length) return '';
    const exact = ids.filter(id => phPts(ph.ans[id], cur) === 3), year = ids.filter(id => ph.ans[id].y === cur.y);
    if (exact.length === 1) return `📸 Œil de lynx : ${nm(exact[0])} a trouvé l\u2019année ET le mois !`;
    if (exact.length > 1) return `📸 Mémoire d\u2019éléphant pour ${list(exact)} : date exacte !`;
    if (year.length) return pick([`🎯 Bonne année pour ${list(year)} !`, `🗓️ ${list(year)} : l\u2019année est juste, le mois presque !`]);
    const best = ids.slice().sort((a, b) => Math.abs(ph.ans[a].y - cur.y) - Math.abs(ph.ans[b].y - cur.y))[0];
    return pick([`🎁 Cette photo a piégé tout le monde ! Au plus près : ${nm(best)} (${ph.ans[best].y}).`, `🕰️ Voyage dans le temps raté… Au plus près : ${nm(best)} (${ph.ans[best].y}).`]);
  }
  // Titre personnel de chaque joueur pour le classement final, d'après ses exploits.
  const TITLES = [['q', '🧠 As du quiz'], ['px', '📸 Œil de lynx des photos'], ['qf', '⚡ Éclair de Noël'], ['c', '🔐 Briseur de coffres'], ['pp', '🎯 As de l\u2019estimation'], ['vf', '✅ Détecteur de vérité'], ['py', '🗓️ Mémoire d\u2019éléphant'], ['pm', '📅 Gardien du calendrier'], ['h', '💡 Ami des indices']];
  const FALLBACK = ['🎄 Esprit de Noël', '⭐ Étoile montante', '🦌 Renne au grand cœur', '🎁 Lutin persévérant', '🍪 Gourmand de biscuits', '❄️ Flocon zen', '🔔 Grelot joyeux', '🧦 Chaussette porte-bonheur'];
  function titles() {
    const ids = ranking().map(x => x.id), out = {};
    for (const [k, t] of TITLES) {
      const best = ids.filter(id => S.P[id] && !out[id] && ((S.P[id].st || {})[k] || 0) > 0).sort((a, b) => S.P[b].st[k] - S.P[a].st[k])[0];
      if (best) out[best] = t;
    }
    let i = 0; for (const id of ids) if (!out[id]) out[id] = S.P[id] ? FALLBACK[i++ % FALLBACK.length] : '🎁 Renfort surprise';
    return out;
  }
  function qStart(i) { const Q = S.quiz; Q.i = i; Q.rev = false; Q.ans = {}; Q.at = {}; Q.msg = ''; Q.streak = Q.streak || {}; Q.tv = undefined; Q.end = Date.now() + QUIZ_MS; }
  function qReveal() {
    const Q = S.quiz, q = QUIZ[Q.ord[Q.i]]; if (!q || Q.rev) return;
    Q.rev = true;
    Q.at = Q.at || {}; Q.streak = Q.streak || {};
    for (const [id, a] of Object.entries(Q.ans)) if (a === q[2] && S.P[id]) { gain('quiz', id, 1); stat(id, 'q'); }
    for (const [id] of online()) Q.streak[id] = Q.ans[id] === q[2] ? (Q.streak[id] || 0) + 1 : 0;
    const fast = Object.keys(Q.ans).filter(id => Q.ans[id] === q[2] && S.P[id]).sort((a, b) => (Q.at[a] || 0) - (Q.at[b] || 0))[0];
    if (fast) stat(fast, 'qf');
    Q.msg = quizQuip(q);
    if (Q.tv !== undefined && Q.tv === q[2]) gainT('quiz', Q.turn % 2, 1);
    beep(990, .2);
  }
  // ---------- Le plus proche gagne ----------
  function ppStart(i) { const G = S.pp; G.i = i; G.rev = false; G.ans = {}; G.pts = {}; G.list = []; G.msg = ''; G.end = Date.now() + PP_MS; }
  function ppReveal() {
    const G = S.pp, q = PROCHE[G.ord[G.i]]; if (!q || G.rev) return;
    G.rev = true;
    const L = Object.entries(G.ans).filter(([id]) => S.P[id]).map(([id, v]) => ({id, v, d: Math.abs(v - q[1])})).sort((a, b) => a.d - b.d);
    L.forEach((x, k) => x.r = k && L[k - 1].d === x.d ? L[k - 1].r : k + 1); // rang partagé en cas d'égalité
    G.pts = {};
    for (const x of L) { const pt = [0, 3, 2, 1][x.r] || 0; if (pt) { G.pts[x.id] = pt; gain('pp', x.id, pt); } if (x.r === 1) stat(x.id, 'pp'); }
    G.list = L.map(x => [x.id, x.v]);
    const best = L.filter(x => x.r === 1).map(x => x.id), exact = L.filter(x => x.d === 0).map(x => x.id);
    G.msg = !L.length ? '' : exact.length ? `🎯 Dans le mille pour ${list(exact)} : le nombre exact !`
      : pick([`🎯 Au plus près : ${list(best)}, à ${fmtN(L[0].d)} près !`, `🧭 Meilleure estimation : ${list(best)} (${fmtN(L[0].v)}) !`])
      + (L.length > 2 && L[L.length - 1].d > L[0].d * 3 ? `  🙈 Le plus loin : ${nm(L[L.length - 1].id)} (${fmtN(L[L.length - 1].v)})` : '');
    beep(990, .2);
  }
  // ---------- Vrai ou faux ----------
  function vfStart(i) { const G = S.vf; G.i = i; G.rev = false; G.ans = {}; G.at = {}; G.msg = ''; G.end = Date.now() + VF_MS; }
  function vfReveal() {
    const G = S.vf, q = VF[G.ord[G.i]]; if (!q || G.rev) return;
    G.rev = true;
    for (const [id, a] of Object.entries(G.ans)) if (a === q[1] && S.P[id]) { gain('vf', id, 1); stat(id, 'vf'); }
    const ids = online().map(([id]) => id), good = ids.filter(id => G.ans[id] === q[1]).sort((a, b) => (G.at[a] || 0) - (G.at[b] || 0));
    G.msg = !ids.length ? '' : good.length === ids.length && ids.length > 1 ? pick(['🎉 Tout le monde avait raison !', '🎉 Impossible de vous piéger !'])
      : !good.length ? pick(['😅 Tout le monde s\u2019est fait avoir !', '🎁 Piège parfait : personne n\u2019a trouvé !'])
      : good.length === 1 ? `🌟 Une seule bonne réponse : bravo ${nm(good[0])} !`
      : `⚡ Le plus rapide à avoir raison : ${nm(good[0])} !`;
    beep(990, .2);
  }
  function phStart(i) { const ph = S.ph; ph.i = i; ph.phase = 'ask'; ph.ans = {}; ph.msg = ''; ph.tv = [{}, {}]; ph.end = Date.now() + PH_MS; }
  function phReveal() {
    const ph = S.ph, cur = curPhoto(); if (!cur || ph.phase !== 'ask') return;
    if (!online().length) for (const t of [0, 1]) {
      const y = parseInt(($('#pty' + t) || {}).value, 10), m = parseInt(($('#ptm' + t) || {}).value, 10);
      ph.tv[t] = {y: isNaN(y) ? null : y, m: isNaN(m) ? null : m};
      gainT('photos', t, phPts(ph.tv[t], cur));
    }
    for (const [id, a] of Object.entries(ph.ans)) if (S.P[id]) {
      const pts = phPts(a, cur); gain('photos', id, pts);
      if (pts === 3) stat(id, 'px'); if (a.y === cur.y) stat(id, 'py'); if (a.m === cur.m) stat(id, 'pm');
    }
    ph.msg = photoQuip(cur);
    ph.phase = 'rev'; beep(990, .2);
  }
  // Révélation automatique : à la fin du chrono, ou dès que tous les joueurs connectés ont répondu.
  function autoReveal() {
    const n = online().length;
    if (S.view === 'quiz' && S.quiz.i >= 0 && !S.quiz.rev && QUIZ[S.quiz.ord[S.quiz.i]]) {
      if (Date.now() >= S.quiz.end || (n && Object.keys(S.quiz.ans).filter(id => S.P[id] && S.P[id].on).length >= n)) { qReveal(); return true; }
    }
    const allIn = ans => n && Object.keys(ans).filter(id => S.P[id] && S.P[id].on).length >= n;
    if (S.view === 'pp' && S.pp.i >= 0 && !S.pp.rev && PROCHE[S.pp.ord[S.pp.i]] && (Date.now() >= S.pp.end || allIn(S.pp.ans))) { ppReveal(); return true; }
    if (S.view === 'vf' && S.vf.i >= 0 && !S.vf.rev && VF[S.vf.ord[S.vf.i]] && (Date.now() >= S.vf.end || allIn(S.vf.ans))) { vfReveal(); return true; }
    if (S.view === 'photos' && S.ph.phase === 'ask' && curPhoto()) {
      if (Date.now() >= S.ph.end || (n && Object.keys(S.ph.ans).filter(id => S.P[id] && S.P[id].on).length >= n)) { phReveal(); return true; }
    }
    return false;
  }

  // ---------- Rendu ----------
  function save() { if (!DEMO) store.set('noel-host', S); }
  function render() { renderTop(); renderView(); renderAdm(); push(); }
  function shell() {
    app.innerHTML = `
      <header class="top">
        <h1><span class="fm" aria-hidden="true">FM</span>Jeux de Noël chez les MOULIN</h1>
        <div id="scores" class="row"></div>
        <div class="row" style="gap:8px">
          <button class="ghost" data-adm="1" aria-expanded="${admOpen}">Corrections</button>
          ${DEMO ? '' : '<button class="ghost" id="lk">Verrouiller</button>'}
          <button class="ghost" id="fs">Plein écran</button>
        </div>
      </header>
      <nav id="nav"></nav>
      <main id="main"></main>
      <aside id="adm" class="drawer" aria-label="Corrections" hidden></aside>
      <div class="credit"><b>Noël Moulin</b> 2026</div>`;
    if ($('#lk')) $('#lk').onclick = () => lock(true);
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
    main.innerHTML = '<div id="fit">' + resetBar() + ({accueil: vAccueil, quiz: vQuiz, pp: vPP, vf: vVF, esc: vEsc, photos: vPhotos, final: vFinal}[S.view] || vAccueil)() + '</div>';
    for (const [k, v] of Object.entries(keep)) { const i = document.getElementById(k); if (i && !i.dataset.fixed) i.value = v; }
    if (focus) { const f = document.getElementById(focus); if (f && /INPUT|SELECT/.test(f.tagName) && f.type !== 'file') f.focus(); }
    if (S.view === 'accueil') drawQR();
    main.querySelectorAll('img[data-pid]').forEach(async im => { im.src = await photoUrl(im.dataset.pid); im.onload = fitMain; });
    tick();
    fitMain();
  }
  function resetBar() {
    const g = {quiz: 'quiz', pp: 'pp', vf: 'vf', esc: 'esc', photos: 'photos'}[S.view];
    if (!g || !gameStarted(g) || (g === 'photos' && phManage)) return '';
    const n = gamePts(g);
    return `<div class="rzbar"><span>Points donnés dans ce jeu : <b>${n}</b></span><button class="ghost" data-greset="${g}">↺ Remettre ce jeu à zéro</button></div>`;
  }
  // Tout l'écran télé tient sans défilement, sauf la préparation des photos (liste longue, hors de la vue des joueurs).
  function fitMain() {
    const main = $('#main'), f = $('#fit'); if (!main || !f) return;
    const prep = S.view === 'photos' && phManage;
    const g = S.view === 'photos' && !prep ? f.querySelector('.phgame') : null;
    main.classList.toggle('wide', !!g);
    if (prep) { f.style.zoom = ''; return; }
    const cs = getComputedStyle(main);
    if (g && innerWidth > 900) {
      // Jeu des photos : la photo prend toute la place libre, le panneau de droite s'adapte.
      f.style.zoom = '';
      g.style.height = Math.max(320, innerHeight - g.getBoundingClientRect().top - parseFloat(cs.paddingBottom)) + 'px';
      const side = g.querySelector('.phside'), sin = side && side.querySelector('.phsin');
      if (sin) { const ss = getComputedStyle(side); fitBox(sin, side.clientHeight - parseFloat(ss.paddingTop) - parseFloat(ss.paddingBottom), .4); }
      return;
    }
    fitBox(f, innerHeight - main.getBoundingClientRect().top - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
  }
  addEventListener('resize', () => { fitMain(); document.querySelectorAll('.fx').forEach(fitOverlay); });
  function fitOverlay(o) {
    const inner = o && o.querySelector('.fxin'); if (!inner) return;
    const intro = o.classList.contains('intro'), still = o.classList.contains('still');
    o.classList.remove('intro'); o.classList.add('still');
    fitBox(inner, innerHeight);
    if (intro) o.classList.add('intro'); if (!still) o.classList.remove('still');
  }
  const plChip = ([id, p]) => `<span class="pl ${p.on || id.startsWith('tv') ? '' : 'off'}"><span class="dot d${p.t}"></span>${esc(p.n)} <span class="muted">${p.s}</span></span>`;

  // ---------- Corrections (administrateur) ----------
  let admOpen = false;
  function renderAdm() {
    const el = $('#adm'); if (!el) return;
    el.hidden = !admOpen;
    const hb = app.querySelector('[data-adm]'); if (hb) hb.setAttribute('aria-expanded', admOpen);
    if (!admOpen) return;
    if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; // ne pas effacer une saisie en cours
    const list = Object.entries(S.P).sort((a, b) => a[1].t - b[1].t || a[1].n.localeCompare(b[1].n));
    const sm = 'style="min-height:34px;padding:0 10px"';
    el.innerHTML = `<div class="row" style="justify-content:space-between"><h2 class="big" style="margin:0">Corrections</h2><button class="ghost" data-adm="1">Fermer</button></div>
      <p class="muted">Les changements s'appliquent tout de suite, téléphones compris.</p>
      <h3>Équipes</h3>
      ${[0, 1].map(t => `<div class="arow"><span class="dot d${t}"></span><b style="flex:1">${esc(S.teams[t].n)}</b>
        <span class="muted">Bonus/malus</span><button class="alt" ${sm} data-sc="${t}:-1" aria-label="Retirer un point à l'équipe">−1</button><b style="min-width:3ch;text-align:center">${S.teams[t].b > 0 ? '+' : ''}${S.teams[t].b}</b><button class="alt" ${sm} data-sc="${t}:1" aria-label="Ajouter un point à l'équipe">+1</button>
        <span class="mid" style="min-width:5ch;text-align:right"><b>${tot(t)}</b></span></div>`).join('')}
      <h3>Joueurs</h3>
      ${list.map(([id, p]) => `<div class="arow"><span class="dot d${p.t}"></span>
        <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis"><b>${esc(p.n)}</b>${p.on || id.startsWith('tv') ? '' : ' <span class="muted">(hors ligne)</span>'}</span>
        <button class="alt" ${sm} data-ap="${id}:-1" aria-label="Retirer un point à ${esc(p.n)}">−1</button>
        <input type="number" step="1" data-ps="${id}" value="${p.s}" aria-label="Score de ${esc(p.n)}" style="width:5.5ch;padding:4px;text-align:center">
        <button class="alt" ${sm} data-ap="${id}:1" aria-label="Ajouter un point à ${esc(p.n)}">+1</button>
        <button class="alt" ${sm} data-sw="${id}" title="Changer d'équipe" aria-label="Changer ${esc(p.n)} d'équipe">⇄</button>
        <button class="ghost" ${sm} data-rm="${id}" aria-label="Retirer ${esc(p.n)} de la partie">Retirer</button></div>`).join('') || '<p class="muted">Aucun joueur.</p>'}`;
  }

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
        <p class="muted">Le score d'une équipe est la somme des scores de ses joueurs. S'il manque un joueur à une équipe, le Père Noël 🎅 la complète avec la moyenne de ses joueurs.</p>
        ${[0, 1].map(t => `<div style="margin-top:18px"><div class="row"><span class="dot d${t}"></span>
          <input id="tn${t}" value="${esc(S.teams[t].n)}" data-fixed="1" maxlength="16" aria-label="Nom de l'équipe" style="max-width:240px;font-weight:900">
          <span class="mid"><b>${tot(t)}</b> pts${bonusT(t) ? ` <span class="muted">(dont +${bonusT(t)} du Père Noël)</span>` : ''}</span></div>
          <div class="players">${pls(t).map(e => plChip(e) + `<button class="alt" style="min-height:32px;padding:0 10px" data-sw="${e[0]}" title="Changer d'équipe">⇄</button>`).join('') || '<span class="muted">Personne pour l\u2019instant</span>'}${santas().filter(x => x.t === t).map(x => `<span class="pl wait" title="Moyenne de l\u2019équipe">${esc(x.n)} <span class="muted">${x.s}</span></span>`).join('')}</div></div>`).join('')}
        <div class="row" style="margin-top:28px">
          <button data-go="quiz">Commencer par le quiz</button>
          ${db ? `<button class="alt" data-open="1">${S.open === false ? '🔒 Inscriptions fermées : rouvrir' : '🔓 Fermer les inscriptions'}</button>` : ''}
          <button class="alt" data-reset="1">Nouvelle partie (scores à zéro)</button>
          <button class="danger" data-wipe="1">Nouvelle partie (remise totale à zéro)</button>
        </div>
      </section></div>`;
  }
  function drawQR() {
    const el = $('#qr'); if (!el || !window.qrcode) return;
    try { const q = qrcode(0, 'M'); q.addData(joinUrl()); q.make(); el.innerHTML = q.createSvgTag({cellSize: 8, margin: 2, scalable: true}); } catch (e) {}
  }

  // Pastilles « a répondu / attend » pour l'administrateur
  const status = (ans, done) => {
    const L = online(), yes = L.filter(([id]) => ans[id] !== undefined), no = L.filter(([id]) => ans[id] === undefined);
    const chip = ([, p]) => `<span class="pl">${esc(p.n)}</span>`;
    return `<div class="ans2">
      <div class="acol ayes"><h4>✓ A répondu <b>${yes.length}</b></h4><div class="players">${yes.map(chip).join('') || '<span class="muted">Personne</span>'}</div></div>
      <div class="acol ano"><h4>${done ? '✗ Pas de réponse' : '… Pas encore répondu'} <b>${no.length}</b></h4><div class="players">${no.map(chip).join('') || '<span class="muted">Tout le monde a répondu !</span>'}</div></div></div>`;
  };
  function vQuiz() {
    const Q = S.quiz, q = QUIZ[Q.ord[Q.i]];
    if (Q.i < 0) return `<section class="card"><h2 class="big">Quiz de Noël</h2>
      <p class="mid">${Q.ord.length} questions. Chaque question dure ${QUIZ_MS / 1000} secondes, avec le chrono sur la télé et sur les téléphones. Bonne réponse : 1 point. La réponse s'affiche à la fin du chrono, ou dès que tout le monde a répondu.</p>
      <button data-qgo="1">Lancer le quiz</button></section>`;
    if (!q) return `<section class="card"><h2 class="big">Quiz terminé !</h2>
      <div class="row"><button data-fx="Fin du quiz" data-fxk="quiz">Afficher le classement provisoire</button><button class="alt" data-go="pp">Jeu suivant : le plus proche</button><button class="alt" data-qrestart="1">Recommencer le quiz</button></div></section>`;
    const n = online().length, a = Object.keys(Q.ans).length, turnT = Q.turn % 2;
    const who = n ? `<span class="tag">${a} / ${n} réponses</span>` : `<span class="tag" style="background:var(--t${turnT});color:#fff">Au tour de l'équipe ${esc(S.teams[turnT].n)}</span>`;
    const tag = n || Q.rev ? 'div' : 'button';
    const opts = q[1].map((o, i) => {
      const cls = Q.rev ? (i === q[2] ? 'good' : 'dim') : '';
      const voters = Q.rev ? pls().filter(([id]) => Q.ans[id] === i).map(([, p]) => esc(p.n)).join(', ') : '';
      return `<${tag} class="opt o${i} ${cls}" ${tag === 'button' ? `data-tv="${i}"` : ''}><i>${'ABCD'[i]}</i><span>${esc(o)}${voters ? `<br><small style="font-size:16px;opacity:.9">${voters}</small>` : ''}</span></${tag}>`;
    }).join('');
    return `<section class="card">
      <div class="row"><span class="tag">Question ${Q.i + 1} / ${Q.ord.length}</span><span class="tag" style="background:#0001">${q[3]}</span>${who}
        ${Q.rev ? '' : `<span class="chrono" id="qt" style="margin-left:auto">${Math.max(0, Math.ceil((Q.end - Date.now()) / 1000))}</span>`}</div>
      <p class="big" style="margin:18px 0 0">${esc(q[0])}</p>
      <div class="opts">${opts}</div>
      ${Q.rev && Q.msg ? `<p class="quip">${esc(Q.msg)}</p>` : ''}${n ? status(Q.ans, Q.rev) : ''}
      <div class="row" style="margin-top:20px">
        ${Q.rev ? `<button data-qnext="1">${Q.i + 1 < Q.ord.length ? 'Question suivante' : 'Terminer le quiz'}</button>` : `<button class="alt" data-qrev="1">Révéler maintenant</button>${n ? '' : `<span class="mid">Sans téléphones : cliquez sur la réponse de l'équipe.</span>`}`}
      </div></section>`;
  }

  function vPP() {
    const G = S.pp, q = PROCHE[G.ord[G.i]];
    if (G.i < 0) return `<section class="card"><h2 class="big">Le plus proche gagne</h2>
      <p class="mid">${G.ord.length} questions dont la réponse est un nombre. Chacun tape son estimation sur son téléphone, en ${PP_MS / 1000} secondes. Le plus proche marque 3 points, le 2e 2 points, le 3e 1 point (égalité : mêmes points).</p>
      <button data-ppgo="1">Lancer le plus proche</button></section>`;
    if (!q) return `<section class="card"><h2 class="big">Le plus proche, c\u2019est fini !</h2>
      <div class="row"><button data-fx="Fin du plus proche" data-fxk="pp">Afficher le classement provisoire</button><button class="alt" data-go="vf">Jeu suivant : vrai ou faux</button><button class="alt" data-pprestart="1">Recommencer</button></div></section>`;
    const n = online().length, a = Object.keys(G.ans).length;
    const chips = G.rev ? G.list.map(([id, v]) => { const p = S.P[id] || {}, pt = (G.pts || {})[id]; return `<span class="pl ${pt ? 'yes' : ''}"><span class="dot d${p.t}"></span>${esc(p.n || '?')} : <b>${fmtN(v)}</b>${pt ? ` +${pt}` : ''}</span>`; }).join('') : '';
    return `<section class="card">
      <div class="row"><span class="tag">Question ${G.i + 1} / ${G.ord.length}</span>${n ? `<span class="tag">${a} / ${n} réponses</span>` : ''}
        ${G.rev ? '' : `<span class="chrono" id="ppt" style="margin-left:auto">${Math.max(0, Math.ceil((G.end - Date.now()) / 1000))}</span>`}</div>
      <p class="big" style="margin:18px 0 0">${esc(q[0])}</p>
      ${G.rev ? `<p class="ppans">${fmtN(q[1])}${q[2] ? ` <small>${esc(q[2])}</small>` : ''}</p><p class="mid" style="margin-top:6px">${esc(q[3] || '')}</p>
        <div class="players" style="margin-top:12px">${chips || '<span class="muted">Aucune réponse.</span>'}</div>` : ''}
      ${G.rev && G.msg ? `<p class="quip">${esc(G.msg)}</p>` : ''}${n && !G.rev ? status(G.ans, false) : ''}
      <div class="row" style="margin-top:20px">
        ${G.rev ? `<button data-ppnext="1">${G.i + 1 < G.ord.length ? 'Question suivante' : 'Terminer le jeu'}</button>` : `<button class="alt" data-pprev="1">Révéler maintenant</button>${n ? '' : '<span class="mid">Sans téléphones : donnez les points avec le bouton Corrections.</span>'}`}
      </div></section>`;
  }
  function vVF() {
    const G = S.vf, q = VF[G.ord[G.i]];
    if (G.i < 0) return `<section class="card"><h2 class="big">Vrai ou faux de Noël</h2>
      <p class="mid">${G.ord.length} affirmations étonnantes. Vrai ou faux ? ${VF_MS / 1000} secondes pour répondre sur le téléphone. Bonne réponse : 1 point.</p>
      <button data-vfgo="1">Lancer le vrai ou faux</button></section>`;
    if (!q) return `<section class="card"><h2 class="big">Vrai ou faux terminé !</h2>
      <div class="row"><button data-fx="Fin du vrai ou faux" data-fxk="vf">Afficher le classement provisoire</button><button class="alt" data-go="esc">Jeu suivant : escape game</button><button class="alt" data-vfrestart="1">Recommencer</button></div></section>`;
    const n = online().length, a = Object.keys(G.ans).length;
    const box = (v, cls, ic, lbl) => {
      const st = G.rev ? (q[1] === v ? 'good' : 'dim') : '';
      const voters = G.rev ? pls().filter(([id]) => G.ans[id] === v).map(([, p]) => esc(p.n)).join(', ') : '';
      return `<div class="opt ${cls} ${st}"><i>${ic}</i><span>${lbl}${voters ? `<br><small style="font-size:16px;opacity:.9">${voters}</small>` : ''}</span></div>`;
    };
    return `<section class="card">
      <div class="row"><span class="tag">Affirmation ${G.i + 1} / ${G.ord.length}</span>${n ? `<span class="tag">${a} / ${n} réponses</span>` : ''}
        ${G.rev ? '' : `<span class="chrono" id="vft" style="margin-left:auto">${Math.max(0, Math.ceil((G.end - Date.now()) / 1000))}</span>`}</div>
      <p class="big" style="margin:18px 0 0">${esc(q[0])}</p>
      <div class="vf2">${box(true, 'ovt', '✓', 'Vrai')}${box(false, 'ovf', '✗', 'Faux')}</div>
      ${G.rev ? `<p class="mid" style="margin-top:14px"><b>${esc(q[2] || '')}</b></p>` : ''}
      ${G.rev && G.msg ? `<p class="quip">${esc(G.msg)}</p>` : ''}${n ? status(G.ans, G.rev) : ''}
      <div class="row" style="margin-top:20px">
        ${G.rev ? `<button data-vfnext="1">${G.i + 1 < G.ord.length ? 'Affirmation suivante' : 'Terminer le jeu'}</button>` : `<button class="alt" data-vfrev="1">Révéler maintenant</button>`}
      </div></section>`;
  }
  function vEsc() {
    const e = S.esc, N = ENIGMES.length;
    if (!e.on) return `<section class="card"><h2 class="big">Le Grinch a volé la hotte du Père Noël !</h2>
      <p class="mid">Il l'a enfermée derrière ${N} coffres. Chaque équipe résout les énigmes ensemble. Chaque coffre ouvert rapporte 1 point à chaque joueur de l'équipe, et 1 point de plus à celui qui a tapé le bon code. Au dernier coffre, chaque joueur gagne 6 points si son équipe arrive première, 3 points si elle est seconde.</p>
      <p class="mid">Un indice se débloque après ${HINT_MS / 1000} secondes sur un coffre. Il coûte 1 point à celui qui le demande.</p>
      <p class="mid">Pas de chrono : prenez votre temps !</p>
      <button data-estart="1">Lancer l'escape game</button></section>`;
    return `<div class="grid2">${[0, 1].map(t => {
      const T = e.T[t], g = ENIGMES[T.st], done = T.st >= N;
      return `<section class="card">
        <div class="row"><span class="dot d${t}"></span><h2 class="big" style="font-family:Nunito">${esc(S.teams[t].n)}</h2></div>
        <div class="track">${ENIGMES.map((_, i) => `<span class="${i < T.st ? 'on' : ''}"></span>`).join('')}</div>
        <p class="muted">${T.st} coffre${T.st > 1 ? 's' : ''} ouvert${T.st > 1 ? 's' : ''} sur ${N} · ${T.h} indice${T.h > 1 ? 's' : ''}</p>
        ${T.by ? `<p class="okc" style="margin:0">Dernier coffre ouvert par ${esc(T.by)} (+1 bonus)</p>` : ''}
        ${done ? `<p class="big okc">Hotte retrouvée ! ${e.rank[0] === t ? '1re place, +6 par joueur' : '2e place, +3 par joueur'}</p>`
        : `<p class="mid" style="margin-bottom:4px"><b>${esc(g.titre)}</b></p><p class="mid" style="margin-top:0">${esc(g.texte)}</p>
          ${T.hint ? `<p class="mid"><b>Indice :</b> ${esc(g.indice)}</p>` : ''}
          ${T.err ? `<p class="err">Mauvais code (${T.err} essai${T.err > 1 ? 's' : ''})</p>` : ''}
          <form class="row" data-ecode="${t}"><input id="ec${t}" placeholder="Code du coffre" autocomplete="off" style="flex:1 1 160px"><button type="submit" id="eb${t}">Ouvrir</button>
          ${T.hint ? '' : `<button type="button" class="alt" id="eh${t}" data-ehint="${t}" disabled>Indice</button>`}</form>`}
      </section>`;
    }).join('')}</div>
    <div class="row" style="margin-top:20px"><button data-fx="Fin de l\u2019escape game" data-fxk="esc">Afficher le classement provisoire</button><button class="alt" data-go="photos">Jeu suivant : photos</button><button class="ghost" data-ereset="1">Recommencer l'escape game</button></div>`;
  }

  let phManage = false; // liste des photos visible seulement après le code administrateur
  function vPhotos() {
    const ph = S.ph, cur = curPhoto(), list = S.photos;
    const ready = list.filter(p => p.y && p.m);
    const nodate = list.length - ready.length;
    const setup = !phManage ? `<section class="card" style="margin-top:24px">
      <h2 class="big">Vos photos</h2>
      <p class="mid"><b>${list.length}</b> photo${list.length > 1 ? 's' : ''} enregistrée${list.length > 1 ? 's' : ''} sur ce PC${nodate ? `, dont <b>${nodate}</b> sans date (non utilisée${nodate > 1 ? 's' : ''})` : ''}. Elles restent cachées pour ne rien dévoiler.</p>
      <button class="alt" data-pman="1">Ajouter ou modifier les photos (code administrateur)</button>
    </section>` : `<section class="card" style="margin-top:24px">
      <div class="row" style="justify-content:space-between"><h2 class="big" style="margin:0">Vos photos (${list.length})</h2><button data-phide="1">Masquer les photos</button></div>
      <p class="mid">Choisissez des photos de famille sur ce PC (JPEG de préférence). La date est lue dans la photo ou dans le nom du fichier ; corrigez-la si besoin. Les photos restent sur ce PC, rien n'est envoyé en ligne.</p>
      <div class="row"><label for="phf" class="upl">Ajouter des photos</label><input type="file" id="phf" accept="image/*" multiple class="vh"><span class="muted" id="phmsg"></span></div>
      <div class="phl">${list.map(p => `<div class="phi ${p.y && p.m ? '' : 'warn'}">
        <img data-pid="${p.id}" alt="">
        <div class="row" style="gap:6px;padding:8px"><input type="number" min="1950" max="2100" data-py="${p.id}" value="${p.y || ''}" placeholder="Année" aria-label="Année" style="width:96px;padding:8px">
        <select data-pm="${p.id}" aria-label="Mois">${['<option value="">Mois</option>', ...MOIS.map((m, i) => `<option value="${i + 1}" ${p.m === i + 1 ? 'selected' : ''}>${m}</option>`)].join('')}</select>
        <button class="alt" data-pdel="${p.id}" style="min-height:40px;padding:0 12px" aria-label="Retirer la photo">✕</button></div></div>`).join('')}</div>
    </section>`;
    if (ph.ord.length && cur) phManage = false;
    if (!ph.ord.length || !cur) return `<section class="card"><h2 class="big">Quand a été prise cette photo ?</h2>
      <p class="mid">Une photo de famille s'affiche sur la télé. Chacun a ${PH_MS / 1000} secondes pour donner l'année et le mois sur son téléphone ; la date s'affiche ensuite. Bonne année : 1 point. Bon mois : 1 point. Les deux justes : 3 points. Une partie compte ${PH_NB} photos tirées au sort parmi les vôtres : c'est le jeu décisif, jusqu'à ${PH_NB * 3} points.</p>${ready.length && ready.length < PH_NB ? `<p class="err">Il faut au moins ${PH_NB} photos datées pour une partie complète (vous en avez ${ready.length}).</p>` : ''}
      ${ph.ord.length && !cur ? `<p class="big okc">Partie terminée !</p><button data-fx="Fin du jeu des photos" data-fxk="photos" style="margin-bottom:12px">Afficher le classement provisoire</button>` : ''}
      <button data-pstart="1" ${ready.length ? '' : 'disabled'}>${ready.length ? `Lancer la partie (${Math.min(PH_NB, ready.length)} photo${Math.min(PH_NB, ready.length) > 1 ? 's' : ''})` : 'Ajoutez d\u2019abord des photos datées'}</button></section>${setup}`;
    const n = online().length, ask = ph.phase === 'ask';
    const answers = pls().filter(([id]) => ph.ans[id]).map(([id, p]) => {
      const a = ph.ans[id], sc = phPts(a, cur);
      return `<span class="pl ${sc ? 'yes' : ''}"><span class="dot d${p.t}"></span>${esc(p.n)} : <b>${MOIS3[a.m - 1]} ${a.y}</b>${sc ? ` +${sc}` : ''}</span>`;
    }).join('') + (n ? '' : [0, 1].map(t => { const a = ph.tv[t] || {}, sc = phPts(a, cur); return a.y || a.m ? `<span class="pl ${sc ? 'yes' : ''}"><span class="dot d${t}"></span>${esc(S.teams[t].n)} : <b>${a.m ? MOIS3[a.m - 1] : '?'} ${a.y || '?'}</b>${sc ? ` +${sc}` : ''}</span>` : ''; }).join(''));
    const tvIn = n ? '' : `<div style="margin-top:12px">${[0, 1].map(t => `<div class="row" style="margin-top:8px"><span class="dot d${t}"></span>
      <input type="number" id="pty${t}" placeholder="Année" min="1950" max="2100" style="flex:1 1 110px">
      <select id="ptm${t}" style="flex:1 1 140px"><option value="">Mois</option>${MOIS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('')}</select></div>`).join('')}</div>`;
    const side = ask
      ? `<p class="big" style="margin:0">En quelle année et quel mois ?</p>
        ${n ? `<p class="muted" style="margin:14px 0 0">${Object.keys(ph.ans).length} / ${n} réponses</p>${status(ph.ans, false)}` : `<p class="mid">Chaque équipe donne sa réponse :</p>${tvIn}`}
        <div class="row" style="margin-top:20px"><button class="alt" data-preveal="1">Révéler maintenant</button></div>`
      : `<p class="muted" style="margin:0">Photo prise en</p><p class="timer" style="margin:0;font-size:clamp(40px,5vw,84px)">${MOIS[cur.m - 1]} ${cur.y}</p>
        ${ph.msg ? `<p class="quip">${esc(ph.msg)}</p>` : ''}<div class="players">${answers}</div>${n ? status(ph.ans, true) : ''}
        <div class="row" style="margin-top:20px"><button data-pnext="1">${ph.i + 1 < ph.ord.length ? 'Photo suivante' : 'Terminer le jeu'}</button></div>`;
    return `<div class="phgame">
      <section class="phframe"><img data-pid="${cur.id}" alt="Photo de famille à dater"></section>
      <section class="card phside"><div class="phsin"><div class="row" style="justify-content:space-between;align-items:center"><span class="tag">Photo ${ph.i + 1} / ${ph.ord.length}</span>${ph.phase === 'ask' ? `<span class="chrono" id="pht">${Math.max(0, Math.ceil((ph.end - Date.now()) / 1000))}</span>` : ''}</div><div style="margin-top:14px">${side}</div>
        <p style="margin-top:24px"><button class="alt" data-pstop="1">Arrêter la partie</button></p></div></section>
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
    const a = tot(0), b = tot(1), w = a === b ? -1 : a > b ? 0 : 1, R = ranking(), TT = titles();
    return `${DEMO ? '<p class="mid" style="margin:0 0 16px">Démo avec 8 joueurs fictifs : lancez le classement provisoire (fin d\u2019un jeu) ou la grande révélation finale (après les 5 jeux). Montez le son.</p>' : ''}<div class="grid2">
      <section class="card">
        <h2 class="big">Classement des équipes</h2>
        ${[0, 1].sort((x, y) => tot(y) - tot(x)).map((t, i) => `<div class="rk"><span class="rn">${w < 0 ? 1 : i + 1}</span><span class="dot d${t}"></span><b>${esc(TL(t))}</b><span class="rs">${tot(t)} pts</span></div>`).join('')}
        <p class="muted">Somme des scores individuels${[0, 1].some(bonusT) ? ` ; ${[0, 1].filter(bonusT).map(t => esc(TL(t)) + ' : +' + bonusT(t) + ' du Père Noël (moyenne de l\u2019équipe)').join(', ')}` : ''}.</p>
        <div class="row" style="margin-top:12px"><button data-grand="1">Grande révélation finale</button><button class="alt" data-fx="Point d\u2019étape">Classement provisoire</button></div>
        <p class="muted">Jeux terminés : ${GAMES.filter(k => (S.done || {})[k]).length} sur ${GAMES.length}.</p>
      </section>
      <section class="card">
        <h2 class="big">Classement individuel</h2>
        ${R.map(x => `<div class="rk"><span class="rn">${x.r}</span><span class="dot d${x.t}"></span><b>${esc(x.n)}</b> <span class="muted" style="font-size:.85em">${esc(TT[x.id] || '')}</span><span class="rs">${x.s} pt${Math.abs(x.s) > 1 ? 's' : ''}</span></div>`).join('') || '<p class="muted">Aucun joueur pour l\u2019instant.</p>'}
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
    const allDone = GAMES.every(k => (S.done || {})[k]);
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
        <div class="fxteams">${[0, 1].map(t => `<div class="fxteam ${wt === t ? 'win' : ''}" style="--c:var(--t${t})"><span>${esc(TL(t))}</span><b data-count="${tot(t)}">0</b></div>`).join('<em>VS</em>')}</div>
        <p class="fxwin">${wt < 0 ? 'Égalité parfaite entre les équipes !' : (TLES(wt) ? esc(TL(wt)) + ' mènent la danse !' : 'L\u2019équipe ' + esc(TL(wt)) + ' mène la danse !')}</p>
        ${top.length ? `<div class="fxpod">${order.map(i => `<div class="fxp p${i + 1}" style="--d:${[4.2, 3.4, 2.6][i]}s"><span class="fxn">${esc(top[i].n)}</span><span class="fxtm" style="--c:var(--t${top[i].t})">${esc(S.teams[top[i].t].n)}</span><span class="fxs">${top[i].s} pt${Math.abs(top[i].s) > 1 ? 's' : ''}</span><div class="fxstep"><span>${top[i].r}</span></div></div>`).join('')}</div>` : ''}
        ${rest.length ? `<div class="fxrest">${rest.map(x => `<span><b>${x.r}.</b> ${esc(x.n)} · ${x.s}<small class="fxtm" style="--c:var(--t${x.t})">${esc(S.teams[x.t].n)}</small></span>`).join('')}</div>` : ''}
        <div class="fxbtn row" style="justify-content:center">${allDone ? '<button data-grand="1" class="fxgo">Place à la grande révélation finale</button><button data-fxclose="1" class="alt">Plus tard</button>' : '<button data-fxclose="1">Continuer</button>'}</div>
      </div>`;
    document.body.appendChild(o); fitOverlay(o);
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
  const noelIntroOn = () => true;
  const QUIZ_NB_TXT = () => S.quiz.ord.length || (window.QUIZ_NB || 20);
  // Redemande le code administrateur avant une action sensible (voir les photos).
  function askAdmin(ok) {
    if (DEMO || !store.get(ADM, null)) { ok(); return; }
    const old = $('#cfm'); if (old) old.remove();
    const m = document.createElement('div'); m.id = 'cfm'; m.className = 'modal';
    m.innerHTML = `<form class="card" role="dialog" aria-modal="true" aria-labelledby="aat">
      <h2 class="big" id="aat" style="margin-top:0">Code administrateur</h2>
      <p class="mid">Les photos vont s'afficher à l'écran. Vérifiez que personne ne regarde la télé !</p>
      <input type="password" id="aac" autocomplete="off" placeholder="Code" aria-label="Code administrateur">
      <p class="err" id="aae" role="alert"></p>
      <div class="row"><button type="submit">Voir les photos</button><button type="button" class="alt" data-cfno="1">Annuler</button></div></form>`;
    document.body.appendChild(m);
    const close = () => m.remove();
    m.addEventListener('click', ev => { if (ev.target === m || ev.target.closest('[data-cfno]')) close(); });
    m.addEventListener('keydown', ev => { if (ev.key === 'Escape') close(); });
    m.querySelector('form').addEventListener('submit', async ev => {
      ev.preventDefault();
      const h = await hashCode(m.querySelector('#aac').value);
      if (h === store.get(ADM, null)) { close(); ok(); }
      else { m.querySelector('#aae').textContent = 'Code incorrect.'; m.querySelector('#aac').value = ''; m.querySelector('#aac').focus(); }
    });
    setTimeout(() => m.querySelector('#aac').focus(), 30);
  }
  // Garde-fou : la grande révélation dévoile tout, on demande confirmation.
  function confirmFinal() {
    const old = $('#cfm'); if (old) old.remove();
    const m = document.createElement('div'); m.id = 'cfm'; m.className = 'modal';
    m.innerHTML = `<div class="card" role="alertdialog" aria-modal="true" aria-labelledby="cft" aria-describedby="cfd">
      <h2 class="big" id="cft" style="margin-top:0">⚠️ Lancer la grande révélation finale ?</h2>
      <p class="mid" id="cfd">La cinématique (environ 30 secondes, avec musique) dévoile le classement final à toute la famille, sur la télé et sur les téléphones. À lancer seulement après les 5 jeux.</p>
      <div class="row" style="margin-top:18px"><button data-cfgo="1" class="fxgo">Oui, lancer la révélation</button><button data-cfno="1" class="alt">Annuler</button></div></div>`;
    document.body.appendChild(m);
    const close = () => { m.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    m.addEventListener('click', ev => {
      if (ev.target === m || ev.target.closest('[data-cfno]')) close();
      else if (ev.target.closest('[data-cfgo]')) { close(); S.view = 'final'; save(); render(); grandReveal(); }
    });
    setTimeout(() => { const b = m.querySelector('[data-cfno]'); if (b) b.focus(); }, 30);
  }
  // ---------- Générique d'ouverture ----------
  let stopIntro = null;
  function generique() {
    const FA = window.FAMILLE || {}, names = FA.joueurs && FA.joueurs.length ? FA.joueurs : pls().map(([, p]) => p.n), kids = FA.petits || [];
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    ['#gen', '#fx', '#gr'].forEach(i => { const e = $(i); if (e) e.remove(); });
    if (stopIntro) stopIntro(); if (stopMusic) stopMusic();
    // Chronologie (ms)
    const NM = 1250, T = {once: 0, title: 5500, table: 12500, names: 15000};
    T.garland = T.names + names.length * NM; T.kids = T.garland + 2600; T.kid0 = T.kids + 2400; T.kidsLine = T.kid0 + kids.length * 2000 + 600;
    T.games = T.kidsLine + 5600; T.g = [0, 1, 2, 3, 4].map(k => T.games + 2600 + k * 4300); T.teams = T.g[4] + 5200; T.end = T.teams + 6500; T.btn = T.end + 3500;
    S.fx = {title: 'Générique', intro: true, until: Date.now() + T.btn}; save(); push();
    const cue = ms => ms < T.table ? 0 : ms < T.kids ? 1 : ms < T.kidsLine ? 0 : ms < T.games ? 1 : ms < T.teams ? 2 : 3;
    stopIntro = noelIntroOn() ? introMusic(cue, T.btn + 25000) : null;
    const stars = Array.from({length: 90}, () => `<b style="left:${Math.random() * 100}%;top:${Math.random() * 80}%;animation-delay:${Math.random() * 3}s;transform:scale(${.3 + Math.random()})"></b>`).join('');
    const flakes = Array.from({length: 55}, () => `<i style="left:${Math.random() * 100}%;font-size:${8 + Math.random() * 24}px;animation-duration:${8 + Math.random() * 10}s;animation-delay:${-Math.random() * 14}s">\u2745</i>`).join('');
    const games = [
      ['🎄', 'Épreuve 1', 'Le Quiz de Noël', `${QUIZ_NB_TXT()} questions, ${QUIZ_MS / 1000} secondes chacune. Le plus juste gagne\u00a0!`],
      ['🎯', 'Épreuve 2', 'Le plus proche gagne', 'Un nombre à deviner\u00a0: les plus proches raflent les points.'],
      ['✅', 'Épreuve 3', 'Vrai ou faux', 'Des anecdotes étonnantes. Vrai ou faux\u00a0? Répondez vite\u00a0!'],
      ['🔐', 'Épreuve 4', 'L\u2019Escape game', `Le Grinch a volé la hotte\u00a0! Ouvrez les ${ENIGMES.length} coffres en équipe.`],
      ['📸', 'Épreuve 5', 'Les photos de famille', 'Quelle année\u00a0? Quel mois\u00a0? L\u2019épreuve décisive\u00a0!']];
    const o = document.createElement('div'); o.id = 'gen'; o.className = 'fx gr gen';
    o.innerHTML = `<div class="aurora"><span></span><span></span><span></span></div><div class="fxsky">${stars}</div><div class="fxsnow">${flakes}</div><div class="fwl"></div>
      <button class="genskip" data-genskip="1">Passer ⏭</button>
      <div class="sc" data-s="once"><p class="gl1">Il était une fois…</p><p class="gl2">une famille, un soir de Noël</p></div>
      <div class="sc" data-s="title"><h2 class="gbig">${esc(FA.titre || 'Noël')}</h2><p class="gyear">${esc(FA.annee || '')}</p></div>
      <div class="sc" data-s="names"><p class="gl1" style="margin-bottom:3vh">Autour de la table, ils sont ${names.length}…</p>
        <div class="tags">${names.map((n, i) => `<span class="tag2" data-n="${i}" style="--r:${(i % 2 ? 1 : -1) * (2 + (i * 7) % 5)}deg">${esc(n)}</span>`).join('')}</div>
        <p class="gl2 late" data-k="garland">${names.length} cœurs, deux équipes, une seule famille.</p></div>
      <div class="sc" data-s="kids"><p class="gl1">Et puis il y a les plus petits lutins de la famille…</p>
        <div class="kids">${kids.map((k, i) => `<div class="kid" data-kid="${i}"><span class="kstar">⭐</span><b>${esc(k.nom || k)}</b></div>`).join('')}</div>
        <p class="gl2 late" data-k="kidsline">Trop petits pour jouer… et cette année, une nouvelle étoile a rejoint la famille pour son premier Noël ✨</p></div>
      <div class="sc" data-s="games"><p class="gl1">Ce soir, cinq épreuves vous attendent</p>
        <div class="gcards">${games.map(([ic, ep, ti, tx], i) => `<div class="gcard" data-g="${i}"><span class="gic">${ic}</span><small>${ep}</small><b>${ti}</b><p>${esc(tx)}</p></div>`).join('')}</div></div>
      <div class="sc" data-s="teams"><p class="gl1">Deux équipes. Une seule couronne.</p>
        <div class="fxteams" style="animation:none">${[0, 1].map(t => `<div class="fxteam" style="--c:var(--t${t})"><span style="font-size:clamp(28px,3.4vw,54px)">${esc(TL(t))}</span></div>`).join('<em>VS</em>')}</div>
        <p class="gl2">Scanne le QR code, tape ton prénom… et que les meilleurs gagnent !</p></div>
      <div class="sc" data-s="end"><h2 class="gbig" style="white-space:nowrap;font-size:clamp(36px,5.2vw,100px)">Que la magie de Noël commence !</h2>
        <p class="gl2">${esc((FA.titre || 'Noël') + ' ' + (FA.annee || ''))}</p>
        <div class="row late" data-k="btn" style="justify-content:center;margin-top:4vh"><button class="fxgo" data-genclose="1">C\u2019est parti !</button><button class="alt" data-genre="1">Revoir le générique</button></div></div>`;
    document.body.appendChild(o);
    const layer = o.querySelector('.fwl');
    const timers = [];
    const at = (ms, fn) => timers.push(setTimeout(() => { if (o.isConnected) fn(); }, reduce ? Math.min(ms, 300) : ms));
    const scene = k => o.querySelectorAll('.sc').forEach(e => e.classList.toggle('on', e.dataset.s === k));
    const show = sel => o.querySelectorAll(sel).forEach(e => e.classList.add('on'));
    const burst = (k, big) => { for (let i = 0; i < k; i++) setTimeout(() => o.isConnected && firework(layer, 10 + Math.random() * 80, 10 + Math.random() * 45, big), i * 280); };
    const close = () => { timers.forEach(clearTimeout); if (stopIntro) { stopIntro(); stopIntro = null; } o.remove(); document.removeEventListener('keydown', onKey); S.fx = null; save(); render(); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    o.addEventListener('click', ev => {
      if (ev.target.closest('[data-genclose],[data-genskip]')) close();
      else if (ev.target.closest('[data-genre]')) { timers.forEach(clearTimeout); generique(); }
    });
    at(T.once + 200, () => scene('once'));
    at(T.title, () => { scene('title'); burst(3, false); });
    at(T.table, () => scene('names'));
    names.forEach((_, i) => at(T.names + i * NM, () => show(`[data-n="${i}"]`)));
    at(T.garland, () => { show('[data-k=garland]'); burst(2, false); });
    at(T.kids, () => scene('kids'));
    kids.forEach((_, i) => at(T.kid0 + i * 2000, () => show(`[data-kid="${i}"]`)));
    at(T.kidsLine, () => show('[data-k=kidsline]'));
    at(T.games, () => scene('games'));
    T.g.forEach((ms, i) => at(ms, () => { o.querySelectorAll('.gcard').forEach((c, k) => { c.classList.toggle('on', k <= i); c.classList.toggle('cur', k === i); }); }));
    at(T.teams, () => { scene('teams'); burst(4, true); });
    at(T.end, () => { scene('end'); burst(10, true); confetti(); setTimeout(confetti, 2000); });
    at(T.btn, () => show('[data-k=btn]'));
  }
  function grandReveal() {
    const R = ranking(), top = R.slice(0, 3), rest = R.slice(3).reverse(), TT = titles();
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
        <p class="fxsub grs">Après 5 jeux, voici le classement final…</p>
        <div class="grrest">${rest.map(x => `<span class="gs"><b>${x.r}e</b> ${esc(x.n)} · ${x.s}<small class="fxtm" style="--c:var(--t${x.t})">${esc(S.teams[x.t].n)}</small><small class="ttl">${esc(TT[x.id] || '')}</small></span>`).join('')}</div>
        <div class="fxpod">${[1, 0, 2].filter(i => top[i]).map(i => `<div class="fxp p${i + 1} gs" data-k="p${i + 1}"><span class="fxn">${esc(top[i].n)}</span><span class="fxtm" style="--c:var(--t${top[i].t})">${esc(S.teams[top[i].t].n)}</span><span class="ttl">${esc(TT[top[i].id] || '')}</span><span class="fxs">${top[i].s} pt${Math.abs(top[i].s) > 1 ? 's' : ''}</span><div class="fxstep"><span>${top[i].r}</span></div></div>`).join('')}</div>
        <p class="grchamp gs" data-k="champ">${top[0] ? (top.filter(x => x.r === 1).map(x => esc(x.n)).join(' et ')) + (top.filter(x => x.r === 1).length > 1 ? ' remportent Noël !' : ' remporte Noël !') : ''}</p>
        <div class="grteams gs" data-k="teams"><p class="fxsub">Et l'équipe gagnante est…</p>
          <div class="fxteams" style="animation:none">${[0, 1].map(t => `<div class="fxteam" data-team="${t}" style="--c:var(--t${t})"><span>${esc(TL(t))}</span><b data-count="${tot(t)}">?</b></div>`).join('<em>VS</em>')}</div></div>
        <p class="grwin gs" data-k="win">${wt < 0 ? 'Égalité parfaite ! Tout le monde a gagné Noël !' : (TLES(wt) ? 'Victoire pour ' + esc(TL(wt)) + ' !' : 'Victoire de l\u2019équipe ' + esc(TL(wt)) + ' !')}</p>
        <div class="fxbtn row gs" data-k="end" style="justify-content:center"><button data-grclose="1">Joyeux Noël !</button><button class="alt" data-grre="1">Rejouer la révélation</button></div>
      </div>`;
    document.body.appendChild(o); fitOverlay(o);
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

  // ---------- Chronos ----------
  let lastLeft = -1;
  function tick() {
    if (autoReveal()) { save(); render(); return; }
    const cd = (el, end) => { if (!el) return; const left = Math.max(0, Math.ceil((end - Date.now()) / 1000)); el.textContent = left; el.classList.toggle('hot', left <= 5);
      if (left !== lastLeft) { if (left <= 5 && left > 0) beep(620, .06); lastLeft = left; } };
    if (S.view === 'quiz') cd($('#qt'), S.quiz.end);
    if (S.view === 'photos') cd($('#pht'), S.ph.end);
    if (S.view === 'pp') cd($('#ppt'), S.pp.end);
    if (S.view === 'vf') cd($('#vft'), S.vf.end);
    if (S.view === 'esc' && S.esc.on) for (const t of [0, 1]) {
      const T = S.esc.T[t], hb = document.getElementById('eh' + t);
      if (hb) { const left = Math.ceil((HINT_MS - (Date.now() - T.since)) / 1000); hb.disabled = left > 0; hb.textContent = left > 0 ? `Indice dans ${left} s` : 'Indice (−1 point)'; }
      const eb = document.getElementById('eb' + t);
      if (eb) { const lk = Math.ceil(((T.lock || 0) - Date.now()) / 1000); eb.disabled = lk > 0; eb.textContent = lk > 0 ? `Bloqué ${lk} s` : 'Ouvrir'; }
    }
  }
  setInterval(tick, 250);

  // ---------- Clics ----------
  app.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.v && d.v !== 'photos') phManage = false;
    if (d.v === 'gen') { generique(); return; }
    if (d.v === 'prov') { celebrate('Point d\u2019étape'); return; }
    else if (d.v === 'final') { confirmFinal(); return; }
    else if (d.v) { S.view = d.v; }
    else if (d.go) { S.view = d.go; }
    else if (d.greset) {
      if (!d.confirm) { d.confirm = '1'; b.textContent = 'Cliquez encore : ce jeu repart du début et ses points sont retirés'; b.classList.remove('ghost'); b.classList.add('danger'); return; }
      resetGame(d.greset);
    }
    else if (d.open) { S.open = S.open === false; if (room) room.child('meta/open').set(S.open); }
    else if (d.sc) { const [t, n] = d.sc.split(':').map(Number); S.teams[t].b += n; }
    else if (d.adm) { admOpen = !admOpen; renderAdm(); return; }
    else if (d.ap) { const [id, n] = d.ap.split(':'); const p = S.P[id]; if (p) p.s += +n; }
    else if (d.rm) {
      if (!d.confirm) { d.confirm = '1'; b.textContent = 'Confirmer ?'; b.classList.remove('ghost'); return; }
      delete S.P[d.rm];
      if (room && !d.rm.startsWith('tv')) room.child('players/' + d.rm).remove();
    }
    else if (d.sw) { const p = S.P[d.sw]; if (p) { p.t = 1 - p.t; if (room && !d.sw.startsWith('tv')) room.child('players/' + d.sw + '/team').set(p.t); } }
    else if (d.wipe) {
      if (!d.confirm) { d.confirm = '1'; b.textContent = 'Tous les joueurs seront supprimés : cliquez encore pour confirmer'; return; }
      const keepPh = S.photos, code = S.code;
      S = fresh(); S.code = code; S.photos = keepPh; phManage = false;
      if (room) { room.child('players').remove(); room.child('screens').remove(); room.child('inbox').remove(); }
      connectRoom();
    }
    else if (d.reset) {
      if (!d.confirm) { d.confirm = '1'; b.textContent = 'Cliquez encore pour confirmer'; return; }
      const keepP = S.P, keepPh = S.photos; S = fresh(); S.P = keepP; S.photos = keepPh; for (const p of Object.values(S.P)) { p.s = 0; p.st = {}; p.g = {}; } connectRoom();
    }
    // Quiz
    else if (d.qgo) { qStart(0); }
    else if (d.tv !== undefined) { if (!S.quiz.rev) { S.quiz.tv = +d.tv; qReveal(); } }
    else if (d.qrev) { qReveal(); }
    else if (d.qnext) { S.quiz.turn++; if (S.quiz.i + 1 < S.quiz.ord.length) qStart(S.quiz.i + 1); else { S.quiz.i++; } }
    else if (d.qrestart) { resetGame('quiz'); }
    // Le plus proche
    else if (d.ppgo) { ppStart(0); }
    else if (d.pprev) { ppReveal(); }
    else if (d.ppnext) { if (S.pp.i + 1 < S.pp.ord.length) ppStart(S.pp.i + 1); else S.pp.i++; }
    else if (d.pprestart) { resetGame('pp'); }
    // Vrai ou faux
    else if (d.vfgo) { vfStart(0); }
    else if (d.vfrev) { vfReveal(); }
    else if (d.vfnext) { if (S.vf.i + 1 < S.vf.ord.length) vfStart(S.vf.i + 1); else S.vf.i++; }
    else if (d.vfrestart) { resetGame('vf'); }
    // Escape
    else if (d.estart) { S.esc = newEsc(); S.esc.on = true; S.esc.start = Date.now(); S.esc.T.forEach(T => T.since = S.esc.start); }
    else if (d.ehint) { hint(+d.ehint); }
    else if (d.ereset) { resetGame('esc'); }
    // Photos
    else if (d.pman) { askAdmin(() => { phManage = true; render(); }); return; }
    else if (d.phide) { phManage = false; }
    else if (d.pstart) { phManage = false; S.ph = newPh(); S.ph.ord = shuffle(S.photos.filter(p => p.y && p.m).map(p => p.id)).slice(0, PH_NB); phStart(0); }
    else if (d.preveal) { phReveal(); }
    else if (d.pnext) { if (S.ph.i + 1 < S.ph.ord.length) phStart(S.ph.i + 1); else { S.ph.i++; } }
    else if (d.pstop) { S.ph = newPh(); }
    else if (d.pdel) { const id = d.pdel; S.photos = S.photos.filter(p => p.id !== id); pdb.del(id); if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; } }
    // Classement
    else if (d.fx) { celebrate(d.fx, d.fxk); }
    else if (d.grand) { confirmFinal(); return; }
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
    if (el.dataset.ps) { const p = S.P[el.dataset.ps]; if (p) { const v = parseInt(el.value, 10); p.s = Number.isFinite(v) ? v : 0; } el.blur(); save(); render(); return; }
    if (el.dataset.py || el.dataset.pm) {
      const p = S.photos.find(x => x.id === (el.dataset.py || el.dataset.pm)); if (!p) return;
      const v = parseInt(el.value, 10);
      if (el.dataset.py) p.y = v > 1900 && v < 2100 ? v : null; else p.m = v >= 1 && v <= 12 ? v : null;
      save(); render();
    }
  });

  // ---------- Compte administrateur ----------
  // Le code est demandé à l'ouverture de la page télé. Tant qu'il n'est pas saisi,
  // le jeu tourne (les téléphones peuvent répondre) mais personne ne peut toucher aux commandes.
  const ADM = 'noel-admin';
  async function hashCode(c) {
    const txt = 'noel-admin:' + c;
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
      return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
    }
    let h = 5381; for (const ch of txt) h = (h * 33 + ch.charCodeAt(0)) >>> 0; return 'x' + h.toString(16);
  }
  const sess = {get() { try { return sessionStorage.getItem(ADM); } catch (e) { return null; } }, set(v) { try { v ? sessionStorage.setItem(ADM, v) : sessionStorage.removeItem(ADM); } catch (e) {} }};
  let locked = false;
  const lockUi = document.createElement('div'); lockUi.id = 'lock';
  const blockIfLocked = ev => { if (locked && !ev.target.closest('#lock')) { ev.stopPropagation(); ev.preventDefault(); } };
  ['click', 'submit', 'change', 'keydown', 'input'].forEach(t => document.addEventListener(t, blockIfLocked, true));
  function lock(on) {
    locked = on; if (on) sess.set(null);
    for (const c of document.body.children) if (c !== lockUi) c.inert = on;
    document.body.classList.toggle('locked', on);
    drawLock(store.get(ADM, null) ? 'enter' : 'create');
  }
  function drawLock(mode) {
    if (!locked) { lockUi.innerHTML = ''; return; }
    if (mode === 'bar') { lockUi.innerHTML = `<button class="lockbar" data-unlock="1">Écran verrouillé · Déverrouiller (admin)</button>`; return; }
    const create = mode === 'create';
    lockUi.innerHTML = `<div class="gate" role="dialog" aria-modal="true" aria-labelledby="gt"><form class="card" id="gf">
      <h2 class="big" id="gt" style="margin-top:0">${create ? 'Créer le code administrateur' : 'Code administrateur'}</h2>
      <p class="mid">${create ? 'Seule la personne qui a ce code peut lancer les jeux, les classements et faire des corrections sur ce PC. 4 caractères minimum.' : 'Tapez le code pour piloter les jeux. En attendant, les téléphones restent connectés.'}</p>
      <input type="password" id="g1" autocomplete="off" placeholder="Code" aria-label="Code" minlength="4" required>
      ${create ? '<input type="password" id="g2" autocomplete="off" placeholder="Retapez le code" aria-label="Confirmer le code" style="margin-top:10px" required>' : ''}
      <p class="err" id="ge" role="alert"></p>
      <div class="row"><button type="submit">${create ? 'Créer le code' : 'Déverrouiller'}</button>
      ${create ? '' : '<button type="button" class="ghost" data-glater="1">Plus tard</button><button type="button" class="ghost" data-gforget="1">Code oublié ?</button>'}</div>
    </form></div>`;
    setTimeout(() => { const i = $('#g1'); if (i) i.focus(); }, 50);
  }
  lockUi.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.unlock) drawLock(store.get(ADM, null) ? 'enter' : 'create');
    else if (b.dataset.glater) drawLock('bar');
    else if (b.dataset.gforget) {
      if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Effacer le code ET la partie en cours ? Cliquez encore'; return; }
      localStorage.removeItem(ADM); localStorage.removeItem('noel-host'); location.reload();
    }
  });
  lockUi.addEventListener('submit', async ev => {
    ev.preventDefault();
    const c1 = $('#g1').value, c2 = $('#g2') ? $('#g2').value : null, er = $('#ge');
    if (c1.length < 4) { er.textContent = '4 caractères minimum.'; return; }
    if (c2 !== null) {
      if (c1 !== c2) { er.textContent = 'Les deux codes sont différents.'; return; }
      const h = await hashCode(c1); store.set(ADM, h); sess.set(h); lock(false); return;
    }
    const h = await hashCode(c1);
    if (h === store.get(ADM, null)) { sess.set(h); lock(false); }
    else { er.textContent = 'Code incorrect.'; $('#g1').value = ''; $('#g1').focus(); }
  });

  // ---------- Démarrage ----------
  shell();
  S.fx = null;
  connectRoom();
  save(); render();
  if (!DEMO) {
    document.body.appendChild(lockUi);
    const h = store.get(ADM, null);
    if (!h || sess.get() !== h) lock(true);
  }
}

// =====================================================================
//                              TÉLÉPHONE
// =====================================================================
function startPhone(code) {
  if (db && !startPhone.ready) {
    app.innerHTML = `<div class="phone"><div class="card"><p class="mid">Connexion…</p></div></div>`;
    authReady.then(() => { startPhone.ready = true; startPhone(code); });
    return;
  }
  const pid = authUid || store.get('noel-pid', null) || ('p' + rid(10));
  if (!authUid) store.set('noel-pid', pid);
  let me = store.get('noel-me-' + code, null);
  let ppKey = '', screen = null, hintAt = 0, hintKey = '', lockAt = 0, lockKey = 0, yGuess = null, mGuess = 0, gKey = '', cEnd = 0, cKey = '';
  if (!db) {
    app.innerHTML = `<div class="phone"><div class="card"><h1 class="fest" style="color:var(--bg)">Oups</h1><p class="mid">La connexion au jeu n'est pas configurée. Préviens l'organisateur (fichier config.js).</p></div></div>`;
    return;
  }
  const room = db.ref('rooms/' + code);
  const send = m => room.child('inbox').push(Object.assign({pid, t: firebase.database.ServerValue.TIMESTAMP}, m));

  function join() {
    const ref = room.child('players/' + pid);
    ref.update({name: me.name, online: true}).catch(() => {
      // Refusé : les inscriptions sont fermées par l'organisateur.
      room.child('screens/' + pid).off(); ref.child('name').off(); db.ref('.info/connected').off();
      store.set('noel-me-' + code, null); me = null; form();
      const c = document.querySelector('#jf'); if (c) c.insertAdjacentHTML('afterbegin', '<p class="mid err">Les inscriptions sont fermées. Demande à l\u2019organisateur de les rouvrir.</p>');
    });
    ref.child('online').onDisconnect().set(false);
    db.ref('.info/connected').on('value', s => { if (s.val() === true) { ref.child('online').set(true); ref.child('online').onDisconnect().set(false); } });
    room.child('screens/' + pid).on('value', s => { screen = s.val(); draw(); });
    // Si l'organisateur retire ce joueur, on revient au formulaire.
    let seen = false;
    ref.child('name').on('value', s => {
      if (s.val()) { seen = true; return; }
      if (!seen) return;
      seen = false; ref.child('name').off(); room.child('screens/' + pid).off(); ref.child('online').onDisconnect().cancel();
      store.set('noel-me-' + code, null); me = null; form();
      const c = document.querySelector('#jf'); if (c) c.insertAdjacentHTML('afterbegin', '<p class="mid err">L\u2019organisateur t\u2019a retiré de la partie. Tu peux te réinscrire.</p>');
    });
  }

  function form() {
    app.innerHTML = `<div class="phone">
      <div class="ph-h"><h1>Jeux de Noël</h1><span class="tag">Salle ${esc(code)}</span></div>
      <form class="card" id="jf">
        <label for="nm" class="mid"><b>Ton prénom</b></label>
        <input id="nm" maxlength="20" autocomplete="given-name" required style="margin-top:8px" value="${esc(me ? me.name : '')}">
        <p class="muted">Ton équipe sera choisie automatiquement.</p>
        <button type="submit" style="width:100%">C'est parti !</button>
      </form><div class="credit"><b>Noël Moulin</b> 2026</div></div>`;
    $('#jf').onsubmit = e => {
      e.preventDefault();
      const name = $('#nm').value.trim().slice(0, 20); if (!name) return;
      me = {name}; store.set('noel-me-' + code, me);
      app.innerHTML = `<div class="phone"><div class="card"><p class="mid">Connexion…</p></div></div>`;
      join();
    };
  }

  function hintTick() {
    const cb = $('#cb');
    if (cb) { const lk = Math.ceil((lockAt - Date.now()) / 1000); cb.disabled = lk > 0; cb.textContent = lk > 0 ? `Mauvais code : attends ${lk} s` : 'Ouvrir le coffre'; }
    const hb = $('#hb'); if (!hb) return;
    const left = Math.ceil((hintAt - Date.now()) / 1000);
    hb.disabled = left > 0; hb.textContent = left > 0 ? `Indice disponible dans ${left} s` : 'Indice (coûte 1 point à l\u2019équipe)';
  }
  let wasOver = true;
  setInterval(() => {
    hintTick();
    const pc = $('#pc'); if (!pc) return;
    const left = Math.max(0, Math.ceil((cEnd - Date.now()) / 1000));
    pc.textContent = left; pc.classList.toggle('hot', left <= 5);
    const over = left <= 0;
    if (over && !wasOver) draw();
    wasOver = over;
  }, 250);

  function draw() {
    const s = screen;
    if (!s) { app.innerHTML = `<div class="phone"><div class="card"><p class="mid">Connecté ! Regarde la télé, le jeu va commencer.</p></div></div>`; return; }
    const h = s.hdr || {};
    const head = `<div class="ph-h"><div><b style="font-size:20px">${esc(h.n)}</b><br><span class="dot d${h.t}"></span> ${esc(h.team)} · ${h.s ?? '?'} pt${h.s > 1 ? 's' : ''}</div>
      <div style="text-align:right;font-weight:900">${esc((h.tn || [])[0])} ${h.ts ? h.ts[0] : '?'}<br>${esc((h.tn || [])[1])} ${h.ts ? h.ts[1] : '?'}</div></div>`;
    let body = '';
    const TIMED = ['quiz', 'ph', 'pp', 'vf'];
    const ck = s.s + ':' + s.n + ':' + (s.k || 0);
    if (TIMED.includes(s.s) && ck !== cKey) { cKey = ck; cEnd = Date.now() + (s.left || 0); }
    const over = TIMED.includes(s.s) && Date.now() >= cEnd;
    const chrono = `<div class="chrono" id="pc" aria-live="off">${Math.max(0, Math.ceil((cEnd - Date.now()) / 1000))}</div>`;
    if (s.s === 'quiz') {
      const lock = s.mine >= 0 || over;
      body = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><span class="tag">Question ${s.n} / ${s.tot}</span>${chrono}</div><p class="mid"><b>${esc(s.q)}</b></p>
        ${s.mine >= 0 ? `<p class="mid okc">Réponse envoyée : ${'ABCD'[s.mine]}. Attends la révélation !</p>` : over ? `<p class="mid err">Temps écoulé !</p>` : ''}</div>
        <div class="opts">${(s.o || []).map((o, i) => `<button class="opt o${i} ${s.mine >= 0 && s.mine !== i ? 'dim' : ''}" data-a="${i}" ${lock ? 'disabled' : ''}><i>${'ABCD'[i]}</i><span>${esc(o)}</span></button>`).join('')}</div>`;
    } else if (s.s === 'quizr') {
      body = `<div class="card" style="text-align:center"><p class="big ${s.ok ? 'okc' : 'err'}">${s.ok ? 'Bonne réponse ! +1' : s.none ? 'Pas de réponse…' : 'Raté !'}</p><p class="mid">La réponse était : <b>${esc(s.good)}</b></p>${s.ex ? `<p class="mid">${esc(s.ex)}</p>` : ''}</div>`;
    } else if (s.s === 'pp' || s.s === 'vf') {
      const head2 = `<div class="row" style="justify-content:space-between;align-items:center"><span class="tag">${s.s === 'pp' ? 'Question' : 'Affirmation'} ${s.n} / ${s.tot}</span>${chrono}</div>`;
      const sent = s.s === 'pp' ? (s.mine != null ? fmtN(s.mine) + (s.u ? ' ' + esc(s.u) : '') : '') : (s.mine != null ? (s.mine ? 'Vrai' : 'Faux') : '');
      body = `<div class="card">${head2}<p class="mid"><b>${esc(s.q)}</b></p>` + (sent ? `<p class="mid okc" style="text-align:center">Réponse envoyée : <b>${sent}</b>. Attends la révélation sur la télé !</p></div>`
        : over ? `<p class="big err" style="text-align:center">Temps écoulé !</p></div>`
        : s.s === 'pp' ? `<form id="ppf"><input id="ppv" inputmode="decimal" placeholder="Ton nombre${s.u ? ' (' + esc(s.u) + ')' : ''}" autocomplete="off" style="font-size:26px;text-align:center"><button type="submit" style="width:100%;margin-top:10px">Valider</button></form></div>`
        : `</div><div class="vf2"><button class="opt ovt" data-vf="1"><i>✓</i><span>Vrai</span></button><button class="opt ovf" data-vf="0"><i>✗</i><span>Faux</span></button></div>`);
    } else if (s.s === 'esc') {
      const key = s.k + ':' + s.hs;
      if (key !== hintKey) { hintKey = key; hintAt = Date.now() + (s.hw || 0); }
      if ((s.ls || 0) !== lockKey) { lockKey = s.ls || 0; lockAt = Date.now() + (s.lw || 0); }
      body = `<div class="card"><span class="tag">${esc(s.titre)}</span>
        <div class="track">${Array.from({length: s.tot}, (_, i) => `<span class="${i < s.k ? 'on' : ''}"></span>`).join('')}</div>
        <p class="mid">${esc(s.texte)}</p>${s.indice ? `<p class="mid"><b>Indice :</b> ${esc(s.indice)}</p>` : ''}
        ${s.err ? `<p class="err">Mauvais code (${s.err} essai${s.err > 1 ? 's' : ''})</p>` : ''}
        <form id="cf"><input id="cv" placeholder="Code du coffre" autocomplete="off" autocapitalize="characters"><button type="submit" id="cb" style="width:100%;margin-top:10px">Ouvrir le coffre</button></form>
        ${s.indice ? '' : `<button class="alt" id="hb" style="width:100%;margin-top:10px" disabled>Indice</button>`}</div>`;
    } else if (s.s === 'ph') {
      const [lo, hi] = s.r || [2000, 2026];
      if (gKey !== s.n + ':' + s.k) { gKey = s.n + ':' + s.k; mGuess = 0; }
      if (yGuess === null || yGuess < lo || yGuess > hi) yGuess = Math.round((lo + hi) / 2);
      const head2 = `<div class="row" style="justify-content:space-between;align-items:center"><span class="tag">Photo ${s.n} / ${s.tot}</span>${chrono}</div>`;
      body = s.mine ? `<div class="card" style="text-align:center">${head2}<p class="mid">Réponse envoyée</p><p class="big">${MOIS[s.mine.m - 1]} ${s.mine.y}</p><p class="mid">Attends la révélation sur la télé !</p></div>`
        : over ? `<div class="card" style="text-align:center">${head2}<p class="big err">Temps écoulé !</p><p class="mid">Regarde la télé pour la réponse.</p></div>`
        : `<div class="card" style="text-align:center">${head2}<p class="mid"><b>Quand a été prise cette photo ?</b></p>
          <div class="row" style="justify-content:center;flex-wrap:nowrap"><button class="alt" data-yd="-1" style="font-size:28px;width:64px" aria-label="Année précédente">−</button><span class="big" id="yv" style="min-width:4ch">${yGuess}</span><button class="alt" data-yd="1" style="font-size:28px;width:64px" aria-label="Année suivante">+</button></div>
          <input type="range" id="yr" min="${lo}" max="${hi}" value="${yGuess}" style="margin:14px 0;padding:0;border:0" aria-label="Année">
          <div class="months">${MOIS3.map((m, i) => `<button class="${mGuess === i + 1 ? '' : 'alt'}" data-m="${i + 1}" aria-pressed="${mGuess === i + 1}">${m}</button>`).join('')}</div>
          <button id="ys" style="width:100%;margin-top:14px" ${mGuess ? '' : 'disabled'}>${mGuess ? 'Valider ' + MOIS[mGuess - 1] + ' ' + yGuess : 'Choisis un mois'}</button></div>`;
    } else if (s.s === 'rank') {
      const medal = ['', 'Or', 'Argent', 'Bronze'][s.r] || '';
      body = `<div class="card" style="text-align:center"><span class="tag">${esc(s.title)}</span>
        <p class="mid" style="margin-bottom:0">Ta place</p><p class="timer" style="margin:4px 0">${s.r === 1 ? '1er' : s.r + 'e'}</p>
        <p class="mid" style="margin-top:0">sur ${s.of} joueurs · <b>${s.sc} pt${Math.abs(s.sc) > 1 ? 's' : ''}</b>${medal ? `<br><span class="tag">Médaille ${medal}</span>` : ''}</p>
        ${s.ttl ? `<p class="mid" style="color:#b8860b;font-weight:900">Ton titre : ${esc(s.ttl)}</p>` : ''}<p class="mid">${esc(s.team)}</p><p class="muted">Regarde la télé !</p></div>`;
    } else {
      body = `<div class="card"><p class="mid">${esc(s.msg)}</p></div>`;
    }
    const keep = $('#cv') ? $('#cv').value : '', keepPP = $('#ppv') && ppKey === ck ? $('#ppv').value : '';
    app.innerHTML = `<div class="phone">${head}${body}<p style="text-align:center;margin-top:20px"><button class="ghost" id="chg">Changer de prénom</button></p><div class="credit"><b>Noël Moulin</b> 2026</div></div>`;
    if ($('#cv')) $('#cv').value = keep;
    if ($('#ppv')) { $('#ppv').value = keepPP; } ppKey = ck;
    if ($('#ppf')) $('#ppf').onsubmit = e => { e.preventDefault(); const raw = $('#ppv').value.toLowerCase(), mul = /milliard/.test(raw) ? 1e9 : /million/.test(raw) ? 1e6 : /mille|\dk\b/.test(raw) ? 1e3 : 1; const v = Math.round(parseFloat(raw.replace(/[\s\u00a0.]/g, '').replace(',', '.')) * mul * 100) / 100; if (!Number.isFinite(v) || Date.now() >= cEnd) return; send({a: 'pp', v}); if (navigator.vibrate) navigator.vibrate(40); };
    app.querySelectorAll('[data-vf]').forEach(b => b.onclick = () => { if (Date.now() >= cEnd) return; send({a: 'vf', v: b.dataset.vf === '1'}); if (navigator.vibrate) navigator.vibrate(40); });
    app.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { send({a: 'ans', i: +b.dataset.a}); if (navigator.vibrate) navigator.vibrate(40); });
    if ($('#cf')) $('#cf').onsubmit = e => { e.preventDefault(); const v = $('#cv').value.trim(); if (v) { send({a: 'code', v: v.slice(0, 30)}); $('#cv').value = ''; } };
    if ($('#hb')) { $('#hb').onclick = () => send({a: 'hint'}); hintTick(); }
    const lbl = () => { const b = $('#ys'); if (!b) return; b.disabled = !mGuess; b.textContent = mGuess ? 'Valider ' + MOIS[mGuess - 1] + ' ' + yGuess : 'Choisis un mois'; };
    const setY = v => { yGuess = v; $('#yv').textContent = v; $('#yr').value = v; lbl(); };
    app.querySelectorAll('[data-yd]').forEach(b => b.onclick = () => { const r = $('#yr'); setY(Math.min(+r.max, Math.max(+r.min, yGuess + +b.dataset.yd))); });
    if ($('#yr')) $('#yr').oninput = e => setY(+e.target.value);
    if ($('#ys')) $('#ys').onclick = () => { if (!mGuess || Date.now() >= cEnd) return; send({a: 'ph', y: yGuess, m: mGuess}); if (navigator.vibrate) navigator.vibrate(40); };
    app.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mGuess = +b.dataset.m; app.querySelectorAll('[data-m]').forEach(x => { const on = +x.dataset.m === mGuess; x.className = on ? '' : 'alt'; x.setAttribute('aria-pressed', on); }); lbl(); });
    $('#chg').onclick = () => { room.child('screens/' + pid).off(); room.child('players/' + pid + '/name').off(); form(); };
  }

  if (me) { app.innerHTML = `<div class="phone"><div class="card"><p class="mid">Connexion…</p></div></div>`; join(); }
  else form();
}
}
