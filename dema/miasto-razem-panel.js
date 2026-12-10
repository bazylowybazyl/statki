// Złożone miasto (`dema/miasto-razem.html`) — PANEL WYBORU: przyciski zamiast parametrów adresu.
//
// Moduł bez importów, wczytany PRZED modułem strony (`drogi-miasta.js`) — skrypty-moduły wykonują się w kolejności
// z dokumentu, więc: (1) adres dostaje ustawienia domyślne panelu, zanim strona go przeczyta, (2) panel rysuje grupy
// przycisków. Klik = ten sam adres z nowym parametrem i przeładowanie strony (zestaw budynków i plan miasta budują się
// przy starcie strony). Kadr i pora dnia przełączają się w miejscu przyciskami strony — panel przenosi je przez
// przeładowanie. Adres zawsze opisuje to, co widać (można go skopiować). `?panel=0` (harness zrzutów) — panel nie
// powstaje i adresu nie rusza.
//
// AGENT: nowy przełącznik strony (parametr adresu) → nowa grupa w `GRUPY`, nie sama flaga — użytkownik przełącza
// kliknięciem, nie adresem.

const adres = new URL(location.href);
const P = adres.searchParams;

if (P.get('panel') !== '0') {
  // domyślnie budynki z kupionego generatora (budowle łączone `lz`); stare osiedla własnego generatora — `lz=0`
  if (!P.has('lz')) { P.set('lz', '1'); history.replaceState(null, '', adres); }
  zbudujPanel();
}

function zbudujPanel() {
  const stare = () => P.get('lz') !== '1';
  const plansza = () => P.get('plansza') === '1' || P.get('plansza') === '2';
  /**
   * Grupa: `klucz` parametru, `domyslna` wartość (bez parametru), `opcje` [wartość, napis, podpowiedź]; `jawnie` —
   * wartość zawsze wpisana do adresu (nie zależy od wartości domyślnej strony); `gdy` — grupa widoczna warunkowo;
   * `czysc` — parametry zdejmowane przy zmianie.
   */
  // styl Terra Nova (`?zabudowa=tn`): zniszczenia na wokselach wyłączone (budowle tn-1 bez danych wokseli) — grupy znikają
  const tn = () => P.get('zabudowa') === 'tn';
  const GRUPY = [
    { nazwa: 'Styl miasta', klucz: 'zabudowa', domyslna: 'mega', gdy: () => !stare() && !plansza(), opcje: [
      ['mega', 'Megamiasto', 'Budowle kupionego generatora (cyberpunk — styl Marsa): kamienice i pierzeje gięte, kwartały wieżowe, megabudynki, centra, landmarki; lot, strzelanie i zniszczenia na wokselach'],
      ['tn', 'Terra Nova', 'Białe, czyste miasto Terra Novy z naszego generatora (te same budowle co na stronie budowy): skraj — szeregowce i niskie bloki, dzielnice — bloki, kwartały z dziedzińcem, osiedla, pierzeje głębokie, wieże na podium, w centrum wieże, osiedla i centra handlowe, przy arteriach i części alei — ulice handlowe (bloki handlowe, sklepiki, pawilony, supermarkety, galerie) z ruchomymi reklamami i neonami; nocą losowe okna. Ten sam plan, drogi, place, trawa i lasy. Lot bez zniszczeń (budowle bez danych wokseli)']
    ] },
    { nazwa: 'Statek', klucz: 'statek', domyslna: '1', opcje: [
      ['1', 'Bellator — lot', 'Pancernik Terra Novy z gry (model z Blendera): lot jak w grze, do tego góra / dół; kamera za okrętem'],
      ['0', 'Bez statku', 'Kamera swobodna: przeciąganie — przesuw, kółko — zbliżenie do kursora']
    ] },
    { nazwa: 'Zniszczenia', klucz: 'zniszczenia', domyslna: '1', gdy: () => P.get('statek') !== '0' && !tn(), opcje: [
      ['1', 'Woksele: strzelanie i taran', 'Cyfry — broń w ręku (1 Tempest, 2 Yamato L, 3–5 rakiety i bomby, 6 Helios PD), LPM — ogień w punkt pod kursorem; każda broń trafia inaczej, Yamato wybija wyrwę i krater w gruncie; wieża po serii trafień przewraca się w całości od strzelającego i może zwalić sąsiada (fizyka wiązanych wokseli z misji 1); okręt przewraca wieże taranem; O — odbudowa'],
      ['0', 'Bez fizyki', 'Budynki jak bryły, okręt przelatuje przez nie (etap 1)']
    ] },
    { nazwa: 'Budowla pokazowa (materiał)', klucz: 'budowla', domyslna: 'brak', gdy: () => P.get('statek') !== '0' && P.get('zniszczenia') !== '0', opcje: [
      ['brak', 'Brak', 'Bez budowli pokazowej — strona jak dotąd'],
      ['beton', 'Beton', 'Wieża kratownicowa z panelami przed dziobem, materiał jak budynki miasta (stoi albo pęka); obraz z części: słupy, dźwigary, stężenia i panele gną się z ukrytą kratownicą, wyrwane panele odlatują w całości'],
      ['stal', 'Stal', 'Ta sama wieża ze stali: wiązania płyną trwale (wgniecenie, zgięcie, zgniot) i zrywają się daleko za granicą — konstrukcja gnie się i składa zamiast kruszyć']
    ] },
    { nazwa: 'Cel: okręt na wokselach (próba)', klucz: 'cel', domyslna: 'brak', gdy: () => P.get('statek') !== '0' && P.get('zniszczenia') !== '0' && !tn(), opcje: [
      ['brak', 'Brak', 'Bez celu — strona jak dotąd'],
      ['stoi', 'Stoi', 'Drugi Bellator wisi nad miastem przed dziobem: zbudowany z wiązanych wokseli jak budynek, śpi jako zwykły model do pierwszego trafienia; trafienia robią kratery i przebicia, odcinek kadłuba po serii trafień przełamuje okręt — części spadają; taran okrętem gracza'],
      ['leci', 'Leci', 'To samo w locie: tor przed graczem, prosta 600 j/s i zakręt 30°/s; części po przełamaniu lecą z prędkością okrętu; strzały z wyprzedzeniem']
    ] },
    { nazwa: 'Obraz celu', klucz: 'celObraz', domyslna: 'plyty', gdy: () => P.get('cel') === 'stoi' || P.get('cel') === 'leci', opcje: [
      ['plyty', 'Blachy (metal)', 'Kratownica niewidoczna: płyty modelu skórowane do węzłów gną się z kadłubem, odrywają się całe i koziołkują; pod wyrwanymi widać szkielet belek; materiał ciągliwy (metal)'],
      ['kawalki', 'Kawałki wokseli (dawne)', 'Pierwsza próba: siatka pocięta na kawałki węzłów, materiał jak budynki, kostki przełomu i gruz']
    ] },
    { nazwa: 'Liczba celów', klucz: 'cele', domyslna: '1', gdy: () => P.get('cel') === 'stoi' || P.get('cel') === 'leci', opcje: [
      ['1', '1', 'Jeden cel'], ['4', '4', 'Cztery cele (pomiar kosztu)'], ['16', '16', 'Szesnaście celów (pomiar kosztu)']
    ] },
    { nazwa: 'Widok', klucz: 'plansza', domyslna: '0', czysc: ['kadr'], opcje: [
      ['0', 'Miasto', 'Złożone miasto: plan, grunt, drogi i zabudowa'],
      ['1', 'Plansza kształtów', 'Odosobnione strefy zabudowy: koło, elipsa, prostokąt z łukiem ronda, klin, L, wklęsły wielokąt, wycinek pierścienia, prostokąt z otworem, pełny blok — grunt i zabudowa po obrysie'],
      ['2', 'Plansza poziomów', 'Pełny blok, łuk ronda i koło na czterech poziomach zabudowy obok siebie: 1 niska, 2 średnia, 3 wysoka, 4 MEGA']
    ] },
    { nazwa: 'Poziomy zabudowy (miasto)', klucz: 'poziomy', domyslna: '1', gdy: () => !stare() && !plansza(), opcje: [
      ['1', 'Według dzielnic', 'Poziom maleje od środka: 4 MEGA — śródmieście i centrum (megabudynki, centra, landmarki, megaramiona gięte), 3 wysoka — dzielnice mieszkaniowe (kwartały wieżowe, smukłe wieże), 2 średnia — wewnętrzna część obrzeży, 1 niska — skraj miasta (kwartały z kamienic, pierzeje gięte)'],
      ['0', 'Bez poziomów (dawne)', 'Jak przed poziomami: budowle łączone w całym mieście, łuki tylko przy rondach, placu i węzłach']
    ] },
    { nazwa: 'Budynki', klucz: 'lz', domyslna: '1', jawnie: true, opcje: [
      ['1', 'Nowe (kupiony generator)', 'Budowle łączone: kwartały z podwórkiem, landmarki, megabudynki, centra'],
      ['0', 'Stare osiedla', 'Osiedla z własnego generatora: kompleksy, zespoły, kwartały, arkologie']
    ] },
    { nazwa: 'Zabudowa łuków (ronda; na planszy — każda strefa)', klucz: 'luki', domyslna: '1', gdy: () => !stare(), opcje: [
      ['1', 'Budynki gięte po łuku', 'Pierzeja z szeregów kamienic kupionego generatora wygięta po łuku ronda, kole i elipsie, z zaokrąglonymi narożnikami; drugi rząd — wygięte wysokie płyty, w środku wieże. W kole i elipsie pierścienie współśrodkowe (osiedle okrągłe)'],
      ['0', 'Dawna (wieże)', 'Jak przed budynkami giętymi: przy rondzie i w kształtach planszy wieże kupionego generatora']
    ] },
    { nazwa: 'Kliny przy drogach ukośnych i polach', klucz: 'kliny', domyslna: '1', gdy: () => !stare(), opcje: [
      ['1', 'Wieże generatora', 'Resztki klinów, w które nie wchodzi kwartał, zabudowane wieżami z kupionego generatora (ccg)'],
      ['0', 'Bruk', 'Kliny zostają placykami z bruku']
    ] },
    { nazwa: 'Między budynkami', klucz: 'wypelnienia', domyslna: '1', gdy: () => !stare(), opcje: [
      ['1', 'Place, chodniki, trawa', 'Gęsto: trawniki dziedzińców, chodniki wokół budynków z ławkami i lampami, ścieżki z ludźmi, futurystyczne place zabaw (kopuła, wieża z rurą zjeżdżalni, huśtawka, bujaki), place z fontanną albo rzeźbą świetlną, boiska z neonowymi liniami, ogrody z altaną, kąciki (stoliki, automaty, kiosk, lądowisko drona, ładowarka, ogródek, pomnik), rabaty kwiatowe, drzewa, parki z alejkami — propy z generatora w Blenderze'],
      ['0', 'Bez (dawne)', 'Jak przed wypełnieniami: szara płyta między budynkami']
    ] },
    { nazwa: 'Drzewa i lasy', klucz: 'lasy', domyslna: '1', gdy: () => !stare(), opcje: [
      ['1', 'Lasy i gatunki drzew', 'Za obrysem miasta lasy (bór, mieszany, liściasty — dąb, buk, brzoza, świerk, sosna, topola, suche drzewa) z polanami, skrajem z krzewami, podszytem i runem (kłody, pniaki, głazy), łąki przy mieście, wodzie i drogach; z daleka las przechodzi w barwę koron w gruncie. W mieście drzewa trawników, parków i wysp rond jako gatunki (parki — zagajniki z krzewami) — modele z Blendera'],
      ['0', 'Dawne (trzy drzewa, pola)', 'Jak przed lasami: trzy drzewa propów w mieście, za obrysem pola uprawne']
    ] },
    { nazwa: 'Frakcja starych osiedli', klucz: 'zestaw', domyslna: 'neon', gdy: stare, opcje: [
      ['neon', 'Neon'], ['terra', 'Terra Nova'], ['mars', 'Mars'], ['zlom', 'Złomiarze']
    ] },
    { nazwa: 'Wieże generatora w starych osiedlach', klucz: 'ccg', domyslna: '0', gdy: stare, opcje: [
      ['0', 'Bez'], ['1', 'W zespołach'], ['2', 'W zespołach i kompleksach']
    ] },
    { nazwa: 'Układ miasta', klucz: 'styl', domyslna: 'neon', gdy: () => !plansza(), opcje: [
      ['neon', 'Neon'], ['ziemski', 'Ziemski'], ['monument', 'Monument']
    ] },
    { nazwa: 'Wielkość', klucz: 'stolica', domyslna: '1', czysc: ['r'], gdy: () => !plansza(), opcje: [
      ['1', 'Stolica (9 km)'], ['0', 'Zwykłe miasto (6 km)']
    ] },
    { nazwa: 'Położenie', klucz: 'morze', domyslna: '1', gdy: () => !plansza(), opcje: [
      ['1', 'Nad morzem'], ['0', 'W głębi lądu']
    ] }
  ];

  const styl = document.createElement('style');
  styl.textContent = `
    #wybor { position: fixed; left: 10px; top: 54px; z-index: 40; width: 330px; max-height: calc(100vh - 70px); overflow: auto; padding: 8px; background: #080c12d8; border: 1px solid #b0c8d826; border-radius: 6px; }
    #wybor .grupa { margin-bottom: 8px; }
    #wybor .nazwa { margin: 0 0 3px 1px; font-size: 10px; letter-spacing: .06em; text-transform: uppercase; color: #8fa3b3; }
    #wybor .rzad { display: flex; flex-wrap: wrap; gap: 5px; }
    #wybor button, #wybor a { background: #10161f; color: #dde4ea; border: 1px solid #2c3d4d; border-radius: 4px; padding: 4px 9px; font: inherit; cursor: pointer; text-decoration: none; }
    #wybor button:hover, #wybor a:hover { border-color: #ffb070; }
    #wybor button.wl { border-color: #ffb070; background: #2a1d10; color: #ffd9b0; }
    #wybor .podpis { margin-top: 2px; color: #8fa3b3; font-size: 11px; }
    body.czysto #wybor { display: none; }
  `;
  document.head.appendChild(styl);

  const panel = document.createElement('div');
  panel.id = 'wybor';

  // — kadr i pora dnia żyją w stronie (bez przeładowania); panel pamięta je, żeby przeładowanie ich nie gubiło
  const przyciskiKadrow = () => Array.from(document.querySelectorAll('#panel button[id^="k-"]'));
  let kadr = P.get('kadr');
  document.getElementById('panel')?.addEventListener('click', (e) => {
    const id = e.target?.id || '';
    if (id.startsWith('k-')) kadr = id.slice(2);
  });
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.code === 'KeyH') { document.body.classList.toggle('czysto'); return; }
    // cyfry przenoszą kadr tylko bez okrętu — w locie wybierają broń w ręku (`dema/miasto-lot/bronWReku.js`)
    if (P.get('statek') !== '0') return;
    const m = /^Digit([1-9])$/.exec(e.code);
    const b = m && przyciskiKadrow()[Number(m[1]) - 1];
    if (b) kadr = b.id.slice(2);
  });
  function zachowajWidok() {
    if (kadr) P.set('kadr', kadr); else P.delete('kadr');
    // przycisk pory pokazuje porę, na którą przełączy: „Dzień” = teraz noc
    const noc = document.getElementById('p-pora')?.textContent === 'Dzień';
    P.delete('pora');
    if (noc) P.set('noc', '1'); else P.delete('noc');
  }
  function przeladuj(opis) {
    zachowajWidok();
    const k = document.getElementById('kurtyna'), t = document.getElementById('kurtyna-tekst');
    if (k && t) { t.textContent = opis; k.classList.remove('gotowe'); }
    location.assign(adres.toString());
  }

  const dodajGrupe = (nazwa) => {
    const g = document.createElement('div'); g.className = 'grupa';
    const n = document.createElement('div'); n.className = 'nazwa'; n.textContent = nazwa;
    const r = document.createElement('div'); r.className = 'rzad';
    g.append(n, r); panel.appendChild(g);
    return r;
  };
  const przycisk = (rzad, napis, podpowiedz, wlaczony, klik) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = napis;
    if (podpowiedz) b.title = podpowiedz;
    if (wlaczony) b.classList.add('wl');
    b.addEventListener('click', () => { b.blur(); if (!b.classList.contains('wl') || klik.zawsze) klik(); });
    rzad.appendChild(b);
    return b;
  };

  for (const G of GRUPY) {
    if (G.gdy && !G.gdy()) continue;
    const znane = G.opcje.map((o) => o[0]);
    const teraz = znane.includes(P.get(G.klucz)) ? P.get(G.klucz) : G.domyslna;
    const rzad = dodajGrupe(G.nazwa);
    for (const [wartosc, napis, podpowiedz] of G.opcje) {
      przycisk(rzad, napis, podpowiedz, wartosc === teraz, () => {
        if (wartosc === G.domyslna && !G.jawnie) P.delete(G.klucz); else P.set(G.klucz, wartosc);
        for (const k of G.czysc || []) P.delete(k);
        przeladuj(`${G.nazwa}: ${napis}…`);
      });
    }
  }

  // — inne miasto: ziarno planu (to samo ziarno = to samo miasto; adres je pamięta)
  if (!plansza()) {
    const rzad = dodajGrupe('Miasto');
    przycisk(rzad, 'Pierwsze', 'Miasto z ziarna domyślnego', !P.has('ziarno'), () => { P.delete('ziarno'); przeladuj('Miasto: pierwsze…'); });
    const losuj = () => { P.set('ziarno', String(1 + (Date.now() % 89990) / 10)); przeladuj('Miasto: nowe z losowego ziarna…'); };
    losuj.zawsze = true;
    przycisk(rzad, 'Wylosuj inne', 'Nowy plan miasta z losowego ziarna', false, losuj);
    if (P.has('ziarno')) {
      const p = document.createElement('div'); p.className = 'podpis'; p.textContent = `ziarno ${P.get('ziarno')}`;
      rzad.parentNode.appendChild(p);
    }
  }

  // — strony pokrewne w nowej karcie (miasto zostaje wczytane)
  {
    const rzad = dodajGrupe('Zobacz też (nowa karta)');
    const lacze = (napis, href, podpowiedz) => {
      const a = document.createElement('a');
      a.textContent = napis; a.href = href; a.target = '_blank'; a.rel = 'noopener'; a.title = podpowiedz;
      rzad.appendChild(a);
    };
    const plan = new URLSearchParams();
    for (const k of ['styl', 'morze', 'stolica', 'ziarno', 'r', 'kat', 'rot']) if (P.has(k)) plan.set(k, P.get(k));
    const q = plan.toString();
    lacze('Arkusz nowych budowli', '/dema/budynki-miasta.html?arkusz=lz', 'Wszystkie budowle łączone z kupionego generatora obok siebie');
    lacze('Mapa planu tego miasta', `/dema/plan-miasta.html${q ? `?${q}` : ''}`, 'Strefy, drogi, kolej i działki — mapa z góry');
    lacze('Propy (podwórko)', '/dema/propy-miasta.html', 'Zestaw małych modeli: lampy, ławki, śmietniki');
  }

  {
    const p = document.createElement('div'); p.className = 'podpis';
    p.textContent = P.get('statek') === '0'
      ? 'Przeciągnij — przesuw · kółko — zbliżenie · 1–9 — kadry · N — noc · H — ukryj panel'
      : `Lot: W / S — ciąg / hamulec · A / D — obrót · Q / E — boki · Spacja / C — góra / dół · Shift — dopalacz · kółko — zbliżenie${P.get('zniszczenia') === '0' || tn() ? '' : ' · cyfry — broń w ręku (1 Tempest, 2 Yamato L, 3–5 rakiety i bomby, 6 Helios PD) · LPM — ogień · O — odbudowa'} · kadry — przyciski (okręt do kadru) · N — noc · H — ukryj panel`;
    panel.appendChild(p);
  }

  document.body.appendChild(panel);
}
