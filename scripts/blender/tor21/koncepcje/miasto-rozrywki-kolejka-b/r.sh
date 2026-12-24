#!/bin/bash
# r.sh [parametry zdjecia_b.py] — kadry kolejki; log w .tmp/miasto-rozrywki/atrakcje/kolejka-b/robocze/log.txt
cd "$(dirname "$0")/../../../../.."; export PYTHONIOENCODING=utf-8; L=.tmp/miasto-rozrywki/atrakcje/kolejka-b/robocze/log.txt
"/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/koncepcje/miasto-rozrywki-kolejka-b/zdjecia_b.py -- "$@" > $L 2>&1; K=$?
grep -vE "^\[przyroda|^Fra:|^Saved|^Blender| render  " $L | tail -${LINII:-60} | cut -c1-300; exit $K
