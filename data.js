// Contenu des jeux. Modifiez librement : ajoutez des questions, des mots ou des défis.

// Nombre de questions tirées au sort à chaque partie (mélange de Facile, Moyen et Expert)
window.QUIZ_NB = 20;

// Barème sur environ 140 points par joueur : Quiz 20 + Le plus proche 30 + Vrai ou faux 10 + Escape game 20 + Photos 60.
// Quiz : 20 questions × 1 point. Le plus proche : 10 questions, 3 points au plus proche, 2 au 2e, 1 au 3e.
// Vrai ou faux : 10 affirmations × 1 point. Escape game : 10 coffres × 1 point + bonus d'arrivée 6 (ou 3) + bonus de code trouvé (environ 20).
// Photos : PHOTOS_NB photos × 3 points max (année juste 1, mois juste 1, les deux 3) = 60.
window.PHOTOS_NB = 20;

// Quiz : [question, [4 réponses], index de la bonne réponse (0 à 3), niveau]
window.QUIZ = [
  ["Comment s'appelle le renne au nez rouge ?", ["Comète", "Rudolph", "Tonnerre", "Fringant"], 1, "Facile"],
  ["Combien de rennes tirent le traîneau du Père Noël, Rudolph compris ?", ["6", "8", "9", "12"], 2, "Facile"],
  ["De quelle couleur est le Grinch ?", ["Vert", "Bleu", "Rouge", "Violet"], 0, "Facile"],
  ["Comment s'appelle le bonhomme de neige de La Reine des neiges ?", ["Sven", "Olaf", "Kristoff", "Hans"], 1, "Facile"],
  ["Comment s'appelle le garçon oublié dans Maman, j'ai raté l'avion ?", ["Kyle", "Kenny", "Kevin", "Kurt"], 2, "Facile"],
  ["Combien de cases compte un calendrier de l'Avent classique ?", ["12", "24", "25", "31"], 1, "Facile"],
  ["Quel dessert mange-t-on traditionnellement à Noël en France ?", ["La galette", "La bûche", "Le fraisier", "Les crêpes"], 1, "Facile"],
  ["Quel animal se tient près de l'âne dans la crèche ?", ["Le bœuf", "Le cheval", "Le mouton", "Le chameau"], 0, "Facile"],
  ["Sous quelle plante est-on censé s'embrasser ?", ["Le houx", "Le lierre", "Le gui", "Le sapin"], 2, "Facile"],
  ["Quel cadeau mystérieux Harry Potter reçoit-il pour son premier Noël à Poudlard ?", ["Un balai", "Une cape d'invisibilité", "Une baguette", "Un hibou"], 1, "Facile"],
  ["Comment dit-on « Joyeux Noël » en espagnol ?", ["Buon Natale", "Feliz Navidad", "God Jul", "Vrolijk Kerstfeest"], 1, "Facile"],
  ["Que fête-t-on le 6 janvier en mangeant une galette ?", ["La Chandeleur", "L'Épiphanie", "Le Nouvel An", "Mardi gras"], 1, "Facile"],
  ["Quel saint apporte des friandises aux enfants le 6 décembre dans l'Est de la France ?", ["Saint Martin", "Saint Nicolas", "Saint Valentin", "Saint Jean"], 1, "Facile"],
  ["Dans L'Étrange Noël de Monsieur Jack, d'où vient Jack ?", ["La ville de Noël", "La ville d'Halloween", "La ville de Pâques", "La ville de Thanksgiving"], 1, "Facile"],
  ["Lequel de ces noms n'est PAS celui d'un Roi mage ?", ["Gaspard", "Melchior", "Barnabé", "Balthazar"], 2, "Moyen"],
  ["« Vive le vent » est l'adaptation française de quelle chanson ?", ["Let It Snow", "Jingle Bells", "Silent Night", "White Christmas"], 1, "Moyen"],
  ["De quel chant allemand vient « Mon beau sapin » ?", ["Stille Nacht", "O Tannenbaum", "Kling, Glöckchen", "Leise rieselt der Schnee"], 1, "Moyen"],
  ["Dans quel pays se trouve le « village officiel » du Père Noël, à Rovaniemi ?", ["Norvège", "Suède", "Finlande", "Islande"], 2, "Moyen"],
  ["Combien de desserts sert-on traditionnellement à Noël en Provence ?", ["7", "10", "12", "13"], 3, "Moyen"],
  ["Quel ingrédient sucré est essentiel au pain d'épices ?", ["Le sirop d'érable", "Le miel", "La mélasse", "Le caramel"], 1, "Moyen"],
  ["Quel chanteur a créé « Petit Papa Noël » ?", ["Charles Aznavour", "Tino Rossi", "Johnny Hallyday", "Yves Montand"], 1, "Moyen"],
  ["Comment dit-on « Joyeux Noël » en allemand ?", ["Frohe Weihnachten", "God Jul", "Buon Natale", "Wesołych Świąt"], 0, "Moyen"],
  ["Dans quelle ville est né Jésus selon la tradition ?", ["Nazareth", "Jérusalem", "Bethléem", "Jéricho"], 2, "Moyen"],
  ["Quel compositeur a écrit le ballet Casse-Noisette ?", ["Mozart", "Tchaïkovski", "Beethoven", "Vivaldi"], 1, "Expert"],
  ["Quel pays offre chaque année le grand sapin de Trafalgar Square, à Londres ?", ["Norvège", "Canada", "Danemark", "Écosse"], 0, "Expert"],
  ["Saint Nicolas était évêque de quelle ville ?", ["Rome", "Myre", "Bari", "Antioche"], 1, "Expert"],
  ["Dans Le Père Noël est une ordure, quelle actrice joue Thérèse ?", ["Josiane Balasko", "Marie-Anne Chazel", "Anémone", "Valérie Lemercier"], 2, "Expert"],
  ["Quand les orthodoxes russes fêtent-ils Noël ?", ["Le 24 décembre", "Le 25 décembre", "Le 1er janvier", "Le 7 janvier"], 3, "Expert"],
  ["En quelle année est sorti le film Maman, j'ai raté l'avion ?", ["1986", "1990", "1994", "1998"], 1, "Expert"]
];

// Escape game « Le Grinch a volé la hotte » : 10 coffres à ouvrir.
// L'indice ne peut être demandé qu'après INDICE_DELAI secondes sur un coffre.
window.INDICE_DELAI = 30;
// Après un mauvais code, l'équipe attend BLOCAGE_ERREUR secondes avant de réessayer.
window.BLOCAGE_ERREUR = 10;
// Chronos (en secondes) : quiz par question, photos par photo.
window.QUIZ_CHRONO = 30;
window.PHOTO_CHRONO = 30;
// Réponses comparées sans accents, sans espaces, sans majuscules.
window.ENIGMES = [
  { titre: "Coffre 1 · Le traîneau", texte: "Le cadenas du traîneau s'ouvre avec un nombre : multipliez le nombre de rennes du Père Noël (Rudolph compris) par le nombre de Rois mages.", indice: "9 rennes, 3 Rois mages.", rep: ["27"] },
  { titre: "Coffre 2 · La première charade", texte: "Mon premier est un mot qui veut dire « à elle ». Mon second est un arbre des forêts des Landes. Mon tout se décore à Noël.", indice: "« Sa » + un arbre aux aiguilles…", rep: ["sapin"] },
  { titre: "Coffre 3 · Le message codé", texte: "Le Grinch a codé ce mot en avançant chaque lettre d'un cran dans l'alphabet : M V U J O. Retrouvez le mot.", indice: "M devient L, V devient U…", rep: ["lutin"] },
  { titre: "Coffre 4 · L'atelier", texte: "Un lutin emballe 3 cadeaux le lundi, 6 le mardi, 12 le mercredi. Combien en emballe-t-il le jeudi ?", indice: "Chaque jour, il en fait le double.", rep: ["24"] },
  { titre: "Coffre 5 · L'anagramme", texte: "Remettez ces lettres dans l'ordre pour trouver ce qui brille en haut du sapin : L O T I E E", indice: "Ça commence par É.", rep: ["etoile"] },
  { titre: "Coffre 6 · La deuxième charade", texte: "Mon premier roule sur des rails. Mon second coule du robinet. Mon tout glisse sur la neige, tiré par des rennes.", indice: "Train + eau…", rep: ["traineau"] },
  { titre: "Coffre 7 · Le calendrier", texte: "Combien de jours faut-il attendre entre le 25 décembre et le 1er janvier ?", indice: "Comptez sur vos doigts : 26, 27, 28…", rep: ["7"] },
  { titre: "Coffre 8 · Le miroir du Grinch", texte: "Le Grinch a écrit ce mot à l'envers : U A E D A C. Remettez-le à l'endroit.", indice: "Lisez de droite à gauche.", rep: ["cadeau"] },
  { titre: "Coffre 9 · La tournée", texte: "Le Père Noël passe dans 8 rues. Chaque rue a 5 maisons, et chaque maison 2 enfants. Combien d'enfants reçoivent un cadeau ?", indice: "8 × 5 × 2", rep: ["80"] },
  { titre: "Coffre 10 · La hotte", texte: "Dernier cadenas ! Additionnez les nombres trouvés dans les coffres 1, 4 et 7.", indice: "27 + 24 + 7", rep: ["58"] }
];

// Générique d'ouverture : la famille (dans l'ordre d'apparition) et les tout-petits.
window.FAMILLE = {
  titre: "Le Noël des Moulin",
  annee: "2026",
  joueurs: ["Christine", "Franck", "Amandine", "Guillaume", "Florent", "Elise", "Romane", "Lou"],
  petits: ["Louis", "Albane"]
};

// Jeu 2 « Le plus proche gagne » : chacun tape un nombre, les plus proches marquent 3, 2 et 1 points.
// [question, bonne réponse (nombre), unité affichée après le nombre, anecdote]
window.PROCHE_NB = 10;
window.PROCHE_CHRONO = 30;
window.PROCHE = [
  ["Dans la chanson « Les douze jours de Noël », combien de cadeaux reçoit-on en tout ?", 364, "cadeaux", "1 le 1er jour, 1 + 2 le 2e, 1 + 2 + 3 le 3e… presque un cadeau par jour de l'année !"],
  ["Combien pèse un renne mâle adulte, en moyenne ?", 150, "kg", "Entre 100 et 180 kg environ : il en faut, des muscles, pour tirer un traîneau !"],
  ["Combien d'ampoules LED décorent le sapin du Rockefeller Center, à New York ?", 50000, "ampoules", "Plus de 50 000 LED multicolores, sur près de 8 km de guirlandes."],
  ["Combien de cristaux Swarovski recouvrent l'étoile au sommet du sapin du Rockefeller Center ?", 3000000, "cristaux", "3 millions de cristaux, sur une étoile de 400 kg !"],
  ["Quelle hauteur faisait le sapin du Rockefeller Center à New York en 2025 ?", 23, "mètres", "75 pieds, soit environ 23 mètres : un épicéa de Norvège de 11 tonnes."],
  ["En quelle année Coca-Cola a-t-il publié sa première publicité avec le Père Noël tout en rouge, dessiné par Haddon Sundblom ?", 1931, "", "Sundblom a dessiné le Père Noël de Coca-Cola de 1931 à 1964."],
  ["En quelle année Tino Rossi a-t-il chanté « Petit Papa Noël » pour la première fois ?", 1946, "", "La chanson a été créée pour le film « Destins ». C'est l'un des disques les plus vendus en France."],
  ["En quelle année est sorti le film « Le Père Noël est une ordure » ?", 1982, "", "D'abord une pièce de théâtre de la troupe du Splendid, jouée dès 1979."],
  ["En quelle année Tchaïkovski a-t-il présenté le ballet « Casse-Noisette » pour la première fois ?", 1892, "", "Première à Saint-Pétersbourg, en décembre 1892."],
  ["En quelle année La Poste a-t-elle créé le secrétariat du Père Noël, qui répond aux lettres des enfants ?", 1962, "", "Françoise Dolto a écrit la première réponse du Père Noël."]
];

// Jeu 3 « Vrai ou faux de Noël » : 1 point par bonne réponse.
// [affirmation, true si c'est vrai, explication]
window.VF_NB = 10;
window.VF_CHRONO = 15;
window.VF = [
  ["Le Père Noël a une adresse officielle en France et il répond aux lettres.", true, "Vrai ! Le secrétariat du Père Noël de La Poste répond à chaque lettre depuis 1962."],
  ["Rudolph, le renne au nez rouge, a été inventé pour un grand magasin.", true, "Vrai ! Il est né en 1939 dans un livret offert aux clients du magasin Montgomery Ward."],
  ["Les rennes femelles n'ont pas de bois.", false, "Faux ! Chez les rennes, les femelles ont aussi des bois, et elles les gardent tout l'hiver."],
  ["Le gui pousse dans la terre, au pied des arbres.", false, "Faux ! Le gui pousse sur les branches des arbres, dont il puise la sève."],
  ["« Jingle Bells » a été la première chanson jouée depuis l'espace.", true, "Vrai ! En 1965, les astronautes de Gemini 6 l'ont jouée avec un harmonica et des grelots."],
  ["En Australie, Noël tombe en plein été.", true, "Vrai ! On y fête souvent Noël à la plage."],
  ["Au Japon, beaucoup de familles mangent du poulet frit KFC à Noël.", true, "Vrai ! Une tradition née d'une publicité des années 1970."],
  ["Le Grinch déteste Noël parce qu'il est allergique aux sapins.", false, "Faux ! Son cœur est deux fois trop petit."],
  ["La bûche de Noël était à l'origine un vrai morceau de bois.", true, "Vrai ! On faisait brûler une grosse bûche dans la cheminée pendant la nuit de Noël."],
  ["Les Rois mages arrivent à la crèche le 25 décembre.", false, "Faux ! On fête leur arrivée le 6 janvier, à l'Épiphanie."],
  ["Le Père Noël a toujours été habillé en rouge.", false, "Faux ! Avant le XXe siècle, on le dessinait aussi en vert, en bleu ou en brun."],
  ["« La Reine des neiges » de Disney s'inspire d'un conte d'Andersen.", true, "Vrai ! Le conte d'Andersen date de 1844."],
  ["Les sapins de Noël perdent toutes leurs aiguilles en hiver.", false, "Faux ! Le sapin reste vert toute l'année, c'est pour ça qu'il est devenu un symbole de Noël."],
  ["Le premier sapin de Noël décoré connu est mentionné en Alsace.", true, "Vrai ! Un texte de Sélestat en parle dès 1521."]
];
