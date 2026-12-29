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

### Tail, wind and view

- `game/queue.gd` moves the tail live: it follows the hips late and softly and does not wag by itself. Sweeps come only with a glad mood and stop; now and then one slow move when she stands still; seated, it lies along the seat.
- `game/vent.gd` adds only wind, starts and stops on top of the clips. In still air the clips are seen as they are.
- `jeu/jeu.gd` (`_process`) is the camera: swipes are spread over a few pictures, it stays close on the character, and comes round behind her only when no finger holds the view. `jeu/interface.gd` puts the stick where the left thumb lands and shows the pictures per second.

### Speed

Measured in Chromium with its profiler (a phone's browser runs on one thread, so what counts is the work per picture):

- The cloth takes at most two steps a picture and at most four substeps a step (`fit_max_substeps`, added to ThreadFit's engine). Before, fast limbs asked for sixteen, and a slow phone had to do more steps the slower it was.
- `Terrain._fondre` melts what never moves into one mesh for each paint; one shadow pass instead of two.
- `jeu/web.py` takes out two questions the web glue put to the graphics chip at every picture, each of which made everything wait.

## Astre, the second character
`astre/` builds a man with two swords from code, on Suzu's bones and in her drawn style. `python3 astre/assembler.py` writes `astre.glb` (about 66,000 triangles, 165 bones), `python3 astre/epees.py` writes `epees.glb`; `python3 astre/essai.py <prefix>` draws him without any engine.
- `base.py` body measures, fields, drawing; `corps.py` body, coat, trousers, boots; `habits.py` tails, collar, gold, tassels; `cheveux.py` hair; `coups.py` three sword cuts, solved from where the fist goes and where the blade points.
- He walks with Suzu's clips: same bone directions, longer legs, so longer steps (`allure.gd`, `taille`).
- His face is Suzu's live face with other lines and colours (`visage.gd`, `homme`). Coat tails, tassels, earrings and locks swing with Godot's spring bones (`balance.gd`), his legs and a seat in their way. `epees.gd` puts the swords in his fists.
