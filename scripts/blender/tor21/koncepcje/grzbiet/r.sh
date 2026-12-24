#!/bin/sh
# Próby i obrazy końcowe: r.sh widok [parametry render.py …]
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; V=$1; shift
cd "$(dirname "$0")/../../../../.." && "$B" -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/wspolne/render.py -- koncepcja=grzbiet widok=$V "$@" 2>&1 | grep -v "^$\|Blender 5\|Read prefs\|Fra:\|Saved:\|Time:" | tail -30
