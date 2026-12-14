// ============================================================
// STOCZNIA ORBITALNA PRZY RINGU ZIEMI — UKŁAD Z PROSTYCH KLOCKÓW (próba układu, 2026-12-14). Moduł CZYSTY: bez three,
// DOM i okna — ta sama lista brył ma później posłużyć kolizjom 3D w rdzeniu (`src/okrety-szkielet/`), więc wejście to
// same liczby (środek ringu, promień krawędzi ścian, zajęte łuki, punkty do ominięcia), a wyjście — lista prostopadłościanów.
//
// Wzór: koncept „trójwarstwowy” wybrany przez użytkownika (`.tmp/ring-koncepty/out/01-nastroj-luk.png`; jego słowa: „ruch
// puszczony na dole, wyżej przemysł, od razu z przemysłem hale/hangary za polem siłowym”). Przekrój od ringu na zewnątrz
// (v — oś promieniowa, v = 0 na krawędzi ścian ringu; z — wysokość, z = 0 płaszczyzna gry):
//   1. RZĄD HAL (v 0 … `hala.glebokosc`): hangar na komórkę, wlot zwrócony na zewnątrz, środek wlotu na z = 0, pole siłowe
//      (emiter niebieski, ramka czerwona); płyta podejścia przed wlotem ze światłami (czyta się z góry).
//   2. TARAS PRZEMYSŁU: masywny blok z pokładem tuż pod płaszczyzną gry; w nim suche doki otwarte od góry — na zmianę
//      (a) POCHYLNIA „dziobem w kosmos” (okręt prostopadle do ringu w szczelinie między dwoma ramionami, bez dna) i
//      (b) DOK WZDŁUŻ RINGU (okręt równolegle do ściany w niecce); nad dokami portale skrzynkowe (grube belki);
//      przy zewnętrznej krawędzi wąska droga serwisowa.
//   3. WĄWÓZ RUCHU (głęboko pod płaszczyzną gry, otwarty od góry i na końcach): dno, kręgosłup z rurami, pasy ruchu ze
//      świecącymi znacznikami, mostki na poziomie tarasu co kilka komórek, klocki-zastępniki statków (ruch po łuku —
//      obraz liczy go w shaderze z czasu; tylko znacznik „tu będzie ruch”).
//   4. ŚCIANA ZEWNĘTRZNA: niski rząd zamykający wąwóz, kilka brył maszynowni. Wieża kontroli ruchu nad rzędem hal.
// Wszystko to zamknięte bryły wyrastające z pokładów i ścian — bez nóg i kratownic (uwaga użytkownika).
//
// SKALA z okrętu gracza (Atlas — `ATLAS`, zmierzony z `assets/statki-szkielet/atlas/atlas-plyty.glb`). Łuk = N komórek
// (hala + dok), każda prosta, obrócona po łuku; komórka ma kąt Δθ = szerokość / promień czoła hal, bryły dalej od ringu są
// szersze (ten sam kąt), więc rzędy nie mają szpar.
//
// WSPÓŁRZĘDNE: wyjście w SCENIE Core3D (X wschód, Y północ, Z w górę — `src/gra/uklad.js`), liczby duże (double).
// Kąty `zajete` i `theta*` — w układzie LOKALNYM ringu (jak `haloPortSites`, przed obrotem grupy): kąt sceny = θ + obrot.
// Bryła: { x, y, z (środek), sx, sy, sz (POŁOWY wymiarów: sx wzdłuż ringu, sy promieniowo, sz w pionie), yaw (obrót wokół
// Z: lokalna oś x bryły = kierunek rosnącego kąta), rola, kolizja, komorka }.
// Ruchome: { R (promień toru), theta0, span (łuk toru, scena), omega (rad/s, znak = kierunek), faza (rad), z, a (przesunięcie
// wzdłuż toru), sx, sy, sz, rola, komorka: -1 }; położenie: θ(t) = theta0 + mod(faza + omega·t, span).
// ============================================================

/** Atlas (okręt gracza) — wymiary płyt z GLB [j.]: długość (oś dziobu), szerokość, wysokość. */
export const ATLAS = Object.freeze({ L: 1698, W: 594, H: 376 });

/**
 * Wymiary stoczni wyprowadzone z Atlasa (wartości końcowe — raport sesji 2026-12-14). Wszystko w j. świata.
 * Gdzie wzór z zadania: wlot ≥ 3 W × 3 H, hala ≥ 1,4 L, dok 1,3 L × 3 W, taras 2–2,5 L, wąwóz ≥ 2 600 i ≥ 1,5 L, dno 0,5–0,7 L.
 */
export function wymiaryStoczni(A = ATLAS) {
  const r = (v, q = 50) => Math.ceil(v / q) * q;
  const wlotS = r(3.4 * A.W, 100);                     // 2 100 — szerokość wlotu hali
  const wlotH = r(3.2 * A.H, 100);                     // 1 300 — wysokość wlotu (środek na z = 0)
  const dokL = r(1.3 * A.L, 100);                      // 2 300 — długość doku
  const dokS = r(3 * A.W, 100);                        // 1 800 — szerokość doku
  const komorka = Math.max(wlotS + 2 * 250, dokL + 2 * 150, dokS + 2 * 400);   // 2 600 — szerokość komórki na czole hal
  const poklad = -(r(A.H / 2 + 250, 10));              // −440 — wierzch pokładu tarasu (okręt na z = 0 ma zapas ~250)
  const hala = { glebokosc: r(1.45 * A.L, 100), wlotS, wlotH, dol: -wlotH / 2, gora: wlotH / 2, dach: wlotH / 2 + 300, spod: -wlotH / 2 - 250, sciana: 250, tyl: 220 };
  const plyta = 700;                                   // płyta podejścia (promieniowo) przed wlotem
  const strefaDoku = r(Math.max(dokL, dokS) + 2 * 160, 100);   // 2 700 — pas doków (z miejscem na stopy portali)
  const droga = 500;
  const taras = plyta + strefaDoku + droga;            // ≈ 2,3 L
  const wawozS = Math.max(2600, r(1.55 * A.L, 100));   // ≥ 2 600 i ≥ 1,5 L
  const dno = -r(0.65 * A.L, 50);                      // ≈ −1 100 — wierzch dna wąwozu
  const spod = dno - 200;                              // spód bloku tarasu i dna wąwozu
  const kregoslup = 500;
  const sciana = 600;                                  // ściana zewnętrzna (promieniowo)
  const scianaGora = poklad + 120;                     // niski rząd (poniżej płaszczyzny gry)
  // okręt w doku: wierzch równo z pokładem, spód na klockach stępki nad dnem niecki
  const okretSpod = poklad - 20 - A.H;
  const dnoDoku = okretSpod - 60;
  const portal = { noga: 280, belka: 280, dolBelki: r(A.H / 2 + 330, 10), goraBelki: 0 };
  portal.goraBelki = portal.dolBelki + 280;
  return { A, wlotS, wlotH, dokL, dokS, komorka, poklad, hala, plyta, strefaDoku, droga, taras, wawozS, dno, spod, kregoslup, sciana, scianaGora, okretSpod, dnoDoku, portal };
}

/** Ziarno losowości detali (maszyny na dachach, ruch) — układ powtarzalny. */
const ZIARNO = 0x5f0c7a;
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;
const zawin = (a) => ((a % TAU) + TAU) % TAU;
/** Różnica kątów b − a w (−π, π]. */
const roznica = (a, b) => { let d = zawin(b - a); if (d > Math.PI) d -= TAU; return d; };

/**
 * Wolne okno łuku: od kąta `thetaStart` (lokalny ringu) w kierunku `kierunek` (+1 / −1) do pierwszego zajętego łuku.
 * zajete — [{ theta, pol }] (środek i POŁOWA łuku, rad), margines — rad dokładany do każdego zajętego łuku.
 * Zwraca { od, do } (od — kąt początku, do — kąt końca, w kierunku `kierunek`; mogą wyjść poza [0, 2π)) albo null.
 */
export function wolneOkno(thetaStart, kierunek, zajete, margines) {
  const k = kierunek < 0 ? -1 : 1;
  // początek: jeśli thetaStart leży w zajętym łuku — wyjście z niego w kierunku k
  let od = thetaStart;
  for (let iter = 0; iter < 8; iter++) {
    let przesun = 0;
    for (const z of zajete) {
      const d = roznica(z.theta, od) * k;            // położenie `od` względem środka zajętego (w kierunku k)
      const pol = z.pol + margines;
      if (d > -pol && d < pol) przesun = Math.max(przesun, pol - d);
    }
    if (przesun <= 0) break;
    od += k * (przesun + 1e-9);
  }
  // koniec: najbliższy zajęty łuk przed nami
  let dal = Infinity;
  for (const z of zajete) {
    const d = roznica(od, z.theta) * k;              // jak daleko (w kierunku k) do środka zajętego
    const pol = z.pol + margines;
    const pocz = (d < 0 ? d + TAU : d) - pol;
    if (pocz >= 0 && pocz < dal) dal = pocz;
  }
  if (!Number.isFinite(dal) || dal <= 0) return null;
  return { od, do: od + k * dal };
}

/**
 * Układ stoczni. Wejście:
 *   srodek { x, y } — środek ringu w scenie; obrot — kąt sceny = kąt lokalny + obrot (Ziemia: 0); rim — promień krawędzi
 *   ścian ringu (v = 0); zajete [{ theta, pol, nazwa? }] — łuki lokalne nie do ruszenia (hale K-7, zatoki, tranzyty — połowa
 *   łuku w rad); omin [{ x, y, r }] — punkty sceny z promieniem (okręty na starcie), których żadna bryła nie może objąć;
 *   thetaStart — kąt lokalny, od którego szukamy okna (start gracza); kierunek — +1 / −1 (w stronę rosnącego / malejącego
 *   kąta); margines [j.] — odstęp od zajętych łuków i omijanych punktów; maxKomorek; A — wymiary okrętu gracza.
 * Wyjście: { wymiary, komorki [{ i, theta (scena), typDoku 'pochylnia' | 'wzdluz', okret, wieza }], bryly [], ruchome [],
 *   luk { od, do, dTheta, srodek (kąty sceny), dlugosc [j. na czole hal] }, poczatek { x, y } (środek łuku na czole hal —
 *   początek danych obrazu), punkty (miejsca dla narzędzi: wloty, doki, wąwóz), okno (wolne okno, kąty lokalne) }.
 */
export function ukladStoczni({ srodek, obrot = 0, rim, zajete = [], omin = [], thetaStart = Math.PI, kierunek = 1,
  margines = 600, maxKomorek = 12, A = ATLAS } = {}) {
  if (!srodek || !Number.isFinite(rim)) throw new Error('ukladStoczni: brak środka ringu albo promienia');
  const M = wymiaryStoczni(A);
  const k = kierunek < 0 ? -1 : 1;
  const Rczolo = rim + M.hala.glebokosc;              // promień czoła hal — tu komórka ma szerokość `komorka`
  const Rzew = rim + M.hala.glebokosc + M.taras + M.wawozS + M.sciana;
  const dTheta = M.komorka / Rczolo;
  const marg = margines / rim;
  // punkty do ominięcia (okręty na starcie) w pasie stoczni = dodatkowe zajęte łuki (okno zaczyna się za graczem,
  // kończy przed kolejnym okrętem albo zajętym łukiem ringu)
  const cx = srodek.x, cy = srodek.y;
  const wszystkie = zajete.map((z) => ({ theta: z.theta, pol: z.pol }));
  for (const p of omin) {
    const dx = p.x - cx, dy = p.y - cy, rp = Math.sqrt(dx * dx + dy * dy);
    if (rp + p.r < rim - 50 || rp - p.r > Rzew + 50) continue;      // poza pasem stoczni
    wszystkie.push({ theta: zawin(Math.atan2(dy, dx) - obrot), pol: p.r / Math.max(rim, rp - p.r) });
  }
  const okno0 = wolneOkno(thetaStart, k, wszystkie, marg);
  if (!okno0) return pusty(M);
  const od = okno0.od;
  const dl = (okno0.do - od) * k;
  const n = Math.max(0, Math.min(maxKomorek, Math.floor(dl / dTheta + 1e-9)));
  if (n === 0) return pusty(M);
  const los = mulberry32(ZIARNO);
  const bryly = [], ruchome = [], komorki = [];
  const punkty = { wloty: [], doki: [], wawoz: [], mosty: [] };

  // ------------------------------------------------------------------------------- pomocnicy komórki (prosta, obrócona)
  let c = null;                                     // bieżąca komórka: { th (scena), co, si }
  const ustawKomorke = (thScena) => { c = { th: thScena, co: Math.cos(thScena), si: Math.sin(thScena) }; };
  /** Punkt sceny z (a wzdłuż, v promieniowo od krawędzi ścian). */
  const punkt = (a, v) => {
    const r = rim + v;
    return { x: cx + r * c.co - a * c.si, y: cy + r * c.si + a * c.co };
  };
  /** Szerokość komórki (wzdłuż ringu) na promieniu krawędzi ścian + v (ten sam kąt Δθ). */
  const szer = (v) => dTheta * (rim + v);
  /**
   * Bryła w komórce: a0..a1 wzdłuż, v0..v1 promieniowo, z0..z1 w pionie.
   * `kolizja` — false dla emiterów i znaczników (bez kolizji 3D w przyszłości).
   */
  const box = (a0, a1, v0, v1, z0, z1, rola, kolizja = true, iKom = -1) => {
    const p = punkt((a0 + a1) / 2, (v0 + v1) / 2);
    bryly.push({ x: p.x, y: p.y, z: (z0 + z1) / 2, sx: Math.abs(a1 - a0) / 2, sy: Math.abs(v1 - v0) / 2, sz: Math.abs(z1 - z0) / 2,
      yaw: c.th + Math.PI / 2, rola, kolizja, komorka: iKom });
  };

  const H = M.hala, P = M.portal;
  const vHal = H.glebokosc, vPlyty = vHal + M.plyta, vDoku = vPlyty, vDokuK = vPlyty + M.strefaDoku, vDrogi = vDokuK;
  const vTarasu = vHal + M.taras, vWawozuK = vTarasu + M.wawozS, vZew = vWawozuK + M.sciana;
  const vKreg = vTarasu + M.wawozS / 2;
  const iWiezy = Math.floor(n / 2);
  const thOd = od + obrot;                           // kąt sceny początku łuku

  for (let i = 0; i < n; i++) {
    const thScena = thOd + k * (i + 0.5) * dTheta;
    ustawKomorke(thScena);
    const typDoku = i % 2 === 0 ? 'pochylnia' : 'wzdluz';
    const okret = i % 3 !== 2;                       // co trzeci dok pusty
    komorki.push({ i, theta: thScena, typDoku, okret, wieza: i === iWiezy });
    const Wh = szer(vHal) / 2;                       // pół szerokości na czole hal
    const Wt = szer(vTarasu) / 2;                    // na krawędzi tarasu
    const Wz = szer(vZew) / 2;

    // ---------------------------------------------------------------- 1. HALA (hangar): tył, boki, dach, podłoga, wlot
    const sb = (Wh * 2 - H.wlotS) / 2;               // grubość boku (pół filara między wlotami)
    box(-Wh, Wh, 0, H.tyl, H.spod, H.dach, 'hala', true, i);                                        // ściana tylna przy ringu
    box(-Wh, -Wh + sb, H.tyl, vHal, H.spod, H.dach, 'hala', true, i);                              // boki (filary)
    box(Wh - sb, Wh, H.tyl, vHal, H.spod, H.dach, 'hala', true, i);
    box(-Wh + sb, Wh - sb, H.tyl, vHal, H.gora, H.dach, 'dach', true, i);                          // dach nad wlotem
    box(-Wh + sb, Wh - sb, H.tyl, vHal, H.spod, H.dol, 'podloga', true, i);                        // podłoga hali (próg wlotu)
    // wlot: ramka czerwona (góra, boki), emiter niebieski nad wlotem, pole siłowe tuż za ramką
    const aw = H.wlotS / 2;
    box(-aw, aw, vHal - 70, vHal, H.gora - 45, H.gora, 'ramka', false, i);
    box(-aw, -aw + 45, vHal - 70, vHal, H.dol, H.gora, 'ramka', false, i);
    box(aw - 45, aw, vHal - 70, vHal, H.dol, H.gora, 'ramka', false, i);
    box(-aw + 120, aw - 120, vHal - 20, vHal + 40, H.gora + 40, H.gora + 110, 'emiter', false, i);
    box(-aw + 45, aw - 45, vHal - 190, vHal - 170, H.dol, H.gora - 45, 'pole', false, i);
    // światła stropu wewnątrz hali (widać przez pole) — dwa rzędy
    for (let q = 0; q < 4; q++) {
      const vq = H.tyl + 300 + q * (vHal - H.tyl - 700) / 3;
      for (const s of [-1, 1]) box(s * aw * 0.45 - 60, s * aw * 0.45 + 60, vq - 60, vq + 60, H.gora - 25, H.gora, 'swiatloHali', false, i);
    }
    // dach: maszynownie i wywietrzniki (powtarzalne losowanie)
    const nM = 2 + Math.floor(los() * 2);
    for (let q = 0; q < nM; q++) {
      const w = 350 + los() * 500, d = 350 + los() * 700, h = 120 + los() * 260;
      const a = (los() * 2 - 1) * (Wh - sb - w / 2 - 60), v = H.tyl + 150 + d / 2 + los() * Math.max(0, vHal - H.tyl - 450 - d);
      if (i === iWiezy && Math.abs(a) < 900) continue;   // miejsce na wieżę
      box(a - w / 2, a + w / 2, v - d / 2, v + d / 2, H.dach, H.dach + h, 'maszyny', true, i);
    }
    punkty.wloty.push({ i, ...punkt(0, vHal + 900), z: 0, kurs: thScena + Math.PI, wnetrze: punkt(0, vHal * 0.5) });

    // ---------------------------------------------------------------- 2. TARAS: płyta podejścia, dok, droga
    const zp = M.poklad, zs = M.spod;
    box(-szer(vPlyty) / 2, szer(vPlyty) / 2, vHal, vPlyty, zs, zp, 'poklad', true, i);              // pokład przed wlotem
    box(-aw, aw, vHal, vPlyty - 40, zp, zp + 18, 'plyta', true, i);                                  // płyta podejścia
    box(-aw - 40, -aw, vHal, vPlyty - 40, zp, zp + 22, 'pasy', false, i);                           // żółte krawędzie płyty
    box(aw, aw + 40, vHal, vPlyty - 40, zp, zp + 22, 'pasy', false, i);
    for (let q = 0; q < 6; q++) {                                                                   // dwa rzędy świateł podejścia
      const vq = vHal + 70 + q * (M.plyta - 160) / 5;
      for (const s of [-1, 1]) box(s * (aw - 90) - 35, s * (aw - 90) + 35, vq - 35, vq + 35, zp + 18, zp + 40, 'swiatlo', false, i);
    }
    for (let q = 0; q < 7; q++) {                                                                   // próg płyty (poprzecznie)
      const aq = -aw + 150 + q * (H.wlotS - 300) / 6;
      box(aq - 50, aq + 50, vPlyty - 120, vPlyty - 60, zp + 18, zp + 40, 'swiatloProg', false, i);
    }
    // pas doków: blok z niecką albo szczeliną
    const aL = -szer(vDokuK) / 2, aP = szer(vDokuK) / 2;
    const vSr = (vDoku + vDokuK) / 2;
    const zOk = M.okretSpod, A_ = A;
    if (typDoku === 'pochylnia') {
      // (a) okręt prostopadle do ringu, dziobem w kosmos, w szczelinie bez dna między dwoma ramionami
      const ps = M.dokS / 2, v0 = vSr - M.dokL / 2, v1 = vSr + M.dokL / 2;
      box(aL, -ps, vDoku, vDokuK, zs, zp, 'poklad', true, i);                                       // ramię lewe
      box(ps, aP, vDoku, vDokuK, zs, zp, 'poklad', true, i);                                        // ramię prawe
      box(-ps, ps, vDoku, v0, zs, zp, 'poklad', true, i);                                           // nasada (od hal)
      box(-ps, ps, v1, vDokuK, zs, zp, 'poklad', true, i);                                          // próg od drogi
      box(-ps - 30, -ps, v0, v1, zp, zp + 20, 'pasy', false, i);
      box(ps, ps + 30, v0, v1, zp, zp + 20, 'pasy', false, i);
      if (okret) {
        box(-A_.W / 2, A_.W / 2, vSr - A_.L / 2, vSr + A_.L / 2 - 260, zOk, zOk + A_.H, 'okret', true, i);
        box(-A_.W * 0.32, A_.W * 0.32, vSr + A_.L / 2 - 260, vSr + A_.L / 2, zOk + 40, zOk + A_.H * 0.7, 'okret', true, i);   // dziób
        box(-A_.W * 0.3, A_.W * 0.3, vSr - A_.L / 2 + 120, vSr - A_.L / 2 + 520, zOk + A_.H, zOk + A_.H + 90, 'okretNadbudowa', true, i);
      }
      // ramiona kołyski: masywne dźwigary od krawędzi szczeliny do burty (trzy z każdej strony)
      for (let q = 0; q < 3; q++) {
        const vq = vSr - A_.L * 0.3 + q * A_.L * 0.3;
        for (const s of [-1, 1]) box(s * ps, s * (A_.W / 2 + (okret ? 0 : 120)), vq - 90, vq + 90, zOk + 60, zOk + 260, 'ramie', true, i);
      }
      // dwa portale w poprzek szczeliny (belka wzdłuż ringu), nogi na ramionach
      for (const f of [0.27, 0.73]) {
        const vq = v0 + (v1 - v0) * f, x = ps + 30 + P.noga / 2;
        for (const s of [-1, 1]) box(s * x - P.noga / 2, s * x + P.noga / 2, vq - P.noga / 2, vq + P.noga / 2, zp, P.goraBelki, 'portal', true, i);
        box(-x - P.noga / 2, x + P.noga / 2, vq - P.belka / 2, vq + P.belka / 2, P.dolBelki, P.goraBelki, 'portal', true, i);
      }
    } else {
      // (b) okręt wzdłuż ringu w niecce z dnem
      const pa = M.dokL / 2, pv0 = vSr - M.dokS / 2, pv1 = vSr + M.dokS / 2;
      box(aL, -pa, vDoku, vDokuK, zs, zp, 'poklad', true, i);
      box(pa, aP, vDoku, vDokuK, zs, zp, 'poklad', true, i);
      box(-pa, pa, vDoku, pv0, zs, zp, 'poklad', true, i);
      box(-pa, pa, pv1, vDokuK, zs, zp, 'poklad', true, i);
      box(-pa, pa, pv0, pv1, zs, M.dnoDoku, 'dnoDoku', true, i);
      box(-pa, pa, pv0 - 30, pv0, zp, zp + 20, 'pasy', false, i);
      box(-pa, pa, pv1, pv1 + 30, zp, zp + 20, 'pasy', false, i);
      for (let q = 0; q < 4; q++) {                                                                 // klocki stępki
        const aq = -pa + 350 + q * (M.dokL - 700) / 3;
        box(aq - 70, aq + 70, vSr - 140, vSr + 140, M.dnoDoku, zOk, 'ramie', true, i);
      }
      if (okret) {
        box(-A_.L / 2, A_.L / 2 - 260, vSr - A_.W / 2, vSr + A_.W / 2, zOk, zOk + A_.H, 'okret', true, i);
        box(A_.L / 2 - 260, A_.L / 2, vSr - A_.W * 0.32, vSr + A_.W * 0.32, zOk + 40, zOk + A_.H * 0.7, 'okret', true, i);
        box(-A_.L / 2 + 120, -A_.L / 2 + 520, vSr - A_.W * 0.3, vSr + A_.W * 0.3, zOk + A_.H, zOk + A_.H + 90, 'okretNadbudowa', true, i);
      }
      // dwa portale w poprzek niecki (belka promieniowo), nogi na pokładzie przed i za niecką — przy KOŃCACH niecki:
      // belka promieniowa zasłania w kamerze zablokowanej (z południa, 40°) pas pod sobą i ~0,8 × wysokość belki dalej na
      // północ, a tu ring biegnie prawie północ–południe — portal w środku niecki chował Atlasa wiszącego nad dokiem
      // (zrzut `03c` przebiegu 2026-12-14)
      for (const f of [-1, 1]) {
        const aq = f * (M.dokL / 2 - P.belka / 2), n0 = pv0 - 20 - P.noga / 2, n1 = pv1 + 20 + P.noga / 2;
        for (const vq of [n0, n1]) box(aq - P.noga / 2, aq + P.noga / 2, vq - P.noga / 2, vq + P.noga / 2, zp, P.goraBelki, 'portal', true, i);
        box(aq - P.belka / 2, aq + P.belka / 2, n0 - P.noga / 2, n1 + P.noga / 2, P.dolBelki, P.goraBelki, 'portal', true, i);
      }
    }
    punkty.doki.push({ i, typ: typDoku, okret, ...punkt(0, vSr), z: 0 });
    // droga serwisowa przy zewnętrznej krawędzi tarasu (blok tarasu kończy się ścianą wąwozu)
    box(-Wt, Wt, vDrogi, vTarasu, zs, zp, 'poklad', true, i);
    box(-Wt, Wt, vDrogi + 80, vTarasu - 80, zp, zp + 10, 'droga', true, i);
    for (let q = 0; q < 5; q++) {
      const aq = -Wt + (q + 0.5) * (2 * Wt) / 5;
      box(aq - 110, aq + 110, (vDrogi + vTarasu) / 2 - 14, (vDrogi + vTarasu) / 2 + 14, zp + 10, zp + 16, 'znakDrogi', false, i);
    }

    // ---------------------------------------------------------------- 3. WĄWÓZ: dno, kręgosłup z rurami, pasy, mosty
    box(-szer(vWawozuK) / 2, szer(vWawozuK) / 2, vTarasu, vWawozuK, zs, M.dno, 'dnoWawozu', true, i);
    const Wk = szer(vKreg) / 2, kp = M.kregoslup / 2;
    box(-Wk, Wk, vKreg - kp, vKreg + kp, M.dno, M.dno + 240, 'kregoslup', true, i);
    for (const [dv, h] of [[-150, 120], [0, 150], [150, 120]]) box(-Wk, Wk, vKreg + dv - h / 2, vKreg + dv + h / 2, M.dno + 240, M.dno + 240 + h, 'rura', true, i);
    // pasy: dwa po każdej stronie kręgosłupa — linie znaczników (kreski) na granicach pasów
    const pasS = (M.wawozS - M.kregoslup) / 2;
    const linie = [vTarasu + 120, vTarasu + pasS / 2, vKreg - kp - 60, vKreg + kp + 60, vWawozuK - pasS / 2, vWawozuK - 120];
    for (const vl of linie) {
      const Wl = szer(vl) / 2, nK = Math.max(4, Math.round(2 * Wl / 420));
      for (let q = 0; q < nK; q++) {
        const aq = -Wl + (q + 0.5) * 2 * Wl / nK;
        box(aq - 85, aq + 85, vl - 16, vl + 16, M.dno, M.dno + 14, 'znakPasa', false, i);
      }
    }
    if (i % 2 === 1 && i < n - 1) {
      // mostek na poziomie tarasu nad wąwozem — na granicy z następną komórką
      const am = k * szer(vKreg) / 2;
      box(am - 190, am + 190, vTarasu - 60, vWawozuK + 60, zp - 220, zp, 'most', true, i);
      punkty.mosty.push({ i, ...punkt(am, vKreg), z: zp });
    }
    punkty.wawoz.push({ i, ...punkt(0, vKreg - kp - pasS / 2), z: M.dno + 60 + A.H / 2, kreg: punkt(0, vKreg) });

    // ---------------------------------------------------------------- 4. ŚCIANA ZEWNĘTRZNA i maszynownie
    box(-Wz, Wz, vWawozuK, vZew, zs, M.scianaGora, 'scianaZew', true, i);
    if (i % 3 === 1) {
      const w = 800 + los() * 500;
      box(-w / 2, w / 2, vWawozuK + 40, vZew - 40, M.scianaGora, M.scianaGora + 500 + los() * 300, 'maszynownia', true, i);
    }

    // ---------------------------------------------------------------- wieża kontroli ruchu (schodkowa) nad rzędem hal
    if (i === iWiezy) {
      const vc = vHal * 0.5;
      const pieter = [[1500, 1300, 600], [1100, 950, 550], [760, 650, 450], [460, 400, 350]];
      let z0 = H.dach;
      for (const [w, d, h] of pieter) {
        box(-w / 2, w / 2, vc - d / 2, vc + d / 2, z0, z0 + h, 'wieza', true, i);
        box(-w / 2 - 12, w / 2 + 12, vc - d / 2 - 12, vc + d / 2 + 12, z0 + h * 0.55, z0 + h * 0.55 + 50, 'okna', false, i);
        z0 += h;
      }
      box(-50, 50, vc - 50, vc + 50, z0, z0 + 260, 'wieza', true, i);
      box(-70, 70, vc - 70, vc + 70, z0 + 260, z0 + 320, 'swiatlo', false, i);
    }
  }

  // ---------------------------------------------------------------- ruch w wąwozie (zastępniki, tylko obraz)
  const thA = thOd, span = n * dTheta;              // tor: cały łuk (kąty sceny od początku w kierunku k)
  const theta0 = k > 0 ? thA : thA - span;
  const pasS = (M.wawozS - M.kregoslup) / 2;
  const tory = [
    { v: vTarasu + pasS * 0.27, kier: 1 }, { v: vTarasu + pasS * 0.73, kier: 1 },
    { v: vWawozuK - pasS * 0.73, kier: -1 }, { v: vWawozuK - pasS * 0.27, kier: -1 }
  ];
  const nRuch = 14;
  for (let q = 0; q < nRuch; q++) {
    const t = tory[q % tory.length];
    const R = rim + t.v;
    const duzy = los() < 0.35;
    const dl = duzy ? 420 + los() * 160 : 220 + los() * 120, sz = duzy ? 170 : 110, wys = duzy ? 120 : 80;
    const v = (130 + los() * 150) * t.kier;          // j/s wzdłuż toru
    const faza = los() * span;
    const z = M.dno + 50 + wys / 2;
    ruchome.push({ R, theta0, span, omega: v / R, faza, z, a: 0, sx: dl / 2, sy: sz / 2, sz: wys / 2, rola: 'ruch', komorka: -1 });
    // światło napędu za rufą (ten sam tor i faza, przesunięte wstecz wzdłuż toru)
    const tyl = -Math.sign(v) * (dl / 2 + 22);
    ruchome.push({ R, theta0, span, omega: v / R, faza, z, a: tyl, sx: 22, sy: sz * 0.32, sz: wys * 0.3, rola: 'ruchSwiatlo', komorka: -1 });
  }

  const thSr = thOd + k * span / 2;
  ustawKomorke(thSr);
  const poczatek = punkt(0, vHal);
  return {
    wymiary: M, komorki, bryly, ruchome, punkty, n,
    luk: { od: thOd, do: thOd + k * span, dTheta, srodek: thSr, dlugosc: span * Rczolo, kierunek: k, Rczolo, Rzew },
    okno: { od, do: okno0.do, odOkna: okno0.od },
    poczatek, srodekRingu: { x: cx, y: cy }, rim,
    przekroj: { vHal, vPlyty, vDoku, vDokuK, vTarasu, vWawozuK, vZew, vKreg }
  };
}

function pusty(M) {
  return { wymiary: M, komorki: [], bryly: [], ruchome: [], punkty: { wloty: [], doki: [], wawoz: [], mosty: [] }, n: 0, luk: null, okno: null, poczatek: null };
}

/** Łuk lokalny [θ0, θ1] (rad) zajęty przez bryłę (rzut prostopadłościanu na kąty wokół środka ringu) — testy i kolizje. */
export function lukBryly(b, srodek, obrot = 0) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
  let lo = Infinity, hi = -Infinity, ref = null, rMin = Infinity, rMax = 0;
  for (const ex of [-1, 1]) for (const ey of [-1, 1]) {
    const x = b.x + ex * b.sx * c - ey * b.sy * s - srodek.x, y = b.y + ex * b.sx * s + ey * b.sy * c - srodek.y;
    const th = zawin(Math.atan2(y, x) - obrot);
    if (ref === null) ref = th;
    const d = roznica(ref, th);
    lo = Math.min(lo, d); hi = Math.max(hi, d);
    const r = Math.sqrt(x * x + y * y); rMin = Math.min(rMin, r); rMax = Math.max(rMax, r);
  }
  return { od: ref + lo, do: ref + hi, rMin, rMax };
}

/** Kąt lokalny `th` leży w łuku [od, do] (od ≤ do, mogą wychodzić poza [0, 2π)). */
export function katWLuku(th, od, dokad) {
  const d = zawin(th - od);
  return d <= dokad - od + 1e-12;
}
