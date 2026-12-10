# Sécurité et confidentialité

## En place
- **Authentification** Supabase email + mot de passe ; session persistante renouvelée automatiquement ; récupération par lien email ; déconnexion (les opérations non synchronisées restent sur l'appareil et sont signalées).
- **Isolation** : RLS sur `objects`, `sync_ops`, `sync_conflicts` (`owner_id = auth.uid()`) ; fonctions RPC en `security invoker` ; rôle `anon` sans aucun droit (vérifié sur le projet le 7 décembre 2026). Test automatisé : un second compte ne lit ni ne modifie rien du premier.
- **Validation serveur** : liste fermée de types, `data` objet JSON ≤ 256 Ko, lot ≤ 500 opérations, propriétaire vérifié.
- **Séparation locale** : une base IndexedDB par compte.
- **Secrets** : seule la clé *publiable* est embarquée dans le client. Aucune clé `service_role` dans le code ni dans GitHub. `.env.local` est ignoré par git.
- **En-têtes HTTP** (vercel.json) : CSP stricte (connexions limitées à Supabase), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- **Pas de télémétrie** ni de journalisation de contenus personnels.
- **Notifications push** : les messages sont génériques (aucun titre de routine, de concept ni de décision ne transite par les services push de Google/Apple/Mozilla). Les clés VAPID sont générées par la fonction `byk-notify` et rangées dans le schéma `byk_private` (lecture réservée à `service_role`) ; l'appel planifié est authentifié par un secret Vault généré aléatoirement, jamais affiché. La fonction n'exige pas de JWT Supabase (`verify_jwt: false`) parce qu'elle s'authentifie elle-même : secret du cron, ou jeton utilisateur vérifié pour l'essai. `notification_log` n'a volontairement aucune politique RLS (accès serveur uniquement ; signalé « info » par l'outil d'audit).
- **Pièces jointes** : bucket Supabase Storage privé `attachments` (10 Mo par fichier) ; quatre politiques limitent lecture, ajout, modification et suppression au dossier `<auth.uid()>/` (vérifié le 8 décembre 2026 : un compte ne peut pas écrire dans le dossier d'un autre, `anon` ne voit rien). Empreinte SHA-256 vérifiée au téléchargement. Les fichiers ne sont **pas chiffrés de bout en bout** (même régime que les données).
- **Import** : un fichier dont l'empreinte ne correspond pas est refusé ; un import ne peut ni supprimer, ni ressusciter un objet purgé, ni écrire pour un autre compte (le propriétaire est réécrit, les identifiants sont recalculés).
- **Temps réel** : la table `objects` est publiée pour Supabase Realtime ; la RLS existante limite chaque compte à ses propres lignes et le client n'utilise le message que comme signal de synchronisation.
- **NEXUS** : le contexte exporté ne quitte l'appareil que par copie ou téléchargement manuel ; profil, finance et body sont exclus par défaut ; une catégorie peut être désactivée durablement (exclue même cochée), avec avertissement si d'anciens contextes la contenaient (BYAKUGAN ne peut pas retirer un texte déjà copié). Une réponse importée ne peut ni supprimer, ni modifier, ni toucher aux finances.

## À faire par le propriétaire (tableau de bord Supabase)
1. Authentication → Sign In / Providers → **désactiver « Allow new users to sign up »**.
2. Authentication → Users → **Add user** (ton email + mot de passe fort, « Auto confirm »).
3. Authentication → URL Configuration → Site URL = URL de production Vercel.

## Limites — à connaître
- **Pas de chiffrement de bout en bout.** Les données sont chiffrées en transit (HTTPS) et au repos par l'hébergeur, mais lisibles par Supabase en tant qu'opérateur.
- **Stockage local non chiffré** : sur un appareil déverrouillé, une personne ayant accès au navigateur peut lire la base IndexedDB. La protection repose sur le verrouillage du Fold (choix du propriétaire, pas de PIN applicatif).
- Notifications : l'heure n'est pas garantie (passage toutes les 15 min, économie d'énergie du téléphone) ; sur iPhone/iPad elles exigent l'application installée sur l'écran d'accueil.
- Le navigateur peut effacer le stockage local : demander la protection persistante dans Réglages et exporter régulièrement.
- **Archive ZIP non chiffrée** : comme l'export JSON, elle contient tes données et tes fichiers joints en clair. La ranger dans un endroit privé (pas de partage public).
- La purge définitive efface le contenu sur le serveur ; les exports déjà téléchargés et d'éventuelles sauvegardes de l'hébergeur ne sont pas concernés.
- Un identifiant d'objet appartenant à un autre compte provoque un refus générique (fuite d'existence négligeable : UUID aléatoires).
