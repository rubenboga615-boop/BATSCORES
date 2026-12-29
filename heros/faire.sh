#!/bin/bash
# Fabrique le héros de bout en bout : hero.glb + images de contrôle.
set -e; cd "$(dirname "$0")"
python3 logo.py; python3 body.py; python3 head.py
python3 pants.py & a=$!; python3 shirt.py & b=$!; python3 shoes.py & c=$!; wait $a; wait $b; wait $c
python3 parts.py
python3 bake.py gear & a=$!; python3 bake.py skin & b=$!; python3 bake.py hair & c=$!; wait $a; wait $b; wait $c
python3 locks.py; python3 show.py; mv o.png controle_tour.png; mv o2.png controle_tete.png
python3 rig.py; mv o.png controle_allures.png; node valider.mjs
