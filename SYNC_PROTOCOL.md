# Protocole de synchronisation

## Opération
```json
{ "op_id": "uuid", "object_id": "uuid", "type": "thought", "kind": "upsert|delete",
  "base_rev": 42, "patch": {"text": "…"}, "base": {"text": "valeur avant modification"},
  "natural_key": null }
```
- Créée localement dans la **même transaction** que la modification de l'objet.
- Ne contient que les champs modifiés (`patch`) et leur valeur d'origine (`base`).

## PUSH — `byk_push(ops jsonb)`
Lot ≤ 500 opérations, transaction unique, verrou consultatif par compte (révisions visibles dans l'ordre).

Pour chaque opération :
1. **Idempotence** : `op_id` déjà présent dans `sync_ops` → renvoie le résultat initial (`replayed`). SYN-03.
2. Objet absent → création (ou marqueur de suppression si `delete`). SYN-01.
3. Objet absent mais `natural_key` connue → rattachement à l'objet existant. SYN-07.
4. Objet supprimé → `upsert` = conflit `deleted_remotely` ; jamais de réapparition. SYN-08.
5. `delete` alors que l'objet a changé depuis `base_rev` → conflit `modified_remotely`. SYN-08.
6. `upsert` : pour chaque champ, appliqué si `base_rev ≥ rev` serveur **ou** valeur serveur = `base` **ou** valeur serveur = nouvelle valeur ; sinon conflit `field` (valeur serveur conservée, versions locale et distante enregistrées). SYN-05 / SYN-06.

Aucune décision n'utilise l'horloge de l'appareil.

## ACK
Le client supprime de la file uniquement les opérations présentes dans la réponse. Une réponse perdue → l'opération reste → rejouée → résultat identique (pas de doublon).

## RETRY
Erreur réseau : file conservée, `attempts` incrémenté, nouvelle tentative au prochain déclencheur. Erreur d'authentification : état « Session expirée », file conservée (SYN-09). Opération refusée (validation) : isolée, marquée `rejected`, visible, n'empêche pas les autres.

## PULL — `byk_pull(since, max_rows)`
Pages de 500 objets où `rev > curseur`, triés par `rev`. Le curseur est enregistré à chaque page (reprise après interruption).

## RECONCILIATION
Objet reçu : `server` ← état distant ; s'il reste des opérations locales en attente, la vue locale = état distant + patchs en attente rejoués dans l'ordre.

## Conflits
Affichés dans « Synchronisation ». Résolutions :
- `field` : garder cet appareil / garder l'autre (nouvelle opération dont `base` = valeur distante).
- `deleted_remotely` : conserver une copie (nouvel objet) / accepter la suppression.
- `modified_remotely` : garder la version modifiée / confirmer la suppression.

## États affichés
Enregistré localement · Hors connexion · n en attente · Synchronisation en cours · Synchronisé (après confirmation serveur seulement, avec l'heure) · Erreur · Session expirée · Conflits à résoudre · Opérations refusées.

## Limites connues
- Une PWA fermée ne se synchronise pas : la reprise a lieu à la prochaine ouverture.
- Les champs sont fusionnés au premier niveau de `data` ; un tableau est un champ entier.
- Temps réel (v0.7.0) : la table `objects` est publiée pour Supabase Realtime ; un message reçu pour ce compte (RLS) ne sert que de **signal** et déclenche un PULL après 0,8 s (regroupement). Le contenu du message n'est jamais appliqué : curseur, conflits et idempotence restent ceux de `byk_pull`. Si le canal échoue, les déclencheurs ci-dessus suffisent.
