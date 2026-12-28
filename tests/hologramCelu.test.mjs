// NOWA GRA — HOLOGRAM NAMIERZONEGO CELU, strona: części pod kursorem i kierunek patrzenia (`czesciCelu.js`), klik → rozkaz skupienia ognia
// (`stanWalki.js`), linia cięcia Gungnira, jeden hologram na wiele modeli bez nowych pipeline'ów. node --test tests/hologramCelu.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { daneModelu, saDaneOkretow, scenaAi } from './helpers/aiScena.mjs';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';

const BEZ = { skip: saDaneOkretow ? false : 'brak danych okrętów w assets/statki-szkielet' };
const BEZ_LOD = { skip: saDaneOkretow && ['custos', 'hasta'].every((k) => [1, 2].every((l) => existsSync(`assets/lod3d/${k}-lod${l}.bin`))) ? false : 'brak danych okrętów albo LOD' };
const len = (v) => Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2);

test('kierunek patrzenia: od strony gracza i trochę z góry, spod spodu dopiero wyraźnie niżej, obrót krótszą drogą', async () => {
  const { kierunekWidoku } = await import('../src/gra/interfejs/czesciCelu.js');
  const st = () => ({ az: 0, el: 0, dol: false, jest: false }), out = [0, 0, 0];
  kierunekWidoku(st(), 0, 5000, 0, 1 / 30, 1, out);
  assert.ok(Math.abs(len(out) - 1) < 1e-9 && out[1] > 0.7 && out[2] > 0.4, `z burty i z góry: ${out}`);
  kierunekWidoku(st(), 3000, 0, -600, 1 / 30, 1, out); assert.ok(out[2] > 0, 'gracz trochę niżej — dalej z góry');
  kierunekWidoku(st(), 3000, 0, -3000, 1 / 30, 1, out); assert.ok(out[2] < -0.5, 'gracz pod celem — od spodu');
  const s = st(); kierunekWidoku(s, -5000, 100, 0, 1 / 30, 1, out);
  for (let i = 0; i < 5; i++) kierunekWidoku(s, -5000, -100, 0, 1 / 30, 1, out);
  assert.ok(out[0] < -0.7, 'przez rufę, nie dookoła dziobu');
});

test('obrót ręką: bliższa strona idzie za kursorem, widok potem stoi względem okrętu, oddany wraca na stronę gracza', async () => {
  const { kierunekWidoku, obrocWidok } = await import('../src/gra/interfejs/czesciCelu.js');
  const s = { az: 0, el: 0, dol: false, jest: false, reczny: false }, out = [0, 0, 0], krok = (y = 0) => kierunekWidoku(s, 5000, y, 0, 1 / 30, 1, out);
  krok(); const el = s.el;
  obrocWidok(s, 100, 0); assert.ok(s.az < -0.5, 'w prawo: oko idzie w lewo, więc bliższa burta jedzie w prawo'); obrocWidok(s, 0, 60); assert.ok(s.el > el + 0.3, 'w dół: widać więcej z góry');
  const stoi = [s.az, s.el]; for (let i = 0; i < 60; i++) krok(4000); assert.deepEqual([s.az, s.el], stoi, 'ruch gracza nie zabiera widoku');
  obrocWidok(s, 0, 9999); krok(); assert.ok(out[2] < 1 && out[2] > 0.99 && out.every(Number.isFinite), 'pion nie przechodzi przez zenit');
  s.reczny = false; for (let i = 0; i < 200; i++) krok(); assert.ok(Math.abs(s.az) < 0.02 && Math.abs(s.el - el) < 0.02);
});

test('obrys pola: otoczka punktów od najniższego, bez punktów ze środka', async () => {
  const { obrysPunktow } = await import('../src/gra/interfejs/czesciCelu.js');
  const P = [0, 0, 10, 0, 10, 8, 0, 8, 5, 4, 5, 9, 3, 3], out = [], n = obrysPunktow(P, 7, out);
  assert.equal(n, 5); assert.deepEqual(out.slice(0, 2), [5, 9]);
  assert.ok(!out.some((v, i) => i % 2 === 0 && v === 5 && out[i + 1] === 4));
});

test('części celu: nazwy, stan z bajtów, strata wieży, reaktor dopiero odsłonięty, zasłonięte kadłubem, wybór pod kursorem', BEZ, async () => {
  const { CzesciCelu, CZESC, indeksCzesci } = await import('../src/gra/interfejs/czesciCelu.js'), { STREF } = await import('../src/okrety-szkielet/wnetrznosci/strefy.js');
  const sc = await scenaAi('atlas', ['bellator']), ok = sc.okrety[1]; sc.krok();
  const K = new CzesciCelu(ok), { C } = K, siedzi = () => true, n = ok.stan.n, gracz = [0, 6000, 0], R = indeksCzesci(C, CZESC.RDZEN, 0), B = indeksCzesci(C, CZESC.BRON, 0);
  const odswiez = () => { for (let i = 0; i < C.n; i++) K.odswiez(siedzi, gracz); };
  ok.uszkodzenia = new Uint8Array(STREF + n + 1); odswiez();
  assert.ok(K.nazwa.every((t) => t && t.length < 24) && K.nazwa[R] === 'Reaktor' && K.nazwa.some((t) => /^Silnik \d/.test(t)), K.nazwa.join(', '));
  assert.equal(K.zyje[R], 0, 'całe poszycie: reaktora nie widać'); assert.equal(K.zyje[B], 1);
  ok.uszkodzenia[STREF + C.o[B]] = 128; ok.uszkodzenia[STREF + n] = 1; odswiez();
  assert.ok(Math.abs(K.stan[B] - 0.5) < 0.01 && K.zyje[R] === 1);
  // z lewej burty (+Y) widać lewe wieże, prawe zasłania kadłub — albo odwrotnie z drugiej strony
  const strona = (y) => { gracz[1] = y; odswiez(); let s = 0; for (let i = 0; i < C.n; i++) if (C.rodzaj[i] === CZESC.BRON && K.zaslania[i]) s += Math.sign(C.p[i * 3 + 1]); return s; };
  assert.ok(strona(6000) < strona(-6000), 'zasłonięte są części po drugiej burcie');
  // chwyt myszą: najbliższa żywa część, poza promieniem nic
  const px = new Float32Array(C.n * 2).fill(-999); px.set([100, 100], B * 2); px.set([108, 100], R * 2); K.zaslania.fill(0);
  assert.equal(K.pod(102, 100, px, 15), B); assert.equal(K.pod(107, 100, px, 15), R); assert.equal(K.pod(140, 100, px, 15), -1);
  ok.walka.zyje[0] = 0; odswiez(); assert.equal(K.zyje[B], 0); K.zaslania.fill(0); assert.equal(K.pod(100, 100, px, 15), R, 'zniszczonej nie da się wskazać');
});

test('menu części: typy w kategoriach, kafle pod kursorem, kolejność, ogień w typ sztuka po sztuce, kropki tylko z kategorii', BEZ, async () => {
  const { CzesciCelu, CZESC } = await import('../src/gra/interfejs/czesciCelu.js'), { KOLEJNOSC, MenuCelu } = await import('../src/gra/interfejs/menuCelu.js'), { STREF } = await import('../src/okrety-szkielet/wnetrznosci/strefy.js');
  const sc = await scenaAi('atlas', ['supercapital-mars']), ok = sc.okrety[1]; sc.krok();
  const K = new CzesciCelu(ok), { C } = K, siedzi = () => true, n = ok.stan.n, gracz = [0, 6000, 900], M = new MenuCelu(), S = { jest: false, rodzaj: 0, nr: 0, typ: -1, p: [0, 0, 0] };
  ok.uszkodzenia = new Uint8Array(STREF + n + 1);
  const odswiez = () => { for (let i = 0; i < C.n; i++) K.odswiez(siedzi, gracz); }, nazwy = () => M.kolej.map((t) => K.typy[t].nazwa);
  odswiez(); M.ustaw(K);
  assert.equal(K.typy.reduce((s, T) => s + T.L.length, 0), C.n, 'każda część ma swój typ');
  assert.deepEqual(nazwy(), ['Deimos', 'Valkyrie', 'Phobos'], 'działa od najgroźniejszych');
  // punkt na ekranie menu, w którym leży kafel albo zakładka
  const znajdz = (co, nr) => { for (let y = 1; y < M.h; y += 3) for (let x = 0; x < 540; x += 3) if (M.pod(x, y) && M.co === co && (nr === undefined || M.nr === nr)) return true; return false; };
  const klik = (co, nr) => { assert.ok(znajdz(co, nr), `nie ma ${co} ${nr}`); const t = M.klik(K, S, gracz); M.co = ''; return t; };
  assert.equal(M.pod(-5, 40), false); assert.equal(M.pod(20, M.h + 1), false); assert.equal(M.pod(535, M.h - 4), false, 'puste miejsce po kaflach należy do gry');
  const V = K.typy.findIndex((T) => T.nazwa === 'Valkyrie'), P = K.typy.findIndex((T) => T.nazwa === 'Phobos'), R = K.typy.findIndex((T) => T.nazwa === 'Reaktor');
  // uszkodzone najpierw; pod kursorem kafle się nie przestawiają
  for (const i of K.typy[P].L) ok.uszkodzenia[STREF + C.o[i]] = 150;
  odswiez(); M.co = 'typ'; M.porzadek = 1; M.krok(K, S, gracz, 5); assert.equal(nazwy()[0], 'Deimos', 'kursor na menu: bez przestawiania');
  M.co = ''; M.krok(K, S, gracz, 5); assert.equal(nazwy()[0], 'Phobos');
  M.porzadek = KOLEJNOSC.length - 1; klik('porzadek'); assert.equal(M.porzadek, 0); assert.equal(nazwy()[0], 'Deimos');
  // ogień w typ: najpierw odsłonięta i najbardziej ranna, po stracie następna, na końcu cały okręt
  const [a, b, c] = K.typy[V].L; K.zaslania.fill(0); K.zaslania[a] = 1; K.stan[b] = 0.9; K.stan[c] = 0.5;
  assert.equal(klik('typ', V), 'Ogień w: Valkyrie, sztuka po sztuce'); assert.deepEqual([S.jest, S.typ, S.rodzaj, S.nr], [true, V, CZESC.BRON, C.nr[c]]); assert.equal(S.p[0], C.p[c * 3]);
  assert.equal(M.kolejna(K, S, gracz), 'Valkyrie: jeszcze 2'); assert.equal(S.nr, C.nr[b]); K.zyje[c] = 0;
  // sztuka schowana za kadłubem oddaje miejsce odsłoniętej, ale nie innej schowanej
  K.zaslania[b] = 1; M.krok(K, S, gracz, 9); assert.equal(S.nr, C.nr[b]); K.zaslania[a] = 0; M.krok(K, S, gracz, 9); assert.equal(S.nr, C.nr[a]); assert.equal(S.typ, V);
  K.zyje[a] = 0; M.kolejna(K, S, gracz); assert.equal(S.nr, C.nr[b]); K.zyje[b] = 0; S.jest = false;
  assert.match(M.kolejna(K, S, gracz), /wszystko zniszczone/); assert.deepEqual([S.jest, S.typ], [false, -1]);
  assert.match(M.kolejna(K, S, gracz), /^Część zniszczona/, 'pojedyncza część: bez następnej'); assert.match(klik('typ', V), /wszystko zniszczone/); assert.equal(S.jest, false);
  klik('typ', P); assert.equal(klik('typ', P), 'Ogień w cały okręt'); assert.equal(S.jest, false);
  // reaktor za poszyciem; kategoria decyduje, w co trafia kursor
  klik('kat', 3); assert.deepEqual(nazwy().sort(), ['Reaktor', 'Silniki']); assert.match(klik('typ', R), /za poszyciem/); assert.equal(S.jest, false);
  odswiez(); K.zaslania.fill(0); const px = new Float32Array(C.n * 2).fill(-999), f = K.typy.find((T) => T.nazwa === 'Flak').L[0], s = K.typy.find((T) => T.nazwa === 'Silniki').L[0]; px.set([50, 50], f * 2); px.set([90, 50], s * 2);
  assert.equal(K.pod(50, 50, px, 15, 0), -1, 'flaka w działach nie widać'); assert.equal(K.pod(50, 50, px, 15, 2), f); assert.equal(K.pod(90, 50, px, 15, 0), s, 'silnik świeci zawsze');
  // wybrany albo najechany typ zawęża kropki i chwyt do siebie, w innej kategorii widać całość
  S.jest = true; S.typ = P; M.co = ''; assert.equal(M.zawezenie(K, S), -1); M.kat = 0; assert.equal(M.zawezenie(K, S), P); M.co = 'typ'; M.nr = V; assert.equal(M.zawezenie(K, S), V); M.co = '';
  px.set([50, 50], K.typy[V].L[0] * 2); assert.equal(K.pod(50, 50, px, 15, 0, P), -1); assert.equal(K.pod(50, 50, px, 15, 0, V), K.typy[V].L[0]); assert.equal(K.pod(90, 50, px, 15, 0, P), s);
  // okręt bez wybranej kategorii
  const sc2 = await scenaAi('atlas', ['custos']), K2 = new CzesciCelu(sc2.okrety[1]); M.kat = 1; M.ustaw(K2); assert.equal(M.kat, 0); assert.equal(znajdz('kat', 1), false, 'pusta zakładka nie reaguje');
});

test('klik na hologramie: rozkaz raz, neutralny trafia na listę celów i z niej schodzi, strata części kończy skupienie', async () => {
  const { utworzStanWalki, pilnujSkupienia, swojOkret } = await import('../src/gra/walka/stanWalki.js');
  const S = utworzStanWalki(), L = [], F = { skupienie: (...a) => L.push(a) }, g = { id: 1, strona: 'gracz', walka: { skupCel: -1 } };
  const wrog = { id: 5, strona: 'piraci' }, obcy = { id: 6, strona: 'neutralny' }, H = { ok: wrog, skup: { jest: false, rodzaj: 1, nr: 3, p: [1, 2, 3] } };
  assert.equal(pilnujSkupienia(S, F, g, H, 0), null); assert.equal(L.length, 0);
  H.skup.jest = true;
  assert.equal(pilnujSkupienia(S, F, g, H, 0), 'nowe'); assert.deepEqual(L.at(-1), [1, 5, 1, 3, [1, 2, 3]]); assert.deepEqual(S.wskazane, []);
  assert.equal(pilnujSkupienia(S, F, g, H, 100), null, 'bez zmian — bez rozkazu'); assert.equal(L.length, 1);
  g.walka.skupCel = 5; assert.equal(pilnujSkupienia(S, F, g, H, 2000), null);
  g.walka.skupCel = -1; assert.equal(pilnujSkupienia(S, F, g, H, 2100), 'padla'); assert.equal(H.skup.jest, false);
  assert.equal(pilnujSkupienia(S, F, g, H, 2200), null);
  H.ok = obcy; H.skup.jest = true;
  assert.equal(pilnujSkupienia(S, F, g, H, 3000), 'nowe'); assert.deepEqual(S.wskazane, [6]);
  H.skup.nr = 4; pilnujSkupienia(S, F, g, H, 3100); assert.deepEqual(S.wskazane, [6], 'inna część tego samego okrętu');
  H.skup.jest = false; assert.equal(pilnujSkupienia(S, F, g, H, 3200), 'koniec'); assert.deepEqual(S.wskazane, []); assert.deepEqual(L.at(-1), [1, -1]);
  // cel wskazany wcześniej przez gracza (Ctrl + klik) zostaje na liście
  S.wskazane.push(6); H.skup.jest = true; pilnujSkupienia(S, F, g, H, 4000); H.skup.jest = false; pilnujSkupienia(S, F, g, H, 4100); assert.deepEqual(S.wskazane, [6]);
  assert.ok(swojOkret(g, { strona: 'tn' }) && !swojOkret(g, wrog) && !swojOkret(g, obcy));
});

test('Gungnir: linia narysowana na hologramie idzie do rdzenia jako kierunek, krótkie drgnięcie to zwykły klik', async () => {
  const { CelownikSuperbroni } = await import('../src/gra/walka/superbronie.js');
  const cel = { id: 7, d: {}, model: { zRamyT: (a, i, o) => { o[0] = a[i] + 5000; o[1] = a[i + 1]; o[2] = a[i + 2]; }, ramaM: { R: [1, 0, 0, 0, 1, 0, 0, 0, 1] } } };
  const gracz = { id: 1, d: { klucz: 'atlas', com: [0, 0, 0] }, model: { zRamy: (x, y, z, o) => { o[0] = x; o[1] = y; o[2] = z; return o; }, zRamyT() {} } }, L = [];
  const H = { widac: true, ok: cel, nad: true, znaki: {}, nadHologramem: () => true, naOkrecie: true, cel(o) { if (!H.naOkrecie) return null; o.okret = 7; o.lokalny.fill(0); return o; }, linia: (x0, y0, x, y, k, sr) => { if (Math.abs(x - x0) < 12) return false; k[0] = 0.6; k[1] = 0; k[2] = 0.8; sr[0] = 30; sr[1] = 0; sr[2] = 40; return true; } };
  const ctx = { fiz: { gracz, okrety: [gracz, cel], superbronie: { stan: { faza: '', gungnir: 0, nr: 0 } } }, F: { superbron: (...a) => L.push(JSON.parse(JSON.stringify(a))) }, S: {}, kam: { cam: { prawo: [0, 1, 0] } }, hologramCelu: H, komunikat() {}, komunikatWalki() {} };
  const ui = new CelownikSuperbroni(ctx, () => ({ okret: 7, lokalny: [0, 0, 0] })), e = (x) => ({ clientX: x, clientY: 100, button: 0 });
  ui.wylot = () => {};
  ui.wybierz('gungnir'); ui.wskaznik('down', e(100)); ui.wskaznik('move', e(160)); ui.wskaznik('up', e(160));
  assert.deepEqual(L[0], ['gungnir', { okret: 7, lokalny: [30, 0, 40] }, [0.6, 0, 0.8]]);
  ctx.fiz.superbronie.stan.nr++; ui.poKroku();
  ui.wybierz('gungnir'); ui.wskaznik('down', e(100)); ui.wskaznik('move', e(160)); ui.wskaznik('up', e(104));
  assert.deepEqual(L[1], ['gungnir', { okret: 7, lokalny: [0, 0, 0] }, 0], 'powrót do punktu startu — klik');
  // start obok okrętu: linia przez kadłub tnie, sam klik nie strzela w poprzedni punkt
  ctx.fiz.superbronie.stan.nr++; ui.poKroku(); H.naOkrecie = false;
  ui.wybierz('gungnir'); ui.wskaznik('down', e(20)); ui.wskaznik('up', e(22)); assert.equal(L.length, 2, 'klik obok okrętu');
  assert.equal(ui.wybor, 'gungnir', 'broń zostaje wybrana'); ui.wskaznik('down', e(20)); ui.wskaznik('up', e(160));
  assert.deepEqual(L[2], ['gungnir', { okret: 7, lokalny: [30, 0, 40] }, [0.6, 0, 0.8]]); H.naOkrecie = true;
  // anulowanie prawym w połowie linii: nic nie zostaje, następny wybór zaczyna się od zera
  ctx.fiz.superbronie.stan.nr++; ui.poKroku(); H.nad = false;
  ui.wybierz('gungnir'); ui.wskaznik('down', e(100)); ui.wskaznik('move', e(160)); assert.equal(ui.linia, true);
  ui.wskaznik('move', { ...e(165), buttons: 3 });
  assert.deepEqual([ui.wybor, ui.chwyt, ui.linia, ui.zHolo], ['', null, false, false]);
  ui.p = [0, 0, 0]; ui.c = [5000, 0, 0]; ui.linia = true; ui.konce(null, 0); assert.ok(Math.abs(ui.doP[2] - ui.od[2]) > 700, 'linia bez celu nie wywraca rysunku');
});

test('hologram celu: jeden obiekt na dwa modele — geometrie się zmieniają, nowych pipeline nie ma, okręt w kadrze', BEZ_LOD, async () => {
  const THREE = await import('three/webgpu'), karta = atrapaGpu();
  const { HologramOkretu } = await import('../src/3d/hologram/hologram.js'), { brylaHologramu } = await import('../src/3d/hologram/poszycie.js');
  const { odczytajBryle, odczytajLod, podpisModelu } = await import('../src/3d/okretySzkielet/lod.js'), { OBJ_MAT } = await import('../src/3d/okretySzkielet/partia.js');
  const { ksztaltTarczy } = await import('../src/okrety-szkielet/tarcze/ksztalt.js'), { wnetrznosciModelu } = await import('../src/okrety-szkielet/wnetrznosci/dane.js');
  const { kierunekZLinii, punktyPola } = await import('../src/gra/interfejs/czesciCelu.js'), { prng } = await import('../src/okrety-szkielet/stale.js');
  const wez = (k, l) => { const b = readFileSync(`assets/lod3d/${k}-lod${l}.bin`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  // bryła z samego pliku (wątek) i z danych modelu to to samo
  const dc = await daneModelu('custos'), lekka = odczytajBryle(wez('custos', 1), podpisModelu(dc), OBJ_MAT), pelna = odczytajLod(wez('custos', 1), dc, OBJ_MAT);
  for (const p of ['pos', 'nor', 'col', 'obj', 'idx']) assert.deepEqual(lekka[p], pelna[p], p);
  assert.throws(() => odczytajBryle(wez('custos', 1), 1, OBJ_MAT), /inny model/);
  let pipeline = 0; const potoki = []; for (const f of ['createRenderPipeline', 'createRenderPipelineAsync']) { const org = karta.device[f]; karta.device[f] = (...a) => { pipeline++; potoki.push(a[0].label || '?'); return org.apply(karta.device, a); }; }
  const renderer = new THREE.WebGPURenderer({ canvas: karta.kanwa, device: karta.device, context: karta.kontekst, alpha: true, antialias: false }); await renderer.init();
  const sc = await scenaAi('atlas', ['custos', 'hasta']); sc.krok(); renderer.setSize(1600, 900, false);
  const h = new HologramOkretu({ renderer, pojemnosc: 2000, los: prng(1) }), w = h.dodajWidok({ nazwa: 'cel', fov: 14, margines: 0.12, okret: true });
  h.ustawProstokat(w, 1000, 400, 400, 200, 1600, 900);
  await h.rozgrzej(); const poRozgrzewce = pipeline; let poPierwszym = null; assert.ok(poRozgrzewce >= 5, `rozgrzewka: ${poRozgrzewce}`);
  const z = { kadlub: 1, kadlubDuch: 1, kadlubTraf: 0, tarcza: 1, tarczaDuch: 1, tarczaTraf: 0 }, stan = []; let czas = 1;
  for (const ok of [sc.okrety[1], sc.okrety[2], sc.okrety[1]]) {
    const { d, sz } = ok, K = ksztaltTarczy(d), P0 = ok.model.P0, bryla = brylaHologramu(odczytajBryle(wez(d.klucz, 1), podpisModelu(d), OBJ_MAT), odczytajBryle(wez(d.klucz, 2), podpisModelu(d), OBJ_MAT), d, OBJ_MAT);
    h.ustawModel({ d, sz, P0, K, wn: wnetrznosciModelu(d, sz, P0), bryla, kadr: punktyPola(K) }); h.przywiaz(ok);
    h.ustawKamere(w, new THREE.Vector3(0.2, 0.8, 0.5), new THREE.Vector3(0, 0, 1)); w.wl = true;
    const r0 = karta.licz.rysunki; for (let i = 0; i < 3; i++) { h.klatka(czas += 1 / 30, z); h.rysuj(true); }
    assert.ok(karta.licz.rysunki - r0 >= 9, `${d.klucz}: rysunki ${karta.licz.rysunki - r0}`);
    const e = { x: 0, y: 0 }, S = d.M.srodek; for (let o = 0; o < d.M.n; o += 7) { h.naEkran(w, S[o * 3], S[o * 3 + 1], S[o * 3 + 2], e); assert.ok(e.x > 1000 && e.x < 1400 && e.y > 400 && e.y < 600, `${d.klucz}: płyta ${o} poza kadrem ${e.x}, ${e.y}`); }
    // promień przez rzut punktu wraca w ten punkt
    const o = [0, 0, 0], k = [0, 0, 0], p = [20, 5, 3]; h.naEkran(w, ...p, e); h.promien(w, e.x, e.y, o, k); const t = p.reduce((a, v, q) => a + (v - o[q]) * k[q], 0);
    assert.ok(len(p.map((v, q) => o[q] + k[q] * t - v)) < 0.05);
    // linia Gungnira: cięcie leży na hologramie wzdłuż przeciągnięcia, z każdej strony, z której hologram pokazuje strzał
    for (const [az, el] of [[0, 0.6], [0.5, 0.9], [2.6, 0.4], [-0.4, 1.1]]) {
      const G = [4000 * Math.cos(1), 4000 * Math.sin(1), 200], c = [10, 4, 6], q = [0, 0, 0], a = { x: 0, y: 0 }, b = { x: 0, y: 0 };
      h.ustawKamere(w, new THREE.Vector3(Math.cos(1 + az) * Math.cos(el), Math.sin(1 + az) * Math.cos(el), Math.sin(el)), new THREE.Vector3(0, 0, 1));
      for (const [dx, dy] of [[80, -48], [0, -60], [60, 0], [-50, -50], [70, 12]]) {
        assert.ok(kierunekZLinii(c, G, (x, y, zz, out) => h.naEkran(w, x, y, zz, out), dx, dy, q));
        h.naEkran(w, c[0] - q[0] * 20, c[1] - q[1] * 20, c[2] - q[2] * 20, a); h.naEkran(w, c[0] + q[0] * 20, c[1] + q[1] * 20, c[2] + q[2] * 20, b);
        const rozn = Math.atan2((b.x - a.x) * dy - (b.y - a.y) * dx, (b.x - a.x) * dx + (b.y - a.y) * dy);
        assert.ok(Math.abs(rozn) < 0.03, `linia ${dx}, ${dy} przy ${az}, ${el}: błąd ${rozn}`);
        assert.ok(Math.abs(q[0] * (c[0] - G[0]) + q[1] * (c[1] - G[1]) + q[2] * (c[2] - G[2])) < 1, 'w poprzek strzału'); assert.ok(Math.abs(len(q) - 1) < 1e-6);
      }
    }
    h.ustawKamere(w, new THREE.Vector3(-Math.sin(1), Math.cos(1), 0.02), new THREE.Vector3(0, 0, 1));
    assert.equal(kierunekZLinii([0, 0, 0], [4000 * Math.cos(1), 4000 * Math.sin(1), 0], (x, y, zz, out) => h.naEkran(w, x, y, zz, out), 50, 10, [0, 0, 0]), false, 'hologram w poprzek strzału');
    stan.push(h.nPlyt); poPierwszym ??= pipeline;
  }
  assert.notEqual(stan[0], stan[1]); assert.equal(stan[0], stan[2]);
  // renderer testu ma własne przekształcenie wyjścia i mipmapy, więc pierwszy rysunek kwadu dokłada swoje; okręt i jego części — nic
  assert.deepEqual(potoki.slice(poRozgrzewce).filter((t) => /okręt|krawędzie|szkielet|rdzeń/.test(t)), []);
  assert.equal(pipeline, poPierwszym, `T na innym modelu niczego nie kompiluje: ${potoki.slice(poPierwszym).join(', ')}`);
  assert.deepEqual([...new Set(karta.zle)], []);
});
