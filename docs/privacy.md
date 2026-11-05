# Confidentialité et sauvegardes

Mes reçus utilise l’OCR ML Kit sur l’appareil et stocke les achats dans une base
SQLite locale. Cette adaptation ne fournit pas de compte distant, de connexion
bancaire, de backend de stockage ou d’abonnement.

## Données conservées

- Photos des reçus et texte reconnu.
- Magasin, date, articles, quantités, prix, rabais et taxes disponibles.
- Catégories, préférences de classement et notes ajoutées aux reçus.
- Préférences d’interface et brouillons de lecture.

Les photos sont dans le stockage de l’application; la base et les préférences sont
également locales. La sauvegarde Android automatique est désactivée dans la configuration.
L’export JSON permet de produire une sauvegarde et de choisir où la partager ou la stocker.
Ce fichier peut contenir des informations personnelles : conserver ses copies dans
un emplacement choisi et maîtrisé.

## Réseau

Le téléchargement des dépendances et la compilation initiale nécessitent une connexion.
Le client de développement contacte Metro sur l’ordinateur; l’APK autonome embarque
son code et n’en a pas besoin. Aucun service OCR distant ou API d’IA payante n’est
configuré pour le parcours Android canadien.

## Désinstallation et dépannage

La désinstallation ou l’effacement des données Android peut supprimer les reçus,
photos et préférences. Faire une sauvegarde manuelle avant ces opérations.
Une mise à jour avec le même identifiant et la même signature conserve normalement
le stockage existant.

Les builds de développement héritent d’outils de mesure OCR qui peuvent enregistrer
des captures dans `Documents/bench/` de l’application. Considérer ces fichiers comme
personnels; ne pas publier de captures brutes dans Git ou dans une issue.

Pour signaler une erreur, privilégier du texte OCR ou un exemple synthétique. Avant
de joindre un reçu, masquer les informations de carte, de fidélité, les coordonnées,
les codes de transaction et les codes-barres ou QR pouvant les contenir.
