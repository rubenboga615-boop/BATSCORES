# Héros : un personnage tiré d'images de référence

Deuxième méthode de l'atelier. Suzu est modelée et peinte par le calcul ; ce héros semi-réaliste est **ajusté à des images** puis **habillé avec elles**.

Lancer : `../web/make.sh Suzu` une fois (donne les allures, `web/out/suzu.bin`), puis `./faire.sh`.

Il faut, à côté des scripts (non fournis ici) :
- `ref/` : les images. Face, dos et profil en pied à la même échelle (800 px/m), un gros plan du visage, un profil et un dos de la tête, les chaussures.
- `mh/` : le corps de base de [MakeHuman](https://github.com/makehumancommunity/makehuman) (données CC0) : `base.obj`, `default.mhskel`, `default_weights.mhw`, `src/makehuman/data/targets/`.
- Python : numpy, scipy, scikit-image, trimesh, xatlas, opencv, numba, matplotlib, fast-simplification.

## Les étapes

| # | Script | Ce qu'il fait | Contrôle |
|---|---|---|---|
| 0 | `logo.py` | retire une marque existante d'une image | regarder l'image |
| 1 | `body.py` | met les articulations du corps là où l'image les montre | superposition face et profil |
| 2 | `head.py` | déforme la tête sur les repères du gros plan | superposition |
| 3 | `pants.py` `shirt.py` `shoes.py` | modèle les vêtements en volumes (champs de distance), aux largeurs mesurées ligne par ligne | à côté de la référence |
| 4 | `shell.py` | volume des cheveux | grille face, profil, dos |
| 5 | `parts.py` | allège, retire la peau cachée, déplie | nombre de triangles |
| 6 | `bake.py` | projette chaque image sur ce qu'elle voit le mieux, comble le reste | tour complet, têtes |
| 7 | `locks.py` | relief des boucles, mèches qui cassent le contour | têtes |
| 8 | `rig.py` | os, poids, 7 allures, GLB | planche d'allures, validateur |
| 9 | Godot | import et image rendue | regarder |

## Journal des pièges

Chacun a vraiment eu lieu. Un outil automatique doit les vérifier.

1. **Une image n'est pas une preuve.** Toujours mettre le résultat à côté de la référence, dans le même cadre. Le validateur ne voit pas une chaussure mal peinte.
2. **Vêtement clair sur fond clair.** Le gris des bandes était pris pour le fond : taches sur les épaules, flancs et chaussures. Remplir les trous du détourage ; au besoin, tracer le contour.
3. **Une même bande vue sur deux images** se peint deux fois si le volume n'est pas parfait. Choisir une seule image pour elle, l'effacer des autres.
4. **La peau déborde sur le tissu** (et l'inverse) au col et aux manches : rejeter la couleur peau sur les vêtements, le tissu sur la peau.
5. **Test de visibilité trop sévère** : sur une pente, une surface se cache elle-même. La marge ne vaut que pour les grands écarts de profondeur.
6. **Profil et face n'ont pas la même échelle.** Caler le profil par repères, surtout le bord de la mâchoire, sinon la barbe se dédouble.
7. **Cheveux faits de mèches seules** : aspect de vers de terre. Un volume plein portant l'image des boucles, plus quelques mèches fines au contour.
8. **Le corps nu traverse** (pied hors de la chaussure) : supprimer tout ce que le vêtement cache.
9. **Triangles à l'envers** : une pièce entièrement plate ou noire a ses faces retournées.
10. **Remplissage lent** : chercher les voisins par petites cases, pas pixel par pixel (plus de 5 min, devenues 25 s).
11. **Animations d'un autre corps** : garder les rotations, mettre le bassin à l'échelle des jambes, puis reposer la semelle au sol image par image. Une seule correction par allure laisse le pied d'appui flotter de 4 cm.
12. **Poignets** : aligner la main entière (direction et largeur), et donner une partie de la torsion à l'avant-bras.
13. **Poids des os** : leur somme doit faire 1 et un os ne doit pas revenir deux fois, sinon des milliers d'erreurs au validateur.
14. **Godot** : les animations d'un GLB ne bouclent pas d'elles-mêmes (`boucles.gd`). Les images portent déjà un peu de lumière : lumière d'ambiance et soleil à environ 0,5, sinon les blancs brûlent.
15. **Marques connues** dans une référence : les remplacer avant de publier un jeu.

## Ce qui reste imparfait

Visage fixe (ni paupières ni bouche animées). Côtés du pantalon et dessous des bras comblés, donc moins nets. Gants peu détaillés de très près. Pas de version légère pour téléphone : environ 137 000 triangles et 15 Mo.
