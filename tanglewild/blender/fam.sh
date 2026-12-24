#!/bin/sh
# blender/fam.sh [names...] : builds creatures into js/beasts/<name>.js, four at a time   (PY=python with bpy)
cd "$(dirname "$0")/.."; PY=${PY:-python3}; [ $# -gt 0 ] || set -- $($PY -c "import sys; sys.path.insert(0,'blender'); from make import ALL; print(' '.join(ALL))")
printf '%s\n' "$@" | xargs -P 4 -n 3 $PY blender/make.py -
