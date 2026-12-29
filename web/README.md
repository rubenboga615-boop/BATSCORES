# L'atelier de personnages

Fabrique un personnage 3D entièrement par du code et l'écrit dans un fichier **GLB** standard (Unity, Unreal, Godot, three.js, Blender).

    cd web && npm install
    ./make.sh Suzu          # environ 100 000 triangles -> dist/suzu.glb et dist/suzu.png
    ./make.sh Suzu 0.12     # environ 35 000 triangles, pour un personnage vu de loin (mèches moins nettes)

## Les étapes
1. **Modeler** : `../suzu/models/` contient les tableaux de mesures (visage, cheveux, corps, vêtements).
2. **Simuler** : `models/cloth.ts` calcule la jupe comme un tissu posé sur la forme mesurée des jambes ; cheveux, queue et oreilles suivent. Tout est écrit dans les animations.
3. **Contrôler** : `pierced()` rejoue chaque animation et cherche la peau qui traverse la jupe. `make.sh` s'arrête s'il en trouve.
4. **Exporter** : `unwrap.mjs` allège et déplie les surfaces, `export.ts` grave les dessins dans de vraies textures, `glb.mjs` écrit le fichier et le passe au validateur glTF de Khronos.
5. **Regarder** : `look.mjs` ouvre le GLB avec un lecteur neutre et le photographie.

## Créer un autre personnage
Copier `suzu/` sous un nouveau nom, renommer `models/suzu.ts`, puis changer :

| Quoi | Où |
| --- | --- |
| Proportions du corps | `models/figure.ts`, `models/rig.ts` |
| Coiffure et couleur | `models/hair.ts`, `src/player/paint/hair.ts` |
| Yeux, sourcils, bouche, maquillage | `src/player/face.ts` |
| Haut | `models/torso.ts`, `src/player/paint/torso.ts` |
| Jupe, manches, ceinture | `models/outfit.ts`, `src/player/paint/coat.ts` |
| Oreilles, queue | `models/fox.ts` |
| Allures | `models/gaits.ts`, `models/moves.ts` |

`CLIPS=Sprint_Loop node bake.mjs ...` ne calcule qu'une animation, pour essayer vite.

## Une troupe à partir d'un seul personnage
    ./make.sh Suzu                    # d'abord elle : écrit out/suzu.bin
    ./cast.sh 0.35 [nom...]           # puis les autres -> dist/<nom>.glb
    node cast_check.mjs miko yuna     # jupe traversée ? pieds au sol ?

| Fichier | Rôle |
| --- | --- |
| `cast.ts` | Les personnages : corpulence, coiffure, cornes, couleurs. C'est ici qu'on en ajoute un. |
| `shape.ts` | Le moteur de morphologie : chaque os étire ce qu'il porte ; vêtements et animations suivent. `ground()` repose les pieds au sol. |
| `creature.ts` | Les monstres : des volumes fondus ensemble autour des mêmes os, puis sculptés et peints. |
| `troupe.mjs` | Les photos de groupe. |

Pièges rencontrés : des poids déjà convertis l'étaient une seconde fois à l'enregistrement (corps éclatés) ; de grands pieds sur des jambes courtes s'enfoncent (5 cm) sans `ground()` ; de longues jambes traversent la jupe si elle ne s'élargit pas aussi ; `userData` part dans le GLB (+12 Mo) si on ne le vide pas.

À faire : un seul visage humain pour tous (hommes compris), cheveux courts trop en casque, squelette à deux jambes seulement (pas encore de quadrupèdes ni d'ailes).

## Dans Godot : dossier `game/`

`Personnage` charge un GLB de l'atelier et lui met le dessin manga, le contour, le vent (`Vent`) et le visage vivant (`Visage`).

```gdscript
var suzu := Personnage.new(); suzu.fichier = preload("res://suzu.glb"); add_child(suzu); suzu.jouer("Walk")
suzu.visage.exprimer("joie")      # neutre sourire joie rire tristesse colere surprise peur determination timidite clin sommeil
suzu.visage.regarder(ami)         # un noeud, un point, ou null ; la tête suit, puis les yeux
suzu.visage.parle = true          # la bouche bouge ; elle cligne des yeux toute seule
Vent.souffle = Vector3(3, 0, 0)   # pour tout le monde
```

Le visage est dessiné par `visage.gdshader` à partir de courbes en millimètres. Au-delà de `portee` (14 m) la texture peinte le remplace. La bouche n'est pas calée sur un son. Les couleurs sont réglées pour le rendu Compatibility ; Forward+ et Mobile sont prévus mais pas essayés.

### Mouvement vivant

```gdscript
var corps := CharacterBody3D.new(); add_child(corps)   # avec sa CollisionShape3D
var suzu := Personnage.new(); suzu.fichier = preload("res://suzu.glb"); suzu.vivante = true; corps.add_child(suzu)
var pilote := Pilote.new(); corps.add_child(pilote)
pilote.vers = Vector3(0, 0, 1); pilote.allure = 1.45   # direction, vitesse en m/s ; Vector3.ZERO pour s'arrêter
pilote.sauter()
```

- `Allure` choisit et mélange marche, course et saut d'après le déplacement réel : un pas couvre exactement le sol parcouru.
- `Corps` : elle se penche au départ, au frein et en virage, plie à l'atterrissage, et le pied posé reste où il est, aussi en pente.
- `Jupe` simule la jupe et les manches (`Jupe.manche`) en vrai tissu à l'écran, jusqu'à `portee` ; plus loin, le mouvement cuit dans le GLB prend le relais. Coût mesuré sur le PC de test : environ 1,7 ms par image pour un personnage. Pas encore mesuré sur un téléphone.

## Limites
- Le contour noir et l'ombre nette « anime » sont un shader : le GLB contient les couleurs, pas ce rendu.
- Les yeux sont dans la texture : pas encore de clignement ni d'expressions dans le GLB.

## Licences
Méthode et code de base : [anime-pilot](https://github.com/andrewtdiz/anime-pilot), (c) 2026 Andrew DiZenzo, MIT (garder l'avis de licence). Aucun code de Clay Engine. Outils : three.js, Manifold (Apache 2.0), watlas/xatlas, meshoptimizer, glTF-Transform.

## Le jeu : Suzu sur son terrain (`jeu/`)

- `jeu/monter.sh <terrain> <dossier>` réunit le jeu : scripts de `jeu/` et `game/`, `web/dist/suzu.glb`, et le terrain (terrain.json, maison.glb, tex/), qui n'est pas dans ce dépôt.
- `godot --headless --path <dossier> --import`, puis `--export-release Web <export>/index.html`, puis `python3 jeu/web.py <export> <site>` : page à jouer, toujours en paysage.
- Gestes codés dans `suzu/models/moves.ts` ; `game/allure.gd` les joue par-dessus la marche (`geste`, `facon`), `game/geste.gd` donne le chemin du corps quand elle grimpe.
- Piège : `poly` accepte maintenant les contours dans les deux sens ; avant, un contour horaire disparaissait (semelles vides).
