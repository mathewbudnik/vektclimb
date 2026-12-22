# The build flags the live site, the staging site and the phone builds all ship with.
# Source this (". tools/build-flags.sh") before `vite build`; npm run build:live, build:ios,
# build:android and tools/staging/deploy.sh do. Change a flag here and all three change together.
# Not an .env file on purpose: vite loads those by mode, and the e2e build would pick them up.
export VITE_MAPFIRST_DEFAULT=1
export VITE_BELT=1
