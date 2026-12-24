#!/bin/sh
# blender/fam.sh out names... : builds creatures in four processes and joins them into js/<out>.js   (PY=python with bpy)
cd "$(dirname "$0")/.."; PY=${PY:-python3}; out=$1; shift; [ $# -gt 0 ] || set -- $($PY -c "import sys; sys.path.insert(0,'blender'); from make import ALL; print(' '.join(ALL))")
i=0; for n in "$@"; do eval "g$i=\"\$g$i $n\""; i=$(((i+1)%4)); done
for j in 0 1 2 3; do eval "L=\$g$j"; [ -n "$L" ] && $PY blender/make.py $out.$j.tmp $L & done; wait
{ echo '/* Built by blender/make.py. Do not edit by hand. */'; cat js/$out.?.tmp; } > js/$out.js; rm -f js/$out.?.tmp
