# Solana Meme Scout

Bêta mobile pour analyser les tokens Solana à partir de leur adresse Mint.

## Utilisation
Ouvrir le site, coller l'adresse Mint d'un token Solana, puis lancer l'analyse.

## Données et contrôles
- Données de marché et de pools via DexScreener.
- Analyse des principaux détenteurs et résolution des comptes token vers leurs wallets propriétaires lorsque les données RPC le permettent.
- Audit groupé de l'historique récent des wallets, avec statuts FIABLE, SUSPECT ou INDÉTERMINÉ.
- Les contrôles sociaux et les données externes dépendent de la disponibilité des sources publiques.

## Limites importantes
Les statuts et scores sont des heuristiques fondées sur les données accessibles, pas une garantie de fiabilité ni un conseil d'achat ou de vente. Un wallet INDÉTERMINÉ n'est pas nécessairement suspect : cela peut signifier que son historique n'a pas pu être vérifié. Aucun ordre n'est exécuté et aucun wallet utilisateur n'est connecté.

## Publication
Le dépôt contient un workflow GitHub Actions pour publier le site sur GitHub Pages. Dans Settings > Pages, choisir GitHub Actions comme source si nécessaire.
