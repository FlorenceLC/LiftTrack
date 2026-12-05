"""Parcours complet dans Chromium : création du coffre, programme à blocs, séance, WOD, export chiffré, rechargement avec le fichier exporté.
Usage : python -m http.server 8801 (dans le dossier du projet) puis python tests/e2e.py"""
import asyncio, json, sys, shutil, os
from playwright.async_api import async_playwright
URL = 'http://localhost:8801/'
EXE = os.environ.get('CHROME', '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome')
def ok(c, m):
    print(('OK   ' if c else 'FAIL ') + m)
    if not c: sys.exit(1)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=EXE, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, accept_downloads=True)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e) + (e.stack or '')[:400])); pg.on('console', lambda m: errs.append(m.text + str(m.location)) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(URL); await pg.wait_for_selector('.lock')
        ok('Première utilisation' in await pg.inner_text('.lock'), 'premier lancement : création du coffre')
        await pg.fill('input[placeholder="Phrase secrète"]', 'phrase-secrete-test-123'); await pg.fill('input[placeholder="Confirme la phrase secrète"]', 'phrase-secrete-test-123'); await pg.click('text=Créer')
        await pg.wait_for_selector('nav.tabs'); ok('Bonjour' in await pg.inner_text('#view'), 'tableau de bord affiché, sans compte')
        # programme
        await pg.goto(URL + '#/programs'); await pg.click('text=+ Nouveau'); await pg.wait_for_timeout(300)
        await pg.click('text=Upper / Lower'); await pg.wait_for_timeout(200)
        await pg.click('text=+ Bloc'); await pg.click('.item >> text=Force'); await pg.wait_for_timeout(200)
        await pg.click('text=+ Ajouter un exercice'); await pg.fill('input[type=search]', 'Développé couché'); await pg.click('.modal .item >> nth=0'); await pg.wait_for_timeout(200)
        await pg.click('text=⚡ WOD'); await pg.click('.item >> text=AMRAP'); await pg.wait_for_timeout(200)
        await pg.click('.block[data-type=wod] >> text=+ Ajouter un exercice'); await pg.fill('input[type=search]', 'Burpees'); await pg.click('.modal .item >> nth=0'); await pg.wait_for_timeout(200)
        await pg.click('text=+ Bloc'); await pg.click('.item >> text=Superset'); await pg.wait_for_timeout(200)
        await pg.click('.block[data-type=superset] >> text=+ Ajouter un exercice'); await pg.fill('input[type=search]', 'Pompes'); await pg.click('.modal .item >> nth=0'); await pg.wait_for_timeout(200)
        await pg.click('.block[data-type=superset] >> text=+ Ajouter un exercice'); await pg.fill('input[type=search]', 'Air squat'); await pg.click('.modal .item >> nth=0'); await pg.wait_for_timeout(300)
        # le nom du programme est vide : on le renseigne (volet infos)
        await pg.fill('label.f:has-text("Nom") input >> nth=0', 'Mon programme'); await pg.wait_for_timeout(600)
        data = await pg.evaluate("JSON.stringify(S.data.programs)"); progs = json.loads(data)
        ok(progs and [bl['type'] for bl in progs[0]['sessions'][0]['blocks']] == ['strength', 'wod', 'superset'], 'programme : blocs force + WOD + superset')
        ok(progs[0]['name'] == 'Mon programme', 'nom du programme enregistré')
        # séance
        await pg.goto(URL + '#/home'); await pg.click('text=Lancer une séance >> xpath=.. >> button >> nth=0'); await pg.wait_for_selector('.dots')
        await pg.fill('.srow >> nth=0 >> input >> nth=0', '85'); await pg.fill('.srow >> nth=0 >> input >> nth=1', '5'); await pg.click('.srow >> nth=0 >> .ck'); await pg.wait_for_timeout(300)
        ok(await pg.locator('#restbar').count() == 1, 'série validée : chrono de repos lancé')
        await pg.click('.block[data-type=wod], .block >> text=▶ Démarrer'); await pg.wait_for_timeout(1500)
        t = await pg.inner_text('.wod-big'); ok(t.startswith('11:5') or t.startswith('12:0'), f'AMRAP en cours ({t})')
        await pg.click('text=+1 tour'); await pg.click('text=+1 tour'); await pg.click('text=Arrêter'); await pg.click('text=Valider le résultat'); await pg.wait_for_timeout(500)
        ok('2 tours' in await pg.inner_text('.wod-sub'), 'score AMRAP : 2 tours')
        await pg.click('text=Terminer >> nth=0'); await pg.click('.modal button.btn >> text=Terminer'); await pg.wait_for_timeout(800)
        w = json.loads(await pg.evaluate("JSON.stringify(S.data.workouts)"))[0]
        ok(w['status'] == 'completed' and w['exercises'][0]['sets'][0]['weight'] == 85 and w['exercises'][0]['sets'][0]['reps'] == 5, 'charge réelle (85×5) conservée')
        burp = [e for e in w['exercises'] if e['name'] == 'Burpees'][0]; ok(burp['sets'][0]['reps'] == 20, 'WOD : 2 tours × 10 reps reportés dans les séries')
        await pg.goto(URL + '#/stats'); await pg.wait_for_selector('canvas'); ok('85' in await pg.inner_text('#view'), 'stats : record 85 kg')
        # export chiffré
        await pg.goto(URL + '#/settings')
        async with pg.expect_download() as d: await pg.click('text=Exporter data.enc.json')
        dl = await d.value; path = '/tmp/data.enc.json'; await dl.save_as(path); raw = open(path, encoding='utf-8').read()
        ok('Burpees' not in raw and 'Mon programme' not in raw and '"kdf": "PBKDF2-SHA256"' in raw, 'fichier exporté : chiffré, rien de lisible')
        # nouvel appareil : le fichier du dépôt est servi, mauvaise puis bonne phrase
        shutil.copy(path, 'data.enc.json')
        ctx2 = await b.new_context(viewport={'width': 390, 'height': 800}); pg2 = await ctx2.new_page(); await pg2.goto(URL); await pg2.wait_for_selector('.lock')
        ok('Première utilisation' not in await pg2.inner_text('.lock'), 'autre appareil : le fichier du dépôt est détecté')
        await pg2.fill('input[type=password]', 'mauvaise-phrase'); await pg2.click('text=Déverrouiller'); await pg2.wait_for_selector('.err:not(:empty)'); ok('incorrecte' in await pg2.inner_text('.lock'), 'mauvaise phrase refusée')
        await pg2.fill('input[type=password]', 'phrase-secrete-test-123'); await pg2.click('text=Déverrouiller'); await pg2.wait_for_selector('nav.tabs')
        n = await pg2.evaluate("S.data.workouts.length + ':' + S.data.programs.length"); ok(n == '1:1', 'données retrouvées depuis le fichier (1 séance, 1 programme)')
        ok(not errs, f'aucune erreur JavaScript {errs[:3]}')
        await b.close()
    os.remove('data.enc.json')
asyncio.run(main())
