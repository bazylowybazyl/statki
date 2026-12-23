// Ziemia z orbity i z bliska: czy to ta sama planeta. To samo miejsce z dziewięciu wysokości prosto w dół, plansza i liczby.
//
//   node scripts/webgpu/ziemia-ciaglosc.mjs [--out .tmp/ziemia-ciaglosc] [--miejsca pampa,andy,…] [--wysokosci 1500,500,…]
//     [--chmury pampa,sahara,…] [--wiatr -158.7:5.1] [--query zBliska=dawna] [--width 960 --height 540] [--klatki 8] [--godzina 10]
//
// Miejsce może być punktem `długość:szerokość[:godzina]`. Liczby są bez chmur, bo mierzymy grunt. `--chmury` dokłada w tym samym
// uruchomieniu serię z chmurami dla podanych miejsc (`plansza-chmury.png`).
// Para sąsiednich wysokości porównuje ten sam kawałek ziemi (kadr niższej) po rozmyciu do 10 km: średnia jasność i barwa,
// kontrast plam i zgodność ich kształtu. Liczby są z barw ekranu (sRGB), `lin` to ta sama jasność w świetle liniowym.
// `--wiatr` — to samo miejsce z 500 i 140 km w odstępie 10 minut zegara chmur: chmury globu i silnika mają odpłynąć o tyle samo.
// Kryterium: jasność do 5%, barwa do 3%. Kod 1 przy błędzie konsoli, GPU albo pipeline'ie w klatce, nie przy przekroczeniu.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { attachLogs, evaluate, parseArgs, screenshotPng, startChrome, startVite, waitFor } from './wspolne.mjs';
import { readPng, writePng } from './png.mjs';

// Dzienna godzina słoneczna miejsca jak w demie: 12 = Słońce najwyżej.
export const MIEJSCA = {
  pampa: [-62, -33], andy: [-68, -24], brazylia: [-47, -20], sahara: [2, 25], himalaje: [86.6, 28.2],
  il: [-52, 24], szelf: [-83.5, 27], solnisko: [-11.9, 38.1], morze: [-81.5, 18.6], lod: [-40, 72], gryz: [22.5, 2.6],
  odkrywka: [-111, 38], noc: [-74, 40.7, 23.5]
};
const args = parseArgs(), out = args.out || '.tmp/ziemia-ciaglosc', W = Number(args.width || 960), H = Number(args.height || 540);
const nazwy = args.miejsca ? args.miejsca.split(',') : Object.keys(MIEJSCA);
const wysokosci = (args.wysokosci || '1500,500,300,240,190,140,90,45,18').split(',').map(Number);
const POLE = 2 * Math.tan(25 * Math.PI / 180);
mkdirSync(out, { recursive: true });

const nazwaPliku = (n, km) => `${n.replaceAll(':', '_')}-${String(km).padStart(4, '0')}km.png`;
const lin = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });

/** Środkowy kawałek kadru o wysokości `km` kilometrów, rozmyty do 10 km, w siatce 64 × 36: [r, g, b, jasność liniowa]. */
function kawalek(png, kadrKm, km) {
  const nx = 64, ny = 36, wys = png.height * km / kadrKm, szer = wys * 16 / 9, pola = [0, 1, 2, 3].map(() => new Float32Array(nx * ny));
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const x0 = (png.width - szer) / 2 + szer * x / nx, y0 = (png.height - wys) / 2 + wys * y / ny, x1 = x0 + szer / nx, y1 = y0 + wys / ny;
    let n = 0; const s = [0, 0, 0, 0];
    for (let j = Math.floor(y0); j < Math.max(Math.floor(y0) + 1, y1); j++) for (let i = Math.floor(x0); i < Math.max(Math.floor(x0) + 1, x1); i++) {
      const k = 4 * (Math.min(png.height - 1, Math.max(0, j)) * png.width + Math.min(png.width - 1, Math.max(0, i))), d = png.data;
      s[0] += d[k]; s[1] += d[k + 1]; s[2] += d[k + 2]; s[3] += 0.2126 * lin[d[k]] + 0.7152 * lin[d[k + 1]] + 0.0722 * lin[d[k + 2]]; n++;
    }
    for (let c = 0; c < 4; c++) pola[c][y * nx + x] = s[c] / n / (c < 3 ? 255 : 1);
  }
  const sigma = 10 / 2.355 / (km / ny), r = Math.ceil(2.5 * sigma), w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-(((i - r) / sigma) ** 2) / 2));
  const rozmyj = (a, dx, dy) => { const b = new Float32Array(a.length); for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    let s = 0, m = 0; for (let i = -r; i <= r; i++) { const X = x + i * dx, Y = y + i * dy; if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue; s += a[Y * nx + X] * w[i + r]; m += w[i + r]; }
    b[y * nx + x] = s / m; } return b; };
  return pola.map(a => rozmyj(rozmyj(a, 1, 0), 0, 1));
}
const srednia = a => a.reduce((s, v) => s + v, 0) / a.length;
function porownaj(a, b, kmA, kmB) {
  const A = kawalek(a, kmA * POLE, kmB * POLE), B = kawalek(b, kmB * POLE, kmB * POLE);
  const mA = A.map(srednia), mB = B.map(srednia), jA = 0.299 * mA[0] + 0.587 * mA[1] + 0.114 * mA[2], jB = 0.299 * mB[0] + 0.587 * mB[1] + 0.114 * mB[2];
  const udzial = m => m.slice(0, 3).map(v => v / Math.max(1e-6, m[0] + m[1] + m[2])), uA = udzial(mA), uB = udzial(mB);
  const luma = P => P[0].map((v, i) => 0.299 * v + 0.587 * P[1][i] + 0.114 * P[2][i]), lA = luma(A), lB = luma(B), n = lA.length;
  let sa = 0, sb = 0, sab = 0; for (let i = 0; i < n; i++) { const p = lA[i] - jA, q = lB[i] - jB; sa += p * p; sb += q * q; sab += p * q; }
  const zaokr = (v, k = 1) => +v.toFixed(k);
  return { jasnosc: zaokr(100 * (jB / Math.max(1e-6, jA) - 1)), lin: zaokr(100 * (mB[3] / Math.max(1e-6, mA[3]) - 1)),
    barwa: zaokr(100 * Math.max(...uA.map((v, i) => Math.abs(uB[i] / Math.max(1e-6, v) - 1)))),
    kontrast: [zaokr(100 * Math.sqrt(sa / n) / Math.max(1e-6, jA)), zaokr(100 * Math.sqrt(sb / n) / Math.max(1e-6, jB))], ksztalt: zaokr(sab / Math.sqrt(sa * sb + 1e-12), 2) };
}
/** Przesunięcie samych chmur [km] między kadrami `a` i `b`: korelacja kadrów z odjętym gruntem, w siatce co 4 piksele. */
function przesuniecie(grunt, a, b, kmNaPx) {
  const k = 4, w = Math.floor(W / k), h = Math.floor(H / k), zakres = Math.ceil(30 / (kmNaPx * k));
  const pole = png => { const f = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { const q = 4 * ((y * k + j) * W + x * k + i); s += png.data[q] - grunt.data[q]; } f[y * w + x] = s; } return f; };
  const A = pole(a), B = pole(b); let naj = -2, gdzie = [0, 0];
  for (let dy = -Math.min(zakres, h >> 1); dy <= Math.min(zakres, h >> 1); dy++) for (let dx = -Math.min(zakres, w >> 1); dx <= Math.min(zakres, w >> 1); dx++) {
    let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let y = Math.max(0, -dy); y < Math.min(h, h - dy); y += 2) for (let x = Math.max(0, -dx); x < Math.min(w, w - dx); x += 2) { const p = A[y * w + x], q = B[(y + dy) * w + x + dx]; n++; sa += p; sb += q; saa += p * p; sbb += q * q; sab += p * q; }
    const r = (sab - sa * sb / n) / Math.sqrt((saa - sa * sa / n) * (sbb - sb * sb / n) + 1e-9);
    if (r > naj) { naj = r; gdzie = [dx, dy]; }
  }
  return { wschod: +(gdzie[0] * k * kmNaPx).toFixed(1), polnoc: +(-gdzie[1] * k * kmNaPx).toFixed(1), zgodnosc: +naj.toFixed(2) };
}
const pary = rzad => wysokosci.slice(1).map((km, i) => ({ km: `${wysokosci[i]}→${km}`, ...porownaj(rzad[i], rzad[i + 1], wysokosci[i], km) }));
/** Plansza: wiersz = miejsce, kolumna = wysokość malejąco. */
function plansza(obrazy, plik) {
  const w = 320, h = 180, P = { width: w * wysokosci.length, height: h * obrazy.length, data: null };
  P.data = new Uint8Array(P.width * P.height * 4).fill(255);
  obrazy.forEach((rzad, r) => rzad.forEach((png, k) => { if (!png) return; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = png.width / w, sy = png.height / h, s = [0, 0, 0]; let n = 0;
    for (let j = Math.floor(y * sy); j < (y + 1) * sy; j++) for (let i = Math.floor(x * sx); i < (x + 1) * sx; i++) { const q = 4 * (j * png.width + i); for (let c = 0; c < 3; c++) s[c] += png.data[q + c]; n++; }
    const o = 4 * ((r * h + y) * P.width + k * w + x); for (let c = 0; c < 3; c++) P.data[o + c] = s[c] / n; } }));
  writePng(plik, P);
}

const raport = { miejsca: {}, bledy: [] };
let chrome, server, base, kod = 0, t0 = Date.now();
try {
  // Serwer po Chrome: kolejka trwa minuty, a Vite zna tylko pliki `public/` ze swojego startu.
  chrome = await startChrome({ width: W, height: H });
  t0 = Date.now();
  ({ server, base } = await startVite(Number(args.port || 5513)));
  const { cdp } = chrome, logi = await attachLogs(chrome), js = s => evaluate(cdp, s);
  await cdp.send('Page.navigate', { url: `${base}/dema/ziemia-proba.html?zrzut=1&czas=40&gryz=sredni&chmury=0${args.query ? '&' + args.query : ''}` });
  for (const kres = Date.now() + 90000; !await waitFor(cdp, 'window.__ziemia?.ready || window.__ziemia?.error || window.__ziemia?.bledy.length', 1500);)
    if (Date.now() > kres || logi.errors().length) throw Error('Demo nie wystartowało. ' + logi.errors().join('\n'));
  const blad = await js('window.__ziemia.error || window.__ziemia.bledy[0] || null');
  if (blad) throw Error(blad);
  raport.startMs = Date.now() - t0;
  await js("document.body.classList.add('bez-panelu')");
  const seria = async (n, przedrostek) => {
    const [lon, lat, godz] = MIEJSCA[n] ?? n.split(':').map(Number), rzad = [];
    for (const km of wysokosci) {
      await js(`__ziemia.view(${JSON.stringify({ lon, lat, wys: km * 1000, kurs: 0, odchylenie: 0, godzina: godz || Number(args.godzina || 10) })}); __ziemia.frames(${km < 100 ? 2 : 1} * ${Number(args.klatki || 8)})`);
      const plik = join(out, przedrostek + nazwaPliku(n, km));
      await screenshotPng(cdp, plik);
      rzad.push(readPng(plik));
    }
    return rzad;
  };
  const obrazy = [];
  for (const n of nazwy) {
    const rzad = await seria(n, '');
    obrazy.push(rzad);
    raport.miejsca[n] = pary(rzad);
  }
  plansza(obrazy, join(out, 'plansza.png'));
  if (args.chmury) {
    await js('__ziemia.ustaw({ chmury: 1 }); __ziemia.frames(20)');
    const zChmurami = [];
    raport.chmury = {};
    for (const n of args.chmury.split(',')) {
      const rzad = await seria(n, 'chmury-');
      zChmurami.push(rzad);
      raport.chmury[n] = pary(rzad);
    }
    plansza(zChmurami, join(out, 'plansza-chmury.png'));
  }
  if (args.wiatr) {
    const [lon, lat] = args.wiatr.split(':').map(Number);
    raport.wiatr = [];
    for (const km of [500, 140]) {
      const kadr = {};
      for (const [n, chmury, czas] of [['grunt', 0, 40], ['a', 1, 40], ['b', 1, 640]]) {
        await js(`__ziemia.ustaw({ chmury: ${chmury}, czas: ${czas} }); __ziemia.view(${JSON.stringify({ lon, lat, wys: km * 1000, kurs: 0, odchylenie: 0, godzina: 11 })}); __ziemia.frames(16)`);
        await screenshotPng(cdp, join(out, `wiatr-${km}km-${n}.png`));
        kadr[n] = readPng(join(out, `wiatr-${km}km-${n}.png`));
      }
      raport.wiatr.push({ km, ...przesuniecie(kadr.grunt, kadr.a, kadr.b, km * POLE / H) });
    }
    console.log('wiatr, 10 minut (oczekiwane ' + (15 * Math.cos(lat * Math.PI / 180)).toFixed(1) + ' km na wschód):', JSON.stringify(raport.wiatr));
  }
  raport.sync = await js('__ziemia.sync'); raport.bledy = [...logi.errors(), ...await js('__ziemia.bledy')];
  if (raport.bledy.length || raport.sync.length) kod = 1;
} catch (e) { raport.bledy.push(String(e.stack || e)); kod = 1; }
await chrome?.close(); await server?.close();
raport.ms = Date.now() - t0;
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
for (const [n, lista] of [...Object.entries(raport.miejsca), ...Object.entries(raport.chmury ?? {}).map(([n, l]) => ['z chmurami ' + n, l])]) console.log(n.padEnd(10), lista.map(p => `${p.km}: ${p.jasnosc}/${p.barwa}% k${p.kontrast.join('→')} r${p.ksztalt}`).join(' | '));
const zle = Object.values(raport.miejsca).flat().filter(p => Math.abs(p.jasnosc) > 5 || p.barwa > 3).length;
console.log(`${kod ? 'BŁĄD' : 'OK'} · ${Object.keys(raport.miejsca).length} miejsc, par poza kryterium ${zle}, ${Math.round(raport.ms / 1000)} s (start ${Math.round(raport.startMs / 1000)} s)`, raport.sync?.length ? 'pipeline: ' + raport.sync.join() : '', raport.bledy.slice(0, 5).join('\n').slice(0, 3000));
process.exit(kod);
