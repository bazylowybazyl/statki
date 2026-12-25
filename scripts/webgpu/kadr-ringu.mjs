// KAMERA W RINGU W PRAWDZIWEJ GRZE — sekwencje lotu w kadrze gracza, do porównywania kamer (umowa: docs/nowa-gra/KONTRAKT-rezyser-kadru-ringu.md).
//   node scripts/webgpu/kadr-ringu.mjs [--out .tmp/rezyser/dzis] [--sceny miasto-a,tor | --sceny lista] [--rozm 1920x1080]
//     [--wersje wylaczony,filmowy] [--przelacznik rezyserRingu]   te same sceny dla kolejnych wartości przełącznika F2 (na żywo, jeden start gry) i arkusze
//                        porównawcze: pierwsza wersja w górnym rzędzie, następna pod nią, te same chwile w jednej kolumnie
//     [--film 12]        gęsta sekwencja: klatka filmu tyle razy na sekundę gry (z interfejsem), zdjęcie do arkusza co pół sekundy, na końcu film obok siebie (.webm)
//     [--query kadrGranica=daleko]   dopisek do adresu: dowolny przełącznik F2 dla narzędzi   [--okret jacht-tn]
//     [--co 2]           co ile sekund gry zdjęcie (domyślnie według sceny)   [--fps 60]   krok zegara gry   [--png 1]
//     [--koszt 0]        bez pomiaru kroku kamery w grze (profil V8 w locie przez miasto)
//     [--proby 1 | strzal,kolko,…]   zamiast scen: rzeczy, które robi gracz w trakcie ujęcia (`kadr-ringu-proby.mjs`)
//     [--procesor 1]     sam pomiar kroku kamery w Node, bez Chrome: prawdziwy układ ringu, czas i śmieci na krok
//     [--sesja 1]        po scenach gra zostaje i czyta polecenia z <out>/polecenia.txt: sceny a,b | wersje [przełącznik=]x,y (0 — bez) | koszt | lot 30 | proby [a,b] | js <kod> | przeladuj | koniec
//     [--lot 30]         przelot kanałem w prawdziwym czasie: długość klatek (mediana, p99, najdłuższa), czas procesora, pipeline'y i błędy, dla każdej z `--wersje`
//     [--limit 1200] [--graf 1] (samo przejście modułów)
//
// Każda scena stawia okręt z prędkością w miejscu startu, a potem steruje nim klawiszami gracza. Zegar gry idzie równym krokiem i STAJE na czas zdjęcia:
// zdjęcie z interfejsem i bez niego to ta sama klatka, a dwie wersje kamery lecą tą samą drogą. Kółko stoi tam, gdzie po starcie gry.
// Wynik: <out>[/<wersja>]/<scena>/NN-hud.jpg i NN-bez.jpg, pozy.json (oko, okręt, kadr, co zasłania interfejs), arkusz-<scena>.jpg, raport.json.
// Kod wyjścia 1: błąd strony albo konsoli, pipeline zbudowany w klatce, scena nie doszła do końca.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
process.env.HULLFALL_CHROME_MAX ||= '1';
const { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs } = await import('./wspolne.mjs');

const args = parseArgs(), OUT = join(repo, args.out || '.tmp/rezyser/dzis'), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number), FPS = Number(args.fps) || 60;

// ---------------------------------------------------------------------------------------------------------------- sceny
/**
 * `start`: { s | x, bok | g, z | h, kurs, v } — `s` po łuku ringu od R01 [m], `x, g, h` w planie Palma Nova (kanał: g −2160, h 419), `kurs` [°] od
 * kierunku lotu (dodatni w lewo, ku kosmosowi), `v` prędkość w dziobie. `ster(q, t, P)` → lista klawiszy, liczona w stronie co klatkę: q { s, bok, z,
 * v, kurs, x, g, h }, t — sekundy gry, P — pamięć sceny; `naKurs(q, cel)` daje A / D. `przed` — kod strony przed startem, `koniec(q, t, P)` — kiedy skończyć.
 */
export const SCENY = {
  'brama-wlot': { opis: 'z otwartego kosmosu do bramy G0001 i przez jej portal', start: { s: -17974, bok: 22200, kurs: -90, v: 500 }, czas: 20, co: 2, ster: () => ['KeyW'] },
  'brama-dolot': { opis: 'dolot z daleka do bramy G0001: kadr obraca się za rufę', start: { s: -17974, bok: 37500, kurs: -90, v: 500 }, czas: 28, co: 2, ster: () => ['KeyW'] },
  'brama-cala': { opis: 'cały wlot bramą G0001: kosmos, portal, hamowanie, skręt w lewo w kanał', start: { s: -17974, bok: 22200, kurs: -90, v: 500 }, czas: 66, co: 3,
    ster: (q, t, P) => { if (!P.stoi && q.bok > q.v * q.v / 400 + 120) return q.bok < 9000 && q.v > 430 ? [] : ['KeyW']; if (!P.stoi) { P.stoi = q.v < 25; return ['KeyS']; } const k = naKurs(q, 0); return Math.abs(q.kurs) < 25 ? [...k, 'KeyW'] : k; } },
  'brama-skret': { opis: 'koniec bramy: hamowanie, skręt w lewo w kanał, dworzec Port R01 naprzeciwko', start: { s: -17974, bok: 5600, kurs: -90, v: 420 }, czas: 26, co: 2,
    ster: (q, t, P) => { if (!P.stoi && q.bok > q.v * q.v / 400 + 120) return ['KeyW']; if (!P.stoi) { P.stoi = q.v < 25; return ['KeyS']; } const k = naKurs(q, 0); return Math.abs(q.kurs) < 25 ? [...k, 'KeyW'] : k; } },
  'dworzec-r01': { opis: 'kanałem pod dworcem portu R01', start: { s: 6000, bok: 0, kurs: 0, v: 550 }, czas: 24, co: 2, ster: (q) => ['KeyW', ...naKurs(q, 0)] },
  'miasto-a': { opis: 'kanałem przez miasto A pod Koroną, przez dworzec Centralny', start: { s: 267500, bok: 0, kurs: 0, v: 550 }, czas: 36, co: 2, ster: (q) => ['KeyW', ...naKurs(q, 0)] },
  'pod-brama': { opis: 'koniec miasta A: pod wielką Bramą toru i w otwartą przestrzeń', start: { s: 295500, bok: 0, kurs: 0, v: 500 }, czas: 20, co: 2, ster: (q) => ['KeyW', ...naKurs(q, 0)] },
  'zawis-a': { opis: 'postój w dworcu Centralnym, gracz nic nie robi', start: { s: 281000, bok: 0, kurs: 0, v: 0 }, czas: 16, co: 4, ster: () => [] },
  'palma-dworzec': { opis: 'dworzec Palma Nova i dalej ku rampie toru', start: { s: 1872600, bok: 0, kurs: 0, v: 600 }, czas: 28, co: 2, ster: (q) => ['KeyW', ...naKurs(q, 0)] },
  'palma-kanal': { opis: 'kanałem obok laguny, Zapadliska, Koła i parku', start: { x: -3000, g: -2160, h: 419, kurs: 0, v: 600 }, czas: 34, co: 2, ster: (q) => ['KeyW', ...naKurs(q, 0)] },
  'nad-laguna': { opis: 'nad wodą laguny ku Kołu', start: { x: 1300, g: 1700, h: 620, kurs: 0, v: 250 }, czas: 22, co: 2, ster: (q) => ['KeyW', ...naKurs(q, q.x > 5200 ? 28 : 0)] },
  'zawis-palma': { opis: 'postój w kanale na wysokości Koła', start: { x: 8600, g: -2160, h: 419, kurs: 0, v: 0 }, czas: 12, co: 4, ster: () => [] },
  'zapadlisko': { opis: 'z kanału w głąb Zapadliska i nad wodę dna', start: { x: 9900, g: -1700, h: 419, kurs: -90, v: 0 }, czas: 34, co: 2.5, ster: (q, t) => (t < 20 ? ['KeyF'] : ['KeyW']) },
  'dok': { opis: 'dolot do doku D01, uchwyty, postój', przed: 'await h.dok.ustaw(0, 12500);', czas: 75, co: 4, klawiszNaStart: 'KeyI', ster: () => [],
    koniec: (q, t, P) => { if (h.dok.stan()?.faza === 'stoi') P.od ??= t; return P.od !== undefined && t > P.od + 5; } },
  'tor': { opis: 'jazda torem szybkiego ruchu z miasta A do Palma Nova', przed: "const w = await h.tor.start(); if (!w?.ok) throw new Error('platforma: ' + w?.powod); if (h.tor.trasa().sRozjazdu) await h.tor.kierunek('zjazd');", czas: 70, co: 2, ster: () => ['KeyW'],
    koniec: (q, t, P) => { if (t > 5 && !G.fiz.torStan?.trzyma) P.od ??= t; return P.od !== undefined && t > P.od + 6; } },
  'walka': { opis: 'okręt Marsa w kanale 6 km przed dziobem: namiar T, potem ogień z ręki', start: { s: 252000, bok: 0, kurs: 0, v: 200 }, czas: 26, co: 2, wrog: { model: 'supercapital-mars', odl: 6000, bok: 300, z: 60 },
    ster: (q, t) => (t < 4 ? ['KeyW'] : q.v > 60 ? ['KeyS'] : naKurs(q, 0)), klawiszNaStart: 'KeyT', ogien: [12, 20] },
  'walka-bok': { opis: 'wróg z boku, nad miastem, poza dzisiejszym kadrem', start: { s: 256000, bok: 0, kurs: 0, v: 200 }, czas: 20, co: 2, wrog: { model: 'pancernik-mars', odl: 900, bok: -3600, z: 900 }, ster: (q) => ['KeyW', ...naKurs(q, 0)], klawiszNaStart: 'KeyT' },
  'walka-tyl': { opis: 'wróg goni okręt kanałem: namiar T, potem zwrot ku niemu', start: { s: 262000, bok: 0, kurs: 0, v: 250 }, czas: 26, co: 2, wrog: { model: 'pancernik-mars', odl: -3400, bok: 250, z: 120 }, klawiszNaStart: 'KeyT', ster: (q, t) => (t < 9 ? ['KeyW', ...naKurs(q, 0)] : naKurs(q, 178)) }
};
if (args.sceny === 'lista') { for (const [n, q] of Object.entries(SCENY)) console.log(n.padEnd(16), `${q.czas} s, co ${q.co} s`.padEnd(16), q.opis); process.exit(0); }
if (args.procesor) { await procesor(); process.exit(0); }
const lista = (v, d) => (v === undefined ? d : String(v).split(',').filter(Boolean));
const KOSZT = String(args.koszt ?? '1') !== '0' && !args.sesja, WYBOR = lista(args.sceny, Object.keys(SCENY)), PRZELACZNIK = { id: args.przelacznik || 'rezyserRingu' };

// ---------------------------------------------------------------------------------------------------------------- kod strony
/** Zegar gry: równy krok, postój na zdjęcie. Do chwili `wlacz` klatki idą jak zwykle (ładowanie). `performance.now` strony stoi razem z nim. */
const ZEGAR = `(() => { const raf = window.requestAnimationFrame.bind(window), now = performance.now.bind(performance), I = ${1000 / FPS}; let q = new Map(), nr = 0, zamowione = false, ost = 0;
  const Z = window.__zegar = { wl: false, stoi: false, w: 0, ofs: 0, n: 0, powtorz: 0, poKlatce: null, wlacz() { Z.w = performance.now(); Z.wl = true; } };
  performance.now = () => (ost = Math.max(ost, now() - Z.ofs));
  // Ta sama chwila gry narysowana jeszcze raz: potrzebna, gdy chowa się interfejs, bo hologram okrętu jest w obrazie 3D, nie na stronie.
  Z.przerysuj = (ile = 2) => new Promise((ok) => { Z.gotowe = ok; Z.powtorz = ile; });
  const klatki = () => { const L = q; q = new Map(); zamowione = false; for (const f of L.values()) f(Z.w); };
  const tik = () => { const t = now() - Z.ofs;
    if (Z.wl) { if (Z.stoi) { Z.ofs += Math.max(0, t - Z.w); if (Z.powtorz > 0) { klatki(); if (--Z.powtorz === 0) Z.gotowe?.(); return; } return void raf(tik); } if (t < Z.w + I - .6) return void raf(tik); if (t > Z.w + 1.5 * I) Z.ofs += t - Z.w - I; Z.w += I; } else Z.w = t;
    klatki(); Z.n++; Z.poKlatce?.(); };
  window.requestAnimationFrame = (f) => { q.set(++nr, f); if (!zamowione) { zamowione = true; raf(tik); } return nr; };
  window.cancelAnimationFrame = (id) => { q.delete(id); }; })()`;

/** Pomocniki sceny w stronie: położenie okrętu, jego obrys na ekranie, interfejs, zapis kamery co klatkę. */
const POMOC = `const G = h.wnetrze, DEG = 180 / Math.PI, zw = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  if (!window.__kadr) { const st = h.stocznia.stan(), o = st.orbita, S = st.srodekRingu, U = h.miastoB?.wnetrze?.()?.uklad ?? null, p = {}, kl = document.getElementById('gl');
    const K = window.__kadr = { o, S, U, sceny: 0, slad: null };
    /** Punkt sceny → { s, bok, z } na ringu; \`blisko\` wybiera okrążenie. */
    K.naRing = (X, Y, Z) => { const x = X - S.x, y = Y - S.y; let s = (o.kat - Math.atan2(y, x)) * o.r; s -= o.obwod * Math.floor(s / o.obwod + .02); return { s, bok: Math.sqrt(x * x + y * y) - o.r, z: Z }; };
    K.okret = () => { const f = G.fiz.gracz, r = G.okr3d.obrazGracza().rama, b = f.model.bodies[0].vel, X = G.u.X + r.pos[0], Y = G.u.Y + r.pos[1], q = K.naRing(X, Y, r.pos[2]), a = Math.atan2(Y - S.y, X - S.x);
      q.v = Math.sqrt(b.x * b.x + b.y * b.y + b.z * b.z); q.kurs = zw(Math.atan2(r.R[3], r.R[0]) - a + Math.PI / 2) * DEG; if (U) { U.naPlan(X - S.x, Y - S.y, r.pos[2], p); q.x = p.x; q.g = p.g; q.h = p.h; } return q; };
    /** Obrys kadłuba na ekranie [px] i punkt drogi: 4 km przed dziobem. */
    const rzut = (c, X, Y, Zz) => { const x = X - c.position.x, y = Y - c.position.y, z = Zz - c.position.z, g = x * c.przod[0] + y * c.przod[1] + z * c.przod[2], t = Math.tan(c.fov * Math.PI / 360); return { g, x: c.viewW / 2 * (1 + (x * c.prawo[0] + y * c.prawo[1] + z * c.prawo[2]) / (g * t * c.aspect)), y: c.viewH / 2 * (1 - (x * c.gora[0] + y * c.gora[1] + z * c.gora[2]) / (g * t)) }; };
    K.rzut = rzut;
    K.obrys = (f = G.fiz.gracz, r = G.okr3d.obrazGracza().rama) => { const c = G.kam.cam, B = f.d.obrys, R = r.R, w = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
      for (let i = 0; i < 8; i++) { const a = i & 1 ? B.x1 : B.x0, b = i & 2 ? B.y1 : B.y0, d = i & 4 ? B.z1 : B.z0, e = rzut(c, G.u.X + r.pos[0] + R[0] * a + R[1] * b + R[2] * d, G.u.Y + r.pos[1] + R[3] * a + R[4] * b + R[5] * d, r.pos[2] + R[6] * a + R[7] * b + R[8] * d); if (e.g < 1) return null; w.x0 = Math.min(w.x0, e.x); w.x1 = Math.max(w.x1, e.x); w.y0 = Math.min(w.y0, e.y); w.y1 = Math.max(w.y1, e.y); }
      return w; };
    K.droga = () => { const r = G.okr3d.obrazGracza().rama, B = G.fiz.gracz.d.obrys; return rzut(G.kam.cam, G.u.X + r.pos[0] + r.R[0] * (B.x1 + 4000), G.u.Y + r.pos[1] + r.R[3] * (B.x1 + 4000), r.pos[2] + r.R[6] * (B.x1 + 4000)); };
    K.wrog = () => { const f = K.idWroga === undefined ? null : G.fiz.okrety.find((q) => q.id === K.idWroga), r = f && G.okr3d.obrazOkretu?.(f)?.rama; return r ? { f, r } : null; };
    K.myszNa = (x, y) => kl.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerId: 1, bubbles: true }));
    /** Metry od oka do najbliższej budowli Palma Nova (pole lotu, co 64 m); poza miastem null. */
    K.odBudowli = (P) => { const F = U?.bryly; if (!F) return null; const a = (P.x - F.od[0]) / F.oczko, b = (P.g - F.od[1]) / F.oczko, c = (P.h - F.od[2]) / F.oczko; if (!(a >= 0 && b >= 0 && c >= 0 && a < F.n[0] - 1 && b < F.n[1] - 1 && c < F.n[2] - 1)) return null; return Math.round(F.dane[Math.round(a) + F.n[0] * (Math.round(b) + F.n[1] * Math.round(c))] * F.krok); };
    K.poza = (t) => { const c = G.kam.cam, k = G.kam, q = K.okret(), oko = K.naRing(c.position.x, c.position.y, c.position.z), st = h.interfejs?.strefyUi?.() ?? [], wr = K.wrog(), P = {}; if (U) { U.naPlan(c.position.x - S.x, c.position.y - S.y, c.position.z, P); oko.x = P.x; oko.g = P.g; oko.h = P.h; oko.odBudowli = K.odBudowli(P); }
      const re = h.rezyser?.stan?.(); if (re && re.waga > 0) P.rez = [re.ujecie, re.miejsce]; return { t, rez: P.rez ?? null, okret: q, oko, az: k.az, kat: k.kat, kuKursowi: zw((k.az + 90) / DEG - Math.atan2(G.okr3d.obrazGracza().rama.R[3], G.okr3d.obrazGracza().rama.R[0])) * DEG, odl: c.odleglosc, near: c.near, fov: c.fov, stan: c.stan, obrys: K.obrys(), droga: K.droga(), wrog: wr && { obrys: K.obrys(wr.f, wr.r), odl: Math.hypot(...[0, 1, 2].map((i) => wr.r.pos[i] - G.okr3d.obrazGracza().rama.pos[i])) }, bitwa: k.bitwa.w, strefy: st.filter((z) => z.x1 > z.x0).map((z) => [z.x0, z.y0, z.x1, z.y1].map(Math.round)), przod: [...c.przod], prawo: [...c.prawo], gora: [...c.gora] }; };
  } const K = window.__kadr, Z = window.__zegar;`;
const NA_KURS = `const naKurs = (q, cel) => { const e = ((cel - q.kurs + 540) % 360 + 360) % 360 - 180, w = window.__kadr.obrot ?? 0, d = e - w * .55; return Math.abs(e) < 1.2 && Math.abs(w) < 1 ? [] : Math.abs(d) < .8 ? [] : [d > 0 ? 'KeyA' : 'KeyD']; };`;

/** Co ile sekund gry staje zegar: na zdjęcie albo na klatkę filmu. */
const FILM = Number(args.film) || 0, krokZdjec = (q) => (q.co > 1000 ? q.co : FILM ? 1 / FILM : Number(args.co) || q.co), CO_ARKUSZ = FILM ? Math.max(1, Math.round(FILM / 2)) : 1;
/** Scena: ustawienie, rozpęd, klatka po klatce. Obietnica \`__kadr.nastepne()\` kończy się, gdy zegar stanął na zdjęcie albo po scenie. */
const uruchom = (q) => `${POMOC} ${NA_KURS} const P = {}, ster = ${q.ster}, koniec = ${q.koniec ?? '() => false'}, m = ${JSON.stringify(q.start ?? null)};
  document.body.classList.remove('bez-hud'); h.ustaw({ pauza: false, klawisze: [] }); h.kamera({ tryb: 'zablokowana' }); G.kam.powrotT = -1; G.kam.zoom = G.kam.zoomCel = G.kam.viewH / 4800; K.idWroga = undefined; K.myszNa(innerWidth / 2, innerHeight * .3);
  const r = G.kam.ring, W1 = r?.rezyser?.W; if (W1) { W1.kiedy.fill(-1e9); W1.naBok = W1.naBokStrona = 0; }      // reżyser pamięta, co niedawno pokazał: scena ma wyglądać tak samo niezależnie od poprzedniej
  if (m) { let X, Y, z, kurs; if (m.x !== undefined) { const w = K.U.naRing(m.x, m.g, m.h, {}); X = K.S.x + w.x; Y = K.S.y + w.y; z = w.z; kurs = w.kurs; } else { const a = K.o.kat - m.s / K.o.r; X = K.S.x + (K.o.r + m.bok) * Math.cos(a); Y = K.S.y + (K.o.r + m.bok) * Math.sin(a); z = m.z ?? 0; kurs = a - Math.PI / 2; } kurs += m.kurs / DEG;
    const postaw = async (v) => { r.podglad = false; r.start = { x: X, y: Y }; await G.F.ustawGracza(X - G.u.X, Y - G.u.Y, z, kurs, Math.cos(kurs) * v, Math.sin(kurs) * v, 0); const o = G.okr3d.obrazGracza(); o.zapisz(); o.zapisz(); };
    await postaw(0); for (let i = 0; i < 240; i++) await h.runFrames(1);
    ${q.wrog ? `{ const a = kurs, w = ${JSON.stringify(q.wrog)}; K.idWroga = await h.ai.dodajW(w.model, { x: X - G.u.X + Math.cos(a) * w.odl - Math.sin(a) * w.bok, y: Y - G.u.Y + Math.sin(a) * w.odl + Math.cos(a) * w.bok, z: w.z, kurs: a + Math.PI }); await h.runFrames(60); }` : ''}
    await postaw(m.v); await h.runFrames(3);
  } else { ${q.przed ?? ''} for (let i = 0; i < 180; i++) await h.runFrames(1); }
  ${q.klawiszNaStart ? `for (const t of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(t, { code: '${q.klawiszNaStart}', bubbles: true }));` : ''}
  const n0 = Z.n, co = ${krokZdjec(q)}, S = K.slad = { dt: 1 / ${FPS}, az: [], kat: [], odl: [] }; let zdj = 0, okK = null, dalej = null, ostK = null; const okret0 = K.okret(); K.obrot = 0; K.wynik = null;
  K.nastepne = () => new Promise((ok) => { okK = ok; Z.stoi = false; if (K.wynik) ok(K.wynik); });
  const oddaj = (w) => { const f = okK; okK = null; Z.stoi = true; f?.(w); };
  Z.stoi = true;
  Z.poKlatce = () => { const t = (Z.n - n0) / ${FPS}, q = K.okret(); if (ostK !== null) K.obrot += ((((q.kurs - ostK + 540) % 360 + 360) % 360 - 180) * ${FPS} - K.obrot) * .3; ostK = q.kurs;
    const k = G.kam; S.az.push(k.az); S.kat.push(k.kat); S.odl.push(k.cam.odleglosc);
    const wr = ${q.myszSama ? 'null' : 'K.wrog()'}; if (wr && Z.n % 2 === 0) { const e = K.rzut(k.cam, G.u.X + wr.r.pos[0], G.u.Y + wr.r.pos[1], wr.r.pos[2]); if (e.g > 1) K.myszNa(Math.max(4, Math.min(innerWidth - 4, e.x)), Math.max(4, Math.min(innerHeight - 4, e.y))); }
    ${q.wKlatce ? `(${q.wKlatce})(q, t, P);` : ''}
    const kon = koniec(q, t, P) || t >= ${q.czas} + .001;
    h.ustaw({ klawisze: kon ? [] : ster(q, t, P) });
    if (kon) { Z.poKlatce = null; K.wynik = { koniec: true, t, bledy: h.stats().bledy, sync: h.stats().pipelineSync, nazwy: h.stats().pipelineSyncNazwy }; return oddaj(K.wynik); }
    if (t >= zdj * co - 1e-4) { zdj++; oddaj(K.poza(t)); } };
  return { od: okret0 };`;

/** Kod sprzątania po scenie: po walce wróg znika, a okręt jest znów cały; z doku i z platformy schodzi na bok, bo następna scena nie dostałaby toru. */
const SPRZATAJ = `${POMOC} Z.stoi = false; Z.poKlatce = null; h.ustaw({ klawisze: [] }); if (K.idWroga !== undefined) { await G.F.usunOkret(K.idWroga); K.idWroga = undefined; h.reset(); await h.runFrames(40); }
  if (h.dok?.stan()?.faza || G.fiz.torStan?.trzyma) { const a = K.o.kat - 290000 / K.o.r; await G.F.ustawGracza(K.S.x + K.o.r * Math.cos(a) - G.u.X, K.S.y + K.o.r * Math.sin(a) - G.u.Y, 0, a - Math.PI / 2); await h.runFrames(20); } await h.runFrames(4); return 1`;

// ---------------------------------------------------------------------------------------------------------------- liczby z pozy
/**
 * Na co patrzy kadr: siatka promieni przez uproszczony przekrój kanału (ściany ±1540 m od osi, dno −2700 m, krawędź miasta −419 m). Mówi, ile ekranu bierze
 * podłoga, ściany i to, co nad krawędzią (miasto, niebo, planeta). Tylko dla oka w kanale; w Zapadlisku, bramie, doku i na torze bez sensu.
 */
export function coWidac(p) {
  const P = { pol: 1540, dno: -2700, krawedz: -419 }; if (Math.abs(p.oko.bok) > P.pol || p.oko.z < P.krawedz) return null;
  const t = Math.tan(p.fov * Math.PI / 360), asp = W / H, n = { podloga: 0, sciany: 0, ponad: 0 };
  // osie: wzdłuż lotu, w bok (kosmos +), w górę — z azymutu wobec kursu okrętu i jego kursu wobec kanału
  const psi = (p.kuKursowi + p.okret.kurs) * Math.PI / 180, kat = p.kat * Math.PI / 180, prz = [Math.sin(kat) * Math.cos(psi), Math.sin(kat) * Math.sin(psi), -Math.cos(kat)], pra = [Math.sin(psi), -Math.cos(psi), 0], gor = [Math.cos(kat) * Math.cos(psi), Math.cos(kat) * Math.sin(psi), Math.sin(kat)];
  let ile = 0;
  for (let i = 0; i < 64; i++) for (let j = 0; j < 36; j++) { const x = ((i + .5) / 32 - 1) * t * asp, y = (1 - (j + .5) / 18) * t, d = [0, 1, 2].map((k) => prz[k] + pra[k] * x + gor[k] * y); ile++;
    const doDna = d[2] < 0 ? (P.dno - p.oko.z) / d[2] : Infinity, doSciany = d[1] ? ((d[1] > 0 ? P.pol : -P.pol) - p.oko.bok) / d[1] : Infinity, L = Math.min(doDna, doSciany);
    if (L === Infinity) n.ponad++; else if (doDna < doSciany) n.podloga++; else if (p.oko.z + d[2] * doSciany < P.krawedz) n.sciany++; else n.ponad++; }
  return Object.fromEntries(Object.entries(n).map(([k, v]) => [k, Math.round(100 * v / ile)]));
}
/**
 * Miejsca, dla których się tamtędy leci: [nazwa, { x, g, h } w planie Palma Nova albo { s, bok, z } na ringu, promień, z jakiej odległości się liczą] [m]. Raport mówi, ile
 * sekund każde było w kadrze, ile pod interfejsem, a ile poza kadrem (Koło liczy się po górnej części obręczy). Zasłaniania przez okręt i budynki nie liczy: to widać na arkuszu.
 */
export const CIEKAWE = [
  ['Brama toru', { s: 302720, bok: 0, z: 900 }, 1900, 14000], ['Korona', { s: null, bok: -10672, z: 8260 }, 900, 16000], ['Koło Fortuny', { x: 10300, g: 1400, h: 1500 }, 1800, 9000], ['Zapadlisko', { x: 9900, g: 1100, h: -900 }, 2200, 7000],
  ['Terminal Manta', { x: 3350, g: 160, h: 120 }, 450, 6000], ['palma', { x: 16020, g: 5258, h: 150 }, 2900, 11000], ['park i Wir', { x: 17650, g: 1400, h: 300 }, 800, 8000]
];
/** Gdzie na ekranie wypadają te miejsca: { nazwa: [x, y, promień px, 'kadr' | 'hud' | 'poza'] }. Korona to długi okap dachu, więc liczy się jej punkt w kierunku środka kadru. */
export function ciekaweNaEkranie(p) {
  const psi = (p.kuKursowi + p.okret.kurs) * Math.PI / 180, kat = p.kat * Math.PI / 180, t = Math.tan(p.fov * Math.PI / 360), O = p.oko, wy = {};
  const f = [Math.sin(kat) * Math.cos(psi), Math.sin(kat) * Math.sin(psi), -Math.cos(kat)], pr = [Math.sin(psi), -Math.cos(psi), 0], g = [Math.cos(kat) * Math.cos(psi), Math.cos(kat) * Math.sin(psi), Math.sin(kat)], il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const [nazwa, m, r, zasieg] of CIEKAWE) {
    let v = null, od = 0;
    if (m.x !== undefined) { if (!(O.x > -20000 && O.x < 45000)) continue; v = [m.x - O.x, O.g - m.g, m.h - O.h]; od = Math.hypot(m.x - p.okret.x, m.g - p.okret.g); }
    else if (m.s === null) { if (!(p.okret.s < 20000 || (p.okret.s > 262000 && p.okret.s < 302000))) continue; v = [Math.abs(m.bok - O.bok) / Math.tan(Math.max(.35, Math.abs(psi) + .45)), m.bok - O.bok, m.z - O.z]; od = 0; }
    else { v = [m.s - O.s, m.bok - O.bok, m.z - O.z]; od = Math.abs(m.s - p.okret.s); }
    if (od > zasieg || (m.x !== undefined && v[0] < -r && Math.abs(psi) < .8)) continue;
    const k = il(f, v), x = W / 2 * (1 + il(pr, v) / (k * t * W / H)), y = H / 2 * (1 - il(g, v) / (k * t)), px = H / 2 * r / (k * t), w = k > 100 && x > 0 && x < W && y > 0 && y < H;
    wy[nazwa] = [Math.round(x), Math.round(y), Math.round(Math.abs(px)), !w ? 'poza' : p.strefy.some((z) => x > z[0] && x < z[2] && y > z[1] && y < z[3]) ? 'hud' : 'kadr'];
  }
  return wy;
}
const pole = (r) => Math.max(0, r[2] - r[0]) * Math.max(0, r[3] - r[1]), wspolne = (a, b) => pole([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
const wKadrze = (o) => (o ? [Math.max(0, o.x0), Math.max(0, o.y0), Math.min(W, o.x1), Math.min(H, o.y1)] : null);
/** Skrót kadru: górny brzeg kadru [° nad poziomem], ile ekranu zajmuje okręt, ile z niego przykrywa interfejs, gdzie jest droga przed dziobem i wróg. */
function skrot(p) {
  const o = wKadrze(p.obrys), S = p.strefy, d = p.droga, w = p.wrog && wKadrze(p.wrog.obrys), procent = (r) => (r && pole(r) ? Math.round(100 * Math.min(1, S.reduce((s, z) => s + wspolne(r, z), 0) / pole(r))) : 0), punkt = d.g > 0 && d.x > 0 && d.x < W && d.y > 0 && d.y < H;
  return { okretProcent: o ? +(100 * pole(o) / (W * H)).toFixed(1) : null, okretPodHud: procent(o), gornyBrzeg: Math.round(p.kat - 90 + p.fov / 2), srodekOkretu: o && [+((o[0] + o[2]) / 2 / W).toFixed(2), +((o[1] + o[3]) / 2 / H).toFixed(2)], droga: punkt ? [+(d.x / W).toFixed(2), +(d.y / H).toFixed(2)] : 'poza kadrem', drogaPodHud: punkt && S.some((z) => d.x > z[0] && d.x < z[2] && d.y > z[1] && d.y < z[3]), drogaZaOkretem: !!(punkt && o && d.x > o[0] && d.x < o[2] && d.y > o[1] && d.y < o[3]),
    ...(p.wrog ? { wrog: w && pole(w) > 0 ? { odl: Math.round(p.wrog.odl), px: Math.round(Math.max(w[2] - w[0], w[3] - w[1])), podHud: procent(w) } : { odl: Math.round(p.wrog.odl), px: 0 } } : {}), widac: coWidac(p), ciekawe: ciekaweNaEkranie(p) };
}
/** Spokój kamery w całej scenie, klatka po klatce: obrót i pochylanie [°/s], ich przyspieszenie [°/s²], zbliżanie [część odległości na s]. */
function ruch(S) {
  const f = 1 / S.dt, zw = (a) => ((a + 540) % 360 + 360) % 360 - 180, r = (L, roz) => { const v = [], a = []; for (let i = 1; i < L.length; i++) v.push(roz(L[i], L[i - 1]) * f); for (let i = 1; i < v.length; i++) a.push((v[i] - v[i - 1]) * f); const naj = (q) => +q.reduce((m, x) => Math.max(m, Math.abs(x)), 0).toFixed(2); return { v: naj(v), a: naj(a) }; };
  const az = r(S.az, (a, b) => zw(a - b)), kat = r(S.kat, (a, b) => a - b), odl = r(S.odl, (a, b) => Math.log(a / b)); return { klatek: S.az.length, obrot: az.v, obrotPrzysp: az.a, pochylanie: kat.v, pochylaniePrzysp: kat.a, zblizanie: odl.v };
}

// ---------------------------------------------------------------------------------------------------------------- arkusze
const ARKUSZ = `import sys, json
from PIL import Image, ImageDraw, ImageFont
Q = json.load(sys.stdin); w, h, kol = Q['w'], Q['h'], Q['kolumn']; op = 40
def czcionka(r):
    for n in ('segoeui.ttf', 'arial.ttf', 'DejaVuSans.ttf'):
        try: return ImageFont.truetype(n, r)
        except OSError: pass
    return ImageFont.load_default()
f, F = czcionka(15), czcionka(24); K = Q['kadry']; wierszy = (len(K) + kol - 1) // kol
A = Image.new('RGB', (kol * (w + 6) + 6, 46 + wierszy * (h + op + 6)), (16, 20, 26)); d = ImageDraw.Draw(A); d.text((10, 8), Q['tytul'], font=F, fill=(232, 225, 205))
for i, k in enumerate(K):
    x, y = 6 + (i % kol) * (w + 6), 46 + (i // kol) * (h + op + 6)
    if k.get('plik'):
        I = Image.open(k['plik']); I.draft('RGB', (w * 2, h * 2)); A.paste(I.convert('RGB').resize((w, h), Image.LANCZOS), (x, y))
    for j, t in enumerate(k['opis']): d.text((x + 4, y + h + 1 + 18 * j), t, font=f, fill=(190, 205, 215))
A.save(Q['out'], quality=88)`;
function arkusz(out, tytul, kadry, kolumn = 4) {
  const w = kolumn > 3 ? 624 : 760, r = spawnSync('python', ['-c', ARKUSZ], { input: JSON.stringify({ out, tytul, kadry, kolumn, w, h: Math.round(w * H / W) }), encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } });
  if (r.status) zle(`arkusz ${tytul}: ${(r.stderr || String(r.error)).slice(-300)}`);
}
const opisKadru = (p, k) => { const q = p.okret, m = q.x > -14000 && q.x < 40000 ? `x ${(q.x / 1000).toFixed(1)} g ${(q.g / 1000).toFixed(1)} km` : `łuk ${(q.s / 1000).toFixed(1)} km, bok ${(q.bok / 1000).toFixed(1)}`; return [`${p.t.toFixed(FILM || Number(args.co) % 1 ? 1 : 0)} s  ${m}  z ${Math.round(q.z)}  v ${Math.round(q.v)}`, `kadr ${Math.round(p.kuKursowi)}° od kursu, kąt ${Math.round(p.kat)}° (góra kadru ${k.gornyBrzeg > 0 ? '+' : ''}${k.gornyBrzeg}°), oko ${Math.round(p.odl)} m  okręt ${k.okretProcent}%${k.okretPodHud ? `, pod HUD ${k.okretPodHud}%` : ''}${p.rez ? '  · ' + p.rez.filter(Boolean).join(' ') : ''}`]; };

// ---------------------------------------------------------------------------------------------------------------- przejście modułów, start
/** Przejście grafu modułów przez Vite, zanim wejdzie Chrome (wzór i powód: `miasto-b.mjs`): zimny cache daje stronie dwa egzemplarze three. */
async function przejdzGraf() {
  for (let proba = 0; ; proba++) {
    const { server: s, base } = await startVite(5650 + Math.floor(Math.random() * 40)), byly = new Set(['/gra.html']), kolejka = ['/gra.html'], bledy = []; let pracuje = 0;
    const wez = async (u) => { const r = await fetch(base + u), t = await r.text(); if (!r.ok) return void bledy.push(`${r.status} ${u} ${t.slice(0, 160)}`); for (const m of t.matchAll(/(?:from\s*|import\s*\(?\s*|src=)["'](\/[^"'\s]+)["']/g)) if (!/\.(png|jpg|webp|glb|bin|css)(\?|$)/.test(m[1]) && !byly.has(m[1])) { byly.add(m[1]); kolejka.push(m[1]); } };
    await new Promise((ok) => { const krok = () => { while (pracuje < 8 && kolejka.length) { pracuje++; wez(kolejka.shift()).catch((e) => bledy.push(String(e))).finally(() => { pracuje--; krok(); }); } if (!pracuje && !kolejka.length) ok(); }; krok(); });
    await sleep(2000); await s.close();
    if (!bledy.length || proba === 2) { console.log(`graf modułów: ${byly.size}, błędów ${bledy.length}`); return bledy; }
  }
}
{ const b = await przejdzGraf(); if (b.length) { console.log(b.slice(0, 10).join('\n')); process.exit(1); } if (args.graf) process.exit(0); }
mkdirSync(OUT, { recursive: true });
const T0 = Date.now(), chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome), TC = Date.now();
await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: ZEGAR });
let server = null, kod = 0;
const raport = { czas: new Date().toISOString(), rozm: [W, H], fps: FPS, wersje: {}, uwagi: [] };
function zle(t) { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; }
// Runda z wybranymi scenami dopisuje się do raportu poprzedniej: baza zostaje, a poprawia się tylko to, co było robione.
if (args.sceny || args.wersje || args.proby) try { const { wersje, koszt: k } = JSON.parse(readFileSync(join(OUT, 'raport.json'), 'utf8')); raport.wersje = wersje ?? {}; raport.koszt = k; } catch { /* pierwsza runda w tym katalogu */ }
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server?.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); writeFileSync(join(OUT, 'raport.json'), JSON.stringify(raport, null, 1)); await zamknij(); process.exit(3); }, (Number(args.limit) || 1200) * 1000).unref();
const js = async (w, t = 120000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));

async function wczytaj() {
  let base; ({ server, base } = await startVite(5950 + Math.floor(Math.random() * 40)));
  const t0 = Date.now(); let zgloszony = false;
  await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy&torRingu=wlaczony&podejscieC=BRAMA&miastoRozrywki=palma&dworceRingu=wl&dokOkretu=wlaczony${args.okret ? '&okretGracza=' + args.okret : ''}${args.query ? '&' + args.query : ''}` });
  for (;;) {
    const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null);
    if (s?.error && !zgloszony) { zgloszony = true; zle('strona: ' + s.error); }
    if (s?.ready) break;
    if (Date.now() - t0 > 300000) throw new Error('strona nie wstała: ' + logi.errors().slice(0, 5).map((l) => String(l).slice(0, 300)).join(' | '));
    await sleep(500);
  }
  raport.startS = Math.round((Date.now() - t0) / 1000); console.log(`gra gotowa po ${raport.startS} s`);
  await js(`${POMOC} h.kamera({ tryb: 'zablokowana' }); Z.wlacz(); await h.runFrames(30); return 1`);
}

/** Mała klatka filmu, z interfejsem: tak widzi to gracz. */
const klatkaFilmu = async (plik) => { const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 86, clip: { x: 0, y: 0, width: W, height: H, scale: 960 / W } }); writeFileSync(plik, Buffer.from(data, 'base64')); };
const zdjecie = async (plik) => { const { data } = await cdp.send('Page.captureScreenshot', args.png ? { format: 'png' } : { format: 'jpeg', quality: 92 }); writeFileSync(plik, Buffer.from(data, 'base64')); return plik; };
const mysz = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });

async function scena(nazwa, wersja) {
  const q = SCENY[nazwa]; if (!q) return zle('nieznana scena ' + nazwa);
  const dir = join(OUT, wersja ?? '', nazwa), t0 = Date.now(), roz = args.png ? 'png' : 'jpg', kadry = []; mkdirSync(dir, { recursive: true });
  await js(uruchom(q), 60000);
  let w, strzela = false, nrFilmu = 0;
  for (;;) {
    w = await js(`return await window.__kadr.nastepne()`, 60000);
    if (w.koniec) break;
    if (FILM) { await klatkaFilmu(join(dir, `film-${String(nrFilmu).padStart(4, '0')}.jpg`)); }
    if (nrFilmu++ % CO_ARKUSZ) continue;
    const n = String(kadry.length).padStart(2, '0'), plik = join(dir, `${n}-hud.${roz}`), bez = join(dir, `${n}-bez.${roz}`);
    if (!FILM) await zdjecie(plik); await js("document.body.classList.add('bez-hud'); await window.__zegar.przerysuj(); return 1"); await zdjecie(bez); await js("document.body.classList.remove('bez-hud'); return 1");
    kadry.push({ ...w, plik, bez, skrot: skrot(w) });
    // Spust lewym przyciskiem, tak jak u gracza; kursor prowadzi za wrogiem scena.
    if (q.ogien && !strzela && w.t >= q.ogien[0] && w.t < q.ogien[1]) { strzela = true; await mysz('mousePressed', Math.max(4, Math.min(W - 4, w.wrog?.obrys ? (w.wrog.obrys.x0 + w.wrog.obrys.x1) / 2 : W / 2)), Math.max(4, Math.min(H - 4, w.wrog?.obrys ? (w.wrog.obrys.y0 + w.wrog.obrys.y1) / 2 : H / 3))); }
    if (strzela && w.t >= q.ogien[1]) { strzela = false; await mysz('mouseReleased', W / 2, H / 3); }
  }
  if (strzela) await mysz('mouseReleased', W / 2, H / 3);
  const slad = await js('return window.__kadr.slad'); await js(SPRZATAJ);
  const sr = (f) => { const L = kadry.map(f).filter((x) => x !== null && x !== undefined); return L.length ? +(L.reduce((a, b) => a + b, 0) / L.length).toFixed(1) : null; };
  const o = { zdjec: kadry.length, trwala: +((Date.now() - t0) / 1000).toFixed(0), ruch: ruch(slad), okretProcent: sr((k) => k.skrot.okretProcent), okretPodHud: sr((k) => k.skrot.okretPodHud), podloga: sr((k) => k.skrot.widac?.podloga), sciany: sr((k) => k.skrot.widac?.sciany), ponad: sr((k) => k.skrot.widac?.ponad),
    kadrObrocony: +Math.max(0, ...kadry.map((k) => Math.abs(k.kuKursowi))).toFixed(1), drogaPozaKadrem: kadry.filter((k) => k.skrot.droga === 'poza kadrem').length, drogaZaOkretem: kadry.filter((k) => k.skrot.drogaZaOkretem).length };
  // sekundy każdego miejsca w kadrze, pod interfejsem i poza kadrem
  for (const k of kadry) for (const [n, q2] of Object.entries(k.skrot.ciekawe)) { const c = (o.ciekawe ??= {})[n] ??= { kadr: 0, hud: 0, poza: 0 }; c[q2[3]] += krokZdjec(q) * CO_ARKUSZ; }
  ((raport.wersje[wersja ?? 'dzis'] ??= {})[nazwa]) = o;
  writeFileSync(join(dir, 'pozy.json'), JSON.stringify({ scena: nazwa, wersja, opis: q.opis, ...o, kadry: kadry.map(({ plik, bez, ...k }) => k), slad: { dt: slad.dt, az: slad.az.map((x) => +x.toFixed(3)), kat: slad.kat.map((x) => +x.toFixed(3)), odl: slad.odl.map(Math.round) } }));
  console.log(nazwa.padEnd(15), `${kadry.length} zdjęć w ${o.trwala} s  okręt ${o.okretProcent}% kadru  podłoga ${o.podloga ?? '–'}% ściany ${o.sciany ?? '–'}%  obrót kamery do ${o.ruch.obrot}°/s, pochylanie do ${o.ruch.pochylanie}°/s  droga poza kadrem ${o.drogaPozaKadrem}, za okrętem ${o.drogaZaOkretem}`);
  if (o.ciekawe) console.log(' '.repeat(15), Object.entries(o.ciekawe).map(([n, c]) => `${n}: w kadrze ${c.kadr} s, pod interfejsem ${c.hud}, poza ${c.poza}`).join(' · '));
  if (w.bledy?.length) zle(`${nazwa}: ${JSON.stringify(w.bledy).slice(0, 500)}`);
  if (w.sync) zle(`${nazwa}: pipeline w klatce ${w.sync} ${JSON.stringify(w.nazwy).slice(0, 300)}`);
  if (!kadry.length) return zle(`${nazwa}: bez zdjęć`);
  const tyt = `${nazwa}${wersja ? ' · ' + wersja : ''} — ${q.opis}`, L = (co) => kadry.map((k) => ({ plik: k[co], opis: opisKadru(k, k.skrot) })), baza = join(OUT, wersja ?? '', 'arkusz-' + nazwa);
  if (!FILM) arkusz(baza + '.jpg', tyt + ' (z interfejsem)', L('plik')); arkusz(baza + '-bez.jpg', tyt + ' (bez interfejsu)', L('bez'));
  return kadry;
}

/** Krok kamery w prawdziwej klatce: profil V8 podczas lotu, czas funkcji razem z tym, co woła, na klatkę. Wynik osobno dla każdej wersji kamery. */
async function koszt(wersja = 'dzis', miejsca = [['kanał miasta A', { s: 270000, bok: 0, kurs: 0, v: 550 }], ['Palma Nova', { x: -500, g: -2160, h: 419, kurs: 0, v: 550 }]], sekund = 7) {
  const K = (raport.koszt ??= {})[wersja] = {};
  for (const [nazwa, start] of miejsca) {
    await js(uruchom({ start, czas: 9999, co: 9999, ster: (q) => ['KeyW', ...naKurs(q, 0)] }), 60000); await js('await window.__kadr.nastepne(); window.__zegar.stoi = false; return 1');
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 100 }); await cdp.send('Profiler.start');
    const n = await js(`const Z = window.__zegar, a = Z.n; await new Promise((ok) => setTimeout(ok, ${sekund * 1000})); return Z.n - a`), { profile: P } = await cdp.send('Profiler.stop');
    const wezly = new Map(P.nodes.map((q) => [q.id, q])), wlasny = new Map(); P.samples.forEach((id, i) => wlasny.set(id, (wlasny.get(id) || 0) + P.timeDeltas[i]));
    const razem = (q) => (wlasny.get(q.id) || 0) + (q.children ?? []).reduce((s, id) => s + razem(wezly.get(id)), 0), w = {};
    const szukane = [['krokKamery', /gra\/kamera\.js/, 'krok kamery'], ['przedKrokiem', /gra\/kadr\/modul\.js/, 'cele i kadr bitwy'], ['rozpoznajRing', /kadrRingu\.js/, 'w tym rozpoznanie ringu'], ['klatka', /gra\/start\.js/, 'cała klatka strony']];
    for (const [f, plik, opis] of szukane) { let us = 0; for (const q of P.nodes) if (q.callFrame.functionName === f && plik.test(q.callFrame.url)) us += razem(q); w[opis] = +(us / 1000 / n).toFixed(4); }
    K[nazwa] = { klatek: n, msNaKlatke: w }; console.log(`koszt, ${wersja}, ${nazwa}: ${n} klatek`, JSON.stringify(w)); await js(SPRZATAJ);
  }
}

/** Przelot kanałem przez miasto A w zwykłym zegarze, bez zdjęć: jak długie są klatki u gracza. */
async function lotKlatek(sekund, wersje) {
  for (const v of wersje.length ? wersje : [null]) {
    if (v !== null) await js(`h.przelaczniki.ustaw(${JSON.stringify(PRZELACZNIK.id)}, ${JSON.stringify(v)}); await h.runFrames(4); return 1`);
    await js(uruchom({ start: { s: 264000, bok: 0, kurs: 0, v: 550 }, czas: 9999, co: 9999, ster: (q) => ['KeyW', ...naKurs(q, 0)] }), 60000); await js('await window.__kadr.nastepne(); window.__zegar.stoi = false; window.__zegar.wl = false; await h.runFrames(60); return 1');
    const w = await js(`const a = h.stats(), L = [], C = [], T = performance.now(); let p = T; while (performance.now() - T < ${sekund * 1000}) { await new Promise((ok) => requestAnimationFrame(ok)); const q = performance.now(); L.push(q - p); C.push(h.stats().klatka?.cpuMs ?? 0); p = q; }
      const b = h.stats(), m = (A, k) => { const c = A.slice(3).sort((x, y) => x - y); return +c[Math.min(c.length - 1, Math.floor(c.length * k))].toFixed(2); }; window.__zegar.wlacz();
      return { klatek: L.length, mediana: m(L, .5), p95: m(L, .95), p99: m(L, .99), najdluzsza: m(L, 1), procesorMediana: m(C, .5), procesorP99: m(C, .99), pipeline: b.pipelineSync - a.pipelineSync, bledy: b.bledy.length - a.bledy.length };`, sekund * 1000 + 60000);
    (raport.lot ??= {})[v ?? 'dzis'] = w; console.log(`lot ${sekund} s, ${v ?? 'dzis'}:`, JSON.stringify(w)); if (w.pipeline || w.bledy) zle(`lot ${v ?? 'dzis'}: pipeline'y ${w.pipeline}, błędy ${w.bledy}`); await js(SPRZATAJ);
  }
}
const proby = async (wybor) => { const m = await import('./kadr-ringu-proby.mjs'); await m.proby({ js, cdp, uruchom, SPRZATAJ, zdjecie, arkusz, zle, raport, OUT, W, H, FPS, wybor }); };

const PODPIS = { wylaczony: 'dziś', filmowy: 'reżyser', spokojny: 'reżyser spokojny' };
/** Arkusz porównawczy: pierwsza wersja w górnym rzędzie, następne pod nią, w jednej kolumnie ta sama chwila lotu. */
async function porownaj(wersje, nazwy, wyniki) {
  for (const n of nazwy) {
    const L = wersje.map((w) => wyniki[w]?.[n]); if (L.some((q) => !q?.length)) continue; const ile = Math.max(...L.map((q) => q.length)), kol = 4;
    for (const [co, dopisek] of FILM ? [['bez', '']] : [['bez', ''], ['plik', '-hud']]) {
      const kadry = [];
      for (let i = 0; i < ile; i += kol) L.forEach((q, j) => { for (let k = i; k < i + kol; k++) { const d = q[k] && opisKadru(q[k], q[k].skrot), p = PODPIS[wersje[j]] ?? wersje[j]; kadry.push(d ? { plik: q[k][co], opis: [`${p.toUpperCase()}  ${d[0]}`, d[1]] } : { opis: [k < ile ? p + ': koniec lotu' : ''] }); } });
      // Długa sekwencja idzie na kilka stron, żeby dało się ją obejrzeć w całości.
      const strona = kol * wersje.length * (wersje.length > 2 ? 4 : 6), stron = Math.ceil(kadry.length / strona);
      for (let s = 0; s < stron; s++) arkusz(join(OUT, `porownanie-${n}${dopisek}${stron > 1 ? `-${s + 1}` : ''}.jpg`), `${n} — ${SCENY[n].opis}  (u góry ${wersje.map((v) => PODPIS[v] ?? v).join(', niżej ')})${stron > 1 ? `  ${s + 1}/${stron}` : ''}`, kadry.slice(s * strona, (s + 1) * strona), kol);
    }
    if (FILM) film(n, wersje);
  }
}
const KLEJ = `import sys, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
Q = json.load(sys.stdin); out = Path(Q['out']); out.mkdir(parents=True, exist_ok=True)
try: f = ImageFont.truetype('segoeui.ttf', 22)
except OSError: f = ImageFont.load_default()
L = [sorted(Path(k).glob('film-*.jpg')) for k in Q['katalogi']]
for i in range(max(map(len, L))):
    I = [Image.open(q[min(i, len(q) - 1)]).convert('RGB') for q in L]; w, h = I[0].size
    A = Image.new('RGB', (w * len(I), h + 36), (16, 20, 26)); d = ImageDraw.Draw(A)
    for j, q in enumerate(I): A.paste(q, (j * w, 36)); d.text((j * w + 12, 4), Q['nazwy'][j] + f"   {i / Q['fps']:.1f} s", font=f, fill=(232, 225, 205))
    A.save(out / f'{i:04d}.png', compress_level=1)`;
/** Film obok siebie (.webm) koderem z Blendera; klatki zostają w katalogach scen. */
function film(n, wersje) {
  const png = join(OUT, 'png-' + n), wynik = join(OUT, `film-${n}.webm`), blender = ['5.2', '5.1', '5.0'].map((v) => `C:/Program Files/Blender Foundation/Blender ${v}/blender.exe`).find(existsSync);
  const r = spawnSync('python', ['-c', KLEJ], { input: JSON.stringify({ out: png, fps: FILM, katalogi: wersje.map((v) => join(OUT, v, n)), nazwy: wersje.map((v) => PODPIS[v] ?? v) }), encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } }); if (r.status) return zle(`film ${n}: ${(r.stderr || String(r.error)).slice(-300)}`);
  DO_KODOWANIA.push(() => { if (!blender) return zle('film: nie ma Blendera, zostały klatki w ' + png); const b = spawnSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', join(repo, 'scripts/blender/propaganda/koduj.py'), '--', png, wynik, String(FILM), 'MEDIUM'], { encoding: 'utf8' }); if (b.status) return zle(`film ${n}: ${(b.stderr || b.stdout || String(b.error)).slice(-400)}`); rmSync(png, { recursive: true, force: true }); console.log('film', wynik); });
}
/** Kodowanie filmów czeka na zamknięcie Chrome: kolejka jest wspólna dla całego komputera. */
const DO_KODOWANIA = [];
async function przebieg(nazwy, wersje) {
  const wyniki = {}, id = JSON.stringify(PRZELACZNIK.id);
  for (const v of wersje.length ? wersje : [null]) {
    if (v !== null) { const jest = await js(`return h.przelaczniki.lista().some((q) => q.id === ${id}) ? (h.przelaczniki.ustaw(${id}, ${JSON.stringify(v)}), await h.runFrames(4), h.przelaczniki.wartosc(${id})) : null`); if (jest !== v) { zle(`przełącznik ${PRZELACZNIK.id}: ${jest === null ? 'gra go nie ma' : 'nie przyjął wartości ' + v}`); continue; } console.log('== ' + v); }
    const W0 = wyniki[v ?? 'dzis'] = {}; for (const n of nazwy) try { W0[n] = await scena(n, v); } catch (e) { zle(`${n}: ${String(e?.message ?? e).slice(0, 700)}`); await js(SPRZATAJ).catch(() => {}); }
    if (v !== null && KOSZT) await koszt(v);
  }
  if (wersje.length > 1) await porownaj(wersje, nazwy, wyniki);
}
/** Praca na żywo: polecenia z pliku, aż przyjdzie „koniec”, skończy się limit albo minie pięć minut ciszy (kolejka Chrome jest wspólna). */
async function sesja() {
  const plik = join(OUT, 'polecenia.txt'); let nr = 0, cisza = Date.now(), wersje = lista(args.wersje, []); writeFileSync(plik, ''); console.log('SESJA: polecenia w', plik);
  for (;;) {
    const L = readFileSync(plik, 'utf8').split('\n').map((q) => q.trim()).filter(Boolean); if (nr >= L.length) { if (Date.now() - cisza > 300000) return console.log('sesja: pięć minut ciszy'); await sleep(500); continue; }
    const [co, ...r] = L[nr++].split(' '), reszta = r.join(' '), t0 = Date.now();
    try {
      if (co === 'koniec') return;
      if (co === 'sceny') await przebieg(lista(reszta, []), wersje); else if (co === 'wersje') { const [a, b] = reszta.split('='); if (b) PRZELACZNIK.id = a; wersje = reszta === '0' ? [] : lista(b ?? a, []); } else if (co === 'koszt') await koszt(); else if (co === 'lot') await lotKlatek(Number(reszta) || 30, wersje); else if (co === 'proby') await proby(lista(reszta || undefined, null)); else if (co === 'js') console.log('js', JSON.stringify(await js(reszta)).slice(0, 4000));
      else if (co === 'przeladuj') { logi.clear?.(); await cdp.send('Page.navigate', { url: 'about:blank' }); await server.close(); const b = await przejdzGraf(); if (b.length) throw new Error(b.slice(0, 4).join(' | ')); await wczytaj(); } else console.log('nieznane polecenie', co);
    } catch (e) { zle(`${co}: ${String(e?.message ?? e).slice(0, 700)}`); }
    console.log(`#${nr} gotowe: ${co} ${reszta.slice(0, 60)} (${((Date.now() - t0) / 1000).toFixed(0)} s)`); cisza = Date.now();
  }
}

// ---------------------------------------------------------------------------------------------------------------- pomiar w Node
/** Krok kamery na prawdziwym układzie ringu z Palma Nova i torem: lot kanałem, każda klatka w innym miejscu. Czas i bajty na krok. */
async function procesor() {
  const wez = (p) => import(new URL('../../' + p, import.meta.url)), [{ ukladStoczni }, { ustawMiastoB }, { utworzUkladB }, { ustawPrzerwe21 }, { zbudujDuzyUklad }, { wejscieStoczni }, { utworzKadrRingu }, { utworzKamere, krokKamery }, { daneMiasta }, { allocatedBytes }, { utworzTrase21 }, { utworzKadrToru }] = await Promise.all(['src/game/ringStocznia/ukladStoczni.js', 'src/game/miastoB/wyciecia21.js', 'src/game/miastoB/uklad.js', 'src/game/tor21/przerwa21.js', 'src/gra/duzyUklad.js', 'src/gra/stocznia/stanStoczni.js', 'src/gra/stocznia/kadrRingu.js', 'src/gra/kamera.js', 'tests/helpers/miastoB.mjs', 'tests/helpers/alokacje.mjs', 'src/game/tor21/trasa21.js', 'src/gra/tor/kadrToru.js'].map(wez));
  const we = wejscieStoczni(zbudujDuzyUklad(), [], 'C'); ustawPrzerwe21(we.orbita); const D = daneMiasta(), B = utworzUkladB({ orbita: we.orbita, ...D }); ustawMiastoB(we.orbita, B, { bastiony: true }); const U = ukladStoczni(we), o = U.droga.orbita, S = U.srodekRingu;
  const lot = (s0, bok, z, v, tor) => { const k = utworzKamere(W, H), u = { X: S.x + o.r, Y: S.y }, wej = { u, dt: 1 / 60, poza: [0, 0, z], v: [0, 0], R: new Float64Array(9), kule: null }; k.ring = utworzKadrRingu(U); if (tor) { k.ring.tor = utworzKadrToru(utworzTrase21(o, { rozjazdy: true })); k.ring.tor.trzyma = true; }
    return (i) => { const s = s0 + (i % 3000) * v / 60, a = o.kat - s / o.r, kurs = a - Math.PI / 2; wej.poza[0] = S.x + (o.r + bok) * Math.cos(a) - u.X; wej.poza[1] = S.y + (o.r + bok) * Math.sin(a) - u.Y; wej.R[0] = Math.cos(kurs); wej.R[3] = Math.sin(kurs); wej.v[0] = v * Math.cos(kurs); wej.v[1] = v * Math.sin(kurs); krokKamery(k, wej); }; };
  for (const [nazwa, f] of [['poza ringiem', lot(270000, 60000, 0, 550)], ['kanał, dworzec R01', lot(-15000, 0, 0, 550)], ['kanał, miasto A', lot(265000, 0, 0, 550)], ['brama G0001', lot(-17974, 6000, 0, 0)], ['kanał, Palma Nova', lot(1900067, 0, 0, 550)], ['tor', lot(400000, 0, -900, 6000, true)]]) {
    for (let i = 0; i < 60000; i++) f(i); await sleep(150); const L = []; for (let r = 0; r < 40; r++) { const t = process.hrtime.bigint(); for (let i = 0; i < 2000; i++) f(i + r * 71); L.push(Number(process.hrtime.bigint() - t) / 2000 / 1000); } L.sort((a, b) => a - b);
    console.log(nazwa.padEnd(20), `${L[20].toFixed(2)} µs na krok (najwolniejsza seria ${L[39].toFixed(2)}), śmieci ${(allocatedBytes(f, 3000) / 3000).toFixed(0)} B na krok`);
  }
}

try {
  await wczytaj();
  if (args.proby) await proby(args.proby === '1' ? null : lista(args.proby, []));
  else await przebieg(WYBOR, lista(args.wersje, []));
  if (args.lot) await lotKlatek(Number(args.lot) || 30, lista(args.wersje, []));
  if (KOSZT && !args.wersje && !args.proby) await koszt();
  if (args.sesja) await sesja();
} catch (e) { zle(String(e?.stack || e).slice(0, 1500)); await zdjecie(join(OUT, 'blad.jpg')).catch(() => {}); }
for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 500));
raport.trwalo = { wKolejceS: Math.round((TC - T0) / 1000), rundaS: Math.round((Date.now() - TC) / 1000) }; writeFileSync(join(OUT, 'raport.json'), JSON.stringify(raport, null, 1));
await zamknij(); for (const f of DO_KODOWANIA) f(); console.log(`runda ${raport.trwalo.rundaS} s`, kod ? 'BŁĄD' : 'OK', OUT); process.exit(kod);
