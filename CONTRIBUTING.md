# Contribuer à Pocket Walley

Cette adaptation cible Android, le Canada et le Québec, avec une interface française
et anglaise et un stockage local. Le projet d’origine est [CestApp](https://github.com/jaimebg/CestApp).

## Signaler un problème

Ouvrir une [issue](https://github.com/AnirHmd/Pocket-Walley/issues) en indiquant la version
de l’application, le modèle Android, les étapes, le résultat obtenu et celui attendu.
Pour l’OCR, préciser le magasin, le texte reconnu et les montants corrigés.
Les noms de magasins reconnus ne garantissent pas une lecture parfaite de leur format.

Utiliser des exemples synthétiques ou anonymisés. Ne pas joindre de base personnelle,
de clé de signature ou de reçus contenant des informations de paiement ou de fidélité.

## Développer une modification

1. Suivre le [guide de développement](docs/development.md).
2. Créer une branche à partir de `main` et limiter chaque changement à un besoin précis.
3. Pour l’analyse canadienne, partir de `src/services/ocr/canadianReceipt.ts` et des
   tests de `src/services/ocr/__tests__/canadianReceipt.test.ts`.
4. Ajouter un test utile pour un nouveau format ou une régression de comportement.
5. Exécuter les contrôles et décrire les limites ou validations manuelles dans la PR.

```bash
npx tsc --noEmit
npm run check
npm test -- --runInBand
```

## Conventions

- Écrans dans `app/`, logique réutilisable dans `src/`, tests voisins du code.
- Textes d’interface dans `src/i18n/locales/fr.json` et `en.json`, via i18next.
- Les fichiers espagnols et les modèles européens restent des références héritées;
  l’espagnol n’est pas proposé dans l’interface de cette adaptation.
- Montants en cents et dates incertaines à confirmer, sans valeur inventée.
- Respecter les migrations SQLite et préserver les données existantes.
- Documenter toute modification de `patches/`; ne pas contourner les erreurs du postinstall.
- Garder les clés, exports privés, photos personnelles et fichiers de compilation hors de Git.

Les composants pour d’autres pays utilisent les types de `src/config/countries/types.ts`
et leurs dossiers régionaux. Une nouvelle enseigne doit être accompagnée de cas de
test qui vérifient les lignes et les totaux, pas seulement le nom du magasin.

## Avant de proposer une version

Mettre à jour `CHANGELOG.md` et suivre le [guide APK](docs/apk.md). Les tests automatisés
et une compilation réussie ne remplacent pas la vérification de l’OCR sur téléphone.
La licence MIT et l’attribution à l’auteur de CestApp doivent être conservées.
