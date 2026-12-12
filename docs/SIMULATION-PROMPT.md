# Prompt : jeu de données de simulation (compte de test, 6 mois)

À copier tel quel dans l'outil qui écrira le script de génération. Le fichier produit sera **validé** (`node scripts/validate-simulation.mjs <fichier>`) avant d'être importé, **uniquement** dans le compte de test `[adresse du compte de test]`, jamais dans le compte principal.

---

## PROMPT

Écris un **script Node.js 20 autonome** (`generate-simulation.mjs`, ES modules) qui produit **un seul fichier JSON** : une sauvegarde de l'application de productivité personnelle **B.I.KUGAN**. Ce fichier simule **6 mois d'utilisation quotidienne réaliste** par une personne **fictive**. Il sera importé via « Paramètres › Restaurer une sauvegarde ».

Le script doit être **déterministe** : PRNG avec graine fixe, par exemple `mulberry32(20261211)`. Il ne doit faire **aucun appel réseau**. Il peut utiliser `sharp`, et seulement `sharp`, pour produire les images JPEG/WebP. Toutes les autres images sont des **SVG générés par code**.

### 1. Persona (fictive, aucune personne réelle)

- **Identité** : cadre salarié·e, 38 ans, Abidjan (Côte d'Ivoire). Fuseau `Africa/Abidjan`. Devise `XOF` (FCFA).
- **Situation** : en couple, 2 enfants (7 et 11 ans). Prénoms inventés, par exemple « Kofi Mensah-Yao » et « Aya ».
- **Travail** : responsable des opérations dans une entreprise de distribution. Réunions, reporting mensuel, recrutement, projet « Nouvel entrepôt ».
- **Vie perso** : course à pied 3 fois par semaine, lecture, formation en ligne « Gestion de projet ». Budget familial, épargne pour un terrain, rentrée scolaire en septembre.
- **Revenus** : salaire d'environ 1 450 000 FCFA par mois, versé le 28. Prime en décembre.
- **Dépenses** : environ 900 000 à 1 100 000 FCFA par mois, dont loyer 250 000, école, carburant, marché, électricité CIE, eau SODECI, internet, tontine.

### 2. Période et régularité (« réaliste », environ 80 %)

- **Période** : du **2026-06-12 au 2026-12-11** inclus (183 jours). `exportedAt` = `2026-12-11T20:00:00.000Z`.
- **Semaine** : très active. **Week-end** : plus calme, surtout famille, courses et sport.
- **Absences** : environ 10 % de jours sans aucune saisie, dont un trou de 5 jours en août (vacances au village) et 2 jours de maladie en octobre.
- **Séries** : elles se cassent puis reprennent. Quelques tâches restent en retard (statut `todo` avec `dueDate` passée). Des reports figurent dans `postpones` et `days[].decision = 'reported'`.
- **Progression visible** : sommeil un peu meilleur, poids de 86 → 82 kg, épargne en hausse, maîtrise des Savoirs en progression.

### 3. Format du fichier (obligatoire)

```json
{ "format": "byakugan-v2-backup", "version": "3.7.5", "exportedAt": "2026-12-11T20:00:00.000Z",
  "data": { "tasks": [], "lists": [], "groups": [], "days": [], "arbitrations": [], "notes": [], "settings": [],
            "knowledge": [], "reviews": [], "files": [], "goals": [], "measures": [], "resources": [],
            "habits": [], "trackLogs": [], "journals": [], "entries": [], "vision": [], "metrics": [],
            "finAccounts": [], "finBalances": [], "finPoints": [], "finItems": [], "debtors": [], "finMoves": [],
            "vault": [], "vaultFiles": [] } }
```

**Règles générales**

- **Identifiants** : `crypto.randomUUID()`, issus du PRNG pour rester stables.
- **Dates et heures** : journées en `AAAA-MM-JJ`, instants en ISO UTC (`…Z`). Abidjan = UTC+0, donc l'heure locale égale l'heure UTC.
- **`createdAt` / `updatedAt`** : cohérents avec la journée simulée. Jamais après `exportedAt`.
- **Références** : toutes les références entre tables doivent exister (`listId`, `taskId`, `goalId`, `journalId`, `accountId`, `debtorId`, `fileId`, `docId`, `seriesId`).
- **Clés de couleur** : `lavande`, `sauge`, `lin`, `ciel`, `rose`, `graphite`. Post-it : `jaune`, `rose`, `ciel`, `sauge`, `lavande`.

**INTERDIT** dans tout champ texte : mots de passe, codes PIN, codes MFA/OTP, clés API, jetons, phrases de récupération. Interdits aussi les numéros complets de compte, de carte, de pièce d'identité ou de téléphone réels. Toute ligne du type `mot de passe: …` ou `pin: …` sera rejetée.

### 4. Tables, champs et fréquences

Un fichier `types.ts` de référence est joint : `src/data/types.ts` du dépôt. Respecte exactement ces interfaces.

| Table | Contenu attendu | Fréquence / volume sur 6 mois |
|---|---|---|
| `lists` | Liste système `{id:"tasks", system:true, title:"Tâches"}` + ~10 listes (Travail, Projet Nouvel entrepôt, Maison, Enfants & école, Santé & sport, Formation, Administratif, Courses, Lecture, Finances), icône émoji, couleur | 11 |
| `groups` | Pro, Perso, Famille (`listes.groupId`) | 3 |
| `tasks` | Tâches réalistes avec `description`, `steps` (0–6), `tags`, `important`, `dueDate`, `reminderAt`, `expected`/`result` sur ~20 % ; `startTime` « HH:MM » + `durationMin` sur ~40 % (planner). Récurrentes : sport (lun/mer/sam), revue hebdo (ven), paiement loyer (mensuel le 5), rapport mensuel, devoirs des enfants (jours ouvrés) → **une tâche par occurrence**, `id = "<seriesId>@<AAAA-MM-JJ>"`, même `seriesId`, `recurrence` identique, `trackKind` `check` ou `measure` | 6–12 créées/jour ouvré, 2–4 le week-end ; ~85 % `done` (`completedAt`), ~5 % `cancelled`, le reste `todo` (dont ~15 en retard) ; 1 % `deletedAt` (corbeille) |
| `days` | Ma journée : `id = "<date>|<taskId>"`, 3–8 tâches/jour, `decision` `done`/`reported`/`removed`/`cancelled`/`null` | chaque jour actif |
| `arbitrations` | `{date, closedAt}` bilan du soir vers 21:00 | ~70 % des jours actifs |
| `notes` | Notes rattachées à des tâches (`taskId`), `type` parmi `libre, resume, observation, methode, idee, resultat, question, compte-rendu`, corps en Markdown (titres, listes, gras) | 3–5/semaine |
| `files` | Pièces jointes base64 (`data`) : sur tâches (`taskId`, `noteId:""`), notes (`noteId`), images d'objectifs (`goalId`), logos de ressources (`resourceId`), images de journaux (`entryId`). Types : `image/svg+xml` (généré), `image/jpeg`/`image/webp` (sharp), `application/pdf` (PDF minimal d'une page, généré). `size` = octets réels | ~120 fichiers, chacun ≤ 300 Ko, **total ≤ 25 Mo** |
| `knowledge` | Savoirs : `domain` `human`/`world`/`value`, `category` parmi Psychologie, Sciences, Santé · Histoire, Géographie, Mathématiques · Marchés, Entreprise, Management. `definition`, `explanation`, `examples`, `application`, `sources`, `question`, `answer`, `mastery` (new/learning/partial/forgotten/mastered), `review` cohérent (J+1, 3, 7, 14, 30), `taskIds` | 45–60 fiches |
| `reviews` | Historique de révisions conforme aux `review` (rating `forgotten`/`partial`/`mastered`) | ~250 |
| `goals` | 5 objectifs SMART complets (tous les champs S-M-A-R-T) : perdre 4 kg, épargner 3 000 000 FCFA (terrain), finir la formation (12 modules), lire 12 livres, livrer le projet entrepôt. États variés (1 `achieved` avec `review`, 1 `paused`). `images` + `coverId` (SVG) | 5 |
| `measures` | Mesures des objectifs | hebdomadaires |
| `resources` | ~15 : outils (Notion, Excel, Canva), comptes (Wave, Orange Money, banque — **identifiant non secret seulement**), abonnements (Netflix, Canal+, Microsoft 365, salle de sport, ChatGPT) avec `sub` complet, `payments` mensuels, `evaluations`, 1 `cancelling`, 1 `trial`. `taskIds`/`goalIds` liés | 15 |
| `habits` | 6 habitudes : méditation (daily), eau 2 L (daily, `measure`), lecture 20 min, pas de sucre (`days` [1..5]), étirements (`every` 2), coucher avant 23 h | 6 |
| `trackLogs` | `id = "<key>|<date>"`, `key` = id d'habitude ou `"s:<seriesId>"`, `value` 0–100 | chaque jour actif, ~80 % tenus |
| `journals` | 5 journaux : Quotidien (`daily`), Projet entrepôt (`project`), Lecture (`reading`), Budget (`trading` adapté finances), Vacances août (`travel`) ; `favorite` sur 2 | 5 |
| `entries` | Pages avec `blocks` variés (`heading`, `text`, `field`, `number`, `checklist`, `mood` 1–5, `rating` 0–5, `quote`, `image` → `fileId`, `divider`), `stickers` (émojis, `x`/`y` 5–95 %, `rot` −20…20, `size` 0.6–2.2), `annotations` sur ~15 % (citation exacte d'un texte de bloc, couleur `jaune`/`rose`/`ciel`/`sauge`) | Quotidien ~5/semaine, autres 1/semaine |
| `vision` | Post-it du vision board liés aux objectifs | 8 |
| `metrics` | `weight` (kg, 2/semaine), `height` 176 cm (1 fois), `sleep` (h, quotidien), `activity` (min, par séance), `expenses` et `income` (XOF, mensuels) | selon fréquence |
| `finAccounts` | Banque (« Banque A », nom fictif), Wave, Orange Money, Espèces, Épargne, Compte titres | 6 |
| `finBalances` + `finPoints` | Point hebdomadaire chaque dimanche : un solde par compte + une note | 26 points |
| `finMoves` | Dépenses/revenus détaillés (catégories : Alimentation, Logement, Transport, Santé, Éducation, Famille, Factures, Communication, Loisirs, Abonnements, Habillement, Dons, Affaires, Autre ; revenus : Salaire, Affaires, Remboursement reçu, Cadeau, Placement, Autre) | 2–5/jour |
| `finItems` | Biens (`asset`) : appartement en crédit, voiture (`icon: "car"`, `photo` = data URL JPEG ≤ 180 Ko générée), terrain, actions BRVM (`icon: "chart"`) ; dettes (`debt`) : crédit auto avec `payments` mensuels ; créances (`claim`) : 3 prêts à des proches avec `debtorId` et remboursements partiels | 10 |
| `debtors` | 3 débiteurs fictifs, `risk` 1, 3, 5 | 3 |
| `vault` + `vaultFiles` | 6 documents **SPÉCIMEN** (carte d'identité, passeport, permis, carte d'assurance, 2 factures) : visuels SVG ou JPEG portant en filigrane « SPÉCIMEN — DONNÉES FICTIVES », aucun numéro réaliste, `expires` dont 1 dans les 60 jours | 6 docs / 8 fichiers |
| `settings` | `[{ id:"main", theme:"ivory", timeZone:"Africa/Abidjan", persoCurrency:"XOF", … }]` (reprendre `DEFAULT_SETTINGS` de `types.ts`) | 1 |

### 5. Cohérence attendue (testée par le validateur)

- **Tâches récurrentes** : chaque occurrence `done` a une occurrence suivante. `trackLogs` des séries `s:<seriesId>` = 100 les jours où l'occurrence est faite.
- **Ma journée** : `days.decision = 'done'` seulement si la tâche est `done` ce jour-là.
- **Finances** :
  - solde du compte d'un dimanche = solde précédent + revenus − dépenses de la semaine sur ce compte (tolérance ±5 %) ;
  - aucune somme ne mélange des devises (tout en XOF sauf 1 compte en EUR, avec un taux saisi dans `settings.rates`, daté).
- **Objectifs** : mesures dans `[start, deadline]` et progression plausible.
- **Savoirs** : `review.next` cohérent avec le dernier `reviews` de la fiche.
- **Fichiers** : toute image référencée (`coverId`, `images`, `logoId`, `fileId`, `coverId` du coffre) existe dans `files` / `vaultFiles`.

### 6. Sortie

Le script écrit **`simulation-cadre-6mois.json`** et affiche un résumé : nombre d'éléments par table, taille totale et taille des fichiers. Livre le script complet, prêt à exécuter avec `node generate-simulation.mjs`.
