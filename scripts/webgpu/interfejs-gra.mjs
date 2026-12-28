// Interfejs NOWEJ GRY (`gra.html`): pas walki, radar w wieżyczce, znaki w świecie, celownik, mapa układu, wezwania, uzbrojenie.
// Własny serwer Vite z drzewa (wolny port, NIGDY 5173 — tam gra użytkownika), Chrome headless z WebGPU (`wspolne.mjs`).
//
//   node scripts/webgpu/interfejs-gra.mjs [--out .tmp/interfejs] [--rozm 1920x1080] [--okret klucz-modelu]
//        [--wstaje 150] — ile sekund czekać, aż gra wstanie
//        [--sceny start,cel,skan,orbita,bitwa,hologramCelu,podroz,pauza,uklad,mapa,wezwania,uzbrojenie,okno,koszt] [--start stocznia|kosmos] [--query …] [--limit 240] [--zywo 8]
// `--zywo` — po scenach strona zostaje otwarta najwyżej tyle minut i wykonuje kolejne `<out>/polecenie.mjs` (`export default async (S) => wynik`),
// wynik w `<out>/wynik.json`; plik `<out>/koniec` kończy wcześniej. Jedna kolejka do Chrome wystarcza wtedy na poprawkę i sprawdzenie.
// `--sceny brak` pomija wczytanie gry i sceny: zostają same polecenia.
//
// Każda scena zapisuje zrzut i liczby; warunki niespełnione, błędy konsoli i pipeline'y kompilowane w klatce dają kod wyjścia 1.
// Wynik: <out>/*.png, <out>/raport.json.
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join, relative } from 'node:path';
import { startVite, startChrome, evaluate, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
import { MODELE_SZKIELETU } from '../../src/okrety-szkielet/modele.js';

const args = parseArgs(), out = join(repo, args.out || '.tmp/interfejs'), [W, H] = String(args.rozm || '1920x1080').split('x').map(Number);
const sceny = String(args.sceny || 'start,cel,skan').split(',').filter(Boolean), okret = String(args.okret || 'supercapital-mars'), P = args.przedrostek ? `${args.przedrostek}-` : '';
mkdirSync(out, { recursive: true });
const G = 'window.__gra', IF = `${G}.interfejs`, raport = { czas: new Date().toISOString(), rozm: [W, H], okret, sceny: {}, zrzuty: [], zle: [] };
let kod = 0;
const { server, base } = await startVite(5620 + Math.floor(Math.random() * 60)), chrome = await startChrome({ width: W, height: H });
const straznik = setTimeout(async () => {
  console.error('LIMIT — przebieg przerwany'); for (const b of L.errors().slice(0, 10)) console.log('  ', String(b).slice(0, 900));
  try { await chrome.close(); } catch { /* już zamknięty */ } try { await server.close(); } catch { /* już zamknięty */ } process.exit(2);
}, (Number(args.limit || 240) + 60 * Number(args.zywo || 0)) * 1000);
const { cdp } = chrome, L = await attachLogs(chrome), ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 60000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const klatki = async (n) => { const r = await json(`Promise.race([${G}.runFrames(${n}), new Promise((ok) => setTimeout(() => ok('stoi'), 25000))])`); if (r === 'stoi') throw new Error(`pętla gry stoi: ${JSON.stringify((await json(`${G}.stats()`)).bledy.slice(-3)).slice(0, 1800)}`); return r; };
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(4); };
const stan = () => json(`${IF}.stan()`);
const warunek = (ok, opis) => { if (!ok) { raport.zle.push(opis); kod = 1; console.log(`  ŹLE: ${opis}`); } return ok; };
const zrzut = async (nazwa) => { await klatki(2); const p = join(out, `${P}${nazwa}.png`); await screenshotPng(cdp, p); raport.zrzuty.push(relative(repo, p).replace(/\\/g, '/')); console.log(`  zrzut ${nazwa}`); };
const mysz = (typ, x, y, o = {}) => cdp.send('Input.dispatchMouseEvent', { type: typ, x, y, button: 'none', ...o });
const klik = async (x, y, button = 'left') => { await mysz('mouseMoved', x, y); await mysz('mousePressed', x, y, { button, clickCount: 1, buttons: button === 'left' ? 1 : 2 }); await mysz('mouseReleased', x, y, { button, clickCount: 1 }); await klatki(2); };
const KODY = { ' ': 'Space' };
const klawisz = async (key, code = KODY[key] || (key.length === 1 ? (/[0-9]/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`) : key)) => { for (const type of ['keyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key, code }); await klatki(2); };
/** Bez scen mapy i doku panel startowy bywa zasłonięty kursorem — mysz staje nad polem gry. */
const nadPolem = async (x = W * 0.6, y = H * 0.36) => { await mysz('mouseMoved', x - 4, y); await mysz('mouseMoved', x, y); await klatki(2); };
/** Strona gry od nowa (także po zmianie kodu); q — parametry adresu. */
async function wczytaj(q = [`okretGracza=${okret}`, args.start === 'kosmos' ? 'ukladPlanet=dzisiejszy&stoczniaKlocki=wylaczona' : '', args.query || ''].filter(Boolean).join('&')) {
  for (const e of Object.values(server.environments ?? {})) e.moduleGraph?.invalidateAll?.();   // serwer nie obserwuje plików — bez tego po poprawce szedłby stary kod
  await cdp.send('Page.navigate', { url: 'about:blank' }); await cdp.send('Page.navigate', { url: `${base}/gra.html?${q}` });
  const t0 = Date.now(); let g = null;
  while (Date.now() - t0 < Number(args.wstaje || 150) * 1000) { g = await json(`window.__gra ? { ready: !!window.__gra.ready, error: window.__gra.error || null } : null`).catch(() => null); if (g?.error || g?.ready) break; await new Promise((ok) => setTimeout(ok, 500)); }
  // na zajętym komputerze start trwa dłużej: napis z kurtyny i zrzut mówią, czy ładowanie szło dalej, czy stanęło
  if (!g?.ready) { const etap = await ev(`document.body?.innerText?.replace(/\\s+/g, ' ').slice(0, 300) || ''`, 20000).catch((e) => String(e).slice(0, 120)); await screenshotPng(cdp, join(out, 'nie-wstala.png')).catch(() => {}); raport.etap = etap; console.log(`  kurtyna: ${etap}`); }
  if (!g?.ready) throw new Error(`gra nie wstała: ${g?.error || 'limit czasu'}\n${L.errors().slice(0, 6).join('\n').slice(0, 2500)}`);
  return +((Date.now() - t0) / 1000).toFixed(1);
}
const S = { wczytaj, bledy: () => L.errors().map(String), evaluate: ev, json, klatki, czekaj, stan, warunek, zrzut, mysz, klik, klawisz, nadPolem, raport, W, H, G, IF, okret, cdp };

const SCENY = {
  async start() {
    await nadPolem(); await czekaj(900); await zrzut('01-start'); const s = await stan(); raport.sceny.start = { pas: s.pas, pomiar: s.pomiar, hologram: s.hologram, radar: s.radar, barwy: s.barwy };
    const model = MODELE_SZKIELETU[okret];
    warunek(s.kokpit.widoczny, 'pas niewidoczny'); warunek(s.barwy === (model?.mars ? 'mars' : model?.zlomiarze ? 'zlomiarze' : 'tn'), `barwy ${s.barwy} przy okręcie ${okret}`);
    const tasma = s.pas.bronie.filter(Boolean).map(b => b.k).join('');
    const oczekiwana = { bellator: '13567', hasta: '1567', custos: '1567', 'pancernik-tn': '123567', 'niszczyciel-tn': '13567', 'fregata-tn': '13567' }[okret];
    warunek(oczekiwana ? tasma === oczekiwana : tasma.length >= 6, `taśma broni ${okret}: ${tasma}, oczekiwano ${oczekiwana || 'co najmniej sześciu pól'}`);
    warunek(!!s.hologram?.gotowy, 'hologram okrętu nie gotowy');
  },
  async cel() {
    await ev(`${G}.walka.dodajOkret('niszczyciel-mars').then((id) => { ${G}.ai?.strona?.(id, 'piraci'); return id; })`); await czekaj(700);
    const s0 = await stan(), e = s0.okrety.find((q) => q.klucz === 'niszczyciel-mars'); warunek(!!e, 'okręt nie doszedł'); await ev(`${IF}.namierz('niszczyciel-mars')`); await czekaj(500);
    const p = await json(`${IF}.rzut('niszczyciel-mars')`); await nadPolem(p.x + 60, p.y + 30); await czekaj(400); await zrzut('02-cel'); const s = await stan(); raport.sceny.cel = { nakladka: s.nakladka, namiar: s.namiar, znaki: s.znaki.slice(0, 12) };
    warunek(s.namiar.cel === 'niszczyciel-mars', 'cel nie namierzony'); warunek(s.nakladka.celownik, 'bez celownika');
  },
  async skan() { await nadPolem(); await klawisz('x'); await czekaj(260); await zrzut('03-skan-fala'); await czekaj(1900); await zrzut('04-skan-po'); const s = await stan(); raport.sceny.skan = { skaner: s.skaner, nakladka: s.nakladka }; warunek(s.skaner.numer > 0, 'skan nie poszedł'); }
};
try { Object.assign(SCENY, (await import('./interfejs-sceny.mjs')).sceny(S)); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }

if (sceny[0] !== 'brak') try {
  raport.startS = await wczytaj(); console.log(`gra gotowa po ${raport.startS} s`);
  for (const s of sceny) { if (!SCENY[s]) { warunek(false, `nieznana scena ${s}`); continue; } console.log(`scena ${s}`); try { await SCENY[s](); } catch (e) { warunek(false, `scena ${s}: ${String(e?.stack || e).slice(0, 900)}`); try { await zrzut(`blad-${s}`); } catch { /* strona nie odpowiada */ } } }
  const st = await json(`${G}.stats()`); raport.gra = { bledy: st.bledy, uwagi: st.uwagi, pipelineSync: st.pipelineSync, pipelineSyncNazwy: st.pipelineSyncNazwy, klatka: st.klatka };
  warunek(!st.bledy.length, `błędy gry: ${JSON.stringify(st.bledy.slice(0, 3)).slice(0, 1200)}`); warunek(!st.pipelineSync, `pipeline'y w klatce: ${st.pipelineSync} ${JSON.stringify(st.pipelineSyncNazwy).slice(0, 400)}`);
} catch (e) { warunek(false, String(e?.stack || e).slice(0, 2500)); }
if (Number(args.zywo) > 0) {
  const plik = join(out, 'polecenie.mjs'), koniec = join(out, 'koniec'), t0 = Date.now(); let ost = 0; for (const f of [plik, koniec]) rmSync(f, { force: true });
  console.log(`na żywo: ${args.zywo} min`); writeFileSync(join(out, 'na-zywo'), String(process.pid));
  while (Date.now() - t0 < Number(args.zywo) * 60000 && !existsSync(koniec)) {
    const m = existsSync(plik) ? statSync(plik).mtimeMs : 0;
    if (m > ost) { ost = m; let w; try { w = { ok: true, wynik: await (await import(`${pathToFileURL(plik).href}?t=${m}`)).default(S) }; } catch (e) { w = { ok: false, blad: String(e?.stack || e).slice(0, 3000) }; } w.nr = m; w.bledy = L.errors().map(String).slice(-6); writeFileSync(join(out, 'wynik.json'), JSON.stringify(w ?? null, null, 1)); console.log(`polecenie ${w.ok ? 'ok' : 'błąd'}`); }
    await new Promise((ok) => setTimeout(ok, 250));
  }
  rmSync(join(out, 'na-zywo'), { force: true });
}
const bledy = L.errors(); if (bledy.length) { warunek(false, `konsola: ${bledy.length}`); for (const b of bledy.slice(0, 8)) console.log('  ', String(b).slice(0, 700)); }
raport.konsola = bledy.slice(0, 20).map(String); writeFileSync(join(out, `${P}raport.json`), JSON.stringify(raport, null, 1));
clearTimeout(straznik); await chrome.close(); await server.close(); console.log(kod ? 'NIEZALICZONE' : 'OK'); process.exit(kod);
