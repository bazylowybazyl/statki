// Sprawdzenie dema bazy piratów z narzędziami (dema/baza-piratow-kawalki.html, scena B1R, ?kawalki=1) w headless Chrome, priorytet BelowNormal.
// Ten sam scenariusz w trybie Woksele i Kawałki (ta sama fizyka, przełączenie w zatrzymanej chwili): działo w wieżowce i habitat, ciężkie działo w W-2, taran przez habitat,
// upadek jak przy HP 0. Kadry z góry jak w misji 1 i z bliska, stan kawałków, pipeline'y synchroniczne po rozgrzewce (ma być 0), błędy konsoli.
//
//   node scripts/webgpu/woksele-baza-narzedzia.mjs [--out .tmp/woksele-demo/KAW/baza] [--rozmiar 1280x720] [--port 5432] [--zbrojenie 1]
//        [--kruchosc 0|1|2] [--baza '{"giecieSzyi":8}'] [--scenariusz szyja]
// --scenariusz szyja: dwa kratery z boku u podstawy szyi (z ≈ 300), głowa przechyla się. Kadry z boku: czy szyja gnie się jak guma, czy pęka (zgłoszenie 2026-11-08).
// --scenariusz spalanie --planeta ziemia|mars [--spalT '6,14,18,21,24,30']: baza nad planetą z atmosferą, U (upadek), kadry z góry jak w misji 1 i z boku
//   na słup atmosfery, liczba żywych węzłów (spalone i rozbite o grunt giną), drobin gruzu i odcinków smug (2026-11-09).
// --scenariusz klin: klin kraterami od +y u podstawy szyi, przesunięcie środka głowy w bok i w dół (czy wieża przewraca się jak wieżowiec, 2026-11-09).
//   Przy mieście (od 2026-11-11) promienie od y = 4000 trafiają wieżowce: --klinY 600 (start promieni w mieście, przed trzonem), --glowaZ 1400 (sama korona).
// --scenariusz miasto --cel B-nn --narz atlas|taran|dzialo|ciezkie|klin [--miastoT '…'] [--rKlina 110]: jeden wieżowiec miasta, przesunięcie jego góry
//   (węzły nad płaszczyzną gry) i dachu w bok i w dół, zerwane wiązania, kadry z boku i z góry (zgłoszenie 2026-11-12: wieżowce walą się bardzo powoli
//   albo wcale; klin od −y przez całą szerokość ściany pokazał, że winna była ciągliwość ×3 z 11-11). Stare wersje: kopia skryptu w worktree tagu, --cel W-1.
// --scenariusz paliwo [--paliwoT '3,5,8'] [--zap paliwo=0 | paliwoBezwl=1]: płyn z rozbitych zbiorników (paliwo.js, 2026-11-12). Krater z boku P-2 pod lustrem
//   (strumień ze słupa płynu), ciężkie działo w P-1 (dziura w dnie), U i krater w spadającym P-3 (płyn leci ze zbiornikiem), uderzenie o skałę (rozbryzg).
//   Kadry z kamerą za zbiornikiem, stan płynu z GPU (porcje, kłęby, pęd płynu zbiornika), koszt GPU kerneli i rysunku z płynem i bez.
import os from 'node:os';
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { parseArgs, startVite, startChrome, attachLogs, waitFor, evaluate, sleep, repo, screenshotPng } from './wspolne.mjs';

const args = parseArgs();
const wyDir = resolve(repo, args.out || '.tmp/woksele-demo/KAW/baza');
mkdirSync(wyDir, { recursive: true });
const INJECT = readFileSync(join(repo, 'scripts/webgpu/harness-strona.js'), 'utf8');
const raport = { start: new Date().toISOString(), kadry: [], stan: [], bledy: [] };
const zapisz = () => writeFileSync(join(wyDir, 'raport.json'), JSON.stringify(raport, null, 1) + '\n');

const GRY = /^(League of Legends|LeagueClient|RuneScape.*|.*Dragonwilds.*|RSDragon.*|osclient.*|G1R-Win64-Shipping)$/i;
const ps = () => new Promise((ok) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-Process | ForEach-Object { $_.ProcessName } | Sort-Object -Unique'], { windowsHide: true, timeout: 60000 }, (e, o) => ok(e ? null : String(o))));
for (let t0 = Date.now(); ;) {
  const out = await ps();
  const gry = out === null ? ['?'] : out.split(/\r?\n/).filter((s) => GRY.test(s.trim()));
  if (!gry.length) break;
  if (Date.now() - t0 > 30 * 60000) { console.error('PRZERWANE: gra użytkownika ponad 30 min'); process.exit(3); }
  console.log(`gra w toku (${gry.join(', ')}), czekam`);
  await sleep(30000);
}

const { server, base } = await startVite(Number(args.port || 5432));
const [W, H] = String(args.rozmiar || '1280x720').split('x').map(Number);
const chrome = await startChrome({ width: W, height: H, takt: args.noc === '1', extraArgs: ['--enable-webgpu-developer-features'] }); // --noc 1: takt monitora, bez flag zdejmujących limit klatek
const logi = await attachLogs(chrome);
const { cdp } = chrome;
const ev = (e, t = 1800000) => evaluate(cdp, e, t);
let kod = 0;

// Kamery bazy: z góry jak w misji 1 (pokaz.js, bGra) i z ukosa przy habitacie.
const UKOS = { az: 25, el: 28, cel: [0, 0, 200], odl: 5200 };
const Z_GORY = { az: 0, el: 88, cel: [1200, 200, 0], odl: 9800 };

try {
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__HARNESS_SEED__ = ${0x5eed1234};\n${INJECT}` });
  const zap = `kawalki=1&scena=B1R&maxWez=140000&nKom=262144&maksKl=60&tryb=${args.zbrojenie ? 2 : 1}${args.kruchosc !== undefined ? `&kruchosc=${args.kruchosc}` : ''}${args.sztywnosc ? `&sztywnosc=${args.sztywnosc}` : ''}${args.baza ? `&baza=${encodeURIComponent(String(args.baza))}` : ''}${args.planeta ? `&planeta=${args.planeta}` : ''}${args.zap ? `&${args.zap}` : ''}`; // --zap 'limityF0=0&jakWGrze=0': dodatkowe pola adresu do A/B
  await cdp.send('Page.navigate', { url: `${base}/dema/woksele-zawalenia.html?${zap}` });
  await waitFor(cdp, '!!(window.__harness && ((window.__harness.clock.mode = "real") === "real"))', 60000, 20);
  if (!await waitFor(cdp, '!!(window.__wok && (window.__wok.gotowe || window.__wok.blad))', 600000, 200)) throw new Error('strona nie wstała');
  const blad = await ev('window.__wok.blad');
  if (blad) throw new Error(blad);
  const adapter = await ev('window.__wok.adapter');
  if (!/nvidia/i.test(`${adapter?.vendor} ${adapter?.description}`)) { kod = 4; throw new Error(`karta: ${JSON.stringify(adapter)}`); }
  raport.adapter = adapter;
  const pipeStart = await ev('window.__harness.pipes.list.length');
  await ev('window.__wok.pokaz.panel(false); true');
  const kadr = async (nazwa, t) => {
    for (const [kam, k] of [['gora', Z_GORY], ['ukos', UKOS]]) {
      await ev(`window.__wok.pokaz.kamera(${JSON.stringify(k)}); true`);
      for (const tr of args.zbrojenie ? [2] : [0, 1]) {
        if (!args.zbrojenie) await ev(`window.__wok.pokaz.tryb(${tr}); true`);
        await ev('window.__wok.pokaz.przerysuj()');
        const plik = `${nazwa}_t${t.toFixed(1)}_${kam}_${['woksele', 'kawalki', 'zbrojenie'][tr]}.png`;
        await screenshotPng(cdp, join(wyDir, plik));
        raport.kadry.push(plik);
      }
    }
    const st = await ev('window.__wok.pokaz.statKawalki()');
    raport.stan.push({ nazwa, t, ...st, stat: undefined });
    console.log(`${nazwa} t = ${t}: pękło L0 ${st?.peklo?.[0]}/${st?.K0}, L1 ${st?.peklo?.[1]}/${st?.K1}, węzły na poziomach ${st?.wezly?.join(' / ')}`);
    zapisz();
  };
  const N = 'window.__wok.pokaz.narzedzia';
  if (args.scenariusz === 'stoi') {
    // Baza bez strzałów: ile wiązań puszcza samo (stabilność przy innej sztywności, kruchości).
    // Po częściach (miasto.budynki): gdzie puszczają wiązania, z wysokością (z) najniższego i najwyższego zerwanego, i ile węzłów zeszło ponad 100 j.
    const ZERW = `(async () => { const s = window.__wok.pokaz.solver, w = s.wypiek, r = await window.__wok.odczyt(); let z = 0, zyw = 0, nan = 0; const cz = (window.__wok.pokaz.stan.miasto?.budynki ?? []).map((b) => ({ nazwa: b.nazwa, start: b.start, n: b.n, z: 0, zMin: 1e9, zMax: -1e9, zeszlo: 0 })); const czI = new Int32Array(w.n).fill(-1); cz.forEach((c, k) => { for (let i = c.start; i < c.start + c.n; i++) czI[i] = k; }); for (let i = 0; i < w.n; i++) { const a = r.poz[3 * i]; if (a !== a) nan++; const c = czI[i] >= 0 ? cz[czI[i]] : null; if (c && r.aktywny[i] && w.pos[3 * i + 2] - r.poz[3 * i + 2] > 100) c.zeszlo++; const m0 = w.maska[i], m = r.maskaW[i]; for (let d = 0; d < 18; d++) if ((m0 >>> d) & 1) { if ((m >>> d) & 1) zyw++; else { z++; if (c) { c.z++; c.zMin = Math.min(c.zMin, w.pos[3 * i + 2]); c.zMax = Math.max(c.zMax, w.pos[3 * i + 2]); } } } } return { zerwanych: z, zywych: zyw, nan, czesci: cz.filter((c) => c.z || c.zeszlo).sort((a, b) => b.z - a.z).slice(0, 10).map((c) => ({ nazwa: c.nazwa, zerw: c.z / 2, zMin: Math.round(c.zMin), zMax: Math.round(c.zMax), zeszlo: c.zeszlo })) }; })()`;
    for (const t of [1, 3, 6]) {
      await ev(`window.__wok.pokaz.doChwili(${t})`);
      const a = await ev(ZERW);
      const st = await ev('window.__wok.pokaz.statKawalki()');
      (raport.stoi ??= []).push({ t, ...a });
      console.log(`stoi t = ${t}: zerwanych wiązań ${a.zerwanych} z ${a.zerwanych + a.zywych}, NaN ${a.nan}, pękło L0 ${st.peklo[0]}/${st.K0}`);
      for (const c of a.czesci) console.log(`   ${c.nazwa}: zerwanych ${c.zerw} (z ${c.zMin}…${c.zMax}), zeszło > 100 j.: ${c.zeszlo}`);
      await kadr('stoi', t);
    }
  } else if (args.scenariusz === 'spalanie') {
    const BOK = await ev('window.__wok.pokaz.kameraBoku()');
    const BLISKO = await ev('window.__wok.pokaz.kameraBoku(true)');
    if (!BOK) throw new Error('strona bez planety z atmosferą (--planeta ziemia|mars)');
    const stan = `(async () => { const w = window.__wok.pokaz.solver.wypiek; const r = await window.__wok.odczyt(); let zywe = 0, nizej = 0, zMin = 1e9; const zs = []; for (let i = 0; i < w.n; i++) { if (r.poz[3 * i] !== r.poz[3 * i]) continue; const zy = r.aktywny ? r.aktywny[i] : 1; if (!zy) continue; zywe++; const z = r.poz[3 * i + 2]; zs.push(z); if (z < -2000) nizej++; if (z < zMin) zMin = z; } zs.sort((a, b) => a - b); const q = (f) => Math.round(zs[Math.floor(f * (zs.length - 1))] ?? 0); let v = 0; for (let i = 0; i < w.n; i++) if (r.aktywny[i]) v = Math.max(v, Math.hypot(r.vel[3 * i], r.vel[3 * i + 1], r.vel[3 * i + 2])); return { n: w.n, zywe, nizej, zMin: Math.round(zMin), z10: q(0.1), z50: q(0.5), z90: q(0.9), vMax: Math.round(v) }; })()`;
    const kadrS = async (nazwa, t) => {
      for (const [kam, k] of [['gora', Z_GORY], ['bok', BOK], ['blisko', BLISKO]]) {
        await ev(`window.__wok.pokaz.kamera(${JSON.stringify(k)}); true`);
        await ev('window.__wok.pokaz.przerysuj()');
        const plik = `${nazwa}_t${t.toFixed(1)}_${kam}.png`;
        await screenshotPng(cdp, join(wyDir, plik));
        raport.kadry.push(plik);
      }
      const st = await ev(stan);
      raport.stan.push({ nazwa, t, ...st });
      console.log(`${nazwa} t = ${t}: żywe węzły ${st.zywe}/${st.n}, poniżej bazy ${st.nizej}, najniżej z = ${st.zMin}, z (10/50/90 %) ${st.z10} / ${st.z50} / ${st.z90}, v maks ${st.vMax}`);
      zapisz();
    };
    await ev('window.__wok.pokaz.doChwili(0.5)');
    await kadrS('s0', 0.5);
    await ev(`${N}.uzyj('upadek')`);
    for (const t of String(args.spalT || '6,12,16,19,22,25,30').split(',').map(Number)) {
      await ev(`window.__wok.pokaz.doChwili(${t})`);
      await kadrS('s', t);
    }
    // Koszt GPU w chwili --kosztT (domyślnie 23 s, najwięcej płonie): kernele spalania (mediana 7 list) i rysunek obrazu z głowicami i smugami kontra bez nich (mediana 9 klatek).
    const KOSZT = `(async () => {
      const P = window.__wok.pokaz, sp = P.spalanie, R = window.__HARNESS_RENDERER__, b = R.backend, o = window.__wok.obraz, cam = window.__wok.camera;
      const med = (l) => { l.sort((x, y) => x - y); return l[l.length >> 1]; };
      const k = [];
      for (let i = 0; i < 7; i++) k.push(await window.__wok.zmierzListe([sp.kernele.kSpal, sp.kernele.kSpalG]));
      P.stan.rysowac = false;
      const rys = async () => { const l = []; for (let i = 0; i < 9; i++) { await new Promise((ok) => requestAnimationFrame(ok)); b.trackTimestamp = true; o.rysuj(R, cam, 0); l.push(await R.resolveTimestampsAsync('render')); b.trackTimestamp = false; b.timestampQueryPool?.render?.timestamps?.clear?.(); } return med(l); };
      const z = await rys();
      for (const m of sp.siatki()) m.visible = false;
      const bez = await rys();
      for (const m of sp.siatki()) m.visible = true;
      P.stan.rysowac = true;
      return { kerneleMs: med(k), rysunekMs: z, rysunekBezSpalaniaMs: bez };
    })()`;
    await ev(`window.__wok.pokaz.doChwili(${Number(args.kosztT || 23)})`);
    for (const [kam, k] of [['gora', Z_GORY], ['blisko', BLISKO]]) {
      await ev(`window.__wok.pokaz.kamera(${JSON.stringify(k)}); true`);
      const kz = await ev(KOSZT);
      raport[`koszt_${kam}`] = kz;
      console.log(`koszt (${kam}, t = ${args.kosztT || 23}): kernele spalania ${kz.kerneleMs.toFixed(3)} ms, rysunek ${kz.rysunekMs.toFixed(2)} ms, bez głowic i smug ${kz.rysunekBezSpalaniaMs.toFixed(2)} ms`);
    }
    zapisz();
  } else if (args.scenariusz === 'szyja') {
    // Kamera po skosie (+x, −y): wieżowce W-1 i W-2 stoją na osi x, więc z boku zasłaniały szyję.
    const BOK = { az: 45, el: 8, cel: [0, 0, 900], odl: 4800 };
    const kadrBok = async (nazwa, t) => {
      await ev(`window.__wok.pokaz.kamera(${JSON.stringify(BOK)}); true`);
      await ev('window.__wok.pokaz.przerysuj()');
      const plik = `${nazwa}_t${t.toFixed(1)}_bok.png`;
      await screenshotPng(cdp, join(wyDir, plik));
      raport.kadry.push(plik);
      const st = await ev('window.__wok.pokaz.statKawalki()');
      console.log(`${nazwa} t = ${t}: pękło L0 ${st?.peklo?.[0]}/${st?.K0}, węzły na poziomach ${st?.wezly?.join(' / ')}`);
    };
    await ev('window.__wok.pokaz.doChwili(0.5)');
    await kadrBok('s0', 0.5);
    // Kratery z boku (+y) u podstawy szyi, dwa na różnych wysokościach. Od +x stoi W-2 i promień trafiał w niego.
    for (const [z, x] of [[330, 40], [450, -40]]) {
      await ev(`${N}.stan.rKratera = 130; ${N}.uzyj('krater', { o: [${x}, ${Number(args.klinY ?? 4000)}, ${z}], dir: [0, -1, 0] }); true`);
      await ev(`window.__wok.pokaz.doChwili(window.__wok.pokaz.stan.krok / 60 + 2 / 60)`);
    }
    // Analiza wiązań szyi z GPU: rozciągnięcie żywych wiązań względem długości z wypieku (R0), sprężenie (F0), uszkodzenie (D), wydłużenie plastyczne (L − R0).
    const ANALIZA = `(async () => {
      const s = window.__wok.pokaz.solver, w = s.wypiek, r = await window.__wok.odczyt();
      const cz = window.__wok.pokaz.stan.miasto.budynki.find((b) => b.nazwa === 'H-C + H-T');
      const wy = { wezlow: 0, zywych: 0, zerwanych: 0, kosze: [0, 0, 0, 0, 0], ponad50: 0, ponad50Spr: 0, sciskPonad55: 0, maks: 0, maksPlast: 0, maksD: 0, przyklady: [] };
      for (let i = cz.start; i < cz.start + cz.n; i++) {
        const x = w.pos[3 * i], y = w.pos[3 * i + 1], z = w.pos[3 * i + 2];
        if (x * x + y * y > 170 * 170 || z < 230 || z > 1400) continue;
        wy.wezlow++;
        for (let d = 0; d < 18; d++) {
          const q = 18 * i + d, j = w.nbr[q];
          if (j < 0 || !((w.maska[i] >>> d) & 1)) continue;
          if (!((r.maskaW[i] >>> d) & 1)) { wy.zerwanych++; continue; }
          wy.zywych++;
          const ex = r.poz[3 * j] - r.poz[3 * i], ey = r.poz[3 * j + 1] - r.poz[3 * i + 1], ez = r.poz[3 * j + 2] - r.poz[3 * i + 2];
          const e = Math.sqrt(ex * ex + ey * ey + ez * ez) / w.R0[q] - 1;
          wy.kosze[e < 0.1 ? 0 : e < 0.2 ? 1 : e < 0.3 ? 2 : e < 0.5 ? 3 : 4]++;
          if (e > 0.5) { wy.ponad50++; if (r.F0[q] !== 0) wy.ponad50Spr++; if (wy.przyklady.length < 6) wy.przyklady.push({ i, d, e: +e.toFixed(3), F0: r.F0[q], D: +r.D[q].toFixed(3), L: +(r.L[q] / w.R0[q]).toFixed(3), klasa: w.klasaW[q], Ft: w.Ft[q] }); }
          if (e < -0.55) wy.sciskPonad55++;
          wy.maks = Math.max(wy.maks, e);
          wy.maksPlast = Math.max(wy.maksPlast, r.L[q] / w.R0[q] - 1);
          wy.maksD = Math.max(wy.maksD, r.D[q]);
        }
      }
      return wy;
    })()`;
    for (const t of [2, 4, 6, 9]) {
      await ev(`window.__wok.pokaz.doChwili(${t})`);
      await kadrBok('s', t);
      if (args.analiza) {
        const a = await ev(ANALIZA);
        (raport.analiza ??= []).push({ t, ...a });
        console.log(`  wiązania szyi t = ${t}: węzłów ${a.wezlow}, żywych ${a.zywych}, zerwanych ${a.zerwanych}, rozciągnięcie <10 / 10–20 / 20–30 / 30–50 / >50 %: ${a.kosze.join(' / ')}, maks ${(100 * a.maks).toFixed(0)} %, >50 % ze sprężeniem ${a.ponad50Spr}, ściśnięte >55 % ${a.sciskPonad55}, maks plast. ${(100 * a.maksPlast).toFixed(1)} %, maks D ${a.maksD.toFixed(3)}`);
        if (a.przyklady.length) console.log('  przykłady >50 %:', JSON.stringify(a.przyklady));
      }
    }
    // Koszt kroku (solver z podkrokami tej sztywności + obraz) na tej chwili.
    const k = await ev('window.__wok.pokaz.kosztKlatki(8, 9)');
    raport.koszt = k;
    console.log(`  koszt: krok + kernele ${k.computeGpuMs.toFixed(2)} ms GPU, rysunek ${k.renderGpuMs.toFixed(2)} ms, podkroki ${await ev('window.__wok.pokaz.solver.wypiek.podkrokiEf')}`);
  } else if (args.scenariusz === 'klin') {
    // Klin u podstawy szyi od strony +y narzędziem Krater, jak klika użytkownik (pytanie 2026-11-09: wieżowiec podcięty klinem pada w bok, wieża zawsze
    // siada w dół). Głowa = węzły wieży dalej niż 300 j. od osi: przesunięcie jej środka w poziomie (przewrót) i w pionie (siadanie). Kadry z boku (+x).
    const BOKX = { az: Number(args.klinAz ?? 90), el: 6, cel: [0, 0, 900], odl: 5600 }; // az 90: kamera na osi x, upadek ku +y idzie w poprzek kadru
    const GLOWA = `(async () => {
      const s = window.__wok.pokaz.solver, w = s.wypiek, r = await window.__wok.odczyt();
      const cz = window.__wok.pokaz.stan.miasto.budynki.find((b) => b.nazwa === 'H-C + H-T');
      let n = 0, x0 = 0, y0 = 0, z0 = 0, x1 = 0, y1 = 0, z1 = 0;
      for (let i = cz.start; i < cz.start + cz.n; i++) {
        const x = w.pos[3 * i], y = w.pos[3 * i + 1];
        if (x * x + y * y < 300 * 300 || w.pos[3 * i + 2] < ${Number(args.glowaZ ?? -1e9)} || !r.aktywny[i]) continue; // --glowaZ 1000: sama korona nowej wieży (szyb ma r 340)
        n++; x0 += x; y0 += y; z0 += w.pos[3 * i + 2]; x1 += r.poz[3 * i]; y1 += r.poz[3 * i + 1]; z1 += r.poz[3 * i + 2];
      }
      return { n, dx: (x1 - x0) / n, dy: (y1 - y0) / n, dz: (z1 - z0) / n };
    })()`;
    const kadrBok = async (nazwa, t) => {
      await ev(`window.__wok.pokaz.kamera(${JSON.stringify(BOKX)}); true`);
      await ev('window.__wok.pokaz.przerysuj()');
      const plik = `${nazwa}_t${t.toFixed(1)}_bok.png`;
      await screenshotPng(cdp, join(wyDir, plik));
      raport.kadry.push(plik);
      const g = await ev(GLOWA);
      (raport.glowa ??= []).push({ t, ...g });
      console.log(`${nazwa} t = ${t}: głowa w bok ${Math.hypot(g.dx, g.dy).toFixed(0)} j. (ku +y ${g.dy.toFixed(0)}), w dół ${(-g.dz).toFixed(0)} j., węzłów ${g.n}`);
    };
    await ev('window.__wok.pokaz.doChwili(0.5)');
    await kadrBok('k0', 0.5);
    await ev(`${N}.stan.rKratera = 130; true`);
    for (const z of [300, 380]) for (const x of [-160, -80, 0, 80, 160]) {
      await ev(`${N}.uzyj('krater', { o: [${x}, ${Number(args.klinY ?? 4000)}, ${z}], dir: [0, -1, 0] }); true`);
      await ev(`window.__wok.pokaz.doChwili(window.__wok.pokaz.stan.krok / 60 + 2 / 60)`);
    }
    for (const t of String(args.klinT || '1.5,2.5,3.5,5,7,10').split(',').map(Number)) { // --klinT '2,5,10,15,20': chwile kadrów
      await ev(`window.__wok.pokaz.doChwili(${t})`);
      await kadrBok('k', t);
    }
  } else if (args.scenariusz === 'atlas') {
    // Atlas taranuje szyb habitatu (prośba użytkownika 2026-11-09: Atlas w płaszczyźnie gry do testu taranowania): pełny ciąg z dopalaczem od −y ze startu dema.
    // Kadry z góry i z boku (+x), stan Atlasa (prędkość, styki, pęd oddany węzłom, wyrwane kotwice) i przesunięcie głowy wieży (węzły dalej niż 300 j. od osi).
    const A = 'window.__wok.pokaz.atlas';
    const GORA_A = { az: 0, el: 88, cel: [0, -600, 0], odl: 11000 };
    const BOKX = { az: 90, el: 8, cel: [0, 0, 600], odl: 7000 };
    const GLOWA = `(async () => {
      const s = window.__wok.pokaz.solver, w = s.wypiek, r = await window.__wok.odczyt();
      const cz = window.__wok.pokaz.stan.miasto.budynki.find((b) => b.nazwa === 'H-C + H-T');
      let n = 0, x0 = 0, y0 = 0, z0 = 0, x1 = 0, y1 = 0, z1 = 0, zyw = 0;
      for (let i = cz.start; i < cz.start + cz.n; i++) {
        if (r.aktywny[i]) zyw++;
        const x = w.pos[3 * i], y = w.pos[3 * i + 1];
        if (x * x + y * y < 300 * 300 || !r.aktywny[i]) continue;
        n++; x0 += x; y0 += y; z0 += w.pos[3 * i + 2]; x1 += r.poz[3 * i]; y1 += r.poz[3 * i + 1]; z1 += r.poz[3 * i + 2];
      }
      return { n, zywychWiezy: zyw, dx: (x1 - x0) / n, dy: (y1 - y0) / n, dz: (z1 - z0) / n };
    })()`;
    const kadrA = async (nazwa, t, tryby = [1]) => {
      for (const [kam, k] of [['gora', GORA_A], ['bok', BOKX]]) {
        await ev(`window.__wok.pokaz.kamera(${JSON.stringify(k)}); true`);
        for (const tr of tryby) {
          await ev(`window.__wok.pokaz.tryb(${tr}); true`);
          await ev('window.__wok.pokaz.przerysuj()');
          const plik = `${nazwa}_t${t.toFixed(1)}_${kam}_${['woksele', 'kawalki'][tr]}.png`;
          await screenshotPng(cdp, join(wyDir, plik));
          raport.kadry.push(plik);
        }
      }
      const a = await ev(`${A}.stan()`);
      const g = await ev(GLOWA);
      (raport.atlas ??= []).push({ t, atlas: a, glowa: g });
      console.log(`${nazwa} t = ${t}: Atlas y ${a.y}, v ${a.v} j./s, styki ${a.styki}, pęd oddany ${a.ped}, wyrwane kotwice ${a.kotwice}; głowa w bok ${Math.hypot(g.dx, g.dy).toFixed(0)} j. (ku +y ${g.dy.toFixed(0)}), w dół ${(-g.dz).toFixed(0)} j., żywych węzłów wieży ${g.zywychWiezy}`);
    };
    if (!await ev(`!!${A}`)) throw new Error('strona bez Atlasa (?atlas=1)');
    await ev('window.__wok.pokaz.doChwili(0.5)');
    await kadrA('a0', 0.5, [0, 1]);
    await ev(`${A}.sterowanie({ w: true, dop: true }); true`);
    for (const t of String(args.atlasT || '1.5,2.2,2.8,3.5,5,7,10').split(',').map(Number)) { // --atlasT '2,3,4': chwile kadrów
      await ev(`window.__wok.pokaz.doChwili(${t})`);
      await kadrA('a', t);
    }
    const k = await ev('window.__wok.pokaz.kosztKlatki(8, 9)');
    raport.koszt = k;
    console.log(`  koszt: krok + kernele ${k.computeGpuMs.toFixed(2)} ms GPU, rysunek ${k.renderGpuMs.toFixed(2)} ms`);
  } else if (args.scenariusz === 'paliwo') {
    // Płyn z rozbitych zbiorników (paliwo.js). Środki zbiorników z GPU (statPaliwa), kamera jedzie za nimi, kąty i odległości stałe.
    const P = 'window.__wok.pokaz';
    if (!await ev(`!!${P}.paliwo`)) console.log('strona bez paliwa (?paliwo=0): kadry do A/B, bez stanu płynu');
    const stanP = async () => (await ev(`${P}.statPaliwa()`)) ?? null;
    // Środki zbiorników na starcie z wypieku (scena bazy się zmienia: od 2026-11-12 miasto przesunęło je o +640 w x), narzędzia celują względem nich.
    const zb0 = await ev(`(() => { const w = window.__wok.pokaz.solver.wypiek, o = {}; for (const c of window.__wok.pokaz.stan.miasto.budynki) { if (!/^P-[0-9]$/.test(c.nazwa)) continue; let x = 0, y = 0, z = 0; for (let i = c.start; i < c.start + c.n; i++) { x += w.pos[3 * i]; y += w.pos[3 * i + 1]; z += w.pos[3 * i + 2]; } o[c.nazwa] = [x / c.n, y / c.n, z / c.n]; } return o; })()`);
    console.log('zbiorniki (środki z wypieku):', JSON.stringify(Object.fromEntries(Object.entries(zb0).map(([k, v]) => [k, v.map(Math.round)]))));
    // Kamera ze środka żywych węzłów części (odczyt solvera), nie z próbek płynu: ten sam kadr ze stroną bez płynu (?paliwo=0), więc A/B porównuje te same chwile.
    const srodekSolvera = (nazwa) => ev(`(async () => { const b = window.__wok.pokaz.stan.miasto.budynki.find((c) => c.nazwa === ${JSON.stringify(nazwa)}); const r = await window.__wok.odczyt(); let sx = 0, sy = 0, sz = 0, n = 0; for (let i = b.start; i < b.start + b.n; i++) { if (!r.aktywny[i]) continue; sx += r.poz[3 * i]; sy += r.poz[3 * i + 1]; sz += r.poz[3 * i + 2]; n++; } return n ? [sx / n, sy / n, sz / n] : null; })()`);
    const KAM = {
      ukos: (c) => ({ az: 215, el: 18, cel: [c[0] + 150, c[1], c[2] - 250], odl: 4300 }),
      gora: (c) => ({ az: 0, el: 88, cel: [c[0], c[1], c[2]], odl: 7000 }),
      bok: (c) => ({ az: 90, el: 6, cel: [c[0] + 400, c[1], c[2] - 900], odl: 7200 }),
      blisko: (c) => ({ az: 160, el: 12, cel: [c[0] + 450, c[1], c[2] - 300], odl: 2600 }),
      wyrwa: (c) => ({ az: 125, el: 10, cel: [c[0] + 500, c[1], c[2] - 200], odl: 3600 }),
    };
    const kadrP = async (nazwa, t, ktory, kamery) => {
      const st = await stanP();
      const c = (await srodekSolvera(ktory)) ?? zb0[ktory];
      for (const kam of kamery) {
        await ev(`${P}.kamera(${JSON.stringify(KAM[kam](c))}); true`);
        await ev(`${P}.przerysuj()`);
        const plik = `${nazwa}_t${t.toFixed(1)}_${ktory}_${kam}.png`;
        await screenshotPng(cdp, join(wyDir, plik));
        raport.kadry.push(plik);
      }
      (raport.paliwo ??= []).push({ nazwa, t, ktory, ...st });
      if (st) console.log(`${nazwa} t = ${t}: porcje żywe ${st.zywe} (rozbryzg ${st.rozbryzg}), v śr. ${st.vSr}, z ${st.zMin}…${st.zMax}, kłęby ${st.kleby}; wydano ${st.zb.map((z) => `${z.nazwa} ${z.wydano}/${z.budzet}`).join(', ')}; ${ktory}: c ${c.map(Math.round).join(', ')}, v płynu ${st.zb.find((z) => z.nazwa === ktory)?.vPlynu?.slice(0, 3).join(', ')}`);
      zapisz();
    };
    await ev(`${P}.doChwili(1)`);
    await kadrP('p0-przed', 1, 'P-2', ['ukos', 'gora']);
    // Wyrwa z boku P-2 na wysokości −350 (około 480 j. pod lustrem): strumień pod ciśnieniem słupa płynu, łukiem w dół.
    await ev(`${N}.uzyj('krater', { o: [${zb0['P-2'][0] + 1740}, ${zb0['P-2'][1]}, -350], dir: [-1, 0, 0] })`);
    // Ciężkie działo w środek P-1: pocisk w płaszczyźnie gry przechodzi przez wnętrze, krater w dnie.
    await ev(`${N}.uzyj('ciezkie', { x: ${zb0['P-1'][0]}, y: ${zb0['P-1'][1]} })`);
    for (const t of String(args.paliwoT || '2,3.5,6').split(',').map(Number)) {
      await ev(`${P}.doChwili(${t})`);
      await kadrP('p1-wyciek', t, 'P-2', ['ukos', 'gora', 'blisko']);
      await kadrP('p1-dno', t, 'P-1', ['ukos', 'bok']);
    }
    // Upadek (HP 0): zbiorniki puszczają około 8 s po U i spadają. Krater w P-3 w locie: płyn ma lecieć ze zbiornikiem (bezwładność), nie zostawać w miejscu.
    const tU = Number(args.paliwoU || 7);
    await ev(`${P}.doChwili(${tU})`);
    await ev(`${N}.uzyj('upadek')`);
    const tLot = tU + Number(args.paliwoLot || 12);
    await ev(`${P}.doChwili(${tLot})`);
    const c3 = (await srodekSolvera('P-3')) ?? zb0['P-3'];
    await ev(`${N}.uzyj('krater', { o: [${c3[0] + 1500}, ${c3[1]}, ${c3[2] - 200}], dir: [-1, 0, 0] })`);
    // Koszt GPU tam, gdzie płynu najwięcej (w locie po kraterze i tuż po uderzeniu), bez cofania czasu: doChwili wstecz resetuje scenę bez kraterów i mierzyłby pustą.
    // Kernele płynu (mediana 7 list; dodatkowe przebiegi kerneli lekko zaburzają płyn po pomiarze) i rysunek obrazu z kroplami i parą kontra bez (mediana 9 klatek).
    const KOSZT = `(async () => {
      const P = window.__wok.pokaz, pl = P.paliwo, R = window.__HARNESS_RENDERER__, b = R.backend, o = window.__wok.obraz, cam = window.__wok.camera;
      if (!pl) return null;
      const med = (l) => { l.sort((x, y) => x - y); return l[l.length >> 1]; };
      const k = [];
      for (let i = 0; i < 7; i++) k.push(await window.__wok.zmierzListe([pl.kernele.kZbiornik, pl.kernele.kKrawedz, pl.kernele.kKrople]));
      P.stan.rysowac = false;
      // AGENT: pętla dema w każdej klatce ustawia widoczność siatek płynu (paliwo.klatka), więc pomiar „bez” przestawia ją tuż przed rysunkiem, po rAF.
      const rys = async (wid) => { const l = []; for (let i = 0; i < 9; i++) { await new Promise((ok) => requestAnimationFrame(ok)); for (const m of pl.siatki()) m.visible = wid; b.trackTimestamp = true; o.rysuj(R, cam, 0); l.push(await R.resolveTimestampsAsync('render')); b.trackTimestamp = false; b.timestampQueryPool?.render?.timestamps?.clear?.(); } return med(l); };
      const z = await rys(true);
      const bez = await rys(false);
      for (const m of pl.siatki()) m.visible = true;
      P.stan.rysowac = true;
      return { kerneleMs: med(k), rysunekMs: z, rysunekBezPlynuMs: bez };
    })()`;
    const mierz = async (etykieta, t) => {
      const kz = await ev(KOSZT);
      if (!kz) return;
      raport[`koszt_${etykieta}`] = { t, ...kz };
      console.log(`koszt (${etykieta}, t = ${t}): kernele płynu ${kz.kerneleMs.toFixed(3)} ms, rysunek ${kz.rysunekMs.toFixed(2)} ms, bez kropel i pary ${kz.rysunekBezPlynuMs.toFixed(2)} ms`);
    };
    for (const dt of [0.5, 2, 4]) {
      await ev(`${P}.doChwili(${tLot + dt})`);
      await kadrP('p2-lot', tLot + dt, 'P-3', ['bok', 'wyrwa']);
    }
    await ev(`${P}.kamera(${JSON.stringify(KAM.bok((await srodekSolvera('P-3')) ?? zb0['P-3']))}); true`);
    await mierz('lot', tLot + 4);
    // Uderzenie o skałę: chwila z prędkości środka P-3 (odczyt solvera co 0,5 s, ta sama we wszystkich wariantach), kadry tuż po niej.
    let tImp = null, cPop = await srodekSolvera('P-3');
    for (let t = tLot + 4.5; t <= 48 && tImp === null; t += 0.5) {
      await ev(`${P}.doChwili(${t})`);
      const cT = await srodekSolvera('P-3');
      if (cPop && cT && (cPop[2] - cT[2]) / 0.5 < 600) tImp = t;
      cPop = cT;
    }
    raport.uderzenieP3 = tImp;
    console.log(`P-3 na skale około t = ${tImp}`);
    if (tImp !== null) {
      for (const dt of String(args.paliwoSkala ?? '0.2,0.6,1.3').split(',').filter(Boolean).map(Number)) {
        await ev(`${P}.doChwili(${tImp + dt})`);
        await kadrP('p3-skala', +(tImp + dt).toFixed(1), 'P-3', ['bok', 'blisko']);
      }
      await mierz('skala', +(tImp + 1.3).toFixed(1));
    }
    zapisz();
  } else if (args.scenariusz === 'planeta') {
    // Upadek jak przy HP 0 na planetoidę pod bazą (planetaDema.js, prośba użytkownika 2026-11-09: „planetę pod bazą jak w grze”). Kadry z boku z planetą i z góry, kratery na skale.
    const PLAN = 'window.__wok.pokaz.planeta';
    if (!await ev(`!!${PLAN}`)) throw new Error('strona bez planety (?planeta=1)');
    const kadrP = async (nazwa, t) => {
      for (const kam of ['bPlaneta', 'bGra']) {
        await ev(`window.__wok.pokaz.kameraMiasta('${kam}'); true`);
        await ev('window.__wok.pokaz.przerysuj()');
        const plik = `${nazwa}_t${t.toFixed(1)}_${kam}.png`;
        await screenshotPng(cdp, join(wyDir, plik));
        raport.kadry.push(plik);
      }
      const p = await ev(`${PLAN}.stan()`);
      (raport.planeta ??= []).push({ t, ...p });
      console.log(`${nazwa} t = ${t}: kraterów na skale ${p.kraterow}, stempli ${p.uderzen}, R ${p.R}, mapa kształtu ${p.ksztalt}`);
    };
    await ev('window.__wok.pokaz.doChwili(1)');
    await kadrP('p0', 1);
    await ev(`${N}.uzyj('upadek')`);
    for (const t of String(args.planetaT || '6,12,18,24,32').split(',').map(Number)) {
      await ev(`window.__wok.pokaz.doChwili(${t})`);
      await kadrP('p', t);
    }
  } else if (args.scenariusz === 'miasto') {
    // Wieżowiec miasta habitatu (zgłoszenie użytkownika 2026-11-12: wieżowce na środku walą się bardzo powoli albo wcale, nie lecą na boki).
    // --cel B-nn (domyślnie B-16, pierścień zewnętrzny od −y), --narz atlas|taran|dzialo|ciezkie (atlas: pełny ciąg od −y ku +y przez cel).
    // Pomiar części: góra (węzły z wypieku nad płaszczyzną gry) i dach (górne 15 % wysokości): przesunięcie średnie w bok i w dół, ile węzłów góry
    // spadło ponad 300 j., zerwane wiązania, żywe węzły. Kadry z boku (−x, upadek ku +y w poprzek kadru) i z góry.
    const cel = String(args.cel || 'B-16');
    const narz = String(args.narz || 'atlas');
    const A = 'window.__wok.pokaz.atlas';
    const CZ = `window.__wok.pokaz.stan.miasto.budynki.find((b) => b.nazwa === ${JSON.stringify(cel)})`;
    const info = await ev(`(() => { const w = window.__wok.pokaz.solver.wypiek, cz = ${CZ}; let x = 0, y = 0, z0 = 1e9, z1 = -1e9, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = cz.start; i < cz.start + cz.n; i++) { const px = w.pos[3 * i], py = w.pos[3 * i + 1]; x += px; y += py; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); z0 = Math.min(z0, w.pos[3 * i + 2]); z1 = Math.max(z1, w.pos[3 * i + 2]); } return { x: x / cz.n, y: y / cz.n, z0, z1, x0, x1, y0, y1, n: cz.n }; })()`);
    raport.cel = { cel, narz, ...info };
    console.log(`cel ${cel}: środek ${info.x.toFixed(0)}, ${info.y.toFixed(0)}, z ${info.z0.toFixed(0)}…${info.z1.toFixed(0)}, węzłów ${info.n}, narzędzie ${narz}`);
    const POMIAR = `(async () => {
      const s = window.__wok.pokaz.solver, w = s.wypiek, r = await window.__wok.odczyt(), cz = ${CZ};
      const zDach = ${info.z1} - 0.15 * (${info.z1} - ${info.z0});
      const g = { n: 0, x: 0, y: 0, z: 0, s: 0 }, d = { n: 0, x: 0, y: 0, z: 0 };
      let zyw = 0, zerw = 0, wiaz = 0, zDachTeraz = -1e9;
      for (let i = cz.start; i < cz.start + cz.n; i++) {
        const m0 = w.maska[i], m = r.maskaW[i];
        for (let k = 0; k < 18; k++) if ((m0 >>> k) & 1) { wiaz++; if (!((m >>> k) & 1)) zerw++; }
        if (!r.aktywny[i]) continue;
        zyw++;
        const z0 = w.pos[3 * i + 2];
        if (z0 <= 150) continue;
        const ex = r.poz[3 * i] - w.pos[3 * i], ey = r.poz[3 * i + 1] - w.pos[3 * i + 1], ez = r.poz[3 * i + 2] - z0;
        g.n++; g.x += ex; g.y += ey; g.z += ez; if (ez < -300) g.s++;
        if (z0 >= zDach) { d.n++; d.x += ex; d.y += ey; d.z += ez; if (r.poz[3 * i + 2] > zDachTeraz) zDachTeraz = r.poz[3 * i + 2]; }
      }
      const sr = (o) => (o.n ? { dx: Math.round(o.x / o.n), dy: Math.round(o.y / o.n), dol: Math.round(-o.z / o.n) } : {});
      return { zywych: zyw, wiazan: wiaz / 2, zerwanych: zerw / 2, gora: { n: g.n, ...sr(g), spadlo300: g.s }, dach: { n: d.n, ...sr(d) }, zDachTeraz: Math.round(zDachTeraz) };
    })()`;
    const zSr = 0.5 * (info.z0 + info.z1);
    const KAM = { bok: { az: -90, el: 12, cel: [info.x, info.y + 300, zSr], odl: 4600 }, gora: { az: 0, el: 88, cel: [info.x, info.y + 400, 0], odl: 6500 } };
    const kadrM = async (nazwa, t) => {
      for (const [kam, k] of Object.entries(KAM)) {
        await ev(`window.__wok.pokaz.kamera(${JSON.stringify(k)}); true`);
        await ev('window.__wok.pokaz.przerysuj()');
        const plik = `${nazwa}_t${t.toFixed(1)}_${kam}.png`;
        await screenshotPng(cdp, join(wyDir, plik));
        raport.kadry.push(plik);
      }
      const p = await ev(POMIAR);
      const a = narz === 'atlas' ? await ev(`${A}.stan()`) : null;
      (raport.miasto ??= []).push({ t, ...p, atlas: a });
      console.log(`${nazwa} t = ${t}: góra (${p.gora.n}) w bok ${p.gora.dx}, ${p.gora.dy}, w dół ${p.gora.dol}, spadło > 300: ${p.gora.spadlo300}; dach w bok ${p.dach.dx}, ${p.dach.dy}, w dół ${p.dach.dol} (z ${p.zDachTeraz}); zerwanych ${p.zerwanych}/${p.wiazan}, żywych ${p.zywych}${a ? `; Atlas y ${a.y}, v ${a.v}, styki ${a.styki}` : ''}`);
    };
    await ev('window.__wok.pokaz.doChwili(0.5)');
    await kadrM('m0', 0.5);
    await ev(`window.__wok.pokaz.kamera(${JSON.stringify(KAM.gora)}); true`); // ekran w górę = +y: taran i pociski lecą od −y
    if (narz === 'atlas') {
      if (!await ev(`!!${A}`)) throw new Error('strona bez Atlasa (?atlas=1)');
      await ev(`${A}.ustaw({ x: ${info.x}, y: ${info.y - 2600}, kurs: Math.PI / 2, v: 1500 }); ${A}.sterowanie({ w: true, dop: true }); true`);
    } else if (narz === 'taran') {
      await ev(`${N}.uzyj('taran', { x: ${info.x}, y: ${info.y} })`);
    } else if (narz === 'klin') {
      // Klin narzędziem Krater z boku (od −y, jak użytkownik podcina wieżowiec): dwa rzędy kraterów nisko, przez całą szerokość ściany.
      await ev(`${N}.stan.rKratera = ${Number(args.rKlina || 110)}; true`);
      const H = info.z1 - info.z0, sz = info.x1 - info.x0;
      for (const fz of [0.12, 0.2]) for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        await ev(`${N}.uzyj('krater', { o: [${info.x0 + fx * sz}, ${info.y0 - 3000}, ${info.z0 + fz * H}], dir: [0, 1, 0] }); true`);
        await ev(`window.__wok.pokaz.doChwili(window.__wok.pokaz.stan.krok / 60 + 2 / 60)`);
      }
    } else {
      for (const ox of [-120, -60, 0, 60, 120]) await ev(`${N}.uzyj(${JSON.stringify(narz === 'ciezkie' ? 'ciezkie' : 'dzialo')}, { x: ${info.x + ox}, y: ${info.y} })`);
    }
    for (const t of String(args.miastoT || '1.2,1.6,2,3,4,6,9,12').split(',').map(Number)) {
      await ev(`window.__wok.pokaz.doChwili(${t})`);
      await kadrM('m', t);
    }
  } else {
  await ev('window.__wok.pokaz.doChwili(1)');
  await kadr('01-przed', 1);
  // Działo: seria w W-1 i habitat, jak gracz w misji 1.
  for (const [x, y] of [[-2777, 0], [-2700, 120], [-2850, -100], [-2600, -60], [-150, 200], [120, -180], [0, 350]]) await ev(`${N}.uzyj('dzialo', { x: ${x}, y: ${y} })`);
  await ev('window.__wok.pokaz.doChwili(3)');
  await kadr('02-dzialo', 3);
  for (const [x, y] of [[2663, 0], [2560, 120], [2760, -110]]) await ev(`${N}.uzyj('ciezkie', { x: ${x}, y: ${y} })`);
  await ev('window.__wok.pokaz.doChwili(5)');
  await kadr('03-ciezkie', 5);
  await ev(`window.__wok.pokaz.kamera(${JSON.stringify(Z_GORY)}); true`);
  await ev(`${N}.uzyj('taran', { x: 0, y: 0 })`);
  await ev('window.__wok.pokaz.doChwili(6)');
  await kadr('04-taran', 6);
  await ev('window.__wok.pokaz.doChwili(9)');
  await kadr('05-po-taranie', 9);
  await ev(`${N}.uzyj('upadek')`);
  await ev('window.__wok.pokaz.doChwili(14)');
  await kadr('06-upadek', 14);
  await ev('window.__wok.pokaz.doChwili(22)');
  await kadr('07-ruiny', 22);
  }
  const nowe = await ev(`window.__harness.pipes.list.slice(${pipeStart}).map((p) => ({ nazwa: p.nazwa, sync: !!p.sync }))`);
  raport.pipeline = { poRozgrzewce: nowe.length, synchroniczne: nowe.filter((p) => p.sync).length, nazwy: nowe.filter((p) => p.sync).map((p) => p.nazwa).slice(0, 20) };
  console.log(`pipeline'y po rozgrzewce: ${nowe.length}, synchroniczne ${raport.pipeline.synchroniczne}`);
  if (raport.pipeline.synchroniczne) kod = 1;
} catch (e) {
  raport.bledy.push(String(e?.stack || e));
  console.error(e);
  if (!kod) kod = 1;
} finally {
  raport.logi = logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 40);
  if (raport.logi.length) { console.log('błędy konsoli:', raport.logi.slice(0, 5)); if (!kod) kod = 1; }
  zapisz();
  await chrome.close().catch(() => {});
  await server.close().catch(() => {});
}
console.log(`raport: ${join(wyDir, 'raport.json')}`);
process.exit(kod);
