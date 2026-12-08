// Zniszczenia w mieście (lot Bellatorem, etap 2: strzelanie i fizyka wiązanych wokseli) — harness bez okna.
//
// node scripts/webgpu/miasto-zniszczenia.mjs [--rozm 1600x1000] [--out .tmp/miasto-zniszczenia/<katalog>]
//   [--scenariusz ostrzal|taran|skora|stoi|przewrot|baza — kilka po przecinku, oba, wszystko] [--kadr centrum]
//   [--cel <id budynku>] [--ogien 6] [--chwile 0.5,1.5,3,5,8,12] [--celPrzewrot <id>] [--chwilePrzewrotu 0.4,1,2,…]
//   [--zoomPrzewrot 1.4] [--ile 5] [--stoiS 6] [--nagraj 1 — klatki screencastu przewrotu, ostrzału i taranu do GIF-ów]
//   [--zoom <px/m>] [--query "…"] [--mimoGry 1] [--takt 0] [--dopalacz 1 --taranS 8 — taran z dopalaczem]
//   [--slad 1 — taran: profil CPU strony i długie klatki → <out>/taran-slad.json, taran.cpuprofile]
//   [--bron tempest|yamato|helios — grupa w ręku w ostrzale] [--scenariusz bronie: każda broń na tym samym budynku
//   (--bronie tempest,yamato,helios --chwileBroni 0.15,0.5,1.2,2.5,4 --zoomBroni <px/m>) i Yamato w grunt obok
//   (krater, --chwileKrateru, --bezKrateru 1)] [--giete 1 — cel (skóra, ostrzał, taran) i budynki „stoi” spośród budynków
//   GIĘTYCH po łuku, najmocniej wygięte najpierw] [--scenariusz dol: okręt nisko, cel pod okrętem (tylko dolna bateria)
//   i wieża z boku na wysokości okrętu (obie) — strzały z góry i z dołu, przez kadłub ma być 0; --zDol, --bokDol,
//   --bronieDol tempest,yamato, --ogienDol, --zoomDol, --celA, --celB]
// Strona złożona (`dema/miasto-razem.html?panel=0`) na WŁASNYM porcie Vite (5611+; 5173 to serwer użytkownika), Chrome
// bez okna. Czeka na szablony wokseli (wątek budowy), celuje kursorem w budynek najbliżej środka kadru (albo --cel),
// trzyma ogień (LPM) przez --ogien s i robi kadry w chwilach --chwile od pierwszego strzału; taran: okręt pełnym ciągiem
// w budynek przed dziobem (z dopalaczem: długi przelot, liczniki puli, wypierania i przelotów przez śpiące modele —
// `przeloty` ma być 0; kadr gruntu jak 5120 × 1440 daje `--rozm 2560x720`). Raport: <out>/raport.json (liczby zniszczeń, odstępy klatek, pipeline'y w klatce — ma być 0,
// błędy konsoli), kadry <out>/<scenariusz>-tN.png. Tylko gdy użytkownik nie gra (procesy gier — wstrzymanie).
import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { startVite, startChrome, attachLogs, evaluate, sleep, parseArgs, repo } from './wspolne.mjs';
import { gryUzytkownika, obceProcesy } from './sondaGpuWorkera.mjs';

const args = parseArgs();
const HAK = 'window.__drogi';
const KOD = { OK: 0, BLAD: 1, UZYCIE: 2, GRA: 3, KOLEJKA: 4 };
class Blad extends Error { constructor(m, kod = KOD.BLAD) { super(m); this.kod = kod; } }
const raport = { narzedzie: 'scripts/webgpu/miasto-zniszczenia.mjs', start: new Date().toISOString(), ok: false, scenariusze: {}, bledy: [] };
let vite = null, chrome = null, logs = null, blokada = null, out = null;

async function zakoncz(kod, blad = null) {
  try { if (logs) raport.bledy = [...new Set(logs.errors())].slice(0, 80); } catch { /* */ }
  raport.kod = kod; raport.ok = kod === KOD.OK;
  if (blad) raport.blad = String(blad.message || blad);
  if (out) { try { mkdirSync(out, { recursive: true }); writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 2) + '\n'); } catch { /* */ } }
  if (chrome) { try { await chrome.close(); } catch { /* */ } }
  if (vite) { try { await Promise.race([vite.server.close(), sleep(8000)]); } catch { /* */ } }
  if (blokada) { try { unlinkSync(blokada); } catch { /* */ } }
  if (kod === KOD.OK) console.log(`gotowe: ${relative(repo, out).replace(/\\/g, '/')} — obejrzyj kadry PNG`);
  else { console.error(`NIEUDANE (kod ${kod}): ${raport.blad}`); for (const l of (raport.bledy || []).slice(0, 14)) console.error(`  ${l}`); }
  process.exit(kod);
}

/**
 * Profil CPU strony (CDP `Profiler`): najdłuższe ciągi próbek bez bezczynności (≥ `prog` ms) — w każdym funkcje z czasem
 * własnym i łącznym (każda funkcja raz na próbkę) i udział odśmiecania. Przestój strony = długi ciąg.
 */
function analizaProfilu(p, prog = 40) {
  const wezel = new Map();
  for (const n of p.nodes) wezel.set(n.id, n);
  const rodzic = new Map();
  for (const n of p.nodes) for (const c of n.children || []) rodzic.set(c, n.id);
  const nazwa = (n) => { const f = n.callFrame, u = (f.url || '').split('/').pop().split('?')[0]; return `${f.functionName || '(anonim)'}${u ? ` ${u}:${f.lineNumber + 1}` : ''}`; };
  const N = p.samples.length;
  const ts = new Float64Array(N);
  let t = p.startTime;
  for (let i = 0; i < N; i++) { t += p.timeDeltas[i]; ts[i] = t; }
  const bezczynny = (i) => wezel.get(p.samples[i]).callFrame.functionName === '(idle)';
  const ciagi = [];
  let i0 = -1;
  for (let i = 0; i <= N; i++) {
    const idle = i === N || bezczynny(i);
    if (!idle && i0 < 0) i0 = i;
    if (idle && i0 >= 0) { const ms = (ts[i - 1] - ts[i0]) / 1000; if (ms >= prog) ciagi.push({ i0, i1: i - 1, ms }); i0 = -1; }
  }
  ciagi.sort((a, b) => b.ms - a.ms);
  const opisz = ({ i0, i1, ms }) => {
    const wlasny = new Map(), lacznie = new Map();
    let gc = 0;
    for (let i = i0; i <= i1; i++) {
      const dt = (i < N - 1 ? ts[i + 1] - ts[i] : 0) / 1000;
      const n0 = wezel.get(p.samples[i]);
      const k0 = nazwa(n0);
      wlasny.set(k0, (wlasny.get(k0) || 0) + dt);
      if (n0.callFrame.functionName === '(garbage collector)') gc += dt;
      const byly = new Set();
      for (let id = p.samples[i]; id !== undefined; id = rodzic.get(id)) {
        const k = nazwa(wezel.get(id));
        if (byly.has(k)) continue;
        byly.add(k);
        lacznie.set(k, (lacznie.get(k) || 0) + dt);
      }
    }
    const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, +v.toFixed(1)]);
    return { odStartuMs: +((ts[i0] - p.startTime) / 1000).toFixed(1), ms: +ms.toFixed(1), gcMs: +gc.toFixed(1), wlasny: top(wlasny, 20), lacznie: top(lacznie, 30) };
  };
  return { probki: N, ms: +((p.endTime - p.startTime) / 1000).toFixed(1), ciagi: ciagi.length, najdluzsze: ciagi.slice(0, 4).map(opisz) };
}
process.on('unhandledRejection', (e) => zakoncz(KOD.BLAD, e));

async function przebieg() {
  const rozm = /^(\d{3,5})x(\d{3,5})$/i.exec(String(args.rozm || '1600x1000'));
  if (!rozm) throw new Blad('--rozm: <szer>x<wys>', KOD.UZYCIE);
  out = resolve(repo, String(args.out || '.tmp/miasto-zniszczenia/zrzuty'));
  const gry = args.mimoGry ? [] : await gryUzytkownika();
  if (gry.length) throw new Blad(`użytkownik gra — wstrzymane (${gry.join(', ')})`, KOD.GRA);
  const t0c = Date.now();
  for (;;) {
    const obce = (await obceProcesy()).filter((p) => /remote-debugging-port/.test(p.cmd) && /--headless/.test(p.cmd));
    if (!obce.length) break;
    if ((Date.now() - t0c) / 1000 > Number(args.czekaj || 900)) throw new Blad('cudza przeglądarka bez okna dalej działa', KOD.KOLEJKA);
    if (Date.now() - t0c < 4000) console.log('czekam na koniec cudzego harnessu…');
    await sleep(5000);
  }
  mkdirSync(resolve(repo, '.tmp/miasto-zniszczenia'), { recursive: true });
  blokada = resolve(repo, '.tmp/miasto-zniszczenia/harness.lock');
  try { writeFileSync(blokada, String(process.pid), { flag: 'wx' }); } catch { blokada = null; throw new Blad('blokada .tmp/miasto-zniszczenia/harness.lock zajęta', KOD.KOLEJKA); }

  vite = await startVite(5611);
  if (Number(new URL(vite.base).port) === 5173) throw new Blad('Vite wstał na porcie gry użytkownika');
  chrome = await startChrome({ width: Number(rozm[1]), height: Number(rozm[2]), takt: args.takt === undefined ? true : !/^(0|false|nie)$/i.test(String(args.takt)) });
  logs = await attachLogs(chrome);
  const { cdp } = chrome;
  const ev = (w, limit = 120000) => evaluate(cdp, w, limit);
  const json = async (w) => JSON.parse(await ev(`JSON.stringify(${w})`));
  const q = ['panel=0', `kadr=${args.kadr || 'centrum'}`];
  if (args.zoom) q.push(`zoom=${args.zoom}`);
  if (args.query) q.push(String(args.query).replace(/^[?&]+/, ''));
  const adres = `${vite.base}/dema/miasto-razem.html?${q.join('&')}`;
  raport.adres = adres;
  console.log(`strona ${adres}`);
  const nav = await cdp.send('Page.navigate', { url: adres });
  if (nav.errorText) throw new Blad(`nawigacja: ${nav.errorText}`);
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = await ev(`(() => { const h = ${HAK}; return h ? JSON.stringify({ ready: !!h.ready, error: h.error ? String(h.error) : null }) : null; })()`, 30000); } catch { /* ładuje się */ }
    if (s) { const o = JSON.parse(s); if (o.error) throw new Blad(`strona zgłosiła błąd: ${o.error}`); if (o.ready) break; }
    if (Date.now() - t0 > 480000) throw new Blad('strona nie zgłosiła gotowości w 480 s');
    await sleep(300);
  }
  raport.gotowoscMs = Date.now() - t0;
  const s0 = await json(`${HAK}.stats()`);
  raport.statsStart = { czasy: s0.czasy, pipelineSync: s0.pipelineSync, uwagi: s0.uwagi, zniszczenia: s0.zniszczenia, lot: s0.lot };
  console.log(`gotowa w ${raport.gotowoscMs} ms (rozgrzewka ${s0.czasy?.rozgrzewkaMs} ms), pipeline'y w klatce: ${s0.pipelineSync}`);
  // BAZA (pomiar): strona z `?zniszczenia=0` albo bez strzałów — odstępy klatek i GPU w kadrze startowym przez 4 s
  if (String(args.scenariusz) === 'baza') {
    await ev(`${HAK}.runFrames(60)`);
    await sleep(4000);
    const st = await json(`${HAK}.stats()`);
    raport.baza = { odstep: st.klatka.odstepMs, gpu: st.gpu, renderCpuMs: st.klatka.renderCpuMs, rysunki: st.klatka.rysunki, zniszczenia: !!st.zniszczenia };
    console.log(`baza: odstęp p50/p95 ${st.klatka.odstepMs?.p50}/${st.klatka.odstepMs?.p95} ms, GPU render p50/p95 ${st.gpu?.renderMs?.p50}/${st.gpu?.renderMs?.p95} ms, CPU renderu ${st.klatka.renderCpuMs} ms, rysunki ${st.klatka.rysunki}, zniszczenia ${!!st.zniszczenia}`);
    out && mkdirSync(out, { recursive: true });
    return;
  }
  if (!s0.zniszczenia) throw new Blad(`strona bez zniszczeń (uwagi: ${JSON.stringify(s0.uwagi).slice(0, 400)})`);
  console.log(`katalog ${s0.zniszczenia.katalog} budowli, modele ${s0.zniszczenia.modele}, atlas ${JSON.stringify(s0.zniszczenia.atlas)}`);
  // szablony: czekam na wszystkie (wątek budowy)
  const tS = Date.now();
  for (;;) {
    const z = await json(`${HAK}.zniszczenia.stan()`);
    if (z.szablony >= z.modele || z.bledy.length) { raport.szablony = { ms: Date.now() - tS, ...z }; break; }
    if (Date.now() - tS > Number(args.szablonyS || 240) * 1000) throw new Blad(`szablony: ${z.szablony}/${z.modele} po ${args.szablonyS || 240} s`);
    await sleep(1000);
  }
  console.log(`szablony ${raport.szablony.szablony}/${raport.szablony.modele} w ${raport.szablony.ms} ms (ms na model: ${raport.szablony.szablonyMs.join(', ')})`);
  if (raport.szablony.bledy.length) throw new Blad(`szablony: ${raport.szablony.bledy.join(' | ').slice(0, 600)}`);
  // ODDALENIE (po szablonach — pudła dalekiego miasta mają bryłę z ich części): kadr startowy przy najmniejszym zoomie (`--zoomOddalenie` px/m;
  // domyślnie 0,15 przeliczone na wysokość okna harnessu, czyli ten sam widoczny grunt co 0,15 przy 1440 px), zrzut dniem
  // i nocą; okno zabudowy, pudła dalekiego miasta, czasy klatki; A/B tej samej klatki bez pudeł
  if (String(args.scenariusz).split(',').includes('oddalenie')) {
    mkdirSync(out, { recursive: true });
    const lot0 = (await json(`${HAK}.stats()`)).lot;
    const zoom = Number(args.zoomOddalenie || (0.15 * Number(rozm[2])) / 1440);
    const pomiar = async (nazwa) => {
      await ev(`${HAK}.runFrames(240)`);
      const st = await json(`${HAK}.stats()`);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      writeFileSync(join(out, `${nazwa}.png`), Buffer.from(data, 'base64'));
      return { okno: st.osiedla?.okno, dalekie: st.dalekie, odstep: st.klatka.odstepMs, gpu: st.gpu, rysunki: st.klatka.rysunki, trojkaty: st.klatka.trojkaty, pipelineSync: st.pipelineSync };
    };
    await ev(`${HAK}.setView({ zoom: ${zoom} })`);
    const rap = { zoom, dzien: await pomiar('oddalenie-dzien') };
    if (await json(`${HAK}.dalekie ? ${HAK}.dalekie.widoczne(false) : null`) !== null) {
      rap.bezPudel = await pomiar('oddalenie-bez-pudel');
      await ev(`${HAK}.dalekie.widoczne(true)`);
      // te same budynki pasa 2,5–7 km jako pudła: okno modeli zwężone (porównanie z kadrem dnia — wycinek pasa)
      await ev(`${HAK}.dalekie.oknoMaks(${Number(args.oknoPudel || 2500)})`);
      rap.waskieOkno = await pomiar('oddalenie-waskie-okno');
      await ev(`${HAK}.dalekie.oknoMaks(null)`);
    }
    await ev(`${HAK}.setView({ pora: 'noc' })`);
    rap.noc = await pomiar('oddalenie-noc');
    if (rap.waskieOkno) {
      await ev(`${HAK}.dalekie.oknoMaks(${Number(args.oknoPudel || 2500)})`);
      rap.nocWaskieOkno = await pomiar('oddalenie-noc-waskie-okno');
      await ev(`${HAK}.dalekie.oknoMaks(null)`);
    }
    await ev(`${HAK}.setView({ pora: 'dzien', zoom: ${lot0.zoom} })`);
    raport.scenariusze.oddalenie = rap;
    const op = (r) => `okno R ${r.okno?.R} m (${r.okno?.instancje} modeli GLB, ${r.okno?.trojkaty} trójkątów), pudła ${r.dalekie?.pudla ?? '—'}, odstęp p50/p95 ${r.odstep?.p50}/${r.odstep?.p95} ms, GPU ${r.gpu?.renderMs?.p50 ?? '—'} ms, rysunki ${r.rysunki}, pipeline'y ${r.pipelineSync}`;
    console.log(`oddalenie (zoom ${zoom.toFixed(3)} px/m): dzień — ${op(rap.dzien)}`);
    if (rap.bezPudel) console.log(`  bez pudeł — ${op(rap.bezPudel)}`);
    if (rap.waskieOkno) console.log(`  wąskie okno modeli — ${op(rap.waskieOkno)}`);
    console.log(`  noc — ${op(rap.noc)}`);
    if (String(args.scenariusz) === 'oddalenie') return;
  }
  mkdirSync(out, { recursive: true });
  const chwile = String(args.chwile || '0.5,1.5,3,5,8,12').split(',').map(Number).filter((x) => x >= 0).sort((a, b) => a - b);
  // NAGRANIE (--nagraj 1): screencast Chrome w czasie akcji scenariusza (przewrót, ostrzał, taran) — klatki JPEG z czasem
  // do <out>/<scenariusz>-klatki/ (spis `klatki.json`: numer, czas [s]); w trakcie nagrania bez zrzutów PNG i bez analizy
  // GPU (zacinałyby obraz). GIF-y składa się z klatek osobno.
  const NAGRAJ = args.nagraj !== undefined && !/^(0|false|nie)$/i.test(String(args.nagraj));
  let nagranie = null;
  cdp.on((msg) => {
    if (msg.method !== 'Page.screencastFrame') return;
    cdp.send('Page.screencastFrameAck', { sessionId: msg.params.sessionId }).catch(() => {});
    if (nagranie) nagranie.klatki.push({ t: msg.params.metadata?.timestamp ?? Date.now() / 1000, data: msg.params.data });
  });
  const nagrajStart = async (nazwa) => {
    if (!NAGRAJ) return;
    nagranie = { nazwa, klatki: [] };
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: Number(rozm[1]), maxHeight: Number(rozm[2]), everyNthFrame: 1 });
  };
  const nagrajStop = async () => {
    if (!NAGRAJ || !nagranie) return;
    await cdp.send('Page.stopScreencast');
    const n = nagranie;
    nagranie = null;
    const kat = join(out, `${n.nazwa}-klatki`);
    mkdirSync(kat, { recursive: true });
    const t0 = n.klatki[0]?.t ?? 0;
    const spis = n.klatki.map((k, i) => { writeFileSync(join(kat, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(k.data, 'base64')); return { i, t: +(k.t - t0).toFixed(4) }; });
    writeFileSync(join(kat, 'klatki.json'), JSON.stringify(spis));
    console.log(`  nagranie ${n.nazwa}: ${spis.length} klatek, ${spis.length ? spis[spis.length - 1].t.toFixed(1) : 0} s`);
  };
  const kadr = async (nazwa) => {
    if (nagranie) return;
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    writeFileSync(join(out, `${nazwa}.png`), Buffer.from(data, 'base64'));
  };
  const scen = String(args.scenariusz || 'ostrzal');
  const scenLista = scen.split(',');
  const jest = (n) => scenLista.includes(n) || scen === 'oba' || scen === 'wszystko';
  // --giete 1: budynki gięte po łuku (elementy pierzei), najmocniej wygięte (|κ|) blisko środka kadru najpierw
  const GIETE = args.giete !== undefined && !/^(0|false|nie)$/i.test(String(args.giete));
  // (cel strzału — jak zwykły wybór: najpierw budynki nad okrętem na ekranie, okręt ich nie zasłania)
  const gieteNajpierw = (w, nadOkretem = false) => {
    const g = w.filter((b) => b.stan === 'spi' && b.luk);
    const nad = nadOkretem ? g.filter((b) => b.dy < -140 && Math.abs(b.dx) < 420) : [];
    return (nad.length ? nad : g).sort((a, b) => Math.abs(b.kappa) * 1000 - b.px * 0.05 - (Math.abs(a.kappa) * 1000 - a.px * 0.05));
  };
  const wybierz = (w) => (GIETE ? gieteNajpierw(w, true)[0]
    : w.find((b) => b.stan === 'spi' && b.h > 150 && b.dy < -140 && Math.abs(b.dx) < 420) || w.find((b) => b.stan === 'spi' && b.h > 150) || w[0])?.id;

  // SKÓRA: ten sam budynek jako bryła GLB i zaraz po obudzeniu (bez strzału), z bliska — porównanie przejścia
  if (scenLista.includes('skora') || scen === 'wszystko') {
    const w0 = await json(`${HAK}.zniszczenia.wKadrze()`);
    const cel = args.celSkora !== undefined ? Number(args.celSkora) : wybierz(w0);
    const opis = await json(`${HAK}.zniszczenia.katalog()[${cel}]`);
    // okręt na południe od budynku: grunt w środku kadru leży z · tg 40° na północ od okrętu — budynek nad okrętem w kadrze
    const lot0 = (await json(`${HAK}.stats()`)).lot;
    const zoom = Number(args.zoomSkora || 2.4);
    // okręt schowany na czas porównania (przy zbliżeniu zasłania pół ekranu), budynek w środku kadru
    await ev(`(() => { ${HAK}.lot.model.grupa.visible = false; return true; })()`);
    await ev(`${HAK}.setView({ x: ${opis.x}, y: ${opis.y - lot0.z * Math.tan(40 * Math.PI / 180)}, zoom: ${zoom} })`);
    await ev(`${HAK}.runFrames(90)`);
    await kadr('skora-glb');
    await ev(`${HAK}.zniszczenia.obudz(${cel})`);
    await ev(`${HAK}.runFrames(4)`);
    await kadr('skora-woksele');
    await ev(`${HAK}.runFrames(120)`);
    await kadr('skora-woksele-2s');
    await ev(`${HAK}.setView({ pora: 'noc' })`);
    await ev(`${HAK}.runFrames(30)`);
    await kadr('skora-woksele-noc');
    await ev(`${HAK}.zniszczenia.odbuduj()`);
    await ev(`${HAK}.runFrames(30)`);
    await kadr('skora-glb-noc');
    await ev(`${HAK}.setView({ pora: 'dzien' })`);
    const z = await json(`${HAK}.zniszczenia.stan()`);
    raport.scenariusze.skora = { cel: opis, zoom, wezly: z.wezly };
    console.log(`skóra: budynek ${cel} (${opis.plik}), węzłów ${z.wezly}`);
    await ev(`(() => { ${HAK}.lot.model.grupa.visible = true; return true; })()`);
    await ev(`${HAK}.setView({ kadr: '${args.kadr || 'centrum'}', zoom: ${lot0.zoom} })`);
    await ev(`${HAK}.runFrames(60)`);
  }

  // WSZYSTKIE: każdy budynek w kadrze obudzony naraz (bez strzałów), kadr przed i po — obudzone mają wyglądać jak bryły
  // GLB (różnica obrazu ~0); stan siatek kawałków per model
  if (jest('wszystkie')) {
    const w = await json(`${HAK}.zniszczenia.wKadrze()`);
    await ev(`(() => { ${HAK}.lot.model.grupa.visible = false; return true; })()`);
    await ev(`${HAK}.runFrames(30)`);
    await kadr('wszystkie-glb');
    const ids = w.filter((b) => b.stan === 'spi').map((b) => b.id);
    for (const id of ids) await ev(`${HAK}.zniszczenia.obudz(${id})`);
    await ev(`${HAK}.runFrames(30)`);
    await kadr('wszystkie-obudzone');
    // diagnostyka: same kawałki siatki (bez kostek) i same kostki (bez kawałków)
    await ev(`${HAK}.zniszczenia.widocznosc(false, true)`);
    await ev(`${HAK}.runFrames(6)`);
    await kadr('wszystkie-same-kawalki');
    await ev(`${HAK}.zniszczenia.widocznosc(true, false)`);
    await ev(`${HAK}.runFrames(6)`);
    await kadr('wszystkie-same-kostki');
    await ev(`${HAK}.zniszczenia.widocznosc(true, true)`);
    await ev(`${HAK}.runFrames(6)`);
    await sleep(2500);
    const k = await json(`${HAK}.zniszczenia.kawalki()`);
    const st = await json(`${HAK}.stats()`);
    raport.scenariusze.wszystkie = { obudzone: ids.length, kawalki: k, zyjace: st.zniszczenia.zyjace, wezly: st.zniszczenia.wezly, odstep: st.klatka.odstepMs, gpu: st.gpu, renderCpuMs: st.klatka.renderCpuMs };
    const g = st.gpu ? `, GPU render p50/p95 ${st.gpu.renderMs?.p50}/${st.gpu.renderMs?.p95} ms` : '';
    console.log(`wszystkie: obudzone ${ids.length} (${st.zniszczenia.zyjace} żyje, ${st.zniszczenia.wezly} węzłów, trójkątów kawałków ${k.trojkaty}), odstęp p50/p95 ${st.klatka.odstepMs?.p50}/${st.klatka.odstepMs?.p95} ms${g}, CPU renderu ${st.klatka.renderCpuMs} ms, pipeline'y ${st.pipelineSync}`);
    for (const m of k.lista || []) if (m.instancje || !m.gotowa) console.log(`  ${m.plik}: gotowa ${m.gotowa}, instancje ${m.instancje} (licznik ${m.licznik}), widoczna ${m.widoczna}, w scenie ${m.wScenie}, wierzchołki ${m.wierzcholki}, trójkąty ${m.trojkaty}, od ${m.od.join(',')}`);
    await ev(`(() => { ${HAK}.lot.model.grupa.visible = true; return true; })()`);
    await ev(`${HAK}.zniszczenia.odbuduj()`);
    await ev(`${HAK}.runFrames(20)`);
  }

  // STOI: kilka obudzonych budynków bez strzałów — mają stać (zerwane wiązania, wychylenie, opadanie z analizy GPU)
  if (jest('stoi')) {
    const w = await json(`${HAK}.zniszczenia.wKadrze()`);
    const ids = (GIETE ? gieteNajpierw(w) : w.filter((b) => b.stan === 'spi')).slice(0, Number(args.ile || 5)).map((b) => b.id);
    await kadr('stoi-przed');
    for (const id of ids) await ev(`${HAK}.zniszczenia.obudz(${id})`);
    await ev(`${HAK}.runFrames(20)`);
    await kadr('stoi-t0');
    await sleep(Number(args.stoiS || 6) * 1000);
    await kadr('stoi-koniec');
    const rap = { budynki: [] };
    let zerwMax = 0, wychMax = 0, dolMax = 0;
    for (const id of ids) {
      const a = JSON.parse(await ev(`(async () => JSON.stringify(await ${HAK}.zniszczenia.analiza(${id})))()`));
      const opis = w.find((b) => b.id === id);
      rap.budynki.push({ id, plik: opis?.plik, czesci: a });
      for (const c of a || []) { zerwMax = Math.max(zerwMax, c.zerwane); wychMax = Math.max(wychMax, c.wychylenie); dolMax = Math.max(dolMax, c.wDol); }
      console.log(`  stoi ${id} (${opis?.plik}): ${(a || []).map((c) => `${c.rodzaj} n ${c.n} żywe ${c.zywe} zerwane ${c.zerwane}% wychylenie ${c.wychylenie}° w dół ${c.wDol} j.`).join(' | ')}`);
    }
    rap.max = { zerwane: zerwMax, wychylenie: wychMax, wDol: dolMax };
    console.log(`stoi: najwięcej zerwanych ${zerwMax}%, wychylenie ${wychMax}°, w dół ${dolMax} j. (po ${args.stoiS || 6} s)`);
    raport.scenariusze.stoi = rap;
    await ev(`${HAK}.zniszczenia.odbuduj()`);
    await ev(`${HAK}.runFrames(20)`);
  }

  // PRZEWRÓT: wieża ccg w kadrze przewraca się w stronę najbliższego sąsiada (przewrót na żądanie — jak pula obrażeń
  // przy zerze); kadry i analiza GPU wieży i sąsiada w chwilach --chwilePrzewrotu
  if (jest('przewrot')) {
    const w = await json(`${HAK}.zniszczenia.wKadrze()`);
    const kat = await json(`${HAK}.zniszczenia.katalog().map((b) => ({ id: b.id, x: Math.round(b.x), y: Math.round(b.y), h: Math.round(b.h), plik: b.plik }))`);
    const wiezaCcg = (b) => /^ccg-/.test(b.plik) && b.h > 150 && b.stan === 'spi';
    let cel = args.celPrzewrot !== undefined ? Number(args.celPrzewrot) : null, sasiad = null;
    for (const b of (cel !== null ? [w.find((q) => q.id === cel) || { id: cel, plik: kat[cel].plik, h: kat[cel].h, stan: 'spi' }] : w.filter(wiezaCcg))) {
      const o = kat[b.id];
      let naj = null, dN = Infinity;
      for (const q of kat) {
        if (q.id === o.id || q.h < 90) continue;
        const d = Math.hypot(q.x - o.x, q.y - o.y);
        if (d > 70 && d < 0.8 * o.h && d < dN) { dN = d; naj = q; }
      }
      if (naj) { cel = b.id; sasiad = naj; break; }
    }
    if (cel === null || !sasiad) throw new Blad('przewrót: brak wieży ccg z sąsiadem w kadrze');
    const o = kat[cel];
    const katRad = Math.atan2(sasiad.y - o.y, sasiad.x - o.x);
    console.log(`przewrót: wieża ${cel} (${o.plik}, h ${o.h}) → sąsiad ${sasiad.id} (${sasiad.plik}, h ${sasiad.h}) ${Math.round(Math.hypot(sasiad.x - o.x, sasiad.y - o.y))} m, kierunek ${Math.round(katRad * 180 / Math.PI)}°`);
    const lot0 = (await json(`${HAK}.stats()`)).lot;
    await ev(`(() => { ${HAK}.lot.model.grupa.visible = false; return true; })()`);
    const sx = (o.x + sasiad.x) / 2, sy = (o.y + sasiad.y) / 2;
    await ev(`${HAK}.setView({ x: ${sx}, y: ${sy - lot0.z * Math.tan(40 * Math.PI / 180)}, zoom: ${Number(args.zoomPrzewrot || 1.4)} })`);
    await ev(`${HAK}.runFrames(90)`);
    await kadr('przewrot-glb');
    await ev(`${HAK}.zniszczenia.obudz(${cel})`);
    await ev(`${HAK}.zniszczenia.obudz(${sasiad.id})`);
    await ev(`${HAK}.runFrames(4)`);
    await kadr('przewrot-obudzone');
    await nagrajStart('przewrot');
    await ev(`${HAK}.runFrames(60)`);
    const czesci = await json(`${HAK}.zniszczenia.czesci(${cel})`);
    const ruch = await json(`${HAK}.zniszczenia.przewroc(${cel}, ${katRad})`);
    const rap = { cel: o, sasiad, kierunek: katRad, czesci, ruch, kadry: [], liczniki: [] };
    console.log(`  części: ${JSON.stringify(czesci)}; przewrót ${JSON.stringify(ruch)}`);
    const chw = String(args.chwilePrzewrotu || '0.4,1,2,3,4.5,7,10').split(',').map(Number);
    const tP = Date.now();
    for (const tc of chw) {
      while ((Date.now() - tP) / 1000 < tc) await sleep(30);
      const nazwa = `przewrot-t${tc}`;
      await kadr(nazwa);
      const st = await json(`${HAK}.stats()`);
      const aC = NAGRAJ ? null : JSON.parse(await ev(`(async () => JSON.stringify(await ${HAK}.zniszczenia.analiza(${cel})))()`));
      const aS = NAGRAJ ? null : JSON.parse(await ev(`(async () => JSON.stringify(await ${HAK}.zniszczenia.analiza(${sasiad.id})))()`));
      rap.kadry.push(nazwa);
      rap.liczniki.push({ t: tc, cel: aC, sasiad: aS, przewroty: st.zniszczenia.przewroty, domino: st.zniszczenia.przewrotyDomino, zyjace: st.zniszczenia.zyjace, pipelineSync: st.pipelineSync, odstep: st.klatka.odstepMs });
      const opis = (a) => (a || []).filter((c) => c.rodzaj === 'wieza').map((c) => `wych ${c.wychylenie}° poz ${c.poziomo} dół ${c.wDol} zerw ${c.zerwane}%${c.przewrocona ? ' P' : ''}`).join(', ');
      console.log(`  t ${tc} s: wieża [${opis(aC)}] sąsiad [${opis(aS)}] przewroty ${st.zniszczenia.przewroty} (domino ${st.zniszczenia.przewrotyDomino}), obudzone ${st.zniszczenia.zyjace}, pipeline'y ${st.pipelineSync}`);
    }
    await nagrajStop();
    raport.scenariusze.przewrot = rap;
    await ev(`(() => { ${HAK}.lot.model.grupa.visible = true; return true; })()`);
    await ev(`${HAK}.zniszczenia.odbuduj()`);
    await ev(`${HAK}.setView({ kadr: '${args.kadr || 'centrum'}', zoom: ${lot0.zoom} })`);
    await ev(`${HAK}.runFrames(60)`);
  }

  if (jest('ostrzal')) {
    const w = await json(`${HAK}.zniszczenia.wKadrze()`);
    // domyślnie budynek nad okrętem (w górnej części kadru — okręt go nie zasłania), wysoki
    // --celBok 1: wieża ccg z boku okrętu (pada w poprzek ekranu — nagrania), inaczej budynek nad okrętem
    const [bokMin, bokMax] = String(args.celBok).includes('-') ? String(args.celBok).split('-').map(Number) : [380, 760];
    const zBoku = (q) => q.stan === 'spi' && q.h > 150 && Math.abs(q.dx) > bokMin && Math.abs(q.dx) < bokMax && q.dy > -300 && q.dy < 150;
    const bok = args.celBok ? (w.find((q) => zBoku(q) && /^ccg-/.test(q.plik)) ?? w.find(zBoku))?.id : undefined;
    const cel = args.cel !== undefined ? Number(args.cel) : (bok ?? wybierz(w));
    if (cel === undefined) throw new Blad('brak budynku w kadrze');
    const opis = w.find((b) => b.id === cel) || { id: cel };
    console.log(`ostrzał: budynek ${cel} (${opis.plik}, h ${opis.h}, ${opis.px} px od środka, dx ${opis.dx}, dy ${opis.dy})`);
    await ev(`${HAK}.zniszczenia.celuj(${cel}, ${Number(args.wysokosc || 0.25)})`);
    await ev(`${HAK}.runFrames(30)`);
    await kadr('ostrzal-przed');
    const rap = { cel: opis, kadry: [], liczniki: [] };
    await nagrajStart('ostrzal');
    if (NAGRAJ) await sleep(700);
    // --bron tempest|yamato|helios (albo cyfra): grupa w ręku na czas ostrzału (domyślnie Tempest, jak LPM po starcie)
    if (args.bron) await ev(`${HAK}.bron.wybierz(${/^\d$/.test(String(args.bron)) ? Number(args.bron) : `'${String(args.bron)}'`})`);
    await ev(`${HAK}.zniszczenia.ogien(true)`);
    const tO = Date.now();
    const ogienS = Number(args.ogien || 6);
    let k = 0, zgasl = false;
    while (k < chwile.length) {
      const t = (Date.now() - tO) / 1000;
      if (!zgasl && t >= ogienS) { await ev(`${HAK}.zniszczenia.ogien(false)`); zgasl = true; }
      if (t >= chwile[k]) {
        await ev(`${HAK}.zniszczenia.celuj(${cel}, ${Number(args.wysokosc || 0.25)})`);
        const nazwa = `ostrzal-t${chwile[k]}`;
        await kadr(nazwa);
        const st = await json(`${HAK}.stats()`);
        rap.kadry.push(nazwa);
        rap.liczniki.push({ t: +t.toFixed(2), pipelineSync: st.pipelineSync, odstep: st.klatka.odstepMs, renderCpuMs: st.klatka.renderCpuMs, rysunki: st.klatka.rysunki, z: { zyjace: st.zniszczenia.zyjace, wezly: st.zniszczenia.wezly, zakres: st.zniszczenia.zakres, kratery: st.zniszczenia.kratery, strzaly: st.zniszczenia.strzaly, domino: st.zniszczenia.domino, tVox: st.zniszczenia.tVox }, strzelanie: st.zniszczenia.strzelanie, cel: st.lot?.cel });
        const g = st.gpu ? `, GPU render p50/p95 ${st.gpu.renderMs?.p50}/${st.gpu.renderMs?.p95} ms, compute ${st.gpu.computeMs?.p50}/${st.gpu.computeMs?.p95} ms` : '';
        rap.liczniki[rap.liczniki.length - 1].gpu = st.gpu;
        console.log(`  t ${t.toFixed(1)} s: obudzone ${st.zniszczenia.zyjace} (${st.zniszczenia.wezly} węzłów), kratery ${st.zniszczenia.kratery}, strzały wież ${st.zniszczenia.strzelanie?.strzaly}, domino ${st.zniszczenia.domino}, przewroty ${st.zniszczenia.przewroty} (domino ${st.zniszczenia.przewrotyDomino}, taran ${st.zniszczenia.przewrotyTaran}), odstęp p50/p95/maks ${st.klatka.odstepMs?.p50}/${st.klatka.odstepMs?.p95}/${st.klatka.odstepMs?.maks} ms${g}, CPU renderu ${st.klatka.renderCpuMs} ms, pipeline'y ${st.pipelineSync}`);
        k++;
      } else await sleep(50);
    }
    if (!zgasl) await ev(`${HAK}.zniszczenia.ogien(false)`);
    await nagrajStop();
    // koszt kroku fizyki przy żywych budynkach (pętla obrazu zatrzymana na czas pomiaru)
    rap.krok = JSON.parse(await ev(`(async () => JSON.stringify(await ${HAK}.zniszczenia.zmierzKrok(60)))()`));
    console.log(`  krok fizyki: ${rap.krok.msNaKrok} ms (zakres ${rap.krok.zakres}, węzłów ${rap.krok.wezly})`);
    raport.scenariusze.ostrzal = rap;
  }

  // BRONIE (sesja broni 2026-12-06): każda grupa broni w ręku (`--bronie tempest,yamato,helios`) na tym samym budynku
  // (odbudowa przed każdą), potem Yamato w grunt obok budynku (krater). Kadry w chwilach `--chwileBroni` od pierwszego
  // strzału (`bron-<id>-tN.png`, `krater-tN.png`), nagrania `--nagraj 1` (`bron-<id>-klatki/`, `krater-klatki/`),
  // liczniki (trafienia wg broni, kratery, przebicia, wybuchy, pożary, odstępy klatek, GPU przy `?gpuCzas=1`, pipeline'y).
  // `--zoomBroni <px/m>` — zbliżenie kadru (domyślnie zoom startowy).
  if (scenLista.includes('bronie')) {
    const lot0 = (await json(`${HAK}.stats()`)).lot;
    // cel: wieża (ccg, h > 150) najbliżej gruntu w środku kadru; okręt przestawiony tak, że wieża stoi na wysokości
    // środka kadru `--bokBroni` m (domyślnie 330) na wschód od niego — kadłub jej nie zasłania
    const kat = await json(`${HAK}.zniszczenia.katalog()`);
    const tg40 = Math.tan((40 * Math.PI) / 180);
    const gc = [lot0.x, lot0.y + lot0.z * tg40];
    const odl = (b) => Math.hypot(b.x - gc[0], b.y - gc[1]);
    // miejsce bez taranu: żaden budynek katalogu wyższy niż spód kadłuba (z − 90) w promieniu 380 m od rzutu okrętu
    const wolneNisko = (x, y, z) => kat.every((b) => b.h < z - 90 || Math.hypot(b.x - x, b.y - y) > (b.r ?? 60) + 380);
    const odlN = Number(args.odlBroni ?? 600);
    const kandydaci = kat.filter((b) => b.stan === 'spi' && b.h > 150 && /^ccg-/.test(b.plik)).sort((a, b) => odl(a) - odl(b));
    const cel = args.cel !== undefined ? Number(args.cel)
      : (kandydaci.slice(0, 60).find((b) => wolneNisko(b.x - odlN, b.y, Math.max(120, Math.round(0.62 * b.h)))) ?? kandydaci[0]
        ?? kat.filter((b) => b.stan === 'spi' && b.h > 150).sort((a, b) => odl(a) - odl(b))[0])?.id;
    if (cel === undefined) throw new Blad('brak budynku w kadrze');
    const bud = kat[cel];
    // UJĘCIA (martwe kąty, decyzja D2: górne wieże nie głębiej niż ~8° pod poziom wylotu, Yamato −5°):
    //  - WYSOKO (Tempest, Helios): okręt na 720 m, wieża `--bokBroni` m (330) na wschód od gruntu w środku kadru, zoom
    //    `--zoomBroni` (1,6), kursor na 0,3 wysokości — cel pod okrętem: strzela dolna bateria (tory spod kadłuba);
    //  - NISKO (Yamato): okręt na ~0,62 wysokości wieży, `--odlBroni` m (600) na zachód od niej, zoom `--zoomNisko` (0,95),
    //    kursor kilka metrów nad wysokością okrętu — płaski strzał z pokładu (strzelają obie baterie i Yamato).
    const bok = Number(args.bokBroni ?? 330), odlB = Number(args.odlBroni ?? 600);
    const zB = Number(args.zBroni ?? Math.max(120, Math.round(0.62 * bud.h)));
    const ujecia = {
      wysoko: { x: bud.x - bok, y: bud.y - 720 * tg40, z: 720, zoom: Number(args.zoomBroni ?? 1.6), ulamek: Number(args.wysokosc ?? 0.3) },
      nisko: { x: bud.x - odlB, y: bud.y, z: zB, zoom: Number(args.zoomNisko ?? 0.95), ulamek: Math.min(0.9, (zB + 12) / bud.h) },
    };
    const ujecieBroni = { tempest: 'wysoko', helios: 'wysoko', yamato: 'nisko' };
    let ulamekBroni = ujecia.wysoko.ulamek;
    const ustawUjecie = async (u) => {
      await ev(`${HAK}.setView({ x: ${u.x}, y: ${u.y}, zoom: ${u.zoom} })`);
      await ev(`(() => { const s = ${HAK}.lot.stan(); s.z = ${u.z}; s.p.z = ${u.z}; s.vz = 0; return true; })()`);
      await ev(`${HAK}.runFrames(60)`);
      ulamekBroni = u.ulamek;
    };
    const opis = { id: cel, plik: bud.plik, h: bud.h, x: bud.x, y: bud.y, ujecia };
    console.log(`bronie: budynek ${cel} (${opis.plik}, h ${opis.h}); wysoko — okręt na 720 m, ${bok} m na zachód; nisko — na ${zB} m, ${odlB} m na zachód, cel na ${Math.round(ujecia.nisko.ulamek * bud.h)} m`);
    const chw = String(args.chwileBroni || '0.15,0.5,1.2,2.5,4').split(',').map(Number);
    const ogienBroni = { tempest: 2.5, yamato: 0.3, helios: 3 };
    const rap = { cel: opis, bronie: {} };
    // podsłuch budów NodeBuildera w klatce (jak taran `--slad 1`): nowe siatki i materiały broni muszą być rozgrzane — 0
    await ev(`(() => {
      const nm = ${HAK}.wnetrze.renderer._nodes;
      window.__budowyBroni = [];
      if (!nm.__podsluchBroni) {
        nm.__podsluchBroni = true;
        const org = nm.getForRender;
        nm.getForRender = function (ro) {
          const nowy = this.get(ro).nodeBuilderState === undefined && !this.nodeBuilderCache.has(this.getForRenderCacheKey(ro));
          const a = performance.now(), r = org.call(this, ro);
          if (nowy) window.__budowyBroni.push({ ms: +(performance.now() - a).toFixed(1), obiekt: ro.object.name || ro.object.type, material: ro.material.name || ro.material.type });
          return r;
        };
      }
      return true; })()`);
    const zbierz = async (nazwa, start) => {
      const st = await json(`${HAK}.stats()`);
      return { t: +((Date.now() - start) / 1000).toFixed(2), pipelineSync: st.pipelineSync, odstep: st.klatka.odstepMs, gpu: st.gpu, renderCpuMs: st.klatka.renderCpuMs, rysunki: st.klatka.rysunki,
        zyjace: st.zniszczenia.zyjace, wezly: st.zniszczenia.wezly, przewroty: st.zniszczenia.przewroty, strzelanie: st.zniszczenia.strzelanie, wybuchy: st.zniszczenia.wybuchy, bron: st.lot?.bron?.wReku, cel: st.lot?.cel };
    };
    // `po` [s]: kadr PNG po nagraniu, gdy opadnie dym (wyrwa Yamato, krater) — `<nazwa>-po.png`
    const seria = async (nazwa, ogienS, celuj, po = 0) => {
      await celuj();
      await ev(`${HAK}.runFrames(20)`);
      await kadr(`${nazwa}-przed`);
      await nagrajStart(nazwa);
      if (NAGRAJ) await sleep(500);
      await ev(`${HAK}.zniszczenia.ogien(true)`);
      const tO = Date.now();
      let k = 0, zgasl = false;
      const lic = [];
      while (k < chw.length) {
        const t = (Date.now() - tO) / 1000;
        if (!zgasl && t >= ogienS) { await ev(`${HAK}.zniszczenia.ogien(false)`); zgasl = true; }
        if (t >= chw[k]) {
          await celuj();
          await kadr(`${nazwa}-t${chw[k]}`);
          lic.push(await zbierz(nazwa, tO));
          k++;
        } else await sleep(30);
      }
      if (!zgasl) await ev(`${HAK}.zniszczenia.ogien(false)`);
      await nagrajStop();
      if (po > 0) { await sleep(po * 1000); await kadr(`${nazwa}-po`); }
      const o = lic[lic.length - 1];
      o.budowyWKlatce = await json('(() => { const b = window.__budowyBroni || []; window.__budowyBroni = []; return b; })()');
      if (o.budowyWKlatce.length) console.log(`  ${nazwa}: BUDOWY NodeBuildera w klatce ${o.budowyWKlatce.length} — ${o.budowyWKlatce.slice(0, 8).map((b) => `${b.obiekt} / ${b.material} ${b.ms} ms`).join('; ')}`);
      console.log(`  ${nazwa}: budowy w klatce ${o.budowyWKlatce.length}, strzały z góry / z dołu ${o.strzelanie?.gora}/${o.strzelanie?.dol} (przez kadłub ${o.strzelanie?.przezKadlub}), grupy ${JSON.stringify(o.strzelanie?.grupy)}, kratery ${o.strzelanie?.kratery}, ślady ${o.strzelanie?.slady}, przebicia ${o.strzelanie?.przebicia}, wybuchy ${JSON.stringify(o.wybuchy?.trafienia)}, pożary ${o.wybuchy?.pozaryZywe}, przewroty ${o.przewroty}, odstęp p50/p95/maks ${o.odstep?.p50}/${o.odstep?.p95}/${o.odstep?.maks} ms${o.gpu ? `, GPU p50/p95 ${o.gpu.renderMs?.p50}/${o.gpu.renderMs?.p95} ms` : ''}, pipeline'y ${o.pipelineSync}`);
      return lic;
    };
    for (const id of String(args.bronie || 'tempest,yamato,helios').split(',')) {
      await ev(`${HAK}.zniszczenia.odbuduj()`);
      await ustawUjecie(ujecia[ujecieBroni[id] ?? 'wysoko']);
      await ev(`${HAK}.bron.wybierz('${id}')`);
      await ev(`${HAK}.runFrames(10)`);
      rap.bronie[id] = await seria(`bron-${id}`, ogienBroni[id] ?? 2, () => ev(`${HAK}.zniszczenia.celuj(${cel}, ${ulamekBroni})`), id === 'yamato' ? Number(args.poBroni ?? 5) : 0);
      // stan części trafionej wieży (GPU): żywe węzły, przesunięcie, wychylenie od pionu, zerwane wiązania — wyrwa nie może
      // ściąć wieży (góra siadająca pionowo); przewrót idzie z puli obrażeń
      const an = JSON.parse(await ev(`(async () => JSON.stringify(await ${HAK}.zniszczenia.analiza(${cel})))()`));
      (rap.analizy ??= {})[id] = an;
      console.log(`  ${id} — części wieży: ${JSON.stringify(an)}`);
    }
    // KRATER: Yamato w otwarty grunt Z DALEKA (martwe kąty, decyzja D2: z pokładu Yamato sięga najwyżej ~5° w dół) — okręt
    // na `--zKrateru` m (domyślnie 110 — najniżej), punkt gruntu otwarty (żaden budynek katalogu bliżej niż `--wolnoKrateru`
    // m od brzegu rzutu) `--odlKrateru` m (1700–2100) od okrętu; kadr oddalony (`--zoomKrateru`, 0,45) na wybuch, potem
    // okręt obok krateru i zbliżenie (`krater-po.png`, zoom `--zoomKrateruPo` 1,6)
    if (!args.bezKrateru) {
      await ev(`${HAK}.zniszczenia.odbuduj()`);
      await ev(`${HAK}.bron.wybierz('yamato')`);
      const zK = Number(args.zKrateru ?? 110);
      // okręt nisko w miejscu bez taranu (najbliżej obecnego rzutu)
      {
        const st = (await json(`${HAK}.stats()`)).lot;
        let m = null;
        for (let d = 0; d <= 3000 && !m; d += 150) for (let a = 0; a < 16 && !m; a++) {
          const x = st.x + Math.cos((a * Math.PI) / 8) * d, y = st.y + Math.sin((a * Math.PI) / 8) * d;
          if (wolneNisko(x, y, zK)) m = [x, y];
        }
        if (m) await ev(`${HAK}.setView({ x: ${m[0]}, y: ${m[1]} })`);
      }
      await ev(`(() => { const s = ${HAK}.lot.stan(); s.z = ${zK}; s.p.z = ${zK}; s.vz = 0; return true; })()`);
      await ev(`${HAK}.setView({ zoom: ${Number(args.zoomKrateru ?? 0.45)} })`);
      await ev(`${HAK}.runFrames(60)`);
      const wolno = Number(args.wolnoKrateru || 90);
      const otwarte = (x, y) => kat.every((b) => Math.hypot(b.x - x, b.y - y) > (b.r ?? 60) + wolno);
      const st0 = (await json(`${HAK}.stats()`)).lot;
      let punkt = null;
      const odlK = args.odlKrateru ? [Number(args.odlKrateru)] : [1700, 1850, 2000];
      // kierunki od północnego wschodu (punkt w prawej górnej części oddalonego kadru), potem reszta
      const katy = [50, 60, 40, 70, 30, 80, 20, 90, 10, 100, 0, 110, 120, 130, 140, 150, -10, -20, -30, -40, 160, 170, 180, 190].map((g) => (g * Math.PI) / 180);
      for (const d of odlK) {
        for (let a = 0; a < katy.length && !punkt; a++) {
          const k = katy[a];
          const x = st0.x + Math.cos(k) * d, y = st0.y + Math.sin(k) * d;
          if (!otwarte(x, y)) continue;
          await ev(`${HAK}.bron.celujGrunt(${x}, ${y})`);
          await ev(`${HAK}.runFrames(3)`);
          if ((await json(`${HAK}.stats()`)).lot?.cel === 'grunt') punkt = [x, y];
        }
        if (punkt) break;
      }
      if (!punkt) console.log('  krater: brak otwartego gruntu w zasięgu — pominięty');
      else {
        console.log(`  krater: grunt (${punkt[0].toFixed(0)}, ${punkt[1].toFixed(0)}), ${Math.hypot(punkt[0] - st0.x, punkt[1] - st0.y).toFixed(0)} m od okrętu na ${zK} m`);
        const chwStare = chw.splice(0, chw.length, ...String(args.chwileKrateru || '0.3,0.6,1.5,4,8').split(',').map(Number));
        rap.krater = { punkt, liczniki: await seria('krater', 0.6, () => ev(`${HAK}.bron.celujGrunt(${punkt[0]}, ${punkt[1]})`)) };
        chw.splice(0, chw.length, ...chwStare);
        rap.krater.kratery = await json(`${HAK}.bron.kratery.stats()`);
        console.log(`  kratery w gruncie: ${JSON.stringify(rap.krater.kratery)}`);
        // zbliżenie: okręt WYSOKO (720 m — nad zabudową, bez taranu), krater 330 m na wschód od gruntu w środku kadru
        await ev(`(() => { const s = ${HAK}.lot.stan(); s.z = 720; s.p.z = 720; s.vz = 0; return true; })()`);
        await ev(`${HAK}.setView({ x: ${punkt[0] - 330}, y: ${punkt[1] - 720 * tg40}, zoom: ${Number(args.zoomKrateruPo ?? 1.6)} })`);
        await ev(`${HAK}.runFrames(90)`);
        await kadr('krater-po');
      }
    }
    raport.scenariusze.bronie = rap;
  }

  // RAKIETY I BOMBY (sesja bomb, `dema/miasto-lot/rakietyIBomby.js`): `rakiety` — broń 3, salwa ze wszystkich wyrzutni
  // w budynek przed okrętem; `atom`, `plazma` — bomba w punkt `--odlBomby` m na północ (1150) i `--bokBomby` m na wschód
  // (700) od okrętu, kadry
  // w chwilach `--chwileBomby` [s od zrzutu], dla każdego zoomu z `--zoomyBomby` ('lot' — zoom startowy lotu, 'daleko' —
  // cała fala, liczba — px/m przy 1440 px wysokości); przed każdym przebiegiem odbudowa (O). Liczniki fali (wyparowane,
  // solver, bez solvera), pula, odstępy klatek, GPU (`--query gpuCzas=1`), pipeline'y w klatce; `--nagraj 1` — klatki
  // screencastu `<rodzaj>-<zoom>-klatki/` do GIF-ów; `--abPoBombie 1` — po ostatniej chwili A/B kosztu GPU obrazu po
  // wybuchu: grupy siatek (kostki i gruz wokseli, kawałki, dym, kule, ślad, przewroty bez solvera, kratery, wszystko)
  // chowane po kolei maską warstw, cień gruzu (`castShadow`), mapa cienia nie co klatkę; odczyt po `--abCzekajS` s (3,5).
  for (const rodzaj of ['rakiety', 'atom', 'plazma']) {
    if (!scenLista.includes(rodzaj)) continue;
    if (!(await json(`!!${HAK}.bomby`))) throw new Blad('strona bez rakiet i bomb (`__drogi.bomby`)');
    const lot0 = (await json(`${HAK}.stats()`)).lot;
    const H = Number(rozm[2]);
    const zoomy = String(args.zoomyBomby || (rodzaj === 'rakiety' ? 'lot' : 'lot,daleko')).split(',');
    const chwileB = String(args.chwileBomby || (rodzaj === 'rakiety' ? '0.4,0.8,1.2,1.6,2.2,3,5' : '1.0,1.8,2.1,2.4,2.8,3.4,4.2,5.5,8,12')).split(',').map(Number).sort((a, b) => a - b);
    const rap = { przebiegi: [] };
    for (const zz of zoomy) {
      await ev(`${HAK}.zniszczenia.odbuduj()`);
      await ev(`${HAK}.setView({ kadr: '${args.kadr || 'centrum'}' })`);
      const zoom = zz === 'lot' ? lot0.zoom : zz === 'daleko' ? (Number(args.zoomDaleko || 0.42) * H) / 1440 : (Number(zz) * H) / 1440;
      await ev(`${HAK}.setView({ zoom: ${zoom} })`);
      await ev(`${HAK}.runFrames(90)`);
      const st0 = await json(`${HAK}.stats()`);
      const L = st0.lot;
      const nazwa = `${rodzaj}-${zz}`;
      const prz = { zoom: +zoom.toFixed(3), okret: { x: L.x, y: L.y, z: L.z }, kadry: [], probki: [] };
      // baza: ta sama strona tuż przed zrzutem (po szablonach, po odbudowie) — odstęp klatek, GPU, CPU renderu
      await sleep(Number(args.bazaBombS || 2) * 1000);
      { const sb = await json(`${HAK}.stats()`); prz.przed = { odstep: sb.klatka.odstepMs, gpu: sb.gpu?.renderMs ?? null, gpuCompute: sb.gpu?.computeMs ?? null, renderCpuMs: sb.klatka.renderCpuMs, rysunki: sb.klatka.rysunki, trojkaty: sb.klatka.trojkaty }; }
      console.log(`  ${rodzaj}-${zz}: przed zrzutem — odstęp p50/p95 ${prz.przed.odstep?.p50}/${prz.przed.odstep?.p95} ms, GPU p50/p95 ${prz.przed.gpu?.p50 ?? '—'}/${prz.przed.gpu?.p95 ?? '—'} ms, CPU renderu ${prz.przed.renderCpuMs} ms, rysunki ${prz.przed.rysunki}`);
      // `--slad 1`: podsłuch budów NodeBuildera w klatce i sfer obejmujących > 1 ms (jak w taranie) — mają być 0
      const SLAD_B = args.slad !== undefined && !/^(0|false|nie)$/i.test(String(args.slad));
      if (SLAD_B) {
        await ev(`(() => {
          const W = ${HAK}.wnetrze, nm = W.renderer._nodes;
          window.__budowy = []; window.__sfery = []; window.__sladT0 = performance.now();
          if (!nm.__podsluch) {
            nm.__podsluch = true;
            const org = nm.getForRender;
            nm.getForRender = function (ro) {
              const nowy = this.get(ro).nodeBuilderState === undefined && !this.nodeBuilderCache.has(this.getForRenderCacheKey(ro));
              const a = performance.now(), r = org.call(this, ro);
              if (nowy) window.__budowy.push({ t: +(a - window.__sladT0).toFixed(1), ms: +(performance.now() - a).toFixed(1), obiekt: ro.object.name || ro.object.type, material: ro.material.name || ro.material.type });
              return r;
            };
            let g = null; W.scena.traverse((o) => { if (!g && o.geometry && o.geometry.computeBoundingSphere) g = o.geometry; });
            let pr = g && Object.getPrototypeOf(g); while (pr && !Object.prototype.hasOwnProperty.call(pr, 'computeBoundingSphere')) pr = Object.getPrototypeOf(pr);
            if (pr) { const orgS = pr.computeBoundingSphere; pr.computeBoundingSphere = function () { const a = performance.now(); const r = orgS.call(this); const ms = performance.now() - a; if (ms > 1) window.__sfery.push({ t: +(a - window.__sladT0).toFixed(1), ms: +ms.toFixed(1), wierzcholki: this.attributes.position?.count ?? null }); return r; }; }
          }
          return true; })()`);
      }
      if (SLAD_B) {
        await cdp.send('Profiler.enable');
        await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
        await cdp.send('Profiler.start');
      }
      await nagrajStart(nazwa);
      const tO = Date.now();
      if (rodzaj === 'rakiety') {
        const w = await json(`${HAK}.zniszczenia.wKadrze()`);
        // cel dalej i w bok od okrętu (łuki salwy nad miastem, nie „fontanna” nad dziobem): górna część kadru, z boku
        const H2 = Number(rozm[2]) / 2, W2 = Number(rozm[1]) / 2;
        const dalej = w.filter((q) => q.stan === 'spi' && q.h > 90 && q.dy < -0.35 * H2 && Math.abs(q.dx) > 0.3 * W2 && Math.abs(q.dx) < 0.75 * W2);
        const cel = args.celRakiet !== undefined ? Number(args.celRakiet) : (dalej[0]?.id ?? wybierz(w));
        prz.cel = w.find((b) => b.id === cel) || { id: cel };
        await ev(`${HAK}.zniszczenia.celuj(${cel}, 0.6)`);
        await ev(`${HAK}.bron.wybierz('rakiety')`);
        await ev(`${HAK}.runFrames(30)`);
        await ev(`${HAK}.bron.spust(true)`);
        await sleep(250);
        await ev(`${HAK}.bron.spust(false)`);
      } else {
        // cel z boku i przed okrętem (okręt w środku kadru nie zasłania epicentrum): `--odlBomby` m na północ, `--bokBomby` m na wschód
        const odl = Number(args.odlBomby || 1150), bok = Number(args.bokBomby ?? 700);
        prz.punkt = [L.x + bok, L.y + odl];
        if (!(await json(`${HAK}.bomby.zrzuc('${rodzaj}', ${L.x + bok}, ${L.y + odl}, 0)`))) throw new Blad(`bomba ${rodzaj}: zrzut odrzucony`);
      }
      let kk = 0;
      const koniecS = chwileB[chwileB.length - 1] + 0.5;
      while ((Date.now() - tO) / 1000 < koniecS) {
        const t = (Date.now() - tO) / 1000;
        if (kk < chwileB.length && t >= chwileB[kk]) {
          const n = `${nazwa}-t${chwileB[kk]}`;
          await kadr(n);
          if (!nagranie) prz.kadry.push(n);
          kk++;
          continue;
        }
        const st = await json(`${HAK}.stats()`);
        const b = await json(`${HAK}.bomby.stats()`);
        const z = st.zniszczenia;
        prz.probki.push({ t: +t.toFixed(2), bomby: b.bomby, rakiety: b.rakiety, dalekie: b.dalekie, efekty: b.efekty, zyjace: z.zyjace, wezly: z.wezly, zakres: z.zakres, zamrozoneTeraz: z.zamrozoneTeraz, wolne: z.wolne, pelna: z.pelna, przewroty: z.przewroty, kratery: z.kratery, odstep: st.klatka.odstepMs, gpu: st.gpu?.renderMs ?? null, gpuCompute: st.gpu?.computeMs ?? null, renderCpuMs: st.klatka.renderCpuMs, rysunki: st.klatka.rysunki, pipelineSync: st.pipelineSync });
        await sleep(150);
      }
      await nagrajStop();
      await ev(`${HAK}.runFrames(30)`);
      const st = await json(`${HAK}.stats()`);
      const b = await json(`${HAK}.bomby.stats()`);
      prz.koniec = { bomby: b, zyjace: st.zniszczenia.zyjace, wezly: st.zniszczenia.wezly, pelna: st.zniszczenia.pelna, przewroty: st.zniszczenia.przewroty, odstep: st.klatka.odstepMs, gpu: st.gpu, renderCpuMs: st.klatka.renderCpuMs, rysunki: st.klatka.rysunki, pipelineSync: st.pipelineSync };
      if (args.abPoBombie !== undefined && !/^(0|false|nie)$/i.test(String(args.abPoBombie))) {
        // A/B kosztu GPU po wybuchu: grupa schowana maską warstw (moduły przestawiają `visible` same), odczyt po pełnym
        // oknie próbek GPU (pierścień 120 odczytów); na końcu ponowna baza — dryf obrazu w trakcie A/B
        const czekajAB = Number(args.abCzekajS || 3.5) * 1000;
        await ev(`(() => {
          const W = ${HAK}.wnetrze, zn = ${HAK}.zniszczenia?.wnetrze?.zn ?? null;
          const poNazwie = (re) => { const a = []; W.scena.traverse((o) => { if ((o.isMesh || o.isPoints) && re.test(o.name + '|' + (o.material?.name ?? ''))) a.push(o); }); return a; };
          const G = {
            kostki: zn ? [zn.ow.bryly] : [],
            gruz: zn ? [zn.ow.gruz, zn.ow.pyl] : [],
            kawalki: zn ? [...zn.kaw.siatki] : [],
            dym: poNazwie(/Efekty — (kłęby|smugi dymu|poświaty)/),
            kule: poNazwie(/Bomba — kula/),
            slad: poNazwie(/Bomba — ślad/),
            dalekie: poNazwie(/^przewroty /),
            kratery: poNazwie(/Kratery w gruncie/),
          };
          G.wszystko = [...new Set(Object.values(G).flat())];
          window.__abB = {
            G,
            schowaj(g) { for (const o of G[g]) { o.userData.__maskaAB = o.layers.mask; o.layers.mask = 0; } return G[g].length; },
            pokaz(g) { for (const o of G[g]) if (o.userData.__maskaAB !== undefined) { o.layers.mask = o.userData.__maskaAB; delete o.userData.__maskaAB; } return true; },
            cien(v) { for (const o of [...G.kostki, ...G.gruz, ...G.kawalki]) { if (!v) { o.userData.__cienAB = o.castShadow; o.castShadow = false; } else if (o.userData.__cienAB !== undefined) { o.castShadow = o.userData.__cienAB; delete o.userData.__cienAB; } } return true; },
          };
          return Object.fromEntries(Object.entries(G).map(([k, v]) => [k, v.length]));
        })()`);
        const odczyt = async (grupa, n) => {
          await sleep(czekajAB);
          const s2 = await json(`${HAK}.stats()`);
          const w = { grupa, siatki: n, gpu: s2.gpu?.renderMs ?? null, odstep: s2.klatka.odstepMs, rysunki: s2.klatka.rysunki, trojkaty: s2.klatka.trojkaty, zyjace: s2.zniszczenia?.zyjace, zamrozoneTeraz: s2.zniszczenia?.zamrozoneTeraz };
          return w;
        };
        prz.ab = [];
        prz.ab.push(await odczyt('baza', 0));
        for (const g of ['kostki', 'gruz', 'kawalki', 'dym', 'kule', 'slad', 'dalekie', 'kratery', 'wszystko']) {
          const n = await json(`window.__abB.schowaj('${g}')`);
          prz.ab.push(await odczyt(g, n));
          await ev(`window.__abB.pokaz('${g}')`);
        }
        await ev('window.__abB.cien(false)');
        prz.ab.push(await odczyt('cien-gruzu', 0));
        await ev('window.__abB.cien(true)');
        await ev(`${HAK}.lot.cienCoKlatke = false`);
        prz.ab.push(await odczyt('cien-nie-co-klatke', 0));
        await ev(`${HAK}.lot.cienCoKlatke = true`);
        prz.ab.push(await odczyt('baza-koniec', 0));
        const b0 = prz.ab[0].gpu?.p50 ?? NaN;
        for (const w of prz.ab) console.log(`   A/B ${nazwa}: ${w.grupa}${w.siatki ? ` (${w.siatki} siatek)` : ''} — GPU p50/p95 ${w.gpu?.p50 ?? '—'}/${w.gpu?.p95 ?? '—'} ms (Δ p50 ${Number.isFinite(b0) && w.gpu ? (w.gpu.p50 - b0).toFixed(2) : '—'}), odstęp p50 ${w.odstep?.p50} ms, rysunki ${w.rysunki}, trójkąty ${w.trojkaty}`);
      }
      prz.klebyMaks = Math.max(0, ...prz.probki.map((p) => p.efekty?.kleby ?? 0));
      // najgorsza chwila: najdłuższy odstęp klatek i najdłuższy czas GPU (okna ostatnich klatek w próbkach co ~0,15 s)
      const maks = (f) => prz.probki.reduce((a, p) => { const v = f(p); return v > a.v ? { v, t: p.t } : a; }, { v: -1, t: null });
      prz.najgorsze = { odstep: maks((p) => p.odstep?.maks ?? -1), odstepP95: maks((p) => p.odstep?.p95 ?? -1), gpuMaks: maks((p) => p.gpu?.maks ?? -1), gpuP95: maks((p) => p.gpu?.p95 ?? -1), cpu: maks((p) => p.renderCpuMs ?? -1) };
      console.log(`  ${nazwa}: najgorsze — odstęp maks ${prz.najgorsze.odstep.v} ms @${prz.najgorsze.odstep.t} s, odstęp p95 ${prz.najgorsze.odstepP95.v} ms, GPU maks ${prz.najgorsze.gpuMaks.v} / p95 ${prz.najgorsze.gpuP95.v} ms @${prz.najgorsze.gpuP95.t} s, CPU renderu ${prz.najgorsze.cpu.v} ms, kłęby naraz ${prz.klebyMaks}`);
      if (SLAD_B) {
        const { profile } = await cdp.send('Profiler.stop');
        await cdp.send('Profiler.disable');
        writeFileSync(join(out, `${nazwa}.cpuprofile`), JSON.stringify(profile));
        prz.profil = analizaProfilu(profile, 25);
        for (const c of prz.profil.najdluzsze) console.log(`   ${nazwa}: ciąg ${c.ms} ms (od startu ${c.odStartuMs} ms, GC ${c.gcMs} ms): ${c.lacznie.slice(0, 14).map(([k, v]) => `${k} ${v}`).join(' | ')}`);
        prz.budowyWKlatce = await json('window.__budowy || []');
        prz.sferyObejmujace = await json('window.__sfery || []');
        console.log(`  ${nazwa}: budowy NodeBuildera w klatce ${prz.budowyWKlatce.length}${prz.budowyWKlatce.length ? ` — ${prz.budowyWKlatce.slice(0, 10).map((b) => `${b.obiekt} / ${b.material} ${b.ms} ms @${b.t}`).join('; ')}` : ''}, sfery > 1 ms ${prz.sferyObejmujace.length}`);
      }
      rap.przebiegi.push(prz);
      const bb = b.bomby;
      console.log(`${nazwa}: zoom ${prz.zoom}, ${rodzaj === 'rakiety' ? `salwy ${b.rakiety.salwy}, wystrzelone ${b.rakiety.wystrzelone}, trafienia ${b.rakiety.trafienia}` : `wyparowane ${bb.para}, solver ${bb.solver}, bez solvera ${bb.dalekie}, cięcia kulą ${bb.wyciete}, kłęby ${bb.kleby} (naraz ${prz.klebyMaks})`}, przewroty solvera ${st.zniszczenia.przewroty}, obudzone ${st.zniszczenia.zyjace} (${st.zniszczenia.wezly} węzłów), pula pełna ${st.zniszczenia.pelna}, odstęp p50/p95/maks ${st.klatka.odstepMs?.p50}/${st.klatka.odstepMs?.p95}/${st.klatka.odstepMs?.maks} ms, GPU ${st.gpu?.renderMs?.p50 ?? '—'}/${st.gpu?.renderMs?.p95 ?? '—'} ms, pipeline'y ${st.pipelineSync}`);
    }
    await ev(`${HAK}.setView({ zoom: ${lot0.zoom} })`);
    raport.scenariusze[rodzaj] = rap;
  }

  // DÓŁ (dolna bateria i linia ognia o własny kadłub, 2026-12-06): okręt nisko, cel A — niski budynek tuż obok, pod
  // okrętem (strzela tylko dolna bateria), cel B — wysoka wieża `--bokDol` m (domyślnie 600) na wschód, na wysokości
  // okrętu (obie baterie). Grupy `--bronieDol tempest,yamato`, ogień `--ogienDol` s na cel; liczniki strzałów z góry
  // i z dołu, linia przez kadłub (ma być 0), wieże czekające za kadłubem / poza kątem luf; kadry `dol-<grupa>-<cel>-tN.png`,
  // nagrania `--nagraj 1`.
  if (scenLista.includes('dol')) {
    const kat = await json(`${HAK}.zniszczenia.katalog()`);
    const lot0 = (await json(`${HAK}.stats()`)).lot;
    const tg40 = Math.tan((40 * Math.PI) / 180);
    const gc = [lot0.x, lot0.y + lot0.z * tg40];
    const odl = (b, p) => Math.hypot(b.x - p[0], b.y - p[1]);
    // B — smukła wieża ccg (≥ 200 m) przy kadrze; okręt na ~0,62 jej wysokości (lot nisko między wieżami) — kursor na
    // jej ścianie trafia na wysokości okrętu (bryły z podestem łapały promień niżej)
    const B = args.celB !== undefined ? kat[Number(args.celB)] : kat.filter((b) => b.stan === 'spi' && b.h >= 200 && /^ccg-/.test(b.plik)).sort((a, b) => odl(a, gc) - odl(b, gc))[0];
    // (cel A — grunt pod burtą, nie budynek: niskich budowli z fizyką w katalogu prawie nie ma)
    if (!B) throw new Blad('dół: brak wieży ccg');
    const zDol = Number(args.zDol || Math.max(140, Math.min(600, Math.round(0.62 * B.h))));
    const bok = Number(args.bokDol || 600);
    const statek = [B.x - bok, B.y];
    console.log(`dół: okręt na ${zDol} m, cel A — grunt pod burtą okrętu, cel B ${B.id} (${B.plik}, h ${B.h}, ${bok} m na wschód)`);
    await ev(`${HAK}.zniszczenia.odbuduj()`);
    await ev(`${HAK}.setView({ x: ${statek[0]}, y: ${statek[1]}${args.zoomDol ? `, zoom: ${Number(args.zoomDol)}` : ''} })`);
    await ev(`(() => { const s = ${HAK}.lot.stan(); s.z = ${zDol}; s.p.z = ${zDol}; s.vz = 0; return true; })()`);
    await ev(`${HAK}.runFrames(60)`);
    // A — punkt gruntu pod burtą (130–280 m na wschód od rzutu okrętu), w który promień kursora trafia w grunt
    let A = null;
    for (const d of [130, 170, 220, 280]) {
      for (const dy of [0, 80, -80, 160, -160]) {
        await ev(`${HAK}.bron.celujGrunt(${statek[0] + d}, ${statek[1] + dy})`);
        await ev(`${HAK}.runFrames(3)`);
        if ((await json(`${HAK}.stats()`)).lot?.cel === 'grunt') { A = [statek[0] + d, statek[1] + dy]; break; }
      }
      if (A) break;
    }
    if (!A) throw new Blad('dół: brak gruntu pod burtą okrętu');
    const celujA = () => ev(`${HAK}.bron.celujGrunt(${A[0]}, ${A[1]})`);
    // punkt na ścianie B na wysokości środka okrętu (promień kamery trafia ścianę ~30 m wyżej niż środek rzutu) — w ±8°
    // od wylotów obu baterii (górne ~35 j. nad środkiem, dolne ~45 j. pod nim)
    const ulamekB = Math.min(0.95, Math.max(0.05, (zDol - 30) / B.h));
    const celujB = () => ev(`${HAK}.zniszczenia.celuj(${B.id}, ${ulamekB})`);
    const rap = { zDol, A: { grunt: A }, B: { id: B.id, plik: B.plik, h: B.h }, wyniki: {} };
    const ogienS = Number(args.ogienDol || 2.5);
    const strz = async () => (await json(`${HAK}.stats()`)).zniszczenia.strzelanie;
    for (const grupa of String(args.bronieDol || 'tempest,yamato').split(',')) {
      for (const [nazwa, celuj] of [['a', celujA], ['b', celujB]]) {
        await ev(`${HAK}.bron.wybierz('${grupa}')`);
        await celuj();
        await ev(`${HAK}.runFrames(90)`);               // wieże dobijają do celu
        const s0 = await strz();
        await kadr(`dol-${grupa}-${nazwa}-przed`);
        await nagrajStart(`dol-${grupa}-${nazwa}`);
        if (NAGRAJ) await sleep(300);
        await ev(`${HAK}.zniszczenia.ogien(true)`);
        const tO = Date.now();
        let zrobione = 0;
        for (const t of [0.4, ogienS]) {
          while ((Date.now() - tO) / 1000 < t) { await celuj(); await sleep(60); }
          if (!NAGRAJ) await kadr(`dol-${grupa}-${nazwa}-t${t}`);
          zrobione++;
        }
        await ev(`${HAK}.zniszczenia.ogien(false)`);
        await sleep(600);
        await nagrajStop();
        const s1 = await strz();
        const roz = (k) => (s1[k] ?? 0) - (s0[k] ?? 0);
        const lotK = (await json(`${HAK}.stats()`)).lot;
        const w = { gora: roz('gora'), dol: roz('dol'), przezKadlub: roz('przezKadlub'), zaslonieta: roz('zaslonieta'), pozaKatem: roz('pozaKatem'), cel: lotK?.cel, celPkt: lotK?.celPkt, okret: [lotK?.x, lotK?.y, lotK?.z] };
        rap.wyniki[`${grupa}-${nazwa}`] = w;
        console.log(`  ${grupa} → ${nazwa === 'a' ? 'A (pod okrętem)' : 'B (z boku, na wysokości okrętu)'}: strzały z góry ${w.gora}, z dołu ${w.dol}, przez kadłub ${w.przezKadlub}; wieże czekające: za kadłubem ${w.zaslonieta}, poza kątem luf ${w.pozaKatem} (klatki), cel ${w.cel} ${JSON.stringify(w.celPkt)}, okręt ${JSON.stringify(w.okret)}`);
        await ev(`${HAK}.runFrames(30)`);
      }
    }
    const st = await json(`${HAK}.stats()`);
    rap.pipelineSync = st.pipelineSync;
    console.log(`  pipeline'y w klatce ${st.pipelineSync}`);
    raport.scenariusze.dol = rap;
  }

  if (jest('taran')) {
    // okręt na wprost budynku: 900 m na południe od celu, dziobem na północ, nisko (środek kadłuba 150 m), z prędkością
    // bojową 640 j/s i ciągiem W (bez dopalacza) — prędkość co 0,1 s: spadek przy zderzeniu. `--dopalacz 1`: start
    // z 1440 j/s i W + Shift przez `--taranS` s (domyślnie 8) — długi przelot przez kwartały: pula, wypieranie
    // i przeloty przez śpiące modele (ma być 0).
    const dopalacz = args.dopalacz !== undefined && !/^(0|false|nie)$/i.test(String(args.dopalacz));
    const taranS = Number(args.taranS || (dopalacz ? 8 : 5));
    // `--slad 1`: profil CPU strony (próbka co 200 µs) i długie klatki (long-animation-frame) od chwili przed
    // przestawieniem okrętu do końca taranu — `<out>/taran-slad.json` (najdłuższe ciągi pracy: funkcje), `taran.cpuprofile`
    const SLAD = args.slad !== undefined && !/^(0|false|nie)$/i.test(String(args.slad));
    const w = await json(`${HAK}.zniszczenia.katalog()`);
    const lot0 = (await json(`${HAK}.stats()`)).lot;
    const cel = args.celTaran !== undefined ? w[Number(args.celTaran)] : w.filter((b) => b.stan === 'spi' && /^lz-kwartal/.test(b.plik)).sort((a, b) => Math.hypot(a.x - lot0.x, a.y - lot0.y) - Math.hypot(b.x - lot0.x, b.y - lot0.y))[0];
    console.log(`taran${dopalacz ? ' z dopalaczem' : ''}: budynek ${cel.id} (${cel.plik}), ${taranS} s`);
    if (SLAD) {
      await ev(`(() => { window.__loaf = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__loaf.push({ t: +e.startTime.toFixed(1), dur: +e.duration.toFixed(1), blok: +e.blockingDuration.toFixed(1), render: +(e.renderStart ? e.renderStart - e.startTime : 0).toFixed(1), skrypty: e.scripts.map((s) => ({ dur: +s.duration.toFixed(1), fn: s.sourceFunctionName, url: (s.sourceURL || '').split('/').pop(), wywolanie: s.invoker, rodzaj: s.invokerType })) }); }).observe({ type: 'long-animation-frame' }); } catch (e) { window.__loaf = String(e); } window.__sladT0 = performance.now(); return true; })()`);
      // podsłuch: budowy NodeBuildera w klatce (obiekt, materiał, kontekst, czas) i liczenie sfer obejmujących geometrii
      await ev(`(() => {
        const W = ${HAK}.wnetrze, nm = W.renderer._nodes, t0 = () => window.__sladT0 || 0;
        window.__budowy = []; window.__sfery = [];
        const org = nm.getForRender;
        nm.getForRender = function (ro) {
          const nowy = this.get(ro).nodeBuilderState === undefined && !this.nodeBuilderCache.has(this.getForRenderCacheKey(ro));
          const a = performance.now(), r = org.call(this, ro);
          if (nowy) window.__budowy.push({ t: +(a - t0()).toFixed(1), ms: +(performance.now() - a).toFixed(1), obiekt: ro.object.name || ro.object.type, material: ro.material.name || ro.material.type, kontekst: ro.context?.id, kamera: ro.camera?.type, cien: !!(ro.material.isShadowPassMaterial || /shadow|cie/i.test(ro.material.name || '')), geo: ro.getGeometryCacheKey ? ro.getGeometryCacheKey().slice(0, 160) : null });
          return r;
        };
        let g = null; W.scena.traverse((o) => { if (!g && o.geometry && o.geometry.computeBoundingSphere) g = o.geometry; });
        let pr = g && Object.getPrototypeOf(g); while (pr && !Object.prototype.hasOwnProperty.call(pr, 'computeBoundingSphere')) pr = Object.getPrototypeOf(pr);
        if (pr) { const orgS = pr.computeBoundingSphere; pr.computeBoundingSphere = function () { const a = performance.now(); const r = orgS.call(this); const ms = performance.now() - a; if (ms > 1) window.__sfery.push({ t: +(a - t0()).toFixed(1), ms: +ms.toFixed(1), wierzcholki: this.attributes.position?.count ?? null, atrybuty: Object.keys(this.attributes).join(',') }); return r; }; }
        return true; })()`);
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
      await cdp.send('Profiler.start');
    }
    await ev(`${HAK}.setView({ x: ${cel.x}, y: ${cel.y - 900} })`);
    await nagrajStart('taran');
    await ev(`(() => { const s = ${HAK}.lot.stan(); const L = ${HAK}.lot; s.z = 150; s.p.z = 150; s.kurs = Math.PI / 2; s.p.kurs = s.kurs; s.vx = 0; s.vy = ${dopalacz ? 1440 : 640}; L.wejscie.naprzod = true; L.wejscie.dopalacz = ${dopalacz}; return true; })()`);
    const rap = { cel, dopalacz, taranS, kadry: [], liczniki: [], predkosc: [] };
    const tO = Date.now();
    const kadry = dopalacz ? [1, 2, 3, 4.5, 6, 7.5].filter((t) => t < taranS) : [0.8, 1.3, 1.8, 2.6, 4];
    let kk = 0;
    const pula = (z) => `obudzone ${z.zyjace} (${z.wezly} węzłów, wolne ${z.wolne}), pobudki taranu ${z.taran}, wyparte ${JSON.stringify(z.wyparte)} (do snu ${z.uspione}, zgaszone ${z.zgaszone}), pula pełna ${z.pelna}, przeloty ${z.przeloty}`;
    while ((Date.now() - tO) / 1000 < taranS) {
      const t = (Date.now() - tO) / 1000;
      const st = await json(`${HAK}.stats()`);
      const z = st.zniszczenia;
      rap.predkosc.push([+t.toFixed(2), st.lot.predkosc, st.lot.y - cel.y, z.kadlub?.styki ?? 0, z.zyjace, z.wezly, z.przeloty, z.pelna]);
      if (kk < kadry.length && t >= kadry[kk]) {
        const nazwa = `taran-t${kadry[kk]}`;
        if (!SLAD) { await kadr(nazwa); rap.kadry.push(nazwa); }       // zrzut PNG zatrzymuje stronę — nie w śladzie
        rap.liczniki.push({ t: +t.toFixed(2), v: st.lot.predkosc, y: st.lot.y, kadlub: z.kadlub, zyjace: z.zyjace, wezly: z.wezly, wolne: z.wolne, taran: z.taran, wyparte: z.wyparte, uspione: z.uspione, zgaszone: z.zgaszone, pelna: z.pelna, przeloty: z.przeloty, domino: z.domino, pipelineSync: st.pipelineSync, odstep: st.klatka.odstepMs, gpu: st.gpu });
        console.log(`  t ${t.toFixed(1)} s: v ${st.lot.predkosc} j/s, y−cel ${Math.round(st.lot.y - cel.y)}, ${pula(z)}, przewroty ${z.przewroty} (taran ${z.przewrotyTaran}, domino ${z.przewrotyDomino}), pipeline'y ${st.pipelineSync}`);
        kk++;
      }
      await sleep(100);
    }
    await ev(`(() => { const L = ${HAK}.lot; L.wejscie.naprzod = false; L.wejscie.dopalacz = false; return true; })()`);
    if (SLAD) {
      const { profile } = await cdp.send('Profiler.stop');
      await cdp.send('Profiler.disable');
      writeFileSync(join(out, 'taran.cpuprofile'), JSON.stringify(profile));
      const loaf = await json(`(() => { const t0 = window.__sladT0 || 0; return Array.isArray(window.__loaf) ? window.__loaf.filter((e) => e.dur >= 50).map((e) => ({ ...e, t: +(e.t - t0).toFixed(1) })) : window.__loaf; })()`);
      const an = analizaProfilu(profile);
      const budowy = await json('window.__budowy || []'), sfery = await json('window.__sfery || []');
      rap.slad = { dlugieKlatki: loaf, budowyWKlatce: budowy, sferyObejmujace: sfery, ...an };
      console.log(`  budowy NodeBuildera w klatce: ${budowy.length}${budowy.length ? ` — ${budowy.slice(0, 12).map((b) => `${b.obiekt} / ${b.material}${b.cien ? ' (cień)' : ''} ${b.ms} ms @${b.t}`).join('; ')}` : ''}`);
      console.log(`  sfery obejmujące > 1 ms: ${sfery.length}${sfery.length ? ` — ${sfery.slice(0, 10).map((s) => `${s.wierzcholki} wierzch. (${s.atrybuty}) ${s.ms} ms @${s.t}`).join('; ')}` : ''}`);
      writeFileSync(join(out, 'taran-slad.json'), JSON.stringify(rap.slad, null, 2));
      console.log(`  ślad: ${an.probki} próbek w ${an.ms} ms, ciągów pracy ≥ 40 ms: ${an.ciagi}; długie klatki: ${Array.isArray(loaf) ? loaf.map((e) => `${e.dur} ms @${e.t}`).join(', ') : loaf}`);
      for (const c of an.najdluzsze) console.log(`   ciąg ${c.ms} ms (od startu śladu ${c.odStartuMs} ms, GC ${c.gcMs} ms): ${c.lacznie.slice(0, 12).map(([k, v]) => `${k} ${v}`).join(' | ')}`);
    }
    { const z = (await json(`${HAK}.stats()`)).zniszczenia; rap.koniec = { zyjace: z.zyjace, wezly: z.wezly, wolne: z.wolne, obudzone: z.obudzone, taran: z.taran, wyparte: z.wyparte, uspione: z.uspione, zgaszone: z.zgaszone, pelna: z.pelna, przeloty: z.przeloty }; console.log(`  koniec: ${pula(z)}`); }
    // `--odjazd 1`: okręt staje, kamera odjeżdża płynnie do najmniejszego zoomu (ślad gruzu i całe miasto), chwila na końcu
    if (args.odjazd !== undefined && !/^(0|false|nie)$/i.test(String(args.odjazd))) {
      await ev(`(() => { const s = ${HAK}.lot.stan(); s.vx = 0; s.vy = 0; s.vz = 0; s.p.x = s.x; s.p.y = s.y; s.p.z = s.z; return true; })()`);
      const z0 = (await json(`${HAK}.stats()`)).lot.zoom, z1 = (0.15 * Number(rozm[2])) / 1440;
      const kroki = 40;
      for (let k = 1; k <= kroki; k++) {
        const z = z0 * Math.pow(z1 / z0, k / kroki);
        await ev(`${HAK}.setView({ zoom: ${z} })`);
        await sleep(90);
      }
      await sleep(1500);
      rap.odjazd = { z0, z1, dalekie: (await json(`${HAK}.stats()`)).dalekie };
    }
    await nagrajStop();
    // pierwsza próbka bywa sprzed klatki, która przyjęła prędkość startową (stats() z poprzedniej klatki: v = 0) — od pierwszej v > 0
    const i0 = Math.max(0, rap.predkosc.findIndex((q) => q[1] > 0));
    const v = rap.predkosc.slice(i0).map((q) => q[1]);
    rap.vMin = Math.min(...v); rap.vMaks = Math.max(...v); rap.vKoniec = v[v.length - 1];
    console.log(`  prędkość: maks ${rap.vMaks}, min ${rap.vMin}, na końcu ${rap.vKoniec} j/s`);
    // `--zamroz 1`: okręt staje, gruz osiada (`--osiadanieS`, 5 s), kadr; każdy obudzony budynek ustępuje (ranny —
    // zamrożony gruz, nietknięty — sen); kadr zaraz potem i po 3 s — obraz gruzu ma zostać ten sam (różnicę liczy
    // `--porownaj` w raporcie: odsetek pikseli różnych o > 24/255)
    if (args.zamroz !== undefined && !/^(0|false|nie)$/i.test(String(args.zamroz))) {
      await ev(`(() => { const s = ${HAK}.lot.stan(); s.vx = 0; s.vy = 0; s.vz = 0; s.p.x = s.x; s.p.y = s.y; s.p.z = s.z; return true; })()`);
      await sleep(Number(args.osiadanieS || 5) * 1000);
      await kadr('zamroz-przed');
      const n = await json(`${HAK}.zniszczenia.zamrozWszystko()`);
      await ev(`${HAK}.runFrames(3)`);
      await kadr('zamroz-po');
      await sleep(3000);
      await kadr('zamroz-po-3s');
      const z = (await json(`${HAK}.stats()`)).zniszczenia;
      rap.zamroz = { budynki: n, zamrozone: z.zamrozone, zamrozoneTeraz: z.zamrozoneTeraz, wezlyZamrozone: z.wezlyZamrozone, uspione: z.uspione, zyjace: z.zyjace, bezczynne: z.bezczynne };
      console.log(`  zamrożenie: ${n} budynków → zamrożone ${z.zamrozoneTeraz} (${z.wezlyZamrozone} węzłów), do snu ${z.uspione}, obudzone teraz ${z.zyjace}`);
    }
    raport.scenariusze.taran = rap;
  }

  const st = await json(`${HAK}.stats()`);
  raport.stats = { pipelineSync: st.pipelineSync, pipelineSyncNazwy: st.pipelineSyncNazwy, klatka: st.klatka, zniszczenia: st.zniszczenia, bledy: st.bledy, uwagi: st.uwagi };
  if (st.bledy?.length) throw new Blad(`stats().bledy: ${JSON.stringify(st.bledy).slice(0, 800)}`);
  if (st.pipelineSync > 0) throw new Blad(`pipeline'y skompilowane w klatce: ${st.pipelineSync} (${st.pipelineSyncNazwy.join('; ')})`);
}

przebieg().then(() => zakoncz(KOD.OK), (e) => { if (!(e instanceof Blad)) console.error(e); return zakoncz(e?.kod || KOD.BLAD, e); });
