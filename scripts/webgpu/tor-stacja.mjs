// Stacja kolei ringu w PRAWDZIWEJ grze: podejście w kanale, zamówienie klawiszem U, kolejka, dokowanie, przejazd wyłączonym okrętem, rozruch,
// rezygnacja i okręt z priorytetem. Klawisze idą przez zdarzenia okna, tak jak u gracza.
//   node scripts/webgpu/tor-stacja.mjs [--uklad duzy|dzisiejszy] [--rozm 1920x1080] [--out .tmp/tor21/stacja] [--okret atlas|jacht-tn|…]
//     [--trasa obwod,miasto]   dokąd w scenach `dok` i `jazda`: do miasta B (bez wyboru) albo obwodem z powrotem przed Bramę (klawisz E); dwie trasy jadą po kolei
//     [--sceny dok,jazda,priorytet,rezygnacja,widoki,koniec,tablica,odbicia,powrot]   dok — zamówienie do gotowości, jazda — dalej aż do puszczenia w mieście B,
//                                                       widoki — wolna kamera nad wyrzutnią i pod nią (przebieg platform w kanale),
//                                                       koniec — ostatnie 20 km i odjazd pustej platformy (osobno, bo przestawia miejsce startu),
//                                                       tablica — krótko: lista celów znika na platformie i wraca po puszczeniu, podpisy ciał omijają znak rozjazdu,
//                                                       odbicia — światło kadłuba: w tych samych kadrach łuku i na stacji źródła gaszone po kolei,
//                                                       powrot — druga stacja, w mieście B: start przy wyjeździe z rampy, dokowanie i cała droga pod Bramę
//                                                       (sama albo po `jazda --trasa miasto`: wtedy okręt zawraca tam, gdzie go puściło; `--szybko 1` pomija widoki)
// Raport: fazy z czasami, zapowiedź czekania wobec prawdy, skoki kamery i okrętu klatka po klatce, czasy klatek, pipeline'y. Kod wyjścia 1: błąd
// strony albo konsoli, pipeline zbudowany w klatce, szarpnięcie kamery, okręt włączony w drodze albo wyłączony po puszczeniu.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), uklad = args.uklad || 'duzy', okret = args.okret || 'atlas', out = join(repo, args.out || `.tmp/tor21/stacja-${okret}`), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number);
const SCENY = String(args.sceny || 'dok,jazda,priorytet,rezygnacja').split(','), TRASY = String(args.trasa || 'miasto').split(',');
let OBWOD = false;
mkdirSync(out, { recursive: true });
// najpierw miejsce w kolejce Chrome, dopiero potem serwer: w godzinnej kolejce zdążyłby się zestarzeć
const chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome);
const { server, base } = await startVite(5740 + Math.floor(Math.random() * 40));
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 900) * 1000).unref();
const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));
const raport = { uklad, okret, rozm: [W, H], fazy: {}, przebiegi: {}, uwagi: [] };
let kod = 0;
const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };
const klawisz = (code, typ = 'keydown') => js(`window.dispatchEvent(new KeyboardEvent('${typ}', { code: '${code}', bubbles: true })); return 1`);
const stan = () => js(`const t = h.tor.stan(), k = t.kolejka; return { faza: k?.faza ?? null, przede: k?.przede, czas: k?.czas, droga: k?.droga, prio: t.priorytet, stan: t.stan, trzyma: t.trzyma, s: t.s, v: t.v, uchwyt: t.uchwyt, zostalo: t.zostalo, zasilanie: t.zasilanie, odl: k?.odleglosc, statki: k?.statki, plyta: k?.plyta, panel: h.tor.panel(), napis: t.napis, obraz: { brak: t.obraz?.brak, trojkaty: t.obraz?.trojkaty, rysunki: t.obraz?.rysunki }, sync: h.stats().pipelineSync }`);
let nr = 0;
async function zrzut(nazwa, opcje = {}) {
  await js(`h.ustaw({ pauza: true }); await h.runFrames(2); return 1`);
  const plik = join(out, `${String(nr++).padStart(2, '0')}-${nazwa}.png`), s = await stan();
  await screenshotPng(cdp, plik);
  if (!opcje.pauza) await js(`h.ustaw({ pauza: false }); return 1`);
  console.log(nazwa.padEnd(22), `faza ${s.faza} przed ${s.przede} czas ${s.czas?.toFixed(0)} v ${Math.round(s.v)} zasilanie ${s.zasilanie} panel „${s.panel?.stan ?? '–'}” ${s.napis.stan}`);
  if (s.obraz.brak) zle(`${nazwa}: przepełniona lista toru (${s.obraz.brak})`);
  return s;
}
/** Zapis każdej klatki: kamera, okręt, faza i czas klatki. */
const NAGRYWAJ = `const L = window.__klatki = []; let p = performance.now(); const G = h.wnetrze;
  const krok = () => { const q = performance.now(), t = G.fiz.torStan, c = G.kam.cam, r = G.okr3d.obrazGracza()?.rama.pos, k = G.kam, b = G.fiz.gracz?.model.bodies[0];
    if (t && r && !window.__stop) L.push([q, q - p, t.kolejka?.faza ?? (t.trzyma ? t.stan : '-'), k.az, k.kat, c.odleglosc, c.cel[0] - r[0] - G.u.X, c.cel[1] - r[1] - G.u.Y, c.cel[2] - r[2], G.fiz.gracz.shipPower.state, t.v, h.stats().klatka.cpuMs, Math.sqrt(b.vel.x ** 2 + b.vel.y ** 2 + b.vel.z ** 2), G.fiz.czas]);
    p = q; if (!window.__koniecNagrania) requestAnimationFrame(krok); };
  window.__koniecNagrania = false; requestAnimationFrame(krok); return 1;`;
const czekajNa = async (warunek, limit, co) => {
  const w = await js(`const t0 = performance.now(); while (performance.now() - t0 < ${limit * 1000}) { await h.runFrames(1); const t = h.wnetrze.fiz.torStan, k = t?.kolejka; if (${warunek}) return { ok: true, ms: performance.now() - t0 }; } return { ok: false };`, limit * 1000 + 60000);
  if (!w.ok) { const s = await stan(); zle(`${co}: nie doczekał po ${limit} s (faza ${s.faza}, przed ${s.przede}, stan ${s.stan}, zasilanie ${s.zasilanie})`); }
  return w;
};
const med = (a, q = .5) => { const b = [...a].sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * q))].toFixed(2) : null; };
const wolna = (az, kat, zoom, x = 0, y = 0, z = 0) => js(`h.kamera({ tryb: 'wolna' }); await h.runFrames(2); const T = h.tor.trasa(), a = T.kat - T.sStart / T.r, G = h.wnetrze, r = G.okr3d.obrazGracza().rama.pos;
  const cx = T.srodek.x + T.r * Math.cos(a) - G.u.X - r[0] + Math.sin(a) * ${x} + Math.cos(a) * ${y}, cy = T.srodek.y + T.r * Math.sin(a) - G.u.Y - r[1] - Math.cos(a) * ${x} + Math.sin(a) * ${y};
  h.kamera({ az: (a - Math.PI / 2) * 180 / Math.PI - 90 + ${az}, kat: ${kat}, zoom: ${zoom}, przes: [cx, cy, ${z} - r[2]] }); await h.runFrames(12); return 1`);

/** Wolna kamera przy pustej platformie: `az` 0 — zza niej, x w przód, y w lewo, z od osi szyny [m]. */
const przy = (az, kat, zoom, x, y, z) => js(`const G = h.wnetrze, T = h.tor.wnetrze().trasa, S = h.tor.trasa().srodek, p = G.fiz.torStan.pusta, w = T.pozaPustej(p ? p.s : T.sPustych, 0, {}), r = G.okr3d.obrazGracza().rama.pos, c = Math.cos(w.kurs), n = Math.sin(w.kurs);
  h.kamera({ tryb: 'wolna' }); h.kamera({ az: w.kurs * 180 / Math.PI - 90 + ${az}, kat: ${kat}, zoom: ${zoom}, przes: [S.x + w.x - G.u.X - r[0] + c * ${x} - n * ${y}, S.y + w.y - G.u.Y - r[1] + n * ${x} + c * ${y}, w.z + ${z} - r[2]] }); await h.runFrames(4); return 1`);

try {
  const t0 = Date.now(), swiat = uklad === 'dzisiejszy' ? 'ukladPlanet=dzisiejszy&planeta21=ring' : 'ukladPlanet=duzy';
  await cdp.send('Page.navigate', { url: `${base}/gra.html?${swiat}&torRingu=wlaczony&okretGracza=${okret}&podejscieC=${SCENY[0] === 'powrot' ? 'PALMA' : 'STACJA_BRAMY'}${args.query ? '&' + args.query : ''}` });
  for (;;) {
    const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null);
    if (s?.error) throw new Error('strona: ' + s.error);
    if (s?.ready) break;
    if (Date.now() - t0 > 400000) throw new Error('strona nie wstała');
    await sleep(500);
  }
  console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await js(`await h.runFrames(90); return 1`);
  const a = await zrzut('stacja');
  if (a.panel?.przyciski?.[0]?.akcja !== 'zamow' || a.trzyma) zle('na starcie panel nie pozwala zamówić: ' + JSON.stringify(a.panel));

  if (SCENY.includes('widoki')) {
    for (const [n, ...w] of [['widok-z-gory', 0, 8, .16, -400], ['widok-z-tylu', 0, 62, .13, -3500], ['widok-z-boku', 90, 72, .13, -2500, 0, -500], ['widok-pod-szyna', 20, 80, .22, -3200, 0, -900], ['widok-od-bramy', 180, 70, .16, 1500]]) { await wolna(...w); await sleep(500); await zrzut(n); }
    await js(`h.kamera({ tryb: 'zablokowana' }); await h.runFrames(30); return 1`);
  }

  for (const [nrTrasy, trasa] of TRASY.entries()) {
    OBWOD = trasa === 'obwod'; if (nrTrasy) { await klawisz('F9'); await klawisz('F9', 'keyup'); await sleep(3000); }
    if (SCENY.includes('dok') || SCENY.includes('jazda')) {
      await js(NAGRYWAJ); await js(`h.tor.cel('${OBWOD ? 'dookola' : 'PN'}'); return 1`);      // cel stacji wybiera się przed U, domyślnie Palma Nova
      await klawisz('KeyU'); await klawisz('KeyU', 'keyup'); await js('await h.runFrames(6); return 1');
      const z = await stan(); raport.zapowiedz = { przede: z.przede, czas: z.czas }; const tZ = Date.now();
      if (!z.faza) zle('zamówienie nie przeszło');
      await zrzut('zamowione');
      await czekajNa(`k?.statki.some((q) => q[5] > 200 && q[1] > t.kolejka.odleglosc * 0 + ${a.s ?? 0} + 900)`, 30, 'start pierwszego statku'); await zrzut('pierwszy-rusza');
      await czekajNa("k?.faza === 'naprowadza'", 80, 'naprowadzanie'); await js('await h.runFrames(100); return 1'); await zrzut('naprowadzanie');
      await czekajNa("k?.faza === 'opada'", 60, 'zejście'); await js('await h.runFrames(150); return 1'); await zrzut('schodzi');
      await czekajNa("k?.faza === 'wpina'", 20, 'wpięcie'); await js('await h.runFrames(50); return 1'); await zrzut('wpiecie');
      await czekajNa("k?.faza === 'gotowy'", 10, 'gotowość'); raport.fazy.gotowy = (Date.now() - tZ) / 1000; await js('await h.runFrames(20); return 1'); await zrzut('na-platformie');
      await czekajNa('k?.droga', 60, 'wolna droga'); raport.fazy.droga = (Date.now() - tZ) / 1000; await js('await h.runFrames(10); return 1'); const g = await zrzut('droga-wolna');
      if (g.zasilanie !== 0) zle(`na platformie okręt nie jest wyłączony (${g.zasilanie})`);
    }
    if (SCENY.includes('jazda')) {
      const tJ = Date.now(); await klawisz('KeyW'); await czekajNa("t.stan === 'jedzie' && t.v > 1500", 10, 'odjazd'); await klawisz('KeyW', 'keyup'); await zrzut('odjazd');
      const K = await js('return h.tor.trasa().krok'), sR = await js('return h.tor.trasa().sRozjazdu');
      if (sR) await czekajNa("t.wybor === 'zjazd'", 5, 'bez wyboru cel Palma Nova');
      if (sR && OBWOD) { await klawisz('KeyE'); await js('await h.runFrames(4); return 1'); await klawisz('KeyE', 'keyup'); await czekajNa("t.wybor === 'prosto'", 5, 'E wybiera drogę dookoła'); }
      const U = OBWOD ? await js('const O = h.tor.wnetrze().trasa.obwod; return { od: h.tor.wnetrze().trasa.koniecJazdy(1e12) - O.koniec, luk: O.uPowrotu, koniec: O.koniec }') : null;
      const kadry = OBWOD ? [['zejscie', 172 * K], ['kop', 245 * K], ['najszybciej', 700 * K], ['zwrotnica', sR - 12000], ['na-obwodzie', U.od + 40000], ['luk', U.od + 147000], ['wiraz', U.od + .35 * U.luk], ['pod-ringiem', U.od + .7 * U.luk], ['pas-powrotny', U.od + U.luk + 2e5], ['zjazd-a', U.od + U.koniec - 150000]] : [['zejscie', 172 * K], ['kop', 245 * K], ['najszybciej', 700 * K], ['portal-klif', 836 * K], ['portal-klif-blisko', 847 * K], ['tunel', 915 * K]];
      for (const [n, s0] of kadry) { await czekajNa(`t.s > ${s0}`, 60, n); const s = await zrzut(n); if (s.zasilanie !== 0) zle(`${n}: okręt nie jest wyłączony`); }
      await czekajNa('h.wnetrze.fiz.gracz.shipPower.state === 1', 40, 'rozruch'); await js('await h.runFrames(110); return 1'); await zrzut('rozruch');
      await js('await h.runFrames(130); return 1'); await zrzut('rozruch-2');
      await czekajNa('!t.trzyma', 20, 'puszczenie'); raport.fazy.jazda = (Date.now() - tJ) / 1000; const p = await zrzut('puszczony');
      if (p.zasilanie !== 2) zle(`po puszczeniu okręt nie pracuje (${p.zasilanie})`);
      const kres = await js(`return h.tor.wnetrze().trasa.koniecJazdy(${OBWOD ? 1e12 : 1.5e6})`);
      if (!(Math.abs(p.s - kres) < 5000)) zle(`zły koniec jazdy: s ${p.s}, ma być ${kres}`);
      await js(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); await h.runFrames(240); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); return 1`); await zrzut(OBWOD ? 'miasto-a' : 'miasto-b');
      if (OBWOD) { await sleep(14000); await js('h.ustaw({ pauza: true }); return 1'); await przy(200, 72, .16, 0, 0, -200); await zrzut('platforma-stoi', { pauza: true }); await przy(80, 66, .12, 0, 0, -400); await zrzut('platforma-stoi-z-boku', { pauza: true }); await js("h.kamera({ tryb: 'zablokowana' }); h.ustaw({ pauza: false }); return 1"); }
    }
    if (SCENY.includes('dok') || SCENY.includes('jazda')) {
      const L = await js('window.__koniecNagrania = true; return window.__klatki');
      let naj = { az: 0, kat: 0, odl: 0, cel: 0 }, gdzie = {};
      for (let i = 1; i < L.length; i++) {
        const [q, d, f] = L[i], p = L[i - 1], dt = Math.max(.001, L[i][13] - p[13]); if (d > 100 || !(L[i][13] > p[13]) || dt > .05) continue;
        const w = { az: Math.abs(Math.atan2(Math.sin((L[i][3] - p[3]) * Math.PI / 180), Math.cos((L[i][3] - p[3]) * Math.PI / 180))) * 57.3 / dt, kat: Math.abs(L[i][4] - p[4]) / dt, odl: Math.abs(L[i][5] / p[5] - 1) / dt, cel: Math.hypot(L[i][6] - p[6], L[i][7] - p[7], L[i][8] - p[8]) / dt };
        for (const k in w) if (w[k] > naj[k]) { naj[k] = w[k]; gdzie[k] = `${f} ${L[i][13].toFixed(1)}`; }
      }
      raport.kamera = { naj, gdzie }; raport.klatki = { ile: L.length, ms: med(L.map((x) => x[1])), ms95: med(L.map((x) => x[1]), .95), cpu: med(L.map((x) => x[11])) };
      console.log('kamera na sekundę:', JSON.stringify(raport.kamera), 'klatki', JSON.stringify(raport.klatki), 'fazy', JSON.stringify(raport.fazy), 'zapowiedź', JSON.stringify(raport.zapowiedz));
      if (naj.kat > 60 || naj.az > 60) zle(`kamera szarpie: ${JSON.stringify(raport.kamera)}`);
    }
    raport.przebiegi[trasa] = { fazy: { ...raport.fazy }, kamera: raport.kamera, klatki: raport.klatki, zapowiedz: raport.zapowiedz };
  }
  if (SCENY.includes('powrot')) {
    const U = await js('const w = h.tor.trasa(), T = h.tor.wnetrze().trasa, O = T.obwod; return { ...w.powrot, K: w.krok, rampa: w.sKorony - w.sRampy, klif: w.sKorony - w.sB, od: T.koniecJazdy(1e12) - O.koniec, uP: O.uPowrotu, kon: O.koniec }');
    // `x` w stronę rampy, `y` od planety, `z` od osi kanału [m od wierzchołka]; az 0 — patrzy w stronę rampy
    const naStacjiB = (az, kat, zoom, x = 0, y = 0, z = 0) => js(`const G = h.wnetrze, T = h.tor.wnetrze().trasa, S = h.tor.trasa().srodek, w = T.poza(${U.s0} + ${x}, ${y}, 0, {}, true), r = G.okr3d.obrazGracza().rama.pos;
      h.kamera({ tryb: 'wolna' }); await h.runFrames(2); h.kamera({ az: w.kurs * 180 / Math.PI - 90 + ${az}, kat: ${kat}, zoom: ${zoom}, przes: [S.x + w.x - G.u.X - r[0], S.y + w.y - G.u.Y - r[1], ${z} - r[2]] }); await h.runFrames(12); return 1`);
    const wKadr = () => js("h.kamera({ tryb: 'zablokowana' }); await h.runFrames(3); return 1");
    if (SCENY.includes('jazda')) {      // okręt puszczony na rampie leci 500 m/s: gracz hamuje i zamawia od razu, a platforma czeka, aż pusta zniknie pod dnem
      await klawisz('KeyS'); await czekajNa("(() => { const v = h.wnetrze.fiz.gracz.model.bodies[0].vel; return Math.sqrt(v.x * v.x + v.y * v.y) < 40; })()", 40, 'hamowanie w mieście B'); await klawisz('KeyS', 'keyup'); await czekajNa("k?.stacja === 'B'", 8, 'stacja B po puszczeniu');      // stacja zgłasza się 4 s po puszczeniu, a okręt zdąży wyhamować wcześniej
      const q = await zrzut('b-po-przyjezdzie'), p = await js('const t = h.wnetrze.fiz.torStan; return { stacja: t.kolejka?.stacja, strefa: t.kolejka?.wStrefie, odl: t.kolejka?.odleglosc, pusta: t.pusta }'); console.log('po przyjeździe:', JSON.stringify(p)); if (p.stacja !== 'B' || !p.strefa) zle('po przyjeździe okręt jest poza stacją B: ' + JSON.stringify(p)); if (q.droga && p.pusta) zle('droga wolna, choć szyną zjeżdża pusta platforma');
    }
    const b = await stan(); if (b.panel?.przyciski?.[0]?.akcja !== 'zamow') zle('w mieście B panel nie pozwala zamówić: ' + JSON.stringify(b.panel));
    await js(NAGRYWAJ); await klawisz('KeyU'); await klawisz('KeyU', 'keyup'); const tZ = Date.now(); await js('await h.runFrames(8); return 1'); const z = await zrzut('b-zamowione'); if (!z.faza) zle('w mieście B zamówienie nie przeszło');
    if (!args.szybko) { await js('h.ustaw({ pauza: true }); window.__stop = true; return 1'); for (const [n, ...w] of [['b-widok-z-tylu', 0, 66, .12, -1500, 0, -300], ['b-widok-od-rampy', 180, 64, .12, 1500, 0, -500], ['b-widok-z-boku', 80, 70, .09, 0, 0, -900], ['b-widok-z-gory', 0, 12, .1, 0]]) { await naStacjiB(...w); await zrzut(n, { pauza: true }); } await wKadr(); await js('h.ustaw({ pauza: false }); await h.runFrames(4); window.__stop = false; return 1'); }
    await czekajNa("k?.faza === 'naprowadza'", 140, 'naprowadzanie w mieście B'); await js('await h.runFrames(420); return 1'); await zrzut('b-naprowadzanie');
    await czekajNa("k?.faza === 'opada'", 60, 'zejście w mieście B'); await js('await h.runFrames(200); return 1'); await zrzut('b-schodzi');
    await czekajNa("k?.faza === 'gotowy'", 30, 'gotowość w mieście B'); raport.fazy.gotowyB = (Date.now() - tZ) / 1000; const g = await zrzut('b-gotowy'); if (g.zasilanie !== 0) zle('na platformie w mieście B okręt nie jest wyłączony');
    if (!args.szybko) { await js('h.ustaw({ pauza: true }); window.__stop = true; return 1'); for (const [n, ...w] of [['b-platforma-z-boku', 70, 68, .3, 300, 0, -200], ['b-platforma-z-przodu', 165, 70, .25, 600, 0, -250]]) { await naStacjiB(...w); await zrzut(n, { pauza: true }); } await wKadr(); await js('h.ustaw({ pauza: false }); await h.runFrames(4); window.__stop = false; return 1'); }
    await czekajNa('k?.droga', 60, 'wolna droga w mieście B'); raport.fazy.drogaB = (Date.now() - tZ) / 1000; const tJ = Date.now(); await klawisz('KeyW'); await czekajNa('t.v > 300', 10, 'odjazd z miasta B'); await klawisz('KeyW', 'keyup'); await zrzut('b-odjazd');
    const W = (w) => U.s0 + w, O = (u) => U.od + u, na = (n) => `(t.s >= ${n} || t.s < 1.5e8 && ${n} > 1.5e8)`;
    for (const [n, s0] of [['b-wierzcholek', W(1500)], ['b-rampa', W(4500)], ['b-pod-dno', W(9000)], ['b-tunel-poczatek', W(U.rampa + 5000)], ['b-tunel', W(120000)], ['b-przed-klifem', W(U.klif - 40000)], ['b-klif', W(U.klif - 8000)], ['b-za-klifem', W(U.klif + 3500)], ['b-most-1', W(U.wMostu + 9000)], ['b-most-2', W(U.wMostu + 20000)], ['b-most-3', W(U.wMostu + 33000)], ['b-most-4', W(U.wMostu + 46000)], ['b-pas', W(U.wPasa + 30000)], ['b-pas-szybko', W(U.koniec - 60000)]]) { await czekajNa(na(s0), 60, n); const s = await zrzut(n); if (s.zasilanie !== 0) zle(`${n}: okręt nie jest wyłączony`); }
    for (const [n, u] of [['b-wspolny', U.uP + 300000], ['b-zjazd-a', U.kon - 60000]]) { await czekajNa(`t.s < 1.5e8 && t.s > ${O(u)}`, 60, n); await zrzut(n); }
    await czekajNa('!t.trzyma', 40, 'puszczenie przed Bramą'); raport.fazy.jazdaB = (Date.now() - tJ) / 1000; const p = await zrzut('b-puszczony'); if (p.zasilanie !== 2) zle('po powrocie okręt nie pracuje'); if (!(Math.abs(p.s - O(U.kon)) < 5000)) zle('powrót kończy się w złym miejscu: ' + p.s);
    const L = await js('window.__koniecNagrania = true; return window.__klatki'), naj = { az: 0, kat: 0, odl: 0 }, gdzie = {};
    for (let i = 1; i < L.length; i++) { const [, d, f] = L[i], q = L[i - 1], dt = L[i][13] - q[13]; if (d > 100 || !(dt > 0) || dt > .05) continue; const w = { az: Math.abs(Math.atan2(Math.sin((L[i][3] - q[3]) * Math.PI / 180), Math.cos((L[i][3] - q[3]) * Math.PI / 180))) * 57.3 / dt, kat: Math.abs(L[i][4] - q[4]) / dt, odl: Math.abs(L[i][5] / q[5] - 1) / dt }; for (const k in w) if (w[k] > naj[k]) { naj[k] = w[k]; gdzie[k] = `${f} ${L[i][13].toFixed(1)}`; } }
    raport.kameraB = { naj, gdzie, ms: med(L.map((x) => x[1])), ms95: med(L.map((x) => x[1]), .95) }; console.log('powrót: kamera na sekundę', JSON.stringify(raport.kameraB), 'fazy', JSON.stringify(raport.fazy)); if (naj.kat > 60 || naj.az > 60) zle('kamera szarpie w drodze z miasta B: ' + JSON.stringify(raport.kameraB));
    await js(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' })); await h.runFrames(200); window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' })); return 1`); await zrzut('b-miasto-a');
  }

  if (SCENY.includes('koniec')) {
    // koniec jazdy: okręt puszczony przy Koronie, a pusta platforma zjeżdża szyną pod kanał. W każdej chwili kadr gracza, spojrzenie wstecz i widok z boku.
    await js("await h.tor.przestaw(993); await h.runFrames(60); return 1"); await klawisz('KeyW'); if (await js('return h.tor.trasa().sRozjazdu')) await js("await h.tor.kierunek('zjazd'); return 1");
    await czekajNa('t.pusta', 40, 'puszczenie'); await klawisz('KeyW', 'keyup'); const t0 = await js('return h.wnetrze.fiz.czas');
    for (const chwila of [.3, 1.6, 3.2, 6, 11, 17, 23, 28, 36]) {
      await js(`while (h.wnetrze.fiz.czas - ${t0} < ${chwila}) await h.runFrames(1); h.ustaw({ pauza: true }); await h.runFrames(2); return 1`);
      const nazwa = 'koniec-' + String(chwila).replace('.', '_'); await zrzut(nazwa + '-gracz', { pauza: true });
      await przy(180, 74, .16, 0, 0, -300); await zrzut(nazwa + '-od-przodu', { pauza: true });
      await przy(75, 66, .13, 0, 0, -600); await zrzut(nazwa + '-z-boku', { pauza: true });
      await js("h.kamera({ tryb: 'zablokowana' }); await h.runFrames(2); h.ustaw({ pauza: false }); return 1");
    }
    const p = await js('return h.wnetrze.fiz.torStan.pusta'); console.log('pusta platforma po 36 s:', JSON.stringify(p));
    await klawisz('F9'); await klawisz('F9', 'keyup'); await sleep(2500);
  }

  if (SCENY.includes('tablica')) {
    const HUD = `const el = document.getElementById('naped-panel'), z = document.getElementById('tor-rozjazd'), S = h.interfejs.stan().ciala.strefy.slice(9), N = h.interfejs.napisy().filter((n) => !/^[◎▭]/.test(n.txt));
      const q = { lista: !!el && getComputedStyle(el).display !== 'none', znak: !!z && !z.hidden, strefy: S, na: N.filter((n) => S.some((r) => r.x1 > r.x0 && n.x0 < r.x1 && n.x1 > r.x0 && n.y0 < r.y1 && n.y1 > r.y0)).map((n) => n.txt) };`;
    const hud = () => js(HUD + ' return q;'), lista = async (ma, gdzie) => { await sleep(300); const q = await hud(); if (q.lista !== ma) zle(`${gdzie}: lista celów ${q.lista ? 'widoczna' : 'schowana'}`); return q; };
    await zrzut('tablica-stacja'); await lista(true, 'stacja');
    await js("await h.tor.przestaw(735); await h.tor.kierunek('prosto'); await h.runFrames(60); return 1"); await lista(false, 'platforma czeka'); await zrzut('tablica-czeka');
    await klawisz('KeyW'); await czekajNa('h.tor.rozjazd().widac > .9', 30, 'znak rozjazdu'); const z = await hud(); await zrzut('tablica-znak'); await klawisz('KeyW', 'keyup');
    if (z.strefy.length !== 4 || !z.strefy.slice(0, 2).every((r) => r.x1 > r.x0)) zle('strefy toru: ' + JSON.stringify(z.strefy));
    const w = await js(`const w = { klatek: 0, zZnakiem: 0, na: {} }, U = h.tor.wnetrze().trasa, t0 = performance.now(), od = U.koniecJazdy(1e12) - U.obwod.koniec; while (h.wnetrze.fiz.torStan.s < od + 147000 && performance.now() - t0 < 60000) { await h.runFrames(1); ${HUD} w.klatek++; if (q.znak) w.zZnakiem++; for (const n of q.na) w.na[n] = (w.na[n] ?? 0) + 1; } return w;`);
    console.log('podpisy na tablicy i napisie toru:', JSON.stringify(w)); if (Object.keys(w.na).length) zle('podpisy na tablicy: ' + JSON.stringify(w.na)); if (!w.zZnakiem) zle('znaku nie było w żadnej klatce');
    await zrzut('tablica-luk'); const po = await hud(); if (po.znak || po.strefy[1].x1 > 0) zle('znak zajmuje miejsce po rozjeździe: ' + JSON.stringify(po));
    await js("await h.tor.przestaw(993); await h.runFrames(60); await h.tor.kierunek('zjazd'); return 1"); await klawisz('KeyW'); await czekajNa('!t.trzyma', 40, 'puszczenie'); await klawisz('KeyW', 'keyup'); await lista(true, 'po puszczeniu'); await zrzut('tablica-puszczony');
    raport.tablica = { znak: z, przejazd: w };
  }

  if (SCENY.includes('odbicia')) {
    // Kadr stoi w pauzie, a źródła światła kadłuba gasną po kolei. `dawne` — poświata planety bez granicy jasności tarczy.
    const ust = (n) => js(`const S = (await import('/src/3d/tor21/pedObraz21.js')).SILY, D = (await import('/src/3d/okretySzkielet/swiatloKadluba.js')).SWIATLO_KADLUBA_DOMYSLNE; window.__sily ??= { ...S };
      const o = ${JSON.stringify(n)}; h.swiatlo.ustaw({ nastawy: { granicaPoswiaty: 1, poswiata: D.poswiata, klucz: D.klucz, envOdb: D.envOdb, envRozpr: D.envRozpr, sufitPolysku: D.sufitPolysku, sufitKrawedzi: D.sufitKrawedzi, ...o } }); for (const k in S) S[k] = o.ped === 0 ? 0 : window.__sily[k]; await h.runFrames(5); return 1`);
    const W0 = { dawne: { granicaPoswiaty: 1e4 }, nowe: {} }, W1 = { ...W0, 'dawne-bez-planety': { poswiata: 0 }, 'dawne-bez-slonca': { granicaPoswiaty: 1e4, klucz: 0 }, 'dawne-bez-nieba': { granicaPoswiaty: 1e4, envOdb: 0, envRozpr: 0 }, 'dawne-bez-pedu': { granicaPoswiaty: 1e4, ped: 0 }, 'nowe-przygaszone': { envOdb: .84, sufitPolysku: .143, sufitKrawedzi: .6 } };
    const seria = async (n, w) => { await js("document.body.classList.add('bez-hud'); h.ustaw({ pauza: true }); await h.runFrames(3); return 1"); for (const k in w) { await ust(w[k]); await zrzut(`${n}-${k}`, { pauza: true }); } await ust({}); };
    for (const az of [0, 90, 180, 270]) { await js(`h.kamera({ tryb: 'wolna' }); h.kamera({ az: ${az}, kat: 48, zoom: .62, przes: [0, 0, 0] }); await h.runFrames(6); return 1`); await seria('stacja-' + az, W0); }
    await js("h.kamera({ tryb: 'zablokowana' }); h.ustaw({ pauza: false }); await h.tor.przestaw(735); await h.tor.kierunek('prosto'); await h.runFrames(60); return 1"); await klawisz('KeyW');
    const od = await js('const U = h.tor.wnetrze().trasa; return U.koniecJazdy(1e12) - U.obwod.koniec');
    for (const km of String(args.km || '75,105,147,180,225,285,345,400').split(',').map(Number)) { await czekajNa(`t.s > ${od + km * 1000}`, 60, km + ' km'); await seria('km' + km, km === 147 ? W1 : { nowe: {}, 'nowe-przygaszone': W1['nowe-przygaszone'] }); await js('h.ustaw({ pauza: false }); return 1'); }
    await klawisz('KeyW', 'keyup'); await js("document.body.classList.remove('bez-hud'); return 1");
  }

  if (SCENY.includes('priorytet')) {
    await klawisz('F9'); await klawisz('F9', 'keyup'); await js("h.przelaczniki.ustaw('reputacjaKolei', 'dobra'); await h.runFrames(90); return 1"); await sleep(1500);
    const b = await zrzut('priorytet-panel'); if (okret !== 'jacht-tn' && b.panel?.wiersze.find((w) => w[0] === 'Priorytet')?.[1] !== 'wojskowy, ruch ustępuje') zle('panel nie mówi o priorytecie: ' + JSON.stringify(b.panel));
    await klawisz('KeyU'); await klawisz('KeyU', 'keyup'); const tP = Date.now();
    await js('await h.runFrames(240); return 1'); await zrzut('ruch-ustepuje');
    await czekajNa("k?.faza === 'gotowy' && k.droga", 60, 'gotowość z priorytetem'); raport.fazy.priorytet = (Date.now() - tP) / 1000; const c = await zrzut('priorytet-gotowy'); console.log('priorytet: gotowy po', raport.fazy.priorytet.toFixed(0), 's');
    if (!c.prio && okret !== 'jacht-tn') zle('migawka bez priorytetu');
  }
  if (SCENY.includes('rezygnacja')) {
    if (!SCENY.includes('priorytet')) { if (SCENY.includes('jazda')) { await klawisz('F9'); await klawisz('F9', 'keyup'); await sleep(2500); } await klawisz('KeyU'); await klawisz('KeyU', 'keyup'); await czekajNa("k?.faza === 'gotowy'", 90, 'gotowość'); }
    await klawisz('KeyU'); await klawisz('KeyU', 'keyup'); await czekajNa("k?.faza === 'unosi'", 12, 'uniesienie'); await js('await h.runFrames(100); return 1'); await zrzut('rezygnacja');
    await czekajNa('!k?.faza', 10, 'oddanie sterów'); await sleep(2500); const s = await zrzut('po-rezygnacji'); if (s.zasilanie !== 2) zle('po rezygnacji okręt nie pracuje'); if (s.panel?.przyciski?.[0]?.akcja !== 'zamow') zle('po rezygnacji nie można zamówić');
    await sleep(6000); await zrzut('platforma-odjezdza');
  }
  const k = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }'); raport.koniec = k;
  if (k.sync) zle(`pipeline'y w biegu: ${k.sync} ${JSON.stringify(k.nazwy).slice(0, 400)}`); for (const b of k.bledy) zle('strona: ' + b.slice(0, 400));
  for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 400));
} catch (e) { zle(String(e?.stack || e)); for (const l of logi.errors().slice(0, 12)) console.log('konsola:', String(l).slice(0, 500)); console.log('ostatnie wpisy:', JSON.stringify((logi.lines ?? logi.all?.() ?? []).slice?.(-12) ?? null).slice(0, 2500)); console.log('strona:', await js('return { gra: !!h, tekst: document.body.innerText.slice(0, 400) }', 8000).then(JSON.stringify).catch((q) => String(q).slice(0, 200))); }
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', out); process.exit(kod);
