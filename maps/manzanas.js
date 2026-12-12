/* Manzanas de ciudad dibujadas por código. Desarrollado por PrometheusIALab. Método: docs/MANZANAS.md
   rects() busca los rectángulos libres del plano; plan() decide las variaciones de cada uno;
   draw() pinta dentro de (0,0,w,h) y nada sale de ese rectángulo. Sin dependencias del juego. */
(function (root) {
  'use strict';

  function random(seed) {
    let s = (seed >>> 0) || 1984;
    const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    next(); next();
    return next;
  }

  // Cubre cada zona libre (isFree) con los rectángulos más grandes posibles, de al menos min px de lado.
  // Funciona con manzanas torcidas, partidas por peatonales o que el plano no cerró.
  function rects(isFree, width, height, cell = 3, min = 24) {
    const nx = Math.floor(width / cell), ny = Math.floor(height / cell), need = Math.ceil(min / cell);
    const corner = new Uint8Array((nx + 1) * (ny + 1));
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) corner[j * (nx + 1) + i] = isFree(i * cell, j * cell) ? 1 : 0;
    const free = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * (nx + 1) + i;
      free[j * nx + i] = corner[k] & corner[k + 1] & corner[k + nx + 1] & corner[k + nx + 2];
    }
    const out = [], seen = new Uint8Array(nx * ny);
    for (let start = 0; start < nx * ny; start++) {
      if (!free[start] || seen[start]) continue;
      const zone = [start]; seen[start] = 1;
      let x0 = nx, y0 = ny, x1 = 0, y1 = 0;
      for (let n = 0; n < zone.length; n++) {
        const k = zone[n], i = k % nx, j = (k / nx) | 0;
        x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j);
        for (const m of [i > 0 ? k - 1 : -1, i < nx - 1 ? k + 1 : -1, j > 0 ? k - nx : -1, j < ny - 1 ? k + nx : -1])
          if (m >= 0 && free[m] && !seen[m]) { seen[m] = 1; zone.push(m); }
      }
      const W = x1 - x0 + 1, H = y1 - y0 + 1, mask = new Uint8Array(W * H), hs = new Int32Array(W + 1);
      for (const k of zone) mask[(((k / nx) | 0) - y0) * W + (k % nx) - x0] = 1;
      for (let guard = 0; guard < 24; guard++) {
        let best = null; hs.fill(0);
        for (let j = 0; j < H; j++) {
          for (let i = 0; i < W; i++) hs[i] = mask[j * W + i] ? hs[i] + 1 : 0;
          const stack = [];
          for (let i = 0; i <= W; i++) {
            let from = i;
            while (stack.length && stack[stack.length - 1][1] >= hs[i]) {
              const [s, h] = stack.pop(), w = i - s;
              if (w >= need && h >= need && (!best || w * h > best.a)) best = { a: w * h, i: s, j: j - h + 1, w, h };
              from = s;
            }
            stack.push([from, hs[i]]);
          }
        }
        if (!best) break;
        for (let j = best.j; j < best.j + best.h; j++) mask.fill(0, j * W + best.i, j * W + best.i + best.w);
        out.push({ x: (x0 + best.i) * cell, y: (y0 + best.j) * cell, w: best.w * cell, h: best.h * cell });
      }
    }
    return out;
  }

  const PALETAS = [
    ['#b9b4a8', '#a7a39a', '#c9c2ae', '#8f929c', '#b5654a', '#a9755a', '#d2cbbb', '#7f8797'],
    ['#c2b9a5', '#d6cdb6', '#a98f6f', '#b5654a', '#c47a52', '#968f84', '#b9b4a8', '#8a8478'],
    ['#9aa0ac', '#868d9c', '#b4b8c0', '#a7a39a', '#c9c2ae', '#7f8797', '#96a39a', '#a9755a'],
  ];
  const TORRES = ['#6a7fae', '#c9c2ae', '#a35d7a', '#7c9c6a', '#b5654a', '#8a8fa3'];
  const DISPOSICIONES = ['anillo', 'anillo', 'filas', 'columnas'];

  // Variaciones de cada rectángulo, repetibles: salen de su posición. centro: 0 a 1 (más torres en el centro).
  function plan(r, centro = 0) {
    const seed = (Math.imul(r.x + 7, 73856093) ^ Math.imul(r.y + 13, 19349663)) >>> 0, rnd = random(seed);
    const disposicion = DISPOSICIONES[Math.floor(rnd() * DISPOSICIONES.length)];
    const paleta = Math.floor(rnd() * PALETAS.length);
    const grande = Math.min(r.w, r.h) >= 66;
    const torres = grande && rnd() < .2 + .4 * centro ? (rnd() < .65 ? 1 : 2) : 0;
    return { seed, disposicion, paleta, torres };
  }

  function draw(g, W, H, p) {
    const { seed = 1984, disposicion = 'anillo', paleta = 0, torres = 0 } = p || {};
    const rnd = random(seed);
    const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)), pick = a => a[Math.floor(rnd() * a.length)];
    const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16), c = v => Math.max(0, Math.min(255, Math.round(v * f)));
      return 'rgb(' + c(n >> 16) + ',' + c(n >> 8 & 255) + ',' + c(n & 255) + ')'; };
    const R = (x, y, w, h, c) => {                        // recorta al rectángulo de la manzana
      const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(W, x + w), y1 = Math.min(H, y + h);
      if (x1 > x0 && y1 > y0) { g.fillStyle = c; g.fillRect(x0, y0, x1 - x0, y1 - y0); } };
    const SH = 'rgba(0,0,0,.30)';
    const ROOF = PALETAS[paleta];
    const AWN = ['#c8352e', '#2f6fd0', '#2f8a3c', '#f2a63d', '#8f5bc4'];

    // Remates de azotea
    const tank = (x, y) => { R(x + 2, y + 2, 6, 6, SH); R(x + 1, y, 4, 6, '#5d6472'); R(x, y + 1, 6, 4, '#5d6472'); R(x + 1, y + 1, 3, 3, '#aab2c2'); };
    const ac = (x, y) => { R(x + 1, y + 1, 6, 4, SH); R(x, y, 6, 4, '#e3e3e3'); R(x + 1, y + 1, 4, 1, '#8b8b8b'); };
    const hatch = (x, y) => { R(x, y, 7, 5, '#55596a'); R(x + 1, y + 1, 5, 3, '#9fd0e6'); };
    function roof(x, y, w, h, c) {
      R(x, y, w, h, shade(c, .55)); R(x + 1, y + 1, w - 2, h - 2, shade(c, 1.15)); R(x + 2, y + 2, w - 4, h - 4, c);
      if (w < 14 || h < 14) return;
      const spot = () => [x + 3 + ri(0, w - 13), y + 3 + ri(0, h - 13)];
      if (rnd() < .6) tank(...spot());
      for (let n = ri(0, 2); n > 0; n--) ac(...spot());
      if (rnd() < .25) hatch(...spot());
    }
    // Sombra que un edificio alto tira sobre el vecino más bajo (luz del noroeste)
    const cast = (x, y, w, h, d) => { g.fillStyle = SH; g.beginPath();
      g.moveTo(x + w, y); g.lineTo(x + w + d, y + d); g.lineTo(x + w + d, y + h + d); g.lineTo(x + d, y + h + d); g.lineTo(x, y + h); g.lineTo(x + w, y + h); g.fill(); };
    // Toldo rayado sobre el borde que da a la calle: 0 norte, 1 este, 2 sur, 3 oeste
    function awning(x, y, w, h, side) {
      const c = pick(AWN), D = 5, across = side % 2 === 0, len = (across ? w : h) - 4;
      if (len < 8) return;
      for (let i = 0; i < len; i += 3) {
        const col = (i / 3) % 2 ? '#f4f1e6' : c, n = Math.min(3, len - i);
        if (across) R(x + 2 + i, side ? y + h - D : y, n, D, col); else R(side === 1 ? x + w - D : x, y + 2 + i, D, n, col);
      }
      if (across) R(x + 2, side ? y + h - D - 1 : y + D, len, 1, SH); else R(side === 1 ? x + w - D - 1 : x + D, y + 2, 1, len, SH);
    }
    // Cortes de largo irregular que llenan exactamente una tira
    function cuts(len, min, max) {
      const out = [];
      for (let q = 0; q < len;) { let n = ri(min, max); if (len - q - n < min) n = len - q; out.push([q, n]); q += n; }
      return out;
    }
    const tall = [];
    // Un lote: azotea, toldo si da a la calle y, a veces, más altura
    function lote(x, y, w, h, sides) {
      roof(x, y, w, h, pick(ROOF));
      for (const s of sides) if (rnd() < (sides.length > 1 ? .45 : .75)) awning(x, y, w, h, s);
      if (rnd() < .3) tall.push([x, y, w, h, ri(3, 8)]);
    }

    R(0, 0, W, H, '#77736c');
    if (Math.min(W, H) < 56) {                             // franja angosta: una sola hilera
      const ancho = W >= H;
      for (const [q, n] of cuts(ancho ? W : H, 17, 30))
        if (ancho) lote(q, 0, n, H, [rnd() < .5 ? 0 : 2]); else lote(0, q, W, n, [rnd() < .5 ? 1 : 3]);
    } else if (disposicion === 'anillo') {                 // lotes en los cuatro frentes y corazón de manzana
      const D = Math.max(22, Math.min(40, Math.round(Math.min(W, H) * .3)));
      for (let i = Math.round((W - 2 * D) * (H - 2 * D) / 500); i > 0; i--)
        roof(D + ri(-4, Math.max(0, W - 2 * D - 14)), D + ri(-4, Math.max(0, H - 2 * D - 12)), 18, 16, pick(ROOF));
      for (const [q, n] of cuts(W, 17, 30)) { lote(q, 0, n, D, [0]); lote(q, H - D, n, D, [2]); }
      for (const [q, n] of cuts(H - 2 * D, 17, 30)) { lote(0, D + q, D, n, [3]); lote(W - D, D + q, D, n, [1]); }
    } else {                                              // lotes profundos en tiras paralelas
      const filas = disposicion === 'filas', largo = filas ? W : H, fondo = filas ? H : W;
      const tiras = cuts(fondo, 30, 52);
      tiras.forEach(([t, d], n) => {
        for (const [q, m] of cuts(largo, 16, 30)) {
          const sides = [];                                // toldos solo en los bordes que dan a la calle
          if (n === 0) sides.push(filas ? 0 : 3);
          if (n === tiras.length - 1) sides.push(filas ? 2 : 1);
          if (q === 0) sides.push(filas ? 3 : 0);
          if (q + m === largo) sides.push(filas ? 1 : 2);
          if (filas) lote(q, t, m, d, sides); else lote(t, q, d, m, sides);
        }
      });
    }
    for (const t of tall) cast(...t);

    // Torres: techo arriba y fachada sur visible, para que se lea la altura
    const puestas = [];
    for (let n = 0, intento = 0; n < torres && intento < 20; intento++) {
      const tw = Math.min(W - 16, ri(30, 46)), pisos = ri(4, 7), face = pisos * 3 + 2, rh = ri(16, 26), th = face + rh;
      if (tw < 24 || th > H - 8) continue;
      const x = ri(4, W - tw - 4), y = ri(4, H - th - 4);
      if (puestas.some(([a, b, c, d]) => x < a + c + 6 && x + tw + 6 > a && y < b + d + 6 && y + th + 6 > b)) continue;
      puestas.push([x, y, tw, th]); n++;
      const c = pick(TORRES);
      cast(x, y, tw, th, pisos * 4);
      R(x, y + rh, tw, face, shade(c, .5));
      for (let j = 2; j < face - 2; j += 3) for (let i = 2; i < tw - 3; i += 4) R(x + i, y + rh + j, 2, 2, rnd() < .2 ? '#ffe98a' : '#a8dcf2');
      roof(x, y, tw, rh, c);
      R(x + (tw >> 1) - 5, y + (rh >> 1) - 3, 10, 7, shade(c, .65)); R(x + (tw >> 1) - 5, y + (rh >> 1) - 4, 10, 5, shade(c, 1.2));
    }
    R(0, 0, W, 1, 'rgba(0,0,0,.35)'); R(0, H - 1, W, 1, 'rgba(0,0,0,.35)'); R(0, 0, 1, H, 'rgba(0,0,0,.35)'); R(W - 1, 0, 1, H, 'rgba(0,0,0,.35)');
  }

  const api = { rects, plan, draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Manzanas = api;
})(typeof self !== 'undefined' ? self : this);
