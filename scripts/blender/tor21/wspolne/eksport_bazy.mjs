// EKSPORT BAZY TORU 21 Z GRY (Node, bez GPU i bez przeglądarki).
//
//   node scripts/blender/tor21/wspolne/eksport_bazy.mjs [--miejsce koniec_a|przedmiescie|odkryty|fabryka|podejscie|czolo_b|tunel_b|centrum] [--od-nowa] [--cel katalog]
//
// Uruchamia moduły ringu Terra Novy tak jak gra (`wczytajPrzesla21` z `src/3d/ringStocznia/przesla21.js`, wzór:
// `scripts/ring21-odcisk.mjs`) i zbiera to, co gra wpisuje do buforów instancji: położenia, osie, skale i numery
// budynków, ogrodów, przęseł, dróg, drzew, latarni i pojazdów. Nic nie jest tu układane drugi raz: rozmieszczenie
// i kształty są z gry. Oko „przelatuje” nad miejscem co dwa przęsła na czterech wysokościach i co jedno przy kanale i nad dachem, a wynik to suma list
// bez powtórzeń (klucz: numer montażowy, dla drzew i latarni — położenie), w najlepszym poziomie szczegółowości.
//
// Wynik w `.tmp/blender/tor21/baza/`:
//   wspolne/   modele części (modele.json + modele.bin), tekstury PNG (atlas domów, okna biur, arkusz blachy, mapa planu),
//   miejsca/<miejsce>/ opis.json + dane.bin: listy instancji, nawierzchnia tarasu, kadłub, drogi; `zywe-<widok>` — statki, auta
//              i pociągi w chwili zdjęcia widoku.
// Układ miejsca: początek na osi ringu (promień 6025 km) w punkcie zaczepienia, +X styczna w kierunku lotu, +Y od
// planety, +Z góra, metry, z prawdziwą krzywizną ringu.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';

const TU = dirname(fileURLToPath(import.meta.url));
const mod = (p) => import(pathToFileURL(resolve(REPO, p)).href);
// Repo znajdujemy po `.git`, więc skrypt działa też z kopii roboczej w `.tmp/`.
const REPO = (() => { let k = TU; while (!existsSync(resolve(k, '.git'))) { if (k === dirname(k)) throw new Error('Skrypt poza repozytorium'); k = dirname(k); } return k; })();
const arg = (n) => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : (process.argv[i + 1] ?? true); };
const CEL = resolve(REPO, arg('cel') ?? process.env.TOR21_DANE ?? '.tmp/blender/tor21/baza');

// Gra czyta zasoby przez fetch(new URL('…/assets/…', import.meta.url)) — tu z dysku.
globalThis.fetch = async (url) => {
  const s = decodeURIComponent(String(url)), i = s.indexOf('/assets/');
  return new Response(readFileSync(i < 0 ? new URL(s) : resolve(REPO, s.slice(i + 1).split('?')[0])));
};
const T = await import('three/webgpu');
const { uniform } = await import('three/tsl');
const { describePlanet } = await mod('src/3d/planetGen/planetGenSpec.js');
const { ukladStoczni } = await mod('src/game/ringStocznia/ukladStoczni.js');
const { zbudujUklad } = await mod('src/gra/mapaUkladu.js');
const { dodajPlanete } = await mod('src/gra/planeta21/modul.js');
const { wejscieStoczni } = await mod('src/gra/stocznia/stanStoczni.js');
const { punktOrbity21 } = await mod('src/game/ringStocznia/orbita21.js');
const { PLAN_TN, rozwiniecie21, krawedzTarasu21, zgiecie21 } = await mod('src/game/ringStocznia/dzielnice21.js');
const { wczytajPrzesla21 } = await mod('src/3d/ringStocznia/przesla21.js');
const { wczytajDzielnice21 } = await mod('src/3d/ringStocznia/daneDzielnic21.js');
const { BARWY_STOCZNI } = await mod('src/3d/ringStocznia/klockiStoczni3D.js');
const { mapaBiurTN } = await mod('src/3d/ringStocznia/biuraTN.js');
const { blachaTN } = await mod('src/3d/ringStocznia/mapyStoczni.js');
const { wczytajModele, POCZATKI, TROJKATY, BOK_ATLASU } = await mod('src/3d/haloRing/terraNova/modele.js');
const { geometriaDrzewa } = await mod('src/3d/haloRing/terraNova/drzewa.js');
const { przesuniecieSwiatla } = await mod('src/data/kierunekSwiatlaSlonca.js');

const glb = (n) => { const b = readFileSync(resolve(REPO, 'assets', n + '.glb')); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const mapa = zbudujUklad(undefined, { orbity: 10 });
dodajPlanete(mapa, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring');
const uklad = ukladStoczni(wejscieStoczni(mapa, [], 'C'));
const o = uklad.droga.orbita, u = rozwiniecie21(o), srodek = uklad.srodekRingu;
// Krawędzie miast: granice przęseł 160 i 858, między okrągłymi osiedlami planu i poza przęsłami bram G.
const EDGE_A = 160 * o.krok, EDGE_B = 858 * o.krok, KORONA = 13 * u.zespol;
// Kadłub (bez przęseł) sięga dalej niż reszta: patrząc prosto w głąb tunelu widać go, aż łuk ringu wyniesie go z osi
// wzroku (12 km w bok po 380 km); wcześniejszy koniec byłby dziurą na horyzoncie.
const KONIEC_KADLUBA = 470000;

// ── Miejsca ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// od / do — zakres miasta z domami [m od punktu zaczepienia]; daleko — kadłub, przęsła i nawierzchnia bez domów
// (rzut planu miasta z mapy, jak w grze za zasięgiem modeli). widoki — oko kamery (x, y, z) do rzeczy bliskich: drzewa,
// latarnie, pojazdy, statki. puste — odkryty tor bez miasta; skorupa — sam kadłub (tunel daleko od centrum, miasta nie widać). Wartości oka biorą się z `baza.py` (te same nazwy); dla listy bliskiej starczy przybliżenie.
export const MIEJSCA = {
  port: { s0: -8 * o.krok, od: -9000, do: 26000, daleko: [-40000, 260000], oko: 4000, widoki: { port: [-2000, 0, 1600], port2: [3000, 0, 1600] } },      // stacja PORT po lewej stronie kanału (scripts/blender/lewa21)
  koniec_a: { s0: EDGE_A, od: -46000, do: 0, daleko: [-300000, 0], krawedz: 'do', widoki: { start: [-6300, 0, 1635] } },
  przedmiescie: { s0: 405000, puste: true, widoki: {} },
  odkryty: { s0: 1000000, puste: true, widoki: {} },
  fabryka: { s0: 858000, puste: true, widoki: {} },
  podejscie: { s0: 1520000, puste: true, widoki: {} },
  tunel_b: { s0: 1834000, skorupa: true, od: 0, do: 0, daleko: [-30000, 0], widoki: {} },
  czolo_b: { s0: EDGE_B, od: 0, do: 50000, daleko: [0, 330000], krawedz: 'od', widoki: { czolo: [-27500, 0, -3300] } },
  centrum: { s0: KORONA, od: -30000, do: 62000, daleko: [-60000, 330000],
    widoki: { wylot: [-7100, 0, -1300], rampa: [-13800, 0, -3000], rampa_bok: [-7000, 2500, -1500], tunel: [-22000, 0, -3400] } }
};

const zapisz = (p, d) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, d); };
class Bufor {
  constructor() { this.czesci = []; this.n = 0; }
  dodaj(tab) { const b = Buffer.from(tab.buffer, tab.byteOffset, tab.byteLength), od = this.n; this.czesci.push(b); this.n += b.length;
    const reszta = (4 - this.n % 4) % 4; if (reszta) { this.czesci.push(Buffer.alloc(reszta)); this.n += reszta; }
    return { od, ile: tab.length, typ: tab instanceof Uint32Array ? 'u4' : 'f4' }; }
  zapisz(p) { zapisz(p, Buffer.concat(this.czesci)); }
}
/** PNG 8 bitów z wierszy od dołu (tekstury gry mają wiersz 0 na dole). */
function png(p, dane, w, h, kan) {
  const surowe = Buffer.alloc((w * kan + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(dane.buffer, dane.byteOffset + (h - 1 - y) * w * kan, w * kan).copy(surowe, y * (w * kan + 1) + 1);
  const kawalek = (typ, d) => { const t = Buffer.concat([Buffer.from(typ), d]), r = Buffer.alloc(8 + t.length);
    r.writeUInt32BE(d.length, 0); t.copy(r, 4); r.writeUInt32BE(crc32(t) >>> 0, 4 + t.length); return r; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = { 1: 0, 3: 2, 4: 6 }[kan];
  zapisz(p, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), kawalek('IHDR', ih), kawalek('IDAT', deflateSync(surowe, { level: 3 })), kawalek('IEND', Buffer.alloc(0))]));
}

// ── Modele wspólne ──────────────────────────────────────────────────────────────────────────────────────────────────
const slonceU = uniform(new T.Vector3(0, 0, 1));
const P = await wczytajPrzesla21(uklad, slonceU, glb('terra-nova/orbita-21'), glb('terra-nova/frachtowiec-m03/M03-pokaz'),
  (plik, lod) => glb('ships3d/' + plik + '_lod' + lod));
const dane = await wczytajDzielnice21();
const d = dane.domy, LICZBA_DOMOW = dane.n;
const siatka = new Map(P.siatki.map((m) => [m.name.replace('RingStocznia:21:', ''), m]));
const NUMER_TARASU = dane.n + dane.k, BAZA_MIASTA = 0x1000000, MIEJSCA_OKRESU = 0x80000;
/** Numer montażowy → { k okres, i działka, dach }. */
const rozbij = (id) => { const nr = id - BAZA_MIASTA, k = Math.floor(nr / MIEJSCA_OKRESU); let i = nr - k * MIEJSCA_OKRESU; const dach = i >= NUMER_TARASU; if (dach) i -= NUMER_TARASU; return { k, i, dach }; };

function eksportWspolne() {
  const kat = resolve(CEL, 'wspolne'), plik = resolve(kat, 'modele.json');
  if (existsSync(plik) && !process.argv.includes('--od-nowa')) return;
  const B = new Bufor(), modele = {};
  const zGeometrii = (g, dodatek = {}) => {
    const n = g.attributes.position.count, poz = new Float32Array(3 * n), nor = new Float32Array(3 * n), kol = new Float32Array(4 * n);
    const p = g.attributes.position, m = g.attributes.normal, c = g.attributes.color;
    const skalaBarwy = !c?.normalized ? 1 : c.array instanceof Uint16Array ? 1 / 65535 : c.array instanceof Uint8Array ? 1 / 255 : 1;
    for (let i = 0; i < n; i++) {
      poz[3 * i] = p.getX(i); poz[3 * i + 1] = p.getY(i); poz[3 * i + 2] = p.getZ(i);
      if (m) { nor[3 * i] = m.getX(i); nor[3 * i + 1] = m.getY(i); nor[3 * i + 2] = m.getZ(i); }
      if (c) for (let k = 0; k < 4; k++) kol[4 * i + k] = c.array[c.offset !== undefined && c.isInterleavedBufferAttribute ? c.data.stride * i + c.offset + k : 4 * i + k] * skalaBarwy;
    }
    const idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
    return { poz: B.dodaj(poz), ...(m ? { nor: B.dodaj(nor) } : {}), ...(c ? { kol: B.dodaj(kol) } : {}), idx: B.dodaj(idx), ...dodatek };
  };
  for (const [nazwa, m] of siatka) {
    const g = m.geometry;
    if (!g.attributes.position || !g.attributes.color) continue;             // bryły, drogi, domy TN2 — osobno
    modele[nazwa] = zGeometrii(g);
  }
  for (const [nazwa, atr] of [['Latarnie', 'oprawaTN'], ['Auta', 'latarnia']]) {
    const g = siatka.get(nazwa).geometry;
    modele[nazwa] = zGeometrii(g, { rodzaj: B.dodaj(Float32Array.from(g.attributes[atr].array)) });
  }
  modele['Zieleńce'] = zGeometrii(siatka.get('Zieleńce').geometry);
  // Drzewa: osiem pokrojów wzorem `wierzcholekDrzewa` (kształt zależy od losu egzemplarza), z bliska i z daleka.
  const fr = (x) => x - Math.floor(x), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (const blisko of [1, 0]) for (let w = 0; w < 8; w++) {
    const g = geometriaDrzewa(!!blisko), poz = g.attributes.position.array, k = g.attributes.iKorona.array, kol = new Float32Array(k.length);
    const a = (w + .5) / 8 * 1.37, los = [fr(9.73 * a), fr(1.83 * a), fr(4.31 * a)];
    for (let i = 0; i < poz.length / 3; i++) {
      const lisc = k[4 * i], x = poz[3 * i], y = poz[3 * i + 1], z = poz[3 * i + 2];
      const rozrost = (fr(k[4 * i + 3] * 6.7 + los[2]) - .5) * lisc, pok = ss(.03, .83, los[0]);
      const wzrost = pok * .85 - .26 + (los[1] - .5) * .31, szer = mix(z * -.41 + .91, z * .39 + .84, pok) + rozrost * .18;
      const gx = x * szer + (los[1] - .5) * z * z * .19, gy = y * szer + (los[2] - .5) * z * z * .19, l = Math.max(1, 2 * Math.hypot(gx, gy));
      poz[3 * i] = gx / l; poz[3 * i + 1] = gy / l; poz[3 * i + 2] = z + z * (1 - z) * (wzrost + rozrost * .32);
      kol.set([lisc, k[4 * i + 1], k[4 * i + 2] * .65 + los[0] * .35, fr(k[4 * i + 3] + los[2])], 4 * i);
    }
    modele[`Drzewo-${blisko ? 'B' : 'D'}-${w}`] = { ...zGeometrii(g), kol: B.dodaj(kol) };
  }
  // Domy TN2: 175 modeli pełnych (1728 trójkątów z dopełnieniem) i dalekich (32), z normalną z zapisu i adresem w atlasie.
  return wczytajModele().then(({ dane: tn, atlas }) => {
    const ileModeli = POCZATKI[1] / (TROJKATY[0] * 3);
    for (const [lod, znak] of [[2, ''], [1, '-S']]) for (let m = 0; m < ileModeli; m++) {
      const n = TROJKATY[lod] * 3, od = POCZATKI[lod] + n * m, poz = [], nor = [], uv = [];
      for (let t = 0; t < n; t += 3) {
        const a = 4 * (od + t);
        if (tn[a + 3] === 0) continue;                                          // dopełnienie
        for (let i = 0; i < 3; i++) {
          const j = a + 4 * i, q = Math.abs(tn[j + 3]) - 1, os = Math.floor(q / BOK_ATLASU ** 2), e = [0, 0, 0];
          e[os] = Math.sign(tn[j + 3]);
          poz.push(tn[j], tn[j + 1], tn[j + 2]); nor.push(...e);
          uv.push(fr(q / BOK_ATLASU) + .5 / BOK_ATLASU, fr(Math.floor(q / BOK_ATLASU) / BOK_ATLASU) + .5 / BOK_ATLASU);
        }
      }
      modele[`TN2${znak}-${String(m).padStart(3, '0')}`] = { poz: B.dodaj(Float32Array.from(poz)), nor: B.dodaj(Float32Array.from(nor)), uv: B.dodaj(Float32Array.from(uv)),
        idx: B.dodaj(Uint32Array.from({ length: poz.length / 3 }, (_, i) => i)) };
    }
    B.zapisz(resolve(kat, 'modele.bin'));
    png(resolve(kat, 'atlas-domow.png'), atlas.image.data, BOK_ATLASU, BOK_ATLASU, 4);
    const biura = mapaBiurTN().image, blacha = blachaTN().image, m = dane.mapa.image;
    png(resolve(kat, 'biura.png'), biura.data, biura.width, biura.height, 4);
    png(resolve(kat, 'blacha.png'), blacha.data, blacha.width, blacha.height, blacha.data.length / blacha.width / blacha.height);
    png(resolve(kat, 'mapa-miasta.png'), m.data, m.width, m.height, 4);
    zapisz(plik, JSON.stringify({ modele, plan: PLAN_TN, barwy: BARWY_STOCZNI }));
    console.log('wspolne:', Object.keys(modele).length, 'modeli,', (B.n / 1e6).toFixed(1), 'MB');
  });
}

// ── Zbiór instancji ─────────────────────────────────────────────────────────────────────────────────────────────────
const RANGA = (n) => /^Hala-LOD/.test(n) ? 3 : /-LOD$/.test(n) ? 2 : /^Pylon-M/.test(n) ? 1 : 0;
const PRZESLA = /^(Brama|PasDna|Pylon|Pasaz|Pochylnia|Chlodnia|Portal|Odprawa|Przelot|Hala|Zatoka|Kil|Warsztat|Zasilanie)(-|$)/;
const DOMY = /^(TN2-\d|Daleka zabudowa)(-P)?$/;
const DROGI = new Set(['Ulice', 'Estakady', 'Świetliki']);
const BLISKIE = /^(Gaj-\d|Latarnie|Zieleńce|Sygnal)$/;
const POMIN = /^(Podszyt|Odbicia|ruch:LED|Skorupa)/;

function zbierz(M) {
  const a0 = o.kat - M.s0 / o.r, ca = Math.cos(a0), sa = Math.sin(a0);
  const px = o.r * ca, py = o.r * sa;                                          // punkt zaczepienia względem środka ringu
  // wektor sceny → układ miejsca: X = (sin a, −cos a), Y = (cos a, sin a)
  const lx = (x, y) => x * sa - y * ca, ly = (x, y) => x * ca + y * sa;
  const oko = (s, bok, z) => punktOrbity21(srodek, o, s, bok, z);
  const listy = new Map(), widziane = new Map();                                // nazwa modelu → { rekordy }, klucz → rekord
  const drogi = new Map();
  // Zapas obowiązuje tylko po stronie danych dalekich. Za krawędzią miasta (`krawedz`) nie zostaje nic, czego środek
  // leży poza nią (przęsła stoją środkiem w połowie swojej długości, brama w przerwie więc znika), a to, co krawędź
  // przecina, usuwa albo przycina `baza.py`, bo tam znane są obrysy modeli.
  const poprawna = (x, zapas = 0, zKrawedzia = 0) => M.puste ? false : x >= M.daleko[0] - (M.krawedz === 'od' ? zKrawedzia : zapas) && x <= M.daleko[1] + (M.krawedz === 'do' ? zKrawedzia : zapas);
  function rekord(nazwa, klucz, ranga, tab) {
    const jest = widziane.get(klucz);
    if (jest && jest.ranga <= ranga) return;
    widziane.set(klucz, { nazwa, ranga, tab });
  }
  function przenies(m, bliskoOka, tylkoZywe, cel) {
    const nazwa = m.name.replace('RingStocznia:21:', '');
    if (POMIN.test(nazwa)) return;
    const n = m.geometry.instanceCount;
    if (!n || n === Infinity) return;
    const X0 = m.position.x - uklad.droga.pula.cx - px, Y0 = m.position.y - uklad.droga.pula.cy - py;
    const A = m.geometry.attributes, zywe = /^(ruch:|Auta|Kolej|Taksowka|Kurier|Omnibus)/.test(nazwa);
    if (zywe !== !!tylkoZywe) return;
    if (A.osadzenie) {                                                          // przęsła, bramy, statki: (x, y, z, kąt)
      const p = A.osadzenie.array, adr = m.userData.adresyTN;
      for (let i = 0; i < n; i++) {
        const x = lx(p[4 * i] + X0, p[4 * i + 1] + Y0), y = ly(p[4 * i] + X0, p[4 * i + 1] + Y0), kat = p[4 * i + 3] - (a0 - Math.PI / 2);
        if (!poprawna(x, 3000)) continue;
        const r = Float32Array.of(x, y, p[4 * i + 2], 0, Math.cos(kat), Math.sin(kat), 0, 1, 0, 0, 1, 1, 0, 0, 1, 0);
        if (zywe) { cel.push([nazwa.replace(/-[12]$/, (z) => z), r]); continue; }
        rekord(nazwa, `p${adr[i]}|${/^PasDna/.test(nazwa) ? 'd' : nazwa.split('-')[0] === 'Pylon' ? 'd' : ''}`, RANGA(nazwa), r);
      }
      return;
    }
    if (A.drogaA) {                                                             // drogi: cztery wektory na odcinek
      const t = A.drogaA.data.array, adr = m.userData.adresyMiasta;
      for (let i = 0; i < n; i++) {
        const klucz = nazwa + adr[i];
        if (drogi.has(klucz)) continue;
        const r = Float32Array.from(t.subarray(16 * i, 16 * i + 16));
        for (const k of [0, 4]) { const x = r[k] + X0, y = r[k + 1] + Y0; r[k] = lx(x, y); r[k + 1] = ly(x, y); }
        for (const k of [8, 12]) { const x = r[k], y = r[k + 1]; r[k] = lx(x, y); r[k + 1] = ly(x, y); }
        if (!poprawna((r[0] + r[4]) / 2, 0, Math.abs(r[0] - r[4]) / 2 + r[3])) continue;   // odcinek przez krawędź: przycina go baza
        drogi.set(klucz, { nazwa, r });
      }
      return;
    }
    if (!A.miejsceTN) return;
    const t = A.miejsceTN.data.array, krok = A.miejsceTN.data.stride, adr = m.userData.adresyMiasta;
    if (!adr && !zywe) return;                                                  // przechodnie: za mali na kadry bazy
    const bliskie = BLISKIE.test(nazwa);
    for (let i = 0; i < n; i++) {
      const j = i * krok, wx = t[j] + X0, wy = t[j + 1] + Y0, x = lx(wx, wy), y = ly(wx, wy);
      if (!poprawna(x)) continue;
      const r = new Float32Array(16);
      r[0] = x; r[1] = y; r[2] = t[j + 2]; r[3] = t[j + 3];
      r[4] = lx(t[j + 4], t[j + 5]); r[5] = ly(t[j + 4], t[j + 5]); r[6] = t[j + 6]; r[7] = t[j + 7];
      r[8] = lx(t[j + 8], t[j + 9]); r[9] = ly(t[j + 8], t[j + 9]); r[10] = t[j + 10]; r[11] = t[j + 11];
      if (krok === 16) r.set(t.subarray(j + 12, j + 16), 12); else r[14] = 1;
      if (zywe) { cel.push([nazwa, r]); continue; }
      if (bliskie) {
        if (!bliskoOka) continue;
        rekord(nazwa.startsWith('Gaj') ? 'Drzewa' : nazwa, `${nazwa[0]}${Math.round(x * 4)},${Math.round(y * 4)},${Math.round(r[2] * 4)}`, 0, r);
        continue;
      }
      if (DOMY.test(nazwa)) {
        // Dowolna postać domu (także bryła) → pełny rekord z planu: model, wysokość, wariant i ziarno jak w `modelTN`.
        const { k, i: dz, dach } = rozbij(adr[i]), q = dz * 8, typ = d[q + 3];
        if (dz >= LICZBA_DOMOW) throw new Error('Zły numer domu ' + adr[i]);
        r[12] = d[q] / PLAN_TN.L; r[13] = d[q + 1] / PLAN_TN.W; r[14] = Math.cos(d[q + 2]); r[15] = Math.sin(d[q + 2]);
        if (typ >= 280) {                                                       // dominanta w postaci bryły → model pierzei
          r[3] = 0; r[7] = Math.min(1.05, d[q + 4] / 95); r[11] = Math.min(1.32, d[q + 5] / 59);
          rekord('Pierzeja-' + (typ - 280), 'm' + adr[i], 5, r);
        } else {
          r[3] = typ; r[7] = d[q + 6]; r[11] = d[q + 7] + (Math.imul(adr[i], 1319) & 1023) / 1024;
          rekord('TN2-' + String(typ).padStart(3, '0'), 'm' + adr[i], 0, r);
        }
        void k; void dach;
        continue;
      }
      if (r[3] === Math.fround(.004)) r[3] = 0;
      rekord(nazwa.replace(/-LOD$/, ''), 'm' + adr[i] + '|' + nazwa.replace(/-LOD$/, ''), RANGA(nazwa), r);
    }
  }
  const cam = (p, przod = null) => ({ position: { x: p.x, y: p.y, z: p.z }, fov: 50, aspect: 16 / 9, viewH: 1080, przod });
  const poKadrze = (bliskoOka, cel) => { for (const m of P.siatki) przenies(m, bliskoOka, !!cel, cel); };
  if (M.puste) return { listy, drogi, zywe: {}, lx, ly, px, py, a0 };
  // Dwa dodatkowe oczy lecą co jedno przęsło: szkło oranżerii gra pokazuje tylko do 2070 m od oka, a pawilony na skraju
  // dachu (bok od −20,5 do −21 km) wypadały z zasięgu oka znad środka tarasu.
  const OCZY = [[-3400, 900], [-9500, 3200], [-15500, 1500], [-14500, 10800]], OCZY_GESTE = [[-1900, 400], [-19500, 9500]];
  let klatek = 0;
  for (let n = 0, s = M.s0 + M.od; s <= M.s0 + M.do + o.krok; s = M.s0 + M.od + ++n * o.krok) {
    uklad.droga.pula.luk = Math.round(s / o.krok) * o.krok;
    for (const [bok, z] of n % 2 ? OCZY_GESTE : [...OCZY, ...OCZY_GESTE]) {
      const p = oko(s, bok, z);
      P.pozycja(p.x, p.y, p.z, 40, true, cam(p));
      poKadrze(false, null); klatek++;
    }
  }
  // Rzeczy bliskie i żywe przy oku każdego widoku (drzewa do ~3 km od oka, więc kilka punktów wokół).
  const zywe = {};
  for (const [w, [x, y, z]] of Object.entries(M.widoki)) {
    for (const dx of [-1500, 1500, 4500, 7500]) for (const [bok, zz] of [[-2600, 400], [-6500, 800], [-10500, 2600]]) {
      const s = M.s0 + x + dx;
      if (s < M.s0 + M.od || s > M.s0 + M.do) continue;
      uklad.droga.pula.luk = s;
      const p = oko(s, bok, zz);
      P.pozycja(p.x, p.y, p.z, 40, true, cam(p));
      poKadrze(true, null);
    }
    const s = M.s0 + Math.min(M.do, Math.max(M.od, x + 2500));
    uklad.droga.pula.luk = s;
    const p = oko(s, y, Math.max(z, 200));
    P.pozycja(p.x, p.y, p.z, 40, true, cam(p));
    zywe[w] = []; poKadrze(false, zywe[w]);
  }
  for (const { nazwa, tab } of widziane.values()) {
    if (!listy.has(nazwa)) listy.set(nazwa, []);
    listy.get(nazwa).push(tab);
  }
  console.log(`  ${klatek} kadrów, ${widziane.size} instancji, ${drogi.size} odcinków dróg`);
  return { listy, drogi, zywe, lx, ly, px, py, a0 };
}

// Drogi jako gotowe trójkąty (wzór wierzchołka z `transport21.js: materialJezdni`).
function siatkaDrog(drogi) {
  const wynik = {};
  for (const rodzaj of DROGI) {
    const lista = [...drogi.values()].filter((r) => r.nazwa === rodzaj);
    if (!lista.length) continue;
    const g = siatka.get(rodzaj).geometry, gp = g.attributes.position.array, zakres = rodzaj === 'Ulice' ? 6 : g.index.count;
    const gi = Array.from(g.index.array.slice(0, zakres)), nv = rodzaj === 'Ulice' ? 4 : gp.length / 3;
    const poz = [], at = [], pr = [], idx = [];
    for (const { r } of lista) {
      const A = r.subarray(0, 3), B = r.subarray(4, 7), La = r.subarray(8, 11), Lb = r.subarray(12, 15), w = r[3], kod = r[7];
      const e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = [La[0] + Lb[0], La[1] + Lb[1], La[2] + Lb[2]];
      const N = [e[1] * l[2] - e[2] * l[1], e[2] * l[0] - e[0] * l[2], e[0] * l[1] - e[1] * l[0]], nl = 1 / Math.hypot(...N);
      const dL = Math.hypot(...e), typ = kod % 16, maSlup = kod % 32 >= 15, od = poz.length / 3;
      const k1 = kod % 64 >= 32, k2 = kod % 128 >= 64;
      const wys = [r[11], r[15]];
      for (let i = 0; i < nv; i++) {
        const x = gp[3 * i], y = gp[3 * i + 1], z = gp[3 * i + 2];
        let q = [0, 1, 2].map((k) => A[k] + (B[k] - A[k]) * x + (La[k] + (Lb[k] - La[k]) * x) * y), h = z;
        if (z < -3) {
          const W = wys[0] + (wys[1] - wys[0]) * x;
          h = z >= -4.5 ? -1.85 : z >= -5.5 ? -W - 3 : -(W * .21 + 3.43);
          if (!maSlup) { q = [A[0], A[1], A[2]]; h = 0; }
        }
        if (typ > 2) h = Math.min(h, 0);
        poz.push(q[0] + N[0] * nl * h, q[1] + N[1] * nl * h, q[2] + N[2] * nl * h);
        at.push(y, w, typ, z);
        pr.push(x * dL, Math.min(k1 ? x * dL : 1000, k2 ? dL - x * dL : 1000));
      }
      for (let i = 0; i < gi.length; i += 3) {
        const a = gi[i], b = gi[i + 1], c = gi[i + 2];
        if (!maSlup && gp[3 * a + 2] < -3) continue;
        idx.push(od + a, od + b, od + c);
      }
    }
    wynik[rodzaj] = { poz: Float32Array.from(poz), droga: Float32Array.from(at), metry: Float32Array.from(pr), idx: Uint32Array.from(idx), odcinkow: lista.length };
  }
  return wynik;
}

// Nawierzchnia tarasu z gry: ta sama siatka z wierszami gęstymi przy oku. Oko w środku ważnego odcinka.
function nawierzchnia(M, z) {
  const s = M.s0 + (M.oko ?? Math.max(M.od, Math.min(M.do, 0)));
  uklad.droga.pula.luk = s;
  const p = punktOrbity21(srodek, o, s, -8000, 4000);
  P.pozycja(p.x, p.y, p.z, 40, true, { position: { x: p.x, y: p.y, z: p.z }, fov: 50, aspect: 16 / 9, viewH: 1080 });
  const m = siatka.get('Skorupa miasta'), g = m.geometry, n = g.drawRange.count, idx = g.index.array, nr = new Map();
  const poz = [], ul = [], wyn = [];
  const pa = g.attributes.position.array, ua = g.attributes.ulice.array;
  const X0 = m.position.x - uklad.droga.pula.cx - z.px, Y0 = m.position.y - uklad.droga.pula.cy - z.py;
  const kraniec = (M.daleko[1] - M.daleko[0]);
  for (let i = 0; i < n; i += 3) {
    let gdzie = [0, 1, 2].map((k) => { const v = idx[i + k]; return z.lx(pa[3 * v] + X0, pa[3 * v + 1] + Y0); });
    if (Math.max(...gdzie) < M.daleko[0] - 500 || Math.min(...gdzie) > M.daleko[1] + 500 || Math.abs(gdzie[0]) > kraniec + 1e4) continue;
    if (Math.abs(z.ly(pa[3 * idx[i]] + X0, pa[3 * idx[i] + 1] + Y0)) > 2e6) continue;
    for (let k = 0; k < 3; k++) {
      const v = idx[i + k];
      if (!nr.has(v)) {
        nr.set(v, poz.length / 3);
        const x = pa[3 * v] + X0, y = pa[3 * v + 1] + Y0;
        poz.push(z.lx(x, y), z.ly(x, y), pa[3 * v + 2]);
        ul.push(ua[4 * v], ua[4 * v + 1], ua[4 * v + 2], ua[4 * v + 3]);
      }
      wyn.push(nr.get(v));
    }
  }
  return { poz: Float32Array.from(poz), ulice: Float32Array.from(ul), idx: Uint32Array.from(wyn) };
}

// Kadłub: profil z `korpusOrbity21` wyciągnięty po łuku; wiersze co pół przęsła (gra: co 946 m), dokładnie od krawędzi.
function kadlub(M) {
  const profil = uklad.droga.korpus.profil, od = M.daleko[0], doS = M.krawedz === 'do' ? M.daleko[1] : KONIEC_KADLUBA, wiersze = [];
  for (let s = od; s < doS;) { wiersze.push(s); const dal = Math.min(Math.abs(s), Math.abs(s - M.od), Math.abs(s - M.do)); s += s > M.od - 9000 && s < M.do + 9000 ? 473 : dal < 90000 ? 946 : 3784; }
  wiersze.push(doS);
  const poz = [], kol = [], idx = [];
  const pkt = (s, bok, z) => { const f = s / o.r; return [(o.r + bok) * Math.sin(f), (o.r + bok) * Math.cos(f) - o.r, z]; };
  for (let i = 0; i + 1 < wiersze.length; i++) for (let j = 0; j < profil.length; j++) {
    const a = profil[j], b = profil[(j + 1) % profil.length], v = poz.length / 3, [rgb, e] = BARWY_STOCZNI[a[2]];
    poz.push(...pkt(wiersze[i], a[0], a[1]), ...pkt(wiersze[i + 1], a[0], a[1]), ...pkt(wiersze[i + 1], b[0], b[1]), ...pkt(wiersze[i], b[0], b[1]));
    for (let k = 0; k < 4; k++) kol.push(...rgb, e);
    idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  return { poz: Float32Array.from(poz), kol: Float32Array.from(kol), idx: Uint32Array.from(idx), profil: profil.map((p) => [p[0], p[1], p[2]]) };
}

function slonce(s) {
  const p = punktOrbity21(srodek, o, s), dx = mapa.SUN.x - p.x, dy = -mapa.SUN.y - p.y, a = o.kat - s / o.r;
  const naLokalne = ([x, y, z]) => { const v = [x * Math.sin(a) - y * Math.cos(a), x * Math.cos(a) + y * Math.sin(a), z], l = Math.hypot(...v); return v.map((q) => q / l); };
  const odl = Math.hypot(dx, dy);
  return { swiatlo: naLokalne(przesuniecieSwiatla(dx, dy)), tarcza: naLokalne([dx, dy, 0]), odleglosc: odl, promien: mapa.SUN.r, promienKatowy: Math.asin(mapa.SUN.r / odl) };
}

// ── Przebieg ────────────────────────────────────────────────────────────────────────────────────────────────────────
await eksportWspolne();
const wybrane = arg('miejsce') ? [arg('miejsce')] : Object.keys(MIEJSCA);
for (const nazwa of wybrane) {
  const M = MIEJSCA[nazwa], kat = resolve(CEL, 'miejsca', nazwa), t0 = Date.now();
  if (!M) throw new Error('Nieznane miejsce ' + nazwa + '; są: ' + Object.keys(MIEJSCA).join(', '));
  const wzor = statSync(fileURLToPath(import.meta.url)).mtimeMs;
  if (!process.argv.includes('--od-nowa') && existsSync(resolve(kat, 'opis.json')) && statSync(resolve(kat, 'opis.json')).mtimeMs > wzor) { console.log(nazwa + ': aktualne'); continue; }
  console.log(nazwa + ': zbieram…');
  const B = new Bufor(), opis = { miejsce: nazwa, km: M.s0 / 1000, s0: M.s0, promien: o.r, promienPlanety: mapaPromien(), krok: o.krok, okres: u.okres,
    od: M.od ?? 0, do: M.do ?? 0, daleko: M.daleko ?? null, krawedz: M.krawedz ?? null, slonce: slonce(M.s0), partie: {}, zywe: {}, siatki: {}, przekroje: [] };
  if (M.skorupa) {
    const k = kadlub(M); opis.siatki['Kadlub'] = { poz: B.dodaj(k.poz), kol: B.dodaj(k.kol), idx: B.dodaj(k.idx) }; opis.profilKadluba = k.profil;
  } else if (!M.puste) {
    const z = zbierz(M);
    for (const [n, lista] of [...z.listy].sort((a, b) => a[0] < b[0] ? -1 : 1)) {
      const t = new Float32Array(16 * lista.length);
      lista.forEach((r, i) => t.set(r, 16 * i));
      opis.partie[n] = { n: lista.length, ...B.dodaj(t) };
    }
    for (const [w, lista] of Object.entries(z.zywe)) {
      const g = {}; opis.zywe[w] = {};
      for (const [n, r] of lista) (g[n] ??= []).push(r);
      for (const [n, l] of Object.entries(g)) { const t = new Float32Array(16 * l.length); l.forEach((r, i) => t.set(r, 16 * i)); opis.zywe[w][n] = { n: l.length, ...B.dodaj(t) }; }
    }
    const drogi = siatkaDrog(z.drogi);
    for (const [n, s] of Object.entries(drogi)) opis.siatki[n] = { odcinkow: s.odcinkow, poz: B.dodaj(s.poz), droga: B.dodaj(s.droga), metry: B.dodaj(s.metry), idx: B.dodaj(s.idx) };
    const w = nawierzchnia(M, z);
    opis.siatki['Nawierzchnia'] = { poz: B.dodaj(w.poz), ulice: B.dodaj(w.ulice), idx: B.dodaj(w.idx) };
    const k = kadlub(M);
    opis.siatki['Kadlub'] = { poz: B.dodaj(k.poz), kol: B.dodaj(k.kol), idx: B.dodaj(k.idx) };
    opis.profilKadluba = k.profil;
    for (let s = M.od; s <= M.do + 1; s += 1000) { const e = krawedzTarasu21(u, M.s0 + s, {}); opis.przekroje.push({ x: s, zgiecie: zgiecie21(u, M.s0 + s), dach: e.dach, przod: e.przod }); }
  }
  B.zapisz(resolve(kat, 'dane.bin'));
  zapisz(resolve(kat, 'opis.json'), JSON.stringify(opis));
  const suma = Object.values(opis.partie).reduce((s, p) => s + p.n, 0);
  console.log(`${nazwa}: ${suma} instancji w ${Object.keys(opis.partie).length} partiach, ${(B.n / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log('  ' + Object.entries(opis.partie).filter(([n]) => !n.startsWith('TN2')).map(([n, p]) => n + ' ' + p.n).join(', '));
}
function mapaPromien() { return describePlanet({ type: 'terran', seed: 21 }).rKm * 1000; }
