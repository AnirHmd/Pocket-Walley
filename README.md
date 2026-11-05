# Mes reçus

Application Android de suivi des achats par reçus, adaptée au Canada et au Québec.
Photographiez un reçu, vérifiez les articles reconnus, puis retrouvez vos achats et
vos dépenses dans un espace personnel stocké sur votre appareil.

**Français et anglais · CAD · SQLite local · OCR sur l’appareil · Licence MIT**

Ce projet est une adaptation indépendante de [CestApp, créé par Jaime Barreto / JBGSoft](https://github.com/jaimebg/CestApp).
Il conserve son historique et sa licence. Cette version cible Android; les composants
iOS hérités ne sont pas validés pour cette adaptation.

## Fonctionnalités

- Capture d’un reçu par photo ou import depuis la galerie.
- Extraction locale du magasin, de la date, des articles, des quantités, des prix,
  des rabais, des taxes et du total, selon les informations lisibles sur le reçu.
- Vérification et correction avant enregistrement; confirmation de la date si elle
  est absente ou ambiguë.
- Premières règles canadiennes pour Walmart, Costco, Maxi, Super C et IKEA.
- Affichage CAD et lecture des mentions TPS/TVQ et GST/QST.
- Catégories personnalisées et suggestions de produits provenant des achats enregistrés.
- Modification des reçus, notes facultatives, historique et recherche de produits.
- Dépenses par catégorie et par jour, semaine, mois ou année, avec navigation entre périodes.
- Thèmes clair et sombre, interface en français ou en anglais et balayage entre les onglets.
- Export et restauration d’une sauvegarde JSON.

L’OCR reste à vérifier : une photo floue, un format inhabituel ou un rabais complexe
peut nécessiter une correction. Les tests automatisés ne constituent pas une mesure
de précision sur tous les reçus de ces magasins.

## Installer l’application

Les APK publiés seront disponibles dans les [versions GitHub](https://github.com/AnirHmd/Mes-re-us/releases).
Si aucune version n’y est encore publiée, suivez le [guide de compilation APK](docs/apk.md).

L’APK personnel 1.1.1 cible les appareils Android ARM64, notamment le Samsung utilisé
pour les essais. Il embarque le code de l’application : aucun serveur Metro ni ordinateur
n’est nécessaire pour l’utiliser. Pour conserver vos données lors d’une mise à jour,
installez une version portant la même signature, sans désinstaller l’ancienne.

## Lancer le développement

Prérequis : **Node.js 24** (24.3 ou supérieur dans la branche 24), npm, **JDK 17**, Android
Studio avec le SDK Android et un émulateur démarré ou un téléphone en débogage USB.

```bash
git clone https://github.com/AnirHmd/Mes-re-us.git
cd Mes-re-us
npm ci
npx expo run:android
```

Sous Windows, après configuration du SDK et du JDK, vous pouvez aussi utiliser
`lancer_android.cmd`. Ce lanceur retrouve le Node fourni par Codex lorsqu’il est présent.
**Expo Go ne suffit pas**, car l’OCR utilise des modules natifs.

Le client de développement charge le code depuis Metro sur l’ordinateur. Ce serveur
sert au développement; ce n’est pas un serveur de stockage des reçus.

## Organisation du dépôt

```text
app/                 Écrans et routes Expo Router
src/
  components/        Formulaires, reçus, graphiques et composants partagés
  config/countries/  Formats régionaux et détection des enseignes
  db/                Schéma SQLite, migrations et requêtes
  i18n/              Traductions de l’interface
  navigation/        Navigation et règles des gestes
  services/          Capture, OCR, analyse des reçus, PDF et stockage
  store/             Préférences et état de l’application
  theme/             Couleurs, typographie et accessibilité
  utils/             Dates, montants, sauvegardes et périodes
assets/              Images et ressources héritées
locales/             Textes natifs des autorisations, distincts de src/i18n/
modules/             Modules natifs locaux hérités de CestApp
patches/             Correctifs des dépendances appliqués à l’installation
scripts/             Outils de fixtures, mesures et captures de démonstration
docs/                Guides du projet et historique de l’adaptation
.github/             Tests automatiques et formulaires de contribution
```

Les tests sont placés dans des dossiers `__tests__` près du code concerné.
Les lanceurs Windows restent à la racine pour être accessibles par double-clic.

## Documentation

- [Développement et dépannage Windows/Android](docs/development.md)
- [Architecture et données locales](docs/architecture.md)
- [Compilation, signature et distribution d’un APK](docs/apk.md)
- [Confidentialité et sauvegardes](docs/privacy.md)
- [Historique technique de l’adaptation canadienne](docs/adaptation-canada.md)
- [Contribuer au projet](CONTRIBUTING.md)
- [Modifications par version](CHANGELOG.md)

## Vérifications

```bash
npx tsc --noEmit
npm run check
npm test -- --runInBand
```

GitHub Actions exécute ces contrôles et vérifie la génération des projets natifs.
Les correctifs Metro/Worklets de `patches/` sont nécessaires au fonctionnement du bundle.

## Technologies

| Domaine                 | Outils                                                 |
| ----------------------- | ------------------------------------------------------ |
| Application             | React Native 0.86.3, React 19, Expo SDK 57, TypeScript |
| Navigation et interface | Expo Router, NativeWind, Reanimated                    |
| OCR Android             | Google ML Kit via le module natif @infinitered         |
| Données                 | expo-sqlite, Drizzle ORM, Zustand                      |
| Langues                 | i18next, français canadien et anglais                  |
| Tests                   | Jest, Testing Library, tests SQLite locaux             |

## Données personnelles

Une personne, un espace local : pas de banque connectée, de compte utilisateur à créer,
de backend applicatif ou d’abonnement. La capture OCR et l’analyse s’exécutent sur
l’appareil. La base, les photos et les préférences restent dans le stockage de
l’application; un export manuel produit un fichier dont vous choisissez la destination.
Voir le [guide de confidentialité](docs/privacy.md).

## Licence et origine

Distribué sous [licence MIT](LICENSE). Le copyright et le texte de licence d’origine
de **Jaime Barreto / JBGSoft** sont conservés. L’adaptation canadienne est maintenue
dans [AnirHmd/Mes-re-us](https://github.com/AnirHmd/Mes-re-us).

Les images, outils de captures et composants pour d’autres pays hérités de CestApp
restent identifiés comme tels; ils ne démontrent pas une validation de cette version
sur ces plateformes ou dans ces pays.
