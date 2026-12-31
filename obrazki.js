'use strict';
/* Ilustracje zastępcze dań: martwa natura na blacie, rysowana w kodzie (płaskie kształty, bez gradientów i filtrów).
   Układ 200×200; blat i rekwizyty wychodzą poza kadr, więc rysunek wypełnia też szerokie i wysokie ramki.
   Na talerz trafia wyłącznie to, co wynika z nazwy i składników dania. */
const Obr = (() => {
  const norm = s => String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const hash = s => { let x = 2166136261; for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };
  let R = Math.random;
  const siej = a => { R = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const los = (a, b) => a + R() * (b - a);
  const z = v => Math.round(v * 10) / 10;

  // ── prymitywy ──
  const P = (d, f, ex = '') => `<path d="${d}" fill="${f}"${ex}/>`;
  const L = (d, c, w, ex = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${ex}/>`;
  const C = (x, y, r, f, ex = '') => `<circle cx="${z(x)}" cy="${z(y)}" r="${z(r)}" fill="${f}"${ex}/>`;
  const E = (x, y, rx, ry, f, ex = '') => `<ellipse cx="${z(x)}" cy="${z(y)}" rx="${z(rx)}" ry="${z(ry)}" fill="${f}"${ex}/>`;
  const Q = (x, y, w, h, r, f, ex = '') => `<rect x="${z(x)}" y="${z(y)}" width="${z(w)}" height="${z(h)}" rx="${r}" fill="${f}"${ex}/>`;
  const G = (tr, s) => `<g transform="${tr}">${s}</g>`;
  const AT = (x, y, s, r = 0, k = 1) => G(`translate(${z(x)} ${z(y)})${r ? ` rotate(${Math.round(r)})` : ''}${k !== 1 ? ` scale(${k})` : ''}`, s);
  const op = o => ` fill-opacity="${o}"`;
  const CIEN = '#1c0f08';
  const cien = (s, o = .2) => `<g fill="${CIEN}" fill-opacity="${o}">${s}</g>`;
  // organiczna plama
  const blob = (x, y, rx, ry, f, ex = '', k = 8, falo = .14) => {
    const p = [], a0 = R() * 6.28;
    for (let i = 0; i < k; i++) { const a = a0 + i / k * 6.283, m = 1 + los(-falo, falo); p.push([x + Math.cos(a) * rx * m, y + Math.sin(a) * ry * m]); }
    const m = (a, b) => [z((a[0] + b[0]) / 2), z((a[1] + b[1]) / 2)];
    let d = 'M' + m(p[k - 1], p[0]).join(' ');
    for (let i = 0; i < k; i++) d += `Q${z(p[i][0])} ${z(p[i][1])} ${m(p[i], p[(i + 1) % k]).join(' ')}`;
    return P(d + 'Z', f, ex);
  };
  // ziarna jako krótkie, grube kreski: jedna ścieżka na kolor
  const ziarnka = (ile, pkt, kol, dl, gr, cieniuj = 0) => {
    const d = kol.map(() => ''); let c = '';
    for (let i = 0; i < ile; i++) { const [x, y] = pkt(), a = R() * 3.1416, dx = Math.cos(a) * dl, dy = Math.sin(a) * dl, k = `M${z(x - dx / 2)} ${z(y - dy / 2)}l${z(dx)} ${z(dy)}`; d[i % kol.length] += k; if (cieniuj) c += k; }
    return (c ? L(c, CIEN, gr, ' stroke-opacity=".13" transform="translate(.7 1.2)"') : '') + d.map((v, i) => v ? L(v, kol[i], gr) : '').join('');
  };
  const wKole = (cx, cy, rx, ry = rx) => () => { const a = R() * 6.28, m = Math.sqrt(R()); return [cx + Math.cos(a) * m * rx, cy + Math.sin(a) * m * ry]; };

  // ══ SKŁADNIKI (każdy rysowany wokół 0,0; promień ok. 10–14) ══
  const lisc = (l, w, c, zyl) => P(`M${-l} 0Q${-l * .3} ${-w} ${l} 0Q${-l * .3} ${w} ${-l} 0Z`, c) + L(`M${-l * .8} 0Q0 ${-w * .12} ${l * .75} 0`, zyl, 1);
  const S = {
    cien: (r = 10) => E(2, 3.2, r, r * .8, CIEN, op(.18)),
    kurczak: () => E(2.5, 4, 15, 8, CIEN, op(.2)) + P('M-15-3Q-9-10 4-8Q15-6 15 1Q14 9 1 8Q-15 8-15-3Z', '#bd7c3a') + P('M-13-4Q-8-9 3-7Q13-5 13 0Q11 5 0 4Q-12 4-13-4Z', '#efc583') + L('M-8-6L-5 2M0-7L3 3M8-5L10 1', '#94551f', 2.2) + L('M-10-5q4-2 8-2', '#fde6b8', 1.6),
    wolowina: () => E(2.5, 4, 11, 9, CIEN, op(.22)) + blob(0, 0, 11, 9, '#6b3a27') + blob(-1, -1.5, 8, 6, '#874d33') + C(-3, -3, 1.6, '#a86b48') + C(4, 1, 1.3, '#4c2618'),
    mielone: () => { let s = E(1, 4, 11, 6, CIEN, op(.16)); for (let i = 0; i < 6; i++) s += blob(los(-9, 9), los(-6, 6), 5, 4, ['#7c432c', '#94563a', '#643220'][i % 3]); return s + C(-3, -3, 1.2, '#b97d57') + C(5, 0, 1.2, '#b97d57'); },
    pulpet: () => E(3, 5, 13, 11, CIEN, op(.22)) + C(0, 0, 12.5, '#70402a') + blob(-1.5, -2, 9.5, 9, '#8e5636') + E(-4, -5, 3.6, 2.4, '#b57c55') + C(4, 3, 1.3, '#5a2f1d') + C(2, -5, .9, '#5a2f1d') + C(-5, 3, 1, '#c28d66'),
    kotlet: () => E(3, 6, 21, 16, CIEN, op(.22)) + blob(0, 0, 21, 16, '#6e3b22', '', 10, .08) + blob(-1, -2, 17.5, 12.5, '#9a5c31', '', 10, .1) + L('M-11-7L3 8M-2-10L11 5', '#5f2f18', 2.6) + E(-8, -7, 4, 2, '#c08653'),
    medalion: () => E(2.5, 4.5, 15, 12, CIEN, op(.22)) + E(0, 0, 15, 12, '#8a4d2b') + E(0, -.8, 11.5, 8.8, '#d79a7c') + E(0, -.8, 6.5, 4.6, '#e8b29a') + L('M-6-4Q0-7 6-3', '#f6d3c0', 1.6),
    kielbasa: () => E(2, 3.5, 10, 9, CIEN, op(.2)) + C(0, 0, 10, '#8e3a26') + C(0, -.5, 7.8, '#d68a6c') + C(-3, -2, 1.5, '#f4c5a8') + C(3, 1, 1.2, '#f4c5a8') + C(0, 3.5, 1, '#a9503a') + C(3, -4, .9, '#a9503a'),
    szynka: () => E(2, 5, 14, 8, CIEN, op(.18)) + P('M-15 3Q-13-9-3-7Q3-12 10-7Q17-3 13 4Q7 10 0 6Q-9 11-15 3Z', '#de7f86') + P('M-12 1Q-9-6-2-4Q4-9 9-4Q13-1 9 2Q3 5-1 2Q-8 6-12 1Z', '#efa3a6') + L('M-9-1Q-3-5 2-1T10-2', '#fbd0cf', 1.6),
    losos: () => E(3, 7, 30, 17, CIEN, op(.22)) + P('M-30-8Q-10-19 22-13Q33-10 31 1Q28 13 8 15Q-18 17-28 8Q-34 1-30-8Z', '#d9603c') + P('M-29-9Q-10-19 21-14Q31-11 29-1Q25 9 7 11Q-17 13-26 5Q-32-1-29-9Z', '#f48a5e') + L('M-17-13Q-9-3-14 9M-4-15Q4-4-2 11M10-15Q18-5 12 10', '#fbbd9b', 2.6) + L('M-23-8Q-8-15 14-12', '#ffd9c2', 1.6) + L('M-20 2l8 3M3-4l9 2', '#b84a28', 2, ' stroke-opacity=".55"'),
    dorsz: () => E(3, 7, 30, 17, CIEN, op(.2)) + P('M-30-7Q-12-19 20-13Q33-9 30 3Q24 15 4 15Q-22 16-29 6Q-34 0-30-7Z', '#d9b377') + P('M-28-9Q-11-19 19-14Q30-11 28 0Q23 10 4 11Q-19 12-26 4Q-31-2-28-9Z', '#f8efd9') + L('M-16-13Q-8-3-13 8M-3-15Q5-5-1 9M10-13Q17-5 12 8', '#e3d3ac', 2) + blob(-5, -5, 11, 5, '#e8bd72', op(.75)) + blob(12, 0, 7, 4, '#d9a355', op(.6)),
    wedzony: () => E(2, 5, 17, 11, CIEN, op(.18)) + P('M-17 2Q-15-12-1-9Q14-15 17-2Q18 10 4 7Q-10 14-17 2Z', '#e96f48') + P('M-12 1Q-9-7 0-5Q10-9 12-1Q9 5 1 3Q-6 8-12 1Z', '#f89468') + L('M-9 0Q-2-5 3-1T12-3M-12 4Q-4 8 6 4', '#ffc7a8', 1.5),
    paluszek: () => Q(-21, -5, 46, 16, 6, CIEN, op(.22)) + Q(-23, -8, 46, 16, 6, '#b8741f') + Q(-21.5, -7.5, 43, 12, 5, '#e2a53c') + [[-15, -3], [-7, 1], [1, -4], [9, 0], [16, -3], [-11, 3], [5, 3]].map(([x, y]) => C(x, y, 1.5, '#f6cb6c')).join('') + C(-2, -1, 1.1, '#a5631a') + C(13, 2, 1.1, '#a5631a'),
    tunczyk: () => { let s = E(1, 4, 13, 8, CIEN, op(.16)); for (let i = 0; i < 7; i++) s += AT(los(-10, 10), los(-7, 7), blob(0, 0, 6, 3.4, ['#c99372', '#dcab89', '#b77f60'][i % 3]), los(0, 180)); return s + L('M-5-2l7-2M0 4l6-1', '#efcbab', 1.2); },
    jajko: () => E(2.5, 4, 11, 13.5, CIEN, op(.2)) + E(0, 0, 11, 14, '#f3eee0') + E(0, -.5, 9.8, 12.6, '#fffdf5') + C(0, 1.5, 6.3, '#f2a81d') + C(0, 1.5, 4.6, '#fbc02e') + C(-1.8, -.3, 1.6, '#ffe592'),
    sadzone: () => blob(1.5, 4, 20, 17, CIEN, op(.18), 9, .16) + blob(0, 0, 20, 17, '#f1e6cc', '', 9, .16) + blob(0, -1, 17.5, 14.5, '#fffcf2', '', 9, .12) + C(1, 0, 8.6, '#e9951a') + C(.5, -.8, 7.4, '#fbb625') + E(-2, -3.5, 2.8, 2, '#ffe491'),
    jajecznica: () => blob(2, 4, 17, 12, CIEN, op(.16)) + blob(0, 0, 17, 13, '#eeb72e') + blob(-5, -3, 9, 7, '#f9d24a') + blob(6, 2, 8, 6, '#f7c93c') + blob(2, -5, 6, 4, '#fde27a') + L('M-9 3q5-4 9 0M2-2q4-3 8 1', '#d9991c', 1.4),
    // warzywa
    pomidorek: () => E(2, 3, 8.5, 8, CIEN, op(.22)) + C(0, 0, 8.6, '#c22f22') + C(-.6, -.8, 7.2, '#e3452f') + E(-3, -3.6, 2.6, 1.8, '#ff9a7e') + P('M0-3L2-7 3-3 7-3 4 0 5 4 0 1-4 4-3 0-7-2-2-3-1-7Z', '#4f8a34', ' transform="scale(.6) translate(2 -1)"'),
    polpomidor: () => E(2, 3, 10, 10, CIEN, op(.2)) + C(0, 0, 10.5, '#d0392a') + C(0, 0, 8.4, '#ee6a4a') + [0, 120, 240].map(a => G(`rotate(${a})`, E(0, -4.4, 3.2, 2.6, '#f7a077') + C(-1, -4.4, .9, '#fbe3a0') + C(1.4, -3.8, .9, '#fbe3a0'))).join('') + C(0, 0, 1.8, '#f9b790'),
    pomidorplaster: () => E(2, 3, 13, 13, CIEN, op(.2)) + C(0, 0, 13.5, '#cc3527') + C(0, 0, 11, '#ed6345') + [0, 72, 144, 216, 288].map(a => G(`rotate(${a})`, E(0, -6.2, 3, 2.8, '#f49873') + C(0, -6, 1, '#fbe3a0'))).join('') + C(0, 0, 2.4, '#f9b790'),
    ogorek: () => E(2, 3, 11, 11, CIEN, op(.2)) + C(0, 0, 11.5, '#3f7a2e') + C(0, 0, 10, '#d4ea9e') + C(0, 0, 6, '#c2df85') + [0, 60, 120, 180, 240, 300].map(a => G(`rotate(${a})`, E(0, -4, 1, 1.9, '#f4f8d4'))).join(''),
    kiszony: () => E(2, 3, 11, 10, CIEN, op(.2)) + E(0, 0, 11.5, 10.5, '#667a26') + E(0, 0, 9.4, 8.6, '#b9bf5e') + E(0, 0, 4.6, 4.2, '#c9cd78') + [0, 90, 180, 270].map(a => G(`rotate(${a + 25})`, E(0, -3.6, 1, 1.7, '#eae7ad'))).join(''),
    rzodkiewka: () => E(2, 3, 9, 9, CIEN, op(.2)) + C(0, 0, 9.5, '#c92f62') + C(0, 0, 7.6, '#fbf1f0') + C(0, 0, 3, '#f3dfe2') + L('M-4-4l1.4 1.4M4 3l-1.5-1', '#e8c4cd', 1),
    papryka: () => { const d = 'M0-11C6-15 13-9 10-3C15 3 10 12 3 9C-1 15-11 12-9 5C-15 2-13-9-6-8C-5-12-2-13 0-11Z', [c, j] = R() < .65 ? ['#c92a1b', '#ff8a5c'] : ['#eaa012', '#ffe27a']; return L(d, CIEN, 5, ' stroke-opacity=".2" transform="translate(2 3)"') + L(d, c, 5.400) + L(d, j, 1.600, ' transform="scale(.8)"') + L('M1-8L0-3M8 6L3 3M-9-2L-4 0', '#fff1cf', 2) + [[-1.500, -1], [2, 0], [-.500, 2.500]].map(([x, y]) => E(x, y, 1.300, 1, '#fff1b8', ' stroke="#b98a2a" stroke-width=".4"')).join(''); },
    paprykaz: () => L('M-10 5Q0-9 11 1', '#d99512', 7) + L('M-8 2Q0-9 9-1', '#fbc94a', 2.4),
    cebula: () => L('M-9 3A10 10 0 0 1 9-2', '#a8477a', 3.4) + L('M-6 4A7 7 0 0 1 6 0', '#e3bcd2', 2.6),
    cebulka: () => L('M-9 3A10 10 0 0 1 9-2', '#c99a48', 3.4) + L('M-6 4A7 7 0 0 1 6 0', '#f1d999', 2.6),
    pieczarka: () => P('M-10 1Q-10-12 2-11Q14-10 12 1Q10 4 5 3L5 10Q1 13-3 10L-3 3Q-9 5-10 1Z', CIEN, op(.18) + ' transform="translate(2 3)"') + P('M-11 0Q-11-12 1-12Q13-11 12 0Q10 3 4 2L4 9Q0 12-4 9L-4 2Q-10 4-11 0Z', '#e6d5ba') + L('M-10-3Q-8-11 1-11Q10-11 11-3', '#9a7552', 3.2) + L('M-6 0L-3-3M0 1V-4M7 0L4-3', '#b99b76', 1.1),
    brokul: () => E(3, 5, 14, 12, CIEN, op(.2)) + L('M2 4L7 14', '#8fb455', 7) + C(-7, 1, 7.5, '#2f6b2b') + C(6, 0, 7.5, '#2f6b2b') + C(0, -6, 8.5, '#3d8034') + C(-1, 2, 6.5, '#3d8034') + [[-9, -1], [-3, -9], [3, -8], [7, -2], [-1, -2], [-5, 3]].map(([x, y]) => C(x, y, 2.4, '#63a548')).join(''),
    kalafior: () => E(3, 5, 12, 10, CIEN, op(.18)) + L('M1 3L6 12', '#cbd19a', 6) + [[-6, 1, 6.5], [5, 0, 6.5], [0, -5, 7], [0, 2, 5.5]].map(([x, y, r]) => C(x, y, r, '#efe2b8')).join('') + [[-7, -1], [-1, -7], [4, -4], [-1, 0], [6, 1]].map(([x, y]) => C(x, y, 2.8, '#fff8dc')).join(''),
    marchew: () => E(2, 3, 9, 8, CIEN, op(.18)) + E(0, 0, 9, 8.4, '#e0701a') + E(0, -.4, 7, 6.4, '#f7922c') + E(0, -.4, 3, 2.8, '#fbb457'),
    wiorka: () => { let s = ''; for (let i = 0; i < 9; i++) { const x = los(-11, 11), y = los(-8, 8); s += L(`M${z(x)} ${z(y)}q${z(los(-6, 6))} ${z(los(-6, 6))} ${z(los(-10, 10))} ${z(los(-7, 7))}`, i % 3 ? '#f58a22' : '#fcae4c', 2); } return s; },
    por: () => C(2, 3, 8, CIEN, op(.15)) + C(0, 0, 8, '#a9c46a') + C(0, 0, 6, '#e7efbe') + C(0, 0, 3.8, '#c6da8c') + C(0, 0, 2, '#f4f7dc'),
    szpinak: () => E(2, 4, 14, 8, CIEN, op(.18)) + lisc(16, 13, '#2f6e31', '#7fae55'),
    salata: () => E(3, 6, 18, 14, CIEN, op(.16)) + blob(0, 0, 20, 16, '#5f9c34', '', 14, .3) + blob(-1, -1, 15, 11, '#85bb4a', '', 12, .28) + L('M-13 4Q-2-1 13-5M-3 1l-2-7M4-2l3 7', '#c5e08e', 1.4),
    rukola: () => lisc(15, 9, '#4d8a2f', '#b5d479'),
    cukinia: () => E(2, 3, 12, 10, CIEN, op(.18)) + P('M-12 0A12 11 0 0 1 12 0Q0 6-12 0Z', '#e9efb4') + L('M-12 0A12 11 0 0 1 12 0', '#4c7d2c', 3) + [[-5, -3], [0, -6], [5, -3], [0, -1]].map(([x, y]) => E(x, y, 1.2, 1.7, '#cbd584')).join(''),
    kukurydza: () => [[-7, -1], [0, -5], [7, -1], [-3, 4], [4, 5], [0, 0]].map(([x, y]) => Q(x - 2.6, y - 2.4, 5.6, 5.4, 2.4, '#e9ad14') + Q(x - 2.4, y - 2.4, 4.4, 4, 2, '#fbd13c')).join(''),
    fasola: () => [[-6, -2, 20], [5, -4, -35], [1, 5, 70]].map(([x, y, r]) => AT(x, y, E(1, 1.6, 6.4, 4, CIEN, op(.2)) + E(0, 0, 6.4, 4, '#6d251b') + E(-1.5, -1.3, 2.6, 1.1, '#a85440'), r)).join(''),
    ciecierzyca: () => [[-6, -2], [5, -4], [0, 5]].map(([x, y]) => C(x + 1, y + 2, 5.2, CIEN, op(.18)) + C(x, y, 5.2, '#d9ab5a') + C(x - 1, y - 1, 3.6, '#ecca7e') + C(x + 1.6, y + 1.4, .9, '#b9883a')).join(''),
    awokado: () => E(3, 6, 20, 11, CIEN, op(.18)) + [-9, -3, 3, 9].map((x, i) => AT(x, i * .6 - 1, P('M-5-13Q9-8 5 4Q2 13-6 12Q3 2-5-13Z', '#4f7a2a') + P('M-5-13Q6-8 3 3Q0 10-6 12Q0 1-5-13Z', i < 2 ? '#dbe78a' : '#cfe077') + P('M-5-13Q2-6 0 3Q-2 8-6 12Q-2 1-5-13Z', '#eef3b4'), 12)).join(''),
    ziemniak: () => E(3, 5, 14, 11, CIEN, op(.2)) + blob(0, 0, 14, 11.5, '#d69a34', '', 8, .1) + blob(-1, -1.5, 11.5, 9, '#f3cf6a', '', 8, .1) + E(-4, -4, 4, 2.4, '#fbe39a') + C(4, 2, 1, '#b97f28') + C(-2, 4, .8, '#b97f28'),
    puree: () => blob(2, 4, 27, 20, CIEN, op(.14), 11, .1) + blob(0, 0, 27, 20, '#f3dc93', '', 11, .1) + blob(-2, -3, 21, 14, '#fbeab0', '', 10, .1) + L('M-14 1Q-8-11 6-9T12 5Q4 9-2 3T4-3', '#e8c96f', 2.6) + E(-8, -8, 5, 2.6, '#fff6d6'),
    frytka: () => Q(-13, -1, 30, 6.5, 2, CIEN, op(.2)) + Q(-15, -3.5, 30, 7, 2, '#d99a26') + Q(-14, -3, 28, 4.4, 1.5, '#f7c948') + Q(-10, -2.4, 12, 1.6, .8, '#ffe28a'),
    talarek: () => E(2, 3, 12, 10, CIEN, op(.2)) + E(0, 0, 12, 10, '#a8661f') + E(0, -.3, 10, 8.200, '#fbe9ab') + C(-5, -2, .9, '#c9922f') + C(4, 3, .8, '#c9922f'),
    batat: () => E(3, 5, 17, 8, CIEN, op(.2)) + P('M-18 4Q-8-12 18-5Q10 10-6 9Q-15 9-18 4Z', '#a8461c') + P('M-15 3Q-6-9 15-5Q8 6-5 6Q-12 6-15 3Z', '#ee8a2e') + L('M-7 1Q0-4 8-4', '#fbae55', 2),
    cytryna: () => E(3, 4, 14, 9, CIEN, op(.2)) + P('M-16 6A16 16 0 0 1 16 6Z', '#e8b511') + P('M-13 5A13 13 0 0 1 13 5Z', '#fdf6c4') + P('M-1 4L-11 3Q-10-3-6-5ZM0 3L-4.5-7Q0-9 4.5-7ZM1 4L6-5Q10-3 11 3Z', '#f8d93a'),
    limonka: () => E(3, 4, 13, 8, CIEN, op(.2)) + P('M-14 5A14 14 0 0 1 14 5Z', '#4c8a26') + P('M-11.5 4A11.5 11.5 0 0 1 11.5 4Z', '#e8f4bc') + P('M-1 3L-9.5 2Q-9-3-5-4.5ZM0 2L-4-6Q0-8 4-6ZM1 3L5-4.5Q9-3 9.5 2Z', '#a8d055'),
    feta: () => [[-6, -1, 10], [6, -3, -20], [1, 7, 30]].map(([x, y, r]) => AT(x, y, Q(-3.5, -2.5, 10, 10, 2, CIEN, op(.18)) + Q(-5, -5, 10, 10, 2, '#e9e3d2') + Q(-5, -5, 8, 7.6, 1.6, '#fffdf4'), r)).join(''),
    serek: () => [[-6, -3], [4, -5], [7, 4], [-3, 5], [0, 0], [-9, 3]].map(([x, y]) => blob(x, y, 6, 5.500, '#fffefa', ' stroke="#d9d0ba" stroke-width=".9"', 7, .16)).join(''),
    ser: () => { let s = ''; for (let i = 0; i < 9; i++) { const x = los(-11, 11), y = los(-9, 9); s += L(`M${z(x)} ${z(y)}q${z(los(-4, 4))} ${z(los(-4, 4))} ${z(los(-8, 8))} ${z(los(-5, 5))}`, i % 3 ? '#f6c23c' : '#fbdc78', 2.4); } return s; },
    parmezan: () => { let s = ''; for (let i = 0; i < 7; i++) s += AT(los(-12, 12), los(-9, 9), P('M-4-1L3-3 4 1-2 3Z', i % 2 ? '#fdf0c2' : '#f3dc96'), los(0, 180)); return s; },
    // zioła i posypki
    koperek: () => [-40, 5, 55].map(a => G(`rotate(${a})`, L('M0 4V-11M0-2l-4-4M0-5l4-4M0 1l4-3M0-8l-3-3', '#3f7d33', 1.3))).join(''),
    natka: () => [[-4, 0, 200], [4, -2, -20], [0, 4, 80]].map(([x, y, r]) => AT(x, y, P('M0 0Q-1-7 4-8Q5-5 8-5Q8-1 5 0Q7 3 4 4Q1 3 0 0Z', '#3f8132') + L('M0 0L5-3', '#8cbc5c', .8), r)).join(''),
    szczypior: () => { let s = ''; for (let i = 0; i < 10; i++) s += AT(los(-13, 13), los(-10, 10), Q(-2.6, -1.3, 5.2, 2.6, 1.2, i % 3 ? '#4f9233' : '#79b348'), los(0, 180)); return s; },
    sezam: () => { let s = ''; for (let i = 0; i < 14; i++) s += AT(los(-14, 14), los(-11, 11), E(0, 0, 1.9, 1.1, i % 5 ? '#fdf3d2' : '#3a3128'), los(0, 180)); return s; },
    chili: () => [[-7, -3], [6, 0], [-1, 7]].map(([x, y]) => C(x, y, 3.6, '#c4241c') + C(x, y, 2, '#ef6a45') + C(x - .6, y - .4, .7, '#fbe0a0') + C(x + .8, y + .6, .7, '#fbe0a0')).join(''),
    imbir: () => blob(0, 0, 9, 6, '#d9b77a') + blob(6, -4, 4, 4, '#d9b77a') + E(-3, -1, 4, 2.6, '#f1d9a0'),
    mieta: () => E(2, 4, 12, 6, CIEN, op(.18)) + AT(5, -3, lisc(9, 7, '#3f8d3a', '#a5d07a'), -30) + AT(-5, 1, lisc(9, 7, '#55a345', '#b9dc8c'), 165),
    pestki: () => [[-7, -4, 30], [5, -6, -40], [8, 4, 70], [-2, 6, -10], [-10, 5, 50], [0, -1, 100]].map(([x, y, r]) => AT(x, y, E(0, 0, 4.4, 2.4, '#4f6b24') + E(-.6, -.4, 2.8, 1.2, '#86a23e'), r)).join(''),
    grzanka: () => [[-7, -2, 15], [8, 2, -25]].map(([x, y, r]) => AT(x, y, Q(-5, -4, 13, 13, 3, CIEN, op(.2)) + Q(-6.5, -6.5, 13, 13, 3, '#b97b2c') + Q(-4.5, -5.5, 9.5, 10, 2.4, '#e6ad55') + C(-1, -2, 1.2, '#f7d48d'), r)).join(''),
    // owoce, orzechy, słodkie
    malina: () => E(2, 4, 8, 7, CIEN, op(.2)) + [[-4.5, 0], [4.5, 0], [-2.5, -4.5], [2.5, -4.5], [-2.5, 4.5], [2.5, 4.5], [0, 0]].map(([x, y]) => C(x, y, 3.7, '#c11f50') + C(x - 1, y - 1.1, 1.3, '#ee6c8c')).join(''),
    truskawka: () => E(2, 5, 10, 8, CIEN, op(.2)) + P('M-10-5Q0-11 10-5Q10 5 0 13Q-10 5-10-5Z', '#d42a39') + P('M-7-4Q0-8 6-4Q5 3 0 8Q-6 2-7-4Z', '#ec4a50') + [[-4, -2], [3, -3], [0, 2], [-3, 4], [4, 3], [0, 7]].map(([x, y]) => E(x, y, .8, 1.2, '#ffd48a')).join('') + P('M0-7L-8-10-3-5-6-2 0-5 6-2 3-6 8-9 1-8 0-12Z', '#4c8a2e'),
    truskawkap: () => E(2, 5, 10, 8, CIEN, op(.2)) + P('M-10-5Q0-11 10-5Q10 5 0 13Q-10 5-10-5Z', '#d42a39') + P('M-7-4Q0-8 7-4Q6 3 0 9Q-6 3-7-4Z', '#f57d79') + P('M-2-4Q0-6 2-4Q3 1 0 5Q-3 1-2-4Z', '#ffd9d0') + L('M-5-2l3 1M5-2l-3 1M-3 4l2-1M3 4l-2-1', '#ffc3bb', 1),
    jagoda: () => [[-5, 0, 6], [5, -3, 5.4], [3, 6, 5]].map(([x, y, r]) => C(x + 1, y + 2, r, CIEN, op(.2)) + C(x, y, r, '#2f3a72') + C(x - .5, y - .6, r - 1.4, '#4a579a') + C(x - 1.8, y - 2, 1.4, '#98a6d8') + L(`M${x + 1} ${y}l2 1M${x + 2} ${y - 1}l0 2.4`, '#1e2450', 1)).join(''),
    banan: () => E(2, 3, 11, 10, CIEN, op(.18)) + C(0, 0, 11, '#e9c65c') + C(0, -.4, 9.6, '#fbeaa4') + C(0, -.4, 4, '#f3db84') + [0, 120, 240].map(a => G(`rotate(${a + 20})`, E(0, -2.6, .9, 1.6, '#b9924a'))).join(''),
    jablko: () => E(3, 5, 16, 8, CIEN, op(.2)) + P('M-17-2Q0 17 17-2Q0 4-17-2Z', '#c4342a') + P('M-15-2Q0 13 15-2Q0 3-15-2Z', '#fbedbc') + E(-2, 3.4, 1, 1.7, '#7a4a22', ' transform="rotate(30 -2 3.4)"') + E(2.5, 3.6, 1, 1.7, '#7a4a22', ' transform="rotate(-30 2.5 3.6)"'),
    mango: () => [[-7, -3, 12], [6, -4, -14], [0, 6, 32]].map(([x, y, r]) => AT(x, y, Q(-3.5, -2.5, 11, 11, 3, CIEN, op(.18)) + Q(-5.5, -5.5, 11, 11, 3, '#ee9112') + Q(-5.5, -5.5, 9, 8.6, 2.6, '#fdb52c') + Q(-3.5, -4, 4, 3, 1.5, '#ffd470'), r)).join(''),
    ananas: () => E(3, 5, 17, 16, CIEN, op(.2)) + C(0, 0, 17, '#dc9a16') + C(0, 0, 14.6, '#fbcf35') + [0, 45, 90, 135, 180, 225, 270, 315].map(a => G(`rotate(${a})`, L('M0-7V-13', '#ffe684', 2))).join('') + C(0, 0, 5, '#c8871a') + C(0, 0, 3.6, '#f7e6b4') + L('M-12-5L5 12M-5-12L12 5', '#a9601a', 2.2, ' stroke-opacity=".6"'),
    ananask: () => [[-7, -2, 20], [7, -3, -15], [0, 6, 50]].map(([x, y, r]) => AT(x, y, P('M-6-4L6-6 4 6-4 5Z', '#eeb31c') + P('M-4-3L4-4 3 3-3 3Z', '#fbd847'), r)).join(''),
    wisnia: () => [[-6, 2], [6, 3]].map(([x, y]) => C(x + 1, y + 2, 6.4, CIEN, op(.2)) + C(x, y, 6.4, '#8d1230') + C(x - 2, y - 2, 1.8, '#d9627a')).join('') + L('M-6-3Q-2-11 4-13M6-2Q5-9 4-13', '#4f7a2c', 1.5),
    orzech: () => E(2, 4, 9, 7, CIEN, op(.2)) + P('M-9 0Q-10-8-2-7Q0-10 4-8Q10-7 9 0Q10 7 3 7Q0 9-4 7Q-10 6-9 0Z', '#a86f35') + L('M0-7Q-2-2 1 0T0 7M-6-3q3 0 3 3T-6 4M6-4q-3 1-3 4T6 4', '#6f431c', 1.5) + E(-4, -4, 2.4, 1.4, '#cf9a58'),
    orzeszki: () => [[-7, -3, 25], [6, -2, -50], [0, 6, 5]].map(([x, y, r]) => AT(x, y, E(1, 2, 6, 4.2, CIEN, op(.2)) + E(0, 0, 6, 4.2, '#cf9446') + E(-1, -1, 3.8, 2.2, '#ecc078') + L('M-4 1h8', '#a46d2c', .9), r)).join(''),
    pistacja: () => [[-7, -2, 30], [6, -4, -40], [1, 6, 80]].map(([x, y, r]) => AT(x, y, E(1, 2, 6.5, 4.4, CIEN, op(.2)) + E(0, 0, 6.5, 4.4, '#d9c08c') + E(.5, 0, 5, 3, '#8fae3c') + E(-1, -.8, 2.2, 1.2, '#c2d96e') + E(2, .8, 1.8, 1, '#8a4a5c'), r)).join(''),
    migdal: () => AT(0, 0, E(0, 0, 7, 4.4, '#b4773c') + L('M-4-1h8M-3 2h6', '#d9a566', 1), 30),
    granola: () => { let sh = E(1, 4, 16, 11, CIEN, op(.15)), w = ''; [[-8, -4], [4, -6], [10, 3], [-3, 4], [-11, 5], [3, 9]].forEach(([x, y]) => { w += C(x, y + 1, 5.500, '#a9671f') + C(x, y, 4.800, '#d99a3e'); for (let j = 0; j < 5; j++) w += AT(x + los(-4.500, 4.500), y + los(-4, 4), E(0, 0, 3, 1.900, ['#f6dc9c', '#ecc577', '#fbe9b8'][j % 3]) + L('M-1.600 0h3.200', '#b98532', .6), los(0, 180)); }); return sh + w; },
    platki: () => { let s = ''; for (let i = 0; i < 11; i++) s += AT(los(-14, 14), los(-10, 10), E(1, 1.4, 4.4, 3, CIEN, op(.14)) + E(0, 0, 4.4, 3, i % 3 ? '#ead3a0' : '#d9b978') + L('M-2.6 0h5', '#b8934f', .7), los(0, 180)); return s; },
    chia: () => { let s = ''; for (let i = 0; i < 22; i++) s += C(los(-15, 15), los(-11, 11), 1.25, i % 4 ? '#35302b' : '#8d877c'); return s; },
    kokos: () => { let s = ''; for (let i = 0; i < 12; i++) { const x = los(-13, 13), y = los(-10, 10); s += L(`M${z(x)} ${z(y)}q${z(los(-4, 4))} ${z(los(-5, 5))} ${z(los(-7, 7))} ${z(los(-4, 4))}`, i % 3 ? '#fffdf6' : '#efe5cf', 2.2); } return s; },
    polkokos: () => E(3, 5, 22, 20, CIEN, op(.22)) + C(0, 0, 22, '#6b4023') + C(0, 0, 18.5, '#fdfaf0') + C(0, 0, 12, '#eee6d2') + C(-3, -3, 7, '#f8f2e2') + L('M-21-4l-3-1M-15-16l-2-3M14-17l2-3', '#9a6a40', 1.5),
    czekolada: () => [[-6, -2, 16], [7, 3, -24]].map(([x, y, r]) => AT(x, y, Q(-4.5, -3, 13, 13, 1.6, CIEN, op(.22)) + Q(-6.5, -6.5, 13, 13, 1.6, '#43231a') + Q(-4.6, -4.6, 9.2, 9.2, 1, '#653827') + L('M-4-4h8', '#8a5540', 1.2), r)).join(''),
    kakao: () => { let s = ''; for (let i = 0; i < 24; i++) s += C(los(-15, 15), los(-12, 12), los(.6, 1.5), '#6b3b26'); return s; },
    kawa: () => [[-8, -2, 20], [6, -5, -50], [1, 7, 75]].map(([x, y, r]) => AT(x, y, E(1, 2, 4.4, 6, CIEN, op(.22)) + E(0, 0, 4.4, 6, '#4a2717') + E(-1.2, -1.5, 1.6, 2.6, '#6e4029') + L('M0-5Q2.4-1.5 0 1T0 5', '#c09067', 1), r)).join(''),
    cynamon: () => AT(0, 0, Q(-17, -1, 36, 8, 3, CIEN, op(.2)) + Q(-19, -4.5, 36, 8.4, 3, '#8a4a20') + Q(-18, -3.6, 34, 3, 1.5, '#b56d34') + E(17, -.3, 2.6, 4.2, '#c98a4e') + L('M17-2.6q-2 2 0 4', '#6c3614', 1.1), -28) + AT(3, 8, Q(-15, -3, 30, 6, 2.5, '#7c4019') + Q(-14, -2.4, 28, 2, 1, '#a9642e'), 12),
    daktyl: () => { const d = 'M-13 0C-13-7-6-7.500 0-7C7-7.500 13-6 13 0C13 6 7 7.500 0 7C-6 7.500-13 7-13 0Z'; return AT(-5, -5, P(d, CIEN, op(.2) + ' transform="translate(1.500 3)"') + P(d, '#6e2a0e') + P('M-10-2C-8-6 4-6.500 10-3C3-3.500-4-3-10-2Z', '#c4682a') + L('M-9 3q5 2 10 0M3 4l5-2', '#4a1806', 1) + Q(12, -1.500, 3.500, 3, 1, '#d9b377'), -30) + AT(6, 6, P(d, CIEN, op(.2) + ' transform="translate(1.500 3)"') + P(d, '#7c3210') + P(d, '#d98a34', ' transform="scale(.8)"') + E(0, 0, 7.500, 2.200, '#f1d7a0') + L('M-6 0h12', '#a8763a', .9), 18); },
    miod: () => E(2, 4, 13, 11, CIEN, op(.2)) + C(0, 0, 13, '#e8e0d0') + C(0, 0, 10.5, '#e79a12') + E(-3, -3, 4.5, 3, '#fbc64a') + AT(4, -3, Q(-1.8, -26, 3.6, 24, 1.8, '#b9854a') + E(0, 0, 5, 7, '#c9975a') + L('M-4.5-3h9M-5 0h10M-4.5 3h9', '#8f6030', 1.2), 40),
    dzem: (c = '#a51e42') => E(2, 4, 13, 11, CIEN, op(.2)) + C(0, 0, 13, '#efe9dc') + blob(0, 0, 10, 10, c) + E(-3, -3, 4, 2.6, '#fff', op(.35)) + C(3, 2, 1.6, '#fff', op(.2)),
    maslo: () => blob(1.5, 3, 12, 9, CIEN, op(.18)) + blob(0, 0, 12, 9.5, '#b9772a') + L('M-7 1Q-5-6 2-5T6 2Q1 5-2 1T2-1', '#dfa353', 2.4),
    // kasze i kluski (kopczyk o promieniu ok. 26)
    ryz: () => ziarna('#ece7d6', ['#fffef8', '#fbf7ea'], 3.8, 1.8),
    kasza: () => ziarna('#9a6c3c', ['#c08e55', '#ae7c45', '#d0a56c'], 2.6, 2.3),
    bulgur: () => ziarna('#c28c42', ['#e1ad60', '#d29c50', '#eec57e'], 2.4, 1.9),
    kuskus: () => ziarna('#e0b552', ['#f6d473', '#fbe293', '#eec45c'], 1.9, 1.7),
    gnocchi: () => [[-11, -5, 30], [8, -8, -20], [-2, 7, 70], [13, 7, 10]].map(([x, y, r]) => AT(x, y, E(2, 3, 9, 7, CIEN, op(.18)) + E(0, 0, 9, 7, '#e9c468') + E(-1, -1, 6.4, 4.4, '#f8dc8c') + L('M-4-3Q-1 0-4 3M0-3.6Q3 0 0 3.6M4-3Q7 0 4 3', '#d3a640', 1.1), r)).join(''),
    bazylia: () => AT(-4, 0, lisc(10, 9, '#2f7a2e', '#8fc460'), 200) + AT(5, -2, lisc(10, 9, '#45913a', '#a9d272'), -20),
    makrurki: () => [[-12, -6, 40], [6, -9, -30], [-4, 5, -70], [12, 4, 15], [0, -2, 80]].map(([x, y, r]) => AT(x, y, Q(-7, -2, 17, 8, 3, CIEN, op(.16)) + Q(-9, -4, 18, 8, 3, '#e8bd54') + Q(-8, -3.4, 14, 3, 1.5, '#f9dc88') + E(8, 0, 2, 3.4, '#c99a35'), r)).join('')
  };
  // Mrożona mieszanka: jedna pozycja bez rozróżniania owoców. Drobne, nieregularne, oszronione kawałki w stonowanych kolorach.
  S.owoce = () => [[-6.5, -3, 6], [5, -5.5, 5.4], [6.5, 4.5, 5.8], [-4, 6, 5], [1, .5, 4.2]].map(([x, y, r], i) => {
    const a0 = R() * 6.28, pkt = [0, 1, 2, 3, 4].map(j => { const a = a0 + j * 1.2566 + los(-.35, .35), m = r * los(.7, 1.15); return [z(x + Math.cos(a) * m), z(y + Math.sin(a) * m)]; });
    const d = 'M' + pkt.map(q => q.join(' ')).join('L') + 'Z', k = ['#8e5a6c', '#a86f72', '#74536a', '#b98a7a', '#96627a'][(i + (a0 * 3 | 0)) % 5];
    return P(d, CIEN, op(.2) + ' transform="translate(1.5 2.5)"') + L(d, k, 1.6) + P(d, k) + L(`M${pkt[3].join(' ')}L${pkt[4].join(' ')}L${pkt[0].join(' ')}`, '#f3ecee', 1.1, ' stroke-opacity=".55"') + C(x - 1, y - .5, .9, '#fff', op(.8)) + C(x + 1.6, y + 1.2, .6, '#fff', op(.65));
  }).join('');
  function ziarna(baza, kol, rx, ry) {
    let s = blob(2, 4, 28, 22, CIEN, op(.14), 11, .1) + blob(0, 0, 28, 22, baza, '', 11, .1) + blob(-1, -2, 24, 18, kol[0], '', 10, .1);
    return s + ziarnka(58, wKole(0, -1, 24, 18), kol, Math.max(.4, (rx - ry) * 2), ry * 2, 1);
  }
  // W daniu z mrożonką żaden rozpoznawalny owoc z mieszanki nie trafia na rysunek, także jako ozdoba.
  let mroz = false;
  const Z_MIESZANKI = ['malina', 'truskawka', 'truskawkap', 'jagoda', 'mango', 'wisnia'];
  const s = (k, x, y, sk = 1, r = los(-180, 180), arg) => AT(x, y, S[mroz && Z_MIESZANKI.includes(k) ? 'owoce' : k](arg), r, sk);
  const kupka = (k, x, y, ile, prom, sk = 1) => { let w = ''; const a0 = R() * 6.28; for (let i = 0; i < ile; i++) { const a = a0 + i / ile * 6.28, m = ile === 1 ? 0 : prom * los(.6, 1); w += s(k, x + Math.cos(a) * m, y + Math.sin(a) * m, sk * los(.92, 1.08)); } return w; };
  const rozsyp = (k, ile, rx, ry, cx = 100, cy = 100, sk = 1) => { let w = ''; const a0 = R() * 6.28; for (let i = 0; i < ile; i++) { const a = a0 + i * 2.4, m = Math.sqrt((i + .6) / ile); w += s(k, cx + Math.cos(a) * m * rx, cy + Math.sin(a) * m * ry, sk * los(.9, 1.1)); } return w; };

  // ══ CO JEST W DANIU ══
  const WYKRYJ = [
    ['kurczak', /kurczak|rosolow|cwiartk/], ['wolowina', /wolowina \(|wolowina prega|(^|\|)wolowina(\||$)/], ['wolmiel', /wolowina miel/], ['wieprz', /wieprzowina miel/], ['polediw', /poledwiczka/], ['kielbasa', /kielbas/], ['szynka', /szynk/],
    ['wedzony', /losos wedz/], ['losos', /losos filet|(^|\|)losos(\||$)/], ['dorsz', /dorsz/], ['paluszek', /paluszki/], ['tunczyk', /tunczyk/],
    ['jajko', /\bjaja\b|\bjajko/], ['pomidorek', /pomidorki/], ['pomidor', /\bpomidor\b/], ['passata', /passata|koncentrat|pomidory krojone/], ['ogorek', /ogorek swiezy/], ['kiszony', /ogorek kiszony/], ['rzodkiewka', /rzodkiew/],
    ['papryka', /(^|\|)papryka(\||$)/], ['cebula', /cebula czerwona/], ['cebulka', /(^|\|)cebula(\||$)/], ['pieczarka', /pieczark/], ['brokul', /brokul/], ['kalafior', /kalafior/], ['marchew', /marchew/], ['por', /(^|\|)por(\||$)/],
    ['szpinak', /szpinak/], ['salata', /(^|\|)salata/], ['cukinia', /cukini/], ['kukurydza', /kukurydz/], ['fasola', /fasol/], ['ciecierzyca', /ciecierzy/], ['soczewica', /soczewic/], ['awokado', /awokado/], ['dynia', /dynia pizm/], ['pestki', /pestki/], ['szczaw', /szczaw/], ['kapusta', /kapusta/],
    ['ziemniak', /ziemniaki/], ['frytka', /frytki/], ['batat', /batat/], ['ryz', /(^|\|)ryz(\||$)/], ['kasza', /kasza gryczana/], ['bulgur', /bulgur/], ['kuskus', /kuskus/], ['jaglana', /jaglan/], ['manna', /manna/],
    ['makryz', /makaron ryzowy/], ['nitki', /makaron nitki/], ['makaron', /makaron pszenny/], ['gnocchi', /gnocchi/], ['lasagne', /lasagne/],
    ['feta', /feta/], ['ser', /ser zolty|ser topiony/], ['parmezan', /parmezan/], ['twarog', /twarog/], ['serek', /serek wiejski/], ['smietana', /smietan/], ['jogurt', /jogurt/], ['skyr', /skyr/],
    ['chleb', /chleb/], ['chrupkie', /pieczywo chrupkie/], ['koperek', /koperek/], ['natka', /natka/], ['szczypior', /szczypior/], ['sezam', /(^|\|)sezam/], ['chili', /papryczka|gochujang/], ['imbir', /imbir/], ['cytryna', /cytryn/], ['limonka', /limonk/], ['pesto', /pesto/],
    ['banan', /banan/], ['jablko', /jablk/], ['malina', /malin/], ['jagoda', /jagod|borow/], ['truskawka', /truskaw/], ['owoce', /owoce mroz/], ['mango', /mango/], ['ananas', /ananas/], ['wisnia', /wisni/], ['daktyl', /daktyl/],
    ['orzech', /orzechy wlos/], ['orzeszki', /orzeszki ziem/], ['maslorz', /maslo orzech/], ['pistacja', /pistacj/], ['migdal', /migdal/], ['granola', /granol/], ['platki', /platki ows/], ['chia', /chia/], ['miod', /miod/], ['dzem', /dzem/],
    ['kakao', /kakao/], ['czekolada', /czekolada/], ['kawa', /kawa/], ['kokos', /kokos|wiork/], ['mlkokos', /mleko kokos/], ['cynamon', /cynamon/], ['odzywka', /odzywk/]
  ];
  const wykryj = (skl, n) => { const w = {}; for (const [k, re] of WYKRYJ) if (re.test(skl)) w[k] = true;
    if (/cynamon|churros/.test(n)) w.cynamon = true; if (/pomidorow/.test(n)) w.passata = true; return w; };

  // ══ BLAT, NACZYNIA, REKWIZYTY ══
  const BLATY = {
    dab: { t: '#d9ab74', a: '#c99660', b: '#e8c08c', wz: 'deski', serw: '#24325c', serwL: '#3c4d80' },
    orzech: { t: '#7d5034', a: '#6a4029', b: '#946345', wz: 'deski', serw: '#e9dcc4', serwL: '#c9b695' },
    bielone: { t: '#e6dccb', a: '#d3c6b0', b: '#f1eadd', wz: 'deski', serw: '#c2603c', serwL: '#d9845f' },
    granat: { t: '#22305a', a: '#1a254a', b: '#2e3f70', wz: 'len', serw: '#f2e9da', serwL: '#d6c8ae' },
    brzosk: { t: '#f6a883', a: '#ea946d', b: '#ffbe9d', wz: 'len', serw: '#24325c', serwL: '#3c4d80' },
    len: { t: '#d9d2c2', a: '#c7bea9', b: '#e8e3d6', wz: 'len', serw: '#24325c', serwL: '#3c4d80' },
    szalwia: { t: '#9fae8c', a: '#8d9d7a', b: '#b0bd9e', wz: 'len', serw: '#f4ede0', serwL: '#d9cdb6' },
    lupek: { t: '#3d434d', a: '#333943', b: '#4b525e', wz: 'kamien', serw: '#ffab85', serwL: '#f08f66' },
    lastryko: { t: '#ebe4da', a: '#d9cec0', b: '#f6f2ec', wz: 'kamien', serw: '#2f4374', serwL: '#48609a' },
    terakota: { t: '#b9603e', a: '#a85333', b: '#cb7350', wz: 'plyty', serw: '#f2e6d2', serwL: '#d8c4a2' }
  };
  const blat = k => {
    const c = BLATY[k]; let w = Q(-400, -400, 1000, 1000, 0, c.t);
    if (c.wz === 'deski') {
      let da = '', db = '';
      for (let y = -232, i = 0; y < 440; y += 58, i++) {
        if (i % 3 !== 1) w += Q(-400, y, 1000, 58, 0, i % 3 ? c.b : c.a, op(.55));
        da += `M-400 ${y}H600M${Math.round(los(-100, 300))} ${y}v58`;
        for (let j = 0; j < 5; j++) { const d = `M${Math.round(los(-150, 310))} ${Math.round(y + los(8, 50))}q${Math.round(los(20, 40))} ${Math.round(los(-5, 5))} ${Math.round(los(50, 100))} 0`; if (j % 2) da += d; else db += d; }
      }
      w += L(da, c.a, 1.5) + L(db, c.b, 1.2);
    } else if (c.wz === 'len') {
      let da = '', db = '';
      for (let v = -150, i = 0; v <= 350; v += 9, i++) { const d = `M${v} -150l${Math.round(los(-3, 3))} 500`; if (i % 2) da += d; else db += d; }
      for (let v = -96, i = 0; v <= 300; v += 9, i++) { const d = `M-250 ${v}l700 ${Math.round(los(-3, 3))}`; if (i % 2) db += d; else da += d; }
      w += L(da, c.a, 1.1, ' stroke-opacity=".45"') + L(db, c.b, .9, ' stroke-opacity=".45"');
    } else if (c.wz === 'kamien') {
      const pkt = () => [los(-110, 310), los(-70, 270)];
      w += ziarnka(60, pkt, [c.a], 1.5, 4.500) + ziarnka(80, pkt, [c.b, c.a, k === 'lastryko' ? '#e29a78' : c.b], 1, 2.400);
      if (k === 'lupek') { let d = ''; for (let i = 0; i < 6; i++) d += `M${z(los(-90, 250))} ${z(los(-30, 230))}q${z(los(10, 40))} ${z(los(-14, 14))} ${z(los(40, 90))} ${z(los(-20, 20))}`; w += L(d, c.b, .9); }
    } else {
      let d = ''; for (let v = -226; v < 450; v += 92) d += `M${v} -250V450M-350 ${v}H550`;
      w += L(d, '#e8cdb6', 2.600, ' stroke-opacity=".55"') + ziarnka(90, () => [los(-110, 310), los(-60, 260)], [c.a, c.b], .3, 2.600);
    }
    return w;
  };
  const serweta = (x, y, r, b, wz = 0) => AT(x, y, Q(-42, -58, 90, 122, 7, CIEN, op(.2)) + Q(-46, -64, 90, 122, 7, b.serw) + (wz ? [-30, -18, 22].map(v => Q(v, -64, 6, 122, 0, b.serwL, op(.9))).join('') : L('M-38-56H36V50H-38Z', b.serwL, 1.6, ' stroke-dasharray="5 4"')) + Q(8, -64, 36, 122, 0, CIEN, op(.08)), r);
  const METAL = '#d3d7df', METAL2 = '#9aa0ad', METAL3 = '#f4f5f8';
  const widelec = (x, y, r = 0) => AT(x, y, G('translate(4 6)', cien('<path d="M-9-62h3v26h3v-26h3v26h3v-26h3v30q0 9-5 12l2 74q-4 7-8 0l2-74q-6-3-6-12z"/>')) + P('M-9-62Q-7.5-64-6-62V-38H-3V-62Q-1.500-64 0-62V-38H3V-62Q4.500-64 6-62V-32Q6-24 1-20L3 54Q0 63-4 54L-3-20Q-9-24-9-32Z', METAL) + L('M-1-16L0 48', METAL3, 1.6) + L('M3 52L1-20', METAL2, 1), r);
  const lyzka = (x, y, r = 0) => AT(x, y, G('translate(4 6)', cien('<ellipse cx="0" cy="-40" rx="13" ry="19"/><path d="M-3-24h6l1 82q-4 7-8 0z"/>')) + E(0, -40, 13, 19, METAL) + E(0, -41, 9, 14, METAL2) + E(2, -38, 6, 10, METAL) + P('M-2.6-23H2.600L4 56Q0 65-4 56Z', METAL) + L('M0-18V48', METAL3, 1.6), r);
  const noz = (x, y, r = 0) => AT(x, y, G('translate(4 6)', cien('<path d="M-4-62q12 4 10 40l-2 8 1 70q-4 7-8 0z"/>')) + P('M-4-62Q9-56 7-24L5-12H-4Z', METAL) + L('M-2-58V-14', METAL3, 1.4) + Q(-4, -13, 9, 6, 1, METAL2) + P('M-4-8H5L4 56Q0 64-4 56Z', '#3a3f4f') + C(.5, 10, 1.6, METAL3) + C(.5, 38, 1.6, METAL3), r);
  const paleczki = (x, y, r = 0) => AT(x, y, [-7, 5].map((v, i) => Q(v + 3, -60, 5, 128, 2, CIEN, op(.2)) + P(`M${v + 1}-66H${v + 4}L${v + 6} 62Q${v + 2.500} 66 ${v - 1} 62Z`, i ? '#8a5330' : '#a3663c') + Q(v - .5, 40, 6, 5, 1, '#f2c49c')).join(''), r);
  const miseczka = (x, y, r, wn, ozd = '') => C(x + 4, y + 7, r, CIEN, op(.22)) + C(x, y, r, '#f7f3ea') + C(x, y, r - 4, '#ddd5c4') + C(x, y + 1, r - 6, wn) + E(x - r * .25, y - r * .25, r * .28, r * .16, '#fff', op(.4)) + ozd;

  // talerze i miski widziane z góry
  const SZKLIWA = { biel: ['#fbf9f4', '#e4ded0', '#f6f2e9'], krem: ['#f1e6cf', '#d9c9a8', '#ece0c4'], granat: ['#2b3a6b', '#1d2950', '#f3ede0'], brzosk: ['#f7b493', '#e08f6a', '#fbf1e6'], kamionka: ['#ded6c8', '#bfb5a2', '#e9e3d8'], grafit: ['#454a58', '#2f333f', '#585e6e'], szalwia: ['#a8bba0', '#86997e', '#eef0e6'] };
  const kropki = (x, y, r0, r1, c, ile) => ziarnka(ile, () => { const a = R() * 6.28, m = los(r0, r1); return [x + Math.cos(a) * m, y + Math.sin(a) * m]; }, [c], .2, 1.9);
  const talerz = (k = 'biel', r = 84) => { const [a, b, c] = SZKLIWA[k]; return C(107, 112, r, CIEN, op(.13)) + C(104, 108, r, CIEN, op(.17)) + C(100, 100, r, a) + C(100, 100, r - 2.500, 'none', ` stroke="${b}" stroke-width="1.6"`) + C(100, 101.500, r - 17, b) + C(100, 100, r - 18.500, c) + (k === 'kamionka' || k === 'krem' ? kropki(100, 100, 6, r - 3, '#8a7760', 60) : '') + L(`M${100 - r + 8} ${90}A${r - 8} ${r - 8} 0 0 1 ${90} ${100 - r + 8}`, '#fff', 3, ' stroke-opacity=".55"'); };
  const miska = (k, wn, r = 82, uszy = false) => { const [a, b] = SZKLIWA[k]; return (uszy ? [-1, 1].map(d => Q(100 + d * (r + 5) - 14 + 4, 86 + 7, 28, 28, 11, CIEN, op(.18)) + Q(100 + d * (r + 5) - 14, 86, 28, 28, 11, a)).join('') : '') + C(108, 113, r, CIEN, op(.13)) + C(104, 109, r, CIEN, op(.18)) + C(100, 100, r, a) + C(100, 100, r - 3.500, 'none', ` stroke="#fff" stroke-width="1.6" stroke-opacity=".5"`) + C(100, 100, r - 10, b) + C(100, 103, r - 13, wn) + (k === 'kamionka' || k === 'krem' ? kropki(100, 100, r - 9, r - 2, '#8a7760', 36) : '') + L(`M${100 - r + 6} ${86}A${r - 6} ${r - 6} 0 0 1 ${86} ${100 - r + 6}`, '#fff', 3.200, ' stroke-opacity=".5"'); };
  const patelnia = (wn, r = 82) => AT(100, 100, Q(r - 8, -13, 78, 26, 11, CIEN, op(.2)) + Q(r - 10, -17, 76, 24, 10, '#2c2f37') + Q(r + 14, -10, 40, 10, 5, '#454a55'), -22) + C(108, 112, r, CIEN, op(.24)) + C(100, 100, r, '#2c2f37') + C(100, 100, r - 4, 'none', ` stroke="#575d69" stroke-width="3"`) + C(100, 101, r - 10, '#1f2229') + C(100, 103, r - 14, wn);
  const brytfanna = (wn, k = 'granat') => { const [a, b] = SZKLIWA[k]; return [-1, 1].map(d => Q(100 + d * 92 - 13, 84, 26, 40, 10, b)).join('') + Q(20, 40, 176, 134, 30, CIEN, op(.2)) + Q(13, 32, 174, 136, 30, a) + Q(16.500, 35.500, 167, 129, 27, 'none', ' stroke="#fff" stroke-width="1.6" stroke-opacity=".35"') + Q(24, 43, 152, 114, 21, b) + Q(28, 49, 144, 104, 17, wn); };
  const deska = (x, y, w, h, r = 0) => AT(x, y, Q(-w / 2 + 6, -h / 2 + 9, w, h, 20, CIEN, op(.22)) + Q(w / 2 - 6, -15, 40, 30, 12, '#b07a46') + C(w / 2 + 22, 0, 5, '#6d472a') + Q(-w / 2, -h / 2, w, h, 20, '#b98350') + Q(-w / 2, -h / 2, w, h - 6, 20, '#cf9a62') + [-.3, -.08, .16, .34].map((f, i) => L(`M${-w / 2 + 14} ${z(f * h)}q${w * .3} ${i % 2 ? -5 : 5} ${w * .55} 0t${w * .26} 0`, i % 2 ? '#b98350' : '#ddae77', 1.6)).join(''), r);
  const pergamin = (x, y, w, h, r) => AT(x, y, P(`M${-w / 2} ${-h / 2 + 3}L${-w / 6} ${-h / 2}L${w / 5} ${-h / 2 + 4}L${w / 2} ${-h / 2}L${w / 2 - 3} ${h / 2}L${-w / 8} ${h / 2 - 4}L${-w / 2 + 2} ${h / 2}Z`, '#f3e6c8') + L(`M${-w / 2 + 8} ${h / 2 - 12}l${w - 20} -5`, '#dcc89c', 1.4), r);

  // ══ WSPÓLNE: rekwizyty wokół naczynia ══
  // W = { b: nazwa blatu, m: co jest w daniu }
  const obok = (W, sztuc = 'widelec') => {
    const b = BLATY[W.b], m = W.m; let w = '';
    const lewa = R() < .5 ? 1 : -1;
    const sx = lewa > 0 ? -16 : 216;
    w += serweta(sx - lewa * 6, 112, lewa * los(-13, -5), b, R() < .5);
    if (sztuc === 'widelec') w += widelec(sx - lewa * 4, 108, lewa * -8);
    else if (sztuc === 'lyzka') w += lyzka(sx - lewa * 4, 108, lewa * -8);
    else if (sztuc === 'noz') w += noz(sx - lewa * 4, 108, lewa * -8);
    else if (sztuc === 'paleczki') w += paleczki(sx - lewa * 4, 108, lewa * -10);
    // po przeciwnej stronie i w rogach: świeże składniki z tego dania
    const luz = ['pomidorek', 'cytryna', 'limonka', 'koperek', 'natka', 'pieczarka', 'awokado', 'rzodkiewka', 'chili', 'banan', 'malina', 'truskawka', 'jagoda', 'jablko', 'mango', 'orzech', 'orzeszki', 'pistacja', 'cynamon', 'daktyl', 'kawa', 'czekolada', 'szpinak', 'wisnia', 'kokos', 'migdal'].filter(k => m[k] && S[k]).slice(0, 4);
    const ox = lewa > 0 ? 1 : -1, cx = lewa > 0 ? 200 : 0;
    const miejsca = [[cx - ox * 9, 18, 1.15], [cx - ox * 7, 186, 1.05], [cx + ox * 30, 148, 1.2], [cx + ox * 40, 44, 1]];
    luz.forEach((k, i) => { const [x, y, sk] = miejsca[i]; w += s(k, x, y, sk) + (i < 2 ? s(k, x + ox * 17, y + (i ? -9 : 11), sk * .78) : ''); });
    if (m.cytryna || luz[0]) w += s(m.cytryna ? 'cytryna' : luz[0], lewa > 0 ? -62 : 262, 40, 1.1);
    w += (luz[1] ? s(luz[1], lewa > 0 ? 262 : -62, 170, 1.1) : '');
    if (m.jogurt && sztuc !== 'lyzka' && R() < .8) w += miseczka(cx + ox * 56, 112, 25, '#fbf8ee', m.koperek ? s('koperek', cx + ox * 56, 112, .7) : '');
    else if (m.miod) w += s('miod', cx + ox * 56, 112, 1.5, 0);
    return w;
  };

  // ══ DANIA ══
  const SMAK = (n, skl) => {
    for (const [re, c] of [
      [/pistacj.*czekol/, '#8f8a48'], [/pistacj.*kokos/, '#c3d596'], [/pistacj.*latte/, '#ab9a66'], [/pistacj.*daktyl/, '#a8a052'], [/pistacj/, '#a9c56a'],
      [/kokos.*czekol/, '#8a5a44'], [/kokos.*banan/, '#f3dc92'], [/kokos.*owoc.*miod/, '#eca9b4'], [/kokos.*colada/, '#f8d970'], [/kokos/, '#f4e8c8'],
      [/karmel/, '#d08c38'], [/kaw|latte/, '#b08058'], [/snickers/, '#8c5836'], [/ciasteczk/, '#a67a58'], [/banan.*czekol/, '#8a593a'], [/czekoladow.*owoc/, '#83404a'],
      [/owocow.*kakao/, '#99465e'], [/kakao|czekolad/, '#84533a'], [/cynamon|churros/, '#d5a262'], [/jablk|jablek/, '#dcd37c'], [/sernik|cytryn/, '#f6da5c'], [/tropikal|mango/, '#f7a52c'],
      [/orzechowy z platk/, '#c69c60'], [/wisni/, '#a5294e'], [/malin/, '#da4a76'], [/truskaw/, '#ee6577'], [/jagod|borow/, '#7a58aa']]) if (re.test(n)) return c;
    for (const [re, c] of [[/truskawkow|owocowo-banan/, '#f08090'], [/biala czekolada-malina/, '#e47c9a'], [/jagodow/, '#9a6cb4'], [/owoc/, '#cc5f88'], [/banan/, '#f0c866'], [/miod/, '#ebb652']]) if (re.test(skl)) return c;
    return '#f0e2bc';
  };
  // pasujące dodatki na słodko, najważniejsze z nazwy
  const SLODKIE = ['pistacja', 'kokos', 'kawa', 'daktyl', 'czekolada', 'cynamon', 'malina', 'truskawka', 'jagoda', 'mango', 'ananas', 'wisnia', 'jablko', 'banan', 'owoce', 'orzech', 'orzeszki', 'maslorz', 'granola', 'platki', 'chia', 'miod', 'dzem', 'kakao'];
  const WZ = { pistacja: /pistacj/, kokos: /kokos|colada/, kawa: /kaw|latte/, daktyl: /daktyl/, czekolada: /czekolad|snickers/, cynamon: /cynamon|churros/, malina: /malin/, truskawka: /truskaw/, jagoda: /jagod|borow/, mango: /mango|tropikal/, ananas: /ananas|colada/, wisnia: /wisni/, jablko: /jablk|jablek/, banan: /banan/, owoce: /owoc/, orzech: /orzech/, granola: /granol|snickers|ciasteczk/, platki: /platk|owsian/, chia: /chia/, miod: /miod/, dzem: /dzem/, kakao: /kakao/ };
  const dodatki = W => {
    // Koktajl: owoce to tylko jedna mieszanka „owoce mrożone” (albo ich nie ma), smak daje odżywka, więc nazwa nie dorysowuje owoców.
    const koktajl = /^koktajl/.test(W.typ), zNazwy = koktajl ? { cynamon: /cynamon|churros/ } : { cynamon: /cynamon|churros/, ananas: /colada/, mango: /tropikal/ };
    const w = SLODKIE.filter(k => W.m[k] || (zNazwy[k] && zNazwy[k].test(W.n)));
    w.sort((a, b) => (WZ[b] && WZ[b].test(W.n) ? 1 : 0) - (WZ[a] && WZ[a].test(W.n) ? 1 : 0));
    if (koktajl) w.sort((a, b) => (b === 'owoce') - (a === 'owoce'));
    if (W.m.owoce) return w.filter(k => !Z_MIESZANKI.includes(k) && (k !== 'ananas' || W.m.ananas));
    if (/bez owoc/.test(W.n)) return w.filter(k => !['malina', 'truskawka', 'jagoda', 'banan', 'owoce', 'jablko', 'mango'].includes(k));
    return w;
  };
  const rysK = k => k === 'maslorz' ? 'maslo' : k;
  const dod = (k, x, y, sk = 1, r) => k === 'owoce' ? [0, 1, 2].map(i => s('owoce', x + [-9, 9, 0][i] * sk, y + [-3, -5, 9][i] * sk, sk * .85)).join('') : k === 'dzem' ? s('dzem', x, y, sk * .9, 0) : k === 'miod' ? L(`M${x - 16 * sk} ${y - 4}q${8 * sk} ${10 * sk} ${16 * sk} 0t${16 * sk} 0t${12 * sk} ${2}`, '#e89c14', 3.400 * sk) : s(rysK(k), x, y, sk, r);

  // ── napoje i słoiki (lekko z góry) ──
  const szklo = (W, typ) => {
    const n = W.n, kokt = /^koktajl/.test(W.typ);
    // w koktajlu z mieszanką kolor zależy tylko od dodatków, nigdy od owocu wspomnianego w nazwie
    const c = kokt && W.m.owoce ? (W.m.kakao || W.m.czekolada ? '#8e4658' : W.m.kokos || W.m.mlkokos ? '#e5a0b4' : W.m.banan ? '#da7d8c' : '#cc5f88') : SMAK(n.replace(/bez owocow/g, ''), W.skl), dd = dodatki(W), maly = W.typ === 'koktajl_maly';
    const styl = typ || (maly ? ['niska', 'kielich', 'niska'] : ['wysoka', 'sloj', 'kielich', 'wysoka'])[W.h % (maly ? 3 : 4)];
    const G0 = { wysoka: [38, 29, 56, 170, 13], niska: [46, 38, 74, 164, 16], sloj: [42, 39, 58, 170, 14], kielich: [42, 17, 58, 130, 15], slm: [48, 42, 62, 166, 15], szklaneczka: [46, 34, 70, 162, 15] }[styl];
    const [rg, rd, yg, yd, ry] = G0, cx = 100, ryd = ry * rd / rg;
    // gdzie kończy się ścianka na wysokości t (0 = góra)
    const kiel = styl === 'kielich';
    const prom = t => kiel ? rg * (1 - .62 * t * t * t) - 0 : rg + (rd - rg) * t;
    const cialo = (odst, top) => { const p = t => prom(t) - odst, yy = t => yg + (yd - yg) * t; if (kiel) return `M${cx - p(top)} ${z(yy(top))}C${cx - p(top)} ${yg + 48} ${cx - 26} ${yd} ${cx} ${yd - odst}C${cx + 26} ${yd} ${cx + p(top)} ${yg + 48} ${cx + p(top)} ${z(yy(top))}Z`;
      return `M${z(cx - p(top))} ${z(yy(top))}L${z(cx - p(1))} ${yd - odst}C${z(cx - p(1) * .7)} ${z(yd + ryd * 1.1 - odst)} ${z(cx + p(1) * .7)} ${z(yd + ryd * 1.1 - odst)} ${z(cx + p(1))} ${yd - odst}L${z(cx + p(top))} ${z(yy(top))}Z`; };
    const b = BLATY[W.b];
    // podkładka
    const pod = kiel ? 184 : yd + 2;
    let w = E(cx + 14, pod + 6, rg + 22, 18, CIEN, op(.18)) + E(cx, pod + 3, rg + 20, 18, b.serwL) + E(cx, pod, rg + 20, 18, b.serw) + E(cx + 9, pod + 2, rd + 6, ryd + 2, CIEN, op(.2));
    if (kiel) w += E(cx, 183, 27, 8, '#dce7ee', op(.9)) + E(cx, 181, 22, 5.500, '#fff', op(.55)) + Q(cx - 4, yd - 2, 8, 182 - yd, 3, '#dfe9ef', op(.85));
    // słomka za szkłem
    const slomka = !typ && W.h % 3 !== 1;
    const kSl = ['#24325c', '#e56b4c', '#f4efe2'][W.h % 3 === 0 ? 1 : (W.h >> 3) % 2 ? 0 : 1];
    const rurka = () => AT(cx + 16, yg + 6, Q(-4.500, -62, 9, 66, 4, kSl) + Q(-4.500, -62, 3, 66, 1.500, '#fff', op(.35)) + [-48, -30, -12].map(y => Q(-4.500, y, 9, 5, 0, '#fff', op(.55))).join(''), 20);
    w += P(cialo(0, 0), '#eef5f8', op(.5));
    const t0 = .1;
    const liqY = z(yg + (yd - yg) * t0), lr = prom(t0) - 4.500;
    if (typ) {
      // warstwy w słoiku: od dołu spód, krem, góra
      const sp = /sernik/.test(n) ? '#c9903e' : /tiramisu/.test(n) ? '#80502f' : W.m.chia ? '#e9e3cc' : W.m.jaglana ? '#eecb62' : W.m.kuskus ? '#eecb72' : W.m.platki ? '#d8b477' : /czekol/.test(n) ? '#5e3524' : '#e2bd7c';
      const sr = /tiramisu/.test(n) ? '#f7e9c8' : /czekol/.test(n) ? '#8a573c' : '#fbf5e6';
      const g2 = W.m.malina ? '#cd3f66' : W.m.truskawka ? '#e4525f' : W.m.mango ? '#f7a52c' : W.m.jagoda ? '#6c4f9c' : /tiramisu/.test(n) ? '#80502f' : W.m.jablko ? '#dcb65c' : W.m.owoce ? '#b9456c' : W.m.miod ? '#eab34a' : '#e2bd7c';
      const wars = [[.1, /tiramisu/.test(n) ? '#f7e9c8' : /czekol/.test(n) ? '#7a4630' : g2], [.3, sr], [.52, g2], [.62, sr], [.76, sp]];
      wars.forEach(([t, k], i) => { w += P(cialo(4.500, t), k) + (i ? E(cx, yg + (yd - yg) * t, prom(t) - 4.500, ry * .5, k) : ''); });
      for (let i = 0; i < 24; i++) { const t = los(.78, .96); w += C(cx + los(-1, 1) * (prom(t) - 10), yg + (yd - yg) * t, los(1.200, 2.800), W.m.chia ? '#3a352f' : /tiramisu/.test(n) ? '#a3714a' : '#b9853f'); }
      if (W.m.chia) for (let i = 0; i < 40; i++) { const t = los(.34, .72); w += C(cx + los(-1, 1) * (prom(t) - 9), yg + (yd - yg) * t, 1.100, '#3a352f'); }
    } else {
      w += P(cialo(4.500, t0), c);
      w += L(`M${cx - lr * .72} ${liqY + 26}q14 24 6 44t6 26`, '#fff', 4, ' stroke-opacity=".18"');
      // smugi polewy po ściankach
      const pol = W.m.czekolada && /czekol|snickers/.test(n) ? '#4f2a1c' : W.m.miod && /miod|karmel/.test(n) && W.h % 2 ? '#d98a12' : !kokt && (W.m.malina || W.m.truskawka || W.m.wisnia || W.m.jagoda) && /malin|truskaw|wisni|jagod/.test(n) && /banan|kokos|wanili|sernik/.test(n) ? '#b5244f' : '';
      if (pol) w += L(`M${cx - lr * .62} ${liqY + 6}q10 14 3 30t5 32M${cx - 4} ${liqY + 14}q-9 18 3 34t-4 30M${cx + lr * .6} ${liqY + 8}q-12 12-3 28t-6 34`, pol, 4.200);
      for (let i = 0; i < 26; i++) { const t = los(.22, .9); w += C(cx + los(-1, 1) * (prom(t) - 10), yg + (yd - yg) * t, los(.7, 1.700), W.m.platki ? '#8a6434' : W.m.kakao || W.m.chia ? '#4a2c1c' : W.m.jagoda || W.m.owoce ? '#7a2c58' : '#b89050', op(.45)); }
    }
    // cień boczny i refleksy na szkle
    w += P(`M${cx + lr - 14} ${liqY + 4}L${z(cx + prom(.9) - 13)} ${z(yg + (yd - yg) * .9)}L${z(cx + prom(.9) - 5)} ${z(yg + (yd - yg) * .9)}L${cx + lr} ${liqY}Z`, CIEN, op(.12));
    // tafla
    const tafla = typ ? (/tiramisu/.test(n) ? '#6b3d24' : /czekol/.test(n) ? '#6a3c28' : W.m.malina ? '#cd3f66' : W.m.mango ? '#f7a52c' : W.m.truskawka ? '#e4525f' : '#fbf5e6') : c;
    w += `<path d="M20.2 23h0" fill="${/^#[0-9a-f]{6}$/i.test(c) ? c : '#f0e2bc'}"/>` + E(cx, liqY, lr, ry - 3, tafla) + E(cx, liqY, lr, ry - 3, '#fff', op(.2)) + E(cx - 3, liqY - 1, lr - 8, ry - 7, tafla) + L(`M${cx - lr * .55} ${liqY + 1}q10 -9 22 -3t4 8q-10 3-12-3`, '#fff', 2.600, ' stroke-opacity=".55"');
    for (let i = 0; i < 9; i++) w += C(cx + los(-.8, .8) * lr, liqY + los(-.5, .5) * (ry - 4), los(.8, 2), '#fff', op(.5));
    if (W.m.kakao && !typ || /tiramisu/.test(n)) w += rozsyp('kakao', 1, 0, 0, cx - 6, liqY, .8);
    // dekoracja na tafli
    const naT = dd.filter(k => k !== 'kakao').slice(0, 2);
    if (slomka) w += rurka();
    naT.forEach((k, i) => { w += dod(k, cx + [-18, 9][i] + (naT.length === 1 ? 10 : 0), liqY - 2 + [0, 3][i], k === 'granola' || k === 'platki' ? .85 : .95); });
    // szkło: krawędzie
    w += L(cialo(0, 0).replace(/Z$/, ''), '#fff', 2.400, ' stroke-opacity=".85"') + L(cialo(0, 0).replace(/Z$/, ''), '#5f7686', .9, ' stroke-opacity=".5"');
    w += L(`M${z(cx - prom(.14) + 8)} ${z(yg + (yd - yg) * .16)}L${z(cx - prom(.7) + 9)} ${z(yg + (yd - yg) * .68)}`, '#fff', 5.500, ' stroke-opacity=".5"') + L(`M${z(cx - prom(.77) + 9)} ${z(yg + (yd - yg) * .77)}l1 7`, '#fff', 5, ' stroke-opacity=".4"');
    w += E(cx, yg, rg, ry, 'none', ' stroke="#fff" stroke-width="3" stroke-opacity=".95"') + E(cx, yg, rg + 1.400, ry + .8, 'none', ' stroke="#5f7686" stroke-width=".8" stroke-opacity=".55"');
    if (styl === 'sloj') { w += [8, 15].map(o => L(`M${cx - rg} ${yg + o}C${cx - rg * .6} ${yg + o + ry * 1.200} ${cx + rg * .6} ${yg + o + ry * 1.200} ${cx + rg} ${yg + o}`, '#fff', 2.200, ' stroke-opacity=".7"')).join(''); if (!typ) w = L(`M${cx + rg - 3} ${yg + 30}c34-4 34 64-4 60`, '#dbe7ee', 10) + L(`M${cx + rg - 3} ${yg + 30}c34-4 34 64-4 60`, '#fff', 3) + w; }
    // owoc na brzegu
    const rim = !typ && dd.find(k => ['truskawka', 'banan', 'mango', 'ananas', 'jablko'].includes(k)) || (!typ && (W.m.cytryna || !kokt && /cytryn/.test(n)) ? 'cytryna' : '');
    if (rim && !naT.includes(rim)) w += s(rim === 'truskawka' ? 'truskawkap' : rim === 'ananas' ? 'ananask' : rim, cx - rg + 4, yg + 2, 1.250, -25);
    else if (rim) w += s(rim === 'truskawka' ? 'truskawkap' : rim === 'ananas' ? 'ananask' : rim, cx - rg + 3, yg + 1, 1.150, -30);
    // na blacie: składniki, z których to jest
    let tlo = '';
    const luz = dd.filter(k => !['miod', 'dzem', 'maslorz', 'kakao'].includes(k));
    if (W.m.banan && !luz.includes('banan')) luz.push('banan');
    if (W.m.kakao && !W.m.czekolada) luz.push('kakao');
    const rzecz = (i, x, y, sk) => { const key = luz[i % luz.length]; return key === 'owoce' ? dod('owoce', x, y, sk * .9) : s(rysK(key), x, y, sk); };
    const lew = W.h % 2 ? 1 : -1, X = v => 100 + lew * v;
    if (luz.length) {
      tlo += (W.m.kokos ? s('polkokos', X(-86), 150, 1.100) : rzecz(0, X(-72), 160, 1.450)) + rzecz(0, X(-52), 184, 1.050) + rzecz(1, X(72), 168, 1.350) + rzecz(1, X(92), 146, .95);
      if (luz.length > 2) tlo += rzecz(2, X(78), 36, 1.100) + rzecz(2, X(-130), 48, 1.200);
      tlo += rzecz(0, X(138), 96, 1.200) + rzecz(1, X(-124), 122, 1.100) + rzecz(luz.length > 2 ? 2 : 0, X(176), 172, 1);
    }
    if (W.m.miod) tlo += s('miod', X(luz.length > 2 ? -76 : 80), luz.length > 2 ? 52 : 46, 1.400, 0);
    else if (W.m.maslorz) tlo += miseczka(X(-76), 56, 25, '#c08034', s('maslo', X(-76), 57, 1.100, 0));
    else if (W.m.dzem) tlo += s('dzem', X(-76), 56, 1.600, 0);
    if (typ) tlo += lyzka(X(64), 130, lew * 24);
    else tlo += serweta(X(-152), 96, lew * 10, b, W.h % 4 > 1);
    return tlo + w;
  };

  // ── słodkie miski: kasze na mleku, skyr, musy, owsianki ──
  const owsianka = W => {
    const n = W.n, m = W.m;
    const baza = /czekolad|kakao|snickers/.test(n) ? '#94603f' : m.jaglana ? '#f4cd62' : m.kasza ? '#c49a68' : /ryz na/.test(n) ? '#fbf4df' : m.manna ? '#f7e6b4' : m.kuskus ? '#f2d488' : /skyr|mus /.test(n) && !m.platki ? '#fbf7ec' : /owsian/.test(n) ? '#e6c88e' : m.awokado ? '#7a4c30' : '#fbf7ec';
    const sz = /skyr|mus |miska/.test(n) ? ['granat', 'brzosk', 'kamionka', 'biel'][W.h % 4] : ['biel', 'granat', 'krem', 'kamionka', 'szalwia', 'brzosk'][W.h % 6];
    let w = obok(W, 'lyzka') + miska(sz, baza) + C(100, 103, 66, baza);
    // wir i faktura
    w += blob(96, 98, 52, 46, '#fff', op(.16), 11, .1) + L('M62 112Q66 72 104 70T140 106Q130 134 102 130T78 104Q90 88 108 92', '#fff', 6, ' stroke-opacity=".35"') + L('M70 126Q100 148 136 124', CIEN, 4, ' stroke-opacity=".08"');
    if (m.platki || m.jaglana || m.kasza || m.kuskus || /ryz na|manna/.test(n)) w += ziarnka(75, wKole(100, 103, 60), [/ryz na/.test(n) ? '#fffef8' : m.kasza ? '#a8743e' : m.jaglana ? '#fbdf85' : '#f7e3b0'], 2, 3.800, 1);
    // pasy dodatków
    const mus = zMusem(W);
    let dd = dodatki(W).filter(k => k !== 'platki' && k !== 'kakao' && !(mus && (k === 'malina' || k === 'owoce')));
    if (m.twarog) dd.push('twarog');
    const ciekle = dd.filter(k => ['miod', 'dzem', 'maslorz'].includes(k)), stale = dd.filter(k => !ciekle.includes(k));
    const a0 = los(0, 6.28), ile = Math.min(stale.length, 4);
    stale.slice(0, 4).forEach((k, i) => {
      const a = a0 + i * (ile > 3 ? 1.570 : 2.100), x = 100 + Math.cos(a) * 34, y = 102 + Math.sin(a) * 34, t = a * 180 / Math.PI + 90;
      if (k === 'twarog') { for (let j = 0; j < 6; j++) w += blob(x + los(-14, 14), y + los(-10, 10), 9, 8, '#fffefa', ' stroke="#ddd3bc" stroke-width="1"'); return; }
      if (['chia', 'kokos', 'granola'].includes(k)) { w += s(k, x, y, k === 'granola' ? 1.350 : 1.400) + (k === 'granola' ? s(k, x + Math.cos(t * .0175) * 18, y + Math.sin(t * .0175) * 18, 1) : ''); return; }
      if (k === 'cynamon') { w += s('cynamon', x, y, .9, t) + kropki(100, 103, 0, 56, '#a8601f', 40); return; }
      const sk = k === 'banan' || k === 'jablko' ? 1.150 : 1.200;
      for (let j = -1; j <= 1; j++) { const aa = a + j * .42, d = 37 - Math.abs(j) * 0; w += dod(k, 100 + Math.cos(aa) * d, 102 + Math.sin(aa) * d, sk, k === 'jablko' || k === 'banan' ? aa * 180 / Math.PI + 90 : undefined); }
    });
    if (mus) w += blob(98, 100, 30, 25, '#c02552', '', 12, .18) + blob(91, 93, 12, 8, '#dd4f74', '', 9, .2);
    if (ciekle.includes('dzem')) w += blob(100, 102, 17, 15, '#a51e42') + E(95, 97, 6, 4, '#fff', op(.3));
    if (ciekle.includes('maslorz')) w += s('maslo', stale.length ? 100 : 110, 103, stale.length ? 1.400 : 2);
    if (ciekle.includes('miod')) w += L('M58 92q14 16 28 2t28 4t22 6M76 128q14-8 26 2t24-4', '#e59a12', 3.400, ' stroke-opacity=".92"');
    return w;
  };

  // ── pieczona owsianka w naczyniu ──
  const zapOwies = W => obok(W, 'lyzka') + brytfanna('#7a4a2c', 'brzosk') + blob(100, 101, 68, 48, '#8c5732', '', 14, .06) + (() => { let w = ''; for (let i = 0; i < 90; i++) w += AT(los(36, 164), los(58, 144), E(0, 0, 4, 2.600, ['#a8713f', '#6e4023', '#c08a52'][i % 3]), los(0, 180)); return w; })() + [[60, 78], [104, 72], [146, 86], [74, 120], [122, 126], [98, 100], [146, 126]].map(([x, y]) => s('banan', x + los(-6, 6), y + los(-6, 6), 1)).join('') + s('maslo', 118, 98, 1.300);

  // „z musem malinowym”: rozgniecione mrożone maliny, więc gładki różowy sos zamiast całych owoców
  const zMusem = W => /mus(em)? (malin|owoc)/.test(W.n) && !!(W.m.malina || W.m.owoce);

  // ── placki, syrniki, naleśniki, gofry ──
  const placki = W => {
    const n = W.n, m = W.m, wyt = !!m.cukinia;
    let w = obok(W, 'widelec') + talerz(wyt ? 'kamionka' : ['biel', 'granat', 'brzosk'][W.h % 3]);
    const mus = zMusem(W), owoc = dodatki(W).filter(k => ['malina', 'truskawka', 'jagoda', 'banan', 'owoce', 'jablko'].includes(k) && !(mus && (k === 'malina' || k === 'owoce')));
    const nabial = m.skyr || m.jogurt || m.twarog || m.serek;
    const sos = mus || m.malina ? '#c02552' : m.jagoda ? '#573f8e' : m.dzem ? '#a51e42' : m.miod ? '#d98a12' : nabial ? '#f3ead4' : '';
    const plama = mus ? blob(100, 101, 30, 24, '#c02552', '', 12, .16) + blob(94, 95, 12, 8, '#dd4f74', '', 9, .18) + L('M62 112q18 16 36 2t40 8', '#c02552', 7) : '';
    if (/nalesnik/.test(n)) {
      [[-16, -26, -14], [8, 2, -6], [-6, 30, 4]].forEach(([dx, dy, r]) => { w += AT(100 + dx, 100 + dy, P('M-52-6Q-20-22 40-16Q58-12 52 4Q48 18 30 18L-40 20Q-56 14-52-6Z', CIEN, op(.18) + ' transform="translate(4 7)"') + P('M-52-6Q-20-22 40-16Q58-12 52 4Q48 16 30 16L-40 18Q-56 12-52-6Z', '#eab45c') + P('M-46-8Q-18-18 36-13Q48-10 46 0L-44 4Q-50 0-46-8Z', '#f7d081') + blob(-10, -4, 12, 6, '#c8852f', op(.6)) + blob(20, -5, 9, 5, '#c8852f', op(.55)) + E(48, 2, 8, 12, '#fffaf0') + E(48, 2, 4, 7, sos || '#f7d081'), r); });
      w += (sos ? L('M52 76Q78 100 98 84T146 108', sos, 6) : '') + plama + (m.twarog ? blob(122, 74, 16, 12, '#fffdf4') + blob(118, 70, 9, 7, '#fff') : '') + owoc.slice(0, 2).map((k, i) => dod(k, 122 + i * 14, 72 + i * 6, 1.100) + dod(k, 74 - i * 8, 130 - i * 6, 1)).join('');
    } else if (/gofr/.test(n)) {
      const gofr = (x, y, r) => AT(x, y, Q(-36, -34, 80, 80, 15, CIEN, op(.2)) + Q(-40, -40, 80, 80, 15, '#c88a34') + Q(-38, -38, 76, 73, 13, '#ecb65a') + [0, 1, 2].map(i => [0, 1, 2].map(j => Q(-32 + i * 23, -32 + j * 23, 18, 18, 4.500, '#c4832f') + Q(-29 + i * 23, -29 + j * 23, 14, 14, 3, '#dda147')).join('')).join(''), r);
      w += gofr(82, 108, -14) + gofr(115, 90, 12) + (nabial ? blob(116, 88, 26, 21, '#fffcf4', '', 10, .14) + L('M104 84q10-10 22-2t2 14q-12 6-16-4', '#eee6d4', 3) : '') + [[104, 78], [130, 94], [110, 100], [60, 70], [142, 136]].map(([x, y], i) => dod(owoc[i % (owoc.length || 1)] || (m.banan ? 'banan' : 'malina'), x, y, 1.100)).join('');
    } else if (wyt) {
      [[76, 80], [124, 82], [84, 126], [130, 124]].forEach(([x, y]) => { w += E(x + 4, y + 6, 28, 25, CIEN, op(.18)) + blob(x, y, 29, 26, '#8a6e24', '', 11, .1) + blob(x, y - 1, 25, 22, '#c9a946', '', 11, .1); for (let i = 0; i < 14; i++) w += L(`M${z(x + los(-18, 16))} ${z(y + los(-16, 14))}l${z(los(-6, 6))} ${z(los(-5, 5))}`, i % 2 ? '#5f8a2c' : '#e8d478', 2.200); });
      w += blob(101, 101, 20, 16, '#fdfaf0', '', 9, .16) + s('koperek', 100, 98, 1.200) + (m.szynka ? s('szynka', 126, 112, 1) + s('szynka', 80, 70, .8) : '') + (m.ser ? s('ser', 84, 122, 1) : '');
    } else {
      const sy = /syrnik/.test(n), r = sy ? 27 : 32;
      const jeden = (x, y, rr) => E(x + 5, y + 8, rr, rr * .9, CIEN, op(.18)) + blob(x, y + 4, rr, rr * .86, sy ? '#c98a34' : '#a9631f', '', 12, .05) + blob(x, y - 2, rr, rr * .86, sy ? '#f1c463' : '#d99441', '', 12, .06) + blob(x - 1, y - 3, rr * .68, rr * .56, sy ? '#dc9a3c' : '#b9732a', '', 11, .12) + kropki(x, y - 3, 0, rr * .5, sy ? '#b97b28' : '#8f531a', 9) + L(`M${x - rr * .72} ${y - rr * .4}q${rr * .3} -${rr * .42} ${rr * .7} -${rr * .42}`, '#fbe0a0', 2.400, ' stroke-opacity=".8"');
      w += sy ? jeden(74, 82, r) + jeden(128, 80, r) + jeden(80, 130, r) + jeden(130, 126, r) : jeden(72, 120, r) + jeden(130, 118, r) + jeden(100, 74, r) + jeden(102, 102, r);
      w += (nabial ? blob(101, 100, 19, 16, '#fffcf4', '', 9, .14) : '') + (mus ? plama : sos ? L('M86 98q10 16 22 2t18 14', sos, 5.500) : '') + (sy && m.granola ? s('granola', 70, 106, 1.100) : '') + owoc.slice(0, 3).map((k, i) => dod(k, [98, 122, 78][i], [86, 108, 116][i], 1.150) + dod(k, [116, 84, 118][i], [96, 90, 136][i], .9)).join('');
    }
    return w;
  };

  // ── desery osobne ──
  const lody = W => {
    let w = obok(W, 'lyzka') + miska(['granat', 'brzosk', 'biel'][W.h % 3], '#efe8da');
    [[76, 90, '#e8809e', '#f7aabf'], [126, 88, '#9566ae', '#b58cc9'], [102, 128, '#f3e3c4', '#fdf3de']].forEach(([x, y, a, b]) => { w += C(x + 4, y + 7, 33, CIEN, op(.18)) + blob(x, y, 33, 32, a, '', 16, .06) + C(x - 3, y - 4, 24, b) + L(`M${x - 18} ${y - 2}q8-18 26-18M${x - 8} ${y + 8}q14 8 26-4`, '#fff', 3, ' stroke-opacity=".45"') + kropki(x, y, 4, 24, a, 16); });
    return w + s('granola', 104, 98, 1.100) + s('malina', 130, 112, 1.200) + s('jagoda', 72, 120, 1) + s('truskawkap', 96, 66, 1.100);
  };
  const jablka = W => {
    let w = obok(W, 'lyzka') + talerz(['biel', 'granat', 'kamionka'][W.h % 3]) + (W.m.miod ? L('M50 122q26 30 54 14t48-6', '#d98a12', 5) : '');
    [[72, 82], [128, 90], [94, 130]].forEach(([x, y]) => { w += C(x + 5, y + 8, 29, CIEN, op(.2)) + blob(x, y, 30, 29, '#a9332a', '', 12, .05) + C(x - 2, y - 2, 25, '#c9483a') + E(x - 14, y - 11, 7, 5, '#ee8a6a', op(.8)) + C(x, y, 18, '#f2d78c') + C(x, y, 15, '#fffdf6') + blob(x - 3, y - 2, 9, 8, '#fff') + s('orzech', x + los(-4, 4), y + los(-2, 4), .8) + kropki(x, y, 2, 14, '#a8601f', 10); });
    return w + s('cynamon', 138, 136, 1, -40) + s('orzech', 140, 58, .9) + s('orzech', 58, 126, .8) + (W.m.miod ? L('M60 70q14 12 26 4M112 84q14 10 30 2', '#e59a12', 3) : '');
  };
  const ananas = W => obok(W, 'widelec') + talerz(['granat', 'kamionka', 'biel'][W.h % 3]) + s('ananas', 76, 80, 2, 10) + s('ananas', 126, 100, 2, 60) + s('ananas', 82, 130, 1.800, 130) + (W.m.skyr || W.m.jogurt || W.m.twarog ? blob(122, 132, 22, 18, '#fffcf4') + L('M108 130q10-12 22-4t2 12', '#e9e0cc', 3) : '') + (W.m.maslorz ? s('maslo', 130, 66, 1.200) : '') + (W.m.miod ? L('M52 70q30 30 50 20t40 30', '#e59a12', 3.400) : '');
  const kokilki = W => {
    let w = obok(W, 'lyzka') + deska(100, 104, 176, 128, -6);
    [[70, 82, 'malina'], [134, 88, 'jagoda'], [98, 138, 'truskawkap']].forEach(([x, y, k]) => { w += C(x + 5, y + 7, 36, CIEN, op(.22)) + C(x, y, 37, '#fbf9f4') + Array.from({ length: 24 }, (_, i) => { const a = i / 24 * 6.283; return L(`M${z(x + Math.cos(a) * 31)} ${z(y + Math.sin(a) * 31)}L${z(x + Math.cos(a) * 36)} ${z(y + Math.sin(a) * 36)}`, '#d9d0bd', 2.400); }).join('') + C(x, y, 30, '#d99c3e') + blob(x, y, 27, 27, '#f8d978', '', 12, .04) + blob(x - 2, y - 3, 17, 14, '#fbe8a4') + s(k, x - 5, y - 2, 1.150) + s(k, x + 9, y + 7, .85) });
    return w;
  };

  // ── talerze obiadowe ──
  const zielen = (W, x, y, sk = 1) => (W.m.koperek ? s('koperek', x, y, sk * 1.200) : '') + (W.m.natka ? s('natka', x + 6, y + 4, sk * 1.100) : '') + (W.m.szczypior ? s('szczypior', x - 4, y - 2, sk) : '') + (W.m.sezam ? s('sezam', x, y + 8, sk) : '');
  const dodatek = W => ['ryz', 'kasza', 'bulgur', 'kuskus'].find(k => W.m[k]) || '';

  const sosDanie = W => {
    const n = W.n, m = W.m;
    const sos = /curry/.test(n) ? ['#d98a1c', '#eca936'] : /tikka/.test(n) ? ['#cf5a24', '#e57a38'] : /strogonow|smietan|kremow|musztard/.test(n) ? ['#d9a565', '#edc588'] : /dak|galbi/.test(n) ? ['#a92b14', '#cc4522'] : /glazur|teriyaki/.test(n) ? ['#8c3d14', '#b35a20'] : /slodko/.test(n) ? ['#cc4a16', '#e8701f'] : /leczo/.test(n) ? ['#c2401f', '#dc5d2c'] : ['#93301d', '#b4452a'];
    const d = dodatek(W) || (m.makaron ? 'nitki' : '');
    const paleczki_ = /dak|slodko|stir|glazur/.test(n);
    let w = obok(W, paleczki_ ? 'paleczki' : 'widelec');
    const sz = /curry|tikka|chili|leczo|gulasz/.test(n) ? ['granat', 'kamionka', 'krem', 'grafit'][W.h % 4] : ['biel', 'granat', 'brzosk', 'kamionka'][W.h % 4];
    w += talerz(sz);
    if (d) w += AT(70, 90, S[d === 'nitki' ? 'ryz' : d](), -20, 1.350) + AT(62, 118, S[d === 'nitki' ? 'ryz' : d](), 30, .9);
    const sx = d ? 122 : 100, sy = 108, rx = d ? 44 : 60, ry = d ? 50 : 54;
    if (/stir/.test(n)) w += blob(sx, sy, rx * .9, ry * .8, '#a9601f', op(.55)); else w += blob(sx + 3, sy + 4, rx, ry, CIEN, op(.15), 12, .1) + blob(sx, sy, rx, ry, sos[0], '', 12, .1) + blob(sx - 2, sy - 3, rx - 9, ry - 10, sos[1], '', 11, .14);
    const kes = m.kurczak ? 'kurczak' : m.polediw ? 'medalion' : m.wolowina || m.wolmiel ? (m.wolmiel ? 'mielone' : 'wolowina') : m.wieprz ? 'mielone' : 'kurczak';
    const warz = ['papryka', 'cukinia', 'pieczarka', 'brokul', 'marchew', 'fasola', 'ciecierzyca', 'kukurydza', 'cebulka', 'ananas', 'kiszony'].filter(k => m[k]);
    const miejsca = [[-.1, -.62], [.52, -.2], [-.5, .06], [.14, .08], [.42, .52], [-.28, .58], [.1, -.28], [-.5, -.4]];
    let i = 0; const p = () => { const [a, b] = miejsca[i++ % 8]; return [sx + a * rx + los(-4, 4), sy + b * ry + los(-4, 4)]; };
    warz.slice(0, 4).forEach(k => { const [x, y] = p(); const kk = k === 'ananas' ? 'ananask' : k; w += s(kk, x, y, .95); });
    for (let j = 0; j < 4; j++) { const [x, y] = p(); w += s(kes, x, y, kes === 'medalion' ? .9 : 1.050); }
    warz.slice(0, 2).forEach((k, j) => { w += s(k === 'ananas' ? 'ananask' : k, sx + [-16, 22][j], sy + [22, 8][j], .7); });
    if (m.smietana && /strogonow|kremow|smietan|chili/.test(n)) w += L(`M${sx - 22} ${sy - 8}q14-16 28-4t18 16`, '#fdf3da', 4, ' stroke-opacity=".85"');
    if (m.jogurt && /curry|tikka/.test(n)) w += L(`M${sx - 20} ${sy}q14-18 28-4t16 14`, '#fdf3da', 4.500);
    if (m.ser && /leczo/.test(n)) w += s('ser', sx, sy - 8, 1.400);
    if (/stir/.test(n)) ['brokul', 'brokul', 'marchew', 'papryka'].forEach((k, j) => { if (m[k]) w += s(k, sx + [-30, 26, 20, -8][j], sy + [-8, 24, -30, 34][j], .95); });
    w += zielen(W, sx + 4, sy - 6, 1) + (m.chili ? s('chili', sx - 14, sy + 14, 1) : '') + (m.sezam ? s('sezam', sx + 8, sy + 6, 1.200) : '');
    return w;
  };

  const ryba = W => {
    const n = W.n, m = W.m, palu = !!m.paluszek;
    let w = obok(W, 'widelec') + talerz(['biel', 'granat', 'kamionka'][W.h % 3]);
    // skrobia u góry po lewej, warzywa po prawej, ryba z przodu
    if (m.frytka) { for (let i = 0; i < 17; i++) w += s('frytka', 70 + los(-20, 20), 72 + los(-17, 17), 1, los(-75, 75)); }
    else if (dodatek(W)) w += s(dodatek(W), 74, 76, 1.300, -20);
    else if (m.ziemniak) w += s('ziemniak', 58, 82, 1.150) + s('ziemniak', 84, 62, 1.150) + s('ziemniak', 82, 92, 1.050);
    const zz = (k, x, y, sk) => s(k, x, y, sk);
    const warz = [];
    if (m.salata) warz.push('salata'); if (m.brokul) warz.push('brokul'); if (m.cukinia) warz.push('cukinia'); if (m.pomidor) warz.push('pomidorplaster'); if (m.pomidorek) warz.push('pomidorek'); if (m.kiszony) warz.push('kiszony'); if (m.szpinak) warz.push('szpinak');
    warz.slice(0, 4).forEach((k, i) => { const [x, y] = [[134, 70], [150, 100], [122, 58], [142, 128]][i]; w += zz(k, x, y, k === 'salata' ? 1.200 : 1.050) + (k !== 'salata' ? zz(k, x + los(-14, 6), y + los(8, 18), .9) : ''); });
    if (m.marchew && (/surowk/.test(n) || !m.salata)) { const [x, y] = m.salata ? [150, 112] : [134, 76]; w += s('wiorka', x, y, 1.600) + s('wiorka', x + 6, y + 14, 1.200); }
    if (m.passata) w += blob(96, 122, 62, 36, '#b93a1f', '', 12, .1) + blob(94, 119, 50, 27, '#d4532c', '', 11, .14);
    if (palu) w += s('paluszek', 78, 114, 1.100, -22) + s('paluszek', 96, 132, 1.100, -16) + s('paluszek', 112, 150, 1, -10);
    else { w += AT(94, 124, S[m.losos ? 'losos' : 'dorsz'](), -16, 1.450); if (/teriyaki/.test(n)) w += blob(92, 122, 34, 17, '#8c3a10', op(.6)) + L('M62 130q22-16 56-20', '#f6b05c', 2.400, ' stroke-opacity=".8"') + s('sezam', 94, 120, 1.700); }
    if (m.cytryna) w += s('cytryna', 148, 132, 1.150, -40); else if (m.limonka) w += s('limonka', 148, 132, 1.150, -40);
    if (m.feta) w += s('feta', 116, 100, .9);
    if (m.jogurt && !m.cytryna) w += s('koperek', 138, 130, 1);
    w += zielen(W, 90, 114, 1);
    return w;
  };

  const mieso = W => {
    const n = W.n, m = W.m;
    let w = obok(W, 'widelec') + talerz(['biel', 'granat', 'kamionka', 'brzosk'][W.h % 4]);
    if (m.frytka) { for (let i = 0; i < 18; i++) w += s('frytka', 126 + los(-18, 20), 74 + los(-18, 18), 1, los(-75, 75)); }
    else if (m.batat) { [[118, 62, -30], [136, 74, 10], [146, 94, 45], [120, 82, -8], [128, 100, 25]].forEach(([x, y, r]) => w += s('batat', x, y, 1.150, r)); }
    else if (m.ziemniak) w += /puree|kotlecik/.test(n) ? s('puree', 128, 78, 1.250, -15) : s('ziemniak', 122, 66, 1.200) + s('ziemniak', 146, 84, 1.200) + s('ziemniak', 122, 92, 1.100);
    else if (dodatek(W)) w += s(dodatek(W), 126, 80, 1.450, 20);
    if (/mizeri/.test(n)) { w += blob(124, 130, 36, 30, '#f8f5e8'); for (let i = 0; i < 9; i++) w += s('ogorek', 124 + los(-22, 20), 130 + los(-18, 16), .85); w += s('koperek', 124, 126, 1); }
    else {
      const warz = [/surowk/.test(n) && m.marchew ? 'wiorka' : '', 'brokul', 'salata', 'cukinia', 'papryka', 'pomidorplaster', 'ogorek', 'cebula', 'kiszony', 'pieczarka'].filter(k => k && (k === 'wiorka' || m[k === 'pomidorplaster' ? 'pomidor' : k]));
      warz.slice(0, 4).forEach((k, i) => { const [x, y] = [[112, 138], [142, 120], [88, 144], [146, 98]][i]; w += s(k, x, y, k === 'salata' ? 1.300 : k === 'wiorka' ? 1.600 : 1.100) + (['salata', 'brokul'].includes(k) ? '' : s(k, x + los(-12, 12), y + los(-12, 4), .9)); });
    }
    const wSosie = !!m.passata && /pulpet|klops/.test(n);
    if (wSosie) { w += blob(83, 104, 48, 54, CIEN, op(.15), 12, .1) + blob(80, 101, 48, 54, '#a92f18', '', 12, .1) + blob(78, 98, 39, 44, '#cf4426', '', 11, .14); if (m.marchew) w += [[50, 98], [104, 74], [92, 138], [58, 130]].map(([x, y]) => s('marchew', x, y, .65)).join(''); }
    if (m.polediw) { w += blob(80, 110, 48, 50, '#c28c3e', '', 12, .1) + blob(78, 108, 40, 42, '#d9a85a') + [[68, 82], [62, 108], [76, 132], [96, 100]].map(([x, y]) => s('medalion', x, y, 1.100)).join('') + (m.pieczarka ? s('pieczarka', 96, 126, .9) + s('pieczarka', 90, 74, .9) : ''); }
    else if (/pulpet|klops/.test(n)) w += [[68, 84], [76, 116], [100, 100]].map(([x, y]) => s('pulpet', x, y, 1.200)).join('');
    else if (/kotlet|kotlec/.test(n)) w += s('kotlet', 74, 84, 1.200, -20) + s('kotlet', 80, 124, 1.150, 25);
    else if (m.kurczak) { if (/gyros/.test(n)) for (let i = 0; i < 14; i++) w += s('kurczak', 76 + los(-22, 24), 104 + los(-32, 32), .85); else w += [[68, 78], [82, 98], [62, 108], [92, 126], [68, 134], [96, 76]].map(([x, y]) => s('kurczak', x, y, 1.150)).join(''); }
    else w += s('kotlet', 76, 106, 1.300);
    if (m.feta) w += s('feta', 98, 120, 1);
    if (m.jogurt && /gyros/.test(n)) w += L('M50 92q18-16 30 6t30 8', '#fdfaf0', 5);
    if (m.cytryna && !m.frytka) w += s('cytryna', 140, 140, 1, -40);
    return w + zielen(W, 78, 100, 1) + (m.musztarda ? L('M60 90l40 30', '#d9a520', 3) : '');
  };

  const golabki = W => {
    let w = obok(W, 'widelec') + brytfanna('#b4361f', ['granat', 'krem'][W.h % 2]) + blob(100, 101, 66, 46, '#cc4a2a', '', 14, .08);
    [[62, 80, -18], [110, 76, 10], [150, 92, -70], [76, 122, 16], [128, 122, -12]].forEach(([x, y, r]) => { w += AT(x, y, E(4, 7, 27, 19, CIEN, op(.22)) + blob(0, 0, 28, 20, '#a9bd66', '', 12, .05) + blob(-1, -2, 24, 16, '#c6d684', '', 11, .08) + L('M-22 0Q0-7 22-1M-12-3q4-8 12-10M-2-3q6 6 14 8M8-3q4-8 10-9M-14-1q2 8 8 12', '#eef2c4', 1.800) + L('M-24 6Q0 18 22 7', '#84994a', 2), r); });
    return w + L('M54 98q22 14 42-2t50 14', '#e0663c', 5) + (W.m.smietana ? L('M70 100q16-10 30 2t30-2', '#fbe9d8', 4) : '') + zielen(W, 102, 100, 1);
  };

  // ── makarony ──
  const nitki = (x, y, rx, ry, k1, k2, k3, ile, gr) => {
    let w = blob(x + 3, y + 5, rx, ry, CIEN, op(.15), 12, .1) + blob(x, y, rx, ry, k1, '', 12, .1);
    for (let i = 0; i < ile; i++) { const a = R() * 6.28, m = Math.sqrt(R()) * .62, cx = x + Math.cos(a) * m * rx, cy = y + Math.sin(a) * m * ry, r = los(.24, .42) * rx, b = R() * 6.28, e = b + los(1.800, 3.800);
      const d = `M${z(cx + Math.cos(b) * r)} ${z(cy + Math.sin(b) * r * .8)}A${z(r)} ${z(r * .8)} 0 ${e - b > 3.141 ? 1 : 0} 1 ${z(cx + Math.cos(e) * r)} ${z(cy + Math.sin(e) * r * .8)}`;
      w += L(d, CIEN, gr, ' stroke-opacity=".14" transform="translate(1 2)"') + L(d, [k2, k3, k2][i % 3], gr); }
    return w;
  };
  const makaron = W => {
    const n = W.n, m = W.m, ryzowy = !!m.makryz;
    let w = obok(W, ryzowy ? 'paleczki' : 'widelec');
    const sz = ['biel', 'granat', 'kamionka', 'brzosk', 'grafit'][W.h % 5];
    w += talerz(sz);
    const smiet = /smietan|kremow/.test(n), pesto = !!m.pesto;
    const [k1, k2, k3] = ryzowy ? ['#e8cf9c', '#fbeac2', '#f3dcaa'] : pesto ? ['#b9b848', '#e3d670', '#98b03c'] : ['#e3ae42', '#f9d878', '#eec157'];
    const rurki = /kurczak|zapiek/.test(n) && !/spaghetti|klopsik/.test(n) && !ryzowy;
    w += rurki ? blob(100, 102, 56, 52, smiet ? '#f3e3bd' : '#e9c06a') : nitki(100, 102, 58, 54, k1, k2, k3, 46, ryzowy ? 4.500 : 3.600);
    if (rurki) w += s('makrurki', 82, 82, 1.150) + s('makrurki', 122, 92, 1.150, 60) + s('makrurki', 88, 124, 1.150, 140) + s('makrurki', 120, 128, 1, 210) + s('makrurki', 104, 72, 1, 20) + s('makrurki', 68, 104, 1, 100) + s('makrurki', 136, 112, 1, 300) + s('makrurki', 102, 104, 1, 170) + (pesto ? blob(100, 104, 30, 26, '#5f8a2c', op(.5)) : '');
    if (smiet) w += blob(100, 100, 42, 38, '#fdf4dc', op(.6), 11, .18);
    if (/bolognese|klopsik|sosem|parmez/.test(n) && m.passata) w += blob(102, 100, 37, 33, '#a8311a', '', 12, .2) + blob(100, 97, 28, 24, '#c9472a', '', 11, .2);
    else if (m.passata) w += blob(102, 100, 32, 28, '#c9472a', op(.9), 11, .25);
    if (/klopsik/.test(n)) w += [[84, 88], [118, 92], [100, 118], [106, 76]].map(([x, y]) => s('pulpet', x, y, 1.050)).join('');
    else if (m.wieprz || m.wolmiel) w += [[88, 88], [114, 96], [96, 114], [112, 80]].map(([x, y]) => s('mielone', x, y, .9)).join('');
    if (m.kurczak) w += [[78, 92], [116, 80], [122, 118], [92, 124]].map(([x, y]) => s('kurczak', x, y, ryzowy ? .9 : 1.050)).join('');
    const warz = ['szpinak', 'pieczarka', 'cukinia', 'pomidorek', 'marchew', 'ogorek', 'papryka', 'brokul'].filter(k => m[k] && !(k === 'marchew' && m.passata));
    warz.slice(0, 3).forEach((k, i) => { [[100, 70], [70, 116], [132, 100]].forEach(([x, y], j) => { if (j === i || j === (i + 1) % 3) w += s(k === 'marchew' && ryzowy ? 'wiorka' : k, x + los(-9, 9) + i * 5, y + los(-9, 9) + i * 7, .9); }); });
    if (m.jajko && ryzowy) w += s('jajecznica', 98, 108, .8);
    if (m.orzeszki) w += rozsyp('orzeszki', 4, 40, 34, 100, 100, .75);
    if (m.limonka) w += s('limonka', 146, 140, 1.200, -40);
    if (m.chili) w += s('chili', 92, 94, .9);
    if (m.parmezan || m.ser) w += s('parmezan', 98, 96, 1.300);
    if (pesto) w += s('bazylia', 100, 98, 1.100);
    return w + zielen(W, 104, 106, 1);
  };

  const s0 = (k, pkty, sk) => pkty.map(([x, y]) => s(k, x, y, sk)).join('');
  const zapiekanka = W => {
    const n = W.n, m = W.m, ziem = /ziemniacz/.test(n), las = /lasagne/.test(n);
    let w = obok(W, 'widelec') + brytfanna(las ? '#a8341e' : ziem ? '#c98a2c' : '#b9472a', ['granat', 'brzosk', 'krem', 'grafit'][W.h % 4]);
    if (ziem) {
      w += blob(100, 101, 69, 49, '#c4791f', '', 14, .05);
      // plastry ziemniaków ułożone dachówkowo
      [68, 94, 120].forEach((y, r) => { for (let c = 0; c < 6; c++) { const x = 48 + c * 21 + (r % 2) * 5 + los(-3, 3); w += AT(x, y + los(-4, 4) + 4, E(3, 4, 14, 19, CIEN, op(.2)) + blob(0, 0, 14.500, 19.500, '#c8861f', '', 9, .07) + blob(-1, -1, 12, 17, '#f6cf63', '', 9, .08) + blob(-2, -3, 7, 10, '#fbe292', '', 8, .14) + L('M-9 7q5 9 13 6', '#d99a2e', 2.400), los(14, 30)); } });
      w += s0('mielone', [[58, 82], [118, 74], [92, 116], [150, 112]], .75);
      for (let i = 0; i < 11; i++) w += blob(los(48, 152), los(64, 138), los(7, 15), los(4, 9), i % 3 ? '#fcc93e' : '#fde07e', op(.92), 9, .35);
      for (let i = 0; i < 16; i++) w += blob(los(48, 152), los(64, 138), los(2, 5), los(1.500, 3.500), i % 2 ? '#b5651a' : '#d8871f', op(.85), 7, .35);
    }
    else if (las) { w += blob(100, 101, 69, 49, '#b83a20', '', 14, .05) + Q(34, 55, 132, 92, 16, '#d98a24') + Q(37, 57, 126, 86, 14, '#f8cf52');
      for (let i = 0; i < 16; i++) w += blob(los(50, 150), los(68, 132), los(7, 14), los(5, 9), i % 3 ? '#fde186' : '#e9a52e', op(.9));
      for (let i = 0; i < 9; i++) w += blob(los(48, 152), los(66, 134), los(2.500, 6), los(2, 4), '#b9691c', op(.85));
      w += L('M79 57V143M121 57V143M37 100H163', '#a8431c', 3);
      w += AT(118, 108, Q(-20, -12, 52, 46, 7, CIEN, op(.25)) + ['#c9781e', '#f6e0a0', '#b23418', '#f6e0a0', '#8c3a22', '#f6e0a0'].map((k, i) => Q(-25, 8 + i * 4.500, 50, 5.500, 2, k)).join('') + Q(-25, -22, 50, 34, 8, '#f8cf52') + blob(-8, -8, 11, 8, '#e9a52e') + blob(9, 1, 9, 6, '#b9691c', op(.8)) + blob(6, -12, 8, 5, '#fde186'), -9); }
    else { w += blob(100, 101, 68, 48, '#c9512c', '', 14, .06); [[56, 74], [94, 70], [134, 78], [62, 116], [100, 108], [142, 116], [86, 134], [122, 136]].forEach(([x, y]) => w += s('makrurki', x, y, .85)); ['cukinia', 'pieczarka', 'papryka'].filter(k => m[k]).forEach((k, i) => w += s(k, 66 + i * 36, 96 + (i % 2) * 24, .9) + s(k, 130 - i * 30, 70 + i * 6, .75));
      const zMiesem = m.wieprz || m.wolmiel; if (zMiesem) w += s0('mielone', [[76, 84], [118, 90], [62, 100], [140, 98], [86, 116], [120, 122]], .9);
      for (let i = 0; i < 8; i++) w += blob(los(46, 154), los(66, 136), los(9, 15), los(6, 10), i % 3 ? '#fbc844' : '#fddc7a', op(.93)); for (let i = 0; i < 6; i++) w += blob(los(50, 150), los(68, 134), los(3, 6), los(2, 4), '#c97c1e'); if (zMiesem) w += s0('mielone', [[72, 96], [122, 76], [110, 116], [146, 118]], .75); }
    return w + zielen(W, 98, 100, 1.200);
  };

  // ── zupy ──
  const zupa = W => {
    const n = W.n, m = W.m;
    const c = [[/pomidor/, '#cf3f26'], [/papryk/, '#df5c20'], [/ogork/, '#c3bd68'], [/dyni/, '#ee9520'], [/brokul/, '#6ea03a'], [/kalafior/, '#efdda2'], [/szczaw/, '#a3ae48'], [/rosol/, '#eebc3c'], [/zurek/, '#e3d29e'], [/barszcz/, '#eee0b6'], [/soczewic/, '#e28a2a'], [/meksyk/, '#b0381e'], [/cebul/, '#b8741f'], [/gulasz/, '#9e3a1c'], [/serow/, '#eec860'], [/gnocchi|kremow/, '#efd488'], [/zacierk/, '#eac35a']].find(([re]) => re.test(n));
    const kol = c ? c[1] : '#e2b350', krem_ = /krem |krem z/.test(n);
    const sz = /zurek|barszcz|cebul/.test(n) ? ['kamionka', 'krem', 'granat'][W.h % 3] : ['biel', 'granat', 'kamionka', 'brzosk', 'krem', 'szalwia'][W.h % 6];
    let w = obok(W, 'lyzka');
    if (m.chleb) { const kr = (x, y, r) => AT(x, y, Q(-21, -20, 46, 50, 14, CIEN, op(.22)) + P('M-24-10Q-28-28 0-27Q28-28 24-10L22 20Q0 26-22 20Z', '#9a6328') + P('M-19-10Q-22-22 0-21Q22-22 19-10L17 16Q0 21-17 16Z', '#e3bb7c') + kropki(0, -1, 0, 15, '#c4965a', 14), r); w += kr(W.h % 2 ? 188 : 12, 176, W.h % 2 ? -24 : 24) + kr(W.h % 2 ? 214 : -14, 160, W.h % 2 ? 8 : -8); }
    w += miska(sz, kol, 82, W.h % 3 === 0) + C(100, 103, 66, kol) + blob(100, 103, 54, 52, '#fff', op(.08), 12, .1) + L('M44 92A58 58 0 0 1 88 46', '#fff', 5, ' stroke-opacity=".22"');
    if (/zurek|barszcz|rosol|zacierk/.test(n)) for (let i = 0; i < 26; i++) w += C(los(52, 148), los(56, 150), los(1, 2.600), '#f8e08a', op(.7));
    let i = 0; const a0 = R() * 6.28;
    const pt = (r = 34) => { const a = a0 + i++ * 2.400; return [100 + Math.cos(a) * r * los(.7, 1.150), 102 + Math.sin(a) * r * los(.7, 1.150)]; };
    const daj = (k, ile, sk = 1, r) => { for (let j = 0; j < ile; j++) { const [x, y] = pt(r); w += s(k, x, y, sk * 1.250); } };
    if (m.soczewica) w += ziarnka(70, wKole(100, 102, 56), ['#f7a93e', '#f08a24', '#fbc05c'], 1, 4.200, 1);
    if (krem_) {
      if (m.smietana || m.jogurt) w += L('M70 108Q68 78 100 76T130 102Q124 124 102 122T88 102Q98 90 112 100', '#fdf2d6', 5, ' stroke-opacity=".8"');
      if (m.brokul) daj('brokul', 1, 1); else if (m.kalafior) daj('kalafior', 2, .9);
      if (m.chleb) daj('grzanka', 2, .9); if (m.kurczak) daj('kurczak', 2, .8); if (m.pestki) { w += s('pestki', 104, 98, 1.400); } if (m.parmezan) w += s('parmezan', 116, 118, 1);
    } else {
      if (/cebul/.test(n)) { w += [[84, 88, -15], [118, 108, 20]].map(([x, y, r]) => AT(x, y, Q(-25, -19, 54, 46, 14, CIEN, op(.2)) + Q(-28, -23, 54, 46, 14, '#c98a36') + blob(-1, 0, 23, 19, '#f7c74a') + blob(6, 4, 9, 7, '#d98a22') + blob(-10, -6, 7, 5, '#fbdf7c'), r)).join(''); daj('cebulka', 6, .9, 48); if (m.wolowina) daj('wolowina', 2, .7, 48); }
      if (m.nitki || /zacierk/.test(n)) { if (/zacierk/.test(n)) for (let j = 0; j < 22; j++) w += blob(los(52, 148), los(56, 148), los(3, 6), los(2.500, 4.500), '#fbe9a8'); else w += nitki(96, 106, 40, 34, '#e9bd4a', '#fbe08c', '#f4d070', 24, 3).replace(/^<path[^>]*\/><path[^>]*\/>/, ''); }
      if (m.ryz) for (let j = 0; j < 40; j++) w += AT(100 + los(-48, 48), 102 + los(-46, 46), E(0, 0, 3.400, 1.800, '#fff7e4'), los(0, 180));
      if (m.gnocchi) w += s('gnocchi', 92, 96, 1.200);
      if (m.kielbasa) daj('kielbasa', 4, 1);
      if (/pulpec/.test(n)) daj('pulpet', 4, .95);
      else if (m.wieprz) daj('mielone', 3, .8);
      if (m.wolowina && !/cebul/.test(n)) daj('wolowina', 4, .95);
      if (m.kurczak && !/pomidorow|ogork|zurek|barszcz|szczaw/.test(n) || /rosol/.test(n)) daj('kurczak', 3, .85);
      else if (m.kurczak) daj('kurczak', 2, .75);
      if (m.ziemniak) daj('ziemniak', 3, .65);
      if (m.kiszony) daj('kiszony', 3, .7); if (m.szczaw) daj('szpinak', 4, .75); if (m.szpinak) daj('szpinak', 3, .75); if (m.fasola) daj('fasola', 2, .85); if (m.kukurydza) daj('kukurydza', 2, .85);
      if (m.papryka) daj('papryka', 2, .75); if (m.marchew && !/meksyk|cebul|serow/.test(n)) daj('marchew', 3, .75); if (m.por && !/pomidorow|rosol/.test(n)) daj('por', 2, .8);
      if (m.cytryna) w += s('cytryna', 128, 70, .9, 40);
      if (/jajk/.test(n)) w += s('jajko', 76, 88, 1.350, -30) + s('jajko', 126, 114, 1.350, 40);   // na wierzchu, żeby nie ginęło pod kiełbasą
    }
    if (m.smietana && !krem_ && /pomidor|meksyk|ogork|szczaw/.test(n)) w += L('M82 104q10-14 24-6t4 14', '#fdeecb', 5, ' stroke-opacity=".75"');
    if (m.chili) daj('chili', 1, .8, 24);
    w += zielen(W, 100, 100, 1.100);
    if (/chrzan/.test(W.skl)) w += miseczka(W.h % 2 ? 6 : 194, 26, 22, '#fdfbf2', blob(W.h % 2 ? 6 : 194, 27, 11, 10, '#f3efdd'));
    return w;
  };

  // ── sałatki i miski z dodatkami (układ w wycinkach) ──
  const salatka = W => {
    const n = W.n, m = W.m, bowl = /bowl|miska z/.test(n);
    let w = obok(W, bowl && m.ryz ? 'paleczki' : 'widelec');
    const sz = ['biel', 'granat', 'kamionka', 'brzosk', 'szalwia', 'krem'][W.h % 6];
    w += miska(sz, sz === 'granat' ? '#f3ede0' : '#ece5d4');
    const baza = m.ryz ? 'ryz' : m.kasza ? 'kasza' : m.bulgur ? 'bulgur' : m.kuskus ? 'kuskus' : m.makaron ? 'makrurki' : '';
    if (bowl && baza) { w += C(100, 103, 66, m.kasza ? '#b98c58' : m.ryz ? '#f8f4e6' : '#eecb70'); w += ziarnka(150, wKole(100, 103, 63), m.kasza ? ['#c99a60', '#ad7c46'] : m.ryz ? ['#fffef9'] : ['#f9de8c'], 2.800, 4, 1); }
    else {
      if (m.salata) { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; w += s('salata', 100 + Math.cos(a) * 40, 103 + Math.sin(a) * 40, 1.250); } if (baza === 'makrurki') w += s(baza, 82, 88, 1.200) + s(baza, 120, 118, 1.200, 90); else if (baza) w += s(baza, 82, 88, 1.250) + s(baza, 120, 118, 1.150); }
      else if (baza === 'makrurki') for (let i = 0; i < 15; i++) { const a = i * 2.400, d = Math.sqrt((i + .5) / 15) * 50; w += s(baza, 100 + Math.cos(a) * d, 103 + Math.sin(a) * d, .95); }
      else if (baza) { const k = m.ryz ? ['#fffef9', '#f7f3e4'] : m.kasza ? ['#c99a60', '#a9763f'] : m.bulgur ? ['#e3ad5e', '#c98f40'] : ['#f9de8c', '#eec45c']; w += blob(100, 103, 64, 64, m.ryz ? '#ece6d2' : k[1], '', 16, .04) + ziarnka(170, wKole(100, 103, 61), k, 2.600, 4.200, 1); }
      else { const k = m.ciecierzyca ? 'ciecierzyca' : 'ogorek'; for (let i = 0; i < 12; i++) { const a = i * 2.400, d = Math.sqrt((i + .5) / 12) * 52; w += s(i % 3 === 2 ? (m.ogorek ? 'ogorek' : m.kiszony ? 'kiszony' : k) : k, 100 + Math.cos(a) * d, 103 + Math.sin(a) * d, i % 3 === 2 ? .9 : 1.200); } if (m.natka) w += rozsyp('natka', 7, 52, 52, 100, 103, 1.100); }
    }
    const bialka = [['kurczak', 'kurczak'], ['losos', 'losos'], ['tunczyk', 'tunczyk'], ['jajko', 'jajko'], ['szynka', 'szynka'], ['serek', 'serek']].filter(([k]) => m[k]).map(([, v]) => v);
    const warz = ['awokado', 'pomidorek', 'pomidor', 'ogorek', 'kiszony', 'papryka', 'kukurydza', 'fasola', 'ciecierzyca', 'cebula', 'feta', 'ser', 'rzodkiewka'].filter(k => m[k]);
    const lista = [...bialka.slice(0, 2), ...warz].slice(0, 6);
    const a0 = R() * 6.28;
    lista.forEach((k, i) => {
      const a = a0 + i / lista.length * 6.283, x = 100 + Math.cos(a) * 39, y = 103 + Math.sin(a) * 39, kk = k === 'pomidor' ? 'pomidorplaster' : k;
      if (kk === 'serek') { for (let j = 0; j < 9; j++) w += blob(x + los(-13, 13), y + los(-11, 11), 7, 6, '#fffefa', ' stroke="#d9d0ba" stroke-width=".8"'); }
      else if (kk === 'losos') w += [[-9, -8], [9, -2], [-4, 11]].map(([dx, dy]) => AT(x + dx, y + dy, Q(-8, -6, 19, 19, 4, CIEN, op(.2)) + Q(-10, -10, 19, 19, 4, '#ee744c') + L('M-7-6L6 4M-8 0L2 8', '#fbb99a', 2), los(-30, 30))).join('');
      else if (kk === 'awokado') w += s(kk, x, y, 1.100, a * 180 / Math.PI + 90);
      else if (kk === 'jajko') w += s(kk, x - 8, y - 4, 1.200, -20) + s(kk, x + 10, y + 8, 1.200, 30);
      else if (kk === 'kurczak') w += s(kk, x - 9, y - 6, 1.100) + s(kk, x + 9, y + 2, 1.100) + s(kk, x - 3, y + 13, .9);
      else if (['kukurydza', 'fasola', 'ciecierzyca', 'feta', 'ser'].includes(kk)) w += s(kk, x - 5, y - 4, 1.150) + s(kk, x + 8, y + 7, .9);
      else w += s(kk, x - 9, y - 4, 1) + s(kk, x + 9, y - 1, .95) + s(kk, x, y + 11, .9);
    });
    const srodek = bialka[0] === 'jajko' ? m.tunczyk && 'tunczyk' : bialka[0] === 'serek' ? m.szczypior && 'szczypior' : bialka[0];
    if (srodek) w += s(srodek, 100, 103, .95);
    if (m.skyr && /tzatziki|sos/.test(n)) w += blob(100, 103, 20, 18, '#fbf8ee') + (m.koperek ? s('koperek', 100, 101, .9) : '');
    if (m.cytryna) w += s('cytryna', 140, 66, .9, 40); else if (m.limonka) w += s('limonka', 140, 66, .9, 40);
    if (m.sezam) w += s('sezam', 96, 92, 1.800);
    return w + zielen(W, 108, 96, 1);
  };

  // ── serek, twarożek, jajka faszerowane ──
  const chrupki = (x, y, r = 0, sk = 1) => AT(x, y, Q(-24, -14, 54, 36, 6, CIEN, op(.22)) + Q(-28, -18, 54, 36, 6, '#d29a4c') + Q(-26, -16, 50, 30, 5, '#e8b86a') + [[-19, -9], [-6, -3], [9, -10], [18, 4], [-15, 6], [2, 8], [-2, -11]].map(([a, b]) => C(a, b, 2.200, '#a86e2c') + C(a + 5, b + 3, 1.200, '#f7dca0')).join(''), r, sk);
  const kromka = (x, y, r = 0, sk = 1, zytni = true) => AT(x, y, P('M-30-12Q-36-36 0-34Q36-36 30-12L27 28Q0 36-27 28Z', CIEN, op(.22) + ' transform="translate(4 7)"') + P('M-30-12Q-36-36 0-34Q36-36 30-12L27 28Q0 36-27 28Z', zytni ? '#7c4d22' : '#a96a2a') + P('M-25-12Q-30-30 0-29Q30-30 25-12L22 24Q0 30-22 24Z', zytni ? '#c99a62' : '#efca86') + kropki(0, -1, 0, 20, zytni ? '#a47640' : '#cf9f58', 22) + (zytni ? [[-12, -14], [10, -18], [14, 10], [-14, 14]].map(([a, b]) => AT(a, b, E(0, 0, 3, 1.500, '#8a5a2a'), los(0, 180))).join('') : ''), r, sk);
  const serek = W => {
    const m = W.m, n = W.n;
    let w = obok(W, m.chrupkie || m.chleb ? 'noz' : 'lyzka') + deska(100, 108, 186, 130, W.h % 2 ? -7 : 6);
    const lew = W.h % 2 ? 1 : -1, X = v => 100 + lew * v;
    if (m.chrupkie) w += chrupki(X(48), 74, lew * 12, 1.100) + chrupki(X(56), 122, lew * -8, 1.100);
    else if (m.chleb) w += kromka(X(52), 82, lew * 16, 1.050) + kromka(X(48), 134, lew * -10, 1);
    if (m.szynka) w += s('szynka', X(46), 78, 1.350) + s('szynka', X(54), 128, 1.250);
    w += G(`translate(${X(-32)} 98) scale(.7) translate(-100 -100)`, miska(['granat', 'biel', 'brzosk'][W.h % 3], '#f6f1e4') + (() => { let t = C(100, 103, 66, '#fbf8ee'); for (let i = 0; i < 44; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * 56; t += blob(100 + Math.cos(a) * d, 103 + Math.sin(a) * d, los(7, 11), los(6, 9), '#fffefa', ' stroke="#ddd4bd" stroke-width="1"', 7, .16); } return t; })() + (m.szczypior ? rozsyp('szczypior', 3, 34, 30, 100, 100, 1.300) : '') + (m.rzodkiewka ? s('rzodkiewka', 74, 80, 1.400) + s('rzodkiewka', 128, 112, 1.400) : '') + (m.awokado ? s('awokado', 80, 122, 1.300) : '') + (m.jajko ? s('jajko', 122, 78, 1.500, 30) : ''));
    const lu = ['ogorek', 'pomidorek', 'rzodkiewka', 'pomidor'].filter(k => m[k]);
    lu.slice(0, 3).forEach((k, i) => { w += s(k === 'pomidor' ? 'pomidorplaster' : k, X(-6 + i * 22), 156 - i * 2, 1) + s(k === 'pomidor' ? 'pomidorplaster' : k, X(4 + i * 22), 42 + i * 3, .85); });
    if (m.orzech) w += s('orzech', X(-46), 160, 1.200) + s('orzech', X(-68), 150, 1.100) + s('orzech', X(14), 62, 1);
    return w;
  };
  const faszerowane = W => {
    let w = obok(W, 'widelec') + talerz(['granat', 'brzosk', 'kamionka'][W.h % 3]);
    w += chrupki(124, 120, -24, 1.050) + chrupki(138, 92, 28, .95);
    [[68, 76, -20], [106, 62, 15], [62, 118, 8], [92, 138, -35]].forEach(([x, y, r]) => { w += AT(x, y, E(4, 7, 18, 23, CIEN, op(.2)) + E(0, 0, 18, 24, '#fffdf5') + E(0, 0, 15, 20.500, '#f7f1e2') + blob(0, 2, 10.500, 11.500, '#f2bd3a', '', 9, .14) + L('M-6 4q6-10 10-3t-4 6', '#fbd972', 3.200), r) + s('szczypior', x, y, .55); });
    w += s('ogorek', 112, 98, 1.100) + s('ogorek', 100, 108, 1) + s('pomidorek', 136, 142, 1.100) + s('pomidorek', 150, 70, 1) + (W.m.szynka ? s('szynka', 98, 96, 1) : '');
    return w;
  };

  // ── pieczywo ──
  const bagietka = W => {
    const m = W.m;
    let w = obok(W, 'noz') + deska(100, 106, 196, 138, -8);
    const jedna = (x, y, r) => AT(x, y, Q(-82, -20, 172, 54, 27, CIEN, op(.22)) + Q(-86, -27, 172, 54, 27, '#a86624') + Q(-83, -25, 166, 46, 23, '#d99a46') + Q(-78, -20, 156, 36, 18, '#f4d596') + (m.passata || /ketchup|passata/.test(W.skl) ? Q(-74, -16, 148, 28, 14, '#c9442a') : '') + Array.from({ length: 9 }, (_, i) => blob(-66 + i * 16.500, los(-5, 5), 13, 12, i % 2 ? '#fbc63e' : '#fdd766', op(.94))).join('') + Array.from({ length: 5 }, (_, i) => s(m.kurczak ? 'kurczak' : 'mielone', -58 + i * 29, los(-6, 6), .7)).join('') + (m.pieczarka ? [-42, -12, 18, 48].map(v => s('pieczarka', v, los(-8, 8), .7)).join('') : '') + (m.papryka ? [-28, 4, 36].map(v => s('papryka', v, los(-8, 8), .7)).join('') : '') + (m.kukurydza ? [-48, 30, 60].map(v => s('kukurydza', v, los(-7, 7), .7)).join('') : '') + (/ketchup/.test(W.skl) || m.jogurt || m.skyr || m.smietana ? L('M-70 4l14-16 14 20 14-20 14 20 14-20 14 20 14-20 14 20 14-20 10 14', m.jogurt || m.skyr || m.smietana ? '#fdf6e4' : '#c22a1c', 3.600) : '') + (m.szczypior ? [-44, 0, 44].map(v => s('szczypior', v, 0, .8)).join('') : ''), r);
    return w + jedna(98, 76, -12) + jedna(104, 138, -5);
  };
  const tosty = W => {
    const n = W.n, m = W.m, chr = !!m.chrupkie, lew = W.h % 2 ? 1 : -1, X = v => 100 + lew * v;
    let w = obok(W, /francusk/.test(n) ? 'widelec' : 'noz');
    w += W.h % 3 === 0 && !/francusk/.test(n) ? deska(100, 106, 190, 134, lew * -6) : talerz(['biel', 'granat', 'kamionka', 'brzosk'][(W.h >> 2) % 4], 86);
    if (/francusk/.test(n)) {
      w += kromka(78, 84, -22, 1.200, false) + kromka(122, 94, 14, 1.200, false) + kromka(94, 124, -4, 1.200, false) + [[78, 80], [124, 92], [92, 122]].map(([x, y]) => blob(x, y, 15, 12, '#c97f26', op(.55)) + blob(x + 8, y + 8, 6, 5, '#a9601a', op(.6))).join('') + blob(102, 106, 17, 14, '#fffcf4') + [[88, 90], [118, 112], [128, 78]].map(([x, y], i) => s(['truskawkap', 'malina', 'jagoda'][i], x, y, 1.200)).join('') + s('banan', 68, 118, 1) + s('banan', 80, 136, 1) + s('jagoda', 110, 138, 1) + (m.miod ? L('M58 72q22 22 40 8t44 26', '#d98a12', 4) : '');
      return w;
    }
    const pasta = /pasta|past/.test(n) ? (m.tunczyk ? ['#d9ac8c', '#e9c4a6'] : ['#eec64a', '#f7dc7a']) : /hummus/.test(n) ? ['#d9b46a', '#ecd094'] : /serkiem|twarozk|serek/.test(n) || m.serek ? ['#ece6d4', '#fffdf6'] : m.twarog ? ['#ece6d4', '#fffdf6'] : null;
    const na = (x, y, i) => {
      let t = m.salata ? s('salata', x - 4, y - 4, 1.200) : '';
      if (m.ser) t += AT(x, y, Q(-20, -18, 40, 36, 4, '#f6c945') + C(-8, -6, 3, '#e3ac25') + C(9, 7, 2.400, '#e3ac25'), los(-20, 20));
      if (pasta) t += blob(x, y, 22, 19, pasta[0], '', 10, .14) + blob(x - 2, y - 2, 15, 12, pasta[1], '', 9, .18) + L(`M${x - 10} ${y + 2}q8-10 18-2`, '#fff', 2.400, ' stroke-opacity=".5"') + (m.hummus || /hummus/.test(n) ? kropki(x, y, 0, 15, '#b9482a', 14) : kropki(x, y, 0, 15, m.tunczyk ? '#a8704c' : '#c9982a', 12)) + (m.kukurydza ? s('kukurydza', x + 3, y + 2, .7) : '');
      if (m.szynka) t += s('szynka', x + (i ? -3 : 3), y + (pasta ? -9 : 0), 1.300);
      if (m.awokado && !/sadzon/.test(n)) t += s('awokado', x + 2, y + 4, 1.050);
      if (/sadzon/.test(n)) t += s('sadzone', x + 3, y - 7, .95) + (m.awokado ? s('awokado', x - 6, y + 15, .9, 80) : '');
      else if (m.jajko && !/past/.test(n) && !m.wedzony) t += s('jajko', x - 8, y, 1.100, -30) + s('jajko', x + 11, y + 6, 1, 30);
      if (m.pomidor && !i) t += s('pomidorplaster', x + 12, y - 12, .9);
      if (m.pomidor && i) t += s('pomidorplaster', x - 12, y + 12, .9);
      if (m.rzodkiewka) t += s('rzodkiewka', x + 10, y + 9, 1) + s('rzodkiewka', x - 11, y - 6, .9);
      if (m.ogorek && !m.wedzony) t += s('ogorek', x - 10, y + 10, .95) + s('ogorek', x + 6, y + 14, .85);
      if (m.wedzony) t += (m.ogorek ? s('ogorek', x - 17, y + 6, .85) + s('ogorek', x - 12, y + 19, .8) : '') + (m.jajko ? s('jajko', x - 9, y - 17, .85, -60) : '') + s('wedzony', x + 7, y + 3, 1.500, i ? 25 : -20);
      if (m.kiszony && !i) t += s('kiszony', x - 14, y + 10, .9);
      if (m.cebula) t += s('cebula', x + 6, y - 10, 1);
      if (/airfry|zapiekank/.test(n)) t += (m.papryka ? s('papryka', x - 5, y + 8, .8) : '') + (m.por ? s('por', x + 12, y - 6, .8) : '') + blob(x, y, 13, 10, '#fbc844', op(.85)) + L(`M${x - 16} ${y + 2}l8-9 8 11 8-11 8 9`, '#c22a1c', 3);
      return t + zielen(W, x, y, .75);
    };
    if (/proteinow/.test(n) && m.jajko && m.ser) {
      // dwie kromki w jajku z serem w środku, zapieczone na złoto
      const tost = (x, y, r) => AT(x, y, Q(-33, -28, 72, 66, 14, CIEN, op(.22)) + Q(-36, -33, 72, 66, 14, '#9a5e1e') + Q(-34, -31, 68, 60, 13, '#d9962f') + P('M-35 25Q-20 30-8 27Q-6 42 2 40Q10 40 8 28Q22 30 34 24L34 31Q0 40-35 31Z', '#f9c93a') + Q(-30, -27, 60, 50, 10, '#eeb647') + blob(-9, -8, 15, 11, '#c67f26', op(.75)) + blob(12, 7, 11, 9, '#c67f26', op(.7)) + blob(13, -13, 7, 5, '#fbd978') + blob(-14, 11, 8, 5, '#fbd978'), r);
      w += tost(72, 86, -16) + tost(122, 122, 12) + (m.awokado ? s('awokado', 134, 72, 1.300, 20) : '') + (m.pomidorek ? s('pomidorek', 66, 144, 1.200) + s('pomidorek', 84, 152, 1) + s('pomidorek', 150, 90, 1) : '');
      return w;
    }
    const bulki = /bulk/.test(n);
    const polbulki = (x, y) => C(x + 5, y + 8, 40, CIEN, op(.22)) + C(x, y, 41, '#8f5a26') + C(x, y - 2, 36, '#b9803f') + C(x, y - 2, 31, '#e8c488') + kropki(x, y - 2, 0, 28, '#c4965a', 34);
    const P2 = [[70, 90, -18], [130, 112, 14]];
    P2.forEach(([x, y, r], i) => { w += (chr ? chrupki(x, y, r, 1.400) : bulki ? polbulki(x, y) : kromka(x, y, r, 1.350)) + na(x, y, i); });
    w += (m.pomidorek ? s('pomidorek', 130, 60, 1.200) + s('pomidorek', 148, 72, 1) : '') + (m.cytryna ? s('cytryna', 70, 146, 1, 30) : '') + (m.ogorek && m.szynka ? s('ogorek', 134, 54, .9) : '');
    if (m.orzech) w += s('orzech', 66, 144, 1.100) + s('orzech', 84, 154, 1) + s('orzech', 142, 56, 1);
    if (m.jogurt && /sos/.test(n)) w += miseczka(146, 52, 24, '#fbf8ee', s('koperek', 146, 52, .7));
    return w;
  };
  const wrap = W => {
    const n = W.n, m = W.m;
    let w = obok(W, '') + (W.h % 2 ? deska(100, 106, 188, 140, 8) : talerz(['granat', 'biel', 'brzosk'][(W.h >> 2) % 3], 88));
    const srodek = () => { let t = ''; const k = [m.kurczak && 'kurczak', m.wolmiel && 'mielone', m.tunczyk && 'tunczyk', m.jajko && 'jajecznica', m.salata && 'salata', m.kukurydza && 'kukurydza', m.fasola && 'fasola', m.papryka && 'papryka', m.pomidor && 'polpomidor', m.ogorek && 'ogorek', m.serek && 'serek', m.ser && 'ser', m.szynka && 'szynka'].filter(Boolean); const p = [[0, 0], [-10, -6], [10, -7], [-9, 8], [10, 8], [0, -11], [0, 11]]; p.forEach(([x, y], i) => { const q = k[i % k.length]; t += s(q, x, y, q === 'jajecznica' ? .6 : q === 'salata' ? .7 : .65); }); return t; };
    const pol = (x, y, r) => AT(x, y, Q(-52, -22, 112, 58, 28, CIEN, op(.22)) + Q(-58, -30, 112, 60, 29, '#d9a85c') + Q(-56, -29, 106, 53, 26, '#f1cf8e') + [[-36, -12], [-14, 6], [6, -16], [-44, 10], [-4, 14]].map(([a, b]) => blob(a, b, los(5, 9), los(3, 6), '#c4863a', op(.7))).join('') + L('M-28-28Q-44 0-28 28', '#cf9f56', 2) + E(36, 0, 22, 30, '#e8c07c') + E(37, 0, 18, 26, '#8a4a28', op(.35)) + AT(37, 0, srodek(), 0, 1) + E(36, 0, 20, 28, 'none', ' stroke="#f7dda6" stroke-width="5"'), r);
    w += pol(84, 78, -18) + pol(108, 134, 12);
    if (m.jogurt || /sals/.test(n)) w += miseczka(152, 62, 23, /sals|burrito/.test(n) ? '#c9391f' : '#fbf8ee', /sals|burrito/.test(n) ? rozsyp('cebula', 4, 10, 10, 152, 62, .5) + (m.natka ? s('natka', 152, 62, .6) : '') : (m.koperek ? s('koperek', 152, 62, .7) : ''));
    if (m.limonka) w += s('limonka', 48, 146, 1.200, 30); else if (m.cytryna) w += s('cytryna', 48, 146, 1.200, 30);
    return w;
  };
  const quesadille = W => {
    let w = obok(W, '') + deska(100, 104, 188, 164, -5);
    [[-62, 0], [58, 5], [178, 2]].forEach(([r, o]) => { w += G(`rotate(${r} 100 108)`, P('M100 101L60 42Q100 16 140 42Z', CIEN, op(.22) + ' transform="translate(5 7)"') + P('M100 101L60 42Q100 16 140 42Z', '#d99a44') + P('M100 95L66 43Q100 22 134 43Z', '#f3cf88') + blob(88, 46, 9, 6, '#b9762c', op(.8)) + blob(112, 56, 8, 6, '#b9762c', op(.75)) + blob(100, 70, 6, 5, '#b9762c', op(.7)) + L('M62 45L100 101L138 45', '#fbc63e', 5) + s('kurczak', 78, 66, .55) + s('papryka', 122, 66, .6) + s('papryka', 90, 84, .5)); });
    return w + miseczka(100, 108, 25, '#c9391f', rozsyp('cebula', 4, 11, 11, 100, 108, .55) + (W.m.natka ? s('natka', 100, 108, .7) : '')) + (W.m.limonka ? s('limonka', 164, 160, 1.200, -30) : '') + (W.m.jogurt ? miseczka(34, 48, 20, '#fbf8ee') : '');
  };
  const burger = W => {
    const m = W.m;
    let w = obok(W, '') + deska(100, 108, 190, 150, -7) + pergamin(100, 104, 160, 140, 6);
    for (let i = 0; i < 22; i++) w += s('frytka', 146 + los(-18, 18), 96 + los(-40, 44), 1, los(-100, -40));
    const x = 80, y = 106;
    w += C(x + 7, y + 10, 52, CIEN, op(.22));
    w += blob(x, y, 56, 54, '#77ab3c', '', 18, .12) + blob(x, y, 48, 46, '#9cc95a', '', 14, .14);
    w += C(x, y, 45, '#5f321d') + Q(x - 42, y - 30, 70, 62, 8, '#fbbf2c', ` transform="rotate(24 ${x} ${y})"`) + s('pomidorplaster', x - 34, y + 18, 1.400) + s('kiszony', x + 32, y + 28, 1.100) + s('cebula', x - 30, y - 30, 1.600, 0);
    w += C(x + 8, y - 6, 40, CIEN, op(.22)) + C(x + 4, y - 11, 40, '#c47c2c') + C(x + 3, y - 13, 36, '#dd9a42') + E(x - 8, y - 27, 17, 10, '#f0bb6a') + Array.from({ length: 22 }, () => { const a = R() * 6.28, d = Math.sqrt(R()) * 28; return AT(x + 3 + Math.cos(a) * d, y - 13 + Math.sin(a) * d, E(0, 0, 3, 1.700, '#fdf0c8'), los(0, 180)); }).join('');
    return w + (m.jogurt ? miseczka(166, 166, 20, '#f6efdc', '') : '');
  };
  const pizza = W => {
    const m = W.m;
    let w = obok(W, 'noz') + deska(100, 102, 186, 176, 8);
    w += C(105, 109, 82, CIEN, op(.22)) + blob(100, 101, 83, 83, '#c4802e', '', 22, .03) + blob(100, 100, 79, 79, '#e6ac52', '', 20, .035) + blob(100, 100, 68, 68, '#c9402a', '', 18, .04);
    for (let i = 0; i < 16; i++) { const a = i * 2.400, d = Math.sqrt((i + .5) / 16) * 54; w += blob(100 + Math.cos(a) * d, 100 + Math.sin(a) * d, los(11, 17), los(10, 15), i % 3 ? '#fbd060' : '#fde08a', op(.94)); }
    for (let i = 0; i < 7; i++) w += s('kurczak', 100 + Math.cos(i * 2.400) * Math.sqrt((i + .5) / 7) * 50, 100 + Math.sin(i * 2.400) * Math.sqrt((i + .5) / 7) * 50, .8);
    if (m.papryka) w += rozsyp('papryka', 6, 52, 52, 100, 100, .8);
    if (m.pomidor) w += rozsyp('pomidorek', 4, 40, 40, 100, 100, .8);
    
    for (let i = 0; i < 8; i++) w += blob(100 + Math.cos(i * .785) * 73, 100 + Math.sin(i * .785) * 73, 4, 3, '#a9631f');
    return w + L('M28 100H172M50 49L150 151M150 49L50 151', '#8f4d18', 1.800, ' stroke-opacity=".55"');
  };
  const kebab = W => {
    let w = obok(W, '') + pergamin(100, 104, 188, 156, -8);
    w += P('M26 112Q30 172 100 174Q170 172 174 112Z', CIEN, op(.22) + ' transform="translate(6 9)"');
    w += P('M24 106Q28 30 100 28Q172 30 176 106Z', '#b9752a') + P('M32 104Q38 42 100 40Q162 42 168 104Z', '#e3a84e') + kropki(100, 74, 0, 36, '#f7dca0', 26) + blob(70, 62, 20, 9, '#f0c074');
    for (let i = 0; i < 8; i++) w += s('salata', 40 + i * 17, 108 + (i % 2) * 6, 1.200);
    for (let i = 0; i < 9; i++) w += s('kurczak', 44 + i * 14, 112 + (i % 3) * 6, 1.050);
    w += [52, 96, 140].map(x => s('pomidorplaster', x, 128, 1)).join('') + [74, 120, 156].map(x => s('ogorek', x, 130, 1)).join('') + [62, 108, 138].map(x => s('cebula', x, 118, 1.100, 0)).join('') + s('papryka', 86, 128, 1) + L('M38 114q14 14 26 0t26 2t26-2t26 2t20-4', '#fdfaf0', 5);
    w += P('M26 134Q100 150 174 134Q166 176 100 178Q34 176 26 134Z', '#c4812f') + P('M32 138Q100 152 168 138Q158 168 100 170Q42 168 32 138Z', '#e8b25c') + blob(74, 156, 14, 7, '#c4812f', op(.7)) + blob(130, 154, 11, 6, '#c4812f', op(.7));
    return w + s('koperek', 112, 112, 1.300);
  };

  // ── jajka na patelni / talerzu ──
  const jajka = W => {
    const n = W.n, m = W.m, tur = /turecku/.test(n), szak = /szakszuk/.test(n), omlet = /omlet/.test(n), frit = /frittat/.test(n);
    let w = obok(W, 'widelec');
    const lew = W.h % 2 ? 1 : -1;
    const pieczywoBok = m.chleb ? kromka(100 + lew * 84, 168, lew * -24, .85) + kromka(100 + lew * 104, 142, lew * 10, .8) : '';
    if (tur) {
      w += talerz(['granat', 'kamionka'][W.h % 2]) + blob(100, 100, 56, 54, '#f7f3e6', '', 12, .1) + blob(96, 96, 44, 40, '#fffdf6') + [[80, 86], [118, 90], [98, 122]].map(([x, y]) => s('sadzone', x, y, 1)).join('') + (m.chili ? L('M70 110q16 8 26-8t36 4M90 72q16 10 32 2', '#c8451f', 4, ' stroke-opacity=".9"') + kropki(100, 100, 6, 46, '#b92c16', 24) : '') + (m.awokado ? s('awokado', 136, 116, 1) : '') + (m.ogorek ? s('ogorek', 64, 128, .9) + s('ogorek', 58, 108, .85) : '') + (m.pomidor ? s('polpomidor', 66, 70, 1) : '') + (m.koperek ? s('koperek', 104, 84, 1.200) + s('koperek', 84, 112, 1) : '') + (m.chili ? s('chili', 118, 118, .8) : '');
    } else if (szak) {
      w += patelnia('#b8371f') + blob(100, 103, 62, 60, '#cf4a26', '', 14, .08) + blob(90, 92, 30, 24, '#de6630') + [[76, 86], [124, 92], [96, 130]].map(([x, y]) => s('sadzone', x, y, 1.150)).join('') + ['papryka', 'por', 'cebulka'].filter(k => m[k]).map((k, i) => s(k, 104 + i * 16, 72 + i * 30, .9) + s(k, 62 + i * 26, 122 - i * 8, .8)).join('') + (m.feta ? s('feta', 110, 108, 1.100) + s('feta', 66, 112, .9) : '') + (m.ser ? s('ser', 104, 104, 1.300) : '') + (m.chili ? s('chili', 130, 122, .9) : '') + zielen(W, 100, 106, 1.200);
    } else if (frit) {
      w += patelnia('#f0b82e') + blob(100, 103, 66, 66, '#d99420', '', 18, .04) + blob(99, 101, 60, 60, '#f7c93c', '', 16, .05) + Array.from({ length: 12 }, () => blob(los(56, 144), los(58, 146), los(6, 13), los(5, 10), R() < .5 ? '#e9a826' : '#fbdc6a')).join('');
      const k = ['ziemniak', 'papryka', 'szynka', 'cukinia', 'feta', 'por', 'pomidorek'].filter(x => m[x]).slice(0, 4);
      k.forEach((q, i) => { for (let j = 0; j < 3; j++) { const a = i * 1.600 + j * 2.100 + .4, d = 24 + j * 11; w += s(q === 'ziemniak' ? 'talarek' : q, 100 + Math.cos(a) * d, 102 + Math.sin(a) * d, q === 'ziemniak' ? 1.250 : q === 'szynka' ? .8 : .85); } });
      w += (m.ser ? s('ser', 92, 100, 1.300) : '') + L('M100 40V164M46 133L154 71M46 71L154 133', '#c4831c', 1.600, ' stroke-opacity=".6"') + (m.natka ? s('natka', 100, 102, 1) : '');
    } else if (omlet) {
      w += talerz(['biel', 'granat', 'brzosk'][W.h % 3]) + P('M34 104Q38 46 108 40Q158 40 170 76Q140 92 116 120Q90 152 56 150Q32 138 34 104Z', CIEN, op(.18) + ' transform="translate(4 7)"') + P('M34 104Q38 46 108 40Q158 40 170 76Q140 92 116 120Q90 152 56 150Q32 138 34 104Z', '#e3a022') + P('M42 102Q46 52 108 48Q150 48 160 74Q134 88 110 114Q86 140 60 140Q42 130 42 102Z', '#fbd147') + [[66, 90], [100, 66], [70, 122], [126, 68]].map(([x, y]) => blob(x, y, los(9, 15), los(6, 10), '#f0ac20', op(.65))).join('');
      w += L('M58 140Q92 134 116 110T162 80', '#c9861a', 3) + ['szynka', 'pomidorek', 'szpinak', 'papryka', 'feta'].filter(x => m[x]).slice(0, 4).map((q, i) => { const p = [[112, 128], [136, 104], [96, 146], [152, 92]][i]; return s(q, p[0], p[1], .95) + s(q, p[0] - 60 + i * 8, p[1] - 44 + i * 10, .8); }).join('') + (m.ser ? s('ser', 92, 90, 1.400) : '') + zielen(W, 82, 76, 1.200);
    } else {
      w += (W.h % 3 ? talerz(['granat', 'biel', 'kamionka'][W.h % 3]) : patelnia('#23262e')) + [[80, 86], [120, 98], [88, 126], [112, 70]].map(([x, y]) => s('jajecznica', x, y, 1.900)).join('') + (m.szynka ? s('szynka', 98, 90, 1.100) + s('szynka', 122, 122, .9) + s('szynka', 68, 108, .8) : '') + (m.pomidorek ? s('pomidorek', 138, 74, 1.200) + s('pomidorek', 150, 94, 1.100) : '') + (m.ser ? s('ser', 92, 110, 1.200) : '') + (m.szczypior ? rozsyp('szczypior', 3, 40, 34, 100, 98, 1.100) : '');
    }
    return w + pieczywoBok;
  };

  const neutralne = W => obok(W, 'widelec') + talerz('biel') + rozsyp('salata', 3, 26, 22) + s('pomidorek', 116, 92, 1.400);

  // ══ WYBÓR KOMPOZYCJI ══
  const BL = {
    koktajl: ['dab', 'brzosk', 'granat', 'len', 'szalwia', 'bielone', 'lastryko', 'orzech'], slodkie: ['dab', 'granat', 'brzosk', 'len', 'lastryko', 'bielone', 'orzech', 'szalwia'],
    jajka: ['orzech', 'dab', 'len', 'lupek'], nabial: ['len', 'szalwia', 'granat', 'bielone'], pieczywo: ['dab', 'orzech', 'len', 'granat', 'bielone'], warzywa: ['dab', 'brzosk', 'lastryko', 'lupek', 'len'],
    zupa: ['orzech', 'dab', 'len', 'granat', 'terakota', 'lupek'], ryba: ['granat', 'lastryko', 'dab', 'szalwia', 'bielone'], ryz: ['dab', 'lupek', 'brzosk', 'granat'], makaron: ['orzech', 'dab', 'granat', 'terakota', 'len'], mieso: ['dab', 'orzech', 'len', 'granat', 'lupek', 'szalwia'], inne: ['len']
  };
  const wybierz = (n, typ, m) => {
    if (typ === 'koktajl' || typ === 'koktajl_maly') return ['koktajl', W => szklo(W)];
    if (/pieczona owsianka|baked/.test(n)) return ['slodkie', zapOwies];
    if (/nalesnik|syrnik|plack|placusz|gofr/.test(n)) return ['slodkie', placki];
    if (/tiramisu|serniczek/.test(n)) return ['slodkie', W => szklo(W, 'szklaneczka')];
    if (/sloik|szklank|overnight|owsianka nocna|pudding/.test(n)) return ['slodkie', W => szklo(W, 'slm')];
    if (/sernik/.test(n)) return ['slodkie', kokilki];
    if (/lody/.test(n)) return ['slodkie', lody];
    if (/pieczone jablk/.test(n)) return ['slodkie', jablka];
    if (/ananas/.test(n) && typ === 'deser') return ['slodkie', ananas];
    if (/owsian|jaglank|manna|ryz na mleku|na slodko|kuskus na|mus |snickers|^skyr|miska skyr/.test(n) && !/gofr|kurczak|salatk/.test(n) || typ === 'deser') return ['slodkie', owsianka];
    if (/jajka faszerow/.test(n)) return ['jajka', faszerowane];
    if (/^serek wiejski|^twarozek/.test(n)) return ['nabial', serek];
    if (/pizzow|zapiekanka z budki/.test(n)) return ['pieczywo', bagietka];
    if (/pizza/.test(n)) return ['pieczywo', pizza];
    if (/burger/.test(n)) return ['pieczywo', burger];
    if (/quesadill/.test(n)) return ['pieczywo', quesadille];
    if (/kebab|bulka|bulce/.test(n)) return ['pieczywo', /kebab/.test(n) ? kebab : tosty];
    if (/wrap|tortill|fajitas|burrito/.test(n)) return ['pieczywo', wrap];
    if (/salatk/.test(n)) return ['warzywa', salatka];
    if (/jajecznic|omlet|szakszuk|frittat|jajka po/.test(n)) return ['jajka', jajka];
    if (/kanapk|tost|pieczywo|zapiekanki z/.test(n)) return ['pieczywo', tosty];
    if (typ === 'obiad_zupa' || /^zupa|^krem |rosol/.test(n)) return ['zupa', zupa];
    if (/golabk/.test(n)) return ['mieso', golabki];
    if (/lasagne|^zapiekanka/.test(n)) return ['makaron', zapiekanka];
    if (/losos|dorsz|ryb|paluszki/.test(n) && !/miska/.test(n)) return ['ryba', ryba];
    if (/miska z|bowl/.test(n)) return ['ryz', salatka];
    if (/chili|gulasz|curry|tikka|leczo|strogonow|slodko-kwasn|dak galbi|glazur|stir/.test(n) || /kurczak w sosie.*ryz/.test(n)) return ['mieso', sosDanie];
    if (/makaron|spaghetti|pad thai/.test(n)) return ['makaron', makaron];
    if (/kurczak|indyk|gyros|wolow|wieprz|mielon|pulpet|kotlec|kotlet|poledwic/.test(n)) return ['mieso', mieso];
    return ['inne', neutralne];
  };

  // Blaty rozdawane po kolei w obrębie typu kompozycji (z hasza), żeby listy nie były jednostajne.
  function rysuj(d) {
    const n = norm(d.nazwa), typ = d.typ || '';
    const skl = (d.skladniki || []).map(i => norm(i.produkt || i.nazwa)).join('|');
    const h = hash(String(d.id || d.nazwa));
    siej(h);
    const m = wykryj(skl, n);
    mroz = !!m.owoce;
    if (mroz) for (const k of Z_MIESZANKI) delete m[k];
    const [grupa, rys] = wybierz(n, typ, m);
    const lista = BL[grupa], b = lista[(h >>> 7) % lista.length];
    const W = { n, typ, skl, h, m, b };
    const tlo = blat(b);
    const tresc = rys(W);
    // lekkie przybliżenie: naczynie czytelne także w miniaturze 56 px
    return `<svg viewBox="0 0 200 200" role="img" aria-label="${String(d.nazwa || '').replace(/[&<>"]/g, '')}" data-rys="${grupa}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg"><g>${tlo}<g transform="translate(100 100) scale(1.01) translate(-100 -100)">${tresc}</g></g></svg>`;
  }
  const cache = new Map();
  // Własne zdjęcia dań: tylko na tym urządzeniu (IndexedDB), zmniejszone do kwadratu 480 px. W pamięci trzymam gotowe adresy data:.
  const foto = new Map(), BAZA = 'plan-foto';
  const idb = () => new Promise((ok, err) => { const r = indexedDB.open(BAZA, 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => err(r.error); });
  const tx = async (tryb, fn) => { const db = await idb(); return new Promise((ok, err) => { const t = db.transaction('f', tryb), w = fn(t.objectStore('f')); t.oncomplete = () => { db.close(); ok(w && w.result); }; t.onerror = t.onabort = () => { db.close(); err(t.error); }; }); };
  const zmniejsz = async plik => {
    const url = URL.createObjectURL(plik);
    try {
      const im = new Image(); im.src = url; await im.decode();
      const bok = Math.min(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'); c.width = c.height = 480;
      c.getContext('2d').drawImage(im, (im.naturalWidth - bok) / 2, (im.naturalHeight - bok) / 2, bok, bok, 0, 0, 480, 480);
      return c.toDataURL('image/jpeg', 0.82);
    } finally { URL.revokeObjectURL(url); }
  };
  // Zdjęcia dołączone do aplikacji (foto/<id>.webp, spis w foto/lista.json). Własne zdjęcie użytkownika ma pierwszeństwo.
  // Koktajle (id „k…”) zawsze mają ilustrację: zdjęcia pokazywały konkretne owoce, a u nas jest jedna mieszanka albo żadne.
  const zdj = new Set();
  let podpisy = {};
  // Podpis autora zdjęcia dołączonego (licencje CC BY tego wymagają; CC0 i domena publiczna nie).
  const podpis = id => { const t = !foto.has(id) && zdj.has(id) && podpisy[id]; return t && /CC BY/i.test(t) ? t.replace(/ from [^,]+(, UK)?(?=, CC)/, '') : ''; };
  // Zdjęcia dołączonego może nie być w pamięci (bez sieci): zamiast pustej ramki wraca ilustracja, bez podpisu autora.
  document.addEventListener('error', e => {
    const im = e.target; if (!im || im.tagName !== 'IMG' || !im.closest) return;
    const el = im.closest('.obr[data-obr]'), d = el && typeof DB !== 'undefined' && DB.dania.get(el.dataset.obr); if (!d) return;
    el.classList.remove('foto'); if (el.classList.contains('kadr')) el.classList.add('zastepczy'); el.innerHTML = api.svg(d);
  }, true);
  const znaczek = (id, kl) => { const u = foto.get(id) || (zdj.has(id) ? `foto/${encodeURIComponent(id)}.webp` : null); return u ? `<img src="${u}" alt="" decoding="async">` : null; };
  // Na ekranie rysunek to jeden <img> z adresem blob: (kilkaset węzłów SVG na danie spowalniało listy).
  // object-fit:fill: SVG sam zachowuje proporcje (xMidYMid meet) i wypełnia blatem całą ramkę, jak rysunek wstawiony wprost.
  // data-rysunek="<svg>" tylko oznacza, że to ilustracja, a nie zdjęcie.
  const adresy = new Map();
  const adres = d => { let u = adresy.get(d.id); if (!u) { u = URL.createObjectURL(new Blob([api.svg(d)], { type: 'image/svg+xml' })); adresy.set(d.id, u); } return u; };
  const rysunek = d => `<img class="rysunek" data-rysunek="<svg>" loading="lazy" decoding="async" style="object-fit:fill" alt="${String(d.nazwa || '').replace(/[&<>"]/g, '')}" src="${adres(d)}">`;
  // Po starcie rysunki powstają w tle małymi porcjami, żeby pierwsze otwarcie długiej listy nie czekało na rysowanie.
  let wTle = false;
  const narysujWTle = () => {
    if (wTle) return; wTle = true;
    let kolejka = null;
    const porcja = () => {
      if (!kolejka) { if (typeof DB === 'undefined' || !DB.dania || !DB.dania.size) { wTle = false; return; } kolejka = [...DB.dania.values()]; }
      const t = performance.now();
      while (kolejka.length && performance.now() - t < 8) { const d = kolejka.pop(); if (!foto.has(d.id) && !zdj.has(d.id)) adres(d); }
      if (kolejka.length) setTimeout(porcja, 40);
    };
    setTimeout(porcja, 800);
  };
  const api = {
    foto,
    svg(d) { if (!cache.has(d.id)) cache.set(d.id, rysuj(d)); return cache.get(d.id); },
    wnetrze(d) { return znaczek(d.id) || rysunek(d); },
    podpis,
    kadr(d, zPodpisem = true) {
      const u = znaczek(d.id), t = zPodpisem && podpis(d.id);
      return `<span class="obr kadr ${u ? 'foto' : 'zastepczy'}" data-obr="${String(d.id).replace(/"/g, '')}">${u || rysunek(d)}${t ? `<span class="kadr-podpis">${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span>` : ''}</span>`;
    },
    html(d, klasa = '') { return `<span class="obr ${klasa} ${foto.has(d.id) || zdj.has(d.id) ? 'foto' : ''}" data-obr="${String(d.id).replace(/"/g, '')}">${this.wnetrze(d)}</span>`; },
    maFoto: id => foto.has(id),
    maZdjecie: id => foto.has(id) || zdj.has(id),
    async wczytaj() { try { const r = await fetch('foto/lista.json'); if (r.ok) (await r.json()).forEach(id => { if (!/^k\d/.test(id)) zdj.add(id); }); } catch (e) { /* bez spisu zostają ilustracje */ } try { const r = await fetch('foto/podpisy.json'); if (r.ok) podpisy = await r.json(); } catch (e) { /* bez spisu nie ma podpisów */ } try { const db = await idb(); await new Promise(ok => { const r = db.transaction('f').objectStore('f').openCursor(); r.onsuccess = () => { const c = r.result; if (c) { foto.set(c.key, c.value); c.continue(); } else ok(); }; r.onerror = ok; }); db.close(); } catch (e) { /* bez IndexedDB zdjęcia po prostu nie działają */ } narysujWTle(); },
    async dodaj(id, plik) { const u = await zmniejsz(plik); foto.set(id, u); try { await tx('readwrite', s => s.put(u, id)); } catch (e) { return 'tymczasowo'; } return 'ok'; },
    async usun(id) { foto.delete(id); try { await tx('readwrite', s => s.delete(id)); } catch (e) { /* nic */ } }
  };
  return api;
})();
