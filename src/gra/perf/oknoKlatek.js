// ============================================================
// NOWA GRA — OKNO KLATEK I SKOKI CZASU KLATKI (moduł czysty: bez DOM, three i zegara — czas podaje wołający).
// Nakładka wydajności (`src/gra/perf/modul.js`, klawisz P) wkłada tu jedną próbkę na klatkę: odstęp klatki z rAF i to,
// co strona zmierzyła w POPRZEDNIEJ klatce (to jej praca opóźniła bieżącą: CPU części pętli, kroki fizyki, pipeline'y,
// numer klatki zegara GPU). Okno ~5 s w pierścieniu tablic typowanych, histogram odstępów (mediana, 1% low) liczony
// przyrostowo, rekordy skoków w puli — ŚCIEŻKA PRÓBKI BEZ ALOKACJI (test `tests/perfGry.test.mjs`).
//
// SKOK (spike): odstęp > próg = max(PROG_KROTNOSC × mediana okna, mediana + PROG_MS) — przy 240 Hz (mediana 4,17 ms)
// próg 10,2 ms: jedna zgubiona klatka ekranu (8,3 ms) to jeszcze nie skok, dwie — tak; przy 60 Hz próg 31,7 ms (jedna
// zgubiona klatka ekranu = 33,3 ms — skok). Mediana okna, nie budżet ekranu: limit klatek albo gra stale wolniejsza niż
// ekran podnosi medianę i równe, celowo dłuższe klatki skokami nie są. Odstęp > PRZERWA_MS (karta w tle, debugger,
// zatrzymanie) — nie próbka, tylko licznik przerw.
// ============================================================

export const OKNO_MS = 5000;
export const PROG_KROTNOSC = 1.9;
export const PROG_MS = 6;
export const PRZERWA_MS = 1000;
/** Ile próbek, zanim mediana okna jest wiarygodna (wcześniej skoków się nie wykrywa). */
export const MIN_PROBEK = 30;
const KOSZ_MS = 0.25, KOSZE = 800;          // histogram 0–200 ms co 0,25 ms (ostatni kosz zbiera resztę)
const POJ = 4096;                           // próbek w pierścieniu (5 s przy 800 Hz)
export const SKOKI_POJ = 24;                // rekordów skoków w puli (najnowsze)
/** Częstotliwości ekranów, do których „przyciąga” się okres wykryty z rAF. */
const EKRANY_HZ = [60, 72, 75, 85, 90, 100, 120, 144, 165, 170, 175, 180, 200, 240, 280, 300, 360, 480, 500];

/** Przyczyny skoku (indeks w rekordzie `przyczyna`). */
export const PRZYCZYNA = Object.freeze({ PIPELINE: 0, CPU: 1, KARTA: 2, POZA: 3 });
export const NAZWY_PRZYCZYN = Object.freeze(['kompilacja pipeline\'u w klatce', 'CPU strony', 'karta (GPU)', 'poza pętlą JS (przeglądarka, GC, karta)']);

/** Rekord skoku (obiekt trwały z puli; pola nadpisywane). */
function nowyRekord(nCzesci) {
  return {
    t: 0, dt: 0, prog: 0, mediana: 0, cpu: 0, czesci: new Float64Array(nCzesci),
    krokMs: 0, walkaMs: 0, aiMs: 0, mysliwceMs: 0, kroki: 0, czekania: 0,
    pipe: 0, pipeNazwa: '', modul: -1, modulMs: 0,
    gpuFid: -1, gpuMs: -1, gpuStan: 0,         // gpuStan: 0 — czeka na rozliczenie, 1 — znany, 2 — brak próbki
    gpuSr: 0, przyczyna: PRZYCZYNA.POZA, czesc: -1
  };
}

/**
 * Okno klatek. `nCzesci` — liczba części CPU pętli strony (próbka `p.czesci`).
 * Wołający wypełnia `O.p` (obiekt trwały) i woła `O.zapisz()`; `O.odswiez(teraz)` — liczby okna (mediana, procentyle,
 * okres ekranu) — rzadko (nakładka ~4 razy na sekundę; `zapisz` sam odświeża medianę co 32 próbki).
 */
export function utworzOknoKlatek({ nCzesci = 6, oknoMs = OKNO_MS } = {}) {
  const t = new Float64Array(POJ), dt = new Float32Array(POJ), cpu = new Float32Array(POJ), krok = new Float32Array(POJ);
  const gpuFid = new Int32Array(POJ), skok = new Uint8Array(POJ);
  const hist = new Int32Array(KOSZE);
  const pula = []; for (let i = 0; i < SKOKI_POJ; i++) pula.push(nowyRekord(nCzesci));
  // sumy okna w tablicy (0 odstęp, 1 CPU, 2 krok): liczba double w zmiennej domknięcia pakuje się przy każdym zapisie
  const suma = new Float64Array(3);
  // mediana ścieżki próbki (wykrywanie skoków); pole `O.mediana` — kopia z `odswiez` (zapis double do pola obiektu w
  // ścieżce próbki alokował ~0,5 KB na odświeżenie mediany)
  // [0] mediana, [1] próg skoku z niej, [2] roboczy (metoda zwracająca double w ścieżce próbki pakuje wynik — 16 B na próbkę)
  const med = Float64Array.of(0, Infinity, 0);
  const ustawMediane = (m) => { med[0] = m; med[1] = m > 0 ? Math.max(PROG_KROTNOSC * m, m + PROG_MS) : Infinity; };
  /** Mediana do `med` bez zwracania liczby (ścieżka próbki co 32 próbki). */
  const medianaWMiejscu = () => {
    if (!n) { med[0] = 0; med[1] = Infinity; return; }
    const cel = (n + 1) >> 1;
    let s = 0, k = 0;
    for (; k < KOSZE - 1; k++) { s += hist[k]; if (s >= cel) break; }
    med[0] = k === KOSZE - 1 ? k * KOSZ_MS : (k + 0.5) * KOSZ_MS;
    // m > 0 zawsze (środek kosza); bez wyrażenia z Infinity — to pakowało wynik (16 B na wywołanie)
    med[1] = med[0] * PROG_KROTNOSC; med[2] = med[0] + PROG_MS; if (med[2] > med[1]) med[1] = med[2];
  };
  let glowa = 0, n = 0, nSkokow = 0, odMediany = 0;

  const O = {
    oknoMs,
    /** Próbka do wypełnienia przed `zapisz()` (czasy w ms). */
    p: {
      teraz: 0, dt: 0, cpu: 0, czesci: new Float64Array(nCzesci),
      krokMs: 0, walkaMs: 0, aiMs: 0, mysliwceMs: 0, kroki: 0, czekania: 0,
      pipe: 0, pipeNazwa: '', modul: -1, modulMs: 0, gpuFid: -1, gpuSr: 0
    },
    // liczby okna (po `odswiez`)
    n: 0, mediana: 0, p99: 0, sredniDt: 0, maksDt: 0, fpsSr: 0, fps1Low: 0, cpuSr: 0, cpuMaks: 0, krokSr: 0, krokMaks: 0,
    okresMs: 0, zgubione: 0, nSkokow: 0, przerwy: 0, wszystkichSkokow: 0,
    /** Skoki: najnowszy pod `skoki[(skokGlowa - 1) mod SKOKI_POJ]`, `skokiN` — ile zapełnionych. */
    skoki: pula, skokGlowa: 0, skokiN: 0,

    prog() { return med[1]; },

    /** Wstaw próbkę `O.p`. → rekord skoku (z puli) albo null. */
    zapisz() {
      const p = O.p;
      if (!(p.dt > 0)) return null;
      if (p.dt > PRZERWA_MS) { O.przerwy++; return null; }
      wyrzucStare(p.teraz);
      if (n === POJ) wyrzucNajstarszy();
      const i = (glowa + n) & (POJ - 1);
      t[i] = p.teraz; dt[i] = p.dt; cpu[i] = p.cpu; krok[i] = p.krokMs; gpuFid[i] = p.gpuFid; skok[i] = 0;
      n++; suma[0] += p.dt; suma[1] += p.cpu; suma[2] += p.krokMs;
      hist[kosz(p.dt)]++;
      if (++odMediany >= 32 || med[0] === 0) { odMediany = 0; medianaWMiejscu(); }
      let r = null;
      if (n > MIN_PROBEK && p.dt > med[1]) {
        skok[i] = 1; nSkokow++; O.wszystkichSkokow++;
        r = pula[O.skokGlowa];
        O.skokGlowa = (O.skokGlowa + 1) % SKOKI_POJ; if (O.skokiN < SKOKI_POJ) O.skokiN++;
        r.t = p.teraz; r.dt = p.dt; r.prog = med[1]; r.mediana = med[0]; r.cpu = p.cpu; r.czesci.set(p.czesci);
        r.krokMs = p.krokMs; r.walkaMs = p.walkaMs; r.aiMs = p.aiMs; r.mysliwceMs = p.mysliwceMs; r.kroki = p.kroki; r.czekania = p.czekania;
        r.pipe = p.pipe; r.pipeNazwa = p.pipeNazwa; r.modul = p.modul; r.modulMs = p.modulMs;
        r.gpuFid = p.gpuFid; r.gpuMs = -1; r.gpuStan = p.gpuFid >= 0 ? 0 : 2; r.gpuSr = p.gpuSr;
        ocenPrzyczyne(r);
      }
      O.n = n; O.nSkokow = nSkokow;
      return r;
    },

    /**
     * Liczby okna na chwilę `teraz`: mediana, p99 (→ 1% low), średnie, maksima, okres ekranu, zgubione klatki ekranu.
     * Pętla po próbkach okna — wołać rzadko (nakładka: ~4 razy na sekundę).
     */
    odswiez(teraz) {
      wyrzucStare(teraz);
      O.n = n; O.nSkokow = nSkokow;
      if (!n) { ustawMediane(0); O.mediana = O.p99 = O.sredniDt = O.maksDt = O.fpsSr = O.fps1Low = O.cpuSr = O.cpuMaks = O.krokSr = O.krokMaks = 0; O.zgubione = 0; return O; }
      ustawMediane(procentylHist(0.5)); O.mediana = med[0]; odMediany = 0;
      O.p99 = procentylHist(0.99);
      O.sredniDt = suma[0] / n; O.fpsSr = 1000 / O.sredniDt; O.fps1Low = O.p99 > 0 ? 1000 / O.p99 : 0;
      O.cpuSr = suma[1] / n; O.krokSr = suma[2] / n;
      // okres ekranu: 5. procentyl odstępu przyciągnięty do znanej częstotliwości (±6%); pamięć najkrótszego — gra wolniejsza
      // niż ekran przez chwilę nie „przestawia” ekranu na 120 Hz
      const p05 = procentylHist(0.05);
      if (p05 > 0) { const ok = przyciagnij(p05); if (!(O.okresMs > 0) || ok < O.okresMs * 0.97) O.okresMs = ok; }
      let mx = 0, cmx = 0, kmx = 0, zg = 0;
      const P = O.okresMs;
      for (let k = 0; k < n; k++) {
        const j = (glowa + k) & (POJ - 1);
        if (dt[j] > mx) mx = dt[j];
        if (cpu[j] > cmx) cmx = cpu[j];
        if (krok[j] > kmx) kmx = krok[j];
        if (P > 0) { const z = Math.round(dt[j] / P) - 1; if (z > 0) zg += z; }
      }
      O.maksDt = mx; O.cpuMaks = cmx; O.krokMaks = kmx; O.zgubione = zg;
      return O;
    },

    /** Wpisz do `out` (Float32Array) odstępy okna od najstarszego (do `out.length`, najnowsze); → liczba. Bez alokacji. */
    kopiujOdstepy(out, outSkok) {
      const m = Math.min(n, out.length), od = n - m;
      for (let k = 0; k < m; k++) { const j = (glowa + od + k) & (POJ - 1); out[k] = dt[j]; if (outSkok) outSkok[k] = skok[j]; }
      return m;
    },

    /** Rekord k-tego od najnowszego skoku (0 — najnowszy) albo null. */
    skokOd(k) { return k < O.skokiN ? pula[(O.skokGlowa - 1 - k + SKOKI_POJ * 2) % SKOKI_POJ] : null; },

    /**
     * Czas GPU skoków czekających na rozliczenie zegara: `gpuMsKlatki(fid)` → ms (≥ 0), −1 — klatka bez pełnej próbki
     * (znaczniki co N-tą klatkę), −2 — jeszcze nierozliczona. Bierze największą z próbek klatek fid−2…fid (karta oddaje
     * pracę z opóźnieniem 1–2 klatek). Przelicza przyczynę.
     */
    rozliczGpu(gpuMsKlatki) {
      for (let k = 0; k < O.skokiN; k++) {
        const r = pula[k];
        if (r.gpuStan !== 0) continue;
        let najw = -1, czeka = false;
        for (let f = r.gpuFid - 2; f <= r.gpuFid; f++) { const ms = gpuMsKlatki(f); if (ms === -2) czeka = true; else if (ms > najw) najw = ms; }
        if (czeka) continue;
        if (najw >= 0) { r.gpuMs = najw; r.gpuStan = 1; } else r.gpuStan = 2;
        ocenPrzyczyne(r);
      }
    },

    wyczysc() {
      glowa = 0; n = 0; suma.fill(0); nSkokow = 0; hist.fill(0); skok.fill(0);
      O.n = 0; O.mediana = 0; ustawMediane(0); O.nSkokow = 0; O.skokiN = 0; O.skokGlowa = 0; O.wszystkichSkokow = 0; O.przerwy = 0; O.okresMs = 0;
    }
  };

  function kosz(ms) { const k = (ms / KOSZ_MS) | 0; return k < 0 ? 0 : k >= KOSZE ? KOSZE - 1 : k; }
  function wyrzucNajstarszy() {
    const j = glowa;
    hist[kosz(dt[j])]--; suma[0] -= dt[j]; suma[1] -= cpu[j]; suma[2] -= krok[j]; if (skok[j]) nSkokow--;
    glowa = (glowa + 1) & (POJ - 1); n--;
    if (n === 0) suma.fill(0);
  }
  function wyrzucStare(teraz) { while (n > 0 && teraz - t[glowa] > O.oknoMs) wyrzucNajstarszy(); }
  /** Procentyl z histogramu (środek kosza; ostatni kosz — maksimum z próbek nie jest tu znane, więc jego dolna krawędź). */
  function procentylHist(q) {
    if (!n) return 0;
    const cel = Math.max(1, Math.ceil(q * n));
    let s = 0;
    for (let k = 0; k < KOSZE; k++) { s += hist[k]; if (s >= cel) return k === KOSZE - 1 ? k * KOSZ_MS : (k + 0.5) * KOSZ_MS; }
    return (KOSZE - 1) * KOSZ_MS;
  }
  return O;
}

/** Okres ekranu: odstęp przyciągnięty do najbliższej znanej częstotliwości, gdy w ±6%; inaczej sam odstęp. */
export function przyciagnij(ms) {
  let best = ms, bd = Infinity;
  for (const hz of EKRANY_HZ) { const p = 1000 / hz, d = Math.abs(ms - p) / p; if (d < bd) { bd = d; best = p; } }
  return bd <= 0.06 ? best : ms;
}

/**
 * Przyczyna skoku: pipeline skompilowany w klatce → PIPELINE; CPU strony ≥ 60% odstępu → CPU (część największa: `czesc`);
 * karta (próbka tej klatki albo sąsiednich) ≥ 60% odstępu → KARTA; inaczej — poza pętlą JS.
 */
export function ocenPrzyczyne(r) {
  let cz = -1, mx = -1;
  for (let k = 0; k < r.czesci.length; k++) if (r.czesci[k] > mx) { mx = r.czesci[k]; cz = k; }
  r.czesc = cz;
  if (r.pipe > 0) r.przyczyna = PRZYCZYNA.PIPELINE;
  else if (r.cpu >= 0.6 * r.dt) r.przyczyna = PRZYCZYNA.CPU;
  else if (r.gpuStan === 1 && r.gpuMs >= 0.6 * r.dt) r.przyczyna = PRZYCZYNA.KARTA;
  else r.przyczyna = PRZYCZYNA.POZA;
  return r.przyczyna;
}
