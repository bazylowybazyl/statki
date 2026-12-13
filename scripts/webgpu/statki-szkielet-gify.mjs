// GIF-y i pomiary dema „okręt na szkielecie z płytami” (dema/statki-szkielet.html). Własny serwer Vite na wolnym porcie
// (nigdy 5173 — tam gra użytkownika), jedna przeglądarka headless z WebGPU (bez dźwięku), kroki fizyki z haka strony
// (`__szkielet.krok`) i zrzut co klatkę obrazu → GIF (Pillow).
//
//   node scripts/webgpu/statki-szkielet-gify.mjs [--out .tmp/szkielet-demo/gify] [--rozm 1600x900] [--sceny ciezka,seria,rakieta,taranBok,taranBokBurta,taranCzolo,stan]
//        [--pomiar 1 — czasy klatki i kroku przy spokoju, ostrzale i taranie w czasie rzeczywistym] [--szer 960]
//
// Wynik: <out>/<scena>.gif, <out>/<scena>-koniec.jpg, <out>/raport.json (stats strony po każdej scenie, pomiary).
// Kod wyjścia 1: błąd strony, pipeline skompilowany w klatce po odsłonięciu, rysunek pominięty.
import { mkdirSync, writeFileSync, rmSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo } from './wspolne.mjs';

const args = parseArgs();
const out = join(repo, args.out || '.tmp/szkielet-demo/gify');
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const SZER = Number(args.szer || 800);
const sceny = String(args.sceny || 'stan,ciezka,seria,rakieta,taranBok,taranBokBurta,taranBokSzkielet,taranCzolo').split(',');
mkdirSync(out, { recursive: true });

function gif(kat, plik, ms) {
  const py = `import sys, glob
from PIL import Image
fs = sorted(glob.glob(sys.argv[1] + '/*.jpg'))
ims = []
for f in fs:
    im = Image.open(f).convert('RGB')
    h = round(im.height * ${SZER} / im.width)
    ims.append(im.resize((${SZER}, h), Image.LANCZOS))
pal = ims[len(ims) // 2].convert('P', palette=Image.ADAPTIVE, colors=160)
q = [im.quantize(palette=pal, dither=Image.Dither.NONE) for im in ims]
q[0].save(sys.argv[2], save_all=True, append_images=q[1:], duration=${ms}, loop=0, optimize=True)
print(len(q))
`;
  const f = join(out, '_gif.py');
  writeFileSync(f, py);
  const r = spawnSync('python', [f, kat, plik], { encoding: 'utf8' });
  return r.status === 0 ? { gif: relative(repo, plik).replace(/\\/g, '/'), klatek: Number(r.stdout.trim()) } : { blad: (r.stderr || '').slice(0, 600) };
}

/** Dwa katalogi klatek obok siebie (z podpisami) → GIF. */
function gifObok(katL, katP, plik, ms, podpisL, podpisP) {
  const py = `import sys, glob
from PIL import Image, ImageDraw, ImageFont
L = sorted(glob.glob(sys.argv[1] + '/*.jpg')); P = sorted(glob.glob(sys.argv[2] + '/*.jpg'))
n = min(len(L), len(P)); ims = []
try: font = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 20)
except Exception: font = None
for i in range(n):
    a = Image.open(L[i]).convert('RGB'); b = Image.open(P[i]).convert('RGB')
    w = ${SZER} // 2; h = round(a.height * w / a.width)
    a = a.resize((w, h), Image.LANCZOS); b = b.resize((w, h), Image.LANCZOS)
    im = Image.new('RGB', (w * 2 + 4, h), (20, 24, 30)); im.paste(a, (0, 0)); im.paste(b, (w + 4, 0))
    d = ImageDraw.Draw(im); d.text((12, 8), sys.argv[4], fill=(255, 220, 170), font=font); d.text((w + 16, 8), sys.argv[5], fill=(255, 220, 170), font=font)
    ims.append(im)
pal = ims[len(ims) // 2].convert('P', palette=Image.ADAPTIVE, colors=160)
q = [im.quantize(palette=pal, dither=Image.Dither.NONE) for im in ims]
q[0].save(sys.argv[3], save_all=True, append_images=q[1:], duration=${ms}, loop=0, optimize=True)
print(len(q))
`;
  const f = join(out, '_gifobok.py');
  writeFileSync(f, py);
  const r = spawnSync('python', [f, katL, katP, plik, podpisL, podpisP], { encoding: 'utf8' });
  return r.status === 0 ? { gif: relative(repo, plik).replace(/\\/g, '/'), klatek: Number(r.stdout.trim()) } : { blad: (r.stderr || '').slice(0, 600) };
}

const HAK = 'window.__szkielet';
const raport = { czas: new Date().toISOString(), rozm: [W, H], sceny: {}, pomiary: {}, bledy: [] };
let kod = 0;
const { server, base } = await startVite(5480 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const { cdp, logs } = chrome;
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
try {
  await cdp.send('Page.navigate', { url: `${base}/dema/statki-szkielet.html?panel=0` });
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = JSON.parse(await ev(`(() => { const h = ${HAK}; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`, 20000)); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) break;
    if (Date.now() - t0 > 120000) throw new Error('strona nie wstała w 120 s');
    await sleep(500);
  }
  raport.gotowoscMs = Date.now() - t0;
  const s0 = await json(`${HAK}.stats()`);
  raport.start = s0;
  raport.panelGracz = await json(`document.getElementById('p-gracz')?.textContent || null`);
  console.log(`panel: ${raport.panelGracz}`);
  console.log(`gotowa w ${raport.gotowoscMs} ms; dane ${JSON.stringify(s0.dane)}; czasy ${JSON.stringify(s0.czasy)}; pipeline'y w klatce ${s0.pipelineSync}`);

  const zrzut = async (plik) => {
    const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
    writeFileSync(plik, Buffer.from(r.data, 'base64'));
  };
  /**
   * Scena: reset, widok, klatki: na każdą klatkę `krokow` kroków fizyki (60 Hz) i jeden obraz; `akcje[klatka]` —
   * wyrażenie JS na haku przed krokami tej klatki.
   */
  async function nagraj(nazwa, { widok, klatek, krokow, akcje = {}, ms = 50, reset = {}, przed = null, zostaw = false, bezGif = false }) {
    const kat = join(out, `_klatki-${nazwa}`);
    rmSync(kat, { recursive: true, force: true }); mkdirSync(kat, { recursive: true });
    await json(`(${HAK}.auto(false), ${HAK}.reset(${JSON.stringify(reset)}), ${HAK}.widok(${JSON.stringify(widok)}), ${HAK}.runFrames(4))`);
    if (przed) await json(przed);
    const wyniki = [];
    for (let k = 0; k < klatek; k++) {
      if (akcje[k]) wyniki.push({ klatka: k, wynik: await json(akcje[k]) });
      await json(`(${HAK}.krok(${krokow}), ${HAK}.runFrames(1))`);
      await zrzut(join(kat, `${String(k).padStart(4, '0')}.jpg`));
    }
    await zrzut(join(out, `${nazwa}-koniec.jpg`));
    const st = await json(`${HAK}.stats()`);
    const g = bezGif ? null : gif(kat, join(out, `${nazwa}.gif`), ms);
    raport.sceny[nazwa] = { gif: g, akcje: wyniki, fizyka: st.fizyka, klatka: st.klatka, pipelineSync: st.pipelineSync, pominiete: st.pominieteRysunki, tempo: `${krokow} kroki 60 Hz na klatkę GIF-a ${ms} ms (${(krokow / 60 / (ms / 1000)).toFixed(2)}× czasu rzeczywistego)` };
    console.log(`${nazwa}: ${JSON.stringify(g)}; płyty ${JSON.stringify(st.fizyka.plyty)}; belki zerwane ${st.fizyka.belkiZerwane}; cel v ${st.fizyka.predkoscCelu}; taran ${JSON.stringify(st.fizyka.taran)}`);
    if (!zostaw) rmSync(kat, { recursive: true, force: true });
    return kat;
  }

  // punkty celu (układ modelu: +X dziób, +Y lewa burta, +Z góra); kamera gry patrzy z południa (−Y) na pokład i prawą burtę
  const KIER = [0, 0.64, -0.77];       // kierunek kamery pochylonej 40° — strzał „z kamery”
  const STRZAL = (b, p, d = KIER) => `${HAK}.strzal('${b}', ${JSON.stringify(p)}, ${JSON.stringify(d)})`;
  const gra = (o = {}) => ({ tryb: 'gra', kat: 40, az: 0, ...o });

  for (const sc of sceny) {
    if (sc === 'stan') {
      for (const w of ['plyty', 'szkielet', 'oba']) {
        await json(`(${HAK}.auto(false), ${HAK}.reset({}), ${HAK}.widok(${JSON.stringify(gra({ zoom: 0.42, cel: [0, 600, 0], widok: w }))}), ${HAK}.runFrames(4))`);
        await zrzut(join(out, `stan-${w}.jpg`));
      }
      await json(`${HAK}.widok({ widok: 'plyty' })`);
      continue;
    }
    if (sc === 'belki') {
      // belki fizyki jako bryły: cały Bellator, potem seria Yamato w jedno miejsce pokładu i dziura w trzech widokach
      raport.belki = {};
      await json(`(${HAK}.auto(false), ${HAK}.ustaw({ klawisze: [] }), ${HAK}.reset({ tryb: 'okret' }), ${HAK}.runFrames(2))`);
      const st0 = await json(`${HAK}.stats()`), g = st0.fizyka.gracz.pozycja, c = st0.fizyka.pozycja;
      const doCelu = (dx = 0, dy = 0) => [c[0] + dx - g[0], c[1] + dy - g[1], 0];
      for (const widok of ['plyty', 'oba']) {
        await json(`(${HAK}.widok(${JSON.stringify(gra({ zoom: 0.9, widok, cel: doCelu() }))}), ${HAK}.runFrames(3))`);
        await zrzut(join(out, `belki-calosc-${widok}.jpg`));
        const st = await json(`${HAK}.stats()`);
        raport.belki[`calosc-${widok}`] = st.klatka;
        console.log(`całość ${widok}: ${JSON.stringify(st.klatka)}`);
      }
      // widok „Płyty” bez brył belek (A/B kosztu): rysunki i trójkąty
      const bez = await json(`${HAK}.brylyBelek(false)`);
      await json(`(${HAK}.widok(${JSON.stringify(gra({ zoom: 0.9, widok: 'plyty', cel: doCelu() }))}), ${HAK}.runFrames(3))`);
      raport.belki.bezBryl = (await json(`${HAK}.stats()`)).klatka;
      await json(`${HAK}.brylyBelek(true)`);
      console.log(`bez brył: ${JSON.stringify(raport.belki.bezBryl)} (${JSON.stringify(bez)})`);
      // seria Yamato w jedno miejsce (punkt modelu Bellatora na pokładzie, strzał z góry)
      const strzaly = [];
      for (let k = 0; k < 14; k++) {
        const w = await json(`${HAK}.strzal('ciezka', [40, 30, 0], [0, 0, -1])`);
        strzaly.push(w && w.belkiZerwane);
        await json(`(${HAK}.krok(15), ${HAK}.runFrames(1))`);
      }
      raport.belki.strzaly = strzaly;
      await json(`(${HAK}.krok(60), ${HAK}.runFrames(1))`);
      for (const widok of ['plyty', 'szkielet', 'oba']) {
        await json(`(${HAK}.widok(${JSON.stringify(gra({ zoom: 3, widok, cel: doCelu(40 + 0, 30) }))}), ${HAK}.runFrames(3))`);
        await zrzut(join(out, `belki-dziura-${widok}.jpg`));
      }
      const st = await json(`${HAK}.stats()`);
      raport.belki.poStrzalach = { klatka: st.klatka, pipelineSync: st.pipelineSync, bledy: st.bledy };
      console.log(`belki zerwane strzałami: ${JSON.stringify(strzaly)}; pipeline'y w klatce ${st.pipelineSync}; błędy ${st.bledy.length}`);
      await json(`${HAK}.widok({ widok: 'plyty' })`);
      continue;
    }
    if (sc === 'dysze') {
      // lot 3D: dysze pionowe i boczne z włączonymi strugami — z góry (kamera gry) i z boku (swobodna, kąt 85°)
      raport.dysze = {};
      const ujecia = [
        ['gra-gora', gra({ zoom: 0.55, widok: 'plyty' }), ['KeyF']],      // F — w dół: górne dysze (wydech w górę)
        ['gra-dol', gra({ zoom: 0.55, widok: 'plyty' }), ['KeyR']],       // R — w górę: dolne dysze
        ['gra-bok', gra({ zoom: 0.55, widok: 'plyty' }), ['KeyQ', 'KeyA']],
        ['bok-gora', { tryb: 'swobodna', kat: 84, az: 90, zoom: 0.6, widok: 'plyty' }, ['KeyF']],
        ['bok-dol', { tryb: 'swobodna', kat: 84, az: 90, zoom: 0.6, widok: 'plyty' }, ['KeyR']]
      ];
      for (const [nazwa, widok, klawisze] of ujecia) {
        await json(`(${HAK}.auto(false), ${HAK}.ustaw({ klawisze: [] }), ${HAK}.reset({ tryb: 'okret' }), ${HAK}.widok(${JSON.stringify(widok)}), ${HAK}.ustaw({ klawisze: ${JSON.stringify(klawisze)} }), ${HAK}.runFrames(2))`);
        for (let k = 0; k < 24; k++) await json(`(${HAK}.krok(1), ${HAK}.runFrames(1))`);
        await zrzut(join(out, `dysze-${nazwa}.jpg`));
        const st = await json(`${HAK}.stats()`);
        raport.dysze[nazwa] = { dysze: st.dysze, wys: st.wysokosc, pipelineSync: st.pipelineSync };
        console.log(`dysze ${nazwa}: ${JSON.stringify(st.dysze)} pipeline'y w klatce ${st.pipelineSync}`);
      }
      await json(`(${HAK}.ustaw({ klawisze: [] }), ${HAK}.widok({ tryb: 'gra' }))`);
      continue;
    }
    if (sc === 'iskry') {
      // kierunek iskier przy taranie okrętem z trzech stron (lewa burta pierwszej kukły jest zasłonięta następną —
      // strona zamienia ją na prawą; cztery kierunki sprawdza test Node): zrzut tuż po pierwszym zerwaniu
      raport.iskry = {};
      // kadr na dziobie Atlasa (kamera gry jedzie za graczem; przesunięcie w kierunku jego ruchu ≈ pół długości)
      const PRZES = { prawa: [0, 1010, 0], dziob: [-1010, 0, 0], rufa: [1010, 0, 0] };
      for (const strona of ['prawa', 'dziob', 'rufa']) {
        await json(`(${HAK}.auto(false), ${HAK}.ustaw({ klawisze: [] }), ${HAK}.reset({ tryb: 'okret' }), ${HAK}.taran(300, '${strona}'), ${HAK}.widok(${JSON.stringify(gra({ zoom: 1.6, widok: 'plyty', cel: PRZES[strona] }))}), ${HAK}.runFrames(2))`);
        let k = 0, styk = -1;
        for (; k < 120; k++) {
          await json(`(${HAK}.krok(1), ${HAK}.runFrames(1))`);
          const f = (await json(`${HAK}.stats()`)).fizyka;
          if (styk < 0 && f.belkiZerwane > 0) styk = k;
          if (styk >= 0 && k >= styk + 4) break;
        }
        await zrzut(join(out, `iskry-${strona}.jpg`));
        raport.iskry[strona] = { stykKrok: styk };
        console.log(`iskry ${strona}: styk w kroku ${styk}`);
      }
      continue;
    }
    if (sc === 'siatki') {
      // krótkie sprawdzenie przełącznika „Siatka”: każdy wariant — stan (szkielet), Atlas z pełnym ciągiem w Bellatora
      // (koniec i chwila styku), dane i pipeline'y w klatce; bez GIF-ów
      raport.siatki = {};
      for (const w of ['pelna', 'srednia', 'rzadka']) {
        await json(`(${HAK}.auto(false), ${HAK}.ustaw({ klawisze: [] }), ${HAK}.reset({ siatka: '${w}' }), ${HAK}.widok(${JSON.stringify(gra({ zoom: 0.42, cel: [0, 500, 0], widok: 'oba' }))}), ${HAK}.runFrames(4))`);
        await zrzut(join(out, `siatka-${w}-stan.jpg`));
        await json(`${HAK}.ustaw({ klawisze: ['KeyW'] })`);
        let styk = null;
        for (let k = 0; k < 60; k++) {
          await json(`(${HAK}.krok(4), ${HAK}.runFrames(1))`);
          const f = (await json(`${HAK}.stats()`)).fizyka;
          if (styk === null && f.belkiZerwane > 0) { styk = k; await zrzut(join(out, `siatka-${w}-styk.jpg`)); }
        }
        await json(`(${HAK}.widok({ widok: 'plyty' }), ${HAK}.runFrames(2))`);
        await zrzut(join(out, `siatka-${w}-koniec.jpg`));
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        const st = await json(`${HAK}.stats()`);
        raport.siatki[w] = { siatka: st.fizyka.siatka, wezly: st.fizyka.wezly, belki: st.fizyka.belki, bledy: st.bledy, styk, pipelineSync: st.pipelineSync, pominiete: st.pominieteRysunki, fizyka: st.fizyka, klatka: st.klatka };
        console.log(`siatka ${w} (${st.fizyka.siatka}): węzły ${JSON.stringify(st.fizyka.wezly)} belki ${JSON.stringify(st.fizyka.belki)} błędy ${st.bledy.length} styk w klatce ${styk}, pipeline'y w klatce ${st.pipelineSync}`);
      }
      continue;
    }
    if (sc === 'lot') {
      // gracz (Atlas) z pełnym ciągiem (W) w burtę pierwszej kukły; kamera gry za graczem
      await json(`${HAK}.ustaw({ klawisze: ['KeyW'] })`);
      await nagraj('lot', { widok: gra({ zoom: 0.42, cel: [0, 500, 0] }), klatek: 75, krokow: 6, ms: 60 });
      await json(`${HAK}.ustaw({ klawisze: [] })`);
    } else if (sc === 'ciezka') {
      // jedno trafienie Yamato L w płytę pokładu prawej połowy (poklad-066), z kamery
      await nagraj('ciezka', { widok: gra({ zoom: 4.2, cel: [100, -100, 20] }), klatek: 60, krokow: 2,
        akcje: { 6: STRZAL('ciezka', [38.9, -114.2, 24.3]) } });
    } else if (sc === 'seria') {
      // seria lekkich (Tempest) w pas burtowy prawej burty (połać polac-077 i sąsiednie), ~10 strzałów / s z rozrzutem
      const akcje = {};
      for (let k = 0; k < 125; k++) {
        if (k % 3 === 2) continue;   // 4 kroki na klatkę (15 klatek / s czasu gry), 2 strzały na 3 klatki ≈ 10 / s
        const dx = ((k * 7919) % 13) - 6, dz = ((k * 104729) % 5) - 2;
        akcje[k] = `${HAK}.strzal('lekka', [${45 + dx}, -155.8, ${11.5 + dz}], [0, 0.85, -0.5])`;
      }
      await nagraj('seria', { widok: gra({ zoom: 4.2, cel: [100, -150, 10] }), klatek: 140, krokow: 4, ms: 50, akcje });
    } else if (sc === 'rakieta') {
      await nagraj('rakieta', { widok: gra({ zoom: 3.4, cel: [100, -100, 10] }), klatek: 60, krokow: 2,
        akcje: { 6: STRZAL('rakieta', [58.5, -102.1, 19.8], [0, 0.8, -0.6]) } });
    } else if (sc === 'taranBok') {
      await nagraj('taranBok', { widok: gra({ zoom: 1.0, cel: [0, 150, 0] }), klatek: 70, krokow: 3,
        akcje: { 0: `${HAK}.taran(300, 'lewa')` } });
    } else if (sc === 'taranBokBurta') {
      // ten sam taran, kadr na PRZECIWNĄ (prawą) burtę: kamera nisko od strony prawej burty (pochylenie 72°)
      await nagraj('taranBokBurta', { widok: { tryb: 'swobodna', kat: 72, az: 0, zoom: 1.45, cel: [0, 0, 0], widok: 'plyty' }, klatek: 70, krokow: 3,
        akcje: { 0: `${HAK}.taran(300, 'lewa')` } });
    } else if (sc === 'taranBokSzkielet') {
      await nagraj('taranBokSzkielet', { widok: gra({ zoom: 1.2, cel: [0, 60, 0], widok: 'szkielet' }), klatek: 70, krokow: 3,
        akcje: { 0: `${HAK}.taran(300, 'lewa')` } });
      await json(`${HAK}.widok({ widok: 'plyty' })`);
    } else if (sc.startsWith('porownanie')) {
      // bryła ↔ okręt obok siebie: porownanie150 / porownanie300 / porownanie600 (lewa burta), porownanieDziob (300)
      const v = sc === 'porownanieDziob' ? 300 : Number(sc.replace('porownanie', '')) || 300;
      const strona = sc === 'porownanieDziob' ? 'dziob' : 'lewa';
      const widok = strona === 'lewa' ? gra({ zoom: 1.0, cel: [0, 150, 0] }) : gra({ zoom: 1.0, cel: [260, 0, 0] });
      const kat = {};
      for (const tryb of ['bryla', 'okret']) {
        kat[tryb] = await nagraj(`${sc}-${tryb}`, { widok, klatek: 80, krokow: 3, reset: { tryb }, akcje: { 0: `${HAK}.taran(${v}, '${strona}')` }, zostaw: true, bezGif: true });
      }
      const g = gifObok(kat.bryla, kat.okret, join(out, `${sc}.gif`), 50, `bryła sztywna 800 tys. · ${v} j/s`, `okręt na szkielecie 221 tys. · ${v} j/s`);
      raport.sceny[sc] = { gif: g, bryla: raport.sceny[`${sc}-bryla`], okret: raport.sceny[`${sc}-okret`] };
      console.log(`${sc}: ${JSON.stringify(g)}`);
      for (const k of Object.values(kat)) rmSync(k, { recursive: true, force: true });
      await json(`${HAK}.reset({ tryb: 'bryla' })`);
    } else if (sc === 'taranCzolo') {
      await nagraj('taranCzolo', { widok: gra({ zoom: 1.0, cel: [260, 0, 0] }), klatek: 70, krokow: 3,
        akcje: { 0: `${HAK}.taran(300, 'dziob')` } });
    }
  }

  if (args.zaciecia === '1') {
    // zgłoszenie: rakiety we wrak (po taranie, cel się obraca, taran obok) — kliki rakietą co 0,5 s przez 5 s,
    // w czasie rzeczywistym (pętla strony); to samo w nietknięty okręt
    const pkt = [[0, -100, 24], [80, -60, 28], [-120, -40, 30], [150, -90, 20], [-40, 30, 30], [40, 60, 26], [-160, 10, 24], [100, 20, 28], [-80, -120, 18], [200, -30, 22]];
    for (const wariant of ['nietkniety', 'wrak']) {
      await json(`(${HAK}.reset({ tryb: 'bryla' }), ${HAK}.widok(${JSON.stringify(gra({ zoom: 0.9, cel: [0, 0, 0] }))}), ${HAK}.auto(true), ${HAK}.runFrames(30))`);
      if (wariant === 'wrak') { await ev(`${HAK}.taran(300, 'lewa')`); await sleep(3000); }
      await json(`${HAK}.pomiarStart('${wariant}')`);
      for (let i = 0; i < 10; i++) {
        const p = pkt[i];
        await ev(`(() => { const h = ${HAK}; const e = h.naEkran(${JSON.stringify(p)}); return h.strzalEkran('rakieta', e[0], e[1]); })()`);
        await sleep(500);
      }
      raport.pomiary[`zaciecia-${wariant}`] = await json(`${HAK}.pomiarKoniec()`);
      console.log(`zacięcia ${wariant}: ${JSON.stringify(raport.pomiary[`zaciecia-${wariant}`])}`);
    }
  }

  if (args.pomiar === '1') {
    // czas rzeczywisty (pętla strony, krok 60 Hz z zegara klatek): spokój, ostrzał (seria lekkich + ciężkie), taran 300 j/s
    const okno = async (nazwa, ms, akcja) => {
      await json(`(${HAK}.reset({}), ${HAK}.widok(${JSON.stringify(gra({ zoom: 0.9, cel: [0, 0, 0] }))}), ${HAK}.auto(true), ${HAK}.runFrames(30))`);
      await json(`${HAK}.pomiarStart('${nazwa}')`);
      if (akcja) await ev(akcja);
      await sleep(ms);
      raport.pomiary[nazwa] = await json(`(${HAK}.__stop && ${HAK}.__stop(), ${HAK}.pomiarKoniec())`);
      console.log(`pomiar ${nazwa}: ${JSON.stringify(raport.pomiary[nazwa])}`);
    };
    await okno('spokoj', 4000, null);
    await okno('ostrzal', 5000, `(() => { const h = ${HAK}; let k = 0; const t = setInterval(() => { k++;
      h.strzal('lekka', [40 + (k * 37) % 120 - 60, -115, 15], [0, 0.85, -0.5]);
      if (k % 15 === 0) h.strzal('ciezka', [(k * 13) % 200 - 100, -100, 24], [0, 0.64, -0.77]);
      if (k % 40 === 0) h.strzal('rakieta', [(k * 29) % 200 - 100, -110, 18], [0, 0.8, -0.6]); }, 1000 / 12); h.__stop = () => clearInterval(t); })()`);
    await okno('taran', 4000, `${HAK}.taran(300, 'lewa')`);
    await okno('taranOkret', 4000, `(${HAK}.tryb('okret'), ${HAK}.taran(300, 'lewa'))`);
    await json(`${HAK}.tryb('bryla')`);
  }

  const sk = await json(`${HAK}.stats()`);
  raport.koniec = { pipelineSync: sk.pipelineSync, pipelineSyncNazwy: sk.pipelineSyncNazwy, pominieteRysunki: sk.pominieteRysunki, bledy: sk.bledy };
  raport.logi = logs.filter((l) => /error|warn|exception/i.test(l)).slice(0, 40);
  if (sk.pipelineSync > 0 || sk.bledy.length) kod = 1;
} catch (e) {
  raport.bledy.push(String(e?.stack || e));
  console.error(e);
  kod = 1;
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 2) + '\n');
  try { await chrome.close(); } catch { /* */ }
  try { await server.close(); } catch { /* */ }
  for (const f of readdirSync(out)) if (f === '_gif.py' || f === '_gifobok.py') rmSync(join(out, f), { force: true });
}
console.log(`raport: ${relative(repo, join(out, 'raport.json'))}; pipeline'y w klatce: ${raport.koniec?.pipelineSync}; kod ${kod}`);
process.exit(kod);
