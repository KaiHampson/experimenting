/* view3d.js: helpers both 3D map styles share. Ribbons draped over the ground (rivers, coasts, borders, the brush
   ring), river and border paths in world space, and picking the ground under the pointer by marching a ray against
   whatever surface a style draws. Classic script: TERRAIN3D(THREE) once three.js has loaded. */
(function () {
  'use strict';
  window.TERRAIN3D = function (THREE) {
    // pts: [x, y, z, width, ...] -> quads along the line. o.closed joins the ends; o.dash = [on, off] in world units.
    // Two points with the same x and z (a step down a terrace) make a vertical piece, like a waterfall.
    function ribbon(pts, o = {}) {
      let n = pts.length / 4;
      if (o.closed && n > 2) { pts = pts.concat(pts.slice(0, 4)); n++; }
      if (n < 2) return null;
      const px = new Float32Array(n), pz = new Float32Array(n), pos = [];
      let lx = 0, lz = 1;
      for (let i = 0; i < n; i++) {
        let a = i - 1, b = i + 1;
        if (o.closed) { if (a < 0) a = n - 2; if (b > n - 1) b = 1; } else { a = Math.max(0, a); b = Math.min(n - 1, b); }
        let dx = pts[b * 4] - pts[a * 4], dz = pts[b * 4 + 2] - pts[a * 4 + 2];
        const len = Math.hypot(dx, dz);
        if (len > 1e-5) { dx /= len; dz /= len; lx = -dz; lz = dx; }
        px[i] = lx; pz[i] = lz;
      }
      let run = 0;
      const dash = o.dash, lift = o.lift || 0;
      for (let i = 0; i < n - 1; i++) {
        const j = i + 1, a = i * 4, b = j * 4, seg = Math.hypot(pts[b] - pts[a], pts[b + 2] - pts[a + 2]);
        const mid = run + seg / 2; run += seg;
        if (dash && mid % (dash[0] + dash[1]) > dash[0]) continue;
        const wa = pts[a + 3] / 2, wb = pts[b + 3] / 2, ya = pts[a + 1] + lift, yb = pts[b + 1] + lift;
        const ax = pts[a] + px[i] * wa, az = pts[a + 2] + pz[i] * wa, bx = pts[a] - px[i] * wa, bz = pts[a + 2] - pz[i] * wa;
        const cx = pts[b] + px[j] * wb, cz = pts[b + 2] + pz[j] * wb, dx = pts[b] - px[j] * wb, dz = pts[b + 2] - pz[j] * wb;
        pos.push(ax, ya, az, bx, ya, bz, cx, yb, cz, bx, ya, bz, dx, yb, dz, cx, yb, cz);
      }
      if (!pos.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return g;
    }
    // several ribbons merged into one geometry
    function ribbons(list, o) {
      const parts = list.map((p) => ribbon(p.pts || p, Object.assign({}, o, p.o))).filter(Boolean);
      if (!parts.length) return null;
      let total = 0; for (const g of parts) total += g.attributes.position.count;
      const pos = new Float32Array(total * 3); let off = 0;
      for (const g of parts) { pos.set(g.attributes.position.array, off); off += g.attributes.position.array.length; g.dispose(); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      return g;
    }
    // world-space path of a river: grid cells -> smoothed [x, z, width] runs, broken where the river crosses a lake
    function riverRuns(L, LAND, r) {
      const N = L.N, cells = r.cells.concat(r.end >= 0 ? [r.end] : []), runs = [];
      let cur = [], prevLake = false, prev = -1;
      for (let k = 0; k < cells.length; k++) {
        const c = cells[k], inLake = L.lake[c] >= 0;
        const w = LAND.width(L, (k === cells.length - 1 && r.parent < 0) || !L.A[c] ? L.A[cells[Math.max(0, k - 1)]] : L.A[c]);
        if (inLake) { if (cur.length) { cur.push(c % N, (c / N) | 0, w); if (cur.length >= 6) runs.push(cur); cur = []; } }
        else { if (prevLake && prev >= 0) cur.push(prev % N, (prev / N) | 0, w); cur.push(c % N, (c / N) | 0, w); }
        prevLake = inLake; prev = c;
      }
      if (cur.length >= 6) runs.push(cur);
      return runs.map((p) => {
        const s = LAND.chaikin(p, false, 2, 3), out = [];
        for (let k = 0; k < s.length; k += 3) { const [x, z] = LAND.toWorld(L, s[k], s[k + 1]); out.push(x, z, s[k + 2]); }
        return out;
      });
    }
    // grid-space loops or lines -> [x, y, z, w] with y from heightAt; `step` inserts vertical pieces where y jumps
    function drape(L, LAND, gridPts, heightAt, w, lift, step) {
      const out = [];
      let py = null, px = 0, pz = 0;
      for (let k = 0; k < gridPts.length; k += 2) {
        const [x, z] = LAND.toWorld(L, gridPts[k], gridPts[k + 1]), y = heightAt(x, z) + lift;
        if (step && py !== null && Math.abs(y - py) > 0.05) { const mx = (x + px) / 2, mz = (z + pz) / 2; out.push(mx, py, mz, w, mx, y, mz, w); }
        out.push(x, y, z, w); py = y; px = x; pz = z;
      }
      return out;
    }
    // the brush: a ring that follows the ground
    function ring(cx, cz, r, heightAt, w, lift) {
      const out = [];
      for (let k = 0; k < 72; k++) { const a = (k / 72) * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; out.push(x, heightAt(x, z) + lift, z, w); }
      return out;
    }
    // the point on the drawn ground under a screen position (null if the ray misses)
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    function pick(S, cx, cy, heightAt, yMax) {
      const rc = S.renderer.domElement.getBoundingClientRect();
      ndc.set(((cx - rc.left) / rc.width) * 2 - 1, -((cy - rc.top) / rc.height) * 2 + 1);
      ray.setFromCamera(ndc, S.camera);
      const o = ray.ray.origin, d = ray.ray.direction;
      let t = 0;
      if (o.y > yMax) { if (d.y >= -1e-4) return null; t = (o.y - yMax) / -d.y; }
      let prev = t;
      for (let k = 0; k < 3000; k++) {
        const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, hy = heightAt(x, z);
        if (y <= hy) {
          let lo = prev, hi = t;
          for (let s = 0; s < 14; s++) { const m = (lo + hi) / 2; if (o.y + d.y * m <= heightAt(o.x + d.x * m, o.z + d.z * m)) hi = m; else lo = m; }
          return { x: o.x + d.x * hi, y: o.y + d.y * hi, z: o.z + d.z * hi };
        }
        if (y < -40 || t > 900) return null;
        prev = t; t += Math.min(2.5, Math.max(0.06, (y - hy) * 0.3));
      }
      return null;
    }
    const basic = (c, o = {}) => new THREE.MeshBasicMaterial(Object.assign({ color: c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, o));
    function swap(group, key, obj) { // replace a named child, disposing the old one's geometry
      const old = group.getObjectByName(key);
      if (old) { group.remove(old); old.traverse((o) => { if (o.geometry && !o.userData.keepGeo) o.geometry.dispose(); }); }
      if (obj) { obj.name = key; group.add(obj); }
      return obj;
    }
    return { ribbon, ribbons, riverRuns, drape, ring, pick, basic, swap };
  };
})();
