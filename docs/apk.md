# Compiler et distribuer un APK

Toutes les commandes et les chemins ci-dessous partent de la racine du dépôt.
Préparer les [outils Android, Node 24 et JDK 17](development.md) avant de compiler.

## Compiler sous Windows

Double-cliquer sur `construire_apk.cmd`, ou dans CMD :

```bat
construire_apk.cmd
```

Dans PowerShell :

```powershell
./construire_apk.ps1
```

Le script prépare un build `release` ARM64 avec le code Hermes embarqué, inclut la
licence MIT d’origine et lance les contrôles de signature et de contenu.
L’APK est copié dans `../APK/Pocket-Walley-1.1.1-arm64.apk` pour la version 1.1.1.
Un rapport `.verification.json` et une empreinte `.sha256` sont produits à côté.
Le dossier de sortie est extérieur au dépôt; les APK ne sont pas des fichiers source.

Pour vérifier à nouveau le résultat :

```powershell
./verifier_apk.ps1
```

Le vérificateur contrôle le package `ca.mesrecus.app`, la version déclarée dans
`app.json`, l’architecture ARM64, la signature, l’absence du mode débogage, le bundle
embarqué et la licence. Il compare aussi la signature à la clé locale sauvegardée et
à l’ancien APK de développement si celui-ci est disponible.

## Signature et conservation des données

Le lanceur actuel crée un **APK personnel**. Il conserve le keystore de développement
local pour permettre la mise à jour de l’installation existante. Une sauvegarde de
cette clé est gardée dans `local-signing/mes-recus.keystore`, exclu de Git.

Conserver cette sauvegarde en privé, séparément du dépôt. Un nouveau clone ne récupère
pas la clé de votre installation. Restaurer votre dossier `local-signing/` avant une
compilation destinée à la mettre à jour. Ne pas ajouter ce dossier ou sa clé à une
release GitHub.

Sur Android, ouvrir l’APK et choisir **Mettre à jour**. La conservation des données
demande le même identifiant et la même signature. Ne pas désinstaller l’ancienne
application pour contourner une incompatibilité de signature.

Le build personnel n’est pas une chaîne de signature de publication Play Store.
Une distribution publique demandera une clé dédiée et un plan de migration des
installations déjà signées. Ne pas remplacer silencieusement la clé existante.

## Version et publication GitHub

1. Modifier la version dans `app.json` et `package.json`, ainsi que les métadonnées
   racine de `package-lock.json`. Augmenter `expo.android.versionCode` pour une mise à jour.
2. Exécuter les contrôles du projet et compiler l’APK. Le script synchronise la version
   du projet Android généré depuis `app.json`.
3. Tester l’installation, le lancement sans Metro et un redémarrage avec les reçus conservés.
4. Créer une version dans [GitHub Releases](https://github.com/AnirHmd/Pocket-Walley/releases)
   avec un tag comme `v1.1.1` et les notes de `CHANGELOG.md`.
5. Joindre l’APK et son empreinte SHA-256, en précisant l’architecture et le type de signature.

La présence de ce guide ne signifie pas qu’une release est déjà publiée. Les tests
de compilation et de signature ne remplacent pas l’essai de l’APK sur le téléphone.
