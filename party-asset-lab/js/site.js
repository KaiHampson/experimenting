/* Shared header/nav for every page. Works from / and /techniques/ by resolving paths relative to this script. */
(function () {
  'use strict';
  const me = document.currentScript.src;
  const base = me.replace(/js\/site\.js.*$/, '');
  const PAGES = [
    ['index.html', 'Hub & summary'], ['assets.html', 'Assets'], ['lowpoly.html', 'Low-poly 3D'],
    ['techniques/juice.html', 'Juice'], ['techniques/lighting.html', 'Light & texture'], ['techniques/shaders.html', '3D & shaders'],
    ['techniques/ui.html', 'UI kit'], ['techniques/audio.html', 'Sound'], ['export/index.html', 'Exported files'],
  ];
  const here = location.href.split('#')[0].split('?')[0];
  const nav = PAGES.map(([href, label]) => { const url = base + href; return `<a href="${url}"${here === url || (href === 'index.html' && here === base) ? ' class="on"' : ''}>${label}</a>`; }).join('');
  const header = document.createElement('header');
  header.className = 'top';
  header.innerHTML = `<a class="brand" href="${base}index.html"><i></i>Party Asset Lab</a><nav>${nav}</nav>`;
  document.body.prepend(header);
})();
