# Solana Meme Scout

Première bêta mobile pour explorer les données de marché des tokens Solana.

## Utilisation
Ouvrir le site, coller l'adresse Mint d'un token Solana, puis lancer l'analyse.

## Données
Les prix, pools, liquidités, volumes et transactions proviennent de l'API publique DexScreener. Cette version ne demande aucune clé API et ne connecte aucun wallet.

## Limites importantes
Le score est une heuristique expérimentale basée uniquement sur les données de marché affichées. Il ne vérifie pas les holders, les wallets du développeur, les autorités du token, le verrouillage de liquidité ni les risques du contrat. Il ne constitue pas un signal fiable d'achat ou de vente. Aucun ordre n'est exécuté.

## Publication
Le dépôt contient un workflow GitHub Actions pour publier le site sur GitHub Pages. Dans Settings > Pages, choisir GitHub Actions comme source si GitHub Pages n'est pas activé automatiquement.
