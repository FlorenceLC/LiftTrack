// ===== Programmes, blocs, WOD : constructeur =====
function numField(label, val, kind, set, ph = '') {
  const isD = kind === 'dur' || kind === 'dmin', shown = isD ? (val == null ? '' : fmtDur(val)) : val ?? '';
  return h('label', {}, h('span', {}, label), h('input', { type: 'text', inputmode: isD ? 'text' : kind === 'int' ? 'numeric' : 'decimal', value: shown, placeholder: ph, 'aria-label': label,
    onChange: e => { const v = kind === 'dmin' ? parseMin(e.target.value) : kind === 'dur' ? parseDur(e.target.value) : parseNum(e.target.value); if (v === undefined) { toast('Valeur invalide'); e.target.value = shown; return; } set(kind === 'int' && v != null ? Math.round(v) : v); save(); if (isD) e.target.value = v == null ? '' : fmtDur(v); } }));
}
function sheetBlockTypes() {
  return new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v); } m.close(); };
    const m = modal('Ajouter un bloc', h('div', {}, h('div', { class: 'grid2' }, Object.entries(BT).map(([k, v]) => h('button', { class: 'item', style: `border-left:5px solid ${v.color};flex-direction:column;align-items:flex-start`, onClick: async () => { if (k === 'wod') { const f = await sheetWodFormats(); fin(f ? { block: newBlock('wod', f) } : null); } else fin({ block: newBlock(k) }); } }, h('b', {}, v.icon + ' ' + v.label), h('span', { class: 'muted small' }, v.desc)))),
      S.data.wods.length ? h('div', {}, h('h3', {}, 'Mes WOD enregistrés'), S.data.wods.map(w => h('button', { class: 'item', onClick: () => fin({ block: cloneBlock({ ...w.block, name: w.name }) }) }, h('div', {}, h('b', {}, '⚡ ' + w.name), h('div', { class: 'muted small' }, describeBlock(w.block)))))) : null), () => fin(null));
  });
}
function sheetWodFormats() {
  return new Promise(res => { let done = false; const fin = v => { if (!done) { done = true; res(v); } m.close(); };
    const m = modal('Format du WOD', h('div', {}, Object.entries(WODF).map(([k, v]) => h('button', { class: 'item', style: 'border-left:5px solid #f97316;flex-direction:column;align-items:flex-start', onClick: () => fin(k) }, h('b', {}, v), h('span', { class: 'muted small' }, WODD[k])))), () => fin(null)); });
}
function wodConfig(b, redraw) {
  const w = b.wod, f = w.format, rows = [];
  const tg = (label, k) => h('label', { class: 'row', style: 'min-height:44px' }, h('span', {}, label), h('input', { type: 'checkbox', style: 'width:28px;min-height:28px', checked: w[k], onChange: e => { w[k] = e.target.checked; save(); } }));
  if (f === 'amrap') rows.push(numField('Durée (min)', w.minutes, 'int', v => { w.minutes = v || 1; }));
  if (f === 'emom') rows.push(numField('Intervalle', w.interval, 'dur', v => { w.interval = v || 60; }), numField('Durée totale (min)', w.minutes, 'int', v => { w.minutes = v || 1; }));
  if (f === 'for_time' || f === 'rounds_for_time') rows.push(numField('Tours', w.rounds, 'int', v => { w.rounds = v || 1; }), numField('Objectif', w.target, 'dur', v => { w.target = v; }), numField('Time cap (min)', w.cap, 'int', v => { w.cap = v; }));
  if (f === 'chipper') rows.push(numField('Objectif', w.target, 'dur', v => { w.target = v; }), numField('Time cap (min)', w.cap, 'int', v => { w.cap = v; }));
  if (f === 'tabata') rows.push(numField('Effort', w.work, 'dur', v => { w.work = v || 20; }), numField('Récup', w.rest, 'dur', v => { w.rest = v ?? 10; }), numField('Cycles', w.cycles, 'int', v => { w.cycles = v || 8; }), numField('Tours', w.rounds, 'int', v => { w.rounds = v || 1; }));
  const extra = [];
  if (f === 'emom' || f === 'tabata') extra.push(tg(f === 'emom' ? 'Un exercice par intervalle (alternance)' : 'Un exercice par tour (alternance)', 'alternate'));
  if (f === 'custom') extra.push(h('textarea', { placeholder: 'Règles du WOD…', onInput: e => { w.text = e.target.value; save(); } }, w.text || ''), numField('Durée facultative (min)', w.minutes, 'int', v => { w.minutes = v; }));
  return h('div', {}, h('div', { class: 'fields' }, rows), extra);
}
function itemRow(b, it, redraw) {
  applyKind(b, it); const R = BT[b.type].rounds, idx = b.items.indexOf(it), f = [], cs = it.metric === 'run' || it.metric === 'swim';
  if (cs) { const T = it.metric === 'run' ? RUN_TYPES : SWIM_STROKES; f.push(h('label', {}, h('span', {}, it.metric === 'run' ? 'Type de course' : 'Nage'), h('select', { onChange: e => { it.kind = e.target.value; save(); } }, Object.entries(T).map(([v, l]) => h('option', { value: v, selected: it.kind === v }, l)))),
    numField('Durée visée', it.dur, 'dmin', v => { it.dur = v; }, '45:00'), numField(it.metric === 'run' ? 'Distance (km)' : 'Distance (m)', it.dist, 'dec', v => { it.dist = v; }, 'libre')); }
  else {
  if (!R && b.type !== 'cardio') f.push(numField('Séries', it.sets, 'int', v => { it.sets = Math.max(1, v || 1); }));
  if (b.type === 'cardio') f.push(numField('Intervalles', it.sets, 'int', v => { it.sets = Math.max(1, v || 1); }));
  if (it.metric === 'reps') { f.push(numField(b.type === 'strength' ? 'Reps min' : 'Reps', it.reps, 'int', v => { it.reps = v; })); if (b.type === 'strength') f.push(numField('Reps max', it.reps_max, 'int', v => { it.reps_max = v; })); f.push(numField('kg', it.weight, 'dec', v => { it.weight = v; }, 'PDC')); }
  if (it.metric === 'time') f.push(numField('Durée', it.dur, 'dur', v => { it.dur = v; }, '1:00'));
  if (it.metric === 'distance') f.push(numField('Distance (m)', it.dist, 'dec', v => { it.dist = v; }));
  if (!R) f.push(numField('Repos', it.rest, 'dur', v => { it.rest = v; }, '—'));
  if (b.type === 'strength') f.push(numField('RPE', it.rpe, 'dec', v => { it.rpe = v; }));
  }
  const mv = d => { const j = idx + d; if (j < 0 || j >= b.items.length) return; [b.items[idx], b.items[j]] = [b.items[j], b.items[idx]]; save(); redraw(); };
  return h('div', { class: 'it' }, h('div', { class: 'row' }, h('b', {}, it.name), h('div', { class: 'chips', style: 'flex-wrap:nowrap' }, h('button', { class: 'ic', 'aria-label': 'Monter', onClick: () => mv(-1) }, '↑'), h('button', { class: 'ic', 'aria-label': 'Descendre', onClick: () => mv(1) }, '↓'),
    h('button', { class: 'ic', 'aria-label': 'Retirer', onClick: () => { b.items.splice(idx, 1); save(); redraw(); } }, '✕'))),
    b.type !== 'strength' && !cs ? h('select', { style: 'margin-top:6px', 'aria-label': 'Mesure', onChange: e => { it.metric = e.target.value; if (it.metric === 'time' && it.dur == null) it.dur = 60; if (it.metric === 'distance' && it.dist == null) it.dist = 1000; if (it.metric === 'reps' && it.reps == null) it.reps = 10; save(); redraw(); } },
      [['reps', 'Répétitions'], ['time', 'Durée'], ['distance', 'Distance']].map(([v, l]) => h('option', { value: v, selected: it.metric === v }, l))) : null,
    h('div', { class: 'fields' }, f));
}
// Carte d'un bloc : ctx = { index, total, move(d), dup(), del(), redraw() }
function blockCard(b, ctx) {
  const T = BT[b.type], redraw = () => ctx.redraw();
  const params = [];
  if (T.rounds && b.type !== 'wod') params.push(h('div', { class: 'fields' }, numField('Tours', b.rounds, 'int', v => { b.rounds = v || 1; }), numField('Repos entre tours', b.rest_round, 'dur', v => { b.rest_round = v ?? 0; })));
  if (b.type === 'wod') params.push(wodConfig(b, redraw));
  return h('div', { class: 'block', style: `--bc:${T.color}`, 'data-type': b.type },
    h('div', { class: 'bhead' }, h('span', {}, T.icon), h('input', { class: 'bn', value: b.name, 'aria-label': 'Nom du bloc', maxlength: 100, onInput: e => { b.name = e.target.value; save(); } })),
    h('div', { class: 'muted small', style: 'margin:-2px 0 8px' }, describeBlock(b) + ` · ${b.items.length} exercice${b.items.length > 1 ? 's' : ''}`),
    h('input', { placeholder: 'Description (facultatif)', value: b.desc || '', maxlength: 500, onInput: e => { b.desc = e.target.value; save(); } }), params,
    !['wod', 'cardio'].includes(b.type) ? h('label', { class: 'row', style: 'min-height:40px' }, h('span', { class: 'small' }, 'Compter dans la courbe de charge'), h('input', { type: 'checkbox', style: 'width:26px;min-height:26px', checked: !b.nostats, onChange: e => { b.nostats = !e.target.checked; save(); } })) : null,
    b.items.map(it => itemRow(b, it, redraw)),
    h('button', { class: 'btn ghost block', style: 'margin-top:8px', onClick: async () => { const ex = await pickExercise(); if (ex) { b.items.push(newItem(ex, b)); save(); redraw(); } } }, '+ Ajouter un exercice'),
    h('div', { class: 'grid3', style: 'margin-top:10px' }, h('div', { class: 'chips', style: 'flex-wrap:nowrap' }, h('button', { class: 'ic', disabled: ctx.index === 0, 'aria-label': 'Monter le bloc', onClick: () => ctx.move(-1) }, '↑'), h('button', { class: 'ic', disabled: ctx.index === ctx.total - 1, 'aria-label': 'Descendre le bloc', onClick: () => ctx.move(1) }, '↓')),
      h('button', { class: 'btn ghost sm', onClick: ctx.dup }, '⧉ Dupliquer'), h('button', { class: 'btn ghost sm', style: 'color:var(--bad)', onClick: async () => { if (await confirmBox(`Supprimer le bloc « ${b.name} » ?`, 'Supprimer', true)) ctx.del(); } }, 'Supprimer')));
}
function previewSession(s) {
  const txt = `${s.name.toUpperCase()}\n\n` + s.blocks.map((b, i) => `Bloc ${i + 1} – ` + blockText(b)).join('\n\n');
  modal('Aperçu', h('div', {}, s.blocks.length ? s.blocks.map((b, i) => h('div', { style: `border-left:5px solid ${BT[b.type].color};padding:4px 0 4px 10px;margin:10px 0` }, h('b', {}, `Bloc ${i + 1} – ${BT[b.type].icon} ${b.name}`), h('div', { class: 'muted small' }, describeBlock(b)), h('ul', { style: 'margin:4px 0;padding-left:18px' }, b.items.map(it => h('li', {}, it.name + ' — ' + describeItem(b, it)))))) : h('p', { class: 'muted' }, 'Aucun bloc.'),
    h('button', { class: 'btn ghost block', onClick: () => { navigator.clipboard && navigator.clipboard.writeText(txt).then(() => toast('Copié'), () => toast('Copie impossible')); } }, 'Copier en texte')));
}

const TEMPLATES = { 'Full Body': ['Full Body A', 'Full Body B'], 'Upper / Lower': ['Upper Body', 'Lower Body'], 'Push / Pull / Legs': ['Push', 'Pull', 'Legs'], 'Force + Conditioning': ['Séance Force', 'Séance Conditioning'] };
const GOALS = ['Force', 'Hypertrophie', 'Endurance', 'Explosivité', 'Conditionnement physique', 'Perte de poids'];
const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function viewPrograms() {
  const root = h('div', {}, h('div', { class: 'row' }, h('h1', {}, 'Programmes'), h('div', { class: 'chips' }, h('a', { class: 'btn ghost sm', href: '#/wods', style: 'display:grid;place-items:center' }, '⚡ WOD'), h('button', { class: 'btn sm', onClick: () => { const p = { id: uid(), name: '', goal: 'Force', weeks: null, perweek: null, desc: '', schedule: {}, sessions: [] }; S.data.programs.push(p); save(); location.hash = '#/program/' + p.id; } }, '+ Nouveau'))));
  if (!S.data.programs.length) add(root, h('div', { class: 'card muted' }, 'Aucun programme. Crée des séances composées de blocs : échauffement, force, superset, WOD…'));
  for (const p of S.data.programs) add(root, h('div', { class: 'card' }, h('div', { class: 'row' }, h('div', {}, h('b', {}, p.name || 'Sans nom'), h('div', { class: 'muted small' }, [p.goal, p.sessions.length + ' séance(s)', p.perweek && p.perweek + '×/sem.', p.weeks && p.weeks + ' sem.'].filter(Boolean).join(' · '))),
    h('div', { class: 'chips' }, h('a', { class: 'btn ghost sm', href: '#/program/' + p.id, style: 'display:grid;place-items:center' }, 'Modifier'), h('button', { class: 'btn ghost sm', style: 'color:var(--bad)', onClick: async () => { if (await confirmBox(`Supprimer « ${p.name || 'ce programme'} » ? L'historique est conservé.`, 'Supprimer', true)) { S.data.programs = S.data.programs.filter(x => x !== p); save(); route(); } } }, '🗑'))),
    p.sessions.map(s => h('div', { class: 'row', style: 'border-top:1px solid var(--line);padding:8px 0' }, h('div', {}, h('b', {}, s.name), h('div', { class: 'chips', style: 'margin-top:4px' }, s.blocks.map(b => h('span', { class: 'badge', style: `border-color:${BT[b.type].color}` }, BT[b.type].icon + ' ' + b.name)))), h('button', { class: 'btn sm', 'aria-label': 'Lancer ' + s.name, onClick: () => startWorkout(p, s) }, '▶')))));
  return root;
}
function viewProgram(id) {
  const p = S.data.programs.find(x => x.id === id); if (!p) return h('p', {}, 'Programme introuvable.');
  let cur = 0, infoOpen = !p.name; const root = h('div', {});
  const draw = () => {
    if (cur >= p.sessions.length) cur = Math.max(0, p.sessions.length - 1);
    const s = p.sessions[cur], gl = GOALS.includes(p.goal) ? GOALS : [...GOALS, p.goal].filter(Boolean);
    const info = h('div', { class: 'card' }, h('div', { class: 'row', onClick: () => { infoOpen = !infoOpen; draw(); }, style: 'cursor:pointer;min-height:44px' }, h('b', {}, p.name || 'Nouveau programme'), h('span', { class: 'muted small' }, (infoOpen ? '▾ ' : '▸ ') + [p.goal, p.perweek && p.perweek + '×/sem.'].filter(Boolean).join(' · '))),
      infoOpen && h('div', {}, !p.sessions.length && h('div', { class: 'chips', style: 'margin:10px 0' }, Object.entries(TEMPLATES).map(([n, ss]) => h('button', { class: 'chip', onClick: () => { if (!p.name) p.name = n; p.sessions = ss.map(x => ({ id: uid(), name: x, blocks: [] })); p.perweek = ss.length; save(); draw(); } }, n))),
        h('label', { class: 'f' }, h('span', {}, 'Nom'), h('input', { value: p.name, onInput: e => { p.name = e.target.value; save(); } })),
        h('label', { class: 'f' }, h('span', {}, 'Objectif'), h('select', { onChange: e => { if (e.target.value === '__c') { const v = prompt('Objectif personnalisé'); if (v && v.trim()) p.goal = v.trim().slice(0, 60); } else p.goal = e.target.value; save(); draw(); } }, gl.map(g => h('option', { selected: p.goal === g }, g)), h('option', { value: '__c' }, 'Autre (personnalisé)…'))),
        h('div', { class: 'grid2' }, numField('Durée (semaines)', p.weeks, 'int', v => { p.weeks = v; }), numField('Séances / semaine', p.perweek, 'int', v => { p.perweek = v; })),
        h('label', { class: 'f', style: 'margin-top:10px' }, h('span', {}, 'Description'), h('input', { value: p.desc || '', onInput: e => { p.desc = e.target.value; save(); } })),
        p.sessions.length ? h('div', {}, h('span', { class: 'muted small' }, 'Planning hebdomadaire'), h('div', { class: 'grid2', style: 'margin-top:6px' }, DAYS.map((d, i) => h('label', { class: 'row' }, h('span', { class: 'small' }, d), h('select', { style: 'width:70%', onChange: e => { if (e.target.value) p.schedule[i + 1] = e.target.value; else delete p.schedule[i + 1]; save(); } }, h('option', { value: '' }, 'Repos'), p.sessions.map(x => h('option', { value: x.id, selected: p.schedule[i + 1] === x.id }, x.name))))))) : null));
    const tabs = h('div', { class: 'chips', style: 'margin:10px 0' }, p.sessions.map((x, i) => h('button', { class: 'chip', style: i === cur ? 'background:var(--p);border-color:var(--p)' : '', onClick: () => { cur = i; draw(); } }, x.name || 'Séance ' + (i + 1))),
      h('button', { class: 'chip', 'aria-label': 'Ajouter une séance', onClick: () => { p.sessions.push({ id: uid(), name: 'Séance ' + (p.sessions.length + 1), blocks: [] }); cur = p.sessions.length - 1; save(); draw(); } }, '+'));
    const body = h('div', {});
    if (s) {
      add(body, h('div', { class: 'card' }, h('div', { class: 'row' }, h('input', { value: s.name, 'aria-label': 'Nom de la séance', placeholder: 'Nom de la séance', onInput: e => { s.name = e.target.value; save(); } }), h('button', { class: 'ic', 'aria-label': 'Supprimer la séance', onClick: async () => { if (await confirmBox(`Supprimer la séance « ${s.name} » ?`, 'Supprimer', true)) { p.sessions.splice(cur, 1); for (const k of Object.keys(p.schedule)) if (p.schedule[k] === s.id) delete p.schedule[k]; save(); draw(); } } }, '🗑'))));
      s.blocks.forEach((b, i) => add(body, blockCard(b, { index: i, total: s.blocks.length, redraw: draw,
        move: d => { const j = i + d; [s.blocks[i], s.blocks[j]] = [s.blocks[j], s.blocks[i]]; save(); draw(); }, dup: () => { s.blocks.splice(i + 1, 0, cloneBlock(b)); save(); draw(); }, del: () => { s.blocks.splice(i, 1); save(); draw(); } })));
      if (!s.blocks.length) add(body, h('div', { class: 'card muted' }, 'Aucun bloc. Ajoute un échauffement, un bloc de force, un superset ou un WOD.'));
      add(body, h('div', { class: 'sticky' }, h('button', { class: 'btn', onClick: async () => { const r = await sheetBlockTypes(); if (r) { s.blocks.push(r.block); save(); draw(); } } }, '+ Bloc'), h('button', { class: 'btn ghost', onClick: async () => { const f = await sheetWodFormats(); if (f) { s.blocks.push(newBlock('wod', f)); save(); draw(); } } }, '⚡ WOD'), h('button', { class: 'btn ghost', onClick: () => previewSession(s) }, '👁')));
    }
    put(root, h('div', { class: 'row' }, h('h1', {}, 'Programme'), h('a', { class: 'btn sm', href: '#/programs', style: 'display:grid;place-items:center' }, 'Terminer')), h('div', { class: 'muted small', id: 'savest' }, ''), info, p.sessions.length ? tabs : null, body);
  };
  S.onSave = t => { const e = $('#savest'); if (e) e.textContent = t === '✓' ? 'Enregistré (chiffré) ✓' : 'Enregistrement…'; };
  draw(); return root;
}
function viewWods() {
  const root = h('div', {}, h('div', { class: 'row' }, h('h1', {}, 'WOD'), h('button', { class: 'btn sm', onClick: async () => { const f = await sheetWodFormats(); if (!f) return; const w = { id: uid(), name: '', block: newBlock('wod', f) }; S.data.wods.push(w); save(); location.hash = '#/wod/' + w.id; } }, '+ Créer un WOD')));
  if (!S.data.wods.length) add(root, h('div', { class: 'card muted' }, 'Aucun WOD. Crée un AMRAP, EMOM, For Time, Tabata… puis ajoute-le à une séance (+ Bloc › Mes WOD) ou lance-le directement.'));
  for (const w of S.data.wods) add(root, h('div', { class: 'card', style: 'border-left:5px solid #f97316' }, h('b', {}, '⚡ ' + (w.name || 'Sans nom')), h('div', { class: 'muted small' }, describeBlock(w.block)), h('ul', { class: 'small' }, w.block.items.map(i => h('li', {}, i.name + ' — ' + describeItem(w.block, i)))),
    h('div', { class: 'chips' }, h('button', { class: 'btn sm', onClick: () => startWorkout({ name: 'WOD' }, { name: w.name || 'WOD', blocks: [{ ...clone(w.block), name: w.name }] }) }, '▶ Lancer'), h('a', { class: 'btn ghost sm', href: '#/wod/' + w.id, style: 'display:grid;place-items:center' }, 'Modifier'),
      h('button', { class: 'btn ghost sm', style: 'color:var(--bad)', onClick: async () => { if (await confirmBox('Supprimer ce WOD ?', 'Supprimer', true)) { S.data.wods = S.data.wods.filter(x => x !== w); save(); route(); } } }, 'Supprimer'))));
  return root;
}
function viewWod(id) {
  const w = S.data.wods.find(x => x.id === id); if (!w) return h('p', {}, 'WOD introuvable.'); const root = h('div', {});
  const draw = () => put(root, h('div', { class: 'row' }, h('h1', {}, 'WOD'), h('a', { class: 'btn sm', href: '#/wods', style: 'display:grid;place-items:center' }, 'Terminer')),
    h('div', { class: 'card' }, h('label', { class: 'f' }, h('span', {}, 'Nom du WOD'), h('input', { value: w.name, placeholder: 'Ex. : Cindy', onInput: e => { w.name = e.target.value; save(); } }))),
    blockCard(w.block, { index: 0, total: 1, redraw: draw, move() {}, dup() { S.data.wods.push({ id: uid(), name: w.name + ' (copie)', block: cloneBlock(w.block) }); save(); location.hash = '#/wods'; }, del() { S.data.wods = S.data.wods.filter(x => x !== w); save(); location.hash = '#/wods'; } }));
  draw(); return root;
}
