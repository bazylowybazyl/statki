// Zrzuty i pomiar STOCZNI RINGU Z KLOCKÓW w nowej grze (`gra.html`, moduł `src/gra/stocznia/`, próba układu 2026-12-14).
// Własny serwer Vite (wolny port, NIGDY 5173), Chrome headless z WebGPU i bez dźwięku (wspólny rdzeń CDP `wspolne.mjs`).
//
//   node scripts/webgpu/ring-stocznia-zrzuty.mjs [--warianty A,A2,B,C] [--out .tmp/ring-stocznia-klocki] [--rozm 1600x900] [--bezPomiaru 1] [--przelot 1] [--bezHud 1] [--habitat 1]
//   node scripts/webgpu/ring-stocznia-zrzuty.mjs --r01 1 --bezHud 1 --przelot 1 --bezPomiaru 1
// --r01 1 wybiera C i samą stocznię Terra Novy. Pierwsze ujęcie pochodzi prosto z F2, przed uruchomieniem silników.
//
// Warianty układu (przełącznik w grze F2, opcje A / A2 / B / C; domyślnie przebieg A2,B): każdy wczytuje grę z parametrem
// adresu `?stoczniaKlocki=<wartość>` (nadpisanie tylko dla narzędzia, nie zapisuje się) i robi swoje zrzuty — A bez
// przedrostka (jak pierwsza wersja), A2 z `A2-`, B z `B-`, C z `C-` (katalog czyszczony tylko z plików wariantów tego przebiegu);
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
const out = join(repo, args.out || (args.r01 ? '.tmp/ring-stocznia-r01' : '.tmp/ring-stocznia-klocki'));
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
mkdirSync(out, { recursive: true });
const WARIANTY = args.r01 ? ['C'] : String(args.warianty || 'A2,B').split(',').filter(Boolean);
const WARTOSC = { A: 'wlaczona', A2: 'A2', B: 'B', C: 'C' };
const PREFIKS = { A: '', A2: 'A2-', B: 'B-', C: 'C-' };
const plikRaportu = WARIANTY.length === 1 && WARIANTY[0] === 'A' ? 'raport.json' : `raport-${WARIANTY.join('-')}.json`;
for (const n of readdirSync(out)) {
  if (!/\.png$/.test(n) && n !== plikRaportu) continue;
  const wariant = n.startsWith('A2-') ? 'A2' : n.startsWith('B-') ? 'B' : n.startsWith('C-') ? 'C' : 'A';
  if (n === plikRaportu || (args.r01 ? n.startsWith('C-R01-') : WARIANTY.includes(wariant))) rmSync(join(out, n), { force: true });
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
  // Test megastacji zaczyna przelot od C03 niezależnie od domyślnego startu gry.
  const brama = wartosc === 'C' && !args.r01 ? '&podejscieC=C03' : '';
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&stoczniaKlocki=${wartosc}${brama}` });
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

// --przelot 1: na ciągu przez C03, wzdłuż ringu C01 → C02, do czterech portów i z obu ujęć miasta.
// Z --r01 1 obie pochylnie, kanał i wlot w cień Ziemi.
async function przelotC(S, r01 = null) {
  const { start, startWzdluz, srodek } = S.punkty;
  // HUD śledzi środek masy, a ustawGracza przyjmuje początek modelu. Po F9 porównujemy tę samą ramę.
  const przed = await json(`${HAK}.stats().gracz`);
  const lec = async (p, dystans) => {
    const c = Math.cos(p.kurs), s = Math.sin(p.kurs);
    const wynik = await json(`(async () => {
      const g = ${HAK}, { F, u } = g.wnetrze;
      g.ustaw({ pauza: true });
      const stery = { ...F.stery, naprzod: true };
      const t = [];
      for (let i = 0; i < 180; i++) {
        await F.zdalna.krokiTeraz(20, stery);
        const q = F.fiz.gracz.model.ramaM.o;
        const x = u.X + q[0] - ${p.x}, y = u.Y + q[1] - ${p.y};
        const droga = x * ${c} + y * ${s}, bok = y * ${c} - x * ${s};
        const lum = ${p === S.punkty.podejscia.CIEN} ? g.swiatlo.widocznosc(u.X + q[0], u.Y + q[1], q[2]).lum : undefined;
        t.push({ droga, bok, z: q[2], lum });
        if (droga > ${dystans}) break;
      }
      return t;
    })()`, 150000);
    const ostatni = wynik.at(-1), bok = Math.max(...wynik.map(r => Math.abs(r.bok)));
    console.log('Przelot C', ostatni, 'maks. odchylenie w bok', bok);
    if (!(ostatni.droga >= dystans && bok < 400 && wynik.every(q => Math.abs(q.z - p.z) < 80))) throw new Error('Atlas zszedł z osi korytarza C');
    if (p === S.punkty.podejscia.CIEN) {
      const polcien = wynik.find(q => q.lum > .15 && q.lum < .85);
      if (!(wynik[0].lum > .99 && polcien && ostatni.lum < .01)) throw new Error('Atlas nie przeciął półcienia Ziemi');
      return { start: wynik[0], polcien, ostatni, bok };
    }
    return { ostatni, bok };
  };
  if (r01) {
    // Pierwszy lot rusza z prawdziwego startu w F2. Pozostałe wymagają ustawienia Atlasa na innej osi.
    const { druga, kanal, dlugoscKanalu, dolot } = r01;
    const zF2 = await lec(S.punkty.podejscia.R01, dolot);
    await gracz(druga, druga.z, druga.kurs, S);
    const drugaPochylnia = await lec(druga, dolot);
    await gracz(kanal, kanal.z, kanal.kurs, S);
    const wzdluzKanalu = await lec(kanal, dlugoscKanalu);
    const p = S.punkty.podejscia.CIEN;
    await json(`${HAK}.ustaw({ pauza: false, klawisze: [] })`);
    await wybierzPodejscie('CIEN');
    await klatki(8);
    await zrzut('C-R01-16-dzien');
    const zacmienie = await lec(p, p.dlugosc * .91);
    await klatki(8);
    await zrzut('C-R01-17-cien-Ziemi');
    await json(`${HAK}.ustaw({ pauza: false, klawisze: [] })`);
    await wybierzPodejscie('NABRZEZE');
    const nabrzeze = await lec(S.punkty.podejscia.NABRZEZE, 14140);
    await json(`${HAK}.ustaw({ pauza: false, klawisze: [] })`);
    await wybierzPodejscie('TUNEL');
    const tunel = await lec(S.punkty.podejscia.TUNEL, 14800);
    await json(`${HAK}.ustaw({ pauza: false, klawisze: [] })`);
    return { zF2, drugaPochylnia, wzdluzKanalu, zacmienie, nabrzeze, tunel };
  }
  const kosmos = await lec(start, Math.hypot(srodek.x - start.x, srodek.y - start.y));
  await klatki(4);
  await gracz(startWzdluz, 0, startWzdluz.kurs, S);
  const wzdluz = await lec(startWzdluz, 21200);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'F9', code: 'F9', windowsVirtualKeyCode: 120 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'F9', code: 'F9', windowsVirtualKeyCode: 120 });
  await klatki(6);
  const stan = await json(`${HAK}.stats()`);
  const po = stan.gracz;
  const powrot = Math.hypot(...po.pozycja.map((v, i) => v - przed.pozycja[i]));
  if (!(powrot < 1 && po.kurs === przed.kurs && po.v < 1)) throw new Error('F9: odległość od startu ' + powrot);
  const porty = {};
  for (const p of S.punkty.porty) {
    const startPortu = S.punkty.podejscia[p.id];
    const ok = await json(`${HAK}.przelaczniki.ustaw('podejscieC', '${p.id}')`);
    if (!ok) throw new Error('Podejście ' + p.id);
    await klatki(5);
    porty[p.id] = await lec(startPortu, 14600);
  }
  const a = S.punkty.podejscia.MIASTO, b = S.punkty.bramy[0];
  await wybierzPodejscie('AURELIA');
  const aurelia = await lec(S.punkty.podejscia.AURELIA, 10000);
  await wybierzPodejscie('MIASTO');
  const miasto = await lec(a, Math.hypot(b.x - a.x, b.y - a.y) + 1800);
  await json(`${HAK}.przelaczniki.ustaw('podejscieC', 'C03')`);
  await klatki(5);
  return { kosmos, wzdluz, powrot, porty, miasto, aurelia };
}

async function wybierzPodejscie(id) {
  const ok = await json(`${HAK}.przelaczniki.ustaw('podejscieC', '${id}')`);
  if (!ok) throw new Error('Podejście ' + id);
  await klatki(8);
}

/** R01. Oś X biegnie wzdłuż kanału, Y w kosmos. Kadr podajemy w j. świata na wysokość okna. */
function oblotR01(S) {
  const p = S.punkty.porty.find(q => q.id === 'R01'), start = S.punkty.podejscia.R01;
  const c = Math.cos(p.kurs), s = Math.sin(p.kurs), lot = p.kurs - Math.PI / 2;
  const punkt = (x, y) => ({ x: p.x + c * x - s * y, y: p.y + s * x + c * y });
  const os = (start.x - p.x) * c + (start.y - p.y) * s;
  const y0 = (start.y - p.y) * c - (start.x - p.x) * s;
  const druga = { ...punkt(-os, y0), kurs: lot, z: start.z };
  const R = S.rim + S.przekroj.vKreg, baza = Math.hypot(p.x - S.srodekRingu.x, p.y - S.srodekRingu.y);
  const yKanalu = x => Math.sqrt(R * R - x * x) - baza;
  // Prosta symetrycznie względem osi łuku (odchylenie do 370 j. przy 1540 j. od osi do ściany).
  const pol = 8500;
  const kanal = { ...punkt(-pol, (yKanalu(0) + yKanalu(pol)) / 2), kurs: p.kurs, z: 0 };
  const kadr = (nazwa, x, y, wysokosc, kat, obrot, nad, kurs = lot, dx = 0, dy = 0) => ({
    nazwa: 'C-R01-' + nazwa, gracz: [punkt(x, y), 0, kurs],
    kam: { tryb: 'wolna', az: azNa(Math.cos(lot), Math.sin(lot)) + obrot, kat, zoom: H / wysokosc,
      przes: [c * dx - s * dy, s * dx + c * dy, nad] }
  });
  // Przy kanale obracamy także statek po stycznej, niezależnie od kierunku patrzenia kamery.
  const wzdluz = (nazwa, x, kier, wysokosc, kat, obrot, nad) => {
    const kurs = p.kurs - Math.asin(x / R) + (kier < 0 ? Math.PI : 0);
    return kadr(nazwa, x, yKanalu(x), wysokosc, kat, obrot, nad, kurs);
  };
  const lista = [
    kadr('02-panorama', os, 11200, 16200, 53, 32, 320, lot, -os, -7000),
    kadr('03-wlot', os, 10900, 3230, 81, -8, 320),
    kadr('04-pomosty', os, 8250, 1960, 81, 13, 135),
    kadr('05-suwnica', os, 3400, 1900, 86, 9, 235),
    kadr('06-ramiona', os, 2020, 1390, 80, 23, 80),
    kadr('07-wylot', -os, 6200, 2010, 85, 177, 175, lot + Math.PI),
    kadr('08-druga-pochylnia', -os, 8150, 5120, 58, -13, 290),
    kadr('09-uklad', -os, 6200, 15700, 24, -7, 250, lot, os, -3850),
    wzdluz('10-w-kanale', -8000, 1, 5510, 73, 103, 460),
    wzdluz('11-nabrzeze', 2700, -1, 4950, 70, 193, 530),
    wzdluz('12-od-ringu', 3750, -1, 12800, 47, -140, 320),
    wzdluz('13-ruch', 4200, -1, 3690, 80, -102, 240),
    kadr('19-burta', -7400, yKanalu(-7400) - 1205, 1020, 73, 23, -10, p.kurs),
    kadr('20-wzdluz', -7720, yKanalu(-7720), 2690, 77, 65, 80, p.kurs),
    wzdluz('22-portal', 7860, 1, 2680, 81, 80, 212),
    wzdluz('23-wewnatrz', 12450, 1, 2290, 84, 76, 80),
    kadr('24-dworzec', 6860, yKanalu(6860), 11600, 54, -36, 220, p.kurs-.14, 4010, -1170),
    wzdluz('25-ogrod', 5560, 1, 2970, 71, 37, 338),
    wzdluz('26-wylot', 16920, -1, 3070, 79, -108, 351),
    wzdluz('27-miasto', -1220, 1, 2300, 81, 91, 332)
  ];
  return { lista, druga, kanal, dlugoscKanalu: 2 * pol, dolot: y0 + 300 };
}

/** Wariant C — pozycja startowa jest w samej grze, kolejne punkty leżą w osi przelotu. */
function pozyC(S) {
  const { start, startWzdluz, srodek, bramy, doki } = S.punkty, yaw = startWzdluz.kurs;
  const az = azNa(Math.cos(yaw), Math.sin(yaw));
  const porty = S.punkty.porty.flatMap(p => {
    const ax = Math.cos(p.kurs), ay = Math.sin(p.kurs);
    const x = p.id === 'R01' ? 3110 : 0;
    const lot = p.kurs - Math.PI / 2;
    const w = (u, v) => ({ x: p.x + ax * u - ay * v, y: p.y + ay * u + ax * v });
    const azPortu = azNa(Math.cos(lot), Math.sin(lot));
    return [
      { nazwa: 'C-' + p.id, gracz: [w(x, 6150), 0, lot],
        kam: { tryb: 'wolna', az: azPortu - 26, kat: 46, zoom: 0.052, przes: [-x * ax, -x * ay, 350] } },
      { nazwa: 'C-' + p.id + '-wlot', gracz: [w(x, 11700), 0, lot],
        kam: { tryb: 'wolna', az: azPortu, kat: 72, zoom: 0.126, przes: [0, 0, 0] } }
    ];
  });
  const kadr = (nazwa, p, zoom, kat, obrot = 0, lot = yaw, z = 0) => ({ nazwa: 'C-' + nazwa, gracz: [p, z, lot],
    kam: kat ? { tryb: 'wolna', az: az + obrot, kat, zoom, przes: [0, 0, 0] } : { tryb: 'zablokowana', zoom } });
  const obwod = (nazwa, a, v, zoom, kat, obrot = 0, z = 0) => {
    const k = yaw - a, r = S.rim + v;
    const p = { x: S.srodekRingu.x - r * Math.sin(k), y: S.srodekRingu.y + r * Math.cos(k) };
    return kadr(nazwa, p, zoom, kat, obrot - a * 180 / Math.PI, k + (obrot < -90 ? Math.PI : 0), z);
  };
  const os = S.przekroj.vKreg;
  return [
    kadr('01-z-kosmosu', start, 0.033, 57, -61, start.kurs),
    kadr('02-podejscie', start, 0.17, 81, -90, start.kurs),
    kadr('02b-C03', bramy[2], 0.17, 81, -90, start.kurs),
    kadr('02c-C03-z-gory', bramy[2], 0.096, 0, 0, start.kurs),
    kadr('02d-rozjazd', { x: (srodek.x + bramy[2].x) / 2, y: (srodek.y + bramy[2].y) / 2 }, 0.17, 81, -90, start.kurs),
    kadr('02e-C01', startWzdluz, 0.17, 81),
    kadr('03-prog', bramy[0], 0.13),
    kadr('04-hala', srodek, 0.077),
    kadr('05-wnetrze', srodek, 0.22, 79, -8),
    kadr('06-dok', doki[1], 0.18),
    kadr('07-wylot', bramy[1], 0.14),
    kadr('08-przekroj', srodek, 0.046, 22, -90, start.kurs),
    kadr('09-droga', srodek, 0.024, 18, -90, start.kurs),
    kadr('10-droga-ukos', startWzdluz, 0.031, 51, -50),
    kadr('11-kanal', startWzdluz, 0.065, 47, 145),
    kadr('12-caly-ring', srodek, 0.02, 39, -90, start.kurs),
    kadr('13-dolot', start, 0.044, 46, -106, start.kurs),
    kadr('14-trasa', bramy[1], 0.052, 48, -136, yaw + Math.PI),
    obwod('15-korpus', -0.345, os, 0.041, 57, -32),
    obwod('16-strefy', 0.67, os + 1240, 0.044, 48, -125),
    obwod('17-kanal', -0.296, os, 0.094, 67, -9),
    obwod('18-pancerz', 0.865, os + 5900, 0.049, 71, -134),
    obwod('19-tarasy', -0.77, os, 0.039, 20, -81),
    obwod('20-os', 0.35, os, 0.068, 64, -152),
    obwod('21-habitat', -0.37, os, 0.058, 68, -26),
    obwod('22-miasto', -0.415, os - 500, 0.121, 78, -55),
    obwod('23-z-rufy', -0.325, os, 0.121, 78, -8),
    obwod('24-wstega', 0.46, os, 0.053, 61, -138),
    obwod('25-nad-pokladem', -0.66, os, 0.054, 32, -98),
    obwod('26-osiedla', -0.27, os, 0.098, 72, -79),
    // Zdjęcia porównawcze spoza normalnego pułapu gracza. Ujęcia startowe F2 sprawdzamy osobno.
    obwod('28-bloki', 1.06, 760, 0.305, 72, -54, 3210),
    obwod('29-panorama', 1.095, 1650, 0.165, 74, -133, 3230),
    obwod('30-zblizenie', 1.036, 420, 0.40, 72, -102, 3140),
    ...porty
  ];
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
    else if (Wn === 'C') {
      if (S.obraz.porty?.length !== 4) throw new Error('Brak portów z Blendera');
      if (!args.r01) {
        await zrzut('C-00-start');
        if (args.przelot) R.lot = await przelotC(S);
      }
      if (args.bezHud) {
        for (const type of ['keyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key: 'h', code: 'KeyH', windowsVirtualKeyCode: 72 });
      }
      const r01 = args.r01 ? oblotR01(S) : null;
      lista = r01 ? r01.lista : pozyC(S);
      if (r01) {
        await wybierzPodejscie('R01');
        const stan = await json(`${HAK}.stats()`);
        R.startR01 = { gracz: stan.gracz, kamera: stan.kamera };
        await zrzut('C-R01-01-start-F2');
        if (args.przelot) R.lot = await przelotC(S, r01);
        await wybierzPodejscie('D01');
        await zrzut('C-R01-14-dok-F2');
        await wybierzPodejscie('KANAL');
        await zrzut('C-R01-15-kanal-F2');
        await wybierzPodejscie('NABRZEZE');
        await zrzut('C-R01-18-nabrzeze-F2');
        await wybierzPodejscie('TUNEL');
        await zrzut('C-R01-21-tunel-F2');
        await wybierzPodejscie('R01');
      }
      else if (args.habitat) {
        await wybierzPodejscie('AURELIA');
        await zrzut('C-33-start-aurelia');
        await wybierzPodejscie('MIASTO');
        await zrzut('C-27-start-miasto');
        await json(`${HAK}.przelaczniki.ustaw('podejscieC', 'C03')`);
        await klatki(5);
        lista = lista.filter(p => /^C-(02e-|09-|15-|16-|17-|20-|2[1-9]-|30-)/.test(p.nazwa));
      }
      else if (args.korpus) lista = lista.filter(p => /^C-(09-|14-|1[5-9]-|20-|R01$)/.test(p.nazwa));
      await przejdz(lista, S);
    }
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
