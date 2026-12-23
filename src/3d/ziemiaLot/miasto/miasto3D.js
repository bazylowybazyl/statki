// Ruiny metropolii w skali lotu: rozstawienie kwartałów z planu (`src/game/planeta21/ziemiaMiasta.js`), wybór poziomów szczegółów
// i kadru, dane na kartę. Całe miasto to jeden rysunek: instancja = paczka 64 czworokątów z katalogu (`kwartaly.js`).
import { BufferAttribute, DataTexture, Group, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, Quaternion, RepeatWrapping, StorageBufferAttribute, Vector3 } from 'three/webgpu';
import { storage, uniform, vec3 } from 'three/tsl';
import { probka } from '../../../game/planeta21/pole.js';
import { ALEJA, DZIELNICA, POKOS, RODZAJ, RZEKI, ULICA, los, planMiast, zabudowany } from '../../../game/planeta21/ziemiaMiasta.js';
import { KASKADY, utworzCienMiasta } from './cienMiasta.js';
import { PACZKA, SLOW } from './kwartaly.js';
import { materialCieniaRuin, materialRuin } from './materialRuin.js';
import { gruntMiasta, utworzPlanTSL } from './planTSL.js';
import { utworzSwiatlaNocy } from './swiatlaNocy.js';

/** Zasięg brył [m], miejsca na dzielnice i kwartały, pojemność list paczek: obraz, cień bliski, cień daleki, kwartały na granicy pokosu. */
const ZASIEG = 14500, MIEJSC = 200, NA_DZIELNICE = 560, LISTY = [90000, 26000, 26000, 9000];
/** Granice poziomów szczegółów [m] przy gęstości obrazu odniesienia (1500 px na radian). */
const PROGI = [560, 2000, 6600];
const SIATKA = 15, BL = 12;
const gladko = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Katalog brył liczy worker. Czeka na niego budowa sceny na ekranie ładowania. */
export const wczytajKatalog = () => new Promise((gotowe, blad) => {
  const w = new Worker(new URL('./kwartaly.worker.js', import.meta.url), { type: 'module', name: 'kwartaly-ruin' });
  w.onmessage = e => { gotowe(e.data); w.terminate(); };
  w.onerror = e => { blad(new Error('Katalog ruin: ' + (e.message || 'worker nie ruszył'))); w.terminate(); };
});
function szumPlaski() {
  const N = 256, d = new Uint8Array(N * N * 4), siatka = (o, k, x, y) => {
    const u = x * k / N, v = y * k / N, i = Math.floor(u), j = Math.floor(v), s = t => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j), w = (p, q) => los((p + k) % k, (q + k) % k, o * 97 + k);
    return (w(i, j) * (1 - a) + w(i + 1, j) * a) * (1 - b) + (w(i, j + 1) * (1 - a) + w(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let c = 0; c < 4; c++) {
    const g = [[5, 11, 27, 64], [9, 21, 47, 101], [7, 17, 39, 83], [13, 31, 67, 128]][c];
    d[4 * (y * N + x) + c] = 255 * Math.min(1, Math.max(0, 0.5 + 1.35 * (0.42 * siatka(c, g[0], x, y) + 0.27 * siatka(c + 5, g[1], x, y) + 0.18 * siatka(c + 9, g[2], x, y) + 0.13 * siatka(c + 13, g[3], x, y) - 0.5)));
  }
  const t = new DataTexture(d, N, N);
  t.wrapS = t.wrapT = RepeatWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
function siatkaPaczek() {
  const g = new InstancedBufferGeometry(), idx = new Uint16Array(PACZKA * 6);
  for (let i = 0; i < PACZKA; i++) idx.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6);
  g.setAttribute('position', new BufferAttribute(new Float32Array(PACZKA * 12), 3));
  g.setIndex(new BufferAttribute(idx, 1));
  g.instanceCount = 1;
  return g;
}

/** core — Core3D; pole — dane planety; `obraz` — `scenaPlanety`; katalog — `wczytajKatalog()`; `gryz()` — wielkość gryzu. */
export function utworzMiasto(core, pole, obraz, katalog, gryz) {
  const { R } = pole, pogoda = obraz.pogoda, plan = planMiast(pole, gryz), T = utworzPlanTSL(plan), szum = szumPlaski(), cien = utworzCienMiasta(core);
  const bufor = (tab, krok, typ, nazwa) => { const a = new StorageBufferAttribute(tab, krok); return Object.assign(storage(a, typ, a.count).toReadOnly().setName(nazwa), { atrybut: a }); };
  const B = { sciany: bufor(katalog.slowa, 1, 'uint', 'ruinySciany'), bloki: bufor(new Float32Array(MIEJSC * NA_DZIELNICE * BL), 4, 'vec4', 'ruinyBloki'),
    dzielnice: bufor(new Float32Array(MIEJSC * 16), 4, 'vec4', 'ruinyDzielnice') };
  const u = { sun: uniform(new Vector3(0, 0, 1)), wys: uniform(1) };
  u.swiatla = utworzSwiatlaNocy(u);
  const listy = LISTY.map((ile, i) => ({ wezel: bufor(new Uint32Array(ile * 2), 2, 'uvec2', 'ruinyLista' + i), geo: siatkaPaczek(), n: 0, ile }));
  const grupa = new Group();
  grupa.name = 'Ziemia — ruiny';
  const siatka = new Mesh(listy[0].geo, materialRuin(B, listy[0].wezel, T, szum, cien, u, pogoda));
  const ciete = new Mesh(listy[3].geo, materialRuin(B, listy[3].wezel, T, szum, cien, u, pogoda, true));
  for (const m of [siatka, ciete]) { m.frustumCulled = false; m.renderOrder = 7; m.name = m.material.name; grupa.add(m); }
  cien.kaskady.slice(0, KASKADY).forEach((k, nr) => {
    const m = new Mesh(listy[nr + 1].geo, materialCieniaRuin(B, listy[nr + 1].wezel, T, szum, cien, nr));
    m.frustumCulled = m.matrixAutoUpdate = false;
    k.scena.add(m);
  });

  // ── Katalog według rodzaju ──
  const wzory = {}, poziomy = [];
  katalog.wzory.forEach((w, i) => { (wzory[w.rodzaj] ??= []).push(i); poziomy.push(w.poziomy); });
  const wez = (rodzaj, q) => wzory[rodzaj][Math.min(wzory[rodzaj].length - 1, Math.floor(q * wzory[rodzaj].length))];

  // ── Dzielnice z bryłami ──
  const czynne = new Map(), wolne = Array.from({ length: MIEJSC }, (_, i) => MIEJSC - 1 - i), kolejka = [], s = {}, w2 = [0, 0], geo = {};
  const bl = B.bloki.atrybut, stan = { bloki: 0, paczki: 0, cien: 0, kolejka: 0, gotowe: false, dzielnice: 0, budynki: 0, zaklady: 0 };
  /** Stan prostokąta wobec skoszonych pasów: 0 poza, 1 na granicy, 2 w całości skoszony. */
  function pokos(f, lon, lat, katB, a, b, czas) {
    plan.naPolu(f, lon, lat, w2);
    const s0 = w2[0], t0 = w2[1], kat = katB - f.kat, c = Math.cos(kat), si = Math.sin(kat), rs = Math.abs(c) * a + Math.abs(si) * b + 6, rt = Math.abs(si) * a + Math.abs(c) * b + 6;
    if (s0 + rs < 0 || s0 - rs > f.dl || t0 + rt < 0 || t0 - rt > f.pasow * POKOS.szer) return 0;
    let jest = 0, brak = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (plan.skoszone(f, s0 + i * rs, t0 + j * rt, czas)) jest++; else brak++;
    // Głowica w drodze: kwartał, który zaraz zacznie znikać, ma już liczyć cięcie.
    if (!jest) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (plan.skoszone(f, s0 + i * rs - 90, t0 + j * rt, czas)) return 1;
    return jest ? brak ? 1 : 2 : 0;
  }
  function zbuduj(d, czas) {
    const miejsce = d.miejsce, tab = bl.array, o0 = miejsce * NA_DZIELNICE * BL, cb = Math.cos(d.lat), pola = [];
    // Teren dzielnicy: siatka próbek, z niej wysokość i spadek pod każdym kwartałem.
    const bok = Math.max(d.he, d.hn) * 1.2 + 60, kr = 2 * bok / (SIATKA - 1);
    // Pierwszy krok liczy teren, następny stawia kwartały.
    if (!d.siatka) {
      const h = new Float32Array(SIATKA * SIATKA);
      for (let j = 0; j < SIATKA; j++) for (let i = 0; i < SIATKA; i++) {
        const e = -bok + i * kr, n = -bok + j * kr;
        probka(pole, d.lon + e / (R * cb), d.lat + n / R, s, 6);
        h[j * SIATKA + i] = s.h;
      }
      d.siatka = h; d.ile = 0;
      return false;
    }
    const H = d.siatka, srodek = H[(SIATKA * SIATKA - 1) / 2];
    d.h = srodek;
    const teren = (e, n) => {
      const x = Math.min(SIATKA - 1.001, Math.max(0, (e + bok) / kr)), y = Math.min(SIATKA - 1.001, Math.max(0, (n + bok) / kr)), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, k = j * SIATKA + i;
      geo.gx = ((H[k + 1] - H[k]) * (1 - b) + (H[k + SIATKA + 1] - H[k + SIATKA]) * b) / kr; geo.gy = ((H[k + SIATKA] - H[k]) * (1 - a) + (H[k + SIATKA + 1] - H[k + 1]) * a) / kr;
      return geo.h = (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + SIATKA] * (1 - a) + H[k + SIATKA + 1] * a) * b;
    };
    for (const [e, n] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const r = plan.rejon(d.lon + e * d.he / (R * cb), d.lat + n * d.hn / R), f = plan.poleZniwne(r.ri, r.rj); if (f && !pola.includes(f)) pola.push(f); }
    const wz = d.wz ??= new Uint8Array(NA_DZIELNICE), pol = d.pol ??= new Float32Array(NA_DZIELNICE * 3);
    let n = 0;
    function postaw(e, nn, kat, sx, sy, wzor, ziarno, flaga, pozaTerenem) {
      if (n >= NA_DZIELNICE) return;
      const h = teren(e, nn);
      if (h < 6 && !pozaTerenem) return;
      const o = o0 + n * BL;
      tab[o] = e; tab[o + 1] = nn; tab[o + 2] = h - srodek - 0.25 - (e * e + nn * nn) / (2 * R); tab[o + 3] = kat;
      tab[o + 4] = sx; tab[o + 5] = sy; tab[o + 6] = ziarno; tab[o + 7] = flaga;
      tab[o + 8] = geo.gx; tab[o + 9] = geo.gy; tab[o + 10] = miejsce; tab[o + 11] = 0;
      wz[n] = wzor; pol[n * 3] = e; pol[n * 3 + 1] = nn; pol[n * 3 + 2] = tab[o + 2]; n++;
    }
    d.naGranicy = false;
    d.hale = d.srodmiescie < 0.25 && los(d.i, d.j, 15) < 0.13;     // dzielnica magazynów i fabryk
    // Metry planu od środka dzielnicy → metry na ziemi (plan jest wygięty, reguła `FALE`) i kierunek ulicy w tym miejscu.
    const cbP = Math.cos((d.j + 0.5) * DZIELNICA / R), G = {}, naZiemi = (e, nn) => {
      plan.naZiemie(d.lonP + e / (R * cbP), d.latP + nn / R, G, G.lon !== undefined);
      G.e = (G.lon - d.lon) * R * cb; G.n = (G.lat - d.lat) * R;
      return G;
    };
    const kierunek = (uu, vv) => {
      const a = naZiemi((uu - 40) * d.c - vv * d.s, (uu - 40) * d.s + vv * d.c), e0 = a.e, n0 = a.n, b = naZiemi((uu + 40) * d.c - vv * d.s, (uu + 40) * d.s + vv * d.c);
      return Math.atan2(b.n - n0, b.e - e0);
    };
    const kwartal = (iu, iv, cz, a, b) => {
      const uu = (iu + 0.5) * d.bu * cz, vv = (iv + 0.5) * d.bv * cz, z = d.ziarno + (cz < 1 ? 977 : 0), kat = kierunek(uu, vv), { e, n: nn, lon, lat } = naZiemi(uu * d.c - vv * d.s, uu * d.s + vv * d.c);
      const r = k => los(iu, iv, z + k);
      if (plan.odRzeki(d.lonP + (uu * d.c - vv * d.s) / (R * cbP), d.latP + (uu * d.s + vv * d.c) / R) < RZEKI.pol + RZEKI.brzeg) return;
      const ruina = plan.zrownane(lon, lat);
      let skos = 0;
      for (const f of pola) skos = Math.max(skos, pokos(f, lon, lat, kat, a, b, czas));
      if (skos === 1) d.naGranicy = true;
      const obr = kat + (r(21) < 0.5 ? Math.PI : 0), lustro = r(22) < 0.5 ? -1 : 1, duzy = cz === 1;
      // Co trzeci skoszony kwartał ma jeszcze płyty fundamentów, resztę lemiesz zgarnął do gołej ziemi.
      if (skos && duzy && r(20) < 0.3) postaw(e, nn, obr, lustro * a / 64, b / 47, wez('fundamenty', r(23)), r(24), skos === 1 ? 2 : 0);
      if (skos === 2) return;
      let rodzaj = r(25) < 0.72 - 0.6 * ruina ? 'parcela' : 'zwal';
      if (duzy) {
        const sr = plan.srodmiescie(lon, lat, d.miasto), q = r(26);
        rodzaj = r(27) < gladko(0.3, 0.75, sr) * 0.85 ? (q < 0.16 ? 'wiezowiec' : q < 0.62 ? 'srodmiescie' : q < 0.85 ? 'mieszany' : 'pierzeja') : q < 0.44 ? 'pierzeja' : q < 0.62 ? 'bloki' : q < 0.79 ? 'mieszany' : q < 0.86 ? 'powalony' : q < 0.95 ? 'rumowisko' : 'hale';
        if (d.hale && r(31) < 0.8) rodzaj = 'hale';
        if (r(30) < ruina * 0.94) rodzaj = r(32) < 0.7 ? 'rumowisko' : 'powalony';
      }
      const w = katalog.wzory[wez(rodzaj, r(28))];
      postaw(e, nn, obr, lustro * a / w.a, b / w.b, wez(rodzaj, r(28)), r(29), skos === 1 ? 1 : 0);
    };
    const zak = d.rodzaj === RODZAJ.ZAKLAD ? 430 : 0;
    if (d.p > 0) {
      const a = (d.bu - ULICA) / 2, b = (d.bv - ULICA) / 2, a2 = d.bu / 4 - 5, b2 = d.bv / 4 - 5, mu = Math.ceil((d.he + d.hn) / d.bu) + 1, mv = Math.ceil((d.he + d.hn) / d.bv) + 1;
      for (let iv = -mv; iv < mv; iv++) for (let iu = -mu; iu < mu; iu++) {
        const uu = (iu + 0.5) * d.bu, vv = (iv + 0.5) * d.bv;
        if (zak && Math.max(Math.abs(uu), Math.abs(vv)) < zak + 60) continue;
        if (plan.miesci(d, uu, vv, d.bu / 2, d.bv / 2)) { if (zabudowany(iu, iv, d.ziarno, d.p)) kwartal(iu, iv, 1, a, b); continue; }
        // Kwartał przycięty aleją: zostają ćwiartki, które się mieszczą.
        for (let k = 0; k < 4; k++) {
          const ju = iu * 2 + (k & 1), jv = iv * 2 + (k >> 1);
          if (los(ju, jv, d.ziarno + 5) < d.p * 0.85 && plan.miesci(d, (ju + 0.5) * d.bu / 2, (jv + 0.5) * d.bv / 2, a2, b2, ALEJA / 2 + 4)) kwartal(ju, jv, 0.5, a2, b2);
        }
      }
      // Estakada nad południową aleją co trzeciego pasa dzielnic.
      if (d.p > 0.5 && los(d.j, 77, 3) < 0.36) {
        const ile = Math.round(2 * d.he / 71), krok = 2 * d.he / ile;
        for (let k = 0; k < ile; k++) {
          const eP = -d.he + (k + 0.5) * krok, q = los(d.i * 64 + k, d.j, 78), g0 = naZiemi(eP - krok / 2, -d.hn), ea = g0.e, na = g0.n, g1 = naZiemi(eP + krok / 2, -d.hn);
          const e = (ea + g1.e) / 2, nn = (na + g1.n) / 2, kat = Math.atan2(g1.n - na, g1.e - ea), lon = d.lon + e / (R * cb), lat = d.lat + nn / R;
          let skos = 0;
          for (const f of pola) skos = Math.max(skos, pokos(f, lon, lat, kat, 36, 14, czas));
          if (!skos) postaw(e, nn, kat, Math.sqrt((g1.e - ea) ** 2 + (g1.n - na) ** 2) / 71, 1, wzory.estakada[q < 0.55 ? 0 : q < 0.72 ? 1 : q < 0.88 ? 2 : 3], q, 0);
        }
      }
    }
    d.ile = n; d.czas = czas;
    const od = o0, ile = n * BL;
    if (ile) { bl.addUpdateRange(od, ile); bl.needsUpdate = true; }
    return true;
  }

  // ── Kadr ──
  const oko = new Vector3(), przod = new Vector3(), prawo = new Vector3(), gora = new Vector3(), q0 = new Quaternion(), E = new Vector3(), N = new Vector3(), Z = new Vector3();
  let poprzedni = null, brudne = true, ostI = NaN, ostJ = NaN, ostCien = -1e9, ostLista = -1e9, ostGranica = 0;
  // Opis klatki dla maszyn (`zniwiarze3D.js`): osie i początek układu lokalnego, kamera, stożek widzenia, zasięg cieni.
  const kadr = { lon: 0, lat: 0, wys: 0, teraz: 0, gestosc: 1500, E, N, Z, px: [0, 0, 0], oko, sun: u.sun.value, wKadrze, srodekCienia: null, polowaCienia: 0, slonce: null };
  const ustawienie = { x: 0, y: 0, z: 0, wys: 0, f: new Vector3(), sun: new Vector3(), kasX: [NaN, NaN], polowa: [0, 0] };
  function okolica(lon, lat) {
    const p = plan.zPunktu(lon, lat), zas = Math.ceil(ZASIEG / DZIELNICA) + 1, potrzebne = new Set();
    kolejka.length = 0;
    for (let dj = -zas; dj <= zas; dj++) {
      const j = p.j + dj;
      if (Math.abs((j + 0.5) * DZIELNICA / R) > 1.45) continue;
      const i0 = Math.floor(lon / (2 * Math.PI) * plan.ile(j));
      for (let di = -zas; di <= zas; di++) {
        const d = plan.dzielnica(i0 + di, j), odl = Math.sqrt((di * d.sz) ** 2 + (dj * DZIELNICA) ** 2);
        if (odl > ZASIEG + DZIELNICA || (d.p <= 0 && d.rodzaj !== RODZAJ.ZAKLAD)) continue;
        potrzebne.add(d.klucz);
        if (!czynne.has(d.klucz)) kolejka.push({ d, odl });
      }
    }
    for (const [k, d] of czynne) if (!potrzebne.has(k)) { wolne.push(d.miejsce); d.miejsce = -1; d.siatka = d.wz = d.pol = null; czynne.delete(k); }
    kolejka.sort((a, b) => b.odl - a.odl);
  }
  /** Lista paczek: `wybierz(e, n, z, blok)` w układzie dzielnicy → poziom albo −1. */
  function zloz(l, widoczna, poziom) {
    const tab = l.wezel.atrybut.array;
    let n = 0;
    for (const d of czynne.values()) {
      if (!d.ile || !widoczna(d)) continue;
      const baza = d.miejsce * NA_DZIELNICE;
      for (let i = 0; i < d.ile; i++) {
        const p = poziom(d, i);
        if (p < 0) continue;
        const [od, ile] = poziomy[d.wz[i]][p];
        if (n + ile > l.ile) return koniec(l, n);
        for (let k = 0; k < ile; k++) { tab[n * 2] = baza + i; tab[n * 2 + 1] = od + k; n++; }
      }
    }
    return koniec(l, n);
  }
  function koniec(l, n) {
    const a = l.wezel.atrybut;
    l.n = n; l.geo.instanceCount = Math.max(1, n);
    a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(2, n * 2)); a.needsUpdate = true;
    if (!n) { a.array[0] = 0; a.array[1] = 0; }
    return n;
  }
  let mx = 1, my = 1, nx = 1, ny = 1;
  /** Czy kula (x, y, z, r) w osiach lokalnych leży w stożku widzenia. */
  function wKadrze(x, y, z, r) {
    const a = x - oko.x, b = y - oko.y, c = z - oko.z, g = a * przod.x + b * przod.y + c * przod.z;
    if (g < -r) return false;
    const h = Math.abs(a * prawo.x + b * prawo.y + c * prawo.z), v = Math.abs(a * gora.x + b * gora.y + c * gora.z);
    return h <= g * mx + r * nx && v <= g * my + r * ny;
  }
  // Widoczne kwartały w koszykach odległości: karta dostaje je od najbliższych, więc zasłonięte piksele odpadają przed cieniowaniem.
  const KOSZY = 48, koszyki = Array.from({ length: KOSZY }, () => ({ n: 0, d: [], i: [], p: [] }));
  function obraz3D(px) {
    const sk = px / 1500, [A0, A1, A2] = PROGI.map(p => (p * sk) ** 2);
    for (const k of koszyki) k.n = 0;
    for (const d of czynne.values()) {
      if (!d.ile || !wKadrze(d.C[0], d.C[1], d.C[2] + 60, Math.sqrt(d.he * d.he + d.hn * d.hn) + 160)) continue;
      for (let i = 0; i < d.ile; i++) {
        const e = d.pol[i * 3], nn = d.pol[i * 3 + 1], x = d.C[0] + e * d.E[0] + nn * d.N[0], y = d.C[1] + e * d.E[1] + nn * d.N[1], z = d.C[2] + e * d.E[2] + nn * d.N[2] + d.pol[i * 3 + 2];
        const a = x - oko.x, b = y - oko.y, c = z - oko.z, r2 = a * a + b * b + c * c;
        if (r2 > ZASIEG * ZASIEG * 4) continue;
        const wh = katalog.wzory[d.wz[i]].wys;
        if (!wKadrze(x, y, z + wh / 2, 82 + wh * 0.6)) continue;
        const k = koszyki[Math.min(KOSZY - 1, Math.max(0, Math.floor((Math.log2(r2 + 1) - 12) * 2.6)))], n = k.n++;
        k.d[n] = d.miejsce * NA_DZIELNICE + i; k.i[n] = d.wz[i]; k.p[n] = r2 < A0 ? 0 : r2 < A1 ? 1 : r2 < A2 ? 2 : 3;
      }
    }
    const l0 = listy[0], l3 = listy[3], t0 = l0.wezel.atrybut.array, t3 = l3.wezel.atrybut.array, flagi = bl.array;
    let n0 = 0, n3 = 0;
    for (const k of koszyki) for (let q = 0; q < k.n; q++) {
      const [od, ile] = poziomy[k.i[q]][k.p[q]], tnie = flagi[k.d[q] * BL + 7] > 0.5;
      if ((tnie ? n3 + ile > l3.ile : n0 + ile > l0.ile)) continue;
      for (let w = 0; w < ile; w++) if (tnie) { t3[n3 * 2] = k.d[q]; t3[n3 * 2 + 1] = od + w; n3++; } else { t0[n0 * 2] = k.d[q]; t0[n0 * 2 + 1] = od + w; n0++; }
    }
    stan.paczki = koniec(l0, n0) + koniec(l3, n3); ciete.visible = n3 > 0;
  }
  function cienie(lon, lat, wys, sun) {
    // Bliska mapa trafia tam, gdzie patrzy kamera; daleka obejmuje okolicę.
    const zej = Math.max(0.12, -przod.z), droga = Math.min(wys / zej, wys * 2.2 + 900), cx = oko.x + przod.x * droga, cy = oko.y + przod.y * droga;
    const krok = x => 500 * 2 ** Math.ceil(Math.log2(Math.max(1, x / 500))), pol = [Math.min(4000, krok(Math.max(wys * 0.55, droga * 0.5))), 6500];
    let zmiana = false;
    for (let nr = 0; nr < 2; nr++) {
      const x = nr ? cx * 0.5 : cx, y = nr ? cy * 0.5 : cy, P = [0, 1, 2].map(i => Z.getComponent(i) * (R + ustawienie.baza) + E.getComponent(i) * x + N.getComponent(i) * y);
      const o = ustawienie['P' + nr], ruch = o ? Math.sqrt((P[0] - o[0]) ** 2 + (P[1] - o[1]) ** 2 + (P[2] - o[2]) ** 2) : Infinity;
      if (!brudne && ruch < pol[nr] * 0.14 && ustawienie.polowa[nr] === pol[nr] && ustawienie.sun.distanceToSquared(sun) < 1e-5) continue;
      ustawienie['P' + nr] = P; ustawienie.polowa[nr] = pol[nr]; zmiana = true;
      cien.kadruj(nr, P, sun, pol[nr]);
      // Bryła rzuca cień do środka mapy także spoza niej: pas wydłuża się ku Słońcu.
      const sx = u.sun.value.x, sy = u.sun.value.y, dl = Math.min(1800, 260 / Math.max(0.1, u.sun.value.z)), zas = pol[nr] + 90;
      zloz(listy[nr + 1], d => { const a = d.C[0] - x, b = d.C[1] - y, r = Math.sqrt(d.he ** 2 + d.hn ** 2) + zas * 1.42 + dl; return a * a + b * b < r * r; }, (d, i) => {
        const e = d.pol[i * 3], n = d.pol[i * 3 + 1], a = d.C[0] + e * d.E[0] + n * d.N[0] - x, b = d.C[1] + e * d.E[1] + n * d.N[1] - y;
        const t = Math.min(dl, Math.max(0, a * sx + b * sy)), da = a - sx * t, db = b - sy * t;
        if (da * da + db * db > (zas * 1.42) ** 2) return -1;
        return nr ? 3 : pol[0] > 1100 ? 2 : 1;
      });
    }
    ustawienie.sun.copy(sun);
    stan.cien = listy[1].n + listy[2].n;
    return zmiana;
  }

  /**
   * `punkt` = wynik `probka` pod kamerą (osie planety, `baza`), `sun` — kierunek w tych osiach, `kamera` — kamera sceny, `obrot` —
   * kwaternion sceny planety (osie lokalne → scena), `czas` — zegar gry [s].
   */
  function ustaw(lon, lat, wys, punkt, sun, czas, kamera, obrot, budzetMs = 2.5, teraz = () => performance.now()) {
    grupa.visible = wys < 60000;
    kadr.wys = wys;
    if (!grupa.visible) { cien.wylacz(); return stan; }
    lon = ((lon / (2 * Math.PI)) % 1 + 1) % 1 * 2 * Math.PI;
    T.ustaw(lon, lat, punkt.baza, czas);
    const i = Math.floor(lon * R * Math.cos(lat) / 700), j = Math.floor(lat * R / 700);
    if (i !== ostI || j !== ostJ) { ostI = i; ostJ = j; okolica(lon, lat); }
    // Dzielnice przy czole maszyny odświeżają kwartały co kilkanaście sekund pracy.
    if (!kolejka.length && czas - ostGranica > 12) { ostGranica = czas; for (const d of czynne.values()) if (d.naGranicy && czas - d.czas > 20) kolejka.push({ d, odl: 0 }); }
    const t0 = teraz();
    let n = 0;
    while (kolejka.length && (n === 0 || teraz() - t0 < budzetMs)) {
      const { d } = kolejka[kolejka.length - 1];
      if (!czynne.has(d.klucz)) { if (!wolne.length) { kolejka.pop(); continue; } d.miejsce = wolne.pop(); czynne.set(d.klucz, d); }
      if (zbuduj(d, czas)) { kolejka.pop(); brudne = true; }
      n++;
    }
    Z.set(punkt.x, punkt.y, punkt.z).multiplyScalar(1 / R); E.set(Math.sin(lon), 0, Math.cos(lon)); N.crossVectors(Z, E);
    ustawienie.baza = punkt.baza;
    u.sun.value.set(E.dot(sun), N.dot(sun), Z.dot(sun)); u.wys.value = wys;
    // Osie i środki dzielnic w układzie kamery, liczone w double.
    const tab = B.dzielnice.atrybut.array, rb = R + punkt.baza, px = Z.x * rb, py = Z.y * rb, pz = Z.z * rb;
    stan.dzielnice = czynne.size; stan.bloki = 0;
    for (const d of czynne.values()) {
      const cl = Math.cos(d.lon), sl = Math.sin(d.lon), cb = Math.cos(d.lat), sb = Math.sin(d.lat), z = [-cb * cl, sb, cb * sl], e = [sl, 0, cl], nn = [z[1] * e[2] - z[2] * e[1], z[2] * e[0] - z[0] * e[2], z[0] * e[1] - z[1] * e[0]], r = R + d.h;
      const lokalnie = (x, y, q) => [E.x * x + E.y * y + E.z * q, N.x * x + N.y * y + N.z * q, Z.x * x + Z.y * y + Z.z * q], o = d.miejsce * 16;
      d.C = lokalnie(z[0] * r - px, z[1] * r - py, z[2] * r - pz); d.E = lokalnie(...e); d.N = lokalnie(...nn);
      tab.set(d.C, o); tab.set(d.E, o + 4); tab.set(d.N, o + 8); tab.set(lokalnie(...z), o + 12);
      stan.bloki += d.ile;
    }
    B.dzielnice.atrybut.needsUpdate = true;
    q0.copy(obrot).invert().multiply(kamera.quaternion);
    oko.set(0, 0, wys); przod.set(0, 0, -1).applyQuaternion(q0); prawo.set(1, 0, 0).applyQuaternion(q0); gora.set(0, 1, 0).applyQuaternion(q0);
    const ty = Math.tan(kamera.fov * Math.PI / 360) / (kamera.zoom || 1), tx = ty * kamera.aspect, wysPx = core.renderer.domElement.height || 1080;
    // Zapas na obrót kamery między przeliczeniami.
    mx = tx * 1.18 + 0.06; my = ty * 1.18 + 0.06; nx = Math.sqrt(1 + mx * mx); ny = Math.sqrt(1 + my * my);
    const ruch = Math.sqrt((px - ustawienie.x) ** 2 + (py - ustawienie.y) ** 2 + (pz - ustawienie.z) ** 2) + Math.abs(wys - ustawienie.wys);
    const t = teraz();
    if ((brudne && t - ostLista > 120) || (t - ostLista > 24 && (ruch > Math.max(12, wys * 0.04) || przod.angleTo(ustawienie.f) > 0.035)) || poprzedni !== ty) {
      ustawienie.x = px; ustawienie.y = py; ustawienie.z = pz; ustawienie.wys = wys; ustawienie.f.copy(przod); poprzedni = ty; ostLista = t;
      obraz3D(wysPx / (2 * ty));
    }
    if (u.sun.value.z > 0.015 && wys < 24000) { if (t - ostCien > 90) { if (cienie(lon, lat, wys, sun)) ostCien = t; brudne = brudne && kolejka.length > 0; } }
    else { cien.wylacz(); ustawienie.P0 = ustawienie.P1 = null; brudne = brudne && kolejka.length > 0; }
    siatka.visible = listy[0].n > 0;
    kadr.lon = lon; kadr.lat = lat; kadr.wys = wys; kadr.teraz = t; kadr.gestosc = wysPx / (2 * ty); kadr.px[0] = px; kadr.px[1] = py; kadr.px[2] = pz;
    kadr.srodekCienia = ustawienie.P0; kadr.polowaCienia = cien.kaskady[0].polowa; kadr.slonce = sun;
    stan.kolejka = kolejka.length; stan.gotowe = !kolejka.length && !brudne; stan.budynki = stan.bloki;
    return stan;
  }
  function wyczysc() {
    for (const d of czynne.values()) { wolne.push(d.miejsce); d.miejsce = -1; }
    czynne.clear(); kolejka.length = 0; ostI = ostJ = NaN; brudne = true; plan.wyczysc(); T.wyczysc(); cien.wylacz();
    ustawienie.P0 = ustawienie.P1 = null; stan.gotowe = false;
  }
  obraz.uniformy.miasto = gruntMiasta(T, szum, lok => cien.probkuj(lok, vec3(0, 0, 1)), u.swiatla);
  /** Po maszynach: osie map cienia w tej klatce. */
  const cienieKlatki = () => cien.klatka(E, N, Z, ...kadr.px);
  return { grupa, ustaw, cienieKlatki, wyczysc, stan, kadr, plan, T, cien, szum, u, pogoda, siatka, listy };
}
