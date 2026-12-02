// Generator statków 3D, ETAP 1 (masy): NAKŁADKA MAS NA SPRITE I MIARY RZUTU. Czyste narzędzie Node (bez przeglądarki).
//
//   node scripts/webgpu/statki-3d-masy.mjs [--out .tmp/statki-3d/masy] [--skala 3] [--otwarcie 7] [--kafel 400x215]
//        [--wycinek x0,y0,x1,y1[,skala]]     dodatkowy obraz <out>/wycinek.png (zbliżenie jednego miejsca, px wzorca)
//
// Co robi:
//  1. buduje masy pancernika (`dema/statki-3d/gen/forma/masy.js`) i gniazda (`gniazda.js`) dla specyfikacji domyślnej;
//  2. rysuje mapę różnic miary (<out>/roznica.png) i rzuty mas na sprite'cie gry (`src/assets/ships/terranbattleship.png`) w skali --skala (≥ 2): obrysy
//     w barwie poziomu wierzchu, podpisy id, żółty kontur alfy po filtrze, gniazda — w KAFLACH lewej burty (górna połowa
//     sprite'a = wzór) + jeden obraz całości; pliki <out>/kafel-<kolumna>-<wiersz>.png, <out>/calosc.png;
//  3. liczy miary rzutu do <out>/miary.json i na wyjście:
//     - IoU sumy rzutów mas z alfą sprite'a,
//     - odchylenie obrysu zewnętrznego (średnie i największe, w j.) w obie strony,
//     - liczbę mas, ścian według pokrycia, uwagi budowniczego.
//
// JAK LICZONA JEST MIARA (żeby nie karała za osprzęt, którego masy nie opisują):
//  - WZÓR = lewa burta: tylko piksele py < oś (356,5). Sprite jest niesymetryczny (z sieci neuronowej), a masy prawej
//    burty to lustro lewej — porównanie z dolną połową sprite'a mierzyłoby niesymetrię obrazka, nie błąd mas.
//  - alfa > 127, potem OTWARCIE MORFOLOGICZNE kołem o promieniu --otwarcie px (erozja + dylatacja): znika wszystko
//    cieńsze niż 2 × promień — pojedyncze rury, lufy, wypustka wlotów na krawędzi skrzydła, dysza w osi rufy;
//  - PROSTOKĄTY OSPRZĘTU (tabela OSPRZET niżej; beczki silników liczone z gniazd MAIN) są wyłączone z obu zbiorów:
//    beczki silników i zespół działek na czole skrzydła są za grube na otwarcie, a to nie kadłub;
//  - masy ze znacznikiem `dziuraSprite` (rów z dnem tam, gdzie sprite ma przerwę na wylot) są wyłączone z IoU —
//    do OBRYSU zewnętrznego wchodzą (przerwa jest w środku okrętu, obrysu nie zmienia).
//  - obrys zewnętrzny = brzeg zbioru stykający się z tłem osiągalnym z ramki obrazu (bez brzegów dziur w środku).
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPng, writePng } from './png.mjs';
import { masyPancernika, statystykaPokrycia } from '../../dema/statki-3d/gen/forma/masy.js';
import { TABELA_PANCERNIKA_TN } from '../../dema/statki-3d/gen/forma/tabelaPancernikaTN.js';

const repo = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const arg = (nazwa, dom) => {
  const i = process.argv.indexOf('--' + nazwa);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : dom;
};
const OUT = resolve(repo, arg('out', '.tmp/statki-3d/masy'));
const SKALA = Math.max(2, Number(arg('skala', 3)) | 0);
const R_OTW = Math.max(0, Number(arg('otwarcie', 7)) | 0);
const [KAFEL_W, KAFEL_H] = String(arg('kafel', '400x215')).split('x').map(Number);

/** Osprzęt na sprite'cie, którego masy nie opisują (px wzorca: x0, y0, x1, y1) — wyłączony z miar. */
const OSPRZET = [
  { id: 'dzialka-czola-skrzydla', x0: 652, y0: 50, x1: 732, y1: 106, opis: 'zespół luf na dziobowej krawędzi skrzydła (broń, nie kadłub)' },
  { id: 'wystep-pawezy', x0: 24, y0: 326, x1: 43, y1: 388, opis: 'ciemny występ w osi pawęży (dysza / zaczep, 7 j.) — osprzęt rufy, nie bryła kadłuba' },
  { id: 'rura-cwiartka-skrzydlo', x0: 301, y0: 68, x1: 368, y1: 108, opis: 'rura łącząca ćwiartkę rufową ze skrzydłem razem z narożnikiem wcięcia, który zasłania (zrasta się z ramieniem — otwarcie jej nie zdejmuje, a obrysu pod nią nie widać)' },
];

// ───────────────────────────────────────────── czcionka 3 × 5 i rysowanie

const GLIFY = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111', '4': '101101111001001',
  '5': '111100111001111', '6': '111100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001111',
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '111101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101111011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', '-': '000000111000000', '.': '000000000000010', '_': '000000000000111', ' ': '000000000000000',
  ',': '000000000010100', ':': '000010000010000', '/': '001001010100100', '+': '000010111010000', '=': '000111000111000',
};
function nowy(w, h, tlo = [18, 18, 22]) {
  const im = { width: w, height: h, data: new Uint8Array(w * h * 4) };
  for (let i = 0; i < w * h; i++) { im.data[i * 4] = tlo[0]; im.data[i * 4 + 1] = tlo[1]; im.data[i * 4 + 2] = tlo[2]; im.data[i * 4 + 3] = 255; }
  return im;
}
function px(im, x, y, k, a = 255) {
  x |= 0; y |= 0;
  if (x < 0 || y < 0 || x >= im.width || y >= im.height) return;
  const i = (y * im.width + x) * 4, t = a / 255;
  im.data[i] = im.data[i] * (1 - t) + k[0] * t; im.data[i + 1] = im.data[i + 1] * (1 - t) + k[1] * t; im.data[i + 2] = im.data[i + 2] * (1 - t) + k[2] * t;
}
function linia(im, x0, y0, x1, y1, k, a = 255, grub = 1) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= n; i++) {
    const x = x0 + dx * i / n, y = y0 + dy * i / n;
    for (let j = 0; j < grub; j++) for (let q = 0; q < grub; q++) px(im, x + q - (grub >> 1), y + j - (grub >> 1), k, a);
  }
}
function tekst(im, x, y, s, k = [255, 255, 255], skala = 2, tlo = [0, 0, 0, 190]) {
  s = String(s).toUpperCase();
  const w = s.length * 4 * skala + skala, h = 7 * skala;
  if (tlo) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(im, x + i - skala, y + j - skala, tlo, tlo[3]);
  for (let c = 0; c < s.length; c++) {
    const g = GLIFY[s[c]] || GLIFY[' '];
    for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (g[r * 3 + q] === '1') {
      for (let j = 0; j < skala; j++) for (let i = 0; i < skala; i++) px(im, x + (c * 4 + q) * skala + i, y + r * skala + j, k);
    }
  }
  return w;
}
const szerTekstu = (s, skala = 2) => String(s).length * 4 * skala + skala;

/** Barwa poziomu wierzchu (pz): rowy fiolet → pokład zieleń → nadbudówki czerwień. */
function barwaPoziomu(m) {
  if (m.rola === 'row') return m.dziuraSprite ? [255, 60, 255] : [170, 90, 255];
  const p = m.pz;
  if (p < 0.5) return [60, 150, 255];
  if (p < 1.5) return [40, 210, 90];
  if (p < 2.25) return [240, 200, 30];
  if (p < 3.1) return [255, 130, 20];
  if (p < 4.1) return [255, 60, 40];
  return [255, 40, 160];
}

// ───────────────────────────────────────────── maski

function otworz(maska, W, H, r) {
  if (!(r > 0)) return maska.slice();
  const przes = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) przes.push([dx, dy]);
  const er = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!maska[y * W + x]) continue;
    let ok = 1;
    for (let i = 0; i < przes.length; i++) {
      const xx = x + przes[i][0], yy = y + przes[i][1];
      if (xx < 0 || yy < 0 || xx >= W || yy >= H || !maska[yy * W + xx]) { ok = 0; break; }
    }
    er[y * W + x] = ok;
  }
  const wy = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!er[y * W + x]) continue;
    for (let i = 0; i < przes.length; i++) {
      const xx = x + przes[i][0], yy = y + przes[i][1];
      if (xx >= 0 && yy >= 0 && xx < W && yy < H) wy[yy * W + xx] = 1;
    }
  }
  return wy;
}

/** Tło osiągalne z ramki obrazu (4-spójność) — do obrysu zewnętrznego. */
function tloZewnetrzne(maska, W, H) {
  const tlo = new Uint8Array(W * H);
  const stos = [];
  const wloz = (x, y) => { const i = y * W + x; if (!maska[i] && !tlo[i]) { tlo[i] = 1; stos.push(i); } };
  for (let x = 0; x < W; x++) { wloz(x, 0); wloz(x, H - 1); }
  for (let y = 0; y < H; y++) { wloz(0, y); wloz(W - 1, y); }
  while (stos.length) {
    const i = stos.pop(), x = i % W, y = (i / W) | 0;
    if (x > 0) wloz(x - 1, y); if (x < W - 1) wloz(x + 1, y); if (y > 0) wloz(x, y - 1); if (y < H - 1) wloz(x, y + 1);
  }
  return tlo;
}

/** Piksele zbioru stykające się z tłem zewnętrznym: [x, y][]. */
function obrysZewnetrzny(maska, W, H, filtr) {
  const tlo = tloZewnetrzne(maska, W, H);
  const pkt = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!maska[y * W + x] || (filtr && !filtr(x, y))) continue;
    const t = (x > 0 && tlo[y * W + x - 1]) || (x < W - 1 && tlo[y * W + x + 1]) || (y > 0 && tlo[(y - 1) * W + x]) || (y < H - 1 && tlo[(y + 1) * W + x])
      || x === 0 || y === 0 || x === W - 1 || y === H - 1;
    if (t) pkt.push([x, y]);
  }
  return pkt;
}

function odleglosci(A, B) {
  let suma = 0, max = 0, gdzie = null;
  for (let i = 0; i < A.length; i++) {
    const ax = A[i][0], ay = A[i][1];
    let d2 = Infinity;
    for (let j = 0; j < B.length; j++) {
      const dx = B[j][0] - ax, dy = B[j][1] - ay, d = dx * dx + dy * dy;
      if (d < d2) d2 = d;
    }
    const d = Math.sqrt(d2);
    suma += d;
    if (d > max) { max = d; gdzie = A[i]; }
  }
  return { srednia: A.length ? suma / A.length : 0, max, gdzie, n: A.length };
}

// ───────────────────────────────────────────── dane

const wz = TABELA_PANCERNIKA_TN.wzorzec;
const sprite = readPng(resolve(repo, wz.plik));
const W = sprite.width, H = sprite.height;
if (W !== wz.szer || H !== wz.wys) throw new Error(`sprite ${W} × ${H} nie zgadza się z wzorcem tabeli ${wz.szer} × ${wz.wys}`);
const { masy, uwagi, spec, poziomy } = masyPancernika();
const sx = spec.L / wz.szer, sy = spec.W / wz.wys;
const naPx = (p) => [wz.srodekX + p[0] / sx, wz.osY - p[1] / sy];

let gniazda = [];
try {
  const mod = await import('../../dema/statki-3d/gen/forma/gniazda.js');
  gniazda = mod.gniazdaPancernika(spec, masy).gniazda;
} catch (e) {
  if (!/Cannot find module|ERR_MODULE_NOT_FOUND/.test(String(e && (e.code || e.message)))) throw e;
}

// rastry
const rzuty = masy.map((m) => m.obrys.map(naPx));
function rasteryzuj(wielokaty) {
  const maska = new Uint8Array(W * H);
  for (const w of wielokaty) {
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (const p of w) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    x0 = Math.max(0, Math.floor(x0)); x1 = Math.min(W - 1, Math.ceil(x1)); y0 = Math.max(0, Math.floor(y0)); y1 = Math.min(H - 1, Math.ceil(y1));
    let znak = 0;
    for (let i = 0; i < w.length; i++) { const a = w[i], b = w[(i + 1) % w.length]; znak += a[0] * b[1] - b[0] * a[1]; }
    const s = znak > 0 ? 1 : -1;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      let w_srodku = true;
      for (let i = 0; i < w.length && w_srodku; i++) {
        const a = w[i], b = w[(i + 1) % w.length];
        if (s * ((b[0] - a[0]) * (cy - a[1]) - (b[1] - a[1]) * (cx - a[0])) < 0) w_srodku = false;
      }
      if (w_srodku) maska[y * W + x] = 1;
    }
  }
  return maska;
}
const dolneNaGorze = masy.filter((m) => m.na);                  // wieża: rzut zawiera się w masie pod spodem
const maskaMas = rasteryzuj(rzuty.filter((_, i) => !masy[i].na));
const maskaDziur = rasteryzuj(rzuty.filter((_, i) => masy[i].dziuraSprite));

const alfa = new Uint8Array(W * H);
for (let i = 0; i < W * H; i++) alfa[i] = sprite.data[i * 4 + 3] > 127 ? 1 : 0;
const alfaOtw = otworz(alfa, W, H, R_OTW);

// prostokąty osprzętu: tabela + beczki silników MAIN z gniazd (od wylotu do kotwicy na kadłubie, ± promień)
const wylaczone = OSPRZET.map((o) => ({ ...o }));
for (const g of gniazda) {
  if (g.typ !== 'main') continue;
  const a = naPx([g.x, g.y]), k = naPx(g.kotwica ? [g.kotwica[0], g.kotwica[1]] : [g.x + 2 * g.r, g.y]);
  const r = g.r / sy + 4;
  wylaczone.push({ id: g.id, x0: Math.min(a[0], k[0]) - 26, y0: a[1] - r, x1: Math.max(a[0], k[0]) + 2, y1: a[1] + r, opis: 'beczka silnika MAIN (osprzęt)' });
}
const wOsprzecie = (x, y) => {
  for (const o of wylaczone) if (x >= o.x0 && x <= o.x1 && y >= o.y0 && y <= o.y1) return true;
  return false;
};
const Y_OSI = Math.floor(wz.osY);                                  // wiersze 0 … Y_OSI − 1 = lewa burta
const wMierze = (x, y) => y < Y_OSI && !wOsprzecie(x, y);

// IoU (lewa burta, bez osprzętu, bez mas-dziur)
let czescWspolna = 0, suma = 0, tylkoSprite = 0, tylkoMasy = 0;
for (let y = 0; y < Y_OSI; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x;
  if (wOsprzecie(x, y) || maskaDziur[i]) continue;
  const a = alfaOtw[i], b = maskaMas[i];
  if (a && b) czescWspolna++;
  if (a || b) suma++;
  if (a && !b) tylkoSprite++;
  if (b && !a) tylkoMasy++;
}
const iou = czescWspolna / suma;
// dla porównania IoU SUROWE: alfa bez filtra, wszystkie masy, bez żadnych wyłączeń (beczki, lufy i przerwa na wylot liczą się jako błąd)
let surWsp = 0, surSuma = 0;
for (let y = 0; y < Y_OSI; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x, a = alfa[i], b = maskaMas[i];
  if (a && b) surWsp++;
  if (a || b) surSuma++;
}
const iouSurowe = surWsp / surSuma;

// obrys zewnętrzny (cały obraz dla spójności tła, punkty tylko z lewej burty i spoza osprzętu)
const blisko = (x, y, m) => {                                      // margines przy osprzęcie i osi: brzeg cięcia to nie obrys
  for (const o of wylaczone) if (x >= o.x0 - m && x <= o.x1 + m && y >= o.y0 - m && y <= o.y1 + m) return true;
  return y >= Y_OSI - 1;
};
// obrys sprite'a liczony na alfie z doklejonymi masami-dziurami? Nie: przerwa na wylot leży w środku, obrysu nie rusza.
const alfaObrys = alfaOtw.slice();
for (const o of wylaczone) for (let y = Math.max(0, o.y0 | 0); y <= Math.min(H - 1, o.y1 | 0); y++) for (let x = Math.max(0, o.x0 | 0); x <= Math.min(W - 1, o.x1 | 0); x++) alfaObrys[y * W + x] = 0;
const obrysSprite = obrysZewnetrzny(alfaObrys, W, H, (x, y) => !blisko(x, y, 3));
const obrysMas = obrysZewnetrzny(maskaMas, W, H, (x, y) => !blisko(x, y, 3));
// punkty odniesienia bez filtra (żeby punkt przy osprzęcie miał do czego mierzyć)
const obrysSpriteCaly = obrysZewnetrzny(alfaObrys, W, H, (x, y) => y < Y_OSI + 2);
const obrysMasCaly = obrysZewnetrzny(maskaMas, W, H, (x, y) => y < Y_OSI + 2);
const dSM = odleglosci(obrysSprite, obrysMasCaly), dMS = odleglosci(obrysMas, obrysSpriteCaly);
const jNaPx = (sx + sy) / 2;

// ───────────────────────────────────────────── nakładka

function rysujNakladke(x0, y0, x1, y1, skala, podpisy = true) {
  const M = 30;
  const im = nowy((x1 - x0) * skala + M, (y1 - y0) * skala + M);
  const X = (x) => M + (x - x0) * skala, Y = (y) => M + (y - y0) * skala;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    let k = [70, 20, 70];
    if (x >= 0 && y >= 0 && x < W && y < H) {
      const s = (y * W + x) * 4, a = sprite.data[s + 3] / 255;
      k = [sprite.data[s] * a + 70 * (1 - a), sprite.data[s + 1] * a + 20 * (1 - a), sprite.data[s + 2] * a + 70 * (1 - a)];
    }
    for (let j = 0; j < skala; j++) for (let i = 0; i < skala; i++) px(im, X(x) + i, Y(y) + j, k);
  }
  // siatka co 50 px wzorca
  for (let x = Math.ceil(x0 / 50) * 50; x <= x1; x += 50) { linia(im, X(x), M, X(x), im.height - 1, [255, 255, 255], 28); tekst(im, X(x) - 8, 6, x, [200, 200, 200], 2, null); }
  for (let y = Math.ceil(y0 / 50) * 50; y <= y1; y += 50) { linia(im, M, Y(y), im.width - 1, Y(y), [255, 255, 255], 28); tekst(im, 2, Y(y) - 4, y, [200, 200, 200], 2, null); }
  // kontur alfy po filtrze (żółte kropki co drugi piksel)
  for (const p of obrysSpriteCaly) if (p[0] >= x0 && p[0] < x1 && p[1] >= y0 && p[1] < y1 && ((p[0] + p[1]) & 1) === 0) {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) px(im, X(p[0] + 0.5) + i, Y(p[1] + 0.5) + j, [255, 255, 0]);
  }
  // prostokąty osprzętu
  for (const o of wylaczone) {
    const k = [0, 255, 255];
    linia(im, X(o.x0), Y(o.y0), X(o.x1), Y(o.y0), k, 160); linia(im, X(o.x1), Y(o.y0), X(o.x1), Y(o.y1), k, 160);
    linia(im, X(o.x1), Y(o.y1), X(o.x0), Y(o.y1), k, 160); linia(im, X(o.x0), Y(o.y1), X(o.x0), Y(o.y0), k, 160);
  }
  // obrysy mas
  const kolejnosc = masy.map((m, i) => i).sort((a, b) => masy[a].pz - masy[b].pz);
  for (const mi of kolejnosc) {
    const m = masy[mi], w = rzuty[mi], k = barwaPoziomu(m);
    for (let i = 0; i < w.length; i++) {
      const a = w[i], b = w[(i + 1) % w.length];
      linia(im, X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), k, 255, m.na ? 3 : 2);
    }
    for (const p of w) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) px(im, X(p[0]) + i, Y(p[1]) + j, [255, 255, 255], 255);
  }
  // zawiasy połaci (linia przerywana) i strzałka spadku
  for (const m of masy) {
    if (!m.polac) continue;
    const a = naPx(m.polac.zawias[0]), b = naPx(m.polac.zawias[1]);
    const n = 24;
    for (let i = 0; i < n; i += 2) {
      linia(im, X(a[0] + (b[0] - a[0]) * i / n), Y(a[1] + (b[1] - a[1]) * i / n), X(a[0] + (b[0] - a[0]) * (i + 1) / n), Y(a[1] + (b[1] - a[1]) * (i + 1) / n), [255, 255, 255], 255, 3);
    }
  }
  // gniazda
  for (const g of gniazda) {
    const p = naPx([g.x, g.y]);
    if (p[0] < x0 - 20 || p[0] > x1 + 20 || p[1] < y0 - 20 || p[1] > y1 + 20) continue;
    const r = Math.max(2, g.r / jNaPx), k = [0, 255, 255];
    for (let i = 0; i < 40; i++) {
      const t0 = i / 40 * Math.PI * 2, t1 = (i + 1) / 40 * Math.PI * 2;
      linia(im, X(p[0] + r * Math.cos(t0)), Y(p[1] + r * Math.sin(t0)), X(p[0] + r * Math.cos(t1)), Y(p[1] + r * Math.sin(t1)), k, 220);
    }
    linia(im, X(p[0]) - 4, Y(p[1]), X(p[0]) + 4, Y(p[1]), k); linia(im, X(p[0]), Y(p[1]) - 4, X(p[0]), Y(p[1]) + 4, k);
  }
  if (podpisy) {
    for (const mi of kolejnosc) {
      const m = masy[mi], w = rzuty[mi];
      let cx = 0, cy = 0;
      for (const p of w) { cx += p[0]; cy += p[1]; }
      cx /= w.length; cy /= w.length;
      if (cx < x0 || cx >= x1 || cy < y0 || cy >= y1) continue;
      const s = m.id + ' ' + (m.rola === 'row' ? 'r' : 'p') + (Math.round(m.pz * 100) / 100);
      tekst(im, Math.max(M, Math.min(im.width - szerTekstu(s) - 2, X(cx) - szerTekstu(s) / 2)), Y(cy) - 5, s, barwaPoziomu(m), 2);
    }
    for (const g of gniazda) {
      const p = naPx([g.x, g.y]);
      if (p[0] < x0 || p[0] >= x1 || p[1] < y0 || p[1] >= y1) continue;
      tekst(im, X(p[0]) + 6, Y(p[1]) + 6, g.id, [0, 255, 255], 1);
    }
  }
  return im;
}

mkdirSync(OUT, { recursive: true });
const kafle = [];
for (let r = 0, y0 = -10; y0 < Y_OSI + 14; r++, y0 += KAFEL_H - 20) {
  for (let c = 0, x0 = -10; x0 < W; c++, x0 += KAFEL_W - 20) {
    const nazwa = `kafel-${c}-${r}.png`;
    writePng(resolve(OUT, nazwa), rysujNakladke(x0, y0, Math.min(W + 10, x0 + KAFEL_W), Math.min(Y_OSI + 30, y0 + KAFEL_H), SKALA));
    kafle.push(nazwa);
  }
}
writePng(resolve(OUT, 'calosc.png'), rysujNakladke(-10, -10, W + 10, H + 10, 2, false));
// mapa różnic miary IoU (lewa burta, skala 2): zgodne — szare, tylko sprite — czerwone, tylko masy — niebieskie,
// wyłączone z miary (osprzęt, masy-dziury) — zielonkawe
{
  const k = 2, im = nowy(W * k, Y_OSI * k);
  for (let y = 0; y < Y_OSI; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, a = alfaOtw[i], b = maskaMas[i];
    let c = [18, 18, 22];
    if (wOsprzecie(x, y) || maskaDziur[i]) c = a || b ? [40, 110, 90] : [22, 40, 36];
    else if (a && b) c = [120, 120, 120];
    else if (a) c = [255, 50, 40];
    else if (b) c = [60, 120, 255];
    for (let j = 0; j < k; j++) for (let q = 0; q < k; q++) px(im, x * k + q, y * k + j, c);
  }
  writePng(resolve(OUT, 'roznica.png'), im);
}
const wyc = arg('wycinek', '');
if (wyc) {
  const [a, b, c, d, k = 6] = wyc.split(',').map(Number);
  writePng(resolve(OUT, arg('wycinek-plik', 'wycinek.png')), rysujNakladke(a, b, c, d, k));
}

// ───────────────────────────────────────────── raport

const pokrycie = statystykaPokrycia(masy);
const zaokr = (v, n = 3) => Math.round(v * 10 ** n) / 10 ** n;
const miary = {
  wzor: 'lewa burta (górna połowa sprite\'a, py < 356,5); prawa burta mas = lustro',
  otwarciePx: R_OTW,
  osprzetWylaczony: wylaczone.map((o) => ({ id: o.id, x0: zaokr(o.x0, 1), y0: zaokr(o.y0, 1), x1: zaokr(o.x1, 1), y1: zaokr(o.y1, 1), opis: o.opis })),
  iou: zaokr(iou, 4),
  iouSurowe: zaokr(iouSurowe, 4),
  pikseleWspolne: czescWspolna, pikseleSumy: suma, tylkoSprite, tylkoMasy,
  obrys: {
    jNaPx: zaokr(jNaPx, 4),
    spriteDoMas: { sredniaJ: zaokr(dSM.srednia * jNaPx), maxJ: zaokr(dSM.max * jNaPx), gdziePx: dSM.gdzie, punktow: dSM.n },
    masyDoSprite: { sredniaJ: zaokr(dMS.srednia * jNaPx), maxJ: zaokr(dMS.max * jNaPx), gdziePx: dMS.gdzie, punktow: dMS.n },
    sredniaJ: zaokr(((dSM.srednia * dSM.n + dMS.srednia * dMS.n) / Math.max(1, dSM.n + dMS.n)) * jNaPx),
    maxJ: zaokr(Math.max(dSM.max, dMS.max) * jNaPx),
  },
  masy: {
    liczba: masy.length,
    lewaBurta: masy.filter((m) => m.strona === 'L').length,
    wOsi: masy.filter((m) => m.strona === 'os').length,
    wedlugRoli: masy.reduce((a, m) => { a[m.rola] = (a[m.rola] || 0) + 1; return a; }, {}),
    zPolacia: masy.filter((m) => m.polac).length,
    naInnych: dolneNaGorze.map((m) => m.id),
    dziurySprite: masy.filter((m) => m.dziuraSprite).map((m) => m.id),
  },
  sciany: {
    liczba: masy.reduce((a, m) => a + m.sciany.length, 0),
    wedlugPokrycia: pokrycie,
  },
  poziomy,
  gniazda: gniazda.length,
  uwagi,
  kafle,
};
writeFileSync(resolve(OUT, 'miary.json'), JSON.stringify(miary, null, 2));

console.log(`masy: ${masy.length} (lewa burta ${miary.masy.lewaBurta}, w osi ${miary.masy.wOsi}), ścian ${miary.sciany.liczba}, gniazd ${gniazda.length}`);
console.log(`IoU (lewa burta, otwarcie ${R_OTW} px): ${miary.iou}  [tylko sprite ${tylkoSprite} px, tylko masy ${tylkoMasy} px]; surowe, bez wyłączeń: ${miary.iouSurowe}`);
console.log(`obrys: średnio ${miary.obrys.sredniaJ} j., najwięcej ${miary.obrys.maxJ} j.  (sprite→masy ${miary.obrys.spriteDoMas.sredniaJ} / ${miary.obrys.spriteDoMas.maxJ} @ ${dSM.gdzie}; masy→sprite ${miary.obrys.masyDoSprite.sredniaJ} / ${miary.obrys.masyDoSprite.maxJ} @ ${dMS.gdzie})`);
console.log('pokrycie:', Object.entries(pokrycie).map(([k, v]) => `${k} ${v.liczba} (${v.pole} j²)`).join(', '));
if (uwagi.length) { console.log(`UWAGI (${uwagi.length}):`); for (const u of uwagi) console.log('  - ' + u); }
console.log(`nakładki: ${OUT} (${kafle.length} kafli + calosc.png), miary.json`);
const zle = iou < 0.93 || miary.obrys.sredniaJ > 2 || miary.obrys.maxJ > 6 || uwagi.length > 0;
process.exitCode = zle ? 1 : 0;
