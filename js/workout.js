// ===== Exécution d'une séance : blocs, séries, repos, WOD chronométrés =====
let rest = null, restIv = null, runners = new Map(), wk = null;
const activeWorkout = () => S.data.workouts.find(w => w.status === 'in_progress');
const doneWorkouts = () => S.data.workouts.filter(w => w.status === 'completed').sort((a, b) => b.ended_at.localeCompare(a.ended_at));
function lastPerf(exId, bname) {   // dernière perf : d'abord dans un bloc de même nom (ex. « Back off »), sinon hors échauffement
  const ok = x => x.ex_id === exId && x.sets.some(s => s.done && s.weight != null), blk = (w, x) => (w.blocks.find(k => k.id === x.block_id) || {}), done = e => e.sets.filter(s => s.done);
  if (bname) for (const w of doneWorkouts()) { const e = w.exercises.find(x => ok(x) && blk(w, x).name === bname); if (e) return done(e); }
  for (const w of doneWorkouts()) { const e = w.exercises.find(x => ok(x) && blk(w, x).type !== 'warmup'); if (e) return done(e); } return null;
}

function startWorkout(program, session) {
  const act = activeWorkout();
  if (act) { confirmBox(`Une séance est déjà en cours (« ${act.title} »). La reprendre ?`, 'Reprendre').then(ok => { if (ok) location.hash = '#/workout/' + act.id; }); return; }
  const blocks = clone(session.blocks), w = { id: uid(), title: session.name || 'Séance', program: program.name || '', started_at: nowIso(), ended_at: null, status: 'in_progress', blocks, exercises: [], wod: {}, results: {}, notes: '' };
  for (const b of blocks) for (const it of b.items) {
    applyKind(b, it);
    if (it.metric === 'run' || it.metric === 'swim') { w.exercises.push({ id: uid(), ex_id: it.ex_id, name: it.name, block_id: b.id, item_id: it.id, metric: it.metric, rest: null, sets: [newSet(it)] }); continue; }
    const n = b.type === 'wod' ? 1 : BT[b.type].rounds ? b.rounds : it.sets, prev = b.type === 'strength' && it.metric === 'reps' && it.ex_id ? lastPerf(it.ex_id, b.name) : null, sets = [];
    for (let k = 0; k < n; k++) { const p = prev && prev[Math.min(k, prev.length - 1)]; sets.push({ weight: p ? p.weight : it.weight, reps: p ? p.reps : it.reps, dur: it.dur, dist: it.dist, done: false }); }
    w.exercises.push({ id: uid(), ex_id: it.ex_id, name: it.name, block_id: b.id, item_id: it.id, metric: it.metric, rest: it.rest, sets });
  }
  S.data.workouts.push(w); save(); location.hash = '#/workout/' + w.id;
}
// Une « série » de course / natation = toute la sortie : type ou nage, temps, distance (km ou m), allure, FC moyenne, calories
function newSet(it) {
  if (it.metric === 'run' || it.metric === 'swim') return { kind: it.kind || defKind(it.metric), dur: it.dur ?? null, dist: it.dist ?? null, pace: calcPace(it.metric, it.dur, it.dist), hr: null, kcal: null, done: false };
  return { weight: null, reps: 10, done: false };
}
function startRest(sec, label = 'Repos') {
  if (!sec) return; prime(); rest = { end: Date.now() + sec * 1000, total: sec, label }; clearInterval(restIv); restIv = setInterval(tickRest, 250); tickRest();
}
function tickRest() {
  let bar = $('#restbar');
  if (!rest) { bar && bar.remove(); clearInterval(restIv); return; }
  const left = rest.end - Date.now();
  if (left <= 0) { alertEnd(2, 990); toast(rest.label + ' terminé'); rest = null; return tickRest(); }
  if (!bar) { bar = h('div', { class: 'rest', id: 'restbar', role: 'timer' }, h('span', { id: 'restlbl' }), h('b', { id: 'restt', class: 'grow' }), h('button', { class: 'btn ghost sm', onClick: () => { rest.end += 15000; rest.total += 15 } }, '+15 s'), h('button', { class: 'btn ghost sm', onClick: () => { rest = null; tickRest(); } }, 'Passer')); document.body.append(bar); }
  $('#restlbl').textContent = rest.label; $('#restt').textContent = clock(left);
  const s = Math.ceil(left / 1000); if (s <= 3 && rest.last !== s) { rest.last = s; beep(1, 660); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { rest && tickRest(); } });

function viewWorkout(id) {
  const w = S.data.workouts.find(x => x.id === id); if (!w) return h('p', {}, 'Séance introuvable.');
  wk = w; const live = w.status === 'in_progress', root = h('div', {}), holder = h('div', {}), elapsed = h('b', {});
  const exsOf = b => w.exercises.filter(e => e.block_id === b.id);
  const blockDone = b => b.type === 'wod' ? !!w.results[b.id] : exsOf(b).length > 0 && exsOf(b).every(e => e.sets.every(s => s.done));
  const t0 = new Date(w.started_at).getTime(), tick = () => { elapsed.textContent = up((live ? Date.now() : new Date(w.ended_at).getTime()) - t0); };
  const iv = setInterval(() => { if (!document.body.contains(root)) { clearInterval(iv); return; } tick(); }, 1000); tick();
  const stats = h('span', { class: 'muted small' }), setStats = () => { const all = w.exercises.flatMap(e => e.sets), d = all.filter(s => s.done); stats.textContent = `${d.length}/${all.length} séries · ${Math.round(d.reduce((a, s) => a + (s.weight || 0) * (s.reps || 0), 0))} kg`; };

  function setRow(e, s, k, b, it) {
    const pi = { class: 'ck' + (s.done ? ' on' : ''), 'aria-pressed': String(!!s.done), 'aria-label': 'Valider la série', onClick: () => toggle(e, s, k, b) };
    const inp = (val, ph, label, on, mode = 'decimal') => h('input', { type: 'text', inputmode: mode, value: val ?? '', placeholder: ph, 'aria-label': label, onChange: ev => { const v = on(ev.target.value); if (v === undefined) { toast('Valeur invalide'); return; } save(); setStats(); } });
    if (e.metric === 'time') return h('div', { class: 'srow t' }, h('span', { class: 'n' }, k + 1), inp(s.dur != null ? fmtDur(s.dur) : '', 'm:ss', 'Durée', t => { const v = parseDur(t); if (v !== undefined) s.dur = v; return v; }, 'text'), h('button', pi, '✓'));
    if (e.metric === 'distance') return h('div', { class: 'srow t' }, h('span', { class: 'n' }, k + 1), inp(s.dist, 'm', 'Distance (m)', t => { const v = parseNum(t); if (v !== undefined) s.dist = v; return v; }), h('button', pi, '✓'));
    return h('div', { class: 'srow' }, h('span', { class: 'n' }, k + 1), inp(s.weight, 'PDC', 'Charge (kg)', t => { const v = parseNum(t); if (v !== undefined) s.weight = v; return v; }), inp(s.reps, 'reps', 'Répétitions', t => { const v = parseNum(t); if (v !== undefined) s.reps = v == null ? null : Math.round(v); return v; }, 'numeric'), h('button', pi, '✓'));
  }
  function toggle(e, s, k, b) {
    s.done = !s.done; save();
    if (s.done && live) {
      let r = 0; const exs = exsOf(b);
      if (BT[b.type].rounds && b.type !== 'wod') r = exs[exs.length - 1] === e ? b.rest_round : 0; else r = e.rest ?? (b.type === 'strength' ? S.data.settings.rest : 0);
      if (r) startRest(r);
    } draw();
  }
  function cardioCard(e, b) {
    const s = e.sets[0], run = e.metric === 'run', T = run ? RUN_TYPES : SWIM_STROKES, unit = run ? '/km' : '/100 m'; let paceIn;
    const fld = (label, val, ph, parse, set, mode = 'decimal') => h('label', {}, h('span', {}, label), h('input', { type: 'text', inputmode: mode, value: val ?? '', placeholder: ph, 'aria-label': label, onChange: ev => {
      const v = parse(ev.target.value); if (v === undefined) { toast('Valeur invalide'); ev.target.value = val ?? ''; return; } set(v); autoPace(); save(); setStats(); } }));
    const autoPace = () => { if (!s.paceManual) { s.pace = calcPace(e.metric, s.dur, s.dist); paceIn.value = s.pace ? fmtDur(s.pace) : ''; } };
    const paceF = h('label', {}, h('span', {}, 'Allure moy. (min' + unit + ')'), paceIn = h('input', { type: 'text', inputmode: 'text', value: s.pace ? fmtDur(s.pace) : '', placeholder: 'auto', 'aria-label': 'Allure moyenne', onChange: ev => {
      const t = ev.target.value.trim(); if (!t) { s.paceManual = false; autoPace(); save(); return; } const v = parseDur(t); if (v === undefined || v === null) { toast('Valeur invalide'); paceIn.value = s.pace ? fmtDur(s.pace) : ''; return; } s.pace = v; s.paceManual = true; save(); } }));
    const int = t => { const v = parseNum(t); return v == null ? v : Math.round(v); };
    return h('div', { class: 'card' }, h('div', { class: 'row' }, h('b', {}, (run ? '🏃 ' : '🏊 ') + e.name), s.done ? h('span', { class: 'up' }, '✓') : null),
      h('div', { class: 'fields', style: 'grid-template-columns:1fr 1fr' }, h('label', { style: 'grid-column:1/-1' }, h('span', {}, run ? 'Type de course' : 'Nage'), h('select', { 'aria-label': run ? 'Type de course' : 'Nage', onChange: ev => { s.kind = ev.target.value; save(); } }, Object.entries(T).map(([v, l]) => h('option', { value: v, selected: (s.kind || defKind(e.metric)) === v }, l)))),
        fld('Temps (min ou mm:ss)', s.dur != null ? fmtDur(s.dur) : '', '45:00', parseMin, v => { s.dur = v; }, 'text'), fld(run ? 'Distance (km)' : 'Distance (m)', s.dist, run ? '8,5' : '1500', parseNum, v => { s.dist = v; }), paceF,
        fld('FC moyenne (bpm)', s.hr, '145', int, v => { s.hr = v; }, 'numeric'), fld('Calories (kcal)', s.kcal, '520', int, v => { s.kcal = v; }, 'numeric')),
      h('button', { class: 'btn block' + (s.done ? ' ghost' : ''), style: 'margin-top:10px', 'aria-pressed': String(!!s.done), onClick: () => { s.done = !s.done; save(); draw(); } }, s.done ? '✓ Enregistrée (toucher pour rouvrir)' : 'Valider la séance'));
  }
  function exCard(e, b) {
    if (e.metric === 'run' || e.metric === 'swim') return cardioCard(e, b);
    const it = b.items.find(i => i.id === e.item_id) || {}, prev = b.type === 'strength' && e.ex_id ? lastPerf(e.ex_id, b.name) : null;
    return h('div', { class: 'card' }, h('div', { class: 'row' }, h('b', {}, e.name), it.reps_max || it.rpe ? h('span', { class: 'muted small' }, [it.reps_max && `${it.reps}–${it.reps_max} reps`, it.rpe && 'RPE ' + it.rpe].filter(Boolean).join(' · ')) : null),
      prev ? h('div', { class: 'muted small' }, 'Dernière fois : ' + prev.map(s => `${s.weight ?? 'PDC'}×${s.reps}`).join(', ')) : null, it.target_note ? h('div', { class: 'muted small' }, it.target_note) : null,
      h('div', { class: 'sets', style: 'margin-top:8px' }, e.sets.map((s, k) => setRow(e, s, k, b, it))),
      h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn ghost sm', onClick: () => { const l = e.sets[e.sets.length - 1]; e.sets.push({ weight: l && l.weight, reps: l && l.reps, dur: l && l.dur, dist: l && l.dist, done: false }); save(); draw(); } }, '+ Série'), e.sets.length > 1 ? h('button', { class: 'btn ghost sm', onClick: () => { e.sets.pop(); save(); draw(); } }, '− Série') : null));
  }
  function roundsView(b) {
    const exs = exsOf(b), n = Math.max(...exs.map(e => e.sets.length), 1), out = [];
    for (let r = 0; r < n; r++) { const full = exs.every(e => !e.sets[r] || e.sets[r].done);
      out.push(h('div', { class: 'card', style: full ? 'opacity:.7' : '' }, h('div', { class: 'row' }, h('b', {}, `Tour ${r + 1} / ${n}`), full ? h('span', { class: 'up' }, '✓') : null), exs.map(e => e.sets[r] ? h('div', { style: 'margin-top:8px' }, h('div', { style: 'font-weight:600;margin-bottom:4px' }, e.name), setRow(e, e.sets[r], r, b, {})) : null))); }
    return out;
  }
  function wodView(b) { let rn = runners.get(w.id + b.id); if (!rn) { rn = wodRunner(w, b, () => { save(); draw(); }); runners.set(w.id + b.id, rn); } return rn.el; }
  function draw() {
    const cur = w.blocks.findIndex(b => !blockDone(b));
    put(holder, h('div', { class: 'dots' }, w.blocks.map((b, i) => h('button', { class: 'dot' + (i === cur ? ' cur' : ''), style: `--bc:${BT[b.type].color}`, 'aria-label': `Bloc ${i + 1} ${b.name}`, onClick: () => { const el = document.getElementById('b' + b.id); el && el.scrollIntoView({ behavior: 'smooth' }); } }, BT[b.type].icon))),
      w.blocks.map((b, i) => h('div', { id: 'b' + b.id, class: 'block', style: `--bc:${BT[b.type].color}` }, h('div', { class: 'row', style: 'margin-bottom:8px' }, h('b', {}, `Bloc ${i + 1} – ${BT[b.type].icon} ${b.name}`), h('span', { class: blockDone(b) ? 'up small' : 'muted small' }, blockDone(b) ? '✓ terminé' : describeBlock(b))), b.desc ? h('p', { class: 'muted small' }, b.desc) : null,
        b.type === 'wod' ? wodView(b) : BT[b.type].rounds ? roundsView(b) : exsOf(b).map(e => exCard(e, b)))));
    setStats();
  }
  async function finish() {
    const running = [...runners.entries()].some(([k, r]) => k.startsWith(w.id) && r.running());
    if (!await confirmBox(running ? 'Un WOD est encore en cours. Terminer quand même la séance ?' : `Terminer « ${w.title} » ?`, 'Terminer')) return;
    runners.forEach((r, k) => { if (k.startsWith(w.id)) r.destroy(); }); w.status = 'completed'; w.ended_at = nowIso(); rest = null; tickRest(); save(); location.hash = '#/history/' + w.id;
  }
  add(root, h('div', { class: 'row' }, h('a', { class: 'ic', href: '#/home', 'aria-label': 'Retour (la séance reste en cours)', style: 'display:grid;place-items:center;text-decoration:none;color:inherit' }, '←'), h('h1', { style: 'margin:0;font-size:1.2rem' }, w.title), live ? h('button', { class: 'btn sm', onClick: finish }, 'Terminer') : h('button', { class: 'btn sm', onClick: () => shareWorkout(w) }, '📤 Partager')),
    h('div', { class: 'row', style: 'margin:8px 0' }, elapsed, stats), holder);
  if (!w.blocks.length) add(root, h('div', { class: 'card muted' }, 'Séance libre : ajoute un exercice.'));
  if (live) add(root, h('div', { class: 'sticky' }, h('button', { class: 'btn ghost', onClick: async () => { const ex = await pickExercise(); if (!ex) return; let b = w.blocks.find(x => x.id === 'free'); if (!b) { b = { id: 'free', type: 'strength', name: 'Exercices ajoutés', desc: '', items: [] }; w.blocks.push(b); }
    const it = newItem(ex, b); b.items.push(it); w.exercises.push({ id: uid(), ex_id: ex.id, name: ex.name, block_id: 'free', item_id: it.id, metric: it.metric === 'run' || it.metric === 'swim' ? it.metric : 'reps', rest: null, sets: [newSet(it)] }); save(); draw(); } }, '+ Exercice')));
  draw();
  try { navigator.wakeLock && live && navigator.wakeLock.request('screen').catch(() => {}); } catch {}
  return root;
}

// ----- WOD : un écran par format ; le temps vient de Date.now() (fiable après mise en veille) -----
function wodRunner(w, b, changed) {
  const cfg = b.wod, f = cfg.format, items = b.items, st = w.wod[b.id] = w.wod[b.id] || { status: 'idle', base: 0, runStart: null, rounds: 0, done: 0 };
  if (w.results[b.id] && st.status !== 'final') st.status = 'final';
  const elapsed = () => st.base + (st.status === 'running' ? Date.now() - st.runStart : 0);
  const ph = f === 'tabata' ? WL.tabata(cfg, items) : null, total = f === 'amrap' || f === 'emom' ? WL.total(cfg) : f === 'tabata' ? WL.phTotal(ph) : null, capMs = cfg.cap ? cfg.cap * 60000 : null;
  let last = { i: -1, s: -1 }, iv = null;
  const big = h('div', { class: 'wod-big', role: 'timer' }), sub = h('div', { class: 'wod-sub' }), body = h('div', {}), ctl = h('div', { class: 'wod-ctl' });
  const el = h('div', { class: 'wodrun' }, h('div', { class: 'muted small' }, describeBlock(b)), big, sub, body, ctl);
  const lines = list => h('div', { class: 'wod-ex' }, list.map(i => h('div', {}, (i.metric === 'reps' ? (i.reps || '') + ' × ' : '') + i.name + (i.metric === 'time' ? ' ' + fmtDur(i.dur) : '') + (i.metric === 'distance' ? ' ' + i.dist + ' m' : '') + (i.weight != null ? ` (${i.weight} kg)` : ''))));
  const btn = (t, fn, c = '') => h('button', { class: 'btn ' + c, onClick: fn }, t);
  const stepper = (label, get, set) => { const out = h('b', { style: 'font-size:1.8rem;min-width:3ch;display:inline-block' }, String(get())); return h('div', { class: 'row', style: 'justify-content:center;gap:14px;margin:10px 0' }, h('span', { class: 'muted' }, label), btn('−', () => { set(Math.max(0, get() - 1)); out.textContent = get(); }, 'ghost sm'), out, btn('+', () => { set(get() + 1); out.textContent = get(); }, 'sm')); };
  function begin() { Object.assign(st, { status: 'running', base: 0, runStart: Date.now(), rounds: 0, done: 0 }); last = { i: -1, s: -1 }; prime(); alertEnd(1, 990); save(); render(); }
  function pauseToggle() { prime(); if (st.status === 'running') { st.base = elapsed(); st.runStart = null; st.status = 'paused'; } else { st.runStart = Date.now(); st.status = 'running'; } save(); render(); }
  function end(capped) { st.base = Math.min(elapsed(), total || elapsed()); st.runStart = null; st.capped = !!capped; alertEnd(3, 990); if (['amrap', 'custom'].includes(f) || (capped && !['emom', 'tabata'].includes(f))) { st.status = 'awaiting'; save(); render(); } else finalize({}); }
  function finalize(inp) {
    const secs = Math.round(st.base / 1000), r = { format: f, time: secs, rounds: st.rounds, extra: inp.extra || 0, doneItems: st.done, capped: !!st.capped, left: inp.left || 0, text: inp.text || '' };
    if (f === 'amrap') r.time = cfg.minutes * 60; if (f === 'chipper' && !st.capped) r.doneItems = items.length; r.score = WL.score(r);
    w.results[b.id] = r; st.status = 'final'; applyResult(w, b, r); changed();
  }
  function render() {
    ctl.replaceChildren(); put(body, ); const s = st.status;
    if (s === 'idle') { big.textContent = f === 'amrap' ? clock(total) : f === 'emom' ? clock(cfg.interval * 1000) : f === 'tabata' ? clock(cfg.work * 1000) : '0:00'; sub.textContent = f === 'amrap' ? 'Un maximum de tours' : f === 'emom' ? WL.emom(cfg, items, 0).n + ' intervalles' : f === 'tabata' ? `${cfg.cycles} cycles` : (cfg.rounds > 1 ? cfg.rounds + ' tours' : 'Le plus vite possible');
      add(body, lines(items)); if (cfg.text) add(body, h('p', { class: 'muted small' }, cfg.text)); ctl.append(btn('▶ Démarrer', begin, 'big')); }
    else if (s === 'running' || s === 'paused') {
      ctl.append(btn(s === 'running' ? 'Pause' : '▶ Reprendre', pauseToggle, 'ghost'));
      if (f === 'amrap') ctl.append(btn(`+1 tour (${st.rounds})`, () => { st.rounds++; save(); beep(1, 700); vibrate(60); render(); }, 'big'), btn('Arrêter', () => end(), 'ghost sm'));
      else if (f === 'for_time' || f === 'rounds_for_time') { const n = cfg.rounds || 1; if (n > 1) ctl.append(btn(`Tour terminé (${st.rounds}/${n})`, () => { st.rounds++; save(); beep(1, 700); if (st.rounds >= n) end(); else render(); }, 'big')); ctl.append(btn('🏁 Terminé', () => { if (n > 1) st.rounds = n; end(); }, n > 1 ? 'ghost sm' : 'big')); }
      else if (f === 'chipper') { add(body, h('div', {}, items.map((it, i) => h('button', { class: 'item', style: (i < st.done ? 'opacity:.5;text-decoration:line-through' : i === st.done ? 'border-color:var(--p)' : ''), onClick: () => { st.done = i < st.done ? i : i + 1; save(); if (st.done >= items.length) end(); else render(); } }, h('span', {}, i < st.done ? '✓' : String(i + 1)), h('b', { class: 'grow' }, (it.reps ? it.reps + ' × ' : '') + it.name))))); ctl.append(btn('Arrêter', () => end(), 'ghost sm')); }
      else if (f === 'emom' || f === 'tabata') ctl.append(btn('Arrêter', () => end(), 'ghost sm')); else ctl.append(btn('Terminer', () => end(), 'big'));
      tick();
    } else if (s === 'awaiting') {
      big.textContent = up(st.base); const inp = { extra: 0, left: 0, text: '' };
      if (f === 'amrap') add(body, h('p', {}, `${st.rounds} tour(s) complet(s). Reps dans le tour en cours ?`), stepper('Reps en plus', () => inp.extra, v => { inp.extra = v; }));
      else if (f === 'custom') add(body, h('input', { placeholder: 'Score (tours, reps, kg…)', onInput: e => { inp.text = e.target.value; } }));
      else add(body, h('p', {}, 'Time cap atteint. Reps restantes ?'), stepper('Reps restantes', () => inp.left, v => { inp.left = v; }));
      ctl.append(btn('Valider le résultat', () => finalize(inp), 'big'));
    } else { const r = w.results[b.id] || {}; big.textContent = r.time != null && f !== 'amrap' ? up(r.time * 1000) : '✓'; sub.textContent = r.score || 'Terminé'; ctl.append(btn('Recommencer', () => { delete w.results[b.id]; Object.assign(st, { status: 'idle', base: 0, runStart: null, rounds: 0, done: 0 }); save(); changed(); }, 'ghost sm')); }
  }
  function tick() {
    if (st.status !== 'running' && st.status !== 'paused') return; const ms = elapsed(); let idx = -1, sl = null;
    if (f === 'amrap') { const rem = Math.max(0, total - ms); big.textContent = clock(rem); sub.textContent = st.rounds + ' tour' + (st.rounds > 1 ? 's' : ''); sl = Math.ceil(rem / 1000); if (ms >= total && st.status === 'running') return end(); }
    else if (f === 'emom') { const e = WL.emom(cfg, items, ms); big.textContent = clock(e.remaining); sub.textContent = `Intervalle ${e.idx + 1} / ${e.n}`; idx = e.idx; sl = Math.ceil(e.remaining / 1000); put(body, lines(e.list)); if (e.done && st.status === 'running') return end(); }
    else if (f === 'tabata') { const t = WL.phase(ph, ms); if (t.done && st.status === 'running') return end(); const p = t.p || { t: 'rest' }; big.textContent = clock(t.rem); idx = t.i; sl = Math.ceil(t.rem / 1000); el.dataset.p = p.t;
      sub.textContent = p.t === 'work' ? `EFFORT · cycle ${p.c + 1}/${cfg.cycles}${cfg.rounds > 1 ? ' · tour ' + (p.r + 1) + '/' + cfg.rounds : ''}` : p.t === 'rest' ? 'RÉCUP' : 'REPOS ENTRE LES TOURS'; put(body, lines(p.item ? [p.item] : items)); }
    else { big.textContent = up(ms); sub.textContent = [cfg.rounds > 1 && f !== 'chipper' ? `Tour ${Math.min(st.rounds + 1, cfg.rounds)}/${cfg.rounds}` : '', capMs ? 'cap ' + clock(capMs - ms) : '', cfg.target ? 'objectif ' + fmtDur(cfg.target) : ''].filter(Boolean).join(' · '); if (capMs && ms >= capMs && st.status === 'running') return end(true); }
    if (st.status === 'running') { if (idx !== -1 && last.i !== -1 && idx !== last.i) alertEnd(2, 990); else if (sl != null && sl >= 1 && sl <= 3 && (last.i !== idx || last.s !== sl)) beep(1, 660); last = { i: idx, s: sl ?? -1 }; }
  }
  const onVis = () => tick(); document.addEventListener('visibilitychange', onVis); iv = setInterval(tick, 200); render();
  return { el, running: () => st.status === 'running', destroy() { clearInterval(iv); document.removeEventListener('visibilitychange', onVis); } };
}
// Reporte le résultat réel du WOD dans les séries (historique, volume, records) ; le plan du programme n'est jamais modifié.
function applyResult(w, b, r) {
  const f = b.wod.format, exs = w.exercises.filter(e => e.block_id === b.id), len = b.items.length || 1; let extra = r.extra || 0;
  b.items.forEach((it, i) => {
    const e = exs[i]; if (!e || !e.sets[0]) return; const s = e.sets[0]; let n = r.rounds || 0;
    if (f === 'chipper') n = i < r.doneItems ? 1 : 0; else if (f === 'for_time' || f === 'rounds_for_time') n = r.capped ? r.rounds : (b.wod.rounds || 1);
    else if (f === 'emom') { const tot = WL.emom(b.wod, b.items, 1e12).n; n = b.wod.alternate ? Math.floor(tot / len) + (i < tot % len ? 1 : 0) : tot; } else if (f === 'tabata') n = b.wod.cycles * (b.wod.rounds || 1);
    let add = 0; if (f === 'amrap' && extra > 0 && it.reps) { add = Math.min(it.reps, extra); extra -= add; }
    if (it.metric === 'time') { s.dur = (it.dur || 0) * n; s.done = s.dur > 0; } else if (it.metric === 'distance') { s.dist = (it.dist || 0) * n; s.done = s.dist > 0; } else { s.reps = (it.reps || 0) * n + add; s.weight = it.weight; s.done = s.reps > 0; }
  });
}
