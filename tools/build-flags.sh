# The build flags the live site, the staging site and the phone builds all ship with.
# Source this (". tools/build-flags.sh") before `vite build`; npm run build:live, build:ios,
# build:android, tools/staging/deploy.sh and the browser suite's live build (playwright.config.ts) do.
# Change a flag here and they all change together.
# Not an .env file on purpose: vite loads those by mode, and the e2e old-flag build would pick them up.
export VITE_MAPFIRST_DEFAULT=1
export VITE_BELT=1
# VITE_TERRITORY (the territory-game switch, apps/web/src/territoryGame.ts) is left out on purpose: only staging sets it.
