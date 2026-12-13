#!/bin/bash
# Makes the photo set in apps/web/public/halftone/ from raw/. Run from this folder with bash.
# Same halftone as the onboarding photo the owner liked (direction B in treat.sh):
# deep indigo dots on an indigo wash, 10 px screen at 45 degrees, light grain.
# hand-crimp is that exact photo and recipe. The newer raws are harder-lit, so they
# use a gentler contrast (0.8) and a lower floor (0.1) to keep dots in the shadows and sky.
# Needs ~/Desktop/anti-slop-design/scripts/treat_image.py and Pillow.
set -e
T=~/Desktop/anti-slop-design/scripts/treat_image.py
OUT=../../../../apps/web/public/halftone
mkdir -p $OUT
L='--look halftone --ink #24096B --paper #6F4BEA --cell 10 --angle 45 --grain 0.1 --width 900'
D='--look halftone --ink #0E0C15 --paper #4A1FC4 --cell 10 --angle 45 --grain 0.1 --width 900'
SOFT='--contrast 0.8 --floor 0.1'
while read name raw tone; do
  [ -z "$name" ] && continue
  [ "$tone" = soft ] && X=$SOFT || X='--floor 0.2'
  python3 $T raw/$raw $OUT/$name-light.jpg $L $X
  python3 $T raw/$raw $OUT/$name-dark.jpg $D $X
done <<LIST
hand-crimp hand-crimp-seed3.png liked
gym-reach climber-reach-seed11.png liked
hand-edge hand-halfcrimp-seed21.png soft
hand-sloper hand-sloper-seed5.png soft
hand-reach hand-reach-seed14.png soft
climb-arete climb-arete-seed31.png soft
climb-overhang climb-arete-seed64.png soft
climb-pillar climb-prow-seed17.png soft
climb-roof climb-roof-seed42.png soft
LIST
