// Reguły „zajechanej” Ziemi: barwa, woda, rzeźba i światła nocy z liczb, bez żadnej mapy obrazkowej. Ten sam wzór liczy małą tarczę,
// widok z ringu i grunt pod okrętem, a `piksel` (metry gruntu na piksel ekranu) decyduje, które szczegóły wchodzą.
//
// Skąd bierze liczby: wysokości ETOPO (`earth_rzezba.bin`), spływ i panwie policzone z tych wysokości (`earth_splyw.bin`), cechy siatki (`earth_lot.bin`:
// szorstkość, lód, głębokość), tabele położeń (`src/data/ziemiaPrzemysl.js`) i tabela prowincji niżej. Paleta i wzory dna pochodzą z `scripts/planety/ziemia.py`.
import { teren } from '../planetaReguly/teren.js';
import { formy } from '../planetaReguly/formy.js';
import { przemysl } from './przemysl.js';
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
  gruz: '#55555a', gruzJasny: '#8c8a85', gruzCiemny: '#2f2d2b', odkrJasna: '#988e7f', odkrCiemna: '#524a42', droga: '#b3a890', rura: '#c9c6bd', osad: '#cdbf9f', lawica: '#b9a986', korytoLadu: '#a58d63', stawOchra: '#a3693a', stawMiedz: '#4c7a6e', halda: '#8f8577', wypalone: '#3a332c'
}).map(([k, v]) => [k, kolor(v)]));

const NOC = { sod: kolor('#ffb35a'), huta: kolor('#ff6a2a'), biel: kolor('#ffe9c8'), zimna: kolor('#dfe8ff') };
/** Tyle razy rzeźba w świetle jest wyższa niż naprawdę: 3,2 z dawnej mapy normalnych × 0,8 globu. */
export const PRZEWYZSZENIE = 2.56;
/** Oś, wzdłuż której biegną grzbiety i uskoki dna (grzbiety śródoceaniczne są prawie południkowe). */
const OS_DNA = [0.17, 0.966, 0.19];

/**
 * `D` jak w `teren.js` i do tego: cechy(uv) → vec4(szorstkość √σ·4/255, lód, —, głębokość mórz / 6000 m), prowincje(uv) → vec4 pola prowincji,
 * splyw(x, y) → vec2 bajtów siatki spływu, linie(x, y), kto(uv), obiekt(wiersz, numer) z `przemysl.js`.
 */
export function regulyZiemi(T, D) {
  const { If, abs, clamp, dot, float, length, max, min, mix, smoothstep, vec2, vec3, vec4, fract } = T;
  const t = teren(T, D), F = formy(T, D, t), Z = przemysl(T, D, t), { wchodzi } = t, P3 = k => vec3(...PAL[k]), odw = x => x.oneMinus();

  /** Grunt w punkcie kuli `dir`. Zwraca albedo, wodę 0…1, nachylenie (wschód, północ), wysokość i to, z czego `noc` robi światła. */
  function grunt(dir, piksel) {
    // Klasy gruntu biorą spokojny stok siatki 4,9 km, a kształt i światło gór także pomiar co 2 km.
    const m = t.miejsce(dir), siatka = t.pomiar(m, piksel), stokPomiaru = length(siatka.yz).toVar(), baza = siatka.add(t.gory(m, piksel)).toVar(), h = float(baza.x).toVar(), g = vec2(baza.y, baza.z).toVar();
    const cechy = D.cechy(m.uv).toVar(), sigma = cechy.x.mul(63.75).toVar(); sigma.assign(sigma.mul(sigma));
    const ostro = smoothstep(18, 200, sigma).mul(0.62).add(smoothstep(200, 700, sigma).mul(0.8)).add(0.05).toVar();
    // Głębokie, odcięte baseny wyschły kilka metrów nad lustrem: płasko i bez wody (`ziemia-rzezba.py`).
    const basen = smoothstep(38, 56, h).mul(odw(smoothstep(165, 270, h))).mul(odw(smoothstep(0.002, 0.016, cechy.w))).toVar(), rusza = odw(basen.mul(0.96)).toVar();
    // Pod wodą szum jest mniejszy niż głębokość, inaczej na płyciźnie z bliska wyrastały wyspy, których z daleka nie ma.
    ostro.mulAssign(max(smoothstep(0, 60, h), clamp(h.div(-330), 0, 0.36)));
    // Tylko przy samej linii brzegu: na płyciźnie ten szum robił wyspy, których z daleka nie ma.
    const naBrzegu = smoothstep(-40, -3, h).mul(odw(smoothstep(90, 420, h))).mul(rusza).toVar(); ostro.mulAssign(rusza);
    const naStyczna = n => vec2(dot(n.xyz, m.E), dot(n.xyz, m.N)), naDnie = smoothstep(-160, -40, h.sub(DAWNE_MORZE)).oneMinus().toVar();

    // Wielkie skale barwy. Każda jest przesunięta gradientem większej, więc plamy mają wiry i zatoki, a nie okrągłe brzegi.
    // Skale: 520, 170, 60 i 22 km po kolei (trzecia liczba to przesunięcie następnych), na końcu 7,4 km z nieprzesuniętego punktu.
    const [w520, w170, w60, w22, w7] = Array.from({ length: 5 }, () => vec4(0).toVar()), Pw0 = vec3(m.P).toVar();
    t.seria([[520000, 0, 26000], [170000, 1, 13000], [60000, 2, 4000], [22000, 3, 0], [7400, 6, 0]], (l, i, dalej, _, nr) => {
      const ostatnia = T.step(3.5, nr).toVar(), n = t.szum(mix(Pw0, m.P, ostatnia).toVar(), l, i), kto = t.naPozycji(nr).toVar();
      Pw0.addAssign(n.xyz.mul(float(l).mul(dalej)));
      [w520, w170, w60, w22].forEach((w, k) => w.addAssign(n.mul(kto['xyzw'[k]]))); w7.addAssign(n.mul(ostatnia));
    });
    const n520 = w520.w, n170 = w170.w, n60 = w60.w.mul(wchodzi(60000, piksel)).toVar(), n22 = w22.w.mul(wchodzi(22000, piksel)).toVar(), n7 = w7.w.mul(wchodzi(7400, piksel)).toVar();
    // Dolina czy grzbiet: wysokość względem okolicy 30 i 150 km, w miarze szorstkości. Stąd bierze się rysunek wnętrza lądów.
    const okolica = l => D.poziom(m.uv, l).add(BIAS), wzgl = (l, miara) => clamp(h.sub(okolica(l)).div(sigma.mul(miara).add(75)), -1.6, 1.6);
    const garb = wzgl(2.6, 0.55).mul(smoothstep(14000, 30000, piksel).oneMinus()).toVar(), plyta = wzgl(5, 0.9).toVar();
    const sucho = odw(cechy.y).mul(smoothstep(0, 20, h)).toVar();

    // Rzeźba gór: granie i doliny niesie pomiar, a żleby przedłużają je w dół stoku. Każda drobniejsza skala bierze kierunek ze stoku razem z poprzednimi,
    // więc wpada do większej i sieć się rozgałęzia. Na równinie kierunek stoku to przypadek: wychodziły z niego gwiazdki, dlatego żlebów tam nie ma.
    const zleb = float(0).toVar(), drobne = vec4(0).toVar(), gran = float(0).toVar(), naLadzie = rusza.mul(smoothstep(-25, 60, h)).toVar();
    const gorzysto = smoothstep(0.02, 0.09, stokPomiaru).mul(naLadzie).toVar();
    t.seria([[5200, 4, 0.062, 0.4], [2500, 5, 0.036, 0.3], [1250, 3, 0.019, 0.12], [620, 1, 0.02, 0.05], [300, 2, 0.017, 0.03]], (l, i, sila, udzial) => {
      const stromo = length(g).toVar(), w = wchodzi(float(l).mul(0.6), piksel).mul(naLadzie).mul(smoothstep(0.012, 0.07, stromo)).toVar();
      If(w.greaterThan(0.01), () => {
        const z = t.zleby(m, l, i, g), a = min(stromo, 0.42).mul(float(l).mul(sila)).mul(w).toVar();
        h.addAssign(a.mul(z.x)); g.addAssign(vec2(z.y, z.z).mul(a)); zleb.addAssign(z.x.mul(min(w, 1)).mul(udzial));
      });
    });
    t.seria([[3860, 2, 210, 95], [1690, 3, 62, 48], [752, 4, 22, 24], [334, 5, 8, 12]], (l, i, a, przyBrzegu, nr) => {
      const w = wchodzi(float(l), piksel).toVar();
      If(w.greaterThan(0.01), () => {
        // W górach zostaje z szumu tylko chropowatość: większe garby zasypywałyby prawdziwe doliny.
        const n = t.szum(m.P, l, i), sila = w.mul(ostro.mul(a).mul(odw(gorzysto.mul(mix(0.96, 0.05, nr.mul(1 / 3))))).add(naBrzegu.mul(przyBrzegu))).toVar();
        h.addAssign(n.w.mul(sila)); g.addAssign(naStyczna(n).mul(sila));
        drobne.addAssign(t.naPozycji(nr).mul(n.w.mul(w)));
      });
    });
    // Podmorskie grzbiety: tam pomiar ma ślady rejsów, więc granie zostają z reguł.
    const podmorskie = gorzysto.mul(naDnie).toVar();
    If(podmorskie.greaterThan(0.02), () => {
      const Pg = m.P.add(w7.xyz.mul(7400 * 700)).add(m.E.mul(drobne.x.mul(620).add(drobne.z.mul(170)))).add(m.N.mul(drobne.y.mul(420))).toVar();
      t.seria([[7600, 1, 330, 0.5], [3300, 3, 125, 0.3], [1450, 5, 46, 0.2]], (l, i, a, udzial) => {
        const w = wchodzi(float(l).mul(0.6), piksel).mul(podmorskie).toVar();
        If(w.greaterThan(0.01), () => { const n = t.granie(Pg, l, i); h.addAssign(n.w.mul(w).mul(a)); g.addAssign(naStyczna(n).mul(w).mul(a)); gran.addAssign(n.w.mul(w).mul(udzial)); });
      });
    });
    // Rzeki sprzed katastrofy, ścieki dna i panwie: jedno drzewo spływu, ta sama linia z orbity i z bliska. Zakola robi szum 22, 7 i 4 km.
    const S = F.splyw(m, piksel, vec2(n22.mul(2600).add(n7.mul(1100)).add(drobne.x.mul(900)), dot(w22.xyz, m.E).mul(22000 * 900).add(w7.x.mul(7400 * 420)).add(drobne.y.mul(520))), sucho.mul(odw(smoothstep(0.85, 0.98, gorzysto))));
    const koryto = S.koryto.mul(sucho).mul(odw(smoothstep(82, 86, abs(m.uv.y.sub(0.5)).mul(180)))).mul(odw(gorzysto.mul(0.85))).toVar(), rownina = S.pas.mul(sucho).mul(odw(smoothstep(0.02, 0.07, stokPomiaru))).toVar();
    const e = h.sub(DAWNE_MORZE).toVar(), szer = abs(m.uv.y.sub(0.5)).mul(180).toVar(), rowno = odw(smoothstep(0.006, 0.022, stokPomiaru)).toVar();
    // Szum granic: plamy lądu mają ostre, postrzępione brzegi na każdej skali, którą widać.
    const rwany = n60.mul(0.5).add(n22.mul(0.42)).add(drobne.x.mul(0.36)).add(drobne.y.mul(0.28)).add(drobne.z.mul(0.2)).toVar();
    const ziarno = drobne.y.mul(0.4).add(drobne.z.mul(0.5)).add(drobne.w.mul(0.45)).toVar();

    // ── Formy ──
    const prow = D.prowincje(vec2(fract(m.uv.x.add(dot(w520.xyz, m.E).mul(520000 * 0.0085).add(dot(w170.xyz, m.E).mul(170000 * 0.005)))), clamp(m.uv.y.add(dot(w520.xyz, m.N).mul(520000 * 0.013).add(dot(w170.xyz, m.N).mul(170000 * 0.008))), 0, 1))).toVar();
    const pustynia = smoothstep(0.2, 0.8, prow.y.add(n520.mul(0.16)).add(n170.mul(0.3)).add(rwany.mul(0.26)).add(smoothstep(1800, 3600, e).mul(0.3))).mul(odw(naDnie)).toVar();
    const suchy = sucho.mul(smoothstep(0, 20, h)).toVar(), poziomPanwi = S.panew.add(n7.mul(9)).add(drobne.y.mul(4)).toVar();
    const panew = max(odw(smoothstep(-0.7, 0.7, poziomPanwi)), basen.mul(smoothstep(-0.5, -0.1, n22.add(n60)))).mul(suchy).toVar();
    const uskok = float(0).toVar(), wulkan = float(0).toVar(), krater = float(0).toVar(), wydma = float(0.3).toVar(), piaski = float(0).toVar(), szczelina = float(0).toVar(), plyta2 = float(0.5).toVar();
    const doloz = (f, ile) => { h.addAssign(f.h.mul(ile)); g.addAssign(f.g.mul(ile)); };
    // Formy tylko na suchym: próg uskoku pod wodą robiłby wyspy.
    const dnoWolne = naDnie.mul(odw(panew)).mul(rusza).mul(smoothstep(60, 420, h)).toVar();
    If(dnoWolne.mul(wchodzi(20000, piksel)).greaterThan(0.02), () => {
      const os = vec3(...OS_DNA), Pu = m.P.add(vec3(n60, n22.mul(0.4), n60.negate()).mul(6000)).toVar(), w = dnoWolne.mul(odw(rownina.mul(0.8))).toVar();
      t.seria([[64000, 1, 520, 0.62], [23000, 4, 210, 0.5]], (l, i, wys, ile) => { const u = F.uskoki(m, Pu, l, i, wys, ile, os, piksel); doloz(u, w); uskok.assign(max(uskok, u.linia.mul(w))); });
      const pole = smoothstep(0.08, 0.2, n170.add(n60.mul(0.5))).mul(w).toVar();
      If(pole.greaterThan(0.02), () => { t.seria([[21000, 2, 0.2], [6500, 5, 0.1]], (l, i, ile) => { const c = F.stozki(m, m.P, l, i, ile, n7.mul(0.34).add(drobne.x.mul(0.26)).add(drobne.y.mul(0.16))); doloz(c, pole); wulkan.assign(max(wulkan, c.maska.mul(pole))); krater.assign(max(krater, c.krater.mul(pole))); }); });
    });
    const lod = smoothstep(0.42, 0.56, cechy.y.add(rwany.mul(0.14))).toVar();
    // Wydmy: pustynie lądów i płaty nawianego mułu na równinach dna. Na lądolodzie te same grzbiety układa wiatr w śniegu.
    piaski.assign(max(pustynia.mul(smoothstep(-0.05, 0.12, n170.mul(0.6).add(n60.mul(0.7)))), naDnie.mul(smoothstep(0.06, 0.2, n60.mul(0.75).sub(n170.mul(0.45)).add(n22.mul(0.22)).sub(0.06)))).mul(rowno).mul(smoothstep(30, 160, h)).mul(odw(panew)).mul(odw(wulkan)).mul(odw(koryto)).mul(odw(rownina.mul(0.7))));
    const zaspy = max(piaski, lod.mul(rowno).mul(0.55)).toVar();
    If(zaspy.mul(wchodzi(3400, piksel)).greaterThan(0.02), () => {
      const Pw = m.P.add(w60.xyz.mul(60000 * 2600)).toVar();
      wydma.assign(0);
      t.seria([[2700, 2, 150, 0.7], [1050, 4, 38, 0.3]], (l, i, wys, udzial) => { const a = F.wydmy(m, Pw, l, i, wys, piksel); doloz(a, zaspy); wydma.addAssign(a.grzbiet.mul(udzial)); });
    });
    // Spękania: panwie i gliniaste równiny, które wysychały ostatnie.
    const glina = max(panew, naDnie.mul(rowno).mul(suchy).mul(odw(piaski)).mul(smoothstep(0.13, 0.23, n22.mul(0.6).sub(n60.mul(0.5)).add(n170.mul(0.3))))).mul(odw(koryto)).mul(odw(wulkan)).toVar();
    If(glina.mul(wchodzi(6200, piksel)).greaterThan(0.02), () => {
      const m2 = { ...m, P: m.P.add(vec3(n7, n22, n7.negate()).mul(700)).add(vec3(drobne.x, drobne.y, drobne.x.negate()).mul(1300)).add(vec3(drobne.z, drobne.z.negate(), drobne.y).mul(420)) }, suma = float(0).toVar();
      t.seria([[5200, 3, 0.75, 0.6], [1500, 5, 0.7, 0.4]], (l, ziarno, sila, udzial) => { const a = F.spekania(m2, l, piksel, float(ziarno)); szczelina.assign(max(szczelina, a.szczelina.mul(sila).mul(glina))); suma.addAssign(a.plyta.mul(udzial)); });
      // Pełne tylko na solniskach. Na glinie z orbity zostaje ślad: mocna siatka wyglądała jak pęknięta szyba.
      const naSoli = panew.mul(0.78).add(0.22).toVar(); szczelina.mulAssign(naSoli);
      plyta2.assign(mix(0.5, suma, glina.mul(naSoli)));
    });
    const kto = D.kto(m.uv).toVar(), szumy = vec3(n22, drobne.x, n60), L = Z.linie(m).toVar(), K = Z.kopalnia(m, kto, piksel, szumy), M = Z.metropolia(m, kto, piksel, szumy, L.x);
    const kop = K.maska.mul(suchy).toVar(), miasto = M.maska.mul(suchy).mul(odw(smoothstep(170, 420, sigma).mul(0.8))).toVar();
    // Dno odkrywki nie zmienia poziomu, bo wody w niej nie ma: głębię widać po ścianach.
    g.assign(mix(g, K.g, kop));
    const stromo = length(g).toVar();

    // Ląd czy dawne dno: z samego pomiaru. Drobny szum na płyciźnie przy progu rozsypywał brzeg w koraliki.
    const eBrzegu = baza.x.sub(DAWNE_MORZE).add(n22.mul(10)).add(n60.mul(8)).add(drobne.x.mul(3)).add(drobne.y.mul(1.4)).toVar();
    // Na równinie kilka metrów różnicy to dziesiątki kilometrów, więc brzeg o stałej szerokości w metrach wysokości był tam rozmytą plamą.
    const ostrosc = clamp(stokPomiaru.mul(piksel).mul(3).add(1), 1, 9).toVar();

    // ── Dawny ląd ──
    const las = smoothstep(0.4, 0.56, prow.x.add(n520.mul(0.3)).add(n170.mul(0.36)).add(rwany.mul(0.36)).add(garb.mul(0.09)).add(plyta.mul(0.1)).add(zleb.mul(-0.05)).sub(smoothstep(1500, 3200, e).mul(0.5))).toVar();
    // Gleba: łagodne przejście i na nim postrzępione płaty wywianej ziemi z ostrym brzegiem.
    const gleba = n22.mul(0.5).add(rwany.mul(0.5)).add(n520.mul(0.3)).add(garb.mul(0.45)).add(plyta.mul(0.35)).toVar();
    const lad = mix(P3('step'), P3('stepCiemny'), smoothstep(-0.55, 0.6, gleba).mul(0.55).add(smoothstep(-0.03, 0.07, gleba.add(ziarno.mul(0.5)).sub(0.04)).mul(0.45))).toVar();
    lad.assign(mix(lad, mix(P3('piasek'), P3('piasekCiemny'), smoothstep(-0.25, 0.65, rwany.mul(0.6).add(n170.mul(0.7)).add(ostro.mul(0.3)).add(garb.mul(0.4)).add(plyta.mul(0.3)))), pustynia));
    lad.assign(mix(lad, P3('lateryt').mul(rwany.mul(0.3).add(1)), prow.z.mul(0.75)));
    lad.assign(mix(lad, mix(P3('las'), P3('lasJasny'), smoothstep(-0.2, 0.55, ziarno.add(zleb.mul(0.16)).add(garb.mul(0.3)))), las));
    lad.assign(mix(lad, P3('tundra'), smoothstep(61, 70, szer.add(n60.mul(5)).add(rwany.mul(4))).mul(0.8)));
    lad.assign(mix(lad, P3('skala'), max(smoothstep(0.1, 0.34, stokPomiaru.add(ziarno.mul(0.05))).mul(0.6), smoothstep(2300, 4300, e.add(rwany.mul(500))).mul(0.45))));
    // Dna dolin zasypane pyłem, grzbiety wywiane. Suche koryta są jaśniejsze od puszczy i stepu.
    lad.mulAssign(gran.mul(-0.1).add(garb.mul(-0.1)).add(plyta.mul(-0.05)).add(zleb.mul(-0.1)).add(ziarno.mul(0.16)).add(n60.mul(0.12)).add(1));
    // Z daleka drobne koryta są węższe od piksela: puszcza przejmuje ich średnią jasność.
    lad.mulAssign(smoothstep(900, 11000, piksel).mul(las).mul(0.15).add(1));
    lad.assign(mix(lad, mix(lad, P3('korytoLadu'), 0.45), rownina.mul(0.4)));
    lad.assign(mix(lad, P3('korytoLadu'), koryto.mul(smoothstep(6, 17, S.przeplyw).mul(0.44).add(0.3))));

    // ── Dawne dno: osady jak w prawdziwych oceanach ──
    const gl = max(e.negate(), 0).toVar(), dno = mix(P3('szelfJasny'), P3('szelf'), smoothstep(10, 170, gl.add(rwany.mul(60)))).toVar();
    dno.assign(mix(dno, P3('stok'), smoothstep(180, 1500, gl.add(n22.mul(120)))));
    dno.assign(mix(dno, P3('mul'), smoothstep(1700, 2900, gl)));
    const ccd = n520.mul(620).add(n170.mul(520)).add(n60.mul(260)).add(4430).toVar();
    dno.assign(mix(dno, P3('wapien'), smoothstep(2100, 3100, gl).mul(odw(smoothstep(ccd.sub(500), ccd.add(250), gl))).mul(0.85)));
    dno.assign(mix(dno, P3('il'), smoothstep(ccd.sub(380), ccd.add(520), gl).mul(0.85)));
    dno.assign(mix(dno, P3('krzemion'), smoothstep(48, 62, szer).mul(smoothstep(2000, 3200, gl)).mul(0.8)));
    dno.assign(mix(dno, P3('bazalt'), max(max(smoothstep(0.05, 0.2, stokPomiaru.add(ziarno.mul(0.03))).mul(smoothstep(900, 2200, gl)).mul(0.72), wulkan.mul(ziarno.mul(0.5).add(n7.mul(0.4)).add(0.5).clamp(0.15, 0.8))), uskok.mul(0.5))));
    dno.mulAssign(garb.mul(-0.14).add(zleb.mul(-0.2)).add(n170.mul(0.16)).add(n60.mul(0.2)).add(n22.mul(0.16)).add(ziarno.mul(0.1)).sub(krater.mul(0.45)).add(1).max(0.35));
    // Dwie warstwy osadu odsłonięte płatami o postrzępionym brzegu: wywiany pył i ciemniejsza skorupa pod nim.
    const warstwa = n22.mul(0.6).add(n60.mul(0.35)).add(n7.mul(0.55)).add(ziarno.mul(0.55)).toVar(), plaskie = rowno.mul(odw(piaski)).toVar();
    dno.mulAssign(smoothstep(-0.02, 0.05, warstwa.sub(0.07)).mul(0.15).sub(smoothstep(0.02, 0.09, warstwa.negate().sub(0.13)).mul(0.17)).mul(plaskie).add(1));
    // Glina ciemniejsza, nawiany piasek jaśniejszy, z grzbietami jeszcze jaśniejszymi.
    dno.mulAssign(glina.mul(-0.1).add(plyta2.sub(0.5).mul(0.3)).add(1));
    dno.assign(mix(dno, P3('osad').mul(wydma.sub(0.35).mul(0.55).add(0.86)), piaski.mul(0.6)));
    // Stożki i wstęgi osadów: rzeki, które spłynęły na dno, zostawiły jasny muł, a w nim koryto.
    const stozekOsadu = odw(smoothstep(0.62, 1, S.bok.div(n60.mul(3800).add(n22.mul(2900)).add(drobne.x.mul(1500)).add(drobne.y.mul(500)).add(1500).max(400).min(S.zasieg)))).mul(mix(1, 0.45, smoothstep(-0.5, -0.05, plyta))).mul(naDnie).mul(suchy).toVar();
    dno.assign(mix(dno, P3('lawica'), max(stozekOsadu.mul(0.34), rownina.mul(0.5))));
    dno.assign(mix(dno, P3('osad').mul(1.06), koryto.mul(0.85)));
    // Tak samo na dnie: jasne ścieki i grzbiety wydm węższe od piksela zostawiają swoją średnią.
    dno.mulAssign(smoothstep(1800, 6000, piksel).mul(0.02).add(1));
    // Dawna linia brzegowa: jasny pas plaży.
    dno.assign(mix(dno, P3('plaza'), odw(smoothstep(14, 70, abs(eBrzegu.add(26)))).mul(0.5)));
    // Krzywa wysokości wybrzusza się nad stromym klifem. Okolica 10 km odróżnia taki brzeg płycizny od prawdziwego lądu.
    const nadMorzem = smoothstep(ostrosc.oneMinus().add(3), ostrosc.add(4), eBrzegu).mul(smoothstep(-520, -200, okolica(1).sub(DAWNE_MORZE))).toVar(), barwa = mix(dno, lad, nadMorzem).toVar();
    barwa.mulAssign(pustynia.mul(wydma.sub(0.35)).mul(piaski).mul(0.4).add(1));

    // Panew solna: ostry brzeg, płyty soli ze szczelinami, dawne linie wody nad brzegiem. Róż i pomarańcz solanki przy samej wodzie.
    const linie = [7, 17, 31].map(k => odw(smoothstep(0.5, 1.5, abs(poziomPanwi.sub(k))))).reduce((a, b) => max(a, b)).mul(suchy).mul(wchodzi(4000, piksel)).toVar();
    barwa.assign(mix(barwa, P3('plaza'), linie.mul(0.5).mul(odw(panew))));
    barwa.assign(mix(barwa, P3('sol').mul(plyta2.sub(0.5).mul(0.22).add(1)), panew.mul(0.86)));
    const nadLustrem = h.add(rwany.mul(110)).toVar(), przyWodzie = odw(smoothstep(106, 200, nadLustrem)).mul(rusza).mul(smoothstep(-0.05, 0.3, n22.add(n60.mul(0.6)))).mul(naDnie).toVar();
    const sol = odw(smoothstep(150, 330, nadLustrem)).mul(rowno.mul(0.7).add(0.3)).mul(smoothstep(-0.12, 0.16, n60.add(drobne.x.mul(0.5)).add(n22.mul(0.5)))).mul(naDnie).toVar();
    barwa.assign(mix(barwa, P3('sol').mul(ziarno.mul(0.12).add(0.94)), sol.mul(0.75)));
    barwa.assign(mix(barwa, mix(P3('roz'), P3('poma'), smoothstep(0, 0.3, drobne.x.add(n22.mul(0.5)))), przyWodzie.mul(0.6)));
    barwa.mulAssign(odw(szczelina.mul(0.36)));

    // ── Śnieg gór i lądolody ──
    const granica = odw(smoothstep(26, 72, szer).mul(0.86)).mul(5400).toVar();
    // Śnieg trzyma się wysokości i strony zbocza: od bieguna schodzi niżej, od równika wyżej, a ze stromych ścian się osuwa. Kształtu żlebów nie powtarza.
    const strona = clamp(baza.z.negate().mul(T.sign(m.uv.y.sub(0.5))).mul(3.2), -1, 1).toVar();
    // Z daleka średnia wysokość piksela gubi szczyty, a śnieg leży właśnie na nich.
    const snieg = smoothstep(-230, 330, baza.x.sub(DAWNE_MORZE).add(sigma.mul(0.75).mul(smoothstep(2500, 9000, piksel))).add(strona.mul(420)).add(garb.mul(160)).add(n22.mul(260)).add(n7.mul(200)).add(ziarno.mul(110)).sub(granica)).mul(odw(smoothstep(0.5, 1.05, stromo).mul(0.7))).mul(smoothstep(0, 200, e)).toVar();
    barwa.assign(mix(barwa, P3('snieg'), snieg.mul(0.88)));
    // Pył osiada w smugach wzdłuż spadku lodu, a na brzegu lądolodu odsłania się stary, brudny lód.
    const smugi = smoothstep(0.02, 0.4, n22.mul(0.6).add(drobne.x.mul(0.35)).add(n170.mul(0.5)).add(wydma.sub(0.3).mul(0.25))).mul(0.22), brzegLodu = odw(smoothstep(0.55, 0.86, cechy.y.add(rwany.mul(0.12)))).mul(0.75);
    barwa.assign(mix(barwa, mix(P3('lod'), P3('lodBrudny'), max(smugi, brzegLodu)), lod));

    // ── Przemysł ──
    const wolne = odw(lod).toVar();
    const gruz = mix(mix(P3('gruzCiemny'), P3('gruz'), smoothstep(0.15, 0.5, M.blok)), P3('gruzJasny'), smoothstep(0.62, 0.92, M.blok)).mul(odw(M.ulice.mul(0.3)));
    barwa.assign(mix(barwa, gruz.mul(0.76).add(barwa.mul(0.2)), miasto.mul(wolne).mul(M.gestosc.mul(0.4).add(0.45))));
    // Pola Żniwiarzy: miasto znikło, została ubita ziemia w pasach po przejazdach.
    barwa.assign(mix(barwa, mix(P3('gruzCiemny'), P3('korytoLadu'), 0.62).mul(M.pasy.mul(0.2).add(1)), M.pokos.mul(suchy).mul(wolne).mul(0.8)));
    barwa.assign(mix(barwa, mix(P3('odkrCiemna'), P3('odkrJasna'), smoothstep(-0.8, 0.7, K.jasno)).mul(ziarno.mul(0.12).add(1)), kop.mul(wolne).mul(0.88)));
    barwa.assign(mix(barwa, mix(P3('stawOchra'), P3('stawMiedz'), smoothstep(-0.1, 0.1, n60)), K.staw.mul(suchy).mul(0.8)));
    const linia = (odl, szer) => { const w = max(piksel.mul(0.8), szer).toVar(); return odw(smoothstep(w.mul(0.5), w.mul(1.4), odl)).mul(min(float(szer).div(w).mul(1.7), 1)).mul(suchy).mul(wolne).mul(odw(kop.mul(0.7))); };
    const droga = linia(L.x.add(drobne.y.mul(220)), 260).toVar(), rura = linia(L.y, 210).toVar(), cienRury = linia(abs(L.y.sub(330)), 190);
    barwa.assign(mix(barwa, P3('droga'), droga.mul(0.62)));
    barwa.mulAssign(odw(cienRury.mul(0.3))); barwa.assign(mix(barwa, P3('rura'), rura.mul(0.85)));

    // ── Szczątkowe morza ──
    const rozmycie = max(stromo.mul(piksel).mul(0.7), 3), woda = smoothstep(rozmycie.negate(), rozmycie, h.negate()).toVar();
    const glebia = max(h.negate(), cechy.w.mul(6000).mul(smoothstep(20, 118, h.negate()))).toVar();
    const ton = mix(P3('plytka'), P3('srednia'), smoothstep(6, 230, glebia.add(rwany.mul(60)))).toVar();
    ton.assign(mix(ton, P3('gleboka'), smoothstep(300, 1700, glebia)));
    ton.mulAssign(n22.mul(0.1).add(n60.mul(0.14)).add(1));
    barwa.assign(mix(barwa, ton, woda));
    g.subAssign(S.brzeg.mul(naDnie.mul(0.05).add(0.05)).mul(sucho)); g.mulAssign(odw(woda));
    // Cień rzucany przez grzbiety, z pomiaru w stronę Słońca. Woda i równiny go nie potrzebują.
    // Cień rzucany osobno od barwy: przy gruncie rzuca go już teren silnika, więc nakłada go dopiero odbiorca (`zCieniem`).
    const cien = t.cien(m, siatka.x, piksel, gorzysto).mul(0.62).mul(odw(woda)).toVar();
    // Światło dostaje rzeźbę przewyższoną jak na dzisiejszym globie, ale drobne strome formy nie mogą zamienić gór w krosty.
    return { m, barwa: max(barwa, 0.002), cien, woda, nachylenie: g.mul(PRZEWYZSZENIE).div(length(g).mul(mix(2.4, 1.7, gorzysto)).add(1)), h, lod, suchy, piksel, miasto, jasnoMiasta: M.jasno.mul(suchy).mul(wolne), gestosc: M.gestosc, losMiasta: M.blok, droga, ziarno, n22,
      kopalnia: K.swiatla.mul(suchy).mul(wolne) };
  }

  /** Światła nocy w jednostkach dawnej mapy nocy: żywe dzielnice i arterie, huty, front odkrywek, drogi z przerwami. */
  function noc(w) {
    const sod = w.jasnoMiasta.mul(0.95).add(w.droga.mul(smoothstep(-0.22, 0.1, w.n22.add(w.ziarno.mul(0.6))).mul(0.75).add(0.25)).mul(0.5)).add(w.kopalnia.mul(0.8));
    const huta = smoothstep(0.93, 0.99, w.losMiasta).mul(w.miasto).mul(0.9), biel = w.gestosc.mul(w.gestosc).mul(w.gestosc).mul(w.jasnoMiasta).mul(0.22);
    // Z daleka całe miasto to kilka pikseli. Punkt światła widać mimo to, więc im większy piksel, tym mocniej świeci.
    return vec3(...NOC.sod).mul(sod).add(vec3(...NOC.huta).mul(huta)).add(vec3(...NOC.biel).mul(biel)).mul(smoothstep(1800, 9000, w.piksel).mul(0.9).add(1));
  }
  return { grunt, noc, teren: t };
}
