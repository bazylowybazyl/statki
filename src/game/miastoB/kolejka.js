// PALMA NOVA — WIELKA KOLEJKA „GOLFSZTROM” (czyste: bez three, DOM i okna). Trasa 81 km, rama toru i miejsca 26 składów z rozkładu.
// Umowa: docs/nowa-gra/KONTRAKT-miasto-rozrywki-w-grze.md, „Kolejka”. Liczby pochodzą z projektu (`koncepcje/miasto-rozrywki/kolejka.py`):
// zapisuje je `scripts/blender/tor21/miasto-b/kolejka/eksport.py` do assets/terra-nova/miasto-b/kolejka.json i kolejka-tor.bin.
//
// PLAN (x, g, h) jak w `uklad.js`. Krzywa to tor głowy pasażera, szyny leżą 12 m niżej, spód belki 36 m niżej.
// Droga `s` rośnie w kierunku jazdy: 0 … L, okresowo. Tor dworca przydziela kolejność przyjazdów, nie numer składu: przy 26 składach i czterech
// torach stały przydział postawiłby co obieg dwa składy przy jednym peronie.
//
//   const K = utworzKolejke(opis, bufor);  K.drogi(czas, S);  K.tory(czas, J);  K.ramka(K.sWagonu(S[nr], i), wy, J[nr])

const { floor, sqrt, min, max, sin, PI } = Math, POM = new Float64Array(2);

/** Miejsca liczb w ramie: punkt, kierunek jazdy, w bok i w górę. */
export const RAMA = Object.freeze({ P: 0, T: 3, R: 6, U: 9, ILE: 12 });

/** `opis` — kolejka.json, `bufor` — ArrayBuffer kolejka-tor.bin (punkty f32 × 3, kierunek i16 × 3, góra i16 × 3, chwila f32). */
export function utworzKolejke(opis, bufor) {
  const { L, n, x0, skladow, wagonow, postoj, znaki: zn, tory: TORY, luki, strefy } = opis;
  let od = 0; const wez = (T, ile) => { const a = new T(bufor.slice(od, od + ile * T.BYTES_PER_ELEMENT)); od += ile * T.BYTES_PER_ELEMENT; return a; };
  const Pt = wez(Float32Array, 3 * n), Tt = wez(Int16Array, 3 * n), Ut = wez(Int16Array, 3 * n), czasy = wez(Float32Array, n);
  const krok = L / n, czas = opis.czas, obieg = czas + postoj, i16 = 1 / 32767;
  const wPetli = (s) => s - floor(s / L) * L;

  // ── Dworzec: tor 0 … 3 odsuwa się w bok od osi trasy ──
  const a0 = zn.peron0, dlDworca = zn.odjazd - zn.peron0;
  // Wyjazd jest gładki w czasie jazdy, nie w drodze: skład już przyspiesza, a w bok ma dostać mniej niż pół g.
  const [v0, ac] = opis.wyjazd, tw0 = -60 / v0, tw1 = (sqrt(v0 * v0 + 380 * ac) - v0) / ac;
  /** 0 — jeden tor, 1 — cztery tory przy peronach. */
  function rozjazd(s) {
    let d = s - a0 + L / 2; d -= floor(d / L) * L + L / 2; if (d <= -420 || d >= dlDworca + 190) return 0; if (d >= -120 && d <= dlDworca - 60) return 1;
    const w = d - dlDworca, q = d < 0 ? (d + 420) / 300 : (tw1 - (w < 0 ? w / v0 : (sqrt(v0 * v0 + 2 * ac * w) - v0) / ac)) / (tw1 - tw0); return q * q * q * (q * (q * 6 - 15) + 10);
  }

  /** Rama toru w metrze drogi `s` w planie; `bok` — przesunięcie w bok od osi trasy [m] (dworzec). Wynik w `wy` (układ `RAMA`). */
  function ramkaBok(s, wy, bok = 0) { wy[0] = s; wy[1] = bok; return ramkaZ(wy); }
  /** To samo z wejściem w tablicy (`wy[0]` — droga, `wy[1]` — przesunięcie w bok): liczba podana funkcji w pętli klatki byłaby w V8 nowym obiektem. */
  function ramkaZ(wy) {
    const s = wy[0], bok = wy[1], a = (s - floor(s / L) * L) / krok, k = floor(a), f = a - k, i = 3 * (k % n), j = 3 * ((k + 1) % n), e = 1 - f;
    let tx = (Tt[i] * e + Tt[j] * f) * i16, tg = (Tt[i + 1] * e + Tt[j + 1] * f) * i16, th = (Tt[i + 2] * e + Tt[j + 2] * f) * i16, d = 1 / sqrt(tx * tx + tg * tg + th * th); tx *= d; tg *= d; th *= d;
    let ux = (Ut[i] * e + Ut[j] * f) * i16, ug = (Ut[i + 1] * e + Ut[j + 1] * f) * i16, uh = (Ut[i + 2] * e + Ut[j + 2] * f) * i16; const r = ux * tx + ug * tg + uh * th; ux -= r * tx; ug -= r * tg; uh -= r * th; d = 1 / sqrt(ux * ux + ug * ug + uh * uh); ux *= d; ug *= d; uh *= d;
    wy[0] = Pt[i] * e + Pt[j] * f + x0 - tg * bok; wy[1] = Pt[i + 1] * e + Pt[j + 1] * f + tx * bok; wy[2] = Pt[i + 2] * e + Pt[j + 2] * f;
    wy[3] = tx; wy[4] = tg; wy[5] = th; wy[6] = tg * uh - th * ug; wy[7] = th * ux - tx * uh; wy[8] = tx * ug - tg * ux; wy[9] = ux; wy[10] = ug; wy[11] = uh;
    return wy;
  }
  /** `tor` — numer toru dworca 0 … 3 albo −1: oś trasy. */
  function ramka(s, wy, tor = -1) { wy[0] = s; return ramkaToru(wy, tor); }
  function ramkaToru(wy, tor) { wy[1] = tor < 0 ? 0 : rozjazd(wy[0]) * TORY[tor]; return ramkaZ(wy); }
  /** Rama iglicy w metrze `wy[0]` (niżej `bokIglicy`). */
  function ramkaIglicy(wy, S, J) { bokIglicyZ(wy, S, J); return ramkaZ(wy); }

  // ── Rozkład ──
  const chwila = (s) => { const a = wPetli(s) / krok, i = min(n - 1, floor(a)), t1 = i + 1 < n ? czasy[i + 1] : czas; return czasy[i] + (t1 - czasy[i]) * (a - i); };
  const tPostoju = chwila(zn.peron1);
  /** Droga po `t` sekundach jazdy bez postoju. */
  function drogaPo(t) {
    let lo = 0, hi = n - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (czasy[m] <= t) lo = m; else hi = m - 1; }
    const t1 = lo + 1 < n ? czasy[lo + 1] : czas; return (lo + min(1, (t - czasy[lo]) / (t1 - czasy[lo]))) * krok;
  }
  /** Droga środka składu `nr` w chwili `t` [s]; postój liczy się na peronie 1. */
  function droga(t, nr) {
    let u = t + nr * obieg / skladow; u -= floor(u / obieg) * obieg;
    return drogaPo(u < tPostoju ? u : u < tPostoju + postoj ? tPostoju : u - postoj);
  }
  /** Tor dworca (0 … 3) składu `nr`: kolejne przyjazdy biorą kolejne tory. Zmienia się w połowie trasy, daleko od rozjazdu. */
  function torSkladu(t, nr) { const k = floor((t + nr * obieg / skladow) / obieg + .5), n = k * skladow - nr; return n - floor(n / 4) * 4; }
  function tory(t, wy) { for (let nr = 0; nr < skladow; nr++) wy[nr] = torSkladu(t, nr); return wy; }
  /** Drogi wszystkich składów naraz do tablicy `wy`. */
  function drogi(t, wy) {
    const od = obieg / skladow;
    for (let nr = 0; nr < skladow; nr++) {
      let u = t + nr * od; u -= floor(u / obieg) * obieg; u = u < tPostoju ? u : u < tPostoju + postoj ? tPostoju : u - postoj;
      let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (czasy[m] <= u) lo = m; else hi = m - 1; }
      wy[nr] = (lo + min(1, (u - czasy[lo]) / ((lo + 1 < n ? czasy[lo + 1] : czas) - czasy[lo]))) * krok;
    }
    return wy;
  }
  /** Prędkość z rozkładu w metrze drogi `s` [m/s]; na postoju skład stoi, choć tor ma tu prędkość przejazdu. */
  function predkosc(s) { const i = min(n - 1, floor(wPetli(s) / krok)); return krok / ((i + 1 < n ? czasy[i + 1] : czas) - czasy[i]); }
  /** Prędkości wszystkich składów z ich dróg `S`. */
  function predkosci(S, wy) { for (let nr = 0; nr < skladow; nr++) { const s = S[nr], i = min(n - 1, floor((s - floor(s / L) * L) / krok)); wy[nr] = krok / ((i + 1 < n ? czasy[i + 1] : czas) - czasy[i]); } return wy; }
  function stoi(t, nr) { let u = t + nr * obieg / skladow; u -= floor(u / obieg) * obieg; return u >= tPostoju && u < tPostoju + postoj; }

  const podzialka = opis.wagon + opis.przerwa;
  /** Droga środka wagonu `i` (0 — dziób) składu, którego środek jest w metrze `s`. */
  const sWagonu = (s, i) => s + ((wagonow - 1) / 2 - i) * podzialka;

  /** O ile metrów stępka belki schodzi głębiej: wielkie łuki niosą się same. */
  function sierp(s) {
    s = wPetli(s); let w = 0;
    for (let i = 0; i < luki.length; i++) { const q = luki[i]; if (s > q[0] && s < q[1]) w = max(w, q[2] * sin(PI * (s - q[0]) / (q[1] - q[0])) ** .7); }
    return w;
  }
  /** Napęd magnetyczny (świeci na kantach belki): strefy o prędkości docelowej ponad 40 m/s. */
  function naped(s) {
    s = wPetli(s);
    for (let i = 0; i < strefy.length; i++) { const q = strefy[i]; if (q[2] > 40 && s > q[0] && s < q[1]) return 1; }
    return 0;
  }
  const wTunelu = (s) => { s = wPetli(s); return s > opis.tunel[0] && s < opis.tunel[1]; };

  /**
   * GIĘTKA IGLICA: w rozjeździe leży jedna belka i przesuwa się w bok pod nadjeżdżający skład, więc szyny nigdzie się nie przenikają.
   * `S`, `J` — drogi i tory składów z tej chwili. Przesunięcie [m] w metrze `s`: pod składem dokładnie jego tor, między składami łagodne przejście.
   */
  function bokIglicy(s, S, J) { POM[0] = s; bokIglicyZ(POM, S, J); return POM[1]; }
  /** Wejście `wy[0]` — droga, wynik `wy[1]`. */
  function bokIglicyZ(wy, S, J) {
    const s = wy[0], w = rozjazd(s); if (w === 0) { wy[1] = 0; return; }
    let dp = Infinity, dt = Infinity, np = 0, nt = 0;
    for (let nr = 0; nr < skladow; nr++) { let d = S[nr] - s; d -= floor(d / L + .5) * L; if (d >= 0 ? d < dp : false) { dp = d; np = nr; } else if (d < 0 && -d < dt) { dt = -d; nt = nr; } }
    const pol = opis.dl / 2 + 14, a = TORY[J[np]], b = TORY[J[nt]];
    const f = dp <= pol ? 0 : dt <= pol ? 1 : (dp - pol) / max(1, dp + dt - 2 * pol); wy[1] = w * (a + (b - a) * f * f * f * (f * (f * 6 - 15) + 10));
  }

  return Object.freeze({
    opis, L, krok, n, czas, obieg, skladow, wagonow, podzialka, przesuniecia: TORY, znaki: zn, tunel: opis.tunel, rozjazdOd: a0 - 420, rozjazdDo: zn.odjazd + 190, peronyOd: a0 - 120, peronyDo: zn.odjazd - 60,
    ramka, ramkaBok, ramkaToru, ramkaIglicy, rozjazd, droga, drogi, torSkladu, tory, predkosc, predkosci, stoi, chwila, sWagonu, sierp, naped, wTunelu, bokIglicy, wPetli
  });
}

/**
 * Rama toru z planu → rama miasta (X lot, Y kosmos, Z góra) razem z krzywizną ringu; zmienia tablicę w miejscu. Ten sam wzór co `uklad.rama`,
 * ale na tablicy: zapis do pól obiektu tworzy w V8 nowe liczby, a idzie tędy kilkaset ram na klatkę. Stałe planu czyta z `uklad.rama` (test).
 * Kolumny T, R, U są w ramie miasta prawoskrętne: model o osiach (przód, bok, góra) stawia się nimi bez odbicia.
 */
export function utworzRameToru(uklad) {
  const p = { x: 0, y: 0, z: 0, kat: 0 }, r = uklad.r, X0 = uklad.X0; uklad.rama(X0, 0, 0, p); const brzeg = p.y, poziom = p.z;
  return function naRame(q) {
    const a = (q[0] - X0) / r, R = r + brzeg - q[1], p2 = sin(a / 2), c = Math.cos(a), s = -sin(a), y0 = brzeg - q[1] - 2 * R * p2 * p2;
    q[0] = -R * s; q[1] = y0; q[2] += poziom;
    for (let i = 3; i < 12; i += 3) { const x = q[i], y = -q[i + 1]; q[i] = x * c - y * s; q[i + 1] = x * s + y * c; }
    return q;
  };
}
export const naRameMiasta = (uklad, q) => utworzRameToru(uklad)(q);
