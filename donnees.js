"use strict";
/* Sources consultées en décembre 2026. "" = pratique courante, non rattachée à une source précise. */
const SRC = {
  truMyr: ["Truffaut, myrtillier", "https://www.truffaut.com/myrtillier-plantation-taille-entretien.html"],
  agrobio: ["Agrobio Bretagne, fiche myrtille", "https://www.agrobio-bretagne.org/voy_content/uploads/2022/02/FICHE_TK_MYRTILLE_WEB.pdf"],
  suivi: ["Notre suivi de tes myrtilliers en 2026", ""],
  framb: ["SeLoger, taille du framboisier", "https://edito.seloger.com/materiaux-equipements/autour-jardin/framboisiers-erreurs-de-taille-ruinent-recolte-de-framboises"],
  mure: ["Jardiner Malin, mûre", "https://www.jardiner-malin.fr/fiche/mures-murier.html"],
  cassis: ["Jardiner Malin, cassissier", "https://www.jardiner-malin.fr/fiche/cassissier-cassis.html"],
  aronia: ["Jardiner Malin, aronia", "https://www.jardiner-malin.fr/fiche/aronia.html"],
  fraise: ["Truffaut, fraisiers", "https://www.truffaut.com/comment-planter-fraisiers.html"],
  stolon: ["consoGlobe, fraisiers en automne", "https://www.consoglobe.com/entretenir-les-fraisiers-en-automne-les-preparer-pour-lhiver-cg"],
  pepin: ["SeLoger, taille des fruitiers", "https://edito.seloger.com/materiaux-equipements/autour-jardin/tailler-arbres-fruitiers-article-20029_9.html"],
  vert: ["Jardiner Malin, taille en vert", "https://www.jardiner-malin.fr/fiche/taille-vert-fruitiers.html"],
  draaf: ["DRAAF Centre-Val de Loire, bulletin jardiniers", "https://draaf.centre-val-de-loire.agriculture.gouv.fr/IMG/pdf/Je_protege_mon_jardin_N_7_cle0187a3.pdf"],
  carpo: ["DRAAF Centre-Val de Loire, carpocapse", "https://draaf.centre-val-de-loire.agriculture.gouv.fr/IMG/pdf/Je_protege_mon_jardin_N_4_cle03f5d1.pdf"],
  olive: ["France Olive, cahier de l'oléiculteur 2022", "https://franceolive.fr/wp-content/uploads/2021/11/2022-Cahier-de-l-oleiculteur-sans-certiphyto.pdf"],
  gazon: ["Habitatpresto, semis du gazon (zone 13)", "https://www.habitatpresto.com/mag/jardin/periode-plantation-gazon"],
  tomate: ["consoGlobe, tomates en Méditerranée", "https://www.consoglobe.com/jardin/potager/tomate/quand-planter"],
  semisMed: ["Futura, semis de mai en Méditerranée", "https://www.futura-sciences.com/maison/questions-reponses/jardinage-mai-semer-potager-bio-15536/"],
  concombre: ["Futura, concombre", "https://www.futura-sciences.com/maison/questions-reponses/jardin-concombre-plantation-culture-entretien-9308/"],
  melon: ["Truffaut, melon", "https://www.truffaut.com/melon-varietes-plantation-culture.html"],
  pasteque: ["Futura, pastèque", "https://www.futura-sciences.com/maison/questions-reponses/jardinage-reussir-culture-pasteques-16939/"]
};
const CATS = { taille: "Taille", plant: "Semis et plantation", soin: "Entretien", surv: "Surveillance", recolte: "Récolte" };
const ESPECES = {
  myrtillier: "Myrtillier", framboisier: "Framboisier", cassissier: "Cassissier", murier: "Ronce à mûres", aronia: "Aronia", fraisier: "Fraisier",
  poirier: "Poirier", prunier: "Prunier", abricotier: "Abricotier", olivier: "Olivier",
  tomate: "Tomate", aubergine: "Aubergine", concombre: "Concombre", courgette: "Courgette", melon: "Melon", pasteque: "Pastèque",
  pelouse: "Pelouse", bambou: "Bambou", autre: "Autre plante"
};
const TYPES_ZONE = { pots: "Pots", petits: "Petits fruits", verger: "Verger", potager: "Potager", pelouse: "Pelouse", massif: "Massif ou haie", autre: "Autre" };
/* id, espèce (ou "zone:type"), mois, catégorie, titre, détail, source, continu (1 = tout au long du mois, sans case à cocher) */
const REGLES = [
  ["myr-taille","myrtillier",[2,3],"taille","Taille légère de fin d'hiver","Les 3 premières années, retire seulement le bois mort et les rameaux mal placés.","truMyr"],
  ["myr-fleurs","myrtillier",[3,4],"soin","Décider de garder ou non les fleurs","La fiche professionnelle conseille de supprimer les fleurs les 2 à 3 premières années pour favoriser la pousse. En contrepartie, tu renonces à la récolte de l'année.","agrobio"],
  ["myr-engrais","myrtillier",[3,4],"soin","Reprendre l'engrais pour plantes acidophiles","Sang et Corne et Engrais Hortensias : jamais la même semaine, pour éviter l'excès d'azote. Dose de la notice.","suivi"],
  ["myr-ph","myrtillier",[3,9],"surv","Mesurer le pH du substrat","Cible : 4,5 à 5,5. Note la mesure dans le journal, pot par pot.","suivi"],
  ["myr-paillis","myrtillier",[5],"soin","Remettre 5 cm d'écorces de pin","Le paillage limite les pertes d'eau avant les chaleurs.","suivi"],
  ["myr-eau","myrtillier",[6,7,8],"soin","Arroser tous les jours en période chaude","Environ 2 à 3 L par pot, à l'eau de pluie. Tous les 2 ou 3 jours ne suffit pas et brûle le bord des feuilles.","suivi",1],
  ["myr-otio","myrtillier",[4,5,9,10],"surv","Chercher les encoches d'otiorhynque","Encoches en demi-cercle au bord des feuilles : les larves mangent les racines. Les nématodes se choisissent selon la température du sol indiquée sur la notice.","suivi"],
  ["myr-cuve","myrtillier",[4,5,6,7,8,9,10],"surv","Surveiller les larves de moustique dans la cuve","BTI compatible avec l'arrosage. Dose et renouvellement selon la notice.","suivi",1],
  ["myr-recolte","myrtillier",[6,7,8,9],"recolte","Récolter les myrtilles","De mi-juin à fin septembre environ, selon les 7 variétés.","suivi",1],
  ["myr-hiver","myrtillier",[11,12,1],"soin","Désherber les pots et retirer les feuilles tombées","Arrosage réduit. Pas d'azote avant le printemps.","suivi"],
  ["fra-ete","framboisier",[7,8],"taille","Non remontant : couper les tiges qui ont porté","Juste après la récolte d'été, au ras du sol. Garde les jeunes tiges de l'année.","framb"],
  ["fra-hiver","framboisier",[11,12,1,2],"taille","Remontant : tailler après la dernière récolte","Coupe la partie des tiges qui a fructifié. À vérifier d'abord : tes framboisiers sont-ils remontants, c'est-à-dire avec une 2e récolte en fin d'été ?",""],
  ["fra-chlorose","framboisier",[4,5,6],"surv","Observer la couleur des feuilles","Jaune entre des nervures vertes : manque de fer probable en sol calcaire. Jaune uniforme : plutôt azote ou magnésium.","suivi"],
  ["fra-recolte","framboisier",[6,7],"recolte","Récolter les framboises","Une seconde récolte a lieu en fin d'été ou en automne sur les variétés remontantes.","framb",1],
  ["cas-taille","cassissier",[1,2],"taille","Tailler en fin d'hiver","Rabats les vieilles branches d'environ un tiers et aère le centre.","cassis"],
  ["cas-engrais","cassissier",[3,4],"soin","Apporter un engrais pour fruitiers","Au printemps, dose de la notice.","cassis"],
  ["cas-recolte","cassissier",[6,7],"recolte","Récolter le cassis","Attends que les baies soient bien noires.","cassis",1],
  ["mur-taille","murier",[11,12,1],"taille","Couper au ras du sol les tiges qui ont porté","Garde et palisse les nouvelles pousses de l'année.","mure"],
  ["mur-palis","murier",[5,6],"soin","Palisser les nouvelles tiges","Sépare-les de celles qui portent les fruits : la taille d'hiver sera plus simple.",""],
  ["mur-recolte","murier",[7,8,9],"recolte","Récolter les mûres","Cueille rapidement les fruits mûrs, cela limite aussi la drosophile.","mure",1],
  ["aro-taille","aronia",[2],"taille","Tailler en fin d'hiver","Rabats les vieilles branches d'environ un tiers, aère le centre, retire le bois mort.","aronia"],
  ["aro-eau","aronia",[6,7,8],"soin","Arroser pendant les périodes sèches","Surtout les premières années.","",1],
  ["aro-recolte","aronia",[8],"recolte","Récolter l'aronia","Attends que les baies soient bien noires.","aronia"],
  ["fri-paillis","fraisier",[3,4],"soin","Pailler les fraisiers","Les fruits restent propres et le sol frais.","fraise"],
  ["fri-recolte","fraisier",[4,5,6],"recolte","Récolter les fraises","La durée dépend de la variété : les remontantes produisent plus longtemps.","",1],
  ["fri-stolons","fraisier",[8,9],"taille","Couper les stolons après la récolte","Garde seulement ceux que tu veux replanter.","stolon"],
  ["fri-plant","fraisier",[9,10],"plant","Planter ou renouveler les fraisiers","De mi-août à mi-octobre, septembre étant le mois idéal.","fraise"],
  ["fri-hiver","fraisier",[11],"soin","Retirer les feuilles sèches ou malades","Coupe aussi les derniers stolons avant l'hiver.","stolon"],
  ["poi-taille","poirier",[12,1,2],"taille","Tailler le poirier hors gel","Pendant le repos hivernal, par temps sec.","pepin"],
  ["poi-carpo","poirier",[4,5,6,7],"surv","Surveiller le carpocapse, le ver des poires","Les papillons sortent vers fin avril ou début mai, puis une 2e génération vers la mi-juillet. Repère établi en Centre-Val de Loire : probablement plus tôt en Provence.","carpo",1],
  ["poi-eclair","poirier",[6],"soin","Éclaircir les fruits","Après la chute naturelle de juin, laisse 1 à 2 poires par bouquet.",""],
  ["poi-recolte","poirier",[7,8],"recolte","Récolter les poires Williams","Cueille-les encore fermes et laisse-les mûrir à l'intérieur.",""],
  ["poi-feuilles","poirier",[11],"soin","Ramasser ou broyer les feuilles tombées","La tavelure passe l'hiver sur ces feuilles.","draaf"],
  ["pru-momies","prunier",[12,1],"soin","Retirer les fruits momifiés","Ils transmettent la moniliose d'une année sur l'autre.","draaf"],
  ["pru-recolte","prunier",[7,8,9],"recolte","Récolter les prunes","La date dépend de la variété. Écarte les fruits malades au fur et à mesure.","",1],
  ["pru-taille","prunier",[7,8],"taille","Tailler juste après la récolte","Fin août au plus tard. La taille d'hiver provoque des écoulements de gomme.","vert"],
  ["abr-gel","abricotier",[2,3],"surv","Surveiller le gel pendant la floraison","Un voile peut protéger un petit arbre les nuits à risque.",""],
  ["abr-eclair","abricotier",[4,5],"soin","Éclaircir les fruits trop serrés","Les abricots restants seront plus gros et les branches moins chargées.",""],
  ["abr-recolte","abricotier",[6,7],"recolte","Récolter les abricots","Cueille-les colorés et légèrement souples.","",1],
  ["abr-taille","abricotier",[7,8],"taille","Tailler après la récolte","Dernière intervention fin août. Évite les grosses coupes en hiver.","vert"],
  ["abr-momies","abricotier",[12,1],"soin","Retirer les fruits momifiés et rameaux secs","Ils transmettent la moniliose d'une année sur l'autre.","draaf"],
  ["oli-taille","olivier",[3,4],"taille","Tailler l'olivier","En début de printemps, après les fortes gelées. Une ramure aérée sèche plus vite et résiste mieux à l'œil de paon.","olive"],
  ["oli-paon","olivier",[2,3,8,9],"surv","Chercher l'œil de paon sur les feuilles","Taches rondes en cocarde. Les 2 périodes de protection au cuivre sont fin février à début mars, puis fin août à début septembre. Produit EAJ, dose de la notice.","olive"],
  ["oli-engrais","olivier",[3,4,5],"soin","Fertiliser avant l'été","Principalement de février à mai, en fonction des pluies.","olive"],
  ["oli-mouche","olivier",[6,7,8,9],"surv","Protéger les olives de la mouche","Barrière d'argile dès que les olives atteignent environ 0,8 cm, à renouveler toutes les 3 à 4 semaines.","olive",1],
  ["oli-recolte","olivier",[10,11],"recolte","Récolter les olives","Selon la variété et la maturité. Pas d'arrosage dans les 10 jours qui précèdent.","olive"],
  ["pel-tonte","pelouse",[3,4,5,6,7,8,9,10],"soin","Tondre selon la pousse","Remonte la hauteur de coupe en été : une herbe courte craint plus la sécheresse.","",1],
  ["pel-scar","pelouse",[3,4],"soin","Scarifier si mousse ou feutre","Une fois par an, sur un sol ni détrempé ni sec.",""],
  ["pel-semis1","pelouse",[2,3],"plant","Regarnir les zones nues","Semis possible de février à mi-avril en zone 13. L'automne reste préférable.","gazon"],
  ["pel-semis2","pelouse",[10,11],"plant","Semer ou regarnir la pelouse","Octobre à novembre : la meilleure période en zone 13.","gazon"],
  ["pel-feuilles","pelouse",[11,12],"soin","Ramasser les feuilles mortes","Elles étouffent l'herbe si elles restent en couche.",""],
  ["tom-semis","tomate",[2,3],"plant","Semer les tomates au chaud","De mi-février à début mars, à l'abri.","tomate"],
  ["tom-plant","tomate",[4,5],"plant","Planter les tomates","Dès la mi-avril, si le sol dépasse 12 °C le matin et que les nuits restent au-dessus de 10 °C. Dans l'intérieur de la Provence, il peut encore geler en avril.","tomate"],
  ["tom-tuteur","tomate",[5,6,7],"soin","Attacher les tiges au tuteur","Et supprimer les gourmands si tu conduis les plants sur une ou deux tiges.","",1],
  ["tom-mildiou","tomate",[5,6,9],"surv","Surveiller le mildiou après la pluie","Taches brunes sur feuilles et tiges. Arrose au pied, sans mouiller le feuillage.",""],
  ["tom-recolte","tomate",[7,8,9,10],"recolte","Récolter les tomates","","",1],
  ["aub-semis","aubergine",[2,3],"plant","Semer les aubergines au chaud","Entre 22 et 25 °C pour la levée.",""],
  ["aub-plant","aubergine",[5],"plant","Planter les aubergines","À partir de la mi-mai, quand le sol est bien réchauffé.","semisMed"],
  ["aub-recolte","aubergine",[7,8,9,10],"recolte","Récolter les aubergines","Tant que la peau est brillante.","",1],
  ["con-semis","concombre",[4,5],"plant","Semer les concombres en godets","À l'abri et au chaud.",""],
  ["con-plant","concombre",[5],"plant","Planter les concombres","Vers la mi-mai : ils craignent le gel et demandent au moins 15 °C.","concombre"],
  ["con-recolte","concombre",[7,8,9],"recolte","Récolter les concombres","Sans tarder, sinon la chair se remplit de graines.","concombre",1],
  ["cou-semis","courgette",[4,5],"plant","Semer les courgettes","En godets à l'abri, ou directement en place à partir de la mi-mai.","semisMed"],
  ["cou-plant","courgette",[5],"plant","Planter les courgettes","Une fois les gelées passées.","semisMed"],
  ["cou-oidium","courgette",[7,8,9],"surv","Surveiller l'oïdium","Voile blanc sur les feuilles. Retire les plus atteintes.",""],
  ["cou-recolte","courgette",[6,7,8,9],"recolte","Récolter les courgettes jeunes","Passe tous les 2 ou 3 jours en pleine saison.","",1],
  ["mel-semis","melon",[3,4],"plant","Semer les melons au chaud","Vers 25 °C, à l'abri.","melon"],
  ["mel-plant","melon",[5],"plant","Planter ou semer les melons en place","Une température de 20 °C est nécessaire à la croissance.","melon"],
  ["mel-recolte","melon",[7,8,9],"recolte","Récolter les melons","Quand le pédoncule commence à craqueler.","melon",1],
  ["pas-semis","pasteque",[5],"plant","Semer ou planter les pastèques","Quand les températures dépassent 20 °C.","pasteque"],
  ["pas-recolte","pasteque",[8,9],"recolte","Récolter les pastèques","La face posée au sol doit être bien jaune.","",1],
  ["pot-sol","zone:potager",[3,4],"soin","Préparer le sol du potager","Désherbe, aère sans retourner et apporte du compost mûr.",""],
  ["pot-paillis","zone:potager",[5,6],"soin","Pailler et installer l'arrosage","Pose le paillage sur un sol déjà humide et réchauffé.",""],
  ["pot-plan","zone:potager",[1,2],"soin","Préparer le plan du potager","Change les familles de place : tomates et aubergines ne reviennent pas au même endroit que l'an passé.",""],
  ["pot-fin","zone:potager",[10,11],"soin","Arracher les plants finis et couvrir le sol","Écarte du compost les plants malades. Paillage ou engrais vert pour l'hiver.",""],
  ["bam-paillis","bambou",[5],"soin","Pailler le pied du bambou","Ton Fargesia a souffert de la canicule.",""],
  ["bam-eau","bambou",[6,7,8],"soin","Arroser le bambou en période chaude","Feuilles enroulées : il manque d'eau.","",1]
].map(([id, cible, mois, cat, titre, detail, src, continu]) => ({ id, cible, mois, cat, titre, detail, src, continu: !!continu }));

/* Inventaire de départ, entièrement modifiable dans l'appli. */
function donneesDepart() {
  const z = (id, nom, type, surface, note) => ({ id, nom, type, surface: surface ?? null, note: note || "" });
  const p = (id, zone, nom, espece, variete, nb, note) => ({ id, zone, nom, espece, variete: variete || "", nb: nb ?? null, plante: "", note: note || "", archive: false });
  const d = (id, nom, role, note, azote) => ({ id, nom, role, note: note || "", azote: !!azote, unite: "g", stock: null, seuil: null });
  const myr = [["Chandler","Besoin de 800 à 1 000 h de froid : peut moins produire après un hiver doux."],["Duke","Besoin de 800 à 1 000 h de froid : peut moins produire après un hiver doux."],["Pink Lemonade",""],["Powder Blue",""],["Brightwell",""],["Premier",""],["Sunshine Blue",""]];
  return {
    version: 1,
    zones: [
      z("z-myr","Myrtilliers en pots","pots",null,"Pots arrosés à l'eau de pluie. pH visé : 4,5 à 5,5.\n2026 : chlorose ferrique au printemps, résorbée après soufre et Graferro. En septembre, encoches d'otiorhynque et bords de feuilles brûlés par le manque d'eau. En novembre, encoches toujours visibles."),
      z("z-pet","Petits fruits","petits"), z("z-fra","Fraisiers","petits"), z("z-ver","Verger","verger"),
      z("z-pot","Potager d'été","potager"), z("z-pel","Pelouse","pelouse",600), z("z-mas","Massif","massif")
    ],
    plantes: [
      ...myr.map(([v, n], i) => p("p-myr" + (i + 1), "z-myr", v, "myrtillier", v, 1, n)),
      p("p-framb","z-pet","Framboisiers","framboisier","",null,"En pleine terre, sol calcaire. Petits fruits et feuilles jaunies en 2026."),
      p("p-cas","z-pet","Cassis","cassissier"), p("p-mur","z-pet","Mûres","murier"), p("p-aro","z-pet","Aronia","aronia"),
      p("p-fri","z-fra","Fraisiers","fraisier"),
      p("p-poi","z-ver","Poirier","poirier","Williams"), p("p-pru","z-ver","Prunier","prunier","Violette"), p("p-abr","z-ver","Abricotier","abricotier","Polonais"), p("p-oli","z-ver","Olivier","olivier"),
      p("p-tom","z-pot","Tomates","tomate"), p("p-aub","z-pot","Aubergines","aubergine"), p("p-con","z-pot","Concombres","concombre"), p("p-cou","z-pot","Courgettes","courgette"), p("p-mel","z-pot","Melons","melon"), p("p-pas","z-pot","Pastèques","pasteque"),
      p("p-pel","z-pel","Pelouse","pelouse"), p("p-bam","z-mas","Bambou","bambou","Fargesia robusta 'Campbell'",null,"A souffert de la chaleur et du manque d'eau.")
    ],
    produits: [
      d("d-fer","Graferro EDDHA 6 %","Fer chélaté, contre la chlorose"),
      d("d-sang","Solabiol Sang et Corne","Engrais organique azoté (N 12)","Jamais la même semaine que l'Engrais Hortensias.",true),
      d("d-hort","Solabiol Engrais Hortensias","Engrais NPK 7-4-7 pour plantes acidophiles","Jamais la même semaine que le Sang et Corne.",true),
      d("d-k","Sulfate de potassium","Apport de potassium"), d("d-mg","Sulfate de magnésium (sel d'Epsom)","Apport de magnésium"),
      d("d-s","Soufre","Baisse du pH","Action lente, ralentie par le froid."),
      d("d-bti","BTI","Larves de moustique dans la cuve","Sans effet sur le pH de l'eau.")
    ],
    entrees: [], taches: [], faites: {}, photos: [], sauvegarde: null
  };
}
