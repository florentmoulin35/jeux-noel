// Contenu des jeux. Modifiez librement : ajoutez des questions, des mots ou des défis.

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
  ["Quelle marque a popularisé le Père Noël tout en rouge dans ses publicités des années 1930 ?", ["Pepsi", "Coca-Cola", "Nestlé", "Kellogg's"], 1, "Expert"],
  ["En quelle année est sorti le film Maman, j'ai raté l'avion ?", ["1986", "1990", "1994", "1998"], 1, "Expert"]
];

// Mimes, dessins, mots interdits : [mot à faire deviner, [3 mots interdits]]
window.CARTES = [
  ["Père Noël", ["barbe", "rouge", "cadeaux"]],
  ["Sapin", ["arbre", "vert", "boules"]],
  ["Renne", ["Rudolph", "animal", "traîneau"]],
  ["Bonhomme de neige", ["carotte", "froid", "blanc"]],
  ["Bûche", ["dessert", "chocolat", "gâteau"]],
  ["Guirlande", ["lumières", "sapin", "décoration"]],
  ["Cheminée", ["feu", "descendre", "bois"]],
  ["Lutin", ["oreilles", "petit", "aider"]],
  ["Traîneau", ["rennes", "glisser", "neige"]],
  ["Étoile", ["ciel", "briller", "sommet"]],
  ["Chaussette", ["pied", "cheminée", "suspendre"]],
  ["Flocon", ["neige", "blanc", "tomber"]],
  ["Patin à glace", ["patinoire", "glisser", "lames"]],
  ["Bataille de boules de neige", ["lancer", "froid", "blanc"]],
  ["Calendrier de l'Avent", ["chocolat", "cases", "décembre"]],
  ["Papier cadeau", ["emballer", "scotch", "déchirer"]],
  ["Huîtres", ["mer", "coquille", "ouvrir"]],
  ["Foie gras", ["canard", "toast", "entrée"]],
  ["Crèche", ["Jésus", "bœuf", "âne"]],
  ["Grinch", ["vert", "voler", "méchant"]],
  ["Maman, j'ai raté l'avion", ["Kevin", "film", "cambrioleurs"]],
  ["La Reine des neiges", ["Elsa", "glace", "Olaf"]],
  ["Ski", ["montagne", "neige", "pistes"]],
  ["Chocolat chaud", ["boire", "tasse", "lait"]],
  ["Pain d'épices", ["biscuit", "bonhomme", "miel"]],
  ["Marché de Noël", ["chalets", "vin chaud", "acheter"]],
  ["Dinde", ["farcir", "volaille", "four"]],
  ["Écharpe", ["cou", "laine", "froid"]],
  ["Gui", ["embrasser", "plante", "Nouvel An"]],
  ["Champagne", ["bulles", "bouteille", "trinquer"]],
  ["Boule à neige", ["secouer", "verre", "flocons"]],
  ["Sucre d'orge", ["canne", "rayé", "bonbon"]],
  ["Feu d'artifice", ["Nouvel An", "ciel", "exploser"]],
  ["Igloo", ["glace", "maison", "Inuit"]],
  ["Pingouin", ["banquise", "oiseau", "noir et blanc"]],
  ["Ours polaire", ["blanc", "pôle", "animal"]],
  ["Hotte du Père Noël", ["sac", "dos", "cadeaux"]],
  ["Clochette", ["sonner", "ding", "Jingle"]],
  ["Raclette", ["fromage", "fondre", "pommes de terre"]],
  ["Luge", ["glisser", "neige", "pente"]]
];

// Roue des défis : [nom court sur la roue, défi complet]
window.DEFIS = [
  ["Opéra", "Chante le refrain de « Vive le vent » comme un chanteur d'opéra."],
  ["Ho ho ho", "Imite le rire du Père Noël. La famille vote : réussi si la majorité lève le pouce."],
  ["Lutin", "Danse 15 secondes comme un lutin survolté."],
  ["Blague", "Raconte une blague. Si au moins une personne rit, c'est gagné !"],
  ["Rimes", "Trouve 5 mots qui riment avec « Noël » en 20 secondes."],
  ["Imitation", "Imite quelqu'un de la famille : les autres doivent deviner qui en 30 secondes."],
  ["Compliments", "Fais un compliment sincère à chaque personne autour de la table."],
  ["Statue", "Reste figé en bonhomme de neige 30 secondes pendant que l'équipe adverse essaie de te faire rire."],
  ["Joker", "Joker ! Rien à faire, le point est pour toi."],
  ["Accent", "Présente le menu du repas avec l'accent de ton choix."],
  ["Fredonne", "Fredonne un chant de Noël bouche fermée : ton équipe doit le trouver en 30 secondes."],
  ["Défi libre", "L'équipe adverse t'invente un petit défi (gentil !) à réaliser tout de suite."]
];

// Escape game « Le Grinch a volé la hotte » : 6 coffres à ouvrir.
// Réponses comparées sans accents, sans espaces, sans majuscules.
window.ENIGMES = [
  { titre: "Coffre 1 · Le traîneau", texte: "Le cadenas du traîneau s'ouvre avec un nombre : multipliez le nombre de rennes du Père Noël (Rudolph compris) par le nombre de Rois mages.", indice: "9 rennes, 3 Rois mages.", rep: ["27"] },
  { titre: "Coffre 2 · La charade", texte: "Mon premier est un mot qui veut dire « à elle ». Mon second est un arbre des forêts des Landes. Mon tout se décore à Noël.", indice: "« Sa » + un arbre aux aiguilles…", rep: ["sapin"] },
  { titre: "Coffre 3 · Le message codé", texte: "Le Grinch a codé ce mot en avançant chaque lettre d'un cran dans l'alphabet : M V U J O. Retrouvez le mot.", indice: "M devient L, V devient U…", rep: ["lutin"] },
  { titre: "Coffre 4 · L'atelier", texte: "Un lutin emballe 3 cadeaux le lundi, 6 le mardi, 12 le mercredi. Combien en emballe-t-il le jeudi ?", indice: "Chaque jour, il en fait le double.", rep: ["24"] },
  { titre: "Coffre 5 · L'anagramme", texte: "Remettez ces lettres dans l'ordre pour trouver ce qui brille en haut du sapin : L O T I E E", indice: "Ça commence par É.", rep: ["etoile"] },
  { titre: "Coffre 6 · La hotte", texte: "Dernier cadenas ! Additionnez les nombres trouvés dans le coffre 1 et le coffre 4.", indice: "27 + 24", rep: ["51"] }
];
