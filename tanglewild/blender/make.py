"""python blender/make.py [out.js] [names...]: sculpt creatures.  No names: all of them, sharing the work between processors."""
import sys, os, importlib, glob, subprocess; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from sculpt import *
ALL = {}; FROM = sys.argv
for f in sorted(glob.glob(os.path.join(HERE, 'c_*.py'))): ALL.update(importlib.import_module(os.path.basename(f)[:-3]).C)
if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else 'beasts.js'; want = sys.argv[2:] or list(ALL); L = []
    for n in want: b = ALL[n](); b.name = n; L.append(b.done())
    write(out, L)
