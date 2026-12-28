// Kolizje w ringu w PRAWDZIWEJ grze: ściany ringu i statki w kanale, klawiszami gracza.
//   node scripts/webgpu/kolizje-ringu.mjs [--okret atlas|supercapital-tn|supercapital-mars|jacht-tn, po przecinku kilka po kolei w jednym Chrome; okręt spoza F2 „Okręt gracza” (np. iron-skull) dostaje wpis na liście tylko w tym przebiegu] [--rozm 1920x1080] [--out .tmp/kolizje/gra-<okret>] [--query …]
//     [--sceny otarcie,brama,obrot,wieza,ksztalt,statek,dok,napedy,zapadlisko,widoki,przelot,wylaczone,tor,zblizka,slizg,czucie,taras,taran]
// otarcie — burta kanału pod małym kątem; brama — bramą G środkiem do kanału i czołem w ścianę obok wlotu; obrot — pełny obrót na osi kanału; wieza — lot w wieżę nad
// miastem; ksztalt — lewy brzeg miasta przy starcie: lot przez wycięty pokład, czołem w wąski mur i w wieżę na rogu, dolot do bramy G0004 między wielkimi wieżami; statek — zejście na szlak frachtowców i czołowe zderzenie; dok — automat R01 i odlot, potem prośba o dok znad murów portu i rezygnacja w locie; napedy — O w burtę, O z kosmosu ku ringowi, TRAVEL TO spod burty; zapadlisko — Palma Nova w dół i z powrotem; widoki — miejsca, w których obraz dostał nową
// ścianę albo pole się zmieniło (końce tarasu, pokład hali C, M03, rampa i stacja w mieście B, ujście, grobla), wolną kamerą; przelot — 30 s kanałem, czasy klatek i kroku fizyki z kolizjami i bez; wylaczone — F2 „Kolizje w ringu” wyłączone na żywo, okręt przelatuje przez burtę, a
// włączone z powrotem w ścianie wyprowadzają go na zewnątrz; tor — druga gra z torem: przejazd do miasta B i obwód z powrotem nad kolejką statków.
// zblizka (osobno) — czołem we frachtowiec, w ścianę i otarcie burty, wolną kamerą z boku. slizg (osobno) — trzy długie ślizgi burtą na pełnym gazie: okręt ma przeżyć i lecieć dalej.
// czucie (osobno) — wstrząs kadru, celownik przy kursorze i dźwięki przy uderzeniu w ścianę i przy ślizgu, poziomy nagrań wobec dział. taras (osobno) — czoła tarasu przy porcie i hali C. taran (osobno) — daleko od ringu, w burtę superkapitału
// i pancernika Marsa: jeden huk na parę, wstrząs z podziału mas, długie pchanie bez powtórek.
// Zrzuty w chwili uderzenia i po nim, raport.json. Kod wyjścia 1: błąd strony albo konsoli, pipeline zbudowany w klatce, dotknięta ściana tam, gdzie droga jest wolna,
// brak uderzenia tam, gdzie stoi ściana, pole niezbudowane. Chrome czeka na swoją kolej w kolejce całego komputera.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
import { czekajNaMiejsceChrome } from '../../dema/rdzen-cdp.js';

const args = parseArgs(), OKRETY = String(args.okret || 'atlas').split(','), out = join(repo, args.out || `.tmp/kolizje/gra-${OKRETY.join('-')}`), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number);
const SCENY = String(args.sceny || 'otarcie,brama,obrot,wieza,ksztalt,statek,dok,napedy,zapadlisko,widoki,przelot,wylaczone,tor').split(','), LUK = 200000;
mkdirSync(out, { recursive: true });
process.env.HULLFALL_CHROME_MAX ??= '1'; await czekajNaMiejsceChrome('kolizje-ringu: miejsce przed serwerem');
const { server, base } = await startVite(5900 + Math.floor(Math.random() * 40));
const chrome = await startChrome({ width: W, height: H, takt: true }), { cdp } = chrome, logi = await attachLogs(chrome);
const zamknij = async () => { try { await chrome.close(); } catch { /* */ } try { await server.close(); } catch { /* */ } };
setTimeout(async () => { console.error('LIMIT CZASU'); await zamknij(); process.exit(3); }, (Number(args.limit) || 1200) * 1000).unref();
// Okręt, którego gra nie ma na liście gracza, dopisuje się do listy w odpowiedzi serwera: pliki gry zostają bez zmian.
const LISTA = ['atlas', 'augusta-tn', 'supercapital-tn', 'pancernik-tn', 'niszczyciel-tn', 'fregata-tn', 'jacht-tn', 'olimp-mars', 'supercapital-mars', 'bellator', 'hasta', 'custos'];
const SPOZA = OKRETY.filter((k) => !LISTA.includes(k)), WPIS = "{ wartosc: 'atlas', etykieta: 'Atlas' }"; let dopisane = 0;
if (SPOZA.length) {
  cdp.on((m) => { if (m.method !== 'Fetch.requestPaused') return; const p = m.params; (async () => {
    try {
      const r = await cdp.send('Fetch.getResponseBody', { requestId: p.requestId }), b = r.base64Encoded ? Buffer.from(r.body, 'base64').toString('utf8') : r.body; if (!b.includes(WPIS)) throw new Error('brak listy okrętów');
      dopisane++; await cdp.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: (p.responseHeaders || []).filter((h) => !/^(content-length|content-encoding|etag)$/i.test(h.name)), body: Buffer.from(b.replace(WPIS, WPIS + SPOZA.map((k) => `, { wartosc: '${k}', etykieta: '${k}' }`).join('')), 'utf8').toString('base64') });
    } catch { await cdp.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {}); }
  })(); });
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }).catch(() => {}); await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*/src/gra/start.js*', requestStage: 'Response' }] });
}
const js = async (w, t = 180000) => JSON.parse(await evaluate(cdp, `(async () => { const h = window.__gra; return JSON.stringify((await (async () => { ${w} })()) ?? null); })()`, t));
const raport = { okrety: OKRETY, rozm: [W, H], sceny: {}, klatki: {}, uwagi: [] }; let okret = OKRETY[0], kod = 0, nr = 0;
const zle = (t) => { raport.uwagi.push(t); console.log('!! ' + t); kod = 1; };
const med = (a, q = .5) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * q))].toFixed(3) : null; };

/** Klawisze trzymane przez `s` sekund świata; koniec wcześniej, gdy `koniec` (wyrażenie w stronie: U — uderzenia tej sceny, p — miejsce w osiach ringu). */
const lec = (s, klawisze = [], koniec = 'false') => js(`h.ustaw({ klawisze: ${JSON.stringify(klawisze)} }); const f = h.wnetrze.fiz, t0 = f.czas; let i = 0; while (f.czas - t0 < ${s} && i++ < 60000) { await h.runFrames(1); const U = h.kolizje.uderzenia(200), p = h.kolizje.gdzie(); if (${koniec}) break; } h.ustaw({ klawisze: [] }); return f.czas - t0`, (s * 6 + 60) * 1000);
/** Świat od nowa i okręt w osiach ringu. */
const start = (m) => js(`h.ustaw({ klawisze: [], pauza: false }); h.kamera({ tryb: 'zablokowana' }); await h.reset(); await h.kolizje.postaw(${JSON.stringify(m)}); h.kolizje.wyczysc(); await h.runFrames(20); return 1`);
const stan = () => js(`const g = h.wnetrze.fiz.gracz, b = g.model.bodies[0].vel, s = await h.kolizje.stan(), p = await h.kolizje.przeswit(); return { gdzie: h.kolizje.gdzie(), v: Math.hypot(b.x, b.y, b.z), belki: g.zerwLicz, plyty: g.stan.licz.oderwane, kadlub: g.wnStan?.kadlub ?? null, zginal: g.zniszczony, uderzen: s.uderzen, przeswit: p?.odstep ?? null, ringMs: s.ringMs, ruch: h.ruchRingu?.stan?.() ?? null }`);
async function zrzut(nazwa) { await js('h.ustaw({ pauza: true }); await h.runFrames(2); return 1'); const plik = join(out, `${String(nr++).padStart(2, '0')}-${nazwa}.png`); await screenshotPng(cdp, plik); await js('h.ustaw({ pauza: false }); return 1'); return plik; }
const ile = (s) => s.uderzen.udar + s.uderzen.zgniot + s.uderzen.tarcie;
/** Wynik sceny: `ma` — 'nic' (droga wolna), 'sciana' (ma być uderzenie) albo null. */
async function koniec(nazwa, ma) { const s = await stan(); raport.sceny[OKRETY.length > 1 ? `${okret}: ${nazwa}` : nazwa] = s; console.log(nazwa.padEnd(20), JSON.stringify({ ...s, ruch: undefined })); if (ma === 'nic' && (ile(s) || s.belki || s.plyty)) zle(`${nazwa}: okręt dotknął ściany na wolnej drodze ${JSON.stringify(s.uderzen)}`); if (ma === 'sciana' && !ile(s)) zle(`${nazwa}: okręt nie uderzył w ścianę`); return s; }
async function otworz(q) {
  const t0 = Date.now(); await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=duzy&okretGracza=${okret}${q}${args.query ? '&' + args.query : ''}` }); await sleep(1500);
  for (;;) { const s = await js('return h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null').catch(() => null); if (s?.error) throw new Error('strona: ' + s.error); if (s?.ready) break; if (Date.now() - t0 > 420000) throw new Error('strona nie wstała'); await sleep(500); }
  const s = await js('await h.runFrames(60); return h.kolizje.stan()'); const kto = await js('return h.wnetrze.fiz.kluczGracza'); if (kto !== okret) throw new Error(`gra nie dała okrętu ${okret}, tylko ${kto} (dopisanych list: ${dopisane})`); console.log(`gra gotowa po ${((Date.now() - t0) / 1000).toFixed(0)} s, pole ringu ${JSON.stringify(s.czasy)}`); raport.wczytanie = s.czasy; if (!s.dziala || !s.rdzen?.dziala) zle('ściany ringu nie działają: ' + JSON.stringify(s)); if (!s.rdzen?.ruch) zle('ruch w ringu nie działa');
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
/** Lot z trzymanym W przez `s` sekund świata; co klatkę wstrząs [px], odchyłka celownika od kursora [px] i liczniki dźwięku. `foto` — [sekunda po pierwszym uderzeniu, nazwa]. */
async function czuj(s, foto = []) {
  await js(`h.ustaw({ klawisze: ['KeyW'] }); window.__czuj = { px: 0, rub: 0, klatek: 0, cel: 0, celJest: 0, vMin: 1e9, t0: h.wnetrze.fiz.czas, tU: null, audio0: { ...(h.kolizje.odczucia().audio?.licz ?? {}) }, otarc0: h.kolizje.odczucia().audio?.otarc ?? 0 }; return 1`);
  const petla = (warunek) => js(`const f = h.wnetrze.fiz, C = window.__czuj; while (f.czas - C.t0 < ${s}) { await h.runFrames(1); const o = h.kolizje.odczucia(), b = f.gracz.model.bodies[0].vel, q = h.interfejs?.stan?.()?.nakladka?.celownikPx ?? h.interfejs?.stan?.()?.celownikPx, m = h.wnetrze.S?.mysz; C.px = Math.max(C.px, o.px); if (o.px > .3) C.klatek++; if (C.tU === null && (h.kolizje.uderzenia(1).length || o.okretow.n)) C.tU = f.czas; if (C.tU !== null) C.vMin = Math.min(C.vMin, Math.hypot(b.x, b.y));
    if (q && ${JSON.stringify([W, H])}) { C.celJest++; C.cel = Math.max(C.cel, Math.hypot(q.x - 1300, q.y - 420)); } if (${warunek}) return true; } return false`, (s * 6 + 60) * 1000);
  for (const [po, nazwa] of foto) { if (await petla(`C.tU !== null && f.czas - C.tU > ${po}`)) { await zrzut(nazwa); await js("h.ustaw({ klawisze: ['KeyW'] }); return 1"); } }
  await petla('false'); const w = await js(`h.ustaw({ klawisze: [] }); const C = window.__czuj, a = h.kolizje.odczucia().audio, licz = {}; for (const k in a?.licz ?? {}) licz[k] = a.licz[k] - (C.audio0[k] ?? 0); return { wstrzasPx: C.px, klatekZeWstrzasem: C.klatek, celownikOdKursora: C.celJest ? +C.cel.toFixed(2) : null, vMin: Math.round(C.vMin), uderzenia: h.kolizje.uderzenia(200).length, najszybciej: Math.max(0, ...h.kolizje.uderzenia(200).map((q) => q.zblizanie)), okretow: h.kolizje.odczucia().okretow, dzwieki: licz, petli: (a?.otarc ?? 0) - C.otarc0, wczytano: a?.wczytano ?? null }`);
  console.log('  czucie', JSON.stringify(w)); return w;
}
const kursor = () => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1300, y: 420, buttons: 0 });
const S = {
  async slizg() {
    const D = await js('const o = h.wnetrze.fiz.gracz.d.obrys; return o.x1 - o.x0'), maly = D < 900;
    for (const [i, m] of [{ luk: LUK, kurs: 5 }, { luk: LUK, kurs: 8 }, { luk: LUK + 700, kurs: 8 }, ...(maly ? [{ luk: LUK, kurs: 12 }] : [])].entries()) {
      await start({ ...m, bok: 800, z: -1300, v: 500 }); if (i === 1) await przyOkrecie([-2.6 * D, -2 * D, 1.3 * D], [.5 * D, .2 * D, 0]); const c = await czuj(16, i === 1 ? [[.4, `slizg-${okret}-styk`], [2.5, `slizg-${okret}-dalej`], [7, `slizg-${okret}-po`]] : []);
      const s = await koniec(`ślizg ${m.kurs}° łuk ${m.luk}`, 'sciana'); s.czucie = c; if (s.zginal) zle(`${okret}: ślizg ${m.kurs}° zabił okręt`); if (maly && !(s.kadlub > .75)) zle(`${okret}: po ślizgu ${m.kurs}° kadłub ${s.kadlub}`); if (c.vMin < 400) zle(`${okret}: ślizg zatrzymał okręt (${c.vMin} m/s)`); if (!c.petli) zle(`${okret}: ślizg bez dźwięku ocierania`);
    }
    await js("h.kamera({ tryb: 'zablokowana' }); return 1");
  },
  async taran() {
    for (const [cel, wstrzas] of [['supercapital-mars', [6, 14]], ['pancernik-mars', [1, 6]]]) {
      await start({ luk: LUK, bok: 60000, z: 0, v: 400 }); await kursor();
      const id = await js(`const b = h.wnetrze.fiz.gracz.model.bodies[0], p = b.pos, v = b.vel, l = Math.hypot(v.x, v.y) || 1, x = v.x / l, y = v.y / l; return h.walka.dodajOkret('${cel}', { x: p.x + 3200 * x, y: p.y + 3200 * y, z: p.z, kurs: Math.atan2(y, x) + Math.PI / 2, strona: 'neutralni', ai: false })`); if (id == null) { zle(`taran: gra nie dodała ${cel}`); continue; }
      const c = await czuj(16, [[.1, `taran-${cel}-uderzenie`], [.7, `taran-${cel}-zgniot`], [6, `taran-${cel}-pchanie`]]), s = await koniec('taran: ' + cel, null); s.czucie = c; if (!c.okretow.n) zle(`${cel}: Atlas nie trafił w okręt`);
      if (!(c.dzwieki.taran >= 1 && c.dzwieki.taran <= 2)) zle(`${cel}: huków taranu ${c.dzwieki.taran}`); if (!(c.wstrzasPx >= wstrzas[0] && c.wstrzasPx <= wstrzas[1])) zle(`${cel}: wstrząs ${c.wstrzasPx} px`); if (c.celownikOdKursora > 3) zle(`${cel}: celownik odjechał o ${c.celownikOdKursora} px`);
    }
  },
  async czucie() {
    await kursor(); await start({ luk: LUK, bok: 0, z: -900 }); const cisza = await js('await h.runFrames(30); return h.kolizje.odczucia()'); if (cisza.px) zle('wstrząs bez zderzenia');
    const b = await js("const M = await import('/src/game/ringStocznia/bramy21.js'); return M.lukBramy21(h.stocznia.stan().orbita, 3)");
    await start({ luk: b + 2300, bok: 16600, kurs: -90, v: 500 }); await kursor(); let c = await czuj(8, [[.12, 'czolem-uderzenie'], [1.5, 'czolem-po']]); let s = await koniec('czołem w ścianę', 'sciana'); s.czucie = c;
    if (!(c.wstrzasPx > 6 && c.wstrzasPx <= 14)) zle(`wstrząs po uderzeniu czołem ${c.wstrzasPx} px`); if (!Object.values(c.dzwieki).some((n) => n > 0)) zle('uderzenie czołem bez dźwięku'); if (c.celownikOdKursora === null) zle('brak celownika w pomiarze'); else if (c.celownikOdKursora > 3) zle(`celownik odjechał od kursora o ${c.celownikOdKursora} px`);
    // poziomy nagrań: głośna część zderzeń po wyrównaniu wobec dział tego samego zestawu
    raport.poziomy = await js(`const L = await import('/src/audio/dzwiekiLogika.js'), K = await import('/src/audio/kolizje3d.js'), A = new OfflineAudioContext(2, 44100, 44100), w = {}; for (const p of [...K.PLIKI_KOLIZJI, 'dziala/yamato1', 'dziala/pancerz1', 'dziala/przebicie', 'dziala/tempest1']) { const mp3 = p.endsWith('.mp3'), r = await fetch('/sounds/' + p + (mp3 ? '' : '.flac')), b = await A.decodeAudioData(await r.arrayBuffer()), m = L.zmierzPoziom(Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)), b.sampleRate); const id = p.replace(/^ai.|_[0-9]+.mp3$/g, ''), g = mp3 ? L.wzmocnienieWyrownania(m, L.DZWIEKI[id].kat, L.DZWIEKI[id].poziom) : 1; w[p] = { s: +b.duration.toFixed(2), rms: +m.rmsDb.toFixed(1), poWyrownaniu: +(m.rmsDb + L.gainToDb(g)).toFixed(1) }; } return w`); console.log('poziomy', JSON.stringify(raport.poziomy));
  },
  async taras() { for (const [n, oko, cel] of [['taras-hala-od', [21.6, -2600, 100], [21, -4100, -640]], ['taras-hala-do', [30.25, -2600, 100], [31, -4100, -640]], ['taras-R01', [9.3, -2700, 100], [10, -4500, -640]]]) await widok(n, oko, cel); },
  async zblizka() {
    // czołem we frachtowiec, z boku: statek jest tak blisko, że nie zdąży ustąpić
    await start({ luk: LUK, bok: 0, z: -900 }); await lec(1); const q = await js("const g = h.kolizje.gdzie(); return h.ruchRingu.statki(12000).filter((s) => s.id === 'frachtowiec' && Math.abs(s.bok + 705) < 60 && s.s > g.luk).sort((a, b) => a.s - b.s)[0] ?? null");
    if (!q) zle('zblizka: nie ma frachtowca w kanale'); else {
      await js(`h.ustaw({ klawisze: ['KeyW'] }); await h.kolizje.postaw({ luk: ${q.s} - 285 * .3 - 254 - 1500, bok: ${q.bok}, z: ${q.z}, kurs: 0, v: 400 }); h.kolizje.wyczysc(); return 1`); await przyOkrecie([1500, 2300, 1300], [1000, 0, 0]);
      // kule ognia czekają w kolejce tylko po dużym statku
      const t = await lec(4, ['KeyW'], 'h.ruchRingu.stan().kolejka > 0'); await zrzut('fracht-uderzenie'); for (const [n, dt] of [['wybuch-1', .15], ['wybuch-2', .3], ['wybuch-3', .5], ['po', 1], ['szczatki', 1.6]]) { await lec(dt); await zrzut('fracht-' + n); } console.log('frachtowiec po', t.toFixed(2), 's', JSON.stringify((await koniec('czołem we frachtowiec', null)).ruch));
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
  for (okret of OKRETY) if (SCENY.some((s) => s !== 'tor')) { console.log('=== ' + okret); await otworz(''); await zrzut('start-' + okret); for (const s of SCENY) if (s !== 'tor' && S[s] && (okret === OKRETY[0] || s === 'slizg')) { console.log('--- ' + s); try { await S[s](); } catch (e) { zle(`${s}: ${e?.message ?? e}`); } } await kontrola('gra, ' + okret); }
  okret = OKRETY[0]; if (SCENY.includes('tor')) { console.log('--- tor'); await S.tor(); await kontrola('gra z torem'); }
  for (const l of logi.errors().filter((l) => !/favicon/.test(l)).slice(0, 8)) zle('konsola: ' + String(l).slice(0, 500));
} catch (e) { zle(String(e?.stack || e)); try { await screenshotPng(cdp, join(out, 'blad.png')); } catch { /* */ } }
writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1)); await zamknij(); console.log(kod ? 'BŁĄD' : 'OK', out); process.exit(kod);
