<div align="center">

<img src="assets/images/pocket-walley-icon.png" alt="Mascotte de Pocket Walley" width="112">

# Pocket Walley

**Numérisez vos reçus. Retrouvez vos achats. Comprenez vos dépenses.**

Application mobile Android de gestion des achats, adaptée au Canada et au Québec.

**[Télécharger l’APK Android](https://github.com/AnirHmd/Pocket-Walley/releases/download/v1.1.1-branding/Pocket-Walley-1.1.1-android-arm64.apk)**

[![Android](https://img.shields.io/badge/Android-34A853?style=flat-square&logo=android&logoColor=white)](#installation)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](#stack-technique)
[![Expo](https://img.shields.io/badge/Expo-SDK%2057-111827?style=flat-square&logo=expo)](#stack-technique)
[![CI](https://github.com/AnirHmd/Pocket-Walley/actions/workflows/ci.yml/badge.svg)](https://github.com/AnirHmd/Pocket-Walley/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/Licence-MIT-16803C?style=flat-square)](LICENSE)

[English overview](#english-overview) · [Fonctionnalités](#fonctionnalités) · [Installation](#installation) · [Documentation](#documentation)

</div>

---

## Présentation

Pocket Walley transforme les reçus papier en données d’achat consultables. Il permet de photographier un reçu, de vérifier les informations reconnues automatiquement et de suivre ses dépenses — sans connecter un compte bancaire ni créer de compte en ligne.

Ce projet est une adaptation indépendante de [CestApp](https://github.com/jaimebg/CestApp), développé par Jaime Barreto / JBGSoft. Le travail d’adaptation porte notamment sur les formats canadiens, les taxes, la langue et les parcours de gestion des reçus.

## Fonctionnalités

| Numériser et vérifier                                                 | Organiser et analyser                                                  |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Capture photo ou import depuis la galerie                             | Historique des reçus et recherche de produits                          |
| OCR local : magasin, date, articles, prix, quantités, rabais et taxes | Catégories personnalisées et suggestions issues des achats enregistrés |
| Correction manuelle des articles et montants avant validation         | Modification des reçus et notes facultatives                           |
| Confirmation des dates absentes ou ambiguës                           | Dépenses par catégorie, jour, semaine, mois ou année                   |
| Premières règles de lecture pour les enseignes canadiennes            | Export JSON, thème clair/sombre et interface FR/EN                     |

### Une adaptation pensée pour le Canada

| Domaine   | Adaptation                                              |
| --------- | ------------------------------------------------------- |
| Devise    | CAD et formats régionaux `fr-CA`                        |
| Fiscalité | Lecture des mentions TPS/TVQ, GST/QST, HST/TVH          |
| Enseignes | Premières règles Walmart, Costco, Maxi, Super C et IKEA |
| Langue    | Français canadien par défaut, anglais disponible        |

> [!NOTE]
> La reconnaissance OCR dépend de la qualité du reçu et de son format. Les règles canadiennes sont en cours de validation; les tests synthétiques ne mesurent pas la précision sur tous les reçus réels. Android est la plateforme cible; iOS et les formats hérités d’autres pays ne sont pas validés pour cette adaptation.

## Architecture

```text
 Photo / galerie
       |
       v
 OCR local (ML Kit) ---> Analyse canadienne
       |
       v
 Vérification & correction
       |
       v
 SQLite (reçus, articles, catégories)
       |
       +-----> Historique & recherche
       +-----> Statistiques de dépenses
       +-----> Export JSON
```

Les montants sont conservés en cents, avec une devise par reçu. Les photos et préférences restent sur l’appareil. L’application Android n’utilise ni backend de stockage, ni service OCR distant.

Voir [Architecture et données](docs/architecture.md) et [Confidentialité](docs/privacy.md).

## Installation

### Développement Android

**Prérequis :** Node.js 24 (≥ 24.3), npm, JDK 17, Android Studio, SDK Android et émulateur ou appareil en débogage USB.

```bash
git clone https://github.com/AnirHmd/Pocket-Walley.git
cd Pocket-Walley
npm ci --legacy-peer-deps
npx expo run:android
```

Sous Windows, `lancer_android.cmd` prépare l’environnement et lance le client natif. Expo Go ne suffit pas, car l’OCR utilise des modules natifs.

### APK autonome

Sur un téléphone Android ARM64, ouvrez le lien dans le navigateur, puis ouvrez le fichier téléchargé pour installer Pocket Walley. L’application fonctionne sans Metro. [Télécharger Pocket Walley 1.1.1](https://github.com/AnirHmd/Pocket-Walley/releases/download/v1.1.1-branding/Pocket-Walley-1.1.1-android-arm64.apk)

Consultez les [versions publiées](https://github.com/AnirHmd/Pocket-Walley/releases) ou le [guide de compilation APK](docs/apk.md).

**Mise à jour :** conservez le package Android et la signature de votre installation précédente; ne désinstallez pas l’application pour contourner un problème de signature.

## Stack technique

| Domaine              | Technologies                                                         |
| -------------------- | -------------------------------------------------------------------- |
| Mobile               | React Native 0.86.3 · Expo SDK 57 · React 19 · TypeScript            |
| Interface            | Expo Router · NativeWind · Reanimated                                |
| OCR                  | Google ML Kit via `@infinitered/react-native-mlkit-text-recognition` |
| Données              | SQLite · Drizzle ORM · Zustand                                       |
| Internationalisation | i18next · français canadien / anglais                                |
| Qualité              | Jest · Testing Library · ESLint · Prettier · GitHub Actions          |

## Organisation du dépôt

```text
app/                   Écrans et navigation Expo Router
src/
  components/          Composants UI et formulaires
  config/countries/    Formats et règles par pays
  db/                  SQLite, migrations et requêtes
  i18n/                Traductions
  services/            Capture, OCR, analyse, PDF
  store/               État et préférences
  theme/               Système visuel
  utils/               Dates, montants, sauvegardes
assets/                Ressources et visuels hérités
docs/                  Documentation
modules/               Modules natifs locaux
scripts/               Tests, mesure et captures
.github/               CI et modèles de contribution
```

## Vérifications

```bash
npx tsc --noEmit
npm run check
npm test -- --runInBand
```

La CI vérifie TypeScript, ESLint, Prettier, Jest et la génération des projets natifs. Les correctifs Metro/Worklets sont nécessaires au bundle.

## Documentation

| Guide                                              | Contenu                                           |
| -------------------------------------------------- | ------------------------------------------------- |
| [Développement](docs/development.md)               | Installation et dépannage Android/Windows         |
| [Architecture](docs/architecture.md)               | Parcours OCR et stockage                          |
| [APK](docs/apk.md)                                 | Compilation, signature et distribution            |
| [Confidentialité](docs/privacy.md)                 | Données locales et export                         |
| [Adaptation canadienne](docs/adaptation-canada.md) | Historique, décisions, tests et limites           |
| [Contributions](CONTRIBUTING.md)                   | Signaler un problème ou proposer une modification |
| [Changelog](CHANGELOG.md)                          | Historique des versions                           |

### Prochaines étapes

- Tester davantage de reçus anonymisés de différentes enseignes canadiennes.
- Affiner la lecture des retours, consignes, coupons et reçus longs.
- Structurer le détail des taxes dans SQLite et préparer une stratégie de signature publique.
- Produire des captures Android de la version canadienne.

## Licence et attribution

Pocket Walley est maintenu par [Anir Hamdaoui](https://github.com/AnirHmd) et distribué sous [licence MIT](LICENSE).

Il reprend le projet open source [CestApp](https://github.com/jaimebg/CestApp) de **Jaime Barreto / JBGSoft**. Le copyright et la licence d’origine sont conservés. L’architecture, des composants et des ressources graphiques proviennent du projet d’origine; les visuels espagnols hérités ne représentent pas une validation de Pocket Walley.

## English overview

Pocket Walley is a local-first Android receipt tracker adapted for Canada and Quebec. Scan or import a receipt, review OCR results, organize purchases, and explore expenses by category and period. It supports Canadian dollars, French and English, and initial Canadian receipt parsing rules. Data stays on the device; no bank connection or account is required.

Built on the open-source [CestApp](https://github.com/jaimebg/CestApp) project. Android is the target platform, and Canadian OCR rules are still being validated. See the [development guide](docs/development.md) and [MIT license](LICENSE).
