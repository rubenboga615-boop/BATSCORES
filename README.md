# Atelier de personnages

Un outil qui fabrique des personnages 3D animés entièrement par le calcul, et les écrit en **GLB** pour un moteur de jeu (Godot en premier).

- `suzu/` : le premier personnage, Suzu, la coursière renarde (mesures, vêtements, allures, peinture).
- `heros/` : la deuxième méthode, un personnage ajusté à des images de référence, avec le **journal des étapes et des pièges** : [`heros/README.md`](heros/README.md).
- `suzu/motion/` : les mouvements filmés sur de vraies personnes, et le convertisseur qui les met sur son squelette (`prendre.py <dossier de fichiers BVH>`, puis cuisson).
- `threadfit/` : le vrai moteur de tissu de ThreadFit pour la jupe et les manches, vivant dans Godot.
- `web/` : l'outil lui-même. Mode d'emploi : [`web/README.md`](web/README.md).

L'ancien contenu de ce dépôt (l'application BATSCORES) reste dans l'historique : commit `c3d68a3`.

## Mouvements

Repos, marches, courses, coup de pied, coups de poing, salut, joie et danse viennent de captures réelles ; s'asseoir, grimper, pousser, l'équilibre, sauter, esquiver et s'incliner sont codés (`suzu/models/moves.ts`). Avant de choisir une prise, en mesurer la tête et les hanches sur toute sa durée : une prise nommée « debout » était quelqu'un qui s'étire le cou.

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

## Vêtements

- De ThreadFit (MIT, `threadfit/LICENSE-ThreadFit`) : le moteur (`moteur/`) et l'outil de coupe (`threadfit_materials/`).
- De nous : le pont vers Godot (`src/etoffe.cpp`), le patron tiré du personnage (`tisser.py`).
- Construire : `bash threadfit/batir.sh linux|web <godot-cpp 4.5> <sortie>`. Pour le web, emscripten 4.0.10, godot-cpp en `threads=no`, et le modèle d'export Godot `web_dlink_nothreads`. Android n'est pas encore construit : sans l'extension, `game/jupe.gd` prend la jupe en charge, en plus simple.
- Le jeu d'essai : `bash jeu/monter.sh <terrain> <dossier> <moteurs construits>`, import, export Web, puis `python3 jeu/web.py`.

Licence MIT : voir [`LICENSE`](LICENSE). La méthode et une partie du code viennent d'[anime-pilot](https://github.com/andrewtdiz/anime-pilot), (c) 2026 Andrew DiZenzo.
