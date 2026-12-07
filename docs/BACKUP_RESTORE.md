# Sauvegarde et restauration

## Ce que le plan Supabase Free inclut
Le plan Free **n'inclut pas de sauvegarde restaurable en libre-service** (les sauvegardes quotidiennes et la restauration à un instant donné sont réservées aux plans payants). Choix du propriétaire : rester en Free et compenser par des exports.

## Les trois copies
1. **Appareils** (IndexedDB) : copie de travail, effaçable par le navigateur.
2. **Supabase** : copie de référence synchronisée.
3. **Export JSON** (Réglages → « Exporter toutes mes données ») : copie indépendante, sous ton contrôle.

## Export JSON (disponible)
Format `byakugan-export` v1 : objets (y compris corbeille et marqueurs de suppression), opérations en attente, conflits, comptages par type, empreinte SHA-256 du contenu, version de l'application. Fréquence conseillée : hebdomadaire, et avant toute opération importante. Ranger le fichier hors du téléphone (ordinateur, disque, stockage personnel).

## Export complet côté serveur (alternative technique)
```bash
pg_dump "postgresql://postgres:<mot-de-passe>@db.jupdwgskmfpgrffbhctt.supabase.co:5432/postgres" \
  --schema=public --data-only -t public.objects -f byakugan-objects.sql
```
(mot de passe de la base : tableau de bord Supabase → Project Settings → Database ; ne jamais le committer).

## Restauration (en cours de développement — Lot 5)
L'import avec prévisualisation, détection des doublons, validation de l'empreinte et choix fusion/restauration n'est **pas encore disponible**. Il ne remplacera jamais une base existante sans confirmation. Test de restauration sur environnement vierge : prévu au Lot 5.

## Quitter Supabase ou Vercel
- Les données sont du Postgres standard + JSON : export `pg_dump` ou export JSON de l'application.
- L'application est un site statique (`dist/`) : déployable sur tout hébergeur.
