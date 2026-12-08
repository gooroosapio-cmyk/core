# Sauvegarde et restauration

## Ce que le plan Supabase Free inclut
Le plan Free **n'inclut pas de sauvegarde restaurable en libre-service** (les sauvegardes quotidiennes et la restauration à un instant donné sont réservées aux plans payants). Choix du propriétaire : rester en Free et compenser par des exports.

## Les trois copies
1. **Appareils** (IndexedDB) : copie de travail, effaçable par le navigateur.
2. **Supabase** : copie de référence synchronisée.
3. **Export JSON** (Réglages → « Exporter toutes mes données », ou page Sauvegarde) : copie indépendante, sous ton contrôle, restaurable.

## Export JSON (disponible)
Format `byakugan-export` v1 : objets (y compris corbeille et marqueurs de suppression), opérations en attente, conflits, comptages par type, empreinte SHA-256 du contenu, version de l'application. Fréquence conseillée : hebdomadaire, et avant toute opération importante. Ranger le fichier hors du téléphone (ordinateur, disque, stockage personnel).

## Export complet côté serveur (alternative technique)
```bash
pg_dump "postgresql://postgres:<mot-de-passe>@db.jupdwgskmfpgrffbhctt.supabase.co:5432/postgres" \
  --schema=public --data-only -t public.objects -f byakugan-objects.sql
```
(mot de passe de la base : tableau de bord Supabase → Project Settings → Database ; ne jamais le committer).

## Restauration (disponible — Réglages → « Restaurer, exports CSV et Markdown »)
1. Synchroniser d'abord l'appareil (si le compte a déjà des données sur le serveur).
2. Choisir le fichier JSON. **Rien n'est écrit à ce stade** : l'application vérifie le format, la version et l'empreinte SHA-256 (un fichier modifié est refusé), liste les erreurs ligne par ligne et simule l'import.
3. Lire l'aperçu : date de la sauvegarde, intégrité, compte d'origine, nombre d'objets à créer, identiques, à mettre à jour, en conflit, ignorés, avec le détail par objet.
4. Choisir le mode :
   - **Fusionner** : ajoute ce qui manque ; en cas de différence, la version actuelle est gardée.
   - **Restaurer** : ajoute ce qui manque et remet la version de la sauvegarde sur les objets qui diffèrent. Les objets créés depuis restent.
5. Si l'import modifie des données existantes : exporter d'abord les données actuelles (bouton proposé) ou confirmer qu'une copie récente existe, puis confirmer.

Garanties : aucun mode ne supprime ; un objet purgé définitivement n'est pas ressuscité ; une relation dont une extrémité manque est ignorée ; réimporter le même fichier ne crée aucun doublon ; les changements partent au serveur par la synchronisation habituelle et une version plus récente du serveur devient un **conflit à résoudre**, jamais un écrasement silencieux. Une sauvegarde d'un autre compte est importée avec de nouveaux identifiants calculés de façon déterministe.

Testé : restauration sur base vide et sur base existante (tests unitaires), sur un nouvel appareil puis synchronisation (test bout en bout), 3 245 objets dans le navigateur. Non testé : restauration sur le Fold7 avec le compte réel.

## Pièces jointes
Les **fichiers ne sont pas inclus** dans l'export JSON : seule leur fiche (nom, taille, empreinte, chemin) l'est, avec le nombre de fichiers envoyés et de fichiers présents seulement sur l'appareil. Pour garder aussi les fichiers : **« Archive avec fichiers (ZIP, restaurable) »**. Elle contient l'export complet et les fichiers présents sur l'appareil (un fichier resté seulement sur le serveur n'est inclus qu'après l'avoir ouvert une fois sur l'appareil). À la restauration (JSON ou ZIP acceptés), chaque fichier est comparé à son empreinte SHA-256 : un fichier altéré est refusé, un fichier déjà présent n'est pas remplacé. Les fichiers envoyés sont dans le stockage privé Supabase (`attachments`) ; les garder aussi ailleurs s'ils sont importants. Après restauration, une fiche dont le fichier manque s'affiche « fichier absent ».

## Exports partiels (lecture, tableur)
Indicateurs, journal des événements, occurrences de routines (CSV : « ; », UTF-8, virgule décimale) et connaissances (Markdown). Ils ne servent pas à restaurer.

## Quitter Supabase ou Vercel
- Les données sont du Postgres standard + JSON : export `pg_dump` ou export JSON de l'application.
- L'application est un site statique (`dist/`) : déployable sur tout hébergeur.
