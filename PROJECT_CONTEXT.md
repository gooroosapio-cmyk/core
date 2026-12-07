# Contexte du projet

## Vision
BYAKUGAN est le centre de contrôle personnel du programme CORE : capturer → structurer → connecter → comprendre → décider → agir → mesurer → améliorer. Mono-utilisateur, multiappareil (Galaxy Z Fold7 de référence, ordinateur), français, fuseau Africa/Abidjan, devise XOF.

## Sources de référence (ordre d'autorité)
1. Mandat « MASTER PROMPT » (sécurité, persistance, synchronisation).
2. Cahier des charges fonctionnel V1 (règles métier, SYN-01…10, PIL, VIS, AT-REV, recette T01–T55).
3. Instructions de livraison graphique V2 (Drive : tokens, composants, polices, icônes).
4. Cadrage UI/UX V1 — copie dans `docs/references/`, appliqué à partir du Lot 1.
5. Contrats de composants, registres. 6. Maquettes (ambiance uniquement).

## Décisions de cadrage (QCM du 7 décembre 2026)
| Sujet | Décision |
|---|---|
| Supabase | Plan Free ; absence de sauvegarde automatique compensée par export JSON complet régulier |
| Authentification | Email + mot de passe ; inscriptions publiques désactivées ; compte unique |
| Mise en service | Usage réel dès la fin des Lots 0 + 1 |
| Rappels | Notifications push serveur en V1 (catégories et horaires choisis, sans garantie à la minute) |
| Préremplissage | Uniquement les principes R10, marqués « à confirmer » |
| CORE LINK | Export Markdown + JSON, import d'une réponse JSON structurée |
| Verrou | Pas de PIN applicatif ; verrouillage de l'appareil |
| Synchronisation | Dès le Lot 0 (le mandat prime sur le placement L4 du cahier des charges) |

## Glossaire des noms (renommage demandé le 7 décembre 2026)
Les identifiants internes restent ceux du cahier des charges ; seuls les libellés changent (`src/core/labels.ts`).

| Cahier des charges | Nom affiché | Rôle |
|---|---|---|
| PILOT | **FOCUS** | Que faire maintenant |
| VISION | **HORIZON** | Direction et stratégie |
| ATLAS | **CORTEX** | Savoirs et révisions |
| IDEAS | **FORGE** | Laboratoire de pensée |
| RHYTHM | **PULSE** | Discipline et routines |
| EVOLUTION | **PRISME** | Mesure des six piliers |
| Capture universelle | **ÉCLAIR** | Capturer une pensée |
| Boîte de réception | **SAS** | À trier |
| Recherche globale | **SCAN** | Recherche |
| NEURAL MEMORY | **ENGRAM** | Mémoire personnelle |
| Profil R01–R10 | **CODEX** | Référentiel personnel |
| CORE LINK | **NEXUS** | Liaison avec CORE |
| Session de concentration | **PLONGÉE** | Minuteur de focus |
| Perspectives Agir / Panorama | **Action / Orbite** | Deux lectures des mêmes données |

## Ressources
- Supabase : projet `byakugan` (réf. `jupdwgskmfpgrffbhctt`, région eu-west-3 Paris, plan Free).
- Drive : dossier de conception et pack graphique V2 (transmission uniquement, jamais base de production).
