// LEKKA GRA — próba modułów nowej gry bez całego świata: prawdziwa fizyka w workerze, prawdziwe moduły `src/gra/`, okręty, Słońce i planety w Core3D,
// ale bez ringu, pasa asteroid i stoczni. Wstaje w kilkanaście sekund i bierze ~2 GB pamięci zamiast ~11, więc nadaje się do PANELU PRZEGLĄDARKI
// aplikacji (nie wymaga kolejki Chrome). Obraz całości, płynność i pipeline'y w klatce sprawdza prawdziwa gra (`interfejs-gra.mjs`, `gra-zrzuty.mjs`).
//
//   /scripts/webgpu/gra-lekka.html?okretGracza=supercapital-mars[&gpu=1][&planety=1][&modele=custos,hasta][&moduly=naped,walka,…]
//   bez `gpu=1` — sam interfejs na tle (0,5 GB; hologramu i scen 3D nie ma), `planety=1` — Słońce, niebo i planety gry, `modele` — dodatkowe okręty
//   (wczytują się tylko wymienione, gracz i Bellator). Po rozgrzewce strona oddaje kopie geometrii tak samo jak gra (`src/gra/pamiec.js`), więc moduł,
//   który czyta je później, psuje się i tutaj; `pamiec=0` — bez tego.
//
// KLATKI PUSZCZA SKRYPT: `await klatki(n)` (ukryty panel nie dostaje rAF), `pompuj(true)` — same z siebie. `__gra` jak w grze, `__ctx`, `__moduly`,
// `__bledy` (bez powtórzeń), `__czasy` (średni czas haków [ms]); `F.floty`, `F.dodajOkret` czekają na kroki fizyki, więc nie `await` przed klatkami.
const P = new URLSearchParams(location.search), OKRET = P.get('okretGracza') || 'atlas', GPU = P.get('gpu') === '1', PLANETY = GPU && P.get('planety') === '1';
const MODULY = (P.get('moduly') || 'naped,walka,tarcze,wnetrznosci,mysliwce,ai,mapa,wezwania,uzbrojenie,kadr,interfejs,przelaczniki').split(',');
const WCZYTAJ = new Set([OKRET, 'bellator', ...(P.get('modele') || '').split(',').filter(Boolean)]);
const S = { mysz: { x: innerWidth * 0.6, y: innerHeight * 0.36, lewy: false, prawy: false, srodek: false, shift: false, ost: 0 }, bron: 'lekka', pauza: false, bledy: [], uwagi: [], czasy: {}, klatki: 0, fps: 0, wlot: null, trybKukiel: 'dzialajace', czesci: new Float64Array(6) };
const zglos = (t) => { t = String(t).slice(0, 900); if (S.bledy.length < 40 && !S.bledy.some((q) => q.slice(0, 120) === t.slice(0, 120))) { S.bledy.push(t); console.warn(t); } };
addEventListener('error', (e) => zglos(`JS ${e.message} @ ${e.filename}:${e.lineno}`)); addEventListener('unhandledrejection', (e) => zglos(`Promise ${e.reason?.stack || e.reason}`));
{ const h = await (await fetch('/gra.html')).text(), st = document.createElement('style'); st.textContent = [...h.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n') + (GPU ? '' : '#gl{background:radial-gradient(circle at 75% 30%,#7fa6c8 0 12%,#24425c 22%,#0a1018 46%,#040509)}'); document.head.prepend(st); }

const wez = (...L) => Promise.all(L.map((p) => import(p)));
const [MOD, U, K, OK, MAPA, DUZY, KULE, PRZ, AK, HAKI, SWIAT, OBR, LODY, CIEN, ZEG, STALE, THREE, { Core3D }] = await wez('/src/okrety-szkielet/modele.js', '/src/gra/uklad.js', '/src/gra/kamera.js', '/src/gra/okrety.js', '/src/gra/mapaUkladu.js', '/src/gra/duzyUklad.js', '/src/gra/cialaNiebieskie.js', '/src/gra/przelaczniki.js',
  '/src/gra/akcje.js', '/src/gra/hakiModulow.js', '/src/gra/swiat.js', '/src/3d/okretySzkielet/obrazOkretow.js', '/src/gra/lod.js', '/src/3d/sunShadowMask.js', '/src/game/simClock.js', '/src/okrety-szkielet/stale.js', '/src/3d/planet3d.assets.js', '/src/3d/core3d.js');
const { SimClock } = ZEG, { DT } = STALE;
// pliki pozostałych modeli „nie istnieją”: gra pomija takie okręty sama
const kat = (k) => `${MOD.MODELE_SZKIELETU[k].kat}/`, inne = Object.keys(MOD.MODELE_SZKIELETU).filter((k) => !WCZYTAJ.has(k)).map(kat), pobierz = window.fetch.bind(window);
window.fetch = (u, o) => (inne.some((k) => String(u).includes(k)) ? Promise.resolve(new Response('', { status: 404 })) : pobierz(u, o));

const hak = window.__gra = { ready: false, error: null }, kanwa = document.getElementById('gl'); let W = innerWidth, H = innerHeight; kanwa.width = W; kanwa.height = H;
const uklad = DUZY.zbudujDuzyUklad(MAPA.ZIARNO_STARTU, 'wyl'), start = MAPA.miejsceStartu(uklad, 2400), u = U.utworzUklad(start.x, -start.y), kam = K.utworzKamere(W, H, { farMax: K.KAMERA_GRY.farMax * uklad.skalaOrbit, zoomMin: K.KAMERA_GRY.zoomMin });
const ctx = window.__ctx = { S, uklad, u, kam, kanwa, Core3D, zglos, hak, przelaczniki: PRZ.utworzRejestr({ magazyn: null, adres: location.search }), okno: { W, H }, kule: KULE.kuleSwiata(uklad), sw: { haloWorld: null, beltWorld: null }, stan: SWIAT.utworzStanRenderu(uklad) };
ctx.stan.camera = K.krokKamery(kam, { dt: 0, u, poza: [0, 0, 0], v: [0, 0] }); SWIAT.podepnijGlobale(ctx.stan); Core3D.jedenSwiat = true; ctx.przelaczniki.dodaj(OK.PRZELACZNIK_SUPERKAPITALU);
if (GPU) {
  Core3D.init(kanwa); Core3D.jedenSwiat = true; CIEN.ustawTrybCieniCial3D(true); Core3D.resize(W, H); window.Core3D = Core3D; if (!(await Core3D.ready)) zglos(`WebGPU: ${Core3D.gpuError}`); Core3D.planeShadowCatcher = false;
  Core3D.renderer.backend.device?.addEventListener?.('uncapturederror', (e) => zglos(`WebGPU: ${e.error?.message || e.error}`));
  if (PLANETY) { window.WORLD_UNITS_PER_AU = window.AU_IN_WORLD_UNITS = uklad.auInWorldUnits; window.initPlanets3D(uklad.planets, uklad.SUN); }
}
const dane = await OK.wczytajModele(undefined, false, [...WCZYTAJ]), okr3d = GPU ? new OBR.SwiatOkretow3D({ liczWidocznosc: () => new Promise(() => {}), nowyWyglad: true }) : { obrazy: [], obrazGracza: () => null, obrazOkretu: () => null, synchronizuj() {}, ustawWyglad() {}, naZmianeWygladu: [], zasoby: {} };
let moduly = [];
const F = OK.utworzFizyke(dane, { okretGracza: OKRET, blad: zglos, swiatStoi: () => S.pauza, poTaranie() {}, poStrzale() {}, poResecie() { if (GPU) okr3d.podepnijWszystkie(); },
  poKroku: (s) => { SimClock.advance(DT); if (GPU) okr3d.poKroku(s); HAKI.hakModulow(moduly, 'poKrokuFizyki', ctx, s); } });
const fiz = F.fiz; Object.assign(ctx, { F, fiz, okr3d });
if (GPU) { okr3d.ustawPoczatek(u.X, u.Y, 0); okr3d.podepnijScene(fiz); okr3d.zglosRozgrzewke(); await LODY.wczytajLod(Object.keys(fiz.modele), (k, l, ab) => okr3d.zasoby.dodajLod(fiz.dane(k), l, ab), S.uwagi, [0.5, 1, 2]); }
for (let i = 0; i < 2000 && !F.zdalna.gotowy; i++) await new Promise((ok) => setTimeout(ok, 10));

const input = ctx.input = AK.utworzWejscieGry(), wej = {}, stuk = AK.utworzStukniecia(); ctx.hud = {};
for (const n of MODULY) try { const m = await import(`/src/gra/${n}/modul.js`), M = Object.entries(m).find(([k, q]) => /^modul/.test(k) && q?.nazwa)?.[1]; if (M) moduly.push(M); } catch (e) { zglos(`moduł ${n}: ${e.message}`); }
window.__moduly = moduly; await HAKI.startModulow(moduly, ctx); HAKI.hakiNarzedziModulow(moduly, hak, ctx);
const akcja = (id) => { if (HAKI.akcjaModulow(moduly, id, ctx)) return; if (id === 'kamera.wolna') { if (kam.czyn) kam.czyn.alt(kam); else K.przelaczTryb(kam); } else if (id === 'scena.reset') F.reset(); else if (id === 'gra.pauza') S.pauza = !S.pauza; else if (id === 'hud.ukryj') document.body.classList.toggle('bez-hud'); };
addEventListener('keydown', (e) => { if (AK.KODY_BEZ_DOMYSLNEJ.has(e.code) || e.altKey) e.preventDefault(); input.keyDown(e.code); stuk.wcisniety(e.code); const id = !e.repeat && AK.akcjaZbocza(e.code); if (id) akcja(id); });
addEventListener('keyup', (e) => { input.keyUp(e.code); const id = stuk.puszczony(e.code); if (id) akcja(id); });
const wsk = (typ, e) => HAKI.wskaznikModulow(moduly, typ, e, ctx), m = S.mysz, KLAW = ['lewy', 'srodek', 'prawy'], ppm = { x: 0, y: 0 };
kanwa.addEventListener('contextmenu', (e) => e.preventDefault());
kanwa.addEventListener('pointerdown', (e) => { m.x = e.clientX; m.y = e.clientY; ppm.x = m.x; ppm.y = m.y; if (!wsk('down', e)) m[KLAW[e.button]] = true; });
kanwa.addEventListener('pointermove', (e) => { const dx = e.clientX - m.x, dy = e.clientY - m.y; m.x = e.clientX; m.y = e.clientY; if (wsk('move', e)) return; if (kam.tryb !== 'wolna') { if (!kam.czyn?.wl || !m.prawy || Math.hypot(m.x - ppm.x, m.y - ppm.y) <= 7) return; kam.czyn.zacznijObrot(kam); } if (m.srodek) K.przesun(kam, dx, dy); else if (m.prawy) K.obroc(kam, dx, dy); });
kanwa.addEventListener('pointerup', (e) => { wsk('up', e); m[KLAW[e.button]] = false; if (e.button === 2) kam.czyn?.koniecObrotu(kam); });
kanwa.addEventListener('wheel', (e) => { e.preventDefault(); K.kolko(kam, e.deltaY); }, { passive: false });
addEventListener('resize', () => { W = innerWidth; H = innerHeight; ctx.okno.W = W; ctx.okno.H = H; if (GPU) Core3D.resize(W, H); K.ustawOkno(kam, W, H); });

const T = { teraz: 0, dtK: 0, dtGry: 0, wej, alpha: 0, cam: null }, v = [0, 0], g = [0, 0], czasy = window.__czasy = {}; let ost = 0, sam = false; window.__bledy = S.bledy;
const krok = (n) => { for (const q of moduly) { if (!q[n]) continue; const t0 = performance.now(), k = `${q.nazwa}.${n}`; try { q[n](ctx, T); } catch (e) { zglos(`${k}: ${e.stack}`); } const d = performance.now() - t0; czasy[k] = czasy[k] === undefined ? d : czasy[k] + (d - czasy[k]) * 0.05; } };
function klatka(teraz) {
  const dtK = ost ? Math.min(0.1, Math.max(0, (teraz - ost) / 1000)) : 0, dt = S.pauza ? 0 : dtK; ost = teraz; input.update(teraz); AK.wejscieLotuZAkcji(input, wej);
  T.teraz = teraz; T.dtK = dtK; T.dtGry = dt; krok('przedKrokiem'); T.alpha = F.klatka(dt, wej); if (GPU) okr3d.klatka(T.alpha, fiz.czas - (dt > 0 ? (1 - T.alpha) * DT : 0));
  const b = fiz.gracz?.model.bodies[0], og = okr3d.obrazGracza(), poza = og ? og.rama.pos : b ? [b.pos.x, b.pos.y, b.pos.z] : [0, 0, 0]; v[0] = b?.vel.x || 0; v[1] = b?.vel.y || 0;
  T.cam = K.krokKamery(kam, { dt: dtK, u, poza, R: og?.rama.R, v, kule: ctx.kule }); krok('poKamerze'); SWIAT.ustawKamereGlobalna(ctx.stan, T.cam, teraz); SimClock.beginRender(1, 1 / 60, dt <= 0);
  U.fizykaNaGre(u, poza[0], poza[1], g); const sh = ctx.stan.ship; sh.pos.x = sh.x = g[0]; sh.pos.y = sh.y = g[1]; ctx.stan.playerPose.x = g[0]; ctx.stan.playerPose.y = g[1]; ctx.stan.playerPose.rama = og?.rama || null;
  if (GPU) { okr3d.ustawLod(T.cam); Core3D.syncCamera(T.cam); if (PLANETY) window.updatePlanets3D(dt, T.cam); }
  krok('przedRenderem'); if (GPU) if (ctx.scenaEkranu) Core3D.renderZone(ctx.scenaEkranu.scena, ctx.scenaEkranu.kamera, true); else Core3D.render(); krok('poRenderze'); ctx.pamiec?.klatka(); S.klatki++;
}
window.klatki = async (n = 1, ms = 1000 / 60) => { let t = ost || performance.now(); for (let i = 0; i < n; i++) { try { klatka(t += ms); } catch (e) { zglos(`klatka: ${e.stack}`); } if (i % 4 === 3) await new Promise((ok) => setTimeout(ok, 4)); } return S.klatki; };
window.pompuj = async (wl = true) => { if (sam === wl) return; sam = wl; while (sam) { await window.klatki(4); await new Promise((ok) => setTimeout(ok, 30)); } };
await window.klatki(2); if (GPU) await Core3D.warmup.flush?.({ timeoutMs: 60000, pelnaKolejka: true });
if (GPU && P.get('pamiec') !== '0') try { ctx.pamiec = (await import('/src/gra/pamiec.js')).utworzPamiec(ctx); ctx.pamiec.poWczytaniu(); } catch (e) { zglos(`pamięć: ${e.stack}`); }
// te same haki, z których korzystają sceny narzędzi gry (`interfejs-sceny.mjs`)
Object.assign(hak, { wnetrze: { F, fiz, kam, u, okr3d, Core3D }, runFrames: (n = 1) => window.klatki(n), stats: () => ({ bledy: S.bledy, uwagi: S.uwagi, pipelineSync: 0, klatka: { cpuMs: 0, gpuMs: 0 } }) });
await window.klatki(20); hak.ready = true;
