"""Course / natation, édition d'exercice, stats, planning. Usage : python -m http.server 8801 puis python tests/e2e_cardio.py"""
import asyncio, json, sys, os
from playwright.async_api import async_playwright
URL = 'http://localhost:8801/'
EXE = os.environ.get('CHROME', '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome')
def ok(c, m):
    print(('OK   ' if c else 'FAIL ') + m)
    if not c: sys.exit(1)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=EXE, args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 800}, has_touch=True)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and '404' not in m.text else None)
        await pg.goto(URL); await pg.wait_for_selector('.lock')
        await pg.fill('input[placeholder="Phrase secrète"]', 'phrase-secrete-test-123'); await pg.fill('input[placeholder="Confirme la phrase secrète"]', 'phrase-secrete-test-123'); await pg.click('text=Créer')
        await pg.wait_for_selector('nav.tabs')
        # programme : bloc cardio avec Course + Natation
        await pg.goto(URL + '#/programs'); await pg.click('text=+ Nouveau'); await pg.wait_for_timeout(300)
        await pg.click('text=Full Body'); await pg.wait_for_timeout(200)
        await pg.click('text=+ Bloc'); await pg.click('.item >> text=Cardio / Conditioning'); await pg.wait_for_timeout(200)
        await pg.click('.block[data-type=cardio] >> text=+ Ajouter un exercice'); await pg.fill('input[type=search]', 'Course'); await pg.click('.modal .item >> nth=0'); await pg.wait_for_timeout(200)
        await pg.click('.block[data-type=cardio] >> text=+ Ajouter un exercice'); await pg.fill('input[type=search]', 'Natation'); await pg.click('.modal .item >> nth=0'); await pg.wait_for_timeout(300)
        txt = await pg.inner_text('.block[data-type=cardio]')
        ok('Type de course' in txt and 'Nage' in txt and 'Séries' not in txt and 'Reps' not in txt, 'builder : course/natation sans séries ni reps')
        await pg.fill('label.f:has-text("Nom") input >> nth=0', 'Prog cardio'); await pg.wait_for_timeout(500)
        # séance
        await pg.goto(URL + '#/home'); await pg.click('text=Lancer une séance >> xpath=.. >> button >> nth=0'); await pg.wait_for_selector('.dots')
        v = await pg.inner_text('#view'); ok('Temps' in v and 'FC moyenne' in v and 'Calories' in v and 'Allure' in v, 'séance : champs temps / distance / allure / FC / kcal')
        sel = pg.locator('select[aria-label="Nage"]'); ok(await sel.input_value() == 'crawl', 'nage par défaut = crawl')
        await pg.select_option('select[aria-label="Type de course"]', 'fractionne')
        await pg.fill('input[aria-label^="Temps"] >> nth=0', '50'); await pg.press('input[aria-label^="Temps"] >> nth=0', 'Tab')
        await pg.fill('input[aria-label="Distance (km)"]', '10'); await pg.press('input[aria-label="Distance (km)"]', 'Tab')
        ok(await pg.input_value('input[aria-label="Allure moyenne"] >> nth=0') == '5:00', 'allure auto 50 min / 10 km = 5:00')
        await pg.fill('input[aria-label="FC moyenne (bpm)"] >> nth=0', '152'); await pg.press('input[aria-label="FC moyenne (bpm)"] >> nth=0', 'Tab')
        await pg.fill('input[aria-label="Calories (kcal)"] >> nth=0', '640'); await pg.press('input[aria-label="Calories (kcal)"] >> nth=0', 'Tab')
        await pg.fill('input[aria-label="Distance (m)"]', '1500'); await pg.press('input[aria-label="Distance (m)"]', 'Tab')
        await pg.fill('input[aria-label^="Temps"] >> nth=1', '30:00'); await pg.press('input[aria-label^="Temps"] >> nth=1', 'Tab')
        ok(await pg.input_value('input[aria-label="Allure moyenne"] >> nth=1') == '2:00', 'allure natation 30 min / 1500 m = 2:00 /100 m')
        await pg.click('text=Valider la séance >> nth=0'); await pg.wait_for_timeout(200); await pg.click('text=Valider la séance >> nth=0'); await pg.wait_for_timeout(200)
        ok(await pg.locator('#restbar').count() == 0, 'pas de chrono de repos après cardio')
        await pg.click('text=Terminer >> nth=0'); await pg.click('.modal button.btn >> text=Terminer'); await pg.wait_for_timeout(800)
        w = json.loads(await pg.evaluate("JSON.stringify(S.data.workouts)"))[0]; run = w['exercises'][0]['sets'][0]
        ok(w['exercises'][0]['metric'] == 'run' and run['kind'] == 'fractionne' and run['dur'] == 3000 and run['dist'] == 10 and run['hr'] == 152 and run['kcal'] == 640 and run['done'], 'course enregistrée')
        sw = w['exercises'][1]['sets'][0]; ok(sw['kind'] == 'crawl' and sw['dist'] == 1500 and sw['dur'] == 1800, 'natation enregistrée (crawl)')
        # stats
        await pg.goto(URL + '#/stats'); await pg.wait_for_selector('canvas'); await pg.wait_for_timeout(300)
        v = await pg.inner_text('#view'); ok('Course à pied' in v and 'Natation' in v and '1 sortie' in v and '5:00' in v, 'stats : cartes course et natation')
        # édition d'un exercice perso
        await pg.goto(URL + '#/programs'); await pg.click('text=Modifier >> nth=0'); await pg.wait_for_timeout(300)
        await pg.click('text=+ Ajouter un exercice >> nth=0'); await pg.fill('input[type=search]', 'Trail'); await pg.click('text=+ Créer'); await pg.wait_for_timeout(200)
        await pg.click('.modal >> nth=1 >> text=Créer et ajouter'); await pg.wait_for_timeout(300)
        await pg.click('text=+ Ajouter un exercice >> nth=0'); await pg.fill('input[type=search]', 'Trail'); await pg.click('button[aria-label="Modifier Trail"]'); await pg.wait_for_timeout(200)
        await pg.fill('.modal >> nth=1 >> input >> nth=0', 'Trail long'); await pg.select_option('.modal >> nth=1 >> select >> nth=0', 'run'); await pg.click('text=Enregistrer'); await pg.wait_for_timeout(300)
        ex = json.loads(await pg.evaluate("JSON.stringify(S.data.exercises)"))
        ok(len(ex) == 1 and ex[0]['name'] == 'Trail long' and ex[0]['kind'] == 'run', 'exercice perso modifié (nom + type)')
        # planning
        await pg.click('.modal-bg button[aria-label="Fermer"]'); await pg.wait_for_timeout(200)
        await pg.goto(URL + '#/home'); ok(await pg.locator('.cal-d').count() >= 28, 'planning mensuel affiché')
        await pg.click('.cal-d.today'); await pg.wait_for_timeout(200); ok('Faites' in await pg.inner_text('.modal'), 'jour courant : séance faite listée')
        await pg.click('text=+ Planifier une séance'); await pg.click('.modal >> nth=1 >> .item >> nth=0'); await pg.wait_for_timeout(300)
        ok('Prévues' in await pg.inner_text('.modal'), 'séance planifiée ajoutée')
        await pg.click('button[aria-label="Fermer"] >> nth=-1'); await pg.wait_for_timeout(200)
        ok(await pg.locator('.cal-d.today i.pl').count() == 1, 'point « prévue » visible')
        await pg.click('button[aria-label="Mois suivant"]'); await pg.wait_for_timeout(200); ok(await pg.locator('.cal-d').count() >= 28, 'navigation de mois')
        ok(not errs, f'aucune erreur JavaScript {errs[:3]}')
        await b.close()
asyncio.run(main())
