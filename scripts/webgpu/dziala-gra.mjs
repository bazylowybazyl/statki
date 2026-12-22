// Film salwy dział ciężkich w NOWEJ GRZE (`gra.html`): wystrzał, pocisk ze smugą, trafienie. Plansze do porównań przed / po.
// Własny Vite (nigdy 5173), Chrome headless przez kolejkę na cały komputer.
//
//   node scripts/webgpu/dziala-gra.mjs [--out .tmp/dziala-ciezkie/przed] [--bron yamato,valkyrie,deimos,grot,rozpruwacz,tempest]
//     [--zoom 0.2,0.1] [--rozm 1920x1080] [--tarcze wl|wyl] [--query a=b&c=d] [--efekty a,b] [--blisko 1] [--oko 1] [--koszt 1]
//
// Świat stoi w pauzie, a kroki fizyki idą PO JEDNYM (`krokiTeraz`) z klatką obrazu po każdym; zegar efektów
// (`Core3D.frameNowMs`) jest związany z krokiem — chwila kadru nie zależy od obciążenia komputera ani od czasu zrzutu.
// Wszystkie zoomy i kadry z bliska pokazują TĘ SAMĄ salwę. Wnętrzności okrętów są wyłączone (wybuch reaktora celu
// zasłaniał trafienie). `--efekty` woła `__gra.walka.efektyDzial(wartość)`, jeżeli gra ma ten hak.
// Wynik: <out>/<broń>[-<efekt>]-z<zoom>.png (plansza), …-blisko.png, kadry/*.png, raport.json. W raporcie `zmiana` = piksele
// różne od kadru sprzed strzału (próg 24 / 96 na 255) w całym pasie i w środku toru (bez wylotu i trafienia).
// `--oko 1` — plansza …-oko.png: kamera w środku smugi i tuż nad nią, patrzy wzdłuż lotu (smuga nie może zniknąć).
// `--koszt 1` — koszt efektów na tej samej zatrzymanej klatce: na przemian z nimi i bez nich, mediany czasu CPU klatki.
// Kod wyjścia 1: brak strzału albo trafienia, błąd strony lub konsoli, pipeline synchroniczny, limit 8 min od miejsca w kolejce.
import { mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, repo, attachLogs, waitFor } from './wspolne.mjs';
import { decodePng } from './png.mjs';

const LIMIT_MS = 8 * 60000;
/** Kadry w krokach fizyki od wykrycia strzału: 0,017 0,033 0,05 0,083 0,117 0,15 0,2 0,3 0,45 0,7 1,1 s. */
const KADRY = [1, 2, 3, 5, 7, 9, 12, 18, 27, 42, 66];
const PO_WYLOCIE = [0, 2, 5], PO_TRAFIENIU = [0, 2, 5, 12, 24, 40];
const ODL = 5000, PAS = 6600;                       // cel od środka strzelca, szerokość wycinka [j.]
const ATLAS = 'atlas', MARS = 'supercapital-mars';
/** gracz — okręt strony, npc — strzelec dodany w biegu, kurs — strzelca (cel leży zawsze na wschodzie), grupa — spust. */
const BRONIE = {
  yamato: { id: 'special_yamato_cannon', gracz: ATLAS, kurs: Math.PI / 2, grupa: 2 },
  tempest: { id: 'railgun_mk2', gracz: ATLAS, kurs: Math.PI / 2, grupa: 1 },
  valkyrie: { id: 'mars_valkyrie', gracz: MARS, kurs: 0, grupa: 2 },
  deimos: { id: 'mars_deimos', gracz: MARS, kurs: 0, osiowe: true },
  // M-07 nie jest okrętem gracza: Grota odpala AI okrętu (strona TN kontra piraci)
  grot: { id: 'mars_grot', gracz: ATLAS, npc: 'niszczyciel-mars', kurs: 0, ai: true },
  rozpruwacz: { id: 'pirate_ripper', gracz: ATLAS, npc: 'iron-skull', kurs: Math.PI / 2, grupa: 2 }
};

const args = parseArgs(), lista = (v) => String(v).split(',').filter(Boolean);
const out = join(repo, args.out || '.tmp/dziala-ciezkie/przed');
const [W, H] = String(args.rozm || '1920x1080').split('x').map(Number);
const bronie = lista(args.bron || 'yamato,valkyrie'), zoomy = lista(args.zoom || '0.2,0.1').map(Number);
const efekty = args.efekty ? lista(args.efekty) : [null];
for (const b of bronie) if (!BRONIE[b]) throw new Error(`nieznana broń ${b} (${Object.keys(BRONIE).join(', ')})`);
mkdirSync(join(out, 'kadry'), { recursive: true });
// stare obrazy TYLKO broni tego przebiegu — plansze pozostałych broni w tym katalogu i ich wpisy w raporcie zostają
for (const d of [out, join(out, 'kadry')]) for (const n of readdirSync(d)) if (n.endsWith('.png') && bronie.includes(n.split('-')[0])) rmSync(join(d, n), { force: true });

const HAK = 'window.__gra';
const raport = { czas: new Date().toISOString(), rozm: [W, H], zoomy, bronie: {}, bledy: [], plansze: [] };
try {
  for (const [n, w] of Object.entries(JSON.parse(readFileSync(join(out, 'raport.json'), 'utf8')).bronie)) if (!bronie.includes(n.split('-')[0])) raport.bronie[n] = w;
} catch { /* pierwszy przebieg w tym katalogu */ }
let kod = 0;
const blad = (t) => { kod = 1; raport.bledy.push(t); console.log(`BŁĄD: ${t}`); };
const sciezka = (f) => relative(repo, f).replace(/\\/g, '/');

const { server, base } = await startVite(5640 + Math.floor(Math.random() * 60));
let chrome = null, koniec = false;
async function zakoncz() {
  if (koniec) return;
  koniec = true;
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome?.close();
  await server.close();
  console.log(`raport: ${sciezka(join(out, 'raport.json'))} — kod ${kod}`);
  process.exit(kod);
}
try { chrome = await startChrome({ width: W, height: H }); } catch (e) { blad(String(e?.stack || e)); await zakoncz(); }
const limit = setTimeout(() => { blad(`limit ${LIMIT_MS / 60000} min`); zakoncz(); }, LIMIT_MS);
const { cdp } = chrome, L = await attachLogs(chrome);
const json = async (w, t = 60000) => JSON.parse(await evaluate(cdp, `(async () => JSON.stringify((await (${w})) ?? null))()`, t));

/** Pomocnik w stronie (`window.__dz`): kroki, zdarzenia broni, rzut punktu, plansza na kanwie poza dokumentem. */
async function pomocnik() {
  const gra = window.__gra, { F, fiz, u, kam, Core3D } = gra.wnetrze;
  const { ID_BRONI, ZD_STRZAL, ZD_TRAF, ZD_TARCZA } = await import('/src/okrety-szkielet/walka/walka.js');
  const { rzutNaEkran } = await import('/src/gra/kamera.js');
  let zegar = Core3D.frameNowMs(), zd = null, dtTarcz = 0;
  gra.ustaw({ pauza: true });
  Core3D.frameNowMs = () => zegar;
  // Tarcze liczą stygnięcie i pękanie z czasu gry klatki, a ten w pauzie stoi: bez tego trafione pole świeci bez końca.
  const { ObrazTarcz } = await import('/src/gra/tarcze/obraz.js'), klatkaTarcz = ObrazTarcz.prototype.klatka;
  ObrazTarcz.prototype.klatka = function (dt, cam) { const d = dt || dtTarcz; dtTarcz = 0; return klatkaTarcz.call(this, d, cam); };
  const P = window.__dz = {
    async kroki(n) { zegar += n * 1000 / 60; dtTarcz += n / 60; await F.zdalna.krokiTeraz(n, F.stery); await gra.runFrames(1); },
    /** Jeden krok → { strzaly, wylot, trafienia, punkt } broni `id` (pozycje fizyki). */
    async krok(id) {
      await P.kroki(1);
      const w = { strzaly: 0, wylot: null, trafienia: 0, punkt: null }, z = fiz.walka.zd, b = ID_BRONI.indexOf(id);
      if (!z || z === zd) return w;
      zd = z;
      for (let i = 0; i < z.nStrzalow; i++) { const o = i * ZD_STRZAL, S = z.strzaly; if (S[o + 9] === b) { w.strzaly++; w.wylot ??= [S[o], S[o + 1], S[o + 2]]; } }
      for (let i = 0; i < z.nTrafien; i++) { const o = i * ZD_TRAF, T = z.trafienia; if (T[o + 9] === b && T[o + 10] >= 0) { w.trafienia++; w.punkt ??= [T[o], T[o + 1], T[o + 2]]; } }
      for (let i = 0; i < (z.nTarcz | 0); i++) { const o = i * ZD_TARCZA, T = z.tarcze; if (T[o + 10] === b) { w.trafienia++; w.punkt ??= [T[o + 11], T[o + 12], T[o + 13]]; } }
      return w;
    },
    /** Kroki do pierwszego strzału broni (najwyżej `maks`). */
    async doStrzalu(id, maks) { for (let i = 1; i <= maks; i++) { const w = await P.krok(id); if (w.strzaly) return { ...w, kroki: i }; } return null; },
    rzut(p) { const e = rzutNaEkran(kam.cam, u.X + p[0], u.Y + p[1], p[2]); return { x: e.x, y: e.y }; },
    stan() {
      const s = gra.stats(), d = window.WeaponFx?.dziala3D;
      return { ile: d?.ile ?? null, pociski: fiz.walka.n, klatka: s.klatka, sync: s.pipelineSync, syncNazwy: s.pipelineSyncNazwy, bledy: s.bledy };
    },
    nowaPlansza(nazwa, n, kol, w, h) {
      const k = document.createElement('canvas');
      k.width = kol * (w + 6) - 6; k.height = Math.ceil(n / kol) * (h + 6) - 6;
      const c = k.getContext('2d'); c.fillStyle = '#444'; c.fillRect(0, 0, k.width, k.height); c.imageSmoothingQuality = 'high';
      (P.plansze ??= {})[nazwa] = { k, c, kol, w, h, i: 0 };
    },
    async kadr(nazwa, b64, x, y, w, h, opis) {
      const p = P.plansze[nazwa], b = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
      const X = (p.i % p.kol) * (p.w + 6), Y = Math.floor(p.i / p.kol) * (p.h + 6); p.i++;
      p.c.drawImage(b, x, y, w, h, X, Y, p.w, p.h); b.close();
      p.c.font = '15px sans-serif'; const s = p.c.measureText(opis).width;
      p.c.fillStyle = '#000b'; p.c.fillRect(X, Y, s + 12, 22); p.c.fillStyle = '#fff'; p.c.fillText(opis, X + 6, Y + 16);
    },
    /** Zatrzymana chwila rysowana na przemian z efektami dział ciężkich i bez nich: mediany CPU klatki i samego `klatka()` [ms]. */
    async koszt(rund = 12, klatek = 14) {
      const c = window.WeaponFx?.dziala3D?.ciezkie;
      if (!c?.nastawa) return null;
      const pelna = c.klatka, raf = () => new Promise((r) => requestAnimationFrame(r)), wyn = [[], []], sama = [];
      const med = (t) => { t.sort((a, b) => a - b); return +(t[t.length >> 1] ?? 0).toFixed(3); };
      let wl = true, ms = 0;
      c.klatka = function (czas) { const t = performance.now(); if (wl) pelna.call(this, czas); else this.fale?.poczatek(); ms = performance.now() - t; };
      try {
        for (let r = 0; r < rund * 2; r++) {
          wl = r % 2 === 0;
          let p = null;
          for (let i = 0; i < klatek; i++) {
            await raf(); await new Promise((q) => setTimeout(q));
            const k = gra.stats().klatka;
            // `cpuMs` to średnia krocząca 0,95 / 0,05: z dwóch kolejnych klatek wychodzi czas ostatniej.
            if (p && i > 3 && k.numer === p.numer + 1) { wyn[wl ? 0 : 1].push((k.cpuMs - 0.95 * p.cpuMs) / 0.05); if (wl) sama.push(ms); }
            p = k;
          }
        }
      } finally { delete c.klatka; }
      return { klatek: wyn.map((t) => t.length), z: med(wyn[0]), bez: med(wyn[1]), klatkaMs: med(sama), slady: c.nSladow, zdarzenia: c.nZdarzen, bryly: window.WeaponFx.dziala3D.ile };
    },
    gotowa(nazwa) { const d = P.plansze[nazwa].k.toDataURL('image/png').split(',')[1]; delete P.plansze[nazwa]; return d; }
  };
}

/** Zrzut całego kadru do pliku → { b64, obraz }. */
async function zrzut(nazwa) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const b = Buffer.from(data, 'base64');
  writeFileSync(join(out, 'kadry', `${nazwa}.png`), b);
  return { b64: data, obraz: decodePng(b) };
}
/** Piksele różne od kadru bazowego w prostokącie: próg 24 i 96, największa różnica. */
function zmiana(a, b, x0, y0, x1, y1) {
  let slabe = 0, mocne = 0, maks = 0;
  for (let y = Math.max(0, y0 | 0); y < Math.min(a.height, y1); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(a.width, x1); x++) {
    const i = (y * a.width + x) * 4;
    const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
    if (d > 24) slabe++; if (d > 96) mocne++; if (d > maks) maks = d;
  }
  return { slabe, mocne, maks };
}
/** Kamera wolna w pozie gry. Człon kadru bitwy i ringu mnoży zoom na ekranie (także w trybie wolnym) — dzielimy przez niego. */
const kamera = async (przes, zoom, kat = 40, az = 0) => {
  await json(`(() => { const k = ${HAK}.wnetrze.kam, czlon = Math.exp((k.bitwa?.log || 0) + (k.ring?.log || 0));
    return ${HAK}.kamera({ tryb: 'wolna', az: ${az}, kat: ${kat}, zoom: ${zoom} / czlon, przes: [${przes}] }); })()`);
  await json(`${HAK}.runFrames(4)`);
};
const opis = (krok) => `${(krok / 60).toFixed(3).replace('.', ',')} s`;

async function film(bron, efekt) {
  const B = BRONIE[bron], nazwa = efekt === null ? bron : `${bron}-${efekt}`, W3 = `${HAK}.walka`, F = `${HAK}.wnetrze.F`;
  const R = raport.bronie[nazwa] = { czas: new Date().toISOString(), bron: B.id, strzelec: B.npc || B.gracz, kadry: {} };
  // scena: sam strzelec i cel, poza portem, na tle nieba
  await json(`${HAK}.reset()`); await json(`${HAK}.runFrames(10)`);
  for (const o of await json(`${W3}.okrety()`)) if (!o.gracz) await json(`${W3}.usunOkret(${o.id})`);
  await json(`${W3}.ustawAuto(1, false)`); await json(`${W3}.ustawAuto(2, false)`);
  await json(`${F}.wnetrznosci(false) ?? true`);
  if (efekt !== null) {
    R.hakEfektow = await json(`typeof ${W3}.efektyDzial === 'function' ? (${W3}.efektyDzial(${JSON.stringify(efekt)}), true) : false`);
    if (!R.hakEfektow) console.log(`  brak haka walka.efektyDzial — „${efekt}” bez skutku`);
  }
  await json(`${HAK}.ustawGracza('-', -210000, -60000, 0, ${B.npc ? Math.PI / 2 : B.kurs})`);
  await json('window.__dz.kroki(2)');
  const g = (await json(`${W3}.okrety()`)).find((o) => o.gracz), p = g.pozycja.slice();
  if (B.npc) p[1] += 14000;                          // gracz poza kadrem także przy zoomie 0,1
  const dodaj = (m, x, kurs, strona, ai) => json(`${W3}.dodajOkret('${m}', { x: ${x}, y: ${p[1]}, z: ${p[2]}, kurs: ${kurs}, strona: '${strona}', ai: ${ai} })`);
  const cel = await dodaj('bellator', p[0] + ODL, Math.PI / 2, 'piraci', false);
  const strz = B.npc ? await dodaj(B.npc, p[0], B.kurs, 'tn', !!B.ai) : g.id;
  const przes = [p[0] + ODL / 2 - g.pozycja[0], p[1] - g.pozycja[1], 0], szeroko = Math.min(...zoomy);
  await kamera(przes, szeroko);
  // celowanie (wieże obracają się do ~30°/s), potem jedna salwa: spust puszczony po pierwszym strzale
  const celO = `{ okret: ${cel}, lokalny: [0, 0, 0] }`;
  if (B.grupa) { await json(`${F}.celuj(${strz}, ${celO}) ?? true`); for (let i = 0; i < 16; i++) await json('window.__dz.kroki(20)'); }
  const wycinki = zoomy.map((z) => { const w = Math.min(W, Math.round(PAS * z)), h = Math.min(H, Math.round(w * 0.3)); return { z, w, h, x: (W - w) >> 1, y: (H - h) >> 1, n: `${nazwa}-z${z}` }; });
  for (const c of wycinki) {
    const kol = c.w <= 700 ? 3 : 2, sz = Math.min(c.w, Math.floor(1800 / kol) - 6);
    await json(`window.__dz.nowaPlansza('${c.n}', ${KADRY.length + 1}, ${kol}, ${sz}, ${Math.round(sz * c.h / c.w)})`);
  }
  const ujecie = async (krok) => {
    for (const c of wycinki) {
      await kamera(przes, c.z);
      const q = await zrzut(`${c.n}-${String(krok ?? 0).padStart(2, '0')}`), o = krok == null ? 'przed strzałem' : opis(krok);
      await json(`window.__dz.kadr('${c.n}', '${q.b64}', ${c.x}, ${c.y}, ${c.w}, ${c.h}, '${o}')`);
      if (krok == null) { c.baza = q.obraz; continue; }
      const s = await json('window.__dz.stan()'), px = await json(`${HAK}.kameraKlatki().pxNaJednostke`), [a, b] = await json(`[window.__dz.rzut(${JSON.stringify(R.wylot)}), window.__dz.rzut([${p[0] + ODL}, ${p[1]}, ${p[2]}])]`);
      (R.kadry[c.z] ??= []).push({ t: +(krok / 60).toFixed(3), px: +px.toFixed(4), ile: s.ile, pociski: s.pociski, klatka: s.klatka,
        pas: zmiana(q.obraz, c.baza, c.x, c.y, c.x + c.w, c.y + c.h), srodek: zmiana(q.obraz, c.baza, a.x + 500 * c.z, c.y, b.x - 700 * c.z, c.y + c.h) });
    }
    if (wycinki.at(-1).z !== szeroko) await kamera(przes, szeroko);   // zdarzenia poza kadrem efektów są odrzucane
  };
  await ujecie(null);
  if (B.osiowe) await json(`${F}.superbron('deimos', ${celO}) ?? true`);
  else if (B.grupa) await json(`${F}.ogien(${strz}, ${B.grupa}, true) ?? true`);
  const s0 = await json(`window.__dz.doStrzalu('${B.id}', ${B.ai ? 1500 : 420})`, 120000);
  if (!s0) { blad(`${nazwa}: brak strzału; ${JSON.stringify({ osiowe: await json(`${HAK}.wnetrze.fiz.okrety.find((o) => o.id === ${strz})?.deimos?.stan`), okrety: await json(`${W3}.okrety()`) })}`); return; }
  if (B.grupa) await json(`${F}.ogien(${strz}, 0, false) ?? true`);
  if (B.ai) await json(`${F}.ai('wlacz', ${strz}, false) ?? true`);   // reszta wież M-07 milknie; rakiety w locie zostają
  Object.assign(R, { wylot: s0.wylot, strzaly: s0.strzaly, trafienia: 0, pierwszeTrafienie: null, krokowDoStrzalu: s0.kroki });

  // z bliska: osobna plansza, kadry w krokach od strzału i od pierwszego trafienia
  const zBliska = [], bn = `${nazwa}-blisko`;
  if (args.blisko) await json(`window.__dz.nowaPlansza('${bn}', ${PO_WYLOCIE.length + PO_TRAFIENIU.length}, 3, 594, ${Math.round(594 * H / W)})`);
  const blisko = async (krok) => {
    for (const [co, pkt, od, plan, zoom] of [['wylot', R.wylot, 0, PO_WYLOCIE, 1.1], ['trafienie', R.punkt, R.krokTrafienia, PO_TRAFIENIU, 0.9]]) {
      if (!pkt || !plan.includes(krok - od)) continue;
      await kamera(pkt.map((v, i) => v - g.pozycja[i]), zoom, 50, 20);
      const q = await zrzut(`${bn}-${co}-${String(krok - od).padStart(2, '0')}`);
      await json(`window.__dz.kadr('${bn}', '${q.b64}', 0, 0, ${W}, ${H}, '${co} +${opis(krok - od)}')`);
      zBliska.push(co);
      await kamera(przes, szeroko);
    }
  };
  if (args.blisko) await blisko(0);
  /** Oko 8 / 25 / 70 / 160 j. nad osią najdłuższej smugi, w połowie jej długości. */
  const okoWSmudze = async () => {
    const s = await json(`(() => { const c = window.WeaponFx?.dziala3D?.ciezkie, o = ${HAK}.stats().poczatek;
      const q = c?.slady.filter((v) => v.zajety).sort((a, b) => b.L - a.L)[0], h = q ? q.L * 0.5 : 0;
      return q ? { p: [q.x - q.dx * h - o.X, q.y - q.dy * h - o.Y, q.z - q.dz * h], az: Math.atan2(q.dy, q.dx) * 180 / Math.PI - 90 } : null; })()`);
    if (!s) { blad(`${nazwa}: brak smugi do ujęcia z oka`); return; }
    const srodek = s.p.map((v, i) => v - g.pozycja[i]), wys = [8, 25, 70, 160];
    await json(`window.__dz.nowaPlansza('${nazwa}-oko', ${wys.length}, 2, 894, ${Math.round(894 * H / W)})`);
    R.oko = [];
    for (const h of wys) {
      await kamera(srodek, 3, 82, s.az);
      const c = await json(`(() => { const c = ${HAK}.wnetrze.kam.cam; return { d: [c.position.x - c.cel[0], c.position.y - c.cel[1], c.position.z - c.cel[2]], przod: [...c.przod] }; })()`);
      await kamera(srodek.map((v, i) => v - c.d[i] + (i === 2 ? h : 0)), 3, 82, s.az);
      const q = await zrzut(`${nazwa}-oko-${h}`);
      let jasne = 0; for (let i = 0; i < q.obraz.data.length; i += 4) if (Math.max(q.obraz.data[i], q.obraz.data[i + 1], q.obraz.data[i + 2]) > 96) jasne++;
      if (jasne > 0.6 * W * H) blad(`${nazwa}: smuga ${h} j. od oka zalewa ekran (${Math.round(100 * jasne / (W * H))}% jasnych pikseli)`);
      R.oko.push({ nadOsia: h, jasne, przod: c.przod.map((v) => +v.toFixed(3)) });
      await json(`window.__dz.kadr('${nazwa}-oko', '${q.b64}', 0, 0, ${W}, ${H}, 'oko ${h} j. nad osią smugi')`);
    }
    const f = join(out, `${nazwa}-oko.png`);
    writeFileSync(f, Buffer.from(await json(`window.__dz.gotowa('${nazwa}-oko')`), 'base64'));
    raport.plansze.push(sciezka(f)); console.log(`  plansza ${sciezka(f)} — jasne piksele ${R.oko.map((v) => v.nadOsia + ' j.: ' + v.jasne).join(', ')}`);
    await kamera(przes, szeroko);
  };
  for (let k = 1; k <= KADRY.at(-1); k++) {
    if (args.oko && efekt !== 'dotychczasowe' && k === 7) await okoWSmudze();
    const w = await json(`window.__dz.krok('${B.id}')`);
    R.strzaly += w.strzaly; R.trafienia += w.trafienia;
    if (w.trafienia && R.pierwszeTrafienie === null) { R.pierwszeTrafienie = +(k / 60).toFixed(3); R.krokTrafienia = k; R.punkt = w.punkt; }
    if (KADRY.includes(k)) await ujecie(k);
    if (args.koszt && [2, 7, 12].includes(k)) {
      const q = await json('window.__dz.koszt()', 120000);
      if (q) { (R.koszt ??= []).push({ krok: k, ...q }); console.log(`  ${nazwa} krok ${k}: klatka z efektami ${q.z} ms, bez ${q.bez} ms, samo liczenie ${q.klatkaMs} ms (${q.slady} smug, ${q.zdarzenia} wystrzałów i trafień)`); }
    }
    if (args.blisko) await blisko(k);
  }
  for (const n of [...wycinki.map((c) => c.n), ...(args.blisko ? [bn] : [])]) {
    const f = join(out, `${n}.png`);
    writeFileSync(f, Buffer.from(await json(`window.__dz.gotowa('${n}')`), 'base64'));
    raport.plansze.push(sciezka(f)); console.log(`  plansza ${sciezka(f)}`);
  }
  const s = await json('window.__dz.stan()'), fx = await json(`${W3}.stats().fx`);
  R.pipelineSync = s.sync; R.bledyFx = fx?.bledyFx ?? null;
  console.log(`${nazwa}: strzały ${R.strzaly}, trafienia ${R.trafienia} (pierwsze ${R.pierwszeTrafienie} s), instancje ${R.kadry[zoomy[0]].map((q) => q.ile).join(' ')}`);
  if (!R.trafienia) blad(`${nazwa}: brak trafienia w 1,1 s`);
  if (fx?.bledyFx) blad(`${nazwa}: ${fx.bledyFx} błędów efektów — ${fx.bladFx}`);
}

try {
  for (const gracz of new Set(bronie.map((b) => BRONIE[b].gracz))) {
    L.clear();
    const q = [args.query, `okretGracza=${gracz}`, `tarcze=${args.tarcze === 'wl' ? 'wl' : 'wyl'}`].filter(Boolean).join('&');
    await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&${q}` });
    if (!await waitFor(cdp, `!!(${HAK}?.ready || ${HAK}?.error)`, 180000)) throw new Error('strona nie wstała w 180 s');
    const e = await json(`${HAK}.error ? String(${HAK}.error) : null`);
    if (e) throw new Error(`strona: ${e}`);
    await evaluate(cdp, `(${pomocnik})()`);
    await json("document.body.classList.add('bez-hud')");
    for (const b of bronie) if (BRONIE[b].gracz === gracz) for (const ef of efekty) await film(b, ef);
    const s = await json('window.__dz.stan()');
    if (s.sync) blad(`${gracz}: pipeline'y synchroniczne ${s.sync} ${JSON.stringify(s.syncNazwy)}`);
    if (s.bledy.length) blad(`${gracz}: strona ${JSON.stringify(s.bledy.slice(0, 5))}`);
    if (L.errors().length) blad(`${gracz}: konsola ${L.errors().slice(0, 5).join('\n')}`);
  }
} catch (e) {
  if (!koniec) blad(String(e?.stack || e));
}
clearTimeout(limit);
await zakoncz();
