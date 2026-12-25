// PRÓBY RĘCZNE REŻYSERA KADRU W PRAWDZIWEJ GRZE: to, co robi gracz w trakcie ujęcia. Woła je `kadr-ringu.mjs --proby 1` (albo lista: strzal,kolko,…).
// Okręt leci klawiszami, a mysz, kółko i klawisze F2, F9, Alt i Pause idą prawdziwymi zdarzeniami przeglądarki. Zegar gry staje co 0,1 s, więc zdarzenie
// trafia zawsze w tę samą chwilę lotu i dawną kamerę da się porównać z nową. Ślad kamery zapisuje się co klatkę gry.
//
//   strzal  — LPM w połowie obrotu kadru: czy obrót staje, czy punkt celowania zostaje pod kursorem i czy pociski przechodzą przez ten punkt
//   kolko   — zbliżenie i oddalenie w trakcie ujęcia
//   alt     — kamera wolna w połowie obrotu, rozejrzenie się prawym przyciskiem, powrót
//   f9      — początek od nowa w połowie ujęcia
//   f2      — panel otwarty klawiszem w locie, klik w kolejne wartości przełącznika
//   pauza   — zatrzymanie w połowie obrotu
//   walka   — prawdziwy przeciwnik z AI w kanale, ręka gracza z opóźnieniem 0,12 s prowadzi kursor i strzela
//   cel     — TRAVEL TO w trakcie lotu przez miasto: kadr przechodzi na cel podróży
//   postoj  — dryf po miejscu i pierwszy ruch gracza
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MIASTO_A = { s: 267500, bok: 0, kurs: 0, v: 550 }, PALMA = { x: -3000, g: -2160, h: 419, kurs: 0, v: 600 }, PRZED_SIEBIE = (q) => ['KeyW', ...naKurs(q, 0)];      // eslint-disable-line no-undef
/** Ślad klatki: czas, obrót, pochylenie, odległość, oko względem okrętu, spojrzenie reżysera, punkt celowania na ekranie, kursor. */
const SLAD = `if (!P.byl) { P.byl = 1; K.tr = []; K.poc = new Map(); K.mysz = [innerWidth / 2, innerHeight * .3]; }
  const k = G.kam, c = k.cam, r = G.okr3d.obrazGracza().rama, R = k.ring?.rezyser, pc = h.walka.punktCelowania(), e = K.rzut(c, pc.scena[0], pc.scena[1], pc.scena[2]);
  K.tr.push([t, k.az, k.kat, c.odleglosc, c.position.x - G.u.X - r.pos[0], c.position.y - G.u.Y - r.pos[1], c.position.z - r.pos[2], R ? R.R.pos[5] : 0, e.g > 1 ? e.x : -1, e.g > 1 ? e.y : -1, k.zoomCel, q.kurs]);`;
/** Pociski gracza (migawka nie mówi, kto strzelił, więc liczą się te, które pojawiły się przy jego kadłubie): skąd wyszły, w jaki punkt wtedy pokazywał kursor i jak blisko niego przeszły. */
const POCISKI = `{ const W = G.fiz.walka, M = K.poc, g = r.pos; for (let i = 0; i < W.n; i++) { if (W.rodzaj[i] === 1) continue; const p = [W.px[i], W.py[i], W.pz[i]]; let b = M.get(W.serial[i]);
  if (!b) { M.set(W.serial[i], b = { moj: Math.hypot(p[0] - g[0], p[1] - g[1], p[2] - g[2]) < 1500, t, cel: [...pc.fizyka], okret: pc.okret, d: 1e9, tNaj: 0, px: 0, p, dl: 0 }); b.odl = Math.hypot(b.cel[0] - g[0], b.cel[1] - g[1], b.cel[2] - g[2]); b.kursor = [...K.mysz]; }
  const a = b.p, u = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], n = u[0] ** 2 + u[1] ** 2 + u[2] ** 2, s = n ? Math.max(0, Math.min(1, ((b.cel[0] - a[0]) * u[0] + (b.cel[1] - a[1]) * u[1] + (b.cel[2] - a[2]) * u[2]) / n)) : 0, x = [a[0] + u[0] * s, a[1] + u[1] * s, a[2] + u[2] * s], d = Math.hypot(x[0] - b.cel[0], x[1] - b.cel[1], x[2] - b.cel[2]);
  b.dl += Math.sqrt(n); if (d < b.d) { b.d = d; b.tNaj = t; const q1 = K.rzut(c, G.u.X + x[0], G.u.Y + x[1], x[2]), q2 = K.rzut(c, G.u.X + b.cel[0], G.u.Y + b.cel[1], b.cel[2]); b.px = Math.hypot(q1.x - q2.x, q1.y - q2.y); } b.p = p; } }`;

const zawin = (a) => ((a + 540) % 360 + 360) % 360 - 180, naj = (L) => L.reduce((m, x) => Math.max(m, Math.abs(x)), 0), r2 = (x, n = 2) => +x.toFixed(n);
/** Ruch kadru między chwilami a…b: obrót ponad skręt okrętu, pochylanie, zbliżanie [na s], przyspieszenia i skok oka [m w jednej klatce ponad ruch jednostajny]. */
export function plynnosc(tr, a = 0, b = 1e9, fps = 60) {
  const T = tr.filter((q) => q[0] >= a && q[0] <= b), v = [], kat = [], odl = [], oko = [];
  for (let i = 1; i < T.length; i++) { v.push(zawin(T[i][1] - T[i - 1][1] - zawin(T[i][11] - T[i - 1][11])) * fps); kat.push((T[i][2] - T[i - 1][2]) * fps); odl.push(Math.log(T[i][3] / T[i - 1][3]) * fps); }
  for (let i = 2; i < T.length; i++) oko.push(Math.hypot(...[4, 5, 6].map((j) => T[i][j] - 2 * T[i - 1][j] + T[i - 2][j])));
  const roz = (L) => L.slice(1).map((x, i) => (x - L[i]) * fps);
  return { obrot: r2(naj(v)), obrotPrzysp: r2(naj(roz(v)), 1), pochylanie: r2(naj(kat)), pochylaniePrzysp: r2(naj(roz(kat)), 1), zblizanie: r2(naj(odl)), skokOka: r2(naj(oko), 1) };
}

export async function proby(o) {
  const { js, cdp, uruchom, SPRZATAJ, zdjecie, arkusz, zle, raport, OUT, W, H, wybor } = o, DIR = join(OUT, 'proby'), W0 = raport.proby ??= {}; mkdirSync(DIR, { recursive: true });
  const klawisz = async (code, key, vk, modifiers = 0) => { await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', code, key, windowsVirtualKeyCode: vk, modifiers }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: vk }); };
  const alt = () => klawisz('AltLeft', 'Alt', 18, 1), wolno = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const mysz = (type, x, y, button = 'none', buttons = 0) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button, buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
  const kolko = (x, y, deltaY) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
  const tryb = async (v) => { const jest = await js(`h.przelaczniki.ustaw('rezyserRingu', ${JSON.stringify(v)}); await h.runFrames(4); return h.przelaczniki.wartosc('rezyserRingu')`); if (jest !== v) zle(`próby: przełącznik ${v} → ${jest}`); };
  const stan = () => js('return { rez: h.rezyser.stan(), kam: G2() }; function G2() { const k = h.wnetrze.kam; return { tryb: k.tryb, az: k.az, kat: k.kat, odl: k.cam.odleglosc, powrotT: k.powrotT }; }');
  /** Lot: `krok(w, i)` co 0,1 s gry przy zatrzymanym zegarze; `zdj` — chwile zdjęć [s]. */
  async function lot(nazwa, q, krok = null, zdj = []) {
    const kadry = []; await js(uruchom({ co: .1, ster: PRZED_SIEBIE, ...q, wKlatce: `(q, t, P) => { ${SLAD} ${q.pociski ? POCISKI : ''} ${q.dodatek ?? ''} }` }), 60000);
    const foto = async (opis) => { const plik = join(DIR, `${nazwa}-${String(kadry.length).padStart(2, '0')}.jpg`); await zdjecie(plik); const s = await stan(); kadry.push({ plik, opis: [opis, `${s.rez?.tryb} ${s.rez?.ujecie ?? ''} ${s.rez?.miejsce ?? ''} · wychylenie ${s.rez?.wychylenie}° · oko ${Math.round(s.kam.odl)} m · kamera ${s.kam.tryb}`] }); };
    let i = 0, w; const Z = [...zdj];
    for (;;) { w = await js('return await window.__kadr.nastepne()', 60000); if (w.koniec) break; if (Z.length && w.t >= Z[0] - .02) { Z.shift(); await foto(`${w.t.toFixed(1)} s`); } await krok?.(w, i++, foto); }
    const { tr, poc } = await js('const K = window.__kadr; return { tr: K.tr, poc: [...K.poc.values()].filter((b) => b.moj) }'); await js(`document.getElementById('gl').dispatchEvent(new PointerEvent('pointerup', { clientX: 900, clientY: 300, pointerId: 1, button: 0, bubbles: true })); return 1`); await js(SPRZATAJ);
    if (w.bledy?.length) zle(`${nazwa}: ${JSON.stringify(w.bledy).slice(0, 400)}`); if (w.sync) zle(`${nazwa}: pipeline w klatce ${w.sync} ${JSON.stringify(w.nazwy).slice(0, 200)}`);
    writeFileSync(join(DIR, nazwa + '.json'), JSON.stringify(tr.map((q1) => q1.map((x) => r2(x, 3))))); return { tr, poc, kadry };
  }
  /** Czy kadr właśnie się obraca: spojrzenie reżysera zmienia się szybciej niż `v` °/s. */
  const obracaSie = (w, P, v = 4) => { const d = P.az === undefined ? 0 : Math.abs(zawin(w.az - P.az)) * 10; P.az = w.az; return d > v; };
  const zapisz = (n, q) => { W0[n] = q; console.log(n.padEnd(8), JSON.stringify(q)); }, wzor = (n, warunek, opis) => { if (!warunek) zle(`próba ${n}: ${opis}`); };

  const P = {
    async strzal() {
      const wy = {}; let kiedy = null; const X = Math.round(W * .62); let Y = 0;
      // Kursor staje na punkcie 3 km od okrętu, na jego wysokości: w każdej wersji kamery ten sam strzał.
      const punkt3km = () => js(`const K = window.__kadr, G = h.wnetrze, c = G.kam.cam, r = G.okr3d.obrazGracza().rama; let naj = null; for (let y = innerHeight * .97; y > 0; y -= 2) { const t = Math.tan(c.fov * Math.PI / 360), fy = (1 - 2 * y / c.viewH) * t, fx = (2 * ${X} / c.viewW - 1) * t * c.aspect, d = [0, 1, 2].map((i) => c.przod[i] + c.prawo[i] * fx + c.gora[i] * fy), s = (r.pos[2] - c.position.z) / d[2]; if (!(s > 0)) break; naj = y; if (Math.hypot(c.position.x + d[0] * s - G.u.X - r.pos[0], c.position.y + d[1] * s - G.u.Y - r.pos[1]) >= 3000) break; } K.mysz = [${X}, naj]; return Math.round(naj)`);
      for (const v of ['filmowy', 'wylaczony']) {
        await tryb(v); const S = {}; let od = v === 'wylaczony' ? kiedy : null, koniec = null;
        const { tr, poc, kadry } = await lot('strzal-' + v, { start: MIASTO_A, czas: 26, pociski: true }, async (w, i, foto) => {
          const obrot = obracaSie(w, S, 3); if (od === null && v !== 'wylaczony' && w.t > 3 && obrot) { od = kiedy = w.t; }
          if (od !== null && koniec === null && w.t >= od - .01) { Y = await punkt3km(); await mysz('mouseMoved', X, Y); await foto(`${w.t.toFixed(1)} s: spust`); await mysz('mousePressed', X, Y, 'left', 1); koniec = w.t + 4; }
          for (const d of [.5, 1.5, 3]) if (od !== null && Math.abs(w.t - od - d) < .04) await foto(`${d} s ognia`);
          if (koniec !== null && Math.abs(w.t - koniec) < .04) { await mysz('mouseReleased', X, Y, 'left', 0); await foto('spust puszczony'); }
          if (koniec !== null && Math.abs(w.t - koniec - 2) < .04) await foto('2 s po strzale');
        });
        if (od === null) { zle('próba strzal: w tym locie kadr ani razu się nie obracał'); return; }
        const o1 = (a, b) => plynnosc(tr, a, b).obrot, wOgniu = tr.filter((q) => q[0] > od + .1 && q[0] < od + 4), D = poc.filter((b) => b.odl < b.dl + 200 && b.d < 1e8).map((b) => b.d).sort((a, b) => a - b), px = poc.filter((b) => b.odl < b.dl + 200).map((b) => b.px).sort((a, b) => a - b);
        wy[v] = { spust: r2(od, 1), obrotPrzed: o1(od - .4, od), obrotPo05: o1(od + .5, od + .8), obrotDalej: o1(od + .8, od + 4), poPuszczeniu: plynnosc(tr, od + 4, od + 8), celOdKursoraPx: r2(naj(wOgniu.map((q) => Math.hypot(q[8] - X, q[9] - Y))), 1), pociskow: poc.length, doleciało: D.length, celM: poc[0] ? Math.round(poc[0].odl) : null, mijaPunktM: D.length ? { srodek: r2(D[D.length >> 1], 1), najgorszy: r2(D[D.length - 1], 1) } : null, mijaPunktPx: px.length ? { srodek: r2(px[px.length >> 1], 1), najgorszy: r2(px[px.length - 1], 1) } : null };
        arkusz(join(DIR, `strzal-${v}.jpg`), `Strzał w połowie obrotu kadru (${v}): celownik stoi w ${X}, ${Y}, punkt 3 km od okrętu`, kadry, 3);
      }
      zapisz('strzal', wy); const f = wy.filmowy; wzor('strzal', f.obrotPrzed > 2.5, 'spust nie trafił w obrót kadru'); wzor('strzal', f.obrotDalej < 1, `kadr obraca się podczas ognia: ${f.obrotDalej}°/s`); wzor('strzal', f.pociskow > 0, 'nie padł ani jeden strzał');
      if (f.mijaPunktM && wy.wylaczony.mijaPunktM) wzor('strzal', f.mijaPunktM.srodek < Math.max(60, wy.wylaczony.mijaPunktM.srodek * 1.6), `pociski mijają punkt kursora o ${f.mijaPunktM.srodek} m, z dawną kamerą o ${wy.wylaczony.mijaPunktM.srodek} m`);
    },
    async kolko() {
      const wy = {}; let kiedy = null;
      for (const v of ['filmowy', 'wylaczony']) {
        await tryb(v); const S = {}; let od = kiedy;
        const { tr, kadry } = await lot('kolko-' + v, { start: PALMA, czas: 26 }, async (w, i, foto) => {
          if (od === null && v === 'filmowy' && w.t > 2 && obracaSie(w, S, 3)) od = kiedy = w.t; if (od === null) return; const t = w.t - od, o1 = (d) => Math.abs(t - d) < .04;
          if (o1(0)) await foto('przed kółkiem'); if (o1(0) || o1(.1) || o1(.2)) await kolko(W / 2, H * .4, -160); if (o1(.8)) await foto('0,8 s po zbliżeniu'); if (o1(4.5)) await foto('4,5 s po zbliżeniu'); if (o1(8)) await foto('8 s po zbliżeniu');
          if (o1(8)) for (const d of [240, 240, 240]) await kolko(W / 2, H * .4, d); if (o1(9)) await foto('1 s po oddaleniu'); if (o1(14)) await foto('6 s po oddaleniu');
        });
        if (od === null) { zle('próba kolko: kadr się nie obracał'); return; } const q = (t) => tr.reduce((a, b) => (Math.abs(b[0] - od - t) < Math.abs(a[0] - od - t) ? b : a))[3];
        wy[v] = { od: r2(od, 1), oko: { przed: Math.round(q(0)), po08: Math.round(q(.8)), po2: Math.round(q(2)), po45: Math.round(q(4.5)), po8: Math.round(q(8)), oddalone1s: Math.round(q(9)), oddalone6s: Math.round(q(14)) }, ruchPrzedKolkiem: plynnosc(tr, od - 1.5, od).zblizanie, ruch: plynnosc(tr, od, od + 14), poPieciuS: plynnosc(tr, od + 5.2, od + 7.9).zblizanie };
        arkusz(join(DIR, `kolko-${v}.jpg`), `Kółko w trakcie ujęcia (${v})`, kadry, 3);
      }
      zapisz('kolko', wy); const f = wy.filmowy.oko; wzor('kolko', f.po08 < f.przed * .85, 'zbliżenie nie weszło na ekran od razu'); wzor('kolko', Math.abs(Math.log(f.po45 / f.po2)) < .12, `kadr sam zmienia wielkość po kółku: ${f.po2} → ${f.po45} m`); wzor('kolko', f.oddalone1s > f.po8 * 1.15, 'oddalenie nie weszło na ekran od razu');
    },
    async alt() {
      const wy = {};
      for (const v of ['filmowy', 'wylaczony']) {
        await tryb(v); const S = {}; let od = v === 'filmowy' ? null : wy.filmowy.od;
        const { tr, kadry } = await lot('alt-' + v, { start: MIASTO_A, czas: 28 }, async (w, i, foto) => {
          if (od === null && w.t > 3 && obracaSie(w, S, 3)) od = r2(w.t, 1); if (od === null) return; const t = w.t - od, o1 = (d) => Math.abs(t - d) < .04, X = W / 2, Y = H * .45;
          if (o1(0)) { await foto('przed Alt'); await alt(); } if (o1(.1)) await foto('0,1 s po Alt'); if (o1(1.5)) { await foto('1,5 s wolnej kamery'); await mysz('mouseMoved', X, Y); await mysz('mousePressed', X, Y, 'right', 2); }
          if (t > 1.55 && t < 2.55) await mysz('mouseMoved', X + (t - 1.5) * 300, Y - (t - 1.5) * 60, 'right', 2); if (o1(2.6)) { await mysz('mouseReleased', X + 300, Y - 60, 'right', 0); await foto('po obrocie prawym przyciskiem'); }
          if (o1(3.5)) { await foto('przed powrotem'); await alt(); } if (o1(3.8)) await foto('0,3 s powrotu'); if (o1(4.2)) await foto('0,7 s po Alt'); if (o1(6)) await foto('2,5 s po powrocie'); if (o1(10)) await foto('6,5 s po powrocie');
        });
        if (od === null) { zle('próba alt: kadr się nie obracał'); return; }
        wy[v] = { od, wejscie: plynnosc(tr, od - .1, od + .3), wolnaStoi: plynnosc(tr, od + .5, od + 1.4), powrot: plynnosc(tr, od + 3.4, od + 4.2), poPowrocie: plynnosc(tr, od + 4.2, od + 12) };
        arkusz(join(DIR, `alt-${v}.jpg`), `Alt w połowie obrotu i powrót (${v})`, kadry, 3);
      }
      zapisz('alt', wy); const f = wy.filmowy; wzor('alt', f.wejscie.skokOka < 25, `wejście w wolną kamerę skacze o ${f.wejscie.skokOka} m`); wzor('alt', f.poPowrocie.obrot < 12.5 && f.poPowrocie.skokOka < 25, `po powrocie kadr skacze: ${JSON.stringify(f.poPowrocie)}`);
    },
    async f9() {
      const wy = {};
      for (const v of ['filmowy', 'wylaczony']) {
        await tryb(v); let od = null;
        const { tr, kadry } = await lot('f9-' + v, { start: MIASTO_A, czas: 24, ster: `(q, t, P) => (t < 13 ? ['KeyW', ...naKurs(q, 0)] : t < 16 ? [] : ['KeyW'])` }, async (w, i, foto) => {
          if (od === null && w.t >= 13) { od = w.t; await foto('przed F9'); await klawisz('F9', 'F9', 120); await wolno(400); } if (od === null) return; const o1 = (d) => Math.abs(w.t - od - d) < .04;
          for (const d of [.1, .2, .5, 1, 3, 6, 10]) if (o1(d)) await foto(`${d} s po F9`);
        });
        const T = tr.filter((q) => q[0] > od), skok = T.findIndex((q, i) => i > 0 && Math.abs(q[11] - T[i - 1][11]) > 20 || i > 0 && Math.hypot(q[4] - T[i - 1][4], q[5] - T[i - 1][5]) > 300), tS = skok >= 0 ? T[skok][0] : od;
        wy[v] = { przestawienie: r2(tS - od, 2), zarazPo: plynnosc(tr, tS + .03, tS + 1), potem: plynnosc(tr, tS + 1, tS + 10), kadr: T.at(-1) && { az: r2(T.at(-1)[1], 1), kat: r2(T.at(-1)[2], 1), oko: Math.round(T.at(-1)[3]) } }; arkusz(join(DIR, `f9-${v}.jpg`), `F9 w połowie lotu (${v})`, kadry, 4);
      }
      zapisz('f9', wy); const f = wy.filmowy; wzor('f9', f.zarazPo.obrot < 13 && f.zarazPo.skokOka < 40, `po F9 kadr skacze: ${JSON.stringify(f.zarazPo)}`);
    },
    async f2() {
      await tryb('filmowy'); const S = {}, chwile = []; let od = null, otwarty = false;
      const opcja = (v) => js(`const p = document.getElementById('przelaczniki-panel'), b = p.querySelector('button[data-id="rezyserRingu"][data-wartosc="${v}"]'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, widac: !p.hidden, klasy: b.className }`);
      const klik = async (v, w, foto) => { const b = await opcja(v); if (!b?.widac) return zle('próba f2: panel nie pokazuje przełącznika reżysera'); await mysz('mouseMoved', b.x, b.y); await mysz('mousePressed', b.x, b.y, 'left', 1); await mysz('mouseReleased', b.x, b.y, 'left', 0); const jest = await js("return h.przelaczniki.wartosc('rezyserRingu')"); if (jest !== v) zle(`próba f2: klik w „${v}” ustawił „${jest}”`); chwile.push({ v, t: r2(w.t, 1) }); await foto('klik: ' + v); };
      const { tr, poc, kadry } = await lot('f2', { start: PALMA, czas: 33, pociski: true }, async (w, i, foto) => {
        if (od === null && w.t > 2 && obracaSie(w, S, 3)) { od = w.t; await klawisz('F2', 'F2', 113); otwarty = true; } if (od === null) return; const o1 = (d) => Math.abs(w.t - od - d) < .04;
        if (o1(.5)) await klik('wylaczony', w, foto); if (o1(2)) await foto('1,5 s po wyłączeniu'); if (o1(5)) await foto('4,5 s po wyłączeniu'); if (o1(6)) await klik('spokojny', w, foto); if (o1(9)) await foto('3 s po „spokojny”'); if (o1(12)) await klik('filmowy', w, foto); if (o1(15)) await foto('3 s po „filmowy”');
        // szybkie przeklikanie: kto porównuje, nie czeka, aż kadr dojedzie
        if (o1(17)) await klik('wylaczony', w, foto); if (o1(17.6)) await klik('filmowy', w, foto); if (o1(18.2)) await klik('wylaczony', w, foto); if (o1(18.8)) { await klik('filmowy', w, foto); await klawisz('F2', 'F2', 113); otwarty = false; } if (o1(22)) await foto('3 s po szybkim przeklikaniu');
      });
      if (otwarty) await klawisz('F2', 'F2', 113); if (od === null) return zle('próba f2: kadr się nie obracał'); const strzaly = poc.length; const zamkniety = await js("return document.getElementById('przelaczniki-panel').hidden");
      const wy = { od: r2(od, 1), chwile, calosc: plynnosc(tr, od, od + 24), powolne: plynnosc(tr, od, od + 16.9), szybkie: plynnosc(tr, od + 17, od + 22), strzalyOdKlikow: strzaly, panelZamkniety: zamkniety }; arkusz(join(DIR, 'f2.jpg'), 'F2 w locie: klik w kolejne wartości przełącznika', kadry, 4); zapisz('f2', wy);
      wzor('f2', wy.calosc.obrot < 13 && wy.calosc.skokOka < 25, `przełączanie szarpie kadrem: ${JSON.stringify(wy.calosc)}`); wzor('f2', strzaly === 0, 'klik w panel wystrzelił z dział'); wzor('f2', zamkniety, 'F2 nie zamknął panelu');
    },
    async pauza() {
      await tryb('filmowy'); const S = {}; let od = null;
      const { tr, kadry } = await lot('pauza', { start: MIASTO_A, czas: 20 }, async (w, i, foto) => {
        if (od === null && w.t > 3 && obracaSie(w, S, 3)) { od = w.t; await foto('przed pauzą'); await klawisz('Pause', 'Pause', 19); } if (od === null) return; const o1 = (d) => Math.abs(w.t - od - d) < .04;
        if (o1(1)) await foto('1 s pauzy'); if (o1(3)) { await foto('3 s pauzy'); await klawisz('Pause', 'Pause', 19); } if (o1(4)) await foto('1 s po pauzie'); if (o1(7)) await foto('4 s po pauzie');
      });
      if (od === null) return zle('próba pauza: kadr się nie obracał'); const wy = { od: r2(od, 1), wPauzie: plynnosc(tr, od + .6, od + 2.9), wejscieIWyjscie: plynnosc(tr, od, od + 8) }; arkusz(join(DIR, 'pauza.jpg'), 'Pauza w połowie obrotu', kadry, 3); zapisz('pauza', wy);
      wzor('pauza', wy.wPauzie.obrot < .2 && wy.wPauzie.zblizanie < .02, `kadr rusza się w pauzie: ${JSON.stringify(wy.wPauzie)}`); wzor('pauza', wy.wejscieIWyjscie.skokOka < 25, `pauza szarpie kadrem o ${wy.wejscieIWyjscie.skokOka} m`);
    },
    async walka() {
      const wy = {};
      // Ręka gracza: kursor goni wroga z opóźnieniem 0,12 s i najwyżej 1800 px/s; strzela, gdy jest na okręcie.
      const REKA = `const wr = K.wrog(); if (wr) { const w1 = K.rzut(c, G.u.X + wr.r.pos[0], G.u.Y + wr.r.pos[1], wr.r.pos[2]), kol = (P.kol ??= []); kol.push(w1.g > 1 ? [Math.max(4, Math.min(innerWidth - 4, w1.x)), Math.max(4, Math.min(innerHeight - 4, w1.y))] : null); const cel = kol.length > 7 ? kol.shift() : null, m = (P.m ??= [innerWidth / 2, innerHeight * .3]);
        if (cel) { const dx = cel[0] - m[0], dy = cel[1] - m[1], d = Math.hypot(dx, dy), kr = Math.min(d, 30); if (d > .5) { m[0] += dx / d * kr; m[1] += dy / d * kr; K.myszNa(m[0], m[1]); } K.mysz = [m[0], m[1]]; }
        const wKadrze = w1.g > 1 && w1.x > 0 && w1.x < innerWidth && w1.y > 0 && w1.y < innerHeight, st = h.interfejs.strefyUi(), pod = wKadrze && st.some((z) => w1.x > z.x0 && w1.x < z.x1 && w1.y > z.y0 && w1.y < z.y1), dw = K.droga(), droga = dw.g > 0 && dw.x > 0 && dw.x < innerWidth && dw.y > 0 && dw.y < innerHeight, na = pc.okret === wr.f.id; (K.bitwa ??= []); if (t < .02) K.bitwa = []; K.bitwa.push([wKadrze ? 1 : 0, pod ? 1 : 0, droga ? 1 : 0, na ? 1 : 0, Math.hypot(...[0, 1, 2].map((i) => wr.r.pos[i] - r.pos[i])), wr.f.dzialajacy ? 1 : 0]);
        const strzelaj = na && t > 3 && (t % 6) < 4.5; if (strzelaj !== !!P.spust) { P.spust = strzelaj; const kl = document.getElementById('gl'); kl.dispatchEvent(new PointerEvent(strzelaj ? 'pointerdown' : 'pointerup', { clientX: m[0], clientY: m[1], pointerId: 1, button: 0, buttons: strzelaj ? 1 : 0, bubbles: true })); } }`;
      const PRZOD = { opis: 'wróg z przodu, gracz skręca ku niemu', czas: 30, wrog: { model: 'pancernik-mars', odl: 3600, bok: -900, z: 150 }, zdj: [2, 6, 10, 14, 18, 22, 26, 29],
          ster: `(q, t, P) => { const wr = K.wrog(); if (!wr) return ['KeyW']; const r = G.okr3d.obrazGracza().rama, X = K.naRing(G.u.X + wr.r.pos[0], G.u.Y + wr.r.pos[1], 0), dl = X.s - q.s, bok = X.bok - q.bok, kier = Math.atan2(bok, dl) * DEG, d = Math.hypot(dl, bok); return [...(d > 2600 && q.v < 330 ? ['KeyW'] : q.v > 380 ? ['KeyS'] : []), ...naKurs(q, Math.max(-60, Math.min(60, kier)))]; }` };
      // Tu kadr musi się obracać ku wrogowi, a gracz trzyma spust seriami po 4,5 s: strzał zatrzymuje obrót, a wróg ma mimo to zostać na ekranie.
      const BOK = { opis: 'wróg z boku nad miastem, gracz leci prosto i strzela seriami', czas: 32, wrog: { model: 'pancernik-mars', odl: 900, bok: -3600, z: 900 }, zdj: [1, 4, 8, 12, 16, 20, 24, 28], ster: PRZED_SIEBIE };
      for (const [gdzie, Q] of [['przod', PRZOD], ['bok', BOK]]) for (const v of ['filmowy', 'wylaczony']) {
        await tryb(v); await js(`const d = document.getElementById('gl'); d.setPointerCapture = () => {}; return 1`);
        const { tr, poc, kadry } = await lot(`walka-${gdzie}-${v}`, { start: { s: 256000, bok: 0, kurs: 0, v: gdzie === 'bok' ? 200 : 300 }, czas: Q.czas, pociski: true, myszSama: true, klawiszNaStart: 'KeyT', wrog: Q.wrog, ster: Q.ster, dodatek: REKA }, null, Q.zdj);
        const B = await js('const L = window.__kadr.bitwa ?? [], n = L.length || 1, s = (i) => Math.round(1000 * L.reduce((a, q) => a + q[i], 0) / n) / 10; return { klatek: L.length, wrogWKadrze: s(0), wrogPodInterfejsem: s(1), drogaWKadrze: s(2), kursorNaWrogu: s(3), odl: [Math.round(Math.min(...L.map((q) => q[4]))), Math.round(Math.max(...L.map((q) => q[4])))], wrogDzialaDoKonca: L.at(-1)?.[5] === 1 }');
        (wy[gdzie] ??= {})[v] = { ...B, pociskow: poc.length, ruch: plynnosc(tr, .5, 48) }; arkusz(join(DIR, `walka-${gdzie}-${v}.jpg`), `Walka w kanale, ${Q.opis} (${v}): ręka goni wroga z opóźnieniem 0,12 s`, kadry, 4);
      }
      zapisz('walka', wy); for (const g of ['przod', 'bok']) { const f = wy[g].filmowy, d = wy[g].wylaczony; wzor('walka', f.wrogWKadrze > 85, `${g}: wróg w kadrze tylko ${f.wrogWKadrze}% czasu`); wzor('walka', f.kursorNaWrogu >= Math.min(75, d.kursorNaWrogu - 12), `${g}: ruch kadru zrzuca kursor z wroga: ${f.kursorNaWrogu}% wobec ${d.kursorNaWrogu}%`); }
    },
    async cel() {
      const wy = {};
      for (const v of ['filmowy', 'wylaczony']) {
        await tryb(v); const S = []; let id = null;
        const { tr, kadry } = await lot('cel-' + v, { start: MIASTO_A, czas: 30, ster: `(q, t) => (t < 8 ? ['KeyW', ...naKurs(q, 0)] : [])` }, async (w, i, foto) => {
          // cel, do którego trzeba skręcić o 25–100°: widać i samo ujęcie, i zwrot
          if (id === null && w.t >= 8) { await foto('przed TRAVEL TO'); id = await js(`const G = h.wnetrze, r = G.okr3d.obrazGracza().rama, a = Math.atan2(r.R[3], r.R[0]), L = h.naped.cele(), kula = new Map(h.kule().map((k) => [k.id, k])), kat = (c) => { const k = kula.get(c.id); return k ? Math.abs(((Math.atan2(-k.y - G.u.Y - r.pos[1], k.x - G.u.X - r.pos[0]) - a) * 180 / Math.PI + 900) % 360 - 180) : 999; }, q = L.filter((c) => kat(c) > 25 && kat(c) < 100).sort((x, y) => kat(x) - kat(y))[0] ?? L[0]; h.naped.wybierz(q.id); return { id: q.id, kat: Math.round(kat(q)), ok: h.naped.lecDoWybranego() };`); }
          if (i % 5 === 0) { const s = await stan(), d = await js('return h.naped.stan()?.podroz?.etap ?? null'); S.push([r2(w.t, 1), s.rez.ujecie, s.rez.miejsce, s.rez.wychylenie, d]); } for (const d of [1, 2.5, 4, 6, 8, 10, 12, 14, 16, 18, 20]) if (id && Math.abs(w.t - 8 - d) < .04) await foto(`${d} s po TRAVEL TO`);
        }, []); await js('h.naped.przerwij(); return 1');
        const skok = S.find((q) => q[4] === 'skok')?.[0] ?? 30; wy[v] = { cel: id, przedSkokiem: plynnosc(tr, 7.9, skok - 1), skok, przySkoku: plynnosc(tr, skok - 1, Math.min(29.9, skok + 3)), ujecia: S.filter((q, i) => !i || q[1] !== S[i - 1][1] || q[4] !== S[i - 1][4]) }; arkusz(join(DIR, `cel-${v}.jpg`), `TRAVEL TO w locie przez miasto (${v})`, kadry, 4);
      }
      zapisz('cel', wy); wzor('cel', wy.filmowy.przedSkokiem.skokOka < 20, `kadr skacze o ${wy.filmowy.przedSkokiem.skokOka} m`); wzor('cel', wy.filmowy.przySkoku.skokOka < wy.wylaczony.przySkoku.skokOka * 1.3 + 20, `przy wejściu w skok kadr szarpie mocniej niż dawna kamera: ${JSON.stringify([wy.filmowy.przySkoku, wy.wylaczony.przySkoku])}`);
    },
    async postoj() {
      await tryb('filmowy'); const { tr, kadry } = await lot('postoj', { start: { x: 6200, g: -2160, h: 419, kurs: 0, v: 0 }, czas: 34, ster: '(q, t) => (t < 26 ? [] : [\'KeyW\', ...naKurs(q, 0)])' }, null, [1, 5, 8, 12, 16, 20, 25, 27, 29, 32]);
      const wy = { dryf: plynnosc(tr, 6, 26), pierwszyRuch: plynnosc(tr, 25.9, 33) }; arkusz(join(DIR, 'postoj.jpg'), 'Postój obok Zapadliska: dryf od 5 s, ruch gracza w 26 s', kadry, 4); zapisz('postoj', wy); wzor('postoj', wy.dryf.obrot < 3, `dryf na postoju ${wy.dryf.obrot}°/s`); wzor('postoj', wy.pierwszyRuch.skokOka < 10, `pierwszy ruch szarpie kadrem o ${wy.pierwszyRuch.skokOka} m`);
    }
  };
  for (const n of wybor ?? Object.keys(P)) { if (!P[n]) { zle('nie ma próby ' + n + '; są: ' + Object.keys(P).join(', ')); continue; } const t0 = Date.now(); try { await P[n](); } catch (e) { zle(`próba ${n}: ${String(e?.stack ?? e).slice(0, 900)}`); await js(SPRZATAJ).catch(() => {}); } console.log(`   (${n}: ${Math.round((Date.now() - t0) / 1000)} s)`); }
  await tryb('filmowy');
}
