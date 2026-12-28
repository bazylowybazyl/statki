// MIASTO ROZRYWKI: które egzemplarze modeli rysować i w którym poziomie szczegółów (czyste: bez three i DOM).
//
// Każda para (model, poziom) to jeden rekord rysunku pośredniego, a lista numerów egzemplarzy jest wspólna. Przebudowa idzie tylko wtedy, gdy
// oko przejedzie `SKOK` metrów, kadr obróci się o `OBROT` albo minie `CZAS_RUCHU` sekund (statki i gondole płyną): na postoju nic się nie liczy.
//
// PRZEJŚCIE POZIOMÓW. Próg liczy się od powierzchni kuli obejmującej egzemplarz. W pasie wokół progu egzemplarz stoi w OBU poziomach na liście
// „z progiem”, a shader dzieli piksele szumem według bieżącej odległości (`maskaZestawu`). Pas list jest szerszy od pasa shadera o drogę oka
// między przebudowami, więc obraz nigdy nie zależy od chwili przebudowy: to jest histereza.
import { BULWAR_GRANICY } from '../../game/miastoB/morzeDane.js';
import { maZrodloWelonu, modelZrodla } from '../../game/miastoB/welon.js';

export const SKOK = 45, OBROT = .055, CZAS_RUCHU = 6, PAS = .07;
/** Ile liczb u32 ma rekord drawIndexedIndirect i ile bitów numeru egzemplarza niesie wpis listy (wyżej poziom). */
export const REKORD = 5, BITY_NUMERU = 20;
const ZAPAS = SKOK * 1.25 + 4, ZAPAS_KATA = OBROT * 1.3 + .01;

/** Miejsca egzemplarzy w ramie miasta z rozstawienia w planie. → { n, poz: Float64 × 3 (środek kuli), r, skala, model, dane: Float32 × 16 na egzemplarz } */
/** Łódź, której tor albo kotwica wypada na bulwarze przy granicy z dawnym miastem (`morzeDane.js: przytnijGrunt`), nie powstaje: części nie znają granicy. */
function naWodzie(G, [x, g, , obrot = 0, , R = 0]) {
  const Z = -(BULWAR_GRANICY + 26); if (!R) return G.odleglosc(x, g) < Z;
  const k = obrot * Math.PI / 180, cx = x - Math.sin(k) * R, cg = g + Math.cos(k) * R; for (let i = 0; i < 16; i++) if (G.odleglosc(cx + Math.cos(i * Math.PI / 8) * R, cg + Math.sin(i * Math.PI / 8) * R) > Z) return false; return true;
}
/** Źródło Welonu stoi tylko nad dużą Ziemią. `pomin` — modele, których miejsca liczy co klatkę `ruchome.js`; `zapas` — ile wierszy w `dane` zostaje na nie za egzemplarzami nieruchomymi. */
export function ustawEgzemplarze(modele, wszystkie, uklad, { pomin = null, zapas = 0 } = {}) {
  const miejsca_ = maZrodloWelonu(uklad.orbita) ? wszystkie : new Map([...wszystkie].filter(([id]) => !modelZrodla(id)));
  const G = uklad.granica, miejsca = G ? new Map([...miejsca_].filter(([id]) => !pomin?.has(id)).map(([id, t]) => [id, modele.find((m) => m.id === id)?.ruch?.rodzaj === 'rejs' ? t.filter((w) => naWodzie(G, w)) : t])) : pomin ? new Map([...miejsca_].filter(([id]) => !pomin.has(id))) : miejsca_;
  let n = 0; for (const m of modele) n += miejsca.get(m.id)?.length ?? 0;
  const E = { n, poz: new Float64Array(n * 3), r: new Float64Array(n), skala: new Float32Array(n), model: new Uint16Array(n), dane: new Float32Array((n + zapas) * 16), ruch: new Uint8Array(n), start: new Float64Array(n * 3), sr: new Float32Array(n * 3) };
  if (n + zapas >= 1 << BITY_NUMERU) throw new Error(`miasto B: ${n + zapas} egzemplarzy nie mieści się w ${BITY_NUMERU} bitach`);
  const wy = { x: 0, y: 0, z: 0, kat: 0 }, q = [0, 0, 0, 1], RAD = Math.PI / 180; let i = 0;
  modele.forEach((m, nr) => {
    for (const w of miejsca.get(m.id) ?? []) {
      const [x, g, h, obrot = 0, sk = 1, ziarno = 0, my = 1, mz = 1, pochyl = 0, przechyl = 0] = w; uklad.rama(x, g, h, wy);
      const kat = wy.kat - obrot * RAD; kwaternion(kat, -pochyl * RAD, -przechyl * RAD, q); const D = E.dane, o = i * 16, sx = sk, sy = sk * my, sz = sk * mz;
      D[o] = wy.x; D[o + 1] = wy.y; D[o + 2] = wy.z; D[o + 3] = nr; for (let k = 0; k < 4; k++) D[o + 4 + k] = q[k]; D[o + 8] = sx; D[o + 9] = sy; D[o + 10] = sz; D[o + 11] = ziarno;
      ruch(m.ruch, w, wy, uklad, kat, i, D, o + 12); E.ruch[i] = D[o + 15];
      const s = m.srodek, c = obrocQ(q, s[0] * sx, s[1] * sy, s[2] * sz); E.sr[i * 3] = c[0]; E.sr[i * 3 + 1] = c[1]; E.sr[i * 3 + 2] = c[2];
      E.start[i * 3] = wy.x; E.start[i * 3 + 1] = wy.y; E.start[i * 3 + 2] = wy.z; for (let k = 0; k < 3; k++) E.poz[i * 3 + k] = E.start[i * 3 + k] + c[k];
      E.r[i] = m.r * Math.max(sx, sy, sz); E.skala[i] = Math.max(sx, sy, sz); E.model[i] = nr; i++;
    }
  });
  return E;
}
/** Obrót wokół Z, potem pochylenie (+X w górę) i przechył w osiach modelu. */
function kwaternion(z, y, x, q) {
  const cz = Math.cos(z / 2), s_ = Math.sin(z / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cx = Math.cos(x / 2), sx = Math.sin(x / 2);
  q[0] = sx * cy * cz - cx * sy * s_; q[1] = cx * sy * cz + sx * cy * s_; q[2] = cx * cy * s_ - sx * sy * cz; q[3] = cx * cy * cz + sx * sy * s_; return q;
}
const obrocQ = (q, x, y, z) => { const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx]; };
/** Rodzaje ruchu (czwarta liczba): 0 brak, 1 obręcz (promień, kąt startu, prędkość kątowa), 2 rejs (promień ze znakiem, prędkość kątowa, faza), 3 kołysanie (–, –, faza). */
export const RUCH = Object.freeze({ brak: 0, obreg: 1, rejs: 2, fala: 3 });
const los = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
function ruch(r, w, wy, uklad, kat, i, D, o) {
  if (!r || r.rodzaj === 'modul') return; const faza = los(i) * Math.PI * 2;
  if (r.rodzaj === 'obreg') { const s = uklad.rama(...r.srodek, { x: 0, y: 0, z: 0, kat: 0 }), a = -r.kat * Math.PI / 180, u = (wy.x - s.x) * Math.cos(a) + (wy.y - s.y) * Math.sin(a), v = wy.z - s.z; D[o] = Math.sqrt(u * u + v * v); D[o + 1] = Math.atan2(v, u); D[o + 2] = 2 * Math.PI / r.okres; D[o + 3] = RUCH.obreg; return; }
  // plan jest lewoskrętny: skręt ku planecie to w ramie skręt w prawo
  // regaty: wspólny środek okręgów i wspólny okres, więc szyk płynie razem i nikt na nikogo nie wpada
  if (r.rodzaj === 'rejs' && r.okres && Math.abs(w[5] || 0) > 1) { D[o] = -w[5]; D[o + 1] = 2 * Math.PI / r.okres; D[o + 2] = 0; D[o + 3] = RUCH.rejs; return; }
  if (r.rodzaj === 'rejs' && Math.abs(w[5] || 0) > 1) { const [a, b] = r.v; D[o] = -w[5]; D[o + 1] = (a + (b - a) * los(i + .5)) / Math.abs(w[5]); D[o + 2] = faza; D[o + 3] = RUCH.rejs; return; }
  D[o + 2] = faza; D[o + 3] = RUCH.fala;
}

/**
 * `wspolne` — dwie listy w jednych tablicach (druga: egzemplarze ruchome, `ruchome.js`): { lista, szkloLista }, `od`, `odSzkla` — gdzie zaczyna się kawałek
 * tej listy, `numer` — numer jej pierwszego egzemplarza w `dane`, `coKlatke` — powstaje co klatkę, więc niczego nie przydziela.
 */
export function utworzListy(modele, E, wspolne = null) {
  const OD = wspolne?.od ?? 0, OD_SZKLA = wspolne?.odSzkla ?? 0, NUMER = wspolne?.numer ?? 0;
  const M = modele.length, ile = M * 3, rekordy = new Uint32Array(ile * REKORD * 2), lista = wspolne?.lista ?? new Uint32Array(Math.max(1, E.n * 4)), odl0 = new Float64Array(ile * 2), licz = new Uint32Array(ile * 2);
  const szkloRek = new Uint32Array(M * 2 * REKORD), szkloLista = wspolne?.szkloLista ?? new Uint32Array(Math.max(1, E.n * 2)), liczS = new Uint32Array(M * 2), odlS = new Float64Array(M);
  // stałe pola rekordów: ile indeksów, pierwszy indeks, pierwszy wierzchołek
  modele.forEach((m, nr) => { for (let p = 0; p < 3; p++) for (const z of [0, 1]) { const o = ((nr * 3 + p) + z * ile) * REKORD, g = m.poziomy[p]; rekordy[o] = g.ile; rekordy[o + 2] = g.od; rekordy[o + 3] = g.baza; } if (m.szklo) for (const p of [0, 1]) { const g = m.szklo[p] ?? m.szklo[0], o = (nr * 2 + p) * REKORD; szkloRek[o] = g.ile; szkloRek[o + 2] = g.od; szkloRek[o + 3] = g.baza; } });
  const progi = new Float64Array(M * 3); modele.forEach((m, nr) => progi.set(m.progi, nr * 3));
  const L = { rekordy, lista, szkloRek, szkloLista, pelne: [], zProgiem: [], szklo: [], ileListy: 0, ileSzkla: 0, trojkaty: 0, trojkatySzkla: 0, egzemplarze: 0, przebudowy: 0, poziomy: [0, 0, 0] };
  // wybór egzemplarza: bity 0–2 — pełny poziom p, bity 3–5 — poziom p w pasie progu, bit 6 i 7 — szkło bliskie i dalsze
  const wybor = new Uint8Array(E.n), widac = new Uint32Array(Math.max(1, E.n)); let bylo = null;
  // liczby modeli obok siebie: pętla po dziesięciu tysiącach egzemplarzy nie sięga do obiektów
  const trojkatow = new Uint32Array(M * 3), trojkatowS = new Uint32Array(M * 2), maSzklo = new Uint8Array(M); modele.forEach((m, nr) => { trojkatow.set(m.trojkaty, nr * 3); if (m.szklo) { maSzklo[nr] = 1; for (const p of [0, 1]) trojkatowS[nr * 2 + p] = (m.szklo[p] ?? m.szklo[0]).ile / 3; } });
  // wstawianie zamiast `sort`: listy są krótkie, a ta druga powstaje co klatkę i nie może śmiecić
  const porzadek = wspolne?.coKlatke ? (T, d) => { for (let i = 1; i < T.length; i++) { const v = T[i], k = d[v]; let j = i - 1; while (j >= 0 && d[T[j]] > k) { T[j + 1] = T[j]; j--; } T[j + 1] = v; } } : (T, d) => T.sort((a, b) => d[a] - d[b]);

  function ustawRuch(czas) {
    for (let i = 0; i < E.n; i++) {
      const k = E.ruch[i]; if (k !== RUCH.obreg && k !== RUCH.rejs) continue; const o = i * 16 + 12, D = E.dane, a = i * 3;
      if (k === RUCH.obreg) { const r = D[o], f0 = D[o + 1], f = f0 + D[o + 2] * czas, m = modele[E.model[i]], kt = -m.ruch.kat * Math.PI / 180, du = r * (Math.cos(f) - Math.cos(f0)); E.poz[a] = E.start[a] + E.sr[a] + du * Math.cos(kt); E.poz[a + 1] = E.start[a + 1] + E.sr[a + 1] + du * Math.sin(kt); E.poz[a + 2] = E.start[a + 2] + E.sr[a + 2] + r * (Math.sin(f) - Math.sin(f0)); }
      else { const R = D[o], f = D[o + 1] * czas + D[o + 2], w = 2 * Math.atan2(E.dane[i * 16 + 6], E.dane[i * 16 + 7]), x = Math.abs(R) * Math.sin(f), y = R * (1 - Math.cos(f)); E.poz[a] = E.start[a] + E.sr[a] + x * Math.cos(w) - y * Math.sin(w); E.poz[a + 1] = E.start[a + 1] + E.sr[a + 1] + x * Math.sin(w) + y * Math.cos(w); }
    }
  }

  /** `skala` — mnożnik progów z rozdzielczości i kąta widzenia. */
  function przebuduj(oko, czas, widok, skala) {
    ustawRuch(czas); licz.fill(0); liczS.fill(0); odl0.fill(1e12); odlS.fill(1e12); L.przebudowy++;
    const f = widok.przod, t = Math.tan(widok.fov * Math.PI / 360) * Math.sqrt(1 + widok.aspect * widok.aspect), tg = Math.tan(Math.min(1.5, Math.atan(t) + ZAPAS_KATA)), sek = Math.sqrt(1 + tg * tg), P = E.poz; let trojkaty = 0, ileE = 0, trS = 0; const poziomy = L.poziomy; poziomy.fill(0);
    for (let i = 0; i < E.n; i++) {
      const a = i * 3, dx = P[a] - oko.x, dy = P[a + 1] - oko.y, dz = P[a + 2] - oko.z, r = E.r[i] + ZAPAS, g = dx * f[0] + dy * f[1] + dz * f[2]; wybor[i] = 0; if (E.skala[i] === 0) continue;
      if (g < -r) continue; const d2 = dx * dx + dy * dy + dz * dz, bok = Math.sqrt(Math.max(0, d2 - g * g)); if (bok - r * sek > Math.max(0, g) * tg) continue;
      const m = E.model[i], q = E.skala[i] * skala, d = Math.max(0, Math.sqrt(d2) - E.r[i]), k = progi[m * 3 + 2] * q; if (d > k * (1 + PAS) + ZAPAS) continue;
      const m1 = progi[m * 3] * q, m2 = progi[m * 3 + 1] * q; let w = 0;
      if (d < m1 * (1 + PAS) + ZAPAS) w |= 1; if (d > m1 * (1 - PAS) - ZAPAS && d < m2 * (1 + PAS) + ZAPAS) w |= 2; if (d > m2 * (1 - PAS) - ZAPAS) w |= 4;
      // sam jeden poziom i z dala od końca zasięgu: bez odrzucania pikseli
      const jeden = (w === 1 || w === 2 || w === 4) && !(w === 4 && d > k * (1 - PAS) - ZAPAS); if (!jeden) w <<= 3;
      if (maSzklo[m] === 1 && d < m1 * 1.8 + ZAPAS) w |= d < m1 * .5 ? 64 : 128;
      wybor[i] = w; widac[ileE++] = i;
      for (let b = w & 63; b !== 0; b &= b - 1) { const k = 31 - Math.clz32(b & -b), p = k > 2 ? k - 3 : k, nr = m * 3 + p + (k > 2 ? ile : 0); licz[nr]++; if (d < odl0[nr]) odl0[nr] = d; trojkaty += trojkatow[m * 3 + p]; poziomy[p]++; }
      if (w & 192) { const p = w & 64 ? 0 : 1; liczS[m * 2 + p]++; if (d < odlS[m]) odlS[m] = d; trS += trojkatowS[m * 2 + p]; }
    }
    // zakresy listy: pierwszy egzemplarz rekordu to jego `firstInstance`
    // długość list zmienia się dopiero na końcu: skrócenie do zera co klatkę wyrzucałoby ich pamięć
    let o = 0, nP = 0, nZ = 0, nS = 0;
    for (let nr = 0; nr < ile * 2; nr++) { const b = nr * REKORD; rekordy[b + 1] = licz[nr]; rekordy[b + 4] = OD + o; if (licz[nr]) { if (nr < ile) L.pelne[nP++] = nr; else L.zProgiem[nZ++] = nr; } o += licz[nr]; licz[nr] = rekordy[b + 4]; } L.ileListy = o;
    let oS = 0; for (let nr = 0; nr < M * 2; nr++) { const b = nr * REKORD; szkloRek[b + 1] = liczS[nr]; szkloRek[b + 4] = OD_SZKLA + oS; if (liczS[nr]) L.szklo[nS++] = nr; oS += liczS[nr]; liczS[nr] = szkloRek[b + 4]; } L.ileSzkla = oS;
    if (L.pelne.length !== nP) L.pelne.length = nP; if (L.zProgiem.length !== nZ) L.zProgiem.length = nZ; if (L.szklo.length !== nS) L.szklo.length = nS;
    for (let j = 0; j < ileE; j++) { const i = widac[j], w = wybor[i], m = E.model[i]; for (let b = w & 63; b !== 0; b &= b - 1) { const k = 31 - Math.clz32(b & -b), p = k > 2 ? k - 3 : k; lista[licz[m * 3 + p + (k > 2 ? ile : 0)]++] = i + NUMER | p << BITY_NUMERU; } if (w & 192) { const p = w & 64 ? 0 : 1; szkloLista[liczS[m * 2 + p]++] = i + NUMER | p << BITY_NUMERU; } }
    // od najbliższych: bliska bryła zasłania dalsze, zanim karta policzy ich światło; szkło odwrotnie
    porzadek(L.pelne, odl0); porzadek(L.zProgiem, odl0); if (!wspolne?.coKlatke) L.szklo.sort((a, b) => odlS[b >> 1] - odlS[a >> 1]);
    for (const T of [L.pelne, L.zProgiem, L.szklo]) for (let i = 0; i < T.length; i++) T[i] *= REKORD * 4;      // przesunięcia rekordów w bajtach
    L.trojkaty = trojkaty; L.trojkatySzkla = trS; L.egzemplarze = ileE;
    bylo ??= { x: 0, y: 0, z: 0, f: [0, 0, 0], czas: 0, skala: 0, fov: 0, aspect: 0 }; bylo.x = oko.x; bylo.y = oko.y; bylo.z = oko.z; bylo.f[0] = f[0]; bylo.f[1] = f[1]; bylo.f[2] = f[2]; bylo.czas = czas; bylo.skala = skala; bylo.fov = widok.fov; bylo.aspect = widok.aspect;
  }
  const ruchome = E.ruch.some((k) => k === RUCH.obreg || k === RUCH.rejs);
  /** Przebudowuje listy, gdy trzeba. → prawda, jeśli się zmieniły. */
  function klatka(oko, czas, widok, skala) {
    if (bylo) { const dx = oko.x - bylo.x, dy = oko.y - bylo.y, dz = oko.z - bylo.z, f = widok.przod, c = f[0] * bylo.f[0] + f[1] * bylo.f[1] + f[2] * bylo.f[2]; if (dx * dx + dy * dy + dz * dz < SKOK * SKOK && c > 1 - OBROT * OBROT / 2 && skala === bylo.skala && widok.fov <= bylo.fov * 1.02 && widok.fov >= bylo.fov * .9 && widok.aspect === bylo.aspect && !(ruchome && Math.abs(czas - bylo.czas) > CZAS_RUCHU)) return false; }
    przebuduj(oko, czas, widok, skala); return true;
  }
  return { L, klatka, przebuduj, odNowa() { bylo = null; } };
}
