// LĄD RINGU W GRZE: kadry z dowolnego miejsca, przejazd koleją i pomiar czasu karty w jednym przebiegu Chrome.
//   node scripts/webgpu/ring-teren.mjs --kadry gory,rzeka,morze [--pomiar 1] [--jazda 1] --out .tmp/teren-ringu
//   ... --sesja plik   zostawia Chrome i wykonuje kolejne linie pliku: `kadry a,b` | `kadr nazwa s=4700 d=75 nad=8800 kurs=40 kat=-8 fov=50` |
//                      `start MIASTO_PLAC` (miejsce z F2) | `odlot [m/s | W] [dopalacz]` (dok startowy: uchwyty puszczają, autopilot leci złotą linią przez bramę nad kanał; `W` — ciąg trzymany cały czas, `dopalacz` — Shift na prostej w basenie) | `powrot [d b]` (z `d` m przed gniazdem automat stawia okręt w uchwytach) | `klawisz F9` | `lot z sekundy` | `uderzenie luk bok z v sekundy` | `pamiec` | `# komentarz` | `przeladuj okretGracza=custos&podejscieC=MIASTO_DOK` (parametry adresu) | `pomiar a,b [dopisek do nazwy]` | `jazda 4700,4950` | `plynnosc 38390,38640` | `powietrze 1` | `js kod` | `koniec`. Po 10 minutach ciszy kończy sam.
//                      Po każdym poleceniu wypisuje, ile potoków karta skompilowała w klatce (ma być 0). Gotowe sesje: `scripts/webgpu/sesje/`.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, attachLogs, screenshotPng, sleep, waitFor } from './wspolne.mjs';
import { naStronie } from './ring-kadry.mjs';
import { KADRY } from './ring-teren-kadry.mjs';
import { steryZlotej, zlotaLinia } from '../stocznia-trasa.mjs';
import { STOCZNIA_W } from '../../src/game/ringSzeroki/stocznia.js';

const args = parseArgs(), out = args.out || '.tmp/teren-ringu', width = Number(args.szer || 1920), height = Number(args.wys || 1080);
mkdirSync(out, { recursive: true });
const raport = { kadry: {} }, zapisz = () => writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
const chrome = await startChrome({ width, height, webgpu: true }), { cdp } = chrome;
const js = (kod, t = 240000) => evaluate(cdp, '(async(h)=>{' + kod + '})(window.__gra)', t);
let server, logi, baza;

// Domy miasta wojskowego dochodzą po dwa kwartały na klatkę: zrzut czeka, aż przestaną przybywać.
const CZEKAJ_NA_MIASTO = 'let m=null; for (let ile=-1,n=0;n<40;n++){await h.runFrames(8);m=h.ringSzeroki?.miasto?.()??null;if(!m||m.kwartaly===ile)break;ile=m.kwartaly}';

async function start(parametry = 'podejscieC=BRAMA') {
  const t = Date.now();
  await cdp.send('Page.navigate', { url: baza + '/gra.html?' + parametry + '&t=' + t });
  if (!await waitFor(cdp, `location.href.includes('t=${t}') && (window.__gra?.ready || window.__gra?.error)`, 420000)) throw Error('Gra nie wystartowała');
  const blad = await js('return h.error'); if (blad) throw Error(blad);
  await js('await h.runFrames(20);return 1');
  // miejsce startu z adresu ogląda się przed przygotowaniem kadrów: ono przestawia okręt przed bramę portu
  const miejsce = /podejscieC=(\w+)/.exec(parametry)?.[1]; if (miejsce && miejsce !== 'BRAMA') { await js('h.ustaw({pauza:false}); await h.runFrames(240);return 1'); const w = await js(STAN_OKRETU), n = /okretGracza=([\w-]+)/.exec(parametry)?.[1] ?? 'okret'; await screenshotPng(cdp, join(out, `po-starcie-${n}.png`)); raport.poStarcie = { ...raport.poStarcie, [n]: w }; console.log('po starcie', n, JSON.stringify(w)); }
  raport.swiat = await js('return (' + naStronie + ')()');
  for (const b of [...new Set(logi.errors().map(String))].slice(0, 8)) console.log('konsola po starcie:', b.slice(0, 700));      // zły shader zgłasza się tylko tutaj
  console.log(`start ${((Date.now() - t) / 1000).toFixed(0)} s`, JSON.stringify(raport.swiat));
}
async function kadr(nazwa, k, pomiar) {
  const o = await js('document.body.classList.add("bez-hud"); return window.__ustawKadr(' + JSON.stringify(k) + ')');
  o.miasto = await js(CZEKAJ_NA_MIASTO + ' return m;');
  if (pomiar) { Object.assign(o, await js('return window.__zmierzKadr(180)')); o.przebiegi = await js('return h.wnetrze.Core3D.gpuComputeMs'); }
  await screenshotPng(cdp, join(out, nazwa + '.png'));
  raport.kadry[nazwa] = { ...k, ...o }; zapisz();
  console.log(nazwa, JSON.stringify({ lad: o.lad, sync: o.sync, gpuMs: o.gpuMs, klatkaMs: o.klatkaMs, liczenie: o.przebiegi }));
}
async function jazda(gdzie) {
  // Prawdziwa platforma i kamera gracza. Rozbieg 90 km/s trwa ok. 340 km.
  await js(`window.__koniecKadrow(); const T=h.tor.trasaCzysta().siec.lad.glowny; const w=await h.wnetrze.F.zdalna.rozkaz('tor','start',T.s0+T.zRingu(${(gdzie[0] - 420) * 1000})); if (!w?.ok) throw Error('start na torze: '+JSON.stringify(w));
    h.ustaw({pauza:false,klawisze:['KeyW']}); await h.runFrames(12); h.ustaw({klawisze:[]}); document.body.classList.add('bez-hud'); return 1;`);
  for (const s of gdzie) {
    const w = await js(`const T=h.tor.trasaCzysta().siec.lad.glowny; let n=0;
      while (true) { const st=h.wnetrze.fiz.torStan; if (!st?.trzyma || ++n>6000) throw Error('przejazd przerwany '+JSON.stringify(st)); if ((st.s-T.s0)/T.zRingu(1) > ${s * 1000}) break; await h.runFrames(1); }
      h.ustaw({pauza:true}); await h.runFrames(3); return { s: (h.wnetrze.fiz.torStan.s-T.s0)/T.zRingu(1)/1000, v: h.wnetrze.fiz.torStan.v, lad: h.ringSzeroki?.stan() };`, 300000);
    await screenshotPng(cdp, join(out, `jazda-${s}.png`)); console.log('jazda', s, JSON.stringify(w));
    await js('h.ustaw({pauza:false});return 1');
  }
  await js("document.body.classList.remove('bez-hud');return 1");
}
/** Klatki prawdziwego przejazdu od–do [km]: odstępy, czas karty, wysokość oka i szyny. Rozbieg jak w `jazda`, bez zrzutów w środku pomiaru. */
async function plynnosc(od, do_) {
  await jazda([od]);
  const w = await js(`const T=h.tor.trasaCzysta().siec.lad.glowny, C=h.wnetrze.Core3D, k=T.zRingu(1), dt=[], od=C.gpuFrameId; let p=performance.now(), skok=0, zPop=null, n=0;
    while (true) { await h.runFrames(1); const q=performance.now(); dt.push(q-p); p=q; const st=h.wnetrze.fiz.torStan; if (!st?.trzyma || ++n>4000) throw Error('przerwany'); if ((st.s-T.s0)/k > ${do_ * 1000}) break; }
    const do_=C.gpuFrameId; h.ustaw({pauza:true}); await h.runFrames(24); const g=[]; for (let f=od; f<do_; f++) { const m=C.gpuFrameMsOf(f); if (m>=0) g.push(m); }
    dt.sort((a,b)=>a-b); g.sort((a,b)=>a-b); const c=(l,x)=>+(l[Math.min(l.length-1,Math.floor(l.length*x))]??0).toFixed(2);
    return { klatek:n, klatka:{p50:c(dt,.5),p95:c(dt,.95),max:c(dt,1)}, karta:{p50:c(g,.5),p95:c(g,.95),max:c(g,1)}, sync:h.stats().pipelineSync };`, 300000);
  raport.plynnosc = { ...raport.plynnosc, [od + '-' + do_]: w }; zapisz(); console.log('plynnosc', od, do_, JSON.stringify(w)); await js('h.ustaw({pauza:false});return 1');
}
/** Miejsce startu z F2 (np. MIASTO_PLAC): zrzut z kamery gracza i miejsce okrętu w osiach ringu. */
async function miejsceStartu(id) {
  await js(`window.__koniecKadrow?.(); document.body.classList.remove('bez-hud'); h.ustaw({pauza:false,klawisze:[]}); if (h.przelaczniki.wartosc('podejscieC')==='${id}') h.przelaczniki.ustaw('podejscieC','BRAMA'); if (!h.przelaczniki.ustaw('podejscieC','${id}')) throw Error('nie ma startu ${id}'); await h.runFrames(40); return 1`);
  const w = await js(`${CZEKAJ_NA_MIASTO} const p=await h.kolizje.przeswit(); return { gdzie: h.kolizje.gdzie(), przeswit: Math.round(p?.odstep ?? -1), miasto: m }`); await screenshotPng(cdp, join(out, `start-${id}.png`)); Object.assign(w, { okret: await js(STAN_OKRETU) }); raport.starty = { ...raport.starty, [id]: w }; zapisz(); console.log('start', id, JSON.stringify(w));
}
const STAN_OKRETU = `const g=h.wnetrze.fiz.gracz, t=h.dok.stan(); return { gdzie: h.kolizje.gdzie(), v: Math.round(Math.hypot(g.model.bodies[0].vel.x,g.model.bodies[0].vel.y,g.model.bodies[0].vel.z)), kadlub: g.wn?.kadlub ?? null, zniszczony: !!g.zniszczony, paliwo: g.paliwo ? +(g.paliwo.ile/g.paliwo.maks).toFixed(3) : null, faza: t?.faza ?? null, zbrojownia: h.uzbrojenie?.stan?.().blad || (h.uzbrojenie?.stan?.().gotowa ? 'gotowa' : 'jeszcze nie') }`;
/** Dok startowy: prośba o odlot, zrzut przy otwieraniu uchwytów, a potem złotą linią przez bramę nad kanał. Stery liczy `steryZlotej` na stronie co klatkę; wynik: prześwit w basenie, w bramie i nad kanałem, uderzenia, kadłub. */
async function odlot(ile, dopalacz) {
  const v = ile === 'W' ? 1e9 : Number(ile) || 300, plik = 'odlot' + (ile === 'W' ? '-W' : '') + (dopalacz ? '-dopalacz' : '');
  await js(`window.__koniecKadrow?.(); document.body.classList.remove('bez-hud'); h.kolizje.wyczysc(); h.ustaw({pauza:false,klawisze:[]}); return 1`); const st = await js('return h.dok.stan()'); if (st?.faza !== 'stoi') throw Error('okręt nie stoi w doku: ' + JSON.stringify(st));
  await js(`h.dok.akcja('dok.dok'); return 1`); let nr = 1, w = null; for (let i = 0; i < 300; i++) { w = await js(`await h.runFrames(6); const s=h.dok.stan(); return { faza: s?.faza ?? null, uchwyt: s?.uchwyt ?? 0 }`); if (nr === 1 && w.uchwyt < .6 && w.faza) { await screenshotPng(cdp, join(out, `${plik}-1.png`)); nr = 2; } if (!w.faza) break; } if (w.faza) throw Error('uchwyty nie puściły: ' + JSON.stringify(w));
  await js(`const stery=${steryZlotej}, L=${JSON.stringify(zlotaLinia(40).map((q) => q.map((x) => +x.toFixed(3))))}, R=${raport.swiat.R}, K=${raport.swiat.katR01}, O=2*Math.PI*R, W=window.__zlota={ trwa:true, q:null, linia:0, maks:0, basen:0, napis:false, od:performance.now(), przeswit:{ gniazdo:1e9, basen:1e9, brama:1e9, kanal:1e9 } };
    const klatka=()=>{ if(!W.trwa) return; const g=h.wnetrze.fiz.gracz, b=g.model.bodies[0], m=g.model.ramaM.R, p=h.kolizje.gdzie(), a=K-p.luk/R, T=[Math.sin(a),-Math.cos(a)], B=[Math.cos(a),Math.sin(a)], ps=Math.atan2(m[3],m[0])-a+Math.PI/2; let x=p.luk-${STOCZNIA_W.s}; x-=O*Math.round(x/O);
      W.q={ x, b:p.bok, z:p.z, psi:Math.atan2(Math.sin(ps),Math.cos(ps)), vx:b.vel.x*T[0]+b.vel.y*T[1], vb:b.vel.x*B[0]+b.vel.y*B[1], vz:b.vel.z, omega:b.angVel.z }; const s=stery(W.q,L,${v}); W.linia=Math.max(W.linia,s.odLinii); const vv=Math.hypot(W.q.vx,W.q.vb); W.maks=Math.max(W.maks,vv); if(W.q.b>${STOCZNIA_W.brama.b}) W.basen=Math.max(W.basen,vv); W.napis=W.napis||!!h.wnetrze.fiz.limitPredkosci; if(${!!dopalacz}&&W.q.x>-4800&&W.q.x<-3000) s.klawisze.push('ShiftLeft');
      if(s.koniec||g.zniszczony||performance.now()-W.od>150000){ W.trwa=false; W.koniec=s.koniec; W.czas=(performance.now()-W.od)/1000; h.ustaw({klawisze:[]}); return; } h.ustaw({klawisze:s.klawisze}); requestAnimationFrame(klatka); };
    const mierz=async()=>{ while(W.trwa){ const p=await h.kolizje.przeswit(), q=W.q, k=!q||q.x<-5600?'gniazdo':q.x<4600?'basen':q.b>1500?'brama':'kanal'; if(p) W.przeswit[k]=Math.min(W.przeswit[k],p.odstep); await h.runFrames(4); } }; klatka(); mierz(); return 1`);
  for (const x of [-4200, 1200, 4300, 5500, 6700]) { let q; for (let i = 0; i < 1200; i++) { q = await js('await h.runFrames(3); const W=window.__zlota; return { x: W.q.x, trwa: W.trwa }'); if (q.x > x || !q.trwa) break; } if (!q.trwa) break; await screenshotPng(cdp, join(out, `${plik}-${nr++}.png`)); }
  if (!await waitFor(cdp, '!window.__zlota.trwa', 160000)) throw Error('odlot się nie skończył'); await js('await h.runFrames(20);return 1'); await screenshotPng(cdp, join(out, `${plik}-${nr}.png`));
  const k = await js(`const W=window.__zlota, P={}; for (const k in W.przeswit) P[k]=W.przeswit[k]<1e8?Math.round(W.przeswit[k]):null; return { dolecial: !!W.koniec, czas: +W.czas.toFixed(1), maks: Math.round(W.maks), maksDoBramy: Math.round(W.basen), napisStoczni: W.napis, odLinii: Math.round(W.linia), przeswit: P, uderzenia: h.kolizje.uderzenia(3) }`); raport.odlot = { zadana: ile === 'W' ? 'W' : v, dopalacz: !!dopalacz, ...k, ...await js(STAN_OKRETU) }; zapisz(); console.log('odlot', JSON.stringify(raport.odlot)); (raport.odloty ??= []).push(raport.odlot); zapisz();
}
/** Powrót do gniazda: okręt staje `d` metrów przed początkiem gniazda i `b` obok jego osi, prosi o dok i czeka na uchwyty. */
async function powrot(d = 2600, b = 300) {
  await js(`window.__koniecKadrow?.(); document.body.classList.remove('bez-hud'); h.kolizje.wyczysc(); h.ustaw({pauza:false,klawisze:[]}); await h.dok.ustaw(2,${d},${b}); await h.runFrames(30); return 1`); const zgoda = await js(`return await h.dok.rozkaz('dok')`); if (!zgoda?.ok) throw Error('dok odmówił: ' + JSON.stringify(zgoda));
  let naj = 1e9, st = null, zrzut = false; const t0 = Date.now(); while (Date.now() - t0 < 150000) { st = await js(`await h.runFrames(8); const p=await h.kolizje.przeswit(), s=h.dok.stan(); return { p: p?.odstep ?? 1e9, faza: s?.faza ?? null, d: s?.odleglosc }`); naj = Math.min(naj, st.p); if (!zrzut && st.d < 420) { zrzut = true; await screenshotPng(cdp, join(out, 'powrot-1.png')); } if (st.faza === 'stoi' || !st.faza) break; }
  await js('await h.runFrames(30);return 1'); await screenshotPng(cdp, join(out, 'powrot-2.png')); raport.powrot = { od: [d, b], czas: +((Date.now() - t0) / 1000).toFixed(1), najmniejszyPrzeswit: Math.round(naj), uderzenia: await js('return h.kolizje.uderzenia(3)'), ...await js(STAN_OKRETU) }; zapisz(); console.log('powrot', JSON.stringify(raport.powrot));
}
/** Klawisz jak spod palca gracza (np. F9), z miejscem i stanem okrętu po chwili. */
async function klawisz(kod) {
  for (const type of ['keyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, code: kod, key: kod, windowsVirtualKeyCode: /^F\d+$/.test(kod) ? 111 + Number(kod.slice(1)) : kod.charCodeAt(kod.length - 1) });
  await js('await h.runFrames(60);return 1'); const w = await js(STAN_OKRETU); await screenshotPng(cdp, join(out, `klawisz-${kod}.png`)); (raport.klawisze ??= []).push({ kod, ...w }); zapisz(); console.log('klawisz', kod, JSON.stringify(w));
}
/** Lot przed siebie od obecnego miejsca, aż okręt minie `z` [m] albo skończy się czas: najmniejszy prześwit, uderzenia i trzy zrzuty po drodze. */
async function lot(z, sekundy) {
  const p0 = await js(`h.kolizje.wyczysc(); h.ustaw({pauza:false,klawisze:['KeyW']}); return h.kolizje.gdzie()`), t0 = Date.now(), kier = Math.sign(z - p0.z) || 1; let naj = 1e9, nr = 1, g = p0;
  while (Date.now() - t0 < sekundy * 1000) { const w = await js(`await h.runFrames(12); const p=await h.kolizje.przeswit(); return { g: h.kolizje.gdzie(), p: p?.odstep ?? 1e9 }`); g = w.g; naj = Math.min(naj, w.p); const f = (g.z - p0.z) / (z - p0.z); if (nr <= 3 && f > nr / 3.2) await screenshotPng(cdp, join(out, `lot-${nr++}.png`)); if ((g.z - z) * kier > 0) break; }
  const k = await js(`h.ustaw({klawisze:[]}); return { uderzenia: h.kolizje.uderzenia(3), v: h.wnetrze.fiz.gracz.model.bodies[0].vel }`); raport.lot = { od: p0, do: g, najmniejszyPrzeswit: Math.round(naj), dolecial: (g.z - z) * kier > 0, ...k }; zapisz(); console.log('lot', JSON.stringify(raport.lot));
}
/** Uderzenie: okręt w `luk bok z` [m] leci wzdłuż obwodu z prędkością `v` przez `s` sekund. */
async function uderzenie(luk, bok, z, v, s) {
  await js(`window.__koniecKadrow?.(); h.ustaw({pauza:false,klawisze:[]}); h.kolizje.wyczysc(); await h.kolizje.postaw({luk:${luk},bok:${bok},z:${z},kurs:0,v:${v}}); return 1`); const t0 = Date.now(); let nr = 1; while (Date.now() - t0 < s * 1000) { await js('await h.runFrames(6); return 1'); if (nr <= 3 && Date.now() - t0 > nr * s * 1000 / 3.4) await screenshotPng(cdp, join(out, `uderzenie-${nr++}.png`)); }
  const w = await js(`const u=h.kolizje.uderzenia(6), g=h.kolizje.gdzie(); return { gdzie: g, przebyl: Math.round(g.luk-(${luk})), uderzenia: u, stan: await h.kolizje.stan() }`); raport.uderzenie = w; zapisz(); console.log('uderzenie', JSON.stringify(w).slice(0, 1500)); if (!w.uderzenia.length) console.log('UWAGA: okręt w nic nie uderzył');
}
async function polecenie(linia) {
  const [co, ...r] = linia.split(' '), reszta = r.join(' ');
  if (co === 'przeladuj') return start(reszta || undefined);
  if (co === 'odlot') return odlot(...reszta.split(' '));
  if (co === 'powrot') return powrot(...(reszta ? reszta.split(' ').map(Number) : []));
  if (co === 'klawisz') return klawisz(reszta);
  if (co === 'js') return console.log(JSON.stringify(await js(reszta)));
  if (co === 'start') return miejsceStartu(reszta);
  if (co === 'lot') return lot(...reszta.split(' ').map(Number));
  if (co === 'uderzenie') return uderzenie(...reszta.split(' ').map(Number));
  if (co === 'pamiec') { const w = await js(`const m=performance.memory; return { stronaMB: m ? Math.round(m.usedJSHeapSize/1e6) : null, miastoMB: Math.round((h.ringSzeroki?.miasto?.()?.bajty??0)/1e6), stoczniaMB: Math.round((h.ringSzeroki?.stocznia?.()?.bajty??0)/1e6), pamiec: h.pamiec?.stan?.() }`); raport.pamiec = w; zapisz(); return console.log('pamięć', JSON.stringify(w)); }
  if (co === 'jazda') return jazda(reszta.split(',').map(Number));
  if (co === 'plynnosc') return plynnosc(...reszta.split(',').map(Number));
  if (co === 'powietrze') return js(`h.ringSzeroki.powietrze(${Number(reszta) || 0}); await h.runFrames(8); return 1`);
  if (co === 'kadr') { const [n, ...p] = r; return kadr(n, { ...KADRY[n], ...Object.fromEntries(p.map((q) => { const [a, b] = q.split('='); return [a, Number(b)]; })) }); }
  if (co === 'kadry' || co === 'pomiar') for (const n of r[0].split(',')) await kadr(r[1] ? `${n}-${r[1]}` : n, KADRY[n] ?? n, co === 'pomiar');
}
try {
  logi = await attachLogs(chrome);
  const vite = await startVite(5691); server = vite.server; baza = vite.base;
  await start();
  if (args.kadry) await polecenie((args.pomiar ? 'pomiar ' : 'kadry ') + args.kadry);
  if (args.jazda) await jazda(String(args.jazda).split(',').map(Number));
  if (args.sesja) {
    let nr = 0, cisza = Date.now();
    console.log('sesja czeka');
    while (Date.now() - cisza < 600000) {
      const linie = existsSync(args.sesja) ? readFileSync(args.sesja, 'utf8').split('\n').map((l) => l.trim()).filter(Boolean) : [];
      if (nr >= linie.length) { await sleep(400); continue; }
      const l = linie[nr++]; if (l === 'koniec') break;
      if (l.startsWith('#')) { console.log(l); continue; }
      console.log('>', l); const ile = logi.errors().length, potoki = async () => { try { return await js('const s=h.stats();return {n:s.pipelineSync,nazwy:s.pipelineSyncNazwy}'); } catch { return { n: 0, nazwy: [] }; } }, przed = await potoki();
      try { await polecenie(l); } catch (e) { console.log('BŁĄD', e.message.slice(0, 600)); }
      for (const b of logi.errors().slice(ile, ile + 5)) console.log('konsola:', String(b).slice(0, 700));
      const po = await potoki(), ilePotokow = po.n - przed.n; (raport.potoki ??= []).push([l, ilePotokow]); zapisz(); console.log(`potoki skompilowane w klatce: ${ilePotokow}${ilePotokow ? ' ' + JSON.stringify(po.nazwy).slice(-400) : ''}`);
      console.log('< gotowe'); cisza = Date.now();
    }
  }
  const s = await js('return h.stats()');
  raport.pipeline = s.pipelineSync; raport.nazwy = s.pipelineSyncNazwy; raport.bledy = [...new Set([...s.bledy, ...logi.errors()])];
  console.log('pipeline w klatce', s.pipelineSync, 'błędy', raport.bledy.length, raport.bledy.slice(0, 5).map((b) => String(b).slice(0, 500)), s.pipelineSync ? raport.nazwy : '');
  if (s.pipelineSync || raport.bledy.length) process.exitCode = 1;
} catch (e) {
  console.error(e.stack, logi?.errors().slice(0, 8)); process.exitCode = 1;
} finally {
  zapisz(); await chrome.close(); await server?.close();
}
