// ŚWIATŁO TYLKO ZE ŹRÓDEŁ: te same sceny ringu i bitwy przy dawnym i nowym świetle (przełącznik F2), jedno uruchomienie gry. Zrzuty,
// jasność kadłuba i ringu osobno, czas karty stanów na zmianę, pamięć karty, potoki w klatce, błędy konsoli.
//   node scripts/webgpu/swiatlo-zasada.mjs [--sceny START,BRAMA,…] [--okret supercapital-mars] [--wrog supercapital-tn] [--rozm 2560x1440]
//     [--przelacznik id] [--stany dawne,nowe] [--rund 8] [--out .tmp/zasada/przed] [--limit 1500] [--sesja plik] [--query a=b&c=d]
// SCENY: START (domyślny start gry), BRAMA (między terminalami), KANAL, MIASTO (CENTRUM w dzień), WLOTNOC i NOC (brama i kanał w cieniu Ziemi),
// MIASTONOC (CENTRUM), BITWA-RING (nisko nad nocnym miastem), BITWA-SLONCE (pusty kosmos), BITWA-CIEN (za Ziemią), DOK (uchwyty D01),
// HALA (stacja C pod dachem, dzień), LOT (kanał, 500 m/s: czas karty z liczeniem map cienia, potoki i film krok po kroku). `--kadr gra` albo `--kadr kadlub` — tylko ten kadr sceny ringu.
// KADRY: `gra` — zwykła kamera, `kadlub` — kadłub na ok. 1/4 ekranu, `miasto` — ujęcie podejścia. W bitwie jest trafienie w
// ciemną burtę i wybuch 330 m od niej; `--bez 1` dokłada `kadlub-bez`, tę samą chwilę ze zgaszonym światłem wybuchu. Zegar gry i efektów stoi na czas zrzutów.
// LICZBY: luminancja liniowa obrazu po tonowaniu (0–1). `ciemne` — udział pikseli poniżej .02 (39 / 255), `jasne` — powyżej .8 (231 / 255).
// Maska kadłuba to rzut trójkątów poszycia, maska ringu — klatki z samym ringiem na dwóch tłach.
// Bez przełącznika w grze powstaje jeden stan: `dzis`. `--sesja plik`: gra zostaje otwarta, każda nowa linia pliku to opcje kolejnego przebiegu
// z bieżącym kodem narzędzia, linia `koniec` albo 100 s ciszy zamyka. Kod wyjścia 1: błąd sceny, strony, konsoli albo potok w klatce.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readPng } from './png.mjs';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const SCENY = ['START', 'BRAMA', 'KANAL', 'MIASTO', 'WLOTNOC', 'NOC', 'MIASTONOC', 'BITWA-RING', 'BITWA-SLONCE', 'BITWA-CIEN', 'HALA', 'LOT', 'DOK'];
/** Łuk [m] od R01: dzienne miasto z tym samym planem co nocne CENTRUM (`ogrodNoca + 7310` w `ukladStoczni.js`). */
const MIASTO_DZIEN = 31910;
/** Puste miejsce kosmosu [m, scena], najdalej od wszystkich ciał: najbliższa jest Wenus, 12 jej promieni dalej. */
const PUSTKA = [-80e6, -25e6];

/** Hak strony przed startem gry: ile pamięci karty trzymają żywe tekstury i bufory. */
function hakPamieci() {
  if (!self.GPUDevice || self.__zasadaKarta) return;
  const P = self.__zasadaKarta = { T: 0, B: 0, nazwy: {} }, D = GPUDevice.prototype, ile = new WeakMap();
  const TX = { r8: 1, rg8: 2, r16: 2, rg16: 4, r32: 4, rg32: 8, rgba16: 8, rgba32: 16, depth16unorm: 2, stencil8: 1, 'depth32float-stencil8': 8, 'depth24plus-stencil8': 8 };
  const bajty = (t) => {
    const f = t.format, bc = /^bc(\d)/.exec(f), tk = bc ? (bc[1] === '1' || bc[1] === '4' ? 8 : 16) : TX[f] ?? TX[/^(rgba|rg|r)\d+(?=[a-z])/.exec(f)?.[0]] ?? 4; let s = 0;
    for (let m = 0; m < t.mipLevelCount; m++) { let w = Math.max(1, t.width >> m), h = Math.max(1, t.height >> m); if (bc) { w = Math.ceil(w / 4); h = Math.ceil(h / 4); } s += w * h * tk * (t.dimension === '3d' ? Math.max(1, t.depthOrArrayLayers >> m) : t.depthOrArrayLayers); }
    return s * t.sampleCount;
  };
  const zdejmij = (r) => { if (r.n) { P[r.k] -= r.n; P.nazwy[r.l] -= r.n; r.n = 0; } }, poGc = new FinalizationRegistry(zdejmij);
  const dodaj = (o, k, n) => { const r = { k, n, l: k + ' ' + (o.label || '?') }; P.nazwy[r.l] = (P.nazwy[r.l] ?? 0) + n; ile.set(o, r); poGc.register(o, r); P[k] += n; return o; };
  const ct = D.createTexture, cb = D.createBuffer;
  D.createTexture = function (d) { const t = ct.call(this, d); return dodaj(t, 'T', bajty(t)); };
  D.createBuffer = function (d) { return dodaj(cb.call(this, d), 'B', d.size); };
  for (const K of [GPUTexture, GPUBuffer]) { const f = K.prototype.destroy; K.prototype.destroy = function () { const r = ile.get(this); if (r) zdejmij(r); return f.call(this); }; }
}

const LINIOWO = Float32Array.from({ length: 256 }, (_, k) => (k <= 10 ? k / 255 / 12.92 : ((k / 255 + .055) / 1.055) ** 2.4));
export function luminancja({ data, width, height }) {
  const L = new Float32Array(width * height);
  for (let i = 0; i < L.length; i++) L[i] = .2126 * LINIOWO[data[4 * i]] + .7152 * LINIOWO[data[4 * i + 1]] + .0722 * LINIOWO[data[4 * i + 2]];
  return L;
}
/** Średnia, mediana i udziały [%] pikseli, dla których `w(i)` jest prawdą. */
export function liczby(L, w = () => true) {
  let n = 0, s = 0, c = 0, j = 0; const H = new Uint32Array(1001);
  for (let i = 0; i < L.length; i++) { if (!w(i)) continue; const v = L[i]; n++; s += v; if (v < .02) c++; if (v > .8) j++; H[Math.min(1000, Math.round(v * 1000))]++; }
  if (n < 50) return null;
  let k = 0, m = 0; while (m < 1000 && (k += H[m]) < n / 2) m++;
  return { srednia: +(s / n).toFixed(4), mediana: m / 1000, ciemne: +(100 * c / n).toFixed(1), jasne: +(100 * j / n).toFixed(2), ekranu: +(100 * n / L.length).toFixed(1) };
}
/** Bity maski kadłuba (część rozdzielczości zrzutu) → funkcja piksela zrzutu. */
export function zMaski(m, W) {
  const B = Buffer.from(m.bity, 'base64'), k = W / m.W;
  return (i) => { const x = Math.floor((i % W) / k), y = Math.min(m.H - 1, Math.floor(Math.floor(i / W) / k)), q = y * m.W + x; return (B[q >> 3] >> (q & 7) & 1) === 1; };
}
/** Piksele zakryte ringiem: takie same na obu tłach maski. */
export function maskaRingu(a, b) { const n = a.width * a.height, M = new Uint8Array(n); for (let i = 0; i < n; i++) M[i] = Math.abs(a.data[4 * i] - b.data[4 * i]) + Math.abs(a.data[4 * i + 1] - b.data[4 * i + 1]) < 60 ? 1 : 0; return M; }

/** Jeden przebieg scen na otwartej grze. */
export async function przebieg({ cdp, logi, czysteLogi }, args) {
  const out = join(repo, args.out || '.tmp/zasada/zrzuty'), [W, HH] = String(args.rozm || '2560x1440').split('x').map(Number), rund = Number(args.rund) || 8;
  mkdirSync(out, { recursive: true });
  const STRONA = `import('/scripts/webgpu/swiatlo-zasada-strona.js?v=${Date.now()}')`;
  const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t)), S = (w, t) => js(`${STRONA}.then((m) => m.${w})`, t);
  const wybrane = args.sceny ? String(args.sceny).split(',') : SCENY; for (const s of wybrane) if (!SCENY.includes(s)) throw new Error(`nieznana scena ${s} (są: ${SCENY.join(', ')})`);
  const raport = { okret: args.okret, rozm: [W, HH], przelacznik: null, sceny: {}, uwagi: [] }; let kod = 0;
  // powtórka części scen do tego samego katalogu: reszta raportu zostaje
  if (args.powtorka && existsSync(join(out, 'raport.json'))) raport.sceny = JSON.parse(readFileSync(join(out, 'raport.json'), 'utf8')).sceny;
  const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };
  await S('interfejs(false)'); await S('bezSnopow()');
  const P = raport.przelacznik = await S(`przelacznik(${JSON.stringify(args.przelacznik || null)})`), stany = P ? String(args.stany || 'dawne,nowe').split(',') : ['dzis'], id = JSON.stringify(P?.id ?? null);
  if (args.przelacznik && !P) zle('nie ma przełącznika ' + args.przelacznik);
  console.log('stany:', stany.join(', '), P ? `(${P.id})` : '(gra nie ma jeszcze przełącznika)'); raport.scena = await S('spisSceny()');
  const zdjecie = async (n) => { const p = join(out, `${n}.png`); await screenshotPng(cdp, p); return p; };

  /** Zrzut kadru w każdym stanie i liczby osobno dla kadłuba, ringu i reszty. */
  async function kadr(scena, nazwa, opis, { ring = true, karta = false } = {}) {
    const w = (raport.sceny[scena] ??= {})[nazwa] = { kamera: opis, stany: {} }, L = {};
    for (const s of stany) { await S(`stan(${id}, '${s}')`); L[s] = luminancja(readPng(await zdjecie(`${scena}-${nazwa}-${s}`))); }
    const m = await S('maskaKadluba(1280, 720)'), kadlub = m.udzial > .0005 ? zMaski(m, W) : null; let R = null;
    if (ring) {
      const [a, b] = [join(out, 'maska-a.png'), join(out, 'maska-b.png')];
      await S('tloMaski([.6, 0, .6])'); await screenshotPng(cdp, a); await S('tloMaski([0, .6, 0])'); await screenshotPng(cdp, b); await S('tloMaski(null)');
      R = maskaRingu(readPng(a), readPng(b));
    }
    for (const s of stany) w.stany[s] = { kadr: liczby(L[s]), kadlub: kadlub && liczby(L[s], kadlub), ring: R && liczby(L[s], (i) => R[i] === 1 && !(kadlub && kadlub(i))), tlo: liczby(L[s], (i) => !(R && R[i]) && !(kadlub && kadlub(i))) };
    if (karta) { w.karta = await S(`karta(${id}, ${JSON.stringify(stany)}, ${rund})`, 240000); await S(`stan(${id}, '${stany.at(-1)}')`); }
    for (const s of stany) { const q = w.stany[s], f = (x) => (x ? `${x.srednia.toFixed(3)} (ciemne ${x.ciemne}%, jasne ${x.jasne}%)` : '—'); console.log(`${scena}-${nazwa}-${s}`.padEnd(30), 'kadłub', f(q.kadlub), '| ring', f(q.ring), '| kadr', f(q.kadr), w.karta ? `| karta ${w.karta[s].q1} ms` : ''); }
    if (w.karta?.drozej) console.log(''.padEnd(30), 'nowe drożej o', JSON.stringify(w.karta.drozej), 'ms');
  }
  /** Kierunek dziobu obrócony o `st` stopni (dodatnie w lewo). */
  const odDziobu = (g, st) => [Math.cos(g.kurs + st * Math.PI / 180), Math.sin(g.kurs + st * Math.PI / 180)].map((v) => +v.toFixed(5));
  const zapisz = (scena, k, v) => { (raport.sceny[scena] ??= {})[k] = v; };

  /** Okręt w miejscu ringu: zwykła kamera i kadłub na ćwiartce ekranu. */
  async function wRingu(scena, { st = 28, kat = 68, bezKadruGry = false } = {}) {
    zapisz(scena, 'slonce', await S('slonce()'));
    if (!bezKadruGry && args.kadr !== 'kadlub') { const o = await S('kadrGry()'); await S('stoj(true)'); await kadr(scena, 'gra', o, { karta: true }); await S('stoj(false)'); }
    if (args.kadr === 'gra') return;
    await S('stoj(true)');
    const [x, y] = odDziobu(await S('gracz()'), st);
    await kadr(scena, 'kadlub', await S(`kadrKadluba(${x}, ${y}, ${kat})`), { karta: true }); await S('stoj(false)');
  }
  /** Salwa, trafienie i wybuch przy ciemnej burcie: odwróconej od Słońca, a nad ringiem w cieniu Ziemi prawej. */
  async function bitwa(scena, { x, y, z, kurs, ring = false, przod, bok }) {
    await S(`postaw(${x}, ${y}, ${z}, ${kurs})`); await S(`czekaj(${ring ? 5000 : 2500})`);
    const s = await S('slonce()'), g = await S('gracz()'), prawa = [Math.sin(g.kurs), -Math.cos(g.kurs)], c = ring ? prawa : s.kier.map((v) => -v), C = JSON.stringify(c);
    zapisz(scena, 'slonce', s);
    const sal = await S(`salwa(${C}, '${args.wrog || 'supercapital-tn'}', ${JSON.stringify({ przod, bok })})`); zapisz(scena, 'salwa', sal); if (!sal.strzaly) zle(`${scena}: okręt nie strzelił`);
    // oko po ciemnej stronie, patrzy ku burcie lekko od rufy
    const k = Math.atan2(-c[1], -c[0]) + .45, kam = `kadrKadluba(${Math.cos(k).toFixed(5)}, ${Math.sin(k).toFixed(5)}, 66)`;
    const o = await S(kam); zapisz(scena, 'wybuchy', await S(`wybuchy(${C})`));
    if (args.bez) { zapisz(scena, 'swiatlaSalwy', await S('blyski(false)')); await kadr(scena, 'kadlub-bez', o, { ring }); }
    zapisz(scena, 'swiatla', await S('blyski(true)')); await kadr(scena, 'kadlub', o, { ring, karta: true });
    await kadr(scena, 'gra', await S('kadrGry()'), { ring, karta: true });
    await S('poBitwie()');
    if (args.bez) for (const st of stany) { const a = raport.sceny[scena]['kadlub-bez'].stany[st].kadlub, b = raport.sceny[scena].kadlub.stany[st].kadlub; if (a && b) console.log(`  ${scena} ${st}: światło wybuchów rozjaśnia ciemną burtę ${a.srednia} → ${b.srednia}`); }
  }
  const podejscie = async (n, s = null, ms = 5000) => { await S(`podejscie('${n}', ${s})`); await S(`czekaj(${ms})`); };

  const ROB = {
    // pierwszy kadr bez dotykania kamery: to, co gracz widzi po wczytaniu
    START: async () => { if (args.powtorka) { await podejscie('BRAMA'); await S('kadrGry()'); } else await S('czekaj(2500)'); await S('stoj(true)'); await kadr('START', 'gra', 'start gry', { karta: true }); await S('stoj(false)'); await wRingu('START', { bezKadruGry: true }); },
    BRAMA: async () => { await podejscie('SLUZA'); await wRingu('BRAMA', { st: 24, kat: 72 }); },
    KANAL: async () => { await podejscie('KANAL'); await wRingu('KANAL', { st: -30, kat: 66 }); },
    MIASTO: async () => { await podejscie('CENTRUM', MIASTO_DZIEN, 6500); await S('stoj(true)'); await kadr('MIASTO', 'miasto', 'CENTRUM w dzień', { karta: true }); await S('stoj(false)'); await wRingu('MIASTO', { st: 32, kat: 58 }); },
    WLOTNOC: async () => { await podejscie('WLOTNOC'); await wRingu('WLOTNOC'); },
    NOC: async () => { await podejscie('NOC'); await wRingu('NOC', { st: -30, kat: 66 }); },
    MIASTONOC: async () => { await podejscie('CENTRUM', null, 6500); zapisz('MIASTONOC', 'slonce', await S('slonce()')); await S('stoj(true)'); await kadr('MIASTONOC', 'miasto', 'CENTRUM', { karta: true }); await S('stoj(false)'); },
    // ta sama kolumna miasta co MIASTONOC, okręt ok. 700 m nad ulicami
    'BITWA-RING': async () => { const q = await js(`(() => { const s = window.__gra.stocznia.stan(), A = s.punkty.podejscia.CENTRUM; return { x: A.x, y: A.y, kurs: A.kurs }; })()`); await bitwa('BITWA-RING', { ...q, z: 300, ring: true }); },
    'BITWA-SLONCE': async () => { const [x, y] = PUSTKA; await bitwa('BITWA-SLONCE', { x, y, z: 0, kurs: Math.atan2(-y, -x) - Math.PI / 2 }); },
    'BITWA-CIEN': async () => { const E = await S("kula('earth')"), l = Math.hypot(E.x, E.y), e = [E.x / l, E.y / l]; await bitwa('BITWA-CIEN', { x: E.x + e[0] * 2.2 * E.R, y: E.y + e[1] * 2.2 * E.R, z: 0, kurs: Math.atan2(-e[1], -e[0]) - Math.PI / 2 }); },
    HALA: async () => { await podejscie('KANAL', 47200); await wRingu('HALA', { st: -30, kat: 66 }); },
    DOK: async () => { const d = await S('dokuj()', 160000); zapisz('DOK', 'dok', d); console.log('dok', JSON.stringify(d)); if (d.faza !== 'stoi') zle('DOK: okręt nie stanął w uchwytach'); await wRingu('DOK', { st: 30, kat: 52 }); },
    LOT: async () => {
      for (const s of [...stany, ...stany]) { await S(`stan(${id}, '${s}')`); const w = await S('przelot(500, 6000)'); ((raport.sceny.LOT ??= {})[s] ??= []).push(w); console.log('LOT', s, JSON.stringify(w)); }
      await S(`stan(${id}, '${stany.at(-1)}')`); await S('stoj(true)');
      for (let k = 0; k < 4; k++) { await zdjecie(`LOT-krok${k}`); await S('przesunOkret(4)'); }
      await S('stoj(false)');
    }
  };
  for (const s of wybrane) {
    const t0 = Date.now();
    try { await ROB[s](); } catch (e) { zle(`${s}: ${String(e?.stack || e).slice(0, 500)}`); await S('tloMaski(null)').catch(() => 0); await S('poBitwie()').catch(() => 0); }
    const k = await S('koniec()'); zapisz(s, 'pamiec', k.pamiec); zapisz(s, 'potoki', { sync: k.sync, ...k.licznik });
    console.log(`— ${s} ${((Date.now() - t0) / 1000).toFixed(0)} s, pamięć karty ${JSON.stringify(k.pamiec)}, potoki ${k.sync} / ${k.licznik.potoki}`);
    writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  }
  raport.pamiecCieni = await S("pamiecNazwy('ringCien|pole ringu')"); console.log('pamięć nowego światła [MB]', JSON.stringify(raport.pamiecCieni));
  await S('interfejs(true)');
  const k = raport.koniec = await S('koniec()'); raport.logi = [...new Set(logi.errors().filter((l) => !/favicon/.test(l)))].slice(0, 20); czysteLogi();
  if (k.licznik.potoki) zle(`potoki w klatce: ${k.licznik.potoki} ${JSON.stringify(k.licznik.nazwy).slice(0, 400)}`);
  for (const b of k.bledy.slice(0, 8)) zle('strona: ' + b.slice(0, 400)); for (const l of raport.logi.slice(0, 8)) zle('konsola: ' + l.slice(0, 400));
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  console.log(kod ? 'SĄ UWAGI' : 'OK', out); return kod;
}

async function main() {
  const args = parseArgs(), [W, HH] = String(args.rozm || '2560x1440').split('x').map(Number); args.okret ??= 'supercapital-mars';
  const { server, base } = await startVite(5890 + Math.floor(Math.random() * 30));
  // Bez zaokrąglania znaczników czasu karty do 0,1 ms na pass: mierzona różnica bywa mniejsza.
  const chrome = await startChrome({ width: W, height: HH, takt: true, extraArgs: ['--enable-webgpu-developer-features', '--disable-dawn-features=timestamp_quantization'] }), { cdp } = chrome, logi = await attachLogs(chrome);
  const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
  setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 1500) * 1000).unref();
  const gra = { cdp, logi, czysteLogi: () => logi.clear() }; let kod = 0;
  try {
    const t0 = Date.now(), stan = () => evaluate(cdp, `(() => { const h = window.__gra; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`).then(JSON.parse).catch(() => null);
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `(${hakPamieci})()` });
    await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy&okretGracza=${args.okret}${args.query ? '&' + args.query : ''}` });
    for (;;) { const s = await stan(); if (s?.error) throw new Error('strona: ' + s.error); if (s?.ready) break; if (Date.now() - t0 > 420000) throw new Error('strona nie wstała'); await sleep(500); }
    console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s`, await evaluate(cdp, `JSON.stringify((({ czasy, warmup }) => ({ czasy, warmup }))(window.__gra.stats()))`).catch(() => ''));
    kod = await przebieg(gra, args);
    // Sesja: jedno miejsce w kolejce Chrome wystarcza na poprawianie narzędzia i powtórkę wybranych scen.
    if (args.sesja) for (let zrobione = 0, cisza = Date.now(); Date.now() - cisza < 100000;) {
      const linie = existsSync(args.sesja) ? readFileSync(args.sesja, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean) : [];
      if (linie.length <= zrobione) { await sleep(1000); continue; }
      const linia = linie[zrobione++]; if (linia === 'koniec') break;
      console.log('— sesja:', linia);
      try { kod = await (await import(`./swiatlo-zasada.mjs?v=${Date.now()}`)).przebieg(gra, { ...args, ...parseArgs(linia.split(/\s+/)), powtorka: '1' }); } catch (e) { console.error(e); kod = 1; }
      cisza = Date.now();
    }
  } catch (e) { console.error(e); kod = 1; for (const l of logi.errors().slice(0, 10)) console.log(l.slice(0, 500)); }
  await zamknij(); process.exit(kod);
}
if (!import.meta.url.includes('?v=') && !process.env.SWIATLO_ZASADA_TEST) await main();
