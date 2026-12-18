# Soirée jeux de Noël

Une page de jeux pour la famille, affichée sur la télé (PC portable en HDMI). Chaque joueur scanne un QR code et joue sur son téléphone, sans compte ni application.

**3 jeux** : Quiz de Noël (20 questions tirées parmi 30) · Escape game « Le Grinch a volé la hotte » en 10 coffres (indice disponible au bout de 20 secondes) · Photos de famille : trouver l'année puis le mois. Puis un classement final avec podium.

Sans configuration, la page marche déjà en **mode télé** (on joue à la souris, les points se donnent avec les boutons + et −). Pour les téléphones, il faut Firebase (gratuit, 10 minutes, une seule fois).

## Étape 1 · Créer la base Firebase (pour les téléphones)

1. Va sur https://console.firebase.google.com et connecte-toi avec ton compte Google.
2. **Créer un projet** → nom : `jeux-noel` → tu peux désactiver Google Analytics → Créer.
3. Menu de gauche : **Créer** → **Realtime Database** → **Créer une base de données** → emplacement **Belgique (europe-west1)** → choisis **Démarrer en mode verrouillé** → Activer.
4. Onglet **Règles** de la base : remplace tout par le contenu du fichier `database.rules.json` de ce dépôt, puis **Publier**.
5. Retourne sur la page d'accueil du projet (roue crantée → **Paramètres du projet**) → en bas, **Vos applications** → icône **</>** (Web) → surnom `jeux` → **Enregistrer l'application** (pas besoin de Firebase Hosting).
6. Firebase affiche un bloc `const firebaseConfig = { ... }`. Copie tout ce qu'il y a entre les accolades.
7. Sur GitHub, ouvre le fichier `config.js` de ce dépôt → crayon (Modifier) → remplace `window.FIREBASE_CONFIG = null;` par :
   ```js
   window.FIREBASE_CONFIG = { ...ce que tu as copié... };
   ```
   Vérifie que la ligne `databaseURL` est bien là (sinon, copie l'adresse affichée en haut de l'onglet Données de la Realtime Database). Puis **Commit changes**.

> La clé `apiKey` de Firebase n'est pas un secret : elle est faite pour être visible dans une page web. Les règles limitent l'accès au dossier des parties.

## Étape 2 · Mettre la page en ligne avec GitHub Pages

1. Dépôt → **Settings** → **General** → tout en bas **Change visibility** → **Public** (GitHub Pages gratuit demande un dépôt public).
2. **Settings** → **Pages** → Source : **Deploy from a branch** → Branch : `main` / `(root)` → **Save**.
3. Au bout d'une minute, l'adresse s'affiche : `https://<ton-pseudo>.github.io/<nom-du-depot>/`.

## Le soir de Noël

1. Branche le PC à la télé, ouvre l'adresse de la page dans Chrome, clique **Plein écran**.
2. Onglet **Joueurs** : chacun scanne le QR code et tape son prénom. L'équipe (Rennes ou Lutins) est choisie automatiquement pour équilibrer ; le bouton ⇄ change un joueur d'équipe. Un joueur sans téléphone peut être ajouté à la main.
3. Passe d'un jeu à l'autre avec les onglets du haut. À la fin de chaque jeu, une animation annonce le **classement provisoire** : scores des équipes, podium individuel (1er, 2e, 3e) puis les autres joueurs.
4. Après le récap du 3e jeu, le bouton **Place à la grande révélation finale** lance le grand final (environ 30 secondes, avec le son) : traîneau du Père Noël, aurore boréale, joueurs révélés du dernier au 4e, roulements de tambour, podium, feux d'artifice, puis l'équipe gagnante. Pendant le suspense, les téléphones cachent les scores. Elle se relance depuis l'onglet **Classement final**.
4. **Nouvelle partie** remet les scores à zéro et crée un nouveau code de salle.

Les téléphones et le PC doivent avoir internet (le Wi-Fi de la maison suffit).

## Les points

Chaque joueur a son score. Le score d'une équipe est la somme des scores de ses joueurs ; si une équipe a un joueur de moins, elle reçoit pour chaque joueur manquant la moyenne (arrondie) des scores de ses joueurs.

Barème sur 100 points par joueur : quiz 20, escape game environ 20, photos 60 (le dernier jeu, décisif).

- Quiz : 20 questions, 1 point par bonne réponse.
- Escape game : chaque coffre ouvert donne 1 point à chaque joueur de l'équipe, plus 1 point à celui qui a tapé le bon code ; au dernier coffre, chaque joueur gagne 6 points (1re équipe) ou 3 points (2e). Un indice coûte 1 point à celui qui le demande.
- Photos : 20 photos tirées au sort (prévoir au moins 20 photos datées) ; bonne année 1 point, bon mois 1 point, les deux justes 3 points.

## Préparer le jeu des photos

Sur le PC qui sera branché à la télé, ouvre l'onglet **Photos de famille** → **Ajouter des photos**. Choisis des photos JPEG (les photos HEIC d'iPhone ne s'affichent pas dans Chrome : exporte-les en JPEG). La date est lue automatiquement dans la photo ou dans son nom (`IMG_20191224…`) ; les photos encadrées en rouge n'ont pas de date, complète l'année et le mois. Les photos restent dans le navigateur de ce PC : elles ne sont ni envoyées sur Internet ni mises sur GitHub. Prépare-les donc dans le même navigateur que celui du soir de Noël.

## Personnaliser

Les questions du quiz et les énigmes de l'escape game sont dans `data.js` (avec le nombre de questions `QUIZ_NB` et le délai avant l'indice `INDICE_DELAI`) : modifie ou ajoute des lignes en gardant le même format.
