# Développer Mes reçus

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
git clone https://github.com/AnirHmd/Mes-re-us.git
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
locale de `lint-staged`, sans télécharger d’outil avec npx. Si Node n’est pas sur le
PATH, il essaie le runtime Node de Codex dans le dossier personnel. Sans Node disponible,
installer Node puis rouvrir le terminal.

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

## Outils hérités

`scripts/fixtures/`, `scripts/bench/` et `scripts/store-screenshots/` viennent de CestApp.
Les visuels de démonstration espagnols ne sont pas des captures de validation canadienne.
Les scripts de captures peuvent demander des dépendances et des émulateurs supplémentaires.
