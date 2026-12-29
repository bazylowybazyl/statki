// POLE BRYŁ MIASTA NA RINGU TERRA NOVY (czyste: bez three, DOM i okna; liczy je worker fizyki). Umowa: docs/nowa-gra/KONTRAKT-kolizje-ringu.md.
//
// Co tu stoi: płyta tarasu od pokładu w górę, zawinięta ściana, strop z okapem, dach i pancerz od planety (przekrój z `dzielnice21.js`), pasaże
// techniczne, a na nich wszystko, co z planu dzielnicy wypisuje `src/3d/ringStocznia/metropolia21.js`: domy, wieże, pierzeje, pałace, skwery, Korona,
// bulwar z loggiami, konsole okapu, oranżerie i perony nad kanałem. Czego obraz nie stawia (porty, przerwa na tor, miasto rozrywki, przejścia pasaży,
// odłączone działki), tego nie ma i tutaj, bo pytamy tych samych funkcji. Drzew, latarni, wiaduktu ekspresu i pojazdów pole nie zna.
//
//   const pole = utworzMiasto21({ orbita, montaz, dane: odczytajMiasto21(bajty) });   // `miasto21.bin` po rozpakowaniu
//   pole.zbierz(Q)                       // Q = [luk, bok, z, najbliżej, n wzdłuż, n w poprzek, n w górę, rodzaj]; zmienia 3–7, gdy coś jest bliżej
//   pole.odstep(luk, bok, z, out)        // samodzielne pytanie, metry; `pole.wPoblizu(luk, bok, z)`
//
// JAK TO LICZY. Miejsce świata → najbliższy punkt gruntu: droga s, głębokość t, wysokość h nad gruntem (na płaskim, na łuku i na ścianie tak samo, jak
// kładzie miasto obraz). Plan powtarza się co okres, więc działki leżą raz, w komórkach 128 m; każda czyta pole swojego modelu (`cegly21.js`).
// Dach ma ten sam plan przesunięty o 0,29 okresu i rozciągnięty w głąb.
//
// NAD DUŻĄ ZIEMIĄ (`orbita.ladRingu`) miasto stoi na płaskich wyspach (`wyspy21.js`): zostaje płyta z krawędzią od strony lądu i domy na niej, bez fali,
// stropu, dachu i pasaży. Między wyspami są tylko oranżerie i perony nad kanałem. O to, który dom stoi, pytamy raz i pamiętamy odpowiedź.
import { PLAN_TN as P, alejaKorony21, miejsceKorony21, pasmo21, przejscie21, przekrojMiasta21, rozwiniecie21, typWiezy21, wPorcie21, zgiecie21 } from '../dzielnice21.js';
import { ODCINEK_WYSP, pasDomow21 } from '../wyspy21.js';
import { wPrzerwie21 } from '../../tor21/przerwa21.js';
import { licoPlyty21 } from './lico21.js';
import { PYT, odPudla, odczytajCegly, pytajCegly } from './cegly21.js';

/** Co stoi w miejscu styku (Q[7], `out.rodzaj`): od tego zależą dźwięk i ślad. */
export const RODZAJ_MIASTA21 = Object.freeze({ grunt: 20, dom: 21, wieza: 22, dach: 23, pasaz: 24, oranzeria: 25, tor: 26, czolo: 27, dworzec: 28, rozrywka: 29, woda: 30, lewa: 31, stocznia: 32 });
const R = RODZAJ_MIASTA21;
/** Dalej niż tyle metrów pole nie odpowiada. */
export const PEWNE_MIASTA = 400;
/** Komórka działek w planie [m]: dom stoi w każdej, której dotyka. Większe od `PROMIEN_DOMU` (wieże, skwery, pałace) mają własną listę w komórkach `WIELKA`. */
export const KOMORKA = 64, PROMIEN_DOMU = 90;
/** Odległość od zabudowy z daleka: siatka planu co `krata` × `pietro` metrów, bajt = 2 m. Bliżej niż `DALEKO` liczą się prawdziwe modele, najdalej do `SZUKA` metrów. */
export const DAL = Object.freeze({ krata: 128, pietro: 64, pieter: 18, krok: 2, zapas: 96 });
const DALEKO = 140, SZUKA = 200, WIELKA = 1024, { sin, cos, sqrt, abs, floor, atan2, round } = Math, PI = Math.PI;
/** Ściana frontowa i pancerz schodzą w polu pod pokład: niżej stoi kadłub, więc styk obu brył nie robi w środku fałszywej ściany. */
const POD_POKLADEM = -1400, SCIANA = P.W - P.zalom - P.dlugoscLuku, YC = P.brzeg - P.zalom, TYL = P.pancerz + 192;
/** Granice portów R01 i M03 [przęsła], w których taras nie ma pierwszych 3900 m (`wPorcie21`). */
const KRANCE = [-5, 10, 21, 31];
/** Bryła pasażu technicznego: przesunięcie w t, ułamek wysokości, poprawka [m]. Te same punkty co w `nawierzchnia21.js` i `przekrojTarasu21`. */
const PASAZ = [-226, 0, -12, -160, .42, 0, -146, .68, 0, -138, 1, -29, -123, 1, -12, -101, 1, 16, -69, 1, 21, 45, 1, 21, 58, 1, 26, 80, 1, 26, 101, 1, 6, 155, .24, 0, 167, .235, 0, 239, 0, -12];

/**
 * Rozpakowane bajty `miasto21.bin`: linia JSON { n, drog, klasy: [[typ, dl, gl, h, pole]] }, potem dla n działek planu (kolejność i numery jak w obrazie)
 * płaszczyznami bajtów: s i t (3 bajty, ułamki długości i szerokości planu), kąt (2 bajty) i numer klasy (255 — zieleń),
 * odległość od zabudowy z daleka (`DAL`, różnice w piętrze), dalej worek cegieł modeli.
 */
export function odczytajMiasto21(bajty) {
  const k = bajty.indexOf(10), opis = JSON.parse(new TextDecoder().decode(bajty.subarray(0, k))), n = opis.n, o = k + 1;
  const liczby = (a, ile, zakres) => { const w = new Float32Array(n), sk = zakres / 256 ** ile; for (let q = 0; q < n; q++) { let v = 0; for (let b = ile - 1; b >= 0; b--) v = v * 256 + bajty[o + (a + b) * n + q]; w[q] = v * sk; } return w; };
  const nd = P.L / DAL.krata * (P.W / DAL.krata + 1) * DAL.pieter, dal = bajty.slice(o + 9 * n, o + 9 * n + nd); for (let i = 1; i < nd; i++) dal[i] = dal[i] + dal[i - 1] & 255;
  const W = odczytajCegly(bajty.subarray(o + 9 * n + nd));
  return { opis, n, dal, pola: W.pola, s: liczby(0, 3, P.L), t: liczby(3, 3, P.W), kat: liczby(6, 2, 2 * PI), klasa: bajty.slice(o + 8 * n, o + 9 * n) };
}

/** Działki planu w komórkach: raz na plik, wspólne dla obu planet. */
function ulozDzialki(D) {
  if (D.uklad) return D.uklad;
  const { n, klasa, opis, pola } = D, K = opis.klasy, { s: S, t: T } = D, C = new Float32Array(n), N = new Float32Array(n);
  for (let i = 0; i < n; i++) { C[i] = cos(D.kat[i]); N[i] = sin(D.kat[i]); }
  const kl = K.map(([typ, dl, gl, h, pole]) => { const r = sqrt(dl * dl + gl * gl) / 2 + 8; const wieza = typ >= 256 && typ < 262, px = wieza ? 104 : typ >= 290 && typ < 300 ? 216 : typ >= 270 && typ < 280 ? 868 : dl / 2 + 9, py = wieza ? 86 : typ >= 290 && typ < 300 ? 108 : typ >= 270 && typ < 280 ? 412 : gl / 2 + 11; return { typ, dl, gl, h, pole: pola[pole] ?? null, promien: r, px, py, gora: typ === -2 ? 74 : (wieza ? 690 : h) + 8, wielka: r > PROMIEN_DOMU || typ >= 256 && typ < 300 && !(typ >= 280 && typ < 290) }; });
  const nx = P.L / KOMORKA, ny = P.W / KOMORKA, od = new Uint32Array(nx * ny + 1), gora = new Float32Array(nx * ny).fill(-1), wielkie = [];
  /** Komórki, których dotyka koło działki `i`. */
  const komorki = (i, q, fn) => {
    const r = q.promien - 2, a0 = floor((S[i] - r) / KOMORKA), a1 = floor((S[i] + r) / KOMORKA), b0 = Math.max(0, floor((T[i] - r) / KOMORKA)), b1 = Math.min(ny - 1, floor((T[i] + r) / KOMORKA));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const x = Math.max(a * KOMORKA - S[i], S[i] - (a + 1) * KOMORKA, 0), y = Math.max(b * KOMORKA - T[i], T[i] - (b + 1) * KOMORKA, 0); if (x * x + y * y < r * r) fn(a - nx * floor(a / nx) + nx * b); }
  };
  for (let i = 0; i < n; i++) { if (klasa[i] === 255) continue; const q = kl[klasa[i]]; if (q.wielka) wielkie.push(i); else komorki(i, q, (g) => { od[g + 1]++; if (q.gora > gora[g]) gora[g] = q.gora; }); }
  for (let g = 0; g < nx * ny; g++) od[g + 1] += od[g];
  // w kolejności komórek, w komórce od najwyższych: numer działki, a obok s, t, promień i wysokość — większość odpada po samych tych liczbach
  const lista = new Uint32Array(od[nx * ny]), B = new Float32Array(4 * lista.length), m = od.slice(), wgWysokosci = Uint32Array.from({ length: n }, (_, i) => i).filter((i) => klasa[i] !== 255 && !kl[klasa[i]].wielka).sort((a, b) => kl[klasa[b]].gora - kl[klasa[a]].gora); for (const i of wgWysokosci) { const w = kl[klasa[i]]; komorki(i, w, (g) => { const q = m[g]++; lista[q] = i; B[4 * q] = S[i]; B[4 * q + 1] = T[i]; B[4 * q + 2] = w.promien; B[4 * q + 3] = w.gora; }); }
  // wieże, skwery i pałace: w każdej komórce kilometrowej ci, którzy sięgają do niej z zapasem pytania
  const wx = P.L / WIELKA, wy = P.W / WIELKA, W = Array.from({ length: wx * wy }, () => []);
  for (const i of wielkie) { const r = Math.max(kl[klasa[i]].promien, 125) + PEWNE_MIASTA + 60; for (let b = 0; b < wy; b++) for (let a = 0; a < wx; a++) { let ds = abs((a + .5) * WIELKA - S[i]); ds = Math.max(0, Math.min(ds, P.L - ds) - WIELKA / 2); const dt = Math.max(0, abs((b + .5) * WIELKA - T[i]) - WIELKA / 2); if (ds * ds + dt * dt < r * r) W[a + wx * b].push(i); } }
  const wOd = new Uint32Array(wx * wy + 1); W.forEach((w, g) => { wOd[g + 1] = wOd[g] + w.length; });
  const wieze = Array.from({ length: 12 }, (_, i) => pola['Wieza-' + i] ?? null);
  return (D.uklad = { S, T, C, N, kl, nx, ny, od, lista, B, gora, wx, wOd, wLista: Uint32Array.from(W.flat()), wieze });
}

export function utworzMiasto21({ orbita: o, montaz, dane }) {
  const u = rozwiniecie21(o), D = ulozDzialki(dane), { S, T, C, N, kl, nx, ny, od, lista, B: BR, gora, wx, wOd, wLista, wieze } = D, klasa = dane.klasa, pola = dane.pola, obwod = o.obwod, skala = u.skala, K = o.krok;
  // Wyspy: krawędź płyty, kawałki łuku, przy których stoi jakiś dom, i pamięć „czy działka stoi” (0 — nie pytana, 1 — tak, 2 — nie) dla okresów z domami.
  const lico = u.plaski ? licoPlyty21(o) : null, KW = lico !== null ? lico.Q : null, pol = obwod / 2, KAWALEK = 256; let domow = null, okresWysp = null, pamiec = null;
  if (lico !== null) {
    const pas = [0, 0], nk = Math.ceil((ODCINEK_WYSP[1] - ODCINEK_WYSP[0]) / KAWALEK); domow = new Uint8Array(nk); okresWysp = new Int16Array(u.powtorzenia).fill(-1); let ile = 0;
    for (let i = 0; i < nk; i++) if (pasDomow21(o, ODCINEK_WYSP[0] + (i + .5) * KAWALEK, pas)[1] > 0) for (let j = Math.max(0, i - 3); j <= i + 3 && j < nk; j++) {
      const k = floor((ODCINEK_WYSP[0] + (j + .5) * KAWALEK) / u.okres), nr = k - u.powtorzenia * floor(k / u.powtorzenia); domow[j] = 1; if (okresWysp[nr] < 0) okresWysp[nr] = ile++;
    }
    pamiec = new Uint8Array(ile * dane.n);
  }
  /** Numery montażowe działek na dachu tarasu idą po działkach i drogach planu, dalej Korona i moduły bulwaru (`numerTarasu` w metropolia21.js). */
  const DACH = dane.n + dane.opis.drog;
  // Zgięcie tarasu co ok. 236 m: jest gładkie, a liczy się przy każdym pytaniu.
  const nF = Math.ceil(obwod / 236), kF = obwod / nF, F = new Float64Array(nF + 1); for (let i = 0; i <= nF; i++) F[i] = zgiecie21(u, i * kF);
  // Zespoły z Koroną: liczba modułów bulwaru i ich krok; 0 — bez Korony.
  const zesp = new Uint8Array(u.zespoly), krokBulwaru = new Float64Array(u.zespoly), _al = { dach: {} };
  for (let i = 0; i < u.zespoly; i++) if (miejsceKorony21(u, i * u.zespol)) { alejaKorony21(u, o, i * u.zespol, _al); zesp[i] = _al.n; krokBulwaru[i] = _al.krok; }
  const bulwary = [0, 1, 2].map((i) => pola['Bulwar-' + i]), korona = pola.Korona, konsola = pola.Konsola, ogrod = pola.Ogrod, peron = pola.Peron, estakada = montaz.pola.estakada;

  const G = new Float64Array(4), poz = { y: 0, z: 0, c: 1, s: 0 }, tor = { t: 0, h: 0, w: 0 };
  /** Wynik `przekroj`: 0 odległość ze znakiem, 1–2 normalna (bok, z), 3 t, 4 h, 5 kąt gruntu, 6 krzywizna gruntu, 7–8 punkt końca ściany (y, z), 9 h dachu, 10 okap, 11 zgięcie, 12 normalna wzdłuż (tylko wyspy). */
  const E = new Float64Array(13), E2 = new Float64Array(13);
  /** `V`: 0 f, 1 zmiana f na metr, 2 s, 3 y, 4 z, 5 front gruntu (t), 6 metry za końcem miasta przy torze, 7 strona tego końca */
  const V = new Float64Array(8);
  /** Łamana okapu i dachu [y, z] × 11 (pancerz: dwa punkty w 0–3) oraz najbliższe miejsce: 25 kwadrat odległości, 26–27 wektor od ściany. */
  const PL = new Float64Array(28);
  function lamana(od_, do_) {
    const y = V[3], z = V[4]; for (let i = od_; i < do_; i += 2) {
      const ay = PL[i], az = PL[i + 1], uy = PL[i + 2] - ay, uz = PL[i + 3] - az, py = y - ay, pz = z - az, l = uy * uy + uz * uz; let q = l > 0 ? (py * uy + pz * uz) / l : 0; q = q < 0 ? 0 : q > 1 ? 1 : q;
      const dy = py - uy * q, dz = pz - uz * q, d = dy * dy + dz * dz; if (d < PL[25]) { PL[25] = d; PL[26] = dy; PL[27] = dz; }
    }
  }
  /** Płyta wyspy: od frontu do krawędzi nad lądem, wierzch na gruncie ulic. Od spodu trzyma ją kadłub. Punkt w V[2], V[3], V[4]. */
  function przekrojWyspy(X) {
    const s = V[2], y = V[3], h = V[4] - P.poziom, front = y - P.brzeg + V[5]; KW[0] = s > pol ? s - obwod : s; KW[1] = y; lico.czytaj();
    let p = KW[2], a = KW[3], b = KW[4], c = 0, d; if (front > p) { p = front; a = 0; b = 1; }
    if (h > 0 && p > 0) { d = sqrt(p * p + h * h); a *= p / d; b *= p / d; c = h / d; } else if (h > p) { d = h; a = b = 0; c = 1; } else d = p;
    X[0] = d; X[1] = b; X[2] = c; X[3] = P.brzeg - y; X[4] = h; X[5] = X[6] = 0; X[7] = P.brzeg - P.W; X[8] = P.poziom; X[9] = .14; X[10] = 0; X[12] = a;
  }
  /** Przekrój tarasu przy zgięciu X[11]: grunt od frontu, łuk, ściana, okap, dach, pancerz. Punkt w V[3], V[4]. */
  function przekroj(X) {
    if (lico !== null) { przekrojWyspy(X); return; }
    const f = X[11], y = V[3], z = V[4], front = V[5], yF = P.brzeg - front, k = f * (PI / 2 / P.dlugoscLuku), zak = k > 1e-10, fi = f * PI / 2, sf = sin(fi), cf = cos(fi);
    // grunt: płaski, łuk albo ściana — co bliżej
    let t = P.brzeg - y, h = z - P.poziom, kat = 0, krz = 0, dl = 0, gy = 0, gz = 0;
    if (t < front) { dl = t - front; t = front; }
    const zc = zak ? P.poziom + 1 / k : 0, py = zak ? YC - sf / k : YC - P.dlugoscLuku, pz = zak ? zc - cf / k : P.poziom, ye = py - cf * SCIANA, ze = pz + sf * SCIANA;
    let grunt = dl === 0 && h > 0 || dl !== 0 ? sqrt(dl * dl + (h > 0 || dl === 0 ? h * h : 0)) : -h, wBryle = dl === 0 && h < 0;      // przed frontem poniżej płyty stoi ściana frontowa: sama odległość w poziomie
    gy = dl === 0 ? 0 : -dl; gz = dl === 0 ? (h < 0 ? -1 : 1) * abs(h) : h > 0 ? h : 0;
    if (!zak && t > P.W) { grunt = 1e9; wBryle = false; }      // za końcem płaskiej ulicy stoi już attyka dachu
    if (zak && y < YC) {
      const ay = YC - y, az = zc - z, a = atan2(ay, az), rr = sqrt(ay * ay + az * az);
      if (a >= 0 && a <= fi) { t = P.zalom + a / k; h = 1 / k - rr; kat = a; krz = k; grunt = abs(h); wBryle = h < 0; const q = h < 0 ? -1 : 1; gy = q * abs(h) * sin(a); gz = q * abs(h) * cos(a); }
      else {
        const qy = y - py, qz = z - pz, uu = -qy * cf + qz * sf, hh = qy * sf + qz * cf, w = uu < 0 ? 0 : uu > SCIANA ? SCIANA : uu, dw = uu - w;
        if (uu >= 0) { t = P.zalom + P.dlugoscLuku + w; h = hh; kat = fi; krz = 0; grunt = sqrt(hh * hh + dw * dw); wBryle = hh < 0; gy = hh * sf - dw * cf; gz = hh * cf + dw * sf; }
        else { t = P.zalom + P.dlugoscLuku; h = hh; kat = fi; grunt = 1e9; wBryle = hh < 0; }      // ponad środkiem łuku: daleko od gruntu
      }
    }
    const hd = .14 + .86 * f, w0 = f > .43 ? (f - .43) / .57 : 0, ok = 3030 * w0 * w0, zg = ze + 844 * hd;
    X[3] = t + dl; X[4] = h; X[5] = kat; X[6] = krz; X[7] = ye; X[8] = ze; X[9] = hd; X[10] = ok;
    if (y <= ye) wBryle = y > P.pancerz && z < (y > TYL ? zg : zg + (TYL - y) / 192 * (ze + 700 * hd - zg));
    PL[25] = grunt < 1e8 ? grunt * grunt : 1e18; PL[26] = gy; PL[27] = gz;
    if (y < ye + ok + 900 && z > ze - 900) {
      PL[0] = ye; PL[1] = ze; PL[2] = ye; PL[3] = ze + 188 * hd; PL[4] = ye + .15 * ok; PL[5] = ze + 372 * hd; PL[6] = ye + .93 * ok; PL[7] = PL[5]; PL[8] = ye + .935 * ok; PL[9] = ze + 390 * hd; PL[10] = ye + 4 + ok; PL[11] = ze + 440 * hd;
      PL[12] = PL[10]; PL[13] = ze + 803 * hd; PL[14] = ye - 52 + .986 * ok; PL[15] = ze + 841 * hd; PL[16] = ye - 190 + .95 * ok; PL[17] = zg; PL[18] = TYL; PL[19] = zg; PL[20] = P.pancerz; PL[21] = ze + 700 * hd; lamana(0, 20);
      // płyta stropu nad ulicami: między spodem i dachem
      if (!wBryle && y > ye && y < ye + 4 + ok && z < zg) {
        const d = y - ye, spod = d < .15 * ok ? ze + (188 + 184 * d / (.15 * ok)) * hd : d < .935 * ok ? ze + 372 * hd : ze + (390 + 50 * (d - .935 * ok) / (4 + .065 * ok)) * hd, wierzch = d > .986 * ok - 52 ? ze + (841 - 38 * (d - .986 * ok + 52) / (56 + .014 * ok)) * hd : d > .95 * ok - 190 ? ze + (844 - 3 * (d - .95 * ok + 190) / (138 + .036 * ok)) * hd : zg;
        if (z > spod && z < wierzch) wBryle = true;
      }
    }
    if (y < P.pancerz + 900) { PL[0] = PL[2] = P.pancerz; PL[1] = ze + 700 * hd; PL[3] = POD_POKLADEM - 900; lamana(0, 2); }
    const d = sqrt(PL[25]), q = d > 1e-6 ? (wBryle ? -1 : 1) / d : 0; X[0] = wBryle ? -d : d; X[1] = PL[26] * q; X[2] = PL[27] * q;
  }

  // Porty, krańce miasta przy torze i miasto rozrywki leżą w kilku miejscach ringu. Poza nimi `wPorcie21` i `wPrzerwie21` zawsze mówią „nie”, więc nie pytamy.
  const WYJ = [[KRANCE[0] * K - 1500, KRANCE[3] * K + 1500], ...(o.przerwa ? [[o.przerwa.od * K - 1500, o.przerwa.do * K + 1500]] : []), ...(o.miastoB ? [[o.miastoB.uklad.s0 - 10500, o.miastoB.uklad.s0 + 48500]] : [])]; let wyjatki = false;
  function sprawdzWyjatki() { const s = V[2]; wyjatki = false; for (let i = 0; i < WYJ.length; i++) { const w = WYJ[i], x = s - w[0] - obwod * floor((s - w[0]) / obwod); if (x < w[1] - w[0]) { wyjatki = true; return; } } }

  // Granica z miastem rozrywki: kopia jego rastra odległości, żeby każde pytanie nad laguną nie wołało trzech funkcji.
  const gran = o.miastoB?.uklad.granica ?? null, ODG = gran ? new Float32Array(gran.nx * gran.ny) : null, GB = new Float64Array(1);
  if (gran) for (let j = 0; j < gran.ny; j++) for (let i = 0; i < gran.nx; i++) ODG[j * gran.nx + i] = gran.odleglosc(gran.x0 + i * gran.oczko, gran.t0 + j * gran.oczko);
  /** Metry od obszaru, z którego dawne miasto znika (ujemne w środku), w miejscu V[2], E[3] → GB[0]. */
  function doGranicy() {
    GB[0] = 1e6; if (gran === null || !wyjatki) return; const x = V[2] - o.miastoB.uklad.s0, t = E[3] > 0 ? E[3] : 0, a = (x - obwod * round((x - 18000) / obwod) - gran.x0) / gran.oczko, b = (t - gran.t0) / gran.oczko; if (!(a >= 0 && b >= 0 && a < gran.nx - 1 && b < gran.ny - 1)) return;
    const i = a | 0, j = b | 0, k = j * gran.nx + i, c = a - i, d = b - j; GB[0] = (ODG[k] * (1 - c) + ODG[k + 1] * c) * (1 - d) + (ODG[k + gran.nx] * (1 - c) + ODG[k + gran.nx + 1] * c) * d;
  }

  const zgiecieW = () => { let x = V[2] / kF; x -= nF * floor(x / nF); const i = x | 0, a = x - i; V[0] = F[i] + (F[i + 1] - F[i]) * a; V[1] = (F[i + 1] - F[i]) / kF; };
  /** Styk bliżej niż dotąd: metry, normalna (wzdłuż, bok, z), rodzaj. */
  function wpisz(Q, d, a, b, c, rodzaj) { Q[3] = d; const l = sqrt(a * a + b * b + c * c), q = l > 1e-9 ? 1 / l : 0; Q[4] = a * q; Q[5] = b * q; Q[6] = c * q; Q[7] = rodzaj; }

  /** Taras z obciętymi końcami (przerwa na tor) i frontem cofniętym w portach. */
  function taras(Q) {
    const s = V[2], p = o.przerwa; let ds = 0, zwrot = 0, sTarasu = s;
    if (p) {      // w przerwie najbliższy koniec miasta: A kończy się na krawędzi, B zaczyna się za salami Klifu
      const a = p.od * K, b = p.do * K, x = s - obwod * floor((s - a) / obwod); if (x > a && x < b) { const wA = x - a, wB = b - x; if (wA < wB) { ds = wA; zwrot = 1; sTarasu = s - wA - .01; } else { ds = wB; zwrot = -1; sTarasu = s + wB + .01; } if (ds > PEWNE_MIASTA) return false; } }
    V[2] = sTarasu; zgiecieW(); V[2] = s; V[5] = wyjatki && wPorcie21(o, sTarasu, 0) && !(o.miastoB && o.miastoB.usuwa(sTarasu, 0, 0)) ? P.zaplecze : 0;
    E[11] = V[0]; przekroj(E);
    let d = E[0], a = E[12], b = E[1], c = E[2];
    if (V[1] !== 0 && abs(d) < 1200) { E2[11] = V[0] + V[1] * 8; przekroj(E2); const g = (E2[0] - d) / 8, l = 1 / sqrt(1 + g * g); if (abs(g) < 2) { d *= l; a = g; } }
    V[6] = ds; V[7] = zwrot; if (ds > 0) { if (d > 0) { const w = sqrt(d * d + ds * ds); a = ds * zwrot / w; b *= d / w; c *= d / w; d = w; } else { d = ds; a = zwrot; b = c = 0; } }
    // Pas przy kanale, który oddało miasto Palma Nova (ujście Zapadliska, laguna): obraz nie stawia tam ściany frontowej tarasu (`nawierzchnia21.js`, `front`).
    // Najbliższa jest ta, która zaczyna się na końcu pasa.
    if (ds === 0 && wyjatki && o.miastoB && E[3] < 0 && E[4] < 0 && o.miastoB.usuwa(s, 0, 0)) {
      const pb = o.miastoB.uklad.pas, x0 = s - o.miastoB.uklad.s0, x = x0 - obwod * round((x0 - 18000) / obwod), l = x - pb[0], r = pb[1] - x, e = l < r ? l : r, w = sqrt(d * d + e * e);
      if (w >= Q[3]) return true; b *= d / w; c *= d / w; a = (l < r ? e : -e) / w; d = w;
    }
    if (d < -PEWNE_MIASTA) d = -PEWNE_MIASTA; doGranicy();
    // tuż za ścianą frontową bliżej jest do niej niż do ulicy: kto w nią wszedł, wychodzi w stronę kanału (`bezPlyty` musi znać głębokość pod ulicą, więc dopiero tutaj)
    const zaFrontem = E[3] - V[5]; if (d < 0 && d < -zaFrontem && zaFrontem > 0 && E[4] < 0 && E[3] < P.zalom && !bezPlyty()) { d = -zaFrontem; a = 0; b = 1; c = 0; }
    if (d < Q[3] && !bezPlyty()) wpisz(Q, d, a, b, c, lico !== null || E[4] < 60 && abs(E[0]) > abs(E[4]) - 1 && E[3] < P.W ? R.grunt : R.dach);
    // w porcie grunt przy kanale zaczyna się głębiej, ale obok, za granicą portu, stoi zwykły front tarasu
    if (V[5] > 0 && ds === 0 && V[3] > P.brzeg - P.zaplecze - PEWNE_MIASTA) {
      const x = s - obwod * round(s / obwod); let naj = 1e9, zn = 0; for (let k = 0; k < 4; k++) { const w = KRANCE[k] * K - x; if (abs(w) < naj) { naj = abs(w); zn = w > 0 ? -1 : 1; } }
      if (naj < Q[3]) { V[5] = 0; E2[11] = V[0]; przekroj(E2); V[5] = P.zaplecze; const w = E2[0]; if (w > 0) { const l = sqrt(w * w + naj * naj); if (l < Q[3]) wpisz(Q, l, zn * naj, E2[1] * w, E2[2] * w, R.grunt); } else if (naj < Q[3]) wpisz(Q, naj, zn, 0, 0, R.grunt); }
    }
    return true;
  }
  /** Palma Nova: płyty tarasu pod nowym gruntem nie ma. Strop i dach nad miastem zostają. */
  const bezPlyty = () => GB[0] < -18 && E[3] < P.W && (lico !== null || abs(E[4]) <= abs(E[0]) + 1.5);

  /** Pasaż techniczny: wielokąt w przekroju nad gruntem. Na łuku metr gruntu jest wyżej krótszy (`sc`). */
  function pasaze(Q) {
    const f = V[0]; if (f <= .095 || E[3] < 10300 || E[3] > 17500) return; const s = V[2], nr = E[3] < 13700 ? 0 : 1, sk = Math.min(1, (f - .095) * 3.2);
    pasmo21(u, s, nr, tor); const h = E[4], sc = Math.max(.5, 1 - (h > 0 ? h : 0) * E[6]), sw = tor.w * sc, dt = (E[3] - tor.t) * sc; if (abs(dt) > 250 * sw + Q[3] || h > tor.h * sk + 40 + Q[3] || h < -60) return;
    if (!montaz.obecny(montaz.adres(floor(s / K), estakada + nr))) return;
    let naj = 1e18, nt = 0, nh = 0, w = false, pt = 239 * sw, ph = Math.max(-11, (-12 + 11) * sk - 11);
    for (let i = 0; i < 42; i += 3) {
      const qt = PASAZ[i] * sw, qh = (PASAZ[i + 1] * tor.h + PASAZ[i + 2] + 11) * sk - 11, ut = qt - pt, uh = qh - ph, l = ut * ut + uh * uh; let q = l > 0 ? ((dt - pt) * ut + (h - ph) * uh) / l : 0; q = q < 0 ? 0 : q > 1 ? 1 : q;
      const a = dt - pt - ut * q, b = h - ph - uh * q, d2 = a * a + b * b; if (i > 0 && d2 < naj) { naj = d2; nt = a; nh = b; }      // pierwszy bok leży na gruncie
      if ((ph > h) !== (qh > h) && dt < (qt - pt) * (h - ph) / (qh - ph) + pt) w = !w; pt = qt; ph = qh;
    }
    const m = sqrt(naj), ds = V[6]; let d = w ? -m : m, a = 0; const q = w ? -1 : 1, cs = cos(E[5]), sn = sin(E[5]); if (ds > 0) { a = V[7] * ds; d = w ? ds : sqrt(m * m + ds * ds); if (w) nt = nh = 0; } if (d < Q[3]) wpisz(Q, d, a, (-nt * cs + nh * sn) * q, (nt * sn + nh * cs) * q, R.pasaz);
  }

  // Miejsce pytania w planie i układ lokalny gruntu. L: 0 s planu, 1 t planu, 2 wysokość, 3 metry na metr s, 4 metry na metr t, 5 skos t od s, 6 przesunięcie
  // wzdłuż od nachylenia, 7–8 cosinus i sinus gruntu, 9 pochylenie wzdłuż, 10 początek okresu, 11 numer okresu, 12 dach (1), 13–14 przesunięcie od działki, o którą
  // pytamy (metry planu w s i t), 15 o ile jej podstawa leży pod gruntem
  const L = new Float64Array(16);
  /** Pole modelu działki `i` w tym miejscu: metry i normalna w osiach modelu (G). */
  function dzialka(Q, i, q, pole, rodzaj) {
    const dS = L[13], dT = L[14], dol = L[15], a = dS * L[3] + L[6], b = (dT + L[5] * dS) * L[4], c = C[i], n = N[i], x = a * c + b * n, y = a * n - b * c, z = L[2] + dol, naj = Q[3];
    // najpierw samo pudło modelu: pole czyta się tylko dla kandydatów
    let ex = abs(x) - q.px, ey = abs(y) - q.py, ez = z - q.gora; ex = ex > 0 ? ex : 0; ey = ey > 0 ? ey : 0; ez = ez > 0 ? ez : 0; const p2 = ex * ex + ey * ey + ez * ez; if (p2 > 0 && (naj <= 0 || p2 >= naj * naj)) return false;
    PYT[0] = x; PYT[1] = y; PYT[2] = z; pytajCegly(pole, G); const d = PYT[3]; if (d >= Q[3] || !stoi(i, round((L[0] - dS - S[i]) / P.L))) return false;
    // z osi modelu na (s, t, normalna gruntu), potem na osie ringu
    const ns = G[0] * c + G[1] * n, nt = G[0] * n - G[1] * c, nn = G[2], g = L[9], l = 1 / sqrt(1 + g * g), A = (ns - g * nn) * l, B = (nn + g * ns) * l; wpisz(Q, d, A, -nt * L[7] + B * L[8], nt * L[8] + B * L[7], rodzaj); return true;
  }
  /** Czy obraz stawia działkę `i` w okresie o `obok` dalej od bieżącego: te same pytania co `metropolia21.js`. */
  function stoi(i, obok) {
    const q = kl[klasa[i]], s = L[10] + obok * u.okres + S[i] * skala, t = T[i], typ = q.typ, okres = L[11] + obok;
    if (lico !== null) {
      const nr = okresWysp[okres - u.powtorzenia * floor(okres / u.powtorzenia)]; if (nr < 0) return false; const m = nr * dane.n + i;
      if (pamiec[m] === 0) { const duzy = typ >= 256 && typ < 280 || typ >= 290 && typ < 300, r = !duzy ? q.dl * .55 : typ >= 290 ? 230 : typ >= 270 ? 905 : 125; pamiec[m] = wPorcie21(o, s, t, r) || !duzy && o.przerwa && wPrzerwie21(o, s, obrys(i, q)) ? 2 : 1; }
      return pamiec[m] === 1 && montaz.obecny(montaz.dzialka(okres, i));
    }
    if (L[12] === 1) {
      const m = (t / P.W - .044) / .47; if (m > .911 || m < (typ >= 256 ? .074 : .058) || typ >= 270 && typ < 280 || typ === -2) return false;
      if (zgiecie21(u, s) < .866) return false; if (m < .202) { const z = round(s / u.zespol), sc = z * u.zespol; if (zesp[z - u.zespoly * floor(z / u.zespoly)] > 0 && abs(s - sc) < 1320) return false; }
      return !(wyjatki && o.przerwa && wPrzerwie21(o, s, obrys(i, q))) && montaz.obecny(montaz.dzialka(okres, DACH + i));
    }
    if (typ === -2) return !(wyjatki && o.przerwa && wPrzerwie21(o, s, obrys(i, q))) && !(wyjatki && o.miastoB && o.miastoB.usuwa(s, t, q.dl * .55)) && montaz.obecny(montaz.dzialka(okres, i));
    if (typ >= 256 && typ < 280 || typ >= 290 && typ < 300) { const palac = typ >= 270 && typ < 280, skwer = typ >= 290; return !(wyjatki && wPorcie21(o, s, t, palac ? 905 : skwer ? 230 : 125) || t > 10000 && przejscie21(u, s, t, skwer ? 223 : 138)) && montaz.obecny(montaz.dzialka(okres, i)); }
    return !(wyjatki && (wPorcie21(o, s, t, q.dl * .55) || o.przerwa && wPrzerwie21(o, s, obrys(i, q))) || t > 10000 && przejscie21(u, s, t, q.dl * .56)) && montaz.obecny(montaz.dzialka(okres, i));
  }
  const obrys = (i, q) => abs(C[i]) * q.dl * .5 + abs(N[i]) * q.gl * .5 + .5;

  const dal = dane.dal, DX = P.L / DAL.krata, DY = P.W / DAL.krata + 1;
  /** Metry do zabudowy z siatki `DAL`, na pewno nie za dużo; w G[3], a nachylenie w G[0…2] (s, t, h). Między węzłami dom bywa bliżej niż w każdym z nich, stąd `zapas`: pół przekątnej oczka. */
  function zDaleka() {
    let a = L[0] / DAL.krata, b = L[1] / DAL.krata, c = L[2] / DAL.pietro; b = b < 0 ? 0 : b > DY - 1.001 ? DY - 1.001 : b; c = c < 0 ? 0 : c > DAL.pieter - 1.001 ? DAL.pieter - 1.001 : c;
    let i = floor(a); a -= i; i -= DX * floor(i / DX); const i1 = i + 1 === DX ? 0 : i + 1, j = b | 0, k = c | 0; b -= j; c -= k; const g = DX * (j + DY * k), g1 = g + DX, g2 = g + DX * DY, g3 = g2 + DX, T_ = dal;
    const v0 = T_[g + i], v1 = T_[g + i1], v2 = T_[g1 + i], v3 = T_[g1 + i1], v4 = T_[g2 + i], v5 = T_[g2 + i1], v6 = T_[g3 + i], v7 = T_[g3 + i1], p0 = v0 + (v1 - v0) * a, p1 = v2 + (v3 - v2) * a, p2 = v4 + (v5 - v4) * a, p3 = v6 + (v7 - v6) * a, q0 = p0 + (p1 - p0) * b, q1 = p2 + (p3 - p2) * b;
    G[0] = (((v1 - v0) * (1 - b) + (v3 - v2) * b) * (1 - c) + ((v5 - v4) * (1 - b) + (v7 - v6) * b) * c) / DAL.krata; G[1] = ((p1 - p0) * (1 - c) + (p3 - p2) * c) / DAL.krata; G[2] = (q1 - q0) / DAL.pietro;
    const v = (q0 + (q1 - q0) * c) * DAL.krok, w = v * v - DAL.zapas * DAL.zapas; G[3] = w > 0 ? sqrt(w) * Math.min(1, L[3], abs(L[4])) : 0;
  }
  /** Zabudowa planu wokół miejsca w L. */
  function dzialki(Q) {
    const h = L[2], s0 = L[0], t0 = L[1], ms = L[3], mt = L[4]; if (h > 1088 || h < -60) return;
    zDaleka(); const dd = G[3]; if (dd >= Q[3]) return;
    if (dd > DALEKO) { const zn = mt < 0 ? -1 : 1, nt = G[1], nn = G[2]; wpisz(Q, dd, G[0], -zn * nt * L[7] + nn * L[8], zn * nt * L[8] + nn * L[7], R.dom); return; }
    // wieże, skwery, pałace
    { const a = floor(s0 / WIELKA) % wx, b = floor(t0 / WIELKA), dach = L[12] === 1; if (b >= 0 && b < P.W / WIELKA) for (let m = wOd[a + wx * b], e = wOd[a + wx * b + 1]; m < e; m++) {
      const i = wLista[m], q = kl[klasa[i]], typ = q.typ; let dS = s0 - S[i]; dS -= P.L * round(dS / P.L); const dT = t0 - T[i], ex = abs(dS) * ms, ey = abs(dT * mt), r = (typ < 262 ? 135 : q.promien) + Math.max(0, Q[3]); if (ex > r || ey > r || h - q.gora > Q[3]) continue;
      const pole = typ < 262 ? wieze[typWiezy21(u, L[11] + round((s0 - dS - S[i]) / P.L), S[i], T[i], typ, dach) - 256] : q.pole; if (pole !== null) { L[13] = dS; L[14] = dT; L[15] = dach ? (typ >= 290 ? 3.5 : 5) : typ >= 270 && typ < 290 ? 1 : 2; dzialka(Q, i, q, pole, R.wieza); }
    } }
    // domy: najpierw komórka pod nami, potem okno, którego dalsze nie mogą poprawić
    const cs = floor(s0 / KOMORKA), ct = floor(t0 / KOMORKA), sm = abs(mt); komorka(Q, cs, ct);
    let r = Q[3] > 1 ? Q[3] : 1; if (r > SZUKA) r = SZUKA; const a0 = floor((s0 - r / ms) / KOMORKA), a1 = floor((s0 + r / ms) / KOMORKA), b0 = Math.max(0, floor((t0 - r / sm) / KOMORKA)), b1 = Math.min(ny - 1, floor((t0 + r / sm) / KOMORKA));
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) if (a !== cs || b !== ct) komorka(Q, a, b);
    if (Q[3] > SZUKA) wpisz(Q, SZUKA, 0, L[8], L[7], R.dom);      // siatka z daleka mówi, że coś tu stoi, a stoi dalej albo wcale: odpowiedź ostrożna
  }
  function komorka(Q, a, b) {
    if (b < 0 || b >= ny) return; const g = (a - nx * floor(a / nx)) + nx * b, szczyt = gora[g]; if (szczyt < 0) return;
    const s0 = L[0], t0 = L[1], h = L[2], ms = L[3], mt = L[4], dg = h > szczyt ? h - szczyt : 0; let naj = Q[3] > 0 ? Q[3] : 0, naj2 = naj * naj + 1e-9; if (dg * dg >= naj2) return;
    let x = s0 - a * KOMORKA, y = t0 - b * KOMORKA; x = (x < 0 ? -x : x > KOMORKA ? x - KOMORKA : 0) * ms; y = (y < 0 ? -y : y > KOMORKA ? y - KOMORKA : 0) * mt; if (x * x + y * y + dg * dg > naj2) return;
    const dach = L[12] === 1;
    for (let m = od[g] * 4, e = od[g + 1] * 4; m < e; m += 4) {
      let dS = s0 - BR[m]; if (dS > P.L / 2) dS -= P.L; else if (dS < -P.L / 2) dS += P.L; const dT = t0 - BR[m + 1], ex = dS * ms, ey = dT * mt, r = BR[m + 2] + naj, w = ex * ex + ey * ey; if (h - BR[m + 3] > naj) break; if (w >= r * r) continue;      // dalsze w komórce są jeszcze niższe
      const i = lista[m >> 2], q = kl[klasa[i]]; if (q.pole === null) continue; L[13] = dS; L[14] = dT; L[15] = dach ? (q.typ >= 300 ? .31 : q.typ >= 280 ? 1.8 : .54) : q.typ === -2 ? -33.4 : .27; if (dzialka(Q, i, q, q.pole, R.dom)) naj = Q[3] > 0 ? Q[3] : 0;
    }
  }

  function zabudowaTarasu(Q) {
    const t = E[3], h = E[4], s = V[2], kat = E[5]; if (t <= -400 || t >= P.W + 100 || h > 1100 || h < -60) return;
    // domy stoją tylko na płycie, więc nie są bliżej niż jej krawędź; między wyspami nie ma ich wcale
    if (lico !== null && (KW[2] > SZUKA || KW[2] >= Q[3] || !(domow[floor((KW[0] - ODCINEK_WYSP[0]) / KAWALEK)] > 0))) return;
    // w głębi portu i miasta rozrywki nie stoi ani jedna działka planu: szkoda pytać o każdą z osobna
    const glab = -(SZUKA + PROMIEN_DOMU + 20); if (V[6] === 0 && (GB[0] < glab || V[5] > 0 && wPorcie21(o, s, t, glab))) return;
    const k = floor(s / u.okres), w = 1 + (P.brzeg - t * cos(kat)) / o.r; L[10] = k * u.okres; L[11] = k; L[0] = (s - L[10]) / skala; L[1] = t; L[2] = h; L[3] = skala * w; L[4] = Math.max(.6, 1 - Math.max(0, h) * E[6]); L[5] = 0; L[6] = 0; L[7] = cos(kat); L[8] = sin(kat); L[9] = 0; L[12] = 0;
    if (V[1] !== 0 && t > P.zalom) {      // taras się podnosi: działki stoją prostopadle do pochyłości, a rzędy idą lekko skosem
      przekrojMiasta21(poz, V[0], t); const y = poz.y, z = poz.z, c = poz.c, n = poz.s; przekrojMiasta21(poz, V[0] + V[1] * 4, t); const g = ((poz.y - y) * n + (poz.z - z) * c) / (4 * w), q = (-(poz.y - y) * c + (poz.z - z) * n) / 4, l = sqrt(1 + g * g);
      L[2] = h / l; L[3] = skala * w * l; L[5] = q * skala; L[6] = g * h / l; L[9] = g;
    }
    dzialki(Q);
  }
  /** Dach: ten sam plan przesunięty o 0,29 okresu, w głąb rozciągnięty między krawędzią i tyłem. */
  function zabudowaDachu(Q) {
    const s = V[2], y = V[3], z = V[4], f = V[0]; if (f < .80) return; const ze = E[8], hd = E[9], ok = E[10], ye = E[7], dach = ze + 844 * hd, h = z - dach; if (h < -90 || h > 1100 || y > ye + ok + 700) return;
    const przod = ye - 190 + .95 * ok, w = 1 + y / o.r, gl = TYL - przod, g = V[1] === 0 ? 0 : (przekrojMiasta21(poz, f + V[1] * 8, P.W).z + 844 * (.14 + .86 * (f + V[1] * 8)) - dach) / (8 * w), l = sqrt(1 + g * g);
    const z0 = round(s / u.zespol), nrZ = z0 - u.zespoly * floor(z0 / u.zespoly), sc = z0 * u.zespol;
    if (zesp[nrZ] > 0 && abs(s - sc) < zesp[nrZ] * krokBulwaru[nrZ] + PEWNE_MIASTA) {
      // Korona i moduły bulwaru z loggiami: płaska półka, osie wprost z ringu
      if (!(wyjatki && o.przerwa && wPrzerwie21(o, sc, 1290)) && montaz.obecny(montaz.dzialka(round(sc / u.okres), DACH + dane.n))) { A[0] = (s - sc) * w; A[1] = y - przod - gl * .126; A[2] = h + 28; A[3] = A[4] = 1; prosto(Q, korona, R.wieza); }
      const kb = krokBulwaru[nrZ], x = (s - sc) / kb, i0 = floor(x), n = zesp[nrZ], i1 = x - i0 > .5 ? i0 + 1 : i0 - 1; A[1] = y - przod; A[2] = h; A[3] = A[4] = 1; A[5] = sc; A[6] = kb; A[7] = w; modulBulwaru(Q, n, i0); modulBulwaru(Q, n, i1);
    }
    const k = floor(s / u.okres + .29), q = (y - przod) / gl; L[10] = (k - .29) * u.okres; L[11] = k; L[0] = (s - L[10]) / skala; L[1] = (q * .47 + .044) * P.W; L[2] = h / l; L[3] = skala * w * l; L[4] = -gl / (.47 * P.W); L[5] = 0; L[6] = g * h / l; L[7] = 1; L[8] = 0; L[9] = g; L[12] = 1;
    if (L[1] > 1000 && L[1] < 9100) dzialki(Q);
  }
  function modulBulwaru(Q, n, i) {
    if (i < -n || i >= n) return; const sc = A[5], kb = A[6], s = sc + (i + .5) * kb; if (wyjatki && o.przerwa && wPrzerwie21(o, s, kb / 2) || !montaz.obecny(montaz.dzialka(round(sc / u.okres), DACH + dane.n + 17 + i))) return;
    A[0] = (V[2] - s) * A[7]; prosto(Q, bulwary[(i + 39 + (i % 5 === 0 ? 1 : 0)) % 3], R.wieza);
  }
  /** Model w osiach ringu (lot, kosmos, góra) ze skalą w poprzek i w górę: miejsce i skala w A. */
  const A = new Float64Array(8);
  function prosto(Q, pole, rodzaj) {
    const x = A[0], y = A[1], z = A[2], sy = A[3], sz = A[4], m = Math.min(1, sy, sz), p = odPudla(pole, x, y / sy, z / sz); if (p * m >= Q[3]) return; PYT[0] = x; PYT[1] = y / sy; PYT[2] = z / sz; pytajCegly(pole, G); const d = PYT[3] * m; if (d < Q[3]) wpisz(Q, d, G[0], G[1] / sy, G[2] / sz, rodzaj);
  }

  function konsole(Q) {
    const f = V[0]; if (f < .90 || V[3] < E[7] - 430 || V[3] > E[7] + 2950 || V[4] < E[8] - 1060 || V[4] > E[8] + 800) return; const x = V[2] / K, i0 = floor(x), i1 = x - i0 > .5 ? i0 + 1 : i0 - 1; konsolaPrzesla(Q, i0); konsolaPrzesla(Q, i1);
  }
  function konsolaPrzesla(Q, i) {      // co drugie przęsło, jak w obrazie
    if ((montaz.adres(i, 0) & 16) !== 0) return; const s = (i + .5) * K, f = zgiecie21(u, s); if (f < .91 || !montaz.obecny(montaz.adres(i, montaz.pola.konsola))) return;
    przekrojMiasta21(poz, f, P.W); const w = (f - .43) / .57; A[0] = (V[2] - s) * (1 + poz.y / o.r); A[1] = V[3] - poz.y; A[2] = V[4] - poz.z; A[3] = w * w; A[4] = .14 + .86 * f; prosto(Q, konsola, R.dach);
  }
  /** Oranżerie i perony szybkiej kolei na pasażu przy kanale: cztery na przęsło. */
  function oranzerie(Q) {
    const x = V[2] / (K / 4), i0 = floor(x), i1 = x - i0 > .5 ? i0 + 1 : i0 - 1; oranzeria(Q, i0); oranzeria(Q, i1);
  }
  function oranzeria(Q, m) {
    const i = floor(m / 4), k = m - 4 * i, s = (m + .5) * K / 4; if (wyjatki && wPorcie21(o, s, 0)) return; const id = montaz.adres(i, montaz.pola.ogrod + k); if (!montaz.obecny(id)) return;
    A[0] = (V[2] - s) * (1 + (P.brzeg + 235) / o.r); A[1] = V[3] - P.brzeg - 235; A[2] = V[4] - P.poziom; A[3] = A[4] = 1; prosto(Q, ((id >> 2) % 3 === 0 && k === 1) || ((id >> 2) % 5 === 0 && k === 3) ? peron : ogrod, R.oranzeria);
  }

  // nad płaską wyspą najwyżej sięga wieża
  const pas = Object.freeze({ bokOd: (lico !== null ? P.brzeg - P.W : P.pancerz) - 60, bokDo: -1780, zOd: POD_POKLADEM, zDo: lico !== null ? P.poziom + 720 : 9900 });
  const pole = {
    /** Przekrój ringu, poza którym na pewno nic z miasta nie stoi [m]. */
    pas,
    zbierz(Q) {
      const y = Q[1], z = Q[2]; if (y > pas.bokDo + PEWNE_MIASTA || y < pas.bokOd - PEWNE_MIASTA || z < POD_POKLADEM || z > pas.zDo + PEWNE_MIASTA) return;
      V[2] = Q[0] - obwod * floor(Q[0] / obwod); V[3] = y; V[4] = z; sprawdzWyjatki(); if (!taras(Q)) return;
      if (y > P.brzeg - 60 && z > P.poziom - 500 && z < P.poziom + 600) oranzerie(Q);
      if (abs(E[4]) < 1200 && E[3] < P.W) { pasaze(Q); zabudowaTarasu(Q); }
      if (V[0] > .8 && z > E[8] - 500) zabudowaDachu(Q); konsole(Q);
    },
    wPoblizu(luk, bok, z) {
      if (bok > pas.bokDo + PEWNE_MIASTA || bok < pas.bokOd - PEWNE_MIASTA || z < POD_POKLADEM || z > pas.zDo + PEWNE_MIASTA) return false;
      V[2] = luk - obwod * floor(luk / obwod); zgiecieW(); return z < P.poziom + 1500 + 8900 * sin(V[0] * PI / 2) && !(o.przerwa && wPrzerwie21(o, luk, -PEWNE_MIASTA));
    }
  };
  const Q0 = new Float64Array(8);
  pole.odstep = (luk, bok, z, out) => { Q0[0] = luk; Q0[1] = bok; Q0[2] = z; Q0[3] = PEWNE_MIASTA; Q0[4] = Q0[5] = Q0[6] = Q0[7] = 0; pole.zbierz(Q0); if (out) { out.n[0] = Q0[4]; out.n[1] = Q0[5]; out.n[2] = Q0[6]; out.rodzaj = Q0[7]; } return Q0[3]; };
  return pole;
}
