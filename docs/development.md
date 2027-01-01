# Développer Pocket Walley

Les commandes de ce guide s’exécutent à la racine du dépôt, sauf indication contraire.

## Prérequis

- Node.js 24, version 24.3 ou supérieure dans cette branche, avec npm. Les tests de
  base de données utilisent `node:sqlite` et `StatementSync.setReturnArrays`.
- JDK 17, configuré dans `JAVA_HOME`.
- Android Studio, Android SDK et un émulateur ou un appareil avec débogage USB.
- `ANDROID_HOME` pointe vers le SDK; sous Windows, il est généralement dans
  `%LOCALAPPDATA%\Android\Sdk`.

Le JDK 17 est recommandé pour cette configuration. Le JBR 25 d’Android Studio a
bloqué la configuration CMake sur le poste de développement initial.

## Installation

```bash
git clone https://github.com/AnirHmd/Pocket-Walley.git
cd Mes-re-us
npm ci
npx expo run:android
```

Sous CMD Windows, `lancer_android.cmd` prépare l’environnement puis lance la compilation
et l’installation du client de développement. Sous PowerShell : `./lancer_android.ps1`.
Le lanceur cherche aussi un JDK portable dans `../tools/jdk17/`; ce dossier propre au
poste n’est pas distribué avec le dépôt.

Les dossiers `android/` et `ios/` sont générés par Expo et exclus de Git. Les modules
natifs ML Kit nécessitent un client de développement : Expo Go ne les fournit pas.

## Téléphone en USB

1. Activer les options développeur et le débogage USB sur Android.
2. Brancher le téléphone et accepter son autorisation de débogage.
3. Vérifier sa présence avec `adb devices` depuis les outils Android.
4. Lancer `npx expo run:android --device` et choisir le téléphone.

Pour un client de développement via USB, si Metro n’est pas joignable :

```bash
adb reverse tcp:8081 tcp:8081
npx expo start --dev-client --clear
```

Sélectionner l’appareil avec `adb -s SERIAL` si plusieurs appareils ou émulateurs sont connectés.
L’[APK autonome](apk.md) ne nécessite pas Metro.

## Contrôles avant un commit

```bash
npx tsc --noEmit
npm run check
npm test -- --runInBand
```

Le hook Git exécute ESLint et Prettier sur les fichiers préparés. Il utilise la copie
locale de `lint-staged`. Node et npm doivent être accessibles depuis le terminal.

## Erreur Metro « Failed to get the SHA-1 »

Les correctifs des copies racine et imbriquées de Metro sont dans `patches/`.
`npm ci` les applique et échoue si l’un d’eux ne peut pas être appliqué. Après une
modification de ces correctifs, arrêter Metro puis le relancer avec `--clear`.
Ne pas supprimer les patches pour contourner le problème Worklets.

## Données et tests

Les tests d’interface et de logique sont placés près du code dans `__tests__/`.
Les cas canadiens sont notamment dans
`src/services/ocr/__tests__/canadianReceipt.test.ts`.
Préférer des exemples synthétiques ou anonymisés; ne pas ajouter de photos personnelles,
de bases SQLite réelles ou de captures affichant des coordonnées bancaires au dépôt.

### Validation de la lecture complète

Pour mesurer les résultats sur les reçus québécois, conserver les sorties ML Kit
dans le dossier local `captures` du benchmark et créer une référence par reçu
dans `truth`. La référence contient le commerçant, la date, la devise, le total,
les produits avec leurs prix de ligne et quantités, ainsi que les identifiants
des captures correspondantes. Plusieurs photos du même reçu mesurent la stabilité
entre prises de vue. Garder toutes ces photos dans le même lot et réserver des
reçus différents pour la validation finale.

Avec `BENCH_DIR` défini vers ce dossier local hors dépôt, `npm run bench` rapporte
séparément le total, les articles retrouvés et les reçus entièrement corrects.
Quand la devise est renseignée, elle fait partie du contrôle du total. Un prix
associé au mauvais article ou une quantité erronée compte comme une erreur.

### Modèle de détection du total

Le modèle local classe des montants déjà présents dans la lecture OCR. Dans le parcours
canadien, il intervient si aucun total explicite n’a été lu. La proposition doit
correspondre à la somme des articles et des taxes pour être utilisée. La lecture
reste à vérifier dans l’écran de révision.

Les premiers coefficients proviennent des transcriptions annotées
[ICDAR2019-SROIE](https://github.com/jsdnrs/ICDAR2019-SROIE), publiées sous CC BY 4.0
par le projet jsdnrs et issues du concours ICDAR 2019 (Huang et al.).
Sur le même lot de 297 reçus, la première version avec le modèle lisait 80 totaux
correctement, en sélectionnait 7 de façon erronée et laissait 210 champs vides.
Le score manquait de séparation dans 112 de ces 210 cas et tous les candidats
corrects étaient exclus dans 40 cas. Les règles reconnaissent maintenant davantage
de libellés, distinguent la taxe du total taxes incluses et tiennent compte du
montant final après arrondi imprimé. Les règles seules lisent maintenant
261 totaux correctement (5 erronés, 31 vides). Avec le modèle réentraîné, le
résultat est de 266 totaux corrects, 5 erronés et 26 vides.

Une seconde analyse du même lot a isolé les colonnes fusionnées, les libellés
décalés, les sous-totaux des sommaires de taxes et les arrondis imprimés. La
lecture rapproche aussi un montant imprimé de la différence entre l’argent
remis et la monnaie rendue, lorsque ces indications décrivent un seul règlement.
Sur les 297 reçus, le moteur obtient maintenant 294 correspondances exactes,
1 écart avec l’annotation et 2 champs vides. L’écart restant est un reçu qui
imprime 7,20 comme sous-total et 7,65 comme net à payer. Le règlement de 10,00
avec 2,35 de monnaie confirme 7,65. Sur les deux autres, le texte annoté ne
rattache aucun montant distinct au libellé de total. Le benchmark reste compté
avec ses annotations d’origine. Le lot a servi au diagnostic, donc ce résultat
décrit la correction des cas observés.

Le test utilise des transcriptions annotées de reçus malaisiens. La précision sur
des photos québécoises lues par ML Kit reste à mesurer.

Pour entraîner à nouveau le modèle, utiliser `data/train/metadata.jsonl` et
`data/test/metadata.jsonl` du dépôt de données. Le script accepte aussi des fichiers
JSONL contenant un objet par reçu avec `lines` (lignes OCR), `totalCents` (total vérifié
en cents) et `group` (identifiant de l’enseigne ou du groupe de reçus à garder ensemble).
Les fichiers de données et les rapports restent locaux. Les deux lots doivent couvrir
des groupes distincts.

```powershell
npm.cmd exec --offline -- tsx scripts/train-receipt-total.mjs chemin/train.jsonl chemin/test.jsonl .expo/receipt-total-model.json
```

Le script réserve une validation par enseigne dans le lot d’entraînement et affiche
les scores de l’application avec et sans le modèle. Après comparaison, le JSON
validé peut remplacer `src/services/ocr/receiptTotalModel.json`.

### Reçus Humans in the Loop

L’import de l’[archive Humans in the Loop](https://humansintheloop.org/resources/datasets/free-receipt-ocr-dataset/)
convertit les transcriptions et les rectangles du format Supervisely en JSONL. Il
utilise l’étiquette `Total` comme référence et répartit les reçus selon le nom
normalisé du commerce. Les données de travail restent dans le dossier local
ignoré par Git.

```powershell
python scripts/prepare-hitl-receipts.py "C:\chemin\Receipt dataset.tar" .expo/hitl-receipts
npm.cmd exec --offline -- tsx scripts/train-receipt-total.mjs --evaluate .expo/hitl-receipts/all.jsonl src/services/ocr/receiptTotalModel.json
npm.cmd exec --offline -- tsx scripts/train-receipt-total.mjs .expo/hitl-receipts/train.jsonl .expo/hitl-receipts/test.jsonl .expo/hitl-receipts/model.json
```

Sur 192 reçus, 149 disposent d’un montant de référence unique, positif et
associé à un nom de commerce. Avant l’analyse des écarts, le moteur en lisait
105 correctement, produisait 5 totaux erronés et laissait 39 champs vides.
Les deux modèles donnaient alors les mêmes prédictions sur le lot de 42 reçus
réservé au test (30 correctes, 1 erronée et 11 vides).

Les corrections reconnaissent les décimales espacées, les libellés tronqués et les
totaux précédés d’un horodatage. Elles séparent les champs financiers regroupés
sur une même ligne et donnent priorité au total de l’achat sur le montant de la
commande ou le solde après paiement. Un libellé incomplet comme `TO-GO` peut
servir à lire le total si son montant imprimé concorde avec le sous-total et la
taxe imprimés.

Le score est maintenant de 149 bons totaux sur les 149 reçus analysés (147 avec
les règles seules). Sur SROIE, le modèle en place conserve le même résultat,
soit 294 correspondances, 1 écart d’annotation et 2 champs vides sur 297 reçus.
Le lot Humans in the Loop a servi au diagnostic et à la correction des règles.
Cette mesure part des transcriptions fournies. Les essais sur de nouvelles photos
avec ML Kit restent à faire.

## Outils hérités

`scripts/fixtures/`, `scripts/bench/` et `scripts/store-screenshots/` viennent de CestApp.
Les visuels de démonstration espagnols ne sont pas des captures de validation canadienne.
Les scripts de captures peuvent demander des dépendances et des émulateurs supplémentaires.
