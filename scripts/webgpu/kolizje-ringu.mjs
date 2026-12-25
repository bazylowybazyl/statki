// Kolizje w ringu w PRAWDZIWEJ grze: ściany ringu i statki w kanale, klawiszami gracza.
//   node scripts/webgpu/kolizje-ringu.mjs [--okret atlas|supercapital-tn|supercapital-mars|jacht-tn] [--rozm 1920x1080] [--out .tmp/kolizje/gra-<okret>] [--query …]
//     [--sceny otarcie,brama,obrot,wieza,ksztalt,statek,dok,napedy,zapadlisko,widoki,przelot,wylaczone,tor,zblizka]
// otarcie — burta kanału pod małym kątem; brama — bramą G środkiem do kanału i czołem w ścianę obok wlotu; obrot — pełny obrót na osi kanału; wieza — lot w wieżę nad
// miastem; ksztalt — lewy brzeg miasta przy starcie: lot przez wycięty pokład, czołem w wąski mur i w wieżę na rogu, dolot do bramy G0004 między wielkimi wieżami; statek — zejście na szlak frachtowców i czołowe zderzenie; dok — automat R01 i odlot, potem prośba o dok znad murów portu i rezygnacja w locie; napedy — O w burtę, O z kosmosu ku ringowi, TRAVEL TO spod burty; zapadlisko — Palma Nova w dół i z powrotem; widoki — miejsca, w których obraz dostał nową
// ścianę albo pole się zmieniło (końce tarasu, pokład hali C, M03, rampa i stacja w mieście B, ujście, grobla), wolną kamerą; przelot — 30 s kanałem, czasy klatek i kroku fizyki z kolizjami i bez; wylaczone — F2 „Kolizje w ringu” wyłączone na żywo, okręt przelatuje przez burtę, a
// włączone z powrotem w ścianie wyprowadzają go na zewnątrz; tor — druga gra z torem: przejazd do miasta B i obwód z powrotem nad kolejką statków.
// zblizka (osobno) — czołem we frachtowiec, w ścianę i otarcie burty, wolną kamerą z boku.
// Zrzuty w chwili uderzenia i po nim, raport.json. Kod wyjścia 1: błąd strony albo konsoli, pipeline zbudowany w klatce, dotknięta ściana tam, gdzie droga jest wolna,
// brak uderzenia tam, gdzie stoi ściana, pole niezbudowane. Chrome czeka na swoją kolej w kolejce całego komputera.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
import { czekajNaMiejsceChrome } from '../../dema/rdzen-cdp.js';

const args = parseArgs(), okret = args.okret || 'atlas', out = join(repo, args.out || `.tmp/kolizje/gra-${okret}`), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number);
const SCENY = String(args.sceny || 'otarcie,brama,obrot,wieza,ksztalt,statek,dok,napedy,zapadlisko,widoki,przelot,wylaczone,tor').split(','), LUK = 200000;
mkdirSync(out, { recursive: true });
process.env.HULLFALL_CHROME_MAX ??= '1'; await czekajNaMiejsceChrome('kolizje-ringu: miejsce przed serwerem');
const { server, base } = await startVite(5900 + Math.floor(Math.random() * 40));
const chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome);
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 1200) * 1000).unref();
const js = async (w, t = 180000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));
const raport = { okret, rozm: [W, H], sceny: {}, klatki: {}, uwagi: [] }; let kod = 0, nr = 0;
const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };
const med = (a, q = .5) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * q))].toFixed(3) : null; };

/** Klawisze trzymane przez `s` sekund świata; koniec wcześniej, gdy `koniec` (wyrażenie w stronie: U — uderzenia tej sceny, p — miejsce w osiach ringu). */
const lec = (s, klawisze = [], koniec = 'false') => js(`h.ustaw({ klawisze: ${JSON.stringify(klawisze)} }); const f = h.wnetrze.fiz, t0 = f.czas; let i = 0; while (f.czas - t0 < ${s} && i++ < 60000) { await h.runFrames(1); const U = h.kolizje.uderzenia(200), p = h.kolizje.gdzie(); if (${koniec}) break; } h.ustaw({ klawisze: [] }); return f.czas - t0`, (s * 6 + 60) * 1000);
/** Świat od nowa i okręt w osiach ringu. */
const start = (m) => js(`h.ustaw({ klawisze: [], pauza: false }); h.kamera({ tryb: 'zablokowana' }); await h.reset(); await h.kolizje.postaw(${JSON.stringify(m)}); h.kolizje.wyczysc(); await h.runFrames(20); return 1`);
const stan = () => js(`const g = h.wnetrze.fiz.gracz, b = g.model.bodies[0].vel, s = await h.kolizje.stan(), p = await h.kolizje.przeswit(); return { gdzie: h.kolizje.gdzie(), v: Math.hypot(b.x, b.y, b.z), belki: g.zerwLicz, plyty: g.stan.licz.oderwane, zginal: g.zniszczony, uderzen: s.uderzen, przeswit: p?.odstep ?? null, ringMs: s.ringMs, ruch: h.ruchRingu?.stan?.() ?? null }`);
async function zrzut(nazwa) { await js('h.ustaw({ pauza: true }); await h.runFrames(2); return 1'); const plik = join(out, `${String(nr++).padStart(2, '0')}-${nazwa}.png`); await screenshotPng(cdp, plik); await js('h.ustaw({ pauza: false }); return 1'); return plik; }
const ile = (s) => s.uderzen.udar + s.uderzen.zgniot + s.uderzen.tarcie;
/** Wynik sceny: `ma` — 'nic' (droga wolna), 'sciana' (ma być uderzenie) albo null. */
async function koniec(nazwa, ma) { const s = await stan(); raport.sceny[nazwa] = s; console.log(nazwa.padEnd(20), JSON.stringify({ ...s, ruch: undefined })); if (ma === 'nic' && (ile(s) || s.belki || s.plyty)) zle(`${nazwa}: okręt dotknął ściany na wolnej drodze ${JSON.stringify(s.uderzen)}`); if (ma === 'sciana' && !ile(s)) zle(`${nazwa}: okręt nie uderzył w ścianę`); return s; }
async function otworz(q) {
  const t0 = Date.now(); await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy&okretGracza=${okret}${q}${args.query ? '&' + args.query : ''}` }); await sleep(1500);
  for (;;) { const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null); if (s?.error) throw new Error('strona: ' + s.error); if (s?.ready) break; if (Date.now() - t0 > 420000) throw new Error('strona nie wstała'); await sleep(500); }
  const s = await js('await h.runFrames(60); return h.kolizje.stan()'); console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s, pole ringu ${JSON.stringify(s.czasy)}`); raport.wczytanie = s.czasy; if (!s.dziala || !s.rdzen?.dziala) zle('ściany ringu nie działają: ' + JSON.stringify(s)); if (!s.rdzen?.ruch) zle('ruch w ringu nie działa');
}
/** Czasy klatek, karty i kroku fizyki przez `s` sekund lotu. */
const pomiar = async (nazwa, s, klawisze) => {
  const w = await js(`h.ustaw({ klawisze: ${JSON.stringify(klawisze)} }); const C = h.wnetrze.Core3D, f = h.wnetrze.fiz, a = [], g = [], k = [], r = [], q = [], c = [], t0 = performance.now(), n0 = f.stat.kroki; let b = -1; while (performance.now() - t0 < ${s * 1000}) { const t = performance.now(); await h.runFrames(1); a.push(performance.now() - t); g.push((C.gpuFrameMs || 0) + (C.gpuComputeMs || 0)); c.push(h.stats().klatka.cpuMs); if (f.stat.kroki !== b) { b = f.stat.kroki; k.push(f.stat.fizMs); r.push(f.stat.ringMs || 0); q.push(f.stat.ruchRinguMs || 0); } } h.ustaw({ klawisze: [] }); return { a, g, k, r, q, c, tempo: (f.stat.kroki - n0) / (${s} * 60) }`, (s + 60) * 1000);
  const o = raport.klatki[nazwa] = { klatek: w.a.length, ms: med(w.a), ms99: med(w.a, .99), cpu: med(w.c), gpu: med(w.g), gpu95: med(w.g, .95), krok: med(w.k), krok95: med(w.k, .95), krokMaks: med(w.k, 1), sciany: med(w.r), sciany95: med(w.r, .95), ruch: med(w.q), ruch95: med(w.q, .95), tempoSwiata: +w.tempo.toFixed(3) }; console.log('pomiar ' + nazwa, JSON.stringify(o)); if (o.tempoSwiata < .97) zle(`${nazwa}: świat zwolnił do ${o.tempoSwiata}`);
};
const klawisz = (k) => js(`for (const t of ['keydown', 'keyup']) { window.dispatchEvent(new KeyboardEvent(t, { code: '${k}', bubbles: true })); await h.runFrames(2); } return 1`);
/** Wolna kamera z `oko` na `cel`, oba [przęsło, bok, z]; okręt stoi w kanale siedem przęseł dalej, żeby nie zasłaniał. */
async function widok(nazwa, oko, cel) {
  await js(`h.ustaw({ pauza: false, klawisze: [] }); const { u, kam: k } = h.wnetrze, st = h.stocznia.stan(), o = st.orbita, c = st.srodekRingu, pkt = ([n, b, z]) => { const a = o.kat - n * o.krok / o.r, r = o.r + b; return [c.x + r * Math.cos(a), c.y + r * Math.sin(a), z]; };
    await h.kolizje.postaw({ luk: ${oko[0] - 7} * o.krok }); await h.runFrames(10); const E = pkt(${JSON.stringify(oko)}), T = pkt(${JSON.stringify(cel)}), d = E.map((v, i) => v - T[i]), L = Math.hypot(...d), p = h.wnetrze.okr3d.obrazGracza().rama.pos;
    h.kamera({ tryb: 'wolna' }); if (k.ring) k.ring.podglad = false; k.zoomMin = Math.min(k.zoomMin, 1e-4);
    h.kamera({ az: Math.atan2(d[0], -d[1]) * 180 / Math.PI, kat: Math.acos(d[2] / L) * 180 / Math.PI, zoom: k.viewH / (2 * L * Math.tan(25 * Math.PI / 180)) / Math.exp((k.bitwa?.log || 0) + (k.ring?.log || 0)), przes: [T[0] - u.X - p[0], T[1] - u.Y - p[1], T[2] - p[2]] }); await h.runFrames(10); return 1`);
  await sleep(3000); await zrzut('widok-' + nazwa); await js("h.kamera({ tryb: 'zablokowana' }); return 1");
}
/** Wolna kamera przy okręcie gracza: oko i cel w osiach ringu od środka okrętu [wzdłuż, bok, z], m. */
const przyOkrecie = (oko, cel) => js(`const { kam: k } = h.wnetrze, o = h.stocznia.stan().orbita, a = o.kat - h.kolizje.gdzie().luk / o.r, c = Math.cos(a), s = Math.sin(a), na = ([w, b, z]) => [s * w + c * b, -c * w + s * b, z], E = na(${JSON.stringify(oko)}), T = na(${JSON.stringify(cel)}), d = E.map((v, i) => v - T[i]), L = Math.hypot(...d);
  h.kamera({ tryb: 'wolna' }); if (k.ring) k.ring.podglad = false; k.zoomMin = Math.min(k.zoomMin, 1e-4); h.kamera({ az: Math.atan2(d[0], -d[1]) * 180 / Math.PI, kat: Math.acos(d[2] / L) * 180 / Math.PI, zoom: k.viewH / (2 * L * Math.tan(25 * Math.PI / 180)) / Math.exp((k.bitwa?.log || 0) + (k.ring?.log || 0)), przes: T }); return 1`);
const S = {
  async zblizka() {
    // czołem we frachtowiec, z boku: statek jest tak blisko, że nie zdąży ustąpić
    await start({ luk: LUK, bok: 0, z: -900 }); await lec(1); const q = await js("const g = h.kolizje.gdzie(); return h.ruchRingu.statki(12000).filter((s) => s.id === 'frachtowiec' && Math.abs(s.bok + 705) < 60 && s.s > g.luk).sort((a, b) => a.s - b.s)[0] ?? null");
    if (!q) zle('zblizka: nie ma frachtowca w kanale'); else {
      await js(`h.ustaw({ klawisze: ['KeyW'] }); await h.kolizje.postaw({ luk: ${q.s} - 285 * .3 - 254 - 1500, bok: ${q.bok}, z: ${q.z}, kurs: 0, v: 400 }); h.kolizje.wyczysc(); return 1`); await przyOkrecie([1500, 2300, 1300], [1000, 0, 0]);
      // kule ognia czekają w kolejce tylko po dużym statku
      const t = await lec(4, ['KeyW'], 'h.ruchRingu.stan().kolejka > 0'); await zrzut('fracht-uderzenie'); for (const [n, dt] of [['wybuch-1', .15], ['wybuch-2', .3], ['wybuch-3', .5], ['po', 1]]) { await lec(dt); await zrzut('fracht-' + n); } console.log('frachtowiec po', t.toFixed(2), 's', JSON.stringify((await koniec('czołem we frachtowiec', null)).ruch));
    }
    // czołem w ścianę obok bramy G, z boku
    const b = await js("const M = await import('/src/game/ringStocznia/bramy21.js'); return M.lukBramy21(h.stocznia.stan().orbita, 3)");
    await start({ luk: b + 2300, bok: 16600, kurs: -90, v: 500 }); await przyOkrecie([-2300, 600, 900], [0, -900, 0]); await lec(8, ['KeyW'], 'U.length > 0'); await zrzut('sciana-uderzenie'); await lec(.4, ['KeyW']); await zrzut('sciana-zgniot'); await lec(1.5); await zrzut('sciana-po'); await koniec('czołem w ścianę, z boku', 'sciana');
    // otarcie burty, z góry i z tyłu
    await start({ luk: LUK, bok: 850, z: -1300, kurs: 5, v: 300 }); await przyOkrecie([-1700, -1300, 900], [200, 200, 0]); await lec(12, ['KeyW'], 'U.length > 2'); await zrzut('burta-otarcie'); await lec(1, ['KeyW']); await zrzut('burta-slizg'); await koniec('otarcie z bliska', 'sciana'); await js("h.kamera({ tryb: 'zablokowana' }); return 1");
  },
  async otarcie() { await start({ luk: LUK, bok: 800, z: -1300, kurs: 8, v: 260 }); await lec(12, ['KeyW'], 'U.length > 2'); await zrzut('otarcie'); await lec(4, ['KeyW']); await zrzut('otarcie-dalej'); const s = await koniec('otarcie', 'sciana'); if (s.gdzie.bok > 1300) zle(`otarcie: okręt za ścianą, bok ${s.gdzie.bok.toFixed(0)}`); },
  async brama() {
    const s = await js("const M = await import('/src/game/ringStocznia/bramy21.js'); return M.lukBramy21(h.stocznia.stan().orbita, 3)");
    await start({ luk: s, bok: 15500, kurs: -90, v: 300 }); await lec(12, ['KeyW']); await zrzut('brama-srodkiem'); await lec(14, ['KeyW']); await koniec('brama środkiem', 'nic');
    await start({ luk: s + 2300, bok: 17500, kurs: -90, v: 400 }); await lec(14, ['KeyW'], 'U.length > 0'); await zrzut('brama-uderzenie'); await lec(1.2, ['KeyW']); await zrzut('brama-zgniot'); await lec(4); await zrzut('brama-po'); await koniec('czołem obok bramy', 'sciana');
  },
  async obrot() { await start({ luk: LUK }); await lec(9, ['KeyA']); await zrzut('obrot'); await lec(16, ['KeyA']); await koniec('obrót na osi', 'nic'); await start({ luk: LUK, bok: 1000, z: -1300 }); await lec(8, ['KeyA'], 'U.length > 3'); await zrzut('obrot-przy-burcie'); await lec(6, ['KeyA']); await koniec('obrót przy burcie', null); },
  async wieza() { await start({ luk: -28950, bok: -8500, z: 160, v: 350 }); await zrzut('wieza-dolot'); await lec(12, ['KeyW'], 'U.length > 0'); await zrzut('wieza-uderzenie'); await lec(1.5, ['KeyW']); await zrzut('wieza-zgniot'); await lec(3); await koniec('wieża', 'sciana'); },
  async ksztalt() {
    const K = await js('return h.stocznia.stan().orbita.krok'), W = await js("return h.wieze21?.wieze?.() ?? null"); if (!W?.length) zle('ksztalt: gra nie ma wież'); const w = (id) => W?.find((q) => q.id === id) ?? { s: 72 * K, bok: 9572 };
    await start({ luk: 63 * K, bok: 9000, z: -1500, v: 300 }); await lec(2, ['KeyW']); await zrzut('wyciecie'); await lec(6, ['KeyW']); await koniec('lot przez wycięty pokład', 'nic');
    await start({ luk: 66 * K, bok: 9600, z: -1950, kurs: -90, v: 320 }); await lec(1, ['KeyW']); await zrzut('mur-dolot'); await lec(12, ['KeyW'], 'U.length > 0'); await zrzut('mur-uderzenie'); await lec(2); await zrzut('mur-po'); let s = await koniec('czołem w wąski mur', 'sciana'); if (s.gdzie.bok < 6200) zle('mur: okręt za ścianą, bok ' + s.gdzie.bok.toFixed(0));
    const r = w('R72'); await start({ luk: r.s, bok: r.bok + 4200, z: -900, kurs: -90, v: 320 }); await lec(1, ['KeyW']); await zrzut('wieza-rog-dolot'); await lec(14, ['KeyW'], 'U.length > 0'); await zrzut('wieza-rog-uderzenie'); await lec(3); await zrzut('wieza-rog-po'); s = await koniec('czołem w wielką wieżę', 'sciana'); if (s.gdzie.bok < r.bok + 700) zle('wieża: okręt w baszcie, bok ' + s.gdzie.bok.toFixed(0));
    const b = await js("const M = await import('/src/game/ringStocznia/bramy21.js'); return M.lukBramy21(h.stocznia.stan().orbita, 3)"); await start({ luk: b, bok: 26000, kurs: -90, v: 420 }); await lec(3, ['KeyW']); await zrzut('dolot-26'); await lec(9, ['KeyW']); await zrzut('dolot-21'); await lec(9, ['KeyW']); await zrzut('dolot-16'); await koniec('dolot między wieżami bramy', 'nic');
    await start({ luk: 121000, bok: 0, v: 300 }); await lec(5, ['KeyW']); await zrzut('kanal-121'); await lec(20, ['KeyW']); await zrzut('kanal-127'); await start({ luk: 163000, bok: 0, kurs: 180, v: 300 }); await lec(5, ['KeyW']); await zrzut('kanal-163-wstecz'); await koniec('kanałem obok wąskiego muru', 'nic');
  },
  async statek() {
    await start({ luk: LUK, bok: -705, z: -350 }); await lec(12, ['KeyF']); await zrzut('ustepowanie'); await lec(10); await koniec('zejście na szlak', 'nic');
    await start({ luk: LUK, bok: -705, z: -1110, kurs: 180, v: 320 }); await js('window.__roz = h.ruchRingu.stan().rozbite; return 1'); await lec(20, ['KeyW'], 'h.ruchRingu.stan().rozbite > window.__roz'); await sleep(120); await zrzut('zderzenie-ze-statkiem'); await lec(.6); await zrzut('zderzenie-wybuch'); const s = await koniec('czołem w ruch', null); console.log('statki', JSON.stringify(s.ruch));
  },
  async dok() {
    if (!(await js("return !!h.dok && h.dok.miejsca()?.length > 0"))) return zle('dok: brak stanowisk'); await js('await h.reset(); await h.dok.ustaw(0, 12500); h.kolizje.wyczysc(); await h.runFrames(30); return 1');
    await js("for (const t of ['keydown', 'keyup']) { window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyI', bubbles: true })); await h.runFrames(2); } return 1"); await lec(9); await zrzut('dok-wlot');
    const ok = await js("const t = performance.now(); while (performance.now() - t < 90000) { await h.runFrames(1); if (h.dok.stan()?.faza === 'stoi') return true; } return false", 120000); if (!ok) zle('dok: okręt nie stanął w uchwytach'); await zrzut('dok-stoi');
    await js("for (const t of ['keydown', 'keyup']) { window.dispatchEvent(new KeyboardEvent(t, { code: 'KeyI', bubbles: true })); await h.runFrames(2); } return 1"); await lec(16); await lec(10, ['KeyW']); await zrzut('dok-odlot'); await koniec('dok', 'nic');
    // znad murów portu, najgorsze miejsce strefy: rezygnacja w locie ma oddać stery w wolnym miejscu
    await start({ luk: 4105, bok: 8561, z: 950, kurs: 0 }); await klawisz('KeyI'); await lec(3.3); await zrzut('dok-nad-murami'); await klawisz('KeyI'); await lec(10); const s = await koniec('dok, rezygnacja nad murami', 'nic'); if (!(s.przeswit > 0) || s.v > 15) zle(`dok: po rezygnacji prześwit ${s.przeswit} m, prędkość ${s.v.toFixed(0)}`);
  },
  async napedy() {
    await start({ luk: LUK, z: -900, kurs: 90 }); await js('await h.naped.hiper(); return 1'); await lec(1.5); await zrzut('hiper-w-burte'); await lec(5); let s = await koniec('hipercruise w burtę', 'nic'); if (Math.abs(s.gdzie.bok) > 600) zle(`hipercruise w burtę: ruszył, bok ${s.gdzie.bok.toFixed(0)}`);
    await start({ luk: LUK, bok: 60000, kurs: -90 }); await js('await h.naped.hiper(); return 1'); await lec(45); await zrzut('hiper-przed-ringiem'); s = await koniec('hipercruise ku ringowi', 'nic'); /* nad wolnym pokładem między dokami droga jest otwarta, więc okręt staje dopiero nad kanałem, przed ścianą miasta */ if (s.gdzie.bok < -1250 || s.gdzie.bok > 25000 || s.v > 15) zle(`hipercruise ku ringowi: bok ${s.gdzie.bok.toFixed(0)}, prędkość ${s.v.toFixed(0)}`);
    await start({ luk: LUK, bok: 800, z: -1200 }); const cel = await js("const c = h.naped.cele(), q = c.find((v) => /mars/i.test(v.id)) ?? c[c.length - 1]; await h.naped.lec(q.id); return q.id"); await lec(5); await zrzut('travel-odsuwa'); await lec(20); s = await koniec('TRAVEL TO spod burty: ' + cel, null); if (ile(s)) zle(`TRAVEL TO spod burty: uderzenia w ścianę ${JSON.stringify(s.uderzen)}`); await js('await h.naped.przerwij(); return 1');
  },
  async widoki() {
    for (const [n, oko, cel] of [['taras-hala-od', [21.6, -2600, 100], [21, -4100, -640]], ['taras-hala-do', [30.25, -2600, 100], [31, -4100, -640]], ['taras-R01', [9.3, -2700, 100], [10, -4500, -640]], ['poklad-hali', [20.8, 3900, -100], [21.6, 3900, -950]], ['m03-frachtowiec', [13.2, 300, -500], [14, -1290, -1190]]]) await widok(n, oko, cel);
    // miasto B: szlaki statków unoszą się nad obudowę rampy, obok stacja przy Koronie (tylko z torem)
    if (await js('return !!h.tor?.trasa?.()')) for (const [n, oko, cel] of [['rampa-statki', [995.2, -300, 500], [1003, -500, -500]], ['stacja-b', [1008.6, 700, 500], [1004, 0, -250]], ['stacja-b-bok', [1003.4, -1250, 300], [1005, 0, -500]]]) await widok(n, oko, cel);
    if (await js('return !!h.miastoB?.stan?.()')) for (const [n, oko, cel] of [['ujscie-wschod', [1010.4, 500, -300], [1011.2, -1800, -760]], ['grobla', [1005.2, 200, 700], [1006.2, -2160, -450]], ['tarasy-na-scianie', [1009, -9000, 4200], [1009.45, -13000, 3600]]]) await widok(n, oko, cel);
  },
  async zapadlisko() {
    if (!(await js('return !!h.miastoB?.stan?.()'))) return zle('Zapadlisko: nie ma Palma Nova'); const na = (x, g, hh, k) => js(`await h.reset(); const U = h.miastoB.wnetrze().uklad, p = U.naRing(${x}, ${g}, ${hh}, {}), r = h.wnetrze.kam.ring; if (r) r.start = { x: U.srodekRingu.x + p.x, y: U.srodekRingu.y + p.y }; await h.miastoB.postaw(${x}, ${g}, ${hh}, ${k}); h.kolizje.wyczysc(); await h.runFrames(20); return 1`);
    await na(9900, -2160, 300, 90); await lec(6, ['KeyW']); await zrzut('zapadlisko-wlot'); await lec(6, ['KeyS']); await koniec('Zapadlisko, wlot', 'nic'); await na(9900, -1750, 300, 0); await lec(34, ['KeyF']); await zrzut('zapadlisko-dno'); await lec(20, ['KeyR']); await koniec('Zapadlisko, w dół i z powrotem', 'nic');
    await na(1500, 2700, 520, 0); await lec(18, ['KeyF']); await zrzut('laguna'); await koniec('laguna', 'nic');
  },
  async przelot() { for (const wl of [true, false, true]) { await js(`h.kolizje.ustaw(${wl}); await h.runFrames(30); return 1`); await start({ luk: 150000, v: 300 }); await pomiar(`przelot ${wl ? 'z kolizjami' : 'bez kolizji'}${raport.klatki['przelot z kolizjami'] && wl ? ' (2)' : ''}`, wl ? 30 : 15, ['KeyW']); if (wl) await koniec('przelot kanałem', 'nic'); } await zrzut('przelot'); },
  async wylaczone() { await js('h.kolizje.ustaw(false); await h.runFrames(30); return 1'); await start({ luk: LUK, bok: 800, z: -1300, kurs: 90, v: 300 }); await lec(6, ['KeyW']); const s = await koniec('wyłączone', 'nic'); if (s.gdzie.bok < 1900) zle(`wyłączone: okręt nie przeleciał przez burtę, bok ${s.gdzie.bok.toFixed(0)}`); await lec(12, ['KeyS'], "(() => { const b = h.wnetrze.fiz.gracz.model.bodies[0].vel; return b.x * b.x + b.y * b.y < 900; })()");      // stoi: rozpędzony po wyjściu z jednej ściany wpadałby w następną
    await js('h.kolizje.ustaw(true); await h.runFrames(30); return 1'); const k = await js('return h.kolizje.stan()'); if (!k.rdzen?.dziala) zle('po włączeniu ściany nie wróciły');
    await zrzut('wlaczone-w-scianie'); await lec(8); const w = await koniec('włączone w ścianie', null); await zrzut('wyprowadzony'); if (!(w.przeswit > -1) || w.belki || w.plyty) zle(`włączone w ścianie: prześwit ${w.przeswit} m, belek ${w.belki}, płyt ${w.plyty}`); },
  async tor() {
    await otworz('&torRingu=wlaczony&podejscieC=TOR'); await js('h.kolizje.wyczysc(); await h.tor.start(); await h.runFrames(30); return 1'); await js("return h.tor.kierunek('zjazd')"); await js("window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); await h.runFrames(30); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); return 1");
    const ok = await js("const t = performance.now(); while (performance.now() - t < 150000) { await h.runFrames(1); const s = h.wnetrze.fiz.torStan; if (s && !s.trzyma) return true; } return false", 180000); if (!ok) zle('tor: okręt nie dojechał do miasta B'); await zrzut('tor-puszczony'); await lec(12, ['KeyW']); await zrzut('tor-miasto-b'); await koniec('tor', 'nic');
    // obwód: puszczony za Bramą przelatuje nad kolejką statków do wyrzutni i wraca na płaszczyznę gry
    await js('await h.reset(); await h.tor.start(); h.kolizje.wyczysc(); await h.runFrames(30); return 1'); await js("return h.tor.kierunek('prosto')"); await klawisz('KeyW');
    const wrocil = await js("const t = performance.now(); while (performance.now() - t < 150000) { await h.runFrames(1); const s = h.wnetrze.fiz.torStan; if (s && !s.trzyma) return true; } return false", 180000); if (!wrocil) zle('obwód: okręt nie wrócił'); await lec(18, ['KeyW']); await zrzut('obwod-nad-kolejka'); await lec(25, ['KeyW']); await zrzut('obwod-po'); await koniec('powrót z obwodu', 'nic');
  }
};
/** Błędy strony, konsoli i pipeline'y od otwarcia strony: przed zmianą strony (tor) i na końcu. */
async function kontrola(co) { const k = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }'); if (k.sync) zle(`${co}: pipeline'y w biegu: ${k.sync} ${JSON.stringify(k.nazwy).slice(0, 400)}`); for (const b of k.bledy) zle(`${co}, strona: ` + b.slice(0, 500)); }
try {
  if (SCENY.some((s) => s !== 'tor')) { await otworz(''); await zrzut('start'); for (const s of SCENY) if (s !== 'tor' && S[s]) { console.log('--- ' + s); try { await S[s](); } catch (e) { zle(`${s}: ${e?.message ?? e}`); } } await kontrola('gra'); }
  if (SCENY.includes('tor')) { console.log('--- tor'); await S.tor(); await kontrola('gra z torem'); }
  for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 500));
} catch (e) { zle(String(e?.stack || e)); try { await screenshotPng(cdp, join(out, 'blad.png')); } catch { /* */ } }
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1)); await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', out); process.exit(kod);
