# Soirée jeux de Noël

Une page de jeux pour la famille, affichée sur la télé (PC portable en HDMI). Chaque joueur scanne un QR code et joue sur son téléphone, sans compte ni application.

**3 jeux** : Quiz de Noël (20 questions tirées parmi 30) · Escape game « Le Grinch a volé la hotte » en 10 coffres (indice disponible au bout de 30 secondes) · Photos de famille : trouver l'année puis le mois. Puis un classement final avec podium.

Sans configuration, la page marche déjà en **mode télé** (on joue à la souris, les points se donnent avec les boutons + et −). Pour les téléphones, il faut Firebase (gratuit, 10 minutes, une seule fois).

## Étape 1 · Créer la base Firebase (pour les téléphones)

1. Va sur https://console.firebase.google.com et connecte-toi avec ton compte Google.
2. **Créer un projet** → nom : `jeux-noel` → tu peux désactiver Google Analytics → Créer.
3. Menu de gauche : **Créer** → **Realtime Database** → **Créer une base de données** → emplacement **Belgique (europe-west1)** → choisis **Démarrer en mode verrouillé** → Activer.
4. Menu de gauche : **Créer** → **Authentication** → **Commencer** → onglet **Mode de connexion** → **Anonyme** → **Activer** → Enregistrer. (Chaque appareil reçoit ainsi un identifiant secret, sans compte ni mot de passe.)
5. Onglet **Règles** de la Realtime Database : remplace tout par le contenu du fichier `database.rules.json` de ce dépôt, puis **Publier**. Fais-le après l'étape 4, sinon plus rien ne peut se connecter.
6. Retourne sur la page d'accueil du projet (roue crantée → **Paramètres du projet**) → en bas, **Vos applications** → icône **</>** (Web) → surnom `jeux` → **Enregistrer l'application** (pas besoin de Firebase Hosting).
7. Firebase affiche un bloc `const firebaseConfig = { ... }`. Copie tout ce qu'il y a entre les accolades.
8. Sur GitHub, ouvre le fichier `config.js` de ce dépôt → crayon (Modifier) → remplace `window.FIREBASE_CONFIG = null;` par :
   ```js
   window.FIREBASE_CONFIG = { ...ce que tu as copié... };
   ```
   Vérifie que la ligne `databaseURL` est bien là (sinon, copie l'adresse affichée en haut de l'onglet Données de la Realtime Database). Puis **Commit changes**.

> La clé `apiKey` de Firebase n'est pas un secret : elle est faite pour être visible dans une page web. Ce sont les règles qui protègent la partie : seul le PC de la télé pilote le jeu et donne les points, chaque téléphone ne peut envoyer que ses propres réponses, et personne ne peut lire ou effacer les autres joueurs. Le bouton **Fermer les inscriptions** (onglet Joueurs) empêche un inconnu de rejoindre la partie en cours.

## Étape 2 · Mettre la page en ligne avec GitHub Pages

1. Dépôt → **Settings** → **General** → tout en bas **Change visibility** → **Public** (GitHub Pages gratuit demande un dépôt public).
2. **Settings** → **Pages** → Source : **Deploy from a branch** → Branch : `main` / `(root)` → **Save**.
3. Au bout d'une minute, l'adresse s'affiche : `https://<ton-pseudo>.github.io/<nom-du-depot>/`.

## Le soir de Noël

Tout s'adapte à la taille de l'écran : aucune page ne demande de faire défiler (sauf la gestion des photos).


1. Branche le PC à la télé, ouvre l'adresse de la page dans Chrome, clique **Plein écran**.
2. **Code administrateur.** À la première ouverture, la page demande de créer un code (4 caractères minimum). Seul ce code permet de lancer les jeux, les classements et de faire des corrections. Il est redemandé à chaque nouvel onglet. S'il manque un joueur dans une équipe, **le Père Noël 🎅** la complète automatiquement avec la moyenne de ses coéquipiers. Le bouton **Verrouiller** bloque les commandes du PC (la télé reste affichée et les téléphones continuent de jouer). En cas d'oubli, **Code oublié ?** efface le code et la partie en cours.
3. Onglet **🎬 Générique** (à lancer quand tout le monde est installé, son monté) : environ 70 secondes en musique qui présentent la famille, les trois épreuves et les deux équipes. **Passer** ou la touche Échap l'arrête. Les téléphones affichent « regarde la télé ».
4. Onglet **Joueurs** : chacun scanne le QR code et tape son prénom. L'équipe (Rennes ou Lutins) est choisie automatiquement pour équilibrer. Un joueur sans téléphone peut être ajouté à la main.
5. Les jeux ne démarrent que quand l'administrateur clique sur leur bouton de lancement :
   - **Quiz** : 30 secondes par question, chrono visible sur la télé et sur les téléphones. La télé montre en direct qui a répondu (✓) et qui n'a pas encore répondu (…). La réponse s'affiche à la fin des 30 s, ou dès que tout le monde a répondu. L'administrateur passe à la question suivante.
   - **Le plus proche gagne** : 10 questions dont la réponse est un nombre, 30 secondes. Le plus proche marque 3 points, le 2e 2 points, le 3e 1 point.
   - **Vrai ou faux** : 10 affirmations, 15 secondes chacune, 1 point par bonne réponse.
   - **Escape game** : pas de chrono. Le bouton indice s'active 30 s après l'arrivée sur un coffre. Après un mauvais code, l'équipe est bloquée 10 s.
   - **Photos** : la liste des photos est cachée pour ne rien dévoiler ; le bouton **Ajouter ou modifier les photos** redemande le code administrateur. 30 secondes par photo pour choisir l'année et le mois, puis plus aucune réponse n'est acceptée. La date s'affiche dès la fin du chrono, ou dès que tout le monde a répondu. La photo reste affichée : l'administrateur passe à la suivante quand il veut.
6. À la fin de chaque jeu, l'administrateur lance le **classement provisoire** (bouton en fin de jeu, ou onglet **Classement provisoire** à tout moment) : scores des équipes, podium individuel (1er, 2e, 3e) puis les autres joueurs.
6. L'onglet **Classement final** demande une confirmation avant de lancer la cinématique, pour éviter un lancement par erreur. Après le récap du 3e jeu, le bouton **Place à la grande révélation finale** lance le grand final (environ 30 secondes, avec le son) : traîneau du Père Noël, aurore boréale, joueurs révélés du dernier au 4e, roulements de tambour, podium, feux d'artifice, puis l'équipe gagnante. Pendant le suspense, les téléphones cachent les scores. Elle se relance depuis l'onglet **Classement final**.
7. **Corrections** (bouton en haut) : retirer ou ajouter des points à un joueur, taper directement son score, le changer d'équipe (⇄), le retirer de la partie (2 clics), ou donner un bonus/malus à une équipe.
8. **Nouvelle partie (scores à zéro)** garde les joueurs et remet les scores à zéro. Le bouton rouge **Nouvelle partie (remise totale à zéro)** supprime aussi tous les joueurs (2 clics) ; les photos sont gardées.
9. Après chaque question du quiz et chaque photo, un petit message cite les prénoms (le plus rapide, une série de bonnes réponses, ceux qui dorment…). Au classement final, chaque joueur reçoit un titre selon ses exploits (As du quiz, Œil de lynx des photos, Briseur de coffres…).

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

Les questions du quiz, du plus proche (`PROCHE`), du vrai ou faux (`VF`) et les énigmes de l'escape game sont dans `data.js` (avec le nombre de questions `QUIZ_NB` et le délai avant l'indice `INDICE_DELAI`, les chronos `QUIZ_CHRONO` et `PHOTO_CHRONO`) : modifie ou ajoute des lignes en gardant le même format. Les prénoms du générique (joueurs et petits) sont dans `FAMILLE`, à la fin de `data.js`.
