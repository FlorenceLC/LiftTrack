"""Partage WhatsApp + filtre des blocs dans les stats de charge."""
import asyncio, json, sys, os
from playwright.async_api import async_playwright
URL = 'http://localhost:8801/'
def ok(c, m):
    print(('OK   ' if c else 'FAIL ') + m)
    if not c: sys.exit(1)
SEED = """(() => {
 const mk = (id, type, name) => ({ id, type, name, desc: '', items: [] });
 const blocks = [mk('b1','warmup','Montée en charge'), mk('b2','strength','Bloc principal'), mk('b3','strength','Back off')];
 const ex = (bid, sets) => ({ id: uid(), ex_id: 'b_developpe_couche', name: 'Développé couché', block_id: bid, item_id: 'x', metric: 'reps', sets: sets.map(([w, r]) => ({ weight: w, reps: r, reps_max: null, done: true })) });
 S.data.workouts.push({ id: uid(), title: 'Push', program: 'P', started_at: new Date(Date.now() - 3600e3).toISOString(), ended_at: nowIso(), status: 'completed', blocks, wod: {}, results: {}, notes: '',
   exercises: [ex('b1', [[40, 10], [60, 5], [90, 1]]), ex('b2', [[80, 5], [80, 5], [80, 5], [80, 5]]), ex('b3', [[60, 8], [60, 8]])] });
 save(); })()"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'), args=['--no-sandbox'])
        pg = await (await b.new_context(viewport={'width': 390, 'height': 800})).new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_selector('.lock')
        await pg.fill('input[placeholder="Phrase secrète"]', 'phrase-secrete-test-123'); await pg.fill('input[placeholder="Confirme la phrase secrète"]', 'phrase-secrete-test-123'); await pg.click('text=Créer'); await pg.wait_for_selector('nav.tabs')
        await pg.evaluate(SEED)
        await pg.goto(URL + '#/stats'); await pg.wait_for_selector('canvas'); await pg.wait_for_timeout(300)
        v = await pg.inner_text('#view'); ok('90 kg' not in v and '80 kg' in v, 'records : échauffement (90) exclu, bloc principal (80) gardé')
        await pg.evaluate("S.data.settings.stat_exclude = 'back off'; S.data.settings.stat_types = ['strength','superset','circuit','custom','warmup']; save()")
        await pg.goto(URL + '#/home'); await pg.goto(URL + '#/stats'); await pg.wait_for_timeout(300)
        v = await pg.inner_text('#view'); ok('90 kg' in v, 'réglage : échauffement réintégré')
        await pg.evaluate("S.data.settings.stat_types = null; save()")
        await pg.goto(URL + '#/settings'); ok('Courbe de charge' in await pg.inner_text('#view'), 'réglages : carte courbe de charge')
        wid = await pg.evaluate("S.data.workouts[0].id"); await pg.goto(URL + '#/history/' + wid); await pg.click('text=Partager'); await pg.wait_for_timeout(200)
        t = await pg.input_value('.modal textarea')
        ok('Push' in t and 'Back off' in t and '4×5 @ 80 kg' in t and '2×8 @ 60 kg' in t and 'Volume total' in t, 'texte de partage complet')
        href = await pg.evaluate("(() => { const a = document.querySelector('.modal a.btn'); a.dispatchEvent(new MouseEvent('click', {bubbles:true, cancelable:true})); return a.href; })()")
        ok(href.startswith('https://wa.me/?text=') and 'Push' in __import__('urllib.parse').parse.unquote(href), 'lien WhatsApp généré')
        print(t)
        ok(not errs, f'aucune erreur JS {errs[:3]}')
        await b.close()
asyncio.run(main())
