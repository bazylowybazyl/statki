// Zrzuty i pomiar STOCZNI RINGU Z KLOCKÓW w nowej grze (`gra.html`, moduł `src/gra/stocznia/`, próba układu 2026-12-14).
// Własny serwer Vite (wolny port, NIGDY 5173), Chrome headless z WebGPU i bez dźwięku (wspólny rdzeń CDP `wspolne.mjs`).
//
//   node scripts/webgpu/ring-stocznia-zrzuty.mjs [--warianty A,A2,B] [--out .tmp/ring-stocznia-klocki] [--rozm 1600x900] [--bezPomiaru 1]
//
// Warianty układu (przełącznik w grze F2, opcje A / A2 / B; domyślnie przebieg A2,B): każdy wczytuje grę z parametrem
// adresu `?stoczniaKlocki=<wartość>` (nadpisanie tylko dla narzędzia, nie zapisuje się) i robi swoje zrzuty — A bez
// przedrostka (jak pierwsza wersja), A2 z `A2-`, B z `B-` (katalog czyszczony tylko z plików wariantów tego przebiegu);
// raport `raport.json` (A) albo `raport-<warianty>.json`. A2: cały łuk, Atlas z kosmosu przed wlotem hali i w drodze nad
// wąwozem, nad pochylnią, kamera wolna z ukosa. B: cały łuk, Atlas przed wlotem na ścianie zewnętrznej bastionu i przed
// oboma wlotami bocznymi, cały bastion w jednym kadrze, w bramie, nad przemysłem, przy obu nabrzeżach dostaw, kamera wolna
// z ukosa i nisko z kosmosu na bramę (kamera ZABLOKOWANA, chyba że nazwa mówi „wolna”).
//
// Przebieg A: gra z przełącznikiem „Stocznia ringu — klocki” WŁĄCZONYM (parametr adresu `?stoczniaKlocki=wlaczona` —
// nadpisanie tylko dla narzędzia, nie zapisuje się) → zrzuty: (1) cały łuk z największego oddalenia kamery gry (i pośrednio),
// (2) Atlas przed wlotem hali (kamera zablokowana i wolna od strony kosmosu) i w połowie wlotu, (3) Atlas nad pochylnią
// i nad dokiem wzdłuż ringu, (4) Atlas w wąwozie między pasami ruchu, (5) kamera wolna nisko wzdłuż wąwozu. Potem pomiar
// (rysunki, czas GPU klatki) w tych samych pozach z przełącznikiem i BEZ (drugie wczytanie z `=wylaczona`).
// Wynik: <out>/*.png, <out>/raport.json; kod 1 — błąd strony / konsoli, pipeline skompilowany w klatce.
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs();
const out = join(repo, args.out || '.tmp/ring-stocznia-klocki');
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
mkdirSync(out, { recursive: true });
const WARIANTY = String(args.warianty || 'A2,B').split(',').filter(Boolean);
const WARTOSC = { A: 'wlaczona', A2: 'A2', B: 'B' };
const PREFIKS = { A: '', A2: 'A2-', B: 'B-' };
const plikRaportu = WARIANTY.length === 1 && WARIANTY[0] === 'A' ? 'raport.json' : `raport-${WARIANTY.join('-')}.json`;
for (const n of readdirSync(out)) {
  if (!/\.png$/.test(n) && n !== plikRaportu) continue;
  const wariant = n.startsWith('A2-') ? 'A2' : n.startsWith('B-') ? 'B' : 'A';
  if (n === plikRaportu || WARIANTY.includes(wariant)) rmSync(join(out, n), { force: true });
}

const HAK = 'window.__gra';
const raport = { czas: new Date().toISOString(), rozm: [W, H], warianty: WARIANTY, zrzuty: [], pozy: {}, pomiar: {}, bledyKonsoli: [], wynik: {} };
let kod = 0;
const { server, base } = await startVite(5620 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const { cdp } = chrome;
const L = await attachLogs(chrome);
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 60000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const zrzut = async (nazwa) => { const f = join(out, `${nazwa}.png`); await screenshotPng(cdp, f); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/')); console.log(`  zrzut ${nazwa}.png`); };
const klatki = (n) => json(`${HAK}.runFrames(${n})`);
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(4); };

async function gotowosc(limit = 180000) {
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = JSON.parse(await ev(`(() => { const h = ${HAK}; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`, 20000)); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) return Date.now() - t0;
    if (Date.now() - t0 > limit) throw new Error(`strona nie wstała w ${limit / 1000} s`);
    await sleep(500);
  }
}
async function wczytaj(wartosc) {
  L.clear();
  await cdp.send('Page.navigate', { url: `${base}/gra.html?stoczniaKlocki=${wartosc}` });
  const ms = await gotowosc();
  await czekaj(800);
  return ms;
}

/** Gracz w punkcie SCENY (x, y), wysokość z, kurs yaw (scena / fizyka: od +X przeciwnie do zegara); potem pauza. */
async function gracz(p, z, yaw, S) {
  await json(`${HAK}.ustaw({ pauza: false, klawisze: [] })`);
  await json(`${HAK}.ustawGracza('earth', ${p.x - S.srodekRingu.x}, ${p.y - S.srodekRingu.y}, ${z}, ${yaw})`);
  await czekaj(500);
  await json(`${HAK}.ustaw({ pauza: true })`);
  await czekaj(200);
}
/** Azymut kamery wolnej [°] patrzącej w kierunku (dx, dy) sceny (`bazaWolnej`: przód = (−sin az, cos az)). */
const azNa = (dx, dy) => Math.atan2(-dx, dy) * 180 / Math.PI;
async function kamera(o) { await json(`${HAK}.kamera(${JSON.stringify(o)})`); await czekaj(500); }

async function pozy(S, robZrzuty) {
  const P = S.punkty, K = S.komorki, n = S.n;
  const mid = Math.floor(n / 2);
  const th = (i) => K[i].theta;
  const rH = (t) => [Math.cos(t), Math.sin(t)];               // kierunek promieniowy (na zewnątrz)
  const tH = (t) => [-Math.sin(t), Math.cos(t)];              // styczna (rosnący kąt)
  const lista = [];
  // (1) cały łuk: gracz nad tarasem w połowie łuku, kamera zablokowana — największe oddalenie i pośrednie
  lista.push({ nazwa: '01-luk-caly-oddalenie-max', gracz: [P.doki[mid], 0, th(mid) + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.02 } });
  lista.push({ nazwa: '01b-luk-caly-zoom-0.04', gracz: [P.doki[mid], 0, th(mid) + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.04 } });
  lista.push({ nazwa: '01c-luk-pol-zoom-0.08', gracz: [P.doki[mid], 0, th(mid) + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.08 } });
  // (2) Atlas przed wlotem hali (komórka bez okrętu w doku — i % 3 === 2), dziobem do wlotu
  const iw = K.findIndex((k) => !k.okret) >= 0 ? K.findIndex((k) => !k.okret) : 0;
  const w = P.wloty[iw];
  lista.push({ nazwa: '02-atlas-przed-wlotem-zablokowana', gracz: [w, 0, w.kurs], kam: { tryb: 'zablokowana', zoom: 0.22 } });
  { const r = rH(th(iw)); lista.push({ nazwa: '02b-atlas-przed-wlotem-wolna-od-kosmosu', gracz: [w, 0, w.kurs], kam: { tryb: 'wolna', zoom: 0.16, az: azNa(-r[0], -r[1]) + 25, kat: 68, przes: [0, 0, 0] } }); }
  lista.push({ nazwa: '02c-atlas-w-polowie-wlotu', gracz: [{ x: (w.x + w.wnetrze.x) / 2, y: (w.y + w.wnetrze.y) / 2 }, 0, w.kurs], kam: { tryb: 'zablokowana', zoom: 0.22 } });
  { const r = rH(th(iw)), f = 0.56, p = { x: w.x + (w.wnetrze.x - w.x) * f, y: w.y + (w.wnetrze.y - w.y) * f };
    lista.push({ nazwa: '02d-atlas-wlatuje-do-hali-wolna-nisko', gracz: [p, 0, w.kurs], kam: { tryb: 'wolna', zoom: 0.33, az: azNa(-r[0], -r[1]) + 12, kat: 80, przes: [0, 0, 0] } });
    lista.push({ nazwa: '02e-atlas-wlatuje-do-hali-zablokowana', gracz: [p, 0, w.kurs], kam: { tryb: 'zablokowana', zoom: 0.22 } }); }
  // (3) Atlas nad pochylnią i nad dokiem wzdłuż ringu (z okrętem w doku)
  const ip = K.findIndex((k) => k.typDoku === 'pochylnia' && k.okret), iz = K.findIndex((k) => k.typDoku === 'wzdluz' && k.okret);
  lista.push({ nazwa: '03-atlas-nad-pochylnia', gracz: [P.doki[ip], 0, th(ip) + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.14 } });
  { const t = tH(th(ip)); lista.push({ nazwa: '03b-pochylnia-wolna', gracz: [P.doki[ip], 0, th(ip) + Math.PI], kam: { tryb: 'wolna', zoom: 0.12, az: azNa(t[0], t[1]) + 40, kat: 60, przes: [0, 0, 0] } }); }
  lista.push({ nazwa: '03c-atlas-nad-dokiem-wzdluz', gracz: [P.doki[iz], 0, th(iz) + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.14 } });
  { const t = tH(th(iz)); lista.push({ nazwa: '03d-dok-wzdluz-wolna', gracz: [P.doki[iz], 0, th(iz) + Math.PI], kam: { tryb: 'wolna', zoom: 0.12, az: azNa(-t[0], -t[1]) - 40, kat: 60, przes: [0, 0, 0] } }); }
  // (4) Atlas opuszczony do wąwozu między pasami ruchu, kursem wzdłuż wąwozu
  const iwz = Math.min(n - 1, mid + 1), pw = P.wawoz[iwz];
  lista.push({ nazwa: '04-atlas-w-wawozie-zablokowana', gracz: [pw, pw.z, th(iwz) + Math.PI / 2], kam: { tryb: 'zablokowana', zoom: 0.2 } });
  { const t = tH(th(iwz)); lista.push({ nazwa: '04b-atlas-w-wawozie-wolna', gracz: [pw, pw.z, th(iwz) + Math.PI / 2], kam: { tryb: 'wolna', zoom: 0.14, az: azNa(t[0], t[1]) + 30, kat: 66, przes: [0, 0, 0] } }); }
  // (5) kamera wolna nisko wzdłuż wąwozu (w duchu wzoru: z początku łuku ku jego końcowi)
  { const p0 = P.wawoz[0], t = tH(th(0)); lista.push({ nazwa: '05-wawoz-nisko-wzdluz', gracz: [p0, p0.z, th(0) + Math.PI / 2], kam: { tryb: 'wolna', zoom: 0.5, az: azNa(t[0], t[1]) - 6, kat: 81, przes: [t[0] * 1500, t[1] * 1500, 150] } }); }
  { const p0 = P.wawoz[0], t = tH(th(0)); lista.push({ nazwa: '05c-wawoz-nisko-dalej', gracz: [p0, p0.z, th(0) + Math.PI / 2], kam: { tryb: 'wolna', zoom: 0.25, az: azNa(t[0], t[1]) - 4, kat: 84, przes: [t[0] * 3000, t[1] * 3000, 250] } }); }
  { const p0 = P.wawoz[1], t = tH(th(1)), r = rH(th(1)); lista.push({ nazwa: '05b-wawoz-z-gory-ukos', gracz: [p0, p0.z, th(1) + Math.PI / 2], kam: { tryb: 'wolna', zoom: 0.07, az: azNa(t[0] - 0.6 * r[0], t[1] - 0.6 * r[1]), kat: 72, przes: [0, 0, 600] } }); }
  for (const p of lista) {
    const [pt, z, yaw] = p.gracz;
    await gracz(pt, z, yaw, S);
    await kamera(p.kam);
    if (robZrzuty) await zrzut(p.nazwa);
    raport.pozy[p.nazwa] = { gracz: { x: pt.x, y: pt.y, z, yaw }, kam: p.kam };
  }
  return lista;
}

/** Pozy układu A2 (przemysł obniżony): z kosmosu prosto do wlotu hali nad przemysłem i wąwozem. */
function pozyA2(S) {
  const P = S.punkty, K = S.komorki, n = S.n, mid = Math.floor(n / 2), X = S.przekroj;
  const th = (i) => K[i].theta, rH = (t) => [Math.cos(t), Math.sin(t)], tH = (t) => [-Math.sin(t), Math.cos(t)];
  const naV = (i, v) => ({ x: S.srodekRingu.x + (S.rim + v) * Math.cos(th(i)), y: S.srodekRingu.y + (S.rim + v) * Math.sin(th(i)) });
  const iw = K.findIndex((k) => !k.okret) >= 0 ? K.findIndex((k) => !k.okret) : 0, w = P.wloty[iw];
  const ip = K.findIndex((k) => k.typDoku === 'pochylnia' && k.okret);
  const L = [];
  L.push({ nazwa: 'A2-01-luk-caly-oddalenie-max', gracz: [P.doki[mid], 0, th(mid) + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.02 } });
  L.push({ nazwa: 'A2-01b-luk-caly-zoom-0.04', gracz: [P.doki[mid], 0, th(mid) + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.04 } });
  L.push({ nazwa: 'A2-02-atlas-z-kosmosu-przed-wlotem-hali', gracz: [w, 0, w.kurs], kam: { tryb: 'zablokowana', zoom: 0.16 } });
  L.push({ nazwa: 'A2-02b-atlas-nad-wawozem-w-drodze-do-wlotu', gracz: [naV(iw, X.vKreg), 0, w.kurs], kam: { tryb: 'zablokowana', zoom: 0.1 } });
  L.push({ nazwa: 'A2-02c-atlas-nad-sciana-zewnetrzna', gracz: [naV(iw, X.vZew + 900), 0, w.kurs], kam: { tryb: 'zablokowana', zoom: 0.08 } });
  L.push({ nazwa: 'A2-03-atlas-nad-pochylnia', gracz: [P.doki[ip], 0, th(ip) + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.14 } });
  { const p0 = P.wawoz[1], t = tH(th(1)), r = rH(th(1)); L.push({ nazwa: 'A2-04-wolna-ukos', gracz: [naV(1, X.vKreg), 0, th(1) + Math.PI], kam: { tryb: 'wolna', zoom: 0.07, az: azNa(t[0] - 0.6 * r[0], t[1] - 0.6 * r[1]), kat: 72, przes: [0, 0, 400] } }); }
  { const r = rH(th(iw)); L.push({ nazwa: 'A2-04b-wolna-nisko-z-kosmosu-na-hale', gracz: [naV(iw, X.vTarasu - 400), 0, w.kurs], kam: { tryb: 'wolna', zoom: 0.18, az: azNa(-r[0], -r[1]) + 20, kat: 80, przes: [0, 0, 0] } }); }
  return L;
}

/** Pozy układu B (bastiony z polami na zewnątrz). */
function pozyB(S) {
  const P = S.punkty, K = S.komorki, n = S.n, mid = Math.floor(n / 2);
  const th = (i) => K[i].theta;
  const W0 = P.wloty.filter((q) => q.i === 0), zew = W0.find((q) => q.typ === 'zewnetrzny'), boki = W0.filter((q) => q.typ === 'bok');
  // bok od strony kamery zablokowanej (patrzy z południa ku północy) = ten, którego punkt podejścia leży bardziej na południe
  boki.sort((a, b) => a.y - b.y);
  const B0 = P.bastiony[0], br = P.bramy[1], br0 = P.bramy[0];
  const L = [];
  L.push({ nazwa: 'B-01-luk-caly-oddalenie-max', gracz: [P.przemysl[mid], 0, th(mid) + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.02 } });
  L.push({ nazwa: 'B-01b-luk-caly-zoom-0.04', gracz: [P.przemysl[mid], 0, th(mid) + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.04 } });
  // cały bastion w jednym kadrze, gracz przed nim w kosmosie — porównanie widoczności wlotu zewnętrznego i bocznych
  { const rx = Math.cos(B0.th), ry = Math.sin(B0.th); L.push({ nazwa: 'B-02-bastion-caly-zablokowana', gracz: [{ x: B0.srodek.x + rx * 3500, y: B0.srodek.y + ry * 3500 }, 0, B0.th + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.075 } }); }
  L.push({ nazwa: 'B-02b-atlas-przed-wlotem-zewnetrznym', gracz: [zew, 0, zew.kurs], kam: { tryb: 'zablokowana', zoom: 0.16 } });
  L.push({ nazwa: 'B-02c-atlas-przed-wlotem-bocznym-poludniowym', gracz: [boki[0], 0, boki[0].kurs], kam: { tryb: 'zablokowana', zoom: 0.16 } });
  L.push({ nazwa: 'B-02d-atlas-przed-wlotem-bocznym-polnocnym', gracz: [boki[1], 0, boki[1].kurs], kam: { tryb: 'zablokowana', zoom: 0.16 } });
  L.push({ nazwa: 'B-03-atlas-w-bramie', gracz: [br, 0, br.kurs], kam: { tryb: 'zablokowana', zoom: 0.1 } });
  L.push({ nazwa: 'B-03b-atlas-w-bramie-skrajnej', gracz: [br0, 0, br0.kurs], kam: { tryb: 'zablokowana', zoom: 0.1 } });
  L.push({ nazwa: 'B-03c-atlas-nad-przemyslem', gracz: [P.przemysl[mid], 0, th(mid) + Math.PI], kam: { tryb: 'zablokowana', zoom: 0.12 } });
  for (const [j, nb] of P.nabrzeza.entries()) L.push({ nazwa: `B-04${j ? 'b' : ''}-atlas-przy-nabrzezu-${j ? 'magazynu' : 'huty'}`, gracz: [nb, 0, nb.kurs], kam: { tryb: 'zablokowana', zoom: 0.14 } });
  { const rx = Math.cos(br.kurs + Math.PI), ry = Math.sin(br.kurs + Math.PI), tx = -ry, ty = rx;
    L.push({ nazwa: 'B-05-wolna-ukos', gracz: [br, 0, br.kurs], kam: { tryb: 'wolna', zoom: 0.05, az: azNa(-rx + 0.7 * tx, -ry + 0.7 * ty), kat: 66, przes: [0, 0, 0] } });
    L.push({ nazwa: 'B-05b-wolna-nisko-z-kosmosu-na-brame', gracz: [{ x: br.x + rx * 2500, y: br.y + ry * 2500 }, 0, br.kurs], kam: { tryb: 'wolna', zoom: 0.22, az: azNa(-rx, -ry) + 10, kat: 80, przes: [0, 0, 0] } }); }
  return L;
}

async function przejdz(lista, S) {
  for (const p of lista) {
    const [pt, z, yaw] = p.gracz;
    await gracz(pt, z, yaw, S);
    await kamera(p.kam);
    await zrzut(p.nazwa);
    raport.pozy[p.nazwa] = { gracz: { x: pt.x, y: pt.y, z, yaw }, kam: p.kam };
  }
}

/** Rysunki i czas GPU klatki (mediana próbek) w pozie. */
async function pomiar(lista, nazwy) {
  const wynik = {};
  for (const p of lista.filter((q) => nazwy.includes(q.nazwa))) {
    const [pt, z, yaw] = p.gracz;
    await json(`${HAK}.ustaw({ pauza: false })`);
    await json(`${HAK}.ustawGracza('earth', ${pt.x - raport.srodekRingu.x}, ${pt.y - raport.srodekRingu.y}, ${z}, ${yaw})`);
    await czekaj(400); await json(`${HAK}.ustaw({ pauza: true })`);
    await kamera(p.kam); await czekaj(600);
    const gpu = [], cpu = [], rys = [];
    for (let i = 0; i < 24; i++) { await czekaj(120); const s = await json(`${HAK}.stats()`); gpu.push(s.klatka.gpuMs); cpu.push(s.klatka.cpuMs); rys.push(s.klatka.rysunki); }
    const med = (a) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
    wynik[p.nazwa] = { gpuMs: med(gpu), cpuMs: med(cpu), rysunki: med(rys) };
  }
  return wynik;
}

try {
  let listaPomiaru = null;
  for (const Wn of WARIANTY) {
    const ms = await wczytaj(WARTOSC[Wn]);
    const s0 = await json(`${HAK}.stats()`);
    const S = await json(`${HAK}.stocznia.stan()`);
    if (!S?.wlaczona || !S.n || S.wariant !== Wn) throw new Error(`stocznia ${Wn} nie wstała: ${JSON.stringify(S && { w: S.wlaczona, n: S.n, wariant: S.wariant })}`);
    raport.srodekRingu = S.srodekRingu;
    const R = raport.wynik[Wn] = { gotowoscMs: ms, n: S.n, luk: S.luk, wymiary: S.wymiary, przekroj: S.przekroj, komorki: S.komorki, obraz: S.obraz,
      punkty: { wloty: S.punkty.wloty.length, bramy: S.punkty.bramy, nabrzeza: S.punkty.nabrzeza, bastiony: S.punkty.bastiony } };
    raport.atlasObrys = await json(`${HAK}.wnetrze.fiz.gracz.d.obrys`);
    console.log(`stocznia ${Wn}: ${S.n} komórek, łuk ${S.luk.dlugosc.toFixed(0)} j.; obraz ${JSON.stringify(S.obraz)}`);
    let lista;
    if (Wn === 'A') { await zrzut('00-start-z-przelacznikiem'); lista = await pozy(S, true); }
    else { lista = Wn === 'A2' ? pozyA2(S) : pozyB(S); await przejdz(lista, S); }
    const doPomiaru = [lista[0].nazwa, lista[2].nazwa];
    if (!listaPomiaru) listaPomiaru = { lista, doPomiaru };
    if (!args.bezPomiaru) R.pomiar = await pomiar(lista, doPomiaru);
    const sK = await json(`${HAK}.stats()`);
    R.pipelineSync = sK.pipelineSync; R.pipelineSyncNazwy = sK.pipelineSyncNazwy; R.bledy = sK.bledy; R.konsola = L.errors(); R.warmup = sK.warmup; R.start = { czasy: s0.czasy, gracz: s0.gracz };
    if (sK.pipelineSync > 0) { console.log(`${Wn}: PIPELINE'Y SYNC: ${sK.pipelineSync} ${JSON.stringify(sK.pipelineSyncNazwy)}`); kod = 1; }
    if (sK.bledy.length) { console.log(`${Wn}: BŁĘDY STRONY: ${JSON.stringify(sK.bledy.slice(0, 8))}`); kod = 1; }
    raport.bledyKonsoli.push(...L.errors());
    console.log(`${Wn}: pipeline'y sync ${sK.pipelineSync}, błędy ${sK.bledy.length}, konsola ${L.errors().length}, pomiar ${JSON.stringify(R.pomiar || null)}`);
  }
  if (!args.bezPomiaru && listaPomiaru) {
    // to samo bez przełącznika (gra jak bez modułu) — w pozach pierwszego wariantu
    await wczytaj('wylaczona');
    const S2 = await json(`${HAK}.stocznia.stan()`);
    raport.wylaczona = { stan: { wlaczona: S2.wlaczona, n: S2.n, obraz: S2.obraz } };
    raport.wylaczona.pomiar = await pomiar(listaPomiaru.lista, listaPomiaru.doPomiaru);
    const s2 = await json(`${HAK}.stats()`);
    raport.wylaczona.pipelineSync = s2.pipelineSync; raport.wylaczona.bledy = s2.bledy;
    if (s2.pipelineSync > 0 || s2.bledy.length) kod = 1;
    raport.bledyKonsoli.push(...L.errors());
    console.log(`wyłączona: ${JSON.stringify(raport.wylaczona)}`);
  }
  if (raport.bledyKonsoli.length) { console.log(`BŁĘDY KONSOLI: ${raport.bledyKonsoli.slice(0, 8).join('\n')}`); kod = 1; }
} catch (e) {
  console.error(e);
  raport.wyjatek = String(e?.stack || e);
  raport.bledyKonsoli.push(...L.errors());
  try { await zrzut('99-blad'); } catch { /* bez zrzutu */ }
  kod = 1;
} finally {
  writeFileSync(join(out, plikRaportu), JSON.stringify(raport, null, 1));
  await chrome.close();
  await server.close();
}
console.log(`raport: ${join(out, plikRaportu)} — kod ${kod}`);
process.exit(kod);
