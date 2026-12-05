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
      if (rem.checked) LS.set('lt_key', JSON.stringify(await Vault.exportKey(S.ctx))); S.data.programs = S.data.programs || []; S.data.wods = S.data.wods || []; S.data.exercises = S.data.exercises || [];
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
  S.data.settings = S.data.settings || { rest: 90 }; app.className = ''; shell(); addEventListener('hashchange', route); route();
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
  const prog = S.data.programs.filter(p => p.sessions.length);
  if (prog.length) add(root, h('div', { class: 'card' }, h('h2', {}, 'Lancer une séance'), prog.flatMap(p => p.sessions.map(s => h('div', { class: 'row', style: 'padding:6px 0' }, h('div', {}, h('b', {}, s.name), h('div', { class: 'muted small' }, p.name)), h('button', { class: 'btn sm', onClick: () => startWorkout(p, s) }, '▶'))))));
  else add(root, h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Crée ton premier programme pour démarrer.'), h('a', { class: 'btn block', href: '#/programs', style: 'display:grid;place-items:center' }, 'Programmes')));
  add(root, h('h2', { style: 'margin-top:16px' }, 'Historique'), done.length ? done.slice(0, 30).map(w => h('div', { class: 'item' }, h('a', { href: '#/history/' + w.id, style: 'flex:1;text-decoration:none;color:inherit' }, h('b', {}, w.title), h('div', { class: 'muted small' }, fmtDate(w.ended_at) + ' · ' + w.exercises.flatMap(e => e.sets).filter(s => s.done).length + ' séries · ' + Math.round((new Date(w.ended_at) - new Date(w.started_at)) / 60000) + ' min')),
    h('button', { class: 'ic', 'aria-label': 'Supprimer', onClick: async () => { if (await confirmBox('Supprimer cette séance de l\'historique ?', 'Supprimer', true)) { S.data.workouts = S.data.workouts.filter(x => x !== w); save(); route(); } } }, '🗑'))) : h('p', { class: 'muted' }, 'Aucune séance terminée.'));
  return root;
}

// ----- statistiques : records + courbe par exercice + séances par semaine -----
function viewStats() {
  const done = doneWorkouts().slice().reverse(), byEx = new Map();
  for (const w of done) for (const e of w.exercises) { if (!e.ex_id) continue; const best = e.sets.filter(s => s.done && s.weight && s.reps).reduce((m, s) => (s.weight > m.w ? { w: s.weight, r: s.reps } : m), { w: 0, r: 0 }), e1 = Math.max(0, ...e.sets.filter(s => s.done && s.weight && s.reps).map(s => s.weight * (1 + s.reps / 30)));
    if (!best.w) continue; if (!byEx.has(e.ex_id)) byEx.set(e.ex_id, { name: e.name, pts: [], pr: 0, e1: 0 }); const o = byEx.get(e.ex_id); o.pts.push({ d: w.ended_at, w: best.w, r: best.r }); o.pr = Math.max(o.pr, best.w); o.e1 = Math.max(o.e1, e1); }
  const root = h('div', {}, h('h1', {}, 'Statistiques')), cv = h('canvas', { width: 700, height: 300, 'aria-label': 'Courbe' }), cv2 = h('canvas', { width: 700, height: 300, 'aria-label': 'Séances par semaine' });
  const weeks = []; for (let i = 7; i >= 0; i--) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - i * 7); const e = new Date(d); e.setDate(e.getDate() + 7); weeks.push({ l: d.getDate() + '/' + (d.getMonth() + 1), n: done.filter(w => new Date(w.ended_at) >= d && new Date(w.ended_at) < e).length }); }
  add(root, h('div', { class: 'card' }, h('h2', {}, 'Séances par semaine'), cv2));
  const ids = [...byEx.keys()];
  if (!ids.length) add(root, h('div', { class: 'card muted' }, 'Les courbes et records apparaissent après tes premières séances avec charges.'));
  else {
    const sel = h('select', { onChange: () => draw(sel.value) }, ids.map(i => h('option', { value: i }, byEx.get(i).name)));
    add(root, h('div', { class: 'card' }, h('h2', {}, 'Progression de la charge max'), sel, h('div', { style: 'margin-top:10px' }, cv)),
      h('div', { class: 'card' }, h('h2', {}, 'Records'), ids.sort((a, b) => byEx.get(b).pr - byEx.get(a).pr).map(i => { const o = byEx.get(i); return h('div', { class: 'row', style: 'padding:6px 0;border-bottom:1px solid var(--line)' }, h('b', {}, o.name), h('span', {}, `${o.pr} kg · 1RM est. ${Math.round(o.e1)} kg`)); })));
    var draw = id => chart(cv, byEx.get(id).pts.map(p => ({ x: p.d, y: p.w })), 'kg'); setTimeout(() => draw(ids[0]), 0);
  }
  setTimeout(() => bars(cv2, weeks), 0); return root;
}
function chart(cv, pts, unit) {
  const c = cv.getContext('2d'), W = cv.width, H = cv.height; c.clearRect(0, 0, W, H); if (!pts.length) return;
  const ys = pts.map(p => p.y), lo = Math.min(...ys), hi = Math.max(...ys), pad = 40, sp = (hi - lo) || 1, X = i => pad + (pts.length === 1 ? (W - 2 * pad) / 2 : i * (W - 2 * pad) / (pts.length - 1)), Y = v => H - pad - ((v - lo) / sp) * (H - 2 * pad);
  c.strokeStyle = '#2a3566'; c.fillStyle = '#9aa5d1'; c.font = '20px sans-serif'; c.beginPath(); c.moveTo(pad, 10); c.lineTo(pad, H - pad); c.lineTo(W - 10, H - pad); c.stroke();
  c.fillText(hi + ' ' + unit, 4, 22); c.fillText(lo + '', 4, H - pad + 4); c.strokeStyle = '#a29bfe'; c.lineWidth = 3; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(i), Y(p.y)) : c.moveTo(X(i), Y(p.y))); c.stroke(); c.fillStyle = '#a29bfe'; pts.forEach((p, i) => { c.beginPath(); c.arc(X(i), Y(p.y), 5, 0, 7); c.fill(); });
  c.fillStyle = '#9aa5d1'; c.fillText(fmtDate(pts[0].x), pad, H - 10); const l = fmtDate(pts[pts.length - 1].x); c.fillText(l, W - 10 - c.measureText(l).width, H - 10);
}
function bars(cv, ws) { const c = cv.getContext('2d'), W = cv.width, H = cv.height, pad = 40, mx = Math.max(1, ...ws.map(w => w.n)), bw = (W - 2 * pad) / ws.length; c.clearRect(0, 0, W, H); c.font = '20px sans-serif';
  ws.forEach((w, i) => { const hh = (w.n / mx) * (H - 2 * pad), x = pad + i * bw + 8; c.fillStyle = '#6c5ce7'; c.fillRect(x, H - pad - hh, bw - 16, hh); c.fillStyle = '#9aa5d1'; c.fillText(w.l, x, H - 12); if (w.n) c.fillText(w.n, x + 4, H - pad - hh - 6); }); }

// ----- réglages : phrase secrète, export / import, GitHub -----
function download(name, text) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'application/json' })), download: name }); document.body.append(a); a.click(); a.remove(); }
async function currentFile() { await saveNow(); return readLocal(); }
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
    h('div', { class: 'card' }, h('h2', {}, 'Synchronisation GitHub (facultatif)'), h('p', { class: 'muted small' }, 'Pousse/récupère le fichier chiffré directement dans ton dépôt. Crée un jeton « fine-grained » limité à CE dépôt, permission Contents : lecture et écriture. Le jeton reste sur cet appareil.'),
      ghIn('repo', 'Dépôt', 'utilisateur/lifttrack'), ghIn('branch', 'Branche', 'main'), ghIn('path', 'Chemin du fichier', 'data.enc.json'), ghIn('token', 'Jeton GitHub', 'github_pat_…', 'password'), pushBtn, h('div', { style: 'height:8px' }), pullBtn),
    h('div', { class: 'card' }, h('h2', {}, 'Sécurité'), h('button', { class: 'btn ghost block', onClick: () => { const a = prompt('Nouvelle phrase secrète (8 caractères min.)'); if (!a || a.length < 8) return a && toast('Trop courte'); Vault.create(a).then(async c => { S.ctx = c; if (LS.get('lt_key')) LS.set('lt_key', JSON.stringify(await Vault.exportKey(c))); await saveNow(); say('Phrase secrète changée : exporte et commite le nouveau fichier.', 'up'); }); } }, 'Changer la phrase secrète'),
      h('div', { style: 'height:8px' }), h('button', { class: 'btn ghost block', onClick: () => { LS.set('lt_key', null); location.reload(); } }, '🔒 Verrouiller (oublier la clé sur cet appareil)'),
      h('div', { style: 'height:8px' }), h('button', { class: 'btn danger block', onClick: async () => { if (await confirmBox('Effacer toutes les données de CET appareil ? (le fichier du dépôt n\'est pas touché)', 'Effacer', true)) { ['lt_blob', 'lt_key', 'lt_dirty'].forEach(k => LS.set(k, null)); location.reload(); } } }, 'Effacer les données de cet appareil')));
}
boot();
