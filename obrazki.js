'use strict';
/* Generowane ilustracje dań (SVG rysowany w kodzie). Kształt i kolory zależą od nazwy i typu dania,
   więc nowe dania z bazy dostają obrazek automatycznie. Żadnych plików ze zdjęciami. */
const Obr = (() => {
  const norm = s => String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const hash = s => { let x = 2166136261; for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };
  const pick = (n, tab, def) => { for (const [re, c] of tab) if (re.test(n)) return c; return def; };
  const dots = (pts, c, r = 2.2) => pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('');
  const OBR = '#0003';

  // ── wspólne klocki ──
  const O = (x, y, rx, ry, c, ex = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"${ex}/>`;
  const K = (d, c, w = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const F = (d, c, ex = '') => `<path d="${d}" fill="${c}"${ex}/>`;
  const Q = (x, y, w, h, r, c, ex = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"${ex}/>`;
  const obrys = ` stroke="${OBR}" stroke-width="1"`;

  // Dodatek na słodko: z nazwy i składników, w kilku miejscach wokół punktu (x, y).
  const DODATKI = {
    malina: (x, y) => dots([[x - 2, y], [x + 2, y - .5], [x, y - 2.6], [x, y + 2]], '#c8305c', 2),
    truskawka: (x, y) => F(`M${x - 4} ${y - 1}q4-4 8 0q-1 5-4 7q-3-2-4-7z`, '#e0455e') + K(`M${x - 2} ${y - 3}l2 2 2-2`, '#5c9a3c', 1.4),
    jagoda: (x, y) => dots([[x - 3, y], [x + 2.5, y - 1.5], [x + 1, y + 2.5]], '#46488f', 2.4),
    banan: (x, y) => O(x, y, 4.2, 3.4, '#f7e08a', obrys) + O(x, y, 1.4, 1.1, '#d9bb5c'),
    jablko: (x, y) => F(`M${x - 5} ${y + 2}q5-10 10 0z`, '#f6e7b0', ` stroke="#b8432f" stroke-width="1.4"`),
    mango: (x, y) => Q(x - 4, y - 2, 4, 4, 1, '#f5a82c') + Q(x + 1, y - 3, 4, 4, 1, '#f8bc4a') + Q(x - 1, y + 1, 4, 4, 1, '#e8931c'),
    owoce: (x, y) => dots([[x - 3, y]], '#c8305c', 2.4) + dots([[x + 2, y - 2]], '#46488f', 2.4) + dots([[x + 2, y + 2]], '#e0455e', 2.2),
    ananas: (x, y) => dots([[x, y]], '#f4cd3f', 4) + dots([[x, y]], '#fff3c4', 1.3),
    orzech: (x, y) => O(x - 2, y, 3, 2.2, '#a8743c', ` transform="rotate(30 ${x - 2} ${y})"`) + O(x + 3, y + 1, 2.6, 2, '#8d5d2c', ` transform="rotate(-25 ${x + 3} ${y + 1})"`),
    granola: (x, y) => dots([[x - 3, y], [x + 1, y - 2], [x + 3, y + 1], [x - 1, y + 2]], '#c98a3a', 1.8),
    pistacja: (x, y) => O(x - 2, y, 2.8, 2, '#6d9440') + O(x + 3, y - 1, 2.4, 1.8, '#86ab4e'),
    kokos: (x, y) => K(`M${x - 5} ${y}l3-1M${x - 1} ${y + 2}l3 1M${x + 1} ${y - 2}l3-1M${x + 4} ${y + 1}l2-1`, '#fffdf6', 1.6),
    czekolada: (x, y) => Q(x - 4, y - 2, 4, 4, .8, '#4a2b1c', ` transform="rotate(18 ${x - 2} ${y})"`) + Q(x + 1, y - 1, 4, 4, .8, '#5c3624', ` transform="rotate(-20 ${x + 3} ${y + 1})"`),
    daktyl: (x, y) => O(x - 2, y, 3.6, 2.2, '#6e3a1f', ` transform="rotate(-30 ${x - 2} ${y})"`) + O(x + 3, y + 1, 3, 2, '#854a28'),
    kawa: (x, y) => O(x - 2.5, y, 2.4, 3.2, '#4a2b1c') + K(`M${x - 2.5} ${y - 3}q1.5 3 0 6`, '#c9a179', .9) + O(x + 3, y + 1, 2.2, 2.9, '#5c3624'),
    chia: (x, y) => dots([[x - 4, y], [x - 1, y + 2], [x + 1, y - 1.5], [x + 4, y + 1], [x + 2, y + 3]], '#3c3a36', 1),
    miod: (x, y) => K(`M${x - 5} ${y - 1}q2.5 3 5 0t5 0`, '#e9a11f', 1.8),
    cynamon: (x, y) => Q(x - 6, y - 1.5, 12, 3, 1.5, '#9a5b2e', ` transform="rotate(-24 ${x} ${y})"`),
    cytryna: (x, y) => `<circle cx="${x}" cy="${y}" r="4.6" fill="#f6dc4a" stroke="#d9b21e" stroke-width="1"/>` + K(`M${x - 3} ${y}h6M${x} ${y - 3}v6`, '#fff6b8', 1),
    mieta: (x, y) => F(`M${x} ${y}q1-6 7-5q0 6-7 5z`, '#5c9a3c')
  };
  // kolejność = ważność: najpierw to, co w nazwie
  const WZOR_DOD = [['pistacja', /pistacj/], ['kokos', /kokos|wiorki/], ['kawa', /kaw|latte/], ['daktyl', /daktyl/], ['czekolada', /czekolad|snickers|kakao|ciasteczk/], ['cynamon', /cynamon|churros/], ['cytryna', /cytryn|sernikow/],
    ['malina', /malin/], ['truskawka', /truskaw/], ['jagoda', /jagod|borow/], ['mango', /mango|tropikal/], ['ananas', /ananas|colada/], ['jablko', /jablk|jablek/], ['banan', /banan/], ['owoce', /owoc/],
    ['orzech', /orzech/], ['granola', /granol|owsian|platk/], ['chia', /chia/], ['miod', /miod/]];
  const dodatki = (n, tx, ile) => { const w = []; for (const zr of [n, tx]) for (const [k, re] of WZOR_DOD) if (re.test(zr) && !w.includes(k)) w.push(k); return w.slice(0, ile); };
  const ulozone = (lista, miejsca) => lista.map((k, i) => miejsca[i] ? DODATKI[k](...miejsca[i]) : '').join('');

  // Kolor masy: od smaku w nazwie, potem od odżywki w składnikach.
  const smak = (n, tx) => pick(n, [
    [/pistacj.*czekol/, '#93944a'], [/pistacj.*kokos/, '#c4d79a'], [/pistacj.*latte/, '#a99a62'], [/pistacj.*daktyl/, '#a3a455'], [/pistacj/, '#a9c46c'],
    [/kokos.*czekol/, '#8a604a'], [/kokos.*banan/, '#f2dea0'], [/kokos.*owoc.*miod/, '#e7aeb8'], [/kokos.*colada/, '#f6dd85'], [/kokos/, '#f3ead2'],
    [/karmel/, '#cb8a3a'], [/kaw|latte/, '#ab7c52'], [/snickers/, '#8a5a3c'], [/ciasteczk/, '#9c7355'], [/banan.*czekol/, '#7d5238'], [/czekoladow.*owoc/, '#7f4248'],
    [/owocow.*kakao/, '#94485c'], [/kakao|czekolad/, '#84553b'], [/cynamon|churros/, '#d3a467'], [/jablk|jablek/, '#dbd383'], [/sernik|cytryn/, '#f4dd68'], [/tropikal|mango/, '#f4a434'],
    [/orzechowy z platk/, '#c29a66'], [/malin/, '#d9517c'], [/truskaw/, '#ec6b7e'], [/jagod|borow/, '#7a5aac']],
    pick(tx, [[/truskawkow|owocowo-banan/, '#ee8290'], [/biala czekolada-malina/, '#e27d9c'], [/jagodow/, '#9a6fb5'], [/banan/, '#ecca74'], [/owoc/, '#cb6a8e'], [/miod/, '#e8b95a']], '#efe3c6'));

  const szklanka = (n, tx) => {
    n = n.replace(/bez owocow/g, '');
    const c = smak(n, tx), dd = dodatki(n, tx, 3);
    const polewa = /czekol|snickers/.test(n) && /pistacj|owoc/.test(n) ? '#5c3624' : /karmel|miod/.test(n) ? '#e09a24' : '';
    const pianka = /kaw|latte|colada|kokos|sernik|bananow|wanili/.test(n);
    return `<path d="M19 14h26l-3 39a4 4 0 0 1-4 3H26a4 4 0 0 1-4-3z" fill="#fff" fill-opacity=".55" stroke="${OBR}"/>
      <path d="M20.2 23h23.6l-2.1 29.6a3 3 0 0 1-3 2.4H25.3a3 3 0 0 1-3-2.4z" fill="${c}"/>
      ${pianka ? F('M20.2 23h23.6l-.5 7q-4 3-7 0t-6 0t-6 0q-2 2-3.600 0z', '#fffaf0', ' fill-opacity=".75"') : ''}
      ${polewa ? K('M24 26q6 6 2 12t3 12M38 27q-4 7 1 12t-2 11', polewa, 1.8) : ''}
      ${O(32, 23, 11.8, 2.6, c)}${O(32, 23, 11.8, 2.6, '#fff', ' fill-opacity=".25"')}
      <rect x="37" y="4" width="3.6" height="28" rx="1.8" fill="#e9e5dd" stroke="${OBR}" transform="rotate(14 39 18)"/>
      ${ulozone(dd, [[27, 21], [44, 16], [31, 43]])}`;
  };

  // ── naczynia ──
  const miska = (c, ozd, gorace) => `
    <path d="M9 30a23 23 0 0 0 46 0z" fill="#f6f2ea" stroke="${OBR}"/>
    <ellipse cx="32" cy="30" rx="23" ry="7" fill="#fff" stroke="${OBR}"/>
    <ellipse cx="32" cy="30" rx="19.5" ry="5.4" fill="${c}"/>${ozd}
    ${gorace ? `<g fill="none" stroke="${OBR}" stroke-width="2" stroke-linecap="round"><path d="M24 22q-3-4 0-8q3-4 0-7"/><path d="M33 22q-3-4 0-8q3-4 0-7"/><path d="M42 22q-3-4 0-8q3-4 0-7"/></g>` : ''}`;
  // miska widziana z góry: kasze na mleku, owsianki, sałatki, skyr, gulasze
  const okragla = (brzeg, c, ozd) => `<circle cx="32" cy="33" r="25" fill="${brzeg}" stroke="${OBR}"/><circle cx="32" cy="33" r="19.5" fill="${c}"/>${ozd}`;
  const talerz = tresc => `<circle cx="32" cy="33" r="25" fill="#fff" stroke="${OBR}"/><circle cx="32" cy="33" r="18.5" fill="none" stroke="${OBR}" stroke-opacity=".5"/>${tresc}`;
  const RYZ = dots([[24, 26], [28, 23], [33, 24], [25, 31], [30, 29], [35, 28], [29, 35], [23, 36], [27, 40], [34, 34], [33, 40], [22, 30]], '#fffdf4', 2.6);

  // słoik: owsianka nocna, serniczek, pudding, tiramisu
  const sloik = (n, tx) => {
    const dol = /sernik/.test(n) ? '#c98a3a' : /tiramisu/.test(n) ? '#8a5a3c' : /chia/.test(n) ? '#e9e4d2' : '#e2c48a';
    const sr = /sernik/.test(n) ? '#fbf0c4' : /tiramisu/.test(n) ? '#f7ecd2' : '#f6efdf';
    const gora = /malin/.test(n) ? '#d9517c' : /mango/.test(n) ? '#f4a434' : /tiramisu/.test(n) ? '#84553b' : /jablk/.test(n) ? '#dbc274' : '#e8d3a0';
    return Q(17, 14, 30, 42, 8, '#fff', ` fill-opacity=".55" stroke="${OBR}"`) + Q(20, 42, 24, 11, 4, dol) + Q(20, 31, 24, 12, 1, sr) + Q(20, 22, 24, 10, 3, gora) +
      (/chia/.test(n) ? DODATKI.chia(28, 36) + DODATKI.chia(37, 45) : '') + (/tiramisu/.test(n) ? Q(20, 37, 24, 3, 0, '#8a5a3c') : '') + Q(18, 8, 28, 7, 3, '#33446b') + ulozone(dodatki(n, tx, 2), [[27, 22], [38, 22]]);
  };

  // kasze na mleku, owsianki, jaglanka, kuskus na słodko
  const kasza = (n, tx) => {
    const baza = /czekolad|kakao/.test(n) ? '#9a6a4c' : /jaglan/.test(n) ? '#f3d577' : /gryczan/.test(n) ? '#b98f62' : /ryz na/.test(n) ? '#fbf6e6' : /manna/.test(n) ? '#f8ecc4' : /kuskus/.test(n) ? '#f0d796' : '#e9d2a2';
    const ziarna = dots([[22, 33], [27, 44], [38, 45], [43, 33], [33, 36], [25, 25], [40, 24]], '#000', 1.1).replace(/fill="#000"/g, 'fill="#000" fill-opacity=".12"');
    return okragla('#f6f2ea', baza, ziarna + (/ryz na/.test(n) ? RYZ.replace(/#fffdf4/g, '#fff') : '') + (/twarog|twarozk/.test(n) ? dots([[25, 40], [29, 43], [24, 45]], '#fffdf6', 3) : '') + ulozone(dodatki(n, tx, 3), [[27, 27], [39, 33], [30, 41]]));
  };

  // skyr, mus, serek: jasny lub czekoladowy krem w miseczce
  const krem = (n, tx) => {
    const c = /mus czekol|snickers|czekoladowy ze skyr|skyr czekol/.test(n) ? '#84553b' : '#fbf7ee';
    return okragla('#c9d2e4', c, K('M20 34q6-10 14-6t10 2', c === '#fbf7ee' ? '#e6dfcd' : '#a8775a', 2.2) + ulozone(dodatki(n, tx, 3), [[26, 27], [39, 32], [28, 41]]));
  };

  const serek = n => okragla('#c9d2e4', '#fbf7ee', dots([[24, 27], [29, 24], [35, 26], [25, 34], [31, 31], [38, 32], [22, 40], [30, 39], [37, 40], [41, 25]], '#fff', 3.2).replace(/fill="#fff"/g, 'fill="#fffefb" stroke="#d9d2bf" stroke-width=".8"') +
    (/szczypior|rzodkiew/.test(n) ? K('M25 30l3 2M34 36l3-2M30 24l2-2', '#5c9a3c', 2) + dots([[40, 39]], '#d8466e', 4) + dots([[40, 39]], '#fbe9ee', 2.4) : '') +
    (/szynk/.test(n) ? F('M33 40q8-6 14-2q-4 8-14 2z', '#e89aa0') : '') + (/jajk/.test(n) ? jajko(39, 29) : '') + (/awokado/.test(n) ? O(25, 41, 7, 4.5, '#8ab84a', ' transform="rotate(-20 25 41)"') + O(25, 41, 3, 2, '#d9e79a') : '') + (/orzech/.test(n) ? DODATKI.orzech(27, 30) : '') + (/pieczyw|chleb/.test(n) ? Q(36, 42, 15, 10, 3, '#d9a65e', obrys) : ''));

  const jajko = (x, y, r = 5.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fffdf6" stroke="${OBR}"/><circle cx="${x}" cy="${y}" r="${r * .46}" fill="#f2b72c"/>`;
  const jajkaFasz = () => talerz([[24, 26], [39, 30], [28, 41]].map(([x, y]) => O(x, y, 9, 7, '#fffdf6', obrys) + O(x, y, 4.4, 3.4, '#f2c04a') + K(`M${x - 2} ${y - 1}l3 1`, '#5c9a3c', 1.4)).join('') + Q(38, 40, 13, 9, 2.5, '#d9a65e', obrys));

  // placki, naleśniki, syrniki, placuszki
  const placki = (n, tx) => {
    const wytr = /cukini/.test(n);
    const c = wytr ? '#c8b25c' : '#e3ad5c';
    if (/nalesnik/.test(n)) return talerz(F('M13 40q4-17 22-20l12 8q-10 16-34 12z', '#efc77e', obrys) + F('M18 38q6-12 18-14l8 5q-9 10-26 9z', '#f6d99c') + O(31, 32, 7, 3.5, '#fffaf0') + ulozone(dodatki(n, tx, 2), [[39, 27], [24, 34]]));
    const jeden = y => F(`M17 ${y}v3c0 4 7 6 15 6s15-2 15-6v-3z`, wytr ? '#a39040' : '#c48a3e') + O(32, y, 15, 6, c, obrys);
    return talerz(jeden(39) + jeden(33) + jeden(27) + (wytr ? K('M26 26q6 4 12 0', '#fffaf0', 3) + dots([[29, 25], [36, 27]], '#5c9a3c', 1.6) + dots([[41, 25]], '#e89aa0', 3) : F('M24 26q8-5 16 0l-3 2v5q-2 2-3-1v-3l-7 1q-3 1-3-4z', /malin/.test(n) ? '#d9517c' : /jagod/.test(n) ? '#6a55a0' : /dzem/.test(n) ? '#c8305c' : '#fffaf0') + ulozone(dodatki(n, tx, 2), [[28, 23], [38, 24]])));
  };

  const gofry = (n, tx) => {
    const g = (x, y, r) => `<g transform="rotate(${r} ${x + 14} ${y + 14})">${Q(x, y, 28, 28, 6, '#e3ad5c', obrys)}${[0, 1, 2].map(i => [0, 1, 2].map(j => Q(x + 3.5 + i * 7.5, y + 3.5 + j * 7.5, 6, 6, 1.5, '#c4883a')).join('')).join('')}</g>`;
    return talerz(g(13, 22, -12) + g(23, 17, 10) + O(37, 29, 6, 4, '#fffaf0', obrys) + ulozone(dodatki(n, tx, 2), [[36, 27], [24, 40]]));
  };

  const zupa = n => {
    const c = pick(n, [[/pomidor/, '#d7472f'], [/papryk/, '#e0662a'], [/ogork/, '#b4c47c'], [/dyni/, '#f0a232'], [/brokul/, '#74aa50'], [/kalafior/, '#f3e8c2'], [/szczaw/, '#a9b862'], [/rosol/, '#f1d27a'],
      [/zurek|barszcz/, '#eee4c0'], [/soczewic/, '#e9a352'], [/meksyk/, '#b2432c'], [/cebul/, '#d9aa62'], [/gulasz/, '#a34a2c'], [/serow|gnocchi|zacierk/, '#f1dc96']], '#e7c27a');
    const dod = pick(n, [[/jajk/, dots([[26, 29.5], [38, 30.5]], '#fffaf0', 3) + dots([[26, 29.5], [38, 30.5]], '#f2b72c', 1.4)], [/pulpec/, dots([[25, 30], [32, 28.5], [39, 30.5]], '#8c5a3a', 2.6)],
      [/meksyk/, dots([[25, 30], [37, 31]], '#f4cf3a', 1.8) + dots([[30, 28.5], [41, 29]], '#6e3a2a', 2)], [/cebul/, Q(26, 26, 12, 7, 2, '#e3ad5c', obrys)],
      [/kalafior/, dots([[27, 29], [36, 30]], '#fffdf4', 3)], [/brokul/, dots([[27, 29], [36, 30]], '#3f7a36', 2.6)],
      [/ryz|ziemniak|kasz|zacierk|gnocchi/, dots([[25, 30], [31, 28.5], [38, 30], [34, 31.5]], '#fbf7e8', 1.8)], [/krem|dyni/, '<path d="M24 30q8 -4 16 0" stroke="#fff" stroke-opacity=".7" fill="none" stroke-width="1.6"/>']], dots([[27, 30], [37, 29]], '#7aa84a', 1.5));
    return miska(c, dod + (/kielbas/.test(n) ? dots([[32, 31.5]], '#a24b36', 3) : ''), true);
  };

  // gulasze, chili, curry, leczo, strogonow: ryż lub kasza obok sosu
  const gulasz = n => {
    const sos = /curry|tikka/.test(n) ? '#de8a2c' : /strogonow|smietan|kremow/.test(n) ? '#d9a46a' : /leczo/.test(n) ? '#d65b30' : /dak|slodko|glazur/.test(n) ? '#b9481f' : '#a6402a';
    const dod = /ryz/.test(n) ? '#fffdf4' : /makaron/.test(n) ? '#f0d38a' : /kuskus/.test(n) ? '#ead08e' : /bulgur|kasz/.test(n) ? '#b88c58' : '#fffdf4';
    const kes = /kurczak/.test(n) ? '#e8c08a' : /wieprz|wolow|mielon|carne/.test(n) ? '#6e3a2a' : '#c98f52';
    return talerz(F('M32 15a18 18 0 0 0 0 36q-6-9 0-18t0-18z', dod) + F('M32 15a18 18 0 0 1 0 36q-6-9 0-18t0-18z', sos) +
      dots([[21, 27], [24, 35], [20, 40], [27, 42], [25, 22]], '#000', 1.2).replace(/fill="#000"/g, 'fill="#000" fill-opacity=".13"') +
      [[39, 25], [43, 37], [35, 42]].map(([x, y]) => Q(x - 3.5, y - 3, 7, 6, 2.5, kes)).join('') +
      (/fasol|carne/.test(n) ? dots([[37, 33], [45, 29]], '#5b2418', 2.4) : '') + (/papryk|leczo/.test(n) ? K('M37 20l5 3M41 43l4-3', '#f0b02c', 2.8) : '') + (/ciecierz/.test(n) ? dots([[37, 34], [45, 30], [41, 19]], '#f0cf7a', 2.2) : '') + dots([[36, 29]], '#5c9a3c', 1.8));
  };

  const salatka = (n, tx) => {
    const lisc = (x, y, r, c) => F(`M${x - 9} ${y}q9-11 18 0q-9 8-18 0z`, c, ` transform="rotate(${r} ${x} ${y})"`);
    const bialko = /kurczak/.test(n) ? [[27, 28], [38, 36], [30, 41]].map(([x, y]) => Q(x - 4, y - 2.5, 9, 5, 2.5, '#eab878', ' stroke="#b9813f" stroke-width=".8"')).join('')
      : /tunczyk/.test(n) ? dots([[27, 29], [31, 32], [38, 37], [34, 40]], '#c9957c', 3) : /jajk/.test(n) ? jajko(28, 28) + jajko(37, 39) : /szynk/.test(n) ? [[27, 29], [38, 37]].map(([x, y]) => Q(x - 3, y - 3, 7, 7, 1.5, '#e89aa0')).join('') : '';
    return okragla('#c9d2e4', '#6fa84c', lisc(23, 26, 30, '#8fc162') + lisc(41, 27, -35, '#5c9a3c') + lisc(24, 42, -30, '#8fc162') + lisc(42, 42, 40, '#8fc162') + bialko +
      (/makaron/.test(tx) && /makaron/.test(n) ? [[22, 33], [33, 23], [42, 33], [33, 46]].map(([x, y]) => K(`M${x - 3} ${y}q3-4 6 0`, '#f0d38a', 3)).join('') : '') +
      (/ryzow/.test(n) ? RYZ : '') + (/kuskus|bulgur|kasz/.test(n) ? dots([[21, 36], [24, 33], [34, 24], [44, 34], [31, 46], [35, 44]], '#e6c67c', 2) : '') +
      (/ciecierz/.test(n) ? dots([[21, 34], [34, 24], [44, 35]], '#f0cf7a', 2.6) : '') + (/kukurydz|meksyk/.test(n) ? dots([[21, 33], [33, 22], [44, 38], [30, 46]], '#f4cf3a', 2.3) : '') +
      dots([[34, 31], [44, 31], [22, 38]], '#e0462f', 2.6) + (/feta|grec/.test(n) ? [[33, 36], [39, 23]].map(([x, y]) => Q(x - 3, y - 3, 6, 6, 1, '#fffdf6', obrys)).join('') : ''));
  };

  const pieczywo = (x, y, c, r) => `<g transform="rotate(${r} ${x + 14} ${y + 14})">${Q(x, y, 28, 28, 8, '#d9a65e')}${Q(x + 3, y + 3, 22, 22, 5.5, c)}</g>`;
  const tosty = n => {
    if (/chrupk/.test(n)) return [[9, 19, -10], [22, 33, 6]].map(([x, y, r]) => `<g transform="rotate(${r} ${x + 16} ${y + 9})">${Q(x, y, 33, 19, 4, '#d8a760', obrys)}${dots([[x + 5, y + 5], [x + 11, y + 13], [x + 19, y + 6], [x + 26, y + 13]], '#b57f3c', 1.3)}${Q(x + 7, y + 4, 19, 11, 2, '#f2cf55')}${F(`M${x + 12} ${y + 5}q9-3 13 3q-7 8-13-3z`, '#e89aa0')}</g>`).join('') + DODATKI.orzech(47, 24);
    if (/francusk/.test(n)) return pieczywo(8, 23, '#e8b868', -8) + pieczywo(27, 15, '#eec478', 8) + DODATKI.malina(38, 27) + DODATKI.jagoda(45, 34) + DODATKI.truskawka(20, 34) + DODATKI.miod(30, 42);
    const top = pick(n, [[/hummus/, '#e2c27a'], [/awokado/, '#a9c95c'], [/losos/, '#f08a5d'], [/tunczyk/, '#d8a58f'], [/pasta|pasta jajeczna/, '#f2cf55']], '#f4d97a');
    const na = (x, y) => O(x, y, 9, 7, top) + (/losos/.test(n) ? K(`M${x - 6} ${y - 2}q6-4 12 0`, '#ffd2bd', 1.4) : '') + (/szynk/.test(n) ? F(`M${x - 6} ${y + 2}q7-6 12 0q-6 6-12 0z`, '#e89aa0') : '') + (/jaj/.test(n) && !/pasta/.test(n) ? jajko(x + 1, y - 1, 5.6) : '') + (/rzodkiew/.test(n) ? dots([[x + 4, y - 2]], '#d8466e', 3) + dots([[x + 4, y - 2]], '#fbe9ee', 1.7) : '') + (/pasta|hummus|awokado|tunczyk/.test(n) ? dots([[x - 4, y - 3]], '#5c9a3c', 1.6) : '');
    return pieczywo(7, 23, '#f6e4b4', -8) + na(21, 37) + pieczywo(29, 15, '#f6e4b4', 8) + na(43, 29);
  };

  const bulka = () => F('M10 33a22 16 0 0 1 44 0z', '#c98a48') + dots([[23, 23], [32, 20], [41, 23], [28, 28], [37, 28]], '#f6e4b4', 1.4) + F('M9 33h46l-3 4-4-2-4 2-4-2-4 2-4-2-4 2-4-2-4 2-4-2-4 2z', '#79b046') + Q(11, 36, 42, 4, 2, '#f2cf55') + Q(13, 39, 38, 3.5, 1.7, '#e89aa0') + F('M11 43h42q-2 8-10 8H21q-8 0-10-8z', '#c98a48');
  // długa zapiekanka z bagietki
  const bagietka = n => [[5, 17], [5, 35]].map(([x, y]) => `<g transform="rotate(-12 ${x + 27} ${y + 8})">${Q(x, y, 54, 16, 8, '#d9a65e', obrys)}${Q(x + 4, y + 2, 46, 9, 4.5, '#f4d060')}${dots([[x + 11, y + 6], [x + 24, y + 7], [x + 37, y + 5]], /papryk/.test(n) ? '#d7472f' : '#b79a82', 2.6)}${dots([[x + 18, y + 5], [x + 31, y + 7], [x + 44, y + 6]], /kurczak/.test(n) ? '#e8c08a' : '#e89aa0', 2.6)}${K(`M${x + 7} ${y + 8}l7-5 7 5 7-5 7 5 7-5 5 4`, '#fffaf0', 1.6)}</g>`).join('');

  const burger = () => `<path d="M10 30a22 15 0 0 1 44 0z" fill="#d9954a"/>${dots([[24, 21], [32, 18], [40, 21], [29, 25], [36, 25]], '#f6e4b4', 1.3)}
    <path d="M9 31h46l-3 3.5-4-2-4 2-4-2-4 2-4-2-4 2-4-2-4 2-4-2z" fill="#79b046"/><rect x="10" y="34" width="44" height="6.5" rx="3" fill="#6b3e26"/><path d="M11 40h42l-2 3H13z" fill="#f2c230"/>
    <rect x="10" y="43" width="44" height="9" rx="4.5" fill="#d9954a"/>`;

  const wrap = n => {
    const sr = /tunczyk/.test(n) ? '#c9957c' : /jajecznic/.test(n) ? '#f4d442' : /wolow|burrito/.test(n) ? '#7a4630' : '#e8b06a';
    return `<g transform="rotate(-18 32 32)">${Q(8, 22, 48, 22, 11, '#e8c783', obrys)}${K('M17 24q-4 9 0 18M27 24q-4 9 0 18', '#cfa35c', 1.4)}
      ${O(52, 33, 6.5, 11, '#f3dca4')}${dots([[51, 28], [52, 34]], sr, 3)}${dots([[53, 39], [50, 38]], /fasol|burrito/.test(n) ? '#5b2418' : '#e0462f', 2.2)}${dots([[54, 31], [49, 33]], '#79b046', 2.2)}</g>`;
  };
  const quesadille = () => talerz([[-30, 0], [20, 2], [160, 1]].map(([r]) => `<g transform="rotate(${r} 32 33)">${F('M32 33L22 17q10-6 20 0z', '#e8c783', obrys)}${K('M27 23l10 0', '#c98a3a', 1.6)}${dots([[32, 27]], '#e8b06a', 2.4)}</g>`).join('') + O(43, 40, 6, 5, '#d7472f', obrys));

  const pizza = () => `<circle cx="32" cy="32" r="24" fill="#dfa55a"/><circle cx="32" cy="32" r="20.5" fill="#f2c14e"/><circle cx="32" cy="32" r="20.5" fill="#d7472f" fill-opacity=".25"/>
    ${dots([[24, 24], [38, 25], [31, 34], [42, 38], [22, 40], [33, 45]], '#b8342a', 4.2)}${dots([[30, 26], [41, 32], [26, 34], [36, 42], [45, 26]], '#6fa84c', 1.8)}`;

  const jajka = n => {
    const szak = /szakszuk|turecku/.test(n), tur = /turecku/.test(n);
    return `<circle cx="32" cy="34" r="25" fill="#3a3d3b"/><circle cx="32" cy="34" r="21" fill="#4a4e4c"/>
      ${szak ? `<circle cx="32" cy="34" r="17" fill="${tur ? '#f4f0e4' : '#c8402b'}"/>${dots([[26, 30], [38, 33], [30, 40]], '#fffaf0', 6)}${dots([[26, 30], [38, 33], [30, 40]], '#f2b72c', 2.6)}${tur ? dots([[37, 24], [23, 39], [40, 42]], '#d7472f', 2) : ''}${/feta/.test(n) ? dots([[37, 24], [23, 39]], '#fffdf6', 2.8) : ''}`
        : `<path d="M16 34a16 14 0 0 1 32 0a16 12 0 0 1-32 0z" fill="#f4d442"/>${dots([[24, 31], [32, 28], [39, 33], [28, 37], [36, 38]], '#fbe784', 3.6)}${/szynk/.test(n) ? dots([[30, 33], [40, 36]], '#e89aa0', 2.6) : ''}${/feta|ser/.test(n) ? dots([[25, 36], [36, 29]], '#fffdf6', 2) : ''}${/szpinak|cukini|warzyw/.test(n) ? dots([[26, 35], [35, 31], [33, 40]], '#5c9a3c', 2.2) : ''}${/papryk|warzyw/.test(n) ? dots([[22, 34], [41, 30]], '#d7472f', 2) : ''}`}`;
  };

  // zapiekanki w naczyniu i lasagne
  const zapiekanka = n => Q(8, 17, 48, 34, 9, '#33446b') + Q(12, 21, 40, 26, 5, /lasagne/.test(n) ? '#c8402b' : '#e3a441') +
    (/lasagne/.test(n) ? [24, 33, 42].map(y => Q(14, y - 2, 36, 5, 2, '#f4d878')).join('') + dots([[22, 30], [38, 39], [44, 30]], '#8c3a26', 2)
      : /ziemniacz/.test(n) ? [[19, 27], [29, 26], [39, 27], [45, 34], [23, 36], [33, 35], [18, 42], [29, 43], [40, 42]].map(([x, y]) => O(x, y, 5.5, 4.2, '#f6df8c', ' stroke="#c99a34" stroke-width=".8"')).join('')
        : [[18, 28], [28, 26], [40, 29], [22, 40], [33, 38], [43, 41]].map(([x, y]) => K(`M${x - 4} ${y}q4-5 8 0`, '#f8e3a0', 3.4)).join('') + dots([[24, 33], [37, 33], [46, 34], [29, 43]], '#c8402b', 2.4) + (/cukini/.test(n) ? dots([[34, 27], [17, 36], [39, 44]], '#6fa84c', 3) : ''));

  const golabki = () => talerz(O(32, 33, 18, 16, '#c8402b') + [[25, 28], [39, 30], [31, 41]].map(([x, y]) => O(x, y, 9.5, 6.5, '#a9c46c', ' stroke="#6d9440" stroke-width="1"') + K(`M${x - 6} ${y}q6-4 12 0M${x} ${y - 5}v10`, '#dcebb0', 1)).join(''));

  const kluski = (x, y) => F(`M${x - 17} ${y + 6}q17-20 34 0q-17 12-34 0z`, '#f0d38a') + K(`M${x - 13} ${y + 3}q12-10 26 0M${x - 11} ${y + 7}q10-6 22 0M${x - 8} ${y - 2}q8-6 16 0`, '#d8b560', 1.5);
  const makaron = n => talerz(kluski(32, 33) +
    (/bolognese|klopsik/.test(n) ? O(32, 28, 9, 5.5, '#c8402b') + (/klopsik/.test(n) ? dots([[26, 27], [33, 24], [39, 29]], '#7a4630', 4) : dots([[29, 27], [34, 29], [36, 26]], '#8c3a26', 2))
      : /pesto/.test(n) ? O(32, 28, 8, 5, '#6fa84c') + dots([[41, 33], [23, 34]], '#e0462f', 3)
      : /pad thai|orzeszk/.test(n) ? dots([[27, 28], [38, 32], [33, 38]], '#c98a3a', 2.2) + K('M22 41l8-3', '#5c9a3c', 2.4) + F('M42 40a7 7 0 0 1 9-6z', '#a9c95c')
      : /smietan|kremow|szpinak/.test(n) ? O(32, 28, 9, 5, '#f8f1dc') : O(32, 28, 9, 5, '#c8402b')) +
    (/kurczak/.test(n) ? [[27, 26], [37, 29]].map(([x, y]) => Q(x - 4, y - 3, 8, 6, 2.5, '#eab878', ' stroke="#b9813f" stroke-width=".8"')).join('') : '') +
    (/pieczark/.test(n) ? F('M36 36q5-7 10 0h-3v4h-4v-4z', '#b79a82') : '') + (/cukini|szpinak/.test(n) ? dots([[24, 36], [42, 27]], '#5c9a3c', 2.6) : ''));

  const ryba = n => {
    const f = /losos/.test(n) ? '#f08a5d' : /paluszk/.test(n) ? '#dca03c' : '#f4ecda';
    const cytr = `<circle cx="46" cy="23" r="5.5" fill="#f4e04a"/><path d="M46 17.5v11M40.5 23h11" stroke="#fff" stroke-opacity=".6"/>`;
    const obok = /frytk/.test(n) ? K('M36 46l9-7M41 47l8-6M31 47l9-6', '#f1c84b', 3.2) : /ryz/.test(n) ? dots([[25, 43], [30, 45], [35, 44], [28, 48], [40, 45]], '#fffdf4', 3).replace(/fill="#fffdf4"/g, 'fill="#fffdf4" stroke="#d9d2bf" stroke-width=".7"') : /kuskus/.test(n) ? dots([[24, 43], [28, 46], [33, 44], [37, 47], [41, 43]], '#ead08e', 2.6) : dots([[24, 44], [31, 46], [38, 44]], '#f3e3a0', 3.8);
    if (/paluszk/.test(n)) return talerz([20, 27, 34].map(y => `<g transform="rotate(-18 27 ${y})">${Q(16, y, 24, 6, 3, f, ' stroke="#a8701e" stroke-width=".8"')}</g>`).join('') + obok + dots([[46, 31]], '#f0b02c', 4) + DODATKI.mieta(43, 27));
    return talerz((/pomidor/.test(n) ? O(29, 31, 19, 11, '#d7472f') : '') + `<g transform="rotate(-20 30 30)">${F('M13 29q17-11 34 0q-3 8-17 8q-13 0-17-8z', f, obrys)}${/losos/.test(n) ? K('M18 29q12-6 24 0M20 33q10-4 20 0', '#ffd2bd', 1.4) : ''}</g>` + obok +
      (/brokul/.test(n) ? dots([[43, 37], [47, 33]], '#3f7a36', 4) : '') + (/cukini|surowk/.test(n) ? dots([[44, 36]], /surowk/.test(n) ? '#f0932c' : '#8ab84a', 4) : '') + (/teriyaki/.test(n) ? K('M20 31l20-7', '#7a3a18', 2.4) : cytr));
  };

  // talerz z mięsem: TYLKO gdy mięso jest w nazwie dania
  const mieso = n => {
    const dr = /kurczak|indyk|gyros/.test(n);
    const dod = pick(n, [[/ryz/, '#fffdf4'], [/kasz|bulgur/, '#b88c58'], [/kuskus/, '#ead08e'], [/batat/, '#e58a34'], [/ziemniak|puree/, '#f4e4a2']], '#f4e4a2');
    const mie = /pulpet/.test(n) ? [[22, 26], [28, 34], [21, 39]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#8c5a3a"/>` + O(x - 2, y - 2, 2, 1.4, '#c28a62')).join('')
      : /kotlet|kotlec/.test(n) ? O(23, 26, 9, 7, '#8c5a3a') + O(27, 37, 8, 6, '#7a4a2e') + K('M18 25l9 3', '#b9805a', 1.6)
      : dr ? [[20, 24, -30], [27, 30, -20], [22, 36, -35]].map(([x, y, r]) => Q(x - 4, y - 3, 13, 7, 3.5, '#d9a15a', ` transform="rotate(${r} ${x} ${y})" stroke="#a86e2e" stroke-width="1"`)).join('')
      : [[22, 26], [28, 32], [23, 38]].map(([x, y]) => O(x, y, 7, 5.5, '#8c5a3a') + O(x, y, 3.6, 2.6, '#c98a72')).join('');
    return talerz(mie + (/frytk/.test(n) ? K('M37 40l9-9M42 43l8-7M34 45l9-9M45 28l5 4', '#f1c84b', 3.4) : dots([[39, 27], [44, 32], [38, 34], [44, 40], [37, 41]], dod, 3.6).replace(/"\/>/g, '" stroke="#0002"/>')) +
      dots([[31, 45], [27, 46]], '#6fae4f', 3) + (/musztard/.test(n) ? K('M19 24q6 6 12 12', '#d9a520', 2.2) : '') + dots([[33, 22]], '#e0462f', 2.6));
  };

  // miska z ryżem lub kaszą i dodatkami
  const bowl = n => okragla('#c9d2e4', /gryczan/.test(n) ? '#b98f62' : '#f8f3e2', RYZ.replace(/#fffdf4/g, /gryczan/.test(n) ? '#a87c50' : '#fff') +
    (/losos/.test(n) ? [[36, 24], [40, 29]].map(([x, y]) => Q(x - 4, y - 4, 9, 9, 2.5, '#f08a5d')).join('') : /jajk/.test(n) ? jajko(39, 27, 7) : '') + (/szynk/.test(n) ? F('M34 42q8-9 14-4q-4 9-14 4z', '#e89aa0') : '') + (/awokado/.test(n) ? K('M36 40q6 6 12-2', '#8ab84a', 5) : '') + dots([[24, 45], [28, 47]], '#6fa84c', 2.6));

  const owocPiecz = n => talerz(/ananas/.test(n) ? [[24, 29], [40, 39]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="#f4cd3f" stroke="#c8961a"/><circle cx="${x}" cy="${y}" r="3.4" fill="#fff"/>${K(`M${x - 8} ${y - 4}l12 12M${x - 4} ${y - 8}l12 12`, '#c8761a', 1.4)}`).join('') + DODATKI.orzech(40, 25) + DODATKI.miod(24, 45)
    : [[23, 36], [41, 32]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="#c8503a"/><circle cx="${x}" cy="${y - 3}" r="6.5" fill="#f6e7b0"/><circle cx="${x}" cy="${y - 4}" r="3.6" fill="#fffdf6"/>${K(`M${x} ${y - 11}q0-4 3-6`, '#5b3a1e', 1.8)}`).join('') + DODATKI.orzech(32, 45) + DODATKI.cynamon(32, 20));
  const sernikKok = (n, tx) => talerz(`${F('M14 28v13q0 9 18 9t18-9V28z', '#c9d2e4', obrys)}${O(32, 28, 18, 8, '#f6d77a', obrys)}${O(32, 28, 13, 5, '#fbe7a4')}` + DODATKI.malina(27, 26) + DODATKI.jagoda(37, 28) + DODATKI.mieta(33, 23));
  const lody = () => F('M11 36h42q-2 18-21 18T11 36z', '#c9d2e4', obrys) + `<circle cx="23" cy="31" r="10" fill="#e88aa4"/><circle cx="41" cy="31" r="10" fill="#9a6fb5"/><circle cx="32" cy="22" r="10.5" fill="#fbf3e6" stroke="${OBR}"/>` + DODATKI.malina(30, 14) + DODATKI.mieta(33, 13);

  const neutralna = () => okragla('#c9d2e4', '#f1e6cc', dots([[25, 28], [37, 27], [31, 36], [40, 38], [24, 40]], '#d8c18a', 3) + DODATKI.mieta(29, 31));

  function rysuj(d) {
    const n = norm(d.nazwa), typ = d.typ || '';
    const tx = norm((d.skladniki || []).map(i => (i.produkt || '') + ' ' + (i.nazwa || '')).join(' '));
    const h0 = hash(d.id || d.nazwa);
    let t, grupa;
    const g = (k, v) => { grupa = k; t = v; };
    if (typ === 'koktajl' || typ === 'koktajl_maly') g('koktajl', szklanka(n, tx));
    else if (/nalesnik|syrnik|plack|placusz/.test(n)) g('slodkie', placki(n, tx));
    else if (/gofr/.test(n)) g('slodkie', gofry(n, tx));
    else if (/sloik|szklank|serniczek|overnight|owsianka nocna|pudding/.test(n)) g('slodkie', sloik(n, tx));
    else if (/sernik/.test(n)) g('slodkie', sernikKok(n, tx));
    else if (/lody/.test(n)) g('slodkie', lody());
    else if (/pieczone jablk|ananas/.test(n) && typ === 'deser') g('slodkie', owocPiecz(n));
    else if (/owsian|jaglank|manna|ryz na mleku|na slodko|kuskus na/.test(n) && !/gofr|kurczak/.test(n)) g('slodkie', kasza(n, tx));
    else if (/jajka faszerow/.test(n)) g('jajka', jajkaFasz());
    else if (/^serek wiejski|^twarozek/.test(n)) g('nabial', serek(n));
    else if (/mus |snickers|^skyr|miska skyr/.test(n) || typ === 'deser') g('slodkie', krem(n, tx));
    else if (/pizzow|zapiekanka z budki|zapiekanki z/.test(n)) g('pieczywo', bagietka(n));
    else if (/pizza/.test(n)) g('pieczywo', pizza());
    else if (/burger/.test(n)) g('pieczywo', burger());
    else if (/quesadill/.test(n)) g('pieczywo', quesadille());
    else if (/kebab|bulka|bulce/.test(n)) g('pieczywo', bulka());
    else if (/wrap|tortill|fajitas|burrito/.test(n)) g('pieczywo', wrap(n));
    else if (/salatk/.test(n)) g('warzywa', salatka(n, tx));
    else if (/jajecznic|omlet|szakszuk|frittat|jajka po/.test(n)) g('jajka', jajka(n));
    else if (/kanapk|tost|pieczywo/.test(n)) g('pieczywo', tosty(n));
    else if (typ === 'obiad_zupa' || /^zupa|^krem |rosol/.test(n)) g('zupa', zupa(n));
    else if (/golabk/.test(n)) g('mieso', golabki());
    else if (/lasagne|^zapiekanka/.test(n)) g('makaron', zapiekanka(n));
    else if (/losos|dorsz|ryb|paluszki/.test(n) && !/miska/.test(n)) g('ryba', ryba(n));
    else if (/miska z|bowl/.test(n)) g('ryz', bowl(n));
    else if (/chili|gulasz|curry|tikka|leczo|strogonow|slodko-kwasn|dak galbi|glazur/.test(n) || /kurczak w sosie.*ryz|stir/.test(n)) g('mieso', gulasz(n));
    else if (/makaron|spaghetti|pad thai/.test(n)) g('makaron', makaron(n));
    else if (/kurczak|indyk|gyros|wolow|wieprz|mielon|pulpet|kotlec|kotlet|poledwic/.test(n)) g('mieso', mieso(n));
    else g('inne', neutralna());
    // Spokojne tło zależne od grupy dania.
    const odc = { koktajl: 25, slodkie: 35, jajka: 46, nabial: 215, pieczywo: 36, warzywa: 110, zupa: 30, ryba: 205, ryz: 205, makaron: 42, mieso: 20, inne: 215 }[grupa];
    return `<svg viewBox="0 0 64 64" role="img" aria-label="${(d.nazwa || '').replace(/"/g, '')}" data-rys="${grupa}" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" rx="14" fill="hsl(${odc} 34% 62% / .24)"/><g transform="rotate(${(h0 % 7) - 3} 32 34)">${t}</g></svg>`;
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
  const znaczek = (id, kl) => { const u = foto.get(id); return u ? `<img src="${u}" alt="" loading="lazy" decoding="async">` : null; };
  return {
    foto,
    svg(d) { if (!cache.has(d.id)) cache.set(d.id, rysuj(d)); return cache.get(d.id); },
    wnetrze(d) { return znaczek(d.id) || this.svg(d); },
    html(d, klasa = '') { return `<span class="obr ${klasa} ${foto.has(d.id) ? 'foto' : ''}" data-obr="${String(d.id).replace(/"/g, '')}">${this.wnetrze(d)}</span>`; },
    maFoto: id => foto.has(id),
    async wczytaj() { try { const db = await idb(); await new Promise(ok => { const r = db.transaction('f').objectStore('f').openCursor(); r.onsuccess = () => { const c = r.result; if (c) { foto.set(c.key, c.value); c.continue(); } else ok(); }; r.onerror = ok; }); db.close(); } catch (e) { /* bez IndexedDB zdjęcia po prostu nie działają */ } },
    async dodaj(id, plik) { const u = await zmniejsz(plik); foto.set(id, u); try { await tx('readwrite', s => s.put(u, id)); } catch (e) { return 'tymczasowo'; } return 'ok'; },
    async usun(id) { foto.delete(id); try { await tx('readwrite', s => s.delete(id)); } catch (e) { /* nic */ } }
  };
})();
