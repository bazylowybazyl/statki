#!/bin/bash
# r.sh [parametry zdjecia.py] — kadry palmy; log w .tmp/miasto-rozrywki/atrakcje/palma/log.txt
cd "$(dirname "$0")/../../../../.."; export PYTHONIOENCODING=utf-8; L=.tmp/miasto-rozrywki/atrakcje/palma/log.txt
"/c/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup --python-exit-code 1 --python scripts/blender/tor21/koncepcje/miasto-rozrywki-palma/zdjecia.py -- "$@" > $L 2>&1; K=$?
grep -vE "^\[przyroda|^Fra:|^Saved|^Blender|Saved:" $L | tail -${LINII:-45} | cut -c1-400; exit $K
