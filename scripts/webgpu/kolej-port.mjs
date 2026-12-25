// Szybka kolej w mieście A w PRAWDZIWEJ grze, klawiszami gracza: nowa gra zaczyna się przed bramą G0001, okręt wlatuje, U wzywa platformę, stacja PORT go sadza, W rusza, zjazd pod pokład,
// tunel, odkryty tor, Palma Nova, a stamtąd z powrotem do kanału przy porcie R01. Osobno wezwania z odcinków M2 i M5.
//   node scripts/webgpu/kolej-port.mjs [--okrety custos,atlas:port+m5] [--sceny port,powrot,m2,m5,odmowa] [--rozm 1920x1080] [--out .tmp/tor21/kolej-port] [--cel PN|dookola] [--limit 1500] [--query nazwa=wartość]
//     port    wlot bramą → wezwanie → dokowanie → W → jazda do końca (z `--cel dookola` od razu z powrotem do portu)
//     powrot  po `port` do Palma Nova: stacja na rampie, cel „port”, cała droga do kanału przy porcie
//     m2, m5  okręt postawiony w kanale na km 112 i 224 (M5 rufą ku Bramie), wezwanie, dokowanie i zjazd do odkrytego toru
//     odmowa  U tam, gdzie platforma nie podjedzie (nad dokiem, nad halą, przy dworcu, poza ringiem): powód i odległość w panelu
// Po dwukropku stoją sceny tylko dla tego okrętu. Każdy okręt to osobne wczytanie gry, wszystkie w jednym miejscu kolejki Chrome. Zrzuty idą z pauzy, więc nie psują pomiarów.
// Raport: czasy faz, najszybszy obrót kadru i największy obrót w jednej klatce z miejscem, czasy klatek, pipeline'y w biegu, błędy. Kod wyjścia 1: błąd strony albo konsoli, pipeline w klatce,
// skok kamery, okręt włączony w drodze albo wyłączony po oddaniu sterów, platforma nie przyjechała, brak podpowiedzi U na ekranie.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';

const args = parseArgs(), OKRETY = String(args.okrety || args.okret || 'custos,atlas').split(','), WSZYSTKIE = String(args.sceny || 'port,powrot,m2,m5,odmowa').split(','), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number), CEL = args.cel || 'PN';
const out = join(repo, args.out || '.tmp/tor21/kolej-port'); mkdirSync(out, { recursive: true });
/** [°/s] sufit obrotu kadru z umowy (obwód i most kładą się na burtę i mają własny), [°] najwięcej w jednej klatce 60 kl./s. */
const TEMPO = 27, TEMPO_LUKU = 70, KLATKA = 3.2;
const chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome);
const { server, base } = await startVite(5790 + Math.floor(Math.random() * 40));
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 1500) * 1000).unref();
const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));
const raport = { rozm: [W, H], okrety: {}, uwagi: [] }; let kod = 0, okret = '', nr = 0;
const zle = (t) => { raport.uwagi.push(`${okret}: ${t}`); console.log(`!! ${okret}: ${t}`); kod = 1; };
const klawisz = (code, typ = 'keydown') => js(`window.dispatchEvent(new KeyboardEvent('${typ}', { code: '${code}', bubbles: true })); return 1`);
const stuknij = async (code) => { await klawisz(code); await js('await h.runFrames(3); return 1'); await klawisz(code, 'keyup'); await js('await h.runFrames(8); return 1'); };
const stan = () => js(`const t = h.tor.stan(), k = t.kolejka, T = h.tor.trasa(), m = h.tor.okret(), el = document.getElementById('kolej-ringu'); return { faza: k?.faza ?? null, stacja: k?.stacja ?? null, przede: k?.przede, czas: k?.czas, droga: k?.droga, wolno: k?.wezwanie?.wolno, powod: k?.wezwanie?.powod,
  strefa: k?.wStrefie, trzyma: t.trzyma, s: t.s, v: t.v, cel: t.cel, wyjscie: t.wyjscie, zasilanie: t.zasilanie, okret: m, panel: h.tor.panel(), tekst: el && !el.hidden ? el.innerText.replace(/\\s+/g, ' ') : '', znacznik: h.tor.znacznik(), odmowa: h.tor.odmowa(), napis: t.napis, brak: t.obraz?.brak, trojkaty: t.obraz?.trojkaty }`);
async function zrzut(nazwa) {
  await js('window.__stop = true; h.ustaw({ pauza: true }); await h.runFrames(2); return 1'); const s = await stan(), plik = join(out, `${okret}-${String(nr++).padStart(2, '0')}-${nazwa}.png`); await screenshotPng(cdp, plik); await js('h.ustaw({ pauza: false }); await h.runFrames(3); window.__stop = false; window.__przerwa = true; return 1');      // w pauzie kamera dogania, a zegar gry stoi: tych klatek pomiar nie liczy
  console.log(`${okret} ${nazwa}`.padEnd(30), `km ${(s.okret.s / 1000).toFixed(1)} faza ${s.faza} v ${Math.round(s.v ?? 0)} zasilanie ${s.zasilanie} | ${s.tekst || s.napis?.stan || ''}`); if (s.brak) zle(`${nazwa}: przepełniona lista toru (${s.brak})`); return s;
}
/** Kadr w pauzie z miejsca, na które nikt nie patrzy: oko i cel w osiach ringu [m od R01, bok, z]. */
async function zrzutZ(nazwa, oko, cel) {
  await js(`window.__stop = true; h.ustaw({ pauza: true }); const { kam: k } = h.wnetrze, o = h.stocznia.stan().orbita, m = h.tor.okret(), T = h.tor.trasaCzysta(), t = h.wnetrze.fiz.torStan, z0 = h.wnetrze.okr3d.obrazGracza().rama.pos[2], sO = t.trzyma ? T.sRingu(t.s) : m.s, a = o.kat - sO / o.r, c = Math.cos(a), s = Math.sin(a), na = ([w, b, z]) => { const l = w - sO, e = b - (t.trzyma ? 0 : m.bok); return [s * l + c * e, -c * l + s * e, z - z0]; }, E = na(${JSON.stringify(oko)}), C = na(${JSON.stringify(cel)}), d = E.map((v, i) => v - C[i]), L = Math.hypot(...d);
    h.kamera({ tryb: 'wolna' }); if (k.ring) k.ring.podglad = false; k.zoomMin = Math.min(k.zoomMin, 1e-4); h.kamera({ az: Math.atan2(d[0], -d[1]) * 180 / Math.PI, kat: Math.acos(d[2] / L) * 180 / Math.PI, zoom: k.viewH / (2 * L * Math.tan(25 * Math.PI / 180)) / Math.exp((k.bitwa?.log || 0) + (k.ring?.log || 0)), przes: C }); await h.runFrames(12); return 1`);
  await screenshotPng(cdp, join(out, `${okret}-${String(nr++).padStart(2, '0')}-${nazwa}.png`)); await js("h.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] }); await h.runFrames(4); h.ustaw({ pauza: false }); await h.runFrames(3); window.__stop = false; window.__przerwa = true; return 1"); console.log(`${okret} ${nazwa}`);
}
const czekajNa = async (warunek, limit, co) => {
  const w = await js(`const t0 = performance.now(); while (performance.now() - t0 < ${limit * 1000}) { await h.runFrames(1); const t = h.wnetrze.fiz.torStan, k = t?.kolejka, T = window.__T ??= h.tor.trasaCzysta(), sr = t?.trzyma ? T.sRingu(t.s) : NaN, nr = t?.trzyma ? Math.floor((t.s + 5e7) / 1e8) : -1; if (${warunek}) return { ok: true, t: h.wnetrze.fiz.czas }; } return { ok: false, t: h.wnetrze.fiz.czas };`, limit * 1000 + 60000);
  if (!w.ok) { const s = await stan(); zle(`${co}: nie doczekał po ${limit} s (faza ${s.faza}, przed ${s.przede}, s ${s.s}, zasilanie ${s.zasilanie})`); } return w;
};
/** Zapis każdej klatki: osie kamery, okręt w kadrze, faza, miejsce. */
const NAGRYWAJ = `const L = window.__klatki = []; let p = performance.now(); const G = h.wnetrze;
  const krok = () => { const q = performance.now(), t = G.fiz.torStan, c = G.kam.cam, r = G.okr3d.obrazGracza()?.rama.pos; if (r && !window.__stop) { if (window.__przerwa) { L.push(null); window.__przerwa = false; } L.push([q / 1000, q - p, ...c.przod, ...c.gora, c.odleglosc, t?.kolejka?.faza ?? (t?.trzyma ? t.stan : '-'), t?.trzyma ? t.s : NaN, c.cel[0] - r[0] - G.u.X, c.cel[1] - r[1] - G.u.Y, c.cel[2] - r[2], G.fiz.gracz.shipPower.state, h.stats().klatka.cpuMs]); }
    p = q; if (!window.__koniecNagrania) requestAnimationFrame(krok); }; window.__koniecNagrania = false; requestAnimationFrame(krok); return 1;`;
const med = (a, q = .5) => { const b = [...a].sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * q))].toFixed(2) : null; };
async function pomiar(co) {
  const L = await js('window.__koniecNagrania = true; return window.__klatki'), naj = { tempo: 0, luk: 0, klatka: 0, odl: 0 }, gdzie = {}, kat = (a, b, o) => Math.acos(Math.max(-1, Math.min(1, a[o] * b[o] + a[o + 1] * b[o + 1] + a[o + 2] * b[o + 2]))) * 57.2958;
  const miejsce = (q) => `${q[9]} ${Number.isFinite(q[10]) ? (q[10] / 1000).toFixed(1) : ''}`, wpisz = (k, v, q) => { if (v > naj[k]) { naj[k] = +v.toFixed(2); gdzie[k] = miejsce(q); } };
  let j = 0; for (let i = 1; i < L.length; i++) {
    const q = L[i], p = L[i - 1]; if (!q || !p) { j = i + (q ? 0 : 1); continue; } if (q[1] < 60 && q[0] - p[0] < .05) wpisz('klatka', Math.max(kat(p, q, 2), kat(p, q, 5)), q);
    while (q[0] - L[j][0] > .3) j++; const a = L[j], dt = q[0] - a[0]; if (dt < .15 || dt > .4) continue;      // okno 0,3 s zegara ściennego: tyle widzi gracz, także gdy fizyka nie nadąża
    const nrS = Math.floor((q[10] + 5e7) / 1e8), luk = nrS === 1 || nrS === 2 || nrS === 4; wpisz(luk ? 'luk' : 'tempo', Math.max(kat(a, q, 2), kat(a, q, 5)) / dt, q); wpisz('odl', Math.abs(Math.log(q[8] / a[8])) / dt, q);
  }
  const w = { naj, gdzie, klatek: L.length, ...(() => { const K = L.filter(Boolean), ms = K.map((q) => q[1]); return { ms: med(ms), ms95: med(ms, .95), ms99: med(ms, .99), najdluzsza: med(ms, 1), dlugich: ms.filter((q) => q > 33).length, zaciecia: [...K].sort((a, b) => b[1] - a[1]).slice(0, 6).map((q) => `${q[1].toFixed(0)} ms: ${miejsce(q)}`), cpu: med(K.map((q) => q[15])) }; })() }; raport.okrety[okret][co] = { ...raport.okrety[okret][co], kamera: w }; console.log(`${okret} ${co}: kamera i klatki`, JSON.stringify(w));
  if (naj.tempo > TEMPO || naj.luk > TEMPO_LUKU || naj.klatka > KLATKA) zle(`${co}: kamera szarpie ${JSON.stringify(naj)} ${JSON.stringify(gdzie)}`);
}
/** Pilot narzędzia trzyma klawisze W / S / A / D: leci w osiach ringu dziobem pod kątem `kat` [°] od kierunku ku Bramie, dopóki `koniec` (JS z `m` — okręt, `k` — kolejka) nie jest prawdą. */
const lec = (kat, v, koniec, limit) => js(`const T0 = performance.now(), wcisniete = {}, ustaw = (c, wl) => { if (!!wcisniete[c] === wl) return; wcisniete[c] = wl; window.dispatchEvent(new KeyboardEvent(wl ? 'keydown' : 'keyup', { code: c, bubbles: true })); }; let ok = false, pk = NaN;
  while (performance.now() - T0 < ${limit * 1000}) { await h.runFrames(1); const m = h.tor.okret(), k = h.wnetrze.fiz.torStan?.kolejka, b = h.wnetrze.fiz.gracz.model.bodies[0].vel, pr = Math.hypot(b.x, b.y); if (${koniec}) { ok = true; break; }
    const d = Math.atan2(Math.sin(${kat} / 57.2958 - m.kat), Math.cos(${kat} / 57.2958 - m.kat)), w = Number.isNaN(pk) ? 0 : (m.kat - pk) * 60, e = d - .8 * w; pk = m.kat; ustaw('KeyA', e > .06); ustaw('KeyD', e < -.06); ustaw('KeyW', pr < ${v} && Math.abs(d) < .5); ustaw('KeyS', pr > ${v} * 1.3 + 20); }
  for (const c of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) ustaw(c, false); return { ok, m: h.tor.okret(), s: (performance.now() - T0) / 1000 };`, limit * 1000 + 30000);

/** Czy stuknięcie E zmienia cel jazdy: ma go zmieniać tylko wtedy, gdy okręt prowadzi stacja. */
const celPoE = async (co, kiedy, ma) => { const przed = await js('return h.tor.cel()'); await stuknij('KeyE'); const po = await js('return h.tor.cel()'); if ((przed.A !== po.A) !== ma) zle(`${co}, ${kiedy}: E ${ma ? 'nie zmieniło' : 'zmieniło'} cel (${przed.A} → ${po.A})`); };
/** Od wezwania do gotowości. `co` — nazwa przebiegu, `kadry` — czy robić zrzuty faz. */
async function zadokuj(co, kadry = true) {
  const R = raport.okrety[okret][co] = {}, a = await stan(), z = (n) => (kadry ? zrzut(`${co}-${n}`) : stan()); if (a.panel?.przyciski?.[0]?.akcja !== 'zamow' || !/U/.test(a.tekst)) zle(`${co}: panel nie mówi, że U wzywa platformę: „${a.tekst}”`); R.cele = a.panel?.cele;
  // E w wolnym locie to lot w bok, cel zmienia dopiero pod prowadzeniem stacji
  if (co === 'port') await celPoE(co, 'przed zamówieniem', false);
  await js(NAGRYWAJ); const t0 = await js('return h.wnetrze.fiz.czas'); await stuknij('KeyU'); const w = await z('wezwana'); if (!w.faza) { zle(`${co}: wezwanie nie przeszło (${w.powod})`); return false; } R.stacja = w.stacja; R.zapowiedz = w.czas; R.przede = w.przede;
  await czekajNa("k?.faza === 'naprowadza'", 100, `${co}: naprowadzanie`); if (co === 'port') { await celPoE(co, 'pod prowadzeniem stacji', true); await celPoE(co, 'z powrotem', true); } await js('await h.runFrames(150); return 1'); await z('naprowadza'); await czekajNa("k?.winda && k.winda[2] > .25 && k.winda[2] < .9 || k?.faza === 'opada'", 60, `${co}: winda`); if (kadry) await z('winda');
  await czekajNa("k?.faza === 'opada'", 60, `${co}: zejście`); await js('await h.runFrames(160); return 1'); await z('schodzi'); await czekajNa("k?.faza === 'gotowy' && k.droga", 90, `${co}: gotowość`); await js('await h.runFrames(30); return 1'); R.gotowy = +((await js('return h.wnetrze.fiz.czas')) - t0).toFixed(1);
  const g = await z('gotowy'); if (g.zasilanie !== 0) zle(`${co}: na platformie okręt nie jest wyłączony (${g.zasilanie})`); if (!/W/.test(g.tekst)) zle(`${co}: panel nie mówi, że W rusza: „${g.tekst}”`); return true;
}
const rusz = async () => { await klawisz('KeyW'); await czekajNa('t.trzyma && t.v > 60', 12, 'odjazd'); await klawisz('KeyW', 'keyup'); };

try {
  for (const wpis of OKRETY) {
    const [nazwa, swoje] = wpis.split(':'), SCENY = new Set(swoje ? swoje.split('+') : WSZYSTKIE); okret = nazwa; nr = 0; const R = raport.okrety[okret] = {}, t0 = Date.now(); await cdp.send('Page.navigate', { url: `${base}/gra.html?okretGracza=${okret}${args.query ? '&' + args.query : ''}` });
    for (;;) { const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null); if (s?.error) throw new Error('strona: ' + s.error); if (s?.ready) break; if (Date.now() - t0 > 400000) throw new Error('strona nie wstała'); await sleep(500); }
    R.wczytanie = +((Date.now() - t0) / 1000).toFixed(0); console.log(`${okret}: gra gotowa po ${R.wczytanie} s`); await js('await h.runFrames(120); return 1');

    if (SCENY.has('port')) {
      const p = await zrzut('start'); if (p.trzyma) zle('nowa gra zaczyna się na platformie'); if (!p.znacznik.jest) zle('na starcie nie widać znacznika kolei');
      // przez bramę prosto do środka kanału, potem skręt ku Bramie: tak leci ktoś, kto pierwszy raz widzi ring
      const w = await lec(-90, 330, 'm.bok < 3200', 90); if (!w.ok) zle('okręt nie wleciał bramą: ' + JSON.stringify(w)); R.wlot = +w.s.toFixed(0); await zrzut('brama'); const q = await lec(-90, 260, 'm.bok < 900', 60); if (!q.ok) zle('okręt nie doleciał do osi kanału'); await zrzut('w-kanale');
      const n = await lec(0, 120, 'Math.abs(m.kat) < .35', 40); if (!n.ok) zle('okręt nie skręcił ku Bramie'); await zrzut('po-skrecie');
      if (await zadokuj('port')) {
        if (CEL !== 'PN') { await js(`h.tor.cel('${CEL}'); await h.runFrames(10); return 1`); await zrzut('port-inny-cel'); }
        await rusz(); const tJ = await js('return h.wnetrze.fiz.czas'), D = await js('const T = h.tor.trasaCzysta(), q = T.siec.stacje[0], d = q.dane; return { wykop: d.wykop, portal: d.portal, K: T.o.krok, zwr: T.sRozjazdu, sB: T.sB, uKomory: T.siec.glowny.s0 }');
        const kadry = [['wykop', `sr > ${D.wykop[0]}`], ['portal', `sr > ${D.portal[0]} - 900`], ['rura', `sr > ${D.portal[1]} + 3500`], ['komora', `sr > ${D.portal[1]} + 15000`], ['tor-glowny', 'nr === 3'], ['tunel', `sr > 160000`], ['przed-brama', `sr > ${156 * D.K}`], ['za-brama', `nr === 0 && sr > ${163 * D.K}`], ['pas-fabryczny', `sr > ${330 * D.K}`], ['najszybciej', `sr > ${690 * D.K}`]];
        kadry.push(...(CEL === 'PN' ? [['klif', `sr > ${D.sB} - 45000`], ['tunel-b', `sr > ${D.sB} + 60000`]] : [['wiraz', 'nr === 1 && t.s > 1e8 + 150000'], ['pas-powrotny', 'nr === 1 && t.s > 1e8 + 700000'], ['most-do-portu', 'nr === 4 && t.s > 4e8 + 12000'], ['powrot-tunel', 'nr === 4 && sr < 200000'], ['rampa-portu', 'nr === 4 && sr < 40000']]));
        for (const [nazwa, warunek] of kadry) { await czekajNa(warunek, 60, nazwa); const s = await zrzut(`jazda-${nazwa}`); if (s.zasilanie !== 0) zle(`${nazwa}: okręt nie jest wyłączony`); }
        await czekajNa('t.trzyma === false', 60, 'oddanie sterów'); R.port.jazda = +((await js('return h.wnetrze.fiz.czas')) - tJ).toFixed(1); const s = await zrzut('jazda-puszczony'); if (s.zasilanie !== 2) zle(`po oddaniu sterów okręt nie pracuje (${s.zasilanie})`); await js('await h.runFrames(150); return 1'); await pomiar('port'); await zrzut('jazda-koniec');
      }
    }
    if (SCENY.has('powrot') && SCENY.has('port') && CEL === 'PN') {
      await klawisz('KeyS'); await czekajNa('(() => { const v = h.wnetrze.fiz.gracz.model.bodies[0].vel; return Math.hypot(v.x, v.y) < 40; })()', 40, 'hamowanie w Palma Nova'); await klawisz('KeyS', 'keyup'); await czekajNa('k?.blisko && k.wStrefie', 20, 'stacja w Palma Nova'); await js('await h.runFrames(30); return 1');
      if (await zadokuj('powrot')) {
        await rusz(); const tJ = await js('return h.wnetrze.fiz.czas'), kadry = [['rampa', 't.s > 2e8 + 5000'], ['tunel-b', 't.s > 2e8 + 120000'], ['most-b', 'nr === 2 && sr < h.tor.trasa().sB - 8000'], ['pas', 'nr === 1'], ['przed-mostem', `nr === 1 && sr < ${245 * 1892}`], ['most-a', 'nr === 4 && t.s > 4e8 + 9000'], ['most-a-koniec', 'nr === 4 && t.s > 4e8 + 45000'], ['portal-bramy', 'nr === 4 && sr < 309000'], ['tunel', 'nr === 4 && sr < 200000'], ['nawa', 'nr === 4 && sr < 47000'], ['rampa-portu', 'nr === 4 && sr < 36000'], ['wylot', 'nr === 4 && sr < 28500']];
        for (const [nazwa, warunek] of kadry) { await czekajNa(warunek, 60, 'powrót: ' + nazwa); const s = await zrzut(`powrot-${nazwa}`); if (s.zasilanie !== 0 && nazwa !== 'wylot' && nazwa !== 'rampa-portu') zle(`powrót, ${nazwa}: okręt nie jest wyłączony`); }
        await czekajNa('t.trzyma === false', 40, 'oddanie sterów przy porcie'); R.powrot.jazda = +((await js('return h.wnetrze.fiz.czas')) - tJ).toFixed(1); const s = await zrzut('powrot-puszczony'); if (s.zasilanie !== 2) zle(`po powrocie okręt nie pracuje (${s.zasilanie})`);
        if (!(s.okret.s > 15000 && s.okret.s < 35000 && Math.abs(s.okret.bok) < 1200)) zle('powrót kończy się w złym miejscu: ' + JSON.stringify(s.okret)); await js('await h.runFrames(240); return 1'); await pomiar('powrot'); await zrzut('powrot-koniec');
      }
    }
    for (const [co, s, zwrot] of [['m2', 112000, 1], ['m5', 224000, -1]]) if (SCENY.has(co)) {
      await js(`await h.tor.postaw(${s}, ${zwrot}); await h.runFrames(5); return 1`); await sleep(6000); await zrzut(`${co}-miejsce`);
      if (await zadokuj(co)) {
        await rusz(); const tJ = await js('return h.wnetrze.fiz.czas'); for (const [n, d] of [['wykop', 4500], ['zjazd', 9000], ['rura', 14000], ['komora', 22000]]) { await czekajNa(`nr === 3 || nr === 0 || sr > ${s} + ${d}`, 40, n); await zrzut(`${co}-${n}`); }
        // nad torem głównym zamyka się klapa, którą na odkryty tor wynurza się kolejka: gracz widzi ją przez ułamek sekundy
        if (co === 'm5') { await czekajNa('nr === 3 && sr > 286500', 40, 'klapa'); await zrzutZ('m5-klapa-z-dolu', [288600, 350, -3500], [291001, 0, -2650]); await zrzutZ('m5-klapa-z-kanalu', [288900, 500, -900], [291001, 0, -2540]); }
        await czekajNa(`nr === 0 && sr > ${168 * 1892}`, 60, `${co}: odkryty tor`); R[co].doToru = +((await js('return h.wnetrze.fiz.czas')) - tJ).toFixed(1); await zrzut(`${co}-odkryty-tor`); await pomiar(co);
        await js(`await h.tor.przerwij(); await h.runFrames(30); return 1`); await stuknij('F9'); await sleep(4000);
      }
    }
    if (SCENY.has('odmowa')) for (const [n, s, bok] of [['dok', -9000, 0], ['R01', 0, 0], ['hala-c', 62000, 0], ['dworzec', 157500, 0], ['brama-g4', 190500, 0]]) {
      await js(`await h.tor.postaw(${s}, 1, ${bok}); await h.runFrames(5); return 1`); await sleep(2500); await stuknij('KeyU'); await js('await h.runFrames(10); return 1'); const w = await zrzut(`odmowa-${n}`); (R.odmowy ??= {})[n] = w.faza ? 'wezwana' : w.tekst; if (!w.faza && !/km|obok| m /.test(w.tekst)) zle(`odmowa ${n}: panel nie mówi, dlaczego i gdzie: „${w.tekst}”`); if (w.faza) await stuknij('KeyU');
    }
    const k = await js('const s = h.stats(); return { bledy: s.bledy, sync: s.pipelineSync, nazwy: s.pipelineSyncNazwy }'); R.koniec = k; if (k.sync) zle(`pipeline'y w biegu: ${k.sync} ${JSON.stringify(k.nazwy).slice(0, 500)}`); for (const b of k.bledy) zle('strona: ' + b.slice(0, 400));
    for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 400)); logi.clear(); writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  }
} catch (e) { zle(String(e?.stack || e)); for (const l of logi.errors().slice(0, 12)) console.log('konsola:', String(l).slice(0, 600)); console.log('strona:', await js('return { gra: !!h, tekst: document.body.innerText.slice(0, 400) }', 8000).then(JSON.stringify).catch((q) => String(q).slice(0, 200))); }
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1)); await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', out); process.exit(kod);
