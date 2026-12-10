# Modèle de données

## Serveur (`public.objects`)
| Colonne | Rôle |
|---|---|
| `id uuid` | Identifiant stable, généré sur l'appareil dès la création |
| `owner_id uuid` | Propriétaire (`auth.uid()`), RLS |
| `type text` | Type d'objet (liste fermée `byk_allowed_types()`) |
| `data jsonb` | Contenu métier (≤ 256 Ko) |
| `natural_key text` | Clé métier unique par (propriétaire, type) : occurrence `routine:date`, jalon de révision… |
| `rev bigint` | Révision serveur, croissante (séquence globale), curseur de PULL |
| `deleted bool` | Marqueur de suppression définitive (contenu effacé) |
| `created_at / updated_at` | Dates serveur de saisie |
| `created_by_op / updated_by_op` | Dernière opération appliquée |

Tables annexes : `sync_ops` (op_id → résultat, idempotence), `sync_conflicts` (champs `base/local/remote`).

## Local (IndexedDB `byakugan_<userId>`)
| Table | Contenu |
|---|---|
| `objects` | `data` (vue locale) + `server` (dernier état confirmé : rev, data, deleted) + `pending` + `conflict` |
| `outbox` | File persistante d'opérations : `opId`, `objectId`, `kind`, `baseRev`, `patch`, `base`, `attempts`, `status` |
| `conflicts` | Conflits reçus du serveur, résolus ou non |
| `meta` | Curseur de PULL, dernière synchro réussie, dernier export |
| `drafts` | Brouillons (capture) |

## Types d'objets (identifiants internes)
`thought, knowledge, source, question, review, skill, vision, goal, project, milestone, action, mission, decision, routine, occurrence, session, review_log, measure, variable, relation, proof, setting, profile_entry, principle, journal, core_exchange, attachment, notification_pref, cycle, collection, account, transaction, experiment, hypothesis, board`.

## Conventions de contenu (`data`)
- `createdAt` : date de saisie ; les dates **effectives** (ex. `date` d'une occurrence, `learnedAt`) sont des champs distincts.
- `trashedAt` : corbeille réversible (opération courante). La purge définitive utilise une opération `delete`.
- Valeur inconnue = champ absent ou `null`, jamais `0`.
- Relations : objets `relation` `{from, to, kind}` avec identifiants stables (Lot 3).

### Livré au Lot 0
| Type | Champs |
|---|---|
| `thought` | `text` (original, jamais réécrit), `clarified`, `origin` (`capture`), `status` (`inbox`), `trashedAt` |

`thought` reçoit aussi au Lot 1 : `captureType`, `pillar`, `duringSessionId`, `status` ∈ `inbox|explore|act|deferred|archived`, `convertedTo`, `history`.

### Livré au Lot 1
| Type | Clé naturelle | Champs |
|---|---|---|
| `action` | — | `title` (seul obligatoire), `status` ∈ `draft|todo|planned|in_progress|done|blocked|deferred|cancelled`, `impact` ∈ `high|medium|low`, `priority` 1–3, `dueDate`, `dueIsHard`, `plannedDate`, `estimateMin`, `minDurationMin`, `dependsOn[]`, `proofRequired`, `expectedProof`, `nextStep`, `pillar`, `completedAt`, `result`, `proofId`, `origin`, `sourceThoughtId`, `history[] {at, note, changes}` |
| `mission` | `day:AAAA-MM-JJ` | `date`, `availabilityMin`, `primaryId`, `secondaryIds[]`, `pinned`. Créée seulement quand l'utilisateur agit (disponibilité, épinglage) : la proposition elle-même est recalculée, jamais stockée. |
| `session` | — | `actionId`, `label`, `plannedMin`, `state` ∈ `running|paused|finished|abandoned`, `startedAt`, `segments[] {start, end}`, `endedAt`, `measuredSec`, `effectiveSec`, `durationCorrected`, `outcome` ∈ `complete|partial|abandoned`, `result`, `manual`, `effectiveDate` |
| `proof` | — | `description`, `status` (`declared` ; la vérification viendra avec les pièces jointes), `targetIds[]`, `sessionId`, `date` |
| `journal` | `daily:AAAA-MM-JJ` | `kind` (`daily`), `date`, `result`, `gaps`, `difficulty`, `learning`, `nextAction`, `validatedAt` |
| `relation` | — | `kind` (`ASSOCIE_A`…), `fromId`, `fromType`, `toId`, `toType`, `origin` |
| `setting` | `profile` | `name` (facultatif), `onboardedAt` |

Les dates du jour sont calculées dans le fuseau `Africa/Abidjan`.

### Livré au Lot 2
| Type | Champs |
|---|---|
| `vision` | `title`, `why`, `horizon`, `projection`, `status` (`active|archived`), `history` |
| `goal` | `title`, `why`, `pillar`, `visionId`, `targetType` ∈ `growth|reduction|min|max|range|count|milestones|qualitative`, `baseline`, `baselineDate`, `target`, `targetMax`, `unit`, `criterion`, `criterionValidated`, `criterionProofId`, `dueDate`, `importance`, `obstacle`, `ifThen`, `expectedProof`, `preparation`, `resources`, `reviewEvery`, `status` ∈ `draft|active|suspended|achieved|abandoned|archived`, `revisions[] {date, choice, reason, previousDue, previousTarget, previousStatus}`, `achievedAt`, `achievementProofId`, `achievementValidation`, `history` |
| `project` | `title`, `outcome`, `problem`, `scope`, `goalId`, `dueDate`, `priority`, `pillar`, `status`, `origin`, `sourceThoughtId`, `history` |
| `milestone` | `title`, `parentId`, `parentType` (`goal|project`), `dueDate`, `proofRequired`, `expectedProof`, `status` (`todo|done|cancelled`), `doneAt`, `proofId`, `validation` (`proof|explicit`) |
| `measure` | `goalId`, `value`, `date` (effective), `note`, `method` (`manual`) |
| `action` (ajouts) | `projectId`, `goalId` (rattachement principal) |
| `knowledge` (concept) | `title`, `definition`, `explanation`, `example`, `counterExample`, `limits`, `application`, `domain`, `tags[]`, `aliases[]`, `sourceId`, `extraSourceIds[]`, `sourceUnverified`, `status` ∈ `captured|active|archived|merged`, `j0`, `j0History[]`, `validatedAt`, `declaredLevel` (0–5), `versions[]`, `mergedInto`, `mergedFrom[]`, `original`, `origin`, `history` |
| `question` | `conceptId`, `prompt`, `answer`, `criteria`, `hint`, `kind`, `version`, `status`, `movedFrom` |
| `review_log` (tentative) | `conceptId`, `questionId`, `date`, `offset` (jalon J+n ou `null` = consolidation seule), `caughtUp[]`, `consolidation`, `result` ∈ `correct|hesitant|partial|incorrect|unrated`, `helpUsed`, `answer`, `durationSec`, `lateDays` |
| `source` | `title`, `kind` (`book|article|video|course|ai|note|other`), `author`, `url`, `date`, `note`, `readingStatus` |
| `skill` | `title`, `expectedResult`, `criteria`, `declaredLevel` |
| `proof` (ajouts) | `kind` ∈ `result|criterion|achievement|milestone|application|transmission`, `situation`, `approach`, `result`, `status` ∈ `declared|rejected` |
| `relation` | `kind` (§5.1, sans accents : `CONTRIBUE_A`, `A_POUR_SOURCE`…), `fromId`, `fromType`, `toId`, `toType`, `justification`, `origin`, `status` (`validated`) ; retrait = corbeille du lien seul |
| `setting` | clé `cortex` : `dailyCap` |

Aucun objet « révision » n'est stocké : l'échéancier se calcule à partir de `j0` et des `review_log`.

### Livré au Lot 3
| Type | Clé métier | Champs |
|---|---|---|
| `routine` | — | `title`, `expectedResult`, `trigger`, `timeWindow`, `pillar`, `goalId`, `start`, `end` (inclus), `versions[] {from, cadence}` (cadence : `kind` ∈ `daily|weekdays|multi|quota|weekly|monthly|yearly|every|once|conditional` + paramètres), `levels {binary, unit, min, std, adv}`, `countsMinimal`, `essential`, `allowProtection`, `reminder` (heure HH:MM ; notification au Lot 4), `pauses[] {from, to}`, `status` ∈ `draft|active|paused|ended|archived`, `activatedAt`, `history` |
| `occurrence` (saisie d'un créneau) | `occ:<routineId>:v<n>|D:<date>#<créneau>` ou `…|W:<lundi>` | `routineId`, `slotKey`, `date`, `slot`, `week`, `status` ∈ `standard|advanced|minimal|done|partial|rest|protected|missed|cancelled`, `quantity`, `note`, `recordedAt`, `history` (corrections motivées) |
| `occurrence` (séance de quota) | `occ:<routineId>:<semaine>:E:<date>#<n>` | `routineId`, `slotKey`, `weekKey`, `date`, `event: true`, `status` (`done`), `trashedAt` |
| `decision` | — | `title`, `problem`, `context`, `options`, `criteria`, `facts`, `hypotheses`, `confidence` (1–5), `risks`, `consequences`, `choice`, `justification`, `expected`, `reviewDate`, `status` ∈ `to_decide|decided|superseded|abandoned`, `decidedAt`, `frozen` (copie figée du raisonnement), `revises`, `supersededBy`, `actionId`, `lastReviewAt`, `origin`, `sourceThoughtId`, `history` |
| `review` (réexamen de décision) | — | `targetId`, `targetType` (`decision`), `date`, `actual`, `outcome` ∈ `confirmed|mixed|invalidated|too_early`, `lesson` |
| `thought` (ajouts) | — | `title`, `synthesis`, champs par type (`problemSolved`, `nextStep`, `insight`, `answer`, `howToAnswer`, `evidenceFor`, `evidenceAgainst`, `test`), `tags[]`, `collection`, `deferredUntil`, `order`, `convertedType` (`decision` en plus) |
| `journal` (reprise) | — | `kind: recovery`, `date`, `days`, `obstacle`, `nextStep`, `actionId` |
| `relation` (ajout) | — | `kind: REEXAMINE` (nouvelle décision → décision révisée) |
| `knowledge` | — | `domain` : texte libre (suggestions = domaines déjà saisis) |

Les états de créneau (`due`, `upcoming`, `unknown`, `paused`), les séries et les taux sont calculés, jamais stockés.

### Livré au Lot 4
| Type | Clé métier | Champs |
|---|---|---|
| `variable` (catalogue) | `catalog:<code>` | `code` (COG01…BOD04), `title`, `pillar`, `unit`, `active`, `activatedAt`, `target` (facultatif), `trashedAt` |
| `variable` (personnelle) | — | `code` (`USR-…`), `title`, `pillar`, `unit`, `agg` ∈ `avg|sum|last`, `freq`, `method`, `active` |
| `measure` (ajout) | — | `variableId`, `code`, `value`, `unit`, `date`, `method`, `note`, `source: manual` (les mesures d'objectif HORIZON gardent `goalId`) |
| `journal` (finance) | `finance:<AAAA-MM>:<real|forecast>` | `kind: finance_month`, `month`, `status`, `currency: XOF`, `income`, `expenses`, `assets`, `liabilities` (null = à renseigner), `scope`, `note`, `recordedAt` |
| `journal` (séance Body) | — | `kind: workout`, `date`, `type`, `durationMin`, `routineId`, `notes`, `sets[] {exercise, reps, load, loadEstimated}` |
| `journal` (bilans) | `weekly:<lundi>` / `monthly:<AAAA-MM>` | `kind: weekly|monthly`, `from`, `to`, `facts`, `obstacles`, `adjust`, `decisions[]` (≤ 3), `createdActions`, `validatedAt` |
| `principle` (R10) | `r10:proposal:<i>` si issu d'une proposition | `text`, `status: confirmed`, `source`, `proposalIndex`, `date`, `versions[]`, `history` |
| `profile_entry` (R01, R02, R04, R05) | — | `ref`, `text`, `status`, `source`, `date`, `versions[]`, `history` |
| `setting` | `codex` | `dismissedR10[]` (propositions écartées) |
| `core_exchange` | `in:<responseId>` pour un import | sortie : `direction: out`, `packageId`, `kind`, `from`, `to`, `question`, `included[]`, `generatedAt` ; entrée : `direction: in`, `packageId`, `responseId`, `date`, `receivedAt`, `synthesis`, `report`, `proposalCount`, `decisions {id: accepted|modified|rejected}` |
| objets créés par NEXUS | `core:<responseId>:<propositionId>` | champs du type + `origin: core`, `coreResponseId`, `coreProposalId`, `coreJustification`, `coreRefs` ; statut brouillon |
| `notification_pref` | `main` | `routines`, `reviews`, `decisions`, `endOfDay`, `recovery` (booléens), `morningTime`, `endOfDayTime`, `quietFrom`, `quietTo` (HH:MM), `dailyCap` |

Tables serveur hors synchro : `push_subscriptions` (abonnement par appareil, RLS propriétaire : lecture, ajout, suppression), `notification_log` (journal d'envoi, accès serveur uniquement), `byk_private.push_keys` (clés VAPID, accès `service_role` uniquement).

Les valeurs, couvertures, taux, épisodes de reprise et dérivés financiers PRISME sont calculés, jamais stockés.

### Livré au Lot 5
| Type | Champs |
|---|---|
| `attachment` | `targetId`, `targetType`, `name`, `mime`, `size` (octets, ≤ 10 Mo), `sha256`, `path` (`<compte>/<id>` dans le bucket `attachments`), `uploaded` (booléen), `note` |

Base locale Dexie **version 2** : table `blobs` (`id` = id de la pièce jointe, `blob`, `state` ∈ `pending|synced`, `updatedAt`) ; le fichier n'est jamais dans `objects` ni dans la file de synchro. Stockage serveur : bucket privé Supabase Storage `attachments` (10 Mo), politiques limitant lecture, écriture et suppression au dossier `auth.uid()`.

Export `byakugan-export` v1 : champ `attachments {files: "non inclus", count, uploaded, onlyOnThisDevice}` ajouté ; l'import l'ignore. Import d'un autre compte : nouvel identifiant = UUID v5 de `<compte>|restore|<ancien id>` (ou clé métier recalculée), anciens identifiants réécrits dans les champs et les clés métier.

### Compléments (v0.7.0)
| Type | Clé métier | Champs |
|---|---|---|
| `cycle` (O40) | — | `title`, `intention`, `start` (choisie, null en brouillon), `end` (= départ + 89 j), `length` (90), `phases[] {name, fromDay, toDay, focus}`, `status` ∈ `draft|active|closed|abandoned`, `main`, `activatedAt`, `closedAt`, `closeReason`, `history` |
| `goal` (ajout) | — | `cycleId` (un cycle au plus) |
| `journal` (bilan de cycle) | `cycle:<cycleId>` | `kind: cycle`, `cycleId`, `from`, `to`, `progress`, `resources`, `relevance`, `obstacles`, `next`, `goalDecisions {goalId: continue|reduce|extend|suspend|abandon|achieved}`, `validatedAt`, `date`, `factsSnapshot`, `goalsSnapshot[]`, `versions[]` |
| `proof` (ajout) | — | `hasFile`, `attachmentId` ; `attachment` : `note: "Preuve de clôture"`, `proofId` |
| `knowledge`, `source` (ajout) | — | `favorite` (booléen) |
| `occurrence` (ajout) | — | `workoutId` (séance Body comptée) ; `journal` séance : `countedOccurrence` |
| `setting` | `core` | `blocked[]` : catégories NEXUS désactivées |

### Compléments restants (v0.8.0)
| Type | Clé métier | Champs |
|---|---|---|
| `collection` (O04) | — | `title`, `description`, `parentId` (0 ou 1, sans boucle), `order`, `items[]` (identifiants d'objets de tout type, ordre manuel), `history` |
| `journal` (bilans `weekly:<lundi>`, `monthly:<AAAA-MM>`) | inchangée | ajout : `date`, `factsSnapshot` (faits figés à la validation, finance du mois pour le mensuel), `versions[] {validatedAt, date, factsSnapshot, decisions}` |
| `setting` | `revision` | `adaptive`, `longer`, `shorter`, `since` (date d'effet), `version`, `versions[] {version, adaptive, longer, shorter, since, until}` |
| `variable` (catalogue) | `catalog:KNO04`, `catalog:DIS04` | comme les autres variables du catalogue |

Archive de sauvegarde : ZIP sans compression, `export.json` (export complet, `attachments.included`, `serverOnlyNotIncluded`, `absentNotIncluded`) et `fichiers/<id d'origine>`.

Serveur : type `collection` ajouté à `byk_allowed_types()` (migration `20261210000001`).

### P1 (v0.9.0)
| Type | Champs |
|---|---|
| `account` (O35) | `label`, `kind` (`current`, `savings`, `mobile`, `cash`, `investment`, `debt`), `currency` (défaut `XOF`), `openingBalance` (négatif pour une dette), `openingDate`, `status`, `history` — aucun identifiant bancaire |
| `transaction` (O36) | `date`, `kind` (`income`, `expense`, `refund`, `transfer`), `amount` (> 0), `currency` (celle du compte), `accountId`, `toAccountId` (transfert seulement), `category` (null pour un transfert), `note`, `history` |
| `setting` clé `finance` | `authority` : `{ "AAAA-MM": "totals" \| "transactions" }` — source qui fait foi par mois |
| `hypothesis` (§12.1) | `xVar`, `yVar`, `lag`, `method`, `from`, `to`, `statement`, `n`, `coefficient` (null sous 30 paires), `status` (`open`, `rejected`, `tested`), `experimentId` |
| `experiment` (O34) | `question`, `hypothesis`, `baselineFrom/To`, `intervention`, `from`, `to`, `mainVar`, `direction`, `secondaryVars[]`, `conditions`, `stopRule`, `observations[]` (`date`, `text`, `atypical`), `status`, `conclusion`, `decision`, `proposalId`, `hypothesisId` |
| `board` (O33) | `title`, `cards[]` (`id`, `objectId`, `x`, `y`, `groupId`), `groups[]` (`id`, `label`) — cartes = références |
| Ajouts facultatifs | `action.plannedTime` (HH:MM, COG04), `review_log.confidence` (0–100, COG05), `measure.kind` (BUS04), `knowledge.importedText` et `origin: import` |

Serveur : migration `20261211000001` (appliquée).

### P2 (v0.10.0)
| Élément | Champs |
|---|---|
| `setting` clé `suggestions` | `dismissed[]` : paires écartées, clé `idA|idB` (identifiants triés) |
| `relation` (ajout) | `origin: 'suggestion'` quand la relation vient d'une suggestion validée ; `justification` liste les mots communs |

Aucun index de recherche n'est stocké : il est recalculé en mémoire à la demande. Aucun nouveau type, aucune migration.

Serveur : type `cycle` ajouté à `byk_allowed_types()` (migration `20261209000001`) ; `objects` publiée pour Realtime (`20261209000002`).
