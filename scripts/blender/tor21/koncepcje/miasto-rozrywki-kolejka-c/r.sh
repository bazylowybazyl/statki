#!/bin/bash
# r.sh [parametry zdjecia_c.py] — obrazy kolejki i parku; log w .tmp/miasto-rozrywki/atrakcje/kolejka-c/log.txt
cd "$(dirname "$0")/../../../../.."; export PYTHONIOENCODING=utf-8; L=.tmp/miasto-rozrywki/atrakcje/kolejka-c/log.txt
"/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/koncepcje/miasto-rozrywki-kolejka-c/zdjecia_c.py -- "$@" > $L 2>&1; K=$?
grep -vE "^\[przyroda|^Fra:|^Saved|^Blender" $L | tail -${LINII:-45} | cut -c1-400; exit $K
