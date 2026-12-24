// Dok okrętu w PRAWDZIWEJ grze: wlot, uchwyty, naprawa, wymiana broni, paliwo, odlot i zapis po F5. Klawisze i kliki panelu idą tak, jak u gracza.
//   node scripts/webgpu/dok-gra.mjs [--okret atlas|supercapital-tn|supercapital-mars|jacht-tn] [--rozm 1920x1080] [--out .tmp/dok21/gra-<okret>]
//     [--sceny start,wlot,uchwyty,naprawa,paliwo,bron,odlot,zapis]   [--dok 0|1] D01 albo D02   [--query …]
// Zrzut każdej fazy w kadrze gracza i z kilku miejsc wolnej kamery. Raport: czasy faz wobec zapowiedzi, czasy klatek przed dokiem i w pracy, skoki kamery,
// pipeline'y. Kod wyjścia 1: błąd strony albo konsoli, pipeline zbudowany w klatce, okręt niesprawny po naprawie, zapis zgubiony po F5.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
import { czekajNaMiejsceChrome } from '../../dema/rdzen-cdp.js';

const args = parseArgs(), okret = args.okret || 'atlas', D = Number(args.dok || 0), out = join(repo, args.out || `.tmp/dok21/gra-${okret}`), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number);
const SCENY = String(args.sceny || 'start,wlot,uchwyty,cien,naprawa,paliwo,bron,odlot,zapis').split(',');
mkdirSync(out, { recursive: true });
// jedna gra testowa naraz na całym komputerze (prośba użytkownika 2026-12-24); serwer wstaje dopiero z miejscem w kolejce, więc czekanie nic nie kosztuje
process.env.HULLFALL_CHROME_MAX ??= '1'; await czekajNaMiejsceChrome('dok-gra: miejsce przed serwerem');
const { server, base } = await startVite(5860 + Math.floor(Math.random() * 40));
const chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome);
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));
const raport = { okret, rozm: [W, H], fazy: {}, klatki: {}, uwagi: [] }; let kod = 0, nr = 0;
const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };
const klawisz = (code) => js(`for (const t of ['keydown', 'keyup']) { window.dispatchEvent(new KeyboardEvent(t, { code: '${code}', bubbles: true })); await h.runFrames(2); } return 1`);
const guzik = (tekst) => js(`const b = [...document.querySelectorAll('#dok-okretu button, #dok-okretu tr[data-bron]')].find((q) => q.textContent.includes(${JSON.stringify(tekst)})); if (!b) return false; b.click(); await h.runFrames(12); return !b.disabled`);
const stan = () => js(`const s = h.dok.stan(), o = h.dok.obraz(); return { faza: s?.faza ?? null, uchwyt: s?.uchwyt, naprawa: s?.naprawa, paliwo: s?.paliwo, wymiana: s?.wymiana && { zostalo: s.wymiana.zostalo, czas: s.wymiana.czas, g: s.wymiana.gniazda.map((q) => q.slice(0, 3)) }, obraz: o, panel: document.querySelector('#dok-okretu header')?.innerText ?? null, zas: h.wnetrze.fiz.gracz?.shipPower?.state }`);
async function zrzut(nazwa, pauza = false) {
  await js('h.ustaw({ pauza: true }); await h.runFrames(2); return 1'); const plik = join(out, `${String(nr++).padStart(2, '0')}-${nazwa}.png`); await screenshotPng(cdp, plik); const s = await stan(); if (!pauza) await js('h.ustaw({ pauza: false }); return 1');
  console.log(nazwa.padEnd(22), JSON.stringify({ faza: s.faza, uchwyt: s.uchwyt, obraz: s.obraz, panel: s.panel })); return s;
}
/** Wolna kamera z okiem i celem w osiach doku względem środka postoju: [w bok, wzdłuż ku kosmosowi, w górę] w metrach. */
const widok = (oko, cel) => js(`const m = h.dok.miejsca()[${D}], G = h.wnetrze, r = G.okr3d.obrazGracza().rama.pos, c = Math.cos(m.kat), s = Math.sin(m.kat), P = ([x, y, z]) => [m.x + c * (6000 + y) + s * x, m.y + s * (6000 + y) - c * x, z], O = P(${JSON.stringify(oko)}), C = P(${JSON.stringify(cel)}), d = Math.hypot(O[0] - C[0], O[1] - C[1], O[2] - C[2]);
  h.kamera({ tryb: 'wolna' }); h.kamera({ az: Math.atan2(C[1] - O[1], C[0] - O[0]) * 180 / Math.PI - 90, kat: Math.acos((O[2] - C[2]) / d) * 180 / Math.PI, zoom: innerHeight / (2 * d * Math.tan(25 * Math.PI / 180)), przes: [C[0] - G.u.X - r[0], C[1] - G.u.Y - r[1], C[2] - r[2]] }); await h.runFrames(6); return 1`);
const kadry = async (nazwa, L) => { const z = await js('h.ustaw({ pauza: true }); return h.wnetrze.kam.zoomCel'); for (const [n, ...w] of L) { await widok(...w); await zrzut(`${nazwa}-${n}`, true); } await js(`h.kamera({ tryb: 'zablokowana', zoom: ${z} }); await h.runFrames(3); h.ustaw({ pauza: false }); return 1`); };
const czekajNa = async (warunek, limit, co) => { const w = await js(`const t0 = performance.now(); while (performance.now() - t0 < ${limit * 1000}) { await h.runFrames(1); const s = h.dok.stan(); if (${warunek}) return { ok: true, t: (performance.now() - t0) / 1000 }; } return { ok: false }`, (limit + 30) * 1000); if (!w.ok) zle(`${co}: nie doczekał po ${limit} s ${JSON.stringify(await stan()).slice(0, 300)}`); return w; };
const med = (a, q = .5) => { const b = [...a].sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * q))].toFixed(2) : null; };
/** Ten sam kadr ze sprzętem doku i bez niego, na zmianę: ile kosztuje sam obraz doku. */
async function abSprzetu(nazwa) {
  const w = await js(`const C = h.wnetrze.Core3D, O = h.dok.wnetrze(), W = { ze: { a: [], g: [] }, bez: { a: [], g: [] } }; for (let r = 0; r < 6; r++) { O.wl = r % 2 === 0; await h.runFrames(20); const L = O.wl ? W.ze : W.bez, t0 = performance.now(); while (performance.now() - t0 < 900) { const q = performance.now(); await h.runFrames(1); L.a.push(performance.now() - q); L.g.push((C.gpuFrameMs || 0) + (C.gpuComputeMs || 0)); } } O.wl = true; return W`);
  const q = raport.ab ??= {}; q[nazwa] = Object.fromEntries(['ze', 'bez'].map((k) => [k, { ms: med(w[k].a), ms95: med(w[k].a, .95), gpu: med(w[k].g), gpu95: med(w[k].g, .95) }])); console.log('A/B ' + nazwa, JSON.stringify(q[nazwa]));
}
/** Czas klatki po stronie strony i karty przez `s` sekund. */
async function pomiar(nazwa, s = 3) {
  const w = await js(`const C = h.wnetrze.Core3D, a = [], g = [], t0 = performance.now(); while (performance.now() - t0 < ${s * 1000}) { const q = performance.now(); await h.runFrames(1); a.push(performance.now() - q); g.push((C.gpuFrameMs || 0) + (C.gpuComputeMs || 0)); } return { a, g, cpu: h.stats().klatkaMs ?? null }`);
  raport.klatki[nazwa] = { ile: w.a.length, ms: med(w.a), ms95: med(w.a, .95), gpu: med(w.g), gpu95: med(w.g, .95) }; console.log('klatki ' + nazwa, JSON.stringify(raport.klatki[nazwa]));
}
async function otworz(q) {
  const t0 = Date.now(); await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy&okretGracza=${okret}${q}${args.query ? '&' + args.query : ''}` }); await sleep(1500);
  for (;;) { const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null); if (s?.error) throw new Error('strona: ' + s.error); if (s?.ready) break; if (Date.now() - t0 > 420000) throw new Error('strona nie wstała'); await sleep(500); }
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s`); await js('await h.runFrames(60); return 1');
}
const innerWidth_ = W, male = okret === 'jacht-tn', Z = male ? 2.1 : 1;
try {
  await otworz('&probaDoku=uszkodzony'); const o = await stan(); console.log(JSON.stringify(o)); if (!o.obraz?.gotowy) { await js('for (let i = 0; i < 600 && !h.dok.obraz()?.gotowy; i++) await h.runFrames(1); return 1'); }
  if (D) { await js(`await h.dok.ustaw(${D}, 12500); await h.runFrames(30); return 1`); }
  if (SCENY.includes('start')) { await zrzut('przed-brama'); await pomiar('przed dokiem'); await kadry('pusty-dok', [['z-gory', [500, 2300, 1500], [0, 0, 0]], ['sprzet', [120, 700, 260], [-1000, 60, 40]]]); }
  await klawisz('KeyI'); await js('await h.runFrames(4); return 1'); if ((await stan()).faza !== 'naprowadza') zle('prośba o dok nie przeszła');
  const tW = Date.now(); if (SCENY.includes('wlot')) { await sleep(5500); await zrzut('wlot'); }
  await czekajNa("s?.faza === 'osiada'", 70, 'naprowadzenie'); raport.fazy.wlot = (Date.now() - tW) / 1000;
  if (SCENY.includes('uchwyty')) { await czekajNa('s.uchwyt > .45', 10, 'uchwyty'); await zrzut('uchwyty-w-ruchu'); }
  await czekajNa("s?.faza === 'stoi'", 20, 'postój'); await sleep(2500); const s0 = await zrzut('w-doku'); raport.zapowiedz = s0.naprawa; if (s0.zas !== 0) zle('okręt w doku nie jest wyłączony');
  if (SCENY.includes('uchwyty')) await kadry('uchwyty', [['z-gory', [700 / Z, 1500 / Z, 1250 / Z], [0, 0, 0]], ['burta', [980, 850 / Z, 330], [male ? 90 : 300, 60, 0]], ['szczeki', male ? [330, 330, 110] : [620, 760, 170], male ? [95, 130, 0] : [290, 500, -20]]]);
  // cień ramion i uchwytów na kadłubie: ten sam kadr z rzucaniem cienia i bez
  if (SCENY.includes('cien')) { await js('h.ustaw({ pauza: true }); return 1'); await widok([520 / Z, 950 / Z, 640 / Z], [0, -80, 20]); const c = async (wl) => { await js(`h.dok.wnetrze().grupa.traverse((m) => { if (m.isMesh && /sprz|DokOkretu/.test(m.name) && !/luki/.test(m.name)) m.castShadow = ${wl}; }); await h.runFrames(4); return 1`); await zrzut(wl ? 'cien-jest' : 'cien-brak', true); }; await c(false); await c(true); await js("h.kamera({ tryb: 'zablokowana' }); h.ustaw({ pauza: false }); return 1"); }
  await abSprzetu('w doku');
  if (SCENY.includes('naprawa')) {
    if (!(await guzik('Napraw wszystko'))) zle('nie ma przycisku naprawy'); const tN = Date.now(), zap = s0.naprawa.wszystko.czas; await czekajNa('s.naprawa.trwa', 5, 'naprawa rusza');
    for (const [n, u] of [['poczatek', .12], ['polowa', .45], ['koniec', .82]]) {
      await czekajNa(`!s.naprawa.trwa || s.naprawa.postep > ${u}`, 120, 'naprawa ' + n); await zrzut('naprawa-' + n); if (n === 'polowa') { await kadry('naprawa', [['poklad', [520 / Z, 950 / Z, 640 / Z], [0, -80, 20]], ['ramie', male ? [360, 260, 230] : [700, 380, 330], male ? [40, 0, 20] : [170, -20, 40]], ['drony', [-260, 620, 520], [-760, 120, 260]]]); await pomiar('naprawa', 4); }
    }
    await czekajNa('!s.naprawa.trwa', 160, 'koniec naprawy'); raport.fazy.naprawa = { zapowiedz: zap, trwala: (Date.now() - tN) / 1000 }; await sleep(3000); const s = await zrzut('naprawiony'); if (s.naprawa.zostalo.plyty || s.naprawa.zostalo.belki || s.naprawa.zostalo.wieze) zle('po naprawie zostały braki ' + JSON.stringify(s.naprawa.zostalo)); await kadry('naprawiony', [['z-gory', [700 / Z, 1500 / Z, 1250 / Z], [0, 0, 0]]]);
  }
  if (SCENY.includes('paliwo')) { await guzik('Paliwo'); if (!(await guzik('Do pełna'))) zle('nie ma tankowania'); await czekajNa('s.paliwo.podpiete >= 1', 15, 'przewody'); await sleep(2500); await zrzut('tankowanie'); await kadry('paliwo', [['przewod', [900, male ? 720 : 640, 250], [male ? 260 : 500, male ? 330 : 230, -10]]]); }
  if (SCENY.includes('bron')) {
    await guzik('Uzbrojenie'); await sleep(400); await zrzut('panel-uzbrojenie');
    // klik myszą w pierścień na gnieździe wybiera to jedno gniazdo, drugi klik wraca do całej grupy
    const gn = (await js('return h.dok.gniazda()')).find((g) => g.x > 420 && g.x < innerWidth_ - 460 && g.y > 90 && g.y < 760);
    if (gn) { const mysz = async () => { for (const type of ['mousePressed', 'mouseReleased']) await cdp.send('Input.dispatchMouseEvent', { type, x: gn.x, y: gn.y, button: 'left', clickCount: 1 }); await js('await h.runFrames(10); return 1'); }; await mysz(); if ((await js('return h.dok.wybor.gniazdo?.i ?? null')) !== gn.i) zle('klik w gniazdo go nie wybrał'); else await zrzut('gniazdo-wybrane'); await mysz(); } const w = await js(`const G = h.dok.dane().uzbrojenie.grupy, g = G.find((q) => q.bronie.length > 1 && q.zniszczone < q.ile); if (!g) return null; h.dok.akcja('grupa', g.id); h.dok.akcja('bron', g.bronie.find((b) => b.id !== g.bron).id); await h.runFrames(14); return { grupa: g.nazwa, ile: g.ile, nowa: h.dok.wybor.bron }`); console.log('wymiana', JSON.stringify(w));
    if (w) {
      await zrzut('panel-wybor'); const P = await js('return h.wnetrze.fiz.gracz.walka.def.map((d) => d.bron)'); if (!(await guzik('Zamień'))) zle('nie ma przycisku zamiany'); const tB = Date.now(); await czekajNa('s.wymiana', 5, 'wymiana rusza'); await czekajNa('s.wymiana?.barka.jest > .75', 12, 'barka'); await zrzut('barka-przyplywa');
      for (const [n, e, u] of [['zdejmuje', 1, .7], ['na-barke', 2, .6], ['nowa', 3, .55], ['osadza', 4, .5]]) { await czekajNa(`!s.wymiana || s.wymiana.gniazda.some((q) => q[1] === ${e} && q[2] > ${u})`, 40, 'wymiana ' + n); await zrzut('bron-' + n); if (e === 2) await kadry('bron', [['barka', [900, 800, 560], [male ? 220 : 380, 0, 110]], ['bliska', [760, 420, 360], [male ? 240 : 470, 60, 170]]]); }
      await pomiar('wymiana broni', 3); await czekajNa('!s.wymiana', 260, 'koniec wymiany'); raport.fazy.bron = { ...w, trwala: (Date.now() - tB) / 1000 }; await sleep(1500); await zrzut('nowa-bron'); const N = await js('return h.wnetrze.fiz.gracz.walka.def.map((d) => d.bron)'); const zm = N.filter((b, i) => b !== P[i]).length; if (!zm) zle('broń się nie zmieniła'); raport.fazy.bron.zmienionych = zm;
    }
  }
  if (SCENY.includes('odlot')) { await czekajNa('!s.paliwo?.trwa && !(s.paliwo?.podpiete > 0)', 80, 'pełny zbiornik'); await klawisz('KeyI'); await czekajNa("s?.faza === 'odpina'", 6, 'odlot'); await sleep(4200); await zrzut('uchwyty-puszczaja'); await czekajNa('!s?.faza', 20, 'oddanie sterów'); await js("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); await h.runFrames(300); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); return 1"); const s = await zrzut('odlatuje'); if (s.zas !== 2) zle(`po odlocie okręt nie pracuje (${s.zas})`); }
  const k = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }'); raport.koniec = k; if (k.sync) zle(`pipeline'y w biegu: ${k.sync} ${JSON.stringify(k.nazwy).slice(0, 500)}`); for (const b of k.bledy) zle('strona: ' + b.slice(0, 500));
  if (SCENY.includes('zapis') && raport.fazy.bron?.zmienionych) { const przed = await js('return h.dok.zapis()'); await otworz(''); const po = await js('return { zapis: h.dok.zapis(), bron: h.wnetrze.fiz.gracz.walka.def.map((d) => d.bron) }'); if (JSON.stringify(przed.bron) !== JSON.stringify(po.zapis.bron) || !Object.values(przed.bron).every((b) => po.bron.includes(b))) zle('po F5 okręt ma inną broń: ' + JSON.stringify({ przed, po }).slice(0, 300)); else console.log('zapis po F5: OK', Object.keys(przed.bron).length, 'gniazd'); await zrzut('po-odswiezeniu'); }
  for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 500));
} catch (e) { zle(String(e?.stack || e)); try { await screenshotPng(cdp, join(out, 'blad.png')); } catch { /* */ } }
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1)); console.log(JSON.stringify(raport.fazy), JSON.stringify(raport.klatki)); await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', out); process.exit(kod);
