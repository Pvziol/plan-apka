'use strict';
// Ikony liniowe (stroke 1.75) zamiast znaków tekstowych w przyciskach.
const SVGI = d => `<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const IK = { x: SVGI('M6 6l12 12M18 6L6 18'), lewo: SVGI('M15 6l-6 6 6 6'), prawo: SVGI('M9 6l6 6-6 6'), dol: SVGI('M6 9l6 6 6-6'), gora: SVGI('M6 15l6-6 6 6'), play: SVGI('M8 5l11 7-11 7z'), pauza: SVGI('M9 5v14M15 5v14'), kropki: '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/></svg>' };
/* Plan żywieniowy — PWA dla pary. Baza dań: data/dania.json (z PDF-ów) + data/dania-dodane.json (dopisywane). */

// ---------- pomocnicze ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LS = {
  get(k, d) {
    try {
      const t = localStorage.getItem(k); if (!t) return d;
      const v = JSON.parse(t);
      if (d !== null && typeof d === 'object') {   // zapisane dane innego typu niż oczekiwany (uszkodzone): wracam do domyślnych, żeby aplikacja się nie wywracała
        if (Array.isArray(d) ? !Array.isArray(v) : (!v || typeof v !== 'object' || Array.isArray(v))) return d;
        if (!Array.isArray(d) && 'ona' in d && 'on' in d) for (const p of ['ona', 'on']) if (!v[p] || typeof v[p] !== typeof d[p]) v[p] = JSON.parse(JSON.stringify(d[p]));
      }
      return v;
    } catch (e) { return d; }
  },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* brak miejsca / tryb prywatny */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* nic */ } }
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
const los = arr => arr[Math.floor(Math.random() * arr.length)];
const tasuj = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const OS = ['ona', 'on'];
const ETY = { ona: 'ONA', on: 'ON' };
const DNI = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
const DNI_KR = ['pon', 'wt', 'śr', 'czw', 'pt', 'sob', 'ndz'];       // „nie” czytało się jak przeczenie
const DNI_OD = ['poniedziałku', 'wtorku', 'środy', 'czwartku', 'piątku', 'soboty', 'niedzieli'];   // „od soboty”
const DNI_NA = ['poniedziałek', 'wtorek', 'środę', 'czwartek', 'piątek', 'sobotę', 'niedzielę'];   // „na sobotę”
const PORA = { sn: '11:00 · śniadanie', m13: '13:00 · koktajl', m13ona: '13:00 · koktajl', m13on: '13:00 · drugie śniadanie', ob: '17:00 · obiad', k18: '~18:00 · koktajl' };
// Śniadanie i obiad można zmienić dla jednej osoby: day.dla[osoba][sn|ob] = id dania. Taka osoba je wtedy w osobnym „slocie” (snona, snon, obona, obon),
// tak jak drugie śniadanie (m13ona / m13on), a druga osoba zostaje przy daniu wspólnym. Obiad na 2 dni jest zawsze wspólny.
const BAZY_OS = ['sn', 'm13', 'ob', 'k18'];   // m13: tylko gdy 13:00 jest wspólne (weekend); w tygodniu każdy ma swoje
const nazwaSl = (b, p) => b === 'm13' ? 'm13x' + p : b + p;      // slot osobnego dania: snona, m13xon, obona, k18on
for (const b of BAZY_OS) for (const o of ['ona', 'on']) PORA[nazwaSl(b, o)] = PORA[b];
const bazaSlotu = sl => /^(sn|ob|k18)(ona|on)$/.test(sl) ? sl.replace(/(ona|on)$/, '') : /^m13x(ona|on)$/.test(sl) ? 'm13' : sl;
const osobaSlotu = sl => { const m = /^(?:sn|ob|k18|m13x)(ona|on)$/.exec(sl); return m ? m[1] : null; };
const dlaOsoby = (day, p, b) => (day && day.dla && day.dla[p] && day.dla[p][b] && !(b === 'ob' && (day.ob2 || !day.ob)) && !(b === 'm13' && !(day.m13 && day.m13.wsp)) && !(b === 'k18' && !day.k18)) ? day.dla[p][b] : null;
const slotOs = (day, p, b) => dlaOsoby(day, p, b) ? nazwaSl(b, p) : b;
const etSlotu = sl => (sl === 'm13ona' || osobaSlotu(sl) === 'ona') ? ' · ONA' : (sl === 'm13on' || osobaSlotu(sl) === 'on') ? ' · ON' : '';
// Podpis posiłku z osobą: „· ONA”, a gdy wspólny posiłek je tylko jedna osoba (druga ma osobne danie), też jej imię.
const etG = g => etSlotu(g.slot) || (BAZY_OS.includes(g.slot) && new Set(g.porcje.map(q => q.p)).size === 1 ? ' · ' + ETY[g.porcje[0].p] : '');
// Wszystkie posiłki dnia jako [slot, id dania], z osobnymi daniami dla jednej osoby.
function slotyDania(day) {
  const out = [], baza = (b, id) => { if (!id) return; if (OS.some(p => !dlaOsoby(day, p, b))) out.push([b, id]); OS.forEach(p => { const o = dlaOsoby(day, p, b); if (o) out.push([nazwaSl(b, p), o]); }); };
  baza('sn', day.sn);
  if (day.m13.wsp) baza('m13', day.m13.wsp); else out.push(['m13ona', day.m13.ona], ['m13on', day.m13.on]);
  baza('ob', day.ob); baza('k18', day.k18);
  return out.filter(x => x[1]);
}
// Jaka część dziennych kcal przypada na posiłek (proporcje z planu w PDF-ach)
const UDZIAL = { ona: { sn: 0.32, m13: 0.19, ob: 0.34, k18: 0.15 }, on: { sn: 0.26, m13: 0.21, ob: 0.28, k18: 0.25 } };
const AKT = [['1.2', 'siedząca (biurko, brak ruchu)'], ['1.375', 'lekka (1–3 treningi / tydz.)'], ['1.55', 'umiarkowana (3–5 treningów)'], ['1.725', 'duża (6–7 treningów)'], ['1.9', 'bardzo duża (praca fizyczna + treningi)']];
const CEL = { redukcja: ['redukcja (−15%)', 0.85, 2.0], utrzymanie: ['utrzymanie', 1.0, 1.8], masa: ['masa (+10%)', 1.1, 1.8] };

const DB = { dania: new Map(), pula: {}, shakeBaza: null, opak: {}, dosypka: null,
  // shake po treningu: kto nie je nabiału (mleka), ma go na wodzie, z kaloriami i białkiem samej odżywki
  get shake() {
    const b = this.shakeBaza; if (!b) return b;
    return Object.fromEntries(Object.entries(b).map(([p, s]) => [p, wykluczProdukt(p, 'mleko 2%') ? Object.assign({}, s, { mleko_ml: 0, kcal: Math.round(s.kcal - s.mleko_ml * 0.5), bialko: Math.round(s.bialko - s.mleko_ml * 0.034) }) : s]));
  },
  set shake(v) { this.shakeBaza = v; } };
let profil = LS.get('profil', null);
let plan = LS.get('plan', null);
let odhaczone = LS.get('odhaczone', {});
// oceny dań 1–10: patrz rat poniżej
let pozaBib = LS.get('pozaBib', {});                      // pozaBib[znorm(nazwa)] = { n, k, b, tl, wg }: zapamiętane „coś spoza planu” (porcja jednej osoby), synchronizowane
let zakWlasne = LS.get('zakWlasne', []);                      // własne pozycje listy zakupów: [{ id, n, ok }] (spoza przepisów), synchronizowane
let oceny = LS.get('oceny', {});                       // id dania -> 1 (ulubione) lub -1 (ukryte); wspólne dla pary
let waga = LS.get('waga', { ona: {}, on: {} });        // waga[osoba][RRRR-MM-DD] = kg; wspólne
let obw = LS.get('obw', { ona: {}, on: {} });          // obw[osoba][RRRR-MM-DD] = { klatka, talia, biodra, ramie, udo } w cm; wspólne
let lodowka = LS.get('lodowka', {});                   // lodowka[produkt][jednostka] = ilość; wspólne
let zuzyte = LS.get('zuzyte', {});                     // "start|dzień|slot" -> co zdjęto z lodówki przy tym daniu; wspólne
// Księga ruchów: „zjedzone”, „kupione” i shake zapisują pod kluczem sprawy, ile ma ona łącznie zmienić w lodówce. Ten sam zapis z dwóch telefonów to ta sama wartość,
// więc nic nie liczy się podwójnie (także offline). Opis: patrz „księga ruchów” przy lodówce.
const poprKs = k => ({ ops: (k && k.ops) || {}, zast: (k && k.zast) || {}, bylo: (k && k.bylo) || {} });
let ksiega = poprKs(LS.get('ksiega', {}));
let autoOd = LS.get('autoOd', null), nieZj = LS.get('nieZj', {}), brak = LS.get('brak', {});   // od kiedy minione posiłki schodzą same; ręcznie odznaczone; braki przed dopisaniem zakupów
let inny = LS.get('inny', null);                         // drugi zapisany tydzień (bieżący albo następny): { start, dni, odhaczone, zuzyte }
let wyjazd = LS.get('wyjazd', null);                        // tryb wyjazdowy { od, do } (daty RRRR-MM-DD włącznie), wspólny dla obu telefonów
let zakDni = LS.get('zakDni', null);                      // daty (RRRR-MM-DD), na które robicie zakupy; null = propozycja wg rytmu (pon po obiedzie: wt–pt, piątek: sob–pon)
let zmienCtx = null, spontG = null, spontWroc = false, spontFiltr = { typ: 'wszystko', q: '' };
let zakladka = 'dzis';
let wskazowki = LS.get('wskazowki', {});                     // które podpowiedzi „Wskazówka” już zamknięto (tylko ten telefon)
let smakiOdz = LS.get('smakiOdz', []);                         // smaki odżywki białkowej, którą macie w domu (wspólne dla pary); puste = bez ograniczeń
let wyklucz = LS.get('wyklucz', { ona: [], on: [] });         // czego kto nie je: grupy („g:ryby”) i własne słowa; wspólne dla pary
let rat = LS.get('rat', {});                           // rat[id dania][osoba] = { v: 1–10, t: data, n: ile razy }: ocena dania osobno dla niej i dla niego (10 = ulubione)
let korekta = LS.get('korekta', { ona: { kcal: 0, od: null, hist: [] }, on: { kcal: 0, od: null, hist: [] } });   // adaptacyjna korekta kalorii wg trendu wagi; wspólna
const poprawneWyd = a => (Array.isArray(a) ? a : []).filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(x.data) && x.suma > 0);
let wydatki = poprawneWyd(LS.get('wydatki', [])), wydMies = null;   // PRYWATNE: tylko w tym telefonie i we wspólnym planie (kod synchronizacji), nigdy w publicznym repo
function zapiszWydatki() { LS.set('wydatki', wydatki); zapiszListe('wydatki'); }

let ceny = {}, promocje = [];                         // z pliku data/ceny.json (przygotowuje go Claude z paragonów): ceny[produkt][sklep] = { u, cb, t, n } (zł za kg / l / szt., cena półkowa bez promocji); promocje: [{ produkt, sklep, cena, u, od, do, opis }]
let mapaPar = LS.get('mapaPar', {});                       // nazwa z paragonu (bez liczb) -> produkt albo '' (pomiń); wspólne
let kody = LS.get('kody', {});                               // zeskanowane kody kreskowe: kody[ean] = { p: produkt, r: rozmiar opakowania, u }; wspólne
let wlasneProd = LS.get('wlasneProd', {});                   // produkty dodane z paragonów: wlasneProd[nazwa] = { kat, u }; wspólne
let pakiety = LS.get('pakiety', {});                       // pakiety[produkt] = { r, u, et, w: [rozmiary], t }: standardowe opakowania poznane z paragonów; wspólne
let trasa = LS.get('trasa', {});                          // trasa[sklep][produkt] = 0..1: gdzie w kolejności zakupów zwykle trafia ten produkt (uczone z odhaczania), wspólne
let sklepZak = LS.get('sklepZak', ''), trasaTryb = LS.get('trasaTryb', 'moja'), sesjaKup = LS.get('sesjaKup', null);
let motyw = LS.get('motyw', 'auto');                        // wygląd: auto (jak system), jasny, ciemny — tylko na tym telefonie
let wlasneDania = LS.get('wlasneDania', []);                // dania dodane przez Was w aplikacji (ten sam format co baza), wspólne
let zamiennik = LS.get('zamiennik', {});                    // zamiennik[id dania][produkt z przepisu] = produkt zamienny („zawsze w tym daniu”); zamiany tylko na jeden posiłek: day.zam[slot][produkt]
let lodMroz = LS.get('lodMroz', {}), lodPusto = LS.get('lodPusto', {});   // lodMroz[produkt] = true: świeży produkt wsadzony do zamrażarki (nie liczę terminu); lodPusto: tylko ten telefon, data zjedzenia ostatniej porcji
let lodData = LS.get('lodData', {});                          // lodData[produkt] = data ostatniego dokupienia (dla ostrzeżeń „zużyj”), wspólne
let historia = LS.get('historia', []);                     // zapisane podsumowania minionych tygodni (patrz zbierzTydzien), wspólne
let sesje = LS.get('sesje', []);                           // zapisane sesje meal prep: [{ id, od, h, komp: [{ prod, nazwa, u, suchy, ugot, uzycia: [{ iso, slot, id, dish, wk, d, suchy, ugot }] }], zrobione }]; wspólne
let prepOd = null; const prepH = 5;   // okno planowania; każdy składnik i tak jest ucinany do swojego terminu przydatności
let otwartyDzien = null, otwartyTyg = null, otwartyIso = null;   // który dzień którego tygodnia jest rozwinięty
let odroczone = false, ekranStartowy = false, ekranCzekania = false, formStart = null;
// wspólny plan: wysyła tylko zmienione pola, np. [[['dni', 3, 'sn'], 'id-dania']]; undefined = usuń pole
// Zapisy do wspólnego planu z jednej akcji (np. „Kupione wszystko”: dziesiątki pól) łączę w jedną paczkę zamiast setek osobnych zapisów: szybciej, oszczędniej (limity bazy)
// i atomowo. Przyrosty tego samego pola sumuję, a zapisy kolidujących ścieżek (to samo pole albo pole i jego część) idą w kolejnych paczkach, w tej samej kolejności.
let _zBuf = [], _zPlan = false;
// W chmurze jeden tydzień leży w polach dni/odhaczone/zuzyte (zaczyna się w `start`), a drugi w `inny`. Który tydzień oglądam, to sprawa tego telefonu:
// nie przepisuję przez to chmury (dawniej każde zajrzenie do drugiego tygodnia zamieniało je miejscami i zmiana z drugiego telefonu trafiała w zły tydzień,
// np. danie wybrane na przyszłą niedzielę lądowało dziś). Gdy u mnie tygodnie są odwrotnie niż w chmurze, tłumaczę ścieżki zapisów.
let chmuraStart = LS.get('chmuraStart', null);
function sciezkiDoChmury(zm, odwrotnie, pelny) {
  if (!odwrotnie || zm.some(([sc]) => sc.length === 1 && sc[0] === 'start')) return zm;   // zapis całego układu (nowy tydzień) sam ustala, który jest który
  const tyg = ['dni', 'odhaczone', 'zuzyte'], out = [];
  for (const [sc, v] of zm) {
    if (tyg.includes(sc[0])) out.push([['inny', ...sc], v]);
    else if (sc[0] === 'inny' && tyg.includes(sc[1])) out.push([sc.slice(1), v]);
    else if (sc[0] === 'inny' && sc.length === 1 && v === undefined && pelny) out.push(...pelny());   // usuwam miniony tydzień, który w chmurze był tym głównym
    else out.push([sc, v]);
  }
  return out;
}
// Porządki i migracje uruchamiane same (bez akcji użytkownika) przed pobraniem chmury z serwera zmieniają tylko ten telefon:
// dane mogą być sprzed wielu dni i nadpisałyby nowsze. Po pierwszej migawce z serwera uruchamiają się jeszcze raz, już z zapisem.
let _cicho = 0;
const porzadki = fn => { const S = window.Sync, c = !!(S && S.kod && S.swieze === false); if (c) _cicho++; try { return fn(); } finally { if (c) _cicho--; } };
const Z = zm => {
  if (_cicho) return;
  if (!(window.Sync && window.Sync.kod) || !zm || !zm.length) return;
  zm = sciezkiDoChmury(zm, !!(chmuraStart && plan && plan.start !== chmuraStart), () => [[['start'], plan.start], [['dni'], dniMapa()], [['odhaczone'], odhaczone], [['zuzyte'], zuzyte], [['inny'], undefined]]);
  const st = zm.find(([sc]) => sc.length === 1 && sc[0] === 'start');
  if (st) { chmuraStart = st[1]; LS.set('chmuraStart', chmuraStart); }
  _zBuf.push(...zm);
  if (!_zPlan) { _zPlan = true; Promise.resolve().then(zWyslij); }
};
function zPaczki(buf) {
  const paczki = [], SEP = '\u0001'; let pa = null, idx = null;
  const nowa = () => { pa = []; idx = new Map(); paczki.push(pa); };
  for (const [sc, v] of buf) {
    if (!pa || pa.length >= 200) nowa();
    const pk = sc.map(String).join(SEP);
    let kol = null; for (const k of idx.keys()) if (k === pk || k.startsWith(pk + SEP) || pk.startsWith(k + SEP)) { kol = k; break; }
    if (kol === pk && v && v.__inc !== undefined) { const stary = pa[idx.get(pk)]; if (stary[1] && stary[1].__inc !== undefined) { stary[1] = { __inc: stary[1].__inc + v.__inc }; continue; } }
    if (kol === pk && (sc[0] === 'ops' || sc[0] === 'brak')) { pa[idx.get(pk)] = [sc, v]; continue; }   // księga: liczy się ostatnia wartość, bez dzielenia paczki
    if (kol !== null) nowa();
    idx.set(pk, pa.length); pa.push([sc, v]);
  }
  return paczki;
}
function zWyslij() {
  _zPlan = false; const buf = _zBuf; _zBuf = [];
  if (!(window.Sync && window.Sync.kod) || !buf.length) return;
  zPaczki(buf).forEach(pa => {
    if (!pa.length) return;
    try { window.Sync.zapisz(pa); }
    catch (e) { pa.forEach(x => { try { window.Sync.zapisz([x]); } catch (e2) { /* jedno złe pole nie blokuje reszty */ } }); }   // paczka się nie zbudowała: wysyłam pola pojedynczo
  });
}
const dniMapa = () => Object.fromEntries(plan.dni.map((d, i) => [String(i), d]));
const stabilny = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);

// ---------- listy wspólne zapisywane po elementach ----------
// Cała lista w jednym polu chmury oznaczała, że zapis jednego telefonu kasował to, co drugi dodał w międzyczasie. Teraz telefon zapisuje tylko zmienione elementy:
// poz.<lista>.<klucz> = { v: element } albo { x: data } (usunięty). Dawne pole z całą listą (czyta je i zapisuje starsza wersja aplikacji) układa transakcja
// z danych z serwera (zlozListy), więc nieaktualny telefon niczego nim nie nadpisze. W poz.….l leży odcisk elementu z tego dawnego pola: jeśli tam jest inny,
// zmieniła go starsza wersja aplikacji i to ona ma rację. Samego braku elementu w dawnym polu nie traktuję jako usunięcia (mógł to być nieaktualny zapis).
const LISTY = ['wydatki', 'wlasneDania', 'wyklucz', 'zakWlasne', 'sesje', 'smakiOdz'];
const KLUCZ_EL = { wydatki: x => [x.data, x.sklep, x.suma, x.rabaty || 0].join('|'), wlasneDania: x => x.id, wyklucz: x => x[0] + '|' + x[1], zakWlasne: x => x.id, sesje: x => x.id, smakiOdz: x => x };
const listaTeraz = n => ({ wydatki, wlasneDania, wyklucz, zakWlasne, sesje, smakiOdz })[n];
const naElementy = (n, v) => n === 'wyklucz' ? ['ona', 'on'].flatMap(p => ((v && v[p]) || []).map(w => [p, w])) : Array.isArray(v) ? v : [];
const zElementow = (n, a) => n === 'wyklucz' ? { ona: a.filter(x => x[0] === 'ona').map(x => x[1]), on: a.filter(x => x[0] === 'on').map(x => x[1]) } : a;
function poKluczach(n, v) {
  const m = new Map(), ile = new Map();
  for (const el of naElementy(n, v)) {
    if (el === null || el === undefined) continue;
    const k = String(KLUCZ_EL[n](el)), i = (ile.get(k) || 0) + 1; ile.set(k, i);
    m.set(i > 1 ? k + '#' + i : k, el);   // dwa takie same paragony to nadal dwa paragony
  }
  return m;
}
const odciskEl = el => { const s = stabilny(el); let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33 ^ c) >>> 0; b = (b * 31 + c) >>> 0; } return a.toString(36) + '.' + b.toString(36) + '.' + s.length; };
const odciskiListy = n => new Map([...poKluczach(n, listaTeraz(n))].map(([k, el]) => [k, odciskEl(el)]));
const _znane = {};   // stan list, który już jest w chmurze (albo przyszedł z niej): od niego liczę, co się zmieniło
const zapamietajListy = () => { for (const n of LISTY) _znane[n] = odciskiListy(n); };
zapamietajListy();
function zapiszListe(n) {
  const el = poKluczach(n, listaTeraz(n)), teraz = odciskiListy(n), byly = _znane[n] || new Map(), zm = [];
  _znane[n] = teraz;
  for (const [k, o] of teraz) if (byly.get(k) !== o) zm.push([['poz', n, k], { v: el.get(k) }]);
  for (const k of byly.keys()) if (!teraz.has(k)) zm.push([['poz', n, k], { x: isoDzis() }]);
  Z(zm);
}
// Lista z danych z chmury: dawne pole i zapisy po kluczu razem.
function scalPoKluczach(n, data) {
  const M = (data.poz && data.poz[n]) || {}, out = new Map();
  for (const [k, el] of poKluczach(n, data[n])) {
    const e = M[k];
    if (!e) out.set(k, el);
    else if (!e.x) out.set(k, e.l !== undefined && odciskEl(el) !== e.l ? el : e.v);
  }
  for (const [k, e] of Object.entries(M)) if (e && !e.x && e.v !== undefined && !out.has(k)) out.set(k, e.v);
  return out;
}
function scalListe(n, data) {
  const a = [...scalPoKluczach(n, data).values()];
  if (n === 'sesje') a.sort((x, y) => String(x.od).localeCompare(String(y.od)));
  return zElementow(n, a);
}
// Zapisy transakcji porządkującej (liczone z dokumentu z serwera, po niej nie ma już czego robić): dawne pole = pełna lista, każdy element ma wpis po kluczu.
function zlozListy(data) {
  const zm = [];
  for (const n of LISTY) {
    const M = (data.poz && data.poz[n]) || {}, pelna = scalListe(n, data);
    for (const [k, el] of poKluczach(n, pelna)) { const e = M[k], o = odciskEl(el); if (!e || e.x || e.l !== o || odciskEl(e.v) !== o) zm.push([['poz', n, k], { v: el, l: o }]); }
    if (stabilny(zElementow(n, naElementy(n, pelna))) !== stabilny(zElementow(n, naElementy(n, data[n])))) zm.push([[n], (n === 'wydatki' || n === 'zakWlasne') && !pelna.length ? undefined : pelna]);
  }
  return zm;
}
const listyDoChmury = () => Object.fromEntries(LISTY.map(n => [n, Object.fromEntries([...poKluczach(n, listaTeraz(n))].map(([k, el]) => [k, { v: el, l: odciskEl(el) }]))]));

// ---------- formatowanie ilości ----------
function ulamek(x) {
  const c = Math.floor(x + 1e-9), r = Math.round((x - c) * 4) / 4;
  const z = { 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' }[r] ?? '';
  return (c ? c : '') + z || '0';
}
// Ułamki sztuk co 1/8 (sok z cytryny, kawałek papryki): 0,125 → ⅛, 1,5 → 1½
function ulamek8(x) {
  const k = Math.round(x * 8), c = Math.floor(k / 8), r = k % 8, z = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'][r];
  return (c ? c : '') + z || '0';
}
// Duże ilości scalonych produktów (np. 100 pomidorków) pokazuję w gramach: „1500 g”, a nie „100 szt.”.
function fqS(i, q) { return (i.gSzt && i.jednostka === 'szt.' && q > 30) ? fq(q * i.gSzt, 'g') : fq(q, i.jednostka); }
function fq(q, u) {
  if (q == null) return '';
  if (u === 'g' || u === 'ml') return (q < 20 ? Math.round(q) : Math.round(q / 5) * 5) + ' ' + u;
  // sztuki, kromki, puszki: tylko całe; połówka idzie w dół (8½ -> 8), ale nigdy poniżej 1
  if (u === 'szt.' && q > 0 && q < 0.5) return ulamek8(Math.max(0.125, q)) + ' ' + u;   // ułamek sztuki: 1/8 cytryny to nie „1 szt.”
  if (u === 'szt.' || u === 'krom.' || u === 'pusz.') return Math.max(1, Math.ceil(q - 0.5 - 1e-9)) + ' ' + u;
  return ulamek(Math.max(0.5, Math.round(q / 0.5) * 0.5)) + ' ' + u;
}
// Przelicza gramy / ml / litry wpisane w tekście kroku przepisu na aktualną porcję.
// Dodatkowo liczby przy jajach, kromkach, łyżkach i pomidorkach („6 jaj”), żeby opis kroku zgadzał się ze składnikami.
const PL = '[\\wąćęłńóśźż]';
// Łyżeczki zaokrąglam do ćwiartek (żeby dwie dawki po ¾ dawały 1½ z listy), łyżki do połówek.
const ileLyzek = (n, mala) => mala ? Math.max(0.25, Math.round(n * 4) / 4) : Math.max(0.5, Math.round(n * 2) / 2);
// Skala garnka do liczb w krokach: razem z porcjami dla gości (tak jak lista składników).
const skalaGarnka = g => g.s + (g.gosc ? g.gosc / ((g.dish && g.dish.porcje) || 2) : 0);
function krokLiczby(g, tekst) {
  const re = new RegExp(`(\\d+(?:,\\d+)?)?([½¼¾])?(\\s)(jaj${PL}*|jajk${PL}*|krom${PL}*|łyż${PL}*|pomidork${PL}*)(?!${PL})`, 'gi');
  return tekst.replace(re, (cale, liczba, frak, odstep, slowo, off) => {
    if (!liczba && !frak) return cale;
    const s = slowo.toLowerCase(), lyz = /^łyż/.test(s), jaja = /^jaj/.test(s), krom = /^krom/.test(s);
    const v = (liczba ? parseFloat(liczba.replace(',', '.')) : 0) + ({ '½': .5, '¼': .25, '¾': .75 }[frak] || 0);
    if (frak && !lyz) return cale;
    if (lyz) {
      const jed = /^łyżecz/.test(s) ? 'łyżecz.' : 'łyż.';
      const pas = g.dish.skladniki.filter(i => i.orig && i.orig.jednostka === jed && [v, 2 * v, 4 * v].includes(i.orig.ilosc));
      const sk = pas.length ? skala(g, pas[0]) : skalaGarnka(g), per = pas.length ? pas[0].orig.g : gNaLyzke('', jed), n = v * sk;
      const ile = ileLyzek(n, jed === 'łyżecz.');
      const po_z = /(^|\s)ze?\s+$/i.test(tekst.slice(0, off));   // „z 1 łyżeczką soli”
      const forma = ile === 1 ? slowo.replace(/(łyż(?:ecz)?)k[iię]$/i, po_z ? '$1ką' : '$1kę').replace(/(łyż(?:ecz)?)kami$/i, '$1ką') : !Number.isInteger(ile) ? slowo.replace(/(łyż(?:ecz)?)(kami|ka|kę|ką|ek|ki)$/i, '$1ki') : ile >= 5 ? slowo.replace(/(łyż(?:ecz)?)(ka|kę|ki)$/i, '$1ek') : slowo.replace(/(łyż(?:ecz)?)(ka|kę|ek)$/i, '$1ki').replace(/(łyż(?:ecz)?)ką$/i, '$1kami');   // „1 łyżkę”, „1½ łyżki”, „2 łyżki”, „5 łyżek”
      // gdy nawias stoi po gramach („14 g mąki (1½ łyżki)”), nie dopisuję drugiej, inaczej zaokrąglonej liczby gramów
      if (wNawiasie(tekst, off) && /\d\s?g\s[^()\d]{0,40}\($/.test(tekst.slice(0, off))) return `${ulamek(ile)}${odstep}${forma}`;
      return `${ulamek(ile)}${odstep}${forma} ${wNawiasie(tekst, off) ? '= ' : '('}${Math.max(1, Math.round(n * per))}\u200B g${wNawiasie(tekst, off) ? '' : ')'}`;   // \u200B: te gramy są już przeliczone, dalsze skalowanie ma ich nie ruszać
    }
    const pas = g.dish.skladniki.filter(i => (jaja ? i.produkt === 'jaja' : krom ? i.jednostka === 'krom.' : i.produkt === 'pomidorki koktajlowe') && [v, 2 * v, 4 * v].includes(i.ilosc));
    const sk = pas.length ? skala(g, pas[0]) : skalaGarnka(g), x = v * sk;
    if (x > 0 && x < 0.5) return ulamek8(Math.max(0.125, x)) + odstep + (jaja ? 'jajka' : krom ? 'kromki' : slowo);
    const c = calaSzt(x);
    if (jaja) return c + odstep + (c === 1 ? 'jajko' : c < 5 ? 'jaja' : 'jaj');
    if (krom && /^kromki$/i.test(slowo)) return c + odstep + (c === 1 ? 'kromkę' : klasaL(c) === 1 ? 'kromki' : 'kromek');
    return c + odstep + slowo;
  });
}
// Zamiana kurczak ↔ indyk: słowo w kroku też się zmienia (końcówki zostają: „kurczaka” → „indyka”). Przy innych zamianach pod przepisem jest komunikat, żeby w krokach czytać nowy składnik.
function zamienDrobWKrokach(t, g) {
  let out = t;
  for (const i of g.dish.skladniki) if (i.zam) {
    const st = znorm(i.zam.z), no = znorm(i.produkt), a = /kurczak/.test(st) ? 'kurczak' : /indyk/.test(st) ? 'indyk' : null, b = /kurczak/.test(no) ? 'kurczak' : /indyk/.test(no) ? 'indyk' : null;
    if (a && b && a !== b) out = out.replace(new RegExp(a, 'gi'), m => m[0] === m[0].toUpperCase() ? b[0].toUpperCase() + b.slice(1) : b);
  }
  return out;
}
// Opisy opakowań w krokach („całe opakowanie”, „cała puszka”, „cały pęczek”) są prawdziwe tylko przy porcji z przepisu. Gdy ilość się zmieniła, zastępuję je tym, ile to opakowania.
const ulOpak = r => { const q = Math.max(0.25, Math.round(r * 4) / 4), c = Math.floor(q), f = ['', '¼', '½', '¾'][Math.round((q - c) * 4)]; return (c ? c : '') + f; };
const OPAK = [
  // [wyrażenie, numer grupy z liczbą, numer grupy z opisem, nowy opis (r = ile razy więcej niż w przepisie, m = dopasowanie w tekście po przeliczeniu)]
  [/(\d+(?:,\d+)?) g [^.;()]{0,40}?(\(całe opakowanie\))/g, 1, 2, r => `(ok. ${ulOpak(r)} opakowania)`],
  [/\((\d+(?:,\d+)?) g(, całe opakowanie)\)/g, 1, 2, r => `, ok. ${ulOpak(r)} opakowania`],
  [/(\d+(?:,\d+)?) g [^.;()]{0,30}?\(połowa opakowania (\d+) g — druga połowa na jutrzejszy obiad/g, 1, 0, (r, m) => `ok. ${ulOpak(r / 2 * 400 / (+m[2] || 400))} opakowania ${m[2]} g — resztę zostaw na jutrzejszy obiad`],
  [/\((\d+(?:,\d+)?) g — (cała puszka|\d puszki)\)/g, 1, 2, (r, m) => `ok. ${ulOpak(parseFloat(m[1].replace(',', '.')) / 240)} puszki`],
  [/(\d+) rzodkiewek (\(cały pęczek\))/g, 1, 2, r => `(ok. ${ulOpak(r)} pęczka)`],
  [/\((\d+(?:,\d+)?) g, (cała paczka)\)/g, 1, 2, r => `ok. ${ulOpak(r)} paczki`],
  [/(puszkę pomidorów) \((\d+(?:,\d+)?) g\)/g, 2, 1, () => 'pomidory z puszki']
];
function opakowaniaWKroku(oryg, wyn) {
  for (const [re, ni, pi, f] of OPAK) {
    const mo = [...oryg.matchAll(re)]; if (!mo.length) continue;
    let k = 0;
    wyn = wyn.replace(re, (cale, ...gr) => {
      const m = [cale, ...gr.slice(0, -2)], o = mo[k++]; if (!o) return cale;
      const r = parseFloat(m[ni].replace(',', '.')) / parseFloat(o[ni].replace(',', '.'));
      if (!(r > 0) || Math.abs(r - 1) < 0.1 || ulOpak(r) === '1') return cale;
      const nowy = f(r, m); if (!pi) return cale.replace(/\(połowa opakowania \d+ g — druga połowa na jutrzejszy obiad/, '(' + nowy);
      return cale.replace(m[pi], nowy);
    });
  }
  return wyn;
}
// Nikt nie chce owoców mrożonych: zdanie „na końcu owoce mrożone” znika z kroku.
const bezOwocowTxt = t => t.replace(/, na końcu (?:owoce mrożone|mrożone owoce) i banan/g, ', na końcu banan').replace(/, na końcu banan i (?:owoce mrożone|mrożone owoce)/g, ', na końcu banan').replace(/, na końcu (?:owoce mrożone|mrożone owoce)/g, '');
function krokPrzeliczony(g, tekst) { const t = opakowaniaWKroku(tekst, zamienNazwyWKrokach(zamienDrobWKrokach(krokPrzeliczony0(g, tekst), g), g)); return zaMalyGarnek(g.owF === 0 ? bezOwocowTxt(t) : t); }
// Pojemności naczyń się nie skalują. Gdy w tym samym zdaniu wlewacie więcej, niż mieści podany garnek, dopisuję to wprost.
const zaMalyGarnek = t => t.replace(/(garnk\w* (\d+) l i zalej (\d+(?:,\d+)?) l[^.]*\.)/i, (c, z, poj, woda) => parseFloat(woda.replace(',', '.')) >= +poj ? `${z} To więcej, niż zmieści garnek ${poj} l: weźcie większy albo dwa.` : c);
// Wiersz składnika po stałym identyfikatorze (ref) z danych przepisu; przy połączonych wierszach (pomidory, owoce) także po refs.
const ingPoRef = (g, ref) => g.dish.skladniki.find(i => i.ref === ref || (i.refs && i.refs.includes(ref)));
// Przypisanie liczb w kroku do składników (dish.kroki_liczby[nr kroku] = [[„70 g”, ref składnika | null, mnożnik], …] w kolejności występowania): każda liczba g/ml skaluje się wg SWOJEGO składnika.
// Bez tego liczba „15 g” pasowała wartością do pierwszego składnika o 15, 30 albo 60 g (np. odżywki zamiast granoli) i krok pokazywał inną ilość niż lista składników.
function mapaLiczb(g, tekst) {
  const ik = (g.dish.kroki || []).indexOf(tekst), m = ik >= 0 && g.dish.kroki_liczby ? g.dish.kroki_liczby[ik] : null;
  return m ? m.slice() : null;
}
// Liczby sztuk w kroku („3 pory”, „2 marchewki”, „marchew (2)”, „Jabłka (2 szt.)”, „ok. 20 pulpetów”) skalują się razem ze składnikiem z listy, tak samo jak gramy: krok i lista mówią to samo.
// Wpis: [słowo w tekście, produkt z listy (po znorm), formy: 1 / 2–4 / 5+]; 'mieso' = liczba kawałków z mięsa (pulpety, kotlety).
const SZT = [
  [/^marchew(ki|ek)?$/, /^marchew/, ['marchew', 'marchewki', 'marchewek']], [/^pietruszk(ę|a|i|ek)$/, /^pietruszka/, ['pietruszkę', 'pietruszki', 'pietruszek']],
  [/^ogórk(a|i|ów)$|^ogórek$/, /^ogorek/, ['ogórek', 'ogórki', 'ogórków']], [/^(papryk(a|ę|i)|papryk)$/, /^papryk/, ['paprykę', 'papryki', 'papryk']],
  [/^cebul(a|ę|e|i)?$/, /^cebul/, ['cebulę', 'cebule', 'cebul']], [/^(por|pora|pory|porów)$/, /^por$/, ['pora', 'pory', 'porów']],
  [/^banan(a|y|ów)?$/, /^banan/, ['banana', 'banany', 'bananów']], [/^tortill(a|ę|e|i)$/, /^tortill/, ['tortillę', 'tortille', 'tortilli']],
  [/^bułk(a|ę|i|ek)$/, /^bulk/, ['bułkę', 'bułki', 'bułek']], [/^rzodkiew(ka|kę|ki|ek)$/, /^rzodkiew/, ['rzodkiewkę', 'rzodkiewki', 'rzodkiewek']],
  [/^(jabłk(o|a)|jabłek)$/, /^jablk/, ['jabłko', 'jabłka', 'jabłek']], [/^cukini(a|ę|e|i)$/, /^cukini/, ['cukinię', 'cukinie', 'cukinii']],
  [/^pomidork(i|ów)$/, /^pomidorki/, ['pomidorek', 'pomidorki', 'pomidorków']], [/^chrupkie$/, /^pieczywo chrupkie/, null],
  [/^kotlet(y|ów)?$/, 'mieso', ['kotlet', 'kotlety', 'kotletów']], [/^kotlecik(i|ów)?$/, 'mieso', ['kotlecik', 'kotleciki', 'kotlecików']],
  [/^pulpet(y|ów)?$/, 'mieso', ['pulpet', 'pulpety', 'pulpetów']], [/^pulpecik(i|ów)?$/, 'mieso', ['pulpecik', 'pulpeciki', 'pulpecików']],
  [/^klopsik(i|ów)?$/, 'mieso', ['klopsik', 'klopsiki', 'klopsików']], [/^gołąbk(i|ów)$|^gołąbek$/, 'mieso', ['gołąbek', 'gołąbki', 'gołąbków']]
];
const ADJ_SZT = [[/^mał/, ['mały', 'małe', 'małych']], [/^płask/, ['płaski', 'płaskie', 'płaskich']], [/^większ/, ['większy', 'większe', 'większych']], [/^duż/, ['duży', 'duże', 'dużych']], [/^średni/, ['średni', 'średnie', 'średnich']], [/^obran/, ['obrany', 'obrane', 'obranych']]];
// Całe sztuki tak jak w tabeli składników (fq): 7½ → 7, nigdy poniżej 1.
const calaSzt = x => Math.max(1, Math.ceil(x - 0.5 - 1e-9));
// Dopełniacz do ułamków („⅜ papryki”).
const SZT_UL = [[/^marchew/, 'marchewki'], [/^pietruszk/, 'pietruszki'], [/^ogór/, 'ogórka'], [/^papryk/, 'papryki'], [/^cebul/, 'cebuli'], [/^por/, 'pora'], [/^banan/, 'banana'], [/^tortill/, 'tortilli'], [/^bułk/, 'bułki'], [/^jabł/, 'jabłka'], [/^cukini/, 'cukinii'], [/^rzodkiew/, 'rzodkiewki']];
const klasaL = n => n === 1 ? 0 : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? 1 : 2;
const wielkaLit = (z, n) => (z[0] === z[0].toUpperCase() && z[0] !== z[0].toLowerCase() ? n.charAt(0).toUpperCase() + n.slice(1) : n);
// Współczynnik skali dla wpisu SZT w tym garnku (null, gdy składnika nie ma na liście — np. czosnek jest tylko w przyprawach).
function sztSkala(g, w, nast) {
  const orig = i => znorm(i.zam ? i.zam.z : i.produkt);
  let c;
  if (w[1] === 'mieso') { c = g.dish.skladniki.filter(i => i.ilosc && i.jednostka === 'g' && /mielon|kurcz|indyk|wolow|wieprz/.test(orig(i))).sort((a, b) => b.ilosc - a.ilosc); }
  else {
    c = g.dish.skladniki.filter(i => i.ilosc && (i.zam || i.jednostka === 'szt.') && w[1].test(orig(i)));
    if (c.length > 1) { const k = /^\s*kiszon/.test(nast || ''); const p = c.filter(i => /kiszon/.test(orig(i)) === k); if (p.length) c = p; }
  }
  const i = c[0]; if (!i) return null;
  return { f: skala(g, i) * (i.zam ? i.ilosc / i.zam.ilosc : 1), mieso: w[1] === 'mieso' };
}
function krokSztuki(g, tekst) {
  if (!g.dish || !g.dish.skladniki || !/\d/.test(tekst)) return tekst;
  const wpis = s => SZT.find(e => e[0].test(s.toLowerCase()));
  const licz = (n, mieso) => mieso ? Math.max(1, Math.round(n)) : Math.max(1, Math.ceil(n - 0.5 - 1e-9));
  const pl = '[\\wąćęłńóśźż]';
  let out = tekst.replace(new RegExp(`(?<![\\d,.½¼¾/])(\\d+)(\\s+)((?:średni|mał|płask|większ|duż|obran)${pl}*\\s+)?(${pl}+)(\\s+kiszon${pl}*)?`, 'g'), (cale, num, sp, adj, slowo, kisz) => {
    const w = wpis(slowo); if (!w || !w[2] || /^pomidork/i.test(slowo)) return cale;
    const s = sztSkala(g, w, kisz); if (!s) return cale;
    const v = parseInt(num, 10), x = v * s.f;
    if (!s.mieso && x > 0 && x < 0.5) { const d = SZT_UL.find(u => u[0].test(slowo.toLowerCase())); return ulamek8(Math.max(0.125, x)) + sp + wielkaLit(slowo, d ? d[1] : slowo); }
    const n = licz(x, s.mieso); if (n === v) return cale;
    const k = klasaL(n), noun = w[2][k], a = adj && ADJ_SZT.find(x => x[0].test(adj.trim()));
    return n + sp + (a ? wielkaLit(adj, a[1][k]) + ' ' : adj || '') + wielkaLit(slowo, noun) + (kisz ? kisz.replace(/kiszon\w*/, ['kiszony', 'kiszone', 'kiszonych'][k]) : '');
  });
  out = out.replace(new RegExp(`(${pl}+)(\\s+)\\(((?:ok\\. )?)(\\d+|[½¼¾]|\\d+½)( szt\\.?)?\\)`, 'g'), (cale, slowo, sp, ok, liczba, szt) => {
    const w = wpis(slowo); if (!w || w[1] === 'mieso') return cale;
    const s = sztSkala(g, w, ''); if (!s) return cale;
    const v = /½$/.test(liczba) && liczba.length > 1 ? parseInt(liczba, 10) + .5 : ({ '½': .5, '¼': .25, '¾': .75 }[liczba] || parseInt(liczba, 10)), x = v * s.f;
    const txt = x > 0 && x < .5 ? ulamek8(Math.max(.125, x)) : x < 1 && v < 1 ? ulamek(Math.max(.5, Math.round(x * 2) / 2)) : String(licz(x, false));
    const n = x < 1 && v < 1 ? Math.max(.5, Math.round(x * 2) / 2) : licz(x, false);
    const nowe = w[2] && n === 1 && w[2][0] !== slowo.toLowerCase() && !/^(marchew|pora?|cebul|papryk)/i.test(slowo) ? wielkaLit(slowo, w[2][0]) : slowo;
    return nowe + sp + '(' + ok + txt + (szt || '') + ')';
  });
  out = out.replace(/(\d+(?:,\d+)?) (g|ml) \(ok\. (\d+) szt\.\)/g, (cale, q, u, m) => {
    const v = parseFloat(q.replace(',', '.')), i = g.dish.skladniki.find(x => x.ilosc && x.jednostka === u && x.ilosc === v); if (!i) return cale;
    return `${q} ${u} (ok. ${Math.max(1, Math.round(m * skala(g, i)))} szt.)`;
  });
  out = out.replace(/(?<!\d (?:g|ml) \()ok\. (\d+) (szt\.|sztuk)/g, (cale, m, j) => { const n = Math.max(1, Math.round(m * skalaGarnka(g))); return `ok. ${n} ${j === 'sztuk' ? ['sztuka', 'sztuki', 'sztuk'][klasaL(n)] : j}`; });
  out = out.replace(/ok\. (\d+) (większych)/g, (cale, m, j) => {
    const s = sztSkala(g, SZT.find(e => e[1] === 'mieso'), ''); if (!s) return cale;
    const n = Math.max(1, Math.round(m * s.f)); return `ok. ${n} ${ADJ_SZT[2][1][klasaL(n)]}`;
  });
  return out;
}
function krokPrzeliczony0(g, tekst) {
  const mp = mapaLiczb(g, tekst);
  return krokLiczby(g, krokSztuki(g, tekst)).replace(/(\d+(?:,\d+)?)(\s?)(kg|ml|g|l)(?![\wąćęłńóśźż°])/g, (cale, liczba, odstep, u, off, calosc) => {
    // pojemność naczynia („garnka 5 l”, „min. 5 l”, „kielich mniejszy niż 1,5 l”) i widełki „30–50 ml” to nie składniki: nie skalują się z porcją
    const przed = calosc.slice(0, off), po = calosc.slice(off + cale.length);
    if ((u === 'l' || u === 'ml') && /(?:(?:garn(?:ek|ka|ku|kiem)|rond(?:el|la|lu)|patelni\w*|naczyni\w*|form(?:a|y|ę|ie)|blach\w*|słoik\w*|pojemnik\w*|kielich\w*) (?:o pojemności )?|min\. ?|(?:mniejsz|większ)\w* niż |\d ?[–-] ?)$/i.test(przed)) return cale;
    if (/^ ?[–-] ?\d/.test(po)) return cale;
    const v = parseFloat(liczba.replace(',', '.'));
    let sk = skalaGarnka(g);
    const wpis = mp && mp.length && mp[0][0] === cale ? mp.shift() : null;   // zdejmuję też wpisy „l”, inaczej blokowały przypisania gramów dalej w kroku
    if (u === 'kg') {
      // kilogramy to składnik z listy (w gramach): pokazuję dokładnie tę ilość, co w tabeli
      const k = wpis && wpis[1] && wpis[1] !== '=' ? ingPoRef(g, wpis[1]) : null;
      if (k && k.ilosc && k.jednostka === 'g') {
        const gr = parseInt(fq(v * 1000 * skala(g, k) * (k.zam ? k.ilosc / k.zam.ilosc : 1), 'g'), 10);
        return gr >= 1000 ? String(gr / 1000).replace('.', ',') + odstep + 'kg' : gr + odstep + 'g';
      }
    }
    if (u === 'g' || u === 'ml') {
      const e = wpis, ing = e && e[1] ? ingPoRef(g, e[1]) : null;
      if (e && e[1] === '=') sk = 1;                                                    // „=” zamiast składnika: liczba stała (np. wielkość opakowania „400 g”), nie skaluje się z porcją
      else if (ing) sk = skala(g, ing) * (ing.zam ? ing.ilosc / ing.zam.ilosc : 1);       // w kroku liczba składnika z przepisu; przy zamienniku przeliczam na nowy
      else if (!e) {
        const pas = g.dish.skladniki.filter(i => i.jednostka === u && (i.ilosc === v || i.ilosc === 2 * v || i.ilosc === 4 * v));
        const zam = g.dish.skladniki.find(i => i.zam && i.jednostka === u && [v, 2 * v, 4 * v].includes(i.zam.ilosc));
        if (zam) sk = skala(g, zam) * (zam.ilosc / zam.zam.ilosc);      // w kroku liczba nowego składnika, nie starego
        else if (pas.length) sk = skala(g, pas[0]);
      }
    }
    // oliwa bywa w krokach w trzech porcjach po 13 g: skaluje się jak oliwa z listy
    if (u === 'g' && !(wpis && wpis[1]) && /^ ?(oliwy|oleju)(?! sezam)/i.test(po)) { const o = g.dish.skladniki.find(i => i.ilosc && i.jednostka === 'g' && /oliw|olej \/|^olej$/i.test(i.produkt || '')); if (o) sk = skala(g, o) * (o.zam ? o.ilosc / o.zam.ilosc : 1); }
    const n = v * sk;
    // „po 15 g” to część całości: liczę z ilości z listy, żeby 2 × porcja dawało to, co w tabeli i w „W tym kroku”
    if (u === 'g' && /(^|[\s(])po (ok\. )?$/i.test(przed) && wpis && wpis[1] && wpis[1] !== '=') {
      const i = ingPoRef(g, wpis[1]), czesci = i && i.ilosc && !i.zam ? Math.round(i.ilosc / v) : 0;
      if (czesci >= 2 && czesci <= 8 && Math.abs(i.ilosc / czesci - v) <= v * 0.1) return Math.round(parseInt(fq(i.ilosc * skala(g, i), 'g'), 10) / czesci) + odstep + u;
    }
    if (u === 'kg' || u === 'l') return (Math.round(n * 10) / 10).toString().replace('.', ',') + odstep + u;
    return (n < 20 ? Math.round(n) : Math.round(n / 5) * 5) + odstep + u;
  });
}
const r0 = x => Math.round(x);
const znorm = s => String(s || '').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const isoDzis = () => { const t = new Date(); return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const dzienTyg = () => (new Date().getDay() + 6) % 7;   // 0 = poniedziałek
const ukryte = id => oceny[id] === -1;
// Oceny dań od 1 do 10 osobno dla niej i dla niego: rat[id][osoba] = { v, t, n }. 10 = ulubione. Brak oceny liczy się neutralnie (jak 6).
const ocenaOs = (id, p) => { const x = rat[id] && rat[id][p]; return x && x.v >= 1 ? x.v : null; };
const ocenaSr = (id, kto) => { const w = (kto || OS).map(p => ocenaOs(id, p)).filter(v => v !== null); return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null; };
const ocenaTxt = v => String(Math.round(v * 10) / 10).replace('.', ',');
const lubi = (id, p) => ocenaOs(id, p) === 10;
const gwiazdki = id => { const l = OS.filter(p => lubi(id, p)); return l.length === OS.length ? '★ ' : l.length ? '★ ' + ETY[l[0]] + ' ' : ''; };
const nieob = (day, p) => !!(day && day.nb && day.nb[p]);                 // osoba p jest nieobecna w tym dniu (plan pomija jej posiłki)
const obecneDni = (pl, p) => pl.dni.map((_, i) => i).filter(i => !nieob(pl.dni[i], p));
const stanKto = day => nieob(day, 'on') && nieob(day, 'ona') ? 'nikt' : nieob(day, 'on') && !nieob(day, 'ona') ? 'bezon' : nieob(day, 'ona') && !nieob(day, 'on') ? 'bezona' : 'oboje';
const opisGarnka = g => { if (g.prep) return 'sesja meal prep'; const os = [...new Set(g.porcje.map(q => q.p))], dn = new Set(g.porcje.map(q => q.d)).size; return (os.length === 1 ? 'dla ' + (os[0] === 'ona' ? 'niej' : 'niego') : (dn > 1 ? '' : 'dla Was dwojga')) + (dn > 1 ? (os.length === 1 ? ' ' : '') + 'na ' + dn + ' dni' : '') + (g.gosc ? ' + ' + g.gosc + ' ' + mn(g.gosc, 'gość', 'gości', 'gości') : ''); };
const sredniaOsoby = (w, p, pole) => { const ix = obecneDni(plan, p); return ix.length ? sum(ix, i => w.dni[i][p][pole]) / ix.length : 0; };
const fmtStan = (q, u) => (u === 'g' || u === 'ml') ? Math.round(q) + ' ' + u : (u === 'szt.' ? ulamek8(q) : (Math.round(q * 2) / 2).toString().replace('.', ',')) + ' ' + u;

// ---------- zapotrzebowanie ----------
function zapotrzebowanie(o, kor = 0) {
  if (!o || !o.wiek || !o.waga || !o.wzrost) return null;
  const bmr = 10 * o.waga + 6.25 * o.wzrost - 5 * o.wiek + (o.plec === 'm' ? 5 : -161);   // Mifflin-St Jeor
  const cpm = bmr * parseFloat(o.akt || '1.375');
  const [, mnoznik, gkg] = CEL[o.cel] || CEL.utrzymanie;
  const kcal = o.wlasne ? +o.wlasne : Math.round(cpm * mnoznik / 10) * 10 + (kor || 0);   // kor = adaptacyjna korekta wg trendu wagi
  const b = Math.round(gkg * o.waga);
  return { bmr: r0(bmr), cpm: r0(cpm), kcal, b, bMin: r0(b * 0.9), bMax: r0(b * 1.15), bHi: r0(r0(b * 0.9) * 1.1) };   // bHi: do tej wartości plan celuje (bMin … bMin + 10%)
}
// Aktualna waga = ostatni pomiar z zakładki Waga (jeśli jest), inaczej waga z profilu. Z niej liczą się cele, a więc gramatury całego planu.
function wagaAktualna(p) {
  const e = Object.keys((waga && waga[p]) || {}).sort();
  return e.length ? waga[p][e[e.length - 1]] : (profil && profil[p] ? profil[p].waga : null);
}
const profilEf = p => profil && profil[p] ? Object.assign({}, profil[p], { waga: wagaAktualna(p) }) : null;
function cele() { return { ona: zapotrzebowanie(profilEf('ona'), korekta.ona.kcal), on: zapotrzebowanie(profilEf('on'), korekta.on.kcal) }; }

// ---------- baza ----------
async function wczytaj(plik, domyslne) {
  try {
    const r = await fetch('data/' + plik, { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    return JSON.parse((await r.text()).replace(/^﻿/, ''));
  } catch (e) {
    if (domyslne !== undefined) return domyslne;
    throw e;
  }
}
// Zawsze używamy pomidorków koktajlowych (są smaczniejsze), więc zwykły pomidor w przepisach zamieniam na nie: 1 szt. = 10 pomidorków.
// Wartości kcal i białka wiersza zostają bez zmian, a powtórzone wiersze w jednym daniu łączę w jeden. Pomidorów z puszki i passaty nie ruszam.
function normalizujPomidory(d) {
  for (const i of d.skladniki) if (i.produkt === 'pomidor' && i.jednostka === 'szt.') { i.produkt = 'pomidorki koktajlowe'; i.nazwa = 'pomidorki koktajlowe'; i.ilosc = i.ilosc * 10; }
  const widziane = new Map();
  d.skladniki = d.skladniki.filter(i => {
    if (i.produkt !== 'pomidorki koktajlowe') return true;
    const k = (i.grupa || '') + '|' + i.jednostka, p = widziane.get(k);
    if (!p) { widziane.set(k, i); return true; }
    p.ilosc += i.ilosc; p.kcal = (p.kcal || 0) + (i.kcal || 0); p.bialko = (p.bialko || 0) + (i.bialko || 0); scalRef(p, i);
    return false;
  });
}
// Przy łączeniu powtórzonych wierszy składnika zachowuję identyfikatory (ref) obu, żeby przypisania w krokach nadal trafiały we właściwy wiersz.
const scalRef = (p, i) => { p.refs = (p.refs || (p.ref ? [p.ref] : [])).concat(i.refs || (i.ref ? [i.ref] : [])); };
// Jeden produkt zamiast kilku odmian: zawsze kupujecie pomidorki koktajlowe i zwykłą cebulę, więc „pomidory świeże”, „pomidor” i „cebula czerwona”
// łączę z nimi w przepisach, zakupach i lodówce. [nowy produkt, gramów na sztukę]. Pomidory z puszki, passata i ogórek kiszony zostają osobno.
const SCAL = { 'pomidory świeże': ['pomidorki koktajlowe', 15], 'pomidor': ['pomidorki koktajlowe', 15], 'cebula czerwona': ['cebula', 100] };
function normalizujScalone(d) {
  for (const i of d.skladniki) {
    const sc = SCAL[i.produkt]; if (!sc) continue;
    if (i.jednostka === 'g' && i.ilosc) { i.ilosc = Math.round(i.ilosc / sc[1] * 10) / 10; i.jednostka = 'szt.'; i.gSzt = sc[1]; }
    i.nazwa = i.nazwa === i.produkt ? sc[0] : i.nazwa.replace(/pomidory świeże/i, 'pomidorki koktajlowe').replace(/cebula czerwona/i, 'cebula');
    i.produkt = sc[0]; if (i.kategoria === undefined || i.kategoria === null) i.kategoria = sc[0] === 'cebula' ? 'zapas' : 'świeże';
  }
  const widziane = new Map(), nowe = new Set(Object.values(SCAL).map(x => x[0]));
  d.skladniki = d.skladniki.filter(i => {
    if (!nowe.has(i.produkt) || !i.ilosc) return true;
    const k = (i.grupa || '') + '|' + i.produkt + '|' + i.jednostka, pr = widziane.get(k);
    if (!pr) { widziane.set(k, i); return true; }
    pr.ilosc += i.ilosc; pr.kcal = (pr.kcal || 0) + (i.kcal || 0); pr.bialko = (pr.bialko || 0) + (i.bialko || 0); scalRef(pr, i);
    return false;
  });
}
// Dane zapisane na telefonie (lodówka, mapowania paragonów, kody) przenoszę na połączone produkty.
function migrujScalenia() {
  const zm = [];
  przeksztalcLod(L => {
    const lacz = (a, b) => Math.round(((a || 0) + b) * 10) / 10;
    for (const [stary, [nowy, g]] of Object.entries(SCAL)) {
      const us = L[stary]; if (!us) continue;
      L[nowy] = L[nowy] || {};
      for (const [u, q] of Object.entries(us)) { const nu = u === 'g' ? 'szt.' : u, nq = u === 'g' ? q / g : (stary === 'pomidor' && u === 'szt.' ? q * 10 : q); L[nowy][nu] = lacz(L[nowy][nu], nq); }
      delete L[stary];
    }
  });
  for (const [stary, [nowy]] of Object.entries(SCAL)) {
    if (pakiety[stary]) { delete pakiety[stary]; zm.push([['pakiety', stary], undefined]); LS.set('pakiety', pakiety); }
    if (wlasneProd[stary]) { delete wlasneProd[stary]; zm.push([['wlasneProd', stary], undefined]); LS.set('wlasneProd', wlasneProd); }
    for (const [k, v] of Object.entries(mapaPar)) if (v === stary) { mapaPar[k] = nowy; zm.push([['mapaPar', k], nowy]); LS.set('mapaPar', mapaPar); }
    for (const [k, v] of Object.entries(kody)) if (v && v.p === stary) { delete kody[k]; zm.push([['kody', k], undefined]); LS.set('kody', kody); }
  }
  if (zm.length) Z(zm);
}
// Jeden produkt „owoce mrożone”: w przepisach, zakupach i lodówce nie rozróżniam, jakie to owoce (maliny, jagody, mango, brzoskwinie…).
// Nazwy dań zostają bez zmian (np. „Jagodowy klasyk”). Kcal i białko wierszy zostają, powtórzone wiersze w daniu łączę.
const OWOCE_MROZ = 'owoce mrożone';
const STARE_OWOCE = ['owoce mrożone (mieszanka)', 'mieszanka tropikalna mrożona (mango, ananas…)', 'maliny mrożone', 'truskawki mrożone', 'jagody mrożone', 'wiśnie mrożone', 'mango mrożone', 'brzoskwinie mrożone'];
const owoceTekst = t => String(t)
  .replace(/mrożon(?:ej|ych|e|ego) mieszank\w+ (?:owoców leśnych|tropikaln\w+)(?: \([^)]*\))?/gi, 'mrożonych owoców')
  .replace(/mrożon(?:ych|e) (?:malin|jagód|truskawek|wiśni|brzoskwiń)/gi, 'mrożonych owoców')
  .replace(/mrożon(?:ego|e) mango/gi, 'mrożonych owoców')
  .replace(/mieszank\w+ owoców leśnych/gi, 'owoców')
  .replace(/owoce mrożone \(mieszanka(?: leśna)?\)/gi, 'owoce mrożone');
function normalizujOwoce(d) {
  const widziane = new Map(); let bylo = false;
  d.skladniki = d.skladniki.filter(i => {
    if (!STARE_OWOCE.includes(i.produkt || '')) return true;
    bylo = true; i.produkt = OWOCE_MROZ; i.nazwa = OWOCE_MROZ;
    const k = (i.grupa || '') + '|' + i.jednostka, p = widziane.get(k);
    if (!p) { widziane.set(k, i); return true; }
    p.ilosc += i.ilosc; p.kcal = (p.kcal || 0) + (i.kcal || 0); p.bialko = (p.bialko || 0) + (i.bialko || 0); scalRef(p, i);
    return false;
  });
  for (const pole of ['kroki', 'wieczorem']) if (Array.isArray(d[pole])) d[pole] = d[pole].map(owoceTekst);
}
// Dane zapisane na telefonie (lodówka, ceny, paragony, kody) przenoszę na jeden produkt „owoce mrożone”.
function migrujOwoceMroz() {
  const zm = [], lacz = (a, b) => Math.round(((a || 0) + b) * 10) / 10;
  przeksztalcLod(L => {
    for (const stary of STARE_OWOCE) {
      const us = L[stary]; if (stary === OWOCE_MROZ || !us) continue;
      L[OWOCE_MROZ] = L[OWOCE_MROZ] || {}; for (const [u, q] of Object.entries(us)) L[OWOCE_MROZ][u] = lacz(L[OWOCE_MROZ][u], q); delete L[stary];
    }
  });
  for (const stary of STARE_OWOCE) {
    if (stary === OWOCE_MROZ) continue;
    if (lodData && lodData[stary]) { if (!lodData[OWOCE_MROZ] || lodData[stary] > lodData[OWOCE_MROZ]) { lodData[OWOCE_MROZ] = lodData[stary]; zm.push([['lodData', OWOCE_MROZ], lodData[OWOCE_MROZ]]); } delete lodData[stary]; zm.push([['lodData', stary], undefined]); LS.set('lodData', lodData); }
    if (pakiety[stary]) { if (!pakiety[OWOCE_MROZ]) { pakiety[OWOCE_MROZ] = pakiety[stary]; zm.push([['pakiety', OWOCE_MROZ], pakiety[OWOCE_MROZ]]); } delete pakiety[stary]; zm.push([['pakiety', stary], undefined]); LS.set('pakiety', pakiety); }
    if (wlasneProd[stary]) { delete wlasneProd[stary]; zm.push([['wlasneProd', stary], undefined]); LS.set('wlasneProd', wlasneProd); }
    for (const [k, v] of Object.entries(mapaPar)) if (v === stary) { mapaPar[k] = OWOCE_MROZ; zm.push([['mapaPar', k], OWOCE_MROZ]); LS.set('mapaPar', mapaPar); }
    for (const [k, v] of Object.entries(kody)) if (v && v.p === stary) { v.p = OWOCE_MROZ; zm.push([['kody', k, 'p'], OWOCE_MROZ]); LS.set('kody', kody); }
    const ok = 'zak|' + stary;
    if (odhaczone[ok] !== undefined) { if (odhaczone['zak|' + OWOCE_MROZ] === undefined) { odhaczone['zak|' + OWOCE_MROZ] = odhaczone[ok]; zm.push([['odhaczone', 'zak|' + OWOCE_MROZ], odhaczone[ok]]); } delete odhaczone[ok]; zm.push([['odhaczone', ok], undefined]); LS.set('odhaczone', odhaczone); }
  }
  if (zm.length) Z(zm);
}
// Jedna, ogólna nazwa mięsa i ryb w przepisach, zakupach i lodówce (wcześniej np. „pierś z kurczaka” obok „kurczak”,
// „wieprzowina mielona (łopatka)” obok „wieprzowina mielona”: wpisane ręcznie nie dodawało się do tego z przepisu). Nazwy składników w przepisach zostają.
const NOWE_NAZWY = { 'brokuł': 'brokuł mrożony', 'kalafior': 'kalafior mrożony', 'szpinak świeży': 'szpinak mrożony', 'pierś z kurczaka': 'kurczak', 'filet z indyka': 'kurczak', 'indyk mielony': 'wieprzowina mielona', 'wieprzowina mielona (łopatka)': 'wieprzowina mielona', 'wołowina (pręga/łopatka)': 'wołowina', 'ćwiartki / porcja rosołowa z kurczaka': 'ćwiartki z kurczaka', 'dorsz filet': 'dorsz', 'łosoś filet': 'łosoś', 'szynka z indyka': 'szynka w plastrach', 'szynka z piersi kurczaka': 'szynka w plastrach' };
function normalizujNazwy(d) { for (const i of d.skladniki) if (i.produkt && NOWE_NAZWY[i.produkt]) i.produkt = NOWE_NAZWY[i.produkt]; }
// Dane zapisane na telefonie i we wspólnym planie (lodówka, ceny, paragony, zamiany, „zjedzone”) przenoszę na nowe nazwy. Bezpieczne do wielokrotnego wywołania.
// Różnica dwóch stanów lodówki jako lista zapisów (ścieżki się nie zazębiają).
function roznicaLod(przed, po) {
  const zm = [];
  for (const p of new Set([...Object.keys(przed), ...Object.keys(po)])) {
    if (!po[p]) { if (przed[p]) zm.push([['lodowka', p], undefined]); continue; }
    for (const u of new Set([...Object.keys(przed[p] || {}), ...Object.keys(po[p])])) if ((przed[p] || {})[u] !== po[p][u]) zm.push([['lodowka', p, u], po[p][u]]);
  }
  return zm;
}
// Przeliczenie lodówki (migracja): na telefonie od razu, a w chmurze w transakcji na aktualnych danych z serwera,
// żeby nie skasować tego, co drugi telefon właśnie dopisał, i nie przenieść tego samego dwa razy.
function przeksztalcLod(fn) {
  const przed = kopiaJ(lodowka); fn(lodowka);
  const zm = roznicaLod(przed, lodowka);
  if (zm.length) LS.set('lodowka', lodowka);
  const S = window.Sync;
  if (!zm.length || _cicho || !(S && S.kod)) return;
  if (S.transakcja) S.transakcja(data => { const s = data.lodowka || {}, n = kopiaJ(s); fn(n); return roznicaLod(s, n); });
  else Z(zm);
}
function migrujNazwy() {
  const zm = [];
  przeksztalcLod(L => {
    const lacz = (a, b) => Math.round(((a || 0) + b) * 100) / 100;
    for (const [stary, nowy] of Object.entries(NOWE_NAZWY)) {
      const us = L[stary];
      if (us) { L[nowy] = L[nowy] || {}; for (const [u, q] of Object.entries(us)) L[nowy][u] = lacz(L[nowy][u], q); delete L[stary]; }
    }
  });
  for (const [stary, nowy] of Object.entries(NOWE_NAZWY)) {
    if (lodData && lodData[stary]) { if (!lodData[nowy] || lodData[stary] > lodData[nowy]) { lodData[nowy] = lodData[stary]; zm.push([['lodData', nowy], lodData[nowy]]); } delete lodData[stary]; zm.push([['lodData', stary], undefined]); LS.set('lodData', lodData); }
    if (lodMroz && lodMroz[stary]) { lodMroz[nowy] = true; zm.push([['lodMroz', nowy], true]); delete lodMroz[stary]; zm.push([['lodMroz', stary], undefined]); LS.set('lodMroz', lodMroz); }
    if (lodPusto && lodPusto[stary]) { lodPusto[nowy] = lodPusto[nowy] || lodPusto[stary]; delete lodPusto[stary]; LS.set('lodPusto', lodPusto); }
    if (pakiety[stary]) { if (!pakiety[nowy]) { pakiety[nowy] = pakiety[stary]; zm.push([['pakiety', nowy], pakiety[nowy]]); } delete pakiety[stary]; zm.push([['pakiety', stary], undefined]); LS.set('pakiety', pakiety); }
    if (wlasneProd[stary]) { delete wlasneProd[stary]; zm.push([['wlasneProd', stary], undefined]); LS.set('wlasneProd', wlasneProd); }
    for (const [k, v] of Object.entries(mapaPar)) if (v === stary) { mapaPar[k] = nowy; zm.push([['mapaPar', k], nowy]); LS.set('mapaPar', mapaPar); }
    for (const [k, v] of Object.entries(kody)) if (v && v.p === stary) { v.p = nowy; zm.push([['kody', k, 'p'], nowy]); LS.set('kody', kody); }
    const ok = 'zak|' + stary;
    if (odhaczone[ok] !== undefined) { if (odhaczone['zak|' + nowy] === undefined) { odhaczone['zak|' + nowy] = odhaczone[ok]; zm.push([['odhaczone', 'zak|' + nowy], odhaczone[ok]]); } delete odhaczone[ok]; zm.push([['odhaczone', ok], undefined]); LS.set('odhaczone', odhaczone); }
    { const kup = LS.get('miesoKup', {}) || {}; if (kup[stary]) { kup[nowy] = kup[nowy] || kup[stary]; delete kup[stary]; LS.set('miesoKup', kup); } }
  }
  // zamiany składników („zawsze w tym daniu” i w konkretnym posiłku): klucz = produkt z przepisu, wartość = zamiennik
  const zamKlucze = m => { let z = false; for (const k of Object.keys(m)) { const n = NOWE_NAZWY[k]; if (n) { if (m[n] === undefined) m[n] = m[k]; delete m[k]; z = true; } } for (const k of Object.keys(m)) if (NOWE_NAZWY[m[k]]) { m[k] = NOWE_NAZWY[m[k]]; z = true; } return z; };
  for (const [id, m] of Object.entries(zamiennik || {})) if (m && typeof m === 'object' && zamKlucze(m)) { zm.push([['zamiennik', id], m]); LS.set('zamiennik', zamiennik); }
  for (const [pref, t] of [[['dni'], plan], [['inny', 'dni'], inny]]) if (t && t.dni) t.dni.forEach((day, d) => { if (day && day.zam) { let z = false; for (const sl of Object.keys(day.zam)) if (day.zam[sl] && typeof day.zam[sl] === 'object' && zamKlucze(day.zam[sl])) z = true; if (z) { zm.push([[...pref, d, 'zam'], day.zam]); LS.set(pref[0] === 'inny' ? 'inny' : 'plan', pref[0] === 'inny' ? inny : plan); } } });
  // „zjedzone”: ile czego zeszło z lodówki (żeby cofnięcie oddało właściwy produkt)
  for (const [pref, M] of [[['zuzyte'], zuzyte], [['inny', 'zuzyte'], inny && inny.zuzyte]]) if (M) for (const [k, us] of Object.entries(M)) if (us && typeof us === 'object') { let z = false; for (const pr of Object.keys(us)) { const n = NOWE_NAZWY[pr]; if (n) { us[n] = Object.assign({}, us[pr], us[n] || {}); delete us[pr]; z = true; } } if (z) { zm.push([[...pref, k], us]); LS.set(pref[0] === 'inny' ? 'inny' : 'zuzyte', pref[0] === 'inny' ? inny : zuzyte); } }
  if (zm.length) Z(zm);
}
// Wpisana ręcznie nazwa → produkt z przepisów („kurczak”, „wieprzowina mielona”, „filet z piersi kurczaka”…), żeby nie powstawały dwie pozycje tego samego w lodówce.
const _kanon = { n: -1, m: new Map() };
function kanonProd(nazwa) {
  const raw = String(nazwa == null ? '' : nazwa).trim();
  if (!raw || !DB.produkty || !DB.produkty.size || DB.produkty.has(raw)) return nazwa;
  if (_kanon.n !== DB.produkty.size) { _kanon.n = DB.produkty.size; _kanon.m = new Map([...DB.produkty.keys()].map(k => [znorm(k), k])); }
  const n = znorm(raw); if (_kanon.m.has(n)) return _kanon.m.get(n);
  if (wlasneProd && wlasneProd[raw]) return nazwa;
  if (n.length <= 45) for (const [prod, re] of ALIASY) if (re.test(n) && DB.produkty.has(prod)) return innaPostac(n, prod) ? nazwa : prod;
  return nazwa;
}
// „papryka mielona” to przyprawa, a „sok jabłkowy” to nie jabłka: taki wpis nie trafia na świeży produkt.
function innaPostac(wpis, prod) {
  const p = znorm(prod), k = DB.produkty.get(prod);
  if (/(^| )sok( |$)/.test(wpis) && !/(^| )sok/.test(p)) return true;
  if (/przypraw/.test(wpis) && !/przypraw/.test(p)) return true;
  return /mielon|suszon|w proszku/.test(wpis) && !/mielon|suszon|proszk/.test(p) && !!k && k.kat === 'świeże';
}
// Dopasowanie wpisanej nazwy do produktu z przepisów po CAŁYCH słowach („sól” nie jest częścią „fasoli”).
function produktPoSlowach(wpis) {
  const zn = znorm(wpis), w = zn.split(/[^a-z0-9%]+/).filter(Boolean), slowa = k => znorm(k).split(/[^a-z0-9%]+/).filter(Boolean);
  if (!w.length) return undefined;
  const wszystkie = [...DB.produkty.keys()].filter(k => !innaPostac(zn, k));
  const zawarte = wszystkie.filter(k => slowa(k).every(x => w.includes(x))).sort((a, b) => b.length - a.length);
  if (zawarte.length) return zawarte[0];
  const szersze = wszystkie.filter(k => { const s = slowa(k); return w.every(x => s.includes(x)); });
  return szersze.length === 1 ? szersze[0] : undefined;   // kilka pasujących („ser”): zostaje to, co wpisane
}
// Liczba z pola ilości: „1 200” i „1.200” (g/ml) to tysiąc dwieście, „1,5” to półtora. Nieczytelny wpis → NaN.
function liczbaIle(t, u) {
  let s = String(t == null ? '' : t).replace(/\s/g, '').replace(/(g|ml|szt\.?|krom\.?)$/i, '');
  if ((u === 'g' || u === 'ml') && /^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  s = s.replace(',', '.');
  return /^(\d+(\.\d*)?|\.\d+)$/.test(s) ? parseFloat(s) : NaN;
}
// ---------- jednostki g/ml, klasy zamienników i odmiana nazw w krokach ----------
// Płyny i pasty w przepisach są w gramach (łyżki → g), a na paragonie i w lodówce bywają w ml: przeliczam po gęstości, żeby lodówka widziała produkt niezależnie od jednostki.
const GESTOSC = { 'sos sojowy': 1.15, 'oliwa / olej': 0.92, 'miód': 1.4, 'ketchup': 1.1, 'musztarda': 1.05, 'koncentrat pomidorowy': 1.1, 'dżem': 1.3, 'mleko 2%': 1.03, 'olej sezamowy': 0.92, 'pesto bazyliowe': 1 };
const przeliczGml = (p, z, na, q) => (z === na ? q : (z === 'ml' && na === 'g' ? q * (GESTOSC[p] || 1) : z === 'g' && na === 'ml' ? q / (GESTOSC[p] || 1) : q));
// Jednostka z przepisów dla produktu (g, ml, szt.…): w niej trzymam lodówkę.
const jednostkaProd = p => { const k = DB.produkty && DB.produkty.get(p); return k ? k.u : null; };
function migrujJednostkiLod() {
  przeksztalcLod(L => {
    for (const [p, us] of Object.entries(L)) {
      const cu = jednostkaProd(p); if (!cu || (cu !== 'g' && cu !== 'ml')) continue;
      for (const u of Object.keys(us)) {
        if (u === cu || (u !== 'g' && u !== 'ml')) continue;
        const nq = Math.round(przeliczGml(p, u, cu, us[u]) * 100) / 100;
        us[cu] = Math.round(((us[cu] || 0) + nq) * 100) / 100; delete us[u];
      }
    }
  });
}
// Odmiana nazw produktów w tekstach kroków po zamianie składnika: [mianownik, dopełniacz, biernik, narzędnik, mnoga] (krótkie formy, jak w przepisach).
const FORMY = {
  'kurczak': ['kurczak', 'kurczaka', 'kurczaka', 'kurczakiem', 'kurczaki'], 'wołowina': ['wołowina', 'wołowiny', 'wołowinę', 'wołowiną', 'wołowiny'],
  'polędwiczka wieprzowa': ['polędwiczka', 'polędwiczki', 'polędwiczkę', 'polędwiczką', 'polędwiczki'], 'dorsz': ['dorsz', 'dorsza', 'dorsza', 'dorszem', 'dorsze'], 'łosoś': ['łosoś', 'łososia', 'łososia', 'łososiem', 'łososie'],
  'brokuł mrożony': ['brokuł', 'brokułu', 'brokuł', 'brokułem', 'brokuły'], 'kalafior mrożony': ['kalafior', 'kalafiora', 'kalafior', 'kalafiorem', 'kalafiory'], 'kapusta biała': ['kapusta', 'kapusty', 'kapustę', 'kapustą', 'kapusty'],
  'cukinia': ['cukinia', 'cukinii', 'cukinię', 'cukinią', 'cukinie'], 'dynia piżmowa': ['dynia', 'dyni', 'dynię', 'dynią', 'dynie'],
  'marchew': ['marchew', 'marchwi', 'marchew', 'marchwią', 'marchewki'], 'seler korzeniowy': ['seler', 'selera', 'seler', 'selerem', 'selery'], 'pietruszka (korzeń)': ['pietruszka', 'pietruszki', 'pietruszkę', 'pietruszką', 'pietruszki'],
  'szpinak mrożony': ['szpinak', 'szpinaku', 'szpinak', 'szpinakiem', 'szpinaki'],
  'por': ['por', 'pora', 'pora', 'porem', 'pory'], 'cebula': ['cebula', 'cebuli', 'cebulę', 'cebulą', 'cebule'],
  'papryka': ['papryka', 'papryki', 'paprykę', 'papryką', 'papryki'], 'ogórek świeży': ['ogórek', 'ogórka', 'ogórka', 'ogórkiem', 'ogórki'], 'pieczarki': ['pieczarki', 'pieczarek', 'pieczarki', 'pieczarkami', 'pieczarki'],
  'ryż': ['ryż', 'ryżu', 'ryż', 'ryżem', 'ryże'], 'kasza gryczana': ['kasza', 'kaszy', 'kaszę', 'kaszą', 'kasze'], 'kasza bulgur': ['bulgur', 'bulguru', 'bulgur', 'bulgurem', 'bulgury'], 'kuskus': ['kuskus', 'kuskusu', 'kuskus', 'kuskusem', 'kuskusy'],
  'makaron pszenny': ['makaron', 'makaronu', 'makaron', 'makaronem', 'makarony'], 'ziemniaki': ['ziemniaki', 'ziemniaków', 'ziemniaki', 'ziemniakami', 'ziemniaki'], 'bataty': ['bataty', 'batatów', 'bataty', 'batatami', 'bataty']
};
const LIT = '[a-ząćęłńóśźżA-ZĄĆĘŁŃÓŚŹŻ0-9]';
// Zamienia w tekście kroku nazwy zamienionych składników (np. „brokuł pokrój” → „kalafior pokrój”) w tym samym przypadku. Bez odmiany obu produktów zostawia tekst (zamiennik nie jest wtedy proponowany).
function zamienNazwyWKrokach(t, g) {
  let out = t;
  for (const i of g.dish.skladniki) if (i.zam && FORMY[i.zam.z] && FORMY[i.produkt] && i.zam.z !== i.produkt) {
    const st = FORMY[i.zam.z], no = FORMY[i.produkt];
    if (/mrożon/.test(i.zam.z) && !/mrożon/.test(i.produkt)) out = out.replace(new RegExp(`mrożon\\w*\\s+(?=${st.filter(Boolean).join('|')})`, 'gi'), '');
    st.forEach((f, k) => { if (!f || !no[k]) return; out = out.replace(new RegExp(`(?<!${LIT})${f}(?!${LIT})`, 'gi'), m => (m[0] === m[0].toUpperCase() && m[0] !== m[0].toLowerCase() ? no[k].charAt(0).toUpperCase() + no[k].slice(1) : no[k])); });
  }
  return out;
}
// ---------- reszta po opakowaniu: dopasowanie przepisu do pełnych opakowań i podpowiedzi, jak zużyć resztę ----------
// Dania liczą się z kalorii, więc ilość składnika wychodzi „z przepisu” (np. 150 g sera topionego), a kupić trzeba cały bloczek (200 g). Zamiast wyrzucać resztę:
//  (1) „dołóż do dania”: ilość składnika w daniu zostaje stała (day.fix[posiłek][ref] = g; składnik ma wtedy fixQ), reszta dania się zmniejsza, żeby kalorie się zgadzały, a makro się przelicza;
//  (2) „zamień na ten składnik”: inny składnik z tej samej grupy w kolejnych dniach (np. kalafior → brokuł) wymieniam na ten, którego zostaje.
function garnkiPlanu(wyb) {
  const out = [], c = cele();
  for (const t of tygodnieZapisane()) {
    const wk = oblicz({ start: t.start, dni: t.dni }, c);
    for (const g of wk.garnki) {
      const f = pozostalo(g, t.start, t.zuz), dni = dniGarnka(g).filter(d => !t.zuz[kluczZ(d, g.slot, t.start)]);
      if (f < 0.001 || !dni.length) continue;
      out.push({ t, g, dt: dodajDni(t.start, dni[0]), wZakupach: dni.some(d => wyb.has(dodajDni(t.start, d))) });
    }
  }
  return out;
}
const sciezkaDnia = (t, d) => t.start === plan.start ? ['dni', d] : ['inny', 'dni', d];
// Czy reszta po opakowaniu to realna strata: jest wyraźna, a w następnych dniach (poza wybranymi do zakupów) nic jej nie zużyje.
function resztaDoZuzycia(p, wyb, gp) {
  const r = p.reszta; if (!r || !p.brakuje) return null;
  if ((DB.produkty.get(p.produkt) || {}).kat === 'zamrażarka') return null;   // mrożonka nie psuje się w zamrażarce: reszta nie jest stratą
  const u = r.u, mal = u === 'g' || u === 'ml' ? 25 : 1;
  if (r.q < mal || r.ulamek < 0.15) return null;
  const dzis = isoDzis(), ost = [...wyb].sort().pop() || dzis, gr = dodajDni(ost, 7);
  const przyszle = sum(gp.filter(x => !x.wZakupach && x.dt >= dzis && x.dt <= gr), x => sum(x.g.dish.skladniki.filter(i => i.ilosc && i.produkt === p.produkt && i.jednostka === u), i => i.ilosc * skala(x.g, i)));
  return przyszle >= 0.7 * r.q ? null : { prod: p.produkt, q: r.q, u, przyszle };
}
// Gdzie dołożyć resztę: dania z tym składnikiem w dniach zakupów (nie zjedzone), z ilością przed i po.
function opcjeDolozenia(prod, L, u, gp) {
  const out = [];
  for (const x of gp) {
    if (!x.wZakupach) continue;
    const i = x.g.dish.skladniki.find(j => j.ilosc && j.produkt === prod && j.jednostka === u && j.ref && !stala(j) && !j.zam);
    if (!i || stala(i)) continue;
    const a = i.ilosc * skala(x.g, i), wz = L / a;
    if (wz > 0.8) continue;
    out.push({ x, i, a, nowa: a + L, wz });
  }
  return out.sort((p, q) => p.wz - q.wz).slice(0, 4);
}
// Co można zamienić na ten składnik: w kolejnych dniach (od dziś, tydzień do przodu) składnik z tej samej grupy, którego zamiennikiem jest prod, w ilości zbliżonej do reszty.
function opcjeZamiany(prod, L, u, gp) {
  const out = [], dzis = isoDzis(), gr = dodajDni(dzis, 8), kl = klasaZam(prod);
  if (!kl || !FORMY[prod]) return out;
  for (const x of gp) {
    if (x.dt < dzis || x.dt > gr) continue;
    for (const j of x.g.dish.skladniki) {
      if (!j.ilosc || !j.produkt || j.zam || j.produkt === prod || klasaZam(j.produkt) !== kl || stala(j)) continue;
      const k = kandydatyZamiany(x.g, j).find(c => c.prod === prod); if (!k) continue;
      const q = k.ilosc * skala(x.g, j);
      if (q < 0.5 * L || q > 1.5 * L) continue;
      out.push({ x, j, q, roznica: Math.abs(q - L) });
    }
  }
  return out.sort((p, q) => p.roznica - q.roznica).slice(0, 5);
}
function ustawFix(t, g, i, q) {
  const day = t.dni[g.d]; day.fix = day.fix || {}; day.fix[g.slot] = day.fix[g.slot] || {}; day.fix[g.slot][i.ref] = Math.round(q * 10) / 10;
  Z([[[...sciezkaDnia(t, g.d), 'fix', g.slot, i.ref], day.fix[g.slot][i.ref]]]); LS.set('plan', plan); if (inny) LS.set('inny', inny);
}
function oknoReszta(prod) {
  const wyb = wybraneDni(), z = zakupyDni(wyb), p = ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]).find(x => x.produkt === prod), gp = garnkiPlanu(wyb);
  const r = p && resztaDoZuzycia(p, wyb, gp); if (!r) { pokazToast('Tego produktu nic nie zostaje'); return; }
  const dol = opcjeDolozenia(prod, r.q, r.u, gp), zam = opcjeZamiany(prod, r.q, r.u, gp);
  window._reszta = { prod, dol, zam };
  const jed = x => fmtStan(Math.round(x * 10) / 10, r.u);
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Zostanie ${esc(jed(r.q))}: ${esc(prod)}</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
    <p class="mute">Kupisz ${esc(String(p.dop || p.ile).replace(/\.$/, ''))}. Na te dni potrzeba ${esc(p.potrzebaTxt)}${/\.$/.test(p.potrzebaTxt) ? '' : '.'}${dol.length || zam.length ? ` Żeby nic się nie zmarnowało, możesz wykorzystać całe opakowanie (${esc(prod)}):` : ''}</p>
    ${dol.length ? `<h3>Dołóż do dania</h3>${dol.map((o, n) => `<div class="wiersz"><button class="wybor" data-reszta-dol="${n}"><span class="tx"><b>${esc(o.x.g.dish.nazwa)}</b><span class="mute">${esc(dzienTxt(o.x.dt))} · ${esc(jed(o.a))} → ${esc(jed(o.nowa))}. Kalorie dania zostają, reszta składników się lekko zmniejszy, makro się przelicza.</span></span></button></div>`).join('')}` : ''}
    ${zam.length ? `<h3>Zamień inny składnik na ${esc(prod)}</h3>${zam.map((o, n) => `<div class="wiersz"><button class="wybor" data-reszta-zam="${n}"><span class="tx"><b>${esc(o.x.g.dish.nazwa)}</b><span class="mute">${esc(dzienTxt(o.x.dt))} · ${esc(o.j.produkt)} → ${esc(prod)} (${esc(jed(o.q))}). Zamiana jest przeliczona na te same kalorie.</span></span></button></div>`).join('')}` : ''}
    ${!dol.length && !zam.length ? '<p class="pusty">Nie widzę dania w planie, w którym da się to sensownie zużyć. Możesz kupić mniejszą paczkę albo dodać coś z tym składnikiem ręcznie („Zmień danie”).</p>' : ''}`;
  $('#modal').hidden = false;
}
function zastosujDolozenie(n) {
  const w = window._reszta, o = w && w.dol[n]; if (!o) return;
  const sn = snapStanu(); ustawFix(o.x.t, o.x.g, o.i, o.nowa); zamknijOkno(); rysuj();
  toastCofnij(`${w.prod}: w daniu „${o.x.g.dish.nazwa}” ${fmtStan(Math.round(o.nowa), o.i.jednostka)} zamiast ${fmtStan(Math.round(o.a), o.i.jednostka)}`, sn);
}
function zastosujZamianeReszty(n) {
  const w = window._reszta, o = w && w.zam[n]; if (!o) return;
  const { g, t } = o.x, day = t.dni[g.d], baza = o.j.produkt, sn = snapStanu();
  day.zam = day.zam || {}; day.zam[g.slot] = day.zam[g.slot] || {}; day.zam[g.slot][baza] = w.prod;
  Z([[[...sciezkaDnia(t, g.d), 'zam', g.slot, baza], w.prod]]); LS.set('plan', plan); if (inny) LS.set('inny', inny); zamknijOkno(); rysuj();
  toastCofnij(`W daniu „${g.dish.nazwa}” zamieniono ${baza} na ${w.prod}`, sn);
}
// Jeden przycisk: dla wszystkich pozycji z resztą dołóż resztę do dania, gdzie to najmniejsza zmiana (do +50%).
function dopasujDoOpakowan() {
  const wyb = wybraneDni(), z = zakupyDni(wyb), gp = garnkiPlanu(wyb), sn = snapStanu(); let n = 0;
  for (const p of ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k])) {
    const r = resztaDoZuzycia(p, wyb, gp); if (!r) continue;
    const o = opcjeDolozenia(p.produkt, r.q, r.u, gp).find(x => x.wz <= 0.5); if (!o) continue;
    ustawFix(o.x.t, o.x.g, o.i, o.nowa); n++;
  }
  if (!n) { pokazToast('Nie ma czego dopasować'); return; }
  rysuj(); toastCofnij(`Dopasowano przepisy do opakowań: ${n} ${mn(n, 'produkt', 'produkty', 'produktów')}`, sn);
}
// ---------- własne pozycje na liście zakupów (chusteczki, płyn do naczyń…): nie wynikają z przepisów, nie dotykają lodówki ----------
const noweId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function zapiszZakWlasne() { LS.set('zakWlasne', zakWlasne); zapiszListe('zakWlasne'); }
function dodajZakWlasne(nazwa) {
  const n = String(nazwa || '').trim().replace(/\s+/g, ' ').slice(0, 80); if (!n) return false;
  if (zakWlasne.some(x => !x.ok && znorm(x.n) === znorm(n))) { pokazToast('To już jest na liście'); return false; }
  zakWlasne.push({ id: noweId(), n, ok: false }); zapiszZakWlasne(); return true;
}
function kartaWlasneZakupy() {
  const l = zakWlasne, kupione = l.filter(x => x.ok).length;
  return `<section class="karta zk-wlasne"><div class="zk-sek-gora"><b>Własne pozycje</b>${l.length ? `<em>${kupione}/${l.length}</em>` : ''}</div>
    <p class="mute" style="margin:2px 0 8px">Rzeczy spoza przepisów: chusteczki, płyn do naczyń, karma… Zostają na liście, dopóki ich nie usuniesz.</p>
    <div class="zk-wlasne-dodaj"><input id="zw-n" type="text" autocomplete="off" placeholder="np. płyn do naczyń" aria-label="Własna pozycja na listę zakupów"><button class="btn glowny" data-zw-dodaj>Dodaj</button></div>
    ${l.map(x => `<div class="zk-wlasne-w ${x.ok ? 'kupione' : ''}"><button class="zw-chk" data-zw-kup="${esc(x.id)}" aria-pressed="${!!x.ok}" aria-label="${x.ok ? 'Odznacz' : 'Oznacz jako kupione'}: ${esc(x.n)}"><span class="zk-ptak"></span><span class="zw-n">${esc(x.n)}</span></button><button class="link" data-zw-usun="${esc(x.id)}">Usuń</button></div>`).join('')}
    ${kupione ? `<button class="btn maly" data-zw-wyczysc style="margin-top:8px">Usuń kupione (${kupione})</button>` : ''}</section>`;
}
// Wszystko w gramach: łyżki i łyżeczki z przepisów zamieniam na gramy (wg produktu), a opis „≈ 1 łyżka” zostaje jako podpowiedź.
const G_LYZKA = { 'oliwa / olej': 13, 'miód': 20, 'sos sojowy': 15, 'sezam': 10, 'koncentrat pomidorowy': 15, 'dżem': 20, 'ketchup': 20, 'pesto bazyliowe': 15 };
const G_LYZECZKA = { 'masło': 5, 'musztarda': 5, 'kakao gorzkie': 3, 'miód': 7, 'chrzan': 5, 'skrobia ziemniaczana': 5, 'gochujang': 6, 'olej sezamowy': 4, 'kawa rozpuszczalna': 2 };
const gNaLyzke = (prod, jedn) => jedn === 'łyż.' ? (G_LYZKA[prod] || 15) : (G_LYZECZKA[prod] || 5);
// Łyżki i łyżeczki w opisach kroków („1 łyżeczkę chrzanu”, „3 łyżeczki masła”) → gramy wg produktu: „5 g chrzanu (≈ 1 łyżeczka)”.
// Tylko produkty ze znaną wagą łyżki; reszta (np. szczypiorek, przyprawy w nawiasach) zostaje bez zmian.
const KROK_LYZKI = [[/^masła orzechowego/i, 20, 7], [/^masła/i, 15, 5], [/^chrzanu/i, 15, 5], [/^dżemu/i, 20, 7], [/^musztardy/i, 15, 5], [/^miodu/i, 20, 7], [/^ketchupu/i, 20, 7], [/^(oliwy|oleju)/i, 13, 4], [/^octu/i, 15, 5], [/^sosu sojowego/i, 15, 5], [/^syropu/i, 25, 8], [/^koncentratu/i, 15, 5], [/^śmietany/i, 20, 7], [/^skyru/i, 25, 8], [/^jogurtu/i, 20, 7], [/^cukru/i, 15, 5], [/^soku z cytryny/i, 15, 5], [/^pesto/i, 15, 5], [/^sezamu/i, 10, 3], [/^skrobi/i, 10, 5], [/^kakao/i, 8, 3], [/^gochujang/i, 18, 6]];
const KROK_UL = { '½': .5, '¼': .25, '¾': .75 };
const KROK_RE = new RegExp(String.raw`(\d+(?:,\d+)?\s?[½¼¾]?|[½¼¾])?(\s?)(łyżk[a-ząćęłńóśźż]*|łyżecz[a-ząćęłńóśźż]*)((?:\s+czubat[a-ząćęłńóśźż]+)?)\s+(${KROK_LYZKI.map(r => r[0].source.slice(1)).join('|')})`, 'gi');
function krokiNaGramy(t) {
  const ul = n => { const c = Math.floor(n), r = n - c, fr = r === .5 ? '½' : r === .25 ? '¼' : r === .75 ? '¾' : ''; return String(c || '') + fr || '0'; };
  return String(t).replace(KROK_RE, (c, l, sp, sl, cz, prod) => {
    const dod = (l || '').trim(), ecz = /^łyżecz/i.test(sl);
    const v = dod ? (parseFloat(dod.replace(/[½¼¾]/g, '').replace(',', '.')) || 0) + (KROK_UL[(dod.match(/[½¼¾]/) || [''])[0]] || 0) : (/^łyż(k|eczk)[ęą]$/i.test(sl) ? 1 : 0);
    const hit = KROK_LYZKI.find(([re]) => re.test(prod));
    if (!v || !hit) return c;
    const g = Math.round(v * (ecz ? hit[2] : hit[1]) * 10) / 10;
    return `${dod ? '' : sp}${String(g).replace('.', ',')} g ${prod}`;
  });
}
const KROK_PRZED = [[/(masł(?:em|o|a))\b/i, 'masło'], [/(ketchup(?:em|u)?)\b/i, 'ketchup'], [/(sezam(?:em|u)?)\b/i, 'sezam'], [/(miod(?:em|u)?|miód|miodem)\b/i, 'miód'], [/(musztard(?:ą|a|y))\b/i, 'musztarda'], [/(dżem(?:em|u)?)\b/i, 'dżem'], [/(chrzan(?:em|u)?)\b/i, 'chrzan'], [/(pesto)\b/i, 'pesto'], [/(kakao)\b/i, 'kakao gorzkie'], [/(skrob[a-ząćęłńóśźż]*)/i, 'skrobia ziemniaczana'], [/(syrop[a-ząćęłńóśźż]*)/i, 'syrop'], [/(koncentrat[a-ząćęłńóśźż]*)/i, 'koncentrat pomidorowy'], [/(ocet|octu|octem)\b/i, 'ocet'], [/(olej[a-ząćęłńóśźż]*|oliw[a-ząćęłńóśźż]*)/i, 'oliwa / olej']];
// „masłem (po ½ łyżeczki = 3 g)” → „masłem (po 3 g)”: nawiasy z łyżką po nazwie produktu też zamieniam na gramy.
function krokiNaGramyPrzed(t) {
  return String(t).replace(/(masł(?:em|o|a)|ketchup(?:em|u)?|sezam(?:em|u)?|miód|miodem|miodu|musztard(?:ą|a|y)|dżem(?:em|u)?|chrzan(?:em|u)?|pesto|kakao|skrob[a-ząćęłńóśźż]*|syrop[a-ząćęłńóśźż]*|koncentrat[a-ząćęłńóśźż]*|ocet|octu|octem|olej[a-ząćęłńóśźż]*|oliw[a-ząćęłńóśźż]*)(\s*)\((po |razem |ok\. )?(\d+(?:,\d+)?\s?[½¼¾]?|[½¼¾]|1)\s*(łyżk[a-ząćęłńóśźż]*|łyżecz[a-ząćęłńóśźż]*)(?:\s+łącznie)?(?:\s*=\s*\d+(?:,\d+)?\s*g(?:\s+łącznie)?)?\)/gi, (c, prod, sp, przed, l, sl) => {
    const hit = KROK_PRZED.find(([re]) => re.test(prod)), n = String(l).trim(), v = (parseFloat(n.replace(/[½¼¾]/g, '').replace(',', '.')) || 0) + ({ '½': .5, '¼': .25, '¾': .75 }[(n.match(/[½¼¾]/) || [''])[0]] || 0);
    if (!hit || !v) return c;
    const ecz = /^łyżecz/i.test(sl), g = Math.round(v * gNaLyzke(hit[1], ecz ? 'łyżecz.' : 'łyż.') * 10) / 10;
    return `${prod}${sp}(${przed || ''}${String(g).replace('.', ',')} g)`;
  });
}
function normalizujLyzki(d) {
  const przetwKrok = k => krokiNaGramyPrzed(krokiNaGramy(k)).replace(/(drugiej|pierwszej|kolejnej) (łyżce|łyżeczce) (oliwy|masła|oleju)/gi, (c, ktora, sl, prod) => `${ktora} porcji ${prod} (${/oliw|olej/i.test(prod) ? 13 : 5} g)`);
  if (Array.isArray(d.kroki)) d.kroki = d.kroki.map(przetwKrok);
  if (Array.isArray(d.wieczorem)) d.wieczorem = d.wieczorem.map(przetwKrok);      // kroki wieczorne to te same teksty co w krokach: muszą się z nimi zgadzać, żeby trafiać w przypisania liczb i składników
  for (const i of d.skladniki) if (i.ilosc && (i.jednostka === 'łyż.' || i.jednostka === 'łyżecz.')) {
    const per = gNaLyzke(i.produkt, i.jednostka);
    i.orig = { ilosc: i.ilosc, jednostka: i.jednostka, g: per };
    i.ilosc = Math.round(i.ilosc * per * 10) / 10; i.jednostka = 'g';
  }
}
// „2 łyżki” w tekście → „2 łyżki (30 g)” (bez skalowania; do tekstów przypraw)
const wNawiasie = (t, off) => t.slice(0, off).split('(').length > t.slice(0, off).split(')').length;     // czy miejsce w tekście jest już w nawiasie
const lyzkiOpis = t => String(t).replace(/(\d+(?:,\d+)?)?([½¼¾])?(\s)(łyżk[a-ząćęłńóśźż]*|łyżek|łyżecz[a-ząćęłńóśźż]*)/g, (c, l, f, sp, sl, off, str) => {
  if (!l && !f) return c;
  const v = (l ? parseFloat(l.replace(',', '.')) : 0) + ({ '½': .5, '¼': .25, '¾': .75 }[f] || 0), per = /^łyżecz/.test(sl) ? 5 : 15;
  return `${l || ''}${f || ''}${sp}${sl} ${wNawiasie(str, off) ? '= ' : '('}${Math.round(v * per)} g${wNawiasie(str, off) ? '' : ')'}`;
});
// Puszki (tuńczyk) w gramach, jak łyżki: przepis liczy 185 g na puszkę, a lodówka i zakupy liczą w gramach — wtedy puszki z paragonu (np. 160 g) odliczają się dokładnie.
function normalizujPuszki(d) {
  for (const i of d.skladniki) if (i.ilosc && i.jednostka === 'pusz.') {
    const m = (i.produkt || '').match(/puszka\s+(\d+)\s*g/i), per = m ? +m[1] : 185;
    i.orig = { ilosc: i.ilosc, jednostka: 'pusz.', g: per };
    i.ilosc = Math.round(i.ilosc * per * 10) / 10; i.jednostka = 'g';
    i.produkt = i.produkt.replace(/\s*\(puszka[^)]*\)/i, '').trim(); i.nazwa = (i.nazwa || '').replace(/\s*\(puszka[^)]*\)/i, '').trim();
  }
}
// Stare wpisy lodówki „tuńczyk (puszka 185 g)” w puszkach przeliczam na gramy (wartości ustawiam, nie dodaję — dwa telefony dadzą ten sam wynik).
// Ujemny stan lodówki (zjedzono więcej, niż było wpisane) zeruję: nie jest długiem do spłacenia kolejnym zakupem.
// Resztka, którą traktuję jako zjedzoną: poniżej 20 g / 20 ml (w sztukach tylko błędy zaokrągleń).
const RESZTKA = u => (u === 'g' || u === 'ml') ? 20 : 0.01;
function migrujUjemneStany() {
  przeksztalcLod(L => { for (const us of Object.values(L)) for (const [u, q] of Object.entries(us || {})) if (typeof q === 'number' && (q < 0 || (q > 0 && q < (u === 'g' || u === 'ml' ? 1 : 0.01)))) us[u] = 0; });
}
function migrujPuszki() {
  przeksztalcLod(L => {
    for (const [k, us] of Object.entries(L)) if (us && us['pusz.'] != null && /puszka\s+\d+\s*g/i.test(k)) {
      const per = +(k.match(/puszka\s+(\d+)\s*g/i)[1]), nowy = k.replace(/\s*\(puszka[^)]*\)/i, '').trim(), g = Math.round(us['pusz.'] * per * 10) / 10;
      L[nowy] = L[nowy] || {}; L[nowy].g = Math.round(((L[nowy].g || 0) + g) * 10) / 10; delete us['pusz.']; if (!Object.keys(us).length) delete L[k];
    }
  });
}
// Stare stany w łyżkach i łyżeczkach (lodówka, kupione ilości przy odhaczonych zakupach) → gramy albo ml, zależnie od tego, w czym liczy się dany produkt.
// Wartości ustawiam, nie dodaję, żeby dwa telefony dały ten sam wynik.
function migrujLyzkiStanow() {
  const jedn = u => /^łyżecz/.test(u) ? 'łyżecz.' : /^łyż/.test(u) ? 'łyż.' : null, zm = [];
  const przelicz = (obj, prod, sciezka) => {
    let ruszone = false;
    for (const u of Object.keys(obj)) {
      const j = jedn(u); if (!j || typeof obj[u] !== 'number') continue;
      const info = DB.produkty && DB.produkty.get(prod), cel = info && info.u === 'ml' ? 'ml' : 'g', q = obj[u];
      delete obj[u]; obj[cel] = Math.round(((obj[cel] || 0) + q * gNaLyzke(prod, j)) * 10) / 10; ruszone = true;
      zm.push([[...sciezka, u], undefined], [[...sciezka, cel], obj[cel]]);
    }
    return ruszone;
  };
  let wLodowce = false;
  przeksztalcLod(L => { for (const [prod, us] of Object.entries(L)) if (us && typeof us === 'object' && przelicz(us, prod, ['lodowka', prod])) wLodowce = true; zm.length = 0; });
  for (const [k, v] of Object.entries(odhaczone)) if (v && typeof v === 'object' && k.startsWith('zak|')) przelicz(v, k.slice(4), ['odhaczone', k]);
  if (zm.length) { LS.set('odhaczone', odhaczone); Z(zm); }
  if (zm.length || wLodowce) pokazToast('Przeliczyłem łyżki w lodówce i zakupach na gramy.');
}
// ---------- standardowe opakowania: z paragonów („Ciecierzyca 540g”, „Tortilla 6szt”) do zasady zero waste ----------
function etykietaPaku(prod) {
  const n = znorm(prod);
  if (DB.opak[prod] && DB.opak[prod].rodzaj) return DB.opak[prod].rodzaj;
  if (/^(tunczyk|ciecierzyc|fasol|kukurydza konserw|ananas z puszki|pomidory krojone)/.test(n)) return 'puszka';
  if (/passata|ketchup|oliw|olej|sos |mleko/.test(n)) return 'butelka';
  if (/miod|dzem|musztard|chrzan|pesto|maslo orzech|ogorek kiszony/.test(n)) return 'słoik';
  return 'opak.';
}
function zastosujPakiety() {
  for (const [prod, x] of Object.entries(pakiety)) if (x && x.r > 0) DB.opak[prod] = { rodzaj: x.et || 'opak.', wielkosc: x.r, jednostka: x.u };
}
function uczPak(prod, r, u) {
  if (!(r > 0) || !u) return;
  const x = (pakiety[prod] = pakiety[prod] || { w: [] });
  x.r = r; x.u = u; x.et = etykietaPaku(prod); x.t = isoDzis(); x.w = [r].concat((x.w || []).filter(v => v !== r)).slice(0, 4);
  zastosujPakiety();
}
const pakProd = prod => { const o = DB.opak[prod]; return o && o.wielkosc > 0 ? { r: o.wielkosc, u: o.jednostka, et: o.rodzaj || 'opak.', w: (pakiety[prod] && pakiety[prod].w) || [o.wielkosc] } : null; };
const fmtPak = x => String(Math.round(x * 10) / 10).replace('.', ',');
async function wczytajBaze() {
  const [dania, dodane, shake, opak, jedz, cenyDane] = await Promise.all([
    wczytaj('dania.json'), wczytaj('dania-dodane.json', []), wczytaj('shake.json'), wczytaj('opakowania.json', {}), wczytaj('jedzenie.json', []), wczytaj('ceny.json', {})
  ]);
  ceny = (cenyDane && cenyDane.ceny) || {}; promocje = (cenyDane && cenyDane.promocje) || [];
  DB.jedzenie = jedz;
  DB.dania.clear();
  for (const d of dania.concat(dodane, wlasneDania.map(x => JSON.parse(JSON.stringify(x))))) { normalizujPomidory(d); normalizujScalone(d); normalizujOwoce(d); normalizujLyzki(d); normalizujPuszki(d); normalizujNazwy(d); if (d.frytki) for (const f of [normalizujPomidory, normalizujScalone, normalizujOwoce, normalizujLyzki, normalizujPuszki, normalizujNazwy]) f(d.frytki); DB.dania.set(d.id, d); }
  const wsz = [...DB.dania.values()];
  const typ = (...t) => wsz.filter(d => t.includes(d.typ));
  DB.pula = {
    sn: typ('sniadanie'),
    m13ona: typ('koktajl_maly'),
    m13on: typ('drugie_on'),
    m13: typ('koktajl').filter(d => d.podzial && d.podzial['13:00']).concat(wsz.filter(d => d.weekend)),   // weekend: wspólne 13:00 — koktajle i dania „na świeżo”
    k18: typ('koktajl').filter(d => d.podzial && d.podzial['~18:00']),
    deser: typ('deser'),                                                      // ~18:00: deser zamiast koktajlu (wybór ręczny)
    m13kokt: typ('koktajl'),                                                  // weekend 13:00: wybór „koktajl” (wszystkie wspólne koktajle)
    m13dania: typ('drugie_on'),                                                // weekend 13:00: wybór „drugie danie” (liczone na dwoje)
    ob2: typ('obiad_zupa', 'obiad_2dni'),
    ob1: typ('obiad', 'obiad_sroda', 'obiad_sobota', 'obiad_niedziela').concat(wsz.filter(d => d.na_jeden_dzien))   // np. gołąbki: z natury na 2 dni, ale można je też wybrać na jeden
  };
  DB.shake = shake; DB.opak = opak;
  DB.produkty = new Map();   // produkt -> { kat, u }: do podpowiedzi w lodówce
  for (const d of DB.dania.values()) for (const i of d.skladniki) if (i.produkt && i.ilosc && !DB.produkty.has(i.produkt)) DB.produkty.set(i.produkt, { kat: i.kategoria || 'zapas', u: i.jednostka });
  [['odżywka białkowa', 'zapas', 'g'], ['skyr naturalny', 'świeże', 'g'], ['mleko 2%', 'świeże', 'ml']].forEach(([n, kat, u]) => { if (!DB.produkty.has(n)) DB.produkty.set(n, { kat, u }); });
  const k = DB.pula.k18[0], pz = k.podzial['~18:00'];
  DB.dosypka = { kcal: pz.on_kcal - (k.razem.kcal - pz.ona_kcal), b: pz.on_bialko - (k.razem.bialko - pz.ona_bialko), odzywka: 30, skyr: 100 };
  nazwyOdzywki();
}

// ---------- silnik: skalowanie garnka ----------
// Kc = ile kcal ma mieć cały garnek. ratio = docelowe białko na 1 kcal (ustawiane przy zamianie dania).
// Mięso i ryby z zamrażarki to stałe woreczki z pierwotnego planu (np. pierś 360 g na środę, 280 g na sobotę, 2 × 160 g kotlety):
// zawsze 1× gramatura z przepisu, niezależnie od kcal. Resztę składników dopasowuję tak, żeby kalorie się zgadzały.
// Owoce mrożone się nie liczą — odważasz je z dużej paczki.
const stala = i => !!(i.ilosc && i.produkt && i.kategoria === 'zamrażarka' && i.jednostka === 'g' && !/mrożon/.test(i.produkt));
// Białka nie wyrównuję już osobnym skyrem „obok dania” ani zmianą mięsa w obiedzie, tylko gramaturami pozostałych składników w daniu.
// Korekta białka (day.bial[posiłek] = mnożnik): zmieniam tylko odżywkę i skyr, w krokach łatwych do odmierzenia (5 g i 25 g), a resztę składników tak, żeby kalorie zostały.
const BIAL_KROK = { 'odżywka białkowa': 5, 'skyr naturalny': 25 };
const BIAL_SUFIT = { 'odżywka białkowa': 35, 'skyr naturalny': 300 };   // korekta w górę nie dokłada ponad tyle na porcję
const krokBialka = i => i.ilosc && i.jednostka === 'g' && i.kcal > 0 && i.fixQ == null ? BIAL_KROK[i.zam ? i.zam.z : i.produkt] || 0 : 0;
function rozwiaz(dish, Kc, ratio, skyrMax = 0, lever = true, sztuk = 0, bial = 1) {
  const all = dish.skladniki, K = dish.razem.kcal, Ptot = dish.razem.bialko;
  const pf = Ptot / (sum(all, i => i.bialko) || 1);
  const fix = all.filter(stala), fqs = all.filter(i => i.fixQ != null && !stala(i) && i.ilosc), ing = all.filter(i => !stala(i) && !(i.fixQ != null && i.ilosc));   // fqs: składniki o stałej ilości w tym daniu (dopasowanie do opakowania)
  // ile woreczków mięsa: danie dla 1 osoby liczone na dwie = 2 woreczki; porcja mniejsza niż połowa przepisu (np. nieobecność) = pół woreczka
  // sałatki mają własne woreczki (i.worek): jedna sałatka na osobę = jeden woreczek, niezależnie od kalorii porcji
  const nF = sztuk && all.some(i => i.worek) ? sztuk : Kc / K < 0.75 ? Math.max(0.5, Math.round(Kc / K * 2) / 2) : Math.max(1, Math.round(Kc / K));
  const Kq = sum(fqs, i => (i.kcal || 0) * i.fixQ / i.ilosc), Kqo = sum(fqs, i => i.kcal || 0), Pq = sum(fqs, i => (i.bialko || 0) * pf * i.fixQ / i.ilosc), Pqo = sum(fqs, i => (i.bialko || 0) * pf);
  const Kf0 = sum(fix, i => i.kcal), Kf = Kf0 * nF + Kq, Pf = sum(fix, i => i.bialko * pf) * nF + Pq;
  const KR = K - Kf0 - Kqo, PR = Ptot - sum(fix, i => i.bialko * pf) - Pqo, s0 = Kc / K;
  const sw = (fix.length || fqs.length) && KR > 0 ? clamp((Kc - Kf) / KR, 0.3, 2.5) : s0;      // skala składników spoza woreczków
  const Kreal = fix.length || fqs.length ? Kf + KR * sw : Kc;
  let a = sw, b = sw, lev = new Set(), sk = null;
  let P = Pf + PR * sw;
  if (bial && bial !== 1) {
    const L = ing.filter(krokBialka), Kl = sum(L, i => i.kcal), Kr = KR - Kl;
    if (L.length && Kr > 0) {
      const m = new Map(L.map(i => { const k = krokBialka(i); const std = i.ilosc * sw, q = Math.max(k, Math.round(std * bial / k) * k), sufit = BIAL_SUFIT[i.zam ? i.zam.z : i.produkt] * (sztuk || 1);
        return [i, (bial > 1 ? Math.min(q, Math.max(std, sufit)) : q) / i.ilosc]; }));
      const reszta = (KR * sw - sum(L, i => i.kcal * m.get(i))) / Kr;
      if (reszta >= 0.65 * sw && reszta <= 1.45 * sw) { sk = m; b = reszta; P = Pf + sum(L, i => i.bialko * pf * m.get(i)) + (PR - sum(L, i => i.bialko * pf)) * reszta; }   // poza tymi granicami danie przestałoby być sobą: zostaje bez zmian
    }
  }
  if (ratio && lever && !sk) {
    // dźwignia: składniki bogatsze w białko niż średnia dania skaluję osobno od reszty (0,7×–1,35× porcji, czyli +35% / −30%)
    const MIN = 0.7 * sw, MAX = 1.35 * sw, Kcw = KR * sw, rf = Math.max(0, (ratio * Kreal - Pf) / Kcw);
    const srednia = PR / KR;
    const L = ing.filter(i => i.ilosc && i.kcal > 0 && i.bialko * pf / i.kcal > srednia);
    const Kl = sum(L, i => i.kcal), Pl = sum(L, i => i.bialko * pf), Kr = KR - Kl, Pr = PR - Pl;
    const det = Kl * Pr - Kr * Pl;
    if (Kl > 0 && Kr > 0 && Math.abs(det) > 1e-6) {
      let aa = clamp(Kcw * (Pr - Kr * rf) / det, MIN, MAX);
      let bb = (Kcw - aa * Kl) / Kr;
      if (bb < MIN || bb > MAX) { bb = clamp(bb, MIN, MAX); aa = (Kcw - bb * Kr) / Kl; }
      if (aa >= MIN - 1e-9 && aa <= MAX + 1e-9) { a = aa; b = bb; lev = new Set(L); P = Pf + a * Pl + b * Pr; }
    }
  }
  const roznica = ratio && !sk ? P - ratio * Kreal : 0;
  return { a, b, lev, sk, s: s0, sw, nF, P, dodatek: null, roznica, wyrownane: ratio && !sk ? Math.abs(roznica) < 1 : null, Kreal };
}
const rz = (dish, K, ratio, slot, sztuk, bial) => rozwiaz(dish, K, ratio, 0, bazaSlotu(slot) !== 'ob', sztuk, bazaSlotu(slot) === 'ob' ? 1 : bial);     // w obiadach nie ruszam proporcji (mięso zostaje, jak w woreczku)
const SKYR = { kcal: 0.63, b: 0.11 };   // na 1 g, jak w PDF-ach
const OWOCE_MR = 'owoce mrożone';
const maOwoce = dish => /^koktajl/.test(dish.typ || '') && dish.skladniki.some(i => i.produkt === OWOCE_MR);
const skala = (g, i) => i.produkt === OWOCE_MR && g.owF != null ? skalaPelna(g, i) * g.owF : skalaPelna(g, i);
const skalaPelna = (g, i) => (g.sk && g.sk.has(i) ? g.sk.get(i) : i.fixQ != null && !stala(i) && i.ilosc ? i.fixQ / i.ilosc : stala(i) ? (g.nF || 1) : (g.lev.has(i) ? g.a : g.b)) + (g.gosc ? g.gosc / ((g.dish && g.dish.porcje) || 2) : 0);   // goście: każdy dojada 1 standardową porcję przepisu

// ---------- silnik: cały tydzień ----------
// Pominięty posiłek (day.pom[osoba][slot]): znika z dnia tej osoby. Jego kalorie nie przepadają:
// 40% (max +25%) rozkładam na pozostałe posiłki tego samego dnia. Na następny dzień nic nie przechodzi (przenoszone kalorie rozjeżdżały listę zakupów).
const pozaKcal = (day, p) => sum((day && day.poza && day.poza[p]) || [], x => x.k || 0);
// Sztywny cel dnia (kcal i białko): plan tego dnia BEZ pominięć i BEZ posiłków spoza planu. Zjedzone poza planem zwiększają tylko „zjedzone”, a pominięcie tylko przesuwa kalorie, nie zmienia celu.
function bazaDnia(pl, c, d, p) {
  const day = pl.dni[d], maPom = !!(day.pom && day.pom[p] && Object.keys(day.pom[p]).some(k => day.pom[p][k]));
  if (!pozaKcal(day, p) && !maPom) return null;
  const kopia = Object.assign({}, pl, { dni: pl.dni.map((dd, i) => i === d ? Object.assign({}, dd, { poza: { ona: [], on: [] }, pom: { ona: {}, on: {} }, pomSl: {} }) : dd) });
  const x = oblicz(kopia, c).dni[d][p]; return { kcal: x.kcal, b: x.b };
}
const celDnia = (pl, c, d, p) => { const b = bazaDnia(pl, c, d, p); return b ? b.kcal : null; };
const pomija = (day, p, slot) => !!(day && day.pom && day.pom[p] && day.pom[p][slot]);
const shakeZ = (day, p) => !!(day.shz && day.shz[p]);
const shakeAkt = (day, p) => !!(day.tr[p] && !nieob(day, p) && !pomija(day, p, 'shake'));
function oblicz(pl, c) {
  const auto = autoDla(pl), bezDosypki = wykluczProdukt('on', 'skyr naturalny') || wykluczProdukt('on', 'odżywka białkowa');
  const dni = pl.dni.map(() => ({ ona: { kcal: 0, b: 0 }, on: { kcal: 0, b: 0 }, sloty: [], przenos: { ona: {}, on: {} } }));
  const garnki = [];
  const udz = slot => slot.startsWith('m13') ? 'm13' : bazaSlotu(slot);
  const bud0 = (p, d, slot) => UDZIAL[p][udz(slot)] * (c[p].kcal - (pl.dni[d].tr[p] ? DB.shake[p].kcal : 0));
  const maOb = x => !!(pl.dni[x].ob || (x > 0 && pl.dni[x - 1].ob2 && pl.dni[x - 1].ob));
  const slotyOsoby = (d, p) => [slotOs(pl.dni[d], p, 'sn'), pl.dni[d].m13.wsp ? slotOs(pl.dni[d], p, 'm13') : 'm13' + p, maOb(d) ? slotOs(pl.dni[d], p, 'ob') : null, slotOs(pl.dni[d], p, 'k18')].filter(Boolean);
  const mnoz = pl.dni.map(() => ({ ona: 1, on: 1 }));
  // day.pomSl[osoba] = posiłki, które były jeszcze do zjedzenia w chwili pominięcia: tylko one dostają przeniesione kalorie (zjedzony posiłek nie rośnie wstecz). Brak wpisu = wszystkie (stare dane).
  const nm = x => String(x).startsWith('m13') ? 'm13' : x;
  const el = (day, p, x) => !(day.pomSl && day.pomSl[p]) || day.pomSl[p].some(y => nm(y) === nm(x));
  OS.forEach(p => {
    pl.dni.forEach((day, d) => {
      if (nieob(day, p)) return;
      const sl = slotyOsoby(d, p), rem = sum(sl.filter(x => !pomija(day, p, x) && el(day, p, x)), x => bud0(p, d, x));
      const skp = sum(sl.filter(x => pomija(day, p, x)), x => bud0(p, d, x)) + (day.tr[p] && pomija(day, p, 'shake') ? DB.shake[p].kcal : 0);
      const przyj = 0, same = rem > 0 ? Math.min(0.4 * skp, 0.25 * rem) : 0;
      mnoz[d][p] = rem > 0 ? Math.min(1.4, 1 + (przyj + same) / rem) : 1;
      dni[d].przenos[p] = { przyj, same, skp };
    });
  });
  // Jedzenie poza planem (day.poza[osoba] = [{ n, k, sl: [posiłki, które zostały do zjedzenia w chwili wpisu] }]): te posiłki dostają mniej, żeby dzień zgadzał się z celem (nie mniej niż 50%).
  const fPz = pl.dni.map((day, d) => { const o = { ona: {}, on: {} }; OS.forEach(p => ((day.poza && day.poza[p]) || []).forEach(e => { const E = (e.sl || []).filter(x => slotyOsoby(d, p).includes(x) && !pomija(day, p, x)), S = sum(E, x => bud0(p, d, x) * (el(day, p, x) ? mnoz[d][p] : 1)); if (!S) return; const f = Math.max(0.5, (S - (e.k || 0)) / S); E.forEach(x => { o[p][x] = (o[p][x] || 1) * f; }); })); return o; });
  const bud = (p, d, slot) => bud0(p, d, slot) * (el(pl.dni[d], p, slot) ? mnoz[d][p] : 1) * (fPz[d][p][slot] || 1);
  const obecni = d => OS.filter(p => !nieob(pl.dni[d], p));
  const obecniSlot = (d, slot) => OS.filter(p => !nieob(pl.dni[d], p) && !pomija(pl.dni[d], p, slot));
  function garnek(id, slot, d, porcje, ratio) {
    const dish = zamienione(DB.dania.get(id), pl.dni[d], slot, auto && auto[kluczAuto(pl.start, d, slot)]);
    if (!dish || !porcje.length) return null;                 // nikt nie je tego posiłku (nieobecność albo pominięty)
    let K = sum(porcje, x => x.kcal);
    const r = rz(dish, K, ratio, slot, porcje.length, pl.dni[d].bial && pl.dni[d].bial[slot]);
    if (Math.abs(r.Kreal - K) > 0.5) { const f = r.Kreal / K; porcje.forEach(x => { x.kcal *= f; }); K = r.Kreal; }   // stałe woreczki mogą lekko zmienić kcal posiłku
    const g = Object.assign({ dish, slot, d, porcje, K, ratio }, r);
    const bz = pl.dni[d].bezOw && pl.dni[d].bezOw[slot];   // kto w tym posiłku nie chce owoców mrożonych
    if (bz && maOwoce(dish)) { g.bezOw = OS.filter(p => bz[p] && porcje.some(q => q.p === p)); if (g.bezOw.length) g.owF = sum(porcje.filter(q => !bz[q.p]), q => q.kcal) / K; }
    for (const x of porcje) {
      x.udzial = x.kcal / K; x.b = x.udzial * g.P;
      if (g.bezOw && g.bezOw.includes(x.p)) {   // bez owoców mrożonych: jej / jego porcja nie ma ich kalorii i białka (porcje pozostałych osób bez zmian)
        const ow = c0 => sum(dish.skladniki.filter(i => i.produkt === OWOCE_MR && i.ilosc), i => (i[c0] || 0) * skalaPelna(g, i)) * (dish.razem[c0] / (sum(dish.skladniki, i => i[c0]) || 1));
        x.kcal -= x.udzial * ow('kcal'); x.b -= x.udzial * ow('bialko');
      }
      dni[x.d][x.p].kcal += x.kcal; dni[x.d][x.p].b += x.b;
      if (!dni[x.d].sloty.some(s => s.g === g)) dni[x.d].sloty.push({ g, odgrzewane: x.d !== d });
    }
    if (slot === 'ob') g.gosc = sum([...new Set(porcje.map(q => q.d))], x => pl.dni[x].gosc || 0);   // goście na obiad nie zmieniają kalorii domowników, tylko ilości do kupienia i ugotowania
    garnki.push(g);
    return g;
  }
  pl.dni.forEach((day, d) => {
    const r = day.ratio || {};
    garnek(day.sn, 'sn', d, obecniSlot(d, 'sn').filter(p => !dlaOsoby(day, p, 'sn')).map(p => ({ p, d, kcal: bud(p, d, 'sn') })), r.sn);
    OS.forEach(p => { const o = dlaOsoby(day, p, 'sn'); if (o && !nieob(day, p) && !pomija(day, p, 'sn' + p)) garnek(o, 'sn' + p, d, [{ p, d, kcal: bud(p, d, 'sn' + p) }], r['sn' + p]); });
    if (day.m13.wsp) {
      garnek(day.m13.wsp, 'm13', d, obecniSlot(d, 'm13').filter(p => !dlaOsoby(day, p, 'm13')).map(p => ({ p, d, kcal: bud(p, d, 'm13') })), r.m13);
      OS.forEach(p => { const o = dlaOsoby(day, p, 'm13'); if (o && !nieob(day, p) && !pomija(day, p, 'm13x' + p)) garnek(o, 'm13x' + p, d, [{ p, d, kcal: bud(p, d, 'm13x' + p) }], r['m13x' + p]); });
    }
    else obecni(d).forEach(p => { if (!pomija(day, p, 'm13' + p)) garnek(day.m13[p], 'm13' + p, d, [{ p, d, kcal: bud(p, d, 'm13' + p) }], r['m13' + p]); });
    if (day.ob) {
      const dd = day.ob2 && d + 1 < 7 ? [d, d + 1] : [d];
      garnek(day.ob, 'ob', d, dd.flatMap(x => obecniSlot(x, 'ob').filter(p => !(x === d && dlaOsoby(day, p, 'ob'))).map(p => ({ p, d: x, kcal: bud(p, x, 'ob') }))), r.ob);
      OS.forEach(p => { const o = dlaOsoby(day, p, 'ob'); if (o && !nieob(day, p) && !pomija(day, p, 'ob' + p)) garnek(o, 'ob' + p, d, [{ p, d, kcal: bud(p, d, 'ob' + p) }], r['ob' + p]); });
    }
    // koktajl ~18:00: jeden blender dla obojga (ONA mniejsza porcja, ON reszta + dosypka); osoba z osobnym daniem robi własny koktajl
    const k18dla = (id, slot, onJe, onaJe) => {
      const k = DB.dania.get(id); if (!k) return;
      if (!(k.podzial && k.podzial['~18:00'])) { const por0 = []; if (onaJe) por0.push({ p: 'ona', d, kcal: bud('ona', d, slot) }); if (onJe) por0.push({ p: 'on', d, kcal: bud('on', d, slot) }); garnek(id, slot, d, por0, r[slot]); return; }   // deser: porcje wg kalorii każdej osoby, bez dosypki
      const pz = k.podzial['~18:00'], bn = bud('on', d, slot), gs = bn / pz.on_kcal, reszta = (k.razem.kcal - pz.ona_kcal) * gs, por = [];
      if (onaJe) por.push({ p: 'ona', d, kcal: bud('ona', d, slot) });
      // day.dosyp[posiłek] = korekta białka dosypki (0 = bez, 0,5 = pół, 1,5 = więcej); odżywka w pełnych 5 g, a brakujące / nadmiarowe kalorie dostaje jego porcja z kielicha
      const md = pl.dni[d].dosyp && pl.dni[d].dosyp[slot], ds = bezDosypki ? 0 : md == null || md === 1 ? gs : Math.round(DB.dosypka.odzywka * gs * md / 5) * 5 / DB.dosypka.odzywka, dk = (bn - reszta) * ds / gs;
      if (onJe) por.push({ p: 'on', d, kcal: bn - dk });
      const g = garnek(id, slot, d, por, r[slot]);
      if (g && onJe && ds > 0) { g.dosypka = { skala: ds, kcal: dk, b: DB.dosypka.b * ds }; dni[d].on.kcal += dk; dni[d].on.b += g.dosypka.b; }
    };
    const je18 = p => !nieob(day, p) && !pomija(day, p, 'k18') && !dlaOsoby(day, p, 'k18');
    k18dla(day.k18, 'k18', je18('on'), je18('ona'));
    OS.forEach(p => { const o = dlaOsoby(day, p, 'k18'); if (o && !nieob(day, p) && !pomija(day, p, 'k18' + p)) k18dla(o, 'k18' + p, p === 'on', p === 'ona'); });
    OS.forEach(p => { if (shakeAkt(day, p)) { dni[d][p].kcal += DB.shake[p].kcal; dni[d][p].b += DB.shake[p].bialko; } });
  });
  const kolej = ['sn', 'snona', 'snon', 'm13', 'm13ona', 'm13on', 'm13xona', 'm13xon', 'ob', 'obona', 'obon', 'k18', 'k18ona', 'k18on'];
  const gr = sl => sl.startsWith('m13') ? 'm13' : bazaSlotu(sl), kolejGr = ['sn', 'm13', 'ob', 'k18'], os = g => { const q = new Set(g.porcje.map(x => x.p)); return q.size > 1 ? 0 : q.has('ona') ? 1 : 2; };
  dni.forEach(x => x.sloty.sort((p, q) => kolejGr.indexOf(gr(p.g.slot)) - kolejGr.indexOf(gr(q.g.slot)) || os(p.g) - os(q.g) || kolej.indexOf(p.g.slot) - kolej.indexOf(q.g.slot)));
  return { dni, garnki };
}

// ---------- układanie tygodnia ----------
function poniedzialek() {
  const t = new Date(); t.setHours(12, 0, 0, 0);
  const wd = t.getDay();                       // 0 = niedziela
  t.setDate(t.getDate() + (wd === 0 ? 1 : 1 - wd));
  return t.toISOString().slice(0, 10);
}
// Tydzień jest „żywy”, dopóki nie minął jego ostatni dzień (w niedzielę kończący się tydzień nadal trwa, choć poniedzialek() wskazuje już następny).
const tydzienZywy = start => dodajDni(start, 6) >= isoDzis();
function uporzadkujTygodnie() {   // dwa zapisane tygodnie nie mogą zaczynać się tego samego dnia (np. po jednoczesnych zmianach z dwóch telefonów): zostaje bieżący plan
  if (inny && plan && inny.start === plan.start) { inny = null; LS.del('inny'); Z([[['inny'], undefined]]); return true; }
  return false;
}
const biezPon = () => { const dz = isoDzis(); return dodajDni(dz, -((new Date(dz + 'T12:00:00').getDay() + 6) % 7)); };
const dodajDni = (iso, n) => { const t = new Date(iso + 'T12:00:00'); t.setDate(t.getDate() + n); return t.toISOString().slice(0, 10); };
const krotkaData = iso => new Date(iso + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric' });
// ---------- czego nie jecie ----------
const GRUPY_WYKL = {
  ryby: ['Ryby i owoce morza', /(^|[^a-z0-9])(losos|dorsz|tunczyk|ryb|krewet|sledz|makrel|paluszki rybne|anchois|mintaj|pstrag|halibut|surimi|kalmar|osmiorn|malz|owoce morza)/],
  wieprzowina: ['Wieprzowina', /(^|[^a-z0-9])(wieprz|boczek|boczk|bekon|kielbas|schab|zeberk|karkowk|szynk|salami|parowk|kabanos|wedlin|smalec)/],
  wolowina: ['Wołowina', /(^|[^a-z0-9])(wolow|cielec|rostbef|antrykot)/],
  drob: ['Drób', /(^|[^a-z0-9])(kurczak|indyk|drob|cwiartki|kaczk)/],
  jaja: ['Jaja', /(^|[^a-z0-9])(jaj|jajk|jajecz)/],
  nabial: ['Nabiał (bez odżywki)', /(^|[^a-z0-9])(mleko(?! kokos)|skyr|jogurt|ser |ser$|serek|twarog|smietan|maslo(?! orzech)|kefir|feta|parmezan|mozzarella|pesto)/],
  orzechy: ['Orzechy i orzeszki', /(^|[^a-z0-9])(orzech|orzesz|migdal|nerkowc|pistacj|pesto)/],
  gluten: ['Gluten (pszenica, żyto)', /(^|[^a-z0-9])(pszen|zytn|maka|makaron(?! ryzow)|manna|chleb|bulk|tortilla|pieczywo|kuskus|bulgur|lasagne|gnocchi|zacierk|zakwas|bagietk|paluszki)/],
  ostre: ['Ostre (chili)', /(^|[^a-z0-9])(chili|gochujang)/],
  grzyby: ['Grzyby i pieczarki', /(^|[^a-z0-9])(pieczark|grzyb)/],
  cebula: ['Cebula', /(^|[^a-z0-9])cebul/],
  czosnek: ['Czosnek', /(^|[^a-z0-9])(czosnek|czosnk)/]
};
const tekstDania = d => d._tw || (d._tw = znorm([d.nazwa, ...d.skladniki.map(i => (i.produkt || '') + ' ' + (i.nazwa || '')), ...(d.przyprawy || [])].join(' | ')));
const KOMP_WYKL = {};
const SLOWA_GRUP = { mieso: ['drob', 'wieprzowina', 'wolowina'], ryby: ['ryby'], ryba: ['ryby'], wedliny: ['wieprzowina'] };
function wzorWykl(w) {
  if (KOMP_WYKL[w]) return KOMP_WYKL[w];
  const al = !w.startsWith('g:') && SLOWA_GRUP[znorm(w)];   // wpisane słowo „mięso”, „ryby”, „wędliny” znaczy całą grupę
  const m = al ? new RegExp(al.map(k => GRUPY_WYKL[k][1].source).join('|')) : w.startsWith('g:') ? (GRUPY_WYKL[w.slice(2)] || [w, /$^/])[1] : new RegExp('(^|[^a-z0-9])' + znorm(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return (KOMP_WYKL[w] = m);
}
const etykietaWykl = w => w.startsWith('g:') ? (GRUPY_WYKL[w.slice(2)] || [w])[0] : w;
// Co z listy osoby p zawiera danie (puste = można jeść).
// Smaki odżywki białkowej: każdy koktajl (i deser z odżywką) ma w danych listę smaków, do których pasuje (d.smaki). Gdy zaznaczycie, jakie odżywki macie, koktajle bez wspólnego smaku odpadają.
const SMAK_NAR = 'smak odżywki (nie pasuje)';
const SMAKI_ODZ = [['wanilia', 'waniliowa'], ['czekolada', 'czekoladowa'], ['truskawka', 'truskawkowa'], ['jagoda', 'jagodowa / leśna'], ['malina', 'malinowa'], ['banan', 'bananowa'], ['kokos', 'kokosowa'], ['pistacja', 'pistacjowa'], ['ciastko', 'ciasteczkowa'], ['karmel', 'karmelowa'], ['kawa', 'kawowa'], ['orzech', 'orzechowa'], ['cynamon', 'cynamonowa'], ['cytryna', 'cytrynowa / sernikowa'], ['tropik', 'mango / tropikalna'], ['natural', 'naturalna (bez smaku)']];
const SMAKI_SLOWA = [[/wanil/, 'wanilia'], [/czekol|choco|kakao|brownie/, 'czekolada'], [/truskaw/, 'truskawka'], [/jagod|lesn|borowk/, 'jagoda'], [/malin/, 'malina'], [/banan/, 'banan'], [/kokos|bounty|raffaello/, 'kokos'], [/pistac/, 'pistacja'], [/ciastk|cookie|oreo|herbatnik/, 'ciastko'], [/karmel|toffee|kajmak/, 'karmel'], [/kaw|cappuc|latte|espresso|mocha|tiramisu/, 'kawa'], [/orzech|arachid|laskow|migdal|snickers/, 'orzech'], [/cynamon|churros|szarlot/, 'cynamon'], [/cytry|serni|limon/, 'cytryna'], [/mango|ananas|tropik|marakuj/, 'tropik'], [/natural|bez smak|neutral/, 'natural']];
const smakZTekstu = t => { const z = znorm(t); const r = SMAKI_SLOWA.find(([w]) => w.test(z)); return r ? r[1] : null; };
const pasujeSmak = d => !d.smaki || !smakiOdz.length || d.smaki.some(x => smakiOdz.includes(x));
const jestZOdzywka = d => !!(d.smaki && /^(koktajl|deser)/.test(d.typ));
// W składnikach koktajlu nazwa odżywki pokazuje smak, który macie i który do niego pasuje („odżywka pistacjowa”); bez wyboru zostaje nazwa z przepisu.
function nazwyOdzywki() {
  for (const d of DB.dania.values()) {
    if (!jestZOdzywka(d)) continue;
    const i = d.skladniki.find(x => x.produkt === 'odżywka białkowa'); if (!i) continue;
    if (i.nazwa0 === undefined) i.nazwa0 = i.nazwa;
    delete d._tw; delete d._szuk;
    const sm = d.smaki.find(x => smakiOdz.includes(x)), et = sm && (SMAKI_ODZ.find(([k]) => k === sm) || [])[1];
    i.nazwa = et ? 'odżywka ' + et.split(' ')[0] : i.nazwa0;
  }
}
function naruszenia(d, p) {
  const sm = pasujeSmak(d) ? [] : [SMAK_NAR];
  const lista = (wyklucz[p] || []).filter(w => znorm(w.replace(/^g:/, '')).length >= 2);
  if (!lista.length) return sm;
  const t = tekstDania(d);
  return lista.filter(w => {
    if (!wzorWykl(w).test(t)) return false;
    if (p === 'ona' && /cebul/.test(w.replace(/^g:/, '')) && /uzyj pora/.test(znorm(d.uwaga || ''))) return false;   // „cebula tylko dla niego — dla niej por”
    return true;
  }).map(etykietaWykl).concat(sm);
}
// Kody z bazy (K4, D32…) służą tylko do szukania, na ekranie jest sama nazwa.
// W widokach z kaloriami porcji „(mały)” nic nie wnosi; koktajl z wyłączonymi owocami nie udaje w nazwie, że je ma.
const nazwaDania = (d, g) => { let n = g ? d.nazwa.replace(/ \(mały\)$/, '') : d.nazwa; if (g && g.owF === 0) n = n.replace(/ z owocami i /, ' z ').replace(/ z owocami/, '').replace(/owo-owocowy/, 'owy').replace(/^Owocowo-(.)/, (m, c) => c.toUpperCase()).replace(/^Owocowy z /, 'Koktajl z '); return esc(n); };
// Sprawdzam danie tak, jak będzie gotowane (z zamiennikami „zawsze w tym daniu”).
const dopuszcza = (d, osoby) => { const x = zamienione(d, null, null); return osoby.every(p => !naruszenia(x, p).length); };
const bezSkladnikow = (d, osoby) => { const x = zamienione(d, null, null); return osoby.every(p => !naruszenia(x, p).some(w => w !== SMAK_NAR)); };   // sam skład, bez smaku odżywki
const KTO_PULI = { sn: OS, m13ona: ['ona'], m13on: ['on'], m13: OS, k18: OS, ob1: OS, ob2: OS, m13kokt: OS, m13dania: OS };
const osobySlotu = slot => osobaSlotu(slot) ? [osobaSlotu(slot)] : slot === 'm13ona' ? ['ona'] : slot === 'm13on' ? ['on'] : OS;
// ---------- skąd brać danie przy wykluczeniach ----------
// Szczeble od zwykłych zasad do poluzowanych: [dania, co poluzowałem, czy to danie zastępcze na obiad]. Dania z wykluczonym składnikiem nie wracają na żadnym szczeblu.
const DZIEN_OB = { 2: 'obiad_sroda', 5: 'obiad_sobota', 6: 'obiad_niedziela' };
const polacz = (...l) => [...new Set([].concat(...l))];
function szczeble(baza, d, dwa) {
  const P = DB.pula, auto = l => l.filter(x => !x.tylko_wybor), sn = auto(P.sn), dania = auto(P.m13dania), lekkie = polacz(dania, sn);
  if (baza === 'sn') return [[P.sn], [dania, 'na śniadanie: dania z drugiego śniadania'], [P.m13kokt, 'na śniadanie: koktajle']];
  if (baza === 'm13') return [[P.m13], [polacz(P.m13kokt, dania)], [sn, 'w weekend o 13:00: dania śniadaniowe']];
  if (baza === 'm13ona') return [[P.m13ona], [P.m13kokt, 'o 13:00 dla niej: duże koktajle'], [dania, 'o 13:00 dla niej: drugie danie zamiast koktajlu'], [sn, 'o 13:00 dla niej: danie śniadaniowe']];
  if (baza === 'm13on') return [[auto(P.m13on)], [sn, 'o 13:00 dla niego: dania śniadaniowe'], [P.m13kokt, 'o 13:00 dla niego: koktajle']];
  if (baza === 'k18') return [[P.k18], [P.deser, 'o 18:00: deser zamiast koktajlu'], [P.m13kokt], [lekkie, 'o 18:00: lekkie danie zamiast koktajlu']];
  const obiady = dwa
    ? [[P.ob2.filter(x => x.typ === (d === 0 ? 'obiad_zupa' : 'obiad_2dni'))], [P.ob2], [P.ob1]]
    : [[P.ob1.filter(x => x.typ === 'obiad' || x.typ === DZIEN_OB[d])], [polacz(P.ob1, P.ob2)]];
  return obiady.concat([
    [lekkie.filter(x => !/^s_/.test(skladnikGlowny(x.nazwa) || '')), 'na obiad: dania z drugiego śniadania i śniadań', true],
    [lekkie, 'na obiad: także dania na słodko', true]
  ]);
}
// Dania na posiłek: { lista, regula (co poluzowane), zast (obiad zastępczy), smak (smak odżywki pominięty) }. Pusta lista = nie mam nic bez wykluczonych składników.
function pulaPosilku(baza, d, dwa) {
  const sz = szczeble(baza, d, dwa), osoby = KTO_PULI[baza] || OS, czyste = l => l.filter(x => bezSkladnikow(x, osoby));
  for (let i = 0; i < sz.length; i++) {
    const [dania, regula, zast] = sz[i], a = czyste(dania), v = a.filter(x => !ukryte(x.id)), s = v.filter(x => dopuszcza(x, osoby));
    if (s.length) return { lista: s, regula, zast };
    if (v.length) return { lista: v, regula, zast, smak: true };
    if (!i && a.length && a.length === dania.length) return { lista: a };   // nic nie wykluczone, same usunięte z listy: jak dawniej
  }
  for (const [dania, regula, zast] of sz) { const a = czyste(dania); if (a.length) return { lista: a, regula, zast }; }
  return { lista: [] };
}
// Obiad na jeden dzień w miejsce odgrzewanego (odłożony wcześniej, jeśli nadal można go jeść).
function innyObiad(d, bez, zapisany) {
  const z = zapisany && DB.dania.get(zapisany); if (z && bezSkladnikow(z, OS)) return zapisany;
  const l = pulaPosilku('ob', d).lista, inne = l.filter(x => x.id !== bez), x = los(inne.length ? inne : l);
  return x ? x.id : null;
}
// Jakie zasady planu trzeba poluzować przy obecnych wykluczeniach (do pokazania użytkownikowi).
function poluzowane() {
  if (!wyklucz.ona.length && !wyklucz.on.length) return { brak: [], zasady: [] };
  const brak = new Set(), zasady = new Set(), ET = { sn: 'śniadanie', m13ona: '13:00 dla niej', m13on: '13:00 dla niego', m13: '13:00 w weekend', k18: 'posiłek o 18:00', ob: 'obiad' };
  const spr = (baza, r, ile) => {
    if (!r.lista.length) return brak.add(ET[baza]);
    if (r.regula) zasady.add(r.regula);
    if (r.smak) zasady.add('koktajle w innym smaku niż Wasza odżywka');
    if (ile && r.lista.length < ile) zasady.add(`${ET[baza]}: powtórki (${r.lista.length} ${mn(r.lista.length, 'danie', 'dania', 'dań')})`);
  };
  for (const [b, ile] of [['sn', 4], ['m13ona', 3], ['m13on', 3], ['m13', 2], ['k18', 4]]) spr(b, pulaPosilku(b), ile);
  const obiady = new Set();
  for (let d = 0; d < 7; d++) {
    const dwa = d === 0 || d === 3, r = pulaPosilku('ob', d, dwa);
    spr('ob', r); r.lista.forEach(x => obiady.add(x.id));
    if (dwa && r.zast) zasady.add('obiady bez gotowania na 2 dni');
  }
  if (obiady.size && obiady.size < 4) zasady.add(`obiad: powtórki (${obiady.size} ${mn(obiady.size, 'danie', 'dania', 'dań')})`);
  return { brak: [...brak], zasady: [...zasady] };
}
function luzyHtml() {
  const { brak, zasady } = poluzowane(); if (!brak.length && !zasady.length) return '';
  return `<div class="przyp luzy">${brak.length ? `<b>Brak dań bez wykluczonych składników: ${esc(brak.join(', '))}. Te miejsca w nowym planie zostają puste.</b>` : ''}${zasady.length ? `<details><summary>Przy tych wykluczeniach poluzowane zasady: ${zasady.length}</summary><ul>${zasady.map(z => `<li>${esc(z)}</li>`).join('')}</ul></details>` : ''}</div>`;
}
// Naruszenia w całym planie: gdzie posiłek zawiera coś, czego ktoś z jedzących go nie je.
function naruszeniaPlanu(pl, odDnia = '') {
  const out = [];
  pl.dni.forEach((day, d) => {
    if (odDnia && dodajDni(pl.start, d) < odDnia) return;
    const sloty = slotyDania(day);
    for (const [slot, id] of sloty) {
      const dish = zamienione(DB.dania.get(id), day, slot); if (!dish || zuzyte[kluczZ(d, slot, pl.start)]) continue;
      const kto = osobySlotu(slot).filter(p => !nieob(day, p) && !pomija(day, p, slot));
      const nar = kto.map(p => [p, naruszenia(dish, p)]).filter(x => x[1].length);
      if (nar.length) out.push({ d, slot, id, nar });
    }
  });
  return out;
}
function kandydat() {
  // dania z wykluczonym składnikiem nie wchodzą nigdy; gdy zwykłej puli brakuje, pulaPosilku schodzi szczebel niżej
  const P = Object.fromEntries(['sn', 'm13ona', 'm13on', 'm13', 'k18'].map(k => [k, pulaPosilku(k).lista]));
  const sn = tasuj(P.sn); while (P.sn.length && sn.length < 7) sn.push(los(P.sn));
  const bezPowt = (pula, n) => { const out = []; while (pula.length && out.length < n) { const x = los(pula); if (pula.length < 2 || x !== out[out.length - 1]) out.push(x); } return out; };
  const dd = bezPowt(P.m13on, 5),   // w tygodniu bez dań „na świeżo” (np. wrapy) — te tylko do ręcznego wyboru
     kk = bezPowt(P.k18, 7), mm = tasuj(P.m13ona), wk = tasuj(P.m13);
  const obiady = [null, null, null, null, null, null, null], dwa = [], pule = [];
  for (const i of [0, 1, 2, 3, 4, 5, 6]) {
    if (i && dwa[i - 1]) continue;                                   // odgrzewany z wczoraj
    let r = null;
    if (i === 0 || i === 3) { r = pulaPosilku('ob', i, true); dwa[i] = r.lista.length > 0 && !r.zast; if (!dwa[i]) r = null; }
    r = r || pulaPosilku('ob', i);
    pule[i] = r.lista; obiady[i] = los(r.lista) || null;
  }
  { // bez powtórzeń w tygodniu: to samo albo bardzo podobne danie (np. dwa spaghetti) losuję ponownie z puli tego dnia
    const rodz = new Set();
    obiady.forEach((o, i) => { if (!o) return; if (rodz.has(rodzinaDania(o))) { const alt = pule[i].filter(x => !rodz.has(rodzinaDania(x))); if (alt.length) obiady[i] = los(alt); } rodz.add(rodzinaDania(obiady[i])); });
  }
  const idz = x => x ? x.id : null;
  const dni = [];
  for (let d = 0; d < 7; d++) {
    const weekend = d >= 5;
    dni.push({
      sn: idz(sn[d]),
      m13: weekend && wk.length ? { wsp: wk[(d - 5) % wk.length].id } : { ona: idz(mm[d % mm.length]), on: idz(dd[d % dd.length]) },
      ob: idz(obiady[d]),
      ob2: !!dwa[d],
      k18: idz(kk[d]),
      tr: { ona: false, on: false },
      ratio: {}
    });
  }
  return { start: poniedzialek(), dni };
}
// ---------- białko: cel to dolna część widełek (bMin … bMin + 10%) ----------
// Kara za dzień jednej osoby: za mało boli najbardziej, powyżej bHi mniej, powyżej bMax podwójnie.
const karaBialka = (b, c) => b < c.bMin - 0.5 ? 3 * (c.bMin - b) : b > c.bHi ? (b - c.bHi) + Math.max(0, b - c.bMax) : 0;
const BIAL_POZIOMY = [1, 0.9, 1.1, 0.8, 1.2, 0.7, 1.3, 0.6, 1.4], DOSYP_POZIOMY = [1, 0.5, 0, 1.5];
// Drobna korekta po ułożeniu dań: dzień po dniu zmieniam ilość odżywki i skyru (day.bial) oraz dosypkę (day.dosyp), dopóki zbliża to białko do celu.
// Kalorie, dania, pory i powtórki zostają. wolno(d, posiłek) = false: tego posiłku nie ruszam (zjedzony, zablokowany, kupiony). Zwraca liczbę zmienionych posiłków.
function wyrownajBialko(pl, c, wolno) {
  let zmienione = 0;
  const nikt = { ona: true, on: true };
  for (let d = 0; d < 7; d++) {
    const day = pl.dni[d];
    // liczę tylko ten dzień i sąsiednie (obiad na dwa dni łączy je w jeden garnek): szybciej na telefonie
    const maly = () => ({ start: pl.start, dni: pl.dni.map((x, i) => Math.abs(i - d) <= 1 ? x : Object.assign({}, x, { nb: nikt })) });
    const licz = () => oblicz(maly(), c);
    const koszt = w => sum(OS, p => nieob(day, p) ? 0 : karaBialka(w.dni[d][p].b, c[p]))
      + sum(Object.values(day.bial || {}), f => 4 * Math.abs(f - 1)) + sum(Object.values(day.dosyp || {}), m => 2 * Math.abs(m - 1));   // bez wyraźnego zysku przepis zostaje taki, jak był
    const w0 = licz(), pola = [];
    for (const g of w0.garnki) {
      if (g.d !== d || bazaSlotu(g.slot) === 'ob' || (wolno && !wolno(d, g.slot))) continue;
      if (g.dish.skladniki.some(krokBialka)) pola.push({ pole: 'bial', slot: g.slot, poziomy: BIAL_POZIOMY });
      const k = g.dish.podzial && g.dish.podzial['~18:00'];
      if (k && bazaSlotu(g.slot) === 'k18' && g.porcje.some(q => q.p === 'on')) pola.push({ pole: 'dosyp', slot: g.slot, poziomy: DOSYP_POZIOMY });
    }
    if (!pola.length) continue;
    const przed = JSON.stringify([day.bial || {}, day.dosyp || {}]);
    const ustaw = (f, v) => { const o = day[f.pole] = day[f.pole] || {}; if (v === 1) delete o[f.slot]; else o[f.slot] = v; if (!Object.keys(o).length) delete day[f.pole]; };
    let naj = koszt(w0);
    for (let obrot = 0; obrot < 8 && naj > 0.01; obrot++) {
      let lepsza = null;
      for (const f of pola) {
        const byl = day[f.pole] && day[f.pole][f.slot] != null ? day[f.pole][f.slot] : 1;
        for (const v of f.poziomy) {
          if (v === byl) continue;
          ustaw(f, v); const k = koszt(licz());
          if (k < naj - 0.5) { naj = k; lepsza = { f, v }; }
        }
        ustaw(f, byl);
      }
      if (!lepsza) break;
      ustaw(lepsza.f, lepsza.v);
    }
    const po = JSON.stringify([day.bial || {}, day.dosyp || {}]);
    if (po !== przed) zmienione += pola.filter(f => JSON.stringify((JSON.parse(przed)[f.pole === 'bial' ? 0 : 1])[f.slot]) !== JSON.stringify(day[f.pole] && day[f.pole][f.slot])).length;
  }
  return zmienione;
}
let _zwKontekst = null;
const ZW_WAGA = { straty: 20, paczki: 1 };
function ocena(pl, c) {
  const w = oblicz(pl, c);
  let kara = 0;
  w.dni.forEach((x, i) => OS.forEach(p => { if (nieob(pl.dni[i], p)) return; kara += 2 * Math.max(0, c[p].bMin - x[p].b) + Math.max(0, x[p].b - c[p].bMax) + 0.05 * Math.max(0, x[p].b - c[p].bHi); }));   // nadwyżkę zdejmuje głównie korekta odżywki i skyru; tu tylko lekka preferencja, żeby nie psuć zakupów i nie mnożyć powtórek
  const nz = id => ((DB.dania.get(id) || {}).nazwa || '').toLowerCase();
  let tunczyk = 0;
  pl.dni.forEach((day, d) => {
    if (d && nz(day.sn).startsWith('owsianka') && nz(pl.dni[d - 1].sn).startsWith('owsianka')) kara += 25;
    if (day.m13.on && nz(day.m13.on).includes('tuńczyk')) tunczyk++;
    if (day.m13.on && nz(day.m13.on).includes('past') && nz(day.sn).includes('past')) kara += 15;
  });
  kara += 20 * Math.max(0, tunczyk - 1);
  pl.dni.flatMap(day => [day.sn, day.k18, day.ob, day.m13.wsp, day.m13.ona, day.m13.on]).filter(Boolean).forEach(id => { if (ukryte(id)) kara += 200; });
  // ta sama osoba nie pije tego samego koktajlu o 13:00 i ~18:00 (mała i duża wersja to ten sam smak)
  const kokt = id => { const x = id && DB.dania.get(id); return x && /^koktajl/.test(x.typ || '') ? x.nazwa.replace(/ \(mały\)$/, '') : null; };
  pl.dni.forEach(day => { const wiecz = kokt(day.k18); if (wiecz) [day.m13.wsp, day.m13.ona, day.m13.on].forEach(id => { if (kokt(id) === wiecz) kara += 500; }); });
  w.garnki.forEach(g => { if ((g.sw || g.s) > 1.7 || (g.sw || g.s) < 0.55) kara += 10; });
  kara += 300 * naruszeniaPlanu(pl).length + smakKara(pl) + sezonKara(pl);                       // dania z wykluczonymi składnikami to ostateczność
  // zero waste: symulacja lodówki z drugim zapisanym tygodniem i stanem lodówki. Kara za opakowania, których resztka zepsuje się, zanim plan ją zużyje, i za liczbę kupowanych opakowań.
  if (_zwKontekst) {
    const ev = zdarzeniaTygodnia({ start: _zwKontekst.start, dni: pl.dni, zuz: {} }, w, []).concat(_zwKontekst.inne), sm = symulujZapasy(ev, _zwKontekst.stan, _zwKontekst.T);
    kara += ZW_WAGA.straty * sm.koszt + ZW_WAGA.paczki * sm.paczki;
  }
  return kara;
}
const paczka = () => ({ start: plan.start, dni: plan.dni, odhaczone, zuzyte });
const paczkaDoChmury = b => b ? { start: b.start, dni: Object.fromEntries(b.dni.map((d, i) => [String(i), d])), odhaczone: b.odhaczone || {}, zuzyte: b.zuzyte || {} } : undefined;
function paczkaZChmury(c) {
  if (!c || !c.start || !c.dni) return null;
  const dni = [0, 1, 2, 3, 4, 5, 6].map(i => c.dni[i]);
  if (!dni.every(Boolean)) return null;
  return { start: c.start, dni: dni.map(d => Object.assign({ ratio: {}, tr: { ona: false, on: false } }, d)), odhaczone: c.odhaczone || {}, zuzyte: c.zuzyte || {} };
}
// ---------- archiwum tygodni (tylko na tym telefonie, nie jest wysyłane do chmury) ----------
// Każdy ułożony tydzień zapisuje się sam w pamięci tego telefonu: do 4 wersji każdego z 10 ostatnich tygodni. Nowa wersja powstaje przy dużej zmianie
// (inne dania w 4 i więcej miejscach: ułożenie od nowa albo nadpisanie z drugiego telefonu), drobne zmiany aktualizują ostatnią wersję.
// Gdy tydzień zniknie, da się go przywrócić stąd (Dziś, Plan albo Więcej → Zapisane tygodnie).
let archiwum = LS.get('archiwumTyg', {});
const kopiaJ = x => JSON.parse(JSON.stringify(x == null ? {} : x));
const idyTyg = dni => dni.flatMap(dd => [dd.sn, dd.m13 && (dd.m13.wsp || dd.m13.ona), dd.m13 && dd.m13.on, dd.ob, dd.k18]);
const roznicaTyg = (a, b) => { const x = idyTyg(a), y = idyTyg(b); return x.reduce((n, v, i) => n + (v !== y[i] ? 1 : 0), 0); };
const tydzienPoprawny = dni => Array.isArray(dni) && dni.length === 7 && dni.every(dd => dd && [dd.sn, dd.k18, dd.ob, dd.m13 && dd.m13.wsp, dd.m13 && dd.m13.ona, dd.m13 && dd.m13.on].every(id => !id || DB.dania.has(id)));
const zakresTyg = st => `${krotkaData(st)}–${krotkaData(dodajDni(st, 6))}`;
function archiwizuj(wymus) {
  try {
    if (!DB.dania || !DB.dania.size) return;
    let zm = false;
    for (const w of [plan && plan.dni ? { start: plan.start, dni: plan.dni, odhaczone, zuzyte } : null, inny && inny.dni ? { start: inny.start, dni: inny.dni, odhaczone: inny.odhaczone, zuzyte: inny.zuzyte } : null]) {
      if (!w || !tydzienPoprawny(w.dni) || dodajDni(w.start, 6) < dodajDni(isoDzis(), -21)) continue;
      const lista = archiwum[w.start] = archiwum[w.start] || [], ost = lista[0], e = stabilny([w.odhaczone || {}, w.zuzyte || {}]), h = stabilny(w.dni);
      if (ost && ost.h === h) { if (ost.e !== e) { ost.odhaczone = kopiaJ(w.odhaczone); ost.zuzyte = kopiaJ(w.zuzyte); ost.e = e; zm = true; } continue; }
      if (ost && !wymus && roznicaTyg(ost.dni, w.dni) < 4) { Object.assign(ost, { h, e, dni: kopiaJ(w.dni), odhaczone: kopiaJ(w.odhaczone), zuzyte: kopiaJ(w.zuzyte) }); zm = true; continue; }
      lista.unshift({ t: Date.now(), h, e, dni: kopiaJ(w.dni), odhaczone: kopiaJ(w.odhaczone), zuzyte: kopiaJ(w.zuzyte) }); lista.length = Math.min(lista.length, 4); zm = true;
    }
    const kl = Object.keys(archiwum).sort(); while (kl.length > 10) { delete archiwum[kl.shift()]; zm = true; }
    if (zm) LS.set('archiwumTyg', archiwum);
  } catch (e) { /* archiwum nie może blokować aplikacji */ }
}
const czasArch = t => new Date(t).toLocaleString('pl-PL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
const ofertaArchiwum = start => { const l = archiwum[start]; if (!l || !l.length || !tydzienPoprawny(l[0].dni)) return ''; return `<p class="mute" style="margin:8px 0">Ten tydzień masz zapisany na tym telefonie (${czasArch(l[0].t)}).</p><button class="btn szeroki" data-przywroc-tydz="${start}:0">Przywróć zapisany tydzień</button> `; };
async function przywrocTydzien(start, i) {
  const w = (archiwum[start] || [])[i];
  if (!w || !tydzienPoprawny(w.dni)) { pokazToast('Tej wersji nie da się przywrócić.'); return; }
  if (tygodnieZapisane().some(t => t.start === start) && !(await pytaj(`Zastąpić tydzień ${zakresTyg(start)}?`, 'Obecna wersja tego tygodnia zostanie podmieniona. Zostaje też w zapisanych tygodniach, więc da się do niej wrócić.', 'Przywróć', false))) return;
  archiwizuj(true);
  const n = { start, dni: kopiaJ(w.dni), odhaczone: kopiaJ(w.odhaczone), zuzyte: kopiaJ(w.zuzyte) };
  if (plan && plan.start === start) { plan = { start, dni: n.dni }; odhaczone = n.odhaczone; zuzyte = n.zuzyte; }
  else if (inny && inny.start === start) inny = n;
  else if (!plan || !tydzienZywy(plan.start)) { plan = { start, dni: n.dni }; odhaczone = n.odhaczone; zuzyte = n.zuzyte; }
  else inny = n;
  uporzadkujTygodnie();
  LS.set('plan', plan); LS.set('odhaczone', odhaczone); LS.set('zuzyte', zuzyte); LS.set('inny', inny);
  Z([[['start'], plan.start], [['dni'], dniMapa()], [['odhaczone'], odhaczone], [['zuzyte'], zuzyte], [['inny'], paczkaDoChmury(inny)]]);
  otwartyDzien = null; otwartyIso = null; try { zamknijOkno(); } catch (e) { /* nic */ }
  rysuj(); pokazToast(`Przywrócono tydzień ${zakresTyg(start)}`);
}
function oknoHistoriaTygodni() {
  const kl = Object.keys(archiwum).filter(x => archiwum[x].length).sort().reverse();
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Zapisane tygodnie</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
    <p class="mute">Tygodnie zapisują się same na tym telefonie (nie w chmurze). Jeśli któryś zniknie, przywrócisz go stąd.</p>
    ${kl.length ? kl.map(st => `<div class="karta"><b>${zakresTyg(st)}</b>${archiwum[st].map((w, i) => `<div class="wpis"><span>${i === 0 ? 'Najnowsza wersja' : 'Starsza wersja'} · ${czasArch(w.t)}<br><span class="mute">zjedzone posiłki: ${Object.keys(w.zuzyte || {}).length}</span></span><button class="btn maly" data-przywroc-tydz="${st}:${i}">Przywróć</button></div>`).join('')}</div>`).join('') : `<div class="pusty">${ILU.postepyBezDanych}<b>Brak zapisanych tygodni</b><span>Pojawią się po ułożeniu pierwszego tygodnia.</span></div>`}`;
  $('#modal').hidden = false;
}
// Zamienia oglądany tydzień z drugim zapisanym (żaden się nie kasuje).
function przelaczTydzien() {
  if (!inny) return false;
  const b = inny; inny = paczka();
  plan = { start: b.start, dni: b.dni }; odhaczone = b.odhaczone || {}; zuzyte = b.zuzyte || {};
  if (!tydzienZywy(inny.start)) inny = null;                // miniony tydzień nie jest już potrzebny (w chmurze zostaje, aż powstanie nowy)
  LS.set('plan', plan); LS.set('odhaczone', odhaczone); LS.set('zuzyte', zuzyte); LS.set('inny', inny);   // zamiana tylko u mnie: w chmurze tygodnie zostają na swoich miejscach
  otwartyDzien = null;
  return true;
}
// start = poniedziałek układanego tygodnia; bez niego: zostaje data obecnego planu (jeśli to bieżący lub przyszły tydzień), inaczej bieżący poniedziałek
// Poprawia gotowy układ tygodnia: dla każdego posiłku próbuje innych dań tego samego typu i zostawia zmianę, jeśli obniża całą ocenę (straty, liczba opakowań, białko, smak, wykluczenia).
function poprawUklad(k, c, blok, limitMs) {
  const t0 = performance.now(), P = DB.pula;
  const pola = [];
  k.dni.forEach((day, d) => {
    const dod = (slot, id, pula, ustaw) => {
      if (!id || (blok && blok[d] && blok[d][slot])) return;
      const baza = bazaSlotu(slot), zast = !pula.some(x => x.id === id);   // danie zastępcze (wykluczenia): szukam wśród zastępczych, bez warunku typu
      pola.push({ d, slot, id, zast, ustaw, pula: zast ? pulaPosilku(baza, d, !!day.ob2).lista : pula.filter(x => bezSkladnikow(x, KTO_PULI[baza] || OS)) });
    };
    dod('sn', day.sn, P.sn, v => { day.sn = v; });
    if (day.m13.wsp) dod('m13', day.m13.wsp, P.m13, v => { day.m13.wsp = v; }); else { dod('m13ona', day.m13.ona, jestKokt(day.m13.ona) ? P.m13ona : P.m13on, v => { day.m13.ona = v; }); dod('m13on', day.m13.on, pulaM13Os(day.m13.on).filter(x => !x.tylko_wybor), v => { day.m13.on = v; }); }
    dod('ob', day.ob, day.ob2 ? P.ob2.concat(P.ob1) : P.ob1, v => { day.ob = v; });
    dod('k18', day.k18, (DB.dania.get(day.k18) || {}).typ === 'deser' ? P.deser : P.k18, v => { day.k18 = v; });
  });
  // powtórzenia tego samego dania w tygodniu to zła cena za mniej opakowań: każde powtórzenie ponad pierwsze kosztuje
  const powt = () => { const grupy = { sn: [], on: [], ona: [], ob: [], k18: [] }; k.dni.forEach(dd => { grupy.sn.push(dd.sn); grupy.on.push(dd.m13.wsp || dd.m13.on); if (dd.m13.ona) grupy.ona.push(dd.m13.ona); if (dd.ob) grupy.ob.push(dd.ob); grupy.k18.push(dd.k18); }); return Object.values(grupy).reduce((n, l) => n + l.filter(Boolean).length - new Set(l.filter(Boolean)).size, 0); };
  const cel = () => ocena(k, c) + 60 * powt();
  let najO = cel();
  for (let przebieg = 0; przebieg < 3; przebieg++) {
    let zmiana = false;
    for (const p of pola) {
      const obecny = DB.dania.get(p.id); if (!obecny) continue;
      for (const alt of p.pula) {
        if (performance.now() - t0 > limitMs) return najO;
        if (alt.id === p.id || ukryte(alt.id) || !(p.zast ? true : p.slot === 'ob' && !k.dni[p.d].ob2 ? (alt.typ === 'obiad' || alt.typ === ({ 2: 'obiad_sroda', 5: 'obiad_sobota', 6: 'obiad_niedziela' })[p.d]) : alt.typ === obecny.typ)) continue;
        const stary = p.id; p.ustaw(alt.id);
        const o = cel();
        if (o < najO - 0.5) { najO = o; p.id = alt.id; zmiana = true; } else p.ustaw(stary);
      }
    }
    if (!zmiana) break;
  }
  return najO;
}
function ulozTydzien(start, zachowaj) {
  autoZjedz();        // minione posiłki schodzą z lodówki, zanim zastąpię ich tydzień
  archiwizuj(true);   // stary układ zostaje w archiwum, zanim go zastąpię nowym
  const c = cele();
  let naj = null, najK = Infinity;
  { const st0 = start || (plan && plan.start && plan.start >= poniedzialek() ? plan.start : poniedzialek()), inneT = tygodnieZapisane().filter(t => t.start !== st0), T = Math.max(dzienIdx(dodajDni(st0, 7)), ...inneT.map(t => dzienIdx(dodajDni(t.start, 7))));
    _bezAuto++; try { _zwKontekst = { start: st0, T, stan: stanLodowki(), inne: inneT.flatMap(t => zdarzeniaTygodnia(t, oblicz({ start: t.start, dni: t.dni }, c), [])) }; } finally { _bezAuto--; } }
  try { for (let i = 0; i < 300; i++) { const k = kandydat(), o = ocena(k, c); if (o < najK) { naj = k; najK = o; } } } finally { _zwKontekst = null; }
  const tenSam = !!(plan && plan.start === (start || (plan.start >= poniedzialek() ? plan.start : poniedzialek())));
  const zjedzoneSloty = tenSam && Object.keys(zuzyte).length ? oblicz(plan, c).garnki.filter(g => dniGarnka(g).some(d => zuzyte[kluczZ(d, g.slot)])).map(g => [g.d, g.slot]) : [];
  // zachowaj zaznaczone treningi z poprzedniego planu
  if (plan) naj.dni.forEach((d, i) => { d.tr = Object.assign({ ona: false, on: false }, plan.dni[i] && plan.dni[i].tr); });
  naj.start = start || (plan && plan.start && plan.start >= poniedzialek() ? plan.start : poniedzialek());
  if (plan && plan.start === naj.start) naj.dni.forEach((d, i) => {   // zablokowane dania zostają przy losowaniu tego samego tygodnia
    const st = plan.dni[i]; if (!st || !st.blok) return; d.blok = st.blok; d.ratio = d.ratio || {};
    for (const sl of Object.keys(st.blok).filter(k => st.blok[k])) {
      if (osobaSlotu(sl)) { const po = osobaSlotu(sl), ba = bazaSlotu(sl); if (st.dla && st.dla[po] && st.dla[po][ba]) { d.dla = d.dla || {}; d.dla[po] = d.dla[po] || {}; d.dla[po][ba] = st.dla[po][ba]; } } else if (sl === 'm13') d.m13.wsp = st.m13.wsp; else if (sl === 'm13ona') d.m13.ona = st.m13.ona; else if (sl === 'm13on') d.m13.on = st.m13.on; else if (sl === 'ob') { d.ob = st.ob; d.ob2 = st.ob2; } else d[sl] = st[sl];
      if (st.ratio && st.ratio[sl] !== undefined) d.ratio[sl] = st.ratio[sl];
      for (const pole of ['bial', 'dosyp']) if (st[pole] && st[pole][sl] !== undefined) { d[pole] = d[pole] || {}; d[pole][sl] = st[pole][sl]; }
    }
  });
  if (plan && plan.start === naj.start) naj.dni.forEach((d, i) => { if (plan.dni[i] && plan.dni[i].nb) d.nb = plan.dni[i].nb; if (plan.dni[i] && plan.dni[i].pom) d.pom = plan.dni[i].pom; });   // przy losowaniu tego samego tygodnia zostają dni „bez niego/niej”
  // tydzień ułożony w połowie: wcześniejszych dni nikt nie jadł wg tego planu, więc nie zdejmą się same
  naj.dni.forEach((d, i) => { const u = tenSam ? plan.dni[i] && plan.dni[i].uloz : (isoDzis() > naj.start ? isoDzis() : null); if (u) d.uloz = u; });
  const zjedzBlok = zachowajZjedzone(naj, zjedzoneSloty);
  if (tenSam) naj.dni.forEach((d, i) => { for (const p of ['shz', 'shzIle', 'poza']) if (plan.dni[i] && plan.dni[i][p]) d[p] = plan.dni[i][p]; });   // wypite shake'i i rzeczy spoza planu już się wydarzyły
  { // poprawiam układ (zero waste), nie ruszając zablokowanych ani zjedzonych dań
    const st1 = naj.start, blok = naj.dni.map((dd, i) => Object.assign({}, dd.blok, zjedzBlok[i]));
    const inneT = tygodnieZapisane().filter(t => t.start !== st1), T = Math.max(dzienIdx(dodajDni(st1, 7)), ...inneT.map(t => dzienIdx(dodajDni(t.start, 7))));
    _bezAuto++; try { _zwKontekst = { start: st1, T, stan: stanLodowki(), inne: inneT.flatMap(t => zdarzeniaTygodnia(t, oblicz({ start: t.start, dni: t.dni }, c), [])) }; } finally { _bezAuto--; }
    try { poprawUklad(naj, c, blok, 2500); } finally { _zwKontekst = null; }
    wyrownajBialko(naj, c, (d, slot) => !blok[d][slot]);   // nowy układ: dosypka, odżywka i skyr pod Wasze białko (zjedzone i zablokowane bez zmian)
  }
  // układam drugi tydzień obok: obecny (bieżący lub przyszły) zostaje zapisany i da się do niego wrócić
  if (zachowaj && plan && plan.dni && tydzienZywy(plan.start) && plan.start !== naj.start) inny = paczka();
  plan = naj; odhaczone = {}; zuzyte = tenSam ? zuzyte : {};
  LS.set('plan', plan); LS.set('odhaczone', odhaczone); LS.set('zuzyte', zuzyte); LS.set('inny', inny);
  Z([[['start'], plan.start], [['dni'], dniMapa()], [['odhaczone'], {}], [['zuzyte'], zuzyte], [['inny'], paczkaDoChmury(inny)]]);
}
// Zjedzone posiłki zostają w nowym układzie tak, jak były (danie, porcje, zamiany). Zwraca blokady na czas układania.
function zachowajZjedzone(naj, sloty) {
  const blok = naj.dni.map(() => ({}));
  for (const [i, sl] of sloty) {
    const st = plan.dni[i], d = naj.dni[i], baza = osobaSlotu(sl) ? bazaSlotu(sl) : sl.startsWith('m13') ? 'm13' : sl;
    if (baza === 'm13') d.m13 = kopiaJ(st.m13);
    else if (baza === 'ob') {
      const ost = st.ob2 && i < 6 ? i + 1 : i;
      for (let j = i; j <= ost; j++) { naj.dni[j].ob = plan.dni[j].ob; naj.dni[j].ob2 = plan.dni[j].ob2; blok[j].ob = true; }
      if (i > 0 && naj.dni[i - 1].ob2 && !plan.dni[i - 1].ob2) naj.dni[i - 1].ob2 = false;
      const po = ost + 1; if (po < 7 && !naj.dni[po].ob && !naj.dni[ost].ob2) naj.dni[po].ob = innyObiad(po, null, plan.dni[po].ob);
    } else d[baza] = st[baza];
    for (const p of OS) if (st.dla && st.dla[p] && st.dla[p][baza]) { d.dla = d.dla || {}; d.dla[p] = d.dla[p] || {}; d.dla[p][baza] = st.dla[p][baza]; }
    for (const pole of ['ratio', 'zam', 'fix', 'bial', 'dosyp']) if (st[pole] && st[pole][sl] !== undefined) { d[pole] = d[pole] || {}; d[pole][sl] = kopiaJ(st[pole][sl]); }
    if (st.gosc) d.gosc = st.gosc;
    blok[i][sl] = true;
  }
  return blok;
}
// Jeśli w planie jest danie, którego już nie ma w bazie (np. usunięte), zastępuję je innym z tej samej grupy i synchronizuję zmianę.
// Koktajle to tylko skyr, mleko, odżywka i ewentualnie owoce (smak daje odżywka), więc przepisy o tym samym składzie zostały scalone. Stare wybory w planie i oceny przechodzą na odpowiednik.
const STARE_DANIA = {
  'k2-kakaowo-orzechowy-maly': 'k28-kokosowo-bananowy-maly',
  'k3-malinowo-bananowy-z-maslem-orzechowym-maly': 'k36-truskawkowo-bananowy-maly',
  'k5-truskawkowy-z-granola': 'k4-jagodowy-klasyk',
  'k7-malinowo-waniliowy': 'k36-truskawkowo-bananowy',
  'k3-malinowo-bananowy-z-maslem-orzechowym': 'k36-truskawkowo-bananowy',
  'k2-kakaowo-orzechowy': 'k28-kokosowo-bananowy',
  'k9-wisniowo-kakaowy': 'k4-jagodowy-klasyk',
  'k20-pistacjowy-z-miodem-i-wanilia': 'k29-kokosowy-waniliowy',
  'k21-pistacjowo-czekoladowy': 'k29-kokosowy-waniliowy',
  'k22-pistacjowo-kokosowy': 'k29-kokosowy-waniliowy',
  'k23-pistacjowe-latte': 'k29-kokosowy-waniliowy',
  'k25-kokosowo-czekoladowy': 'k29-kokosowy-waniliowy',
  'k26-kokosowy-z-ananasem': 'k4-jagodowy-klasyk',
  'k27-kokosowo-mango': 'k4-jagodowy-klasyk',
  'k30-czekoladowo-malinowy': 'k4-jagodowy-klasyk',
  'k31-ciasteczkowy-z-granola': 'k29-kokosowy-waniliowy',
  'k32-slony-karmel-z-daktylami': 'k24-pistacjowy-z-daktylami',
  'k33-kawowy-z-bananem': 'k28-kokosowo-bananowy',
  'k34-orzechowy-z-platkami': 'k28-kokosowo-bananowy',
  'k35-cynamonowy-churros': 'k28-kokosowo-bananowy',
  'k37-jagodowy-z-platkami': 'k4-jagodowy-klasyk',
  'k38-sernikowy-z-cytryna': 'k29-kokosowy-waniliowy',
  'k39-tropikalny-z-chia': 'k4-jagodowy-klasyk',
  'k40-bananowo-czekoladowy-z-orzechami-wloskimi': 'k28-kokosowo-bananowy',
  'k20-pistacjowy-z-miodem-i-wanilia-maly': 'k29-kokosowy-waniliowy-maly',
  'k21-pistacjowo-czekoladowy-maly': 'k29-kokosowy-waniliowy-maly',
  'k22-pistacjowo-kokosowy-maly': 'k29-kokosowy-waniliowy-maly',
  'k23-pistacjowe-latte-maly': 'k29-kokosowy-waniliowy-maly',
  'k25-kokosowo-czekoladowy-maly': 'k29-kokosowy-waniliowy-maly',
  'k26-kokosowy-z-ananasem-maly': 'k15-mango-z-granola-maly',
  'k27-kokosowo-mango-maly': 'k15-mango-z-granola-maly',
  'k30-czekoladowo-malinowy-maly': 'k15-mango-z-granola-maly',
  'k31-ciasteczkowy-z-granola-maly': 'k29-kokosowy-waniliowy-maly',
  'k32-slony-karmel-z-daktylami-maly': 'k24-pistacjowy-z-daktylami-maly',
  'k33-kawowy-z-bananem-maly': 'k28-kokosowo-bananowy-maly',
  'k34-orzechowy-z-platkami-maly': 'k28-kokosowo-bananowy-maly',
  'k35-cynamonowy-churros-maly': 'k28-kokosowo-bananowy-maly',
  'k37-jagodowy-z-platkami-maly': 'k15-mango-z-granola-maly',
  'k38-sernikowy-z-cytryna-maly': 'k29-kokosowy-waniliowy-maly',
  'k39-tropikalny-z-chia-maly': 'k15-mango-z-granola-maly',
  'k40-bananowo-czekoladowy-z-orzechami-wloskimi-maly': 'k28-kokosowo-bananowy-maly',
  'k8-mango-z-granola': 'k4-jagodowy-klasyk',
  'k16-brzoskwiniowy-z-granola': 'k4-jagodowy-klasyk',
  'k11-wisniowy-z-granola-maly': 'k15-mango-z-granola-maly',
  'k13-brzoskwiniowo-waniliowy-maly': 'k15-mango-z-granola-maly',
  'k17-bananowo-czekoladowy': 'k28-kokosowo-bananowy',
};
function migrujDania() {
  const zm = [], nowy = id => STARE_DANIA[id];
  const tydzien = (tyg, sciezka, zapisz) => {
    let ile = zm.length;
    tyg.dni.forEach((day, i) => {
      const p = [...sciezka, String(i)];
      const byly = []; for (const [sl, id] of [['sn', day.sn], ['k18', day.k18], ['m13', day.m13 && day.m13.wsp], ['m13ona', day.m13 && day.m13.ona], ['m13on', day.m13 && day.m13.on], ...OS.flatMap(os => ['sn', 'm13', 'ob', 'k18'].map(b => [nazwaSl(b, os), day.dla && day.dla[os] && day.dla[os][b]]))]) if (nowy(id)) byly.push(sl);
      for (const sl of byly) for (const pole of ['fix', 'zam']) if (day[pole] && day[pole][sl]) { delete day[pole][sl]; zm.push([[...p, pole, sl], undefined]); }
      for (const k of ['sn', 'k18']) if (nowy(day[k])) { day[k] = nowy(day[k]); zm.push([[...p, k], day[k]]); }
      for (const k of ['wsp', 'ona', 'on']) if (day.m13 && nowy(day.m13[k])) { day.m13[k] = nowy(day.m13[k]); zm.push([[...p, 'm13', k], day.m13[k]]); }
      for (const os of OS) for (const b of ['sn', 'm13', 'ob', 'k18']) { const id = day.dla && day.dla[os] && day.dla[os][b]; if (id && nowy(id)) { day.dla[os][b] = nowy(id); zm.push([[...p, 'dla', os, b], nowy(id)]); } }
    });
    if (zm.length > ile) zapisz();
  };
  if (plan && plan.dni) tydzien(plan, ['dni'], () => LS.set('plan', plan));
  if (inny && inny.dni) tydzien(inny, ['inny', 'dni'], () => LS.set('inny', inny));
  for (const [stare, id] of Object.entries(STARE_DANIA)) {
    if (rat[stare]) { rat[id] = rat[id] || {}; for (const [os, v] of Object.entries(rat[stare])) if (!rat[id][os]) { rat[id][os] = v; zm.push([['rat', id, os], v]); } delete rat[stare]; zm.push([['rat', stare], undefined]); LS.set('rat', rat); }
    if (oceny[stare] !== undefined) { delete oceny[stare]; zm.push([['oceny', stare], undefined]); LS.set('oceny', oceny); }
  }
  if (zm.length) Z(zm);
}
function naprawBrakujace() {
  if (!plan || !plan.dni || !DB.dania.size) return;
  const zm = [];
  plan.dni.forEach((day, d) => {
    const podmien = (id, pula, slot, sciezka, ustaw) => {
      if (!id || DB.dania.has(id)) return;
      const baza = bazaSlotu(slot), kto = KTO_PULI[baza] || OS;
      let kand = pula.filter(x => !ukryte(x.id) && dopuszcza(x, kto)); if (!kand.length) kand = pulaPosilku(baza, d, baza === 'ob' && !!day.ob2).lista;
      const n = los(kand), nowy = n ? n.id : null;
      ustaw(nowy); zm.push([['dni', d, ...sciezka], nowy]);
      if (day.ratio && day.ratio[slot] !== undefined) { delete day.ratio[slot]; zm.push([['dni', d, 'ratio', slot], undefined]); }
    };
    podmien(day.sn, DB.pula.sn, 'sn', ['sn'], v => { day.sn = v; });
    podmien(day.k18, DB.pula.k18, 'k18', ['k18'], v => { day.k18 = v; });
    podmien(day.ob, puleOb(day), 'ob', ['ob'], v => { day.ob = v; });
    OS.forEach(pp => ['sn', 'm13', 'ob', 'k18'].forEach(b => { const id = day.dla && day.dla[pp] && day.dla[pp][b]; if (id) podmien(id, b === 'sn' ? DB.pula.sn : b === 'k18' ? DB.pula.k18 : b === 'm13' ? DB.pula.m13kokt.concat(DB.pula.m13dania) : (puleOb(day)), nazwaSl(b, pp), ['dla', pp, b], v => { day.dla[pp][b] = v; }); }));
    if (day.m13) {
      podmien(day.m13.wsp, DB.pula.m13, 'm13', ['m13', 'wsp'], v => { day.m13.wsp = v; });
      podmien(day.m13.ona, DB.pula.m13ona, 'm13ona', ['m13', 'ona'], v => { day.m13.ona = v; });
      podmien(day.m13.on, DB.pula.m13on, 'm13on', ['m13', 'on'], v => { day.m13.on = v; });
    }
  });
  if (zm.length) { LS.set('plan', plan); Z(zm); }
}
function planAktualny() {
  if (!plan || !plan.dni || plan.dni.length !== 7) return false;
  return plan.dni.every(d => [d.sn, d.k18, d.ob, d.m13.wsp, d.m13.ona, d.m13.on].every(id => !id || DB.dania.has(id)));
}

// ---------- lista zakupów ----------
// W bazie przyprawy to jeden tekst na danie („czosnek 3 ząbki, oregano, sól”). Rozbijam je na pojedyncze pozycje,
// łączę te same i sumuję ilości w tych samych jednostkach (czosnek: 14 ząbków).
function przyprawyZbiorczo(teksty) {
  const alias = { 'gałka': 'gałka muszkatołowa', 'ziele': 'ziele angielskie', 'natka': 'natka pietruszki', 'szczypta cukru': 'cukier', 'cukier szczypta': 'cukier' };
  const jedn = { 'zębki': 'ząbki', 'ząbki': 'ząbki', 'zębek': 'ząbki', 'ząbek': 'ząbki', 'zębków': 'ząbki', 'łyżeczka': 'łyżeczki', 'łyżeczki': 'łyżeczki', 'łyżeczek': 'łyżeczki', 'łyżka': 'łyżki', 'łyżki': 'łyżki', 'l': 'l', 'ml': 'ml', 'g': 'g' };
  const m = new Map();
  for (const t of teksty) for (const el of String(t).split(/,\s+(?![^()]*\))/)) {
    let x = el.trim(); if (!x) continue;
    const nota = (x.match(/\(([^)]*)\)/) || [])[1];
    x = x.replace(/\([^)]*\)/g, '').trim();
    x = x.replace(/(\d+)?\s*([½¼¾])/g, (c, w, f) => String((+w || 0) + { '½': 0.5, '¼': 0.25, '¾': 0.75 }[f]).replace('.', ','));   // „½ łyżeczki” → „0,5 łyżeczki”, żeby się sumowało
    const k = x.match(/^([^\d]*?)[:\s]*(\d+(?:,\d+)?)\s*(\S*)/);
    let nazwa = (k ? k[1] : x).trim().replace(/[:\s]+$/, '').toLowerCase(), ilosc = k ? parseFloat(k[2].replace(',', '.')) : null, u = k ? (jedn[k[3].toLowerCase().replace(/[.,/]+$/, '')] || '') : '';
    nazwa = alias[nazwa] || nazwa;
    if (!nazwa) continue;
    if (!m.has(nazwa)) m.set(nazwa, { il: {}, bez: false, nota: nota || '' });
    const e = m.get(nazwa);
    if (ilosc === null) e.bez = true; else e.il[u] = (e.il[u] || 0) + ilosc;
    if (nota && !e.nota) e.nota = nota;
  }
  const f = n => (Math.round(n * 10) / 10).toString().replace('.', ',');
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pl')).map(([n, e]) => {
    const skrot = { 'ząbki': 'ząb.', 'łyżeczki': 'łyżecz.', 'łyżki': 'łyż.' };
    const il = Object.entries(e.il).map(([u, q]) => `${f(q)}${u ? ' ' + (skrot[u] || u) : ''}`).join(' + ');
    return n + (il ? ' — ' + il : '') + (e.nota ? ` (${e.nota})` : '');
  });
}
// Przyprawy dania jako wiersze tabeli składników: nazwa + ilość (albo pusto = „do smaku”) + ewentualna uwaga.
// Ilości przypraw w łyżkach, łyżeczkach, ml i l (bulion!) rosną z porcją tak samo jak w krokach. Ząbki, liście i ziarna zostają, bo kroki też ich nie przeliczają.
function skalujPrzyprawe(txt, sk) {
  return txt.replace(/^(\d+(?:,\d+)?)?([½¼¾])?(\s?)(ml|l|łyżk[a-ząćęłńóśźż]*|łyżecz[a-ząćęłńóśźż]*)(?![a-ząćęłńóśźż])/, (c, l, f, sp, u) => {
    if (!l && !f) return c;
    const n = ((l ? parseFloat(l.replace(',', '.')) : 0) + ({ '½': .5, '¼': .25, '¾': .75 }[f] || 0)) * sk;
    if (u === 'l') return String(Math.round(n * 10) / 10).replace('.', ',') + sp + u;
    if (u === 'ml') return (n < 20 ? Math.round(n) : Math.round(n / 5) * 5) + sp + u;
    const rdz = u.match(/^łyż(?:ecz)?/)[0], ile = ileLyzek(n, rdz === 'łyżecz');
    return ulamek(ile) + sp + rdz + (ile === 1 ? 'ka' : !Number.isInteger(ile) || klasaL(ile) === 1 ? 'ki' : 'ek');
  });
}
function przyprawyWiersze(dish, g) {
  const wynik = [], sk = g ? skalaGarnka(g) : 1;
  for (const t of dish.przyprawy || []) for (const el of String(t).split(/,\s+(?![^()]*\))/)) {
    let x = el.trim(); if (!x) continue;
    const nota = (x.match(/\(([^)]*)\)/) || [])[1] || '';
    x = x.replace(/\([^)]*\)/g, '').trim();
    let nazwa, ilosc = '';
    if (/^(szczypta cukru|cukier szczypta)$/i.test(x)) { nazwa = 'cukier'; ilosc = 'szczypta'; }
    else { const m = x.match(/^([^\d]*?)[:\s]*(\d.*)$/); if (m) { nazwa = m[1].trim(); ilosc = m[2].trim(); } else nazwa = x.replace(/[:\s]+$/, ''); }
    if (!nazwa) continue;
    ilosc = ilosc.replace(/\bzębki\b/g, 'ząbki').replace(/\bzębek\b/g, 'ząbek').replace(/\bzębków\b/g, 'ząbków');
    const pelna = { 'gałka': 'gałka muszkatołowa', 'ziele': 'ziele angielskie', 'natka': 'natka pietruszki' };
    nazwa = pelna[nazwa.toLowerCase()] || nazwa;
    if (Math.abs(sk - 1) > 0.001) ilosc = skalujPrzyprawe(ilosc, sk);
    wynik.push({ nazwa: nazwa.charAt(0).toUpperCase() + nazwa.slice(1), ilosc: lyzkiOpis(ilosc), nota: lyzkiOpis(nota) });
  }
  return wynik;
}
const kluczKup = prod => 'zak|' + prod;
const odhK = k => odhaczone[k] || (inny && inny.odhaczone && inny.odhaczone[k]);     // odhaczenia z obu zapisanych tygodni
// ile faktycznie kupisz (całe opakowania, sztuki w całości, gramy co 10)
function kupnoIlosc(prod, u, q) {
  const o = DB.opak[prod];
  if (o && u === o.jednostka) { const qz = u === 'szt.' ? Math.ceil(q - 1e-6) : Math.ceil(q / 10) * 10; return Math.ceil(qz / o.wielkosc) * o.wielkosc; }
  if (u === 'g' || u === 'ml') return Math.ceil(q / 10) * 10;
  const krok = (u === 'szt.' || u === 'krom.' || u === 'pusz.') ? 1 : 0.5;
  return Math.ceil(q / krok - 1e-6) * krok;
}
// Wszystkie zapisane tygodnie razem (bieżący + następny), od najwcześniejszego.
let _zam0 = null;   // oryginalny plan i „zjedzone” podczas zTygodniem (żeby lista zapisanych tygodni nie zmieniała się w środku rysowania)
const tygodnieZapisane = () => [(_zam0 ? _zam0.plan : plan) && { start: (_zam0 ? _zam0.plan : plan).start, dni: (_zam0 ? _zam0.plan : plan).dni, zuz: _zam0 ? _zam0.zuz : zuzyte }, inny && { start: inny.start, dni: inny.dni, zuz: inny.zuzyte || {} }].filter(Boolean).sort((a, b) => a.start.localeCompare(b.start));
function dniDostepne() {
  const out = [];
  tygodnieZapisane().forEach(t => t.dni.forEach((day, d) => out.push({ iso: dodajDni(t.start, d), start: t.start, d, day })));
  return out;
}
// Dni regularnych zakupów (poniedziałek i piątek). Zakupy, które wypadają na wyjeździe, przechodzą na dzień powrotu: od niego lista obejmuje wszystko do następnego poniedziałku albo piątku.
const dzienTygIso = iso => (new Date(iso + 'T12:00:00').getDay() + 6) % 7;
const regularnyZakup = iso => { const i = dzienTygIso(iso); return i === 0 || i === 4; };
const nastRegularny = iso => { let x = dodajDni(iso, 1); while (!regularnyZakup(x)) x = dodajDni(x, 1); return x; };
function oknoPowrotu(dzis = isoDzis()) {
  if (!wyjazd) return null;
  const r = dodajDni(wyjazd.do, 1), doo = nastRegularny(r);
  if (naWyjezdzie(dzis)) return { od: r, doo };
  return !regularnyZakup(r) && dzis >= r && dzis < doo ? { od: dzis, doo } : null;
}
// Propozycja na najbliższą wyprawę: w poniedziałek po obiedzie kupujecie na wt–pt, w piątek na sob–pon. Od soboty „najbliższa wyprawa” to poniedziałek.
// Gdy w tym zakresie zaczyna się wyjazd, kupujecie tylko to, co zjecie przed nim (dni po powrocie dopiero po powrocie).
function domyslneDni(dost, dzis = isoDzis()) {
  const idx = dzienTygIso(dzis), pow = oknoPowrotu(dzis);
  let od, doo;
  if (pow) ({ od, doo } = pow);
  else if (idx >= 1 && idx <= 4) { od = dodajDni(dzis, 5 - idx); doo = dodajDni(od, 2); }          // wt–czw i piątek: zakupy w piątek na sob–pon
  else { od = dodajDni(dzis, (1 - idx + 7) % 7 || 7); doo = dodajDni(od, 3); }                      // pon, sob, nie: zakupy w poniedziałek na wt–pt
  const przed = !!(wyjazd && wyjazd.od > dzis && wyjazd.od <= doo);
  const wyb = dost.filter(x => przed ? x.iso >= dzis && x.iso < wyjazd.od : x.iso >= od && x.iso <= doo).map(x => x.iso);
  return wyb.length ? wyb : dost.filter(x => x.iso >= dzis && !(wyjazd && wyjazd.od > dzis && x.iso >= wyjazd.od)).slice(0, 4).map(x => x.iso);
}
const nikogoWDomu = day => OS.every(p => nieob(day, p));   // wyjazd albo oboje poza domem: na taki dzień nic się nie kupuje
function wybraneDni() {
  const dost = dniDostepne().filter(x => !nikogoWDomu(x.day)), ok = new Set(dost.map(x => x.iso)), dzis = isoDzis();
  const z = zakDni ? zakDni.filter(x => ok.has(x)) : null;
  if (z && (!zakDni.length || z.some(x => x >= dzis))) return new Set(z.filter(x => x >= dzis));       // własny wybór (też pusty), bez dni, które już minęły (zapamiętany we wtorek wybór „wt–pt” nie ma ciągnąć we środę dań z początku tygodnia); stary, już miniony wybór zastępuję propozycją
  const lista = new Set(domyslneDni(dost)), hz = horyzontBrakow();
  for (const x of dost) if (x.iso >= dzis && x.iso <= hz) lista.add(x.iso);      // także dni od dziś do następnych zakupów: czego brakuje przed nimi (np. śmietany na czwartek), musi być na liście, bo „Zaczyna brakować” liczy do tego samego dnia
  return lista;
}
// Lista zakupów na wybrane dni (z obu tygodni). Jeśli danie jest na kilka dni (zupa na 2 dni), kupujesz je w całości — nie trzeba dzielić ani zaglądać w przepisy.
// Od potrzeb odejmuję lodówkę i dania już zjedzone.
function zakupyDni(wyb) {
  const nz = new Map(), inne = new Set(), przyprawy = [], worki = {}, autoUw = {}, uzycia = {};   // uzycia[produkt] = w jakich daniach i dniach jest potrzebny
  const dodaj = (produkt, kat, q, u) => {
    if (!nz.has(produkt)) nz.set(produkt, { produkt, kat: kat || 'zapas', il: {} });
    const p = nz.get(produkt); p.il[u] = (p.il[u] || 0) + q;
    if (kat === 'zamrażarka' || (kat === 'świeże' && p.kat === 'zapas')) p.kat = kat;
  };
  const c = cele();
  for (const t of tygodnieZapisane()) {
    const wk = oblicz({ start: t.start, dni: t.dni }, c);
    for (const g of wk.garnki) {
      const f = pozostalo(g, t.start, t.zuz), dni = dniGarnka(g).filter(d => !t.zuz[kluczZ(d, g.slot, t.start)]);
      if (f < 0.001 || !dni.some(d => wyb.has(dodajDni(t.start, d)))) continue;      // całe danie, jeśli którykolwiek jego dzień jest na liście
      const dt = dodajDni(t.start, dni[0]);
      for (const i of g.dish.skladniki) {
        if (i.ilosc && i.produkt) {
          if (i.zam && i.zam.auto) (autoUw[i.produkt] = autoUw[i.produkt] || new Set()).add(`zamiast ${i.zam.z} w daniu ${g.dish.nazwa} (${i.zam.auto})`);
          (uzycia[i.produkt] = uzycia[i.produkt] || new Set()).add(`${g.dish.nazwa} (${dzienTxt(dt)})`);
          dodaj(i.produkt, i.kategoria, zuzycieProd(i.produkt, i.ilosc * skala(g, i), i.jednostka, f), i.jednostka);   // tak samo jak przy „zjedzone” i w prognozie: sztuki, kromki i puszki w całości (połówka w dół, min. 1), inaczej lista kupowałaby mniej, niż schodzi z lodówki
          if (stala(i) && f > 0.999) (worki[i.produkt] = worki[i.produkt] || []).push(...woreczkiDla(g, i, dt));
        } else inne.add(i.nazwa + ' — ' + g.dish.nazwa);
      }
      (g.dish.przyprawy || []).forEach(x => przyprawy.push(x));
      if (g.dosypka) { for (const pr of ['odżywka białkowa', 'skyr naturalny']) (uzycia[pr] = uzycia[pr] || new Set()).add(`${g.dish.nazwa} (${dzienTxt(dt)})`); dodaj('odżywka białkowa', 'zapas', DB.dosypka.odzywka * g.dosypka.skala * f, 'g'); dodaj('skyr naturalny', 'świeże', DB.dosypka.skyr * g.dosypka.skala * f, 'g'); }
      if (g.dodatek) { (uzycia['skyr naturalny'] = uzycia['skyr naturalny'] || new Set()).add(`${g.dish.nazwa} (${dzienTxt(dt)})`); dodaj('skyr naturalny', 'świeże', g.dodatek.g * f, 'g'); }
    }
    t.dni.forEach((day, d) => { if (wyb.has(dodajDni(t.start, d))) OS.forEach(pp => { if (shakeAkt(day, pp) && !shakeZ(day, pp)) { for (const pr of DB.shake[pp].mleko_ml ? ['odżywka białkowa', 'mleko 2%'] : ['odżywka białkowa']) (uzycia[pr] = uzycia[pr] || new Set()).add(`shake po treningu (${dzienTxt(dodajDni(t.start, d))})`); dodaj('odżywka białkowa', 'zapas', DB.shake[pp].odzywka_g, 'g'); if (DB.shake[pp].mleko_ml) dodaj('mleko 2%', 'świeże', DB.shake[pp].mleko_ml, 'ml'); } }); });
  }
  // zjedzone, zanim odhaczony zakup trafił do lodówki: ta ilość nadal jest do dopisania (inaczej kupione zniknęłoby z listy)
  for (const [, pj, q] of brakiAktywne()) { const [pr, u] = rozbij(pj); if (odhaczonyNaLiscie(pr)) dodaj(pr, (DB.produkty.get(pr) || {}).kat, q, u); }
  const wynik = { 'świeże': [], 'zapas': [], 'zamrażarka': [], 'masz': [] };
  for (const [prod, a] of nz) {
    const stl = lodowka[prod] || {};   // kupione pozycje są już w lodówce, więc znikają z listy
    const il = {}, potrzeba = [], masz = {};
    for (const [u, n] of Object.entries(a.il)) {
      const znany = stl[u] != null, S0 = znany ? Math.max(0, stl[u]) : 0;
      const d = Math.max(0, n - S0);
      const prog = (u === 'g' || u === 'ml') ? 0.5 : 0.01;   // dla sztuk realną potrzebą jest już 1/8
      if (n > prog) potrzeba.push([u, n]);
      if (d > ((u === 'g' || u === 'ml') && S0 > 0.5 ? 10 : prog)) il[u] = d;   // niedobór poniżej 10 g przy produkcie, który już macie, to różnica zaokrągleń (kupuje się co 10 g), a nie brak
      if (znany) masz[u] = S0;
    }
    if (!potrzeba.length) continue;
    const stanTxt = Object.entries(masz).filter(([u, q]) => q > (u === 'szt.' ? 0.1 : 0.5)).map(([u, q]) => fmtStan(q, u)).join(' + ');
    const stanInna = Object.entries(stl).filter(([u, q]) => !(u in a.il) && q > (u === 'szt.' ? 0.1 : 0.5)).map(([u, q]) => fmtStan(q, u)).join(' + ');   // jest w lodówce, ale w innej jednostce niż w przepisach: nie da się odliczyć
    if (!Object.keys(il).length) { wynik.masz.push({ produkt: prod, ile: potrzeba.map(([u, q]) => fmtStan(q, u)).join(' + '), stan: stanTxt }); continue; }
    const opP = DB.opak[prod];
    const czesci = Object.entries(il).map(([u, q]) => {
      if (opP && u === opP.jednostka && opP.wielkosc > 0) { const qz = u === 'szt.' ? Math.ceil(q - 1e-6) : Math.ceil(q / 10) * 10; return Math.ceil(qz / opP.wielkosc) * opP.wielkosc + ' ' + u; }   // kupujecie całe opakowania, więc na liście jest ich pełna waga (nie „80 g” przy paczce 100 g)
      if (u === 'g' || u === 'ml') return Math.ceil(q / 10) * 10 + ' ' + u;
      const krok = (u === 'szt.' || u === 'krom.' || u === 'pusz.') ? 1 : 0.5;
      return ulamek(Math.ceil(q / krok - 1e-6) * krok) + ' ' + u;
    });
    let dop = '', reszta = null, opk = null;
    const o = DB.opak[prod];
    if (o) {
      const q = il[o.jednostka], szt = il['szt.'];
      if (q) { const qz = o.jednostka === 'szt.' ? Math.ceil(q - 1e-6) : Math.ceil(q / 10) * 10, n = Math.ceil(qz / o.wielkosc), zo = n * o.wielkosc - qz; dop = `${n}× ${o.rodzaj} ${o.wielkosc} ${o.jednostka}${zo > 0 && !o.calosc ? `, brakuje ${qz} ${o.jednostka}` : ''}`; reszta = o.calosc ? null : { q: zo, u: o.jednostka, ulamek: zo / o.wielkosc }; opk = { n, rodzaj: o.rodzaj, w: o.wielkosc, u: o.jednostka, q: qz }; }
      else if (szt && o.sztuk_ok) { const n = Math.ceil(szt / o.sztuk_ok - 1e-6); dop = `${n}× ${o.rodzaj} ${o.wielkosc} ${o.jednostka} (ok. ${o.sztuk_ok} szt.)`; opk = { n, rodzaj: o.rodzaj, w: o.wielkosc, u: o.jednostka, q: szt, qu: 'szt.' }; }
    }
    const kupno = {};
    for (const [u, q] of Object.entries(il)) kupno[u] = kupnoIlosc(prod, u, q);
    const strata = stratyDla(prod, wyb), pomysly = strata ? { strata } : null;      // ostrzeżenie tylko, gdy symulacja zużycia pokazuje realną stratę
    (wynik[a.kat] || wynik.zapas).push({ produkt: prod, ile: czesci.join(' + '), dop, opk: Object.keys(il).length === 1 ? opk : null, kupno, stan: stanTxt, stanInna, brakuje: il, ma: masz, potrzebaTxt: potrzeba.map(([u, q]) => fmtStan(q, u)).join(' + '), worki: worki[prod] || null, uzycia: uzycia[prod] ? [...uzycia[prod]] : [], reszta, pomysly, uwagaAuto: autoUw[prod] ? [...autoUw[prod]].slice(0, 2).join('; ') : '' });
  }
  Object.values(wynik).flat().filter(x => x.pomysly).sort((x, y) => y.pomysly.strata.kosztPaczek - x.pomysly.strata.kosztPaczek).slice(6).forEach(x => { x.pomysly = null; });      // ostrzeżenia tylko przy 6 największych stratach
  Object.values(wynik).forEach(arr => arr.sort((x, y) => x.produkt.localeCompare(y.produkt, 'pl')));
  return { wynik, inne: [...inne], przyprawy: przyprawyZbiorczo(przyprawy), wyb };
}

// ---------- widoki ----------
function dataDnia(d) { const t = new Date(plan.start + 'T12:00:00'); t.setDate(t.getDate() + d); return t; }
function dzisIdx() { const t = new Date(); t.setHours(12, 0, 0, 0); const i = Math.round((t - dataDnia(0)) / 864e5); return i >= 0 && i < 7 ? i : 0; }
function stan(b, c) { return b < c.bMin ? ['za mało', 'zle'] : b > c.bMax ? ['za dużo', 'zle'] : ['w celu', 'ok']; }

// Na czas rysowania „przestawiam” plan i zużyte na wskazany tydzień (potem przywracam), żeby narysować oba tygodnie jeden pod drugim.
function zTygodniem(t, fn) {
  const p0 = plan, z0 = zuzyte, wlasny = !_zam0;
  if (wlasny) _zam0 = { plan: p0, zuz: z0 };
  plan = { start: t.start, dni: t.dni }; zuzyte = t.zuz;
  try { return fn(); } finally { plan = p0; zuzyte = z0; if (wlasny) _zam0 = null; }
}
const DNI_P = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
// Jeden wybrany dzień: nagłówek, liczby, ustawienia dnia i posiłki jako karty z obrazkami. Rysowane na „przestawionym” tygodniu (zTygodniem).
function kartaDnia(t, c, dzisIso) {
  const w = oblicz(plan, c); window._wBy[t.start] = w;
  const d = otwartyDzien, x = w.dni[d], day = plan.dni[d], iso = dodajDni(t.start, d), jestDzis = iso === dzisIso;
  const dzisRz = Math.round((new Date(dzisIso + 'T12:00:00') - dataDnia(0)) / 864e5), tydzDzis = dzisRz >= 0 && dzisRz <= 6;
  const sr = p => sredniaOsoby(w, p, 'b'), srK = p => sredniaOsoby(w, p, 'kcal');
  const naWyj = !!day.wyj && OS.every(p => nieob(day, p));
  const biez = biezPon(), znacz = t.start === biez ? 'bieżący' : t.start === dodajDni(biez, 7) ? 'następny' : t.start < biez ? 'miniony' : '';
  const kto = naWyj ? 'wyjazd' : nikogoWDomu(day) ? 'nie ma Was' : stanKto(day) !== 'oboje' ? `tylko ${stanKto(day) === 'bezon' ? 'ONA' : 'ON'}` : '';
  const cel = p => bazaDnia(plan, c, d, p) || x[p];
  let h = `<section data-wk="${t.start}"><div data-d="${d}" class="pl-strona">`;
  h += `<div class="pl-dzien"><h2>${DNI[d]}, ${dataDnia(d).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' })}${jestDzis ? ' <span class="pl-dzis">dziś</span>' : ''}</h2>${kto ? `<p class="pl-kto">${kto}</p>` : ''}${nikogoWDomu(day) ? '' : `<p class="pl-suma">${OS.filter(p => !nieob(day, p)).map(p => `<span class="${p}"><i aria-hidden="true"></i>${ETY[p]} <b>${r0(cel(p).kcal)}</b> kcal</span>`).join('')}</p>`}</div>`;
  if (naWyj) h += `<div class="karta wyj-karta"><b>Wyjazd: nic nie gotujecie</b><p class="mute">Produkty zostają w lodówce.</p><button class="btn szeroki" data-szybka="wyjazd">Zmień daty</button></div>`;
  else if (nikogoWDomu(day)) h += kartaNikogo(d);
  x.sloty.forEach(({ g, odgrzewane }) => {
    const moje = g.porcje.filter(q => q.d === d), ez = !!zuzyte[kluczZ(d, g.slot)], obiad = bazaSlotu(g.slot) === 'ob', zamk = !odgrzewane && !!(day.blok && day.blok[g.slot]);
    const liczby = moje.map((q, i) => { const dk = g.dosypka && q.p === 'on' ? g.dosypka : { kcal: 0, b: 0 }; return `<span class="${q.p}"><i aria-hidden="true"></i>${ETY[q.p]} <b>${r0(q.kcal + dk.kcal)}</b>${i === moje.length - 1 ? ' kcal' : ''}</span>`; }).join('');
    const bialko = moje.map(q => `${ETY[q.p]} ${r0(q.b + (g.dosypka && q.p === 'on' ? g.dosypka.b : 0))} g`).join(' · ');
    let zn = '';
    { const nar = [...new Set(moje.map(q => q.p))].map(pp => [pp, naruszenia(g.dish, pp)]).filter(x => x[1].length); if (nar.length) { const wsz = [...new Set(nar.flatMap(x => x[1]))], bezSm = wsz.filter(x => x !== SMAK_NAR), ktoSm = nar.filter(x => x[1].includes(SMAK_NAR)).length; if (bezSm.length) zn += `<span class="znaczek ostrz">Uwaga: zawiera ${esc(bezSm.map(x => x.charAt(0).toLowerCase() + x.slice(1)).join(', '))}, a ${nar.filter(x => x[1].some(y => y !== SMAK_NAR)).map(x => ETY[x[0]]).join(' i ')} ${nar.filter(x => x[1].some(y => y !== SMAK_NAR)).length > 1 ? 'tego nie jedzą' : 'tego nie je'}</span> `; if (ktoSm) zn += `<span class="znaczek ostrz">Smak nie pasuje do Waszej odżywki</span> `; } }
    if (odgrzewane) zn += `<span class="znaczek">Odgrzewasz porcję z ${DNI_OD[g.d]}</span> `;
    else if (new Set(g.porcje.map(q => q.d)).size > 1) zn += `<span class="znaczek">Gotujesz raz, starcza na 2 dni</span> `;
    // po zamianie dania apka stara się utrzymać białko z poprzedniego dania; pokazuję tylko wyraźną różnicę (3 g na porcję lub więcej)
    if (g.ratio && !g.wyrownane) { const rb = Math.round(Math.abs(g.roznica) / g.porcje.length); if (rb >= 3) zn += `<span class="znaczek ${g.roznica < 0 ? 'ostrz' : ''}">Białko: o ${rb} g ${g.roznica > 0 ? 'więcej' : 'mniej'} na porcję niż w daniu, które tu było wcześniej</span> `; }
    if (g.dodatek) zn += `<span class="znaczek">+ skyr ${fq(g.dodatek.g, 'g')} obok dania</span> `;
    if (((g.sw || g.s) > 1.7 || (g.sw || g.s) < 0.55) && new Set(g.porcje.map(q => q.p)).size > 1) zn += `<span class="znaczek ostrz">Porcja ${(g.sw || g.s) > 1 ? 'większa' : 'mniejsza'} niż w przepisie (${(g.sw || g.s).toFixed(1).replace('.', ',')}×), dopasowana do Waszych kalorii</span>`;
    const przep = `${w.garnki.indexOf(g)}:${d}`;
    h += `<article class="pl-p ${obiad ? 'obiad' : ''} ${ez ? 'zjedzone' : ''}">
      <button class="pl-foto" data-przepis="${przep}" tabindex="-1" aria-hidden="true">${Obr.html(g.dish)}</button>
      <div class="pl-tx"><small class="pl-pora">${poraG(g)}${etG(g)}${zamk ? ' <span class="pl-zamk">· zablokowane</span>' : ''}</small><button class="pl-nazwa" data-przepis="${przep}">${gwiazdki(g.dish.id)}${nazwaDania(g.dish, g)}</button></div>
      <div class="pl-por">${liczby}</div>
      <div class="pl-akc"><label class="pos-ptak"><input type="checkbox" data-zuz="${d}:${g.slot}" ${ez ? 'checked' : ''} aria-label="zjedzone"><span></span></label><button class="pl-wiecej" data-pkmenu="1" aria-expanded="false" aria-label="Więcej opcji: ${esc(g.dish.nazwa)}">${IK.kropki}</button></div>
      <div class="pl-menu" hidden><p class="pl-bialko">Białko: ${bialko}</p>${odgrzewane ? '' : `<button class="btn maly" data-zmien="${d}:${g.slot}">Zmień danie</button><button class="btn maly blok" data-blok="${d}:${g.slot}" aria-pressed="${zamk}" title="Zablokowane danie zostaje przy losowaniu tygodnia">${zamk ? 'Odblokuj' : 'Zablokuj'}</button>`}${dwaDniPrzycisk(d, g, odgrzewane)}<button class="btn maly pomin" data-pomin="${d}:${g.slot}">Pomiń</button></div>
      ${zn ? `<div class="pl-zn">${zn}</div>` : ''}
      ${owoceWybor(g)}</article>`;
  });
  if (day.tr.ona || day.tr.on) h += OS.filter(p => day.tr[p] && !nieob(day, p) && !pomija(day, p, 'shake')).map(p => `<button class="pomin-shake" data-pomin-shake="${d}:${p}">Pomiń shake · ${ETY[p]}</button>`).join('');
  h += pominLista(day, d);
  if (iso >= dzisIso) h += kartaReszta(d, w);
  // karta pod posiłkami tylko wtedy, gdy jest coś ponad sumę z nagłówka dnia (poza planem, pominięte, shake)
  if (!nikogoWDomu(day) && OS.some(p => !nieob(day, p) && (bazaDnia(plan, c, d, p) || pozaKcal(day, p) || x.przenos[p].skp > 1))) h += `<div class="dnia-liczby">${OS.filter(p => !nieob(day, p)).map(p => `<div class="${p}"><b>${ETY[p]}</b><span>${r0((bazaDnia(plan, c, d, p) || x[p]).kcal)} kcal</span><small>${r0((bazaDnia(plan, c, d, p) || x[p]).b)} g białka</small>${bazaDnia(plan, c, d, p) ? `<small>w posiłkach z planu: ${r0(x[p].kcal)} kcal</small>` : ''}${pozaKcal(day, p) ? `<small class="poza-nota">+${r0(pozaKcal(day, p))} kcal poza planem</small>` : ''}${x.przenos[p].skp > 1 ? `<small class="przen">pominięte ${r0(x.przenos[p].skp)} kcal: +${r0(x.przenos[p].same)} rozłożone na pozostałe posiłki dnia</small>${x[p].b < c[p].bMin - 3 ? `<small class="ostrz-txt">brakuje ${r0(c[p].bMin - x[p].b)} g białka do celu — dopij np. skyr lub odżywkę</small>` : ''}` : ''}</div>`).join('')}</div>`;
  if (!naWyj) h += `<details class="karta dzien-ustaw" ${ustawOtw ? 'open' : ''}><summary><span>Trening, kto je, goście</span><small>${[stanKto(day) === 'oboje' ? 'oboje' : stanKto(day) === 'nikt' ? 'nie ma Was' : stanKto(day) === 'bezon' ? 'bez niego' : 'bez niej', OS.filter(p => day.tr[p]).length ? 'trening: ' + OS.filter(p => day.tr[p]).map(p => ETY[p]).join(' i ') : '', day.gosc ? day.gosc + ' ' + mn(day.gosc, 'gość', 'gości', 'gości') : ''].filter(Boolean).join(' · ')}</small></summary><div class="dnia-ust"><div class="trening"><span class="mute">Trening:</span>${OS.map(p => `<label class="${p}"><input type="checkbox" data-tr="${d}:${p}" ${day.tr[p] ? 'checked' : ''}> ${ETY[p]}</label>`).join('')}</div>
      <div class="kto-dnia"><span class="mute">Kto je w tym dniu:</span><div class="seg mini">${[['oboje', 'Oboje'], ['bezon', 'Bez niego'], ['bezona', 'Bez niej']].map(([k, et]) => `<button data-kto="${d}:${k}" class="${stanKto(day) === k ? 'akt' : ''}">${et}</button>`).join('')}</div></div>
      <button class="btn maly dop-toggle" data-dop-toggle="1" aria-expanded="${dopDzien}">Dopasuj dzień i goście ${dopDzien ? IK.gora : IK.dol}${day.gosc ? ` · ${day.gosc} ${mn(day.gosc, 'gość', 'gości', 'gości')}` : ''}</button><div class="dop-panel" ${dopDzien ? '' : 'hidden'}><div class="dop-dnia"><span class="mute">Dopasuj dzień:</span><div class="chips">${[['szybko', 'Szybko'], ['bezMiesa', 'Bez mięsa'], ['zimno', 'Bez gotowania'], ['lekko', 'Lekko']].map(([k, et]) => `<button class="chip" data-dop="${d}:${k}">${et}</button>`).join('')}</div></div>
      <div class="gosc-dnia"><span class="mute">Goście na obiad:</span><div class="gosc-ster"><button class="stp" data-gosc="${d}:-1" aria-label="Mniej gości" ${day.gosc ? '' : 'disabled'}>−</button><b>${day.gosc || 0}</b><button class="stp" data-gosc="${d}:1" aria-label="Więcej gości">+</button></div></div></div></div></details>`;
  const sh = OS.filter(p => shakeAkt(day, p));
  if (sh.length) h += `<div class="karta pl-shake"><small class="pl-pora">po treningu · shake</small><div class="pl-por">${sh.map(p => `<span class="${p}"><i aria-hidden="true"></i>${ETY[p]}: odżywka ${DB.shake[p].odzywka_g} g ${DB.shake[p].mleko_ml ? `+ mleko ${DB.shake[p].mleko_ml} ml` : '+ woda'} · ${DB.shake[p].kcal} kcal · ${DB.shake[p].bialko} g</span>`).join('')}</div></div>`;
  const wi = naWyj && naWyjezdzie(dodajDni(iso, 1)) ? [] : wieczorem(w, d);   // jutro też Was nie będzie: nic nie przygotowujecie
  window._wiecz = wi;
  if (wi.length) h += `<details class="wieczor" data-zw="plw" ${zwOtw.plw ? 'open' : ''}><summary><b>Wieczorem przygotuj na jutro</b> <span class="licznik">${wi.length}</span></summary><ul>${wi.map((it, i) => it.t === 'kroki' ? `<li><b>${esc(it.dish)}</b> <button class="link" data-wiecz-got="${i}">Zacznij gotować</button></li>` : `<li>${esc(it.tekst)}</li>`).join('')}</ul></details>`;
  h += `</div>
    <details class="karta tyg-sum"><summary>Cały tydzień ${krotkaData(t.start)}–${krotkaData(dodajDni(t.start, 6))}${znacz ? ` <span class="znaczek">${znacz}</span>` : ''}</summary>
    <div class="cele">${OS.map(p => { if (!obecneDni(plan, p).length) return `<div class="cel ${p}"><b>${ETY[p]}</b><span class="duze">—</span><small>${plan.dni.some(x => x.wyj) ? 'wyjazd' : 'nie ma w domu'} przez cały tydzień</small></div>`; const [tt, kl] = stan(sr(p), c[p]); return `<div class="cel ${p}"><b>${ETY[p]}</b><span class="duze">${r0(srK(p))} kcal</span>
      <small>średnio / dzień · cel ${c[p].kcal}</small><small>białko ${r0(sr(p))} g · cel ${c[p].bMin}–${c[p].bMax} g <span class="znak ${kl}">${tt}</span></small>${tt === 'za mało' || sr(p) > c[p].bHi + 0.5 ? `<button class="btn maly sug" data-sugestie="${p}">${tt === 'za mało' ? 'Jak poprawić?' : 'Białko ponad cel'}</button>` : ''}</div>`; }).join('')}</div>
    <button class="btn szeroki" data-nowy>Ułóż ten tydzień od nowa</button></details></section>`;
  return h;
}
let ustawOtw = false;
document.addEventListener('toggle', e => { const d = e.target; if (d && d.matches && d.matches('details.dzien-ustaw')) ustawOtw = d.open; }, true);
// Obiad na 2 dni: gotujesz raz, składników jest więcej (garnek liczy się z kalorii obu dni), a następny dzień dostaje odgrzewany obiad.
const osobnyObiad = x => OS.some(p => !!((plan.dni[x].dla || {})[p] || {}).ob);   // przy osobnym daniu „2 dni” by je schowało
const mozeDwaDni = d => { const day = plan.dni[d]; return !!(day && day.ob && d < 6 && !day.ob2 && !osobnyObiad(d) && !osobnyObiad(d + 1) && !plan.dni[d + 1].ob2 && !(d > 0 && plan.dni[d - 1].ob2) && !zuzyte[kluczZ(d, 'ob')] && !zuzyte[kluczZ(d + 1, 'ob')]); };
const dwaDniPrzycisk = (d, g, odgrzewane) => {
  if (g.slot !== 'ob' || odgrzewane) return '';
  const day = plan.dni[d];
  if (day.ob2) return zuzyte[kluczZ(d, 'ob')] || zuzyte[kluczZ(d + 1, 'ob')] ? '' : `<button class="btn maly" data-dwa-dni="${d}:0">Tylko na jeden dzień</button>`;
  return mozeDwaDni(d) ? `<button class="btn maly" data-dwa-dni="${d}:1">Gotuj na 2 dni</button>` : '';
};
function przelaczDwaDni(d, on) {
  const day = plan.dni[d], nd = plan.dni[d + 1]; if (!day || !nd || !day.ob) return;
  if (zuzyte[kluczZ(d, 'ob')] || zuzyte[kluczZ(d + 1, 'ob')]) { pokazToast('Ten obiad jest już oznaczony jako zjedzony'); return; }
  const sn = snapStanu();
  if (on) { if (!mozeDwaDni(d)) return; if (nd.ob) nd.obZap = nd.ob; nd.ob = null; day.ob2 = true; }
  else {
    day.ob2 = false;
    nd.ob = innyObiad(d + 1, day.ob, nd.obZap); delete nd.obZap;
  }
  LS.set('plan', plan); Z([[['dni', d, 'ob2'], day.ob2], [['dni', d + 1, 'ob'], nd.ob], [['dni', d + 1, 'obZap'], nd.obZap]]);
  otwartyDzien = d; rysuj();
  toastCofnij(on ? 'Obiad na 2 dni: gotujesz raz, składników jest więcej' : 'Obiad tylko na jeden dzień', sn);
}
function widokTydzien() {
  const c = cele(), dzisIso = isoDzis(), tyg = tygodnieZapisane();
  window._wBy = {};
  const wszystkie = tyg.flatMap(t => [0, 1, 2, 3, 4, 5, 6].map(d => ({ start: t.start, d, iso: dodajDni(t.start, d) })));
  let idx = wszystkie.findIndex(x => x.start === otwartyTyg && x.d === otwartyDzien);
  if (idx < 0 && otwartyIso && otwartyDzien != null) idx = wszystkie.findIndex(x => x.iso === otwartyIso);   // widok „zgubił” dzień (np. tygodnie zamieniły się miejscami): zostaję na ostatnio oglądanej dacie
  if (idx < 0) { idx = wszystkie.findIndex(x => x.iso === dzisIso); if (idx < 0) idx = 0; }
  const wyb = wszystkie[idx]; otwartyTyg = wyb.start; otwartyDzien = wyb.d; otwartyIso = wyb.iso;
  let h = `<div class="plan-gora"><h1>Plan</h1><button class="btn maly" data-caly="1">Cały tydzień</button><button class="btn maly pl-narz" data-szybka="narzedzia" aria-label="Narzędzia planu">${IK.kropki}</button></div>`;
  { const nar = naruszeniaDwochTygodni(); if (nar.length) h += `<div class="przyp"><b>${nar.length} ${mn(nar.length, 'posiłek zawiera', 'posiłki zawierają', 'posiłków zawiera')} składniki, których nie jecie.</b> <button class="btn maly" data-zamien-wykl>Zamień automatycznie</button> <button class="btn maly" data-tab="wykluczone">Lista</button></div>`; }
  h += luzyHtml();
  // znacznik stanu dnia w pasku: kropka = coś zjedzone, pełna kreska = wszystko
  const wTyg = new Map(tyg.map(t => [t.start, zTygodniem(t, () => oblicz(plan, c))]));
  const stanDnia = x => { const q = tyg.find(t => t.start === x.start), sl = wTyg.get(x.start).dni[x.d].sloty, ile = sl.filter(({ g }) => q.zuz[kluczZ(x.d, g.slot, x.start)]).length; return !ile ? '' : ile === sl.length ? 'caly' : 'czesc'; };
  h += `<div class="pasek-dni" id="pasekDni">` + wszystkie.map((x, i) => { const sd = stanDnia(x); return `${x.d === 0 && i ? '<span class="pd-sep"></span>' : ''}<button class="pd ${i === idx ? 'akt' : ''} ${x.iso === dzisIso ? 'dzis' : ''}" data-pdzien="${x.start}:${x.d}" aria-label="${DNI[x.d]} ${krotkaData(x.iso)}${x.iso === dzisIso ? ', dziś' : ''}${sd === 'caly' ? ', wszystko zjedzone' : sd ? ', częściowo zjedzone' : ''}"${i === idx ? ' aria-current="date"' : ''}><small>${DNI_P[x.d]}</small><b>${new Date(x.iso + 'T12:00:00').getDate()}</b><i class="pd-stan ${sd}"></i></button>`; }).join('') + `</div>`;
  const t = tyg.find(q => q.start === wyb.start);
  h += zTygodniem(t, () => kartaDnia(t, c, dzisIso));
  window._planObok = [wszystkie[idx - 1], wszystkie[idx + 1]];   // przesunięcie palcem = poprzedni / następny dzień
  const biez = biezPon(), nast = dodajDni(biez, 7), ma = s => tyg.some(q => q.start === s);   // prawdziwy bieżący tydzień (w niedzielę nadal ten, który się kończy)
  if (!ma(biez)) h += `<div class="karta dodaj-tyg"><b>Bieżący tydzień ${krotkaData(biez)}–${krotkaData(dodajDni(biez, 6))}</b><p class="mute">Nie jest jeszcze ułożony.</p>${ofertaArchiwum(biez)}<button class="btn glowny szeroki" id="nowyBiez">Ułóż bieżący tydzień</button></div>`;
  if (!ma(nast)) h += `<div class="karta dodaj-tyg"><b>Następny tydzień ${krotkaData(nast)}–${krotkaData(dodajDni(nast, 6))}</b><p class="mute">Pojawi się na pasku dni obok bieżącego.</p>${ofertaArchiwum(nast)}<button class="btn glowny szeroki" id="nowyNast">Ułóż następny tydzień</button></div>`;
  $('#view').innerHTML = h;
  window._w = window._wBy[plan.start];
  const pas = $('#pasekDni'), ak = pas && pas.querySelector('.akt'); if (ak) pas.scrollLeft = ak.offsetLeft - pas.clientWidth / 2 + ak.clientWidth / 2;
}
// ---------- tryb wyjazdowy ----------
// Na czas wyjazdu dni są oznaczane jako nieobecność obojga (bez dań, zakupów i przypomnień); produkty zostają w lodówce, bo nic nie jest „zjadane”.
// Poprzednie ustawienie dnia zapamiętuję (day.wyjNb), więc odwołanie albo wcześniejszy powrót przywraca plan. Minione dni wyjazdu zostają, jak były.
const naWyjezdzie = iso => !!(wyjazd && iso >= wyjazd.od && iso <= wyjazd.do);
function zastosujWyjazd() {
  if (!plan) return;
  const dzis = isoDzis();
  const tydzien = (tyg, sciezka, zapisz) => {
    const zm = [];
    tyg.dni.forEach((day, i) => {
      const iso = dodajDni(tyg.start, i), poza = naWyjezdzie(iso);
      if (poza && !day.wyj) { day.wyj = true; if (day.nb) day.wyjNb = day.nb; day.nb = { ona: true, on: true }; }
      else if (!poza && day.wyj && iso >= dzis) { if (day.wyjNb) day.nb = day.wyjNb; else delete day.nb; delete day.wyj; delete day.wyjNb; }
      else return;
      for (const p of ['nb', 'wyj', 'wyjNb']) zm.push([[...sciezka, String(i), p], day[p]]);
    });
    // obiad „na 2 dni” ugotowany w ostatnim dniu wyjazdu czekałby po powrocie jako odgrzewany, choć nikt go nie zrobił: rozdzielam go i przywracam po odwołaniu
    tyg.dni.forEach((day, i) => {
      const nd = tyg.dni[i + 1]; if (!nd) return;
      if (day.wyj && day.ob2 && !nd.wyj) { day.ob2 = false; day.wyjOb2 = true; nd.ob = innyObiad(i + 1, day.ob, nd.obZap); delete nd.obZap; }
      else if (!day.wyj && day.wyjOb2) { delete day.wyjOb2; if (day.ob) { if (nd.ob) nd.obZap = nd.ob; nd.ob = null; day.ob2 = true; } }
      else return;
      zm.push([[...sciezka, String(i), 'ob2'], day.ob2], [[...sciezka, String(i), 'wyjOb2'], day.wyjOb2], [[...sciezka, String(i + 1), 'ob'], nd.ob], [[...sciezka, String(i + 1), 'obZap'], nd.obZap]);
    });
    if (zm.length) { zapisz(); Z(zm); }
  };
  tydzien(plan, ['dni'], () => LS.set('plan', plan));
  if (inny) tydzien(inny, ['inny', 'dni'], () => LS.set('inny', inny));
}
// Wyjazd wpisany wstecz: posiłki z minionych dni wyjazdu, które zdążyły „zjeść się same”, cofam (składniki wracają do lodówki), zanim dni dostaną oznaczenie.
function cofnijZjedzoneZWyjazdu(w) {
  if (!w || !plan || !DB.dania.size || !profil) return;
  const dzis = isoDzis(); if (w.od >= dzis) return;
  for (const T of [tydzBiez(), inny && inny.dni ? tydzInny() : null].filter(Boolean))
    for (const g of oblicz({ start: T.start, dni: T.dni }, cele()).garnki)
      for (const d of dniGarnka(g)) { const iso = dodajDni(T.start, d); if (iso >= w.od && iso <= w.do && iso < dzis && T.zuz[kluczZ(d, g.slot, T.start)]) zjedz(g, d, false, T); }
}
function ustawWyjazd(w) {
  cofnijZjedzoneZWyjazdu(w);
  wyjazd = w; LS.set('wyjazd', wyjazd); Z([[['wyjazd'], wyjazd || undefined]]);
  zastosujWyjazd();
}
// Świeże rzeczy z lodówki, które mogą się zepsuć przez wyjazd (mrożonek, zapasów, konserw i kiszonek nie pokazuję).
const TRWALE_RE = /konserw|puszk|kiszon|^masło|passata|słoik|musztard|keczup|majonez|dżem/i;
const doZuzyciaPrzedWyjazdem = () => Object.entries(lodowka).map(([p, us]) => [p, Object.entries(us || {}).filter(([, q]) => q > 0.5)]).filter(([p, us]) => us.length && !lodMroz[p] && !TRWALE_RE.test(p) && (DB.produkty.get(p) || {}).kat === 'świeże').sort((a, b) => a[0].localeCompare(b[0], 'pl'));
function oknoWyjazd() {
  const dzis = isoDzis(), akt = wyjazd && wyjazd.do >= dzis ? wyjazd : null, od = akt ? akt.od : dodajDni(dzis, 1), doo = akt ? akt.do : dodajDni(dzis, 3), trwa = akt && akt.od <= dzis;
  const psuje = trwa ? [] : doZuzyciaPrzedWyjazdem();   // w trakcie wyjazdu nie ma już czego zjadać „przed”
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Tryb wyjazdowy</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
    <p class="mute">W te dni nie ma dań, zakupów ani przypomnień, a produkty zostają w lodówce. Po powrocie wszystko wraca samo.</p>
    <div class="wyj-daty"><label class="pole"><span>Od</span><input type="date" id="wyj-od" value="${od}"></label><label class="pole"><span>Do (włącznie)</span><input type="date" id="wyj-do" value="${doo}"></label></div>
    <button class="btn glowny szeroki" data-wyj-zapisz="1">${akt ? 'Zapisz nowe daty' : 'Włącz tryb wyjazdowy'}</button>
    ${akt ? `<button class="btn szeroki" data-wyj-koniec="1" style="margin-top:8px">${trwa ? 'Wróciliśmy (koniec od dziś)' : 'Odwołaj wyjazd'}</button>` : ''}
    ${psuje.length ? `<h3 style="margin:16px 0 4px">Świeże w lodówce</h3><p class="mute" style="margin:0 0 6px">Zjedzcie przed wyjazdem, zabierzcie albo zamroźcie (co się da zamrozić).</p><div class="karta">${psuje.map(([p, us]) => `<div class="wpis"><span>${esc(p)}<br><span class="mute">${esc(us.map(([u, q]) => fmtStan(q, u)).join(' + '))}</span></span><button class="btn maly" data-wyj-mroz="${esc(p)}">Zamroziliśmy</button></div>`).join('')}</div>` : ''}`;
  $('#modal').hidden = false;
}
function zapiszWyjazd() {
  const od = $('#wyj-od').value, doo = $('#wyj-do').value, dzis = isoDzis();
  if (!od || !doo) { pokazToast('Wybierz obie daty'); return; }
  if (doo < od) { pokazToast('Data powrotu jest przed wyjazdem'); return; }
  if (doo < dzis) { pokazToast('Te daty już minęły'); return; }
  if (dodajDni(od, 60) < doo) { pokazToast('Maksymalnie 2 miesiące'); return; }
  ustawWyjazd({ od, do: doo }); $('#modal').hidden = true; rysuj(); pokazToast(`Wyjazd ${krotkaData(od)}–${krotkaData(doo)} ustawiony`);
}
function zakonczWyjazd() {
  const dzis = isoDzis(); if (!wyjazd) return;
  ustawWyjazd(wyjazd.od < dzis ? { od: wyjazd.od, do: dodajDni(dzis, -1) } : null);
  $('#modal').hidden = true; rysuj(); pokazToast('Tryb wyjazdowy wyłączony, plan wrócił');
}
const kartaWyjazdDzis = () => `<div class="karta wyj-karta">${ILU.wyjazd}<b>Jesteście na wyjeździe</b><p class="mute">Do ${krotkaData(wyjazd.do)} włącznie. Nic nie gotujecie, a produkty zostają w lodówce.</p><button class="btn glowny szeroki" data-wyj-koniec="1">Wróciliśmy wcześniej</button><button class="btn szeroki" data-szybka="wyjazd" style="margin-top:8px">Zmień daty</button></div>`;

const kartaNikogo = d => `<div class="karta wyj-karta"><b>Nie ma Was w domu</b><p class="mute">Nic nie gotujecie i nic na ten dzień nie kupujecie.</p><button class="btn szeroki" data-kto="${d}:oboje">Jednak jemy w domu</button></div>`;

// ---------- cały tydzień ----------
// Dzień po dniu, poniedziałek–piątek razem, weekend niżej. Domyślnie same obiady (cały tydzień na jednym ekranie),
// obok „Bez koktajli” i „Wszystko”. Dotknięcie wiersza otwiera przepis, przycisk obok zmienia danie.
// Dania (poza koktajlami), które są w tygodniu więcej niż raz, mają znaczek ×N.
let calyTyg = null, calyWid = 'ob';
const m13Os = slot => slot === 'm13ona' || slot === 'm13on';
const jestKokt = id => /^koktajl/.test((DB.dania.get(id) || {}).typ || '');
// Pula dla drugiego śniadania jednej osoby: koktajle albo dania, zależnie od tego, co ta osoba ma teraz (każda z osób może mieć jedno albo drugie).
const pulaM13Os = id => id && !jestKokt(id) ? DB.pula.m13on : DB.pula.m13ona.concat(DB.pula.m13kokt.filter(x => !DB.pula.m13ona.includes(x)));
const poraG = g => (bazaSlotu(g.slot) === 'k18' && g.dish.typ === 'deser') ? '~18:00 · deser' : m13Os(g.slot) ? (/^koktajl/.test(g.dish.typ || '') ? '13:00 · koktajl' : '13:00 · drugie śniadanie') : (bazaSlotu(g.slot) === 'm13' && g.dish.typ !== 'koktajl' ? '13:00 · drugie danie' : PORA[g.slot]);
const etPosilku = g => { const b = bazaSlotu(g.slot); return b === 'sn' ? 'Śniadanie' : b === 'ob' ? 'Obiad' : /^koktajl/.test(g.dish.typ || '') ? 'Koktajl' : b === 'k18' ? 'Deser' : 'II śniadanie'; };
const liczyPowtorki = g => !/^koktajl/.test(g.dish.typ || '');
const IK_ZMIEN = SVGI('M4 8h13l-3-3m6 11H7l3 3');
const CALY_WID = [['ob', 'Obiady'], ['bez', 'Bez koktajli'], ['all', 'Wszystko']];
// Krótka nazwa do przeglądu tygodnia: odcinam ostatnie dodatki (po „,”, „ i ”, „ z ”), aż zmieści się w dwóch wierszach. Pełna nazwa jest w przepisie.
function krotkaNazwa(n) {
  let s = String(n).replace(/\s+[—–(].*$/, '');
  while (s.length > 42) { const m = Math.max(s.lastIndexOf(', '), s.lastIndexOf(' i '), s.lastIndexOf(' oraz '), s.lastIndexOf(' z '), s.lastIndexOf(' ze ')); if (m < 10) break; s = s.slice(0, m); }
  return s;
}
function widokCaly() {
  const c = cele(), tyg = tygodnieZapisane(), dzis = isoDzis();
  if (!tyg.some(t => t.start === calyTyg)) calyTyg = (tyg.find(t => t.start === otwartyTyg) || tyg.find(t => dzis >= t.start && dzis <= dodajDni(t.start, 6)) || tyg[0]).start;
  const t = tyg.find(q => q.start === calyTyg);
  const widac = g => calyWid === 'ob' ? bazaSlotu(g.slot) === 'ob' : calyWid === 'bez' ? !/^koktajl/.test(g.dish.typ || '') : true;
  window._wBy = window._wBy || {};
  let h = `<h1 class="ct-h1">Cały tydzień</h1>`;
  if (tyg.length > 1) h += `<div class="ct-tyg">${tyg.map(q => `<button class="chip ${q.start === calyTyg ? 'akt' : ''}" data-calytyg="${q.start}">${krotkaData(q.start)}–${krotkaData(dodajDni(q.start, 6))}</button>`).join('')}</div>`;
  h += `<div class="seg ct-wid" role="group" aria-label="Co pokazać">${CALY_WID.map(([k, et]) => `<button class="${calyWid === k ? 'akt' : ''}" data-calywid="${k}" aria-pressed="${calyWid === k}">${et}</button>`).join('')}</div>`;
  h += zTygodniem(t, () => {
    const w = oblicz(plan, c); window._wBy[t.start] = w;
    const ile = new Map(), toSamo = d => d.nazwa.replace(/ \(mały\)$/, '');   // ile razy w tygodniu gotujecie TO SAMO danie (trzy różne zapiekanki to nie powtórka)
    w.garnki.forEach(g => { if (liczyPowtorki(g)) { const k = toSamo(g.dish), o = ile.get(k) || { n: 0, nazwa: k }; o.n++; ile.set(k, o); } });
    const pow = [...ile.values()].filter(o => o.n > 1);
    const dni = [0, 1, 2, 3, 4, 5, 6].map(d => {
      const day = plan.dni[d], iso = dodajDni(t.start, d), bez = day.wyj && OS.every(p => nieob(day, p)) ? 'wyjazd' : OS.filter(p => nieob(day, p)).map(p => p === 'on' ? 'bez niego' : 'bez niej').join(', ');
      const wiersze = w.dni[d].sloty.filter(({ g }) => widac(g)).map(({ g, odgrzewane }) => {
        const ez = !!zuzyte[kluczZ(d, g.slot)], o = liczyPowtorki(g) && ile.get(toSamo(g.dish)), kto = etG(g).replace(' · ', '');
        const rep = o && o.n > 1 && !odgrzewane ? `<i class="ct-rep" aria-label="powtarza się ${o.n} razy">×${o.n}</i>` : '';
        const opis = [calyWid === 'ob' ? '' : etPosilku(g), kto, odgrzewane ? 'odgrzewasz' : '', ez ? 'zjedzone' : ''].filter(Boolean).join(' · ');
        return `<div class="ct-r ${ez ? 'zj' : ''} ${odgrzewane ? 'odg' : ''}"><button class="ct-w" data-przepis="${w.garnki.indexOf(g)}:${d}">${Obr.html(g.dish)}<span class="ct-tx">${opis ? `<small>${opis}</small>` : ''}<span class="ct-nazwa">${esc(krotkaNazwa(g.dish.nazwa))}${rep}</span></span></button>${odgrzewane ? '<span class="ct-zmien"></span>' : `<button class="ct-zmien" data-zmien="${d}:${g.slot}" aria-label="Zmień: ${esc(etPosilku(g))}, ${DNI[d]}, ${esc(g.dish.nazwa)}">${IK_ZMIEN}</button>`}</div>`;
      }).join('');
      return `<section class="ct-dzien ${iso === dzis ? 'dzis' : ''}" data-d="${d}"><button class="ct-nag" data-ctdzien="${t.start}:${d}" aria-label="${DNI[d]} ${krotkaData(iso)}: otwórz dzień"><b><span class="ct-kr">${DNI_P[d]}</span><span class="ct-pelny">${DNI[d]}</span></b><span class="ct-nr">${new Date(iso + 'T12:00:00').getDate()}</span>${bez ? `<small>${bez}</small>` : ''}</button><div class="ct-lista">${wiersze || `<p class="ct-pusto">${calyWid === 'ob' ? 'Bez obiadu' : 'Brak posiłków'}</p>`}</div></section>`;
    });
    return `<div data-wk="${t.start}" class="ct-tydzien ct-${calyWid}"><div class="ct-robocze">${dni.slice(0, 5).join('')}</div><div class="ct-weekend">${dni.slice(5).join('')}</div>${pow.length ? `<div class="przyp ct-pow"><b>Powtórki:</b> ${pow.map(o => `${esc(o.nazwa)} (${o.n}×)`).join(', ')}</div>` : ''}</div>`;
  });
  { const w = window._wBy[t.start], koszt = sum(w.garnki, g => { const k = zTygodniem(t, () => kosztDania(g)); return k ? k.zl : 0; });
    h += `<div class="karta ct-stopka"><b>Ten tydzień</b><span>${OS.filter(p => obecneDni(t, p).length).map(p => `${ETY[p]} średnio ${r0(sredniaOsoby(w, p, 'kcal'))} kcal i ${r0(sredniaOsoby(w, p, 'b'))} g białka`).join('<br>')}</span>${koszt ? `<span>To, co zjecie z planu: ok. ${Math.round(koszt)} zł. W sklepie płaci się za całe opakowania.</span>` : ''}<button class="btn glowny szeroki" data-tab="zakupy">Lista zakupów</button></div>`; }
  h += `<p class="mute ct-ok">Dotknij dania, żeby zobaczyć przepis, strzałek, żeby je zmienić, a dnia, żeby otworzyć go w Planie. ×2 to powtórka w tygodniu.</p>`;
  $('#view').innerHTML = h;
  window._w = window._wBy[plan.start];
}
const kluczZ = (d, slot, start = plan.start) => `${start}|${d}|${slot}`;
// jaka część garnka przypada na posiłek danego dnia (garnek na 2 dni dzieli się wg kcal)
const udzialDnia = (g, d) => sum(g.porcje.filter(q => q.d === d), q => q.udzial != null ? q.udzial : q.kcal / g.K);
// ile składnika schodzi z lodówki: sztuki, kromki i puszki tylko w całości (jak w przepisie: połówka w dół, minimum 1)
const ileZuzyto = (q, u, f = 1) => { const x = q * f; return (u === 'szt.' || u === 'krom.' || u === 'pusz.') ? Math.max(1, Math.ceil(x - 0.5 - 1e-9)) : Math.round(x * 100) / 100; };
// Produkty w małych, jednorazowych opakowaniach (łosoś wędzony 100 g, saszetka ryżu 100 g…) zjadacie w całości: zużycie zaokrąglam w górę do pełnego opakowania (80 g łososia = cała paczka 100 g).
// Produkty zużywane w jednym daniu tylko w części (sok z cytryny, ćwiartka papryki, pół banana): nie zaokrąglam do 1 sztuki na danie, tylko do 1/8; w górę zaokrągla się dopiero suma na liście zakupów.
const ULAMKOWE = new Set(['cytryna', 'limonka', 'papryczka chili', 'papryka', 'cebula', 'por', 'ogórek świeży', 'banan']);
const zuzycieProd = (pr, q, u, f = 1) => { const x = (u === 'szt.' && ULAMKOWE.has(pr) && q * f > 0) ? Math.max(0.125, Math.round(q * f * 8) / 8) : ileZuzyto(q, u, f), o = DB.opak && DB.opak[pr]; return (o && o.calosc && o.jednostka === u && o.wielkosc > 0 && x > 0) ? Math.ceil(x / o.wielkosc - 1e-9) * o.wielkosc : x; };
const dniGarnka = g => [...new Set(g.porcje.map(q => q.d))];
// Garnek (np. zupa na 2 dni) gotuje się raz: pierwsze „zjedzone” zdejmuje z lodówki składniki całego garnka, a drugi dzień to tylko odgrzewanie. Dlatego gdy zjedzono już choć jeden dzień, nic więcej nie zostaje do kupienia.
const pozostalo = (g, start = plan.start, zuz = zuzyte) => dniGarnka(g).some(d => zuz[kluczZ(d, g.slot, start)]) ? 0 : sum(dniGarnka(g), d => udzialDnia(g, d));
// Shake „wypity”: zdejmuje tyle, ile jest, i zapamiętuje to, żeby odznaczenie nie tworzyło zapasu z niczego.
function przelaczShake(day, pp, on) {
  const s = DB.shake[pp], poz = [['o', 'odżywka białkowa', 'g', s.odzywka_g], ['m', 'mleko 2%', 'ml', s.mleko_ml]].filter(x => x[3]);
  const d = plan.dni.indexOf(day), K = d >= 0 ? `sh|${plan.start}|${d}|${pp}` : null, juz = K ? wartosc(K) : {};
  day.shz = day.shz || {};
  if (on) {
    const ile = {};
    for (const [k, p, u, q] of poz) {
      if (juz[p + '|' + u] < 0) { ile[k] = -juz[p + '|' + u]; continue; }   // drugi telefon już to zdjął
      const przed = (lodowka[p] || {})[u] || 0; if (przed > 0) zmienLodowke(p, u, -q, false, K); ile[k] = r3(przed - ((lodowka[p] || {})[u] || 0));
    }
    day.shz[pp] = true; day.shzIle = day.shzIle || {}; day.shzIle[pp] = ile;
  } else {
    const ile = day.shzIle && day.shzIle[pp];   // brak zapisu = zaznaczone przed tą wersją: oddaję pełną porcję
    const wpis = {}; for (const [k, p, u, q] of poz) wpis[p] = { [u]: ile ? ile[k] || 0 : q };
    if (K) oddaj(K, wpis); else for (const [p, us] of Object.entries(wpis)) for (const [u, q] of Object.entries(us)) zmienLodowke(p, u, q);
    delete day.shz[pp]; if (day.shzIle) delete day.shzIle[pp];
  }
}
// Oba zapisane tygodnie w jednym kształcie, żeby „zjedzone” działało na każdym z nich bez przełączania widoku.
const tydzBiez = () => ({ start: plan.start, dni: plan.dni, zuz: zuzyte, pref: [], zapisz: () => LS.set('zuzyte', zuzyte), zapiszPlan: () => LS.set('plan', plan) });
const tydzInny = () => ({ start: inny.start, dni: inny.dni, zuz: (inny.zuzyte = inny.zuzyte || {}), pref: ['inny'], zapisz: () => LS.set('inny', inny), zapiszPlan: () => LS.set('inny', inny) });
// zaznacza / cofa „zjedzone” dla posiłku (garnek g, dzień d) i odpowiednio zdejmuje / zwraca składniki w lodówce
function zjedz(g, d, on, T = tydzBiez()) {
  const kk = dd => kluczZ(dd, g.slot, T.start), k = kk(d), K = 'zj|' + kk(g.d);   // w księdze jeden klucz na cały garnek, choćby każdy telefon zaznaczył inny dzień
  const inne = dniGarnka(g).filter(dd => dd !== d && T.zuz[kk(dd)]);
  if (on) {
    if (T.zuz[k]) return;
    { const zmA = []; for (const i of g.dish.skladniki) if (i.zam && i.zam.auto && T.dni[g.d]) { const dz = T.dni[g.d]; dz.zam = dz.zam || {}; dz.zam[g.slot] = dz.zam[g.slot] || {}; if (dz.zam[g.slot][i.zam.z] === undefined) { dz.zam[g.slot][i.zam.z] = i.produkt; zmA.push([[...T.pref, 'dni', g.d, 'zam', g.slot, i.zam.z], i.produkt]); } } if (zmA.length) { T.zapiszPlan(); Z(zmA); } }
    const odj = {}, dodajOdj = (pp, uu, q) => { (odj[pp] = odj[pp] || {})[uu] = r3(((odj[pp] || {})[uu] || 0) + q); };
    if (!inne.length) {   // cały garnek za pierwszym razem; odgrzewany drugi dzień nic już nie zdejmuje
      const juz = Object.entries(wartosc(K)).filter(([, v]) => v < 0);
      if (juz.length) for (const [pj, v] of juz) dodajOdj(...rozbij(pj), -v);   // ten garnek zdjął już drugi telefon
      else {
        const f = sum(dniGarnka(g), dd => udzialDnia(g, dd)), braki = {};
        for (const [pp, , q, uu] of skladGarnka(g)) {
          const x = zuzycieProd(pp, q, uu, f);
          let zdjete = 0;
          if (lodowka[pp] && lodowka[pp][uu] != null) {
            const przed = Math.max(0, lodowka[pp][uu]);
            zmienLodowke(pp, uu, -x, false, K);
            zdjete = przed - ((lodowka[pp] || {})[uu] || 0);   // tyle naprawdę zeszło (razem z resztką uznaną za zjedzoną): cofnięcie „zjedzone” odda dokładnie tyle
            dodajOdj(pp, uu, zdjete);
          }
          if (x - zdjete > 0.01 && odhaczonyNaLiscie(pp)) braki[pp + '|' + uu] = r3((braki[pp + '|' + uu] || 0) + x - zdjete);   // kupione, ale jeszcze niedopisane: odejmę przy dopisaniu
        }
        if (Object.keys(braki).length) ustawBrak(K, { d: dodajDni(T.start, g.d), q: braki });
      }
    }
    T.zuz[k] = odj;
  } else {
    if (pasekSmakEl && pasekSmakEl.dataset.dish === g.dish.id) zamknijPasekSmak();   // cofnięte „zjedzone”: nie ma czego oceniać
    if (!T.zuz[k]) return;
    // Garnek na 2 dni jest ugotowany, dopóki zjedzony jest którykolwiek jego dzień: gdy odznaczasz dzień ze zdjętymi składnikami, a drugi dzień nadal jest zaznaczony, zdjęte składniki zostają zdjęte (przechodzą na ten dzień), zamiast wracać do lodówki.
    if (inne.length) {
      if (Object.keys(T.zuz[k]).length && inne.every(dd => !Object.keys(T.zuz[kk(dd)]).length)) { const n = kk(inne[0]); T.zuz[n] = T.zuz[k]; Z([[[...T.pref, 'zuzyte', n], T.zuz[n]]]); }
    } else { oddaj(K, T.zuz[k]); if (brak[K]) ustawBrak(K); }
    delete T.zuz[k];
  }
  T.zapisz(); Z([[[...T.pref, 'zuzyte', k], on ? T.zuz[k] : undefined]]);
}
function ustawNieZj(k, on) {
  if (on) nieZj[k] = true; else delete nieZj[k];
  LS.set('nieZj', nieZj); Z([[['nieZj', k], on ? true : undefined]]);
}
// Minione posiłki, których nikt nie pominął ani ręcznie nie odznaczył, były zjedzone: zaznaczam je i zdejmuję z lodówki. Tylko dni od włączenia tej funkcji (autoOd),
// a przy wspólnym planie dopiero po pobraniu danych z serwera. Wywołuję też zanim miniony tydzień zniknie. Zwraca liczbę zaznaczonych posiłków.
function autoZjedz() {
  if (!plan || !plan.dni || !DB.dania.size || !profil || !zapotrzebowanie(profil.ona) || !zapotrzebowanie(profil.on)) return 0;
  const S = window.Sync, dom = S ? S.kod : localStorage.getItem('dom');
  if (dom && !(S && S.swieze)) return 0;
  const dzis = isoDzis();
  if (!autoOd) { autoOd = dzis; LS.set('autoOd', autoOd); Z([[['autoOd'], autoOd]]); }
  if (!dom) przytnijKsiege();
  let n = 0;
  for (const T of [tydzBiez(), inny && inny.dni ? tydzInny() : null].filter(Boolean).sort((a, b) => a.start.localeCompare(b.start))) {
    if (T.start >= dzis || !tydzienPoprawny(T.dni)) continue;
    for (const g of oblicz({ start: T.start, dni: T.dni }, cele()).garnki) {
      const dni = dniGarnka(g).sort(), kk = d => kluczZ(d, g.slot, T.start), uloz = (T.dni[g.d] || {}).uloz || '';
      for (const d of dni) {
        const data = dodajDni(T.start, d), k = kk(d);
        if (nieZj[k]) { if (T.zuz[k]) zjedz(g, d, false, T); continue; }   // odznaczone ręcznie na drugim telefonie
        if (data >= dzis || data < autoOd || T.zuz[k] || naWyjezdzie(data)) continue;
        if (dodajDni(T.start, g.d) < (uloz > autoOd ? uloz : autoOd) && !dni.some(x => T.zuz[kk(x)])) continue;   // ugotowane przed włączeniem funkcji albo przed ułożeniem tygodnia
        zjedz(g, d, true, T); n++;
      }
    }
  }
  if (n) pokazToast(`Minione posiłki oznaczone jako zjedzone: ${n}. Składniki zeszły z lodówki.`);
  return n;
}
const mrozDoWyjecia = g => g.dish.skladniki.filter(i => i.kategoria === 'zamrażarka' && i.ilosc && !/mrożon|paluszki|bułka/.test(i.produkt)).map(i => `Wyjmij z zamrażarki do lodówki: ${i.produkt} ${fqS(i, i.ilosc * skala(g, i))} (${g.dish.nazwa})`);
// Dzień o n dni po dniu d (przez granicę tygodnia: z następnego zapisanego tygodnia).
function dzienPo(w, d, n) {
  const i = d + n; if (i <= 6) return w.dni[i];
  const ns = dodajDni(plan.start, 7), t2 = tygodnieZapisane().find(q => q.start === ns); if (!t2) return null;
  const x = oblicz({ start: t2.start, dni: t2.dni }, cele()).dni[i - 7] || null;
  if (x) x.sloty.forEach(s => { s.g.start = t2.start; });
  return x;
}
// „Wieczorem na jutro”: tylko czynności do zrobienia dziś wieczorem: wyjąć z zamrażarki owoce do jutrzejszych śniadań i mięso do jutrzejszych obiadów (oraz do śniadań na pojutrze,
// bo te robicie jutro wieczorem), plus kroki wieczorne dań innych niż śniadania. Same śniadania (robione wieczorem dzień wcześniej, oprócz weekendu i dań „na świeżo”)
// są w karcie „Jutro · śniadania” na Dziś, z przyciskiem „Gotuj teraz”.
const sniadaniowy = g => /^(sn|m13)/.test(g.slot) && !/^koktajl/.test(g.dish.typ || '');   // śniadanie do zrobienia wieczorem (bez koktajli: te robi się na świeżo)
const sniadanieJutro = g => /^(sn|m13)/.test(g.slot);   // wszystko, co jest rano/w południe (z koktajlem na 13:00)
const mrozOwoceDoWyjecia = g => g.dish.skladniki.filter(i => i.kategoria === 'zamrażarka' && i.ilosc && /mrożon/.test(i.produkt) && !/paluszki|bułka|brokuł|kalafior|szpinak/.test(i.produkt)).map(i => `Wyjmij z zamrażarki do lodówki: ${i.produkt} ${fqS(i, i.ilosc * skala(g, i))} (${g.dish.nazwa})`);
function wieczorem(w, d) {
  const jutro = dzienPo(w, d, 1); if (!jutro) return [];
  const out = [], dowDnia = n => new Date(dodajDni(plan.start, d + n) + 'T12:00:00').getDay(), weekendDnia = n => dowDnia(n) === 0 || dowDnia(n) === 6;
  for (const { g, odgrzewane } of jutro.sloty) {
    if (odgrzewane) continue;
    if (sniadaniowy(g)) {
      if (!weekendDnia(1) && !g.dish.tylko_wybor) for (const tx of mrozOwoceDoWyjecia(g)) out.push({ t: 'mroz', klucz: 'z:' + tx, tekst: tx, g });
      continue;
    }
    if (g.dish.wieczorem && g.dish.wieczorem.length) out.push({ t: 'kroki', klucz: 'w:' + g.dish.id, dish: g.dish.nazwa, g, kroki: g.dish.wieczorem.map(k => krokPrzeliczony(g, k).replace(/^(WIECZOREM|RANO):\s*/i, '')) });
    if (bazaSlotu(g.slot) === 'ob') for (const tx of mrozDoWyjecia(g)) out.push({ t: 'mroz', klucz: 'z:' + tx, tekst: tx, g });
  }
  const po = dzienPo(w, d, 2);
  if (po && !weekendDnia(2)) {
    const nazwaDnia = DNI_NA[(dowDnia(2) + 6) % 7];
    for (const { g, odgrzewane } of po.sloty) {
      if (odgrzewane || !sniadaniowy(g) || g.dish.tylko_wybor) continue;
      for (const tx of mrozDoWyjecia(g)) out.push({ t: 'mroz', klucz: 'z:' + tx, tekst: `${tx} — śniadanie na ${nazwaDnia}, które robisz jutro wieczorem`, g });
    }
  }
  return out;
}

// Pominięte posiłki dnia (z nazwą dania i przyciskiem „Przywróć”): w Planie i na Dziś.
function pominLista(day, d) {
  const lista = []; OS.forEach(p => { const pm = !nieob(day, p) && day.pom && day.pom[p]; if (pm) Object.keys(pm).filter(k => pm[k]).forEach(k => lista.push([p, k])); });
  if (!lista.length) return '';
  const nazwa = k => { const id = osobaSlotu(k) ? dlaOsoby(day, osobaSlotu(k), bazaSlotu(k)) : k === 'sn' ? day.sn : k === 'm13' ? day.m13.wsp : k === 'm13ona' ? day.m13.ona : k === 'm13on' ? day.m13.on : k === 'ob' ? (day.ob || (d > 0 && plan.dni[d - 1].ob2 && plan.dni[d - 1].ob)) : k === 'k18' ? day.k18 : null, dd = id && DB.dania.get(id); return dd ? dd.nazwa : ''; };
  return `<div class="pomin-lista"><b>Pominięte posiłki</b>${lista.map(([p, k]) => `<div class="pomin-w"><span><i class="${p}">${ETY[p]}</i> ${k === 'shake' ? 'shake po treningu' : esc(PORA[k].split(' · ').join(' · '))}${nazwa(k) ? `<br><span class="mute">${esc(nazwa(k))}</span>` : ''}</span><button class="btn maly" data-przywroc="${d}:${p}:${k}">Przywróć</button></div>`).join('')}</div>`;
}
function oknoPrzepis(gi) { pokazPrzepis(window._w.garnki[gi], false); }
// ---------- zamiana składnika w daniu ----------
// Klasy składników, które można sensownie zamienić jeden na drugi (mięso za mięso, warzywo za warzywo…). Gramatura zamiennika trzyma kalorie, a białko się zmienia.
const POM_SOS = 'pomidory w sosie';   // passata i pomidory krojone z puszki: zamieniają się 1:1 w gramach (kalorie nie są tu miarą)
const KLASY_ZAM = [[POM_SOS, /passata|pomidory krojone/], ['sosy i koncentraty', /koncentrat|ketchup|(^| )sos |pesto|musztard|przecier|zakwas/], ['wędliny', /szynk|kielbas|parowk|salami/], ['mielone', /mielon/], ['mięso (całe)', /kurczak|indyk|wolowin|wieprz|schab|karkowk|lopatk|prega|poledwic/], ['ryby', /dorsz|losos|tunczyk|ryb|mintaj|makrel|pstrag/], ['strączki i tofu', /ciecierzyc|soczewic|tofu|fasola czerw|fasola biala/], ['zioła', /natk|koper|szczypior|bazyli|mieta/], ['warzywa kapustne', /brokul|kalafior|kapust/], ['warzywa dyniowate', /cukini|dynia/], ['warzywa korzeniowe', /marchew|seler|pietruszk|burak/], ['warzywa liściaste', /szpinak|salat|rukol/], ['cebulowe', /(^| )por( |$)|cebul/], ['papryka, pomidor, ogórek', /papryk|pomidor|ogork/], ['grzyby', /pieczark/], ['fasolka i groszek', /fasolk|groszek/], ['dodatki skrobiowe', /makaron|^ryz|kasza|kuskus|bulgur|ziemniak|batat|tortill|chleb|bulk/], ['nabiał', /skyr|jogurt|twarog|serek/], ['sery', /^ser |^ser$|feta|mozzarell|parmezan|oscypek/], ['owoce', /banan|jablk|owoce mrozone|maliny|truskaw|mango|ananas|gruszk/]];
const klasaZam = prod => { const n = znorm(prod || ''), k = KLASY_ZAM.find(([, re]) => re.test(n)); return k ? k[0] : null; };
// ---------- zero waste: zapasy, trwałość po otwarciu i równoważne produkty ----------
let _bezAuto = 0, _autoTyg = null, _autoCache = { sig: '', mapa: {} }, _stratyCache = { sig: '', wynik: null };
// Ile dni po otwarciu opakowania resztka nadaje się do jedzenia. Brak wpisu = produkt trwały (suche, tłuszcze, słoiki): jego resztka nie jest stratą.
const OTWARTE_DNI = { 'passata': 5, 'pomidory krojone (puszka)': 4, 'kukurydza konserwowa': 4, 'ciecierzyca z puszki (odsączona)': 4, 'fasola czerwona z puszki (odsączona)': 4, 'ananas z puszki (mała 230 g)': 4,
  'jogurt naturalny': 6, 'skyr naturalny': 6, 'śmietana 12%': 5, 'serek wiejski': 4, 'twaróg półtłusty': 5, 'feta': 7, 'ser topiony': 10, 'ser żółty': 14, 'szynka w plastrach': 4, 'kiełbasa biała': 5, 'łosoś wędzony': 3, 'mleko 2%': 5,
  'pieczarki': 4, 'cukinia': 6, 'dynia piżmowa': 7, 'papryka': 7, 'pomidorki koktajlowe': 5, 'ogórek świeży': 5, 'awokado': 3, 'gnocchi': 5, 'rzodkiewka (pęczek)': 5, 'bułka pełnoziarnista': 3, 'bagietka': 2 };
// Produkty, które w przepisie można podmienić na prawie to samo: produkt → [[zamiennik, tryb]]. „masa” = tyle samo gramów, „kcal” = tyle samo kalorii.
const ROWNOW = new Map([
  ['pomidory krojone (puszka)', [['passata', 'masa']]],
  ['passata', [['pomidory krojone (puszka)', 'masa']]],
  ['orzechy włoskie', [['orzeszki ziemne', 'kcal'], ['pestki dyni', 'kcal']]],
  ['orzeszki ziemne', [['orzechy włoskie', 'kcal']]],
  ['pestki dyni', [['orzechy włoskie', 'kcal']]]
]);
const GRUPY_ROWNOW = [new Set(['pomidory krojone (puszka)', 'passata']), new Set(['orzechy włoskie', 'orzeszki ziemne', 'pestki dyni'])];
const dzienIdx = iso => Math.round((new Date(iso + 'T12:00:00') - new Date(isoDzis() + 'T12:00:00')) / 864e5);
const kluczAuto = (start, d, slot) => start + '|' + d + '|' + slot;
function rozmiarOpak(prod, u) { const o = DB.opak[prod]; if (o && o.jednostka === u && o.wielkosc > 0) return o.wielkosc; return u === 'szt.' ? 1 : 0; }
function stanLodowki() { const s = {}; for (const [p, us] of Object.entries(lodowka)) for (const [u, q] of Object.entries(us || {})) if (q > 0) s[p + '|' + u] = q; return s; }
// Stan lodówki sprzed bieżącej wyprawy: bez tego, co właśnie odhaczono jako kupione. Automat wyboru zamienników liczy z tego stanu, więc odhaczanie zakupów nie zmienia listy w trakcie sklepu.
function stanPrzedWyprawa() { const s = stanLodowki(); for (const M of [odhaczone, inny && inny.odhaczone]) if (M) for (const [k, v] of Object.entries(M)) if (k.startsWith('zak|') && v && typeof v === 'object') for (const [u, q] of Object.entries(v)) { const kk = k.slice(4) + '|' + u; if (s[kk] && q > 0) s[kk] = Math.max(0, s[kk] - q); } return s; }
const recznieUstawione = (dishId, day, slot, prod) => { const gl = zamiennik[dishId] || {}, ml = (day && day.zam && day.zam[slot]) || {}; return prod in gl || prod in ml; };
function alternatywy(i) {   // zamienniki składnika z przepisu z przeliczoną ilością: [{ p, u, ratio, tryb }]
  const wpis = ROWNOW.get(i.produkt); if (!wpis || i.jednostka !== 'g' || !(i.kcal > 0) || !(i.ilosc > 0)) return null;
  const T = tabelaOdzywcza(), out = [];
  for (const [p, tryb] of wpis) { if (OS.some(o => wykluczProdukt(o, p))) continue; const t = T[p + '|g']; if (!t || !t[0]) continue; const il = tryb === 'masa' ? i.ilosc : Math.max(5, Math.round(i.kcal / t[0] / 5) * 5); out.push({ p, u: 'g', ratio: il / i.ilosc, tryb }); }
  return out.length ? out : null;
}
// Zdarzenia zużycia produktów w kolejnych dniach (od dziś do końca zapisanych tygodni). Składniki, które mają równoważniki, dostają listę „alt”.
function zdarzeniaTygodnia(t, w, zd) {
  const zuz = t.zuz || {};
  for (const g of w.garnki) {
    const f = pozostalo(g, t.start, zuz), dni = dniGarnka(g).filter(dd => !zuz[kluczZ(dd, g.slot, t.start)]);
    if (f < 0.001 || !dni.length) continue;
    const ti = dzienIdx(dodajDni(t.start, dni[0])); if (ti < 0) continue;
    const day = t.dni[g.d], ref = { start: t.start, d: g.d, slot: g.slot };
    for (const i of g.dish.skladniki) {
      if (!(i.ilosc && i.produkt)) continue;
      const q = i.ilosc * skala(g, i) * f, e = { t: ti, prod: i.produkt, u: i.jednostka, q, ref: Object.assign({ p0: i.produkt }, ref) };
      const al = !i.zam && !recznieUstawione(g.dish.id, day, g.slot, i.produkt) ? alternatywy(i) : null;
      if (al) e.alt = al.map(a => ({ prod: a.p, u: a.u, q: q * a.ratio, tryb: a.tryb }));
      zd.push(e);
    }
    if (g.dosypka) { zd.push({ t: ti, prod: 'odżywka białkowa', u: 'g', q: DB.dosypka.odzywka * g.dosypka.skala * f }, { t: ti, prod: 'skyr naturalny', u: 'g', q: DB.dosypka.skyr * g.dosypka.skala * f }); }
    if (g.dodatek) zd.push({ t: ti, prod: 'skyr naturalny', u: 'g', q: g.dodatek.g * f });
  }
  t.dni.forEach((day, d) => { const ti = dzienIdx(dodajDni(t.start, d)); if (ti >= 0) OS.forEach(p => { if (shakeAkt(day, p)) { zd.push({ t: ti, prod: 'odżywka białkowa', u: 'g', q: DB.shake[p].odzywka_g }); if (DB.shake[p].mleko_ml) zd.push({ t: ti, prod: 'mleko 2%', u: 'ml', q: DB.shake[p].mleko_ml }); } }); });
  return zd;
}
function zdarzeniaZapasow(tyg, bezAuto) {
  const c = cele(), zd = []; let T = 0;
  if (bezAuto) _bezAuto++;
  try { for (const t of tyg) { T = Math.max(T, dzienIdx(dodajDni(t.start, 7))); zdarzeniaTygodnia(t, oblicz({ start: t.start, dni: t.dni }, c), zd); } }
  finally { if (bezAuto) _bezAuto--; }
  return { zd, T };
}
// Symulacja lodówki: zdarzenia po kolei zużywają zapas (najpierw otwarte resztki), brak = kupno całych opakowań; resztka po otwarciu psuje się po OTWARTE_DNI dniach.
// Koszt strat liczę w „opakowaniach” (wyrzucone 60 g z puszki 140 g = 0,43).
function symulujZapasy(zd, stan0, T) {
  const wg = new Map(); for (const e of zd) { const k = e.prod + '|' + e.u; if (!wg.has(k)) wg.set(k, []); wg.get(k).push(e); }
  let koszt = 0, paczki = 0; const straty = [], kup = {};
  for (const [k, ev] of wg) {
    const [prod, u] = k.split('|'), P = rozmiarOpak(prod, u), tr = 0, liczy = P > 0 && tr > 0;
    ev.sort((a, b) => a.t - b.t);
    const s0 = stan0[k] || 0; let pelne = P > 0 ? Math.floor(s0 / P + 1e-9) : 0, loty = [];
    const zost0 = P > 0 ? s0 - pelne * P : s0; if (zost0 > 1e-9) loty.push({ q: zost0, t0: 0 });
    const wyrzuc = l => { const kz = l.q / P; koszt += kz; straty.push({ prod, u, q: l.q, t0: l.t0, wygasa: l.t0 + tr, kosztPaczek: kz }); };
    for (const e of ev) {
      if (liczy) loty = loty.filter(l => { if (e.t - l.t0 > tr) { wyrzuc(l); return false; } return true; });
      let need = e.q;
      for (const l of loty) { const w = Math.min(l.q, need); l.q -= w; need -= w; if (need <= 1e-9) break; }
      loty = loty.filter(l => l.q > 1e-9);
      while (need > 1e-9) {
        if (P <= 0) { kup[k] = (kup[k] || 0) + need; need = 0; break; }
        if (pelne > 0) pelne--; else { paczki++; kup[k] = (kup[k] || 0) + 1; }
        const w = Math.min(P, need); need -= w; if (P - w > 1e-9) loty.push({ q: P - w, t0: e.t });
      }
    }
    if (liczy) for (const l of loty) if (T - l.t0 > tr) wyrzuc(l);   // resztka, która zepsuje się jeszcze w planie; po jego końcu nie wiem, czy się przyda, więc jej nie karzę
  }
  return { koszt, paczki, kup, straty };
}
// Automat: dla składników z równoważnikami wybiera produkt wg zapasów w lodówce, a gdy ich nie ma, wg najmniejszych strat po zakupie.
function liczAuto(tyg) {
  const { zd, T } = zdarzeniaZapasow(tyg, true), stan0 = stanPrzedWyprawa(), mapa = {};
  for (const gr of GRUPY_ROWNOW) {
    const sta = zd.filter(e => !e.alt && gr.has(e.prod)), el = zd.filter(e => e.alt && gr.has(e.prod)).sort((a, b) => a.t - b.t);
    if (!el.length) continue;
    const op = el.map(e => [{ prod: e.prod, u: e.u, q: e.q }].concat(e.alt.map(a => ({ prod: a.prod, u: a.u, q: a.q }))));
    let K = Math.min(el.length, 12);
    while (K > 1 && op.slice(0, K).reduce((n, o) => n * o.length, 1) > 4096) K--;
    const wyb = new Array(el.length).fill(0), best = { koszt: Infinity, wyb: null };
    const ocen = () => { const ev = sta.slice(); let ns = 0; el.forEach((e, j) => { const o = op[j][wyb[j]]; if (wyb[j]) ns++; ev.push({ t: e.t, prod: o.prod, u: o.u, q: o.q }); }); const sm = symulujZapasy(ev, stan0, T); return sm.koszt + 0.25 * ns + 0.5 * sm.paczki; };
    const rec = j => { if (j === K) { const k = ocen(); if (k < best.koszt - 1e-9) { best.koszt = k; best.wyb = wyb.slice(); } return; } for (let a = 0; a < op[j].length; a++) { wyb[j] = a; rec(j + 1); } wyb[j] = 0; };
    rec(0);
    el.forEach((e, j) => {
      const a = best.wyb[j]; if (!a) return;
      const o = op[j][a], k = kluczAuto(e.ref.start, e.ref.d, e.ref.slot);
      (mapa[k] = mapa[k] || {})[e.ref.p0] = { p: o.prod, powod: (stan0[o.prod + '|' + o.u] || 0) > 0 ? 'masz w lodówce' : 'mniej resztek po zakupie' };
    });
  }
  return mapa;
}
const podpisZapasow = tyg => JSON.stringify([isoDzis(), tyg.map(t => [t.start, t.dni, t.zuz]), lodowka, zamiennik, wyklucz, odhaczone, inny && inny.odhaczone]);
function autoDla(pl) {
  if (_bezAuto || !pl) return null;
  const tyg = _autoTyg || tygodnieZapisane();
  if (!tyg.some(t => t.dni === pl.dni)) return null;           // plan hipotetyczny (losowanie tygodnia): bez automatu
  const sig = podpisZapasow(tyg);
  if (_autoCache.sig !== sig) _autoCache = { sig, mapa: liczAuto(tyg) };
  return _autoCache.mapa;
}
// Przewidywane straty w całym zapisanym planie (z wyborem automatu): { sim, T }
function przewidzStraty() {
  const tyg = _autoTyg || tygodnieZapisane(), sig = podpisZapasow(tyg);
  if (_stratyCache.sig === sig && _stratyCache.wynik) return _stratyCache.wynik;
  const { zd, T } = zdarzeniaZapasow(tyg, false), wynik = { sim: symulujZapasy(zd, stanLodowki(), T), T };
  _stratyCache = { sig, wynik }; return wynik;
}
// Strata do pokazania przy produkcie na liście zakupów: resztka otwarta w wybranych dniach, która zepsuje się, zanim plan ją zużyje.
function stratyDla(prod, wyb) {
  const dzis = isoDzis(), l = przewidzStraty().sim.straty.filter(x => x.prod === prod && x.kosztPaczek >= 0.3 && (x.u === 'szt.' ? x.q >= 0.5 : x.q >= 40) && wyb.has(dodajDni(dzis, x.t0)));
  return l.length ? l.sort((a, b) => b.kosztPaczek - a.kosztPaczek)[0] : null;
}
function kosztCalkowity(tyg) {
  const sv = _autoTyg; _autoTyg = tyg;
  try { const { zd, T } = zdarzeniaZapasow(tyg, false); return symulujZapasy(zd, stanLodowki(), T); } finally { _autoTyg = sv; }
}
const wynikZW = k => k.koszt + 0.5 * k.paczki;      // ocena planu: straty + liczba kupowanych opakowań (każde opakowanie to koszt i wizyta w sklepie)
const klonTygodni = tyg => tyg.map(t => ({ start: t.start, dni: JSON.parse(JSON.stringify(t.dni)), zuz: t.zuz }));
// Wstawia danie w posiłek na kopii tygodnia tak, jak robi to „Zmień danie” (białko na kcal jak poprzednie danie).
function ustawNaKlonie(t, d, slot, id, c) {
  const day = t.dni[d], stary = oblicz({ start: t.start, dni: t.dni }, c).garnki.find(g => g.d === d && g.slot === slot);
  if (osobaSlotu(slot)) { day.dla = day.dla || {}; day.dla[osobaSlotu(slot)] = day.dla[osobaSlotu(slot)] || {}; day.dla[osobaSlotu(slot)][bazaSlotu(slot)] = id; }
  else if (slot === 'm13') day.m13.wsp = id; else if (slot === 'm13ona') day.m13.ona = id; else if (slot === 'm13on') day.m13.on = id; else day[slot] = id;
  if (stary && id !== stary.dish.id) { day.ratio = day.ratio || {}; day.ratio[slot] = stary.P / stary.K; if (day.bial) { day.bial = Object.assign({}, day.bial); delete day.bial[slot]; } }
}
// „Brak w sklepie → pomiń”: wartość „-” w zamiennikach posiłku usuwa składnik z przepisu, listy zakupów i lodówki (day.zam[slot][produkt] = '-'); '' = wróć do oryginału.
const BRAK_SKL = '-';
// „Zamień na frytki”: danie z ziemniakami ma w danych drugi wariant (d.frytki). Wybór siedzi przy posiłku: day.fr[slot] = id dania,
// więc po zmianie dania nie przechodzi na następne. rysId = osobny rysunek (bez zdjęcia z puree czy gotowanymi ziemniakami).
const wariantFrytki = d => Object.assign({}, d, d.frytki, { frytki: d.frytki, zFrytkami: true, rysId: d.id + '#fr', _tw: undefined, _szuk: undefined });
const saFrytki = (day, slot, dish) => !!(dish && dish.frytki && day && day.fr && day.fr[slot] === dish.id);
function zamienione(dish, day, slot, auto) {
  if (!dish) return dish;
  if (saFrytki(day, slot, dish)) dish = wariantFrytki(dish);
  const gl = zamiennik[dish.id] || {}, ml = (day && day.zam && day.zam[slot]) || {}, m = {}, au = {};
  for (const k of new Set([...Object.keys(gl), ...Object.keys(ml)])) { const v = k in ml ? ml[k] : gl[k]; if (v) m[k] = v; }       // wartość '' w posiłku = wróć do oryginału
  if (auto) for (const [p, a] of Object.entries(auto)) if (!(p in gl) && !(p in ml) && dish.skladniki.some(i => i.produkt === p)) { m[p] = a.p; au[p] = a; }    // automat tylko tam, gdzie nic nie wybrano ręcznie
  const fx = (day && day.fix && day.fix[slot]) || null;       // fx[ref składnika] = stała ilość w tym posiłku (dopasowanie do opakowania)
  if (!Object.keys(m).length && !fx) return dish;
  const T = tabelaOdzywcza(), k = Object.assign({}, dish);
  delete k._tw; delete k._szuk;   // tekst do wykluczeń i szukania liczę od nowa: skład się zmienia
  k.skladniki = dish.skladniki.map(i => {
    const nowy = m[i.produkt]; if (nowy === BRAK_SKL) return null;
    if (!nowy && fx && i.ref && fx[i.ref] != null && i.ilosc) return Object.assign({}, i, { fixQ: fx[i.ref] });
    if (!nowy || i.jednostka !== 'g' || !(i.kcal > 0)) return i;
    const t = T[nowy + '|g']; if (!t || !t[0]) return i;
    const alt = au[i.produkt] ? (alternatywy(i) || []).find(x => x.p === nowy) : null;
    const ilosc = alt ? Math.max(5, Math.round(i.ilosc * alt.ratio)) : (klasaZam(i.produkt) === POM_SOS ? i.ilosc : Math.max(5, Math.round(i.kcal / t[0] / 5) * 5)), info = DB.produkty.get(nowy);
    return Object.assign({}, i, { produkt: nowy, nazwa: nowy, ilosc, kcal: ilosc * t[0], bialko: ilosc * t[1], kategoria: info ? info.kat : i.kategoria, zam: Object.assign({ z: i.produkt, ilosc: i.ilosc, bialko: i.bialko || 0 }, au[i.produkt] ? { auto: au[i.produkt].powod } : {}) });
  }).filter(Boolean);
  k.pominiete = dish.skladniki.filter(i => m[i.produkt] === BRAK_SKL).map(i => i.produkt);
  k.razem = Object.assign({}, dish.razem, { kcal: dish.razem.kcal + sum(k.skladniki, i => i.kcal || 0) - sum(dish.skladniki, i => i.kcal || 0), bialko: dish.razem.bialko + sum(k.skladniki, i => i.bialko || 0) - sum(dish.skladniki, i => i.bialko || 0) });
  return k;
}
const wykluczProdukt = (p, prod) => (wyklucz[p] || []).some(w => znorm(w.replace(/^g:/, '')).length >= 2 && wzorWykl(w).test(znorm(prod)));
function kandydatyZamiany(g, i, ktoJeszcze = []) {
  const baza = i.zam ? i.zam.z : i.produkt, kl = klasaZam(baza), T = tabelaOdzywcza(), kto = [...new Set(g.porcje.map(q => q.p).concat(ktoJeszcze))];
  const ilosc0 = i.zam ? i.zam.ilosc : i.ilosc, b0 = i.zam ? i.zam.bialko : (i.bialko || 0), out = [];
  if (!kl) return out;
  for (const [prod] of DB.produkty) {
    if (prod === baza || klasaZam(prod) !== kl) continue;
    if (kl !== POM_SOS && !(FORMY[baza] && FORMY[prod])) continue;      // zamiennik tylko wtedy, gdy umiem poprawić nazwy w krokach
    const t = T[prod + '|g']; if (!t || !t[0] || (kl !== POM_SOS && /puszk|konserw|suszon|rosolow|cwiartk|skrzydl|udk/i.test(znorm(prod)))) continue;
    if (kto.some(pp => wykluczProdukt(pp, prod))) continue;
    const il = kl === POM_SOS ? Math.round(ilosc0) : Math.max(5, Math.round(i.kcal / t[0] / 5) * 5); if (il > ilosc0 * 3 || il < ilosc0 / 4) continue;
    out.push({ prod, ilosc: il, db: il * t[1] - b0 });
  }
  return out.sort((a, b) => Math.abs(a.db) - Math.abs(b.db) || a.prod.localeCompare(b.prod, 'pl')).slice(0, 8);
}
let zamCtx = null;
function oknoZamiany(g, prod, zawsze) {
  const i = g.dish.skladniki.find(x => (x.zam ? x.zam.z : x.produkt) === prod); if (!i) return;
  const kand = kandydatyZamiany(g, i), sk = skala(g, i), znak = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v * sk * 10) / 10).toString().replace('.', ',');
  zamCtx = { g, prod, kand, zawsze: !!zawsze };
  const ilosc0 = (i.zam ? i.zam.ilosc : i.ilosc) * sk;
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Zamień: ${esc(prod)}</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
    <p class="mute">W przepisie jest ${fqS({ jednostka: 'g' }, ilosc0)}${i.zam ? ` (teraz: <b>${esc(i.produkt)}</b>)` : ''}. Zamiennik ma te same kalorie, a białko w daniu się zmienia. Przeliczą się przepis, lista zakupów i lodówka.</p>
    <div class="seg" id="zam-zakres" role="group" aria-label="Zakres zamiany"><button data-zam-zakres="raz" class="${zamCtx.zawsze ? '' : 'akt'}">Tylko ten posiłek</button><button data-zam-zakres="zawsze" class="${zamCtx.zawsze ? 'akt' : ''}">Zawsze w tym daniu</button></div>
    ${i.zam ? `<div class="wiersz"><button class="wybor" data-zam-wybierz="-1"><span class="tx"><b>Wróć do oryginału: ${esc(prod)}</b><span class="mute">${fqS({ jednostka: 'g' }, ilosc0)}</span></span></button></div>` : ''}
    ${kand.length ? kand.map((k, n) => `<div class="wiersz"><button class="wybor" data-zam-wybierz="${n}"><span class="tx"><b>${esc(k.prod)}</b><span class="mute">${fqS({ jednostka: 'g' }, k.ilosc * sk)} · białko w daniu ${znak(k.db)} g</span></span></button></div>`).join('') : '<p class="pusty">Nie mam sensownego zamiennika dla tego składnika (albo wszystkie zawierają coś wykluczonego).</p>'}`;
  $('#modal').hidden = false;
}
function zastosujZamiane(n) {
  const c = zamCtx; if (!c) return; const { g, prod } = c, day = plan.dni[g.d];
  if (dniGarnka(g).some(dd => zuzyte[kluczZ(dd, g.slot)])) { pokazToast('Najpierw odznacz „zjedzone” przy tym posiłku.'); return; }
  const nowy = n >= 0 ? c.kand[n].prod : null, sn = snapStanu();
  day.zam = day.zam || {}; day.zam[g.slot] = day.zam[g.slot] || {};
  if (c.zawsze) {
    zamiennik[g.dish.id] = zamiennik[g.dish.id] || {};
    if (nowy) zamiennik[g.dish.id][prod] = nowy; else delete zamiennik[g.dish.id][prod];
    if (!Object.keys(zamiennik[g.dish.id]).length) delete zamiennik[g.dish.id];
    delete day.zam[g.slot][prod]; LS.set('zamiennik', zamiennik);
    Z([[['zamiennik', g.dish.id, prod], nowy || undefined], [['dni', g.d, 'zam', g.slot, prod], undefined]]);
  } else {
    if (nowy) day.zam[g.slot][prod] = nowy; else day.zam[g.slot][prod] = '';        // '' = ten posiłek wraca do oryginału (nawet gdy jest zamiana „zawsze”)
    Z([[['dni', g.d, 'zam', g.slot, prod], day.zam[g.slot][prod]]]);
  }
  LS.set('plan', plan); zamCtx = null; rysuj();   // okna nie chowam: ukrycie i otwarcie w tej samej chwili rozjeżdżało „wstecz”
  const g2 = oblicz(plan, cele()).garnki.find(x => x.d === g.d && x.slot === g.slot); if (g2) pokazPrzepis(g2, false); else $('#modal').hidden = true;
  toastCofnij(nowy ? `Zamieniono: ${prod} → ${nowy}` : `Przywrócono: ${prod}`, sn);
}
// Koktajl z owocami mrożonymi: każde z Was może w tym posiłku z nich zrezygnować (lista zakupów i lodówka biorą wtedy mniej).
function owoceWybor(g) {
  if (!maOwoce(g.dish)) return '';
  const kto = OS.filter(p => g.porcje.some(q => q.p === p)), bz = g.bezOw || [];
  const uw = !bz.length ? '' : g.owF === 0 ? 'Bez owoców mrożonych.' : `${bz.map(p => ETY[p]).join(' i ')} bez owoców: odlejcie tę porcję przed dodaniem owoców i zblendujcie osobno.`;
  const przyc = (p, bez) => { const akt = bz.includes(p) === bez; return `<button type="button" class="${akt ? 'akt' : ''}" ${akt ? '' : `data-bezow="${g.d}:${g.slot}:${p}"`} aria-pressed="${akt}" aria-label="${ETY[p]}: ${bez ? 'bez owoców mrożonych' : 'z owocami mrożonymi'}">${bez ? 'Bez' : 'Z owocami'}</button>`; };
  return `<div class="bez-ow">${kto.map(p => `<div class="ow-w"><b class="${p}">${ETY[p]}</b><div class="seg mini" role="group">${przyc(p, false)}${przyc(p, true)}</div></div>`).join('')}${uw ? `<p class="mute">${uw}</p>` : ''}</div>`;
}
function przelaczOwoce(d, slot, p) {
  const day = plan.dni[d]; day.bezOw = day.bezOw || {}; day.bezOw[slot] = day.bezOw[slot] || {};
  const on = !day.bezOw[slot][p]; if (on) day.bezOw[slot][p] = true; else delete day.bezOw[slot][p];
  LS.set('plan', plan); Z([[['dni', d, 'bezOw', slot, p], on ? true : undefined]]);
}
function frytkiWybor(g) {
  if (!g.dish.frytki) return '';
  return `<button type="button" class="btn szeroki frytki-przel" data-frytki="${g.d}:${g.slot}" style="margin-top:12px">${g.dish.zFrytkami ? 'Wróć do ziemniaków' : 'Zamień na frytki'}</button>`;
}
function przelaczFrytki(g) {
  if (dniGarnka(g).some(dd => zuzyte[kluczZ(dd, g.slot)])) { pokazToast('Najpierw odznacz „zjedzone” przy tym posiłku.'); return false; }
  const day = plan.dni[g.d], on = !g.dish.zFrytkami; day.fr = day.fr || {};
  if (on) day.fr[g.slot] = g.dish.id; else delete day.fr[g.slot];
  LS.set('plan', plan); Z([[['dni', g.d, 'fr', g.slot], on ? g.dish.id : undefined]]);
  return true;
}
// Danie „na 2 dni” wybrane na jeden dzień: wyrzuca zdania o przełożeniu połowy do pojemnika na jutro (kroki i uwaga).
const naJedenDzien = g => !!(g && g.dish && g.dish.typ === 'obiad_2dni' && Array.isArray(g.porcje) && g.porcje.length && dniGarnka(g).length === 1);
const bezJutra = t => String(t).split(/(?<=[.!?])\s+/).filter(z => !(/jutro/i.test(z) && /(pojemnik|przełóż|przełóż)/i.test(z))).join(' ').trim();
const IK_ZAM = '<svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h13l-3-3m6 11H7l3 3"/></svg>';
function pokazPrzepis(g, spont) {
  const dish = g.dish; window._przepisG = g;
  const innyTydz = !!(g.start && g.start !== plan.start);   // przepis z następnego tygodnia: bez przycisków, które zmieniłyby ten sam dzień w bieżącym
  spontG = spont ? g : null; spontWroc = !!spont;
  let wiersze = '', grupa = null;
  for (const i of dish.skladniki) {
    if (i.ilosc && skala(g, i) === 0) continue;
    if (i.grupa && i.grupa !== grupa) { grupa = i.grupa; wiersze += `<tr class="grupa"><td colspan="2">${esc(grupa)}</td></tr>`; }
    const zamBaza = i.zam ? i.zam.z : i.produkt, zamMozna = !innyTydz && !spont && g.slot !== 'spont' && i.jednostka === 'g' && i.kcal > 0 && !!klasaZam(zamBaza);
    wiersze += `<tr><td><div class="skl-n"><span>${esc(i.nazwa)}${i.worek ? `<br><span class="mute">${g.nF || 1} ${mn(g.nF || 1, 'woreczek', 'woreczki', 'woreczków')} po ${i.ilosc} g</span>` : ''}${i.zam ? `<br><span class="mute">zamiast: ${esc(i.zam.z)}</span>` : ''}${i.fixQ != null && !stala(i) ? '<br><span class="mute">dopasowane do opakowania</span>' : ''}${i.uwaga ? `<br><span class="mute">${esc(i.uwaga)}</span>` : ''}${stala(i) ? '<br><span class="mute">woreczek z zamrażarki</span>' : ''}</span>${zamMozna ? `<button class="zam-link" data-zam="${esc(zamBaza)}" aria-label="${i.zam ? 'Zmień zamiennik' : 'Zamień'}: ${esc(i.nazwa)}" title="${i.zam ? 'Zmień zamiennik' : 'Zamień'}">${IK_ZAM}</button>` : ''}</div></td><td>${i.ilosc ? fqS(i, i.ilosc * skala(g, i)) : ''}${i.orig && i.orig.jednostka === 'pusz.' ? `<br><span class="mute">≈ ${(n => ulamek(n) + ' ' + (i.orig.jednostka === 'pusz.' ? (n === 1 ? 'puszka' : n < 5 ? 'puszki' : 'puszek') : n === 1 ? (i.orig.jednostka === 'łyż.' ? 'łyżka' : 'łyżeczka') : (i.orig.jednostka === 'łyż.' ? 'łyżki' : 'łyżeczki')))(Math.max(0.5, Math.round(i.ilosc * skala(g, i) / (i.orig.jednostka === 'pusz.' && pakProd(i.produkt) ? pakProd(i.produkt).r : i.orig.g) * 2) / 2))}</span>` : ''}${i.gSzt && i.ilosc ? (i.ilosc * skala(g, i) > 30 ? `<br><span class="mute">≈ ${Math.round(i.ilosc * skala(g, i))} szt. (${Math.ceil(i.ilosc * skala(g, i) * i.gSzt / 250)} opak. po 250 g)</span>` : `<br><span class="mute">≈ ${Math.max(5, Math.round(i.ilosc * skala(g, i) * i.gSzt / 5) * 5)} g</span>`) : ''}</td></tr>`;
  }
  // przyprawy i dodatki: osobne wiersze tabeli, z ilością albo „do smaku”
  const spr = przyprawyWiersze(dish, g);
  if (spr.length) wiersze += `<tr class="grupa"><td colspan="2">PRZYPRAWY I DODATKI</td></tr>` + spr.map(x => `<tr><td>${esc(x.nazwa)}${x.nota ? `<br><span class="mute">${esc(x.nota)}</span>` : ''}</td><td>${x.ilosc ? esc(x.ilosc) : '<span class="mute">do smaku</span>'}</td></tr>`).join('');
  if (g.dodatek) wiersze += `<tr class="grupa"><td colspan="2">DODATEK BIAŁKOWY — OBOK DANIA</td></tr><tr><td>skyr naturalny<br><span class="mute">wyrównuje białko po zamianie dania; dzielicie jak danie</span></td><td>${fq(g.dodatek.g, 'g')}</td></tr>`;
  const pod = podzialPorcji(g);
  const osobyP = OS.map(p => g.porcje.find(x => x.p === p)).filter(Boolean), domP = g.gosc ? g.s / skalaGarnka(g) : 1;
  const blokiP = osobyP.map(q => { const ds = g.dosypka && q.p === 'on' ? g.dosypka : null; return `<div class="porcja ${q.p}"><i>${ETY[q.p]}</i><span class="po-kcal"><b>${r0(q.kcal + (ds ? ds.kcal : 0))}</b> kcal</span><small>${r0(q.b + (ds ? ds.b : 0))} g białka</small>${osobyP.length > 1 && q.udzial ? `<small>${r0(q.udzial * domP * 100)}% całości</small>` : ''}</div>`; }).join('');
  // kroki w tej samej postaci co w trybie gotowania (przeliczone na Wasze porcje)
  const krokiP = (dish.kroki || []).map(k => { const t = krokPrzeliczony(g, k); return naJedenDzien(g) ? bezJutra(t) : t; }).filter(Boolean);
  const zakl = krokiP.length && window._przTab && window._przTab.id === dish.id ? window._przTab.tab : 'skl';
  const nudge = innyTydz || spont || bazaSlotu(g.slot) === 'ob' ? '' : `<div class="rzad" style="margin-top:12px"><button class="btn maly" data-nudge="${g.d}:${g.slot}:-1">− białka w daniu</button><button class="btn maly" data-nudge="${g.d}:${g.slot}:1">+ białka w daniu</button></div><p class="mute">Zmienia proporcje składników przy tych samych kcal. Przeliczy się makro, lista zakupów i lodówka.</p>`;
  const k = kosztDania(g), bezCeny = k ? k.raz - k.zn : 0;
  const koszt = !k ? '' : k.zn * 2 < k.raz ? `<p class="prz-koszt"><span>Koszt: za mało cen (znam ${k.zn} z ${k.raz}).</span></p>`
    : `<p class="prz-koszt"><b>Koszt: ok. ${Math.round(k.zl)}&nbsp;zł</b>${bezCeny ? ` <span>bez ${bezCeny} ${mn(bezCeny, 'produktu', 'produktów', 'produktów')} bez ceny</span>` : ''}</p>`;
  const dni = new Set(g.porcje.map(q => q.d)).size;
  $('#modal-box').innerHTML = `<div class="okno-gora przepis-x"><b class="px-tytul" aria-hidden="true">${nazwaDania(dish, g)}</b><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
    <div class="przepis-foto">${Obr.kadr(dish)}</div>
    <div class="przepis-tytul"><h2>${nazwaDania(dish, g)}</h2>${dish.czas ? `<p class="przepis-czas"><svg class="ik" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z"/></svg> ${esc(dish.czas)}</p>` : ''}${dish.wieczorem && dish.wieczorem.length ? '<p class="wiecz-uwaga"><b>Część kroków robicie dzień wcześniej wieczorem</b></p>' : ''}</div>
    ${osobyP.length > 1 ? `<p class="garnek-et">${dni > 1 ? `Jedno gotowanie na ${dni} dni · porcja na dzień` : 'Jedno przygotowanie, dwie porcje'}</p>` : ''}
    <div class="porcje n${osobyP.length}">${blokiP}</div>
    ${notaPominietych(g)}${notaPrepu(g)}
    ${innyTydz || spont || g.d == null || g.slot === 'spont' ? '' : frytkiWybor(g)}
    ${(() => { const zl = dish.skladniki.filter(i => i.zam); return zl.length ? `<div class="uwaga zam-uwaga"><b>Zamienione składniki</b><br>${zl.map(i => `${esc(i.zam.z)} → <b>${esc(i.produkt)}</b>${i.zam.auto ? ` (${esc(i.zam.auto)})` : ''}`).join(', ')}. Gramatury w tabeli i w krokach są już przeliczone; w krokach czytaj nowy składnik.</div>` : ''; })()}
    ${krokiP.length ? `<div class="seg prz-seg" role="tablist">${[['skl', 'Składniki'], ['kroki', `Kroki (${krokiP.length})`]].map(([id, et]) => `<button role="tab" data-prz="${id}" aria-selected="${zakl === id}" class="${zakl === id ? 'akt' : ''}">${et}</button>`).join('')}</div>` : ''}
    <div data-prz-panel="skl" ${zakl === 'skl' ? '' : 'hidden'}><h3>Składniki — ${opisGarnka(g)}</h3>${koszt}
    <table class="skl">${wiersze}</table>
    ${innyTydz || spont || g.d == null || g.slot === 'spont' ? '' : owoceWybor(g)}
    ${dish.sprzet ? `<p class="mute">Sprzęt: ${esc(dish.sprzet)}</p>` : ''}
    ${(dish.warianty || []).length ? `<h3>Glazura — wybierz jedną</h3>${dish.warianty.map(v => `<p><b>${esc(v.nazwa)}</b>: ${esc(v.sklad)}</p>`).join('')}` : ''}
    </div>
    ${krokiP.length ? `<div data-prz-panel="kroki" ${zakl === 'kroki' ? '' : 'hidden'}><ol class="prz-kroki">${krokiP.map(t => `<li>${/^WIECZOREM/i.test(t) ? '<em>Wieczór wcześniej</em>' : ''}${podswietl(t.replace(/^WIECZOREM:\s*/i, '').replace(/^./, c => c.toUpperCase()))}</li>`).join('')}</ol></div>` : ''}
    ${dish.odgrzewanie && !naJedenDzien(g) ? `<p><b>Drugi dzień:</b> ${esc(dish.odgrzewanie)}</p>` : ''}
    ${(u => u ? `<div class="uwaga">${esc(u)}</div>` : '')(dish.uwaga && naJedenDzien(g) ? bezJutra(dish.uwaga) : dish.uwaga)}
    <h3>Kto ile bierze</h3><div class="podzial">${pod}</div>${wazenie(g)}
    ${sezonChipy(g.dish)}${wskazPrepuPrzepis(g)}
    ${spont ? `<button class="btn glowny szeroki" data-spont-gotuj="1" style="margin-top:14px">Ugotowaliśmy — zdejmij z lodówki</button>` : ''}
    ${ocenaZwin(dish.id, OS, 'Oceń danie')}
    <details class="prz-zwin prz-dost"><summary>Dostosuj przepis</summary>${nudge}<div class="przepis-gora"><div class="oceny">${przyciskiOceny(dish.id)}</div></div></details>
    ${dish.kroki && dish.kroki.length ? `<div class="przepis-dol"><button class="btn glowny szeroki" data-gotuj="1">Gotuj krok po kroku</button></div>` : ''}`;
  $('#modal').hidden = false;
  przepisPasek();
}
// Po przewinięciu przepisu u góry zostaje jeden wiersz z tytułem i krzyżykiem (na pełnym tle, więc nic nie zasłania ilości).
function przepisPasek() {
  const box = $('#modal-box'), x = box.querySelector('.przepis-x'); if (!x) return;
  x.classList.toggle('pelny', box.scrollTop > 190);
}
$('#modal-box') && $('#modal-box').addEventListener('scroll', przepisPasek, { passive: true });
function przepisZakladka(id) {
  const box = $('#modal-box'), seg = box.querySelector('.prz-seg'); if (!seg) return;
  window._przTab = { id: window._przepisG.dish.id, tab: id };
  seg.querySelectorAll('button').forEach(b => { const on = b.dataset.prz === id; b.classList.toggle('akt', on); b.setAttribute('aria-selected', on); });
  box.querySelectorAll('[data-prz-panel]').forEach(p => { p.hidden = p.dataset.przPanel !== id; });
  const cel = box.querySelector(`[data-prz-panel="${id}"]`).offsetTop - seg.offsetHeight - 64;   // przy przyklejonym przełączniku: nowa zakładka od początku
  if (box.scrollTop > cel) box.scrollTop = cel;
}

// ---------- ceny i sklepy (baza z pliku data/ceny.json, przygotowywana z paragonów) ----------
const liczbaZ = t => parseFloat(String(t).replace(/\s/g, '').replace(',', '.'));
const zl = v => (Math.round(v * 100) / 100).toFixed(2).replace('.', ',') + ' zł';
const G_SZT = { banan: 150, 'jabłko': 180, papryka: 200, 'ogórek świeży': 200, cebula: 100, marchew: 90, cukinia: 300, awokado: 200, por: 200, 'pomidorki koktajlowe': 15, 'pietruszka (korzeń)': 80, 'rzodkiewka (pęczek)': 10 };
const NIE_JEDZENIE = /(torba|\bmata\b|pod miski|miski|kubek|szczotk|gabka|zabawk|swieczk|baterie|bateria|cola|pepsi|fanta|sprite|napoj|energy|red bull|monster|black napoj|piwo|\bipa\b|wino|whisk|wodka|vodka|likier|jameson|\bgin\b|\brum\b|lomza|kaucj|torba|reklamow|papier toal|recznik|worki?\b|mydl|plyn|detergent|proszek|tabletk|pielucha|zmywar|baton|chips|lody\b|ciastka|wafle|zelki|cukierk|guma do zucia|papieros|gazeta|bilet|doladowanie)/;
const ALIASY = [
  ['jaja', /^jaj(a|ka)\b|^jaja/], ['mleko 2%', /^mleko(?! kokos| owsiane)/], ['jogurt naturalny', /jogurt nat|^jogurt$/], ['skyr naturalny', /skyr/], ['masło orzechowe', /maslo orzech/], ['masło', /^maslo/],
  ['pistacje', /pistacj/], ['wiórki kokosowe', /wiorki kokos|kokos.*wiorki/], ['mleko kokosowe (puszka)', /mleko kokos|mleczko kokos/], ['daktyle', /daktyl/], ['kawa rozpuszczalna', /kawa rozpuszcz|kawa instant|nescafe/], ['gorzka czekolada', /czekolad/],
  ['ser topiony', /ser topion|serek topion/], ['serek wiejski', /serek wiejski|twarog wiejski/], ['twaróg półtłusty', /twarog/], ['feta', /\bfeta\b|ser salatk/], ['parmezan', /parmezan|grana padano|pecorino/],
  ['ser żółty', /ser (zolty|gouda|edam|tylz|cheddar|ementaler)|^gouda|^edam|plastry ser|ser w plastrach/], ['śmietana 12%', /^smietana(?!nk)|smietana \d+/],
  ['ćwiartki z kurczaka', /cwiartk|udka|podudzi|porcja rosolowa|rosolow/], ['wieprzowina mielona', /mielon.*(wieprz|indyk)|(wieprz|indyk).*mielon|mielone? z lopatki|lopatka.*mielon|mielon.*lopatk/], ['kurczak', /piers.*kurcz|filet.*kurcz|kurczak.*(piers|filet)|^kurczak\b|^kurcz\w* |filet.*indyk|piers.*indyk|^indyk\b/],
  ['wołowina mielona', /mielon.*wolow|wolow.*mielon/], ['wołowina', /^wolowina\b(?! mielon)|^prega|wolow.*(gulasz|prega|lopatk)/], ['polędwiczka wieprzowa', /poledwi/],
  ['szynka w plastrach', /\bszynk/], ['kiełbasa biała', /kielbasa bial/], ['łosoś wędzony', /losos wedz|losos.*wedz/], ['łosoś', /^losos|filet.*losos/], ['dorsz', /dorsz/],
  ['tuńczyk w sosie własnym', /tunczyk/], ['ryż', /^ryz\b/], ['kasza gryczana', /kasza gryczan/], ['kasza jaglana', /jaglan|kasza jagl/], ['kasza manna', /\bmanna\b/], ['kasza bulgur', /bulgur/], ['kuskus', /kuskus|couscous/],
  ['makaron ryżowy', /makaron ryzow/], ['makaron pszenny', /makaron|spaghetti|penne|fusilli|rurki|wstazki/], ['płaty lasagne', /lasagne|lazanki/], ['gnocchi', /gnocchi|kopytka/],
  ['płatki owsiane', /platki owsiane/], ['granola', /granola|musli/], ['miód', /^miod\b/], ['oliwa / olej', /^oliw|^olej(?! sezam)|olej rzepak/], ['passata', /passata/], ['koncentrat pomidorowy', /koncentrat pomidor/],
  ['pomidory krojone (puszka)', /pomidory krojone|pomidory w puszce|pomidory (w )?sosie wlasnym/], ['ketchup', /ketchup/], ['musztarda', /musztard/], ['dżem', /dzem|konfitur/], ['sos sojowy', /sos sojowy/],
  ['kukurydza konserwowa', /^kukurydza\b|kukurydza (konserw|z puszki|w puszce|slodka)/], ['ciecierzyca z puszki (odsączona)', /ciecierzyc/], ['fasola czerwona z puszki (odsączona)', /fasol/], ['soczewica czerwona', /soczewic/], ['ogórek kiszony', /korniszon|ogorki kiszon|ogorek kiszon/],
  ['ogórek świeży', /ogork|ogorek/], ['cebula', /^cebul(?!k|a prazon)/], ['papryka', /^papryk(?!a mielon|a wedzon)/], ['pomidorki koktajlowe', /koktajl|cherry|^pomidor(?!y krojon|y w |y suszon|y pelati)/],
  ['marchew', /marchew/], ['ziemniaki', /ziemniak/], ['bataty', /batat/], ['por', /^por\b/], ['seler korzeniowy', /^seler/], ['natka pietruszki', /natk/], ['koperek', /koper/], ['szczypiorek', /szczypior/], ['imbir', /imbir/], ['papryczka chili', /^papryczk|^chili/], ['cytryna', /^cytryn/], ['limonka', /^limonk/], ['pietruszka (korzeń)', /pietruszk/], ['brokuł mrożony', /brokul/], ['kalafior mrożony', /kalafior/], ['cukinia', /cukini/],
  ['szpinak mrożony', /szpinak/], ['pieczarki', /pieczark/], ['awokado', /awokad/], ['banan', /banan/], ['jabłko', /jablk/], ['dynia piżmowa', /^dyni/], ['rzodkiewka (pęczek)', /rzodkiew/],
  ['tortilla pełnoziarnista', /tortill/], ['chleb żytni', /chleb|pieczywo (zytnie|razowe)/], ['bułka pełnoziarnista', /^bulk/], ['pieczywo chrupkie', /chrupk/], ['paluszki rybne', /paluszki rybne/],
  ['owoce mrożone', /maliny|truskawk|jagod|owoce mrozon|mrozone owoce|mieszanka owocow mrozon|^mango|tropikaln/], ['ananas z puszki (mała 230 g)', /ananas/],
  ['orzechy włoskie', /orzechy wloskie|orzech wloski/], ['orzeszki ziemne', /orzeszki/], ['sezam', /^sezam/], ['chia', /^chia|nasiona chia/], ['pesto bazyliowe', /pesto/], ['chrzan', /chrzan/], ['mąka pszenna', /make pszenna|^maka\b/],
  ['kakao gorzkie', /kakao/], ['skrobia ziemniaczana', /skrobia/], ['odżywka białkowa', /odzywka|\bwpc\b|protein/]
];
const nPar = raw => znorm(raw).replace(/[^a-z0-9% ]/g, ' ').replace(/\s+/g, ' ').trim();
const kluczPar = raw => nPar(raw).replace(/\b\d+[a-z%]*\b/g, ' ').replace(/\s+/g, ' ').trim();
function dopasujProdukt(raw) {
  const n = nPar(raw), k = kluczPar(raw);
  if (mapaPar[k] !== undefined) return mapaPar[k] === '' ? { pomin: true, powod: 'pomijasz tę pozycję' } : { produkt: mapaPar[k], pew: 1, zapamietane: true };
  if (NIE_JEDZENIE.test(n)) return { pomin: true, powod: 'napój, alkohol lub nie jedzenie' };
  for (const [prod, re] of ALIASY) if (re.test(n)) return { produkt: prod, pew: 1 };
  // przybliżenie (tylko podpowiedź do sprawdzenia): pierwsze słowo nazwy z paragonu zaczyna się tak jak słowo nazwy znanego produktu
  const pierwsze = (n.split(' ').filter(w => w.length >= 4)[0] || ''); let naj = null, ns = 0;
  if (pierwsze) for (const prod of DB.produkty.keys()) { const tok = znorm(prod).split(/[^a-z0-9]+/).filter(w => w.length >= 4); if (tok.some(t => pierwsze.startsWith(t.slice(0, 5)) && Math.abs(pierwsze.length - t.length) <= 3)) { const sc = 1 / tok.length; if (sc > ns) { ns = sc; naj = prod; } } }
  return naj ? { produkt: naj, pew: 0.5 } : { produkt: null, pew: 0 };
}
const cenaX = x => x.cb;   // porównania liczą ceny półkowe; promocje są osobno
const cenaJedn = (prod, sklep) => { const e = ceny[prod] && ceny[prod][sklep]; return e && (Date.now() - new Date(e.t)) / 864e5 <= 180 ? e : null; };
const jednCeny = u => u === 'g' ? 'kg' : u === 'ml' ? 'l' : 'szt.';
// koszt zakupu q (g/ml/szt.) w danym sklepie albo w najtańszym znanym
function kosztProduktu(prod, q, u, sklep) {
  const e = ceny[prod]; if (!e) return null;
  let naj = null;
  for (const [sk, x] of Object.entries(e)) {
    if (sklep && sk !== sklep) continue; if (!cenaJedn(prod, sk)) continue;
    let qq = q;
    if (x.u === 'g' && u === 'szt.') qq = q * (G_SZT[prod] || 120);          // cena za kg, ilość w sztukach
    else if (x.u === 'szt.' && u === 'g') qq = q / (G_SZT[prod] || 120);     // cena za sztukę, ilość w gramach
    const kw = cenaX(x) * ((x.u === 'g' || x.u === 'ml') ? qq / 1000 : qq);
    if (!naj || kw < naj.zl) naj = { zl: kw, sklep: sk };
  }
  return naj;
}
const sklepyZnane = () => [...new Set(Object.values(ceny).flatMap(e => Object.keys(e)))].sort();

// ---------- szybkie akcje: najważniejsze funkcje zawsze pod ręką (nie tylko w „Więcej”) ----------
const AKCJE = {
  skan: ['Skanuj kod', 'M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M8 8v8M12 8v8M16 8v8'],
  prep: ['Meal prep', 'M5 11h14v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM4 8h16M9 5h6'],
  spont: ['Co ugotować', 'M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3z'],
  waga: ['Zważ się', 'M3 6h18v12H3zM8.5 11a4 4 0 0 1 7 0M12 14l2-2.5'],
  wykl: ['Czego nie jecie', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 6l12 12'],
  dodaj: ['Dodaj ręcznie', 'M12 5v14M5 12h14'],
  wyjazd: ['Wyjazd', 'M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM8 7v13M16 7v13'],
  opisz: ['Opisz tydzień', 'M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z'],
  czas: ['Nie mam czasu', 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'],
  swipe: ['Oceny i ranking', 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z'],
  poza: ['Coś spoza planu', 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 2-3 4-3 7h3v11'],
  podsum: ['Podsumowanie tygodnia', 'M5 20V10M12 20V4M19 20v-7'],
  zakupy: ['Zakupy', 'M5 8.5h14l-1.2 11.5H6.2zM9 8.5a3 3 0 0 1 6 0'],
  opcje: ['Więcej opcji', 'M5 12h.01M12 12h.01M19 12h.01']
};
const oknoAkcji = (tytul, lista) => { $('#modal-box').innerHTML = `<div class="okno-gora"><h2>${tytul}</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div><div class="narzedzia">${paskAkcji(lista)}</div>`; $('#modal').hidden = false; };
const paskAkcji = lista => `<div class="szybkie" role="group" aria-label="Szybkie akcje">${lista.map(k => `<button class="szybka" data-szybka="${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${AKCJE[k][1]}"/></svg><span>${AKCJE[k][0]}</span></button>`).join('')}</div>`;
function szybkaAkcja(k) {
  if (k === 'opcje') { oknoAkcji('Więcej opcji', ['czas', 'spont', 'skan', 'waga', 'zakupy']); return; }
  if (k === 'narzedzia') { oknoAkcji('Narzędzia planu', ['opisz', 'wyjazd', 'prep', 'swipe', 'podsum', 'wykl', 'zakupy']); return; }
  if (k === 'opisz') { oknoOpisz(); return; }
  if (k === 'wyjazd') { oknoWyjazd(); return; }
  if (k === 'poza') { oknoPoza(); return; }
  if (k === 'czas') { const dz = isoDzis(), t = tygodnieZapisane().find(x => dz >= x.start && dz <= dodajDni(x.start, 6)); if (!t) { pokazToast('Na dziś nie ma planu'); return; } oknoDopasuj([{ start: t.start, d: Math.round((new Date(dz + 'T12:00:00') - new Date(t.start + 'T12:00:00')) / 864e5), iso: dz, tryby: { szybko: true } }]); return; }
  if (k === 'skan') { skanDlaPoza = null; oknoSkaner(); } else if (k === 'spont') oknoSpont(); else if (k === 'dodaj') oknoDodaj('jeden');
  else { $('#modal').hidden = true; zakladka = { prep: 'prep', waga: 'waga', wykl: 'wykluczone', zakupy: 'zakupy', podsum: 'podsum', swipe: 'swipe' }[k]; rysuj(); window.scrollTo(0, 0); }
}
// ---------- skaner kodów kreskowych (aparat + Open Food Facts) ----------
let skan = null, skanWynik = null;
const kodWazny = k => /^\d{8}$|^\d{12,14}$/.test(k);
function zaladujZxing() {
  return window.ZXing ? Promise.resolve() : new Promise((ok, err) => { const sc = document.createElement('script'); sc.src = 'lib/zxing/index.min.js'; sc.onload = ok; sc.onerror = () => err(new Error('zxing')); document.head.appendChild(sc); });
}
function zatrzymajSkan(wszystko) {
  if (!skan) return;
  clearInterval(skan.loop); skan.loop = null;
  if (skan.reader) { try { skan.reader.reset(); } catch (e) { /* nic */ } skan.reader = null; }
  if (wszystko) { try { skan.stream && skan.stream.getTracks().forEach(t => t.stop()); } catch (e) { /* nic */ } skan = null; }
}
function oknoSkaner(komunikat) {
  zatrzymajSkan();
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Skanuj produkt</h2><button class="btn maly" data-skan-zamknij>Gotowe</button></div>
    <div class="skan-ramka"><video id="skan-video" playsinline muted autoplay></video><div class="skan-celownik"></div></div>
    <p class="mute" id="skan-info">${esc(komunikat || 'Naprowadź kod kreskowy na ramkę. Rozpoznam go sam.')}</p>
    <label class="pole"><span>Albo wpisz numer kodu</span></label><div class="lod-rzad" style="margin-top:-6px"><input id="skan-reczny" type="text" inputmode="numeric" placeholder="np. 5900497011211" autocomplete="off"><button class="btn glowny maly" data-skan-szukaj>Szukaj</button></div>`;
  $('#modal').hidden = false; startSkan();
}
async function startSkan() {
  const info = $('#skan-info'), v = $('#skan-video'), bezRamki = () => { const r = $('#modal-box .skan-ramka'); if (r) r.hidden = true; };
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { bezRamki(); info.textContent = 'Ta przeglądarka nie udostępnia kamery. Wpisz kod ręcznie poniżej.'; return; }
  try {
    skan = skan || { stream: null, ostatni: '', t: 0 };
    if ('BarcodeDetector' in window) {
      if (!skan.stream || !skan.stream.active) skan.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      v.srcObject = skan.stream; await v.play();
      const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
      skan.loop = setInterval(async () => { try { const r = await det.detect(v); if (r && r[0]) znalezionyKod(r[0].rawValue); } catch (e) { /* klatka bez kodu */ } }, 280);
    } else {
      info.textContent = 'Ładuję moduł rozpoznawania kodów…'; await zaladujZxing();
      const hints = new Map(); hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.EAN_13, ZXing.BarcodeFormat.EAN_8, ZXing.BarcodeFormat.UPC_A, ZXing.BarcodeFormat.UPC_E]);
      const reader = new ZXing.BrowserMultiFormatReader(hints); skan.reader = reader;
      Promise.resolve(reader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } }, audio: false }, 'skan-video', (res) => { if (res) znalezionyKod(res.getText()); })).catch(e => { bezRamki(); info.textContent = e && (e.name === 'NotAllowedError' || /denied|permission/i.test(e.message || '')) ? 'Brak zgody na kamerę. Zezwól w ustawieniach przeglądarki albo wpisz kod ręcznie.' : 'Nie udało się uruchomić kamery. Wpisz kod ręcznie poniżej.'; });
      info.textContent = 'Naprowadź kod kreskowy na ramkę. Rozpoznam go sam.';
    }
  } catch (e) {
    bezRamki(); info.textContent = e && e.name === 'NotAllowedError' ? 'Brak zgody na kamerę. Zezwól w ustawieniach przeglądarki albo wpisz kod ręcznie.' : 'Nie udało się uruchomić kamery. Wpisz kod ręcznie poniżej.';
  }
}
function znalezionyKod(kod) {
  if (!kodWazny(kod) || !skan || (kod === skan.ostatni && Date.now() - skan.t < 3000)) return;
  skan.ostatni = kod; skan.t = Date.now();
  try { navigator.vibrate && navigator.vibrate(60); } catch (e) { /* nic */ }
  wynikSkanu(kod);
}
// Rozmiar opakowania z tekstu Open Food Facts („500 g”, „1,5 l”, „6 x 100 g”) w jednostce bazowej (g / ml / szt.).
function rozmiarZTekstu(t) {
  const m = String(t || '').toLowerCase().replace(',', '.').match(/(?:(\d+)\s*[x×]\s*)?(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l|szt)\b/);
  if (!m) return null;
  const n = m[1] ? +m[1] : 1, v = parseFloat(m[2]), j = m[3];
  return j === 'kg' ? { r: v * 1000 * n, u: 'g' } : j === 'g' ? { r: v * n, u: 'g' } : j === 'l' ? { r: v * 1000 * n, u: 'ml' } : j === 'cl' ? { r: v * 10 * n, u: 'ml' } : j === 'ml' ? { r: v * n, u: 'ml' } : { r: v * n, u: 'szt.' };
}
async function szukajOFF(kod) {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 9000);
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${kod}.json?fields=product_name,product_name_pl,generic_name_pl,brands,quantity,product_quantity,product_quantity_unit,nutriments,serving_quantity`, { signal: ctl.signal });
    const j = await r.json();
    if (j.status !== 1 || !j.product) return { brak: true };
    const x = j.product, nazwa = (x.product_name_pl || x.product_name || x.generic_name_pl || '').trim();
    let roz = x.product_quantity ? { r: +x.product_quantity, u: /ml|l/i.test(x.product_quantity_unit || '') ? 'ml' : 'g' } : rozmiarZTekstu(x.quantity);
    return { nazwa, marka: (x.brands || '').split(',')[0].trim(), ilosc: String(x.quantity || '').replace(/\s*[℮e]\s*$/i, '').trim(), roz, na100: makroNa100(x.nutriments), porcja: +x.serving_quantity > 0 ? +x.serving_quantity : null };
  } catch (e) { return { blad: true }; } finally { clearTimeout(tm); }
}
// Skan kodu dla „Coś spoza planu”: z bazy Open Food Facts biorę kalorie i makro na 100 g/ml i przeliczam na zjedzoną ilość.
let skanDlaPoza = null;   // { nazwa } gdy skaner otwarto z okna „Coś spoza planu”
function makroNa100(n) {
  if (!n) return null;
  const v = k => { const x = parseFloat(n[k]); return isFinite(x) && x >= 0 ? x : null; };
  const kj = v('energy_100g'), k = v('energy-kcal_100g') != null ? v('energy-kcal_100g') : kj != null ? kj / 4.184 : null;
  if (k == null) return null;
  return { k, b: v('proteins_100g') || 0, tl: v('fat_100g') || 0, wg: v('carbohydrates_100g') || 0 };
}
const pozaZSkanu = (na100, g) => ({ k: Math.round(na100.k * g / 100), b: pozaR1(na100.b * g / 100), tl: pozaR1(na100.tl * g / 100), wg: pozaR1(na100.wg * g / 100) });
let pozaSkan = null;   // { na100, u, porcja, opak } — wynik skanu w otwartym oknie
function pozaZeSkanu(off, kod) {
  const nazwaPrzed = skanDlaPoza && skanDlaPoza.nazwa; skanDlaPoza = null; zatrzymajSkan(true); oknoPoza();
  const info = $('#poza-info'); if (!info) return;
  const nazwa = off && off.nazwa ? off.nazwa + (off.marka ? ' (' + off.marka + ')' : '') : (nazwaPrzed || '');
  $('#poza-n').value = nazwa; pozaRecz = true; pozaSug = []; $('#poza-sug').innerHTML = '';
  if (!off || !off.na100) {
    info.innerHTML = off && off.blad ? 'Brak połączenia z bazą produktów. Przepiszcie kalorie i makro z opakowania.' : `${off && off.nazwa ? 'Znam produkt, ale w bazie nie ma jego wartości odżywczych' : 'Nie ma kodu ' + esc(kod) + ' w bazie'}. Przepiszcie kalorie i makro z opakowania, a zapamiętam na przyszłość.`;
    return;
  }
  const u = off.roz && off.roz.u === 'ml' ? 'ml' : 'g', opak = off.roz && (off.roz.u === 'g' || off.roz.u === 'ml') && off.roz.r > 0 ? off.roz.r : null;
  pozaSkan = { na100: off.na100, u };
  const start = off.porcja || (opak && opak <= 120 ? opak : 100);   // baton czy jogurt: całość; duży słoik: 100, resztę wybiera się przyciskiem
  const szybkie = [[off.porcja, 'porcja'], [opak, 'całe opakowanie'], [opak && opak > 100 ? opak / 2 : null, 'pół opakowania'], [100, '']].filter(([x], i, a) => x > 0 && a.findIndex(([y]) => y === x) === i);
  info.innerHTML = `Ze skanu: <b>${esc(nazwa)}</b>. Na 100 ${u}: ${r0(off.na100.k)} kcal. Ile zjedzone?
    <span class="poza-skan"><span class="poza-skan-ile"><input id="poza-g" type="text" inputmode="decimal" value="${String(Math.round(start)).replace('.', ',')}" aria-label="Zjedzona ilość"><span>${u}</span></span>${szybkie.map(([x, et]) => `<button class="chip" data-poza-g="${Math.round(x)}">${et ? `${et} (${Math.round(x)} ${u})` : `${Math.round(x)} ${u}`}</button>`).join('')}</span>`;
  pozaPrzeliczSkan();
  const zazn = [...document.querySelectorAll('[data-poza-os]')]; if (zazn.length === 1) zazn[0].checked = true; pozaPrzelicz();
}
function pozaPrzeliczSkan() {
  if (!pozaSkan) return; const g = pozaLiczba(($('#poza-g') || {}).value); if (!(g > 0)) return;
  pozaUstaw(pozaZSkanu(pozaSkan.na100, g)); pozaPrzelicz();
}
async function wynikSkanu(kod) {
  clearInterval(skan && skan.loop); if (skan && skan.reader) { try { skan.reader.reset(); } catch (e) { /* nic */ } skan.reader = null; }
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Szukam produktu…</h2><button class="btn maly" data-skan-zamknij>Gotowe</button></div><p class="pusty" style="padding:40px 0">Kod ${esc(kod)}</p>`;
  const rek = skanDlaPoza ? null : kody[kod], off = rek ? null : await szukajOFF(kod);
  if (!$('#modal') || $('#modal').hidden) return;
  if (skanDlaPoza) { pozaZeSkanu(off, kod); return; }
  let nazwa = '', produkt = '', r = null, u = 'g', kat = 'zapas', stan = '', info = '';
  if (rek) { produkt = rek.p; r = rek.r; u = rek.u; info = 'Znam ten kod — zapamiętany wcześniej.'; stan = 'znany'; }
  else if (off && off.nazwa) {
    nazwa = off.nazwa + (off.marka ? ' (' + off.marka + ')' : ''); stan = 'off';
    const d = dopasujProdukt(off.nazwa), sug = sugerujNowy({ raw: off.nazwa, waga: null, ilosc: 1 });
    if (d && d.produkt && !d.pomin) { produkt = d.produkt; u = (DB.produkty.get(produkt) || {}).u || 'g'; }
    else { produkt = sug.nazwa; kat = sug.kat; u = off.roz ? off.roz.u : sug.u; }
    if (off.roz && (!DB.produkty.has(produkt) || off.roz.u === u || (u === 'g' && off.roz.u === 'ml') || (u === 'ml' && off.roz.u === 'g'))) { r = Math.round(off.roz.r * 10) / 10; if (DB.produkty.has(produkt)) u = off.roz.u === 'szt.' && u !== 'szt.' ? u : off.roz.u; else u = off.roz.u; }
    info = 'Znaleziono w Open Food Facts. Sprawdź nazwę i rozmiar.';
  } else { stan = off && off.blad ? 'blad' : 'brak'; info = stan === 'blad' ? 'Brak połączenia z bazą produktów. Wpisz nazwę i rozmiar ręcznie — zapamiętam kod.' : 'Nie ma tego kodu w bazie Open Food Facts. Wpisz nazwę i rozmiar — zapamiętam kod na przyszłość.'; }
  skanWynik = { kod, stan, kat, ile: 1 };
  const nowy = produkt && !DB.produkty.has(produkt);
  let naLiscie = null;
  try { const z = zakupyDni(wybraneDni()); naLiscie = ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]).find(x => x.produkt === produkt && !odhK(kluczKup(x.produkt)) && !zaznaczone(x.produkt)); window._z = z; } catch (e) { /* nic */ }
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>${stan === 'znany' || stan === 'off' ? 'Znaleziono produkt' : 'Nowy kod'}</h2><button class="btn maly" data-skan-zamknij>Gotowe</button></div>
    ${nazwa ? `<p class="sk-nazwa">${esc(nazwa)}${off && off.ilosc ? `<small>${esc(off.ilosc)}</small>` : ''}</p>` : ''}<p class="mute" style="margin:4px 0 10px">Kod ${esc(kod)} · ${esc(info)}</p>
    <label class="pole"><span>Produkt w apce</span><input id="sk-prod" list="produkty" type="text" autocomplete="off" value="${esc(produkt)}" placeholder="np. mleko 2%"></label>
    <datalist id="produkty">${[...DB.produkty.keys()].sort((a, b) => a.localeCompare(b, 'pl')).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <div id="sk-nowy" ${nowy || !produkt ? '' : 'hidden'}><p class="mute" style="margin:0 0 6px">To nowy produkt — gdzie go trzymasz?</p><div class="seg mini" id="sk-kat">${[['świeże', 'Świeże'], ['zamrażarka', 'Mrożone'], ['zapas', 'Zapasy']].map(([k, et]) => `<button data-sk-kat="${k}" class="${kat === k ? 'akt' : ''}">${et}</button>`).join('')}</div></div>
    <div class="dwa" style="margin-top:10px"><label class="pole"><span>Rozmiar opakowania</span><input id="sk-rozm" type="text" inputmode="decimal" value="${r == null ? '' : String(r).replace('.', ',')}" placeholder="np. 160"></label>
    <label class="pole"><span>Jednostka</span><select id="sk-u">${['g', 'ml', 'szt.'].map(x => `<option ${u === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label></div>
    <h3>Ile opakowań?</h3><div class="wpisz"><button class="strz" data-sk-ile="-1" aria-label="Mniej">−</button><label class="wpisz-pole"><input type="text" inputmode="numeric" id="sk-ile" value="1" aria-label="Liczba opakowań"><span>szt.</span></label><button class="strz" data-sk-ile="1" aria-label="Więcej">+</button></div>
    <p class="mute" id="sk-info" style="text-align:center;margin:0 0 10px"></p>
    <button class="btn glowny szeroki" data-sk-dodaj="1">Dodaj do lodówki</button>
    ${naLiscie ? `<button class="btn szeroki" data-sk-odhacz="${esc(produkt)}" style="margin-top:8px">To jest na liście zakupów — odhacz zamiast dopisywać</button>` : ''}
    <button class="btn szeroki" data-sk-dalej style="margin-top:8px">Skanuj kolejny</button>`;
  $('#modal').hidden = false; odswiezSkan();
}
function odswiezSkan() {
  const p = (($('#sk-prod') || {}).value || '').trim(), znany = [...DB.produkty.keys()].some(k => znorm(k) === znorm(p)), nw = $('#sk-nowy');
  if (nw) nw.hidden = !p || znany;
  const r = parseFloat(String(($('#sk-rozm') || {}).value).replace(',', '.')), n = parseInt(($('#sk-ile') || {}).value, 10) || 1, u = ($('#sk-u') || {}).value || 'g';
  if ($('#sk-info')) $('#sk-info').innerHTML = r > 0 ? `${n} × ${fmtPak(r)} ${esc(u)} = <b>${fmtPak(n * r)} ${esc(u)}</b>` : 'Wpisz rozmiar opakowania, a policzę gramy.';
}
function skanDodaj() {
  const w = skanWynik, nazwa = (($('#sk-prod') || {}).value || '').trim(), r = parseFloat(String(($('#sk-rozm') || {}).value).replace(',', '.')), n = parseInt(($('#sk-ile') || {}).value, 10) || 1, u = ($('#sk-u') || {}).value || 'g';
  if (nazwa.length < 2) { pokazToast('Wpisz nazwę produktu'); return false; }
  if (!(r > 0)) { pokazToast('Wpisz rozmiar opakowania, np. 160'); return false; }
  const znany = [...DB.produkty.keys()].find(k => znorm(k) === znorm(nazwa)), kat = (document.querySelector('#sk-kat .akt') || {}).dataset ? document.querySelector('#sk-kat .akt').dataset.skKat : w.kat;
  const prod = znany || dodajWlasnyProdukt(nazwa, kat, u);
  kody[w.kod] = { p: prod, r, u }; LS.set('kody', kody);
  uczPak(prod, r, u); LS.set('pakiety', pakiety); Z([[['kody', w.kod], kody[w.kod]], [['pakiety'], pakiety]]);
  const m = naMiarePrzepisu(prod, u, n * r);
  zmienLodowke(prod, m.u, m.q);
  pokazToast(`Dodano: ${prod} ${n} × ${fmtPak(r)} ${u} = ${fmtStan(n * r, u)}` + (m.u !== u ? ` (≈ ${fmtStan(m.q, m.u)})` : ''));
  return prod;
}

// Własne produkty (z paragonów): wspólne dla pary, widoczne w lodówce, podpowiedziach i dopasowaniu paragonów.
function zastosujWlasne() { for (const [n, x] of Object.entries(wlasneProd)) if (x && !DB.produkty.has(n)) DB.produkty.set(n, { kat: x.kat || 'zapas', u: x.u || 'g' }); }
function dodajWlasnyProdukt(nazwa, kat, u) {
  nazwa = String(nazwa || '').trim().toLowerCase().replace(/\s+/g, ' '); if (!nazwa) return null;
  const istn = [...DB.produkty.keys()].find(k => znorm(k) === znorm(nazwa)); if (istn) return istn;
  wlasneProd[nazwa] = { kat: kat || 'zapas', u: u || 'g' }; DB.produkty.set(nazwa, { kat: kat || 'zapas', u: u || 'g' });
  LS.set('wlasneProd', wlasneProd); Z([[['wlasneProd', nazwa], wlasneProd[nazwa]]]);
  return nazwa;
}
// Słownik polskich słów z bazy dań (do rozwijania skrótów z paragonów: „Kukur” → „kukurydza”) — tylko gdy jest jedna wyraźna możliwość.
let _slownik = null;
function slownik() {
  if (_slownik) return _slownik; const m = new Map();
  for (const d of DB.dania.values()) [d.nazwa, ...d.skladniki.map(i => i.produkt || '')].forEach(tx => tx.toLowerCase().split(/[^a-ząćęłńóśźż]+/).filter(w => w.length >= 5).forEach(w => m.set(w, (m.get(w) || 0) + 1)));
  return (_slownik = m);
}
function rozwinSkrot(slowo) {
  const z = znorm(slowo); if (z.length < 6) return slowo;      // krótkie skróty („Kuk”, „Jagl”) zostawiam: zgadywanie zepsułoby nazwę
  const m = slownik(); for (const w of m.keys()) if (znorm(w) === z) return slowo;
  const kand = [...m.entries()].filter(([w]) => znorm(w).startsWith(z) && w.length - z.length >= 2).sort((a, b) => b[1] - a[1]);
  return kand.length === 1 || (kand.length > 1 && kand[0][1] >= 2 * kand[1][1]) ? kand[0][0] : slowo;
}
function zgadnijKat(nazwa) { if (/chrup|paluszk|paleczk|pałeczk|chips|krakers|ciastk|baton|snack|przekask|wafel|zelki|cukierk/.test(znorm(nazwa)) && !/rybne/.test(znorm(nazwa))) return 'zapas'; const d = dzialSklepu({ produkt: nazwa, kat: '' }); return d === 'mrozonki' ? 'zamrażarka' : d === 'spizarnia' ? 'zapas' : 'świeże'; }
function zgadnijJedn(poz) {
  if (poz.waga) return 'g';
  const mm = poz.raw.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|szt)\b/i);
  if (mm) { const j = mm[2].toLowerCase(); return j === 'ml' || j === 'l' ? 'ml' : j === 'szt' ? 'szt.' : 'g'; }
  return /napoj|sok\b|mleko|olej|ocet|woda|syrop|sos\b/.test(nPar(poz.raw)) ? 'ml' : 'szt.';
}
// Podpowiedź nowego produktu z pozycji paragonu: czytelna nazwa (bez rozmiaru, ze rozwiniętymi skrótami), kategoria i jednostka.
function sugerujNowy(poz) {
  const n = poz.raw.replace(/\d+(?:[.,]\d+)?\s*(kg|g|ml|l|szt|tb)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  const nazwa = n.split(' ').map(w => /^[A-Za-ząćęłńóśźżĄĆĘŁŃÓŚŹŻ]+$/.test(w) ? rozwinSkrot(w.toLowerCase()) : w.toLowerCase()).join(' ');
  return { nazwa, kat: zgadnijKat(nazwa), u: zgadnijJedn(poz) };
}
const mn = (n, a, b, c) => n === 1 ? a : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? b : c;   // odmiana: 1 / 2–4 / 5+
// ---------- wydatki z paragonów i szacunek planu ----------
const MIES_N = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const MIES_W = ['styczniu', 'lutym', 'marcu', 'kwietniu', 'maju', 'czerwcu', 'lipcu', 'sierpniu', 'wrześniu', 'październiku', 'listopadzie', 'grudniu'];
const wydMiesiace = () => [...new Set(wydatki.map(x => x.data.slice(0, 7)))].sort();
const miesNazwa = ym => `${MIES_N[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;
// Sumy z paragonów dla miesiąca (ym = RRRR-MM): suma zapłacona, rabaty z karty sklepu, liczba paragonów, podział na sklepy i na tygodnie (od poniedziałku).
function wydatkiMiesiaca(ym) {
  const lista = wydatki.filter(x => x.data.startsWith(ym)).sort((a, b) => a.data.localeCompare(b.data)), sklepy = {}, tyg = {};
  for (const x of lista) {
    sklepy[x.sklep] = (sklepy[x.sklep] || 0) + x.suma;
    const t = new Date(x.data + 'T12:00:00'); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); const k = t.toISOString().slice(0, 10); tyg[k] = (tyg[k] || 0) + x.suma;
  }
  return { ym, lista, suma: sum(lista, x => x.suma), rabaty: sum(lista, x => x.rabaty || 0), n: lista.length, sklepy, tyg: Object.entries(tyg).sort() };
}
// Skrót do wydatków schowany na dole Zakupów (zamiast osobnej opcji w „Więcej”).
function kartaWydatkiLink() {
  const ym = wydatki.length ? wydMiesiace().pop() : null, m = ym && wydatkiMiesiaca(ym);
  return `<button class="kafel wyd-link" data-tab="wydatki"><span class="kafel-ik"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18v12H3zM3 7l2-3h14l2 3M16 13h3"/></svg></span><span class="kafel-tx"><b>Wydatki</b><small>${m ? `${esc(MIES_N[+ym.slice(5) - 1])}: ${zl(m.suma)} · ${m.n} ${mn(m.n, 'paragon', 'paragony', 'paragonów')}` : 'Dodaj pierwszy paragon'}</small></span><span class="kafel-str">${IK.prawo}</span></button>`;
}
function widokWydatki() {
  const mies = wydMiesiace(), dzis = isoDzis(), teraz = dzis.slice(0, 7);
  if (!wydMies || (!mies.includes(wydMies) && wydMies !== teraz)) wydMies = mies.includes(teraz) ? teraz : (mies[mies.length - 1] || teraz);
  const idx = mies.indexOf(wydMies), m = wydatkiMiesiaca(wydMies), poprz = idx > 0 ? wydatkiMiesiaca(mies[idx - 1]) : null;
  const trwa = wydMies === teraz, dzienN = iso => `${+iso.slice(8)}.${iso.slice(5, 7)}`;
  let h = `<h1>Wydatki</h1>` + wskazowka('wydatki', 'Paragony wpisujecie sami i są tylko Wasze: zostają w telefonie i we wspólnym planie, nigdzie indziej. Szacunek kosztu listy zakupów jest w Zakupach.');
  h += `<div class="wyd-mies"><button class="strz" data-wyd-mies="-1" aria-label="Poprzedni miesiąc" ${idx <= 0 ? 'disabled' : ''}>${IK.lewo}</button><b>${esc(miesNazwa(wydMies))}</b><button class="strz" data-wyd-mies="1" aria-label="Następny miesiąc" ${idx < 0 || idx >= mies.length - 1 ? 'disabled' : ''}>${IK.prawo}</button></div>`;
  if (mies.length > 1) { const mxM = Math.max(...mies.map(x => wydatkiMiesiaca(x).suma), 1); h += `<div class="wyd-pasek" role="group" aria-label="Miesiące">${mies.map(x => { const v = wydatkiMiesiaca(x).suma; return `<button class="${x === wydMies ? 'akt' : ''}" data-wyd-wybierz="${x}" aria-label="${esc(miesNazwa(x))}: ${zl(v)}"><i style="height:${Math.max(8, Math.round(v / mxM * 100))}%"></i><small>${MIES_N[+x.slice(5) - 1].slice(0, 3)}</small></button>`; }).join('')}</div>`; }
  if (!m.n) {
    h += `<div class="karta pusta-karta">${ILU.wydatkiBezParagonow}<b>Brak paragonów w tym miesiącu</b><p class="mute">Dodaj paragon, a pojawią się tu wydatki.</p><button class="btn glowny" data-wd-doform="1">Dodaj paragon</button></div>`;
  } else {
    const sr = m.suma / m.n, ost = m.lista[m.lista.length - 1].data;
    let por = '';
    if (poprz && poprz.n) { if (trwa) por = `<span class="wyd-por">${esc(MIES_N[+poprz.ym.slice(5) - 1])} razem: ${zl(poprz.suma)}</span>`; else { const d = Math.round((m.suma - poprz.suma) / poprz.suma * 100); por = `<span class="wyd-por ${d > 5 ? 'wiecej' : d < -5 ? 'mniej' : ''}">${d > 0 ? '▲ +' : d < 0 ? '▼ ' : ''}${d}% wobec ${MIES_N[+poprz.ym.slice(5) - 1]}</span>`; } }
    h += `<div class="karta wyd-hero"><small>Wydane w ${esc(MIES_W[+wydMies.slice(5) - 1])}${trwa ? ' (do ' + dzienN(ost) + ')' : ''}</small><b class="wyd-kwota"><span data-licz="${Math.round(m.suma)}">${Math.round(m.suma)}</span><i>zł</i></b>${por}
      <div class="wyd-stat"><div><b>${m.n}</b><small>${mn(m.n, 'paragon', 'paragony', 'paragonów')}</small></div><div><b>${Math.round(sr)}</b><small>zł średnio</small></div><div><b>${Math.round(m.rabaty)}</b><small>zł rabatów z karty</small></div></div></div>`;
    const sk = Object.entries(m.sklepy).sort((a, b) => b[1] - a[1]), KOL = ['var(--zielony2)', 'var(--on)', 'var(--ona)', 'var(--ostrz)'], R = 42, O = 2 * Math.PI * R;
    let przes = 0; const lukI = sk.map(([n, v], i) => { const d = v / m.suma * O, dl = Math.max(0, d - 2), el = `<circle class="luk" cx="55" cy="55" r="${R}" fill="none" stroke="${KOL[i % 4]}" stroke-width="13" stroke-dasharray="${dl.toFixed(1)} ${(O - dl).toFixed(1)}" stroke-dashoffset="${(-przes).toFixed(1)}" style="animation-delay:${i * 120}ms"><title>${esc(n)}</title></circle>`; przes += d; return el; }).join('');
    h += `<div class="karta"><b>Gdzie wydane</b><div class="wyd-donut"><svg viewBox="0 0 110 110" role="img" aria-label="Podział wydatków na sklepy"><circle cx="55" cy="55" r="${R}" fill="none" stroke="var(--line)" stroke-width="13" opacity=".5"/><g transform="rotate(-90 55 55)">${lukI}</g></svg><div class="wyd-donut-sr"><b>${Math.round(m.suma)}</b><small>zł</small></div></div>${sk.map(([n, v], i) => `<div class="wyd-wiersz"><span><i class="kropka s${i % 4}"></i>${esc(n)}</span><b>${zl(v)}</b><small>${Math.round(v / m.suma * 100)}%</small></div>`).join('')}</div>`;
    if (m.tyg.length > 1) h += `<div class="karta"><b>Tydzień po tygodniu</b><div class="wyd-wykres">${wykresSlupki(m.tyg.map(x => x[1]), m.tyg.map(x => dzienN(x[0])), 'var(--zielony2)', v => Math.round(v))}</div><p class="mute" style="margin:4px 0 0">Tygodnie od poniedziałku; wartość liczy się do dnia paragonu.</p></div>`;
  }
  const m2 = wydatkiMiesiaca(wydMies);
  h += `<h2>Dodaj paragon</h2><div class="karta"><div class="dwa"><label class="pole"><span>Data</span><input type="date" id="wd-p-data" value="${isoDzis()}" max="${isoDzis()}"></label><label class="pole"><span>Sklep</span><input type="text" id="wd-p-sklep" placeholder="np. Lidl"></label></div><div class="dwa"><label class="pole"><span>Zapłacono, zł</span><input type="number" inputmode="decimal" id="wd-p-suma" step="0.01" min="0"></label><label class="pole"><span>Rabaty z karty, zł</span><input type="number" inputmode="decimal" id="wd-p-rabat" step="0.01" min="0" value="0"></label></div><button class="btn glowny szeroki" id="wd-p-dodaj" type="button">Dodaj paragon</button></div>`;
  if (m2.n) h += `<h2>Paragony</h2><div class="karta hist">${m2.lista.slice().reverse().map(x => `<div class="hist-w"><div class="hist-l"><span class="hist-d">${esc(dzienN(x.data))}</span><small>${esc(x.sklep)}</small></div><div class="hist-m"><b>${zl(x.suma)}</b></div>${x.rabaty ? `<span class="hist-zm dobry">−${Math.round(x.rabaty)} zł</span>` : '<span class="hist-zm"></span>'}<button class="strz" data-wyd-usun="${wydatki.indexOf(x)}" aria-label="Usuń paragon">${IK.x || '×'}</button></div>`).join('')}</div>`;
  $('#view').innerHTML = h;
  const df = $('#view [data-wd-doform]'); if (df) df.onclick = () => { const p = $('#wd-p-sklep'); if (p) { p.scrollIntoView({ block: 'center' }); p.focus({ preventScroll: true }); } };
}
function widokCeny() {
  const prod = Object.keys(ceny).sort((a, b) => a.localeCompare(b, 'pl')), sk = sklepyZnane(), aktywne = promocjeAktywne();
  let h = `<h1>Ceny i sklepy</h1>` + (prod.length ? `<p class="mute">Orientacyjne ceny sklepowe${dataCen()}. Promocje są osobno.</p>` : '');
  h += `<div class="lod-kafle"><div><b>${prod.length}</b><small>${mn(prod.length, 'produkt z ceną', 'produkty z cenami', 'produktów z cenami')}</small></div><div><b>${sk.length}</b><small>${mn(sk.length, 'sklep', 'sklepy', 'sklepów')}</small></div></div>`;
  if (aktywne.length) h += `<h2>Promocje (${aktywne.length})</h2>` + (aktywne.length ? `<div class="karta">${aktywne.map(x => `<div class="par-pw"><span><b>${esc(x.produkt)}</b><br><span class="mute">${esc(x.sklep)}${x.opis ? ' · ' + esc(x.opis) : ''}${x.do ? ' · do ' + new Date(x.do + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric' }) : ''}</span></span><b>${zl(x.cena)}/${jednCeny(x.u)}</b></div>`).join('')}</div>` : '<div class="karta pusta-karta"><p class="mute">Brak aktualnych promocji w bazie. Promocje nie wpływają na porównanie sklepów.</p></div>');
  const wl = Object.entries(wlasneProd).sort((a, b) => a[0].localeCompare(b[0], 'pl'));
  if (wl.length) h += `<h2>Moje produkty (${wl.length})</h2><div class="karta"><p class="mute" style="margin:0 0 6px">Dodane przez Was (np. ze skanera). Dotknij kategorii, żeby ją zmienić.</p>${wl.map(([n, x]) => `<div class="wpis"><span>${esc(n)}<br><span class="mute">${esc(x.u)}</span></span><span class="rzad" style="flex:none;flex-wrap:nowrap"><button class="chip" data-wlasny-kat="${esc(n)}">${x.kat === 'zamrażarka' ? 'Mrożone' : x.kat === 'zapas' ? 'Zapasy' : 'Świeże'}</button><button class="chip" data-wlasny-usun="${esc(n)}" aria-label="Usuń">${IK.x}</button></span></div>`).join('')}</div>`;
  h += `<h2>Ceny produktów (${prod.length})</h2>`;
  if (prod.length) h += `<div class="lod-filtr"><div class="lod-rzad"><input id="cena-szukaj" type="search" placeholder="Szukaj produktu…" autocomplete="off"></div></div><div class="karta ceny-karta">${prod.slice(0, 400).map(pr => { const e = ceny[pr], naj = Math.min(...Object.values(e).map(v => cenaX(v))); return `<div class="cena-w" data-nm="${esc(znorm(pr))}"><b>${esc(pr)}</b><div class="cena-sk">${Object.entries(e).map(([k, v]) => `<span class="${cenaX(v) === naj && Object.keys(e).length > 1 ? 'naj' : ''}">${esc(k)} ${zl(cenaX(v))}/${jednCeny(v.u)}</span>`).join('')}</div></div>`; }).join('')}</div>`;
  else h += `<div class="karta pusta-karta">${ILU.wydatkiBezParagonow}<b>Baza cen jest jeszcze pusta</b><p class="mute">Ceny sklepów pojawią się tu po aktualizacji aplikacji.</p></div>`;
  $('#view').innerHTML = h;
}
const dataCen = () => { const t = Object.values(ceny).flatMap(e => Object.values(e).map(x => x.t)).filter(Boolean).sort().pop(); return t ? `, stan na ${new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''; };
// Promocje z bazy, które trwają dziś (bez dat: zawsze). Nie są cenami do porównania sklepów.
function promocjeAktywne() { const d = isoDzis(); return promocje.filter(x => x && x.produkt && x.cena > 0 && (!x.od || x.od <= d) && (!x.do || x.do >= d)); }
// Promocje dla pozycji z listy zakupów (osobno od porównania: promocja nie zawsze jest ceną, po której kupisz).
function kartaPromocje(c) {
  const nazwy = new Set((c.poz || []).map(p => p.produkt)), l = promocjeAktywne().filter(x => nazwy.has(x.produkt));
  if (!l.length) return '';
  return `<details class="karta zk-zwin" data-zw="promo" ${zwOtw.promo !== false ? 'open' : ''}><summary>Promocje na liście <span class="licznik">${l.length}</span></summary>${l.map(x => `<div class="zk-masz"><span><b>${esc(x.produkt)}</b> <span class="mute">${esc(x.sklep)}${x.opis ? ' · ' + esc(x.opis) : ''}${x.do ? ' · do ' + new Date(x.do + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'numeric' }) : ''}</span></span><b>${zl(x.cena)}/${jednCeny(x.u)}</b></div>`).join('')}<p class="mute" style="margin:6px 0 0">Promocje nie są liczone w porównaniu sklepów.</p></details>`;
}
// Porównanie sklepów dla listy zakupów (ceny półkowe z bazy, do 180 dni wstecz; bez promocji).
function porownajSklepy(z) {
  const poz = ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]).map(p => { const u = Object.keys(p.kupno || {})[0]; return u ? { produkt: p.produkt, q: p.kupno[u], u } : null; }).filter(Boolean);
  const sk = sklepyZnane(), info = {};
  poz.forEach(x => { x.c = {}; for (const s of sk) { const k = kosztProduktu(x.produkt, x.q, x.u, s); if (k) x.c[s] = k.zl; } info[x.produkt] = x; });
  const uzyte = sk.filter(s => poz.filter(x => x.c[s] != null).length >= 3);
  const wspolne = uzyte.length >= 2 ? poz.filter(x => uzyte.every(s => x.c[s] != null)) : [];
  const razem = Object.fromEntries(uzyte.map(s => [s, sum(wspolne, x => x.c[s])]));
  const podzial = sum(wspolne, x => Math.min(...uzyte.map(s => x.c[s])));
  const naj = uzyte.length ? uzyte.slice().sort((a, b) => razem[a] - razem[b])[0] : null;
  const znane = poz.filter(x => Object.keys(x.c).length), szac = sum(znane, x => Math.min(...Object.values(x.c)));
  const okazje = wspolne.map(x => { const sorted = uzyte.slice().sort((a, b) => x.c[a] - x.c[b]); return { x, tani: sorted[0], drogi: sorted[sorted.length - 1], roznica: x.c[sorted[sorted.length - 1]] - x.c[sorted[0]] }; }).filter(o => o.roznica >= 0.5).sort((a, b) => b.roznica - a.roznica);
  const rozdz = {};   // każda pozycja w najtańszym znanym sklepie: rozdz[sklep] = { n, zl, poz: [nazwy] }
  for (const x of znane) { const e = Object.entries(x.c).sort((a, b) => a[1] - b[1])[0], r = (rozdz[e[0]] = rozdz[e[0]] || { n: 0, zl: 0, poz: [] }); r.n++; r.zl += e[1]; r.poz.push(x.produkt); }
  const bez = poz.filter(x => !Object.keys(x.c).length).map(x => x.produkt);
  const koszty = znane.map(x => Math.min(...Object.values(x.c))).sort((a, b) => a - b), med = koszty.length ? koszty[Math.floor(koszty.length / 2)] : 0;   // pozycje bez ceny wyceniam medianą znanych (orientacyjnie)
  return { poz, info, uzyte, wspolne, razem, podzial, naj, szac, znane: znane.length, okazje, rozdz, bez, calosc: szac + med * bez.length };
}
// Werdykt „gdzie taniej” na produktach z listy, które mają ceny w obu sklepach: różnica mniejsza niż 1 zł albo 3% to „bez różnicy”.
function werdyktSklepow(c) {
  if (!(c.uzyte.length >= 2 && c.wspolne.length >= 3)) return null;
  const s2 = c.uzyte.slice().sort((a, b) => c.razem[a] - c.razem[b]), tani = s2[0], drogi = s2[s2.length - 1], roz = c.razem[drogi] - c.razem[tani], proc = Math.round(roz / c.razem[drogi] * 100);
  return { tani, drogi, roz, proc, bezRoznicy: roz < 1 || roz / c.razem[drogi] < 0.03, n: c.wspolne.length, zysk: Math.max(0, c.razem[tani] - c.podzial) };
}
const wSklepie = n => ({ Lidl: 'Lidlu', Biedronka: 'Biedronce', Kaufland: 'Kauflandzie', Carrefour: 'Carrefourze', 'Żabka': 'Żabce' }[n] || n);   // „w Lidlu”, „w Biedronce”
function kartaSklepy(c) {
  if (!c.poz.length || !sklepyZnane().length || !c.znane) return '';
  const w = werdyktSklepow(c), sk = Object.entries(c.rozdz).sort((a, b) => b[1].zl - a[1].zl), pokr = Math.round(c.znane / c.poz.length * 100);
  let h = `<div class="karta sk-hero"><small>Szacowany koszt listy zakupów</small><b class="sk-kw">ok. <span data-licz="${Math.round(c.calosc)}">${Math.round(c.calosc)}</span><i>zł</i></b>
    <div class="sk-stos" role="img" aria-label="Udział cen z bazy w szacunku"><i class="znane" style="flex:${Math.max(0.0001, c.szac)}"></i>${c.bez.length ? `<i class="orient" style="flex:${Math.max(0.0001, c.calosc - c.szac)}"></i>` : ''}</div>
    <div class="sk-leg"><span><i class="znane"></i>z cen w bazie <b>${zl(c.szac)}</b> · ${c.znane} z ${c.poz.length} pozycji (${pokr}%)</span>${c.bez.length ? `<span><i class="orient"></i>orientacyjnie <b>${zl(c.calosc - c.szac)}</b> · ${c.bez.length} bez ceny</span>` : ''}</div><p class="sk-pokr">Ceny półkowe, bez promocji.</p>`;
  if (w && w.n * 2 < c.poz.length) {
    h += `<div class="sk-werdykt brak"><b>Za mało cen, żeby porównać sklepy</b><span>Ceny w obu sklepach ma ${w.n} z ${c.poz.length} produktów z listy. Werdykt pokażę od połowy.</span></div>`;
  } else if (w) {
    h += w.bezRoznicy
      ? `<div class="sk-werdykt rowne"><span class="sk-ik" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 9h14M5 15h14"/></svg></span><div><b>Bez różnicy</b><span>${esc(w.tani)} i ${esc(w.drogi)} wychodzą prawie tak samo (różnica ${zl(w.roz)}).</span></div></div>`
      : `<div class="sk-werdykt tanio"><span class="sk-ik" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg></span><div><b>Taniej w ${esc(wSklepie(w.tani))}</b><span>o <em>${zl(w.roz)}</em> (${w.proc}%) mniej niż w ${esc(wSklepie(w.drogi))}</span></div></div>`;
    const mx = Math.max(...Object.values(c.razem));
    h += `<div class="sk-dwa">${c.uzyte.slice().sort((a, b) => c.razem[a] - c.razem[b]).map(s2 => `<div class="${!w.bezRoznicy && s2 === w.tani ? 'naj' : ''}"><small>${esc(s2)}</small><b>${zl(c.razem[s2])}</b><span class="sk-pas"><i style="width:${Math.round(c.razem[s2] / mx * 100)}%"></i></span>${!w.bezRoznicy && s2 === w.tani ? `<em>−${zl(w.roz)}</em>` : ''}</div>`).join('')}</div>
      <p class="sk-pokr">Porównanie na ${w.n} produktach z listy, które mają ceny w obu sklepach.${w.zysk >= 2 ? ` Kupując każdą rzecz tam, gdzie taniej, zaoszczędzisz jeszcze ok. <b>${zl(w.zysk)}</b>.` : ''}</p>`;
  } else h += `<div class="sk-werdykt brak"><b>Porównanie sklepów jeszcze niedostępne</b><span>Potrzebuję min. 3 produktów z tej listy z cenami w dwóch sklepach. Kolejne paragony to uzupełnią.</span></div>`;
  h += `</div>`;
  h += `<details class="karta zk-zwin sklepy-karta" data-zw="sklepy" ${zwOtw.sklepy ? 'open' : ''}><summary>Gdzie kupić taniej: lista wg sklepów <span class="licznik">${sk.length}</span></summary>` + sk.map(([s2, e]) => `<div class="okazja"><span><b>${esc(s2)}</b> · ${e.n} ${mn(e.n, 'pozycja', 'pozycje', 'pozycji')}<br><small class="mute">${esc(e.poz.join(', '))}</small></span><b>${zl(e.zl)}</b></div>`).join('')
    + (c.bez.length ? `<p class="mute" style="margin:10px 0 0"><b>Bez ceny w bazie (${c.bez.length}):</b> ${esc(c.bez.join(', '))}</p>` : '') + `</details>`;
  return h;
}
function kosztDania(g) {
  let zlk = 0, zn = 0, raz = 0;
  for (const i of g.dish.skladniki) { if (!i.ilosc || !i.produkt) continue; raz++; const k = kosztProduktu(i.produkt, i.ilosc * skala(g, i), i.jednostka); if (k) { zlk += k.zl; zn++; } }
  return raz && zn ? { zl: zlk, zn, raz } : null;
}

// ---------- oceny dań 1–10 (uczą plan: wysoko oceniane wracają częściej, nisko rzadziej) ----------
function ustawOcene(id, pp, v) {
  rat[id] = rat[id] || {};
  const st = rat[id][pp];
  if (!v) { delete rat[id][pp]; if (!Object.keys(rat[id]).length) delete rat[id]; LS.set('rat', rat); Z([[['rat', id, pp], undefined]]); return; }
  rat[id][pp] = { v, t: isoDzis(), n: (st && st.n ? st.n : 0) + 1 };
  LS.set('rat', rat); Z([[['rat', id, pp], rat[id][pp]]]);
}
const paskiOceny = (id, pp) => `<div class="oc-pasek" role="group" aria-label="Ocena ${ETY[pp]}" data-id="${esc(id)}" data-pp="${pp}">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => `<button class="oc-b ${v >= 9 ? 'wys' : v <= 3 ? 'nis' : ''} ${ocenaOs(id, pp) === v ? 'akt' : ''}" data-ocena10="${esc(id)}:${pp}:${v}" data-v="${v}" aria-pressed="${ocenaOs(id, pp) === v}" aria-label="${v}">${v}</button>`).join('')}</div>`;
// Ocena zwinięta: w nagłówku widać obecne noty, paski 1–10 dopiero po rozwinięciu.
const ocenaZwin = (id, osoby, et) => `<details class="prz-zwin prz-ocen"><summary><span>${et}</span><small class="oc-skrot" data-oc-skrot="${esc(id)}">${smakTagi(id).replace('ocena: ', '')}</small></summary><div class="smak-blok" data-dish="${esc(id)}">${smakWiersze(id, osoby)}</div></details>`;
const smakWiersze = (id, osoby) => osoby.map(pp => `<div class="smak-w"><b class="${pp}">${ETY[pp]}</b>${paskiOceny(id, pp)}</div>`).join('');
function odswiezSmak() {
  document.querySelectorAll('.oc-pasek[data-id]').forEach(el => {
    const v = ocenaOs(el.dataset.id, el.dataset.pp);
    el.querySelectorAll('.oc-b').forEach(b => { const on = +b.dataset.v === v; b.classList.toggle('akt', on); b.setAttribute('aria-pressed', on); });
  });
  document.querySelectorAll('[data-oc-skrot]').forEach(el => { el.textContent = smakTagi(el.dataset.ocSkrot).replace('ocena: ', ''); });
  document.querySelectorAll('.rk-sr[data-id]').forEach(el => { el.innerHTML = rkWynik(el.dataset.id); });
  const licz = document.querySelector('.rk-licz'); if (licz && rk) { const { wsz, w } = rkLista(); licz.textContent = `Ocenionych: ${wsz.filter(d => w(d) >= 0).length} z ${wsz.length}`; }
}
function oknoSmak(id, osoby) {
  const d = DB.dania.get(id); if (!d) return;
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Jak smakowało?</h2><button class="btn maly" data-zamknij>Gotowe</button></div><p class="mute"><b>${esc(d.nazwa)}</b><br>Oceń od 1 do 10, gdzie 10 to ulubione. Wysoko oceniane dania wracają w planie częściej, nisko oceniane rzadziej.</p><div id="smak-okno" data-dish="${esc(id)}">${smakWiersze(id, osoby)}</div>`;
  $('#modal').hidden = false;
}
// Po „zjedzone” pyta o ocenę osoby, które jadły i jeszcze nie oceniły tego dania (albo oceniły dawno temu).
function zapytajSmak(g, d) {
  const os = [...new Set(g.porcje.filter(q => q.d === d).map(q => q.p))], id = g.dish.id, teraz = Date.now();
  const trzeba = os.filter(pp => { const x = rat[id] && rat[id][pp]; return !x || (teraz - new Date(x.t)) > 21 * 864e5; });
  const byl = LS.get('smakPyt', {}) || {};
  if (!trzeba.length || (byl[id] && teraz - byl[id] < 21 * 864e5)) return;   // o to samo danie pytam najwyżej raz na 3 tygodnie
  byl[id] = teraz; LS.set('smakPyt', byl);
  pasekSmak(g.dish, trzeba);
}
let pasekSmakT = null;
let pasekSmakEl = null;
function zamknijPasekSmak() { const el = $('#smak-pasek'); if (el) el.remove(); pasekSmakEl = null; clearTimeout(pasekSmakT); }
// Na ekranie Dziś pasek leży w liście, tuż pod zjedzonym posiłkiem (niczego nie zasłania); gdzie indziej na dole ekranu.
function wstawPasekSmak() {
  const el = pasekSmakEl; if (!el) return;
  const w = zakladka === 'dzis' && document.querySelector(`#view .dz-w.zjedzone[data-dish="${CSS.escape(el.dataset.dish)}"]`);
  el.classList.toggle('w-karcie', !!w);
  if (w) w.after(el); else document.body.appendChild(el);
}
function pasekSmak(dish, osoby) {
  zamknijPasekSmak();
  const el = document.createElement('div'); el.id = 'smak-pasek'; el.setAttribute('role', 'status');
  el.dataset.dish = dish.id;
  el.innerHTML = `<span>Jak smakowało?<small>${esc(dish.nazwa)}</small></span><button class="btn maly" data-smak-pasek="1">Oceń</button><button class="sp-x" data-smak-pasek="0" aria-label="Pomiń ocenę">${IK.x}</button>`;
  el.addEventListener('click', e => { const b = e.target.closest('[data-smak-pasek]'); if (!b) return; e.stopPropagation(); zamknijPasekSmak(); if (b.dataset.smakPasek === '1') oknoSmak(dish.id, osoby); });
  pasekSmakEl = el; wstawPasekSmak();
  pasekSmakT = setTimeout(zamknijPasekSmak, 20000);
}
function smakTagi(id) {
  const w = OS.filter(pp => ocenaOs(id, pp) !== null);
  return w.length ? 'ocena: ' + w.map(pp => `${ETY[pp]} ${ocenaOs(id, pp)}`).join(', ') : '';
}
// Kara / bonus do oceny planu za oceny dań (kto je dany posiłek): 10 → −8, 8 → −4, 6 → 0, 4 → +4,8, 2 → +19, 1 → +30. Dania bez oceny są neutralne.
const ocenaKaraV = v => (v >= 6 ? -(v - 6) * 2 : (6 - v) * (6 - v) * 1.2);
function smakKara(pl) {
  let k = 0;
  pl.dni.forEach(day => {
    const sl = slotyDania(day);
    for (const [slot, id] of sl) { if (!rat[id]) continue; osobySlotu(slot).forEach(pp => { const v = ocenaOs(id, pp); if (v) k += ocenaKaraV(v); }); }
  });
  return k;
}
// Stary system (ulubione ★, „Super / Może być / Nie”) przenoszę na oceny 1–10: Super 8, Może być 6, Nie 2, ulubione 10. Bezpieczne do wielokrotnego wywołania.
function przeniesOceny(sm, ul) {
  const z = [], MAPA = { 2: 8, 1: 6, 0: 2 }; let jest = !!((sm && Object.keys(sm).length) || (ul && Object.keys(ul).length));
  const ustaw = (id, p, v, t, nadpisz) => { rat[id] = rat[id] || {}; const x = rat[id][p]; if (!x || (nadpisz && x.v !== v)) { rat[id][p] = { v, t: t || isoDzis(), n: (x && x.n) || 1 }; z.push([['rat', id, p], rat[id][p]]); } };
  for (const [id, os] of Object.entries(sm || {})) for (const p of OS) { const x = os && os[p]; if (x && MAPA[x.v] !== undefined) ustaw(id, p, MAPA[x.v], x.t && String(x.t).slice(0, 10), false); }
  for (const [id, os] of Object.entries(ul || {})) for (const p of OS) if (os && os[p]) ustaw(id, p, 10, null, true);
  for (const [id, v] of Object.entries(oceny)) if (v === 1) { for (const p of OS) ustaw(id, p, 10, null, true); delete oceny[id]; z.push([['oceny', id], undefined]); jest = true; }
  if (!jest) return;
  LS.set('rat', rat); LS.set('oceny', oceny); LS.del('smaki'); LS.del('ulubOs');
  z.push([['smaki'], undefined], [['ulubOs'], undefined]); Z(z);
}
// ---------- meal prep: gotuj raz, jedz kilka razy ----------
// fazy: przyg = czynne przygotowanie, gotuj = bierne gotowanie, post = czynne po gotowaniu, studz = bierne studzenie, porc = czynne porcjowanie (minuty).
const PREP = {
  'ryż': { nazwa: 'Ryż', u: 'g', ugot: 2.8, woda: 2, dni: 2, wzor: /ry[żz]/i, fazy: { przyg: 3, gotuj: 12, post: 6, studz: 25, porc: 4 }, gar: 1,
    przyg: (c, w) => `Ryż: odmierz ${w.suchy} g i przepłucz na sitku zimną wodą, aż woda będzie prawie czysta.`, gotuj: (c, w) => `Ryż: do garnka wlej ${w.woda} ml wody i szczyptę soli, zagotuj, wsyp ryż, przykryj i gotuj na najmniejszym ogniu 12 min.`,
    post: () => `Ryż: zdejmij z ognia i nie otwieraj pokrywki — odstaw na 5 min, potem napuszyj widelcem.`, studz: () => `Ryż: rozłóż cienką warstwą na blasze albo dużym talerzu i studź 20 min. Do godziny od ugotowania musi trafić do lodówki.`,
    przech: 'Lodówka do 2 dni, zamknięty pojemnik. Ryż psuje się szybciej niż inne dodatki, więc nie zostawiaj go w temperaturze pokojowej.', podgrzej: 'Mikrofala 2 min pod przykryciem z łyżką wody albo patelnia 3 min. Podgrzewaj tylko raz, do gorącego.' },
  'kasza gryczana': { nazwa: 'Kasza gryczana', u: 'g', ugot: 2.6, woda: 2, dni: 3, wzor: /gryczan/i, fazy: { przyg: 2, gotuj: 15, post: 5, studz: 15, porc: 4 }, gar: 1,
    przyg: (c, w) => `Kasza gryczana: odmierz ${w.suchy} g i przepłucz na sitku.`, gotuj: (c, w) => `Kasza gryczana: zagotuj ${w.woda} ml osolonej wody, wsyp kaszę, przykryj i gotuj na małym ogniu 15 min.`,
    post: () => `Kasza gryczana: zdejmij z ognia, odstaw przykrytą na 5 min i rozdrobnij widelcem.`, studz: () => `Kasza gryczana: rozłóż na talerzu i studź 15 min.`,
    przech: 'Lodówka do 3 dni, zamknięty pojemnik.', podgrzej: 'Mikrofala 2 min z łyżką wody albo patelnia 3 min.' },
  'kasza jaglana': { nazwa: 'Kasza jaglana', u: 'g', ugot: 2.8, woda: 2.2, dni: 3, wzor: /jaglan|jaglank/i, fazy: { przyg: 3, gotuj: 15, post: 5, studz: 15, porc: 4 }, gar: 1,
    przyg: (c, w) => `Kasza jaglana: odmierz ${w.suchy} g i przepłucz kilka razy na sitku, na końcu przelej wrzątkiem (usuwa goryczkę).`, gotuj: (c, w) => `Kasza jaglana: zagotuj ${w.woda} ml wody, wsyp kaszę, przykryj i gotuj na małym ogniu 15 min.`,
    post: () => `Kasza jaglana: odstaw przykrytą na 5 min, rozdrobnij widelcem.`, studz: () => `Kasza jaglana: rozłóż na talerzu i studź 15 min.`,
    przech: 'Lodówka do 3 dni, zamknięty pojemnik.', podgrzej: 'Mikrofala 2 min z odrobiną mleka lub wody.' },
  'kuskus': { nazwa: 'Kuskus', u: 'g', ugot: 2.3, woda: 1.1, dni: 3, wzor: /kuskus/i, fazy: { przyg: 2, gotuj: 5, post: 2, studz: 10, porc: 4 }, gar: 0,
    przyg: (c, w) => `Kuskus: odmierz ${w.suchy} g do miski, dodaj szczyptę soli.`, gotuj: (c, w) => `Kuskus: zalej ${w.woda} ml wrzątku, przykryj talerzem i odstaw na 5 min.`,
    post: () => `Kuskus: rozdrobnij widelcem, żeby się nie sklejał.`, studz: () => `Kuskus: rozłóż na talerzu i studź 10 min.`,
    przech: 'Lodówka do 3 dni, zamknięty pojemnik.', podgrzej: 'Mikrofala 1–2 min z łyżką wody albo zjedz na zimno.' },
  'kasza bulgur': { nazwa: 'Kasza bulgur', u: 'g', ugot: 2.7, woda: 2, dni: 3, wzor: /bulgur/i, fazy: { przyg: 2, gotuj: 12, post: 5, studz: 15, porc: 4 }, gar: 1,
    przyg: (c, w) => `Bulgur: odmierz ${w.suchy} g i przepłucz na sitku.`, gotuj: (c, w) => `Bulgur: zagotuj ${w.woda} ml osolonej wody, wsyp kaszę, przykryj i gotuj na małym ogniu 12 min.`,
    post: () => `Bulgur: odstaw przykryty na 5 min i rozdrobnij widelcem.`, studz: () => `Bulgur: rozłóż na talerzu i studź 15 min.`,
    przech: 'Lodówka do 3 dni, zamknięty pojemnik.', podgrzej: 'Mikrofala 2 min z łyżką wody albo zjedz na zimno w sałatce.' },
  'makaron pszenny': { nazwa: 'Makaron', u: 'g', ugot: 2.3, woda: 10, dni: 3, wzor: /makaron/i, fazy: { przyg: 2, gotuj: 9, post: 3, studz: 8, porc: 4 }, gar: 1,
    przyg: (c, w) => `Makaron: odmierz ${w.suchy} g. W dużym garnku zagotuj ${w.woda} ml wody (1 litr na 100 g) i dosól.`, gotuj: (c, w) => `Makaron: wrzuć do wrzątku i gotuj 9 min (o minutę krócej niż na opakowaniu, żeby był al dente).`,
    post: () => `Makaron: odcedź i przepłucz zimną wodą, żeby przestał się gotować. Skrop łyżeczką oliwy i wymieszaj.`, studz: () => `Makaron: rozłóż na talerzu i ostudź 8 min.`,
    przech: 'Lodówka do 3 dni, zamknięty pojemnik (skropiony oliwą nie skleja się).', podgrzej: 'Wrzuć na patelnię z sosem na 2–3 min albo zalej wrzątkiem na minutę.' },
  'makaron ryżowy': { nazwa: 'Makaron ryżowy', u: 'g', ugot: 2.5, woda: 10, dni: 2, wzor: /makaron/i, fazy: { przyg: 2, gotuj: 6, post: 3, studz: 8, porc: 4 }, gar: 1,
    przyg: (c, w) => `Makaron ryżowy: odmierz ${w.suchy} g i zagotuj wodę.`, gotuj: (c, w) => `Makaron ryżowy: zalej gorącą (nie wrzącą) wodą i odstaw na czas z opakowania (zwykle 5–6 min).`,
    post: () => `Makaron ryżowy: odcedź, przepłucz zimną wodą i skrop odrobiną oleju.`, studz: () => `Makaron ryżowy: rozłóż na talerzu i ostudź 8 min.`,
    przech: 'Lodówka do 2 dni, zamknięty pojemnik.', podgrzej: 'Zalej gorącą wodą na minutę albo smaż krótko w woku.' },
  'ziemniaki': { nazwa: 'Ziemniaki', u: 'g', ugot: 1, woda: 0, dni: 3, wzor: /ziemniak/i, fazy: { przyg: 6, gotuj: 20, post: 2, studz: 15, porc: 4 }, gar: 1,
    przyg: (c, w) => `Ziemniaki: obierz ${w.suchy} g, pokrój w kostkę 3 cm i opłucz.`, gotuj: () => `Ziemniaki: zalej zimną osoloną wodą, zagotuj i gotuj pod uchyloną pokrywką 20 min, aż będą miękkie.`,
    post: () => `Ziemniaki: odcedź i odparuj 2 min.`, studz: () => `Ziemniaki: rozłóż na talerzu i ostudź 15 min.`,
    przech: 'Lodówka do 3 dni, zamknięty pojemnik.', podgrzej: 'Najlepiej na patelni 4–5 min z odrobiną oleju, w mikrofali robią się gumowate.' },
  'jaja': { nazwa: 'Jajka na twardo', u: 'szt.', ugot: 1, woda: 0, dni: 5, wzor: /jaj/i, twarde: true, fazy: { przyg: 1, gotuj: 9, post: 5, studz: 5, porc: 3 }, gar: 1,
    przyg: (c, w) => `Jajka: wyjmij ${w.suchy} jaj z lodówki i przygotuj garnek z wodą, żeby jajka były zalane.`, gotuj: () => `Jajka: włóż do wrzątku i gotuj na twardo 9 min.`,
    post: () => `Jajka: przelej zimną wodą i trzymaj w niej 5 min — łatwiej się obierają.`, studz: () => `Jajka: osusz. Możesz je obrać teraz albo tuż przed jedzeniem.`,
    przech: 'Lodówka do 5 dni (nieobrane do 7), w pojemniku.', podgrzej: 'Jedz na zimno albo zalej gorącą wodą na minutę.' }
};
// Czy danie gotuje ten składnik osobno (a nie w garnku z zupą)? Wtedy da się go ugotować na zapas.
function gotowaneOsobno(dish, prod) {
  const c = PREP[prod]; if (!c || dish.typ === 'obiad_zupa') return false;
  return (dish.kroki || []).some(k => c.twarde ? /na twardo/i.test(k) : (/(ugotuj|gotuj|zagotuj|wsyp|zalej|przepłucz)/i.test(k) && c.wzor.test(k)));
}
const nazwaSlotu = sl => (PORA[sl] || sl).split(' · ').slice(-1)[0];
const dzienKrotki = iso => `${DNI_KR[(new Date(iso + 'T12:00:00').getDay() + 6) % 7]} ${krotkaData(iso)}`;
// Plan sesji: składniki z dań w oknie [od, od + h dni], które opłaca się ugotować raz (max tyle dni, ile wytrzymują w lodówce).
// Użycia (składnik + posiłek + dzień) pokryte zapisanymi sesjami meal prep (wykonanymi albo zaplanowanymi i nadal aktualnymi), z pominięciem sesji pominId.
function pokryteSesjami(pominId) {
  const out = new Set();
  for (const se of sesje) {
    if (se.id === pominId) continue;
    if (!se.zrobione && se.od < isoDzis()) continue;                       // niewykonana sesja z przeszłości nic nie pokrywa
    const ak = se.zrobione ? null : planPrepu(se.od, se.h, true);          // zaplanowana: tylko to, co nadal wynika z obecnego planu
    for (const k of se.komp) for (const u of k.uzycia) {
      if (ak && !ak.komp.some(c => c.prod === k.prod && c.uzycia.some(x => x.iso === u.iso && x.slot === u.slot && x.id === u.id))) continue;
      out.add([k.prod, u.wk, u.id, u.slot, u.iso].join('|'));
    }
  }
  return out;
}
// bezSesji = true: plan bez wykluczania tego, co już pokrywają zapisane sesje (do sprawdzania aktualności samych sesji).
function planPrepu(od, h, bezSesji) {
  const doo = dodajDni(od, h), wg = {}, dzis = isoDzis();
  for (const t of naWyjezdzie(od) ? [] : tygodnieZapisane()) {   // na wyjeździe nie gotujecie
    const wk = oblicz({ start: t.start, dni: t.dni }, cele());
    for (const g of wk.garnki) for (const i of g.dish.skladniki) {
      if (!PREP[i.produkt] || !i.ilosc || !gotowaneOsobno(g.dish, i.produkt)) continue;
      // Danie na dwa dni gotuje się raz, w pierwszym dniu: składnik jest potrzebny jednym użyciem (cała ilość) w dniu gotowania, a nie osobno na każdy dzień jedzenia.
      const dniG = dniGarnka(g); if (dniG.some(xx => t.zuz[kluczZ(xx, g.slot, t.start)])) continue;   // już ugotowane
      const x = Math.min(...dniG), iso = dodajDni(t.start, x);
      if (iso < od || iso > doo || iso < dzis || (wyjazd && od < wyjazd.od && iso >= wyjazd.od)) continue;   // przed wyjazdem nie gotuję na dni po powrocie
      const c = PREP[i.produkt], ilosc = i.ilosc * skala(g, i);
      (wg[i.produkt] = wg[i.produkt] || []).push({ iso, slot: g.slot, id: g.dish.id, dish: g.dish.nazwa, wk: t.start, d: x, suchy: c.u === 'szt.' ? Math.max(1, Math.round(ilosc)) : Math.round(ilosc / 5) * 5 || 5, kto: [...new Set(g.porcje.map(q => q.p))] });
    }
  }
  if (!bezSesji && sesje.length) {       // to, co pokrywa już inna zapisana sesja, nie jest podpowiadane drugi raz
    const pok = pokryteSesjami(od + '_' + h);
    if (pok.size) for (const prod of Object.keys(wg)) { wg[prod] = wg[prod].filter(x => !pok.has([prod, x.wk, x.id, x.slot, x.iso].join('|'))); if (!wg[prod].length) delete wg[prod]; }
  }
  const komp = [], pojedyncze = []; let min = 0, gar = 0;
  for (const [prod, uz] of Object.entries(wg)) {
    const c = PREP[prod]; uz.sort((a, b) => a.iso.localeCompare(b.iso) || a.slot.localeCompare(b.slot));
    // jeden dzień = jedna porcja do pojemnika; w obrębie limitu przechowywania
    const wOkn = uz.filter(x => (new Date(x.iso) - new Date(od)) / 864e5 <= c.dni), poza = uz.filter(x => !wOkn.includes(x));
    if (wOkn.length < 2) { pojedyncze.push({ prod, nazwa: c.nazwa, uzycia: uz }); continue; }
    wOkn.forEach(x => { x.ugot = c.u === 'szt.' ? x.suchy : Math.round(x.suchy * c.ugot / 5) * 5; });
    const suchy = sum(wOkn, x => x.suchy), ugot = sum(wOkn, x => x.ugot), czynne = c.fazy.przyg + c.fazy.post + c.fazy.porc + 5;
    const oszcz = (wOkn.length - 1) * czynne; min += oszcz; gar += (wOkn.length - 1) * c.gar;
    komp.push({ prod, nazwa: c.nazwa, u: c.u, suchy, ugot, uzycia: wOkn, poza, oszczMin: oszcz });
  }
  komp.sort((a, b) => b.oszczMin - a.oszczMin);
  const kroki = krokiSesji(komp);
  return { od, doo, h, komp, pojedyncze, oszczMin: min, oszczGar: gar, kroki: kroki.kroki, czas: kroki.czas };
}
// Harmonogram jednej osoby: najpierw ustawia najdłuższe gotowania, potem kończy je w kolejności, na końcu porcjuje do pojemników.
function krokiSesji(komp) {
  if (!komp.length) return { kroki: [], czas: 0 };
  const kroki = [], zad = komp.map(c => ({ c, p: PREP[c.prod], w: { suchy: c.suchy, woda: Math.round(c.suchy * PREP[c.prod].woda / 10) * 10 } })).sort((a, b) => b.p.fazy.gotuj - a.p.fazy.gotuj);
  let t = 0;
  for (const z of zad) { kroki.push(z.p.przyg(z.c, z.w)); t += z.p.fazy.przyg; kroki.push(z.p.gotuj(z.c, z.w)); z.gotowe = t + z.p.fazy.gotuj; }
  const wgGot = zad.slice().sort((a, b) => a.gotowe - b.gotowe);
  for (const z of wgGot) { t = Math.max(t, z.gotowe); kroki.push(z.p.post(z.c, z.w)); t += 2; z.stygnie = t + z.p.fazy.studz; kroki.push(z.p.studz(z.c, z.w)); }
  const wgSt = zad.slice().sort((a, b) => a.stygnie - b.stygnie);
  for (const z of wgSt) {
    t = Math.max(t, z.stygnie);
    const lista = z.c.uzycia.map(x => `${dzienKrotki(x.iso)} ${nazwaSlotu(x.slot)} — ${x.ugot} ${z.c.u === 'szt.' ? 'szt.' : 'g'}`).join('; ');
    kroki.push(`${z.p.nazwa}: podziel na ${z.c.uzycia.length} ${z.c.uzycia.length < 5 ? 'pojemniki' : 'pojemników'} i opisz: ${lista}. Zamknij i wstaw do lodówki (zjedz najpóźniej do ${dzienKrotki(z.c.uzycia[z.c.uzycia.length - 1].iso)}, czyli maks. ${z.p.dni} dni po ugotowaniu).`);
    t += z.p.fazy.porc;
  }
  return { kroki, czas: Math.round(t) };
}
// Sesje meal prep dotyczące tego posiłku. Tylko jego dzień (garnek na 2 dni: oba dni), a niewykonana sesja liczy się wtedy, gdy jest jeszcze aktualna: nie z przeszłości
// i nadal zawiera ten składnik w tym posiłku wg obecnego planu (po zmianie dań stara zapisana sesja nie może kazać pomijać gotowania).
const sesjaAktualna = (se, k, u) => se.zrobione || (se.od >= isoDzis() && (() => { try { return planPrepu(se.od, se.h, true).komp.some(c => c.prod === k.prod && c.uzycia.some(x => x.iso === u.iso && x.slot === u.slot && x.id === u.id)); } catch (e) { return false; } })());
const sesjaDla = (g) => { const dni = dniGarnka(g).map(dd => dodajDni(plan.start, dd)); return sesje.flatMap(se => se.komp.flatMap(k => k.uzycia.filter(u => u.wk === plan.start && u.id === g.dish.id && u.slot === g.slot && dni.includes(u.iso) && sesjaAktualna(se, k, u)).map(u => ({ se, k, u })))); };
// Który krok przepisu został zrobiony w sesji meal prep (ten składnik ugotowany wcześniej)?
function krokZSesji(g, tekst) {
  for (const { k } of sesjaDla(g)) { const c = PREP[k.prod]; if (c && /(ugotuj|gotuj|zagotuj|wsyp|zalej|przepłucz)/i.test(tekst) && (c.twarde ? /na twardo/i.test(tekst) : c.wzor.test(tekst))) return `${c.nazwa} z sesji ${dzienKrotki(sesje.find(x => x.komp.includes(k)).od)}`; }
  return null;
}
function wskazPrepuPrzepis(g) {
  if (!g || g.prep || sesjaDla(g).length) return '';
  const k = g.dish.skladniki.find(i => PREP[i.produkt] && i.ilosc && gotowaneOsobno(g.dish, i.produkt)); if (!k) return '';
  return `<button class="prep-wsk" data-szybka="prep"><b>${esc(PREP[k.produkt].nazwa)} można ugotować na zapas</b><small>Zobacz, czy meal prep się opłaca</small></button>`;
}
function notaPominietych(g) {
  const pom = g.dish.pominiete || []; if (!pom.length) return '';
  return `<div class="prep-nota"><b>Pominięte składniki (brak w sklepie)</b>${pom.map(x => `<div>${esc(x)} <button class="link" data-brak-przywroc="${esc(x)}">Przywróć</button></div>`).join('')}<div class="mute">Kroki przepisu mogą jeszcze o nich wspominać.</div></div>`;
}
function notaPrepu(g) {
  const ws = sesjaDla(g); if (!ws.length) return '';
  return `<div class="prep-nota"><b>Z sesji meal prep</b>${ws.map(({ se, k, u }) => `<div>${esc(PREP[k.prod].nazwa)}: weź <b>${u.ugot} ${k.u === 'szt.' ? 'szt.' : 'g ugotowanego'}</b> z pojemnika${se.zrobione ? '' : ' (sesja zaplanowana na ' + dzienKrotki(se.od) + ')'}. Pomiń gotowanie tego składnika.</div>`).join('')}</div>`;
}
function zapiszSesje(pl) {
  const id = pl.od + '_' + pl.h, kopia = { id, od: pl.od, h: pl.h, zrobione: false, t: Date.now(), komp: pl.komp.map(c => ({ prod: c.prod, nazwa: c.nazwa, u: c.u, suchy: c.suchy, ugot: c.ugot, uzycia: c.uzycia.map(x => ({ iso: x.iso, slot: x.slot, id: x.id, dish: x.dish, wk: x.wk, d: x.d, suchy: x.suchy, ugot: x.ugot })) })) };
  sesje = sesje.filter(x => x.id !== id && x.od >= dodajDni(isoDzis(), -3)).concat([kopia]).sort((a, b) => a.od.localeCompare(b.od)).slice(-6);
  LS.set('sesje', sesje); zapiszListe('sesje');
  return kopia;
}
function otworzSesje(pl, se) {
  if (!pl.komp.length) return;
  const skl = pl.komp.map(c => ({ nazwa: `${c.nazwa}${c.u === 'szt.' ? '' : ' (suchy)'}`, produkt: c.prod, ilosc: c.suchy, jednostka: c.u, kategoria: 'zapas' }));
  const g = { prep: true, dish: { id: 'prep_' + pl.od, nazwa: `Meal prep ${dzienKrotki(pl.od)}`, kroki: pl.kroki, skladniki: skl, przyprawy: [], czas: `ok. ${pl.czas} min`, sprzet: 'garnki, sitko, pojemniki, widelec', typ: 'prep' }, slot: 'prep', d: 0, porcje: [], K: 1, s: 1, sw: 1, a: 1, b: 1, lev: new Set(), nF: 1 };
  otworzGotowanie(g, false); got.prep = true; got.sesja = se; rysujGot();
}

// ---------- jedzenie poza planem ----------
// ---------- jedzenie spoza planu: lokalna baza, rozpoznawanie po nazwie, własne pozycje ----------
// DB.jedzenie (data/jedzenie.json): typowe dania i produkty z kcal i makro na 100 g oraz typową porcją. Wpisana nazwa jest rozpoznawana po słowach
// („pizza 42 cm”, „serek wiejski 150 g”, „2 jajka”, „pizza 1100 kcal”), a to, co wpiszecie sami, zapamiętuję w pozaBib i podpowiadam następnym razem (synchronizowane między telefonami).
const pozaPorcja = (e, g) => { const f = g / 100; return { k: Math.round(e.k * f), b: Math.round(e.b * f * 10) / 10, tl: Math.round(e.t * f * 10) / 10, wg: Math.round(e.w * f * 10) / 10 }; };
const pozaLiczba = s => { const v = parseFloat(String(s == null ? '' : s).replace(/\s/g, '').replace(',', '.')); return isFinite(v) ? v : 0; };
const pozaR1 = x => Math.round(x * 10) / 10;
// Ile to było: gramy z tekstu, średnica pizzy, liczba sztuk/porcji, „pół”, wpisane kcal. Bez niczego: typowa porcja pozycji.
function pozaIle(tekst, e) {
  const t = znorm(tekst); let g = null, opis = '';
  const m = t.match(/(\d+(?:[.,]\d+)?)\s?(kg|g|ml|l)\b/);
  if (m) { g = parseFloat(m[1].replace(',', '.')) * (m[2] === 'kg' || m[2] === 'l' ? 1000 : 1); opis = `${Math.round(g)} g`; }
  if (g == null && e.pizza) { const c = t.match(/(\d{2})\s?cm/); if (c) { g = Math.round(Math.PI * Math.pow(+c[1] / 2, 2) * 0.62 / 10) * 10; opis = `cała pizza ${c[1]} cm, ok. ${g} g`; } }
  if (g == null) {
    const s = t.match(/(\d+(?:[.,]\d+)?)\s?(?:szt|sztuk\w*|porcj\w*|kawalk\w*|plast\w*|kromk\w*)\b/), l = t.match(/^\s*(\d+(?:[.,]\d+)?)\s+[a-z]/);
    const n = s ? parseFloat(s[1].replace(',', '.')) : (l ? parseFloat(l[1].replace(',', '.')) : null);
    if (n > 0 && n <= 50) { g = e.g * n; opis = `${String(n).replace('.', ',')} × ${e.p}`; }
  }
  if (g == null && /\b(pol|polowa|polowe)\b/.test(t)) { g = e.g / 2; opis = `pół (${e.p})`; }
  if (g == null) { g = e.g; opis = e.p; }
  const kc = t.match(/(\d+(?:[.,]\d+)?)\s?kcal/);
  return { g, opis, kcal: kc ? parseFloat(kc[1].replace(',', '.')) : null };
}
// Pozycje pasujące do wpisanego tekstu: najpierw zapamiętane przez Was, potem baza. Każde słowo musi pasować do początku słowa w nazwie albo w słowach kluczowych.
function szukajJedzenia(tekst) {
  const q = znorm(String(tekst || '')).replace(/\d+(?:[.,]\d+)?\s?(?:kg|g|ml|l|szt\w*|cm|kcal|porcj\w*)\b/g, ' ').replace(/\b(pol|polowa|polowe|cala|caly|cale)\b/g, ' ');
  const slowa = q.split(/[^a-z0-9]+/).filter(w => w.length >= 2 && !/^\d+$/.test(w));
  if (!slowa.length) return [];
  const out = [];
  for (const e of Object.values(pozaBib || {})) {
    const nm = znorm(e.n), tk = nm.split(/[^a-z0-9]+/);
    if (slowa.every(w => tk.some(x => x.startsWith(w)))) out.push({ zr: 'moje', n: e.n, k: e.k, b: e.b || 0, tl: e.tl || 0, wg: e.wg || 0, sc: nm === slowa.join(' ') ? 0 : 1 });
  }
  for (const e of (DB.jedzenie || [])) {
    const tk = znorm(e.n + ' ' + e.s).split(/[^a-z0-9]+/);
    if (slowa.every(w => tk.some(x => x.startsWith(w)))) out.push({ zr: 'baza', n: e.n, e, sc: 3 + (znorm(e.n).startsWith(slowa[0]) ? 0 : 1) });
  }
  return out.sort((a, b) => a.sc - b.sc || a.n.length - b.n.length || a.n.localeCompare(b.n, 'pl')).slice(0, 8);      // przy remisie krótsza nazwa (zwykle prostszy produkt)
}
// Makro porcji jednej osoby dla pozycji r i wpisanego tekstu: { k, b, tl, wg, opis, zr }
function pozaWybor(r, tekst) {
  if (r.zr === 'moje') return { k: r.k, b: r.b, tl: r.tl, wg: r.wg, opis: 'zapamiętane przez Was', zr: 'moje' };
  const il = pozaIle(tekst, r.e); let p = pozaPorcja(r.e, il.g);
  if (il.kcal && p.k) { const f = il.kcal / p.k; p = { k: Math.round(il.kcal), b: pozaR1(p.b * f), tl: pozaR1(p.tl * f), wg: pozaR1(p.wg * f) }; }
  return Object.assign(p, { opis: il.opis, zr: 'baza' });
}
let pozaRecz = false, pozaSug = [];
const POZA_POPULARNE = ['Pizza', 'Kebab (bułka lub tortilla)', 'Burger (cheeseburger)', 'Baton czekoladowy', 'Piwo', 'Wino', 'Lody', 'Kawa z mlekiem', 'Obiad w restauracji (średnio)'];
function oknoPoza() {
  const dz = isoDzis(), d = Math.round((new Date(dz + 'T12:00:00') - new Date(plan.start + 'T12:00:00')) / 864e5);
  if (d < 0 || d > 6) { pokazToast('Na dziś nie ma planu'); return; }
  const day = plan.dni[d], kto = OS.filter(p => !nieob(day, p));
  pozaRecz = false; pozaSug = []; pozaSkan = null;
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Coś spoza planu</h2><button class="btn maly" data-zamknij>Anuluj</button></div>
    <p class="mute">Wpisz, co to było, a dopiszę kalorie i makro (np. „pizza 42 cm”, „serek wiejski 150 g”, „2 jajka”). Pomniejszę kolejne dzisiejsze posiłki, żeby dzień się zgadzał.</p>
    <label class="pole"><span>Co to było?</span><input id="poza-n" type="text" autocomplete="off" autocapitalize="off" placeholder="np. pizza 42 cm"></label>
    <button class="btn szeroki poza-skanuj" data-poza-skan="1"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2M8 8v8M11 8v8M13.5 8v8M16 8v8"/></svg>Zeskanuj kod kreskowy</button>
    <div id="poza-sug" class="poza-sug"></div><p id="poza-info" class="mute poza-info"></p>
    <h3>Jedna porcja</h3>
    <div class="poza-makro">${[['k', 'kcal'], ['b', 'białko g'], ['tl', 'tłuszcze g'], ['wg', 'węglowodany g']].map(([id, et]) => `<label class="poza-pole"><span>${et}</span><input id="poza-${id}" data-poza-m type="text" inputmode="decimal" autocomplete="off" aria-label="${et}"></label>`).join('')}</div>
    <div class="rzad-nag"><h3 style="margin:0">Kto zjadł i ile porcji?</h3><button class="chip" data-poza-podziel>Podziel po równo</button></div><div class="poza-osoby">${kto.map(p => `<div class="poza-os ${p}"><label class="poza-et"><input type="checkbox" data-poza-os="${p}" ${kto.length === 1 ? 'checked' : ''}><span>${ETY[p]}</span></label><input id="poza-x-${p}" data-poza-x type="text" inputmode="decimal" value="1" aria-label="Ile porcji ${ETY[p]}"><span class="mute poza-wyn" id="poza-wyn-${p}"></span></div>`).join('')}</div>
    <label class="poza-zap"><input type="checkbox" id="poza-zap" checked><span>Zapamiętaj na przyszłość (nazwa i makro)</span></label>
    <button class="btn glowny szeroki" data-poza-zapisz="${d}" style="margin-top:14px">Zapisz</button>
    <div id="poza-bib"></div>`;
  $('#modal').hidden = false; pozaOdswiez(); pozaBibLista();
}
// Podpowiedzi i automatyczne uzupełnienie po zmianie nazwy; ręcznie wpisane liczby nie są nadpisywane.
function pozaOdswiez() {
  const n = (($('#poza-n') || {}).value || '').trim(), sug = $('#poza-sug'), info = $('#poza-info'); if (!sug) return;
  if (!n) {
    const pop = POZA_POPULARNE.map(x => (DB.jedzenie || []).find(e => e.n === x)).filter(Boolean);
    pozaSug = Object.values(pozaBib || {}).slice(-4).reverse().map(e => ({ zr: 'moje', n: e.n, k: e.k, b: e.b || 0, tl: e.tl || 0, wg: e.wg || 0 })).concat(pop.map(e => ({ zr: 'baza', n: e.n, e })));
    info.textContent = '';
  } else {
    pozaSug = szukajJedzenia(n);
    if (!pozaSug.length) info.innerHTML = 'Nie znam tego. Wpisz kalorie i makro poniżej, a zapamiętam na przyszłość.';
    else if (!pozaRecz) { const w = pozaWybor(pozaSug[0], n); pozaUstaw(w); info.innerHTML = `Rozpoznano: <b>${esc(pozaSug[0].n)}</b> · ${esc(w.opis)}${w.zr === 'baza' ? '. To szacunek, popraw liczby, jeśli znasz dokładne.' : '.'}`; if (/^cała/.test(w.opis)) pozaPodziel(); }
  }
  sug.innerHTML = pozaSug.map((r, i) => `<button class="chip ${r.zr === 'moje' ? 'poza-moje' : ''}" data-poza-wybierz="${i}">${esc(r.n)}</button>`).join('');
  pozaPrzelicz();
}
// Całość do podziału (np. cała pizza): każdy zaznaczony dostaje równą część porcji.
function pozaPodziel() {
  const os = [...document.querySelectorAll('[data-poza-os]')]; if (!os.some(c => c.checked)) os.forEach(c => { c.checked = true; });
  const c = os.filter(x => x.checked), x = c.length ? Math.round(100 / c.length) / 100 : 1;
  c.forEach(cb => { const el = $('#poza-x-' + cb.dataset.pozaOs); if (el) el.value = String(x).replace('.', ','); }); pozaPrzelicz();
}
function pozaUstaw(w) {
  for (const [id, v] of [['k', w.k], ['b', w.b], ['tl', w.tl], ['wg', w.wg]]) { const el = $('#poza-' + id); if (el) el.value = v ? String(v).replace('.', ',') : ''; }
}
function pozaWybierz(i) {
  const r = pozaSug[i]; if (!r) return;
  const n = $('#poza-n'); if (n) n.value = r.n; pozaRecz = false;
  const w = pozaWybor(r, r.n); pozaUstaw(w);
  const info = $('#poza-info'); if (info) info.innerHTML = `Rozpoznano: <b>${esc(r.n)}</b> · ${esc(w.opis)}${w.zr === 'baza' ? '. To szacunek, popraw liczby, jeśli znasz dokładne.' : '.'}`;
  const zazn = [...document.querySelectorAll('[data-poza-os]')]; if (!zazn.some(c => c.checked)) zazn.forEach(c => { c.checked = true; });
  pozaPrzelicz();
}
// Przy każdej osobie: ile to wychodzi (porcja × liczba porcji).
function pozaPrzelicz() {
  const k = pozaLiczba(($('#poza-k') || {}).value);
  for (const p of OS) { const el = $('#poza-wyn-' + p), cb = document.querySelector(`[data-poza-os="${p}"]`); if (!el) continue; const x = pozaLiczba(($('#poza-x-' + p) || {}).value || '1'); el.textContent = cb && cb.checked && k > 0 && x > 0 ? `= ${Math.round(k * x)} kcal` : ''; }
}
function pozaBibLista() {
  const el = $('#poza-bib'); if (!el) return;
  const l = Object.entries(pozaBib || {}).sort((a, b) => a[1].n.localeCompare(b[1].n, 'pl'));
  el.innerHTML = l.length ? `<details class="karta poza-bib"><summary>Zapamiętane przez Was <span class="licznik">${l.length}</span></summary>${l.map(([kl, e]) => `<div class="poza-bib-w"><span><b>${esc(e.n)}</b><small class="mute">${pozaOpisMakro(e)}</small></span><button class="link" data-poza-bib-usun="${esc(kl)}">Usuń</button></div>`).join('')}</details>` : '';
}
const pozaOpisMakro = e => `${r0(e.k)} kcal${e.b ? ' · B ' + String(e.b).replace('.', ',') + ' g' : ''}${e.tl ? ' · T ' + String(e.tl).replace('.', ',') + ' g' : ''}${e.wg ? ' · W ' + String(e.wg).replace('.', ',') + ' g' : ''}`;
function zapiszPoza(d) {
  const day = plan.dni[d], nazwa = (($('#poza-n') || {}).value || '').trim() || 'Poza planem', w = oblicz(plan, cele()); let n = 0; const sn = snapStanu();
  const k = pozaLiczba(($('#poza-k') || {}).value), b = pozaLiczba(($('#poza-b') || {}).value), tl = pozaLiczba(($('#poza-tl') || {}).value), wg = pozaLiczba(($('#poza-wg') || {}).value);
  if (!(k > 0)) { pokazToast('Wpisz kalorie'); return; }
  for (const p of OS) {
    const cb = document.querySelector(`[data-poza-os="${p}"]`); if (!cb || !cb.checked) continue;
    const x = pozaLiczba(($('#poza-x-' + p) || {}).value || '1'); if (!(x > 0)) continue;
    const sl = w.dni[d].sloty.filter(({ g, odgrzewane }) => !odgrzewane && !zuzyte[kluczZ(d, g.slot)] && g.porcje.some(q => q.d === d && q.p === p)).map(({ g }) => g.slot);
    const e = { n: nazwa, k: Math.round(k * x), sl, t: Date.now() }; if (b) e.b = pozaR1(b * x); if (tl) e.tl = pozaR1(tl * x); if (wg) e.wg = pozaR1(wg * x);
    day.poza = day.poza || {}; (day.poza[p] = day.poza[p] || []).push(e); n++;
  }
  if (!n) { pokazToast('Zaznacz, kto jadł'); return; }
  const zm = [[['dni', d, 'poza'], day.poza]];
  if (($('#poza-zap') || {}).checked && nazwa !== 'Poza planem' && (pozaRecz || !pozaSug.length)) { const kl = znorm(nazwa); pozaBib[kl] = { n: nazwa, k: Math.round(k), b: pozaR1(b), tl: pozaR1(tl), wg: pozaR1(wg) }; LS.set('pozaBib', pozaBib); zm.push([['pozaBib', kl], pozaBib[kl]]); }
  LS.set('plan', plan); Z(zm); zamknijOkno(); otwartyDzien = d; rysuj();
  const w2 = oblicz(plan, cele()), braki = OS.filter(p => (day.poza && day.poza[p]) && w.dni[d][p].kcal - w2.dni[d][p].kcal < 0.9 * (day.poza[p][day.poza[p].length - 1].k)).length;
  toastCofnij(braki ? 'Zapisane. Część kalorii zostaje, bo nie wszystkie dzisiejsze dania da się jeszcze pomniejszyć' : 'Zapisane. Kolejne posiłki dziś są mniejsze', sn);
}
function pozaLista(day, d) {
  const wp = OS.flatMap(p => ((day.poza && day.poza[p]) || []).map((e, i) => ({ p, e, i }))); if (!wp.length) return '';
  return `<h2>Poza planem</h2><div class="karta posilki-dnia">${wp.map(({ p, e, i }) => `<div class="pos-wiersz poza-wiersz"><span class="poza-ik ${p}">${ETY[p]}</span><div class="pos-tx"><b>${esc(e.n)}</b><span class="mute">${pozaOpisMakro(e)}${(e.sl || []).length ? ' · reszta dnia pomniejszona' : ' · dzień był już zjedzony'}</span></div><button class="pos-pomin" data-poza-usun="${d}|${p}|${i}" aria-label="Usuń wpis">Usuń</button></div>`).join('')}</div>`;
}
// ---------- dostępność okien ----------
(function () {
  const m = document.getElementById('modal'), box = document.getElementById('modal-box'); if (!m || !box || !window.MutationObserver) return;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Okno'); box.tabIndex = -1;
  new MutationObserver(() => {   // nazwą okna dla czytnika ekranu jest jego nagłówek
    const h = box.querySelector('h2');
    if (h) { h.id = h.id || 'modal-tyt'; box.setAttribute('aria-labelledby', h.id); box.removeAttribute('aria-label'); }
    else { box.removeAttribute('aria-labelledby'); box.setAttribute('aria-label', 'Okno'); }
  }).observe(box, { childList: true, subtree: true });
  let poprz = null;
  new MutationObserver(() => {
    if (!m.hidden) { poprz = document.activeElement; setTimeout(() => { if (!m.hidden && !box.contains(document.activeElement)) box.focus({ preventScroll: true }); }, 60); }
    else if (poprz && document.contains(poprz)) { try { poprz.focus({ preventScroll: true }); } catch (e) { /* element zniknął */ } poprz = null; }
  }).observe(m, { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden && !got) zamknijOkno(); });
})();
// ---------- „Oceny i ranking”: ranking dań według ocen 1–10 i szybkie ocenianie ----------
let rk = null;
const RK_TYPY = { ob: ['Obiady', () => [...new Set(DB.pula.ob1.concat(DB.pula.ob2))]], sn: ['Śniadania', () => DB.pula.sn], m13: ['Drugie śn.', () => DB.pula.m13on.concat(DB.pula.m13ona, DB.pula.m13)], k18: ['Koktajle i desery', () => DB.pula.k18.concat(DB.pula.deser)] };
function rkWynik(id) {
  if (!rk || rk.kto === 'oboje') { const sr = ocenaSr(id); return sr === null ? '<span class="rk-brak">bez oceny</span>' : `<b class="rk-n">${ocenaTxt(sr)}</b><small>${OS.map(p => ETY[p] + ' ' + (ocenaOs(id, p) === null ? '–' : ocenaOs(id, p))).join(' · ')}</small>`; }
  const v = ocenaOs(id, rk.kto); return v === null ? '<span class="rk-brak">bez oceny</span>' : `<b class="rk-n">${v}</b>`;
}
function rkLista() {
  const kto = rk.kto === 'oboje' ? OS : [rk.kto], wid = new Set(), wsz = [];
  for (const d of RK_TYPY[rk.typ][1]()) { if (wid.has(d.id) || ukryte(d.id) || !dopuszcza(d, kto)) continue; wid.add(d.id); wsz.push(d); }
  const w = d => { const v = rk.kto === 'oboje' ? ocenaSr(d.id) : ocenaOs(d.id, rk.kto); return v === null ? -1 : v; };
  wsz.sort((a, b) => w(b) - w(a) || a.nazwa.localeCompare(b.nazwa, 'pl'));
  return { wsz, w };
}
function rkWiersze() {
  const { wsz, w } = rkLista(), ile = rk.n || 30, oc = wsz.filter(d => w(d) >= 0).length;
  const wiersz = (d, i) => `<div class="rk-w"><div class="rk-gora"><span class="rk-poz">${w(d) >= 0 ? i + 1 : ''}</span>${Obr.html(d)}<span class="rk-tx"><button class="link rk-nazwa" data-rk-otworz="${esc(d.id)}">${nazwaDania(d)}</button></span><span class="rk-sr" data-id="${esc(d.id)}">${rkWynik(d.id)}</span></div>${rk.kto !== 'oboje' ? paskiOceny(d.id, rk.kto) : ''}</div>`;
  return `<p class="mute rk-licz">Ocenionych: ${oc} z ${wsz.length}</p>` + (wsz.length ? wsz.slice(0, ile).map(wiersz).join('') : '<p class="pusty">Brak dań w tej grupie.</p>') + (wsz.length > ile ? `<button class="btn szeroki" data-rk-wiecej="1" style="margin-top:10px">Pokaż więcej (${wsz.length - ile})</button>` : '');
}
function widokRanking() {
  if (!rk) rk = { kto: 'oboje', typ: 'ob', n: 30 };
  $('#view').innerHTML = `<h1>Oceny i ranking</h1><p class="mute">10 to ulubione. Wysoko oceniane wracają w planie częściej.</p>
    <div class="seg mini" role="group" aria-label="Czyje oceny">${[['oboje', 'Razem'], ['ona', 'ONA'], ['on', 'ON']].map(([k, et]) => `<button data-rk-kto="${k}" class="${rk.kto === k ? 'akt' : ''}">${et}</button>`).join('')}</div>
    <div class="seg mini rodzaje" style="margin-top:8px" role="group" aria-label="Rodzaj dań">${Object.entries(RK_TYPY).map(([k, [et]]) => `<button data-rk-typ="${k}" class="${rk.typ === k ? 'akt' : ''}">${et}</button>`).join('')}</div>
    ${rk.kto === 'oboje' ? '<p class="mute" style="margin:8px 0 0">Razem: średnia ocen. Dotknij nazwy dania, żeby je ocenić.</p>' : ''}
    <div id="rk-lista" class="rk-lista">${rkWiersze()}</div>`;
}
// ---------- sezonowość ----------
// Świeże warzywa i owoce z krajowej uprawy: w których miesiącach (1–12) są w sezonie. Produkty bez wpisu (marchew, ziemniaki, cebula, banany…) są neutralne.
const SEZON = { 'pomidorki koktajlowe': [6, 7, 8, 9, 10], 'ogórek świeży': [5, 6, 7, 8, 9], papryka: [7, 8, 9, 10], cukinia: [6, 7, 8, 9, 10], 'rzodkiewka (pęczek)': [4, 5, 6, 9], 'dynia piżmowa': [9, 10, 11, 12], 'jabłko': [8, 9, 10, 11, 12, 1, 2, 3] };
const miesiac = () => new Date().getMonth() + 1;
function sezonDania(d) {
  const m = miesiac(), w = [], poza = [];
  for (const i of d.skladniki || []) { const z = SEZON[i.produkt]; if (!z) continue; (z.includes(m) ? w : poza).push(i.produkt.replace(/ \(.*\)/, '')); }
  return { w: [...new Set(w)], poza: [...new Set(poza)] };
}
function sezonKara(pl) {
  let k = 0;
  for (const day of pl.dni) for (const id of [day.sn, day.k18, day.ob, day.m13 && day.m13.wsp, day.m13 && day.m13.ona, day.m13 && day.m13.on]) { const d = id && DB.dania.get(id); if (!d) continue; const z = sezonDania(d); k += 1.2 * z.poza.length - 1.0 * Math.min(2, z.w.length); }
  return k;
}
const sezonChipy = d => { const z = sezonDania(d); return (z.w.length || z.poza.length) ? `<div class="sezon-chipy">${z.w.length ? `<span class="chip stat sezon-tak">W sezonie: ${esc(z.w.join(', '))}</span>` : ''}${z.poza.length ? `<span class="chip stat">Poza sezonem: ${esc(z.poza.join(', '))}</span>` : ''}</div>` : ''; };
// ---------- własne dania ----------
const TYPY_WLASNE = { sniadanie: ['Śniadanie (na dwoje)', 2], obiad: ['Obiad na 1 dzień (na dwoje)', 2], obiad_zupa: ['Obiad na 2 dni (duży garnek)', 4], drugie_on: ['Drugie śniadanie 13:00 (dla niego)', 1] };
let _nutri = null;
function tabelaOdzywcza() {
  if (_nutri) return _nutri; const t = {};
  for (const d of DB.dania.values()) for (const i of d.skladniki) if (i.produkt && i.ilosc && i.kcal != null) (t[i.produkt + '|' + i.jednostka] = t[i.produkt + '|' + i.jednostka] || []).push([i.kcal / i.ilosc, (i.bialko || 0) / i.ilosc]);
  for (const k of Object.keys(t)) { const a = t[k].map(x => x[0]).sort((x, y) => x - y), b = t[k].map(x => x[1]).sort((x, y) => x - y); t[k] = [a[Math.floor(a.length / 2)], b[Math.floor(b.length / 2)]]; }
  return (_nutri = t);
}
function dodajDoBazy(d) {
  DB.dania.set(d.id, d); const P = DB.pula;
  ({ sniadanie: [P.sn], drugie_on: [P.m13on, P.m13dania], obiad: [P.ob1], obiad_zupa: [P.ob2] }[d.typ] || []).forEach(a => { if (!a.some(x => x.id === d.id)) a.push(d); });
  for (const i of d.skladniki) if (i.produkt && i.ilosc && !DB.produkty.has(i.produkt)) DB.produkty.set(i.produkt, { kat: i.kategoria || 'zapas', u: i.jednostka });
  _nutri = null;
}
function usunZBazy(id) { DB.dania.delete(id); for (const a of Object.values(DB.pula)) { const i = a.findIndex(x => x.id === id); if (i >= 0) a.splice(i, 1); } }
function zastosujWlasneDania() { for (const d of wlasneDania) if (!DB.dania.has(d.id) && DB.pula) { const k = JSON.parse(JSON.stringify(d)); normalizujPomidory(k); normalizujScalone(k); normalizujOwoce(k); normalizujLyzki(k); normalizujPuszki(k); normalizujNazwy(k); dodajDoBazy(k); } for (const id of [...DB.dania.keys()]) if (id.startsWith('wlasne-') && !wlasneDania.some(x => x.id === id)) usunZBazy(id); }
// Czyta wklejony przepis: pierwsza linia to nazwa, linie typu „kurczak 300 g” albo „300 g kurczaka” to składniki, reszta to kroki.
function czytajPrzepis(tekst) {
  const linie = String(tekst || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean), skl = [], kroki = [];
  const JED = '(kg|g|ml|l|szt\\.?|sztuk[a-z]*|łyż[a-z.]*|lyz[a-z.]*|krom[a-z.]*|puszk[a-z]*)';
  const reA = new RegExp('^[-•*]?\\s*(.+?)[\\s:–-]+([0-9]+(?:[.,][0-9]+)?)\\s*' + JED + '?\\s*$', 'i'), reB = new RegExp('^[-•*]?\\s*([0-9]+(?:[.,][0-9]+)?)\\s*' + JED + '\\s+(.+)$', 'i');
  let nazwa = '';
  linie.forEach((l, idx) => {
    if (/^(składniki|skladniki|wykonanie|przygotowanie|sposób przygotowania|sposob przygotowania|kroki)[: ]*$/i.test(l)) return;
    if (!nazwa && idx === 0 && !reA.test(l) && !reB.test(l)) { nazwa = l; return; }
    let m = l.match(reB), n, q, j;
    if (m) { q = m[1]; j = m[2]; n = m[3]; } else { m = l.match(reA); if (m && m[1].length < 45 && !/[.!?]$/.test(m[1])) { n = m[1]; q = m[2]; j = m[3]; } }
    if (n) skl.push({ nazwa: n.replace(/[,;]+$/, '').trim(), ilosc: parseFloat(String(q).replace(',', '.')), jed: (j || '').toLowerCase() });
    else kroki.push(l.replace(/^[0-9]+[.)]\s*/, ''));
  });
  return { nazwa, skl, kroki };
}
function wierszSkladnika(x) {
  const dp = dopasujProdukt(x.nazwa), produkt = dp && dp.produkt && !dp.pomin ? dp.produkt : x.nazwa.toLowerCase();
  const natywna = (DB.produkty.get(produkt) || {}).u || 'g'; let q = x.ilosc, u = x.jed;
  if (u === 'kg') { q *= 1000; u = 'g'; } else if (u === 'l') { q *= 1000; u = 'ml'; } else if (/^lyz|^łyż/.test(u)) { q *= (G_LYZKA[produkt] || 10); u = natywna === 'ml' ? 'ml' : 'g'; } else if (/^szt/.test(u)) u = 'szt.'; else if (/^krom/.test(u)) u = 'krom.'; else if (/^puszk/.test(u)) { q *= 400; u = 'g'; } else if (!u) u = natywna;
  const t = tabelaOdzywcza()[produkt + '|' + u], zna = !!t;
  return { nazwa: x.nazwa, produkt, ilosc: Math.round(q * 10) / 10, jednostka: u, kcal: zna ? Math.round(t[0] * q) : 0, bialko: zna ? Math.round(t[1] * q) : 0, znane: zna, kategoria: (DB.produkty.get(produkt) || {}).kat || 'zapas' };
}
let wd = null;
function oknoWlasne(krok) {
  if (!wd) wd = { tekst: '', typ: 'obiad', czas: '', skl: [], kroki: '', nazwa: '' };
  if (krok === 2) {
    const por = TYPY_WLASNE[wd.typ][1];
    $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Sprawdź danie</h2><button class="btn maly" data-wlasne-wstecz="1">Wróć</button></div>
      <label class="pole"><span>Nazwa</span><input id="wd-nazwa" type="text" value="${esc(wd.nazwa)}"></label>
      <div class="dwa wd-dwa"><label class="pole"><span>Rodzaj</span><select id="wd-typ">${Object.entries(TYPY_WLASNE).map(([k, [et]]) => `<option value="${k}" ${wd.typ === k ? 'selected' : ''}>${et}</option>`).join('')}</select></label>
      <label class="pole"><span>Czas (min)</span><input id="wd-czas" type="text" inputmode="numeric" value="${esc(wd.czas)}" placeholder="np. 30"></label></div>
      <h3>Składniki — kalorie i białko policzyłem z bazy, popraw jeśli trzeba</h3>
      <div class="karta wd-skl">${wd.skl.map((x, i) => `<div class="wd-w ${x.znane ? '' : 'nowe'}"><div class="wd-n"><b>${esc(x.nazwa)}</b><small>${x.ilosc} ${esc(x.jednostka)}${x.znane ? '' : ' · nie znam tego produktu, wpisz kalorie'}</small></div><label class="wd-pole"><input data-wd-k="${i}" type="text" inputmode="decimal" value="${x.kcal}" aria-label="Kalorie ${esc(x.nazwa)}"><span>kcal</span></label><label class="wd-pole"><input data-wd-b="${i}" type="text" inputmode="decimal" value="${x.bialko}" aria-label="Białko ${esc(x.nazwa)}"><span>g białka</span></label><button class="pos-pomin" data-wd-usun="${i}" aria-label="Usuń składnik">${IK.x}</button></div>`).join('') || '<p class="mute">Nie rozpoznałem składników. Wróć i wpisz je w liniach typu „kurczak 300 g”.</p>'}</div>
      <p class="wd-suma" id="wd-suma"></p>
      <label class="pole"><span>Kroki (po jednym w linii)</span><textarea id="wd-kroki" rows="6">${esc(wd.kroki)}</textarea></label>
      <button class="btn glowny szeroki" data-wlasne-zapisz="1" style="margin-top:12px">Zapisz danie</button>`;
    wdSuma(); return;
  }
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Własne danie</h2><button class="btn maly" data-zamknij>Anuluj</button></div>
    <p class="mute">Wklej przepis albo wpisz po swojemu: w pierwszej linii nazwa, potem składniki (np. „kurczak 300 g”, „jajka 4”), a na końcu kroki. Resztę policzę sam.</p>
    <label class="pole"><span>Przepis</span><textarea id="wd-tekst" rows="10" placeholder="Makaron z tuńczykiem&#10;makaron 200 g&#10;tuńczyk w sosie własnym 160 g&#10;pomidorki koktajlowe 10 szt.&#10;oliwa 1 łyżka&#10;&#10;Ugotuj makaron. Wymieszaj z tuńczykiem i pomidorkami.">${esc(wd.tekst)}</textarea></label>
    <button class="btn glowny szeroki" data-wlasne-dalej="1">Dalej</button>`;
  $('#modal').hidden = false;
}
function wdSuma() {
  const k = sum(wd.skl, x => x.kcal), b = sum(wd.skl, x => x.bialko), por = TYPY_WLASNE[wd.typ][1], el = $('#wd-suma');
  if (el) el.innerHTML = `Razem <b>${r0(k)}</b> kcal i <b>${r0(b)}</b> g białka · na porcję (${por}) <b>${r0(k / por)}</b> kcal, <b>${r0(b / por)}</b> g białka`;
}
async function zapiszWlasneDanie() {
  const nazwa = (($('#wd-nazwa') || {}).value || '').trim(); if (!nazwa) { pokazToast('Wpisz nazwę dania'); return; }
  wd.nazwa = nazwa; wd.czas = ((($('#wd-czas') || {}).value || '').match(/\d+/) || [''])[0]; wd.kroki = (($('#wd-kroki') || {}).value || '');
  const kroki = wd.kroki.split(/\r?\n/).map(x => x.trim()).filter(Boolean), skl = wd.skl.filter(x => x.ilosc > 0);
  if (!skl.length) { pokazToast('Dodaj choć jeden składnik'); return; }
  const bez = skl.filter(x => !x.znane && !(x.kcal > 0));
  if (bez.length && !(await pytaj(bez.length === 1 ? 'Składnik bez kalorii' : 'Składniki bez kalorii', `${bez.map(x => x.nazwa).join(', ')}: nie znam kalorii. Zapisać danie mimo to?`, 'Zapisz', false))) return;
  if (!kroki.length) kroki.push('Przygotuj składniki i połącz je według własnego pomysłu.');
  const por = TYPY_WLASNE[wd.typ][1], k = sum(skl, x => x.kcal), b = sum(skl, x => x.bialko), id = 'wlasne-' + znorm(nazwa).replace(/[^a-z0-9]+/g, '-').slice(0, 40) + '-' + (Date.now() % 100000);
  const d = { id, typ: wd.typ, porcje: por, kod: null, nazwa, dodane: true, wlasne: true, czas: wd.czas ? wd.czas + ' min' : '', sprzet: '', skladniki: skl.map(x => ({ nazwa: x.nazwa, produkt: x.produkt, ilosc: x.ilosc, jednostka: x.jednostka, kcal: x.kcal, bialko: x.bialko, grupa: null, uwaga: null, kategoria: x.kategoria })), przyprawy: [], razem: { kcal: k, bialko: b }, na_porcje: { kcal: Math.round(k / por), bialko: Math.round(b / por) }, tytul_kcal: Math.round(k / por), tytul_bialko: Math.round(b / por), tylko_wybor: false, weekend: false, warianty: [], kroki, odgrzewanie: null, uwaga: null, wieczorem: [], podzial: wd.typ === 'drugie_on' ? { ona: '—', on: `całość · ${Math.round(k)} kcal`, ona_kcal: null, ona_bialko: null, on_kcal: Math.round(k), on_bialko: Math.round(b) } : {}, zrodlo: ['własne'], wystapienia: [] };
  wlasneDania.push(d); LS.set('wlasneDania', wlasneDania); zapiszListe('wlasneDania');
  const kopia = JSON.parse(JSON.stringify(d)); normalizujPomidory(kopia); normalizujScalone(kopia); normalizujOwoce(kopia); normalizujLyzki(kopia); normalizujPuszki(kopia); dodajDoBazy(kopia);
  wd = null; zamknijOkno(); rysuj(); pokazToast('Danie dodane. Znajdziesz je przy zmianie dania');
}
function widokWlasne() {
  $('#view').innerHTML = `<h1>Własne dania</h1><p class="mute">Dania, które dodaliście sami. Pojawiają się w planie i przy zmianie dania tak jak reszta.</p>
    <button class="btn glowny szeroki" data-wlasne-nowe="1">+ Dodaj własne danie</button>
    ${wlasneDania.length ? wlasneDania.map(d => `<div class="karta wd-kart"><div class="rzad-nag"><div><b>${esc(d.nazwa)}</b><br><span class="mute">${esc(TYPY_WLASNE[d.typ] ? TYPY_WLASNE[d.typ][0] : d.typ)} · ${d.na_porcje.kcal} kcal, ${d.na_porcje.bialko} g białka na porcję${d.czas ? ' · ' + esc(d.czas) : ''}</span></div><button class="btn maly" data-wlasne-usun="${esc(d.id)}">Usuń</button></div></div>`).join('') : '<div class="pusty">' + ILU.gotowanie + '<b>Brak własnych dań</b><span>Dodaj pierwsze: wklej przepis, a policzę kalorie i białko.</span></div>'}`;
}
// ---------- wygląd: auto / jasny / ciemny ----------
// Style ciemne są w regułach @media (prefers-color-scheme: dark): wymuszam motyw, przestawiając warunek tych reguł (zawsze / nigdy / jak system).
function zastosujMotyw() {
  try {
    for (const arkusz of document.styleSheets) {
      if (!arkusz.href || !/(style|marka)\.css/.test(arkusz.href)) continue;
      for (const r of arkusz.cssRules) {
        if (!r.media) continue;
        const mt = r.media.mediaText;
        if ((/prefers-color-scheme: *dark/.test(mt) && !/reduced/.test(mt)) || mt === 'all' || mt === 'not all') r.media.mediaText = motyw === 'ciemny' ? 'all' : motyw === 'jasny' ? 'not all' : '(prefers-color-scheme: dark)';
      }
    }
    document.documentElement.style.colorScheme = motyw === 'ciemny' ? 'dark' : motyw === 'jasny' ? 'light' : '';
    document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.removeAttribute('media'); m.content = motyw === 'ciemny' ? '#0A1022' : motyw === 'jasny' ? '#F2F3F7' : (matchMedia('(prefers-color-scheme: dark)').matches ? '#0A1022' : '#F2F3F7'); });
  } catch (e) { /* motyw nie może blokować aplikacji */ }
}
zastosujMotyw();
// ---------- trasa po sklepie ----------
// Apka uczy się kolejności, w jakiej odhaczacie produkty w sklepie (osobno dla każdego sklepu), i układa następną listę w tej kolejności. Bez gazetek i bez usług zewnętrznych.
function sklepAktywny() {
  if (sklepZak) return sklepZak;
  const z = sklepyZnane();
  return z.length ? z[0] : 'Mój sklep';
}
function sklepyDoWyboru() {
  const l = sklepyZnane().slice();
  Object.keys(trasa).forEach(k => { if (!l.includes(k)) l.push(k); });
  const a = sklepAktywny(); if (!l.includes(a)) l.push(a);
  return l.slice(0, 5);
}
function trasaZapis(klucz, on) {
  const sk = sklepAktywny(), teraz = Date.now();
  if (!sesjaKup || sesjaKup.sklep !== sk || teraz - (sesjaKup.t || 0) > 4 * 36e5) sesjaKup = { sklep: sk, t: teraz, snap: JSON.parse(JSON.stringify(trasa[sk] || {})), kol: [] };
  sesjaKup.t = teraz; sesjaKup.kol = sesjaKup.kol.filter(x => x !== klucz);
  if (on) sesjaKup.kol.push(klucz);
  LS.set('sesjaKup', sesjaKup);
  const n = sesjaKup.kol.length; if (n < 8) return;
  const nowa = Object.assign({}, sesjaKup.snap);
  sesjaKup.kol.forEach((k, i) => { const pr = k.slice(4), r = i / (n - 1); nowa[pr] = nowa[pr] == null ? r : Math.round((0.5 * nowa[pr] + 0.5 * r) * 1000) / 1000; });
  const nowo = !trasa[sk] || Object.keys(trasa[sk]).length < 8;
  trasa[sk] = nowa; LS.set('trasa', trasa); Z([[['trasa', sk], nowa]]);
  if (nowo) pokazToast(`Zapamiętuję kolejność w sklepie: ${sk}`);
}
function trasaUklad(l, sk) {   // zwraca { dzialy: kolejność kodów, r: produkt → pozycja } albo null, gdy za mało danych
  const tr = trasa[sk]; if (trasaTryb !== 'moja' || !tr || Object.keys(tr).length < 8) return null;
  const wynik = {};
  DZIALY.forEach(([kod], i) => {
    const p = (l[kod] || []).map(x => tr[x.produkt]).filter(v => v != null);
    wynik[kod] = p.length ? sum(p, v => v) / p.length : (i + 0.5) / DZIALY.length;
  });
  return { dzialy: DZIALY.map(d => d[0]).sort((a, b) => wynik[a] - wynik[b]), sr: wynik, tr };
}
// ---------- dopasowanie dnia i tygodnia („Opisz tydzień”, „Nie mam czasu”) ----------
// Z tekstu albo jednego przycisku: szybkie dania, bez mięsa, bez gotowania, lekko, goście, nieobecność. Wszystko liczy się na telefonie, bez żadnych usług zewnętrznych.
function minDania(d) {
  const sx = String(d.czas || ''), hm = sx.match(/([0-9]+) *h *([0-9]+) *min/), h = sx.match(/([0-9]+(?:,[0-9]+)?) *h/), m = sx.match(/([0-9]+) *min/);
  const v = hm ? +hm[1] * 60 + +hm[2] : h ? Math.round(parseFloat(h[1].replace(',', '.')) * 60) : m ? +m[1] : null;
  return v || null;
}
const tkDania = d => d._tk || (d._tk = znorm(d.nazwa + ' ' + d.skladniki.map(i => i.nazwa + ' ' + (i.produkt || '')).join(' ')));
const MIESO_RE = /(^|[^a-z0-9])(kurczak|indyk|drob|cwiartki|wieprzow|boczek|kielbas|schab|szynk|zeberk|karkowk|wolowin|poledwic|pulpet|bekon|mielon)/;
const TRYBY = {
  szybko: { et: 'Szybko', ok: (d, slot, o) => { const m = minDania(d), lim = bazaSlotu(slot) === 'ob' ? Math.max(30, o.min || 30) : (o.min || 15); return m == null || m <= lim; } },
  zimno: { et: 'Bez gotowania', ok: d => !/(patelni|garnek|piekarnik|airfryer|blacha|grill|toster|opiekacz|rondel)/i.test(d.sprzet || '') },
  bezMiesa: { et: 'Bez mięsa', ok: d => !MIESO_RE.test(tkDania(d)) },
  bezRyb: { et: 'Bez ryb', ok: d => !GRUPY_WYKL.ryby[1].test(tkDania(d)) },
  lekko: { et: 'Lekko', ok: d => { const m = minDania(d); return (m == null || m <= 35) && !['obiad_sobota', 'obiad_niedziela'].includes(d.typ) && !/frytk|airfryer/i.test(d.nazwa + ' ' + (d.sprzet || '')); } }
};
function dopasujDzien(start, d, tryby, o) {
  const t = tygodnieZapisane().find(x => x.start === start); if (!t) return { zm: [], uw: ['Na ten dzień nie ma planu.'] };
  const w = oblicz({ start, dni: t.dni }, cele()), day = t.dni[d], zm = [], uw = [], akt = Object.keys(tryby || {}).filter(k => tryby[k] && TRYBY[k]);
  if (!akt.length) return { zm, uw };
  const ok = (dish, slot) => akt.every(k => TRYBY[k].ok(dish, slot, o || {}));
  for (const { g, odgrzewane } of w.dni[d].sloty) {
    if (odgrzewane || t.zuz[kluczZ(d, g.slot, start)]) continue;       // odgrzewane z wczoraj albo już zjedzone: nic do zmiany
    if (day.blok && day.blok[g.slot]) { if (!akt.every(k => TRYBY[k].ok(g.dish, g.slot, o || {}))) uw.push(`${nazwaSlotu(g.slot)}: zablokowane, więc zostaje bez zmian.`); continue; }
    if (g.slot === 'ob' && day.ob2) { if (!ok(g.dish, g.slot)) uw.push('Obiad na dwa dni zostawiam bez zmian (garnek jest na dwa dni).'); continue; }
    if (ok(g.dish, g.slot)) continue;
    const kto = osobySlotu(g.slot), pula = puleDlaSlotu(day, g.slot, g.dish);
    let kand = pula.filter(x => x.id !== g.dish.id && !ukryte(x.id) && dopuszcza(x, kto) && ok(x, g.slot) && (g.slot !== 'm13on' || !x.tylko_wybor));
    const tenSam = kand.filter(x => x.typ === g.dish.typ); if (tenSam.length) kand = tenSam;
    if (!kand.length) { uw.push(`${nazwaSlotu(g.slot)}: w bazie nie ma dania spełniającego te warunki.`); continue; }
    const dens = x => x.razem.bialko / x.razem.kcal, d0 = dens(g.dish);
    kand.sort((a, b) => Math.abs(dens(a) - d0) - Math.abs(dens(b) - d0));
    zm.push({ slot: g.slot, stary: g.dish, nowy: los(kand.slice(0, 3)), ratio: g.P / g.K });
  }
  return { zm, uw };
}
const DNI_PREF = [['poniedzia', 0], ['wtor', 1], ['srod', 2], ['czwart', 3], ['piat', 4], ['sobot', 5], ['niedziel', 6]], DNI_EX = { pon: 0, wt: 1, sr: 2, czw: 3, pt: 4, sob: 5, nd: 6, niedz: 6 };
function rozumiemTekst(txt) {
  const t = znorm(txt), dzis = isoDzis(), tyg = tygodnieZapisane();
  const wszystkie = tyg.flatMap(w => [0, 1, 2, 3, 4, 5, 6].map(d => ({ start: w.start, d, iso: dodajDni(w.start, d) })));
  const poIso = iso => wszystkie.find(x => x.iso === iso) || null;
  const nastepny = idx => wszystkie.filter(x => x.d === idx && x.iso >= dzis).sort((a, b) => a.iso.localeCompare(b.iso))[0] || null;
  const akcje = [], brakDni = [];
  let poprz = [];
  const idxDnia = wd => { if (DNI_EX[wd] !== undefined) return DNI_EX[wd]; for (const [pr, i] of DNI_PREF) if (wd.startsWith(pr)) return i; return null; };
  for (const kl of t.split(/[,;.]+| a /)) {
    const sl = kl.split(/[^a-z0-9]+/).filter(Boolean), cele_ = new Map(), brakKl = [], dodaj = x => { if (x) cele_.set(x.iso, x); }, dzien = i => { const x = nastepny(i); if (x) dodaj(x); else brakKl.push(DNI[i]); };
    const zakres = kl.match(/od ([a-z]+) do ([a-z]+)/);      // „od poniedziałku do środy”
    if (zakres) { const ia = idxDnia(zakres[1]), ib = idxDnia(zakres[2]); if (ia !== null && ib !== null) for (let i = ia, k = 0; k < 7; k++, i = (i + 1) % 7) { dzien(i); if (i === ib) break; } }
    sl.forEach(wd => {
      if (DNI_EX[wd] !== undefined) dzien(DNI_EX[wd]);
      else for (const [pr, i] of DNI_PREF) if (wd.startsWith(pr)) dzien(i);
      if (wd === 'dzis' || wd === 'dzisiaj') dodaj(poIso(dzis));
      if (wd === 'jutro') dodaj(poIso(dodajDni(dzis, 1)));
      if (wd === 'pojutrze') dodaj(poIso(dodajDni(dzis, 2)));
    });
    if (/weekend/.test(kl)) { dodaj(nastepny(5)); dodaj(nastepny(6)); }
    if (/caly tydzien|kazdy dzien|codziennie/.test(kl)) wszystkie.filter(x => x.iso >= dzis && x.iso <= dodajDni(dzis, 6)).forEach(dodaj);
    if (/w tygodniu|robocze|dni robocze/.test(kl)) wszystkie.filter(x => x.iso >= dzis && x.iso <= dodajDni(dzis, 6) && x.d <= 4).forEach(dodaj);
    const tr = {}, o = {};
    if (/szybk|malo czasu|nie mam czasu|spiesz/.test(kl)) { tr.szybko = true; const m = kl.match(/do ([0-9]+) min/); if (m) o.min = +m[1]; }
    if (/bez gotowania|na zimno|zimn|nie chce gotowac|nie gotuj|bez kuchni/.test(kl)) tr.zimno = true;
    if (/lekk/.test(kl)) tr.lekko = true;
    if (/wegetarian|bez miesa|bezmies/.test(kl)) { tr.bezMiesa = true; if (/wegetarian|bez ryb/.test(kl)) tr.bezRyb = true; }
    if (/bez ryb|nie chce ryb|bez rybn/.test(kl)) tr.bezRyb = true;
    let nb = null;
    if (/wyjezdz|wyjazd|nie ma nas|nas nie ma|nie bedzie nas/.test(kl)) nb = { ona: true, on: true };
    else if (/bez niego|nie ma go|jego nie ma|on nie je/.test(kl)) nb = { ona: false, on: true };
    else if (/bez niej|nie ma jej|jej nie ma|ona nie je/.test(kl)) nb = { ona: true, on: false };
    let go = null; const mg = kl.match(/([0-9]+) *(osob|gosc)|gosc[a-z]* *([0-9]+)/);
    if (mg) go = +(mg[1] || mg[3]); else if (/gosc/.test(kl)) go = 2;
    const cos = Object.keys(tr).length || nb || go != null;
    if (!cos) { if (cele_.size) poprz = [...cele_.values()]; continue; }
    brakKl.forEach(x => { if (!brakDni.includes(x)) brakDni.push(x); });
    if (!cele_.size && brakKl.length) continue;      // wymieniony dzień nie ma jeszcze planu: nie przenoszę zmiany na dziś
    let cel = [...cele_.values()]; if (!cel.length) cel = poprz.length ? poprz : [poIso(dzis)].filter(Boolean);
    if (cele_.size) poprz = cel;
    cel.forEach(c => akcje.push({ start: c.start, d: c.d, iso: c.iso, tryby: tr, min: o.min, goscie: go, nb }));
  }
  akcje.brakDni = brakDni;
  return akcje;
}
function oknoDopasuj(akcje) {
  if (!akcje.length) { pokazToast(akcje.brakDni && akcje.brakDni.length ? `Na ${akcje.brakDni.map(x => x.toLowerCase()).join(', ')} nie ma jeszcze planu. Ułóż najpierw następny tydzień.` : 'Nie rozumiem. Spróbuj np.: „wtorek lekki, piątek bez mięsa”'); return; }
  const prop = akcje.map(a => Object.assign({}, a, dopasujDzien(a.start, a.d, a.tryby, a)));
  window._dop = prop;
  const ile = sum(prop, a => a.zm.length), zmienia = prop.some(a => a.zm.length || a.nb || a.goscie != null);
  const kart = prop.map(a => {
    const et = Object.keys(a.tryby).filter(k => TRYBY[k]).map(k => TRYBY[k].et + (k === 'szybko' && a.min ? ` do ${a.min} min` : '')).concat(a.nb ? [a.nb.ona && a.nb.on ? 'Wyjazd (nikogo nie ma)' : a.nb.on ? 'Bez niego' : 'Bez niej'] : []).concat(a.goscie != null ? [`${a.goscie} ${mn(a.goscie, 'gość', 'gości', 'gości')} na obiad`] : []);
    return `<div class="karta dop-kart"><div class="dop-gora"><b>${DNI[a.d]}</b><span>${krotkaData(a.iso)}</span></div><div class="dop-tagi">${et.map(x => `<span class="dop-tag">${esc(x)}</span>`).join('')}</div>
      ${a.zm.map(z => `<div class="dop-zm"><small>${esc(nazwaSlotu(z.slot))}</small>${Obr.html(z.nowy)}<div><s>${esc(z.stary.nazwa)}${minDania(z.stary) ? ` · ${minDania(z.stary)} min` : ''}</s><b><span class="dop-str" aria-label="zmiana na">→</span> ${esc(z.nowy.nazwa)}${minDania(z.nowy) ? ` <em>${minDania(z.nowy)} min</em>` : ''}</b></div></div>`).join('')}
      ${a.uw.map(u => `<p class="mute dop-uw">${esc(u)}</p>`).join('')}
      ${!a.zm.length && !a.uw.length && Object.keys(a.tryby).length ? '<p class="mute dop-uw">Ten dzień już pasuje, nic nie trzeba zmieniać.</p>' : ''}</div>`;
  }).join('');
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Dopasowanie planu</h2><button class="btn maly" data-zamknij>Anuluj</button></div>
    <p class="mute">Kalorie i białko zostają takie same, zmieniają się tylko dania.${akcje.some(a => a.tryby && a.tryby.szybko) ? ' „Szybko”: śniadania i drugie śniadania do 15 min, obiad do 30 min.' : ''}</p>${akcje.brakDni && akcje.brakDni.length ? `<p class="ostrz-txt">Pomijam: ${esc(akcje.brakDni.map(x => x.toLowerCase()).join(', '))} (nie ma jeszcze planu na te dni).</p>` : ''}${kart}
    <div class="okno-dol"><button class="btn glowny szeroki" data-dop-ok="1" ${zmienia ? '' : 'disabled'}>${ile ? `Zastosuj (${ile} ${mn(ile, 'zmiana', 'zmiany', 'zmian')})` : 'Zastosuj'}</button></div>`;
  $('#modal').hidden = false;
}
function zastosujDopasowanie() {
  const prop = window._dop || []; if (!prop.length) return;
  const sn = snapStanu();
  const orig = plan.start, wg = {}, wT = otwartyTyg, wD = otwartyDzien; let n = 0;
  prop.forEach(a => { (wg[a.start] = wg[a.start] || []).push(a); });
  for (const [start, lista] of Object.entries(wg)) {
    if (plan.start !== start) { if (inny && inny.start === start) przelaczTydzien(); else continue; }
    for (const a of lista) {
      const day = plan.dni[a.d];
      if (a.nb) { day.nb = a.nb; Z([[['dni', a.d, 'nb'], day.nb]]); }
      if (a.goscie != null) { day.gosc = Math.max(0, Math.min(12, a.goscie)); Z([[['dni', a.d, 'gosc'], day.gosc]]); }
      for (const z of a.zm) { ustawDanie(a.d, z.slot, z.nowy.id, z.ratio); n++; }
    }
    LS.set('plan', plan);
  }
  if (plan.start !== orig && inny && inny.start === orig) przelaczTydzien();
  window._dop = null; zamknijOkno();
  if (zakladka === 'tydzien') { otwartyTyg = wT; otwartyDzien = wD; } else otwartyDzien = null;   // w Planie zostaję na oglądanym dniu
  rysuj();
  toastCofnij(n ? `Zmieniono ${n} ${mn(n, 'posiłek', 'posiłki', 'posiłków')}` : 'Zapisano ustawienia dnia', sn);
}
function oknoOpisz() {
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Opisz tydzień</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>${kartaOpisTygodnia(true)}`;
  $('#modal').hidden = false; setTimeout(() => { const i = $('#dop-tekst'); if (i) i.focus(); }, 120);
}
let dopOtw = false;
function kartaOpisTygodnia(otwarta) {
  if (!dopOtw && !otwarta) return `<button class="kafel dop-zwin" data-dop-pokaz="1"><span class="kafel-ik"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"/></svg></span><span class="kafel-tx"><b>Opisz tydzień</b><small>np. „wtorek lekki, piątek bez mięsa, sobota goście”</small></span><span class="kafel-str">${IK.prawo}</span></button>`;
  const ex = ['wtorek lekki', 'piątek bez mięsa', 'sobota goście 4 osoby', 'środa nie mam czasu'];
  return `<div class="karta dop-karta"><b>Opisz tydzień</b><p class="mute" style="margin:4px 0 10px">Napisz po swojemu, a dopasuję dania (kalorie zostają).</p>
    <div class="lod-rzad"><input id="dop-tekst" type="text" autocomplete="off" placeholder="np. piątek bez mięsa"><button class="btn glowny maly" data-dop-tekst="1">Dopasuj</button></div>
    <div class="chips" style="margin-top:10px">${ex.map(x => `<button class="chip" data-dop-przyklad="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>`;
}
// ---------- świeżość produktów w lodówce ----------
// Aplikacja nie zakłada, że jedzenie w lodówce się psuje (żadnych terminów ani listy do zużycia): co jest w lodówce, jest dobre, dopóki sami tego nie wyrzucicie.
function swiezosc(prod) { return null; }
const swiezoscTxt = f => f.po ? `po terminie o ${-f.zostalo} ${mn(-f.zostalo, 'dzień', 'dni', 'dni')}` : f.zostalo === 0 ? 'zużyj dziś' : f.zostalo === 1 ? 'zużyj do jutra' : `jeszcze ok. ${f.zostalo} ${mn(f.zostalo, 'dzień', 'dni', 'dni')}`;
// Plan i tak zje produkt w terminie (okno: do dnia ważności + 1 doba)? Wtedy nie ma sensu go przypominać w „Do zużycia”.
function przelaczMroz(p) {
  if (lodMroz[p]) { delete lodMroz[p]; lodData[p] = isoDzis(); Z([[['lodMroz', p], undefined], [['lodData', p], lodData[p]]]); pokazToast('Rozmrożone: ' + p); }
  else { lodMroz[p] = true; Z([[['lodMroz', p], true]]); pokazToast('Do zamrażarki: ' + p); }
  LS.set('lodMroz', lodMroz); LS.set('lodData', lodData);
}
// Kalorie i białko produktu z przepisów (proporcja z dowolnego dania, w którym występuje w tej samej jednostce).
function kcalProd(prod, u, q) { for (const d of DB.dania.values()) for (const i of d.skladniki) if (i.produkt === prod && i.ilosc && i.jednostka === u && i.kcal != null) return { k: i.kcal / i.ilosc * q, b: (i.bialko || 0) / i.ilosc * q }; return null; }
// Okno po kliknięciu produktu z „Do zużycia”: zużyty (znika z lodówki i listy), do zamrażarki albo dodany do dzisiejszego posiłku (kalorie i białko liczą się do dnia, składnik schodzi z lodówki).
function oknoDZ(prod) {
  const us = Object.entries(lodowka[prod] || {}).filter(([, q]) => q >= 0.5), f = swiezosc(prod), dz = isoDzis(), d = Math.round((new Date(dz + 'T12:00:00') - new Date(plan.start + 'T12:00:00')) / 864e5), ok = d >= 0 && d <= 6;
  if (!us.length) { pokazToast('Tego już nie ma w lodówce'); return; }
  const w = ok ? oblicz(plan, cele()) : null, sl = ok ? w.dni[d].sloty.filter(({ g, odgrzewane }) => !odgrzewane && !zuzyte[kluczZ(d, g.slot)]).map(({ g }) => g) : [], [u0, q0] = us[0];
  window._dzSl = sl; const osSl = g => OS.filter(p => !nieob(plan.dni[d], p) && g.porcje.some(x => x.d === d && x.p === p));
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>${esc(prod)}</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
    <p class="mute">W lodówce: <b>${us.map(([u, q]) => esc(fmtStan(q, u))).join(', ')}</b>${f ? ' · ' + esc(swiezoscTxt(f)) : ''}</p>
    <button class="btn glowny szeroki" data-dz-uz="${esc(prod)}">Zużyte — usuń z lodówki</button>
    <button class="btn szeroki" data-dz-zam="${esc(prod)}" style="margin-top:8px">Zamroź (nie liczę terminu)</button>
    ${ok ? `<h3 style="margin-top:18px">Dodaj do dzisiejszego posiłku</h3><p class="mute">Kalorie i białko doliczę do dnia, a składnik zdejmę z lodówki. Kolejne dzisiejsze posiłki będą odpowiednio mniejsze.</p>
    <label class="pole"><span>Do którego dania</span><select id="dz-sl">${sl.map((g, i) => `<option value="${i}">${esc((poraG(g) || '').split(' · ')[1] || g.slot)}: ${esc(g.dish.nazwa)}</option>`).join('')}<option value="-1">Osobno, poza planem</option></select></label>
    <div class="poza-osoby">${OS.filter(p => !nieob(plan.dni[d], p)).map(p => `<div class="poza-os ${p}"><label class="poza-et"><input type="checkbox" data-dz-os="${p}" ${sl.length && osSl(sl[0]).includes(p) ? 'checked' : ''}><span>${ETY[p]}</span></label></div>`).join('')}</div>
    <div class="dwa"><label class="pole"><span>Ile (${esc(u0)})</span><input id="dz-q" type="text" inputmode="decimal" value="${String(Math.round(q0 * 10) / 10).replace('.', ',')}"></label><label class="pole"><span>kcal (puste = policzę)</span><input id="dz-k" type="text" inputmode="decimal" placeholder="auto"></label></div>
    <button class="btn glowny szeroki" data-dz-dodaj="${esc(prod)}|${esc(u0)}" style="margin-top:10px">Dodaj do dnia i zdejmij z lodówki</button>` : ''}`;
  const sel = $('#dz-sl'); if (sel) sel.onchange = () => { const g = sl[+sel.value], os = g ? osSl(g) : OS; document.querySelectorAll('[data-dz-os]').forEach(c => { c.checked = os.includes(c.dataset.dzOs); }); };
  $('#modal').hidden = false;
}
function zapiszDZ(prod, u) {
  const dz = isoDzis(), d = Math.round((new Date(dz + 'T12:00:00') - new Date(plan.start + 'T12:00:00')) / 864e5); if (d < 0 || d > 6) { pokazToast('Na dziś nie ma planu'); return; }
  const day = plan.dni[d], q = liczbaZ(($('#dz-q') || {}).value || '0'), os = [...document.querySelectorAll('[data-dz-os]:checked')].map(x => x.dataset.dzOs);
  if (!(q > 0)) { pokazToast('Wpisz ilość'); return; } if (!os.length) { pokazToast('Zaznacz, kto zjadł'); return; }
  const est = kcalProd(prod, u, q), kv = liczbaZ(($('#dz-k') || {}).value || '0'), kcal = kv > 0 ? kv : est ? est.k : 0;
  if (!(kcal > 0)) { pokazToast('Wpisz kalorie'); return; }
  const b = est && est.k > 0 ? est.b * kcal / est.k : 0, si = +($('#dz-sl') || { value: -1 }).value, g = si >= 0 ? (window._dzSl || [])[si] : null, nazwa = prod + (g ? ' (do: ' + g.dish.nazwa + ')' : ' (poza planem)');
  const sn = snapStanu(), w = oblicz(plan, cele());
  const przed = (lodowka[prod] || {})[u] || 0;
  if (przed > 0) zmienLodowke(prod, u, -Math.min(q, przed));
  const zdjete = przed - ((lodowka[prod] || {})[u] || 0);
  for (const p of os) {
    const sl = w.dni[d].sloty.filter(({ g: gg, odgrzewane }) => !odgrzewane && !zuzyte[kluczZ(d, gg.slot)] && gg.porcje.some(x => x.d === d && x.p === p) && (!g || gg.slot !== g.slot)).map(({ g: gg }) => gg.slot);
    day.poza = day.poza || {}; (day.poza[p] = day.poza[p] || []).push(Object.assign({ n: nazwa, k: Math.round(kcal / os.length), b: Math.round(b / os.length * 10) / 10, sl, t: Date.now() }, zdjete > 0 ? { z: { p: prod, u, q: Math.round(zdjete / os.length * 1000) / 1000 } } : {}));
  }
  LS.set('plan', plan); Z([[['dni', d, 'poza'], day.poza]]); zamknijOkno(); otwartyDzien = d; rysuj();
  toastCofnij('Dodane do dnia, zdjęte z lodówki: ' + prod, sn);
}
function planZjadaWTerminie(pr, f, w) {
  const t = new Date(); t.setHours(12, 0, 0, 0); const od = Math.round((t - dataDnia(0)) / 864e5); if (od > 6 || f.po) return false;
  const od0 = Math.max(od, 0), doD = od0 + Math.max(f.zostalo, 0) + 1, plan_ = {};
  for (const g of w.garnki) {
    const dniG = dniGarnka(g); if (dniG.some(dd => zuzyte[kluczZ(dd, g.slot)])) continue;
    const przyszle = dniG.filter(dd => dd >= od0 && dd <= doD); if (!przyszle.length) continue;
    const fr = sum(przyszle, dd => udzialDnia(g, dd));
    for (const [p, , q, u] of skladGarnka(g)) if (p === pr) plan_[u] = (plan_[u] || 0) + zuzycieProd(p, q, u, fr);
  }
  const us = Object.entries(lodowka[pr] || {}).filter(([, q]) => q >= 0.5); return us.length > 0 && us.every(([u, q]) => (plan_[u] || 0) >= q * 0.9);
}
function doZuzycia() { let w = null; return Object.keys(lodowka).map(pr => ({ pr, f: swiezosc(pr) })).filter(x => { if (!x.f || !x.f.pilne) return false; w = w || oblicz(plan, cele()); return !planZjadaWTerminie(x.pr, x.f, w); }).sort((a, b) => a.f.zostalo - b.f.zostalo); }
// ---------- wykresy trendów ----------
function wykresSlupki(wart, et, kolor, fmt) {
  const w = 300, h = 86, n = wart.length, mx = Math.max(...wart, 1), sz = Math.min(34, (w - 10) / n - 8);
  return `<svg viewBox="0 0 ${w} ${h + 22}" class="wykres" role="img" aria-label="Wykres słupkowy">${wart.map((v, i) => { const x = 6 + i * ((w - 12) / n) + ((w - 12) / n - sz) / 2, bh = Math.max(2, v / mx * h); return `<rect x="${x.toFixed(1)}" y="${(h - bh + 4).toFixed(1)}" width="${sz.toFixed(1)}" height="${bh.toFixed(1)}" rx="5" fill="${kolor}" opacity="${i === n - 1 ? 1 : .55}"/><text x="${(x + sz / 2).toFixed(1)}" y="${h + 18}" text-anchor="middle" font-size="9.5" fill="currentColor" opacity=".7">${esc(et[i])}</text><text x="${(x + sz / 2).toFixed(1)}" y="${(h - bh).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor">${esc(fmt(v))}</text>`; }).join('')}</svg>`;
}
function wykresLinie(serie, et, fmt) {
  const w = 300, h = 86, n = et.length, wsz = serie.flatMap(x => x.w.filter(v => v != null)), mn_ = Math.min(...wsz, 90), mx_ = Math.max(...wsz, 110), px = i => 14 + i * ((w - 28) / Math.max(1, n - 1)), py = v => 6 + (1 - (v - mn_) / ((mx_ - mn_) || 1)) * h;
  return `<svg viewBox="0 0 ${w} ${h + 22}" class="wykres" role="img" aria-label="Wykres liniowy"><line x1="8" x2="${w - 8}" y1="${py(100).toFixed(1)}" y2="${py(100).toFixed(1)}" stroke="currentColor" opacity=".25" stroke-dasharray="3 4"/><text x="${w - 8}" y="${(py(100) - 3).toFixed(1)}" text-anchor="end" font-size="9" fill="currentColor" opacity=".6">cel</text>${serie.map(x => { const pts = x.w.map((v, i) => v == null ? null : [px(i), py(v)]).filter(Boolean); return pts.length ? `<polyline points="${pts.map(q => q.map(z => z.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${x.kolor}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>${pts.map(q => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="3.2" fill="${x.kolor}"/>`).join('')}` : ''; }).join('')}${et.map((e, i) => `<text x="${px(i).toFixed(1)}" y="${h + 18}" text-anchor="middle" font-size="9.5" fill="currentColor" opacity=".7">${esc(e)}</text>`).join('')}</svg>`;
}
function kartaTrendow(lista) {
  const dane = lista.slice(-8).map(x => ({ et: (d => `${new Date(d + 'T12:00:00').getDate()}.${String(new Date(d + 'T12:00:00').getMonth() + 1).padStart(2, '0')}`)(x.start), o: x.o || zbierzTydzien(x.t) })).filter(x => x.o.posilkow);
  if (dane.length < 2) return '';
  const et = dane.map(x => x.et), proc = dane.map(x => Math.round(x.o.zjedzone / x.o.posilkow * 100)), kc = p => dane.map(x => x.o.kcal[p] != null && x.o.cel[p] ? Math.round(x.o.kcal[p] / x.o.cel[p] * 100) : null);
  return `<h2>Trendy</h2><div class="karta"><b>Zjedzone posiłki (% planu)</b>${wykresSlupki(proc, et, 'var(--zielony2)', v => v + '%')}</div>
    <div class="karta"><b>Kalorie względem celu (%)</b><div class="wykres-leg"><span class="ona">ONA</span><span class="on">ON</span></div>${wykresLinie([{ w: kc('ona'), kolor: 'var(--ona)' }, { w: kc('on'), kolor: 'var(--on)' }], et, v => v + '%')}</div>`;
}
// Słupki dzień po dniu: wysokość = zjedzone, kreska = cel dnia, kolor = czy w celu. klucz: 'kcal' albo 'b' (białko).
function wykresTydzien(o, p, klucz) {
  const ck = klucz === 'kcal' ? 'cel' : 'bc', dane = o.dni.map(x => ({ v: x[klucz][p], c: x[ck][p] })), ma = dane.filter(x => x.v != null && x.c);
  if (!ma.length) return '';
  const w = 300, h = 92, n = 7, krok = (w - 12) / n, sz = Math.min(26, krok - 8), mx = Math.max(...ma.map(x => Math.max(x.v, x.c * 1.15)), 1), y = v => h - v / mx * h + 14;
  const kol = r => klucz === 'kcal' ? (r > 1.1 ? 'var(--ostrz)' : r < 0.85 ? 'var(--on)' : 'var(--zielony2)') : (r < 0.85 ? 'var(--on)' : 'var(--zielony2)');
  return `<svg viewBox="0 0 ${w} ${h + 34}" class="wykres wykres-dni" role="img" aria-label="${klucz === 'kcal' ? 'Kalorie' : 'Białko'} dzień po dniu">${dane.map((x, i) => {
    const x0 = 6 + i * krok + (krok - sz) / 2, et = `<text x="${(x0 + sz / 2).toFixed(1)}" y="${h + 30}" text-anchor="middle" font-size="9.5" fill="currentColor" opacity=".7">${esc(DNI_KR[i])}</text>`;
    if (x.v == null || !x.c) return `<rect x="${x0.toFixed(1)}" y="${h + 12}" width="${sz.toFixed(1)}" height="2.5" rx="1.2" fill="currentColor" opacity=".18"/>${et}`;
    const r = x.v / x.c, top = y(x.v), bh = Math.max(3, h + 14 - top);
    return `<rect class="sl" style="--i:${i}" x="${x0.toFixed(1)}" y="${top.toFixed(1)}" width="${sz.toFixed(1)}" height="${bh.toFixed(1)}" rx="6" fill="${kol(r)}"><title>${DNI_KR[i]}: ${x.v} / ${x.c} ${klucz === 'kcal' ? 'kcal' : 'g'}</title></rect><line x1="${(x0 - 4).toFixed(1)}" x2="${(x0 + sz + 4).toFixed(1)}" y1="${y(x.c).toFixed(1)}" y2="${y(x.c).toFixed(1)}" stroke="currentColor" stroke-width="1.4" stroke-dasharray="3 2.5" opacity=".55"/><text x="${(x0 + sz / 2).toFixed(1)}" y="${(top - 3.5).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor">${Math.round(r * 100)}%</text>${et}`;
  }).join('')}</svg>`;
}
function kartyDni(o) {
  if (!o.dni || !o.dni.some(x => x.z > 0 || OS.some(p => x.kcal[p] != null))) return '';
  const pas = `<div class="karta ps-dni"><b>Posiłki dzień po dniu</b><div class="ps-kolumny">${o.dni.map((x, d) => `<div class="ps-dz ${x.n && x.z === x.n ? 'pelny' : ''}"><div class="ps-kr">${Array.from({ length: x.n }, (_, k) => `<i class="${k < x.z ? 'zj' : ''}" style="--k:${k}"></i>`).join('')}</div><span class="ps-dz-et">${DNI_KR[d]}</span><small>${x.z}/${x.n}</small></div>`).join('')}</div></div>`;
  const osoby = OS.map(p => { const k = wykresTydzien(o, p, 'kcal'), b = wykresTydzien(o, p, 'b'); return k ? `<div class="karta ps-wyk ${p}"><div class="ps-wyk-gora"><b>${ETY[p]}</b><span class="wykres-leg2"><i class="zg"></i>w celu <i class="am"></i>ponad <i class="bl"></i>poniżej <i class="kr"></i>cel dnia</span></div><small class="mute">Kalorie dzień po dniu</small>${k}${b ? `<small class="mute">Białko dzień po dniu</small>${b}` : ''}</div>` : ''; }).join('');
  return `<h2>Dzień po dniu</h2>${pas}${osoby}`;
}
// ---------- podsumowanie tygodnia ----------
// Co się faktycznie stało w tygodniu: ile posiłków zjedzonych, średnio kcal i białka (tylko z dni z odhaczonym jedzeniem), zmiana wagi, ulubione danie.
function zbierzTydzien(t) {
  const c = cele(), w = oblicz({ start: t.start, dni: t.dni }, c), zj = (d, g) => !!t.zuz[kluczZ(d, g.slot, t.start)];
  const koniec = dodajDni(t.start, 6), o = { start: t.start, posilkow: 0, zjedzone: 0, dniZ: 0, kcal: {}, b: {}, cel: {}, bCel: {}, waga: {}, ulub: null };
  OS.forEach(p => { o.kcal[p] = []; o.b[p] = []; o.cel[p] = []; o.bCel[p] = []; });
  o.dni = w.dni.map(x => ({ z: 0, n: x.sloty.length, kcal: {}, b: {}, cel: {}, bc: {} }));
  w.dni.forEach((x, d) => {
    const jedz = x.sloty.filter(({ g }) => zj(d, g));
    // przyszłych posiłków nie liczę: w mianowniku są te, których pora minęła, i te już zjedzone
    const iso = dodajDni(t.start, d), dzis = isoDzis(), godz = new Date().getHours();
    const byly = x.sloty.filter(({ g }) => zj(d, g) || iso < dzis || (iso === dzis && (GODZ[g.slot] || 12) <= godz)).length;
    o.posilkow += byly; o.dni[d].n = byly; o.zjedzone += jedz.length; o.dni[d].z = jedz.length;
    const pozaD = OS.some(p => pozaKcal(t.dni[d], p) > 0);
    if (!jedz.length && !pozaD) return; o.dniZ++;
    if (iso > dzis || (iso === dzis && jedz.length < x.sloty.length)) return;   // dzień w trakcie nie wchodzi do średnich ani słupków („X% poniżej celu” byłoby fałszem)
    for (const p of OS) {
      if (nieob(t.dni[d], p)) continue;
      const dos = g => (g.dosypka && p === 'on' ? g.dosypka : { kcal: 0, b: 0 });
      const kv = sum(jedz, ({ g }) => sum(g.porcje.filter(q => q.d === d && q.p === p), q => q.kcal + dos(g).kcal)) + pozaKcal(t.dni[d], p) + (shakeAkt(t.dni[d], p) && shakeZ(t.dni[d], p) ? DB.shake[p].kcal : 0), bv = sum(jedz, ({ g }) => sum(g.porcje.filter(q => q.d === d && q.p === p), q => q.b + dos(g).b)) + sum((t.dni[d].poza && t.dni[d].poza[p]) || [], e => e.b || 0) + (shakeAkt(t.dni[d], p) && shakeZ(t.dni[d], p) ? DB.shake[p].bialko : 0), bz = bazaDnia({ start: t.start, dni: t.dni }, cele(), d, p), cv = bz ? bz.kcal : x[p].kcal, bcv = bz ? bz.b : x[p].b;
      o.kcal[p].push(kv); o.b[p].push(bv); o.cel[p].push(cv); o.bCel[p].push(bcv);
      Object.assign(o.dni[d], { kcal: Object.assign(o.dni[d].kcal, { [p]: Math.round(kv) }), b: Object.assign(o.dni[d].b, { [p]: Math.round(bv) }), cel: Object.assign(o.dni[d].cel, { [p]: Math.round(cv) }), bc: Object.assign(o.dni[d].bc, { [p]: Math.round(bcv) }) });
    }
  });
  const sr = a => a.length ? sum(a, v => v) / a.length : null;
  for (const p of OS) {
    o.kcal[p] = sr(o.kcal[p]); o.b[p] = sr(o.b[p]); o.cel[p] = sr(o.cel[p]); o.bCel[p] = sr(o.bCel[p]);
    const e = Object.entries(waga[p] || {}).filter(([d]) => d >= dodajDni(t.start, -3) && d <= dodajDni(koniec, 3)).sort();
    o.waga[p] = e.length >= 2 ? Math.round((e[e.length - 1][1] - e[0][1]) * 10) / 10 : null;
  }
  const lub = {}; for (const [id, v] of Object.entries(rat)) { const m = Math.max(0, ...OS.map(p => (v[p] && v[p].t && String(v[p].t).slice(0, 10) >= t.start && String(v[p].t).slice(0, 10) <= koniec ? v[p].v : 0))); if (m >= 8) lub[id] = m; }
  const id0 = Object.keys(lub).sort((a, b) => lub[b] - lub[a])[0]; if (id0 && DB.dania.has(id0)) o.ulub = DB.dania.get(id0).nazwa;
  return o;
}
function zapiszHistorie() {
  if (!plan || !DB.dania.size) return;
  let zm = false;
  for (const t of tygodnieZapisane()) {
    if (dodajDni(t.start, 6) >= isoDzis() || historia.some(h => h.start === t.start)) continue;
    try { const o = zbierzTydzien(t); if (o.zjedzone > 0) { historia.push(o); zm = true; } } catch (e) { /* tydzień z nieznanym daniem */ }
  }
  if (zm) { historia = historia.sort((a, b) => a.start.localeCompare(b.start)).slice(-12); LS.set('historia', historia); Z([[['historia'], historia]]); }
}
let podsumStart = '';
// Plan dzień po dniu (wyblakłe słupki), zanim cokolwiek jest zjedzone albo zanim skończy się pierwszy dzień.
function planSlupki(w, c, t) {
  return OS.map(p => { const b = w.dni.filter((x, d) => !nieob(t.dni[d], p)).map(x => r0(x[p].b)); if (!b.length) return '';
    const od = Math.min(...b), do_ = Math.max(...b);
    return `<div class="karta ps-wyk plan ${p}"><b>${ETY[p]} · białko w planie</b><p class="mute">${od === do_ ? od : od + '–' + do_} g dziennie, cel to co najmniej ${r0(c[p].bMin)} g. Wykres pokażę po zakończonym dniu.</p></div>`; }).join('');
}
function wagaTygodnia() {
  const l = OS.map(p => ({ p, e: Object.entries(waga[p] || {}).sort() })).filter(x => x.e.length >= 2);
  return l.length ? `<button class="karta ps-waga" data-tab="waga"><b>Trend wagi</b>${l.map(({ p, e }) => { const tr = trendWagi(p), v = tr && !tr.zaMalo ? tr.tydz : tempoWagi(p); return `<span class="${p}"><i>${ETY[p]}</i>${iskraWagi(e)}<em>${v == null ? kgTxt(e[e.length - 1][1]) + ' kg' : (v > 0 ? '+' : '') + v.toFixed(2).replace('.', ',').replace('-', '−') + ' kg/tydz.'}</em></span>`; }).join('')}</button>` : '';
}
// Jedno zdanie „co się zmieniło” względem poprzedniego zapisanego tygodnia.
function coSieZmienilo(o) {
  const pop = historia.filter(h => h.start < o.start && h.posilkow).pop(); if (!pop || !o.posilkow) return '';
  const r = Math.round(o.zjedzone / o.posilkow * 100) - Math.round(pop.zjedzone / pop.posilkow * 100);
  return Math.abs(r) < 5 ? 'Trzymacie ten sam poziom co w poprzednim tygodniu.' : r > 0 ? `Zjedliście z planu o ${r} punktów procentowych więcej niż w poprzednim tygodniu.` : `Zjedliście z planu o ${-r} punktów procentowych mniej niż w poprzednim tygodniu.`;
}
function planTygodniaHtml(t) {
  const c = cele(), w = oblicz({ start: t.start, dni: t.dni }, c);
  const sr = (p, pole) => sredniaOsoby(w, p, pole);
  const zPowt = w.garnki.filter(g => dniGarnka(g).length > 1).length;
  const koszt = sum(w.garnki, g => { const k = zTygodniem(t, () => kosztDania(g)); return k ? k.zl : 0; });
  const obiady = [0, 1, 2, 3, 4, 5, 6].map(d => { const sl = w.dni[d].sloty.find(({ g }) => bazaSlotu(g.slot) === 'ob'); return sl ? `<div class="ps-ob"><b>${DNI_P[d]}</b>${Obr.html(sl.g.dish)}<span>${esc(sl.g.dish.nazwa)}${sl.odgrzewane ? '<small>odgrzewasz</small>' : ''}</span></div>` : ''; }).join('');
  return `<div class="ps-hero ps-plan"><span class="ps-hero-et">W planie na ten tydzień</span><div class="ps-plan-os">${OS.filter(p => obecneDni(t, p).length).map(p => `<div class="${p}"><i>${ETY[p]}</i><b>${r0(sr(p, 'kcal'))}</b><small>kcal dziennie</small><small>${r0(sr(p, 'b'))} g białka, cel ${c[p].bMin} g</small></div>`).join('')}</div><p class="ps-ocena">Zaznaczaj „zjedzone”, a tu pojawi się, jak Wam idzie.</p></div>
    ${planSlupki(w, c, t)}
    <div class="lod-kafle"><div><b>${koszt ? Math.round(koszt) : '—'}</b><small>zł: to, co zjecie z planu (szacunek)</small></div><div><b>${zPowt}</b><small>${mn(zPowt, 'gotowanie', 'gotowania', 'gotowań')} mniej dzięki daniom na 2 dni</small></div></div>
    ${wagaTygodnia()}
    <details class="wg-zwin"><summary>Obiady w tym tygodniu</summary><div class="karta ps-obiady">${obiady}</div></details>
    <button class="btn glowny szeroki" data-tab="dzis">Przejdź do dzisiejszych posiłków</button>`;
}
function widokPodsumowanie() {
  const biez = tygodnieZapisane().find(t => isoDzis() >= t.start && isoDzis() <= dodajDni(t.start, 6));
  const lista = [...historia.map(h => ({ start: h.start, o: h })), ...(biez ? [{ start: biez.start, o: null, t: biez }] : [])].sort((a, b) => a.start.localeCompare(b.start));
  if (!lista.length) { $('#view').innerHTML = `<h1>Podsumowanie</h1><div class="pusty">${ILU.postepyBezDanych}<b>Jeszcze nie ma tygodnia do podsumowania</b><span>Zaznaczaj „zjedzone” przy posiłkach, a tu pojawi się, jak Wam poszło.</span><button class="btn glowny szeroki" data-tab="dzis">Przejdź do dzisiejszych posiłków</button></div>`; return; }
  const wyb = lista.find(x => x.start === podsumStart) || lista[lista.length - 1]; podsumStart = wyb.start;
  const o = wyb.o || zbierzTydzien(wyb.t), live = !wyb.o, proc = o.posilkow ? Math.round(o.zjedzone / o.posilkow * 100) : 0;
  const zl2 = v => String(Math.round(v * 10) / 10).replace('.', ',');
  const dzienN = iso => `${new Date(iso + 'T12:00:00').getDate()}.${String(new Date(iso + 'T12:00:00').getMonth() + 1).padStart(2, '0')}`;
  const ocena = proc >= 90 ? 'Świetny tydzień — plan prawie w całości dowieziony.' : proc >= 70 ? 'Dobry tydzień. Większość posiłków zgodnie z planem.' : proc >= 40 ? 'Wyszło połowicznie. Warto sprawdzić, które posiłki najczęściej wypadają, i je zamienić.' : 'Mało odhaczonych posiłków. Jeśli jecie według planu, zaznaczajcie „zjedzone”, a podsumowanie będzie dokładne.';
  // ONA i ON obok siebie, wiersz po wierszu: porównanie widać od razu
  const kto = OS.filter(p => o.kcal[p] != null);
  const rzad = (et, f) => `<span class="ps-et">${et}</span>${kto.map(p => `<div class="ps-kom ${p}">${f(p)}</div>`).join('')}`;
  const liczba = (v, pod, cel, jedn) => `<b>${r0(v)}</b><small>z ${r0(cel)} ${jedn}</small><span class="pasek"><i style="width:${cel ? Math.min(100, Math.round(v / cel * 100)) : 0}%"></i></span>${pod ? `<small>${pod}</small>` : ''}`;
  const os = kto.length ? `<div class="karta ps-tab n${kto.length}">${kto.map(p => `<span class="ps-kto ${p}">${ETY[p]}</span>`).join('')}
    ${rzad('Kalorie dziennie', p => { const d = o.cel[p] ? Math.round((o.kcal[p] - o.cel[p]) / o.cel[p] * 100) : 0; return liczba(o.kcal[p], Math.abs(d) <= 5 ? 'w celu' : d > 0 ? `${d}% ponad cel` : `${-d}% poniżej celu`, o.cel[p], 'kcal'); })}
    ${rzad('Białko dziennie', p => liczba(o.b[p], '', o.bCel[p], 'g'))}
    ${rzad('Waga w tygodniu', p => `<b>${o.waga[p] == null ? '—' : (o.waga[p] > 0 ? '+' : '') + zl2(o.waga[p]) + ' kg'}</b>`)}</div>` : '';
  const wp = wydatki.filter(x => x.data >= o.start && x.data <= dodajDni(o.start, 6));
  $('#view').innerHTML = `<h1>Podsumowanie</h1>
    ${lista.length > 1 ? `<div class="chips ps-tyg">${lista.map(x => `<button class="chip ${x.start === wyb.start ? 'akt' : ''}" data-podsum="${x.start}">${dzienN(x.start)}–${dzienN(dodajDni(x.start, 6))}${!x.o ? ' · teraz' : ''}</button>`).join('')}</div>` : ''}
    <div class="ps-hero"><span class="ps-hero-et">${live ? 'Ten tydzień, jak dotąd' : `Tydzień ${dzienN(o.start)}–${dzienN(dodajDni(o.start, 6))}`}</span>
      <div class="ps-gl"><div class="kolo ps-kolo" style="--d:${(Math.min(100, proc) * 1.1938).toFixed(1)}"><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="t" r="19" cx="22" cy="22"/><circle class="w" r="19" cx="22" cy="22"/></svg><span><span data-licz="${proc}">${proc}</span><small>%</small></span></div>
      <div><b class="ps-duze">${o.zjedzone} z ${o.posilkow}</b><small>posiłków zjedzonych</small></div></div>
      <p class="ps-ocena">${esc(coSieZmienilo(o) || ocena)}</p></div>
    ${os}
    ${kartyDni(o)}
    ${live && !kto.length && o.zjedzone ? planSlupki(oblicz({ start: wyb.t.start, dni: wyb.t.dni }, cele()), cele(), wyb.t) : ''}
    ${wagaTygodnia()}
    <div class="lod-kafle"><div><b>${wp.length ? Math.round(sum(wp, x => x.suma)) : '—'}</b><small>${wp.length ? `zł z ${wp.length} ${mn(wp.length, 'paragonu', 'paragonów', 'paragonów')}` : 'brak paragonów'}</small></div><div><b>${o.dniZ}</b><small>${mn(o.dniZ, 'dzień', 'dni', 'dni')} z odhaczonym jedzeniem</small></div></div>
    ${kartaTrendow(lista)}
    ${o.ulub ? `<div class="karta"><b>Najlepiej smakowało</b><p class="mute" style="margin:4px 0 0">${esc(o.ulub)}</p></div>` : ''}
    <p class="mute ps-stopka" style="margin-top:10px">Średnie liczone tylko z zakończonych dni, w których zaznaczono jedzenie. Podsumowania minionych tygodni zapisują się same.</p>`;
  if (live && !o.zjedzone) {   // nic jeszcze nie odhaczone: zamiast „0%” pokazuję, co ten tydzień daje
    const hero = $('#view .ps-hero'); if (hero) hero.outerHTML = planTygodniaHtml(wyb.t);
    document.querySelectorAll('#view .ps-tab, #view .ps-dni, #view .ps-wyk:not(.plan), #view .ps-stopka').forEach(el => el.remove()); [...document.querySelectorAll('#view .ps-waga')].slice(1).forEach(el => el.remove());
    { const k = [...document.querySelectorAll('#view .lod-kafle')]; if (k.length > 1) k[k.length - 1].remove(); }   // kafle paragonów i dni z odhaczonym jedzeniem
    document.querySelectorAll('#view h2').forEach(el => { if (el.textContent === 'Dzień po dniu') el.remove(); });
  }
  const tyg = $('.ps-tyg'), wybrany = tyg && tyg.querySelector('.akt'); if (wybrany) tyg.scrollLeft = wybrany.offsetLeft - (tyg.clientWidth - wybrany.offsetWidth) / 2;
  setTimeout(animujLiczby, 150);
}
// ---------- ekran meal prep ----------
function okazjePrepu() {   // oszczędność dla każdego z najbliższych 7 dni
  return Array.from({ length: 7 }, (_, i) => { const od = dodajDni(isoDzis(), i), pl = planPrepu(od, prepH); return { od, min: pl.oszczMin, n: pl.komp.length, wyj: naWyjezdzie(od) }; });
}
// Karta na ekranie Dziś: czy dzisiaj opłaca się meal prep, co już leży w pojemnikach (zapas) i kiedy najlepszy dzień.
function zapasPrepu(dzis) {
  const zapas = [];
  for (const se of sesje) if (se.zrobione) for (const k of se.komp) {
    const reszta = k.uzycia.filter(u => u.iso >= dzis && !(u.wk === plan.start && zuzyte[kluczZ(u.d, u.slot)]));
    if (!reszta.length) continue;
    const dzisiaj = reszta.filter(u => u.iso === dzis), ost = reszta.reduce((a, u) => u.iso > a ? u.iso : a, dzis);
    zapas.push({ nazwa: PREP[k.prod] ? PREP[k.prod].nazwa : k.nazwa, u: k.u, dzisiaj: sum(dzisiaj, u => u.ugot), ost, n: reszta.length, dni: PREP[k.prod] ? PREP[k.prod].dni : 3 });
  }
  const zapasHtml = zapas.length ? `<div class="prep-zapas"><b>Z zapasu w lodówce</b>${zapas.map(z => `<div><span>${esc(z.nazwa)}</span><span class="mute">${z.dzisiaj ? `dziś weź ${z.dzisiaj} ${z.u === 'szt.' ? 'szt.' : 'g'} · ` : ''}starczy do ${dzienKrotki(z.ost)}${z.ost > dodajDni(dzis, z.dni) ? ' (sprawdź świeżość)' : ''}</span></div>`).join('')}</div>` : '';
  return { zapas, html: zapasHtml };
}
let dalejWiecej = false, dopDzien = false;
// Osobna, wyraźna sekcja: co przygotować wieczorem na jutro (z odhaczaniem; po 17:00 mocniej podświetlona).
// Jedna zwinięta sekcja „Na jutro”: jutrzejsze śniadania i zadania na wieczór.
function kartaNaJutro(wi, dzis) {
  const j = jutroDane(), sn = j ? kartaJutroLink(true) : '', wk = kartaWieczor(wi, dzis, true);
  if (!sn && !wk) return '';
  const ok = (LS.get('wieczOk', {}) || {})[dzis] || [], n = jutroDoZrobienia(j).filter(g => !ok.includes(jutroKlucz(g))).length + (wi || []).filter(x => !ok.includes(x.klucz)).length;
  const otw = zwOtw.jutro !== undefined ? zwOtw.jutro : new Date().getHours() >= 17 && n > 0;
  return `<details class="zwin-wiecz" data-zw="jutro" ${otw ? 'open' : ''}><summary><span class="zw-t">Na jutro<small>${n ? `${n} ${mn(n, 'rzecz', 'rzeczy', 'rzeczy')} do przygotowania` : 'nic więcej do przygotowania'}</small></span></summary>${sn}${wk}</details>`;
}
function kartaWieczor(wi, dzis, goly) {
  window._wiecz = wi;
  if (!wi.length) return '';
  const ok = (LS.get('wieczOk', {}) || {})[dzis] || [], wieczor = new Date().getHours() >= 17, zrob = wi.filter(x => !ok.includes(x.klucz)).length;
  const karta = `<div class="karta wiecz ${wieczor ? 'teraz' : ''} ${zrob ? '' : 'gotowe'}"><div class="wiecz-gora"><span class="wiecz-ik"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg></span><div><b>${zrob ? (wieczor ? 'Zrób to dziś wieczorem' : 'Przygotuj wieczorem') : 'Wszystko gotowe na jutro'}</b><small>${zrob ? `${zrob} ${mn(zrob, 'rzecz', 'rzeczy', 'rzeczy')} do zrobienia, żeby jutro poszło szybciej` : 'Dobra robota, jutro będzie łatwiej'}</small></div></div>
    ${wi.map((it, i) => { const z = ok.includes(it.klucz); return `<div class="wiecz-w ${z ? 'zrobione' : ''}"><button class="wiecz-chk" data-wiecz="${i}" role="checkbox" aria-checked="${z}" aria-label="Zrobione"><span class="wiecz-ptak"></span></button>
      <div class="wiecz-tx">${it.t === 'kroki' ? `<b>${esc(it.dish)}</b>
        <div class="wiecz-ak"><button class="btn maly" data-wiecz-got="${i}">Zacznij gotować</button></div>` : `<span>${esc(it.tekst)}</span>`}</div></div>`; }).join('')}</div>`;
  return goly ? karta : `<details class="zwin-wiecz" data-zw="wiecz" ${(zwOtw.wiecz !== undefined ? zwOtw.wiecz : wieczor && zrob) ? 'open' : ''}><summary>Wieczorem na jutro <span class="licznik">${zrob}</span></summary>${karta}</details>`;
}
// ---------- śniadanie na jutro: po zjedzeniu dnia (i zawsze pod listą posiłków) ----------
function jutroDane() {
  const jutro = dodajDni(isoDzis(), 1), t = tygodnieZapisane().find(x => jutro >= x.start && jutro <= dodajDni(x.start, 6));
  if (!t) return null;
  const d = Math.round((new Date(jutro + 'T12:00:00') - new Date(t.start + 'T12:00:00')) / 864e5);
  const w = oblicz({ start: t.start, dni: t.dni }, cele()), sl = w.dni[d].sloty.filter(({ g, odgrzewane }) => sniadanieJutro(g) && !odgrzewane).map(x => x.g), dow = new Date(jutro + 'T12:00:00').getDay();
  sl.forEach(g => { g.start = t.start; });
  return sl.length ? { jutro, t, d, w, sl, biezacy: t.start === plan.start, weekend: dow === 0 || dow === 6 } : null;
}
function oknoJutro() {
  const j = jutroDane(); if (!j) { pokazToast('Na jutro nie ma jeszcze zaplanowanych śniadań.'); return; }
  window._jutro = j;
  const dt = new Date(j.jutro + 'T12:00:00').toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
  const karta = (g, i) => {
    const moje = g.porcje.filter(q => q.d === j.d), kto = etSlotu(g.slot) ? etSlotu(g.slot).slice(3) : moje.map(q => ETY[q.p]).join(' + ');
    const wi = (g.dish.tylko_wybor || sniadaniowy(g) === false ? [] : (g.dish.kroki || [])).map(k => krokPrzeliczony(g, k).replace(/^(WIECZOREM|RANO):\s*/i, ''));
    return `<div class="hero jutro-sn"><span class="hero-et">${/^m13/.test(g.slot) ? 'Drugie śniadanie' : 'Śniadanie'} · ${esc(kto)}</span>
      <div class="hero-dan">${Obr.html(g.dish, 'duzy')}<div><b>${nazwaDania(g.dish)}</b></div></div>
      <div class="hero-liczby">${moje.map(q => `<span>${moje.length > 1 ? ETY[q.p] + ' ' : ''}${r0(q.kcal)} kcal · ${r0(q.b)} g białka</span>`).join('')}</div>
      ${wi.length ? `<div class="jutro-wiecz"><b>Przygotuj dziś wieczorem</b><ol>${wi.map(k => `<li>${esc(k.charAt(0).toUpperCase() + k.slice(1))}</li>`).join('')}</ol></div>` : '<p class="jutro-nic">Nic nie trzeba przygotowywać wcześniej.</p>'}
      <div class="rzad"><button class="btn hero-btn" data-jutro-przepis="${i}">Zobacz przepis</button>${(g.dish.kroki || []).length ? `<button class="btn hero-btn" data-jutro-gotuj="${i}">Gotuj teraz</button>` : ''}${j.biezacy ? `<button class="btn hero-btn jasny" data-jutro-zmien="${i}">Zmień danie</button>` : ''}</div></div>`;
  };
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Śniadania na jutro</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div><p class="mute">${esc(dt.charAt(0).toUpperCase() + dt.slice(1))}</p>${j.sl.map(karta).join('')}`;
  $('#modal').hidden = false;
}
// Odhaczanie wieczornych rzeczy (wspólne dla karty „Jutro · śniadania” i listy „Wieczorem na jutro”): klucze w LS 'wieczOk', osobno dla każdej daty (tylko ten telefon).
const jutroKlucz = g => 'jb:' + g.dish.id + '|' + g.slot;
const jutroDoZrobienia = j => (j ? j.sl.filter(g => !j.weekend && !g.dish.tylko_wybor) : []);   // wszystkie jutrzejsze śniadania, także koktajl na 13:00 (w weekend bez zadań)
function postepWieczoru(dzis, j, wi) {   // ile zostało do zrobienia dziś wieczorem: jutrzejsze śniadania do przygotowania + zadania z „Wieczorem na jutro”
  const ok = (LS.get('wieczOk', {}) || {})[dzis] || [], sn = jutroDoZrobienia(j).filter(g => !ok.includes(jutroKlucz(g))).length, zad = (wi || []).filter(x => !ok.includes(x.klucz)).length, cz = [];
  if (sn) cz.push(`przygotować ${sn} ${mn(sn, 'śniadanie', 'śniadania', 'śniadań')} na jutro`);
  if (zad) cz.push(`zrobić ${zad} ${mn(zad, 'rzecz', 'rzeczy', 'rzeczy')} z listy „Wieczorem na jutro”`);
  return { gotowe: !sn && !zad, zostalo: cz.length ? 'Zostało jeszcze: ' + cz.join(' i ') + '.' : '' };
}
const kartaJutroLink = goly => {
  const j = jutroDane(); if (!j) return '';
  window._jutro = j;
  const ok = (LS.get('wieczOk', {}) || {})[isoDzis()] || [], doZrobienia = jutroDoZrobienia(j);
  const ik = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM4 8h16M9 5h6"/></svg>';
  const otw = zwOtw.jutro !== undefined ? zwOtw.jutro : new Date().getHours() >= 17;
  const karta = `<div class="karta jutro-link"><button class="jutro-gora" data-jutro-otworz="1"><small class="mute">Jutro · ${j.sl.length > 1 ? 'śniadania' : 'śniadanie'}</small><span class="mute" aria-hidden="true">${IK.prawo}</span></button>${j.sl.map((g, i) => {
    const kto = etG(g) ? ` <small class="mute">${esc(etG(g).replace(' · ', ''))}</small>` : '', nazwa = `<button class="jutro-nazwa" data-jutro-przepis="${i}">${esc(g.dish.nazwa)}${kto}</button>`;
    if (!doZrobienia.includes(g)) return `<div class="jutro-wiersz">${nazwa}</div>`;
    const z = ok.includes(jutroKlucz(g));
    return `<div class="wiecz-w ${z ? 'zrobione' : ''}"><button class="wiecz-chk" data-jutro-ok="${i}" role="checkbox" aria-checked="${z}" aria-label="Zrobione: ${esc(g.dish.nazwa)}"><span class="wiecz-ptak"></span></button><div class="wiecz-tx">${nazwa}<div class="wiecz-ak"><button class="btn maly jutro-got" data-jutro-gotuj="${i}" aria-label="Gotuj teraz: ${esc(g.dish.nazwa)}">${ik}<span>Gotuj teraz</span></button></div></div></div>`;
  }).join('')}</div>`;
  return goly ? karta : `<details class="zwin-wiecz" data-zw="jutro" ${otw ? 'open' : ''}><summary>Jutro: ${j.sl.length > 1 ? 'śniadania' : 'śniadanie'} <span class="licznik">${j.sl.length}</span></summary>${karta}</details>`;
};
function kartaPrepDzis(dzis) {
  const ik = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM4 8h16M9 5h6"/></svg>';
  const ok = okazjePrepu(), dz = ok[0], naj = ok.reduce((a, b) => b.min > a.min ? b : a, ok[0]);
  const zaplan = sesje.find(x => x.od === dzis && !x.zrobione);
  const { zapas, html: zapasHtml } = zapasPrepu(dzis);
  if (zaplan) return `<div class="karta prep-radar tak"><div class="prep-r-gora"><span class="prep-r-ik">${ik}</span><div><b>Dziś meal prep</b><small>zaplanowana sesja · ${zaplan.komp.map(k => esc(k.nazwa.toLowerCase())).join(', ')}</small></div></div><div class="rzad"><button class="btn glowny" data-prep-dzis="${esc(zaplan.id)}">Zacznij sesję</button><button class="btn" data-prep-otworz="${dzis}">Szczegóły</button></div>${zapasHtml}</div>`;
  // podpowiedź tylko, gdy DZIŚ jest najlepszym dniem na meal prep (nie gdy jutro opłaca się bardziej)
  if (dz.min >= 20 && dz.min >= naj.min) { const pl = planPrepu(dzis, prepH); return `<div class="karta prep-radar tak"><div class="prep-r-gora"><span class="prep-r-ik">${ik}</span><div><b>Dziś dobry dzień na meal prep</b><small>oszczędzisz ok. ${dz.min} min przy kuchni w następnych dniach</small></div></div><p class="mute" style="margin:8px 0 10px">Ugotuj raz: ${esc(pl.komp.map(c => c.nazwa.toLowerCase()).join(', '))}.</p><div class="rzad"><button class="btn glowny" data-prep-dzis="">Zacznij sesję</button><button class="btn" data-prep-otworz="${dzis}">Zobacz plan</button></div>${zapasHtml}</div>`; }
  if (zapas.length) return `<div class="karta prep-radar"><div class="prep-r-gora"><span class="prep-r-ik">${ik}</span><div><b>Masz jedzenie na zapas</b><small>dziś nie trzeba gotować tych składników</small></div></div>${zapasHtml}</div>`;
  return '';   // meal prep dziś niedostępny: karta się chowa (kafel „Meal prep” jest w Więcej)
}
function widokPrep() {
  const ok = okazjePrepu(), naj = ok.reduce((a, b) => b.min > a.min ? b : a, ok[0]);
  if (!prepOd || prepOd < isoDzis() || naWyjezdzie(prepOd)) prepOd = naj.min > 0 ? naj.od : (ok.find(x => !x.wyj) || ok[0]).od;
  const pl = planPrepu(prepOd, prepH), sesjaZapisana = sesje.find(x => x.id === prepOd + '_' + prepH);
  let h = `<h1>Meal prep</h1>` + wskazowka('prep', 'Ugotuj raz, jedz kilka razy: znajduję w planie ryż, makaron, kaszę, ziemniaki i jajka gotowane osobno, liczy ile ugotować, jak podzielić do pojemników i dopilnuje, ile dni wytrzymają w lodówce.');
  h += `<h3>Kiedy gotujesz?</h3><div class="prep-dni">${ok.map(x => `<button class="prep-dz ${x.od === prepOd ? 'akt' : ''}" data-prep-dzien="${x.od}" ${x.wyj ? 'disabled' : ''}><small>${dzienKrotki(x.od).split(' ')[0]}</small><b>${new Date(x.od + 'T12:00:00').getDate()}</b>${x.wyj ? '<em>wyjazd</em>' : x.min > 0 ? `<em>${x.min} min<br>mniej</em>` : '<em>&nbsp;</em>'}${x.od === naj.od && naj.min > 0 ? '<i class="prep-naj">najlepszy</i>' : ''}</button>`).join('')}</div>
    <p class="mute prep-info">Wybierz dzień gotowania. Ugotujemy tyle, ile wytrzyma w lodówce: ryż 2 dni, kasze, makaron i ziemniaki 3, jajka 5.</p>`;
  if (!pl.komp.length) {
    h += `<div class="karta pusta-karta">${ILU.gotowanie}<b>W tym oknie nie ma czego gotować na zapas</b><p class="mute">${pl.pojedyncze.length ? 'Dla tych składników: ' + pl.pojedyncze.map(x => esc(x.nazwa)).join(', ') + ': w planie tylko po jednym posiłku, więc gotujcie na bieżąco.' : 'W planie na te dni nie ma dań z osobno gotowanym ryżem, makaronem, kaszą, ziemniakami ani jajkami na twardo.'} Spróbuj wybrać inny dzień.</p></div>`;
  } else {
    h += `<div class="hero prep-hero"><span class="hero-et">${dzienKrotki(pl.od)}</span><div class="hero-dan"><div><b>Ugotuj raz: ${pl.komp.map(c => esc(c.nazwa.toLowerCase())).join(', ')}</b><small>${(n => n + ' ' + mn(n, 'posiłek', 'posiłki', 'posiłków'))(sum(pl.komp, c => c.uzycia.length))} z jednego gotowania</small></div></div>
      <div class="hero-liczby"><span>ok. ${pl.oszczMin} min mniej przy kuchni</span>${pl.oszczGar > 0 ? `<span>${pl.oszczGar} ${mn(pl.oszczGar, 'garnek', 'garnki', 'garnków')} mniej</span>` : ''}<span>sesja ok. ${pl.czas} min</span></div>
      <div class="rzad"><button class="btn hero-btn" data-prep-start="1">Zacznij sesję</button><button class="btn hero-btn jasny" data-prep-zapisz="1">${sesjaZapisana ? 'Zapisano' : 'Zapisz plan'}</button></div></div>`;
    h += pl.komp.map(c => {
      const cc = PREP[c.prod];
      return `<div class="karta prep-komp"><div class="prep-gora"><b>${esc(c.nazwa)}</b><span class="znaczek">${c.uzycia.length} ${mn(c.uzycia.length, 'porcja', 'porcje', 'porcji')}</span></div>
        <p class="prep-suma">${c.u === 'szt.' ? `<b>${c.suchy} jaj</b> ugotuj na twardo` : `<b>${c.suchy} g</b> suchego → ok. <b>${c.ugot} g</b> ugotowanego`}${c.u !== 'szt.' && cc.woda ? ` · woda ${Math.round(c.suchy * cc.woda / 10) * 10} ml` : ''}</p>
        ${c.uzycia.map(x => `<div class="prep-uz"><span><b>${dzienKrotki(x.iso)}</b> · ${esc(nazwaSlotu(x.slot))}<br><span class="mute">${esc(x.dish)}</span></span><b>${x.ugot} ${c.u === 'szt.' ? 'szt.' : 'g'}</b></div>`).join('')}
        <p class="mute" style="margin:8px 0 0"><b>Przechowywanie:</b> ${esc(cc.przech)}</p><p class="mute" style="margin:4px 0 0"><b>Podgrzewanie:</b> ${esc(cc.podgrzej)}</p>
        ${c.poza.length ? `<p class="prep-poza">Poza limitem ${cc.dni} dni (${c.poza.map(x => dzienKrotki(x.iso)).join(', ')}): ugotuj świeże albo zrób drugą sesję.</p>` : ''}</div>`;
    }).join('');
    if (pl.pojedyncze.length) h += `<p class="mute">Tylko w jednym posiłku (gotuj na bieżąco): ${pl.pojedyncze.map(x => esc(x.nazwa)).join(', ')}.</p>`;
    h += `<h2>Kolejność w sesji</h2><div class="karta"><ol class="kroki">${pl.kroki.map(k => `<li>${esc(k)}</li>`).join('')}</ol><p class="mute" style="margin:6px 0 0">Orientacyjny czas: ${pl.czas} min. „Zacznij sesję” prowadzi krok po kroku z timerami.</p></div>`;
  }
  if (sesje.length) h += `<h2>Zapisane sesje</h2>${sesje.map(se => `<div class="karta prep-se"><div class="rzad-nag"><div><b>${dzienKrotki(se.od)}</b><br><span class="mute">${se.komp.map(k => esc(k.nazwa)).join(', ')} · ${se.h} dni</span></div><span class="chips"><button class="chip ${se.zrobione ? 'akt' : ''}" data-prep-zrobione="${esc(se.id)}">${se.zrobione ? 'Zrobione' : 'Oznacz jako zrobione'}</button><button class="chip" data-prep-usun="${esc(se.id)}" aria-label="Usuń sesję">${IK.x}</button></span></div></div>`).join('')}`;
  $('#view').innerHTML = h;
}

// Porcje w gramach: gotowe danie waży się po ugotowaniu (tego nie da się policzyć z surowych składników), a aplikacja dzieli wagę wg tych samych udziałów.
function wazenie(g) {
  if (g.dish.masa_g || /^koktajl/.test(g.dish.typ || '') || g.porcje.length < 2) return '';
  const dom = g.gosc ? g.s / skalaGarnka(g) : 1, dni = new Set(g.porcje.map(q => q.d)).size > 1;
  const cz = g.porcje.map(q => [ETY[q.p] + (dni ? ' · ' + DNI_KR[q.d] : ''), q.udzial * dom, q.p]);
  return `<div class="wazenie"><label><span><b>Wolicie w gramach?</b><small>Zważcie gotowe danie bez garnka i wpiszcie wagę.</small></span><span class="waz-pole"><input type="text" inputmode="numeric" data-waz="${esc(JSON.stringify(cz))}" aria-label="Waga gotowego dania w gramach" placeholder="np. 1600"><i>g</i></span></label><div class="waz-wynik" aria-live="polite"></div></div>`;
}
document.addEventListener('input', e => {
  const el = e.target.closest && e.target.closest('[data-waz]'); if (!el) return;
  const v = parseFloat(el.value.replace(',', '.')), out = el.closest('.wazenie').querySelector('.waz-wynik');
  out.innerHTML = v > 0 && v < 50000 ? JSON.parse(el.dataset.waz).map(([et, u, p]) => `<span class="${p}">${esc(et)}<b>${Math.round(v * u / 5) * 5} g</b></span>`).join('') : '';
});
// Kto ile bierze: udział w daniu, kcal i białko każdej osoby (+ dosypka skyru i odżywki dla ON, nalewanie shake'a na wadze).
function podzialPorcji(g) {
  const dish = g.dish;
  const zKorekty = g.sk ? sum(dish.skladniki.filter(i => i.ilosc && (i.jednostka === 'g' || i.jednostka === 'ml')), i => i.ilosc * (skalaPelna(g, i) - skalaGarnka(g))) : 0;
  const masa = dish.masa_g ? dish.masa_g * g.s + zKorekty - (g.owF === 0 ? sum(dish.skladniki.filter(i => i.produkt === OWOCE_MR && i.ilosc), i => i.ilosc * skalaPelna(g, i)) : 0) : null;   // bez owoców koktajlu jest mniej
  const dom = g.gosc ? g.s / skalaGarnka(g) : 1;   // część garnka dla domowników (reszta dla gości)
  const osobno = g.owF > 0 && g.bezOw && g.bezOw.length;
  return g.porcje.map(q => {
    let t = `${r0(q.udzial * dom * 100)}% całości`;
    if (masa) t = q.p === 'ona' ? `nalej do szklanki na wadze ${r0(masa * q.udzial / 5) * 5} g` : 'reszta kielicha';
    if (osobno) t = g.bezOw.includes(q.p) ? `odlej ${r0(q.udzial * 100)}% przed dodaniem owoców` : 'reszta kielicha, z owocami';
    if (g.dosypka && q.p === 'on') t += ` + dosypka: odżywka ${fq(DB.dosypka.odzywka * g.dosypka.skala, 'g')} i skyr ${fq(DB.dosypka.skyr * g.dosypka.skala, 'g')}`;
    const dk = g.dosypka && q.p === 'on' ? g.dosypka : { kcal: 0, b: 0 };
    return `<div class="${q.p}"><b>${ETY[q.p]}${new Set(g.porcje.map(x => x.d)).size > 1 ? ' · ' + DNI_KR[q.d] : ''}</b>${t}<br>${r0(q.kcal + dk.kcal)} kcal · ${r0(q.b + dk.b)} g białka</div>`;
  }).join('') + (g.gosc ? `<div class="goscie"><b>Goście</b>${g.gosc} ${mn(g.gosc, 'porcja', 'porcje', 'porcji')}: reszta (${r0((1 - dom) * 100)}% całości)</div>` : '');
}
// ---------- tryb gotowania ----------
let got = null, timery = [], timeryInt = null, wakeLock = null, audioCtx = null, timerSeq = 0;
const TIMER_RE = new RegExp(`(\\d+(?:[.,]\\d+)?)(?:\\s?[–-]\\s?(\\d+(?:[.,]\\d+)?))?\\s*(godz\\w*|min\\w*|sek\\w*|h|s)(?!${PL})`, 'gi');
function wykryjTimery(tekst) {
  const out = [], widziane = new Set();
  for (const m of tekst.matchAll(TIMER_RE)) {
    const v = parseFloat(m[1].replace(',', '.')), j = m[3].toLowerCase(), sek = Math.round(v * (/^[gh]/.test(j) ? 3600 : /^m/.test(j) ? 60 : 1));
    if (!(sek >= 10 && sek <= 6 * 3600) || widziane.has(sek)) continue;
    widziane.add(sek); out.push({ et: m[0].trim(), sek });
  }
  return out.slice(0, 3);
}
const fmtCzas = sek => { sek = Math.max(0, Math.round(sek)); const h = Math.floor(sek / 3600), m = Math.floor(sek % 3600 / 60), x = sek % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
function podswietl(t) { return esc(t).replace(new RegExp(`(\\d+(?:[.,]\\d+)?(?:\\s?[–-]\\s?\\d+)?\\s?(?:g|ml|kg|l|min|s|sek|°C|szt\\.?|krom${PL}*|łyż${PL}*)(?!${PL}))`, 'gi'), '<mark>$1</mark>'); }
// „W tym kroku”: tylko składniki użyte w TYM kroku i ich ilość w tym kroku, bez powtarzania (dish.kroki_skl[nr kroku] = [[ref, część składnika, razem], …]).
// Ilość = część × całkowita ilość składnika z listy (po przeliczeniu na Waszą porcję), więc zawsze zgadza się z listą składników i z liczbami w tekście kroku.
function skladnikiKroku(g, tekst) {
  const d = g.dish, ik = (d.kroki || []).indexOf(tekst), ks = ik >= 0 && d.kroki_skl ? d.kroki_skl[ik] : null;
  if (!ks) return skladnikiKrokuStare(g, tekst);
  const out = new Map();
  for (const [ref, czesc, razem] of ks) {
    const i = ingPoRef(g, ref); if (!i || !i.ilosc) continue;
    const o = out.get(i) || { q: 0, razem: false }; o.q += i.ilosc * skala(g, i) * czesc; o.razem = o.razem || !!razem; out.set(i, o);
  }
  return [...out].filter(([, o]) => o.q > 0).map(([i, o]) => `${i.produkt || i.nazwa} — ${fqS(i, o.q)}${o.razem ? ' (razem)' : ''}`);
}
function skladnikiKrokuStare(g, tekst) {
  const t = znorm(tekst), slowa = new Set(t.split(/[^a-z0-9]+/).filter(Boolean)), out = [];
  for (const i of g.dish.skladniki) {
    if (!i.ilosc || !i.produkt) continue;
    const tok = znorm(i.produkt).split(/[^a-z0-9]+/).filter(x => x.length >= 4 && !['swieze', 'naturalny', 'pelnoziarnista', 'sloiku', 'puszka', 'odsaczona', 'konserwowa', 'sosie', 'wlasnym', 'mrozone', 'mrozona'].includes(x));
    if (tok.some(x => [...slowa].some(w => w.startsWith(x.slice(0, Math.min(5, x.length)))))) out.push(`${i.produkt} — ${fqS(i, i.ilosc * skala(g, i))}`);
  }
  return out.slice(0, 4);
}
async function blokujEkran() { try { if ('wakeLock' in navigator && got) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* nic */ } }
document.addEventListener('visibilitychange', () => { if (got && !document.hidden) { blokujEkran(); tykTimerow(); } });
// Dźwięk: element <audio> z wygenerowanym sygnałem (na iPhonie gra mimo przełącznika ciszy, w przeciwieństwie do WebAudio) + WebAudio jako zapas.
let alarmAudio = null, alarmUrl = null, alarmOstatni = 0;
function alarmWav() {
  const sr = 22050, dl = Math.round(sr * 1.05), buf = new ArrayBuffer(44 + dl * 2), v = new DataView(buf), zapisz = (o, t) => { for (let k = 0; k < t.length; k++) v.setUint8(o + k, t.charCodeAt(k)); };
  zapisz(0, 'RIFF'); v.setUint32(4, 36 + dl * 2, true); zapisz(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); zapisz(36, 'data'); v.setUint32(40, dl * 2, true);
  for (let k = 0; k < dl; k++) { const t = k / sr, ph = t % 0.34, w = ph < 0.22 ? Math.min(1, ph / 0.01, (0.22 - ph) / 0.03) : 0; v.setInt16(44 + k * 2, Math.round(Math.sin(2 * Math.PI * 880 * t) * w * 0.7 * 32767), true); }
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function odblokujAlarm() {   // wołane z kliknięcia: przeglądarka pozwala potem odtworzyć dźwięk bez gestu
  try {
    if (!alarmAudio) { alarmUrl = alarmUrl || alarmWav(); alarmAudio = new Audio(alarmUrl); alarmAudio.preload = 'auto'; }
    alarmAudio.muted = true; const pr = alarmAudio.play();
    const koniec = () => { try { alarmAudio.pause(); alarmAudio.currentTime = 0; alarmAudio.muted = false; } catch (e) { /* nic */ } };
    if (pr && pr.then) pr.then(koniec).catch(() => { try { alarmAudio.muted = false; } catch (e) { /* nic */ } }); else koniec();
  } catch (e) { /* nic */ }
}
function pikniecie() {
  alarmOstatni = Date.now();
  try { if (alarmAudio) { alarmAudio.muted = false; alarmAudio.currentTime = 0; const pr = alarmAudio.play(); if (pr && pr.catch) pr.catch(() => { /* nic */ }); } } catch (e) { /* nic */ }
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    [0, 0.35, 0.7].forEach(dt => { const o = audioCtx.createOscillator(), gn = audioCtx.createGain(); o.type = 'sine'; o.frequency.value = 880; gn.gain.value = 0.25; o.connect(gn); gn.connect(audioCtx.destination); o.start(audioCtx.currentTime + dt); o.stop(audioCtx.currentTime + dt + 0.22); });
  } catch (e) { /* nic */ }
  try { navigator.vibrate && navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) { /* nic */ }
}
function startTimer(et, sek) {
  odblokujAlarm();
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) { /* nic */ }
  timery.push({ id: ++timerSeq, et, ile: sek, koniec: Date.now() + sek * 1000, pauza: null, zrobiony: false });
  if (!timeryInt) timeryInt = setInterval(tykTimerow, 500);
  rysujGot();
}
function tykTimerow() {
  let zmiana = false;
  for (const t of timery) {
    if (t.zrobiony || t.pauza) continue;
    if (Date.now() >= t.koniec) { t.zrobiony = true; zmiana = true; pikniecie(); }
    else { const el = document.querySelector(`[data-tid="${t.id}"]`); if (el) el.textContent = fmtCzas((t.koniec - Date.now()) / 1000); }
  }
  if (zmiana) rysujGot();
  else if (timery.some(t => t.zrobiony) && Date.now() - alarmOstatni > 4000) pikniecie();
  if (!timery.length) { clearInterval(timeryInt); timeryInt = null; }
}
function otworzGotowanie(g, spont) {
  if (!g || !g.dish.kroki || !g.dish.kroki.length) return;
  const para = g.dish.kroki.map(k => { const t = krokPrzeliczony(g, k); return [k, naJedenDzien(g) ? bezJutra(t) : t]; }).filter(x => x[1]);   // oryginał trzymam obok: po nim szukam składników kroku
  got = { g, start: g.start || plan.start, spont: !!spont, kroki: para.map(x => x[1]), oryg: para.map(x => x[0]), i: 0, odhacz: {}, skl: false, zjedzone: false };
  timery = []; $('#gotuj').hidden = false; document.body.classList.add('got-otwarte');
  blokujEkran(); rysujGot(); const m = $('#gotuj .got-main'); if (m) m.scrollTop = 0;
}
function zamknijGotowanie(bezPytania) {
  if (!bezPytania && timery.some(t => !t.zrobiony)) { pytaj('Timery jeszcze działają', 'Zamknąć tryb gotowania i je wyłączyć?', 'Zamknij i wyłącz').then(ok => { if (ok) zamknijGotowanie(true); }); return; }
  got = null; timery = []; clearInterval(timeryInt); timeryInt = null; glosStop();
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch (x) { /* nic */ }
  try { wakeLock && wakeLock.release(); } catch (e) { /* nic */ }
  wakeLock = null; $('#gotuj').hidden = true; document.body.classList.remove('got-otwarte');
}
function gotIdz(n) { if (!got) return; got.i = Math.max(0, Math.min(got.kroki.length + 1, n)); rysujGot(); const m = $('#gotuj .got-main'); if (m) m.scrollTop = 0; }
// Słoiki: „95 g (razem)” obok „do każdego słoika 45 g” myliło — dopisuję ilość na słoik, z zaokrągleniem z tekstu kroku.
function naSloiki(g, t, x) {
  const m = x.match(/ — (\d+(?:,\d+)?) (g|ml) \(razem\)$/), n = (g.porcje || []).length;
  if (!m || n < 2 || !/słoik/i.test(t)) return x;
  const na = +m[1].replace(',', '.') / n;
  const zTekstu = [...t.matchAll(new RegExp('(\\d+) ?' + m[2] + '(?![a-ząćęłńóśźż])', 'gi'))].map(y => +y[1]).filter(v => Math.abs(v - na) <= na * .15).sort((a, b) => Math.abs(a - na) - Math.abs(b - na))[0];
  return x.replace('(razem)', zTekstu ? `(po ${zTekstu} ${m[2]} na słoik)` : `(po ok. ${Math.round(na)} ${m[2]} na słoik)`);
}
// „iPhone nie wibruje”: tylko przy pierwszym w życiu kroku z minutnikiem.
function pokazVib() {
  if (navigator.vibrate) return false;
  if (got.vibKrok === got.i) return true;
  if (LS.get('vibInfo', '')) return false;
  LS.set('vibInfo', 1); got.vibKrok = got.i; return true;
}
function rysujGot() {
  if (!got) return;
  const { g, kroki, i } = got, N = kroki.length, dish = g.dish;
  const pasek = `<div class="got-postep">${Array.from({ length: N }, (_, k) => `<i class="${k + 1 < i ? 'zrob' : k + 1 === i ? 'akt' : ''}"></i>`).join('')}</div>`;   // segment = krok
  const aktywne = timery.filter(t => !t.zrobiony).length;
  const tim = timery.length ? `<div class="got-timery">${!pokazVib() ? '' : '<p class="got-vib mute">iPhone nie wibruje z przeglądarki: alarm dzwoni, aż klikniesz OK. Sprawdź głośność.</p>'}${timery.map(t => `<div class="got-t ${t.zrobiony ? 'koniec' : ''}"><span class="got-t-et">${esc(t.et)}</span><b data-tid="${t.id}">${t.zrobiony ? 'Czas minął' : fmtCzas(t.pauza ? (t.koniec - t.pauza) / 1000 : (t.koniec - Date.now()) / 1000)}</b>${t.zrobiony ? `<button data-got-tx="${t.id}">OK</button>` : `<button data-got-tp="${t.id}" aria-label="${t.pauza ? 'Wznów' : 'Pauza'}">${t.pauza ? IK.play : IK.pauza}</button><button data-got-t1="${t.id}" aria-label="Dodaj minutę">+1′</button><button data-got-tx="${t.id}" aria-label="Usuń">${IK.x}</button>`}</div>`).join('')}</div>` : '';
  let tresc = '';
  if (i === 0) {
    const spr = przyprawyWiersze(dish, g);
    tresc = `<div class="got-foto">${got.prep ? ILU.gotowanie : Obr.kadr(dish)}</div><p class="got-et">Przed startem</p><h2 class="got-tyt">${nazwaDania(dish, g)}</h2><p class="mute">${dish.czas ? 'Czas: ' + esc(dish.czas) + '. ' : ''}${dish.sprzet ? 'Sprzęt: ' + esc(dish.sprzet) + '. ' : ''}Ekran nie będzie się wygaszał podczas gotowania${'wakeLock' in navigator ? '' : ' (ta przeglądarka tego nie obsługuje — wyłącz automatyczną blokadę ekranu)'}.</p>
      <h3>Przygotuj składniki — ${opisGarnka(g)}</h3><div class="got-lista">${dish.skladniki.filter(x => (x.ilosc || x.nazwa) && !(x.ilosc && skala(g, x) === 0)).map((x, k) => `<label class="got-sk ${got.odhacz[k] ? 'ok' : ''}"><input type="checkbox" data-got-odh="${k}" ${got.odhacz[k] ? 'checked' : ''}><span class="zk-ptak"></span><span class="got-sk-tx">${esc(x.nazwa)}${stala(x) ? '<small>woreczek z zamrażarki — rozmroź wcześniej</small>' : ''}</span><b>${x.ilosc ? fqS(x, x.ilosc * skala(g, x)) : ''}</b></label>`).join('')}${got.spont || got.prep ? '' : '<button class="btn maly" data-got-zamien="1" style="margin-top:10px">Brakuje składnika? Zamień</button>'}${spr.length ? `<p class="mute" style="margin:10px 0 2px">Przyprawy: ${esc(spr.map(x => x.nazwa + (x.ilosc ? ' ' + x.ilosc : '')).join(', '))}</p>` : ''}</div>`;
  } else if (i <= N) {
    const t = kroki[i - 1], wiecz = /^WIECZOREM/i.test(t), tm = wykryjTimery(t), sk = skladnikiKroku(g, got.oryg[i - 1]), zs = got.prep ? null : krokZSesji(g, t);
    tresc = `<p class="got-et">Krok ${i} z ${N}${wiecz ? ' · przygotowanie wcześniej' : got.prep ? ' · meal prep' : ''}</p>${zs ? `<div class="got-sesja">${esc(zs)}: ten krok możesz pominąć.</div>` : ''}${t.length < 110 && !sk.length ? `<div class="got-mini">${got.prep ? ILU.gotowanie : Obr.kadr(dish)}</div>` : ''}<p class="got-tekst ${t.length < 110 ? 'krotki' : ''}">${podswietl(t.replace(/^WIECZOREM:\s*/i, '').replace(/^./, c => c.toUpperCase()))}</p>
      ${tm.length ? `<div class="got-tm">${tm.map(x => `<button class="btn" data-got-timer="${x.sek}|${esc(x.et)}">Timer ${esc(x.et)}</button>`).join('')}</div>` : ''}
      ${sk.length ? `<div class="got-sk-krok"><b>W tym kroku</b>${sk.map(x => naSloiki(g, t, x)).map(x => { const m = x.lastIndexOf(' — '); return m < 0 ? `<span>${esc(x)}</span>` : `<span><span>${esc(x.slice(0, m))}</span><em>${esc(x.slice(m + 3))}</em></span>`; }).join('')}</div>` : ''}`;
  } else if (got.prep) {
    tresc = `<div class="got-koniec">${ILU.gotowanie}<h2>Sesja gotowa</h2><p class="mute">Pojemniki w lodówce. Podczas gotowania w tygodniu pokażę, ile ugotowanego składnika wziąć i które kroki pominąć.</p>${got.sesja && !got.sesja.zrobione ? `<button class="btn glowny szeroki" data-got-prep-ok="1">Zapisz jako zrobioną</button>` : ''}<button class="btn szeroki" data-got-zamknij style="margin-top:10px">Zamknij</button></div>`;
  } else {
    const dzien = dniGarnka(g).find(x => !zuzyte[kluczZ(x, g.slot)]), os = dzien !== undefined ? [...new Set(g.porcje.filter(q => q.d === dzien).map(q => q.p))] : [];
    tresc = `<div class="got-koniec"><div class="got-foto got-final">${Obr.kadr(dish)}<span class="got-ok" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 13l4 4L19 7"/></svg></span></div><h2>Smacznego</h2><p class="mute">${nazwaDania(dish, g)}</p>
      <h3 class="got-podz-tyt">Podziel na porcje</h3><div class="podzial got-podzial">${podzialPorcji(g)}</div>
      ${dish.odgrzewanie && !naJedenDzien(g) ? `<p><b>Drugi dzień:</b> ${esc(dish.odgrzewanie)}</p>` : ''}
      ${os.length ? ocenaZwin(dish.id, os, 'Jak smakowało? (1–10)') : ''}</div>`;
  }
  $('#gotuj').innerHTML = `<div class="got-gora"><button class="got-x" data-got-zamknij aria-label="Zamknij tryb gotowania">${IK.x}</button><div class="got-nazwa ${dish.nazwa.length > 34 ? 'dl' : ''}">${nazwaDania(dish, g)}</div>${document.fullscreenEnabled ? `<button class="got-pelny" data-got-pelny aria-label="${document.fullscreenElement ? 'Wyjdź z pełnego ekranu' : 'Pełny ekran'}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${document.fullscreenElement ? '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>' : '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'}</svg></button>` : ''}${GLOS_SR ? `<button class="got-mic ${glosRec ? 'on' : ''}" data-got-mic aria-pressed="${glosRec ? 'true' : 'false'}" aria-label="${glosRec ? 'Wyłącz komendy głosowe' : 'Włącz komendy głosowe'}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>` : ''}<button class="got-skl ${got.skl ? 'on' : ''}" data-got-skl aria-pressed="${!!got.skl}">Składniki</button></div>${pasek}${tim}
    <div class="got-main">${got.skl && i > 0 && i <= N ? `<div class="got-panel"><h3>Składniki — ${opisGarnka(g)}</h3>${dish.skladniki.filter(x => x.ilosc).map(x => `<div class="got-pw"><span>${esc(x.nazwa)}</span><b>${fqS(x, x.ilosc * skala(g, x))}</b></div>`).join('')}</div>` : ''}${tresc}</div>
    ${i > N && !got.prep ? (() => { const dz = dniGarnka(g).find(x => !zuzyte[kluczZ(x, g.slot)]), glowny = got.spont ? '<button class="btn glowny" data-got-spont="1">Zdejmij z lodówki</button>' : dz !== undefined && !got.zjedzone && got.start === plan.start ? `<button class="btn glowny" data-got-zjedz="${dz}">Zjedzone (${DNI_KR[dz]})</button>` : ''; return `<div class="got-dol got-dol-koniec ${glowny ? '' : 'sam'}"><button class="btn got-wstecz" data-got-idz="${N}" aria-label="Wstecz">${IK.lewo}</button><button class="btn" data-got-zamknij>Zamknij</button>${glowny}</div>`; })() : `<div class="got-dol">${i > 0 ? `<button class="btn" data-got-idz="${i - 1}">${IK.lewo}Wstecz</button>` : '<span></span>'}${i <= N ? `<button class="btn glowny" data-got-idz="${i + 1}">${i === 0 ? 'Zaczynamy' : i === N ? 'Gotowe, podział porcji' : 'Dalej'}${IK.prawo}</button>` : ''}</div>`}`;
  if (got._ostI !== i) { const kier = got._ostI === undefined ? 0 : (i > got._ostI ? 1 : -1); got._ostI = i; const m = $('#gotuj .got-main'); if (m && kier) m.dataset.kier = kier; if (m) m.scrollTop = 0; }
}
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'dop-tekst') oknoDopasuj(rozumiemTekst(e.target.value)); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'zw-n') { e.preventDefault(); if (dodajZakWlasne(e.target.value)) { rysuj(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } } });
document.addEventListener('keydown', e => { if (!got) return; if (e.key === 'ArrowRight') gotIdz(got.i + 1); else if (e.key === 'ArrowLeft') gotIdz(got.i - 1); else if (e.key === 'Escape') zamknijGotowanie(); });
(function () {   // przesunięcie palcem: w lewo = dalej, w prawo = wstecz
  let x0 = null, y0 = null;
  document.addEventListener('touchstart', e => { if (!got || !e.target.closest('#gotuj .got-main')) { x0 = null; return; } x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', e => { if (x0 === null || !got) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null; if (Math.abs(dx) > 70 && Math.abs(dy) < 45) gotIdz(got.i + (dx < 0 ? 1 : -1)); }, { passive: true });
})();
// ---------- komendy głosowe w trybie gotowania (rozpoznawanie mowy wbudowane w przeglądarkę, bez kluczy; język angielski) ----------
const GLOS_SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let glosRec = null;
const GL_LICZBY = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90 };
function glosCzas(t) {   // „10 minutes”, „ten minutes”, „twenty five minutes”, „1 hour 30 minutes”, „half an hour” -> sekundy (null = brak czasu)
  if (/\bhalf (an |a )?hour\b/.test(t)) return 1800;
  const w = t.split(/\s+/); let suma = 0, ok = false;
  for (let k = 1; k < w.length; k++) {
    const u = /^(hours?|hrs?|minutes?|mins?|seconds?|secs?)$/.exec(w[k]); if (!u) continue;
    let n = parseFloat(w[k - 1].replace(',', '.'));
    if (isNaN(n)) { n = GL_LICZBY[w[k - 1]]; if (n === undefined) continue; if (n < 10 && k >= 2 && GL_LICZBY[w[k - 2]] >= 20 && GL_LICZBY[w[k - 2]] % 10 === 0) n += GL_LICZBY[w[k - 2]]; }
    suma += Math.round(n * (/^h/.test(u[0]) ? 3600 : /^m/.test(u[0]) ? 60 : 1)); ok = true;
  }
  return ok ? suma : null;
}
function komendaGlosu(txt) {   // tekst z rozpoznawania -> { a: akcja, ... } albo null (dłuższe zdania ignoruję, żeby rozmowa w kuchni nie przełączała kroków)
  const t = String(txt || '').toLowerCase().replace(/-/g, ' ').replace(/[^a-z0-9., ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > 7) return null;
  const sek = glosCzas(t), ma = r => r.test(t), timer = ma(/\btimers?\b/);
  if (ma(/\b(close|exit|quit)\b/)) return { a: 'close' };
  if (ma(/\b(cancel|delete|remove|clear)\b/) && timer) return { a: 'cancel' };
  if (ma(/\b(add|plus|another|extra|more)\b/) && ma(/\b(minutes?|mins?|seconds?|secs?|hours?)\b/)) return { a: 'add', sek: sek || 60 };
  if (timer && sek) return { a: 'timer', sek };
  if (ma(/\b(pause|hold)\b/)) return { a: 'pause' };
  if (ma(/\b(resume|unpause|continue)\b/)) return { a: 'resume' };
  if (ma(/\b(stop|silence|quiet|dismiss|enough)\b/)) return { a: 'silence', timer };
  if (timer) return { a: 'stimer' };
  if (ma(/\bingredients?\b/)) return { a: 'skl' };
  if (ma(/\bfirst\b/)) return { a: 'first' };
  if (ma(/\b(last|final)\b/)) return { a: 'last' };
  if (ma(/\b(back|previous|prev|before)\b/)) return { a: 'back' };
  if (ma(/\b(next|forward|following)\b/)) return { a: 'next' };
  return null;
}
const glosEt = sek => sek % 3600 === 0 ? sek / 3600 + ' godz.' : sek % 60 === 0 ? sek / 60 + ' min' : sek + ' s';
function glosWykonaj(k) {   // zwraca krótki komunikat dla użytkownika
  if (!got || !k) return null;
  const N = got.kroki.length, dziala = () => timery.filter(x => !x.zrobiony);
  const usunOstatni = () => { if (!timery.length) return 'Brak timera'; timery.pop(); rysujGot(); return 'Timer usunięty'; };
  switch (k.a) {
    case 'next': if (got.i > N) return 'To już koniec'; gotIdz(got.i + 1); return 'Dalej';
    case 'back': if (got.i <= 0) return 'Jesteś na początku'; gotIdz(got.i - 1); return 'Wstecz';
    case 'first': gotIdz(1); return 'Krok 1';
    case 'last': gotIdz(N); return 'Krok ' + N;
    case 'skl': if (got.i === 0) return 'Składniki są na tym ekranie'; if (got.i > N) return 'Tu nie ma składników'; got.skl = !got.skl; rysujGot(); return got.skl ? 'Składniki' : 'Ukryto składniki';
    case 'close': { const czeka = dziala().length > 0; zamknijGotowanie(); return czeka ? 'Timery działają, potwierdź zamknięcie' : 'Zamknięto'; }
    case 'stimer': {
      if (got.i < 1 || got.i > N) return 'Timer uruchomisz w kroku';
      const w = wykryjTimery(got.kroki[got.i - 1]), x = w.find(y => !dziala().some(t => t.ile === y.sek));
      if (!w.length) return 'W tym kroku nie ma czasu. Powiedz np. „timer 10 minutes”';
      if (!x) return 'Timery z tego kroku już działają';
      startTimer(x.et, x.sek); return 'Timer ' + x.et;
    }
    case 'timer': if (!(k.sek >= 10 && k.sek <= 6 * 3600)) return 'Timer od 10 sekund do 6 godzin'; startTimer(glosEt(k.sek), k.sek); return 'Timer ' + glosEt(k.sek);
    case 'pause': { const tm = dziala().filter(x => !x.pauza).pop(); if (!tm) return 'Brak działającego timera'; tm.pauza = Date.now(); rysujGot(); return 'Pauza'; }
    case 'resume': { const tm = dziala().filter(x => x.pauza).pop(); if (!tm) return 'Żaden timer nie jest wstrzymany'; tm.koniec += Date.now() - tm.pauza; tm.pauza = null; rysujGot(); return 'Wznowiono'; }
    case 'add': { const tm = dziala().pop(); if (!tm) return 'Brak timera'; tm.koniec += k.sek * 1000; rysujGot(); return '+' + glosEt(k.sek); }
    case 'cancel': return usunOstatni();
    case 'silence': if (timery.some(x => x.zrobiony)) { timery = timery.filter(x => !x.zrobiony); rysujGot(); return 'Alarm wyłączony'; } return k.timer ? usunOstatni() : 'Nic nie dzwoni';
  }
  return null;
}
function glosStart() {
  if (!GLOS_SR || glosRec || !got) return;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const rec = new GLOS_SR(); rec.lang = 'en-US'; rec.continuous = !ios; rec.interimResults = false; rec.maxAlternatives = 3;   // Safari na iPhonie źle znosi tryb ciągły: słucha jedną frazę i wznawia
  glosRec = rec; rec._ost = Date.now(); rec._restarty = 0;
  rec.onresult = e => {
    for (let k = e.resultIndex; k < e.results.length; k++) {
      const r = e.results[k]; if (!r.isFinal) continue;
      let kom = null; for (let a = 0; a < r.length && !kom; a++) kom = komendaGlosu(r[a].transcript);
      const m = kom && glosWykonaj(kom); if (m) pokazToast(m, null, null, 1800);
      else if (!kom) { const sl = String(r[0].transcript || '').trim(); if (sl && sl.length <= 40) pokazToast('Usłyszałem: „' + sl + '”, to nie jest komenda', null, null, 1800); }   // widać, że mikrofon działa i co rozpoznał
    }
  };
  rec.onaudiostart = () => { if (glosRec === rec) pokazToast('Mikrofon włączony, mów komendę', null, null, 1500); };
  rec.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { glosStop(); pokazToast(navigator.standalone ? 'Ten iPhone nie włącza rozpoznawania mowy w aplikacji z ekranu głównego. Otwórz stronę w Safari.' : 'Mikrofon lub rozpoznawanie mowy są zablokowane. Sprawdź zgody w ustawieniach (na iPhonie także Siri i dyktowanie).', null, null, 8000); }
    else if (e.error === 'network') { glosStop(); pokazToast('Rozpoznawanie mowy potrzebuje internetu.'); }
    else if (e.error === 'audio-capture') { glosStop(); pokazToast('Nie znaleziono mikrofonu.'); }
    else if (e.error !== 'no-speech' && e.error !== 'aborted') pokazToast('Błąd rozpoznawania mowy: ' + e.error, null, null, 4000);
  };
  rec.onend = () => {   // przeglądarka sama kończy nasłuch po ciszy: wznawiam, dopóki mikrofon jest włączony (ale nie w pętli, gdy coś nie działa)
    if (glosRec !== rec) return;
    const t = Date.now(); rec._restarty = t - rec._ost < 1500 ? rec._restarty + 1 : 0; rec._ost = t;
    if (rec._restarty > 5) { glosStop(); pokazToast('Mikrofon się wyłącza. Spróbuj włączyć go ponownie.'); return; }
    setTimeout(() => { try { if (glosRec === rec) rec.start(); } catch (x) { /* nic */ } }, 250);
  };
  try { rec.start(); } catch (x) { glosRec = null; return; }
  rysujGot(); pokazToast('Słucham po angielsku: next, back, timer, ingredients, close', null, null, 4500);
}
function glosStop() {
  const r = glosRec; if (!r) return; glosRec = null;
  r.onend = null; r.onresult = null; r.onerror = null; try { r.abort(); } catch (x) { /* nic */ }
  if (got) rysujGot();
}
document.addEventListener('fullscreenchange', () => { if (got) rysujGot(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && glosRec) glosStop(); });   // w tle mikrofon i tak by nie działał: wyłączam, żeby nic nie nasłuchiwało po cichu
// Własne zdjęcie dania: pokazuje się zamiast ilustracji (lista wyboru, plan, przepis). Zostaje tylko na tym urządzeniu.
function fotoAkcje(id) {
  const ma = Obr.maFoto(id);
  return `<span class="foto-akcje" data-fid="${esc(id)}"><label class="btn maly foto-btn">${ma ? 'Zmień zdjęcie' : 'Dodaj zdjęcie'}<input type="file" accept="image/*" data-foto="${esc(id)}" hidden></label>${ma ? `<button class="btn maly" data-foto-usun="${esc(id)}">Usuń zdjęcie</button>` : ''}</span>`;
}
async function dodajFoto(id, plik) {
  if (!plik || !/^image\//.test(plik.type || 'image/')) { pokazToast('To nie wygląda na zdjęcie'); return; }
  try { const w = await Obr.dodaj(id, plik); odswiezFoto(id); pokazToast(w === 'ok' ? 'Zdjęcie dodane. Zostaje na tym telefonie.' : 'Zdjęcie widać teraz, ale nie udało się go zapisać na stałe.'); }
  catch (e) { pokazToast('Nie udało się wczytać zdjęcia'); }
}
function odswiezFoto(id) {
  const d = DB.dania.get(id); if (!d) return;
  document.querySelectorAll('.obr[data-obr]').forEach(el => { if (el.dataset.obr === id) { if (el.classList.contains('kadr')) el.outerHTML = Obr.kadr(d); else { el.innerHTML = Obr.wnetrze(d); el.classList.toggle('foto', Obr.maZdjecie(id)); } } });
  document.querySelectorAll('.foto-akcje[data-fid]').forEach(el => { if (el.dataset.fid === id) el.outerHTML = fotoAkcje(id); });
  odroczone = true;
}
function przyciskiOceny(id) {
  return fotoAkcje(id) + `<button class="btn maly ocena ${ukryte(id) ? 'wl' : ''}" data-ocena="${esc(id)}:-1">${ukryte(id) ? 'Usunięte, przywróć' : 'Usuń z listy propozycji'}</button>`;
}
function szukany(x) { return x._szuk || (x._szuk = znorm(x.nazwa + ' ' + (x.kod || '') + ' ' + (x.skladniki || []).map(i => i.nazwa).join(' '))); }
const slowaZ = q => znorm(q).split(/[^a-z0-9]+/).filter(Boolean);
function oknoZmien(d, slot) {
  const day = plan.dni[d];
  const teraz = slot === 'm13' ? day.m13.wsp : slot === 'm13ona' ? day.m13.ona : slot === 'm13on' ? day.m13.on : osobaSlotu(slot) ? dlaOsoby(day, osobaSlotu(slot), bazaSlotu(slot)) : day[slot];
  const k18Wyb = bazaSlotu(slot) === 'k18';
  const tryb = k18Wyb ? ((DB.dania.get(teraz) || {}).typ === 'deser' ? 'deser' : 'kokt') : (bazaSlotu(slot) === 'm13' || m13Os(slot)) && ((DB.dania.get(teraz) || {}).typ !== 'koktajl' && !jestKokt(teraz)) ? 'dania' : 'kokt';
  const pula = k18Wyb ? (tryb === 'deser' ? DB.pula.deser : DB.pula.k18) : bazaSlotu(slot) === 'ob' ? (puleOb(day)) : bazaSlotu(slot) === 'm13' ? (tryb === 'kokt' ? DB.pula.m13kokt : pulaSniadan()) : m13Os(slot) ? (tryb === 'kokt' ? pulaM13Os(null) : pulaSniadan()) : bazaSlotu(slot) === 'sn' ? pulaSniadan() : DB.pula[bazaSlotu(slot)];
  const moznaDla = BAZY_OS.includes(bazaSlotu(slot)) && !(bazaSlotu(slot) === 'ob' && day.ob2) && !(bazaSlotu(slot) === 'm13' && !day.m13.wsp);
  const solo = BAZY_OS.includes(bazaSlotu(slot)) ? OS.filter(p => !dlaOsoby(day, p, bazaSlotu(slot))) : OS;
  zmienCtx = { d, slot, teraz, pula, start: plan.start, dla: osobaSlotu(slot) || (moznaDla && solo.length === 1 ? solo[0] : 'oboje') };
  $('#modal-box').innerHTML = `<div class="okno-gora"><div class="okno-tyt"><small>${DNI[d]}</small><h2>Zmień: ${bazaSlotu(slot) === 'm13' || m13Os(slot) ? 'drugie śniadanie' : k18Wyb ? 'koktajl lub deser' : esc(PORA[slot].split(' · ')[1])}${esc(etSlotu(slot))}</h2></div><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
    <label class="szukaj-poz"><input id="szukaj" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Szukaj dania lub składnika" aria-label="Szukaj dania lub składnika"></label>
    ${moznaDla ? `<div class="dla-kogo"><span class="mute">Dla kogo:</span><div class="seg" id="dla-seg" role="group" aria-label="Dla kogo">${[['oboje', 'Oboje'], ['ona', 'Tylko ONA'], ['on', 'Tylko ON']].map(([k, et]) => `<button data-dla="${k}" class="${zmienCtx.dla === k ? 'akt' : ''}">${et}</button>`).join('')}</div>${osobaSlotu(slot) ? `<button class="btn maly" data-dla-wspolne="${d}:${slot}">Wróć do wspólnego dania</button>` : ''}</div>` : ''}
    ${k18Wyb ? `<p class="mute" style="margin-bottom:6px">Na ~18:00 koktajl czy deser?</p><div class="seg"><button data-tryb="kokt" class="${tryb === 'kokt' ? 'akt' : ''}">Koktajl</button><button data-tryb="deser" class="${tryb === 'deser' ? 'akt' : ''}">Deser</button></div>` : ''}
    ${bazaSlotu(slot) === 'm13' || m13Os(slot) ? `<p class="mute" style="margin-bottom:6px">Na 13:00 ${m13Os(slot) ? 'pijesz koktajl czy jesz drugie danie?' : 'pijecie koktajl czy jecie drugie danie?'}</p><div class="seg"><button data-tryb="kokt" class="${tryb === 'kokt' ? 'akt' : ''}">Koktajl</button><button data-tryb="dania" class="${tryb === 'dania' ? 'akt' : ''}">Drugie danie</button></div>` : ''}
    <div id="lista-wyboru"></div>
    <button class="btn szeroki" data-wlasne-nowe="1" style="margin:12px 0 6px">+ Dodaj własne danie</button>
    <p class="mute wyb-opis">Kalorie zostają takie same, a gramatury nowego dania dobiorę tak, żeby białko też się zgadzało.${(bazaSlotu(slot) === 'sn' || (m13Os(slot) && tryb === 'dania') || (bazaSlotu(slot) === 'm13' && tryb === 'dania')) ? ' Śniadanie i drugie śniadanie wybierasz z tej samej listy; danie, które jest już w drugim z nich, nie pokazuje się tutaj.' : ''}</p>`;
  listaWyboru('');
  $('#modal').hidden = false;
}
// Grupy dań w wyborze: obiady i drugie dania wg mięsa (zupy, ryby, mielone, kurczak…), śniadania wg rodzaju, koktajle wg smaku.
const GRUPY_MIESO = ['Zupy', 'Kurczak', 'Indyk', 'Wołowina i wieprzowina', 'Ryby', 'Inne'];
const GRUPY_SN = ['Jajecznica, omlety i szakszuka', 'Jajka w kanapkach, tostach i sałatkach', 'Kurczak', 'Indyk', 'Ryby i tuńczyk', 'Wędliny, ser i twaróg', 'Sałatki i bowle', 'Słodkie: owsianki, kasze i ryż', 'Słodkie: naleśniki, gofry i syrniki', 'Słodkie: skyr, puddingi i desery', 'Inne'];
const GRUPY_DESER = ['Desery'];
const GRUPY_KOKT = ['Owocowe', 'Kakaowe i czekoladowe', 'Z masłem orzechowym', 'Pistacjowe i kokosowe', 'Inne'];
// Główny składnik = ten, który w nazwie dania występuje jako pierwszy („Sałatka z tuńczykiem i jajkiem” to ryby, „Jajecznica z szynką” to jajka).
const SKLADNIKI_GL = [
  ['jajka', /jajk|jajec|\bjaja\b|omlet|frittat|szakszuk/], ['kurczak', /kurczak/], ['indyk', /indyk/], ['ryby', /tunczyk|losos|dorsz|\bryb|makrel|sledz/],
  ['mieso', /wolow|wieprz|schab|poledwic|mielon|klopsik|bolognese|lasagne|carne|burger|karkowk/], ['wedliny', /szynk|kielbas|wedlin|salami|\bser(?!nicz)\w*|twarog|twarozek|feta/],
  ['s_owsianki', /owsiank|jaglank|kasza manna|na slodko|ryz na mleku|kuskus na cieplo|baked oats|overnight/], ['s_nalesniki', /nalesnik|gofr|syrnik|placki owsiano|tosty francusk/], ['s_skyr', /skyr|jogurt|pudding|serniczek|snickers|granol/]
];
function skladnikGlowny(nazwa) {
  const n = znorm(nazwa); let naj = null;
  for (const [k, re] of SKLADNIKI_GL) { const m = re.exec(n); if (m && (!naj || m.index < naj.i || (m.index === naj.i && m[0].length > naj.l))) naj = { k, i: m.index, l: m[0].length }; }
  return naj ? naj.k : '';
}
function grupaDania(x, slot) {
  if (x.typ === 'deser') return GRUPY_DESER[0];
  const n = znorm(x.nazwa), sk = znorm((x.skladniki || []).map(i => i.produkt || '').join(' | ')), k = skladnikGlowny(x.nazwa);
  if (/^koktajl/.test(x.typ || '')) return /pistac|kokos/.test(n) ? GRUPY_KOKT[3] : /kakao|czekolad/.test(n) ? GRUPY_KOKT[1] : /orzech/.test(n) ? GRUPY_KOKT[2] : /owoce mrozone|malin|jagod|truskaw|mango|brzoskw|wisni|jablk|banan/.test(n + ' ' + sk) ? GRUPY_KOKT[0] : GRUPY_KOKT[4];
  if (bazaSlotu(slot) !== 'ob') return ({ jajka: /kanapk|tost|bulk|salatk|bowl|serek/.test(n) ? GRUPY_SN[1] : GRUPY_SN[0], kurczak: GRUPY_SN[2], indyk: GRUPY_SN[3], ryby: GRUPY_SN[4], wedliny: GRUPY_SN[5], s_owsianki: GRUPY_SN[7], s_nalesniki: GRUPY_SN[8], s_skyr: GRUPY_SN[9] })[k] || (/salatk|bowl/.test(n) ? GRUPY_SN[6] : GRUPY_SN[10]);
  if (x.typ === 'obiad_zupa' || /^(zupa|krem|barszcz|zurek|rosol|chlodnik)/.test(n) || /\b(zupa|krem z)\b/.test(n)) return GRUPY_MIESO[0];
  return ({ kurczak: GRUPY_MIESO[1], indyk: GRUPY_MIESO[2], mieso: GRUPY_MIESO[3], ryby: GRUPY_MIESO[4] })[k] || GRUPY_MIESO[5];
}
function grupyDlaSlotu(x, slot) { return x.typ === 'deser' ? GRUPY_DESER : /^koktajl/.test(x.typ || '') ? GRUPY_KOKT : bazaSlotu(slot) !== 'ob' ? GRUPY_SN : GRUPY_MIESO; }
// Śniadanie i drugie śniadanie (danie) wybierasz z tej samej listy; to, co jest już w drugim z nich tego dnia, nie pokazuje się na liście.
const puleOb = day => day.ob2 ? DB.pula.ob2.concat(DB.pula.ob1.filter(x => !DB.pula.ob2.includes(x))) : DB.pula.ob1;   // obiad na 2 dni: dowolne danie (składników jest wtedy więcej), nie tylko zupy
const pulaSniadan = () => DB.pula.sn.concat(DB.pula.m13dania.filter(x => !DB.pula.sn.includes(x)));
function zajeteSniadania(d, slot) {
  const day = plan.dni[d], b = bazaSlotu(slot), mojeSn = b === 'sn', moje13 = b === 'm13' || m13Os(slot);
  if (!day || (!mojeSn && !moje13)) return new Set();
  const dl = OS.map(p => day.dla && day.dla[p]).filter(Boolean), m = day.m13 || {};
  const sn = [day.sn, ...dl.map(q => q.sn)], m13 = [m.wsp, m.on, m.ona, ...dl.map(q => q.m13)];
  return new Set((mojeSn ? m13 : sn).filter(Boolean));
}
document.addEventListener('toggle', e => { const d = e.target; if (d && d.matches && d.matches('details.wyb-grp') && zmienCtx) { zmienCtx.otw = zmienCtx.otw || {}; zmienCtx.otw[d.dataset.grp] = d.open; } }, true);
function wierszWyboru(x, teraz, d, slot) {
  const otw = !!(zmienCtx && zmienCtx.rozw && zmienCtx.rozw[x.id]);
  const uzyte = zmienCtx && zmienCtx.uz && zmienCtx.uz.get(rodzinaDania(x)), mniej = [uzyte ? 'już w tym tygodniu: ' + uzyte.map(i => DNI_KR[i]).join(', ') : '', ukryte(x.id) ? 'usunięte z listy' : '', x.czas ? esc(x.czas) : '', `${String(r0(x.razem.bialko / x.razem.kcal * 1000) / 10).replace('.', ',')} g białka / 100 kcal`].filter(Boolean).join(' · ');
  return `<div class="wiersz wyb-w ${ukryte(x.id) ? 'ukryte' : ''}"><div class="wyb-rz"><button class="wybor ${x.id === teraz ? 'teraz' : ''}" data-wybierz="${d}:${slot}:${esc(x.id)}">${Obr.html(x)}<span class="tx">${x.id === teraz ? '<span class="wyb-teraz">obecnie w planie</span>' : ''}<b>${gwiazdki(x.id)}${nazwaDania(x)}</b>
      <span class="mute">${mniej}</span>${smakTagi(x.id) || (x.tylko_wybor && bazaSlotu(slot) !== 'm13') ? `<span class="mute wyb-tagi">${[smakTagi(x.id), x.tylko_wybor && bazaSlotu(slot) !== 'm13' ? 'na świeżo, nie na wieczór wcześniej' : ''].filter(Boolean).join(' · ')}</span>` : ''}</span></button>
      <button class="wyb-wiecej ${otw ? 'akt' : ''}" data-wyb-wiecej="${esc(x.id)}" aria-expanded="${otw}" aria-label="Więcej: zdjęcie i usuwanie z listy">${IK.kropki}</button></div>
      ${otw ? `<div class="oceny">${przyciskiOceny(x.id)}</div>` : ''}</div>`;
}
function listaWyboru(q) {
  const { d, slot, teraz, pula } = zmienCtx;
  zmienCtx.uz = bazaSlotu(slot) === 'ob' ? uzyteObiady(d) : null;
  const slowa = slowaZ(q);
  const rang = x => (ukryte(x.id) ? 20 : 10);
  const kto = BAZY_OS.includes(bazaSlotu(slot)) ? (zmienCtx.dla && zmienCtx.dla !== 'oboje' ? [zmienCtx.dla] : OS) : osobySlotu(slot), zakazane = pula.filter(x => !dopuszcza(x, kto)), pokaz = !!zmienCtx.pokazZakazane;
  // w każdej grupie dania od najwyżej ocenianych (średnia osób tego posiłku), bez oceny jak 6
  const srO = x => { const v = ocenaSr(x.id, kto); return v === null ? 6 : v; };
  const zaj = zajeteSniadania(d, slot), bezJajek = jajkaTegoDnia(d, slot), lista = pula.filter(x => (pokaz || dopuszcza(x, kto) || x.id === teraz) && (x.id === teraz || !zaj.has(x.id)) && (x.id === teraz || !bezJajek || skladnikGlowny(x.nazwa) !== 'jajka') && (!ukryte(x.id) || zmienCtx.pokazUkryte || x.id === teraz) && slowa.every(w => szukany(x).includes(w))).sort((x, y) => rang(x) - rang(y) || srO(y) - srO(x) || x.nazwa.localeCompare(y.nazwa, 'pl'));
  const nUkr = pula.filter(x => ukryte(x.id) && x.id !== teraz).length, nJaj = bezJajek ? pula.filter(x => x.id !== teraz && !zaj.has(x.id) && skladnikGlowny(x.nazwa) === 'jajka' && dopuszcza(x, kto)).length : 0;
  const info = (zakazane.length ? `<p class="mute" style="margin:4px 0">${pokaz ? 'Pokazuję też' : 'Ukryłem'} ${zakazane.length} ${mn(zakazane.length, 'danie', 'dania', 'dań')} z wykluczonymi składnikami. <button class="btn maly" data-pokaz-zakazane>${pokaz ? 'Ukryj je' : 'Pokaż mimo to'}</button></p>` : '') + (nUkr ? `<p class="mute" style="margin:4px 0">Usunięte z listy: ${nUkr}. <button class="btn maly" data-pokaz-ukryte>${zmienCtx.pokazUkryte ? 'Schowaj je' : 'Pokaż'}</button></p>` : '') + (nJaj ? `<p class="mute" style="margin:4px 0">Ukryłem ${nJaj} ${mn(nJaj, 'danie', 'dania', 'dań')} z jajkami: ten dzień ma już danie z jajkami.</p>` : '');
  if (!lista.length) { $('#lista-wyboru').innerHTML = info + `<div class="pusty">${ILU.brakWynikow}Nic nie pasuje do tych słów.</div>`; return; }
  // grupy rozsuwane: rodzaje dań; przy szukaniu wszystko rozsunięte, inaczej otwarta tylko grupa z obecnym daniem
  const grupy = new Map();
  for (const x of lista) { const g = ukryte(x.id) ? 'Ukryte' : grupaDania(x, slot); (grupy.get(g) || grupy.set(g, []).get(g)).push(x); }
  const kolej = [...grupyDlaSlotu(lista[0], slot), 'Ukryte'], nazwy = [...grupy.keys()].sort((a, b) => (kolej.indexOf(a) < 0 ? 99 : kolej.indexOf(a)) - (kolej.indexOf(b) < 0 ? 99 : kolej.indexOf(b)));
  const wybrana = zmienCtx.grupa && grupy.has(zmienCtx.grupa) ? zmienCtx.grupa : null, pokazane = wybrana ? [wybrana] : nazwy;
  const chipy = nazwy.length > 1 ? `<div class="wyb-chipy" role="group" aria-label="Rodzaj dania"><button class="chip ${wybrana ? '' : 'akt'}" data-wyb-grupa="">Wszystkie <b>${lista.length}</b></button>${nazwy.map(g => `<button class="chip ${wybrana === g ? 'akt' : ''}" data-wyb-grupa="${esc(g)}">${esc(g)} <b>${grupy.get(g).length}</b></button>`).join('')}</div>` : '';
  const prop = !slowa.length && !wybrana && !zmienCtx.pokazUkryte && !zmienCtx.pokazZakazane ? propozycjeHtml(lista, kto) : '';
  const tu = DB.dania.get(teraz), gTu = tu ? grupaDania(tu, slot) : '';
  if (!wybrana && gTu) pokazane.sort((a, b) => (b === gTu) - (a === gTu));   // najpierw rodzaj dania, które teraz tu jest
  $('#lista-wyboru').innerHTML = info + prop + (prop ? '<h3 class="prop-reszta">Wszystkie dania</h3>' : '') + chipy + pokazane.map(g => `<section class="wyb-sek" data-grp="${esc(g)}">${wybrana ? '' : `<h3 class="wyb-nag">${esc(g)} <span class="licznik">${grupy.get(g).length}</span></h3>`}${grupy.get(g).map(x => wierszWyboru(x, teraz, d, slot)).join('')}</section>`).join('');
}
// Trzy propozycje na górze „Zmień danie”: ten sam rodzaj i pora, najmniej brakujących rzeczy w lodówce, białko na kcal zbliżone do obecnego, niepowtórzone w tygodniu.
const brakiWLodowce = (skl, ile) => skl.filter(i => i.produkt && i.ilosc && !ZAKLADANE.test(znorm(i.produkt))).filter(i => { const st = lodowka[i.produkt], q = st && st[i.jednostka]; if (q == null) return !(st && Object.keys(st).length); return q < ile(i) * 0.6; }).map(i => i.produkt);
function wynikWyboru(d, slot, id, kto) {   // kcal i białko obu osób po wstawieniu dania (liczone na kopii planu)
  const t = { start: plan.start, dni: JSON.parse(JSON.stringify(plan.dni)) }, c = cele(), day = t.dni[d], b = bazaSlotu(slot);
  let sl = slot;
  if (zmienCtx.dla && zmienCtx.dla !== 'oboje' && BAZY_OS.includes(b)) sl = nazwaSl(b, zmienCtx.dla);
  ustawNaKlonie(t, d, sl, id, c);
  const g = oblicz(t, c).garnki.find(x => x.d === d && x.slot === sl);
  if (!g) return null;
  return { g, porcje: g.porcje.filter(q => q.d === d).map(q => ({ p: q.p, kcal: q.kcal + (g.dosypka && q.p === 'on' ? g.dosypka.kcal : 0), b: q.b + (g.dosypka && q.p === 'on' ? g.dosypka.b : 0) })) };
}
function propozycjeHtml(lista, kto) {
  const { d, slot, teraz } = zmienCtx, tu = DB.dania.get(teraz);
  const gest = x => x.razem && x.razem.kcal ? x.razem.bialko / x.razem.kcal : 0;
  const kand = lista.filter(x => x.id !== teraz && !ukryte(x.id) && dopuszcza(x, kto) && !(zmienCtx.uz && zmienCtx.uz.get(rodzinaDania(x))) && (!tu || rodzinaDania(x) !== rodzinaDania(tu)));
  const pkt = x => (tu && x.typ !== tu.typ ? 100 : 0) + (tu && grupaDania(x, slot) === GRUPY_MIESO[0] && grupaDania(tu, slot) !== GRUPY_MIESO[0] ? 20 : 0) + brakiWLodowce(x.skladniki, i => i.ilosc).length + Math.abs(gest(x) - (tu ? gest(tu) : gest(x))) * 100 - ((v => v === null ? 6 : v)(ocenaSr(x.id, kto)) - 6);
  const wyn = [], grupy = new Set();
  const sort = kand.map(x => [pkt(x), x]).sort((a, b) => a[0] - b[0] || a[1].nazwa.localeCompare(b[1].nazwa, 'pl')).map(p => p[1]);
  for (const x of sort) { if (wyn.length === 3) break; const k = skladnikGlowny(x.nazwa) || x.id; if (!grupy.has(k)) { grupy.add(k); wyn.push(x); } }
  for (const x of sort) { if (wyn.length === 3) break; if (!wyn.includes(x)) wyn.push(x); }
  const karty = wyn.map(x => {
    let r = null; try { r = wynikWyboru(d, slot, x.id, kto); } catch (e) { r = null; }
    const br = [...new Set(r ? brakiWLodowce(r.g.dish.skladniki, i => i.ilosc * skala(r.g, i)) : brakiWLodowce(x.skladniki, i => i.ilosc))];
    return `<button class="prop" data-wybierz="${d}:${slot}:${esc(x.id)}">${Obr.html(x)}<span class="prop-tx"><b>${nazwaDania(x)}</b>${r ? `<span class="prop-os">${r.porcje.map(q => `<span class="${q.p}"><i>${ETY[q.p]}</i> ${r0(q.kcal)} kcal · ${r0(q.b)} g białka</span>`).join('')}</span>` : ''}<small>${br.length ? 'Dokupić: ' + esc(br.slice(0, 3).join(', ')) + (br.length > 3 ? ` i ${br.length - 3} ${mn(br.length - 3, 'inną rzecz', 'inne', 'innych')}` : '') : 'Wszystko macie w lodówce'}${x.czas ? ' · ' + esc(x.czas.replace(/\s*\(.*$/, '')) : ''}</small></span></button>`;
  }).join('');
  return karty ? `<section class="prop-sek"><h3>Pasują na ten posiłek</h3>${karty}</section>` : '';
}
function ocen(id, v, p) {
  { if (oceny[id] === v) delete oceny[id]; else oceny[id] = v; LS.set('oceny', oceny); Z([[['oceny', id], oceny[id]]]); if (v === -1 && oceny[id] === -1) pokazToast('Danie usunięte z listy. Wrócisz do niego przyciskiem „Pokaż” pod wyszukiwarką'); }
  if ($('#modal').hidden) return rysuj();
  odroczone = true;   // po zamknięciu okna odświeżę widok (gwiazdki przy daniach)
  const y = $('#modal-box').scrollTop;
  if (zmienCtx && $('#szukaj')) listaWyboru($('#szukaj').value);
  else if ($('#spont-lista')) listaSpont();
  else document.querySelectorAll('.przepis-gora .oceny').forEach(el => { el.innerHTML = przyciskiOceny(id); });
  $('#modal-box').scrollTop = y;
}
// Ustawia danie i/lub docelowe białko na kcal w posiłku. Jeśli posiłek był już zjedzony, cofa zdjęte składniki starego dania
// i zdejmuje składniki nowego, więc lodówka, lista zakupów, makro i przepis zawsze mówią to samo.
function ustawDanie(d, slot, id, ratio) {
  const day = plan.dni[d], w0 = oblicz(plan, cele());
  const stary = w0.garnki.find(g => g.d === d && g.slot === slot);
  const jedzone = stary ? dniGarnka(stary).filter(dd => zuzyte[kluczZ(dd, slot)]) : [];
  jedzone.forEach(dd => zjedz(stary, dd, false));
  day.ratio = day.ratio || {};
  const zm = [];
  if (!stary || id !== stary.dish.id) {
    if (osobaSlotu(slot)) { const po = osobaSlotu(slot), ba = bazaSlotu(slot); day.dla = day.dla || {}; day.dla[po] = day.dla[po] || {}; day.dla[po][ba] = id; }
    else if (slot === 'm13') day.m13.wsp = id; else if (slot === 'm13ona') day.m13.ona = id; else if (slot === 'm13on') day.m13.on = id; else day[slot] = id;
    const pole = osobaSlotu(slot) ? ['dla', osobaSlotu(slot), bazaSlotu(slot)] : slot === 'm13' ? ['m13', 'wsp'] : slot === 'm13ona' ? ['m13', 'ona'] : slot === 'm13on' ? ['m13', 'on'] : [slot];
    zm.push([['dni', d, ...pole], id]);
    if (day.fix && day.fix[slot]) { delete day.fix[slot]; zm.push([['dni', d, 'fix', slot], undefined]); }      // dopasowanie do opakowań dotyczyło starego dania
  }
  if (ratio != null && isFinite(ratio)) { day.ratio[slot] = ratio; zm.push([['dni', d, 'ratio', slot], ratio]); }
  if (day.bial && day.bial[slot] != null && ((ratio != null && isFinite(ratio)) || !stary || id !== stary.dish.id)) { delete day.bial[slot]; zm.push([['dni', d, 'bial', slot], undefined]); }   // dosypka (day.dosyp) zostaje: to ta sama odżywka i skyr obok nowego koktajlu
  LS.set('plan', plan); Z(zm);
  if (jedzone.length) { const g2 = oblicz(plan, cele()).garnki.find(g => g.d === d && g.slot === slot); if (g2) jedzone.forEach(dd => zjedz(g2, dd, true)); }
}
// Ustawia dania „tylko dla jednej osoby” albo wraca do wspólnego (czyści osobne dania danego posiłku).
function czyscDla(d, b, osoby) {
  const day = plan.dni[d], zm = [];
  (osoby || OS).forEach(p => { if (day.dla && day.dla[p] && day.dla[p][b]) { delete day.dla[p][b]; zm.push([['dni', d, 'dla', p, b], undefined]); const sp = nazwaSl(b, p); if (day.ratio && day.ratio[sp] !== undefined) { delete day.ratio[sp]; zm.push([['dni', d, 'ratio', sp], undefined]); } const kz = kluczZ(d, sp); if (zuzyte[kz]) { oddaj('zj|' + kz, zuzyte[kz]); if (brak['zj|' + kz]) ustawBrak('zj|' + kz); delete zuzyte[kz]; LS.set('zuzyte', zuzyte); zm.push([['zuzyte', kz], undefined]); } } });
  if (zm.length) { LS.set('plan', plan); Z(zm); }
}
// Woreczek mięsa: 350 g. Obiad na dwoje to 1 woreczek, garnek na 2 dni 2, drugie śniadanie jego pół (175 g). Gdy w dniu rozmrażasz woreczek, a zjadasz tylko jego część, reszta zostaje rozmrożona:
// apka przypomina i podpowiada, żeby następnego dnia było coś z tym samym mięsem.
const WOREK = 350;
const slowoMiesa = prod => { const n = znorm(prod); return /kurczak/.test(n) ? 'kurczak' : /indyk/.test(n) ? 'indyk' : /wolowin/.test(n) ? 'wołowina' : /wieprz|poledwicz/.test(n) ? 'wieprzowina' : n.split(' ')[0]; };
function resztaWoreczka(d, w) {
  w = w || oblicz(plan, cele());
  const per = {};
  for (const g of w.garnki) {
    if (g.d !== d || zuzyte[kluczZ(d, g.slot)]) continue;      // tylko posiłki gotowane tego dnia i jeszcze niezjedzone
    for (const i of g.dish.skladniki) if (stala(i) && !i.worek && i.jednostka === 'g' && !/paluszki|ćwiartki/.test(i.produkt)) { const o = per[i.produkt] = per[i.produkt] || { prod: i.produkt, total: 0, slot: g.slot }; o.total += Math.round(i.ilosc * (g.nF || 1)); }
  }
  const out = [];
  for (const o of Object.values(per)) {
    const worki = Math.ceil(o.total / WOREK - 0.05), rest = Math.round((worki * WOREK - o.total) / 5) * 5;
    if (o.total <= 0 || rest < 0.25 * WOREK) continue;
    const jutro = d < 6 && w.garnki.some(g => g.d === d + 1 && !zuzyte[kluczZ(d + 1, g.slot)] && g.dish.skladniki.some(i => i.produkt === o.prod && stala(i)));
    out.push({ prod: o.prod, total: o.total, rest, slot: o.slot, jutro });
  }
  return out;
}
function kartaReszta(d, w, karta) {
  return resztaWoreczka(d, w).map(x => {
    const nazwa = slowoMiesa(x.prod), jutroSlot = /^m13/.test(x.slot) && d < 6 ? (plan.dni[d + 1].m13 && plan.dni[d + 1].m13.wsp ? 'm13' : 'm13on') : null;
    const dalej = x.jutro ? 'Jutro też masz danie z tym mięsem, więc zużyjesz je całe.' : d < 6 ? 'Wybierz na jutro coś z tym mięsem, żeby zużyć je całe.' : 'Zużyj resztę w pierwszych dniach nowego tygodnia.';
    return `<div class="${karta ? 'karta zad' : 'wieczor'} reszta-wor"><b>Rozmrożony woreczek ${esc(nazwa)} (${WOREK} g): dziś zjesz ${x.total} g, zostaje ${x.rest} g</b><p class="mute" style="margin:4px 0 6px">${dalej}</p>${!x.jutro && jutroSlot ? `<button class="btn maly" data-reszta="${d + 1}:${jutroSlot}:${esc(nazwa)}">Wybierz na jutro</button>` : ''}</div>`;
  }).join('');
}
// Podobne dania (np. spaghetti zwykłe i z klopsikami) liczą się w tygodniu jako powtórzenie.
const RODZINY = [['spaghetti', /spaghetti|bolognese/], ['lasagne', /lasagne/], ['zapiekanka', /zapiekank/], ['chili', /\bchili\b/], ['kurczak w sosie śmietanowym', /kurczak w sosie (smietanowo|kremowym)/]];
const rodzinaDania = x => { const n = znorm(x.nazwa || ''), r = RODZINY.find(([, re]) => re.test(n)); return r ? r[0] : x.id; };
// Obiady tygodnia (poza dniem `bez`): rodzina dania → dni, w które jest w planie.
function uzyteObiady(bez) {
  const m = new Map();
  plan.dni.forEach((dd, i) => { if (i === bez || !dd.ob) return; const x = DB.dania.get(dd.ob); if (!x) return; const k = rodzinaDania(x); (m.get(k) || m.set(k, []).get(k)).push(i); });
  return m;
}
// Dwa dania z jajkami w śniadaniach jednego dnia (np. jajecznica i tortilla z jajecznicą) odpadają: w śniadaniu i drugim śniadaniu tego dnia jajka tylko raz.
function jajkaTegoDnia(d, slot) {
  const day = plan.dni[d], b = bazaSlotu(slot); if (!day || !(b === 'sn' || b === 'm13' || slot === 'm13on' || slot === 'm13ona')) return false;
  const dl = OS.map(pp => day.dla && day.dla[pp]).filter(Boolean), m = day.m13 || {};
  const ids = b === 'sn' ? [m.wsp, m.on, m.ona, ...dl.map(q => q.m13)] : [day.sn, ...dl.map(q => q.sn)];
  return ids.filter(Boolean).some(id => { const x = DB.dania.get(id); return x && skladnikGlowny(x.nazwa) === 'jajka'; });
}
// Dzień objęty ostatnimi zakupami (znacznik wyprawy odhaczone.zakTrip = dni, na które kupiliście): jego dań nie zamieniam automatycznie, bo nowe danie nie byłoby w zakupach.
const dzienKupiony = iso => { const sig = (odhaczone && odhaczone.zakTrip) || (inny && inny.odhaczone && inny.odhaczone.zakTrip) || ''; return String(sig).split(',').includes(iso); };
// Po ręcznym wyborze obiadu: ten sam (albo bardzo podobny) obiad ułożony losowo w innym dniu tygodnia zamieniam na inny. Dni wybrane ręcznie, zablokowane i zjedzone zostają.
function przelosujPowtorzone(d) {
  const day = plan.dni[d], x = DB.dania.get(day.ob); if (!x) return null;
  const k = rodzinaDania(x), dni = [];
  plan.dni.forEach((dd, i) => { if (i === d || !dd.ob || dzienKupiony(dodajDni(plan.start, i)) || zuzyte[kluczZ(i, 'ob')] || (dd.blok && dd.blok.ob) || (dd.reczne && dd.reczne.ob)) return; const y = DB.dania.get(dd.ob); if (y && rodzinaDania(y) === k) dni.push(i); });
  if (!dni.length) return null;
  const sn = snapStanu(), opisy = [];
  for (const i of dni) {
    const dd = plan.dni[i], stary = DB.dania.get(dd.ob), uz = new Set(plan.dni.filter(q => q.ob).map(q => rodzinaDania(DB.dania.get(q.ob) || { id: q.ob })));
    const dniaTyp = ({ 2: 'obiad_sroda', 5: 'obiad_sobota', 6: 'obiad_niedziela' })[i];
    const kand = puleOb(dd).filter(y => !ukryte(y.id) && dopuszcza(y, OS) && !uz.has(rodzinaDania(y)) && (dd.ob2 ? y.typ === stary.typ : (y.typ === 'obiad' || y.typ === dniaTyp)));
    if (!kand.length) continue;
    const nowy = kand[Math.floor(Math.random() * kand.length)], st = oblicz(plan, cele()).garnki.find(g => g.d === i && g.slot === 'ob');
    ustawDanie(i, 'ob', nowy.id, st ? st.P / st.K : null);
    opisy.push(`${DNI_KR[i]}: ${nowy.nazwa}`);
  }
  return opisy.length ? { sn, tekst: `„${x.nazwa}” jest już w tym tygodniu, więc losowy obiad zamieniłem na inny (${opisy.join('; ')})` } : null;
}
// To samo co przelosujPowtorzone, ale dla śniadania (slot 'sn') i drugiego śniadania dla niego (slot 'm13on'): powtórzone danie z losowego dnia tygodnia zamieniam na inne.
function przelosujSniadania(d, slot) {
  const pobierz = dd => slot === 'sn' ? dd.sn : (dd.m13 && !dd.m13.wsp ? (slot === 'm13ona' ? dd.m13.ona : dd.m13.on) : null);
  const id = pobierz(plan.dni[d]); if (!id) return null;
  const owsianka = x => /^owsianka/.test(x || ''), bokOws = (i, j) => slot === 'sn' && owsianka(id) && Math.abs(i - j) === 1;   // owsianka nie dwa dni po sobie
  const dni = []; plan.dni.forEach((dd, i) => { if (i !== d && !dzienKupiony(dodajDni(plan.start, i)) && (pobierz(dd) === id || (bokOws(i, d) && owsianka(pobierz(dd)))) && !zuzyte[kluczZ(i, slot)] && !(dd.blok && dd.blok[slot]) && !(dd.reczne && dd.reczne[slot])) dni.push(i); });
  if (!dni.length) return null;
  const sn = snapStanu(), opisy = [], baza = slot === 'sn' || slot === 'm13ona' ? pulaSniadan() : DB.pula.m13on;
  for (const i of dni) {
    const dd = plan.dni[i], uz = new Set(plan.dni.map(pobierz).filter(Boolean));
    const kand = baza.filter(y => !ukryte(y.id) && !y.tylko_wybor && !uz.has(y.id) && dopuszcza(y, OS) && !zajeteSniadania(i, slot).has(y.id) && !(skladnikGlowny(y.nazwa) === 'jajka' && jajkaTegoDnia(i, slot)) && !(slot === 'sn' && owsianka(y.id) && [i - 1, i + 1].some(j => plan.dni[j] && owsianka(plan.dni[j].sn))));
    if (!kand.length) continue;
    const nowy = kand[Math.floor(Math.random() * kand.length)], st = oblicz(plan, cele()).garnki.find(g => g.d === i && g.slot === slot);
    ustawDanie(i, slot, nowy.id, st ? st.P / st.K : null);
    opisy.push(`${DNI_KR[i]}: ${nowy.nazwa}`);
  }
  return opisy.length ? { sn, tekst: `„${DB.dania.get(id).nazwa}” powtarza się w tym tygodniu (albo owsianka wypada dwa dni po sobie), więc losowe danie zamieniłem na inne (${opisy.join('; ')})` } : null;
}
function wybierz(d, slot, id) {
  if (zmienCtx && zmienCtx.start && plan.start !== zmienCtx.start) {   // w trakcie wyboru tygodnie zamieniły się miejscami (np. drugi telefon): zmieniam danie w tym tygodniu, który oglądasz
    if (inny && inny.start === zmienCtx.start) przelaczTydzien();
    else { zmienCtx = null; $('#modal').hidden = true; rysuj(); pokazToast('Ten tydzień zmienił się na drugim telefonie. Otwórz dzień jeszcze raz.'); return; }
  }
  const day = plan.dni[d], b = bazaSlotu(slot), dla = zmienCtx && zmienCtx.dla;
  if (BAZY_OS.includes(b) && !(b === 'ob' && day.ob2) && !(b === 'm13' && !day.m13.wsp)) {
    const solo = OS.filter(pp => !dlaOsoby(day, pp, b)), tylkoTaOsoba = slot === b && solo.length === 1 && solo[0] === dla;      // wspólny slot je już tylko ta osoba: zwykła zmiana
    if (dla && dla !== 'oboje' && !tylkoTaOsoba) {            // tylko dla jednej osoby
      const sl = nazwaSl(b, dla);
      if (!dlaOsoby(day, dla, b)) {
        if (zuzyte[kluczZ(d, b)]) { pokazToast('Najpierw odznacz „zjedzone” przy tym posiłku.'); return; }
        day.dla = day.dla || {}; day.dla[dla] = day.dla[dla] || {}; day.dla[dla][b] = id; LS.set('plan', plan); Z([[['dni', d, 'dla', dla, b], id]]);
      } else { const st = oblicz(plan, cele()).garnki.find(g => g.d === d && g.slot === sl); ustawDanie(d, sl, id, st && id !== st.dish.id ? st.P / st.K : null); }
      odroczone = false; zmienCtx = null; $('#modal').hidden = true; rysuj(); return;
    }
    if ((!dla || dla === 'oboje') && OS.some(pp => dlaOsoby(day, pp, b))) czyscDla(d, b);      // „dla obojga”: wracam do jednego, wspólnego dania
    slot = b;
  }
  const stary = oblicz(plan, cele()).garnki.find(g => g.d === d && g.slot === slot);
  const zmiana = stary && id !== stary.dish.id;
  ustawDanie(d, slot, id, zmiana ? stary.P / stary.K : null);      // nowe danie dostaje białko na kcal jak poprzednie
  { const dz = plan.dni[d]; dz.reczne = dz.reczne || {}; dz.reczne[slot] = true; LS.set('plan', plan); Z([[['dni', d, 'reczne', slot], true]]); }   // ręczny wybór: przy kolejnych losowaniach powtórzeń ten dzień zostaje
  const powt = slot === 'ob' ? przelosujPowtorzone(d) : (slot === 'sn' || (m13Os(slot) && !jestKokt(id))) ? przelosujSniadania(d, slot) : null;
  odroczone = false; zmienCtx = null;
  $('#modal').hidden = true;
  rysuj();
  if (powt) toastCofnij(powt.tekst, powt.sn);
  else if (zmiana && dzienKupiony(dodajDni(plan.start, d))) pokazToast('Ten dzień był objęty zakupami: lista zakupów dopisze składniki nowego dania, a to, co kupiliście na stare, zostanie w lodówce', null, null, 9000);
}

// ---------- podpowiedzi: „za mało białka” ----------
let sugOsoba = null;
const opisPosilku = g => `${DNI_KR[g.d]} · ${poraG(g).split(' · ')[1]}${etSlotu(g.slot) ? ' (' + etSlotu(g.slot).slice(3) + ')' : ''}`;
const puleDla = g => { const day = plan.dni[g.d]; return bazaSlotu(g.slot) === 'k18' && g.dish.typ === 'deser' ? DB.pula.deser : m13Os(g.slot) ? pulaM13Os(g.dish.id) : bazaSlotu(g.slot) === 'ob' ? (puleOb(day)) : bazaSlotu(g.slot) === 'm13' ? DB.pula.m13kokt.concat(DB.pula.m13dania) : DB.pula[bazaSlotu(g.slot)]; };
function opcjeBialka(p, w) {
  const dostepne = w.garnki.filter(g => g.porcje.some(q => q.p === p) && !dniGarnka(g).some(dd => zuzyte[kluczZ(dd, g.slot)]));
  const prop = [], zamiany = [];
  const inny = OS.find(x => x !== p);   // druga osoba może wyrównać sobie białko własnymi posiłkami, więc wspólne dania nie są „zakazane”
  for (const g of dostepne) {
    const udz = sum(g.porcje.filter(q => q.p === p), q => q.udzial), udzI = sum(g.porcje.filter(q => q.p === inny), q => q.udzial), cur = g.P / g.K, wspolny = udzI > 0;
    const pkt = (n) => udz * (n.P - g.P) / 7;
    const maxr = rz(g.dish, g.K, 1, g.slot, g.porcje.length).P / g.K;
    if (maxr > cur + 0.002) {
      const r = cur + 0.6 * (maxr - cur), n = rz(g.dish, g.K, r, g.slot, g.porcje.length), zysk = pkt(n);
      if (zysk > 0.3 && n.a <= 1.8 * g.a + 1e-9 && n.b >= 0.5 * g.b) {   // bez absurdalnych zmian ilości
        const zm = [...n.lev].filter(i => i.ilosc).slice(0, 3).map(i => `${i.nazwa}: ${fqS(i, i.ilosc * skala(g, i))} → ${fq(i.ilosc * n.a, i.jednostka)}`);
        if (n.dodatek && !g.dodatek) zm.push(`+ skyr ${fq(n.dodatek.g, 'g')} obok dania`);
        prop.push({ g, r, zysk, zm, wspolny, real: udz * (n.P - g.P) / 7 });
      }
    }
    for (const c of puleDla(g)) {
      if (c.id === g.dish.id || ukryte(c.id) || !dopuszcza(c, [...new Set(g.porcje.map(q => q.p))])) continue;
      const mr = rz(c, g.K, 1, g.slot, g.porcje.length).P / g.K;
      if (mr <= cur + 0.002) continue;
      const r = cur + 0.7 * (mr - cur), n = rz(c, g.K, r, g.slot, g.porcje.length), zysk = pkt(n);
      if (zysk > 0.8) zamiany.push({ g, c, r, zysk, wspolny, real: udz * (n.P - g.P) / 7 });
    }
  }
  // najpierw posiłki tylko tej osoby (np. jej koktajl), potem wspólne dania; w obu grupach wg zysku
  const kol = (a, b) => (a.wspolny - b.wspolny) || b.zysk - a.zysk;
  prop.sort(kol); zamiany.sort(kol);
  return { prop, zamiany };
}
// Posiłki, które wolno poprawić w zapisanym planie: od dziś, niezjedzone, niezablokowane i z dni, na które nie ma jeszcze zakupów.
const wolnoPoprawic = (d, slot) => { const iso = dodajDni(plan.start, d), day = plan.dni[d]; return iso >= isoDzis() && !dzienKupiony(iso) && !zuzyte[kluczZ(d, slot)] && !(day.blok && day.blok[slot]); };
function autoPopraw(p) {
  let prop = 0, zam = 0;
  const bylo = plan.dni.map(d => JSON.stringify([d.bial, d.dosyp]));
  const gramy = wyrownajBialko(plan, cele(), wolnoPoprawic);
  if (gramy) { LS.set('plan', plan); Z(plan.dni.flatMap((day, d) => JSON.stringify([day.bial, day.dosyp]) === bylo[d] ? [] : [[['dni', d, 'bial'], day.bial || {}], [['dni', d, 'dosyp'], day.dosyp || {}]])); }
  for (let i = 0; i < 60; i++) {
    const c = cele(), w = oblicz(plan, c);
    if (sredniaOsoby(w, p, 'b') >= c[p].bMin) break;
    const o = opcjeBialka(p, w), a = o.prop[0], b = o.zamiany[0];
    if (a && (!b || a.wspolny <= b.wspolny)) { ustawDanie(a.g.d, a.g.slot, a.g.dish.id, a.r); prop++; }   // najpierw drobne zmiany gramatur
    else if (b && zam < 3) { ustawDanie(b.g.d, b.g.slot, b.c.id, b.r); zam++; }                         // potem wymiana dania (najwyżej 3 dania)
    else break;
  }
  return { prop, zam, gramy };
}
function oknoSugestie(p, ile) {
  sugOsoba = p;
  const c = cele(), w = oblicz(plan, c), sr = sredniaOsoby(w, p, 'b'), brak = c[p].bMin - sr, o = opcjeBialka(p, w);
  let h = `<div class="okno-gora bialko-gora"><h2 class="${p}">Białko — ${ETY[p]}</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>`;
  if (ile !== undefined) { const n = ile.prop + (ile.gramy || 0); h += `<div class="uwaga">${n || ile.zam ? `Dopasowałem ilości w ${n} ${n === 1 ? 'posiłku' : 'posiłkach'}${ile.zam ? ` i wymieniłem ${ile.zam} ${ile.zam === 1 ? 'danie' : 'dania'}` : ''}.` : 'Nie ma już czego poprawić: dni z zakupami i zjedzone posiłki zostają, a dalej nie da się zejść bez dziwnych porcji.'}</div>`; }
  const nad = sr > c[p].bHi + 0.5;
  const stan = `<div class="bi-stan ${p}"><span class="bi-liczba"><b>${r0(sr)}</b> g <small>średnio dziennie</small></span><span class="pasek"><i style="width:${Math.min(100, Math.round(sr / c[p].bMin * 100))}%"></i></span><span class="bi-cel">${nad ? `Cel ${c[p].bMin}–${c[p].bHi} g · jest ok. <b>${r0(sr - c[p].bHi)} g</b> ponad.` : brak <= 0 ? `Jest w celu (${c[p].bMin}–${c[p].bHi} g).` : `Cel min. ${c[p].bMin} g · brakuje ok. <b>${r0(brak)} g</b> dziennie.`}</span></div>`;
  h += stan;
  if (brak > 0) h += `<button class="btn glowny szeroki" data-auto-popraw="${p}">Popraw automatycznie</button><p class="mute bi-opis">Kalorie zostają bez zmian, a przeliczą się gramatury, lista zakupów i lodówka. Najpierw lekko zmienia gramatury składników w daniach, a jeśli to za mało — wymienia dania na bogatsze w białko.</p>`;
  const zysk = x => `+${(Math.round(x.real * 10) / 10).toString().replace('.', ',')} g / dzień`;
  const kogo = x => x.wspolny ? 'wspólne danie, zmieni też porcję drugiej osoby' : `tylko ${ETY[p]}`;
  if (nad) h += `<button class="btn glowny szeroki" data-auto-popraw="${p}">Popraw automatycznie</button><p class="mute bi-opis">Zmniejsza odżywkę, skyr i dosypkę w dniach bez zakupów, kalorie zostają. Gdy to za mało, nadwyżka wynika z samych dań: przy Waszych kaloriach nie da się jej zdjąć bez dziwnych porcji. Nowy tydzień układam już pod ten cel.</p>`;
  h += `<h3>Zmień proporcje w daniu</h3>` + (o.prop.length ? o.prop.slice(0, 5).map(x => `<div class="karta bi-karta"><div class="bi-kiedy"><span>${esc(opisPosilku(x.g))}</span><span class="bi-plus">${zysk(x)}</span></div><b class="bi-nazwa">${esc(x.g.dish.nazwa)}</b><p class="mute">${x.zm.length ? esc(x.zm.join(' · ')) : 'więcej składników białkowych kosztem reszty'}</p><p class="mute">${kogo(x)}</p>
    <button class="btn szeroki" data-sug="${x.g.d}|${x.g.slot}|${esc(x.g.dish.id)}|${x.r}">Zastosuj</button></div>`).join('') : '<p class="mute">Nic więcej nie da się dopasować w obecnych daniach.</p>');
  h += `<h3>Wymień danie jednym kliknięciem</h3>` + (o.zamiany.length ? o.zamiany.slice(0, 6).map(x => `<div class="karta bi-karta"><div class="bi-kiedy"><span>${esc(opisPosilku(x.g))}</span><span class="bi-plus">${zysk(x)}</span></div><s class="bi-stare">${esc(x.g.dish.nazwa)}</s><b class="bi-nazwa">→ ${esc(x.c.nazwa)}</b><p class="mute">${kogo(x)}</p>
    <button class="btn szeroki" data-sug="${x.g.d}|${x.g.slot}|${esc(x.c.id)}|${x.r}">Wymień</button></div>`).join('') : '<p class="mute">Brak lepszych zamienników.</p>');
  $('#modal-box').innerHTML = h;
  $('#modal').hidden = false;
}

// Opcje „zużyj resztkę”: dla każdej możliwej zamiany dania w planie liczę całą symulację zapasów od nowa i pokazuję tylko te, które naprawdę zmniejszają straty.
async function opcjeZuzycia(st, tyg0 = tygodnieZapisane()) {
  const c = cele(), baza = kosztCalkowity(tyg0), grupa = GRUPY_ROWNOW.find(g => g.has(st.prod)) || new Set([st.prod]), kand = [];
  const pulaSlotu = (day, slot) => bazaSlotu(slot) === 'sn' ? DB.pula.sn : m13Os(slot) ? pulaM13Os(((day.m13 || {})[slot === 'm13ona' ? 'ona' : 'on'])) : bazaSlotu(slot) === 'm13' ? DB.pula.m13kokt.concat(DB.pula.m13dania) : bazaSlotu(slot) === 'k18' ? ((DB.dania.get(day.k18) || {}).typ === 'deser' ? DB.pula.deser : DB.pula.k18) : (puleOb(day));
  for (const t of tyg0) t.dni.forEach((day, d) => {
    const ti = dzienIdx(dodajDni(t.start, d)); if (ti < 0 || ti < st.t0 || ti > st.wygasa) return;
    for (const [slot, teraz] of slotyDania(day)) {
      if ((t.zuz || {})[kluczZ(d, slot, t.start)] || osobaSlotu(slot) || osobySlotu(slot).every(pp => nieob(day, pp))) continue;
      for (const dish of pulaSlotu(day, slot)) { if (dish.id === teraz || ukryte(dish.id) || !dopuszcza(dish, osobySlotu(slot)) || !dish.skladniki.some(i => grupa.has(i.produkt) && i.ilosc)) continue; kand.push({ start: t.start, d, slot, dish, iso: dodajDni(t.start, d), stare: (DB.dania.get(teraz) || {}).nazwa || '' }); }
    }
  });
  const stratyProd = k => sum(k.straty.filter(x => x.prod === st.prod), x => x.q), out = [], przed = stratyProd(baza);
  let n = 0;
  for (const k of kand) {
    const tyg1 = klonTygodni(tyg0); ustawNaKlonie(tyg1.find(x => x.start === k.start), k.d, k.slot, k.dish.id, c);
    const po = kosztCalkowity(tyg1), dk = wynikZW(po) - wynikZW(baza);
    if (dk <= -0.25) out.push(Object.assign({}, k, { dk, zostaje: stratyProd(po), przed }));
    if (++n % 4 === 0) await new Promise(r => setTimeout(r));
  }
  const uniq = new Map(); out.sort((a, b) => a.dk - b.dk).forEach(x => { if (!uniq.has(x.dish.id)) uniq.set(x.dish.id, x); });
  return [...uniq.values()].slice(0, 5);
}
async function oknoZuzyj(prod) {
  const poz = Object.values(window._z.wynik).flat().find(x => x.produkt === prod && x.pomysly); if (!poz) return;
  const st = poz.pomysly.strata, naglowek = `<div class="okno-gora"><h2>Zużyj: ${esc(prod)}</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div><p class="mute">Po zakupie zostanie ok. <b>${esc(fmtStan(Math.round(st.q * 10) / 10, st.u))}</b>, a produkt psuje się po ${OTWARTE_DNI[prod] || '?'} dniach od otwarcia. Sprawdzam, które zamiany dań w planie zmniejszą straty (każdą liczę od nowa, razem z resztą zakupów).</p>`;
  $('#modal-box').innerHTML = naglowek + '<p class="pusty" style="padding:24px 0">Szukam…</p>'; $('#modal').hidden = false;
  const op = await opcjeZuzycia(st);
  if ($('#modal').hidden) return;
  $('#modal-box').innerHTML = naglowek + (op.length ? op.map(x => `<div class="wiersz"><button class="wybor" data-zuz-wstaw="${x.start}|${x.d}|${x.slot}|${esc(x.dish.id)}">${Obr.html(x.dish)}<span class="tx"><b>${esc(x.dish.nazwa)}</b><span class="mute">${dzienTxt(x.iso)} · ${esc(PORA[x.slot].split(' · ')[1])} · zastąpi: ${esc(x.stare)}</span><span class="mute">${x.zostaje < 1 ? 'po zmianie nie zostanie nic, co się zepsuje' : 'po zmianie zepsuje się tylko ok. ' + esc(fmtStan(Math.round(x.zostaje), st.u))}</span></span></button></div>`).join('') : '<p class="pusty" style="padding:24px 0">Żadna zamiana dania nie zmniejsza strat. Możesz zamrozić resztkę albo dodać ją do posiłku poza planem („Lodówka” → „Co ugotować z tego, co mamy?”).</p>');
}
const dzienTxt = iso => `${DNI_KR[(new Date(iso + 'T12:00:00').getDay() + 6) % 7]} ${krotkaData(iso)}`;
// Podział mięsa i ryb do lodówki / zamrażarki: zawsze liczony od DZIŚ na kolejne dni planu (niezależnie od zaznaczonych dni zakupów),
// więc da się go sprawdzić i wykonać także po zakupach zrobionych wcześniej.
// Woreczki potrzebne do jednego dania: sałatki pakuję po jednej porcji (osobny woreczek na każdą sałatkę), reszta to jeden woreczek na danie.
function woreczkiDla(g, i, dt) {
  const nb = skala(g, i) || g.nF || 1, baza = { dt, dish: g.dish.nazwa, slot: g.slot };   // z gośćmi: tyle, ile lista zakupów i przypomnienie
  if (i.worek) return Array.from({ length: Math.round(nb) }, () => ({ g: Math.round(i.ilosc), sal: true, ...baza }));
  return [{ g: Math.round(i.ilosc * nb), ...baza }];
}
const MIESO_DNI = 14;   // od dziś do końca zapisanych tygodni planu
function miesoPodzial(od, h) {
  const out = {}, doo = dodajDni(od, h - 1);
  for (const t of tygodnieZapisane()) {
    const wk = oblicz({ start: t.start, dni: t.dni }, cele());
    for (const g of wk.garnki) {
      const f = pozostalo(g, t.start, t.zuz), dni = dniGarnka(g).filter(d => !t.zuz[kluczZ(d, g.slot, t.start)]);
      if (f < 0.999 || !dni.length) continue;       // danie już ruszone: woreczek został użyty
      const dt = dodajDni(t.start, dni[0]); if (dt < od || dt > doo) continue;
      for (const i of g.dish.skladniki) if (i.ilosc && i.produkt && stala(i)) (out[i.produkt] = out[i.produkt] || []).push(...woreczkiDla(g, i, dt));
    }
  }
  return out;
}
// „2,5 kg”, „2500 g”, „2,5” (poniżej 50 = kilogramy) → gramy
function parsujMase(t) {
  const m = String(t || '').trim().toLowerCase().replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(kg|g)?$/); if (!m) return null;
  const v = parseFloat(m[1]); if (!(v > 0)) return null;
  return Math.round(m[2] === 'kg' ? v * 1000 : m[2] === 'g' ? v : (v < 50 ? v * 1000 : v));
}
// Rozdziela kupioną ilość B (g) na woreczki w kolejności dni: pełne woreczki, ewentualnie jeden niepełny, reszta „nie starczy”, albo nadwyżka.
function rozdzielMieso(bags, B) {
  const ord = bags.slice().sort((x, y) => x.dt.localeCompare(y.dt) || y.g - x.g), pelne = [], brak = []; let zost = B, czesc = null;
  for (const x of ord) {
    if (czesc || brak.length) { brak.push(x); continue; }
    if (zost >= x.g) { pelne.push(x); zost -= x.g; }
    else if (zost >= 0.35 * x.g) { czesc = { x, g: Math.round(zost / 5) * 5 }; zost = 0; }
    else brak.push(x);
  }
  return { pelne, czesc, brak, zostaje: Math.round(Math.max(0, zost) / 5) * 5, potrzeba: ord.reduce((a, x) => a + x.g, 0) };
}
const gTxt = g => g >= 1000 ? (g / 1000).toFixed(2).replace(/0$/, '').replace('.', ',') + ' kg' : g + ' g';
// Karta w Zakupach: bez wpisywania ilości. Worki są ustandaryzowane (WOREK g), więc pokazuję tylko, ile woreczków jakiej wielkości zrobić z każdego mięsa/ryby na najbliższe dni planu.
function kartaMiesa() {
  const dzis = isoDzis(), dane = miesoPodzial(dzis, MIESO_DNI), prods = Object.keys(dane).sort((a, b) => a.localeCompare(b, 'pl'));
  const ik = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5L12 6.5l2.5-2M9.5 19.5l2.5-2 2.5 2"/></svg>';
  let h = `<section class="karta miesc"><div class="miesc-gora"><span class="miesc-ik">${ik}</span><div><b>Podział mięsa i ryb</b><small>Jak zapakować do zamrażarki na najbliższe ${MIESO_DNI} dni (od ${dzienTxt(dzis)})</small></div></div>`;
  if (!prods.length) return h + `<p class="mute miesc-pusto">W planie na kolejne dni nie ma dań z mięsem ani rybą z zamrażarki.</p></section>`;
  h += `<p class="mute miesc-regula">Po zakupach dziel każde mięso i rybę na woreczki o stałej wadze, jedno danie to jeden woreczek. Nie musisz nic wpisywać.</p>`;
  h += prods.map(pr => {
    const bags = dane[pr], razem = bags.reduce((a, x) => a + x.g, 0), wg = {};
    bags.forEach(x => { const k = x.g + (x.sal ? 's' : ''); wg[k] = (wg[k] || 0) + 1; });
    const rozm = Object.keys(wg).sort((a, b) => parseInt(b) - parseInt(a)), sztuk = bags.length;
    const opis = rozm.map(k => `<span class="miesc-wor"><b>${wg[k]}×</b> ${parseInt(k)} g${k.endsWith('s') ? ' (sałatka)' : ''}</span>`).join('');
    return `<div class="miesc-prod"><div class="miesc-prod-gora"><b>${esc(pr)}</b><span class="mute">razem ok. ${esc(gTxt(razem))}</span></div><div class="miesc-wory">${opis}<span class="mute">${sztuk} ${mn(sztuk, 'woreczek', 'woreczki', 'woreczków')}</span></div></div>`;
  }).join('');
  return h + `<details class="miesc-tipy"><summary>Jak pakować i rozmrażać</summary><ul class="mute"><li>Woreczek 350 g to obiad dla pary. Danie gotowane na dwa dni (np. zupa, gar na dwa dni) ma jeden woreczek 700 g. Sałatki mają własne woreczki po 175 g: jedna sałatka to jeden woreczek, dwie sałatki to dwa. Połowa (175 g) to też porcja na jedną osobę, np. lunch jego o 13:00.</li><li>Ryby (łosoś, dorsz) pakuj tak samo, po 350 g. Paluszki rybne i inne gotowe produkty zostają w oryginalnych opakowaniach.</li><li>Woreczki strunowe, mięso rozpłaszczone na płasko, podpisane nazwą i datą; ważysz na wadze kuchennej.</li><li>Rozmrażanie w lodówce wieczorem dzień wcześniej (przypomnę w „Wieczorem na jutro”). Przy daniach robionych wieczorem dzień wcześniej mięso wyjmujesz dwa dni przed jedzeniem. Rozmrożonego surowego mięsa nie mrozisz ponownie.</li><li>Mięso i ryby zjadaj w ciągu ok. 3 miesięcy.</li></ul></details></section>`;
}
let zakOtw = false;
const zwOtw = {};   // zapamiętane rozwinięcia zwijanych kart na liście zakupów (nie otwieraj ich same po każdym odświeżeniu)
// „sob 21.11 – pon 23.11” zamiast listy dat (zakresy ciągłe, reszta po przecinku)
function zakresDni(wyb) {
  const d = [...wyb].sort(); if (!d.length) return 'nic nie zaznaczono';
  const grupy = []; d.forEach(x => { const g = grupy[grupy.length - 1]; if (g && dodajDni(g[g.length - 1], 1) === x) g.push(x); else grupy.push([x]); });
  const nb = t => t.replace(' ', '\u00a0');     // data nie łamie się w środku („ndz” / „22.11” w osobnych liniach)
  return grupy.map(g => g.length === 1 ? nb(dzienTxt(g[0])) : `${nb(dzienTxt(g[0]))}\u00a0–\u00a0${nb(dzienTxt(g[g.length - 1]))}`).join(', ');
}
// Układ listy jak w sklepie: działy zamiast „świeże / zapas / zamrażarka”.
const DZIALY = [
  ['warzywa', 'Warzywa i owoce', 'M5 19c0-8 5-14 14-14 0 9-6 14-14 14zM5 19l7-7'],
  ['nabial', 'Nabiał i jaja', 'M9 3h6v3l2 3v11H7V9l2-3zM7 13h10'],
  ['pieczywo', 'Pieczywo', 'M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v1h-1v7H5v-7H4z'],
  ['mieso', 'Mięso i ryby', 'M14 4a5 5 0 0 1 5 5c0 3-2 5-5 5l-3 3-3-3 3-3c0-3 0-7 3-7z'],
  ['mrozonki', 'Mrożonki', 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9'],
  ['spizarnia', 'Spiżarnia', 'M8 3h8v3H8zM6 6h12v15H6zM6 12h12']
];
function dzialSklepu(p) {
  const n = znorm(p.produkt);
  if (/mrozon|paluszki rybne/.test(n)) return 'mrozonki';
  if (/gnocchi|pestki|konserw|puszk|sloik|odsaczon|passata|koncentrat|ananas|tunczyk|kiszony|orzechow|(^| )sos |ketchup|musztard|dzem|miod|ocet|olej|oliwa/.test(n)) return 'spizarnia';
  if (/kurczak|indyk|wolowin|wieprzow|losos|dorsz|polędwicz|polendwicz|cwiartki|mielon|prega|lopatka|szynka|kielbas|boczek|parowk|filet|ryba|krewetk/.test(n) || (p.kat === 'zamrażarka')) return 'mieso';
  if (/chleb|bulk|tortilla|pieczywo|bagiet|buleczk/.test(n)) return 'pieczywo';
  if (/^(ser|serek)\b|skyr|jogurt|twarog|smietana|maslo|mleko|jaja|jajka|parmezan|feta|mozzarella|kefir|margaryn|odzywka bialkowa/.test(n)) return /odzywka/.test(n) ? 'spizarnia' : 'nabial';
  if (/cebul|marchew|papryk|ogorek|pomidor|^por\b|awokado|banan|jablk|cukini|salat|brokul|kalafior|seler|pietruszk|dyni|rzodkiewk|szpinak|pieczark|bataty|ziemniak|czosnek|cytryn|limonk|szczypior|natka|koperek|rukola|kapust|burak|szczaw|truskawk|maliny|jagod|mango|gruszk|pomarancz|kukurydza/.test(n)) return 'warzywa';
  return p.kat === 'świeże' ? 'warzywa' : 'spizarnia';
}
const zwykleWSzafce = n => /olej|oliwa|ocet|miod|musztard|ketchup|(^| )sos |dzem|koncentrat|pestki|orzechow|kakao|sezam|skrobia|syrop|odzywka/.test(znorm(n));
// „Mam to w domu”: dopisuję do lodówki tyle, ile brakuje do potrzeb z listy; pozycja przechodzi do „Masz już w lodówce”, a „Cofnij” zdejmuje dopisaną ilość.
function mamWDomu(prod) {
  const z = window._z, p = z && ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]).find(x => x.produkt === prod);
  if (!p || !p.brakuje) return;
  const dod = Object.entries(p.brakuje).map(([u, q]) => [u, Math.round(q * 100) / 100]).filter(([, q]) => q > 0);
  dod.forEach(([u, q]) => zmienLodowke(prod, u, q));
  rysuj();
  pokazToast(`Masz ${prod}: dopisano do lodówki ${dod.map(([u, q]) => fmtStan(q, u)).join(' + ')}`, 'Cofnij', () => { dod.forEach(([u, q]) => zmienLodowke(prod, u, -q, true)); rysuj(); }, 7000);
}
// „Mam to w domu”: pokazuje, ile tego jest w lodówce i ile potrzeba. Gdy produktu nie ma w lodówce, pyta, ile dodać.
// Arkusz pozycji z listy zakupów: wszystkie drugorzędne informacje i akcje, żeby wiersz listy zostawał czysty.
function oknoZakup(prod) {
  const z = window._z, p = z && ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]).find(x => x.produkt === prod);
  if (!p) return;
  const dod = (window._zkDod || {})[prod] || [], rs = resztaDoZuzycia(p, wybraneDni(), garnkiPlanu(wybraneDni()));
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>${esc(prod)}</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
    <p class="zk-sh-ile"><b>${esc(p.opk ? opakIle(p.opk) : p.ile)}</b>${p.opk ? ` <span class="mute">po ${esc(iloKr(p.opk.w, p.opk.u))}</span>` : ''}</p>
    <ul class="zk-sh-info">${dod.map(x => `<li>${esc(x.charAt(0).toUpperCase() + x.slice(1))}</li>`).join('')}</ul>
    ${rs ? `<button class="btn szeroki zk-sh-reszta" data-reszta-okno="${esc(prod)}">Zostanie ${esc(fmtStan(Math.round(rs.q * 10) / 10, rs.u))}: jak zużyć</button>` : ''}
    <div class="zk-sh-akcje"><button class="btn glowny szeroki" data-mam="${esc(prod)}">Mam to w domu</button><button class="btn szeroki" data-brak="${esc(prod)}">Brak w sklepie</button></div>`;
  $('#modal').hidden = false;
}
function oknoMamWDomu(prod) {
  const z = window._z, p = z && ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]).find(x => x.produkt === prod);
  if (!p || !p.brakuje) return;
  const u = Object.keys(p.brakuje)[0], ma = (p.ma && p.ma[u]) || 0, brak = p.brakuje[u], potrzeba = ma + brak, wLod = ma > 0.5;
  const poz = u === 'g' || u === 'ml' ? Math.round(wLod ? ma : potrzeba) : Math.round((wLod ? ma : potrzeba) * 100) / 100;
  const pole = `<div class="wpisz"><label class="wpisz-pole"><input type="text" inputmode="decimal" id="mam-q" value="${String(poz).replace('.', ',')}" aria-label="Ile ${wLod ? 'masz' : 'dodać'}"><span>${esc(u)}</span></label></div><input type="hidden" id="mam-p" value="${esc(prod)}"><input type="hidden" id="mam-u" value="${esc(u)}">`;
  $('#modal-box').innerHTML = wLod
    ? `<div class="okno-gora"><h2>${esc(prod)}</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
      <p class="mute">W lodówce masz <b>${fmtStan(ma, u)}</b>. Na wybrane dni potrzeba razem <b>${fmtStan(potrzeba, u)}</b>, więc do kupienia zostaje <b>${esc(p.ile)}</b>${p.dop ? ` (${esc(p.dop)})` : ''}.</p>
      ${p.reszta && p.reszta.ulamek > 0.6 ? `<p class="mute"><b>Brakuje tylko ok. ${fmtStan(brak, u)}, a trzeba by kupić całe opakowanie</b>, z którego zostanie ${fmtStan(p.reszta.q, p.reszta.u)}. Jeśli wystarczy Ci to, co masz, wybierz „Mam wystarczająco”, żeby tego nie kupować na zapas.</p>` : ''}
      <p class="mute">Jeśli w domu masz więcej, wpisz, ile masz naprawdę:</p>${pole}
      <button class="btn glowny szeroki" id="mamZapisz">Zapisz ilość</button>
      <button class="btn szeroki" data-mam-dopisz="${esc(prod)}" style="margin-top:8px">Mam wystarczająco (uzupełnij brakujące)</button>`
    : `<div class="okno-gora"><h2>${esc(prod)}</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
      <p class="mute"><b>Tego nie ma w lodówce.</b>${p.stanInna ? ` Masz ${esc(p.stanInna)}, ale w innej jednostce niż w przepisach.` : ''} Na wybrane dni potrzeba <b>${fmtStan(potrzeba, u)}</b>${/\.$/.test(fmtStan(potrzeba, u)) ? '' : '.'} Ile chcesz dodać do lodówki?</p>${pole}
      <button class="btn glowny szeroki" id="mamZapisz">Dodaj do lodówki</button>`;
  $('#modal').hidden = false;
  setTimeout(() => { const i = $('#mam-q'); if (i) { i.focus(); i.select(); } }, 60);
}
function zapiszMam() {
  const pr = $('#mam-p').value, u = $('#mam-u').value, v = liczbaIle($('#mam-q').value, u);
  if (!(v >= 0)) { pokazToast('Wpisz ilość, np. 500'); return; }
  ustawLodowke(pr, u, v);
  const lod = lodowka[pr] && lodowka[pr][u];
  if (lod != null && Math.abs(lod) < 0.01) { delete lodowka[pr][u]; if (!Object.keys(lodowka[pr]).length) delete lodowka[pr]; LS.set('lodowka', lodowka); Z([[['lodowka', pr, u], undefined]]); }
  $('#modal').hidden = true; rysuj();
  pokazToast(`${pr}: w lodówce ${fmtStan(v, u)}`);
}
// Rytm zakupów: poniedziałek (na wt–pt) i piątek (na sob–pon). Poza tymi dniami lista się nie wyświetla: lodówka ma wystarczyć do następnych zakupów,
// Przyciskiem można pokazać listę mimo to (na ten dzień).
const dzienZakupow = (d = isoDzis()) => !naWyjezdzie(d) && (regularnyZakup(d) || !!oknoPowrotu(d));
function nastZakupy(d = isoDzis()) { for (let i = 0; i < 90; i++) { const x = dodajDni(d, i); if (dzienZakupow(x)) return x; } return nastRegularny(d); }
// Odhaczenie na liście zakupów to tylko zaznaczenie („wzięte do koszyka”): lista zostaje cała, dopóki sami nie dopiszecie zakupów do lodówki.
// Zaznaczenia leżą w odhaczone['zakp|produkt'] = data (wspólne dla obu telefonów); starsze niż wczoraj się nie liczą.
const kluczZazn = prod => 'zakp|' + prod;
const zaznaczone = prod => { const v = odhaczone[kluczZazn(prod)]; return !!v && String(v) >= dodajDni(isoDzis(), -1); };
function zaznacz(prod, on) {
  const k = kluczZazn(prod);
  if (on) odhaczone[k] = isoDzis(); else delete odhaczone[k];
  LS.set('odhaczone', odhaczone); Z([[['odhaczone', k], on ? odhaczone[k] : undefined]]);
}
function usunStareZazn() {
  const zm = [], graf = dodajDni(isoDzis(), -1);
  for (const k of Object.keys(odhaczone)) if (k.startsWith('zakp|') && !(String(odhaczone[k]) >= graf)) { delete odhaczone[k]; zm.push([['odhaczone', k], undefined]); }
  if (zm.length) { LS.set('odhaczone', odhaczone); Z(zm); }
}
const ticksWyprawy = () => Object.entries(Object.assign({}, inny && inny.odhaczone, odhaczone)).filter(([k, v]) => k.startsWith('zak|') && v && typeof v === 'object');
// Przełącznik u góry Zakupów i Lodówki: dolny pasek ma cztery zakładki, a lista zakupów i lodówka to dwie strony jednej.
const przelaczZapasy = akt => `<div class="seg przelacz" role="tablist"><button data-tab="zakupy" role="tab" aria-selected="${akt === 'zakupy'}" class="${akt === 'zakupy' ? 'akt' : ''}">Lista zakupów</button><button data-tab="lodowka" role="tab" aria-selected="${akt === 'lodowka'}" class="${akt === 'lodowka' ? 'akt' : ''}">Lodówka</button></div>`;
const zwinMiesa = () => `<details class="zk-miesc" data-zw="mieso" ${zwOtw.mieso ? 'open' : ''}><summary>Podział mięsa i ryb na woreczki</summary>${kartaMiesa()}</details>`;
const OPAK_ODM = { karton: ['karton', 'kartony', 'kartonów'], butelka: ['butelka', 'butelki', 'butelek'], puszka: ['puszka', 'puszki', 'puszek'], 'słoik': ['słoik', 'słoiki', 'słoików'], kubek: ['kubek', 'kubki', 'kubków'], kostka: ['kostka', 'kostki', 'kostek'], 'pęczek': ['pęczek', 'pęczki', 'pęczków'], saszetka: ['saszetka', 'saszetki', 'saszetek'], sztuka: ['sztuka', 'sztuki', 'sztuk'], worek: ['worek', 'worki', 'worków'], bochenek: ['bochenek', 'bochenki', 'bochenków'], bloczek: ['bloczek', 'bloczki', 'bloczków'], 'kawałek': ['kawałek', 'kawałki', 'kawałków'], 'kawałek korzenia': ['kawałek', 'kawałki', 'kawałków'] };
// „2,29 l”, „1,5 kg”, „250 g”: ilość do pokazania na liście zakupów.
const iloKr = (q, u) => (u === 'g' || u === 'ml') && q >= 1000 ? String(Math.round(q / 10) / 100).replace('.', ',') + (u === 'g' ? ' kg' : ' l') : fmtStan(q, u);
const opakIle = o => { const f = OPAK_ODM[o.rodzaj]; return `${o.n} ${f ? mn(o.n, ...f) : o.rodzaj}`; };
const zkTytul = () => `<div class="zk-tytul"><h1>Zakupy</h1><button class="zk-skan" data-szybka="skan" aria-label="Skanuj kod" title="Skanuj kod"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${AKCJE.skan[1]}"/></svg></button></div>`;
const kartaZakWyjazd = () => `<div class="karta zk-bramka">${ILU.wyjazd}<b>Jesteście na wyjeździe do ${krotkaData(wyjazd.do)}</b><p class="mute">Na te dni nie ma zakupów. Lista wróci sama po powrocie.</p><button class="btn szeroki" data-szybka="wyjazd">Zmień daty wyjazdu</button></div>`;
function widokZakupyBramka() {
  const iso = nastZakupy(), idx = dzienTygIso(iso), pow = regularnyZakup(iso) ? null : oknoPowrotu(iso);
  const zakres = pow ? `${DNI_NA[idx]}–${DNI_NA[dzienTygIso(pow.doo)]}` : idx === 4 ? 'sobotę–poniedziałek' : 'wtorek–piątek';
  if (naWyjezdzie(isoDzis())) { $('#view').innerHTML = zkTytul() + przelaczZapasy('zakupy') + kartaZakWyjazd() + kartaWlasneZakupy() + zwinMiesa() + kartaWydatkiLink(); return; }
  let h = `${zkTytul()}${przelaczZapasy('zakupy')}<div class="karta zk-bramka">${ILU.bramkaZakupow}<b>Następne zakupy: ${DNI[idx].toLowerCase()} ${krotkaData(iso)}</b><p class="mute">Lista na ${zakres} pojawi się w ten dzień. Do tego czasu starcza to, co macie.</p>`;
  h += `<button class="btn szeroki" id="zakPokaz" style="margin-top:12px">Pokaż listę zakupów mimo to</button></div>`;
  h += kartaWlasneZakupy() + zwinMiesa() + kartaWydatkiLink();
  $('#view').innerHTML = h;
}
function widokZakupy() {
  // Kto jeszcze nic nie kupował (pusta lodówka, żadnego odhaczenia), dostaje listę od razu; termin zakupów to wtedy cienki pasek.
  if (!dzienZakupow() && LS.get('zakPokaz', '') !== isoDzis()) {
    const nowy = !Object.keys(lodowka).length && !Object.keys(Object.assign({}, inny && inny.odhaczone, odhaczone)).some(k => k.startsWith('zak'));
    if (!nowy) { widokZakupyBramka(); return; }
    LS.set('zakPokaz', isoDzis());
  }
  const dost = dniDostepne(), wyb = wybraneDni(), dzis = isoDzis();
  porzadki(() => zakNowaWyprawa(wyb));
  const z = zakupyDni(wyb), gp = garnkiPlanu(wyb);
  const klucz = kluczKup, wszystkie = ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]);
  const kupioneWyprawa = ticksWyprawy(), nazwyKupione = new Set(kupioneWyprawa.map(([k]) => k.slice(4)));
  porzadki(usunStareZazn);
  const razemPoz = wszystkie.length, kupione = kupioneWyprawa.length, zazn = wszystkie.filter(p => zaznaczone(p.produkt)).length, lacznie = razemPoz + kupione, cmp = porownajSklepy(z);
  const wskZak = wskazowka('zakupy', 'Zaznacz dni, na które kupujecie — lista sama się policzy i jest ułożona jak w sklepie. Odhaczone pozycje zostają na liście i spadają na koniec działu. Do lodówki trafiają dopiero po przycisku „Dopisz odhaczone do lodówki” na dole, więc lista nie znika, dopóki sami o tym nie zdecydujecie.');
  let h = `${zkTytul()}${przelaczZapasy('zakupy')}`;
  const wyjezd = !wyb.size && naWyjezdzie(dzis);
  if (wyjezd) h += kartaZakWyjazd();
  const wk = werdyktSklepow(cmp), wkPelny = wk && wk.n * 2 >= cmp.poz.length;   // werdykt na karcie tylko, gdy porównanie obejmuje co najmniej połowę listy
  h += `<div class="zk-gora ${kupione + zazn ? 'trwa' : ''}"><details class="zk-hero" data-zakdni ${zakOtw || (!wyb.size && !wyjezd) ? 'open' : ''}><summary><span class="wd-tx"><small>Zakupy na</small><b>${wyjezd ? 'po powrocie' : zakresDni(wyb)}</b></span><span class="wd-zmien">Zmień dni</span>
    <span class="zk-prog" ${wyjezd ? 'hidden' : ''}><span class="pasek"><i id="zkPasek" style="width:${lacznie ? Math.round((kupione + zazn) / lacznie * 100) : 0}%"></i></span><small id="zkLicz" data-kb="${kupione}">${lacznie ? `Kupione ${kupione + zazn} z ${lacznie}` : 'Brak pozycji'}</small>${razemPoz && cmp.znane ? `<small class="zk-kwota" title="szacunek z cen w bazie, bez promocji">do kupienia ok. ${Math.round(cmp.calosc)}&nbsp;zł</small>` : ''}${razemPoz && wkPelny && !wk.bezRoznicy ? `<small class="zk-taniej">Taniej w ${esc(wSklepie(wk.tani))} o ${zl(wk.roz)} (porównane produkty: ${wk.n} z ${cmp.poz.length})</small>` : ''}</span></summary><div class="zk-wybor">
    <div class="rzad-nag"><h3 style="margin:0">Na które dni kupujecie?</h3><span class="chips"><button class="chip" data-zakpreset="auto">Najbliższe zakupy</button><button class="chip" data-zakpreset="zero">Wyczyść</button></span></div>
    <p class="mute">Danie na kilka dni kupujecie w całości. Dni „bez niego / bez niej” są uwzględnione.</p>`;
  for (const t of tygodnieZapisane()) {
    const dniT = dost.filter(x => x.start === t.start), zak = dniT.filter(x => !nikogoWDomu(x.day)), wsz = zak.length > 0 && zak.every(x => wyb.has(x.iso));
    h += `<div class="tyg-nag"><b>${krotkaData(t.start)}–${krotkaData(dodajDni(t.start, 6))}</b><button class="chip ${wsz ? 'akt' : ''}" data-zakweek="${t.start}">cały tydzień</button></div>`;
    h += dniT.map(x => {
      if (nikogoWDomu(x.day)) return `<div class="dz-wiersz nieob ${x.iso < dzis ? 'minal' : ''}"><span class="dz-d"><b>${DNI_KR[x.d]}</b> ${krotkaData(x.iso)}${x.iso === dzis ? '<em class="dzis-znacz">dziś</em>' : ''}</span><span class="dz-o">${x.day.wyj ? 'wyjazd' : 'nie ma Was'}, nic nie kupujecie</span></div>`;
      const on = wyb.has(x.iso), ob = x.day.ob && DB.dania.get(x.day.ob), prev = x.d > 0 && t.dni[x.d - 1].ob2 && DB.dania.get(t.dni[x.d - 1].ob);
      const opis = ob ? ob.nazwa : prev ? 'obiad z poprzedniego dnia' : '';
      const kto = stanKto(x.day) !== 'oboje' ? `<span class="znaczek">tylko ${stanKto(x.day) === 'bezon' ? 'ONA' : 'ON'}</span>` : '';
      return `<button class="dz-wiersz ${on ? 'akt' : ''} ${x.iso < dzis ? 'minal' : ''}" data-zakdzien="${x.iso}"><span class="dz-d"><b>${DNI_KR[x.d]}</b> ${krotkaData(x.iso)}${x.iso === dzis ? '<em class="dzis-znacz">dziś</em>' : ''}</span><span class="dz-o">${esc(opis)} ${kto}</span><span class="ptak">${on ? '✓' : ''}</span></button>`;
    }).join('');
  }
  h += `</div></details>`;
  // sklep i trasa należą do tej samej karty co dni i postęp
  const sk = sklepAktywny(), wDzial = {}; wszystkie.forEach(p => { (wDzial[dzialSklepu(p)] = wDzial[dzialSklepu(p)] || []).push(p); });
  const uk = trasaUklad(wDzial, sk), maTrase = !!(trasa[sk] && Object.keys(trasa[sk]).length >= 8);
  if (razemPoz) h += `<div class="trasa-wiersz"><div class="chips" role="group" aria-label="Idę do sklepu">${sklepyDoWyboru().map(x => `<button class="chip ${x === sk ? 'akt' : ''}" data-sklepzak="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    ${maTrase ? `<small class="mute">${trasaTryb === 'moja' ? 'Lista wg Waszej trasy w sklepie.' : 'Standardowa kolejność działów.'}</small>
    <button class="link trasa-tryb" data-trasa-tryb="${trasaTryb === 'moja' ? 'std' : 'moja'}">${trasaTryb === 'moja' ? 'Pokaż standardową kolejność' : 'Użyj mojej trasy'}</button>` : ''}</div>`;
  h += `</div>`;
  if (wyjezd) { /* karta o wyjeździe wyżej */ }
  else if (!wyb.size) h += `<div class="karta pusta-karta"><b>Zaznacz przynajmniej jeden dzień</b><p class="mute">Kliknij „Zmień dni” powyżej.</p></div>`;
  else if (!razemPoz) h += `<div class="karta pusta-karta">${kupione ? ILU.zakupyZrobione : ILU.nicDoKupienia}<b>${kupione ? 'Zakupy zrobione' : 'Nic do kupienia'}</b><p class="mute">${kupione ? 'Wszystko z listy jest już w lodówce.' : 'Lodówka pokrywa wybrane dni.'}</p></div>`;
  const dopBtn = wszystkie.some(p => { const r = resztaDoZuzycia(p, wyb, gp); return r && opcjeDolozenia(p.produkt, r.q, r.u, gp).some(x => x.wz <= 0.5); }) ? `<button class="btn szeroki" id="dopasujOpak" style="margin:8px 0">Dopasuj przepisy do pełnych opakowań</button>` : '';
  const dzialyKol = uk ? uk.dzialy.map(k => DZIALY.find(d => d[0] === k)) : DZIALY;
  const reszty = [];
  for (const [kod, nazwa, ikona] of dzialyKol) {
    const l = wDzial[kod]; if (!l || !l.length) continue;
    const kup = l.filter(p => zaznaczone(p.produkt)).length;
    const posortL = l.slice().sort((a, b) => (zaznaczone(a.produkt) - zaznaczone(b.produkt)) || (uk ? (uk.tr[a.produkt] != null ? uk.tr[a.produkt] : uk.sr[kod]) - (uk.tr[b.produkt] != null ? uk.tr[b.produkt] : uk.sr[kod]) : 0) || a.produkt.localeCompare(b.produkt, 'pl')), posort = posortL.map(p => {
        const k = klucz(p.produkt), on = zaznaczone(p.produkt);
        const ci = cmp.info[p.produkt], cenyTxt = ci && Object.keys(ci.c).length > 1 ? Object.entries(ceny[p.produkt] || {}).filter(([sk]) => ci.c[sk] != null).sort((a, b) => cenaX(a[1]) - cenaX(b[1])).map(([sk, v]) => `${sk} ${zl(cenaX(v))}/${jednCeny(v.u)}`).join(' · ') : '';
        const rs = resztaDoZuzycia(p, wyb, gp); if (rs) reszty.push({ p: p.produkt, t: fmtStan(Math.round(rs.q * 10) / 10, rs.u) });
        const o = p.opk, pod = o ? (p.stan ? `brakuje ${iloKr(o.q, o.qu || o.u)} · masz ${p.stan}` : `potrzeba ${iloKr(o.q, o.qu || o.u)}`) : p.stan ? `masz ${p.stan}, potrzeba ${p.potrzebaTxt}` : p.stanInna ? `w lodówce: ${p.stanInna}` : p.dop;
        const info = [p.dop, p.stan ? `masz w lodówce ${p.stan}, a potrzeba razem ${p.potrzebaTxt}` : '', p.stanInna ? `w lodówce masz ${p.stanInna}, ale w innej jednostce niż w przepisach, więc tego nie odliczam` : '', p.uwagaAuto].filter(Boolean).join(' · '), dod = [info, cenyTxt ? `taniej: ${cenyTxt}` : '', p.uzycia && p.uzycia.length ? 'potrzebne do: ' + p.uzycia.slice(0, 4).join(', ') + (p.uzycia.length > 4 ? ` i ${p.uzycia.length - 4} ${mn(p.uzycia.length - 4, 'innego', 'innych', 'innych')}` : '') : ''].filter(Boolean);
        const mam = `<button type="button" class="zk-menu" data-zk-menu="${esc(p.produkt)}" aria-label="Więcej: ${esc(p.produkt)}">${IK.kropki}</button>`;
        (window._zkDod = window._zkDod || {})[p.produkt] = dod; return `<label class="zk-poz ${on ? 'kupione' : ''}"><input type="checkbox" data-kup="${esc(k)}" ${on ? 'checked' : ''}><span class="zk-ptak"></span><span class="zk-tx"><b>${esc(p.produkt)}${SEZON[p.produkt] && SEZON[p.produkt].includes(miesiac()) ? ' <i class="sezon-lisc" title="w sezonie" aria-label="w sezonie">sezon</i>' : ''}</b>${pod ? `<small>${esc(pod).replace(/(\d) (kg|g|ml|l|krom\.|szt\.|pusz\.|opak\.)(?![a-z])/g, '$1&nbsp;$2')}${o && !p.stan ? `<span class="zk-po"> · po ${esc(iloKr(o.w, o.u))}</span>` : ''}</small>` : ''}</span><span class="zk-ile">${esc(o ? opakIle(o) : p.ile)}</span>${mam}</label>`;
      });
    // Spiżarnia: rzeczy, które zwykle stoją w szafce, w osobnej zwijanej grupie (nazwy widać bez otwierania, nic nie znika z listy ani z liczników).
    const zSzafki = posortL.map(p => kod === 'spizarnia' && zwykleWSzafce(p.produkt)), szafka = posortL.filter((_, n) => zSzafki[n]), dziel = szafka.length >= 3 && szafka.length < posortL.length;
    h += `<section class="zk-sek ${kup === l.length ? 'gotowy' : ''}"><div class="zk-sek-gora" data-zksek="1"><span class="zk-ik"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ikona}"/></svg></span><b>${nazwa}</b><em data-licznik>${kup}/${l.length}</em></div><div class="karta zk-karta">`
      + (dziel ? posort.filter((_, n) => !zSzafki[n]).join('') + `<details class="zk-szafka" data-zw="szafka" ${zwOtw.szafka ? 'open' : ''}><summary><span><b>Może już macie w szafce (${szafka.length})</b><small>${esc(szafka.map(p => p.produkt).join(', '))}</small></span></summary>${posort.filter((_, n) => zSzafki[n]).join('')}</details>` : posort.join(''))
      + `</div></section>`;
  }
  const zwin = (tyt, n, tresc, kl = '') => `<details class="karta zk-zwin ${kl}" data-zw="${esc(tyt)}" ${zwOtw[tyt] ? 'open' : ''}><summary>${tyt} <span class="licznik">${n}</span></summary>${tresc}</details>`;
  if (wszystkie.length) h += `<div class="zk-dopisz"><button class="btn glowny szeroki" id="dopiszZazn" ${zazn ? '' : 'hidden'}>Dopisz odhaczone do lodówki (${zazn})</button></div>`;
  if (!dzienZakupow()) { const nz = nastZakupy(); h += `<p class="zk-termin">Następne zakupy: ${DNI[dzienTygIso(nz)].toLowerCase()} ${krotkaData(nz)}</p>`; }
  // wszystko, co nie jest samą listą, pod jednym nagłówkiem
  h += `<details class="zk-dod" data-zw="zkdod" ${zwOtw.zkdod ? 'open' : ''}><summary><span><b>Więcej o tej liście</b><small>Ceny i sklepy, mięso, lodówka, szafka</small></span></summary>`;
  if (reszty.length) h += zwin('Zostanie z opakowań', reszty.length, reszty.map(r => `<div class="zk-masz"><span><b>${esc(r.p)}</b> <span class="mute">zostanie ${esc(r.t)}</span></span><button class="btn maly" data-reszta-okno="${esc(r.p)}">Jak zużyć</button></div>`).join(''));
  h += dopBtn;
  h += zwinMiesa() + kartaSklepy(cmp) + kartaPromocje(cmp);
  const mamJuz = z.wynik.masz.filter(p => !nazwyKupione.has(p.produkt));
  if (mamJuz.length) h += `<details class="karta zk-zwin zk-mam" data-zw="mam" ${zwOtw.mam ? 'open' : ''}><summary>Masz już w lodówce — sprawdź <span class="licznik">${mamJuz.length}</span></summary><p class="mute" style="margin:4px 0">Tych rzeczy nie ma na liście, bo aplikacja widzi je w lodówce. Jeśli czegoś nie macie, dotknij „Nie mam”, a trafi na listę.</p>${mamJuz.map(p => `<div class="zk-masz"><span><b>${esc(p.produkt)}</b> <span class="mute">potrzeba ${esc(p.ile)}, masz ${esc(p.stan)}</span></span><button class="btn maly" data-niemam="${esc(p.produkt)}">Nie mam</button></div>`).join('')}</details>`;
  if (kupioneWyprawa.length) h += zwin('Kupione w tej wyprawie', kupioneWyprawa.length, kupioneWyprawa.map(([k, kup]) => `<div class="zk-masz"><span><b>${esc(k.slice(4))}</b> <span class="mute">${esc(Object.entries(kup).map(([u, q]) => fmtStan(q, u)).join(' + '))}</span></span><button class="link" data-kup-cofnij="${esc(k)}">Cofnij</button></div>`).join(''));
  if (z.przyprawy.length) h += zwin('Przyprawy i dodatki — sprawdź w szafce', z.przyprawy.length, `<div class="chips zk-przyp">${z.przyprawy.map(t => `<span class="chip stat">${esc(t)}</span>`).join('')}</div>`);
  if (z.inne.length) h += zwin('Bez gramatury', z.inne.length, z.inne.map(t => `<p class="mute" style="margin:6px 0">${esc(t)}</p>`).join(''));
  h += wskZak + `</details>`;
  h += kartaWlasneZakupy();
  h += `<div class="zk-akcje">`;
  if (wszystkie.length) h += `<button class="btn szeroki" id="kupWszystko">Kupione wszystko — dopisz do lodówki</button>`;
  h += `<div class="rzad"><button class="btn" id="udostepnij">Udostępnij listę</button>${zazn || Object.keys(Object.assign({}, inny && inny.odhaczone, odhaczone)).some(k => k.startsWith('zak|')) ? `<button class="btn" id="odznaczWszystko">Odznacz wszystko</button>` : ''}</div></div>`;
  h += kartaWydatkiLink();
  $('#view').innerHTML = h;
  window._z = z;
}
// Po odhaczeniu: licznik w dziale, pasek postępu i przeniesienie pozycji na koniec działu.
function zkLiczniki() {
  document.querySelectorAll('.zk-sek').forEach(sek => { const r = sek.querySelectorAll('.zk-poz'), k = sek.querySelectorAll('.zk-poz.kupione'); const el = sek.querySelector('[data-licznik]'); if (el) el.textContent = `${k.length}/${r.length}`; sek.classList.toggle('gotowy', r.length > 0 && k.length === r.length); });
  const gora = document.querySelector('.zk-gora'); if (gora) gora.classList.toggle('trwa', !!document.querySelector('.zk-poz.kupione') || +(($('#zkLicz') || {}).dataset || {}).kb > 0);
  const wszystkie = document.querySelectorAll('.zk-poz'), kupione = document.querySelectorAll('.zk-poz.kupione');
  const pas = $('#zkPasek'), lic = $('#zkLicz'), baza = lic ? +(lic.dataset.kb || 0) : 0, lacznie = baza + wszystkie.length;
  if (pas) pas.style.width = (lacznie ? Math.round((baza + kupione.length) / lacznie * 100) : 0) + '%';
  if (lic) lic.textContent = `Kupione ${baza + kupione.length} z ${lacznie}`;
  const bz = $('#dopiszZazn'); if (bz) { bz.hidden = !kupione.length; bz.textContent = `Dopisz odhaczone do lodówki (${kupione.length})`; }
}
// Znaczniki „kupione” należą do jednej wyprawy (do wybranych dni zakupów). Gdy dni się zmienią (kolejne zakupy w tym samym tygodniu), poprzednia wyprawa jest zamknięta:
// znaczniki znikają, a kupione rzeczy zostają w lodówce. Inaczej stare znaczniki udawałyby, że nowe zakupy już zrobione, i „Kupione wszystko” pomijałoby je.
const zakSig = wyb => [...wyb].sort().join(',');
function zakNowaWyprawa(wyb) {
  const sig = zakSig(wyb), zm = [], dzien = (odhaczone && odhaczone.zakDzien) || (inny && inny.odhaczone && inny.odhaczone.zakDzien) || '';
  const czysc = (M, sciezka) => {   // sygnatura wyprawy (M.zakTrip) leży razem ze znacznikami, więc jest wspólna dla obu telefonów
    if (!M) return;
    const kl = Object.keys(M).filter(k => k.startsWith('zak|')); if (!kl.length || M.zakTrip === sig) return;
    if (dzien && dzien >= isoDzis()) return;   // dzisiejsze odhaczenia zostają, nawet gdy drugi telefon ma inaczej wybrane dni (inaczej kupione rzeczy uciekały z listy do „Masz już w lodówce”)
    for (const k of kl) { delete M[k]; zm.push([[...sciezka, k], undefined]); }
    for (const p of ['zakTrip', 'zakDzien']) if (M[p] !== undefined) { delete M[p]; zm.push([[...sciezka, p], undefined]); }
  };
  czysc(odhaczone, ['odhaczone']); if (inny) czysc(inny.odhaczone, ['inny', 'odhaczone']);
  if (zm.length) { LS.set('odhaczone', odhaczone); if (inny) LS.set('inny', inny); Z(zm); }
}
// Odhaczenie zakupu: kupiona ilość trafia do lodówki (i jest zapamiętana w odhaczone, żeby dało się ją cofnąć).
function odhaczKup(k, on, swiezo) {
  const prod = k.slice(4), prev = odhK(k);   // klucz: zak|produkt
  if (on) {
    if (swiezo && window._z && window._z.wyb) window._z = zakupyDni(window._z.wyb);   // lista mogła się zmienić od ostatniego rysowania: dopisuję do lodówki to, co jest potrzebne teraz
    const poz = Object.values(window._z.wynik).flat().find(x => x.produkt === prod && x.kupno), kup = poz ? poz.kupno : {};
    if (prev && !poz) return;   // nic już nie trzeba kupować
    const KP = kluczKp(prod);
    for (const [u, q] of Object.entries(kup)) zmienLodowke(prod, u, q, false, KP);
    rozliczBraki(prod, Object.assign({}, kup));
    odhaczone[k] = Object.assign({}, prev && typeof prev === 'object' ? prev : {}, Object.fromEntries(Object.entries(kup).map(([u, q]) => [u, ((prev && prev[u]) || 0) + q])));
    if (odhaczone.zakDzien !== isoDzis()) { odhaczone.zakDzien = isoDzis(); Z([[['odhaczone', 'zakDzien'], odhaczone.zakDzien]]); }   // dzień wyprawy: tego dnia znaczniki nie znikają
    if (window._z && window._z.wyb && odhaczone.zakTrip !== zakSig(window._z.wyb)) { odhaczone.zakTrip = zakSig(window._z.wyb); Z([[['odhaczone', 'zakTrip'], odhaczone.zakTrip]]); }   // do jakich dni jest ta wyprawa
  } else {
    if (!prev) return;
    if (typeof prev === 'object') {
      for (const [u, q] of Object.entries(prev)) cofnijZakup(prod, u, q);
      for (const u of Object.keys(prev)) if (lodowka[prod] && Math.abs(lodowka[prod][u]) < 0.01) delete lodowka[prod][u];   // wyzerowane pozycje znikają z lodówki (w chmurze przy składaniu księgi)
      if (lodowka[prod] && !Object.keys(lodowka[prod]).length) delete lodowka[prod];
      LS.set('lodowka', lodowka);
    }
    delete odhaczone[k];
    if (inny && inny.odhaczone && inny.odhaczone[k]) { delete inny.odhaczone[k]; LS.set('inny', inny); Z([[['inny', 'odhaczone', k], undefined]]); }
  }
  Z([[['odhaczone', k], on ? odhaczone[k] : undefined]]);
}
// „Brak w sklepie”: składnik z listy, którego nie ma w sklepie. Pomijam go (albo zamieniam na zamiennik) we wszystkich niezjedzonych posiłkach z wybranych dni i od razu znika z przepisów i listy.
function posilkiZProduktem(prod) {
  const wyb = wybraneDni(), out = [], c = cele();
  for (const t of tygodnieZapisane()) {
    const wk = oblicz({ start: t.start, dni: t.dni }, c);
    for (const g of wk.garnki) {
      const dni = dniGarnka(g); if (dni.some(dd => t.zuz[kluczZ(dd, g.slot, t.start)]) || !dni.some(dd => wyb.has(dodajDni(t.start, dd)))) continue;
      const i = g.dish.skladniki.find(x => x.produkt === prod || (x.zam && x.zam.z === prod)); if (i) out.push({ t, g, i, baza: i.zam ? i.zam.z : i.produkt });
    }
  }
  return out;
}
function oknoBrak(prod) {
  const hity = posilkiZProduktem(prod);
  if (!hity.length) { pokazToast('Tego składnika nie ma w posiłkach z wybranych dni'); return; }
  const kand = kandydatyZamiany(hity[0].g, hity[0].i, hity.flatMap(h => h.g.porcje.map(q => q.p))); window._brak = { prod, hity, kand };
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Brak w sklepie</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
    <p class="mute"><b>${esc(prod)}</b> jest w ${hity.length} ${mn(hity.length, 'posiłku', 'posiłkach', 'posiłkach')} z wybranych dni:</p>
    <div class="zk-brak-lista">${hity.map(({ t, g }) => `<div><b>${esc(dzienKrotki(dodajDni(t.start, Math.min(...dniGarnka(g)))))}</b> · ${esc(nazwaSlotu(g.slot))}<br><span class="mute">${esc(g.dish.nazwa)}</span></div>`).join('')}</div>
    <button class="btn glowny szeroki" data-brak-pomin="1" style="margin-top:12px">Pomiń w tych posiłkach</button>
    ${kand.length ? `<p class="mute" style="margin:14px 0 6px">Albo zamień na (te same kalorie, białko się zmieni):</p><div class="zk-brak-zam">${kand.map((k, n) => `<button class="btn" data-brak-zam="${n}">${esc(k.prod)} <small class="mute">${esc(fmtStan(k.ilosc, 'g'))}</small></button>`).join('')}</div>` : '<p class="mute" style="margin-top:12px">Nie mam sensownego zamiennika dla tego składnika.</p>'}`;
  $('#modal').hidden = false;
}
function zastosujBrak(nowy) {
  const b = window._brak; if (!b) return;
  const sn = snapStanu(); let n = 0;
  for (const { t, g, baza } of b.hity) {
    const day = t.dni[g.d]; day.zam = day.zam || {}; day.zam[g.slot] = day.zam[g.slot] || {}; day.zam[g.slot][baza] = nowy || BRAK_SKL;
    Z([[t.start === plan.start ? ['dni', g.d, 'zam', g.slot, baza] : ['inny', 'dni', g.d, 'zam', g.slot, baza], day.zam[g.slot][baza]]]); n++;
  }
  LS.set('plan', plan); if (inny) LS.set('inny', inny);
  window._brak = null; zamknijOkno(); rysuj();
  toastCofnij(nowy ? `Zamieniono ${b.prod} na ${nowy} w ${n} ${mn(n, 'posiłku', 'posiłkach', 'posiłkach')}` : `Pominięto ${b.prod} w ${n} ${mn(n, 'posiłku', 'posiłkach', 'posiłkach')}`, sn);
}
function tekstListy() {
  const z = window._z, n = { 'świeże': 'ŚWIEŻE', 'zamrażarka': 'ZAMRAŻARKA', 'zapas': 'ZAPAS' }, dni = [...z.wyb].sort();
  let t = `Zakupy na: ${dni.map(dzienTxt).join(', ')}\n`;
  for (const kat of ['świeże', 'zamrażarka', 'zapas']) if (z.wynik[kat].length) t += `\n${n[kat]}\n` + z.wynik[kat].map(p => `- ${p.produkt}: ${p.ile}${p.dop ? ' (' + p.dop + ')' : ''}`).join('\n') + '\n';
  { const w = zakWlasne.filter(x => !x.ok); if (w.length) t += '\nINNE\n' + w.map(x => '- ' + x.n).join('\n') + '\n'; }
  return t;
}

let krokStart = 0;   // krok ekranu startowego (przetrwa przerysowanie)
// Pierwszy ekran: wyróżnik w jednym obrazie (jeden garnek, dwie porcje). Liczby są przykładowe.
function scenaStartu() {
  const kand = ['spaghetti-z-domowymi-klopsikami-wolowymi', 'gofry-owsiano-twarogowe-z-jogurtem-i-malinami', 'spaghetti-bolognese-sos-na-2-dni-makaron-swiezy', 'kurczak-w-glazurze-z-ryzem-4-smaki-do-wyboru'].map(id => DB.dania.get(id)).filter(Boolean);
  const wszystkie = [...DB.dania.values()];
  const d = kand.find(x => Obr.maZdjecie(x.id)) || wszystkie.find(x => Obr.maZdjecie(x.id) && /^obiad/.test(x.typ || '')) || wszystkie.find(x => Obr.maZdjecie(x.id)) || kand[0] || wszystkie[0];
  return `<div class="witaj marka"><div class="w-logo">${ZNAK}<span>Plan</span></div>
    <h1>Jedno gotowanie.<em>Dwie porcje.</em></h1>
    <div class="w-scena" role="img" aria-label="Przykład: z jednego garnka 520 kcal dla niej i 710 kcal dla niego">
      <div class="w-talerz">${d ? Obr.kadr(d, false) : ''}</div>
      <div class="w-tagi"><div class="w-tag ona"><i>ONA</i><span><b>520</b> kcal</span></div><div class="w-tag on"><i>ON</i><span><b>710</b> kcal</span></div></div>
      <small class="w-przyklad">przykładowe porcje${d && Obr.podpis(d.id) ? ' · ' + esc(Obr.podpis(d.id)) : ''}</small></div>
    <p class="lead">Tydzień dla dwojga, lista zakupów i koszt od razu.</p></div>`;
}
const ZNAK = '<svg class="znak-marki" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#121C38"/><path d="M11 31h19v24C19.5 53.500 11 43.500 11 31z" fill="#FFA47E"/><path d="M34 31h19c0 12.500-8.500 22.500-19 24z" fill="#FFF8F4"/><circle cx="21" cy="19" r="6" fill="#FFA47E"/><circle cx="43.500" cy="16.500" r="8.500" fill="#FFF8F4"/></svg>';
function widokUstawienia(pierwszy) {
  const p0 = profil ? { ona: profilEf('ona'), on: profilEf('on') } : { ona: { plec: 'k', akt: '1.375', cel: 'redukcja' }, on: { plec: 'm', akt: '1.375', cel: 'redukcja' } };
  const pole = (p, k, et, typ = 'number', dod = '') => `<label class="pole"><span>${et}</span><input type="${typ}" inputmode="decimal" data-p="${p}" data-k="${k}" value="${esc(p0[p][k] ?? '')}" ${dod || `placeholder="${{ wiek: 'np. 30', waga: 'np. 62', wzrost: 'np. 168' }[k] || ''}"`}></label>`;
  const blok = p => `<div class="karta os-karta ${p}"><div class="os-gora"><h2 class="${p} h-os">${ETY[p]}</h2><div class="wynik ${p}" data-wynik="${p}"></div></div>
    ${pierwszy ? '' : `<details class="os-edit" data-zw="os-${p}" ${zwOtw['os-' + p] ? 'open' : ''}><summary>Edytuj dane</summary>`}<div class="dwa">${pole(p, 'wiek', 'Wiek')}${pole(p, 'waga', 'Waga, kg')}</div>
    <div class="dwa">${pole(p, 'wzrost', 'Wzrost, cm')}<label class="pole"><span>Płeć</span><select data-p="${p}" data-k="plec"><option value="k" ${p0[p].plec === 'k' ? 'selected' : ''}>kobieta</option><option value="m" ${p0[p].plec === 'm' ? 'selected' : ''}>mężczyzna</option></select></label></div>
    <label class="pole"><span>Aktywność</span><select data-p="${p}" data-k="akt">${AKT.map(([v, t]) => `<option value="${v}" ${p0[p].akt === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="pole"><span>Cel diety</span><select data-p="${p}" data-k="cel">${Object.entries(CEL).map(([v, t]) => `<option value="${v}" ${p0[p].cel === v ? 'selected' : ''}>${t[0]}</option>`).join('')}</select></label>
    <details class="zaaw" ${p0[p].wlasne ? 'open' : ''}><summary>Zaawansowane: własny cel kalorii</summary>${pole(p, 'wlasne', 'Własny cel, kcal (opcjonalnie)', 'number', 'placeholder="np. 1750"')}</details>
    ${pierwszy ? '' : '</details>'}</div>`;
  const info = '<p class="mute">Z tych danych liczę dzienne kalorie. To szacunek, nie zalecenie medyczne.</p>';
  const dolacz = pierwszy ? kartaDolacz() : '';
  const krok = (n, tytul) => `<div class="w-krok"><small>Krok ${n} z 2</small><h2 class="krok">${tytul}</h2><div class="w-postep" aria-hidden="true"><i class="akt"></i><i class="${n > 1 ? 'akt' : ''}"></i></div></div>`;
  $('#view').innerHTML = pierwszy ? `<div class="start" data-krok="${krokStart}">
    <section data-st="0">${scenaStartu()}
      <button class="btn glowny szeroki" data-krok-idz="1">Zaczynam</button>
      ${dolacz ? `<details class="faq"><summary>Mam kod: dołącz</summary>${dolacz}</details>` : ''}</section>
    <section data-st="1">${krok(1, 'Pierwsza osoba')}${info}${blok('ona')}
      <div class="rzad"><button class="btn" data-krok-idz="0">Wstecz</button><button class="btn glowny" data-krok-idz="2">Dalej</button></div></section>
    <section data-st="2">${krok(2, 'Druga osoba')}${blok('on')}
      <div class="rzad"><button class="btn" data-krok-idz="1">Wstecz</button><button class="btn glowny" id="zapisz">Ułóż mój tydzień</button></div></section></div>`
    : `<h1>Ustawienia</h1>${info}${blok('ona')}${blok('on')}
    <div class="ust-zapisz" hidden><button class="btn glowny szeroki" id="zapisz">Zapisz i przelicz plan</button></div>
    ${kartaUkryte() + kartaWspolny()}<details class="faq ust-zaaw"><summary>Zaawansowane: przepisy, aktualizacja, dane</summary><h2>Baza dań</h2><div class="karta"><p>${DB.dania.size} ${mn(DB.dania.size, 'przepis', 'przepisy', 'przepisów')}.</p><button class="btn szeroki" id="odswiez">Odśwież przepisy</button></div>
    <h2>Aplikacja</h2><div class="karta"><p class="mute">Nowa wersja pobiera się sama. Jeśli widzisz starą, zaktualizuj ręcznie, dane zostają.</p><button class="btn szeroki" id="aktualizuj">Zaktualizuj aplikację</button><p class="mute" id="wersja"></p></div>
    <details class="faq"><summary>Usuwanie danych</summary><p class="mute">Czyści wszystko zapisane na tym telefonie.</p><button class="btn szeroki" id="wyczysc">Wyczyść dane</button></details></details>`;
  const naKrok = n => { $('#toast').hidden = true; krokStart = n; const w = $('.start'); if (w) w.dataset.krok = n; window.scrollTo(0, 0); };
  const brakPola = p => [...document.querySelectorAll(`[data-p="${p}"]`)].find(el => el.tagName !== 'SELECT' && ['wiek', 'waga', 'wzrost'].includes(el.dataset.k) && !el.value.trim());
  document.querySelectorAll('[data-krok-idz]').forEach(btn => btn.onclick = () => {
    const n = +btn.dataset.krokIdz;
    if (n === 2) { const el = brakPola('ona'); if (el) { el.setAttribute('aria-invalid', 'true'); el.addEventListener('input', () => el.removeAttribute('aria-invalid'), { once: true }); el.focus(); pokazToast('Uzupełnij wiek, wagę i wzrost.'); return; } if (zleDane(zbierz().ona)) { pokazToast('Sprawdź wartości: wiek 10–110 lat, waga 25–300 kg, wzrost 100–230 cm.'); return; } }
    naKrok(n);
  });
  const doPola = el => { const s = el.closest('[data-st]'); if (s) naKrok(+s.dataset.st); el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); };
  const zbierz = () => { const o = { ona: {}, on: {} }; document.querySelectorAll('[data-p]').forEach(el => { const v = el.value.trim().replace(',', '.'); o[el.dataset.p][el.dataset.k] = el.tagName === 'SELECT' ? v : (v === '' ? null : +v); }); return o; };
  const zleDane = x => x.wiek < 10 || x.wiek > 110 || x.waga < 25 || x.waga > 300 || x.wzrost < 100 || x.wzrost > 230;
  const zlyCel = x => x.wlasne != null && !(x.wlasne >= 800 && x.wlasne <= 6000);
  const podglad = () => { const o = zbierz(); OS.forEach(p => { const z = zapotrzebowanie(o[p], pierwszy ? 0 : korekta[p].kcal); $(`[data-wynik="${p}"]`).innerHTML = z && (zleDane(o[p]) || zlyCel(o[p])) ? `<span class="ostrz-txt">Sprawdź wartości${zlyCel(o[p]) ? ': własny cel to 800–6000 kcal (albo puste pole)' : ''}.</span>` : z ? `<b>${z.kcal} kcal / dzień</b><span class="wyn-sep"> · </span>białko ${z.bMin}–${z.bMax} g<br><span class="mute">podstawowa przemiana ${z.bmr} kcal · z aktywnością ${z.cpm} kcal</span>${o[p].wlasne ? (() => { const z0 = zapotrzebowanie(Object.assign({}, o[p], { wlasne: null })); return z0 ? `<br><span class="ostrz-txt">Własny cel zastępuje wyliczone ${z0.kcal} kcal, więc „Cel diety” i „Aktywność” niczego nie zmieniają. <button type="button" class="link" data-wlasne-czysc="${p}">Wyczyść własny cel</button></span>` : ''; })() : ''}${z.kcal < z.bmr ? `<br><span class="ostrz-txt">Uwaga: cel jest poniżej podstawowej przemiany (${z.bmr} kcal), czyli tego, co ciało zużywa w spoczynku. Na dłużej bywa to powodem osłabienia.</span>` : ''}` : '<span class="mute">Podaj wiek, wagę i wzrost.</span>'; }); };
  $('#view').oninput = () => { podglad(); const b = $('.ust-zapisz'); if (b) b.hidden = stabilny(zbierz()) === stabilny(czysty); }; podglad();
  const czysty = zbierz();
  formStart = JSON.parse(JSON.stringify(p0));
  $('#zapisz').onclick = async () => {
    const o = zbierz();
    if (OS.some(pp => zlyCel(o[pp]))) { pokazToast('Własny cel: od 800 do 6000 kcal albo puste pole.'); return; }
    { const pusty = [...document.querySelectorAll('[data-p]')].find(el => el.tagName !== 'SELECT' && ['wiek', 'waga', 'wzrost'].includes(el.dataset.k) && !el.value.trim()); if (pusty) { doPola(pusty); pokazToast('Uzupełnij wiek, wagę i wzrost dla obojga.'); return; } }
    { const zle = OS.find(pp => zleDane(o[pp])); if (zle) { if (pierwszy) naKrok(zle === 'ona' ? 1 : 2); pokazToast('Sprawdź wartości: wiek 10–110 lat, waga 25–300 kg, wzrost 100–230 cm.'); return; } }
    if (!zapotrzebowanie(o.ona) || !zapotrzebowanie(o.on)) { const pusty = [...document.querySelectorAll('[data-p]')].find(el => el.tagName !== 'SELECT' && ['wiek', 'waga', 'wzrost'].includes(el.dataset.k) && !el.value.trim()); if (pusty) { pusty.scrollIntoView({ block: 'center', behavior: 'smooth' }); pusty.focus({ preventScroll: true }); } pokazToast('Uzupełnij wiek, wagę i wzrost dla obojga.'); return; }
    const nisko = OS.filter(pp => { const z = zapotrzebowanie(o[pp]); return z && z.kcal < z.bmr; });
    if (nisko.length && !(await pytaj('Cel poniżej podstawowej przemiany', `${nisko.map(pp => ETY[pp]).join(' i ')}: ustawione kalorie są niższe niż to, co ciało zużywa w spoczynku. Na dłużej może to powodować osłabienie. Zapisać mimo to?`, 'Zapisz mimo to'))) return;
    // zapisuję tylko osobę, której dane ktoś tu zmienił — nie nadpiszę zmian zrobionych w tym czasie na drugim telefonie
    const zmienione = OS.filter(p => !profil || stabilny(o[p]) !== stabilny(formStart[p]));
    OS.forEach(pp => { if (profil && o[pp].waga && o[pp].waga !== formStart[pp].waga) { waga[pp] = waga[pp] || {}; waga[pp][isoDzis()] = o[pp].waga; LS.set('waga', waga); Z([[['waga', pp, isoDzis()], o[pp].waga]]); } });   // zmiana wagi w ustawieniach = nowy pomiar z dzisiaj
    profil = { ona: zmienione.includes('ona') ? o.ona : profil.ona, on: zmienione.includes('on') ? o.on : profil.on };
    LS.set('profil', profil);
    Z(zmienione.map(p => [['profil', p], o[p]]));
    // zmiana celu, aktywności albo własnych kcal unieważnia dotychczasową korektę z wagi (była dobrana do starego celu), więc zaczynam od zera
    zmienione.forEach(p => { const st = formStart[p] || {}, nw = o[p]; if (profil && (st.cel !== nw.cel || st.akt !== nw.akt || st.wlasne !== nw.wlasne) && korekta[p] && korekta[p].kcal) { korekta[p] = Object.assign({}, korekta[p], { kcal: 0, od: isoDzis() }); LS.set('korekta', korekta); Z([[['korekta', p], korekta[p]]]); } });
    if (!planAktualny()) ulozTydzien();
    zakladka = pierwszy ? 'dzis' : 'tydzien'; rysuj(); window.scrollTo(0, 0);
    if (pierwszy && !document.title.startsWith('Testy')) { const c = cele(); $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Wasze cele na dzień</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div><div class="ps-plan-os">${OS.map(p => `<span class="${p}"><i>${ETY[p]}</i><b>${c[p].kcal}</b><small>kcal · min. ${r0(c[p].bMin)} g białka</small></span>`).join('')}</div><p class="mute">Pierwszy tydzień i lista zakupów są gotowe.</p><button class="btn glowny szeroki" data-zamknij>Zobacz plan</button>`; $('#modal').hidden = false; }
  };
  if (!pierwszy) {
    $('#odswiez').onclick = async () => { await wczytajBaze(); rysuj(); };
    if (window.caches) caches.keys().then(ks => { const e = $('#wersja'); if (e) e.textContent = 'Wersja: ' + (ks.find(k => k.startsWith('plan-')) || 'brak'); }).catch(() => {});
    $('#wyczysc').onclick = async () => {
      if (!(await pytaj('Usunąć dane z tego telefonu?', 'Zniknie wszystko zapisane na tym telefonie: profil, plan, zakupy, lodówka, waga, oceny, wydatki i własne dania.' + (window.Sync && window.Sync.kod ? ' Telefon zostanie odłączony od wspólnego planu, u drugiej osoby plan zostaje.' : ''), 'Usuń dane'))) return;
      if (window.Sync && window.Sync.kod) window.Sync.odlacz();
      ['profil', 'plan', 'chmuraStart', 'odhaczone', 'oceny', 'smakiOdz', 'rat', 'smaki', 'ulubOs', 'pozaBib', 'wyjazd', 'waga', 'obw', 'lodowka', 'zuzyte', 'ksiega', 'autoOd', 'nieZj', 'brak', 'inny', 'tury', 'zakWlasne', 'wydatki', 'zakDni', 'archiwumTyg',
        'korekta', 'wyklucz', 'sesje', 'wlasneDania', 'historia', 'wlasneProd', 'kody', 'mapaPar', 'pakiety', 'trasa', 'trasaTryb', 'lodData', 'lodMroz', 'lodPusto', 'zamiennik', 'miesoKup', 'sesjaKup', 'sklepZak', 'swipeP', 'wieczOk', 'zakPokaz', 'konfetti', 'smakPyt'].forEach(LS.del);
      location.reload();   // zeruje też wszystko, co aplikacja trzyma w pamięci
    };
  }
}

// ---------- wspólny plan ----------
function opisSync() {
  const S = window.Sync;
  if (!S) return '';
  const t = {
    brak: 'Plan zapisany tylko na tym telefonie.', lokalny: 'Plan zapisany tylko na tym telefonie.', start: '',
    laczenie: 'Łączę ze wspólnym planem…', polaczony: 'Wspólny plan — zmiany widać na obu telefonach na bieżąco.',
    offline: 'Wspólny plan — brak sieci, zmiany wyślę, gdy wróci.', blad: 'Problem z połączeniem.'
  }[S.stan] || '';
  const kiedy = S.kod && S.ostatni ? ` Ostatnia synchronizacja: ${new Date(S.ostatni).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}.` : '';
  return esc(t + (S.kod ? kiedy : '')) + (S.blad ? ` <span class="ostrz-txt">${esc(S.blad)}</span>` : '');
}
// Pasek na górze ekranu, gdy synchronizacja nie działa albo zmiany czekają: widać to na każdym ekranie, nie tylko w Ustawieniach.
let syncOdMs = 0;
const IK_SYNC = SVGI('M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4');
function pasekSync() {
  const S = window.Sync; let el = $('#sync-pasek');
  let tx = '', ponow = false;
  if (S && S.kod) {
    if (S.stan === 'blad') { tx = 'Brak synchronizacji. Zmiany zostają na tym telefonie.'; ponow = true; }
    else if (S.stan === 'offline' || navigator.onLine === false) tx = 'Brak sieci. Zmiany wyślę, gdy wróci.';
    else if (S.oczekuje > 0) { syncOdMs = syncOdMs || Date.now(); if (Date.now() - syncOdMs > 8000) tx = `Zmiany czekają na wysłanie (${S.oczekuje}).`; }
    if (!(S.oczekuje > 0)) syncOdMs = 0;
  }
  if (!tx) { if (el) el.remove(); document.body.classList.remove('ma-sync-pasek'); return; }
  if (!el) { el = document.createElement('div'); el.id = 'sync-pasek'; el.className = 'sync-pasek'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.innerHTML = `${IK_SYNC}<span>${esc(tx)}${S && S.stan === 'blad' && S.blad ? `<small>${esc(S.blad)}</small>` : ''}</span>${ponow ? '<button class="btn maly" id="sync-ponow">Ponów</button>' : ''}`;
  el.title = S && S.blad ? S.blad : '';
  document.body.classList.add('ma-sync-pasek');
  document.body.style.setProperty('--sync-h', el.offsetHeight + 'px');
}
setInterval(() => { if (!document.hidden) pasekSync(); }, 4000);   // w tle (ekran wygaszony, inna karta) nic nie odświeżam
function kartaDolacz() {
  const S = window.Sync;
  if (!S || !S.dostepny) return '';
  return `<div class="karta"><h2 style="margin-top:0">Masz już wspólny plan?</h2>
    <p class="mute">Jeśli druga osoba założyła plan, wklej kod albo link od niej — wtedy niczego poniżej nie wypełniasz.</p>
    <label class="pole"><span>Kod lub link</span><input id="kodDom" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="wklej kod albo link"></label>
    <button class="btn szeroki" id="dolacz">Dołącz</button><p class="mute" id="sync-status">${opisSync()}</p></div>`;
}
function kartaWspolny() {
  const S = window.Sync;
  let h = `<h2>Wspólny plan</h2><div class="karta wspolny-karta">${!S || !S.kod ? ILU.synchronizacja : ''}<p id="sync-status">${opisSync()}</p>`;
  if (!S || !S.dostepny) h += `<p class="mute">Praca na jednym planie z dwóch telefonów wymaga jednorazowego podłączenia darmowej bazy (Firebase). Dopóki jej nie ma, plan zostaje tylko na tym telefonie.</p>`;
  else if (!S.kod) h += `<p class="mute">Udostępnij plan drugiej osobie — oboje będziecie widzieć i zmieniać ten sam tydzień, profile i listę zakupów na bieżąco.</p>
    <button class="btn glowny szeroki" id="udostepnijPlan">Udostępnij plan</button>
    <label class="pole"><span>Masz kod od drugiej osoby? Dołącz:</span><input id="kodDom" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="wklej kod albo link"></label>
    <button class="btn szeroki" id="dolacz">Dołącz</button>`;
  else h += `<p class="mute">Kod planu: <b>${esc(S.kod)}</b></p>
    <div class="rzad"><button class="btn glowny" id="wyslijLink">Wyślij zaproszenie</button><button class="btn" id="odlacz">Odłącz ten telefon</button></div>`;
  return h + '</div>';
}
function wyslijZaproszenie() {
  const S = window.Sync, link = S.link();
  const tekst = `Dołącz do naszego wspólnego planu w aplikacji Plan.\nOtwórz link: ${link}\nAlbo w aplikacji wklej kod w polu „Dołącz”: ${S.kod}`;
  if (navigator.share) navigator.share({ title: 'Wspólny plan', text: tekst }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(tekst).then(() => pokazToast('Zaproszenie skopiowane. Wyślij je SMS-em albo komunikatorem.'), () => pokazTekst('Zaproszenie do planu', tekst));
  else pokazTekst('Zaproszenie do planu', tekst);
}
function zamknijOkno() {
  zatrzymajSkan(true); skanDlaPoza = null;
  zmienCtx = null;
  if (spontWroc) { spontWroc = false; spontG = null; oknoSpont(); return; }
  $('#modal').hidden = true;
  if (odroczone) { odroczone = false; rysuj(); }
}

// ---------- podpowiedzi i start dla nowych osób ----------
const wskazowka = (id, tekst) => wskazowki[id] ? '' : `<details class="wskazowka" data-zw="wsk-${id}" ${zwOtw['wsk-' + id] ? 'open' : ''}><summary>Wskazówka: jak to działa</summary><p>${tekst}</p><button class="btn maly" data-wsk="${id}">Rozumiem</button></details>`;
const KROKI_INTRO = [
  ['Witaj w Planie', 'Układam jedzenie dla Was dwojga: pod Wasze kalorie i białko, z listą zakupów i lodówką. Nie musisz niczego liczyć.', 'M4 12.5l5 5L20 7'],
  ['Dziś', 'Zakładka „Dziś” pokazuje, co jeść teraz i co przygotować wieczorem. Zaznacz „zjedzone”, a składniki same znikną z lodówki. Minione posiłki, których nie pominiesz, zaznaczą się same.', 'M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4'],
  ['Plan na dwa tygodnie', 'Nie pasuje Ci danie? Kliknij „zmień”. Gdy kogoś nie ma w danym dniu, wybierz „Bez niego” albo „Bez niej” — porcje i zakupy się przeliczą.', 'M5 6h14M5 12h14M5 18h9'],
  ['Zakupy bez liczenia', 'Zaznacz dni, na które kupujecie, i gotowe. W sklepie odhaczaj pozycje, a po zakupach dotknij „Dopisz odhaczone do lodówki”. Mięso dostaje instrukcję podziału na woreczki.', 'M5 8.5h14l-1.2 11.5H6.2zM9 8.5a3 3 0 0 1 6 0'],
  ['Lodówka i „co z tego ugotować”', 'Wpisz, co macie w domu, a podpowiem dania, które można zrobić od ręki. Resztki z zakupów podpowiem, jak zużyć.', 'M7 3h10v18H7zM7 10.5h10']
];
function pokazIntro(n) {
  const k = KROKI_INTRO[n], ost = n === KROKI_INTRO.length - 1;
  $('#modal-box').innerHTML = `<div class="intro">${ILU['powitanie' + (n + 1)]}<h2>${k[0]}</h2><p>${k[1]}</p>
    <div class="kropki">${KROKI_INTRO.map((_, i) => `<i class="${i === n ? 'akt' : ''}"></i>`).join('')}</div>
    <div class="rzad">${ost ? '' : `<button class="btn" data-zamknij>Pomiń</button>`}<button class="btn glowny" ${ost ? 'data-zamknij' : `data-intro="${n + 1}"`}>${ost ? 'Zaczynamy' : 'Dalej'}</button></div></div>`;
  $('#modal').hidden = false;
}
const GODZ = { sn: 11, snona: 11, snon: 11, m13: 13, m13ona: 13, m13on: 13, m13xona: 13, m13xon: 13, ob: 17, obona: 17, obon: 17, k18: 18, k18ona: 18, k18on: 18 };
// Mięso z zamrażarki na obiad po powrocie: w ostatni dzień wyjazdu (na jutro) i w dniu powrotu (na dziś). Zwykłe wieczorne przypomnienie w te dni nie działa.
function kartaPoPowrocie(t, dzis, za) {
  const iso = dodajDni(dzis, za), tyg = tygodnieZapisane().find(x => iso >= x.start && iso <= dodajDni(x.start, 6)); if (!tyg) return '';
  const d = Math.round((new Date(iso + 'T12:00:00') - new Date(tyg.start + 'T12:00:00')) / 864e5), w = oblicz({ start: tyg.start, dni: tyg.dni }, cele());
  const lista = w.dni[d].sloty.filter(({ g, odgrzewane }) => !odgrzewane && bazaSlotu(g.slot) === 'ob' && !(tyg.zuz || {})[kluczZ(d, g.slot, tyg.start)]).flatMap(({ g }) => mrozDoWyjecia(g));
  if (!lista.length) return '';
  return `<div class="karta zad"><b>${za ? 'Po powrocie: wyjmijcie z zamrażarki' : 'Wróciliście: wyjmijcie z zamrażarki na dziś'}</b><ul>${lista.map(x => `<li>${esc(x.replace('Wyjmij z zamrażarki do lodówki: ', ''))}</li>`).join('')}</ul></div>`;
}
function widokDzis() {
  const dzis = isoDzis(), c = cele(), teraz = new Date(), godz = teraz.getHours() + teraz.getMinutes() / 60;
  const pow = godz < 5 ? 'Dobranoc' : godz < 18 ? 'Dzień dobry' : 'Dobry wieczór';
  const dataTxt0 = teraz.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' }), dataTxt = dataTxt0.charAt(0).toUpperCase() + dataTxt0.slice(1);
  const t = tygodnieZapisane().find(x => dzis >= x.start && dzis <= dodajDni(x.start, 6));
  window._wBy = {};
  let h = `<div class="hero-gora"><small>${esc(dataTxt)}</small><h1>${pow}</h1></div>`;
  if (naWyjezdzie(dzis)) { $('#view').innerHTML = h + kartaWyjazdDzis() + (t && !naWyjezdzie(dodajDni(dzis, 1)) ? kartaPoPowrocie(t, dzis, 1) : '') + paskAkcji(['skan', 'waga']); return; }
  if (t && wyjazd && dzis === dodajDni(wyjazd.do, 1)) h += kartaPoPowrocie(t, dzis, 0);
  if (wyjazd && wyjazd.od > dzis && wyjazd.od <= dodajDni(dzis, 3)) h += `<button class="karta zad wyj-przed" data-szybka="wyjazd"><b>Wyjazd od ${krotkaData(wyjazd.od)}</b><span class="mute">Zobacz, co ze świeżych rzeczy zjeść albo zamrozić przed wyjazdem</span></button>`;
  if (!t) {
    const sArch = Object.keys(archiwum).find(x => dzis >= x && dzis <= dodajDni(x, 6) && archiwum[x].length);
    h += sArch ? `<div class="karta pusta-karta">${ILU.pustyPlan}<b>Brakuje planu na dziś (tydzień ${zakresTyg(sArch)})</b>${ofertaArchiwum(sArch)}<p class="mute" style="margin-top:12px">Albo ułóż go od nowa: posiłki na 7 dni, lista zakupów i szacowany koszt.</p><button class="btn szeroki" id="nowyBiez">Ułóż bieżący tydzień</button></div>` : `<div class="karta pusta-karta">${ILU.pustyPlan}<b>Na dziś nie ma jeszcze planu</b><p class="mute">Dostaniecie posiłki na 7 dni, listę zakupów i szacowany koszt.</p><button class="btn glowny szeroki" id="nowyBiez">Ułóż bieżący tydzień</button></div>`;
    $('#view').innerHTML = h; return;
  }
  h += zTygodniem(t, () => {
    const w = oblicz(plan, c); window._wBy[t.start] = w;
    const d = Math.round((new Date(dzis + 'T12:00:00') - new Date(t.start + 'T12:00:00')) / 864e5), x = w.dni[d], day = plan.dni[d];
    const zjedz_ = g => !!zuzyte[kluczZ(d, g.slot)];
    const sloty = x.sloty;
    const nast = sloty.find(({ g }) => !zjedz_(g) && (GODZ[g.slot] || 12) >= godz - 1.5) || sloty.find(({ g }) => !zjedz_(g)), wiecz = wieczorem(w, d);
    let o = `<section data-wk="${t.start}"><div data-d="${d}">`;
    if (nikogoWDomu(day)) return o + kartaNikogo(d) + `<h2>Narzędzia</h2><div class="narzedzia">${paskAkcji(['skan', 'waga', 'zakupy'])}</div><button class="btn szeroki" data-tab="tydzien" style="margin-top:12px">Cały plan</button></div></section>`;
    // postęp dnia: obie osoby wobec celu, od razu na górze
    const zjed = p => sum(sloty.filter(({ g }) => zjedz_(g)), ({ g }) => sum(g.porcje.filter(q => q.d === d && q.p === p), q => q.kcal + (g.dosypka && p === 'on' ? g.dosypka.kcal : 0))) + (shakeAkt(day, p) && shakeZ(day, p) ? DB.shake[p].kcal : 0);
    const zjedB = p => sum(sloty.filter(({ g }) => zjedz_(g)), ({ g }) => sum(g.porcje.filter(q => q.d === d && q.p === p), q => q.b + (g.dosypka && p === 'on' ? g.dosypka.b : 0))) + sum((day && day.poza && day.poza[p]) || [], x => x.b || 0) + (shakeAkt(day, p) && shakeZ(day, p) ? DB.shake[p].bialko : 0);
    o += `<div class="dz-post">${OS.filter(p => !nieob(day, p)).map(p => { const baza = bazaDnia(plan, c, d, p), cel = baza ? baza.kcal : x[p].kcal, bCel = c[p].bMin /* jeden cel białka, ten sam co w Więcej i Ustawieniach */, z = zjed(p) + pozaKcal(day, p), zb = zjedB(p), pr = cel ? Math.round(z / cel * 100) : 0; const zost = Math.max(0, r0(cel - z)), bylo = _zostalo[p]; _zostalo[p] = zost; const rusz = bylo !== undefined && bylo !== zost && pr <= 100;
      return `<div class="dz-os ${p} ${pr > 100 ? 'ponad' : ''}"><b class="dz-kto">${ETY[p]}</b><span class="dz-ile">${pr > 100 ? `<b>+${r0(z - cel)}</b> <span class="dz-kcal">kcal </span>ponad` : `<b data-licz="${zost}"${rusz ? ` data-od="${bylo}"` : ''}>${rusz ? bylo : zost}</b> <span class="dz-kcal">kcal </span>zostało`}</span><span class="dz-bial">białko <b>${r0(zb)}</b> z ${r0(bCel)}<span class="dz-g"> g</span></span><div class="dz-tor" role="img" aria-label="${ETY[p]}: zjedzone ${r0(z)} z ${r0(cel)} kcal"><i style="width:${Math.min(100, pr)}%"></i></div></div>`; }).join('')}</div>`;
    const wHero = new Set();
    if (nast) {
      const gh = n => (GODZ[n.g.slot] || 12), grupa = sloty.filter(n => !zjedz_(n.g) && gh(n) === gh(nast)), godzTxt = bazaSlotu(nast.g.slot) === 'm13' && nast.g.dish.typ !== 'koktajl' ? '13:00' : PORA[nast.g.slot].split(' · ')[0];
      const wiersz = (n, podw) => {
        const g = n.g, moje = g.porcje.filter(q => q.d === d), kto = podw ? (etSlotu(g.slot) ? etSlotu(g.slot).slice(3) : moje.map(q => ETY[q.p]).join(' + ')) : '';
        const przep = `${w.garnki.indexOf(g)}:${d}`;
        const porcje = moje.map(q => `<div class="dz-por ${q.p}"><span><i>${ETY[q.p]}</i> ${r0(q.b + (g.dosypka && q.p === 'on' ? g.dosypka.b : 0))} g białka</span><b>${r0(q.kcal + (g.dosypka && q.p === 'on' ? g.dosypka.kcal : 0))} <small>kcal</small></b></div>`).join('');
        return `<div class="dz-poz"><button class="dz-foto" data-przepis="${przep}" aria-label="Przepis: ${nazwaDania(g.dish)}" tabindex="-1">${Obr.kadr(g.dish)}<span class="dz-kiedy">${kto ? kto + ' · ' : ''}${godzTxt}</span></button>
        <div class="dz-tytul"><h2>${nazwaDania(g.dish, g)}</h2>${n.odgrzewane ? `<small>odgrzewasz z ${DNI_OD[g.d]}</small>` : new Set(g.porcje.map(q => q.d)).size > 1 ? '<small>Gotujesz raz, starcza na 2 dni</small>' : ''}</div>
        
        <div class="dz-akcje"><button class="btn glowny" data-przepis="${przep}">Zobacz przepis</button>${n.odgrzewane ? '' : `<button class="btn" data-zmien="${d}:${g.slot}">Zmień danie</button>`}</div>
        <div class="dz-porcje n${moje.length}">${porcje}</div>
        <div class="dz-stan"><label class="zuzyj"><input type="checkbox" data-zuz="${d}:${g.slot}"> Zjedzone${etG(g) && podw ? ' ' + esc(etG(g).replace(' · ', '')) : ''}</label><button class="link" data-pomin="${d}:${g.slot}">Pomiń</button></div></div>`;
      };
      const podw = grupa.length > 1;
      (podw ? grupa : [nast]).forEach(n => wHero.add(n.g));
      o += `<div class="dz-hero ${podw ? 'podwojny' : ''}" aria-label="${gh(nast) >= godz - 1.5 ? 'Następny posiłek' : 'Jeszcze niezjedzone'}">${(podw ? grupa : [nast]).map(n => wiersz(n, podw)).join('')}</div>`;
    } else if (!sloty.length) {
      o += `<div class="dz-hero ok"><b>Na dziś nie ma posiłków w planie</b></div>`;
    } else {
      const pw = postepWieczoru(dzis, jutroDane(), wiecz);
      o += `<div class="dz-hero ok"><b>${pw.gotowe ? 'Wszystko na dziś zrobione!' : 'Wszystko zjedzone. Dobra robota!'}</b><small>${pw.gotowe ? 'Do zobaczenia jutro.' : esc(pw.zostalo)}</small></div>`;
    }
    // lista posiłków
    const reszta_ = sloty.filter(({ g }) => !wHero.has(g));
    o += `<h2 class="h-posilki">${wHero.size ? 'Pozostałe posiłki' : 'Dzisiejsze posiłki'}<span class="h-licznik">zjedzone ${sloty.filter(({ g }) => zjedz_(g)).length} z ${sloty.length}</span></h2>` + (reszta_.length ? `<div class="karta dz-lista">` : '') + reszta_.map(({ g, odgrzewane }) => {
      const moje = g.porcje.filter(q => q.d === d), ez = zjedz_(g), gl = poraG(g);
      return `<div class="dz-w ${ez ? 'zjedzone' : ''}" data-dish="${esc(g.dish.id)}"><button class="dz-w-tx" data-przepis="${w.garnki.indexOf(g)}:${d}">${Obr.html(g.dish)}<span><small>${gl}${etG(g)}${odgrzewane ? ' · odgrzewasz' : ''}</small><b>${nazwaDania(g.dish, g)}</b><span class="mute">${moje.map(q => `<span class="nb">${ETY[q.p]} ${r0(q.kcal + (g.dosypka && q.p === 'on' ? g.dosypka.kcal : 0))} kcal</span>`).join(' · ')}</span></span></button>
        <div class="dz-w-akc">${ez ? '' : `<button class="dz-wiecej" data-dzmenu="1" aria-expanded="false" aria-label="Więcej opcji: ${esc(g.dish.nazwa)}">${IK.kropki}</button>`}<label class="pos-ptak"><input type="checkbox" data-zuz="${d}:${g.slot}" ${ez ? 'checked' : ''} aria-label="zjedzone"><span></span></label></div>
        ${ez ? '' : `<div class="dz-menu" hidden>${odgrzewane ? '' : `<button class="btn maly" data-zmien="${d}:${g.slot}">Zmień danie</button>`}<button class="btn maly" data-pomin="${d}:${g.slot}">Pomiń</button></div>`}</div>`;
    }).join('') + (reszta_.length ? `</div>` : '');
    o += pozaLista(day, d);
    o += pominLista(day, d);
    // „Nie mam czasu” ma sens tylko, gdy dziś jest jeszcze obiad do ugotowania (nie odgrzewany)
    const maGotowac = sloty.some(({ g, odgrzewane }) => !odgrzewane && !zjedz_(g) && bazaSlotu(g.slot) === 'ob');
    o += `<div class="narzedzia kafle dz-akc3">${paskAkcji([maGotowac ? 'czas' : 'skan', 'poza', 'opcje'])}</div>`;
    o += kartaNaJutro(wiecz, dzis);
    const sh = OS.filter(p => shakeAkt(day, p));
    if (sh.length) o += `<div class="karta"><b>Po treningu · shake</b><p class="mute">${sh.map(p => `${ETY[p]}: odżywka ${DB.shake[p].odzywka_g} g ${DB.shake[p].mleko_ml ? `+ mleko ${DB.shake[p].mleko_ml} ml` : '+ woda'}`).join(' · ')}</p>${sh.map(p => `<label class="zuzyj"><input type="checkbox" data-shz="${d}:${p}" ${shakeZ(day, p) ? 'checked' : ''}> ${ETY[p]}: shake wypity</label>`).join('')}</div>`;
    // co dalej
    const wi = wieczorem(w, d), kar = [];
    { const raz = Object.values(lodowka).reduce((a, us) => a + Object.keys(us).length, 0);
      if (!raz) kar.push(`<div class="karta zad"><b>Lodówka jest pusta</b><p class="mute">Zeskanuj kody albo dodaj produkty ręcznie.</p><div class="rzad"><button class="btn glowny" data-szybka="skan">Skanuj kod</button><button class="btn" data-szybka="dodaj">Dodaj ręcznie</button></div></div>`); }
    { const pr = kartaPrepDzis(dzis); if (pr) kar.push(pr); }
    { const r = kartaReszta(d, w, true); if (r) kar.push(r); }
    { const dz = doZuzycia(); if (dz.length) kar.push(`<div class="karta zad ostrz-karta"><b>Do zużycia w lodówce</b><ul>${dz.slice(0, 4).map(x => `<li><button class="link dz-nazwa" data-dz-okno="${esc(x.pr)}">${esc(x.pr)}</button> — ${swiezoscTxt(x.f)}</li>`).join('')}</ul><div class="rzad"><button class="btn glowny" data-szybka="spont">Co z tego ugotować</button><button class="btn" data-tab="lodowka">Lodówka</button></div></div>`); }
    const idx = dzienTyg();
    if (Object.keys(rat).length < 12 && LS.get('swipeP', '') !== isoDzis().slice(0, 7)) kar.push(`<div class="karta zad"><b>Oceńcie dania</b><p class="mute">Oceń kilka dań od 1 do 10 (10 to ulubione). Wysoko oceniane wracają w planie częściej, nisko oceniane rzadziej.</p><div class="rzad"><button class="btn glowny" data-szybka="swipe">Oceny i ranking</button><button class="btn" data-swipe-pozniej="1">Później</button></div></div>`);
    if ((idx === 6 || idx === 0) && (historia.length || sum(Object.keys(zuzyte), () => 1) > 4)) kar.push(`<div class="karta zad"><b>${idx === 6 ? 'Koniec tygodnia' : 'Nowy tydzień'}</b><p class="mute">${idx === 6 ? 'Zobacz, jak Wam poszło w tym tygodniu.' : 'Zobacz podsumowanie poprzedniego tygodnia.'}</p><button class="btn szeroki" data-szybka="podsum">Podsumowanie tygodnia</button></div>`);
    if (dzienZakupow()) kar.push(`<div class="karta zad"><b>${oknoPowrotu() ? 'Zakupy po powrocie' : 'Dziś dzień zakupów'}</b><p class="mute">Lista jest gotowa na: <b>${zakresDni(wybraneDni())}</b>.</p><button class="btn glowny szeroki" id="doZakupowDzis">Otwórz listę zakupów</button></div>`);
    const lastW = p => Object.keys(waga[p] || {}).sort().pop();
    if (OS.some(p => !lastW(p) || (new Date(dzis) - new Date(lastW(p))) / 864e5 >= 7)) kar.push(`<div class="karta zad"><b>Czas na ważenie</b><p class="mute">Raz w tygodniu, rano. Wynik pomaga ocenić, czy kalorie są dobre.</p><button class="btn szeroki" data-tab="waga">Zapisz wagę</button></div>`);
    const prop = OS.filter(pp => propozycjaKorekty(pp).stan === 'propozycja'); if (prop.length) kar.push(`<div class="karta zad"><b>Propozycja korekty kalorii</b><p class="mute">Trend wagi sugeruje małą zmianę kalorii dla: ${prop.map(pp => ETY[pp]).join(', ')}.</p><button class="btn szeroki" data-tab="waga">Zobacz w Wadze</button></div>`);
    const PRIO = [['Dziś meal prep', 0.8], ['Zakupy po powrocie', 0.5], ['Do zużycia', 1], ['Wieczorem przygotuj', 2], ['Lodówka jest pusta', 3], ['dzień zakupów', 3], ['Czas na ważenie', 4], ['Propozycja korekty', 4], ['Koniec tygodnia', 5], ['Nowy tydzień', 5], ['Poznajmy Wasz smak', 6]], prio = k => (PRIO.find(([tt]) => k.includes(tt)) || [0, 4])[1];
    const kk = kar.slice().sort((a, b) => prio(a) - prio(b));
    const tytul = k => ((/<b>(.*?)<\/b>/.exec(k) || [])[1] || '');
    return o + (kk.length ? `<details class="zwin-wiecz dz-dalej" data-zw="dalej" ${zwOtw.dalej ? 'open' : ''}><summary><span class="zw-t">Co dalej<small>${tytul(kk[0])}</small></span> <span class="licznik">${kk.length}</span></summary>${kk.join('')}</details>` : '') + `</div></section>`;
  });
  $('#view').innerHTML = h;
  window._w = window._wBy[t.start];
  animujLiczby();
  wstawPasekSmak();
}
let wyklOsoba = 'ona';
const zapiszWykl = () => { LS.set('wyklucz', wyklucz); zapiszListe('wyklucz'); };
const naruszeniaDwochTygodni = () => tygodnieZapisane().flatMap(t => naruszeniaPlanu({ start: t.start, dni: t.dni }, isoDzis()).map(n => Object.assign({ start: t.start }, n)));
function puleDlaSlotu(day, slot, dish) { if (m13Os(slot)) return pulaM13Os(dish && dish.id); if (bazaSlotu(slot) === 'k18' && dish && dish.typ === 'deser') return DB.pula.deser; slot = bazaSlotu(slot); return slot === 'ob' ? (puleOb(day)) : slot === 'm13' ? DB.pula.m13kokt.concat(DB.pula.m13dania) : DB.pula[slot]; }
// Zamienia w obecnym i następnym tygodniu (od dziś, bez zjedzonych) dania z wykluczonymi składnikami na podobne: ten sam rodzaj, najbliższe białko na kcal.
function zamienNiepasujace() {
  const sn = snapStanu();
  const orig = plan.start, dzis = isoDzis(), wT = otwartyTyg, wD = otwartyDzien; let zmieniono = 0, brak = 0;
  for (const t of tygodnieZapisane()) {
    if (t.start !== plan.start) { if (inny && inny.start === t.start) przelaczTydzien(); else continue; }
    for (const n of naruszeniaPlanu(plan, dzis)) {
      if (zuzyte[kluczZ(n.d, n.slot)]) continue;
      const day = plan.dni[n.d], stary = DB.dania.get(n.id), kto = osobySlotu(n.slot), pula = puleDlaSlotu(day, n.slot, stary);
      let kand = pula.filter(x => x.id !== n.id && !ukryte(x.id) && dopuszcza(x, kto) && (n.slot !== 'm13on' || !x.tylko_wybor));
      const tenSam = kand.filter(x => x.typ === stary.typ); if (tenSam.length) kand = tenSam;
      let zast = false;
      if (!kand.length) {   // w zwykłej puli nic: szczebel niżej (inne dania), nigdy z wykluczonym składnikiem
        const r = pulaPosilku(bazaSlotu(n.slot), n.d, n.slot === 'ob' && !!day.ob2);
        kand = r.lista.filter(x => x.id !== n.id && bezSkladnikow(x, kto)); zast = !!r.zast;
      }
      if (!kand.length) { brak++; continue; }
      if (zast && n.slot === 'ob' && day.ob2) {   // dania zastępczego nie gotuje się na dwa dni: następny dzień dostaje własne
        const nd = plan.dni[n.d + 1];
        if (nd && !zuzyte[kluczZ(n.d + 1, 'ob')]) { day.ob2 = false; nd.ob = innyObiad(n.d + 1, n.id, nd.obZap); delete nd.obZap; Z([[['dni', n.d, 'ob2'], false], [['dni', n.d + 1, 'ob'], nd.ob], [['dni', n.d + 1, 'obZap'], undefined]]); }
      }
      for (const [prod, na] of Object.entries((day.zam && day.zam[n.slot]) || {})) if (na && na !== BRAK_SKL && kto.some(pp => wykluczProdukt(pp, na))) { delete day.zam[n.slot][prod]; Z([[['dni', n.d, 'zam', n.slot, prod], undefined]]); }
      const dens = x => x.razem.bialko / x.razem.kcal, d0 = dens(stary);
      kand.sort((a, b) => Math.abs(dens(a) - d0) - Math.abs(dens(b) - d0));
      const nowy = los(kand.slice(0, 3)), g = oblicz(plan, cele()).garnki.find(x => x.d === n.d && x.slot === n.slot);
      ustawDanie(n.d, n.slot, nowy.id, g ? g.P / g.K : null); zmieniono++;
    }
  }
  if (plan.start !== orig && inny && inny.start === orig) przelaczTydzien();
  if (zakladka === 'tydzien') { otwartyTyg = wT; otwartyDzien = wD; } else otwartyDzien = null;   // w Planie zostaję na oglądanym dniu
  rysuj();
  if (zmieniono) toastCofnij(`Zamieniono ${zmieniono} ${zmieniono === 1 ? 'danie' : zmieniono < 5 ? 'dania' : 'dań'}${brak ? `, ${brak} bez zamiennika (zostają z ostrzeżeniem)` : ''}`, sn); else pokazToast( (brak ? `Brak zamienników dla ${brak} ${brak === 1 ? 'posiłku' : 'posiłków'}: zostają z ostrzeżeniem` : 'Plan jest zgodny z listą'));
}
// ---------- smak odżywki białkowej ----------
function widokSmaki() {
  const kokt = [...DB.dania.values()].filter(d => d.typ === 'koktajl'), ok = kokt.filter(pasujeSmak);
  $('#view').innerHTML = `<h1>Smak odżywki</h1><p class="mute">Zaznacz smaki, które macie: niepasujące koktajle i desery znikną z planu.</p>
    <div class="chips smaki">${SMAKI_ODZ.map(([k, et]) => `<button class="chip ${smakiOdz.includes(k) ? 'akt' : ''}" data-smak="${k}" aria-pressed="${smakiOdz.includes(k)}">${esc(et)}</button>`).join('')}</div>
    <h2>Inny smak</h2><div class="lod-rzad"><input id="smak-nowy" type="text" placeholder="np. pistacja, biała czekolada" autocomplete="off" autocapitalize="off"><button class="btn glowny maly" data-smak-dodaj="1">Dodaj</button></div>
    <p class="mute pomoc">Wpisz nazwę z opakowania, dobiorę najbliższy smak z listy.${smakiOdz.length ? ' <button class="link" data-smaki-czysc="1">Wyczyść wybór</button>' : ''}</p>
    <h2>Które koktajle zostają</h2><div class="karta smaki-wynik"><p class="smaki-licz"><b>${ok.length}</b> z ${kokt.length}</p><p class="mute">${smakiOdz.length ? `Pasują do: ${esc(smakiOdz.map(x => (SMAKI_ODZ.find(([k]) => k === x) || [x, x])[1]).join(', '))}.` : 'Nic nie jest wykluczone.'}</p>
      ${smakiOdz.length && ok.length < 4 ? '<p class="mute">Mało pasujących koktajli, więc będą się powtarzać.</p>' : ''}</div>
    ${ok.length ? `<div class="karta smaki-lista">${ok.map(d => `<div class="smak-wiersz">${esc(d.nazwa)}</div>`).join('')}</div>` : ''}`;
}
function zmienSmaki(fn) {
  fn(); smakiOdz = SMAKI_ODZ.map(([k]) => k).filter(k => smakiOdz.includes(k)); LS.set('smakiOdz', smakiOdz); zapiszListe('smakiOdz'); nazwyOdzywki();
  if (naruszeniaDwochTygodni().length) zamienNiepasujace(); else rysuj();
}
function widokWykluczone() {
  const p = wyklOsoba, l = wyklucz[p] || [], wlasne = l.filter(w => !w.startsWith('g:'));
  const pule = [['sn', 'Śniadania'], ['m13ona', '13:00 · ONA'], ['m13on', '13:00 · ON'], ['k18', 'Koktajle ~18:00'], ['ob1', 'Obiady na 1 dzień'], ['ob2', 'Zupy i obiady na 2 dni']];
  const dost = pule.map(([k, et]) => { const wsz = DB.pula[k].filter(d => !ukryte(d.id)); const ok = wsz.filter(d => dopuszcza(d, KTO_PULI[k] || OS)); return { et, ok: ok.length, wsz: wsz.length }; });
  const nar = naruszeniaDwochTygodni().length;
  let h = `<h1>Czego nie jecie</h1><p class="mute">Plan i podpowiedzi omijają dania z tymi składnikami. W daniach wspólnych liczy się lista obojga.</p>
    <div class="seg">${OS.map(x => `<button data-wosoba2="${x}" class="${p === x ? 'akt' : ''}">${ETY[x]}${(wyklucz[x] || []).length ? ` · ${(wyklucz[x] || []).length}` : ''}</button>`).join('')}</div>
    <h3>Szybki wybór</h3><div class="chips">${Object.entries(GRUPY_WYKL).map(([k, [et]]) => `<button class="chip ${l.includes('g:' + k) ? 'akt' : ''}" data-wgrupa="${p}:${k}">${esc(et)}</button>`).join('')}</div>
    <h3>Własne słowa</h3><div class="lod-rzad"><input id="wykl-nowe" type="text" placeholder="np. kolendra, tuńczyk, rodzynki" autocomplete="off" autocapitalize="off"><button class="btn glowny maly" data-wdodaj="${p}">Dodaj</button></div>
    ${wlasne.length ? `<div class="chips" style="margin-top:10px">${wlasne.map(w => `<button class="chip akt" data-wusun="${p}|${esc(w)}">${esc(w)} ${IK.x}</button>`).join('')}</div>` : '<p class="mute" style="margin-top:8px">Wpisz składnik albo słowo z nazwy dania. Wystarczy początek słowa (np. „kurcz”).</p>'}
    ${(() => { const nie = Object.entries(rat).filter(([id, x]) => DB.dania.has(id) && OS.some(pp => x[pp] && x[pp].v <= 3)); return nie.length ? `<h2>Nisko ocenione</h2><div class="karta"><p class="mute" style="margin:0 0 6px">Dania z oceną 1–3 wracają rzadko. Możesz je ukryć całkiem albo wyczyścić ocenę.</p>${nie.map(([id, x]) => `<div class="wpis"><span>${esc(DB.dania.get(id).nazwa)}<br><span class="mute">${OS.filter(pp => x[pp] && x[pp].v <= 3).map(pp => ETY[pp] + ' ' + x[pp].v).join(', ')}</span></span><span class="rzad" style="flex:none;flex-wrap:nowrap"><button class="btn maly" data-smak-ukryj="${esc(id)}">Ukryj</button><button class="btn maly" data-smak-czysc="${esc(id)}">Wyczyść</button></span></div>`).join('')}</div>` : ''; })()}
    <h2>Ile dań zostaje</h2><div class="karta wykl-stat">${dost.map(x => `<div class="wykl-w ${x.ok < 2 ? 'zle' : x.ok < 4 ? 'malo' : ''}"><span>${x.et}</span><b>${x.ok} z ${x.wsz}</b>${x.ok < 2 ? '<small>za mało — powtórki albo inne dania, bez wykluczonych składników</small>' : x.ok < 4 ? '<small>mało — plan będzie się powtarzał</small>' : ''}</div>`).join('')}</div>
    ${nar ? `<div class="przyp"><b>${nar} ${nar === 1 ? 'posiłek w planie zawiera' : 'posiłków w planie zawiera'} wykluczone składniki.</b> <button class="btn maly" data-zamien-wykl>Zamień automatycznie</button></div>` : ''}${luzyHtml()}`;
  $('#view').innerHTML = h;
}
function zmienWykl(fn) {
  fn(); zapiszWykl(); rysuj();
  const n = naruszeniaDwochTygodni().length;
  if (n) pokazToast(`${n} ${n === 1 ? 'posiłek' : 'posiłków'} w planie do zamiany`, 'Zamień', zamienNiepasujace);
}
function motywWiersz() {
  return `<div class="motyw-wiersz"><span class="mute">Wygląd</span><div class="seg mini" role="group" aria-label="Wygląd aplikacji">${[['auto', 'Jak system'], ['jasny', 'Jasny'], ['ciemny', 'Ciemny']].map(([k, et]) => `<button data-motyw="${k}" class="${motyw === k ? 'akt' : ''}" aria-pressed="${motyw === k}">${et}</button>`).join('')}</div></div>`;
}
function widokWiecej() {
  const ikona = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const wnetrze = (tytul, opis, ik) => `<span class="kafel-ik">${ikona(ik)}</span><span class="kafel-tx"><b>${tytul}</b><small>${opis}</small></span><span class="kafel-str">${IK.prawo}</span>`;
  const kafel = (tab, tytul, opis, ik) => `<button class="kafel" data-tab="${tab}">${wnetrze(tytul, opis, ik)}</button>`;
  const akcja = (atr, tytul, opis, ik) => `<button class="kafel" ${atr}>${wnetrze(tytul, opis, ik)}</button>`;
  const q = (pyt, odp) => `<details class="faq"><summary>${pyt}</summary><p>${odp}</p></details>`;
  const c = cele(), wagi = OS.map(p => { const e = Object.entries(waga[p] || {}).sort().pop(); return e ? kgTxt(e[1]) : null; });
  const duzy = (tab, tytul, opis, ik) => `<button class="wc-duzy" data-tab="${tab}">${ikona(ik)}<b>${tytul}</b><small>${opis}</small></button>`;
  $('#view').innerHTML = `<h1>Więcej</h1>
    <button class="wc-dwoje" data-tab="ustawienia"><span class="wc-et">Wasze cele na dzień<em>Zmień ${IK.prawo}</em></span><span class="wc-os">${OS.map(p => `<span class="${p}"><i>${ETY[p]}</i><b>${c[p].kcal}</b><small>kcal · min. ${c[p].bMin} g białka</small></span>`).join('')}</span></button>
    <div class="wc-siatka">
      ${duzy('podsum', 'Podsumowanie tygodnia', 'Posiłki, kalorie i wydatki', 'M5 20V10M12 20V4M19 20v-7')}
      ${duzy('waga', 'Waga i pomiary', wagi.some(Boolean) ? wagi.map((v, i) => `${ETY[OS[i]]} ${v ? v + ' kg' : '—'}`).join(' · ') : 'Trend dla obojga', 'M3 17l6-6 4 4 8-9M15 6h6v6')}
    </div>
    <h2>Plan i dania</h2>
    ${kafel('swipe', 'Oceny i ranking', Object.keys(rat).length ? 'Ocenionych dań: ' + Object.keys(rat).length + '. 10 = ulubione' : 'Plan uwzględnia Wasze oceny', 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z')}
    ${kafel('wykluczone', 'Czego nie jecie', (wyklucz.ona.length + wyklucz.on.length) ? `ONA: ${wyklucz.ona.length} · ON: ${wyklucz.on.length} wykluczeń` : 'Wyklucz składniki z planu', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM6 6l12 12')}
    ${kafel('smaki', 'Smak odżywki', smakiOdz.length ? 'Macie: ' + smakiOdz.map(x => (SMAKI_ODZ.find(([k]) => k === x) || [x, x])[1].split(' ')[0]).join(', ') : 'Koktajle do Waszej odżywki', 'M7 3h10l-1 5a4 4 0 0 1-8 0zM12 12v6M8 21h8')}
    <h2>Gotowanie i zakupy</h2>
    ${akcja('data-szybka="opisz"', 'Opisz tydzień', 'Napiszcie, co się zmienia', AKCJE.opisz[1])}
    ${kafel('prep', 'Meal prep', 'Ugotuj raz, jedz kilka razy', 'M5 11h14v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM4 8h16M9 5h6')}
    ${kafel('ceny', 'Ceny i sklepy', 'Orientacyjne ceny, gdzie taniej, promocje', 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6')}
    <details class="wc-rzadziej" data-zw="rzadziej" ${zwOtw.rzadziej ? 'open' : ''}><summary><span><b>Rzadziej używane</b><small>Własne dania, wyjazd, skaner, kopie tygodni</small></span></summary>
    ${kafel('wlasne', 'Własne dania', wlasneDania.length ? wlasneDania.length + ' ' + mn(wlasneDania.length, 'danie', 'dania', 'dań') + ' dodanych przez Was' : 'Dodaj własny przepis', 'M12 5v14M5 12h14')}
    ${akcja('data-szybka="wyjazd"', 'Wyjazd', 'Wstrzymaj plan i zakupy', AKCJE.wyjazd[1])}
    ${akcja('data-szybka="skan"', 'Skanuj kod produktu', 'Do lodówki, aparatem', AKCJE.skan[1])}
    ${akcja('data-hist-tyg="1"', 'Zapisane tygodnie', Object.keys(archiwum).filter(x => archiwum[x].length).length ? 'Przywrócisz z kopii' : 'Kopie zapisują się same', 'M12 8v5l3 2M3 12a9 9 0 1 0 3-6.7M3 4v4h4')}
    </details>
    <h2>Aplikacja</h2>
    <div class="karta wc-motyw">${motywWiersz()}</div>
    ${kafel('ustawienia', 'Ustawienia', 'Profile, cele i wspólny plan', 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0')}
    <details class="wc-pomoc" data-zw="pomoc" ${zwOtw.pomoc ? 'open' : ''}><summary><span class="kafel-ik">${ikona('M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z')}</span><span class="kafel-tx"><b>Pomoc</b><small>Pytania, wprowadzenie, autorzy</small></span></summary>
    ${akcja('data-intro="0"', 'Jak to działa', 'Krótkie wprowadzenie', 'M9.5 9a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 17h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z')}
    ${kafel('autorzy', 'Autorzy zdjęć', 'Licencje zdjęć dań', 'M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z')}
    ${q('Jak zrobić zakupy?', 'Wejdź w „Zakupy”, zaznacz dni, na które kupujecie, i odhaczaj w sklepie. Danie na dwa dni kupujesz w całości. Odhaczone pozycje trafiają do lodówki po „Dopisz odhaczone do lodówki”.')}
    ${q('Nie zaznaczyliśmy posiłku. Co z lodówką?', 'Następnego dnia zaznaczy się sam jako zjedzony i składniki zejdą z lodówki. Jeśli nie jedliście, pomińcie posiłek albo odznaczcie go w „Planie”. Shake po treningu trzeba zaznaczyć samemu.')}
    ${q('Jak zmienić jedzenie na inne?', 'W „Planie” rozwiń dzień i kliknij „zmień” przy posiłku. Możesz szukać po nazwie lub składniku. Gramatury nowego dania dopasują się do tych samych kalorii.')}
    ${q('Kogoś nie ma w danym dniu', 'W „Planie” rozwiń dzień i wybierz „Bez niego” albo „Bez niej”. Posiłki tej osoby znikną, a obiad i zakupy policzą się na jedną osobę.')}
    ${q('Jak ułożyć następny tydzień?', 'W „Planie” na dole jest karta „Ułóż następny tydzień”. Oba tygodnie są potem w jednym widoku, jeden pod drugim.')}
    ${q('Jak podzielić mięso po zakupach?', 'W „Zakupach”, pod listą, jest karta „Podział mięsa i ryb”: pokazuje, na ile woreczków i po ile gramów podzielić mięso na najbliższe dni. Nic nie trzeba wpisywać.')}
    ${q('Jak działa zasada zero waste?', 'Sprawdzam cały plan i lodówkę, żeby kupować jak najmniej opakowań: najpierw zużywa to, co masz w lodówce (także otwarte resztki), a nowe opakowanie dolicza dopiero, gdy go brakuje. Nie zakłada, że jedzenie się psuje, nie liczy dni w lodówce ani nie pokazuje terminów. Pomidory krojone, passatę i orzechy dobieram sam: najpierw to, co masz w lodówce, a gdy nic nie ma, to, po czym potrzeba mniej opakowań. Wybór widać w przepisie przy „Zamienione składniki”. Przy układaniu tygodnia dania są dobierane tak, żeby kupować mniej opakowań.')}
    ${q('Telefon drugiej osoby', 'W „Ustawieniach” utwórz wspólny plan i wyślij zaproszenie. Plan, lodówka i zakupy synchronizują się między telefonami.')}
    </details>
    <p class="mute wersja-stopka">${window._wersja ? 'Wersja aplikacji: ' + esc(window._wersja.replace('plan-', '')) : 'Plan dla dwojga'}${window.Sync && window.Sync.kod && window.Sync.ostatni ? ` · synchronizacja ${new Date(window.Sync.ostatni).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}` : ''}</p>`;
}

// Autorzy zdjęć dołączonych do aplikacji (foto/autorzy.json). Licencje CC BY wymagają autora, licencji z odnośnikiem i informacji o zmianach.
let autorzyFoto = null;
async function widokAutorzy() {
  const gora = `<h1>Autorzy zdjęć</h1><p class="mute">Zdjęcia dań pochodzą z Wikimedia Commons i Flickr. Każde zostało przez nas przycięte do kadru, zmniejszone i skompresowane. Koktajle i dania bez zdjęcia mają własne ilustracje aplikacji.</p>`;
  const wypisz = () => {
    const link = (u, t) => /^https?:\/\//.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>` : `<span>${t}</span>`;
    const lista = (autorzyFoto || []).map(a => ({ ...a, nazwa: (DB.dania.get(a.id) || {}).nazwa || a.id })).sort((a, b) => a.nazwa.localeCompare(b.nazwa, 'pl'));
    const el = $('#aut-lista'); if (!el) return;
    el.innerHTML = lista.length ? `<p class="aut-ile">${lista.length} ${mn(lista.length, 'zdjęcie', 'zdjęcia', 'zdjęć')}</p>` + lista.map(a => `<article class="aut"><img src="foto/${encodeURIComponent(a.id)}.webp" alt="" width="64" height="64" loading="lazy" decoding="async"><div class="aut-tx"><b>${esc(a.nazwa)}</b><span>Autor: ${esc(a.autor)}</span><span class="aut-linki">${link(a.url, esc(a.licencja === 'Public domain' ? 'Domena publiczna' : a.licencja))}${link(a.strona, 'Oryginał')}</span></div></article>`).join('')
      : '<div class="pusty"><b>Nie udało się wczytać listy autorów</b><span>Połącz się z internetem i otwórz ten ekran jeszcze raz.</span></div>';
  };
  $('#view').insertAdjacentHTML('beforeend', gora + '<div id="aut-lista"></div>');
  if (!autorzyFoto) { try { const r = await fetch('foto/autorzy.json'); if (r.ok) autorzyFoto = await r.json(); } catch (e) { /* bez sieci i bez kopii */ } }
  wypisz();
}
// Ciekła plama pod aktywną zakładką: przesuwa się sprężyście i na chwilę rozciąga.
function ustawPlame(bez) {
  const nav = $('#tabs'); if (!nav || nav.hidden) return;
  let pl = nav.querySelector('.plama'); if (!pl) { pl = document.createElement('i'); pl.className = 'plama'; nav.prepend(pl); bez = true; }
  const b = nav.querySelector('button.akt'); if (!b) return;
  const x = b.offsetLeft, w = b.offsetWidth; if (!w) return;
  if (bez) pl.style.transition = 'none';
  if (pl._x !== x) { pl.classList.remove('rozciag'); void pl.offsetWidth; if (!bez) pl.classList.add('rozciag'); }
  pl._x = x; pl.style.width = w + 'px'; pl.style.transform = `translateX(${x}px)`;
  if (bez) { void pl.offsetWidth; pl.style.transition = ''; }
}
window.addEventListener('resize', () => ustawPlame(true));
// ekran „wyżej” dla widoku podrzędnego: przycisk „‹” i systemowe „wstecz” prowadzą w to samo miejsce
const dokadWstecz = z => ({ wydatki: 'zakupy', caly: 'tydzien' })[z] || 'wiecej';
function rysuj() {
  $('#view').oninput = null;
  try { autoZjedz(); } catch (e) { /* nie może blokować aplikacji */ }
  try { porzadki(zapiszHistorie); } catch (e) { /* podsumowanie nie może blokować aplikacji */ }
  ekranStartowy = ekranCzekania = false;
  const S = window.Sync;
  if (S && S.kod && !plan && S.stan !== 'blad') {
    ekranCzekania = true; $('#tabs').hidden = true;
    $('#view').innerHTML = `<p class="pusty">Łączę ze wspólnym planem…</p>`;
    return;
  }
  if (!profil || !zapotrzebowanie(profil.ona) || !zapotrzebowanie(profil.on)) { ekranStartowy = true; $('#tabs').hidden = true; widokUstawienia(true); return; }
  porzadki(() => {
    migrujDania();
    naprawBrakujace();
    if (!window._migrPusz) { window._migrPusz = true; zastosujWlasne(); zastosujPakiety(); migrujPuszki(); migrujUjemneStany(); migrujScalenia(); migrujLyzkiStanow(); migrujOwoceMroz(); migrujNazwy(); migrujJednostkiLod(); przeniesOceny(LS.get('smaki', null), LS.get('ulubOs', null)); }
    if (inny && !tydzienZywy(inny.start)) { inny = null; LS.del('inny'); Z([[['inny'], undefined]]); }
    uporzadkujTygodnie();
  });
  if (plan && inny && !tydzienZywy(plan.start) && tydzienZywy(inny.start)) przelaczTydzien();   // minął tydzień: na tym telefonie bieżący staje się oglądany (chmura bez zmian)
  archiwizuj();
  if (!planAktualny()) {
    if (S && S.kod && plan) {   // wspólny plan z daniem, którego ten telefon nie zna — nie układam nowego, żeby nie nadpisać planu drugiej osoby
      $('#tabs').hidden = false;
      $('#view').innerHTML = `<div class="uwaga">Wspólny plan zawiera dania, których nie ma jeszcze w bazie na tym telefonie.</div><button class="btn glowny szeroki" id="odswiezBaze">Odśwież bazę dań</button>`;
      return;
    }
    ulozTydzien();
  }
  porzadki(zastosujWyjazd);
  $('#tabs').hidden = false;
  const pod = ['waga', 'ustawienia', 'wykluczone', 'smaki', 'ceny', 'wydatki', 'prep', 'podsum', 'wlasne', 'swipe', 'caly', 'autorzy'].includes(zakladka);
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('akt', b.dataset.tab === (zakladka === 'wydatki' || zakladka === 'lodowka' ? 'zakupy' : zakladka === 'caly' ? 'tydzien' : pod ? 'wiecej' : zakladka)));   // wydatki są schowane w Zakupach
  document.querySelectorAll('#tabs button').forEach(b => { if (b.classList.contains('akt')) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  ustawPlame(); if (window._ostZakl !== zakladka) { setTimeout(animujLiczby, 150); window._ostZakl = zakladka; const v = $('#view'); v.classList.remove('wejscie'); void v.offsetWidth; v.classList.add('wejscie'); clearTimeout(window._wejT); window._wejT = setTimeout(() => v.classList.remove('wejscie'), 900); }
  if (zakladka === 'dzis') widokDzis(); else if (zakladka === 'tydzien') widokTydzien(); else if (zakladka === 'caly') widokCaly(); else if (zakladka === 'zakupy') widokZakupy(); else if (zakladka === 'lodowka') widokLodowka(); else if (zakladka === 'waga') widokWaga(); else if (zakladka === 'ustawienia') widokUstawienia(false); else if (zakladka === 'wykluczone') widokWykluczone(); else if (zakladka === 'smaki') widokSmaki(); else if (zakladka === 'ceny') widokCeny(); else if (zakladka === 'wydatki') widokWydatki(); else if (zakladka === 'podsum') widokPodsumowanie(); else if (zakladka === 'wlasne') widokWlasne(); else if (zakladka === 'swipe') widokRanking(); else if (zakladka === 'prep') widokPrep(); else if (zakladka === 'autorzy') { $('#view').innerHTML = ''; widokAutorzy(); } else widokWiecej();
  if (pod) $('#view').insertAdjacentHTML('afterbegin', `<button class="wstecz" data-tab="${dokadWstecz(zakladka)}">${{ zakupy: IK.lewo + 'Zakupy', tydzien: IK.lewo + 'Plan' }[dokadWstecz(zakladka)] || IK.lewo + 'Więcej'}</button>`);
  window._podOtwarty = pod; histZgodnosc();
}

function kartaUkryte() {
  const uk = [...DB.dania.values()].filter(d => ukryte(d.id));
  if (!uk.length) return `<details class="faq ust-ukryte"><summary>Ukryte dania: żadne</summary><p class="mute">Ukryte dania nie trafiają do nowych tygodni. Ukryjecie je w oknie dania lub przy zamianie posiłku.</p></details>`;
  return `<h2>Ukryte dania</h2><div class="karta"><p class="mute">Ukryte dania nie trafiają do nowych tygodni. Ulubione to dania z oceną 10: oceniasz je po „zjedzone” albo w „Oceny i ranking”.</p>
    ${uk.length ? uk.map(d => `<div class="wpis"><span>${esc(d.nazwa)}</span><button class="btn maly" data-ocena="${esc(d.id)}:-1">Przywróć</button></div>`).join('') : '<p class="mute">Nie ukryto żadnego dania. Ukryjesz je w oknie dania lub przy zamianie posiłku.</p>'}</div>`;
}

// ---------- waga ----------
const kgTxt = v => String(Math.round(v * 10) / 10).replace('.', ',');
let wagaOsoba = 'ona', wagaZakres = 90, wagaWidok = 'waga', cialoSito = 'talia', cialoNowy = true;
function gladkaSciezka(pts, yMin, yMax) {
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const cy = v => Math.max(yMin, Math.min(yMax, v));
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${cy(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${cy(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}
function wykresWagi(e, p, etyk = 'Wykres wagi', jedn = 'kg') {
  if (!e.length) return `<div class="wykres-pusty">${ILU.postepyBezDanych}<b>Brak pomiarów</b><small>Dodaj pierwszy poniżej. Wykres pojawi się od dwóch pomiarów.</small></div>`;
  const ms = d => new Date(d + 'T12:00:00').getTime(), ost = ms(e[e.length - 1][0]);
  let pt = wagaZakres ? e.filter(([d]) => ms(d) >= ost - wagaZakres * 864e5) : e;
  if (pt.length < 2) pt = e.slice(-2);
  if (pt.length < 2) return `<div class="wykres-pusty"><b>${kgTxt(e[0][1])} ${jedn}</b><small>Dodaj kolejny pomiar, a pojawi się wykres.</small></div>`;
  const W = 340, H = 200, L = 42, R = 16, T = 40, B = 28;
  const t0 = ms(pt[0][0]), t1 = ms(pt[pt.length - 1][0]), vs = pt.map(q => q[1]), mn = Math.min(...vs), mx = Math.max(...vs), pad = Math.max(0.4, (mx - mn) * 0.25), lo = mn - pad, hi = mx + pad;
  const X = t => L + (t1 === t0 ? 0.5 : (t - t0) / (t1 - t0)) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
  const pts = pt.map(([d, v]) => [X(ms(d)), Y(v)]), ostP = pts[pts.length - 1], ostV = pt[pt.length - 1][1];
  const f = t => new Date(t).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' });
  const lin = gladkaSciezka(pts, T, H - B), pole = `${lin} L${ostP[0].toFixed(1)},${H - B} L${pts[0][0].toFixed(1)},${H - B} Z`;
  const siatka = [hi - pad * 0.3, (hi + lo) / 2, lo + pad * 0.3].map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="currentColor" stroke-opacity=".12" stroke-dasharray="3 4"/><text x="${L - 6}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end">${kgTxt(v)}</text>`).join('');
  const dymek = `${kgTxt(ostV)} ${jedn}`, dw = Math.round(dymek.length * 8.6) + 18, lx = Math.min(Math.max(ostP[0], L + dw / 2), W - dw / 2 - 2);
  return `<svg class="wykres ${p}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(etyk)}">
    ${siatka}<path d="${pole}" fill="currentColor" fill-opacity=".1"/><path d="${lin}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    ${pts.slice(0, -1).map(q => `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.6" fill="var(--card)" stroke="currentColor" stroke-width="1.6"/>`).join('')}
    <circle cx="${ostP[0].toFixed(1)}" cy="${ostP[1].toFixed(1)}" r="9" fill="currentColor" fill-opacity=".18"/><circle cx="${ostP[0].toFixed(1)}" cy="${ostP[1].toFixed(1)}" r="5" fill="currentColor" stroke="var(--card)" stroke-width="2"/>
    <g transform="translate(${lx.toFixed(1)},${(pts[pts.length - 2][1] < ostP[1] - 2 ? ostP[1] + 22 : ostP[1] - 24).toFixed(1)})"><rect x="${-dw / 2}" y="-13" width="${dw}" height="22" rx="11" fill="currentColor"/><text x="0" y="3" text-anchor="middle" class="bab">${dymek}</text></g>
    <text x="${L}" y="${H - 8}">${f(t0)}</text><text x="${W - R}" y="${H - 8}" text-anchor="end">${f(t1)}</text></svg>`;
}
// Adaptacyjne kalorie: z trendu wagi (regresja z ostatnich 4 tygodni) porównuję realne tempo z celem diety i proponuję małą korektę kcal (maks. 150 na raz, ±400 łącznie).
const TEMPO_CEL = { redukcja: { cel: -0.5, min: -0.9, max: -0.25 }, utrzymanie: { cel: 0, min: -0.15, max: 0.15 }, masa: { cel: 0.25, min: 0.1, max: 0.5 } };   // % masy ciała na tydzień
function trendWagi(p, okno = 28) {
  const e = Object.entries(waga[p] || {}).sort(); if (!e.length) return null;
  const ms = d => new Date(d + 'T12:00:00').getTime() / 864e5, ost = ms(e[e.length - 1][0]);
  const kor = korekta[p], od = kor.od ? Math.max(ms(kor.od) + 5, ost - okno) : ost - okno;   // po korekcie czekam 5 dni, aż waga zareaguje
  const pt = e.filter(([d]) => ms(d) >= od).map(([d, v]) => [ms(d), v]);
  const rozp = pt.length ? pt[pt.length - 1][0] - pt[0][0] : 0;
  if (pt.length < 3 || rozp < 10) return { zaMalo: true, n: pt.length, dni: Math.round(rozp) };
  const n = pt.length, mx = sum(pt, q => q[0]) / n, my = sum(pt, q => q[1]) / n, sxx = sum(pt, q => (q[0] - mx) ** 2), sxy = sum(pt, q => (q[0] - mx) * (q[1] - my));
  const nach = sxy / sxx;   // kg na dobę
  return { zaMalo: false, n, dni: Math.round(rozp), tydz: nach * 7, proc: nach * 7 / my * 100, masa: my, ostWiek: Math.round(new Date(isoDzis() + 'T12:00:00').getTime() / 864e5 - ost) };
}
function propozycjaKorekty(p) {
  const pr = profilEf(p), t = trendWagi(p);
  if (!pr || !profil[p]) return { stan: 'brak' };
  if (profil[p].wlasne) return { stan: 'wlasne' };
  if (!t || t.zaMalo) return { stan: 'dane', t };
  if (t.ostWiek > 10) return { stan: 'stare', t };
  const cel = TEMPO_CEL[pr.cel] || TEMPO_CEL.utrzymanie, kor = korekta[p];
  const bmi = pr.waga / ((pr.wzrost / 100) ** 2);
  if (pr.cel === 'redukcja' && bmi < 18.5 && t.proc < cel.min) return { stan: 'ok', t, cel, uwaga: 'Przy niskim BMI nie proponuję dalszego obniżania kalorii.' };
  if (t.proc >= cel.min && t.proc <= cel.max) return { stan: 'ok', t, cel };
  if (kor.odloz && kor.odloz > isoDzis()) return { stan: 'odlozone', t, cel };
  if (kor.od && (new Date(isoDzis()) - new Date(kor.od)) / 864e5 < 14) return { stan: 'czekaj', t, cel };
  let delta = Math.round(((cel.cel - t.proc) / 100 * t.masa * 7700 / 7) / 10) * 10;
  delta = Math.max(-150, Math.min(150, delta));
  const cc = cele()[p], bmr = zapotrzebowanie(pr).bmr, podloga = Math.max(pr.plec === 'm' ? 1500 : 1200, Math.round(bmr / 10) * 10);
  if (cc.kcal + delta < podloga) delta = podloga - cc.kcal;
  if (Math.abs(kor.kcal + delta) > 400) delta = Math.sign(delta) * 400 - kor.kcal;
  if (Math.abs(delta) < 40) return { stan: 'granica', t, cel };
  return { stan: 'propozycja', t, cel, delta };
}
function zastosujKorekte(p, delta, auto) {
  const kor = korekta[p]; kor.kcal += delta; kor.od = isoDzis(); kor.odloz = null; kor.hist = (kor.hist || []).concat([{ d: isoDzis(), delta }]).slice(-12);
  LS.set('korekta', korekta); Z([[['korekta', p], kor]]);
  rysuj(); pokazToast(`${auto ? 'Automatyczna korekta' : 'Zastosowano'}: ${ETY[p]} ${delta > 0 ? '+' : ''}${delta} kcal dziennie. Plan przeliczony.`);
}
function kartaAdaptacyjna(p) {
  const pr = propozycjaKorekty(p), kor = korekta[p], t = pr.t, z1 = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2).replace('.', ',');
  let tr = '';
  if (pr.stan === 'dane') tr = `<p class="mute">Zbieram dane. Potrzebuję co najmniej 3 pomiarów z ostatnich 4 tygodni rozłożonych na min. 10 dni (masz ${t ? t.n : 0}${t && t.dni ? ', rozpiętość ' + t.dni + ' dni' : ''}).${kor.od ? ' Po ostatniej korekcie liczę dopiero od 5 dni później.' : ''}</p>`;
  else if (pr.stan === 'wlasne') tr = `<p class="mute">Masz ustawiony własny cel kalorii, więc nie proponuję korekt. Usuń go w Ustawieniach, żeby włączyć adaptację.</p>`;
  else if (pr.stan === 'stare') tr = `<p class="mute">Ostatni pomiar jest sprzed ponad 10 dni. Zważ się, a ocenię trend.</p>`;
  else if (pr.stan === 'brak') tr = '';
  else {
    tr = `<div class="adapt-liczby"><div><small>Tempo wagi</small><b>${z1(t.tydz)} kg/tydz.</b><small>${z1(t.proc)}% masy ciała</small></div><div><small>Cel diety</small><b>${z1(pr.cel.min)}…${z1(pr.cel.max)}%</b><small>na tydzień</small></div></div>`;
    if (pr.stan === 'ok') tr += `<p class="adapt-ok">Tempo mieści się w celu. Nic nie zmieniam.${pr.uwaga ? ' ' + esc(pr.uwaga) : ''}</p>`;
    else if (pr.stan === 'odlozone') tr += `<p class="mute">Korekta odłożona do ${new Date(kor.odloz + 'T12:00:00').toLocaleDateString('pl-PL')}.</p>`;
    else if (pr.stan === 'czekaj') tr += `<p class="mute">Ostatnia korekta była niedawno. Dam znać po 14 dniach, gdy waga zdąży zareagować.</p>`;
    else if (pr.stan === 'granica') tr += `<p class="mute">Tempo odbiega od celu, ale korekta byłaby poniżej bezpiecznej granicy lub zbyt mała, żeby ją proponować.</p>`;
    else tr += `<div class="adapt-prop"><b>Proponuję ${pr.delta > 0 ? '+' : pr.delta < 0 ? '−' : ''}${Math.abs(pr.delta)} kcal dziennie</b><p class="mute" style="margin:4px 0 10px">${(() => { const niz = ` niż zakłada cel „${esc(CEL[profil[p].cel] ? CEL[profil[p].cel][0] : profil[p].cel)}”.`; return pr.cel.cel < 0 ? (t.proc > 0.05 ? 'Waga rośnie, a cel to redukcja.' : (t.proc > pr.cel.max ? 'Waga spada wolniej' : 'Waga spada szybciej') + niz) : pr.cel.cel > 0 ? (t.proc < pr.cel.min ? 'Waga rośnie wolniej' : 'Waga rośnie szybciej') + niz : (t.proc > pr.cel.max ? 'Waga rośnie' : 'Waga spada') + ', a cel to utrzymanie.'; })()} Zakładam, że jecie według planu.</p><div class="rzad"><button class="btn glowny" data-kor-zastosuj="${p}:${pr.delta}">Zastosuj</button><button class="btn" data-kor-odloz="${p}">Nie teraz</button></div></div>`;
  }
  return `<div class="karta adapt"><h3 style="margin:0 0 8px">Adaptacyjne kalorie · ${ETY[p]}</h3>${tr}
    ${kor.kcal ? `<p class="mute" style="margin-top:10px">Aktywna korekta: <b>${kor.kcal > 0 ? '+' : ''}${kor.kcal} kcal</b> dziennie${kor.od ? ' (od ' + new Date(kor.od + 'T12:00:00').toLocaleDateString('pl-PL') + ')' : ''}. <button class="btn maly" data-kor-reset="${p}">Wyzeruj</button></p>` : ''}
    <label class="adapt-auto"><input type="checkbox" data-kor-auto="${p}" ${kor.auto ? 'checked' : ''}><span>Stosuj korekty automatycznie po zapisaniu wagi</span></label>
    <p class="mute" style="margin:8px 0 0">To szacunek, nie zalecenie medyczne. Zmiany są małe (maks. 150 kcal na raz, 400 łącznie) i nigdy poniżej bezpiecznej granicy. Przy chorobach, ciąży lub zaburzeniach odżywiania skonsultuj dietę ze specjalistą.</p></div>`;
}
function tempoWagi(p) {
  const e = Object.entries(waga[p] || {}).sort();
  if (e.length < 2) return null;
  const ms = d => new Date(d + 'T12:00:00').getTime(), lim = ms(e[e.length - 1][0]) - 28 * 864e5, okno = e.filter(([d]) => ms(d) >= lim);
  if (okno.length < 2) return null;
  const dni = (ms(okno[okno.length - 1][0]) - ms(okno[0][0])) / 864e5;
  return dni < 6 ? null : (okno[okno.length - 1][1] - okno[0][1]) / dni * 7;
}
function opisTempa(cel, t) {
  const z = t.toFixed(2).replace('.', ',').replace('-', '−');
  const o = cel === 'redukcja' ? (t > 0.1 ? 'waga rośnie mimo redukcji — oceniaj po 3–4 tygodniach' : t > -0.1 ? 'waga prawie stoi — wahania wody są normalne, oceniaj po 3–4 tygodniach' : t < -1 ? 'spada szybciej niż zalecane (ok. 0,25–0,75 kg/tydz.) — rozważ jeść trochę więcej' : 'tempo w normie')
    : cel === 'masa' ? (t < 0.05 ? 'waga nie rośnie — rozważ więcej kcal' : t > 0.5 ? 'rośnie szybko — część może być tłuszczem' : 'tempo w normie')
      : (Math.abs(t) < 0.3 ? 'waga stabilna' : 'waga się zmienia mimo celu „utrzymanie”');
  return `tempo ${t > 0 ? '+' : ''}${z} kg/tydz. — ${o}`;
}
let wagaSwiezy = null;   // data właśnie zapisanego pomiaru: podświetla kafelek i wiersz historii (animacja raz)
function widokWaga() {
  const dobry = (cel, zm) => cel === 'redukcja' ? zm < 0 : cel === 'masa' ? zm > 0 : Math.abs(zm) < 1;
  const dane = p => { const e = Object.entries(waga[p] || {}).sort(), ost = e[e.length - 1], zm = ost && e.length > 1 ? ost[1] - e[0][1] : null; const tr = trendWagi(p); return { e, ost, zm, t: tr && !tr.zaMalo ? tr.tydz : tempoWagi(p) }; };   // to samo tempo co w adaptacyjnych kaloriach
  let h = `<h1>Waga</h1>`;
  const wskW = wskazowka('waga', 'Ważcie się raz w tygodniu, rano, na czczo. Jeden pomiar waha się przez wodę, liczy się trend. To szacunek, nie zalecenie medyczne.');
  const brakPom = !OS.some(p => dane(p).e.length);
  h += brakPom ? `<div class="seg waga-kto">${OS.map(p => `<button data-wosoba="${p}" class="${wagaOsoba === p ? 'akt' : ''}">${ETY[p]}</button>`).join('')}</div>` : `<div class="wtile-rzad">` + OS.map(p => { const x = dane(p); return `<button class="wtile ${p} ${wagaOsoba === p ? 'akt' : ''}${wagaSwiezy && wagaOsoba === p ? ' swiezy' : ''}" data-wosoba="${p}"><b>${ETY[p]}</b><span class="duze">${x.ost ? kgTxt(x.ost[1]) + '<em>kg</em>' : '<em class="bez">brak pomiaru</em>'}</span>${iskraWagi(x.e)}<small class="${x.zm == null ? '' : dobry((profil[p] || {}).cel, x.zm) ? 'dobry' : 'zly'}">${x.zm == null ? 'dodaj pomiary' : (x.zm > 0 ? '▲ +' : x.zm < 0 ? '▼ −' : '') + kgTxt(Math.abs(x.zm)) + ' kg od początku'}</small></button>`; }).join('') + (brakPom ? '' : `</div>`);
  const p = wagaOsoba, x = dane(p), e = x.e, ost = x.ost, ms = d => new Date(d + 'T12:00:00').getTime();
  h += `<div class="seg waga-seg">${[['waga', 'Waga'], ['cialo', 'Pomiary ciała']].map(([v, et]) => `<button data-wwidok="${v}" class="${wagaWidok === v ? 'akt' : ''}">${et}</button>`).join('')}</div>`;
  if (wagaWidok === 'cialo') { h += widokCialo(p) + kartaImportHistorii(); $('#view').innerHTML = h; odswiezObw(p); return; }
  let wyk = '';
  if (e.length > 1) wyk += `<div class="karta wykres-karta ${p}"><div class="rzad-nag"><h3 style="margin:0" class="${p}">${ETY[p]} · trend</h3></div>
    <div class="seg mini zakres" style="margin:10px 0 6px">${[[28, '4 tyg.'], [90, '3 mies.'], [365, 'Rok'], [0, 'Wszystko']].map(([v, et]) => `<button data-wzakres="${v}" class="${wagaZakres === v ? 'akt' : ''}">${et}</button>`).join('')}</div>
    ${wykresWagi(e, p)}`;
  if (e.length > 1) {
    const wart = e.map(q => q[1]), min = Math.min(...wart), max = Math.max(...wart);
    wyk += `<div class="wstat"><div><small>Najniższa</small><b>${kgTxt(min)} kg</b></div><div><small>Najwyższa</small><b>${kgTxt(max)} kg</b></div><div><small>Tempo</small><b>${x.t == null ? '—' : (x.t > 0 ? '+' : '') + x.t.toFixed(2).replace('.', ',').replace('-', '−') + ' kg/tydz.'}</b></div></div>`;
  }
  if (x.t !== null) wyk += `<p class="mute" style="margin:10px 0 0">${esc((t => t.charAt(0).toUpperCase() + t.slice(1))(opisTempa((profil[p] || {}).cel, x.t).replace(/^tempo [^—]*— /, '')))}.</p>`;
  if (wyk) wyk += `</div>`;
  const start = ost ? ost[1] : ((profil[p] || {}).waga || 70), dniOd = ost ? Math.round((ms(isoDzis()) - ms(ost[0])) / 864e5) : null;
  const seria = seriaWagi(p), pora = dniOd == null || dniOd >= 7;
  const status = ost ? 'Ostatni pomiar: <b>' + kgTxt(ost[1]) + ' kg</b> · ' + (dniOd <= 0 ? 'dziś' : dniOd === 1 ? 'wczoraj' : dniOd + ' dni temu') : 'Jeszcze bez pomiarów — pierwszy ustawia punkt startowy';
  h += `<div class="karta wpm ${p}"><div class="wpm-nag"><span class="wpm-et">Nowy pomiar</span><span class="wpm-kto">${ETY[p]}</span></div>
    <div class="wpm-status"><span>${status}</span>${pora ? '<em class="wpm-chip czas">Czas na ważenie</em>' : seria >= 2 ? `<em class="wpm-chip seria">Seria ${seria} tyg.</em>` : ''}</div>
    <div class="wpisz"><button class="strz" data-wkstep="${p}:-0.1" aria-label="Mniej o 0,1 kg">−</button><label class="wpisz-pole"><input type="text" inputmode="decimal" id="wk-${p}" value="${kgTxt(start)}" aria-label="Waga w kg" autocomplete="off"><span>kg</span></label><button class="strz" data-wkstep="${p}:0.1" aria-label="Więcej o 0,1 kg">+</button></div>
    <div class="wpm-lnw"><div class="wpm-ln" id="wln-${p}" data-p="${p}" aria-hidden="true"><div class="wpm-ln-in"></div></div><i class="wpm-wsk" aria-hidden="true"></i></div>
    <div class="wpm-delta" id="wdl-${p}" aria-live="polite"></div>
    <div class="wpm-szybkie"><button class="chip-w" data-wkstep="${p}:-0.5">−0,5</button><button class="chip-w" data-wkstep="${p}:-1">−1</button><button class="chip-w" data-wkstep="${p}:1">+1</button><button class="chip-w" data-wkstep="${p}:0.5">+0,5</button></div>
    <div class="seg mini wpm-data" role="group" aria-label="Data pomiaru"><button data-wdata="${p}:0">Dziś</button><button data-wdata="${p}:1">Wczoraj</button><button data-wdata="${p}:x">Inny dzień</button></div>
    <label class="pole wpm-inna" id="wdw-${p}" hidden><span>Data pomiaru</span><input type="date" id="wd-${p}" value="${isoDzis()}" max="${isoDzis()}"></label>
    <button class="btn glowny szeroki wpm-zapisz" data-zapisz-wage="${p}">Zapisz pomiar</button>`;
  const cc = cele()[p]; if (ost && cc) h += `<p class="mute wpm-plan">Plan liczy się z ostatniego pomiaru: cel ${cc.kcal} kcal i ${cc.bMin}–${cc.bMax} g białka dziennie. Po zapisaniu nowej wagi gramatury dań dopasują się same.</p>`;
  h += `</div>` + wyk;   // najpierw wpis, potem trend (od dwóch pomiarów)
  { const prop = propozycjaKorekty(p).stan === 'propozycja', k = 'adapt'; h += `<details class="wg-zwin" data-zw="${k}" ${zwOtw[k] !== undefined ? (zwOtw[k] ? 'open' : '') : prop ? 'open' : ''}><summary>Adaptacyjne kalorie${prop ? ' <em>jest propozycja</em>' : ''}</summary>${kartaAdaptacyjna(p)}</details>`; }
  if (e.length) {
    const pokaz = e.slice(-10), wv = pokaz.map(q => q[1]), mn = Math.min(...wv), mx = Math.max(...wv), swiezy = wagaSwiezy; wagaSwiezy = null;
    h += `<details class="wg-zwin" data-zw="hist" ${zwOtw.hist ? 'open' : ''}><summary>Historia pomiarów</summary><div class="karta hist ${p}">` + pokaz.slice().reverse().map(([d, v], i) => { const idx = e.length - 1 - i, prev = e[idx - 1], zm = prev ? Math.round((v - prev[1]) * 10) / 10 : null, dn = Math.round((ms(isoDzis()) - ms(d)) / 864e5), kl = zm == null ? '' : dobry((profil[p] || {}).cel, zm) ? 'dobry' : 'zly', sz = mx > mn ? 14 + Math.round(86 * (v - mn) / (mx - mn)) : 60;
      return `<div class="hist-w${swiezy === d ? ' swiezy' : ''}"><div class="hist-l"><span class="hist-d">${new Date(d + 'T12:00:00').toLocaleDateString('pl-PL', { weekday: 'short', day: 'numeric', month: 'short' })}</span><small>${dn <= 0 ? 'dziś' : dn === 1 ? 'wczoraj' : dn < 14 ? dn + ' dni temu' : Math.round(dn / 7) + ' tyg. temu'}</small></div><div class="hist-m"><b>${kgTxt(v)} kg</b><i class="hist-pasek"><u style="width:${sz}%"></u></i></div><span class="hist-zm ${zm === 0 ? 'rowne' : kl}">${zm == null ? '' : zm === 0 ? '=' : (zm > 0 ? '▲ ' : '▼ ') + kgTxt(Math.abs(zm))}</span><button class="hist-x" data-usun-wage="${p}|${d}" aria-label="Usuń pomiar z ${d}">${IK.x}</button></div>`; }).join('') + `</div></details>`;
  }
  h += kartaImportHistorii() + wskW;
  $('#view').innerHTML = h;
  odswiezWpis(p);
}
// ---------- pomiary ciała ----------
// Obwody w cm. Pozycje i kształt opasek na sylwetce: cx/cy/rx/ry w układzie figury (środek x = 100), strona = po której stronie leży podpis.
const SITY = [
  { k: 'klatka', n: 'Klatka', strona: 'l', ly: 80 },
  { k: 'ramie', n: 'Ramię', strona: 'p', ly: 108 },
  { k: 'talia', n: 'Talia', strona: 'l', ly: 172 },
  { k: 'biodra', n: 'Biodra', strona: 'p', ly: 212 },
  { k: 'udo', n: 'Udo', strona: 'l', ly: 268 },
  { k: 'lydka', n: 'Łydka', strona: 'p', ly: 306 }
];
const cm1 = v => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',');
function seriaObw(p, k) { return Object.keys(obw[p] || {}).sort().filter(dd => obw[p][dd][k] != null).map(dd => [dd, obw[p][dd][k]]); }
function oceniObw(k, cel, zm) {      // czy zmiana obwodu jest po myśli celu (puste = bez oceny)
  if (cel === 'redukcja') return ['talia', 'biodra', 'udo'].includes(k) ? (zm < 0 ? 'dobry' : zm > 0 ? 'zly' : '') : '';
  if (cel === 'masa') return ['ramie', 'klatka', 'udo'].includes(k) ? (zm > 0 ? 'dobry' : zm < 0 ? 'zly' : '') : '';
  return Math.abs(zm) < 1 ? 'dobry' : '';
}
// Gładka krzywa przez punkty (Catmull-Rom → Béziery). Zwraca fragment ścieżki bez początkowego M.
function gladkaKrzywa(pts, zamknieta) {
  const n = pts.length, P = i => zamknieta ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  let dd = '';
  for (let i = 0; i < (zamknieta ? n : n - 1); i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), e = P(i + 2);
    dd += ` C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)},${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)},${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`;
  }
  return dd;
}
// Kształt sylwetki: ona ma węższe ramiona i talię, szersze biodra; on szersze ramiona i klatkę.
const SYLWETKA = {
  ona: { sh: 36, klatka: 31, talia: 24, biodra: 37, udoZ: 33, udoW: 8, ramie: 5.5 },
  on: { sh: 44, klatka: 35, talia: 30, biodra: 34, udoZ: 32, udoW: 8, ramie: 7 }
};
function geometriaCiala(p) {
  const g = SYLWETKA[p] || SYLWETKA.on, X = 100;
  return {
    klatka: { cx: X, cy: 108, rx: g.klatka + 2.5, ry: 6.5, rot: 0 },
    ramie: { cx: X + g.sh + 3, cy: 124, rx: g.ramie + 2, ry: 3.4, rot: -6 },
    talia: { cx: X, cy: 152, rx: g.talia + 2.5, ry: 5.5, rot: 0 },
    biodra: { cx: X, cy: 202, rx: g.biodra + 3, ry: 6.5, rot: 0 },
    udo: { cx: X - (g.udoZ + g.udoW) / 2, cy: 258, rx: (g.udoZ - g.udoW) / 2 + 2.5, ry: 4.2, rot: 0 },
    lydka: { cx: X + (g.udoZ + g.udoW - 4) / 2, cy: 312, rx: (g.udoZ - g.udoW - 10) / 2 + 2.5, ry: 3.6, rot: 0 }
  };
}
function konturCiala(p, mn = {}) {
  const g0 = SYLWETKA[p] || SYLWETKA.on, X = 100, kobieta = p === 'ona', m = k => mn[k] || 1;
  const g = Object.assign({}, g0, { sh: g0.sh * (1 + (m('klatka') - 1) * 0.6), klatka: g0.klatka * m('klatka'), talia: g0.talia * m('talia'), biodra: g0.biodra * m('biodra'), udoZ: g0.udoW + (g0.udoZ - g0.udoW) * m('udo') });
  const sh = g.sh, wy = (dx, y) => [X + dx, y], lc = (g.udoZ + g.udoW) / 2, cf = dx => lc + (dx - lc) * m('lydka'), ar = (m('ramie') - 1) * 6;
  // prawa strona od szyi w dół (zewnętrzna linia tułowia i nogi)
  const zew = [wy(9, 46), wy(10, 67), wy(sh * 0.62, 73), wy(sh, 82), wy(sh - 4, 100), wy(g.klatka, 112), wy(g.talia + 3, 134), wy(g.talia, 152), wy(g.biodra - 3, 178), wy(g.biodra, 204), wy(g.udoZ + 1, 240), wy(g.udoZ - 1, 270), wy(cf(g.udoZ - 5), 298), wy(cf(g.udoZ - 7), 324), wy(cf(g.udoZ - 17), 350)];
  const stopaZ = wy(g.udoZ - 12, 368), stopaW = wy(g.udoW - 1, 368);
  const wew = [wy(cf(g.udoW + 1), 350), wy(cf(g.udoW + 3), 324), wy(cf(g.udoW + 3), 298), wy(g.udoW + 1, 262), wy(g.udoW - 2, 238), wy(4, 226)];
  const lu = ([x, y]) => [2 * X - x, y];
  const zewL = zew.map(lu).reverse(), wewL = wew.map(lu).reverse(), stopaZL = lu(stopaZ), stopaWL = lu(stopaW);
  let dd = `M${zew[0][0]},${zew[0][1]}` + gladkaKrzywa(zew) + ` L${stopaZ[0]},${stopaZ[1]} Q${(stopaZ[0] + stopaW[0]) / 2},${stopaZ[1] + 4} ${stopaW[0]},${stopaW[1]}`;
  dd += ` L${wew[0][0]},${wew[0][1]}` + gladkaKrzywa(wew) + ` Q${X},${216} ${wewL[0][0]},${wewL[0][1]}` + gladkaKrzywa(wewL);
  dd += ` L${stopaWL[0]},${stopaWL[1]} Q${(stopaZL[0] + stopaWL[0]) / 2},${stopaZL[1] + 4} ${stopaZL[0]},${stopaZL[1]} L${zewL[0][0]},${zewL[0][1]}` + gladkaKrzywa(zewL) + ' Z';
  // ręka (prawa i lustrzana lewa): zamknięta gładka linia
  const r = [wy(sh - 1, 84), wy(sh + 6 + ar, 98), wy(sh + 10 + ar, 126), wy(sh + 13 + ar, 156), wy(sh + 17 + ar * 0.6, 190), wy(sh + 19, 214), wy(sh + 13, 218), wy(sh + 8 - ar * 0.6, 196), wy(sh + 3 - ar, 160), wy(sh - 2 - ar, 128), wy(sh - 5 - ar * 0.5, 104)];
  const reka = 'M' + r[0][0] + ',' + r[0][1] + gladkaKrzywa(r, true) + ' Z', rekaL = 'M' + lu(r[0])[0] + ',' + lu(r[0])[1] + gladkaKrzywa(r.map(lu), true) + ' Z';
  const wlosy = kobieta ? 'M82,30 C80,6 120,6 118,30 C121,48 122,66 115,80 C110,72 108,56 108,48 L92,48 C92,56 90,72 85,80 C78,66 79,48 82,30 Z' : 'M83,29 C83,9 117,9 117,29 C113,20 105,17 100,17 C95,17 87,20 83,29 Z';
  return { tulow: dd, reka, rekaL, wlosy };
}
const KLAMP = v => Math.max(0.78, Math.min(1.4, v));
function duchCiala(p) {   // { mn, dKg, dCm, od } albo null, gdy nie ma z czym porównać
  const w = Object.entries(waga[p] || {}).sort(), wFirst = w[0], wLast = w[w.length - 1], rw = w.length > 1 ? KLAMP(Math.pow(wFirst[1] / wLast[1], 0.55)) : null;
  const mn = {}; let dCm = 0, ile = 0, od = w.length > 1 ? wFirst[0] : null;
  for (const si of SITY) {
    const sr = seriaObw(p, si.k);
    if (sr.length > 1) { mn[si.k] = KLAMP(sr[0][1] / sr[sr.length - 1][1]); dCm += sr[sr.length - 1][1] - sr[0][1]; ile++; if (!od || sr[0][0] < od) od = sr[0][0]; }
    else if (rw) mn[si.k] = rw;
  }
  if (!Object.keys(mn).length) return null;
  return { mn, dKg: w.length > 1 ? wLast[1] - wFirst[1] : null, dCm: ile ? dCm : null, od, ruszyla: Object.values(mn).some(v => Math.abs(v - 1) > 0.012) };
}
// Awatar jako cień: jedna gładka sylwetka bez twarzy i ubrania, w kolorze osoby (currentColor). Głębia ze szklistego wypełnienia, jasny obrys i miękka poświata
// na zewnątrz i od środka (przy krawędziach). Obrys rysuję pod wypełnieniem, więc na łączeniach głowy, włosów i ramion nie ma szwów.
function cienCialo(p, k, id) {
  const kob = p === 'ona';
  const glowa = kob
    ? `<ellipse cx="100" cy="33" rx="15.5" ry="19.5"/><path d="M84,33 C82,10 118,10 116,33 C113,24 107,18.5 100,18 C93,18.5 87,24 84,33 Z"/><path d="M111,21 C134,22 146,50 139,84 C136,98 132,106 128,116 C126,96 128,74 123,58 C120,46 115,33 111,21 Z"/>`
    : `<ellipse cx="100" cy="33" rx="15.5" ry="19.5"/><path d="M84,34 C82,12 118,12 116,34 C114,26 108,21 100,20.5 C92,21 86,26 84,34 Z"/>`;
  const wszystko = `${glowa}<path d="${k.tulow}"/><path d="${k.reka}"/><path d="${k.rekaL}"/>`;
  const jasnosc = (x, y, rx, ry, o) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#cn-hl-${id})" opacity="${o}"/>`;
  return `<defs>
    <linearGradient id="cn-fill-${id}" gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="376"><stop offset="0" stop-color="#26332e" style="stop-color:color-mix(in srgb, currentColor 30%, #0d1512)"/><stop offset=".5" stop-color="#1a2420" style="stop-color:color-mix(in srgb, currentColor 14%, #0a100d)"/><stop offset="1" stop-color="#101814" style="stop-color:color-mix(in srgb, currentColor 7%, #060a08)"/></linearGradient>
    <linearGradient id="cn-rim-${id}" gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="376"><stop offset="0" stop-color="currentColor" stop-opacity="1"/><stop offset=".55" stop-color="currentColor" stop-opacity=".78"/><stop offset="1" stop-color="currentColor" stop-opacity=".42"/></linearGradient>
    <linearGradient id="cn-swiatlo-${id}" gradientUnits="userSpaceOnUse" x1="50" y1="0" x2="150" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <radialGradient id="cn-hl-${id}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <filter id="cn-bl-${id}" x="-40%" y="-20%" width="180%" height="140%"><feGaussianBlur stdDeviation="8"/></filter>
    <filter id="cn-bl2-${id}" x="-20%" y="-10%" width="140%" height="120%"><feGaussianBlur stdDeviation="3.6"/></filter>
    <clipPath id="cn-cl-${id}" clipPathUnits="userSpaceOnUse">${wszystko}</clipPath>
  </defs>
  <g class="cn-poswiata" fill="currentColor" stroke="currentColor" stroke-width="4" stroke-linejoin="round" opacity=".42" filter="url(#cn-bl-${id})">${wszystko}</g>
  <g class="cn-obrys" fill="none" stroke="url(#cn-rim-${id})" stroke-width="2.6" stroke-linejoin="round">${wszystko}</g>
  <g class="cn-wyp" fill="url(#cn-fill-${id})" stroke="none">${wszystko}</g>
  <g clip-path="url(#cn-cl-${id})">
    <g fill="none" stroke="currentColor" stroke-opacity=".5" stroke-width="8" stroke-linejoin="round" filter="url(#cn-bl2-${id})">${wszystko}</g>
    <g fill="none" stroke="url(#cn-swiatlo-${id})" stroke-width="1.4" stroke-linejoin="round">${wszystko}</g>
    <rect x="30" y="0" width="140" height="380" fill="url(#sh-${id})" opacity=".55"/>
    ${jasnosc(kob ? 90 : 86, kob ? 106 : 104, kob ? 16 : 20, 30, .9)}${jasnosc(86, 255, 9, 38, .7)}${jasnosc(94, 30, 6, 10, .8)}
  </g>`;
}
function figuraCialo(p, anim) {
  const id = p;
  const cel = (profil[p] || {}).cel, W = 340, H = 380, DX = 70, geo = geometriaCiala(p), k = konturCiala(p), duch = duchCiala(p), kd = duch && duch.ruszyla ? konturCiala(p, duch.mn) : null;
  const ser = Object.fromEntries(SITY.map(si => [si.k, seriaObw(p, si.k)]));
  const pol = q => Math.round(Math.PI * Math.sqrt((q.rx * q.rx + q.ry * q.ry) / 2));
  const pasy = SITY.map((si, i) => {
    const q = geo[si.k], sel = cialoSito === si.k, ma = ser[si.k].length > 0, bx = DX + q.cx + (si.strona === 'l' ? -q.rx : q.rx), by = q.cy + (si.strona === 'l' ? q.rot : -q.rot) * 0.12, ax = si.strona === 'l' ? 96 : W - 96, cx = DX + q.cx;
    const tyl = `M${(cx - q.rx).toFixed(1)},${q.cy} A${q.rx},${q.ry} 0 0 1 ${(cx + q.rx).toFixed(1)},${q.cy}`, przod = `M${(cx - q.rx).toFixed(1)},${q.cy} A${q.rx},${q.ry} 0 0 0 ${(cx + q.rx).toFixed(1)},${q.cy}`;
    return `<g class="sito ${sel ? 'sel' : ''} ${ma ? 'ma' : ''}" style="--i:${i};--len:${pol(q)}">
      <line class="lacz" x1="${ax}" y1="${si.ly}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}"/>
      <g transform="rotate(${q.rot} ${cx} ${q.cy})"><path class="pas-tyl" d="${tyl}"/><path class="pas-przod" d="${przod}"/></g>
      <circle class="halo" cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="7"/><circle class="kropka" cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="3.4"/></g>`;
  }).join('');
  const et = SITY.map(si => {
    const sr = ser[si.k], ost = sr[sr.length - 1], zm = sr.length > 1 ? ost[1] - sr[0][1] : null, ocena = zm == null ? '' : oceniObw(si.k, cel, zm);
    return `<button class="sito-et ${si.strona === 'l' ? 'lewo' : 'prawo'} ${cialoSito === si.k ? 'akt' : ''}" style="top:${(si.ly / H * 100).toFixed(2)}%;--i:${SITY.indexOf(si)}" data-sito="${si.k}" aria-label="${si.n}: ${ost ? kgTxt(ost[1]) + ' cm' : 'brak pomiaru'}"><small>${si.n}</small><b>${ost ? cm1(ost[1]) : '—'}<i>${ost ? ' cm' : ''}</i></b><span class="${ocena}">${zm == null ? (ost ? '' : 'dodaj') : zm === 0 ? '=' : (zm > 0 ? '▲ +' : '▼ ') + cm1(Math.abs(zm))}</span></button>`;
  }).join('');
  return `<div class="cialo-scena ${p} ${anim ? 'anim' : ''}">
    <svg class="cialo-svg" viewBox="0 0 ${W} ${H}" aria-hidden="true">
      <defs>
        <linearGradient id="cg-${p}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".38"/><stop offset=".55" stop-color="currentColor" stop-opacity=".2"/><stop offset="1" stop-color="currentColor" stop-opacity=".1"/></linearGradient>
        <radialGradient id="cs-${p}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient>
        <linearGradient id="sk-${p}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset=".5" stop-color="currentColor" stop-opacity=".9"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>
        <linearGradient id="sh-${p}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/><stop offset=".62" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient>
        <clipPath id="cl-${p}" clipPathUnits="userSpaceOnUse"><path d="${k.reka}"/><path d="${k.rekaL}"/><path d="${k.tulow}"/><ellipse cx="100" cy="34" rx="17" ry="21"/></clipPath>
      </defs>
      <ellipse class="podloga" cx="${DX + 100}" cy="372" rx="62" ry="7" fill="url(#cs-${p})"/>
      <g transform="translate(${DX},0)">${kd ? `<g class="duch"><path d="${kd.reka}"/><path d="${kd.rekaL}"/><path d="${kd.tulow}"/></g>` : ''}<g class="oddech"><g class="syl">
        ${cienCialo(p, k, id)}
      </g></g></g>
      ${pasy}
      <rect class="skan" x="${DX + 20}" y="0" width="120" height="3" fill="url(#sk-${p})"/>
    </svg>${et}</div>`;
}
function kartaTrendObw(p) {
  const si = SITY.find(q => q.k === cialoSito) || SITY[0], sr = seriaObw(p, si.k);
  let h = `<div id="cialo-trend" class="karta wykres-karta ${p}"><div class="rzad-nag"><h3 style="margin:0" class="${p}">${si.n} · trend</h3></div>${wykresWagi(sr, p, 'Wykres obwodu: ' + si.n, 'cm')}`;
  if (sr.length > 1) { const wart = sr.map(q => q[1]); h += `<div class="wstat"><div><small>Najmniej</small><b>${cm1(Math.min(...wart))} cm</b></div><div><small>Najwięcej</small><b>${cm1(Math.max(...wart))} cm</b></div><div><small>Zmiana</small><b>${(zm => (zm > 0 ? '+' : '') + cm1(zm) + ' cm')(sr[sr.length - 1][1] - sr[0][1])}</b></div></div>`; }
  return h + `</div>`;
}
function widokCialo(p) {
  const anim = cialoNowy; cialoNowy = false;
  const si = SITY.find(q => q.k === cialoSito) || SITY[0], sr = seriaObw(p, si.k), daty = Object.keys(obw[p] || {}).sort();
  let h = `<div class="karta cialo-karta ${p}"><div class="rzad-nag"><h3 style="margin:0" class="${p}">${ETY[p]} · sylwetka</h3></div>
    <p class="mute" style="margin:4px 0 0">Dotknij obwodu, żeby zobaczyć jego trend. Mierz miarką krawiecką, rano, w tym samym miejscu.</p>
    ${figuraCialo(p, anim)}${(() => { const du = duchCiala(p); if (!du) return ''; const f = x => new Date(x + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' }); const z = v => (v > 0 ? '+' : v < 0 ? '−' : '') + cm1(Math.abs(v));
      return `<div class="duch-leg"><span><i class="duch-pkt teraz"></i>Teraz</span><span><i class="duch-pkt"></i>Start${du.od ? ' · ' + f(du.od) : ''}</span></div>${du.dKg != null || du.dCm != null ? `<div class="wstat duch-stat">${du.dKg != null ? `<div><small>Waga od startu</small><b>${z(du.dKg)} kg</b></div>` : ''}${du.dCm != null ? `<div><small>Obwody razem</small><b>${z(du.dCm)} cm</b></div>` : ''}</div>` : ''}`; })()}</div>`;
  h += kartaTrendObw(p);
  h += `<div class="karta wpm ${p}"><div class="wpm-nag"><span class="wpm-et">Nowy pomiar ciała</span><span class="wpm-kto">${ETY[p]}</span></div>
    <p class="mute wpm-opis">Wpisz tylko zmierzone obwody w centymetrach. Reszta zostaje bez zmian.</p>
    <div class="ob-kafle">${SITY.map(q => { const o = seriaObw(p, q.k), ost = o[o.length - 1]; return `<label class="ob-kafel" data-k="${q.k}"><span class="ob-n">${q.n}</span><span class="ob-pole"><input type="text" inputmode="decimal" id="ob-${p}-${q.k}" placeholder="${ost ? cm1(ost[1]) : '—'}" autocomplete="off" aria-label="${q.n} w cm"><em>cm</em></span><small class="ob-dl" id="obd-${p}-${q.k}">${ost ? 'ostatnio ' + cm1(ost[1]) : 'brak pomiaru'}</small></label>`; }).join('')}</div>
    <div class="seg mini wpm-data" role="group" aria-label="Data pomiaru"><button data-obdata="${p}:0">Dziś</button><button data-obdata="${p}:1">Wczoraj</button><button data-obdata="${p}:x">Inny dzień</button></div>
    <label class="pole wpm-inna" id="obw-${p}" hidden><span>Data pomiaru</span><input type="date" id="ob-d-${p}" value="${isoDzis()}" max="${isoDzis()}"></label>
    <button class="btn glowny szeroki wpm-zapisz" data-zapisz-obw="${p}">Zapisz pomiary</button></div>`;
  if (daty.length) h += `<h2>Historia pomiarów</h2><div class="karta hist ${p}">` + daty.slice(-8).reverse().map(dd => { const dn = Math.round((new Date(isoDzis() + 'T12:00:00') - new Date(dd + 'T12:00:00')) / 864e5); return `<div class="hist-w ob-w"><div class="hist-l"><span class="hist-d">${new Date(dd + 'T12:00:00').toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })}</span><small>${dn <= 0 ? 'dziś' : dn === 1 ? 'wczoraj' : dn < 14 ? dn + ' dni temu' : Math.round(dn / 7) + ' tyg. temu'}</small></div><div class="ob-wart">${SITY.filter(q => obw[p][dd][q.k] != null).map(q => `<span class="ob-chip">${q.n} <b>${cm1(obw[p][dd][q.k])}</b></span>`).join('')}</div><button class="hist-x" data-usun-obw="${p}|${dd}" aria-label="Usuń pomiar z ${dd}">${IK.x}</button></div>`; }).join('') + `</div>`;
  return h;
}
// Formularz obwodów: podgląd zmiany przy każdym polu, przyciski daty i podpis przycisku zapisu.
function odswiezObw(p) {
  const di = $('#ob-d-' + p); if (!di) return;
  const d = di.value || isoDzis(), cel = (profil[p] || {}).cel; let n = 0;
  for (const q of SITY) {
    const inp = $(`#ob-${p}-${q.k}`), dl = $(`#obd-${p}-${q.k}`); if (!inp || !dl) continue;
    const kafel = inp.closest('.ob-kafel'), raw = String(inp.value).trim(), v = parseFloat(raw.replace(',', '.')), ok = v >= 10 && v <= 250;
    const prev = seriaObw(p, q.k).filter(([k]) => k < d).pop();
    kafel.classList.toggle('wypelnione', !!raw); kafel.classList.toggle('zle', !!raw && !ok);
    let tx = prev ? 'ostatnio ' + cm1(prev[1]) : 'brak pomiaru', kl = '';
    if (raw && !ok) tx = 'wpisz obwód w cm';
    else if (raw && prev) { const zm = Math.round((v - prev[1]) * 10) / 10; kl = oceniObw(q.k, cel, zm); tx = zm === 0 ? 'bez zmian' : (zm > 0 ? '▲ +' : '▼ −') + cm1(Math.abs(zm)) + ' cm'; }
    else if (raw) tx = 'pierwszy pomiar';
    if (ok) n++;
    dl.textContent = tx; dl.className = 'ob-dl ' + kl;
  }
  const bt = document.querySelector(`[data-zapisz-obw="${p}"]`); if (bt) bt.textContent = n ? `Zapisz ${n} ${n === 1 ? 'pomiar' : n < 5 ? 'pomiary' : 'pomiarów'}` : 'Zapisz pomiary';
  const dzis = isoDzis(), wcz = dodajDni(dzis, -1), w = $('#obw-' + p);
  document.querySelectorAll(`[data-obdata^="${p}:"]`).forEach(b => b.classList.toggle('akt', b.dataset.obdata === p + ':' + (!w.hidden || (d !== dzis && d !== wcz) ? 'x' : d === dzis ? '0' : '1')));
  if (d !== dzis && d !== wcz) w.hidden = false;
}
function zapiszObw(p) {
  const d = ($('#ob-d-' + p) || {}).value || isoDzis(), nowe = {};
  if (d > isoDzis()) { pokazToast('Data nie może być z przyszłości.'); return; }
  for (const si of SITY) { const raw = String((($('#ob-' + p + '-' + si.k)) || {}).value || '').trim(); if (!raw) continue; const v = parseFloat(raw.replace(',', '.')); if (!(v >= 10 && v <= 250)) { pokazToast(`${si.n}: wpisz obwód w centymetrach, np. 78,5.`); return; } nowe[si.k] = Math.round(v * 10) / 10; }
  if (!Object.keys(nowe).length) { pokazToast('Wpisz przynajmniej jeden obwód w cm.'); return; }
  obw[p] = obw[p] || {}; obw[p][d] = Object.assign(obw[p][d] || {}, nowe);
  LS.set('obw', obw); Z(Object.entries(nowe).map(([k, v]) => [['obw', p, d, k], v]));
  const k0 = Object.keys(nowe)[0]; if (Object.keys(nowe).length === 1) cialoSito = k0;
  cialoNowy = true; rysuj(); pokazToast('Zapisano pomiary ciała');
}
// ---------- wklejanie poprzednich pomiarów ----------
// Tekst z kolumnami (CSV z arkusza): data, osoba (ona/on), waga w kg oraz opcjonalnie obwody w cm. Pierwszy wiersz może być nagłówkiem (data, osoba, waga_kg, klatka, talia, biodra, ramie, udo).
function parsujHistorie(tekst) {
  const wiersze = String(tekst || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean), out = { waga: [], obw: [], pominiete: 0 };
  if (!wiersze.length) return out;
  const sep = /;/.test(wiersze[0]) ? ';' : /\t/.test(wiersze[0]) ? '\t' : ',';   // średnik (polski Excel, przecinek dziesiętny), tabulator albo przecinek wg pierwszego wiersza
  const dziel = l => l.split(sep).map(x => x.replace(/^"|"$/g, '').trim());
  const norm = x => znorm(x).replace(/[^a-z0-9]/g, '');
  let kol = { data: 0, osoba: 2, waga: 3 }, start = 0;
  const pierwszy = dziel(wiersze[0]);
  if (pierwszy.some(x => /^(data|date)$/.test(norm(x)))) {   // nagłówek: szukam kolumn po nazwach
    kol = {}; pierwszy.forEach((x, i) => { const n = norm(x).replace(/cm$/, '').replace(/^biceps$/, 'ramie'); if (/^(data|date)$/.test(n)) kol.data = i; else if (/^(osoba|kto)$/.test(n)) kol.osoba = i; else if (/^(wagakg|waga|kg)$/.test(n)) kol.waga = i; else if (/^(klatka|talia|biodra|ramie|udo|lydka)$/.test(n)) kol[n] = i; });
    start = 1;
    if (kol.data == null || kol.osoba == null) return out;
  } else kol = { data: 0, osoba: 1, waga: 2 };   // bez nagłówka: data, osoba, waga
  const liczba = x => { const v = parseFloat(String(x == null ? '' : x).replace(',', '.')); return isFinite(v) ? v : null; };
  const data = x => { const m = String(x || '').match(/^(\d{4})-(\d{2})-(\d{2})$/) || (() => { const q = String(x || '').match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/); return q ? [0, q[3], q[2].padStart(2, '0'), q[1].padStart(2, '0')] : null; })(); if (!m) return null; const iso = `${m[1]}-${m[2]}-${m[3]}`; return isNaN(new Date(iso + 'T12:00:00')) || iso > isoDzis() ? null : iso; };
  for (const l of wiersze.slice(start)) {
    const c = dziel(l), dd = data(c[kol.data]), os = (n => /^ona/.test(n) ? 'ona' : /^on/.test(n) ? 'on' : '')(norm(c[kol.osoba]));
    if (!dd || !['ona', 'on'].includes(os)) { out.pominiete++; continue; }
    const w = kol.waga != null ? liczba(c[kol.waga]) : null;
    let dodano = false;
    if (w != null && w >= 25 && w <= 300) { out.waga.push([os, dd, Math.round(w * 10) / 10]); dodano = true; }
    for (const k of ['klatka', 'talia', 'biodra', 'ramie', 'udo', 'lydka']) { if (kol[k] == null) continue; const v = liczba(c[kol[k]]); if (v != null && v >= 10 && v <= 250) { out.obw.push([os, dd, k, Math.round(v * 10) / 10]); dodano = true; } }
    if (!dodano) out.pominiete++;
  }
  return out;
}
function importujHistorie(tekst) {
  const h = parsujHistorie(tekst);
  if (!h.waga.length && !h.obw.length) { pokazToast('Nie rozpoznałem pomiarów. Potrzebuję kolumn: data, osoba (ona/on), waga.'); return; }
  const zm = [];
  for (const [os, dd, w] of h.waga) { waga[os] = waga[os] || {}; waga[os][dd] = w; zm.push([['waga', os, dd], w]); }
  for (const [os, dd, k, v] of h.obw) { obw[os] = obw[os] || {}; obw[os][dd] = obw[os][dd] || {}; obw[os][dd][k] = v; zm.push([['obw', os, dd, k], v]); }
  LS.set('waga', waga); LS.set('obw', obw); if (zm.length) Z(zm);
  rysuj();
  pokazToast(`Dodano ${h.waga.length} ${mn(h.waga.length, 'pomiar wagi', 'pomiary wagi', 'pomiarów wagi')}${h.obw.length ? ` i ${h.obw.length} ${mn(h.obw.length, 'obwód', 'obwody', 'obwodów')}` : ''}${h.pominiete ? `, pominąłem ${h.pominiete}` : ''}`);
}
const kartaImportHistorii = () => `<details class="faq" style="margin-top:14px"><summary>Wklej poprzednie pomiary</summary><div style="padding:6px 0 4px"><p class="mute" style="margin:0 0 8px">Wklej tekst z arkusza (kolumny: data, osoba „ona”/„on”, waga w kg, opcjonalnie klatka, talia, biodra, ramie lub biceps, udo, lydka w cm; nagłówki mogą mieć końcówkę _cm). Istniejące pomiary z tą samą datą zostaną nadpisane.</p><textarea id="imp-tekst" rows="6" placeholder="data,osoba,waga_kg&#10;2026-01-10,ona,65.0&#10;2026-01-10,on,80.0" style="width:100%;box-sizing:border-box"></textarea><button class="btn szeroki" data-import-hist="1" style="margin-top:8px">Dodaj pomiary</button></div></details>`;
// Kafelek wagi: mini wykres ostatnich pomiarów.
function iskraWagi(e) {
  const v = e.slice(-8).map(q => q[1]); if (v.length < 2) return '';
  const mn = Math.min(...v), mx = Math.max(...v), W = 60, H = 22, pt = v.map((y, i) => [2 + i * (W - 4) / (v.length - 1), mx > mn ? H - 3 - (y - mn) / (mx - mn) * (H - 6) : H / 2]);
  return `<svg class="wtile-iskra" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${pt.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ')}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${pt[pt.length - 1][0].toFixed(1)}" cy="${pt[pt.length - 1][1].toFixed(1)}" r="2.6" fill="currentColor"/></svg>`;
}
// Seria: ile tygodni z rzędu (od poniedziałku) ma choć jeden pomiar; bieżący tydzień bez pomiaru nie przerywa serii.
function seriaWagi(p) {
  const pn = d => { const t = new Date(d + 'T12:00:00'); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return t.toISOString().slice(0, 10); };
  const tyg = new Set(Object.keys(waga[p] || {}).map(pn)); let k = pn(isoDzis()), n = 0;
  if (!tyg.has(k)) k = dodajDni(k, -7);
  while (tyg.has(k)) { n++; k = dodajDni(k, -7); }
  return n;
}
// Linijka do przeciągania: skok co 0,1 kg, ±8 kg wokół wartości, w której ją zbudowano.
const LN_W = 10, LN_R = 80;
let _lnOd = false;   // zmiana pochodzi z przeciągania linijki: nie ruszam jej przewijania (inaczej gasłby rozpęd)
function liniaSync(p) {
  if (_lnOd) return;
  const el = $('#wln-' + p), inp = $('#wk-' + p); if (!el || !inp) return;
  const v = parseFloat(String(inp.value).replace(',', '.')); if (!(v >= 25 && v <= 300)) return;
  let base = +el.dataset.base;
  if (!el.dataset.base || Math.abs(v - base) > LN_R / 10 - 0.05) {
    base = Math.round(v * 10) / 10; el.dataset.base = base;
    let t = ''; for (let i = -LN_R; i <= LN_R; i++) { const x = Math.round((base + i / 10) * 10); t += `<b${x % 10 === 0 ? ` class="g" data-l="${x / 10}"` : x % 5 === 0 ? ' class="m"' : ''}></b>`; }
    el.firstElementChild.innerHTML = t;
  }
  const cel = Math.round((v - base) * 10) * LN_W + LN_R * LN_W;
  if (Math.abs(el.scrollLeft - cel) > 1) { el._sync = true; el.scrollLeft = cel; setTimeout(() => { el._sync = false; }, 80); }
}
document.addEventListener('scroll', e => {
  const el = e.target; if (!el || !el.classList || !el.classList.contains('wpm-ln') || el._sync) return;
  const p = el.dataset.p, inp = $('#wk-' + p); if (!inp) return;
  const v = Math.round((+el.dataset.base + (Math.round(el.scrollLeft / LN_W) - LN_R) / 10) * 10) / 10;
  if (!(v >= 25 && v <= 300) || kgTxt(v) === inp.value) return;
  inp.value = kgTxt(v); inp.classList.remove('bump'); void inp.offsetWidth; inp.classList.add('bump'); _lnOd = true; try { odswiezWpis(p); } finally { _lnOd = false; }
}, true);
// Po zapisie: krótki wybuch kropek z przycisku (tylko bez ograniczenia ruchu).
function fajerwerk(el, kolor) {
  if (!el || !el.animate || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < 18; i++) {
    const d = document.createElement('i'), a = Math.random() * Math.PI * 2, dist = 50 + Math.random() * 90, sz = 5 + Math.random() * 6;
    d.style.cssText = `position:fixed;z-index:60;left:${cx - sz / 2}px;top:${cy - sz / 2}px;width:${sz}px;height:${sz}px;border-radius:50%;pointer-events:none;background:${i % 3 ? kolor : 'var(--zielony2)'}`;
    document.body.appendChild(d);
    d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * dist}px,${Math.sin(a) * dist - 30}px) scale(.3)`, opacity: 0 }], { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => d.remove();
  }
}
// Pole „Nowy pomiar”: krok ±, podgląd zmiany względem poprzedniego pomiaru i podpis przycisku.
function krokWagi(spec) {
  const [pp, dl] = spec.split(':'), el = $('#wk-' + pp); if (!el) return;
  const v = parseFloat(String(el.value).replace(',', '.')) || 70;
  el.value = kgTxt(Math.min(300, Math.max(25, Math.round((v + +dl) * 10) / 10)));
  el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  odswiezWpis(pp);
}
function odswiezWpis(p) {
  const inp = $('#wk-' + p), dl = $('#wdl-' + p), bt = document.querySelector(`[data-zapisz-wage="${p}"]`), di = $('#wd-' + p); if (!inp || !dl || !di) return;
  const v = parseFloat(String(inp.value).replace(',', '.')), ok = v >= 25 && v <= 300, d = di.value || isoDzis(), cel = (profil[p] || {}).cel;
  const wczesniej = Object.entries(waga[p] || {}).filter(([k]) => k < d).sort().pop(), jest = (waga[p] || {})[d];
  let tx = '', kl = 'neutral';
  if (!ok) tx = 'Wpisz wagę w kilogramach, np. 62,4';
  else if (!wczesniej) tx = 'Pierwszy pomiar w tym dniu lub wcześniej';
  else { const zm = Math.round((v - wczesniej[1]) * 10) / 10; kl = zm === 0 ? 'neutral' : (cel === 'redukcja' ? zm < 0 : cel === 'masa' ? zm > 0 : Math.abs(zm) < 1) ? 'dobry' : 'zly'; tx = zm === 0 ? 'Bez zmian od poprzedniego pomiaru' : (zm > 0 ? '▲ +' : '▼ −') + kgTxt(Math.abs(zm)) + ' kg od poprzedniego pomiaru'; }
  if (ok && jest != null) tx += ' · zastąpi zapisany pomiar (' + kgTxt(jest) + ' kg)';
  dl.className = 'wpm-delta ' + kl; dl.textContent = tx; liniaSync(p);
  if (bt) bt.textContent = ok ? `Zapisz ${kgTxt(v)} kg` : 'Zapisz pomiar';
  const dzis = isoDzis(), wcz = dodajDni(dzis, -1);
  document.querySelectorAll(`[data-wdata^="${p}:"]`).forEach(b => b.classList.toggle('akt', b.dataset.wdata === p + ':' + (!$('#wdw-' + p).hidden || (d !== dzis && d !== wcz) ? 'x' : d === dzis ? '0' : '1')));
  if (d !== dzis && d !== wcz) $('#wdw-' + p).hidden = false;
}
{   // przytrzymanie „−” / „+” powtarza krok
  let tm = 0, iv = 0, przyt = false;
  const stop = () => { clearTimeout(tm); clearInterval(iv); };
  document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('.strz[data-wkstep]'); if (!b) return; przyt = false; stop(); tm = setTimeout(() => { przyt = true; iv = setInterval(() => krokWagi(b.dataset.wkstep), 80); }, 420); });
  ['pointerup', 'pointercancel', 'pointerleave', 'contextmenu'].forEach(n => document.addEventListener(n, stop, true));
  document.addEventListener('click', e => { if (przyt && e.target.closest && e.target.closest('.strz[data-wkstep]')) { e.stopPropagation(); e.preventDefault(); przyt = false; } }, true);
}
function zapiszWage(p) {
  const v = parseFloat(String(($('#wk-' + p) || {}).value).replace(',', '.')), d = ($('#wd-' + p) || {}).value || isoDzis();
  if (!(v >= 25 && v <= 300)) { pokazToast('Wpisz wagę w kilogramach, np. 62,4.'); return; }
  if (d > isoDzis()) { pokazToast('Data nie może być z przyszłości.'); return; }
  const w = Math.round(v * 10) / 10;
  const przed = cele()[p];
  waga[p] = waga[p] || {}; waga[p][d] = w;
  LS.set('waga', waga); Z([[['waga', p, d], w]]);
  const przyc = document.querySelector(`[data-zapisz-wage="${p}"]`);
  fajerwerk(przyc, getComputedStyle(document.documentElement).getPropertyValue(p === 'ona' ? '--ona' : '--on') || '#2a9a69'); if (navigator.vibrate) try { navigator.vibrate(14); } catch (er) { /* nic */ }
  wagaSwiezy = d; rysuj();
  const po = cele()[p];
  pokazToast(przed && po && przed.kcal !== po.kcal ? `Zapisano ${kgTxt(w)} kg. Plan przeliczony: ${ETY[p]} ${przed.kcal} → ${po.kcal} kcal` : `Zapisano ${kgTxt(w)} kg`);
  if (korekta[p].auto) { const pr = propozycjaKorekty(p); if (pr.stan === 'propozycja') setTimeout(() => zastosujKorekte(p, pr.delta, true), 600); }
}

// ---------- lodówka ----------
// `dokladnie`: cofanie i ręczne akcje, przy których kilka gramów ma zostać (bez progu „resztka = zjedzone”).
function zmienLodowke(p, u, delta, dokladnie, klucz) {
  if (!(lodowka[p] && u in lodowka[p])) p = kanonProd(p);   // istniejący wiersz lodówki zmieniam w nim samym
  { const cu = jednostkaProd(p); if (cu && cu !== u && (u === 'g' || u === 'ml') && (cu === 'g' || cu === 'ml')) { delta = przeliczGml(p, u, cu, delta); u = cu; } }   // ml ↔ g wg gęstości: lodówka liczy w jednostce z przepisów
  delta = Math.round(delta * 1000) / 1000;
  if (!delta) return;
  lodowka[p] = lodowka[p] || {};
  const bylo = sum(Object.values(lodowka[p]), v => v);
  const stary = lodowka[p][u] || 0; let nowy = Math.max(0, Math.round((Math.max(0, stary) + delta) * 1000) / 1000);
  if (!dokladnie && delta < 0 && nowy > 0 && nowy < RESZTKA(u)) nowy = 0;   // po zużyciu zostało kilka gramów: to już zjedzone (nie da się mieć 3 g produktu)   // lodówka nie schodzi poniżej zera, a niedobór nie jest „długiem”: kolejny zakup nie spłaca go z kupionych rzeczy (kupione 200 g śmietany mają dać 200 g, a nie 99 g)
  lodowka[p][u] = nowy;
  LS.set('lodowka', lodowka);
  if (klucz) { if (nowy !== stary) ustawKsiege(klucz, p + '|' + u, (wartosc(klucz)[p + '|' + u] || 0) + nowy - stary); }
  else Z([[['lodowka', p, u], { __inc: Math.round((nowy - stary) * 100) / 100 }]]);   // przyrost (faktyczna zmiana), nie wartość: dwa telefony dodają się do siebie
  poZmianieLod(p, delta, bylo);
}
// Użytkownik podaje, ile ma („mam 500”, pole ilości, „nie mam”): zapisuję wartość, nie przyrost, więc dwa telefony nie zsumują tej samej poprawki.
function ustawLodowke(p, u, v) {
  v = Math.max(0, Math.round(v * 1000) / 1000);
  lodowka[p] = lodowka[p] || {};
  const bylo = sum(Object.values(lodowka[p]), x => x), stary = lodowka[p][u] || 0;
  lodowka[p][u] = v;
  LS.set('lodowka', lodowka);
  wchlonKsiege(p, u); brakUsunProdukt(p);   // „tyle mam” obejmuje wszystko, co dotąd zjedzone i kupione
  Z([[['lodowka', p, u], v]]);
  if (v !== stary) poZmianieLod(p, v - stary, bylo);
}
// Ilość dopisywana z zewnątrz (okno dodawania, skan, „+ opak.”) w innej mierze niż w przepisach: jajka i pomidorki w gramach → sztuki.
const SZT_G = { 'jaja': 55, 'cytryna': 100, 'limonka': 70 };
function naMiarePrzepisu(p, u, q) {
  const cu = jednostkaProd(kanonProd(p)), g = SZT_G[kanonProd(p)] || G_SZT[kanonProd(p)];
  if (g && cu === 'szt.' && u === 'g') return { u: 'szt.', q: Math.round(q / g * 10) / 10 };
  if (g && cu === 'g' && u === 'szt.') return { u: 'g', q: Math.round(q * g) };
  return { u, q };
}
// ---------- księga ruchów ----------
// W chmurze lodowka[produkt][jednostka] to „baza” (tak czyta i pisze ją też starsza wersja aplikacji). Sprawy („zj|…” garnek, „kp|…” zakup, „sh|…” shake) zapisują
// ops.<klucz>.<produkt|jednostka> = ile łącznie zmienić (wartość, nie przyrost). Telefon z siecią „składa” je w transakcji: baza += żądane − już wliczone,
// zapamiętuje w zast.<klucz> = [żądane, wliczone] i usuwa ops. bylo.<klucz> = co było w bazie, zanim powstała księga. Widoczny stan = baza + niezłożone.
const r3 = x => Math.round(x * 1000) / 1000;
const rozbij = pj => { const i = pj.lastIndexOf('|'); return [pj.slice(0, i), pj.slice(i + 1)]; };
function wliczone(o, K, pj) { const z = (o.zast[K] || {})[pj]; if (z) return z; const b = (o.bylo[K] || {})[pj]; return b !== undefined ? [b, b] : [0, 0]; }
const kluczeKsiegi = o => [...new Set([...Object.keys(o.ops), ...Object.keys(o.zast), ...Object.keys(o.bylo)])];
function wartosc(K) {
  const out = {}, o = ksiega;
  for (const pj of new Set([...Object.keys(o.ops[K] || {}), ...Object.keys(o.zast[K] || {}), ...Object.keys(o.bylo[K] || {})])) { const v = (o.ops[K] || {})[pj]; const x = v !== undefined ? v : wliczone(o, K, pj)[0]; if (x) out[pj] = x; }
  return out;
}
function ustawKsiege(K, pj, v) {
  v = r3(v);
  if (window.Sync && window.Sync.kod) { (ksiega.ops[K] = ksiega.ops[K] || {})[pj] = v; Z([[['ops', K, pj], v]]); }
  else { (ksiega.zast[K] = ksiega.zast[K] || {})[pj] = [v, v]; if (ksiega.ops[K]) delete ksiega.ops[K][pj]; }
  LS.set('ksiega', ksiega);
}
function zasiej(K, pj, v) { (ksiega.bylo[K] = ksiega.bylo[K] || {})[pj] = v; LS.set('ksiega', ksiega); Z([[['bylo', K, pj], v]]); }
// Cofnięcie „zjedzone” / shake: oddaję to, co sprawa ma w księdze; dla zaznaczonych przed księgą (albo starszą wersją) to, co zapisano przy zaznaczeniu (`wpis`).
function oddaj(K, wpis) {
  const zdjete = Object.entries(wartosc(K)).filter(([, v]) => v < 0);
  if (zdjete.length) { for (const [pj, v] of zdjete) { const [p, u] = rozbij(pj); zmienLodowke(p, u, -v, true, K); } return; }
  const stare = !ksiega.ops[K] && !ksiega.zast[K] && !ksiega.bylo[K];
  for (const [p, us] of Object.entries(wpis || {})) for (const [u, q] of Object.entries(us)) if (q > 0) { if (stare) { zasiej(K, p + '|' + u, -q); zmienLodowke(p, u, q, true, K); } else zmienLodowke(p, u, q, true); }
}
// Klucz zakupu: wyprawa od poniedziałku albo od piątku, więc oba telefony wyznaczą ten sam.
function kluczKp(prod) { const dz = isoDzis(), i = (new Date(dz + 'T12:00:00').getDay() + 6) % 7; return `kp|${dodajDni(dz, -(i >= 4 ? i - 4 : i))}|${prod}`; }
function cofnijZakup(prod, u, q) {
  const pj = prod + '|' + u, klucze = kluczeKsiegi(ksiega).filter(K => K.startsWith('kp|') && K.slice(K.indexOf('|', 3) + 1) === prod && (ksiega.ops[K] || ksiega.zast[K] || ksiega.bylo[K] || {})[pj] !== undefined).sort().reverse();
  let zostalo = q;
  for (const K of klucze) { const v = wartosc(K)[pj] || 0, t = Math.min(v, zostalo); if (t > 0) { zmienLodowke(prod, u, -t, true, K); zostalo = r3(zostalo - t); } }
  if (zostalo <= 0) return;
  if (!klucze.length) { const K = kluczKp(prod); zasiej(K, pj, zostalo); zmienLodowke(prod, u, -zostalo, true, K); }   // zakup sprzed księgi
  else zmienLodowke(prod, u, -zostalo, true);
}
// Jawne „tyle mam” (nowa baza) obejmuje niezłożone jeszcze ruchy tego produktu: oznaczam je jako wliczone.
function wchlonKsiege(p, u) {
  const pj = p + '|' + u; let zm = false;
  for (const [K, us] of Object.entries(ksiega.ops)) if (us[pj] !== undefined && us[pj] !== wliczone(ksiega, K, pj)[0]) { (ksiega.zast[K] = ksiega.zast[K] || {})[pj] = [us[pj], us[pj]]; Z([[['zast', K, pj], [us[pj], us[pj]]]]); zm = true; }
  if (zm) LS.set('ksiega', ksiega);
}
// Lodówka z danych z chmury: baza plus niezłożone ruchy.
function lodowkaZKsiega(baza, o) {
  const d = {};
  for (const [K, us] of Object.entries(o.ops)) for (const [pj, v] of Object.entries(us)) { const [w, a] = wliczone(o, K, pj); if (v !== w) d[pj] = (d[pj] || 0) + v - a; }
  if (!Object.keys(d).length) return baza;
  const L = kopiaJ(baza);
  for (const [pj, x] of Object.entries(d)) { const [p, u] = rozbij(pj), jest = (L[p] || {})[u], n = Math.max(0, r3((jest || 0) + x)); if (jest === undefined && !n) continue; (L[p] = L[p] || {})[u] = n; }
  return L;
}
const dataKlucza = K => { const c = K.split('|'); return c[0] === 'kp' ? c[1] : dodajDni(c[1], +c[2] || 0); };
const starySpis = K => { try { return dataKlucza(K) < dodajDni(isoDzis(), -35); } catch (e) { return true; } };
// Zapis „zjedzone” / shake cofnięty przez starszą wersję aplikacji (baza już oddana): wpis w księdze trzeba zapomnieć.
function cofnietePozaKsiega(data, o, K) {
  const c = K.split('|'); if (c[0] === 'kp' || !Object.values(o.zast[K] || {}).some(x => x[0])) return false;
  const T = c[1] === data.start ? data : data.inny && data.inny.start === c[1] ? data.inny : null; if (!T) return false;
  if (c[0] === 'sh') { const day = (T.dni || {})[c[2]]; return !(day && day.shz && day.shz[c[3]]); }
  const M = T.zuzyte || {}; return !M[`${c[1]}|${c[2]}|${c[3]}`] && !M[`${c[1]}|${+c[2] + 1}|${c[3]}`];
}
// Zapisy transakcji „składającej” księgę, liczone z dokumentu z serwera (idempotentne: po niej nie ma już czego składać).
function zlozKsiege(data) {
  const o = poprKs(data), L = kopiaJ(data.lodowka || {}), zm = [], ruszone = new Map();
  // najpierw dopisania, potem odejmowania: brak rozliczany przy zakupie nie może zostać ucięty do zera przed samym zakupem
  const ruchy = Object.entries(o.ops).flatMap(([K, us]) => Object.entries(us).map(([pj, v]) => { const [w, a] = wliczone(o, K, pj); return { K, pj, v, w, a }; })).filter(r => r.v !== r.w).sort((x, y) => (y.v - y.a) - (x.v - x.a));
  for (const { K, pj, v, a } of ruchy) {
    const [p, u] = rozbij(pj), jest = (L[p] || {})[u], baza = jest || 0, d = v - a;
    let n = r3(baza + d); if (d < 0) n = Math.max(Math.min(0, baza), n);
    if (jest !== undefined || n) { (L[p] = L[p] || {})[u] = n; ruszone.set(pj, [p, u, K.startsWith('kp|') && !n]); }
    zm.push([['zast', K, pj], [v, r3(a + n - baza)]]);
  }
  for (const K of Object.keys(o.ops)) zm.push([['ops', K], undefined]);
  for (const [p, u, usun] of ruszone.values()) zm.push([['lodowka', p, u], usun && !L[p][u] ? undefined : L[p][u]]);
  for (const K of kluczeKsiegi(o)) if (!o.ops[K] && (starySpis(K) || cofnietePozaKsiega(data, o, K))) { if (o.zast[K]) zm.push([['zast', K], undefined]); if (o.bylo[K]) zm.push([['bylo', K], undefined]); }
  const dzis = isoDzis();
  for (const k of Object.keys(data.nieZj || {})) if (k.split('|')[0] < dodajDni(dzis, -35)) zm.push([['nieZj', k], undefined]);
  for (const [K, b] of Object.entries(data.brak || {})) if (!brakWazny(b)) zm.push([['brak', K], undefined]);
  return zm;
}
function przytnijKsiege() {   // bez wspólnego planu: te same porządki na telefonie
  let zm = false;
  for (const K of kluczeKsiegi(ksiega)) if (starySpis(K)) { delete ksiega.ops[K]; delete ksiega.zast[K]; delete ksiega.bylo[K]; zm = true; }
  if (zm) LS.set('ksiega', ksiega);
}
// ---------- braki: zjedzone, zanim odhaczony zakup trafił do lodówki ----------
// brak[klucz garnka] = { d: dzień gotowania, q: { produkt|jednostka: ilość } }. Ważne do niedzieli tego tygodnia; znika po cofnięciu „zjedzone” i po ręcznym wpisaniu ilości.
const brakWazny = b => !!(b && b.d && b.q && isoDzis() <= dodajDni(b.d, 6 - (new Date(b.d + 'T12:00:00').getDay() + 6) % 7));
const brakiAktywne = () => Object.entries(brak).filter(([, b]) => brakWazny(b)).flatMap(([K, b]) => Object.entries(b.q).filter(([, q]) => q > 0).map(([pj, q]) => [K, pj, q]));
const odhaczonyNaLiscie = p => { const v = odhK('zakp|' + p); return !!v && String(v) >= dodajDni(isoDzis(), -1); };
function ustawBrak(K, b) {
  if (b && Object.keys(b.q).length) brak[K] = b; else { delete brak[K]; b = undefined; }
  LS.set('brak', brak); Z([[['brak', K], b]]);
}
function brakUsunProdukt(p) {
  for (const [K, b] of Object.entries(brak)) { const q = Object.fromEntries(Object.entries(b.q || {}).filter(([pj]) => rozbij(pj)[0] !== p)); if (Object.keys(q).length !== Object.keys(b.q || {}).length) ustawBrak(K, { d: b.d, q }); }
}
// Przy dopisaniu zakupu: odejmuję to, czego zabrakło przy posiłkach (nie więcej, niż właśnie dopisano), i przypisuję do tego posiłku.
function rozliczBraki(prod, kup) {
  for (const [K, pj, q] of brakiAktywne()) {
    const [p, u] = rozbij(pj), t = Math.min(q, kup[u] || 0); if (p !== prod || !(t > 0)) continue;
    const c = K.split('|'), T = plan && plan.start === c[1] ? tydzBiez() : inny && inny.start === c[1] ? tydzInny() : null;
    const dni = [`${c[1]}|${c[2]}|${c[3]}`, `${c[1]}|${+c[2] + 1}|${c[3]}`], k = T && (dni.find(x => T.zuz[x] && Object.keys(T.zuz[x]).length) || dni.find(x => T.zuz[x]));
    if (!k) continue;
    const przed = (lodowka[p] || {})[u] || 0; zmienLodowke(p, u, -t, false, K);
    const zdjete = przed - ((lodowka[p] || {})[u] || 0); kup[u] -= t;
    const wpis = T.zuz[k] = kopiaJ(T.zuz[k]); (wpis[p] = wpis[p] || {})[u] = r3(((wpis[p] || {})[u] || 0) + zdjete);
    T.zapisz(); Z([[[...T.pref, 'zuzyte', k], wpis]]);
    const reszta = Object.assign({}, brak[K].q); reszta[pj] = r3(q - t); if (reszta[pj] <= 0.01) delete reszta[pj];
    ustawBrak(K, { d: brak[K].d, q: reszta });
  }
}
function poZmianieLod(p, delta, bylo) {
  if (delta > 0 && (bylo < 0.5 || !lodData[p])) { const pu = lodPusto[p]; lodData[p] = (!lodData[p] && pu && pu.t === isoDzis() && pu.d) ? pu.d : isoDzis(); if (pu) { delete lodPusto[p]; LS.set('lodPusto', lodPusto); } LS.set('lodData', lodData); Z([[['lodData', p], lodData[p]]]); }   // cofnięcie „zjedzone” tego samego dnia nie zeruje daty zakupu   // data zakupu: od niej liczę świeżość
  else if (delta < 0 && lodData[p] && sum(Object.values(lodowka[p]), v => v) < 0.5) { lodPusto[p] = { d: lodData[p], t: isoDzis() }; LS.set('lodPusto', lodPusto); if (lodMroz[p]) { delete lodMroz[p]; LS.set('lodMroz', lodMroz); Z([[['lodMroz', p], undefined]]); } delete lodData[p]; LS.set('lodData', lodData); Z([[['lodData', p], undefined]]); }
}
function skladGarnka(g) {
  const out = [];
  for (const i of g.dish.skladniki) if (i.ilosc && i.produkt) out.push([i.produkt, i.kategoria, i.ilosc * skala(g, i), i.jednostka]);
  if (g.dosypka) { out.push(['odżywka białkowa', 'zapas', DB.dosypka.odzywka * g.dosypka.skala, 'g']); out.push(['skyr naturalny', 'świeże', DB.dosypka.skyr * g.dosypka.skala, 'g']); }
  if (g.dodatek) out.push(['skyr naturalny', 'świeże', g.dodatek.g, 'g']);
  return out;
}
// Do kiedy sięga lista zakupów: do dnia następnych zakupów (wtedy braki uzupełnicie), a nie do końca tygodnia. Jeśli ostatnia wyprawa objęła dni do X (znaczniki „kupione”), to do X;
// inaczej wg rytmu: zakupy w poniedziałek (na wt–pt) i w piątek (na sob–pon), czyli do najbliższego poniedziałku albo piątku.
function horyzontBrakow() {
  const dzis = isoDzis(), idx = (new Date(dzis + 'T12:00:00').getDay() + 6) % 7;
  const sig = (odhaczone && odhaczone.zakTrip) || (inny && inny.odhaczone && inny.odhaczone.zakTrip);
  const przedWyj = x => wyjazd && wyjazd.od > dzis && wyjazd.od <= x ? dodajDni(wyjazd.od, -1) : x;   // przed wyjazdem nie ostrzegam o brakach na dni po powrocie
  if (sig) { const ost = String(sig).split(',').sort().pop(); if (ost && ost >= dzis) return przedWyj(ost); }
  return przedWyj(dodajDni(dzis, idx === 0 ? 0 : idx <= 4 ? 4 - idx : 7 - idx));
}
let lodKat = 'wszystko', lodSzukaj = '', dodU = 'g', dodAuto = '', toastFn = null, toastT = null;
const KROK_LOD = u => (u === 'g' || u === 'ml') ? 50 : 1;
const ILOSCI_LOD = u => u === 'g' || u === 'ml' ? [100, 250, 500, 1000] : u === 'szt.' ? [1, 2, 4, 6, 10] : u === 'krom.' ? [4, 8, 16] : [1, 2, 3];
// Krótki komunikat nad paskiem zakładek, opcjonalnie z przyciskiem (np. „Cofnij”).
const haptyka = (ms = 12) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* brak wibracji */ } };
// Konfetti po zjedzeniu wszystkich posiłków dnia: kilkadziesiąt kolorowych kawałków, sprząta się samo. Przy „ogranicz ruch” — tylko komunikat.
function konfetti() {
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const k = document.createElement('div'); k.className = 'konfetti'; k.setAttribute('aria-hidden', 'true');
  const kol = ['#3ccf91', '#7ad7a3', '#f391aa', '#86bcee', '#f0b25e', '#ffffff'];
  for (let i = 0; i < 42; i++) { const e = document.createElement('i'); e.style.cssText = `left:${Math.random() * 100}%;background:${kol[i % kol.length]};--dx:${Math.round((Math.random() - .5) * 160)}px;--r:${Math.round(Math.random() * 720 - 360)}deg;animation-delay:${Math.round(Math.random() * 350)}ms;animation-duration:${1500 + Math.round(Math.random() * 1100)}ms;width:${6 + Math.round(Math.random() * 6)}px;height:${9 + Math.round(Math.random() * 8)}px`; k.appendChild(e); }
  document.body.appendChild(k); haptyka([20, 40, 30]); setTimeout(() => k.remove(), 3200);
}
// Liczba przelicza się od poprzedniej wartości (data-od) do nowej i tylko wtedy, gdy się zmieniła; nigdy od zera.
function animujLiczby() {
  document.querySelectorAll('[data-licz][data-od]').forEach(el => {
    const cel = +el.dataset.licz, od = +el.dataset.od, t0 = performance.now(), dur = 600; delete el.dataset.od;
    const f = t => { const x = Math.min(1, Math.max(0, (t - t0) / dur)), e = 1 - Math.pow(1 - x, 3); el.firstChild.nodeValue = Math.round(od + (cel - od) * e); if (x < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); setTimeout(() => { if (el.firstChild) el.firstChild.nodeValue = cel; }, dur + 200);   // gdyby animacja stanęła (karta w tle), zostaje prawdziwa wartość
  });
}
const _zostalo = {};   // ostatnio pokazane „zostało” dla każdej osoby
function pokazToast(tekst, et, fn, ms) {
  const el = $('#toast'); if (!el) return;
  toastFn = fn || null;
  el.innerHTML = `<span>${esc(tekst)}</span>${et ? `<button data-toast>${esc(et)}</button>` : ''}`;
  el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; toastFn = null; }, ms || 5000);
}
// Cofanie akcji zbiorczych: migawka planu, odhaczeń, zjedzonych i lodówki przed zmianą; „Cofnij” w komunikacie przywraca ją (i wysyła do wspólnego planu).
const ksWartosci = () => Object.fromEntries(kluczeKsiegi(ksiega).map(K => [K, wartosc(K)]).filter(([, v]) => Object.keys(v).length));
function snapStanu() { return JSON.stringify({ plan, inny, odhaczone, zuzyte, lodowka, zamiennik, ks: ksWartosci(), brak, nieZj }); }
// „Cofnij” odwraca tylko to, co zmieniła akcja (różnicę `przed` → `po`), więc zmiany z drugiego telefonu z tych kilku sekund zostają.
const toSamo = (a, b) => stabilny(a === undefined ? null : a) === stabilny(b === undefined ? null : b);
const czyMapa = v => !!v && typeof v === 'object' && !Array.isArray(v);
function cofnijPola(cel, przed, po, sciezka, glebia, zm) {
  for (const k of new Set([...Object.keys(przed || {}), ...Object.keys(po || {})])) {
    const a = (przed || {})[k], b = (po || {})[k];
    if (toSamo(a, b)) continue;
    if (glebia > 1 && (czyMapa(a) || czyMapa(b)) && (czyMapa(a) || a === undefined) && (czyMapa(b) || b === undefined)) {
      if (!czyMapa(cel[k])) cel[k] = {};
      cofnijPola(cel[k], a, b, [...sciezka, k], glebia - 1, zm);
      if (a === undefined && !Object.keys(cel[k]).length) delete cel[k];
      continue;
    }
    let v = a;
    if (Array.isArray(b) && Array.isArray(cel[k]) && !toSamo(cel[k], b)) {   // lista (np. „poza planem”), do której ktoś coś dopisał
      const sa = new Set((a || []).map(stabilny)), sb = new Set(b.map(stabilny));
      v = cel[k].filter(x => sa.has(stabilny(x)) || !sb.has(stabilny(x))).concat((a || []).filter(x => !sb.has(stabilny(x))));
      if (!v.length && a === undefined) v = undefined;
    }
    if (v === undefined) delete cel[k]; else cel[k] = kopiaJ(v);
    zm.push([[...sciezka, k], v === undefined ? undefined : kopiaJ(v)]);
  }
}
// Ruchy z księgi cofam w księdze (wartość sprzed akcji); zwracam, o ile akcja zmieniła nimi lodówkę.
function cofnijKsiege(przed, po) {
  const L = {};
  for (const K of new Set([...Object.keys(przed), ...Object.keys(po)])) for (const pj of new Set([...Object.keys(przed[K] || {}), ...Object.keys(po[K] || {})])) {
    const x = r3(((po[K] || {})[pj] || 0) - ((przed[K] || {})[pj] || 0)); if (!x) continue;
    L[pj] = (L[pj] || 0) + x; ustawKsiege(K, pj, (wartosc(K)[pj] || 0) - x);
  }
  return L;
}
function cofnijLodowke(przed, po, zm, L = {}) {
  const pary = new Set(Object.keys(L));
  for (const M of [przed, po]) for (const [p, us] of Object.entries(M)) for (const u of Object.keys(us || {})) pary.add(p + '|' + u);
  for (const pj of pary) {
    const [p, u] = rozbij(pj), a = (przed[p] || {})[u], b = (po[p] || {})[u], l = L[pj] || 0;
    let jest = (lodowka[p] || {})[u];
    if (a === b && !l) continue;
    const reszta = r3((a || 0) - (b || 0) + l);   // część zmiany spoza księgi (zwykły przyrost)
    if (l) { const n = Math.max(0, r3((jest || 0) - l)); if (a === undefined && !n) { if (lodowka[p]) delete lodowka[p][u]; } else (lodowka[p] = lodowka[p] || {})[u] = n; if (lodowka[p] && !Object.keys(lodowka[p]).length) delete lodowka[p]; if (Math.abs(reszta) < 0.002) continue; jest = (lodowka[p] || {})[u]; }
    else if (a === undefined && jest === b) { delete lodowka[p][u]; if (!Object.keys(lodowka[p]).length) delete lodowka[p]; zm.push([['lodowka', p, u], undefined]); continue; }
    const nowy = Math.max(0, r3((jest || 0) + reszta));
    (lodowka[p] = lodowka[p] || {})[u] = nowy;
    zm.push([['lodowka', p, u], { __inc: r3(nowy - (jest || 0)) }]);
  }
}
function przywrocSnap(sn, sPo = snapStanu()) {
  const o = JSON.parse(sn), n = JSON.parse(sPo), zm = [];
  const tygodnie = s => [s.plan && s.plan.start, s.inny && s.inny.start].filter(Boolean).sort();
  if (!toSamo(tygodnie(o), tygodnie(n))) {   // akcja dodała albo usunęła tydzień: wracam do całego układu
    plan = o.plan; inny = o.inny; odhaczone = o.odhaczone || {}; zuzyte = o.zuzyte || {};
    zm.push([['start'], plan.start], [['dni'], dniMapa()], [['odhaczone'], odhaczone], [['zuzyte'], zuzyte], [['inny'], paczkaDoChmury(inny)]);
  } else {
    const tydz = (s, start) => s.plan && s.plan.start === start ? { dni: s.plan.dni, odhaczone: s.odhaczone, zuzyte: s.zuzyte } : s.inny && s.inny.start === start ? s.inny : null;
    for (const start of tygodnie(o)) {
      const a = tydz(o, start), b = tydz(n, start);
      let cel, pref;
      if (plan && plan.start === start) { cel = { dni: plan.dni, odhaczone, zuzyte }; pref = []; }
      else if (inny && inny.start === start) { cel = { dni: inny.dni, odhaczone: (inny.odhaczone = inny.odhaczone || {}), zuzyte: (inny.zuzyte = inny.zuzyte || {}) }; pref = ['inny']; }
      else continue;
      cel.dni.forEach((day, d) => cofnijPola(day, a.dni[d], b.dni[d], [...pref, 'dni', String(d)], 8, zm));
      cofnijPola(cel.odhaczone, a.odhaczone, b.odhaczone, [...pref, 'odhaczone'], 1, zm);
      cofnijPola(cel.zuzyte, a.zuzyte, b.zuzyte, [...pref, 'zuzyte'], 1, zm);
    }
  }
  cofnijPola(zamiennik, o.zamiennik, n.zamiennik, ['zamiennik'], 1, zm);
  cofnijLodowke(o.lodowka || {}, n.lodowka || {}, zm, cofnijKsiege(o.ks || {}, n.ks || {}));
  cofnijPola(brak, o.brak, n.brak, ['brak'], 1, zm); cofnijPola(nieZj, o.nieZj, n.nieZj, ['nieZj'], 1, zm);
  LS.set('brak', brak); LS.set('nieZj', nieZj);
  LS.set('zamiennik', zamiennik); LS.set('plan', plan); LS.set('inny', inny); LS.set('odhaczone', odhaczone); LS.set('zuzyte', zuzyte); LS.set('lodowka', lodowka);
  Z(zm);
  if (zakladka !== 'tydzien') otwartyDzien = null;   // w Planie zostaję na oglądanym dniu
  zamknijOkno(); rysuj(); pokazToast('Cofnięto');
}
const toastCofnij = (tekst, sn) => { const po = snapStanu(); pokazToast(tekst, 'Cofnij', () => przywrocSnap(sn, po), 9000); };
function filtrujLodowke() {
  const q = znorm(lodSzukaj.trim());
  document.querySelectorAll('.stan2').forEach(r => { r.hidden = !!q && !r.dataset.nm.includes(q); });
  document.querySelectorAll('.lod-grupa').forEach(g => { g.hidden = ![...g.querySelectorAll('.stan2')].some(r => !r.hidden); if (q && !g.hidden && g.tagName === 'DETAILS') g.open = true; });
  const brak = $('#lod-brak'); if (brak) brak.hidden = !q || [...document.querySelectorAll('.stan2')].some(r => !r.hidden);
}
const ikonaDzialu = pp => { const d = DZIALY.find(x => x[0] === dzialSklepu({ produkt: pp, kat: (DB.produkty.get(pp) || {}).kat })) || DZIALY[DZIALY.length - 1]; return `<span class="lod-ik" title="${esc(d[1])}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d[2]}"/></svg></span>`; };
// „Zużyjcie najpierw”: świeże rzeczy z lodówki (bez udawania, że znamy daty ważności) i danie, które zużyje ich najwięcej: z planu, a gdy w planie go nie ma, z całej bazy.
function kartaSwieze(sw) {
  if (!sw.length || !plan) return '';
  const zb = new Set(sw), ktore = d => [...new Set(d.skladniki.map(i => i.produkt).filter(x => zb.has(x)))];
  const dzis = isoDzis(), t = tygodnieZapisane().find(x => dzis >= x.start && dzis <= dodajDni(x.start, 6));
  let naj = null;
  if (t && t.start === plan.start) {
    const w = oblicz(plan, cele());
    w.dni.forEach((x, d) => { if (dodajDni(t.start, d) >= dzis) x.sloty.forEach(({ g }) => { if (zuzyte[kluczZ(d, g.slot)]) return; const u = ktore(g.dish); if (u.length && (!naj || u.length > naj.u.length)) naj = { u, g, d, i: w.garnki.indexOf(g), iso: dodajDni(t.start, d) }; }); });
    if (naj) window._w = w;
  }
  let prop = '';
  if (naj) prop = `<button class="lod-danie" data-przepis="${naj.i}:${naj.d}">${Obr.html(naj.g.dish)}<span><small>${naj.iso === dzis ? 'Dziś w planie' : 'W planie: ' + DNI[naj.d].toLowerCase()}</small><b>${nazwaDania(naj.g.dish)}</b><small>zużyje: ${esc(naj.u.join(', '))}</small></span>${IK.prawo}</button>`;
  else { const m = mozliwosci().map(x => ({ x, u: ktore(x.d) })).filter(o => o.u.length).sort((a, b) => b.u.length - a.u.length || a.x.brak.length - b.x.brak.length)[0]; if (m) prop = `<button class="lod-danie" data-przepis-spont="${esc(m.x.d.id)}">${Obr.html(m.x.d)}<span><small>Pasuje do tego, co macie</small><b>${nazwaDania(m.x.d)}</b><small>zużyje: ${esc(m.u.join(', '))}</small></span>${IK.prawo}</button>`; }
  if (!prop) return '';
  const pilne = sw.map(pr => ({ pr, f: swiezosc(pr) })).sort((a, b) => (a.f ? a.f.zostalo : 99) - (b.f ? b.f.zostalo : 99)).slice(0, 3);
  const wiersz = ({ pr, f }) => `<li><button class="link" data-lod-okno="${esc(pr)}">${esc(pr)}</button><small>${esc(f ? swiezoscTxt(f) : Object.entries(lodowka[pr]).map(([u, q]) => fmtStan(q, u)).join(' + '))}</small></li>`;
  return `<div class="karta lod-najpierw"><b>Zużyjcie najpierw</b><ul>${pilne.map(wiersz).join('')}</ul>${prop}</div>`;
}
function widokLodowka() {
  const katNazwa = { 'świeże': 'Świeże', 'zamrażarka': 'Mrożone', 'zapas': 'Zapasy' }, grupy = { 'świeże': new Map(), 'zamrażarka': new Map(), 'zapas': new Map() };
  for (const [pp, us] of Object.entries(lodowka)) { const jed = Object.entries(us); if (!jed.length) continue; const k = lodMroz[pp] ? 'zamrażarka' : (DB.produkty.get(pp) || {}).kat; grupy[k in grupy ? k : 'zapas'].set(pp, jed); }
  const razem = Object.values(grupy).reduce((a, m) => a + m.size, 0);
  let h = `<div class="zk-tytul"><h1>Lodówka</h1><button class="zk-skan" data-szybka="skan" aria-label="Skanuj kod" title="Skanuj kod"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${AKCJE.skan[1]}"/></svg></button></div>` + przelaczZapasy('lodowka');
  h += `<button class="spont-cta" id="spont" ${razem ? '' : 'hidden'}><span class="spont-ik"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9l-4.7 1.8L12 15.5l-1.8-4.7L5.5 9l4.7-1.3zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"/></svg></span><span class="spont-tx"><b>Co ugotować z tego, co mamy?</b></span><span class="spont-str">${IK.prawo}</span></button>`;
  { const dz = doZuzycia(); if (!dz.length) h += kartaSwieze([...grupy['świeże'].keys()].filter(pp => Object.values(lodowka[pp]).some(q => q >= 0.5))); if (dz.length) h += `<div class="karta lod-najpierw"><b>Zużyjcie najpierw</b><ul>${dz.slice(0, 3).map(x => `<li><button class="link" data-dz-okno="${esc(x.pr)}">${esc(x.pr)}</button> <small>${esc(swiezoscTxt(x.f))}</small></li>`).join('')}</ul></div>`; }
  { const zp = zapasPrepu(isoDzis()); if (zp.zapas.length) h += `<div class="karta prep-radar tak"><div class="prep-r-gora"><span class="prep-r-ik"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM4 8h16M9 5h6"/></svg></span><div><b>Ugotowane na zapas</b><small>z sesji meal prep, w pojemnikach</small></div></div>${zp.html}</div>`; }
  h += `<div class="lod-filtr" ${razem ? '' : 'hidden'}><div class="lod-rzad"><input id="lod-szukaj" type="search" placeholder="Szukaj (${razem} ${mn(razem, 'produkt', 'produkty', 'produktów')})" autocomplete="off" value="${esc(lodSzukaj)}"><button class="btn glowny maly" data-dodaj>Dodaj</button></div>
    <div class="seg mini">${[['wszystko', 'Wszystko'], ['świeże', 'Świeże'], ['zamrażarka', 'Mrożone'], ['zapas', 'Zapasy']].map(([k, et]) => `<button data-lodkat="${k}" class="${lodKat === k ? 'akt' : ''}">${et}</button>`).join('')}</div></div>`;
  const kontrolka = (pp, u, q) => q < (u === 'g' || u === 'ml' ? 0.5 : 0.05)
    ? `<div class="stan-ster"><span class="ostrz-txt jedn-k">skończone</span><button class="btn maly" data-stanusun="${esc(pp)}|${esc(u)}">Usuń</button><button class="stp" data-stpm="${esc(pp)}|${esc(u)}|1" aria-label="Więcej">+</button></div>`
    : `<div class="stan-ster"><button class="stp" data-stpm="${esc(pp)}|${esc(u)}|-1" aria-label="Mniej">−</button><input type="text" inputmode="decimal" data-sp="${esc(pp)}" data-su="${esc(u)}" value="${String(Math.max(0, u === 'g' || u === 'ml' ? Math.round(q) : Math.round(q * 10) / 10)).replace('.', ',')}" aria-label="Ilość ${esc(pp)}"><span class="jedn">${esc(u)}</span><button class="stp" data-stpm="${esc(pp)}|${esc(u)}|1" aria-label="Więcej">+</button></div>`;
  let ile = 0, arkusz = '';
  const skonczone = [], brakuje = ([u, q]) => q < (u === 'g' || u === 'ml' ? 0.5 : 0.05);
  const wierszLod = (pp, jed, k) => {
    const pk = pakProd(pp), jp = pk && jed.find(([u]) => u === pk.u), f = swiezosc(pp);
    const mroz = lodMroz[pp] ? 'Rozmroź' : (DB.produkty.get(pp) || {}).kat === 'świeże' && jed.some(([, q]) => q >= 0.5) ? 'Zamroź' : '';
    const info = [f ? `kupione ${f.wiek === 0 ? 'dziś' : f.wiek + ' ' + mn(f.wiek, 'dzień', 'dni', 'dni') + ' temu'} · ${swiezoscTxt(f)}` : '', lodMroz[pp] ? 'w zamrażarce' : '', jp && jp[1] >= 0.5 ? `≈ ${fmtPak(jp[1] / pk.r)} × ${pk.et} ${pk.r}\u00a0${pk.u}` : ''].filter(Boolean).join(' · ');
    const akc = (mroz ? `<button class="link" data-zamroz="${esc(pp)}">${mroz}</button>` : '') + (jp ? `<button class="link" data-stpak="${esc(pp)}|${esc(pk.u)}|${pk.r}">+ opak.</button>` : '');
    jed.sort((a, b) => a[0].localeCompare(b[0]));
    if (lodOkno === pp) arkusz = `<div class="okno-gora"><h2>${esc(pp)}</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>${info ? `<p class="mute">${esc(info)}</p>` : ''}<div class="lod-ark">${jed.map(([u, q]) => kontrolka(pp, u, q)).join('')}</div>${akc ? `<div class="lod-ark-akc">${akc.replace(/class="link"/g, 'class="btn"')}</div>` : ''}<button class="btn glowny szeroki" data-zamknij>Gotowe</button>`;
    const ile_ = jed.map(([u, q]) => q < (u === 'g' || u === 'ml' ? 0.5 : 0.05) ? 'skończone' : fmtStan(u === 'g' || u === 'ml' ? Math.round(q) : Math.round(q * 10) / 10, u)).join(' + ');
    return `<div class="stan2" data-nm="${esc(znorm(pp))}"><button class="stan-w" data-lod-okno="${esc(pp)}" aria-label="${esc(pp)}: ${esc(ile_)}. Zmień ilość">
      ${ikonaDzialu(pp)}<span class="stan-nm"><b>${esc(pp)}</b>${f && f.pilne ? `<small class="swiez pilne">${esc(swiezoscTxt(f))}</small>` : lodMroz[pp] ? '<small>w zamrażarce</small>' : ''}</span><span class="stan-ile">${esc(ile_)}</span>${IK.prawo}</button></div>`;
  };
  for (const k of ['świeże', 'zamrażarka', 'zapas']) {
    if (lodKat !== 'wszystko' && lodKat !== k) continue;
    const l = [...grupy[k].entries()].sort((a, b) => a[0].localeCompare(b[0], 'pl')); if (!l.length) continue; ile += l.length;
    const sa = l.filter(([, jed]) => !jed.every(brakuje)); l.filter(([, jed]) => jed.every(brakuje)).forEach(([pp, jed]) => skonczone.push(wierszLod(pp, jed, k)));
    if (sa.length) h += `<div class="lod-grupa"><h3>${katNazwa[k]} · ${sa.length}</h3><div class="karta">${sa.map(([pp, jed]) => wierszLod(pp, jed, k)).join('')}</div></div>`;
  }
  if (skonczone.length) h += `<details class="lod-grupa lod-skon" data-zw="skon" ${zwOtw.skon ? 'open' : ''}><summary>Skończone <span class="licznik">${skonczone.length}</span></summary><div class="karta">${skonczone.join('')}</div></details>`;
  h += `<div class="karta pusta-karta" id="lod-brak" hidden>${ILU.brakWynikow}<b>Nic nie pasuje</b><p class="mute">Spróbuj innego słowa albo dodaj ten produkt przyciskiem „+ Dodaj”.</p></div>`;
  if (!ile) h += `<div class="karta pusta-karta">${razem ? ILU.brakWynikow : ILU.pustaLodowka}<b>${razem ? 'Nic w tej kategorii' : 'Lodówka jest pusta'}</b><p class="mute">${razem ? 'Zmień filtr powyżej.' : 'Po zakupach dotknijcie na liście „Dopisz odhaczone do lodówki”.'}</p><button class="btn glowny szeroki" data-dodaj>+ Dodaj produkty</button>${razem ? '' : '<button class="link" data-szybka="skan">albo zeskanuj kod</button>'}</div>`;
  h += wskazowka('lodowka', 'Lodówka liczy się sama: zakupy ją dopisują, a „zjedzone” odejmuje (minione posiłki same, jeśli ich nie pominiecie). Przyciskami − i + poprawisz ilość, a „Dodaj” wpisze nowe produkty.');
  $('#view').innerHTML = h;
  filtrujLodowke();
  if (lodOkno && !$('#modal').hidden && $('#modal-box .lod-ark')) { if (arkusz) $('#modal-box').innerHTML = arkusz; else { $('#modal').hidden = true; lodOkno = ''; } }   // zmiana ilości: arkusz produktu odświeża się razem z listą
  window._lodArkusz = arkusz;
}
let lodOkno = '';
function oknoProduktu(pp) {
  lodOkno = pp; $('#modal-box').innerHTML = '<div class="lod-ark"></div>'; $('#modal').hidden = false; widokLodowka();
}
// Okno dodawania: podpowiedzi produktów, wybór jednostki, szybkie ilości; zostaje otwarte, żeby dodać kilka rzeczy pod rząd.
function oknoDodaj(tryb) {
  tryb = tryb || 'jeden'; dodAuto = '';
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Dodaj do lodówki</h2><button class="btn maly" data-zamknij>Gotowe</button></div>
    <div class="seg"><button data-dodtryb="jeden" class="${tryb === 'jeden' ? 'akt' : ''}">Jeden produkt</button><button data-dodtryb="wiele" class="${tryb === 'wiele' ? 'akt' : ''}">Wiele naraz</button></div>` + (tryb === 'jeden' ? `
    <label class="pole"><span>Produkt</span><input id="dod-p" autocomplete="off" autocapitalize="off" placeholder="np. kurczak, ryż, jajka"></label>
    <div class="chips" id="dod-sug"></div>
    <label class="pole"><span>Ilość</span><input id="dod-q" type="text" inputmode="decimal" placeholder="np. 500"></label>
    <div class="chips" id="dod-ilosci"></div>
    <div class="seg mini" id="dod-jedn" style="margin-top:10px"></div><p class="mute" id="dod-info" style="margin:8px 0 0"></p>
    <button class="btn glowny szeroki" id="dodajStan" style="margin-top:14px">Dodaj do lodówki</button>` : `
    <p class="mute">Po jednej w linii, np. „kurczak 500 g”, „jajka 6”, „ryż”. Bez ilości wstawię typową paczkę.</p>
    <textarea id="szybkie-tekst" rows="6" placeholder="kurczak 500 g&#10;jajka 6&#10;ryż"></textarea><button class="btn glowny szeroki" id="szybkie">Dodaj wszystko</button>`);
  $('#modal').hidden = false;
  if (tryb === 'jeden') { odswiezDodawanie(); setTimeout(() => { const i = $('#dod-p'); if (i) i.focus(); }, 60); }
}
function odswiezDodawanie() {
  const wpis = ($('#dod-p') || {}).value || '', zn = znorm(wpis.trim()), nazwa = [...DB.produkty.keys()].find(k => znorm(k) === zn) || wpis.trim();
  const sug = zn ? [...DB.produkty.keys()].filter(k => znorm(k).includes(zn) && znorm(k) !== zn).sort((a, b) => a.length - b.length).slice(0, 6) : [];
  if ($('#dod-sug')) $('#dod-sug').innerHTML = sug.map(k => `<button class="chip" data-dodp="${esc(k)}">${esc(k)}</button>`).join('');
  const pk = pakProd(nazwa);
  { let kp = DB.produkty.get(nazwa); if (!kp && zn.length >= 3) { const dp = dopasujProdukt(wpis.trim()); if (dp && dp.produkt && !dp.pomin) kp = DB.produkty.get(dp.produkt); } if (kp && nazwa !== dodAuto && ['g', 'ml', 'szt.', 'krom.'].includes(kp.u)) { dodU = kp.u; dodAuto = nazwa; } }   // wpisany znany produkt: od razu jego jednostka (mleko → ml)
  if (dodU === 'opak.' && !pk) dodU = 'g';
  const il = dodU === 'opak.' ? [1, 2, 3, 4, 6].map(x => [x, '']) : ILOSCI_LOD(dodU).map(x => [x, '']);
  if (dodU !== 'opak.' && pk && pk.u === dodU && !il.some(x => x[0] === pk.r)) il.push([pk.r, ' (opak.)']);
  if ($('#dod-ilosci')) $('#dod-ilosci').innerHTML = il.map(([x, et]) => `<button class="chip" data-dodq="${x}">${x}${et}</button>`).join('');
  if ($('#dod-jedn')) $('#dod-jedn').innerHTML = ['g', 'ml', 'szt.', 'krom.'].concat(pk ? ['opak.'] : []).map(u => `<button data-dodu="${u}" class="${dodU === u ? 'akt' : ''}">${u === 'opak.' ? esc(pk.et) : u}</button>`).join('');
  const q = liczbaIle(($('#dod-q') || {}).value, dodU);
  if ($('#dod-info')) $('#dod-info').innerHTML = pk ? `1 ${esc(pk.et)} = <b>${pk.r} ${esc(pk.u)}</b>${dodU === 'opak.' && q > 0 ? ` → ${fmtPak(q)} × ${pk.r} = <b>${fmtPak(q * pk.r)} ${esc(pk.u)}</b>` : ''}` : '';
}
function dodajStanReczny() {
  const n = (($('#dod-p') || {}).value || '').trim(), q = liczbaIle(($('#dod-q') || {}).value, dodU);
  if (!n) { pokazToast('Wpisz nazwę produktu'); const i = $('#dod-p'); if (i) i.focus(); return; }
  if (!(q > 0)) { pokazToast('Wpisz ilość, np. 500'); const i = $('#dod-q'); if (i) i.focus(); return; }
  const znany = kanonProd(n);
  const pk = dodU === 'opak.' ? pakProd(znany) : null, qb = pk ? q * pk.r : q, ub = pk ? pk.u : dodU;
  const m = naMiarePrzepisu(znany, ub, qb);
  zmienLodowke(znany, m.u, m.q); rysuj();
  pokazToast((pk ? `Dodano: ${znany} ${fmtPak(q)} × ${pk.et} ${pk.r} ${pk.u} = ${fmtStan(qb, ub)}` : `Dodano: ${znany} ${fmtStan(q, dodU)}`) + (m.u !== ub ? ` (≈ ${fmtStan(m.q, m.u)})` : ''));
  $('#dod-p').value = ''; $('#dod-q').value = ''; odswiezDodawanie(); $('#dod-p').focus();
}
function szybkieDodanie(tekst) {
  const mapa = { g: 'g', gr: 'g', kg: 'kg', ml: 'ml', l: 'l', szt: 'szt.', 'szt.': 'szt.', sztuk: 'szt.', sztuki: 'szt.', krom: 'krom.', 'krom.': 'krom.', pusz: 'opak.', 'pusz.': 'opak.', puszka: 'opak.', puszki: 'opak.', puszek: 'opak.', opak: 'opak.', 'opak.': 'opak.', opakowanie: 'opak.', opakowania: 'opak.', kostka: 'opak.', kostki: 'opak.', słoik: 'opak.', słoiki: 'opak.', butelka: 'opak.', butelki: 'opak.', łyżka: 'łyż.', łyżki: 'łyż.', łyżeczka: 'łyżecz.', łyżeczki: 'łyżecz.' };
  let n = 0; const nowe = [];
  for (const lin of tekst.split(/[\n;]+|,(?!\d)|(?<!\d),/)) {
    let l = lin.trim().replace(/(^|\s)(\d{1,3}) (\d{3})(?=\D|$)/g, '$1$2$3');   // „1 200 g”
    const przed = l.match(/^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|szt\.?)?\s+(\D+)$/i);   // „2 jajka”, „500 g ryżu”
    if (przed) l = `${przed[3]} ${przed[1]} ${przed[2] || ''}`.trim();
    const m = l.match(/^(.+?)(?:\s+(\d+(?:[.,]\d+)?)\s*([a-ząćęłńóśźż.]*))?$/i);
    if (!m || !m[1].trim()) continue;
    const wpis = m[1].trim(), zn = znorm(wpis);
    let nazwa = [...DB.produkty.keys()].find(k => znorm(k) === zn) || (DB.produkty.has(kanonProd(wpis)) ? kanonProd(wpis) : undefined);
    if (!nazwa && zn.length >= 3) nazwa = produktPoSlowach(wpis);
    const znany = nazwa ? DB.produkty.get(nazwa) : null, op = nazwa && DB.opak[nazwa];
    let q = m[2] ? parseFloat(m[2].replace(',', '.')) : null, u = mapa[(m[3] || '').toLowerCase()] || null;
    if (q !== null && !u) u = znany ? znany.u : (q >= 20 ? 'g' : 'szt.');
    if (q === null) { if (op) { q = op.wielkosc; u = op.jednostka; } else { u = znany ? znany.u : 'g'; q = u === 'g' || u === 'ml' ? 500 : 4; } }
    if (u === 'kg') { q *= 1000; u = 'g'; } else if (u === 'l') { q *= 1000; u = 'ml'; } else if (u === 'łyż.' || u === 'łyżecz.') { q *= gNaLyzke(nazwa || wpis, u); u = 'g'; }
    else if (u === 'opak.') { const pk = pakProd(nazwa || wpis); if (pk) { q *= pk.r; u = pk.u; } else u = znany ? znany.u : 'szt.'; }
    const mp = naMiarePrzepisu(nazwa || wpis, u, q);
    zmienLodowke(nazwa || wpis, mp.u, mp.q); n++; if (!nazwa) nowe.push(wpis);
  }
  if (n) { rysuj(); pokazToast(`Dodano ${n} ${mn(n, 'pozycję', 'pozycje', 'pozycji')} do lodówki` + (nowe.length ? `. Spoza przepisów: ${nowe.join(', ')}` : '')); const t = $('#szybkie-tekst'); if (t) t.value = ''; } else pokazToast('Nie rozpoznałem żadnej linii');
}

// ---------- spontaniczne gotowanie ----------
const ZAKLADANE = /oliw|olej|\bsol\b|pieprz|przypraw|cukier|ocet|woda|bulion|czosnek|curry|oregano|bazyli|kmin|cynamon|ziele|lisc|majeran|tymian|proszek|sos sojowy|musztard|keczup|koncentrat|papryka (slodka|wedzona|mielona)|miod|ekstrakt|wanili|koperek|natka|szczypiorek|cytryn|limonk|imbir|chili/;
function mozliwosci() {
  const out = [];
  for (const d of DB.dania.values()) {
    if (ukryte(d.id) || !dopuszcza(d, OS)) continue;
    const brak = []; let ma = 0, razem = 0, min = Infinity;
    for (const i of d.skladniki) {
      if (!i.produkt || !i.ilosc) continue;
      razem++;
      const st = lodowka[i.produkt], q = st && st[i.jednostka];
      if (q == null) {
        if (st && Object.keys(st).length) { ma++; continue; }                       // jest w innej jednostce — nie porównuję
        if (ZAKLADANE.test(znorm(i.produkt))) continue;                            // sól, oliwa, przyprawy: zakładam, że są
        brak.push(i.produkt); continue;
      }
      const r = q / i.ilosc;
      if (r < 0.6) brak.push(`${i.produkt} (masz ${fmtStan(Math.max(0, q), i.jednostka)}, w przepisie ${fmtStan(i.ilosc, i.jednostka)})`);
      else { ma++; min = Math.min(min, r); }
    }
    if (razem && ma) out.push({ d, brak, ma, razem, skala: clamp(isFinite(min) ? min : 1, 0.5, 1.2) });
  }
  return out.sort((a, b) => a.brak.length - b.brak.length || b.ma / b.razem - a.ma / a.razem);
}
function garnekSpont(dish, s) {
  const K = dish.razem.kcal * s, P = dish.razem.bialko * s;
  const porcje = OS.map(p => ({ p, d: 0, kcal: K / 2, udzial: 0.5, b: P / 2 }));
  return { dish, slot: 'spont', d: 0, porcje, K, ratio: null, a: s, b: s, lev: new Set(), s, P, dodatek: null, roznica: 0, wyrownane: null };
}
const TYPY_SPONT = { wszystko: null, sniadania: ['sniadanie'], obiady: ['obiad', 'obiad_zupa', 'obiad_2dni', 'obiad_sroda', 'obiad_sobota', 'obiad_niedziela'], przekaski: ['drugie_on'], koktajle: ['koktajl', 'koktajl_maly'] };
function oknoSpont() {
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Spontaniczne gotowanie</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
    <p class="mute">Dania z bazy, które da się zrobić z tego, co jest w lodówce. Zakładam, że sól, oliwę i przyprawy macie. Nie ma Waszej rzeczy na liście? Dodaj ją w lodówce.</p>
    <div class="dwa"><label class="pole"><span>Rodzaj</span><select data-spont-typ="1"><option value="wszystko">wszystko</option><option value="sniadania">śniadania</option><option value="obiady">obiady i zupy</option><option value="przekaski">drugie śniadania</option><option value="koktajle">koktajle</option></select></label>
    <label class="pole"><span>Szukaj</span><input id="szukaj-sp" type="search" autocomplete="off" placeholder="np. kurczak"></label></div><div id="spont-lista"></div>`;
  $('#modal').hidden = false;
  $('#szukaj-sp').value = spontFiltr.q; document.querySelector('[data-spont-typ]').value = spontFiltr.typ;
  listaSpont();
}
function listaSpont() {
  if (!Object.keys(lodowka).length) { $('#spont-lista').innerHTML = `<div class="pusty">${ILU.pustaLodowka}<span>Lodówka jest pusta. Wpisz najpierw, co macie.</span><button class="btn glowny" data-szybka="dodaj">+ Dodaj do lodówki</button></div>`; return; }
  const slowa = slowaZ(spontFiltr.q), typy = TYPY_SPONT[spontFiltr.typ];
  const lista = mozliwosci().filter(x => (!typy || typy.includes(x.d.typ)) && slowa.every(w => szukany(x.d).includes(w))).filter(x => x.brak.length <= 3).slice(0, 40);
  const wierszS = x => `<div class="wiersz"><button class="wybor" data-przepis-spont="${esc(x.d.id)}">${Obr.html(x.d)}<span class="tx"><b>${gwiazdki(x.d.id)}${esc(x.d.nazwa)}</b>
      <span class="${x.brak.length ? 'mute' : 'ok-txt'}">${x.brak.length ? 'brakuje: ' + esc(x.brak.join(', ')) : 'masz wszystko'}${x.skala < 0.95 ? ` · porcja ×${x.skala.toFixed(1).replace('.', ',')}` : ''}</span></span></button></div>`;
  const pelne = lista.filter(x => !x.brak.length), prawie = lista.filter(x => x.brak.length);
  $('#spont-lista').innerHTML = lista.length ? (pelne.length ? `<h3 class="spont-h">Macie wszystko</h3>${pelne.map(wierszS).join('')}` : '') + (prawie.length ? `<h3 class="spont-h">Prawie macie, trzeba dokupić</h3>${prawie.map(wierszS).join('')}` : '')
    : `<div class="pusty">${ILU.brakWynikow}<b>Nic nie pasuje</b><span>Dopisz więcej rzeczy do lodówki albo zmień filtr.</span><button class="btn glowny" data-szybka="dodaj">+ Dodaj do lodówki</button></div>`;
}

// ---------- zdarzenia ----------
function zapiszPom(d, p, slot, on) {
  const day = plan.dni[d]; day.pom = day.pom || {}; day.pom[p] = day.pom[p] || {};
  if (on) day.pom[p][slot] = true; else delete day.pom[p][slot];
  const zm = [[['dni', d, 'pom', p, slot], on ? true : undefined]];
  if (slot !== 'shake') {
    day.pomSl = day.pomSl || {};
    const maPom = Object.keys(day.pom[p]).some(k => k !== 'shake' && day.pom[p][k]);
    if (!maPom) delete day.pomSl[p];
    else if (on) {
      const wsz = [slotOs(day, p, 'sn'), day.m13 && day.m13.wsp ? slotOs(day, p, 'm13') : 'm13' + p, (day.ob || (d > 0 && plan.dni[d - 1].ob2 && plan.dni[d - 1].ob)) ? slotOs(day, p, 'ob') : null, slotOs(day, p, 'k18')].filter(Boolean);
      day.pomSl[p] = wsz.filter(x => !zuzyte[kluczZ(d, x)] && (!day.pomSl[p] || day.pomSl[p].includes(x)));
    }
    zm.push([['dni', d, 'pomSl', p], day.pomSl[p] || undefined]);
  }
  LS.set('plan', plan); Z(zm);
}
function infoPrzeniesienia(d, osoby) {
  const w = oblicz(plan, cele()), t = osoby.map(p => { const x = w.dni[d].przenos[p]; return `${ETY[p]}: +${r0(x.same)} kcal w pozostałych posiłkach dnia`; });
  return 'Pominięto. ' + t.join('; ').replace(/ w pozostałych posiłkach dnia/g, '');
}
function pominPosilek(d, slot, osoby) {
  osoby = osoby.filter(p => !nieob(plan.dni[d], p));
  if (!osoby.length) return;
  if (plan.dni[d] && zuzyte[kluczZ(d, slot)]) { pokazToast('Ten posiłek jest już oznaczony jako zjedzony'); return; }
  osoby.forEach(p => zapiszPom(d, p, slot, true));
  otwartyDzien = d; $('#modal').hidden = true; rysuj();
  pokazToast(infoPrzeniesienia(d, osoby), 'Cofnij', () => { osoby.forEach(p => zapiszPom(d, p, slot, false)); rysuj(); });
}
function oknoPomin(d, slot) {
  const day = plan.dni[d], jedna = osobySlotu(slot).length === 1 ? osobySlotu(slot) : null;
  const kto = (jedna || OS).filter(p => !nieob(day, p) && !pomija(day, p, slot));
  if (!kto.length) return;
  if (kto.length === 1) { pominPosilek(d, slot, kto); return; }
  $('#modal-box').innerHTML = `<div class="okno-gora"><h2>Pomiń posiłek</h2><button class="strz" data-zamknij aria-label="Zamknij">${IK.x}</button></div>
    <p class="mute">Kalorie pominiętego posiłku nie przepadają: część rozłożę na pozostałe posiłki tego dnia. Na następny dzień nic nie przechodzi. Kto go pomija?</p>
    <div class="kto-kol">${kto.map(p => `<button class="btn" data-pomin-kto="${d}:${slot}:${p}">${ETY[p]}</button>`).join('')}${kto.length > 1 ? `<button class="btn glowny" data-pomin-kto="${d}:${slot}:oboje">Oboje</button>` : ''}</div>`;
  $('#modal').hidden = false;
}
// Przepis i gotowanie z karty „Jutro” / „Wieczorem” mogą dotyczyć następnego tygodnia (w niedzielę): wtedy najpierw przełączam na ten tydzień,
// żeby „zjedzone”, zamiany i ±białka trafiły w jutro, a nie w ten sam dzień tygodnia, który minął.
function naTydzienGarnka(g) {
  if (!g || !g.start || g.start === plan.start || !inny || inny.start !== g.start) return;
  const od = otwartyDzien; przelaczTydzien(); otwartyDzien = od; rysuj();
}
// Klik w dzień drugiego tygodnia: ten tydzień staje się „aktywny” (tak jak dotąd działają zamiany, treningi, „zjedzone”), ale ekran się nie zmienia.
{ let x0 = null, y0 = 0;
  document.addEventListener('touchstart', e => { x0 = null; if (zakladka !== 'tydzien' || e.touches.length > 1 || !e.target.closest('#view') || e.target.closest('.pasek-dni, .chips, .szybkie, input, select, textarea')) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) < 70 || Math.abs(dy) > 45 || warstwyOtwarte()) return;
    const cel = (window._planObok || [])[dx < 0 ? 1 : 0]; if (!cel) return;
    otwartyTyg = cel.start; otwartyDzien = cel.d; rysuj();
  }, { passive: true }); }
function przygotujTydzien(e) {
  const sek = e.target.closest('[data-wk]');
  if (!sek) return;
  const st = sek.dataset.wk, dEl = e.target.closest('[data-d]');
  if (st !== plan.start && inny && inny.start === st) przelaczTydzien();
  otwartyTyg = plan.start; if (dEl) otwartyDzien = +dEl.dataset.d;
  if (window._wBy && window._wBy[plan.start]) window._w = window._wBy[plan.start];
}
document.addEventListener('click', async e => {
  const t = e.target.closest('button, summary');
  if (!t) { if (e.target.id === 'modal') zamknijOkno(); const zs = e.target.closest('[data-zksek]'); if (zs) zs.parentNode.classList.toggle('rozw'); return; }
  if (t.tagName !== 'SUMMARY' && !t.dataset.tab) przygotujTydzien(e);
  if (t.dataset.toast !== undefined) { const f = toastFn; $('#toast').hidden = true; toastFn = null; if (f) f(); return; }
  if (t.dataset.fotoUsun) { const id = t.dataset.fotoUsun; await Obr.usun(id); odswiezFoto(id); pokazToast('Zdjęcie usunięte, wraca ilustracja'); return; }
  if (t.dataset.lodOkno !== undefined) { oknoProduktu(t.dataset.lodOkno); return; }
  if (t.dataset.zamroz !== undefined) { przelaczMroz(t.dataset.zamroz); rysuj(); return; }
  if (t.dataset.dzOkno !== undefined) { oknoDZ(t.dataset.dzOkno); return; }
  if (t.dataset.dzZam !== undefined) { przelaczMroz(t.dataset.dzZam); zamknijOkno(); rysuj(); return; }
  if (t.dataset.niemam) { const p = t.dataset.niemam, sn = snapStanu(); for (const [u, q] of Object.entries(lodowka[p] || {})) if (q > 0) ustawLodowke(p, u, 0); rysuj(); toastCofnij(p + ': dodane do listy zakupów', sn); return; }
  if (t.dataset.dzUz !== undefined) { const p = t.dataset.dzUz, sn = snapStanu(); for (const [u, q] of Object.entries(lodowka[p] || {})) if (q > 0) ustawLodowke(p, u, 0); zamknijOkno(); rysuj(); toastCofnij('Zużyte: ' + p + '. Usunięte z lodówki', sn); return; }
  if (t.dataset.dzDodaj !== undefined) { const [p, u] = t.dataset.dzDodaj.split('|'); zapiszDZ(p, u); return; }
  if (t.dataset.szybka) { szybkaAkcja(t.dataset.szybka); return; }
  if ('skanZamknij' in t.dataset && skanDlaPoza) { const n = skanDlaPoza.nazwa; skanDlaPoza = null; zatrzymajSkan(true); oknoPoza(); if (n && $('#poza-n')) { $('#poza-n').value = n; pozaOdswiez(); } return; }
  if ('skanZamknij' in t.dataset) { zatrzymajSkan(true); $('#modal').hidden = true; rysuj(); return; }
  if ('skanSzukaj' in t.dataset) { const k = (($('#skan-reczny') || {}).value || '').replace(/\D/g, ''); if (!kodWazny(k)) { pokazToast('Kod ma 8, 12 albo 13 cyfr'); return; } if (!skan) skan = { stream: null, ostatni: '', t: 0 }; wynikSkanu(k); return; }
  if (t.dataset.skKat) { document.querySelectorAll('#sk-kat button').forEach(b => b.classList.toggle('akt', b === t)); return; }
  if (t.dataset.skIle) { const el = $('#sk-ile'); el.value = Math.max(1, (parseInt(el.value, 10) || 1) + +t.dataset.skIle); odswiezSkan(); return; }
  if (t.dataset.skDodaj) { if (skanDodaj()) { rysuj(); oknoSkaner('Dodano. Zeskanuj następny produkt albo naciśnij „Gotowe”.'); } return; }
  if ('skDalej' in t.dataset) { oknoSkaner(); return; }
  if (t.dataset.skOdhacz) { const pr = t.dataset.skOdhacz; zaznacz(pr, true); rysuj(); oknoSkaner(`Odhaczono na liście: ${pr}. Do lodówki trafi po „Dopisz odhaczone do lodówki”. Zeskanuj następny.`); return; }
  if (t.dataset.prepDzien) { prepOd = t.dataset.prepDzien; rysuj(); return; }
  if (t.dataset.dop) { const [dd, k] = t.dataset.dop.split(':'); oknoDopasuj([{ start: plan.start, d: +dd, iso: dodajDni(plan.start, +dd), tryby: { [k]: true } }]); return; }
  if (t.dataset.gosc) { const [dd, dl] = t.dataset.gosc.split(':'), day = plan.dni[+dd]; day.gosc = Math.max(0, Math.min(12, (day.gosc || 0) + +dl)); LS.set('plan', plan); Z([[['dni', +dd, 'gosc'], day.gosc]]); otwartyDzien = +dd; rysuj(); return; }
  if (t.dataset.jutroOk !== undefined) { const g = ((window._jutro || {}).sl || [])[+t.dataset.jutroOk]; if (g) { const dz = isoDzis(), kl = jutroKlucz(g), all = LS.get('wieczOk', {}) || {}, a = all[dz] || []; all[dz] = a.includes(kl) ? a.filter(x => x !== kl) : a.concat(kl); Object.keys(all).forEach(k => { if (k < dodajDni(dz, -3)) delete all[k]; }); LS.set('wieczOk', all); rysuj(); } return; }
  if (t.dataset.wiecz !== undefined) { const dz = isoDzis(), it = (window._wiecz || [])[+t.dataset.wiecz]; if (it) { const all = LS.get('wieczOk', {}) || {}, a = all[dz] || []; all[dz] = a.includes(it.klucz) ? a.filter(x => x !== it.klucz) : a.concat(it.klucz); Object.keys(all).forEach(k => { if (k < dodajDni(dz, -3)) delete all[k]; }); LS.set('wieczOk', all); rysuj(); } return; }
  if (t.dataset.wieczPrzepis !== undefined) { const it = (window._wiecz || [])[+t.dataset.wieczPrzepis]; if (it && it.g) { naTydzienGarnka(it.g); pokazPrzepis(it.g, false); } return; }
  if (t.dataset.wieczGot !== undefined) { const it = (window._wiecz || [])[+t.dataset.wieczGot]; if (it && it.g) { naTydzienGarnka(it.g); otworzGotowanie(it.g, false); const k = got ? got.kroki.findIndex(x => /^WIECZOREM/i.test(x)) : -1; if (k >= 0) gotIdz(k + 1); } return; }
  if ('jutroOtworz' in t.dataset) { oknoJutro(); return; }
  if (t.dataset.jutroPrzepis !== undefined) { const g = ((window._jutro || {}).sl || [])[+t.dataset.jutroPrzepis]; if (g) { naTydzienGarnka(g); pokazPrzepis(g, false); } return; }
  if (t.dataset.jutroGotuj !== undefined) { const g = ((window._jutro || {}).sl || [])[+t.dataset.jutroGotuj]; if (g) { naTydzienGarnka(g); otworzGotowanie(g, false); } return; }
  if (t.dataset.jutroGot !== undefined) { const g = ((window._jutro || {}).sl || [])[+t.dataset.jutroGot]; if (g) { naTydzienGarnka(g); otworzGotowanie(g, false); const k = got ? got.kroki.findIndex(x => /^WIECZOREM/i.test(x)) : -1; if (k >= 0) gotIdz(k + 1); } return; }
  if (t.dataset.jutroZmien !== undefined) { const j = window._jutro, g = j && j.sl[+t.dataset.jutroZmien]; if (g && j.biezacy) oknoZmien(j.d, g.slot); return; }
  if (t.dataset.dalejWiecej !== undefined) { dalejWiecej = t.dataset.dalejWiecej === '1'; rysuj(); return; }
  if (t.dataset.dopToggle) { dopDzien = !dopDzien; otwartyDzien = otwartyDzien; rysuj(); return; }
  if (t.dataset.blok) { const [dd, sl] = t.dataset.blok.split(':'), day = plan.dni[+dd]; day.blok = day.blok || {}; if (day.blok[sl]) delete day.blok[sl]; else day.blok[sl] = true; LS.set('plan', plan); Z([[['dni', +dd, 'blok'], Object.keys(day.blok).length ? day.blok : undefined]]); otwartyDzien = +dd; rysuj(); pokazToast(day.blok[sl] ? 'Zablokowane: zostanie przy ponownym losowaniu tygodnia' : 'Odblokowane'); return; }
  if (t.dataset.frytki) { const [d, sl] = t.dataset.frytki.split(':'), znajdz = () => oblicz(plan, cele()).garnki.find(x => x.d === +d && x.slot === sl), g = znajdz(); if (g && przelaczFrytki(g)) { window._przTab = null; rysuj(); const g2 = znajdz(); if (g2) pokazPrzepis(g2, false); } return; }
  if (t.dataset.bezow) { const [d, sl, p] = t.dataset.bezow.split(':'), wOknie = !$('#modal').hidden; przelaczOwoce(+d, sl, p); if (wOknie) { const g2 = oblicz(plan, cele()).garnki.find(x => x.d === +d && x.slot === sl); if (g2) pokazPrzepis(g2, false); odroczone = true; } else rysuj(); return; }
  if (t.dataset.pozaSkan) { skanDlaPoza = { nazwa: (($('#poza-n') || {}).value || '').trim() }; oknoSkaner('Zeskanuj kod z opakowania. Kalorie i makro wpiszę sam.'); return; }
  if (t.dataset.pozaG) { $('#poza-g').value = t.dataset.pozaG; pozaPrzeliczSkan(); return; }
  if (t.dataset.pozaWybierz !== undefined) { pozaSkan = null; pozaWybierz(+t.dataset.pozaWybierz); return; }
  if (t.dataset.pozaPodziel !== undefined) { pozaPodziel(); return; }
  if (t.dataset.pozaBibUsun) { const kl = t.dataset.pozaBibUsun; delete pozaBib[kl]; LS.set('pozaBib', pozaBib); Z([[['pozaBib', kl], undefined]]); pozaBibLista(); return; }
  if (t.dataset.pozaZapisz) { zapiszPoza(+t.dataset.pozaZapisz); return; }
  if (t.dataset.pozaUsun) { const [dd, pp, ii] = t.dataset.pozaUsun.split('|'), day = plan.dni[+dd], sn = snapStanu(); const [usun] = (day.poza[pp] || []).splice(+ii, 1); if (usun && usun.z) zmienLodowke(usun.z.p, usun.z.u, usun.z.q); if (!day.poza[pp].length) delete day.poza[pp]; LS.set('plan', plan); Z([[['dni', +dd, 'poza'], Object.keys(day.poza).length ? day.poza : undefined]]); rysuj(); toastCofnij('Wpis usunięty', sn); return; }
  if (t.dataset.swipePozniej) { LS.set('swipeP', isoDzis().slice(0, 7)); rysuj(); return; }
  if (t.dataset.rkKto) { rk.kto = t.dataset.rkKto; rk.n = 30; widokRanking(); return; }
  if (t.dataset.rkTyp) { rk.typ = t.dataset.rkTyp; rk.n = 30; widokRanking(); return; }
  if (t.dataset.rkWiecej) { rk.n = (rk.n || 30) + 30; $('#rk-lista').innerHTML = rkWiersze(); return; }
  if (t.dataset.rkOtworz) { oknoSmak(t.dataset.rkOtworz, rk.kto === 'oboje' ? OS : [rk.kto]); return; }
  if (t.dataset.wlasneNowe) { wd = null; oknoWlasne(); return; }
  if (t.dataset.wlasneDalej) { const tx = (($('#wd-tekst') || {}).value || ''); wd = wd || { typ: 'obiad' }; wd.tekst = tx; const o = czytajPrzepis(tx); if (!o.skl.length) { pokazToast('Nie widzę składników. Wpisz je w liniach typu „kurczak 300 g”'); return; } wd.nazwa = o.nazwa; wd.skl = o.skl.map(wierszSkladnika); wd.kroki = o.kroki.join('\n'); wd.czas = wd.czas || ''; oknoWlasne(2); return; }
  if (t.dataset.wlasneWstecz) { const tt = $('#wd-kroki'); if (tt) wd.kroki = tt.value; oknoWlasne(); return; }
  if (t.dataset.wlasneZapisz) { zapiszWlasneDanie(); return; }
  if (t.dataset.wdUsun) { wd.skl.splice(+t.dataset.wdUsun, 1); wd.nazwa = (($('#wd-nazwa') || {}).value || wd.nazwa); wd.kroki = (($('#wd-kroki') || {}).value || wd.kroki); oknoWlasne(2); return; }
  if (t.dataset.wlasneUsun) { if (!(await pytaj('Usunąć to danie?', 'Z planu zniknie, jeśli było użyte.', 'Usuń danie'))) return; const id = t.dataset.wlasneUsun; wlasneDania = wlasneDania.filter(x => x.id !== id); LS.set('wlasneDania', wlasneDania); zapiszListe('wlasneDania'); usunZBazy(id); naprawBrakujace(); rysuj(); pokazToast('Danie usunięte'); return; }
  if (t.dataset.motyw) { motyw = t.dataset.motyw; LS.set('motyw', motyw); zastosujMotyw(); rysuj(); return; }
  if (t.dataset.sklepzak) { sklepZak = t.dataset.sklepzak; LS.set('sklepZak', sklepZak); rysuj(); return; }
  if (t.dataset.trasaTryb) { trasaTryb = t.dataset.trasaTryb; LS.set('trasaTryb', trasaTryb); rysuj(); return; }
  if (t.dataset.dopPokaz) { dopOtw = true; rysuj(); setTimeout(() => { const i = $('#dop-tekst'); if (i) i.focus(); }, 80); return; }
  if (t.dataset.dopTekst) { oknoDopasuj(rozumiemTekst(($('#dop-tekst') || {}).value || '')); return; }
  if (t.dataset.dopPrzyklad) { const i = $('#dop-tekst'); if (i) { i.value = t.dataset.dopPrzyklad; i.focus(); } return; }
  if (t.dataset.dopOk) { zastosujDopasowanie(); return; }
  if (t.dataset.podsum) { podsumStart = t.dataset.podsum; rysuj(); return; }
  if (t.dataset.prepDzis !== undefined) { prepOd = isoDzis(); const se = sesje.find(x => x.id === t.dataset.prepDzis); const pl = planPrepu(prepOd, se ? se.h : prepH); otworzSesje(pl, zapiszSesje(pl)); return; }
  if (t.dataset.prepOtworz) { prepOd = t.dataset.prepOtworz; zakladka = 'prep'; rysuj(); window.scrollTo(0, 0); return; }
  if (t.dataset.prepStart) { const pl = planPrepu(prepOd, prepH), se = zapiszSesje(pl); otworzSesje(pl, se); return; }
  if (t.dataset.prepZapisz) { zapiszSesje(planPrepu(prepOd, prepH)); rysuj(); pokazToast('Plan sesji zapisany. Przy daniach pokażę, co już ugotowane.'); return; }
  if (t.dataset.prepZrobione) { const se = sesje.find(x => x.id === t.dataset.prepZrobione); if (se) { se.zrobione = !se.zrobione; LS.set('sesje', sesje); zapiszListe('sesje'); rysuj(); } return; }
  if (t.dataset.prepUsun) { sesje = sesje.filter(x => x.id !== t.dataset.prepUsun); LS.set('sesje', sesje); zapiszListe('sesje'); rysuj(); pokazToast('Sesja usunięta'); return; }
  if ('gotPrepOk' in t.dataset) { if (got && got.sesja) { got.sesja.zrobione = true; LS.set('sesje', sesje); zapiszListe('sesje'); } zamknijGotowanie(true); rysuj(); pokazToast('Sesja zapisana jako zrobiona'); return; }
  if (t.dataset.prz) { przepisZakladka(t.dataset.prz); return; }
  if (t.dataset.gotuj) { otworzGotowanie(window._przepisG, !!spontG); return; }
  if (t.dataset.przywrocTydz) { const [st, i] = t.dataset.przywrocTydz.split(':'); przywrocTydzien(st, +i); return; }
  if ('histTyg' in t.dataset) { oknoHistoriaTygodni(); return; }
  if ('gotZamknij' in t.dataset) { zamknijGotowanie(); return; }
  if (t.dataset.gotIdz !== undefined) { gotIdz(+t.dataset.gotIdz); return; }
  if ('gotSkl' in t.dataset) { if (!got) return; got.skl = !got.skl; rysujGot(); return; }
  if ('gotPelny' in t.dataset) { try { if (document.fullscreenElement) document.exitFullscreen(); else $('#gotuj').requestFullscreen({ navigationUI: 'hide' }); } catch (x) { /* nic */ } return; }
  if ('gotMic' in t.dataset) { if (glosRec) glosStop(); else glosStart(); return; }
  if (t.dataset.gotTimer) { const [sek, ...et] = t.dataset.gotTimer.split('|'); startTimer(et.join('|'), +sek); return; }
  if (t.dataset.gotTp) { const tm = timery.find(x => x.id === +t.dataset.gotTp); if (tm) { if (tm.pauza) { tm.koniec += Date.now() - tm.pauza; tm.pauza = null; } else tm.pauza = Date.now(); rysujGot(); } return; }
  if (t.dataset.gotT1) { const tm = timery.find(x => x.id === +t.dataset.gotT1); if (tm) { tm.koniec += 60000; rysujGot(); } return; }
  if (t.dataset.gotTx) { timery = timery.filter(x => x.id !== +t.dataset.gotTx); rysujGot(); return; }
  if (t.dataset.gotZjedz !== undefined) { if (!got || got.start !== plan.start) return; const g0 = got.g; zjedz(g0, +t.dataset.gotZjedz, true); ustawNieZj(kluczZ(+t.dataset.gotZjedz, g0.slot), false); got.zjedzone = true; rysujGot(); pokazToast('Oznaczono jako zjedzone'); return; }
  if ('gotSpont' in t.dataset) { if (!got) return; const g0 = got.g, sn = snapStanu(); for (const [pp, , q, uu] of skladGarnka(g0)) if (lodowka[pp] && lodowka[pp][uu] != null) zmienLodowke(pp, uu, -zuzycieProd(pp, q, uu)); spontWroc = false; spontG = null; zamknijGotowanie(true); $('#modal').hidden = true; rysuj(); toastCofnij('Składniki zdjęte z lodówki', sn); return; }
  if (t.dataset.ocena10) { const [id, pp, v] = t.dataset.ocena10.split(':'); ustawOcene(id, pp, ocenaOs(id, pp) === +v ? 0 : +v); odswiezSmak(); return; }
  if (t.dataset.pomin) { const [d, sl] = t.dataset.pomin.split(':'); oknoPomin(+d, sl); return; }
  if (t.dataset.pominKto) { const [d, sl, k] = t.dataset.pominKto.split(':'); pominPosilek(+d, sl, k === 'oboje' ? OS : [k]); return; }
  if (t.dataset.pominShake) { const [d, pp] = t.dataset.pominShake.split(':'); zapiszPom(+d, pp, 'shake', true); otwartyDzien = +d; rysuj(); pokazToast(infoPrzeniesienia(+d, [pp]), 'Cofnij', () => { zapiszPom(+d, pp, 'shake', false); rysuj(); }); return; }
  if (t.dataset.przywroc) { const [d, pp, sl] = t.dataset.przywroc.split(':'); zapiszPom(+d, pp, sl, false); otwartyDzien = +d; rysuj(); pokazToast('Przywrócono posiłek'); return; }
  if (t.dataset.zuzyj) { e.preventDefault(); oknoZuzyj(t.dataset.zuzyj); return; }
  if (t.dataset.zkMenu) { e.preventDefault(); oknoZakup(t.dataset.zkMenu); return; }
  if (t.dataset.mam) { e.preventDefault(); oknoMamWDomu(t.dataset.mam); return; }
  if (t.dataset.brak) { e.preventDefault(); oknoBrak(t.dataset.brak); return; }
  if (t.dataset.brakPomin !== undefined) { zastosujBrak(null); return; }
  if (t.dataset.brakZam !== undefined) { const k = ((window._brak || {}).kand || [])[+t.dataset.brakZam]; if (k) zastosujBrak(k.prod); return; }
  if (t.dataset.brakPrzywroc) { const g = window._przepisG; if (g && plan.dni[g.d]) { const day = plan.dni[g.d]; day.zam = day.zam || {}; day.zam[g.slot] = day.zam[g.slot] || {}; day.zam[g.slot][t.dataset.brakPrzywroc] = ''; LS.set('plan', plan); Z([[['dni', g.d, 'zam', g.slot, t.dataset.brakPrzywroc], '']]); rysuj(); const g2 = oblicz(plan, cele()).garnki.find(x => x.d === g.d && x.slot === g.slot); if (g2) pokazPrzepis(g2, false); } return; }
  if (t.dataset.kupCofnij) { odhaczKup(t.dataset.kupCofnij, false); LS.set('odhaczone', odhaczone); rysuj(); return; }
  if (t.dataset.mamDopisz) { $('#modal').hidden = true; mamWDomu(t.dataset.mamDopisz); return; }
  if (t.dataset.zuzWstaw) { const [st, d, sl, ...id] = t.dataset.zuzWstaw.split('|'); if (st !== plan.start && inny && inny.start === st) przelaczTydzien(); wybierz(+d, sl, id.join('|')); return; }
  if (t.dataset.wsk) { wskazowki[t.dataset.wsk] = 1; LS.set('wskazowki', wskazowki); rysuj(); return; }
  if (t.dataset.intro !== undefined) { pokazIntro(+t.dataset.intro); return; }
  if (t.dataset.tab) { zamknijPasekSmak(); if (t.closest('#tabs')) $('#toast').hidden = true; zakladka = t.dataset.tab; rysuj(); window.scrollTo(0, 0); }
  else if (t.dataset.przepis) { const [g, d] = t.dataset.przepis.split(':'); oknoPrzepis(+g, +d); }
  else if (t.dataset.wlasneCzysc) { const inp = document.querySelector(`input[data-p="${t.dataset.wlasneCzysc}"][data-k="wlasne"]`); if (inp) { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); } }
  else if (t.dataset.zam !== undefined) { if (window._przepisG) oknoZamiany(window._przepisG, t.dataset.zam, false); }
  else if (t.dataset.zamZakres !== undefined && zamCtx) { zamCtx.zawsze = t.dataset.zamZakres === 'zawsze'; document.querySelectorAll('#zam-zakres button').forEach(bt => bt.classList.toggle('akt', bt.dataset.zamZakres === t.dataset.zamZakres)); }
  else if (t.dataset.zamWybierz !== undefined) { zastosujZamiane(+t.dataset.zamWybierz); }
  else if (t.dataset.gotZamien !== undefined) { const gg = got && got.g; if (gg) { zamknijGotowanie(true); pokazPrzepis(gg, false); } }
  else if (t.dataset.dla !== undefined && zmienCtx) { zmienCtx.dla = t.dataset.dla; document.querySelectorAll('#dla-seg button').forEach(bt => bt.classList.toggle('akt', bt.dataset.dla === zmienCtx.dla)); listaWyboru(($('#szukaj') || {}).value || ''); }
  else if (t.dataset.dlaWspolne) { const [dd, sl] = t.dataset.dlaWspolne.split(':'); czyscDla(+dd, bazaSlotu(sl), [osobaSlotu(sl)]); zmienCtx = null; $('#modal').hidden = true; rysuj(); pokazToast('Wrócono do wspólnego dania.'); }
  else if (t.dataset.wyjZapisz) zapiszWyjazd();
  else if (t.dataset.wyjKoniec) zakonczWyjazd();
  else if (t.dataset.wyjMroz) { przelaczMroz(t.dataset.wyjMroz); oknoWyjazd(); }
  else if (t.dataset.caly) { calyTyg = otwartyTyg; zakladka = 'caly'; rysuj(); window.scrollTo(0, 0); }
  else if (t.dataset.calytyg) { calyTyg = t.dataset.calytyg; rysuj(); }
  else if (t.dataset.calywid) { calyWid = t.dataset.calywid; rysuj(); }
  else if (t.dataset.dzmenu) { const m = t.closest('.dz-w').querySelector('.dz-menu'); m.hidden = !m.hidden; t.setAttribute('aria-expanded', String(!m.hidden)); }
  else if (t.dataset.pkmenu) { const m = t.closest('.pl-p').querySelector('.pl-menu'); m.hidden = !m.hidden; t.setAttribute('aria-expanded', String(!m.hidden)); }
  else if (t.dataset.ctdzien) { const [st, d] = t.dataset.ctdzien.split(':'); otwartyTyg = st; otwartyDzien = +d; zakladka = 'tydzien'; rysuj(); window.scrollTo(0, 0); }
  else if (t.dataset.zmien) { const [d, s] = t.dataset.zmien.split(':'); oknoZmien(+d, s); }
  else if (t.dataset.wybierz) { const [d, s, ...id] = t.dataset.wybierz.split(':'); wybierz(+d, s, id.join(':')); }
  else if ('zamknij' in t.dataset) zamknijOkno();
  else if (t.id === 'udostepnijPlan') { t.disabled = true; window.Sync.utworz().then(ok => { rysuj(); if (ok) wyslijZaproszenie(); }); }
  else if (t.id === 'wyslijLink') wyslijZaproszenie();
  else if (t.id === 'sync-ponow') { t.disabled = true; window.Sync.ponow().then(() => { pasekSync(); pokazToast('Próbuję połączyć ponownie…'); }); }
  else if (t.id === 'odlacz') { if (await pytaj('Odłączyć ten telefon od wspólnego planu?', 'Plan zostanie tu jako kopia, a u drugiej osoby nic się nie zmieni.', 'Odłącz')) { window.Sync.odlacz(); rysuj(); } }
  else if (t.id === 'dolacz') {
    const v = ($('#kodDom') || {}).value || '';
    if (plan && profil && !(await pytaj('Dołączyć do wspólnego planu?', 'Plan zapisany na tym telefonie zostanie zastąpiony wspólnym.', 'Dołącz'))) return;
    t.disabled = true;
    window.Sync.dolacz(v).then(() => rysuj());
  }
  else if (t.id === 'odswiezBaze') wczytajBaze().then(rysuj);
  else if (t.id === 'nowyNast' || t.id === 'nowyBiez') {
    const st = t.id === 'nowyNast' ? dodajDni(biezPon(), 7) : biezPon();
    if (plan.start !== st) { if (inny && inny.start === st) przelaczTydzien(); else ulozTydzien(st, true); }   // drugi tydzień zostaje zapisany
    otwartyDzien = null; otwartyIso = null; zakladka = 'tydzien'; rysuj(); window.scrollTo(0, 0);
  }
  else if (t.dataset.kto) {
    const [d, k] = t.dataset.kto.split(':'), day = plan.dni[+d];
    day.nb = { ona: k === 'bezona', on: k === 'bezon' };            // „bez niego” = on nieobecny, „bez niej” = ona nieobecna
    LS.set('plan', plan); Z([[['dni', +d, 'nb'], day.nb]]); otwartyDzien = +d; rysuj();
  }
  else if (t.dataset.pdzien !== undefined) { if (t.dataset.pdzien) { const [st, d] = t.dataset.pdzien.split(':'); otwartyTyg = st; otwartyDzien = +d; rysuj(); } }
  else if (t.dataset.wlasnyKat) { const n = t.dataset.wlasnyKat, ord = ['świeże', 'zamrażarka', 'zapas'], x = wlasneProd[n]; if (x) { x.kat = ord[(ord.indexOf(x.kat) + 1) % 3]; DB.produkty.set(n, { kat: x.kat, u: x.u }); LS.set('wlasneProd', wlasneProd); Z([[['wlasneProd', n], x]]); rysuj(); } }
  else if (t.dataset.wlasnyUsun) { const n = t.dataset.wlasnyUsun; delete wlasneProd[n]; DB.produkty.delete(n); LS.set('wlasneProd', wlasneProd); Z([[['wlasneProd', n], undefined]]); rysuj(); pokazToast(lodowka[n] ? 'Usunięty z listy własnych. To, co masz w lodówce, zostaje (usuniesz w „Lodówce”).' : 'Produkt usunięty z listy własnych'); }
  else if (t.dataset.smakUkryj) { oceny[t.dataset.smakUkryj] = -1; LS.set('oceny', oceny); Z([[['oceny', t.dataset.smakUkryj], -1]]); rysuj(); pokazToast('Danie ukryte'); }
  else if (t.dataset.smakCzysc) { delete rat[t.dataset.smakCzysc]; LS.set('rat', rat); Z([[['rat', t.dataset.smakCzysc], undefined]]); rysuj(); }
  else if (t.dataset.wydWybierz) { wydMies = t.dataset.wydWybierz; rysuj(); }
  else if (t.dataset.wydMies) { const mm = wydMiesiace(), k = mm.indexOf(wydMies) + (+t.dataset.wydMies); if (k >= 0 && k < mm.length) { wydMies = mm[k]; rysuj(); } }
  else if (t.dataset.wosoba2) { wyklOsoba = t.dataset.wosoba2; rysuj(); }
  else if (t.dataset.smak) { const k = t.dataset.smak; zmienSmaki(() => { smakiOdz = smakiOdz.includes(k) ? smakiOdz.filter(x => x !== k) : smakiOdz.concat(k); }); }
  else if (t.dataset.smakiCzysc) zmienSmaki(() => { smakiOdz = []; });
  else if (t.dataset.smakDodaj) { const v = (($('#smak-nowy') || {}).value || '').trim(), k = v.length >= 3 ? smakZTekstu(v) : null; if (!k) { pokazToast(v ? 'Nie znam tego smaku, wybierz najbliższy z listy' : 'Wpisz smak odżywki'); return; } zmienSmaki(() => { if (!smakiOdz.includes(k)) smakiOdz = smakiOdz.concat(k); }); }
  else if (t.dataset.wgrupa) { const [pp, k] = t.dataset.wgrupa.split(':'); zmienWykl(() => { const a = wyklucz[pp], i = a.indexOf('g:' + k); if (i >= 0) a.splice(i, 1); else a.push('g:' + k); }); }
  else if (t.dataset.wdodaj) { const pp = t.dataset.wdodaj, v = (($('#wykl-nowe') || {}).value || '').trim().toLowerCase(); if (v.length < 2) { pokazToast('Wpisz co najmniej 2 litery'); return; } if (!wyklucz[pp].includes(v)) zmienWykl(() => wyklucz[pp].push(v)); else pokazToast('To słowo już jest na liście'); }
  else if (t.dataset.wusun) { const [pp, ...w] = t.dataset.wusun.split('|'), v = w.join('|'); zmienWykl(() => { wyklucz[pp] = wyklucz[pp].filter(x => x !== v); }); }
  else if ('zamienWykl' in t.dataset) zamienNiepasujace()
  else if (t.dataset.zakdzien) {
    const s = wybraneDni(); s.has(t.dataset.zakdzien) ? s.delete(t.dataset.zakdzien) : s.add(t.dataset.zakdzien);
    zakDni = [...s].sort(); LS.set('zakDni', zakDni); rysuj();
  }
  else if (t.dataset.zakweek) {
    const s = wybraneDni(), dniT = dniDostepne().filter(x => x.start === t.dataset.zakweek && !nikogoWDomu(x.day)).map(x => x.iso), wsz = dniT.every(x => s.has(x));
    if (!dniT.length) return;
    dniT.forEach(x => wsz ? s.delete(x) : s.add(x)); zakDni = [...s].sort(); LS.set('zakDni', zakDni); rysuj();
  }
  else if (t.dataset.zakpreset) { zakDni = t.dataset.zakpreset === 'auto' ? null : []; if (zakDni) LS.set('zakDni', zakDni); else LS.del('zakDni'); rysuj(); }
  else if ('nowy' in t.dataset) { if (await pytaj('Ułożyć ten tydzień od nowa?', 'Twoje zamiany w nim przepadną.', 'Ułóż od nowa')) { const sn = snapStanu(); ulozTydzien(plan.start); rysuj(); toastCofnij('Tydzień ułożony od nowa', sn); } }
  else if (t.id === 'doZakupowDzis') { zakDni = null; LS.del('zakDni'); zakOtw = false; zakladka = 'zakupy'; rysuj(); window.scrollTo(0, 0); }   // z przypomnienia: od razu najbliższa wyprawa (pon: wt–pt, pt: sob–pon)
  else if (t.id === 'doZakupow') { zakladka = 'zakupy'; rysuj(); window.scrollTo(0, 0); }
  else if (t.id === 'udostepnij') {
    const tekst = tekstListy();
    if (navigator.share) navigator.share({ title: 'Zakupy', text: tekst }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(tekst).then(() => pokazToast('Lista skopiowana. Wklej ją do notatek albo SMS-a.'), () => pokazTekst('Lista zakupów', tekst));
    else pokazTekst('Lista zakupów', tekst);
  }
  else if ('wybGrupa' in t.dataset && zmienCtx) { zmienCtx.grupa = t.dataset.wybGrupa || null; const y = $('#modal-box').scrollTop; listaWyboru(($('#szukaj') || {}).value || ''); $('#modal-box').scrollTop = y; }
  else if (t.dataset.wybWiecej && zmienCtx) { zmienCtx.rozw = zmienCtx.rozw || {}; zmienCtx.rozw[t.dataset.wybWiecej] = !zmienCtx.rozw[t.dataset.wybWiecej]; const y = $('#modal-box').scrollTop; listaWyboru(($('#szukaj') || {}).value || ''); $('#modal-box').scrollTop = y; }
  else if ('pokazUkryte' in t.dataset && zmienCtx) { zmienCtx.pokazUkryte = !zmienCtx.pokazUkryte; listaWyboru(($('#szukaj') || {}).value || ''); }
  else if ('pokazZakazane' in t.dataset && zmienCtx) { zmienCtx.pokazZakazane = !zmienCtx.pokazZakazane; listaWyboru(($('#szukaj') || {}).value || ''); }
  else if (t.dataset.tryb && zmienCtx) {
    zmienCtx.pula = t.dataset.tryb === 'deser' ? DB.pula.deser : bazaSlotu(zmienCtx.slot) === 'k18' ? DB.pula.k18 : t.dataset.tryb === 'kokt' ? (m13Os(zmienCtx.slot) ? pulaM13Os(null) : DB.pula.m13kokt) : pulaSniadan();
    t.parentElement.querySelectorAll('button').forEach(b => b.classList.toggle('akt', b === t));
    listaWyboru(($('#szukaj') || {}).value || '');
  }
  else if (t.id === 'przeladuj') location.reload();
  else if (t.id === 'aktualizuj') aktualizujApke();
  else if (t.id === 'wd-p-dodaj') {
    const data = ($('#wd-p-data') || {}).value, sklep = (($('#wd-p-sklep') || {}).value || '').trim() || 'Sklep', suma = parseFloat(String(($('#wd-p-suma') || {}).value).replace(',', '.')), rab = parseFloat(String(($('#wd-p-rabat') || {}).value).replace(',', '.')) || 0;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '') || !(suma > 0)) { pokazToast('Podaj datę i kwotę paragonu.'); return; }
    if (data > isoDzis()) { pokazToast('Data nie może być z przyszłości.'); return; }
    if (suma > 100000 || rab > 100000) { pokazToast('Sprawdź kwotę: najwyżej 100 000 zł.'); return; }
    if (rab > suma && !(await pytaj('Rabat większy od kwoty', `Zapłacono ${suma} zł, rabat ${rab} zł. Zapisać mimo to?`, 'Zapisz', false))) return;
    wydatki.push({ data, sklep, suma: Math.round(suma * 100) / 100, rabaty: Math.max(0, Math.round(rab * 100) / 100) }); zapiszWydatki(); wydMies = data.slice(0, 7); rysuj();
  }
  else if (t.dataset.wydUsun !== undefined) { const i = +t.dataset.wydUsun; if (wydatki[i] && await pytaj('Usunąć paragon?', `${wydatki[i].sklep}, ${wydatki[i].data}, ${wydatki[i].suma} zł.`, 'Usuń')) { wydatki.splice(i, 1); zapiszWydatki(); rysuj(); } }
  else if (t.dataset.zwDodaj !== undefined) { const el = $('#zw-n'); if (dodajZakWlasne(el && el.value)) { rysuj(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } }
  else if (t.dataset.zwKup) { const x = zakWlasne.find(y => y.id === t.dataset.zwKup); if (x) { x.ok = !x.ok; zapiszZakWlasne(); rysuj(); } }
  else if (t.dataset.zwUsun) { zakWlasne = zakWlasne.filter(y => y.id !== t.dataset.zwUsun); zapiszZakWlasne(); rysuj(); }
  else if (t.dataset.zwWyczysc !== undefined) { zakWlasne = zakWlasne.filter(y => !y.ok); zapiszZakWlasne(); rysuj(); }
  else if (t.id === 'dopasujOpak') dopasujDoOpakowan();
  else if (t.dataset.resztaOkno) oknoReszta(t.dataset.resztaOkno);
  else if (t.dataset.resztaDol !== undefined) zastosujDolozenie(+t.dataset.resztaDol);
  else if (t.dataset.resztaZam !== undefined) zastosujZamianeReszty(+t.dataset.resztaZam);
  else if (t.id === 'kupWszystko') {
    const sn = snapStanu();
    window._z = zakupyDni(window._z.wyb);   // to, co drugi telefon właśnie dopisał, nie trafia drugi raz
    for (const kat of ['świeże', 'zamrażarka', 'zapas']) for (const pp of window._z.wynik[kat]) { odhaczKup(kluczKup(pp.produkt), true); if (odhaczone[kluczZazn(pp.produkt)]) zaznacz(pp.produkt, false); }
    LS.set('odhaczone', odhaczone); rysuj(); toastCofnij('Wszystko kupione, lodówka uzupełniona', sn);
  }
  else if (t.id === 'dopiszZazn') {
    const sn = snapStanu(); let n = 0;
    window._z = zakupyDni(window._z.wyb);
    for (const kat of ['świeże', 'zamrażarka', 'zapas']) for (const pp of window._z.wynik[kat]) if (zaznaczone(pp.produkt)) { odhaczKup(kluczKup(pp.produkt), true); zaznacz(pp.produkt, false); n++; }
    LS.set('odhaczone', odhaczone); rysuj(); toastCofnij(n + ' ' + mn(n, 'pozycja dopisana', 'pozycje dopisane', 'pozycji dopisanych') + ' do lodówki', sn);
  }
  else if (t.id === 'odznaczWszystko') {
    if (!(await pytaj('Odznaczyć wszystkie zakupy?', 'Kupione ilości zostaną odjęte z lodówki.', 'Odznacz wszystko'))) return;
    const sn = snapStanu();
    for (const k of Object.keys(odhaczone).filter(x => x.startsWith('zakp|'))) { zaznacz(k.slice(5), false); brakUsunProdukt(k.slice(5)); }
    for (const k of Object.keys(Object.assign({}, inny && inny.odhaczone, odhaczone)).filter(x => x.startsWith('zak|'))) odhaczKup(k, false);
    LS.set('odhaczone', odhaczone); rysuj(); toastCofnij('Zakupy odznaczone', sn);
  }
  else if (t.dataset.sugestie) oknoSugestie(t.dataset.sugestie);
  else if (t.dataset.sug) { const [d, sl, id, r] = t.dataset.sug.split('|'); ustawDanie(+d, sl, id, +r); rysuj(); oknoSugestie(sugOsoba); }
  else if (t.dataset.autoPopraw) { const sn = snapStanu(), n = autoPopraw(t.dataset.autoPopraw); rysuj(); oknoSugestie(sugOsoba, n); toastCofnij('Poprawiono białko w planie', sn); }
  else if (t.dataset.nudge) {
    const [d, sl, kier] = t.dataset.nudge.split(':'), g = window._w.garnki.find(x => x.d === +d && x.slot === sl);
    if (g) {
      const cur = g.P / g.K, y = $('#modal-box').scrollTop;
      const r = +kier > 0 ? cur + 0.25 * (rz(g.dish, g.K, 1, g.slot, g.porcje.length).P / g.K - cur) : cur - 0.25 * (cur - rz(g.dish, g.K, 0.0001, g.slot, g.porcje.length).P / g.K);
      ustawDanie(+d, sl, g.dish.id, r); rysuj();
      const gi = window._w.garnki.findIndex(x => x.d === +d && x.slot === sl);
      if (gi >= 0) { oknoPrzepis(gi); $('#modal-box').scrollTop = y; }
    }
  }
  else if (t.dataset.reszta) { const [dd, sl, sw] = t.dataset.reszta.split(':'); oknoZmien(+dd, sl); const el = $('#szukaj'); if (el) { el.value = sw; listaWyboru(sw); } }
  else if (t.dataset.dwaDni) { const [dd, on] = t.dataset.dwaDni.split(':'); przelaczDwaDni(+dd, on === '1'); }
  else if (t.dataset.ocena) { const k = t.dataset.ocena.lastIndexOf(':'); ocen(t.dataset.ocena.slice(0, k), +t.dataset.ocena.slice(k + 1)); }
  else if (t.dataset.korZastosuj) { const [pp, dl] = t.dataset.korZastosuj.split(':'); zastosujKorekte(pp, +dl, false); }
  else if (t.dataset.korOdloz) { korekta[t.dataset.korOdloz].odloz = dodajDni(isoDzis(), 7); LS.set('korekta', korekta); Z([[['korekta', t.dataset.korOdloz], korekta[t.dataset.korOdloz]]]); rysuj(); pokazToast('Dam znać za tydzień'); }
  else if (t.dataset.korReset) { const pp = t.dataset.korReset; korekta[pp].kcal = 0; korekta[pp].od = null; korekta[pp].odloz = null; LS.set('korekta', korekta); Z([[['korekta', pp], korekta[pp]]]); rysuj(); pokazToast('Korekta wyzerowana. Plan przeliczony.'); }
  else if (t.dataset.wosoba) { wagaOsoba = t.dataset.wosoba; cialoNowy = true; rysuj(); }
  else if (t.dataset.importHist) importujHistorie(($('#imp-tekst') || {}).value || '');
  else if (t.dataset.wwidok) { wagaWidok = t.dataset.wwidok; cialoNowy = true; rysuj(); }
  else if (t.dataset.sito) { cialoSito = t.dataset.sito; rysuj(); }
  else if (t.dataset.zapiszObw) zapiszObw(t.dataset.zapiszObw);
  else if (t.dataset.usunObw) { const [pp, dd] = t.dataset.usunObw.split('|'), v = (obw[pp] || {})[dd]; if (v) { delete obw[pp][dd]; LS.set('obw', obw); Z([[['obw', pp, dd], undefined]]); rysuj(); pokazToast('Usunięto pomiary ciała', 'Cofnij', () => { obw[pp] = obw[pp] || {}; obw[pp][dd] = v; LS.set('obw', obw); Z(Object.entries(v).map(([k, q]) => [['obw', pp, dd, k], q])); rysuj(); }); } }
  else if (t.dataset.wzakres) { wagaZakres = +t.dataset.wzakres; rysuj(); }
  else if (t.dataset.wkstep) krokWagi(t.dataset.wkstep);
  else if (t.dataset.obdata) { const [pp, dl] = t.dataset.obdata.split(':'), di = $('#ob-d-' + pp); if (di) { if (dl !== 'x') { di.value = dodajDni(isoDzis(), -dl); $('#obw-' + pp).hidden = true; } else $('#obw-' + pp).hidden = false; odswiezObw(pp); if (dl === 'x') try { di.focus(); } catch (er) { /* nic */ } } }
  else if (t.dataset.wdata) { const [pp, dl] = t.dataset.wdata.split(':'), di = $('#wd-' + pp); if (di) { if (dl !== 'x') { di.value = dodajDni(isoDzis(), -dl); $('#wdw-' + pp).hidden = true; } else { $('#wdw-' + pp).hidden = false; } odswiezWpis(pp); if (dl === 'x') try { di.focus(); } catch (er) { /* nic */ } } }
  else if (t.dataset.zapiszWage) zapiszWage(t.dataset.zapiszWage);
  else if (t.dataset.usunWage) { const [pp, dd] = t.dataset.usunWage.split('|'), v = (waga[pp] || {})[dd]; if (v === undefined) return; delete waga[pp][dd]; LS.set('waga', waga); Z([[['waga', pp, dd], undefined]]); rysuj(); pokazToast(`Usunięto pomiar: ${kgTxt(v)} kg`, 'Cofnij', () => { waga[pp] = waga[pp] || {}; waga[pp][dd] = v; LS.set('waga', waga); Z([[['waga', pp, dd], v]]); rysuj(); }); }
  else if (t.dataset.wageProfil) { const pp = t.dataset.wageProfil, e = Object.entries(waga[pp] || {}).sort(); if (e.length) { profil[pp].waga = e[e.length - 1][1]; LS.set('profil', profil); Z([[['profil', pp], profil[pp]]]); rysuj(); } }
  else if (t.dataset.lodkat) { lodKat = t.dataset.lodkat; rysuj(); }
  else if ('dodaj' in t.dataset) oknoDodaj('jeden')
  else if (t.dataset.dodtryb) oknoDodaj(t.dataset.dodtryb)
  else if (t.dataset.dodu) { dodU = t.dataset.dodu; odswiezDodawanie(); }
  else if (t.dataset.dodq) { $('#dod-q').value = t.dataset.dodq; }
  else if (t.dataset.dodp) { $('#dod-p').value = t.dataset.dodp; const k = DB.produkty.get(t.dataset.dodp); if (k && ['g', 'ml', 'szt.', 'krom.', 'pusz.'].includes(k.u)) dodU = k.u; odswiezDodawanie(); $('#dod-q').focus(); }
  else if (t.dataset.stpak) { const [pp, uu, r] = t.dataset.stpak.split('|'); const m = naMiarePrzepisu(pp, uu, +r); zmienLodowke(pp, m.u, m.q); rysuj(); pokazToast(`Dodano opakowanie: ${pp} ${r} ${uu}` + (m.u !== uu ? ` (≈ ${fmtStan(m.q, m.u)})` : '')); }
  else if (t.dataset.stpm) { const [pp, uu, dl] = t.dataset.stpm.split('|'), cur = (lodowka[pp] || {})[uu] || 0, st = KROK_LOD(uu); zmienLodowke(pp, uu, +dl > 0 ? st : -Math.min(st, cur)); rysuj(); }
  else if (t.dataset.stanusun) { const [pp, uu] = t.dataset.stanusun.split('|'), byl = (lodowka[pp] || {})[uu] || 0; if (lodowka[pp]) { delete lodowka[pp][uu]; if (!Object.keys(lodowka[pp]).length) delete lodowka[pp]; } LS.set('lodowka', lodowka); Z([[['lodowka', pp, uu], undefined]]); wchlonKsiege(pp, uu); brakUsunProdukt(pp); rysuj(); pokazToast(`Usunięto: ${pp}`, 'Cofnij', () => { ustawLodowke(pp, uu, byl); rysuj(); }); }
  else if (t.id === 'dodajStan') dodajStanReczny();
  else if (t.id === 'zakPokaz') { LS.set('zakPokaz', isoDzis()); rysuj(); }
  else if (t.id === 'mamZapisz') zapiszMam();
  else if (t.id === 'szybkie') szybkieDodanie(($('#szybkie-tekst') || {}).value || '');
  else if (t.id === 'spont') oknoSpont();
  else if (t.dataset.przepisSpont) { const x = mozliwosci().find(m => m.d.id === t.dataset.przepisSpont); if (x) pokazPrzepis(garnekSpont(x.d, x.skala), true); }
  else if (t.dataset.spontGotuj) { const g = spontG, sn = snapStanu(); if (g) { for (const [pp, , q, uu] of skladGarnka(g)) if (lodowka[pp] && lodowka[pp][uu] != null) zmienLodowke(pp, uu, -zuzycieProd(pp, q, uu)); } spontWroc = false; spontG = null; $('#modal').hidden = true; rysuj(); toastCofnij('Składniki zdjęte z lodówki', sn); }
  else if (t.tagName === 'SUMMARY' && t.parentElement.dataset.zakdni !== undefined) { zakOtw = !t.parentElement.open; }
  else if (t.tagName === 'SUMMARY' && t.parentElement.dataset.zw) { zwOtw[t.parentElement.dataset.zw] = !t.parentElement.open; }
  else if (t.tagName === 'SUMMARY') { const d = +t.parentElement.dataset.d, sek = t.closest('[data-wk]'); otwartyTyg = sek ? sek.dataset.wk : plan.start; otwartyDzien = t.parentElement.open ? -1 : d; }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (/^wk-/.test(t.id || '')) odswiezWpis(t.id.slice(3));
  else if (/^ob-(ona|on)-/.test(t.id || '')) odswiezObw(t.id.split('-')[1]);
  else if (t.id === 'szukaj' && zmienCtx) listaWyboru(t.value);
  else if (t.id === 'poza-g') pozaPrzeliczSkan();
  else if (t.id === 'poza-n') { if (!pozaSkan) { pozaRecz = pozaRecz && !!t.value.trim(); pozaOdswiez(); } }
  else if (t.matches && t.matches('[data-poza-m]')) { pozaRecz = true; pozaPrzelicz(); }
  else if (t.matches && t.matches('[data-poza-x], [data-poza-os]')) pozaPrzelicz();
  else if (t.id === 'cena-szukaj') { const q = znorm(t.value.trim()); document.querySelectorAll('.cena-w').forEach(r => { r.hidden = !!q && !r.dataset.nm.includes(q); }); }
  else if (t.id === 'sk-prod' || t.id === 'sk-rozm' || t.id === 'sk-ile') odswiezSkan()
  else if (t.id === 'lod-szukaj') { lodSzukaj = t.value; filtrujLodowke(); }
  else if (t.id === 'dod-p' || t.id === 'dod-q') odswiezDodawanie()
  else if (t.id === 'szukaj-sp') { spontFiltr.q = t.value; listaSpont(); }
  else if (t.id === 'nowy-p') { const k = DB.produkty.get(t.value); if (k && $('#nowy-u')) $('#nowy-u').value = ['g', 'ml', 'szt.', 'krom.', 'pusz.'].includes(k.u) ? k.u : 'g'; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset && t.dataset.foto) { const f = t.files && t.files[0]; t.value = ''; dodajFoto(t.dataset.foto, f); return; }
  if (/^wd-/.test(t.id || '')) { odswiezWpis(t.id.slice(3)); return; }
  if (/^ob-d-/.test(t.id || '')) { odswiezObw(t.id.slice(5)); return; }
  przygotujTydzien(e);
  if (t.dataset.wdK !== undefined) { wd.skl[+t.dataset.wdK].kcal = Math.max(0, liczbaZ(t.value) || 0); t.value = wd.skl[+t.dataset.wdK].kcal; wd.skl[+t.dataset.wdK].znane = true; wdSuma(); return; }
  if (t.dataset.wdB !== undefined) { wd.skl[+t.dataset.wdB].bialko = Math.max(0, liczbaZ(t.value) || 0); t.value = wd.skl[+t.dataset.wdB].bialko; wdSuma(); return; }
  if (t.id === 'wd-typ') { wd.typ = t.value; wdSuma(); return; }
  if (t.id === 'sk-u') { odswiezSkan(); return; }
  if (t.dataset.korAuto) { korekta[t.dataset.korAuto].auto = t.checked; LS.set('korekta', korekta); Z([[['korekta', t.dataset.korAuto], korekta[t.dataset.korAuto]]]); return; }
  if (t.dataset.gotOdh !== undefined && got) { got.odhacz[t.dataset.gotOdh] = t.checked; const w = t.closest('.got-sk'); if (w) w.classList.toggle('ok', t.checked); return; }
  if (t.dataset.nb) {
    const [d, pp] = t.dataset.nb.split(':'), day = plan.dni[+d];
    day.nb = Object.assign({ ona: false, on: false }, day.nb); day.nb[pp] = t.checked;
    LS.set('plan', plan); Z([[['dni', +d, 'nb', pp], t.checked]]); otwartyDzien = +d; rysuj();
  }
  else if (t.dataset.tr) { const [d, p] = t.dataset.tr.split(':'); plan.dni[+d].tr[p] = t.checked; otwartyDzien = +d; LS.set('plan', plan); Z([[['dni', +d, 'tr', p], t.checked]]); rysuj(); }
  else if (t.dataset.shz) {
    const [d, pp] = t.dataset.shz.split(':'), day = plan.dni[+d];
    if (day && !!shakeZ(day, pp) !== t.checked) {
      przelaczShake(day, pp, t.checked);
      LS.set('plan', plan); Z([[['dni', +d, 'shz', pp], t.checked ? true : undefined], [['dni', +d, 'shzIle', pp], day.shzIle && day.shzIle[pp]]]); haptyka(); otwartyDzien = +d; rysuj();
    }
  }
  else if (t.dataset.zuz) {
    const [d, sl] = t.dataset.zuz.split(':'), g = window._w.garnki.find(x => x.slot === sl && x.porcje.some(q => q.d === +d));
    if (!g) return;
    zjedz(g, +d, t.checked);
    // ręczne odznaczenie minionego posiłku zapamiętuję, żeby nie zaznaczył się sam ponownie
    ustawNieZj(kluczZ(+d, sl), !t.checked && dodajDni(plan.start, +d) < isoDzis());
    otwartyDzien = +d; haptyka(); rysuj();
    if (t.checked && zakladka === 'dzis' && document.querySelector('.dz-hero.ok') && LS.get('konfetti', '') !== isoDzis()) { LS.set('konfetti', isoDzis()); konfetti(); }
    if (t.checked) zapytajSmak(g, +d);
  }
  else if (t.dataset.sp) {
    const v = liczbaIle(t.value, t.dataset.su);
    if (v >= 0) ustawLodowke(t.dataset.sp, t.dataset.su, v);
    rysuj();
  }
  else if (t.dataset.spontTyp) { spontFiltr.typ = t.value; listaSpont(); }
  else if (t.dataset.kup) {
    if (!t.checked) brakUsunProdukt(t.dataset.kup.slice(4));   // jednak nie kupione: nie ma czego później odejmować
    haptyka(10); zaznacz(t.dataset.kup.slice(4), t.checked); trasaZapis(t.dataset.kup, t.checked);
    const poz = t.closest('.zk-poz'), kart = poz.parentNode;
    poz.classList.toggle('kupione', t.checked);
    if (t.checked) kart.appendChild(poz);                              // odhaczone spada na koniec działu
    else { const pierwsze = kart.querySelector('.zk-poz.kupione'); kart.insertBefore(poz, pierwsze); }   // odznaczone wraca przed odhaczone
    zkLiczniki();
  }
});

// Aplikacja wznowiona innego dnia, niż ją odłożono, ma w pamięci wczorajsze dane: zanim minione posiłki zejdą same, pobieram wspólny plan od nowa
// (druga osoba mogła w tym czasie zmienić danie, pominąć posiłek albo ustawić wyjazd).
let ukrytoDnia = '';
function poUkryciuIPowrocie(ukryta) {
  if (ukryta) { ukrytoDnia = isoDzis(); return; }
  const S = window.Sync, inny_dzien = ukrytoDnia && ukrytoDnia !== isoDzis();
  ukrytoDnia = '';
  if (inny_dzien && S && S.kod && S.odswiez) S.odswiez();
}

// ---------- interfejs dla sync.js ----------
window.App = {
  stanDoChmury: () => ({ ...(wyjazd ? { wyjazd } : {}), profil, start: plan.start, dni: dniMapa(), odhaczone, oceny, rat, pozaBib, zakWlasne, wydatki, smakiOdz, waga, obw, lodowka, zuzyte, ...(autoOd ? { autoOd } : {}), nieZj, brak, zast: Object.fromEntries(Object.entries(ksWartosci()).map(([K, us]) => [K, Object.fromEntries(Object.entries(us).map(([pj, v]) => [pj, [v, v]]))])), inny: paczkaDoChmury(inny), poz: listyDoChmury(), wyklucz, korekta, mapaPar, pakiety, sesje, wlasneProd, kody, historia, trasa, wlasneDania, lodData, lodMroz, zamiennik }),
  zdalny(data) {
    const widziany = plan && plan.start;   // tydzień oglądany na tym telefonie
    const pierwszeZSerwera = !!(window.Sync && window.Sync.swieze && !window._poChmurze);
    if (pierwszeZSerwera) { window._poChmurze = true; window._migrPusz = false; }   // porządki jeszcze raz, już na danych z serwera
    archiwizuj(true);   // zanim dane z chmury nadpiszą ten telefon, zapisuję jego tygodnie
    const nowyProfil = data.profil && data.profil.ona && data.profil.on ? data.profil : profil;
    let nowyPlan = plan;
    if (data.start && data.dni) {
      const dni = [0, 1, 2, 3, 4, 5, 6].map(i => data.dni[i]);
      if (dni.every(Boolean)) { nowyPlan = { start: data.start, dni: dni.map(d => Object.assign({ ratio: {}, tr: { ona: false, on: false } }, d)) }; chmuraStart = data.start; LS.set('chmuraStart', chmuraStart); }
    }
    const noweOdh = data.odhaczone || {};
    const przed = stabilny({ profil, plan, odhaczone, oceny, rat, waga, obw, lodowka, zuzyte, inny, wyjazd, smakiOdz, wyklucz, brak, nieZj, wydatki, zakWlasne, sesje, wlasneDania });
    wyjazd = data.wyjazd && data.wyjazd.od && data.wyjazd.do ? data.wyjazd : null; LS.set('wyjazd', wyjazd);
    profil = nowyProfil; plan = nowyPlan; odhaczone = noweOdh;
    oceny = data.oceny || {}; rat = data.rat || {}; pozaBib = data.pozaBib || {}; zakWlasne = scalListe('zakWlasne', data); wydatki = poprawneWyd(scalListe('wydatki', data)); zuzyte = data.zuzyte || {}; ksiega = poprKs(data); lodowka = lodowkaZKsiega(data.lodowka || {}, ksiega); inny = paczkaZChmury(data.inny);
    autoOd = data.autoOd || null; nieZj = data.nieZj || {}; brak = data.brak || {}; LS.set('ksiega', ksiega); LS.set('autoOd', autoOd); LS.set('nieZj', nieZj); LS.set('brak', brak);
    wyklucz = scalListe('wyklucz', data); smakiOdz = scalListe('smakiOdz', data); LS.set('smakiOdz', smakiOdz); nazwyOdzywki();
    
    mapaPar = data.mapaPar || {}; pakiety = data.pakiety || {}; sesje = scalListe('sesje', data); historia = data.historia || []; trasa = data.trasa || {}; wlasneDania = scalListe('wlasneDania', data); zapamietajListy(); lodData = data.lodData || {}; lodMroz = data.lodMroz || {}; zamiennik = data.zamiennik || {}; LS.set('zamiennik', zamiennik); zastosujWlasneDania(); wlasneProd = data.wlasneProd || {}; kody = data.kody || {}; zastosujWlasne(); zastosujPakiety(); porzadki(migrujPuszki);
    korekta = { ona: Object.assign({ kcal: 0, od: null, hist: [] }, data.korekta && data.korekta.ona), on: Object.assign({ kcal: 0, od: null, hist: [] }, data.korekta && data.korekta.on) };
    waga = { ona: (data.waga && data.waga.ona) || {}, on: (data.waga && data.waga.on) || {} };
    obw = { ona: (data.obw && data.obw.ona) || {}, on: (data.obw && data.obw.on) || {} };
    porzadki(() => { migrujDania(); uporzadkujTygodnie(); migrujNazwy(); migrujUjemneStany(); przeniesOceny(data.smaki, data.ulubOs); });
    if (window.Sync && window.Sync.swieze) {
      try { autoZjedz(); } catch (e) { /* nie może blokować synchronizacji */ }   // zanim miniony tydzień zniknie z tego telefonu
      if (window.Sync.stan === 'polaczony' && window.Sync.transakcja && zlozKsiege(data).length) window.Sync.transakcja(zlozKsiege, true);
      if (window.Sync.stan === 'polaczony' && window.Sync.transakcja && zlozListy(data).length) window.Sync.transakcja(zlozListy, true);
    }
    // zmiana z drugiego telefonu nie przerzuca widoku na inny tydzień
    if (widziany && plan && plan.start !== widziany && inny && inny.start === widziany && tydzienZywy(widziany)) { const od = otwartyDzien; przelaczTydzien(); otwartyDzien = od; }
    if (stabilny({ profil, plan, odhaczone, oceny, rat, waga, obw, lodowka, zuzyte, inny, wyjazd, smakiOdz, wyklucz, brak, nieZj, wydatki, zakWlasne, sesje, wlasneDania }) === przed && !ekranCzekania && !pierwszeZSerwera) return;   // nic nowego (np. potwierdzenie własnej zmiany)
    LS.set('profil', profil); LS.set('plan', plan); LS.set('odhaczone', odhaczone);
    LS.set('wyklucz', wyklucz); LS.set('korekta', korekta); LS.set('mapaPar', mapaPar); LS.set('pakiety', pakiety); LS.set('sesje', sesje); LS.set('historia', historia); LS.set('trasa', trasa); LS.set('wlasneDania', wlasneDania); LS.set('lodData', lodData); LS.set('lodMroz', lodMroz); LS.set('wlasneProd', wlasneProd); LS.set('kody', kody);
    LS.set('oceny', oceny); LS.set('rat', rat); LS.set('pozaBib', pozaBib); LS.set('zakWlasne', zakWlasne); LS.set('wydatki', wydatki); LS.set('waga', waga); LS.set('obw', obw); LS.set('lodowka', lodowka); LS.set('zuzyte', zuzyte); LS.set('inny', inny);
    if (!$('#modal').hidden) { odroczone = true; return; }                        // nie zamykam otwartego przepisu
    if (zakladka === 'ustawienia' && !ekranStartowy && !ekranCzekania) return;    // nie kasuję wypełnianego formularza
    if ((zakladka === 'waga' || zakladka === 'lodowka') && document.activeElement && document.activeElement.matches('input, textarea, select')) return;
    rysuj();
  },
  syncZmiana() {
    const el = $('#sync-status');
    if (el) el.innerHTML = opisSync();
    pasekSync();
    if (ekranCzekania) return rysuj();
    const S = window.Sync;
    if (ekranStartowy && S && ((S.dostepny && !$('#dolacz')) || S.kod)) rysuj();
  }
};

// ---------- przycisk i gest „wstecz” telefonu ----------
// Każda otwarta warstwa (okno, tryb gotowania, podekran z „‹ Więcej”) ma jeden wpis w historii przeglądarki. „Wstecz” zamyka najwyższą warstwę
// zamiast wychodzić z aplikacji (w trybie gotowania tracisz inaczej postęp i timery). Liczba wpisów zawsze dopasowuje się do liczby otwartych warstw.
let histN = 0, histPomin = 0;
function warstwyOtwarte() { const m = $('#modal'), g = $('#gotuj'); return (m && !m.hidden ? 1 : 0) + (g && !g.hidden ? 1 : 0) + (window._podOtwarty ? 1 : 0); }
function histZgodnosc() {
  try {
    const cel = warstwyOtwarte();
    while (histN < cel) { history.pushState({ w: ++histN }, ''); }
    if (histN > cel) { histPomin = 1; const ile = histN - cel; histN = cel; history.go(-ile); }
  } catch (e) { /* historia niedostępna */ }
}
window.addEventListener('popstate', () => {
  if (histPomin > 0) { histPomin = 0; return; }                  // to my sami zdjęliśmy wpis po zamknięciu warstwy
  histN = Math.max(0, histN - 1);                                // użytkownik cofnął jeden wpis: zamykam najwyższą warstwę
  const pyt = document.getElementById('pytanie');
  if (pyt) { const b = pyt.querySelector('[data-pyt="0"]'); if (b) b.click(); }
  else if ($('#gotuj') && !$('#gotuj').hidden) zamknijGotowanie(false);
  else if ($('#modal') && !$('#modal').hidden) zamknijOkno();
  else if (window._podOtwarty) { zakladka = dokadWstecz(zakladka); rysuj(); }
  setTimeout(histZgodnosc, 40);                                  // warstwa mogła zostać (np. pytanie o działające timery): odtwarzam jej wpis
});
['#modal', '#gotuj'].forEach(sel => { const el = $(sel); if (el) new MutationObserver(histZgodnosc).observe(el, { attributes: true, attributeFilter: ['hidden'] }); });
{ const m = $('#modal'); if (m) { const f = () => document.documentElement.classList.toggle('okno-otwarte', !m.hidden); new MutationObserver(f).observe(m, { attributes: true, attributeFilter: ['hidden'] }); f(); } }   // otwarte okno: strona pod spodem nie przewija się i nie animuje
// ---------- własne okna zamiast confirm() i alert() ----------
function oknoDialogu(html, ok) {
  const pop = document.activeElement; let el = $('#pytanie'); if (el) el.remove();
  el = document.createElement('div'); el.id = 'pytanie'; el.className = 'pytanie'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'pyt-t');
  el.innerHTML = `<div class="pytanie-tlo" data-pyt="0"></div><div class="pytanie-box">${html}</div>`;
  const koniec = v => { document.removeEventListener('keydown', klaw, true); el.remove(); try { pop && pop.focus && pop.focus(); } catch (e) { /* nic */ } ok(v); };
  const klaw = e => { if (e.key === 'Escape') { e.stopPropagation(); koniec(false); } };
  el.addEventListener('click', e => { const b = e.target.closest('[data-pyt]'); if (b) { e.stopPropagation(); koniec(b.dataset.pyt === '1'); } });
  document.addEventListener('keydown', klaw, true);
  document.body.appendChild(el);
  const f = el.querySelector('[data-pyt="0"].btn') || el.querySelector('button'); if (f) f.focus();
}
function pytaj(tytul, tekst, et = 'Tak', grozne = true) {
  return new Promise(res => oknoDialogu(`<h2 id="pyt-t">${esc(tytul)}</h2>${tekst ? `<p class="mute">${esc(tekst)}</p>` : ''}<div class="pytanie-ak"><button class="btn" data-pyt="0">Anuluj</button><button class="btn ${grozne ? 'grozne' : 'glowny'}" data-pyt="1">${esc(et)}</button></div>`, res));
}
function pokazTekst(tytul, tekst) {   // gdy nie da się skopiować do schowka: tekst do ręcznego zaznaczenia
  oknoDialogu(`<h2 id="pyt-t">${esc(tytul)}</h2><textarea class="pytanie-tx" readonly rows="6">${esc(tekst)}</textarea><div class="pytanie-ak"><button class="btn glowny" data-pyt="0">Zamknij</button></div>`, () => {});
  const ta = $('#pytanie .pytanie-tx'); if (ta) { ta.focus(); ta.select(); }
}
window.pytaj = pytaj;
// ---------- aktualizacje aplikacji ----------
let swReg = null;
function pokazNowaWersja() {
  if ($('#nowa-wersja')) return;
  const d = document.createElement('div'); d.id = 'nowa-wersja'; d.className = 'nowa-wersja';
  d.setAttribute('role', 'status');
  d.innerHTML = `${IK_SYNC}<span>Jest nowa wersja aplikacji.</span><button class="btn maly" id="przeladuj">Odśwież</button><button class="nw-x" aria-label="Później">${IK.x}</button>`;
  document.body.appendChild(d);
  d.querySelector('.nw-x').onclick = () => d.remove();
}
// twarda aktualizacja: kasuje pamięć podręczną i service workera, po czym ładuje wszystko od nowa (dane planu zostają)
async function aktualizujApke() {
  // bez sieci nie wolno nic kasować: aplikacja przestałaby się otwierać. HEAD omija service workera, więc odpowiada tylko serwer.
  try {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 6000), r = await fetch('sw.js?siec=' + Date.now(), { method: 'HEAD', cache: 'no-store', signal: ac.signal }); clearTimeout(t);
    if (!r.ok) throw new Error('http ' + r.status);
  } catch (e) { pokazToast('Brak sieci, aktualizacja później. Nic nie usunięto.'); return; }
  try {
    if (window.caches) await Promise.all((await caches.keys()).filter(k => k !== 'biblioteki').map(k => caches.delete(k)));
    if (navigator.serviceWorker) await Promise.all((await navigator.serviceWorker.getRegistrations()).map(r => r.unregister()));
  } catch (e) { /* nic */ }
  location.reload();
}

// ---------- start ----------
(async function start() {
  try { await wczytajBaze(); }
  catch (e) { $('#view').innerHTML = '<p class="pusty">Nie udało się wczytać bazy dań. Sprawdź połączenie i odśwież.</p>'; return; }
  try { await Obr.wczytaj(); } catch (e) { /* zdjęcia są dodatkiem */ }   // własne zdjęcia dań
  try { rysuj(); }
  catch (e) {
    $('#view').innerHTML = '<p class="pusty">Zapisane dane są uszkodzone i aplikacja nie może ich wyświetlić.</p><p class="pusty"><button class="btn" id="napraw-dane" type="button">Wyczyść dane i uruchom od nowa</button></p>';
    const nb = $('#napraw-dane'); if (nb) nb.onclick = () => { if (!nb.dataset.pewny) { nb.dataset.pewny = '1'; nb.textContent = 'Na pewno? Dotknij jeszcze raz — dane z tego telefonu znikną'; return; } try { localStorage.clear(); } catch (x) { /* nic */ } location.reload(); };
    return;
  }
  try {
    const ks = window.caches ? (await caches.keys()).filter(k => /^plan-v\d+$/.test(k)).sort((a, b) => parseInt(a.slice(6)) - parseInt(b.slice(6))) : [], w = ks.pop() || '', st = LS.get('wersja', '');
    window._wersja = w; if (w) { if (st && st !== w) pokazToast('Zaktualizowano aplikację do wersji ' + w.replace('plan-', '') + '.'); LS.set('wersja', w); }
  } catch (e) { /* nic */ }
  // powrót do aplikacji (np. następnego dnia): minione posiłki schodzą z lodówki
  let dzienOst = isoDzis();
  document.addEventListener('visibilitychange', () => {
    poUkryciuIPowrocie(document.hidden);
    const ae = document.activeElement; if (document.hidden || !$('#modal').hidden || (ae && ae.matches('input, textarea, select'))) return;
    let n = 0; try { n = autoZjedz(); } catch (e) { /* nie może blokować aplikacji */ }
    if (n || isoDzis() !== dzienOst) { dzienOst = isoDzis(); rysuj(); }
  });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    // Aplikacja z ekranu głównego jest tylko wznawiana, nie ładowana od nowa — dlatego sama sprawdzam aktualizacje przy powrocie do niej.
    const mialKontroler = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!mialKontroler) return;                       // pierwsza instalacja: nie ma czego odświeżać
      const ae = document.activeElement;
      if (!$('#modal').hidden || (ae && ae.matches('input, textarea, select'))) pokazNowaWersja(); else location.reload();
    });
    navigator.serviceWorker.register('sw.js').then(reg => {
      swReg = reg;
      const sprawdz = () => reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => { if (!document.hidden) sprawdz(); });
      window.addEventListener('focus', sprawdz);
      setInterval(sprawdz, 10 * 60 * 1000);
    }).catch(() => {});
  }
})();
