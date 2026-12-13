#!/bin/bash
# Re-makes every treated sample image in this folder from raw/. Run from this folder.
# Needs ~/Desktop/anti-slop-design/scripts/treat_image.py and Pillow.
set -e
T=~/Desktop/anti-slop-design/scripts/treat_image.py
H=raw/hand-crimp-seed3.png
C=raw/climber-reach-seed11.png
W="--width 900"
# A. Cut corner: black dots on indigo, in both themes
python3 $T $H a-hand.jpg    --look halftone --ink "#141416" --paper "#8A45FF" --cell 7 --angle 45 --floor 0.25 $W
python3 $T $C a-climber.jpg --look halftone --ink "#141416" --paper "#8A45FF" --cell 7 --angle 45 --floor 0.25 $W
# B. Poster: deep indigo dots on a lighter indigo wash, coarse screen
python3 $T $H b-hand-light.jpg    --look halftone --ink "#24096B" --paper "#6F4BEA" --cell 10 --angle 45 --grain 0.1 --floor 0.2 $W
python3 $T $C b-climber-light.jpg --look halftone --ink "#24096B" --paper "#6F4BEA" --cell 10 --angle 45 --grain 0.1 --floor 0.2 $W
python3 $T $H b-hand-dark.jpg     --look halftone --ink "#0E0C15" --paper "#4A1FC4" --cell 10 --angle 45 --grain 0.1 --floor 0.2 $W
python3 $T $C b-climber-dark.jpg  --look halftone --ink "#0E0C15" --paper "#4A1FC4" --cell 10 --angle 45 --grain 0.1 --floor 0.2 $W
# C. Cut-up: line screen with grain, in orange, indigo and cream
python3 $T $C c-climber-orange.jpg --look linescreen --ink "#120B1E" --paper "#F08A4B" --cell 6 --angle 30 --grain 0.3 $W
python3 $T $H c-hand-indigo.jpg    --look linescreen --ink "#120B1E" --paper "#8A45FF" --cell 6 --angle 30 --grain 0.3 $W
python3 $T $H c-hand-cream.jpg     --look linescreen --ink "#5A00E0" --paper "#F6EFE4" --cell 6 --angle 120 --grain 0.3 $W
python3 $T $C c-climber-cream.jpg  --look linescreen --ink "#5A00E0" --paper "#F6EFE4" --cell 6 --angle 120 --grain 0.3 $W
