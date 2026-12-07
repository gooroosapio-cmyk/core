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
`thought, knowledge, source, question, review, skill, vision, goal, project, milestone, action, mission, decision, routine, occurrence, session, review_log, measure, variable, relation, proof, setting, profile_entry, principle, journal, core_exchange, attachment, notification_pref`.

## Conventions de contenu (`data`)
- `createdAt` : date de saisie ; les dates **effectives** (ex. `date` d'une occurrence, `learnedAt`) sont des champs distincts.
- `trashedAt` : corbeille réversible (opération courante). La purge définitive utilise une opération `delete`.
- Valeur inconnue = champ absent ou `null`, jamais `0`.
- Relations : objets `relation` `{from, to, kind}` avec identifiants stables (Lot 3).

### Livré au Lot 0
| Type | Champs |
|---|---|
| `thought` | `text` (original, jamais réécrit), `clarified`, `origin` (`capture`), `status` (`inbox`), `trashedAt` |

Les schémas des autres types seront décrits ici à leur livraison (Lots 1–4), en suivant le §04 du cahier des charges.
