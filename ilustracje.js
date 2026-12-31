'use strict';
/* Ilustracje aplikacji „Plan” — własne, rysowane w kodzie. Kolory: wyłącznie klasy z ilustracje.css (jasny i ciemny motyw).
   Użycie: ILU.pustaLodowka  ->  gotowy łańcuch <svg>. Obrazki są dekoracyjne (aria-hidden): treść niesie tekst obok. */
const ILU = (() => {
  // ── klocki ──
  const R = (x, y, w, h, r, c, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${c}"${extra}/>`;
  const C = (x, y, r, c, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" class="${c}"${extra}/>`;
  const E = (x, y, rx, ry, c, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" class="${c}"${extra}/>`;
  const P = (d, c, extra = '') => `<path d="${d}" class="${c}"${extra}/>`;
  const L = (d, c, w = 3, extra = '') => `<path d="${d}" class="${c}" stroke-width="${w}"${extra}/>`;
  const G = (x, y, s, rot, t) => `<g transform="translate(${x} ${y})${rot ? ` rotate(${rot})` : ''}${s !== 1 ? ` scale(${s})` : ''}">${t}</g>`;

  const scena = tresc => `<svg class="ilu" viewBox="0 0 240 180" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">${tresc}</svg>`;
  const mala = tresc => `<svg class="ilu-mala" viewBox="0 0 64 64" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">${tresc}</svg>`;
  const tlo = () => P('M38 40C58 14 98 20 128 14s70-2 86 26 22 62 4 90-56 34-96 34-84 4-102-30-2-70 18-94z', 'i-tlo');
  const cien = (x, y, rx) => E(x, y, rx, 5.5, 'i-cien');
  const blysk = (x, y, s, c = 'i-zolty') => G(x, y, s, 0, P('M0-9C1.2-3 3-1.2 9 0 3 1.2 1.2 3 0 9-1.2 3-3 1.2-9 0-3-1.2-1.2-3 0-9z', c));
  const lisc = (x, y, rot, s = 1, c = 'i-ziel') => G(x, y, s, rot, P('M0 0C3-11 14-15 24-12 22-2 12 4 0 0z', c) + L('M3-1Q11-7 19-10', 's-biel', 1.2, ' opacity=".45"'));

  // ── jedzenie (środek w 0,0) ──
  const pomidor = (x, y, s = 1) => G(x, y, s, 0, C(0, 0, 14, 'i-czerw') + E(-5, -4, 3.5, 5, 'i-biel', ' opacity=".3" transform="rotate(35 -5 -4)"') + P('M0-9l3-6 1.5 5 6-1-4 4 4 3-7-1-3.5 4-3.5-4-7 1 4-3-4-4 6 1 1.5-5z', 'i-ziel'));
  const cytryna = (x, y, s = 1, rot = -18) => G(x, y, s, rot, P('M-17 0C-13-13 9-15 15-3q4 1 4 3t-4 3C9 15-13 13-17 0z', 'i-zolty') + E(-5, -5, 6, 2.6, 'i-zolty2'));
  const jablko = (x, y, s = 1, c = 'i-czerw') => G(x, y, s, 0, P('M0-8C6-14 17-11 16 1S8 17 3 15q-3-1.5-6 0C-8 17-16 13-16 1S-6-14 0-8z', c) + L('M0-8q0-6 4-9', 's-granat', 2.2) + lisc(3, -12, 14, 0.45) + E(-8, -2, 2.6, 5, 'i-biel', ' opacity=".3" transform="rotate(20 -8 -2)"'));
  const marchew = (x, y, s = 1, rot = 0) => G(x, y, s, rot, lisc(0, -20, -120, 0.75) + lisc(0, -20, -68, 0.9, 'i-ziel2') + lisc(0, -20, -20, 0.6) + P('M-8-17q8-6 16 0L2 24q-2 4-4 0z', 'i-brzos') + L('M-6-8h6M2 0h4M-4 8h4', 's-akc', 1.6));
  const brokul = (x, y, s = 1) => G(x, y, s, 0, P('M-6 4h12l-2 16q-4 3-8 0z', 'i-ziel2') + C(-10, 0, 9, 'i-ziel') + C(10, 0, 9, 'i-ziel') + C(0, -6, 11.5, 'i-ziel') + C(-4, -9, 3, 'i-ziel2') + C(8, -3, 2.4, 'i-ziel2') + C(-11, 0, 2.2, 'i-ziel2'));
  const jajko = (x, y, s = 1, rot = 0) => G(x, y, s, rot, P('M-18-2C-18-14-4-16 4-13S22-8 19 4 6 15-4 13-18 9-18-2z', 'i-biel') + C(1, -1, 7.5, 'i-zolty') + C(-1.5, -3.5, 2.2, 'i-zolty2'));
  const tost = (x, y, s = 1, rot = 0) => G(x, y, s, rot, P('M-16-6c-4-12 10-14 16-12s20 0 16 12q-2 4-2 6v14q0 4-4 4H-10q-4 0-4-4V0q0-2-2-6z', 'i-chleb') + P('M-11-6c-2-8 6-9 11-8s14-1 11 8q-1 3-1 5v11q0 2-2 2H-8q-2 0-2-2V-1q0-2-1-5z', 'i-chleb2'));
  const talerz = (x, y, r) => C(x, y, r, 'i-biel') + C(x, y, r * 0.76, 'i-biel2') + C(x, y + 1.2, r * 0.71, 'i-biel');
  const widelec = (x, y, s = 1, rot = 0, c = 's-granat') => G(x, y, s, rot, L('M-6-30v13q0 7 6 7t6-7v-13M0-30v18', c, 3) + L('M0-9v36', c, 5.5));
  const lyzka = (x, y, s = 1, rot = 0, c = 's-granat') => G(x, y, s, rot, E(0, -20, 8, 11, c.replace('s-', 'i-')) + L('M0-10v37', c, 5.5));
  const obiad = (x, y, s = 1) => G(x, y, s, 0, P('M-22-5c4-12 19-14 24-6s-2 17-12 16-14-3-12-10z', 'i-chleb') + L('M-17-8l12 10M-10-13l11 10', 's-akc', 2.2) +
    C(10, -10, 2.6, 'i-zolty2') + C(16, -6, 2.6, 'i-zolty2') + C(12, -2, 2.6, 'i-zolty2') + C(19, 0, 2.6, 'i-zolty2') + C(17, -13, 2.6, 'i-zolty2') + C(8, -4, 2.6, 'i-zolty2') +
    brokul(-2, 14, 0.62) + C(13, 13, 5.5, 'i-czerw') + C(21, 9, 4.2, 'i-czerw'));
  const salatka = (x, y, s = 1) => G(x, y, s, 0, C(-10, -8, 11, 'i-ziel2') + C(8, -10, 10, 'i-ziel') + C(12, 7, 11, 'i-ziel2') + C(-8, 9, 11, 'i-ziel') + C(-9, -5, 6, 'i-czerw') + C(-9, -5, 2.4, 'i-brzos') + C(9, 8, 6, 'i-czerw') + C(9, 8, 2.4, 'i-brzos') + jajko(5, -6, 0.6, 25) + C(-3, 11, 3.2, 'i-zolty') + C(1, 4, 3.2, 'i-zolty'));
  const slo = (x, y, s, c, wieko = 'i-granat') => G(x, y, s, 0, R(-13, -34, 26, 34, 7, 'i-biel') + R(-10, -25, 20, 22, 4, c) + R(-10, -40, 20, 8, 3, wieko) + R(-7, -18, 14, 8, 2, 'i-biel'));
  const mleko = (x, y, s = 1) => G(x, y, s, 0, P('M-13-32L-6-44h12l7 12z', 'i-kontur') + R(-7, -49, 14, 6, 2, 'i-granat') + R(-13, -32, 26, 32, 3, 'i-biel') + R(-13, -23, 26, 14, 0, 'i-granat2') + C(0, -16, 4.5, 'i-biel'));
  const torba = () => L('M97 82V72a23 21 0 0 1 46 0v10', 's-braz', 5).replace('s-braz', 's-chleb') + P('M70 82h100l-8 76q-1 8-9 8H87q-8 0-9-8z', 'i-chleb') + P('M70 82h100l-1.5 14h-97z', 'i-braz', ' opacity=".28"');
  const zielenina = (x, y, rot = 0) => G(x, y, 1, rot, L('M0 0q-2-20 2-36', 's-ziel', 3) + lisc(1, -34, -88, 0.9, 'i-ziel2') + lisc(1, -24, -150, 0.85) + lisc(0, -22, -30, 0.85) + lisc(0, -12, -158, 0.7, 'i-ziel2') + lisc(0, -10, -22, 0.7, 'i-ziel2'));
  const bagietka = (x, y, rot) => G(x, y, 1, rot, R(-10, -42, 20, 76, 10, 'i-chleb2') + L('M-6-28l12-7M-6-14l12-7M-6 0l12-7', 's-chleb', 3));
  const zakupyWTorbie = () => L('M103 86V66a23 21 0 0 1 46 0v20', 's-braz', 5) + zielenina(150, 86, 24) + bagietka(95, 74, -20) + mleko(130, 94, 1) + brokul(155, 74, 1.05) + pomidor(111, 77, 1.05) + marchew(84, 74, 0.9, -34);
  const ptak = (x, y, r) => C(x, y, r + 4, 'i-biel') + C(x, y, r, 'i-ziel') + L(`M${x - r * 0.45} ${y}l${r * 0.33} ${r * 0.34} ${r * 0.6}-${r * 0.64}`, 's-biel', r * 0.22);
  const zegar = (x, y, r) => C(x, y, r + 4, 'i-granat') + C(x, y, r, 'i-biel') + L(`M${x} ${y - r * 0.62}v${r * 0.62}l${r * 0.45} ${r * 0.25}`, 's-akc', 3.5) + C(x, y, 2.6, 'i-granat');
  const kalendarz = (x, y, w, h) => R(x, y, w, h, 12, 'i-biel') + P(`M${x} ${y + 26}v-14q0-12 12-12h${w - 24}q12 0 12 12v14z`, 'i-akc') + R(x + w * 0.22, y - 7, 7, 18, 3.5, 'i-granat') + R(x + w * 0.78 - 7, y - 7, 7, 18, 3.5, 'i-granat');
  const lodowka = wnetrze => cien(128, 168, 82) +
    R(66, 12, 96, 154, 14, 'i-granat2') + R(73, 19, 82, 140, 8, 'i-biel2') + R(73, 64, 82, 4, 0, 'i-kontur') + R(73, 108, 82, 4, 0, 'i-kontur') + wnetrze +
    P('M162 14l38 10q6 2 6 8v120q0 6-6 8l-38 6z', 'i-granat') + P('M168 28l30 8v110l-30 6z', 'i-biel2') + L('M168 70l30 4M168 112l30 0', 's-kontur', 4) + R(78, 166, 10, 6, 2, 'i-granat') + R(140, 166, 10, 6, 2, 'i-granat');
  const dymek = (x, y, h = 24) => L(`M${x} ${y}q-7-${h / 4} 0-${h / 2}t0-${h / 2}`, 's-kontur', 4);
  const telefon = (x, y, rot, t) => G(x, y, 1, rot, R(-34, -62, 68, 124, 14, 'i-granat') + R(-29, -54, 58, 108, 8, 'i-biel') + R(-10, -59, 20, 3, 1.5, 'i-granat2') + t);
  const wierszeTel = () => [['i-brzos', -22], ['i-ziel2', 4], ['i-zolty', 30]].map(([c, y]) => R(-23, y - 10, 46, 20, 6, 'i-biel2') + C(-13, y, 6, c) + R(-3, y - 4.5, 22, 3.5, 1.7, 'i-granat2') + R(-3, y + 2, 15, 3, 1.5, 'i-kontur')).join('') + R(-23, -46, 30, 6, 3, 'i-akc');

  return {
    // ── powitanie (5 slajdów, w kolejności KROKI_INTRO) ──
    powitanie1: scena(tlo() + cien(120, 156, 100) +
      talerz(76, 100, 49) + obiad(76, 100, 1) + talerz(166, 100, 49) + salatka(166, 100, 1.05) +
      widelec(16, 106, 0.95) + lyzka(226, 106, 0.95) +
      P('M121 49C104 38 103 22 111 18q7-3 10 5 3-8 10-5c8 4 7 20-10 31z', 'i-akc') + E(113, 24, 2.4, 4, 'i-brzos2', ' transform="rotate(35 113 24)"') +
      blysk(58, 33, 0.9) + blysk(188, 34, 0.65) + lisc(196, 43, -20, 0.85, 'i-ziel2') + lisc(32, 50, -140, 0.85)),
    powitanie2: scena(tlo() + cien(112, 160, 84) +
      talerz(106, 100, 58) + obiad(106, 100, 1.25) + widelec(30, 104, 1.05, -6) + zegar(176, 52, 27) + ptak(172, 134, 18) +
      blysk(52, 36, 0.8) + blysk(216, 100, 0.65) + lisc(200, 150, -30, 0.9, 'i-ziel2')),
    powitanie3: scena(tlo() + cien(120, 164, 88) +
      kalendarz(42, 26, 156, 132) +
      [0, 1, 2].map(r => [0, 1, 2, 3].map(k => R(52 + k * 36, 60 + r * 31, 30, 26, 6, (r === 1 && k === 1) ? 'i-brzos2' : 'i-biel2')).join('')).join('') +
      jajko(67, 73, 0.55) + pomidor(103, 74, 0.6) + brokul(139, 72, 0.6) + cytryna(175, 73, 0.6) +
      marchew(65, 105, 0.45, 40) + salatka(103, 104, 0.52) + tost(139, 104, 0.52) + jablko(175, 105, 0.6, 'i-ziel2') +
      pomidor(67, 136, 0.55) + jablko(103, 136, 0.6) + jajko(139, 135, 0.55, 20) + ptak(196, 148, 15) +
      blysk(212, 46, 0.9) + lisc(20, 112, -60, 1)),
    powitanie4: scena(tlo() + cien(122, 167, 78) + zakupyWTorbie() + torba() +
      R(96, 112, 48, 36, 8, 'i-biel') + [122, 132].map(y => C(106, y - 1, 3, 'i-ziel') + R(113, y - 3, 22, 4, 2, 'i-granat2')).join('') + R(104, 138, 31, 3.5, 1.7, 'i-kontur') +
      cytryna(54, 154, 0.9) + jablko(187, 152, 0.95) + blysk(52, 50, 0.9) + blysk(196, 90, 0.65)),
    powitanie5: scena(tlo() + lodowka(
      mleko(91, 64, 0.82) + slo(117, 64, 0.85, 'i-czerw') + jajko(141, 56, 0.62, -10) +
      pomidor(89, 98, 0.75) + brokul(114, 95, 0.85) + cytryna(140, 100, 0.8) +
      marchew(92, 137, 0.82, 78) + slo(134, 156, 0.9, 'i-zolty', 'i-akc') + jablko(106, 147, 0.7, 'i-ziel2')) +
      C(42, 62, 24, 'i-zolty') + P('M34 58a8.5 8.5 0 1 1 14 8q-2 2-2 5h-8q0-3-2-5a9 9 0 0 1-2-8z', 'i-biel') + R(38, 73, 8, 4, 2, 'i-granat') + L('M42 30v-6M19 40l-5-4M65 40l5-4', 's-zolty', 3.5) +
      lisc(24, 138, -40, 1, 'i-ziel2') + blysk(220, 16, 0.65)),

    // ── stany puste i ekrany ──
    pustyPlan: scena(tlo() + cien(118, 164, 84) +
      kalendarz(46, 32, 132, 126) +
      [0, 1, 2].map(r => [0, 1, 2].map(k => `<rect x="${60 + k * 38}" y="${68 + r * 28}" width="28" height="20" rx="6" class="s-kontur" stroke-width="2" stroke-dasharray="4 5"/>`).join('')).join('') +
      G(184, 104, 1, 38, R(-9, -46, 18, 70, 3, 'i-zolty') + R(-9, -46, 6, 70, 0, 'i-zolty2') + R(-9, -58, 18, 14, 5, 'i-brzos') + R(-9, -47, 18, 6, 0, 'i-kontur') + P('M-9 24h18L0 44z', 'i-chleb2') + P('M-3.5 36h7L0 44z', 'i-granat')) +
      pomidor(42, 148, 1.15) + lisc(56, 156, -5, 0.9) + blysk(210, 40, 0.9) + blysk(26, 66, 0.65)),
    pustaLodowka: scena(tlo() + lodowka(
      cytryna(114, 98, 0.95, -10) + C(109, 96, 1.6, 'i-granat') + C(119, 95, 1.6, 'i-granat') + L('M110 103q4-3 8 0', 's-granat', 1.8) +
      L('M80 57h18M134 154h14', 's-kontur', 3) + L('M155 19l-18 0M155 19v18M155 19l-14 13M149 19q0 7 6 7M143 19q1 12 12 13', 's-kontur', 1.2)) +
      lisc(30, 150, -30, 0.9, 'i-ziel2') + L('M36 62q8-9 18-6M32 80q9-4 16 0', 's-kontur', 3.5)),
    zakupyZrobione: scena(tlo() + cien(122, 167, 78) + zakupyWTorbie() + torba() + ptak(120, 126, 24) +
      blysk(52, 48, 1.1) + blysk(194, 42, 0.85, 'i-akc') + blysk(198, 108, 0.65) +
      C(44, 88, 4, 'i-brzos') + C(208, 76, 3.5, 'i-ziel2') + C(72, 24, 3, 'i-akc') + C(170, 20, 4, 'i-zolty') +
      L('M38 118l9 4M200 134l10-5M104 20l3 9', 's-brzos', 4) + cytryna(54, 155, 0.9) + jablko(188, 152, 0.95, 'i-ziel2')),
    nicDoKupienia: scena(tlo() + cien(120, 164, 92) +
      R(36, 84, 168, 9, 4.5, 'i-braz') + R(36, 152, 168, 9, 4.5, 'i-braz') + R(50, 93, 6, 66, 2, 'i-chleb') + R(184, 93, 6, 66, 2, 'i-chleb') +
      slo(64, 84, 1.15, 'i-zolty', 'i-akc') + slo(98, 84, 1.3, 'i-chleb2') + slo(132, 84, 1.05, 'i-ziel2') + pomidor(166, 70, 1.05) + jablko(189, 70, 0.85, 'i-ziel2') +
      cytryna(76, 140, 0.95) + pomidor(99, 138, 0.95) + mleko(133, 152, 1.05) + brokul(166, 136, 1) +
      ptak(197, 32, 15) + blysk(44, 34, 0.85) + lisc(16, 140, -50, 0.9, 'i-ziel2')),
    wyjazd: scena(tlo() + C(186, 42, 20, 'i-zolty') + P('M16 160l34-78 30 50 12-12 24 40z', 'i-ziel2') + P('M50 82l12 20-8-3-5 6-5-6-6 4z', 'i-biel') + P('M140 160l52-62 36 62z', 'i-ziel') +
      E(72, 48, 16, 8, 'i-biel') + C(68, 43, 8, 'i-biel') + C(79, 45, 6, 'i-biel') +
      cien(120, 163, 96) + L('M94 88V76q0-8 8-8h28q8 0 8 8v12', 's-granat', 7) +
      R(62, 86, 108, 74, 14, 'i-akc') + R(80, 86, 12, 74, 0, 'i-akc2') + R(140, 86, 12, 74, 0, 'i-akc2') +
      C(116, 114, 14, 'i-biel') + pomidor(116, 116, 0.62) + G(116, 144, 1, -7, R(-17, -8, 34, 16, 5, 'i-zolty2') + lisc(-8, 3, -8, 0.6)) +
      L('M96 38q8-6 16 0q8-6 16 0', 's-granat2', 3) + blysk(150, 58, 0.65)),
    bramkaZakupow: scena(tlo() + cien(124, 165, 92) +
      kalendarz(36, 38, 100, 108) + [0, 1, 2, 3].map(k => C(52 + k * 22.5, 82, 6, k === 3 ? 'i-akc' : 'i-biel2') + C(52 + k * 22.5, 104, 6, 'i-biel2') + C(52 + k * 22.5, 126, 6, 'i-biel2')).join('') + L('M119.5 74a9 9 0 1 1-.1 0', 's-akc', 2.5) +
      G(92, 34, 0.78, 0, zakupyWTorbie() + torba()) + zegar(196, 46, 19) + blysk(30, 24, 0.7) + lisc(16, 150, -20, 0.9)),
    gotowanie: scena(tlo() + cien(118, 164, 84) +
      dymek(96, 58, 32) + dymek(120, 52, 38) + dymek(144, 58, 32) +
      G(152, 72, 1, 34, R(-4.5, -54, 9, 66, 4.5, 'i-chleb') + E(0, 16, 10, 14, 'i-chleb')) +
      R(52, 100, 22, 11, 5.5, 'i-granat') + R(166, 100, 22, 11, 5.5, 'i-granat') +
      P('M64 88h112v54q0 16-16 16H80q-16 0-16-16z', 'i-akc') + P('M64 134h112v8q0 16-16 16H80q-16 0-16-16z', 'i-akc2') + R(58, 80, 124, 12, 6, 'i-granat') +
      marchew(78, 66, 0.5, -30) + brokul(94, 68, 0.72) + pomidor(116, 70, 0.72) + R(76, 102, 8, 30, 4, 'i-brzos', ' opacity=".7"') +
      pomidor(34, 148, 1) + brokul(204, 140, 1.05) + marchew(210, 76, 0.75, 24) + blysk(36, 56, 0.85)),
    smacznego: scena(tlo() + cien(120, 162, 90) +
      talerz(120, 98, 60) +
      // neutralnie: pod pokrywą, bo ten ekran pokazuje się po każdym daniu (także po deserze czy koktajlu)
      P('M78 114c0-27 19-45 42-45s42 18 42 45z', 'i-akc') + R(72, 111, 96, 9, 4.5, 'i-granat') + C(120, 66, 7, 'i-granat') + L('M90 104c2-13 10-22 21-24', 's-biel', 3.5) + widelec(36, 102, 1.1) + lyzka(204, 102, 1.1) + ptak(172, 52, 16) +
      blysk(58, 36, 1) + blysk(206, 34, 0.7, 'i-akc') + lisc(186, 154, -20, 0.9, 'i-ziel2') + lisc(58, 154, -160, 0.9)),
    postepyBezDanych: scena(tlo() + cien(118, 164, 92) +
      R(92, 26, 120, 86, 12, 'i-biel') + L('M106 46h92M106 66h92M106 86h92', 's-kontur', 1.5) + L('M108 90l24-14 22 6 22-24 20-8', 's-akc', 4, ' stroke-dasharray="3 9"') + C(108, 90, 5.5, 'i-akc') + C(196, 50, 5.5, 'i-biel') + L('M196 44.5a5.5 5.5 0 1 1-.1 0', 's-akc', 2.5) +
      R(34, 88, 100, 74, 18, 'i-granat') + R(40, 94, 88, 62, 13, 'i-granat2') + P('M62 122a22 22 0 0 1 44 0z', 'i-biel') + L('M84 120l9-11', 's-akc', 3) + C(84, 121, 3, 'i-granat') + R(56, 134, 19, 11, 5.5, 'i-biel2') + R(93, 134, 19, 11, 5.5, 'i-biel2') +
      G(162, 142, 1, 0, C(0, 0, 21, 'i-zolty') + C(0, 0, 8, 'i-zolty2') + P('M0 13h44v8H0z', 'i-zolty') + L('M10 14v4M18 14v4M26 14v4M34 14v4', 's-granat', 1.4)) +
      jablko(214, 140, 0.85, 'i-ziel2') + blysk(50, 46, 0.9)),
    wydatkiBezParagonow: scena(tlo() + cien(114, 164, 80) +
      P('M70 24q0-8 8-8h72q8 0 8 8v136l-11-7-11 7-11-7-11 7-11-7-11 7-11-7-11 7z', 'i-biel') +
      R(92, 30, 44, 7, 3.5, 'i-akc') + [52, 68, 84].map(y => R(82, y, 40, 5, 2.5, 'i-kontur') + R(134, y, 12, 5, 2.5, 'i-biel2')).join('') + L('M82 104h64', 's-kontur', 2, ' stroke-dasharray="4 6"') + R(82, 118, 26, 8, 4, 'i-granat') + R(122, 118, 24, 8, 4, 'i-granat') +
      [154, 145, 136].map(y => E(188, y + 6, 22, 7, 'i-chleb') + E(188, y + 2, 22, 7, 'i-zolty')).join('') + E(188, 137.5, 13, 3.6, 'i-zolty2') +
      L('M57 134l-22 22', 's-granat', 11) + C(70, 118, 24, 'i-brzos2', ' opacity=".55"') + L('M70 94a24 24 0 1 1-.1 0', 's-granat', 7) + L('M57 112q3-8 11-9', 's-biel', 3.5) +
      marchew(188, 66, 0.75, 30) + blysk(40, 50, 0.85) + blysk(204, 104, 0.6)),
    synchronizacja: scena(tlo() + cien(120, 166, 94) +
      telefon(62, 98, -7, wierszeTel()) + telefon(178, 98, 7, wierszeTel()) +
      L('M103 70q17-14 34 0', 's-akc', 4.5) + L('M129 70l9 1 1-9', 's-akc', 4.5) + L('M137 126q-17 14-34 0', 's-ziel', 4.5) + L('M111 126l-9-1-1 9', 's-ziel', 4.5) +
      P('M120 108C108 100 107 90 113 87q5-2 7 4 2-6 7-4c6 3 5 13-7 21z', 'i-akc') + blysk(120, 30, 0.9) + lisc(18, 40, -20, 0.8, 'i-ziel2') + blysk(222, 30, 0.6)),
    brakWynikow: scena(tlo() + cien(116, 162, 76) +
      talerz(108, 92, 56) + L('M94 92h.1M122 92h.1', 's-kontur', 8) + L('M96 114q12-9 24 0', 's-kontur', 4) +
      L('M172 126l30 28', 's-granat', 13) + C(154, 108, 28, 'i-brzos2', ' opacity=".55"') + L('M154 80a28 28 0 1 1-.1 0', 's-granat', 8) + L('M139 100q3-9 13-11', 's-biel', 4) +
      lisc(150, 118, -30, 1.1) + blysk(50, 38, 0.85) + blysk(196, 52, 0.65)),

    // ── małe: pory posiłków i meal prep (64×64) ──
    sniadanie: mala(C(32, 32, 30, 'i-tlo') + tost(24, 30, 0.85, -10) + jajko(39, 40, 0.9, 8)),
    drugieSniadanie: mala(C(32, 32, 30, 'i-tlo') + cytryna(42, 42, 0.62, -30) + jablko(28, 33, 1.05)),
    obiad: mala(C(32, 32, 30, 'i-tlo') + talerz(32, 32, 24) + obiad(32, 32, 0.6)),
    koktajl: mala(C(32, 32, 30, 'i-tlo') + L('M37 26l6-19 8-2', 's-granat', 3.5) + P('M18 18h28l-4 34q-1 5-6 5h-8q-5 0-6-5z', 'i-biel') + P('M20.5 27h23l-3 24q-.5 3-4 3h-9q-3.500 0-4-3z', 'i-brzos') + C(27, 36, 2.4, 'i-brzos2') + C(35, 44, 2, 'i-brzos2') + C(46, 20, 7, 'i-czerw') + lisc(45, 15, -40, 0.45)),
    deser: mala(C(32, 32, 30, 'i-tlo') + C(23, 30, 9, 'i-biel') + C(40, 30, 9, 'i-biel') + C(32, 26, 11, 'i-biel') + C(32, 15, 5.5, 'i-czerw') + lisc(34, 12, -30, 0.45) + C(24, 30, 2.6, 'i-granat2') + C(39, 27, 2.6, 'i-granat2') + C(33, 31, 2.6, 'i-czerw') + P('M12 33h40q-2 18-20 18T12 33z', 'i-akc') + R(24, 50, 16, 5, 2.5, 'i-akc2')),
    mealPrep: mala(C(32, 32, 30, 'i-tlo') + [[12, 14, 'i-ziel2'], [18, 34, 'i-brzos']].map(([x, y, c]) => R(x, y + 5, 36, 16, 5, 'i-biel') + R(x + 3, y + 9, 17, 9, 3, c) + R(x + 22, y + 9, 11, 9, 3, 'i-zolty2') + R(x - 2, y, 40, 7, 3.5, 'i-granat')).join(''))
  };
})();
