# Audit de sécurité — B.I.KUGAN 3.10.1 (12 décembre 2026)

Vérifié sur le code, l'historique Git, le site en production et le projet Supabase.

## Ce qui est en ordre

| Domaine | Constat |
|---|---|
| Clés | Seules l'URL Supabase et la clé **publishable** sont dans l'app (prévues pour être publiques). Aucune clé `service_role` / `sb_secret`, aucun mot de passe, aucune adresse e-mail dans le code, le bundle ni l'historique Git. |
| Base de données | RLS activé sur les 7 tables. Chaque ligne n'est lisible et modifiable que par son propriétaire (`owner_id = auth.uid()`). Les visiteurs non connectés ne lisent rien. |
| Tables privées | `byk_private.admins`, `push_keys`, `notification_log` : RLS sans règle = accès refusé à tous côté client (voulu). |
| Synchronisation | `byk_push` s'exécute avec les droits de l'utilisateur, refuse un objet d'un autre compte, limite les lots à 500 opérations, rejoue sans doublon. |
| Fonctions admin | `byk_is_admin` / `byk_admin_stats` : vérification côté serveur, e-mail confirmé exigé, `search_path` verrouillé. Signalées par l'outil d'analyse car exécutables par un utilisateur connecté : c'est voulu, elles refusent tout non-admin. |
| Fichiers | Bucket `attachments` privé, 10 Mo max, chaque utilisateur limité à son dossier `uid/`. |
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
