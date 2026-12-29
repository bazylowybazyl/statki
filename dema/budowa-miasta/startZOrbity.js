// Budowa miasta na planecie — START Z ORBITY (domyślny start strony budowy, 2026-12-10; dawny start „od razu” na płaskim
// poligonie — przycisk „Start: z orbity / od razu (dawne)”, przeładowanie z `?start=dawny`, ścieżka kodu sprzed zmiany).
//
// Przebieg (tryb strony `tryb`):
//   'orbita'    — planeta (`planeta3D.js`) w kadrze; gracz obraca ją i wskazuje miejsce na lądzie (klik), strona podpowiada
//                 dobre miejsca (znaczniki: nizina przy rzece albo wybrzeżu, biom z mapą terenu); po wyborze mapa terenu
//                 miejsca liczy się w workerze (1024, potem 2048); przycisk „Ląduj tutaj”.
//   'zejscie'   — kamera planety leci nad miejsce za schodzącą cytadelą (znacznik — płomień silników), kończy ~20 km od
//                 miejsca pod kątem 32°, kurs północ; mgiełka w barwie horyzontu (≤ 0,4 s) i przełączenie scen.
//   'ladowanie' — scena miasta na terenie miejsca (`terenMiejsca3D.js`): niebo, mgła i słońce z planety, kamera 3D z tej
//                 samej pozy zjeżdża nad cytadelę, wieża opada na cokół (`ladowanie3D.js`), po przyziemieniu wysuwają się
//                 początki dróg, potem narzędzia budowy i doki drukarek.
//   'budowa'    — dotychczasowa strona budowy (narzędzia, wzrost, las z mapy miejsca). Przycisk „Orbita”.
//   'powrot'    — kamera miasta wznosi się, mgiełka, planeta obrócona do pory miasta ze ŚLADEM miasta (`sladMiasta3D.js`),
//                 kamera planety odlatuje na orbitę. Z orbity „Wróć do budowy” — zejście bez lądowania, miasto w tym samym stanie.
// Moduł nie zna wnętrza strony: dostaje kontekst `ctx` (kamera 3D, teren, lądowanie, pora, las, narzędzia, stan miasta).
import * as THREE from 'three/webgpu';
import { utworzPlanete } from './planeta3D.js';
import { describePlace } from '../../src/3d/planetGen/planetGenPlace.js';
import { LADOWANIE } from './ladowanie3D.js';
import { LADOWANIE_MODELU, utworzLadowanieModelu } from './ladowanieModelu.js';
import { SLONCE_LADOWISKA } from '../ladowanie-cytadeli/skaner.js';
import {
  ukladMiejsca, przesunKierunek, slonceWMiejscu, obrotDlaPory, mapaWMiescie, typLasuRoslinnosci, cssPoTonach, koloryNiebaPlanety, barwyNieba
} from './miejscePlanety.js';

const DEG = Math.PI / 180;
/** Nastawy przebiegu [s, m, °]. */
export const START_Z_ORBITY = Object.freeze({
  /** Odległość kamery od miejsca w chwili przełączenia scen [m] i kąt nad horyzontem. */
  dCiecia: 20000, el: 32,
  /** Lot planety: czas bazowy + na dekadę wysokości; mgiełka: narastanie, zanik. */
  lotS: 2.6, lotNaDekade: 0.7, mgielkaS: 0.35, mgielkaZanikS: 0.55,
  /** Kamera nad cytadelą w czasie lądowania: koniec zjazdu [m], przejście do kadru startowego [s]. */
  dLadowania: 1600, doStartuS: 1.4,
  /** Powrót: wznoszenie kamery miasta [s], orbita końcowa [R od środka] i pora (wysokość słońca w miejscu [°]). */
  wznoszenieS: 1.5, orbitaPowrotu: 1.07, slonceDzien: 34, slonceNoc: -30,
  /** Słońce w miejscu: poniżej tej wysokości — noc [°]. */
  nocPonizej: -2
});
const K = START_Z_ORBITY;

const ease = (u) => { const t = Math.min(1, Math.max(0, u)); return t * t * (3 - 2 * t); };
const lerp = (a, b, s) => a + (b - a) * s;

const CSS = `
#orbita-wejscie { position: fixed; inset: 0; z-index: 30; display: none; cursor: grab; touch-action: none; }
body.tryb-orbita #orbita-wejscie, body.tryb-lot #orbita-wejscie { display: block; }
body.tryb-lot #orbita-wejscie { cursor: default; }
body.tryb-orbita #panel, body.tryb-orbita #pasek, body.tryb-lot #panel, body.tryb-lot #pasek { display: none; }
#orbita-panel { position: fixed; left: 10px; top: 10px; z-index: 40; width: 286px; padding: 9px 10px; background: #080c12e0; border: 1px solid #b0c8d826; border-radius: 6px; display: none; }
body.tryb-orbita #orbita-panel { display: block; }
#orbita-panel h3 { margin: 0 0 6px; font-size: 11px; font-weight: 600; color: #8fa3b3; text-transform: uppercase; letter-spacing: .04em; }
#orbita-panel .opis { color: #dde4ea; margin: 4px 0 8px; line-height: 1.45; }
#orbita-panel .opis b { color: #ffd08a; font-weight: 600; }
#orbita-panel .rzad { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
#orbita-panel button { flex: 1 1 auto; background: #10161f; color: #dde4ea; border: 1px solid #2c3d4d; border-radius: 4px; padding: 5px 8px; font: inherit; cursor: pointer; }
#orbita-panel button:hover { border-color: #ffb070; }
#orbita-panel button.glowny { background: #2a1d0f; border-color: #ffb070; font-weight: 600; }
#orbita-panel button:disabled { opacity: .4; cursor: default; }
#orbita-panel .klawisze { color: #8fa3b3; font-size: 11px; margin-top: 8px; line-height: 1.5; }
#orbita-miejsca { position: fixed; inset: 0; z-index: 35; pointer-events: none; display: none; }
body.tryb-orbita #orbita-miejsca { display: block; }
#orbita-miejsca .znak { position: absolute; transform: translate(-50%, -50%); pointer-events: auto; cursor: pointer; width: 20px; height: 20px; border-radius: 50%; border: 2px solid #ffd08acc; background: #ffb07033; color: #ffe6c0; font: 600 10px/16px system-ui, sans-serif; text-align: center; box-shadow: 0 0 8px #0008; }
#orbita-miejsca .znak:hover { background: #ffb07088; }
#orbita-miejsca .znak.wybrane { width: 26px; height: 26px; line-height: 22px; border-color: #fff; background: #ffb070aa; color: #1a1008; }
#orbita-miejsca .znak.miasto { border-color: #8fe0ff; background: #2a6a8a66; color: #e6f8ff; }
#orbita-miejsca .etykieta { position: absolute; transform: translate(14px, -50%); color: #ffe6c0; font: 11px system-ui, sans-serif; text-shadow: 0 1px 3px #000; white-space: nowrap; pointer-events: none; }
#orbita-mgielka { position: fixed; inset: 0; z-index: 60; pointer-events: none; opacity: 0; background: #9fb4c8; }
#orbita-stan { position: fixed; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 40; padding: 6px 12px; background: #080c12d8; border: 1px solid #b0c8d826; border-radius: 6px; color: #dde4ea; display: none; pointer-events: none; max-width: 70vw; text-align: center; }
body.tryb-orbita #orbita-stan, body.tryb-lot #orbita-stan { display: block; }
body.czysto #orbita-panel, body.czysto #orbita-stan, body.czysto #panel-start, body.czysto #orbita-pomin { display: none !important; }
#orbita-pomin { position: fixed; right: 14px; bottom: 14px; z-index: 65; display: none; background: #10161fd8; color: #dde4ea; border: 1px solid #2c3d4d; border-radius: 4px; padding: 6px 12px; font: inherit; cursor: pointer; }
#orbita-pomin:hover { border-color: #ffb070; }
body.tryb-lot #orbita-pomin { display: block; }
`;
const RZEKI = { meandry: 'rzeka nizinna', wielka: 'wielka rzeka', roztoki: 'rzeka roztokowa', delta: 'delta przy morzu' };

/**
 * Start z orbity. `ctx` — kontekst strony (niżej w `budowa-miasta.js`): renderer, dpr, kamera 3D (`widok`, `k3`,
 * `ustawKamere`, `kameraLotu(bool)`), teren (`teren`), lądowanie (`lad`), cytadela i drukarki (`cyt`, `drk`), niebo
 * (`niebo`), słońce (`ustawSlonce(az, el)`, `kierunekSlonca`), pora (`ustawPore`, `pora()`), las (`pokrycieTerenu(fn)`,
 * `przygotujLas()`), narzędzia (`narzedzie(n, o)`, `pokazStan(t)`), `miasto()`, `typStrefy(b)`, `cienKlatki(n)`, `kurtyna`.
 * Zwraca kontroler (`rysujMiasto()`, `rysujPlanete()`, `klatkaPlanety(dt)`, `przedKlatka(t, dt)`, `miastoGotowe()`, `api`).
 */
export async function utworzStartZOrbity(ctx) {
  const { renderer, dpr, ladowisko } = ctx;
  const T0 = performance.now();
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const el = (tag, id, html = '') => { const e = document.createElement(tag); if (id) e.id = id; if (html) e.innerHTML = html; document.body.appendChild(e); return e; };
  const wejscie = el('div', 'orbita-wejscie');
  const znakiEl = el('div', 'orbita-miejsca');
  const mgielka = el('div', 'orbita-mgielka');
  const stanEl = el('div', 'orbita-stan');
  const pominEl = el('button', 'orbita-pomin', 'Pomiń ▸▸');
  pominEl.title = 'Pomiń sekwencję (zejście, lądowanie albo odlot) — od razu do jej końca';
  const panel = el('div', 'orbita-panel', `
    <h3>Planeta — miejsce lądowania cytadeli</h3>
    <div class="opis" id="o-opis">Obróć planetę (LPM), przybliż kółkiem i wskaż miejsce na lądzie. Znaczniki to dobre miejsca: nizina przy rzece albo wybrzeżu.</div>
    <div class="rzad"><button id="o-laduj" class="glowny" disabled title="Cytadela schodzi z orbity i ląduje w wybranym miejscu; potem budowa miasta na terenie tego miejsca">Ląduj tutaj</button></div>
    <div class="rzad"><button id="o-nastepne" title="Kadr na następne podpowiadane miejsce">Następne dobre miejsce</button><button id="o-wroc" style="display:none" title="Zejście nad miasto — budowa w tym samym stanie">Wróć do budowy</button></div>
    <div class="klawisze">LPM — obrót · PPM — przesuw kadru · kółko — odległość · klik — wybór miejsca</div>`);
  document.body.classList.add('tryb-orbita');
  const $ = (id) => document.getElementById(id);
  const stan = (t) => { stanEl.textContent = t; };
  /** Wyjątek w przebiegu (wejście, worker, przyciski) → strona przechodzi na dawny start (`ctx.padla`), bez nakładki błędów. */
  const padla = (e, gdzie) => { if (typeof ctx.padla === 'function') ctx.padla(e, gdzie); else console.error(`[start z orbity] ${gdzie}:`, e); };
  const bezpiecznie = (fn, gdzie) => (...a) => { try { return fn(...a); } catch (e) { padla(e, gdzie); return undefined; } };

  // — planeta
  const tP = performance.now();
  const PL = await utworzPlanete({ renderer, dpr, poLocie: !!ladowisko, postep: (t) => ctx.kurtyna(t) });
  const { body, kam, rKm } = PL;
  ctx.kurtyna('kompilacja shaderów planety…');
  await PL.rozgrzej();
  const czasy = { planetaMs: Math.round(performance.now() - tP), ...PL.czasy };

  // — stan przebiegu
  const S = {
    tryb: ladowisko ? 'przygotowanie' : 'orbita', miasto: false, wybrane: null, mapa: null, mapaN: 0, zadanie: 0, lot: null, mgl: null, ladowanie: null, powrot: null,
    wyladowano: false, poczatek: null, pozaCiecia: null, kandIdx: -1, sync0: 0, czekaNaMape: false, odslonieta: false
  };
  // planeta: najlepsze miejsce w dzień (słońce 34° nad nim), kamera nad nim z daleka
  const K0 = PL.kandydaci[0];
  if (K0) PL.ustawObrot(obrotDlaPory(K0.dir, K.slonceDzien));
  {
    const p = K0 ? PL.doSwiata(K0.dir) : new THREE.Vector3(0, 0, 1);
    const pod = p.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.35).normalize();
    PL.orbitaNaPunkt(p, 1.9, pod);
    PL.orb.px = 0.12; PL.orb.py = 0.05;
    PL.ustawTrybKamery('orbita');
  }

  // — worker mapy terenu
  const worker = new Worker(new URL('./terenMiejsca.worker.js', import.meta.url), { type: 'module' });
  // Po locie mapa powstaje równolegle z rozgrzewką budowy. Spływ zostaje
  // też na stronie dla orbity. Tekstura GPU nie jest częścią wiadomości.
  let zakonczMape;
  const terenGotowy = ladowisko ? new Promise(resolve => { zakonczMape = resolve; }) : null;
  function bladMapy(e) {
    if (!ladowisko) return padla(e, 'mapa terenu');
    S.bladMapy = e;
    worker.terminate();
    zakonczMape();
  }
  worker.onmessage = bezpiecznie((ev) => {
    const m = ev.data;
    if (m.error && m.id === S.zadanie) return bladMapy(new Error(m.error));
    if (m.miejsce) S.wybrane = { miejsce: m.miejsce, dir: m.miejsce.dir, zadanie: m.id, mapy: [] };
    if (!S.wybrane || m.id !== S.wybrane.zadanie) return;
    const mapa = { n: m.n, cellM: m.cellM, extentKm: m.extentKm, veg: m.veg, river: m.river, srednia: m.srednia, srodek: m.srodek, ms: m.ms,
      albedo: new Uint8Array(m.albedo), pokrycie: new Uint8Array(m.pokrycie), cover: new Uint8Array(m.cover), height: new Float32Array(m.height) };
    S.wybrane.mapy.push({ n: m.n, ms: m.ms });
    if (!S.wybrane.srodek) S.wybrane.srodek = m.srodek;
    // ostrzejsza mapa zastępuje mniejszą; mniejsza nie zastępuje ostrzejszej
    if (!S.mapa || m.n > S.mapa.n) {
      S.mapa = mapa;
      if (S.wyladowano || S.tryb === 'ladowanie') zastosujMape();
    }
    if (ladowisko) {
      worker.terminate();
      zakonczMape();
    } else if (m.n < 2048) worker.postMessage({ id: S.wybrane.zadanie, opts: { ...S.wybrane.miejsce.map, size: 2048 }, srodek: S.wybrane.srodek });
    odswiezPanel();
  }, 'mapa terenu');
  worker.onerror = (e) => bladMapy(new Error(e?.message || 'worker mapy terenu'));
  if (ladowisko) {
    const { width, height, data, heightM, temp, moist } = PL.baked.drainage;
    worker.postMessage({ id: ++S.zadanie, ladowisko, R: rKm * 1000, splyw: { width, height, data, heightM, temp, moist } });
  }

  // — wybór miejsca
  function opisMiejsca(p) {
    const lat = `${Math.abs(p.latDeg).toFixed(0)}° ${p.latDeg >= 0 ? 'N' : 'S'}`;
    if (p.skan) return `<b>${p.biome}</b> · ${p.heightM} m n.p.m. · ${lat} · ${Math.abs(p.skan.lon / DEG).toFixed(4)}° ${p.skan.lon >= 0 ? 'E' : 'W'}`;
    const rz = p.river ? `${RZEKI[p.map.river] || 'rzeka'}, koryto ${p.map.riverWidthM} m` : 'bez większej rzeki';
    return `<b>${p.biome}</b>${p.supported ? '' : ' (biom bez własnej mapy — teren jak las)'} · ${rz} · ${Math.max(0, p.heightM)} m n.p.m. · ${lat}`;
  }
  function wybierz(dir) {
    if (S.tryb !== 'orbita' || S.wyladowano || !dir) return null;
    const p = describePlace(PL.baked, dir);
    if (!p.ok) { stan(p.reason === 'morze' ? 'To otwarte morze — wskaż ląd.' : `Tu nie da się lądować: ${p.reason}.`); return p; }
    S.wybrane = { miejsce: p, dir: p.dir, zadanie: ++S.zadanie, srodek: null, mapy: [], t0: performance.now() };
    S.mapa = null;
    worker.postMessage({ id: S.wybrane.zadanie, opts: { ...p.map, size: 1024 } });
    stan('Miejsce wybrane — liczę teren miejsca…');
    odswiezPanel();
    return p;
  }
  function odswiezPanel() {
    const w = S.wybrane;
    const opis = $('o-opis');
    if (S.wyladowano) opis.innerHTML = `Miasto stoi tutaj: ${w ? opisMiejsca(w.miejsce) : ''}. Ślad miasta widać na planecie — przybliż kółkiem.`;
    else if (w) opis.innerHTML = `Wybrane: ${opisMiejsca(w.miejsce)}${S.mapa ? ` · teren ${S.mapa.extentKm} × ${S.mapa.extentKm} km gotowy` : ' · liczę teren…'}`;
    $('o-laduj').disabled = !(w && S.miasto && !S.wyladowano);
    $('o-laduj').textContent = !S.miasto ? 'Ląduj tutaj (przygotowuję budowę…)' : 'Ląduj tutaj';
    $('o-laduj').style.display = S.wyladowano ? 'none' : '';
    $('o-wroc').style.display = S.wyladowano ? '' : 'none';
    $('o-nastepne').style.display = S.wyladowano ? 'none' : '';
  }
  PL.podlaczWejscie(wejscie, { klik: bezpiecznie((dir) => wybierz(dir), 'wybór miejsca') });
  $('o-laduj').addEventListener('click', bezpiecznie((e) => { e.currentTarget.blur(); laduj(); }, 'lądowanie'));
  $('o-wroc').addEventListener('click', bezpiecznie((e) => { e.currentTarget.blur(); wrocDoBudowy(); }, 'powrót do budowy'));
  pominEl.addEventListener('click', bezpiecznie((e) => { e.currentTarget.blur(); pomin(); }, 'pomiń'));
  $('o-nastepne').addEventListener('click', bezpiecznie((e) => { e.currentTarget.blur(); nastepneMiejsce(); }, 'następne miejsce'));
  const przyciskStartu = (b) => b.addEventListener('click', (e) => {
    e.currentTarget.blur();
    const a = new URL(location.href);
    a.searchParams.set('start', 'dawny');
    location.assign(a.toString());
  });

  // znaczniki podpowiedzi (DOM, rzutowane co klatkę)
  const znaki = PL.kandydaci.map((k, i) => {
    const z = document.createElement('div');
    z.className = 'znak';
    z.textContent = String(i + 1);
    z.title = 'Dobre miejsce — klik: wybór';
    z.addEventListener('click', bezpiecznie(() => { const p = wybierz(k.dir); if (p?.ok) S.kandIdx = i; }, 'wybór miejsca'));
    znakiEl.appendChild(z);
    return { z, k };
  });
  const znakWybrany = document.createElement('div');
  znakWybrany.className = 'znak wybrane';
  znakWybrany.textContent = '◆';
  znakiEl.appendChild(znakWybrany);
  const etykieta = document.createElement('div');
  etykieta.className = 'etykieta';
  znakiEl.appendChild(etykieta);
  function rzutujZnaki() {
    for (const { z, k } of znaki) {
      const e = PL.naEkran(k.dir);
      z.style.display = e.widac && !S.wyladowano ? '' : 'none';
      if (e.widac) { z.style.left = `${e.x}px`; z.style.top = `${e.y}px`; }
    }
    const w = S.wybrane;
    if (w) {
      const e = PL.naEkran(S.poczatek || w.dir);
      znakWybrany.style.display = e.widac ? '' : 'none';
      znakWybrany.className = `znak wybrane${S.wyladowano ? ' miasto' : ''}`;
      etykieta.style.display = e.widac ? '' : 'none';
      etykieta.textContent = S.wyladowano ? 'Twoje miasto' : 'Miejsce lądowania';
      if (e.widac) { znakWybrany.style.left = etykieta.style.left = `${e.x}px`; znakWybrany.style.top = etykieta.style.top = `${e.y}px`; }
    } else { znakWybrany.style.display = 'none'; etykieta.style.display = 'none'; }
  }
  function nastepneMiejsce() {
    if (!PL.kandydaci.length || S.tryb !== 'orbita') return;
    S.kandIdx = (S.kandIdx + 1) % PL.kandydaci.length;
    const k = PL.kandydaci[S.kandIdx];
    const p = PL.doSwiata(k.dir);
    const pod = p.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.12).normalize();
    PL.orbitaNaPunkt(p, Math.min(PL.orb.dist, 1.35), pod);
    wybierz(k.dir);
  }

  // ------------------------------------------------------------------------------------------------ teren miejsca

  /** Środek miasta na planecie (kierunek, układ planety) z mapy i miejsca. */
  function kierunekMiasta() {
    const w = S.wybrane, m = S.mapa;
    if (!w) return null;
    if (!m || !w.srodek) return w.dir;
    const L = m.n * m.cellM;
    return przesunKierunek(w.dir, w.srodek.mx - L / 2, L / 2 - w.srodek.my, rKm);
  }
  /** Mapa miejsca na gruncie strony, las strony z mapy, barwy nieba i horyzontu z planety. */
  function zastosujMape() {
    const m = S.mapa, w = S.wybrane;
    if (!m || !w) return;
    const srodek = w.srodek || m.srodek;
    const geo = mapaWMiescie({ n: m.n, cellM: m.cellM, cover: m.cover, height: m.height, pokrycie: ladowisko && m.pokrycie }, srodek, { typLasu: typLasuRoslinnosci(m.veg), cytadela: ctx.miasto().stan.cytadela, ziarno: w.miejsce.map.seed });
    ctx.teren.ustawMape({ albedo: m.albedo, pokrycie: m.pokrycie, n: m.n, cellM: m.cellM, x0: geo.x0, yG: geo.yG, srednia: m.srednia });
    ctx.teren.wlacz(true);
    const t0 = performance.now();
    ctx.pokrycieTerenu(geo.pokrycie);
    S.pokrycieMs = Math.round(performance.now() - t0);
    S.geo = geo;
    S.nieboKolory = koloryNieba(m.srednia);
    ustawNieboPlanety(ctx.pora() === 'noc');
  }
  /** Barwy nieba trybu 3D z planety (`koloryNiebaPlanety` — czysty moduł). */
  const koloryNieba = (srednia) => koloryNiebaPlanety(PL.spec.haze?.color, PL.spec.halo?.color, srednia);
  /**
   * Po każdej zmianie pory na stronie (`ustawPore` → `niebo.ustawPore`): dzień — barwy z planety, noc — ich ciemny odcień.
   * Strona woła to także przy rozgrzewce, zanim kontekst dostanie niebo i zanim jest mapa miejsca — wtedy nic nie robi.
   */
  function ustawNieboPlanety(noc) {
    const C = S.nieboKolory;
    if (!C) return false;
    const B = barwyNieba(C, noc);
    const U = ctx.niebo?.U;
    if (U) { U.uZenit.value.setRGB(...B.zenit); U.uHoryzont.value.setRGB(...B.horyzont); U.uSpod.value.setRGB(...B.spod); }
    mgielka.style.background = cssPoTonach(B.mgielka, 1.15);
    return !!U;
  }
  /**
   * Niebo z wysokości kamery (wejście w atmosferę, dzień): od ~6 km zenit ciemnieje ku czerni kosmosu, horyzont zostaje
   * cienkim pasem mgiełki (granat). Nocą i przy gruncie — barwy dnia / nocy z `ustawNieboPlanety`.
   */
  function nieboWysokosc(hKam) {
    const C = S.nieboKolory, U = ctx.niebo?.U;
    if (!C || !U || ctx.pora() === 'noc') return;
    const f = Math.max(0, Math.min(1, (hKam - 6000) / 26000)), g = f * f * (3 - 2 * f);
    U.uZenit.value.setRGB(C.zenit[0] * (1 - g) + 0.0012 * g, C.zenit[1] * (1 - g) + 0.0024 * g, C.zenit[2] * (1 - g) + 0.008 * g);
    // horyzont (= barwa mgły) zostaje jasnym pasem mgiełki; pod horyzontem wysoko — ta sama barwa (bez szwu na brzegu
    // dalekiego gruntu, który mgła zakrywa)
    U.uHoryzont.value.setRGB(C.horyzont[0] * (1 - 0.15 * g), C.horyzont[1] * (1 - 0.1 * g), C.horyzont[2]);
    const sp = Math.max(0, Math.min(1, (hKam - 2500) / 6000));
    U.uSpod.value.setRGB(C.spod[0] * (1 - sp) + U.uHoryzont.value.r * sp, C.spod[1] * (1 - sp) + U.uHoryzont.value.g * sp, C.spod[2] * (1 - sp) + U.uHoryzont.value.b * sp);
  }
  /** Barwa mgiełki przejścia scen: horyzont nieba miejsca w porze, którą miasto będzie miało (słońce w miejscu). */
  function kolorMgielki(noc = null) {
    if (!S.nieboKolory && S.mapa) S.nieboKolory = koloryNieba(S.mapa.srednia);
    const C = S.nieboKolory || koloryNieba(null);
    if (noc === null) {
      const dw = PL.doSwiata(kierunekMiasta());
      noc = slonceWMiejscu([dw.x, dw.y, dw.z], [PL.slonce.x, PL.slonce.y, PL.slonce.z]).el < K.nocPonizej;
    }
    mgielka.style.background = cssPoTonach(barwyNieba(C, noc).mgielka, 1.15);
  }
  /** Słońce w miejscu miasta (z obrotu planety): kierunek sceny miasta; zwraca { az, el, noc }. */
  function slonceMiasta() {
    if (ladowisko) {
      const [x, y, z] = SLONCE_LADOWISKA;
      const az = Math.atan2(y, x) / DEG, el = Math.atan2(z, Math.sqrt(x * x + y * y)) / DEG;
      ctx.ustawSlonce(az, el);
      return { az, el, noc: ctx.pora() === 'noc' };
    }
    const d = kierunekMiasta();
    const dw = PL.doSwiata(d);
    const s = slonceWMiejscu([dw.x, dw.y, dw.z], [PL.slonce.x, PL.slonce.y, PL.slonce.z]);
    const noc = s.el < K.nocPonizej;
    ctx.ustawSlonce(s.az, noc ? K.slonceDzien : Math.max(3, s.el));
    return { ...s, noc };
  }

  // ------------------------------------------------------------------------------------------------ pozy kamery planety

  /** Poza kamery planety odpowiadająca kamerze 3D miasta (cel = środek miasta, odległość `dM` [m], kąt `elDeg`, kurs). */
  function pozaNadMiastem(dM, elDeg, kurs) {
    const d = kierunekMiasta();
    const p = PL.doSwiata(d);
    const { gora, wschod, polnoc } = ukladMiejsca([p.x, p.y, p.z]);
    const D = dM / (rKm * 1000), c = Math.cos(elDeg * DEG) * D, h = Math.sin(elDeg * DEG) * D;
    const f0 = Math.cos(kurs), f1 = Math.sin(kurs);
    const pos = new THREE.Vector3(
      p.x - (wschod[0] * f0 + polnoc[0] * f1) * c + gora[0] * h,
      p.y - (wschod[1] * f0 + polnoc[1] * f1) * c + gora[1] * h,
      p.z - (wschod[2] * f0 + polnoc[2] * f1) * c + gora[2] * h);
    return { pos, cel: p.clone(), gora: new THREE.Vector3(gora[0], gora[1], gora[2]) };
  }
  /** Punkt `h` metrów nad środkiem miasta (świat, R). */
  function nadMiastem(hM) {
    const p = PL.doSwiata(kierunekMiasta());
    return p.multiplyScalar(1 + hM / (rKm * 1000));
  }
  /**
   * Lot kamery planety: z pozy A do B w czasie `czas` — kierunek kamery od środka planety po łuku (slerp), wysokość nad
   * gruntem w skali logarytmicznej, cel kadru i pion przechodzą płynnie (cel szybciej — kamera od razu „patrzy” na miejsce).
   */
  function lotKamery(A, B, czas) {
    const hA = Math.max(1e-6, A.pos.length() - 1), hB = Math.max(1e-6, B.pos.length() - 1);
    return { A, B, czas, hA, hB, dA: A.pos.clone().normalize(), dB: B.pos.clone().normalize(), t: 0 };
  }
  const _q = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _v = new THREE.Vector3();
  function krokLotu(L, dt, celSzybciej = 1.6) {
    L.t = Math.min(L.czas, L.t + dt);
    const u = L.t / L.czas, s = ease(u);
    _qa.setFromUnitVectors(L.dA, L.dB);
    _q.identity().slerp(_qa, s);
    _v.copy(L.dA).applyQuaternion(_q);
    const h = Math.exp(lerp(Math.log(L.hA), Math.log(L.hB), ease(Math.pow(u, 0.85))));
    PL.lot.pos.copy(_v).multiplyScalar(1 + h);
    PL.lot.cel.copy(L.A.cel).lerp(L.B.cel, ease(u * celSzybciej));
    PL.lot.gora.copy(L.A.gora).lerp(L.B.gora, s).normalize();
    return u >= 1;
  }

  // ------------------------------------------------------------------------------------------------ zejście i lądowanie

  function ustawTrybDom(t) {
    document.body.classList.toggle('tryb-orbita', t === 'orbita');
    document.body.classList.toggle('tryb-lot', t === 'zejscie' || t === 'ladowanie' || t === 'powrot');
    PL.wejscieAktywne = t === 'orbita';
  }
  function laduj() {
    if (S.tryb !== 'orbita' || !S.wybrane || !S.miasto || S.wyladowano) return false;
    S.tryb = 'zejscie';
    ustawTrybDom('zejscie');
    stan('Cytadela schodzi z orbity…');
    const A = PL.poza();
    const B = pozaNadMiastem(K.dCiecia, K.el, Math.PI / 2);
    const dek = Math.log10(Math.max(1, (A.pos.length() - 1) / (B.pos.length() - 1)));
    S.lot = lotKamery(A, B, K.lotS + K.lotNaDekade * dek);
    S.lot.hZnak0 = Math.max(LADOWANIE.H0 * 4, 0.5 * (A.pos.length() - 1) * rKm * 1000);
    S.lot.cel = 'miasto';
    PL.ustawTrybKamery('lot');
    S.czasyZejscia = { start: performance.now() };
    S.sync0 = ctx.syncPipeline();
    kolorMgielki();
    return true;
  }
  function wrocDoBudowy() {
    if (S.tryb !== 'orbita' || !S.wyladowano) return;
    S.tryb = 'zejscie';
    ustawTrybDom('zejscie');
    stan('Zejście nad miasto…');
    const A = PL.poza();
    const B = pozaNadMiastem(K.dCiecia, K.el, Math.PI / 2);
    const dek = Math.log10(Math.max(1, (A.pos.length() - 1) / (B.pos.length() - 1)));
    S.lot = lotKamery(A, B, K.lotS + K.lotNaDekade * dek);
    S.lot.cel = 'powrot-do-budowy';
    PL.ustawTrybKamery('lot');
    PL.ustawZnacznik(null);
    S.czasyZejscia = { start: performance.now() };
    S.sync0 = ctx.syncPipeline();
    kolorMgielki();
  }
  /** Mgiełka: narastanie (`do` 1) albo zanik (0) w `s` s; `potem` po końcu. */
  function mgla(doW, s, potem = null) { S.mgl = { od: Number(mgielka.style.opacity) || 0, do: doW, s, t: 0, potem }; }
  function krokMgly(dt) {
    const M = S.mgl;
    if (!M) return;
    M.t += dt;
    const u = Math.min(1, M.t / M.s);
    mgielka.style.opacity = String(lerp(M.od, M.do, ease(u)));
    if (u >= 1) { S.mgl = null; if (M.potem) M.potem(); }
  }
  /** Przełączenie planeta → miasto (pod mgiełką): teren, słońce, pora, kamera 3D w pozie cięcia; lądowanie albo powrót. */
  function cieciePlanetaMiasto() {
    if (!S.mapa) { S.czekaNaMape = true; stan('Teren miejsca jeszcze się liczy…'); return; }
    S.czekaNaMape = false;
    const z0 = performance.now();
    if (!S.wyladowano) zastosujMape();
    const sl = slonceMiasta();
    ctx.ustawPore(sl.noc ? 'noc' : 'dzien');
    ctx.lad?.ustawJasnosc(sl.noc ? 0.1 : 1);
    if (ctx.ham) {
      ctx.ham.ustawJasnosc(sl.noc ? 0.12 : 1);
      const sr = S.mapa?.srednia || [0.06, 0.07, 0.05];
      // pył: barwa gruntu miejsca w stronę suchego piasku (pył wzbity z gleby jest jaśniejszy i cieplejszy niż las)
      ctx.ham.ustawBarwePylu([0.4 * Math.min(0.5, sr[0] * 2.6) + 0.6 * 0.27, 0.4 * Math.min(0.5, sr[1] * 2.3) + 0.6 * 0.235, 0.4 * Math.min(0.5, sr[2] * 2.2) + 0.6 * 0.18]);
    }
    S.poczatek = kierunekMiasta();
    const W = ctx.widok, c = ctx.miasto().stan.cytadela;
    ctx.przelaczKamere('swobodna', false);
    ctx.kameraLotu(true);
    W.kurs = Math.PI / 2;
    if (S.lot.cel === 'miasto' && ctx.model) {
      // MODEL (Iglica): statek w górze w pozie LOT (klapy otwarte, stopy schowane, wrota zamknięte), reżyseria faz 6–8
      W.x = c.x; W.y = c.y;
      ctx.k3.st.el = K.el; ctx.k3.st.d = 3000;
      ctx.model.grupa.visible = true;
      ctx.model.ustawPoze({ klapy: 1, stopy: 0, wrota: 0, korona: 1 });
      ctx.teren.ukryjPoczatki(c.x, c.y, LADOWANIE.drogiR[0], true);
      S.drkWidac = ctx.drk.grupa.visible;
      ctx.drk.grupa.visible = false;
      ctx.narzedzie('widok');
      // (sama KOŃCÓWKA: hamowanie z góry z ukosa → przyziemienie → finał; wejście w atmosferę odłożone — `atmosfera: false`)
      S.ladowanie = { t: 0, faza: 'spadek', model: utworzLadowanieModelu({ c, atmosfera: false }), doStartu: null };
      S.tryb = 'ladowanie';
      krokLadowaniaModelu(0);
    } else if (S.lot.cel === 'miasto') {
      W.x = c.x; W.y = c.y;
      ctx.k3.st.el = K.el; ctx.k3.st.d = K.dCiecia;
      ctx.lad.start();
      ctx.teren.ukryjPoczatki(c.x, c.y, LADOWANIE.drogiR[0], true);
      S.drkWidac = ctx.drk.grupa.visible;   // (wzrost „od razu” — drukarek nie ma)
      ctx.drk.grupa.visible = false;
      ctx.narzedzie('widok');
      S.ladowanie = { t: 0, faza: 'opada', doStartu: null };
      S.tryb = 'ladowanie';
    } else {
      // powrót do budowy: kamera z pozy cięcia do zapamiętanego kadru budowy
      // (poza cięcia: nad cytadelą — tak stała kamera planety)
      const P0 = S.kadrBudowy || { x: c.x, y: c.y, el: 32, d: 1150, kurs: Math.PI / 2 };
      W.x = c.x; W.y = c.y;
      ctx.k3.st.el = K.el; ctx.k3.st.d = K.dCiecia;
      S.ladowanie = { t: 0, faza: 'koniec', doStartu: { t: 0, od: { x: c.x, y: c.y, el: K.el, d: K.dCiecia, kurs: Math.PI / 2 }, cel: P0, s: 2.2 } };
      S.tryb = 'ladowanie';
    }
    ctx.przygotujLas();
    ctx.ustawKamere();
    ctx.cienKlatki(3);
    S.czasyZejscia.ciecieMs = Math.round(performance.now() - z0);
    S.czasyZejscia.doCieciaMs = Math.round(performance.now() - S.czasyZejscia.start);
    mgla(0, K.mgielkaZanikS);
  }
  /**
   * Krok lądowania MODELEM (fazy 6–8, `ladowanieModelu.js`): statek (wysokość, przechył, poza części), silniki i pył,
   * pas początków dróg, kamera ujęć z drganiami (`ctx.kameraWprost`), poziom szczegółu modelu; na końcu cięcie
   * do kadru startowego budowy.
   */
  function krokLadowaniaModelu(dt) {
    const L = S.ladowanie, c = ctx.miasto().stan.cytadela, M = ctx.model;
    if (!S.pauzaLadowania) L.t += dt;
    const r = L.model.klatka(L.t);
    L.faza = r.faza;
    L.ujecie = r.ujecie;
    M.grupa.position.set(c.x, c.y, r.h);
    M.grupa.rotation.set(r.przechyl[0], r.przechyl[1], 0);
    M.ustawPoze(r.poza);
    M.U.uSilniki.value = Math.min(1.2, r.ham);
    M.U.uOslona.value = r.oslona;
    M.grupa.updateMatrixWorld(true);
    ctx.ham.klatka({ ham: r.ham, nap: r.nap, pyl: r.pyl, pylR: r.pylR, ziemia: r.ziemia, czas: L.t, wys: r.h });
    if (r.drogi != null) ctx.teren.ukryjPoczatki(c.x, c.y, r.drogi, true);
    else ctx.teren.ukryjPoczatki(0, 0, 0, false);
    ctx.teren.spalenie(c.x, c.y, L.model.L.spalony, r.spalenie);
    ctx.cienKlatki(1);
    const k = r.kamera;
    ctx.kameraWprost(k.pos, k.cel, k.fov, k.mgla);
    if (ctx.atm) {
      if (!L.koncowki) L.koncowki = M.koncowkiKlap();
      ctx.atm.klatka({ plazma: r.plazma, iskry: r.iskry, smugi: r.smugi, chmury: r.chmury, czas: L.t, koncowki: L.koncowki,
        kamera: { x: k.pos[0], y: k.pos[1] }, slonce: ctx.pora() === 'noc' ? 0.08 : 1 });
    }
    ctx.fala?.(r.fala, c);
    nieboWysokosc(k.pos[2]);
    const odl = Math.hypot(k.pos[0] - c.x, k.pos[1] - c.y, k.pos[2] - r.h - 150);
    M.ustawLod(M.dysze.wysokoscLot * innerHeight * (ctx.dpr || 1) / (2 * odl * Math.tan(k.fov * DEG / 2)));
    if (r.przyziemienie) {
      ctx.drk.grupa.visible = S.drkWidac !== false;
      stan('Cytadela wylądowała.');
      S.czasyZejscia.przyziemienieMs = Math.round(performance.now() - S.czasyZejscia.start);
    }
    if (L.t >= L.model.czas) {
      // Cięcie do wspólnego kadru budowy. Bramy cytadeli nad panelem drogi.
      M.grupa.position.set(c.x, c.y, 0); M.grupa.rotation.set(0, 0, 0);
      M.ustawPoze({ klapy: 0, stopy: 1, wrota: 1, korona: 0 });
      M.U.uSilniki.value = 0;
      M.U.uOslona.value = 0;
      ctx.ham.klatka({});
      ctx.atm?.klatka({});
      ctx.fala?.(null, c);
      ctx.teren.spalenie(c.x, c.y, L.model.L.spalony, 1);
      ctx.ustawPore(ctx.pora());
      ctx.teren.ukryjPoczatki(0, 0, 0, false);
      const W = ctx.widok, k3 = ctx.k3;
      W.kurs = Math.PI / 2;
      W.x = c.x; W.y = c.y + ctx.KAMERA3D.celStartu;
      k3.st.el = ctx.KAMERA3D.el; k3.st.d = ctx.KAMERA3D.d; k3.st.fov = ctx.KAMERA3D.fov;
      wejdzDoBudowy();
    }
  }
  /** Krok lądowania (scena miasta): wieża, efekty, pas początków dróg, kamera; potem przejście do kadru startowego. */
  function krokLadowania(dt) {
    if (S.ladowanie?.model) { krokLadowaniaModelu(dt); return; }
    const L = S.ladowanie, W = ctx.widok, k3 = ctx.k3, c = ctx.miasto().stan.cytadela;
    if (L.faza !== 'koniec') {
      L.t += dt;
      const r = ctx.lad.klatka(L.t);
      L.faza = r.faza;
      if (r.drogi != null) ctx.teren.ukryjPoczatki(c.x, c.y, r.drogi, true);
      else ctx.teren.ukryjPoczatki(0, 0, 0, false);
      if (r.faza === 'opada') ctx.cienKlatki(1);
      // kamera: zjazd z odległości cięcia do `dLadowania` w czasie opadania (wolniej przy końcu), cel — cytadela
      const u = Math.min(1, L.t / (LADOWANIE.czas * 0.97));
      k3.st.d = Math.exp(lerp(Math.log(K.dCiecia), Math.log(K.dLadowania), 1 - Math.pow(1 - u, 2.2)));
      k3.st.el = K.el;
      W.x = c.x; W.y = c.y;
      if (r.faza === 'przyziemienie' && !L.przyziemione) {
        L.przyziemione = true;
        ctx.drk.grupa.visible = S.drkWidac !== false;
        stan('Cytadela wylądowała.');
        S.czasyZejscia.przyziemienieMs = Math.round(performance.now() - S.czasyZejscia.start);
      }
      if (r.faza === 'koniec') {
        ctx.teren.ukryjPoczatki(0, 0, 0, false);
        const f = [Math.cos(W.kurs), Math.sin(W.kurs)];
        L.doStartu = { t: 0, od: { x: W.x, y: W.y, el: k3.st.el, d: k3.st.d, kurs: W.kurs }, cel: { x: c.x + f[0] * ctx.KAMERA3D.celStartu, y: c.y + f[1] * ctx.KAMERA3D.celStartu, el: ctx.KAMERA3D.el, d: ctx.KAMERA3D.d, kurs: W.kurs }, s: K.doStartuS };
      }
    }
    if (L.doStartu) {
      const D = L.doStartu;
      D.t += dt;
      const s = ease(D.t / D.s);
      W.x = lerp(D.od.x, D.cel.x, s); W.y = lerp(D.od.y, D.cel.y, s);
      k3.st.el = lerp(D.od.el, D.cel.el, s);
      k3.st.d = Math.exp(lerp(Math.log(D.od.d), Math.log(D.cel.d), s));
      W.kurs = lerp(D.od.kurs, D.cel.kurs, s);
      if (D.t >= D.s) wejdzDoBudowy();
    }
    ctx.ustawKamere();
  }
  function wejdzDoBudowy() {
    S.ladowanie = null;
    ctx.kameraLotu(false);
    ctx.ustawKamere();
    S.tryb = 'budowa';
    ustawTrybDom('budowa');
    if (!S.wyladowano) {
      S.wyladowano = true;
      ctx.narzedzie('droga', { klasa: 'ulica', ksztalt: 'prosta' });
      ctx.pokazStan('Cytadela wylądowała na planecie — prowadź drogi od czterech bram (koniec krótkiego początku drogi przy każdej bramie).');
      S.czasyZejscia.budowaMs = Math.round(performance.now() - S.czasyZejscia.start);
    } else {
      ctx.narzedzie(S.narzedziePrzed || 'droga');
      ctx.pokazStan('Z powrotem nad miastem.');
    }
    S.syncZejscia = ctx.syncPipeline() - S.sync0;
    odswiezPanel();
  }

  // ------------------------------------------------------------------------------------------------ powrót na orbitę

  function naOrbite() {
    if (S.tryb !== 'budowa' || !S.wyladowano) return false;
    ctx.zamknijPodglad();
    const W = ctx.widok, k3 = ctx.k3;
    S.kadrBudowy = { x: W.x, y: W.y, el: k3.st.el, d: k3.st.d, kurs: W.kurs };
    S.narzedziePrzed = ctx.narzedzieTeraz();
    if (ctx.trybKamery() !== 'swobodna') ctx.przelaczKamere('swobodna', false);
    ctx.kameraLotu(true);
    ctx.narzedzie('widok');
    S.tryb = 'powrot';
    ustawTrybDom('powrot');
    stan('Odlot na orbitę…');
    S.powrot = { t: 0, faza: 'miasto', od: { el: k3.st.el, d: k3.st.d, kurs: W.kurs, x: W.x, y: W.y } };
    S.czasyPowrotu = { start: performance.now() };
    S.sync0 = ctx.syncPipeline();
    kolorMgielki(ctx.pora() === 'noc');
    return true;
  }
  function krokPowrotu(dt) {
    const R = S.powrot, W = ctx.widok, k3 = ctx.k3, c = ctx.miasto().stan.cytadela;
    if (R.faza === 'miasto') {
      R.t += dt;
      const s = ease(R.t / K.wznoszenieS);
      k3.st.d = Math.exp(lerp(Math.log(R.od.d), Math.log(K.dCiecia), s));
      k3.st.el = lerp(R.od.el, K.el, s);
      W.kurs = lerp(R.od.kurs, Math.round((R.od.kurs - Math.PI / 2) / (2 * Math.PI)) * 2 * Math.PI + Math.PI / 2, s);
      W.x = lerp(R.od.x, c.x, s); W.y = lerp(R.od.y, c.y, s);
      ctx.ustawKamere();
      if (R.t >= K.wznoszenieS - K.mgielkaS && !R.mgla) { R.mgla = true; mgla(1, K.mgielkaS, () => { R.faza = 'ciecie'; }); }
      return;
    }
    if (R.faza === 'ciecie') {
      const z0 = performance.now();
      // planeta: pora miasta (dzień — słońce 34° nad miastem, noc — 30° pod horyzontem), jeśli dziś jest inna
      const d = kierunekMiasta();
      const sl = slonceWMiejscu([PL.doSwiata(d).x, PL.doSwiata(d).y, PL.doSwiata(d).z], [PL.slonce.x, PL.slonce.y, PL.slonce.z]);
      const noc = ctx.pora() === 'noc';
      if (noc !== (sl.el < K.nocPonizej)) PL.ustawObrot(obrotDlaPory(d, noc ? K.slonceNoc : K.slonceDzien));
      // ślad miasta ze stanu budowy
      const st = ctx.miasto().stan;
      PL.slad.ustaw(d, PL.slad.polKmDla(st));
      PL.slad.rysuj(st, ctx.typStrefy);
      PL.slad.pokaz(true);
      // kamera planety: ta sama poza co kamera miasta, lot na orbitę nad miastem (ukośnie, miasto w kadrze)
      const A = pozaNadMiastem(K.dCiecia, K.el, Math.PI / 2);
      const p = PL.doSwiata(d);
      const pod = p.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.03).normalize();
      const zap = { ...PL.orb };
      PL.orbitaNaPunkt(p, K.orbitaPowrotu, pod);
      const B = PL.pozaOrbity({});
      R.orbita = { ...PL.orb };
      Object.assign(PL.orb, zap);
      S.lot = lotKamery(A, B, 3.2);
      PL.lot.pos.copy(A.pos); PL.lot.cel.copy(A.cel); PL.lot.gora.copy(A.gora);
      PL.ustawTrybKamery('lot');
      S.tryb = 'powrot';
      R.faza = 'planeta';
      S.czasyPowrotu.ciecieMs = Math.round(performance.now() - z0);
      mgla(0, K.mgielkaZanikS);
      return;
    }
    if (R.faza === 'planeta') {
      if (krokLotu(S.lot, dt, 1)) {
        Object.assign(PL.orb, R.orbita);
        PL.ustawTrybKamery('orbita');
        S.powrot = null;
        S.tryb = 'orbita';
        ustawTrybDom('orbita');
        stan('Orbita — ślad miasta na planecie. „Wróć do budowy” — zejście nad miasto.');
        S.czasyPowrotu.orbitaMs = Math.round(performance.now() - S.czasyPowrotu.start);
        S.syncPowrotu = ctx.syncPipeline() - S.sync0;
        odswiezPanel();
      }
    }
  }

  /** „Pomiń”: zejście — do cięcia scen, lądowanie — do kadru budowy, powrót — na orbitę. */
  function pomin() {
    if (S.tryb === 'zejscie' && S.lot && !S.czekaNaMape) { S.lot.t = Math.max(S.lot.t, S.lot.czas - K.mgielkaS); return true; }
    if (S.tryb === 'ladowanie' && S.ladowanie) {
      const L = S.ladowanie;
      S.pauzaLadowania = false;
      if (L.model) { L.t = L.model.czas; return true; }
      if (L.doStartu) { L.doStartu.t = L.doStartu.s; return true; }
      L.t = 1e3;
      return true;
    }
    if (S.tryb === 'powrot' && S.powrot) {
      if (S.powrot.faza === 'miasto') S.powrot.t = Math.max(S.powrot.t, K.wznoszenieS - K.mgielkaS);
      else if (S.powrot.faza === 'planeta' && S.lot) S.lot.t = S.lot.czas;
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------------------------------------ klatka

  /** Krok przebiegu przed klatką strony (kamera miasta, lądowanie, powrót, mgiełka). */
  function przedKlatka(t, dt) {
    krokMgly(dt);
    if (S.tryb === 'zejscie' && S.czekaNaMape && S.mapa) cieciePlanetaMiasto();
    if (S.tryb === 'ladowanie' && S.ladowanie) krokLadowania(dt);
    if (S.tryb === 'powrot' && S.powrot && S.powrot.faza !== 'planeta') krokPowrotu(dt);
  }
  /** Klatka planety (tryby orbity i lotu): lot kamery, znacznik cytadeli, znaczniki DOM, rysunek. */
  function klatkaPlanety(dt) {
    if (S.tryb === 'zejscie' && S.lot && !S.czekaNaMape) {
      const koniec = krokLotu(S.lot, dt);
      if (S.lot.cel === 'miasto') {
        // znacznik: cytadela przed kamerą, schodzi do wysokości startu lądowania w scenie miasta
        const u = S.lot.t / S.lot.czas;
        const h = Math.exp(lerp(Math.log(S.lot.hZnak0), Math.log(LADOWANIE.H0 + 16), ease(Math.pow(u, 0.8))));
        PL.ustawZnacznik(nadMiastem(h), 0.8 + 0.4 * u);
      }
      if (S.lot.t >= S.lot.czas - K.mgielkaS && !S.lot.mgla) { S.lot.mgla = true; mgla(1, K.mgielkaS, () => { PL.ustawZnacznik(null); cieciePlanetaMiasto(); }); }
      void koniec;
    }
    if (S.tryb === 'powrot' && S.powrot?.faza === 'planeta') krokPowrotu(dt);
    PL.klatka(dt);
    if (S.tryb === 'orbita') rzutujZnaki();
  }
  const rysujPlanete = () => S.tryb === 'orbita' || S.tryb === 'zejscie' || (S.tryb === 'powrot' && S.powrot?.faza === 'planeta');
  const rysujMiasto = () => !rysujPlanete();

  // pierwsze klatki planety pod kurtyną (pipeline'y postu planety i wypieku okien powstają przy pierwszych rysunkach
  // synchronicznie — nie mogą przyciąć widocznej planety); krok węzłów jak w pętli animacji (pułapka 44)
  {
    const nodes = renderer._nodes;
    for (let i = 0; i < 4; i++) {
      if (nodes?.nodeFrame) { if (renderer.info.autoReset === true) renderer.info.reset(); nodes.nodeFrame.update(); renderer.info.frame = nodes.nodeFrame.frameId; }
      przedKlatka(performance.now(), 1 / 60);
      klatkaPlanety(1 / 60);
      await renderer.backend.device.queue.onSubmittedWorkDone();
    }
  }
  // pętla samej planety do chwili, gdy strona przejmie pętlę (rozgrzewka miasta)
  let tPop = performance.now();
  if (!ladowisko) renderer.setAnimationLoop(() => {
    if (S.zamkniete) return;
    const t = performance.now(), dt = Math.min(0.1, (t - tPop) / 1000);
    tPop = t;
    try { przedKlatka(t, dt); klatkaPlanety(dt); ctx.pomiarGPU?.(); } catch (e) { S.zamkniete = true; padla(e, 'klatka planety'); }
  });
  czasy.widocznaMs = Math.round(performance.now() - T0);
  S.odslonieta = true;
  stan('Wskaż miejsce lądowania na lądzie albo kliknij znacznik podpowiedzi.');
  odswiezPanel();

  const api = {
    PL, S, czasy, wejscie,
    get tryb() { return S.tryb; },
    /** Wybór miejsca: kierunek planety [x, y, z] albo numer podpowiedzi. */
    wybierz: (d) => (Number.isInteger(d) ? (() => { const k = PL.kandydaci[d]; if (!k) return null; S.kandIdx = d; return wybierz(k.dir); })() : wybierz(d)),
    laduj, naOrbite, wrocDoBudowy, nastepneMiejsce, pomin,
    /** Zrzuty sekwencji: lądowanie modelem zatrzymane w chwili `t` [s] (null — wznowienie). */
    czasLadowania(t) {
      if (t === null || t === undefined) { S.pauzaLadowania = false; return null; }
      if (!S.ladowanie?.model) return null;
      S.pauzaLadowania = true;
      S.ladowanie.t = +t;
      return S.ladowanie.t;
    },
    /** Pytanie etapu 2: co jest w punkcie (x, y) miasta (klasa pokrycia, woda, las, wysokość, stok). */
    co: (x, y) => (S.geo ? S.geo.co(x, y) : null),
    stan: () => ({
      tryb: S.tryb, wybrane: S.wybrane ? { dir: S.wybrane.dir, biom: S.wybrane.miejsce.biome, rzeka: S.wybrane.miejsce.map.river, km: S.wybrane.miejsce.map.extentKm, srodek: S.wybrane.srodek, mapy: S.wybrane.mapy } : null,
      mapa: S.mapa ? { n: S.mapa.n, cellM: +S.mapa.cellM.toFixed(2), ms: S.mapa.ms } : null, wyladowano: S.wyladowano, miastoGotowe: S.miasto,
      ladowanie: S.ladowanie ? { t: +S.ladowanie.t.toFixed(2), faza: S.ladowanie.faza, ujecie: S.ladowanie.ujecie ?? null, model: !!S.ladowanie.model } : null, powrot: S.powrot ? S.powrot.faza : null,
      kamera: { orb: { ...PL.orb }, tryb: PL.trybKamery, wysokoscKm: +((kam.position.length() - 1) * rKm).toFixed(2) },
      czasy: { ...czasy, zejscie: S.czasyZejscia || null, powrot: S.czasyPowrotu || null, pokrycieMs: S.pokrycieMs ?? null },
      sync: { zejscie: S.syncZejscia ?? null, powrot: S.syncPowrotu ?? null }, kandydaci: PL.kandydaci.length, slad: PL.slad.stats(), planeta: PL.stat
    }),
    pamiec: () => PL.pamiec()
  };
  return {
    api, terenGotowy, rysujPlanete, rysujMiasto, klatkaPlanety, przedKlatka, ustawNieboPlanety, naOrbite,
    /** Strona budowy gotowa (rozgrzana): „Ląduj tutaj” aktywne. */
    miastoGotowe() {
      S.miasto = true;
      czasy.miastoGotoweMs = Math.round(performance.now() - T0);
      if (!ladowisko) return odswiezPanel();
      if (S.bladMapy) throw S.bladMapy;
      S.czasyZejscia = { start: T0 };
      S.sync0 = ctx.syncPipeline();
      S.poczatek = kierunekMiasta();
      zastosujMape();
      const sl = slonceMiasta();
      PL.ustawObrot(obrotDlaPory(S.poczatek, sl.el));
      ctx.ustawPore('dzien');
      const c = ctx.miasto().stan.cytadela;
      ctx.teren.spalenie(c.x, c.y, LADOWANIE_MODELU.spalony, 1);
      ctx.przygotujLas();
      wejdzDoBudowy();
    },
    /**
     * Zamknięcie przebiegu po błędzie (strona przechodzi na dawny start): bez warstw DOM orbity, worker zatrzymany,
     * pętla planety (jeśli jeszcze rysuje) nic już nie robi. Planeta zostaje w pamięci karty do przeładowania.
     */
    zamknij() {
      S.zamkniete = true;
      try { worker.terminate(); } catch { /* już zatrzymany */ }
      document.body.classList.remove('tryb-orbita', 'tryb-lot');
      for (const e of [wejscie, znakiEl, mgielka, stanEl, panel]) e.remove();
    },
    /** Przycisk „Start” w panelu budowy (to samo przeładowanie). */
    podlaczPrzyciskStartu: przyciskStartu,
    budowa: () => S.tryb === 'budowa'
  };
}
