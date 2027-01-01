# Architecture et données

## Parcours d’un reçu

1. `app/(tabs)/scan.tsx` ouvre le parcours de capture ou d’import.
2. `src/services/capture/` prépare le document.
3. `src/services/ocr/imageOcr.ts` appelle ML Kit sur l’appareil.
4. Les services OCR reconstruisent les lignes et analysent le magasin, les dates,
   les quantités, les montants et les taxes. Le parcours canadien est notamment dans
   `src/services/ocr/canadianReceipt.ts`, avec le profil régional `src/config/countries/ca/`.
5. `app/scan/review.tsx` permet la vérification avant l’enregistrement.
6. Les requêtes de `src/db/queries/` enregistrent le reçu et ses articles dans SQLite.
7. L’historique et les dépenses relisent cette même base locale.

## Stockage

La base SQLite `cestapp.db` conserve son nom historique. Drizzle décrit les tables
et les migrations dans `src/db/`. Les montants sont enregistrés en unités mineures
(cents), avec une devise par reçu. Les photos restent dans les fichiers privés de
l’application; les préférences et brouillons utilisent aussi les stores locaux.

Un seul espace est utilisé : aucun compte bancaire ou compte distant n’est nécessaire.
Les suggestions de produits proviennent des achats enregistrés; supprimer tous les
achats d’un produit peut donc le retirer des suggestions. Les catégories créées sont
persistées dans SQLite et les corrections alimentent la catégorisation ultérieure.

## Dates, taxes et rabais

La date imprimée doit être confirmée lorsqu’elle est absente ou ambiguë. Le système
ne doit pas remplacer silencieusement une date incertaine par celle du jour.

L’analyse reconnaît les taxes imprimées TPS/TVQ et leurs variantes anglaises. Le reçu
conserve un total des taxes en base; le détail OCR séparé n’a pas encore de colonnes
structurées dédiées. Les statistiques de catégories utilisent les articles nets;
elles ne répartissent pas automatiquement les taxes du reçu entre les catégories.
Les rabais déjà déduits des articles ne doivent pas être soustraits une seconde fois.

La modification d’un reçu conserve les taxes et les ajustements du total. Elle ne
détermine pas automatiquement la fiscalité de chaque produit modifié.

## Réseau et exécution

Le développement utilise Metro pour envoyer le code au client Android. Un APK
`release` embarque ce code et s’en passe. Metro ne stocke pas les reçus.
Cette adaptation n’ajoute aucune API distante de traitement OCR, aucun backend et
aucune synchronisation des données de l’utilisateur.

Le projet conserve des modules iOS et des modèles de reçus européens hérités de CestApp.

## Limites actuelles

Pour les reçus canadiens, le moteur reconstruit d’abord les rangées depuis leur
position dans l’image. Si les articles et taxes ne totalisent pas le montant imprimé,
il peut retenir les lignes OCR d’origine si elles concordent avec le total. Un total
absent ou un écart de montants reste visible à l’étape de vérification.

Les règles canadiennes sont une première adaptation, avec des tests synthétiques et
quelques essais sur téléphone. Les formats de consignes, retours, coupons non adjacents
et reçus très longs nécessitent encore un corpus de validation. Les zones manuelles
de lecture ne pilotent pas encore le parcours d’analyse canadien.
