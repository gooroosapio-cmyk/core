# Audit de sécurité — B.I.KUGAN 3.10.1 (12 décembre 2026)

Vérifié sur le code, l'historique Git, le site en production et le projet Supabase.

## Ce qui est en ordre

| Domaine | Constat |
|---|---|
| Clés | Seules l'URL Supabase et la clé **publishable** sont dans l'app (prévues pour être publiques). Aucune clé `service_role` / `sb_secret`, aucun mot de passe, aucune adresse e-mail dans le code, le bundle ni l'historique Git. |
| Base de données | RLS activé sur les 7 tables. Chaque ligne n'est lisible et modifiable que par son propriétaire (`owner_id = auth.uid()`). Les visiteurs non connectés ne lisent rien. |
| Tables privées | `byk_private.admins`, `byk_private.push_keys`, `public.notification_log` : RLS sans règle = accès refusé à tous côté client (voulu). |
| Notifications (3.17) | Clé privée d'envoi lisible du serveur seul. Appel planifié protégé par un secret du coffre Supabase. Inscription liée au compte connecté (code MFA exigé s'il est activé), dix appareils au plus, adresses limitées aux services Google, Mozilla, Apple et Microsoft. Le texte (titre de tâche compris) est chiffré pour l'appareil ; il s'affiche sur l'écran verrouillé selon les réglages du téléphone. Finances, Coffre, notes et journaux ne sont jamais lus. |
| Synchronisation | `byk_push` s'exécute avec les droits de l'utilisateur, refuse un objet d'un autre compte, limite les lots à 500 opérations, rejoue sans doublon. |
| Fonctions admin | `byk_is_admin` / `byk_admin_stats` : vérification côté serveur, e-mail confirmé exigé, `search_path` verrouillé. Signalées par l'outil d'analyse car exécutables par un utilisateur connecté : c'est voulu, elles refusent tout non-admin. |
| Fichiers | Bucket `attachments` privé, 20 Mo max, chaque utilisateur limité à son dossier `uid/`. |
| Site | HTTPS + HSTS preload, CSP stricte (`script-src 'self'`), anti-iframe, `nosniff`, caméra/micro/position désactivés. |
| Code | Aucun HTML injecté depuis les données ; liens des notes limités à `http(s)`. |
| Dépendances | 0 vulnérabilité dans ce qui est livré. Outils de test mis à jour (vitest 5) : les 2 failles critiques ont disparu. Reste 4 alertes modérées dans l'outil de génération du cache hors ligne (`workbox-build` → `glob`), utilisé seulement à la construction, jamais livré. |

## À faire (par toi, dans les tableaux de bord)

1. **Supabase › Authentication › Policies (ou Password security)** : activer « Prevent use of leaked passwords » (option des offres payantes).
2. **Changer le mot de passe du compte de test** (il a circulé dans la conversation).
3. **Rendre privés** les dépôts `senepatrickweb-dotcom/BYAKUGAN` et `gooroosapio-cmyk/core`.
4. Facultatif : activer la double authentification (MFA) sur ton compte Supabase, Vercel et GitHub.

## Améliorations recommandées (non bloquantes)

- Limiter la taille d'un objet synchronisé côté serveur (ex. 1 Mo par opération) pour empêcher un compte de remplir la base.
- Les données restent en clair dans le stockage du navigateur (IndexedDB) de l'appareil : protégées par le verrouillage du téléphone. Dans l'APK, désactiver la sauvegarde Android automatique des données de l'app.

## Mise à jour 3.11.0 — comptes et protection des données

| Point | Constat |
|---|---|
| Accès | Connexion obligatoire. Sans session, l'application n'affiche que l'accueil et la connexion. |
| Isolement | Une base locale par compte (copie de travail), retirée à la déconnexion. Les identifiants serveur incluent le compte. `byk_push` refuse proprement un identifiant déjà pris par un autre compte (statut `rejected`, rien n'est lu ni écrit chez lui). Contrôle fait sur la base : le compte principal voit 0 objet du compte de test, et le compte de test voit ses 5 419 objets. |
| Double authentification | Code TOTP (application d'authentification). Une règle restrictive (`byk_private.mfa_ok`) sur `objects`, `sync_ops`, `sync_conflicts` et les pièces jointes exige une session vérifiée (aal2) dès qu'un code est actif. Sans le code, le serveur ne renvoie aucune donnée. |
| Mot de passe | 8 caractères minimum, lettres et chiffres exigés à la création et au changement. Lien de réinitialisation par e-mail. |
| Sessions | Déconnexion de cet appareil ou de tous les appareils. |
| Droit d'accès et portabilité | Export complet en JSON (Coffre compris), CSV des tâches, rapport PDF, JSON pour IA ou Markdown. |
| Droit à l'effacement | « Supprimer mon compte » : fichiers retirés du stockage, puis `byk_delete_account` (droits du titulaire seulement, code exigé si la double authentification est active) supprime les données et le compte. |
| Offre | Lue dans `app_metadata.plan`, que seul le serveur peut écrire (le compte principal est Pro, le compte de test est Free). |
| Coffre | Envoyé au serveur seulement si l'utilisateur l'accepte (Coffre › Enregistrer dans mon compte ; désactivé par défaut). Stockage privé, réservé au compte par les règles d'accès ; chiffré en transit et sur disque par l'hébergeur, pas de bout en bout. Supprimer un document retire aussi son fichier du serveur. |
| Taille | Chaque objet est limité à 256 Ko côté serveur (contrainte `objects_data_size`). |

Toujours à faire de ton côté : activer « Prevent use of leaked passwords » dans Supabase et changer le mot de passe du compte de test.

## Mise à jour 3.18.0 — projets et carte (29 décembre 2026)

| Point | Constat |
|---|---|
| Accès sans connexion (serveur réel) | 5 tables et 6 fonctions testées : accès refusé. Aucun fichier listé. Appel des notifications sans secret : refusé. |
| Règles d'accès (serveur réel) | Lecture et écriture limitées au propriétaire sur `objects`, `sync_ops`, `sync_conflicts` et les fichiers ; code exigé si la double authentification est active. |
| Code livré | Aucune clé privée, aucune adresse e-mail, aucun HTML issu des données, liens limités à `http(s)`. 0 vulnérabilité dans les dépendances livrées ; 4 alertes modérées dans un outil de construction. |
| Site en ligne | CSP, HSTS, anti-iframe, `nosniff`, caméra, micro et position coupés. |
| Projets et personnes | Enregistrés avec les tâches, budget prévu compris ; c'est désormais écrit dans Paramètres › Confidentialité. Les dépenses gardent leur accord séparé. |
| Appareils notifiés | Corrigé (`v318_push_mfa`) : `push_subscriptions` exige aussi le code si la double authentification est active, en lecture comme en retrait. |

Non testé : attaque d'un compte réel par un autre avec deux sessions en direct, réception des notifications sur le téléphone.
