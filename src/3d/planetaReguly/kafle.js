// Pamięć kafli gruntu: reguły planety liczą się RAZ do małych tekstur przyklejonych do kuli, a piksel ekranu tylko je odczytuje. Ta część wybiera kafle na
// procesorze (czysty rachunek, bez three); wypiek i odczyt na karcie: `kafleTSL.js`.
//
// Kula to sześcian: 6 ścian, każda dzieli się na ćwiartki (drzewo). Współrzędne ściany są kątowe, więc kafel ma wszędzie podobną wielkość. Kafel poziomu L ma teksel
// `TEKSEL_0 / 2^L`. W pamięci leży zawsze cała droga od ściany do kafla, dlatego shader, gdy brakuje drobnego kafla, sam bierze grubszy i nigdzie nie ma dziury.
// Bok 168: z wysokości ringu (368 km, 1440 wierszy) teksel ma 0,98 piksela.
export const KAFEL = 168, RAMKA = 1, PELNY = KAFEL + 2 * RAMKA, ROZMIARY = [3, 10, 17, 24], ILE = ROZMIARY.at(-1) ** 2, BRAK = 0xffff, NAJWYZSZY = 13;
// Najwyższy poziom na Ziemi ma teksel 7,3 m. Reguły nie mają nic drobniejszego niż 100 m, więc niżej kafel się tylko powiększa.
/** Teksel kafla ma najwyżej tyle pikseli ekranu, w górę od niego przez `PAS` poziomu mieszają się dwa sąsiednie. */
export const OSTROSC = 1.15, PAS = 0.3;
/** Ile poziomów mieści pamięć o tylu kaflach w rzędzie (`ROZMIARY`): z daleka planeta potrzebuje kilku grubych i resztę karty oddaje. Miara: 2, 23, 67 i 133 MB. */
const DO_POZIOMU = [0, 2, 3, Infinity], ZWLOKA = 2500;
export const teksel0 = R => R * Math.PI / 2 / KAFEL;
// Dla każdego numeru kafla iloraz całkowity to (nr * mnożnik) >>> 16.
// Zaokrąglenie w górę dodaje mniej niż ILE / 65536, czyli mniej niż krok 1 / 24.
export const mnoznikRzedu = szerokosc => Math.ceil(65536 / szerokosc);

/** Kierunek z miejsca na ścianie: `s`, `t` 0…1. To samo robi `kierunekKafla` w `kafleTSL.js`. */
export function kierunekKafla(sciana, s, t, out, o = 0) {
  const a = Math.tan((s * 2 - 1) * Math.PI / 4), b = Math.tan((t * 2 - 1) * Math.PI / 4), l = 1 / Math.sqrt(1 + a * a + b * b), z = sciana & 1 ? -l : l;
  if (sciana < 2) { out[o] = z; out[o + 1] = a * l; out[o + 2] = b * l; } else if (sciana < 4) { out[o] = a * l; out[o + 1] = z; out[o + 2] = b * l; } else { out[o] = a * l; out[o + 1] = b * l; out[o + 2] = z; }
  return out;
}

/**
 * Drzewo kafli. `krok(kam)` co klatkę: `kam` = { x, y, z } oko w promieniach planety, { fx…, rx…, ux… } osie kamery, `tx`, `ty` tangensy połowy kadru, `px` kąt piksela,
 * `teraz` [ms], `najwyzej` ile kafli wolno dziś policzyć. Zwraca liczbę kafli do wypieku (`lista`: ściana, poziom, x, y, miejsce na kafel).
 */
export function utworzKafle(ile = ILE, maxPoziom = NAJWYZSZY) {
  const dzieci = new Uint16Array(4 * ile).fill(BRAK), rodzic = new Uint16Array(ile).fill(BRAK), ktore = new Uint8Array(ile), poziom = new Uint8Array(ile), sciana = new Uint8Array(ile), kx = new Uint16Array(ile), ky = new Uint16Array(ile);
  const uzyty = new Uint32Array(ile), potomkow = new Uint8Array(ile), sr = new Float64Array(3 * ile), zajety = new Uint8Array(ile);
  /** Tablica dla shadera: dwa słowa z numerami dzieci, chwila wypieku [ms], zapas. */
  const wezly = new Uint32Array(4 * ile), MAX_PROSB = 1024, prosby = { od: new Uint16Array(MAX_PROSB), nr: new Uint8Array(MAX_PROSB), waga: new Float32Array(MAX_PROSB), kolej: new Uint16Array(MAX_PROSB), n: 0 };
  const lista = new Uint32Array(4 * 128), stos = new Uint16Array(4 * NAJWYZSZY + 8), c = new Float64Array(3);
  const stan = { krok: 0, zajetych: 0, brakuje: 0, zapas: 0, n: 0, gotowe: false, przepelnione: false, pojemnosc: ile, rozmiar: ROZMIARY.length - 1, mniejszyOd: 0 };

  const bokKata = L => Math.PI / 2 / (1 << L), z = { w: 0, x: 0, y: 0, d: 0, mu: 0, ew: 0, ex: 0, ey: 0 };
  /** Kafel w osiach kamery: środek (`w` głębokość, `x`, `y`), połowa jego rozpiętości wzdłuż każdej osi, odległość i cosinus kąta patrzenia. `q` — ściana. */
  function wOsiach(kam, q, x, y, zz, L) {
    const vx = x - kam.x, vy = y - kam.y, vz = zz - kam.z, h = bokKata(L) * 0.51, os = q >> 1; let ew = 0, ex = 0, ey = 0;
    z.w = vx * kam.fx + vy * kam.fy + vz * kam.fz; z.x = Math.abs(vx * kam.rx + vy * kam.ry + vz * kam.rz); z.y = Math.abs(vx * kam.ux + vy * kam.uy + vz * kam.uz);
    z.d = Math.sqrt(vx * vx + vy * vy + vz * vz); z.mu = -(vx * x + vy * y + vz * zz) / z.d;
    for (let i = 0; i < 2; i++) {                                                   // dwie krawędzie kafla: osie ściany zrzutowane na kulę
      const k = i ? (os === 2 ? 1 : 2) : (os === 0 ? 1 : 0), c = k === 0 ? x : k === 1 ? y : zz, l = h / Math.sqrt(Math.max(1e-9, 1 - c * c)), ax = ((k === 0 ? 1 : 0) - c * x) * l, ay = ((k === 1 ? 1 : 0) - c * y) * l, az = ((k === 2 ? 1 : 0) - c * zz) * l;
      ew += Math.abs(ax * kam.fx + ay * kam.fy + az * kam.fz); ex += Math.abs(ax * kam.rx + ay * kam.ry + az * kam.rz); ey += Math.abs(ax * kam.ux + ay * kam.uy + az * kam.uz);
    }
    z.ew = ew + h * h; z.ex = ex + h * h; z.ey = ey + h * h;                        // kula wypukła: środek kafla wystaje nad jego rogi
  }
  /** Zostawia w `z` wymiary kafla dla `piksel`. */
  function widoczny(kam, q, x, y, zz, L) {
    const r = Math.sqrt(kam.x * kam.x + kam.y * kam.y + kam.z * kam.z), cosN = (x * kam.x + y * kam.y + zz * kam.z) / r;
    if (Math.acos(Math.min(1, Math.max(-1, cosN))) > Math.acos(Math.min(1, 1 / r)) + bokKata(L) * 0.75) return false;
    wOsiach(kam, q, x, y, zz, L);
    const w = z.w + z.ew;
    return w > 0 && z.x < w * kam.tx + z.ex && z.y < w * kam.ty + z.ey;
  }
  /** Najmniejszy piksel [promień planety] w obrębie kafla, tą samą miarą co w shaderze. */
  function piksel(kam, L) {
    // Piksel gruntu rośnie z głębokością wzdłuż osi kamery, a nie z odległością: przy brzegu kadru kąt piksela jest mniejszy.
    const blisko = Math.max(z.w - z.ew, 1e-6), mu = Math.min(1, Math.max(0.05, z.mu + bokKata(L)));
    // Gdy brakuje miejsca (`zapas`), grubsze są tylko kafle przy bocznych krawędziach kadru.
    const e = Math.min(1, Math.max(0, z.x - z.ex) / (Math.max(1e-6, z.w) * kam.tx));
    return blisko * kam.px * Math.max(1, 0.45 / mu) * 2 ** (stan.zapas * e * e);
  }
  function wstaw(nr, s, L, x, y, od, k) {
    zajety[nr] = 1; stan.zajetych++; sciana[nr] = s; poziom[nr] = L; kx[nr] = x; ky[nr] = y; rodzic[nr] = od; ktore[nr] = k; potomkow[nr] = 0; dzieci.fill(BRAK, 4 * nr, 4 * nr + 4); uzyty[nr] = stan.krok;
    kierunekKafla(s, (x + 0.5) / (1 << L), (y + 0.5) / (1 << L), sr, 3 * nr);
    if (od !== BRAK) { dzieci[4 * od + k] = nr; potomkow[od]++; }
  }
  function wyrzuc(nr) { const od = rodzic[nr]; if (od !== BRAK) { dzieci[4 * od + ktore[nr]] = BRAK; potomkow[od]--; zapisz(od); } zajety[nr] = 0; stan.zajetych--; }
  function zapisz(nr) { wezly[4 * nr] = dzieci[4 * nr] | dzieci[4 * nr + 1] << 16; wezly[4 * nr + 1] = dzieci[4 * nr + 2] | dzieci[4 * nr + 3] << 16; }
  /** Wolne miejsce albo kafel najdawniej używany, bez dzieci i nie z tej klatki. */
  function miejsce() {
    let naj = BRAK, kiedy = stan.krok;
    for (let i = 6; i < stan.pojemnosc; i++) { if (!zajety[i]) return i; if (!potomkow[i] && uzyty[i] < kiedy) { kiedy = uzyty[i]; naj = i; } }
    if (naj !== BRAK) wyrzuc(naj);
    return naj;
  }
  function doWypieku(nr, teraz) {
    const i = 4 * stan.n++; lista[i] = sciana[nr] | poziom[nr] << 8; lista[i + 1] = kx[nr]; lista[i + 2] = ky[nr]; lista[i + 3] = nr; wezly[4 * nr + 2] = teraz >>> 0; zapisz(nr);
  }

  /** Od nowa: po wczytaniu danych planety albo gdy zmienił się kierunek Słońca, bo cienie gór są w kaflach. */
  function wyczysc() { zajety.fill(0); dzieci.fill(BRAK); potomkow.fill(0); stan.zajetych = 0; stan.gotowe = false; }

  /** Rozmiar pamięci (numer w `ROZMIARY`) dla kamery w tej odległości. `blizej` — zapas na powrót. */
  function rozmiarDla(kam, blizej = 1) {
    const h = Math.max(1e-6, Math.sqrt(kam.x * kam.x + kam.y * kam.y + kam.z * kam.z) - 1) * blizej, L = Math.ceil(Math.log2(Math.PI / 2 / KAFEL / (OSTROSC * h * kam.px)));
    return DO_POZIOMU.findIndex(d => L <= d);
  }
  /** Rośnie od razu, maleje dopiero, gdy okręt od kilku sekund jest wyraźnie dalej: przy krążeniu na granicy nic się nie przelicza. `trzymaj` — nie maleje wcale. Zwraca true po zmianie, kafle liczą się wtedy od nowa. */
  function dopasuj(kam, trzymaj = false) {
    const chce = rozmiarDla(kam), stary = stan.rozmiar;
    if (chce > stary) stan.rozmiar = chce;
    else if (!trzymaj) { const dalej = rozmiarDla(kam, 0.8); if (dalej >= stary) stan.mniejszyOd = 0; else if (!stan.mniejszyOd) stan.mniejszyOd = kam.teraz; else if (kam.teraz - stan.mniejszyOd > ZWLOKA) stan.rozmiar = dalej; }
    if (stan.rozmiar === stary) return false;
    stan.mniejszyOd = 0; stan.zapas = 0; stan.pojemnosc = ROZMIARY[stan.rozmiar] ** 2; wyczysc();
    return true;
  }

  function krok(kam) {
    stan.krok++; stan.n = 0; stan.brakuje = 0; prosby.n = 0;
    const najwyzej = Math.min(128, kam.najwyzej ?? 48), cel = OSTROSC * KAFEL / (Math.PI / 2);      // teksel [promień] · to = bok kafla w pikselach / ostrość
    if (!zajety[0]) for (let s = 0; s < 6; s++) { wstaw(s, s, 0, 0, 0, BRAK, 0); doWypieku(s, kam.teraz); }
    let n = 0; for (let s = 5; s >= 0; s--) if (widoczny(kam, s, sr[3 * s], sr[3 * s + 1], sr[3 * s + 2], 0)) stos[n++] = s;
    while (n) {
      const nr = stos[--n], L = poziom[nr], j = 3 * nr; uzyty[nr] = stan.krok;
      if (L >= maxPoziom) continue;
      wOsiach(kam, sciana[nr], sr[j], sr[j + 1], sr[j + 2], L);
      if (1 / (1 << L) <= piksel(kam, L) * cel) continue;
      for (let k = 0; k < 4; k++) {
        const d = dzieci[4 * nr + k];
        if (d !== BRAK) { if (widoczny(kam, sciana[d], sr[3 * d], sr[3 * d + 1], sr[3 * d + 2], L + 1)) stos[n++] = d; continue; }
        kierunekKafla(sciana[nr], (2 * kx[nr] + (k & 1) + 0.5) / (2 << L), (2 * ky[nr] + (k >> 1) + 0.5) / (2 << L), c);
        if (!widoczny(kam, sciana[nr], c[0], c[1], c[2], L + 1)) continue;
        stan.brakuje++;
        if (prosby.n === MAX_PROSB) continue;
        // Najpierw grube kafle, w obrębie poziomu te bliżej środka kadru.
        const vx = c[0] - kam.x, vy = c[1] - kam.y, vz = c[2] - kam.z, i = prosby.n++;
        prosby.od[i] = nr; prosby.nr[i] = k; prosby.kolej[i] = i; prosby.waga[i] = L + 1 - (vx * kam.fx + vy * kam.fy + vz * kam.fz) / Math.sqrt(vx * vx + vy * vy + vz * vz);
      }
    }
    let pelno = false;
    const ileNowych = Math.min(prosby.n, najwyzej - stan.n);
    if (ileNowych > 0) {
      const kolej = prosby.n <= ileNowych ? null : prosby.kolej.subarray(0, prosby.n).sort((a, b) => prosby.waga[a] - prosby.waga[b]);
      for (let q = 0; q < ileNowych; q++) {
        const i = kolej ? kolej[q] : q, od = prosby.od[i], k = prosby.nr[i], nr = miejsce();
        if (nr === BRAK) { pelno = true; break; }
        wstaw(nr, sciana[od], poziom[od] + 1, 2 * kx[od] + (k & 1), 2 * ky[od] + (k >> 1), od, k); zapisz(od); doWypieku(nr, kam.teraz);
      }
    }
    stan.przepelnione = pelno;
    if (pelno) stan.zapas = Math.min(4, stan.zapas + 0.08); else if (stan.zapas > 0 && !stan.brakuje) { let wolne = 0; for (let i = 6; i < stan.pojemnosc; i++) if (!zajety[i] || uzyty[i] < stan.krok) wolne++; if (wolne > stan.pojemnosc * 0.15) stan.zapas = Math.max(0, stan.zapas - 0.01); }
    stan.gotowe = stan.brakuje <= stan.n;
    return stan.n;
  }
  return { krok, dopasuj, wyczysc, stan, lista, wezly, uzyty, poziom, sciana, kx, ky, rodzic, dzieci, zajety, sr };
}
