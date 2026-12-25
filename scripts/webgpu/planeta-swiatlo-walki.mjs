// Światło wybuchów i strzałów na powierzchni planet (`dema/planeta-seamless/walkaTSL.js`) w PRAWDZIWEJ grze: kadry nad gruntem w dzień i w nocy,
// błyski z mocami gry, zrzuty dawne / nowe, czas karty na zmianę w jednym uruchomieniu i prawdziwe strzały z wież.
//   node scripts/webgpu/planeta-swiatlo-walki.mjs [--zestaw uklad|planeta21] [--miejsca ruiny,mars] [--proby salwa,gungnir,atom]
//     [--pory dzien,noc] [--bezPomiaru 1] [--strzal 1] [--rozm 2560x1440] [--out .tmp/swiatlo-planety/a] [--limit 540]
// --zestaw uklad      świat domyślny (Ziemia, Mars, Luna, Wenus) bez przeładowania; planeta21 — osobny start nad Planetą 21
// --pory              pora zmienia tylko kierunek Słońca nad planetą: ten sam kadr w dzień i w nocy
// --rozbior 1         koszt części: sam cień wzgórz, sam grunt i same rośliny z zabudową
// --mapa 1            koszt klatki, w której liczy się mapa cienia wzgórz: błysk skacze o 40 m, więc liczy się w każdej
// --rosliny dawne     Planeta 21 z dawnym lasem i trawą (F2 „Las na Planecie 21”, „Trawa na Planecie 21”), domyślnie z nowymi
// --strzal 1          na końcu miejsca prawdziwe światła gry: reflektory okrętu, salwa baterii głównej, śmierć okrętu, rozerwany silnik i bomba
// Pliki: <miejsce>-<pora>-<próba>-<dawne|nowe>.png i raport.json. Koszt: mediana klatki karty z „nowe” i „dawne” na przemian.
// Kod wyjścia 1: błąd strony albo konsoli, pipeline kompilowany w klatce, biała kartka, grunt bez światła, strzał albo bomba bez światła,
// cudze światło w próbie „bez” (zostało po poprzedniej).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { osieGlobu } from '../../src/game/planeta21/uklad.js';
import { readPng } from './png.mjs';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, waitFor } from './wspolne.mjs';

// Gra z planetami w tej próbie bierze do 16 GB, a komputer ma 32: Chrome rusza dopiero, gdy nie działa żadna inna gra narzędzi.
process.env.HULLFALL_CHROME_MAX ??= '1';
const args = parseArgs(), zestaw = args.zestaw || 'uklad', out = args.out || `.tmp/swiatlo-planety/${zestaw}`, D = Math.PI / 180;
const [W, H] = String(args.rozm || '2560x1440').split('x').map(Number);
// lon — długość siatki [°] (wschodnia + 180), lat; nad — wysokość okrętu nad gruntem [m]; kat od pionu, az, pole — wysokość kadru [m], cel — wysokość punktu, na który patrzy kamera [m].
const MIEJSCA = {
  uklad: {
    ruiny: { id: 'earth', lon: -58.456 + 180, lat: -34.774, nad: 420, kat: 62, az: 300, pole: 1500 },
    pustkowie: { id: 'earth', lon: -68.6 + 180, lat: -33.2, nad: 900, kat: 64, az: 20, pole: 2600 },
    mars: { id: 'mars', lon: -60 + 180, lat: -7, nad: 700, kat: 66, az: 60, pole: 2200 },
    zielen: { id: 'mars', lon: -40 + 180, lat: 26.2, nad: 420, kat: 70, az: 0, pole: 1300 },
    luna: { id: 'luna', lon: 26.9 + 180, lat: -11.6, nad: 700, kat: 68, az: -30, pole: 2200 },
    wenus: { id: 'venus', lon: 45 + 180, lat: 45, nad: 700, kat: 68, az: 20, pole: 2000 }
  },
  planeta21: {
    // Zbliżenia bez `--strzal`, przed szerokim kadrem tego samego miejsca: dym bomby wisi tam długo.
    trawa: { id: 'planeta21', szukaj: 'laka', nad: 260, kat: 78, az: 30, pole: 70, cel: 12 },
    korony: { id: 'planeta21', szukaj: 'las', nad: 300, kat: 78, az: 30, pole: 160, cel: 25 },
    las: { id: 'planeta21', szukaj: 'las', nad: 300, kat: 72, az: 30, pole: 900 },
    laka: { id: 'planeta21', szukaj: 'laka', nad: 260, kat: 72, az: 30, pole: 800 },
    gory: { id: 'planeta21', szukaj: 'gory', nad: 900, kat: 70, az: 60, pole: 2800 },
    woda: { id: 'planeta21', szukaj: 'woda', nad: 420, kat: 72, az: 30, pole: 1300 }
  }
}[zestaw];
// Błyski ze szczytu (moc i zasięg takie, jakie dostaje siatka świateł): [w głąb kadru, w bok, nad gruntem [m], barwa, moc, zasięg].
// Rakieta: `rockets/effects.js` (BLAST_LIGHT), Yamato i Gungnir: `weapons/recipes.js`, działo: `dzialaCiezkie.js`, bomba: `gra/bomby/obraz.js`.
const RAKIETA = [[1, .72, .45], 6, 2200], YAMATO = [[.55, .85, 1], 18, 1100], DZIALO = [[1, .5, .2], 11, 760], GUNGNIR = [[1, .8, .55], 26, 2600], ATOM = [[1, .85, .6], 90, 4500];
const PROBY = { bez: [], salwa: [[-.25, -.2, 120, ...RAKIETA], [.35, .3, 60, ...YAMATO], [.1, -.55, 50, ...DZIALO]], gungnir: [[.15, .1, 70, ...GUNGNIR]], atom: [[.5, 0, 700, ...ATOM]] };
const wybrane = args.miejsca ? String(args.miejsca).split(',') : Object.keys(MIEJSCA), proby = ['bez', ...String(args.proby || 'salwa,gungnir,atom').split(',').filter(Boolean)], pory = String(args.pory || 'noc,dzien').split(',');
mkdirSync(out, { recursive: true });

// Vite rusza dopiero z miejscem w kolejce Chrome: serwer, który czekał w niej godzinę, podawał moduły sprzed cudzej zmiany i gra nie wstawała.
const chrome = await startChrome({ width: W, height: H });
const { server, base } = await startVite(Number(args.port || 5671));
const { cdp } = chrome, logi = await attachLogs(chrome), raport = { zestaw, rozm: [W, H], miejsca: {}, bledy: [] };
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 540) * 1000).unref();
const js = (s, ms = 120000) => evaluate(cdp, '(async()=>{const h=window.__gra;' + s + '})()', ms);
const zrzut = (n) => screenshotPng(cdp, join(out, n + '.png'));
let zle = 0;
const blad = (t) => { zle++; raport.bledy.push(t); console.log('ŹLE', t); };
/** Jasność i biel kadru: odsetek pikseli prawie białych, średnia i średnia gruntu pod okrętem (dół kadru bez prawej strony). */
const obraz = (n) => {
  const a = readPng(join(out, n + '.png')), W = a.width, N = W * a.height, gx = 0.65 * W, gy = 0.4 * a.height; let b = 0, s = 0, d = 0, nd = 0;
  for (let i = 0; i < N; i++) { const r = a.data[4 * i], g = a.data[4 * i + 1], c = a.data[4 * i + 2]; s += r + g + c; if (r > 246 && g > 246 && c > 246) b++; if (i >= gy * W && i % W < gx) { d += r + g + c; nd++; } }
  return { biel: +(100 * b / N).toFixed(3), srednia: +(s / 3 / N).toFixed(2), grunt: +(d / 3 / nd).toFixed(2) };
};
// Funkcje w stronie: błyski w osiach kadru i pomiar na zmianę.
const STRONA = `window.__swiatlo = {
  uklad(id) { const h=window.__gra, u=h.wnetrze.u, k=h.kule().find(c=>c.id===id); return { h, u, X: k.x-u.X, Y: -k.y-u.Y }; },
  /** Punkt fizyki: f metrów w głąb kadru, b w bok, w nad gruntem. */
  punkt(id, f, b, w) {
    const { h, X, Y } = this.uklad(id), s = h.stats().kamera, p0 = h.planeta21.punkt(0,0).punkt, e = h.planeta21.punkt(100,0).punkt, n = h.planeta21.punkt(0,100).punkt;
    const v = s.cel.map((c,i)=>c-s.pozycja[i]), rzut = q => { const d = q.map((c,i)=>c-p0[i]), l = Math.hypot(...d); return d.reduce((a,c,i)=>a+c/l*v[i],0); };
    let x = rzut(e), y = rzut(n); const l = Math.hypot(x,y) || 1; x /= l; y /= l;
    const g = h.planeta21.punkt(f*x+b*y, f*y-b*x).punkt, r = [g[0]-X, g[1]-Y, g[2]], R = Math.hypot(...r);
    return g.map((c,i)=>c+r[i]/R*w);
  },
  /** Ruiny dochodzą porcjami przez ok. 200 klatek: czeka, aż ich liczba stanie, inaczej w kadrze brakuje całych dzielnic. */
  async miasto() {
    const h=window.__gra, ile=()=>{ let n=0; h.wnetrze.Core3D.scene.traverse(o=>{ if(/^Ziemia — ruiny/.test(o.material?.name||'')) n+=o.geometry.instanceCount; }); return n; };
    let bylo=-1, stoi=0; for (let i=0;i<60&&stoi<3;i++) { const n=ile(); stoi = n===bylo ? stoi+1 : 0; bylo=n; await h.runFrames(20); }
    return bylo;
  },
  blyski(id, lista, pole) {
    const { h, u } = this.uklad(id), L = h.wnetrze.Core3D.fx.lights; L.clear();
    for (const [f,b,w,m,moc,zas] of lista) { const p = this.punkt(id, f*pole, b*pole, w); L.flash(p[0]+u.X, -(p[1]+u.Y), m[0], m[1], m[2], moc, zas, 1e5, .001, 0, p[2]); }
    return L.count;
  },
  /** Światła w siatce przy okręcie, bez reflektorów (mają właściciela) i lamp kadłuba (zasięg do 136 m): { ile, moc, z najmocniejszego, zOkretu }. */
  swiatla() {
    const h=window.__gra, G=h.wnetrze.Core3D.fx.grid, u=h.wnetrze.u, p=h.wnetrze.fiz.gracz.model.ramaM.pos, r={ile:0,moc:0,z:0,zasieg:0,zOkretu:Math.round(p[2])};
    for (let i=0;i<G.count;i++) { const o=16*i, L=G.lights, moc=Math.max(L[o+4],L[o+5],L[o+6]);
      if (L[o+15]>=.5&&L[o+15]<29999 || moc<.02 || L[o+3]<200 || Math.hypot(L[o]+G.originX-p[0]-u.X, L[o+1]+G.originY-p[1]-u.Y, L[o+2]-p[2])>40000) continue;
      r.ile++; if (moc*L[o+3]>r.moc*r.zasieg) { r.moc=+moc.toFixed(1); r.zasieg=Math.round(L[o+3]); r.z=Math.round(L[o+2]); } }
    return r;
  },
  /** Koniec poprzedniej próby: krater i pył znikają, a czas gry idzie, aż zgasną wszystkie wybuchy. Zwraca liczbę świateł, które zostały. */
  async cisza() {
    const h=window.__gra; h.ustaw({pauza:false}); h.walka.ogien(false); const t0=h.stats().fizyka.czas; let n=1, spokoj=0;
    for (let k=0;k<4000&&spokoj<6&&h.stats().fizyka.czas<t0+45;k++) { await h.runFrames(5); h.wnetrze.Core3D.fx.lights.clear(); n=this.swiatla().ile; spokoj=n||h.stats().fizyka.czas<t0+2?0:spokoj+1; }
    h.planeta21.osrodek(null); await h.runFrames(4); return n;
  },
  /** Mediany karty kilku ustawień na przemian: { nazwa: funkcja, która je włącza }. */
  async warianty(lista, rundy = 8, n = 18) {
    const h=window.__gra, C=h.wnetrze.Core3D, w={}, nazwy=Object.keys(lista); for (const v of nazwy) w[v]=[];
    for (let r=0;r<rundy;r++) for (const v of r%2 ? [...nazwy].reverse() : nazwy) {
      await lista[v](); await h.runFrames(5); const od=C.gpuFrameId; await h.runFrames(n);
      for (let i=od;i<C.gpuFrameId;i++){ const t=C.gpuFrameMsOf(i); if (t>=0) w[v].push(t); }
    }
    return Object.fromEntries(nazwy.map(v=>{ const a=w[v].sort((x,y)=>x-y); return [v,+(a[a.length>>1]??NaN).toFixed(3)]; }));
  },
  async mapa(id, lista, pole) {
    const h=window.__gra, M=await import('/dema/planeta-seamless/walkaTSL.js'), L=h.wnetrze.Core3D.fx.lights; let k=0, dalej=true;
    this.blyski(id, lista, pole); const x=L.fx[0], f=()=>{ if(!dalej) return; L.fx[0]=x+(++k%2)*40; requestAnimationFrame(f); }; f();
    const w=await this.warianty({ mapaCoKlatke:()=>{M.USTAWIENIA_WALKI.cien=true;}, bezCienia:()=>{M.USTAWIENIA_WALKI.cien=false;} }, 12, 22);
    dalej=false; M.USTAWIENIA_WALKI.cien=true; this.blyski(id, lista, pole); return w;
  },
  async rozbior() {
    const h=window.__gra, M=await import('/dema/planeta-seamless/walkaTSL.js'), sw=v=>h.przelaczniki.ustaw('swiatloPlanet',v);
    const grunty=[], reszta=[]; h.wnetrze.Core3D.scene.traverse(o=>{ if(!o.isMesh||!o.visible) return; let p=o, wid=true; while(p){ wid&&=p.visible; p=p.parent; } if(!wid) return;
      const n=o.name||o.material?.name||''; if(/Planeta 21 — (?!przelot)|Ziemia — (ruiny|maszyny)/.test(n)) reszta.push(o); });
    const pokaz=(wl)=>{ for(const o of reszta) o.layers.mask = wl ? o.__maska : 0; }; for(const o of reszta) o.__maska=o.layers.mask;
    const w=await this.warianty({ dawne:()=>{pokaz(1);sw('dawne');}, nowe:()=>{pokaz(1);M.USTAWIENIA_WALKI.cien=true;sw('nowe');}, bezCienia:()=>{pokaz(1);M.USTAWIENIA_WALKI.cien=false;sw('nowe');},
      gruntDawne:()=>{pokaz(0);M.USTAWIENIA_WALKI.cien=true;sw('dawne');}, gruntNowe:()=>{pokaz(0);sw('nowe');}, gruntBezCienia:()=>{pokaz(0);M.USTAWIENIA_WALKI.cien=false;sw('nowe');} });
    pokaz(1); M.USTAWIENIA_WALKI.cien=true; sw('nowe'); return { ...w, siatek: reszta.length };
  },
  async koszt(rundy = 10, n = 22) {
    const h=window.__gra, C=h.wnetrze.Core3D, w = { nowe: [], dawne: [] };
    for (let r=0;r<rundy;r++) for (const v of r%2 ? ['dawne','nowe'] : ['nowe','dawne']) {
      h.przelaczniki.ustaw('swiatloPlanet', v); await h.runFrames(5); const od = C.gpuFrameId; await h.runFrames(n);
      for (let i=od;i<C.gpuFrameId;i++){ const t=C.gpuFrameMsOf(i); if (t>=0) w[v].push(t); }
    }
    h.przelaczniki.ustaw('swiatloPlanet','nowe');
    const q=(a,p)=>{a.sort((x,y)=>x-y);return +(a[Math.floor(a.length*p)]??NaN).toFixed(3)};
    return { nowe:[q(w.nowe,.1),q(w.nowe,.5)], dawne:[q(w.dawne,.1),q(w.dawne,.5)], roznica:[+(q(w.nowe,.1)-q(w.dawne,.1)).toFixed(3),+(q(w.nowe,.5)-q(w.dawne,.5)).toFixed(3)], probek:w.nowe.length };
  }
};`;
/** Pierwsze miejsce, które spełnia warunek, w okolicy startu Planety 21. */
const SZUKAJ = {
  las: 'g.h>40&&g.h<900&&g[2]>0.72&&g[1]>0.5&&!(g.snieg>0.05)&&g.brt>0.03&&!(g.susza>0.05)',
  laka: 'g.h>40&&g.h<900&&g[2]>0.4&&g[2]<0.5&&g[1]>0.5&&!(g.snieg>0.05)&&g.brt>0.03&&!(g.susza>0.05)',
  gory: 'g.h>2300&&g.h<4200&&g[1]>0.25&&!(g.snieg>0.4)',
  woda: 'g.teren< -25&&g.teren> -400'
};
try {
  const adres = zestaw === 'uklad' ? 'ukladPlanet=duzy&planeta21=ziemiaMiasto' : 'ukladPlanet=dzisiejszy&planeta21=orbita';
  const t0 = Date.now();
  await cdp.send('Page.navigate', { url: `${base}/gra.html?${adres}&plynnoscPlanet=pelna` });
  if (!await waitFor(cdp, 'window.__gra?.ready || window.__gra?.error', 300000)) throw new Error('Gra nie wystartowała');
  if (await js('return h.error')) throw new Error('Gra: ' + await js('return String(h.error)'));
  raport.wczytanie = (Date.now() - t0) / 1000;
  raport.rozgrzewka = await js("return Object.entries(h.wnetrze.Core3D.warmup.stats.grupy ?? {}).filter(([n])=>n.includes('cień wzgórz'))");
  console.log('gra gotowa po', raport.wczytanie, 's', JSON.stringify(raport.rozgrzewka));
  // Najwyżej cztery klatki w kolejce karty, z przerwą dla innych programów (jak `mars-gra.mjs`).
  await js(`const C=window.Core3D, q=C.renderer.backend.device.queue, raf=requestAnimationFrame.bind(window), konce=[]; window.__blGpu=[]; C.renderer.backend.device.addEventListener('uncapturederror',e=>window.__blGpu.push(e.error.message));
    let petla, ost=0; window.requestAnimationFrame=f=>petla && petla!==f ? raf(f) : raf(async t=>{ if(petla && petla!==f) return f(t);
      if(konce.length>=4) await konce.shift(); const z=${Number(args.przerwa ?? 8)}+ost-performance.now(); if(z>0) await new Promise(r=>setTimeout(r,z));
      ost=performance.now(); const przed=C.gpuFrameId; f(performance.now()); if(C.gpuFrameId!==przed){ petla=f; konce.push(q.onSubmittedWorkDone()); } }); ${STRONA} await h.runFrames(10);`);
  // Reflektory okrętu świecą na grunt stale, więc próby z podstawionymi błyskami idą bez nich. Mają własną próbę w `--strzal`.
  await js("document.body.classList.add('bez-hud'); window.ship.roadLightsOff=true; return 1");
  if (args.rosliny === 'dawne') await js("h.przelaczniki.ustaw('lasPlanety','dawny'); h.przelaczniki.ustaw('trawaPlanety','dawna'); await h.runFrames(5)");
  for (const n of wybrane) {
    const k = MIEJSCA[n], w = raport.miejsca[n] = {}, m = new Float64Array(9);
    // Dane terenu tej planety: w układzie dużych planet wchodzą, gdy okręt jest blisko.
    const kula = await js(`const k=h.kule().find(c=>c.id==='${k.id}') ?? null; return k && {x:k.x,y:k.y,R:k.R}`);
    const R = kula.R;
    if (zestaw === 'uklad' && await js('return h.planeta21.wymiana()?.aktywna') !== k.id) {
      osieGlobu((k.lon) * D, k.lat * D, m);
      const p = Array.from(m.slice(6), (v) => v * R * 1.2);
      await js(`h.ustaw({pauza:false,klawisze:[]}); await h.ustawGracza('${k.id}',${p.join()}); await h.runFrames(10)`);
      if (!await waitFor(cdp, `window.__gra.planeta21.wymiana()?.aktywna==='${k.id}'`, 90000)) throw new Error('Dane planety ' + k.id);
    }
    let lon = k.lon * D, lat = k.lat * D;
    if (k.szukaj) [lon, lat] = await js(`for(let j=0;j<220;j++) for(let i=0;i<160;i++){ const lon=0.25+i*0.004, lat=(j%2?1:-1)*0.004*(j>>1)+0.2, g=h.planeta21.grunt(lon,lat); if(${SZUKAJ[k.szukaj]}) return [lon,lat]; } throw Error('Brak miejsca: ${n}')`);
    osieGlobu(lon, lat, m);
    const g = await js(`const g=h.planeta21.grunt(${lon},${lat}); return {h:g.h,teren:g.teren,wilg:g[2],susza:g.susza}`), wys = Math.max(0, g.h) + k.nad;
    const poz = Array.from(m.slice(6), (v) => v * (R + wys));
    await js(`h.pokazGracza(false); h.ustaw({pauza:false,klawisze:[]}); h.kamera({tryb:'wolna',kat:${k.kat},az:${k.az},przes:[0,0,${k.cel ? k.cel - k.nad : -k.nad * .8}],zoom:innerHeight/${k.pole}});
      await h.ustawGracza('${k.id}',${poz.join()}); await h.runFrames(20)`);
    if (!await waitFor(cdp, `(()=>{const a=window.__gra.planeta21.stan();return a && Math.abs(a.h-${wys})<60})()`, 12000)) blad(`${n}: okręt nie stoi nad miejscem ${JSON.stringify(await js('return h.planeta21.stan()'))?.slice(0, 200)}`);
    const zostalo = await js('return __swiatlo.cisza()');
    if (zostalo) blad(`${n}: ${zostalo} świateł po poprzedniej próbie nie zgasło`);
    Object.assign(w, { grunt: g, lon: +(lon / D).toFixed(3), lat: +(lat / D).toFixed(3) });
    for (const pora of pory) {
      await slonce(kula, m, pora);
      await waitFor(cdp, 'window.__gra.planeta21.rosliny()', 25000);
      await js('return __swiatlo.miasto()');
      await js('h.ustaw({pauza:true}); await h.runFrames(8)');
      const wPorze = w[pora] = {};
      for (const p of proby) {
        const ile = await js(`const n=__swiatlo.blyski('${k.id}',${JSON.stringify(PROBY[p])},${k.pole}); await h.runFrames(4); return {n, siatka:__swiatlo.swiatla().ile, wpisy:h.wnetrze.Core3D.fx.stats.gridItems}`);
        for (const v of p === 'bez' ? ['nowe', 'dawne'] : ['dawne', 'nowe']) { await js(`h.przelaczniki.ustaw('swiatloPlanet','${v}'); await h.runFrames(4)`); await zrzut(`${n}-${pora}-${p}-${v}`); }
        const a = obraz(`${n}-${pora}-${p}-dawne`), b = obraz(`${n}-${pora}-${p}-nowe`), r = wPorze[p] = { swiatla: ile.siatka, wpisy: ile.wpisy, dawne: a, nowe: b };
        if (p !== 'atom' && b.biel > a.biel + 1.5) blad(`${n} ${pora} ${p}: biel ${a.biel}% → ${b.biel}%`);
        if (p !== 'bez' && pora === 'noc' && !(b.srednia > a.srednia + 1)) blad(`${n} ${pora} ${p}: grunt nie reaguje (${a.srednia} → ${b.srednia})`);
        if (p === 'bez' && ile.siatka) blad(`${n} ${pora}: cudze światło w próbie bez wybuchów (${ile.siatka})`);
        if (p === 'bez' && Math.abs(a.srednia - b.srednia) > 0.3) blad(`${n} ${pora}: bez świateł obraz się zmienił (${a.srednia} → ${b.srednia})`);
        if (!args.bezPomiaru && pora === pory[0]) r.karta = await js(`return __swiatlo.koszt(${Number(args.rundy || 10)})`, 240000);
        if (args.rozbior && p !== 'bez' && pora === pory[0]) r.rozbior = await js('return __swiatlo.rozbior()', 240000);
        if (args.mapa && p !== 'bez' && pora === pory[0]) r.mapa = await js(`return __swiatlo.mapa('${k.id}',${JSON.stringify(PROBY[p])},${k.pole})`, 240000);
        console.log(n, pora, p, JSON.stringify(r));
      }
      await js('h.wnetrze.Core3D.fx.lights.clear(); return 1');
    }
    if (args.strzal && k.pole >= 500) { await slonce(kula, m, 'noc'); await strzaly(n, k, w); }
    const s = await js('const s=h.stats(); return {bledy:s.bledy,sync:s.pipelineSync,nazwy:s.pipelineSyncNazwy,gpu:window.__blGpu}');
    if (s.bledy.length || s.sync || s.gpu.length) blad(`${n}: ${JSON.stringify(s).slice(0, 1500)}`);
  }
} catch (e) { blad(String(e?.stack || e).slice(0, 1200)); try { await zrzut('blad'); } catch { /* */ } } finally {
  raport.logi = logi.errors().slice(0, 12);
  if (raport.logi.length) blad('konsola: ' + raport.logi.join('\n').slice(0, 2500));
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await zamknij();
}
console.log(zle ? 'ŹLE ' + zle : 'OK');
process.exit(zle ? 1 : 0);

/** Słońce w zadanej wysokości nad miejscem [°], z boku kadru. */
async function slonce(kula, m, pora) {
  const e = (pora === 'noc' ? -28 : 38) * D, q = 2.2, os = (i) => Math.cos(e) * (Math.cos(q) * m[i] + Math.sin(q) * m[3 + i]) + Math.sin(e) * m[6 + i];
  const sun = { x: kula.x + os(0) * 2e11, y: kula.y - os(1) * 2e11, z: os(2) * 2e11 };
  await js(`h.ustaw({pauza:false}); h.planeta21.pomiar({czas:0,chmury:${Number(args.chmury ?? 0)},slonce:${JSON.stringify(sun)}}); await h.runFrames(8)`);
}

/** Ta sama chwila z dawnym i nowym światłem gruntu. `jasniej` — odsetek pikseli, które nowe światło rozjaśnia. */
async function para(n, nazwa) {
  const o = {}, plik = (v) => `${n}-strzal-${nazwa}-${v}`;
  // Błyski i strugi receptur biegną z klatką obrazu, także w pauzie, a jeden kadr trwa dłużej niż najkrótszy błysk. Zegar efektów staje.
  await js('const C=h.wnetrze.Core3D; C.fxNowMs=C.frameNowMs(); return 1');
  for (const v of ['dawne', 'nowe']) { await js(`h.przelaczniki.ustaw('swiatloPlanet','${v}'); await h.runFrames(3)`); await zrzut(plik(v)); o[v] = obraz(plik(v)); }
  await js('h.wnetrze.Core3D.fxNowMs=NaN; return 1');
  const [a, b] = ['dawne', 'nowe'].map((v) => readPng(join(out, plik(v) + '.png'))), N = a.width * a.height; let k = 0;
  for (let i = 0; i < 4 * N; i += 4) if (b.data[i] + b.data[i + 1] + b.data[i + 2] > a.data[i] + a.data[i + 1] + a.data[i + 2] + 12) k++;
  return { ...o, jasniej: +(100 * k / N).toFixed(2) };
}

/** Prawdziwe światła gry w nocy: reflektory, bateria główna (błysk lżejszych dział nie sięga gruntu z tej wysokości), śmierć okrętu, rozerwany silnik i bomba. */
async function strzaly(n, k, w) {
  w.strzal = {};
  // Niżej niż w kadrach: błysk lufy sięga 500–800 m, a okręt ma 200 m pod sobą.
  await js(`h.ustaw({pauza:false}); const p=__swiatlo.punkt('${k.id}',0,0,330), {X,Y}=__swiatlo.uklad('${k.id}'); await h.ustawGracza('${k.id}',p[0]-X,p[1]-Y,p[2]); await h.runFrames(30)`);
  // Reflektory: okręt w poziomie, więc plama leży kilkaset metrów przed dziobem.
  await js('h.pokazGracza(true); window.ship.roadLightsOff=false; await h.runFrames(20); h.ustaw({pauza:true}); await h.runFrames(4)');
  const refl = w.strzal.reflektory = await para(n, 'reflektory');
  if (!args.bezPomiaru) refl.karta = await js(`return __swiatlo.koszt(${Number(args.rundy || 10)})`, 240000);
  console.log(n, 'reflektory', JSON.stringify(refl));
  // Na wodzie plama reflektora prawie nie świeci: tafla odbija ją od kamery.
  if (!await js('return h.planeta21.punkt(0,0).woda') && !(refl.jasniej > 0.1)) blad(`${n}: reflektory nie oświetlają gruntu`);
  await js('window.ship.roadLightsOff=true; h.ustaw({pauza:false}); return 1');
  for (const [nazwa, grupa] of [['bateria', 2]]) {
    await js(`h.ustaw({pauza:false}); h.pokazGracza(true); h.walka.ustawAuto?.(${grupa},false); const c=__swiatlo.punkt('${k.id}',${k.pole * .35},0,0); h.walka.ustaw({tryb:'wieze',grupa:${grupa}}); h.walka.celuj({punkt:c});
      const t=h.stats().fizyka.czas; while(h.stats().fizyka.czas<t+6) await h.runFrames(1); h.walka.ogien(true)`);
    let naj = { ile: 0, moc: 0, klatka: -1 };
    // Bateria strzela, gdy wieże dojadą do celu i się naładują: seria liczy się od pierwszego błysku.
    for (let i = 0, od = -1; i < (od < 0 ? 150 : od + 14); i++) {
      const s = await js('h.ustaw({pauza:false}); await h.runFrames(3); h.ustaw({pauza:true}); await h.runFrames(2); return __swiatlo.swiatla()');
      if (s.moc && od < 0) od = i;
      if (s.moc * s.zasieg > (naj.moc * naj.zasieg || 0)) naj = { ...s, klatka: i, ...await para(n, nazwa) };
    }
    await js('h.walka.ogien(false); h.ustaw({pauza:false}); return 1');
    w.strzal[nazwa] = naj;
    console.log(n, 'strzał', nazwa, JSON.stringify(w.strzal[nazwa]));
    if (!(naj.moc > 0 && naj.jasniej > 0.1) || Math.abs(naj.z - naj.zOkretu) > 4000) blad(`${n}: strzał (${nazwa}) nie zapalił światła przy okręcie: ${JSON.stringify(naj)}`);
  }
  // Wybuch śmierci i rozerwany silnik tą samą drogą, którą idą zdarzenia rdzenia. Światło ma stać przy okręcie i sięgać gruntu.
  for (const nazwa of ['smierc', 'silnik']) {
    await js('return __swiatlo.cisza()');
    const s = await js(`h.ustaw({pauza:false}); h.wnetrznosci.obrazZdarzenia(h.wnetrze.fiz.gracz.id,'${nazwa}'); await h.runFrames(4); h.ustaw({pauza:true}); await h.runFrames(2); return {...__swiatlo.swiatla(), gaz:h.wnetrznosci.stats().obraz?.wybuchyGaz, blad:h.wnetrznosci.stats().obraz?.blad}`);
    w.strzal[nazwa] = { ...s, ...await para(n, nazwa) };
    console.log(n, nazwa, JSON.stringify(w.strzal[nazwa]));
    if (!(s.moc > 0) || Math.abs(s.z - s.zOkretu) > 2000) blad(`${n}: ${nazwa} — światło nie stoi przy okręcie: ${JSON.stringify(s)}`);
    if (!(w.strzal[nazwa].nowe.grunt > w.strzal[nazwa].dawne.grunt + 0.3)) blad(`${n}: ${nazwa} nie oświetla gruntu`);
  }
  await js('return __swiatlo.cisza()');
  // Bomba atomowa z klawisza 5 w grunt przed okrętem: światło wybuchu z `gra/bomby/obraz.js`, klatka po klatce po detonacji.
  await js(`h.ustaw({pauza:false}); h.bomby.zrzuc('atom', {punkt: __swiatlo.punkt('${k.id}',${k.pole * .9},0,250)}); return 1`);
  const wybuchla = await js(`const t=performance.now(), G=h.wnetrze.Core3D.fx.grid; while(performance.now()-t<25000){ await h.runFrames(1); for(let i=0;i<G.count;i++){const o=16*i; if(Math.max(G.lights[o+4],G.lights[o+5],G.lights[o+6])>20&&G.lights[o+3]>2000) return {moc:Math.round(G.lights[o+4]),zasieg:Math.round(G.lights[o+3]),z:Math.round(G.lights[o+2])}; } } return null`);
  if (!wybuchla) blad(`${n}: bomba nie zapaliła światła`);
  else {
    await js('await h.runFrames(6); h.ustaw({pauza:true}); await h.runFrames(2)');
    w.strzal.bomba = { ...wybuchla, ...await para(n, 'bomba') };
    console.log(n, 'strzał bomba', JSON.stringify(w.strzal.bomba));
    if (!(w.strzal.bomba.nowe.srednia > w.strzal.bomba.dawne.srednia + 1)) blad(`${n}: bomba nie oświetliła gruntu`);
  }
  await js('h.pokazGracza(false); return __swiatlo.cisza()');
}
