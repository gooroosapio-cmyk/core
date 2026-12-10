# BYAKUGAN - Cadrage UI / UX V1  
Carnet modulaire | Référence de conception pour Claude | 7 décembre 2026  
  
## 1. Mandat et ordre de référence  
La direction retenue par le propriétaire est le carnet modulaire. Ce dossier décrit l’interface, les parcours et les composants ; il complète BYAKUGAN_Cahier_des_charges_V1.md du 7 décembre 2026. Il ne remplace aucune règle métier. En cas d’écart : règle fonctionnelle du cahier des charges pour les calculs ; présent document pour l’interface ; tokens et textes du catalogue pour l’exécution ; images générées pour l’ambiance. Une petite erreur de texte dans une image ne devient jamais une exigence.  
Le dossier est une spécification et une référence visuelle. Il ne constitue ni une PWA opérationnelle, ni une preuve de persistance, de fonctionnement hors ligne ou de synchronisation. Les chiffres et états des maquettes sont fictifs. Les anciens projets ne sont pas activés. Les valeurs physiques ou financières historiques ne sont pas reprises comme données actuelles.  
  
## 2. Intention et principes de conception  
Un carnet personnel où les pensées deviennent consultables et où les engagements débouchent sur des résultats documentés. La texture donne de la présence, la hiérarchie indique quoi faire. Une mission principale, au plus deux secondaires. Les routines restent à part. La capture ne demande qu’un contenu ; le classement et les champs secondaires peuvent attendre.  
Chaque page met en évidence une action principale. Les menus secondaires contiennent modifier, archiver et consulter l’historique. Les opérations destructrices sont éloignées des actions quotidiennes. Aucun fil infini, badge culpabilisant ni score global de personne. Le carnet doit encourager une sortie vers l’action réelle.  
Écriture presque manuscrite pour titres de pages, petites annotations et intertitres. Texte courant, formulaires, dates, unités, calculs et graphiques en sans-serif. Les longues explications restent lisibles et sélectionnables. Jamais de donnée importante uniquement incorporée à une image.  
  
## 3. Architecture et navigation  
Les six organes de premier niveau sont PILOT, VISION, ATLAS, IDEAS, RHYTHM, EVOLUTION. Les six piliers Cognition, Knowledge, Discipline, Business, Finance et Body sont des filtres transversaux et non six espaces supplémentaires. Finance et Body sont des volets d’EVOLUTION ; compétences, sources, révisions et graphe sont rattachés à ATLAS ; décisions à IDEAS. CORE LINK, recherche, capture, boîte de réception, profil, paramètres et synchronisation sont des utilitaires transversaux.  
Sur écran large : rail de navigation de 176 à 208 px ; zone centrale ; inspecteur de 300 à 360 px lorsque le contexte le justifie. Sur écran étroit : PILOT, ATLAS, IDEAS et Plus en barre inférieure ; Plus ouvre VISION, RHYTHM, EVOLUTION et les utilitaires. La barre de six entrées visible dans certaines explorations est une simplification visuelle, à remplacer par cette navigation à quatre entrées lors de l’implémentation.  
Agir / Panorama sont deux perspectives sur la même base. Changer de mode conserve objet sélectionné, filtres, position utile, brouillon et session. Agir privilégie le prochain pas et les échéances ; Panorama privilégie la consultation et les liens. Le mode ne modifie pas le statut des objets.  
Capture et recherche restent accessibles partout. Depuis une fiche, un lien ouvre la fiche liée dans l’inspecteur ou une page enfant ; Retour restaure le contexte initial. Un fil d’Ariane apparaît à partir du second niveau. Les sous-onglets restent propres à leur organe.  
  
## 4. Système visuel et dimensions  
Base claire : fond #F6F3EB ; cartes #FFFCF6 ; texte #222422 ; texte secondaire #62645F ; séparateurs #D5D3CC. Base sombre : fond #191B20 ; cartes #242730 ; texte #F4F1EA ; secondaire #BEC1C8 ; séparateurs #555A66. Le fond reçoit un pointillé discret, désactivable ; aucun grain à forte opacité derrière les nombres.  
Accent par défaut violet #6750A4, surface douce #E8DFF5. Alternative sauge #3F6B55, surface #DFE8D5. Alternative bleu #2F6393, surface #DCE9F1. En sombre, accents respectifs #C5B4F1, #A5CFB2, #A8C9F0 ; fonds doux respectifs #393249, #2D3B32, #293945. Les boutons clairs utilisent du texte blanc ; les boutons sombres sur accent pastel utilisent du texte #191B20.  
Le jaune doux indique une zone d’attention ou de priorité, le lilas une zone de connaissance, le bleu une zone de mesure et le vert une zone de routine. Ces rôles de surface ne changent pas la sémantique des alertes. Couleurs sémantiques claires : réussite #2D6A48 ; avertissement #7A5300 ; erreur #B32632 ; information #2F6393. En sombre : réussite #A5CFB2 ; avertissement #F1D38D ; erreur #FFB4BA ; information #A8C9F0. Chaque état porte aussi un mot ou un symbole.  
Échelle d’espacement : 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 px. Marges de contenu : 16 px étroit, 24 px intermédiaire, 32 px large. Cartes rayon 16 px ; champs et boutons 10 px ; dialogues 20 px. Ombre faible, jamais l’unique délimitation en sombre. Cibles tactiles au moins 44 × 44 px ; séparation 8 px. Icônes grille 24 px, trait 1,8 px, terminaisons rondes.  
Typographie fournie : DejaVu Sans pour le corps, Z003 Medium Italic pour l’accent manuscrit. Ce choix permet une référence autonome et reproductible ; il ne constitue pas une police manuscrite personnelle. Corps 16 px avec interligne 1,5 ; secondaire 14 px ; titre de page 36 à 44 px ; titre de carte 24 à 28 px ; chiffres 28 à 44 px. Titres très courts, sans grandes capitales manuscrites. Ne pas utiliser de taille inférieure à 12 px pour une information utile. Les fichiers de polices sont accompagnés de leurs notices disponibles.  
  
## 5. Paramètres d’apparence  
Paramètres > Apparence présente trois boutons radio nommés Violet, Sauge, Bleu, puis trois options de mode Clair, Sombre, Système. Le choix d’une couleur et celui d’un mode sont indépendants. Clair et Sombre donnent les six combinaisons demandées ; Système ajoute un comportement qui suit le téléphone. État initial : Violet et Clair ; l’utilisateur peut choisir Système.  
Un aperçu montre mission, champ, badge, graphique et bouton avant validation. Une sélection met à jour l’aperçu immédiatement ; Appliquer confirme la préférence ; Annuler restaure la valeur précédemment confirmée. Aucune perte de saisie ni réinitialisation de navigation. La préférence fonctionne localement ; si synchronisation des préférences est ultérieurement retenue, son périmètre doit être explicite. Dans la référence HTML, les sélecteurs sauvegardent immédiatement leur préférence locale : cette différence de démonstration est connue.  
En mode Système, un changement d’apparence du téléphone actualise les surfaces sans recharger la page. Les graphiques, menus, dialogues, champs, écrans vides et focus utilisent tous les tokens du mode. Le logo utilise une variante claire sur sombre, sans filtre qui altère les couleurs du fichier. Les données et les états métier ne dépendent jamais du thème.  
Options complémentaires : taille de texte standard/grande ; réduire les animations ; atténuer la texture. Une grande taille conserve les libellés complets et permet le retour à la ligne. Pas de sélecteur arbitraire de couleurs dans cette V1 : trois choix cohérents seulement.  
  
## 6. Composants et règles d’interaction  
Bouton primaire : un par zone de décision ; libellé avec verbe et résultat. Secondaire : alternative non destructive. Tertiaire : navigation ou détail. Destructif : couleur erreur, texte explicite et confirmation adaptée. Chargement : libellé conservé, progression visible, soumission empêchée deux fois ; en cas d’erreur, contenu conservé et Réessayer. Un bouton désactivé doit expliquer le prérequis manquant à proximité.  
Champ : libellé permanent au-dessus, aide éventuelle, unité visible, erreur au niveau du champ. Le placeholder n’est jamais le seul libellé. Facultatif et obligatoire sont explicites. Les dates distinguent date effective et date de saisie. Les unités et la provenance sont présentes sur les mesures. Une valeur inconnue est vide ou À renseigner ; jamais zéro imposé.  
Carte : titre, contexte, valeur ou état, date/source si nécessaire, action, menu secondaire. La carte peut ouvrir le détail mais ses boutons gardent une cible distincte. Ne pas rendre toute une carte à la fois éditable et déplaçable sans prise de déplacement séparée.  
Liste/détail : sélection avec contour et état accessible ; sur écran large la fiche reste visible ; sur étroit elle s’ouvre en page enfant. Un changement de fiche conserve le brouillon ou propose explicitement son traitement. Les formulaires longs utilisent des groupes courts et peuvent être sauvegardés en brouillon.  
Fenêtre et volet : capture en volet latéral large ou feuille basse étroite ; fond préservé, clavier géré, titre et fermer explicites. Le focus entre dans la fenêtre, reste dedans puis revient au déclencheur. Un contenu non vide est sauvegardé comme brouillon avant fermeture ; une confirmation n’est nécessaire que si une suppression effective est demandée.  
Retour d’action : confirmation discrète Enregistré localement ; état réseau séparé. Une archive réversible propose Annuler. Une purge définitive liste les conséquences et exige une confirmation distincte. Aucun message de réussite si l’écriture a échoué.  
Grille de routines : Standard, Avancé, Minimum, Repos, Protégé, Manqué, Inconnu, À venir et Due portent un libellé complet dans le détail. En grille : coche, double coche, demi-cercle, tiret, bouclier, croix, point d’interrogation, point vide, point plein ; légende accessible. Protégé n’est pas accompli. Inconnu n’est pas échec confirmé.  
Graphique : titre, unité, période, couverture et source ; données absentes matérialisées par des lacunes ; accès au tableau des valeurs. La moyenne n’est affichée que sur les données valides. Une correction met à jour les vues sans effacer son origine. La comparaison P0 reste descriptive ; les corrélations avancées appartiennent à P1.  
Graphe : voisinage direct, liens typés et légende ; sélectionner un nœud ouvre sa fiche ; ajouter un lien exige cible et type. Proposé et validé sont distincts. Zoom et recentrage accessibles au bouton, pas seulement au geste. Un petit graphe utile est prioritaire sur une carte globale illisible.  
  
## 7. Parcours de référence  
Pensée : Capturer > garder le texte > boîte de tri > clarifier > convertir en brouillon lié > activer si souhaité > action > résultat et preuve. Aucune tâche n’apparaît par simple sauvegarde d’une pensée.  
Apprentissage : Source > concept provisoire > reformulation > question et correction > validation J0 > J+1/3/7/14/30 > réponse avant aide > évaluation > application documentée. Si partiel ou incorrect, consolidation le lendemain ; les jalons initiaux restent ancrés à J0. Plusieurs retards regroupés ne créent pas plusieurs réussites fictives.  
Action : Mission PILOT > démarrer > pause/reprise > capturer sans quitter > clôturer avec résultat > preuve selon critère > mise à jour des vues admissibles. Terminer le minuteur ne suffit pas à accomplir l’action.  
Routine : choisir règle et date effective > aperçu des occurrences > activation > saisie quantité/niveau > validation unique > série et taux dérivés. Repos hors dénominateur ; minimum et protection identifiés ; inconnus conservés.  
CORE : choisir contexte > vérifier inclusions > copier/exporter > échange extérieur volontaire > importer > prévisualiser > accepter/modifier/refuser > appliquer la sélection une seule fois. Aucune connexion à ChatGPT ni abonnement API présumé. FIN et BODY détaillés exclus par défaut.  
Reprise : montrer les écarts connus et inconnus > demander l’obstacle facultatif > choisir une action de 5 min > proposer une répartition plafonnée > appliquer uniquement le choix validé. Ne pas effacer les retards ni remettre les historiques à zéro.  
  
## 8. Adaptation au Fold et accessibilité  
Fenêtre étroite sous environ 700 px : une colonne, navigation basse à quatre entrées, fiche pleine largeur, clavier sans masquer le bouton principal. De 700 à 1099 px : rail compact et deux colonnes si chaque carte garde une largeur suffisante. À partir de 1100 px : liste/détail ou contexte/résultat. Ces seuils sont des points de départ à tester selon le contenu et la taille de police, pas une détection matérielle du Fold.  
Conserver session, route, sélection, brouillon et défilement utile au pliage, à la rotation et au passage en écran partagé. Les tableaux se transforment en cartes ou offrent un défilement local nommé. Aucun débordement horizontal de toute la page. Les actions par glisser-déposer possèdent une alternative menu/bouton.  
Objectif de contraste : texte courant 4,5:1, grands caractères 3:1, éléments d’interface et focus 3:1. Vérifier chaque paire réellement utilisée dans les six thèmes ; ne pas déduire l’accessibilité d’une palette seule. Navigation clavier complète, ordre cohérent, focus visible, libellés lecteurs d’écran, erreurs liées aux champs, statut d’enregistrement annoncé sans spam. Zoom 200 % et texte agrandi sans perte de contenu. Animations 120 à 180 ms, désactivées si réduction demandée. Ne pas compter sur l’animation pour comprendre un état.  
  
## 9. États réseau, données et confidentialité  
Distinguer Local seul, Hors ligne, En attente, Synchronisé à telle date, Erreur et Conflit. En hors ligne : la capture reste ouverte et les opérations locales essentielles restent accessibles après installation réussie ; un élément externe non téléchargé indique son indisponibilité. Le présent dossier ne prouve pas ce comportement, à vérifier sur la PWA réelle.  
Un conflit présente version locale, version distante, date et champs en désaccord. Fusion possible des champs compatibles, choix explicite sinon. Pas de bouton global qui écrase silencieusement. Une restauration donne un aperçu des objets, erreurs, doublons et conflits avant application. Un import répété ne crée pas de doubles événements.  
Par défaut, aucune donnée sensible préremplie ; visibilité CORE contrôlée par catégorie et objet ; confidentialité avant export. Un verrou visuel ne doit jamais être présenté comme garantie de chiffrement. Un refus de notifications laisse les échéances accessibles dans le carnet.  
  
## 10. Périmètre de livraison et prolongements  
Les 40 vues sont des familles d’écrans de la V1, avec sous-onglets et variantes d’état. Elles couvrent les parcours P0 du cahier des charges, pas toutes les combinaisons possibles de données. Les transactions détaillées, transferts, placement libre d’idées, graphe étendu, corrélations et expériences enrichies sont P1. La recherche sémantique et l’IA intégrée sont P2. Aucun bouton de fonction non livrée ne doit donner une fausse impression de disponibilité.  
Les images générées sont des références d’ambiance détaillées ; leurs textes secondaires peuvent varier. Le catalogue numéroté et le cadrage fixent les libellés, R01–R10, priorités et règles. Les fichiers de référence HTML/CSS ne sont pas le produit : seuls navigation de catalogue et choix d’apparence servent à explorer les vues ; formulaires et actions métier sont illustratifs.  
  
## 11. Logo et éléments graphiques  
Le symbole final est un œil minimal, à contour en amande et iris circulaire, avec une petite ouverture latérale. Il exprime observation, clarté et liens ; il reste distinct d’un personnage ou d’une illustration. Le PNG transparent fourni est le master raster livré. Aucune version SVG prétendument identique n’est inventée : une vectorisation exacte, si souhaitée, devra être contrôlée séparément.  
Le symbole s’utilise seul en icône ; à côté, BYAKUGAN s’écrit en capitales sans-serif, sans slogan obligatoire. Taille minimum conseillée 24 px pour le symbole, à vérifier sur appareil. Zone de protection : au moins le quart de la hauteur du symbole. Pas d’étirement, rotation, ombre, remplissage décoratif ni rayons ajoutés. Conserver une variante monochrome claire pour le fond sombre. Le logo n’adopte pas obligatoirement la couleur d’accent.  
Les icônes d’interface sont des SVG indépendants du logo, grille 24 px et trait 1,8 px ; elles héritent de la couleur du texte en implémentation inline. Les SVG chargés comme images doivent recevoir une couleur adaptée ou être intégrés inline ; currentColor ne traverse pas automatiquement la frontière d’une image externe.  
  
## 12. Recette à mener sur la PWA  
UX-01 : capture minimale en dix secondes environ sans classement forcé ; retrouver la saisie après fermeture. UX-02 : identifier la prochaine action en cinq secondes environ. UX-03 : plier/déplier en cours de saisie et de session sans perte. UX-04 : utiliser les six combinaisons accent/mode sur cartes, tableaux, graphes, fenêtres, erreurs et focus. UX-05 : restaurer le mode Système après changement du thème téléphone.  
UX-06 : clavier seul et lecteur d’écran pour capture, rappel, sauvegarde et conflit. UX-07 : texte agrandi et zoom 200 % sans bouton masqué. UX-08 : vérifier les contrastes réels et les états non fondés sur la couleur seule. UX-09 : aucun zéro fictif pour une donnée absente. UX-10 : FIN/BODY détaillés absents d’un paquet CORE par défaut. UX-11 : distinction nette entre minimum, standard, repos, protégé, manqué et inconnu. UX-12 : une correction actualise les agrégats sans double saisie.  
UX-13 : validation des changements CORE uniquement après sélection. UX-14 : sauvegarde, restauration et conflit sans écrasement silencieux. UX-15 : fonctions P1/P2 non présentées comme livrées. UX-16 : aucun état Synchronisé avant confirmation. Les critères fonctionnels T01 à T55 du cahier des charges restent applicables. Ces points sont une recette prévue ; aucun n’est revendiqué comme validé sur une application réelle par ce dossier.  
  
## 13. Instructions de reprise pour Claude  
Lire le cahier des charges source, puis ce document, le catalogue ecrans.json et design-tokens.json. Utiliser les images pour les proportions, la présence du papier et la hiérarchie ; ne pas recopier un chiffre ou un libellé erroné d’une image. Construire des composants réutilisables et six thèmes à partir des tokens. Commencer par PILOT, capture, session, VISION et ATLAS. Réutiliser les mêmes objets dans toutes les vues.  
Implémenter d’abord les états vides et inconnus avant les données réelles. Les démonstrations doivent rester isolées et réinitialisables. À chaque lot, montrer parcours étroit/large, clair/sombre, erreurs et reprise. Signaler les écarts entre spécification et produit, et livrer les fonctions progressivement sans annoncer une fiabilité non testée.  
  
# Catalogue détaillé des 40 vues  
  
## 01 Demarrage Pilot  
  
### S01 - Premier démarrage  
But et contenu : Nom d’usage, fuseau Africa/Abidjan, devise FCFA ; objectif facultatif ; commencer par une capture.  
Action principale : « Commencer ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Ne pas obliger à compléter le profil ni les données sensibles.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S02 - PILOT · Agir  
But et contenu : Une mission principale : Tester un cas d’automatisation financière ; deux secondaires maximum ; 6 révisions dues ; routines ; capture rapide.  
Action principale : « Démarrer · 25 min ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Aucune mission fictive si base vide ; proposer une première action.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S03 - PILOT · Panorama  
But et contenu : Agenda jour/semaine/mois ; événements et échéances distincts ; aperçu des six piliers ; bascule de mode conservant la sélection.  
Action principale : « Ouvrir la journée ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Afficher repos et inconnu ; pas de score global.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S04 - Capture universelle  
But et contenu : Volet sur le contexte courant ; texte libre ; type facultatif Idée/Concept/Action/Mesure/Source ; pilier facultatif ; brouillon.  
Action principale : « Garder pour trier ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Capturer sans interrompre la session ; original conservé.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
## 02 Execution Vision  
  
### S05 - Session de concentration  
But et contenu : Minuteur 18:42 ; action Tester un scénario ; Pause/Reprendre ; capture secondaire ; durée effective.  
Action principale : « Terminer ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Le temps écoulé ne valide pas automatiquement l’action.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S06 - Clôture d’action  
But et contenu : Résultat obtenu ; Complet/Partiel/Abandonné ; durée ; preuve ; prochaine étape si partiel.  
Action principale : « Enregistrer le résultat ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Preuve requise selon critère ; garder une action partielle ouverte.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S07 - VISION · Arbre  
But et contenu : Vision → objectif → projet → jalon → action ; inspecteur objectif sélectionné ; baseline/cible/échéance/preuves.  
Action principale : « Ouvrir l’objectif ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Un objectif qualitatif sans preuve ne reçoit pas de pourcentage.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S08 - Objectif · Édition SMART  
But et contenu : Titre, pourquoi, pilier, départ daté, cible/unité, échéance, obstacle, plan si-alors, preuve, première action ; étapes courtes.  
Action principale : « Enregistrer le brouillon ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Activation exige critères et première action ou préparation explicite.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
## 03 Projets Atlas  
  
### S09 - Projet et jalons  
But et contenu : Projet Automatisation financière ; résultat attendu ; À faire/En cours/Terminé ; jalons et dépendances ; première action.  
Action principale : « Ajouter une action ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Progression fondée sur résultats admissibles, pas nombre de sessions.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S10 - Revue d’objectif  
But et contenu : Référence initiale, état actuel, échéance initiale et nouvelle ; décisions poursuivre/réduire/suspendre/abandonner.  
Action principale : « Valider mon choix ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Conserver l’historique ; aucun ajustement implicite.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S11 - ATLAS · Bibliothèque  
But et contenu : Domaines IA/Finance/Cognition/Entrepreneuriat ; concepts, sources, favoris ; liste et fiche ; filtres niveau/provenance.  
Action principale : « Nouveau concept ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Ne pas marquer une fiche acquise à sa création.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S12 - Concept · Fiche  
But et contenu : Biais de confirmation ; définition personnelle, exemple, contre-exemple, source À vérifier ; liens, questions, historique et preuves.  
Action principale : « Créer une question ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Distinguer niveau déclaré et démontré ; source non vérifiée explicite.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
## 04 Apprentissage  
  
### S13 - Source et question  
But et contenu : Onglets Source/Questions ; titre/auteur/lien/origine ; question, correction et critères ; aperçu du rappel.  
Action principale : « Activer les révisions ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : J0 distinct de la capture ; question et correction avant activation.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S14 - File de révisions  
But et contenu : Dues/En retard/Consolidation ; filtre domaine ; durée proposée 10 min ; plafond réglable ; jalons J+1/3/7/14/30.  
Action principale : « Commencer le rappel ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Regrouper retards sans multiplier les réussites.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S15 - Rappel actif · Question  
But et contenu : Question Comment tester une hypothèse sans chercher seulement à la confirmer ? ; réponse libre ; correction masquée ; aide disponible.  
Action principale : « Voir la correction ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Enregistrer l’aide utilisée ; retour sans perte de réponse.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S16 - Rappel actif · Évaluation  
But et contenu : Réponse et correction côte à côte ; Correct sans aide/Hésitant/Partiel/Incorrect/Non évalué ; prochaine consolidation et jalons.  
Action principale : « Enregistrer l’évaluation ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Partiel/incorrect : consolidation demain, ancrage J0 conservé.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
## 05 Memoire Competences  
  
### S17 - Compétences et application  
But et contenu : Automatisation financière ; critères ; déclaré/démontré ; prérequis ; application, démarche, résultat, preuve.  
Action principale : « Ajouter une application ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Une preuve partagée ne multiplie pas les résultats.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S18 - Graphe et relations  
But et contenu : Voisinage de 5 nœuds Source/Concept/Décision/Action/Preuve ; liens typés ; inspecteur ; filtres ; zoom et retour contexte.  
Action principale : « Ajouter un lien ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Relations proposées distinctes des validées ; P0 local simple.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S19 - Recherche universelle  
But et contenu : Recherche automatisation ; filtres type/pilier/domaine/date/source ; résultats locaux ; extrait et fiche sélectionnée.  
Action principale : « Ouvrir le résultat ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : État aucun résultat avec proposition de retirer les filtres.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S20 - IDEAS · Boîte de tri  
But et contenu : Pensées non clarifiées ; À explorer/À agir/Différé/Archivé ; original et synthèse ; conversion avec destination.  
Action principale : « Clarifier ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Ne pas créer une mission par simple capture.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
## 06 Pensees Routines  
  
### S21 - Pensée et conversion  
But et contenu : Texte original, contexte, faits/hypothèses, liens ; convertir en Action/Projet/Concept/Décision brouillon ; aperçu destination.  
Action principale : « Créer le brouillon lié ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Original conservé ; activation séparée et explicite.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S22 - Décision et réexamen  
But et contenu : Problème, faits, hypothèses, options, risques, choix, justification, résultat attendu, date de réexamen.  
Action principale : « Consigner la décision ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Réexaminer le résultat sans réécrire la justification historique.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S23 - RHYTHM · Semaine  
But et contenu : Grille habitudes ; état textuel et symbole ; Standard/Minimum/Repos/Protégé/Manqué/Inconnu ; quota 2/3 ; défis.  
Action principale : « Ouvrir l’occurrence ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Repos hors dénominateur ; inconnu jamais assimilé à zéro.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S24 - Routine · Édition  
But et contenu : Déclencheur, cadence, jours, minimum/standard/avancé, critères, repos, rappels ; aperçu des occurrences ; date effective.  
Action principale : « Activer la routine ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Changement futur de règle ; occurrences passées préservées.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
## 07 Engagements Evolution  
  
### S25 - Occurrence et défi  
But et contenu : Quantité/durée ; niveau minimum ou standard ; preuve si exigée ; onglet défi avec début/fin et bilan.  
Action principale : « Enregistrer ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Une validation active par occurrence ; minimum identifiable.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S26 - Reprise et relances  
But et contenu : Bilan court après interruption ; obstacle ; action 5 min ; retards conservés ; redistribution proposée ; préférences de rappel.  
Action principale : « Choisir mon prochain pas ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Aucune replanification sans accord ; aucune formule culpabilisante.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S27 - EVOLUTION · Observatoire  
But et contenu : Six piliers ; filtres 7/30/90 jours ; résultats/régularité/capacités séparés ; couverture ; graphiques datés.  
Action principale : « Explorer une variable ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Données absentes signalées ; aucun score global d’intelligence.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S28 - Variable et comparaison  
But et contenu : Focus en minutes ; saisie datée, unité, méthode, contexte ; graphique avec lacunes ; deux séries ; tableau source.  
Action principale : « Ajouter une mesure ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Pas de corrélation chiffrée P0 ni d’interpolation des inconnus.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
## 08 Suivi Bilans  
  
### S29 - Finance · Mensuel  
But et contenu : Totaux revenus/dépenses ; snapshot actifs/passifs ; FCFA ; période/périmètre ; vide À renseigner ; épargne et patrimoine dérivés.  
Action principale : « Enregistrer la période ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Pas de transactions P1 présentées comme disponibles en P0.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S30 - Body · Séance  
But et contenu : Date, exercice, séries, répétitions, charge estimée/mesurée, durée, notes ; poids/sommeil facultatifs ; repos.  
Action principale : « Enregistrer la séance ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Ancien programme et objectif physique non activés par défaut.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S31 - Journal et preuves  
But et contenu : Chronologie événements/décisions/résultats/mesures ; filtres ; détail provenance ; preuve Déclarée/Vérifiée ; corriger avec motif.  
Action principale : « Ouvrir la preuve ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Correction met à jour les vues ; pas d’événement futur dans l’historique.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S32 - Bilans quotidien et cycle  
But et contenu : Onglets Jour/Semaine/Mois/Cycle ; faits préremplis, couverture, résultats, obstacles ; trois décisions proposées maximum.  
Action principale : « Valider le bilan ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Aucune modification de routine ou objectif sans choix explicite.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
## 09 Core Profil  
  
### S33 - CORE LINK · Export  
But et contenu : Type de contexte, période, question ; aperçu objets inclus ; Finance et Body exclus par défaut ; export texte/fichier.  
Action principale : « Copier pour CORE ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Pont manuel ; ne pas simuler une connexion IA intégrée.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S34 - CORE LINK · Import  
But et contenu : Coller réponse/importer fichier ; aperçu erreurs/doublons ; cartes avant/après ; accepter/modifier/refuser ; conflit de version.  
Action principale : « Appliquer la sélection ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Ne rien appliquer au simple import ; doublons neutralisés.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S35 - Mémoire · Profil R01–R10  
But et contenu : R01 Identité, R02 Cognition, R03 Compétences, R04 Comportement, R05 Finances, R06 Objectifs, R07 Connaissances, R08 Décisions, R09 Résultats, R10 Principes ; source/date/validation.  
Action principale : « Confirmer l’information ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Données inconnues À renseigner ; ne pas inventer de traits personnels.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S36 - Paramètres · Apparence  
But et contenu : Trois accents Violet/Sauge/Bleu ; Clair/Sombre/Système ; aperçu instantané ; taille texte ; animations réduites ; contraste.  
Action principale : « Appliquer ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Conserver le brouillon et la route ; choix couleur indépendant du mode.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
## 10 Parametres Etats  
  
### S37 - Confidentialité et rappels  
But et contenu : Visibilité CORE par catégorie/objet ; FIN/BOD détaillés exclus ; plages de silence ; canaux disponibles ; permission refusée.  
Action principale : « Enregistrer les préférences ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Ne pas promettre des notifications si capacité ou permission absente.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S38 - Données et sauvegarde  
But et contenu : Export complet, import, restauration ; aperçu contenu et conflits ; dernière sauvegarde ; archives/corbeille ; purge confirmée.  
Action principale : « Créer une sauvegarde ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Restauration avec déduplication ; purge irréversible expliquée.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S39 - Synchronisation et conflit  
But et contenu : Hors ligne · 3 changements en attente ; dernière synchronisation confirmée ; versions Locale/Distante ; fusion champs compatibles.  
Action principale : « Résoudre le conflit ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Pas de synchronisé annoncé avant confirmation ; aucune perte silencieuse.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  
  
### S40 - États et confirmations  
But et contenu : Quatre exemples : base vide / aucun résultat / erreur avec Réessayer / archive avec Annuler ; panneau purge confirmée ; chargement discret.  
Action principale : « Créer ma première action ». Le menu secondaire donne l’accès au contexte, aux liens et à l’historique lorsque l’objet existe.  
Disposition : sur largeur suffisante, séparer la liste ou les entrées du détail ou résultat ; sur fenêtre étroite, ouvrir le détail à la demande et garder un retour explicite. Les champs avancés restent au second niveau. Ne pas dupliquer les objets lorsque la même information apparaît ailleurs.  
Règle spécifique : Séparer brouillon sauvegardé, résultat métier et état réseau.  
États à prévoir : vide avec invitation adaptée, brouillon, saisie en cours, enregistré localement, erreur avec contenu conservé ; en lecture, source et date accessibles. Les actions nécessitant une donnée manquante expliquent le prérequis.  
Critère de revue : vérifier le bouton principal, la provenance des informations et le passage entrée → résultat ; tester clavier et grand texte. Toute donnée de démonstration porte la mention DÉMO.  