// ===== Démarrage (déverrouillage), routeur, accueil, historique, statistiques, réglages =====
const app = $('#app');
const TABS = [['home', '🏠', 'Accueil'], ['programs', '📋', 'Programmes'], ['workout', '🏋️', 'Séance'], ['stats', '📈', 'Stats'], ['settings', '⚙️', 'Réglages']];
let pendingMsg = '';

async function fetchRemote() { try { const r = await fetch('data.enc.json?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return null; const j = await r.json(); return j && j.data && j.salt ? j : null; } catch { return null; } }
const readLocal = () => { try { return JSON.parse(LS.get('lt_blob') || 'null'); } catch { return null; } };

async function boot() {
  const remote = await fetchRemote(), local = readLocal();
  let file = remote, note = '';
  if (local && (!remote || (local.ts || '') > (remote.ts || ''))) { file = local; note = remote ? 'local' : ''; }   // le plus récent gagne
  if (note === 'local') pendingMsg = 'Tes modifications locales sont plus récentes que data.enc.json du dépôt : pense à synchroniser.';
  // clé mémorisée sur cet appareil ?
  const saved = (() => { try { return JSON.parse(LS.get('lt_key') || 'null'); } catch { return null; } })();
  if (file && saved && saved.salt === file.salt) { try { S.ctx = await Vault.importKey(saved); S.data = await Vault.decrypt(S.ctx, file); return start(); } catch { LS.set('lt_key', null); } }
  lockScreen(file);
}
function lockScreen(file) {
  const first = !file, pw = h('input', { type: 'password', autocomplete: first ? 'new-password' : 'current-password', placeholder: 'Phrase secrète', 'aria-label': 'Phrase secrète', autofocus: true }), pw2 = h('input', { type: 'password', placeholder: 'Confirme la phrase secrète', 'aria-label': 'Confirmation' });
  const rem = h('input', { type: 'checkbox', style: 'width:24px;min-height:24px', checked: true }), err = h('p', { class: 'err', role: 'alert' });
  const go = async () => {
    err.textContent = ''; if (!pw.value) return; btn.disabled = true; btn.textContent = 'Déchiffrement…';
    try {
      if (first) { if (pw.value.length < 8) throw new Error('8 caractères minimum (idéalement une longue phrase).'); if (pw.value !== pw2.value) throw new Error('Les deux phrases sont différentes.'); S.ctx = await Vault.create(pw.value); S.data = newData(); S.data.exercises = []; }
      else { const o = await Vault.open(pw.value, file); S.ctx = o.ctx; S.data = o.data; }
      if (rem.checked) LS.set('lt_key', JSON.stringify(await Vault.exportKey(S.ctx))); S.data.planned = S.data.planned || []; S.data.programs = S.data.programs || []; S.data.wods = S.data.wods || []; S.data.exercises = S.data.exercises || [];
      if (first) await saveNow(); start();
    } catch (e) { err.textContent = e.message === 'BAD_PASSPHRASE' ? 'Phrase secrète incorrecte.' : e.message; btn.disabled = false; btn.textContent = first ? 'Créer' : 'Déverrouiller'; }
  };
  const btn = h('button', { class: 'btn block', onClick: go }, first ? 'Créer' : 'Déverrouiller');
  [pw, pw2].forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }));
  app.className = ''; app.replaceChildren(h('div', { class: 'lock card' }, h('h1', {}, '🏋️ LiftTrack'),
    h('p', { class: 'muted' }, first ? 'Première utilisation : choisis une phrase secrète. Elle chiffre tes données (AES-256) ; elle n\'est jamais envoyée nulle part et ne peut pas être récupérée.' : 'Tes données sont chiffrées. Saisis ta phrase secrète.'),
    h('label', { class: 'f' }, pw), first ? h('label', { class: 'f' }, pw2) : null, h('label', { class: 'row', style: 'justify-content:flex-start;margin-bottom:12px' }, rem, h('span', { class: 'small' }, 'Se souvenir sur cet appareil')), err, btn));
}
function start() {
  S.data.settings = S.data.settings || { rest: 90 }; S.data.planned = S.data.planned || []; app.className = ''; shell(); addEventListener('hashchange', route); route();
  if (pendingMsg) { toast(pendingMsg, 5000); pendingMsg = ''; }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
function shell() {
  app.replaceChildren(h('main', { id: 'view' }));
  document.body.append(h('nav', { class: 'tabs', 'aria-label': 'Navigation' }, TABS.map(([k, i, l]) => h('a', { href: '#/' + k, 'data-k': k }, h('b', {}, i), l))));
}
function route() {
  const [, key = 'home', arg] = (location.hash.replace(/^#/, '') || '/home').split('/'); S.onSave = null;
  document.querySelectorAll('nav.tabs a').forEach(a => a.classList.toggle('on', a.dataset.k === ({ program: 'programs', wods: 'programs', wod: 'programs', history: 'home' }[key] || key)));
  const v = $('#view'); let el;
  try {
    if (key === 'home') el = viewHome(); else if (key === 'programs') el = viewPrograms(); else if (key === 'program') el = viewProgram(arg); else if (key === 'wods') el = viewWods(); else if (key === 'wod') el = viewWod(arg);
    else if (key === 'workout') { const a = arg ? S.data.workouts.find(w => w.id === arg) : activeWorkout(); el = a ? viewWorkout(a.id) : h('div', {}, h('h1', {}, 'Séance'), h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Aucune séance en cours.'), h('button', { class: 'btn block', onClick: () => startWorkout({ name: 'Libre' }, { name: 'Séance libre', blocks: [] }) }, 'Démarrer une séance libre'))); }
    else if (key === 'history') el = viewWorkout(arg); else if (key === 'stats') el = viewStats(); else if (key === 'settings') el = viewSettings(); else el = viewHome();
  } catch (e) { el = h('div', { class: 'card err' }, 'Erreur : ' + e.message); console.error(e); }
  v.replaceChildren(el); scrollTo(0, 0);
}

// ----- accueil + historique -----
function viewHome() {
  const act = activeWorkout(), done = doneWorkouts(), wk0 = new Date(); wk0.setHours(0, 0, 0, 0); wk0.setDate(wk0.getDate() - ((wk0.getDay() + 6) % 7));
  const inWeek = done.filter(w => new Date(w.ended_at) >= wk0), month = done.filter(w => { const d = new Date(w.ended_at), n = new Date(); return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear(); });
  const vol = ws => Math.round(ws.reduce((a, w) => a + w.exercises.reduce((b, e) => b + e.sets.filter(s => s.done).reduce((c, s) => c + (s.weight || 0) * (s.reps || 0), 0), 0), 0));
  const root = h('div', {}, h('h1', {}, 'Bonjour 👋'));
  if (act) add(root, h('a', { class: 'card', href: '#/workout/' + act.id, style: 'display:block;text-decoration:none;color:inherit;border-color:var(--p)' }, h('b', {}, '▶ Reprendre : ' + act.title), h('div', { class: 'muted small' }, 'Séance en cours depuis ' + new Date(act.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))));
  add(root, h('div', { class: 'grid3' }, [['Cette semaine', inWeek.length], ['Ce mois', month.length], ['Volume mois (kg)', vol(month)]].map(([l, v]) => h('div', { class: 'card stat' }, h('b', {}, v), h('span', { class: 'muted small' }, l)))));
  add(root, planningCard());
  const prog = S.data.programs.filter(p => p.sessions.length);
  if (prog.length) add(root, h('div', { class: 'card' }, h('h2', {}, 'Lancer une séance'), prog.flatMap(p => p.sessions.map(s => h('div', { class: 'row', style: 'padding:6px 0' }, h('div', {}, h('b', {}, s.name), h('div', { class: 'muted small' }, p.name)), h('button', { class: 'btn sm', onClick: () => startWorkout(p, s) }, '▶'))))));
  else add(root, h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Crée ton premier programme pour démarrer.'), h('a', { class: 'btn block', href: '#/programs', style: 'display:grid;place-items:center' }, 'Programmes')));
  add(root, h('h2', { style: 'margin-top:16px' }, 'Historique'), done.length ? done.slice(0, 30).map(w => h('div', { class: 'item' }, h('a', { href: '#/history/' + w.id, style: 'flex:1;text-decoration:none;color:inherit' }, h('b', {}, w.title), h('div', { class: 'muted small' }, fmtDate(w.ended_at) + ' · ' + w.exercises.flatMap(e => e.sets).filter(s => s.done).length + ' séries · ' + Math.round((new Date(w.ended_at) - new Date(w.started_at)) / 60000) + ' min')),
    h('button', { class: 'ic', 'aria-label': 'Supprimer', onClick: async () => { if (await confirmBox('Supprimer cette séance de l\'historique ?', 'Supprimer', true)) { S.data.workouts = S.data.workouts.filter(x => x !== w); save(); route(); } } }, '🗑'))) : h('p', { class: 'muted' }, 'Aucune séance terminée.'));
  return root;
}

// ----- planning mensuel : séances faites (vert) et prévues (violet) -----
let calM = null;
const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const doneByDay = () => { const m = {}; for (const w of doneWorkouts()) (m[dayKey(w.ended_at)] = m[dayKey(w.ended_at)] || []).push(w); return m; };
function plannedFor(date, byDay) {   // séances prévues ce jour : ajoutées à la main + planning hebdo des programmes (à partir d'aujourd'hui)
  const key = dayKey(date), out = [];
  for (const pl of S.data.planned) if (pl.date === key) { const p = S.data.programs.find(x => x.id === pl.prog_id), s = p && p.sessions.find(x => x.id === pl.session_id); out.push({ id: pl.id, p, s, name: (s && s.name) || pl.name || 'Séance', adhoc: true }); }
  if (key >= dayKey(new Date())) { const dow = ((date.getDay() + 6) % 7) + 1; for (const p of S.data.programs) { const sid = p.schedule && p.schedule[dow], s = sid && p.sessions.find(x => x.id === sid); if (s && !(byDay[key] || []).some(w => w.title === s.name)) out.push({ p, s, name: s.name, adhoc: false }); } }
  return out;
}
function planningCard() {
  const now = new Date(); if (!calM) calM = { y: now.getFullYear(), m: now.getMonth() };
  const card = h('div', { class: 'card' });
  const draw = () => {
    const byDay = doneByDay(), first = new Date(calM.y, calM.m, 1), nDays = new Date(calM.y, calM.m + 1, 0).getDate(), lead = (first.getDay() + 6) % 7, today = dayKey(now), cells = [];
    let nDone = 0, nPlan = 0; for (let i = 0; i < lead; i++) cells.push(h('div', {}));
    for (let d = 1; d <= nDays; d++) {
      const date = new Date(calM.y, calM.m, d), key = dayKey(date), dn = byDay[key] || [], pl = plannedFor(date, byDay); nDone += dn.length; nPlan += pl.length;
      cells.push(h('button', { class: 'cal-d' + (key === today ? ' today' : ''), 'aria-label': `${d} ${MONTHS[calM.m]} : ${dn.length} faite(s), ${pl.length} prévue(s)`, onClick: () => dayModal(date, draw) }, h('span', {}, d), h('div', { class: 'cal-dots' }, dn.length ? h('i', { class: 'dn' }) : null, pl.length ? h('i', { class: 'pl' }) : null)));
    }
    const go = d => { const n = new Date(calM.y, calM.m + d, 1); calM = { y: n.getFullYear(), m: n.getMonth() }; draw(); };
    put(card, h('div', { class: 'row' }, h('button', { class: 'ic', 'aria-label': 'Mois précédent', onClick: () => go(-1) }, '‹'), h('b', { style: 'cursor:pointer', onClick: () => { calM = { y: now.getFullYear(), m: now.getMonth() }; draw(); } }, MONTHS[calM.m] + ' ' + calM.y), h('button', { class: 'ic', 'aria-label': 'Mois suivant', onClick: () => go(1) }, '›')),
      h('div', { class: 'cal' }, DAYS.map(x => h('span', { class: 'cal-h' }, x[0])), cells),
      h('div', { class: 'row small muted', style: 'margin-top:8px' }, h('span', {}, h('i', { class: 'dn dot-l' }), ` ${nDone} faite${nDone > 1 ? 's' : ''}   `, h('i', { class: 'pl dot-l' }), ` ${nPlan} prévue${nPlan > 1 ? 's' : ''}`), h('span', {}, 'Touche un jour')));
  };
  draw(); return card;
}
function dayModal(date, redraw) {
  const key = dayKey(date), box = h('div', {}); let m;
  const fill = () => {
    const byDay = doneByDay(), dn = byDay[key] || [], pl = plannedFor(date, byDay);
    put(box, dn.length ? h('div', {}, h('h3', {}, 'Faites'), dn.map(w => h('a', { class: 'item', href: '#/history/' + w.id, style: 'text-decoration:none;color:inherit', onClick: () => m.close() }, h('b', {}, '✓ ' + w.title), h('span', { class: 'muted small' }, w.program || '')))) : null,
      pl.length ? h('div', {}, h('h3', {}, 'Prévues'), pl.map(x => h('div', { class: 'row', style: 'margin-bottom:8px' }, h('div', { class: 'grow' }, h('b', {}, x.name), h('div', { class: 'muted small' }, (x.p ? x.p.name || 'Programme' : 'Programme supprimé') + (x.adhoc ? '' : ' · chaque semaine'))),
        x.s ? h('button', { class: 'btn sm', 'aria-label': 'Lancer ' + x.name, onClick: () => { if (!activeWorkout() && x.adhoc) { S.data.planned = S.data.planned.filter(z => z.id !== x.id); save(); } m.close(); startWorkout(x.p, x.s); } }, '▶') : null,
        x.adhoc ? h('button', { class: 'ic', 'aria-label': 'Retirer du planning', onClick: () => { S.data.planned = S.data.planned.filter(z => z.id !== x.id); save(); fill(); redraw(); } }, '✕') : null))) : null,
      !dn.length && !pl.length ? h('p', { class: 'muted' }, 'Rien ce jour-là.') : null,
      h('button', { class: 'btn ghost block', onClick: async () => { const r = await pickSession(); if (r) { S.data.planned.push({ id: uid(), date: key, prog_id: r.p.id, session_id: r.s.id, name: r.s.name }); save(); fill(); redraw(); } } }, '+ Planifier une séance'));
  };
  fill(); m = modal(date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), box);
}
function pickSession() {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v); } m.close(); }, all = S.data.programs.flatMap(p => p.sessions.map(s => ({ p, s })));
    const m = modal('Planifier une séance', h('div', {}, all.length ? all.map(x => h('button', { class: 'item', onClick: () => fin(x) }, h('div', {}, h('b', {}, x.s.name), h('div', { class: 'muted small' }, x.p.name || 'Programme')))) : h('p', { class: 'muted' }, 'Crée d\'abord un programme avec des séances.')), () => fin(null));
  });
}
// ----- statistiques : records + courbe par exercice + séances par semaine -----
function viewStats() {
  const done = doneWorkouts().slice().reverse(), byEx = new Map();
  for (const w of done) for (const e of w.exercises) { if (!e.ex_id || !countsForStats(w, e)) continue; const best = e.sets.filter(s => s.done && s.weight && s.reps).reduce((m, s) => (s.weight > m.w ? { w: s.weight, r: s.reps } : m), { w: 0, r: 0 }), e1 = Math.max(0, ...e.sets.filter(s => s.done && s.weight && s.reps).map(s => s.weight * (1 + s.reps / 30)));
    if (!best.w) continue; if (!byEx.has(e.ex_id)) byEx.set(e.ex_id, { name: e.name, pts: [], pr: 0, e1: 0 }); const o = byEx.get(e.ex_id); o.pts.push({ d: w.ended_at, w: best.w, r: best.r }); o.pr = Math.max(o.pr, best.w); o.e1 = Math.max(o.e1, e1); }
  const root = h('div', {}, h('h1', {}, 'Statistiques')), cv = h('canvas', { width: 700, height: 300, 'aria-label': 'Courbe' }), cv2 = h('canvas', { width: 700, height: 300, 'aria-label': 'Séances par semaine' });
  const weeks = []; for (let i = 7; i >= 0; i--) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - i * 7); const e = new Date(d); e.setDate(e.getDate() + 7); weeks.push({ l: d.getDate() + '/' + (d.getMonth() + 1), n: done.filter(w => new Date(w.ended_at) >= d && new Date(w.ended_at) < e).length }); }
  add(root, h('div', { class: 'card' }, h('h2', {}, 'Séances par semaine'), cv2));
  add(root, cardioStats('run', done), cardioStats('swim', done));
  const ids = [...byEx.keys()];
  if (!ids.length) add(root, h('div', { class: 'card muted' }, 'Les courbes et records apparaissent après tes premières séances avec charges (blocs comptés : voir Réglages › Courbe de charge).'));
  else {
    const sel = h('select', { onChange: () => draw(sel.value) }, ids.map(i => h('option', { value: i }, byEx.get(i).name)));
    add(root, h('div', { class: 'card' }, h('h2', {}, 'Progression de la charge max'), sel, h('div', { style: 'margin-top:10px' }, cv)),
      h('div', { class: 'card' }, h('h2', {}, 'Records'), ids.sort((a, b) => byEx.get(b).pr - byEx.get(a).pr).map(i => { const o = byEx.get(i); return h('div', { class: 'row', style: 'padding:6px 0;border-bottom:1px solid var(--line)' }, h('b', {}, o.name), h('span', {}, `${o.pr} kg · 1RM est. ${Math.round(o.e1)} kg`)); })));
    var draw = id => chart(cv, byEx.get(id).pts.map(p => ({ x: p.d, y: p.w })), 'kg'); setTimeout(() => draw(ids[0]), 0);
  }
  setTimeout(() => bars(cv2, weeks), 0); return root;
}
// ----- courbes course à pied / natation -----
function cardioStats(kind, done) {
  const run = kind === 'run', T = run ? RUN_TYPES : SWIM_STROKES, pts = [];
  for (const w of done) for (const e of w.exercises) if (e.metric === kind) for (const s of e.sets) if (s.done && (s.dur || s.dist)) pts.push({ d: w.ended_at, kind: s.kind, dur: s.dur, dist: s.dist, pace: s.pace || calcPace(kind, s.dur, s.dist), hr: s.hr, kcal: s.kcal });
  const card = h('div', { class: 'card' }, h('h2', {}, run ? '🏃 Course à pied' : '🏊 Natation'));
  if (!pts.length) return add(card, h('p', { class: 'muted' }, run ? 'La courbe apparaît après ta première course validée.' : 'La courbe apparaît après ta première séance de natation validée.'));
  const unitD = run ? 'km' : 'm', M = {
    pace: { label: 'Allure', get: p => p.pace, unit: run ? 'min/km' : 'min/100 m', fmt: v => fmtDur(Math.round(v)) },
    dist: { label: 'Distance', get: p => p.dist, unit: unitD }, dur: { label: 'Temps', get: p => p.dur, unit: 'min', fmt: v => fmtDur(Math.round(v)) },
    hr: { label: 'FC moyenne', get: p => p.hr, unit: 'bpm', fmt: v => Math.round(v) }, kcal: { label: 'Calories', get: p => p.kcal, unit: 'kcal', fmt: v => Math.round(v) } };
  let met = 'pace', ty = ''; const cv = h('canvas', { width: 700, height: 300, 'aria-label': run ? 'Courbe course' : 'Courbe natation' }), sum = h('div', { class: 'small muted', style: 'margin:8px 0' }), empty = h('p', { class: 'muted small' });
  const draw = () => {
    const sub = pts.filter(p => !ty || p.kind === ty), cur = sub.map(p => ({ x: p.d, y: M[met].get(p) })).filter(p => p.y);
    const dsum = sub.reduce((a, p) => a + (p.dist || 0), 0), best = Math.min(...sub.map(p => p.pace).filter(Boolean));
    sum.textContent = `${sub.length} sortie${sub.length > 1 ? 's' : ''} · ${Math.round(dsum * 10) / 10} ${unitD}` + (Number.isFinite(best) ? ` · meilleure allure ${fmtDur(best)} ${run ? '/km' : '/100 m'}` : '');
    cv.style.display = cur.length ? '' : 'none'; empty.textContent = cur.length ? '' : 'Pas de données « ' + M[met].label.toLowerCase() + ' » pour ce filtre.';
    if (cur.length) chart(cv, cur, M[met].unit, M[met].fmt || undefined);
  };
  add(card, h('div', { class: 'grid2' }, h('select', { 'aria-label': 'Mesure', onChange: e => { met = e.target.value; draw(); } }, Object.entries(M).map(([k, v]) => h('option', { value: k }, v.label))),
    h('select', { 'aria-label': 'Filtre', onChange: e => { ty = e.target.value; draw(); } }, h('option', { value: '' }, run ? 'Tous les types' : 'Toutes les nages'), Object.entries(T).map(([k, l]) => h('option', { value: k }, l)))), sum, cv, empty, run || true ? h('p', { class: 'small muted' }, 'Allure : plus la courbe descend, plus tu vas vite.') : null);
  setTimeout(draw, 0); return card;
}
function chart(cv, pts, unit, fmt = v => Math.round(v * 100) / 100) {
  const c = cv.getContext('2d'), W = cv.width, H = cv.height; c.clearRect(0, 0, W, H); if (!pts.length) return;
  const ys = pts.map(p => p.y), lo = Math.min(...ys), hi = Math.max(...ys), pad = 40, sp = (hi - lo) || 1, X = i => pad + (pts.length === 1 ? (W - 2 * pad) / 2 : i * (W - 2 * pad) / (pts.length - 1)), Y = v => H - pad - ((v - lo) / sp) * (H - 2 * pad);
  c.strokeStyle = '#2a3566'; c.fillStyle = '#9aa5d1'; c.font = '20px sans-serif'; c.beginPath(); c.moveTo(pad, 10); c.lineTo(pad, H - pad); c.lineTo(W - 10, H - pad); c.stroke();
  c.fillText(fmt(hi) + ' ' + unit, 4, 22); c.fillText(fmt(lo) + '', 4, H - pad + 4); c.strokeStyle = '#a29bfe'; c.lineWidth = 3; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(i), Y(p.y)) : c.moveTo(X(i), Y(p.y))); c.stroke(); c.fillStyle = '#a29bfe'; pts.forEach((p, i) => { c.beginPath(); c.arc(X(i), Y(p.y), 5, 0, 7); c.fill(); });
  c.fillStyle = '#9aa5d1'; c.fillText(fmtDate(pts[0].x), pad, H - 10); const l = fmtDate(pts[pts.length - 1].x); c.fillText(l, W - 10 - c.measureText(l).width, H - 10);
}
function bars(cv, ws) { const c = cv.getContext('2d'), W = cv.width, H = cv.height, pad = 40, mx = Math.max(1, ...ws.map(w => w.n)), bw = (W - 2 * pad) / ws.length; c.clearRect(0, 0, W, H); c.font = '20px sans-serif';
  ws.forEach((w, i) => { const hh = (w.n / mx) * (H - 2 * pad), x = pad + i * bw + 8; c.fillStyle = '#6c5ce7'; c.fillRect(x, H - pad - hh, bw - 16, hh); c.fillStyle = '#9aa5d1'; c.fillText(w.l, x, H - 12); if (w.n) c.fillText(w.n, x + 4, H - pad - hh - 6); }); }

// ----- réglages : phrase secrète, export / import, GitHub -----
function download(name, text) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); document.body.append(a); a.click(); a.remove(); }
async function currentFile() { await saveNow(); return readLocal(); }
function statsFilterCard() {
  const st = S.data.settings, types = Object.entries(BT).filter(([k]) => !STAT_OFF.includes(k));
  return h('div', { class: 'card' }, h('h2', {}, 'Courbe de charge'), h('p', { class: 'muted small' }, 'Choisis les blocs pris en compte dans la courbe de charge et les records (ex. : garder le bloc principal, exclure l\'échauffement et le back off). Tu peux aussi exclure un bloc précis depuis l\'éditeur de séance.'),
    types.map(([k, v]) => h('label', { class: 'row', style: 'min-height:44px' }, h('span', {}, v.icon + ' ' + v.label), h('input', { type: 'checkbox', style: 'width:28px;min-height:28px', checked: statTypes().includes(k), onChange: e => { const cur = new Set(statTypes()); e.target.checked ? cur.add(k) : cur.delete(k); st.stat_types = [...cur]; save(); } }))),
    h('label', { class: 'f', style: 'margin-top:8px' }, h('span', {}, 'Exclure les blocs dont le nom contient (séparés par des virgules)'), h('input', { value: st.stat_exclude || '', placeholder: 'back off, backoff', onChange: e => { st.stat_exclude = e.target.value.trim(); save(); } })));
}
function exercisesCard() {
  const card = h('div', { class: 'card' }), draw = () => {
    const mine = S.data.exercises.slice().sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    put(card, h('h2', {}, 'Mes exercices'), h('p', { class: 'muted small' }, 'Les exercices que tu as créés. Modifier le nom met à jour programmes, WOD et historique.'),
      mine.length ? mine.map(e => h('div', { class: 'row', style: 'margin-bottom:8px' }, h('div', { class: 'grow' }, h('b', {}, e.name), h('div', { class: 'muted small' }, [KINDS[e.kind || ''] !== KINDS[''] && KINDS[e.kind || ''], MUSCLES[e.muscle], EQUIP[e.equip]].filter(Boolean).join(' · '))),
        h('button', { class: 'ic', 'aria-label': 'Modifier ' + e.name, onClick: () => exerciseForm(e).then(r => r && draw()) }, '✎'),
        h('button', { class: 'ic', 'aria-label': 'Supprimer ' + e.name, onClick: async () => { if (await confirmBox(`Supprimer « ${e.name} » de ta liste ? Les séances déjà enregistrées sont conservées.`, 'Supprimer', true)) { S.data.exercises = S.data.exercises.filter(x => x !== e); save(); draw(); } } }, '🗑'))) : h('p', { class: 'muted small' }, 'Aucun exercice personnalisé pour l\'instant.'));
  };
  draw(); return card;
}
function viewSettings() {
  const gh = GH.cfg() || { repo: '', branch: 'main', path: 'data.enc.json', token: '' }, out = h('p', { class: 'small muted', role: 'status' }, LS.get('lt_dirty') ? 'Modifications locales non exportées dans le dépôt.' : 'Données synchronisées avec le dernier export.');
  const say = (t, c = '') => { out.textContent = t; out.className = 'small ' + c; };
  const ghIn = (k, label, ph, type = 'text') => h('label', { class: 'f' }, h('span', {}, label), h('input', { type, value: gh[k] || '', placeholder: ph, autocomplete: 'off', onChange: e => { gh[k] = e.target.value.trim(); LS.set('lt_gh', JSON.stringify(gh)); } }));
  const exportBtn = h('button', { class: 'btn block', onClick: async () => { download('data.enc.json', JSON.stringify(await currentFile(), null, 1)); LS.set('lt_dirty', null); say('Fichier data.enc.json téléchargé : remplace celui du dépôt puis commit + push.', 'up'); } }, '⬇ Exporter data.enc.json (à commiter)');
  const fin = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none', onChange: async e => { const f = e.target.files[0]; if (!f) return; try { await applyRemote(JSON.parse(await f.text())); } catch (x) { say('Import impossible : ' + x.message, 'err'); } e.target.value = ''; } });
  async function applyRemote(file) {
    let ctx = S.ctx, data;
    if (file.salt !== S.ctx.salt) { const pass = prompt('Ce fichier utilise une autre phrase secrète. Saisis-la :'); if (!pass) return; const o = await Vault.open(pass, file).catch(() => null); if (!o) return say('Phrase secrète incorrecte.', 'err'); ctx = o.ctx; data = o.data; } else data = await Vault.decrypt(ctx, file).catch(() => null);
    if (!data) return say('Fichier illisible ou altéré.', 'err');
    if (!await confirmBox(`Remplacer les données de cet appareil par celles du fichier (${data.workouts.length} séance(s), ${data.programs.length} programme(s)) ?`, 'Remplacer', true)) return;
    S.ctx = ctx; S.data = data; await saveNow(); LS.set('lt_dirty', null); if (LS.get('lt_key')) LS.set('lt_key', JSON.stringify(await Vault.exportKey(ctx))); say('Données importées.', 'up'); route();
  }
  const need = () => { const c = GH.cfg(); if (!c || !c.repo || !c.token) { say('Renseigne le dépôt (utilisateur/nom) et le jeton.', 'warn'); return null; } return c; };
  const pushBtn = h('button', { class: 'btn block', onClick: async () => { const c = need(); if (!c) return; say('Envoi…'); try { await GH.push(c, await currentFile()); LS.set('lt_dirty', null); say('Poussé dans le dépôt ✓ (commit créé).', 'up'); } catch (e) { say(e.message, 'err'); } } }, '⬆ Pousser vers GitHub');
  const pullBtn = h('button', { class: 'btn ghost block', onClick: async () => { const c = need(); if (!c) return; say('Lecture…'); try { const f = await GH.pull(c); if (!f) return say('Aucun fichier dans le dépôt.', 'warn'); await applyRemote(f); } catch (e) { say(e.message, 'err'); } } }, '⬇ Récupérer depuis GitHub');
  return h('div', {}, h('h1', {}, 'Réglages'),
    h('div', { class: 'card' }, h('h2', {}, 'Données'), h('p', { class: 'muted small' }, `${S.data.workouts.length} séance(s) · ${S.data.programs.length} programme(s) · ${S.data.wods.length} WOD. Tout est chiffré sur cet appareil (localStorage) et dans data.enc.json.`),
      h('label', { class: 'f' }, h('span', {}, 'Repos par défaut (secondes)'), h('input', { inputmode: 'numeric', value: S.data.settings.rest, onChange: e => { S.data.settings.rest = Math.max(0, Math.min(1800, +e.target.value || 90)); save(); } })), out, exportBtn, h('div', { style: 'height:8px' }), h('button', { class: 'btn ghost block', onClick: () => fin.click() }, '⬆ Importer un data.enc.json'), fin),
    statsFilterCard(), exercisesCard(),
    h('div', { class: 'card' }, h('h2', {}, 'Synchronisation GitHub (facultatif)'), h('p', { class: 'muted small' }, 'Pousse/récupère le fichier chiffré directement dans ton dépôt. Crée un jeton « fine-grained » limité à CE dépôt, permission Contents : lecture et écriture. Le jeton reste sur cet appareil.'),
      ghIn('repo', 'Dépôt', 'utilisateur/lifttrack'), ghIn('branch', 'Branche', 'main'), ghIn('path', 'Chemin du fichier', 'data.enc.json'), ghIn('token', 'Jeton GitHub', 'github_pat_…', 'password'), pushBtn, h('div', { style: 'height:8px' }), pullBtn),
    h('div', { class: 'card' }, h('h2', {}, 'Sécurité'), h('button', { class: 'btn ghost block', onClick: () => { const a = prompt('Nouvelle phrase secrète (8 caractères min.)'); if (!a || a.length < 8) return a && toast('Trop courte'); Vault.create(a).then(async c => { S.ctx = c; if (LS.get('lt_key')) LS.set('lt_key', JSON.stringify(await Vault.exportKey(c))); await saveNow(); say('Phrase secrète changée : exporte et commite le nouveau fichier.', 'up'); }); } }, 'Changer la phrase secrète'),
      h('div', { style: 'height:8px' }), h('button', { class: 'btn ghost block', onClick: () => { LS.set('lt_key', null); location.reload(); } }, '🔒 Verrouiller (oublier la clé sur cet appareil)'),
      h('div', { style: 'height:8px' }), h('button', { class: 'btn danger block', onClick: async () => { if (await confirmBox('Effacer toutes les données de CET appareil ? (le fichier du dépôt n\'est pas touché)', 'Effacer', true)) { ['lt_blob', 'lt_key', 'lt_dirty'].forEach(k => LS.set(k, null)); location.reload(); } } }, 'Effacer les données de cet appareil')));
}
boot();
