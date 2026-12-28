// Ile czasu karty kosztują TRÓJKĄTY domów city buildera wobec pikseli i ile zdejmują grupy trójkątów. Jedna strona, stojący kadr, warianty na zmianę:
//   pełny / same wierzchołki (nożyczki 1 × 1 px) / bez domów / same wierzchołki bez domów / domy dalekie (`lod1`).
// node scripts/webgpu/miasto-grupy.mjs [--kadry ulica,dzielnica,miasto,panorama] [--rozm 2560x1440] [--rund 3] [--klatek 40] [--pora dzien] [--out .tmp/miasto-grupy]
// Miasto: `--miasto <plik>` z `scripts/miasto-probne.mjs`. Pomiar przy `obok` > 0 (inny Chrome na karcie) powtórz.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { KATALOG_KOLEJKI } from '../../dema/kolejka-chrome.js';
import { readPng } from './png.mjs';
import { attachLogs, evaluate, parseArgs, repo, screenshotPng, startChrome, startVite, waitFor } from './wspolne.mjs';

const args = parseArgs(), out = join(repo, args.out || '.tmp/miasto-grupy'), [W, H] = String(args.rozm || '2560x1440').split('x').map(Number);
const RUND = Number(args.rund || 3), KLATEK = Number(args.klatek || 40);
const WARIANTY = String(args.warianty || 'pelny,grupy,wierz,grupy wierz,bez,pelny cień,grupy cień');
mkdirSync(out, { recursive: true });

const KADRY = {
  ulica: { x: 1196, y: 340, d: 90, el: 6, kurs: 1.2 },
  blisko: { x: 1196, y: 420, d: 260, el: 22, kurs: 0.7 },
  dzielnica: { x: 1196, y: 420, d: 750, el: 30, kurs: 0.7 },
  miasto: { x: 1500, y: 700, d: 2400, el: 24, kurs: 0.7 },
  panorama: { x: 600, y: 300, d: 4600, el: 16, kurs: 0.9 }
};
/** Dwa zrzuty: piksele różne o więcej niż 8 i 32 / 255 [%] oraz największa różnica średniej barwy w kafelku 64 × 64 px [/ 255]: drobna zmiana krawędzi to nie to samo co dom w innym kolorze. */
function roznice(a, b) {
  const p = readPng(join(out, a)), q = readPng(join(out, b)), K = 64, kw = Math.ceil(p.width / K), S = new Float64Array(kw * Math.ceil(p.height / K) * 4); let n8 = 0, n32 = 0, suma = 0;
  for (let i = 0, y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++, i += 4) { const o = 4 * ((y / K | 0) * kw + (x / K | 0)); let m = 0; for (let k = 0; k < 3; k++) { const d = q.data[i + k] - p.data[i + k]; S[o + k] += d; m = Math.max(m, Math.abs(d)); suma += d; } S[o + 3]++; if (m > 8) n8++; if (m > 32) n32++; }
  let kaf = 0; for (let o = 0; o < S.length; o += 4) for (let k = 0; k < 3; k++) kaf = Math.max(kaf, Math.abs(S[o + k] / (S[o + 3] || 1))); const n = p.width * p.height;
  return { ponad8: +(100 * n8 / n).toFixed(2), ponad32: +(100 * n32 / n).toFixed(2), kafelek: +kaf.toFixed(1), srednia: +(suma / 3 / n).toFixed(2) };
}
const obok = () => { try { return Math.max(0, readdirSync(KATALOG_KOLEJKI).filter((n) => n.startsWith('trzyma-')).length - 1); } catch { return -1; } };

const raport = { rozm: [W, H], kadry: {} }, zapisz = () => writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
const { server, base } = await startVite(5900 + Math.floor(Math.random() * 40));
let chrome, logi;
try {
  chrome = await startChrome({ width: W, height: H, takt: true, extraArgs: ['--enable-webgpu-developer-features', '--disable-dawn-features=timestamp_quantization'] });
  const { cdp } = chrome; logi = await attachLogs(chrome);
  const js = (kod, limit = 90000) => evaluate(cdp, `(async()=>{const b=window.__budowa,w=b&&b.wnetrze;${kod}})()`, limit);
  await cdp.send('Page.navigate', { url: `${base}/dema/budowa-miasta.html?gpuCzas=1&panel=0&start=dawny&las=0${args.query ? '&' + args.query : ''}` });
  const t0 = Date.now();
  if (!await waitFor(cdp, 'window.__budowa?.ready || window.__budowa?.error', 240000)) throw new Error('strona nie wstała: ' + await js('return b?.postep'));
  console.log('strona gotowa', ((Date.now() - t0) / 1000).toFixed(1), 's', await js('return b.error'));
  // Miasto z pliku (`scripts/miasto-probne.mjs`), zawsze to samo.
  const tW = Date.now();
  raport.miasto = await js(`b.konto(1e12); b.czas({ predkosc: 0 }); b.czasReklam(100); const d = await (await fetch('/${args.miasto || '.tmp/miasto-grupy/ogromne.json'}')).json(); await b.wczytaj(d); b.czas({ predkosc: 0 }); await b.runFrames(5);
    return { budynki: b.miasto.stan.budynki.length, strefy: b.miasto.stan.strefy.length, drogi: b.miasto.stan.krawedzie.length };`, 420000);
  console.log('miasto', JSON.stringify(raport.miasto), ((Date.now() - tW) / 1000).toFixed(1), 's');
  // Sama głębia domów przed rysunkiem (bez barwy, odsunięta o włos): zostaje cieniowanie tylko tego, co widać.
  await js(`const T = await import('/node_modules/three/build/three.webgpu.js').catch(() => null), pary = window.__glebia = []; const mat = new Map();
    const Klasa = w.budynki.grupa.children.find((m) => m.isMesh).constructor, domy = []; for (const P of w.budynki.partie.values()) for (const pa of [P.pa, P.bliska?.pa, P.tuz?.pa]) if (pa?.mesh?.material?.name?.startsWith('budowle tn-1')) domy.push(pa.mesh);
    for (const m of domy) { if (!mat.has(m.material)) { const g = m.material.clone(); g.name = 'proba: sama glebia'; g.positionNode = m.material.positionNode; for (const k of ['colorNode','roughnessNode','metalnessNode','normalNode','emissiveNode','outputNode']) g[k] = null; g.colorWrite = false; g.polygonOffset = true; g.polygonOffsetFactor = 1; g.polygonOffsetUnits = 2; g.setupLightingModel = Object.getPrototypeOf(Object.getPrototypeOf(m.material)).setupLightingModel ?? g.setupLightingModel; g.lights = false; mat.set(m.material, g); }
      const s = new Klasa(m.geometry, mat.get(m.material)); s.frustumCulled = false; s.castShadow = false; s.receiveShadow = false; s.renderOrder = -1000; s.visible = false; s.name = 'glebia'; m.parent.add(s); pary.push([m, s]); } return pary.length;`);
  // „cień”: mapa cienia odświeżana co klatkę, jak przy ruchu kamery.
  await js(`let slonce = null; w.scena.traverse((o) => { if (o.isDirectionalLight && o.castShadow) slonce = o; }); const p = () => { if (window.__cien && slonce) slonce.shadow.needsUpdate = true; requestAnimationFrame(p); }; p(); return !!slonce;`);
  await js(`window.__war = async (v) => { window.__cien = v.includes('cień'); if (window.__maGrupy) await b.grupy(v.includes('grupy')); for (const [m, s] of window.__glebia) { s.geometry = m.geometry; s.visible = v.includes('glebia') && m.visible; } const g = w.budynki.grupa, sc = v.includes('wierz'); g.visible = !v.includes('bez'); b.wymusPoziom(v.includes('daleko') ? 'skorupa' : null); w.renderer.setScissorTest(sc); sc ? w.scenePass.setScissor(0, 0, 1, 1) : w.scenePass.setScissor(null); return true; };`);
  for (const nazwa of String(args.kadry || 'ulica,blisko,dzielnica,miasto,panorama').split(',')) {
    await js(`b.setView(${JSON.stringify({ kamera: 'swobodna', pora: args.pora || 'dzien', ...KADRY[nazwa] })}); await b.runFrames(30);`);
    // modele „tuż przy” wczytują się po jednym: czekaj, aż przestaną przychodzić
    await js(`let p=-1,n=0; for(let i=0;i<40&&n<3;i++){ await b.runFrames(6); await new Promise(o=>setTimeout(o,150)); const t=b.stats().budynki?.trojkaty; if(t===p)n++; else {n=0;p=t;} }`);
    await screenshotPng(cdp, join(out, `${nazwa}.png`));
    if (/grupy/.test(WARIANTY)) {
      const p = await js(`const t0 = performance.now(), r = await b.grupy('od-nowa'); window.__maGrupy = true; const ms = performance.now() - t0; await b.runFrames(20); return { ...r, ms: Math.round(ms), rysunek: await b.odczytGrup(), bledy: b.stats().bledy };`, 240000);
      console.log('  pula', JSON.stringify(p).slice(0, 600)); await screenshotPng(cdp, join(out, `${nazwa}-grupy.png`)); p.roznice = roznice(`${nazwa}.png`, `${nazwa}-grupy.png`); console.log('  obraz', JSON.stringify(p.roznice)); (raport.pula ??= {})[nazwa] = p;
      await js(`await window.__war('pelny'); await b.runFrames(8);`);
    }
    const R = raport.kadry[nazwa] = { obok: [], czasy: {} };
    R.stan = await js(`const s=b.stats(); return { klatka: s.klatka, budynki: s.budynki, sync: s.pipelineSync, bledy: s.bledy, okno: s.okno };`);
    for (let r = 0; r < RUND; r++) {
      R.obok.push(obok());
      for (const v of WARIANTY.split(',')) {
        const g = await js(`await window.__war(${JSON.stringify(v)}); await b.runFrames(8); b.gpuOdNowa(); const t0 = performance.now(); await b.runFrames(${KLATEK}); const q = b.stats(); return { ...q.gpu, cpu: q.klatka.renderCpuMs, klatka: (performance.now() - t0) / ${KLATEK} };`);
        (R.czasy[v] ??= []).push(g.p50); (R.cpu ??= {}); (R.cpu[v] ??= []).push([+g.cpu.toFixed(1), +g.klatka.toFixed(1)]);
      }
    }
    if (args.sprawdz) for (const v of String(args.sprawdz).split(',')) { await js(`await window.__war(${JSON.stringify(v)}); await b.runFrames(6);`); await screenshotPng(cdp, join(out, `${nazwa}-${v.replace(' ', '-')}.png`)); }
    await js(`await window.__war('pelny'); await b.runFrames(3);`);
    const n = (v) => Math.min(...R.czasy[v]); R.ms = Object.fromEntries(Object.keys(R.czasy).map((v) => [v, n(v)]));
    console.log(nazwa.padEnd(10), 'obok', R.obok.join(), JSON.stringify(R.ms), R.czasy.bez ? `| domy ${(n('pelny') - n('bez')).toFixed(2)} ms, same wierzchołki ${(n('wierz') - n('bez wierz')).toFixed(2)} ms` : '', `| trójkąty klatki ${(R.stan.klatka.trojkaty / 1e6).toFixed(2)} mln, rysunki ${R.stan.klatka.rysunki} | CPU rysunku / klatka ${JSON.stringify(R.cpu.pelny?.[0])}`);
    zapisz();
  }
  raport.konsola = logi.all().filter((s) => /error|uncaught|validation/i.test(s)).slice(0, 10); zapisz();
  if (raport.konsola.length) console.log('KONSOLA', raport.konsola);
} finally { zapisz(); try { await chrome?.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } }
process.exit(0);
