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
  const plansza = () => P.get('plansza') === '1';
  /**
   * Grupa: `klucz` parametru, `domyslna` wartość (bez parametru), `opcje` [wartość, napis, podpowiedź]; `jawnie` —
   * wartość zawsze wpisana do adresu (nie zależy od wartości domyślnej strony); `gdy` — grupa widoczna warunkowo;
   * `czysc` — parametry zdejmowane przy zmianie.
   */
  const GRUPY = [
    { nazwa: 'Widok', klucz: 'plansza', domyslna: '0', czysc: ['kadr'], opcje: [
      ['0', 'Miasto', 'Złożone miasto: plan, grunt, drogi i zabudowa'],
      ['1', 'Plansza kształtów', 'Odosobnione strefy zabudowy: koło, elipsa, prostokąt z łukiem ronda, klin, L, wklęsły wielokąt, wycinek pierścienia, prostokąt z otworem, pełny blok — grunt i zabudowa po obrysie']
    ] },
    { nazwa: 'Budynki', klucz: 'lz', domyslna: '1', jawnie: true, opcje: [
      ['1', 'Nowe (kupiony generator)', 'Budowle łączone: kwartały z podwórkiem, landmarki, megabudynki, centra'],
      ['0', 'Stare osiedla', 'Osiedla z własnego generatora: kompleksy, zespoły, kwartały, arkologie']
    ] },
    { nazwa: 'Kliny przy drogach ukośnych i polach', klucz: 'kliny', domyslna: '1', gdy: () => !stare(), opcje: [
      ['1', 'Wieże generatora', 'Resztki klinów, w które nie wchodzi kwartał, zabudowane wieżami z kupionego generatora (ccg)'],
      ['0', 'Bruk', 'Kliny zostają placykami z bruku']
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
    p.textContent = 'Przeciągnij — przesuw · kółko — zbliżenie · 1–9 — kadry · N — noc · H — ukryj panel';
    panel.appendChild(p);
  }

  document.body.appendChild(panel);
}
