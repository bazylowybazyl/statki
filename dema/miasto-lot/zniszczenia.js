// Lot Bellatorem nad miastem — ZNISZCZENIA (etap 2): budynki miasta na wiązanych wokselach z misji 1
// (`src/3d/woksele/`: solver, kernele obrazu kObraz / kGruz, pył), budzone NA ŻĄDANIE (plan LOD, metoda A).
//
//  - KATALOG: budowle z kupionego generatora (`lz-…`, `ccg-…`) z układu miasta; reszta (cele oblężenia, stare osiedla)
//    zostaje zwykłą instancją GLB bez fizyki.
//  - SZABLONY: wątek budowy (`budowa.worker.js`, wiadomość `szablon`) liczy raz na MODEL woksele z siatki GLB
//    (`szablon.js`: pryzmat kolumn, rama ze stropami, wypiek statyki); kolejka po odległości od okrętu, pilne na żądanie.
//  - PULA: jeden solver (`obrotWiazan` — budynki pod dowolnym kątem, `statekZ` — kadłub Bellatora w 3D) z pustą sceną
//    o pojemności `pojemnosc` węzłów; budynek trafiony (pociskiem, gruzem sąsiada, kadłubem) dopisuje się w swój
//    zakres (`solver.pula.dopisz`), a jego instancja GLB znika w tej samej klatce (`miasto.ukryj`) — rekordy partii
//    i zakresy buforów solvera idą na GPU z najbliższym przebiegiem.
//  - WYPIERANIE (uwaga użytkownika 2026-12-06: „boost — taran po chwili przestaje działać i przelatuje przez budynki”;
//    dawniej pełna pula gasiła tylko budynek starszy niż 20 s, a taran z dopalaczem zapełnia ją w 1–2 s): brak miejsca
//    → ustępuje obudzony budynek najniższej klasy (`klasaWyparcia` w `promien.js`), w klasie najdalszy od okrętu:
//    nietknięty wraca do snu jako instancja GLB (bez zmiany obrazu), ranny poza kadrem zamarza, ranny w kadrze — tylko
//    dla pilniejszej pobudki (spokojny dla strzału i kursu — zamarza, świeży tylko dla budynku tuż przed kadłubem —
//    gaśnie, bo zamrożony w locie wisiałby w powietrzu). Domino budzi wyłącznie kosztem tego, czego zmiana nie widać;
//    poniżej `rezerwa` wolnych węzłów pula sama zwalnia budynki spoza kadru (jeden na krok). Kadr na gruncie podaje
//    strona (`ustawKadr`).
//  - ZAMROŻONY GRUZ (prośba użytkownika 2026-12-06: „tani sposób, żeby gruz został i nie znikał”): wyparty ranny budynek
//    nie gaśnie — kernel `wokZamroz` kopiuje jego węzły (pozycja, rama, dane obrazu, maska osiowa, żar) do magazynu
//    `zamrozone` węzłów (ZAM_VEC4 vec4 na węzeł ~112 B; w puli solvera węzeł to ~840 B), a kawałki i kostki rysują go
//    dalej stamtąd, bez symulacji (stoi tak, jak leżał). Pełny magazyn: znika zamrożony gruz najdalej od okrętu, spoza
//    kadru najpierw. Zamrożony budynek nie bierze już udziału w fizyce (taran, domino, kursor go nie widzą).
//  - KRATERY: trafienie pocisku = krater w punkcie (`dodajKratery`, nosiciel −1) i kratery w głąb wzdłuż lotu
//    (przebicie); błysk i kłąb z puli solvera także na gruncie.
//  - PROMIEŃ KURSORA: śpiące budynki po stronie CPU (kolumny szablonu, `promien.js`), obudzone na GPU (kernele kCel
//    solvera — najbliższy żywy węzeł przy promieniu, odczyt bez czekania klatki).
//  - STOI ALBO PĘKA (jak misja 1; uwagi użytkownika 2026-12-05: „strasznie kruche, nie upadają na boki tylko się
//    kruszą i zawsze lecą w dół, byle uderzenie zawala wieżowiec”): materiał w skali prawdziwych wysokości, zapas
//    wytrzymałości większy, ruch stojącej konstrukcji wolniejszy od progu fali tłumiony; kratery małe (`strzelanie.js`).
//  - PRZEWRÓT: wieża (część szablonu: podest albo wieże — `szablon.js`) ma pulę obrażeń; przy zerze `solver.puscCzesc`
//    tnie ją płaszczyzną na wysokości trafienia (co najmniej dwie warstwy nad podestem) i puszcza z obrotem wokół
//    krawędzi rzutu po stronie upadku (od strzelającego, wzdłuż taranu, w kierunku uderzenia) — leci w całości
//    (fala łamiąca z prędkości względnej) i rozbija się dopiero o grunt albo sąsiada.
//  - DOMINO: co `domino.coKrokow` kroków własny kernel liczy szybkie węzły w pudłach: śpiących sąsiadów (każdy szybki
//    węzeł — pobudka, a obudzony budynek stoi) i stojących wież (tylko węzły ODERWANE z innych części — przewracająca
//    się wieża albo jej gruz; `prog Przewrotu` takich węzłów przewraca wieżę w kierunku ich pędu).
//  - TARAN: kadłub w solverze (pole rzutu i zakres wysokości z mapy wysokości modelu, `kadlub.js`); pęd oddany węzłom
//    wraca do modelu lotu (odczyt z GPU, kilka klatek opóźnienia); budynek na kursie budzi się przed zderzeniem,
//    a wieża w styku z kadłubem przewraca się wzdłuż lotu (cięcie na wysokości spodu kadłuba).
//  - OBRAZ: kawałki siatki GLB w ramach węzłów (`kawalkiBudynkow.js`) — pobudka niewidoczna; kostki tylko wnętrze
//    i przełom (`wokseleObraz.js`).
//  - BUDYNKI GIĘTE (elementy pierzei `lz-pz-…` z zabudowy łukami i kwartałów poziomów 1–2; prośba użytkownika
//    2026-12-07 „Tak, dorób” — zniszczenia także dla budynków giętych): pozycja z `luk` = { kappa, yF, xMin, xMax }
//    i odchyłką gięcia ponad `giecie.tol` to budynek gięty (b.luk, b.kappa, b.yF): szablon na WYGIĘTYCH pozycjach
//    z wątku budowy (`szablon.js`, opcja `giecie`; klucz model + przedział krzywizny `kBin` — odchyłka węzłów ≤ tol),
//    solver z flagą `zginLuk` (zginanie od krzywizny spoczynkowej łuku), rama obrazu i kawałki siatki gięte w spoczynku
//    jak instancja (`wpiszObraz`, `kawalkiBudynkow.js`), geometria po stronie CPU przez odgięcie (`promien.js`: promień
//    kursora, wysokość pod punktem, pudła rzutu — domino, taran; przewrót wieży). Elementy pierzei (także proste) mają
//    kontakt węzłów końców przycięty do szczeliny 0,3 m między elementami (`konce`).
import * as THREE from 'three/webgpu';
import { Fn, If, Return, Loop, instanceIndex, storage, uniform, uint, int, float, vec4, atomicAdd, abs, dot } from 'three/tsl';
import { createWokseleSolver, STATEK_SDF } from '../../src/3d/woksele/solver.js';
import { createWokseleObraz } from '../../src/3d/woksele/obraz.js';
import { PARAMETRY } from '../../src/3d/woksele/budowa.js';
import { szablonBudynku, DX_SZABLONU } from '../../src/3d/woksele/szablon.js';
import { buildHeightMap } from '../../src/3d/ships3d/ships/shipGlb.js';
import { wypieczSkore } from './skoraBudynkow.js';
import { utworzObrazWokseli } from './wokseleObraz.js';
import { utworzKawalki, ZAM_VEC4 } from './kawalkiBudynkow.js';
import { promienBudynku, wysokoscPod, kolizjaKadluba, poleIjk, przydzialPuli, doModelu, zModelu, pudloRzutu, wybierzDoWyparcia, budynekWKadrze } from './promien.js';
import { poleKadluba } from './kadlub.js';
import { METAL_OKRETU } from './szablonOkretu.js';
import { stalNaWypieku } from '../../src/3d/woksele/stal.js';

export const ZNISZCZENIA = Object.freeze({
  // węzłów w puli (budynek lz 1,5–3 tys., centrum do 17 tys.): ~85 budynków kwartału — ślad taranu z dopalaczem przez
  // pół szerokości kadru 5120 × 1440 (~2,3 km) mieści się bez wypierania tego, co widać
  pojemnosc: 262144,
  nKom: 262144,                // siatka kontaktów (potęga 2, hasz komórek)
  g: 400,                      // grawitacja sceny jak w grze (materiał i statyka skalują się z nią)
  dx: DX_SZABLONU,
  krokowNaKlatke: 3,           // kroków solvera na klatkę obrazu najwyżej (przy spadku klatek fizyka zwalnia, nie stoi)
  // Bellator w masach węzła (wieża bazy piratów ~11,7 tys., Atlas dema 30 tys.). Pęd oddany węzłom wraca do lotu jako
  // −Σ Δv / masa. Ciąg W (325 j/s²) i dopalacz (812 j/s²) odrabiają stratę co krok, więc przy 40 tys. i 5 tys. uderzenia
  // nie było czuć (pomiar: 640 j/s przez kwartał — prędkość bez spadku; łącznie ~0,1 mln pędu na kwartał). Przy 2 tys.
  // kwartał na kursie zabiera ~50–100 j/s mimo ciągu; spadek wzdłuż lotu najwyżej do zera (bez odbicia od wielkiej bryły).
  masaKadluba: 2000,
  // OPÓR KONTAKTU (wyczucie tarana): ostry dziób rozpycha węzły na boki, więc pęd wzdłuż lotu prawie nie maleje, a ciąg
  // i tak odrabia stratę. Prędkość okrętu maleje więc dodatkowo jak exp(−opor · N · dt), N — węzłów w styku z kadłubem
  // na podkrok (licznik solvera): przez kwartał (~500 styków) ~30% w 0,3 s, a ciąg W trzyma wtedy ~270 j/s.
  oporKontaktu: 0.0024,
  // MATERIAŁ (nakładka wypieku szablonów i wzorca puli). Skala budynku s = h / 1340 jak dla wysokości miasta (0,35 ≈ 470 m;
  // przy 0,1 z MATERIAL_MIASTA ziarno wychodziło ~1 komórka, progi prędkości ×0,32 — budynek kruszył się w żwir od
  // drgań), zapas wytrzymałości ponad statykę ×5 (fasada ×4; domyślnie 2,8), słaby wstrząs kontaktu (gruz nie kruszy
  // ścian, o które się obija).
  material: Object.freeze({
    skalaBud: 0.35,
    klasy: Object.freeze({
      strop: Object.freeze({ SF: 5, kontaktSzok: 0.08 }),
      kolumna: Object.freeze({ SF: 5, kontaktSzok: 0.08 }),
      fasada: Object.freeze({ SF: 4, kontaktSzok: 0.08 }),
      rdzen: Object.freeze({ SF: 5, kontaktSzok: 0.08 }),
    }),
  }),
  // PRZEWRÓT wieży: obrót startowy [rad/s] (jak PRZEWROT_OM misji 1), cięcie najniżej `ciecieMin` warstw nad podestem
  // i najwyżej `ciecieMaxOdGory` warstw pod wierzchem (wyżej strzał tylko dziurawi wierzch).
  przewrot: Object.freeze({ om: 0.3, ciecieMin: 2, ciecieMaxOdGory: 4 }),
  // PULA OBRAŻEŃ wieży (Tempest 1, Yamato 6 — `strzelanie.js`): węzły części × naWezel w [min, max] — wieża ccg (~440
  // węzłów) wytrzymuje ok. 2–3 s ognia całej baterii (~28 obrażeń/s); wieża szersza niż `maxKolumn` kolumn (bryły „mega”
  // i „centrum” jako jedna grupa) nie przewraca się od ostrzału — tylko dziury.
  pula: Object.freeze({ naWezel: 0.15, min: 30, max: 400, maxKolumn: 90 }),
  // Domino: węzeł szybszy niż `vMin` j./s w pudle śpiącego sąsiada (rzut + `margines`, wysokość + margines); `prog` takich
  // węzłów w jednym odczycie budzi sąsiada (obudzony stoi). Stojąca wieża przewraca się, gdy w jej pudle (nad podestem)
  // jest co najmniej `progPrzewrotu` szybkich węzłów ODERWANYCH z innych części — padająca wieża albo jej gruz; pojedyncze
  // odłamki po kraterach jej nie ruszą (`prog` takich węzłów znaczy wieżę jako ranną — wypieranie). Pudła idą od
  // budynków z najświeższym zdarzeniem (`sloty` — przy kilkudziesięciu obudzonych wieże dawnych budynków zajmowały
  // wszystkie i śpiący sąsiedzi świeżego zderzenia nie mieli pudła); sąsiedzi tylko budynków ze zdarzeniem młodszym niż
  // `wiekMaks` kroków.
  domino: Object.freeze({ coKrokow: 15, zasieg: 420, margines: 12, prog: 6, progPrzewrotu: 40, vMin: 20, sloty: 128, wiekMaks: 3600 }),
  // Taran: zapas pudła pobudki [j.], wyprzedzenie pobudki [s], `blisko` [s] — budynek tak blisko przed kadłubem budzi się
  // nawet kosztem świeżego gruzu w kadrze (inaczej okręt przeleci przez śpiący model); przewrócona kadłubem wieża zabiera
  // okrętowi prędkość × exp(−węzły / (masaKadluba · oporPrzewrotu)) — pchnięcie przewracające (wieża 200 węzłów: ~3%;
  // przewrócone wieże dają mniej styków, więc bez tego okręt przechodził przez kwartał prawie bez hamowania).
  taran: Object.freeze({ zapas: 40, wyprzedzenie: 0.35, blisko: 0.12, oporPrzewrotu: 3 }),
  // WYPIERANIE z pełnej puli (`klasaWyparcia`, `promien.js`): nie młodszy niż `minWiek` kroków solvera, nie w pudle
  // kadłuba przez `laskaTaranu` kroków lotu; „spokojny” — bez zdarzeń od `cisza` kroków; zasięg rzutu w teście kadru
  // + `zapasKadru` [j.]; poniżej `rezerwa` · pojemność wolnych węzłów pula zwalnia budynki spoza kadru (jeden na krok).
  wypieranie: Object.freeze({ minWiek: 60, laskaTaranu: 30, cisza: 360, zapasKadru: 60, rezerwa: 0.2 }),
  kawalkiNaModel: 128,         // instancji kawałków siatki na model (obudzone budynki jednego modelu)
  // BUDYNKI GIĘTE: odchyłka węzłów od prostej bryły ponad `tol` [j.] — budynek gięty, krzywizna szablonu w przedziałach
  // tak wąskich, że węzły szablonu przedziału leżą najwyżej `tol` od dokładnego gięcia instancji (stolica: ~21,3 tys.
  // elementów giętych, ~1200 kluczy szablonów); szablony giętych wypiekane z góry do `zasieg` od okrętu, dalej na żądanie;
  // `szczelina` — odstęp elementów pierzei (kontakt końców).
  giecie: Object.freeze({ tol: 0.1, zasieg: 2000, szczelina: 0.3 }),
  // ZAMROŻONY GRUZ: węzłów w magazynie (~175 budynków kwartału; 7 vec4 na węzeł — ~59 MB na GPU i tyle samo kopii CPU)
  zamrozone: 524288,
  // BEZCZYNNOŚĆ: bez obudzonych budynków solver i kernele obrazu stoją, chyba że od ostatniego trafienia minęło mniej niż
  // tyle kroków (błysk, kłąb i pył z krateru na gruncie dogasają) — w spoczynku zniszczenia nie kosztują CPU kroków
  bezczynnoscPoKrokach: 900,
  // Pył dzielnicy (pyl.js, jak M1 — `pod` i `grunt` 0: pchały pył od osi jednej wieży), większe kłęby: budynki ~2 razy większe niż w próbach M1.
  pyl: Object.freeze({ kwady: 16000, emisja: 0.5, rozmiar: 0.75, alfa: 0.55, sufitPx: 90, lodDuze: [24, 42], pod: 0, grunt: 0, kont: 3, zar: 0.7, zycie: [6, 10], klab: 1.1, klabV: 0.7 }),
});

/** Pudło a × a × h (dwanaście trójkątów) — szablon-wzór stałych sceny puli (te same dx, materiał i g co budynki). */
function pudlo(a, h) {
  const p = [];
  for (const z of [0, h]) for (const y of [-a / 2, a / 2]) for (const x of [-a / 2, a / 2]) p.push(x, y, z);
  const t = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];
  return { pozycje: new Float32Array(p), indeksy: new Uint32Array(t) };
}

const haszI = (a) => { let h = Math.imul(a ^ 0x9e3779b1, 0x85ebca77); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

/**
 * o: { renderer, scena, miasto, U (uniformy materiałów miasta), kompiluj(renderer, scena, kamera) — kompilacja na
 * celu, uwaga(tekst), geometriaKadluba ({ position, index } modelu okrętu, układ modelu), wybuchy (`wybuchyTrafien.js` —
 * wybuch przy przewrocie wieży; opcjonalnie) }.
 */
export async function utworzZniszczenia(o) {
  const { renderer, scena, miasto, U, kompiluj } = o;
  const uwaga = o.uwaga || ((t) => console.warn(t));
  const Z = ZNISZCZENIA;
  const dx = Z.dx;

  // — katalog budowli z fizyką
  const katalog = [];
  const P = miasto.uklad.pozycje;
  const G = Z.giecie;
  const zadania = new Map();     // klucz szablonu → { plik, giecie, konce } (klucz = plik — szablon prostego modelu)
  const _pud = { cx: 0, cy: 0, hx: 0, hy: 0 };
  const _pm = [0, 0];
  for (let i = 0; i < P.length; i++) {
    const plik = miasto.plikPozycji(i);
    if (!plik || !(plik.startsWith('lz-') || plik.startsWith('ccg-'))) continue;
    const m = miasto.modele.get(plik);
    if (!m || !miasto.tekstury(plik)) continue;
    if (!m.geo.boundingBox) m.geo.computeBoundingBox();
    const bb = m.geo.boundingBox;
    const luk = P[i].luk ?? null;
    const konce = luk ? { xMin: luk.xMin, xMax: luk.xMax, szczelina: G.szczelina } : null;
    if (!zadania.has(plik)) zadania.set(plik, { plik, giecie: null, konce });
    // budynek gięty: odchyłka gięcia na rogach rzutu (strzałka frontu + ściśnięcie tyłu) ponad tol, krzywizna w przedziale
    let giety = false, kBin = 0, klucz = plik;
    if (luk) {
      const L = luk.xMax - luk.xMin, gl = bb.max.y - bb.min.y;
      const wsp = (L * L) / 8 + (gl * L) / 2;
      const dk = G.tol / wsp;
      kBin = Math.round(luk.kappa / dk) * dk;
      giety = Math.abs(luk.kappa) * wsp > G.tol && kBin !== 0;
      if (giety) {
        klucz = `${plik}|k${kBin.toPrecision(7)}|y${luk.yF}`;
        if (!zadania.has(klucz)) zadania.set(klucz, { plik, giecie: { kappa: kBin, yF: luk.yF }, konce });
      }
    }
    const b = { id: katalog.length, i, plik, klucz, x: P[i].x, y: P[i].y, obrot: P[i].obrot, r: 0, h: bb.max.z, stan: 'spi', od: -1, n: 0, slot: -1, t0: 0, czeka: false, znak: 0,
      ranny: false, przewrocony: false, tZdarz: 0, taranKrok: -1e9, znakD: 0, zamOd: -1, zamN: 0,
      luk: giety, kappa: giety ? luk.kappa : 0, kBin: giety ? kBin : 0, yF: luk ? luk.yF : 0 };
    // promień rzutu wokół (x, y): budynek gięty — z wygiętego obrysu (środek rzutu odchodzi od (x, y) o strzałkę łuku)
    pudloRzutu(b, bb.min.x, bb.min.y, bb.max.x, bb.max.y, _pud);
    b.r = giety ? Math.hypot(_pud.cx - b.x, _pud.cy - b.y) + Math.hypot(_pud.hx, _pud.hy)
      : Math.hypot(Math.max(-bb.min.x, bb.max.x), Math.max(-bb.min.y, bb.max.y));
    katalog.push(b);
  }
  /** Szablony budynku gotowe do pobudki: prosty model (kawałki siatki, kolumny) i — budynek gięty — szablon przedziału. */
  const szablonGotowy = (b) => szablony.has(b.plik) && szablony.has(b.klucz);
  const pliki = [...new Set(katalog.map((b) => b.plik))].sort();
  if (!pliki.length) throw new Error('brak budowli generatora (lz / ccg) w układzie — zniszczenia wyłączone');
  // siatka katalogu: komórka 300 m, budynek w komórkach swojego koła
  const KOM = 300;
  const siatka = new Map();
  const klucz = (a, b) => a * 100003 + b;
  for (const b of katalog) {
    for (let a = Math.floor((b.x - b.r) / KOM); a <= Math.floor((b.x + b.r) / KOM); a++) {
      for (let c = Math.floor((b.y - b.r) / KOM); c <= Math.floor((b.y + b.r) / KOM); c++) {
        const k = klucz(a, c);
        if (!siatka.has(k)) siatka.set(k, []);
        siatka.get(k).push(b);
      }
    }
  }
  let znak = 0;
  /** Budynki w kole (x, y, R) — każdy raz (znak przebiegu). */
  function wKole(x, y, R, out) {
    out.length = 0;
    znak++;
    for (let a = Math.floor((x - R) / KOM); a <= Math.floor((x + R) / KOM); a++) {
      for (let c = Math.floor((y - R) / KOM); c <= Math.floor((y + R) / KOM); c++) {
        const l = siatka.get(klucz(a, c));
        if (!l) continue;
        for (const b of l) {
          if (b.znak === znak) continue;
          b.znak = znak;
          const ex = b.x - x, ey = b.y - y;
          if (ex * ex + ey * ey <= (R + b.r) * (R + b.r)) out.push(b);
        }
      }
    }
    return out;
  }

  // — skóra: atlas widoków modeli (pod kurtyną)
  const atlas = await wypieczSkore(renderer, pliki.map((n) => ({ nazwa: n, geo: miasto.modele.get(n).geo, tekstury: miasto.tekstury(n), raport: miasto.modele.get(n).raport })), kompiluj);

  // — solver, kernele obrazu, pula
  const C = Z.pojemnosc;
  // PRÓBA „OKRĘT NA WOKSELACH” (`o.cele` — panel „Cel”, `celeOkretow.js`): solver z ramami okrętów-celów (kotwice jadą
  // z pozą celu); bez celów solver jak dotąd (bez kernela ram)
  // BUDOWLA POKAZOWA (`o.budowla` — panel „Budowla pokazowa”, `budowlaStalowa.js`): stal = klasy ciągliwe solvera (flaga
  // `ciagliwe`, rzędy 12–17 tabeli z wzoru puli) — tylko na stronie z budowlą stalową; beton i strona bez budowli jak dotąd
  const STAL_W_PULI = o.budowla?.material === 'stal';
  const solver = createWokseleSolver({ maxNodes: C, par: { ...PARAMETRY, nKom: Z.nKom }, obrotWiazan: true, statek: true, statekZ: true, zginLuk: true, ...(o.cele ? { ramy: 16 } : {}), ...(STAL_W_PULI ? { ciagliwe: true } : {}) });
  // DODATKI w tej samej puli (nie są w `zyjace`, pula ich nie wypiera): cele okrętów, budowla pokazowa — wspólne haki
  // (krok, trafienie, promień kursora, kadłub gracza, pęd taranu, kernele po kroku, rozgrzewka, odbudowa, stan)
  let cele = null, budowla = null;
  const dodatki = [];
  const dodatkiAktywne = () => { for (const d of dodatki) if (d.aktywne()) return true; return false; };
  const kamAtrapa = new THREE.PerspectiveCamera(40, 1, 1, 1e5);
  const obraz = createWokseleObraz({ solver, camera: kamAtrapa, ...(solver.ramy ? { ramy: solver.ramy.wezel } : {}) });
  // cele okrętów (`o.cele`): klasa „dysk” w tabeli puli = metal okrętu (budynki miasta jej nie używają)
  const wzor0 = szablonBudynku({ ...pudlo(40, 60), dx, g: Z.g, nakladka: o.cele ? { ...Z.material, klasy: { ...Z.material.klasy, dysk: METAL_OKRETU } } : Z.material, klucz: 'wzor-puli' }).w;
  const wzor = STAL_W_PULI ? stalNaWypieku(wzor0) : wzor0;
  solver.pula.wczytaj(wzor, C);
  solver.ustawPlan({ czasy: null, kratery: [], pchniecia: [] });
  // jak gra (wGrze.zaladuj): fala łamiąca w bryle oderwanej od kotwic z prędkości WZGLĘDNEJ („sam fakt, że leci, nie
  // rozczłonkowuje”) i STOI ALBO PĘKA — ruch konstrukcji połączonej z kotwicami wolniejszy od progu fali tłumiony
  // (bez tego budynek pod ostrzałem drgał i kruszył się od drgań)
  {
    const uU = solver.uniformy;
    uU.uFalaWzgl.value = 1;
    if (uU.uFalaV2.value < 1e29) uU.uLepV2.value = Math.max(uU.uLepV2.value, uU.uFalaV2.value);
  }
  obraz.wczytaj({ n: 0, dx, gruntZ: 0, flagi: new Uint32Array(0), ziarnoW: new Int32Array(0), pos: new Float32Array(0) }, { pyl: Z.pyl });
  const KObraz = obraz.kernele.kObraz, KPylEm = obraz.kernele.kPylEmisja;
  // magazyn zamrożonego gruzu (ZAMROŻONY GRUZ w nagłówku): ZAM_VEC4 vec4 na węzeł; kopia CPU zostaje martwa (w = −1) —
  // zgaszenie zakresu to wysyłka tego zakresu z kopii, a dane żywe pisze tylko kernel na GPU
  const CZ = Z.zamrozone;
  const zamDane = new Float32Array(4 * ZAM_VEC4 * CZ);
  for (let f = 0; f < CZ; f++) zamDane[4 * ZAM_VEC4 * f + 3] = -1;
  const aZam = new THREE.StorageInstancedBufferAttribute(zamDane, 4);
  const ow = utworzObrazWokseli({ solver, obraz, atlas, U, dx, modeleMax: Math.max(32, pliki.length), zamrozone: aZam });
  scena.add(ow.bryly, ow.gruz, ow.pyl);
  const kaw = utworzKawalki({ solver, obraz, miasto, U, pliki, cap: Z.kawalkiNaModel, zamrozone: aZam });
  for (const m of kaw.siatki) scena.add(m);

  const AO = obraz.atrybuty;
  const doWysylki = (a, start, count) => { if (count > 0) { a.addUpdateRange(start, count); a.needsUpdate = true; } };
  // dwa ostatnie węzły puli zawsze martwe: instancje rozgrzewki i dotyku siatek kawałków (`kawalkiBudynkow.js`)
  const przydzial = przydzialPuli(C - 2);
  const zyjace = [];
  const sloty = new Set();
  let zakres = 0;
  function odswiezZakres() {
    zakres = przydzial.szczyt;
    const k = solver.pula.ustawZakres(zakres);
    KObraz.setCount(k);
    KPylEm.setCount(k);
    kDomino.setCount(k);
    ow.ustawZakres(zakres);
  }

  // — kernele własne: domino. Pudło na slot: A = (środek x, y, cos, sin obrotu), B = (pół szerokości, pół długości,
  //   z od, z do), C = (od, do — węzły części pudła, rodzaj: 0 pobudka śpiącego, 1 przewrót stojącej wieży, 0).
  //   Liczniki (int, atomiki): [ile, Σ vx · 10, Σ vy · 10, Σ z] — rodzaj 0 liczy każdy szybki węzeł, rodzaj 1 tylko
  //   szybkie węzły ODERWANE (etykieta = limit oderwania) spoza swojej części.
  const D = Z.domino;
  const aDomPudla = new THREE.StorageInstancedBufferAttribute(new Float32Array(12 * D.sloty), 4);
  const aDomTraf = new THREE.StorageInstancedBufferAttribute(new Int32Array(4 * D.sloty), 1);
  const uDomN = uniform(0, 'uint').setName('uMwDomN');
  const wWezDom = storage(solver.atrybuty.wez, 'vec4', 3 * C).setName('wokWez').toReadOnly();
  const wStanDom = storage(solver.atrybuty.stan, 'vec4', 4 * C).setName('wokStan').toReadOnly();
  const wPudlaR = storage(aDomPudla, 'vec4', 3 * D.sloty).setName('wokDomPudla').toReadOnly();
  const wTrafA = storage(aDomTraf, 'int', 4 * D.sloty).setName('wokDomTraf').toAtomic();
  const wTrafW = storage(aDomTraf, 'int', 4 * D.sloty).setName('wokDomTraf');
  const uCapDom = solver.uniformy.uCap;
  const kDomino = Fn(() => {
    const i = instanceIndex;
    const p = vec4(wWezDom.element(uint(3).mul(i))).toVar();
    If(p.w.lessThan(0), () => { Return(); });
    const v = vec4(wWezDom.element(uint(3).mul(i).add(uint(1)))).toVar();
    If(dot(v.xyz, v.xyz).lessThan(D.vMin * D.vMin), () => { Return(); });
    const oderwany = float(wStanDom.element(i).z).greaterThanEqual(uCapDom).toVar();
    const fi = float(i).toVar();
    Loop({ start: uint(0), end: uDomN, type: 'uint', condition: '<', name: 'bd' }, ({ bd }) => {
      const A = vec4(wPudlaR.element(uint(3).mul(bd))).toVar();
      const B = vec4(wPudlaR.element(uint(3).mul(bd).add(uint(1)))).toVar();
      const Cc = vec4(wPudlaR.element(uint(3).mul(bd).add(uint(2)))).toVar();
      const ex = float(p.x.sub(A.x)).toVar(), ey = float(p.y.sub(A.y)).toVar();
      const lx = ex.mul(A.z).add(ey.mul(A.w)), ly = ey.mul(A.z).sub(ex.mul(A.w));
      If(abs(lx).lessThan(B.x).and(abs(ly).lessThan(B.y)).and(p.z.greaterThanEqual(B.z)).and(p.z.lessThan(B.w)), () => {
        const obcy = fi.lessThan(Cc.x).or(fi.greaterThanEqual(Cc.y));
        If(Cc.z.lessThan(0.5).or(oderwany.and(obcy)), () => {
          const b4 = uint(4).mul(bd);
          atomicAdd(wTrafA.element(b4), int(1));
          atomicAdd(wTrafA.element(b4.add(uint(1))), int(v.x.mul(10)));
          atomicAdd(wTrafA.element(b4.add(uint(2))), int(v.y.mul(10)));
          atomicAdd(wTrafA.element(b4.add(uint(3))), int(p.z));
        });
      });
    });
  })().compute(C).setName('wokDomino');
  const kDominoZeruj = Fn(() => {
    If(instanceIndex.lessThan(uint(4 * D.sloty)), () => { wTrafW.element(instanceIndex).assign(int(0)); });
  })().compute(4 * D.sloty).setName('wokDominoZeruj');

  // — kernel zamrożenia: węzły [od, od + n) puli → magazyn [do, do + n): pozycja (w), rama ×3, dane obrazu ×2,
  //   (maska osiowa — bity 0–5, żar, 0, 0); prędkość nie idzie (gruz stoi)
  const uZamOd = uniform(0, 'uint').setName('uMwZamOd');
  const uZamDo = uniform(0, 'uint').setName('uMwZamDo');
  const uZamN = uniform(0, 'uint').setName('uMwZamN');
  const wMaskaZ = storage(solver.atrybuty.maska, 'uint', 2 * C).setName('wokMaska').toReadOnly();
  const wZarZ = storage(solver.atrybuty.zar, 'float', C).setName('wokZar').toReadOnly();
  const wRamaZ = storage(AO.rama, 'vec4', 3 * C).setName('wokRama').toReadOnly();
  const wDaneZ = storage(AO.dane, 'vec4', AO.dane.count).setName('wokDane').toReadOnly();
  const wZamW = storage(aZam, 'vec4', ZAM_VEC4 * CZ).setName('wokZamrozone');
  const kZamroz = Fn(() => {
    If(instanceIndex.greaterThanEqual(uZamN), () => { Return(); });
    const s = uint(uZamOd.add(instanceIndex)).toVar();
    const s3 = uint(s.mul(uint(3))).toVar();
    const d = uint(uZamDo.add(instanceIndex).mul(uint(ZAM_VEC4))).toVar();
    wZamW.element(d).assign(wWezDom.element(s3));
    wZamW.element(d.add(uint(1))).assign(wRamaZ.element(s3));
    wZamW.element(d.add(uint(2))).assign(wRamaZ.element(s3.add(uint(1))));
    wZamW.element(d.add(uint(3))).assign(wRamaZ.element(s3.add(uint(2))));
    wZamW.element(d.add(uint(4))).assign(wDaneZ.element(s.mul(uint(2))));
    wZamW.element(d.add(uint(5))).assign(wDaneZ.element(s.mul(uint(2)).add(uint(1))));
    wZamW.element(d.add(uint(6))).assign(vec4(float(wMaskaZ.element(s).bitAnd(uint(63))), wZarZ.element(s), 0, 0));
  })().compute(64).setName('wokZamroz');

  // — kadłub okrętu w solverze (pole rzutu + zakres wysokości)
  let kadlub = null;
  if (o.geometriaKadluba) {
    try {
      const g = o.geometriaKadluba;
      const mapa = buildHeightMap(g.position, g.index, 3);
      const pk = poleKadluba(mapa, { szer: STATEK_SDF.szer, wys: STATEK_SDF.wys });
      solver.statek.ksztalt(pk.pole);
      kadlub = { ...pk, aktywny: false, czyta: false, ped: 0, styki: 0, pokolenie: 0, kontakt: 0, krokiOdczytu: 0 };
      solver.statek.ustaw({ aktywny: false, h: [pk.hx, pk.hy, pk.hz], mu: 0.3 });
    } catch (e) { uwaga(`taran: pole kadłuba — ${e.message}`); }
  }

  // — szablony: wątek budowy, kolejka po priorytecie; `poSzablonie` — (plik, szablon) po każdym gotowym (dalekie miasto)
  // Klucz szablonu: plik (prosty model) albo plik + przedział krzywizny (budynek gięty, `zadania` w katalogu).
  const szablony = new Map();
  const poSzablonie = [];
  const kolejka = [];            // klucze szablonów do zbudowania (pilne z przodu)
  const wToku = new Set();
  const bledy = [];
  let watek = null;
  try {
    watek = new Worker(new URL('../../src/3d/woksele/budowa.worker.js', import.meta.url), { type: 'module' });
  } catch (e) { uwaga(`zniszczenia: wątek budowy — ${e.message}`); }
  const czasy = [];
  function wyslijNastepny() {
    if (!watek || wToku.size) return;
    const klucz = kolejka.shift();
    if (!klucz) return;
    const zad = zadania.get(klucz);
    const m = miasto.modele.get(zad.plik);
    const pos = m.geo.getAttribute('position').array.slice();
    const ind = m.geo.index ? m.geo.index.array.slice() : null;
    // szablon gięty bez siatki kawałków (kawałki są z prostego modelu — ta sama kolejność węzłów)
    const nor = zad.giecie ? null : m.geo.getAttribute('normal')?.array.slice() ?? null;
    const tex = zad.giecie ? null : m.geo.getAttribute('uv')?.array.slice() ?? null;
    wToku.add(klucz);
    const przenies = [pos.buffer, ...(ind ? [ind.buffer] : []), ...(nor ? [nor.buffer] : []), ...(tex ? [tex.buffer] : [])];
    watek.postMessage({ szablon: { klucz, pozycje: pos, indeksy: ind, normalne: nor, uv: tex, dx, g: Z.g, nakladka: Z.material, giecie: zad.giecie, konce: zad.konce } }, przenies);
  }
  if (watek) {
    watek.onmessage = ({ data }) => {
      if (!data?.szablon) return;
      const klucz = data.szablon;
      wToku.delete(klucz);
      if (data.blad) { bledy.push(`${klucz}: ${data.blad.split('\n')[0]}`); uwaga(`szablon ${klucz}: ${data.blad.split('\n')[0]}`); }
      else {
        const sz = data.wynik;
        const plik = zadania.get(klucz)?.plik ?? klucz;
        sz.slotModelu = atlas.slot.get(plik) ?? 0;
        szablony.set(klucz, sz);
        if (klucz === plik) {
          kaw.ustawSiatke(plik, sz.siatka);
          for (const f of poSzablonie) f(plik, sz);
        }
        czasy.push(Math.round(sz.czasMs));
        // budynki trafione przed szablonem budzą się teraz (bez krateru — następne strzały już trafiają w woksele)
        for (const b of katalog) if (b.czeka && b.plik === plik && szablonGotowy(b)) { b.czeka = false; obudz(b, 2); }
      }
      wyslijNastepny();
    };
    watek.onerror = (e) => { bledy.push(`wątek: ${e.message}`); uwaga(`zniszczenia: wątek budowy — ${e.message}`); };
  }
  /**
   * Kolejka szablonów od modeli najbliżej punktu (x, y) — raz, na starcie: najpierw proste modele, potem szablony
   * budynków giętych nie dalej niż `giecie.zasieg` (dalsze — na żądanie, `pilneB`).
   */
  function zaplanuj(x, y) {
    const odl = new Map(), odlG = new Map();
    for (const b of katalog) {
      const d = Math.hypot(b.x - x, b.y - y);
      if (!odl.has(b.plik) || d < odl.get(b.plik)) odl.set(b.plik, d);
      if (b.luk && d <= G.zasieg && (!odlG.has(b.klucz) || d < odlG.get(b.klucz))) odlG.set(b.klucz, d);
    }
    kolejka.length = 0;
    kolejka.push(...[...odl.keys()].filter((p) => !szablony.has(p)).sort((p, q) => odl.get(p) - odl.get(q)));
    kolejka.push(...[...odlG.keys()].filter((p) => !szablony.has(p)).sort((p, q) => odlG.get(p) - odlG.get(q)));
    wyslijNastepny();
  }
  function pilne(klucz) {
    if (szablony.has(klucz) || wToku.has(klucz)) return;
    const k = kolejka.indexOf(klucz);
    if (k > 0) kolejka.splice(k, 1);
    if (k !== 0) kolejka.unshift(klucz);
    wyslijNastepny();
  }
  /** Szablony budynku b na początek kolejki (gięty: szablon przedziału, prosty model — przed nim). */
  const pilneB = (b) => { if (b.klucz !== b.plik) pilne(b.klucz); pilne(b.plik); };

  // — dane obrazu węzłów budynku (układ miasta w buforach obraz.js). Pozycja w danych obrazu to pozycja w PROSTYM modelu
  //   (kawałki siatki i skóra liczą się w układzie modelu); rama w spoczynku: obrót budynku, a w budynku giętym pochodna
  //   gięcia w węźle — obrót o κ·x i skala s = 1 − κ·(y − yF) wzdłuż frontu (kObraz liczy z sąsiadów to samo, kolumny
  //   ramy z ograniczeniem długości 0,55–1,25). kObraz liczy potem ramę z sąsiadów (cięciwy, osie bez wiązań z iloczynu),
  //   więc budynek gięty niesie w danych obrazu maskę wiązań osiowych węzła w spoczynku (dane[2i + 1].z, w mieście
  //   wolne) — kawałki odtwarzają z niej ramę spoczynkową dokładnie (`kawalkiBudynkow.js`).
  function wpiszObraz(sz, od, b) {
    const w = sz.w, n = w.n, pm = sz.posModelu ?? w.pos;
    const dane = AO.dane.array, rama = AO.rama.array;
    const ton = 0.9 + 0.2 * haszI(b.i + 77);
    const szP = szablony.get(b.plik) ?? sz;
    const maKaw = kaw.ma(b.plik) ? szP.siatka?.maKawalek : null;
    const kB = b.luk ? b.kBin : 0;
    for (let q = 0; q < n; q++) {
      const i = od + q, d0 = 8 * i, r0 = 12 * i;
      dane[d0] = pm[3 * q]; dane[d0 + 1] = pm[3 * q + 1]; dane[d0 + 2] = pm[3 * q + 2]; dane[d0 + 3] = sz.slotModelu;
      // bity ścian: brzeg pryzmatu (0–5), węzeł z kawałkiem siatki modelu (6) — `wokseleObraz.js`
      dane[d0 + 4] = sz.zewn[q] | (maKaw && maKaw[q] ? 64 : 0); dane[d0 + 5] = ton; dane[d0 + 6] = kB ? w.maska[q] & 63 : 0; dane[d0 + 7] = w.flagi[q];
      const a = b.obrot + kB * pm[3 * q];
      const sk = kB ? Math.min(1.25, Math.max(0.55, 1 - kB * (pm[3 * q + 1] - b.yF))) : 1;
      const c = Math.cos(a), s = Math.sin(a);
      rama[r0] = c * sk; rama[r0 + 1] = s * sk; rama[r0 + 2] = 0; rama[r0 + 3] = 0;
      rama[r0 + 4] = -s; rama[r0 + 5] = c; rama[r0 + 6] = 0; rama[r0 + 7] = 0;
      rama[r0 + 8] = 0; rama[r0 + 9] = 0; rama[r0 + 10] = 1; rama[r0 + 11] = 0;
    }
    doWysylki(AO.dane, 8 * od, 8 * n);
    doWysylki(AO.rama, 12 * od, 12 * n);
  }

  const stat = { obudzone: 0, zgaszone: 0, uspione: 0, zamrozone: 0, zamrozoneZgaszone: 0, wyparte: [0, 0, 0, 0], pelna: 0, przeloty: 0, kratery: 0, strzaly: 0, domino: 0, taran: 0, pobudkiCzekaja: 0, odczyty: 0, bezczynne: 0, przewroty: 0, przewrotyDomino: 0, przewrotyTaran: 0 };
  // okręt (ostatni krok lotu) i kadr na gruncie (strona, `ustawKadr`) — wypieranie: najdalej od okrętu, poza kadrem najpierw
  const statek = [0, 0];
  let kadr = null;
  let krokLotu = 0;
  const W = Z.wypieranie;
  const _wyb = { k: -1, klasa: -1 };
  /** Zdarzenie w budynku (krater, styk kadłuba, gruz, przewrót): ranny — przy wypieraniu gaśnie zamiast wracać do snu. */
  const zdarzenie = (b) => { b.ranny = true; b.tZdarz = solver.fKlatka; };
  const P_ = Z.pula;
  /** Stan części obudzonego budynku: pula obrażeń wieży (przewrót przy zerze), przewrócona. */
  const stanCzesci = (sz) => sz.czesci.map((c) => {
    const przewracalna = c.rodzaj === 'wieza' && c.kt - c.kb > Z.przewrot.ciecieMin + Z.przewrot.ciecieMaxOdGory && c.kolumn <= P_.maxKolumn;
    return { ...c, pula: Math.min(P_.max, Math.max(P_.min, c.n * P_.naWezel)), przewracalna, przewrocona: false };
  });

  /**
   * Budzi budynek: węzły szablonu w pulę, dane obrazu, instancja GLB schowana. Zwraca true, gdy żyje. Brak miejsca →
   * wypieranie do klasy `maxKlasa` (`klasaWyparcia`): 1 — tylko to, czego zmiana nie widać (domino), 2 — także spokojny
   * gruz w kadrze (strzał, kurs taranu), 3 — także świeży (budynek tuż przed kadłubem).
   */
  function obudz(b, maxKlasa = 1) {
    if (b.stan === 'zyje') return true;
    if (b.stan !== 'spi') return false;
    // budynek gięty: szablon przedziału krzywizny (wypiek na wygiętych pozycjach), a kawałki siatki — z prostego modelu
    const sz = szablony.get(b.klucz);
    if (!sz || !szablony.has(b.plik)) { if (!b.czeka) stat.pobudkiCzekaja++; b.czeka = true; pilneB(b); return false; }
    const n = sz.w.n;
    let od = przydzial.zajmij(n);
    while (od < 0) {
      if (!wyprzyj(maxKlasa)) { stat.pelna++; uwaga('zniszczenia: pula pełna'); return false; }
      od = przydzial.zajmij(n);
    }
    let slot = 0;
    while (sloty.has(slot)) slot++;
    sloty.add(slot);
    const { oi, oj, og } = poleIjk(slot);
    solver.pula.dopisz(sz, { od, x: b.x, y: b.y, kat: b.obrot, oi, oj, og });
    wpiszObraz(sz, od, b);
    miasto.ukryj(b.i, true);
    b.stan = 'zyje'; b.od = od; b.n = n; b.slot = slot; b.t0 = solver.fKlatka; b.sz = sz;
    b.ranny = false; b.przewrocony = false; b.tZdarz = solver.fKlatka;
    b.czesci = stanCzesci(sz);
    kaw.dodaj(b);
    zyjace.push(b);
    stat.obudzone++;
    odswiezZakres();
    return true;
  }
  /**
   * Wypiera jeden obudzony budynek (klasa ≤ `maxKlasa`, najdalszy od okrętu; `pozaKadrem` — tylko spoza kadru): węzły
   * wracają do puli; nietknięty wraca do snu (instancja GLB jak przed pobudką), ranny zamarza (ZAMROŻONY GRUZ), a świeży
   * w kadrze (klasa 3 — jeszcze leci) gaśnie.
   */
  function wyprzyj(maxKlasa, pozaKadrem = false) {
    wybierzDoWyparcia(zyjace, solver.fKlatka, krokLotu, statek, kadr, W, maxKlasa, pozaKadrem, _wyb);
    if (_wyb.k < 0) return false;
    const los = zwolnijBudynek(_wyb.k, _wyb.klasa === 0 ? 'sen' : _wyb.klasa <= 2 ? 'zamroz' : 'zgas');
    if (los === 'sen') stat.uspione++; else if (los === 'zamroz') stat.zamrozone++; else stat.zgaszone++;
    stat.wyparte[_wyb.klasa]++;
    return true;
  }
  /**
   * Obudzony budynek `zyjace[k]` oddaje węzły puli. `los`: 'sen' — wraca do snu (instancja GLB jak przed pobudką),
   * 'zamroz' — węzły do magazynu zamrożonego gruzu (obraz zostaje; brak miejsca — gaśnie), 'zgas' — gaśnie (bez obrazu).
   * Zwraca to, co się stało.
   */
  function zwolnijBudynek(k, los) {
    const b = zyjace[k];
    // zamrożenie PRZED zwolnieniem zakresu: kernel kopiuje węzły z puli (kolejka GPU: kopia, potem wysyłki zwolnienia
    // i dopisania nowego budynku w ten zakres)
    const zam = los === 'zamroz' && zamroz(b);
    solver.pula.zwolnij(b.od, b.n);
    przydzial.zwolnij(b.od);
    sloty.delete(b.slot);
    zyjace.splice(k, 1);
    if (los === 'sen') { kaw.usun(b); miasto.ukryj(b.i, false); b.stan = 'spi'; b.czesci = null; b.sz = null; }
    else if (zam) { b.stan = 'zamrozony'; kaw.przepisz(b); }
    else { kaw.usun(b); b.stan = 'zgaszony'; }
    b.od = -1; b.n = 0; b.slot = -1;
    odswiezZakres();
    if (zam) odswiezZam();
    return los === 'sen' ? 'sen' : zam ? 'zamroz' : 'zgas';
  }

  // — ZAMROŻONY GRUZ: przydział w magazynie, budynki zamrożone (kolejność zamrożenia)
  let przydzialZam = przydzialPuli(CZ);
  const zamrozoneB = [];
  let zakresZam = 0;
  function odswiezZam() { zakresZam = przydzialZam.szczyt; ow.ustawZakres(zakres, zakresZam); }
  /** Węzły budynku b z puli → magazyn (kernel na GPU). Pełny magazyn — najpierw gaśnie najdalszy zamrożony. */
  function zamroz(b) {
    let fod = przydzialZam.zajmij(b.n);
    while (fod < 0) {
      if (!wyrzucZamrozony()) return false;
      fod = przydzialZam.zajmij(b.n);
    }
    uZamOd.value = b.od; uZamDo.value = fod; uZamN.value = b.n;
    kZamroz.setCount(b.n);
    renderer.compute(kZamroz);
    b.zamOd = fod; b.zamN = b.n;
    zamrozoneB.push(b);
    return true;
  }
  /** Pełny magazyn: gaśnie zamrożony gruz najdalej od okrętu — spoza kadru najpierw. */
  function wyrzucZamrozony() {
    let k = -1, kl = 2, dMax = -1;
    for (let q = 0; q < zamrozoneB.length; q++) {
      const b = zamrozoneB[q];
      const w = budynekWKadrze(kadr, b, (b.przewrocony ? b.h : 0) + W.zapasKadru) ? 1 : 0;
      const ex = b.x - statek[0], ey = b.y - statek[1], d = ex * ex + ey * ey;
      if (k < 0 || w < kl || (w === kl && d > dMax)) { k = q; kl = w; dMax = d; }
    }
    if (k < 0) return false;
    const b = zamrozoneB[k];
    zamrozoneB.splice(k, 1);
    zgasZamrozony(b);
    stat.zamrozoneZgaszone++;
    odswiezZam();
    return true;
  }
  /** Zamrożony gruz budynku b gaśnie: zakres magazynu martwy, kawałki bez instancji, przydział zwolniony, stan 'zgaszony'. */
  function zgasZamrozony(b) {
    przydzialZam.zwolnij(b.zamOd);
    // węzły martwe: wysyłka zakresu z kopii CPU magazynu (tam zawsze w = −1)
    doWysylki(aZam, 4 * ZAM_VEC4 * b.zamOd, 4 * ZAM_VEC4 * b.zamN);
    kaw.usun(b);
    b.zamOd = -1; b.zamN = 0;
    b.stan = 'zgaszony';
  }
  /**
   * Zamrożony gruz pod kulą wybuchu (sesja bomb: woła co klatkę z promieniem tego, co kula zakrywa): każdy budynek
   * w stanie 'zamrozony' ze środkiem bliżej niż r od (x, y) gaśnie. Zwraca liczbę.
   */
  function zgasZamrozone({ x, y, r }) {
    const r2 = r * r;
    let n = 0;
    for (let q = zamrozoneB.length - 1; q >= 0; q--) {
      const b = zamrozoneB[q];
      const ex = b.x - x, ey = b.y - y;
      if (ex * ex + ey * ey >= r2) continue;
      zamrozoneB.splice(q, 1);
      zgasZamrozony(b);
      n++;
    }
    if (n) { stat.zamrozoneZgaszone += n; odswiezZam(); }
    return n;
  }

  /** Budynek, w którego kolumnie leży punkt (x, y, z) z zapasem `m` — śpiący z gotowym szablonem albo z pudła modelu. */
  const _kand = [];
  function budynekPod(x, y, z, m = 6) {
    for (const b of wKole(x, y, 2, _kand)) {
      if (b.stan !== 'spi') continue;
      const sz = szablony.get(b.plik);
      const H = sz ? wysokoscPod(sz, b, x, y) : (Math.hypot(b.x - x, b.y - y) < 0.7 * b.r ? b.h : 0);
      if (H > 0 && z <= H + m) return b;
    }
    return null;
  }

  /** Obudzony budynek, w którego kolumnie leży punkt (x, y, z) z zapasem `m`. */
  function zyjacyPod(x, y, z, m = 8) {
    for (const b of wKole(x, y, 2, _kand)) {
      if (b.stan !== 'zyje') continue;
      const H = wysokoscPod(b.sz, b, x, y);
      if (H > 0 && z <= H + m) return b;
    }
    return null;
  }

  const _m = [0, 0];
  /** Część budynku b w punkcie świata (x, y, z): wieża swojej kolumny nad jej podestem, inaczej podest (null — poza rzutem). */
  function czescPod(b, x, y, z) {
    const sz = b.sz;
    doModelu(b, x, y, _m);
    const i = Math.floor((_m[0] - sz.gx0) / sz.dx), j = Math.floor((_m[1] - sz.gy0) / sz.dx);
    if (i < 0 || j < 0 || i >= sz.nx || j >= sz.ny) return null;
    const t = sz.kolCzesc[j * sz.nx + i];
    const k = Math.floor(z / sz.dx);
    for (const c of b.czesci) if (c.wieza === t && t >= 0 && k >= c.kb) return c;
    return b.czesci.find((c) => c.rodzaj === 'podest') ?? null;
  }

  /**
   * PRZEWRÓT części c (wieży) budynku b w kierunku (fx, fy) [świat]: cięcie płaszczyzną na warstwie trafienia zCięcia
   * (najniżej `ciecieMin` warstw nad podestem, najwyżej `ciecieMaxOdGory` pod wierzchem), oś obrotu na krawędzi rzutu
   * wieży po stronie upadku, obrót `przewrot.om` (`solver.puscCzesc`: część nad cięciem oderwana od kotwic, bez
   * sprężenia, z prędkością ω × (x − oś)). Zwraca true, gdy wieża ruszyła.
   */
  function przewroc(b, c, fx, fy, zCiecia) {
    if (!c || !c.przewracalna || c.przewrocona || b.stan !== 'zyje') return false;
    const l = Math.hypot(fx, fy);
    if (l < 1e-6) { fx = 1; fy = 0; } else { fx /= l; fy /= l; }
    const sz = b.sz, d = sz.dx, P = Z.przewrot;
    const kc = Math.max(c.kb + P.ciecieMin, Math.min(Math.floor(zCiecia / d), c.kt - P.ciecieMaxOdGory));
    const zMin = kc * d;
    // kierunek upadku w układzie modelu, rzut wieży (komórki i0…i1, j0…j1); budynek gięty — w lokalnym obrocie łuku
    // w środku wieży (obrót + κ·x), punkty modelu do świata przez gięcie (`zModelu`)
    const wx = (c.i1 - c.i0 + 1) * d, wy = (c.j1 - c.j0 + 1) * d;
    const cxm = sz.gx0 + ((c.i0 + c.i1 + 1) * d) / 2, cym = sz.gy0 + ((c.j0 + c.j1 + 1) * d) / 2;
    const katL = b.obrot + (b.luk ? b.kappa * cxm : 0);
    const cs = Math.cos(katL), sn = Math.sin(katL);
    const lx = cs * fx + sn * fy, ly = -sn * fx + cs * fy;
    const sk = 0.5 / Math.max(Math.abs(lx) / wx, Math.abs(ly) / wy, 1e-9);
    const pxm = cxm + lx * sk, pym = cym + ly * sk;
    zModelu(b, pxm, pym, _pm);
    const piv = [_pm[0], _pm[1], zMin];
    solver.puscCzesc(renderer, { od: b.od + c.start, n: c.n, zMin, piv, om: [-fy * P.om, fx * P.om, 0] });
    c.przewrocona = true;
    b.przewrocony = true;
    zdarzenie(b);
    stat.przewroty++;
    // obraz: duży wybuch u podstawy po stronie przeciwnej upadkowi i kurz dookoła cięcia (`wybuchyTrafien.js`)
    if (o.wybuchy) {
      zModelu(b, cxm, cym, _pm);
      o.wybuchy.przewrot(_pm[0], _pm[1], zMin + 0.5 * d, 0.5 * Math.hypot(wx, wy), fx, fy);
    }
    // pęknięcie u podstawy: błyski i kłęby po stronie przeciwnej upadkowi (rozrywane włókna), bez wycinania kolumn
    const bxm = cxm - lx * sk * 0.9, bym = cym - ly * sk * 0.9;
    zModelu(b, bxm, bym, _pm);
    const bx = _pm[0], by = _pm[1];
    solver.dodajKratery([
      { f: 1, nos: -1, x: bx, y: by, z: zMin + 0.5 * d, r: 0.6 * d, rdzen: 0.2, rS: 1, J: 0, tau: 0.08, rP: d, dz: 0, usunStojace: false, rodz: 'mala' },
      { f: 4, nos: -1, x: (bx + piv[0]) / 2, y: (by + piv[1]) / 2, z: zMin + 0.5 * d, r: 0.6 * d, rdzen: 0.2, rS: 1, J: 0, tau: 0.08, rP: d, dz: 0, usunStojace: false, rodz: 'mala' },
    ]);
    aktywnyDo = Math.max(aktywnyDo, solver.fKlatka + Z.bezczynnoscPoKrokach);
    return true;
  }

  /**
   * Trafienie pocisku w punkt (x, y, z) lecącego w kierunku `dir` (jednostkowy): śpiący budynek w punkcie się budzi,
   * krater r [j.] z pchnięciem J, `glebokosc` [j.] — kratery dalej wzdłuż lotu (przebicie), `rodz` — błysk solvera,
   * `obrazenia` — ubytek puli trafionej wieży (przy zerze przewraca się od strzelającego, cięcie na wysokości trafienia).
   */
  function trafienie({ x, y, z, dir = [0, 0, -1], r = 14, J = 60, glebokosc = 0, obrazenia = 1, rodz = 'mala', b = null, rdzen = 0.5, rTunelu = 0.8, maxWyrwa = 0, cofniecie = 0 }) {
    // Broń (sesja broni 2026-12-06, `BRON_STRZALU` w strzelanie.js): `rdzen` — ułamek r usuwany na pewno, `rTunelu` —
    // promień kraterów przebicia (× r), `maxWyrwa` — krater najwyżej taki ułamek najmniejszej szerokości trafionej części
    // (wyrwa Yamato nie przecina przekroju wieży: góra bez podpory siadała pionowo — przewrót idzie z puli obrażeń),
    // `cofniecie` — środek krateru wejściowego cofnięty przed ścianę o taki ułamek r (wyrwa szeroka i płytka: przy
    // płaskim strzale z boku głęboka kula z tunelem ścinała przekrój i wieża padała od jednej salwy).
    // Wynik: { budynek (trafiony budynek z fizyką), wylot ([x, y, z] — przebicie na wylot w zasięgu `glebokosc`, obraz:
    // snop odprysków z drugiej strony), r (promień krateru po ograniczeniu) }.
    // cel okrętu pod punktem trafienia (`celeOkretow.js`): jego kratery i pula odcinka
    let wc = null;
    for (const d of dodatki) { wc = d.trafienie(arguments[0]); if (wc) break; }
    if (wc) {
      stat.strzaly++;
      stat.kratery += wc.kraterow;
      aktywnyDo = Math.max(aktywnyDo, solver.fKlatka + wc.kraterow + Z.bezczynnoscPoKrokach);
      return wc;
    }
    stat.strzaly++;
    const cel = b && b.stan === 'spi' ? b : budynekPod(x, y, z);
    let f = 0;
    if (cel && cel.stan === 'spi' && obudz(cel, 2)) f = 1;
    // punkt trafienia leży na POWIERZCHNI modelu — ściana na granicy komórki szablonu wypada poza rzut kolumn (pula wieży
    // nie malała przy strzale z boku); wtedy budynek i część szukane w głąb wzdłuż lotu i 0,6 komórki obok w osiach świata
    // (kursor trafia ścianę zwróconą do kamery, a pocisk leci z boku — „w głąb lotu” bywa wzdłuż tej ściany)
    const pr = 0.6 * dx;
    const probki = [[0, 0, 0], [dir[0] * pr, dir[1] * pr, dir[2] * pr], [pr, 0, 0], [-pr, 0, 0], [0, pr, 0], [0, -pr, 0]];
    let bb = cel && cel.stan === 'zyje' ? cel : null;
    for (let q = 0; q < probki.length && !bb; q++) bb = zyjacyPod(x + probki[q][0], y + probki[q][1], z + probki[q][2]);
    let c = null;
    for (let q = 0; q < probki.length && bb && !c; q++) c = czescPod(bb, x + probki[q][0], y + probki[q][1], z + probki[q][2]);
    let rr = r;
    if (c && maxWyrwa > 0) {
      const szer = Math.min(c.i1 - c.i0 + 1, c.j1 - c.j0 + 1) * dx;
      rr = Math.max(Math.min(r, 0.75 * dx), Math.min(r, maxWyrwa * szer));
    }
    const lista = [];
    // krok przebicia nie gęstszy niż siatka węzłów (gęściej — ten sam węzeł kilka razy, a kolejka kraterów solvera
    // ma 4 na krok)
    const krok = Math.max(0.8 * rr * Math.max(0.5, rTunelu), 0.9 * dx);
    const ile = glebokosc > 0 ? Math.max(1, Math.round(glebokosc / krok)) : 0;
    for (let k = 0; k <= ile; k++) {
      const s = k * krok;
      const sk = k ? s : -cofniecie * rr;
      lista.push({ f: f + k, nos: -1, x: x + dir[0] * sk, y: y + dir[1] * sk, z: Math.max(dx * 0.5, z + dir[2] * sk), r: k ? rr * rTunelu : rr, rdzen, rS: 1, J: k ? 0 : J, tau: 0.08, rP: 1.4 * rr, dz: 0, usunStojace: true, rodz: k ? 'taran' : rodz });
    }
    solver.dodajKratery(lista);
    stat.kratery += lista.length;
    aktywnyDo = Math.max(aktywnyDo, solver.fKlatka + lista.length + Z.bezczynnoscPoKrokach);
    // pula obrażeń wieży: przy zerze przewrót od strzelającego
    if (bb) {
      zdarzenie(bb);
      if (c && c.przewracalna && !c.przewrocona) {
        c.pula -= obrazenia;
        if (c.pula <= 0) przewroc(bb, c, dir[0], dir[1], z);
      }
    }
    // przebicie na wylot: pierwszy punkt wzdłuż lotu poza kolumnami szablonu (po wejściu w bryłę), w zasięgu przebicia
    let wylot = null;
    const szW = bb?.sz ?? (cel ? szablony.get(cel.plik) : null);
    const bW = bb ?? cel;
    if (glebokosc > 0 && szW && bW) {
      let wBryle = false;
      for (let s = 2; s <= glebokosc + 2; s += 2.5) {
        const px = x + dir[0] * s, py = y + dir[1] * s, pz = z + dir[2] * s;
        if (pz < 0) break;
        const H = wysokoscPod(szW, bW, px, py);
        const w = H > 0 && pz <= H;
        if (w) wBryle = true;
        else if (wBryle) { wylot = [px, py, pz]; break; }
      }
    }
    return { budynek: !!bb, wylot, r: rr };
  }

  // — promień kursora: CPU (śpiące) + GPU (obudzone)
  const ray = { O: new THREE.Vector3(), D: new THREE.Vector3(), tVox: Infinity, czyta: false, wiek: 0 };
  const _kandR = [];
  let znakR = 0;
  /**
   * Cel pod kursorem na promieniu (O, D): { t, b (śpiący budynek albo null), zrodlo: 'budynek' | 'woksele' | 'grunt' }.
   * tGrunt — t przecięcia z gruntem (z = 0). Woksele z odczytu GPU poprzedniej klatki (promień zmienia się powoli).
   */
  function cel(O, D, tGrunt) {
    let t = tGrunt, bb = null, zrodlo = 'grunt';
    znakR++;
    // odcinek promienia nad miastem (z ∈ [0, 700]) w rzucie: kandydaci z kół wzdłuż niego
    const zTop = 720;
    const tA = D.z < -1e-6 ? Math.max(0, (zTop - O.z) / D.z) : 0;
    const kroki = 5;
    for (let k = 0; k <= kroki; k++) {
      const tt = tA + ((Math.min(tGrunt, 1e7) - tA) * k) / kroki;
      const px = O.x + D.x * tt, py = O.y + D.y * tt;
      for (const b of wKole(px, py, 160, _kandR)) {
        if (b.stan !== 'spi' || b.znakR === znakR) continue;
        b.znakR = znakR;
        const sz = szablony.get(b.plik);
        const tb = sz ? promienBudynku(sz, b, [O.x, O.y, O.z], [D.x, D.y, D.z], t) : Infinity;
        if (tb < t) { t = tb; bb = b; zrodlo = 'budynek'; }
      }
    }
    for (const d of dodatki) { const q = d.cel(O, D, t); if (q) { t = q.t; bb = null; zrodlo = 'okret'; } }
    if (ray.tVox < t) { t = ray.tVox; bb = null; zrodlo = 'woksele'; }
    // zapytanie GPU (jedno w locie): najbliższy żywy węzeł w odległości 0,7 dx od promienia
    if (!ray.czyta && zakres > 0 && (zyjace.length || dodatkiAktywne())) {
      ray.czyta = true;
      const u = solver.uniformy;
      u.uCelO.value.copy(O);
      u.uCelDir.value.copy(D).normalize();
      u.uCelProg2.value = 0.49 * dx * dx;
      renderer.compute([solver.kernele.kZerujCel, solver.kernele.kCel]);
      renderer.getArrayBufferAsync(solver.atrybuty.licz).then((buf) => {
        const T = new Uint32Array(buf)[2];
        ray.tVox = T === 0xffffffff ? Infinity : T / 8;
        ray.czyta = false;
        stat.odczyty++;
      }, () => { ray.czyta = false; });
    } else if (!zyjace.length && !dodatkiAktywne()) ray.tVox = Infinity;
    return { t, b: bb, zrodlo };
  }

  // — domino
  const domLista = [];           // sloty: { b, c (część — przewrót) albo null (pobudka śpiącego) }
  let domCzyta = false, domLicznik = 0;
  /**
   * Pudło slotu q: prostokąt komórek i0…i1 × j0…j1 szablonu budynku b (z marginesem; budynek gięty — pudło wygiętego
   * rzutu w osiach budynku, `pudloRzutu`), z ∈ [z0, z1], węzły [od, do), rodzaj.
   */
  function pudloSlotu(q, b, sz, i0, i1, j0, j1, z0, z1, od, doW, rodzaj) {
    const A = aDomPudla.array, o = 12 * q;
    pudloRzutu(b, sz.gx0 + i0 * dx, sz.gy0 + j0 * dx, sz.gx0 + (i1 + 1) * dx, sz.gy0 + (j1 + 1) * dx, _pudS);
    A[o] = _pudS.cx; A[o + 1] = _pudS.cy; A[o + 2] = Math.cos(b.obrot); A[o + 3] = Math.sin(b.obrot);
    A[o + 4] = _pudS.hx + D.margines; A[o + 5] = _pudS.hy + D.margines; A[o + 6] = z0; A[o + 7] = z1;
    A[o + 8] = od; A[o + 9] = doW; A[o + 10] = rodzaj; A[o + 11] = 0;
  }
  const _pudS = { cx: 0, cy: 0, hx: 0, hy: 0 };
  const _domKol = [];
  const poZdarzeniu = (a, b) => b.tZdarz - a.tZdarz;
  let domZnak = 0;
  function domino() {
    if (domCzyta || !zyjace.length) return;
    domLista.length = 0;
    const f = solver.fKlatka;
    domZnak++;
    // od budynków z najświeższym zdarzeniem: stojące wieże (przewrót od padającej masy), potem śpiący sąsiedzi (pobudka)
    _domKol.length = 0;
    for (const b of zyjace) _domKol.push(b);
    _domKol.sort(poZdarzeniu);
    for (const z of _domKol) {
      if (domLista.length >= D.sloty) break;
      for (const c of z.czesci) {
        if (!c.przewracalna || c.przewrocona || domLista.length >= D.sloty) continue;
        pudloSlotu(domLista.length, z, z.sz, c.i0, c.i1, c.j0, c.j1, (c.kb + 1) * dx, c.kt * dx + D.margines, z.od + c.start, z.od + c.start + c.n, 1);
        domLista.push({ b: z, c });
      }
      if (f - z.tZdarz > D.wiekMaks) continue;
      for (const b of wKole(z.x, z.y, D.zasieg, _kand)) {
        if (domLista.length >= D.sloty) break;
        if (b.stan !== 'spi' || b.znakD === domZnak || !szablony.has(b.plik)) continue;
        b.znakD = domZnak;
        const sz = szablony.get(b.plik);
        pudloSlotu(domLista.length, b, sz, 0, sz.nx - 1, 0, sz.ny - 1, -D.margines, sz.nz * dx + D.margines, 0, 0, 0);
        domLista.push({ b, c: null });
      }
    }
    if (!domLista.length) return;
    aDomPudla.needsUpdate = true;
    uDomN.value = domLista.length;
    renderer.compute([kDominoZeruj, kDomino]);
    domCzyta = true;
    const lista = domLista.slice();
    renderer.getArrayBufferAsync(aDomTraf).then((buf) => {
      const t = new Int32Array(buf);
      lista.forEach(({ b, c }, q) => {
        const ile = t[4 * q];
        if (!c) {
          // pobudka sąsiada tylko kosztem tego, czego zmiana nie widać; dużo gruzu w pudle — ranny od razu
          if (ile >= D.prog && b.stan === 'spi' && obudz(b, 1)) { stat.domino++; if (ile >= D.progPrzewrotu) zdarzenie(b); }
          return;
        }
        // (budynek wyparty i obudzony od nowa między wysłaniem a odczytem ma nowe części — ta już nie jego)
        if (b.stan !== 'zyje' || c.przewrocona || !b.czesci?.includes(c)) return;
        if (ile >= D.prog) zdarzenie(b);
        if (ile < D.progPrzewrotu) return;
        // przewrót w kierunku pędu uderzających węzłów, cięcie na średniej wysokości uderzenia
        if (przewroc(b, c, t[4 * q + 1], t[4 * q + 2], t[4 * q + 3] / ile)) stat.przewrotyDomino++;
      });
      domCzyta = false;
    }, () => { domCzyta = false; });
  }

  // — taran: kadłub w solverze, pobudka budynków na kursie, pęd z powrotem do lotu
  const _kandT = [];
  const _kWy = { cx: 0, cy: 0, kurs: 0, hx: 0, hy: 0, z0: 0, z1: 0 };      // kadłub z wyprzedzeniem (pobudka)
  const _kSt = { cx: 0, cy: 0, kurs: 0, hx: 0, hy: 0, z0: 0, z1: 0 };      // kadłub teraz (styk — przewrót wieży)
  const _kBl = { cx: 0, cy: 0, kurs: 0, hx: 0, hy: 0, z0: 0, z1: 0 };      // kadłub z krótkim wyprzedzeniem (pobudka pilna)
  const _cz = { gx0: 0, gy0: 0, nx: 1, ny: 1, nz: 1, dx };                // rzut wieży jak szablon (kolizjaKadluba)
  /** Pudło kadłuba przesunięte i wydłużone o drogę `wy` [j.] wzdłuż ruchu (ex, ey — kierunek). */
  const pudloKadluba = (k, s, ex, ey, wy) => {
    k.cx = s.x + ex * wy * 0.5; k.cy = s.y + ey * wy * 0.5; k.kurs = s.kurs;
    k.hx = kadlub.hx + wy * 0.5; k.hy = kadlub.hy; k.z0 = s.z + kadlub.zakres[0]; k.z1 = s.z + kadlub.zakres[1];
    return k;
  };
  function taranKrok(s, dt) {
    krokLotu++;
    statek[0] = s.x; statek[1] = s.y;
    if (!kadlub) return;
    const px = s.p.x, py = s.p.y, pz = s.p.z;
    const vx = (s.x - px) / dt, vy = (s.y - py) / dt, vz = (s.z - pz) / dt;
    const T = Z.taran;
    const v = Math.sqrt(vx * vx + vy * vy + vz * vz);
    const ex = vx / Math.max(v, 1e-6), ey = vy / Math.max(v, 1e-6);
    const wy = v * T.wyprzedzenie;
    const k = pudloKadluba(_kWy, s, ex, ey, wy);
    const ks = pudloKadluba(_kSt, s, ex, ey, 0);
    const kb = pudloKadluba(_kBl, s, ex, ey, v * T.blisko);
    let aktywny = false;
    for (const b of wKole(s.x, s.y, kadlub.hx + wy + 80, _kandT)) {
      const sz = szablony.get(b.plik);
      if (!sz) { if (b.stan === 'spi') pilne(b.plik); continue; }
      if (!kolizjaKadluba(k, sz, b, T.zapas)) continue;
      // brak miejsca w puli: budynek tuż przed kadłubem budzi się nawet kosztem świeżego gruzu w kadrze (klasa 3),
      // dalszy na kursie — kosztem spokojnego (2); inaczej okręt przelatuje przez śpiący model
      if (b.stan === 'spi') { if (obudz(b, kolizjaKadluba(kb, sz, b, T.zapas) ? 3 : 2)) stat.taran++; }
      if (b.stan !== 'zyje') {
        // śpiący model w pudle kadłuba — okręt przez niego przelatuje (licznik kroków; ma być 0)
        if (b.stan === 'spi' && kolizjaKadluba(ks, sz, b, 0)) stat.przeloty++;
        continue;
      }
      b.taranKrok = krokLotu;
      if (kolizjaKadluba(ks, sz, b, dx)) zdarzenie(b);          // styk z kadłubem — ranny (przy wypieraniu gaśnie)
      aktywny = true;
      // wieża w styku z kadłubem (bez wyprzedzenia): przewrót wzdłuż lotu, cięcie na wysokości spodu kadłuba
      for (const c of b.czesci) {
        if (!c.przewracalna || c.przewrocona) continue;
        if (ks.z1 < (c.kb + Z.przewrot.ciecieMin) * dx || ks.z0 > (c.kt - Z.przewrot.ciecieMaxOdGory) * dx) continue;
        _cz.gx0 = sz.gx0 + c.i0 * dx; _cz.gy0 = sz.gy0 + c.j0 * dx; _cz.nx = c.i1 - c.i0 + 1; _cz.ny = c.j1 - c.j0 + 1; _cz.nz = c.kt; _cz.dx = dx;
        if (!kolizjaKadluba(ks, _cz, b, 0)) continue;
        if (przewroc(b, c, vx, vy, ks.z0)) {
          stat.przewrotyTaran++;
          const k = Math.exp(-c.n / (Z.masaKadluba * T.oporPrzewrotu));
          s.vx *= k; s.vy *= k; s.vz *= k;
        }
      }
    }
    // cele okrętów przy kadłubie: pobudka przed stykiem, kadłub czynny w solverze
    for (const d of dodatki) if (d.kadlub(k)) aktywny = true;
    kadlub.aktywny = aktywny;
    if (!aktywny) kadlub.kontakt = 0;
    // opór kontaktu: węzły w styku na podkrok z ostatniego odczytu (OPÓR KONTAKTU wyżej)
    if (kadlub.kontakt > 0) {
      const k = Math.exp(-Z.oporKontaktu * kadlub.kontakt * dt);
      s.vx *= k; s.vy *= k; s.vz *= k;
    }
    solver.statek.ustaw({ aktywny, c: [px, py, pz], kurs: s.p.kurs, v: [vx, vy, vz], om: s.omega });
    if (aktywny) kadlub.krokiOdczytu++;
  }
  /** Pęd oddany węzłom od ostatniego odczytu → prędkość okrętu (masa w masach węzła). Bez czekania klatki. */
  function taranOdczyt(s) {
    // bez nowych kroków solvera od ostatniego odczytu bufor jest pusty — taki odczyt zerowałby opór kontaktu (klatki
    // obrazu idą częściej niż kroki fizyki 60 Hz)
    if (!kadlub || kadlub.czyta || !kadlub.aktywny || kadlub.krokiOdczytu === 0) return;
    kadlub.czyta = true;
    const S = solver.statek;
    const kroki = Math.max(1, kadlub.krokiOdczytu);
    kadlub.krokiOdczytu = 0;
    const obietnica = renderer.getArrayBufferAsync(S.atrybut);
    renderer.compute(S.zeruj);
    obietnica.then((buf) => {
      kadlub.czyta = false;
      const b = new Int32Array(buf);
      const px = b[0] / S.skala.ped, py = b[1] / S.skala.ped, pz = b[2] / S.skala.ped;
      kadlub.surowe = Array.from(b.subarray(0, 8));
      kadlub.styki = b[4];
      kadlub.kontakt = b[4] / (kroki * solver.wypiek.podkrokiEf);
      const M = Z.masaKadluba;
      // cel okrętu w styku: ten sam pęd na jego ramę (obie strony czują taran)
      for (const d of dodatki) d.odczytPedu(px, py, b[4], s.x, s.y);
      let dvx = -px / M, dvy = -py / M, dvz = -pz / M;
      // składowa wzdłuż ruchu: najwyżej do zatrzymania (kadłub pcha węzły, nie odbija się od nich)
      const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy + s.vz * s.vz);
      if (v > 1e-3) {
        const ex = s.vx / v, ey = s.vy / v, ez = s.vz / v;
        const wzd = dvx * ex + dvy * ey + dvz * ez;
        if (wzd < -v) { const k = (-v - wzd); dvx += ex * k; dvy += ey * k; dvz += ez * k; }
      }
      s.vx += dvx; s.vy += dvy; s.vz += dvz;
      kadlub.ped += Math.sqrt(px * px + py * py + pz * pz);
      kadlub.dvMax = Math.max(kadlub.dvMax || 0, Math.sqrt(dvx * dvx + dvy * dvy + dvz * dvz));
    }, () => { kadlub.czyta = false; });
  }

  let krokiKlatki = 0;
  let aktywnyDo = -1;            // krok solvera, do którego liczy się bez obudzonych budynków (dogasanie trafień)
  /** Po kroku lotu (60 Hz): kadłub na krok, krok solvera i obrazu, domino co kilka kroków. Najwyżej `krokowNaKlatke` na klatkę. */
  function krok(s, dt) {
    if (krokiKlatki >= Z.krokowNaKlatke) return;
    for (const d of dodatki) d.krok(dt);
    // kadłub co krok (pobudka budynków na kursie tarana), solver tylko z obudzonymi budynkami albo przy dogasaniu trafień
    taranKrok(s, dt);
    // zapas puli: poniżej rezerwy jeden budynek spoza kadru na krok wraca do snu albo gaśnie (bez zmian obrazu w kadrze)
    if (kadr && przydzial.wolneWezly < W.rezerwa * C) wyprzyj(1, true);
    if (!zyjace.length && !dodatkiAktywne() && solver.fKlatka >= aktywnyDo) { stat.bezczynne++; return; }
    krokiKlatki++;
    solver.krok(renderer);
    obraz.krok(renderer);
    for (const d of dodatki) d.poKroku(renderer);
    if (++domLicznik >= D.coKrokow) { domLicznik = 0; domino(); }
  }
  /** Przed rysunkiem: ułamek kroku obrazu (węzły i drobiny jadą o v · τ), odczyt pędu kadłuba. */
  function klatka(alfa, s) {
    krokiKlatki = 0;
    kaw.klatka();
    obraz.uniformy.uTau.value = alfa / 60;
    if (s) taranOdczyt(s);
    for (const d of dodatki) d.klatka(alfa);
    if (stat.kratery > 0 || zyjace.length) ow.wlaczEfekty();
  }

  /** Rozgrzewka kerneli pod kurtyną (pipeline compute three powstaje synchronicznie), potem jeden krok: bufory puli na GPU. */
  async function rozgrzej() {
    await solver.rozgrzej(renderer);
    await obraz.rozgrzejKernele(renderer);
    for (const k of [kDomino, kDominoZeruj, kZamroz]) { await renderer.computeAsync(k, [0, 1, 1]); }
    for (const d of dodatki) await d.rozgrzejKernele(renderer);
    odswiezZakres();
    solver.krok(renderer);
    obraz.krok(renderer);
  }

  /** Odbudowa: wszystkie obudzone i zamrożone gasną, instancje GLB wracają, gruz i pył znikają. */
  function odbuduj() {
    for (const b of katalog) {
      if (b.stan === 'zyje') { solver.pula.zwolnij(b.od, b.n); przydzial.zwolnij(b.od); }
      if (b.stan !== 'spi') miasto.ukryj(b.i, false);
      b.stan = 'spi'; b.czeka = false; b.od = -1; b.n = 0; b.ranny = false; b.przewrocony = false; b.zamOd = -1; b.zamN = 0;
    }
    zyjace.length = 0;
    sloty.clear();
    if (cele) for (const c of cele.cele) c.slot = -1;
    kaw.wyczysc();
    // magazyn zamrożonego gruzu pusty: cała kopia CPU (martwa) na GPU
    zamrozoneB.length = 0;
    przydzialZam = przydzialPuli(CZ);
    aZam.clearUpdateRanges(); aZam.needsUpdate = true;
    for (const a of [AO.czastki, obraz.pyl.aPyl]) { a.array.fill(0); a.clearUpdateRanges(); a.needsUpdate = true; }
    // dodatki po katalogu: budowla pokazowa chowa z powrotem budynki pod swoim obrysem
    for (const d of dodatki) d.odbuduj();
    odswiezZakres();
    odswiezZam();
  }

  /**
   * Narzędzia: przewrót najwyższej stojącej wieży budynku b (obudzonego albo budzonego teraz) w kierunku `kat` [rad,
   * świat], cięcie na wysokości `zCiecia` (domyślnie najniżej). Zwraca opis części albo null.
   */
  function przewrocBudynek(b, kat, zCiecia = 0) {
    if (!b || (b.stan === 'spi' && !obudz(b, 3)) || b.stan !== 'zyje') return null;
    let naj = null;
    for (const c of b.czesci) if (c.przewracalna && !c.przewrocona && (!naj || c.kt > naj.kt)) naj = c;
    if (!naj || !przewroc(b, naj, Math.cos(kat), Math.sin(kat), zCiecia)) return null;
    return { start: naj.start, n: naj.n, kb: naj.kb, kt: naj.kt };
  }

  /**
   * Narzędzia: stan części budynku z odczytu GPU — żywe węzły, przesunięcie środka [j.] (poziomo, w dół), wychylenie
   * osi od pionu [°] (środek górnej połowy względem dolnej, w spoczynku i teraz), zerwane wiązania osiowe [%].
   */
  async function analiza(b) {
    if (!b || b.stan !== 'zyje') return null;
    const L = await solver.odczytLekki(renderer);
    const sz = b.sz, w = sz.w, cs = Math.cos(b.obrot), sn = Math.sin(b.obrot);
    const bity = (m) => { let x = m & 63, k = 0; while (x) { k += x & 1; x >>>= 1; } return k; };
    return b.czesci.map((c) => {
      let zyw = 0, sx = 0, sy = 0, sz0 = 0, rx = 0, ry = 0, rz = 0, w0 = 0, w1 = 0;
      const zMid = ((c.kb + c.kt) / 2) * sz.dx;
      const gora = [0, 0, 0, 0], dol = [0, 0, 0, 0], goraR = [0, 0, 0, 0], dolR = [0, 0, 0, 0];
      for (let q = c.start; q < c.start + c.n; q++) {
        const i = b.od + q;
        w0 += bity(w.maska[q]);
        if (!L.aktywny[i]) continue;
        zyw++;
        w1 += bity(L.maskaW[i]);
        const px = L.pos[3 * i], py = L.pos[3 * i + 1], pz = L.pos[3 * i + 2];
        const lx = w.pos[3 * q], ly = w.pos[3 * q + 1], lz = w.pos[3 * q + 2];
        const ax = b.x + cs * lx - sn * ly, ay = b.y + sn * lx + cs * ly;
        sx += px; sy += py; sz0 += pz; rx += ax; ry += ay; rz += lz;
        const t = lz > zMid ? gora : dol, tR = lz > zMid ? goraR : dolR;
        t[0] += px; t[1] += py; t[2] += pz; t[3]++;
        tR[0] += ax; tR[1] += ay; tR[2] += lz; tR[3]++;
      }
      const kat = (G, Dd) => {
        if (!G[3] || !Dd[3]) return 0;
        const ex = G[0] / G[3] - Dd[0] / Dd[3], ey = G[1] / G[3] - Dd[1] / Dd[3], ez = G[2] / G[3] - Dd[2] / Dd[3];
        return Math.acos(Math.max(-1, Math.min(1, ez / Math.max(1e-6, Math.hypot(ex, ey, ez))))) * 180 / Math.PI;
      };
      const n = Math.max(1, zyw);
      return {
        rodzaj: c.rodzaj, n: c.n, zywe: zyw, przewrocona: c.przewrocona, pula: +c.pula.toFixed(1),
        poziomo: +Math.hypot(sx / n - rx / n, sy / n - ry / n).toFixed(1), wDol: +(rz / n - sz0 / n).toFixed(1),
        wychylenie: +Math.max(0, kat(gora, dol) - kat(goraR, dolR)).toFixed(1),
        zerwane: +(100 * Math.max(0, w0 - w1) / Math.max(1, w0)).toFixed(1),
      };
    });
  }

  /**
   * Kadr na gruncie (strona, co klatkę): środek widocznego gruntu (cx, cy), kierunek „w górę ekranu” (fx, fy), pół
   * szerokości i pół wysokości widocznego gruntu, tangens pochylenia kamery — wypieranie zaczyna od tego, czego nie widać.
   */
  function ustawKadr(cx, cy, fx, fy, pw, ph, tg) {
    if (!kadr) kadr = { cx: 0, cy: 0, fx: 0, fy: 1, pw: 0, ph: 0, tg: 0 };
    kadr.cx = cx; kadr.cy = cy; kadr.fx = fx; kadr.fy = fy; kadr.pw = pw; kadr.ph = ph; kadr.tg = tg;
  }
  /**
   * Narzędzia: każdy obudzony budynek ustępuje jak przy pełnej puli, bez warunków wieku i kadru (nietknięty — sen,
   * ranny — zamrożenie): kadr przed i po ma być ten sam. Zwraca liczbę budynków.
   */
  function zamrozWszystko() {
    let n = 0;
    while (zyjace.length) { zwolnijBudynek(0, zyjace[0].ranny ? 'zamroz' : 'sen'); n++; }
    return n;
  }
  /** Narzędzia: obudzony budynek wraca do snu (instancja GLB) — sprawdzenie, że powrót nie zmienia obrazu. */
  function uspij(b) {
    const k = zyjace.indexOf(b);
    if (k < 0) return false;
    zwolnijBudynek(k, 'sen');
    return true;
  }

  // — WYBUCH OBSZAROWY (bomby — `bomby.js`, sesja bomb 2026-12-06: „ogromny wybuch niszczący od środka z falą
  //   uderzeniową”): fala idzie pierścieniami — strona woła co klatkę z pierścieniem, który front przeszedł od
  //   poprzedniego wywołania; budynek dostaje falę jednego wybuchu raz (`b.fala` = id wybuchu).
  const _kandF = [];
  /**
   * Pierścień fali [rOd, rDo) wokół punktu (x, y) na gruncie pod wybuchem na wysokości z, wybuch `id` (odległość: środek
   * rzutu budynku minus pół promienia — front dochodzi do bliższej ściany). Budynek w pierścieniu:
   *  - środek bliżej niż `rPara` albo (kula plazmy) cały w kuli BIEŻĄCEJ (`kulaTeraz`, domyślnie `kula`) — WYPAROWUJE
   *    (zakrywa go kula — strona podaje to, co kula zakrywa w tej chwili): obudzony gaśnie, śpiący znika z partii miasta
   *    (stan 'zgaszony'); zamrożony gruz zostaje;
   *  - kula KOŃCOWA (`kula` > 0) sięga do budynku (jeszcze nie zakrytego) — budzi się (klasa 3) i trafia do
   *    `out.wyciecie`: krater kuli tnie go w solverze w miarę wzrostu kuli (`kulaWybuchu`), dalej jak obudzony;
   *  - obudzony albo wybrany do solvera (`doSolvera(b)` → true i pobudka klasy `maxKlasa` się udała): każda stojąca
   *    wieża przewraca się NA ZEWNĄTRZ od epicentrum w całości (`przewroc`, cięcie najniżej; bez wybuchu u podstawy — falę
   *    widać w obrazie bomby), podest dostaje krater na ścianie od epicentrum (promień z `sila(d)` 0…1), bryła „mega”
   *    (wieża nieprzewracalna) przy sile > 0,55 traci kotwice i siada → `out.solver`;
   *  - reszta śpiących (poza solverem, bez szablonu, brak miejsca w puli) → `out.dalekie`: znika z partii miasta
   *    i z katalogu (stan 'zgaszony'), przewraca ją strona bez solvera (`przewrotyDalekie.js` — ten sam obraz w chwili
   *    przejęcia).
   * `out` = { para, solver, dalekie, wyciecie, kolejka?, czeka } — tablice wielokrotnego użytku (czyszczone tu). `maxWezly` —
   * budżet węzłów pobudek na wywołanie: wybrane do solvera ponad niego trafiają do `out.kolejka` (gdy jest) i budzą się
   * później przez `falaBudynku` (kilkanaście pobudek w jednej klatce to skok kilkudziesięciu ms CPU).
   * ODŁOŻONE WYPAROWANIE (`paraStan(b, d)` strony zamiast `rPara` / `kulaTeraz`: 1 — kula zakrywa budynek teraz,
   * 2 — zakryje go za chwilę, 0 — nie): front dochodzi do środka szybciej, niż kula rośnie, więc budynek 2 czeka bez
   * znacznika fali (`out.czeka` — ile czeka); każde wywołanie przegląda od nowa takie budynki do `rCzeka` od punktu, które
   * front już minął (także bez nowego pierścienia: rOd = rDo), aż strona powie 1 (wyparowuje) albo 0 (fala jak w pierścieniu).
   */
  function falaWybuchu(args, out) {
    const { id, x, y, rOd, rDo, paraStan = null, rCzeka = 0 } = args;
    out.para.length = 0; out.solver.length = 0; out.dalekie.length = 0; out.wyciecie.length = 0;
    if (out.kolejka) out.kolejka.length = 0;
    out.czeka = 0;
    // budżet węzłów pobudek na wywołanie (`maxWezly`): wybrane do solvera ponad budżet idą do `out.kolejka` (dalej śpią,
    // strona budzi je w następnych klatkach — `falaBudynku`); kula plazmy budzi zawsze
    _budzetF = args.maxWezly ?? Infinity;
    if (paraStan && rCzeka > 0 && rOd > 0) {
      for (const b of wKole(x, y, rCzeka, _kandF)) {
        if (b.fala === id) continue;
        const ex = b.x - x, ey = b.y - y;
        const d = Math.sqrt(ex * ex + ey * ey);
        if (Math.max(0, d - 0.5 * b.r) >= rOd) continue;       // front jeszcze nie doszedł — pierścień niżej
        falaKandydat(b, d, ex, ey, args, out);
      }
    }
    if (!(rDo > rOd)) return out;
    for (const b of wKole(x, y, rDo, _kandF)) {
      if (b.fala === id) continue;
      const ex = b.x - x, ey = b.y - y;
      const d = Math.sqrt(ex * ex + ey * ey);
      const dF = Math.max(0, d - 0.5 * b.r);
      if (dF < rOd || dF >= rDo) continue;
      falaKandydat(b, d, ex, ey, args, out);
    }
    return out;
  }
  let _budzetF = Infinity;
  /** Budynek, do którego doszedł front: wyparowanie, odłożenie (czeka na kulę), kolejka pobudek ponad budżet albo `falaJeden`. */
  function falaKandydat(b, d, ex, ey, args, out) {
    const { id, rPara = 0, kula = 0, kulaTeraz = -1, paraStan = null, doSolvera = null } = args;
    if (b.stan === 'zgaszony' || b.stan === 'zamrozony') { b.fala = id; return; }
    // wyparowanie pod kulą (tym, co kula zakrywa teraz): `paraStan` strony albo środek bliżej `rPara` / rzut w kuli `kulaTeraz`
    let para;
    if (paraStan) para = paraStan(b, d);
    else { const kT = kulaTeraz >= 0 ? kulaTeraz : kula; para = d < rPara || (kT > 0 && d + 0.6 * b.r < kT) ? 1 : 0; }
    if (para === 2) { out.czeka++; return; }
    b.fala = id;
    if (para === 1) {
      if (b.stan === 'zyje') { const k = zyjace.indexOf(b); if (k >= 0) zwolnijBudynek(k, 'zgas'); }
      else { miasto.ukryj(b.i, true); b.stan = 'zgaszony'; b.czeka = false; }
      out.para.push(b);
      return;
    }
    const brzegKuli = kula > 0 && d - b.r < kula;
    if (b.stan === 'spi' && out.kolejka && !brzegKuli && (doSolvera ? doSolvera(b) : false) && szablonGotowy(b)) {
      const n = szablony.get(b.klucz).w.n;
      if (n > _budzetF) { out.kolejka.push(b); return; }
      _budzetF -= n;
    }
    falaJeden(b, d, ex, ey, brzegKuli, args, out);
  }
  /**
   * Budynek z kolejki fali (`out.kolejka` — śpi, oznaczony falą `id`): pobudka i przewrót jak w pierścieniu, albo — gdy
   * pobudka się nie uda — przewrót bez solvera. Wynik w `out` (listy dopisywane, nie czyszczone).
   */
  function falaBudynku(b, args, out) {
    if (b.stan !== 'spi' || b.fala !== args.id) return out;
    const ex = b.x - args.x, ey = b.y - args.y;
    falaJeden(b, Math.sqrt(ex * ex + ey * ey), ex, ey, false, args, out);
    return out;
  }
  /** Jeden budynek w fali (poza wyparowaniem): solver (pobudka, wieże na zewnątrz, podest, „mega”) albo strona. */
  function falaJeden(b, d, ex, ey, brzegKuli, { sila = null, doSolvera = null, maxKlasa = 2 }, out) {
    const s = sila ? Math.max(0, Math.min(1, sila(d))) : 1;
    if (b.stan === 'spi') {
      const chce = brzegKuli || (doSolvera ? doSolvera(b) : false);
      if (!(chce && szablonGotowy(b) && obudz(b, brzegKuli ? 3 : maxKlasa))) {
        // poza solverem — przejmuje strona (przewrót bez solvera)
        miasto.ukryj(b.i, true); b.stan = 'zgaszony'; b.czeka = false;
        out.dalekie.push(b);
        return;
      }
    }
    if (b.stan !== 'zyje') return;
    if (brzegKuli) out.wyciecie.push(b);
    const fx = d > 1e-3 ? ex / d : 1, fy = d > 1e-3 ? ey / d : 0;
    // wieże na zewnątrz w całości (wybuch u podstawy z `przewroc` na tę chwilę wyłączony)
    const wyb = o.wybuchy;
    o.wybuchy = null;
    for (const c of b.czesci) if (c.przewracalna && !c.przewrocona) przewroc(b, c, fx, fy, 0);
    o.wybuchy = wyb;
    // bryła „mega” (wieża nieprzewracalna) przy dużej sile traci kotwice i siada z lekkim przechyłem na zewnątrz
    for (const c of b.czesci) {
      if (c.przewrocona || c.rodzaj !== 'wieza' || c.przewracalna || s <= 0.55) continue;
      const zc = (c.kb + Z.przewrot.ciecieMin) * dx;
      solver.puscCzesc(renderer, { od: b.od + c.start, n: c.n, zMin: zc, piv: [b.x, b.y, zc], om: [-fy * 0.06, fx * 0.06, 0] });
      c.przewrocona = true; b.przewrocony = true;
    }
    // podest: krater na ścianie od epicentrum
    if (s > 0.08) {
      const r = (0.8 + 1.6 * s) * dx;
      solver.dodajKratery([{ f: 0, nos: -1, x: b.x - fx * b.r * 0.45, y: b.y - fy * b.r * 0.45, z: Math.max(dx, Math.min(b.h * 0.25, 30)), r, rdzen: 0.6, rS: 1, J: 0, tau: 0.08, rP: r, dz: 0, usunStojace: false, rodz: 'taran' }]);
      stat.kratery++;
    }
    zdarzenie(b);
    aktywnyDo = Math.max(aktywnyDo, solver.fKlatka + Z.bezczynnoscPoKrokach);
    out.solver.push(b);
  }

  /**
   * Kula plazmy (bomba plazmowa): krater kulą o promieniu r wokół (x, y, z) — wszystkie węzły obudzonych budynków
   * w kuli giną (czyste cięcie: budynek na brzegu zostaje z wyciętym kawałkiem). Strona woła, gdy kula rośnie.
   */
  function kulaWybuchu({ x, y, z, r }) {
    solver.dodajKratery([{ f: 0, nos: -1, x, y, z, r, rdzen: 1, rS: 1, J: 0, tau: 0.08, rP: r, dz: 0, usunStojace: true, rodz: 'taran' }]);
    stat.kratery++;
    for (const b of wKole(x, y, r, _kandF)) if (b.stan === 'zyje') zdarzenie(b);
    aktywnyDo = Math.max(aktywnyDo, solver.fKlatka + Z.bezczynnoscPoKrokach);
  }

  /**
   * Bomby: gruz po fali osiadł — obudzone budynki RUSZONE FALĄ (`b.fala`) albo leżące w strefie świeżego wybuchu
   * (`strefy` — [{ x, y, r }]: sąsiedzi obudzeni przez domino nie mają znacznika fali) bez zdarzeń i bez pobudki od
   * `cisza` kroków solvera ustępują jak przy wypieraniu (ranny — zamrożony gruz: obraz zostaje, nietknięty — sen);
   * solver przestaje liczyć ich węzły. Najpierw budynki z najwyższym przydziałem w puli: zakres kerneli (`zakres` —
   * szczyt przydziału) spada dopiero, gdy zwolni się góra puli (po bombie kilka budynków na górze trzymało koszt
   * ~150–190 tys. węzłów). Ostrzału i taranu poza strefami nie rusza. Najwyżej `ile` na wywołanie. Zwraca liczbę.
   */
  function zamrozGruzFali(cisza = 600, ile = 3, strefy = null) {
    let n = 0;
    const f = solver.fKlatka;
    while (n < ile) {
      let kNaj = -1;
      for (let k = 0; k < zyjace.length; k++) {
        const b = zyjace[k];
        if (f - b.tZdarz < cisza || f - b.t0 < cisza) continue;
        let wStrefie = b.fala !== undefined;
        if (!wStrefie && strefy) {
          for (const q of strefy) { const ex = b.x - q.x, ey = b.y - q.y; if (ex * ex + ey * ey < q.r * q.r) { wStrefie = true; break; } }
        }
        if (!wStrefie) continue;
        if (kNaj < 0 || b.od > zyjace[kNaj].od) kNaj = k;
      }
      if (kNaj < 0) break;
      zwolnijBudynek(kNaj, zyjace[kNaj].ranny ? 'zamroz' : 'sen');
      n++;
    }
    return n;
  }

  // — PRÓBA „OKRĘT NA WOKSELACH”: cele w tej samej puli węzłów (pula ich nie wypiera — nie są w `zyjace`)
  if (o.cele) {
    const { utworzCeleOkretow } = await import('./celeOkretow.js');
    cele = await utworzCeleOkretow({
      renderer, scena, solver, obraz, dx, material: Z.material, tryb: o.cele.tryb, ile: o.cele.ile, start: o.cele.start, widokCelu: o.cele.obraz, uwaga,
      zajmijWezly: (n) => { let od = przydzial.zajmij(n); while (od < 0) { if (!wyprzyj(3)) return -1; od = przydzial.zajmij(n); } return od; },
      zwolnijWezly: (od) => przydzial.zwolnij(od),
      zajmijSlot: () => { let slot = 0; while (sloty.has(slot)) slot++; sloty.add(slot); return { slot, ...poleIjk(slot) }; },
      zwolnijSlot: (q) => sloty.delete(q),
      odswiezZakres,
    });
    dodatki.push(cele);
  }
  if (o.budowla) {
    const { utworzBudowleStalowa } = await import('./budowlaStalowa.js');
    const schowane = new Set();
    budowla = await utworzBudowleStalowa({
      renderer, scena, solver, obraz, dx, material: Z.material, stal: STAL_W_PULI, start: o.budowla.start, uwaga,
      zajmijWezly: (n) => { let od = przydzial.zajmij(n); while (od < 0) { if (!wyprzyj(3)) return -1; od = przydzial.zajmij(n); } return od; },
      zwolnijWezly: (od) => przydzial.zwolnij(od),
      zajmijSlot: () => { let slot = 0; while (sloty.has(slot)) slot++; sloty.add(slot); return { slot, ...poleIjk(slot) }; },
      zwolnijSlot: (q) => sloty.delete(q),
      odswiezZakres,
      // budynki miasta pod obrysem budowli: schowane i wyłączone z fizyki (stan „pod budowlą”); poprzednie miejsce wraca
      wyczysc: (x, y, R) => {
        for (const b of schowane) { if (b.stan === 'pod budowla') { b.stan = 'spi'; miasto.ukryj(b.i, false); } }
        schowane.clear();
        for (const b of wKole(x, y, R, [])) { if (b.stan !== 'spi') continue; b.stan = 'pod budowla'; miasto.ukryj(b.i, true); schowane.add(b); }
      },
    });
    dodatki.push(budowla);
  }

  return {
    solver, obraz, ow, kaw, atlas, katalog, szablony, ZNISZCZENIA: Z,
    krok, klatka, cel, trafienie, obudz, uspij, zamrozWszystko, zgasZamrozone, odbuduj, rozgrzej, zaplanuj, przewrocBudynek, analiza, ustawKadr, poSzablonie,
    falaWybuchu, falaBudynku, kulaWybuchu, zamrozGruzFali,
    rozgrzewkaSiatek: () => {
      const a = ow.rozgrzewka();
      const b = kaw.rozgrzewka();
      const c = dodatki.map((d) => d.rozgrzewka());
      return () => { if (typeof a === 'function') a(); b(); for (const f of c) f(); };
    },
    get cele() { return cele; },
    get budowla() { return budowla; },
    get zakres() { return zakres; },
    stats() {
      return {
        katalog: katalog.length, modele: pliki.length, szablony: pliki.filter((p) => szablony.has(p)).length, szablonyGiete: szablony.size - pliki.filter((p) => szablony.has(p)).length,
        gieteKatalog: katalog.filter((b) => b.luk).length, szablonyMs: czasy.slice(), kolejka: kolejka.length, bledy: bledy.slice(),
        zyjace: zyjace.length, wezly: zyjace.reduce((a, b) => a + b.n, 0), zakres, wolne: przydzial.wolneWezly, krok: solver.fKlatka,
        zamrozoneTeraz: zamrozoneB.length, wezlyZamrozone: CZ - przydzialZam.wolneWezly, zakresZam,
        atlas: { gestosc: atlas.gestosc, wysokosc: atlas.wysokoscAtlasu }, kadlub: kadlub ? { aktywny: kadlub.aktywny, ped: Math.round(kadlub.ped), dvMax: Math.round(kadlub.dvMax || 0), styki: kadlub.styki, surowe: kadlub.surowe ?? null, kroki: kadlub.krokiOdczytu, kontakt: Math.round(kadlub.kontakt), hx: Math.round(kadlub.hx), hy: Math.round(kadlub.hy) } : null,
        tVox: Number.isFinite(ray.tVox) ? Math.round(ray.tVox) : null,
        kawalki: kaw.stats(),
        ...(cele ? { cele: cele.stats() } : {}),
        ...(budowla ? { budowla: budowla.stats() } : {}),
        ...stat,
      };
    },
  };
}
