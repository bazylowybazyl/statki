// Lot Bellatorem nad miastem — PRÓBA „OKRĘT NA WOKSELACH” (panel „Cel”: brak / stoi / leci, liczba celów; `?cel=`,
// `?cele=`): drugi Bellator jako cel nad miastem, zbudowany tą samą drogą co budynek — szablon wokseli z siatki GLB
// (`szablonOkretu.js`), obraz z kawałków siatki w ramach węzłów (`kawalkiOkretu.js`), śpi jako zwykły model LOD0 do
// pierwszego trafienia (albo do styku z kadłubem gracza), potem węzły w puli solvera miasta (`zniszczenia.js`).
//
//  - RAMA: kotwice szablonu (kil i wręgi) jadą z pozą celu (flaga solvera `ramy`, kernel kRama w każdym podkroku), reszta
//    kadłuba wisi na nich wiązaniami; węzły połączone z ramą nie ważą (antygrawitacja), odcięte spadają (grupa „dysk”
//    wypieku — etykieta od ramy). Cel nieruchomy to rama z prędkością 0.
//  - LOT („leci”): tor wyścigowy — prosta `lot.prosta` s z prędkością `lot.v`, zakręt 180° z obrotem `lot.om`; poza
//    ramy co krok fizyki 60 Hz (zakręt w prawo — tor odchodzi od miejsca startu gracza), śpiący model jedzie tą samą pozą (interpolacja obrazu).
//  - TRAFIENIE: krater w punkcie i w głąb wzdłuż lotu (jak budynek, `zniszczenia.trafienie`), pula ODCINKA kadłuba (5
//    wzdłuż osi) maleje o obrażenia broni; odcinek na zerze PRZEŁAMUJE okręt: rząd kraterów przez kadłub w płaszczyźnie
//    środka odcinka (pęka kil), kotwice wszystkich części puszczają (`solver.puscCzesc`, etykieta oderwania od razu),
//    część przed przełamaniem przechyla się dziobem w dół, za nim — rufą; lecą z prędkością okrętu i spadają.
//  - TARAN: kadłub gracza (`statekZ`) pcha węzły celu; pęd oddany węzłom (odczyt kadłuba w `zniszczenia.js`) przechodzi
//    też na ramę celu (masa `masa` mas węzła, moment wokół środka celu) — obie strony czują zderzenie; cel „stoi” wraca
//    potem do spoczynku (`powrot` s), „leci” — do toru.
// Moduł demo: bez DOM; wołany z `zniszczenia.js` (hak `cele`).
import * as THREE from 'three/webgpu';
import { parseShipGlb, SHIP_GLB_PALETTES, shipGlbUrl } from '../../src/3d/ships3d/ships/shipGlb.js';
import { BITY_RAMY } from '../../src/3d/woksele/solver.js';
import { szablonOkretu, promienKadluba, METAL_OKRETU, skorPunktow, plytyModelu } from './szablonOkretu.js';
import { utworzPlytyOkretu } from './plytyOkretu.js';
import { utworzKawalkiOkretu, geometriaKadluba } from './kawalkiOkretu.js';

export const CELE = Object.freeze({
  plik: 'pancernik-tn',
  odleglosc: 1500,            // środek pierwszego celu przed dziobem gracza [j.]
  rozstaw: Object.freeze({ wzdluz: 900, wpoprzek: 650 }),
  // materiał kadłuba ponad materiał puli miasta (te same K i podkroki): poszycie mocniejsze niż fasada budynku
  // `eMin` — podłoga wytrzymałości (budynek bierze wytrzymałość ze statyki pod g, kadłub bez obciążenia projektowego ma
  // samą podłogę: przy domyślnej 0,0007–0,002 pękał w zakręcie 30°/s — przyspieszenie dośrodkowe ~314 j/s²)
  klasy: Object.freeze({
    fasada: Object.freeze({ SF: 6, eMin: 0.01, kontaktSzok: 0.08 }),
    strop: Object.freeze({ SF: 5, eMin: 0.01, kontaktSzok: 0.08 }),
    rdzen: Object.freeze({ SF: 6, eMin: 0.01, kontaktSzok: 0.08 }),
  }),
  pulaOdcinka: 300,           // obrażenia na odcinek (Tempest 1 — bateria 10 wież ~20 trafień/s, Yamato 24 — `strzelanie.js`): ~15 s ognia Tempestów w jeden odcinek
  przelamanie: Object.freeze({ r: 34, krok: 46, om: 0.22, przechyl: 0.06 }),
  // tor: prędkość, obrót w zakręcie, prosta [s]; `alfa` [rad/s²] — narastanie obrotu (okręt nie wchodzi w zakręt skokiem: skok
  // 0 → 30°/s daje kotwicom na końcach kadłuba skok prędkości ~160 j/s, ponad próg szoku materiału)
  lot: Object.freeze({ v: 600, om: 30 * Math.PI / 180, prosta: 3, alfa: 0.5 }),
  // trafienie w metal (obraz „płyty”): pchnięcie krateru × J, zasięg pchnięcia × rP — wgniecenie zamiast dziury (metal
  // przenosi więcej niż beton, a krater zabija tylko rdzeń r · rdzen)
  metalTrafienie: Object.freeze({ J: 10, rP: 2, rdzen: 0.85, r: 1.2 }),
  masa: 2000,                 // masa ramy celu w masach węzła (jak kadłub gracza `ZNISZCZENIA.masaKadluba` — ta sama klasa)
  powrot: 3,                  // [s] po taranie: prędkość ramy wraca do zadanej
  zapasPobudki: 60,           // [j.] pudło celu przy teście kadłuba gracza (pobudka przed stykiem)
});

const _v = new THREE.Vector3();

/**
 * o: { renderer, scena, solver, obraz, dx, material (nakładka puli miasta — `ZNISZCZENIA.material`), tryb ('stoi' |
 * 'leci'), ile, start ({ x, y, z, kurs } — okręt gracza), zajmijWezly(n) → od | −1, zwolnijWezly(od, n), zajmijSlot() →
 * { slot, oi, oj, og }, zwolnijSlot(slot), odswiezZakres(), uwaga }. Wynik: API celów (opis przy return).
 */
export async function utworzCeleOkretow(o) {
  const { renderer, scena, solver, obraz, dx } = o;
  const C = CELE;
  const uwaga = o.uwaga || ((t) => console.warn(t));
  if (!solver.ramy) throw new Error('cele okrętów: solver bez flagi ramy');
  const ile = Math.max(1, Math.min(solver.ramy.n, o.ile | 0 || 1));
  const tryb = o.tryb === 'leci' ? 'leci' : 'stoi';

  // — model i szablon (wątek strony: ~0,3–0,6 s pod kurtyną)
  const t0 = performance.now();
  const r = await fetch(shipGlbUrl(C.plik, 0));
  if (!r.ok) throw new Error(`${C.plik}: HTTP ${r.status}`);
  let d = parseShipGlb(await r.arrayBuffer());
  if (d && typeof d.then === 'function') d = await d;
  // OBRAZ (`o.widokCelu`): 'plyty' (domyślnie, iteracja 2 — metal, płyty skórowane do niewidocznej kratownicy, szkielet) albo
  // 'kawalki' (iteracja 1 — siatka pocięta na kawałki węzłów, materiał miasta, kostki przełomu)
  const PLYTY = o.widokCelu !== 'kawalki';
  const nak = { ...(o.material ?? {}), klasy: { ...(o.material?.klasy ?? {}), ...C.klasy, ...(PLYTY ? { dysk: METAL_OKRETU } : {}) } };
  const sz = szablonOkretu({ pozycje: d.position, indeksy: d.index, normalne: PLYTY ? null : d.normal, uv: d.uv, mat: d.mat, shade: d.shade, dx, g: 400, nakladka: nak, metal: PLYTY });
  const tSzablonu = performance.now() - t0;
  if (sz.sieroty) uwaga(`cele okrętów: ${sz.sieroty} węzłów bez drogi do ramy (odpadły)`);
  const w = sz.w, n = w.n;
  const hx = Math.max(-sz.gx0, sz.gx0 + sz.nx * dx), hy = Math.max(-sz.gy0, sz.gy0 + sz.ny * dx);
  const zLo = sz.z0, zHi = sz.z0 + sz.nz * dx;
  const promienCelu = Math.hypot(hx, hy);

  // widok obudzonych: płyty (+ szkielet) albo kawałki — wspólne API
  let wid;
  const tSk0 = performance.now();
  if (PLYTY) {
    const skor = skorPunktow(sz, d.position);
    const pl = plytyModelu(sz, d, skor);
    let szkielet = null, skorSzk = null;
    try {
      const rs = await fetch(`/assets/ships3d/${C.plik}_szkielet.json`);
      if (rs.ok) { szkielet = await rs.json(); skorSzk = skorPunktow(sz, Float32Array.from(szkielet.wezly.flat())); }
    } catch (e) { uwaga(`cele okrętów: szkielet — ${e.message}`); }
    const P = utworzPlytyOkretu({ solver, obraz, d, skor, plyty: pl, szkielet, skorSzk, paleta: SHIP_GLB_PALETTES.tn, cap: solver.ramy.n });
    for (const m of P.siatki) scena.add(m);
    wid = { tryby: (k) => P.tryby(renderer, k), material: P.material, dodaj: (c) => P.dodaj(c.id, c.od), usun: (c) => P.usun(c.id), rozgrzewka: () => P.rozgrzewka(), krok: (r_) => P.krok(r_), poza: (c) => P.poza(c.id, c), rozgrzejKernel: (r_) => P.rozgrzejKernel(r_), stats: () => P.stats(), trojkaty: P.stats().trojkatow };
  } else {
    const kaw = utworzKawalkiOkretu({ solver, obraz, siatka: sz.siatka, paleta: SHIP_GLB_PALETTES.tn, cap: Math.max(2, ile) });
    scena.add(kaw.mesh);
    wid = { material: kaw.material, dodaj: (c) => kaw.dodaj(c.od), usun: (c) => kaw.usun(c.od), rozgrzewka: () => kaw.rozgrzewka(), krok: () => {}, poza: () => {}, rozgrzejKernel: async () => {}, stats: () => kaw.stats(), trojkaty: sz.siatka?.nTroj ?? 0 };
  }
  const tSkory = performance.now() - tSk0;
  const geo = geometriaKadluba(THREE, d);

  // — cele: tor (leci) albo szyk (stoi) przed dziobem gracza (`ustawStart` — okręt gracza powstaje po zniszczeniach)
  const kol = Math.ceil(Math.sqrt(ile));
  const cele = [];
  for (let k = 0; k < ile; k++) {
    const mesh = new THREE.Mesh(geo, wid.material);
    mesh.name = `Bellator-cel ${k + 1} (śpi)`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.rotation.order = 'ZYX';
    scena.add(mesh);
    cele.push({
      id: k, mesh, stan: 'spi', od: -1, slot: -1, oi: 0, oj: 0, og: 0,
      x: 0, y: 0, z: 720, kurs: 0, vx: 0, vy: 0, om: 0,
      // obraz: poza poprzedniego kroku (interpolacja śpiącego modelu)
      p: { x: 0, y: 0, z: 0, kurs: 0 },
      // pęd z taranu ponad zadaną prędkością (gaśnie w `powrot` s)
      dvx: 0, dvy: 0, dom: 0,
      faza: 0, tFazy: 0, omR: 0, obrot: 0,
      hp: sz.czesci.map(() => C.pulaOdcinka), trafienia: 0, przelamany: false, tPobudki: 0, tPrzelamania: 0,
    });
  }
  /** Miejsca celów względem okrętu gracza st = { x, y, z, kurs } (tylko śpiące). */
  let ostatniStart = null;
  function ustawStart(st) {
    ostatniStart = { x: st.x, y: st.y, z: st.z, kurs: st.kurs };
    const fx = Math.cos(st.kurs), fy = Math.sin(st.kurs);          // przód gracza
    const px = -fy, py = fx;                                        // w lewo
    for (const c of cele) {
      if (c.stan !== 'spi') continue;
      const k = c.id, a = k % kol, b = Math.floor(k / kol);
      c.z = st.z; c.faza = 0; c.tFazy = 0; c.omR = 0; c.obrot = 0; c.dvx = 0; c.dvy = 0; c.dom = 0;
      if (tryb === 'stoi') {
        // szyk: kolumny w poprzek, rzędy wzdłuż; okręty burtą do gracza (kurs w poprzek jego lotu) — widać całą długość
        const ex = (a - (kol - 1) / 2) * C.rozstaw.wpoprzek * 1.4, ey = C.odleglosc + b * C.rozstaw.wzdluz;
        c.x = st.x + fx * ey + px * ex; c.y = st.y + fy * ey + py * ex; c.kurs = st.kurs + Math.PI / 2;
      } else {
        // tor wyścigowy przed graczem: prosta w jego lewo, zakręt w prawo (od gracza); kolejne cele w fazie toru i obok
        const ey = C.odleglosc + b * C.rozstaw.wzdluz;
        c.x = st.x + fx * ey - px * (C.lot.v * C.lot.prosta / 2) + px * a * C.rozstaw.wpoprzek * 0.5;
        c.y = st.y + fy * ey - py * (C.lot.v * C.lot.prosta / 2) + py * a * C.rozstaw.wpoprzek * 0.5;
        c.kurs = Math.atan2(py, px);
      }
      c.p.x = c.x; c.p.y = c.y; c.p.z = c.z; c.p.kurs = c.kurs;
      c.mesh.position.set(c.x, c.y, c.z);
      c.mesh.rotation.set(0, 0, c.kurs);
    }
  }
  ustawStart(o.start ?? { x: 0, y: 0, z: 720, kurs: Math.PI / 2 });

  // — rama: poza i prędkość zadana (tor) + pęd z taranu
  function zadana(c, dt) {
    if (tryb !== 'leci') { c.omR = 0; return 0; }
    // faza 0 — prosta, 1 — zakręt w prawo o 180° (tor odchodzi od gracza); obrót narasta i gaśnie z przyspieszeniem `alfa`
    // (koniec zakrętu: hamowanie obrotu zaczyna się na drodze kątowej ω² / 2α przed 180°)
    const A = C.lot.alfa, OM = C.lot.om;
    let cel = 0;
    if (c.faza === 1) cel = c.obrot < Math.PI - (c.omR * c.omR) / (2 * A) ? -OM : 0;
    const d = cel - c.omR;
    c.omR += Math.sign(d) * Math.min(Math.abs(d), A * dt);
    return c.omR;
  }
  function krokCelu(c, dt) {
    const omZ = zadana(c, dt);
    const v = tryb === 'leci' ? C.lot.v : 0;
    const k = Math.exp(-dt / C.powrot);
    c.dvx *= k; c.dvy *= k; c.dom *= k;
    c.vx = Math.cos(c.kurs) * v + c.dvx;
    c.vy = Math.sin(c.kurs) * v + c.dvy;
    c.om = omZ + c.dom;
    if (tryb === 'leci') {
      c.tFazy += dt;
      if (c.faza === 1) c.obrot += Math.abs(c.omR) * dt;
      if (c.faza === 0 && c.tFazy >= C.lot.prosta) { c.tFazy = 0; c.faza = 1; c.obrot = 0; }
      else if (c.faza === 1 && c.obrot > 1 && Math.abs(c.omR) < 1e-6) { c.tFazy = 0; c.faza = 0; }
    }
  }

  // — pobudka: węzły szablonu w pulę w pozie celu, prędkość ramy, numer ramy we flagach, dane obrazu
  const AO = obraz.atrybuty;
  const doWysylki = (a, start, count) => { if (count > 0) { a.addUpdateRange(start, count); a.needsUpdate = true; } };
  function wpiszRame(c, czynna = true) {
    solver.ramy.ustaw(c.id, { c: [c.x, c.y, c.z], kurs: c.kurs, v: [c.vx, c.vy, 0], om: c.om, poczatek: [sz.gx0, sz.gy0, sz.z0], oi: c.oi, oj: c.oj, czynna });
  }
  function obudz(c) {
    if (c.stan !== 'spi') return c.stan === 'zyje';
    const od = o.zajmijWezly(n);
    if (od < 0) { uwaga('cele okrętów: pula pełna'); return false; }
    const s = o.zajmijSlot();
    c.od = od; c.slot = s.slot; c.oi = s.oi; c.oj = s.oj; c.og = s.og;
    const tp = performance.now();
    solver.pula.dopisz(w, { od, x: c.x, y: c.y, kat: c.kurs, oi: s.oi, oj: s.oj, og: s.og });
    // poprawki po dopisaniu (te same zakresy idą na GPU z najbliższym przebiegiem): wysokość, prędkość ramy, numer ramy
    const wez = solver.atrybuty.wez.array, stan = solver.atrybuty.stan.array, CP = solver.pula.C;
    const cs = Math.cos(c.kurs), sn = Math.sin(c.kurs);
    const bity = (c.id + 1) << BITY_RAMY;
    for (let q = 0; q < n; q++) {
      const i = od + q, b = 12 * i;
      wez[b + 2] += c.z;
      const lx = w.pos[3 * q], ly = w.pos[3 * q + 1];
      const rx = cs * lx - sn * ly, ry = sn * lx + cs * ly;
      wez[b + 4] = c.vx - c.om * ry; wez[b + 5] = c.vy + c.om * rx; wez[b + 6] = 0;
      const st1 = 4 * (2 * CP + 2 * i) + 4;
      stan[st1 + 3] = (w.flagi[q] | bity) >>> 0;
    }
    // dane obrazu: pozycja w spoczynku w układzie modelu, bity ścian (brzeg bryły z kawałkiem siatki), rama = obrót kursu
    const dane = AO.dane.array, rama = AO.rama.array, maK = sz.siatka?.maKawalek;
    for (let q = 0; q < n; q++) {
      const i = od + q, d0 = 8 * i, r0 = 12 * i;
      dane[d0] = w.pos[3 * q]; dane[d0 + 1] = w.pos[3 * q + 1]; dane[d0 + 2] = w.pos[3 * q + 2]; dane[d0 + 3] = 0;
      // płyty: kostki węzłów okrętu niewidoczne (wszystkie ściany „zakryte”), bez gruzu z kostek (bity odłamków pełne)
      dane[d0 + 4] = PLYTY ? 127 : maK && maK[q] ? (sz.zewn[q] | 64) : 0; dane[d0 + 5] = 1; dane[d0 + 6] = 0; dane[d0 + 7] = (w.flagi[q] | bity) >>> 0;
      rama[r0] = cs; rama[r0 + 1] = sn; rama[r0 + 2] = 0; rama[r0 + 3] = 0;
      rama[r0 + 4] = -sn; rama[r0 + 5] = cs; rama[r0 + 6] = 0; rama[r0 + 7] = 0;
      rama[r0 + 8] = 0; rama[r0 + 9] = 0; rama[r0 + 10] = 1; rama[r0 + 11] = PLYTY ? 31 : 0;
    }
    doWysylki(AO.dane, 8 * od, 8 * n);
    doWysylki(AO.rama, 12 * od, 12 * n);
    wpiszRame(c, true);
    wid.dodaj(c);
    wid.poza(c);
    c.mesh.visible = false;
    c.stan = 'zyje';
    c.tPobudki = performance.now() - tp;
    stat.pobudki++;
    o.odswiezZakres();
    return true;
  }

  // — układ celu: świat ↔ okręt
  const doLok = (c, x, y, z, out) => {
    const cs = Math.cos(c.kurs), sn = Math.sin(c.kurs), ex = x - c.x, ey = y - c.y;
    out[0] = cs * ex + sn * ey; out[1] = -sn * ex + cs * ey; out[2] = z - c.z;
    return out;
  };
  const _l = [0, 0, 0], _o = [0, 0, 0], _d = [0, 0, 0];
  /** Cel, w którego pudle (z zapasem m) leży punkt świata — najbliższy; null. */
  function celPod(x, y, z, m = dx) {
    let best = null, bd = Infinity;
    for (const c of cele) {
      if (c.stan === 'wrak') continue;
      doLok(c, x, y, z, _l);
      if (Math.abs(_l[0]) > hx + m || Math.abs(_l[1]) > hy + m || _l[2] < zLo - m || _l[2] > zHi + m) continue;
      const dd = Math.abs(_l[0]) + Math.abs(_l[1]);
      if (dd < bd) { bd = dd; best = c; }
    }
    return best;
  }
  const odcinekPod = (lx) => {
    const i = Math.floor((lx - sz.gx0) / dx);
    for (let s = 0; s < sz.czesci.length; s++) if (i <= sz.czesci[s].i1) return s;
    return sz.czesci.length - 1;
  };

  /** Przełamanie w odcinku s: kratery przez przekrój na środku odcinka, kotwice puszczają, części przechylają się. */
  function przelam(c, s) {
    if (c.przelamany || c.stan !== 'zyje') return;
    c.przelamany = true;
    c.tPrzelamania = solver.fKlatka;
    const P = C.przelamanie;
    const cz = sz.czesci[s];
    const lxC = sz.gx0 + ((cz.i0 + cz.i1 + 1) / 2) * dx;
    const cs = Math.cos(c.kurs), sn = Math.sin(c.kurs);
    const lista = [];
    let f = 0;
    for (let ly = -hy; ly <= hy; ly += P.krok) {
      for (let lz = zLo + P.r * 0.5; lz <= zHi; lz += P.krok) {
        // tylko tam, gdzie jest bryła (kolumna w tej komórce)
        const i = Math.floor((lxC - sz.gx0) / dx), j = Math.floor((ly - sz.gy0) / dx);
        if (i < 0 || j < 0 || i >= sz.nx || j >= sz.ny) continue;
        const q = j * sz.nx + i;
        if (!sz.kt[q]) continue;
        const k = (lz - sz.z0) / dx;
        if (k < sz.kb[q] - 2 || k > sz.kt[q] + 1) continue;
        const x = c.x + cs * lxC - sn * ly, y = c.y + sn * lxC + cs * ly;
        lista.push({ f: Math.floor(f++ / 4), nos: -1, x, y, z: c.z + lz, r: P.r, rdzen: 0.7, rS: 1, J: 80, tau: 0.08, rP: 1.4 * P.r, dz: 0, usunStojace: true, rodz: 'duza' });
      }
    }
    solver.dodajKratery(lista);
    stat.krateryPrzelamania += lista.length;
    // kotwice puszczają: część przed przełamaniem (dziób) przechyla się dziobem w dół, za nim — rufą w dół (obrót wokół
    // osi poprzecznej okrętu przez punkt przełamania), trochę przechyłu
    const piv = [c.x + cs * lxC, c.y + sn * lxC, c.z];
    const oyx = -sn, oyy = cs;                                    // oś poprzeczna (lewa burta) w świecie
    const nastepnik = sz.czesci[s].start;
    const przod = { od: c.od + nastepnik, n: n - nastepnik }, tyl = { od: c.od, n: nastepnik };
    // odcinek przełamania należy do przodu (jego środek to płaszczyzna cięcia — kratery rozdzielą go na dwie strony)
    if (przod.n > 0) solver.puscCzesc(renderer, { od: przod.od, n: przod.n, piv, om: [oyx * P.om + cs * P.przechyl, oyy * P.om + sn * P.przechyl, 0] });
    if (tyl.n > 0) solver.puscCzesc(renderer, { od: tyl.od, n: tyl.n, piv, om: [-oyx * P.om - cs * P.przechyl, -oyy * P.om - sn * P.przechyl, 0] });
    wpiszRame(c, false);
    c.stan = 'wrak';
    stat.przelamania++;
  }

  const stat = { pobudki: 0, trafienia: 0, przelamania: 0, krateryPrzelamania: 0, taranStyki: 0, taranPed: 0 };

  /** Ten sam krater co budynek (`zniszczenia.trafienie`): punkt, przebicie wzdłuż lotu; pula odcinka. Wynik jak budynku albo null (nie cel). */
  function trafienie({ x, y, z, dir = [0, 0, -1], r = 14, J = 60, glebokosc = 0, obrazenia = 1, rodz = 'mala', rdzen = 0.5, rTunelu = 0.8, cofniecie = 0 }) {
    const c = celPod(x, y, z, dx) ?? celPod(x + dir[0] * dx, y + dir[1] * dx, z + dir[2] * dx, dx);
    if (!c) return null;
    let f = 0;
    if (c.stan === 'spi') { if (!obudz(c)) return null; f = 1; }
    stat.trafienia++;
    c.trafienia++;
    const lista = [];
    const krok = Math.max(0.8 * r * Math.max(0.5, rTunelu), 0.9 * dx);
    const ileK = glebokosc > 0 ? Math.max(1, Math.round(glebokosc / krok)) : 0;
    for (let k = 0; k <= ileK; k++) {
      const s = k ? k * krok : -cofniecie * r;
      const M = C.metalTrafienie, mJ = PLYTY ? M.J : 1, mP = PLYTY ? M.rP : 1, rr = PLYTY ? r * M.r : r;
      lista.push({ f: f + k, nos: -1, x: x + dir[0] * s, y: y + dir[1] * s, z: z + dir[2] * s, r: k ? rr * rTunelu : rr, rdzen: PLYTY ? Math.max(rdzen, M.rdzen) : rdzen, rS: 1, J: k ? 0 : J * mJ, tau: 0.08, rP: 1.4 * rr * mP, dz: 0, usunStojace: true, rodz: k ? 'taran' : rodz });
    }
    solver.dodajKratery(lista);
    // przebicie na wylot: pierwszy punkt wzdłuż lotu poza bryłą po wejściu w nią (w zasięgu przebicia)
    let wylot = null;
    if (glebokosc > 0) {
      let wB = false;
      for (let s = 2; s <= glebokosc + 2; s += 2.5) {
        doLok(c, x + dir[0] * s, y + dir[1] * s, z + dir[2] * s, _l);
        const wBryle = wewnatrz(_l);
        if (wBryle) wB = true;
        else if (wB) { wylot = [x + dir[0] * s, y + dir[1] * s, z + dir[2] * s]; break; }
      }
    }
    // pula odcinka: przy zerze przełamanie (cel w locie — po zderzeniu też)
    if (c.stan === 'zyje') {
      doLok(c, x, y, z, _l);
      const s = odcinekPod(_l[0]);
      c.hp[s] -= obrazenia;
      if (c.hp[s] <= 0) przelam(c, s);
    }
    return { budynek: true, wylot, r, cel: c.id, kraterow: lista.length };
  }
  const wewnatrz = (l) => {
    const i = Math.floor((l[0] - sz.gx0) / dx), j = Math.floor((l[1] - sz.gy0) / dx);
    if (i < 0 || j < 0 || i >= sz.nx || j >= sz.ny) return false;
    const q = j * sz.nx + i;
    if (!sz.kt[q]) return false;
    const k = (l[2] - sz.z0) / dx;
    return k >= sz.kb[q] && k < sz.kt[q];
  };

  /** Promień kursora w ŚPIĄCE cele (obudzone widzi zapytanie GPU solvera): { t, c } albo null. */
  function cel(O, D, tMax) {
    let t = tMax, best = null;
    for (const c of cele) {
      if (c.stan !== 'spi') continue;
      doLok(c, O.x, O.y, O.z, _o);
      const cs = Math.cos(c.kurs), sn = Math.sin(c.kurs);
      _d[0] = cs * D.x + sn * D.y; _d[1] = -sn * D.x + cs * D.y; _d[2] = D.z;
      const tc = promienKadluba(sz, _o, _d, t);
      if (tc < t) { t = tc; best = c; }
    }
    return best ? { t, c: best } : null;
  }

  // — taran: kadłub gracza (pudło z `zniszczenia.taranKrok`) przy celu — pobudka i kadłub czynny w solverze
  let wStyku = null;
  function kadlub(k) {
    wStyku = null;
    let akt = false;
    for (const c of cele) {
      if (c.stan === 'wrak' && solver.fKlatka - c.tPrzelamania > 600) continue;
      const ex = c.x - k.cx, ey = c.y - k.cy;
      const rk = Math.hypot(k.hx, k.hy) + promienCelu + C.zapasPobudki;
      if (ex * ex + ey * ey > rk * rk) continue;
      if (k.z1 < c.z + zLo - C.zapasPobudki || k.z0 > c.z + zHi + C.zapasPobudki) continue;
      if (c.stan === 'spi') obudz(c);
      akt = true;
      if (c.stan === 'zyje') wStyku = c;
    }
    return akt;
  }
  /** Pęd oddany węzłom w ostatnim odczycie kadłuba [masa węzła · j/s] i punkt kadłuba gracza → rama celu w styku. */
  function odczytPedu(px, py, styki, sx, sy) {
    const c = wStyku;
    if (!c || c.stan !== 'zyje' || !styki) return;
    stat.taranStyki += styki;
    stat.taranPed += Math.hypot(px, py);
    c.dvx += px / C.masa; c.dvy += py / C.masa;
    const I = C.masa * ((2 * hx) ** 2 + (2 * hy) ** 2) / 12;
    const L = (sx - c.x) * py - (sy - c.y) * px;
    c.dom += L / I;
  }

  /**
   * Pomiar kształtu celu k (narzędzia): odczyt pozycji węzłów z karty i porównanie ze sztywną ramą w tej chwili
   * (C + R · położenie w szablonie). Wynik [j.]: { zywe, martwe, przesuniecie (średnie — rama vs bryła: opóźnienie,
   * zwis), rms i max po odjęciu średniego (odkształcenie — „galareta”), odpadle (węzły dalej niż 3 dx od miejsca w ramie),
   * ped (średnia prędkość węzłów vs rama) }. Odczyt całego bufora węzłów (~12 MB) — tylko narzędzia.
   */
  async function ksztalt(k) {
    const c = cele[k];
    if (!c || c.od < 0) return null;
    const px = c.x, py = c.y, pz = c.z, kurs = c.kurs, vx = c.vx, vy = c.vy, om = c.om, od = c.od;
    const buf = await renderer.getArrayBufferAsync(solver.atrybuty.wez);
    const f = new Float32Array(buf);
    const cs = Math.cos(kurs), sn = Math.sin(kurs);
    let zywe = 0, martwe = 0, sx = 0, sy = 0, sz_ = 0, svx = 0, svy = 0;
    const dxs = new Float32Array(3 * n);
    const ok = new Uint8Array(n);
    for (let q = 0; q < n; q++) {
      const b = 12 * (od + q);
      if (!(f[b + 3] >= 0)) { martwe++; continue; }
      const lx = w.pos[3 * q], ly = w.pos[3 * q + 1], lz = w.pos[3 * q + 2];
      const rx = cs * lx - sn * ly, ry = sn * lx + cs * ly;
      const ex = f[b] - (px + rx), ey = f[b + 1] - (py + ry), ez = f[b + 2] - (pz + lz);
      dxs[3 * q] = ex; dxs[3 * q + 1] = ey; dxs[3 * q + 2] = ez; ok[q] = 1;
      zywe++; sx += ex; sy += ey; sz_ += ez;
      svx += f[b + 4] - (vx - om * ry); svy += f[b + 5] - (vy + om * rx);
    }
    if (!zywe) return { zywe, martwe };
    const mx = sx / zywe, my = sy / zywe, mz = sz_ / zywe;
    let s2 = 0, mxd = 0, odpadle = 0;
    for (let q = 0; q < n; q++) {
      if (!ok[q]) continue;
      const a = dxs[3 * q] - mx, b = dxs[3 * q + 1] - my, e = dxs[3 * q + 2] - mz;
      const d2 = a * a + b * b + e * e;
      s2 += d2; if (d2 > mxd) mxd = d2;
      if (Math.sqrt(dxs[3 * q] ** 2 + dxs[3 * q + 1] ** 2 + dxs[3 * q + 2] ** 2) > 3 * dx) odpadle++;
    }
    return { zywe, martwe, odpadle, przesuniecie: [+mx.toFixed(2), +my.toFixed(2), +mz.toFixed(2)], rms: +Math.sqrt(s2 / zywe).toFixed(3), max: +Math.sqrt(mxd).toFixed(2), ped: [+(svx / zywe).toFixed(2), +(svy / zywe).toFixed(2)], v: Math.round(Math.hypot(vx, vy)), omDeg: +(om * 180 / Math.PI).toFixed(1), stan: c.stan };
  }

  return {
    cele, szablon: sz, widok: wid, ksztalt,
    /** Narzędzia: płyty celu k w trybach [przy okręcie, na oderwanym kawałku, wolne]. */
    trybyPlyt: (k = 0) => (wid.tryby ? wid.tryby(k) : null),
    /** Po kroku solvera i kObraz (60 Hz): stan płyt. */
    poKroku(r_) { wid.krok(r_); },
    rozgrzejKernele: (r_) => wid.rozgrzejKernel(r_),
    get ile() { return ile; },
    get tryb() { return tryb; },
    /** Czy solver ma liczyć (obudzony albo świeży wrak). */
    aktywne() { for (const c of cele) if (c.stan === 'zyje' || (c.stan === 'wrak' && solver.fKlatka - c.tPrzelamania < 1800)) return true; return false; },
    /** Krok fizyki (60 Hz, przed krokiem solvera): rama na początek kroku, potem poza na koniec kroku. */
    krok(dt) {
      for (const c of cele) {
        if (c.stan === 'wrak') {
          // wrak: poza ramy leci balistycznie (g sceny) do gruntu — tylko kamera narzędzi i statystyki; węzłami rządzi solver
          c.p.x = c.x; c.p.y = c.y; c.p.z = c.z; c.p.kurs = c.kurs;
          if (c.z > 40) { c.vz = (c.vz || 0) - 400 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z = Math.max(40, c.z + c.vz * dt); }
          continue;
        }
        c.p.x = c.x; c.p.y = c.y; c.p.z = c.z; c.p.kurs = c.kurs;
        krokCelu(c, dt);
        if (c.stan === 'zyje') wpiszRame(c, true);
        c.x += c.vx * dt; c.y += c.vy * dt; c.kurs += c.om * dt;
        if (c.stan === 'zyje') wid.poza(c);
      }
    },
    /** Przed rysunkiem: śpiące modele w pozie interpolowanej (alfa — ułamek kroku). */
    klatka(alfa) {
      for (const c of cele) {
        if (c.stan !== 'spi') continue;
        const a = alfa;
        c.mesh.position.set(c.p.x + (c.x - c.p.x) * a, c.p.y + (c.y - c.p.y) * a, c.p.z + (c.z - c.p.z) * a);
        c.mesh.rotation.set(0, 0, c.p.kurs + (c.kurs - c.p.kurs) * a);
      }
    },
    trafienie, cel, kadlub, odczytPedu, obudz, ustawStart, przelam: (k, s) => przelam(cele[k], s),
    /** Punkt celu k w świecie (środek kadłuba albo punkt modelu lx, ly, lz) i jego prędkość — wyprzedzenie strzału. */
    punkt(k, lx = 0, ly = 0, lz = 0, out = _v) {
      const c = cele[k], cs = Math.cos(c.kurs), sn = Math.sin(c.kurs);
      return out.set(c.x + cs * lx - sn * ly, c.y + sn * lx + cs * ly, c.z + lz);
    },
    /** Wyprzedzenie: punkt celu (świat) przesunięty o drogę celu w czasie lotu pocisku z `z` z prędkością `v`. */
    wyprzedz(P, zx, zy, zz, v) {
      const c = celPod(P.x, P.y, P.z, 3 * dx);
      if (!c || c.stan === 'wrak') return P;
      const t = Math.hypot(P.x - zx, P.y - zy, P.z - zz) / Math.max(v, 1);
      P.x += c.vx * t; P.y += c.vy * t;
      return P;
    },
    /** Rozgrzewka pod kurtyną: kawałki z martwymi instancjami, śpiące modele bez cullingu (compileAsync nie liczy bryły widzenia). */
    rozgrzewka() {
      const k = wid.rozgrzewka();
      for (const c of cele) c.mesh.frustumCulled = false;
      return () => { k(); for (const c of cele) c.mesh.frustumCulled = true; };
    },
    odbuduj() {
      for (const c of cele) {
        if (c.od >= 0) { solver.pula.zwolnij(c.od, n); o.zwolnijWezly(c.od, n); wid.usun(c); }
        if (c.slot >= 0) o.zwolnijSlot(c.slot);
        if (c.stan !== 'spi') solver.ramy.ustaw(c.id, { c: [0, 0, 0], kurs: 0, v: [0, 0, 0], om: 0, czynna: false });
        c.stan = 'spi'; c.od = -1; c.slot = -1; c.przelamany = false; c.trafienia = 0; c.hp = sz.czesci.map(() => C.pulaOdcinka);
        c.dvx = 0; c.dvy = 0; c.dom = 0; c.vz = 0;
        c.mesh.visible = true;
      }
      // odbudowa (O): cele wracają na miejsca startu (wraki leżały na gruncie)
      if (ostatniStart) ustawStart(ostatniStart);
      o.odswiezZakres();
    },
    stats() {
      return {
        tryb, obraz: PLYTY ? 'plyty' : 'kawalki', ile, wezlyNaOkret: n, kotwic: sz.kotwic, trojkatyKawalkow: wid.trojkaty, szablonMs: Math.round(tSzablonu), skoraMs: Math.round(tSkory), widok: wid.stats(),
        cap: w.capEtyk, ...stat,
        cele: cele.map((c) => ({ id: c.id, stan: c.stan, od: c.od, x: Math.round(c.x), y: Math.round(c.y), z: Math.round(c.z), kursDeg: +(c.kurs * 180 / Math.PI).toFixed(1), v: Math.round(Math.hypot(c.vx, c.vy)), omDeg: +(c.om * 180 / Math.PI).toFixed(1), hp: c.hp.map((h) => Math.round(h)), trafienia: c.trafienia, pobudkaMs: +c.tPobudki.toFixed(2) })),
      };
    },
  };
}
