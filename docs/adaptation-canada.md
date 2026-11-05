# Mes reçus — adaptation Android Canada

Ce document conserve l’historique des étapes de l’adaptation, y compris leurs limites
au moment de chaque essai. Les chemins et commandes partent de la racine du dépôt.
Pour les instructions actuelles, consulter [le développement](development.md),
[l’architecture](architecture.md) et [la compilation APK](apk.md).

## APK autonome personnel

`construire_apk.cmd` compile une variante Android `release` pour `arm64-v8a`, avec
le JavaScript, Hermes et les ressources inclus dans l’APK. Aucun serveur Metro n’est
nécessaire à cette variante. Le résultat est copié dans `../APK/`.

La version 1.1.1 utilise le code Android 3 et conserve l’identifiant `ca.mesrecus.app`.
La signature du client de développement local est conservée pour permettre une mise
à jour directe avec les données existantes. Sa clé est sauvegardée dans `local-signing/`,
exclu de Git; conserver ce dossier pour les prochaines mises à jour. Cette signature
convient à cette installation personnelle. Une publication publique demandera une
stratégie de signature de publication et de migration adaptée.

`verifier_apk.ps1` contrôle la signature et sa correspondance avec la clé sauvegardée
(ainsi que le build local précédent s’il est disponible), l’identifiant, la version, l’architecture, l’absence du mode débogage,
la présence du code embarqué et de la licence MIT d’origine. Il produit un rapport
JSON et une empreinte SHA-256 à côté de l’APK.

Sur le téléphone, ouvrir le fichier APK et choisir la mise à jour de Mes reçus pour
conserver les reçus, photos, catégories et préférences de cette installation.

Compilation autonome 1.1.1 réussie : `../APK/Mes-recus-1.1.1-arm64.apk`.
Signature et correspondance avec la clé sauvegardée vérifiées, mode débogage désactivé,
code Hermes embarqué (6 182 744 octets), licence MIT incluse. Les contrôles Android
`lintVitalRelease` ont réussi après avoir réservé les traductions d’autorisations iOS
à la plateforme iOS dans `locales/fr.json`. Cet APK reste à essayer sur le téléphone.

## Derniers correctifs de l’interface

- Chaque reçu enregistré peut recevoir une note facultative, sur plusieurs lignes.
  « Ajouter une note… » ouvre la modification du reçu; le champ Notes peut être vidé
  pour supprimer la note. Le texte est conservé dans la colonne SQLite existante
  `receipts.notes` et dans les exports. Une modification de note seule conserve
  l’heure précise, les montants et les produits du reçu.
- Un balayage horizontal change d’onglet dans l’ordre Accueil → Numériser → Historique
  → Dépenses : vers la gauche pour avancer, vers la droite pour revenir, sans boucle
  aux extrémités. Les gestes courts accidentels, verticaux et diagonaux sont ignorés;
  le geste est désactivé pendant la saisie au clavier et hors des quatre onglets.
  Les boutons du menu restent disponibles.

- Le formulaire d’article est partagé entre le scan et la modification d’un reçu
  enregistré : création de catégories et suggestions de produits sont disponibles
  dans les deux parcours.
- La modification d’un reçu conserve ses taxes, son rabais et les ajustements du
  total imprimé. Les changements de prix appliquent leur différence au total;
  les taxes enregistrées ne sont pas recalculées automatiquement. Les taxes déjà
  supprimées par une ancienne modification ne sont pas reconstituées par ce correctif.
- L’accueil et les réglages proposent uniquement Français et English. Une préférence
  espagnole précédemment enregistrée est remplacée par le français, sans réinitialiser
  le thème ou l’état de l’accueil.
- Dépenses propose Jour, Semaine, Mois et Année, des flèches de navigation, une sélection
  directe de date/mois/année et un retour à la période actuelle. Les semaines sélectionnées
  vont du lundi au dimanche. Les montants, graphiques, catégories et comparaisons utilisent
  la même période et la même devise. Les réponses d’une ancienne requête sont ignorées
  après une nouvelle navigation.

Validation de ces correctifs : 87 suites et 799 tests réussis, TypeScript, ESLint,
mise en forme et génération Android de développement réussis. Le parcours réel
« reçu enregistré → modifier → ajouter un article → créer une catégorie → enregistrer »
est couvert par un test d’interface, avec contrôle de la conservation des taxes.

## Inspection du 3 novembre 2026

Source : https://github.com/jaimebg/CestApp

Révision inspectée : `26a0e24f22bd4935a0f35544499a90fa52b67fbb`.

La licence MIT permet la modification et la redistribution sous réserve de conserver
le copyright et le texte de permission. Le fichier LICENSE original est conservé.
Les dépendances et les actifs graphiques devront être revus avant une publication;
le nom Mes reçus et l’identifiant `ca.mesrecus.app` servent au développement.

Le package.json réel utilise Expo `~57.0.23`, React Native `0.86.3`, React `19.2.3`,
TypeScript `~6.0.3`, Expo Router, NativeWind, Zustand, i18next, Drizzle et expo-sqlite.
L’OCR est ML Kit via `@infinitered/react-native-mlkit-text-recognition`.
Le README indiquait encore React Native 0.86.2. Le verrou npm fourni était incohérent
avec les dépendances déclarées; il a été régénéré par npm install.

| Emplacement             | Rôle                                                               |
| ----------------------- | ------------------------------------------------------------------ |
| `app/`                  | Accueil, capture, vérification, historique, statistiques et détail |
| `src/services/ocr/`     | OCR, reconstruction des lignes et analyse des reçus                |
| `src/config/countries/` | Formats régionaux et modèles de magasins                           |
| `src/db/`               | SQLite, migrations, articles, catégories et statistiques           |
| `src/i18n/`             | Textes de l’interface                                              |
| `src/store/`            | Préférences et état local                                          |

## Périmètre

Une personne, un espace local. Photo → OCR sur l’appareil → vérification manuelle →
enregistrement SQLite en cents. Les articles conservent nom, quantité, prix et catégorie.
La recherche par article, l’historique et les dépenses par période/catégorie existent déjà
dans CestApp et sont réutilisés. Aucune intégration bancaire, authentification, API distante
ou facturation n’est ajoutée. La sauvegarde Android automatique est désactivée; l’export
manuel existant reste disponible.

## Première étape implémentée

- Français par défaut, formats `fr-CA`, CAD pour les nouveaux achats et montants français.
- Identité Android distincte pour éviter d’écraser l’application d’origine.
- Profil Canada, détection par TPS/TVQ, identifiants fiscaux ou code postal canadien.
- Première analyse bilingue des entêtes Walmart, Costco, Maxi et Super C.
- Lignes avec code produit, indicateurs fiscaux, quantité explicite et poids sur une ligne
  complémentaire; rabais immédiatement sous le produit déduit de son prix net.
- Taxes imprimées TPS/TVQ/GST/QST/HST/TVH additionnées, sans calculer la fiscalité des produits.
- Comparaison articles nets + taxes au total canadien, avec tolérance d’un cent.
- Correction du total et des taxes avant validation.
- Date ISO ou numérique non ambiguë; une date absente, invalide ou ambiguë demande une
  confirmation au lieu d’enregistrer silencieusement la date du jour.

Le stockage existant garde le total des taxes et le texte OCR original. Le détail des
taxes identifié pendant l’analyse n’a pas encore de colonne dédiée. Les rabais sont
déjà intégrés aux prix nets des articles : ne pas les soustraire une deuxième fois.
Les statistiques par catégorie reflètent les articles nets; les taxes restent au niveau
du reçu et ne sont pas réparties artificiellement entre catégories.

## Plan de la suite

1. Valider capture, permissions, persistance après redémarrage et fonctionnement en mode
   avion sur Android; tester petit écran, clavier et mode sombre.
2. Constituer un corpus local de photos anonymisées des quatre magasins : achats mixtes,
   fruits au poids, coupons Costco/Walmart, consignes, retours et reçus longs. Ne pas
   publier les photos ou les numéros de carte dans ce dépôt public.
3. Transformer ces lectures ML Kit en fixtures réelles; seulement ensuite annoncer des
   modèles de magasins fiables. Les tests actuels sont synthétiques et ne mesurent pas
   la précision photo/OCR. Les codes produit et dispositions propres à chaque magasin
   nécessiteront encore des ajustements.
4. Ajouter les taxes séparées en SQLite avec migration, affichage/correction TPS et TVQ
   et sauvegarde du détail. Traiter les consignes, retours et coupons non adjacents.
5. Revoir les actifs hérités et les textes de confidentialité avant de distribuer un APK.

Les dates comme `03/11/2026` sont volontairement laissées à confirmer : les magasins
canadiens n’utilisent pas tous le même ordre. Les mois français en lettres ou abrégés
(par exemple `26 OCT. 2026`) sont maintenant reconnus. Aucune extraction de prix n’est présentée comme certaine.

## Améliorations après le premier essai sur téléphone

- Reconnaissance d’IKEA, y compris une confusion OCR entre `I` et `1`, et recherche du
  nom d’un magasin canadien inconnu dans l’entête.
- Association des descriptions sans prix avec la ligne suivante de quantité/prix,
  notamment les lignes IKEA `Art/EAN`, description puis `1 * 7,99 7,99 FP`.
- Les libellés des zones de lecture suivent aussi le français.
- Dans l’édition d’un article, ouvrir sa catégorie, saisir un nom puis utiliser
  « Créer et sélectionner ». La catégorie est enregistrée immédiatement dans SQLite.
  Un nom identique avec une autre casse ou des accents ne crée pas une seconde catégorie.
- Une fois le reçu validé, ses produits sont disponibles dans les prochaines saisies.
  À partir de deux lettres, l’édition d’un article propose les produits enregistrés;
  saisir `frite` retrouve `Frites`. Choisir une suggestion reprend son nom, sa catégorie
  et son dernier prix unitaire dans la devise du reçu, avec une quantité initiale de 1.
  Ce prix reste à vérifier pour le nouvel achat. Les suggestions viennent des achats
  enregistrés; supprimer tous les achats d’un produit le retire donc des suggestions.
- Une correction de catégorie enregistrée sert aussi de préférence générale pour
  ce produit lors des prochains achats.

Vérifications : 80 suites, 774 tests réussis; tests SQLite réels via le moteur Node
avec les migrations du projet, tests des formulaires et du reçu IKEA transcrit depuis
la capture (sans données de carte). TypeScript et génération Android de développement
réussis. Les tests SQLite demandent un Node récent disposant de `node:sqlite` et de
`StatementSync.setReturnArrays` (vérifiés ici avec Node 24).

Pour essayer les changements, recharger l’application avec `r` dans le terminal Expo,
puis numériser à nouveau le reçu pour renouveler les résultats de lecture du brouillon.

## Démarrage sous Windows

Depuis CMD, utilisez `lancer_android.cmd`, ou double-cliquez sur ce fichier dans
l’Explorateur. Il exécute le script PowerShell et garde la fenêtre ouverte en cas
d’erreur. La commande `./lancer_android.ps1` ci-dessous est destinée à PowerShell.

```bat
cd /d "C:\Users\anirh\Documents\ChatGPT\Budgeting\CestApp"
lancer_android.cmd
```

Sur ce poste, depuis le dossier du projet, `./lancer_android.ps1` prépare les variables
de la session, utilise le JDK 17 portable et retrouve npm via Codex si nécessaire. Il installe
les dépendances si elles sont absentes, puis lance Expo Android. Il faut un émulateur
démarré ou un téléphone avec débogage USB. Le script ne modifie pas les variables système.

Installer Node compatible avec Expo 57 et npm, Android Studio, son SDK Android et un JDK 17.
React Native recommande [JDK 17](https://reactnative.dev/docs/set-up-your-environment).
Définir `ANDROID_HOME` vers le SDK et `JAVA_HOME` vers ce JDK. Le JBR 25 fourni par Android
Studio sur ce poste a bloqué la configuration CMake; un JDK 17 portable a été téléchargé
dans `../tools/jdk17/`, sans modifier Java globalement. Démarrer un émulateur ou connecter un téléphone
avec débogage USB.

```powershell
cd C:\Users\anirh\Documents\ChatGPT\Budgeting\CestApp
npm ci
npx tsc --noEmit
npm test -- --runInBand
npm run check
npx expo run:android
```

Expo Go ne charge pas les modules OCR natifs. `expo run:android` génère les fichiers
natifs, compile puis installe un client de développement. Aucun backend n’est nécessaire.
Le démarrage Metro peut demander Internet sur le poste pour installer les outils, mais
la lecture des reçus et SQLite s’exécutent ensuite sur l’appareil.

Dans cette session, Node est fourni par Codex et npm n’était pas sur le PATH. L’installation
a utilisé le lanceur pnpm fourni avec Codex pour exécuter npm 11, sans changer le gestionnaire
du projet. Les tests peuvent demander des permissions pour leur cache temporaire Windows.

## Vérifications de cette première étape

Le mode Bundle de Worklets nécessite les correctifs Metro fournis par le projet.
Expo charge aussi une copie imbriquée de Metro 0.84.5 sous `@expo/metro`, tandis que
les correctifs initiaux visaient seulement Metro 0.84.4 à la racine. Les deux nouveaux
correctifs `@expo+metro++metro…` couvrent cette copie et son runtime; `postinstall` échoue
explicitement si un correctif ne peut pas être appliqué. Après un changement de ces
patches, arrêter puis relancer Metro pour qu’il charge le code corrigé.

Vérification du correctif : application des patches réussie deux fois; export Android
Hermes de production et génération Android en mode développement réussis avec cache neuf.

- Suite complète : 77 suites et 764 tests réussis, dont les cas canadiens synthétiques.
- Dernier test ajouté : résumé des économies distinct du total; les 16 cas canadiens réussissent.
- TypeScript, ESLint et vérification de mise en forme : réussis.
- Les trois tests d’interface qui dépendent de l’anglais choisissent maintenant leur langue explicitement.
- Préparation native Android : réussie avec Expo.
- Compilation `app:assembleDebug` : réussie avec JDK 17, pour `arm64-v8a`.
  APK : `android/app/build/outputs/apk/debug/app-debug.apk` (environ 117 Mo).
  Il s’agit d’un client de développement qui charge le JavaScript depuis Metro;
  ce fichier n’est pas encore un APK autonome de distribution.
- Les photos réelles, la lecture sur téléphone et le redémarrage avec persistance restent à valider.

Le chemin canadien reconstruit les lignes depuis la géométrie OCR et conserve sa propre
lecture des dates et taxes; les zones personnalisées ne modifient pas encore ce chemin.
Sur cette adaptation destinée au Canada, un nom d’enseigne connue sans marque explicite
USD/US$/EUR est aussi traité comme canadien, même sans ligne de taxe imprimée.
