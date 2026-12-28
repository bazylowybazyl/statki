// Panel lotu czyta migawkę. Wybór, pozycje znaczników i decyzja o dopuszczeniu
// lądowania należą do strony i próbnika terenu.
import { EKRAN, utworzPrzyrzady } from '../../src/gra/planeta21/przyrzady.js';
import { odczytyIglicy } from './odczyty.js';

const ikony = {
  cel: '<circle cx="12" cy="12" r="7"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/><circle cx="12" cy="12" r="1"/>',
  drewno: '<path d="m9 12-4 6h14l-4-6h3L12 3 6 12ZM12 18v4"/>',
  ruda: '<path d="m3 17 2-9 5-5 4 5 4-2 3 10-6 5H8Zm2-9 5 3 4-3 1 13m-5-10-2 10"/>',
  wegiel: '<path d="m2 15 3-7 9-4 6 4 2 7-6 5H8ZM5 8l7 3 8-3m-8 3-1 6-3 3m3-3 5 3"/>',
  bezpiecznie: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  uwaga: '<path d="M12 3 1 21h22ZM12 10v4m0 3v.2"/>',
  laduj: '<path d="M12 2v13m-6-6 6 6 6-6M3 16v4h18v-4"/>',
  kamera: '<rect x="2" y="6" width="13" height="12" rx="2"/><path d="m15 10 7-4v12l-7-4"/>',
  ziemia: '<path d="M2 20h20M12 16V4m-5 5 5-5 5 5M3 16l3-3 3 3m6 0 3-3 3 3"/>',
  chmura: '<path d="M7 18a5 5 0 1 1 0-10 6 6 0 0 1 11 2 4 4 0 1 1 0 8Z"/>',
  pauza: '<path d="M8 5v14m8-14v14" stroke-width="3"/>',
  dalej: '<path d="M6 4v16l13-8Z" fill="currentColor"/>',
  pomin: '<path d="M5 5v14l11-7Z M19 5v14"/>',
  buduj: '<path d="M2 21h20M4 21V10h5m0 11V4h7v17m0-8h4v8M12 8h1m-1 4h1m-1 4h1"/>',
  powrot: '<path d="M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7"/>'
};
const ikona = id => `<svg aria-hidden="true" viewBox="0 0 24 24">${ikony[id]}</svg>`;
const zasoby = ['drewno', 'ruda', 'wegiel'];
const nazwy = ['Drewno', 'Ruda', 'Węgiel'];
const etapy = {
  pion: 'Zejście pionowe',
  deorbitacja: 'Zejście z orbity', wejscie: 'Wejście w atmosferę', plazma: 'Lot hipersoniczny',
  klapy: 'Rozłożenie klap', hamowanie: 'Hamowanie', przyziemienie: 'Przyziemienie', koniec: 'Cytadela na powierzchni'
};
const liczba = x => x.toFixed(1).replace('.', ',');
const wsp = (x, strony) => (Math.abs(x) * 180 / Math.PI).toFixed(4).replace('.', ',') + '°' + strony[Number(x < 0)];
const numer = i => String(i + 1).padStart(2, '0');

function wiersz(i, wlasny) {
  const tag = wlasny ? 'div' : 'button';
  return `<${tag} class="lc-rejon lc-siatka" ${wlasny ? 'hidden' : `type="button" data-rejon="${i}"`}>
    <span><b>${wlasny ? ikona('cel') : numer(i)}</b><span></span></span>
    ${zasoby.map(id => `<span class="${id}"><strong></strong><i></i></span>`).join('')}
  </${tag}>`;
}

function szablon(n) {
  return `
    <div class="lc-namiary" aria-hidden="true">
      <svg class="lc-tor"><path/><path/></svg>
      <svg class="lc-przesun"><path/><circle r="4"/></svg>
      <button type="button" class="lc-orbita" tabindex="-1" title="Pokaż cytadelę na orbicie">
        <svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="15"/><path d="M7 18 24 9 18 25 15 18Z"/></svg>
        <span>Iglica B <small>Orbita · 320 km</small></span>
      </button>
    </div>
    <header class="lc-godlo">
      <svg viewBox="0 0 46 46" aria-hidden="true">
        <path fill="currentColor" stroke="none" d="M23 2l4 14v15l-4 7-4-7V16zm-9 11 2 9v11l5 8-12-9V20zm18 0 5 7v12l-12 9 5-8V22z"/>
        <path d="M6 18a18 18 0 0 1 11-11M29 7a18 18 0 0 1 11 11M5 31l-2-5m40 0-2 5"/>
      </svg>
      <div><small>Hullfall</small><strong>Cytadela</strong><span class="lc-skala"></span></div>
      <div class="lc-miara" title="Podziałka w środku globu"><span></span><i></i></div>
    </header>
    <section class="lc-plan lc-tlo" aria-label="Wybór lądowiska">
      <div class="lc-skrol">
        <small class="lc-kicker">${ikona('cel')} Wybór lądowiska</small>
        <h1 class="lc-nazwa" aria-live="polite"></h1>
        <div class="lc-geo"></div>
        <dl>
          <div><dt>Teren</dt><dd class="lc-biom"></dd></div>
          <div><dt>Wysokość</dt><dd class="lc-wys"></dd></div>
          <div><dt>Nachylenie</dt><dd class="lc-stok"></dd></div>
        </dl>
        <div class="lc-skala"><small>Zasoby do 1,8 km</small><span>Skala 0–100</span></div>
        <div class="lc-kolumny lc-siatka" aria-hidden="true">
          <span>Rejon</span>
          ${zasoby.map((id, i) => `<span class="${id}">${ikona(id)}${nazwy[i]}</span>`).join('')}
        </div>
        <div class="lc-wybor" role="group" aria-label="Wybierz rejon">
          ${Array.from({ length: n + 1 }, (_, i) => wiersz(i, i === n)).join('')}
          <div class="lc-wskaz">${ikona('cel')} Kliknij ląd na globie, by zbadać własny punkt.</div>
        </div>
      </div>
      <div class="lc-decyzja">
        <div class="lc-profil" role="group" aria-label="Tor lądowania">
          <button type="button" id="pionowo" title="Start z zawisu 320 km nad wybranym miejscem">Pionowo</button>
          <button type="button" id="orbitalnie" title="Podejście po łuku z orbity kołowej">Z orbity</button>
        </div>
        <div class="lc-profil lc-gaz" role="group" aria-label="Plazma">
          <button type="button" id="gazGry" title="Ten sam gaz, żar i iskry co na okrętach w grze">Plazma: jak w grze</button>
          <button type="button" id="gazDawny" title="Poprzedni wygląd lądowania">Dawna</button>
        </div>
        <div id="ocena" role="status">${ikona('bezpiecznie')}${ikona('uwaga')}<span></span></div>
        <button id="laduj" type="button" aria-describedby="ocena">${ikona('laduj')}Rozpocznij lądowanie</button>
        <a class="lc-skrocone" href="./budowa-miasta.html#skrocone" title="Wybierz miejsce przy rzece i obejrzyj samo przyziemienie">Skrócone lądowanie</a>
      </div>
    </section>
    <nav class="lc-kontrola" aria-label="Sterowanie">
      <button id="lawica" type="button" class="lc-tlo" title="Dodaj ławicę nad lądowiskiem">${ikona('chmura')}<span></span></button>
      <button id="ziemia" type="button" class="lc-tlo" title="Spójrz w górę znad lądowiska (G)" aria-keyshortcuts="G">${ikona('ziemia')}<span>Z ziemi</span><kbd>G</kbd></button>
      <button id="kamera" type="button" aria-label="Wolna kamera" title="Przełącz kamerę (Alt)" aria-keyshortcuts="Alt" class="lc-tlo">${ikona('kamera')}<span></span><kbd>Alt</kbd></button>
      <button id="pauza" type="button" aria-label="Pauza" aria-keyshortcuts="Space" class="lc-tlo">${ikona('pauza')}${ikona('dalej')}<span></span><kbd>Spacja</kbd></button>
      <button id="pomin" type="button" class="lc-tlo">${ikona('pomin')}Pomiń lot</button>
      <button id="powrot" type="button" class="lc-tlo">${ikona('powrot')}Wróć na orbitę</button>
    </nav>
    <div class="lc-pomoc">
      <span class="lc-lpm"><b>LPM</b> obrót planety</span>
      <span class="lc-ppm"><b>PPM</b> obrót <span class="lc-pan"><b>Shift + PPM</b> przesuwanie</span></span>
      <span><b>Kółko</b> zoom</span><span><b>P</b> wydajność</span><span><b>H</b> interfejs</span>
    </div>
    <aside class="lc-perf lc-tlo" aria-label="Wydajność" aria-keyshortcuts="P" hidden>
      <div><span><strong data-fps>—</strong> FPS</span><span><strong data-skoki>0</strong> Skoki / 5 s</span></div>
      <canvas width="400" height="60" aria-label="Czas klatki z ostatnich 5 sekund. Skoki zaznaczono na czerwono."></canvas>
      <div>Ostatni skok <b data-ostatni>—</b></div>
    </aside>
    <section class="lc-lot lc-tlo" aria-label="Przebieg lądowania">
      <div class="lc-trasa">
        <strong class="lc-faza" role="status"></strong>
        <span class="lc-tempo" aria-label="Tempo lotu"></span>
        <div>${ikona('cel')}<span class="lc-do"></span></div>
      </div>
      <div class="lc-postep"><i></i></div>
      <canvas class="lc-przyrzady" aria-label="Prędkość, pochylenie podstawy, wysokość i prędkość pionowa Iglicy"></canvas>
      <div class="lc-dane">
        ${['Wysokość', 'Prędkość', 'Pion', 'Mach'].map(nazwa => pole(nazwa, 'lc-skrot')).join('')}
        ${['Przeciążenie', 'Klapy', 'Podpory'].map(nazwa => pole(nazwa, 'lc-mechanika')).join('')}
        ${pole('Ciśn. dynam.')}${pole('Osłona')}
      </div>
      <div class="lc-fala" title="Szacowane wartości na osi osłony">
        <div>Gaz za falą <strong></strong><span></span></div>
        <div>Odstęp fali <strong></strong><span></span></div>
        <div title="Udział elektronów w gazie, w częściach na milion">Jonizacja <strong></strong><span></span></div>
      </div>
      <div class="lc-grunt">
        ${zasoby.map((id, i) => `<span class="${id}">${ikona(id)}${nazwy[i]} <b></b></span>`).join('')}
      </div>
      <button id="buduj" type="button">${ikona('buduj')}Buduj miasto</button>
    </section>`;
}

function pole(nazwa, klasa = '') {
  return `<div class="${klasa}"><small>${nazwa}</small><strong></strong><span></span></div>`;
}

function wypelnij(w, m) {
  w.querySelector('span span').textContent = m.nazwa;
  let opis = m.nazwa;
  for (let i = 0; i < zasoby.length; i++) {
    const pole = w.querySelector('.' + zasoby[i]);
    const wynik = Math.round(m[zasoby[i]]);
    pole.querySelector('strong').textContent = wynik;
    pole.querySelector('i').style.setProperty('--wynik', wynik + '%');
    opis += ', ' + nazwy[i] + ' ' + wynik;
  }
  w.setAttribute('aria-label', opis);
  w.title = opis;
}

const STRONY = ['północ', 'północny wschód', 'wschód', 'południowy wschód', 'południe', 'południowy zachód', 'zachód', 'północny zachód'];
function ocena(cel, stoi) {
  if (stoi) return 'Miasto już stoi. Kliknięcie w globus nie zmienia miejsca.';
  if (cel.powod) return cel.powod + (cel.szukano ? `. W promieniu ${cel.szukano / 1000} km nie ma lepszego miejsca.` : '');
  const p = cel.przesuniecie;
  return p ? `Przesunięto o ${liczba(p.metry / 1000)} km na ${STRONY[Math.round(p.kat * 4 / Math.PI) % 8]}, na równiejszy teren` : 'Teren odpowiedni do lądowania';
}

// Linia od klikniętego punktu do miejsca, na które przesunął się wybór. Z daleka oba leżą w jednym pikselu, więc jej nie widać.
function przesuniecie(root) {
  const svg = root.querySelector('.lc-przesun'), linia = svg.querySelector('path'), kropka = svg.querySelector('circle');
  let stare = '';
  svg.style.display = 'none';
  return (klik, cel) => {
    const widac = !!klik?.widoczny && !!cel?.widoczny && (klik.x - cel.x) ** 2 + (klik.y - cel.y) ** 2 > 144;
    const d = widac ? `M${klik.x.toFixed(1)} ${klik.y.toFixed(1)}L${cel.x.toFixed(1)} ${cel.y.toFixed(1)}` : '';
    if (d === stare) return;
    stare = d;
    svg.style.display = widac ? '' : 'none';
    linia.setAttribute('d', d);
    if (widac) { kropka.setAttribute('cx', klik.x); kropka.setAttribute('cy', klik.y); }
  };
}

// Każdy punkt ma stały element. Przy bliskich rzutach pierwszeństwo ma cel.
function znaczniki(warstwa, miejsca, wiersze, wybierz) {
  const n = miejsca.length;
  const znaki = [], x = new Float64Array(n + 1), y = new Float64Array(n + 1);
  x.fill(NaN);
  for (let i = 0; i <= n; i++) {
    const z = document.createElement(i < n ? 'button' : 'div');
    z.className = 'lc-znak';
    z.innerHTML = '<i></i><span>' + (i < n ? numer(i) : ikona('cel')) + '</span>';
    if (i < n) {
      z.type = 'button';
      z.tabIndex = -1; // Dostęp z klawiatury przez równoważne wiersze w panelu.
      z.title = miejsca[i].nazwa;
      z.onmousedown = e => e.preventDefault();
      z.onclick = () => wybierz(i);
      wiersze[i].onmouseenter = () => z.classList.add('lc-podswietl');
      wiersze[i].onmouseleave = () => z.classList.remove('lc-podswietl');
      z.onmouseenter = () => wiersze[i].classList.add('lc-podswietl');
      z.onmouseleave = () => wiersze[i].classList.remove('lc-podswietl');
    }
    warstwa.appendChild(z);
    znaki.push(z);
  }
  return (punkty, cel) => {
    const p = punkty[cel];
    for (let i = 0; i <= n; i++) {
      const z = znaki[i], t = punkty[i];
      const widac = !!t?.widoczny && (i === cel || (i < n && (!p?.widoczny ||
        (p.x - t.x) ** 2 + (p.y - t.y) ** 2 > 48 ** 2)));
      if (z.hidden === widac) z.hidden = !widac;
      if (!widac) continue;
      const a = Math.round(t.x * 4) / 4, b = Math.round(t.y * 4) / 4;
      if (a !== x[i] || b !== y[i]) {
        z.style.transform = 'translate3d(' + a + 'px,' + b + 'px,0)';
        x[i] = a; y[i] = b;
      }
      z.classList.toggle('lc-cel', i === cel);
    }
  };
}

// Ekranowy symbol obiektu mniejszego od piksela. Łuk korzysta z tych
// samych próbek trajektorii i rzutu perspektywicznego co kamera.
function przebieg(root, kamera) {
  const statek = root.querySelector('.lc-orbita'), linie = root.querySelectorAll('.lc-tor path');
  statek.onclick = kamera;
  const stare = [];
  let odmowa;
  return (trasa, powod) => {
    let zmiana = odmowa !== powod;
    odmowa = powod;
    for (let i = 0; i < trasa.length; i++) {
      const p = trasa[i], id = p.widoczny ? Math.round(p.x * 4) + 1e6 * Math.round(p.y * 4) : -1;
      if (id !== stare[i]) { stare[i] = id; zmiana = true; }
    }
    if (!zmiana) return;
    const s = trasa[0];
    statek.hidden = !s.widoczny || !!powod;
    statek.style.transform = 'translate3d(' + s.x + 'px,' + s.y + 'px,0)';
    let d = '', poprzedni = false;
    if (!powod) for (const p of trasa) {
      if (p.widoczny) d += (poprzedni ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1);
      poprzedni = p.widoczny;
    }
    for (const l of linie) l.setAttribute('d', d);
  };
}

// Aktualizujemy istniejące węzły tekstowe dopiero po zmianie widocznej cyfry.
function wskaznik(pole) {
  const wartosc = document.createTextNode(''), jednostka = document.createTextNode('');
  pole.querySelector('strong').appendChild(wartosc);
  pole.querySelector('span').appendChild(jednostka);
  let ostatnia, symbol, precyzja;
  return (v, j, dziesiate = false, brak = '—') => {
    const a = !Number.isFinite(v) ? null : dziesiate ? Math.round(v * 10) : Math.round(v);
    if (a !== ostatnia || precyzja !== dziesiate) {
      wartosc.data = a === null ? brak : dziesiate ? liczba(a / 10) : String(a);
      ostatnia = a;
      precyzja = dziesiate;
    }
    if (symbol !== j) jednostka.data = symbol = j;
  };
}

const dystans = metry => metry < 1000 ? Math.round(metry) + ' m' : liczba(metry / 1000) + ' km';

export function utworzPanel(root, { wybierz, laduj, buduj, pomin, powrot, pauza, zmienTor, kamera, zZiemi, pogoda, zmienPlazme }) {
  root.classList.add('lc');
  const el = s => root.querySelector(s);
  let wiersze, rzut, tor, indeks, cel, tryb, wolna, stop, faza, droga, pasek;
  let kilometry, dlugosc, orbitalny, obserwator, lawica, gazGry;
  let wysokosc, predkosc, pion, mach, cisnienie, oslona, doCelu, etap, postep, tempo, mnoznik;
  let gaz, odstep, jonizacja, napisMiasta, stoi, przesun, klikow;
  let przeciazenie, klapy, podpory, kanwa, g, przyrzady, duzy, gestosc, czas;
  const migawka = {};
  const ekran = window.matchMedia('(min-width: 1200px) and (min-height: 640px)');
  function dopasuj() {
    duzy = ekran.matches;
    root.classList.toggle('lc-kokpit', duzy);
  }
  ekran.addEventListener('change', dopasuj);
  dopasuj();

  function rysujPrzyrzady(s) {
    const d = Math.max(1, window.devicePixelRatio || 1);
    if (gestosc !== d) {
      gestosc = d;
      kanwa.width = Math.round(EKRAN.w * d);
      kanwa.height = Math.round(EKRAN.h * d);
      g = kanwa.getContext('2d');
      g.setTransform(d, 0, 0, d, 0, 0);
    } else if (czas === s.czasLotu) return;
    // Po przewinięciu nie wygładzamy odczytów od poprzedniego kadru.
    if (!przyrzady || s.czasLotu < czas || s.czasLotu - czas > 0.5)
      przyrzady = utworzPrzyrzady({ podpisPochylenia: 'podstawa' });
    czas = s.czasLotu;
    przyrzady.rysuj(g, odczytyIglicy(s, migawka), czas);
  }

  function zbuduj(miejsca) {
    root.innerHTML = szablon(miejsca.length);
    wiersze = root.querySelectorAll('.lc-rejon');
    miejsca.forEach((m, i) => {
      wypelnij(wiersze[i], m);
      wiersze[i].onclick = () => wybierz(i);
    });
    rzut = znaczniki(el('.lc-namiary'), miejsca, wiersze, wybierz);
    tor = przebieg(root, kamera);
    przesun = przesuniecie(root);
    el('#pionowo').onclick = () => zmienTor(false);
    el('#orbitalnie').onclick = () => zmienTor(true);
    el('#gazGry').onclick = () => zmienPlazme(true);
    el('#gazDawny').onclick = () => zmienPlazme(false);
    el('#laduj').onclick = () => laduj();
    el('#pomin').onclick = () => pomin();
    el('#buduj').onclick = () => buduj();
    el('#powrot').onclick = () => powrot();
    el('#kamera').onclick = () => kamera();
    el('#ziemia').onclick = zZiemi;
    el('#lawica').onclick = pogoda;
    el('#pauza').onclick = () => pauza();
    kanwa = el('.lc-przyrzady');
    [wysokosc, predkosc, pion, mach, przeciazenie, klapy, podpory, cisnienie, oslona] = Array.from(root.querySelectorAll('.lc-dane > div'), wskaznik);
    [gaz, odstep, jonizacja] = Array.from(root.querySelectorAll('.lc-fala > div'), wskaznik);
    etap = el('.lc-faza');
    tempo = document.createTextNode('');
    el('.lc-tempo').appendChild(tempo);
    doCelu = document.createTextNode('');
    el('.lc-do').appendChild(doCelu);
    postep = el('.lc-postep i');
  }

  function wskaz(s) {
    cel = s.cel;
    indeks = s.miejsca.indexOf(cel);
    const wlasny = indeks < 0, n = s.miejsca.length;
    if (wlasny) {
      indeks = n;
      wypelnij(wiersze[n], cel);
    }
    for (let i = 0; i < n; i++) wiersze[i].setAttribute('aria-pressed', i === indeks);
    wiersze[n].hidden = !wlasny;
    el('.lc-wskaz').hidden = wlasny;
    el('.lc-nazwa').textContent = cel.nazwa;
    el('.lc-geo').textContent = wsp(cel.lat, 'NS') + '  ·  ' + wsp(cel.lon, 'EW');
    el('.lc-biom').textContent = cel.biom;
    el('.lc-wys').textContent = Math.round(cel.wysokosc) + ' m n.p.m.';
    el('.lc-stok').textContent = liczba(cel.stok) + '°';
    el('#laduj').disabled = !!cel.powod && !s.miasto?.zalozone;
    el('#ocena').classList.toggle('lc-odmowa', !!cel.powod);
    el('#ocena span').textContent = ocena(cel, stoi);
    for (const id of zasoby) el('.lc-grunt .' + id + ' b').textContent = Math.round(cel[id]);
    droga = undefined;
  }

  // „Buduj miasto” czeka na wczytanie miasta, a na mapie miasto, które już stoi, zastępuje nowe lądowanie.
  function miasto({ zalozone, gotowe, postep, blad }) {
    const napis = blad ? 'Miasto się nie wczytało' : gotowe ? 'Buduj miasto' : 'Przygotowuję miasto · ' + Math.round(100 * postep) + '%';
    if (napisMiasta !== napis) {
      napisMiasta = napis;
      el('#buduj').lastChild.data = napis;
      el('#buduj').disabled = !gotowe;
    }
    if (stoi !== !!zalozone) {
      stoi = !!zalozone;
      root.classList.toggle('lc-miasto', stoi);
      el('#laduj').lastChild.data = stoi ? 'Wróć do miasta' : 'Rozpocznij lądowanie';
      if (cel) el('#ocena span').textContent = ocena(cel, stoi);
    }
  }

  function ustaw(s) {
    if (!wiersze) zbuduj(s.miejsca);
    if (s.miasto) miasto(s.miasto);
    if (tryb !== s.tryb) {
      tryb = root.dataset.tryb = s.tryb;
      przyrzady = czas = undefined;
      wolna = undefined;
      droga = undefined;
    }
    if (cel !== s.cel) wskaz(s);
    if (orbitalny !== s.orbitalny) {
      orbitalny = s.orbitalny;
      el('#pionowo').setAttribute('aria-pressed', !orbitalny);
      el('#orbitalnie').setAttribute('aria-pressed', orbitalny);
      el('.lc-dane > div:nth-child(3) small').textContent = orbitalny ? 'Pion' : 'Przeciążenie';
      el('#powrot').textContent = orbitalny ? 'Wróć na orbitę' : 'Wróć do mapy';
      root.classList.toggle('lc-pionowo', !orbitalny);
      wolna = undefined;
    }
    if (gazGry !== s.gazGry) {
      gazGry = s.gazGry;
      el('#gazGry').setAttribute('aria-pressed', gazGry);
      el('#gazDawny').setAttribute('aria-pressed', !gazGry);
    }
    if (lawica !== s.lawica) {
      lawica = s.lawica;
      el('#lawica').setAttribute('aria-pressed', lawica);
      el('#lawica span').textContent = lawica ? 'Ławica nad celem' : 'Naturalna pogoda';
    }
    if (wolna !== s.wolna || obserwator !== s.obserwator) {
      obserwator = s.obserwator;
      el('#ziemia').setAttribute('aria-pressed', obserwator);
      root.classList.toggle('lc-ziemia', obserwator);
      wolna = s.wolna;
      root.classList.toggle('lc-wolna', wolna);
      el('#kamera').setAttribute('aria-pressed', wolna && !obserwator);
      const tekst = tryb === 'wybor' ? (wolna ? 'Mapa planety' : 'Widok cytadeli') : (wolna ? 'Wolna kamera' : 'Kamera gry');
      el('.lc-skala').textContent = wolna ? 'Iglica B · ok. 310 m · ' + (orbitalny ? 'orbita' : 'zawis') + ' 320 km' : 'Planeta 21 · Ø 11 350 km';
      el('#kamera span').textContent = tekst;
      el('#kamera').setAttribute('aria-label', tryb === 'wybor' ? tekst : 'Wolna kamera');
    }
    if (tryb === 'wybor') {
      if (el('.lc-namiary').hidden === s.mapa) el('.lc-namiary').hidden = !s.mapa;
      if (!s.mapa) return;
      if (kilometry !== s.km) {
        kilometry = s.km;
        el('.lc-miara span').textContent = kilometry.toLocaleString('pl-PL') + ' km';
      }
      if (dlugosc !== s.podzialka) {
        dlugosc = s.podzialka;
        el('.lc-miara i').style.width = dlugosc + 'px';
      }
      if (orbitalny) tor(s.trasa, s.cel.powod);
      rzut(s.punkty, indeks);
      przesun(s.punktKliku, s.punkty[indeks]);
      if (klikow !== s.klikBezZmiany) {
        klikow = s.klikBezZmiany;
        el('#ocena').animate([{ opacity: 1 }, { opacity: 0.25 }, { opacity: 1 }], { duration: 260, iterations: 2 });
      }
      return;
    }
    if (stop !== s.pauza) {
      stop = s.pauza;
      el('#pauza').setAttribute('aria-pressed', stop);
      el('#pauza span').textContent = stop ? 'Wznów' : 'Pauza';
    }
    if (faza !== s.faza) {
      faza = s.faza;
      etap.textContent = etapy[faza] ?? faza;
    }
    const odleglosc = s.d >= 1000 ? Math.round(s.d / 100) * 100 : Math.round(s.d);
    if (droga !== odleglosc) {
      droga = odleglosc;
      doCelu.data = tryb === 'grunt' || !orbitalny ? cel.nazwa : cel.nazwa + ' · ' + dystans(droga);
    }
    if (tryb === 'grunt') return;
    const ile = stop ? 0 : Math.round((s.tempo ?? 1) * 10);
    if (mnoznik !== ile) {
      mnoznik = ile;
      tempo.data = stop ? 'Pauza' : '×' + liczba(ile / 10);
    }
    const p = Math.round(s.postep * 1000);
    if (p !== pasek) {
      pasek = p;
      postep.style.transform = 'scaleX(' + p / 1000 + ')';
    }
    if (duzy) {
      if (!root.hidden) rysujPrzyrzady(s);
      przeciazenie(s.czasFizyki === 0 ? null : s.przeciazenie, 'g', true);
      klapy(100 * s.klapy, '%');
      podpory(100 * s.stopy, '%');
    } else {
      if (s.h >= 1000) wysokosc(s.h / 1000, 'km', true);
      else wysokosc(s.h, 'm');
      predkosc(s.v, 'm/s');
      if (orbitalny) pion(s.vh, 'm/s');
      else pion(s.czasFizyki === 0 ? null : s.przeciazenie, 'g', true);
      mach(s.q === 0 && s.v > 0 ? null : s.mach, '', true);
    }
    cisnienie(s.q / 1000, 'kPa', true);
    oslona(s.temperatura - 273.15, '°C');
    root.classList.toggle('lc-plazma', s.plazma > 0.05);
    if (s.plazma > 0.05) {
      gaz(s.tempFali, 'K');
      odstep(s.odstepFali, 'm', true);
      jonizacja(s.jonizacja < 1e-7 ? null : s.jonizacja * 1e6, 'ppm', true, '<0,1');
    }
  }

  return { ustaw };
}
