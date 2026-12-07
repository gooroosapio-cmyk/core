# Sécurité et confidentialité

## En place
- **Authentification** Supabase email + mot de passe ; session persistante renouvelée automatiquement ; récupération par lien email ; déconnexion (les opérations non synchronisées restent sur l'appareil et sont signalées).
- **Isolation** : RLS sur `objects`, `sync_ops`, `sync_conflicts` (`owner_id = auth.uid()`) ; fonctions RPC en `security invoker` ; rôle `anon` sans aucun droit (vérifié sur le projet le 7 décembre 2026). Test automatisé : un second compte ne lit ni ne modifie rien du premier.
- **Validation serveur** : liste fermée de types, `data` objet JSON ≤ 256 Ko, lot ≤ 500 opérations, propriétaire vérifié.
- **Séparation locale** : une base IndexedDB par compte.
- **Secrets** : seule la clé *publiable* est embarquée dans le client. Aucune clé `service_role` dans le code ni dans GitHub. `.env.local` est ignoré par git.
- **En-têtes HTTP** (vercel.json) : CSP stricte (connexions limitées à Supabase), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- **Pas de télémétrie** ni de journalisation de contenus personnels.

## À faire par le propriétaire (tableau de bord Supabase)
1. Authentication → Sign In / Providers → **désactiver « Allow new users to sign up »**.
2. Authentication → Users → **Add user** (ton email + mot de passe fort, « Auto confirm »).
3. Authentication → URL Configuration → Site URL = URL de production Vercel.

## Limites — à connaître
- **Pas de chiffrement de bout en bout.** Les données sont chiffrées en transit (HTTPS) et au repos par l'hébergeur, mais lisibles par Supabase en tant qu'opérateur.
- **Stockage local non chiffré** : sur un appareil déverrouillé, une personne ayant accès au navigateur peut lire la base IndexedDB. La protection repose sur le verrouillage du Fold (choix du propriétaire, pas de PIN applicatif).
- Le navigateur peut effacer le stockage local : demander la protection persistante dans Réglages et exporter régulièrement.
- La purge définitive efface le contenu sur le serveur ; les exports déjà téléchargés et d'éventuelles sauvegardes de l'hébergeur ne sont pas concernés.
- Un identifiant d'objet appartenant à un autre compte provoque un refus générique (fuite d'existence négligeable : UUID aléatoires).
