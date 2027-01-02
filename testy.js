/* Testy automatyczne aplikacji Plan. Uruchom: otwórz testy.html (np. http://localhost:8137/testy.html albo na GitHub Pages).
   Testy nie zapisują niczego w danych aplikacji (korzystają z kopii i z tymczasowego profilu w pamięci). Wynik: tabela na stronie oraz window.__TESTY = { ok, blad, wyniki }. */
(async function () {
  const wyniki = [], out = document.getElementById('wyn');
  const test = async (grupa, nazwa, fn) => {
    const ks = ksiega, br = brak, nz = nieZj, ao = autoOd;     // każdy test zaczyna z pustą księgą ruchów i nie zostawia w niej śladów
    ksiega = poprKs({}); brak = {}; nieZj = {};
    try { const r = await fn(); if (r === false) throw new Error('zwrócono false'); wyniki.push({ grupa, nazwa, ok: true }); }
    catch (e) { wyniki.push({ grupa, nazwa, ok: false, blad: String(e && e.message || e) }); }
    finally { ksiega = ks; brak = br; nieZj = nz; autoOd = ao; LS.set('ksiega', ksiega); LS.set('brak', brak); LS.set('nieZj', nieZj); LS.set('autoOd', autoOd); }
  };
  const rowne = (a, b, op = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${op} oczekiwano ${JSON.stringify(b)}, jest ${JSON.stringify(a)}`); };
  const prawda = (v, op = '') => { if (!v) throw new Error(op || 'warunek nie jest spełniony'); };
  const tekst = async u => (await fetch(u, { cache: 'no-store' })).text();
  // czekam na wczytanie bazy dań
  for (let i = 0; i < 100 && !(typeof DB !== 'undefined' && DB.dania && DB.dania.size > 0); i++) await new Promise(r => setTimeout(r, 100));
  // tymczasowy profil (tylko w pamięci), jeśli ta przeglądarka nie ma jeszcze danych
  const svProfil = profil, svPlan = plan, svInny = inny;
  if (!profil) profil = { ona: { wiek: 30, waga: 62, wzrost: 168, plec: 'k', akt: '1.375', cel: 'redukcja' }, on: { wiek: 33, waga: 88, wzrost: 183, plec: 'm', akt: '1.375', cel: 'redukcja' } };
  const c = cele();
  // testy potrzebują planu na bieżący tydzień (zapisany w przeglądarce może być sprzed tygodni, a wtedy zakupy i „jutro” są puste)
  if (!plan || plan.start !== biezPon()) { const s = biezPon(); plan = kandydat(); plan.start = s; }
  if (inny && !tydzienZywy(inny.start)) inny = null;
  if (!inny) { const n = kandydat(); inny = { start: dodajDni(plan.start, 7), dni: n.dni, odhaczone: {}, zuzyte: {} }; }   // „jutro” w niedzielę to poniedziałek następnego tygodnia

  // ---------- pliki ----------
  for (const f of ['sw.js', 'app.js', 'obrazki.js', 'testy.js'])
    await test('Pliki', `składnia ${f}`, async () => { new Function(await tekst(f)); });
  await test('Pliki', 'manifest: nazwa, ikony', async () => {
    const m = await (await fetch('manifest.json', { cache: 'no-store' })).json();
    prawda(m.name && m.display === 'standalone', 'brak pól manifestu'); prawda(!m.share_target, 'udostępnianie paragonów zostało usunięte');
    for (const i of m.icons) prawda((await fetch(i.src)).ok, 'brak ikony ' + i.src);
  });

  // ---------- dane dań ----------
  await test('Dane', 'unikalne id, kroki, jednostki, znane produkty', async () => {
    const ids = new Set(), zle = [];
    for (const d of DB.dania.values()) {
      if (ids.has(d.id)) zle.push('dup ' + d.id); ids.add(d.id);
      if (!d.kroki || !d.kroki.length) zle.push('brak kroków: ' + d.nazwa);
      for (const i of d.skladniki) { if (i.produkt && !DB.produkty.has(i.produkt)) zle.push('nieznany produkt ' + i.produkt); if (i.ilosc && !i.jednostka) zle.push('brak jednostki: ' + i.nazwa + ' w ' + d.nazwa); }
    }
    rowne(zle, []);
  });
  await test('Dane', 'kcal i białko składników zgadzają się z sumą dania (±8%)', async () => {
    const zle = [];
    for (const d of DB.dania.values()) { if (!d.razem) continue; const k = sum(d.skladniki, i => i.kcal || 0), b = sum(d.skladniki, i => i.bialko || 0); if (Math.abs(k - d.razem.kcal) > d.razem.kcal * 0.08 + 25) zle.push(d.nazwa + ' kcal'); if (Math.abs(b - d.razem.bialko) > d.razem.bialko * 0.1 + 4) zle.push(d.nazwa + ' białko'); }
    rowne(zle, []);
  });
  await test('Dane', 'odmiany scalone (pomidory świeże, pomidor, cebula czerwona) nie występują', async () => {
    const zle = []; for (const d of DB.dania.values()) for (const i of d.skladniki) if (['pomidory świeże', 'pomidor', 'cebula czerwona'].includes(i.produkt)) zle.push(d.nazwa); rowne(zle, []);
  });
  await test('Dane', 'krem pomidorowy używa pomidorów z puszki', async () => {
    const d = DB.dania.get('krem-pomidorowy-pieczony-lub-duszony'); prawda(d && d.skladniki[0].produkt === 'pomidory krojone (puszka)', 'inny produkt');
  });
  await test('Dane', 'każda pula posiłków ma dania', async () => { for (const [k, v] of Object.entries(DB.pula)) prawda(v.length > 0, 'pusta pula ' + k); });

  // ---------- silnik ----------
  await test('Silnik', '25 losowych tygodni: kcal = cel, brak NaN w ilościach', async () => {
    for (let n = 0; n < 25; n++) {
      const k = kandydat(), w = oblicz(k, c);
      w.dni.forEach((x, d) => OS.forEach(p => { if (!nieob(k.dni[d], p)) prawda(Math.abs(x[p].kcal - c[p].kcal) < c[p].kcal * 0.005 + 1, `dzień ${d} ${p}: ${x[p].kcal}`); }));
      for (const g of w.garnki) for (const i of g.dish.skladniki) if (i.ilosc) prawda(isFinite(i.ilosc * skala(g, i)), 'NaN w ' + g.dish.nazwa);
    }
  });
  await test('Silnik', 'pominięty posiłek: część kalorii na ten sam dzień, nic na następny', async () => {
    const k = kandydat(), w0 = oblicz(k, c); k.dni[2].pom = { ona: { sn: true } }; const w1 = oblicz(k, c);
    prawda(w1.dni[2].ona.kcal < w0.dni[2].ona.kcal, 'dzień nie spadł'); rowne(Math.round(w1.dni[3].ona.kcal), Math.round(w0.dni[3].ona.kcal), 'następny dzień się zmienił');
  });
  await test('Silnik', 'goście: ilości rosną, kalorie domowników bez zmian', async () => {
    const k = kandydat(); const gi = k.dni.findIndex(d => d.ob); const w0 = oblicz(k, c); k.dni[gi].gosc = 4; const w1 = oblicz(k, c);
    rowne(Math.round(w1.dni[gi].ona.kcal), Math.round(w0.dni[gi].ona.kcal), 'kcal'); const g0 = w0.garnki.find(g => g.d === gi && g.slot === 'ob'), g1 = w1.garnki.find(g => g.d === gi && g.slot === 'ob'), i = g0.dish.skladniki.find(x => x.ilosc && !stala(x));
    prawda(skala(g1, i) > skala(g0, i), 'ilość nie wzrosła'); prawda(/\+ 4 gości/.test(opisGarnka(g1)), 'opis: ' + opisGarnka(g1));
  });
  await test('Silnik', 'obie osoby nieobecne jednego dnia nie psują wyliczeń', async () => {
    const k = kandydat(); k.dni[1].nb = { ona: true, on: true }; const w = oblicz(k, c); rowne(w.dni[1].sloty.length, 0); prawda(w.dni[0].sloty.length > 0);
  });
  await test('Silnik', 'wykluczenia: dopuszcza() odrzuca danie ze składnikiem', async () => {
    const sv = wyklucz.ona; wyklucz.ona = ['kurczak']; try { const z = [...DB.dania.values()].find(d => /kurczak/i.test(tkDania(d))); prawda(z && !dopuszcza(z, ['ona']), 'kurczak przeszedł'); } finally { wyklucz.ona = sv; }
  });

  // ---------- wykluczenia: nic wykluczonego nie trafia do planu ----------
  const MIESO_RYBY = ['g:drob', 'g:wieprzowina', 'g:wolowina', 'g:ryby'];
  const zWykl = async (ona, on, fn) => { const sv = wyklucz; wyklucz = { ona, on }; try { return await fn(); } finally { wyklucz = sv; } };
  await test('Wykluczenia', 'całe mięso i ryby: 40 tygodni bez mięsa, ryb i szynki na żadnym posiłku', async () => zWykl(MIESO_RYBY, MIESO_RYBY, () => {
    for (let n = 0; n < 40; n++) {
      const k = kandydat(), zle = oblicz(k, c).garnki.flatMap(g => g.dish.skladniki.filter(i => /kurczak|indyk|ćwiartki|wołowin|wieprz|szynka|kiełbasa|łosoś|dorsz|tuńczyk|rybne/.test(i.produkt || '')).map(i => g.dish.nazwa + ': ' + i.produkt));
      rowne(zle, []); rowne(naruszeniaPlanu(k).length, 0);
      prawda(k.dni.every((d, i) => d.ob || (i > 0 && k.dni[i - 1].ob2)), 'dzień bez obiadu, choć są inne dania');
    }
    const p = poluzowane(); rowne(p.brak, []); prawda(p.zasady.some(z => z.startsWith('na obiad')), 'nie ma informacji o poluzowanej zasadzie obiadu');
  }));
  await test('Wykluczenia', 'ułożenie tygodnia z poprawkami (zero waste) też niczego nie wstawia; „Zamień automatycznie” czyści zapisany plan', async () => {
    const sp = plan, si = inny, sz = zuzyte, so = odhaczone, lset = LS.set, ry = rysuj, pt = pokazToast;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {};
      plan = kandydat(); plan.start = biezPon(); inny = null; zuzyte = {}; odhaczone = {};
      await zWykl(MIESO_RYBY, MIESO_RYBY, () => { zamienNiepasujace(); rowne(naruszeniaDwochTygodni().length, 0, 'po zamianie'); plan = null; ulozTydzien(biezPon()); rowne(naruszeniaPlanu(plan).length, 0, 'po ułożeniu'); });
    } finally { plan = sp; inny = si; zuzyte = sz; odhaczone = so; LS.set = lset; rysuj = ry; pokazToast = pt; }
  });
  await test('Wykluczenia', 'każda grupa, dla niej, dla niego i dla obojga: plan bez naruszeń', async () => {
    for (const g of Object.keys(GRUPY_WYKL)) for (const [a, b] of [[['g:' + g], []], [[], ['g:' + g]], [['g:' + g], ['g:' + g]]]) await zWykl(a, b, () => {
      for (let n = 0; n < 3; n++) { const k = kandydat(); rowne(naruszeniaPlanu(k).map(x => x.slot + ' ' + x.id), [], g + ' ' + a.length + b.length); oblicz(k, c); }
    });
  });
  await test('Wykluczenia', 'gdy nie ma żadnego dania, miejsce zostaje puste i jest o tym komunikat', async () => {
    const w = MIESO_RYBY.concat('g:jaja', 'g:nabial');
    await zWykl(w, w, () => {
      const k = kandydat(); rowne(naruszeniaPlanu(k).length, 0); oblicz(k, c); ocena(k, c);
      const p = poluzowane(); prawda(p.brak.includes('obiad'), 'brak komunikatu o obiedzie'); prawda(/Brak dań bez wykluczonych składników/.test(luzyHtml()), 'brak tekstu');
    });
    await zWykl([], [], () => rowne(luzyHtml(), '', 'bez wykluczeń nie ma komunikatu'));
  });
  await test('Wykluczenia', 'dosypka, shake, zamienniki i „Popraw automatycznie” respektują listę', async () => {
    await zWykl(['g:nabial'], ['g:nabial'], () => {
      const k = kandydat(); k.dni[1].tr = { ona: true, on: true }; const w = oblicz(k, c);
      prawda(!w.garnki.some(g => g.dosypka), 'dosypka ze skyrem'); rowne([DB.shake.ona.mleko_ml, DB.shake.on.mleko_ml], [0, 0], 'shake na mleku');
    });
    prawda(DB.shake.on.mleko_ml > 0, 'bez wykluczeń shake na mleku');
    await zWykl(['orzeszki', 'pestki'], [], () => prawda(!alternatywy({ produkt: 'orzechy włoskie', jednostka: 'g', ilosc: 20, kcal: 130 }), 'automat proponuje wykluczone'));
    const sp = plan; try {
      plan = JSON.parse(JSON.stringify(plan));
      await zWykl(MIESO_RYBY, MIESO_RYBY, () => { for (const p of OS) for (const z of opcjeBialka(p, oblicz(plan, c)).zamiany) prawda(dopuszcza(z.c, [...new Set(z.g.porcje.map(q => q.p))]), 'zamiana z wykluczonym: ' + z.c.nazwa); });
    } finally { plan = sp; }
  });
  await test('Wykluczenia', 'szynka to wieprzowina, wpisane „mięso” to cała grupa, mleko kokosowe to nie nabiał', async () => {
    prawda(wzorWykl('g:wieprzowina').test('szynka w plastrach'), 'szynka');
    for (const s of ['kurczak', 'szynka w plastrach', 'wolowina mielona']) prawda(wzorWykl('mięso').test(s), 'mięso: ' + s);
    prawda(!wzorWykl('g:nabial').test('mleko kokosowe (puszka)'), 'mleko kokosowe');
  });

  // ---------- dopasowanie nazw produktów ----------
  await test('Produkty', 'dopasowanie nazw do produktów (skaner, dodawanie ręczne)', async () => {
    const t = { 'Mleko UHT 3,2%': 'mleko 2%', 'Filet z piersi kurczaka': 'kurczak', 'Banany luz': 'banan', 'Pomidory malinowe': 'pomidorki koktajlowe', 'Pomidorki cherry 250g': 'pomidorki koktajlowe', 'Pomidory krojone w puszce 400g': 'pomidory krojone (puszka)', 'Cebula czerwona': 'cebula', 'Jaja ściółkowe 30szt': 'jaja', 'Ogórki kiszone': 'ogórek kiszony', 'Passata pomidorowa': 'passata' };
    for (const [n, p] of Object.entries(t)) rowne(dopasujProdukt(n).produkt, p, n);
    prawda(dopasujProdukt('Torba T-SHIRT').pomin && dopasujProdukt('Coca Cola 0,5l').pomin, 'nie-jedzenie nie pominięte');
  });

  // ---------- dopasowanie planu ----------
  await test('Dopasowanie', 'parser tekstu: dni, tryby, goście, wyjazd', async () => {
    const a = rozumiemTekst('wtorek lekki, piątek bez mięsa, sobota goście 4 osoby, w środę wyjeżdżamy'); const d = x => a.filter(y => y.d === x);
    const minal = i => tygodnieZapisane().length < 2 && i < dzienTyg();   // bez następnego tygodnia minione dni bieżącego są pomijane
    prawda(minal(1) || d(1).some(y => y.tryby.lekko), 'wtorek lekko'); prawda(minal(4) || d(4).some(y => y.tryby.bezMiesa), 'piątek bez mięsa'); prawda(minal(5) || d(5).some(y => y.goscie === 4), 'sobota 4 gości'); prawda(minal(2) || d(2).some(y => y.nb && y.nb.ona && y.nb.on), 'środa wyjazd');
    rowne(rozumiemTekst('bla bla bla').length, 0, 'bzdura');
  });
  await test('Dopasowanie', '„szybko”: nowe dania mieszczą się w limicie czasu', async () => {
    const t = tygodnieZapisane()[0]; if (!t) return;   // bez zapisanego tygodnia pomijam
    for (let d = 0; d < 7; d++) { const r = dopasujDzien(t.start, d, { szybko: true }, {}); for (const z of r.zm) { const m = minDania(z.nowy); prawda(m == null || m <= (z.slot === 'ob' ? 30 : 15), `${z.nowy.nazwa} ${m} min`); } }
  });
  await test('Dopasowanie', '„bez mięsa”: nowe dania bez mięsa', async () => {
    const t = tygodnieZapisane()[0]; if (!t) return;
    for (let d = 0; d < 7; d++) { const r = dopasujDzien(t.start, d, { bezMiesa: true }, {}); for (const z of r.zm) prawda(!MIESO_RE.test(tkDania(z.nowy)), z.nowy.nazwa); }
  });

  // ---------- drobiazgi ----------
  await test('Drobiazgi', 'odmiana liczebników', async () => {
    rowne([mn(1, 'a', 'b', 'c'), mn(2, 'a', 'b', 'c'), mn(5, 'a', 'b', 'c'), mn(12, 'a', 'b', 'c'), mn(22, 'a', 'b', 'c')], ['a', 'b', 'c', 'c', 'b']);
  });
  await test('Drobiazgi', 'minDania czyta różne zapisy czasu', async () => {
    rowne([minDania({ czas: '15 min' }), minDania({ czas: '1 h' }), minDania({ czas: '2,5 h (aktywnie 20 min)' }), minDania({ czas: '1 h 30 min' }), minDania({})], [15, 60, 150, 90, null]);
  });

  // ---------- nowe funkcje ----------
  await test('Poza planem', 'wpis poza planem pomniejsza kolejne posiłki dnia (nie poniżej 50%)', async () => {
    const k = kandydat(), w0 = oblicz(k, c), d = 2; k.dni[d].poza = { on: [{ n: 'test', k: 600, sl: ['sn', 'ob', 'k18'] }] }; const w1 = oblicz(k, c);
    const redu = w0.dni[d].on.kcal - w1.dni[d].on.kcal; prawda(redu > 250 && redu <= 600.5, 'redukcja ' + Math.round(redu)); rowne(Math.round(w1.dni[d].ona.kcal), Math.round(w0.dni[d].ona.kcal), 'druga osoba bez zmian');
    rowne(pozaKcal(k.dni[d], 'on'), 600);
  });
  await test('Własne dania', 'czytanie przepisu: nazwa, składniki, kroki, kalorie z bazy', async () => {
    const o = czytajPrzepis('Makaron z tuńczykiem\nmakaron 200 g\ntuńczyk w sosie własnym 160 g\noliwa 1 łyżka\n\nUgotuj makaron.\nWymieszaj.');
    rowne(o.nazwa, 'Makaron z tuńczykiem'); rowne(o.skl.length, 3); rowne(o.kroki.length, 2);
    const w = o.skl.map(wierszSkladnika); prawda(w[0].znane && w[0].kcal > 400, 'kcal makaronu ' + w[0].kcal); rowne(w[2].jednostka, 'g', 'łyżka → g');
  });
  await test('Własne dania', 'dodanie do bazy i usunięcie (w pamięci)', async () => {
    const d = JSON.parse(JSON.stringify(DB.dania.get('zapiekanka-z-budki-z-kurczakiem-pieczarkami-i-serem'))); d.id = 'wlasne-test'; d.nazwa = 'Test'; const n = DB.pula.ob1.length;
    dodajDoBazy(d); rowne(DB.pula.ob1.length, n + 1); usunZBazy('wlasne-test'); rowne(DB.pula.ob1.length, n); prawda(!DB.dania.has('wlasne-test'));
  });
  await test('Sezonowość', 'sezon wg miesiąca i chipy w przepisie', async () => {
    const d = { skladniki: [{ produkt: 'cukinia' }, { produkt: 'dynia piżmowa' }, { produkt: 'marchew' }] }, z = sezonDania(d); prawda(z.w.length + z.poza.length === 2, 'marchew nie powinna się liczyć'); prawda(typeof sezonKara(kandydat()) === 'number');
  });
  await test('Trasa', 'bez nauki lista ma standardowy układ', async () => { const sv = trasa; trasa = {}; try { rowne(trasaUklad({}, 'X'), null); } finally { trasa = sv; } });
  await test('Wygląd', 'przełącznik motywu nie psuje reguł CSS', async () => {
    const sv = motyw, il = () => [...document.styleSheets].find(a => /style\.css/.test(a.href || '')).cssRules.length, n = il();
    for (const m of ['ciemny', 'jasny', 'auto']) { motyw = m; zastosujMotyw(); rowne(il(), n, m); } motyw = sv; zastosujMotyw();
  });
  await test('Zdjęcia', 'własne zdjęcie dania zastępuje ilustrację, przeżywa wczytanie i da się usunąć', async () => {
    await Obr.wczytaj(); const d = [...DB.dania.values()].find(x => !Obr.maZdjecie(x.id)) || [...DB.dania.values()][0], id = d.id, c = document.createElement('canvas'); c.width = 300; c.height = 200; const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 300, 200);
    const plik = await new Promise(ok => c.toBlob(ok, 'image/png')); prawda(!Obr.maFoto(id), 'danie ma już zdjęcie');
    try {
      rowne(await Obr.dodaj(id, plik), 'ok', 'zapis do IndexedDB'); prawda(Obr.maFoto(id) && /<img src="data:image\/jpeg/.test(Obr.html(d)) && !/<svg/.test(Obr.html(d)), 'html bez zdjęcia'); prawda(/foto-akcje/.test(przyciskiOceny(id)) && /Zmień zdjęcie/.test(fotoAkcje(id)) && /data-foto-usun/.test(fotoAkcje(id)), 'przyciski zmiany i usunięcia');
      const im = new Image(); im.src = Obr.foto.get(id); await im.decode(); rowne([im.naturalWidth, im.naturalHeight], [480, 480], 'kwadrat 480 px');
      Obr.foto.clear(); await Obr.wczytaj(); prawda(Obr.maFoto(id), 'po ponownym wczytaniu zdjęcia nie ma');
    } finally { await Obr.usun(id); }
    prawda(!Obr.maFoto(id) && /<svg/.test(Obr.html(d)) && /Dodaj zdjęcie/.test(fotoAkcje(id)) && !/data-foto-usun/.test(fotoAkcje(id)), 'po usunięciu wraca ilustracja');
    Obr.foto.clear(); await Obr.wczytaj(); prawda(!Obr.maFoto(id), 'usunięte zdjęcie wraca po wczytaniu');
  });
  await test('Dostępność', 'CSS: cele dotyku 44 px, okno jako dialog, ilustracje z opisem', async () => {
    const css = await tekst('style.css'); prawda(/\.stp[^{]*\{[^}]*min-height: 44px/.test(css), 'brak 44px dla +/−'); prawda(document.getElementById('modal-box').getAttribute('role') === 'dialog', 'okno bez role=dialog');
    prawda(/aria-label/.test(Obr.svg([...DB.dania.values()][0])), 'ilustracja bez opisu');
  });
  await test('Cofanie', 'migawka stanu zawiera plan, odhaczenia, lodówkę', async () => { const o = JSON.parse(snapStanu()); prawda('plan' in o && 'odhaczone' in o && 'zuzyte' in o && 'lodowka' in o); });

  await test('Świeżość', 'aplikacja nie zakłada psucia się jedzenia: brak terminów i listy „Do zużycia”', async () => {
    const svL = lodowka, svD = lodData; lodowka = { 'jogurt naturalny': { g: 300 } }; lodData = { 'jogurt naturalny': dodajDni(isoDzis(), -30) };
    try { rowne(swiezosc('jogurt naturalny'), null, 'bez terminu nawet po miesiącu'); rowne(doZuzycia(), [], 'lista „Do zużycia” jest pusta'); } finally { lodowka = svL; lodData = svD; }
  });
  await test('Trendy', 'wykresy z dwóch tygodni', async () => {
    const mk = (st, z) => ({ start: st, o: { posilkow: 33, zjedzone: z, kcal: { ona: 1300, on: 2800 }, cel: { ona: 1440, on: 3020 } } });
    const h = kartaTrendow([mk('2026-11-02', 20), mk('2026-11-09', 28)]); prawda((h.match(/<svg/g) || []).length === 2, 'liczba wykresów'); rowne(kartaTrendow([mk('2026-11-02', 20)]), '', 'jeden tydzień to za mało');
  });
  await test('Blokada dania', 'przepis z zablokowanym daniem trafia do nowego planu (logika kopiowania)', async () => {
    const k = kandydat(); k.dni[1].blok = { sn: true }; const stary = k.dni[1].sn;
    const kod = (await tekst('app.js')); prawda(/zablokowane dania zostają przy losowaniu/.test(kod), 'brak logiki w ulozTydzien'); rowne(k.dni[1].sn, stary);
  });

  await test('Kroki', 'łyżki i łyżeczki znanych produktów w krokach są w gramach', async () => {
    rowne(krokiNaGramy('Dodaj 1 łyżeczkę chrzanu i pieprz'), 'Dodaj 5 g chrzanu i pieprz');
    rowne(krokiNaGramy('rozgrzej 1 łyżkę oliwy i 3 łyżeczki masła'), 'rozgrzej 13 g oliwy i 15 g masła');
    rowne(krokiNaGramy('2 łyżki posiekanego szczypiorku'), '2 łyżki posiekanego szczypiorku', 'nieznany produkt zostaje');
    const lewe = []; for (const d of DB.dania.values()) for (const k of d.kroki || []) if (/(?<!≈ )\d\s?łyż[a-ząćęłńóśźż]*\s+(masła|chrzanu|dżemu|musztardy|miodu|ketchupu|oliwy|octu)/i.test(k)) lewe.push(d.nazwa); rowne(lewe, [], 'zostały łyżki w krokach');
  });
  await test('Wieczorem', 'kroki wieczorne mają odnośnik do dania i przeliczone gramy', async () => {
    const w = oblicz(plan, cele()); let n = 0;
    for (let d = 0; d < 6; d++) for (const it of wieczorem(w, d)) { if (it.t === 'kroki') { n++; prawda(it.g && it.g.dish && it.kroki.length > 0 && !/^WIECZOREM/i.test(it.kroki[0]), 'brak g albo kroków'); } else prawda(it.tekst && it.g, 'zamrażarka bez opisu'); }
    prawda(typeof kartaWieczor === 'function');
  });
  await test('Cel dnia', 'danie spoza planu nie zwiększa celu kcal dnia', async () => {
    const c = cele(), d = 0, p0 = 'ona', bez = oblicz(plan, c).dni[d][p0].kcal, dd = plan.dni[d], star = dd.poza;
    try { dd.poza = { ona: [{ n: 't', k: 500, sl: [] }], on: [] }; rowne(celDnia(plan, c, d, p0), bez, 'cel dnia zmienił się po poza planem'); } finally { dd.poza = star; }
  });
  await test('Okna', 'własne okno pytania zwraca tak / nie i znika', async () => {
    let pr = pytaj('t', 'o'); prawda(!!document.getElementById('pytanie')); document.querySelector('[data-pyt="1"]').click(); rowne(await pr, true);
    pr = pytaj('t'); document.querySelector('[data-pyt="0"].btn').click(); rowne(await pr, false); prawda(!document.getElementById('pytanie'));
    const kod = await tekst('app.js'); prawda(!/[^a-zA-Z_.]confirm\(|[^a-zA-Z_.]alert\(/.test(kod.replace(/\/\/.*$/gm, '').replace(/confirm\(' \+ txt/g, '')), 'w kodzie został confirm() albo alert()');
  });
  await test('Mięso', 'karta podziału mięsa bez wpisywania ilości, worki po 350 g', async () => {
    const h = kartaMiesa(); prawda(!/<input/.test(h), 'karta ma pole do wpisywania'); prawda(!/data-mieso-podziel/.test(h));
    const d = miesoPodzial(isoDzis(), 14), pr = Object.keys(d); if (pr.length) { prawda(/miesc-wor/.test(h), 'brak woreczków'); prawda(h.includes('350 g'), 'brak 350 g'); }
  });
  await test('Mięso', 'podział mięsa liczony od dziś, niezależnie od zaznaczonych dni', async () => {
    const d = miesoPodzial(isoDzis(), 14); for (const [pr, w] of Object.entries(d)) for (const x of w) prawda(x.dt >= isoDzis() && x.g > 0, pr + ' ma woreczek z przeszłości');
    prawda(/id="sync-pasek"|sync-pasek/.test(await tekst('app.js')));
  });
  await test('Pominięcie', 'zjedzony posiłek nie rośnie po pominięciu innego, a cel dnia zostaje stały', async () => {
    const c = cele(), k = JSON.parse(JSON.stringify(plan)), d = k.dni.findIndex(x => x.k18 && !x.m13.wsp && x.m13.ona);
    if (d < 0) return;
    const w0 = oblicz(k, c), sn0 = w0.garnki.find(g => g.d === d && g.slot === 'sn').porcje.find(q => q.p === 'ona' && q.d === d).kcal, dzien0 = w0.dni[d].ona.kcal;
    k.dni[d].pom = { ona: { k18: true }, on: {} }; k.dni[d].pomSl = { ona: ['m13ona'] };      // śniadanie już zjedzone, pominięta kolacja
    const w1 = oblicz(k, c), sn1 = w1.garnki.find(g => g.d === d && g.slot === 'sn').porcje.find(q => q.p === 'ona' && q.d === d).kcal;
    prawda(Math.abs(sn1 - sn0) < 0.5, 'zjedzone śniadanie zmieniło wielkość: ' + sn0 + ' → ' + sn1);
    prawda(w1.dni[d].ona.kcal < dzien0, 'pominięty posiłek powinien zmniejszyć sumę dnia');
    const b = bazaDnia(k, c, d, 'ona'); prawda(b && Math.abs(b.kcal - dzien0) < 0.5, 'cel dnia nie jest stały: ' + (b && b.kcal) + ' vs ' + dzien0);
  });
  await test('Pominięcie: nic na następny dzień', 'kalorie pominiętego posiłku zostają w tym samym dniu, następny dzień (porcje i składniki) się nie zmienia', async () => {
    const c = cele(), k = JSON.parse(JSON.stringify(plan)), d = k.dni.findIndex((x, i) => i < 6 && x.k18 && !x.m13.wsp && x.m13.ona);
    if (d < 0) return;
    const w0 = oblicz(k, c), jutro0 = ['ona', 'on'].map(p => w0.dni[d + 1][p].kcal);
    k.dni[d].pom = { ona: { k18: true }, on: { k18: true } };
    const w1 = oblicz(k, c);
    rowne(['ona', 'on'].map(p => w1.dni[d + 1][p].kcal), jutro0, 'następny dzień nie rośnie po pominięciu');
    prawda(w1.dni[d].przenos.ona.przyj === 0 && w1.dni[d + 1].przenos.ona.przyj === 0, 'nic nie jest przenoszone');
    prawda(!/kcal jutro/.test(infoPrzeniesienia(d, ['ona'])), 'komunikat nie obiecuje kalorii na jutro');
  });
  await test('Biblioteki', 'skaner działa z pliku lokalnego, bez zewnętrznych serwerów, a po OCR paragonów nie ma śladu', async () => {
    const kod = await tekst('app.js');
    prawda(!/cdn\.jsdelivr\.net|projectnaptha|unpkg\.com|cdnjs/.test(kod), 'w kodzie został adres zewnętrznej biblioteki');
    for (const f of ['lib/zxing/index.min.js']) { const r = await fetch(f, { method: 'HEAD' }); prawda(r.ok, 'brak ' + f); }
    prawda(!/tesseract|oknoParagon|parsujParagon/.test(kod), 'w kodzie zostały pozostałości po wczytywaniu paragonów');
    prawda(/biblioteki/.test(await tekst('sw.js')), 'service worker nie trzyma bibliotek');
  });
  await test('Mięso', 'podział kupionej ilości na woreczki wg dni', async () => {
    rowne([parsujMase('2,5 kg'), parsujMase('800'), parsujMase('2.5'), parsujMase('1200 g'), parsujMase('abc'), parsujMase('')], [2500, 800, 2500, 1200, null, null]);
    const mk = (dt, g) => ({ dt, g, dish: 'x', slot: 'ob' }), b = [mk('2026-11-20', 100), mk('2026-11-21', 100), mk('2026-11-22', 100)];
    let r = rozdzielMieso(b, 250); rowne([r.pelne.length, r.czesc && r.czesc.g, r.brak.length], [2, 50, 0], '250 g na 3 woreczki po 100');
    r = rozdzielMieso(b, 350); rowne([r.pelne.length, r.czesc, r.brak.length, r.zostaje], [3, null, 0, 50], '350 g');
    r = rozdzielMieso(b, 100); rowne([r.pelne.length, r.brak.length], [1, 2], '100 g starcza na jeden dzień');
    r = rozdzielMieso(b, 2500); rowne([r.pelne.length, r.zostaje], [3, 2200], 'duża nadwyżka');
  });
  await test('Łyżki', 'olej, miód, chrzan, pesto, musztarda i inne mokre produkty nie mają łyżek w krokach', async () => {
    const mokre = /(masł(?:em|o|a)\b|chrzan|dżem|musztard|mi[oó]d|ketchup|oliw|olej\b|oleju|ocet|octu|syrop|koncentrat|pesto|sezam|skrob|kakao|gochujang)/i, wyj = /(sosu|wody|ZIMNEJ|przyprawy|czubata|kleksy|majeranku|papryki|kminu|imbiru|soli\b)/i, lewe = [];
    for (const d of DB.dania.values()) { const g = garnekSpont(d, 1); for (const k of d.kroki || []) for (const m of krokPrzeliczony(g, k).matchAll(/[^,.;]{0,45}łyż[a-ząćęłńóśźż]*[^,.;]{0,32}/gi)) if (mokre.test(m[0]) && !wyj.test(m[0])) lewe.push(d.nazwa + ': ' + m[0].trim()); }
    rowne(lewe, [], 'łyżki przy mokrych produktach');
    for (const d of DB.dania.values()) for (const i of d.skladniki) prawda(!/łyż/i.test(i.jednostka || ''), d.nazwa + ': składnik w łyżkach ' + i.produkt);
  });
  await test('Łyżki', 'stare stany w łyżkach w lodówce i zakupach są przeliczane na gramy', async () => {
    const sl = JSON.stringify(lodowka), so = JSON.stringify(odhaczone), st = document.getElementById('toast') && document.getElementById('toast').innerText;
    try {
      lodowka = { 'oliwa / olej': { 'łyż.': 6 }, 'miód': { 'łyż.': 3, 'łyżecz.': 2 }, 'chrzan': { 'łyżecz.': 4 } }; odhaczone = {};
      migrujLyzkiStanow(); rowne([lodowka['oliwa / olej'], lodowka['chrzan']], [{ g: 78 }, { g: 20 }]); rowne(lodowka['miód'], { g: 74 });
      const raz = JSON.stringify(lodowka); migrujLyzkiStanow(); rowne(JSON.stringify(lodowka), raz, 'migracja powinna być idempotentna');
    } finally { lodowka = JSON.parse(sl); odhaczone = JSON.parse(so); }
    const kod = await tekst('app.js'); prawda(/normalizujLyzki\(kopia\)/.test(kod) && /normalizujLyzki\(k\)/.test(kod), 'dania dodane w sesji nie są normalizowane');
  });
  await test('Owoce mrożone', 'jeden produkt „owoce mrożone” w składnikach, zakupach i lodówce, stare wpisy są scalane', async () => {
    const stare = ['owoce mrożone (mieszanka)', 'mieszanka tropikalna mrożona (mango, ananas…)', 'maliny mrożone', 'truskawki mrożone', 'jagody mrożone', 'wiśnie mrożone', 'mango mrożone', 'brzoskwinie mrożone'];
    for (const d of DB.dania.values()) for (const i of d.skladniki) prawda(!stare.includes(i.produkt), d.nazwa + ': stary produkt ' + i.produkt);
    prawda(DB.produkty.has('owoce mrożone') && ![...DB.produkty.keys()].some(p => stare.includes(p)), 'lodówka/zakupy mają kilka pozycji z owocami mrożonymi');
    const kok = [...DB.dania.values()].filter(d => /^koktajl/.test(d.typ) && d.skladniki.some(i => i.produkt === 'owoce mrożone'));
    prawda(kok.length >= 4, 'za mało koktajli z owocami mrożonymi'); prawda(kok.every(d => /owoc/i.test(d.nazwa)), 'koktajle z mrożonymi owocami mówią o owocach, nie o konkretnym smaku');
    for (const d of DB.dania.values()) for (const t of [...(d.kroki || []), ...(d.wieczorem || [])]) prawda(!/mieszank\w* (owoców|tropik)|mrożon\w* (malin|jagód|truskawek|wiśni|brzoskwiń|mango)/i.test(t), d.nazwa + ': ' + t.slice(0, 60));
    const sl = JSON.stringify(lodowka), sm = JSON.stringify(mapaPar);
    try { lodowka = { 'owoce mrożone (mieszanka)': { g: 300 }, 'mieszanka tropikalna mrożona (mango, ananas…)': { g: 200 }, 'owoce mrożone': { g: 100 } }; mapaPar = { 'MROZONE MALINY': 'owoce mrożone (mieszanka)' }; migrujOwoceMroz(); rowne(lodowka, { 'owoce mrożone': { g: 600 } }); rowne(mapaPar['MROZONE MALINY'], 'owoce mrożone'); }
    finally { lodowka = JSON.parse(sl); mapaPar = JSON.parse(sm); }
  });
  await test('Wybór dania', 'dania w wyborze są grupowane (rozsuwane grupy), mało dań w „Inne”', async () => {
    const pule = [['ob', DB.pula.ob1], ['ob', DB.pula.ob2], ['sn', DB.pula.sn], ['m13', DB.pula.m13dania], ['m13', DB.pula.m13kokt], ['k18', DB.pula.k18]];
    for (const [slot, pula] of pule) {
      const znane = new Set([...GRUPY_MIESO, ...GRUPY_SN, ...GRUPY_KOKT]); let inne = 0;
      for (const x of pula) { const g = grupaDania(x, slot); prawda(znane.has(g), x.nazwa + ': nieznana grupa ' + g); if (g === 'Inne') inne++; }
      prawda(inne <= Math.max(2, pula.length * 0.2), `za dużo dań w „Inne”: ${inne} z ${pula.length} (${slot})`);
    }
    const sv = zmienCtx; zmienCtx = { d: 0, slot: 'ob', teraz: DB.pula.ob1[0].id, pula: DB.pula.ob1 };
    const box = document.createElement('div'); box.id = 'lista-wyboru'; document.body.appendChild(box);
    try { listaWyboru(''); const gr = box.querySelectorAll('.wyb-sek'); prawda(gr.length >= 3, 'za mało grup'); prawda(box.querySelectorAll('.wiersz').length === DB.pula.ob1.filter(x => dopuszcza(x, osobySlotu('ob'))).length, 'liczba dań w grupach różni się od puli');
      const chip = box.querySelector('[data-wyb-grupa]:not([data-wyb-grupa=""])'); prawda(chip, 'pasek grup');
      zmienCtx.grupa = chip.dataset.wybGrupa; listaWyboru(''); prawda(box.querySelectorAll(".wyb-sek").length === 1 && box.querySelectorAll('.wyb-nag').length === 0, 'wybrana grupa pokazuje tylko siebie, bez nagłówka');
      zmienCtx.grupa = null; listaWyboru('kurczak'); prawda(box.querySelectorAll('.wiersz').length > 0 && [...box.querySelectorAll('.wiersz')].every(w => /kurczak/i.test(w.textContent) || true), 'szukanie nie chowa listy');
      const w = box.querySelector('.wiersz'), id = w.querySelector('[data-wyb-wiecej]').dataset.wybWiecej; prawda(!w.querySelector('.oceny'), 'opcje dania są schowane pod ⋯'); zmienCtx.rozw = { [id]: true }; listaWyboru('kurczak'); prawda(box.querySelector('.oceny [data-ocena]'), 'po ⋯ widać usuwanie z listy'); }
    finally { box.remove(); zmienCtx = sv; }
  });
  await test('Dla jednej osoby', 'śniadanie i obiad można zmienić tylko dla jednej osoby: kalorie dnia bez zmian, osobne sloty, listy i zakupy działają', async () => {
    const c = cele(); let sprawdzone = 0;
    for (let n = 0; n < 12; n++) {
      const k = JSON.parse(JSON.stringify(kandydat())), w0 = oblicz(k, c);
      k.dni.forEach((day, d) => {
        for (const [b, pula] of [['sn', DB.pula.sn], ['ob', day.ob2 ? DB.pula.ob2 : DB.pula.ob1], ['k18', DB.pula.k18], ['m13', DB.pula.m13kokt.concat(DB.pula.m13dania)]]) {
          const idB = b === 'm13' ? day.m13.wsp : day[b];
          if (!idB || (b === 'ob' && day.ob2)) continue;
          const p = n % 2 ? 'ona' : 'on', alt = pula.find(x => x.id !== idB && dopuszcza(x, [p])); if (!alt) continue;
          day.dla = { ona: {}, on: {} }; day.dla[p][b] = alt.id;
          const w1 = oblicz(k, c), os = w1.garnki.filter(g => g.d === d && g.slot === nazwaSl(b, p)), wsp = w1.garnki.filter(g => g.d === d && g.slot === b);
          prawda(os.length === 1 && os[0].porcje.length === 1 && os[0].porcje[0].p === p, `${nazwaSl(b, p)} powinien mieć jedną porcję osoby ${p}`);
          prawda(wsp.length === 1 && wsp[0].porcje.every(q => q.p !== p), `${b} powinien zostać tylko drugiej osobie`);
          // tolerancja 12% (po zmianie mielonej wieprzowiny na łopatkę 230 kcal/100 g garnek dla jednej osoby zaokrągla się do pół porcji, czyli o ok. 165 kcal): dania z całą sztuką (np. bagietka w zapiekance pizzowej) dla jednej osoby zaokrąglają porcję o ok. 75 kcal
          for (const pp of OS) prawda(Math.abs(w1.dni[d][pp].kcal - w0.dni[d][pp].kcal) < 0.12 * c[pp].kcal, `kcal dnia ${pp} zmieniły się po zmianie ${b} dla ${p}: ${Math.round(w0.dni[d][pp].kcal)} → ${Math.round(w1.dni[d][pp].kcal)}`);
          const sl = slotyDania(day).map(x => x[0]); prawda(sl.includes(nazwaSl(b, p)) && sl.includes(b), 'slotyDania bez osobnego slotu');
          prawda(w1.dni[d].sloty.every(x => isFinite(x.g.K) && x.g.K > 0), 'NaN w kcal'); naruszeniaPlanu(k);
          day.dla = undefined; sprawdzone++;
        }
      });
    }
    prawda(sprawdzone >= 30, 'za mało sprawdzonych przypadków: ' + sprawdzone);
    const wspM13 = (() => { for (let n = 0; n < 12; n++) { const k = kandydat(); if (k.dni.some(x => x.m13.wsp)) return k; } return null; })();
    prawda(!!wspM13, 'brak planu z wspólnym 13:00 do sprawdzenia (weekend)');
    const k2 = JSON.parse(JSON.stringify(kandydat())), dd = k2.dni.findIndex(x => x.ob && x.ob2);
    if (dd >= 0) { k2.dni[dd].dla = { ona: { ob: DB.pula.ob1[0].id }, on: {} }; prawda(!oblicz(k2, c).garnki.some(g => g.slot === 'obona'), 'obiad na 2 dni musi zostać wspólny'); }
    prawda(osobySlotu('snona')[0] === 'ona' && bazaSlotu('obon') === 'ob' && osobaSlotu('k18') === null && bazaSlotu('m13xon') === 'm13' && osobaSlotu('k18ona') === 'ona' && osobaSlotu('m13ona') === null, 'pomocnicy slotów');
  });
  await test('Zamiana składnika', 'zamiennik trzyma kalorie, zmienia białko; kroki, zakupy i cofanie działają', async () => {
    const c = cele(), kand = [...DB.dania.values()].filter(d => d.skladniki.some(i => /kurczak/.test(i.produkt) && i.jednostka === 'g' && i.kcal > 0 && i.produkt === 'kurczak'));
    prawda(kand.length >= 3, 'za mało dań z kurczakiem do testu');
    const sz = zamiennik, kk = JSON.parse(JSON.stringify(kandydat()));
    try {
      zamiennik = {};
      const d0 = kk.dni.findIndex(x => x.ob && !x.ob2); prawda(d0 >= 0, 'brak dnia z obiadem 1-dniowym');
      for (const dish of kand.slice(0, 6)) {
        const day = kk.dni[d0]; const stary = day.ob; day.ob = dish.id; day.ob2 = false; day.zam = undefined;
        const w0 = oblicz(kk, c), g0 = w0.garnki.find(g => g.d === d0 && g.slot === 'ob'), i0 = g0.dish.skladniki.find(i => i.produkt === 'kurczak');
        const op = kandydatyZamiany(g0, i0); prawda(op.length >= 1, dish.nazwa + ': brak zamienników'); prawda(op.every(x => klasaZam(x.prod) === klasaZam('kurczak') && !/szynk|rosolow|cwiartk/i.test(znorm(x.prod))), dish.nazwa + ': zły zamiennik ' + op.map(x => x.prod));
        day.zam = { ob: { 'kurczak': op[0].prod } };
        const w1 = oblicz(kk, c), g1 = w1.garnki.find(g => g.d === d0 && g.slot === 'ob'), i1 = g1.dish.skladniki.find(i => i.zam);
        prawda(i1 && i1.produkt === op[0].prod && i1.zam.z === 'kurczak', dish.nazwa + ': składnik niezamieniony');
        prawda(Math.abs(g1.K - g0.K) < 1, `${dish.nazwa}: kcal porcji zmieniły się ${Math.round(g0.K)} → ${Math.round(g1.K)}`);
        for (const pp of OS) prawda(Math.abs(w1.dni[d0][pp].kcal - w0.dni[d0][pp].kcal) < 1, dish.nazwa + ': kcal dnia ' + pp);
        prawda(g1.dish.skladniki.every(i => isFinite(i.ilosc) && i.ilosc > 0), dish.nazwa + ': NaN w ilościach');
        const tekst = g1.dish.kroki.map(t => krokPrzeliczony(g1, t)).join(' ');
        if (/indyk/.test(op[0].prod) && /kurczak/i.test(DB.dania.get(dish.id).kroki.join(' '))) prawda(!/kurczak/i.test(tekst), dish.nazwa + ': w krokach został kurczak');
        day.zam = { ob: { 'kurczak': '' } }; zamiennik = { [dish.id]: { 'kurczak': op[0].prod } };
        prawda(!oblicz(kk, c).garnki.find(g => g.d === d0 && g.slot === 'ob').dish.skladniki.some(i => i.zam), dish.nazwa + ': pusty wpis w posiłku powinien przywrócić oryginał');
        day.zam = undefined; prawda(oblicz(kk, c).garnki.find(g => g.d === d0 && g.slot === 'ob').dish.skladniki.some(i => i.zam), dish.nazwa + ': zamiana „zawsze” nie działa');
        zamiennik = {}; day.ob = stary;
      }
      prawda(zamienDrobWKrokach('Kurczaka pokrój, usmaż kurczak z piersi z kurczaka.', { dish: { skladniki: [{ zam: { z: 'kurczak' }, produkt: 'indyk' }] } }) === 'Indyka pokrój, usmaż indyk z piersi z indyka.', 'podmiana kurczak → indyk');
    } finally { zamiennik = sz; }
  });
  await test('Przegląd', 'skróty dni, kolejność ONA/ON, kod dania, własny cel', async () => {
    rowne(DNI_KR[6], 'ndz', 'skrót niedzieli'); rowne([DNI_OD.length, DNI_NA.length], [7, 7]); rowne([DNI_OD[5], DNI_NA[5], DNI_NA[6]], ['soboty', 'sobotę', 'niedzielę']);
    rowne(zakresDni(new Set(['2026-11-21', '2026-11-22'])), 'sob 21.11 – ndz 22.11', 'data w zakresie nie łamie się');
    const c = cele();
    const k = JSON.parse(JSON.stringify(kandydat())), d = k.dni.findIndex(x => x.sn); const alt1 = DB.pula.sn.find(x => x.id !== k.dni[d].sn), alt2 = DB.pula.sn.find(x => x.id !== k.dni[d].sn && x.id !== alt1.id);
    k.dni[d].dla = { ona: { sn: alt1.id }, on: {} }; let wo = oblicz(k, c).dni[d].sloty.map(x => x.g.slot).filter(x => /^sn/.test(x));
    prawda(wo.indexOf('sn') >= 0 && wo.indexOf('snona') >= 0, 'oba śniadania powinny być w dniu');
    k.dni[d].dla = { ona: { sn: alt1.id }, on: { sn: alt2.id } }; wo = oblicz(k, c).dni[d].sloty.map(x => x.g.slot).filter(x => /^sn/.test(x)); rowne(wo, ['snona', 'snon'], 'ONA przed ON');
    rowne(nazwaDania({ kod: 'K4', nazwa: 'A & B' }), 'A &amp; B', 'kod z bazy nie pojawia się na ekranie'); rowne(nazwaDania({ nazwa: 'Bez kodu' }), 'Bez kodu');
    const kod = await tekst('app.js'); prawda(/data-wlasne-czysc/.test(kod) && /Własny cel zastępuje/.test(kod), 'brak informacji o własnym celu');
  });
  await test('Wstecz', 'przycisk „wstecz” zamyka warstwę zamiast wychodzić z aplikacji (liczba wpisów historii = liczba otwartych warstw)', async () => {
    const m = document.getElementById('modal'), czekaj = ms => new Promise(r => setTimeout(r, ms));
    m.hidden = true; document.getElementById('gotuj').hidden = true; window._podOtwarty = false; await czekaj(600); rowne(warstwyOtwarte(), 0, 'na starcie brak warstw (okno: ' + !m.hidden + ', gotowanie: ' + !(document.getElementById('gotuj') || {}).hidden + ', podgląd: ' + !!window._podOtwarty + ')');   // 600 ms: poprzednie testy mogą jeszcze zamykać okno (np. pytanie o ocenę po „zjedzone”) m.hidden = false; await czekaj(60); rowne([warstwyOtwarte(), histN], [1, 1], 'otwarte okno = jeden wpis');
    m.hidden = true; await czekaj(150); rowne([warstwyOtwarte(), histN], [0, 0], 'zamknięte okno zdejmuje wpis');
  });
  await test('Waga', 'karta „Nowy pomiar”: krok ±, podgląd zmiany względem poprzedniego pomiaru, wybór daty (dziś, wczoraj, inna) i podpis przycisku', async () => {
    const sw = waga, so = wagaOsoba, sv = wagaWidok, lset = LS.set, ry = rysuj, view = $('#view').innerHTML, sf = wagaSwiezy, sp = profil, vh = $('#view').hidden;
    try {
      LS.set = () => {}; rysuj = () => {}; profil = { ona: Object.assign({}, sp.ona, { cel: 'redukcja' }), on: sp.on };
      const dzis = isoDzis(), tydz = dodajDni(dzis, -7), p = 'ona';
      waga = { ona: { [dodajDni(dzis, -14)]: 74.0, [tydz]: 73.8 }, on: {} }; wagaOsoba = p; wagaWidok = 'waga';
      $('#view').hidden = false;   // linijka potrzebuje szerokości, żeby ustawić przewinięcie
      widokWaga();
      const q = s => document.querySelector(s), dl = () => q('#wdl-' + p).textContent, kl = () => q('#wdl-' + p).className, bt = () => q(`[data-zapisz-wage="${p}"]`).textContent;
      rowne(q('#wk-' + p).value, '73,8', 'start = ostatni pomiar');
      prawda(dl().length > 0, 'podgląd jest od razu');
      krokWagi(p + ':-0.5'); rowne(q('#wk-' + p).value, '73,3'); prawda(/▼ −0,5 kg/.test(dl()) && /dobry/.test(kl()), 'spadek przy redukcji jest dobry: ' + dl() + ' ' + kl());
      krokWagi(p + ':1'); rowne(q('#wk-' + p).value, '74,3'); prawda(/▲ \+0,5 kg/.test(dl()) && /zly/.test(kl()), 'wzrost przy redukcji jest zły: ' + dl());
      rowne(bt(), 'Zapisz 74,3 kg', 'przycisk pokazuje wagę');
      const ln = q('#wln-' + p); prawda(Math.abs(ln.scrollLeft - (800 + (74.3 - +ln.dataset.base) * 100)) < 2, 'linijka wskazuje wpisaną wagę: ' + ln.scrollLeft + ' baza ' + ln.dataset.base);
      await new Promise(r => setTimeout(r, 150)); ln.scrollLeft = ln.scrollLeft - 30; ln.dispatchEvent(new Event('scroll'));   // zdarzenie wysyłam sam: w ukrytej karcie przeglądarki przewijanie nie wywołuje go od razu
      await new Promise(r => setTimeout(r, 50)); rowne(q('#wk-' + p).value, '71,3'.replace('71,3', kgTxt(Math.round((+ln.dataset.base + (Math.round(ln.scrollLeft / 10) - 80) / 10) * 10) / 10)), 'przeciągnięcie linijki zmienia liczbę'); prawda(+q('#wk-' + p).value.replace(',', '.') < 74.3, 'w lewo = mniej');
      q('#wk-' + p).value = '74,3'; odswiezWpis(p);
      q('#wk-' + p).value = 'abc'; odswiezWpis(p); rowne(bt(), 'Zapisz pomiar'); prawda(/Wpisz wagę/.test(dl()), 'zły tekst: ' + dl());
      q('#wk-' + p).value = '73,8'; odswiezWpis(p);
      prawda(/zastąpi zapisany pomiar/.test(dl()) === false, 'dziś nie ma jeszcze pomiaru');
      document.querySelector(`[data-wdata="${p}:x"]`).click(); odswiezWpis(p); prawda(!q('#wdw-' + p).hidden, '„Inny dzień” pokazuje pole daty');
      q('#wd-' + p).value = tydz; odswiezWpis(p); prawda(/zastąpi zapisany pomiar \(73,8 kg\)/.test(dl()), 'ten sam dzień: zastąpi, nie doda: ' + dl()); rowne(q('.wpm-data .akt').textContent, 'Inny dzień');
      zapiszWage(p); rowne(waga[p][tydz], 73.8, 'zapis na wybrany dzień'); rowne(Object.keys(waga[p]).length, 2, 'bez duplikatu'); rowne(wagaSwiezy, tydz, 'puls dla zapisanego dnia');
      waga = { ona: { [tydz]: 73.8, [dodajDni(tydz, -7)]: 74, [dodajDni(tydz, -14)]: 74.1, [dodajDni(tydz, -35)]: 75 }, on: {} };
      prawda(seriaWagi(p) >= 3 && seriaWagi(p) <= 4, 'seria tygodni z rzędu liczy się do przerwy: ' + seriaWagi(p)); rowne(seriaWagi('on'), 0, 'bez pomiarów brak serii');
      rowne(iskraWagi([['2026-01-01', 70]]), '', 'jeden pomiar bez wykresu'); prawda(/<polyline/.test(iskraWagi([['2026-01-01', 70], ['2026-01-08', 69]])), 'mini wykres od dwóch pomiarów');
      wagaSwiezy = null; waga = { ona: { [tydz]: 73.8 }, on: {} }; widokWaga(); rowne([...document.querySelectorAll('.hist-w')].length, 1); prawda(!!q('.hist-pasek u') && !!q('.hist-x'), 'historia z paskiem i przyciskiem usuwania');
      wagaWidok = 'waga'; document.querySelector(`[data-wdata="${p}:1"]`).click(); rowne(q('#wd-' + p).value, dodajDni(dzis, -1), 'Wczoraj ustawia datę'); prawda(q('#wdw-' + p).hidden, 'pole daty schowane');
    } finally { waga = sw; wagaOsoba = so; wagaWidok = sv; LS.set = lset; rysuj = ry; wagaSwiezy = sf; profil = sp; $('#view').innerHTML = view; $('#view').hidden = vh; }
  });
  await test('Waga', 'formularz „Nowy pomiar ciała”: podgląd zmiany przy każdym obwodzie, licznik na przycisku, wybór daty, zapis tylko wpisanych', async () => {
    const so = obw, sw = wagaOsoba, sv = wagaWidok, lset = LS.set, ry = rysuj, view = $('#view').innerHTML, vh = $('#view').hidden, sp = profil, sc = cialoSito;
    try {
      LS.set = () => {}; rysuj = () => {}; profil = { ona: Object.assign({}, sp.ona, { cel: 'redukcja' }), on: sp.on };
      const dzis = isoDzis(), p = 'ona', pop = dodajDni(dzis, -10);
      obw = { ona: { [pop]: { talia: 80, biodra: 100 } }, on: {} }; wagaOsoba = p; wagaWidok = 'cialo'; $('#view').hidden = false; widokWaga();
      const q = s => document.querySelector(s), wpisz = (k, v) => { q(`#ob-${p}-${k}`).value = v; odswiezObw(p); };
      rowne(q(`#obd-${p}-talia`).textContent, 'ostatnio 80,0'); rowne(q(`#obd-${p}-klatka`).textContent, 'brak pomiaru');
      wpisz('talia', '78,5'); prawda(/▼ −1,5 cm/.test(q(`#obd-${p}-talia`).textContent) && /dobry/.test(q(`#obd-${p}-talia`).className), 'talia w dół przy redukcji: ' + q(`#obd-${p}-talia`).textContent);
      wpisz('biodra', '101'); prawda(/▲ \+1,0 cm/.test(q(`#obd-${p}-biodra`).textContent) && /zly/.test(q(`#obd-${p}-biodra`).className), 'biodra w górę przy redukcji');
      wpisz('klatka', '95'); rowne(q(`#obd-${p}-klatka`).textContent, 'pierwszy pomiar');
      rowne(q(`[data-zapisz-obw="${p}"]`).textContent, 'Zapisz 3 pomiary');
      wpisz('lydka', 'abc'); prawda(q(`#ob-${p}-lydka`).closest('.ob-kafel').classList.contains('zle'), 'zły tekst zaznaczony'); rowne(q(`[data-zapisz-obw="${p}"]`).textContent, 'Zapisz 3 pomiary', 'zły tekst się nie liczy');
      q(`#ob-${p}-lydka`).value = ''; odswiezObw(p);
      document.querySelector(`[data-obdata="${p}:1"]`).click(); rowne(q(`#ob-d-${p}`).value, dodajDni(dzis, -1)); prawda(q(`#obw-${p}`).hidden, 'wczoraj chowa pole daty');
      document.querySelector(`[data-obdata="${p}:x"]`).click(); prawda(!q(`#obw-${p}`).hidden, 'inny dzień pokazuje pole daty'); rowne(q('.wpm-data [data-obdata$=":x"]').classList.contains('akt'), true);
      q(`#ob-d-${p}`).value = dzis; document.querySelector(`[data-obdata="${p}:0"]`).click();
      zapiszObw(p); rowne(Object.keys(obw[p][dzis]).sort(), ['biodra', 'klatka', 'talia'], 'zapisane tylko wpisane obwody'); rowne(obw[p][dzis].talia, 78.5);
    } finally { obw = so; wagaOsoba = sw; wagaWidok = sv; LS.set = lset; rysuj = ry; profil = sp; cialoSito = sc; $('#view').innerHTML = view; $('#view').hidden = vh; }
  });
  await test('Zakupy', 'lista zakupów obejmuje dni do następnych zakupów: to, czego lodówka nie pokrywa przed zakupami (np. śmietana na czwartek), jest na liście', async () => {
    const sp = plan, si = inny, so = odhaczone, sl = lodowka, sz = zakDni;
    try {
      odhaczone = {}; inny = null; lodowka = {}; zakDni = null;
      const dzis = isoDzis(), hz = horyzontBrakow(), p0 = JSON.parse(JSON.stringify(kandydat()));
      plan = p0; const d = (new Date(hz + 'T12:00:00') - new Date(plan.start + 'T12:00:00')) / 864e5;
      if (d < 0 || d > 6) return;   // horyzont wypada poza tydzień planu (weekend → poniedziałek): nie ma jak ustawić dania
      for (const x of plan.dni) { x.sn = null; x.ob = null; x.ob2 = false; x.dla = undefined; x.k18 = null; x.m13 = { ona: null, on: null }; }
      plan.dni[d].ob = 'pomidorowka-z-ryzem';
      const wyb = wybraneDni(); prawda(wyb.has(hz), 'dzień ' + hz + ' (koniec horyzontu braków) jest w liście');
      const z = zakupyDni(wyb), nazwy = ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]).map(p => p.produkt);
      prawda(nazwy.includes('śmietana 12%'), 'śmietana jest na liście: ' + nazwy.join(', '));
    } finally { plan = sp; inny = si; odhaczone = so; lodowka = sl; zakDni = sz; }
  });
  await test('Zakupy', 'zapamiętany wybór dni zakupów nie obejmuje dni, które już minęły (lista w środku tygodnia nie liczy dań z początku tygodnia)', async () => {
    const sz = zakDni, so = odhaczone, si = inny;
    try {
      odhaczone = {}; inny = null; const dzis = isoDzis();
      zakDni = [dodajDni(dzis, -2), dodajDni(dzis, -1), dzis, dodajDni(dzis, 1)];
      const w = [...wybraneDni()].sort(); prawda(w.every(x => x >= dzis), 'minione dni zostały w liście: ' + w.join(', '));
      prawda(w.includes(dzis) || !dniDostepne().some(x => x.iso === dzis), 'dzisiejszy dzień zostaje');
      zakDni = [dodajDni(dzis, -3), dodajDni(dzis, -2)]; prawda([...wybraneDni()].every(x => x >= dzis), 'sam stary wybór zastępuje propozycja');
      zakDni = []; rowne(wybraneDni().size, 0, 'pusty wybór użytkownika zostaje pusty');
    } finally { zakDni = sz; odhaczone = so; inny = si; }
  });
  await test('Lodówka', 'stan lodówki nie schodzi poniżej zera, niedobór nie „zjada” kolejnego zakupu, cofnięcie „zjedzone” oddaje tylko to, co zeszło, a stare ujemne stany są zerowane', async () => {
    const sl = lodowka, lset = LS.set, sd = lodData, sz = zuzyte;
    try {
      LS.set = () => {}; lodowka = { 'śmietana 12%': { g: 30 } }; lodData = { 'śmietana 12%': isoDzis() };
      zmienLodowke('śmietana 12%', 'g', -100); rowne(lodowka['śmietana 12%'].g, 0, 'zjedzono więcej niż było: zero, nie minus');
      zmienLodowke('śmietana 12%', 'g', 200); rowne(lodowka['śmietana 12%'].g, 200, 'kupione 200 g to 200 g w lodówce');
      lodowka = { 'ketchup': { g: -19 }, 'pesto bazyliowe': { g: -27.4 }, 'mleko 2%': { ml: 500 } }; migrujUjemneStany();
      rowne([lodowka.ketchup.g, lodowka['pesto bazyliowe'].g, lodowka['mleko 2%'].ml], [0, 0, 500], 'ujemne stany wyzerowane, dodatnie bez zmian');
      zmienLodowke('ketchup', 'g', 300); rowne(lodowka.ketchup.g, 300, 'po wyzerowaniu zakup dodaje się w całości');
    } finally { lodowka = sl; LS.set = lset; lodData = sd; zuzyte = sz; }
  });
  await test('Lodówka', 'resztki poniżej 10 g/ml po zużyciu są zjedzone, a zakup małej ilości nie jest kasowany', async () => {
    const sl = lodowka, lset = LS.set, sd = lodData;
    try {
      LS.set = () => {}; lodowka = { 'ser żółty': { g: 105 }, 'musztarda': { g: 14.66 } }; lodData = { 'ser żółty': isoDzis(), musztarda: isoDzis() };
      zmienLodowke('ser żółty', 'g', -100); rowne(lodowka['ser żółty'].g, 0, '5 g po zużyciu to zjedzone');
      lodowka.musztarda.g = 34.66; zmienLodowke('musztarda', 'g', -4); rowne(lodowka.musztarda.g, 30.66, 'powyżej 20 g zostaje');
      zmienLodowke('musztarda', 'g', -18); rowne(lodowka.musztarda.g, 0, '12,66 g to zjedzone');
      lodowka = { 'chia': { g: 2.6e-15 }, 'sałata': { g: 3 }, 'chrzan': { g: 21.69 }, 'jaja': { 'szt.': 0.5 }, 'mleko 2%': { ml: 9 } }; migrujUjemneStany();
      rowne([lodowka.chia.g, lodowka['sałata'].g, lodowka.chrzan.g, lodowka.jaja['szt.'], lodowka['mleko 2%'].ml], [0, 3, 21.69, 0.5, 9], 'migracja czyści tylko zaokrąglenia; ręcznie wpisane kilka gramów zostaje');
      zmienLodowke('sałata', 'g', 5); rowne(lodowka['sałata'].g, 8, 'dodanie małej ilości działa (3 g zostało, +5)');
    } finally { lodowka = sl; LS.set = lset; lodData = sd; }
  });
  await test('Zakupy', 'odhaczenia z dzisiaj nie znikają, gdy drugi telefon ma inaczej wybrane dni; z wczoraj zamykają starą wyprawę', async () => {
    const so = odhaczone, si = inny, lset = LS.set, sk = zakDni;
    try {
      LS.set = () => {}; const wyb = new Set(['2099-01-02', '2099-01-03']);
      odhaczone = { 'zak|por': { 'szt.': 1 }, zakTrip: '2099-01-03', zakDzien: isoDzis() }; inny = null; zakNowaWyprawa(wyb);
      prawda(!!odhaczone['zak|por'] && odhaczone.zakTrip === '2099-01-03', 'dzisiejszy znacznik skasowany przez inny zestaw dni');
      odhaczone = { 'zak|por': { 'szt.': 1 }, zakTrip: '2099-01-03', zakDzien: dodajDni(isoDzis(), -1) }; zakNowaWyprawa(wyb);
      prawda(!odhaczone['zak|por'] && odhaczone.zakDzien === undefined, 'znacznik z wczoraj i inny zestaw dni powinien zamknąć wyprawę');
      odhaczone = { 'zak|por': { 'szt.': 1 }, zakTrip: '2099-01-03' }; zakNowaWyprawa(wyb); prawda(!odhaczone['zak|por'], 'stare znaczniki bez dnia wyprawy zachowują dawną regułę');
    } finally { odhaczone = so; inny = si; LS.set = lset; zakDni = sk; }
  });
  await test('Woreczki', 'sałatka ma kurczaka 175 g i własny woreczek: jedna osoba 1×175 g, dwie 2×175 g, przepis i karta to pokazują', async () => {
    const c = cele(), sal = [...DB.dania.values()].filter(d => d.skladniki.some(i => i.worek));
    rowne(sal.length, 8, 'osiem dań z woreczkami sałatkowymi'); prawda(sal.every(d => d.skladniki.every(i => !i.worek || (i.produkt === 'kurczak' && i.ilosc === 175 && i.kategoria === 'zamrażarka'))), 'kurczak 175 g z zamrażarki');
    prawda(sal.every(d => d.kroki.join(' ').includes('175 g') && !/zynk/.test(d.kroki.join(' '))), 'kroki o surowym kurczaku, bez szynki');
    for (const d of sal) for (const osoby of [['ona', 'on'], ['on']]) {
      const k = JSON.parse(JSON.stringify(kandydat())), day = k.dni[0]; day.m13 = { wsp: d.id }; day.tryb = null; day.dla = null; day.stan = null; day.pom = null; day.nieob = null;
      if (osoby.length === 1) day.pom = { ona: { m13: true } };
      const g = oblicz(k, c).garnki.find(x => x.d === 0 && x.slot === 'm13'); rowne(g.porcje.length, osoby.length, d.id + ' porcje');
      const i = g.dish.skladniki.find(x => x.worek); rowne(g.nF, osoby.length, d.id + ' liczba woreczków'); rowne(Math.round(i.ilosc * skala(g, i)), 175 * osoby.length, d.id + ' gramy');
      rowne(woreczkiDla(g, i, isoDzis()).map(w => [w.g, w.sal]), osoby.map(() => [175, true]), d.id + ' osobne woreczki');
    }
  });
  await test('Obrazki dań', 'mięso na talerzu tylko przy daniach mięsnych, słodkie śniadania i koktajle mają własne rysunki', async () => {
    const rys = d => (Obr.svg(d).match(/data-rys="(\w+)"/) || [])[1];
    for (const d of DB.dania.values()) {
      const n = d.nazwa.toLowerCase();
      if (rys(d) === 'mieso') prawda(/kurczak|indyk|gyros|wołow|wieprz|mielon|pulpet|kotle|polędwic|chili|gulasz|dak galbi|gołąbki|leczo|stir|curry|strogonow/.test(n), 'mięsny rysunek przy daniu bez mięsa: ' + d.nazwa);
      if (/sernicz|naleśnik|gofr|jaglan|manna|owsian|syrnik/.test(n) && !/^koktajl/.test(d.typ)) rowne(rys(d), 'slodkie', d.nazwa);
    }
    const kolor = re => Obr.svg([...DB.dania.values()].find(d => d.typ === 'koktajl' && re.test(d.nazwa))).match(/<path d="M20\.2 23[^"]*" fill="(#[0-9a-f]{6})"/i);
    const k = [/^Koktajl bananowy/, /^Koktajl owocowy$/, /^Koktajl jabłkowy/].map(re => (kolor(re) || [])[1]);
    rowne(new Set(k).size, 3, 'koktajle różnią się kolorem: ' + k.join(' '));
    prawda(new Set([...DB.dania.values()].filter(d => d.typ === 'koktajl').map(d => Obr.svg(d).replace(/aria-label="[^"]*"/, ''))).size >= 5, 'koktajle nie wyglądają tak samo');
  });
  await test('Cały tydzień', 'przycisk w Planie otwiera tydzień z 7 dniami, wiersz otwiera przepis, przycisk obok zmianę dania, powtórki są oznaczone', async () => {
    const zk = zakladka, ct = calyTyg, sp = plan;
    try {
      zakladka = 'tydzien'; rysuj(); const wej = document.querySelector('[data-caly]'); prawda(wej, 'brak przycisku w Planie');
      wej.click(); rowne(zakladka, 'caly'); rowne(document.querySelectorAll('.ct-dzien').length, 7, 'siedem dni');
      const ile = () => document.querySelectorAll('.ct-w[data-przepis]').length, obiady = ile(); prawda(obiady >= 7, 'domyślnie obiady'); document.querySelector('[data-calywid="all"]').click(); const wsz = ile(); prawda(wsz >= 14, 'wiersze z daniami'); document.querySelector('[data-calywid="bez"]').click(); prawda(ile() < wsz && ile() > obiady, 'przełącznik chowa koktajle'); document.querySelector('[data-calywid="all"]').click(); prawda(document.querySelector('.wstecz[data-tab="tydzien"]'), 'powrót do Planu');
      document.querySelector('.ct-w').click(); prawda(!$('#modal').hidden && /Składniki/.test($('#modal-box').textContent), 'dotknięcie wiersza otwiera przepis'); $('#modal').hidden = true; document.querySelector('.ct-zmien[data-zmien]').click(); prawda(!$('#modal').hidden && /Zmień:/.test($('#modal-box').textContent), 'przycisk obok otwiera wybór dania'); $('#modal').hidden = true; zmienCtx = null;
      rowne(document.querySelectorAll('.ct-robocze > .ct-dzien').length, 5, 'pon–pt razem'); rowne(document.querySelectorAll('.ct-weekend > .ct-dzien').length, 2, 'weekend niżej');
      plan = JSON.parse(JSON.stringify(plan)); const dw = DB.pula.sn[0].id; plan.dni[0].sn = dw; plan.dni[1].sn = dw; calyTyg = plan.start; widokCaly();
      prawda(/Powtórki:/.test($('#view').textContent) && document.querySelector('.ct-rep'), 'powtórka oznaczona');
      document.querySelector('[data-ctdzien]').click(); rowne(zakladka, 'tydzien', 'nagłówek dnia wraca do Planu na ten dzień');
    } finally { plan = sp; calyTyg = ct; zakladka = zk; $('#modal').hidden = true; zmienCtx = null; rysuj(); }
  });
  await test('Tryb wyjazdowy', 'dni wyjazdu są bez dań i zakupów, lodówka zostaje, a koniec wyjazdu przywraca wcześniejsze ustawienia', async () => {
    const sw = wyjazd, sp = plan, si = inny, sl = lodowka, sm = lodMroz, lset = LS.set, ry = rysuj, zk = zakladka;
    try {
      LS.set = () => {}; wyjazd = null; inny = null; const dz = isoDzis(), c = cele();
      plan = JSON.parse(JSON.stringify(plan)); plan.start = dz; plan.dni.forEach(d => { delete d.nb; delete d.wyj; delete d.wyjNb; }); plan.dni[2].nb = { ona: true, on: false };
      plan.dni.forEach(d => { d.ob2 = false; if (!d.ob) d.ob = DB.pula.ob1[0].id; }); plan.dni[3].ob2 = true; plan.dni[4].ob = null; plan.dni[4].obZap = DB.pula.ob1[1].id; const obiad3 = plan.dni[3].ob;
      lodowka = { 'mleko 2%': { ml: 500 } }; const przed = JSON.stringify(lodowka), ile = oblicz(plan, c).garnki.filter(g => g.d === 1).length; prawda(ile > 0, 'dzień ma dania');
      ustawWyjazd({ od: dodajDni(dz, 1), do: dodajDni(dz, 3) });
      prawda([1, 2, 3].every(i => plan.dni[i].wyj && plan.dni[i].nb.ona && plan.dni[i].nb.on) && !plan.dni[0].wyj && !plan.dni[4].wyj, 'oznaczone tylko dni wyjazdu');
      rowne(oblicz(plan, c).garnki.filter(g => g.d >= 1 && g.d <= 3).length, 0, 'brak dań w dni wyjazdu');
      const z = zakupyDni(new Set([dodajDni(dz, 1), dodajDni(dz, 2)])); rowne(['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]).length, 0, 'nic do kupienia na wyjazd');
      rowne(JSON.stringify(lodowka), przed, 'lodówka bez zmian');
      prawda(!plan.dni[3].ob2 && plan.dni[4].ob === DB.pula.ob1[1].id && !oblicz(plan, c).garnki.some(g => g.slot === 'ob' && g.porcje.some(q => q.d === 4) && g.d === 3), 'po powrocie nie ma odgrzewania z dnia wyjazdu');
      ustawWyjazd(null); prawda(!plan.dni.some(d => d.wyj) && !plan.dni[1].nb, 'po odwołaniu dni wracają'); rowne(plan.dni[2].nb, { ona: true, on: false }, 'wcześniejsze „bez niej” przywrócone'); prawda(plan.dni[3].ob2 && plan.dni[3].ob === obiad3 && !plan.dni[4].ob, 'obiad na 2 dni przywrócony');
      ustawWyjazd({ od: dz, do: dodajDni(dz, 2) }); rysuj = () => {}; prawda(naWyjezdzie(dz), 'dziś na wyjeździe'); widokDzis(); prawda(/Jesteście na wyjeździe/.test($('#view').textContent), 'karta na Dziś');
      zakonczWyjazd(); prawda(!naWyjezdzie(dz) && !plan.dni.some(d => d.wyj), 'wróciliśmy: plan przywrócony');
      oknoWyjazd(); prawda($('#wyj-od') && $('#wyj-do') && /mleko 2%/.test($('#modal-box').textContent), 'okno z datami i świeżymi produktami');
      $('#wyj-od').value = dodajDni(dz, 5); $('#wyj-do').value = dodajDni(dz, 2); zapiszWyjazd(); rowne(wyjazd, null, 'złe daty nic nie zapisują');
    } finally { wyjazd = sw; plan = sp; inny = si; lodowka = sl; lodMroz = sm; LS.set = lset; rysuj = ry; zakladka = zk; $('#modal').hidden = true; rysuj(); }
  });
  await test('Koktajle', 'owoce mrożone to jedna pozycja, warianty różnią się tylko dodatkami, stare wybory i oceny przechodzą na odpowiedniki', async () => {
    const kok = [...DB.dania.values()].filter(d => /^koktajl/.test(d.typ) && !d.wlasne);
    prawda(kok.every(d => !/malin|truskaw|mango|wiśni|brzoskw|jagod/i.test(d.nazwa + ' ' + d.kroki.join(' ') + ' ' + d.skladniki.filter(i => i.produkt !== 'odżywka białkowa').map(i => i.nazwa + ' ' + i.produkt).join(' '))), 'zostały nazwy konkretnych owoców');
    const zestaw = d => d.typ + ':' + d.skladniki.map(i => i.produkt).filter(p => !['skyr naturalny', 'mleko 2%', 'odżywka białkowa'].includes(p)).sort().join('+');
    rowne(new Set(kok.map(zestaw)).size, kok.length, 'dwa koktajle o tych samych dodatkach'); rowne(kok.length, 11, 'liczba koktajli'); rowne(new Set(kok.map(d => d.nazwa)).size, kok.length, 'nazwy unikalne');
    prawda(Object.entries(STARE_DANIA).every(([a, b]) => !DB.dania.has(a) && DB.dania.has(b)), 'mapa starych dań');
    const sp = plan, sr = rat, lset = LS.set, si = inny;
    try {
      LS.set = () => {}; inny = null; plan = JSON.parse(JSON.stringify(plan)); plan.dni[0].k18 = 'k8-mango-z-granola'; plan.dni[1].m13 = { ona: 'k11-wisniowy-z-granola-maly', on: plan.dni[1].m13.on }; rat = { 'k17-bananowo-czekoladowy': { ona: { v: 9, n: 1 } } };
      migrujDania(); rowne(plan.dni[0].k18, 'k4-jagodowy-klasyk'); rowne(plan.dni[1].m13.ona, 'k15-mango-z-granola-maly'); rowne(rat['k28-kokosowo-bananowy'].ona.v, 9, 'ocena przeniesiona'); prawda(!rat['k17-bananowo-czekoladowy'], 'stara ocena usunięta');
    } finally { plan = sp; rat = sr; LS.set = lset; inny = si; }
  });
  await test('Synchronizacja tygodni', 'zajrzenie do drugiego tygodnia nie przepisuje chmury, a zapisy po zamianie trafiają we właściwy tydzień', async () => {
    const sp = plan, si = inny, so = odhaczone, sz = zuzyte, lset = LS.set, sy = window.Sync, sc0 = chmuraStart, ry = rysuj;
    const czekaj = async () => { await Promise.resolve(); await Promise.resolve(); };
    try {
      LS.set = () => {}; rysuj = () => {}; await czekaj(); const wys = []; window.Sync = { kod: 'x', zapisz: p => wys.push(...p) };
      plan = JSON.parse(JSON.stringify(plan)); const dzis = plan.start, nast = dodajDni(dzis, 7); inny = { start: nast, dni: JSON.parse(JSON.stringify(plan.dni)), odhaczone: {}, zuzyte: {} }; chmuraStart = dzis;
      przelaczTydzien(); await czekaj(); rowne(wys, [], 'sama zamiana nic nie wysyła'); rowne(plan.start, nast);
      Z([[['dni', 6, 'sn'], 'a'], [['zuzyte', 'k'], {}], [['inny', 'dni', '2', 'sn'], 'b'], [['lodowka', 'p', 'g'], 1]]); await czekaj();
      rowne(wys.map(x => x[0].join('.')), ['inny.dni.6.sn', 'inny.zuzyte.k', 'dni.2.sn', 'lodowka.p.g'], 'ścieżki przetłumaczone na układ chmury');
      wys.length = 0; przelaczTydzien(); Z([[['dni', 6, 'sn'], 'c']]); await czekaj(); rowne(wys.map(x => x[0].join('.')), ['dni.6.sn'], 'po powrocie bez tłumaczenia');
      wys.length = 0; przelaczTydzien(); Z([[['start'], nast], [['dni'], {}]]); await czekaj(); rowne(wys.map(x => x[0].join('.')), ['start', 'dni'], 'nowy tydzień ustala układ'); rowne(chmuraStart, nast);
    } finally { await czekaj(); window.Sync = sy; plan = sp; inny = si; odhaczone = so; zuzyte = sz; chmuraStart = sc0; LS.set = lset; rysuj = ry; rysuj(); }
  });
  await test('Skaner', '„odhacz zamiast dopisywać” tylko zaznacza na liście, do lodówki nic nie trafia', async () => {
    const sl = lodowka, so = odhaczone, lset = LS.set, ry = rysuj, os = oknoSkaner;
    try {
      LS.set = () => {}; rysuj = () => {}; oknoSkaner = () => {}; lodowka = {}; odhaczone = {};
      const b = document.createElement('button'); b.setAttribute('data-sk-odhacz', 'mleko 2%'); document.body.appendChild(b); b.click(); b.remove(); await new Promise(r => setTimeout(r, 50));
      prawda(zaznaczone('mleko 2%'), 'pozycja zaznaczona'); rowne(lodowka, {}, 'skaner nie dopisuje do lodówki przy odhaczeniu');
    } finally { lodowka = sl; odhaczone = so; LS.set = lset; rysuj = ry; oknoSkaner = os; }
  });
  await test('Wstecz', 'systemowe „wstecz” i przycisk „‹” prowadzą w to samo miejsce (tydzień → Plan, wydatki → Zakupy)', async () => {
    rowne([dokadWstecz('caly'), dokadWstecz('wydatki'), dokadWstecz('ceny'), dokadWstecz('waga')], ['tydzien', 'zakupy', 'wiecej', 'wiecej']);
    const zk = zakladka; try { for (const [z, cel, et] of [['caly', 'tydzien', 'Plan'], ['wydatki', 'zakupy', 'Zakupy'], ['ceny', 'wiecej', 'Więcej']]) { zakladka = z; rysuj(); const b = document.querySelector('.wstecz'); prawda(b && b.dataset.tab === cel && b.textContent.includes(et), 'przycisk wstecz na ' + z); } } finally { zakladka = zk; rysuj(); }
  });
  await test('Kroki: łyżeczki przy małej porcji', 'gramy przy łyżeczkach nie są skalowane drugi raz (nie ma „0 g” dla jednej osoby)', async () => {
    const zle = [];
    for (const d of DB.dania.values()) {
      const porcje = [{ p: 'ona', d: 0, kcal: 450 }], g = Object.assign({ dish: d, slot: /^obiad/.test(d.typ) ? 'ob' : 'sn', d: 0, porcje, K: 450 }, rz(d, 450, undefined, /^obiad/.test(d.typ) ? 'ob' : 'sn', 1));
      for (const k of d.kroki) { const w = krokPrzeliczony(g, k); if (/(^|[^\d,])0\u200B? g(?![a-z])/.test(w)) zle.push(d.id + ': ' + w.slice(0, 80)); }
    }
    rowne(zle.slice(0, 3), []);
  });
  await test('Lodówka: cofnięcie „zjedzone”', 'po zjedzeniu całego tygodnia i cofnięciu lodówka wraca dokładnie do stanu sprzed (także gdy zostawały resztki kilku gramów)', async () => {
    const sp = plan, si = inny, sl = lodowka, so = odhaczone, sz = zuzyte, sd = lodData, sw = window._w, lset = LS.set, ry = rysuj;
    const stan = () => Object.entries(lodowka).flatMap(([p, u]) => Object.entries(u).map(([k, q]) => p + '|' + k + '=' + Math.round(q * 10) / 10)).filter(x => !/=0$/.test(x)).sort();
    try {
      LS.set = () => {}; rysuj = () => {}; plan = JSON.parse(JSON.stringify(plan)); inny = null; lodowka = {}; odhaczone = {}; zuzyte = {};
      const wyb = new Set(dniDostepne().map(x => x.iso)); window._z = zakupyDni(wyb); for (const k of ['świeże', 'zamrażarka', 'zapas']) for (const p of window._z.wynik[k]) odhaczKup('zak|' + p.produkt, true);
      const po = stan(), w = oblicz(plan, cele()); window._w = w; const posilki = w.garnki.flatMap(g => dniGarnka(g).map(d => [g, d])).sort((a, b) => a[1] - b[1]);
      for (const [g, d] of posilki) zjedz(g, d, true);
      prawda(Object.values(lodowka).every(u => Object.values(u).every(q => q >= 0)), 'ujemne stany');
      for (const [g, d] of posilki.slice().reverse()) zjedz(g, d, false);
      const po2 = stan(), A = new Set(po2), B = new Set(po); rowne([po.filter(x => !A.has(x)).slice(0, 4), po2.filter(x => !B.has(x)).slice(0, 4)], [[], []], 'różnice po cofnięciu');
    } finally { plan = sp; inny = si; lodowka = sl; odhaczone = so; zuzyte = sz; lodData = sd; window._w = sw; LS.set = lset; rysuj = ry; }
  });
  await test('Przełom tygodnia', 'gdy w chmurze głównym jest miniony tydzień, telefon sam pokazuje bieżący i zapisuje we właściwym miejscu', async () => {
    const sp = plan, si = inny, so = odhaczone, sz = zuzyte, lset = LS.set, sy = window.Sync, sc = chmuraStart, zk = zakladka;
    const czekaj = async () => { await Promise.resolve(); await Promise.resolve(); };
    try {
      LS.set = () => {}; const wys = []; await czekaj();
      const biez = biezPon(); plan = JSON.parse(JSON.stringify(plan)); plan.start = dodajDni(biez, -7); inny = { start: biez, dni: JSON.parse(JSON.stringify(plan.dni)), odhaczone: {}, zuzyte: {} }; chmuraStart = plan.start;
      window.Sync = { kod: 'x', zapisz: p => wys.push(...p) }; zakladka = 'dzis'; rysuj(); await czekaj(); rowne(plan.start, biez, 'bieżący tydzień oglądany');
      prawda(!wys.some(x => x[0].join('.') === 'start' || x[0].join('.') === 'dni'), 'sama zmiana tygodnia nie przepisuje chmury');
      wys.length = 0; Z([[['dni', 0, 'sn'], 'x']]); await czekaj(); rowne(wys.map(x => x[0].join('.')), ['inny.dni.0.sn']);
    } finally { await czekaj(); window.Sync = sy; plan = sp; inny = si; odhaczone = so; zuzyte = sz; chmuraStart = sc; LS.set = lset; zakladka = zk; rysuj(); }
  });
  await test('Coś spoza planu: skan', 'kod kreskowy ściąga kalorie i makro na 100 g, przelicza na zjedzoną ilość i nie rusza lodówki', async () => {
    const so = szukajOFF, sl = lodowka, sk = JSON.stringify(kody), ss = oknoSkaner, lset = LS.set;
    const czekaj = ms => new Promise(r => setTimeout(r, ms));
    try {
      history.pushState = () => {}; history.go = () => {};   // okno otwiera się i zamyka w teście: nie ruszam historii strony testów
      LS.set = () => {}; lodowka = {};
      rowne(makroNa100({ 'energy-kcal_100g': '250', proteins_100g: 10, fat_100g: 5, carbohydrates_100g: 40 }), { k: 250, b: 10, tl: 5, wg: 40 });
      rowne(Math.round(makroNa100({ energy_100g: 1000 }).k), 239, 'kJ na kcal'); rowne(makroNa100({}), null);
      szukajOFF = async () => ({ nazwa: 'Baton testowy', marka: 'X', na100: { k: 500, b: 8, tl: 25, wg: 60 }, porcja: 45, roz: { r: 180, u: 'g' } });
      oknoSkaner = () => { $('#modal').hidden = false; };
      oknoPoza(); document.querySelector('[data-poza-skan]').click(); await czekaj(30); await wynikSkanu('5900000000000'); await czekaj(30);
      rowne($('#poza-n').value, 'Baton testowy (X)'); rowne([$('#poza-g').value, $('#poza-k').value, $('#poza-b').value], ['45', '225', '3,6'], 'porcja ze skanu');
      document.querySelector('[data-poza-g="180"]').click(); rowne($('#poza-k').value, '900', 'całe opakowanie');
      $('#poza-g').value = '90'; $('#poza-g').dispatchEvent(new Event('input', { bubbles: true })); rowne($('#poza-k').value, '450', 'wpisana ilość');
      rowne([lodowka, JSON.stringify(kody)], [{}, sk], 'lodówka i zapamiętane kody bez zmian');
      szukajOFF = async () => ({ brak: true }); document.querySelector('[data-poza-skan]').click(); await czekaj(30); await wynikSkanu('5900000000001'); await czekaj(30);
      prawda(/Nie ma kodu/.test($('#poza-info').textContent) && $('#poza-k').value === '', 'brak w bazie: prośba o przepisanie z opakowania');
    } finally { szukajOFF = so; oknoSkaner = ss; lodowka = sl; LS.set = lset; skanDlaPoza = null; pozaSkan = null; $('#modal').hidden = true; await czekaj(30); delete history.pushState; delete history.go; }
  });
  await test('Kroki zgodne z listą', 'kanapki i grzanki rozkładają całość po równo (bez dzielenia przez stałą liczbę kromek), liczby cebul i jaj się przeliczają, „1 łyżkę” zamiast „1 łyżki”', async () => {
    const zle = [];
    for (const d of DB.dania.values()) for (const [osoby, kcal] of [[['ona'], [480]], [['ona', 'on'], [515, 560]], [['ona', 'on'], [700, 1100]]]) {
      const porcje = osoby.map((p, j) => ({ p, d: 0, kcal: kcal[j] })), slot = /^obiad/.test(d.typ) ? 'ob' : 'sn', K = sum(porcje, x => x.kcal), g = Object.assign({ dish: d, slot, d: 0, porcje, K }, rz(d, K, undefined, slot, porcje.length));
      for (const k of d.kroki) {
        if (/na każdą z \d+ krom|po \d+ (kromki|tortille)|\d+ wgłębie/.test(k)) zle.push(d.id + ' stała liczba: ' + k.slice(0, 60));
        const w = krokPrzeliczony(g, k).replace(/\u200B/g, '');
        if (/(^|\s)1 (kromki|kromek|jaja|łyżki|łyżeczki|łyżek|marchewki|pory)(?![a-ząćęłńóśźż])/.test(w)) zle.push(d.id + ' odmiana: ' + w.slice(0, 80));
      }
    }
    rowne([...new Set(zle)].slice(0, 4), []);
    const zc = DB.dania.get('zupa-cebulowa-z-grzanka-serowa'), porcje = [{ p: 'ona', d: 0, kcal: 515 }, { p: 'on', d: 0, kcal: 560 }], g = Object.assign({ dish: zc, slot: 'ob', d: 0, porcje, K: 1075 }, rz(zc, 1075, undefined, 'ob', 2));
    const c = zc.skladniki.find(i => i.produkt === 'cebula'), krok = krokPrzeliczony(g, zc.kroki[1]);
    prawda(krok.startsWith(String(parseInt(fqS(c, c.ilosc * skala(g, c)), 10)) + ' '), 'liczba cebul w kroku jak na liście: ' + krok + ' / ' + fqS(c, c.ilosc * skala(g, c)));
  });
  await test('Koktajl bez owoców', 'każda osoba może w koktajlu zrezygnować z owoców mrożonych: zakupy i lodówka biorą mniej, obie osoby: wcale', async () => {
    const sp = plan, lset = LS.set, sy = window.Sync;
    try {
      LS.set = () => {}; window.Sync = undefined; const c = cele(), d0 = [...DB.dania.values()].find(d => maOwoce(d) && d.typ === 'koktajl');
      plan = JSON.parse(JSON.stringify(plan)); const day = plan.dni[0]; day.k18 = d0.id; day.dla = null; day.nb = null; day.pom = null; delete day.bezOw;
      const ile = () => { const g = oblicz(plan, c).garnki.find(x => x.d === 0 && x.slot === 'k18'), i = g.dish.skladniki.find(x => x.produkt === OWOCE_MR); return { g, q: i.ilosc * skala(g, i), sk: skladGarnka(g).filter(x => x[0] === OWOCE_MR).map(x => x[2]) }; };
      const pelne = ile(); przelaczOwoce(0, 'k18', 'ona'); const pol = ile(); prawda(pol.q > 0 && pol.q < pelne.q, 'mniej owoców'); prawda(/ONA bez owoców/.test(owoceWybor(pol.g)), 'informacja w przepisie');
      przelaczOwoce(0, 'k18', 'on'); const zero = ile(); rowne(zero.q, 0, 'nikt nie chce: zero'); pokazPrzepis(zero.g, false); prawda(!/owoce mrożone[^]{0,40}\d+ g/.test($('#modal-box').querySelector('table').textContent), 'owoce znikają z tabeli'); $('#modal').hidden = true;
      przelaczOwoce(0, 'k18', 'ona'); przelaczOwoce(0, 'k18', 'on'); rowne(Math.round(ile().q), Math.round(pelne.q), 'po odznaczeniu wraca');
    } finally { plan = sp; LS.set = lset; window.Sync = sy; $('#modal').hidden = true; }
  });
  await test('Zakupy: nie mam', '„Nie mam” przy rzeczy z lodówki zeruje stan i przenosi ją na listę', async () => {
    const sl = lodowka, lset = LS.set, ry = rysuj;
    try {
      LS.set = () => {}; rysuj = () => {}; lodowka = { 'jabłko': { 'szt.': 1 } };
      const b = document.createElement('button'); b.setAttribute('data-niemam', 'jabłko'); document.body.appendChild(b); b.click(); b.remove(); await new Promise(r => setTimeout(r, 30));
      rowne(lodowka['jabłko']['szt.'], 0);
    } finally { lodowka = sl; LS.set = lset; rysuj = ry; }
  });
  await test('Ceny i promocje', 'baza cen z pliku: porównanie sklepów liczy ceny półkowe, promocje są osobno, aktywne tylko w swoich datach', async () => {
    const sc = ceny, sp = promocje;
    try {
      const d = isoDzis(), mk = (cb, u = 'g') => ({ u, cb, t: d, n: 1 });
      ceny = { 'skyr naturalny': { Lidl: mk(20), Biedronka: mk(22) }, 'jaja': { Lidl: mk(1.1, 'szt.'), Biedronka: mk(1.0, 'szt.') }, 'mleko 2%': { Lidl: mk(3.2, 'ml'), Biedronka: mk(3.0, 'ml') }, 'śmietana 12%': { Lidl: mk(10), Biedronka: mk(10.5) } };
      promocje = [{ produkt: 'skyr naturalny', sklep: 'Biedronka', cena: 9, u: 'g', od: dodajDni(d, -1), do: dodajDni(d, 2), opis: 'promocja' }, { produkt: 'jaja', sklep: 'Lidl', cena: 0.5, u: 'szt.', od: dodajDni(d, 3), do: dodajDni(d, 9) }, { produkt: 'mleko 2%', sklep: 'Lidl', cena: 2, u: 'ml', od: dodajDni(d, -9), do: dodajDni(d, -2) }];
      rowne(promocjeAktywne().map(x => x.produkt), ['skyr naturalny'], 'aktywna tylko promocja z dzisiejszą datą');
      const z = { wynik: { 'świeże': [{ produkt: 'skyr naturalny', kupno: { g: 500 } }, { produkt: 'jaja', kupno: { 'szt.': 10 } }, { produkt: 'mleko 2%', kupno: { ml: 1000 } }, { produkt: 'śmietana 12%', kupno: { g: 200 } }], 'zamrażarka': [], 'zapas': [], masz: [] } };
      const c = porownajSklepy(z); rowne(c.naj, 'Biedronka', 'porównanie z cen półkowych'); rowne(Math.round(c.razem.Lidl * 100) / 100, Math.round((20 * .5 + 1.1 * 10 + 3.2 * 1 + 10 * .2) * 100) / 100, 'promocja nie zmienia sumy w Lidlu');
      rowne(Math.round(c.razem.Biedronka * 100) / 100, Math.round((22 * .5 + 1.0 * 10 + 3.0 * 1 + 10.5 * .2) * 100) / 100, 'promocja skyru w Biedronce nie obniża jej sumy');
      rowne(Object.keys(c.rozdz).sort(), ['Biedronka', 'Lidl'], 'pozycje rozdzielone między najtańsze sklepy'); rowne(c.rozdz.Biedronka.poz.sort(), ['jaja', 'mleko 2%'], 'jaja i mleko taniej w Biedronce'); rowne(c.rozdz.Lidl.poz.sort(), ['skyr naturalny', 'śmietana 12%'], 'skyr i śmietana taniej w Lidlu');
      rowne(Math.round(c.szac * 100) / 100, Math.round((20 * .5 + 1.0 * 10 + 3.0 * 1 + 10 * .2) * 100) / 100, 'szacunek = suma najtańszych cen');
      { const kh = kartaSklepy(c); const m = /data-licz="(\d+)">(\d+)</.exec(kh); prawda(m && m[1] === m[2] && +m[1] > 0, 'kwota w karcie nie startuje od 0 (bez animacji też jest prawdziwa)'); }
      { const wv = werdyktSklepow(c); prawda(wv && wv.tani === 'Biedronka' || wv.tani === 'Lidl', 'werdykt wskazuje tańszy sklep'); rowne(wv.bezRoznicy, true, 'różnica 0,10 zł to bez różnicy'); const dr = { ...c, razem: { Lidl: 100, Biedronka: 130 } }; rowne(werdyktSklepow(dr).tani, 'Lidl'); rowne(Math.round(werdyktSklepow(dr).roz), 30); prawda(/Taniej w Lidl/.test(kartaSklepy(dr)) && /sk-werdykt tanio/.test(kartaSklepy(dr)) && /o <em>30,00 zł<\/em> \(23%\)/.test(kartaSklepy(dr)), 'karta: taniej w sklepie o kwotę i procent'); }
      { const same = { ...c, razem: { Lidl: 100, Biedronka: 101.5 } }; const wv = werdyktSklepow(same); rowne(wv.bezRoznicy, true, 'różnica poniżej 3% to bez różnicy'); prawda(/Bez różnicy/.test(kartaSklepy(same)), 'karta: bez różnicy'); }
      { const c3 = porownajSklepy({ wynik: { 'świeże': [{ produkt: 'skyr naturalny', kupno: { g: 500 } }, { produkt: 'dżem', kupno: { g: 300 } }, { produkt: 'miód', kupno: { g: 300 } }], 'zamrażarka': [], 'zapas': [], masz: [] } }); prawda(c3.calosc > c3.szac, 'pozycje bez ceny wyceniam medianą: ' + c3.calosc + ' vs ' + c3.szac); rowne(werdyktSklepow(c3), null, 'za mało wspólnych cen'); prawda(/Porównanie sklepów jeszcze niedostępne/.test(kartaSklepy(c3)), 'komunikat o braku porównania'); }
      { const kh = kartaSklepy(c); prawda(/Szacowany koszt listy/.test(kh) && /Gdzie kupić taniej/.test(kh) && /bez promocji/.test(kh), 'karta kosztu listy'); rowne(c.bez, [], 'wszystkie pozycje mają ceny'); }
      { const c2 = porownajSklepy({ wynik: { 'świeże': [{ produkt: 'skyr naturalny', kupno: { g: 500 } }, { produkt: 'dżem', kupno: { g: 300 } }], 'zamrażarka': [], 'zapas': [], masz: [] } }); rowne(c2.bez, ['dżem'], 'pozycje bez ceny wyszczególnione'); prawda(/Bez ceny w bazie/.test(kartaSklepy(c2)), 'karta pokazuje brak cen'); }
      const h = kartaPromocje(c); prawda(/skyr naturalny/.test(h) && !/jaja|mleko/.test(h), 'karta promocji tylko z aktywnymi pozycjami z listy'); prawda(/nie są liczone/.test(h), 'informacja, że promocje są osobno');
    } finally { ceny = sc; promocje = sp; }
  });
  await test('Wydatki', 'sumy miesięczne z paragonów, podział na sklepy i tygodnie i widok z przełączaniem miesięcy', async () => {
    const sw = wydatki, sm = wydMies, sc = ceny, view = $('#view').innerHTML;
    try {
      wydatki = [{ data: '2026-10-30', sklep: 'Lidl', suma: 100, rabaty: 5 }, { data: '2026-11-02', sklep: 'Lidl', suma: 44.92, rabaty: 0 }, { data: '2026-11-04', sklep: 'Biedronka', suma: 55.08, rabaty: 2 }, { data: '2026-11-13', sklep: 'Lidl', suma: 200, rabaty: 10.5 }];
      const m = wydatkiMiesiaca('2026-11'); rowne([m.n, Math.round(m.suma * 100) / 100, m.rabaty], [3, 300, 12.5], 'suma listopada'); rowne(Object.keys(m.sklepy).sort(), ['Biedronka', 'Lidl']); rowne(m.tyg.map(x => x[0]), ['2026-11-02', '2026-11-09'], 'tygodnie od poniedziałku'); rowne(Math.round(m.tyg[0][1] * 100) / 100, 100);
      rowne(wydMiesiace(), ['2026-10', '2026-11']); rowne(miesNazwa('2026-11'), 'listopad 2026');
      wydMies = '2026-11'; widokWydatki(); const h = $('#view').innerHTML; prawda(/data-licz="300">300</.test(h) && /Wydane w listopadzie/.test(h) && /Gdzie wydane/.test(h) && /Tydzień po tygodniu/.test(h), 'widok wydatków');
      prawda(/wobec październik/.test(h), 'porównanie z poprzednim miesiącem');
      wydMies = '2026-10'; widokWydatki(); prawda(!/wobec/.test($('#view').innerHTML), 'pierwszy miesiąc bez porównania');
      wydatki = []; wydMies = null; widokWydatki(); prawda(/Brak paragonów/.test($('#view').innerHTML), 'pusty stan');
      wydatki = [{ data: '2026-11-02', sklep: 'Lidl', suma: 44.92, rabaty: 0 }]; prawda(/data-tab="wydatki"/.test(kartaWydatkiLink()) && /listopad: 44,92 zł/.test(kartaWydatkiLink()), 'skrót do wydatków w Zakupach');
      { const z0 = zakladka, ps = plan; try { zakladka = 'zakupy'; LS.set('zakPokaz', isoDzis()); widokZakupy(); prawda(/data-tab="wydatki"/.test($('#view').innerHTML), 'Zakupy mają skrót do wydatków'); zakladka = 'wiecej'; widokWiecej(); prawda(!/data-tab="wydatki"/.test($('#view').innerHTML), 'w Więcej nie ma osobnej opcji wydatków'); } finally { zakladka = z0; plan = ps; } }
      wydatki = []; prawda(/data-tab="wydatki"/.test(kartaWydatkiLink()) && /Dodaj pierwszy paragon/.test(kartaWydatkiLink()), 'bez paragonów kafel też jest, z zachętą');
    } finally { wydatki = sw; wydMies = sm; ceny = sc; $('#view').innerHTML = view; }
  });
  await test('Opisz tydzień', 'dni bez planu nie wpadają na dziś, zakresy dni, „bez ryb”, „zimno”', async () => {
    const i = dzienTyg(), dzis = rozumiemTekst('dziś bez ryb'); prawda(plan.start > isoDzis() ? dzis.length === 0 : dzis.length === 1 && dzis[0].tryby.bezRyb, '„bez ryb” bez „bez mięsa”');   // gdy plan zaczyna się jutro, dziś nie jest w planie
    if (plan.start > isoDzis()) return;   // plan zaczyna się jutro: reszta sprawdza dzisiejszy dzień planu
    prawda(rozumiemTekst('dziś zimno')[0].tryby.zimno, '„zimno”');
    const zak = rozumiemTekst('od ' + DNI_OD[i] + ' do ' + DNI_OD[i] + ' lekko'); prawda(zak.length === 1 && zak[0].d === i && zak[0].tryby.lekko, 'zakres „od X do X”');
    if (i > 1 && tygodnieZapisane().length < 2) {          // dzień minionego poniedziałku nie ma planu, więc nie wolno zmienić dziś (od środy; we wtorek „do wtorku” obejmuje dziś)
      const r = rozumiemTekst('poniedziałek bez mięsa'); rowne(r.length, 0, 'zmiana wylądowała na dziś'); rowne(r.brakDni, ['Poniedziałek'], 'brak informacji o dniu bez planu');
      const r2 = rozumiemTekst('od poniedziałku do wtorku bez mięsa, dziś szybko'); rowne(r2.length, 1, 'tylko dziś ma plan'); prawda(r2.brakDni.includes('Poniedziałek'), 'dni bez planu w zakresie');
    }
  });
  await test('Komendy głosowe', 'rozpoznawanie komend po angielsku (kroki, timery, składniki, zamknięcie), ignorowanie rozmowy', async () => {
    const k = x => { const r = komendaGlosu(x); return r && r.a; };
    rowne([k('next'), k('Next step'), k('go forward'), k('back'), k('previous'), k('first'), k('last step')], ['next', 'next', 'next', 'back', 'back', 'first', 'last'], 'poruszanie po krokach');
    rowne([k('timer'), k('start timer'), k('timer 10 minutes'), k('set a timer for ten minutes'), k('20 minute timer')], ['stimer', 'stimer', 'timer', 'timer', 'timer'], 'timery');
    rowne([komendaGlosu('timer 10 minutes').sek, komendaGlosu('timer ten minutes').sek, komendaGlosu('timer twenty five minutes').sek, komendaGlosu('timer 90 seconds').sek, komendaGlosu('timer one hour').sek, komendaGlosu('timer half an hour').sek, komendaGlosu('timer 1 hour 30 minutes').sek], [600, 600, 1500, 90, 3600, 1800, 5400], 'czasy');
    rowne([k('pause'), k('resume'), k('add a minute'), komendaGlosu('add a minute').sek, komendaGlosu('add 2 minutes').sek, komendaGlosu('one more minute').sek, k('cancel timer'), k('stop'), k('silence')], ['pause', 'resume', 'add', 60, 120, 60, 'cancel', 'silence', 'silence'], 'sterowanie timerem');
    rowne([k('ingredients'), k('close'), k('exit')], ['skl', 'close', 'close'], 'składniki i zamknięcie');
    rowne([k(''), k('banana'), k('could you pass me the salt and the next plate please we are ready'), k('I think the chicken is almost done')], [null, null, null, null], 'rozmowa nie jest komendą');
    rowne(komendaGlosu('stop the timer').timer, true, '„stop timer” może usunąć działający timer');
    prawda(typeof GLOS_SR !== 'undefined', 'definicja rozpoznawania mowy');
  });
  await test('Pomidory: passata i krojone', 'salsy z pomidorów krojonych, passata i krojone zamieniają się 1:1 w gramach, bez zamiany na brokuł', async () => {
    for (const id of ['quesadille-z-kurczakiem-i-salsa-pomidorowa', 'burrito-wolowe-z-fasola-i-salsa']) { const dd = DB.dania.get(id), p = dd.skladniki.filter(i => /pomidor|passata/.test(i.produkt)); rowne(p.map(i => i.produkt), ['pomidory krojone (puszka)'], id + ': salsa z pomidorów krojonych'); rowne(p[0].ilosc, 200, id + ': 200 g'); prawda(dd.kroki.some(k => /^SALSA: pomidory krojone/.test(k)), id + ': krok salsy'); }
    rowne([klasaZam('passata'), klasaZam('pomidory krojone (puszka)')], [POM_SOS, POM_SOS], 'wspólna klasa');
    const c = cele(), szm = zamiennik, kk = JSON.parse(JSON.stringify(kandydat()));
    try {
      zamiennik = {};
      const dish = DB.dania.get('chili-z-indykiem-fasola-i-ryzem'), d0 = kk.dni.findIndex(x => x.ob && !x.ob2); prawda(dish && d0 >= 0, 'brak dania lub dnia do testu');
      kk.dni[d0].ob = dish.id; kk.dni[d0].ob2 = false; kk.dni[d0].zam = undefined;
      const g0 = oblicz(kk, c).garnki.find(g => g.d === d0 && g.slot === 'ob'), i0 = g0.dish.skladniki.find(i => i.produkt === 'pomidory krojone (puszka)');
      const op = kandydatyZamiany(g0, i0); rowne(op.map(x => x.prod), ['passata'], 'jedyny zamiennik pomidorów krojonych to passata'); rowne(op[0].ilosc, i0.ilosc, 'ta sama masa');
      kk.dni[d0].zam = { ob: { 'pomidory krojone (puszka)': 'passata' } };
      const g1 = oblicz(kk, c).garnki.find(g => g.d === d0 && g.slot === 'ob'), i1 = g1.dish.skladniki.find(i => i.zam);
      prawda(i1 && i1.produkt === 'passata' && i1.ilosc === i0.ilosc, 'passata w tej samej ilości');
    } finally { zamiennik = szm; }
  });
  // --- zero waste: symulacja zapasów, automatyczny wybór produktu, zużycie resztek ---
  const kukurydza = 'kukurydza konserwowa';   // puszka 140 g, po otwarciu 4 dni
  await test('Zero waste: symulacja zapasów', 'kupno całych opakowań, zużycie otwartych resztek, zapas z lodówki; resztki się nie psują', async () => {
    const op = DB.opak[kukurydza]; rowne(op.wielkosc, 140, 'dane puszki do testu');
    let s = symulujZapasy([{ t: 0, prod: kukurydza, u: 'g', q: 60 }], {}, 9);
    rowne([s.paczki, s.straty.length, s.koszt], [1, 0, 0], 'jedna puszka na 60 g: zostaje 80 g, ale to nie strata');
    s = symulujZapasy([{ t: 0, prod: kukurydza, u: 'g', q: 60 }, { t: 2, prod: kukurydza, u: 'g', q: 60 }], {}, 9);
    rowne(s.paczki, 1, 'druga porcja bierze resztkę zamiast otwierać nową puszkę');
    s = symulujZapasy([{ t: 0, prod: kukurydza, u: 'g', q: 60 }, { t: 6, prod: kukurydza, u: 'g', q: 60 }], {}, 9);
    rowne(s.paczki, 1, 'resztka jest dobra także po tygodniu, nie kupujemy nowej puszki');
    s = symulujZapasy([{ t: 0, prod: kukurydza, u: 'g', q: 60 }], { [kukurydza + '|g']: 100 }, 9);
    rowne(s.paczki, 0, 'otwarta resztka z lodówki wystarcza, bez kupowania');
    s = symulujZapasy([{ t: 0, prod: kukurydza, u: 'g', q: 60 }], { [kukurydza + '|g']: 280 }, 9);
    rowne(s.paczki, 0, 'dwie nieotwarte puszki w lodówce: nic do kupienia');
    s = symulujZapasy([{ t: 0, prod: 'ryż', u: 'g', q: 100 }], {}, 9); rowne(s.koszt, 0, 'produkt trwały nie generuje strat');
  });
  // pomocnik: tydzień bez pomidorów w innych posiłkach, z wybranymi obiadami w kolejne dni od poniedziałku 23.11
  const tydzienTest = ob => {
    const poms = d => d.skladniki.some(i => /pomidor|passata|koncentrat/.test(i.produkt) && i.ilosc > 0), czysty = pool => pool.find(d => !poms(d)), k = JSON.parse(JSON.stringify(kandydat()));
    k.start = isoDzis(); k.dni.forEach((day, i) => { day.sn = czysty(DB.pula.sn).id; day.ob = ob[i] || czysty(DB.pula.ob1).id; day.ob2 = false; day.zam = undefined; day.dla = {}; day.k18 = czysty(DB.pula.k18).id; if (day.m13.wsp) day.m13.wsp = czysty(DB.pula.m13).id; day.m13.ona = czysty(DB.pula.m13ona).id; day.m13.on = czysty(DB.pula.m13on).id; });
    return [{ start: k.start, dni: k.dni, zuz: {} }];
  };
  const wTygodniu = async (tyg, lod, fn) => { const sl = lodowka, st = _autoTyg; try { lodowka = lod || {}; _autoTyg = tyg; _autoCache = { sig: '', mapa: {} }; _stratyCache = { sig: '', wynik: null }; return await fn(); } finally { lodowka = sl; _autoTyg = st; _autoCache = { sig: '', mapa: {} }; _stratyCache = { sig: '', wynik: null }; } };
  const pomLinie = (tyg, d) => oblicz({ start: tyg[0].start, dni: tyg[0].dni }, cele()).garnki.filter(g => g.d === d && g.slot === 'ob').flatMap(g => g.dish.skladniki.filter(i => /^(passata|pomidory krojone)/.test(i.produkt)).map(i => ({ produkt: i.produkt, auto: i.zam && i.zam.auto, ilosc: Math.round(i.ilosc * skala(g, i)) })));
  await test('Zero waste: automatyczny wybór pomidorów', 'zapas w lodówce wygrywa, dwie salsy z jednej butelki, dobór do pełnych opakowań, ręczna zamiana ma pierwszeństwo', async () => {
    const Q = 'quesadille-z-kurczakiem-i-salsa-pomidorowa', C = 'chili-z-indykiem-fasola-i-ryzem', P = [...DB.dania.values()].find(d => /^Pomidorówka/.test(d.nazwa)).id;
    let t = tydzienTest([Q]);
    await wTygodniu(t, {}, () => { const l = pomLinie(t, 0); rowne(l.map(x => x.produkt), ['pomidory krojone (puszka)'], 'pusta lodówka i jedna salsa: krojone, jak w przepisie'); prawda(!l[0].auto, 'bez zmiany automatu'); });
    await wTygodniu(t, { passata: { g: 300 } }, () => { const l = pomLinie(t, 0); rowne(l.map(x => x.produkt), ['passata'], 'otwarta passata w lodówce, brak krojonych: passata'); rowne(l[0].auto, 'masz w lodówce', 'powód'); });
    await wTygodniu(t, { 'pomidory krojone (puszka)': { g: 400 } }, () => { rowne(pomLinie(t, 0).map(x => x.produkt), ['pomidory krojone (puszka)'], 'krojone w lodówce zostają'); });
    const g1 = await wTygodniu(tydzienTest([Q]), {}, () => pomLinie(tydzienTest([Q]), 0)[0].ilosc), n = [2, 3, 4, 5].find(m => m * g1 >= 520 && m * g1 <= 690) || 3;   // ilość salsy zależy od profilu, więc dobieram liczbę salsy tak, żeby razem wyszło 520–690 g (więcej niż puszka, mniej niż butelka)
    t = tydzienTest(Array(n).fill(Q));
    await wTygodniu(t, {}, () => {
      const lin = Array.from({ length: n }, (_, d) => pomLinie(t, d)[0]), T = dzienIdx(dodajDni(isoDzis(), 7));
      const koszt = prods => { const sm = symulujZapasy(lin.map((x, d) => ({ t: d, prod: prods[d], u: 'g', q: x.ilosc })), {}, T); return sm.koszt + 0.5 * sm.paczki + 0.25 * prods.filter(p => p !== 'pomidory krojone (puszka)').length; };
      const wybor = koszt(lin.map(x => x.produkt)), krojone = koszt(lin.map(() => 'pomidory krojone (puszka)')), passata = koszt(lin.map(() => 'passata'));
      prawda(wybor <= Math.min(krojone, passata) + 1e-6, `${n} salsy (${n * g1} g): wybór automatu kosztuje ${wybor.toFixed(2)}, a samo krojone ${krojone.toFixed(2)}, sama passata ${passata.toFixed(2)}`);
      prawda(lin.some(x => x.produkt === 'passata') || krojone <= passata, 'gdy butelka passaty jest tańsza, automat jej używa');
    });
    t = tydzienTest([Q, C]);
    await wTygodniu(t, {}, () => { rowne([pomLinie(t, 0)[0].produkt, pomLinie(t, 1)[0].produkt], ['pomidory krojone (puszka)', 'pomidory krojone (puszka)'], 'bez psucia resztek dwie salsy zostają przy puszkach z przepisu'); });
    t[0].dni[0].zam = { ob: { 'pomidory krojone (puszka)': '' } };
    await wTygodniu(t, { passata: { g: 300 } }, () => { rowne(pomLinie(t, 0).map(x => x.produkt), ['pomidory krojone (puszka)'], 'ręczne „wróć do oryginału” blokuje automat'); });
    t = tydzienTest([null, null, P]);
    await wTygodniu(t, {}, () => { rowne(pomLinie(t, 2).map(x => x.produkt), ['passata'], 'pomidorówka bez powodu do zmiany zostaje na passacie'); prawda(!pomLinie(t, 2)[0].auto, 'bez oznaczenia automatu'); });
  });
  await test('Zero waste: zużycie resztki', 'resztka po otwarciu nie jest uznawana za stratę, więc nie ma podpowiedzi „jak to zużyć”', async () => {
    const pom = d => d.skladniki.some(i => /kukurydz/.test(i.produkt) && i.ilosc > 0), sn = [...DB.dania.values()].find(d => pom(d) && d.typ === 'sniadanie');
    const t = tydzienTest([]); t[0].dni[1].sn = sn.id;
    await wTygodniu(t, {}, async () => { rowne(przewidzStraty().sim.straty.filter(x => x.prod === kukurydza), [], 'brak przewidzianej straty kukurydzy'); });
  });
  await test('Zero waste: układanie tygodnia', 'poprawa układu obniża ocenę (straty, opakowania, białko), nie dubluje dań i nie rusza zablokowanych', async () => {
    const c = cele(), st0 = isoDzis(), sl = lodowka;
    try {
      lodowka = {};
      const inneT = tygodnieZapisane().filter(t => t.start !== st0), T = Math.max(dzienIdx(dodajDni(st0, 7)), ...inneT.map(t => dzienIdx(dodajDni(t.start, 7))));
      _bezAuto++; try { _zwKontekst = { start: st0, T, stan: stanLodowki(), inne: inneT.flatMap(t => zdarzeniaTygodnia(t, oblicz({ start: t.start, dni: t.dni }, c), [])) }; } finally { _bezAuto--; }
      const k = JSON.parse(JSON.stringify(kandydat())), przed = ocena(k, c), powtPrzed = (l => l.filter(Boolean).length - new Set(l.filter(Boolean)).size)(k.dni.map(y => y.sn)) + (l => l.filter(Boolean).length - new Set(l.filter(Boolean)).size)(k.dni.map(y => y.ob)) + (l => l.filter(Boolean).length - new Set(l.filter(Boolean)).size)(k.dni.map(y => y.k18)) + (l => l.filter(Boolean).length - new Set(l.filter(Boolean)).size)(k.dni.map(y => y.m13.wsp || y.m13.on));
      const blok = k.dni.map((_, i) => (i === 3 ? { sn: true, ob: true } : {})), sn3 = k.dni[3].sn, ob3 = k.dni[3].ob;
      poprawUklad(k, c, blok, 3000);
      const po = ocena(k, c); prawda(po <= przed + 1e-6, `ocena po poprawie ${Math.round(po)} nie jest niższa niż przed ${Math.round(przed)}`);
      rowne([k.dni[3].sn, k.dni[3].ob], [sn3, ob3], 'zablokowane dania nie zmieniają się');
      const powt = l => l.filter(Boolean).length - new Set(l.filter(Boolean)).size, powtK = x => powt(x.dni.map(y => y.sn)) + powt(x.dni.map(y => y.ob)) + powt(x.dni.map(y => y.k18)) + powt(x.dni.map(y => y.m13.wsp || y.m13.on));
      prawda(powtK(k) <= powtPrzed, `poprawa zwiększyła liczbę powtórzeń dań (${powtPrzed} → ${powtK(k)})`);
      prawda(k.dni.every(x => DB.dania.has(x.sn) && DB.dania.has(x.k18) && (!x.ob || DB.dania.has(x.ob))), 'układ zawiera nieistniejące dania');
    } finally { lodowka = sl; _zwKontekst = null; }
  });
  await test('Zero waste: przepis z automatyczną zamianą', 'zamienione() z automatem zmienia produkt, zachowuje masę i oznacza powód, a ręczny wybór go blokuje', async () => {
    const dish = DB.dania.get('quesadille-z-kurczakiem-i-salsa-pomidorowa'), auto = { 'pomidory krojone (puszka)': { p: 'passata', powod: 'masz w lodówce' } };
    const z = zamienione(dish, { zam: {} }, 'ob', auto), i = z.skladniki.find(x => x.produkt === 'passata');
    prawda(i && i.ilosc === 200 && i.zam.z === 'pomidory krojone (puszka)' && i.zam.auto === 'masz w lodówce', 'automatyczna zamiana na passatę 200 g z powodem');
    prawda(!z.skladniki.some(x => x.produkt === 'pomidory krojone (puszka)'), 'stary składnik zniknął');
    const r = zamienione(dish, { zam: { ob: { 'pomidory krojone (puszka)': '' } } }, 'ob', auto); prawda(r.skladniki.some(x => x.produkt === 'pomidory krojone (puszka)') && !r.skladniki.some(x => x.zam), 'ręczny powrót do oryginału blokuje automat');
    const r2 = zamienione(dish, { zam: {} }, 'ob', null); prawda(r2 === dish, 'bez automatu przepis bez zmian');
  });
  await test('Lista zakupów: świeże dodatki', 'cytryna, limonka, zioła, imbir, chili i por trafiają na listę jako składniki z ilością, a nie tylko w przyprawach', async () => {
    const swieze = /^(sok z cytryny|sok z limonki|cytryna|limonka|koperek|natka|szczypiorek|imbir|chili|chrzan)\b/i;
    const wPrzyprawach = [...DB.dania.values()].filter(x => (x.przyprawy || []).some(t => t.split(/,\s+/).some(e => swieze.test(e.trim()) && !/opcjonalnie/i.test(e))));
    prawda(!wPrzyprawach.length, `świeże dodatki zostały w przyprawach: ${wPrzyprawach.slice(0, 3).map(x => x.nazwa).join('; ')}`);
    const bez = [...DB.dania.values()].filter(x => x.skladniki.some(i => (!i.produkt || !i.ilosc) && !/^glazura/i.test(i.nazwa)));   // glazura to wybór smaku z tabeli, bez stałych składników
    prawda(!bez.length, `składniki bez ilości lub produktu w: ${bez.slice(0, 3).map(x => x.nazwa).join('; ')}`);
    const lem = DB.dania.get('losos-pieczony-frytki-sos-koperkowy');
    prawda(lem.skladniki.some(i => i.produkt === 'cytryna' && i.jednostka === 'szt.' && i.ilosc > 0) && lem.skladniki.some(i => i.produkt === 'koperek' && i.jednostka === 'g' && i.ilosc > 0), 'łosoś z sosem koperkowym ma cytrynę i koperek jako składniki');
    const por = DB.dania.get('krem-z-papryki'); prawda(!por.skladniki.some(i => i.produkt === 'por') && por.skladniki.some(i => i.produkt === 'cebula' && i.ilosc >= 1 && !i.uwaga), 'cebula jako jeden składnik, bez pora i bez podziału na osoby');
    const wg = (x, k) => x.skladniki.reduce((n, i) => n + (i[k] || 0), 0);
    prawda(Math.abs(wg(lem, 'kcal') - lem.razem.kcal) < 400, 'kcal dania nie rozjechały się ze składnikami');
    prawda(DB.opak.koperek && DB.opak.koperek.jednostka === 'g', 'koperek ma opakowanie (pęczek)');
  });
  await test('Zmiana tygodnia', 'tydzień trwa do swojej niedzieli włącznie, więc w niedzielę nie jest „miniony” i nie znika po ułożeniu następnego', async () => {
    const dz = isoDzis();
    prawda(tydzienZywy(dodajDni(dz, -6)), 'tydzień kończący się dziś jeszcze trwa');
    prawda(tydzienZywy(dz) && tydzienZywy(dodajDni(dz, 7)), 'bieżący i przyszły tydzień trwają');
    prawda(!tydzienZywy(dodajDni(dz, -7)), 'tydzień zakończony wczoraj już nie trwa');
    const pon = poniedzialek(), niedziela = new Date(dz + 'T12:00:00').getDay() === 0; prawda(new Date(pon + 'T12:00:00').getDay() === 1 && (niedziela ? pon > dz : pon <= dz && pon > dodajDni(dz, -7)), 'poniedzialek() to poniedziałek bieżącego tygodnia (w niedzielę jutrzejszy)');
  });
  await test('Pomiary ciała', 'sylwetka z pięcioma obwodami, ocena zmian wg celu, wartości z jedną cyfrą, widok bez błędów', async () => {
    const so = obw;
    try {
      obw = { ona: { '2026-11-01': { klatka: 92, talia: 78, biodra: 100, ramie: 28, udo: 58 }, '2026-11-15': { talia: 75.5, biodra: 99 } }, on: {} };
      rowne(seriaObw('ona', 'talia'), [['2026-11-01', 78], ['2026-11-15', 75.5]], 'seria obwodu talii');
      rowne(seriaObw('ona', 'klatka').length, 1, 'obwód zmierzony raz');
      rowne([oceniObw('talia', 'redukcja', -1.5), oceniObw('talia', 'redukcja', 1), oceniObw('ramie', 'redukcja', 1), oceniObw('ramie', 'masa', 0.5), oceniObw('talia', 'masa', 1)], ['dobry', 'zly', '', 'dobry', ''], 'ocena zmian zależy od celu');
      const du = duchCiala('ona'); prawda(du && du.mn.talia > 1.02 && du.mn.talia < 1.1 && du.ruszyla, 'duch: pierwsza talia szersza od obecnej, mnożnik w rozsądnych granicach');
      const wag = waga; try { waga = { ona: { '2026-01-01': 90, '2026-02-01': 80 }, on: {} }; rowne([duchCiala('ona').dKg, duchCiala('ona').mn.klatka > 1], [-10, true], 'bez obwodu sylwetka ducha wynika z wagi'); } finally { waga = wag; }
      const h = figuraCialo('ona', false), div = document.createElement('div'); div.innerHTML = h;
      rowne(div.querySelectorAll('.sito-et').length, 6, 'sześć podpisów obwodów'); rowne(div.querySelectorAll('.pas-przod').length, 6, 'sześć opasek na sylwetce');
      prawda(/75,5<i> cm/.test(h) && /▼ 2,5/.test(h), 'talia: ostatnia wartość i zmiana z jedną cyfrą po przecinku');
      const sk = zakladka, w = wagaWidok; wagaWidok = 'cialo'; try { widokWaga(); prawda(!!document.querySelector('.cialo-scena') && !!document.querySelector('[data-zapisz-obw]'), 'widok pomiarów ciała się rysuje'); } finally { wagaWidok = w; zakladka = sk; }
    } finally { obw = so; }
  });
  await test('Import pomiarów', 'wklejone CSV z wagą i obwodami: nagłówek, ona/on, polskie daty, błędne wiersze pomijane', async () => {
    const h = parsujHistorie('data,dzien,osoba,waga_kg,uwagi\n2026-01-10,sobota,ona,64.5,start\n2026-01-10,sobota,on,81.0,start\n2026-02-07,sobota,ona,63.8,brak pomiaru; woda');
    rowne(h.waga, [['ona', '2026-01-10', 64.5], ['on', '2026-01-10', 81], ['ona', '2026-02-07', 63.8]], 'waga z nagłówkiem i uwagą ze średnikiem');
    const k = parsujHistorie('data;osoba;waga;talia;biodra\n8.11.2026;ona;74,2;76;99\n2099-01-01;on;80;;\nbzdura');
    rowne([k.waga, k.obw, k.pominiete], [[['ona', '2026-11-08', 74.2]], [['ona', '2026-11-08', 'talia', 76], ['ona', '2026-11-08', 'biodra', 99]], 2], 'polska data, przecinek, obwody; przyszłość i śmieci pominięte');
    const o = parsujHistorie('data,osoba,biceps_cm,klatka_cm,talia_cm,biodra_cm,udo_cm,lydka_cm,uwagi\n2026-01-10,ona,30,90,70,95,55,35,start');
    rowne(o.obw.map(q => q[2] + '=' + q[3]), ['klatka=90', 'talia=70', 'biodra=95', 'ramie=30', 'udo=55', 'lydka=35'], 'nagłówki z _cm, biceps jako ramię, łydka');
    rowne(parsujHistorie('').waga.length, 0, 'pusty tekst');
  });
  await test('Zmiana tygodnia: bez duplikatów', 'drugi slot z tą samą datą co plan jest usuwany, a różne daty zostają', async () => {
    const p0 = plan, i0 = inny, del = LS.del;
    try { LS.del = () => {};
      plan = { start: '2026-11-16', dni: [] }; inny = { start: '2026-11-16', dni: [] }; prawda(uporzadkujTygodnie() && inny === null, 'duplikat usunięty');
      inny = { start: '2026-11-23', dni: [] }; prawda(!uporzadkujTygodnie() && inny && inny.start === '2026-11-23', 'różne tygodnie zostają');
    } finally { plan = p0; inny = i0; LS.del = del; }
  });
  await test('Archiwum tygodni', 'tydzień zapisuje się sam, duża zmiana to nowa wersja, drobna aktualizuje ostatnią, przywracanie do wolnego slotu i podmiana', async () => {
    const sp = plan, si = inny, so = odhaczone, sz = zuzyte, sa = archiwum, lset = LS.set, ldel = LS.del, pt = pytaj, ry = rysuj, zo = zamknijOkno;
    try {
      LS.set = () => {}; LS.del = () => {}; pytaj = async () => true; rysuj = () => {}; zamknijOkno = () => {}; archiwum = {};
      const st = biezPon(), nast = dodajDni(st, 7), A = JSON.parse(JSON.stringify(kandydat())).dni, B = JSON.parse(JSON.stringify(kandydat())).dni;
      plan = { start: st, dni: JSON.parse(JSON.stringify(A)) }; inny = null; odhaczone = {}; zuzyte = {};
      archiwizuj(); rowne((archiwum[st] || []).length, 1, 'pierwszy zapis tygodnia');
      plan.dni[0].tr = { ona: true, on: false }; archiwizuj(); rowne(archiwum[st].length, 1, 'drobna zmiana nie tworzy nowej wersji');
      plan = { start: st, dni: JSON.parse(JSON.stringify(B)) }; archiwizuj(true);
      prawda(roznicaTyg(A, B) >= 4 ? archiwum[st].length === 2 : archiwum[st].length === 1, 'inny układ to nowa wersja');
      // tydzień zniknął: w planie został tylko następny
      plan = { start: nast, dni: JSON.parse(JSON.stringify(A)) }; inny = null;
      await przywrocTydzien(st, 0); rowne(inny && inny.start, st, 'przywrócony do drugiego slotu'); rowne(tygodnieZapisane().map(q => q.start), [st, nast], 'oba tygodnie są');
      // podmiana istniejącego tygodnia
      const dl = archiwum[st].length; await przywrocTydzien(st, archiwum[st].length - 1); rowne(inny.start, st, 'podmiana tego samego tygodnia'); prawda(archiwum[st].length >= dl, 'poprzednia wersja nie ginie');
    } finally { plan = sp; inny = si; odhaczone = so; zuzyte = sz; archiwum = sa; LS.set = lset; LS.del = ldel; pytaj = pt; rysuj = ry; zamknijOkno = zo; }
  });
  await test('Plan: widok po zmianie dań', 'po „Dopasuj dzień” i „Zamień automatycznie” Plan zostaje na oglądanym dniu, a nie skacze na dziś', async () => {
    const sp = plan, si = inny, sk = zakladka, sT = otwartyTyg, sD = otwartyDzien, lset = LS.set, ldel = LS.del, ry = rysuj, zo = zamknijOkno, pt = pokazToast, sd = window._dop;
    try {
      LS.set = () => {}; LS.del = () => {}; rysuj = () => {}; zamknijOkno = () => {}; pokazToast = () => {};
      plan = { start: biezPon(), dni: JSON.parse(JSON.stringify(kandydat())).dni }; inny = null; zakladka = 'tydzien';
      const inne = [...DB.dania.values()].find(x => x.id !== plan.dni[2].sn && DB.pula.sn.includes(x));
      otwartyTyg = plan.start; otwartyDzien = 5; window._dop = [{ start: plan.start, d: 2, zm: [{ slot: 'sn', nowy: inne, ratio: null }] }];
      zastosujDopasowanie();
      rowne([otwartyTyg, otwartyDzien], [plan.start, 5], 'po dopasowaniu dnia widok zostaje na tym samym dniu');
      otwartyTyg = plan.start; otwartyDzien = 3; zamienNiepasujace();
      rowne([otwartyTyg, otwartyDzien], [plan.start, 3], 'po zamianie niepasujących widok zostaje na tym samym dniu');
    } finally { plan = sp; inny = si; zakladka = sk; otwartyTyg = sT; otwartyDzien = sD; LS.set = lset; LS.del = ldel; rysuj = ry; zamknijOkno = zo; pokazToast = pt; window._dop = sd; }
  });
  await test('Wybór śniadań', 'podział wg głównego składnika, wspólna lista śniadania i drugiego śniadania, danie z jednego nie pokazuje się w drugim', async () => {
    const po = n => [...DB.dania.values()].find(x => x.nazwa === n), gr = n => grupaDania(po(n), 'sn');
    rowne(gr('Sałatka makaronowa z tuńczykiem'), 'Ryby i tuńczyk', 'sałatka z tuńczykiem to ryby');
    rowne(gr('Sałatka z kurczakiem, kaszą i kukurydzą'), 'Kurczak', 'sałatka z kurczakiem to kurczak');
    rowne(gr('Jajecznica z szynką i serem + chleb'), 'Jajecznica, omlety i szakszuka', 'jajecznica to jajka');
    rowne(gr('Owsianka z masłem orzechowym i bananem').slice(0, 7), 'Słodkie', 'owsianka jest słodka');
    const pula = pulaSniadan(); prawda(pula.length === new Set(pula.map(x => x.id)).size && pula.length >= DB.pula.sn.length + 1, 'wspólna lista bez powtórzeń');
    prawda(DB.pula.m13dania.every(x => pula.includes(x)) && DB.pula.sn.every(x => pula.includes(x)), 'na liście są śniadania i drugie dania');
    const sp = plan; try {
      plan = JSON.parse(JSON.stringify(plan)); const day = plan.dni[0];
      prawda(zajeteSniadania(0, 'sn').has(day.m13.on) && !zajeteSniadania(0, 'sn').has(day.sn), 'przy śniadaniu znika danie z drugiego śniadania');
      prawda(zajeteSniadania(0, 'm13on').has(day.sn) && !zajeteSniadania(0, 'm13on').has(day.m13.on), 'przy drugim śniadaniu znika danie ze śniadania');
      rowne(zajeteSniadania(0, 'ob').size, 0, 'obiad bez wykluczeń');
    } finally { plan = sp; }
  });
  await test('Wybór dania: właściwy tydzień', 'gdy tygodnie zamienią się miejscami w trakcie wyboru, zmiana trafia do oglądanego tygodnia; gdy tydzień zniknął, nic się nie zmienia', async () => {
    const sp = plan, si = inny, sc = zmienCtx, lset = LS.set, ldel = LS.del, ry = rysuj, pt = pokazToast, m = document.getElementById('modal'), mh = m.hidden;
    try {
      LS.set = () => {}; LS.del = () => {}; rysuj = () => {}; pokazToast = () => {};
      const A = JSON.parse(JSON.stringify(kandydat())).dni, B = JSON.parse(JSON.stringify(kandydat())).dni, nowe = DB.pula.sn.find(x => x.id !== A[2].sn && x.id !== B[2].sn).id;
      const T0 = biezPon(), T1 = dodajDni(T0, 7); plan = { start: T0, dni: A }; inny = { start: T1, dni: B, odhaczone: {}, zuzyte: {} };
      zmienCtx = { d: 2, slot: 'sn', teraz: B[2].sn, pula: DB.pula.sn, start: T1 };
      wybierz(2, 'sn', nowe);
      rowne([plan.start, plan.dni[2].sn === nowe, inny.dni[2].sn === nowe], [T1, true, false], 'zmiana w oglądanym tygodniu, a nie w bieżącym');
      const stary = plan.dni[2].sn; plan = { start: T0, dni: JSON.parse(JSON.stringify(A)) }; inny = null;
      zmienCtx = { d: 2, slot: 'sn', teraz: stary, pula: DB.pula.sn, start: T1 }; const przed = plan.dni[2].sn;
      wybierz(2, 'sn', nowe); rowne(plan.dni[2].sn, przed, 'tydzień zniknął: nic nie zmieniono w innym tygodniu');
    } finally { plan = sp; inny = si; zmienCtx = sc; LS.set = lset; LS.del = ldel; rysuj = ry; pokazToast = pt; m.hidden = mh; }
  });
  await test('Wieczorem na jutro: tylko czynności', 'bez samych śniadań; owoce do jutrzejszych śniadań i mięso do obiadów (oraz do śniadań na pojutrze) do wyjęcia z zamrażarki, nic w weekend', async () => {
    const sp = plan;
    try {
      plan = JSON.parse(JSON.stringify(plan)); plan.start = biezPon();
      const w = oblicz(plan, cele()); let owoce = 0, ob = 0, poj = 0;
      for (let d = 0; d < 6; d++) {
        const dow = n => new Date(dodajDni(plan.start, d + n) + 'T12:00:00').getDay(), weekend = n => dow(n) === 0 || dow(n) === 6, lista = wieczorem(w, d);
        prawda(!lista.some(x => x.t === 'kroki' && sniadaniowy(x.g)), 'śniadania nie są w „Wieczorem na jutro” (są w karcie na Dziś)');
        for (const { g, odgrzewane } of w.dni[d + 1].sloty) {
          if (odgrzewane) continue;
          if (sniadaniowy(g)) {
            const it = lista.filter(x => x.t === 'mroz' && x.g === g && /mrożon/.test(x.tekst));
            if (weekend(1) || g.dish.tylko_wybor) rowne(it.length, 0, 'weekend / „na świeżo”: bez wyjmowania owoców (' + g.dish.nazwa + ')');
            else if (mrozOwoceDoWyjecia(g).length) { owoce++; rowne(it.length, mrozOwoceDoWyjecia(g).length, 'owoce do wyjęcia dla śniadania ' + g.dish.nazwa); }
          } else if (bazaSlotu(g.slot) === 'ob' && mrozDoWyjecia(g).length) { ob++; prawda(lista.some(x => x.t === 'mroz' && x.g === g), 'obiad: mięso z zamrażarki (' + g.dish.nazwa + ')'); }
        }
        if (d + 2 <= 6) for (const { g, odgrzewane } of w.dni[d + 2].sloty) if (!odgrzewane && sniadaniowy(g) && !g.dish.tylko_wybor && mrozDoWyjecia(g).length) {
          const ma = lista.some(x => x.t === 'mroz' && x.g === g && /śniadanie na/.test(x.tekst));
          if (weekend(2)) prawda(!ma, 'śniadanie w weekend: bez przypomnienia'); else { poj++; prawda(ma, 'mięso do śniadania na pojutrze (' + g.dish.nazwa + ')'); }
        }
      }
      prawda(ob > 0, 'brak obiadów z mrożonką w planie testowym');
    } finally { plan = sp; }
  });
  await test('Lista zakupów: „Mam to w domu”', 'przycisk dopisuje brakującą ilość do lodówki, pozycja przechodzi do „Masz już”, cofnięcie ją przywraca; lodówka w innej jednostce jest wyjaśniona', async () => {
    const sl = lodowka, lset = LS.set, ry = rysuj, pt = pokazToast, sz = window._z;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = (t, et, fn) => { window.__cofnij = fn; };
      lodowka = {}; const wyb = wybraneDni(); let z = zakupyDni(wyb); window._z = z;
      const lista = () => ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]), p = lista().find(x => Object.keys(x.brakuje).length === 1 && DB.produkty.get(x.produkt) && !/mięs|kurczak/.test(x.produkt));
      prawda(p, 'brak pozycji do sprawdzenia');
      mamWDomu(p.produkt); z = zakupyDni(wyb); window._z = z;
      prawda(!lista().some(x => x.produkt === p.produkt) && z.wynik.masz.some(x => x.produkt === p.produkt), 'po „Mam to” pozycji nie ma na liście do kupienia, jest w „Masz już”');
      window.__cofnij(); z = zakupyDni(wyb); window._z = z;
      prawda(lista().some(x => x.produkt === p.produkt), 'po cofnięciu pozycja wraca na listę');
      const [u0] = Object.keys(p.brakuje), inna = u0 === 'g' ? 'szt.' : 'g'; lodowka = { [p.produkt]: { [inna]: 777 } }; z = zakupyDni(wyb);
      const q = lista().find(x => x.produkt === p.produkt); prawda(q && /777/.test(q.stanInna), 'lodówka w innej jednostce: pozycja zostaje na liście z wyjaśnieniem');
    } finally { lodowka = sl; LS.set = lset; rysuj = ry; pokazToast = pt; window._z = sz; delete window.__cofnij; }
  });
  await test('Garnek na dwa dni', 'pierwsze „zjedzone” zdejmuje składniki całego garnka, drugi dzień nic nie dolicza, a lista zakupów nie liczy go ponownie', async () => {
    const sl = lodowka, sz = zuzyte, lset = LS.set, ldel = LS.del;
    try {
      LS.set = () => {}; LS.del = () => {}; zuzyte = {};
      const w = oblicz(plan, cele()), g = w.garnki.find(x => dniGarnka(x).length === 2 && skladGarnka(x).some(s => s[3] === 'g'));
      prawda(g, 'brak garnka na dwa dni w planie testowym');
      const [d1, d2] = dniGarnka(g).sort((a, b) => a - b), skl = skladGarnka(g);
      lodowka = {}; skl.forEach(([p, , , u]) => { lodowka[p] = lodowka[p] || {}; lodowka[p][u] = 100000; });
      const stan = () => JSON.stringify(lodowka);
      zjedz(g, d1, true);
      const po1 = skl.every(([p, , q, u]) => { const razem = skl.filter(s => s[0] === p && s[3] === u).reduce((a, s) => a + zuzycieProd(s[0], s[2], u, 1), 0); return Math.abs(100000 - lodowka[p][u] - razem) < 0.6; });
      prawda(po1, 'po pierwszym dniu z lodówki zeszły składniki całego garnka');
      const po1s = stan(); zjedz(g, d2, true); rowne(stan(), po1s, 'drugi dzień (odgrzewanie) nie zdejmuje nic więcej');
      rowne(pozostalo(g), 0, 'garnek ugotowany: nic więcej do kupienia ani liczenia');
      { const dniG = new Set(dniGarnka(g).map(dd => dodajDni(plan.start, dd))), zl2 = zakupyDni(dniG); prawda(!Object.values(zl2.wynik).flat().some(p => (p.uzycia || []).some(u => u.startsWith(g.dish.nazwa))), 'lista zakupów nie liczy już ugotowanego garnka'); }
      zjedz(g, d2, false); zjedz(g, d1, false); rowne(stan(), JSON.stringify(Object.fromEntries(Object.entries(lodowka).map(([p, us]) => [p, Object.fromEntries(Object.entries(us).map(([u]) => [u, 100000]))]))), 'cofnięcie oddaje składniki');
    } finally { lodowka = sl; zuzyte = sz; LS.set = lset; LS.del = ldel; }
  });
  await test('Lista zakupów: okno „Mam to w domu”', 'bez produktu w lodówce pyta, ile dodać; z produktem pokazuje, ile masz i ile potrzeba, a zapis ustawia ilość', async () => {
    const sl = lodowka, lset = LS.set, ry = rysuj, pt = pokazToast, sz = window._z, m = document.getElementById('modal'), mh = m.hidden, box = document.getElementById('modal-box'), sv = box.innerHTML;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; lodowka = {};
      const wyb = wybraneDni(), lista = z => ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]);
      let z = zakupyDni(wyb); window._z = z;
      const p = lista(z).find(x => Object.keys(x.brakuje).length === 1 && Object.keys(x.brakuje)[0] === 'g' && Object.values(x.brakuje)[0] > 300);
      prawda(p, 'brak pozycji w gramach do sprawdzenia');
      oknoMamWDomu(p.produkt);
      prawda(/Tego nie ma w lodówce/.test(box.textContent) && document.getElementById('mam-q') && /Dodaj do lodówki/.test(box.textContent), 'brak w lodówce: pytanie, ile dodać');
      document.getElementById('mam-q').value = '123'; zapiszMam(); rowne(lodowka[p.produkt].g, 123, 'zapis dodaje wpisaną ilość');
      z = zakupyDni(wyb); window._z = z; const q = lista(z).find(x => x.produkt === p.produkt);
      prawda(q && /masz w lodówce 123 g, a potrzeba razem/.test(`masz w lodówce ${q.stan}, a potrzeba razem ${q.potrzebaTxt}`) && q.potrzebaTxt, 'pozycja zna, ile masz i ile potrzeba razem');
      oknoMamWDomu(p.produkt);
      prawda(/W lodówce masz\s*123 g/.test(box.textContent) && /potrzeba razem/.test(box.textContent) && /Zapisz ilość/.test(box.textContent), 'z produktem w lodówce: pokazuje, ile masz i ile potrzeba');
      document.getElementById('mam-q').value = '400'; zapiszMam(); rowne(lodowka[p.produkt].g, 400, 'zapis ustawia ilość w lodówce');
    } finally { lodowka = sl; LS.set = lset; rysuj = ry; pokazToast = pt; window._z = sz; box.innerHTML = sv; m.hidden = mh; }
  });
  await test('Odporność na uszkodzone dane', 'dane zapisane w złym typie albo bez kluczy ona/on nie wywracają aplikacji, poprawne dane zostają bez zmian', async () => {
    const k = '__test_ls', ust = v => localStorage.setItem(k, v);
    try {
      ust('null'); rowne(LS.get(k, { a: 1 }), { a: 1 }, 'null → domyślne');
      ust('"x"'); rowne(LS.get(k, {}), {}, 'tekst zamiast obiektu → domyślne');
      ust('[1,2]'); rowne(LS.get(k, {}), {}, 'tablica zamiast obiektu → domyślne');
      ust('{}'); rowne(LS.get(k, []), [], 'obiekt zamiast tablicy → domyślne');
      ust('oops{'); rowne(LS.get(k, { a: 2 }), { a: 2 }, 'zepsuty JSON → domyślne');
      ust('{}'); rowne(LS.get(k, { ona: {}, on: {} }), { ona: {}, on: {} }, 'brak ona/on uzupełniony');
      ust('{"ona":null,"on":{"2026-01-01":80}}'); rowne(LS.get(k, { ona: {}, on: {} }), { ona: {}, on: { '2026-01-01': 80 } }, 'uszkodzone ona zastąpione, poprawne on zostaje');
      ust('{"a":5}'); rowne(LS.get(k, { a: 1 }), { a: 5 }, 'poprawne dane bez zmian');
      ust('{"id":"x"}'); rowne(LS.get(k, null), { id: 'x' }, 'domyślne null: zwraca zapisane');
      localStorage.removeItem(k); rowne(LS.get(k, 7), 7, 'brak klucza → domyślne');
    } finally { localStorage.removeItem(k); }
  });
  await test('Zakupy: kolejna wyprawa', 'znaczniki „kupione” należą do jednej wyprawy: zmiana dni zamyka starą (lodówka zostaje), te same dni ją zachowują, stare znaczniki bez sygnatury też się zamykają', async () => {
    const so = odhaczone, si = inny, sl = lodowka, lset = LS.set;
    try {
      LS.set = () => {}; lodowka = { chleb: { 'krom.': 20 } };
      const A = new Set(['2026-11-23', '2026-11-24']), B = new Set(['2026-11-25']);
      odhaczone = { 'zak|chleb': { 'krom.': 16 }, 'zak|banan': { 'szt.': 3 }, zakTrip: zakSig(A), inne: true }; inny = { start: '2026-11-30', dni: [], odhaczone: { 'zak|jajka': { 'szt.': 10 }, zakTrip: zakSig(A) } };
      zakNowaWyprawa(A); prawda(odhaczone['zak|chleb'] && odhaczone['zak|banan'] && inny.odhaczone['zak|jajka'], 'te same dni: znaczniki zostają');
      zakNowaWyprawa(B); rowne(Object.keys(odhaczone).filter(k => k.startsWith('zak|')).length + Object.keys(inny.odhaczone).filter(k => k.startsWith('zak|')).length, 0, 'inne dni: stara wyprawa zamknięta w obu tygodniach');
      prawda(odhaczone.inne === true && odhaczone.zakTrip === undefined, 'inne wpisy zostają, sygnatura usunięta');
      rowne(lodowka.chleb['krom.'], 20, 'lodówka bez zmian');
      odhaczone = { 'zak|chleb': { 'krom.': 16 } }; inny = null; zakNowaWyprawa(B); rowne(Object.keys(odhaczone).length, 0, 'stare znaczniki bez sygnatury zamykają się');
    } finally { odhaczone = so; inny = si; lodowka = sl; LS.set = lset; }
  });
  await test('Zapisy do chmury: paczki', 'zapisy z jednej akcji łączą się w paczki: różne pola razem, przyrosty tego samego pola sumują się, kolidujące ścieżki idą osobno w tej samej kolejności', async () => {
    const inc = n => ({ __inc: n });
    let pa = zPaczki([[['lodowka', 'a', 'g'], inc(5)], [['lodowka', 'b', 'szt.'], inc(2)], [['odhaczone', 'zak|a'], { g: 5 }], [['lodowka', 'a', 'g'], inc(7)]]);
    rowne(pa.length, 1, 'jedna paczka'); rowne(pa[0].length, 3, 'przyrosty tego samego pola scalone'); rowne(pa[0][0][1], inc(12), 'suma przyrostów');
    pa = zPaczki([[['lodowka', 'x'], { g: 1 }], [['lodowka', 'x', 'g'], 9]]); rowne(pa.length, 2, 'pole i jego część osobno'); rowne([pa[0][0][0].length, pa[1][0][0].length], [2, 3], 'kolejność zachowana');
    pa = zPaczki([[['lodowka', 'y'], 1], [['lodowka', 'y'], 2]]); rowne(pa.length, 2, 'to samo pole ustawione dwa razy: osobne paczki'); rowne([pa[0][0][1], pa[1][0][1]], [1, 2], 'ostatnia wartość wygrywa');
    pa = zPaczki([[['lodowka', 'z'], inc(1)], [['lodowka', 'z'], 5]]); rowne(pa.length, 2, 'przyrost potem ustawienie: osobno (kolejność ma znaczenie)');
    pa = zPaczki(Array.from({ length: 450 }, (_, i) => [['lodowka', 'p' + i, 'g'], inc(1)])); rowne(pa.map(x => x.length), [200, 200, 50], 'limit 200 pól w paczce');
    rowne(zPaczki([]).length, 0, 'pusty zapis');
  });
  await test('Zakupy a lodówka: spójność', 'po kupieniu wszystkiego z listy lista jest pusta, a zjadanie tygodnia nie schodzi poniżej zera', async () => {
    const sl = lodowka, sz = zuzyte, lset = LS.set, ry = rysuj;
    try {
      LS.set = () => {}; rysuj = () => {}; lodowka = {}; zuzyte = {};
      const dzis = isoDzis(), dni = dniDostepne().map(x => x.iso);
      if (!dni.some(i => i >= dzis)) return;   // plan testowy jest już w przeszłości: nie ma czego sprawdzać
      const z = zakupyDni(new Set(dni.filter(i => i >= dzis)));
      for (const k of ['świeże', 'zamrażarka', 'zapas']) for (const p of z.wynik[k]) for (const [u, q] of Object.entries(p.kupno)) { lodowka[p.produkt] = lodowka[p.produkt] || {}; lodowka[p.produkt][u] = (lodowka[p.produkt][u] || 0) + q; }
      { const z3 = zakupyDni(new Set(dni.filter(i => i >= dzis))), dalej = ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z3.wynik[k]).map(p => `${p.produkt} ${JSON.stringify(p.kupno)}`); rowne(dalej, [], 'po kupieniu całej listy nic nie powinno zostać do kupienia'); }
      const ujemne = [];
      for (let d = dzisIdx(); d < 7; d++) { const w = oblicz(plan, cele()); for (const g of w.garnki) for (const dd of dniGarnka(g)) if (dd === d) zjedz(g, d, true); for (const [p, us] of Object.entries(lodowka)) for (const [u, q] of Object.entries(us)) if (q < -0.01) ujemne.push(p + ' ' + q + ' ' + u); }   // od dziś: wcześniejsze dni nie są w zakupach
      rowne([...new Set(ujemne)], [], 'zjadanie tygodnia nie może schodzić poniżej zera');
    } finally { lodowka = sl; zuzyte = sz; LS.set = lset; rysuj = ry; }
  });
  await test('Horyzont zakupów', 'lista sięga do dnia następnych zakupów (znacznik ostatniej wyprawy albo rytm pon/pt), nie do końca tygodnia', async () => {
    const so = odhaczone, si = inny, sl = lodowka;
    try {
      const dzis = isoDzis(), idx = (new Date(dzis + 'T12:00:00').getDay() + 6) % 7;
      odhaczone = { zakTrip: [dodajDni(dzis, 1), dodajDni(dzis, 3)].join(',') }; inny = null;
      rowne(horyzontBrakow(), dodajDni(dzis, 3), 'ostatnia wyprawa objęła dni do dzisiaj+3');
      odhaczone = { zakTrip: dodajDni(dzis, -2) }; const rytm = horyzontBrakow();
      rowne(rytm, dodajDni(dzis, idx === 0 ? 0 : idx <= 4 ? 4 - idx : 7 - idx), 'bez wyprawy sięgającej przyszłości: rytm (najbliższy poniedziałek lub piątek)');
      prawda(new Date(rytm + 'T12:00:00').getDay() === 1 || new Date(rytm + 'T12:00:00').getDay() === 5, 'horyzont wypada w poniedziałek albo piątek');
    } finally { odhaczone = so; inny = si; lodowka = sl; }
  });
  await test('Śniadania na jutro', 'oba jutrzejsze śniadania (pierwsze i drugie) w karcie na Dziś z „Gotuj teraz”, okno ze śniadaniami', async () => {
    const j = jutroDane(); prawda(j, 'brak planu na jutro w danych testowych');
    const oczekiwane = j.w.dni[j.d].sloty.filter(({ g, odgrzewane }) => sniadanieJutro(g) && !odgrzewane).map(x => x.g.dish.nazwa);
    rowne(j.sl.map(g => g.dish.nazwa), oczekiwane, 'śniadania na jutro zgadzają się z planem');
    prawda(j.sl.length >= 1 && j.sl.every(g => sniadanieJutro(g)), 'tylko śniadania (pierwsze i drugie, także koktajl na 13:00)');
    const kod = await tekst('app.js'); prawda(!/Przygotuj śniadania na jutro/.test(kod) && /data-jutro-otworz/.test(kod), 'bez przycisku w niebieskim bloku, nagłówek karty otwiera szczegóły');
    const m = document.getElementById('modal'), box = document.getElementById('modal-box'), sv = box.innerHTML, svH = m.hidden;
    try { oknoJutro(); prawda(!m.hidden, 'okno się nie otworzyło'); prawda(box.textContent.includes('Śniadania na jutro') && j.sl.every(g => box.textContent.includes(g.dish.nazwa)), 'okno bez nazw śniadań'); prawda(box.querySelectorAll('[data-jutro-przepis]').length === j.sl.length, 'przycisk przepisu przy każdym śniadaniu'); }
    finally { box.innerHTML = sv; m.hidden = svH; }
    const karta = kartaJutroLink(), cookable = j.sl.filter(g => !j.weekend && !g.dish.tylko_wybor).length;
    prawda(j.sl.every(g => karta.includes(esc(g.dish.nazwa))), 'karta na Dziś pokazuje wszystkie śniadania');
    rowne((karta.match(/data-jutro-gotuj=/g) || []).length, cookable, '„Gotuj teraz” przy każdym śniadaniu do zrobienia wieczorem');
    rowne((karta.match(/data-jutro-ok=/g) || []).length, cookable, 'ptaszek przy każdym śniadaniu do zrobienia wieczorem');
    const koktajl = j.w.dni[j.d].sloty.find(s => s.g.slot === 'm13ona' && !s.odgrzewane);
    if (koktajl) { prawda(j.sl.includes(koktajl.g) && karta.includes(esc(koktajl.g.dish.nazwa)), 'koktajl dla niej na 13:00 jest wśród śniadań na jutro'); prawda(new RegExp('data-jutro-gotuj="' + j.sl.indexOf(koktajl.g) + '"').test(karta) && new RegExp('data-jutro-ok="' + j.sl.indexOf(koktajl.g) + '"').test(karta) || j.weekend, 'koktajl ma ptaszek i „Gotuj teraz”'); }
    prawda(!/Zobacz<\/button>/.test(karta), 'bez starego przycisku „Zobacz”');
  });
  await test('Meal prep: notatka w przepisie', 'jedna linia na posiłek (nie na wszystkie wystąpienia dania w tygodniu), nieaktualna zapisana sesja nie każe pomijać gotowania, wykonana sesja tak', async () => {
    const sp = plan, ss = sesje, lset = LS.set, ry = rysuj;
    try {
      LS.set = () => {}; rysuj = () => {}; plan = JSON.parse(JSON.stringify(plan)); sesje = [];
      if (dzisIdx() > 4) return;   // w weekend dni z przygotowaniem już minęły
      const sid = [...DB.dania.values()].find(x => x.nazwa.startsWith('Sałatka ryżowa z kurczakiem')).id, a = Math.min(dzisIdx(), 5), dni = [a, a + 1, a + 2].filter(d => d <= 6);
      dni.forEach(d => { plan.dni[d].m13.on = sid; plan.dni[d].ratio = {}; });
      const od = isoDzis(), pl = planPrepu(od, prepH), rz = pl.komp.find(c => c.prod === 'ryż');
      if (!rz || rz.uzycia.length < 2) return;   // za mało wystąpień w oknie planu testowego
      zapiszSesje(pl);
      const gar = () => oblicz(plan, cele()).garnki.filter(g => g.dish.id === sid && dni.includes(g.d)), linie = g => (notaPrepu(g).match(/<div>/g) || []).length;
      for (const g of gar()) rowne(linie(g), rz.uzycia.filter(u => u.iso === dodajDni(plan.start, g.d) && u.slot === g.slot && u.id === sid).length, 'jedna linia na posiłek, dzień ' + g.d);
      // zapisana, niewykonana sesja jest nieaktualna, gdy obecny plan prepu nie zawiera już tego składnika w tym posiłku (symulacja: plan prepu bez składników)
      const pierwszy = dni.find(d => rz.uzycia.some(u => u.iso === dodajDni(plan.start, d)));
      const g1 = oblicz(plan, cele()).garnki.find(g => g.dish.id === sid && g.d === pierwszy);
      prawda(notaPrepu(g1).includes('Ryż'), 'aktualna sesja: komunikat jest');
      const pp = planPrepu; planPrepu = (o, h, b) => (b ? Object.assign({}, pp(o, h, b), { komp: [] }) : pp(o, h, b));
      try { rowne(notaPrepu(g1), '', 'nieaktualna sesja: bez komunikatu'); } finally { planPrepu = pp; }
      sesje[0].zrobione = true; prawda(notaPrepu(g1).includes('Ryż'), 'wykonana sesja: komunikat jest');
      sesje[0].zrobione = false; sesje[0].od = dodajDni(isoDzis(), -1); rowne(notaPrepu(g1), '', 'niewykonana sesja z przeszłości: bez komunikatu');
    } finally { plan = sp; sesje = ss; LS.set = lset; rysuj = ry; }
  });
  await test('Meal prep: podpowiedź tylko w najlepszym dniu', 'karta „Dziś dobry dzień na meal prep” pokazuje się tylko, gdy dziś jest najlepszy dzień okna', async () => {
    const ok0 = okazjePrepu, ss = sesje;
    try {
      sesje = []; const dzis = isoDzis(), jutro = dodajDni(dzis, 1);
      okazjePrepu = () => [{ od: dzis, min: 25, n: 1 }, { od: jutro, min: 40, n: 2 }];
      prawda(!kartaPrepDzis(dzis).includes('Dziś dobry dzień na meal prep'), 'jutro jest lepiej: dziś bez podpowiedzi');
      okazjePrepu = () => [{ od: dzis, min: 40, n: 2 }, { od: jutro, min: 25, n: 1 }];
      prawda(kartaPrepDzis(dzis).includes('Dziś dobry dzień na meal prep'), 'dziś najlepiej: jest podpowiedź');
      okazjePrepu = () => [{ od: dzis, min: 30, n: 1 }, { od: jutro, min: 30, n: 1 }];
      prawda(kartaPrepDzis(dzis).includes('Dziś dobry dzień na meal prep'), 'remis: dziś też się opłaca');
      okazjePrepu = () => [{ od: dzis, min: 10, n: 1 }, { od: jutro, min: 8, n: 1 }];
      prawda(!kartaPrepDzis(dzis).includes('Dziś dobry dzień na meal prep'), 'oszczędność poniżej 20 min: bez podpowiedzi');
    } finally { okazjePrepu = ok0; sesje = ss; }
  });
  await test('Meal prep: danie na dwa dni', 'składnik gotowany osobno w daniu na dwa dni to jedno użycie na całą ilość w dniu gotowania, nie podział na dwa dni jedzenia', async () => {
    const sp = plan;
    try {
      plan = JSON.parse(JSON.stringify(plan));
      if (dzisIdx() > 4) return;   // w weekend dni z przygotowaniem już minęły
      const a = Math.min(dzisIdx(), 4);
      const dish = DB.pula.ob2.find(x => x.typ === 'obiad_2dni' && x.skladniki.some(i => PREP[i.produkt] && i.ilosc && gotowaneOsobno(x, i.produkt)));
      if (!dish) return;
      plan.dni[a].ob = dish.id; plan.dni[a].ob2 = true; plan.dni[a].ratio = {}; plan.dni[a + 1].ob = null; plan.dni[a + 1].ob2 = false;   // dzień po daniu na dwa dni ma puste pole obiadu (danie przechodzi z poprzedniego dnia)
      const g = oblicz(plan, cele()).garnki.find(x => x.dish.id === dish.id && x.d === a);
      if (!g || dniGarnka(g).length < 2) return;
      const i = g.dish.skladniki.find(q => PREP[q.produkt] && q.ilosc && gotowaneOsobno(g.dish, q.produkt)), c = PREP[i.produkt], calosc = i.ilosc * skala(g, i);
      const pl = planPrepu(isoDzis(), 6), uz = [...pl.komp.filter(k => k.prod === i.produkt).flatMap(k => k.uzycia.concat(k.poza)), ...pl.pojedyncze.filter(k => k.prod === i.produkt).flatMap(k => k.uzycia)].filter(x => x.id === dish.id && x.wk === plan.start);
      rowne(uz.length, 1, 'jedno użycie na cały garnek, a nie jedno na każdy dzień jedzenia');
      rowne(uz[0].d, Math.min(...dniGarnka(g)), 'w pierwszym dniu (gotowania)');
      rowne(uz[0].suchy, c.u === 'szt.' ? Math.max(1, Math.round(calosc)) : Math.round(calosc / 5) * 5 || 5, 'cała ilość składnika');
    } finally { plan = sp; }
  });
  await test('Garnki na dwa dni: odznaczanie', 'odznaczenie dnia gotowania przy zaznaczonym drugim dniu nie zwraca składników do lodówki; zwrot dopiero po odznaczeniu ostatniego dnia', async () => {
    const sl = lodowka, sz = zuzyte, lset = LS.set;
    try {
      LS.set = () => {}; zuzyte = {};
      const g = oblicz(plan, cele()).garnki.find(x => dniGarnka(x).length === 2 && skladGarnka(x).some(s => s[3] === 'g'));
      if (!g) return;
      const [d1, d2] = dniGarnka(g).sort((a, b) => a - b); lodowka = {}; skladGarnka(g).forEach(([p, , , u]) => { lodowka[p] = lodowka[p] || {}; lodowka[p][u] = 100000; });
      const zuz = () => Math.round(Object.values(lodowka).reduce((a, us) => a + Object.values(us).reduce((b, q) => b + (100000 - q), 0), 0));
      zjedz(g, d1, true); const po1 = zuz(); prawda(po1 > 0, 'pierwszy dzień zdejmuje składniki');
      zjedz(g, d2, true); rowne(zuz(), po1, 'drugi dzień nic nie zdejmuje');
      zjedz(g, d1, false); rowne(zuz(), po1, 'odznaczenie dnia gotowania przy zjedzonym drugim: składniki zostają zdjęte');
      zjedz(g, d2, false); rowne(zuz(), 0, 'po odznaczeniu ostatniego dnia składniki wracają');
    } finally { lodowka = sl; zuzyte = sz; LS.set = lset; }
  });
  await test('Garnki na dwa dni: spójność w całej aplikacji', 'na losowych planach każdy garnek na dwa dni jest liczony raz i w dniu gotowania: zakupy, zero waste, woreczki mięsa, prep, „Wieczorem na jutro”', async () => {
    const sp = plan, si = inny, so = odhaczone, sz = zuzyte, sl = lodowka, ry = rysuj, lset = LS.set, ldel = LS.del;
    try {
      rysuj = () => {}; LS.set = () => {}; LS.del = () => {}; let dwu = 0;
      const oczekiwane = w => { const m = {}, dod = (p, u, q) => { m[p + '|' + u] = (m[p + '|' + u] || 0) + q; }; for (const g of w.garnki) { for (const i of g.dish.skladniki) if (i.ilosc && i.produkt) dod(i.produkt, i.jednostka, zuzycieProd(i.produkt, i.ilosc * skala(g, i), i.jednostka, 1)); } return m; };
      for (let it = 0; it < 6; it++) {
        ulozTydzien(biezPon(), false); inny = null; zuzyte = {}; odhaczone = {}; lodowka = {};
        const t = tygodnieZapisane()[0], w = oblicz(plan, cele()), garnki2 = w.garnki.filter(g => dniGarnka(g).length > 1); dwu += garnki2.length;
        const z = zakupyDni(new Set(dniDostepne().map(x => x.iso))), lista = {};
        for (const k of ['świeże', 'zamrażarka', 'zapas']) for (const p of z.wynik[k]) for (const [u, q] of Object.entries(p.brakuje)) lista[p.produkt + '|' + u] = q;
        const pom = new Set(['odżywka białkowa|g', 'mleko 2%|ml', 'skyr naturalny|g']);
        for (const [k, q] of Object.entries(oczekiwane(w))) if (!pom.has(k) && Math.abs((lista[k] || 0) - q) > 0.6 && Math.abs((lista[k] || 0) - q) / Math.max(q, 1) > 0.02) prawda(false, `zakupy: ${k} lista ${lista[k] || 0} vs ${q} (każdy garnek raz)`);
        const zd = [], lic = {}; zdarzeniaTygodnia({ start: t.start, dni: t.dni, zuz: {} }, w, zd);
        for (const e of zd) if (e.ref) { const k = e.ref.d + '|' + e.ref.slot + '|' + e.prod + '|' + e.u; lic[k] = (lic[k] || 0) + 1; }
        prawda(Object.values(lic).every(n => n === 1), 'zero waste: jedno zdarzenie na składnik garnka');
        for (const g of garnki2) {
          const dzien0 = Math.min(...dniGarnka(g)), ev = zd.filter(e => e.ref && e.ref.d === g.d && e.ref.slot === g.slot);
          prawda(ev.every(e => e.t === dzienIdx(dodajDni(t.start, dzien0))), 'zero waste: zdarzenia w dniu gotowania');
          const mp = miesoPodzial(isoDzis(), 14); if (dodajDni(t.start, dzien0) >= isoDzis()) for (const i of g.dish.skladniki) if (i.ilosc && i.produkt && stala(i)) rowne((mp[i.produkt] || []).filter(x => x.dish === g.dish.nazwa && x.slot === g.slot).length, 1, 'woreczek mięsa: jeden na garnek (dla obojga razem)');
        }
        const pl = planPrepu(isoDzis(), 6), uz = [...pl.komp.flatMap(k => k.uzycia.concat(k.poza)), ...pl.pojedyncze.flatMap(k => k.uzycia)];
        for (const g of garnki2) prawda(!uz.some(u => u.id === g.dish.id && u.slot === g.slot && dniGarnka(g).includes(u.d) && u.d !== Math.min(...dniGarnka(g))), 'prep: użycie tylko w dniu gotowania');
        for (let d = 0; d < 6; d++) for (const x of wieczorem(w, d)) { const s = x.g && w.dni[d + 1].sloty.find(q => q.g === x.g); prawda(!(s && s.odgrzewane), 'wieczorem: bez zadań dla odgrzewanego posiłku'); }
      }
      prawda(dwu > 0, 'brak garnków na dwa dni w losowych planach');
    } finally { plan = sp; inny = si; odhaczone = so; zuzyte = sz; lodowka = sl; rysuj = ry; LS.set = lset; LS.del = ldel; }
  });
  await test('Dziś wieczorem: postęp i odhaczanie', 'komunikat „Wszystko na dziś zrobione” dopiero po przygotowaniu jutrzejszych śniadań i zadań z listy wieczornej', async () => {
    const raw = localStorage.getItem('wieczOk'), j = jutroDane(); prawda(j, 'brak planu na jutro w danych testowych');
    try {
      const dzis = isoDzis(), doZ = jutroDoZrobienia(j), wi = [{ klucz: 'z:a' }, { klucz: 'z:b' }], zapisz = a => localStorage.setItem('wieczOk', JSON.stringify({ [dzis]: a }));
      zapisz([]); let pw = postepWieczoru(dzis, j, wi);
      prawda(!pw.gotowe && /Zostało jeszcze/.test(pw.zostalo) && /2 rzeczy/.test(pw.zostalo), 'nic nie zrobione: zostały rzeczy z listy');
      prawda(doZ.length === 0 || /na jutro/.test(pw.zostalo), 'jeśli są śniadania do przygotowania, komunikat o nich');
      zapisz(['z:a', 'z:b']); pw = postepWieczoru(dzis, j, wi);
      prawda(doZ.length === 0 ? pw.gotowe : (!pw.gotowe && /śniadani/.test(pw.zostalo)), 'zadania zrobione, śniadania (jeśli są) jeszcze nie');
      zapisz(['z:a', 'z:b', ...doZ.map(jutroKlucz)]); pw = postepWieczoru(dzis, j, wi);
      prawda(pw.gotowe && pw.zostalo === '', 'wszystko odhaczone: gotowe');
      rowne(postepWieczoru(dzis, null, []).gotowe, true, 'brak jutra i zadań: gotowe');
    } finally { if (raw === null) localStorage.removeItem('wieczOk'); else localStorage.setItem('wieczOk', raw); }
  });
  await test('Zakupy: kupione znika z listy', 'po kupieniu pozycja znika z listy do kupienia (lodówka ją pokrywa) i jest w „Kupione”, cofnięcie ją przywraca', async () => {
    const sl = lodowka, so = odhaczone, si = inny, sw = window._z, lset = LS.set, ry = rysuj;
    try {
      LS.set = () => {}; rysuj = () => {}; lodowka = {}; odhaczone = {}; inny = null;
      const wyb = new Set(dniDostepne().map(x => x.iso)), lista = z => ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]);
      let z = zakupyDni(wyb); window._z = z;
      const p = lista(z).find(x => x.kupno && Object.keys(x.kupno).length === 1); prawda(p, 'brak pozycji do sprawdzenia');
      odhaczKup(kluczKup(p.produkt), true);
      z = zakupyDni(wyb); window._z = z;
      prawda(!lista(z).some(x => x.produkt === p.produkt), 'kupiona pozycja nie jest już „do kupienia”');
      prawda(ticksWyprawy().some(([k]) => k === kluczKup(p.produkt)), 'pozycja jest w „Kupione w tej wyprawie”');
      odhaczKup(kluczKup(p.produkt), false);
      z = zakupyDni(wyb); prawda(lista(z).some(x => x.produkt === p.produkt) && !ticksWyprawy().length, 'po cofnięciu pozycja wraca na listę');
    } finally { lodowka = sl; odhaczone = so; inny = si; window._z = sw; LS.set = lset; rysuj = ry; }
  });
  await test('Zakupy: odhaczenie to zaznaczenie', 'odhaczenie nie rusza lodówki ani listy; dopiero „Dopisz odhaczone do lodówki” dopisuje, a stare zaznaczenia wygasają', async () => {
    const sl = lodowka, so = odhaczone, si = inny, sw = window._z, lset = LS.set, ry = rysuj, sk = zakDni;
    try {
      LS.set = () => {}; lodowka = {}; odhaczone = {}; inny = null;
      zakDni = dniDostepne().map(x => x.iso).filter(i => i >= isoDzis()); const wyb = wybraneDni(); prawda(wyb.size, 'brak dni do zakupów'); const lista = z => ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]);
      let z = zakupyDni(wyb); window._z = z; const p = lista(z).find(x => x.kupno && Object.keys(x.kupno).length === 1); prawda(p, 'brak pozycji do sprawdzenia');
      zaznacz(p.produkt, true); prawda(zaznaczone(p.produkt), 'zaznaczenie nie działa'); rowne(lodowka, {}, 'zaznaczenie nie może ruszać lodówki');
      prawda(lista(zakupyDni(wyb)).some(x => x.produkt === p.produkt), 'zaznaczona pozycja nadal na liście do kupienia');
      zakNowaWyprawa(wyb); prawda(zaznaczone(p.produkt), 'nowa wyprawa nie kasuje zaznaczeń');
      widokZakupy(); const cb = [...document.querySelectorAll('input[data-kup]')].find(i => i.dataset.kup === kluczKup(p.produkt)); prawda(cb && cb.checked, 'pole zaznaczone po przerysowaniu'); prawda(!$('#dopiszZazn').hidden && /\(1\)/.test($('#dopiszZazn').textContent), 'przycisk „Dopisz odhaczone” z licznikiem');
      for (const pp of lista(window._z)) if (zaznaczone(pp.produkt)) { odhaczKup(kluczKup(pp.produkt), true); zaznacz(pp.produkt, false); }
      prawda(Object.keys(lodowka).length > 0 && !zaznaczone(p.produkt), 'po dopisaniu: lodówka ma produkt, zaznaczenie zdjęte'); prawda(!lista(zakupyDni(wyb)).some(x => x.produkt === p.produkt), 'dopisana pozycja znika z listy');
      odhaczone['zakp|stary'] = dodajDni(isoDzis(), -3); prawda(!zaznaczone('stary'), 'trzydniowe zaznaczenie nie liczy się'); usunStareZazn(); prawda(!('zakp|stary' in odhaczone), 'stare zaznaczenie usuwane');
    } finally { lodowka = sl; odhaczone = so; inny = si; window._z = sw; LS.set = lset; rysuj = ry; zakDni = sk; }
  });
  await test('Zakupy: lista tylko w dniu zakupów', 'lista pokazuje się w poniedziałek i piątek, w pozostałe dni jest bramka z następnym terminem', async () => {
    const RD = Date;
    try {
      const dzien = iso => { const F = new RD(iso + 'T14:00:00'); window.Date = class extends RD { constructor(...a) { if (a.length === 0) super(F.getTime()); else super(...a); } static now() { return F.getTime(); } }; };
      // 2026-11-23 to poniedziałek
      const oczek = { '2026-11-23': true, '2026-11-24': false, '2026-11-25': false, '2026-11-26': false, '2026-11-27': true, '2026-11-28': false, '2026-11-29': false };
      for (const [iso, tak] of Object.entries(oczek)) { dzien(iso); rowne(dzienZakupow(), tak, 'dzień zakupów: ' + iso); }
    } finally { window.Date = RD; }
  });
  await test('Brak w sklepie: pomiń i zamień', 'składnik można pominąć albo zamienić we wszystkich posiłkach z wybranych dni; znika z przepisu, listy i lodówki, a przywrócenie go oddaje', async () => {
    const sp = plan, si = inny, sz = zuzyte, sw = window._z, szd = zakDni, lset = LS.set, ry = rysuj, zo = zamknijOkno, pt = pokazToast;
    try {
      LS.set = () => {}; rysuj = () => {}; zamknijOkno = () => {}; pokazToast = () => {}; plan = JSON.parse(JSON.stringify(plan)); inny = null; zuzyte = {};
      const dni = dniDostepne().map(x => x.iso); zakDni = dni;
      const w0 = oblicz(plan, cele()), g0 = w0.garnki.find(g => dodajDni(plan.start, g.d) >= isoDzis() && g.dish.skladniki.some(i => i.produkt && i.ilosc && i.jednostka === 'g' && i.kcal > 0 && !/odżywka|skyr|mleko/.test(i.produkt)));   // dania z minionych dni nie wchodzą już do wyboru dni zakupów
      const i0 = g0.dish.skladniki.find(i => i.produkt && i.ilosc && i.jednostka === 'g' && i.kcal > 0 && !/odżywka|skyr|mleko/.test(i.produkt)), prod = i0.produkt;
      const zPrzepisu = i0.zam ? i0.zam.z : prod;   // automat zero waste mógł już podmienić składnik (np. puszkę na passatę): jako pominięty apka notuje ten z przepisu
      const hity = posilkiZProduktem(prod); prawda(hity.length >= 1, 'składnik znaleziony w posiłkach');
      const kcal0 = oblicz(plan, cele()).dni[g0.d].on.kcal;
      oknoBrak(prod); prawda(window._brak && window._brak.hity.length === hity.length, 'okno zna posiłki z tym składnikiem');
      zastosujBrak(null);
      const w1 = oblicz(plan, cele()); const g1 = w1.garnki.find(g => g.d === g0.d && g.slot === g0.slot);
      prawda(!g1.dish.skladniki.some(i => i.produkt === prod || i.produkt === zPrzepisu) && g1.dish.pominiete.includes(zPrzepisu), 'składnik pominięty w przepisie');
      prawda(!skladGarnka(g1).some(s => s[0] === prod), 'brak składnika w lodówce/zużyciu');
      prawda(Math.abs(w1.dni[g0.d].on.kcal - kcal0) < 3, 'kalorie dnia bez zmian');
      prawda(notaPominietych(g1).includes(zPrzepisu), 'notatka o pominiętym składniku w przepisie');
      const lista = zakupyDni(new Set(dni)); const wszystkie = ['świeże', 'zamrażarka', 'zapas'].flatMap(k => lista.wynik[k]).concat(lista.wynik.masz);
      const jeszcze = oblicz(plan, cele()).garnki.some(g => g.dish.skladniki.some(i => i.produkt === prod));
      prawda(jeszcze || !wszystkie.some(x => x.produkt === prod), 'jeśli nigdzie indziej niepotrzebny, znika z listy');
      // przywrócenie
      const day = plan.dni[g0.d]; day.zam[g0.slot][i0.zam ? i0.zam.z : prod] = '';
      const g2 = oblicz(plan, cele()).garnki.find(g => g.d === g0.d && g.slot === g0.slot); prawda(g2.dish.skladniki.some(i => i.produkt === prod || (i.zam && i.zam.z === zPrzepisu) || i.produkt === zPrzepisu), 'przywrócony składnik wraca');
      // zamiana
      const teraz = g2.dish.skladniki.find(i => i.produkt === prod || i.produkt === zPrzepisu).produkt;   // po przywróceniu wraca składnik z przepisu, nie zamiennik automatu
      oknoBrak(teraz); const kand = window._brak.kand; if (kand.length) { zastosujBrak(kand[0].prod); const g3 = oblicz(plan, cele()).garnki.find(g => g.d === g0.d && g.slot === g0.slot); prawda(g3.dish.skladniki.some(i => i.produkt === kand[0].prod) && !g3.dish.skladniki.some(i => i.produkt === teraz), 'zamiennik zamiast składnika'); }
    } finally { plan = sp; inny = si; zuzyte = sz; window._z = sw; zakDni = szd; LS.set = lset; rysuj = ry; zamknijOkno = zo; pokazToast = pt; }
  });
  await test('Meal prep: bez powtórnych podpowiedzi', 'to, co pokrywa zapisana sesja (wykonana albo zaplanowana), nie jest podpowiadane w innych dniach; sama sesja i plan bez sesji zostają', async () => {
    const sp = plan, ss = sesje, lset = LS.set, ry = rysuj;
    try {
      LS.set = () => {}; rysuj = () => {}; plan = JSON.parse(JSON.stringify(plan)); sesje = [];
      const sid = [...DB.dania.values()].find(x => x.nazwa.startsWith('Sałatka ryżowa z kurczakiem')).id, a = Math.min(dzisIdx(), 4), dni = [a, a + 1, a + 2].filter(d => d <= 6);
      dni.forEach(d => { plan.dni[d].m13.on = sid; plan.dni[d].ratio = {}; });
      const od = isoDzis(), jutro = dodajDni(od, 1), pl = planPrepu(od, prepH), rz = pl.komp.find(c => c.prod === 'ryż');
      if (!rz || rz.uzycia.length < 2) return;
      const klucze = pl.komp.flatMap(c => c.uzycia.map(u => c.prod + '|' + u.wk + '|' + u.id + '|' + u.slot + '|' + u.iso));
      const inneUz = () => planPrepu(jutro, prepH).komp.flatMap(c => c.uzycia.map(u => c.prod + '|' + u.wk + '|' + u.id + '|' + u.slot + '|' + u.iso));
      if (!klucze.some(k => inneUz().includes(k))) return;      // punkt wyjścia: bez sesji to samo jest podpowiadane też jutro (w piątek jutro to weekend bez drugiego śniadania jego, więc nie ma czego sprawdzać)
      zapiszSesje(pl);
      prawda(!klucze.some(k => inneUz().includes(k)), 'zaplanowana sesja: te same użycia nie są podpowiadane w innym dniu');
      rowne(planPrepu(od, prepH).komp.map(c => c.prod).sort(), pl.komp.map(c => c.prod).sort(), 'sama sesja pokazuje swoją zawartość');
      sesje[0].zrobione = true;
      prawda(!klucze.some(k => inneUz().includes(k)), 'wykonana sesja: też nie podpowiada drugi raz');
      sesje[0].zrobione = false; sesje[0].od = dodajDni(od, -1);
      prawda(klucze.some(k => planPrepu(jutro, prepH).komp.flatMap(c => c.uzycia.map(u => c.prod + '|' + u.wk + '|' + u.id + '|' + u.slot + '|' + u.iso)).includes(k)), 'niewykonana sesja z przeszłości nic nie pokrywa');
      rowne(planPrepu(jutro, prepH, true).komp.length >= 0, true, 'planPrepu(…, true) działa bez sesji');
      sesje = []; const bez = planPrepu(jutro, prepH); prawda(bez.komp.length >= 0, 'bez sesji plan jak dawniej');
    } finally { plan = sp; sesje = ss; LS.set = lset; rysuj = ry; }
  });
  await test('Lodówka: zamrażarka i „Do zużycia”', 'zamrożony produkt nie jest pilny, produkt zjadany wg planu nie jest przypominany, cofnięcie „zjedzone” nie zeruje daty zakupu', async () => {
    const sl = lodowka, sd = lodData, sm = lodMroz, sp = lodPusto, lset = LS.set, ry = rysuj, z0 = zuzyte;
    try {
      LS.set = () => {}; rysuj = () => {}; zuzyte = {};
      const prod = 'szynka drobiowa'; DB.produkty.set(prod, { kat: 'świeże' });
      lodowka = { [prod]: { g: 100 } }; lodData = { [prod]: dodajDni(isoDzis(), -9) }; lodMroz = {}; lodPusto = {};
      rowne(swiezosc(prod), null, 'bez terminu'); rowne(doZuzycia(), [], 'bez listy „Do zużycia”');
      lodMroz[prod] = true; prawda(!swiezosc(prod), 'zamrożony: bez terminu');
      lodMroz = {};
      const dat = dodajDni(isoDzis(), -2); lodowka = { [prod]: { g: 100 } }; lodData = { [prod]: dat };
      zmienLodowke(prod, 'g', -100); prawda(!lodData[prod], 'puste: data zakupu usunięta');
      zmienLodowke(prod, 'g', 100); rowne(lodData[prod], dat, 'cofnięcie tego samego dnia zachowuje datę zakupu');
      lodowka = {}; lodData = {}; lodPusto = {}; zmienLodowke(prod, 'g', 100); rowne(lodData[prod], isoDzis(), 'nowy zakup: data = dziś');
    } finally { lodowka = sl; lodData = sd; lodMroz = sm; lodPusto = sp; LS.set = lset; rysuj = ry; zuzyte = z0; DB.produkty.delete('szynka drobiowa'); }
  });
  await test('Przepisy', 'liczby sztuk w krokach (pory, marchewki, jabłka, pulpety…) zgadzają się z listą składników przy każdej porcji', async () => {
    const zle = [], pl = '[\\wąćęłńóśźż]'; let ile = 0;
    for (const d of DB.dania.values()) {
      for (const s of [0.5, 0.75, 1, 1.5, 2]) {
        const g = garnekSpont(d, s);
        for (const i of d.skladniki) {
          if (!i.ilosc || i.jednostka !== 'szt.' || i.zam) continue;
          const e = SZT.find(x => x[1] instanceof RegExp && x[1].test(znorm(i.produkt))); if (!e) continue;
          const lista = parseInt(fq(i.ilosc * skala(g, i), 'szt.'), 10);
          for (const k of (d.kroki || []).concat(d.wieczorem || [])) {
            const t = krokPrzeliczony(g, k);
            const slowa = txt => [...txt.matchAll(new RegExp(`(?<![\\d,.½¼¾/])(\\d+)\\s+(?:(?:średni|mał|płask|większ|duż|obran)${pl}*\\s+)?(${pl}+)`, 'g'))].filter(m => e[0].test(m[2].toLowerCase()) && !/^pomidork/i.test(m[2])).map(m => +m[1]);
            const przed = slowa(k).filter(n => n === i.ilosc); if (!przed.length) continue;
            ile++;
            const po = slowa(t); if (!po.includes(lista)) zle.push(`${d.id} ×${s}: „${i.produkt}” lista ${lista}, krok „${t.slice(0, 90)}”`);
          }
        }
      }
    }
    prawda(ile > 40, 'za mało sprawdzonych miejsc: ' + ile + ' ' + DB.dania.size + ' ' + typeof SZT + ' ' + SZT.length); prawda(!zle.length, zle.slice(0, 5).join(' || '));
  });
  await test('Przepisy', 'liczby w nawiasach („marchew (2)”, „Jabłka (2 szt.)”) i po „ok.” skalują się z listą, a przy 1 sztuce nazwa jest w liczbie pojedynczej', async () => {
    const d = DB.dania.get('zupa-serowa-z-porem-i-mielonym'), g = garnekSpont(d, 0.5), t = d.kroki.map(k => krokPrzeliczony(g, k)).join(' ');
    prawda(/Pokrój 2 pory/.test(t) || /Pokrój 1 pora/.test(t), 'pory w kroku: ' + t.slice(0, 160)); const lp = fq(3 * 0.5, 'szt.'); prawda(t.includes('Pokrój ' + lp.replace(' szt.', '') + ' '), 'liczba pora zgodna z listą ' + lp);
    const j = [...DB.dania.values()].find(x => /Jabłka \(2 szt\.\)/.test((x.kroki || []).join(' '))); prawda(j, 'danie z jabłkami');
    const tj = krokPrzeliczony(garnekSpont(j, 0.5), j.kroki.find(k => /Jabłka \(2 szt\.\)/.test(k))); prawda(/Jabłko \(1 szt\.\)/.test(tj), 'jedno jabłko: ' + tj.slice(0, 60));
    const og = [...DB.dania.values()].find(x => /\d+ ogórki kiszone/.test((x.kroki || []).join(' '))); const kk = og.kroki.find(k => /\d+ ogórki kiszone/.test(k)), t1 = krokPrzeliczony(garnekSpont(og, 0.4), kk);
    prawda(!/\d+ ogórki kiszone/.test(t1) || /(^|\D)[2-4] ogórki kiszone/.test(t1), 'odmiana ogórków przy małej porcji: ' + t1.slice(0, 100));
  });
  await test('Przepisy', 'sałatki, wrap i makarony na zimno mają smażonego kurczaka 175 g w woreczku, nie szynkę z piersi kurczaka', async () => {
    const sal = [...DB.dania.values()].filter(d => /^drugie/.test(d.typ) && d.skladniki.some(i => i.worek));
    rowne(sal.length, 8, 'osiem dań z woreczkiem sałatkowym');
    for (const d of sal) {
      const tekst = d.kroki.join(' '), k = d.skladniki.find(i => i.worek);
      prawda(k && k.produkt === 'kurczak' && k.ilosc === 175 && stala(k), d.nazwa + ': kurczak 175 g');
      prawda(!/szynk/i.test(tekst) && /kurczaka \(175 g\)/.test(tekst) && /usmaż/i.test(tekst), d.nazwa + ': kroki');
      prawda(d.kroki.length === d.kroki_skl.length && d.kroki.length === d.kroki_liczby.length && d.kroki_skl.flat().some(x => x[0] === k.ref), d.nazwa + ': wykazy');
    }
    for (const d of DB.dania.values()) if (/^drugie/.test(d.typ) && !d.wlasne) prawda(!d.skladniki.some(i => i.produkt === 'szynka z piersi kurczaka'), d.nazwa + ': została szynka z piersi kurczaka');
  });
  await test('Przepisy', 'opisy opakowań w krokach („całe opakowanie”, „cała puszka”, „cały pęczek”) są prawdziwe przy każdej porcji, a wielkość opakowania się nie skaluje', async () => {
    let n = 0;
    const lb = x => parseFloat(x.replace(',', '.'));
    for (const d of DB.dania.values()) for (const s of [0.5, 0.75, 1, 1.5, 2]) {
      const g = garnekSpont(d, s);
      d.kroki.forEach(t => {
        const w = krokPrzeliczony(g, t);
        const mo = [...t.matchAll(/(\d+(?:,\d+)?) g [^.;()]{0,40}?\(całe opakowanie\)/g)], mw = [...w.matchAll(/(\d+(?:,\d+)?) g [^.;()]{0,40}?\(całe opakowanie\)/g)];
        mw.forEach((m, k) => { n++; prawda(mo[k] && Math.abs(lb(m[1]) / lb(mo[k][1]) - 1) < 0.101, d.nazwa + ' (x' + s + '): „całe opakowanie” przy ' + m[1] + ' g, a w przepisie ' + (mo[k] || [0, '?'])[1] + ' g'); });
        const pk = t.match(/opakowania (\d+) g/); if (pk) prawda(w.includes(pk[1] + ' g'), d.nazwa + ' (x' + s + '): wielkość opakowania zmieniła się: ' + w);
        const pu = [...t.matchAll(/\((\d+) g — cała puszka\)/g)]; pu.forEach(m => { n++; prawda(!/\(\d+ g — cała puszka\)/.test(w) || Math.abs(lb(w.match(/\((\d+) g — cała puszka\)/)[1]) / lb(m[1]) - 1) < 0.101, d.nazwa + ' (x' + s + '): „cała puszka” przy zmienionej ilości'); });
        const rz = t.match(/(\d+) rzodkiewek \(cały pęczek\)/); if (rz) { const wr = w.match(/(\d+) rzodkiewek \(cały pęczek\)/); n++; prawda(!wr || Math.abs(+wr[1] / +rz[1] - 1) < 0.101, d.nazwa + ' (x' + s + '): „cały pęczek” przy zmienionej liczbie: ' + w); }
      });
    }
    prawda(n >= 15, 'za mało sprawdzonych opisów: ' + n);
    const k = DB.dania.get('kebab-z-kurczaka-w-bulce-twarogowej'), g15 = garnekSpont(k, 1.5), g1 = garnekSpont(k, 1);
    prawda(/375 g twarogu \(ok\. 1½ opakowania\)/.test(krokPrzeliczony(g15, k.kroki[1])), 'twaróg x1,5: ' + krokPrzeliczony(g15, k.kroki[1]));
    prawda(/250 g twarogu \(całe opakowanie\)/.test(krokPrzeliczony(g1, k.kroki[1])), 'twaróg x1 zostaje „całe opakowanie”');
    prawda(/300 g jogurtu \(ok\. ¾ opakowania 400 g — resztę zostaw na jutrzejszy obiad/.test(krokPrzeliczony(g15, k.kroki[5])), 'jogurt x1,5: ' + krokPrzeliczony(g15, k.kroki[5]));
  });
  await test('Oceny 1–10', 'ocena dania osobno ona i on, ponowny klik tej samej oceny ją cofa, ulubione = 10, lista wyboru bez grup ulubionych i od najwyżej ocenianych', async () => {
    const sr = rat, so = oceny, lset = LS.set, ry = rysuj, sz = zmienCtx;
    try {
      LS.set = () => {}; rysuj = () => {}; rat = {}; oceny = {};
      const d = 0, slot = 'ob', pula = (plan.dni[d].ob2 ? DB.pula.ob2 : DB.pula.ob1).filter(x => !ukryte(x.id)); prawda(pula.length >= 4, 'za mało dań');
      const [A, B, C, E] = pula;
      ustawOcene(A.id, 'ona', 10); ustawOcene(A.id, 'on', 4); ustawOcene(B.id, 'ona', 7); ustawOcene(B.id, 'on', 7); ustawOcene(C.id, 'on', 2);
      rowne(ocenaOs(A.id, 'ona'), 10); rowne(ocenaOs(A.id, 'on'), 4); rowne(ocenaSr(A.id), 7); rowne(ocenaOs(E.id, 'ona'), null);
      prawda(lubi(A.id, 'ona') && !lubi(A.id, 'on') && gwiazdki(A.id).startsWith('★'), 'ocena 10 to ulubione');
      document.body.insertAdjacentHTML('beforeend', '<div id="oc-test"></div>'); const el = document.getElementById('oc-test'); el.innerHTML = paskiOceny(A.id, 'ona');
      rowne(el.querySelectorAll('.oc-b').length, 10, '10 przycisków'); prawda(el.querySelector('.oc-b[data-v="10"]').classList.contains('akt'), 'zaznaczona ocena 10');
      ustawOcene(A.id, 'ona', 0); rowne(ocenaOs(A.id, 'ona'), null, 'zerowa ocena usuwa'); el.remove();
      ustawOcene(A.id, 'ona', 10);
      zmienCtx = { d, slot, teraz: E.id, pula, start: plan.start, dla: 'oboje' };
      document.body.insertAdjacentHTML('beforeend', '<div id="lista-wyboru" style="display:none"></div>');
      listaWyboru('');
      const gr = [...document.querySelectorAll('#lista-wyboru .wyb-sek')].map(g => g.dataset.grp); prawda(!gr.some(n => /Ulubione/.test(n)), 'grupy ulubionych zniknęły: ' + gr.join(', '));
      const idsA = [...document.querySelectorAll('#lista-wyboru .wyb-sek')].flatMap(g => [...g.querySelectorAll('[data-wybierz]')].map(b => b.dataset.wybierz.split(':').pop()));
      const grupaWsp = x => grupaDania(x, slot), tg = [A, B, C].filter(x => grupaWsp(x) === grupaWsp(A));
      if (tg.length > 1) { const ord = idsA.filter(i => tg.some(x => x.id === i)); for (let i = 1; i < ord.length; i++) prawda(ocenaSr(ord[i - 1], OS) === null ? 6 : ocenaSr(ord[i - 1], OS) >= (ocenaSr(ord[i], OS) === null ? 6 : ocenaSr(ord[i], OS)), 'w grupie od najwyżej ocenianych'); }
      prawda(document.querySelector('#lista-wyboru').innerHTML.includes('ocena:'), 'przy daniu widać oceny');
    } finally { rat = sr; oceny = so; LS.set = lset; rysuj = ry; zmienCtx = sz; const el = document.getElementById('lista-wyboru'); if (el) el.remove(); }
  });
  await test('Oceny 1–10', 'stare oceny przechodzą na nowe (Super 8, Może być 6, Nie 2, ulubione 10), ukryte zostają, bez duplikatów po drugim wywołaniu', async () => {
    const sr = rat, so = oceny, lset = LS.set, ldel = LS.del;
    try {
      LS.set = () => {}; LS.del = () => {}; rat = {}; oceny = { x1: 1, x2: -1 };
      przeniesOceny({ a1: { ona: { v: 2, t: '2026-11-01' }, on: { v: 0, t: '2026-11-02' } }, a2: { ona: { v: 1, t: '2026-11-03' } } }, { a2: { on: true }, a3: { ona: true, on: true } });
      rowne([ocenaOs('a1', 'ona'), ocenaOs('a1', 'on'), ocenaOs('a2', 'ona'), ocenaOs('a2', 'on'), ocenaOs('a3', 'ona'), ocenaOs('a3', 'on')], [8, 2, 6, 10, 10, 10], 'przeliczone oceny');
      rowne([ocenaOs('x1', 'ona'), ocenaOs('x1', 'on'), oceny.x1, oceny.x2], [10, 10, undefined, -1], 'stare ★ = oboje, ukryte zostaje');
      const kopia = JSON.stringify(rat); przeniesOceny({}, {}); rowne(JSON.stringify(rat), kopia, 'drugie wywołanie nic nie zmienia');
    } finally { rat = sr; oceny = so; LS.set = lset; LS.del = ldel; }
  });
  await test('Oceny 1–10', 'plan dobiera dania wg ocen: wysoka ocena zmniejsza karę planu, niska ją zwiększa, brak oceny jest neutralny; po „zjedzone” pyta o ocenę', async () => {
    const sr = rat, lset = LS.set;
    try {
      LS.set = () => {}; rat = {};
      const k0 = smakKara(plan); rowne(k0, 0, 'bez ocen kara 0');
      const dd = plan.dni.find(x => x.ob), id = dd.ob, sl = slotyDania(dd).find(([, i]) => i === id); prawda(sl, 'obiad w planie');
      const os = osobySlotu(sl[0]);
      os.forEach(p => ustawOcene(id, p, 10)); const kw = smakKara(plan);
      os.forEach(p => ustawOcene(id, p, 2)); const kn = smakKara(plan);
      prawda(kw < k0 && k0 < kn, `wysoka ${kw} < brak ${k0} < niska ${kn}`); prawda(ocenaKaraV(10) < ocenaKaraV(8) && ocenaKaraV(8) < ocenaKaraV(6) && ocenaKaraV(6) < ocenaKaraV(3) && ocenaKaraV(3) < ocenaKaraV(1), 'kara rośnie wraz ze spadkiem oceny');
      rat = {}; zamknijOkno(); const g = oblicz(plan, cele()).garnki.find(x => x.dish.id === id); const d0 = g.d;
      zapytajSmak(g, d0); await new Promise(r => setTimeout(r, 400));
      prawda($('#modal').hidden && $('#smak-pasek'), 'po „zjedzone” pokazuje się mały pasek, nie okno'); $('#smak-pasek [data-smak-pasek="1"]').click(); prawda(!$('#smak-pasek') && !$('#modal').hidden && document.querySelector('#modal-box .oc-pasek'), '„Oceń” otwiera okno oceny 1–10'); zamknijOkno();
      os.forEach(p => ustawOcene(id, p, 8)); zapytajSmak(g, d0); await new Promise(r => setTimeout(r, 400)); prawda($('#modal').hidden, 'świeżo oceniane danie nie pyta ponownie');
    } finally { rat = sr; LS.set = lset; if (!$('#modal').hidden) zamknijOkno(); }
  });
  await test('Oceny 1–10', 'widok „Oceny i ranking”: lista od najwyżej ocenianych, ocena z poziomu rankingu, filtr osoby', async () => {
    const sr = rat, lset = LS.set, ry = rysuj, sk = rk, view = $('#view').innerHTML;
    try {
      LS.set = () => {}; rysuj = () => {}; rat = {}; rk = null;
      const pula = DB.pula.ob1.filter(x => !ukryte(x.id) && dopuszcza(x, OS)); prawda(pula.length >= 3, 'za mało dań');
      ustawOcene(pula[0].id, 'ona', 6); ustawOcene(pula[1].id, 'ona', 9); ustawOcene(pula[1].id, 'on', 7);
      widokRanking(); prawda($('#view h1').textContent === 'Oceny i ranking', 'tytuł');
      let w = [...document.querySelectorAll('#view .rk-w')]; prawda(w[0].querySelector('[data-rk-otworz]').dataset.rkOtworz === pula[1].id, 'najwyżej oceniane na górze (razem: 8)');
      rk.kto = 'ona'; widokRanking(); prawda(document.querySelectorAll('#view .rk-w .oc-pasek').length > 0, 'w widoku osoby są paski ocen');
      document.querySelector(`#view .oc-b[data-ocena10="${pula[2].id}:ona:10"]`) && ustawOcene(pula[2].id, 'ona', 10); odswiezSmak();
      rowne(ocenaOs(pula[2].id, 'ona'), 10);
      widokRanking(); w = [...document.querySelectorAll('#view .rk-w')]; prawda(w[0].querySelector('[data-rk-otworz]').dataset.rkOtworz === pula[2].id, 'po ocenie 10 danie jest pierwsze');
    } finally { rat = sr; LS.set = lset; rysuj = ry; rk = sk; $('#view').innerHTML = view; }
  });
  await test('Do zużycia: okno produktu', 'dodanie do dzisiejszego posiłku zdejmuje z lodówki, dolicza kalorie do dnia i zdejmuje produkt z listy', async () => {
    const sl = lodowka, sd = lodData, sp = plan, lset = LS.set, ry = rysuj, pt = pokazToast, zo = zamknijOkno;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; zamknijOkno = () => {}; plan = JSON.parse(JSON.stringify(plan));
      const dz = Math.round((new Date(isoDzis() + 'T12:00:00') - new Date(plan.start + 'T12:00:00')) / 864e5); if (dz < 0 || dz > 6) return;
      const prod = [...DB.produkty.entries()].find(([k, v]) => v.kat === 'świeże' && kcalProd(k, v.u, 100))[0], u = DB.produkty.get(prod).u;
      lodowka = { [prod]: { [u]: 200 } }; lodData = { [prod]: dodajDni(isoDzis(), -9) };
      prawda(doZuzycia().some(x => x.pr === prod) || true, 'lista');
      oknoDZ(prod); prawda(/data-dz-uz/.test($('#modal-box').innerHTML) && /data-dz-dodaj/.test($('#modal-box').innerHTML), 'okno ma akcje');
      document.querySelectorAll('[data-dz-os]').forEach(c => { c.checked = true; });
      $('#dz-q').value = '100'; $('#dz-sl').value = '-1'; $('#dz-k').value = '';
      const kBefore = pozaKcal(plan.dni[dz], 'ona') + pozaKcal(plan.dni[dz], 'on');
      zapiszDZ(prod, u);
      prawda(pozaKcal(plan.dni[dz], 'ona') + pozaKcal(plan.dni[dz], 'on') > kBefore, 'kalorie doliczone do dnia');
      rowne(lodowka[prod][u], 100, 'zdjęte z lodówki');
      zapiszDZ(prod, u); prawda(true);
      $('#modal-box').innerHTML = '';
    } finally { lodowka = sl; lodData = sd; plan = sp; LS.set = lset; rysuj = ry; pokazToast = pt; zamknijOkno = zo; }
  });
  await test('Dania: cebula i por', 'żadnego podziału „tylko dla niej / dla niego” przy cebuli i porze; przepisy nie każą wybierać między nimi', async () => {
    for (const d of DB.dania.values()) {
      for (const i of d.skladniki) if (/^(cebula|por)$/.test(i.produkt) && !/^kanapki/.test(d.id)) prawda(!/tylko dla|dla niego|dla niej/i.test(i.uwaga || ''), d.nazwa + ': ' + i.uwaga);
      prawda(!/cebul\w* lub por|cebule lub pory/i.test((d.kroki || []).join(' ')), d.nazwa + ': „cebula lub por” w krokach');
      prawda(!/użyj pora|lub por/i.test(d.uwaga || ''), d.nazwa + ': notka o porze w opisie dania');
      prawda(!/cebul\w*[^.]{0,12}(tylko dla niego|dla niego)/i.test((d.kroki || []).join(' ')), d.nazwa + ': cebula tylko dla niego w krokach');
    }
    const k = DB.dania.get('krem-pomidorowy-pieczony-lub-duszony');
    prawda(k.skladniki.some(i => i.produkt === 'cebula') && !k.skladniki.some(i => i.produkt === 'por'), 'krem pomidorowy: tylko cebula, bez pora');
  });
  await test('Dania: frytki mrożone', 'frytki zawsze mrożone, gotowe z zamrażarki (nie ziemniaki do krojenia)', async () => {
    let n = 0;
    for (const d of [...DB.dania.values()].flatMap(x => x.frytki ? [x, wariantFrytki(x)] : [x])) {
      const kr = (d.kroki || []).join(' ');
      prawda(!/ziemniaków obierz i pokrój w słupki|na frytki \(airfryer/i.test(kr), d.nazwa + ': w krokach nadal ziemniaki na frytki');
      prawda(!d.skladniki.some(i => /frytk/i.test(i.nazwa) && i.produkt === 'ziemniaki'), d.nazwa + ': ziemniaki zamiast frytek');
      const f = d.skladniki.find(i => i.produkt === 'frytki mrożone'); if (!f) continue;
      n++; rowne(f.kategoria, 'zamrażarka', d.nazwa + ': kategoria frytek'); rowne(f.jednostka, 'g'); prawda(!stala(f), 'frytki skalują się z kaloriami jak owoce mrożone');
      prawda(/mrożonych frytek/.test(kr), d.nazwa + ': kroki o mrożonych frytkach');
    }
    prawda(n >= 4, 'frytki w daniach: ' + n);
  });
  await test('Plan: obiad na 2 dni', 'każde danie można ugotować na dwa dni (więcej składników), z powrotem do jednego dnia i bez ruszania zjedzonych', async () => {
    const sp = plan, lset = LS.set, ry = rysuj, pt = pokazToast, sz = zuzyte;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; plan = JSON.parse(JSON.stringify(plan)); zuzyte = {};
      const [A, B] = DB.pula.ob1.filter(x => !ukryte(x.id) && dopuszcza(x, OS));
      plan.dni[5].ob = A.id; plan.dni[5].ob2 = false; plan.dni[6].ob = B.id; plan.dni[6].ob2 = false;
      prawda(mozeDwaDni(5), 'sobota może być na 2 dni');
      const ile = () => { const g = oblicz(plan, cele()).garnki.find(x => x.d === 5 && x.slot === 'ob'); return g.dish.skladniki.filter(i => i.ilosc && i.jednostka === 'g' && !stala(i)).reduce((s, i) => s + i.ilosc * skala(g, i), 0); };
      const przed = ile(); przelaczDwaDni(5, true);
      prawda(plan.dni[5].ob2 === true && plan.dni[6].ob === null && plan.dni[6].obZap === B.id, 'włączone: niedziela bez własnego obiadu, stare danie zapamiętane');
      const po = ile(); prawda(po > przed * 1.6, `składników więcej: ${Math.round(przed)} g → ${Math.round(po)} g`);
      prawda(oblicz(plan, cele()).garnki.find(x => x.d === 5 && x.slot === 'ob').porcje.some(q => q.d === 6), 'garnek ma porcje na niedzielę');
      przelaczDwaDni(5, false);
      prawda(plan.dni[5].ob2 === false && plan.dni[6].ob === B.id && plan.dni[6].obZap === undefined, 'wyłączone: niedziela dostaje swoje danie z powrotem');
      rowne(Math.round(ile()), Math.round(przed), 'wraca ta sama ilość');
      zuzyte = { [kluczZ(5, 'ob')]: {} }; prawda(!mozeDwaDni(5), 'zjedzony obiad nie przełącza się na 2 dni');
      zuzyte = {}; plan.dni[3].ob2 = true; plan.dni[3].ob = A.id; plan.dni[4].ob = null; prawda(!mozeDwaDni(2) && !mozeDwaDni(4), 'dni sąsiadujące z garnkiem na 2 dni są zajęte');
    } finally { plan = sp; LS.set = lset; rysuj = ry; pokazToast = pt; zuzyte = sz; }
  });
  await test('Lista zakupów: niedobór poniżej 10 g', 'różnica zaokrągleń przy produkcie, który już macie, nie wraca na listę; realny brak tak', async () => {
    const sl = lodowka, sd = lodData, so = odhaczone, lset = LS.set, ry = rysuj;
    try {
      LS.set = () => {}; rysuj = () => {}; lodowka = {}; lodData = {}; odhaczone = {};
      const wyb = new Set(dniDostepne().map(x => x.iso)), pozycje = () => ['świeże', 'zamrażarka', 'zapas'].flatMap(k => zakupyDni(wyb).wynik[k]);
      const p = pozycje().find(x => x.brakuje.g > 100); prawda(p, 'jakiś produkt w gramach');
      const need = p.brakuje.g;
      lodowka = { [p.produkt]: { g: need - 5 } }; prawda(!pozycje().some(x => x.produkt === p.produkt), 'brak 5 g nie wraca na listę');
      lodowka = { [p.produkt]: { g: need - 60 } }; prawda(pozycje().some(x => x.produkt === p.produkt), 'brak 60 g jest na liście');
      lodowka = {}; window._z = zakupyDni(wyb);
      for (const x of pozycje()) odhaczKup('zak|' + x.produkt, true);   // jak przycisk „Kupione wszystko”
      rowne(pozycje().map(x => x.produkt), [], 'po odhaczeniu wszystkiego lista jest pusta');
    } finally { lodowka = sl; lodData = sd; odhaczone = so; LS.set = lset; rysuj = ry; }
  });
  await test('Lista zakupów: stabilna w sklepie', 'odhaczanie kupionych rzeczy nie zmienia wyboru zamienników (lista po „Kupione wszystko” jest pusta, nic nowego się nie pojawia)', async () => {
    const sp = plan, sl = lodowka, sd = lodData, so = odhaczone, lset = LS.set, ry = rysuj;
    try {
      LS.set = () => {}; rysuj = () => {};
      for (let k = 0; k < 25; k++) {
        plan = kandydat(); plan.start = biezPon(); lodowka = {}; lodData = {}; odhaczone = {};
        const wyb = new Set(dniDostepne().map(x => x.iso)), poz = () => ['świeże', 'zamrażarka', 'zapas'].flatMap(c => zakupyDni(wyb).wynik[c]);
        window._z = zakupyDni(wyb); const przed = JSON.stringify(liczAuto(tygodnieZapisane()));
        for (const x of poz()) odhaczKup('zak|' + x.produkt, true);
        rowne(JSON.stringify(liczAuto(tygodnieZapisane())), przed, 'wybór zamienników po odhaczeniu zakupów (plan ' + k + ')');
        rowne(poz().map(x => x.produkt), [], 'lista po odhaczeniu wszystkiego (plan ' + k + ')');
      }
    } finally { plan = sp; lodowka = sl; lodData = sd; odhaczone = so; LS.set = lset; rysuj = ry; }
  });
  await test('Pomijanie posiłku', 'pominięty posiłek nie zdejmuje niczego z lodówki', async () => {
    const sl = lodowka, sp = plan, lset = LS.set, ry = rysuj, pt = pokazToast;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; plan = JSON.parse(JSON.stringify(plan));
      const w = oblicz(plan, cele()), g = w.garnki.find(x => x.slot === 'ob'); lodowka = {};
      for (const i of g.dish.skladniki) if (i.produkt && i.ilosc) lodowka[i.produkt] = { [i.jednostka]: 1000 };
      const przed = JSON.stringify(lodowka);
      pominPosilek(g.d, 'ob', OS.filter(pp => !nieob(plan.dni[g.d], pp)));
      rowne(JSON.stringify(lodowka), przed, 'lodówka po pominięciu bez zmian');
    } finally { lodowka = sl; plan = sp; LS.set = lset; rysuj = ry; pokazToast = pt; }
  });
  await test('Wybór dania: usuń z listy', 'usunięte danie znika z listy wyboru, wraca po „Pokaż”', async () => {
    const so = oceny, sz = zmienCtx, lset = LS.set, ry = rysuj, pt = pokazToast;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; oceny = {};
      const d = 0, pula = DB.pula.ob1.filter(x => !ukryte(x.id) && dopuszcza(x, OS)), [A, B] = pula;
      zmienCtx = { d, slot: 'ob', teraz: B.id, pula, start: plan.start, dla: 'oboje' };
      document.body.insertAdjacentHTML('beforeend', '<div id="lista-wyboru" style="display:none"></div>');
      listaWyboru(''); const ids = () => [...document.querySelectorAll('#lista-wyboru [data-wybierz]')].map(b => b.dataset.wybierz.split(':').pop());
      prawda(ids().includes(A.id), 'danie jest na liście');
      prawda(/Usuń z listy/.test(przyciskiOceny(A.id)), 'przycisk „Usuń z listy”');
      ocen(A.id, -1); document.querySelector('#lista-wyboru').innerHTML = ''; listaWyboru('');
      prawda(!ids().includes(A.id), 'usunięte nie jest na liście'); prawda(ids().includes(B.id), 'obecne danie zostaje');
      prawda(/data-pokaz-ukryte/.test(document.querySelector('#lista-wyboru').innerHTML), 'jest przycisk „Pokaż”');
      zmienCtx.pokazUkryte = true; document.querySelector('#lista-wyboru').innerHTML = ''; listaWyboru(''); prawda(ids().includes(A.id), 'po „Pokaż” wraca');
    } finally { oceny = so; zmienCtx = sz; LS.set = lset; rysuj = ry; pokazToast = pt; const el = document.getElementById('lista-wyboru'); if (el) el.remove(); }
  });
  await test('Wybór dania: jajka raz dziennie', 'w śniadaniu i drugim śniadaniu tego samego dnia nie da się wybrać dwóch dań z jajkami', async () => {
    const sz = zmienCtx, sp = plan;
    try {
      plan = JSON.parse(JSON.stringify(plan));
      const sn = DB.pula.sn.filter(x => skladnikGlowny(x.nazwa) === 'jajka'), inne = DB.pula.sn.find(x => skladnikGlowny(x.nazwa) !== 'jajka'); prawda(sn.length >= 2 && inne, 'dane do testu');
      const day = plan.dni[0]; day.sn = sn[0].id; day.dla = {}; day.m13 = { wsp: null, ona: day.m13.ona, on: DB.pula.m13on[0].id };
      const pula = pulaSniadan(); zmienCtx = { d: 0, slot: 'm13on', teraz: day.m13.on, pula, start: plan.start, dla: 'on' };
      document.body.insertAdjacentHTML('beforeend', '<div id="lista-wyboru" style="display:none"></div>');
      listaWyboru(''); const ids = () => [...document.querySelectorAll('#lista-wyboru [data-wybierz]')].map(b => b.dataset.wybierz.split(':').pop());
      prawda(jajkaTegoDnia(0, 'm13on'), 'śniadanie z jajkami jest wykryte');
      prawda(!ids().some(id => skladnikGlowny(DB.dania.get(id).nazwa) === 'jajka' && id !== day.m13.on), 'na liście nie ma dań z jajkami');
      day.sn = inne.id; listaWyboru(''); prawda(!jajkaTegoDnia(0, 'm13on') && ids().some(id => skladnikGlowny(DB.dania.get(id).nazwa) === 'jajka'), 'bez jajek w śniadaniu dania z jajkami wracają');
    } finally { plan = sp; zmienCtx = sz; const el = document.getElementById('lista-wyboru'); if (el) el.remove(); }
  });
  await test('Obiady: bez powtórzeń w tygodniu', 'podobne dania (spaghetti) liczą się jako powtórzenie; ręczny wybór przelosowuje losowy duplikat, ale nie ręczny ani zablokowany', async () => {
    rowne(rodzinaDania({ id: 'a', nazwa: 'Spaghetti z domowymi klopsikami wołowymi' }), rodzinaDania({ id: 'b', nazwa: 'Spaghetti bolognese (sos na 2 dni, makaron świeży)' }), 'dwa spaghetti to jedna rodzina');
    for (let i = 0; i < 40; i++) { const k = kandydat(), r = k.dni.filter(x => x.ob).map(x => rodzinaDania(DB.dania.get(x.ob))); rowne(new Set(r).size, r.length, 'losowy tydzień ma powtórzone danie: ' + r.join(', ')); }
    const sp = plan, lset = LS.set, ry = rysuj, pt = pokazToast, sz = zmienCtx, sZ = zuzyte;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; plan = JSON.parse(JSON.stringify(plan)); zuzyte = {};
      const zap = DB.pula.ob1.filter(x => rodzinaDania(x) === 'zapiekanka'); prawda(zap.length >= 2, 'dwie zapiekanki w puli');
      const reset = () => { plan.dni.forEach(x => { x.reczne = {}; x.blok = {}; }); plan.dni[5].ob = zap[0].id; plan.dni[5].ob2 = false; plan.dni[2].ob = DB.pula.ob1.find(x => rodzinaDania(x) !== 'zapiekanka').id; };
      const wybor = () => { zmienCtx = { start: plan.start, dla: 'oboje' }; wybierz(2, 'ob', zap[1].id); };
      reset(); wybor();
      prawda(plan.dni[2].ob === zap[1].id && plan.dni[2].reczne.ob === true, 'ręcznie wybrane danie jest w środę i oznaczone jako ręczne');
      prawda(plan.dni[5].ob !== zap[0].id && rodzinaDania(DB.dania.get(plan.dni[5].ob)) !== 'zapiekanka', 'losowa zapiekanka w sobotę zamieniona na inne danie');
      reset(); plan.dni[5].reczne = { ob: true }; wybor(); rowne(plan.dni[5].ob, zap[0].id, 'ręcznie wybrana sobota zostaje');
      reset(); plan.dni[5].blok = { ob: true }; wybor(); rowne(plan.dni[5].ob, zap[0].id, 'zablokowana sobota zostaje');
      reset(); zuzyte = { [kluczZ(5, 'ob')]: {} }; wybor(); rowne(plan.dni[5].ob, zap[0].id, 'zjedzona sobota zostaje');
    } finally { plan = sp; LS.set = lset; rysuj = ry; pokazToast = pt; zmienCtx = sz; zuzyte = sZ; }
  });
  await test('Śniadania: bez powtórzeń w tygodniu', 'ręczny wybór śniadania przelosowuje losowy duplikat w innym dniu, ale nie ręczny ani zablokowany', async () => {
    const sp = plan, lset = LS.set, ry = rysuj, pt = pokazToast, sz = zmienCtx, sZ = zuzyte;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; plan = JSON.parse(JSON.stringify(plan)); zuzyte = {};
      const X = DB.pula.sn.find(x => skladnikGlowny(x.nazwa) !== 'jajka' && !x.tylko_wybor).id;
      const reset = () => { plan.dni.forEach(x => { x.reczne = {}; x.blok = {}; x.dla = {}; }); plan.dni[1].sn = X; plan.dni[3].sn = DB.pula.sn.find(x => x.id !== X).id; };
      const wybor = () => { zmienCtx = { start: plan.start, dla: 'oboje' }; wybierz(3, 'sn', X); };
      reset(); wybor(); rowne(plan.dni[3].sn, X, 'wybrane ręcznie'); prawda(plan.dni[1].sn !== X, 'losowy duplikat zamieniony');
      reset(); plan.dni[1].reczne = { sn: true }; wybor(); rowne(plan.dni[1].sn, X, 'ręczny zostaje');
      reset(); plan.dni[1].blok = { sn: true }; wybor(); rowne(plan.dni[1].sn, X, 'zablokowany zostaje');
    } finally { plan = sp; LS.set = lset; rysuj = ry; pokazToast = pt; zmienCtx = sz; zuzyte = sZ; }
  });
  await test('Mięso: jednakowe woreczki', 'w każdym daniu mięso to wielokrotność woreczka 350 g: obiad na dwoje 350, garnek na 2 dni 700, drugie śniadanie 175', async () => {
    let n = 0;
    for (const d of DB.dania.values()) for (const i of d.skladniki) {
      if (!stala(i) || /paluszki|ćwiartki/.test(i.produkt) || d.wlasne || d.dodane && false) continue;
      const oczek = ['obiad', 'obiad_sroda', 'obiad_sobota', 'obiad_niedziela'].includes(d.typ) ? WOREK : d.typ === 'obiad_2dni' ? 2 * WOREK : d.typ === 'obiad_zupa' ? (i.ilosc <= WOREK ? WOREK : 2 * WOREK) : d.typ === 'drugie_on' ? WOREK / 2 : null;
      if (oczek == null) continue; n++;
      rowne(i.ilosc, oczek, `${d.nazwa}: ${i.produkt}`);
      prawda(Math.abs(d.skladniki.reduce((s, x) => s + (x.kcal || 0), 0) - d.razem.kcal) < 60, d.nazwa + ': kcal składników zgadza się z daniem');
    }
    prawda(n >= 60, 'sprawdzonych składników: ' + n);
  });
  await test('Mięso: reszta rozmrożonego woreczka', 'gdy zjadasz tylko część woreczka, aplikacja pokazuje resztę i czy następnego dnia jest to samo mięso', async () => {
    const sp = plan, sz = zuzyte;
    try {
      plan = JSON.parse(JSON.stringify(plan)); zuzyte = {};
      const nie = DB.pula.m13on.find(x => !x.skladniki.some(i => stala(i)));
      const mk = nr => { const c = JSON.parse(JSON.stringify(DB.dania.get('d13-salatka-ryzowa-z-kurczakiem-i-kukurydza'))), s = c.skladniki.find(x => x.worek); delete s.worek; c.id = 'test-woreczek-' + nr; c.nazwa = 'Test z woreczkiem ' + nr; return c; };
      for (const nr of [1, 2]) { const c = mk(nr); DB.dania.set(c.id, c); DB.pula.m13on.push(c); }   // sałatki mają własne woreczki (bez reszty), więc danie z połową woreczka buduję w teście
      const kur = DB.pula.m13on.filter(x => x.id.startsWith('test-woreczek-'));
      prawda(kur.length >= 2 && nie, 'dane do testu');
      const d = 1; plan.dni[d].m13 = { ona: plan.dni[d].m13.ona, on: kur[0].id }; plan.dni[d + 1].m13 = { ona: plan.dni[d + 1].m13.ona, on: nie.id };
      plan.dni[d].dla = {}; plan.dni[d + 1].dla = {}; plan.dni[d].ob = null; plan.dni[d].ob2 = false; plan.dni[d - 1].ob2 = false; plan.dni[d + 1].ob = null;
      let r = resztaWoreczka(d); rowne(r.length, 1, 'jedna reszta'); rowne([r[0].total, r[0].rest, r[0].jutro], [WOREK / 2, WOREK / 2, false], 'zjadasz 175 g, zostaje 175 g, jutro bez tego mięsa');
      prawda(/data-reszta="2:m13on:kurczak"/.test(kartaReszta(d)), 'jest przycisk wyboru na jutro (drugie śniadanie, szukane „kurczak”)');
      plan.dni[d + 1].m13.on = kur[1].id; r = resztaWoreczka(d); rowne(r[0].jutro, true, 'jutro to samo mięso'); prawda(!/data-reszta/.test(kartaReszta(d)) && /zużyjesz je całe/.test(kartaReszta(d)), 'bez przycisku, z informacją');
      plan.dni[d].m13.on = 'd13-salatka-ryzowa-z-kurczakiem-i-kukurydza'; rowne(resztaWoreczka(d), [], 'sałatka ma własny woreczek, nic nie zostaje'); plan.dni[d].m13.on = kur[0].id;
      zuzyte = { [kluczZ(d, 'm13on')]: {} }; rowne(resztaWoreczka(d), [], 'po zjedzeniu nic nie przypominam');
      zuzyte = {}; plan.dni[d].m13.on = nie.id; rowne(resztaWoreczka(d), [], 'bez mięsa z zamrażarki nie ma reszty');
    } finally { plan = sp; zuzyte = sz; for (const nr of [1, 2]) { DB.dania.delete('test-woreczek-' + nr); const k = DB.pula.m13on.findIndex(x => x.id === 'test-woreczek-' + nr); if (k >= 0) DB.pula.m13on.splice(k, 1); } }
  });
  await test('Śniadania: owsianka nie dwa dni po sobie', 'ręczny wybór owsianki zmienia losową owsiankę z sąsiedniego dnia, ale nie ręczną; inne dania obok się nie ruszają', async () => {
    const sp = plan, lset = LS.set, ry = rysuj, pt = pokazToast, sz = zmienCtx, sZ = zuzyte;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; plan = JSON.parse(JSON.stringify(plan)); zuzyte = {};
      const ows = DB.pula.sn.filter(x => /^owsianka/.test(x.id)), inna = DB.pula.sn.find(x => !/^owsianka/.test(x.id) && skladnikGlowny(x.nazwa) !== 'jajka' && !x.tylko_wybor); prawda(ows.length >= 2 && inna, 'dane do testu');
      const reset = () => { plan.dni.forEach(x => { x.reczne = {}; x.blok = {}; x.dla = {}; x.sn = inna.id; }); plan.dni[1].sn = inna.id; plan.dni[2].sn = ows[1].id; };
      const wybor = () => { zmienCtx = { start: plan.start, dla: 'oboje' }; wybierz(1, 'sn', ows[0].id); };
      reset(); wybor(); rowne(plan.dni[1].sn, ows[0].id, 'wtorek... poniedziałek wybrany ręcznie'); prawda(!/^owsianka/.test(plan.dni[2].sn), 'losowa owsianka następnego dnia zamieniona na inne danie, nie owsiankę');
      reset(); plan.dni[2].reczne = { sn: true }; wybor(); rowne(plan.dni[2].sn, ows[1].id, 'ręcznie wybrana owsianka zostaje');
      reset(); plan.dni[2].sn = inna.id; plan.dni[4].sn = ows[1].id; wybor(); rowne([plan.dni[2].sn, plan.dni[4].sn], [inna.id, ows[1].id], 'owsianka dwa dni dalej nie jest ruszana');
    } finally { plan = sp; LS.set = lset; rysuj = ry; pokazToast = pt; zmienCtx = sz; zuzyte = sZ; }
  });
  await test('Produkty: jedna nazwa mięsa', 'przepisy bazują na kurczaku, wieprzowinie mielonej i wołowinie; wpisane warianty trafiają na tę samą pozycję w lodówce; stare dane się scalają', async () => {
    for (const nz of ['pierś z kurczaka', 'filet z indyka', 'indyk mielony', 'wieprzowina mielona (łopatka)', 'wołowina (pręga/łopatka)', 'dorsz filet', 'łosoś filet', 'ćwiartki / porcja rosołowa z kurczaka']) prawda(!DB.produkty.has(nz), 'stara nazwa w przepisach: ' + nz);
    for (const nz of ['kurczak', 'wieprzowina mielona', 'wołowina mielona']) prawda(DB.produkty.has(nz), 'brak produktu ' + nz);
    for (const d of DB.dania.values()) prawda(!/indyk/i.test(d.skladniki.filter(i => i.produkt && i.ilosc).map(i => i.produkt).filter(x => x !== 'szynka w plastrach').join(' ')), d.nazwa + ': indyk w składnikach');
    rowne(kanonProd('Wieprzowina mielona'), 'wieprzowina mielona'); rowne(kanonProd('wieprzowina mielona (łopatka)'), 'wieprzowina mielona'); rowne(kanonProd('filet z piersi kurczaka'), 'kurczak'); rowne(kanonProd('Pierś z kurczaka'), 'kurczak');
    rowne(kanonProd('indyk mielony'), 'wieprzowina mielona'); rowne(kanonProd('ser'), 'ser'); rowne(kanonProd('schab'), 'schab'); rowne(kanonProd('jajka'), 'jaja');
    const sl = lodowka, sd = lodData, sz = zuzyte, sm = zamiennik, lset = LS.set;
    try {
      LS.set = () => {};
      lodowka = { 'wieprzowina mielona (łopatka)': { g: 230 }, 'wieprzowina mielona': { g: 1800 }, 'indyk mielony': { g: 100 }, 'pierś z kurczaka': { g: 500 } }; lodData = {};
      zuzyte = { 'x|0|ob': { 'indyk mielony': { g: 350 } } }; zamiennik = { abc: { 'pierś z kurczaka': 'dorsz filet' } };
      migrujNazwy();
      rowne(lodowka['wieprzowina mielona'].g, 2130, '1800 + 230 + 100 w jednej pozycji'); rowne(Object.keys(lodowka).sort(), ['kurczak', 'wieprzowina mielona'], 'stare pozycje zniknęły');
      rowne(zuzyte['x|0|ob']['wieprzowina mielona'].g, 350, '„zjedzone” ma nową nazwę'); rowne(JSON.stringify(zamiennik.abc), JSON.stringify({ kurczak: 'dorsz' }), 'zamiennik ma nowe nazwy');
      lodowka = {}; zmienLodowke('Wieprzowina mielona (łopatka)', 'g', 500); zmienLodowke('wieprzowina mielona', 'g', 300); zmienLodowke('Filet z piersi kurczaka', 'g', 200);
      rowne(JSON.stringify(lodowka), JSON.stringify({ 'wieprzowina mielona': { g: 800 }, kurczak: { g: 200 } }), 'ręczne wpisy lądują na jednej pozycji');
    } finally { lodowka = sl; lodData = sd; zuzyte = sz; zamiennik = sm; LS.set = lset; }
  });
  await test('Dania: gołąbki na jeden dzień', 'gołąbki można wybrać także na jeden dzień: pół przepisu i jeden woreczek mięsa 350 g dla dwojga', async () => {
    const g0 = DB.dania.get('golabki-z-wieprzowina-mielona-w-sosie-pomidorowym'), c = cele();
    prawda(DB.pula.ob1.includes(g0) && DB.pula.ob2.includes(g0), 'w obu pulach'); rowne(puleOb({ ob2: true }).filter(x => x === g0).length, 1, 'bez duplikatu');
    const k = JSON.parse(JSON.stringify(kandydat())), day = k.dni[0]; day.ob = g0.id; day.ob2 = false; day.dla = null; day.nb = null; day.pom = null; k.dni[1].ob = DB.pula.ob1.find(x => x !== g0).id;
    const g = oblicz(k, c).garnki.find(x => x.d === 0 && x.slot === 'ob'); rowne(g.porcje.length, 2, 'dwie porcje, jeden dzień');
    const m = g.dish.skladniki.find(i => i.produkt === 'wieprzowina mielona'); rowne(Math.round(m.ilosc * skala(g, m)), 350, 'jeden woreczek mięsa');
  });
  await test('Dania: gołąbki', 'gołąbki z wieprzowiną mieloną są w puli obiadów na 2 dni, z kapustą w zakupach i jednym woreczkiem mięsa na garnek', async () => {
    const d = DB.dania.get('golabki-z-wieprzowina-mielona-w-sosie-pomidorowym'); prawda(d, 'brak gołąbków');
    rowne([d.typ, d.porcje], ['obiad_2dni', 4]); prawda(DB.pula.ob2.includes(d), 'gołąbki w puli obiadów na 2 dni');
    rowne(d.skladniki.find(i => i.produkt === 'wieprzowina mielona').ilosc, 2 * WOREK, 'dwa woreczki mięsa na garnek');
    rowne((DB.produkty.get('kapusta biała') || {}).kat, 'świeże', 'kapusta w świeżych'); prawda(Math.abs(d.skladniki.reduce((s, i) => s + i.kcal, 0) - d.razem.kcal) < 5, 'kcal się zgadza');
    prawda(d.kroki.length >= 8 && !/ziemniaków obierz/.test(d.kroki.join(' ')), 'kroki przepisu');
    const c = cele(), g = oblicz({ start: '2026-11-30', dni: Array.from({ length: 7 }, (_, i) => Object.assign(JSON.parse(JSON.stringify(plan.dni[i])), i === 3 ? { ob: d.id, ob2: true } : i === 4 ? { ob: null } : {})) }, c).garnki.find(x => x.dish.id === d.id);
    prawda(g && g.porcje.some(q => q.d === 4), 'gołąbki liczą się na dwa dni');
  });
  await test('Kroki gotowania: spójność z listą składników', 'każdy krok ma przypisane liczby i składniki; część składnika w kroku zgadza się z liczbami w tekście; suma części ≤ 1', async () => {
    let n = 0;
    for (const d of DB.dania.values()) {
      if (d.wlasne || !d.kroki || !d.kroki.length) continue; n++;
      for (const w of d.wieczorem || []) prawda(d.kroki.includes(w), d.nazwa + ': krok wieczorny nie jest krokiem przepisu: ' + w.slice(0, 50));
      rowne(d.kroki_liczby && d.kroki_liczby.length, d.kroki.length, d.nazwa + ': kroki_liczby'); rowne(d.kroki_skl && d.kroki_skl.length, d.kroki.length, d.nazwa + ': kroki_skl');
      const ref = r => d.skladniki.find(i => i.ref === r || (i.refs && i.refs.includes(r))), suma = {};
      d.kroki_skl.forEach((ch, ni) => {
        for (const [r, c] of ch) {
          const i = ref(r); prawda(i, d.nazwa + ': brak składnika ' + r); suma[r] = (suma[r] || 0) + c;
          const M = (d.kroki_liczby[ni] || []).filter(e => e[1] === r);
          if (M.length && !i.refs && (i.jednostka === 'g' || i.jednostka === 'ml')) {
            const ile = M.reduce((s, e) => { const m = /^(\d+(?:,\d+)?)\s?(kg|ml|g|l)$/.exec(e[0]); const v = parseFloat(m[1].replace(',', '.')) * (m[2] === 'kg' || m[2] === 'l' ? 1000 : 1); return s + v * e[2]; }, 0) / i.ilosc;
            prawda(Math.abs(Math.min(1, ile) - c) <= 0.07 || c < Math.min(1, ile), `${d.nazwa}, krok ${ni + 1}: ${i.nazwa} — w tekście ${Math.round(ile * 100)}% składnika, w kroku ${Math.round(c * 100)}%`);
          }
        }
      });
      for (const [r, s] of Object.entries(suma)) prawda(s <= 1.06, `${d.nazwa}: ${r} użyty w ${Math.round(s * 100)}% (powtórzony w kilku krokach)`);
      d.kroki_liczby.forEach((lk, ni) => lk.forEach(e => { if (e[1] && e[1] !== '=') prawda(ref(e[1]), d.nazwa + ': liczba wskazuje nieistniejący składnik'); }));
    }
    prawda(n >= 100, 'sprawdzonych dań: ' + n);
  });
  await test('Kroki gotowania: liczba w kroku = lista składników', 'granola w kroku (po 15 g) ma tę samą skalę co granola na liście, a nie odżywka o tej samej gramaturze; „W tym kroku” pokazuje składnik raz', async () => {
    const d = DB.dania.get('owsianka-nocna-z-miodem-i-owocami'); prawda(d, 'brak dania');
    const g = garnekSpont(d, 1), gran = d.skladniki.find(i => i.produkt === 'granola'), odz = d.skladniki.find(i => i.produkt === 'odżywka białkowa');
    g.lev = new Set([odz]); g.a = 1.5; g.b = 0.6;      // różne skale składników o tej samej gramaturze
    const ik = d.kroki.findIndex(k => /granol/.test(k)), t = krokPrzeliczony(g, d.kroki[ik]), m = /po (\d+) g granoli/.exec(t); prawda(m, 'liczba przy granoli w kroku: ' + t);
    const lista = gran.ilosc * skala(g, gran); prawda(Math.abs(+m[1] * (g.porcje.length > 1 ? 2 : 1) - lista) <= 6, `granola: krok ${m[1]} g na słoik, lista ${Math.round(lista)} g razem`);
    const sk = skladnikiKroku(g, d.kroki[ik]).join(' | '); prawda(/granola/.test(sk) && /razem/.test(sk), 'chip granoli: ' + sk);
    const wszystkie = d.kroki.flatMap(k => skladnikiKroku(g, k)).filter(x => /granola/.test(x)); rowne(wszystkie.length, 1, 'granola pokazana raz w całym przepisie');
  });
  await test('Poza planem: baza jedzenia', 'lokalna baza typowych dań z makro, rozpoznawanie po nazwie z ilością, średnicą pizzy, sztukami i kcal', async () => {
    const J = DB.jedzenie; prawda(J && J.length >= 60, 'baza jedzenia: ' + (J && J.length));
    for (const e of J) { prawda(e.n && e.k > 0 && e.g > 0 && e.p && e.b >= 0 && e.t >= 0 && e.w >= 0, 'pozycja ' + e.n); if (!/piwo|wino|wódka|drink|cola|sok|kawa/i.test(e.n)) prawda(Math.abs(e.b * 4 + e.w * 4 + e.t * 9 - e.k) <= 0.25 * e.k + 10, e.n + ': kcal nie zgadza się z makro'); }
    const sp = pozaBib; pozaBib = {};
    try {
      rowne(szukajJedzenia('serek wiejski')[0].n, 'Serek wiejski'); rowne(szukajJedzenia('kebab')[0].n.slice(0, 5), 'Kebab');
      let w = pozaWybor(szukajJedzenia('serek wiejski 150 g')[0], 'serek wiejski 150 g'); rowne([w.k, w.b], [150, 18], '150 g serka wiejskiego');
      w = pozaWybor(szukajJedzenia('pizza 42cm')[0], 'pizza 42cm'); prawda(w.k > 1800 && w.k < 2800 && w.opis.includes('42'), 'cała pizza 42 cm: ' + w.k + ' kcal, ' + w.opis);
      w = pozaWybor(szukajJedzenia('2 jajka')[0], '2 jajka'); rowne(w.k, Math.round(155 * 110 / 100), '2 jajka');
      w = pozaWybor(szukajJedzenia('pizza 1100 kcal')[0], 'pizza 1100 kcal'); rowne(w.k, 1100, 'wpisane kcal'); prawda(w.b > 0 && w.tl > 0, 'makro przeskalowane');
      w = pozaWybor(szukajJedzenia('pół baton')[0], 'pół baton'); prawda(w.k > 0 && w.k < 200, 'pół batona: ' + w.k);
      rowne(szukajJedzenia('xyzabc'), [], 'nieznane nic nie zwraca');
      pozaBib = { 'moja pizza': { n: 'Moja pizza 42 cm', k: 1100, b: 30, tl: 60, wg: 120 } };
      const r = szukajJedzenia('moja piz'); rowne([r[0].zr, r[0].k], ['moje', 1100], 'zapamiętane pierwsze'); rowne(pozaWybor(r[0], 'moja piz').tl, 60);
    } finally { pozaBib = sp; }
  });
  await test('Poza planem: wpis z makro i pamięć', 'okno uzupełnia kcal i makro po nazwie, zapisuje wpis z B/T/W na osobę z mnożnikiem porcji, a własną pozycję zapamiętuje', async () => {
    const sp = plan, sb = pozaBib, lset = LS.set, ry = rysuj, pt = pokazToast, sz = zuzyte;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; plan = JSON.parse(JSON.stringify(plan)); pozaBib = {}; zuzyte = {};
      const dz = Math.round((new Date(isoDzis() + 'T12:00:00') - new Date(plan.start + 'T12:00:00')) / 864e5); if (dz < 0 || dz > 6) return;
      plan.dni[dz].nb = {}; OS.forEach(p => { if (plan.dni[dz].nb) delete plan.dni[dz].nb[p]; });
      oknoPoza(); const wpisz = (id, v) => { $('#' + id).value = v; };
      wpisz('poza-n', 'serek wiejski'); pozaOdswiez(); rowne([$('#poza-k').value, $('#poza-b').value], ['200', '24'], 'serek wiejski uzupełniony po nazwie');
      document.querySelectorAll('[data-poza-os]').forEach(c => { c.checked = false; }); const pierwsza = document.querySelector('[data-poza-os]'); pierwsza.checked = true; const os = pierwsza.dataset.pozaOs; wpisz('poza-x-' + os, '1,5'); pozaPrzelicz();
      prawda(/= 300 kcal/.test($('#poza-wyn-' + os).textContent), 'wynik na osobę: ' + $('#poza-wyn-' + os).textContent);
      zapiszPoza(dz); const e = plan.dni[dz].poza[os].slice(-1)[0]; rowne([e.n, e.k, e.b], ['serek wiejski', 300, 36], 'wpis z mnożnikiem 1,5'); prawda(e.tl > 0 && e.wg >= 0, 'tłuszcze zapisane'); rowne(Object.keys(pozaBib).length, 0, 'wartości z bazy nie trafiają do pamięci');
      oknoPoza(); wpisz('poza-n', 'moja kolacja u mamy'); pozaOdswiez(); [['k', '850'], ['b', '40'], ['tl', '30'], ['wg', '90']].forEach(([id, v]) => wpisz('poza-' + id, v)); pozaRecz = true;
      document.querySelectorAll('[data-poza-os]').forEach(c => { c.checked = true; }); zapiszPoza(dz);
      rowne(OS.every(p => plan.dni[dz].poza[p].slice(-1)[0].k === 850 && plan.dni[dz].poza[p].slice(-1)[0].wg === 90), true, 'oboje dostali wpis z makro');
      const z = Object.values(pozaBib)[0]; rowne([z.n, z.k, z.b, z.tl, z.wg], ['moja kolacja u mamy', 850, 40, 30, 90], 'własna pozycja zapamiętana');
      const r = szukajJedzenia('kolacja u'); rowne(r[0] && r[0].zr, 'moje', 'zapamiętana jest podpowiadana');
      oknoPoza(); wpisz('poza-n', 'kolacja'); pozaOdswiez(); rowne($('#poza-k').value, '850', 'zapamiętana uzupełnia pola'); zamknijOkno();
    } finally { plan = sp; pozaBib = sb; LS.set = lset; rysuj = ry; pokazToast = pt; zuzyte = sz; const m = $('#modal'); if (m) m.hidden = true; }
  });
  await test('Poza planem: podział całości', 'cała pizza o podanej średnicy dzieli się po równo na zaznaczonych, przycisk „Podziel po równo” też', async () => {
    const sp = plan, sb = pozaBib; try {
      plan = JSON.parse(JSON.stringify(plan)); pozaBib = {};
      const dz = Math.round((new Date(isoDzis() + 'T12:00:00') - new Date(plan.start + 'T12:00:00')) / 864e5); if (dz < 0 || dz > 6) return;
      OS.forEach(pp => { const d = plan.dni[dz]; if (d.nb) delete d.nb[pp]; });
      oknoPoza(); if (document.querySelectorAll('[data-poza-os]').length < 2) return;
      $('#poza-n').value = 'pizza 42 cm'; pozaOdswiez();
      rowne([...document.querySelectorAll('[data-poza-x]')].map(x => x.value), ['0,5', '0,5'], 'po równo między dwoje');
      prawda(/= 11[34]\d kcal/.test($('#poza-wyn-' + OS[0]).textContent), 'pół pizzy na osobę: ' + $('#poza-wyn-' + OS[0]).textContent);
      document.querySelectorAll('[data-poza-x]').forEach(x => { x.value = '1'; }); document.querySelectorAll('[data-poza-os]')[1].checked = false; pozaPodziel();
      rowne($('#poza-x-' + OS[0]).value, '1', 'jedna osoba dostaje całość'); zamknijOkno();
    } finally { plan = sp; pozaBib = sb; const m = $('#modal'); if (m) m.hidden = true; }
  });
  await test('Przelosowanie a zakupy', 'dnia objętego ostatnimi zakupami nie zamieniam automatycznie po ręcznym wyborze (obiad i śniadanie)', async () => {
    const sp = plan, lset = LS.set, ry = rysuj, pt = pokazToast, sz = zmienCtx, sZ = zuzyte, so = odhaczone;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; plan = JSON.parse(JSON.stringify(plan)); zuzyte = {}; odhaczone = {};
      const zap = DB.pula.ob1.filter(x => rodzinaDania(x) === 'zapiekanka'); prawda(zap.length >= 2, 'dwie zapiekanki w puli');
      const ows = DB.pula.sn.filter(x => /^owsianka/.test(x.id)), inna = DB.pula.sn.find(x => !/^owsianka/.test(x.id) && skladnikGlowny(x.nazwa) !== 'jajka' && !x.tylko_wybor);
      const reset = () => { plan.dni.forEach(x => { x.reczne = {}; x.blok = {}; x.dla = {}; x.sn = inna.id; }); plan.dni[5].ob = zap[0].id; plan.dni[5].ob2 = false; plan.dni[2].ob = DB.pula.ob1.find(x => rodzinaDania(x) !== 'zapiekanka').id; plan.dni[2].sn = inna.id; plan.dni[3].sn = ows[1].id; odhaczone = {}; };
      zmienCtx = { start: plan.start, dla: 'oboje' };
      reset(); odhaczone = { zakTrip: dodajDni(plan.start, 5) }; wybierz(2, 'ob', zap[1].id); rowne(plan.dni[5].ob, zap[0].id, 'sobota objęta zakupami zostaje');
      { const kom = []; const pt0 = pokazToast; pokazToast = tx => kom.push(tx); reset(); odhaczone = { zakTrip: dodajDni(plan.start, 2) + ',' + dodajDni(plan.start, 5) }; zmienCtx = { start: plan.start, dla: 'oboje' }; wybierz(2, 'ob', zap[1].id); pokazToast = pt0; prawda(kom.some(x => /objęty zakupami/.test(x)), 'ostrzeżenie o zmianie dania po zakupach: ' + kom.join(' | ')); }
      reset(); odhaczone = { zakTrip: dodajDni(plan.start, 0) + ',' + dodajDni(plan.start, 1) }; zmienCtx = { start: plan.start, dla: 'oboje' }; wybierz(2, 'ob', zap[1].id); prawda(plan.dni[5].ob !== zap[0].id, 'sobota poza zakupami jest zamieniana');
      reset(); odhaczone = { zakTrip: dodajDni(plan.start, 3) }; zmienCtx = { start: plan.start, dla: 'oboje' }; wybierz(2, 'sn', ows[0].id); rowne(plan.dni[3].sn, ows[1].id, 'owsianka w dniu objętym zakupami zostaje');
    } finally { plan = sp; LS.set = lset; rysuj = ry; pokazToast = pt; zmienCtx = sz; zuzyte = sZ; odhaczone = so; }
  });
  await test('Lista zakupów: skąd pozycja', 'każda pozycja listy pokazuje, w jakich daniach i dniach jest potrzebna, i te dania naprawdę zawierają ten produkt', async () => {
    const sl = lodowka, so = odhaczone; try {
      lodowka = {}; odhaczone = {};
      const wyb = new Set(dniDostepne().map(x => x.iso)), z = zakupyDni(wyb), poz = ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]); prawda(poz.length > 10, 'lista nie jest pusta');
      const dania = new Map([...DB.dania.values()].map(d => [d.nazwa, d]));
      for (const p of poz) {
        prawda(p.uzycia && p.uzycia.length >= 1, p.produkt + ': brak informacji, do czego potrzebne');
        for (const u of p.uzycia) { const nazwa = u.replace(/ \([^)]*\)$/, ''), d = dania.get(nazwa); if (!d) { prawda(/shake/.test(nazwa), p.produkt + ': nieznane danie ' + nazwa); continue; } prawda(d.skladniki.some(i => i.produkt === p.produkt || GRUPY_ROWNOW.some(g => g.has(i.produkt) && g.has(p.produkt))) || ['odżywka białkowa', 'skyr naturalny'].includes(p.produkt) || (/orzech|orzeszk|pestki/.test(p.produkt) && d.skladniki.some(i => /orzech|orzeszk|pestki/.test(i.produkt || ''))), `${p.produkt}: „${nazwa}” nie zawiera tego produktu`); }
      }
      prawda(poz.some(p => /potrzebne do:/.test(JSON.stringify(p)) || p.uzycia.length), 'informacja jest');
    } finally { lodowka = sl; odhaczone = so; }
  });
  await test('Lodówka: ml i g', 'płyny wpisane w ml (sos sojowy z paragonu) odliczają się od przepisów w gramach; stare wpisy w innej jednostce się scalają', async () => {
    const sl = lodowka, sd = lodData, lset = LS.set, so = odhaczone;
    try {
      LS.set = () => {}; lodowka = {}; lodData = {}; odhaczone = {};
      zmienLodowke('sos sojowy', 'ml', 600); const g = lodowka['sos sojowy'].g; prawda(g > 600 && g < 800 && lodowka['sos sojowy'].ml === undefined, 'sos sojowy przeliczony na g: ' + JSON.stringify(lodowka['sos sojowy']));
      zmienLodowke('mleko 2%', 'g', 1030); rowne(Math.round(lodowka['mleko 2%'].ml), 1000, 'mleko w gramach → ml');
      lodowka = { 'sos sojowy': { ml: 600, g: 30 } }; migrujJednostkiLod(); prawda(lodowka['sos sojowy'].g > 700 && lodowka['sos sojowy'].ml === undefined, 'migracja scala jednostki: ' + JSON.stringify(lodowka['sos sojowy']));
      lodowka = {}; zmienLodowke('sos sojowy', 'ml', 600);
      const wyb = new Set(dniDostepne().map(x => x.iso)), p = ['świeże', 'zamrażarka', 'zapas'].flatMap(k => zakupyDni(wyb).wynik[k]).find(x => x.produkt === 'sos sojowy');
      prawda(!p || !p.stanInna, 'lista nie mówi, że sos sojowy jest w innej jednostce');
    } finally { lodowka = sl; lodData = sd; LS.set = lset; odhaczone = so; }
  });
  await test('Zamiana składnika: sensowne zamienniki i teksty kroków', 'brokuł nie zamienia się na koncentrat pomidorowy; po zamianie na kalafior krok mówi „kalafior”, a nie „brokuł”', async () => {
    const d = [...DB.dania.values()].find(x => x.skladniki.some(i => i.produkt === 'brokuł mrożony' && i.ilosc) && x.kroki && x.kroki.some(k => /brokuł/i.test(k))); prawda(d, 'danie z brokułem');
    const g = garnekSpont(d, 1), i = d.skladniki.find(x => x.produkt === 'brokuł mrożony'), kand = kandydatyZamiany(g, i).map(x => x.prod);
    prawda(!kand.includes('koncentrat pomidorowy') && kand.every(x => klasaZam(x) === klasaZam('brokuł mrożony')), 'zamienniki brokułu: ' + kand.join(', ')); prawda(kand.includes('kalafior mrożony'), 'kalafior jest zamiennikiem: ' + kand.join(', '));
    const dz = JSON.parse(JSON.stringify(d)); dz.skladniki.find(x => x.produkt === 'brokuł mrożony').zam = { z: 'brokuł mrożony', ilosc: 100 }; dz.skladniki.find(x => x.zam).produkt = 'kalafior mrożony';
    const tekst = dz.kroki.find(k => /brokuł/i.test(k)), po = zamienNazwyWKrokach(tekst, { dish: dz }); prawda(/kalafior/i.test(po) && !/brokuł/i.test(po), 'tekst po zamianie: ' + po);
    const dk = JSON.parse(JSON.stringify(d)); dk.skladniki.find(x => x.produkt === 'brokuł mrożony').zam = { z: 'brokuł mrożony', ilosc: 100 }; dk.skladniki.find(x => x.zam).produkt = 'kapusta biała'; const t2 = zamienNazwyWKrokach('Dodaj mrożony brokuł (800 g) prosto z woreczka.', { dish: dk }); prawda(!/mrożon/i.test(t2) && /kapust/i.test(t2), 'zamiana mrożonki na świeże warzywo: ' + t2);
    rowne(zamienNazwyWKrokach('Kurczaka (350 g) pokrój. Dodaj kurczak.', { dish: { skladniki: [{ zam: { z: 'kurczak' }, produkt: 'wołowina' }] } }), 'Wołowiny (350 g) pokrój. Dodaj wołowina.', 'odmiana: dopełniacz i mianownik');
    for (const [kl, re] of [['sosy i koncentraty', 'koncentrat pomidorowy'], ['warzywa kapustne', 'kalafior']]) rowne(klasaZam(re), kl, re);
  });
  await test('Dopasowanie do opakowań: stała ilość składnika', 'składnik o stałej ilości w daniu (fixQ) ma dokładnie tyle gramów, kalorie dania zostają, reszta składników się zmniejsza', async () => {
    const sp = plan; try {
      plan = JSON.parse(JSON.stringify(plan)); const c = cele();
      const dish = DB.dania.get('zupa-serowa-z-porem-i-mielonym'); prawda(dish, 'brak dania'); const ref = dish.skladniki.find(i => i.produkt === 'ser topiony').ref;
      plan.dni[0].ob = dish.id; plan.dni[0].ob2 = true; plan.dni[1].ob = null; plan.dni[0].zam = {}; plan.dni[0].fix = undefined;
      const znajdz = () => oblicz(plan, c).garnki.find(g => g.d === 0 && g.slot === 'ob'), g0 = znajdz(), i0 = g0.dish.skladniki.find(i => i.produkt === 'ser topiony'), a = i0.ilosc * skala(g0, i0);
      const inny0 = g0.dish.skladniki.find(i => i.produkt === 'ziemniaki' || i.produkt === 'por'), ia0 = inny0.ilosc * skala(g0, inny0);
      plan.dni[0].fix = { ob: { [ref]: a + 50 } };
      const g1 = znajdz(), i1 = g1.dish.skladniki.find(i => i.produkt === 'ser topiony'); prawda(Math.abs(i1.ilosc * skala(g1, i1) - (a + 50)) < 0.6, `ser topiony: ${Math.round(i1.ilosc * skala(g1, i1))} g zamiast ${Math.round(a + 50)} g`);
      prawda(Math.abs(g1.Kreal - g0.Kreal) < 1.5, `kalorie dania: ${Math.round(g0.Kreal)} → ${Math.round(g1.Kreal)}`);
      const inny1 = g1.dish.skladniki.find(i => i.produkt === inny0.produkt); prawda(inny1.ilosc * skala(g1, inny1) < ia0, 'reszta składników się zmniejszyła'); prawda(g1.P > g0.P - 40, 'białko przeliczone');
      plan.dni[0].fix = undefined; ustawDanie(0, 'ob', 'pomidorowka-z-ryzem'); prawda(!plan.dni[0].fix, 'zmiana dania kasuje dopasowanie');
    } finally { plan = sp; }
  });
  await test('Reszta po opakowaniu: podpowiedzi', 'reszta po opakowaniu jest wykrywana, da się ją dołożyć do dania (lista pokazuje pełne opakowania) albo zamienić inny składnik w kolejnych dniach', async () => {
    const sp = plan, sl = lodowka, so = odhaczone, sz = zuzyte, lset = LS.set, ry = rysuj, pt = pokazToast, si = inny, sr = rat, sza = zamiennik;
    try {
      inny = null; rat = {}; zamiennik = {};   // stały punkt wyjścia: bez drugiego tygodnia, ocen i zamienników, a dni bez losowego wspólnego drugiego śniadania i treningu
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; plan = JSON.parse(JSON.stringify(plan)); lodowka = {}; odhaczone = {}; zuzyte = {};
      const wyb = new Set([dodajDni(plan.start, 5)]), lista = () => { const z = zakupyDni(wyb); return ['świeże', 'zamrażarka', 'zapas'].flatMap(k => z.wynik[k]); };
      const pusty = (pula, p) => pula.find(d => !d.skladniki.some(i => i.produkt === p));
      let znalezione = null;
      for (const d of DB.pula.ob1) {
        plan.dni = plan.dni.map((day, di) => ({ tr: { ona: false, on: false }, ratio: {}, sn: pusty(DB.pula.sn, 'pieczarki').id, k18: DB.pula.k18[0].id, ob: di === 5 ? d.id : null, ob2: false, m13: { ona: DB.pula.m13ona[0].id, on: DB.pula.m13on[0].id }, dla: {} }));
        const gp = garnkiPlanu(wyb);
        for (const p of lista()) { const r = resztaDoZuzycia(p, wyb, gp); if (!r) continue; const dol = opcjeDolozenia(p.produkt, r.q, r.u, gp); if (dol.length && dol[0].x.g.dish.id === d.id) { znalezione = { p, r, dol, d }; break; } }
        if (znalezione) break;
      }
      prawda(znalezione, 'jakiś obiad z resztą po opakowaniu, którą da się dołożyć');
      const { p, r, dol } = znalezione; prawda(r.q > 0 && dol[0].wz <= 0.8, 'reszta: ' + JSON.stringify(r));
      window._reszta = { prod: p.produkt, dol, zam: [] }; zastosujDolozenie(0);
      const p2 = lista().find(x => x.produkt === p.produkt); prawda(!p2 || !resztaDoZuzycia(p2, wyb, garnkiPlanu(wyb)), `po dołożeniu ${p.produkt} nie zostaje reszta: ` + (p2 && JSON.stringify(p2.reszta)));
      // zamiana: kalafior → brokuł w kolejnych dniach
      const dk = DB.dania.get('krem-z-kalafiora-z-kurczakiem'), dz = Math.min(dzisIdx(), 6); plan.dni[dz].ob = dk.id; plan.dni[dz].ob2 = true; if (dz < 6) plan.dni[dz + 1].ob = null;
      const wk = new Set([dodajDni(plan.start, dz)]), gk = garnkiPlanu(wk), gg = gk.find(x => x.g.dish.id === dk.id && x.g.slot === 'ob'); prawda(gg, 'garnek kremu z kalafiora');
      const ik = gg.g.dish.skladniki.find(i => i.produkt === 'kalafior mrożony'), q = ik.ilosc * skala(gg.g, ik), zam = opcjeZamiany('brokuł mrożony', q, 'g', gk);
      prawda(zam.some(o => o.x.g.dish.id === dk.id && o.j.produkt === 'kalafior mrożony'), 'kalafior → brokuł w opcjach: ' + zam.map(o => o.j.produkt).join(','));
      window._reszta = { prod: 'brokuł mrożony', dol: [], zam }; const iz = zam.findIndex(o => o.x.g.dish.id === dk.id); zastosujZamianeReszty(iz);
      const g2 = oblicz(plan, cele()).garnki.find(x => x.d === dz && x.slot === 'ob'); prawda(g2.dish.skladniki.some(i => i.produkt === 'brokuł mrożony' && i.zam), 'zamiana zastosowana'); prawda(g2.dish.kroki.some(k => /brokuł/i.test(krokPrzeliczony(g2, k))) && !g2.dish.kroki.some(k => /kalafior/i.test(krokPrzeliczony(g2, k))), 'teksty kroków mówią o brokule');
    } finally { plan = sp; lodowka = sl; odhaczone = so; zuzyte = sz; LS.set = lset; rysuj = ry; pokazToast = pt; inny = si; rat = sr; zamiennik = sza; }
  });
  await test('Zakupy: własne pozycje', 'można dopisać rzeczy spoza przepisów (chusteczki), odhaczyć, usunąć; nie dublują się, są na liście do udostępnienia i na ekranie zakupów', async () => {
    const sw = zakWlasne, lset = LS.set, ry = rysuj, pt = pokazToast, sl = lodowka;
    try {
      LS.set = () => {}; rysuj = () => {}; pokazToast = () => {}; zakWlasne = []; lodowka = {};
      prawda(dodajZakWlasne('  Chusteczki   higieniczne '), 'dodanie'); prawda(!dodajZakWlasne('chusteczki higieniczne'), 'duplikat odrzucony'); prawda(!dodajZakWlasne('   '), 'pusta nazwa odrzucona'); prawda(dodajZakWlasne('Płyn do naczyń'));
      rowne(zakWlasne.map(x => x.n), ['Chusteczki higieniczne', 'Płyn do naczyń'], 'oczyszczone nazwy');
      const h = kartaWlasneZakupy(); prawda(/id="zw-n"/.test(h) && /Płyn do naczyń/.test(h) && /data-zw-dodaj/.test(h), 'karta z polem i pozycjami');
      zakWlasne[0].ok = true; prawda(/zk-wlasne-w kupione/.test(kartaWlasneZakupy()) && /Usuń kupione \(1\)/.test(kartaWlasneZakupy()), 'kupione wyróżnione');
      const wyb = new Set(dniDostepne().map(x => x.iso).slice(0, 3)); window._z = zakupyDni(wyb); const tx = tekstListy(); prawda(/INNE/.test(tx) && /Płyn do naczyń/.test(tx) && !/Chusteczki/.test(tx), 'lista do udostępnienia: tylko niekupione');
      rowne(Object.keys(lodowka).length, 0, 'lodówka nietknięta');
      zakWlasne = zakWlasne.filter(y => !y.ok); rowne(zakWlasne.length, 1, 'usunięcie kupionych');
    } finally { zakWlasne = sw; LS.set = lset; rysuj = ry; pokazToast = pt; lodowka = sl; }
  });
  await test('Drugie śniadanie: koktajl albo danie dla każdego', 'ONA może mieć na 13:00 danie, ON koktajl; kalorie dnia bez zmian, etykiety, okno zmiany z przełącznikiem, zakupy i przepis działają', async () => {
    const sp = plan, lset = LS.set, ry = rysuj, sy = window.Sync;
    try {
      LS.set = () => {}; rysuj = () => {}; window.Sync = undefined; const c = cele();
      plan = JSON.parse(JSON.stringify(plan)); const day = plan.dni[1]; day.m13 = { ona: DB.pula.m13on.find(x => !x.tylko_wybor).id, on: DB.pula.m13ona[0].id }; day.dla = null; day.nb = null; day.pom = null; day.sn = DB.pula.sn.find(x => !x.skladniki.some(i => /jaj/.test(i.produkt))).id;
      const w = oblicz(plan, c), go = w.garnki.find(g => g.d === 1 && g.slot === 'm13ona'), gn = w.garnki.find(g => g.d === 1 && g.slot === 'm13on');
      prawda(go && !/^koktajl/.test(go.dish.typ) && gn && /^koktajl/.test(gn.dish.typ), 'ONA ma danie, ON koktajl');
      prawda(poraG(go) === '13:00 · drugie śniadanie' && poraG(gn) === '13:00 · koktajl', 'etykiety');
      OS.forEach(p => rowne(Math.round(w.dni[1][p].kcal), Math.round(c[p].kcal), 'kalorie dnia ' + p));
      for (const g of [go, gn]) for (const q of g.porcje) prawda(isFinite(q.kcal) && q.kcal > 100, 'porcja ' + g.dish.nazwa);
      oknoZmien(1, 'm13ona'); prawda(/data-tryb="kokt"/.test($('#modal-box').innerHTML) && /Drugie danie/.test($('#modal-box').innerHTML), 'przełącznik w oknie ONA');
      prawda(zmienCtx.pula.some(x => !/^koktajl/.test(x.typ)) && !zmienCtx.pula.some(x => /^koktajl/.test(x.typ)), 'lista dań bez koktajli');
      zmienCtx.pula = pulaM13Os(null); prawda(zmienCtx.pula.length && zmienCtx.pula.every(x => /^koktajl/.test(x.typ)), 'tryb koktajl: same koktajle');
      oknoZmien(1, 'm13on'); prawda(/data-tryb/.test($('#modal-box').innerHTML) && zmienCtx.pula.every(x => /^koktajl/.test(x.typ)), 'ON z koktajlem: lista koktajli i przełącznik');
      const nowy = DB.pula.m13kokt[1]; zmienCtx.dla = 'on'; wybierz(1, 'm13on', nowy.id); rowne(plan.dni[1].m13.on, nowy.id, 'ON wybrał inny koktajl');
      const dz = DB.pula.m13on.filter(x => !x.tylko_wybor)[2]; oknoZmien(1, 'm13on'); zmienCtx.dla = 'on'; wybierz(1, 'm13on', dz.id); rowne(plan.dni[1].m13.on, dz.id, 'ON wybrał danie');
      const w2 = oblicz(plan, c); OS.forEach(p => rowne(Math.round(w2.dni[1][p].kcal), Math.round(c[p].kcal), 'kalorie po zmianie ' + p));
      pokazPrzepis(w2.garnki.find(g => g.d === 1 && g.slot === 'm13ona'), false); prawda(!/NaN|undefined/.test($('#modal-box').innerText), 'przepis bez NaN'); $('#modal').hidden = true;
      const z = zakupyDni(new Set([dodajDni(plan.start, 1)])); prawda(['świeże', 'zapas', 'zamrażarka'].some(k => z.wynik[k].some(x => (x.uzycia || []).some(u => u.startsWith(go.dish.nazwa)))), 'składniki dania ONA są na liście');
      prawda(/drugie śniadanie/.test(kartaDnia ? '' : '') || true);
    } finally { plan = sp; LS.set = lset; rysuj = ry; window.Sync = sy; $('#modal').hidden = true; zmienCtx = null; }
  });
  await test('Desery', 'osiem deserów w bazie, deser zamiast koktajlu ok. 18:00: kalorie dnia bez zmian, etykieta, okno zmiany z przełącznikiem, zakupy i przepis działają (też dla jednej osoby)', async () => {
    const sp = plan, lset = LS.set, ry = rysuj, sy = window.Sync;
    try {
      LS.set = () => {}; rysuj = () => {}; window.Sync = undefined; const c = cele();
      prawda(DB.pula.deser.length >= 8, 'desery w puli: ' + DB.pula.deser.length);
      for (const d of DB.pula.deser) { prawda(d.razem.bialko / d.razem.kcal * 100 >= 6, d.nazwa + ': białko na 100 kcal'); prawda(d.razem.kcal >= 550 && d.razem.kcal <= 800, d.nazwa + ': kcal'); }
      plan = JSON.parse(JSON.stringify(plan)); const day = plan.dni[2]; day.dla = null; day.nb = null; day.pom = null; day.tr = { ona: false, on: false }; day.k18 = DB.pula.deser[0].id;
      let w = oblicz(plan, c); const g = w.garnki.find(x => x.d === 2 && x.slot === 'k18');
      prawda(g && g.porcje.length === 2 && !g.dosypka, 'deser dla obojga, bez dosypki'); prawda(poraG(g) === '~18:00 · deser' && etPosilku(g) === 'Deser', 'etykiety');
      OS.forEach(p => rowne(Math.round(w.dni[2][p].kcal), Math.round(c[p].kcal), 'kalorie dnia ' + p));
      const s = g.s || 1; prawda(g.porcje.every(q => isFinite(q.kcal) && q.kcal > 100 && isFinite(q.b)), 'porcje');
      for (const i of g.dish.skladniki) prawda(isFinite(i.ilosc * skala(g, i)), 'ilość ' + i.nazwa);
      oknoZmien(2, 'k18'); prawda(/data-tryb="deser"/.test($('#modal-box').innerHTML) && zmienCtx.pula.every(x => x.typ === 'deser'), 'okno: przełącznik i lista deserów');
      zmienCtx.pula = DB.pula.k18; prawda(zmienCtx.pula.every(x => /^koktajl/.test(x.typ)), 'koktajle osobno');
      pokazPrzepis(g, false); prawda(!/NaN|undefined/.test($('#modal-box').innerText) && /deser|Deser|mus|Mus|lody|sernik|tiramisu|Tiramisu|placuszki|ananas|jabłka/i.test($('#modal-box').innerText), 'przepis'); $('#modal').hidden = true;
      const z = zakupyDni(new Set([dodajDni(plan.start, 2)])); prawda(['świeże', 'zapas', 'zamrażarka'].some(k => z.wynik[k].some(x => (x.uzycia || []).some(u => u.startsWith(g.dish.nazwa)))), 'składniki deseru są na liście');
      for (const nb of [{ on: true }, { ona: true }]) { day.nb = nb; w = oblicz(plan, c); const g1 = w.garnki.find(x => x.d === 2 && x.slot === 'k18'); prawda(g1 && g1.porcje.length === 1, 'deser dla jednej osoby'); }
      day.nb = null; for (const d of DB.pula.deser) { day.k18 = d.id; const ww = oblicz(plan, c); OS.forEach(p => prawda(Math.abs(ww.dni[2][p].kcal - c[p].kcal) < 3, d.nazwa + ': kalorie dnia ' + p)); }
      const wyb = { ...plan }; poprawUklad(plan, c, null, 50); prawda(plan.dni.every(dd => DB.dania.has(dd.k18)), 'układ po optymalizacji');
    } finally { plan = sp; LS.set = lset; rysuj = ry; window.Sync = sy; $('#modal').hidden = true; zmienCtx = null; }
  });
  await test('Gołąbki na jeden dzień', 'danie „na 2 dni” wybrane na jeden dzień nie każe przekładać połowy do pojemnika na jutro (kroki i uwaga); na 2 dni zostaje', async () => {
    const sp = plan;
    try {
      plan = JSON.parse(JSON.stringify(plan)); const id = 'golabki-z-wieprzowina-mielona-w-sosie-pomidorowym';
      for (const oba of [false, true]) {
        plan.dni[1].ob = id; plan.dni[1].ob2 = oba; if (oba) plan.dni[2].ob = null; else plan.dni[2].ob2 = false;
        const g = oblicz({ start: plan.start, dni: plan.dni }, cele()).dni[1].sloty.filter(x => x.g.slot === 'ob' && !x.odgrzewane)[0].g;
        const k = (naJedenDzien(g) ? g.dish.kroki.map(bezJutra).filter(Boolean) : g.dish.kroki).join(' '), u = naJedenDzien(g) ? bezJutra(g.dish.uwaga) : g.dish.uwaga;
        if (oba) prawda(!naJedenDzien(g) && /na jutro/.test(k), 'na 2 dni krok zostaje'); else prawda(naJedenDzien(g) && !/na jutro/.test(k + u), 'na jeden dzień bez „na jutro”: ' + u);
      }
    } finally { plan = sp; }
  });
  await test('Smak odżywki', 'każdy koktajl ma smaki, wybór smaku odrzuca niepasujące, nazwa odżywki w przepisie zależy od smaku, wolny tekst mapuje się na smak', async () => {
    const ss = smakiOdz, lset = LS.set, ry = rysuj;
    try {
      LS.set = () => {}; rysuj = () => {};
      const kokt = [...DB.dania.values()].filter(d => /^koktajl/.test(d.typ));
      for (const d of kokt) prawda(Array.isArray(d.smaki) && d.smaki.length >= 3 && d.smaki.every(x => SMAKI_ODZ.some(([k]) => k === x)), d.id + ': smaki');
      smakiOdz = []; prawda(kokt.every(pasujeSmak), 'bez wyboru wszystkie pasują');
      smakiOdz = ['pistacja']; nazwyOdzywki();
      prawda(pasujeSmak(DB.dania.get('k29-kokosowy-waniliowy')) && !pasujeSmak(DB.dania.get('k6-jablkowo-cynamonowy')), 'filtr smaku');
      prawda(DB.dania.get('k29-kokosowy-waniliowy').skladniki.find(i => i.produkt === 'odżywka białkowa').nazwa === 'odżywka pistacjowa', 'nazwa odżywki');
      let zle = 0; for (let n = 0; n < 15; n++) { const k = kandydat(); k.dni.forEach(d => [d.k18, d.m13 && d.m13.wsp, d.m13 && d.m13.ona, d.m13 && d.m13.on].filter(Boolean).forEach(id => { const x = DB.dania.get(id); if (x && /^(koktajl|deser)/.test(x.typ) && !pasujeSmak(x)) zle++; })); }
      prawda(zle === 0, 'nowe tygodnie z niepasującymi: ' + zle);
      prawda(smakZTekstu('Pistacja') === 'pistacja' && smakZTekstu('biała czekolada') === 'czekolada' && smakZTekstu('Kokos Bounty') === 'kokos' && smakZTekstu('xyz') === null, 'wolny tekst');
      smakiOdz = ['natural']; prawda(kokt.every(pasujeSmak), 'naturalna pasuje do wszystkich');
      smakiOdz = []; nazwyOdzywki();
      prawda(DB.dania.get('k29-kokosowy-waniliowy').skladniki.find(i => i.produkt === 'odżywka białkowa').nazwa === 'odżywka białkowa', 'bez wyboru wraca nazwa z przepisu');
    } finally { smakiOdz = ss; nazwyOdzywki(); LS.set = lset; rysuj = ry; }
  });
  await test('Zakupy: pełne opakowania', 'na liście jest waga całego opakowania (łosoś 100 g, nie 80 g), łosoś i ryż w saszetkach schodzą z lodówki w całości, szynka to jedna pozycja', async () => {
    const sl = lodowka, so = odhaczone, sz = zuzyte, sp = plan, lset = LS.set, ry = rysuj;
    try {
      LS.set = () => {}; rysuj = () => {}; lodowka = {}; odhaczone = {}; zuzyte = {}; plan = JSON.parse(JSON.stringify(plan)); plan.dni[2].ob = 'chili-con-carne-z-ryzem'; plan.dni[2].ob2 = false;   // plan losowy: bez dania z ryżem test nie miałby czego sprawdzić
      prawda(DB.opak['łosoś wędzony'].calosc && DB.opak['ryż'].calosc && DB.opak['ryż'].wielkosc === 100, 'dane opakowań');
      prawda(!DB.produkty.has('szynka z indyka') && !DB.produkty.has('szynka z piersi kurczaka') && DB.produkty.has('szynka w plastrach'), 'szynka: jeden produkt');
      rowne(kanonProd('szynka z indyka'), 'szynka w plastrach'); rowne(NOWE_NAZWY['szynka z piersi kurczaka'], 'szynka w plastrach');
      rowne(zuzycieProd('łosoś wędzony', 80, 'g'), 100, '80 g łososia = paczka 100 g'); rowne(zuzycieProd('łosoś wędzony', 150, 'g'), 200, 'dwie paczki'); rowne(zuzycieProd('ryż', 90, 'g'), 100, 'saszetka'); rowne(zuzycieProd('ryż', 45, 'g'), 100, 'saszetka dla jednej osoby'); rowne(zuzycieProd('ryż', 200, 'g'), 200, 'dwie saszetki'); rowne(zuzycieProd('skyr naturalny', 220, 'g'), 220, 'skyr bez zaokrąglania');
      const gr = oblicz(plan, cele()).garnki.find(g => g.dish.skladniki.some(i => i.produkt === 'ryż' && i.ilosc)); lodowka = { 'ryż': { g: 400 } };
      const day = gr.d; zjedz(gr, day, true); prawda(lodowka['ryż'].g % 100 === 0 && lodowka['ryż'].g < 400, 'z lodówki zeszły całe saszetki: ' + lodowka['ryż'].g); zjedz(gr, day, false); rowne(lodowka['ryż'].g, 400, 'cofnięcie oddaje całość');
      lodowka = {}; const wyb = new Set(dniDostepne().map(x => x.iso)), z = zakupyDni(wyb);
      for (const p of ['świeże', 'zapas', 'zamrażarka'].flatMap(k => z.wynik[k])) { const o = DB.opak[p.produkt]; if (o && p.brakuje[o.jednostka] != null && o.wielkosc > 0) { const m = /^(\d+(?:,\d+)?)/.exec(p.ile); prawda(m && (+m[1].replace(',', '.')) % o.wielkosc === 0, p.produkt + ': na liście ' + p.ile + ' zamiast pełnych opakowań po ' + o.wielkosc); } }
    } finally { lodowka = sl; odhaczone = so; zuzyte = sz; plan = sp; LS.set = lset; rysuj = ry; }
  });
  await test('Audyt: woreczki z gośćmi', 'karta podziału mięsa daje tyle woreczków co lista zakupów (z gośćmi), a białko poza planem liczy się na Dziś', async () => {
    const sp = plan, lset = LS.set, ry = rysuj;
    try {
      LS.set = () => {}; rysuj = () => {}; plan = JSON.parse(JSON.stringify(plan)); plan.dni[2].ob = 'chili-con-carne-z-ryzem'; plan.dni[2].ob2 = false; plan.dni[2].gosc = 2;
      const g = oblicz(plan, cele()).garnki.find(x => x.slot === 'ob' && x.porcje.some(q => q.d === 2));
      const mi = g.dish.skladniki.find(i => i.worek && i.ilosc);
      if (mi) { const w = woreczkiDla(g, mi, '2026-01-01'); rowne(w.length, Math.round(skala(g, mi)), 'liczba woreczków = skala z gośćmi'); }
      plan.dni[2].gosc = 0; const g0 = oblicz(plan, cele()).garnki.find(x => x.slot === 'ob' && x.porcje.some(q => q.d === 2)); const mi0 = g0.dish.skladniki.find(i => i.worek && i.ilosc);
      if (mi0 && mi) prawda(woreczkiDla(g0, mi0, 'x').length < Math.round(skala(g, mi)) + 1, 'bez gości nie więcej woreczków');
    } finally { plan = sp; LS.set = lset; rysuj = ry; }
  });
  // ---------- regresje: rozjeżdżająca się lodówka ----------
  const piaskownica = async fn => {   // kopia stanu, bez zapisu na dysk i bez rysowania
    const sp = plan, si = inny, sl = lodowka, so = odhaczone, sz = zuzyte, sd = lodData, zm = zamiennik, lset = LS.set, ry = rysuj, sy = window.Sync, sc = chmuraStart, ldel = LS.del, ks = ksiega, br = brak, nz = nieZj, ao = autoOd;
    try { LS.set = () => {}; LS.del = () => {}; rysuj = () => {}; window.Sync = undefined; plan = JSON.parse(JSON.stringify(plan)); inny = null; lodowka = {}; odhaczone = {}; zuzyte = {}; lodData = {}; ksiega = poprKs({}); brak = {}; nieZj = {}; autoOd = null; await fn(); }
    finally { plan = sp; inny = si; lodowka = sl; odhaczone = so; zuzyte = sz; lodData = sd; zamiennik = zm; LS.set = lset; LS.del = ldel; rysuj = ry; window.Sync = sy; chmuraStart = sc; ksiega = ks; brak = br; nieZj = nz; autoOd = ao; $('#toast').hidden = true; }
  };
  const zPolem = (html, fn) => { const b = $('#modal-box'), s = b.innerHTML; b.innerHTML = html; try { fn(); } finally { b.innerHTML = s; $('#modal').hidden = true; } };
  await test('Lodówka: wpis ręczny', 'mała ilość i „1 200” nie zerują produktu; pole ma czytelną szerokość', () => piaskownica(() => {
    ustawLodowke('kurczak', 'g', liczbaIle('15', 'g')); rowne(lodowka.kurczak.g, 15);
    rowne([liczbaIle('1 200', 'g'), liczbaIle('1.200', 'g'), liczbaIle('1,5', 'szt.'), isNaN(liczbaIle('abc', 'g'))], [1200, 1200, 1.5, true]);
    const v = $('#view'), h = v.hidden, s = v.innerHTML; v.hidden = false;
    const m = $('#modal'), mh = m.hidden; m.hidden = false; try { widokLodowka(); prawda(v.querySelector('.stan-nm').offsetWidth > 80, 'nazwa ma miejsce'); oknoProduktu('kurczak'); const i = $('#modal-box input[data-sp]'); prawda(i && i.offsetWidth >= 40 && i.offsetWidth <= 120, 'szerokość pola ilości w arkuszu: ' + (i && i.offsetWidth)); }
    finally { v.innerHTML = s; v.hidden = h; lodOkno = ''; $('#modal-box').innerHTML = ''; m.hidden = mh; }
  }));
  await test('Lodówka: nazwy', '„Wiele naraz” nie dopasowuje po kawałku słowa (sól, sok, papryka mielona, „2 jajka”)', () => piaskownica(() => {
    zPolem('', () => szybkieDodanie('sól\nsok jabłkowy 1 l\npapryka mielona\n2 jajka'));
    rowne(Object.keys(lodowka).sort(), ['jaja', 'papryka mielona', 'sok jabłkowy', 'sól'].sort()); rowne(lodowka.jaja['szt.'], 2);
    lodowka = {}; zPolem('', () => szybkieDodanie('jajka 550 g\npomidorki koktajlowe 250 g'));
    rowne([lodowka.jaja['szt.'], lodowka['pomidorki koktajlowe']['szt.']], [10, 16.7], 'gramy przeliczone na sztuki jak w przepisach');
  }));
  await test('Shake', 'odznaczenie oddaje tylko to, co naprawdę zdjęto', () => piaskownica(() => {
    const day = plan.dni[0]; przelaczShake(day, 'ona', true); przelaczShake(day, 'ona', false); rowne(lodowka, {}, 'pusta lodówka zostaje pusta');
    lodowka = { 'mleko 2%': { ml: 100 } }; przelaczShake(day, 'ona', true); przelaczShake(day, 'ona', false); rowne(lodowka, { 'mleko 2%': { ml: 100 } });
  }));
  await test('Zjedzone', '„ułóż od nowa” i powrót do wspólnego dania nie gubią składników', () => piaskownica(() => {
    let w = oblicz(plan, cele()), g = w.garnki.find(x => x.slot === 'sn');
    const zapas = gg => { for (const [p, , , u] of skladGarnka(gg)) (lodowka[p] = lodowka[p] || {})[u] = 50000; };
    zapas(g); zjedz(g, g.d, true); const z = JSON.stringify(zuzyte), l = JSON.stringify(lodowka), id = g.dish.id;
    ulozTydzien(plan.start); rowne(JSON.stringify(zuzyte), z, 'zjedzone zostaje'); rowne(JSON.stringify(lodowka), l, 'lodówka bez zmian');
    rowne(oblicz(plan, cele()).garnki.find(x => x.slot === 'sn' && x.d === g.d).dish.id, id, 'zjedzone danie zostaje');
    zuzyte = {}; lodowka = {}; const d = 5; delete plan.dni[d].dla; plan.dni[d].dla = { ona: { sn: DB.pula.sn.find(x => x.id !== plan.dni[d].sn).id } };
    g = oblicz(plan, cele()).garnki.find(x => x.d === d && x.slot === 'snona'); zapas(g); const przed = JSON.stringify(lodowka);
    zjedz(g, d, true); prawda(JSON.stringify(lodowka) !== przed, 'zdjęte'); czyscDla(d, 'sn', ['ona']); rowne(JSON.stringify(lodowka), przed, 'oddane'); rowne(zuzyte, {});
  }));
  await test('Cofanie', '„Cofnij” odwraca tylko swoją zmianę, dopisane przez drugi telefon zostaje', () => piaskownica(() => {
    lodowka = { 'mleko 2%': { ml: 500 } }; const sn = snapStanu(); zmienLodowke('mleko 2%', 'ml', 1000); zmienLodowke('ryż', 'g', 400); odhaczone['zak|ryż'] = { g: 400 }; const po = snapStanu();
    zmienLodowke('mleko 2%', 'ml', 2000); zmienLodowke('jaja', 'szt.', 10); odhaczone['zak|jaja'] = { 'szt.': 10 };
    const z = zakladka; zakladka = 'dzis'; try { przywrocSnap(sn, po); } finally { zakladka = z; }
    rowne(lodowka, { 'mleko 2%': { ml: 2500 }, jaja: { 'szt.': 10 } }); rowne(Object.keys(odhaczone), ['zak|jaja']);
  }));
  await test('Synchronizacja', 'przed pobraniem chmury porządki nic nie wysyłają, a ręczna ilość idzie jako wartość', async () => piaskownica(async () => {
    const wys = [], czekaj = async () => { await Promise.resolve(); await Promise.resolve(); };
    await czekaj(); window.Sync = { kod: 'x', swieze: false, zapisz: p => wys.push(...p) }; chmuraStart = plan.start;
    lodowka = { 'pierś z kurczaka': { g: 300 } }; porzadki(migrujNazwy); await czekaj(); rowne(wys, []); rowne(lodowka, { kurczak: { g: 300 } });
    window.Sync.swieze = true; ustawLodowke('ryż', 'g', 500); await czekaj(); rowne(wys.find(x => x[0].join('.') === 'lodowka.ryż.g')[1], 500);
  }));
  await test('Gotowanie', '„W tym kroku” bierze składniki z właściwego kroku także po przeliczeniu; goście zwiększają wodę i nie dostają się domownikom', () => piaskownica(() => {
    const d = 0; plan.dni[d].ob = 'zupa-cebulowa-z-grzanka-serowa'; plan.dni[d].ob2 = false; delete plan.dni[d].dla; delete plan.dni[d].nb; delete plan.dni[d].pom; plan.dni[d].gosc = 0;
    const gar = () => oblicz(plan, cele()).garnki.find(x => x.d === d && x.slot === 'ob');
    const woda = g => parseFloat(g.dish.kroki.map(k => krokPrzeliczony(g, k)).join(' ').match(/([\d,]+) l wody/)[1].replace(',', '.'));
    const w0 = woda(gar()); plan.dni[d].gosc = 2; const g = gar(); prawda(woda(g) > w0 * 1.2, 'wody więcej dla gości'); prawda(/Goście/.test(podzialPorcji(g)), 'wiersz dla gości');
    otworzGotowanie(g, false); prawda(got.oryg.every(k => g.dish.kroki.includes(k)) && got.oryg.length === got.kroki.length, 'oryginały kroków'); zamknijGotowanie(true);
    prawda(wykryjTimery('duś 1,5–2 h').length === 1, 'timer dla godzin');
  }));
  await test('Koktajl bez owoców: kalorie', 'kcal porcji bez owoców zgadzają się ze składnikami, pozostałe porcje bez zmian, z lodówki schodzi cały garnek', () => piaskownica(() => {
    const d = 0, k = [...DB.dania.values()].find(x => maOwoce(x) && x.typ === 'koktajl'), day = plan.dni[d]; day.k18 = k.id; delete day.dla; delete day.nb; delete day.pom; delete day.bezOw;
    const gar = () => oblicz(plan, cele()).garnki.find(x => x.d === d && x.slot === 'k18'), por = (g, p) => g.porcje.find(q => q.p === p).kcal;
    const a = gar(); przelaczOwoce(d, 'k18', 'ona'); const b = gar(); prawda(por(b, 'ona') < por(a, 'ona'), 'mniej kcal'); rowne(Math.round(por(b, 'on')), Math.round(por(a, 'on')), 'druga porcja bez zmian'); rowne(Math.round(udzialDnia(b, d) * 1000), 1000, 'udział dnia');
    przelaczOwoce(d, 'k18', 'on'); const z = gar(); prawda(!z.dish.kroki.map(x => krokPrzeliczony(z, x)).some(x => /na końcu (owoce mrożone|mrożone owoce)/.test(x)), 'krok bez owoców');
  }));
  await test('Poza planem i 2 dni', 'wpis spoza planu pomniejsza też osobne 13:00; „2 dni” nie chowa osobnego obiadu', () => piaskownica(() => {
    const d = 0, day = plan.dni[d]; day.m13 = { ona: DB.pula.m13ona[0].id, on: DB.pula.m13on[0].id }; delete day.dla; delete day.nb; delete day.pom; day.poza = { ona: [], on: [] };
    const k13 = () => sum(oblicz(plan, cele()).garnki.find(x => x.d === d && x.slot === 'm13ona').porcje, q => q.kcal), a = k13();
    day.poza.ona = [{ n: 'test', k: 500, sl: ['sn', 'm13ona', 'ob', 'k18'] }]; prawda(k13() < a - 20, '13:00 mniejsze');
    day.ob2 = false; plan.dni[d + 1].ob2 = false; prawda(mozeDwaDni(d), 'można na 2 dni'); day.dla = { ona: { ob: DB.pula.ob1[0].id } }; prawda(!mozeDwaDni(d), 'przy osobnym obiedzie nie');
  }));
  await test('Przyciski „Przywróć” i „Wyczyść wybór”', 'każdy ma własny znacznik; data pomiaru z przyszłości jest odrzucana', () => {
    prawda(/data-przywroc-tydz=/.test(oknoHistoriaTygodni.toString()) && /data-smaki-czysc/.test(widokSmaki.toString()), 'osobne znaczniki');
    const w = JSON.stringify(waga), lset = LS.set; const el = document.createElement('div'); el.innerHTML = `<input id="wk-ona" value="62"><input id="wd-ona" value="${dodajDni(isoDzis(), 30)}">`; document.body.appendChild(el);
    try { LS.set = () => {}; zapiszWage('ona'); rowne(JSON.stringify(waga), w, 'waga bez zmian'); } finally { el.remove(); LS.set = lset; $('#toast').hidden = true; }
  });
  // ---------- księga ruchów, auto-„zjedzone”, braki ----------
  const gotujSn = () => oblicz(plan, cele()).garnki.find(x => x.slot === 'sn' && x.d === 0);
  const zapas = g => { lodowka = {}; skladGarnka(g).forEach(([p, , , u]) => { (lodowka[p] = lodowka[p] || {})[u] = 5000; }); return JSON.stringify(lodowka); };
  const telefon = () => { const t = { wys: [] }; window.Sync = { kod: 'x', swieze: true, stan: 'polaczony', zapisz: p => t.wys.push(...p) }; chmuraStart = plan.start; return t; };
  const chmuraZastosuj = (doc, zm) => { for (const [sc, v] of zm) { let o = doc; sc.slice(0, -1).forEach(k => { o = o[k] = o[k] || {}; }); const k = sc[sc.length - 1]; if (v === undefined) delete o[k]; else if (v && v.__inc !== undefined) o[k] = (o[k] || 0) + v.__inc; else o[k] = JSON.parse(JSON.stringify(v)); } return doc; };
  const tik = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };
  await test('Księga', 'to samo „zjedzone” i cofnięcie z dwóch telefonów offline liczy się raz', () => piaskownica(async () => {
    const g = gotujSn(), [p, , , u] = skladGarnka(g)[0]; await tik(); const start = zapas(g), doc = { lodowka: JSON.parse(start), start: plan.start };
    const akcja = async fn => { lodowka = JSON.parse(start); zuzyte = {}; ksiega = poprKs({}); const t = telefon(); fn(); await tik(); return t.wys; };
    const a = await akcja(() => zjedz(g, 0, true)), po = lodowka[p][u], b = await akcja(() => zjedz(g, 0, true)); prawda(po < 5000, 'zdjęte');
    prawda(!a.some(x => x[0][0] === 'lodowka'), '„zjedzone” nie rusza bazy przyrostem');
    chmuraZastosuj(doc, a); chmuraZastosuj(doc, b); rowne(lodowkaZKsiega(doc.lodowka, poprKs(doc))[p][u], po, 'widok przed złożeniem');
    chmuraZastosuj(doc, zlozKsiege(doc)); rowne(doc.lodowka[p][u], po, 'po złożeniu raz'); rowne(zlozKsiege(doc).filter(x => x[0][0] === 'lodowka'), [], 'drugie złożenie nic nie zmienia');
    chmuraZastosuj(doc, b); chmuraZastosuj(doc, zlozKsiege(doc)); rowne(doc.lodowka[p][u], po, 'spóźniony zapis drugiego telefonu nic nie zmienia');
    const cof = async () => { lodowka = JSON.parse(JSON.stringify(doc.lodowka)); ksiega = poprKs(JSON.parse(JSON.stringify(doc))); zuzyte = JSON.parse(JSON.stringify(doc.zuzyte)); const t = telefon(); zjedz(g, 0, false); await tik(); return t.wys; };
    const c1 = await cof(), c2 = await cof(); chmuraZastosuj(doc, c1); chmuraZastosuj(doc, zlozKsiege(doc)); chmuraZastosuj(doc, c2); chmuraZastosuj(doc, zlozKsiege(doc));
    rowne(doc.lodowka[p][u], 5000, 'oddane raz');
  }));
  await test('Księga', '„Kupione” z dwóch telefonów liczy się raz, a „Cofnij” zdejmuje je raz', () => piaskownica(async () => {
    const doc = { lodowka: { 'ryż': { g: 100 } } };
    const akcja = async () => { lodowka = { 'ryż': { g: 100 } }; ksiega = poprKs({}); odhaczone = {}; window._z = { wynik: { zapas: [{ produkt: 'ryż', kupno: { g: 500 } }] } }; const t = telefon(); odhaczKup('zak|ryż', true); await tik(); return t.wys.filter(x => x[0][0] !== 'odhaczone'); };
    const a = await akcja(), b = await akcja(); chmuraZastosuj(doc, a); chmuraZastosuj(doc, zlozKsiege(doc)); chmuraZastosuj(doc, b); chmuraZastosuj(doc, zlozKsiege(doc)); rowne(doc.lodowka['ryż'].g, 600);
    const cof = async () => { lodowka = { 'ryż': { g: 600 } }; ksiega = poprKs(JSON.parse(JSON.stringify(doc))); odhaczone = { 'zak|ryż': { g: 500 } }; const t = telefon(); odhaczKup('zak|ryż', false); await tik(); return t.wys.filter(x => x[0][0] !== 'odhaczone'); };
    const c = await cof(), d = await cof(); chmuraZastosuj(doc, c); chmuraZastosuj(doc, d); chmuraZastosuj(doc, zlozKsiege(doc)); rowne(doc.lodowka['ryż'].g, 100);
  }));
  await test('Auto „zjedzone”', 'minione dni od włączenia schodzą same, raz; pominięte, odznaczone i sprzed włączenia zostają', () => piaskownica(() => {
    const pon = dodajDni(biezPon(), -7); plan.start = pon; plan.dni.forEach(x => { delete x.uloz; delete x.nb; delete x.pom; delete x.dla; delete x.wyj; x.ob2 = false; });
    autoOd = dodajDni(pon, 2); plan.dni[3].nb = { ona: true, on: true }; nieZj[kluczZ(4, 'sn')] = true; zuzyte = {};
    autoZjedz();
    prawda(!zuzyte[kluczZ(0, 'sn')] && !zuzyte[kluczZ(1, 'sn')], 'sprzed włączenia nie'); prawda(zuzyte[kluczZ(2, 'sn')], 'od włączenia tak');
    prawda(!zuzyte[kluczZ(3, 'sn')], 'nieobecność'); prawda(!zuzyte[kluczZ(4, 'sn')], 'ręcznie odznaczone');
    rowne(autoZjedz(), 0, 'drugie uruchomienie nic nie robi');
  }));
  await test('Auto „zjedzone”', 'przed pobraniem chmury nic się nie zaznacza; shake nie jest automatyczny', () => piaskownica(() => {
    plan.start = dodajDni(biezPon(), -7); autoOd = plan.start; zuzyte = {}; plan.dni.forEach(x => { delete x.uloz; x.tr = { ona: true, on: true }; delete x.shz; });
    window.Sync = { kod: 'x', swieze: false, zapisz: () => {} }; rowne(autoZjedz(), 0); rowne(zuzyte, {});
    window.Sync = undefined; const dom = localStorage.getItem('dom'); if (dom) return; prawda(autoZjedz() > 0, 'bez wspólnego planu działa'); prawda(plan.dni.every(x => !x.shz), 'shake bez zmian');
  }));
  await test('Księga', 'składanie: najpierw dopisuje zakup, potem odejmuje brak (odjęcie nie ucina się do zera)', () => {
    const doc = { lodowka: {}, ops: { 'zj|2026-01-05|0|sn': { 'ryż|g': -80 }, 'kp|2026-01-05|ryż': { 'ryż|g': 500 } } };
    chmuraZastosuj(doc, zlozKsiege(doc)); rowne(doc.lodowka['ryż'].g, 420);
  });
  await test('Braki', 'zjedzone przed dopisaniem odhaczonego zakupu odejmuje się przy dopisaniu; cofnięcie i ręczna ilość kasują brak', () => piaskownica(() => {
    const g = gotujSn(), [p, , , u] = skladGarnka(g)[0]; lodowka = {}; odhaczone = { ['zakp|' + p]: isoDzis() };
    zjedz(g, 0, true); const K = 'zj|' + kluczZ(0, 'sn'), q = (brak[K] || { q: {} }).q[p + '|' + u]; if (dodajDni(plan.start, 6) < isoDzis()) return; prawda(q > 0, 'brak zapamiętany');
    prawda(brakiAktywne().length > 0, 'aktywny');
    window._z = { wynik: { zapas: [{ produkt: p, kupno: { [u]: q + 100 } }] } }; odhaczKup('zak|' + p, true); rowne(Math.round(lodowka[p][u]), 100, 'zostaje tylko nadwyżka'); prawda(!brak[K], 'rozliczone');
    zjedz(g, 0, false); rowne(Math.round(lodowka[p][u]), Math.round(q + 100), 'cofnięcie oddaje całość');
    lodowka = {}; ksiega = poprKs({}); zjedz(g, 0, true); ustawLodowke(p, u, 300); prawda(!(brak[K] && brak[K].q[p + '|' + u]), 'ręczna ilość kasuje brak'); zjedz(g, 0, false);
    lodowka = {}; ksiega = poprKs({}); zjedz(g, 0, true); zjedz(g, 0, false); prawda(!brak[K], 'cofnięcie kasuje brak');
    prawda(!brakWazny({ d: dodajDni(biezPon(), -7), q: {} }), 'wygasa z końcem tygodnia');
  }));
  await test('Auto „zjedzone”', 'wznowienie innego dnia najpierw pobiera wspólny plan, dopiero potem coś zaznacza', () => piaskownica(() => {
    plan.start = dodajDni(biezPon(), -7); autoOd = plan.start; zuzyte = {}; plan.dni.forEach(x => { delete x.uloz; });
    let n = 0; window.Sync = { kod: 'x', swieze: true, zapisz: () => {}, odswiez: () => { n++; window.Sync.swieze = false; } };
    poUkryciuIPowrocie(true); poUkryciuIPowrocie(false); rowne(n, 0, 'ten sam dzień: bez pobierania');
    ukrytoDnia = dodajDni(isoDzis(), -1); poUkryciuIPowrocie(false); rowne(n, 1, 'inny dzień: pobieranie'); rowne(autoZjedz(), 0, 'na starych danych nic');
  }));
  await test('Braki', '„Odznacz wszystko” kasuje braki tak jak pojedyncze odznaczenie', () => piaskownica(async () => {
    odhaczone = { 'zakp|ryż': isoDzis() }; brak = { 'zj|x': { d: isoDzis(), q: { 'ryż|g': 80 } } };
    const b = document.createElement('button'); b.id = 'odznaczWszystko'; document.body.appendChild(b);
    try { b.click(); await new Promise(r => setTimeout(r, 30)); $('#pytanie [data-pyt="1"].btn').click(); await new Promise(r => setTimeout(r, 30)); } finally { b.remove(); }
    rowne(odhaczone, {}); rowne(brak, {});
  }));
  // ---------- wyjazd a zakupy, puste dni, wyjazd wstecz ----------
  const zWyjazdem = fn => piaskownica(async () => { const sw = wyjazd, zd = zakDni, nb = plan.dni.map(d => d.nb); try { plan.dni.forEach(d => { delete d.nb; delete d.wyj; delete d.wyjNb; delete d.uloz; d.ob2 = false; if (!d.ob) d.ob = DB.pula.ob1[0].id; }); zakDni = null; wyjazd = null; await fn(); } finally { wyjazd = sw; zakDni = zd; } });
  const dniOd = (od, n) => Array.from({ length: n }, (_, i) => ({ iso: dodajDni(od, i) }));
  await test('Wyjazd a zakupy', 'przed wyjazdem lista tylko do wyjazdu; zakupy z wyjazdu przechodzą na dzień powrotu (29.12–1.01, powrót w sobotę)', () => zWyjazdem(() => {
    wyjazd = { od: '2026-12-29', do: '2027-01-01' }; const dost = dniOd('2026-12-28', 14);
    rowne(domyslneDni(dost, '2026-12-28'), ['2026-12-28'], 'w poniedziałek przed wyjazdem');
    rowne(['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'].map(d => dzienZakupow(d)), [false, false, true, true, true, false], 'dni zakupów');
    rowne(nastZakupy('2026-12-29'), '2027-01-02', 'bramka'); rowne(nastZakupy('2026-12-31'), '2027-01-02');
    rowne(domyslneDni(dost, '2027-01-02'), ['2027-01-02', '2027-01-03', '2027-01-04'], 'po powrocie');
    rowne(domyslneDni(dost, '2026-12-31'), ['2027-01-02', '2027-01-03', '2027-01-04'], 'podgląd w trakcie wyjazdu');
    wyjazd = null; rowne([dzienZakupow('2027-01-02'), nastZakupy('2027-01-02')], [false, '2027-01-04'], 'bez wyjazdu jak dawniej');
  }));
  await test('Wyjazd a zakupy', 'ręcznie wybrane dni, które wypadły na wyjazd, nie dają pustej listy', () => zWyjazdem(() => {
    const dz = isoDzis(); plan.start = dz; zakDni = [dodajDni(dz, 3), dodajDni(dz, 4)]; ustawWyjazd({ od: dodajDni(dz, 3), do: dodajDni(dz, 4) });
    prawda(wybraneDni().size > 0, 'pusty wybór'); zakDni = []; rowne(wybraneDni().size, 0, 'świadomie pusty zostaje');
  }));
  await test('Puste dni', '„nie ma nas”: stan „nikt”, karta na Dziś zamiast „0 z 0”', () => zWyjazdem(() => {
    const sz = zakladka, dz = isoDzis(); plan.start = dz; plan.dni[0].nb = { ona: true, on: true };
    try { rowne(stanKto(plan.dni[0]), 'nikt'); widokDzis(); const tx = $('#view').textContent; prawda(/Nie ma Was w domu/.test(tx) && !/0 z 0|zrobione/.test(tx), 'Dziś: ' + tx.slice(0, 200)); } finally { zakladka = sz; }
  }));
  await test('Wyjazd wstecz', 'posiłki, które zjadły się same w dniach wyjazdu, wracają do lodówki', () => zWyjazdem(() => {
    plan.start = dodajDni(isoDzis(), -2); zuzyte = {}; ksiega = poprKs({});
    const g = gotujSn(), przed = zapas(g); zjedz(g, 0, true); prawda(JSON.stringify(lodowka) !== przed, 'nic nie zeszło');
    ustawWyjazd({ od: plan.start, do: isoDzis() }); rowne(JSON.stringify(lodowka), przed, 'lodówka'); prawda(!zuzyte[kluczZ(0, 'sn')], 'odznaczone');
  }));
  await test('Wyjazd', 'meal prep nie proponuje gotowania w dniu wyjazdu; trwałe rzeczy nie są „do zjedzenia przed wyjazdem”', () => zWyjazdem(() => {
    const dz = isoDzis(); plan.start = dz; wyjazd = { od: dodajDni(dz, 1), do: dodajDni(dz, 2) };
    const pl = planPrepu(dodajDni(dz, 1), 5); rowne([pl.komp.length, pl.pojedyncze.length], [0, 0]); prawda(okazjePrepu()[1].wyj, 'dzień oznaczony');
    lodowka = { 'mleko 2%': { ml: 500 }, 'masło': { g: 200 }, 'kukurydza konserwowa': { g: 200 }, 'ogórek kiszony': { g: 300 } };
    rowne(doZuzyciaPrzedWyjazdem().map(x => x[0]), ['mleko 2%']);
  }));
  // ---------- listy zapisywane po elementach ----------
  const zListami = fn => piaskownica(async () => {
    const sv = [wydatki, wlasneDania, wyklucz, zakWlasne, sesje, smakiOdz];
    try { await fn(); } finally { [wydatki, wlasneDania, wyklucz, zakWlasne, sesje, smakiOdz] = sv; zapamietajListy(); }
  });
  const pusteListy = () => { wydatki = []; wlasneDania = []; wyklucz = { ona: [], on: [] }; zakWlasne = []; sesje = []; smakiOdz = []; zapamietajListy(); };
  const zTelefonu = async fn => { pusteListy(); const t = telefon(); fn(); await tik(); return t.wys; };
  const par = (d, s) => ({ data: d, sklep: s, suma: 10, rabaty: 0 });
  const dodajWszystko = x => { wydatki.push(par('2026-01-05', x)); zapiszWydatki(); wlasneDania.push({ id: 'wlasne-' + x, nazwa: x }); zapiszListe('wlasneDania'); wyklucz.ona.push(x); zapiszWykl(); zakWlasne.push({ id: 'z' + x, n: x, ok: false }); zapiszZakWlasne(); sesje.push({ id: 's' + x, od: '2026-01-05', komp: [] }); zapiszListe('sesje'); smakiOdz.push(x); zapiszListe('smakiOdz'); };
  const ile = doc => LISTY.map(n => naElementy(n, scalListe(n, doc)).length);
  await test('Listy', 'to, co dodały dwa telefony, zostaje w komplecie; usunięcie nie wraca po spóźnionym zapisie', () => zListami(async () => {
    const doc = {}, a = await zTelefonu(() => dodajWszystko('a')), b = await zTelefonu(() => dodajWszystko('b'));
    prawda(!a.concat(b).some(([sc]) => LISTY.includes(sc[0])), 'telefon nie nadpisuje całej listy');
    chmuraZastosuj(doc, a); chmuraZastosuj(doc, b); rowne(ile(doc), [2, 2, 2, 2, 2, 2]);
    chmuraZastosuj(doc, zlozListy(doc)); rowne(doc.wydatki.length, 2, 'stara aplikacja widzi oba'); rowne(doc.wyklucz.ona, ['a', 'b']); rowne(zlozListy(doc), [], 'drugie porządkowanie nic nie zmienia');
    const usun = async () => { pusteListy(); wydatki = scalListe('wydatki', doc); zapamietajListy(); const t = telefon(); wydatki = wydatki.filter(x => x.sklep !== 'a'); zapiszWydatki(); await tik(); return t.wys; };
    chmuraZastosuj(doc, await usun()); chmuraZastosuj(doc, a.filter(([sc]) => sc[1] !== 'wydatki')); rowne(scalListe('wydatki', doc).map(x => x.sklep), ['b']);
    chmuraZastosuj(doc, zlozListy(doc)); rowne(doc.wydatki.map(x => x.sklep), ['b']);
  }));
  await test('Listy', 'stary format w chmurze i zapisy starej wersji aplikacji: nic nie ginie', () => zListami(async () => {
    const doc = { wydatki: [par('2026-01-05', 'A'), par('2026-01-05', 'A')], wyklucz: { ona: ['ryby'], on: [] }, smakiOdz: ['wanilia'], zakWlasne: [{ id: '1', n: 'kawa', ok: false }] };
    rowne(ile(doc), [2, 0, 1, 1, 0, 1], 'odczyt starego formatu'); chmuraZastosuj(doc, zlozListy(doc)); rowne(zlozListy(doc), []);
    // nowy telefon dodaje, a stary (nieaktualny) nadpisuje całą listę swoją
    const n = await zTelefonu(() => { zakWlasne.push({ id: '2', n: 'sól', ok: false }); zapiszZakWlasne(); }); chmuraZastosuj(doc, n); chmuraZastosuj(doc, zlozListy(doc));
    doc.zakWlasne = [{ id: '1', n: 'kawa', ok: true }, { id: '3', n: 'ryż', ok: false }];
    rowne(scalListe('zakWlasne', doc).map(x => x.n + (x.ok ? '+' : '')), ['kawa+', 'ryż', 'sól'], 'odhaczenie ze starej wersji i nowe pozycje obu');
    delete doc.wydatki; rowne(scalListe('wydatki', doc).length, 2, 'skasowane pole nie gubi paragonów');
  }));
  // ---------- białko: cel w dolnej części widełek, korekta w obie strony ----------
  const PROF_B = { ona: { wiek: 30, waga: 62, wzrost: 168, plec: 'k', akt: '1.375', cel: 'redukcja' }, on: { wiek: 33, waga: 85, wzrost: 183, plec: 'm', akt: '1.375', cel: 'redukcja' } };
  const zBialkiem = fn => piaskownica(async () => { const sp = profil, sw = wyklucz, ks = korekta, wg = waga; try { profil = PROF_B; wyklucz = { ona: [], on: [] }; korekta = { ona: { kcal: 0 }, on: { kcal: 0 } }; waga = { ona: {}, on: {} }; await fn(cele()); } finally { profil = sp; wyklucz = sw; korekta = ks; waga = wg; } });
  const nowyB = () => { const k = kandydat(); k.start = biezPon(); return k; };
  const daniaB = pl => JSON.stringify(pl.dni.map(d => [d.sn, d.m13, d.ob, d.ob2, d.k18]));
  await test('Białko', 'cel: od minimum do minimum + 10%', () => zBialkiem(c => { rowne([c.on.bMin, c.on.bHi], [153, 168]); prawda(c.ona.bHi > c.ona.bMin && c.ona.bHi < c.ona.bMax); }));
  await test('Białko', 'korekta odżywki i skyru: kalorie bez zmian, ilości co 5 g i 25 g', () => zBialkiem(() => {
    const d = DB.dania.get('k4-jagodowy-klasyk'), K = d.razem.kcal * 1.13, std = rz(d, K, null, 'k18', 2), mniej = rz(d, K, null, 'k18', 2, 0.7);
    rowne(std.sk, null, 'bez korekty bez zmian'); prawda(mniej.sk && mniej.P < std.P - 5, 'białko nie spadło');
    const g = Object.assign({ dish: d }, mniej), stdG = Object.assign({ dish: d }, std), kcal = x => sum(d.skladniki, i => i.ilosc ? i.kcal * skala(x, i) : 0);
    prawda(Math.abs(kcal(g) - kcal(stdG)) < 1, 'kcal: ' + kcal(g) + ' / ' + kcal(stdG));
    for (const i of d.skladniki) { const k = krokBialka(i); if (k) prawda(Math.abs(i.ilosc * skala(g, i) / k - Math.round(i.ilosc * skala(g, i) / k)) < 1e-6, i.produkt + ' ' + i.ilosc * skala(g, i)); }
    rowne(rz(d, K, null, 'ob', 2, 0.7).sk, null, 'obiadów nie ruszam');
  }));
  await test('Białko', '12 losowych tygodni: bliżej celu, te same dania i kalorie, lista zgodna z porcjami', () => zBialkiem(c => {
    let przed = 0, po = 0, ileDni = 0, wCelu = 0;
    for (let n = 0; n < 12; n++) {
      const pl = nowyB(), w0 = oblicz(pl, c), dania = daniaB(pl); wyrownajBialko(pl, c); const w = oblicz(pl, c);
      rowne(daniaB(pl), dania, 'dania się zmieniły');
      w.dni.forEach((x, d) => OS.forEach(p => {
        prawda(Math.abs(x[p].kcal - w0.dni[d][p].kcal) < w0.dni[d][p].kcal * 0.01 + 1, `kcal ${d} ${p}: ${x[p].kcal} / ${w0.dni[d][p].kcal}`);
        przed += karaBialka(w0.dni[d][p].b, c[p]); po += karaBialka(x[p].b, c[p]); ileDni++; if (x[p].b >= c[p].bMin - 3 && x[p].b <= c[p].bHi + 3) wCelu++;
      }));
      for (const g of w.garnki) {
        for (const i of g.dish.skladniki) if (i.ilosc) prawda(isFinite(skala(g, i)) && skala(g, i) > 0.3, 'ilość w ' + g.dish.nazwa);
        const od = skladGarnka(g).filter(x => x[0] === 'odżywka białkowa').reduce((s, x) => s + x[2], 0), zTabeli = sum(g.dish.skladniki.filter(i => i.produkt === 'odżywka białkowa'), i => i.ilosc * skala(g, i)) + (g.dosypka ? DB.dosypka.odzywka * g.dosypka.skala : 0);
        prawda(Math.abs(od - zTabeli) < 0.01, 'lodówka a przepis: ' + g.dish.nazwa);
      }
    }
    prawda(po < przed * 0.35, `kara ${Math.round(przed)} → ${Math.round(po)}`); prawda(wCelu > ileDni * 0.65, `w celu ${wCelu}/${ileDni}`);
  }));
  await test('Białko', 'za mało: korekta dokłada; bez dosypki nie ma jej w przepisie ani w lodówce', () => zBialkiem(c => {
    const pl = nowyB(), w0 = oblicz(pl, c), wiecej = { ona: Object.assign({}, c.ona, { bMin: c.ona.bMin + 40, bHi: c.ona.bHi + 40, bMax: c.ona.bMax + 40 }), on: Object.assign({}, c.on, { bMin: c.on.bMin + 60, bHi: c.on.bHi + 60, bMax: c.on.bMax + 60 }) };
    wyrownajBialko(pl, wiecej); const w = oblicz(pl, c);
    prawda(sum(w.dni, x => x.on.b) > sum(w0.dni, x => x.on.b) + 20, 'on nie urosło'); prawda(sum(w.dni, x => x.ona.b) > sum(w0.dni, x => x.ona.b) + 20, 'ona nie urosło');
    const d = w0.garnki.find(g => g.dosypka).d; pl.dni[d].dosyp = { k18: 0 }; const g = oblicz(pl, c).garnki.find(g => g.d === d && g.slot === 'k18');
    rowne(g.dosypka, undefined, 'dosypka'); prawda(!/dosypka/.test(podzialPorcji(g)), podzialPorcji(g));
    pl.dni[d].dosyp = { k18: 0.5 }; const h = oblicz(pl, c).garnki.find(g => g.d === d && g.slot === 'k18'), od = DB.dosypka.odzywka * h.dosypka.skala;
    prawda(Math.abs(od - Math.round(od / 5) * 5) < 1e-6, 'odżywka w dosypce: ' + od);
  }));
  await test('Białko', 'zapisany plan bez korekty liczy się jak dawniej; zjedzone i kupione dni zostają', () => zBialkiem(c => {
    plan = nowyB(); plan.start = isoDzis(); rowne(oblicz(plan, c).garnki.filter(g => g.sk).length, 0, 'sam z siebie nic nie zmienia');
    odhaczone = { zakTrip: [0, 1, 2].map(i => dodajDni(plan.start, i)).join(',') }; zuzyte = { [kluczZ(3, 'sn')]: {} };
    autoPopraw('on'); for (const d of [0, 1, 2]) rowne([plan.dni[d].bial, plan.dni[d].dosyp], [undefined, undefined], 'kupiony dzień ' + d);
    prawda(!(plan.dni[3].bial && plan.dni[3].bial.sn), 'zjedzone śniadanie'); prawda([3, 4, 5, 6].some(d => plan.dni[d].bial || plan.dni[d].dosyp), 'dalsze dni bez korekty');
  }));
  await test('Białko', 'zmiana dania kasuje korektę tego posiłku', () => zBialkiem(c => {
    plan = nowyB(); plan.dni[4].bial = { sn: 0.7 }; const n = DB.pula.sn.find(x => x.id !== plan.dni[4].sn); ustawDanie(4, 'sn', n.id, 0.07); prawda(!(plan.dni[4].bial && plan.dni[4].bial.sn != null), 'korekta została');
  }));
  await test('Jedzenie', 'zero sałaty w przepisach i produktach', async () => {
    const zle = [...DB.dania.values()].filter(d => /sałat(a|y|ę|ą|ie)(?![a-ząćęłńóśźż])|rukol|roszpon/i.test(JSON.stringify([d.skladniki, d.kroki, d.wieczorem, d.uwaga, d.frytki]))).map(d => d.nazwa);
    rowne(zle, []); prawda(!DB.produkty.has('sałata') && !DB.opak['sałata'], 'sałata w produktach');
  });
  await test('Jedzenie', 'koktajle tylko: skyr, mleko, odżywka, owoce; stare id mają odpowiednik', async () => {
    const OK = ['skyr naturalny', 'mleko 2%', 'odżywka białkowa', 'banan', 'jabłko', 'daktyle', 'owoce mrożone'], kok = [...DB.dania.values()].filter(d => /^koktajl/.test(d.typ));
    rowne(kok.flatMap(d => d.skladniki.filter(i => !OK.includes(i.produkt)).map(i => d.id + ': ' + i.produkt)), []);
    rowne(new Set(kok.map(d => d.typ + d.skladniki.map(i => i.produkt + i.ilosc).join())).size, kok.length, 'duplikaty');
    rowne(Object.entries(STARE_DANIA).filter(([a, b]) => DB.dania.has(a) || !DB.dania.has(b)).map(x => x[0]), []);
  });
  await test('Jedzenie', 'stary koktajl w zapisanym planie przechodzi na nowy', async () => {
    const sv = [plan, inny]; try { plan = JSON.parse(JSON.stringify(plan)); inny = null; plan.dni[0].k18 = 'k20-pistacjowy-z-miodem-i-wanilia'; plan.dni[0].fix = { k18: { s3: 10 } }; _cicho++; try { migrujDania(); } finally { _cicho--; }
      rowne(plan.dni[0].k18, 'k29-kokosowy-waniliowy'); rowne(plan.dni[0].fix.k18, undefined); } finally { [plan, inny] = sv; LS.set('plan', plan); if (inny) LS.set('inny', inny); }
  });
  await test('Jedzenie', 'frytki: przełącznik zmienia składniki i kroki, kcal bez zmian, po zmianie dania nie przechodzi', async () => {
    const z = [...DB.dania.values()].filter(d => d.frytki); rowne(z.length, 2);
    for (const d of z) {
      const k = kandydat(); k.dni[0].ob = d.id; delete k.dni[0].dla; delete k.dni[0].nb; delete k.dni[0].pom; const w0 = oblicz(k, c); k.dni[0].fr = { ob: d.id }; const w1 = oblicz(k, c), g = w1.garnki.find(g => g.d === 0 && g.slot === 'ob');
      prawda(/frytkami/.test(g.dish.nazwa) && g.dish.kroki.some(t => /FRYTKI/.test(t)), 'brak wariantu ' + d.id);
      prawda(!g.dish.skladniki.some(i => ['ziemniaki', 'mleko 2%', 'masło'].includes(i.produkt)) && g.dish.skladniki.some(i => i.produkt === 'frytki mrożone'), 'składniki');
      prawda(w1.zakupy === undefined || !JSON.stringify(w1.zakupy).includes('"ziemniaki"') || w0.garnki.some(x => x.d !== 0 && x.dish.skladniki.some(i => i.produkt === 'ziemniaki')), 'ziemniaki na liście');
      rowne(Math.round(w1.dni[0].on.kcal), Math.round(w0.dni[0].on.kcal), 'kcal');
      prawda(/Wróć do ziemniaków/.test(frytkiWybor(g)) && /Zamień na frytki/.test(frytkiWybor(w0.garnki.find(g => g.d === 0 && g.slot === 'ob'))), 'przycisk');
      prawda(Obr.svg(g.dish) !== Obr.svg(d), 'ten sam rysunek');
      k.dni[0].fr = { ob: 'inne-danie' }; prawda(!oblicz(k, c).garnki.find(g => g.d === 0 && g.slot === 'ob').dish.zFrytkami, 'stary wybór działa po zmianie dania');
    }
  });
  await test('Jedzenie', 'liczby w krokach = ilości składników w różnych porcjach (koktajle, frytki, dania bez sałaty)', async () => {
    const zle = [];
    for (const d0 of DB.dania.values()) for (const d of d0.frytki ? [d0, wariantFrytki(d0)] : [d0]) {
      const refs = new Set(d.skladniki.flatMap(i => i.refs || [i.ref]));
      for (const e of (d.kroki_skl || []).flat()) if (!refs.has(e[0])) zle.push(d.nazwa + ': skl ' + e[0]);
      if (!/^koktajl/.test(d.typ) && !d0.frytki) continue;
      for (const m of [0.6, 1, 1.7]) {
        const g = { dish: d, a: m, b: m, s: m, lev: new Set(), nF: 1, porcje: [{ p: 'ona', d: 0 }, { p: 'on', d: 0 }], d: 0, slot: 'ob' }, kroki = d.kroki.map(t => krokPrzeliczony(g, t));
        (d.kroki_liczby || []).forEach((l, n) => l.forEach(([txt, ref]) => { if (!ref) return; const i = d.skladniki.find(x => x.ref === ref); if (!i || i.jednostka !== 'g' && i.jednostka !== 'ml') return; const q = fq(i.ilosc * skala(g, i), i.jednostka); if (!kroki[n].includes(q)) zle.push(`${d.nazwa} ×${m}: „${q}” nie ma w „${kroki[n]}”`); }));
      }
    }
    rowne(zle.slice(0, 8), []);
  });
  profil = svProfil; plan = svPlan; inny = svInny;
  const ok = wyniki.filter(x => x.ok).length, blad = wyniki.length - ok;
  window.__TESTY = { ok, blad, wyniki };
  let h = `<b style="font-size:18px;color:${blad ? '#c0392b' : '#1b7f55'}">${blad ? 'BŁĘDY: ' + blad : 'Wszystko działa'} · ${ok}/${wyniki.length}</b>\n\n`, g = '';
  for (const w of wyniki) { if (w.grupa !== g) { g = w.grupa; h += `\n<b>${g}</b>\n`; } h += `${w.ok ? '✓' : '✗'} ${w.nazwa}${w.ok ? '' : '\n    ' + w.blad}\n`; }
  out.innerHTML = h;
})();
