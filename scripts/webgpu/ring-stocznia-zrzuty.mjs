// Zrzuty i pomiar STOCZNI RINGU Z KLOCKÓW w nowej grze (`gra.html`, moduł `src/gra/stocznia/`, próba układu 2026-12-14).
// Własny serwer Vite (wolny port, NIGDY 5173), Chrome headless z WebGPU i bez dźwięku (wspólny rdzeń CDP `wspolne.mjs`).
//
//   node scripts/webgpu/ring-stocznia-zrzuty.mjs [--out .tmp/ring-stocznia-klocki] [--rozm 1600x900] [--bezPomiaru 1]
//
// Przebieg: gra z przełącznikiem „Stocznia ringu — klocki” WŁĄCZONYM (parametr adresu `?stoczniaKlocki=wlaczona` —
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
for (const n of readdirSync(out)) if (/\.png$|^raport\.json$/.test(n)) rmSync(join(out, n), { force: true });

const HAK = 'window.__gra';
const raport = { czas: new Date().toISOString(), rozm: [W, H], zrzuty: [], pozy: {}, pomiar: {}, bledyKonsoli: [] };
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
  raport.gotowoscMs = await wczytaj('wlaczona');
  const s0 = await json(`${HAK}.stats()`);
  const S = await json(`${HAK}.stocznia.stan()`);
  if (!S?.wlaczona || !S.n) throw new Error(`stocznia nie wstała: ${JSON.stringify(S)}`);
  raport.srodekRingu = S.srodekRingu;
  raport.stocznia = { n: S.n, luk: S.luk, okno: S.okno, wymiary: S.wymiary, przekroj: S.przekroj, komorki: S.komorki, obraz: S.obraz };
  raport.atlasObrys = await json(`${HAK}.wnetrze.fiz.gracz.d.obrys`);
  raport.start = { czasy: s0.czasy, gracz: s0.gracz, pipelineSync: s0.pipelineSync, bledy: s0.bledy };
  // gdzie jest łuk względem startu (dla raportu: odległość i kierunek)
  const g = s0.fizyka?.gracz;
  console.log(`stocznia: ${S.n} komórek, łuk ${S.luk.dlugosc.toFixed(0)} j.; obraz ${JSON.stringify(S.obraz)}; Atlas ${JSON.stringify(raport.atlasObrys)}`);
  await zrzut('00-start-z-przelacznikiem');
  const lista = await pozy(S, true);
  const doPomiaru = ['01-luk-caly-oddalenie-max', '02-atlas-przed-wlotem-zablokowana', '04-atlas-w-wawozie-zablokowana', '05-wawoz-nisko-wzdluz'];
  if (!args.bezPomiaru) {
    raport.pomiar.wlaczona = await pomiar(lista, doPomiaru);
    // A/B na tej samej stronie i w tej samej pozie: cała makieta / bez niej / bez brył / bez pól — na zmianę, mediany
    raport.pomiar.ab = {};
    for (const nazwa of ['01-luk-caly-oddalenie-max', '02-atlas-przed-wlotem-zablokowana']) {
      const p = lista.find((q) => q.nazwa === nazwa), [pt, z, yaw] = p.gracz;
      await gracz(pt, z, yaw, S); await kamera(p.kam); await czekaj(500);
      const warianty = { cala: [true, null], bez: [false, null], bezBryl: [false, 'bryly'], bezPol: [false, 'pola'] };
      const pr = Object.fromEntries(Object.keys(warianty).map((k) => [k, []]));
      for (let rund = 0; rund < 6; rund++) {
        for (const [k, [wl, kt]] of Object.entries(warianty)) {
          await json(`${HAK}.stocznia.pokaz(true)`); await json(`${HAK}.stocznia.pokaz(true, 'bryly')`); await json(`${HAK}.stocznia.pokaz(true, 'pola')`);
          await json(`${HAK}.stocznia.pokaz(${wl}, ${kt ? `'${kt}'` : 'null'})`);
          await czekaj(350);
          for (let i = 0; i < 3; i++) { await czekaj(120); pr[k].push((await json(`${HAK}.stats()`)).klatka.gpuMs); }
        }
      }
      await json(`${HAK}.stocznia.pokaz(true)`); await json(`${HAK}.stocznia.pokaz(true, 'bryly')`); await json(`${HAK}.stocznia.pokaz(true, 'pola')`);
      const med = (a) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
      raport.pomiar.ab[nazwa] = Object.fromEntries(Object.entries(pr).map(([k, a]) => [k, med(a)]));
    }
    console.log(`A/B: ${JSON.stringify(raport.pomiar.ab)}`);
  }
  const sK = await json(`${HAK}.stats()`);
  raport.wlaczona = { pipelineSync: sK.pipelineSync, pipelineSyncNazwy: sK.pipelineSyncNazwy, bledy: sK.bledy, konsola: L.errors(), warmup: sK.warmup };
  if (sK.pipelineSync > 0) { console.log(`PIPELINE'Y SYNC: ${sK.pipelineSync} ${JSON.stringify(sK.pipelineSyncNazwy)}`); kod = 1; }
  if (sK.bledy.length) { console.log(`BŁĘDY STRONY: ${JSON.stringify(sK.bledy.slice(0, 8))}`); kod = 1; }
  raport.bledyKonsoli.push(...L.errors());
  if (!args.bezPomiaru) {
    // to samo bez przełącznika (gra jak bez modułu)
    await wczytaj('wylaczona');
    const S2 = await json(`${HAK}.stocznia.stan()`);
    raport.wylaczona = { stan: { wlaczona: S2.wlaczona, n: S2.n, obraz: S2.obraz } };
    raport.pomiar.wylaczona = await pomiar(lista, doPomiaru);
    await gracz(lista[0].gracz[0], 0, lista[0].gracz[2], { srodekRingu: raport.srodekRingu });
    await kamera(lista[0].kam);
    await zrzut('99-bez-przelacznika-luk-oddalenie-max');
    const s2 = await json(`${HAK}.stats()`);
    raport.wylaczona.pipelineSync = s2.pipelineSync; raport.wylaczona.bledy = s2.bledy;
    if (s2.pipelineSync > 0 || s2.bledy.length) kod = 1;
    raport.bledyKonsoli.push(...L.errors());
  }
  console.log(`pomiar: ${JSON.stringify(raport.pomiar)}`);
  if (raport.bledyKonsoli.length) { console.log(`BŁĘDY KONSOLI: ${raport.bledyKonsoli.slice(0, 8).join('\n')}`); kod = 1; }
} catch (e) {
  console.error(e);
  raport.wyjatek = String(e?.stack || e);
  raport.bledyKonsoli.push(...L.errors());
  try { await zrzut('99-blad'); } catch { /* bez zrzutu */ }
  kod = 1;
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close();
  await server.close();
}
console.log(`raport: ${join(out, 'raport.json')} — kod ${kod}`);
process.exit(kod);
