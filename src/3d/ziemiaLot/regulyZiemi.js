// Reguły „zajechanej” Ziemi: barwa, woda, rzeźba i światła nocy z liczb, bez żadnej mapy obrazkowej. Ten sam wzór liczy małą tarczę,
// widok z ringu i grunt pod okrętem, a `piksel` (metry gruntu na piksel ekranu) decyduje, które szczegóły wchodzą.
//
// Skąd bierze liczby: wysokości ETOPO (`earth_rzezba.bin`), cechy siatki (`earth_lot.bin`: szorstkość, lód, zabudowa, głębokość), położenia dróg
// i odkrywek (`earth_lot_maski.bin`) i tabela prowincji niżej. Paleta i wzory dna pochodzą z `scripts/planety/ziemia.py`.
import { teren } from '../planetaReguly/teren.js';
import { BIAS } from '../../game/planeta21/rzezbaPomiaru.js';

/** Dawny poziom morza nad lustrem szczątkowych mórz [m], razem z podniesieniem suchego gruntu o `POGORZE`. */
export const DAWNE_MORZE = 4800 + 105;

/**
 * Prowincje: [długość, szerokość, półoś wsch.-zach., półoś płn.-płd. [°], obrót [°], las, pustynia, czerwień]. Reszta lądów to step.
 * Las to martwe lasy (ciemny brąz), pustynia jasny piasek, czerwień laterytowe gleby.
 */
export const PROWINCJE = [
  [-63, -4, 15, 10, 0, 1, 0, 0], [-55, 3, 9, 5, 0, 0.8, 0, 0], [22, 0, 9, 7, 0, 1, 0, 0], [-6, 7, 11, 2.6, 0, 0.7, 0, 0], [11, 3, 4, 5, 0, 0.8, 0, 0],
  [114, 1, 6, 5, 20, 1, 0, 0], [102, 0, 7, 3, -45, 0.9, 0, 0], [103, 17, 6, 9, 0, 0.75, 0, 0], [141, -5, 10, 4, -15, 0.95, 0, 0], [121, 13, 4, 7, 0, 0.8, 0, 0],
  [112, 26, 9, 6, 0, 0.7, 0, 0], [138, 38, 4, 7, 30, 0.9, 0, 0], [130, 50, 12, 8, 0, 0.95, 0, 0], [118, 60, 26, 8, 0, 1, 0, 0], [80, 61, 20, 7, 0, 0.95, 0, 0],
  [48, 61, 15, 6, 0, 0.9, 0, 0], [18, 62, 9, 7, 30, 0.9, 0, 0], [12, 48, 10, 4, 0, 0.45, 0, 0], [25, 46, 5, 3, 0, 0.6, 0, 0], [-100, 55, 28, 6, -8, 1, 0, 0],
  [-124, 55, 9, 9, 30, 1, 0, 0], [-72, 50, 12, 6, 0, 1, 0, 0], [-81, 37, 8, 9, 30, 0.75, 0, 0], [-121, 44, 4, 6, 0, 0.8, 0, 0], [-150, 63, 12, 4, 0, 0.8, 0, 0],
  [-87, 15, 6, 3.5, 0, 0.7, 0, 0], [-77, 4, 3, 7, 0, 0.9, 0, 0], [-51, -25, 5, 6, 0, 0.6, 0, 0], [-73, -44, 2.5, 9, 0, 0.9, 0, 0], [49, -18, 1.8, 7, 15, 0.9, 0, 0],
  [148, -36, 4, 5, 20, 0.85, 0, 0], [172, -42, 4, 6, 40, 0.8, 0, 0], [86, 27.2, 11, 1.1, -14, 0.95, 0, 0], [96, 24, 4, 7, 0, 0.85, 0, 0], [34, -12, 7, 7, 0, 0.35, 0, 0.2],
  [6, 24, 26, 9.5, 0, 0, 1, 0.1], [30, 24, 9, 9.5, 0, 0, 1, 0.1], [46, 24, 11, 10, -30, 0, 1, 0.1], [58, 32, 11, 7, 0, 0, 0.8, 0.1], [69, 28, 6, 6, 0, 0, 0.75, 0.1], [82, 44, 34, 6.5, 0, 0, 0.5, 0.15], [-4, 40, 5, 3.5, 0, 0, 0.3, 0.1], [38, 38, 9, 3, 0, 0, 0.35, 0.1],
  [62, 42, 12, 5, 0, 0, 0.75, 0], [83, 39, 10, 3.6, 0, 0, 1, 0], [105, 42, 13, 5, 0, 0, 0.8, 0.1], [88, 33, 12, 4, 0, 0, 0.75, 0], [132, -25, 15, 8, 0, 0, 0.45, 1],
  [20, -25, 7, 7, 0, 0, 0.7, 0.35], [46, 6, 7, 7, 40, 0, 0.75, 0.2], [-112, 35, 8, 8, 0, 0, 0.65, 0.3], [-105, 27, 5, 6, 0, 0, 0.6, 0.2], [-68, -21, 3.2, 9, 8, 0, 0.95, 0.1], [-70, -32, 1.6, 7, 0, 0, 0.6, 0.1], [-76, -11, 1.8, 7, 28, 0, 0.6, 0.1],
  [-69, -46, 3.6, 8, 0, 0, 0.45, 0.1], [-41, -9, 4, 5, 0, 0, 0.3, 0.3], [78, 21, 6, 7, 0, 0, 0.3, 0.3], [-48, -13, 7, 6, 0, 0.15, 0.1, 0.4], [10, 13, 22, 2.5, 0, 0.1, 0.25, 0.2],
  [-100, 40, 7, 9, 0, 0, 0.18, 0]
];
/** Pole prowincji [w × h × 4] z tabeli: las, pustynia, czerwień, wolny kanał. Małe i gładkie, bo granice rysuje szum reguł. */
export function poleProwincji(w = 512, h = 256) {
  const dane = new Uint8Array(4 * w * h), D = Math.PI / 180;
  const wpisy = PROWINCJE.map(([lon, lat, rx, ry, kat, ...ile]) => ({ lon, lat, rx, ry, c: Math.cos(kat * D), s: Math.sin(kat * D), ile }));
  for (let y = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, j += 4) {
    const lon = (x + 0.5) / w * 360 - 180, lat = (y + 0.5) / h * 180 - 90, cl = Math.max(0.05, Math.cos(lat * D)), brak = [1, 1, 1];
    for (const p of wpisy) {
      const dy = lat - p.lat; if (Math.abs(dy) > 40) continue;
      const dx = (((lon - p.lon + 540) % 360) - 180) * cl, rx = p.rx * Math.max(0.3, Math.cos(p.lat * D));
      const a = (dx * p.c + dy * p.s) / rx, b = (dy * p.c - dx * p.s) / p.ry, waga = Math.exp(-1.1 * (a * a + b * b) ** 1.6);
      for (let k = 0; k < 3; k++) brak[k] *= 1 - p.ile[k] * waga;
    }
    for (let k = 0; k < 3; k++) dane[j + k] = Math.round(255 * (1 - brak[k]));
  }
  return { dane, w, h };
}

const lin = v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const kolor = s => [1, 3, 5].map(i => lin(parseInt(s.slice(i, i + 2), 16) / 255));
const PAL = Object.fromEntries(Object.entries({
  las: '#5b4b33', lasJasny: '#7a6440', step: '#9b8158', stepCiemny: '#7d6442', piasek: '#d6bfa6', piasekCiemny: '#b39a80', lateryt: '#8f6f58', skala: '#786f66', tundra: '#b1a89a',
  lod: '#cfcbc4', lodBrudny: '#a8a198', snieg: '#ced5de',
  szelf: '#a99978', szelfJasny: '#c6b993', stok: '#7a6e5e', mul: '#645a4e', bazalt: '#3d3936', wapien: '#9f9581', il: '#6d5344', krzemion: '#7f7b71', sol: '#ddd6c8',
  roz: '#a8685f', poma: '#b98458', plaza: '#d8c7a4', plytka: '#3c8576', srednia: '#1f4b4a', gleboka: '#10292d',
  gruz: '#55555a', gruzJasny: '#8c8a85', gruzCiemny: '#2f2d2b', odkrJasna: '#988e7f', odkrCiemna: '#524a42', droga: '#a89f91'
}).map(([k, v]) => [k, kolor(v)]));

const NOC = { sod: kolor('#ffb35a'), huta: kolor('#ff6a2a'), biel: kolor('#fff1d8') };
/** Tyle razy rzeźba w świetle jest wyższa niż naprawdę: 3,2 z dawnej mapy normalnych × 0,8 globu. */
export const PRZEWYZSZENIE = 2.56;
/** Zasięg wektora do osi drogi w maskach [m] (`scripts/planety/ziemia-maski.py`). */
const ZASIEG_DROG = 14000;

/**
 * `D` jak w `teren.js` i do tego: cechy(uv) → vec4(szorstkość √σ·4/255, lód, ruiny miast 0…1, głębokość mórz / 6000 m), prowincje(uv) → vec4 pola prowincji,
 * maski(uv) → vec4(wektor do drogi E, N −1…1, odkrywka 0…1, pasy −1…1).
 */
export function regulyZiemi(T, D) {
  const { If, abs, clamp, cos, dot, float, floor, fract, length, max, min, mix, sin, smoothstep, step, vec2, vec3, vec4 } = T;
  const t = teren(T, D), { wchodzi } = t, P3 = k => vec3(...PAL[k]);
  const odw = x => x.oneMinus(), los2 = k => fract(sin(dot(k, vec2(127.1, 311.7))).mul(43758.5453));

  /** Grunt w punkcie kuli `dir`. Zwraca albedo, wodę 0…1, nachylenie (wschód, północ), wysokość i lód. */
  function grunt(dir, piksel) {
    const m = t.miejsce(dir), baza = t.pomiar(m, piksel), h = float(baza.x).toVar(), g = vec2(baza.y, baza.z).toVar();
    const cechy = D.cechy(m.uv).toVar(), sigma = cechy.x.mul(63.75).toVar(); sigma.assign(sigma.mul(sigma));
    const ostro = smoothstep(18, 200, sigma).mul(0.62).add(smoothstep(200, 700, sigma).mul(0.8)).add(0.05).toVar();
    // Głębokie, odcięte baseny wyschły do panwi solnych kilka metrów nad lustrem: płasko, bez wody (`ziemia-rzezba.py`).
    const panew = smoothstep(38, 56, h).mul(odw(smoothstep(165, 270, h))).mul(odw(smoothstep(0.002, 0.016, cechy.w))).toVar(), rusza = odw(panew.mul(0.96)).toVar();
    const naBrzegu = smoothstep(-140, -10, h).mul(odw(smoothstep(90, 420, h))).mul(rusza).toVar(); ostro.mulAssign(rusza);
    const naStyczna = n => vec2(dot(n.xyz, m.E), dot(n.xyz, m.N));

    // Wielkie skale barwy. Rzeźby nie ruszają.
    // Każda skala jest przesunięta gradientem większej, więc plamy mają wiry i zatoki, a nie okrągłe brzegi.
    const w520 = t.szum(m.P, 520000, 0), n520 = w520.w.toVar(), P1 = m.P.add(w520.xyz.mul(520000 * 26000)).toVar();
    const w170 = t.szum(P1, 170000, 1), n170 = w170.w.toVar(), P2 = P1.add(w170.xyz.mul(170000 * 13000)).toVar();
    const w60 = t.szum(P2, 60000, 2), n60 = w60.w.mul(wchodzi(60000, piksel)).toVar(), n22 = t.szum(P2.add(w60.xyz.mul(60000 * 4000)), 22000, 3).w.mul(wchodzi(22000, piksel)).toVar();

    // Dolina czy grzbiet: wysokość względem okolicy 30 i 150 km, w miarze szorstkości. Stąd bierze się rysunek wnętrza lądów.
    const okolica = l => D.poziom(m.uv, l).add(BIAS), wzgl = (l, miara) => clamp(h.sub(okolica(l)).div(sigma.mul(miara).add(28)), -1.6, 1.6);
    const garb = wzgl(2.6, 0.55).mul(smoothstep(14000, 30000, piksel).oneMinus()).toVar(), plyta = wzgl(5, 0.9).toVar();

    // Rzeźba drobniejsza niż pomiar: najpierw żleby na stokach, potem oktawy skał. Każda skala dokłada się do nachylenia następnej.
    // Na dawnym dnie wystarczy ułamek promila: po odpływie oceanu woda wyżłobiła ścieki także na równinach.
    const naDnie = smoothstep(-250, -40, h.sub(DAWNE_MORZE)).oneMinus().toVar(), odStoku = mix(0.0022, 0.0005, naDnie).toVar();
    const zleb = float(0).toVar(), drobne = vec4(0).toVar();
    [[11000, 4, 0.13], [5200, 5, 0.1], [2500, 6, 0.075], [1200, 7, 0.055]].forEach(([l, i, sila], nr) => {
      const w = wchodzi(l * 0.45, piksel).toVar();
      If(w.greaterThan(0.01), () => {
        const stromo = length(g).toVar(), z = t.zleby(m, l, i, g), a = min(max(stromo, naDnie.mul(0.034)), 0.3).mul(l * sila).mul(w).mul(smoothstep(odStoku, odStoku.mul(6), stromo)).mul(rusza).toVar();
        h.addAssign(a.mul(z.x.sub(0.3))); g.addAssign(vec2(z.y, z.z).mul(a)); zleb.addAssign(z.x.mul(w).mul(smoothstep(odStoku.mul(2), odStoku.mul(14), stromo)).mul(rusza).mul([0.4, 0.27, 0.18, 0.1][nr]));
      });
    });
    [[3860, 2, 210], [1690, 3, 62], [752, 4, 22], [334, 5, 8]].forEach(([l, i, a], nr) => {
      const w = wchodzi(l, piksel).toVar();
      If(w.greaterThan(0.01), () => {
        const n = t.szum(m.P, l, i), sila = w.mul(ostro.mul(a).add(naBrzegu.mul([95, 48, 24, 12][nr]))).toVar();
        h.addAssign(n.w.mul(sila)); g.addAssign(naStyczna(n).mul(sila));
        drobne.assign(drobne.add(vec4(...[0, 1, 2, 3].map(k => k === nr ? n.w.mul(w) : float(0)))));
      });
    });
    const gladkieDno = smoothstep(1100, 2100, h).oneMinus().mul(odw(smoothstep(120, 700, sigma))).mul(odw(naBrzegu.mul(0.6))).toVar(), wzgorza = float(0).toVar();
    If(gladkieDno.greaterThan(0.01), () => {
      // Wzdłuż stałej osi świata wzór jest ściśnięty, więc grzbiety biegną z północy na południe. Wielki szum je wygina.
      const os = vec3(0.17, 0.966, 0.19), Q = m.P.add(vec3(n170, n60.mul(0.5), n170.negate()).mul(42000)).toVar(); Q.subAssign(os.mul(dot(Q, os).mul(0.6)));
      [[15000, 6, 58], [6200, 3, 32], [2500, 1, 15]].forEach(([l, i, a], nr) => {
        const w = wchodzi(l * 0.8, piksel).toVar();
        If(w.greaterThan(0.01), () => {
          const n = t.szum(Q, l, i), sila = w.mul(gladkieDno).mul(a);
          const pion = n.xyz.sub(os.mul(dot(n.xyz, os).mul(0.6)));
          h.addAssign(n.w.mul(sila)); g.addAssign(naStyczna(pion).mul(sila)); wzgorza.addAssign(n.w.mul(w).mul([0.5, 0.45, 0.35][nr]));
        });
      });
    });
    const stromo = length(g).toVar(), e = h.sub(DAWNE_MORZE).toVar(), szer = abs(m.uv.y.sub(0.5)).mul(180).toVar();
    // Szum granic: plamy lądu mają ostre, postrzępione brzegi na każdej skali, którą widać.
    const rwany = n60.mul(0.5).add(n22.mul(0.42)).add(drobne.x.mul(0.36)).add(drobne.y.mul(0.28)).add(drobne.z.mul(0.2)).toVar();
    const ziarno = drobne.y.mul(0.4).add(drobne.z.mul(0.5)).add(drobne.w.mul(0.45)).toVar();

    // ── Dawny ląd ──
    // Prowincje z tabeli są gładkimi owalami: wielki szum przesuwa je o kilkaset kilometrów, każde miejsce inaczej.
    const obok = vec2(dot(w520.xyz, m.E).mul(520000 * 0.0085).add(dot(w170.xyz, m.E).mul(170000 * 0.005)), dot(w520.xyz, m.N).mul(520000 * 0.013).add(dot(w170.xyz, m.N).mul(170000 * 0.008)));
    const prow = D.prowincje(vec2(fract(m.uv.x.add(obok.x)), clamp(m.uv.y.add(obok.y), 0, 1))).toVar();
    const las = smoothstep(0.4, 0.56, prow.x.add(n520.mul(0.3)).add(n170.mul(0.36)).add(rwany.mul(0.36)).add(garb.mul(0.09)).add(plyta.mul(0.1)).add(zleb.mul(-0.16)).sub(smoothstep(1500, 3200, e).mul(0.5))).toVar();
    const pustynia = smoothstep(0.2, 0.8, prow.y.add(n520.mul(0.16)).add(n170.mul(0.3)).add(rwany.mul(0.26)).add(smoothstep(1800, 3600, e).mul(0.3))).toVar();
    const lad = mix(P3('step'), P3('stepCiemny'), smoothstep(-0.55, 0.6, n22.mul(0.5).add(rwany.mul(0.5)).add(n520.mul(0.3)).add(garb.mul(0.45)).add(plyta.mul(0.35)))).toVar();
    lad.assign(mix(lad, mix(P3('piasek'), P3('piasekCiemny'), smoothstep(-0.25, 0.65, rwany.mul(0.6).add(n170.mul(0.7)).add(ostro.mul(0.3)).add(garb.mul(0.4)).add(plyta.mul(0.3)))), pustynia));
    lad.assign(mix(lad, P3('lateryt').mul(rwany.mul(0.3).add(1)), prow.z.mul(0.75)));
    lad.assign(mix(lad, mix(P3('las'), P3('lasJasny'), smoothstep(-0.2, 0.55, ziarno.add(zleb.mul(0.4)))), las));
    lad.assign(mix(lad, P3('tundra'), smoothstep(61, 70, szer.add(n60.mul(5)).add(rwany.mul(4))).mul(0.8)));
    lad.assign(mix(lad, P3('skala'), max(smoothstep(0.1, 0.34, stromo.add(ziarno.mul(0.05))).mul(0.6), smoothstep(2300, 4300, e.add(rwany.mul(500))).mul(0.45))));
    // Dna dolin zasypane pyłem, grzbiety wywiane.
    lad.mulAssign(garb.mul(-0.1).add(plyta.mul(-0.05)).add(zleb.mul(-0.2)).add(ziarno.mul(0.16)).add(n60.mul(0.12)).add(1));

    // ── Dawne dno: osady jak w prawdziwych oceanach ──
    const gl = max(e.negate(), 0).toVar(), dno = mix(P3('szelfJasny'), P3('szelf'), smoothstep(10, 170, gl.add(rwany.mul(60)))).toVar();
    dno.assign(mix(dno, P3('stok'), smoothstep(180, 1500, gl.add(n22.mul(120)))));
    dno.assign(mix(dno, P3('mul'), smoothstep(1700, 2900, gl)));
    const ccd = n520.mul(620).add(n170.mul(520)).add(n60.mul(260)).add(wzgorza.mul(110)).add(4430).toVar();
    dno.assign(mix(dno, P3('wapien'), smoothstep(2100, 3100, gl).mul(odw(smoothstep(ccd.sub(500), ccd.add(250), gl))).mul(0.85)));
    dno.assign(mix(dno, P3('il'), smoothstep(ccd.sub(380), ccd.add(520), gl).mul(0.85)));
    dno.assign(mix(dno, P3('krzemion'), smoothstep(48, 62, szer).mul(smoothstep(2000, 3200, gl)).mul(0.8)));
    dno.assign(mix(dno, P3('bazalt'), smoothstep(0.05, 0.2, length(vec2(baza.y, baza.z)).add(stromo.mul(0.35)).add(ziarno.mul(0.03))).mul(smoothstep(900, 2200, gl)).mul(0.72)));
    dno.mulAssign(garb.mul(-0.12).add(zleb.mul(-0.25)).add(n60.mul(0.2)).add(n22.mul(0.2)).add(wzgorza.mul(0.24)).add(ziarno.mul(0.16)).add(1).max(0.35));
    const platy = mix(0.45, smoothstep(-0.05, 0.15, n22.mul(0.6).add(n60.mul(0.45)).add(zleb.mul(-0.3)).add(drobne.x.mul(0.12))), wchodzi(12000, piksel)).toVar();
    dno.mulAssign(platy.sub(0.45).mul(0.2).mul(smoothstep(2400, 3300, gl)).add(1));
    // Sól wytrąca się na płaskim gruncie tuż nad lustrem, róż i pomarańcz solanki przy samej wodzie.
    const plasko = odw(smoothstep(0.004, 0.03, stromo)).toVar(), nadLustrem = h.add(rwany.mul(110)).toVar();
    const sol = odw(smoothstep(150, 330, nadLustrem)).mul(plasko.mul(0.7).add(0.3)).mul(smoothstep(-0.12, 0.16, n60.add(drobne.x.mul(0.5)).add(n22.mul(0.5)))).toVar();
    sol.assign(max(sol, panew.mul(smoothstep(-0.5, -0.1, n22.add(n60)))));
    dno.assign(mix(dno, P3('sol').mul(ziarno.mul(0.12).add(0.94)), sol.mul(0.8)));
    const przyWodzie = odw(smoothstep(106, 200, nadLustrem)).mul(rusza).mul(smoothstep(-0.05, 0.3, n22.add(n60.mul(0.6)))).toVar();
    dno.assign(mix(dno, mix(P3('roz'), P3('poma'), smoothstep(0, 0.3, drobne.x.add(n22.mul(0.5)))), przyWodzie.mul(0.6)));
    // Dawna linia brzegowa: jasny pas plaży.
    dno.assign(mix(dno, P3('plaza'), odw(smoothstep(14, 70, abs(e.add(24).add(ziarno.mul(26))))).mul(0.5)));
    const nadMorzem = smoothstep(-16, 14, e.add(ziarno.mul(12))).toVar(), barwa = mix(dno, lad, nadMorzem).toVar();

    // ── Śnieg gór i lądolody ──
    const granica = odw(smoothstep(26, 72, szer).mul(0.86)).mul(5400).toVar();
    const snieg = smoothstep(-150, 650, e.add(ziarno.mul(420)).add(zleb.mul(260)).add(garb.mul(380)).add(sigma.mul(1.3)).sub(granica)).mul(odw(smoothstep(0.35, 0.7, stromo).mul(0.75))).mul(smoothstep(0, 200, e)).toVar();
    barwa.assign(mix(barwa, P3('snieg'), snieg.mul(0.88)));
    const lod = smoothstep(0.42, 0.56, cechy.y.add(rwany.mul(0.14))).toVar();
    barwa.assign(mix(barwa, mix(P3('lod'), P3('lodBrudny'), smoothstep(0, 0.8, n170.add(rwany.mul(0.6))).mul(0.8)), lod));

    // ── Przemysł: ruiny metropolii, odkrywki, drogi ──
    const suchy = odw(lod).mul(smoothstep(0, 20, h)).toVar();
    // Metropolia rozpada się na płaty dzielnic. Dwie siatki: dzielnice po kilkanaście kilometrów i kwartały, część kwartałów stoi pusta.
    const miasto = float(0).toVar(), blok = float(0.42).toVar(), ulice = float(0.12).toVar();
    If(cechy.z.greaterThan(0.02), () => {
      const plat = cechy.z.mul(0.85).add(n60.mul(0.3)).add(n22.mul(0.5)).add(drobne.x.mul(0.22)).add(drobne.y.mul(0.12));
      miasto.assign(smoothstep(0.3, 0.42, plat).mul(smoothstep(0.02, 0.14, cechy.z)).mul(suchy));
      // Kwartały na ścianie sześcianu najbliższej poziomu, obrócone inaczej w każdej okolicy.
      const o = abs(m.P).toVar(), q0 = o.y.greaterThan(max(o.x, o.z)).select(m.P.xz, o.x.greaterThan(o.z).select(m.P.yz, m.P.xy)).toVar();
      const kat = los2(floor(q0.div(700000))).mul(3.14).toVar(), c = cos(kat).toVar(), k = sin(kat).toVar();
      const q = vec2(q0.x.mul(c).sub(q0.y.mul(k)), q0.x.mul(k).add(q0.y.mul(c))).add(vec2(n22, n60).mul(1800)).toVar();
      /** Siatka o boku `bok` [m]: vec2(los kwartału, ulica 0…1). Gdy ekran jej nie rozdziela, zostaje średnia. */
      const siatka = (bok, szer) => {
        const u = q.div(vec2(bok, bok * 0.68)).toVar(), f = fract(u).toVar(), w = max(piksel.mul(0.7), szer).toVar(), d = min(min(f.x, f.x.oneMinus()).mul(bok), min(f.y, f.y.oneMinus()).mul(bok * 0.68)), jest = wchodzi(bok, piksel);
        return vec2(mix(0.5, los2(floor(u)), jest), mix(float(szer * 5 / bok), odw(smoothstep(w.mul(0.5), w.mul(1.5), d)).mul(min(float(szer).div(w).mul(1.6), 1)), jest));
      };
      const A = siatka(17000, 700).toVar(), B = siatka(5600, 330).toVar(), C = siatka(1500, 130).toVar();
      blok.assign(A.x.mul(0.45).add(B.x.mul(0.35)).add(C.x.mul(0.2))); ulice.assign(max(A.y, max(B.y.mul(0.7), C.y.mul(0.35))));
      const stoi = smoothstep(0.3, 0.42, blok).toVar();
      const szary = mix(mix(P3('gruzCiemny'), P3('gruz'), smoothstep(0.32, 0.55, blok)), P3('gruzJasny'), smoothstep(0.6, 0.8, blok)).mul(odw(ulice.mul(0.35)));
      barwa.assign(mix(barwa, szary.mul(0.72).add(barwa.mul(0.22)), miasto.mul(stoi.mul(0.62).add(0.16))));
    });
    const maski = D.maski(m.uv).toVar(), kopalnia = max(maski.z, abs(maski.w)).toVar();
    If(kopalnia.greaterThan(0.02), () => {
      // Odkrywka w górach to stopnie wokół środka. Pole na dnie to równoległe zagony: znak maski mówi, czy to rów, czy zwał, a faza dzieli je na stopnie.
      const okragla = step(0.02, maski.z), faza = mix(clamp(maski.w, -1, 1).acos().div(Math.PI).mul(8), maski.z.mul(16), okragla).add(drobne.y.mul(0.2)).toVar();
      const f = fract(faza).toVar(), stopien = mix(0.5, smoothstep(0, 0.18, f).mul(odw(smoothstep(0.52, 0.7, f))), wchodzi(1600, piksel)).toVar();
      const pas = mix(smoothstep(-0.25, 0.25, maski.w).mul(0.72).add(stopien.mul(0.28)), mix(maski.z.oneMinus().mul(0.6), stopien, 0.55), okragla);
      const w = mix(smoothstep(0.1, 0.3, abs(maski.w)), smoothstep(0.02, 0.07, maski.z.add(ziarno.mul(0.03))), okragla).mul(suchy);
      barwa.assign(mix(barwa, mix(P3('odkrCiemna'), P3('odkrJasna'), pas).mul(ziarno.mul(0.2).add(1)), w.mul(0.82)));
    });
    const odDrogi = length(maski.xy).mul(ZASIEG_DROG).add(drobne.y.mul(260)).toVar(), polowa = max(piksel.mul(0.75), 300);
    barwa.assign(mix(barwa, P3('droga'), odw(smoothstep(polowa.mul(0.5), polowa.mul(1.5), odDrogi)).mul(min(float(420).div(polowa), 1)).mul(0.6).mul(suchy)));

    // ── Szczątkowe morza ──
    const rozmycie = max(stromo.mul(piksel).mul(0.7), 3), woda = smoothstep(rozmycie.negate(), rozmycie, h.negate()).toVar();
    const glebia = max(h.negate(), cechy.w.mul(6000).mul(smoothstep(20, 118, h.negate()))).toVar();
    const ton = mix(P3('plytka'), P3('srednia'), smoothstep(6, 230, glebia.add(rwany.mul(60)))).toVar();
    ton.assign(mix(ton, P3('gleboka'), smoothstep(300, 1700, glebia)));
    ton.mulAssign(n22.mul(0.1).add(n60.mul(0.14)).add(1));
    barwa.assign(mix(barwa, ton, woda));
    g.mulAssign(odw(woda)); 
    // Światło dostaje rzeźbę przewyższoną jak na dzisiejszym globie, ale drobne strome formy nie mogą zamienić gór w krosty.
    return { m, barwa: max(barwa, 0.002), woda, miasto, blok, ulice, zabudowa: cechy.z, kopalnia: kopalnia.mul(suchy), odDrogi, suchy, piksel, ziarno, nachylenie: g.mul(PRZEWYZSZENIE).div(stromo.mul(2.4).add(1)), h, lod };
  }
  /** Światła nocy w jednostkach dawnej mapy nocy: ruiny z resztkami sieci, huty, odkrywki i drogi. Z daleka zostaje średnia plam. */
  function noc(w) {
    const pali = smoothstep(0.4, 0.62, w.blok).toVar(), srodek = smoothstep(0.55, 1, w.zabudowa).toVar(), szeroko = max(w.piksel.mul(0.8), 260);
    const huta = mix(0.02, smoothstep(0.71, 0.76, w.blok), wchodzi(1500, w.piksel)).mul(w.miasto);
    const droga = odw(smoothstep(szeroko.mul(0.4), szeroko.mul(1.4), w.odDrogi)).mul(min(float(300).div(szeroko), 1)).mul(smoothstep(-0.1, 0.3, w.ziarno)).mul(w.suchy);
    const sod = w.miasto.mul(pali.mul(0.34).add(w.ulice.mul(0.62)).add(0.03)).mul(srodek.mul(0.35).add(0.42)).add(droga.mul(0.3)).add(smoothstep(0.05, 0.5, w.kopalnia).mul(0.07));
    return vec3(...NOC.sod).mul(sod).add(vec3(...NOC.huta).mul(huta)).add(vec3(...NOC.biel).mul(w.miasto.mul(pali).mul(srodek.mul(srodek)).mul(0.12)));
  }
  return { grunt, noc, teren: t };
}
