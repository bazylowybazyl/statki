// Rozmycie ruchu (nowa gra, reguła `rozmycie-ruchu`) — zrzuty par „bez / z” i pomiar kosztu na karcie.
//
//   node scripts/webgpu/rozmycie-ruchu.mjs [--out .tmp/rozmycie-ruchu] [--rozm 2560x1440] [--sceny kanal,mijanka,seria,hiper,walka]
//        [--v 30000] [--pomiar 1] [--rundy 6] [--query klucz=wartość]
//
// Jedno wczytanie gry (kanał ringu Terra Novy, podejście KANAL), sceny po kolei w tej samej stronie:
//   kanal    kanał ringu, Atlas `--v` j./s (gra w pauzie, prędkość odniesienia z haka `rozmycie.podglad`): wyłączone,
//            umiarkowane, mocne oraz mała prędkość (dopalacz 1440 j./s) — ta ostatnia ma być równa „wyłączone”,
//   mijanka  obok gracza okręt lecący równo (ma być ostry) i z przeciwka 28 km/s (ma się smużyć mocniej niż świat),
//   seria    8 kolejnych klatek jak przy 60 kl./s (co v / 60) i to samo miejsce osiągnięte krokami jak przy 240 kl./s
//            (co v / 240): wspólny kadr obu przebiegów ma być ten sam, a kadr o krok wcześniejszy wyraźnie inny,
//   hiper    prawdziwy hipercruise obok ringu, ok. 30 tys. j./s, kamera za rufą: planeta, gwiazdy i okręt ostre, dawne
//            smugi pyłu bez zmian,
//   walka    przeciwnik z AI, ogień i dopalacz: rozmycie „nieczynne”, obraz jak przy wyłączonym przełączniku.
// `--pomiar 1`: czas karty na zmianę w tej samej zatrzymanej klatce (wyłączone / umiarkowane / mocne, `--rundy` rund) —
// mediana, dolny decyl i minimum; przy zajętej karcie bierz minimum. Kod wyjścia 1 przy błędzie strony, pipeline'ie
// kompilowanym w klatce gry albo niezgodności warunków wyżej.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
import { readPng } from './png.mjs';

const args = parseArgs();
const out = join(repo, args.out || '.tmp/rozmycie-ruchu');
const [W, H] = String(args.rozm || '2560x1440').split('x').map(Number);
const SCENY = new Set(String(args.sceny || 'kanal,mijanka,seria,hiper,walka').split(',').filter(Boolean));
const V = Number(args.v) || 30000;
mkdirSync(out, { recursive: true });
const raport = { czas: new Date().toISOString(), rozm: [W, H], v: V, sceny: {}, bledy: [] };

const { server, base } = await startVite(5860 + Math.floor(Math.random() * 30));
const chrome = await startChrome({ width: W, height: H, takt: true });
const koniec = async (kod) => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } process.exit(kod); };
const limit = setTimeout(() => { console.error('LIMIT CZASU'); koniec(3); }, (Number(args.limit) || 10) * 60000);
limit.unref();
const { cdp } = chrome;
const L = await attachLogs(chrome);
const json = async (w, t = 90000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));
// Zrzut CDP potrafi złapać klatkę sprzed ostatniego polecenia — trzy klatki zapasu, zanim kadr trafi do pliku.
const zrzut = async (nazwa) => { const f = join(out, `${nazwa}.png`); await json('__gra.runFrames(3)'); await screenshotPng(cdp, f); return f; };
/** Kamera w ringu dojeżdża sprężyną po każdym przestawieniu okrętu (także w pauzie) — porównania dopiero, gdy stoi. */
const spokoj = (ms = 2500) => json(`(async () => { const t0 = performance.now(); while (performance.now() - t0 < ${ms}) await __gra.runFrames(3); return 1; })()`);
const tryb = (t) => json(`(async () => { __gra.przelaczniki.ustaw('rozmycieRuchu', '${t}'); await __gra.runFrames(6); return __gra.rozmycie.stan(); })()`);
const ped = (v) => json(`(async () => { const R = __gra.wnetrze.okr3d.obrazGracza().rama.R; __gra.rozmycie.podglad(${v === null ? 'null' : `[R[0] * ${v}, R[3] * ${v}, R[6] * ${v}]`}); await __gra.runFrames(6); return __gra.rozmycie.stan(); })()`);
/** Odsetek pikseli różnych o więcej niż 8 / 255 (ruch uliczny jedzie też w pauzie — szum tła osobno). */
function roznica(fa, fb) {
  const a = readPng(fa), b = readPng(fb), n = a.width * a.height;
  let d = 0;
  for (let i = 0; i < n; i++) { const o = i * 4; if (Math.max(Math.abs(a.data[o] - b.data[o]), Math.abs(a.data[o + 1] - b.data[o + 1]), Math.abs(a.data[o + 2] - b.data[o + 2])) > 8) d++; }
  return +(100 * d / n).toFixed(3);
}
const wymagaj = (ok, t) => { if (!ok) raport.bledy.push(t); console.log(`  ${ok ? 'ok  ' : 'ZLE '} ${t}`); };

try {
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&planeta21=ring&podejscieC=KANAL${args.query ? `&${args.query}` : ''}` });
  for (const t0 = Date.now(); ;) {
    let s = null;
    try { s = await json('(window.__gra ? { r: !!__gra.ready, e: __gra.error && String(__gra.error) } : null)', 20000); } catch { /* ładuje się */ }
    if (s?.e) throw new Error(`strona: ${s.e}`);
    if (s?.r) break;
    if (Date.now() - t0 > 300000) throw new Error('strona nie wstała');
    await sleep(500);
  }
  await json(`(async () => { document.body.classList.add('bez-hud'); __gra.stocznia.porcje?.(false); await __gra.runFrames(20); __gra.ustaw({ pauza: true }); await __gra.runFrames(10); return 1; })()`);

  if (SCENY.has('kanal')) {
    console.log('kanal');
    const S = raport.sceny.kanal = {};
    await tryb('umiarkowane'); S.wolno = await ped(1440);
    const wolno = await zrzut('kanal-wolno');
    await tryb('wylaczone'); const bez = await zrzut('kanal-0-wylaczone'), bez2 = await zrzut('kanal-0-powtorka');
    S.szum = roznica(bez, bez2); S.wolnoWobecWylaczonego = roznica(bez, wolno);
    wymagaj(S.wolno.aktywne === false && S.wolnoWobecWylaczonego <= S.szum + 0.6, `mała prędkość bez rozmycia (różnica ${S.wolnoWobecWylaczonego}%, szum tła ${S.szum}%)`);
    await ped(V);
    for (const t of ['umiarkowane', 'mocne']) { S[t] = await tryb(t); await zrzut(`kanal-${t}`); }
    wymagaj(S.umiarkowane.aktywne && S.mocne.aktywne, `rozmycie czynne przy ${V} j./s`);
  }

  if (SCENY.has('seria')) {
    console.log('seria');
    const S = raport.sceny.seria = {};
    await ped(V);
    // okręt z kamerą przesuwa się wzdłuż ringu samym początkiem fizyki (w pauzie); styczna wystarcza na 4 km
    await json(`(() => { const W = __gra.wnetrze, R = W.okr3d.obrazGracza().rama.R, b = { X: W.u.X, Y: W.u.Y }; window.__krok = async (s) => { W.u.X = b.X + R[0] * s; W.u.Y = b.Y + R[3] * s; W.okr3d.ustawPoczatek(W.u.X, W.u.Y, 0); await __gra.runFrames(1); return s; }; return 1; })()`);
    for (const t of ['wylaczone', 'umiarkowane']) {
      await tryb(t);
      for (let i = 0; i < 8; i++) { await json(`__krok(${i * V / 60})`); await zrzut(`seria-${t}-60kl-${i}`); }
    }
    await spokoj(); const a = await zrzut('seria-wspolny-60kl');
    await json('__krok(0)');
    for (let i = 1; i < 28; i++) await json(`__krok(${i * V / 240})`);
    await spokoj(); const k = await zrzut('seria-krok-wczesniej-240kl');
    await json(`__krok(${28 * V / 240})`);
    await spokoj(); const b = await zrzut('seria-wspolny-240kl'), c = await zrzut('seria-wspolny-240kl-powtorka');
    // kontrola czułości: kadr o jeden krok (V / 240) wcześniej MUSI się wyraźnie różnić, a powtórka tego samego — prawie nie
    // (zostaje ruch uliczny ringu, który jedzie też w pauzie)
    S.szum = roznica(b, c); S.roznica = roznica(a, b); S.krokWczesniej = roznica(k, b);
    wymagaj(S.szum < 8 && S.krokWczesniej > 25, `porównanie jest czułe: powtórka ${S.szum}%, krok wcześniej ${S.krokWczesniej}%`);
    wymagaj(S.roznica < 8, `to samo miejsce przy 60 i 240 kl./s: różnica ${S.roznica}%`);
    await json('__krok(0)');
  }

  if (SCENY.has('mijanka')) {
    console.log('mijanka');
    await ped(V);
    raport.sceny.mijanka = await json(`(async () => { const h = __gra, W = h.wnetrze, f = W.fiz, R = W.okr3d.obrazGracza().rama.R, k = [R[0], R[3]], p = f.gracz.model.bodies[0].pos;
      h.ustaw({ pauza: false }); const dod = (bok, kurs) => W.F.dodajOkret('bellator', { x: p.x + k[0] * 1500 + k[1] * bok, y: p.y + k[1] * 1500 - k[0] * bok, z: p.z, kurs, dzialajacy: false, strona: 'neutralny' });
      const kr = Math.atan2(k[1], k[0]), a = await dod(900, kr), b = await dod(-900, kr + Math.PI); h.ustaw({ pauza: true }); await h.runFrames(6);
      // w pauzie lustro trzyma wpisaną prędkość — obraz jak w chwili mijania
      for (const [id, v] of [[a, ${V}], [b, -28000]]) { const o = f.okrety.find((q) => q.id === id); o.model.bodies[0].vel.x = k[0] * v; o.model.bodies[0].vel.y = k[1] * v; }
      await h.runFrames(6); return h.rozmycie.stan(); })()`);
    for (const t of ['wylaczone', 'umiarkowane']) { await tryb(t); await zrzut(`mijanka-${t}`); }
  }

  if (SCENY.has('hiper')) {
    console.log('hiper');
    await tryb('umiarkowane'); await ped(null);
    const S = raport.sceny.hiper = await json(`(async () => { const h = __gra, W = h.wnetrze; h.ustaw({ pauza: false }); await h.runFrames(3);
      const og = W.okr3d.obrazGracza().rama, R = og.R, k = [R[0], R[3]], p = h.kule().find((c) => c.id === 'planeta21');
      const rx = W.u.X + og.pos[0] - p.x, ry = W.u.Y + og.pos[1] + p.y, r = Math.hypot(rx, ry), n = [rx / r, ry / r];
      await W.F.ustawGracza(og.pos[0] + n[0] * 16500 - k[0] * 120000, og.pos[1] + n[1] * 16500 - k[1] * 120000, 5200, Math.atan2(k[1], k[0])); await h.runFrames(6);
      h.kamera({ tryb: 'wolna', az: Math.atan2(-k[0], k[1]) * 180 / Math.PI + 14, kat: 74, zoom: 0.2 * innerHeight / 1440, przes: [0, 0, 0] });
      await h.naped.hiper(); h.ustaw({ klawisze: ['KeyW'] });
      const t0 = performance.now(); while (h.stats().gracz.v < 28000 && performance.now() - t0 < 25000) await h.runFrames(2);
      h.ustaw({ klawisze: [], pauza: true }); await h.runFrames(4); return { v: h.stats().gracz.v, st: h.rozmycie.stan() }; })()`);
    await zrzut('hiper-umiarkowane'); await tryb('wylaczone'); await zrzut('hiper-wylaczone');
    wymagaj(S.st.aktywne === true && S.v >= 28000, `hipercruise ${Math.round(S.v)} j./s z rozmyciem`);
    await json(`(async () => { const h = __gra; h.kamera({ tryb: 'zablokowana' }); h.ustaw({ pauza: false }); h.naped.przerwij?.(); await h.reset(); await h.runFrames(20); return 1; })()`);
  }

  if (SCENY.has('walka')) {
    console.log('walka');
    await tryb('umiarkowane'); await ped(null);
    await json(`(async () => { const h = __gra; h.ustaw({ pauza: false }); await h.runFrames(5); await h.ai.dodaj('bellator', { odl: 5000 }); h.ai.ogienGracza([1, 2, 3], true); h.ustaw({ klawisze: ['KeyW', 'ShiftLeft'] }); return 1; })()`);
    const przed = await json('__gra.rozmycie.stan().klatki');
    await sleep(5000);
    const s = raport.sceny.walka = await json(`(async () => { const h = __gra; const v = h.stats().gracz.v, st = h.rozmycie.stan(); h.ustaw({ klawisze: [], pauza: true }); h.ai.ogienGracza([1, 2, 3], false);
      // kadr bitwy dojeżdża, a wybuchy gasną także w pauzie — porównanie dopiero na nieruchomym obrazie
      const t0 = performance.now(); while (performance.now() - t0 < 6000) await h.runFrames(4); return { v, st }; })()`);
    s.klatekZRozmyciem = s.st.klatki - przed;
    wymagaj(s.klatekZRozmyciem === 0, `walka przy ${Math.round(s.v)} j./s: klatek z rozmyciem ${s.klatekZRozmyciem}`);
    await tryb('wylaczone'); const b = await zrzut('walka-wylaczone'), c = await zrzut('walka-powtorka');
    await tryb('umiarkowane'); const a = await zrzut('walka-umiarkowane');
    s.szum = roznica(b, c); s.roznica = roznica(a, c);
    wymagaj(s.szum < 8 && s.roznica <= s.szum + 2, `ten sam kadr walki: różnica ${s.roznica}%, szum tła ${s.szum}%`);
  }

  if (args.pomiar) {
    console.log('pomiar');
    await json('__gra.ustaw({ pauza: true })'); await ped(V);
    const p = raport.pomiar = await json(`(async () => { const T = ['wylaczone', 'umiarkowane', 'mocne'], w = Object.fromEntries(T.map((t) => [t, { r: [], c: [] }]));
      for (let k = 0; k < ${Number(args.rundy) || 6}; k++) for (const t of (k % 2 ? [...T].reverse() : T)) {
        __gra.przelaczniki.ustaw('rozmycieRuchu', t); await __gra.runFrames(30); let sr = Core3D.gpuFrameSamples, sc = Core3D.gpuComputeSamples; const t0 = performance.now();
        while (performance.now() - t0 < 1000) { await __gra.runFrames(1); if (Core3D.gpuFrameSamples !== sr) { sr = Core3D.gpuFrameSamples; w[t].r.push(Core3D.gpuFrameMs); } if (Core3D.gpuComputeSamples !== sc) { sc = Core3D.gpuComputeSamples; w[t].c.push(Core3D.gpuComputeMs); } } }
      const m = (a) => { const q = a.slice().sort((x, y) => x - y); return { mediana: +q[q.length >> 1].toFixed(3), decyl: +q[Math.floor(q.length * 0.1)].toFixed(3), min: +q[0].toFixed(3), n: q.length }; };
      return Object.fromEntries(T.map((t) => [t, { rysunek: m(w[t].r), compute: m(w[t].c) }])); })()`, 120000);
    for (const [t, q] of Object.entries(p)) console.log(`  ${t.padEnd(12)} rysunek ${q.rysunek.mediana} ms (decyl ${q.rysunek.decyl}, min ${q.rysunek.min}) · compute ${q.compute.mediana} (decyl ${q.compute.decyl}, min ${q.compute.min})`);
  }
  const st = await json('(() => { const s = __gra.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }; })()');
  wymagaj(!st.bledy.length, `strona bez błędów ${st.bledy.join(' | ').slice(0, 400)}`);
  wymagaj(st.sync === 0, `pipeline'y kompilowane w klatce gry: ${st.sync} ${st.nazwy.join(', ')}`);
} catch (e) {
  raport.bledy.push(String(e?.stack || e), ...L.errors().slice(0, 8));
  console.error(e);
}
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
console.log(`raport ${join(out, 'raport.json')}${raport.bledy.length ? `\nBŁĘDY:\n${raport.bledy.join('\n')}` : ''}`);
await koniec(raport.bledy.length ? 1 : 0);
