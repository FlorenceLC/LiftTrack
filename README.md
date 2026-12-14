# LiftTrack — version simple (HTML / CSS / JS)

Application de musculation 100 % statique : **aucun serveur, aucune base de données**. Les données vivent dans **un seul fichier JSON chiffré**, `data.enc.json`, que tu versionnes dans Git avec le reste du projet.

```
index.html · style.css · manifest.json · sw.js · icons/
js/vault.js      chiffrement (AES-256-GCM, clé PBKDF2-SHA256 310 000 itérations) — Web Crypto, rien d'externe
js/core.js       état, enregistrement chiffré, synchro GitHub, modèle des blocs, logique des WOD
js/builder.js    programmes, séances, blocs, WOD
js/workout.js    exécution d'une séance, repos, chronos WOD
js/app.js        démarrage / déverrouillage, accueil, historique, stats, réglages
tests/           test de chiffrement (Node) + parcours complet (Playwright)
data.enc.json    TA BASE DE DONNÉES CHIFFRÉE (créée par l'appli, à commiter)
```
Aucune dépendance, aucune étape de build : ce sont des fichiers à servir tels quels.

## Démarrer
1. **En local** : dans le dossier, `python -m http.server 8000` puis http://localhost:8000
   (ou GitHub Pages / Netlify / Cloudflare Pages : voir plus bas — il faut du HTTP(S), pas `file://`).
2. Premier lancement : choisis une **phrase secrète** (8 caractères minimum, plutôt une longue phrase). Elle chiffre tout ; **elle n'est stockée nulle part et ne peut pas être récupérée**.
3. Utilise l'appli. Chaque modification est enregistrée **chiffrée** dans le navigateur (localStorage).
4. Pour mettre à jour le dépôt : **Réglages › Exporter data.enc.json**, remplace le fichier du dépôt, `git add data.enc.json && git commit && git push`.
   Au démarrage, l'appli lit `data.enc.json` du site ; si ta copie locale est plus récente, elle la garde et te le signale.

## Utiliser sur le téléphone
Héberge le dossier (GitHub Pages : *Settings › Pages › Deploy from a branch › main / root*) puis ouvre l'URL sur le téléphone → menu du navigateur → **Ajouter à l'écran d'accueil** (installable, fonctionne hors ligne ; les données restent sur l'appareil et dans `data.enc.json`).
Sur un autre appareil, ouvre la même URL : le fichier du dépôt est détecté, saisis la même phrase secrète.

## Synchronisation GitHub intégrée (facultatif)
Pour ne pas exporter / commiter à la main : **Réglages › Synchronisation GitHub**.
1. GitHub › Settings › Developer settings › *Fine-grained personal access tokens* › nouveau jeton, **limité à ce seul dépôt**, permission **Contents : Read and write**.
2. Saisis `utilisateur/depot`, la branche, le chemin (`data.enc.json`) et le jeton. Ils restent sur l'appareil.
3. **⬆ Pousser** crée un commit avec le fichier chiffré ; **⬇ Récupérer** remplace les données locales par celles du dépôt (confirmation demandée).
Pas de fusion automatique : *dernier à écrire gagne*. Pense à « Récupérer » avant de travailler sur un autre appareil.

## Ce que fait l'application
- **Programmes** : nom, description, objectif (force, hypertrophie, endurance, explosivité, conditionnement, perte de poids, ou personnalisé), durée, séances/semaine, **planning hebdomadaire**, plusieurs séances, modèles (Full Body, Upper/Lower, PPL, Force + Conditioning).
- **Blocs** par séance : échauffement, force/hypertrophie (séries, fourchette de reps, charge, repos, RPE, objectif), superset, circuit (tours, repos), cardio/conditioning (durée, distance, intervalles), WOD, bloc libre. Chaque bloc : nom, description, ↑/↓, duplication, suppression avec confirmation, **sauvegarde automatique**, **aperçu** de la séance (copiable).
- **WOD** : AMRAP, EMOM, FOR TIME, ROUNDS FOR TIME, CHIPPER, TABATA, personnalisé. Créables dans une séance ou **seuls** (onglet Programmes › ⚡ WOD) puis lancés directement ou ajoutés à une séance. Écran dédié par format (compte à rebours, tours, minute en cours, effort/récup, chrono, score).
- **Séance** : bloc en cours, séries à valider, **charges réellement utilisées** (jamais écrasées par le plan), repos automatique avec bip + vibration, reprise d'une séance interrompue, séance libre.
- **Historique, statistiques** (séances/semaine, courbe de charge max par exercice, records et 1RM estimé), **49 exercices** dont conditioning/WOD, exercices personnalisés sans doublon.
- Timers calculés avec des **horodatages** : exacts même après mise en veille de l'écran.

## Sécurité — à lire
- Chiffrement dans le navigateur : le dépôt, GitHub ou l'hébergeur ne voient **que du texte chiffré**. AES-GCM détecte aussi toute altération du fichier.
- **La force de la protection = la force de ta phrase secrète.** Le code de l'appli est public ; si ton `data.enc.json` l'est aussi (dépôt public / Pages), n'importe qui peut tenter de deviner la phrase hors ligne (PBKDF2 ralentit, ne protège pas une phrase faible). Utilise **5 mots aléatoires ou plus**, ou un dépôt privé.
- L'historique Git conserve les anciennes versions du fichier (chiffrées avec la phrase de l'époque) : si tu changes de phrase, les anciens commits restent lisibles avec l'ancienne.
- « Se souvenir sur cet appareil » garde la clé dérivée (pas la phrase) dans le navigateur : à décocher sur un appareil partagé. Le bouton 🔒 l'oublie.
- Perdre la phrase = perdre les données (aucune récupération possible). Garde-la dans un gestionnaire de mots de passe.

## Limites connues
- Pas de fusion entre appareils (dernier export gagne) ; un seul utilisateur.
- Pas de glisser-déposer : boutons ↑ ↓ pour réordonner blocs et exercices.
- Les alarmes ne sonnent pas si le navigateur est complètement suspendu écran verrouillé (limite du web) : garde l'écran allumé pendant un WOD (l'appli demande le « wake lock » quand le navigateur le permet). Pour de vraies alarmes en arrière-plan, utilise la version Android (Capacitor) du projet complet.
- Les statistiques sont calculées dans le navigateur (suffisant jusqu'à plusieurs milliers de séances).
- Un très gros historique allonge le fichier (≈ 1 Ko par séance chiffrée) : sans souci pour des années d'entraînement.

## Tests
```
node --test tests/vault.test.mjs                  # chiffrement : aller-retour, mauvaise phrase, altération
python -m http.server 8801 &  python tests/e2e.py # parcours complet dans Chromium (pip install playwright)
```

## Nouveautés
- **Course à pied** : type (fondamentale, classique, fractionné, tapis), temps, distance, allure moyenne (calculée, modifiable), FC moyenne, calories.
- **Natation** : nage (crawl par défaut), temps, distance, allure /100 m, FC moyenne, calories.
- **Stats** : une courbe course et une courbe natation (allure, distance, temps, FC, calories ; filtre par type / nage).
- **Exercices perso** modifiables (✎ dans le sélecteur ou Réglages › Mes exercices). Choisir le type « Course à pied » ou « Natation » active les champs dédiés.
- **Accueil** : planning mensuel (vert = faite, violet = prévue). Les séances prévues viennent du planning hebdo des programmes ou d'un ajout manuel (touche un jour › Planifier).
- Tests : `python tests/e2e_cardio.py` (serveur sur le port 8801).
- **Partage** : bouton « 📤 Partager » sur une séance terminée → texte modifiable, envoi WhatsApp ou copie.
- **Courbe de charge** : Réglages › Courbe de charge (types de blocs comptés + mots à exclure, ex. « back off ») et case « Compter dans la courbe de charge » sur chaque bloc.
