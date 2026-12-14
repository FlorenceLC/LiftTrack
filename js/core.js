// ===== Outils, état, enregistrement chiffré, synchronisation GitHub, modèle des blocs =====
const $ = (s, r = document) => r.querySelector(s);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className = v; else if (k === 'value') el.value = v; else if (k === 'checked' || k === 'selected' || k === 'disabled') el[k] = !!v; else el.setAttribute(k, v === true ? '' : v);
  }
  (function add(list) { for (const c of list) { if (c == null || c === false) continue; if (Array.isArray(c)) add(c); else el.append(c.nodeType ? c : document.createTextNode(c)); } })(kids);
  return el;
}
const add = (el, ...k) => { (function f(l) { for (const c of l) { if (c == null || c === false) continue; if (Array.isArray(c)) f(c); else el.append(c.nodeType ? c : document.createTextNode(c)); } })(k); return el; };
const put = (el, ...k) => { el.replaceChildren(); return add(el, ...k); };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
const nowIso = () => new Date().toISOString();
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const clone = o => JSON.parse(JSON.stringify(o));
const fmtDur = s => { if (s == null || s === '') return ''; s = Math.round(s); if (s >= 3600) return Math.floor(s / 3600) + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); return s < 60 ? s + ' s' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const up = ms => { const s = Math.floor(Math.max(0, ms) / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function parseDur(t) { t = String(t).trim().toLowerCase().replace(',', '.'); if (!t) return null; let m;
  if ((m = t.match(/^(\d+):(\d{2}):(\d{2})$/))) return +m[1] * 3600 + +m[2] * 60 + +m[3];
  if ((m = t.match(/^(\d+):(\d{1,2})$/))) return +m[1] * 60 + +m[2]; if ((m = t.match(/^(\d+(?:\.\d+)?)\s*(min|m)$/))) return Math.round(+m[1] * 60);
  if ((m = t.match(/^(\d+(?:\.\d+)?)\s*s?$/))) return Math.round(+m[1]); return undefined; }
const parseMin = t => { t = String(t).trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(t) ? Math.round(+t * 60) : parseDur(t); };   // un nombre seul = minutes
const parseNum = t => { t = String(t).replace(',', '.').trim(); if (t === '') return null; const n = Number(t); return Number.isFinite(n) && n >= 0 ? n : undefined; };
const dayKey = d => { d = new Date(d); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmtDate = d => new Date(d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

function toast(msg, ms = 2400) { const t = h('div', { class: 'toast', role: 'status' }, msg); document.body.append(t); setTimeout(() => t.remove(), ms); }
function modal(title, content, onClose) {
  const bg = h('div', { class: 'modal-bg', onClick: e => { if (e.target === bg) close(); } });
  let closed = false; const close = () => { if (closed) return; closed = true; bg.remove(); onClose && onClose(); };   // idempotent : onClose peut rappeler close()
  bg.append(h('div', { class: 'modal', role: 'dialog', 'aria-label': title }, h('div', { class: 'row' }, h('h2', {}, title), h('button', { class: 'ic', 'aria-label': 'Fermer', onClick: close }, '✕')), content));
  document.body.append(bg); return { close };
}
const confirmBox = (msg, label = 'Confirmer', danger = false) => new Promise(res => {
  let done = false; const fin = v => { if (!done) { done = true; res(v); m.close(); } };
  const m = modal('Confirmation', h('div', {}, h('p', {}, msg), h('div', { class: 'grid2' }, h('button', { class: 'btn ghost', onClick: () => fin(false) }, 'Annuler'), h('button', { class: 'btn' + (danger ? ' danger' : ''), onClick: () => fin(true) }, label))), () => fin(false));
});
let actx; const prime = () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch {} };
function beep(n = 1, f = 880) { if (!actx) return; for (let i = 0; i < n; i++) { const t = actx.currentTime + i * 0.28, o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.25, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.25); } }
const vibrate = p => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
const alertEnd = (n = 2, f = 990) => { beep(n, f); vibrate([250, 100, 250]); };

// ----- état + enregistrement chiffré (localStorage) + indicateur « à pousser dans le dépôt » -----
const S = { data: null, ctx: null, saveT: null, onSave: null };
const LS = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const newData = () => ({ v: 1, updated_at: nowIso(), settings: { rest: 90 }, exercises: [], programs: [], wods: [], workouts: [] });
function save() {   // appelé après chaque modification : enregistrement différé et chiffré
  clearTimeout(S.saveT); LS.set('lt_dirty', '1'); S.onSave && S.onSave('…'); S.saveT = setTimeout(saveNow, 350);
}
async function saveNow() {
  clearTimeout(S.saveT); if (!S.data || !S.ctx) return;
  S.data.updated_at = nowIso();
  try { LS.set('lt_blob', JSON.stringify(await Vault.seal(S.ctx, S.data))); S.onSave && S.onSave('✓'); } catch (e) { toast('Enregistrement impossible : ' + e.message); }
}
addEventListener('pagehide', () => { if (S.saveT) saveNow(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && S.saveT) saveNow(); });

// ----- GitHub : lecture / écriture du fichier chiffré dans le dépôt (jeton personnel limité à ce dépôt) -----
const GH = {
  cfg: () => { try { return JSON.parse(LS.get('lt_gh') || 'null'); } catch { return null; } },
  url: c => `https://api.github.com/repos/${c.repo}/contents/${c.path || 'data.enc.json'}`,
  hdr: (c, raw) => ({ Authorization: 'Bearer ' + c.token, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }),
  async head(c) { const r = await fetch(GH.url(c) + '?ref=' + encodeURIComponent(c.branch || 'main'), { headers: GH.hdr(c), cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw new Error('GitHub ' + r.status + (r.status === 401 ? ' : jeton refusé' : '')); return r.json(); },
  async pull(c) { const meta = await GH.head(c); if (!meta) return null; const r = await fetch(GH.url(c) + '?ref=' + encodeURIComponent(c.branch || 'main'), { headers: GH.hdr(c, true), cache: 'no-store' }); if (!r.ok) throw new Error('GitHub ' + r.status); return JSON.parse(await r.text()); },
  async push(c, file) {
    const meta = await GH.head(c), body = { message: 'LiftTrack : mise à jour des données chiffrées', content: btoa(JSON.stringify(file)), branch: c.branch || 'main' };
    if (meta) body.sha = meta.sha;
    const r = await fetch(GH.url(c), { method: 'PUT', headers: { ...GH.hdr(c), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error('GitHub ' + r.status + (j.message ? ' : ' + j.message : '')); }
  },
};

// ----- exercices -----
const allExercises = () => [...BASE_EX, ...S.data.exercises].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
const exById = id => allExercises().find(e => e.id === id);
// Formulaire création / édition d'un exercice (ex = null pour créer). Renvoie l'exercice, ou null si fermé.
function exerciseForm(ex, name) {
  return new Promise(res => {
    const d = ex ? { name: ex.name, muscle: ex.muscle, equip: ex.equip, kind: ex.kind || '' } : { name: name || '', muscle: 'cardio', equip: 'pdc', kind: '' };
    let done = false; const fin = v => { if (!done) { done = true; res(v); } m.close(); }, sels = {};
    const sel = (k, o, after) => (sels[k] = h('select', { onChange: e => { d[k] = e.target.value; after && after(); } }, Object.entries(o).map(([v, l]) => h('option', { value: v, selected: d[k] === v }, l))));
    const kindSel = sel('kind', KINDS, () => { if (d.kind) { d.muscle = 'cardio'; d.equip = d.kind === 'run' ? 'course' : 'piscine'; sels.muscle.value = d.muscle; sels.equip.value = d.equip; } });
    const m = modal(ex ? 'Modifier l\'exercice' : 'Nouvel exercice', h('div', {}, h('label', { class: 'f' }, h('span', {}, 'Nom'), h('input', { value: d.name, onInput: e => { d.name = e.target.value; } })),
      h('label', { class: 'f' }, h('span', {}, 'Type d\'exercice'), kindSel), h('label', { class: 'f' }, h('span', {}, 'Muscle'), sel('muscle', MUSCLES)), h('label', { class: 'f' }, h('span', {}, 'Matériel'), sel('equip', EQUIP)),
      h('button', { class: 'btn block', onClick: () => {
        const n = d.name.trim(); if (!n) return; const dup = allExercises().find(e => norm(e.name) === norm(n) && e !== ex);
        if (dup) { if (ex) return toast('Un exercice porte déjà ce nom'); toast('Existe déjà : réutilisé'); return fin(dup); }
        if (ex) { const old = ex.name; Object.assign(ex, { name: n, muscle: d.muscle, equip: d.equip }); if (d.kind) ex.kind = d.kind; else delete ex.kind; if (old !== n) renameEx(ex); save(); return fin(ex); }
        const nx = { id: uid(), name: n, muscle: d.muscle, equip: d.equip }; if (d.kind) nx.kind = d.kind; S.data.exercises.push(nx); save(); fin(nx); } }, ex ? 'Enregistrer' : 'Créer et ajouter')), () => fin(null));
  });
}
function renameEx(ex) {   // le nom est recopié dans les programmes, WOD et séances : on le met à jour partout
  const upd = it => { if (it.ex_id === ex.id) it.name = ex.name; };
  S.data.programs.forEach(p => p.sessions.forEach(s => s.blocks.forEach(b => b.items.forEach(upd)))); S.data.wods.forEach(w => w.block.items.forEach(upd));
  S.data.workouts.forEach(w => { w.blocks.forEach(b => b.items.forEach(upd)); w.exercises.forEach(e => { if (e.ex_id === ex.id) e.name = ex.name; }); });
}
function pickExercise() {
  return new Promise(res => {
    let q = '', mu = '', eq = '', done = false; const fin = v => { if (!done) { done = true; res(v); } m.close(); };
    const list = h('div', {});
    const draw = () => {
      const items = allExercises().filter(e => (!q || norm(e.name).includes(norm(q))) && (!mu || e.muscle === mu) && (!eq || e.equip === eq));
      const rows = items.map(e => h('div', { class: 'row', style: 'gap:6px;margin-bottom:8px' }, h('button', { class: 'item', style: 'flex:1;margin-bottom:0', onClick: () => fin(e) }, h('div', {}, h('b', {}, e.name), h('div', { class: 'muted small' }, [MUSCLES[e.muscle], EQUIP[e.equip]].filter(Boolean).join(' · '))), !e.builtin && h('span', { class: 'badge' }, 'perso')),
        !e.builtin && h('button', { class: 'ic', 'aria-label': 'Modifier ' + e.name, onClick: () => exerciseForm(e).then(r => r && draw()) }, '✎')));
      if (q.trim() && !allExercises().some(e => norm(e.name) === norm(q))) rows.push(h('button', { class: 'item', onClick: () => exerciseForm(null, q.trim()).then(r => r && fin(r)) }, h('b', {}, `+ Créer « ${q.trim()} »`)));
      list.replaceChildren(...(rows.length ? rows : [h('p', { class: 'muted' }, 'Aucun résultat')]));
    }
    const m = modal('Choisir un exercice', h('div', {}, h('input', { type: 'search', placeholder: 'Rechercher…', onInput: e => { q = e.target.value; draw(); } }),
      h('div', { class: 'grid2', style: 'margin:8px 0' }, h('select', { onChange: e => { mu = e.target.value; draw(); } }, h('option', { value: '' }, 'Tous les muscles'), Object.entries(MUSCLES).map(([v, l]) => h('option', { value: v }, l))),
        h('select', { onChange: e => { eq = e.target.value; draw(); } }, h('option', { value: '' }, 'Tout le matériel'), Object.entries(EQUIP).map(([v, l]) => h('option', { value: v }, l)))), list), () => fin(null));
    draw();
  });
}

// ----- blocs d'entraînement -----
const BT = {
  warmup: { label: 'Échauffement', icon: '🔥', color: '#f59e0b', metric: 'time', desc: 'Mobilité, cardio léger, activation' },
  strength: { label: 'Force / Hypertrophie', icon: '🏋️', color: '#ef4444', metric: 'reps', desc: 'Séries, reps (ou fourchette), charge, repos, RPE' },
  superset: { label: 'Superset', icon: '🔗', color: '#3b82f6', metric: 'reps', rounds: true, desc: '2 exercices ou plus enchaînés, en plusieurs tours' },
  circuit: { label: 'Circuit', icon: '🔁', color: '#06b6d4', metric: 'reps', rounds: true, desc: 'Plusieurs exercices, plusieurs tours' },
  cardio: { label: 'Cardio / Conditioning', icon: '🏃', color: '#22c55e', metric: 'time', desc: 'Course, vélo, rameur, corde… durée / distance' },
  wod: { label: 'WOD', icon: '⚡', color: '#f97316', metric: 'reps', rounds: true, desc: 'AMRAP, EMOM, For Time, Tabata…' },
  custom: { label: 'Bloc libre', icon: '✏️', color: '#94a3b8', metric: 'reps', desc: 'Nom et mesures libres' },
};
const WODF = { amrap: 'AMRAP', emom: 'EMOM', for_time: 'FOR TIME', rounds_for_time: 'ROUNDS FOR TIME', chipper: 'CHIPPER', tabata: 'TABATA', custom: 'WOD PERSONNALISÉ' };
const WODD = { amrap: 'Un maximum de tours dans un temps donné', emom: 'Chaque minute (ou intervalle) : travail puis récupération', for_time: 'Terminer le plus vite possible', rounds_for_time: 'N tours chronométrés', chipper: 'Longue liste à grignoter', tabata: 'Effort / récupération × cycles', custom: 'Règles et score libres' };
function newWod(f) { return { format: f, minutes: f === 'amrap' ? 12 : f === 'emom' ? 10 : null, interval: 60, rounds: f === 'rounds_for_time' ? 5 : f === 'for_time' ? 1 : 1, work: 20, rest: 10, cycles: 8, cap: null, target: null, alternate: false, text: '' }; }
function newBlock(type, f) {
  const b = { id: uid(), type, name: type === 'wod' ? WODF[f || 'amrap'] : BT[type].label, desc: '', items: [] };
  if (BT[type].rounds && type !== 'wod') { b.rounds = 3; b.rest_round = 90; }
  if (type === 'wod') b.wod = newWod(f || 'amrap');
  return b;
}
const kindOf = (b, it) => { const ex = it.ex_id && exById(it.ex_id); return ex && ex.kind && !BT[b.type].rounds ? ex.kind : null; };   // course / natation : mesures dédiées (hors blocs à tours)
const defKind = k => (k === 'run' ? 'fondamentale' : 'crawl');
function applyKind(b, it) {   // convertit un ancien item « Course » (séries / distance) en item course ou natation
  const k = kindOf(b, it); if (!k || it.metric === k) return;
  const old = it.metric; Object.assign(it, { metric: k, sets: 1, reps: null, reps_max: null, weight: null, rest: null, rpe: null, kind: it.kind || defKind(k), dur: old === 'time' && it.dur === 60 ? null : (it.dur ?? null), dist: it.dist == null ? null : (k === 'run' && old === 'distance' ? it.dist / 1000 : it.dist) });
}
function newItem(ex, b) {
  if (ex.kind && !BT[b.type].rounds) return { id: uid(), ex_id: ex.id, name: ex.name, metric: ex.kind, sets: 1, kind: defKind(ex.kind), reps: null, reps_max: null, weight: null, dur: null, dist: null, rest: null, rpe: null };
  const metric = BT[b.type].metric === 'time' && (ex.equip === 'rameur' || ex.equip === 'course' || ex.equip === 'velo') && b.type === 'cardio' ? 'distance' : BT[b.type].metric;
  const it = { id: uid(), ex_id: ex.id, name: ex.name, metric, sets: b.type === 'strength' ? 4 : b.type === 'warmup' || b.type === 'cardio' ? 1 : 3, reps: 10, reps_max: null, weight: null, dur: metric === 'time' ? (b.type === 'warmup' ? 300 : 60) : null, dist: metric === 'distance' ? 1000 : null, rest: b.type === 'strength' ? 120 : null, rpe: null };
  if (metric !== 'reps') it.reps = null; return it;
}
function cloneBlock(b) { const c = clone(b); c.id = uid(); c.name += ' (copie)'; c.items.forEach(i => { i.id = uid(); }); return c; }
function describeItem(b, i) {
  if (i.metric === 'run' || i.metric === 'swim') return [(i.metric === 'run' ? RUN_TYPES : SWIM_STROKES)[i.kind], i.dur && fmtDur(i.dur), i.dist && (i.dist + (i.metric === 'run' ? ' km' : ' m'))].filter(Boolean).join(' · ') || 'Libre';
  const core = i.metric === 'time' ? fmtDur(i.dur) : i.metric === 'distance' ? (i.dist >= 1000 && i.dist % 100 === 0 ? i.dist / 1000 + ' km' : i.dist + ' m') : (i.reps_max && i.reps ? `${i.reps}–${i.reps_max}` : i.reps) + (BT[b.type].rounds ? ' reps' : '');
  const w = i.weight != null ? ` @ ${i.weight} kg` : '';
  if (BT[b.type].rounds) return core + w; return (i.sets > 1 ? i.sets + ' × ' : '') + core + w + (i.rpe ? ` · RPE ${i.rpe}` : '');
}
function describeBlock(b) {
  if (b.type === 'wod') { const w = b.wod; return w.format === 'amrap' ? `AMRAP ${w.minutes} min` : w.format === 'emom' ? `EMOM ${w.minutes} min · ${fmtDur(w.interval)}` : w.format === 'tabata' ? `TABATA ${w.work}/${w.rest} s × ${w.cycles}${w.rounds > 1 ? ' · ' + w.rounds + ' tours' : ''}` : w.format === 'for_time' ? `FOR TIME${w.rounds > 1 ? ' · ' + w.rounds + ' tours' : ''}${w.cap ? ' · cap ' + w.cap + ' min' : ''}` : w.format === 'rounds_for_time' ? `${w.rounds} ROUNDS FOR TIME` : WODF[w.format]; }
  if (b.type === 'superset' || b.type === 'circuit') return `${BT[b.type].label} · ${b.rounds} tours`; return BT[b.type].label;
}
// allure moyenne en secondes : par km (course) ou par 100 m (natation)
const calcPace = (metric, dur, dist) => (dur > 0 && dist > 0 ? Math.round(metric === 'run' ? dur / dist : dur / (dist / 100)) : null);
const blockText = b => `${b.name} — ${describeBlock(b)}\n` + b.items.map(i => `  • ${i.name} : ${describeItem(b, i)}`).join('\n');

// ----- logique pure des WOD : tout dérive du temps écoulé (horodatages) -----
const WL = {
  total: w => (w.minutes || 0) * 60000,
  emom(w, items, ms) { const iv = Math.max(5, w.interval) * 1000, tot = (w.minutes || 10) * 60000, n = Math.max(1, Math.ceil(tot / iv)), idx = Math.min(Math.floor(ms / iv), n - 1), done = ms >= tot; return { idx, n, remaining: done ? 0 : iv - (ms - idx * iv), done, list: w.alternate && items.length ? [items[idx % items.length]] : items }; },
  tabata(w, items) { const out = [], R = Math.max(1, w.rounds || 1); for (let r = 0; r < R; r++) { for (let c = 0; c < w.cycles; c++) { out.push({ t: 'work', r, c, s: w.work, item: w.alternate && items.length ? items[r % items.length] : null }); if (w.rest > 0) out.push({ t: 'rest', r, c, s: w.rest }); } if (r < R - 1) out.push({ t: 'break', r, c: 0, s: 60 }); } return out; },
  phase(ph, ms) { let a = 0; for (let i = 0; i < ph.length; i++) { const d = ph[i].s * 1000; if (ms < a + d) return { p: ph[i], i, rem: a + d - ms, done: false }; a += d; } return { p: null, i: ph.length, rem: 0, done: true }; },
  phTotal: ph => ph.reduce((a, p) => a + p.s * 1000, 0),
  score(r) { if (!r) return ''; const t = r.time != null ? fmtDur(r.time) : ''; switch (r.format) { case 'amrap': return `${r.rounds || 0} tour${r.rounds > 1 ? 's' : ''}${r.extra ? ' + ' + r.extra + ' reps' : ''}`; case 'emom': return 'EMOM terminé'; case 'tabata': return 'TABATA terminé';
    case 'for_time': case 'rounds_for_time': case 'chipper': return (r.capped ? 'Time cap · ' : '') + (t || '—') + (r.capped && r.left ? ` + ${r.left} reps restantes` : ''); default: return r.text || t || 'Terminé'; } },
};
if (typeof module !== 'undefined') module.exports = { WL, parseDur, fmtDur };

// ----- quels blocs comptent dans la courbe de charge / les records -----
const STAT_OFF = ['wod', 'cardio'];   // types sans charge : jamais proposés
const statTypes = () => (S.data.settings.stat_types || Object.keys(BT).filter(k => k !== 'warmup' && !STAT_OFF.includes(k)));
function countsForStats(w, e) {
  const b = (w.blocks || []).find(x => x.id === e.block_id); if (!b) return true;
  if (b.nostats || !statTypes().includes(b.type)) return false;
  const kw = (S.data.settings.stat_exclude || '').split(',').map(norm).map(x => x.trim()).filter(Boolean);
  return !kw.some(k => norm(b.name).includes(k));
}
// ----- texte d'une séance terminée (WhatsApp, presse-papiers) -----
function workoutText(w) {
  const d = new Date(w.ended_at || w.started_at), min = Math.round((new Date(w.ended_at || Date.now()) - new Date(w.started_at)) / 60000), num = v => String(Math.round(v * 100) / 100).replace('.', ',');
  const lines = [`🏋️ ${w.title} · ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}`, `⏱ ${min} min`, ''];
  const sets = e => {
    const dn = e.sets.filter(s => s.done); if (!dn.length) return null;
    if (e.metric === 'run' || e.metric === 'swim') { const s = dn[0], run = e.metric === 'run', pace = s.pace || calcPace(e.metric, s.dur, s.dist);
      return [(run ? RUN_TYPES : SWIM_STROKES)[s.kind], s.dist != null && s.dist + (run ? ' km' : ' m'), s.dur && fmtDur(s.dur), pace && fmtDur(pace) + (run ? ' /km' : ' /100 m'), s.hr && s.hr + ' bpm', s.kcal && s.kcal + ' kcal'].filter(Boolean).join(' · '); }
    if (e.metric === 'time') return dn.map(s => fmtDur(s.dur)).join(' + ');
    if (e.metric === 'distance') return dn.map(s => s.dist + ' m').join(' + ');
    const g = []; for (const s of dn) { const k = (s.weight ?? '') + 'x' + s.reps, l = g[g.length - 1]; if (l && l.k === k) l.n++; else g.push({ k, n: 1, s }); }
    return g.map(x => `${x.n > 1 ? x.n + '×' : ''}${x.s.reps ?? '?'}${x.s.weight != null ? ' @ ' + num(x.s.weight) + ' kg' : ''}`).join(', ');
  };
  for (const b of w.blocks) {
    const res = b.type === 'wod' && w.results[b.id], exs = w.exercises.filter(e => e.block_id === b.id).map(e => [e, sets(e)]).filter(x => x[1]);
    if (!exs.length && !res) continue;
    lines.push(`${BT[b.type].icon} ${b.name}${res && res.score ? ' — ' + res.score : ''}`); for (const [e, t] of exs) lines.push(`• ${e.name} : ${t}`); lines.push('');
  }
  const vol = Math.round(w.exercises.reduce((a, e) => a + e.sets.filter(s => s.done).reduce((c, s) => c + (s.weight || 0) * (s.reps || 0), 0), 0)); if (vol) lines.push(`Volume total : ${vol} kg`);
  return lines.join('\n').trim();
}
function shareWorkout(w) {
  const ta = h('textarea', { style: 'min-height:260px;font-size:.9rem', 'aria-label': 'Texte à partager' }); ta.value = workoutText(w);
  const copy = () => { navigator.clipboard && navigator.clipboard.writeText(ta.value).then(() => toast('Copié ✓'), () => { ta.select(); toast('Sélectionne et copie le texte'); }); };
  modal('Partager la séance', h('div', {}, h('p', { class: 'muted small' }, 'Tu peux modifier le texte avant de l\'envoyer.'), ta,
    h('div', { class: 'grid2', style: 'margin-top:10px' }, h('a', { class: 'btn', target: '_blank', rel: 'noopener', href: '#', onClick: e => { e.currentTarget.href = 'https://wa.me/?text=' + encodeURIComponent(ta.value); } }, 'WhatsApp'), h('button', { class: 'btn ghost', onClick: copy }, 'Copier'))));
}
