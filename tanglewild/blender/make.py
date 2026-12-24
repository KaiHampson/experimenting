"""python blender/make.py - [names...]: sculpt creatures.  No names: all of them, sharing the work between processors."""
import sys, os, importlib, glob, subprocess; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from sculpt import *
ALL = {}; FROM = sys.argv
for f in sorted(glob.glob(os.path.join(HERE, 'c_*.py'))): ALL.update(importlib.import_module(os.path.basename(f)[:-3]).C)
if __name__ == '__main__':
    want = sys.argv[2:] or list(ALL)
    os.makedirs(os.path.join(HERE, '..', 'js', 'beasts'), exist_ok=True)
    for n in want: b = ALL[n](); b.name = n; b.done(); write('beasts/%s.js' % n, [b]) # one file each, so that a page loads only the creatures it shows
