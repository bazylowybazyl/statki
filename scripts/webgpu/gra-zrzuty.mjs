// Zrzuty i pomiary NOWEJ GRY 3D (`gra.html`, krok 1 planu `docs/PLAN-nowa-gra-3d.md`, reguła `gra-3d`).
// Własny serwer Vite z drzewa (wolny port, NIGDY 5173 — tam gra użytkownika), Chrome headless z WebGPU, bez dźwięku.
//
//   node scripts/webgpu/gra-zrzuty.mjs [--out .tmp/gra] [--rozm 1600x900] [--sceny start,kamera,wolna,taran,ostrzal,wysokosc,zoom,jedenSwiat,szkielet,niebo,pomiar,demo] [--query a=b&c=d]
//
// Sceny krok 3 (walka): salwa (wieże Atlasa w Bellatora — kamera zablokowana, wolna, wieże z bliska), wyzej (cel 400 j.
// wyżej), yamatoCapital (bateria nad i pod kadłubem), dziala3D (Tempest i Yamato, pocisk w pauzie, widok wzdłuż i w poprzek lotu, trafienie w cel 440 j.
// wyżej), rozpad (frachtowiec od baterii głównej i rakiet), dodanie (5 okrętów w biegu: pipeline'y i najdłuższa klatka;
// usunięcie), testowa (broń testowa z dema pod F7), cienie (cień kukły i płyty w locie — wartości okrętu w passie cienia),
// walkaDaleko (przy Marsie, miliony j. od początku fizyki: kukła, salwa, rakiety, rozpad, drganie wież), zasiegi (zasięgi
// broni pod 3D: cel 5600 j. przy ×1 i ×2 — przed / po, cel w ruchu, wolna kamera daleko — efekty w kadrze; kod 1, gdy ×1
// trafia, ×2 nie trafia albo daleka kamera gubi trafienia i pociski), kierowanie (kierowanie ogniem: automat dział bije
// wroga z AI bez LPM, Ctrl / C + LPM prawdziwymi zdarzeniami wskazuje i zdejmuje cele, salwa rakiet (3) w dwa cele, bez
// wskazanych we wroga, bez wrogów — nic i napis; 1 / 2 — AUTO ↔ RĘKA; skróty przeglądarki w trybie — zrzuty 22*), rakiety
// (obraz rakiet z dema lotu nad miastem: salwa we wskazanego Bellatora, zrzuty 23*, koszt GPU nowy / dawny obraz).
// Obrona punktowa (CIWS, reguła `walka-3d`, „Obrona punktowa”): obronaPunktowa — salwa trzech Bellatorów w Atlasa z PD i bez
// (dochodzące rakiety, zestrzelone, krok fizyki, GPU / CPU klatki; zrzuty 70*), salwa Atlasa w Bellatora z PD (71*), zbliżenie
// wolnej kamery na strumień CIWS w trzech odmianach wyglądu (72*).
// aiRakietyPd — gra domyślna: PD gracza włączona, wróg z AI strzela (także rakietami) — zestrzelone, doszły, płyty; Bellator z AI z
// bliska bez laserów PD (zrzuty 73, 74). Obie sceny są w domyślnym przejściu.
// Bomby (5 / 6, reguła `walka-3d`, „Bomby”): bomby [--bomby atom|plazma] — kursor nad Bellatorem, prawdziwy klawisz,
// zrzuty 60–61 (lot, błysk, kula, dym / łuki), 62 — fala kulista w pauzie: z falą / bez (przełącznik „Fala uderzeniowa bomb”),
// atom też „kulista + szybka”, to samo z boku (wolna kamera); stan okrętów; kod 1 — brak wybuchu, Bellator działa, Atlas
// ranny, fali nie widać (różnica kadrów z falą / bez ≤ 0,2% pikseli) albo fala mimo „wyłączona”. Na życzenie.
// Sceny: start (kamera zablokowana przy Ziemi z ringiem), wolna (wolna kamera), taran (okręt wgryziony w kukłę), ostrzal
// (kukła po ostrzale), wysokosc (gracz nad kukłą — zasłanianie; także z boku wolną kamerą), zoom (daleko / blisko),
// kamera (JEDNA kamera perspektywy: stuknięcie Alt prawdziwym klawiszem — zablokowana → wolna bez skoku pikseli, obrót,
// Alt — zrzut w trakcie powrotu i po nim, poza po powrocie = poza przed), jedenSwiat (jeden świat 3D: Atlas przed Ziemią, za kulą Ziemi, nad biegunem na z = R + 500 — w kamerze 40° i wolnej, widoczność
// liczona z różnicy pikseli kadru z graczem i bez w prostokącie jego rzutu; pozycje i skale ciał w obu kamerach i po
// wielokrotnym Alt), szkielet (Atlas i każda kukła z bliska: z góry i z boku, w obu kamerach — przebicia belek przez płyty),
// niebo (NIEBO NIERUCHOME — reguła `niebo`, „Nowa gra: niebo nieruchome”: kamera zablokowana z dala od ciał, zrzut → 4 s lotu
// z dopalaczem → zrzut, teleport o 1 mln j. → zrzut: przesunięcie gwiazd w px głosowaniem par punktów, ma być 0; wolna kamera
// obrócona o znany kąt: piksele gwiazd przewidziane rzutem kamery, błąd do najbliższej gwiazdy; A/B dawnego obrotu nieba
// z drogi — `--query nieboRuch=1`; liczby nie wchodzą do sceny domyślnej — `--sceny niebo`),
// pomiar (klatki strony i krok fizyki workera: 3 s lotu z ciągiem w górę, potem 2 s serii lekkiej broni w frachtowiec), demo (dema/statki-szkielet.html — czy
// działa jak przed przeniesieniem fizyki: błędy, uwagi, cztery modele, pipeline'y), atmosfera (atmosfera planet w jednym
// świecie, kamera 3D: Ziemia z daleka, limb dnia, terminator na limbie i na tarczy, okręt na tle tarczy i za limbem, kamera
// w powłoce — po dwa zrzuty: poza izometryczna i z boku; czas GPU klatki z powłoką i bez; tylko na życzenie — nie ma jej na
// liście domyślnej).
// Krok 4 (interfejs, reguła `interfejs-gry`): kokpit (kokpit przy starcie + wycinek kopuły), radar (trzy kukły na tarczy
// w kopule, zasięg 10 km, i po N-UP), skan (impuls X: przed / w trakcie / po, liczba wykrytych), namiar (cel 400 j. wyżej
// niż gracz: kamera zablokowana i wolna — karta celu, pierścień przy celu; px znacznika = rzut celu; celownik w punkcie
// celowania kroku 3 — bez haka `walka.punktCelowania` go nie ma, z hakiem zastępczym narzędzia: px celownika = rzut punktu),
// krawedz (cel poza kadrem — grot przy krawędzi w obu stanach kamery), kokpitPomiar (czas klatki z kokpitem i bez), czujka
// (czujka niewpięta: PPM w stanie zablokowanym nic nie robi — kamera stoi, obraz czujki nie jest w grafie strony).
// kokpitNaped (kokpit w hipercruise'ie, w ładowaniu skoku i w skoku — prawdziwy napęd kroku 2; celownik zimny),
// namiarSalwa (namiar na okręt z prawdziwego F6, salwa wież kroku 3 w namierzony cel, F10 usuwa namierzony — namiar spada,
// F10 usuwa inny — namiar zostaje, F9 — namiar spada), cialaNamiar (namierzanie ciał kursorem: ładowanie w połowie, tarcza
// i kropka oznaczone jako cel podróży, kursor nad kopułą nic nie ładuje, cel podróży poza kadrem — grot, PPM
// z przeciągnięciem bez lotu, PPM klik — TRAVEL TO, drugi PPM w podróży jej nie przerywa; skala orbit `--query orbity=10`).
// przelaczniki (panel F2 prawdziwym klawiszem, „Skala układu” ×5 i drugi, próbny przełącznik `przeladuj` kliknięciem myszy
// → jedno wspólne „Zastosuj” → jedno przeładowanie zapisuje oba, wybór po
// kolejnym przeładowaniu, przełącznik próbny `naZywo`, powrót do domyślnej ×10; klik w panel nie dochodzi do kanwy — `--sceny przelaczniki`),
// pyl (PYŁ KOSMICZNY nowej gry — reguła `pyl-kosmiczny`, „Nowa gra: pył 3D”; tylko na życzenie: --sceny pyl [--out .tmp/pyl-3d]):
// okręt z dala od ciał; pary zrzutów Z PYŁEM i BEZ w pauzie (ta sama klatka: wybór hakiem `__gra.pyl.ustaw` — jak
// przełącznik w grze, bez parametru adresu) — spoczynek, lot bojowy, dopalacz, hipercruise; kamera zablokowana i wolna,
// zoom blisko i daleko, okręt nad i pod płaszczyzną, trzy gęstości; pliki `*-para.png` = obie połowy obok siebie.
// Liczby: drobiny w kadrze (lustro CPU), piksele pyłu (z − bez), piksele zmienione między dwiema klatkami lotu z pyłem
// i bez (poza prostokątem okrętu), obrót wolnej kamery przy stojącym okręcie (smuga 0), widoczność przez ładowanie
// skoku, skok i wyjście, lot po skoku (miliony j. od startu), czas GPU klatki i koszt CPU kroku z pyłem i bez
// (`--pylTylko koszt` — sam pomiar kosztu, 40 próbek; `--pylZostaw 1` — zostaw klatki pomiaru ruchu).
// pasLinie (czarne proste linie pasa — kwad dna ośrodka `AsteroidBelt:volumeFloor`, zgłoszenie 12-14): Mars po stronie pasa
// (szeroki kadr), Ziemia, szczyt pola pasa, Jowisz × kamera zablokowana / z tyłu / z boku, każda z siatką dna i bez
// (`--pasMiejsca mars,pas` — wybór miejsc; `--pasSonda x0,y0,x1,y1` — w pasie z tyłu chowa po kolei dzieci grupy pasa
// i liczy zmienione piksele w oknie kadru: co rysuje dany kształt).
// Krok 5 (AI, reguła `ai-gry`; tylko na życzenie: --sceny aiPojedynek,aiOgien,aiTrzech,aiWysokosc --out .tmp/gra-krok5):
// aiPojedynek (wrogi Bellator z AI z prawdziwego F3, gracz bierny: dolot, dystans bojowy, ostrzał — szkielet i płyty gracza
// z kokpitu przed i po; czas kroku fizyki z 0 i 1 okrętem AI; kamera zablokowana i wolna), aiOgien (gracz odpowiada ogniem
// wszystkich grup, celowanie przesuwane po kadłubie: Bellator → wrak, po rozbiciu 0 strzałów i dryf; `--limitWraku` s),
// aiTrzech (trzy wrogie Bellatory z F3: zrzuty, krok fizyki z 3 okrętami AI), aiWysokosc (gracz 400 j. wyżej i niżej:
// NPC idzie za nim w pionie, zrzuty z boku).
// kadrWalki (KADR BITWY — reguła `kamera`, § „Nowa gra: kadr bitwy”; tylko na życzenie, też `--rozm 2560x720` — 32:9): zasięg
// dział ×4, wróg z F3; przełącznik „Kamera w walce” stała (wróg poza kadrem) → sama oddala (czas, zoom przed / po, piksele
// gracza i wroga, Atlas w px), koniec walki (powrót), kółko w walce (prawdziwe zdarzenie), ładowanie skoku (kadr gaśnie).
// pas3d (PAS JAKO POLE 3D — reguła `pas-asteroid`, „Nowa gra: pole 3D”; tylko na życzenie): TRAVEL TO do pasa, pauza, tryby
// grubości (`--tryby dywan,cienki,gruby` — przestawia je moduł src/game/beltVolume.js na stronie, jak przełącznik w grze)
// w tych samych kadrach: kamera zablokowana, wolna z ukosa, z boku (płaszczyzna gry na wprost), kadr jak obraz wzorcowy
// Worldsmith (nisko, słońce z boku za kamerą — duża skała blisko, drobnica w głębi); zestawienia trybów obok siebie
// (`*-obok.png`, ⅓ rozmiaru), czas GPU i CPU klatki na tryb (mediana 8 próbek), przelot z dopalaczem w każdym trybie
// pola, liczby skał pasa (`getAsteroidBelt().stats`), POMIAR A/B przeplatany (`wynik.ab`: tryby na zmianę na tej samej
// stronie — mediana i kwartyle GPU klatki i CPU kroku pasa). pasOlbrzym — Labirynt (pierwszy olbrzym) z boku i 40°
// w każdym trybie (wyłączenie wokół olbrzyma: bryła w 3D, bez komina). pasSlonce — pas pod nowym Słońcem: kolor HDR
// sceny ponad próg bloomu przy Słońcu za kamerą, widoczność z sondy blasku przy kamerze w Słońce przez pole.
// cienPlanety, kadlub (cień ciał 3D na okrętach i nowe światło kadłuba, 12-14; tylko na życzenie) — opis przy `scenaSwiatla`.
// chmury (odblask chmur i powierzchni Ziemi tuż nad nimi w pauzie, okręt przestawiany o ułamki j. — szum float32 przy
// dużych liczbach; tylko na życzenie: --sceny chmury [--chmuryWys 300,1200] [--chmuryZoom 1.2]),
// cienOkretu (czarne pełzające plamy cienia przy skali ×10 — odczyt cienia we float32, 12-14; tylko na życzenie): okręt w pauzie
// przestawiany o ułamki j., kamera wolna z rufy, odsetek zmienionych pikseli z cieniem Słońca i bez, A/B odczytu `--cienPrecyzja 0,1`.
// Wnętrzności okrętu (tylko na życzenie: --sceny wnRdzen,wnRozpad,wnSilnik,wnWyrwa,wnStanowisko,wnGracz,wnKoszt --out .tmp/gra-wn): śmierć od rdzenia, śmierć przez
// rozpad (wybuchy wtórne i dym), utrata silników jednej burty z kontencją silnika i lot AI, upust powietrza z wyrwy, urwane
// stanowisko (naboje / ogniwa / rakiety) — zrzuty w kamerze zablokowanej i wolnej, liczby.
// tarcze (TARCZE 3D — reguła `tarcze`, „Nowa gra: tarcze 3D”; tylko na życzenie: --sceny tarcze --out .tmp/tarcze): pole
// Bellatora z boku (wieże Atlasa), z góry i z dołu (strzał testowy), pęknięcie, odbudowa z rozruchem, strzał wroga z AI w
// gracza, taran przez pole — kamera zablokowana i wolna; koszt kroku z 3 wrogami (tarcze wł. / wył.) i GPU obrazu tarcz.
// aiOdwrot (ODWRÓT AI NA ODBUDOWĘ TARCZY — reguła `ai-gry`; tylko na życzenie: --sceny aiOdwrot --out .tmp/odwrot): tarcze
// wł., zasięgi ×4 / ×2, wrogi Bellator z AI, salwa gracza zdejmuje tarczę, wróg odchodzi poza zasięg dział gracza i wraca
// po odbudowie (zrzuty 38*; kod 1 bez odejścia, bez wyjścia z zasięgu, bez powrotu albo z pętlą trybów).
// TARCZE W INNYCH SCENACH: adres dostaje `tarcze=wyl` (sceny liczą trafienia w płyty), chyba że `--query` ma `tarcze=`
// albo `--tarcze wl`.
// perf (NAKŁADKA WYDAJNOŚCI — P, reguła `interfejs-gry`; tylko na życzenie: --sceny perf --out .tmp/perf): prawdziwe P włącza
// nakładkę (zrzut 80, wycinek 80b), sztuczny skok CPU strony (`__gra.perf.wymusSkok(50)`) — nakładka łapie go z przyczyną
// „CPU strony” w części „wejście i moduły przed krokiem” (moduł perf) — zrzut 81 / 81b; pauza pod Pause i ` (czas fizyki
// stoi), P nie pauzuje i chowa nakładkę; koszt: CPU klatki (okno 5 s) z nakładką i bez na przemian, koszt jednego
// odświeżenia DOM i wykresu z wymuszonym układem strony. Kod 1 — skok niezłapany albo źle przypisany, pauza nie działa.
// wybuchReaktora (nowy wybuch reaktora według wzoru z Nexusa, 12-16; tylko na życzenie): chwile wzoru, kadry (a) zablokowana i (b) z bliska,
//   barwy na okręgach r / L; opcje --wr… w opisie `scenaWybuchuReaktora`.
// kreski (kreski wysokości okrętów, 12-16; tylko na życzenie: --sceny kreski [--eskadry 12] [--kreskiPary 12] [--kreskiFazaMs 500]): kadry
// okrętu wyżej / niżej / na płaszczyźnie w kamerze zablokowanej i wolnej oraz pomiar kresek na zamrożonym obrazie (opis przy `scenaKresek`).
// Domyślny zestaw scen bez scen kroku 4 (dodaj: --sceny kokpit,radar,skan,namiar,krawedz,czujka,kokpitNaped,namiarSalwa,kokpitPomiar).
// Wynik: <out>/*.png, <out>/raport.json (katalog czyszczony z *.png i raportu na starcie; `scenyPrzebiegu`, ścieżki z --out). Kod wyjścia 1: błąd strony / konsoli, pipeline skompilowany w klatce po starcie.
import { mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { startVite, startChrome, evaluate, sleep, parseArgs, repo, attachLogs, screenshotPng } from './wspolne.mjs';
import { PROG_RAM_MB, pamiecUstalona } from './pamiec-procesow.mjs';
import { readPng, writePng } from './png.mjs';
import { maskiCial, punktyGwiazd, przesuniecieNieba, obrotKamery } from './nieboPomiar.mjs';

const args = parseArgs();
const out = join(repo, args.out || '.tmp/gra');
const [W, H] = String(args.rozm || '1600x900').split('x').map(Number);
const sceny = String(args.sceny || 'start,kamera,wolna,taran,ostrzal,wysokosc,zoom,jedenSwiat,szkielet,salwa,zasiegi,kierowanie,rakiety,wyzej,rozpad,dodanie,testowa,cienie,walkaDaleko,obronaPunktowa,aiRakietyPd,pomiar,demo').split(',');
mkdirSync(out, { recursive: true });
// katalog z JEDNEGO przebiegu: stare zrzuty i raport tego katalogu precz (podkatalogi — np. inne rozdzielczości — zostają)
for (const n of readdirSync(out)) if (/\.png$|^raport\.json$/.test(n)) rmSync(join(out, n), { force: true });

const HAK = 'window.__gra';
// `scenyPrzebiegu` — sceny TEGO przebiegu (raport nie miesza się z wcześniejszymi zrzutami w tym samym katalogu)
const raport = { czas: new Date().toISOString(), rozm: [W, H], out: relative(repo, out).replace(/\\/g, '/'), scenyPrzebiegu: sceny.slice(), sceny: {}, bledyKonsoli: [], zrzuty: [] };
let kod = 0;
const { server, base } = await startVite(5560 + Math.floor(Math.random() * 60));
const chrome = await startChrome({ width: W, height: H });
const { cdp } = chrome;
const L = await attachLogs(chrome);
const ev = (e, t) => evaluate(cdp, e, t);
const json = async (w, t = 60000) => JSON.parse(await ev(`(async () => JSON.stringify((await (${w})) ?? null))()`, t));
const zrzut = async (nazwa) => { const f = join(out, `${nazwa}.png`); await screenshotPng(cdp, f); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/')); console.log(`  zrzut ${nazwa}.png`); };
const klatki = (n) => json(`${HAK}.runFrames(${n})`);
const IF = `${HAK}.interfejs`;
/** Klawisz prawdziwym zdarzeniem CDP (wciśnięcie i puszczenie) — klawisze deweloperskie F4 / F6 / F9 / F10. */
const VK = { F1: 112, F3: 114, F4: 115, F6: 117, F7: 118, F8: 119, F9: 120, F10: 121, BracketLeft: 219, KeyP: 80, Pause: 19, Backquote: 192 };
const klawisz = async (code) => {
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: code, code, windowsVirtualKeyCode: VK[code] || 0 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: code, code, windowsVirtualKeyCode: VK[code] || 0 });
};
/** Wycinek ostatniego zrzutu (prostokąt px) → osobny plik (kopuła kokpitu, okolica celu). */
const wycinek = (nazwaZrodla, nazwa, x0, y0, w, h) => {
  const a = readPng(join(out, `${nazwaZrodla}.png`));
  x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); w = Math.min(a.width - x0, Math.round(w)); h = Math.min(a.height - y0, Math.round(h));
  const d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) d.set(a.data.subarray(((y0 + y) * a.width + x0) * 4, ((y0 + y) * a.width + x0 + w) * 4), y * w * 4);
  const f = join(out, `${nazwa}.png`); writePng(f, { width: w, height: h, data: d }); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/')); console.log(`  wycinek ${nazwa}.png`);
};
/** Gracz w miejscu względem kukły `klucz` (fizyka: dx, dy, dz), kurs na północ, bez prędkości. */
const graczPrzy = async (klucz, dx, dy, dz) => {
  const f = (await json(`${HAK}.stats()`)).fizyka;
  const k = f.kukly.find((x) => x.model === klucz);
  await json(`${HAK}.ustawGracza('-', ${k.pozycja[0] + dx}, ${k.pozycja[1] + dy}, ${k.pozycja[2] + dz})`);
  return k.pozycja;
};
/** Grubość pasa (pas3d, pasOlbrzym): przełącznik w grze „Pas asteroid” (`__gra.przelaczniki`, `naZywo`), bez rejestru — moduł. */
const ustawPas = async (t) => { const ok = await json(`(async () => { const p = ${HAK}.przelaczniki; if (p && p.lista().some((w) => w.id === 'pasGrubosc')) return p.ustaw('pasGrubosc', '${t}'); return (await import('/src/game/beltVolume.js')).ustawGruboscPasa('${t}'); })()`);
  if (ok === false) throw new Error(`przełącznik pasGrubosc: odrzucona wartość ${t}`);
  return ok; };
/** Pas aktywny i poza trybem skoku (po teleporcie / przylocie, przed pauzą — w pauzie prędkość kadru pasa nie spada). */
const czekajNaPasAktywny = async (limitMs = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < limitMs) { await klatki(4); const st = await json(`(async () => { const b = (await import('/src/3d/asteroids/asteroidBelt.js')).getAsteroidBelt(); return b ? { a: b.stats.active, w: b.stats.warpMode, p: b.stats.pending } : null; })()`); if (st && st.a && !st.w && st.p === 0) return true; } return false; };
const czekaj = async (ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) await klatki(4); };

/** Stuknięcie Alt prawdziwym zdarzeniem klawiatury (CDP) — ścieżka gry: `utworzStukniecia` (przełącza przy puszczeniu). */
async function alt() {
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: 1 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Alt', code: 'AltLeft', windowsVirtualKeyCode: 18, modifiers: 0 });
}
const roznicaPikseli = (a, b, r = null, prog = 20) => {
  let n = 0, w = 0;
  const x0 = r ? Math.max(0, Math.floor(r.x0)) : 0, x1 = r ? Math.min(a.width - 1, Math.ceil(r.x1)) : a.width - 1;
  const y0 = r ? Math.max(0, Math.floor(r.y0)) : 0, y1 = r ? Math.min(a.height - 1, Math.ceil(r.y1)) : a.height - 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = (y * a.width + x) * 4; w++;
    if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > prog) n++;
  }
  return { pikseleRoznicy: n, pikseleProstokata: w };
};

async function gotowosc(hak, limit = 180000) {
  const t0 = Date.now();
  for (;;) {
    let s = null;
    try { s = JSON.parse(await ev(`(() => { const h = ${hak}; return JSON.stringify(h ? { ready: !!h.ready, error: h.error ? String(h.error) : null } : null); })()`, 20000)); } catch { /* ładuje się */ }
    if (s?.error) throw new Error(`strona: ${s.error}`);
    if (s?.ready) return Date.now() - t0;
    if (Date.now() - t0 > limit) throw new Error(`strona nie wstała w ${limit / 1000} s`);
    await sleep(500);
  }
}

/**
 * TRAVEL TO do celu `cel` (id z listy celów: planeta albo 'pas') z prawdziwą grą: rozkaz przez hak modułu napędu, czekanie
 * w czasie rzeczywistym na etapy z migawki, zrzuty: ładowanie skoku (rozpęd), skok w kamerze 40° i w wolnej, wyjście
 * (rampa / ślizg), przylot. → { cel, czas (gra), etapy [{ etap, t }], skoki, blad, pipelineSync w trakcie }.
 */
async function podroz(cel, prefix, limitS = 150) {
  const sync0 = (await json(`${HAK}.stats()`)).pipelineSync;
  // JEDNA KAMERA 3D (decyzja użytkownika 2026-12-13): podróż w pozie zablokowanej (z południa, 40° od pionu — rig, kop
  // i oddalenie skoku); zrzut skoku także z boku (stan wolny).
  const POZA_3D = `{ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} }`;
  await json(`${HAK}.kamera(${POZA_3D})`);
  await json(`${HAK}.naped.lec('${cel}')`);
  const t0 = Date.now(), etapy = [];
  let ost = '', zrobione = new Set(), maxV = 0, start = null;
  const seria = { t: 0, n: 0 };
  for (;;) {
    await klatki(3);
    const st = await json(`${HAK}.naped.stan()`);
    const s = await json(`${HAK}.stats()`);
    if (s.gracz && s.gracz.v > maxV) maxV = s.gracz.v;
    const p = st?.podroz;
    const e = p ? `${p.rodzaj}:${p.etap}` : 'koniec';
    if (p && !start) start = p;
    if (e !== ost) { etapy.push({ etap: e, t: +((Date.now() - t0) / 1000).toFixed(2), v: s.gracz?.v, odcinek: p ? p.i : null }); ost = e; }
    if (p && p.etap === 'ladowanie' && !zrobione.has('lad')) { zrobione.add('lad'); await zrzut(`${prefix}-1-ladowanie-skoku`); }
    if (p && p.etap === 'skok' && st.warp.state === 'active' && st.warp.speed > 20000 && !zrobione.has('skok')) {
      zrobione.add('skok');
      await zrzut(`${prefix}-2-skok-3d`);
      await json(`${HAK}.kamera({ tryb: 'wolna', az: 70, kat: 72, zoom: ${(H / 4800).toFixed(4)} })`); await klatki(6);
      await zrzut(`${prefix}-3-skok-3d-z-boku`);
      await json(`${HAK}.kamera(${POZA_3D})`);
    }
    // SERIA PRZYLOTU (`--seriaSkoku 1`, podgląd skali układu): w skoku OSTATNIEGO odcinka co 2 s zrzut kamerą wolną za
    // okrętem wzdłuż kursu, nisko nad płaszczyzną — cel rośnie z punktu do tarczy
    if (args.seriaSkoku && p && p.i === p.n - 1 && st.warp.state === 'active' && Date.now() - seria.t >= 2000) {
      seria.t = Date.now();
      const az = Math.atan2(-st.warp.dir.x, st.warp.dir.y) * 180 / Math.PI;
      await json(`${HAK}.kamera({ tryb: 'wolna', az: ${az.toFixed(2)}, kat: 84, zoom: ${(H / 9600).toFixed(4)}, przes: [0, 0, 0] })`); await klatki(4);
      await zrzut(`${prefix}-6-seria-${String(seria.n++).padStart(2, '0')}`);
      await json(`${HAK}.kamera(${POZA_3D})`);
    }
    if (p && p.rodzaj === 'hiper' && p.etap === 'rozruch' && !zrobione.has('hiper')) { zrobione.add('hiper'); await zrzut(`${prefix}-1-hipercruise-rozruch`); }
    if (p && p.etap === 'slizg' && p.i === p.n - 1 && !zrobione.has('wyj')) { zrobione.add('wyj'); await zrzut(`${prefix}-4-wyjscie-slizg`); }
    if (!p && etapy.length > 1) break;
    if ((Date.now() - t0) / 1000 > limitS) { console.log(`PODRÓŻ ${cel}: limit ${limitS} s (etap ${e})`); kod = 1; break; }
  }
  await czekaj(600);
  await zrzut(`${prefix}-5-przylot`);
  const st = await json(`${HAK}.naped.stan()`), s = await json(`${HAK}.stats()`);
  const o = st.ostatniaPodroz;
  const syncW = s.pipelineSync - sync0;
  const wynik = { cel, ostatnia: o, etapy, maxV, czasRzeczywisty: +((Date.now() - t0) / 1000).toFixed(1), pipelineSyncPodroz: syncW, trasa: start ? start.trasa.length : 0, wlot: s.wlot };
  console.log(`podróż → ${cel}: ${o ? `${o.czas.toFixed(1)} s gry, ${Math.round(o.dystans / 1000)} tys. j., skoki ${o.skoki}, błąd dolotu ${Math.round(o.blad)} j.` : 'bez przylotu'}; v max ${Math.round(maxV)} j/s; pipeline'y sync w podróży ${syncW}`);
  if (!o || o.cel === undefined) kod = 1;
  if (s.wlot) { console.log(`PODRÓŻ ${cel}: okręt w kuli ${s.wlot.nazwa}`); kod = 1; }
  return wynik;
}

/** Pas asteroid po przylocie: kamera 40° i wolna (z ukosa i z boku — przesłanianie skał i okrętu), potem przelot naprzód. */
async function widokiPasa(prefix) {
  await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.12, przes: [0, 0, 0] })`); await czekaj(800);
  await zrzut(`${prefix}-1-kamera40`);
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 40, zoom: 0.12 })`); await czekaj(800);
  await zrzut(`${prefix}-2-wolna-40`);
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 30, kat: 80, zoom: 0.12 })`); await czekaj(800);
  await zrzut(`${prefix}-3-wolna-z-boku`);
  // przelot między skałami: dopalacz naprzód 5 s (kamera 40° i z boku)
  await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.12 })`);
  await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'ShiftLeft'] })`); await czekaj(5000);
  await zrzut(`${prefix}-4-przelot-kamera40`);
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 90, kat: 75, zoom: 0.1 })`); await czekaj(1500);
  await zrzut(`${prefix}-5-przelot-wolna`);
  await json(`${HAK}.ustaw({ klawisze: ['KeyS'] })`); await czekaj(4000);
  await json(`${HAK}.ustaw({ klawisze: [] })`);
  await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
  const s = await json(`${HAK}.stats()`);
  return { gracz: s.gracz, pipelineSync: s.pipelineSync };
}

/** Krok 5: próbki czasu kroku fizyki (worker: cały krok, AI) przez `ms` — średnio i najwięcej. */
async function probkiKroku(ms) {
  const P = [];
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { await czekaj(200); const s = await json(`${HAK}.stats()`), a = await json(`${HAK}.ai.stats()`); P.push({ krok: s.fizyka.krokMs, ai: a.aiMs, fps: s.klatka.fps, cpu: s.klatka.cpuMs }); }
  const sr = (k) => +(P.reduce((x, p) => x + p[k], 0) / Math.max(1, P.length)).toFixed(3), mx = (k) => +Math.max(...P.map((p) => p[k])).toFixed(3);
  return { n: P.length, krokMs: sr('krok'), krokMaxMs: mx('krok'), aiMs: sr('ai'), aiMaxMs: mx('ai'), fps: sr('fps'), cpuMs: sr('cpu') };
}
const wrogowieAi = async () => (await json(`${HAK}.ai.stan()`)).filter((o) => o.ai && o.strona === 'piraci');
/**
 * Punkt celu na Bellatorze DALEKO od reaktora (dziób; kadłub x −287…+299, komora x 14, z 25, r 26 — `RDZENIE_MODELI`). Sceny,
 * które mają mierzyć ŻYWEGO wroga (odwrót AI, kadr odwrotu), nie celują w [40, 0, 10] — to brzeg komory: Yamato przez pokład
 * zabija rdzeń po ~3 trafieniach (wnętrzności, `docs/nowa-gra/WNETRZNOSCI-2026-12-14.md`).
 */
const DZIOB_BELLATORA = '[200, 0, 10]';
/** Wnętrzności okrętu `id` (rdzeń, silniki, wrak) — krótki napis do logu scen (sceny AI i odwrotu pod wnętrznościami). */
const stanWnetrz = async (id) => { const q = (await json(`${HAK}.wnetrznosci?.stan?.() ?? []`)).find((o) => o.id === id); if (!q) return null;
  return { zyje: !q.zniszczony && q.dzialajacy, wrak: q.wrakPowod, rdzen: q.rdzen, silniki: `${q.silnikiZywe}/${q.silniki}`, ciag: q.ciag }; };
/** Czeka (czas rzeczywisty), aż okręt `id` będzie w walce bliżej niż `odl` j. → { t, stan }. */
async function czekajNaWalke(id, odl = 3800, limitMs = 40000) {
  const t0 = Date.now();
  for (;;) {
    await czekaj(400);
    const o = (await json(`${HAK}.ai.stan()`)).find((q) => q.id === id);
    // podszedł: bliżej niż `odl` albo już trzyma swój dystans bojowy (przy zasięgach ×4 to ~5–6 tys. j. — dalej niż dawne progi)
    if (o && o.cel >= 0 && o.odl > 0 && (o.odl < odl || o.tryb === 'trzyma dystans')) return { t: (Date.now() - t0) / 1000, stan: o };
    if (Date.now() - t0 > limitMs) return { t: null, stan: o || null };
  }
}
/** Kamera wolna nad środkiem odcinka gracz ↔ okręt (fizyka), poza jak rzut izometryczny albo z boku. */
async function kameraMiedzy(pozG, pozW, o = {}) {
  const przes = [(pozW[0] - pozG[0]) / 2, (pozW[1] - pozG[1]) / 2, (pozW[2] - pozG[2]) / 2];
  await json(`${HAK}.kamera({ tryb: 'wolna', az: ${o.az ?? 0}, kat: ${o.kat ?? 40}, zoom: ${o.zoom ?? 0.3}, przes: [${przes}] })`);
  await czekaj(400);
}

/**
 * KADR BITWY (reguła `kamera`, § „Nowa gra: kadr bitwy”; `--sceny kadrWalki`): zasięg dział ×4,
 * wrogi Bellator z AI z prawdziwego F3, gracz bierny. (1) przełącznik „Kamera w walce” = stała — wróg na dystansie bojowym poza
 * kadrem (zachowanie sprzed zmiany); (2) „sama oddala” — czas do zmieszczenia, zoom przed / po, piksele gracza i wroga (rzut
 * prawdziwą kamerą klatki), Atlas w px; (3) koniec walki (wróg usunięty) — opóźnienie i powrót do zoomu gracza; (4) nowa walka,
 * kółko myszy (prawdziwe zdarzenie CDP) — zoom od razu, automat trzyma wybór gracza; (5) ładowanie skoku w walce — kadr gaśnie.
 */
async function scenaKadrWalki() {
  const KD = `${HAK}.kadr`, wynik = { rozm: [W, H] };
  const zoom0 = +(H / 4800).toFixed(5);
  await json(`${HAK}.reset()`); await czekaj(600);
  // gracz bierny: działa i bateria w RĘCE (od kierowania ogniem działa domyślnie na AUTO — strzelałyby do wroga)
  await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`); await json(`${HAK}.walka.ustawAuto?.(2, false) ?? null`);
  await json(`${KD}.nastawy({ tryb: 'stala', granica: 'srednio' })`);
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: ${zoom0} })`); await czekaj(400);
  const kadr = () => json(`${KD}.stan()`);
  /** Piksele gracza i wroga `id` kamerą tej klatki (`rzutNaEkran`, kontrakt `t.cam`) + kokpit i Atlas w px. */
  const piksele = (id) => json(`(async () => { const K = await import('/src/gra/kamera.js'); const w = ${HAK}.wnetrze, c = w.kam.cam, u = w.u;
    const g = w.fiz.gracz, ok = w.fiz.okrety.find((o) => o.id === ${id ?? -1}); const P = (o) => { if (!o) return null; const p = (w.okr3d.obrazOkretu(o)?.rama?.pos) || [o.model.bodies[0].pos.x, o.model.bodies[0].pos.y, o.model.bodies[0].pos.z];
      const e = K.rzutNaEkran(c, u.X + p[0], u.Y + p[1], p[2]); const ob = o.d.obrys; const L = ob ? ob.x1 - ob.x0 : 2 * o.d.promien;
      return { x: Math.round(e.x), y: Math.round(e.y), dlugoscPx: Math.round(L * c.viewH / (2 * e.glebia * Math.tan(c.fov * Math.PI / 360))), wKadrze: e.przed && e.x >= 0 && e.x <= c.viewW && e.y >= 0 && e.y <= c.viewH }; };
    const s = ${IF}.strefyUi?.() || null; const kp = s ? s[3] : null;
    return { gracz: P(g), wrog: P(ok), zoom: +c.zoom.toFixed(5), kokpitY0: kp ? Math.round(kp.y0) : null }; })()`);
  // 1) wróg z F3 podchodzi do walki; potem gracz przestawiony 6,3 tys. j. na południe od niego (dystans z pomiaru przy
  // zasięgach ×4 w gałęzi broni — AI na `main` trzyma ~3 tys. j.), przełącznik „stała” — wróg poza kadrem
  await klawisz('F3'); await czekaj(800);
  const w = (await wrogowieAi()).pop();
  if (!w) { console.log('KADR: F3 nie dodał wroga'); kod = 1; return wynik; }
  wynik.dolot = await czekajNaWalke(w.id, 7000, 45000);
  await czekaj(4000);
  const odl = async () => (await json(`${HAK}.ai.stan()`)).find((q) => q.id === w.id)?.odl ?? null;
  wynik.dystansAi = await odl();
  // gracz `d` j. od wroga: na południe (wróg u góry kadru) albo na wschód (`wschod` — wróg po lewej, szerokość kadru)
  const odsunOd = async (id, d, wschod = false) => { const o = (await json(`${HAK}.ai.stan()`)).find((q) => q.id === id); await json(`${HAK}.ustawGracza('-', ${o.pozycja[0] + (wschod ? d : 0)}, ${o.pozycja[1] - (wschod ? 0 : d)}, ${o.pozycja[2]})`); };
  const odsun = (d, wschod = false) => odsunOd(w.id, d, wschod);
  await odsun(6300); await czekaj(300);
  wynik.stala = { odl: await odl(), kadr: await kadr(), px: await piksele(w.id) };
  await zrzut('30-kadr-1-stala-wrog-poza-kadrem');
  // 2) SAMA ODDALA: przebieg do ustalenia
  await json(`${KD}.nastawy({ tryb: 'sam' })`);
  const t0 = Date.now(), przebieg = [];
  let tMiesci = null, t90 = null;
  while (Date.now() - t0 < 4000) {
    await klatki(3);
    const k = await kadr(), p = await piksele(w.id);
    const t = +((Date.now() - t0) / 1000).toFixed(2);
    przebieg.push({ t, zoom: k.zoomEkran, log: k.log, cel: k.celLog, odl: Math.round(await odl()), wrogY: p.wrog?.y, wKadrze: p.wrog?.wKadrze });
    if (tMiesci === null && p.wrog?.wKadrze) tMiesci = t;
    if (t90 === null && k.celLog < 0 && k.log <= k.celLog * 0.9) t90 = t;
  }
  const pSam = await piksele(w.id), kSam = await kadr();
  wynik.sam = { odl: await odl(), tWKadrze: tMiesci, t90, kadr: kSam, px: pSam, przebieg: przebieg.filter((_, i) => i % 6 === 0) };
  await zrzut('30-kadr-2-sama-oddala');
  // przeregulowanie: człon zoomu dalej niż jego cel (log < cel) przy pierwszym celu przebiegu — wróg potem podchodzi, cel
  // się zmienia i kadr wraca bliżej (to nie przeregulowanie)
  { const c0 = przebieg.find((q) => q.cel < 0)?.cel; wynik.sam.przeregulowanie = c0 === undefined ? 0 : +Math.max(0, ...przebieg.filter((q) => q.cel === c0).map((q) => c0 - q.log)).toFixed(4); }
  const okWroga = pSam.wrog && pSam.wrog.wKadrze && (pSam.kokpitY0 == null || pSam.wrog.y < pSam.kokpitY0);
  console.log(`kadrWalki ${W}×${H}: odl ${Math.round(wynik.sam.odl)} j.; zoom ${zoom0} → ${kSam.zoomEkran} (log ${kSam.log}); wróg w kadrze po ${tMiesci} s, 90% oddalenia po ${t90} s; gracz px ${JSON.stringify(pSam.gracz)}, wróg px ${JSON.stringify(pSam.wrog)}; Atlas ${kSam.atlasPx} px (granica ${Math.round(kSam.zoomGranicy * kSam.dlugoscGracza)} px); przeregulowanie (log) ${wynik.sam.przeregulowanie}`);
  if (!okWroga) { console.log('KADR: wróg poza kadrem albo pod kokpitem po oddaleniu'); kod = 1; }
  if (wynik.stala.px.wrog?.wKadrze) { console.log('KADR: przy „stała” wróg na 6,3 tys. j. był w kadrze — scena nie pokazuje problemu'); kod = 1; }
  // 2b) GRANICA: gracz 65 tys. j. na zachód od wroga (32:9 przy granicy 10% obejmuje ~55 tys. j. wszerz) (poza zasięgiem broni; na wschodzie — Ziemia), namiar T na niego —
  // oddalenie do granicy, kadr pochylony ku celowi, cel za granicą z grotem
  await odsun(-65000, true); await json(`${IF}.namierz(${w.id})`); await czekaj(3000);
  wynik.granica = { odl: await odl(), kadr: await kadr(), px: await piksele(w.id) };
  await zrzut('30-kadr-2b-granica-cel-za-daleko');
  { const p = wynik.granica.kadr.wynik.punkty[1]; wynik.granica.odl = p ? Math.round(Math.hypot(p.dx, p.dy, p.dz)) : null; }
  if (Math.abs(wynik.granica.kadr.zoomEkran - wynik.granica.kadr.zoomGranicy) / wynik.granica.kadr.zoomGranicy > 0.02 || !wynik.granica.px.gracz?.wKadrze) { console.log('KADR: cel za granicą — zoom nie na granicy albo gracz poza kadrem'); kod = 1; }
  console.log(`kadrWalki: granica — odl ${Math.round(wynik.granica.odl)} j., zoom ${wynik.granica.kadr.zoomEkran} (granica ${wynik.granica.kadr.zoomGranicy}), Atlas ${wynik.granica.px.gracz?.dlugoscPx} px, skala ${wynik.granica.kadr.wynik.skala}, wróg w kadrze ${wynik.granica.px.wrog?.wKadrze}`);
  // 2c) PRZEJŚCIE PRZEZ GRANICĘ (cel na zachód, namiar): odległość krokami 250 j. przez granicę — środek kadru z geometrii
  // tej klatki (px od gracza) bez skoku
  { const pr = []; let maxSkok = 0, pop = null;
    const g0 = Math.round(11500 * W / H), g1 = Math.round(15500 * W / H);   // granica przy 10% ≈ 13,9 tys. j. × proporcja (16:9 ~24,6, 32:9 ~49,8)
    for (let d = g0; d <= g1; d += 250) {
      await odsun(-d, true); await klatki(3);
      const k = await kadr(), px = Math.round(Math.hypot(k.wynik.a, k.wynik.b) * k.wynik.zoom);
      pr.push({ d, px, skala: k.wynik.skala, miesci: k.wynik.miesci });
      if (pop !== null) maxSkok = Math.max(maxSkok, Math.abs(px - pop)); pop = px;
    }
    const przejscie = pr.some((q, i) => i > 0 && pr[i - 1].miesci && !q.miesci);
    wynik.przejscieGranicy = { krok: 250, maxSkokPx: maxSkok, przejscie, przebieg: pr };
    console.log(`kadrWalki: przejście przez granicę (cel ${g0}–${g1} j. na zachód, krok 250 j.) — największy skok środka ${maxSkok} px, przejście ${przejscie}`);
    if (!przejscie || maxSkok > W * 0.02) { console.log('KADR: skok środka kadru przy przejściu przez granicę (albo brak przejścia)'); kod = 1; } }
  await json(`${IF}.namierz(null)`); await odsun(6300); await czekaj(2500);

  // 3) KONIEC WALKI: wróg usunięty — opóźnienie, potem powrót do zoomu gracza
  await json(`${HAK}.walka.usunOkret(${w.id})`);
  const t1 = Date.now(), powrot = [];
  let tRusza = null, tKoniec = null;
  while (Date.now() - t1 < 16000) {
    await klatki(3);
    const k = await kadr(), t = +((Date.now() - t1) / 1000).toFixed(2);
    powrot.push({ t, zoom: k.zoomEkran, walka: k.walka });
    if (tRusza === null && k.zoomEkran > kSam.zoomEkran * 1.01) tRusza = t;
    if (tKoniec === null && k.log === 0) { tKoniec = t; break; }
  }
  wynik.koniec = { tRusza, tKoniec, zoom: (await kadr()).zoomEkran, zoomGracza: (await kadr()).zoomGracza };
  await czekaj(300);
  await zrzut('30-kadr-3-po-walce');
  console.log(`kadrWalki: po walce zoom rusza po ${tRusza} s, wraca do zoomu gracza po ${tKoniec} s (${wynik.koniec.zoom} / gracza ${wynik.koniec.zoomGracza})`);
  if (Math.abs(wynik.koniec.zoom - zoom0) / zoom0 > 0.001) { console.log('KADR: kamera nie wróciła do zoomu gracza'); kod = 1; }
  // 3b) CEL WSKAZANY (kierowanie ogniem): neutralna kukła (bez AI) wskazana — cel kadru w zasięgu walki; wskazana daleko
  // (40 tys. j., w progu wskazania) — kadr nie trzyma walki, wraca do zoomu gracza
  { const ok = (await json(`${HAK}.walka.okrety()`)).find((o) => !o.gracz && /fracht/.test(o.model));
    if (!ok) { console.log('KADR: brak kukły frachtowca do wskazania'); kod = 1; }
    else {
      await json(`${HAK}.walka.wskaz(${ok.id})`);
      await json(`${HAK}.ustawGracza('-', ${ok.pozycja[0]}, ${ok.pozycja[1] - 7000}, ${ok.pozycja[2]})`); await czekaj(3000);
      const kW = await kadr(), pW = await piksele(ok.id), cele = await json(`${HAK}.walka.cele()`);
      await zrzut('30-kadr-3b-cel-wskazany');
      await json(`${HAK}.ustawGracza('-', ${ok.pozycja[0]}, ${ok.pozycja[1] - 40000}, ${ok.pozycja[2]})`);
      { const t = Date.now(); while (Date.now() - t < 16000 && (await kadr()).log !== 0) await czekaj(300); }
      const kD = await kadr(), celeD = await json(`${HAK}.walka.cele()`);
      await json(`${HAK}.walka.wskaz(${ok.id})`);   // zdjęcie
      wynik.wskazany = { model: ok.model, lista: cele.lista, walka: kW.walka, log: kW.log, cel: pW.wrog, dalekoLista: celeD.lista, dalekoWalka: kD.walka, dalekoZoom: kD.zoomEkran };
      console.log(`kadrWalki: cel wskazany (${ok.model}, neutralny) 7 tys. j. — walka ${kW.walka}, człon ${kW.log}, w kadrze ${pW.wrog?.wKadrze}; 40 tys. j. — lista ${JSON.stringify(celeD.lista)}, walka ${kD.walka}, zoom ${kD.zoomEkran} (gracza ${zoom0})`);
      if (!kW.walka || !pW.wrog?.wKadrze || kD.walka || Math.abs(kD.zoomEkran - zoom0) / zoom0 > 0.001) { console.log('KADR: cel wskazany — nie trzyma kadru w zasięgu albo trzyma daleko'); kod = 1; }
      await json(`${HAK}.ustawGracza('-', ${ok.pozycja[0]}, ${ok.pozycja[1] - 6000}, ${ok.pozycja[2]})`); await czekaj(500);
    } }
  // 4) KÓŁKO W WALCE (rozstrzygnięcie prowadzącej): działa od razu, trzyma wybór do końca walki, po walce powrót do zoomu
  // gracza SPRZED walki (oddalenie automatu nie zostaje w zoomie gracza)
  await klawisz('F3'); await czekaj(800);
  const w2 = (await wrogowieAi()).pop();
  await czekajNaWalke(w2.id, 7000, 45000); await czekaj(4000);
  const kPrzed = await kadr();
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: Math.round(W / 2), y: Math.round(H * 0.3), deltaX: 0, deltaY: -240 });
  await klatki(2);
  const kZaraz = await kadr();
  await czekaj(400);
  const kPo04 = await kadr();
  await czekaj(3000);
  const kPo3 = await kadr();
  wynik.kolko = { przed: kPrzed.zoomEkran, zaraz: kZaraz.zoomEkran, po04: kPo04.zoomEkran, po3s: kPo3.zoomEkran, reka: kPo3.reka, zoomGracza: kPo3.zoomGracza, px: await piksele(w2.id) };
  await zrzut('30-kadr-4-kolko-w-walce');
  // koniec tej walki — powrót do zoomu gracza sprzed walki
  await json(`${HAK}.walka.usunOkret(${w2.id})`);
  { const t = Date.now(); while (Date.now() - t < 14000 && (await kadr()).log !== 0) await czekaj(300); }
  const kKoniec = await kadr();
  wynik.kolko.poWalce = kKoniec.zoomEkran;
  console.log(`kadrWalki: kółko w walce — zoom ${kPrzed.zoomEkran} → zaraz ${kZaraz.zoomEkran} → 0,4 s ${kPo04.zoomEkran} → 3 s ${kPo3.zoomEkran} (ręka ${kPo3.reka}, zoom gracza ${kPo3.zoomGracza}); po walce ${kKoniec.zoomEkran} (sprzed walki ${zoom0})`);
  if (!(kPo04.zoomEkran > kPrzed.zoomEkran * 1.1) || !kPo3.reka || Math.abs(kPo3.zoomEkran - kPo04.zoomEkran) / kPo04.zoomEkran > 0.02
    || Math.abs(kPo3.zoomGracza - zoom0) / zoom0 > 1e-3 || Math.abs(kKoniec.zoomEkran - zoom0) / zoom0 > 0.01) { console.log('KADR: kółko w walce — nie od razu, automat walczy z ręką albo po walce nie ma powrotu do zoomu sprzed walki'); kod = 1; }
  await zrzut('30-kadr-4b-po-walce-z-kolkiem');
  // 5) SKOK Z WALKI: nowy wróg, oddalenie, CapsLock (ładowanie skoku) — kadr na ekranie (z oddaleniem napędu) bez skoku
  // i bez przybliżania (zoom kamery klatki nie rośnie), człon złożony w zoom gracza; po przerwaniu — powrót do zoomu sprzed walki
  await klawisz('F3'); await czekaj(800);
  const w3 = (await wrogowieAi()).pop();
  await czekajNaWalke(w3.id, 7000, 45000); await czekaj(4000);
  await odsunOd(w3.id, 6300); await czekaj(3000);
  const kWalka = await kadr(), zKam0 = (await json(`${HAK}.kameraKlatki()`)).zoom;
  // CapsLock (warp); przy starcie w studni planety skok nie rusza — wtedy hipercruise (też blokada kadru)
  await json(`${HAK}.naped.warp()`); await klatki(6);
  let rodzaj = 'warp';
  { const st = await json(`${HAK}.naped.stan()`); if (st?.warp?.state === 'idle') { await json(`${HAK}.naped.hiper()`); rodzaj = 'hiper'; } }
  const t2 = Date.now(), skok = [];
  let zMax = 0, zMin = 1e9, zPop = zKam0, skokMax = 0, blokad = 0, skokGdzie = null, skokZlozenia = null;
  while (Date.now() - t2 < 3500) {
    await klatki(1);
    const k = await kadr(), st = await json(`${HAK}.naped.stan()`), zk = (await json(`${HAK}.kameraKlatki()`)).zoom;
    const t = +((Date.now() - t2) / 1000).toFixed(2);
    skok.push({ t, blokada: k.blokada, log: k.log, zoomGracza: k.zoomGracza, zoomKamery: zk, warp: st?.warp?.state, hiper: st?.hiper?.state });
    if (k.blokada) blokad++;
    if (k.blokada && skokZlozenia === null) skokZlozenia = Math.abs(Math.log(zk / zPop));   // pierwsza próbka blokady — złożenie członu
    { const dz = Math.abs(Math.log(zk / zPop)); if (dz > skokMax) { skokMax = dz; skokGdzie = { t, warp: st?.warp?.state, hiper: st?.hiper?.state, blokada: k.blokada, log: k.log, z0: zPop, z1: zk }; } }
    zMax = Math.max(zMax, zk); zMin = Math.min(zMin, zk); zPop = zk;
  }
  await zrzut('30-kadr-5-ladowanie-skoku');
  await json(`${HAK}.naped.przerwij()`);
  await json(`${HAK}.walka.usunOkret(${w3.id})`);
  { const t = Date.now(); while (Date.now() - t < 20000 && ((await kadr()).log !== 0 || (await kadr()).blokada)) await czekaj(300); }
  const kPoSkoku = await kadr();
  wynik.skok = { rodzaj, klatekBlokady: blokad, logPrzed: kWalka.log, zoomKameryPrzed: zKam0, zoomKameryMax: zMax, zoomKameryMin: zMin, najwiekszyKrokLog: +skokMax.toFixed(4), najwiekszyKrokGdzie: skokGdzie, skokZlozenia, poPrzerwaniu: kPoSkoku.zoomEkran, przebieg: skok.filter((_, i) => i % 6 === 0) };
  console.log(`kadrWalki: skok z walki (${rodzaj}, klatek blokady ${blokad}, człon ${kWalka.log}) — zoom kamery ${zKam0.toFixed(4)} → najwyżej ${zMax.toFixed(4)}, najniżej ${zMin.toFixed(4)}, zmiana przy złożeniu członu ${skokZlozenia?.toFixed(4)} (log), największa zmiana na próbkę ${skokMax.toFixed(4)} przy ${JSON.stringify(skokGdzie)}; po przerwaniu i walce ${kPoSkoku.zoomEkran} (sprzed walki ${zoom0})`);
  // kop warpa (impuls −10% przy wejściu w lot) to zamierzony ruch napędu — próg tylko na złożeniu członu
  if (blokad < 10 || kWalka.log > -0.05 || zMax > zKam0 * 1.01 || skokZlozenia === null || skokZlozenia > 0.02 || Math.abs(kPoSkoku.zoomEkran - zoom0) / zoom0 > 0.01) { console.log('KADR: skok z walki — kamera się przybliża, skacze albo nie wraca do zoomu sprzed walki'); kod = 1; }
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: ${zoom0} })`);
  const s = await json(`${HAK}.stats()`);
  wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
  if (s.pipelineSync > 0 || s.bledy.length) { console.log(`KADR: pipeline'y sync ${s.pipelineSync}, błędy ${JSON.stringify(s.bledy.slice(0, 4))}`); kod = 1; }
  return wynik;
}

/**
 * KADR BITWY W ODWROCIE AI (`--sceny kadrOdwrot`; reguła `kamera`, „Nowa gra: kadr bitwy”, pkt 8 przeglądu): tarcze wł.,
 * zasięgi domyślne, wrogi Bellator z AI 9 tys. j., gracz zdejmuje mu tarczę salwą (grupy w RĘCE, ogień przez hak), wróg
 * odchodzi (odwrót) i wraca po odbudowie. Kamery scena NIE rusza: próbki kadru 4 Hz — człon zoomu, walka, zoom na ekranie,
 * odległość i tryb wroga. Liczby: przerwy walki kadru, zakres zoomu, zawrócenia kierunku zoomu (pompowanie).
 */
async function scenaKadrOdwrot() {
  const T = `${HAK}.tarcze`, KD = `${HAK}.kadr`, wyn = {};
  await json(`${HAK}.reset()`); await czekaj(600);
  await json(`${T}.ustaw(true)`);
  await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`); await json(`${HAK}.walka.ustawAuto?.(2, false) ?? null`);
  await json(`${KD}.nastawy({ tryb: 'sam' })`);
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: ${(H / 4800).toFixed(4)} })`);
  await czekaj(1500);
  const idW = await json(`${HAK}.ai.dodaj('bellator', { odl: 9000 })`);
  const w = await czekajNaWalke(idW, 8000, 40000);
  wyn.walkaPoS = w.t;
  const ai = async () => (await json(`${HAK}.ai.stan()`)).find((o) => o.id === idW);
  const probki = [];
  const probka = async (t0, faza) => {
    const k = await json(`${KD}.stan()`), a = await ai();
    probki.push({ t: +((Date.now() - t0) / 1000).toFixed(2), faza, log: k.log, walka: k.walka, sygnal: k.sygnal, zoom: k.zoomEkran, odl: a ? Math.round(a.odl) : null, tryb: a ? a.tryb : null });
  };
  const t0 = Date.now();
  // ostrzał: salwa do zdjęcia tarczy, ogień do wejścia w odwrót
  await json(`${HAK}.walka.celuj({ okret: ${idW}, lokalny: ${DZIOB_BELLATORA} })`);
  await json(`${HAK}.ai.ogienGracza([1, 2, 3], true)`);
  while (Date.now() - t0 < 30000 && (await ai())?.tryb !== 'odwrót' && (await ai())?.dzialajacy) { await czekaj(250); await probka(t0, 'ostrzał'); }
  await json(`${HAK}.ai.ogienGracza([1, 2, 3], false)`); await json(`${HAK}.walka.ogien(false)`); await json(`${HAK}.walka.celuj(null)`);
  wyn.odwrotPoS = +((Date.now() - t0) / 1000).toFixed(1);
  if ((await ai())?.tryb !== 'odwrót') { console.log('KADR-ODWRÓT: wróg nie wszedł w odwrót'); kod = 1; }
  wyn.wrogPrzyOdwrocie = await stanWnetrz(idW);
  // odwrót i powrót: próbki do powrotu do walki (≤ 1,3 × dystans przed) + 5 s
  let maks = 0, tPowrot = null, zrzutDaleko = false;
  while (Date.now() - t0 < 120000) {
    await czekaj(250); await probka(t0, 'odwrót');
    const p = probki[probki.length - 1];
    if (p.odl > maks) maks = p.odl;
    if (!zrzutDaleko && p.tryb === 'odwrót' && maks > 9000 && p.odl < maks - 300) { zrzutDaleko = true; await zrzut('39-kadr-odwrot-najdalej'); }
    if (p.tryb === 'wrak' || !(await ai())?.dzialajacy) { console.log(`KADR-ODWRÓT: wróg zginął w ${p.t} s (${JSON.stringify(await stanWnetrz(idW))})`); kod = 1; break; }
    if (tPowrot === null && p.tryb !== 'odwrót' && p.odl > 0 && p.odl < (w.stan?.odl || 6000) * 1.3) tPowrot = p.t;
    if (tPowrot !== null && p.t - tPowrot > 5) break;
  }
  await zrzut('39-kadr-odwrot-po-powrocie');
  // liczby: przerwy walki kadru, zakres zoomu, zawrócenia kierunku zoomu (zmiana kierunku przy wahaniu > 0,03 w log)
  let przerwy = 0, zaw = 0, kier = 0, ext = probki[0]?.log ?? 0;
  for (let i = 1; i < probki.length; i++) {
    if (probki[i - 1].walka && !probki[i].walka) przerwy++;
    const d = probki[i].log - ext;
    if (kier >= 0 && d < -0.03) { if (kier > 0) zaw++; kier = -1; ext = probki[i].log; }
    else if (kier <= 0 && d > 0.03) { if (kier < 0) zaw++; kier = 1; ext = probki[i].log; }
    else if ((kier > 0 && probki[i].log > ext) || (kier < 0 && probki[i].log < ext)) ext = probki[i].log;
  }
  const zoomy = probki.map((p) => p.zoom);
  wyn.liczby = { probek: probki.length, najdalejWroga: maks, powrotS: tPowrot, przerwyWalki: przerwy, zawroceniaZoomu: zaw, zoomMin: Math.min(...zoomy), zoomMax: Math.max(...zoomy), logMin: Math.min(...probki.map((p) => p.log)) };
  wyn.przebieg = probki.filter((_, i) => i % 4 === 0);
  wyn.wrogNaKoniec = await stanWnetrz(idW);
  console.log(`kadrOdwrot: wnętrzności wroga przy odwrocie ${JSON.stringify(wyn.wrogPrzyOdwrocie)}, na koniec ${JSON.stringify(wyn.wrogNaKoniec)}`);
  console.log(`kadrOdwrot: odwrót po ${wyn.odwrotPoS} s; wróg najdalej ${maks} j., powrót do walki po ${tPowrot} s; walka kadru przerwana ${przerwy}×, zawróceń kierunku zoomu ${zaw}, zoom ${wyn.liczby.zoomMin}–${wyn.liczby.zoomMax}`);
  console.log(`kadrOdwrot przebieg (t s · odl · tryb · log · walka): ${wyn.przebieg.map((p) => `${p.t}·${p.odl}·${p.tryb}·${p.log}·${p.walka ? 'W' : '-'}`).join(' | ')}`);
  if (tPowrot === null) { console.log('KADR-ODWRÓT: wróg nie wrócił'); kod = 1; }
  if (przerwy > 0) { console.log('KADR-ODWRÓT: kadr wrócił do zoomu gracza w trakcie odwrotu (pompowanie)'); kod = 1; }
  await json(`${HAK}.walka.usunOkret(${idW})`);
  const s = await json(`${HAK}.stats()`);
  wyn.pipelineSync = s.pipelineSync; wyn.bledy = s.bledy.length;
  return wyn;
}

/**
 * Scena TARCZE (tarcze 3D — reguła `tarcze`, „Nowa gra: tarcze 3D”): pierwsza kukła Bellator z tarczą; trafienie z boku
 * (wieże Atlasa), z góry i z dołu (strzał testowy), pęknięcie (rakiety testowe), odbudowa (rozruch po przerwie), strzał
 * wroga z AI w gracza, taran przez pole — kamera zablokowana i wolna. Liczby: HP tarcz, zdarzenia, płyty, belki, koszt
 * kroku fizyki z 3 wrogami (tarcze wł. / wył.), czas GPU obrazu tarcz w walce (obraz wł. / wył. na tej samej walce).
 */
async function scenaTarcz() {
  const T = `${HAK}.tarcze`, wyn = {};
  // gracz bierny (scena mierzy pole pod ogniem wroga): działa w RĘCE — automat Tempestów strzelałby sam i trafiał też własny
  // kadłub (linia ognia z mapy wysokości nie łapie każdego przypadku)
  await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`);
  const stanT = () => json(`${T}.stan()`);
  const okr = () => json(`${HAK}.walka.okrety()`);
  const tarczaO = async (id) => (await stanT()).okrety.find((o) => o.id === id);
  const sr = (P, k) => +(P.reduce((a, p) => a + (p[k] || 0), 0) / Math.max(1, P.length)).toFixed(3);
  const pauza = async (wl) => { await json(`${HAK}.ustaw({ pauza: ${wl} })`); await klatki(3); };
  await json(`${HAK}.reset()`); await czekaj(600);
  await json(`${T}.ustaw(true)`); await czekaj(1800);
  wyn.start = (await stanT()).okrety;
  // SPOCZYNEK (po rozruchu pól, bez ostrzału): tarcze niewidoczne — pass tarcz Core3D pomijany (liczniki klatek obrazu)
  {
    const s0 = (await stanT()).obraz; await czekaj(2000); const s1 = (await stanT()).obraz;
    wyn.spoczynek = { klatkiZPassem: s1.klatkiZPassem - s0.klatkiZPassem, klatkiBezPassu: s1.klatkiBezPassu - s0.klatkiBezPassu, aktywne: s1.aktywne };
    if (wyn.spoczynek.klatkiZPassem > 0) { console.log(`TARCZE: pass tarcz w spoczynku (${JSON.stringify(wyn.spoczynek)})`); kod = 1; }
  }
  let O = await okr();
  const B0 = O.find((o) => o.model === 'bellator' && !o.gracz);
  // gracz burtą do kukły Bellator (jak scena salwy): 1500 j. na wschód, dziobem na północ — wieże Atlasa strzelają w burtę
  await json(`${HAK}.ustawGracza('-', ${B0.pozycja[0] + 1500}, ${B0.pozycja[1] - 150}, ${B0.pozycja[2] + 120})`);
  await czekaj(800);
  O = await okr();
  const G = O.find((o) => o.gracz), B = O.find((o) => o.id === B0.id);
  const doB = [B.pozycja[0] - G.pozycja[0], B.pozycja[1] - G.pozycja[1], B.pozycja[2] - G.pozycja[2]];
  const kamB = async (o) => { await json(`${HAK}.kamera({ tryb: 'wolna', az: ${o.az}, kat: ${o.kat}, zoom: ${o.zoom ?? 0.6}, przes: [${doB[0]}, ${doB[1]}, ${doB[2] + (o.dz || 0)}] })`); await klatki(4); };
  const kam40 = async (zoom = 0.3) => { await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: ${zoom} })`); await klatki(4); };
  const blokuje = (await tarczaO(B.id))?.blokuje;
  if (!blokuje) { console.log(`TARCZE: pole Bellatora nie blokuje po rozruchu (${JSON.stringify(wyn.start)})`); kod = 1; }
  // 1) Z BOKU: Tempesty Atlasa w burtę Bellatora; zrzuty w pauzie (efekt zamrożony w chwili ostrzału)
  const hp0 = (await tarczaO(B.id)).val, pl0 = B.plytyOderwane;
  await json(`${HAK}.walka.celuj({ okret: ${B.id}, lokalny: [40, 0, 10] })`); await czekaj(2500);
  await json(`${HAK}.walka.ustaw({ grupa: 1 })`); await json(`${HAK}.walka.ogien(true)`);
  await czekaj(1400);
  await pauza(true);
  await kam40(0.3); await zrzut('30-tarcza-bok-40');
  await kamB({ az: 90, kat: 62, zoom: 0.8 }); await zrzut('30b-tarcza-bok-wolna');
  await kamB({ az: 70, kat: 78, zoom: 1.5 }); await zrzut('30c-tarcza-bok-wolna-blisko');
  await pauza(false);
  await json(`${HAK}.walka.ogien(false)`); await czekaj(500);
  O = await okr();
  wyn.bok = { hpPrzed: hp0, hpPo: (await tarczaO(B.id)).val, plytyPrzed: pl0, plytyPo: O.find((o) => o.id === B.id).plytyOderwane };
  if (!(wyn.bok.hpPo < hp0)) { console.log('TARCZE: ostrzał z boku nie zdjął HP tarczy'); kod = 1; }
  if (wyn.bok.plytyPo !== pl0) { console.log(`TARCZE: przez aktywne pole odpadły płyty (${pl0} → ${wyn.bok.plytyPo})`); kod = 1; }
  // 2) Z GÓRY i 3) Z DOŁU: strzał testowy (promień) pionowo w Bellatora; wynik strzału = trafienie kadłuba albo nie
  for (const [nazwa, kier, plik, kamW] of [['gora', [0, 0, -1], '31-tarcza-z-gory', { az: 30, kat: 35, zoom: 0.8 }], ['dol', [0, 0, 1], '32-tarcza-z-dolu', { az: 90, kat: 88, zoom: 0.8, dz: -120 }]]) {
    const h0 = (await tarczaO(B.id)).val;
    let kadlub = 0;
    for (let i = 0; i < 10; i++) { const r = await json(`${HAK}.strzal('${i % 4 === 3 ? 'ciezka' : 'lekka'}', { cel: 'bellator', dx: ${-150 + i * 30}, dy: ${(i % 3 - 1) * 50}, kierunek: [${kier}] })`); if (r && r.trafienie) kadlub++; }
    await klatki(3);
    await pauza(true);
    await kam40(0.3); await zrzut(`${plik}-40`);
    await kamB(kamW); await zrzut(`${plik}-wolna`);
    await pauza(false);
    wyn[nazwa] = { hpPrzed: h0, hpPo: (await tarczaO(B.id)).val, trafienKadluba: kadlub };
    if (!(wyn[nazwa].hpPo < h0) || kadlub) { console.log(`TARCZE: strzał ${nazwa} — pole nie zatrzymało (${JSON.stringify(wyn[nazwa])})`); kod = 1; }
  }
  // 4) PĘKNIĘCIE: rakiety testowe (1000) do zera HP; pauza zaraz po pęknięciu i w trakcie kruszenia
  let st = await tarczaO(B.id), n = 0;
  while (st.val > 0 && n < 14) { await json(`${HAK}.strzal('rakieta', { cel: 'bellator', dx: 30, dy: 0, kierunek: [0.55, 0, -0.83] })`); n++; st = await tarczaO(B.id); }
  await klatki(2); await pauza(true);
  await kam40(0.3); await zrzut('33-tarcza-pekniecie-40');
  await kamB({ az: 60, kat: 50, zoom: 0.8 }); await zrzut('33b-tarcza-pekniecie-wolna');
  await pauza(false); await czekaj(350); await pauza(true);
  await zrzut('33c-tarcza-pekniecie-pozniej');
  await pauza(false);
  st = await tarczaO(B.id);
  wyn.pekniecie = { rakiet: n, stan: st.stan, val: st.val, blokuje: st.blokuje, obraz: (await stanT()).obraz.pekniecia };
  if (st.blokuje) { console.log('TARCZE: po zerze HP pole dalej blokuje'); kod = 1; }
  // przy zdjętej tarczy strzał trafia kadłub
  const r0 = await json(`${HAK}.strzal('rakieta', { cel: 'bellator', dx: 0, dy: 0, kierunek: [0, 0, -1] })`);
  wyn.bezTarczy = r0;
  if (!r0?.trafienie) { console.log(`TARCZE: bez tarczy strzał nie trafił kadłuba (${JSON.stringify(r0)})`); kod = 1; }
  // 5) ODBUDOWA: przerwa w ostrzale (5,2 s) + ładowanie do 20% (4,5 s) → rozruch (widoczny)
  const t0 = Date.now();
  while (Date.now() - t0 < 16000 && (await tarczaO(B.id)).stan !== 1) await czekaj(100);
  wyn.odbudowa = { poS: +((Date.now() - t0) / 1000).toFixed(1), stan: (await tarczaO(B.id)).stan };
  await czekaj(150); await pauza(true);
  await kam40(0.3); await zrzut('34-tarcza-rozruch-40');
  await kamB({ az: 60, kat: 50, zoom: 0.8 }); await zrzut('34b-tarcza-rozruch-wolna');
  await pauza(false); await czekaj(900);
  wyn.odbudowa.poRozruchu = await tarczaO(B.id);
  if (wyn.odbudowa.stan !== 1 || !wyn.odbudowa.poRozruchu.blokuje) { console.log(`TARCZE: brak rozruchu po odbudowie (${JSON.stringify(wyn.odbudowa)})`); kod = 1; }
  // 6) STRZAŁ WROGA W GRACZA: wrogi Bellator z AI, gracz bierny — HP tarczy gracza spada, płyty gracza całe
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.2 })`);
  const g0 = (await stanT()).okrety.find((o) => o.model === 'atlas');
  const plG0 = (await okr()).find((o) => o.gracz).plytyOderwane;
  const idW = await json(`${HAK}.ai.dodaj('bellator', { odl: 3200 })`);
  const w = await czekajNaWalke(idW, 4200, 40000);
  { const t1 = Date.now(); while (Date.now() - t1 < 20000 && (await stanT()).okrety.find((o) => o.model === 'atlas').val >= g0.val - 400) await czekaj(300); }
  await czekaj(200); await pauza(true);
  const pozW = (await okr()).find((o) => o.id === idW)?.pozycja, pozG = (await okr()).find((o) => o.gracz).pozycja;
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.22 })`); await klatki(4);
  await zrzut('35-tarcza-gracza-ostrzal-40');
  if (pozW) { await kameraMiedzy(pozG, pozW, { az: -40, kat: 66, zoom: 0.35 }); await zrzut('35b-tarcza-gracza-ostrzal-wolna'); }
  if (pozW) {
    // z bliska od strony wroga: kamera nad graczem, patrzy w stronę gracza od wroga (azymut z kierunku gracz → wróg)
    const az = Math.atan2(-(pozW[0] - pozG[0]), pozW[1] - pozG[1]) * 180 / Math.PI + 180;
    await json(`${HAK}.kamera({ tryb: 'wolna', az: ${az.toFixed(1)}, kat: 62, zoom: 0.5, przes: [0, 0, 0] })`); await klatki(4);
    await zrzut('35c-tarcza-gracza-z-bliska');
  }
  await pauza(false);
  const g1 = (await stanT()).okrety.find((o) => o.model === 'atlas');
  wyn.wrog = { walkaPoS: w.t, hpGraczaPrzed: g0.val, hpGraczaPo: g1.val, plytyGraczaPrzed: plG0, plytyGraczaPo: (await okr()).find((o) => o.gracz).plytyOderwane };
  if (!(g1.val < g0.val)) { console.log('TARCZE: strzały wroga nie trafiły pola gracza'); kod = 1; }
  if (g1.val > 0 && wyn.wrog.plytyGraczaPo !== plG0) { console.log('TARCZE: gracz stracił płyty przy aktywnym polu'); kod = 1; }
  // 7) KOSZT: krok fizyki z 3 wrogami (tarcze wł. / wył.), czas GPU obrazu tarcz w tej walce (obraz wł. / wył.)
  await json(`${HAK}.ai.dodaj('bellator', { odl: 3600 })`); await json(`${HAK}.ai.dodaj('iron-skull', { odl: 3600 })`);
  await czekaj(9000);
  await json(`${HAK}.walka.celuj({ okret: ${idW}, lokalny: [40, 0, 10] })`); await json(`${HAK}.ai.ogienGracza([1, 2], true)`);
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.2 })`);
  await czekaj(1500);
  await pauza(true); await zrzut('36-tarcze-bitwa-trzech-40'); await pauza(false);
  const probki = async (ms) => { const P = [], t2 = Date.now(); while (Date.now() - t2 < ms) { await czekaj(250); const s = await json(`${HAK}.stats()`); const ob = (await stanT()).obraz; P.push({ krok: s.fizyka.krokMs, gpu: s.klatka.gpuMs, cpu: s.klatka.cpuMs, akt: ob.aktywne }); } return { krokMs: sr(P, 'krok'), gpuMs: sr(P, 'gpu'), cpuMs: sr(P, 'cpu'), slotyAktywne: sr(P, 'akt'), n: P.length }; };
  const ab = [];
  for (let r = 0; r < 3; r++) {
    await json(`${T}.widoczne(true)`); const a = await probki(2500);
    await json(`${T}.widoczne(false)`); const b = await probki(2500);
    ab.push({ obrazWl: a, obrazWyl: b });
  }
  await json(`${T}.widoczne(true)`);
  // PEŁNA PULA: 12 okrętów z tarczą (9 Bellatorów bez AI obok gracza + kukły + gracz), stres obrazu (sztuczne trafienia
  // tylko w obrazie — tarcze stale obudzone), czas GPU obraz wł. / wył. na tej samej klatce
  await json(`${HAK}.ai.ogienGracza([1, 2], false)`); await json(`${HAK}.walka.ogien(false)`);
  {
    const gp = (await okr()).find((o) => o.gracz).pozycja;
    for (let i = 0; i < 9; i++) await json(`${HAK}.walka.dodajOkret('bellator', { x: ${gp[0]} + ${-2400} + ${i % 3} * 1600, y: ${gp[1]} + ${1800} + ${Math.floor(i / 3)} * 1100, z: ${gp[2]}, kurs: 0 })`);
    await czekaj(1500);
    await json(`${T}.stres(12)`); await czekaj(1500);
    await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 50, zoom: 0.07, przes: [0, 3000, 0] })`); await klatki(4);
    await pauza(true); await zrzut('36b-tarcze-12-slotow-wolna'); await pauza(false);
    const st12 = [];
    for (let r = 0; r < 3; r++) {
      await json(`${T}.widoczne(true)`); const a = await probki(2500);
      await json(`${T}.widoczne(false)`); const b = await probki(2500);
      st12.push({ obrazWl: a, obrazWyl: b });
    }
    await json(`${T}.widoczne(true)`); await json(`${T}.stres(0)`);
    wyn.koszt12 = st12;
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.2 })`);
  }
  const kroki = [];
  for (let r = 0; r < 2; r++) {
    await json(`${T}.ustaw(true)`); await czekaj(800); const a = await probki(3000);
    await json(`${T}.ustaw(false)`); await czekaj(800); const b = await probki(3000);
    kroki.push({ tarczeWl: a, tarczeWyl: b });
  }
  const rdzen = await json(`${HAK}.walka.stats()`);
  wyn.koszt = { gpu: ab, kroki, rdzen: { testyTarcz: rdzen.rdzen.testyTarcz, msTarcze: +rdzen.rdzen.msTarcze.toFixed(2), trafieniaTarcz: rdzen.rdzen.trafieniaTarcz, msKrokWalki: rdzen.rdzen.msKrok } };
  await json(`${HAK}.ai.ogienGracza([1, 2], false)`); await json(`${HAK}.walka.ogien(false)`); await json(`${HAK}.walka.celuj(null)`);
  await json(`${T}.ustaw(true)`);
  wyn.obrazPoBitwie = (await stanT()).obraz;
  // 8) TARAN przez pole: Atlas w pierwszą kukłę (pole nie zatrzymuje kadłuba — belki pękają jak bez tarczy)
  await json(`${HAK}.reset()`); await czekaj(600); await json(`${T}.ustaw(true)`); await czekaj(1500);
  const bel0 = (await json(`${HAK}.stats()`)).fizyka.kukly[0].belkiZerwane;
  wyn.taranWynik = await json(`${HAK}.taran(300, 'prawa')`);
  await czekaj(2000);
  wyn.taran = { belkiPrzed: bel0, belkiPo: (await json(`${HAK}.stats()`)).fizyka.kukly[0].belkiZerwane };
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.3 })`); await klatki(4);
  await zrzut('37-taran-przez-pole-40');
  if (!(wyn.taran.belkiPo > bel0)) { console.log('TARCZE: taran nie zerwał belek (pole zatrzymało kadłub?)'); kod = 1; }
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.25 })`);
  const s = await json(`${HAK}.stats()`);
  wyn.pipelineSync = s.pipelineSync; wyn.bledy = s.bledy.length; wyn.koniec = await stanT();
  console.log(`tarcze: bok ${JSON.stringify(wyn.bok)}; góra ${JSON.stringify(wyn.gora)}; dół ${JSON.stringify(wyn.dol)}; pęknięcie ${JSON.stringify(wyn.pekniecie)}; odbudowa ${JSON.stringify({ poS: wyn.odbudowa.poS })}; wróg ${JSON.stringify(wyn.wrog)}; taran ${JSON.stringify(wyn.taran)}; obraz ${JSON.stringify(wyn.obrazPoBitwie)}`);
  console.log(`tarcze — koszt: ${JSON.stringify(wyn.koszt)}; 12 slotów: ${JSON.stringify(wyn.koszt12)}; spoczynek: ${JSON.stringify(wyn.spoczynek)}`);
  // dalsze sceny liczą trafienia w płyty — tarcze znów wył. (jak po scenie `start`), chyba że `--tarcze wl`
  if (args.tarcze !== 'wl') await json(`${T}.ustaw(false)`);
  return wyn;
}

/**
 * Scena TARCZE DAWNE (wygląd „jak w starej grze” — reguła `tarcze`, „Nowa gra: tarcze 3D”, runda 3): kadry porównawcze
 * z demem dawnej tarczy (`dema/tarcza-webgpu.html`): pojedyncze trafienie (chwila, 0,2 s, 0,5 s), seria w jeden punkt,
 * ciężkie trafienie (klasa special) z rozbiciem kadru na warstwy (płytki / iskry / poświata / światła), pęknięcie, rozruch,
 * tarcza pokazana (tryb TARCZE gracza, klawisz V) i te same kadry w wyglądzie uproszczonym. Kamera wolna przy Bellatorze.
 */
async function scenaTarczeDawne() {
  const T = `${HAK}.tarcze`, wyn = {};
  await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`);
  const stanT = () => json(`${T}.stan()`);
  const okr = () => json(`${HAK}.walka.okrety()`);
  const tarczaO = async (id) => (await stanT()).okrety.find((o) => o.id === id);
  const pauza = async (wl) => { await json(`${HAK}.ustaw({ pauza: ${wl} })`); await klatki(3); };
  await json(`${HAK}.reset()`); await czekaj(600);
  await json(`${T}.ustaw(true)`); await json(`${T}.wyglad('dawny')`); await czekaj(2200);
  let O = await okr();
  const B0 = O.find((o) => o.model === 'bellator' && !o.gracz);
  await json(`${HAK}.ustawGracza('-', ${B0.pozycja[0] + 2600}, ${B0.pozycja[1] - 150}, ${B0.pozycja[2] + 120})`);
  await czekaj(800);
  O = await okr();
  const G = O.find((o) => o.gracz), B = O.find((o) => o.id === B0.id);
  const doB = [B.pozycja[0] - G.pozycja[0], B.pozycja[1] - G.pozycja[1], B.pozycja[2] - G.pozycja[2]];
  const kamB = async (o = {}) => { await json(`${HAK}.kamera({ tryb: 'wolna', az: ${o.az ?? 75}, kat: ${o.kat ?? 62}, zoom: ${o.zoom ?? 1.1}, przes: [${doB[0]}, ${doB[1]}, ${doB[2]}] })`); await klatki(4); };
  const strzal = (bron, dx = 0, dy = 0, kier = '[-1, 0, -0.35]') => json(`${HAK}.strzal('${bron}', { cel: 'bellator', dx: ${dx}, dy: ${dy}, kierunek: ${kier} })`);
  const odczekaj = async () => { await pauza(false); await czekaj(4800); };
  const przebieg = async (prefix) => {
    await kamB();
    // 1) pojedyncze trafienie (lekka — klasa main)
    await strzal('lekka', 40, 0); await klatki(2); await pauza(true); await zrzut(`${prefix}1-trafienie-chwila`);
    await pauza(false); await czekaj(200); await pauza(true); await zrzut(`${prefix}1-trafienie-0.2s`);
    await pauza(false); await czekaj(300); await pauza(true); await zrzut(`${prefix}1-trafienie-0.5s`);
    await odczekaj();
    // 2) seria w jeden punkt (20 × lekka, ~co 3 klatki)
    for (let i = 0; i < 20; i++) { await strzal('lekka', -60 + (i % 3) * 4, 30); await klatki(3); }
    await pauza(true); await zrzut(`${prefix}2-seria`);
    await pauza(false); await czekaj(500); await pauza(true); await zrzut(`${prefix}2-seria-po-0.5s`);
    await odczekaj();
    // 3) ciężkie trafienie (klasa special); rozbicie na warstwy w tej samej klatce (tylko wygląd dawny)
    const t3 = (await stanT()).obraz.trafienia, hp3 = (await tarczaO(B.id)).val;
    const r3 = await strzal('ciezka', 40, 0); await klatki(2); await pauza(true); await zrzut(`${prefix}3-ciezkie-chwila`);
    wyn[`${prefix}ciezkie`] = { wynik: r3, trafienPola: (await stanT()).obraz.trafienia - t3, hpPrzed: hp3, hpPo: (await tarczaO(B.id)).val };
    if (prefix === 'D') {
      for (const [w, o] of [['bez-iskier', '{ iskry: true }'], ['bez-poswiaty', '{ poswiata: true }'], ['bez-plytek', '{ plytki: true }'], ['same-swiatla', '{ plytki: true, iskry: true, poswiata: true, dist: true }']]) {
        await json(`${T}.warstwy(${o})`); await klatki(3); await zrzut(`${prefix}3-ciezkie-chwila-${w}`);
        await json(`${T}.warstwy({ plytki: false, iskry: false, poswiata: false, czasza: false, dist: false })`);
      }
      await klatki(3);
    }
    await pauza(false); await czekaj(300); await pauza(true); await zrzut(`${prefix}3-ciezkie-0.3s`);
    await odczekaj();
    // to samo ciężkie trafienie w ZWYKŁYM kadrze gry (kamera zablokowana 40°, przybliżenie 0,2 — gracz i Bellator w kadrze); dawne
    // nastawy strojono pod kamerę z góry z daleka (porównanie z demem: `tarcza-demo-kadry.mjs`, d3)
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.2 })`); await klatki(4);
    await strzal('ciezka', 40, 0); await klatki(2); await pauza(true); await zrzut(`${prefix}3-ciezkie-chwila-40`);
    await odczekaj(); await kamB();
    if (prefix === 'D') {
      // to samo ciężkie trafienie bez świateł trafień (dawne światła × 0)
      await json(`(() => { ${T}.dawne.lights = 0; return true; })()`);
      await strzal('ciezka', 40, 0); await klatki(2); await pauza(true); await zrzut(`${prefix}3-ciezkie-chwila-bez-swiatel`);
      await json(`(() => { ${T}.dawne.lights = 1; return true; })()`);
      await odczekaj();
    }
    // 4) pęknięcie: rakiety do zera HP, kadry w trakcie kruszenia
    let st = await tarczaO(B.id), n = 0;
    while (st.val > 0 && n < 20) { await strzal('rakieta', 30, 0, '[-0.6, 0, -0.8]'); n++; st = await tarczaO(B.id); }
    await klatki(2); await pauza(true); await zrzut(`${prefix}4-pekniecie-chwila`);
    if (prefix === 'D') {
      for (const [w, o] of [['bez-iskier', '{ iskry: true }'], ['bez-poswiaty', '{ poswiata: true }'], ['bez-plytek', '{ plytki: true }'], ['bez-dist', '{ dist: true }']]) {
        await json(`${T}.warstwy(${o})`); await klatki(3); await zrzut(`${prefix}4-pekniecie-chwila-${w}`);
        await json(`${T}.warstwy({ plytki: false, iskry: false, poswiata: false, czasza: false, dist: false })`);
      }
      await klatki(3);
    }
    await pauza(false); await czekaj(250); await pauza(true); await zrzut(`${prefix}4-pekniecie-0.25s`);
    await pauza(false); await czekaj(400); await pauza(true); await zrzut(`${prefix}4-pekniecie-0.65s`);
    await pauza(false);
    // 5) rozruch po odbudowie
    const t0 = Date.now();
    while (Date.now() - t0 < 16000 && (await tarczaO(B.id)).stan !== 1) await czekaj(100);
    await czekaj(120); await pauza(true); await zrzut(`${prefix}5-rozruch-0.1s`);
    await pauza(false); await czekaj(250); await pauza(true); await zrzut(`${prefix}5-rozruch-0.35s`);
    await pauza(false); await czekaj(1200);
    return n;
  };
  const fazy = wyn.wyparteFazy = [];
  const faza = async (n) => { const o = (await stanT()).obraz; fazy.push([n, o.przydzialy, o.wyparte]); };
  await faza('start');
  wyn.rakietDawny = await przebieg('D');
  await faza('po D');
  // 6) TARCZA POKAZANA (tryb TARCZE gracza): kamera przy graczu
  await json(`${T}.postawa(true)`); await czekaj(1500);
  wyn.postawa = (await stanT()).okrety.find((o) => o.model === 'atlas');
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.3 })`); await klatki(4);
  await pauza(true); await zrzut('D6-pokazana-40'); await pauza(false);
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 40, kat: 60, zoom: 0.55, przes: [0, 0, 0] })`); await czekaj(700);
  await pauza(true); await zrzut('D6-pokazana-wolna');
  await json(`${T}.warstwy({ dist: true })`); await klatki(3); await zrzut('D6-pokazana-wolna-bez-dist');
  await json(`${T}.warstwy({ dist: false })`); await klatki(3); await pauza(false);
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 120, kat: 80, zoom: 0.9, przes: [0, 0, 0] })`); await czekaj(700);
  await pauza(true); await zrzut('D6-pokazana-wolna-bok'); await pauza(false);
  // pkt 5 przeglądu rundy 3: przy polu pokazanym budzi się druga tarcza (trafienie w Bellatora) — zero pipeline'ów w klatce
  { await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.12 })`); await klatki(4);   // gracz i Bellator w kadrze
    const s0 = (await json(`${HAK}.stats()`)).pipelineSync;
    for (let i = 0; i < 3; i++) { await strzal('lekka', 40 * i, 0); await klatki(3); }
    await czekaj(400);
    wyn.pokazanaIDruga = { syncPrzed: s0, syncPo: (await json(`${HAK}.stats()`)).pipelineSync, aktywne: (await stanT()).obraz.aktywne };
    if (wyn.pokazanaIDruga.syncPo !== s0) { console.log(`TARCZE DAWNE: pipeline w klatce przy drugiej tarczy (${JSON.stringify(wyn.pokazanaIDruga)})`); kod = 1; } }
  // tryb TARCZE bez skutku przy wyłączonych tarczach (rozstrzygnięcie 2026-12-15)
  await json(`${T}.ustaw(false)`); await czekaj(900);
  wyn.postawaBezTarcz = (await stanT()).okrety.find((o) => o.model === 'atlas') || null;
  if (wyn.postawaBezTarcz?.postawa) { console.log('TARCZE DAWNE: tryb TARCZE działa przy wyłączonych tarczach'); kod = 1; }
  await json(`${T}.ustaw(true)`); await czekaj(1500);
  wyn.postawaLot = (await json(`${HAK}.stats()`)).gracz || null;
  await json(`${T}.postawa(false)`); await czekaj(800);
  wyn.poPostawie = (await stanT()).okrety.find((o) => o.model === 'atlas');
  await faza('po pokazanej');
  // GASZENIE pola (przełącznik „Tarcze” wył.) i ponowny rozruch — kamera przy Bellatorze
  await kamB();
  await json(`${T}.ustaw(false)`); await czekaj(150); await pauza(true); await zrzut('D7-gaszenie-0.15s'); await pauza(false);
  await czekaj(1200);
  await json(`${T}.ustaw(true)`); await czekaj(250); await pauza(true); await zrzut('D7-rozruch-po-wlaczeniu-0.25s'); await pauza(false);
  await czekaj(1500);
  // więcej obudzonych tarcz niż slotów — scena `tarczeSloty` (tu bez dodatkowych okrętów: kadry D i U tej samej sceny)
  // 7) te same kadry w wyglądzie uproszczonym
  await json(`${T}.wyglad('uproszczony')`); await czekaj(300);
  wyn.rakietUproszczony = await przebieg('U');
  await faza('po U');
  await json(`${T}.wyglad('dawny')`);
  const s = await json(`${HAK}.stats()`);
  wyn.pipelineSync = s.pipelineSync; wyn.bledy = s.bledy.length; wyn.obraz = (await stanT()).obraz;
  console.log(`tarczeDawne: przydziały / wyparcia po fazach ${JSON.stringify(fazy)}`);
  console.log(`tarczeDawne: ciężkie ${JSON.stringify([wyn.Dciezkie, wyn.Uciezkie])}; druga przy pokazanej ${JSON.stringify(wyn.pokazanaIDruga)}; tryb bez tarcz ${JSON.stringify(wyn.postawaBezTarcz?.postawa)}`);
  console.log(`tarczeDawne: ${JSON.stringify({ rakiet: wyn.rakietDawny, postawa: wyn.postawa, poPostawie: wyn.poPostawie, sync: wyn.pipelineSync, bledy: wyn.bledy, obraz: wyn.obraz })}`);
  if (!wyn.postawa?.postawa) { console.log('TARCZE DAWNE: tryb TARCZE nie doszedł do lustra'); kod = 1; }
  if (args.tarcze !== 'wl') await json(`${T}.ustaw(false)`);
  return wyn;
}

/**
 * Scena TARCZE KOSZT (runda 3): czas GPU obrazu tarcz przy 1 i 12 obudzonych tarczach (stres obrazu — sztuczne trafienia
 * tylko w obrazie, rdzeń bez zmian) w wyglądzie dawnym, uproszczonym i z obrazem wyłączonym, na tej samej scenie, rundami
 * na zmianę; do tego tarcza pokazana (tryb TARCZE gracza) wł. / wył. Liczby: `Core3D.gpuFrameMs` i `gpuComputeMs`.
 */
async function scenaTarczeKoszt() {
  const T = `${HAK}.tarcze`, wyn = { rozm: `${W}x${H}` };
  await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`);
  await json(`${HAK}.reset()`); await czekaj(600);
  await json(`${T}.ustaw(true)`); await czekaj(1500);
  const gp = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz).pozycja;
  for (let i = 0; i < 9; i++) await json(`${HAK}.walka.dodajOkret('bellator', { x: ${gp[0]} + ${-2400} + ${i % 3} * 1600, y: ${gp[1]} + ${1800} + ${Math.floor(i / 3)} * 1100, z: ${gp[2]}, kurs: 0 })`);
  await czekaj(2500);
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 50, zoom: 0.07, przes: [0, 3000, 0] })`); await klatki(4);
  await czekaj(6000);   // ustalenie (nowe okręty, pas, rozgrzewka w tle) przed pierwszą rundą
  const probki = async (ms) => {
    const P = [], t2 = Date.now();
    while (Date.now() - t2 < ms) {
      await czekaj(200);
      const g = await json(`(async () => { const C = (await import('/src/3d/core3d.js')).Core3D; return { gpu: C.gpuFrameMs, comp: C.gpuComputeMs }; })()`);
      const ob = (await json(`${T}.stan()`)).obraz;
      if (Number.isFinite(g.gpu)) P.push({ gpu: g.gpu, comp: g.comp || 0, akt: ob.aktywne });
    }
    const sr = (k) => +(P.reduce((a, p) => a + p[k], 0) / Math.max(1, P.length)).toFixed(3);
    const med = (k) => { const v = P.map((p) => p[k]).sort((a, b) => a - b); return +(v[Math.floor(v.length / 2)] || 0).toFixed(3); };
    return { gpuMs: sr('gpu'), gpuMed: med('gpu'), computeMs: sr('comp'), aktywne: sr('akt'), n: P.length };
  };
  // dawny / bez iskier (rysunek i dispatch zostają — tylko siatka) / bez płytek / uproszczony / obraz wyłączony
  const warianty = [['dawny', true], ['uproszczony', true], ['dawny', false]];
  for (const n of [1, 12]) {
    await json(`${T}.stres(${n})`); await czekaj(1500);
    if (n === 12) { await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3); await zrzut('K-12-slotow'); await json(`${HAK}.ustaw({ pauza: false })`); }
    const rundy = [];
    for (let r = 0; r < 3; r++) {
      const runda = {};
      for (const [w, wid] of warianty) {
        await json(`${T}.wyglad('${w === 'uproszczony' ? 'uproszczony' : 'dawny'}')`); await json(`${T}.widoczne(${wid})`);
        await json(`${T}.warstwy({ iskry: ${w === 'dawnyBezIskier'}, plytki: ${w === 'dawnyBezPlytek'}, dist: ${w === 'dawnyBezPlytek'}, poswiata: ${w === 'dawnyBezPlytek'} })`);
        await json(`(() => { ${T}.dawne.compute = ${w !== 'dawnyBezCompute'}; return true; })()`);
        await czekaj(500);
        runda[wid ? w : 'bezObrazu'] = await probki(2500);
        await json(`${T}.warstwy({ iskry: false, plytki: false, dist: false, poswiata: false })`);
        await json(`(() => { ${T}.dawne.compute = true; return true; })()`);
      }
      rundy.push(runda);
    }
    wyn[`sloty${n}`] = rundy;
    await json(`${T}.widoczne(true)`); await json(`${T}.wyglad('dawny')`);
  }
  await json(`${T}.stres(0)`); await czekaj(5000);
  // OBCIĄŻENIA (przegląd rundy 4): obraz dawny wł. / wył. na tej samej scenie — (a) pełny pierścień iskier: 12 tarcz, same
  // ciężkie trafienia co 0,12 s; (b) pęknięcie 12 tarcz naraz (tylko w obrazie, co 1,5 s); (c) 40 tarcz pod ogniem
  // rozłożonym (wymiana slotów) — dodatkowe 28 okrętów
  const obc = wyn.obciazenia = {};
  const ab = async (nazwa, wlacz, wylacz) => {
    const R = [];
    for (let r = 0; r < 2; r++) {
      await json(`${T}.widoczne(true)`); await wlacz(); const a = await probki(2500);
      await json(`${T}.widoczne(false)`); const b = await probki(2500);
      R.push({ dawny: a, bezObrazu: b });
    }
    await json(`${T}.widoczne(true)`); if (wylacz) await wylacz(); await czekaj(3000);
    obc[nazwa] = R;
  };
  await ab('iskryPelne', async () => { await json(`${T}.stres(12, 0, true)`); await czekaj(800); },
    async () => { await json(`${T}.stres(0)`); });
  { const o = (await json(`${T}.stan()`)).obraz; obc.iskry = { lukDawnej: o.iskryDawneLuk, wyemitowane: o.iskryDawneWyemitowane }; }
  await ab('pekniecie12', async () => {
    await json(`(async () => { const h = ${T}; h.pekniecieObrazu(12); if (!h._pekT) h._pekT = setInterval(() => h.pekniecieObrazu(12), 1500); return true; })()`);
    await czekaj(300);
  }, async () => { await json(`(() => { clearInterval(${T}._pekT); ${T}._pekT = null; return true; })()`); });
  for (let i = 0; i < 28; i++) await json(`${HAK}.walka.dodajOkret('bellator', { x: ${gp[0]} + ${-5600} + ${i % 8} * 1600, y: ${gp[1]} + ${4000} + ${Math.floor(i / 8)} * 1100, z: ${gp[2]}, kurs: 0 })`);
  await czekaj(2500);
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 45, zoom: 0.045, przes: [0, 4000, 0] })`); await klatki(4);
  await ab('wymiana40', async () => { await json(`${T}.stres(40, 30)`); await czekaj(800); }, async () => { await json(`${T}.stres(0)`); });
  await json(`${HAK}.reset()`); await czekaj(600); await json(`${T}.ustaw(true)`); await czekaj(1500);
  // (d) OBRONA PUNKTOWA (CIWS / laser PD idą przez `_zderzenie` — trafienia klasy pd w pola): trzy Bellatory z PD i Atlas
  // z PD strzelają do siebie salwami rakiet co 1,5 s przy włączonych tarczach
  {
    const Wk = `${HAK}.walka`;
    for (const o of await json(`${Wk}.okrety()`)) if (!o.gracz) await json(`${Wk}.usunOkret(${o.id})`);
    await json(`${Wk}.ustawAuto(1, false)`); await json(`${Wk}.ustawAuto(2, false)`);
    await json(`${Wk}.ustawObrone('wszyscy')`);
    const ids = [];
    for (const bok of [-1800, 0, 1800]) ids.push(await json(`${HAK}.ai.dodaj('bellator', { odl: 9000, bok: ${bok}, strona: 'piraci', ai: false })`));
    // bierne kukły (bez AI) mają obronę punktową wyłączoną (`obronaAktywna`) — scena mierzy PD, więc włącza ją jawnie
    for (const id of ids) await json(`${Wk}.obronaOkretu(${id}, true)`);
    await czekaj(1500);
    const gid = (await json(`${Wk}.okrety()`)).find((o) => o.gracz).id;
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.11 })`); await klatki(4);
    const t0 = (await json(`${T}.stan()`)).obraz.trafienia;
    await ab('obronaPunktowa', async () => {
      await json(`(() => { const W = ${Wk}; if (!W._salwyT) W._salwyT = setInterval(() => { for (const id of ${JSON.stringify(ids)}) W.salwaOkretu(id, ${gid}); W.salwaOkretu(${gid}, ${ids[1]}); }, 1500); return true; })()`);
      await czekaj(2000);
    }, async () => { await json(`(() => { clearInterval(${Wk}._salwyT); ${Wk}._salwyT = null; return true; })()`); });
    obc.obronaPunktowaTrafienPola = (await json(`${T}.stan()`)).obraz.trafienia - t0;
    obc.obronaPunktowaRdzen = (await json(`${Wk}.stats()`)).rdzen;
    await json(`${Wk}.ustawObrone('wszyscy')`);   // domyślna przełącznika
    await json(`${HAK}.reset()`); await czekaj(600); await json(`${T}.ustaw(true)`); await czekaj(1500);
  }
  // tarcza pokazana gracza (tryb TARCZE): kamera przy graczu, wł. / wył.
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 40, kat: 60, zoom: 0.9, przes: [0, 0, 0] })`); await klatki(4);   // czasza z bliska
  const pok = [];
  for (let r = 0; r < 3; r++) {
    await json(`${T}.postawa(true)`); await czekaj(1200); const a = await probki(2500);
    await json(`${T}.postawa(false)`); await czekaj(5500); const b = await probki(2500);
    pok.push({ pokazana: a, spoczynek: b });
  }
  wyn.pokazana = pok;
  const s = await json(`${HAK}.stats()`);
  wyn.pipelineSync = s.pipelineSync; wyn.bledy = s.bledy.length;
  console.log(`tarczeKoszt: ${JSON.stringify(wyn)}`);
  if (args.tarcze !== 'wl') await json(`${T}.ustaw(false)`);
  return wyn;
}

/**
 * Scena TARCZE SLOTY (pkt 1 / 5 przeglądów rund 4–5): więcej obudzonych tarcz niż slotów (12). (a) 13 tarcz trafianych naraz
 * co 0,12 s i 5 s ciszy po ostrzale; (b) 13 / 20 / 40 tarcz pod ogniem ROZŁOŻONYM w czasie (30 trafień / s po kolei —
 * każda tarcza co n / 30 s): wymiany slotów na sekundę i udział klatek, w których GRACZ ma slot (pierwszeństwo bezwzględne).
 * Po każdym wariancie reset (dodane okręty znikają — następne sceny bez nich).
 */
async function scenaTarczeSloty() {
  const T = `${HAK}.tarcze`, wyn = { rozlozony: {} };
  const st = async () => { const s = await json(`${T}.stan()`); return { przydzialy: s.obraz.przydzialy, wyparte: s.obraz.wyparte, aktywne: s.obraz.aktywne, wyparcia: s.wyparcia, gracz: s.okrety.find((o) => o.model === 'atlas') }; };
  const przygotuj = async (n) => {
    await json(`${HAK}.reset()`); await czekaj(600);
    await json(`${T}.ustaw(true)`); await czekaj(1200);
    const gp = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz).pozycja;
    for (let i = 0; i < n - 3; i++) await json(`${HAK}.walka.dodajOkret('bellator', { x: ${gp[0]} + ${-5600} + ${i % 8} * 1600, y: ${gp[1]} + ${1800} + ${Math.floor(i / 8)} * 1100, z: ${gp[2]}, kurs: 0 })`);
    await czekaj(2500);
    await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 45, zoom: ${n > 20 ? 0.045 : 0.06}, przes: [0, 3000, 0] })`); await klatki(4);
  };
  // (a) wszystkie naraz i cisza po ostrzale
  await przygotuj(13);
  const a0 = await st();
  await json(`${T}.stres(13)`); await czekaj(4000);
  const a1 = await st();
  await json(`${T}.stres(0)`); await czekaj(5000);
  const a2 = await st();
  wyn.naraz = { ostrzal: { przydzialy: a1.przydzialy - a0.przydzialy, wyparte: a1.wyparte - a0.wyparte }, cisza: { przydzialy: a2.przydzialy - a1.przydzialy, wyparte: a2.wyparte - a1.wyparte } };
  // (b) ogień rozłożony w czasie
  for (const n of [13, 20, 40]) {
    await przygotuj(n);
    await json(`${T}.stres(${n}, 30)`); await czekaj(1500);
    const b0 = await st(), t0 = Date.now();
    let probki = 0, zSlotem = 0;
    while (Date.now() - t0 < 6000) { await czekaj(250); const g = (await st()).gracz; probki++; if (g && g.slot >= 0) zSlotem++; }
    const b1 = await st(), sek = (Date.now() - t0) / 1000;
    await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3); await zrzut(`S-rozlozony-${n}`); await json(`${HAK}.ustaw({ pauza: false })`);
    await json(`${T}.stres(0)`);
    wyn.rozlozony[n] = { wymianNaS: +((b1.wyparte - b0.wyparte) / sek).toFixed(2), przydzialowNaS: +((b1.przydzialy - b0.przydzialy) / sek).toFixed(2),
      aktywne: b1.aktywne, graczMaSlot: `${zSlotem}/${probki}`, ostatnie: b1.wyparcia.slice(-3) };
    if (zSlotem < probki) { console.log(`TARCZE SLOTY: gracz bez slotu przy ${n} tarczach (${zSlotem}/${probki})`); kod = 1; }
  }
  await json(`${HAK}.reset()`); await czekaj(600);
  wyn.pipelineSync = (await json(`${HAK}.stats()`)).pipelineSync;
  console.log(`tarczeSloty: ${JSON.stringify(wyn)}`);
  if (wyn.naraz.ostrzal.wyparte + wyn.naraz.cisza.wyparte > 6) { console.log('TARCZE SLOTY: wypieranie w kółko'); kod = 1; }
  if (args.tarcze !== 'wl') await json(`${T}.ustaw(false)`);
  return wyn;
}

/**
 * Scena ODWRÓT AI (odwrót na odbudowę tarczy — reguła `ai-gry`, `tarcze`): tarcze wł., zasięgi ×4 / ×2 (nastawy wprost),
 * wrogi Bellator z AI, gracz zdejmuje mu tarczę salwą (baterie i rakiety), przerywa ogień; wróg odchodzi poza zasięg dział
 * gracza, odbudowuje tarczę i wraca. Liczby: tarcza przy odejściu, czas wyjścia z zasięgu, najdalej, czas powrotu, cykl.
 */
async function scenaOdwrot() {
  const T = `${HAK}.tarcze`, wyn = {};
  // nastawy zasięgu sprzed sceny — przywracane na końcu (dalsze sceny mają mieć zasięgi gry, nie te z tej sceny)
  const nastawyPrzed = await json(`${HAK}.walka.nastawy?.() ?? null`);
  await json(`${HAK}.reset()`); await czekaj(600);
  await json(`${T}.ustaw(true)`);
  await json(`${HAK}.walka.ustawNastawy({ zasiegDzial: 4, zasiegRakiet: 2 })`);
  await czekaj(1500);
  const idW = await json(`${HAK}.ai.dodaj('bellator', { odl: 9000 })`);
  const w = await czekajNaWalke(idW, 8000, 40000);
  wyn.walkaPoS = w.t;
  const grupy = await json(`${HAK}.walka.grupy()`);
  const zasiegGracza = Math.max(...grupy.filter((g) => g.grupa === 1 || g.grupa === 2).map((g) => g.zasieg));
  const ai = async () => (await json(`${HAK}.ai.stan()`)).find((o) => o.id === idW);
  const tarczaW = async () => (await json(`${T}.stan()`)).okrety.find((o) => o.id === idW);
  wyn.przed = { ai: await ai(), tarcza: await tarczaW(), zasiegGracza };
  // salwa gracza do zdjęcia tarczy (bateria + rakiety), potem gracz przerywa ogień
  await json(`${HAK}.walka.celuj({ okret: ${idW}, lokalny: ${DZIOB_BELLATORA} })`); await czekaj(2500);
  await json(`${HAK}.ai.ogienGracza([1, 2, 3], true)`);
  let t0 = Date.now(), st = await tarczaW();
  while (Date.now() - t0 < 30000 && (await ai()).tryb !== 'odwrót' && (await ai()).dzialajacy) await czekaj(200);
  await json(`${HAK}.ai.ogienGracza([1, 2, 3], false)`); await json(`${HAK}.walka.ogien(false)`); await json(`${HAK}.walka.celuj(null)`);
  st = await tarczaW();
  const a0 = await ai();
  wyn.odejscie = { poOgniuS: +((Date.now() - t0) / 1000).toFixed(1), tryb: a0.tryb, tarczaProc: Math.round(st.val / st.max * 100), odl: a0.odl };
  wyn.wrogPrzyOdwrocie = await stanWnetrz(idW);
  if (a0.tryb !== 'odwrót') { console.log(`ODWRÓT: wróg nie odchodzi (${JSON.stringify(wyn.odejscie)})`); kod = 1; }
  await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3);
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.08 })`); await klatki(4);
  await zrzut('38-odwrot-start-40');
  await json(`${HAK}.ustaw({ pauza: false })`);
  // śledzenie: wyjście poza zasięg dział gracza, najdalej, powrót (tryb ≠ odwrót), znów w walce (≤ 1,3 × dystans przed)
  t0 = Date.now();
  let tPoza = null, tPowrot = null, tWalka = null, maks = 0, zrzutDaleko = false, tarczaPowrot = null, zmian = 0, ost = 'odwrót';
  while (Date.now() - t0 < 90000) {
    await czekaj(300);
    const a = await ai(), t = (Date.now() - t0) / 1000;
    if (!a || !a.dzialajacy) { wyn.smiercW = { t, wn: await stanWnetrz(idW) }; console.log(`ODWRÓT: wróg zginął w odwrocie po ${t.toFixed(1)} s (${JSON.stringify(wyn.smiercW.wn)})`); kod = 1; break; }
    if (a.tryb !== ost) { zmian++; ost = a.tryb; }
    maks = Math.max(maks, a.odl);
    if (tPoza === null && a.odl > zasiegGracza) tPoza = t;
    if (tPoza !== null && !zrzutDaleko) {
      zrzutDaleko = true;
      await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3);
      await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.035 })`); await klatki(4);
      await zrzut('38b-odwrot-poza-zasiegiem-40');
      const g = (await json(`${HAK}.ai.stan()`)).find((o) => o.gracz).pozycja;
      await kameraMiedzy(g, a.pozycja, { az: -30, kat: 60, zoom: 0.05 }); await zrzut('38c-odwrot-wolna');
      await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.08 })`);
      await json(`${HAK}.ustaw({ pauza: false })`);
    }
    if (tPowrot === null && a.tryb !== 'odwrót') { tPowrot = t; const s = await tarczaW(); tarczaPowrot = Math.round(s.val / s.max * 100); }
    if (tPowrot !== null && a.odl < wyn.przed.ai.odl * 1.3) { tWalka = t; break; }
  }
  await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3);
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.08 })`); await klatki(4);
  await zrzut('38d-powrot-40');
  await json(`${HAK}.ustaw({ pauza: false })`);
  wyn.cykl = { zasiegGracza, wyjscieZZasieguS: tPoza, najdalej: maks, powrotS: tPowrot, tarczaPrzyPowrocieProc: tarczaPowrot, znowWWalceS: tWalka, zmianTrybu: zmian };
  wyn.wrogNaKoniec = await stanWnetrz(idW);
  console.log(`aiOdwrot: wnętrzności wroga przy odwrocie ${JSON.stringify(wyn.wrogPrzyOdwrocie)}, na koniec ${JSON.stringify(wyn.wrogNaKoniec)}`);
  console.log(`aiOdwrot: przed ${JSON.stringify(wyn.przed.ai)}; odejście ${JSON.stringify(wyn.odejscie)}; cykl ${JSON.stringify(wyn.cykl)}`);
  if (tPoza === null) { console.log('ODWRÓT: wróg nie wyszedł poza zasięg dział gracza'); kod = 1; }
  if (tPowrot === null || tWalka === null) { console.log('ODWRÓT: wróg nie wrócił do walki'); kod = 1; }
  if (zmian > 4) { console.log(`ODWRÓT: pętla trybów na progu (${zmian})`); kod = 1; }
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.25 })`);
  // nastawy sprzed sceny (dawniej stałe ×2 / ×1,5 — domyślne gry sprzed decyzji „×4 / ×3”, przechodziły do dalszych scen)
  if (nastawyPrzed) await json(`${HAK}.walka.ustawNastawy(${JSON.stringify(nastawyPrzed)})`);
  // dalsze sceny liczą trafienia w płyty — tarcze znów wył. (jak po scenie `start`), chyba że `--tarcze wl`
  if (args.tarcze !== 'wl') await json(`${HAK}.tarcze ? ${HAK}.tarcze.ustaw(false) : null`);
  return wyn;
}

/**
 * ODWRÓT POD CIĄGŁYM OGNIEM (`--sceny odwrotProby [--proby 10]`; pomiar balansu „odwrót AI × wnętrzności”, poza zwykłym
 * przejściem scen): na każdy rodzaj ognia gracza N prób od resetu — tarcze wł., zasięgi domyślne, wrogi Bellator z AI 9 tys. j.;
 * „tempesty” — sam automat grupy 1 (wybiera cele sam), „yamato” — bateria (grupa 2 w RĘCE) w środek kadłuba [0, 0, 20]
 * (jak klik gracza). Gracz strzela BEZ PRZERWY do końca próby: wróg wyszedł żywy poza zasięg dział gracza (odwrót udany),
 * zginął (chwila, tryb przed śmiercią, powód, wnętrzności) albo minęło 60 s. Liczby: ile prób z odwrotem, ile udanych.
 */
async function scenaOdwrotProby() {
  const T = `${HAK}.tarcze`, N = Math.max(1, Number(args.proby) || 10), wyn = { proby: {} };
  for (const rodzaj of ['tempesty', 'yamato']) {
    const P = [];
    for (let i = 0; i < N; i++) {
      await json(`${HAK}.reset()`); await czekaj(600);
      await json(`${T}.ustaw(true)`);
      await json(`${HAK}.walka.ustawAuto?.(1, ${rodzaj === 'tempesty'}) ?? null`); await json(`${HAK}.walka.ustawAuto?.(2, false) ?? null`);
      await czekaj(1200);
      const idW = await json(`${HAK}.ai.dodaj('bellator', { odl: 9000 })`);
      const w = await czekajNaWalke(idW, 8000, 40000);
      const zasieg = Math.max(...(await json(`${HAK}.walka.grupy()`)).filter((g) => g.grupa === 1 || g.grupa === 2).map((g) => g.zasieg));
      const ai = async () => (await json(`${HAK}.ai.stan()`)).find((o) => o.id === idW);
      if (rodzaj === 'yamato') { await json(`${HAK}.walka.celuj({ okret: ${idW}, lokalny: [0, 0, 20] })`); await czekaj(1500); await json(`${HAK}.ai.ogienGracza([2], true)`); }
      const t0 = Date.now(); let tOdwrot = null, wynik = 'czas', tKon = null, ostTryb = null, maks = 0, wn = null;
      while (Date.now() - t0 < 60000) {
        await czekaj(250);
        const a = await ai(), t = +((Date.now() - t0) / 1000).toFixed(1);
        if (!a || !a.dzialajacy || a.tryb === 'wrak') { wynik = 'zginal'; tKon = t; wn = await stanWnetrz(idW); break; }
        ostTryb = a.tryb; maks = Math.max(maks, a.odl);
        if (tOdwrot === null && a.tryb === 'odwrót') tOdwrot = t;
        if (tOdwrot !== null && a.odl > zasieg) { wynik = 'odszedl'; tKon = t; wn = await stanWnetrz(idW); break; }
      }
      await json(`${HAK}.ai.ogienGracza([1, 2, 3], false)`); await json(`${HAK}.walka.ogien(false)`); await json(`${HAK}.walka.celuj(null)`);
      if (!wn) wn = await stanWnetrz(idW);
      const p = { wynik, walkaPoS: w.t, odwrotS: tOdwrot, koniecS: tKon, trybPrzedKoncem: ostTryb, najdalej: Math.round(maks), zasiegGracza: zasieg, wn };
      P.push(p);
      console.log(`odwrotProby ${rodzaj} ${i + 1}/${N}: ${JSON.stringify(p)}`);
    }
    const zOdwrotem = P.filter((p) => p.odwrotS !== null).length, odeszlo = P.filter((p) => p.wynik === 'odszedl').length, zginelo = P.filter((p) => p.wynik === 'zginal');
    wyn.proby[rodzaj] = { prob: N, zOdwrotem, odeszlo, zginelo: zginelo.length, zginelo_wOdwrocie: zginelo.filter((p) => p.odwrotS !== null).length,
      powody: zginelo.map((p) => p.wn?.wrak ?? '?'), sekundyDoSmierci: zginelo.map((p) => p.koniecS), lista: P };
    console.log(`odwrotProby ${rodzaj}: z ${N} prób — wejście w odwrót ${zOdwrotem}, odejście żywy poza zasięg ${odeszlo}, śmierć ${zginelo.length} (w odwrocie ${wyn.proby[rodzaj].zginelo_wOdwrocie}); powody ${JSON.stringify(wyn.proby[rodzaj].powody)}`);
  }
  await json(`${HAK}.walka.ustawAuto?.(1, true) ?? null`); await json(`${HAK}.walka.ustawAuto?.(2, false) ?? null`);   // domyślne AUTO_DOMYSLNIE
  if (args.tarcze !== 'wl') await json(`${T}.ustaw(false)`);
  return wyn;
}

/** Sceny kroku 5 (AI) — wynik do raportu. */
// ─── CIEŃ PLANET I ŚWIATŁO KADŁUBA (zadanie 2026-12-14; `src/3d/slonce/cienCial.js`, `src/3d/okretySzkielet/swiatloKadluba.js`)
// cienPlanety: Atlas przestawiany od pełnego słońca przez półcień do umbry za Ziemią (położenia z lustra CPU widoczności —
//   `__gra.swiatlo.widocznosc`), kadr bliski (kamera wolna, Słońce z boku) i szeroki (okręt na tle planety); to samo za
//   Luną; A/B przełącznika „Cień planet”; skala układu — `--query orbity=10` (osobny przebieg).
// kadlub: A/B „Kadłub: dawny / nowy” w tych samych kadrach — Atlas w pełnym słońcu z 4 stron (Słońce za kamerą, z boku, pod
//   światło, z góry), przy dziennej stronie Ziemi (poświata planety), w pustce; Bellator i frachtowiec; seria 8 klatek przy
//   powolnym obrocie kamery (wędrówka odblasku); koszt GPU (`--swKoszt 1`: mediana `gpuFrameMs` przeplatanych wariantów
//   dawny / nowy / nowy bez cienia ciał / nowy bez poświaty — liczby orientacyjne, inne przebiegi mogą mierzyć naraz).
//   `--swPary 0` — bez plików `*-para.png`.
// odbicia: mapa otoczenia na płytach i wieżach — Atlas, Bellator, pancernik Marsa i jacht w słońcu i w cieniu Ziemi, zrzuty
//   z siłą mapy 0 i z siłą z gry na zatrzymanej klatce (para: bez | z); kod 1, gdy program któregoś wyglądu wiąże inną mapę niż
//   jego materiał, w słońcu odbić nie widać, w pełnym cieniu zmieniają okręt albo okręt dodany w biegu kompiluje coś w klatce.
//   `--swKoszt 1` — czas karty na jednej klatce na zmianę: z mapą i z programem płyt bez mapy.
//   `--odOkrety a,b`, `--odMiejsca slonce,cien` — wycinek.
// lampyKadluba: porównanie F2 za Ziemią. --swFlota 1 pokazuje okręty Terra Novy i Marsa, --swKoszt 1 mierzy GPU w tym samym kadrze.
const para = (a, b, nazwa) => {
  const A = readPng(join(out, `${a}.png`)), B = readPng(join(out, `${b}.png`));
  const w = A.width + B.width, h = Math.max(A.height, B.height), d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    if (y < A.height) d.set(A.data.subarray(y * A.width * 4, (y + 1) * A.width * 4), y * w * 4);
    if (y < B.height) d.set(B.data.subarray(y * B.width * 4, (y + 1) * B.width * 4), (y * w + A.width) * 4);
  }
  const f = join(out, `${nazwa}.png`); writePng(f, { width: w, height: h, data: d }); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/')); console.log(`  para ${nazwa}.png`);
};
async function scenaSwiatla(sc) {
  const SW = `${HAK}.swiatlo`;
  await json(`${HAK}.naped?.przerwij?.()`);
  await json(`${HAK}.ustaw({ kukly: 'wraki' })`).catch(() => null);
  const kule = await json(`${HAK}.kule()`), E = kule.find((k) => k.id === 'earth'), S = kule.find((k) => k.id === 'sun');
  const Es = [E.x, -E.y], Ss = [S.x, -S.y];
  const dl = Math.hypot(Es[0] - Ss[0], Es[1] - Ss[1]), u = [(Es[0] - Ss[0]) / dl, (Es[1] - Ss[1]) / dl], v = [-u[1], u[0]];
  const wyn = { ziemia: { R: E.R, odSlonca: Math.round(dl) }, slonce: { R: S.R } };
  const graczGdzie = async () => (await json(`${HAK}.stats()`)).gracz.pozycja;
  // widoczność Słońca (lustro CPU) w punkcie fizyki gracza
  const visGracza = async () => { const p = await graczGdzie(); return json(`${SW}.widocznoscFizyki(${p[0]}, ${p[1]}, ${p[2]})`); };
  const azNa = (dx, dy) => Math.atan2(-dx, dy) * 180 / Math.PI;      // kamera wolna patrzy w kierunku (dx, dy) sceny
  const ustawWzgl = async (cialo, dx, dy, dz, yaw) => { await json(`${HAK}.ustawGracza('${cialo}', ${dx}, ${dy}, ${dz}, ${yaw})`); await czekaj(500); };
  const wyglad = async (k) => { await json(`${SW}.ustaw({ kadlub: '${k}' })`); await klatki(6); };
  const cien = async (c) => { await json(`${SW}.ustaw({ cien: '${c}' })`); await klatki(6); };
  const pary = args.swPary !== '0';

  // Okręt i kamera obracają się razem. W każdym ujęciu widać ten sam fragment pokładu.
  // Pary 49 / 3D są z jednej pauzy, z tą samą ekspozycją, pozycją i lampami.
  if (sc === 'pokladSlonce') {
    const w = `${HAK}.wnetrze`, poczatek = await json(`${SW}.stan()`), uklad = await json(`${w}.u`);
    const okret = await json(`${w}.fiz.gracz.d.klucz`), domyslne = await json(`${SW}.ustaw({}).nastawy`);
    const zmiana = await json(`typeof ${w}.F.zmienOkretGracza === 'function'`);
    if (!zmiana && !['supercapital-tn', 'supercapital-mars'].includes(okret)) {
      throw new Error('Wybierz --query okretGracza=supercapital-tn lub --query okretGracza=supercapital-mars');
    }
    const stopien = Math.PI / 180, psi = Math.atan2(-u[1], -u[0]), p = 24 * stopien, cp = Math.cos(p), sp = Math.sin(p);
    const pomiar = async () => json(`(() => {
      const {okr3d, Core3D, kam} = ${w}, s = Core3D.cienSlonca()?.swiatlo;
      if (!s) return null;
      const L = s.position.clone().sub(s.target.position).normalize(), cel = kam.cam.cel;
      const D = L.clone().set(${Ss[0]}-cel[0],${Ss[1]}-cel[1],-cel[2]).normalize();
      const M = okr3d.obrazGracza().rama.R, N = L.clone().set(M[2],M[5],M[8]);
      return {poklad:N.dot(L), tarcza:N.dot(D), zgodnosc:D.dot(L), belki:L.dot(okr3d.kierunekSlonca),
        z:cel[2], zCienia:s.target.position.z, moc:s.intensity};
    })()`);
    await json(`(document.body.classList.add('bez-hud'), ${HAK}.ustaw({pauza:true}))`);
    await klatki(5);
    wyn.start = poczatek.kierunek;
    for (const [k, nazwa, x, y, z, udzial] of [
      ['supercapital-tn', 'Aquila', 292, 2, -35, 0.84], ['supercapital-mars', 'Mars', 167, 22, 30, 0.88]
    ]) {
      if (!zmiana && k !== okret) continue;
      if (zmiana && !await json(`${w}.F.zmienOkretGracza('${k}')`)) throw new Error('Nie można pokazać ' + k);
      await klatki(12);
      const { x0, x1 } = await json(`${w}.fiz.gracz.d.obrys`);
      const kadry = wyn[nazwa] = {};
      for (const [n, az, kat, odl, wys] of [
        ['poklad', 90, 30, 16, 0], ['skos', 18, 30, 16, 0], ['burta', 114, 0, 16, 0],
        // Nad płaszczyzną ringu Ziemi, żeby przęsło nie zasłaniało kamery.
        ['dno', -30, 30, 16, 0], ['ziemia', -90, 80, 1.4, 0.6 * E.R],
        ['nad', 114, 0, 16, 0.55 * dl], ['pod', 114, 0, 16, -0.55 * dl]
      ]) {
        // Rz(a) Rx(kat) Rz(−24°), poza do workera wierszami.
        const a = psi + az * stopien, c = Math.cos(a), s = Math.sin(a), b = Math.sin(kat * stopien), d = Math.cos(kat * stopien);
        const R = [c*cp+s*d*sp, c*sp-s*d*cp, s*b, s*cp-c*d*sp, s*sp+c*d*cp, -c*b, -b*sp, b*cp, d];
        const przes = [0, 3, 6].map(i => R[i]*x + R[i+1]*y + R[i+2]*z);
        const poz = [Es[0] - u[0]*odl*E.R - uklad.X, Es[1] - u[1]*odl*E.R - uklad.Y, wys];
        await json(`${w}.F.ustawGracza(...${JSON.stringify([...poz, Math.atan2(R[3], R[0]), 0, 0, 0, R])})`);
        await json(`${HAK}.kamera(${JSON.stringify({tryb:'wolna', az:a/stopien, kat:kat+53, zoom:udzial*W/(x1-x0), przes})})`);
        const zapis = kadry[n] = {}, pref = nazwa + '-' + n;
        for (const [id, kierunek] of [['49', '49'], ['3D', '0']]) {
          await json(`${SW}.ustaw({kierunek:'${kierunek}'})`); await klatki(14);
          zapis[id] = await pomiar();
          await zrzut(pref + '-' + id);
        }
        zapis.widocznosc = (await visGracza()).lum;
        const t = zapis['3D'];
        if (!t || !(t.zgodnosc >= 0.999999 && t.belki >= 0.999999 && Math.abs(t.zCienia - t.z) <= 2 && zapis.widocznosc >= 0.99)) {
          console.error('Niezgodność z tarczą lub środkiem cienia', pref, zapis); kod = 1;
        }
        if (n === 'dno' && !(t?.poklad < -0.24 && zapis['49']?.poklad > 0.48)) {
          console.error('Próba nie wystawiła dna na Słońce', pref, zapis); kod = 1;
        }
        if (n === 'ziemia' && !readPng(join(out, pref + '-3D.png')).data.some((v, i) => (i & 3) !== 3 && v > 100)) {
          console.error('Zasłonięty kadr przy Ziemi', pref); kod = 1;
        }
        if (args.swRozklad && ['skos', 'dno', 'ziemia'].includes(n)) {
          // Bezpośrednie Słońce, łuna i poświata. Własne lampy wyłączamy wyłącznie w próbie.
          await json(`${HAK}.swiatla.ustaw(false)`);
          for (const [id, nastawy] of [['bez-lamp', {}], ['bez-odbic', {envRozpr:0,envOdb:0}], ['samo-slonce', {envRozpr:0,envOdb:0,poswiata:0}]]) {
            await json(`${SW}.ustaw({nastawy:${JSON.stringify({swiatla:0, emisjaDzien:0, ...nastawy})}})`);
            await klatki(6); await zrzut(pref + '-' + id);
          }
          await json(`${SW}.ustaw({nastawy:${JSON.stringify({...domyslne, kierunek3D:1})}})`);
          await json(`${HAK}.swiatla.ustaw(null)`);
        }
      }
    }
    await json(`${SW}.ustaw({kierunek:'${poczatek.kierunek}'})`);
    if (zmiana) await json(`${w}.F.zmienOkretGracza('${okret}')`);
    await json(`(document.body.classList.remove('bez-hud'), ${HAK}.ustaw({pauza:false}))`);
    return wyn;
  }
  // Te same kadry za Ziemią, tylko przełącznik lamp z F2 zmienia się w pauzie.
  if (sc === 'lampyKadluba') {
    const R = `${HAK}.przelaczniki`, fiz = `${HAK}.wnetrze.fiz`;
    const okret = await json(`${R}.wartosc('okretGracza')`), lampy = await json(`${R}.wartosc('lampyKadluba')`);
    const przelacz = async (wariant) => {
      await json(`${R}.ustaw('lampyKadluba', '${wariant}')`);
      await klatki(18);
    };
    const flota = args.swFlota === '1';
    const zmienOkret = async (k) => {
      // Eskorta Marsa i frachtowiec są w grze jako NPC. Tylko na czas zrzutów przejmujemy je przez ten sam rozkaz workera.
      if (flota) {
        if (!await json(`${HAK}.wnetrze.F.zmienOkretGracza('${k}')`, 30000)) throw new Error('Nie można pokazać okrętu ' + k);
      } else await json(`${R}.ustaw('okretGracza', '${k}')`);
      await json(`(async () => { while (${fiz}.gracz.d.klucz !== '${k}') await ${HAK}.runFrames(2); return true; })()`, 15000);
    };
    await json(`(document.body.classList.add('bez-hud'), 1)`);
    await json(`${HAK}.ustaw({ pauza: false })`);
    await ustawWzgl('earth', u[0] * 7 * E.R, u[1] * 7 * E.R, 0, 0);
    // Cele kamery z obrysów rzutów P0 na ekran 16:9. Czwarta liczba to długość w jednostkach szerokości kadru.
    const kadry = flota ? [
      ['augusta-tn', 'Augusta', [812,-23,-6,0.84], [-125,59,-398,0.88], [850,-569,104,1.76]],
      ['olimp-mars', 'Olimp', [794,32,197,0.87], [-214,7,-173,0.92], [-291,-377,239,1.7]],
      ['supercapital-tn', 'Aquila', [292,2,-35,0.84], [-14,11,-103,0.85], [407,-195,32,1.95]],
      ['supercapital-mars', 'Mars', [167,22,30,0.88], [-154,-2,-72,0.91], [-142,-92,69,1.7]],
      ['pancernik-tn', 'Pancernik-TN', [76,-8,18,0.84], [-38,7,-15,0.82], [60,-65,30,1.8]],
      ['pancernik-mars', 'Pancernik-Marsa', [89,-17,-2,0.82], [-39,15,-56,0.87], [0,-54,33,1.7]],
      ['niszczyciel-tn', 'Niszczyciel-TN', [59,-2,3,0.85], [-1,0,-22,0.92], [35,-15,12,1.68]],
      ['niszczyciel-mars', 'M-07', [53,-2,3,0.85], [-8,0,-16,0.91], [18,-15,15,1.65]],
      ['fregata-tn', 'Velox', [29,2,0,0.91], [-7,-4,-8,0.93], [14,-9,8,1.82]],
      ['fregata-mars', 'M-14', [28,-2,2,0.88], [-2,-1,-7,0.89], [4,-12,8,1.7]],
      ['jacht-tn', 'Stella-Nova', [75,2,12,0.85], [-10,-5,-21,0.92], [-15,-22,23,1.8]],
      ['frachtowiec', 'Frachtowiec-TN', [51,1,-8,0.93], [-61,-18,-1,0.92], [-71,-15,6,1.88]]
    ] : [
      ['atlas', 'Atlas', [-62,0,-25,0.9], null, [-290,126,58,1.95]],
      ['supercapital-tn', 'Aquila', [375,0,-51,0.84], null, [407,-195,32,1.95]]
    ];
    for (const [k, nazwa, caly, rufa, detal] of kadry) {
      await zmienOkret(k);
      await czekaj(1600);
      await json(`${HAK}.ustaw({ pauza: true })`);
      const { x0, x1 } = await json(`${fiz}.gracz.d.obrys`);
      wyn[k] = { widocznosc: (await visGracza()).lum };
      if (wyn[k].widocznosc > 0.01) throw new Error('Okręt poza cieniem Ziemi');
      for (const [kadr, ustawienie] of [['caly', caly], ['rufa', rufa], ['detal', detal]]) {
        if (!ustawienie) continue;
        const cel = ustawienie.slice(0, 3), udzial = ustawienie[3];
        const [az, kat] = !flota ? (k === 'atlas' ? [208, 54] : [24, 55]) : kadr === 'rufa' ? [205, 57] : [24, 53];
        await json(`${HAK}.kamera({ tryb: 'wolna', az: ${az}, kat: ${kat}, zoom: ${udzial * W / (x1 - x0)}, przes: ${JSON.stringify(cel)} })`);
        const pomiar = wyn[k][kadr] = {};
        for (const wariant of ['obecne', 'kierunkowe']) {
          await przelacz(wariant);
          pomiar[wariant] = await json(`${HAK}.swiatla.stan()`);
          await zrzut(`${nazwa}-${kadr}-${wariant}`);
        }
        if (!pomiar.obecne.podswietlenie || pomiar.obecne.podswietlenie !== pomiar.kierunkowe.podswietlenie) throw new Error('Zmieniła się liczba lamp');
        const png = (w) => readPng(join(out, `${nazwa}-${kadr}-${w}.png`));
        pomiar.roznica = roznicaPikseli(png('obecne'), png('kierunkowe'), null, 4);
        if (!pomiar.roznica.pikseleRoznicy) throw new Error('Przełącznik nie zmienił obrazu');
        if (args.swKoszt && kadr === 'caly') {
          const gpu = { obecne: [], kierunkowe: [] };
          for (let i = 0; i < 4; i++) for (const w of i % 2 ? ['kierunkowe', 'obecne'] : ['obecne', 'kierunkowe']) {
            await przelacz(w);
            gpu[w].push(...await json(`(async () => {
              const C = ${HAK}.wnetrze.Core3D, ms = [], koniec = performance.now() + 3000;
              let n = C.gpuFrameSamples;
              while (ms.length < 5 && performance.now() < koniec) {
                await ${HAK}.runFrames(2);
                if (C.gpuFrameSamples !== n) { n = C.gpuFrameSamples; ms.push(C.gpuFrameMs); }
              }
              return ms.slice(1);
            })()`));
          }
          pomiar.gpuMs = gpu;
        }
      }
      await json(`${HAK}.ustaw({ pauza: false })`);
    }
    await zmienOkret(okret);
    await przelacz(lampy);
    await json(`(document.body.classList.remove('bez-hud'), 1)`);
    return wyn;
  }

  if (sc === 'odbicia') {
    const P = '39-odbicia', F = `${HAK}.wnetrze.F`, FIZ = `${HAK}.wnetrze.fiz`;
    const okrety = String(args.odOkrety || 'atlas,bellator,pancernik-mars,jacht-tn').split(','), miejsca = String(args.odMiejsca || 'slonce,cien').split(',');
    // siła mapy z gry albo 0 — zero daje ten sam obraz co program bez mapy
    const { envOdb, envRozpr } = (await json(`${SW}.ustaw({})`)).nastawy; wyn.sila = { envOdb, envRozpr };
    const odbicia = async (wl) => { await json(`${SW}.ustaw({ nastawy: ${JSON.stringify(wl ? wyn.sila : { envOdb: 0, envRozpr: 0 })} })`); await klatki(6); };
    const sync = async () => (await json(`${HAK}.stats()`)).pipelineSync, sync0 = await sync();
    // bez interfejsu: hologram okrętu w kokpicie żyje także w pauzie i wchodziłby do różnicy pikseli
    const hud = (wl) => json(`(document.body.classList.toggle('bez-hud', ${!wl}), 1)`);
    await hud(false);
    // środek okrętu względem gracza [j.] i jego długość
    const ob = (k) => json(`(() => { const F = ${FIZ}, o = F.okrety.find((q) => q.d.klucz === '${k}'), a = o.model.ramaM.pos, b = F.gracz.model.ramaM.pos, p = o.d.obrys; return { p: [a[0] - b[0], a[1] - b[1], a[2] - b[2]], l: p.x1 - p.x0 }; })()`);
    const kamera = async (k, az, kat, udzial = 0.62) => { const o = await ob(k); await json(`${HAK}.kamera({ tryb: 'wolna', az: ${az.toFixed(2)}, kat: ${kat}, zoom: ${(udzial * W / o.l).toFixed(4)}, przes: ${JSON.stringify(o.p)} })`); await klatki(14); };
    const flota = async (dx, dy, kurs) => {
      await json(`${HAK}.ustaw({ pauza: false })`);
      await json(`(async () => { for (const o of ${FIZ}.okrety.slice()) if (o !== ${FIZ}.gracz) await ${F}.usunOkret(o.id); return 1; })()`);
      await ustawWzgl('earth', dx, dy, 0, kurs);
      for (const [i, k] of okrety.filter((q) => q !== 'atlas').entries()) {
        const bok = (i % 2 ? -1 : 1) * 1500 * (1 + (i >> 1));
        await json(`(async () => { const g = ${FIZ}.gracz.model.ramaM.pos; await ${F}.dodajOkret('${k}', { x: g[0] - ${bok * Math.sin(kurs)}, y: g[1] + ${bok * Math.cos(kurs)}, z: g[2], kurs: ${kurs}, strona: 'tn', ai: false }); return 1; })()`);
      }
      await czekaj(900); await json(`${HAK}.ustaw({ pauza: true })`); await klatki(8);
    };
    // mapa związana w programie każdej siatki płyt wobec mapy jej materiału (three nie rozróżnia map w kluczu programu)
    const mapy = () => json(`(async () => { const O = ${HAK}.wnetrze.okr3d, B = ${HAK}.wnetrze.Core3D.renderer.backend, rysuj = B.draw, ro = new Set();
      B.draw = function (r, i) { ro.add(r); return rysuj.call(this, r, i); }; try { await ${HAK}.runFrames(3); } finally { B.draw = rysuj; }
      const nazwa = (t) => (t === O.envMap ? 'studio' : t === O.envMapNowy ? 'kosmos' : 'brak'), w = {};
      for (const r of ro) { if (!r.material.name.startsWith('statkiSzkielet/plyty')) continue; const t = r.getBindings().flatMap((g) => g.bindings).find((q) => q.texture === O.envMap || q.texture === O.envMapNowy);
        const k = nazwa(r.material.envMap) + ' → ' + nazwa(t?.texture); w[k] = (w[k] || 0) + 1; } return w; })()`);
    wyn.miejsca = {};
    for (const m of miejsca) {
      const [dx, dy] = m === 'cien' ? [u[0] * 2.2 * E.R, u[1] * 2.2 * E.R] : [-u[0] * dl * 0.35 + v[0] * dl * 0.25, -u[1] * dl * 0.35 + v[1] * dl * 0.25];
      const doS = [Ss[0] - Es[0] - dx, Ss[1] - Es[1] - dy], azS = azNa(doS[0], doS[1]);
      await flota(dx, dy, Math.atan2(doS[1], doS[0]) - Math.PI / 2);
      wyn.miejsca[m] = { widocznosc: (await visGracza()).lum, roznice: {} };
      for (const k of okrety) {
        await kamera(k, azS + (m === 'cien' ? 205 : 18), m === 'cien' ? 60 : 52);
        for (const [n, wl] of [['bez', false], ['z', true]]) { await odbicia(wl); await zrzut(`${P}-${m}-${k}-${n}`); }
        if (pary) para(`${P}-${m}-${k}-bez`, `${P}-${m}-${k}-z`, `${P}-${m}-${k}-para`);
        wyn.miejsca[m].roznice[k] = roznicaPikseli(readPng(join(out, `${P}-${m}-${k}-bez.png`)), readPng(join(out, `${P}-${m}-${k}-z.png`)), null, 4);
      }
      console.log(`odbicia ${m}: ${JSON.stringify(wyn.miejsca[m])}`);
      const zle = Object.entries(wyn.miejsca[m].roznice).filter(([, r]) => (r.pikseleRoznicy > 0) === (m === 'cien'));
      if (zle.length) { console.log(`ODBICIA: ${m === 'cien' ? 'w pełnym cieniu planety kadłub się zmienia' : 'w słońcu nic nie zmieniają'} ${JSON.stringify(zle)}`); kod = 1; }
    }
    if (args.swKoszt) {
      await kamera(okrety[0], azNa(u[0], u[1]) + 198, 52, 0.5);
      await json(`(() => { window.__mapaPlyt = (wl) => { for (const o of ${HAK}.wnetrze.okr3d.obrazy) for (const q of o.partie.materialy) { q.__mapa ??= q.envMap; const t = wl ? q.__mapa : null; if (q.envMap !== t) { q.envMap = t; q.needsUpdate = true; } } return 1; }; return 1; })()`);
      const kol = ['zOdbiciami', 'bezMapy'], pr = Object.fromEntries(kol.map((k) => [k, []]));
      const ustawW = async (k, n) => { await json(`window.__mapaPlyt(${k === 'zOdbiciami'})`); await klatki(n); };
      for (const k of kol) await ustawW(k, 60);
      for (let r = 0; r < (Number(args.swRundy) || 6); r++) for (const k of r % 2 ? kol.slice().reverse() : kol) {
        await ustawW(k, 20);
        pr[k].push(...await json(`(async () => { const C = ${HAK}.wnetrze.Core3D, w = []; let n0 = C.gpuFrameSamples | 0; const t0 = performance.now();
          while (w.length < 5 && performance.now() - t0 < 8000) { await ${HAK}.runFrames(2); const n = C.gpuFrameSamples | 0; if (n !== n0) { n0 = n; w.push(Number(C.gpuFrameMs)); } } return w.slice(1); })()`, 20000));
      }
      await ustawW('zOdbiciami', 20);
      const kw = (a, f) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * f))].toFixed(3) : null; };
      wyn.kosztGpu = Object.fromEntries(kol.map((k) => [k, { q1: kw(pr[k], 0.25), mediana: kw(pr[k], 0.5), q3: kw(pr[k], 0.75), probki: pr[k].length }]));
      console.log(`koszt GPU (mediana ms): ${JSON.stringify(wyn.kosztGpu)}`);
    }
    await json(`${HAK}.ustaw({ pauza: false })`);
    // oba wyglądy: właściwa mapa w programie i okręt innego modelu dodany w biegu bez kompilacji w klatce
    wyn.mapy = {}; const syncPrzed = await sync();
    for (const [w, model] of [['dawny', 'hasta'], ['nowy', 'custos']]) {
      await wyglad(w);
      await json(`(async () => { const g = ${FIZ}.gracz.model.ramaM.pos; await ${F}.dodajOkret('${model}', { x: g[0] + 700, y: g[1] + 700, z: g[2] + 200, kurs: 1, strona: 'tn', ai: false }); return 1; })()`);
      await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(W / 6000).toFixed(4)}, przes: [0, 0, 0] })`); await klatki(20);
      wyn.mapy[w] = await mapy();
      if (Object.keys(wyn.mapy[w]).join() !== (w === 'nowy' ? 'kosmos → kosmos' : 'studio → studio')) { console.log(`ODBICIA: ${w} wygląd wiąże złą mapę ${JSON.stringify(wyn.mapy[w])}`); kod = 1; }
    }
    wyn.syncOkretyWBiegu = (await sync()) - syncPrzed; wyn.syncScena = (await sync()) - sync0;
    if (wyn.syncOkretyWBiegu > 0) { console.log(`ODBICIA: okręt dodany w biegu skompilował ${wyn.syncOkretyWBiegu} pipeline'ów w klatce`); kod = 1; }
    await hud(true);
    console.log(`odbicia: mapy ${JSON.stringify(wyn.mapy)}, pipeline'y w biegu ${wyn.syncOkretyWBiegu}`);
  } else if (sc === 'swiatlaWlasne') {
    // ŚWIATŁA WŁASNE W CIENIU (runda 2): Atlas w umbrze za Ziemią — z bliska i ze średniej, A/B bez świateł / ze światłami
    // (nastawa `swiatla` 0 / 1 — bramka i mnożnik); półcień: 3 położenia wokół progu bramki (luminancja 0,55 / 0,45 / 0,35)
    const P = '32-swiatla';
    const yaw = Math.atan2(v[1], v[0]);
    const za = 2.2 * E.R;
    const luna = await json(`(() => { const C = ${HAK}.wnetrze.Core3D, D = C.shaftDiscs, n = C.shaftDiscCount; let best = null;
      for (let i = 0; i < n; i++) { const x = D[i * 4], y = D[i * 4 + 1], R = D[i * 4 + 2]; const d = Math.hypot(x - ${Es[0]}, y - ${Es[1]});
        if (d < 1000 || d > 400000 || R < 500) continue; if (!best || d < best.d) best = { x, y, R, d }; } return best; })()`);
    let vv = [v[0], v[1]];
    if (luna && (luna.x - Es[0]) * vv[0] + (luna.y - Es[1]) * vv[1] > 0) vv = [-vv[0], -vv[1]];
    const idz = async (l) => { await ustawWzgl('earth', u[0] * za + vv[0] * l, u[1] * za + vv[1] * l, 0, yaw); return (await visGracza()).lum; };
    const kadr = (zoom, kat = 62) => json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azNa(u[0], u[1]) + 25).toFixed(2)}, kat: ${kat}, zoom: ${zoom}, przes: [0, 0, 0] })`);
    const swiatla = async (x) => { await json(`${SW}.ustaw({ nastawy: { swiatla: ${x} } })`); await klatki(8); };
    // umbra
    await idz(0);
    await json(`${HAK}.ustaw({ pauza: true })`);
    for (const [nazwa, zoom] of [['blisko', (0.6 * W / 1600).toFixed(3)], ['srednio', (0.22 * W / 1600).toFixed(3)]]) {
      await kadr(zoom); await klatki(10);
      await swiatla(0); await zrzut(`${P}-umbra-${nazwa}-bez`);
      await swiatla(1); await zrzut(`${P}-umbra-${nazwa}-ze`);
      if (pary) para(`${P}-umbra-${nazwa}-bez`, `${P}-umbra-${nazwa}-ze`, `${P}-umbra-${nazwa}-para`);
    }
    wyn.umbra = { widocznosc: (await visGracza()).lum, swiatla: await json(`${SW}.swiatlaWlasne()`) };
    await json(`${HAK}.ustaw({ pauza: false })`);
    // półcień wokół progu
    wyn.polcien = [];
    for (const cel of [0.55, 0.45, 0.35]) {
      let lo = 0, hi = 2.6 * E.R;
      for (let it = 0; it < 10; it++) { const m = (lo + hi) / 2; if ((await idz(m)) < cel) lo = m; else hi = m; }
      const lum = await idz((lo + hi) / 2);
      await json(`${HAK}.ustaw({ pauza: true })`);
      await kadr((0.6 * W / 1600).toFixed(3)); await klatki(10);
      const n = `${P}-polcien-v${lum.toFixed(2)}`;
      await zrzut(n);
      wyn.polcien.push({ cel, widocznosc: +lum.toFixed(4), swiatla: await json(`${SW}.swiatlaWlasne()`), zrzut: n });
      await json(`${HAK}.ustaw({ pauza: false })`);
      console.log(`światła własne — półcień ${cel}: widoczność ${lum.toFixed(3)}, ${JSON.stringify(wyn.polcien.at(-1).swiatla)}`);
    }
    console.log(`światła własne — umbra: ${JSON.stringify(wyn.umbra)}`);
  } else if (sc === 'faza') {
    // FAZA KRAWĘDZI (runda 2): Atlas w pustce i Bellator przy starcie — blisko / średnio / daleko, A/B faza wył. / wł.
    // (nastawa płyt `fazaSila`), seria 8 klatek powolnego obrotu kamery z fazą
    const P = '33-faza';
    const pustka = [Es[0] - u[0] * dl * 0.35 + v[0] * dl * 0.25, Es[1] - u[1] * dl * 0.35 + v[1] * dl * 0.25];
    const doS = [Ss[0] - pustka[0], Ss[1] - pustka[1]], azS = azNa(doS[0], doS[1]), kS = Math.atan2(doS[1], doS[0]);
    const kurs = kS - Math.PI / 2, patrz = [Math.cos(kurs - Math.PI / 2), Math.sin(kurs - Math.PI / 2)];
    await ustawWzgl('earth', pustka[0] - Es[0], pustka[1] - Es[1], 0, kurs);
    await json(`${HAK}.ustaw({ pauza: true })`);
    const faza = async (x) => { await json(`${SW}.ustaw({ plyty: { fazaSila: ${x} } })`); await klatki(6); };
    const ab = async (nazwa, kam) => {
      for (const [k, x] of [['wyl', 0], ['wl', 1]]) { await faza(x); await kam(); await klatki(12); await zrzut(`${P}-${nazwa}-${k}`); }
      if (pary) para(`${P}-${nazwa}-wyl`, `${P}-${nazwa}-wl`, `${P}-${nazwa}-para`);
    };
    const azB = (azNa(patrz[0], patrz[1]) + 35).toFixed(2);
    for (const [nazwa, zoom] of [['blisko', 1.6], ['srednio', 0.6], ['daleko', 0.12]]) {
      await ab(`atlas-${nazwa}`, () => json(`${HAK}.kamera({ tryb: 'wolna', az: ${azB}, kat: 58, zoom: ${(zoom * W / 1600).toFixed(3)}, przes: [0, 0, 0] })`));
    }
    await faza(1);
    for (let i = 0; i < 8; i++) {
      await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azB} + ${i * 2}, kat: 58, zoom: ${(1.2 * W / 1600).toFixed(3)}, przes: [0, 0, 0] })`); await klatki(8);
      await zrzut(`${P}-seria-${i}`);
    }
    await json(`${HAK}.ustaw({ pauza: false })`);
    await json(`${HAK}.reset()`); await czekaj(1200);
    const st = await json(`${HAK}.stats()`), g = st.gracz.pozycja;
    await json(`${HAK}.ustaw({ pauza: true })`);
    const b = st.fizyka.kukly.find((k) => /bellator/.test(k.model));
    if (b) {
      const przes = JSON.stringify([b.pozycja[0] - g[0], b.pozycja[1] - g[1], b.pozycja[2] - g[2]]);
      const doSb = [Ss[0] - (Es[0]), Ss[1] - (Es[1])], azSb = azNa(doSb[0], doSb[1]);
      for (const [nazwa, zoom] of [['blisko', 2.2], ['srednio', 0.9], ['daleko', 0.25]]) {
        await ab(`bellator-${nazwa}`, () => json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azSb + 140).toFixed(2)}, kat: 60, zoom: ${(zoom * W / 1600).toFixed(3)}, przes: ${przes} })`));
      }
    }
    await faza(1);
    await json(`${HAK}.ustaw({ pauza: false })`);
    wyn.faza = await json(`${HAK}.wnetrze.okr3d.zasoby ? [...${HAK}.wnetrze.okr3d.zasoby.geometrie.entries()].map(([k, g]) => ({ model: k, faza: g.faza })) : null`);
    console.log(`faza: ${JSON.stringify(wyn.faza)}`);
  } else if (sc === 'cienPlanetWyglad') {
    // CIEŃ CIAŁ A WYGLĄD PLANET (przegląd kodu, pkt 1 i 7): Ziemia z ringiem przy terminatorze, ring po stronie dziennej
    // i nocnej, Księżyc — pary „Cień planet” wyłączony (= obraz `main`: w perspektywie maska ekranowa wyłączona) / włączony;
    // ma nie być szwu na terminatorze, a noc i pas zachodu planet bez zmian
    const P = '38-planety';
    const kadry = [
      ['terminator', [v[0] * 1.9 * E.R, v[1] * 1.9 * E.R], azNa(-v[0], -v[1]), 70, 0.012],
      ['ring-dzien', [-u[0] * 1.8 * E.R, -u[1] * 1.8 * E.R], azNa(u[0], u[1]), 62, 0.02],
      ['ring-noc', [u[0] * 1.8 * E.R + v[0] * 0.3 * E.R, u[1] * 1.8 * E.R + v[1] * 0.3 * E.R], azNa(-u[0], -u[1]), 62, 0.02],
      ['noc-planety', [u[0] * 3.2 * E.R, u[1] * 3.2 * E.R], azNa(-u[0], -u[1]), 66, 0.008]
    ];
    for (const [nazwa, off, az, kat, zoom] of kadry) {
      await ustawWzgl('earth', off[0], off[1], 0, 0);
      await json(`${HAK}.ustaw({ pauza: true })`);
      for (const [k, c] of [['wyl', 'wylaczony'], ['wl', 'wlaczony']]) {
        await cien(c);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: ${az.toFixed(2)}, kat: ${kat}, zoom: ${(zoom * W / 1600).toFixed(4)}, przes: [0, 0, 0] })`); await klatki(14);
        await zrzut(`${P}-${nazwa}-${k}`);
      }
      if (pary) para(`${P}-${nazwa}-wyl`, `${P}-${nazwa}-wl`, `${P}-${nazwa}-para`);
      const a = readPng(join(out, `${P}-${nazwa}-wyl.png`)), b = readPng(join(out, `${P}-${nazwa}-wl.png`));
      wyn[nazwa] = roznicaPikseli(a, b, null, 12);
      await json(`${HAK}.ustaw({ pauza: false })`);
      console.log(`planety ${nazwa}: piksele różne (cień wył. / wł.) ${JSON.stringify(wyn[nazwa])}`);
    }
    await cien('wlaczony');
    // Księżyc z bliska (strona dzienna / nocna)
    const luna = await json(`(() => { const C = ${HAK}.wnetrze.Core3D, D = C.shaftDiscs, n = C.shaftDiscCount; let best = null;
      for (let i = 0; i < n; i++) { const x = D[i * 4], y = D[i * 4 + 1], R = D[i * 4 + 2]; const d = Math.hypot(x - ${Es[0]}, y - ${Es[1]});
        if (d < 1000 || d > 400000 || R < 500) continue; if (!best || d < best.d) best = { x, y, R, d }; } return best; })()`);
    if (luna) {
      const p0 = await json(`${HAK}.wnetrze.u`);
      const dl2 = Math.hypot(luna.x - Ss[0], luna.y - Ss[1]), ul = [(luna.x - Ss[0]) / dl2, (luna.y - Ss[1]) / dl2], vl = [-ul[1], ul[0]];
      await json(`${HAK}.ustawGracza('-', ${luna.x + vl[0] * 3 * luna.R} - ${p0.X}, ${luna.y + vl[1] * 3 * luna.R} - ${p0.Y}, 0, 0)`); await czekaj(500);
      await json(`${HAK}.ustaw({ pauza: true })`);
      for (const [k, c] of [['wyl', 'wylaczony'], ['wl', 'wlaczony']]) {
        await cien(c);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(-vl[0], -vl[1]).toFixed(2)}, kat: 72, zoom: ${(0.035 * W / 1600).toFixed(4)}, przes: [0, 0, 0] })`); await klatki(14);
        await zrzut(`${P}-ksiezyc-${k}`);
      }
      if (pary) para(`${P}-ksiezyc-wyl`, `${P}-ksiezyc-wl`, `${P}-ksiezyc-para`);
      wyn.ksiezyc = roznicaPikseli(readPng(join(out, `${P}-ksiezyc-wyl.png`)), readPng(join(out, `${P}-ksiezyc-wl.png`)), null, 12);
      console.log(`planety ksiezyc: ${JSON.stringify(wyn.ksiezyc)}`);
      await cien('wlaczony');
      await json(`${HAK}.ustaw({ pauza: false })`);
    }
  } else if (sc === 'fazaPx') {
    // FAZA — SZEROKOŚĆ MINIMALNA (runda 3): kamera ZABLOKOWANA przy domyślnym zoomie gry i ze średniej odległości,
    // `fazaPx` 2 / 3 (i bez fazy) — start przy Ziemi
    const P = '36-fazaPx';
    await json(`${HAK}.reset()`); await czekaj(1200);
    await json(`${HAK}.ustaw({ pauza: true })`);
    for (const [nazwa, zoom] of [['domyslny', (H / 4800).toFixed(4)], ['sredni', (H / 2200).toFixed(4)], ['bliski', (H / 1100).toFixed(4)]]) {
      const pliki = [];
      for (const [k, sila, px] of [['bez', 0, 2], ['2px', 1, 2], ['3px', 1, 3]]) {
        await json(`${SW}.ustaw({ plyty: { fazaSila: ${sila}, fazaPx: ${px} } })`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom} })`); await klatki(14);
        const n = `${P}-${nazwa}-${k}`; await zrzut(n); pliki.push(n);
      }
      if (pary) { para(pliki[1], pliki[2], `${P}-${nazwa}-2px-3px`); para(pliki[0], pliki[2], `${P}-${nazwa}-bez-3px`); }
    }
    await json(`${SW}.ustaw({ plyty: { fazaSila: 1, fazaPx: 2 } })`);
    await json(`${HAK}.ustaw({ pauza: false })`);
  } else if (sc === 'kierunekSlonca') {
    // KIERUNEK ŚWIATŁA SŁOŃCA (runda 2): te same kadry przy 49° / 30° / prawdziwym kierunku — kamera zablokowana nad Atlasem,
    // wolna ze Słońcem w kadrze (zgodność światła z tarczą), Bellator (start, kukły)
    const P = '34-kierunek', kierunekStartu = (await json(`${SW}.stan()`)).kierunek;
    await json(`${HAK}.reset()`); await czekaj(1200);
    const st = await json(`${HAK}.stats()`), g = st.gracz.pozycja;
    const sc0 = await json(`${HAK}.wnetrze.u`);
    const gs = [sc0.X + g[0], sc0.Y + g[1]];
    const doS = [Ss[0] - gs[0], Ss[1] - gs[1]], azS = azNa(doS[0], doS[1]);
    await json(`${HAK}.ustaw({ pauza: true })`);
    const b = st.fizyka.kukly.find((k) => /bellator/.test(k.model));
    const przesB = b ? JSON.stringify([b.pozycja[0] - g[0], b.pozycja[1] - g[1], b.pozycja[2] - g[2]]) : '[0, 0, 0]';
    const kadry = [
      ['zablokowana', () => json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 2200).toFixed(4)} })`)],
      ['slonce-w-kadrze', () => json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azS + 12).toFixed(2)}, kat: 80, zoom: ${(0.45 * W / 1600).toFixed(3)}, przes: [0, 0, 0] })`)],
      ['bellator', () => json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azS + 140).toFixed(2)}, kat: 62, zoom: ${(1.0 * W / 1600).toFixed(3)}, przes: ${przesB} })`)]
    ];
    for (const [nazwa, kam] of kadry) {
      const pliki = [];
      for (const k of ['49', '30', '0']) {
        await json(`${SW}.ustaw({ kierunek: '${k}' })`); await kam(); await klatki(14);
        const n = `${P}-${nazwa}-${k}`; await zrzut(n); pliki.push(n);
      }
      if (pary) { para(pliki[0], pliki[1], `${P}-${nazwa}-49-30`); para(pliki[0], pliki[2], `${P}-${nazwa}-49-0`); }
    }
    await json(`${SW}.ustaw({ kierunek: '${kierunekStartu}' })`);
    await json(`${HAK}.ustaw({ pauza: false })`);
  } else if (sc === 'poswiata') {
    // POŚWIATA PLANETY (runda 2, × 8): okręt po dziennej stronie Ziemi (między Słońcem a Ziemią, w bok), kamera od Ziemi
    // patrzy na burtę odwróconą od Słońca, z góry (Słońce poza kadrem); A/B poświata 0 / 8
    const P = '35-poswiata';
    const wyniki = [];
    for (const [nazwa, odl] of [['blisko', 1.6], ['dalej', 2.6]]) {
      await ustawWzgl('earth', -u[0] * odl * E.R + v[0] * 0.5 * E.R, -u[1] * odl * E.R + v[1] * 0.5 * E.R, 0, Math.atan2(v[1], v[0]));
      await json(`${HAK}.ustaw({ pauza: true })`);
      for (const [k, x] of [['bez', 0], ['ze', 8]]) {
        await json(`${SW}.ustaw({ nastawy: { poswiata: ${x} } })`);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(-u[0], -u[1]).toFixed(2)}, kat: 38, zoom: ${(0.6 * W / 1600).toFixed(3)}, przes: [0, 0, 0] })`); await klatki(14);
        await zrzut(`${P}-${nazwa}-${k}`);
      }
      if (pary) para(`${P}-${nazwa}-bez`, `${P}-${nazwa}-ze`, `${P}-${nazwa}-para`);
      if (args.swDiag && nazwa === 'blisko') {
        // diagnoza jasnych plam: bez emisji lamp w dzień / sufit połysku krawędzi jak płyty / bez połysku Słońca
        for (const [k, n] of [['emisja0', { emisjaDzien: 0 }], ['sufitKr', { sufitKrawedzi: 0.55 }], ['sufit0', { sufitKrawedzi: 0.0, sufitPolysku: 0.0 }]]) {
          await json(`${SW}.ustaw({ nastawy: ${JSON.stringify(n)} })`); await klatki(10); await zrzut(`${P}-diag-${k}`);
          await json(`${SW}.ustaw({ nastawy: { emisjaDzien: 0.4, sufitKrawedzi: 1.5, sufitPolysku: 0.55 } })`);
        }
      }
      wyniki.push({ nazwa, odlR: odl, widocznosc: (await visGracza()).lum, poswiata: await json(`(async () => { const U = (await import('/src/3d/slonce/cienCial.js')).cienCialUniforms; return { cialo: U.poswiata.value.toArray(), barwa: U.poswiataBarwa.value.toArray() }; })()`) });
      await json(`${HAK}.ustaw({ pauza: false })`);
    }
    await json(`${SW}.ustaw({ nastawy: { poswiata: 8 } })`);
    wyn.poswiata = wyniki;
    console.log(`poświata: ${JSON.stringify(wyniki)}`);
  } else if (sc === 'cienPlanety') {
    const P = '30-cien';
    // ciało i oś cienia: Ziemia (oś = od Słońca przez środek) i Luna (tarcza z `shaftDiscs` najbliżej Ziemi)
    const cele = [{ id: 'earth', srodek: Es, R: E.R, nazwa: 'ziemia' }];
    const luna = await json(`(() => { const C = ${HAK}.wnetrze.Core3D, D = C.shaftDiscs, n = C.shaftDiscCount; let best = null;
      for (let i = 0; i < n; i++) { const x = D[i * 4], y = D[i * 4 + 1], R = D[i * 4 + 2]; const d = Math.hypot(x - ${Es[0]}, y - ${Es[1]});
        if (d < 1000 || d > 400000 || R < 500) continue; if (!best || d < best.d) best = { x, y, R, d }; } return best; })()`);
    if (luna) cele.push({ id: '-', srodek: [luna.x, luna.y], R: luna.R, nazwa: 'luna' });
    for (const c of cele) {
      const dlc = Math.hypot(c.srodek[0] - Ss[0], c.srodek[1] - Ss[1]);
      const uc = [(c.srodek[0] - Ss[0]) / dlc, (c.srodek[1] - Ss[1]) / dlc];
      // bok odchodzi OD drugiego ciała (Luna stoi przy Ziemi — jej cień nie może wejść w pomiar cienia Ziemi i odwrotnie)
      const inne = c.nazwa === 'ziemia' ? (luna ? [luna.x, luna.y] : null) : Es;
      let vc = [-uc[1], uc[0]];
      if (inne && (inne[0] - c.srodek[0]) * vc[0] + (inne[1] - c.srodek[1]) * vc[1] > 0) vc = [-vc[0], -vc[1]];
      // odległość za ciałem: poza ringiem Ziemi (2,2 R); za Luną — w stożku umbry (wierzchołek ~ D · R / (RS − R))
      const za = c.nazwa === 'ziemia' ? 2.2 * c.R : Math.min(2.5 * c.R, 0.5 * dlc * c.R / (S.R - c.R));
      const yaw = Math.atan2(vc[1], vc[0]);
      // punkt (fizyka gracza) dla przesunięcia w bok `l` [j.] — przez rozkaz ustawGracza względem środka ciała
      const idz = async (l) => {
        const dx = c.srodek[0] + uc[0] * za + vc[0] * l, dy = c.srodek[1] + uc[1] * za + vc[1] * l;
        if (c.id === 'earth') await ustawWzgl('earth', dx - Es[0], dy - Es[1], 0, yaw);
        else { const p0 = await json(`${HAK}.wnetrze.u`); await json(`${HAK}.ustawGracza('-', ${dx} - ${p0.X}, ${dy} - ${p0.Y}, 0, ${yaw})`); await czekaj(500); }
        return (await visGracza()).lum;
      };
      // położenia o zadanej widoczności (szukanie połówkowe po przesunięciu w bok; widoczność rośnie z l)
      const cele_vis = [1, 0.9, 0.7, 0.5, 0.3, 0.12, 0.03, 0];
      const lMax = c.R * 2.6;
      const wynC = { R: c.R, za: Math.round(za), polozenia: [] };
      for (let qi = 0; qi < cele_vis.length; qi++) {
        const cel = cele_vis[qi];
        let l;
        if (cel >= 1) l = lMax;
        else if (cel <= 0) l = 0;
        else { let lo = 0, hi = lMax; for (let it = 0; it < 9; it++) { const m = (lo + hi) / 2; const vm = await idz(m); if (vm < cel) lo = m; else hi = m; } l = (lo + hi) / 2; }
        const lum = await idz(l);
        const vv = await visGracza();
        await json(`${HAK}.ustaw({ pauza: true })`);
        // kadr bliski: kamera wolna z boku okrętu, Słońce za kamerą (25° w bok) — widać stronę, na którą pada światło
        await json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azNa(uc[0], uc[1]) + 25).toFixed(2)}, kat: 64, zoom: ${(0.55 * W / 1600).toFixed(3)}, przes: [0, 0, 0] })`); await klatki(12);
        const nB = `${P}-${c.nazwa}-${qi}-v${lum.toFixed(2)}-blisko`;
        await zrzut(nB);
        // kadr szeroki: okręt na tle ciała, Słońce za ciałem (patrzymy od okrętu ku Słońcu, z góry pod 60°)
        await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(-uc[0], -uc[1]).toFixed(2)}, kat: 58, zoom: ${(c.nazwa === 'ziemia' ? 0.0035 : 0.012) * W / 1600}, przes: [0, 0, 0] })`); await klatki(12);
        const nS = `${P}-${c.nazwa}-${qi}-v${lum.toFixed(2)}-szeroko`;
        await zrzut(nS);
        const wpis = { cel, przesuniecieWBok: Math.round(l), widocznosc: +lum.toFixed(4), rgb: vv.rgb.map((x) => +x.toFixed(4)), zrzuty: [nB, nS] };
        // A/B przełącznika (półcień i umbra): ten sam kadr bliski z wyłączonym cieniem planet
        if (cel === 0.3 || cel === 0) {
          await json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azNa(uc[0], uc[1]) + 25).toFixed(2)}, kat: 64, zoom: ${(0.55 * W / 1600).toFixed(3)}, przes: [0, 0, 0] })`); await klatki(12);
          await cien('wylaczony');
          const nW = `${nB}-cien-wylaczony`;
          await zrzut(nW);
          await cien('wlaczony');
          if (pary) para(nW, nB, `${nB}-para-wyl-wl`);
          wpis.zrzutBezCienia = nW;
        }
        await json(`${HAK}.ustaw({ pauza: false })`);
        wynC.polozenia.push(wpis);
        console.log(`cień ${c.nazwa} [${qi}] cel ${cel}: w bok ${Math.round(l)} j., widoczność ${lum.toFixed(4)} rgb ${vv.rgb.map((x) => x.toFixed(3)).join(' / ')}`);
      }
      wyn[c.nazwa] = wynC;
    }
    wyn.stanCienia = await json(`${SW}.stan()`);
  } else {
    const P = '31-kadlub';
    const zoomBlisko = (0.6 * W / 1600).toFixed(3);
    const kadry = async (nazwa, ustawKamere) => {
      if (args.swTylkoKoszt) return;
      for (const k of ['dawny', 'nowy']) {
        await wyglad(k);
        await ustawKamere();
        await klatki(14);
        await zrzut(`${P}-${nazwa}-${k}`);
      }
      if (pary) para(`${P}-${nazwa}-dawny`, `${P}-${nazwa}-nowy`, `${P}-${nazwa}-para`);
    };
    // A) pustka: daleko od planet; kamera zawsze na BURTĘ okrętu (patrzy w poprzek kadłuba), kurs okrętu dobrany tak, żeby
    // Słońce stało względem kamery jak w nazwie kadru (za kamerą, z boku — od dziobu, pod światło, z góry)
    const pustka = [Es[0] - u[0] * dl * 0.35 + v[0] * dl * 0.25, Es[1] - u[1] * dl * 0.35 + v[1] * dl * 0.25];
    const doS = [Ss[0] - pustka[0], Ss[1] - pustka[1]], azS = azNa(doS[0], doS[1]), kS = Math.atan2(doS[1], doS[0]);
    await ustawWzgl('earth', pustka[0] - Es[0], pustka[1] - Es[1], 0, kS + Math.PI / 2);
    wyn.pustka = { widocznosc: (await visGracza()).lum };
    // kurs okrętu (rad, scena) i kierunek patrzenia kamery (az) na kadr; kamera patrzy prostopadle do kursu
    const naBurte = async (kurs, kat, nazwa) => {
      await json(`${HAK}.ustaw({ pauza: false })`);
      await ustawWzgl('earth', pustka[0] - Es[0], pustka[1] - Es[1], 0, kurs);
      await json(`${HAK}.ustaw({ pauza: true })`);
      const patrz = [Math.cos(kurs - Math.PI / 2), Math.sin(kurs - Math.PI / 2)];
      await kadry(nazwa, () => json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(patrz[0], patrz[1]).toFixed(2)}, kat: ${kat}, zoom: ${zoomBlisko}, przes: [0, 0, 0] })`));
    };
    // patrz = kurs − 90°: Słońce za kamerą ⇔ patrz = −doS ⇔ kurs = kS + 90° − 180°
    await naBurte(kS - Math.PI / 2, 62, 'pustka-slonce-za-kamera');
    await naBurte(kS, 62, 'pustka-slonce-z-boku');
    await naBurte(kS + Math.PI / 2, 70, 'pustka-pod-swiatlo');
    await naBurte(kS - Math.PI / 4, 14, 'pustka-z-gory');
    await json(`${HAK}.ustaw({ pauza: false })`);
    await ustawWzgl('earth', pustka[0] - Es[0], pustka[1] - Es[1], 0, kS - Math.PI / 2);
    await json(`${HAK}.ustaw({ pauza: true })`);
    await kadry('pustka-zablokowana', () => json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 2600).toFixed(4)} })`));
    // seria: powolny obrót kamery (3° na klatkę) — wędrówka odblasku po płytach (nowy wygląd)
    await wyglad('nowy');
    for (let i = 0; i < (args.swTylkoKoszt ? 0 : 8); i++) {
      await json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azS + 160).toFixed(2)} + ${i * 3}, kat: 66, zoom: ${zoomBlisko}, przes: [0, 0, 0] })`); await klatki(8);
      await zrzut(`${P}-seria-${i}`);
    }
    // KOSZT GPU (opcjonalnie): ten sam kadr, okręt na pół kadru, warianty przeplatane
    if (args.swKoszt) {
      await json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azS + 180).toFixed(2)}, kat: 62, zoom: ${(0.9 * W / 1600).toFixed(3)}, przes: [0, 0, 0] })`); await klatki(20);
      const P8 = { poswiata: 8 };
      const warianty = { dawny: { kadlub: 'dawny', cien: 'wlaczony', nastawy: P8, plyty: { fazaSila: 1 } }, nowy: { kadlub: 'nowy', cien: 'wlaczony', nastawy: P8, plyty: { fazaSila: 1 } },
        nowyBezCienia: { kadlub: 'nowy', cien: 'wylaczony', nastawy: P8, plyty: { fazaSila: 1 } }, nowyBezPoswiaty: { kadlub: 'nowy', cien: 'wlaczony', nastawy: { poswiata: 0 }, plyty: { fazaSila: 1 } },
        nowyBezFazy: { kadlub: 'nowy', cien: 'wlaczony', nastawy: P8, plyty: { fazaSila: 0 } } };
      const pr = Object.fromEntries(Object.keys(warianty).map((k) => [k, []]));
      // przeplatane: każda runda — wszystkie warianty po kolei, po 3 odczyty `gpuFrameMs` (nowe próbki zegara) na wariant
      for (let r = 0; r < (Number(args.swRundy) || 10); r++) {
        for (const [k, w] of Object.entries(warianty)) {
          await json(`${SW}.ustaw(${JSON.stringify(w)})`); await czekaj(500);
          // tylko NOWE próbki zegara GPU (licznik `gpuFrameSamples`) — stała wartość przy braku nowej próbki to nie pomiar
          const nowe = await json(`(async () => { const C = ${HAK}.wnetrze.Core3D, out = []; let n0 = C.gpuFrameSamples | 0; const t0 = performance.now();
            while (out.length < 4 && performance.now() - t0 < 8000) { await ${HAK}.runFrames(2); const n = C.gpuFrameSamples | 0; if (n !== n0) { n0 = n; out.push(Number(C.gpuFrameMs)); } }
            return out; })()`, 20000);
          pr[k].push(...nowe);
        }
      }
      await json(`${SW}.ustaw({ kadlub: 'nowy', cien: 'wlaczony', nastawy: { poswiata: 8 }, plyty: { fazaSila: 1 } })`);
      const kw = (a, f) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? +b[Math.min(b.length - 1, Math.floor(b.length * f))].toFixed(3) : null; };
      wyn.kosztGpu = Object.fromEntries(Object.entries(pr).map(([k, a]) => [k, { q1: kw(a, 0.25), mediana: kw(a, 0.5), q3: kw(a, 0.75), probki: a.length }]));
      console.log(`koszt GPU (mediana ms): ${JSON.stringify(wyn.kosztGpu)}`);
    }
    await json(`${HAK}.ustaw({ pauza: false })`);
    // B) dzienna strona Ziemi (poświata planety): 2,2 R od środka ku Słońcu, przesunięte w bok
    await ustawWzgl('earth', -u[0] * 1.9 * E.R + v[0] * 1.2 * E.R, -u[1] * 1.9 * E.R + v[1] * 1.2 * E.R, 0, Math.atan2(v[1], v[0]));
    wyn.dzienZiemi = { widocznosc: (await visGracza()).lum };
    await json(`${HAK}.ustaw({ pauza: true })`);
    // okręt kursem wzdłuż v (Ziemia z jednej burty, Słońce z drugiej): kamera z burty od Słońca (Ziemia za okrętem —
    // planeta oświetla burtę odwróconą od kamery) i od Ziemi (widać burtę w poświacie planety, Słońce za okrętem)
    await kadry('ziemia-dzien-od-slonca', () => json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(u[0], u[1]).toFixed(2)}, kat: 66, zoom: ${zoomBlisko}, przes: [0, 0, 0] })`));
    await kadry('ziemia-dzien-od-planety', () => json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(-u[0], -u[1]).toFixed(2)}, kat: 70, zoom: ${zoomBlisko}, przes: [0, 0, 0] })`));
    await json(`${HAK}.ustaw({ pauza: false })`);
    // C) start (kukły): Bellator i frachtowiec z bliska
    await json(`${HAK}.reset()`); await czekaj(1200);
    const st = await json(`${HAK}.stats()`), g = st.gracz.pozycja;
    wyn.start = { widocznosc: (await visGracza()).lum };
    await json(`${HAK}.ustaw({ pauza: true })`);
    for (const k of st.fizyka.kukly) {
      if (!/bellator|frachtowiec/.test(k.model)) continue;
      const przes = [k.pozycja[0] - g[0], k.pozycja[1] - g[1], k.pozycja[2] - g[2]];
      await kadry(`kukla-${k.model}`, () => json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azS + 100).toFixed(2)}, kat: 60, zoom: ${(0.9 * W / 1600).toFixed(3)}, przes: ${JSON.stringify(przes)} })`));
    }
    await kadry('start-zablokowana', () => json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 2600).toFixed(4)} })`));
    await json(`${HAK}.ustaw({ pauza: false })`);
    await wyglad('nowy');
  }
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: ${(H / 4800).toFixed(4)} })`);
  const s = await json(`${HAK}.stats()`);
  wyn.pipelineSync = s.pipelineSync; wyn.pipelineSyncNazwy = s.pipelineSyncNazwy; wyn.bledy = s.bledy.length;
  console.log(`${sc}: pipeline'y sync ${s.pipelineSync}, błędy ${s.bledy.length}`);
  return wyn;
}

async function scenaAi(sc) {
  await json(`${HAK}.reset()`); await czekaj(600);
  // gracz bierny jak przed kierowaniem ogniem (automat dział wył. — sceny AI mierzą ogień wroga i ogień ręczny gracza);
  // obrona punktowa tylko u wrogów — CIWS Atlasa zestrzeliwałby rakiety wroga, które odrywają płyty biernego gracza
  await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`);
  await json(`${HAK}.walka.ustawObrone?.('wrogowie') ?? null`);
  try { return await scenaAiW(sc); } finally { await json(`${HAK}.walka.ustawObrone?.('wszyscy') ?? null`); }
}
async function scenaAiW(sc) {
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.2 })`);
  const IFs = async () => (await json(`${IF}.stan()`)).gracz;
  const graczPoz = async () => (await json(`${HAK}.ai.stan()`)).find((o) => o.gracz).pozycja;
  const wynik = {};
  if (sc === 'aiPojedynek') {
    wynik.krok0 = await probkiKroku(2500);
    wynik.kokpitPrzed = await IFs();
    await json(`${HAK}.ai.zerujStrzaly()`);
    await klawisz('F3'); await czekaj(800);
    const w = (await wrogowieAi()).pop();
    if (!w) { console.log('AI: F3 nie dodał wroga'); kod = 1; return wynik; }
    wynik.walka = await czekajNaWalke(w.id);
    if (wynik.walka.t === null) { console.log(`AI: wróg nie podszedł do walki (${JSON.stringify(wynik.walka.stan)})`); kod = 1; }
    wynik.krok1 = await probkiKroku(6000);
    // ostrzał biernego gracza: do pierwszych oderwanych płyt (twardość Atlasa 4 — Tempesty zrywają płyty po kilkunastu s)
    { const t0 = Date.now(); while (Date.now() - t0 < 45000 && (await IFs()).plyty[0] >= wynik.kokpitPrzed.plyty[0]) await czekaj(1500); wynik.doPlytS = +((Date.now() - t0) / 1000 + 6).toFixed(1); }
    const g = await graczPoz(), o = (await json(`${HAK}.ai.stan()`)).find((q) => q.id === w.id);
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.2 })`); await czekaj(400);
    await zrzut('20-ai-pojedynek-40');
    await kameraMiedzy(g, o.pozycja, { zoom: 0.28 }); await zrzut('20b-ai-pojedynek-wolna-poza-izo');
    await kameraMiedzy(g, o.pozycja, { az: -70, kat: 76, zoom: 0.3 }); await zrzut('20c-ai-pojedynek-wolna-z-boku');
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.2 })`);
    wynik.kokpitPo = await IFs();
    wynik.wrog = o; wynik.strzaly = await json(`${HAK}.ai.strzaly()`);
    const kp = wynik.kokpitPrzed, kq = wynik.kokpitPo;
    console.log(`aiPojedynek: płyty gracza odpadają po ~${wynik.doPlytS} s walki; strzały ${JSON.stringify(wynik.strzaly)}; walka po ${wynik.walka.t} s, odl ${o.odl} j., tryb ${o.tryb}; szkielet gracza ${kp.szkielet[0]} → ${kq.szkielet[0]}, płyty ${kp.plyty[0]} → ${kq.plyty[0]}; krok 0 AI ${wynik.krok0.krokMs} ms, 1 AI ${wynik.krok1.krokMs} ms (AI ${wynik.krok1.aiMs} ms)`);
    if (!(kq.plyty[0] < kp.plyty[0])) { console.log('AI: gracz nie stracił płyt'); kod = 1; }
    // ZASIĘGI (nastawy gry ×2 / ×1,5 przy starcie): gracz odpowiada ogniem z dystansu, który trzyma wróg — płyty wroga
    // przed i po 10 s; potem przełącznik „Zasięg dział” w panelu ×1 w trakcie walki — dystans wroga po 15 s; powrót do domyślnej
    wynik.nastawy = await json(`${HAK}.walka.nastawy?.() ?? null`);
    const plytyWroga = async () => (await json(`${HAK}.walka.okrety()`)).find((q) => q.id === w.id)?.plytyOderwane ?? null;
    const pw0 = await plytyWroga();
    await json(`${HAK}.walka.celuj({ okret: ${w.id}, lokalny: [40, 0, 10] })`); await json(`${HAK}.ai.ogienGracza([1, 2, 3], true)`);
    await czekaj(10000);
    await json(`${HAK}.ai.ogienGracza([1, 2, 3], false)`); await json(`${HAK}.walka.ogien(false)`); await json(`${HAK}.walka.celuj(null)`);
    wynik.ogienGracza = { odl: (await json(`${HAK}.ai.stan()`)).find((q) => q.id === w.id).odl, plytyWrogaPrzed: pw0, plytyWrogaPo: await plytyWroga() };
    // WNĘTRZNOŚCI (domyślnie wł.): po 10 s ognia wszystkich grup wróg bywa wrakiem (rdzeń, rozpad) albo bez silników — stan do
    // logu
    const wnStan = async (id) => (await json(`${HAK}.wnetrznosci?.stan?.() ?? []`)).find((q) => q.id === id) || null;
    const s1 = await wnStan(w.id);
    wynik.wrogPoOstrzale = s1 ? { zyje: !s1.zniszczony && s1.dzialajacy, wrak: s1.wrakPowod, rdzen: s1.rdzen, silniki: `${s1.silnikiZywe}/${s1.silniki}`, ciag: s1.ciag } : null;
    console.log(`aiPojedynek: wróg po 10 s ostrzału — ${s1 ? (s1.zniszczony || !s1.dzialajacy ? `WRAK (${s1.wrakPowod})` : 'żyje') : '?'}, rdzeń ${s1?.rdzen ?? '?'}, silniki ${s1 ? `${s1.silnikiZywe}/${s1.silniki}` : '?'} (ciąg ${s1?.ciag ?? '?'}), płyty oderwane ${wynik.ogienGracza.plytyWrogaPo}`);
    // PRZEŁĄCZNIK ZASIĘGU: zawsze ŚWIEŻY wróg w STAŁYM, CZYSTYM miejscu — pozostałe okręty (pierwszy wróg, kukły) usunięte,
    // nowy przez hak `ai.dodaj` 5,5 tys. j. na wprost dziobu (nie F3: jego odsunięcie w bok rośnie z licznikiem wrogów, który
    // nie zeruje się między scenami — wróg lądował za rzędem kukieł albo przy ringu i stał ~2,3 tys. j. zamiast ~6,3 tys.);
    // dystans domyślny dopiero, gdy wróg ustoi w paśmie trzymania (zmiana < 60 j. przez 3 s, najwyżej 40 s)
    for (const q of await json(`${HAK}.walka.okrety()`)) if (!q.gracz) await json(`${HAK}.walka.usunOkret(${q.id})`);
    await czekaj(400);
    const idZ = await json(`${HAK}.ai.dodaj('bellator', { odl: 5500, bok: 0 })`);
    const wz = (await wrogowieAi()).find((q) => q.id === idZ);
    if (!wz) { console.log('AI: hak nie dodał wroga do testu zasięgu'); kod = 1; return wynik; }
    const wk = await czekajNaWalke(wz.id);
    if (wk.t === null) { console.log(`AI: wróg do testu zasięgu nie podszedł (${JSON.stringify(wk.stan)})`); kod = 1; }
    const odlZ = async () => (await json(`${HAK}.ai.stan()`)).find((q) => q.id === wz.id).odl;
    { const t0 = Date.now(); let pop = await odlZ(), stoi = 0;
      while (Date.now() - t0 < 40000 && stoi < 3) { await czekaj(1000); const o2 = await odlZ(); stoi = Math.abs(o2 - pop) < 60 ? stoi + 1 : 0; pop = o2; } }
    wynik.wrogZasiegu = { id: wz.id, walkaS: wk.t };
    const odlDom = await odlZ();
    const dom = 4;
    await json(`${HAK}.walka.ustawNastawy({zasiegDzial:1})`); await czekaj(15000);
    wynik.zasiegX1 = { odl: await odlZ(), grupy: (await json(`${HAK}.walka.grupy()`)).map((q) => q.zasieg) };
    await json(`${HAK}.walka.ustawNastawy({zasiegDzial:4})`); await czekaj(15000);
    wynik.zasiegDomyslny = { k: dom, odlPrzed: odlDom, odl: await odlZ(), grupy: (await json(`${HAK}.walka.grupy()`)).map((q) => q.zasieg) };
    console.log(`aiPojedynek: zasięgi — gracz z ${wynik.ogienGracza.odl} j.: płyty wroga ${pw0} → ${wynik.ogienGracza.plytyWrogaPo} oderwanych w 10 s; wróg do testu zasięgu świeży (id ${wz.id}, hak, 5,5 tys. j. na wprost), ×${dom} ${odlDom} j.; „Zasięg dział” ×1 → ${wynik.zasiegX1.odl} j. (grupy ${wynik.zasiegX1.grupy}); ×${dom} → ${wynik.zasiegDomyslny.odl} j. (grupy ${wynik.zasiegDomyslny.grupy})`);
    if (!(wynik.ogienGracza.plytyWrogaPo > pw0)) { console.log('AI: gracz nie trafia wroga z jego dystansu'); kod = 1; }
    // ×1 w trakcie walki: wróg podchodzi na krótszy dystans bojowy; powrót do ×2 — wróg STOI w paśmie trzymania capitalAI
    // (`resolveHoldRange`: bliżej niż dystans bojowy, dalej niż dolna granica pasma — nie cofa się), więc dystans zostaje
    if (!(wynik.zasiegX1.odl < odlDom - 500)) { console.log('AI: przełącznik zasięgu dział nie zmienia dystansu wroga'); kod = 1; }
  } else if (sc === 'aiOgien') {
    const id = await json(`${HAK}.ai.dodaj('bellator', { odl: 3000 })`);
    wynik.walka = await czekajNaWalke(id);
    await json(`${HAK}.ai.zerujStrzaly()`);
    await json(`${HAK}.walka.ustaw({ grupa: 2 })`);
    await json(`${HAK}.ai.ogienGracza([1, 2, 3], true)`);
    const limit = Number(args.limitWraku || 240) * 1000, t0 = Date.now();
    let k = 0, wrak = null, zrobione = false;
    while (Date.now() - t0 < limit) {
      // celowanie przesuwane po kadłubie Bellatora (rama M: ± 250 j. wzdłuż, ± 90 w poprzek) — jak gracz kursorem
      const f = (k * 0.618) % 1, h = (k * 0.377) % 1; k++;
      await json(`${HAK}.walka.celuj({ okret: ${id}, lokalny: [${(-200 + 500 * f).toFixed(1)}, ${(-90 + 180 * h).toFixed(1)}, 10] })`);
      await czekaj(1500);
      const o = (await json(`${HAK}.ai.stan()`)).find((q) => q.id === id);
      if (!zrobione && Date.now() - t0 > 12000) {
        zrobione = true;
        const g = await graczPoz();
        await kameraMiedzy(g, o.pozycja, { zoom: 0.28 }); await zrzut('21-ai-ogien-wymiana');
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.2 })`);
      }
      if (o && !o.dzialajacy) { wrak = { t: (Date.now() - t0) / 1000, stan: o }; break; }
    }
    await json(`${HAK}.ai.ogienGracza([1, 2, 3], false)`); await json(`${HAK}.walka.ogien(false)`); await json(`${HAK}.walka.celuj(null)`);
    wynik.wrak = wrak;
    if (!wrak) { console.log(`aiOgien: Bellator nie stał się wrakiem w ${limit / 1000} s`); kod = 1; return wynik; }
    const przed = (await json(`${HAK}.ai.strzaly()`))[id] || 0, p0 = (await json(`${HAK}.ai.stan()`)).find((q) => q.id === id).pozycja;
    await czekaj(8000);
    const po = (await json(`${HAK}.ai.strzaly()`))[id] || 0, o = (await json(`${HAK}.ai.stan()`)).find((q) => q.id === id), p1 = o.pozycja;
    wynik.strzalyWrakuPo8s = po - przed; wynik.dryf8s = +Math.hypot(p1[0] - p0[0], p1[1] - p0[1]).toFixed(1); wynik.trybWraku = o.tryb;
    const g = await graczPoz();
    await kameraMiedzy(g, p1, { zoom: 0.25 }); await zrzut('21b-ai-wrak-wolna-poza-izo');
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.18 })`); await czekaj(400); await zrzut('21c-ai-wrak-40');
    console.log(`aiOgien: wrak po ${wrak.t} s ognia; strzały wraku przez 8 s: ${wynik.strzalyWrakuPo8s}; dryf ${wynik.dryf8s} j.; tryb ${o.tryb}`);
    if (wynik.strzalyWrakuPo8s > 0) { console.log('AI: wrak strzela'); kod = 1; }
  } else if (sc === 'aiTrzech') {
    for (let i = 0; i < 3; i++) { await klawisz('F3'); await czekaj(500); }
    const W = await wrogowieAi();
    if (W.length !== 3) { console.log(`aiTrzech: ${W.length} wrogów zamiast 3`); kod = 1; }
    wynik.walka = await czekajNaWalke(W[0].id, 4000);
    await czekaj(4000);
    wynik.krok3 = await probkiKroku(6000);
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.13 })`); await czekaj(400); await zrzut('22-ai-jeden-na-trzech-40');
    await json(`${HAK}.kamera({ tryb: 'wolna', az: 30, kat: 55, zoom: 0.13, przes: [0, 0, 0] })`); await czekaj(400); await zrzut('22b-ai-jeden-na-trzech-wolna');
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.2 })`);
    wynik.wrogowie = await wrogowieAi(); wynik.kokpit = await IFs();
    // F1 (prawdziwy klawisz): AI wszystkich wył. → wł.; przełącznik „Kukły przy starcie: z AI” z panelu (hak rejestru) → kukły z AI
    await klawisz('F1'); await czekaj(600);
    wynik.poF1 = (await json(`${HAK}.ai.stan()`)).filter((o) => !o.gracz && o.ai).length;
    await klawisz('F1'); await czekaj(600);
    wynik.poF1x2 = (await json(`${HAK}.ai.stan()`)).filter((o) => !o.gracz && o.ai).length;
    await json(`${HAK}.przelaczniki.ustaw('aiKukly', 'ai')`); await json(`${HAK}.reset()`); await czekaj(1500);
    wynik.kuklyZAi = (await json(`${HAK}.ai.stan()`)).filter((o) => !o.gracz && o.ai).map((o) => `${o.model}:${o.strona}:${o.tryb}`);
    await json(`${HAK}.przelaczniki.ustaw('aiKukly', 'bierne')`); await czekaj(400);
    wynik.przelaczniki = (await json(`${HAK}.przelaczniki.lista()`)).filter((p) => /^ai/.test(p.id)).map((p) => `${p.id}=${p.wartosc}`);
    // F1 i „Kukły przy starcie” — tylko okręty bojowe strony wroga (Bellator, Iron Skull; frachtowiec bierny)
    if (wynik.poF1 !== 0 || wynik.poF1x2 !== 5 || wynik.kuklyZAi.length !== 2 || wynik.kuklyZAi.some((k) => k.startsWith('frachtowiec'))) { console.log(`AI: F1 / przełącznik kukieł — ${JSON.stringify({ poF1: wynik.poF1, poF1x2: wynik.poF1x2, kukly: wynik.kuklyZAi })}`); kod = 1; }
    console.log(`aiTrzech: F1 → ${wynik.poF1} z AI, F1 → ${wynik.poF1x2}; kukły z AI po resecie: ${wynik.kuklyZAi.join(', ')}; przełączniki ${wynik.przelaczniki.join(' ')}`);
    console.log(`aiTrzech: krok z 3 AI ${wynik.krok3.krokMs} ms (maks ${wynik.krok3.krokMaxMs}), AI ${wynik.krok3.aiMs} ms; tryby ${wynik.wrogowie.map((o) => `${o.tryb} ${o.odl}`).join(' | ')}`);
  } else if (sc === 'aiWysokosc') {
    const g0 = await graczPoz();
    for (const [nazwa, dz] of [['wyzej', 400], ['nizej', -400]]) {
      await json(`${HAK}.ustawGracza('-', ${g0[0]}, ${g0[1]}, ${g0[2] + dz})`); await czekaj(300);
      const id = await json(`${HAK}.ai.dodaj('bellator', { odl: 3500, dz: ${-dz} })`);
      await czekajNaWalke(id);
      await czekaj(6000);
      const g = await graczPoz(), o = (await json(`${HAK}.ai.stan()`)).find((q) => q.id === id);
      wynik[nazwa] = { dzGracza: dz, dzWroga: +(o.pozycja[2] - g[2]).toFixed(1), odl: o.odl, tryb: o.tryb };
      await kameraMiedzy(g, o.pozycja, { az: -90, kat: 84, zoom: 0.3 }); await zrzut(`23-ai-cel-${nazwa}-z-boku`);
      await kameraMiedzy(g, o.pozycja, { zoom: 0.28 }); await zrzut(`23b-ai-cel-${nazwa}-poza-izo`);
      await json(`${HAK}.walka.usunOkret(${id})`); await czekaj(300);
    }
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.2 })`);
    console.log(`aiWysokosc: ${JSON.stringify(wynik)}`);
    for (const k of ['wyzej', 'nizej']) if (Math.abs(wynik[k].dzWroga - 60) > 120) { console.log(`AI: pion nie idzie za celem (${k})`); kod = 1; }
  }
  const s = await json(`${HAK}.stats()`);
  wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
  return wynik;
}

/**
 * WNĘTRZNOŚCI OKRĘTU (rdzeń reaktora, silniki, wybuch i dym przy śmierci — reguła `zniszczenia-kadluba`, „Nowa gra”):
 * wnRdzen — Bellator przed dziobem, bateria główna Atlasa w komorę reaktora (`__gra.wnetrznosci.rdzen(id)`) do śmierci od
 * rdzenia; wnRozpad — frachtowiec, bateria i rakiety w dziób (daleko od komory) do śmierci przez rozpad; wnSilnik — Bellator,
 * bateria w silniki prawej burty, potem AI wł. (lot z niesymetrycznym ciągiem). Zrzuty sekwencji (pauza: kamera zablokowana
 * i wolna w tej samej chwili), liczby: trafienia do śmierci, rdzeń, ciąg, wybuchy, pipeline'y.
 */
/**
 * BOMBY (klawisze 5 / 6, `src/gra/bomby/`, rdzeń `walka/bomby.js`): atomowa, potem plazmowa w Bellatora z Atlasa — zrzut
 * prawdziwym klawiszem (kursor nad Bellatorem) albo hakiem, zrzuty: lot, błysk, kula, dym / łuki, para; stan kukieł (belki,
 * płyty, zniszczony), Atlas bez obrażeń, pipeline'y w klatce. Kod 1: bomba nie poszła, brak wybuchu, kukła cała, Atlas ranny.
 */
/** Różnica dwóch zrzutów tego przebiegu (nazwy bez .png): odsetek pikseli z różnicą > 8 i > 32 na 255. */
function roznicaZrzutow(na, nb) {
  const a = readPng(join(out, `${na}.png`)), b = readPng(join(out, `${nb}.png`));
  if (a.width !== b.width || a.height !== b.height) return { pct8: NaN, pct32: NaN };
  const n = a.width * a.height;
  let d8 = 0, d32 = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const m = Math.max(Math.abs(a.data[o] - b.data[o]), Math.abs(a.data[o + 1] - b.data[o + 1]), Math.abs(a.data[o + 2] - b.data[o + 2]));
    if (m > 8) d8++;
    if (m > 32) d32++;
  }
  return { pct8: +(100 * d8 / n).toFixed(3), pct32: +(100 * d32 / n).toFixed(3) };
}

// --sceny supernova — rzeczywisty klawisz 7, formacja poza zasięgiem atomowej
// i jeden okręt kontrolny poza falą. Ujęcia z różnych stron zatrzymane w czasie gry.
async function scenaSupernovy() {
  const Wk = `${HAK}.walka`, B = `${HAK}.bomby`;
  await json(`${HAK}.reset()`); await czekaj(700);
  const okrety = await json(`${Wk}.okrety()`), gracz = okrety.find(o => o.gracz);
  for (const o of okrety) if (!o.gracz) await json(`${Wk}.usunOkret(${o.id})`);
  for (const i of [1, 2]) await json(`${Wk}.ustawAuto(${i}, false)`);
  await json(`${HAK}.wnetrznosci.ustaw(true)`);
  const [x, y, z] = gracz.pozycja, cel = [x - 11000, y, z], grupa = [];
  const dodaj = (dx, dy, dz) => json(`${Wk}.dodajOkret('bellator', {
    x: ${cel[0] + dx}, y: ${cel[1] + dy}, z: ${z + dz}, kurs: ${Math.atan2(-dy, -dx)}, ai: false, dzialajacy: true })`);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, r = 2100 + (i % 4) * 1120;
    grupa.push(await dodaj(r * Math.cos(a), r * Math.sin(a), (i % 3 - 1) * 530));
  }
  const poza = await dodaj(-9700, 0, 0);
  const kamera = async (wys = 12300, kat = 40, az = 0) => {
    await json(`${HAK}.kamera({ tryb:'wolna', az:${az}, kat:${kat}, zoom:${H / wys}, przes:[-11000,0,0] })`);
    await klatki(5);
  };
  await kamera();
  const px = await json(`${B}.rzut(${cel})`), w0 = (await json(`${B}.stats()`)).obraz.wybuchy;
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px.x, y: px.y });
  await klatki(3);
  const czas = () => json(`${HAK}.stats().fizyka.czas`);
  const start = await czas(), limit = Date.now() + 90000;
  const doChwili = async (cel) => {
    while ((await czas()) < cel) {
      if (Date.now() > limit) throw new Error('Supernova: czas gry stanął');
      await klatki(1);
    }
  };
  for (const type of ['rawKeyDown', 'keyUp']) {
    await cdp.send('Input.dispatchKeyEvent', { type, key: '7', code: 'Digit7', windowsVirtualKeyCode: 55 });
  }
  await doChwili(start + 1.9);
  const stan = await json(`${B}.stan()`);
  if (stan?.wynik[2] !== 2 || !(stan.gotowe[2] > 0)) throw new Error('Supernova: brak zrzutu z klawiatury');
  await zrzut('00-kokpit');
  while ((await json(`${B}.stats()`)).obraz.wybuchy === w0) {
    if (Date.now() > limit) throw new Error('Supernova: brak wybuchu');
    await klatki(1);
  }
  const poczatek = await czas(), kadry = [];
  const hud = await json("document.body.classList.contains('bez-hud')");
  await json("document.body.classList.add('bez-hud')");
  try {
    for (const [t, nazwa] of [[0.35, '01-implozja'], [0.83, '02-zaplon'], [1.19, '03-wyrzut'],
      [1.78, '04-supernova'], [2.55, '06-fala'], [3.8, '07-powrot'], [5.15, '08-mglawica'], [8, '09-wraki']]) {
      await doChwili(poczatek + t);
      await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3);
      const st = await json(`${HAK}.wnetrznosci.stan()`);
      const zniszczone = st.filter(o => grupa.includes(o.id) && o.zniszczony).length;
      kadry.push({ nazwa, wiek: (await czas()) - poczatek, zniszczone, ...(await json(`${B}.stats()`)).obraz });
      await zrzut(nazwa);
      if (nazwa === '04-supernova') {
        await kamera(8150, 67, -33); await zrzut('05-z-boku');
        await kamera(10100, 13, 30); await zrzut('05-z-gory'); await kamera();
      }
      await json(`${HAK}.ustaw({ pauza: false })`);
    }
  } finally {
    if (!hud) await json("document.body.classList.remove('bez-hud')");
    await json(`${HAK}.ustaw({ pauza: false })`);
  }
  const koniec = await json(`${HAK}.wnetrznosci.stan()`);
  const kontrola = koniec.filter(o => o.id === poza || o.id === gracz.id);
  const trafione = kadry.at(-1).zniszczone;
  if (kadry[0].zniszczone || trafione !== grupa.length || kontrola.length !== 2 || kontrola.some(o => o.rdzen < 1 || o.zniszczony)) kod = 1;
  console.log(`Supernova: ${trafione}/${grupa.length} zniszczonych, gracz i okręt kontrolny: ${kontrola.map(o => o.rdzen)}`);
  return { stan, kadry, kontrola };
}

async function scenaBomb() {
  const B = `${HAK}.bomby`, wynik = { przebiegi: [] };
  for (const [rodzaj, nr, klaw, kadry] of [['atom', 0, 'Digit5', [0.05, 0.35, 1.2, 3.0, 8.0]], ['plazma', 1, 'Digit6', [0.08, 0.3, 0.7, 1.15, 3.0]]].filter((p) => !args.bomby || String(args.bomby).split(',').includes(p[0]))) {
    await json(`${HAK}.reset()`); await czekaj(800);
    await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`); await json(`${HAK}.walka.ustawAuto?.(2, false) ?? null`);
    const w0 = (await json(`${B}.stats()`)).obraz.wybuchy;
    const ok0 = await json(`${HAK}.walka.okrety()`);
    const bel = ok0.find((o) => o.model === 'bellator'), at = ok0.find((o) => o.gracz);
    // kamera wolna nad środkiem między Atlasem a Bellatorem, pochylona 40°
    const pz = [(bel.pozycja[0] - at.pozycja[0]) * 0.6, (bel.pozycja[1] - at.pozycja[1]) * 0.6, 0];
    await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 0.7, przes: [${pz}], zoom: 0.16 })`); await czekaj(500);
    // kursor nad Bellatorem (rzut środka) i prawdziwy klawisz
    const px = await json(`${B}.rzut(${bel.pozycja})`);
    let poszla = false;
    if (px && px.przed) {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: px.x, y: px.y });
      await czekaj(100);
      const kv = { Digit5: 53, Digit6: 54 }[klaw];
      await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: klaw.slice(-1), code: klaw, windowsVirtualKeyCode: kv });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: klaw.slice(-1), code: klaw, windowsVirtualKeyCode: kv });
      poszla = true;
    } else await json(`${B}.zrzuc('${rodzaj}', { okret: ${bel.id}, lokalny: [0, 0, 30] })`);
    const r = { rodzaj, klawisz: poszla, cel: null, kadry: [] };
    // lot: zrzut po ~0,6 s; czekanie na wybuch (licznik obrazu)
    await czekaj(600); await zrzut(`60-bomba-${rodzaj}-lot`);
    r.cel = (await json(`${B}.stats()`)).ostatniCel;
    const t0 = Date.now(); let st = null;
    while (Date.now() - t0 < 12000) { await klatki(2); st = await json(`${B}.stats()`); if (st.obraz.wybuchy > w0) break; }
    // Chwile kadrów liczone CZASEM FIZYKI od wykrycia wybuchu (wybuch był ≤ 2 klatki wcześniej), każdy kadr w PAUZIE:
    // zrzut trwa ~0,2–1 s, a bez pauzy zjadał czas gry — kadry po nim wypadały później, niż podano (fala plazmy żyje
    // do ~1,3 s, przy obciążonym komputerze A/B fali trafiał już po niej: „fal 0”).
    const czasGry = () => json(`${HAK}.stats().fizyka.czas`);
    const tg0 = await czasGry();
    if (!st || st.obraz.wybuchy <= w0) { console.log(`bomby ${rodzaj}: brak wybuchu`); kod = 1; }
    // FALA KULISTA (A/B w pauzie — ta sama zamrożona chwila wybuchu): z falą / bez (przełącznik „Fala uderzeniowa bomb”),
    // atom także „kulista + szybka”; potem to samo z boku (wolna kamera 80° od pionu — kąty haka w stopniach) — kula, nie
    // płaski pierścień
    const kFali = rodzaj === 'atom' ? 0.9 : 0.45;
    for (const k of [...kadry, kFali].sort((a, b) => a - b)) {
      while ((await czasGry()) - tg0 < k) await klatki(1);
      await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3);
      const wiek = +((await czasGry()) - tg0).toFixed(3);
      if (k !== kFali) {
        const tz = Date.now();
        await zrzut(`61-bomba-${rodzaj}-${String(k).replace('.', '_')}s`);
        r.kadry.push({ t: k, wiek, zrzutS: (Date.now() - tz) / 1000, ...(await json(`${B}.stats()`)).obraz });
        await json(`${HAK}.ustaw({ pauza: false })`);
        continue;
      }
      const pref = `62-fala-${rodzaj}`, ab = { t: k, wiek };
      const ujecie = async (tryb, nazwa) => {
        await json(`${HAK}.bomby.fala('${tryb}')`); await klatki(4); await czekaj(150); await klatki(2);
        await zrzut(`${pref}-${nazwa}`);
        return (await json(`${B}.stats()`)).obraz;
      };
      ab.kula = await ujecie('kula', 'kula');
      ab.brak = await ujecie('brak', 'brak');
      ab.roznica = roznicaZrzutow(`${pref}-kula`, `${pref}-brak`);
      if (rodzaj === 'atom') { ab.podwojna = await ujecie('podwojna', 'podwojna'); ab.roznicaPodwojna = roznicaZrzutow(`${pref}-podwojna`, `${pref}-kula`); }
      await json(`${HAK}.kamera({ tryb: 'wolna', az: 60, kat: 80, przes: [${pz}], zoom: 0.16 })`); await klatki(6); await czekaj(300);
      ab.bokKula = await ujecie('kula', 'bok-kula');
      ab.bokBrak = await ujecie('brak', 'bok-brak');
      ab.roznicaBok = roznicaZrzutow(`${pref}-bok-kula`, `${pref}-bok-brak`);
      await json(`${HAK}.bomby.fala('kula')`);
      await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 0.7, przes: [${pz}], zoom: 0.16 })`); await klatki(4);
      await json(`${HAK}.ustaw({ pauza: false })`);
      r.abFali = ab;
      console.log(`bomby ${rodzaj}: fala (${wiek} s po wybuchu) — fal ${ab.kula.fale}, ${ab.kula.faleMaxPx?.toFixed?.(1)} px; różnica z falą / bez ${JSON.stringify(ab.roznica)}, z boku ${JSON.stringify(ab.roznicaBok)}`);
      if (!(ab.kula.fale > 0) || !(ab.roznica.pct8 > 0.2) || !(ab.roznicaBok.pct8 > 0.2)) { console.log(`bomby ${rodzaj}: fali nie widać`); kod = 1; }
      if (ab.brak.fale !== 0) { console.log(`bomby ${rodzaj}: fala mimo „wyłączona”`); kod = 1; }
    }
    console.log(`bomby ${rodzaj}: kadry (chwila / czas gry przy pauzie / zrzut [s]) ${r.kadry.map((q) => `${q.t}/${q.wiek}/${q.zrzutS.toFixed(2)}`).join(', ')}`);
    await czekaj(1500);
    const ok1 = await json(`${HAK}.walka.okrety()`);
    r.okrety = ok1.map((o) => ({ id: o.id, model: o.model, gracz: !!o.gracz, dzialajacy: o.dzialajacy, zniszczony: o.zniszczony, belki: o.belkiZerwane, plyty: o.plytyOderwane }));
    r.stan = await json(`${B}.stan()`);
    const b1 = ok1.find((o) => o.id === bel.id), a1 = ok1.find((o) => o.gracz);
    if (!b1 || b1.dzialajacy) { console.log(`bomby ${rodzaj}: Bellator dalej działa`); kod = 1; }
    if (a1 && ((a1.belkiZerwane || 0) > 0 || (a1.plytyOderwane || 0) > 0)) { console.log(`bomby ${rodzaj}: Atlas (zrzucający) uszkodzony`); kod = 1; }
    wynik.przebiegi.push(r);
    console.log(`bomby ${rodzaj}: klawisz ${poszla}, cel ${JSON.stringify(r.cel)}, okręty ${JSON.stringify(r.okrety)}`);
  }
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.3 })`);
  const s = await json(`${HAK}.stats()`);
  wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
  if (s.pipelineSync > 0) { console.log(`bomby: pipeline'y w klatce ${s.pipelineSync}`); kod = 1; }
  return wynik;
}

/**
 * MYŚLIWCE (reguła `mysliwce`, § „Nowa gra”): wrogi Bellator z AI 7 km przed dziobem (działa Atlasa w RĘCE — ogień robią
 * maszyny), prawdziwy klawisz Z: START → ESKORTA → (namiar na Bellatora) Z: ATAK → J: wroga eskadra (KOCIOŁ) → Z: POWRÓT
 * i lądowanie. Zrzuty z kamery zablokowanej i wolnej (z bliska), liczby z haka `__gra.mysliwce` (stan, lista) i walki
 * (Bellator: płyty, belki, tarcza). Lot czytelny: zawrotki (zmiana kursu > 150° w < 1,3 s) na maszynę na minutę z listy.
 * Kod 1: brak startu, ataku bez trafień w Bellatora, brak lądowań, pipeline w klatce.
 */
async function scenaMysliwcow() {
  const M = `${HAK}.mysliwce`, wynik = {};
  const kl = async (code, kc) => {
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: code.slice(-1).toLowerCase(), code, windowsVirtualKeyCode: kc });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: code.slice(-1).toLowerCase(), code, windowsVirtualKeyCode: kc });
  };
  await json(`${HAK}.reset()`); await czekaj(800);
  await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`); await json(`${HAK}.walka.ustawAuto?.(2, false) ?? null`);
  if (args.sklad) await json(`${M}.ustaw({ sklad: '${args.sklad}' })`);
  // atak na samego Bellatora (bez jego maszyn — doktryna myśliwców woli maszyny wroga); wrogie nosiciele — w kotle
  await json(`${M}.ustaw({ wrog: false })`);
  const idB = await json(`${HAK}.ai.dodaj('bellator', { odl: 7000, bok: 0, ai: true })`);
  await czekaj(600);
  const okrety = async () => (await json(`${HAK}.walka.okrety()`));
  const at = (await okrety()).find((o) => o.gracz);
  const stanB = async () => { const o = (await okrety()).find((q) => q.id === idB); const t = await json(`${HAK}.tarcze?.stan?.() ?? null`); return { ...o, tarcza: t }; };
  const przes = async (k) => { const b = (await okrety()).find((q) => q.id === idB), a = (await okrety()).find((q) => q.gracz); return [(b.pozycja[0] - a.pozycja[0]) * k, (b.pozycja[1] - a.pozycja[1]) * k, 0]; };
  // tor maszyn: próbki listy co ~100 ms (zawrotki — kurs prędkości)
  const tory = new Map(), probki = async (ms) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const L = await json(`${M}.lista()`), t = Date.now() / 1000;
      for (const f of L) { let tr = tory.get(f.id); if (!tr) tory.set(f.id, tr = []); tr.push([t, Math.atan2(f.vy, f.vx), f.z, f.stan, f.flagi & 1]); }
      await czekaj(100);
    }
  };
  // ujęcia: zablokowana (zoom podany — poprzednie zbliżenie nie przechodzi na kadr) i wolna; `srodek` — przesunięcie celu kamery
  // od Atlasa (kocioł: środek maszyn), domyślnie Atlas
  const ujecia = async (nazwa, kWolna = 0.5, srodek = null, zoomZ = 0.12) => {
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [${srodek || [0, 0, 0]}], zoom: ${zoomZ} })`); await klatki(4); await czekaj(200);
    await zrzut(`${nazwa}-zablokowana`);
    await json(`${HAK}.kamera({ tryb: 'wolna', az: 30, kat: 62, przes: [${srodek || await przes(kWolna)}], zoom: ${srodek ? 0.3 : 0.9} })`); await klatki(6); await czekaj(250);
    await zrzut(`${nazwa}-wolna`);
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`); await klatki(2);
  };
  wynik.b0 = await stanB(); wynik.tarcz0 = (await json(`${M}.stan()`))?.trafieniaTarcz ?? 0;
  // START (Z)
  await kl('KeyZ', 90); await czekaj(1200);
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 200, kat: 55, przes: [0, 0, 0], zoom: 0.45 })`); await klatki(4); await czekaj(200);
  await zrzut('70-start-wolna');
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`); await klatki(4); await czekaj(200);
  await zrzut('70-start-zablokowana');
  wynik.start = await json(`${M}.stan()`);
  console.log(`myśliwce: start — ${JSON.stringify({ n: wynik.start?.n, wLocie: wynik.start?.wLocie, kolejka: wynik.start?.wKolejce, rozkaz: wynik.start?.rozkaz })}`);
  await probki(5000);
  await ujecia('71-eskorta', 0.02);
  // zbliżenie: pauza, wolna kamera z bliska przy maszynie gracza (sylwetka modelu, płomień, kreska wysokości)
  {
    const L = await json(`${M}.lista()`), a = (await okrety()).find((o) => o.gracz), f = L.find((q) => q.flagi & 1);
    if (f) {
      await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3);
      await json(`${HAK}.kamera({ tryb: 'wolna', az: 140, kat: 70, przes: [${f.x - a.pozycja[0]}, ${f.y - a.pozycja[1]}, ${f.z - a.pozycja[2]}], zoom: 7 })`); await klatki(6); await czekaj(300);
      await zrzut('71-eskorta-zblizenie');
      await json(`${HAK}.kamera({ tryb: 'wolna', az: 140, kat: 70, przes: [${f.x - a.pozycja[0]}, ${f.y - a.pozycja[1]}, ${f.z - a.pozycja[2]}], zoom: 2 })`); await klatki(6); await czekaj(300);
      await zrzut('71-eskorta-zblizenie2');
      await json(`${HAK}.ustaw({ pauza: false })`); await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`); await klatki(2);
    }
  }
  wynik.eskorta = await json(`${M}.stan()`);
  // ATAK: namiar (cel wskazany) na Bellatora, Z
  await json(`${HAK}.walka.wskaz(${idB})`);
  await kl('KeyZ', 90); await czekaj(300);
  wynik.atakRozkaz = (await json(`${M}.stan()`)).rozkaz;
  await probki(9000);
  await ujecia('72-atak', 0.95);
  // zbliżenie na bombowiec gracza (rodzaj 3) w nalocie — pauza, wolna kamera przy nim (bomby w locie, wybuchy na kadłubie);
  // bombowce lecą 7 km i wchodzą w nalot — czekanie na pierwsze bomby (najwyżej 20 s), nie stała chwila
  {
    { const t0 = Date.now(); while (Date.now() - t0 < 20000) { if (((await json(`${M}.stan()`))?.licz?.bomby ?? 0) > 0) break; await czekaj(400); } }
    const L = await json(`${M}.lista()`), a = (await okrety()).find((o) => o.gracz);
    const bw = L.find((q) => (q.flagi & 1) && q.rodzaj === 3 && q.stan === 4) || L.find((q) => (q.flagi & 1) && q.rodzaj === 3);
    if (bw) {
      await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3);
      await json(`${HAK}.kamera({ tryb: 'wolna', az: 160, kat: 65, przes: [${bw.x - a.pozycja[0]}, ${bw.y - a.pozycja[1]}, ${bw.z - a.pozycja[2]}], zoom: 1.6 })`); await klatki(6); await czekaj(300);
      await zrzut('72-atak-bombowiec');
      await json(`${HAK}.ustaw({ pauza: false })`); await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`); await klatki(2);
    }
    wynik.bomby = (await json(`${M}.stan()`))?.licz?.bomby ?? 0;
    console.log(`myśliwce: bombowiec do zbliżenia ${bw ? 'jest' : 'brak'}, bomby zrzucone ${wynik.bomby}`);
  }
  wynik.atak = await json(`${M}.stan()`); wynik.b1 = await stanB();
  {
    // diagnoza ataku: stany mózgu maszyn gracza (kody `STAN_MASZYNY`) i odległość do Bellatora
    const L = await json(`${M}.lista()`), b = (await okrety()).find((q) => q.id === idB), hist = {};
    const d = []; for (const f of L) if (f.flagi & 1) { hist[f.stan] = (hist[f.stan] || 0) + 1; d.push(Math.round(Math.hypot(f.x - b.pozycja[0], f.y - b.pozycja[1]))); }
    d.sort((x, y) => x - y);
    wynik.atakStany = hist; wynik.atakOdlMed = d[d.length >> 1] ?? null;
    console.log(`myśliwce: atak — stany maszyn gracza ${JSON.stringify(hist)}, mediana odległości do Bellatora ${wynik.atakOdlMed} j.`);
  }
  console.log(`myśliwce: atak — rozkaz ${wynik.atakRozkaz}, Bellator płyty ${wynik.b0.plytyOderwane} → ${wynik.b1.plytyOderwane}, belki ${wynik.b0.belkiZerwane} → ${wynik.b1.belkiZerwane}, strzały maszyn ${wynik.atak?.licz?.strzaly}, trafienia W maszyny ${wynik.atak?.licz?.trafienia} (w ataku na Bellatora bez wrogich maszyn — 0)`);
  wynik.tarcz1 = wynik.atak?.trafieniaTarcz ?? 0;
  console.log(`myśliwce: atak — trafienia w pola ${wynik.tarcz0} → ${wynik.tarcz1}`);
  if (!(wynik.b1.plytyOderwane > wynik.b0.plytyOderwane || wynik.b1.belkiZerwane > wynik.b0.belkiZerwane || wynik.tarcz1 > wynik.tarcz0)) { console.log('myśliwce: Bellator bez trafień po ataku'); kod = 1; }
  // KOCIOŁ: wroga eskadra (J) przed dziobem i maszyny wrogiego nosiciela
  await json(`${M}.ustaw({ wrog: true })`);
  await kl('KeyJ', 74); await czekaj(400);
  await probki(7000);
  {
    // kadr kotła: środek maszyn (przesunięcie celu kamery od Atlasa), zoom na cały kocioł
    const L = await json(`${M}.lista()`), a = (await okrety()).find((o) => o.gracz);
    let sx = 0, sy = 0, sz = 0; for (const f of L) { sx += f.x; sy += f.y; sz += f.z; }
    const n = Math.max(1, L.length), srodek = L.length ? [sx / n - a.pozycja[0], sy / n - a.pozycja[1], sz / n - a.pozycja[2]].map((v) => Math.round(v)) : null;
    await ujecia('73-kociol', 0.5, srodek, 0.06);
  }
  wynik.kociol = await json(`${M}.stan()`);
  // T / Tab W KOTLE (prawdziwe klawisze): namiar bierze OKRĘT, nigdy maszynę (maszyny — radar i kwadraty IFF)
  {
    const nm = async () => (await json(`${HAK}.interfejs.stan()`))?.namiar?.cel ?? null;
    const tab = async () => { for (const type of ['rawKeyDown', 'keyUp']) await cdp.send('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }); };
    const N = [];
    for (let i = 0; i < 2; i++) { await kl('KeyT', 84); await czekaj(200); N.push(await nm()); }
    for (let i = 0; i < 4; i++) { await tab(); await czekaj(200); N.push(await nm()); }
    wynik.namiaryWKotle = N;
    console.log(`myśliwce: namiar T / Tab w kotle — ${JSON.stringify(N)}`);
    if (N.some((k) => k === 'mysliwiec')) { console.log('myśliwce: namiar złapał maszynę'); kod = 1; }
    if (!N.some((k) => k && k !== 'mysliwiec')) { console.log('myśliwce: T / Tab w kotle bez okrętu'); kod = 1; }
  }
  // POWRÓT (Z) i lądowanie
  await kl('KeyZ', 90); await czekaj(300);
  wynik.powrotRozkaz = (await json(`${M}.stan()`)).rozkaz;
  await probki(6000);
  await ujecia('74-powrot', 0.02);
  const t0 = Date.now(); let st = null;
  while (Date.now() - t0 < 25000) { st = await json(`${M}.stan()`); if (st && st.rozkaz === 'W HANGARACH') break; await czekaj(500); }
  wynik.powrot = st;
  console.log(`myśliwce: powrót — rozkaz ${st?.rozkaz}, lądowania ${st?.licz?.ladowania}, śmierci ${st?.licz?.smierci} (straty gracza: obrona punktowa ${st?.licz?.stratyPd}, maszyny wroga ${st?.licz?.stratyMaszyny}, inne ${st?.licz?.stratyInne}), w locie ${st?.wLocie}`);
  if (!(st?.licz?.ladowania > 0)) { console.log('myśliwce: brak lądowań'); kod = 1; }
  if (!(wynik.start?.n > 0 || wynik.start?.wKolejce > 0)) { console.log('myśliwce: brak startu'); kod = 1; }
  // zawrotki: zmiana kursu prędkości > 150° w oknie < 1,3 s (dawny „szał”: co ~1,3 s)
  let zaw = 0, minuty = 0;
  for (const tr of tory.values()) {
    if (tr.length < 5) continue;
    minuty += (tr[tr.length - 1][0] - tr[0][0]) / 60;
    let j = 0;
    for (let i = 1; i < tr.length; i++) {
      while (tr[i][0] - tr[j][0] > 1.3) j++;
      let d = Math.abs(tr[i][1] - tr[j][1]); if (d > Math.PI) d = 2 * Math.PI - d;
      if (d > 150 * Math.PI / 180) { zaw++; j = i; }
    }
  }
  wynik.zawrotkiNaMinute = minuty > 0 ? +(zaw / minuty).toFixed(2) : null;
  wynik.maszynMinut = +minuty.toFixed(1);
  console.log(`myśliwce: zawrotki ${wynik.zawrotkiNaMinute} / maszynę / min (${wynik.maszynMinut} maszynominut)`);
  const s = await json(`${HAK}.stats()`);
  wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
  if (s.pipelineSync > 0) { console.log(`myśliwce: pipeline'y w klatce ${s.pipelineSync}`); kod = 1; }
  return wynik;
}

/**
 * MASZYNY MARSA (reguła `mysliwce-gra`, „Maszyny Marsa”): okręt Marsa z AI (piraci) 9 km przed dziobem wypuszcza maszyny
 * (F2 „Wróg wypuszcza myśliwce”), gracz Z (z `--query okretGracza=supercapital-mars` — maszyny Marsa gracza), eskadra
 * bombowców Marsa obok (narzędzie `wrogaEskadra({ mars })`). Zbliżenia w pauzie: myśliwiec i bombowiec Marsa przy trzech
 * zbliżeniach (auto) i przy wymuszonym LOD 0 / 1 / 2 (F2 `lodFloty`), kadr ogólny; liczby: maszyny z flagą MARS, partie
 * (`f3d.byKind`, `f3d.lod`). Kod 1: brak maszyn Marsa, auto nie zmienia poziomu, pipeline w klatce.
 */
async function scenaMysliwcowMarsa() {
  const M = `${HAK}.mysliwce`, P = `${HAK}.przelaczniki`, wynik = {};
  const kl = async (code, kc) => {
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: code.slice(-1).toLowerCase(), code, windowsVirtualKeyCode: kc });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: code.slice(-1).toLowerCase(), code, windowsVirtualKeyCode: kc });
  };
  await json(`${HAK}.reset()`); await czekaj(800);
  await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`); await json(`${HAK}.walka.ustawAuto?.(2, false) ?? null`);
  await json(`${M}.ustaw({ wrog: true })`);
  const a0 = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz);
  wynik.gracz = a0?.model ?? null;
  wynik.idMars = await json(`${HAK}.ai.dodaj('supercapital-mars', { odl: 9000, bok: 0, ai: true })`);
  await czekaj(600);
  const [x0, y0, z0] = a0.pozycja;
  await json(`${M}.wrogaEskadra({ x: ${x0 + 1500}, y: ${y0 + 1500}, z: ${z0 + 400}, rola: 'bomber', ile: 6, strona: 'tn', mars: true })`);
  await kl('KeyZ', 90);
  const t0 = Date.now();
  let L = [];
  while (Date.now() - t0 < 15000) {
    L = await json(`${M}.lista()`);
    if (L.some((f) => (f.flagi & 16) && !(f.flagi & 1) && f.strona === 3) && L.filter((f) => f.flagi & 1).length > 20) break;
    await czekaj(500);
  }
  await czekaj(2500);
  L = await json(`${M}.lista()`);
  const ile = (w) => L.filter(w).length;
  wynik.maszyny = { wszystkie: L.length, mars: ile((f) => f.flagi & 16), marsGracza: ile((f) => (f.flagi & 16) && (f.flagi & 1)),
    marsWroga: ile((f) => (f.flagi & 16) && f.strona === 3), graczaBezMars: ile((f) => (f.flagi & 1) && !(f.flagi & 16)) };
  console.log(`maszyny Marsa: ${JSON.stringify(wynik.maszyny)} (gracz: ${wynik.gracz})`);
  if (!wynik.maszyny.marsWroga) { console.log('maszyny Marsa: okręt Marsa z AI nie wypuścił maszyn'); kod = 1; }
  if (wynik.gracz === 'supercapital-mars' && wynik.maszyny.graczaBezMars) { console.log('maszyny Marsa: gracz na Marsie wypuścił maszyny TN'); kod = 1; }
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 4000, 0], zoom: 0.08 })`); await klatki(6); await czekaj(300);
  await zrzut('76-mars-kadr-zablokowana');
  await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3);
  L = await json(`${M}.lista()`);
  const a = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz);
  const stanObrazu = async () => (await json(`${M}.stan()`))?.obraz?.f3d ?? null;
  wynik.lod = {};
  for (const [nazwa, rodzaje] of [['mysliwiec', [0, 1, 2]], ['bombowiec', [3, 4, 5]]]) {
    const f = L.find((q) => (q.flagi & 16) && rodzaje.includes(q.rodzaj));
    if (!f) { console.log(`maszyny Marsa: brak ${nazwa} do zbliżenia`); continue; }
    const przes = [f.x - a.pozycja[0], f.y - a.pozycja[1], f.z - a.pozycja[2]].map((v) => +v.toFixed(1));
    const auto = [];
    for (const zoom of [8, 1.6, 0.35, 0.12]) {
      await json(`${HAK}.kamera({ tryb: 'wolna', az: 140, kat: 62, przes: [${przes}], zoom: ${zoom} })`); await klatki(8); await czekaj(300);
      await zrzut(`77-mars-${nazwa}-auto-z${zoom}`);
      const o = await stanObrazu();
      auto.push({ zoom, lod: o?.lod, byKind: o?.byKind });
    }
    const wym = [];
    for (const l of [0, 1, 2]) {
      await json(`${P}.ustaw('lodFloty', ${l})`);
      for (const zoom of [8, 1.6]) {
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 140, kat: 62, przes: [${przes}], zoom: ${zoom} })`); await klatki(8); await czekaj(300);
        await zrzut(`78-mars-${nazwa}-lod${l}-z${zoom}`);
      }
      wym.push({ lod: l, f3d: (await stanObrazu())?.lod });
    }
    await json(`${P}.ustaw('lodFloty', -1)`); await klatki(4);
    wynik.lod[nazwa] = { auto, wymuszone: wym };
    console.log(`maszyny Marsa: ${nazwa} — auto ${JSON.stringify(auto.map((q) => [q.zoom, q.lod]))}, wymuszone ${JSON.stringify(wym.map((q) => q.f3d))}`);
    // auto: z bliska LOD 0 przeważa, z daleka LOD 2 — inaczej przełączanie nie działa
    const p0 = auto[0].lod, p3 = auto[auto.length - 1].lod;
    if (!(p0 && p3 && p0[0] > 0 && p3[2] > p3[0])) { console.log(`maszyny Marsa: auto LOD bez zmiany poziomu (${JSON.stringify([p0, p3])})`); kod = 1; }
  }
  await json(`${HAK}.ustaw({ pauza: false })`); await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`); await klatki(2);
  const s = await json(`${HAK}.stats()`);
  wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
  if (s.pipelineSync > 0) { console.log(`maszyny Marsa: pipeline'y w klatce ${s.pipelineSync}`); kod = 1; }
  return wynik;
}

/**
 * POMIAR ROZDZIELAJĄCY (myśliwce, runda 4 przeglądu): skąd płaskie +1,56 ms GPU kotła w 5120 × 1440 — obraz maszyn czy CIWS
 * Atlasa (kocioł 2,5 km od Atlasa jest w zasięgu jego obrony punktowej). Ta sama bitwa (`--eskadry`, domyślnie 12) w wariantach,
 * każdy od resetu i po kolei: odniesienie, PD wyłączona, wygląd CIWS „białe iskry” / „strumień”, tarcze wyłączone, partie maszyn
 * schowane, kreski schowane, pełne efekty maszyn (bez tanich), kocioł dalej niż zasięg PD (`--kociolDaleko`, domyślnie 5000 j.).
 * Próbki co 250 ms przez `--pomiarS` s (domyślnie 8): `gpuFrameMs`, `gpuComputeMs`, CPU klatki, krok fizyki, strzały i trafienia PD.
 */
async function scenaMysliwceRozdziel() {
  const M = `${HAK}.mysliwce`, P = `${HAK}.przelaczniki`, wynik = { warianty: [] }, czasS = Number(args.pomiarS) || 8;
  const N = Number(args.eskadry) || 12, daleko = Number(args.kociolDaleko) || 5000;
  const sr = (Q, k) => +(Q.reduce((a, p) => a + p[k], 0) / Math.max(1, Q.length)).toFixed(3);
  const WAR = [
    ['odniesienie', null, null, 2500],
    ['pdWyl', `${P}.ustaw('obronaPunktowa', 'wyl')`, `${P}.ustaw('obronaPunktowa', 'wszyscy')`, 2500],
    ['ciwsIskry', `${P}.ustaw('wygladCiws', 'iskry')`, `${P}.ustaw('wygladCiws', 'zloty')`, 2500],
    ['ciwsStrumien', `${P}.ustaw('wygladCiws', 'strumien')`, `${P}.ustaw('wygladCiws', 'zloty')`, 2500],
    ['tarczeWyl', `${P}.ustaw('tarcze', 'wyl')`, `${P}.ustaw('tarcze', 'wl')`, 2500],
    ['bezPartii', `${M}.ukryj({ partie: true })`, `${M}.ukryj({ partie: false })`, 2500],
    ['bezKresek', `${M}.ukryj({ kreski: true })`, `${M}.ukryj({ kreski: false })`, 2500],
    ['pelneEfekty', `${M}.ustaw({ tanieEfekty: false })`, `${M}.ustaw({ tanieEfekty: true })`, 2500],
    ['kociolDaleko', null, null, daleko],
    ['odniesienie2', null, null, 2500]
  ].filter((w) => !args.warianty || String(args.warianty).split(',').includes(w[0]));
  // `--kolejnosc a,b,a,c…` — przeplot z powtórzeniami (odniesienie między wariantami: dryf GPU w czasie przebiegu)
  if (args.kolejnosc) { const po = new Map(WAR.map((w) => [w[0], w])); WAR.length = 0; for (const n of String(args.kolejnosc).split(',')) if (po.has(n)) WAR.push(po.get(n)); }
  const gpuCompute = () => json(`(async () => (await import('/src/3d/core3d.js')).Core3D.gpuComputeMs ?? null)()`);
  for (const [nazwa, wl, wyl, odl] of WAR) {
    await json(`${HAK}.reset()`); await czekaj(800);
    await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`); await json(`${HAK}.walka.ustawAuto?.(2, false) ?? null`);
    await json(`${M}.ustaw({ wrog: false })`);
    if (wl) await json(wl);
    const a = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz);
    const [x0, y0, z0] = a.pozycja;
    for (let k = 0; k < N; k++) {
      const strona = k % 2 ? 'piraci' : 'tn', bok = (Math.floor(k / 2) - (N / 4 - 0.5)) * 600;
      await json(`${M}.wrogaEskadra({ x: ${x0 + bok}, y: ${y0 + odl + (k % 2 ? 1250 : -1250)}, z: ${z0 + 300}, rola: 'multirole', ile: 9, strona: '${strona}' })`);
    }
    // kamera na kotle (ten sam kadr we wszystkich wariantach — przesunięcie celu kamery do środka kotła)
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, ${odl}, 0], zoom: 0.12 })`);
    await czekaj(3000);
    const Q = [], t0 = Date.now(), w0 = (await json(`${HAK}.walka.stats()`))?.fx || {}, l0 = (await json(`${M}.stan()`))?.licz || {};
    while (Date.now() - t0 < czasS * 1000) {
      await czekaj(250);
      const s = await json(`${HAK}.stats()`), m = await json(`${M}.stan()`);
      Q.push({ gpu: s.klatka.gpuMs, gpuC: Number(await gpuCompute()) || 0, cpu: s.klatka.cpuMs, krok: s.fizyka.krokMs, fps: s.klatka.fps, n: m?.n ?? 0 });
    }
    const sek = (Date.now() - t0) / 1000, w1 = (await json(`${HAK}.walka.stats()`))?.fx || {}, l1 = (await json(`${M}.stan()`))?.licz || {};
    const naS = (a0, a1, k) => +(((a1[k] || 0) - (a0[k] || 0)) / sek).toFixed(1);
    const r = { wariant: nazwa, odl, maszyn: sr(Q, 'n'), gpuMs: sr(Q, 'gpu'), gpuComputeMs: sr(Q, 'gpuC'), cpuMs: sr(Q, 'cpu'), krokMs: sr(Q, 'krok'), fps: sr(Q, 'fps'),
      strzalyNaS: naS(w0, w1, 'shots'), trafieniaNaS: naS(w0, w1, 'impacts'), taniNaS: naS(w0, w1, 'cheapMuzzles'),
      zestrzeloneMaszynyNaS: naS(l0, l1, 'zestrzelonePd'), probek: Q.length };
    wynik.warianty.push(r);
    console.log(`myśliwce rozdziel ${nazwa}: ${JSON.stringify(r)}`);
    if (nazwa === 'odniesienie') await zrzut('76-rozdziel-odniesienie');
    if (wyl) await json(wyl);
  }
  const s = await json(`${HAK}.stats()`);
  wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
  if (s.pipelineSync > 0) { console.log(`myśliwce rozdziel: pipeline'y w klatce ${s.pipelineSync}`); kod = 1; }
  return wynik;
}

/**
 * POMIAR MYŚLIWCÓW (zlecenie: krok fizyki i czas GPU przy 2, 6 i 12 eskadrach w bitwie): N eskadr po 9 maszyn — połowa TN,
 * połowa piratów, naprzeciw siebie 2,5 km przed Atlasem (kocioł); 3 s rozbiegu, potem `--pomiarS` s (domyślnie 8) próbek co
 * 250 ms: krok fizyki workera, część maszyn i walki w kroku, CPU i GPU klatki, kl/s. Wariant 0 — bez maszyn (odniesienie).
 */
async function scenaMysliwcePomiar() {
  const M = `${HAK}.mysliwce`, wynik = {}, czasS = Number(args.pomiarS) || 8;
  const sr = (P, k) => +(P.reduce((a, p) => a + p[k], 0) / Math.max(1, P.length)).toFixed(3);
  const mx = (P, k) => +Math.max(...P.map((p) => p[k])).toFixed(3);
  // `--efekty pelne,tanie` — A/B obrazu broni maszyn (`EFEKTY_MASZYN.tanio` w `walka/efekty.js`): każdy wariant od resetu,
  // ta sama bitwa; klucz wyniku „N” (domyślnie tylko tanie) albo „N-wariant”
  const WAR = String(args.efekty || 'tanie').split(',');
  for (const N of String(args.eskadry || '0,2,6,12').split(',').map(Number)) for (const war of WAR) {
    const klucz = WAR.length > 1 ? `${N}-${war}` : N;
    await json(`${HAK}.reset()`); await czekaj(800);
    await json(`${M}.ustaw({ tanieEfekty: ${war !== 'pelne'} })`);
    await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`); await json(`${HAK}.walka.ustawAuto?.(2, false) ?? null`);
    await json(`${M}.ustaw({ wrog: false })`);
    const a = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz);
    const [x0, y0, z0] = a.pozycja;
    for (let k = 0; k < N; k++) {
      const strona = k % 2 ? 'piraci' : 'tn', bok = (Math.floor(k / 2) - (N / 4 - 0.5)) * 600;
      // `--marka mars` — te same eskadry jako maszyny Marsa (porównanie kosztu obrazu z maszynami TN, przebiegi po kolei)
      await json(`${M}.wrogaEskadra({ x: ${x0 + bok}, y: ${y0 + 2500 + (k % 2 ? 1250 : -1250)}, z: ${z0 + 300}, rola: '${args.rola || 'multirole'}', ile: 9, strona: '${strona}', mars: ${args.marka === 'mars'} })`);
    }
    // `--zoomPomiar` — kadr bliżej (maszyny na wyższych poziomach LOD), domyślnie 0,12
    // `--lodPomiar 0|1|2` — wymuszony poziom maszyn (F2 `lodFloty`; najgorszy przypadek kosztu: wszystkie na pełnym modelu)
    await json(`${HAK}.przelaczniki.ustaw('lodFloty', ${args.lodPomiar != null ? Number(args.lodPomiar) : -1})`);
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 2500, 0], zoom: ${Number(args.zoomPomiar) || 0.12} })`);
    await czekaj(3000);
    const P = [], t0 = Date.now();
    const fx0 = (await json(`${HAK}.walka.stats()`))?.fx || {};
    while (Date.now() - t0 < czasS * 1000) {
      await czekaj(250);
      const s = await json(`${HAK}.stats()`), m = await json(`${M}.stan()`), it = await json(`${HAK}.interfejs?.stan?.()?.pomiar ?? null`);
      const lod = m?.obraz?.f3d?.lod || [0, 0, 0];
      P.push({ krok: s.fizyka.krokMs, mys: m?.krok?.mysliwceMs ?? 0, walka: m?.krok?.walkaMs ?? 0, gpu: s.klatka.gpuMs, cpu: s.klatka.cpuMs, fps: s.klatka.fps, n: m?.n ?? 0,
        rys: s.klatka.rysunki ?? 0, l0: lod[0], l1: lod[1], l2: lod[2],
        radar: it?.radarMs ?? 0, nakl: it?.nakladkaMs ?? 0, encje: it?.encjeMs ?? 0, obrazMys: m?.obraz?.ms ?? 0 });
    }
    const fx1 = (await json(`${HAK}.walka.stats()`))?.fx || {}, sek = (Date.now() - t0) / 1000;
    const naS = (k) => +(((fx1[k] || 0) - (fx0[k] || 0)) / sek).toFixed(1);
    wynik[klucz] = { efekty: war, maszyn: sr(P, 'n'), krokMs: sr(P, 'krok'), krokMaxMs: mx(P, 'krok'), mysliwceMs: sr(P, 'mys'), mysliwceMaxMs: mx(P, 'mys'), walkaMs: sr(P, 'walka'),
      gpuMs: sr(P, 'gpu'), cpuMs: sr(P, 'cpu'), fps: sr(P, 'fps'), probek: P.length, rysunki: sr(P, 'rys'), lod: [sr(P, 'l0'), sr(P, 'l1'), sr(P, 'l2')], marka: args.marka || 'tn',
      // WeaponFx na sekundę (liczniki fasady) i części CPU strony: interfejs (radar ~10 Hz, nakładka, encje), obraz maszyn
      fxNaS: { strzaly: naS('shots'), wyloty: naS('muzzles'), tanieWyloty: naS('cheapMuzzles'), trafienia: naS('impacts'), tanieTrafienia: naS('cheapImpacts') }, pociskiFx: fx1.bullets ?? null,
      cpuCzesci: { radarMs: sr(P, 'radar'), nakladkaMs: sr(P, 'nakl'), encjeMs: sr(P, 'encje'), obrazMaszynMs: sr(P, 'obrazMys') } };
    if (N === 12) await zrzut(`75-pomiar-12-eskadr-${war}`);
    // A/B obrazu przy największym N (`--ab 1`): ta sama bitwa — partie maszyn schowane, kreski schowane (różnica GPU = ich koszt)
    if (args.ab && war === WAR[WAR.length - 1] && N === Math.max(...String(args.eskadry || '0,2,6,12').split(',').map(Number))) {
      const ab = {};
      for (const [nazwa, o] of [['bezPartii', '{ partie: true }'], ['bezKresek', '{ kreski: true }'], ['oba', '{ partie: true, kreski: true }'], ['znowu', '{ partie: false, kreski: false }']]) {
        await json(`${M}.ukryj(${o})`); await czekaj(800);
        const Q = [], t1 = Date.now();
        while (Date.now() - t1 < 3000) { await czekaj(250); const s = await json(`${HAK}.stats()`); Q.push({ gpu: s.klatka.gpuMs, cpu: s.klatka.cpuMs }); }
        ab[nazwa] = { gpuMs: sr(Q, 'gpu'), cpuMs: sr(Q, 'cpu') };
      }
      wynik.ab = ab;
      console.log(`myśliwce pomiar A/B obrazu: ${JSON.stringify(ab)}`);
    }
    console.log(`myśliwce pomiar ${N} eskadr (${war}): ${JSON.stringify(wynik[klucz])}`);
  }
  await json(`${M}.ustaw({ tanieEfekty: true })`);
  const s = await json(`${HAK}.stats()`);
  wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
  if (s.pipelineSync > 0) { console.log(`myśliwce pomiar: pipeline'y w klatce ${s.pipelineSync}`); kod = 1; }
  return wynik;
}

/**
 * KRESKI WYSOKOŚCI OKRĘTÓW (2026-12-16, `src/gra/mysliwce/kreski.js`; użytkownik: „dodac kreski do statkow - czy rysowanie
 * kresek wplywa na wydajnosc?”): okręty wyżej (piraci), niżej (TN), frachtowiec neutralny nisko (w progu narastania) i kukły
 * resetu na płaszczyźnie — kadry w kamerze zablokowanej i wolnej z boku / z ukosa, zbliżenia (bez HUD). POMIAR na ZAMROŻONYM
 * obrazie: + `--eskadry` (domyślnie 12) eskadr maszyn nad płaszczyzną, pauza, potem `--kreskiPary` (domyślnie 12) par faz
 * po `--kreskiFazaMs` (500) ms: kreski widoczne / schowane (`__gra.mysliwce.ukryj({ kreski })`) na przemian (ABBA), w fazie —
 * mediana `Core3D.gpuFrameMs` z nowych próbek, CPU klatki (średnia krocząca strony na końcu fazy), CPU obrazu maszyn i kresek
 * (`obraz.ms`), odcinki, rysunki. Wynik: mediany obu stanów i różnica z kwartylami różnic par. Sprawdza, że w pauzie obraz się
 * przelicza (numer klatki, próbki GPU, różnica zrzutów z kreskami i bez). Kod 1 — brak kresek okrętów, okręt na płaszczyźnie
 * z kreską, pauza bez przeliczeń, pipeline w klatce.
 */
async function scenaKresek() {
  const Wk = `${HAK}.walka`, M = `${HAK}.mysliwce`, wynik = {};
  await json(`${HAK}.ustaw({ pauza: false })`);
  await json(`${HAK}.reset()`); await czekaj(800);
  await json(`${Wk}.ustawAuto?.(1, false) ?? null`); await json(`${Wk}.ustawAuto?.(2, false) ?? null`);
  await json(`${M}.ustaw({ wrog: false })`);
  const a = (await json(`${Wk}.okrety()`)).find((o) => o.gracz);
  const [x0, y0, z0] = a.pozycja;
  const id = {};
  id.wyzej = await json(`${Wk}.dodajOkret('bellator', { x: ${x0 - 1900}, y: ${y0 + 700}, z: ${z0 + 700}, kurs: 0.6, strona: 'piraci' })`);
  id.nizej = await json(`${Wk}.dodajOkret('bellator', { x: ${x0 + 1900}, y: ${y0 + 700}, z: ${z0 - 700}, kurs: 2.4, strona: 'tn' })`);
  id.neutralny = await json(`${Wk}.dodajOkret('frachtowiec', { x: ${x0}, y: ${y0 + 2300}, z: ${z0 + 260}, kurs: 3.14, strona: 'neutralny' })`);
  await czekaj(1500);
  await json(`${HAK}.ustaw({ pauza: true })`); await klatki(6);
  const ok = await json(`${Wk}.okrety()`);
  const st0 = await json(`${M}.stan()`);
  wynik.okrety = ok.map((o) => ({ id: o.id, model: o.model, gracz: !!o.gracz, dz: Math.round(o.pozycja[2] - z0) }));
  wynik.kreskiOkretow = { okretyZKreska: st0?.obraz?.okretyZKreska, odcinki: st0?.obraz?.odcinkiOkretow };
  console.log(`kreski: okręty ${JSON.stringify(wynik.okrety)}, z kreską ${wynik.kreskiOkretow.okretyZKreska} (${wynik.kreskiOkretow.odcinki} odcinków)`);
  // gracz i kukły resetu stoją na płaszczyźnie (bez kreski), trzy dodane — z kreską (frachtowiec 260 j. nad — w narastaniu albo pełna)
  if (wynik.kreskiOkretow.okretyZKreska !== 3) { console.log('kreski: oczekiwane 3 okręty z kreską'); kod = 1; }
  const przesDo = (k) => { const o = ok.find((q) => q.id === id[k]); return [o.pozycja[0] - x0, o.pozycja[1] - y0, o.pozycja[2] - z0].map((v) => Math.round(v)); };
  const kadr = async (nazwa, o) => { await json(`${HAK}.kamera(${JSON.stringify(o)})`); await klatki(8); await zrzut(nazwa); };
  await kadr('90-kreski-zablokowana', { tryb: 'zablokowana', przes: [0, 900, 0], zoom: 0.16 });
  await json("document.body.classList.add('bez-hud')");
  await kadr('90b-kreski-zablokowana-bez-hud', { tryb: 'zablokowana', przes: [0, 900, 0], zoom: 0.16 });
  await kadr('91-kreski-wolna-z-boku', { tryb: 'wolna', az: 0, kat: 84, przes: [0, 900, 0], zoom: 0.16 });
  await kadr('92-kreski-wolna-z-ukosa', { tryb: 'wolna', az: 35, kat: 62, przes: [0, 900, 0], zoom: 0.16 });
  await kadr('93-kreski-wyzej-zblizenie', { tryb: 'wolna', az: 20, kat: 70, przes: przesDo('wyzej').map((v, i) => i === 2 ? Math.round(v / 2) : v), zoom: 0.4 });
  await kadr('94-kreski-nizej-zblizenie', { tryb: 'wolna', az: -20, kat: 70, przes: przesDo('nizej').map((v, i) => i === 2 ? Math.round(v / 2) : v), zoom: 0.4 });
  await kadr('95-kreski-neutralny-zblizenie', { tryb: 'wolna', az: 10, kat: 72, przes: przesDo('neutralny'), zoom: 0.4 });
  // ta sama klatka bez kresek (pauza): obraz się przelicza, różnica = kreski
  await json(`${HAK}.kamera(${JSON.stringify({ tryb: 'zablokowana', przes: [0, 900, 0], zoom: 0.16 })})`); await klatki(8);
  await json(`${M}.ukryj({ kreski: true })`); await klatki(8); await zrzut('90c-bez-kresek-bez-hud');
  await json(`${M}.ukryj({ kreski: false })`); await klatki(8);
  wynik.roznicaZKreskamiIBez = roznicaZrzutow('90b-kreski-zablokowana-bez-hud', '90c-bez-kresek-bez-hud');
  console.log(`kreski: różnica kadru z kreskami i bez (pauza) ${JSON.stringify(wynik.roznicaZKreskamiIBez)}`);
  if (!(wynik.roznicaZKreskamiIBez.pct8 > 0)) { console.log('kreski: zrzut bez kresek = z kreskami'); kod = 1; }
  await json("document.body.classList.remove('bez-hud')");
  // POMIAR: maszyny nad płaszczyzną (bitwa), potem zamrożony obraz
  await json(`${HAK}.ustaw({ pauza: false })`);
  const N = args.eskadry != null ? Number(args.eskadry) : 12;
  for (let k = 0; k < N; k++) {
    const strona = k % 2 ? 'piraci' : 'tn', bok = (Math.floor(k / 2) - (N / 4 - 0.5)) * 600;
    await json(`${M}.wrogaEskadra({ x: ${x0 + bok}, y: ${y0 + 1500 + (k % 2 ? 1250 : -1250)}, z: ${z0 + 300 + (k % 3) * 250}, rola: 'multirole', ile: 9, strona: '${strona}' })`);
  }
  await czekaj(3000);
  await json(`${HAK}.ustaw({ pauza: true })`);
  await json(`${HAK}.kamera(${JSON.stringify({ tryb: 'zablokowana', przes: [0, 1200, 0], zoom: 0.1 })})`); await klatki(10);
  await zrzut('96-kreski-pomiar-kadr');
  const PARY = Number(args.kreskiPary) || 12, FAZA = Number(args.kreskiFazaMs) || 500;
  const pom = await json(`(async () => {
    const C = (await import('/src/3d/core3d.js')).Core3D, g = window.__gra, M = g.mysliwce;
    const raf = () => new Promise(requestAnimationFrame);
    const med = (A) => { if (!A.length) return null; const B = A.slice().sort((x, y) => x - y); return B[B.length >> 1]; };
    const faza = async (ukryj) => {
      M.ukryj({ kreski: ukryj });
      for (let i = 0; i < 10; i++) await raf();
      const gpu = [], obr = []; let s0 = C.gpuFrameSamples; const n0 = g.stats().klatka.numer, t0 = performance.now();
      while (performance.now() - t0 < ${FAZA}) {
        await raf();
        if (C.gpuFrameSamples !== s0) { s0 = C.gpuFrameSamples; gpu.push(C.gpuFrameMs); }
        obr.push(M.stan().obraz.ms);
      }
      const st = g.stats(), m = M.stan().obraz;
      return { gpu: med(gpu), nGpu: gpu.length, cpu: st.klatka.cpuMs, obrazMs: med(obr), klatki: st.klatka.numer - n0, rysunki: st.klatka.rysunki, odcinki: m.odcinki, odcinkiOkretow: m.odcinkiOkretow, maszyny: m.maszyny };
    };
    const P = [];
    for (let i = 0; i < ${PARY}; i++) {
      const kol = i % 2 ? [true, false] : [false, true];
      const r = {};
      for (const u of kol) r[u ? 'bez' : 'z'] = await faza(u);
      P.push(r);
    }
    M.ukryj({ kreski: false });
    return { pary: P, pauza: g.stats().klatka };
  })()`, 600000);
  const q = (A, p) => { const B = A.filter((v) => v != null).sort((x, y) => x - y); if (!B.length) return null; return +B[Math.min(B.length - 1, Math.floor(p * B.length))].toFixed(3); };
  const pole = (k, s) => pom.pary.map((r) => r[s][k]);
  const roznice = (k) => pom.pary.map((r) => r.z[k] - r.bez[k]);
  const opis = (k) => ({ z: q(pole(k, 'z'), 0.5), bez: q(pole(k, 'bez'), 0.5), roznicaMed: q(roznice(k), 0.5), roznicaQ1: q(roznice(k), 0.25), roznicaQ3: q(roznice(k), 0.75), roznicaMin: q(roznice(k), 0), roznicaMax: q(roznice(k), 0.999) });
  const r0 = pom.pary[0];
  wynik.pomiar = { rozm: [W, H], pary: pom.pary.length, fazaMs: FAZA, eskadry: N,
    gpuMs: opis('gpu'), cpuKlatkiMs: opis('cpu'), cpuObrazuMaszynIKresekMs: opis('obrazMs'),
    klatkiNaFaze: { z: q(pole('klatki', 'z'), 0.5), bez: q(pole('klatki', 'bez'), 0.5) }, probkiGpuNaFaze: { z: q(pole('nGpu', 'z'), 0.5), bez: q(pole('nGpu', 'bez'), 0.5) },
    odcinki: r0.z.odcinki, odcinkiOkretow: r0.z.odcinkiOkretow, maszyny: r0.z.maszyny, odcinkiBez: r0.bez.odcinki,
    rysunki: { z: r0.z.rysunki, bez: r0.bez.rysunki } };
  console.log(`kreski POMIAR ${W}×${H}: ${JSON.stringify(wynik.pomiar)}`);
  if (!(wynik.pomiar.klatkiNaFaze.z > 3) || !(wynik.pomiar.probkiGpuNaFaze.z > 0)) { console.log('kreski: w pauzie obraz się nie przelicza'); kod = 1; }
  await json(`${HAK}.ustaw({ pauza: false })`);
  // ZNISZCZONY i SKOK (świeży świat): Bellator 400 j. wyżej ma kreskę, po śmierci (rdzeń, bateria główna) — nie; drugi okręt
  // trzyma swoją, w hipercruisie gracza gaśnie, po przerwaniu wraca
  await json(`${HAK}.reset()`); await czekaj(800);
  const ile = async () => (await json(`${M}.stan()`))?.obraz?.okretyZKreska;
  const g2 = (await json(`${Wk}.okrety()`)).find((o) => o.gracz).pozycja;
  const ofiara = await json(`${Wk}.dodajOkret('bellator', { x: ${g2[0] + 1500}, y: ${g2[1]}, z: ${g2[2] + 400}, kurs: ${-Math.PI / 2}, dzialajacy: true })`);
  await json(`${Wk}.dodajOkret('bellator', { x: ${g2[0] - 1900}, y: ${g2[1] + 700}, z: ${g2[2] + 700}, kurs: 0.6, strona: 'piraci' })`);
  await czekaj(1200);
  const stany = wynik.stany = { zywe: await ile() };
  const R = await json(`${HAK}.wnetrznosci.rdzen(${ofiara})`);
  await json(`${Wk}.celuj({ okret: ${ofiara}, lokalny: [${R.lokalny}] })`);
  await json(`${Wk}.ustaw({ grupa: 2 })`); await json(`${Wk}.ogien(true)`);
  for (const t0 = Date.now(); Date.now() - t0 < 90000;) {
    await klatki(3);
    if ((await json(`${HAK}.wnetrznosci.stan()`)).find((q) => q.id === ofiara)?.zniszczony) { stany.smiercS = (Date.now() - t0) / 1000; break; }
  }
  await json(`${Wk}.ogien(false)`); await json(`${Wk}.celuj(null)`); await czekaj(600);
  stany.poSmierci = await ile();
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 300, 0], zoom: 0.16 })`); await klatki(6); await zrzut('97-kreski-po-smierci');
  await json(`${HAK}.naped.hiper()`); await czekaj(2500);
  stany.hiper = (await json(`${HAK}.naped.stan()`))?.hiper?.state; stany.wHiperze = await ile(); await zrzut('98-kreski-hipercruise');
  await json(`${HAK}.naped.przerwij()`);
  for (const t0 = Date.now(); Date.now() - t0 < 30000 && (await json(`${HAK}.naped.stan()`))?.tryb !== 'bojowy';) await czekaj(200);
  await czekaj(2500); stany.poHiperze = await ile();
  console.log(`kreski STANY: ${JSON.stringify(stany)}`);
  if (stany.zywe !== 2 || stany.poSmierci !== 1 || stany.wHiperze !== 0 || stany.poHiperze !== 1) { console.log('kreski: zła liczba kresek po śmierci albo w hipercruisie'); kod = 1; }
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`);
  const s = await json(`${HAK}.stats()`);
  wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
  if (s.pipelineSync > 0) { console.log(`kreski: pipeline'y w klatce ${s.pipelineSync}`); kod = 1; }
  await json(`${HAK}.reset()`);
  return wynik;
}

/**
 * OBRONA PUNKTOWA (CIWS, 2026-12-15): kukły resetu usunięte, trzy Bellatory (piraci, bez AI — stoją, nie strzelają z dział)
 * 9 tys. j. przed dziobem Atlasa; działa i bateria gracza w RĘCE (milczą).
 *   A — salwa trzech Bellatorów (12 rakiet każdy) w Atlasa: z PD i bez — ile rakiet doszło, zestrzelone, krok fizyki workera,
 *       czas GPU i CPU klatki (próbki co 250 ms przez cały lot salwy); zrzuty 70* (kamera zablokowana, z daleka);
 *   B — salwa Atlasa (19 wyrzutni × 3) w środkowego Bellatora z jego PD (6 × CIWS): zestrzelone przez wroga; zrzut 71*;
 *   C — zbliżenie WOLNEJ kamery na strumień CIWS Atlasa w środku salwy A: trzy odmiany wyglądu (przełącznik „Wygląd CIWS”)
 *       w tej samej chwili (pauza) — zrzuty 72*.
 * Kod 1: z PD doszło tyle samo rakiet co bez, PD nic nie zestrzeliło, PD wroga nic nie zestrzeliło, pipeline w klatce.
 */
/**
 * GRA DOMYŚLNA Z OBRONĄ PUNKTOWĄ (2026-12-15, przegląd PD): PD gracza WŁĄCZONA (jak w grze), wróg z AI (F3-owy Bellator 9 tys. j.
 * przed dziobem) podchodzi i strzela — także rakietami; Atlas bierny (działa i bateria w RĘCE). Liczby: zestrzelone rakiety
 * wroga, rakiety, które doszły, płyty Atlasa, dystans i tryb wroga; potem Bellator z AI 1500 j. od Atlasa — co robi z bliska
 * bez laserów PD (CIWS nie biją okrętów): dystans, tryb, strzały po 12 s. Zrzuty 73 (CIWS przy rakietach wroga), 74 (z bliska).
 * Kod 1: wróg wystrzelił rakiety (doszły albo zestrzelone = 0 przy rakietach w locie), a PD gracza nic nie zestrzeliło.
 */
async function scenaAiRakietyPd() {
  const Wk = `${HAK}.walka`, wynik = {};
  await json(`${HAK}.reset()`); await czekaj(800);
  for (const o of await json(`${Wk}.okrety()`)) if (!o.gracz) await json(`${Wk}.usunOkret(${o.id})`);
  await json(`${Wk}.ustawAuto(1, false)`); await json(`${Wk}.ustawAuto(2, false)`);
  await json(`${Wk}.ustawObrone('wszyscy')`);
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.12 })`);
  const gid = (await json(`${Wk}.okrety()`)).find((o) => o.gracz).id;
  const plyty = async () => (await json(`${IF}.stan()`)).gracz.plyty[0];
  const rakWAtlasa = async () => ((await json(`${Wk}.stats()`)).fx?.rakietyOkretow || {})[gid] || 0;
  const p0 = await plyty(), r0 = await rakWAtlasa(), o0 = await json(`${Wk}.obrona()`);
  await json(`${HAK}.ai.zerujStrzaly()`);
  const id = await json(`${HAK}.ai.dodaj('bellator', { odl: 9000, bok: 0 })`);
  const prob = [], t0 = Date.now(); let zrz = false, malePo = 0;
  while (Date.now() - t0 < 32000) {
    await czekaj(500);
    const o = await json(`${Wk}.obrona()`), a = (await json(`${HAK}.ai.stan()`)).find((q) => q.id === id);
    if (o.male > malePo) malePo = o.male;
    prob.push({ t: +((Date.now() - t0) / 1000).toFixed(1), odl: a ? Math.round(a.odl) : null, tryb: a?.tryb ?? null, male: o.male, pociskiPd: o.pociski, celujace: o.celujace });
    if (!zrz && o.celujace > 2 && o.male > 0) { await zrzut('73-ai-rakiety-pd'); zrz = true; }
  }
  const o1 = await json(`${Wk}.obrona()`);
  wynik.zWrogiem = { zestrzelone: o1.zestrzelone - o0.zestrzelone, doszly: (await rakWAtlasa()) - r0, plytyAtlasa: p0 - (await plyty()), malychNajwiecej: malePo,
    strzaly: await json(`${HAK}.ai.strzaly()`), proby: prob.filter((_, k) => k % 4 === 3) };
  console.log(`aiRakietyPd: ${JSON.stringify({ ...wynik.zWrogiem, proby: undefined })}; dystans / tryb ${wynik.zWrogiem.proby.map((q) => `${q.odl} ${q.tryb}`).join(' | ')}`);
  if (malePo > 0 && wynik.zWrogiem.zestrzelone === 0) { console.log('aiRakietyPd: wróg strzelał rakietami, PD gracza nic nie zestrzeliło'); kod = 1; }
  // Bellator z AI z bliska (1500 j.): CIWS nie biją okrętów — co robi?
  await json(`${Wk}.usunOkret(${id})`); await czekaj(300);
  await json(`${HAK}.ai.zerujStrzaly()`);
  const id2 = await json(`${HAK}.ai.dodaj('bellator', { odl: 1500, bok: 0 })`);
  const prob2 = [], t1 = Date.now();
  while (Date.now() - t1 < 12000) { await czekaj(1000); const a = (await json(`${HAK}.ai.stan()`)).find((q) => q.id === id2); prob2.push({ odl: a ? Math.round(a.odl) : null, tryb: a?.tryb ?? null }); }
  await zrzut('74-ai-bellator-z-bliska');
  wynik.zBliska = { proby: prob2, strzaly: await json(`${HAK}.ai.strzaly()`), obrona: await json(`${Wk}.obrona()`) };
  console.log(`aiRakietyPd z bliska: ${prob2.map((q) => `${q.odl} ${q.tryb}`).join(' | ')}; strzały ${JSON.stringify(wynik.zBliska.strzaly)}`);
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.3 })`);
  const s = await json(`${HAK}.stats()`);
  wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
  return wynik;
}

/**
 * LASER PD (część D sceny `obronaPunktowa`, osobno — scena `laserPd`): neutralny frachtowiec (3 × Helios PD) broni się przed
 * salwą Bellatora w siebie: impulsy wiązki z końcem rysują się (`fx.wiazki`), trafienia wiązki idą recepturą wiązki
 * (`fx.trafieniaWiazek`), wyjątki receptur — 0 (`fx.bledyFx`).
 */
async function czescLaserPd() {
  const Wk = `${HAK}.walka`, wynik = {};
  const licz = async () => { const st = await json(`${Wk}.stats()`); return { rdzen: st.rdzen, rakiety: st.fx?.rakietyOkretow || {} }; };
  await json(`${HAK}.reset()`); await czekaj(800);
  for (const o of await json(`${Wk}.okrety()`)) if (!o.gracz) await json(`${Wk}.usunOkret(${o.id})`);
  await json(`${Wk}.ustawAuto(1, false)`); await json(`${Wk}.ustawAuto(2, false)`);
  await json(`${Wk}.ustawObrone('wrogowie')`);   // „bez Atlasa” — strzały PD liczą się tylko z frachtowca
  // frachtowiec BURTĄ do salwy: ustawiony dziobem do Atlasa ma rakiety Bellatora wzdłuż osi, a linia ognia jego trzech wież
  // nad własnym kadłubem do rakiety na wysokości kadłuba jest zajęta (mapa) — nie strzela wcale (sonda 2026-12-15)
  const fr0 = await json(`${HAK}.ai.dodaj('frachtowiec', { odl: 2500, bok: 0, strona: 'neutralny', ai: false })`);
  await czekaj(400);
  const o0 = await json(`${Wk}.okrety()`), g0 = o0.find((o) => o.gracz), q0 = o0.find((o) => o.id === fr0);
  await json(`${Wk}.usunOkret(${fr0})`); await czekaj(200);
  const kursBok = Math.atan2(g0.pozycja[1] - q0.pozycja[1], g0.pozycja[0] - q0.pozycja[0]) + Math.PI / 2;
  const fr = await json(`${Wk}.dodajOkret('frachtowiec', { x: ${q0.pozycja[0]}, y: ${q0.pozycja[1]}, z: ${q0.pozycja[2]}, kurs: ${kursBok}, strona: 'neutralny', ai: false })`);
  const bl = await json(`${HAK}.ai.dodaj('bellator', { odl: 8500, bok: 0, strona: 'piraci', ai: false })`);
  await json(`${Wk}.obronaOkretu(${fr}, true)`);   // bierny frachtowiec — laser PD jawnie (`obronaAktywna`)
  await czekaj(800);
  const okr = await json(`${Wk}.okrety()`), g = okr.find((o) => o.gracz), f = okr.find((o) => o.id === fr);
  const diag = { fr, bl, frachtowiec: f && { model: f.model, strona: f.strona, dziala: f.dziala ?? f.dzialajacy }, wiezePd: (await json(`${Wk}.wiezePd(${fr})`)).length };
  await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 50, przes: [${f.pozycja[0] - g.pozycja[0]}, ${f.pozycja[1] - g.pozycja[1]}, 0], zoom: 0.5 })`); await klatki(4);
  const f0 = (await json(`${Wk}.stats()`)).fx || {}, l0 = await licz();
  await json(`${Wk}.salwaOkretu(${bl}, ${fr})`);
  const t0 = Date.now(); let byly = false, z = 0;
  while (Date.now() - t0 < 25000) {
    await czekaj(250);
    const male = (await json(`${Wk}.obrona()`)).male;
    if (male > 0) byly = true;
    if (!z && byly && (await json(`${Wk}.stats()`)).fx?.wiazki > (f0.wiazki || 0)) { await zrzut('73-pd-laser-frachtowca'); z = 1; }
    if (byly && male === 0) break;
  }
  const f1 = (await json(`${Wk}.stats()`)).fx || {}, l1 = await licz();
  wynik.r = { wiazki: (f1.wiazki || 0) - (f0.wiazki || 0), trafieniaWiazek: (f1.trafieniaWiazek || 0) - (f0.trafieniaWiazek || 0),
    bledyFx: f1.bledyFx || 0, bladFx: f1.bladFx || '', pdStrzaly: l1.rdzen.pdStrzaly - l0.rdzen.pdStrzaly, pdTrafienia: l1.rdzen.pdTrafienia - l0.rdzen.pdTrafienia,
    zestrzelone: l1.rdzen.zestrzelone - l0.rdzen.zestrzelone, dochodzi: (l1.rakiety[fr] || 0) - (l0.rakiety[fr] || 0), diag: { ...diag, kluczeFx: Object.keys(f1).join(',') } };
  console.log(`obrona punktowa D (laser PD): ${JSON.stringify(wynik.r)}`);
  if (!(wynik.r.wiazki > 0)) { console.log('obrona punktowa: laser PD frachtowca bez impulsów wiązki'); kod = 1; }
  if (wynik.r.pdTrafienia > 0 && !(wynik.r.trafieniaWiazek > 0)) { console.log('obrona punktowa: trafienia lasera PD bez obrazu'); kod = 1; }
  if (wynik.r.bledyFx > 0) { console.log(`obrona punktowa: wyjątki receptur ${wynik.r.bledyFx}: ${wynik.r.bladFx}`); kod = 1; }
  const st = await json(`${HAK}.stats()`);
  wynik.r.pipelineSync = st.pipelineSync;
  if (st.pipelineSync > 0) { console.log(`obrona punktowa D: pipeline'y w klatce ${st.pipelineSync} ${JSON.stringify(st.pipelineSyncNazwy)}`); kod = 1; }
  return wynik.r;
}

async function scenaObronyPunktowej() {
  const Wk = `${HAK}.walka`, wynik = {};
  const sr = (P, k) => (P.length ? +(P.reduce((a, p) => a + (p[k] || 0), 0) / P.length).toFixed(3) : 0);
  const mx = (P, k) => (P.length ? +Math.max(...P.map((p) => p[k] || 0)).toFixed(3) : 0);
  const probka = async (P) => { const s = await json(`${HAK}.stats()`), o = await json(`${Wk}.obrona()`); P.push({ krok: s.fizyka.krokMs, gpu: s.klatka.gpuMs, cpu: s.klatka.cpuMs, fps: s.klatka.fps, pociskiPd: o.pociski, male: o.male }); };
  const przygotuj = async (pd) => {
    await json(`${HAK}.reset()`); await czekaj(800);
    for (const o of await json(`${Wk}.okrety()`)) if (!o.gracz) await json(`${Wk}.usunOkret(${o.id})`);
    await json(`${Wk}.ustawAuto(1, false)`); await json(`${Wk}.ustawAuto(2, false)`);
    await json(`${Wk}.ustawObrone('${pd}')`);
    const ids = [];
    for (const bok of [-1800, 0, 1800]) ids.push(await json(`${HAK}.ai.dodaj('bellator', { odl: 9000, bok: ${bok}, strona: 'piraci', ai: false })`));
    // bierne kukły (bez AI) mają obronę punktową wyłączoną (`obronaAktywna`) — scena mierzy PD, więc włącza ją jawnie
    for (const id of ids) await json(`${Wk}.obronaOkretu(${id}, true)`);
    await czekaj(800);
    return ids;
  };
  const licz = async () => { const st = await json(`${Wk}.stats()`); return { rdzen: st.rdzen, rakiety: st.fx?.rakietyOkretow || {} }; };
  const kadrDaleko = async () => { await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.11 })`); await klatki(4); };
  // A: salwa wroga w Atlasa, z PD i bez — LOS KAŻDEJ RAKIETY z liczników rdzenia (`licz.rak*`, czas gry): salwa policzona do
  // końca, gdy wystrzelone = zestrzelone + kadłub + tarcza + próżnia (zapalnik) + koniec życia; „doszło” = kadłub + TARCZA
  // (dawniej sam kadłub z obrazu: ile pochłonęła tarcza, zależało od jej stanu po wcześniejszych scenach — bez PD 15–30 z 36)
  wynik.wrogWAtlasa = {};
  const los = (r) => ({ wystrzelone: r.rakWystrzelone || 0, zestrzelone: r.zestrzelone || 0, kadlub: r.rakKadlub || 0, tarcza: r.rakTarcza || 0, proznia: r.rakProznia || 0, koniec: r.rakKoniec || 0 });
  for (const pd of ['wyl', 'wszyscy']) {
    const ids = await przygotuj(pd);
    const g = (await json(`${Wk}.okrety()`)).find((o) => o.gracz);
    await kadrDaleko();
    const l0 = await licz(), L0 = los(l0.rdzen);
    for (const id of ids) await json(`${Wk}.salwaOkretu(${id}, ${g.id})`);
    // do końca salwy w liczbach rdzenia: wszystkie wystrzelone rakiety mają los (limit awaryjny 60 s ściany)
    const P = [], t0 = Date.now(); let zdjecia = 0, d = null;
    while (Date.now() - t0 < 60000) {
      await czekaj(250); await probka(P);
      const t = (Date.now() - t0) / 1000;
      if (zdjecia === 0 && t > 3.0) { await zrzut(`70-pd-${pd}-salwa-lot`); zdjecia++; }
      if (zdjecia === 1 && t > 4.4) { await zrzut(`70-pd-${pd}-salwa-obrona`); zdjecia++; }
      const L = los((await json(`${Wk}.stats()`)).rdzen);
      d = {}; for (const k in L) d[k] = L[k] - L0[k];
      const koniec = d.zestrzelone + d.kadlub + d.tarcza + d.proznia + d.koniec;
      if (d.wystrzelone > 0 && koniec >= d.wystrzelone && P[P.length - 1].male === 0 && zdjecia >= 2) break;
    }
    const l1 = await licz();
    const r = {
      ...d, doszlo: d.kadlub + d.tarcza, kadlubObraz: (l1.rakiety[g.id] || 0) - (l0.rakiety[g.id] || 0),
      pdStrzaly: l1.rdzen.pdStrzaly - l0.rdzen.pdStrzaly, pdTrafienia: l1.rdzen.pdTrafienia - l0.rdzen.pdTrafienia, pdLinia: (l1.rdzen.pdLinia || 0) - (l0.rdzen.pdLinia || 0),
      krokMs: sr(P, 'krok'), krokMaxMs: mx(P, 'krok'), gpuMs: sr(P, 'gpu'), gpuMaxMs: mx(P, 'gpu'), cpuMs: sr(P, 'cpu'), fps: sr(P, 'fps'), pociskiPdMax: mx(P, 'pociskiPd'), n: P.length
    };
    wynik.wrogWAtlasa[pd] = r;
    console.log(`obrona punktowa A (${pd}): ${JSON.stringify(r)}`);
    if (r.zestrzelone + r.doszlo + r.proznia + r.koniec !== r.wystrzelone) { console.log(`obrona punktowa A (${pd}): salwa niepoliczona do końca (${JSON.stringify(d)})`); kod = 1; }
  }
  const A0 = wynik.wrogWAtlasa.wyl, A1 = wynik.wrogWAtlasa.wszyscy;
  // warunek na tym, co stabilne: PD zestrzeliwuje (Node: 11–13 z 36, strona 13–17) i z PD dochodzi mniej (z tarczą bez PD
  // dochodzi ~35 z 36 — kadłub + tarcza; zapalnik w próżni ~1)
  if (!(A1.zestrzelone >= 6) || !(A1.doszlo < A0.doszlo)) { console.log('obrona punktowa: PD Atlasa nie zatrzymuje salwy'); kod = 1; }
  // C: zbliżenie WOLNEJ kamery na CIWS dziobu Atlasa w ogniu (na żywo — w pauzie błysk wylotu gaśnie): Bellatory strzelają
  // po kolei co 1,5 s (długi ostrzał), zrzuty dopiero, gdy wieże PD celują; trzy odmiany wyglądu, dwa ujęcia
  {
    const ids = await przygotuj('wszyscy');
    const g = (await json(`${Wk}.okrety()`)).find((o) => o.gracz);
    const wz = await json(`${Wk}.wiezePd()`);
    const w0 = wz.reduce((b, w) => (!b || w.p[1] > b.p[1] ? w : b), null);   // wieża najbliżej salwy (dziób w +Y)
    const zbl = { wieza: w0, ujecia: [] };
    for (let k = 0; k < ids.length; k++) { await json(`${Wk}.salwaOkretu(${ids[k]}, ${g.id})`); await czekaj(1500); }
    const t0 = Date.now();
    while (Date.now() - t0 < 12000 && !((await json(`${Wk}.obrona()`)).celujace > 3)) await czekaj(100);
    for (const [nazwa, kam, dy] of [['bok', { az: 75, kat: 68, zoom: 6 }, 30], ['z-gory', { az: 0, kat: 30, zoom: 1.4 }, 300]]) {
      const przes = [w0.p[0] - g.pozycja[0], w0.p[1] - g.pozycja[1] + dy, w0.p[2] - g.pozycja[2] + 8];
      await json(`${HAK}.kamera({ tryb: 'wolna', az: ${kam.az}, kat: ${kam.kat}, przes: [${przes}], zoom: ${kam.zoom} })`); await czekaj(150);
      for (const wy of ['zloty', 'strumien', 'iskry']) {
        await json(`${Wk}.wygladCiws('${wy}')`); await czekaj(150);
        const ob = await json(`${Wk}.obrona()`);
        await zrzut(`72-ciws-${nazwa}-${wy}`);
        zbl.ujecia.push({ ujecie: nazwa, wyglad: wy, celujace: ob.celujace, pociskiPd: ob.pociski, male: ob.male });
      }
    }
    await json(`${Wk}.wygladCiws('zloty')`);
    wynik.zblizenie = zbl;
    console.log(`obrona punktowa C: ${JSON.stringify(zbl.ujecia)}`);
    if (!zbl.ujecia.some((u) => u.pociskiPd > 0)) { console.log('obrona punktowa: zbliżenie bez ognia CIWS'); kod = 1; }
  }
  // B: salwa Atlasa w środkowego Bellatora z jego PD
  {
    const ids = await przygotuj('wszyscy');
    const okr = await json(`${Wk}.okrety()`), g = okr.find((o) => o.gracz), b = okr.find((o) => o.id === ids[1]);
    await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 50, przes: [${b.pozycja[0] - g.pozycja[0]}, ${b.pozycja[1] - g.pozycja[1] - 600}, 0], zoom: 0.35 })`); await klatki(4);
    const l0 = await licz();
    await json(`${Wk}.salwaOkretu(${g.id}, ${b.id})`);
    const P = [], t0 = Date.now(); let z = 0, byly = false;
    while (Date.now() - t0 < 25000) {
      await czekaj(250); await probka(P);
      const male = P[P.length - 1].male;
      if (male > 0) byly = true;
      if (!z && Date.now() - t0 > 4200) { await zrzut('71-pd-wroga-salwa-gracza'); z = 1; }
      if (byly && male === 0 && z) break;
    }
    const l1 = await licz();
    wynik.graczWeWroga = { dochodzi: (l1.rakiety[b.id] || 0) - (l0.rakiety[b.id] || 0), zestrzelone: l1.rdzen.zestrzelone - l0.rdzen.zestrzelone,
      pdStrzaly: l1.rdzen.pdStrzaly - l0.rdzen.pdStrzaly, krokMs: sr(P, 'krok'), krokMaxMs: mx(P, 'krok'), gpuMs: sr(P, 'gpu'), cpuMs: sr(P, 'cpu') };
    console.log(`obrona punktowa B: ${JSON.stringify(wynik.graczWeWroga)}`);
    if (!(wynik.graczWeWroga.zestrzelone > 0)) { console.log('obrona punktowa: PD wroga nic nie zestrzeliło'); kod = 1; }
  }
  wynik.laserPd = await czescLaserPd();
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.3 })`);
  const s = await json(`${HAK}.stats()`);
  wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
  if (s.pipelineSync > 0) { console.log(`obrona punktowa: pipeline'y w klatce ${s.pipelineSync} ${JSON.stringify(s.pipelineSyncNazwy)}`); kod = 1; }
  return wynik;
}

/**
 * WYBUCH REAKTORA (12-16; wzór `docs/nowa-gra/WZOR-wybuch-nexus-2026-12-16.md`): Bellator ginie od baterii głównej w komorę
 * reaktora, czas zatrzymywany w chwilach wzoru (`--wrCzasy`), w każdej kadry: (a) kamera zablokowana, typowe oddalenie,
 * (b) wolna z bliska (okręt ~180 px przy szerokości 1280). Z (b) — mediana barw na okręgach r / L (kąty z dala od poziomej
 * smugi) obok tabeli wzoru (`barwy` w raporcie). Opcje: --wrModel (okręt kukły); --wrSzybko 1
 * — bez strzelania (rdzeń w zero rozkazem) i bez czekania (jedna chwila świata, obraz przewijany); --wrKadry ab | a | b;
 * --wrBarwy 1 — trzy barwy; --wrDwa 1 — dwa wybuchy naraz; --wrTrzy 1 — trzy nachodzące na siebie; --wrFale N — N wybuchów, każdy z falą w innej płaszczyźnie (chwile 0,15 / 0,4 / 0,8 s od detonacji); --wrPoczatek 1 — sam początek
 * (dysk fali, kula, błysk) w chwilach od DETONACJI: kamera gry, z bliska i z boku (poza tym wszystkie czasy sceny są OD BŁYSKU, jak w tabeli wzoru); --wrBok 1 — widok z boku; --wrGracz 1 — ginie Atlas gracza;
 * --wrPomiar N — koszt GPU na zatrzymanym obrazie, N par na przemian z wybuchem / bez (cały kadr);
 * --wrPomiarTylko <kawałek nazwy chwili>; --wrPromienie 1 — snopy światła i burty okrętów w locie szczątków: bez / z
 * (--wrPoziomy wylaczone,zwykle,mocne), --wrBurty 1 — kadr bez światła na kadłubach, --wrMaska 1 — podgląd maski.
 */
const WZOR_CZASY = [0.05, 0.11, 0.18, 0.26, 0.36, 0.5, 1, 2.7, 3.7, 4.7, 5.7, 6.7, 7.7, 8.7, 9.7, 10.7, 11.7];
const POCZATEK_CZASY = [0.03, 0.08, 0.15, 0.25, 0.4, 0.6, 0.8, 1, 1.2, 1.3, 1.35, 1.5, 1.8];
const WZOR_R = [0.11, 0.34, 0.57, 0.8, 1, 1.3, 1.7, 2.3, 2.8];
async function scenaWybuchuReaktora() {
  const Wk = `${HAK}.walka`, Wn = `${HAK}.wnetrznosci`, wynik = { kadry: {}, barwy: {} };
  const szybko = !!Number(args.wrSzybko || 0), kadry = String(args.wrKadry || 'ab'), model = String(args.wrModel || 'bellator'), gracz = !!Number(args.wrGracz || 0);
  const poczatek = !!Number(args.wrPoczatek || 0);
  let blysk = 0;             // s od detonacji do błysku (tego wybuchu)
  const czasy = args.wrCzasy ? String(args.wrCzasy).split(',').map(Number) : poczatek ? POCZATEK_CZASY : WZOR_CZASY;
  await json(`${HAK}.ustaw({ pauza: false })`); await json(`${HAK}.reset()`); await czekaj(800);
  await json(`${Wk}.ustawAuto?.(1, false) ?? null`); await json(`${Wk}.ustawAuto?.(2, false) ?? null`);
  await json(`${Wn}.ustaw(true)`);
  const g0 = (await json(`${Wk}.okrety()`)).find((o) => o.gracz).pozycja;
  let id = (await json(`${Wk}.okrety()`)).find((o) => o.gracz).id;
  const dodaj = (dx, dy, dz = 0, kurs = -Math.PI / 2, m = model) => json(`${Wk}.dodajOkret('${m}', { x: ${g0[0] + dx}, y: ${g0[1] + dy}, z: ${g0[2] + dz}, kurs: ${kurs}, dzialajacy: true })`);
  const promienie = !!Number(args.wrPromienie || 0);
  // promienie: ginący obok Atlasa, drugi Bellator między nim a kamerą gry (na południe i wyżej), trzeci tuż za nim
  if (!gracz) id = promienie ? await dodaj(950, 420) : await dodaj(1900, 0);
  const sasiad = promienie ? await dodaj(950 + 330, 420 - 420, 420, 0.5, 'bellator') : await dodaj(1900 + 420, 620, 0, 2.6, 'bellator');
  if (promienie) await dodaj(950 - 620, 420 + 560, -60, 2.4, 'bellator');
  await czekaj(900);
  await json("document.body.classList.add('bez-hud')");
  const sync0 = (await json(`${HAK}.stats()`)).pipelineSync;
  const odpal = async (cel) => {
    if (szybko || gracz) { await json(`${Wn}.zniszczRdzen(${cel})`); return; }
    const R = await json(`${Wn}.rdzen(${cel})`);
    await json(`${Wk}.celuj({ okret: ${cel}, lokalny: [${R.lokalny}] })`);
    await json(`${Wk}.ustaw({ grupa: 2 })`); await json(`${Wk}.ogien(true)`);
  };
  /** Świat do chwili `s` od błysku (`odDet` — od detonacji) ostatniego wybuchu, pauza, obraz dokładnie w tej chwili. */
  const doChwili = (s, ile = 1, odDet = false) => json(`(async () => {
    const g = window.__gra, R = g.wnetrznosci.reaktor, raf = () => new Promise(requestAnimationFrame), t0 = performance.now();
    R.zamroz(null); g.ustaw({ pauza: false });
    for (;;) {
      const L = R.stan(), w = L[L.length - 1], cz = g.wnetrze.fiz.czas;
      if (L.length >= ${ile} && cz - w.t0 >= ${s} + ${odDet ? 0 : 1} * w.blysk) { const od = ${odDet ? 0 : 1} * w.blysk; g.ustaw({ pauza: true }); g.walka.ogien(false); g.walka.celuj(null); R.zamroz(${s} + od); await raf(); await raf(); return { t: cz - w.t0 - od, stan: L, od }; }
      if (performance.now() - t0 > 100000) return null;
      await raf();
    }
  })()`, 120000);
  const wKadrze = async (nazwa, o) => { await json(`${HAK}.kamera(${JSON.stringify(o)})`); await klatki(5); await zrzut(nazwa); };
  /** Środek wybuchu tej chwili względem gracza (kadr) — z dryfem. */
  const przesWybuchu = async (s, i = -1) => {
    const L = await json(`${Wn}.reaktor.stan()`), w = L.at(i), g = (await json(`${Wk}.okrety()`)).find((q) => q.gracz).pozycja;
    return { przes: [w.x + w.v[0] * s - g[0], w.y + w.v[1] * s - g[1], w.z + w.v[2] * s - g[2]], L: w.L };
  };
  const zoomB = (Ld) => +(180 * (W / 1280) / Ld).toFixed(4);
  const barwy = (nazwa, Lpx) => {
    const a = readPng(join(out, `${nazwa}.png`)), k = a.width / W, cx = a.width / 2, cy = a.height / 2, w = [];
    for (const r of WZOR_R) {
      const P = [[], [], []];
      for (let i = 0; i < 360; i++) {
        const f = i * Math.PI / 180;
        if (Math.abs(Math.sin(f)) < 0.2) continue;
        const x = Math.round(cx + Math.cos(f) * r * Lpx * k), y = Math.round(cy + Math.sin(f) * r * Lpx * k);
        if (x < 0 || y < 0 || x >= a.width || y >= a.height) continue;
        for (let c = 0; c < 3; c++) P[c].push(a.data[4 * (y * a.width + x) + c]);
      }
      w.push(P[0].length > 20 ? P.map((v) => { v.sort((p, q) => p - q); return v[v.length >> 1]; }).join(' ') : '—');
    }
    return w;
  };
  if (promienie) {
    // PROMIENIE (`--wrPromienie 1`): świat leci naprawdę (szczątki w locie), w każdej chwili od detonacji pauza i kadry bez / z
    // promieniami (`--wrPoziomy`), kamera gry i z bliska; `-ciemne-burty` — bez światła wprost na kadłubach
    const C = "(await import('/src/3d/core3d.js')).Core3D";
    await json(`${Wn}.zniszczRdzen(${id})`);
    for (const s of args.wrCzasy ? czasy : [0.6, 1, 1.35, 1.6, 3, 6, 8, 9.5]) {
      const r = await doChwili(s, 1, true);
      if (!r) { kod = 1; break; }
      const { przes, L: Ld } = await przesWybuchu(s), n = `37-prom-${String(s.toFixed(2)).padStart(5, '0')}`;
      for (const [k, o] of [['a', { tryb: 'zablokowana', przes: [przes[0] * 0.8, przes[1], 0], zoom: 0.3 * W / 1600 }], ['b', { tryb: 'wolna', az: Number(args.wrAz ?? 25), kat: Number(args.wrKat ?? 50), przes, zoom: zoomB(Ld) * 1.9 }]]) {
        if (!kadry.includes(k)) continue;
        for (const p of String(args.wrPoziomy || 'wylaczone,zwykle').split(',')) {
          await json(`${HAK}.wnetrznosci.reaktor.promienie('${p}')`); await wKadrze(`${n}-${k}-${p}`, o);
        }
        if (Number(args.wrBurty || 0)) { await json(`${Wn}.reaktor.kadluby(false)`); await wKadrze(`${n}-${k}-ciemne-burty`, o); await json(`${Wn}.reaktor.kadluby(true)`); }
        if (Number(args.wrMaska || 0)) { await json(`(async () => { ${C}.promieniePodglad = 1; return 1; })()`); await wKadrze(`${n}-${k}-maska`, o); await json(`(async () => { ${C}.promieniePodglad = 0; return 1; })()`); }
      }
      wynik.kadry[s] = +r.t.toFixed(3);
    }
    await json(`${HAK}.wnetrznosci.reaktor.promienie('zwykle')`);
    wynik.promienie = await json(`(async () => ({ ...${C}.promienieStats }))()`);
    if (Number(args.wrPomiar || 0)) wynik.pomiar = await pomiarWybuchuReaktora(Number(args.wrPomiar), przesWybuchu, zoomB, (await json(`${Wn}.reaktor.stan()`)).at(-1).blysk, 'promienie');
    const s = await json(`${HAK}.stats()`);
    wynik.pipelineSync = s.pipelineSync - sync0;
    if (wynik.pipelineSync > 0) { console.log(`wybuchReaktora: pipeline'y w klatce ${wynik.pipelineSync} ${JSON.stringify(s.pipelineSyncNazwy)}`); kod = 1; }
    await json(`${Wn}.reaktor.zamroz(null)`); await json(`${HAK}.ustaw({ pauza: false })`); await json("document.body.classList.remove('bez-hud')");
    return wynik;
  }
  await odpal(id);
  let pierwszy = true;
  for (const s of czasy) {
    const r = szybko && !pierwszy ? await json(`(async () => { ${Wn}.reaktor.zamroz(${s + blysk}); return { t: ${s}, od: ${blysk} }; })()`) : await doChwili(szybko ? (poczatek ? 0.7 : 1.2) : s, 1, poczatek);
    if (!r) { console.log(`wybuchReaktora: brak detonacji przed ${s} s`); kod = 1; break; }
    if (pierwszy) blysk = r.od;
    if (szybko && pierwszy) await json(`${Wn}.reaktor.zamroz(${s + blysk})`);
    pierwszy = false;
    const { przes, L: Ld } = await przesWybuchu(s + blysk), n = `${poczatek ? '35-poczatek' : '36'}-${String(s.toFixed(2)).padStart(5, '0')}`;
    if (kadry.includes('a')) await wKadrze(`${n}-a`, { tryb: 'zablokowana', przes: [przes[0] * 0.5, przes[1], 0], zoom: 0.2 * W / 1600 });
    if (poczatek) {
      await wKadrze(`${n}-c`, { tryb: 'wolna', az: 20, kat: 50, przes, zoom: zoomB(Ld) * 2.4 });
      await wKadrze(`${n}-d`, { tryb: 'wolna', az: 35, kat: 86, przes, zoom: zoomB(Ld) });
    } else
    if (kadry.includes('b')) {
      await wKadrze(`${n}-b`, { tryb: 'wolna', az: Number(args.wrAz ?? 20), kat: Number(args.wrKat ?? 48), przes, zoom: zoomB(Ld) });
      wynik.barwy[s] = barwy(`${n}-b`, zoomB(Ld) * Ld);
      console.log(`  ${s} s: ${wynik.barwy[s].join(' | ')}`);
    }
    wynik.kadry[s] = +r.t.toFixed(3);
  }
  const kadrB = async (nazwa, s0, o = {}) => { const s = s0 + blysk, { przes, L: Ld } = await przesWybuchu(s); await json(`${Wn}.reaktor.zamroz(${s})`); await wKadrze(nazwa, { tryb: 'wolna', az: 20, kat: 48, przes, zoom: zoomB(Ld), ...o }); };
  if (Number(args.wrBarwy || 0)) {
    for (const b of ['bialy', 'czerwony', 'pomaranczowy']) {
      await json(`${HAK}.wnetrznosci.reaktor.paleta('${b}')`);
      for (const s of [0.11, 0.18, 1, 4.7, 7.7, 9.7]) await kadrB(`37-${b}-${s}`, s);
    }
  }
  if (Number(args.wrBok || 0)) for (const s of [0.18, 5.7, 7.7, 9.2]) { await kadrB(`38-bok-${s}`, s, { az: 35, kat: 86 }); await kadrB(`38-z-gory-${s}`, s, { az: 0, kat: 4 }); await kadrB(`38-blisko-${s}`, s, { az: 160, kat: 60, zoom: zoomB(600) * 2.6 }); }
  if (Number(args.wrPomiar || 0)) wynik.pomiar = await pomiarWybuchuReaktora(Number(args.wrPomiar), przesWybuchu, zoomB, blysk);
  if (Number(args.wrDwa || 0)) {
    await json(`${Wn}.reaktor.zamroz(null)`); await json(`${HAK}.ustaw({ pauza: false })`); await json(`${HAK}.reset()`); await czekaj(800);
    const a = await dodaj(1700, 300), b = await dodaj(2900, -350, 150, 0.6);
    await czekaj(700);
    await json(`${Wn}.zniszczRdzen(${a})`); await czekaj(1600); await json(`${Wn}.zniszczRdzen(${b})`);
    for (const s of [0.18, 3.8, 6.4]) {
      const r = await doChwili(s, 2);
      if (!r) { console.log('wybuchReaktora: brak drugiego wybuchu'); kod = 1; break; }
      await json(`${Wn}.reaktor.zamroz(null)`);      // dwa różne czasy — obraz z czasu gry (pauza)
      await wKadrze(`39-dwa-${s}`, { tryb: 'zablokowana', przes: [2300, 0, 0], zoom: 0.24 * W / 1600 });
    }
  }
  if (Number(args.wrTrzy || 0)) wynik.trzy = await trzyWybuchyNaraz(dodaj, doChwili, wKadrze);
  if (Number(args.wrFale || 0)) wynik.fale = await faleWRoznychKierunkach(dodaj, wKadrze, Number(args.wrFale));
  wynik.stats = await json(`${Wn}.reaktor.stats()`);
  await json(`${Wn}.reaktor.zamroz(null)`); await json(`${HAK}.ustaw({ pauza: false })`);
  await json("document.body.classList.remove('bez-hud')");
  const s = await json(`${HAK}.stats()`);
  wynik.sasiad = sasiad; wynik.pipelineSync = s.pipelineSync - sync0; wynik.bledy = s.bledy.length;
  if (wynik.pipelineSync > 0) { console.log(`wybuchReaktora: pipeline'y w klatce ${wynik.pipelineSync} ${JSON.stringify(s.pipelineSyncNazwy)}`); kod = 1; }
  if (!(wynik.stats?.odpalone > 0)) { console.log('wybuchReaktora: wybuch nie poszedł do nowego obrazu'); kod = 1; }
  return wynik;
}
/**
 * TRZY WYBUCHY NARAZ (`--wrTrzy 1`): miejsca bufora 0, 1 i 2, każdy zaczyna się, gdy poprzednie trwają, poświaty nachodzą na
 * siebie. `szpilki` — odsetek pikseli odstających o ponad 24 / 255 w tę samą stronę od sąsiada NAD i POD sobą: czytanie
 * wierszy cudzego wybuchu (12-16: `int` z interpolowanego numeru miejsca) daje gęste poziome pasy, czyli skok tej liczby.
 */
async function trzyWybuchyNaraz(dodaj, doChwili, wKadrze) {
  const Wn = `${HAK}.wnetrznosci`, w = {};
  await json(`${Wn}.reaktor.zamroz(null)`); await json(`${HAK}.ustaw({ pauza: false })`); await json(`${HAK}.reset()`); await czekaj(800);
  const id = [await dodaj(1500, 250), await dodaj(2250, -350, 150, 0.6), await dodaj(2050, 800, -100, 2.2)];
  await czekaj(700);
  const szpilki = (nazwa) => {
    const a = readPng(join(out, `${nazwa}.png`)), D = a.data, r = a.width * 4; let n = 0, razem = 0;
    for (let y = 1; y < a.height - 1; y++) for (let x = 0; x < a.width; x++) {
      const i = (y * a.width + x) * 4 + 1, g = D[i] - D[i - r], d = D[i] - D[i + r];
      razem++; if (g * d > 0 && Math.abs(g) > 24 && Math.abs(d) > 24) n++;
    }
    return +(100 * n / razem).toFixed(3);
  };
  const kadr = async (nazwa) => { await json(`${Wn}.reaktor.zamroz(null)`); await wKadrze(nazwa, { tryb: 'zablokowana', przes: [1500, 100, 0], zoom: 0.24 * H / 900 }); w[nazwa] = szpilki(nazwa); };
  await json(`${Wn}.zniszczRdzen(${id[0]})`);
  for (const [k, ile, chwile] of [[0, 1, [0.5, 1.2]], [1, 2, [0.18, 0.5, 1.0]], [2, 3, [0.18, 0.5, 1.5, 3.4, 4.5, 5.5, 6.5]]]) {
    if (k) { await json(`${HAK}.ustaw({ pauza: false })`); await json(`${Wn}.zniszczRdzen(${id[k]})`); }
    for (const s of chwile) {
      const r = await doChwili(s, ile);
      if (!r) { console.log(`wybuchReaktora: trzy naraz — brak wybuchu ${k + 1}`); kod = 1; return w; }
      const n = `40-trzy-${k + 1}-${s.toFixed(2)}`; await kadr(n);
      const wiek = r.stan.map((q) => +(r.stan.at(-1).t0 + s - q.t0).toFixed(2));
      console.log(`  ${n}: wiek wybuchów ${wiek.join(' / ')} s, szpilki ${w[n]}%`);
    }
  }
  return w;
}
/** FALE W RÓŻNYCH KIERUNKACH (`--wrFale N`): N razy świeży świat i śmierć Bellatora; obraz przewijany na zatrzymanym świecie. */
async function faleWRoznychKierunkach(dodaj, wKadrze, ileFal) {
  const Wn = `${HAK}.wnetrznosci`, w = [];
  for (let i = 0; i < ileFal; i++) {
    await json(`${Wn}.reaktor.zamroz(null)`); await json(`${HAK}.ustaw({ pauza: false })`); await json(`${HAK}.reset()`); await czekaj(700 + 330 * i);
    const id = await dodaj(1500, 100);
    await czekaj(500); await json(`${Wn}.zniszczRdzen(${id})`);
    for (const t0 = Date.now(); Date.now() - t0 < 8000 && !(await json(`${Wn}.reaktor.stan()`)).length;) await klatki(1);
    await json(`${HAK}.ustaw({ pauza: true })`);
    const q = (await json(`${Wn}.reaktor.stan()`))[0];
    if (!q) { console.log('wybuchReaktora: fale — brak wybuchu'); kod = 1; return w; }
    for (const t of [0.15, 0.4, 0.8]) { await json(`${Wn}.reaktor.zamroz(${t})`); await wKadrze(`45-fala-${i + 1}-${t.toFixed(2)}`, { tryb: 'zablokowana', przes: [750, 50, 0], zoom: 0.17 * H / 900 }); }
    w.push(+q.ziarno.toFixed(4));
  }
  await json(`${Wn}.reaktor.zamroz(null)`); await json(`${HAK}.ustaw({ pauza: false })`); await json(`${HAK}.reset()`);
  console.log(`wybuchReaktora: fale, ziarna ${w.join(' / ')}`);
  return w;
}
/** Koszt GPU nowego wybuchu: zatrzymany obraz, pary faz z wybuchem / bez (grupa ukryta) na przemian (ABBA), w kilku chwilach. */
async function pomiarWybuchuReaktora(pary, przesWybuchu, zoomB, blysk, co = 'wybuch') {   // co: 'promienie' — koszt samych promieni
  const w = {}, FAZA = Number(args.wrFazaMs) || 700;
  for (const [nazwa, s0, skala] of [['dysk 0,3 s', 0.3 - blysk, 1], ['kula 1,1 s blisko', 1.1 - blysk, 1.9], ['błysk 0,3 s', 0.3, 1], ['plateau 1,5 s', 1.5, 1], ['chmura 5,7 s', 5.7, 1], ['chmura 8,2 s', 8.2, 1], ['chmura 5,7 s blisko', 5.7, 1.9], ['chmura 8,2 s blisko', 8.2, 1.9]]) {
    if (args.wrPomiarTylko && !nazwa.includes(String(args.wrPomiarTylko))) continue;
    const s = s0 + blysk, { przes, L: Ld } = await przesWybuchu(s);
    await json(`${HAK}.wnetrznosci.reaktor.zamroz(${s})`);
    await json(`${HAK}.kamera(${JSON.stringify({ tryb: 'wolna', az: 20, kat: 48, przes, zoom: zoomB(Ld) * skala })})`); await klatki(8);
    await zrzut(`36-pomiar-${nazwa.replace(/[ ,]+/g, '-')}`);
    const wyn = await json(`(async () => {
      const C = (await import('/src/3d/core3d.js')).Core3D, raf = () => new Promise(requestAnimationFrame), R = window.__gra.wnetrznosci.reaktor;
      // dolny kwartyl fazy: inne programy na karcie tylko DODAJĄ czasu do znaczników (wywłaszczenie), nigdy nie ujmują
      const med = (A) => { const B = A.slice().sort((x, y) => x - y); return B.length > 2 ? B[B.length >> 2] : null; };
      let klatek = 0, probek = 0, czas = 0;
      const coIle = C.gpuTimerSampleEvery; C.gpuTimerSampleEvery = 1;
      const faza = async (ukryj) => {
        if (${co === 'promienie'}) window.__gra.wnetrznosci.reaktor.promienie(ukryj ? 'wylaczone' : 'zwykle'); else R.ukryj(ukryj); for (let i = 0; i < 10; i++) await raf();
        // faza = stała liczba próbek zegara GPU (przy zajętej karcie przychodzą rzadko), najdłużej 8 × faza
        const gpu = [], t0 = performance.now(); let s0 = C.gpuFrameSamples;
        while (gpu.length < 12 && performance.now() - t0 < ${FAZA * 8}) { await raf(); klatek++; if (C.gpuFrameSamples !== s0) { s0 = C.gpuFrameSamples; gpu.push(C.gpuFrameMs); } }
        probek += gpu.length; czas += performance.now() - t0;
        return med(gpu);
      };
      const P = [];
      for (let i = 0; i < ${pary}; i++) { const r = {}; for (const u of i % 2 ? [true, false] : [false, true]) r[u ? 'bez' : 'z'] = await faza(u); P.push(r); }
      R.ukryj(false); C.gpuTimerSampleEvery = coIle; return { P, klatek, probek, czas: Math.round(czas) };
    })()`, 600000);
    const P = wyn.P;
    const q = (A, p) => { const B = A.filter((v) => v != null && Number.isFinite(v)).sort((x, y) => x - y); return B.length ? +B[Math.min(B.length - 1, Math.floor(p * B.length))].toFixed(3) : null; };
    const r = P.filter((x) => x.z != null && x.bez != null).map((x) => x.z - x.bez);
    if (r.length < P.length / 2) { console.log(`wybuchReaktora POMIAR ${nazwa}: za mało próbek GPU (${r.length} par z ${P.length})`); kod = 1; }
    w[nazwa] = { par: r.length, klatek: wyn.klatek, probek: wyn.probek, czasMs: wyn.czas, z: q(P.map((x) => x.z), 0.5), bez: q(P.map((x) => x.bez), 0.5), roznica: q(r, 0.5), q1: q(r, 0.25), q3: q(r, 0.75), min: q(r, 0), max: q(r, 0.999) };
    console.log(`wybuchReaktora POMIAR ${W}×${H} ${nazwa}: ${JSON.stringify(w[nazwa])}`);
  }
  return w;
}

async function scenaWnetrznosci(sc) {
  const W = `${HAK}.wnetrznosci`, wynik = {};
  // kierowanie ogniem: grupy w RĘCE (działa domyślnie na AUTO — liczby trafień i śmierci mają iść tylko z ognia sceny)
  const reka = async () => { await json(`${HAK}.walka.ustawAuto?.(1, false) ?? null`); await json(`${HAK}.walka.ustawAuto?.(2, false) ?? null`); };
  if (sc === 'wnKoszt') {
    // KOSZT: bitwa z trzema wrogami AI (F3 × 3) i ogniem wszystkich grup gracza — krok fizyki workera i GPU klatki z wnętrznościami
    // i bez (przebiegi po kolei, każdy od resetu, ta sama sekwencja); próbki co 200 ms przez 25 s od wejścia w walkę
    // wariant: [wnętrzności, wybuchy gazu, efekty zniszczeń] — A/B rozkłada koszt obrazu (przebiegi po kolei)
    const WAR = String(args.wnKoszt || 'wl,wyl,bezGazu,bezZniszczen,wl,wyl').split(',');
    const DEF = { wl: [true, true, true], wyl: [false, true, true], bezGazu: [true, false, true], bezZniszczen: [true, true, false], bezObrazu: [true, false, false] };
    for (const nazwa of WAR) {
      const [wl, gaz, zn] = DEF[nazwa] || DEF.wl;
      await json(`${HAK}.reset()`); await czekaj(600);
      await json(`${W}.ustaw(${wl})`); await json(`${W}.strojenie({ wybuchy: ${gaz}, zniszczenia: ${zn} })`); await reka();
      await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.13 })`);
      for (let i = 0; i < 3; i++) { await klawisz('F3'); await czekaj(400); }
      const wr = await wrogowieAi();
      await czekajNaWalke(wr[0]?.id, 4200, 30000);
      await json(`${HAK}.walka.celuj({ okret: ${wr[0]?.id}, lokalny: [0, 0, 10] })`);
      await json(`${HAK}.ai.ogienGracza([1, 2, 3], true)`);
      const P = [], t0 = Date.now();
      while (Date.now() - t0 < 25000) { await czekaj(200); const s = await json(`${HAK}.stats()`), a = await json(`${HAK}.ai.stats()`); P.push({ krok: s.fizyka.krokMs, gpu: s.klatka.gpuMs, cpu: s.klatka.cpuMs, fps: s.klatka.fps }); void a; }
      await json(`${HAK}.ai.ogienGracza([1, 2, 3], false)`); await json(`${HAK}.walka.ogien(false)`); await json(`${HAK}.walka.celuj(null)`);
      const med = (k) => { const v = P.map((p) => p[k]).sort((x, y) => x - y); return +v[v.length >> 1].toFixed(3); };
      const sr = (k) => +(P.reduce((x, p) => x + p[k], 0) / P.length).toFixed(3), mx = (k) => +Math.max(...P.map((p) => p[k])).toFixed(3);
      const st = await json(`${W}.stats()`);
      const r = { wariant: nazwa, wl, n: P.length, krokMed: med('krok'), krokSr: sr('krok'), krokMax: mx('krok'), gpuMed: med('gpu'), gpuSr: sr('gpu'), gpuMax: mx('gpu'), cpuMed: med('cpu'), fps: med('fps'), stan: await json(`${W}.stan()`), obraz: st.obraz, rdzen: st.rdzen };
      (wynik.przebiegi ||= []).push(r);
      console.log(`wnKoszt ${nazwa}: krok med ${r.krokMed} / śr ${r.krokSr} / max ${r.krokMax} ms; GPU med ${r.gpuMed} / śr ${r.gpuSr} / max ${r.gpuMax} ms; CPU klatki ${r.cpuMed} ms; ${r.fps} kl/s; zdarzenia ${JSON.stringify(st.obraz && { r: st.obraz.rdzen, s: st.obraz.smierc, sil: st.obraz.silnik, w: st.obraz.wyrwa, st: st.obraz.stanowisko })}`);
    }
    await json(`${W}.ustaw(true)`); await json(`${W}.strojenie({ wybuchy: true, zniszczenia: true })`);
    const s = await json(`${HAK}.stats()`);
    wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
    return wynik;
  }
  await json(`${HAK}.reset()`); await czekaj(600);
  await json(`${W}.ustaw(true)`); await reka();
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.3 })`);
  if (sc === 'wnGracz') {
    // ŚMIERĆ GRACZA w hipercruise'ie i w ładowaniu skoku: napęd staje, dysze gasną, wrak nie leci z prędkością napędu
    const gid = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz).id;
    const etap = async (nazwa, start, czekajNa) => {
      await json(`${HAK}.reset()`); await czekaj(800);
      await json(`${HAK}.naped.${start}()`);
      const t0 = Date.now(); let st = null;
      while (Date.now() - t0 < 15000) { await czekaj(200); st = await json(`${HAK}.naped.stan()`); if (czekajNa(st)) break; }
      const przed = { warp: st?.warp?.state, hiper: st?.hiper?.state, duch: st?.duch };
      await json(`${W}.zniszczRdzen(${gid})`); await czekaj(1500);
      const s2 = await json(`${HAK}.naped.stan()`), f = await json(`${HAK}.stats()`), g = f.fizyka.gracz;
      const v = Math.hypot(...g.predkosc);
      const r = { przed, po: { warp: s2.warp.state, hiper: s2.hiper.state, duch: s2.duch, komunikat: s2.komunikat }, predkosc: +v.toFixed(0),
        gracz: (await json(`${W}.stan()`)).find((q) => q.id === gid), hud: f.hudLinia ?? null };
      await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.12 })`); await czekaj(400); await zrzut(`35-${nazwa}-zablokowana`);
      await json(`${HAK}.kamera({ tryb: 'wolna', az: 140, kat: 60, zoom: 0.16, przes: [0, 0, 0] })`); await czekaj(400); await zrzut(`35-${nazwa}-wolna`);
      console.log(`wnGracz ${nazwa}: ${JSON.stringify(r)}`);
      if (!r.gracz?.zniszczony) { console.log(`wnGracz ${nazwa}: gracz nie zginął`); kod = 1; }
      if (r.po.duch || r.po.hiper !== 'idle' || r.po.warp !== 'idle') { console.log(`wnGracz ${nazwa}: napęd nie stanął`); kod = 1; }
      if (v > 900) { console.log(`wnGracz ${nazwa}: wrak leci ${v.toFixed(0)} j/s`); kod = 1; }
      return r;
    };
    wynik.hipercruise = await etap('smierc-w-hipercruise', 'hiper', (s) => s?.hiper?.state === 'active');
    wynik.ladowanie = await etap('smierc-w-ladowaniu-skoku', 'warp', (s) => s?.warp?.state === 'charging');
    await json(`${HAK}.reset()`); await czekaj(600);
    const s = await json(`${HAK}.stats()`);
    wynik.pipelineSync = s.pipelineSync; wynik.bledy = s.bledy.length;
    return wynik;
  }
  const gr = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz);
  const model = sc === 'wnRozpad' ? 'frachtowiec' : 'bellator';
  const pref = { wnRdzen: '30', wnRozpad: '31', wnSilnik: '32', wnWyrwa: '33', wnStanowisko: '34' }[sc];
  const odl = sc === 'wnRozpad' ? 1300 : 1500;
  // cel NA WSCHÓD od Atlasa (kamera zablokowana patrzy z południa — obaj w kadrze), dziobem na południe: prawa burta
  // i silniki prawej burty celu zwrócone do Atlasa
  const id = await json(`${HAK}.walka.dodajOkret('${model}', { x: ${gr.pozycja[0] + odl}, y: ${gr.pozycja[1]}, z: ${gr.pozycja[2]}, kurs: ${-Math.PI / 2}, dzialajacy: true })`);
  await czekaj(600);
  const stanCelu = async () => (await json(`${W}.stan()`)).find((q) => q.id === id);
  const trafienia = async () => ((await json(`${HAK}.walka.stats()`)).fx?.trafieniaOkretow || {})[id] || 0;
  const sync0 = (await json(`${HAK}.stats()`)).pipelineSync;
  /** Zrzuty w chwili (pauza): zablokowana i wolna z boku na cel. */
  const para = async (nazwa, o = {}) => {
    await json(`${HAK}.ustaw({ pauza: true })`);
    const c = (await json(`${HAK}.walka.okrety()`)).find((q) => q.id === id), g = (await json(`${HAK}.walka.okrety()`)).find((q) => q.gracz);
    const przes = [c.pozycja[0] - g.pozycja[0], c.pozycja[1] - g.pozycja[1], c.pozycja[2] - g.pozycja[2]];
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: ${o.zoom ?? 0.2} })`); await klatki(6);
    await zrzut(`${pref}-${nazwa}-zablokowana`);
    await json(`${HAK}.kamera({ tryb: 'wolna', az: ${o.az ?? 110}, kat: ${o.kat ?? 62}, zoom: ${o.zoomW ?? 0.5}, przes: [${przes}] })`); await klatki(8);
    await zrzut(`${pref}-${nazwa}-wolna`);
    await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: ${o.zoom ?? 0.2} })`); await klatki(2);
    await json(`${HAK}.ustaw({ pauza: false })`);
  };
  if (sc === 'wnRdzen' || sc === 'wnRozpad') {
    const R = await json(`${W}.rdzen(${id})`);
    wynik.rdzen = R;
    // rdzeń: bateria główna w komorę; rozpad: bateria i rakiety w dziób (daleko od komory)
    const cel = sc === 'wnRdzen' ? R.lokalny : [60, 0, 10];
    await json(`${HAK}.walka.celuj({ okret: ${id}, lokalny: [${cel}] })`);
    await json(`${HAK}.walka.ustaw({ grupa: 2 })`); await json(`${HAK}.walka.ogien(true)`);
    const t0 = Date.now(), limit = 90000;
    let smierc = null, k = 0;
    while (Date.now() - t0 < limit) {
      await klatki(3);
      const s = await stanCelu();
      if (s?.zniszczony) { smierc = { t: (Date.now() - t0) / 1000, ...s, trafienia: await trafienia() }; break; }
      if (sc === 'wnRozpad' && ++k % 40 === 0) await json(`${HAK}.walka.ustaw({ grupa: ${k % 80 === 0 ? 2 : 3} })`);
      // śródokręcie (daleko od komory reaktora frachtowca, x −180): przekrój w poprzek kadłuba — przełamanie
      if (sc === 'wnRozpad' && k % 25 === 0) await json(`${HAK}.walka.celuj({ okret: ${id}, lokalny: [${(40 + (k % 5) * 12)}, ${(k % 7 - 3) * 9}, ${(k % 3) * 15 - 5}] })`);
    }
    await json(`${HAK}.walka.ogien(false)`); await json(`${HAK}.walka.celuj(null)`);
    wynik.smierc = smierc;
    wynik.wybuchyGazu = await json(`(() => { const s = window.__explosions?.stats; return s ? { ...s } : null; })()`);
    if (!smierc) { console.log(`${sc}: ${model} nie zginął w ${limit / 1000} s (${JSON.stringify(await stanCelu())})`); kod = 1; return wynik; }
    if (sc === 'wnRdzen' && !smierc.rdzenZniszczony) { console.log(`${sc}: śmierć nie od rdzenia (${smierc.wrakPowod})`); kod = 1; }
    if (sc === 'wnRozpad' && smierc.rdzenZniszczony) { console.log(`${sc}: śmierć od rdzenia zamiast rozpadu`); }
    // sekwencja: 0,35 s / 1,3 s / 3,5 s / 8 s po śmierci (czas ściany; świat idzie z zegarem strony)
    const tS = Date.now();
    for (const [t, nazwa] of [[350, '1-wybuch'], [1300, '2-kula-i-strugi'], [3500, '3-dym'], [8000, '4-dym-rzednie'], [14000, '5-wrak']]) {
      while (Date.now() - tS < t) await klatki(2);
      await para(nazwa);
    }
    wynik.obraz = (await json(`${W}.stats()`)).obraz;
    wynik.wrak = (await json(`${HAK}.walka.okrety()`)).find((q) => q.id === id);
    console.log(`${sc}: ${model} zginął po ${smierc.t} s, trafienia ${smierc.trafienia}, powód „${smierc.wrakPowod}”; obraz ${JSON.stringify(wynik.obraz)}`);
  } else if (sc === 'wnSilnik') {
    const L = await json(`${W}.silniki(${id})`);
    const prawe = L.filter((q) => q.lokalny[1] < -1);
    wynik.silniki = L.length; wynik.prawe = prawe.length;
    await json(`${HAK}.walka.ustaw({ grupa: 2 })`); await json(`${HAK}.walka.ogien(true)`);
    const t0 = Date.now();
    let pierwszy = false;
    for (const q of prawe) {
      await json(`${HAK}.walka.celuj({ okret: ${id}, lokalny: [${q.lokalny}] })`);
      const t1 = Date.now();
      while (Date.now() - t1 < 6000) { await klatki(3); const s = (await json(`${W}.silniki(${id})`)).find((x) => x.o === q.o); if (!s?.przypiety) break; }
      // kontencja silnika (etap 2): kadr chwilę po pierwszym utraconym silniku — lanca i wyciek plazmy
      if (!pierwszy && (await json(`${W}.stats()`)).obraz?.zniszczenia?.silniki > 0) {
        pierwszy = true;
        // ogień wstrzymany na kadr (kłęby trafień baterii Yamato przykrywały wytrysk), potem dalej
        await json(`${HAK}.walka.ogien(false)`); const t2 = Date.now(); while (Date.now() - t2 < 1300) await klatki(2);
        await para('0-kontencja-silnika', { az: 150, kat: 60, zoomW: 0.8 });
        await para('0b-kontencja-silnika-z-gory', { az: 0, kat: 4, zoomW: 0.8 });
        await json(`${HAK}.walka.ogien(true)`);
      }
    }
    await json(`${HAK}.walka.ogien(false)`); await json(`${HAK}.walka.celuj(null)`);
    wynik.poOstrzale = await stanCelu(); wynik.ostrzalS = (Date.now() - t0) / 1000;
    await czekaj(500);
    await para('1-silniki-odstrzelone', { az: 150, kat: 60, zoomW: 0.6 });
    // AI: okręt leci na gracza z niesymetrycznym ciągiem — kurs i pozycja co 1 s przez 10 s
    await json(`${HAK}.ai.wlacz(${id}, true)`);
    const tor = [];
    for (let i = 0; i < 10; i++) { await czekaj(1000); const o = (await json(`${HAK}.ai.stan()`)).find((q) => q.id === id); tor.push({ t: i + 1, poz: o?.pozycja?.map((v) => Math.round(v)), tryb: o?.tryb }); }
    wynik.lotAi = tor;
    await para('2-lot-z-silnikami-jednej-burty', { az: 110, kat: 40, zoomW: 0.3 });
    await json(`${HAK}.ai.wlacz(${id}, false)`);
    console.log(`wnSilnik: ${JSON.stringify(wynik.poOstrzale)} po ${wynik.ostrzalS} s; lot AI ${JSON.stringify(tor.slice(-1))}`);
    if (!(wynik.poOstrzale && wynik.poOstrzale.ciag < 0.9)) { console.log('wnSilnik: ciąg nie spadł'); kod = 1; }
    wynik.obraz = (await json(`${W}.stats()`)).obraz;
    if (!(wynik.obraz?.silnik > 0)) { console.log('wnSilnik: brak zdarzenia silnika w obrazie'); kod = 1; }
  } else if (sc === 'wnWyrwa') {
    // ROZSZCZELNIENIE: bateria główna w pokład i burtę (z dala od komory) — płyty nad wnętrzem odpadają, upust z wyrwy
    await json(`${HAK}.walka.ustaw({ grupa: 2 })`); await json(`${HAK}.walka.ogien(true)`);
    const t0 = Date.now(); let n = 0, zrob = 0;
    while (Date.now() - t0 < 40000 && zrob < 2) {
      await json(`${HAK}.walka.celuj({ okret: ${id}, lokalny: [${-150 + (n % 6) * 55}, ${(n % 3 - 1) * 60}, 40] })`); n++;
      const t1 = Date.now(); while (Date.now() - t1 < 700) await klatki(3);
      const st = (await json(`${W}.stats()`)).obraz;
      if (st?.zniszczenia?.upusty > 0) {
        if (zrob === 0) { await json(`${HAK}.walka.ogien(false)`); const t2 = Date.now(); while (Date.now() - t2 < 1300) await klatki(2); await para('1-upust-powietrza', { az: 150, kat: 55, zoomW: 0.9 }); }
        else { const t2 = Date.now(); while (Date.now() - t2 < 2200) await klatki(2); await para('2-upust-po-2s', { az: 150, kat: 55, zoomW: 0.9 }); }
        zrob++;
      }
    }
    await json(`${HAK}.walka.ogien(false)`); await json(`${HAK}.walka.celuj(null)`);
    wynik.obraz = (await json(`${W}.stats()`)).obraz; wynik.stan = await stanCelu(); wynik.rdzen = (await json(`${W}.stats()`)).rdzen;
    console.log(`wnWyrwa: ${JSON.stringify(wynik.obraz)}; powietrze ${wynik.stan?.powietrze}`);
    if (!(wynik.obraz?.wyrwa > 0)) { console.log('wnWyrwa: brak wyrwy'); kod = 1; }
  } else if (sc === 'wnStanowisko') {
    // URWANE STANOWISKO: bateria główna w czopy wież po kolei — po jednym kadrze na odmianę zawartości (naboje, ogniwa, rakiety)
    const wieze = await json(`${W}.wieze(${id})`);
    wynik.wieze = wieze.length;
    const odmiany = new Set();
    await json(`${HAK}.walka.ustaw({ grupa: 2 })`); await json(`${HAK}.walka.ogien(true)`);
    for (const rodzaj of [0, 1, 2]) {
      const kand = wieze.filter((q) => q.rodzaj === rodzaj && q.gora > 0);
      for (const q of kand.slice(0, 3)) {
        if (odmiany.has(rodzaj)) break;
        const przed = (await json(`${W}.stats()`)).obraz?.stanowisko || 0;
        await json(`${HAK}.walka.celuj({ okret: ${id}, lokalny: [${q.lokalny[0]}, ${q.lokalny[1]}, ${q.lokalny[2] + 3}] })`);
        const t1 = Date.now();
        while (Date.now() - t1 < 9000) {
          await klatki(3);
          if (((await json(`${W}.stats()`)).obraz?.stanowisko || 0) > przed) {
            odmiany.add(rodzaj);
            await json(`${HAK}.walka.ogien(false)`);
            const t2 = Date.now(); while (Date.now() - t2 < 1100) await klatki(2);
            await para(`${rodzaj + 1}-stanowisko-${['naboje', 'ogniwa', 'rakiety'][rodzaj]}`, { az: 150, kat: 55, zoomW: 0.9 });
            const t3 = Date.now(); while (Date.now() - t3 < 1800) await klatki(2);
            await para(`${rodzaj + 1}b-stanowisko-${['naboje', 'ogniwa', 'rakiety'][rodzaj]}-po-2s`, { az: 150, kat: 55, zoomW: 0.9 });
            await json(`${HAK}.walka.ogien(true)`);
            break;
          }
        }
      }
    }
    await json(`${HAK}.walka.ogien(false)`); await json(`${HAK}.walka.celuj(null)`);
    wynik.odmiany = [...odmiany]; wynik.obraz = (await json(`${W}.stats()`)).obraz;
    console.log(`wnStanowisko: odmiany ${wynik.odmiany} z ${wieze.length} wież; ${JSON.stringify(wynik.obraz)}`);
    if (!odmiany.size) { console.log('wnStanowisko: żadne stanowisko nie zostało urwane'); kod = 1; }
  }
  const s = await json(`${HAK}.stats()`);
  wynik.pipelineSyncPrzyrost = s.pipelineSync - sync0; wynik.bledy = s.bledy.length;
  if (wynik.pipelineSyncPrzyrost > 0) { console.log(`${sc}: pipeline'y sync w scenie: ${wynik.pipelineSyncPrzyrost} ${JSON.stringify(s.pipelineSyncNazwy.slice(-6))}`); kod = 1; }
  await json(`${HAK}.walka.usunOkret(${id})`);
  await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.2 })`);
  return wynik;
}

try {
  if (sceny.some((s) => s !== 'demo')) {
    // TARCZE (przełącznik „Tarcze”, domyślnie włączone): dawne sceny liczą trafienia w PŁYTY — idą z tarczami wyłączonymi
    // (nadpisanie adresem tylko dla narzędzi); scena `tarcze` włącza je sama hakiem, `--tarcze wl` — wszystkie sceny z polami
    const zrzutyFloty = sceny.includes('lampyKadluba') && args.swFlota === '1';
    const zapytanie = [args.query, zrzutyFloty && 'zrzutyFloty=1',
      !/(^|&)tarcze=/.test(String(args.query || '')) ? `tarcze=${args.tarcze === 'wl' ? 'wl' : 'wyl'}` : ''].filter(Boolean).join('&');
    raport.zapytanie = zapytanie;
    await cdp.send('Page.navigate', { url: `${base}/gra.html?ukladPlanet=dzisiejszy&${zapytanie}` });
    raport.gotowoscMs = await gotowosc(HAK);
    const s0 = await json(`${HAK}.stats()`);
    raport.start = s0;
    console.log(`gra gotowa w ${raport.gotowoscMs} ms; czasy ${JSON.stringify(s0.czasy)}; pipeline'y sync ${s0.pipelineSync}; błędy ${s0.bledy.length}`);
    // cień ciał 3D: tryb `sunVisibility()` ustawiony przed pierwszą budową materiałów (inaczej materiał ma dawny graf)
    raport.trybCieniCial = await json(`(async () => (await import('/src/3d/sunShadowMask.js')).trybCieniCial3D())()`);
    if (!raport.trybCieniCial || raport.trybCieniCial.przedTrybem !== 0 || raport.trybCieniCial.tryb3D !== true) {
      console.log(`TRYB CIENIA CIAŁ: ${JSON.stringify(raport.trybCieniCial)} — materiały zbudowane przed ustawieniem trybu`); kod = 1;
    }

    for (const sc of sceny) {
      if (sc === 'start') {
        // ustawienie użytkownika: tarcze włączone (rozruch pól wszystkich okrętów na starcie — kilka slotów od razu)
        await json(`${HAK}.tarcze ? ${HAK}.tarcze.ustaw(true) : null`);
        await czekaj(1500);
        await zrzut('01-kamera40-ziemia-ring');
        raport.sceny.start = await json(`${HAK}.stats()`);
        raport.sceny.startTarcze = await json(`${HAK}.tarcze ? ${HAK}.tarcze.stan() : null`);
        // dalsze sceny liczą trafienia w płyty — tarcze znów wył. (adres `tarcze=wyl`, chyba że `--tarcze wl`)
        if (args.tarcze !== 'wl') await json(`${HAK}.tarcze ? ${HAK}.tarcze.ustaw(false) : null`);
      } else if (sc === 'kamera') {
        // JEDNA kamera: zablokowana → (Alt) wolna bez skoku → obrót → (Alt) płynny powrót do tej samej pozy
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${HAK}.ustaw({ pauza: true })`); await czekaj(300);
        const k0 = (await json(`${HAK}.stats()`)).kamera;
        await zrzut('01b-kamera-zablokowana');
        await alt(); await czekaj(300);
        const k1 = (await json(`${HAK}.stats()`)).kamera;
        await zrzut('01c-kamera-wolna-po-alt');
        const dSkok = roznicaPikseli(readPng(join(out, '01b-kamera-zablokowana.png')), readPng(join(out, '01c-kamera-wolna-po-alt.png')), { x0: 0, y0: 0, x1: W - 1, y1: H - 140 });
        const skokPozy = Math.hypot(k1.pozycja[0] - k0.pozycja[0], k1.pozycja[1] - k0.pozycja[1], k1.pozycja[2] - k0.pozycja[2]);
        await json(`${HAK}.kamera({ az: 55, kat: 70 })`); await czekaj(400);
        await zrzut('01d-kamera-wolna-obrot');
        await alt(); await czekaj(220);
        const kM = (await json(`${HAK}.stats()`)).kamera;
        await zrzut('01e-kamera-powrot-w-trakcie');
        await czekaj(900);
        const k2 = (await json(`${HAK}.stats()`)).kamera;
        await zrzut('01f-kamera-po-powrocie');
        const roznicaPowrotu = Math.hypot(k2.pozycja[0] - k0.pozycja[0], k2.pozycja[1] - k0.pozycja[1], k2.pozycja[2] - k0.pozycja[2]);
        await json(`${HAK}.ustaw({ pauza: false })`);
        raport.sceny.kamera = { start: k0, poAlt: k1, wTrakcie: kM, poPowrocie: k2, skokPozyPoAlt: skokPozy, pikseleSkokuPoAlt: dSkok, roznicaPozyPoPowrocie: roznicaPowrotu };
        const ok = k0.stan === 'zablokowana' && k1.stan === 'wolna' && skokPozy < 1e-6 && kM.stan === 'powrot' && k2.stan === 'zablokowana' && roznicaPowrotu < 1e-3;
        if (!ok) { console.log(`KAMERA: ${JSON.stringify({ k0: k0.stan, k1: k1.stan, skokPozy, kM: kM.stan, k2: k2.stan, roznicaPowrotu })}`); kod = 1; }
        console.log(`kamera: start ${k0.stan}, po Alt ${k1.stan} (skok pozy ${skokPozy.toExponential(1)} j., pikseli zmienionych ${dSkok.pikseleRoznicy}), w trakcie ${kM.stan}, po powrocie ${k2.stan} (różnica pozy ${roznicaPowrotu.toExponential(1)} j.); near ${k0.near} / far ${k0.far}`);
      } else if (sc === 'wolna') {
        // ku Ziemi (start leży po stronie Słońca — Ziemia na południowym wschodzie): okręty, ring i planeta w jednym kadrze
        await json(`${HAK}.kamera({ tryb: 'wolna', az: -160, kat: 70, zoom: 0.14 })`);
        await czekaj(800);
        await zrzut('02-wolna-kamera');
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 70, kat: 80, zoom: 0.25 })`);
        await czekaj(600);
        await zrzut('02b-wolna-kamera-z-boku');
        await json(`${HAK}.kamera({ tryb: 'zablokowana' })`);
        raport.sceny.wolna = (await json(`${HAK}.stats()`)).kamera;
      } else if (sc === 'taran') {
        await json(`${HAK}.reset()`); await czekaj(400);
        raport.sceny.taranWynik = await json(`${HAK}.taran(300, 'prawa')`);
        await czekaj(700);
        await zrzut('03-taran-w-toku');
        await czekaj(1500);
        await zrzut('03b-taran-po');
        const st = await json(`${HAK}.stats()`);
        raport.sceny.taran = { kukly: st.fizyka.kukly, gracz: st.fizyka.gracz, krokMaxMs: st.fizyka.krokMaxMs };
      } else if (sc === 'ostrzal') {
        await json(`${HAK}.reset()`); await czekaj(400);
        const strzaly = [];
        for (const [b, dx, dy] of [['ciezka', 0, 0], ['ciezka', 120, 20], ['rakieta', -150, 0], ['ciezka', 260, -30], ['rakieta', 60, 40]]) {
          strzaly.push(await json(`${HAK}.strzal('${b}', { cel: 'bellator', dx: ${dx}, dy: ${dy}, kierunek: [0.15, 0.55, -0.82] })`));
          await klatki(6);
        }
        for (let i = 0; i < 12; i++) { strzaly.push(await json(`${HAK}.strzal('lekka', { cel: 'frachtowiec', dx: ${-200 + i * 35}, dy: 0, kierunek: [0, 0.6, -0.8] })`)); await klatki(2); }
        await czekaj(2500);
        await zrzut('04-kukly-po-ostrzale');
        // z bliska: wolna kamera nad pierwszą kukłą (cel kamery przesunięty od gracza do kukły)
        const g0 = (await json(`${HAK}.stats()`)).fizyka;
        const bp = g0.kukly[0].pozycja, gp = g0.gracz.pozycja;
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 15, kat: 50, zoom: 0.6, przes: [${bp[0] - gp[0]}, ${bp[1] - gp[1]}, ${bp[2] - gp[2]}] })`);
        await czekaj(500);
        await zrzut('04b-bellator-po-ostrzale-z-bliska');
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`);
        raport.sceny.ostrzal = { strzaly, kukly: (await json(`${HAK}.stats()`)).fizyka.kukly };
      } else if (sc === 'mars') {
        // --query okretGracza=supercapital-mars. Pierwsze strzały od rzeczywistych klawiszy i LPM.
        const W = HAK + '.walka';
        const kadr = async (az, kat, y, zoom) => {
          await json(`${HAK}.kamera({tryb:'wolna',az:${az},kat:${kat},przes:[0,${y},0],zoom:${zoom}})`);
          await klatki(5);
        };
        const doStanu = warunek => json(`(async () => {
          const gra=${HAK}, start=performance.now(), t0=gra.stats().fizyka.czas;
          gra.ustaw({pauza:false});
          for (;;) {
            const s=gra.walka.superbron(), f=gra.walka.stats().fx, t=gra.stats().fizyka.czas-t0;
            if (${warunek}) break;
            if (performance.now()-start>20000 || t>8 || (s.nr && s.wynik!=='ok')) throw Error(JSON.stringify({s,f}));
            await new Promise(requestAnimationFrame);
          }
          gra.ustaw({pauza:true}); await gra.runFrames(4); return gra.walka.superbron();
        })()`);
        for (const o of await json(`${W}.okrety()`)) if (!o.gracz) await json(`${W}.usunOkret(${o.id})`);
        // Poza portem i jego zabudową, z całym polem ostrzału na tle nieba.
        await json(`${HAK}.ustawGracza('-',-210000,-60000,0,Math.PI/2)`);
        await klatki(10);
        const g = (await json(`${W}.okrety()`)).find(o=>o.gracz);
        if (g.model !== 'supercapital-mars') throw Error('Wybierz Marsa przez --query okretGracza=supercapital-mars');
        await json(`${W}.ustawAuto(1,false)`); await json(`${W}.ustawAuto(2,false)`);
        const [x,y,z] = g.pozycja, cel = [x,y+3600,z];
        const id = await json(`${W}.dodajOkret('atlas',{x:${x},y:${y+3600},z:${z},kurs:0,strona:'piraci',ai:false})`);
        await json("document.body.classList.add('bez-hud')");
        await kadr(60,40,0,0.76); await zrzut('mars-kadlub');
        await kadr(65,132,0,0.79); await zrzut('mars-dno');
        await json("document.body.classList.remove('bez-hud')");
        await kadr(0,55,1760,0.21);
        const p = await json(`${HAK}.bomby.rzut(${cel})`);
        const mysz = (type,buttons) => cdp.send('Input.dispatchMouseEvent',{type,x:Math.round(p.x),y:Math.round(p.y),
          button:type==='mouseMoved'?'none':'left',buttons,clickCount:type==='mouseMoved'?0:1});
        await mysz('mouseMoved',0); await klawisz('Digit4'); await klatki(3); await zrzut('mars-celownik');
        await mysz('mousePressed',1); await mysz('mouseReleased',0);
        const lad = await doStanu("s.faza==='ladowanie' && s.u>=0.82");
        if (lad.celId !== id) throw Error('Deimos nie trafił kursorem w Atlasa '+JSON.stringify(lad));
        await json("document.body.classList.add('bez-hud')");
        await kadr(139,84,676,2.7); await zrzut('mars-ladowanie');
        await kadr(74,38,790,0.82);
        await doStanu('s.pary>=1 && t>0.04'); await zrzut('mars-wylot');
        await kadr(83,48,1670,0.30);
        await doStanu('s.pary===2 && t>0.35'); await zrzut('mars-deimos');
        await kadr(52,30,3600,0.9);
        const koniec = await doStanu('s.pary===4 && t>0.78'); await zrzut('mars-trafienie');
        await json(`${HAK}.ustaw({pauza:false})`); await json(`${W}.usunOkret(${id})`);
        const drugi = await json(`${W}.dodajOkret('atlas',{x:${x},y:${y+3200},z:${z},kurs:0,strona:'piraci',ai:false})`);
        await kadr(76,51,1480,0.33);
        await json(`${W}.celuj({okret:${drugi},lokalny:[0,0,0]})`);
        await json(`${W}.ogien(true)`);
        await doStanu('f.strzalyBroni.mars_phobos>0'); await zrzut('mars-phobos');
        await doStanu('f.strzalyBroni.mars_valkyrie>0 && t>0.29'); await zrzut('mars-valkyrie');
        await json(`${W}.ogien(false)`);
        await json(`${W}.wskaz(${drugi})`); await doStanu('t>0.15');
        await json(`${W}.salwa()`); await doStanu('f.rozdzialy>0 && t>0.15');
        await zrzut('mars-hydra'); await doStanu('t>0.27'); await zrzut('mars-mikrorakiety');
        await json(`${W}.salwaOkretu(${drugi},${g.id})`); await kadr(65,49,540,0.68);
        await doStanu('f.strzalyBroni.mars_pd>0 || t>4'); await zrzut('mars-obrona');
        await doStanu('t>1');
        const fx = await json(`${W}.stats().fx`);
        const typy = ['mars_phobos','mars_valkyrie','mars_flak','mars_pd','mars_hydra'];
        if (fx.strzalyBroni.mars_deimos !== 8 || typy.some(k=>!fx.strzalyBroni[k]) || !fx.rozdzialy || fx.bledyFx || fx.trafieniaWlasne)
          throw Error('Uzbrojenie Marsa '+JSON.stringify(fx));
        raport.sceny[sc] = {g, lad, koniec, fx};
        await json("document.body.classList.remove('bez-hud')");
        await json(`${HAK}.ustaw({pauza:false})`);
      } else if (sc === 'aquila') {
        // Supercapital Terra Novy jako okręt gracza (`--query okretGracza=supercapital-tn`): kadłub z kilku stron, silniki
        // pod ciągiem, wieże z bliska, ogień wszystkich grup, poziomy detalu i obok niego Atlas z Marsem w jednej skali.
        const W = HAK + '.walka';
        const kadr = async (nazwa, az, kat, przes, zoom) => {
          await json(`${HAK}.kamera({tryb:'wolna',az:${az},kat:${kat},przes:[${przes}],zoom:${zoom}})`);
          await klatki(6); await zrzut(nazwa);
        };
        const biegnij = async (s) => {
          const t0 = await json(`${HAK}.stats().fizyka.czas`), w0 = Date.now();
          await json(`${HAK}.ustaw({pauza:false})`);
          while (await json(`${HAK}.stats().fizyka.czas`) < t0 + s) { if (Date.now() - w0 > 60000) throw Error('aquila: fizyka stoi'); await klatki(3); }
          await json(`${HAK}.ustaw({pauza:true})`); await klatki(4);
        };
        const gracz = async () => (await json(`${W}.okrety()`)).find((o) => o.gracz);
        for (const o of await json(`${W}.okrety()`)) if (!o.gracz) await json(`${W}.usunOkret(${o.id})`);
        await json(`${HAK}.ustawGracza('-',-210000,-60000,0,Math.PI/2)`);
        await klatki(10);
        let g = await gracz();
        if (g.model !== 'supercapital-tn') throw Error('Wybierz okręt przez --query okretGracza=supercapital-tn');
        const wynik = raport.sceny[sc] = { model: g.model };
        await biegnij(0.5);
        await zrzut('aquila-01-gra');
        await json("document.body.classList.add('bez-hud')");
        // dziób na północ (+Y), lewa burta na zachód: az 0 — od rufy, 180 — od dziobu
        await kadr('aquila-02-dziob', 212, 62, [0, 60, 0], 0.72);
        await kadr('aquila-03-przod', 176, 78, [0, 120, 0], 0.9);
        await kadr('aquila-04-burta', 90, 82, [0, 60, 0], 0.72);
        await kadr('aquila-05-gora', 0, 2, [0, 90, 0], 0.62);
        await kadr('aquila-06-spod', 215, 128, [0, 60, 0], 0.72);
        await kadr('aquila-07-reaktor', 205, 48, [0, 210, 20], 2.1);
        await kadr('aquila-08-wieze', 200, 60, [-184, 50, 80], 4.2);
        await kadr('aquila-08-kula', 218, 66, [-184, 34, 84], 9);
        await kadr('aquila-08-kula-tyl', 40, 52, [-184, 0, 80], 6);
        await kadr('aquila-09-biodro', 330, 55, [-170, -330, 70], 2.6);
        await json(`${HAK}.ustaw({ klawisze: ['KeyW'] })`);
        await biegnij(2.2);
        await kadr('aquila-10-rufa-ciag', 28, 66, [0, -180, 0], 0.72);
        await kadr('aquila-11-dysze', 12, 74, [0, -620, 0], 1.9);
        // dysze manewrowe (skośne, prostopadłe do poszycia): F — górne, R — dolne, A — boczne na skos; potem z bliska bez ciągu
        for (const [nazwa, klawisz, az, kat, przes, zoom] of [['18-dysze-gorne', 'KeyF', 200, 62, [0, 60, 60], 0.85],
          ['19-dysze-dolne', 'KeyR', 215, 118, [0, 60, -60], 0.85], ['20-dysze-boczne', 'KeyA', 0, 24, [0, 60, 0], 0.72], ['21-dysza-barku', 'KeyF', 235, 48, [-225, 231, 45], 5]]) {
          await json(`${HAK}.ustaw({ klawisze: ['${klawisz}'] })`);
          await biegnij(0.8);
          await kadr(`aquila-${nazwa}`, az, kat, przes, zoom);
        }
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        await json(`${HAK}.ustawGracza('-',-210000,-60000,0,Math.PI/2)`); await biegnij(1);
        g = await gracz();
        for (const [nazwa, az, kat, przes, zoom] of [['22-bark', 215, 42, [-232, 216, 30], 4.6], ['23-nasada-skrzydla', 303, 84, [-305, 210, -44], 5], ['24-burta-rufy', 276, 62, [-234, -501, 9], 5]]) await kadr(`aquila-${nazwa}`, az, kat, przes, zoom);
        for (const [nazwa, zoom] of [['pol', 0.16], ['lod1', 0.06], ['lod2', 0.03]]) await kadr(`aquila-12-${nazwa}`, 212, 55, [0, 0, 0], zoom);
        // ogień: Bellator prosto przed dziobem (obie kule laserowe muszą go sięgać), ładowanie, wiązka na celu, potem salwa rakiet
        const [x, y, z] = g.pozycja;
        const id = await json(`${W}.dodajOkret('bellator',{x:${x},y:${y + 2900},z:${z + 60},kurs:0,strona:'piraci',ai:false})`);
        await json(`${W}.ustawAuto(1,false)`); await json(`${W}.ustawAuto(2,false)`);
        await json(`${W}.celuj({okret:${id},lokalny:[0,0,0]})`);
        const strzaly = async (b) => ((await json(`${W}.stats().fx`))?.strzalyBroni || {})[b] || 0;
        const poStrzale = async (grupa, b, ile) => {
          await json(`${W}.ustaw({grupa:${grupa}})`);
          const n0 = await strzaly(b), w0 = Date.now();
          await json(`${W}.ogien(true)`); await json(`${HAK}.ustaw({pauza:false})`);
          while (await strzaly(b) < n0 + ile) { if (Date.now() - w0 > 20000) throw Error(`aquila: ${b} nie strzela`); await klatki(1); }
          await json(`${HAK}.ustaw({pauza:true})`); await json(`${W}.ogien(false)`);
        };
        const wLadowaniu = async (ile) => json(`(async () => {
          const gra = ${HAK}, t0 = performance.now();
          gra.walka.ustaw({ grupa: 2 }); gra.walka.ogien(true); gra.ustaw({ pauza: false });
          while (!((gra.walka.ladowania?.(${g.id}) || []).some((u) => u > ${ile}))) {
            if (performance.now() - t0 > 20000) throw Error('aquila: kula się nie ładuje');
            await new Promise(requestAnimationFrame);
          }
          gra.ustaw({ pauza: true });
        })()`);
        await wLadowaniu(0.7);
        await kadr('aquila-13-ladowanie', 218, 66, [-184, 34, 84], 7);
        await poStrzale(2, 'tn_orbis', 12);
        await kadr('aquila-13-ogien-glowny', 205, 58, [-60, 60, 40], 1.05);
        await kadr('aquila-13-wiazka-kula', 232, 62, [-184, 60, 84], 5);
        await kadr('aquila-13-wiazka-cel', 150, 62, [-40, 2830, 70], 1.6);
        await kadr('aquila-13-wiazka-daleko', 180, 40, [0, 1400, 40], 0.24);
        await biegnij(1.2);
        if (await strzaly('tn_orbis') < 22) { console.log(`aquila: tylko ${await strzaly('tn_orbis')} impulsów lasera, powinny strzelać obie kule`); kod = 1; }
        await kadr('aquila-13-po-strzale', 150, 62, [-40, 2830, 70], 1.6);
        // małe kule: cel z lewej burty, bo prosto przed dziób sięga tylko jedna; klatka, w której bije kilka naraz
        const bok = await json(`${W}.dodajOkret('bellator',{x:${x - 2300},y:${y + 900},z:${z + 160},kurs:${Math.PI / 2},strona:'piraci',ai:false})`);
        await json(`${W}.celuj({okret:${bok},lokalny:[0,0,0]})`);
        await poStrzale(1, 'tn_orbis_m', 8);
        await json(`(async () => {
          const gra = ${HAK}, t0 = performance.now(), H = [], ile = () => gra.walka.stats().fx.strzalyBroni.tn_orbis_m;
          gra.walka.ogien(true); gra.ustaw({ pauza: false });
          for (;;) {
            await new Promise(requestAnimationFrame);
            const c = gra.stats().fizyka.czas; H.push([c, ile()]);
            while (H[0][0] < c - 0.07) H.shift();
            if (H[H.length - 1][1] - H[0][1] >= 3 || performance.now() - t0 > 15000) break;
          }
          gra.ustaw({ pauza: true }); gra.walka.ogien(false);
        })()`);
        await kadr('aquila-14-ogien-baterii', 30, 52, [-700, 100, 60], 0.62);
        await kadr('aquila-14-male-kule', 322, 58, [-190, -330, 70], 2.3);
        await kadr('aquila-14-male-cel', 60, 60, [-2240, 860, 150], 1.6);
        await json(`${W}.usunOkret(${bok})`);
        await json(`${W}.celuj({okret:${id},lokalny:[0,0,0]})`);
        await json(`${W}.wskaz(${id})`); await biegnij(0.15);
        await json(`${W}.salwa()`); await biegnij(0.7);
        await kadr('aquila-15-rakiety', 330, 60, [0, -100, 60], 0.95);
        wynik.fx = await json(`${W}.stats().fx`);
        await json(`${W}.usunOkret(${id})`);
        // skala i jasność obok starszych okrętów
        await json(`${W}.dodajOkret('atlas',{x:${x + 900},y:${y},z:${z},kurs:${Math.PI / 2},strona:'tn',ai:false})`);
        await json(`${W}.dodajOkret('supercapital-mars',{x:${x - 900},y:${y},z:${z},kurs:${Math.PI / 2},strona:'tn',ai:false})`);
        await klatki(20);
        await kadr('aquila-16-obok', 200, 52, [0, 60, 0], 0.4);
        await json("document.body.classList.remove('bez-hud')");
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.42 })`);
        await json(`${HAK}.ustaw({pauza:false})`); await czekaj(1500);
        const s = await json(`${HAK}.stats()`);
        wynik.klatka = s.klatka; wynik.krokMs = s.fizyka.krokMs; wynik.pipelineSync = s.pipelineSync;
        await zrzut('aquila-17-gra-razem');
        const bron = wynik.fx?.strzalyBroni || {};
        if (['tn_orbis', 'tn_orbis_m'].some((k) => !bron[k])) { console.log(`aquila: brak strzałów ${JSON.stringify(bron)}`); kod = 1; }
        console.log(`aquila: strzały ${JSON.stringify(bron)}; klatka ${JSON.stringify(s.klatka)}; krok ${s.fizyka.krokMs} ms`);
      } else if (sc === 'augusta') {
        // Superkapitał Terra Novy jako okręt gracza (`--query okretGracza=augusta-tn`), 5,3 km: kadłub, dwa reaktory, silniki, dysze
        // manewrowe, wielka kula, salwa rakiet energetycznych z energią z reaktora i skala obok Aquili, Marsa i Atlasa.
        const W = HAK + '.walka';
        const kadr = async (nazwa, az, kat, przes, zoom) => {
          await json(`${HAK}.kamera({tryb:'wolna',az:${az},kat:${kat},przes:[${przes}],zoom:${zoom}})`);
          await klatki(6); await zrzut(nazwa);
        };
        const biegnij = async (s) => {
          const t0 = await json(`${HAK}.stats().fizyka.czas`), w0 = Date.now();
          await json(`${HAK}.ustaw({pauza:false})`);
          while (await json(`${HAK}.stats().fizyka.czas`) < t0 + s) { if (Date.now() - w0 > 60000) throw Error('augusta: fizyka stoi'); await klatki(3); }
          await json(`${HAK}.ustaw({pauza:true})`); await klatki(4);
        };
        const strzaly = async (b) => ((await json(`${W}.stats().fx`))?.strzalyBroni || {})[b] || 0;
        /** Gra biegnie, aż warunek na stronie (`warunek(gra)`) będzie prawdziwy, i staje w tej samej klatce. */
        const doChwili = async (co, warunek, przed = '') => json(`(async () => {
          const gra = ${HAK}, t0 = performance.now(); ${przed} gra.ustaw({ pauza: false });
          while (!(${warunek})) { if (performance.now() - t0 > 30000) throw Error('augusta: ${co}'); await new Promise(requestAnimationFrame); }
          gra.ustaw({ pauza: true });
        })()`);
        await biegnij(1); await zrzut('augusta-00-start');       // tak widzi ją gracz zaraz po wczytaniu
        for (const o of await json(`${W}.okrety()`)) if (!o.gracz) await json(`${W}.usunOkret(${o.id})`);
        await json(`${HAK}.ustawGracza('-',-210000,-60000,0,Math.PI/2)`);
        await klatki(10);
        let g = (await json(`${W}.okrety()`)).find((o) => o.gracz);
        if (g.model !== 'augusta-tn') throw Error('Wybierz okręt przez --query okretGracza=augusta-tn');
        const wynik = raport.sceny[sc] = { model: g.model, zasoby: [await json(`${W}.zasoby()`)] };
        await biegnij(0.5);
        await zrzut('augusta-01-gra');
        await json("document.body.classList.add('bez-hud')");
        // dziób na północ (+Y), lewa burta na zachód: az 0 — od rufy, 180 — od dziobu
        await kadr('augusta-02-dziob', 212, 62, [0, 180, 0], 0.24);
        await kadr('augusta-03-przod', 176, 78, [0, 360, 0], 0.3);
        await kadr('augusta-04-burta', 90, 82, [0, 180, 0], 0.24);
        await kadr('augusta-05-gora', 0, 2, [0, 400, 0], 0.2);
        await kadr('augusta-06-spod', 215, 128, [0, 180, 0], 0.24);
        await kadr('augusta-07-reaktory', 205, 44, [0, 640, 40], 0.62);
        await kadr('augusta-08-wielka-kula', 214, 62, [0, 2060, 200], 1.7);
        await kadr('augusta-08-cytadela', 230, 58, [0, -300, 400], 0.8);
        await kadr('augusta-09-burta-blisko', 285, 66, [-900, 300, 40], 1.6);
        await json(`${HAK}.ustaw({ klawisze: ['KeyW'] })`);
        await biegnij(2.5);
        await kadr('augusta-10-rufa-ciag', 28, 66, [0, -540, 0], 0.24);
        await kadr('augusta-11-dysze', 12, 74, [0, -1700, 0], 0.55);
        for (const [nazwa, klawisz, az, kat, przes, zoom] of [['18-dysze-gorne', 'KeyF', 200, 62, [0, 180, 60], 0.27], ['19-dysze-dolne', 'KeyR', 215, 118, [0, 180, -60], 0.27], ['20-dysze-boczne', 'KeyA', 0, 24, [0, 180, 0], 0.24]]) {
          await json(`${HAK}.ustaw({ klawisze: ['${klawisz}'] })`);
          await biegnij(0.8);
          await kadr(`augusta-${nazwa}`, az, kat, przes, zoom);
        }
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        await json(`${HAK}.ustawGracza('-',-210000,-60000,0,Math.PI/2)`); await biegnij(1);
        g = (await json(`${W}.okrety()`)).find((o) => o.gracz);
        for (const [nazwa, zoom] of [['pol', 0.1], ['lod1', 0.045], ['lod2', 0.02]]) await kadr(`augusta-12-${nazwa}`, 212, 55, [0, 0, 0], zoom);
        // ogień: Iron Skull prosto przed dziobem, ładowanie wielkich kul, wiązki, potem salwa rakiet energetycznych
        const [x, y, z] = g.pozycja;
        const id = await json(`${W}.dodajOkret('iron-skull',{x:${x + 300},y:${y + 7600},z:${z + 160},kurs:0.4,strona:'piraci',ai:false})`);
        await json(`${W}.ustawAuto(1,false)`); await json(`${W}.ustawAuto(2,false)`);
        await json(`${W}.celuj({okret:${id},lokalny:[0,0,0]})`);
        await doChwili('wielka kula się nie ładuje', `(gra.walka.ladowania?.(${g.id}) || []).some((u) => u > 0.75)`, 'gra.walka.ustaw({ grupa: 2 }); gra.walka.ogien(true);');
        await kadr('augusta-13-ladowanie', 214, 62, [0, 2060, 200], 1.5);
        await doChwili('wielka kula nie strzela', '(gra.walka.stats().fx.strzalyBroni.tn_orbis_g || 0) >= 24');
        wynik.zasoby.push(await json(`${W}.zasoby()`));
        await kadr('augusta-13-wiazki', 205, 60, [0, 1500, 100], 0.3);
        await kadr('augusta-13-wiazka-kula', 226, 64, [0, 2060, 200], 1.5);
        await kadr('augusta-13-wiazki-cel', 160, 62, [300, 7600, 160], 1.1);
        await kadr('augusta-13-wiazki-calosc', 60, 62, [0, 3600, 100], 0.12);
        await json(`${W}.ogien(false)`); await biegnij(2);
        await json(`${W}.wskaz(${id})`); await biegnij(0.1);
        const f0 = await strzaly('tn_fulmen');
        await json(`${W}.salwa()`);
        await doChwili('Fulmeny nie wyszły', `(gra.walka.stats().fx.strzalyBroni.tn_fulmen || 0) >= ${f0 + 70}`);
        wynik.zasoby.push(await json(`${W}.zasoby()`));
        await kadr('augusta-14-salwa-start', 215, 58, [0, 500, 200], 0.34);
        await kadr('augusta-14-salwa-komory', 235, 62, [-120, 900, 260], 1.5);
        await biegnij(0.55);
        await kadr('augusta-14-salwa-lot', 230, 62, [0, 1600, 500], 0.3);
        // grot z bliska: kamera przy rakiecie, która leci najdalej z przodu
        const rak = await json(`(() => { const w = ${HAK}.walka.pociski?.() || []; return w; })()`);
        if (rak.length) { const r = rak.sort((a, b) => b.y - a.y)[Math.min(3, rak.length - 1)]; await kadr('augusta-14-grot', 236, 66, [r.x - x, r.y - y, r.z - z], 3.4); }
        const maly = rak.filter((r) => r.id === 'tn_fulmen');
        if (maly.length) { const r = maly[Math.min(5, maly.length - 1)]; await kadr('augusta-14-grot-maly', 236, 66, [r.x - x, r.y - y, r.z - z], 7); }
        await doChwili('Fulmeny nie trafiają', `(gra.walka.stats().fx.rakietyOkretow?.[${id}] || 0) >= 6`);
        await kadr('augusta-14-trafienia', 160, 62, [300, 7600, 160], 1.1);
        await kadr('augusta-14-salwa-cel', 205, 58, [200, 6400, 260], 0.36);
        await biegnij(0.3);
        await kadr('augusta-14-po-salwie', 160, 62, [300, 7600, 160], 1.1);
        wynik.fx = await json(`${W}.stats().fx`);
        await json(`${W}.usunOkret(${id})`);
        // tarcze: jej groty rozbryzgują się na polu Iron Skulla, a salwa Hydry na jej własnym
        await json(`${HAK}.tarcze.ustaw(true)`); await biegnij(4);
        const wrog = await json(`${W}.dodajOkret('iron-skull',{x:${x + 300},y:${y + 6400},z:${z + 160},kurs:0.4,strona:'piraci',ai:false})`);
        const mars = await json(`${W}.dodajOkret('supercapital-mars',{x:${x - 2400},y:${y + 5200},z:${z + 260},kurs:-0.9,strona:'piraci',ai:false})`);
        await biegnij(4);
        await json(`${W}.wskaz(${wrog})`); await json(`${W}.salwaOkretu(${mars}, ${g.id})`); await json(`${W}.salwa()`);
        await biegnij(2.5);
        await kadr('augusta-15-pole-wroga', 160, 62, [300, 6400, 160], 1.3);
        await biegnij(0.5);
        await kadr('augusta-15-pole-wroga-2', 160, 62, [300, 6400, 160], 1.3);
        await biegnij(0.8);
        await kadr('augusta-15-wlasne-pole', 235, 60, [0, 700, 100], 0.26);
        wynik.fxTarcz = await json(`${W}.stats().fx`);
        for (const q of [wrog, mars]) await json(`${W}.usunOkret(${q})`);
        // skala: dotychczasowe wielkie okręty obok
        for (const [m, dx, dy] of [['atlas', 2300, 700], ['supercapital-mars', -2300, 700], ['supercapital-tn', 2300, -1600], ['bellator', -2100, -1200]])
          await json(`${W}.dodajOkret('${m}',{x:${x + dx},y:${y + dy},z:${z},kurs:${Math.PI / 2},strona:'tn',ai:false})`);
        await klatki(20);
        await kadr('augusta-16-skala', 200, 46, [0, 180, 0], 0.17);
        await json("document.body.classList.remove('bez-hud')");
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.17 })`);
        await json(`${HAK}.ustaw({pauza:false})`); await czekaj(1500);
        const s = await json(`${HAK}.stats()`);
        wynik.klatka = s.klatka; wynik.krokMs = s.fizyka.krokMs; wynik.pipelineSync = s.pipelineSync;
        await zrzut('augusta-17-gra-razem');
        const bron = wynik.fx?.strzalyBroni || {};
        if (['tn_orbis_g', 'tn_orbis', 'tn_fulmen', 'tn_fulmen_t'].some((k) => !bron[k])) { console.log(`augusta: brak strzałów ${JSON.stringify(bron)}`); kod = 1; }
        const [e0, , e2] = wynik.zasoby;        // wiązki reaktor odrabia, zanim zdjęcie powstanie, więc liczy się pobór salwy
        if (!e0?.wl || !(e2.energia < e0.energia) || e2.salwy[1] !== -1) { console.log(`augusta: energia ${JSON.stringify(wynik.zasoby)}`); kod = 1; }
        if (wynik.fx?.trafieniaWlasne) { console.log(`augusta: ${wynik.fx.trafieniaWlasne} trafień we własny kadłub`); kod = 1; }
        console.log(`augusta: strzały ${JSON.stringify(bron)}; energia ${Math.round(e0.energia)} → ${Math.round(e2.energia)}; klatka ${JSON.stringify(s.klatka)}; krok ${s.fizyka.krokMs} ms`);
      } else if (sc === 'olimp') {
        // Superkapitał Marsa jako okręt gracza (`--query "okretGracza=olimp-mars&superkapitalBitwy=oba"`), 5,3 km: kadłub, silniki, dysze
        // manewrowe, superlaser od klawisza 8 i kliknięcia (tarcza zatrzymuje wiązkę, goła burta daje się przewiercić), salwy i skala.
        const W = HAK + '.walka';
        const kadr = async (nazwa, az, kat, przes, zoom) => {
          await json(`${HAK}.kamera({tryb:'wolna',az:${az},kat:${kat},przes:[${przes}],zoom:${zoom}})`);
          await klatki(6); await zrzut(nazwa);
        };
        /** Gra biegnie, aż warunek na stronie będzie prawdziwy (`s` — stan superlasera, `t` — sekundy fizyki od startu), i staje w tej samej klatce. */
        const doChwili = async (co, warunek, przed = '') => json(`(async () => {
          const gra = ${HAK}, w0 = performance.now(), t0 = gra.stats().fizyka.czas; ${przed} gra.ustaw({ pauza: false });
          for (;;) {
            const s = gra.walka.superlaser(), t = gra.stats().fizyka.czas - t0;
            if (${warunek}) break;
            if (performance.now() - w0 > 40000) throw Error('olimp: ${co} ' + JSON.stringify(s));
            await new Promise(requestAnimationFrame);
          }
          gra.ustaw({ pauza: true }); return gra.walka.superlaser();
        })()`);
        const biegnij = (sek) => doChwili('fizyka stoi', `t >= ${sek}`);
        const wPustke = async () => {
          for (const o of await json(`${W}.okrety()`)) if (!o.gracz) await json(`${W}.usunOkret(${o.id})`);
          await json(`${HAK}.ustawGracza('-',-210000,-60000,0,Math.PI/2)`); await biegnij(0.5);
          return (await json(`${W}.okrety()`)).find((o) => o.gracz);
        };
        await biegnij(1); await zrzut('olimp-00-start');         // tak widzi go gracz zaraz po wczytaniu
        let g = await wPustke();
        if (g.model !== 'olimp-mars') throw Error('Wybierz okręt przez --query "okretGracza=olimp-mars&superkapitalBitwy=oba"');
        const wynik = raport.sceny[sc] = { model: g.model, wieze: g.wieze };
        await zrzut('olimp-01-gra');
        await json("document.body.classList.add('bez-hud')");
        // dziób na północ (+Y), lewa burta na zachód: az 0 — od rufy, 180 — od dziobu
        for (const [nazwa, ...k] of [['02-dziob', 212, 62, [0, 180, 0], 0.24], ['03-przod', 176, 78, [0, 360, 0], 0.3], ['04-burta', 90, 82, [0, 180, 0], 0.24],
          ['05-gora', 0, 2, [0, 200, 0], 0.2], ['06-spod', 215, 128, [0, 180, 0], 0.24], ['07-wieza', 222, 62, [0, -1200, 620], 0.75], ['08-kanal', 196, 40, [0, 1300, 60], 0.62],
          ['09-czterolufowe', 214, 58, [-480, 720, 300], 1.1], ['09-burta-blisko', 285, 66, [-1000, 430, 40], 0.9], ['10-paszcza', 172, 74, [0, 2560, 0], 1.7],
          ['10-przod', 180, 86, [0, 2500, 20], 0.7]]) await kadr(`olimp-${nazwa}`, ...k);
        await json(`${HAK}.ustaw({ klawisze: ['KeyW'] })`); await biegnij(2.5);
        await kadr('olimp-11-rufa-ciag', 28, 66, [0, -540, 0], 0.24);
        await kadr('olimp-11-dysze', 14, 74, [0, -2300, 0], 0.6);
        for (const [nazwa, klawisz, az, kat, przes, zoom] of [['12-dysze-gorne', 'KeyF', 200, 62, [0, 180, 60], 0.27], ['12-dysze-dolne', 'KeyR', 215, 118, [0, 180, -60], 0.27], ['12-dysze-boczne', 'KeyA', 0, 24, [0, 180, 0], 0.24]]) {
          await json(`${HAK}.ustaw({ klawisze: ['${klawisz}'] })`); await biegnij(0.8); await kadr(`olimp-${nazwa}`, az, kat, przes, zoom);
        }
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        g = await wPustke();
        for (const [nazwa, zoom] of [['pol', 0.1], ['lod1', 0.045], ['lod2', 0.02]]) await kadr(`olimp-13-${nazwa}`, 212, 55, [0, 0, 0], zoom);
        // superlaser: cel bokiem przed dziobem, klawisz 8 i lewy przycisk na kadłubie, jak gracz
        const strzal = async (nazwa, tarcze) => {
          await json(`${HAK}.tarcze.ustaw(${tarcze})`); await json(`${W}.ustawAuto(1,false)`); await json(`${W}.ustawAuto(2,false)`);
          const [x, y, z] = g.pozycja, id = await json(`${W}.dodajOkret('augusta-tn',{x:${x},y:${y + 7600},z:${z},kurs:0,strona:'piraci',ai:false})`);
          await biegnij(tarcze ? 4 : 0.5);
          await json("document.body.classList.remove('bez-hud')");
          await json(`${HAK}.kamera({tryb:'wolna',az:0,kat:52,przes:[0,3600,0],zoom:0.12})`); await klatki(6);
          const p = await json(`(() => { const b = ${HAK}.bomby, p = b.rzut(${x},${y + 7600},${z});
            for (const dy of [0,4,-4,9,-9,16,-16]) for (const dx of [0,6,-6,14,-14]) { const a = Math.round(p.x + dx), c = Math.round(p.y + dy); if (b.celPod(a, c)?.okret === ${id}) return { x: a, y: c }; }
            throw Error('olimp: kursor omija cel ' + JSON.stringify(p)); })()`);
          const mysz = (type, buttons) => cdp.send('Input.dispatchMouseEvent', { type, ...p, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
          await json(`${HAK}.ustaw({pauza:false})`);              // w pauzie gra nie przyjmuje celowania
          await mysz('mouseMoved', 0); await klawisz('Digit8'); await klatki(3); await zrzut(`olimp-${nazwa}-0-celownik`);
          await mysz('mousePressed', 1); await mysz('mouseReleased', 0);
          const lad = await doChwili('superlaser się nie ładuje', "s.faza === 'ladowanie' && s.u >= 0.45");
          if (lad.celId !== id) throw Error('olimp: superlaser nie trafił kursorem w cel ' + JSON.stringify(lad));
          await zrzut(`olimp-${nazwa}-1-gra-ladowanie`);
          await json("document.body.classList.add('bez-hud')");
          await kadr(`olimp-${nazwa}-1-cewki`, 204, 34, [0, 1300, 60], 0.36);
          await doChwili('ładowanie stoi', "s.faza === 'ladowanie' && s.u >= 0.93");
          await kadr(`olimp-${nazwa}-2-paszcza`, 168, 70, [0, 2500, 0], 0.9);
          const ogien = await doChwili('brak strzału', `s.faza === 'strzal' && s.u >= ${tarcze ? 0.3 : 0.55}`);
          await kadr(`olimp-${nazwa}-3-wiazka`, 214, 56, [0, 3300, 60], 0.13);
          await kadr(`olimp-${nazwa}-3-wylot`, 206, 52, [0, 2300, 100], 0.42);
          await kadr(`olimp-${nazwa}-3-cel`, 158, 58, [0, 7300, 60], 0.6);
          await kadr(`olimp-${nazwa}-3-cel-tyl`, 24, 58, [0, 7900, 60], 0.5);
          const ile = await json('window.WeaponFx.dziala3D.ile');
          const koniec = await doChwili('strzał się nie kończy', "!s.faza");
          await kadr(`olimp-${nazwa}-4-po`, 158, 58, [0, 7300, 60], 0.6);
          const po = (await json(`${W}.okrety()`)).find((o) => o.id === id);
          wynik[nazwa] = { ogien, koniec, ile, po };
          return { id, koniec, po, ile, ogien };
        };
        const wPole = await strzal('20-tarcza', true);
        // przeładowanie trwa niecałą minutę, więc drugi strzał idzie z nowego okrętu
        await json(`${HAK}.reset()`); await klatki(10); g = await wPustke();
        const wBurte = await strzal('21-burta', false);
        // zwykła broń: czterolufowe i podwójne wieże, potem Hydry i Kerbery
        await json(`${W}.celuj({okret:${wBurte.id},lokalny:[900,0,0]})`);
        await doChwili('czterolufowe nie strzelają', '(gra.walka.stats().fx.strzalyBroni.mars_valkyrie4 || 0) >= 16', 'gra.walka.ustaw({ grupa: 2 }); gra.walka.ogien(true);');
        await kadr('olimp-22-salwa', 206, 58, [0, 1500, 100], 0.3);
        await kadr('olimp-22-salwa-calosc', 60, 62, [0, 3600, 100], 0.12);
        await json(`${W}.ogien(false)`); await biegnij(1);
        await json(`${W}.wskaz(${wBurte.id})`); await biegnij(0.1); await json(`${W}.salwa()`);
        await biegnij(1.1); await kadr('olimp-23-hydry', 235, 60, [-200, 300, 300], 0.36);
        await biegnij(1.4); await kadr('olimp-23-lot', 214, 56, [0, 3600, 300], 0.16);
        wynik.fx = await json(`${W}.stats().fx`);
        // skala: superkapitał Terra Novy i dotychczasowe wielkie okręty
        await json(`${W}.usunOkret(${wBurte.id})`); g = await wPustke();
        const [x, y, z] = g.pozycja;
        for (const [m, dx, dy] of [['augusta-tn', 2900, 0], ['supercapital-mars', -2100, 700], ['supercapital-tn', -2100, -1500], ['atlas', -3000, -300]])
          await json(`${W}.dodajOkret('${m}',{x:${x + dx},y:${y + dy},z:${z},kurs:${Math.PI / 2},strona:'tn',ai:false})`);
        await klatki(20);
        await kadr('olimp-30-skala', 200, 46, [500, 180, 0], 0.155);
        await json("document.body.classList.remove('bez-hud')");
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.17 })`);
        await json(`${HAK}.ustaw({pauza:false})`); await czekaj(1500);
        const s = await json(`${HAK}.stats()`);
        wynik.klatka = s.klatka; wynik.krokMs = s.fizyka.krokMs; wynik.pipelineSync = s.pipelineSync;
        await zrzut('olimp-31-gra-razem');
        const bron = wynik.fx?.strzalyBroni || {}, zle = [];
        if (['mars_valkyrie4', 'mars_valkyrie', 'mars_hydra', 'mars_kerber'].some((k) => !bron[k])) zle.push('brak strzałów');
        if (wynik.fx?.trafieniaWlasne || wynik.fx?.bledyFx) zle.push('trafienia we własny kadłub albo błędy efektów');
        if (wPole.koniec.belki || !wPole.ile) zle.push('tarcza przepuściła superlaser');
        if (!wBurte.koniec.belki || !wBurte.koniec.plyty) zle.push('superlaser nie wierci');
        if (zle.length) { console.log(`olimp: ${zle.join(', ')} ${JSON.stringify(wynik)}`); kod = 1; }
        console.log(`olimp: strzały ${JSON.stringify(bron)}; tarcza ${JSON.stringify(wPole.koniec)}; burta ${JSON.stringify(wBurte.koniec)} ${JSON.stringify(wBurte.po)}; klatka ${JSON.stringify(s.klatka)}; krok ${s.fizyka.krokMs} ms`);
      } else if (sc === 'superbronie') {
        // Pełna droga od klawisza i gestu LPM przez worker do płyt i partii efektów.
        const W = HAK + '.walka';
        raport.sceny[sc] = {};
        const zatrzymaj = warunek => json(`(async () => {
          const gra = ${HAK}, start = performance.now();
          gra.ustaw({ pauza: false });
          for (;;) {
            const s = gra.walka.superbron();
            if (${warunek}) break;
            if (performance.now()-start > 15000 || (s.nr && s.wynik !== 'ok')) throw Error('Superbroń ' + JSON.stringify(s));
            await new Promise(requestAnimationFrame);
          }
          gra.ustaw({ pauza: true });
          await gra.runFrames(4);
          return gra.walka.superbron();
        })()`);
        for (const nazwa of ['poziom','pion','hexlance']) {
          const hex = nazwa === 'hexlance', bok = nazwa === 'poziom';
          await json(`${HAK}.ustaw({ pauza: false })`); await json(`${HAK}.reset()`); await klatki(10);
          await json(`${W}.ustawAuto(1,false)`);
          for (const o of await json(`${W}.okrety()`)) if (!o.gracz) await json(`${W}.usunOkret(${o.id})`);
          const gr = (await json(`${W}.okrety()`)).find(o => o.gracz).pozycja;
          const cel = [gr[0]-2000,gr[1]+1850,gr[2]+100];
          const id = await json(`${W}.dodajOkret('bellator',{x:${cel[0]},y:${cel[1]},z:${cel[2]},kurs:0.72})`);
          await json(`${HAK}.kamera({ tryb:'wolna', az:0, kat:46, przes:[-1000,925,50], zoom:0.39 })`);
          await klatki(8);
          const p = await json(`(() => {
            const b = ${HAK}.bomby, p = b.rzut(${cel});
            for (const dy of [0,5,-5,12,-12,25,-25]) for (const dx of [0,6,-6,16,-16]) {
              const x = Math.round(p.x + dx), y = Math.round(p.y + dy);
              if (b.celPod(x,y)?.okret === ${id}) return {x,y};
            }
            throw Error('Kursor omija okręt ' + JSON.stringify(p));
          })()`);
          const mysz = (type, dx, buttons) => cdp.send('Input.dispatchMouseEvent', { type, x:p.x+dx, y:p.y,
            button:type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
          await mysz('mouseMoved',0,0); await klawisz(hex ? 'Digit4' : 'Digit8'); await klatki(3);
          if (bok) {
            for (const type of ['mousePressed','mouseReleased']) {
              await cdp.send('Input.dispatchMouseEvent', {type, ...p, button:'right', buttons:type === 'mousePressed' ? 2 : 0, clickCount:1});
            }
            await klatki(2);
            if (await json(`${W}.superbron().wybor`)) throw Error('PPM nie anulował celowania');
            await klawisz('Digit8'); await klatki(2);
          }
          await mysz('mousePressed',0,1);
          if (bok) await mysz('mouseMoved',85,1);
          await klatki(4); await zrzut(nazwa + '-celownik');
          await mysz('mouseReleased',bok ? 85 : 0,0);
          const lad = await zatrzymaj("s.faza === 'ladowanie' && s.u >= 0.6");
          if (lad.celId !== id || !!lad.poziom !== bok) throw Error('Błędny cel lub gest ' + nazwa);
          if (bok) await zrzut(nazwa + '-ladowanie');
          if (hex) {
            // Kolejny kadłub dokładnie za punktem kliknięcia, na torze przedłużonym w 3D.
            await json(`${W}.dodajOkret('bellator',{x:${2*lad.cx-lad.ax},y:${2*lad.cy-lad.ay},z:${2*lad.cz-lad.az},kurs:0.72})`);
            await json(`${HAK}.kamera({tryb:'wolna',az:0,kat:46,przes:[-1800,1450,125],zoom:0.31})`);
            await klatki(5); await zrzut(nazwa + '-ladowanie');
          }
          await json("document.body.classList.add('bez-hud')");
          const strzal = await zatrzymaj("s.faza === 'strzal' && s.u >= " + (hex ? '0.34' : '0.45'));
          await zrzut(nazwa + '-strzal');
          const ile = await json('window.WeaponFx.dziala3D.ile');
          const koniec = await zatrzymaj("!s.faza && s.strzal === 1");
          if (!ile || !koniec.belki || !koniec.plyty) throw Error('Brak efektu lub uszkodzeń ' + JSON.stringify(koniec));
          if (args.tarcze === 'wl' && koniec.tarcze !== (hex ? 2 : 1)) throw Error('Ominięta tarcza ' + nazwa);
          await json(`${HAK}.kamera({tryb:'wolna',az:-5,kat:56,przes:[-2000,1850,100],zoom:0.96})`);
          await klatki(5); await zrzut(nazwa + '-kadlub');
          if (nazwa === 'pion') {
            const teraz = await json('window.SimClock.sim');
            await zatrzymaj(`window.SimClock.sim >= ${teraz+2.5}`);
            await zrzut('pion-po-cieciu');
            const okret = (await json(`${W}.okrety()`)).find(o => o.id === id);
            if (okret.czesci < 2) throw Error('Kadłub pozostał w całości ' + JSON.stringify(okret));
            koniec.czesci = okret.czesci;
          }
          raport.sceny[sc][nazwa] = { strzal, ile, koniec };
          await json("document.body.classList.remove('bez-hud')");
        }
        await json(`${W}.ustawAuto(1,true)`);
        await json(`${HAK}.ustaw({pauza:false})`);
        await json(`${HAK}.kamera({tryb:'zablokowana',przes:[0,0,0]})`);
      } else if (sc === 'dziala3D' || sc === 'yamatoCapital') {
        // Salwy w cel nad lub pod Atlasem. Pocisk w pauzie w poprzek i wzdłuż lotu, trafienie, wyrzut.
        const W = HAK + '.walka';
        const zatrzymaj = async (warunek) => json(`(async () => {
          const gra = ${HAK}, fx = window.WeaponFx, start = performance.now();
          gra.ustaw({ pauza: false });
          while (!(${warunek})) {
            if (performance.now() - start > 12000) throw Error('Brak zdarzenia dział');
            await new Promise(requestAnimationFrame);
          }
          gra.ustaw({ pauza: true });
          await gra.runFrames(4);
        })()`);
        raport.sceny[sc] = {};
        await json("document.body.classList.add('bez-hud')");
        for (const proba of sc === 'yamatoCapital' ? [2, -2] : [1, 2]) {
          const grupa = Math.abs(proba), dol = proba < 0, wysokosc = dol ? -1200 : 440;
          const rodzina = grupa === 1 ? 'tempest' : 'yamato', nazwa = dol ? 'yamato-dol' : rodzina;
          const srodek = [-3100, 475, wysokosc / 2], cel = [-6200, 950, wysokosc];
          const ustawKamere = async (przes, zoom, az, kat) => {
            await json(`${HAK}.kamera({ tryb: 'wolna', az: ${az}, kat: ${dol ? 180 - kat : kat}, zoom: ${zoom}, przes: [${przes}] })`);
            await klatki(4);
          };
          const kadr = async (opis, ...poza) => { await ustawKamere(...poza); await zrzut(nazwa + '-' + opis); };
          await json(`${HAK}.ustaw({ pauza: false })`); await json(`${HAK}.reset()`); await klatki(10);
          await json(`${W}.ustaw({ grupa: ${grupa} })`);
          for (const o of await json(`${W}.okrety()`)) if (!o.gracz) await json(`${W}.usunOkret(${o.id})`);
          await ustawKamere(srodek, 0.18, 0, 40);
          const gr = (await json(`${W}.okrety()`)).find((o) => o.gracz).pozycja;
          const id = await json(`${W}.dodajOkret('bellator', { x: ${gr[0] + cel[0]}, y: ${gr[1] + cel[1]}, z: ${gr[2] + cel[2]}, kurs: 1.57 })`);
          await klatki(6);
          await json(`${W}.celuj({ okret: ${id}, lokalny: [0, 0, 0] })`);
          // Capital obraca się o 32°/s. Daj także wieżom na rufie czas na złożenie się do salwy.
          const pocz = await json('window.SimClock.sim');
          await zatrzymaj(`window.SimClock.sim >= ${pocz + (grupa === 2 ? 3.8 : 2.6)}`);
          const bateria = (await json(`${W}.grupy()`)).find(g => g.grupa === grupa);
          if (grupa === 2 && (bateria.bron !== 'special_yamato_cannon' || bateria.wieze !== 8)) throw Error('Brak ośmiu Yamato Capital');
          const traf = await json('window.WeaponFx.stats.impacts');
          await json(`${W}.ogien(true)`);
          await zatrzymaj(`fx._active.some(s => s.family === '${rodzina}' && s.bullet.age >= 0.045)`);
          await json(`${W}.ogien(false)`);
          const lot = await json(`(() => {
            const d = window.WeaponFx.dziala3D;
            const o = ${HAK}.stats().poczatek;
            return d.ile && [d.dane[0] + d.ox - o.X - ${gr[0]}, d.dane[1] + d.oy - o.Y - ${gr[1]}, d.dane[2] - ${gr[2]}];
          })()`);
          if (!lot) throw Error('Brak pocisku w pauzie: ' + nazwa);
          if (grupa === 2) {
            const wylot = await json(`(() => {
              const d = window.WeaponFx.dziala3D, o = ${HAK}.stats().poczatek;
              // nowe działa ciężkie (F2) mają własny pierścień zdarzeń z punktem w x / y / z
              const lista = d.ciezkie?.wlaczone ? d.ciezkie.zdarzenia.filter(z => z.W) : d.zdarzenia.slice(0, d.aktywne).filter(z => z.capital);
              const e = lista.find(z => z.srodek && !z.traf && z.pelne && z.czas >= ${pocz}
                && (z.z - ${gr[2]}) * ${dol ? -1 : 1} > 0 && z.y - o.Y - ${gr[1]} < 400);
              return e && [e.x - o.X - ${gr[0]}, e.y - o.Y - ${gr[1]}, e.z - ${gr[2]}];
            })() || null`);
            if (!wylot) throw Error('Brak błysku środkowej lufy Yamato Capital');
            await kadr('atlas', [0, 0, 0], 0.69, -29, 47);
            await kadr('wylot', wylot, 5, 23, 31);
          }
          await kadr('salwa', srodek, 0.18, 0, 40);
          await kadr('lot', lot, 1.75, 12, 66);
          await kadr('wzdluz', lot, 1.75, -92, 86);
          // Efekty odległe od kadru są odrzucane przy rejestracji. Przed trafieniem pokaż cel.
          await ustawKamere(cel, 1.35, 44, 58);
          await zatrzymaj(`fx.stats.impacts > ${traf}`);
          await kadr('trafienie', cel, 1.35, 44, 58);
          const t = await json('window.SimClock.sim');
          await zatrzymaj(`window.SimClock.sim >= ${t + (grupa === 1 ? 0.075 : 0.14)}`);
          await kadr('wyrzut', cel, 1.35, 44, 58);
          await kadr('burta', cel, 1.15, 5, 76);
          const stan = await json(`${W}.stats()`);
          raport.sceny[sc][nazwa] = { lot, bateria, stan };
          if (stan.obraz.bledyFx || stan.fx.trafieniaWlasne) throw Error('Błąd efektu lub trafienie własnego okrętu: ' + nazwa);
          if (!stan.fx.trafieniaOkretow[id]) throw Error('Brak trafienia w cel: ' + nazwa);
        }
        await json("document.body.classList.remove('bez-hud')");
        await json(`${W}.celuj(null)`); await json(`${W}.ustaw({ grupa: null })`);
        await json(`${HAK}.ustaw({ pauza: false })`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.2, przes: [0, 0, 0] })`);
        await json(`${HAK}.reset()`);
      } else if (sc === 'salwa') {
        // krok 3: salwa wież Atlasa w Bellatora (działa + bateria główna) — 40° z bliska i wolna kamera
        // cel na lewym trawersie, 120 j. niżej (wieże pokładu strzelają przez burtę; cel przed dziobem na wysokości pokładu
        // zasłania własny dziób — linia przez kadłub)
        await json(`${HAK}.reset()`); await czekaj(400);
        const gr = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz);
        const idB = await json(`${HAK}.walka.dodajOkret('bellator', { x: ${gr.pozycja[0] - 1500}, y: ${gr.pozycja[1] + 150}, z: ${gr.pozycja[2] - 120}, kurs: 1.57 })`);
        await klatki(10);
        const bel = (await json(`${HAK}.walka.okrety()`)).find((o) => o.id === idB);
        await json(`${HAK}.walka.celuj({ okret: ${bel.id}, lokalny: [40, 0, 25] })`);
        await czekaj(2200);       // wieże obracają się za celem (Tempest 80°/s, Yamato 50°/s) — bez spustu
        await json(`${HAK}.walka.ustaw({ grupa: 1 })`); await json(`${HAK}.walka.ogien(true)`);
        await czekaj(1500);
        await json(`${HAK}.walka.ustaw({ grupa: 2 })`);
        await czekaj(250);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.55 })`);
        await czekaj(350);
        await zrzut('10-salwa-wiez-40');
        // jedna kamera 3D (decyzja użytkownika 12-13): kamera wolna w pozie jak rzut izometryczny (z południa, 40°)
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 40, zoom: 0.55, przes: [0, 0, 0] })`);
        await czekaj(300);
        await zrzut('10e-salwa-wolna-poza-izo');
        const sr = [(bel.pozycja[0] + gr.pozycja[0]) / 2 - gr.pozycja[0], (bel.pozycja[1] + gr.pozycja[1]) / 2 - gr.pozycja[1], 0];
        await json(`${HAK}.kamera({ tryb: 'wolna', az: -20, kat: 35, zoom: 0.5, przes: [${sr}] })`);
        await czekaj(500);
        await zrzut('10b-salwa-wiez-wolna');
        // wieże Atlasa z bliska (dziób): lufy w stronę Bellatora
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 160, kat: 30, zoom: 2.2, przes: [-60, 300, 40] })`);
        await czekaj(400);
        await zrzut('10c-wieze-atlasa-z-bliska');
        await json(`${HAK}.walka.ogien(false)`);
        await czekaj(1500);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 20, kat: 45, zoom: 0.9, przes: [${bel.pozycja[0] - gr.pozycja[0]}, ${bel.pozycja[1] - gr.pozycja[1]}, 0] })`);
        await czekaj(400);
        await zrzut('10d-bellator-po-salwie');
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.25 })`);
        raport.sceny.salwa = { okrety: await json(`${HAK}.walka.okrety()`), walka: await json(`${HAK}.walka.stats()`), grupy: await json(`${HAK}.walka.grupy()`) };
        console.log(`salwa: ${JSON.stringify(raport.sceny.salwa.walka)}`);
      } else if (sc === 'kierowanie') {
        // KIEROWANIE OGNIEM (decyzja użytkownika 12-14: „tempesty biły samodzielnie, ja waliłem z yamato”; Ctrl + LPM — cele;
        // 3 — salwa w cele): nastawy gry ×4 / ×3, sam Atlas, wrogi Bellator z AI 5,5 tys. j. przed dziobem
        // (lata i strzela), dwie bierne kukły (frachtowiec neutralny, Iron Skull
        // bez AI). 1) automat: działa na AUTO biją wroga bez LPM, bateria w RĘCE milczy, kukły nietknięte; 2) Ctrl + LPM
        // (prawdziwe zdarzenia CDP) na dwóch kukłach → lista celów [frachtowiec, Iron Skull], automat bije wskazane; C + LPM
        // zdejmuje i wskazuje ponownie; 3) klawisz 3 — salwa rozdzielona na dwa cele (trafienia obu); 4) bez wskazanych —
        // salwa we wroga; bez wrogów — nic i napis „brak celów”; 5) 1 / 2 przełączają AUTO / RĘKA (kokpit); 6) skróty
        // przeglądarki w trybie (Ctrl + R / F / kółko) mają zabraną akcję, F5 nie.
        if (await json(`${HAK}.naped ? true : false`)) await json(`${HAK}.naped.przerwij()`);
        const wyn = {};
        const okr = async () => json(`${HAK}.walka.okrety()`);
        const trafWg = async () => (await json(`${HAK}.walka.stats()`)).fx?.trafieniaOkretow || {};
        const ctrl = async (wcisnij) => cdp.send('Input.dispatchKeyEvent', wcisnij ? { type: 'rawKeyDown', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, modifiers: 2 } : { type: 'keyUp', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, modifiers: 0 });
        const klawC = async (wcisnij) => cdp.send('Input.dispatchKeyEvent', { type: wcisnij ? 'rawKeyDown' : 'keyUp', key: 'c', code: 'KeyC', windowsVirtualKeyCode: 67 });
        const cyfra = async (n) => { const o = { key: String(n), code: `Digit${n}`, windowsVirtualKeyCode: 48 + n }; await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...o }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...o }); };
        const klik = async (x, y, mod = 0) => {
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(x), y: Math.round(y), modifiers: mod });
          await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: Math.round(x), y: Math.round(y), button: 'left', buttons: 1, clickCount: 1, modifiers: mod });
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: Math.round(x), y: Math.round(y), button: 'left', buttons: 0, clickCount: 1, modifiers: mod });
        };
        // syntetyczne skróty (keydown + keyup — warstwa wejścia nie może zostać z trzymanym klawiszem): czy przeglądarka
        // straciła akcję (defaultPrevented); Ctrl + Shift + I — narzędzia, zawsze przechodzą
        const skroty = `(() => { const r = {}; for (const [k, c, sh] of [['KeyR', true, false], ['KeyF', true, false], ['KeyS', true, false], ['Digit0', true, false], ['KeyI', true, true], ['F5', true, false]]) { const o = { code: k, key: k, ctrlKey: c, shiftKey: sh, cancelable: true, bubbles: true }; const e = new KeyboardEvent('keydown', o); window.dispatchEvent(e); r[sh ? 'Shift' + k : k] = e.defaultPrevented; window.dispatchEvent(new KeyboardEvent('keyup', o)); } const w = new WheelEvent('wheel', { deltaY: 100, ctrlKey: true, cancelable: true, bubbles: true }); window.dispatchEvent(w); r.kolko = w.defaultPrevented; return r; })()`;
        const zamykanie = `(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()`;
        const rzut = async (klucz) => { await klatki(2); return json(`${IF}.rzut('${klucz}')`); };
        // prędkość gracza [j/s] z dwóch pozycji 0,5 s od siebie (gracz nie steruje — ma stać; syntetyczne klawisze sprawdzenia
        // skrótów dostają keyup — inaczej warstwa wejścia trzyma S / R / F)
        wyn.vGracza = {};
        const vGracza = async (faza) => { const a = (await okr()).find((o) => o.gracz).pozycja, t = Date.now(); await czekaj(500); const b = (await okr()).find((o) => o.gracz).pozycja;
          wyn.vGracza[faza] = +(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / ((Date.now() - t) / 1000)).toFixed(1); };
        await json(`${HAK}.reset()`); await czekaj(400);
        for (const o of await okr()) if (!o.gracz) await json(`${HAK}.walka.usunOkret(${o.id})`);
        await json(`${HAK}.walka.ustawNastawy({ zasiegDzial: 4, zasiegRakiet: 3, predkosc: 'zZasiegiem' })`);
        await json(`${HAK}.walka.ustawAuto(1, true)`); await json(`${HAK}.walka.ustawAuto(2, false)`);
        const gr = (await okr()).find((o) => o.gracz);
        const P = gr.pozycja;
        // wróg z AI przed dziobem (Atlas patrzy w +Y), kukły bierne bliżej, po bokach
        const wrog = await json(`${HAK}.ai.dodaj('bellator', { odl: 5500, bok: 0, ai: true })`);
        const frach = await json(`${HAK}.walka.dodajOkret('frachtowiec', { x: ${P[0] - 1600}, y: ${P[1] + 3200}, z: ${P[2]}, kurs: 0 })`);
        const skull = await json(`${HAK}.walka.dodajOkret('iron-skull', { x: ${P[0] + 1600}, y: ${P[1] + 3400}, z: ${P[2]}, kurs: 0 })`);
        await klatki(10);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.075 })`);
        await json(`${HAK}.ai.zerujStrzaly()`);
        // 1) automat bez LPM
        const t0 = await trafWg();
        await czekaj(5000);
        const t1 = await trafWg(), s1 = await json(`${HAK}.ai.strzaly()`);
        const celeWiez = await json(`${HAK}.walka.celeWiez()`);
        wyn.automat = { strzalyAtlasa: s1[gr.id] || 0, trafWroga: (t1[wrog] || 0) - (t0[wrog] || 0), trafKukiel: (t1[frach] || 0) + (t1[skull] || 0) - (t0[frach] || 0) - (t0[skull] || 0),
          wiezeNaWrogu: celeWiez.filter((c) => c === wrog).length, grupy: (await json(`${HAK}.walka.grupy()`)).map((g) => ({ grupa: g.grupa, auto: g.auto, wRece: g.wRece, zasieg: g.zasieg })) };
        await zrzut('22a-kierowanie-automat'); await vGracza('automat');
        if (!(wyn.automat.strzalyAtlasa > 0 && wyn.automat.trafWroga > 0)) { console.log(`kierowanie: automat nie bije wroga ${JSON.stringify(wyn.automat)}`); kod = 1; }
        if (wyn.automat.trafKukiel > 0) { console.log('kierowanie: automat bije bierne kukły'); kod = 1; }
        // kadr kamery zablokowanej przy DOMYŚLNYM zoomie (kadr startu 4800 j. wysokości przy celu): czy wróg na dystansie
        // bojowym ×4 mieści się w kadrze (liczby do raportu, bez progu — AI się nie zmienia)
        { await czekaj(10000);
          const zDom = H / 4800, st = (await json(`${HAK}.ai.stan()`)).find((q) => q.id === wrog);
          await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zDom} })`); await czekaj(600);
          const rb = await json(`${IF}.rzut('bellator')`);
          wyn.kadrDomyslny = { zoom: +zDom.toFixed(4), odlWroga: st?.odl ?? null, tryb: st?.tryb ?? null, px: rb ? { x: Math.round(rb.x), y: Math.round(rb.y) } : null,
            wKadrze: !!rb && rb.depth > 0 && rb.x >= 0 && rb.x <= W && rb.y >= 0 && rb.y <= H };
          await zrzut('22a2-kierowanie-wrog-domyslny-zoom');
          await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.075 })`); await czekaj(600); }
        // 2) Ctrl + LPM na dwóch kukłach (prawdziwe zdarzenia)
        await ctrl(true); await klatki(3);
        const rf = await rzut('frachtowiec'); await klik(rf.x, rf.y, 2); await klatki(3);
        const rs = await rzut('iron-skull'); await klik(rs.x, rs.y, 2); await klatki(6);
        wyn.namierzanie = await json(`${HAK}.walka.namierzanie`);
        wyn.nakladka = (await json(`${IF}.stan()`)).nakladka;
        await zrzut('22b-kierowanie-ctrl-wskazane');
        wyn.zapobieganie = await json(skroty);
        wyn.zapobieganie.beforeunload = await json(zamykanie);
        // utrata fokusu w trakcie trzymania (Ctrl + Tab, ukryta karta) — tryb gaśnie od razu, zamykanie bez pytania
        await json(`(() => { window.dispatchEvent(new Event('blur')); return true; })()`);
        wyn.zapobieganie.beforeunloadPoBlur = await json(zamykanie);
        await ctrl(false); await klatki(3); await vGracza('ctrl');
        // poza trybem: skróty przeglądarki przechodzą (Ctrl + R, Ctrl + 0, Ctrl + Shift + I), zamykanie bez pytania
        wyn.bezTrybu = await json(skroty); wyn.bezTrybu.beforeunload = await json(zamykanie);
        wyn.cele = await json(`${HAK}.walka.cele()`);
        wyn.poCtrl = { namierzanie: await json(`${HAK}.walka.namierzanie`) };
        if (JSON.stringify(wyn.cele.wskazane) !== JSON.stringify([frach, skull])) { console.log(`kierowanie: Ctrl + LPM — lista ${JSON.stringify(wyn.cele)} zamiast [${frach}, ${skull}]`); kod = 1; }
        if (!wyn.namierzanie || wyn.poCtrl.namierzanie) { console.log('kierowanie: tryb namierzania nie wszedł / nie zgasł z Ctrl'); kod = 1; }
        { const z = wyn.zapobieganie, b = wyn.bezTrybu;
          if (!z.beforeunload || z.beforeunloadPoBlur || z.ShiftKeyI || b.KeyR || b.KeyS || b.Digit0 || b.ShiftKeyI || b.kolko || b.beforeunload) { console.log(`kierowanie: tryb / bez trybu ${JSON.stringify({ z, b })}`); kod = 1; } }
        if (!(wyn.zapobieganie.KeyR && wyn.zapobieganie.KeyF && wyn.zapobieganie.kolko) || wyn.zapobieganie.F5) { console.log(`kierowanie: skróty przeglądarki ${JSON.stringify(wyn.zapobieganie)}`); kod = 1; }
        // C + LPM: zdejmij Iron Skulla i wskaż ponownie (koniec listy)
        await klawC(true); await klatki(3); await vGracza('trzymaC');
        { const q = await rzut('iron-skull'); await klik(q.x, q.y); await klatki(3); }
        await vGracza('klikC');
        wyn.poZdjeciu = (await json(`${HAK}.walka.cele()`)).wskazane;
        { const q = await rzut('iron-skull'); await klik(q.x, q.y); await klatki(3); }
        await klawC(false); await klatki(3);
        wyn.poPonownym = (await json(`${HAK}.walka.cele()`)).wskazane; await vGracza('klawiszC');
        if (JSON.stringify(wyn.poZdjeciu) !== JSON.stringify([frach]) || JSON.stringify(wyn.poPonownym) !== JSON.stringify([frach, skull])) { console.log(`kierowanie: C + LPM ${JSON.stringify([wyn.poZdjeciu, wyn.poPonownym])}`); kod = 1; }
        // automat bije wskazane (najpierw frachtowiec)
        const t2 = await trafWg(); await czekaj(4000); const t3 = await trafWg(); await vGracza('wskazane');
        wyn.automatWskazane = { frach: (t3[frach] || 0) - (t2[frach] || 0), skull: (t3[skull] || 0) - (t2[skull] || 0), wrog: (t3[wrog] || 0) - (t2[wrog] || 0), celeWiez: await json(`${HAK}.walka.celeWiez()`) };
        if (!(wyn.automatWskazane.frach > 0)) { console.log(`kierowanie: automat nie bije wskazanego ${JSON.stringify(wyn.automatWskazane)}`); kod = 1; }
        // 3) salwa rakiet w dwa wskazane (klawisz 3)
        const t4 = await trafWg();
        await cyfra(3); await czekaj(700);
        wyn.salwa = await json(`${HAK}.walka.ostatniaSalwa()`); wyn.salwaNapis = await json(`${HAK}.walka.komunikat()`);
        await zrzut('22c-kierowanie-salwa-dwa-cele'); await czekaj(800); await vGracza('salwa');
        await czekaj(5000);
        const t5 = await trafWg();
        wyn.salwa.trafFrach = (t5[frach] || 0) - (t4[frach] || 0); wyn.salwa.trafSkull = (t5[skull] || 0) - (t4[skull] || 0);
        if (wyn.salwa.cele !== 2 || !(wyn.salwa.wyrzutnie > 1) || !(wyn.salwa.trafSkull > 0) || !/SALWA/.test(wyn.salwaNapis)) { console.log(`kierowanie: salwa w dwa cele ${JSON.stringify(wyn.salwa)}`); kod = 1; }
        // 4) bez wskazanych: salwa we wroga z AI w zasięgu; bez wrogów — nic i napis
        // (okręty po salwie dryfują — rzut liczony tuż przed kliknięciem)
        await klawC(true); await klatki(2);
        { const q = await rzut('frachtowiec'); await klik(q.x, q.y); await klatki(2); }
        { const q = await rzut('iron-skull'); await klik(q.x, q.y); await klatki(3); }
        await klawC(false); await klatki(3);
        wyn.poOdznaczeniu = (await json(`${HAK}.walka.cele()`)).lista;
        { const t = Date.now(); while (Date.now() - t < 30000) { const g = (await json(`${HAK}.walka.grupy()`)).find((q) => q.grupa === 3); if (g.gotowe === g.zywe) break; await czekaj(500); } }
        await cyfra(3); await czekaj(800);
        wyn.salwaWrog = await json(`${HAK}.walka.ostatniaSalwa()`);
        if (JSON.stringify(wyn.poOdznaczeniu) !== '[]') { console.log(`kierowanie: C + LPM — odznaczenie ${JSON.stringify(wyn.poOdznaczeniu)}`); kod = 1; }
        if (wyn.salwaWrog.cele !== 1) { console.log(`kierowanie: salwa bez wskazanych ${JSON.stringify(wyn.salwaWrog)}`); kod = 1; }
        await json(`${HAK}.walka.usunOkret(${wrog})`); await klatki(4);
        { const t = Date.now(); while (Date.now() - t < 30000) { const g = (await json(`${HAK}.walka.grupy()`)).find((q) => q.grupa === 3); if (g.gotowe === g.zywe) break; await czekaj(500); } }
        await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(W / 2), y: Math.round(H / 3) });
        await cyfra(3); await czekaj(500);
        wyn.salwaPusta = await json(`${HAK}.walka.ostatniaSalwa()`); wyn.salwaPustaNapis = await json(`${HAK}.walka.komunikat()`);
        await zrzut('22d-kierowanie-salwa-bez-celow');
        if (wyn.salwaPusta.cele !== 0 || !/BRAK CELÓW/.test(wyn.salwaPustaNapis)) { console.log(`kierowanie: salwa bez celów ${JSON.stringify([wyn.salwaPusta, wyn.salwaPustaNapis])}`); kod = 1; }
        // 4b) AltGr (polska klawiatura: ControlLeft + AltRight) nie włącza namierzania ani pytania przy zamykaniu
        await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, modifiers: 2 });
        await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'AltGraph', code: 'AltRight', windowsVirtualKeyCode: 18, modifiers: 3 });
        await klatki(4);
        wyn.altGr = { namierzanie: await json(`${HAK}.walka.namierzanie`), beforeunload: await json(zamykanie) };
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'AltGraph', code: 'AltRight', windowsVirtualKeyCode: 18, modifiers: 2 });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17, modifiers: 0 });
        await klatki(4);
        // stuknięcie AltRight (część AltGr) przełącza kamerę jak dotąd — wróć do zablokowanej
        if ((await json(`${HAK}.stats()`)).kamera.tryb !== 'zablokowana') { await alt(); await czekaj(700); }
        if (wyn.altGr.namierzanie || wyn.altGr.beforeunload) { console.log(`kierowanie: AltGr ${JSON.stringify(wyn.altGr)}`); kod = 1; }
        // lewy Alt dalej przełącza kamerę
        await alt(); await klatki(6); wyn.altLewy = (await json(`${HAK}.stats()`)).kamera.tryb; await alt(); await czekaj(700);
        if (wyn.altLewy !== 'wolna') { console.log(`kierowanie: lewy Alt nie przełącza kamery (${wyn.altLewy})`); kod = 1; }
        // 4c) namiar T / Tab: na neutralnym — informacja (nie cel automatu), na wrogim — pierwszy na liście; napisy nie nachodzą
        {
          const nowyWrog = await json(`${HAK}.ai.dodaj('bellator', { odl: 5200, bok: 1200, ai: true })`); await klatki(10);
          const fr2 = await json(`${HAK}.walka.dodajOkret('frachtowiec', { x: ${P[0] - 1500}, y: ${P[1] + 3000}, z: ${P[2]}, kurs: 0 })`); await klatki(10);
          await json(`${IF}.namierz(${fr2})`); await klatki(6);
          wyn.namiarNeutralny = await json(`${HAK}.walka.cele()`);
          await json(`${IF}.namierz(${nowyWrog})`); await json(`${HAK}.walka.wskaz(${fr2})`); await klatki(6);
          wyn.namiarWrogi = await json(`${HAK}.walka.cele()`);
          await zrzut('22g-kierowanie-namiar-i-wskazane');
          const N = await json(`${IF}.napisy()`);
          wyn.napisyNachodza = [];
          for (let a = 0; a < N.length; a++) for (let b = a + 1; b < N.length; b++) {
            const p = N[a], q = N[b];
            if (p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1 && !/[▭◎◇▸◆]/.test(p.txt + q.txt)) wyn.napisyNachodza.push([p.txt, q.txt]);
          }
          if (wyn.namiarNeutralny.lista.includes(fr2) || wyn.namiarNeutralny.namiar !== -1) { console.log(`kierowanie: namiar na neutralnym jest celem ${JSON.stringify(wyn.namiarNeutralny)}`); kod = 1; }
          if (wyn.namiarWrogi.lista[0] !== nowyWrog || !wyn.namiarWrogi.lista.includes(fr2)) { console.log(`kierowanie: namiar na wrogim ${JSON.stringify(wyn.namiarWrogi)}`); kod = 1; }
          if (wyn.napisyNachodza.length) { console.log(`kierowanie: napisy nachodzą ${JSON.stringify(wyn.napisyNachodza)}`); kod = 1; }
          // cel daleko (14 tys. j.) — poza dawnym progiem 11,5 tys. j., w zasięgu rakiet ×3: zostaje i idzie do rdzenia
          await json(`${IF}.namierz(null)`); await json(`${HAK}.walka.wskaz(${fr2})`); await json(`${HAK}.walka.usunOkret(${nowyWrog})`);
          const daleki = await json(`${HAK}.walka.dodajOkret('frachtowiec', { x: ${P[0]}, y: ${P[1] + 14000}, z: ${P[2]}, kurs: 0 })`); await klatki(6);
          await json(`${HAK}.walka.wskaz(${daleki})`); await czekaj(1500);
          wyn.daleki = { cele: await json(`${HAK}.walka.cele()`), prog: await json(`${HAK}.walka.progWskazania()`) };
          if (!wyn.daleki.cele.lista.includes(daleki)) { console.log(`kierowanie: cel 14 tys. j. wypadł ${JSON.stringify(wyn.daleki)}`); kod = 1; }
          await json(`${HAK}.walka.wskaz(${daleki})`); await json(`${HAK}.walka.usunOkret(${daleki})`); await json(`${HAK}.walka.usunOkret(${fr2})`); await klatki(4);
        }
        // 5) 1 / 2 — AUTO ↔ RĘKA (kokpit)
        await cyfra(2); await klatki(40);
        wyn.po2 = (await json(`${HAK}.walka.grupy()`)).map((g) => ({ grupa: g.grupa, auto: g.auto, wRece: g.wRece }));
        wyn.kokpitPo2 = (await json(`${IF}.stan()`)).pas.bronie;
        await zrzut('22e-kierowanie-kokpit-obie-auto');
        wycinek('22e-kierowanie-kokpit-obie-auto', '22f-kierowanie-szyna-broni', Math.max(0, W / 2 - 960 * H / 1080), H - 130 * H / 1080, Math.min(W / 2, 960 * H / 1080), 130 * H / 1080);
        await cyfra(2); await cyfra(1); await klatki(10);
        wyn.po21 = (await json(`${HAK}.walka.grupy()`)).map((g) => ({ grupa: g.grupa, auto: g.auto, wRece: g.wRece }));
        await cyfra(1); await klatki(4);
        if (!(wyn.po2[1].auto && wyn.po2[0].auto) || wyn.po21[0].auto || wyn.po21[1].auto) { console.log(`kierowanie: 1 / 2 ${JSON.stringify([wyn.po2, wyn.po21])}`); kod = 1; }
        // trafienia własnego kadłuba przez całą scenę (filtr toru lufy w rdzeniu — ma być 0) i strzały wstrzymane filtrem
        { const st = await json(`${HAK}.walka.stats()`); wyn.trafieniaWlasne = st.fx?.trafieniaWlasne ?? null; wyn.wstrzymaneTorem = st.rdzen?.wlasnyTor ?? null; wyn.trafieniaWlasneSzcz = st.fx?.trafieniaWlasneSzcz ?? null;
          if (wyn.trafieniaWlasne !== 0) { console.log(`kierowanie: okręt trafił sam siebie ${wyn.trafieniaWlasne} razy`); kod = 1; } }
        raport.sceny.kierowanie = wyn;
        // gracz bez sterów ma stać (Ctrl / C, kliknięcia, salwa nie ruszają okrętu)
        { const vMax = Math.max(...Object.values(wyn.vGracza)); if (vMax > 15) { console.log(`kierowanie: gracz rusza się bez sterów ${JSON.stringify(wyn.vGracza)}`); kod = 1; } }
        console.log(`kierowanie: skróty w trybie ${JSON.stringify(wyn.zapobieganie)}, bez trybu ${JSON.stringify(wyn.bezTrybu)}; AltGr ${JSON.stringify(wyn.altGr)}; lewy Alt → ${wyn.altLewy}; namiar neutralny ${JSON.stringify(wyn.namiarNeutralny?.lista)}, wrogi ${JSON.stringify(wyn.namiarWrogi?.lista)}; daleki ${JSON.stringify(wyn.daleki)}`);
        console.log(`kierowanie: trafienia własne ${wyn.trafieniaWlasne}${wyn.trafieniaWlasne ? ` ${JSON.stringify(wyn.trafieniaWlasneSzcz)}` : ''}, strzały wstrzymane filtrem toru ${wyn.wstrzymaneTorem}`);
        console.log(`kierowanie: kadr domyślny ${JSON.stringify(wyn.kadrDomyslny)}; prędkość gracza ${JSON.stringify(wyn.vGracza)}`);
        console.log(`kierowanie: automat — strzały Atlasa ${wyn.automat.strzalyAtlasa}, trafienia wroga ${wyn.automat.trafWroga}, kukieł ${wyn.automat.trafKukiel}, wieże na wrogu ${wyn.automat.wiezeNaWrogu}; wskazane ${JSON.stringify(wyn.cele.wskazane)} (namiar ${wyn.cele.namiar}); po C ${JSON.stringify(wyn.poZdjeciu)} → ${JSON.stringify(wyn.poPonownym)}; automat na wskazanych ${JSON.stringify({ f: wyn.automatWskazane.frach, s: wyn.automatWskazane.skull, w: wyn.automatWskazane.wrog })}; salwa ${JSON.stringify(wyn.salwa)} „${wyn.salwaNapis}”; bez wskazanych ${JSON.stringify(wyn.salwaWrog)}; pusta ${JSON.stringify(wyn.salwaPusta)} „${wyn.salwaPustaNapis}”; skróty ${JSON.stringify(wyn.zapobieganie)}`);
      } else if (sc === 'rakiety') {
        // OBRAZ RAKIET (prośba użytkownika 12-15: smugi jak w demie lotu nad miastem): salwa Atlasa (klawisz 3 — prawdziwy
        // klawisz) we wskazanego Bellatora 5 tys. j. przed dziobem; zrzuty w locie z kamery zablokowanej (23a, 23b) i wolnej
        // z boku w pauzie (23c), smugi po trafieniu (23d); koszt GPU salwy: nowy obraz (smugi, płomienie, kadłubki) i dawny
        // (smuga pocisku `WeaponFx`) na przemian, mediana `gpuMs` z 2,5 s lotu salwy.
        if (await json(`${HAK}.naped ? true : false`)) await json(`${HAK}.naped.przerwij()`);
        const wyn = { koszt: { nowe: [], stare: [] } };
        await json(`${HAK}.reset()`); await czekaj(400);
        for (const o of await json(`${HAK}.walka.okrety()`)) if (!o.gracz) await json(`${HAK}.walka.usunOkret(${o.id})`);
        await json(`${HAK}.walka.ustawNastawy({ zasiegDzial: 4, zasiegRakiet: 3, predkosc: 'zZasiegiem' })`);
        await json(`${HAK}.walka.ustawAuto(1, false)`); await json(`${HAK}.walka.ustawAuto(2, false)`);
        const P = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz).pozycja;
        const cel = await json(`${HAK}.walka.dodajOkret('bellator', { x: ${P[0] + 600}, y: ${P[1] + 5000}, z: ${P[2]}, kurs: 0 })`);
        await klatki(10);
        await json(`${HAK}.walka.wskaz(${cel})`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.075 })`);
        const gotowe = async () => { const t = Date.now(); while (Date.now() - t < 20000) { const g = (await json(`${HAK}.walka.grupy()`)).find((q) => q.grupa === 3); if (g.gotowe === g.zywe) return true; await czekaj(300); } return false; };
        const trzy = async () => { const o = { key: '3', code: 'Digit3', windowsVirtualKeyCode: 51 }; await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...o }); await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...o }); };
        const mediana = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? +s[s.length >> 1].toFixed(3) : null; };
        // zrzuty (nowy obraz)
        await gotowe(); await trzy();
        await czekaj(700); await zrzut('23a-rakiety-salwa-40');
        wyn.wLocie = (await json(`${HAK}.walka.stats()`)).rakiety;
        await czekaj(700); await zrzut('23b-rakiety-salwa-40-dalej');
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.19 })`); await klatki(4); await zrzut('23b2-rakiety-salwa-40-zoom-domyslny');
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.075 })`);
        await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: -70, kat: 72, zoom: 0.11, przes: [0, 2200, 0] })`); await klatki(6);
        await zrzut('23c-rakiety-salwa-wolna-z-boku');
        if (args.rakietyIzoluj) { await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.19 })`); await klatki(4); for (const m of [1, 4, 8, 0]) { wyn.siatki = await json(`${HAK}.walka.rakietySiatki(${m})`); await klatki(3); await zrzut(`23x-rakiety-siatki-${m}`); } await json(`${HAK}.walka.rakietySiatki(15)`); wyn.diag = await json(`${HAK}.walka.rakietyDiag()`); console.log('diag', JSON.stringify(wyn.diag)); }
        await json(`${HAK}.ustaw({ pauza: false })`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.075 })`);
        await czekaj(2500); await zrzut('23d-rakiety-smugi-po-trafieniu');
        wyn.poTrafieniu = (await json(`${HAK}.walka.stats()`)).rakiety;
        // koszt GPU salwy: na przemian nowy / dawny obraz
        for (const wariant of ['nowe', 'stare', 'nowe', 'stare']) {
          await json(`${HAK}.walka.rakietyStare(${wariant === 'stare'})`);
          await gotowe(); await czekaj(1500);
          const P0 = [], t0 = Date.now();
          while (Date.now() - t0 < 1500) { await czekaj(100); P0.push((await json(`${HAK}.stats()`)).klatka.gpuMs); }
          await trzy(); await czekaj(300);
          const P1 = [], t1 = Date.now();
          while (Date.now() - t1 < 2500) { await czekaj(100); P1.push((await json(`${HAK}.stats()`)).klatka.gpuMs); }
          wyn.koszt[wariant].push({ bezSalwy: mediana(P0), salwa: mediana(P1) });
        }
        await json(`${HAK}.walka.rakietyStare(false)`);
        // grubość ×1 (jak w demie) — ta sama salwa dla porównania
        await json(`${HAK}.walka.skalaRakiet(1)`);
        { const c2 = await json(`${HAK}.walka.dodajOkret('bellator', { x: ${P[0] - 600}, y: ${P[1] + 5000}, z: ${P[2]}, kurs: 0 })`); await klatki(6); await json(`${HAK}.walka.wskaz(${c2})`); }
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.19 })`);
        await gotowe(); await trzy(); await czekaj(1400);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.19 })`); await klatki(4); await zrzut('23e-rakiety-grubosc-x1-zoom-domyslny');
        await json(`${HAK}.walka.skalaRakiet(2)`);
        raport.sceny.rakiety = wyn;
        console.log(`rakiety: w locie ${JSON.stringify(wyn.wLocie)}; po trafieniu ${JSON.stringify(wyn.poTrafieniu)}; GPU [ms] nowe ${JSON.stringify(wyn.koszt.nowe)}, dawne ${JSON.stringify(wyn.koszt.stare)}`);
        if (!(wyn.wLocie?.wLocie > 10 && wyn.wLocie?.slady > 10 && wyn.wLocie?.poswiaty > 10)) { console.log('rakiety: brak smug / płomieni w locie'); kod = 1; }
      } else if (sc === 'zasiegi') {
        const nastawyPrzedZasiegami = await json(`${HAK}.walka.nastawy?.() ?? null`);   // przywracane na końcu sceny
        // ZASIĘGI BRONI POD 3D (zadanie użytkownika 12-14: „strzelam do połowy odległości”): sam Atlas (kukły startowe
        // usunięte) i Bellator 5600 j. od niego (przed dziobem, lekko w prawo, 120 j. niżej — start przy ringu Ziemi jak na
        // zrzucie użytkownika). ×1 (Tempest 2250 j., Yamato Capital 3500 j.), ×2 (4500 / 7000 j.)
        // i ×3 (6750 / 10500 j.), działa i bateria osobno, przed / po; potem ×2 z celem w ruchu (150 j/s w poprzek)
        // i kamera wolna oddalona — błyski, pociski i trafienia dalej w kadrze efektów.
        if (await json(`${HAK}.naped ? true : false`)) await json(`${HAK}.naped.przerwij()`);
        const wyn = { przebiegi: {} };
        const miejsce = (gr, vx = 0) => `{ x: ${gr.pozycja[0] + 2000}, y: ${gr.pozycja[1] + 5230}, z: ${gr.pozycja[2] - 120}, kurs: 0, vx: ${vx}, dzialajacy: false }`;
        const POLA = ['shots', 'muzzles', 'cheapMuzzles', 'impacts', 'cheapImpacts'];
        const delta = (a, b) => Object.fromEntries(POLA.map((q) => [q, (b?.[q] ?? 0) - (a?.[q] ?? 0)]));
        const sam = async () => {
          await json(`${HAK}.reset()`); await czekaj(400);
          for (const o of await json(`${HAK}.walka.okrety()`)) if (!o.gracz) await json(`${HAK}.walka.usunOkret(${o.id})`);
          await klatki(4);
          return (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz);
        };
        const faza = async (id, grupa, ms) => {
          const s0 = await json(`${HAK}.walka.stats()`), c0 = (await json(`${HAK}.walka.okrety()`)).find((o) => o.id === id);
          await json(`${HAK}.walka.ustaw({ grupa: ${grupa} })`); await json(`${HAK}.walka.ogien(true)`);
          await czekaj(ms);
          await json(`${HAK}.walka.ogien(false)`);
          await czekaj(1200);                                  // pociski dolatują albo gasną
          const s1 = await json(`${HAK}.walka.stats()`), c1 = (await json(`${HAK}.walka.okrety()`)).find((o) => o.id === id);
          const tw = (st) => st.fx?.trafieniaOkretow?.[id] ?? 0;
          return { strzaly: s1.rdzen.strzaly - s0.rdzen.strzaly, trafienia: s1.rdzen.trafienia - s0.rdzen.trafienia, trafieniaCelu: tw(s1) - tw(s0), pudla: s1.rdzen.pudla - s0.rdzen.pudla,
            cel: { belkiZerwane: c1.belkiZerwane - c0.belkiZerwane, plytyOderwane: c1.plytyOderwane - c0.plytyOderwane }, fx: delta(s0.fx, s1.fx) };
        };
        const LIT = { 1: ['a', 'b'], 2: ['c', 'd'], 3: ['g', 'h'] };
        for (const k of [1, 2, 3]) {
          const gr = await sam();
          await json(`${HAK}.walka.ustawNastawy({ zasiegDzial: ${k}, zasiegRakiet: 1.5, predkosc: 'zZasiegiem' })`);
          const id = await json(`${HAK}.walka.dodajOkret('bellator', ${miejsce(gr)})`);
          await klatki(10);
          await json(`${HAK}.walka.celuj({ okret: ${id}, lokalny: [0, 0, 20] })`);
          await czekaj(2500);
          // działa: zrzut w trakcie serii (kamera zablokowana, oddalona — cel u góry kadru)
          await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.08 })`);
          const pD = faza(id, 1, 1500);
          await czekaj(700); await zrzut(`19${LIT[k][0]}-zasieg-x${k}-dziala-zablokowana`);
          const dzialaW = await pD;
          await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 40, zoom: 0.13, przes: [1000, 2600, 0] })`); await czekaj(300);
          const pB = faza(id, 2, 900);
          await czekaj(500); await zrzut(`19${LIT[k][1]}-zasieg-x${k}-bateria-wolna`);
          const bateria = await pB;
          const r = { grupy: (await json(`${HAK}.walka.grupy()`)).map((g) => ({ grupa: g.grupa, bron: g.bron, zasieg: g.zasieg, predkosc: g.predkosc, czasLotu: g.czasLotu })),
            dziala: dzialaW, bateria };
          wyn.przebiegi[`x${k}`] = r;
          console.log(`zasięgi ×${k}: ${JSON.stringify(r)}`);
          await json(`${HAK}.walka.usunOkret(${id})`);
          await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.25 })`);
        }
        // ×3, cel w ruchu (150 j/s w poprzek linii strzału), działa (seria — pociski w locie do próbki); kamera wolna DALEKO
        // (oko ~40 tys. j. od okrętu: dawny kadr efektów wokół oka, 12 tys. j., nie sięgał okrętu)
        {
          const gr = await sam();
          await json(`${HAK}.walka.ustawNastawy({ zasiegDzial: 3, predkosc: 'zZasiegiem' })`);
          const id = await json(`${HAK}.walka.dodajOkret('bellator', ${miejsce(gr, -150)})`);
          await klatki(10);
          await json(`${HAK}.walka.celuj({ okret: ${id}, lokalny: [0, 0, 20] })`);
          await czekaj(2500);
          await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 40, zoom: 0.024, przes: [1000, 2600, 0] })`); await czekaj(300);
          const f0 = await json(`${HAK}.walka.stats()`);
          const pR = faza(id, 1, 1500);
          // próbki w trakcie serii: najwięcej pocisków w locie i w kadrze efektów (pocisk żyje ~0,3 s, seria idzie falami)
          let fMid = null;
          for (let q = 0; q < 12; q++) {
            await klatki(4);
            const f = await json(`${HAK}.walka.stats()`);
            if (!fMid || f.fx.bullets > fMid.fx.bullets) fMid = f;
          }
          await zrzut('19e-zasieg-x3-cel-w-ruchu-wolna-daleko');
          const ruch = await pR;
          await json(`${HAK}.kamera({ tryb: 'wolna', az: -25, kat: 55, zoom: 0.16, przes: [1500, 4200, 0] })`); await czekaj(400);
          await zrzut('19f-zasieg-x3-cel-w-ruchu-po-serii-z-bliska');
          // kamera prawie pozioma (87° od pionu) za okrętem, wzdłuż linii strzału: widzi dalej niż kilka odległości oka
          await json(`${HAK}.kamera({ tryb: 'wolna', az: 20, kat: 87, zoom: 0.5, przes: [0, 0, 0] })`); await czekaj(300);
          const pH = faza(id, 1, 1500);
          let fH = null;
          for (let q = 0; q < 12; q++) { await klatki(4); const f = await json(`${HAK}.walka.stats()`); if (!fH || f.fx.bullets > fH.fx.bullets) fH = f; }
          await zrzut('19i-zasieg-x3-kamera-pozioma');
          const poz = await pH;
          wyn.poziomo = { trafieniaCelu: poz.trafieniaCelu, fx: poz.fx, pociskiWKadrze: fH.fx.bulletsDrawn, pociski: fH.fx.bullets, kadr: fH.fx.kadr, kadrSwiatel: fH.fx.kadrSwiatel, swiatla: fH.fx.swiatla };
          console.log(`zasięgi ×3, kamera pozioma: ${JSON.stringify(wyn.poziomo)}`);
          wyn.wRuchu = { ...ruch, fxDaleko: { ...ruch.fx, pociskiWKadrze: fMid.fx.bulletsDrawn, pociski: fMid.fx.bullets, kadr: fMid.fx.kadr, poczatek: fMid.fx.poczatek, kadrSwiatel: fMid.fx.kadrSwiatel, swiatla: fMid.fx.swiatla } };
          void f0;
          console.log(`zasięgi ×3, cel w ruchu, kamera daleko: ${JSON.stringify(wyn.wRuchu)}`);
          await json(`${HAK}.walka.usunOkret(${id})`);
        }
        // nastawy sprzed sceny (dawniej stałe ×2 / ×1,5 — przechodziły do dalszych scen zamiast zasięgów gry ×4 / ×3)
        if (nastawyPrzedZasiegami) await json(`${HAK}.walka.ustawNastawy(${JSON.stringify(nastawyPrzedZasiegami)})`);
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.25 })`);
        raport.sceny.zasiegi = wyn;
        // ×1: cel nietknięty (pociski gasną przed nim); ×2: bateria trafia; ×3: działa trafiają; daleko — efekty w kadrze
        const P = wyn.przebiegi, rusz = (f) => f.cel.belkiZerwane + f.cel.plytyOderwane, fd = wyn.wRuchu.fxDaleko;
        if (rusz(P.x1.dziala) + rusz(P.x1.bateria) > 0 || P.x1.dziala.trafieniaCelu + P.x1.bateria.trafieniaCelu > 0) { console.log('zasięgi: ×1 sięga celu na 5600 j.'); kod = 1; }
        if (!(P.x2.bateria.trafieniaCelu > 0)) { console.log('zasięgi: ×2 — bateria nie trafia celu na 5600 j.'); kod = 1; }
        if (!(P.x3.dziala.trafieniaCelu > 0)) { console.log('zasięgi: ×3 — działa nie trafiają celu na 5600 j.'); kod = 1; }
        if (!(wyn.poziomo.pociskiWKadrze > 0) || wyn.poziomo.pociskiWKadrze < wyn.poziomo.pociski) { console.log('zasięgi: kamera pozioma — pociski poza kadrem efektów'); kod = 1; }
        if (!(wyn.wRuchu.trafieniaCelu > 0) || !(fd.impacts + fd.cheapImpacts > 0) || !(fd.pociskiWKadrze > 0)) { console.log('zasięgi: daleka kamera — brak trafień albo efektów w kadrze'); kod = 1; }
      } else if (sc === 'wyzej') {
        // krok 3: cel 400 j. wyżej — okręt dodany nad płaszczyzną gracza, ogień działami
        await json(`${HAK}.reset()`); await czekaj(400);
        const gr = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz);
        const id = await json(`${HAK}.walka.dodajOkret('bellator', { x: ${gr.pozycja[0] + 1800}, y: ${gr.pozycja[1] + 300}, z: ${gr.pozycja[2] + 400}, kurs: 1.57 })`);
        await klatki(10);
        await json(`${HAK}.walka.celuj({ okret: ${id}, lokalny: [0, 0, 0] })`);
        await czekaj(1800);
        await json(`${HAK}.walka.ustaw({ grupa: 1 })`); await json(`${HAK}.walka.ogien(true)`);
        await czekaj(1500);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: -90, kat: 84, zoom: 0.35, przes: [900, 150, 200] })`);
        await czekaj(400);
        await zrzut('11-cel-400-wyzej-z-boku');
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.3 })`);
        await czekaj(300);
        await zrzut('11b-cel-400-wyzej-40');
        await json(`${HAK}.walka.ogien(false)`);
        const okr = await json(`${HAK}.walka.okrety()`);
        raport.sceny.wyzej = { cel: okr.find((o) => o.id === id), walka: await json(`${HAK}.walka.stats()`) };
        await json(`${HAK}.walka.usunOkret(${id})`);
      } else if (sc === 'rozpad') {
        // krok 3: rozpad kukły od ostrzału wieżami (frachtowiec: bateria główna i rakiety)
        await json(`${HAK}.reset()`); await czekaj(400);
        const gr = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz);
        const idF = await json(`${HAK}.walka.dodajOkret('frachtowiec', { x: ${gr.pozycja[0] - 1300}, y: ${gr.pozycja[1] + 100}, z: ${gr.pozycja[2] - 100}, kurs: 1.57, dzialajacy: false })`);
        await klatki(10);
        const fr = (await json(`${HAK}.walka.okrety()`)).find((o) => o.id === idF);
        await json(`${HAK}.walka.celuj({ okret: ${fr.id}, lokalny: [0, 0, 10] })`);
        await json(`${HAK}.walka.ustaw({ grupa: 2 })`); await json(`${HAK}.walka.ogien(true)`);
        const przebieg = [];
        for (let i = 0; i < 16; i++) {
          if (i === 4) await json(`${HAK}.walka.ustaw({ grupa: 3 })`);
          if (i === 9) await json(`${HAK}.walka.ustaw({ grupa: 2 })`);
          await czekaj(600);
          const o = (await json(`${HAK}.walka.okrety()`)).find((q) => q.id === fr.id);
          przebieg.push({ t: i, czesci: o?.czesci, belki: o?.belkiZerwane, plyty: o?.plytyOderwane });
          if (i === 6) { await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.4 })`); await zrzut('12-rozpad-w-toku'); }
        }
        await json(`${HAK}.walka.ogien(false)`);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 30, kat: 50, zoom: 0.8, przes: [${fr.pozycja[0] - gr.pozycja[0]}, ${fr.pozycja[1] - gr.pozycja[1]}, 0] })`);
        await czekaj(600);
        await zrzut('12b-rozpad-kukly');
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.25 })`);
        raport.sceny.rozpad = { przebieg, walka: await json(`${HAK}.walka.stats()`) };
        console.log(`rozpad: ${JSON.stringify(przebieg.at(-1))}`);
      } else if (sc === 'dodanie') {
        // krok 3: pięć okrętów dodanych w biegu — pipeline'y synchroniczne i najdłuższa klatka przy dodaniu
        await json(`${HAK}.reset()`); await czekaj(600);
        const sync0 = (await json(`${HAK}.stats()`)).pipelineSync;
        await json(`${HAK}.walka.zerujKlatki()`); await czekaj(800);
        const tlo = await json(`${HAK}.walka.klatki()`);
        await json(`${HAK}.walka.zerujKlatki()`);
        const ids = [];
        for (let i = 0; i < 5; i++) { ids.push(await json(`${HAK}.walka.dodajOkret(['bellator', 'frachtowiec', 'iron-skull'][${i} % 3])`)); await klatki(3); }
        await czekaj(600);
        const przy = await json(`${HAK}.walka.klatki()`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.12 })`); await czekaj(400);
        await zrzut('13-piec-okretow-dodanych');
        const sync1 = (await json(`${HAK}.stats()`)).pipelineSync;
        // usunięcie dwóch
        await json(`${HAK}.walka.usunOkret(${ids[0]})`);
        await json(`${HAK}.walka.usunOkret(${ids[1]})`);
        await czekaj(400);
        raport.sceny.dodanie = { ids, klatkiTlo: tlo, klatkiPrzyDodaniu: przy, pipelineSyncPrzed: sync0, pipelineSyncPo: sync1, czasyRozkazu: await json(`${HAK}.walka.ostatnioDodane()`), kosztStrony: await json(`${HAK}.walka.kosztDodania()`),
          okretyPoUsunieciu: (await json(`${HAK}.walka.okrety()`)).map((o) => o.id), pula: (await json(`${HAK}.walka.stats()`)).pulaPlyt };
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.25 })`);
        console.log(`dodanie: ${JSON.stringify(raport.sceny.dodanie)}`);
        if (sync1 > sync0) kod = 1;
      } else if (sc === 'cienie') {
        // krok 3: cień okrętu dodanego w biegu (frachtowiec nad Bellatorem) i płyt w locie — wartości okrętu w passie
        // mapy cienia (graf wspólny płyt): każdy okręt i każda płyta rzuca SWÓJ cień
        await json(`${HAK}.reset()`); await czekaj(400);
        const bel = (await json(`${HAK}.walka.okrety()`)).find((o) => o.model === 'bellator'), gr = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz);
        await json(`${HAK}.walka.dodajOkret('frachtowiec', { x: ${bel.pozycja[0] - 60}, y: ${bel.pozycja[1] + 20}, z: ${bel.pozycja[2] + 170}, kurs: 0.3, dzialajacy: false })`);
        await klatki(10);
        await json(`${HAK}.walka.ustaw({ tryb: 'test' })`);
        for (const [dx, dy] of [[150, 40], [-120, -30]]) { await json(`${HAK}.strzal('rakieta', { cel: 'bellator', dx: ${dx}, dy: ${dy}, kierunek: [0.2, -0.3, -0.93] })`); await klatki(3); }
        await czekaj(350);
        await json(`${HAK}.ustaw({ pauza: true })`);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 25, zoom: 1.3, przes: [${bel.pozycja[0] - gr.pozycja[0]}, ${bel.pozycja[1] - gr.pozycja[1]}, 0] })`);
        await czekaj(500);
        await zrzut('15-cien-okretu-i-plyt-w-locie');
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 70, kat: 55, zoom: 1.1 })`);
        await czekaj(400);
        await zrzut('15b-cien-z-boku');
        await json(`${HAK}.ustaw({ pauza: false })`);
        await json(`${HAK}.walka.ustaw({ tryb: 'wieze' })`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.25 })`);
      } else if (sc === 'walkaDaleko') {
        // krok 3 + krok 2: walka daleko od początku fizyki (przy Marsie — miliony j.): kukła F6, salwa, rozpad; wieże,
        // pociski i odłamki bez drgania (macierze wież względem gracza, iskry i kotwica płyt — początki kroku 2)
        if (await json(`${HAK}.naped ? true : false`)) await json(`${HAK}.naped.przerwij()`);
        await json(`${HAK}.reset()`); await czekaj(400);
        const kule = await json(`${HAK}.kule()`), M = kule.find((k) => k.id === 'mars');
        await json(`${HAK}.ustawGracza('mars', ${-(M.R + 9000)}, 0, 0, ${Math.PI / 2})`);
        await czekaj(1200);
        const id = await json(`${HAK}.walka.dodajOkret('bellator')`);
        await klatki(10);
        const ok = (await json(`${HAK}.walka.okrety()`)).find((o) => o.id === id), gr = (await json(`${HAK}.walka.okrety()`)).find((o) => o.gracz);
        await json(`${HAK}.walka.celuj({ okret: ${id}, lokalny: [0, 0, 20] })`);
        await czekaj(2200);
        await json(`${HAK}.walka.ustaw({ grupa: 1 })`); await json(`${HAK}.walka.ogien(true)`);
        await czekaj(1500);
        await json(`${HAK}.walka.ustaw({ grupa: 3 })`);
        await czekaj(1200);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.35 })`); await czekaj(300);
        await zrzut('16-mars-salwa-zablokowana');
        await json(`${HAK}.walka.ustaw({ grupa: 2 })`);
        await czekaj(2500);
        await json(`${HAK}.walka.ogien(false)`);
        const st = await json(`${HAK}.walka.stats()`);
        const dr = (await json(`${HAK}.naped ? true : false`)) ? await json(`${HAK}.naped.drganie(60)`) : null;
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 40, kat: 45, zoom: 0.9, przes: [${ok.pozycja[0] - gr.pozycja[0]}, ${ok.pozycja[1] - gr.pozycja[1]}, 0] })`);
        await czekaj(500);
        await zrzut('16b-mars-kukla-po-ostrzale');
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 150, kat: 35, zoom: 2.0, przes: [0, 400, 40] })`);
        await czekaj(400);
        await zrzut('16c-mars-wieze-atlasa-z-bliska');
        const cel = (await json(`${HAK}.walka.okrety()`)).find((o) => o.id === id);
        raport.sceny.walkaDaleko = { odPoczatkuFizyki: Math.round(Math.hypot(...gr.pozycja)), cel, wieze3D: st.wieze3D, rdzen: st.rdzen, drganie: dr };
        console.log(`walka daleko: ${JSON.stringify(raport.sceny.walkaDaleko)}`);
        if (st.wieze3D.maxWsp > 20000) { console.log('wieże: macierze daleko od początku (float32)'); kod = 1; }
        await json(`${HAK}.walka.usunOkret(${id})`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: 0.25 })`);
        await json(`${HAK}.reset()`); await czekaj(400);
      } else if (sc === 'testowa') {
        // krok 3: broń testowa z dema pod F7 (promień z kamery) — dalej działa
        await json(`${HAK}.reset()`); await czekaj(400);
        await json(`${HAK}.walka.ustaw({ tryb: 'test' })`);
        const w = [];
        for (const b of ['ciezka', 'rakieta', 'ciezka']) { w.push(await json(`${HAK}.strzal('${b}', { cel: 'bellator', kierunek: [0.1, 0.5, -0.85] })`)); await klatki(4); }
        await czekaj(800);
        await zrzut('14-bron-testowa-F7');
        await json(`${HAK}.walka.ustaw({ tryb: 'wieze' })`);
        raport.sceny.testowa = { strzaly: w, tryb: await json(`${HAK}.walka.tryb`) };
        if (!w.some((x) => x && x.trafienie)) { console.log('broń testowa nie trafiła'); kod = 1; }
      } else if (sc === 'wysokosc') {
        await json(`${HAK}.reset()`); await czekaj(400);
        raport.sceny.wysokoscTaran = await json(`${HAK}.taran(40, 'gora')`);
        await czekaj(300);
        const st = await json(`${HAK}.stats()`);
        await json(`${HAK}.kamera({ zoom: 0.4 })`); await czekaj(200);
        await zrzut('05-gracz-nad-kukla');
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 90, kat: 84, zoom: 0.3 })`);
        await czekaj(500);
        await zrzut('05b-gracz-nad-kukla-z-boku');
        await json(`${HAK}.kamera({ tryb: 'zablokowana' })`);
        raport.sceny.wysokosc = { gracz: st.gracz, kukly: st.fizyka.kukly.map((k) => ({ model: k.model, pozycja: k.pozycja })) };
      } else if (sc === 'zoom') {
        await json(`${HAK}.reset()`); await czekaj(300);
        // migotanie głębi: w pauzie zoom × 1,002 między dwoma zrzutami — piksele okrętu, które się zmieniły (z-fighting
        // płyt i belek przełącza całe płaty; zwykła zmiana skali — tylko brzegi)
        await json(`${HAK}.ustaw({ pauza: true })`);
        const migotanie = {};
        // granicaKadru — najdalszy kadr bitwy (Atlas 10% wysokości kadru, `KADR_BITWY.granica`; długość obrysu 1704 j.)
        for (const [nazwa, z] of [['daleko', 0.02], ['granicaKadru', +(0.1 * H / 1704).toFixed(5)], ['srednio', 0.19], ['blisko', 1.6]]) {
          await json(`${HAK}.kamera({ zoom: ${z} })`); await czekaj(400);
          await zrzut(`06-zoom-${nazwa}`);
          const r = await json(`${HAK}.rzutGracza()`), kk = (await json(`${HAK}.stats()`)).kamera;
          await json(`${HAK}.kamera({ zoom: ${z * 1.002} })`); await czekaj(300);
          const fB = join(out, '_zoom-b.png'); await screenshotPng(cdp, fB);
          const d = roznicaPikseli(readPng(join(out, `06-zoom-${nazwa}.png`)), readPng(fB), r, 40);
          rmSync(fB, { force: true });
          migotanie[nazwa] = { zoom: z, odleglosc: kk.odleglosc, near: kk.near, far: kk.far, rozdzielczoscGlebiPrzyOkrecie: +((kk.odleglosc ** 2) / (kk.near * 2 ** 24)).toExponential(2), ...d, ulamek: +(d.pikseleRoznicy / Math.max(1, d.pikseleProstokata)).toFixed(4) };
        }
        await json(`${HAK}.ustaw({ pauza: false })`);
        raport.sceny.zoom = { migotanie };
        console.log(`głębia: ${Object.entries(migotanie).map(([n, m]) => `${n} d ${Math.round(m.odleglosc)} near ${m.near} far ${m.far} krok ${m.rozdzielczoscGlebiPrzyOkrecie} j., zmiana px okrętu ${(m.ulamek * 100).toFixed(2)}%`).join('; ')}`);
        await json(`${HAK}.kamera({ zoom: ${(H / 4800).toFixed(4)} })`); await czekaj(300);
      } else if (sc === 'jedenSwiat') {
        // JEDEN ŚWIAT 3D: te same pozycje ciał w obu kamerach, prawdziwe przesłanianie przez kulę Ziemi (obie kamery)
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${HAK}.ustaw({ pauza: true })`);
        const kule = await json(`${HAK}.kule()`), Z = kule.find((k) => k.id === 'earth'), R = Z.R;
        const miejsca = [
          { nazwa: 'przed', dx: 0, dy: -(R + 9000), z: 0, widoczny: true },
          { nazwa: 'za', dx: 0, dy: R + 3000, z: 0, widoczny: false },
          { nazwa: 'biegun', dx: 0, dy: 0, z: R + 500, widoczny: true }
        ];
        // kamera 40° (rzut równoległy) i wolna z tego samego kierunku (azymut 0, 40° od pionu) z daleka (oko za kulą)
        // jedna kamera perspektywy z daleka (oko poza kulą Ziemi): zablokowana (z południa, 40°) i wolna z innego kierunku
        const kamery = [{ nazwa: 'zablokowana', o: { tryb: 'zablokowana', zoom: 0.008 } }, { nazwa: 'wolna', o: { tryb: 'wolna', az: 20, kat: 50, zoom: 0.008 } }];
        const wyniki = [];
        const roznica = (a, b, r) => {
          let n = 0, w = 0;
          const x0 = Math.max(0, Math.floor(r.x0)), x1 = Math.min(a.width - 1, Math.ceil(r.x1)), y0 = Math.max(0, Math.floor(r.y0)), y1 = Math.min(a.height - 1, Math.ceil(r.y1));
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const i = (y * a.width + x) * 4; w++;
            if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > 20) n++;
          }
          return { pikseleRoznicy: n, pikseleProstokata: w };
        };
        const pozycjeA = {};
        for (const m of miejsca) {
          await json(`${HAK}.ustawGracza('earth', ${m.dx}, ${m.dy}, ${m.z}, ${Math.PI / 2})`);
          for (const k of kamery) {
            await json(`${HAK}.kamera(${JSON.stringify(k.o)})`);
            await czekaj(600);
            const plikA = `08-jeden-swiat-${m.nazwa}-${k.nazwa}`;
            await zrzut(plikA);
            const rzut = await json(`${HAK}.rzutGracza()`);
            await json(`${HAK}.pokazGracza(false)`); await czekaj(300);
            const fB = join(out, `_bez-gracza.png`); await screenshotPng(cdp, fB);
            await json(`${HAK}.pokazGracza(true)`); await czekaj(200);
            const d = roznica(readPng(join(out, `${plikA}.png`)), readPng(fB), rzut);
            rmSync(fB, { force: true });
            const widoczny = d.pikseleRoznicy >= Math.max(12, 0.01 * d.pikseleProstokata);
            const st = await json(`${HAK}.stats()`);
            wyniki.push({ miejsce: m.nazwa, kamera: k.nazwa, oczekiwany: m.widoczny, widoczny, ...d, rzut, gracz: st.gracz?.pozycja, wlot: st.wlot });
            if (widoczny !== m.widoczny) { console.log(`JEDEN ŚWIAT: ${m.nazwa} / ${k.nazwa} — widoczny ${widoczny}, oczekiwany ${m.widoczny} (${d.pikseleRoznicy} px różnicy)`); kod = 1; }
            pozycjeA[k.nazwa] = await json(`${HAK}.pozycjeCial()`);
          }
          // pozycje i skale ciał: te same w obu kamerach
          const a = pozycjeA.zablokowana, b = pozycjeA.wolna;
          for (let i = 0; i < a.length; i++) {
            const pa = a[i], pb = b[i];     // ta sama lista ciał (kolejność `window._entities`)
            if (!pb || Math.abs(pa.x - pb.x) > 1e-6 || Math.abs(pa.y - pb.y) > 1e-6 || Math.abs(pa.z - pb.z) > 1e-6 || Math.abs(pa.s - pb.s) > 1e-6 * Math.max(1, pa.s)) {
              console.log(`JEDEN ŚWIAT: ciało ${pa.id} różni się między kamerami ${JSON.stringify(pa)} ↔ ${JSON.stringify(pb)}`); kod = 1;
            }
          }
        }
        // wielokrotny Alt (przełącznik kamery) nie rusza świata: ciała i gracz te same
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`); await czekaj(300);
        const przed = { ciala: await json(`${HAK}.pozycjeCial()`), gracz: (await json(`${HAK}.stats()`)).gracz.pozycja };
        for (let i = 0; i < 7; i++) { await alt(); await czekaj(120); }
        await alt(); await czekaj(900);
        const po = { ciala: await json(`${HAK}.pozycjeCial()`), gracz: (await json(`${HAK}.stats()`)).gracz.pozycja };
        const altStaly = JSON.stringify(przed) === JSON.stringify(po);
        if (!altStaly) { console.log('JEDEN ŚWIAT: Alt zmienił pozycje świata'); kod = 1; }
        await json(`${HAK}.ustaw({ pauza: false })`);
        raport.sceny.jedenSwiat = { R, wyniki, altStaly, ciala: pozycjeA.zablokowana };
        console.log(`jeden świat: ${wyniki.map((w) => `${w.miejsce}/${w.kamera}: ${w.widoczny ? 'widoczny' : 'zasłonięty'} (${w.pikseleRoznicy} px)`).join('; ')}; Alt bez zmian ${altStaly}`);
      } else if (sc === 'slonce') {
        // NOWE SŁOŃCE I BLASK (reguła `planety`, „Nowa gra: Słońce i blask”; src/3d/slonce/): pary dawne / nowe z tych
        // samych kadrów (Merkury, Ziemia, Jowisz, Neptun — skala orbit z `--query orbity=N`), Słońce przy kamerze
        // zablokowanej (Merkury: tarcza zagląda u góry kadru), wschód zza krawędzi Ziemi (seria: widoczność z sondy
        // narasta), Słońce za ringiem i za kadłubem, koszt GPU / CPU (Słońce w kadrze, poza kadrem, zasłonięte; dawne /
        // nowe). Wybory przez hak modułu `window.__gra.slonce.ustaw` — przez rejestr przełączników, jak z panelu F2.
        const slonce = (o) => json(`${HAK}.slonce.ustaw(${JSON.stringify(o)})`);
        const sonda = () => json(`(async () => { const C = ${HAK}.wnetrze.Core3D; const f = C._blask ? new Float32Array(await C.renderer.getArrayBufferAsync(C._blask.bufor)) : null; const s = f ? { widocznosc: f[0], srodek: [f[1], f[2]], zmierzona: f[3] } : {}; return { ...s, ...C.slonceStats, kat: C.slonceNowe?.katPrawdziwy ?? null }; })()`);
        // skala z gry (domyślna ×10 albo nadpisanie `--query orbity=N`)
        const pref = `20-slonce-x${(await json(`${HAK}.przelaczniki?.wartosc?.('orbity') ?? null`)) ?? ((args.query || '').match(/orbity=(\d+)/)?.[1] || 1)}`;
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${HAK}.ustaw({ pauza: true })`);
        const kule = await json(`${HAK}.kule()`), S = kule.find((k) => k.id === 'sun');
        const ziemiaRing = await json(`(async () => { const L = (await import('/src/3d/haloRing/haloRingLayout.js')).computeHaloRingLayout(window.planets.find((p) => p.id === 'earth')); return { inner: L.innerRadius, outer: L.outerRadius }; })()`);
        // kierunek do Słońca od ciała (scena: x wschód, y północ) i azymut kamery patrzącej w tę stronę (az = atan2(−dx, dy))
        const doSlonca = (k) => { const dx = S.x - k.x, dy = -(S.y - k.y), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
        const azNa = (d) => Math.atan2(-d[0], d[1]) * 180 / Math.PI;
        // odległość oka od okrętu przy zoomie (kamera.js: d = H / (2 · zoom · tg(FOV / 2))) — oko stoi MIĘDZY okrętem a ciałem,
        // gdy patrzy w Słońce od strony dnia: odstęp okrętu od ciała musi ją objąć (inaczej oko w ringu / atmosferze)
        const oko = (zoom) => H / (2 * zoom * Math.tan(25 * Math.PI / 180));
        const wyniki = {};
        const para = async (nazwa, ustawKadr) => {
          const w = {};
          for (const wariant of ['dawne', 'nowe']) {
            await slonce({ wariant, blask: 'sredni' });
            await ustawKadr(); await czekaj(900);
            await zrzut(`${pref}-${nazwa}-${wariant}`);
            w[wariant] = await sonda();
          }
          wyniki[nazwa] = w;
          console.log(`słońce ${nazwa}: kąt ${(w.nowe.kat * 180 / Math.PI).toFixed(2)}°, siła ${w.nowe.sila.toFixed(2)}, welon ${w.nowe.welon.toFixed(2)}, widoczność ${w.nowe.widocznosc?.toFixed(3)}`);
        };
        // 0) BARWY SŁOŃCA (przełącznik „Barwa Słońca”, decyzja użytkownika 2026-12-14: „trochę za białe”): dzisiejsza /
        //    cieplejsza / pomarańczowa z tych samych kadrów — Ziemia, Wenus, Merkury (z bliska), Jowisz i kamera zablokowana
        //    przy Merkurym; przy każdym zrzucie położenie tarczy w px (`slonceStats` x, y, R — pół wysokości kadru), do odczytu
        //    barwy środka, brzegu i blasku ze zrzutu. `--tylkoBarwy 1` — tylko ta seria (+ przełączenia).
        if (!args.tylkoKoszt) {
          const barwy = {};
          const kadryBarw = ['earth', 'venus', 'mercury', 'jupiter'].map((id) => {
            const k = kule.find((c) => c.id === id), d = doSlonca(k);
            const odl = (id === 'earth' ? ziemiaRing.outer : 1.6 * k.R) + k.atm + 4000 + 1.3 * oko(0.08);
            return [id, async () => {
              await json(`${HAK}.ustawGracza('${id}', ${d[0] * odl}, ${d[1] * odl}, 0, ${Math.PI / 2})`);
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 89, zoom: 0.08, przes: [0, 0, 0] })`);
            }];
          });
          {
            const merk = kule.find((c) => c.id === 'mercury'), odlZ = Math.hypot(merk.x - S.x, merk.y - S.y);
            kadryBarw.push(['zablokowana-merkury', async () => {
              await json(`${HAK}.ustawGracza('sun', 0, ${-odlZ}, 0, ${Math.PI / 2})`);
              await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.08, przes: [0, 0, 0] })`);
            }]);
          }
          for (const [nazwa, ustawKadr] of (args.barwyR2 ? [] : kadryBarw)) {
            barwy[nazwa] = {};
            for (const barwa of ['dzisiejsza', 'cieplejsza', 'pomaranczowa']) {
              await slonce({ wariant: 'nowe', blask: 'sredni', barwa });
              await ustawKadr(); await czekaj(900);
              await zrzut(`${pref}-barwa-${nazwa}-${barwa}`);
              const st = await json(`(() => { const C = ${HAK}.wnetrze.Core3D, s = C.slonceStats, n = C.slonceNowe; return { x: s.x, y: s.y, R: s.R, sila: s.sila, welon: s.welon, kat: n?.katPrawdziwy ?? null, barwa: n ? [...n.barwa] : null, rad: n ? [...n.rad] : null }; })()`);
              barwy[nazwa][barwa] = st;
            }
            const b = barwy[nazwa].cieplejsza;
            console.log(`barwy ${nazwa}: kąt ${((b.kat || 0) * 180 / Math.PI).toFixed(2)}°, tarcza (${b.x?.toFixed(3)}, ${b.y?.toFixed(3)}) R ${b.R?.toFixed(4)}, barwa cieplejsza ${b.barwa?.map((v) => v.toFixed(2)).join(' / ')}`);
          }
          await slonce({ wariant: 'nowe', blask: 'sredni', barwa: 'cieplejsza' });
          wyniki.barwy = barwy;
          // 0b) MASKA I WYGASZANIE BARWY PO KRZYWEJ (`--barwyR2 1` — tylko ta seria): (a) wystrzały ciężkiej broni z kamery
          //     przez kadr na tle tarczy z bliska Merkurego (barwa cieplejsza; zrzut przed i w trakcie serii — błyski,
          //     smugi, kadłub nie mają brać barwy Słońca); (b) tarcza wychodząca za brzeg kadru: azymut, przy którym siła
          //     blasku spada do 0 (bisekcja po `slonceStats.sila`), zrzuty tuż przed i tuż za nim — barwa nie ma zniknąć skokiem
          if (args.barwyR2) {
            const m = kule.find((c) => c.id === 'mercury'), dm = doSlonca(m), odlM = 1.6 * m.R + 4000 + 1.3 * oko(0.2);
            const r2 = {};
            await slonce({ wariant: 'nowe', blask: 'sredni', barwa: 'cieplejsza' });
            // (a) wybuchy trafień na kukle (Bellator) stojącej na tle tarczy — z Ziemi, gracz 2200 j. za kukłą (od Słońca),
            //     kamera wolna w Słońce; A/B w jednym przebiegu: `Core3D._blask.uBlaskAB` 2 (przed rundą 2) / 1 (teraz)
            {
              await json(`${HAK}.reset()`); await czekaj(600);
              const z = kule.find((c) => c.id === 'earth'), d = doSlonca(z);
              const poz = await json(`(() => { const f = ${HAK}.wnetrze.fiz; const b = f.okrety.find((o) => o.d.klucz === 'bellator') || f.kukly[0]; const p = b.model.bodies[0].pos; return [p.x, p.y, p.z]; })()`);
              await json(`${HAK}.ustawGracza('_', ${poz[0] - d[0] * 2200}, ${poz[1] - d[1] * 2200}, ${poz[2]}, ${Math.PI / 2})`);
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 88, zoom: 0.12, przes: [0, 0, 0] })`);
              await czekaj(900);
              for (const [ab, nazwa] of [[2, 'przed'], [1, 'po']]) {
                await json(`(${HAK}.wnetrze.Core3D._blask.uBlaskAB.value = ${ab})`);
                await json(`${HAK}.ustaw({ pauza: false })`);
                await klatki(4);
                await zrzut(`${pref}-r2-wybuch-${nazwa}-0`);
                for (let i = 0; i < 6; i++) {
                  await json(`${HAK}.strzal('${i % 3 === 2 ? 'rakieta' : 'ciezka'}', { cel: 'bellator', dx: ${-120 + i * 45}, dy: ${(i % 2) * 60 - 30}, kierunek: [${d[0].toFixed(4)}, ${d[1].toFixed(4)}, -0.25] })`);
                  await klatki(2);
                }
                for (let k = 1; k <= 3; k++) { await klatki(6); await zrzut(`${pref}-r2-wybuch-${nazwa}-${k}`); }
                await json(`${HAK}.ustaw({ pauza: true })`); await czekaj(1500);
              }
              await json(`(${HAK}.wnetrze.Core3D._blask.uBlaskAB.value = 1)`);
            }
            // (b) brzeg kadru: az od kierunku na Słońce w bok, bisekcja granicy siły blasku
            await json(`${HAK}.ustawGracza('mercury', ${dm[0] * odlM}, ${dm[1] * odlM}, 0, ${Math.PI / 2})`);
            await czekaj(600);
            const sila = async (daz) => {
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azNa(dm) + daz).toFixed(4)}, kat: 89, zoom: 0.08, przes: [0, 0, 0] })`);
              await klatki(3);
              return (await json(`${HAK}.wnetrze.Core3D.slonceStats`)).sila;
            };
            let lo = 0, hi = 179;
            if ((await sila(lo)) > 0 && !((await sila(hi)) > 0)) {
              for (let k = 0; k < 16; k++) { const mid = (lo + hi) / 2; if ((await sila(mid)) > 0) lo = mid; else hi = mid; }
              r2.brzegAz = { lo, hi };
              for (const [nazwa, daz] of [['przed', lo - 0.6], ['tuz-przed', lo], ['tuz-za', hi], ['za', hi + 0.6]]) {
                const s = await sila(daz); await czekaj(500);
                await zrzut(`${pref}-r2-brzeg-${nazwa}`);
                r2[nazwa] = { daz, sila: s };
              }
            } else r2.brzegAz = null;
            console.log(`barwy r2: brzeg ${JSON.stringify(r2)}`);
            wyniki.barwyR2 = r2;
          }
        }
        if (!args.tylkoKoszt && !args.tylkoBarwy) {
          // 1) z okolic planet: gracz po stronie Słońca, kamera wolna za okrętem patrzy w Słońce (1° nad płaszczyzną)
          for (const id of ['mercury', 'earth', 'jupiter', 'neptune']) {
            const k = kule.find((c) => c.id === id), d = doSlonca(k);
            const odl = (id === 'earth' ? ziemiaRing.outer : 1.6 * k.R) + k.atm + 4000 + 1.3 * oko(0.08);
            await para(`${id}`, async () => {
              await json(`${HAK}.ustawGracza('${id}', ${d[0] * odl}, ${d[1] * odl}, 0, ${Math.PI / 2})`);
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 89, zoom: 0.08, przes: [0, 0, 0] })`);
            });
          }
          // 2) kamera zablokowana (z południa, 40° od pionu): gracz na południe od Słońca w odległości Merkurego —
          //    tarcza x1 (~30° promienia) zagląda u góry kadru, blask wchodzi w kadr
          {
            const merk = kule.find((c) => c.id === 'mercury');
            const odl = Math.hypot(merk.x - S.x, merk.y - S.y);
            await para('zablokowana-merkury', async () => {
              await json(`${HAK}.ustawGracza('sun', 0, ${-odl}, 0, ${Math.PI / 2})`);
              await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.08, przes: [0, 0, 0] })`);
            });
            // tarcza Merkurego (×1: ~39° promienia) WCHODZĄCA BOKIEM w kadr: środek 70° w bok od osi kamery (przy 32:9 pół FOV
            // w poziomie ~59°, brzeg na ~31° od osi) — blask, welon i sonda mają być (rzut z kątów, `rzutTarczy`)
            const mm = kule.find((c) => c.id === 'mercury'), dmm = doSlonca(mm), odlMM = 1.6 * mm.R + 4000 + 1.3 * oko(0.08);
            await para('merkury-bokiem', async () => {
              await json(`${HAK}.ustawGracza('mercury', ${dmm[0] * odlMM}, ${dmm[1] * odlMM}, 0, ${Math.PI / 2})`);
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azNa(dmm) + 70).toFixed(3)}, kat: 89, zoom: 0.08, przes: [0, 0, 0] })`);
            });
            await para('zablokowana-ziemia', async () => {
              const z = kule.find((c) => c.id === 'earth');
              await json(`${HAK}.ustawGracza('sun', 0, ${-Math.hypot(z.x - S.x, z.y - S.y)}, 0, ${Math.PI / 2})`);
              await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.08, przes: [0, 0, 0] })`);
            });
          }
          // 3) WSCHÓD ZZA KRAWĘDZI ZIEMI: gracz za Ziemią (po stronie nocnej), przesuwa się w bok — tarcza wychodzi zza limbu;
          //    seria klatek z odczytem sondy (widoczność ma rosnąć płynnie, bez skoku)
          await slonce({ wariant: 'nowe', blask: 'sredni' });
          {
            const z = kule.find((c) => c.id === 'earth'), d = doSlonca(z), bok = [-d[1], d[0]];
            const za = ziemiaRing.outer + 9000;
            const seria = [];
            for (let i = 0; i <= 12; i++) {
              const b = z.R * (0.55 + 0.05 * i);
              await json(`${HAK}.ustawGracza('earth', ${-d[0] * za + bok[0] * b}, ${-d[1] * za + bok[1] * b}, 7000, ${Math.PI / 2})`);
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 88, zoom: 0.06, przes: [0, 0, 0] })`);
              await czekaj(i === 0 ? 900 : 350);
              const s = await sonda();
              seria.push({ krok: i, bok: Math.round(b), widocznosc: +(s.widocznosc ?? 0).toFixed(3), zmierzona: +(s.zmierzona ?? 0).toFixed(3), sila: +s.sila.toFixed(3) });
              await zrzut(`${pref}-wschod-${String(i).padStart(2, '0')}`);
            }
            wyniki.wschod = seria;
            console.log(`wschód zza Ziemi: widoczność ${seria.map((q) => q.widocznosc).join(' → ')}`);
            // narastanie w czasie: ten sam kadr po skoku 0 → pełna widoczność, odczyt co klatkę (τ wygładzenia)
            await json(`${HAK}.ustawGracza('earth', ${-d[0] * za + bok[0] * z.R * 0.5}, ${-d[1] * za + bok[1] * z.R * 0.5}, 7000, ${Math.PI / 2})`);
            await czekaj(700);
            await json(`${HAK}.ustawGracza('earth', ${-d[0] * za + bok[0] * z.R * 1.4}, ${-d[1] * za + bok[1] * z.R * 1.4}, 7000, ${Math.PI / 2})`);
            const czas = [];
            for (let i = 0; i < 12; i++) { await klatki(1); const s = await sonda(); czas.push(+(s.widocznosc ?? 0).toFixed(3)); }
            wyniki.narastanieWCzasie = czas;
            console.log(`narastanie w czasie (klatki): ${czas.join(' → ')}`);
          }
          // 4) ZA RINGIEM: gracz po stronie nocnej poza ringiem, wzrok wzdłuż płaszczyzny przez pas ringu obok kuli
          {
            const z = kule.find((c) => c.id === 'earth'), d = doSlonca(z), bok = [-d[1], d[0]];
            const za = ziemiaRing.outer + 6000, b = (ziemiaRing.inner + z.R) * 0.5 + 0.5 * (ziemiaRing.inner - z.R) * 0.5;
            await para('za-ringiem', async () => {
              await json(`${HAK}.ustawGracza('earth', ${-d[0] * za + bok[0] * b}, ${-d[1] * za + bok[1] * b}, 0, ${Math.PI / 2})`);
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 89.5, zoom: 0.05, przes: [0, 0, 0] })`);
            });
          }
          // 5) ZA KADŁUBEM ATLASA: z Neptuna (mała tarcza) kamera blisko okrętu, cel kamery przesuwany w bok — kadłub
          //    przechodzi przez tarczę; seria z odczytem sondy
          {
            const n = kule.find((c) => c.id === 'neptune'), d = doSlonca(n), bok = [-d[1], d[0]];
            const odl = 1.6 * n.R + n.atm + 4000 + 1.3 * oko(0.5);
            await json(`${HAK}.ustawGracza('neptune', ${d[0] * odl}, ${d[1] * odl}, 0, ${Math.PI / 2})`);
            const kad = [];
            for (const [i, s0] of [[0, -900], [1, -400], [2, -150], [3, 0], [4, 150], [5, 400], [6, 900]].map((q) => q)) {
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 89.6, zoom: 0.5, przes: [${bok[0]} * ${s0}, ${bok[1]} * ${s0}, 0] })`);
              await czekaj(i === 0 ? 900 : 400);
              const s = await sonda();
              kad.push({ przes: s0, widocznosc: +(s.widocznosc ?? 0).toFixed(3), sila: +s.sila.toFixed(3) });
              await zrzut(`${pref}-za-kadlubem-${i}`);
            }
            await slonce({ wariant: 'dawne' }); await czekaj(700); await zrzut(`${pref}-za-kadlubem-3-dawne`); await slonce({ wariant: 'nowe' });
            wyniki.zaKadlubem = kad;
            console.log(`za kadłubem: widoczność ${kad.map((q) => q.widocznosc).join(' → ')}`);
          }
          // 6) POZIOMY BLASKU (Ziemia): słaby / średni / mocny
          {
            const z = kule.find((c) => c.id === 'earth'), d = doSlonca(z), odl = ziemiaRing.outer + z.atm + 4000 + 1.3 * oko(0.08);
            await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${Math.PI / 2})`);
            await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 89, zoom: 0.08, przes: [0, 0, 0] })`);
            for (const blask of ['slaby', 'sredni', 'mocny']) { await slonce({ wariant: 'nowe', blask }); await czekaj(600); await zrzut(`${pref}-blask-${blask}`); }
            await slonce({ blask: 'sredni' });
          }
          // 6c) CZYTELNOŚĆ DOM nad blaskiem: panel przełączników (F2, hak `__gra.przelaczniki.panel`), kokpit i znaczniki
          //     planet przy tarczy w kadrze — Ziemia (blask średni i mocny), Merkury na wprost i bokiem (blask mocny)
          {
            const z = kule.find((c) => c.id === 'earth'), d = doSlonca(z), odl = ziemiaRing.outer + z.atm + 4000 + 1.3 * oko(0.08);
            const m = kule.find((c) => c.id === 'mercury'), dm = doSlonca(m), odlM = 1.6 * m.R + 4000 + 1.3 * oko(0.08);
            const kadry = [
              ['ziemia-sredni', 'earth', d, odl, 0, 'sredni'], ['ziemia-mocny', 'earth', d, odl, 0, 'mocny'],
              ['merkury-mocny', 'mercury', dm, odlM, 0, 'mocny'], ['merkury-bokiem-mocny', 'mercury', dm, odlM, 70, 'mocny']
            ];
            const panel = await json(`!!(${HAK}.przelaczniki && ${HAK}.przelaczniki.panel)`);
            for (const [nazwa, id, dd, o, daz, blask] of kadry) {
              await slonce({ wariant: 'nowe', blask });
              await json(`${HAK}.ustawGracza('${id}', ${dd[0] * o}, ${dd[1] * o}, 0, ${Math.PI / 2})`);
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azNa(dd) + daz).toFixed(3)}, kat: 89, zoom: 0.08, przes: [0, 0, 0] })`);
              if (panel) await json(`${HAK}.przelaczniki.panel(true)`);
              await czekaj(800);
              await zrzut(`${pref}-dom-${nazwa}`);
              if (panel) await json(`${HAK}.przelaczniki.panel(false)`);
            }
            await slonce({ wariant: 'nowe', blask: 'sredni' });
            if (!panel) console.log('CZYTELNOŚĆ: brak haka panelu przełączników');
          }
        } // koniec zrzutów (--tylkoKoszt 1 — sam pomiar)
        // 6b) PRZEŁĄCZENIA bez kompilacji w klatce: nowe → dawne → nowe i każda siła blasku — licznik pipeline'ów
        //     synchronicznych strony (stats().pipelineSync) ma nie urosnąć (rozgrzewka bierze też dawną kulę i koronę)
        {
          const z = kule.find((c) => c.id === 'earth'), d = doSlonca(z), odl = ziemiaRing.outer + z.atm + 4000 + 1.3 * oko(0.08);
          await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${Math.PI / 2})`);
          await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 89, zoom: 0.08, przes: [0, 0, 0] })`);
          await czekaj(500);
          const s0 = (await json(`${HAK}.stats()`)).pipelineSync;
          const kroki = [{ wariant: 'dawne' }, { wariant: 'nowe' }, { blask: 'slaby' }, { blask: 'mocny' }, { blask: 'sredni' }, { barwa: 'dzisiejsza' }, { barwa: 'pomaranczowa' }, { barwa: 'cieplejsza' }, { wariant: 'dawne' }, { wariant: 'nowe' }];
          const po = [];
          for (const k of kroki) { await slonce(k); await czekaj(400); po.push({ ...k, pipelineSync: (await json(`${HAK}.stats()`)).pipelineSync - s0 }); }
          wyniki.przelaczenia = po;
          const n = po[po.length - 1].pipelineSync;
          console.log(`przełączenia (nowe ↔ dawne, siły blasku, barwy): pipeline'y synchroniczne +${n}`);
          if (n > 0) { console.log(`PRZEŁĄCZENIA: ${JSON.stringify((await json(`${HAK}.stats()`)).pipelineSyncNazwy)}`); kod = 1; }
        }
        // 7) KOSZT w JEDNYM przebiegu (maszyna bywa dzielona — osobnych przebiegów nie porównujemy): na tej samej stronie
        //    i w tym samym kadrze warianty dawne / nowe / nowe bez blasku na zmianę, co kilkadziesiąt klatek, `--rundy N`
        //    (domyślnie 6) rund × 5 odczytów `Core3D.gpuFrameMs` i CPU klatki; mediana i rozrzut (kwartyle). Kadry: Słońce
        //    w kadrze (Ziemia, Merkury), poza kadrem (odwrócona kamera), zasłonięte (za Ziemią). `--bezKosztu 1` — bez
        //    pomiaru, `--tylkoKoszt 1` — bez zrzutów.
        const kwart = (a) => { const v = a.slice().sort((x, y) => x - y), q = (f) => v[Math.min(v.length - 1, Math.floor(f * v.length))]; return { med: +q(0.5).toFixed(3), q1: +q(0.25).toFixed(3), q3: +q(0.75).toFixed(3), n: v.length }; };
        const koszt = {};
        const WARIANTY = [['dawne', { wariant: 'dawne', bezBlasku: false }], ['nowe', { wariant: 'nowe', bezBlasku: false }], ['noweBezBlasku', { wariant: 'nowe', bezBlasku: true }]];
        const mierz = async (nazwa, ustawKadr) => {
          await ustawKadr(); await czekaj(600);
          const g = {}, c = {};
          for (const [w] of WARIANTY) { g[w] = []; c[w] = []; }
          for (let k = 0; k < (Number(args.rundy) || 6); k++) for (const [w, o] of WARIANTY) {
            await slonce(o); await czekaj(300);
            // odczyt dopiero po NOWEJ próbce zegara GPU (Core3D.gpuFrameSamples) — przy zajętym GPU wyniki wracają z opóźnieniem
            // i ten sam stary odczyt wpadał do kilku wariantów
            for (let i = 0; i < 6; i++) {
              const n0 = await json(`${HAK}.wnetrze.Core3D.gpuFrameSamples`);
              const t0 = Date.now();
              while (Date.now() - t0 < 4000 && (await json(`${HAK}.wnetrze.Core3D.gpuFrameSamples`)) === n0) await klatki(2);
              const s = await json(`${HAK}.stats()`); g[w].push(s.klatka.gpuMs); c[w].push(s.klatka.cpuMs);
            }
          }
          await slonce({ wariant: 'nowe', bezBlasku: false });
          koszt[nazwa] = {};
          for (const [w] of WARIANTY) koszt[nazwa][w] = { gpu: kwart(g[w]), cpu: kwart(c[w]) };
          const t = (w) => `${koszt[nazwa][w].gpu.med} [${koszt[nazwa][w].gpu.q1}–${koszt[nazwa][w].gpu.q3}]`;
          console.log(`koszt ${nazwa} (GPU ms, mediana [kwartyle]): dawne ${t('dawne')}, nowe ${t('nowe')}, nowe bez blasku ${t('noweBezBlasku')}`);
        };
        if (!args.bezKosztu && !args.tylkoBarwy) {
          const z = kule.find((c) => c.id === 'earth'), d = doSlonca(z), odl = ziemiaRing.outer + z.atm + 4000 + 1.3 * oko(0.08);
          const m = kule.find((c) => c.id === 'mercury'), dm = doSlonca(m), odlM = 1.6 * m.R + 4000 + 1.3 * oko(0.08);
          await mierz('wKadrzeZiemia', async () => { await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${Math.PI / 2})`); await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 89, zoom: 0.08 })`); });
          await mierz('wKadrzeMerkury', async () => { await json(`${HAK}.ustawGracza('mercury', ${dm[0] * odlM}, ${dm[1] * odlM}, 0, ${Math.PI / 2})`); await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(dm).toFixed(3)}, kat: 89, zoom: 0.08 })`); });
          await mierz('pozaKadrem', async () => { await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${Math.PI / 2})`); await json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azNa(d) + 180).toFixed(3)}, kat: 89, zoom: 0.08 })`); });
          const za = ziemiaRing.outer + 9000;
          await mierz('zasloniete', async () => { await json(`${HAK}.ustawGracza('earth', ${-d[0] * za}, ${-d[1] * za}, 7000, ${Math.PI / 2})`); await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 88, zoom: 0.06 })`); });
        }
        await slonce({ wariant: 'nowe', blask: 'sredni' });
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`);
        await json(`${HAK}.ustaw({ pauza: false })`);
        await json(`${HAK}.reset()`); await czekaj(300);
        const st = await json(`${HAK}.stats()`);
        raport.sceny.slonce = { query: args.query || '', wyniki, koszt, pipelineSync: st.pipelineSync, bledy: st.bledy.length };
      } else if (sc === 'smugi') {
        // SMUGI SŁOŃCA („god rays”, reguła `planety`, „Nowa gra: Słońce i blask” — SMUGI; src/3d/slonce/smugiSlonca.js).
        // Kadry (każdy w wariantach wyłączone / subtelne / mocne — przełącznik w grze „Smugi Słońca” przez hak `__gra.slonce`):
        // 1 kamera wolna za rufą Atlasa w Słońce, okręt zasłania CZĘŚĆ tarczy; 2 okręt zasłania całą tarczę; 3 okręt obok
        // tarczy; 4 wschód zza limbu Ziemi; 5 Słońce tuż za krawędzią kadru; 6 przez ring Ziemi. Skala układu z `--query
        // orbity=N`. Potem seria 8 klatek przy powolnym obrocie kamery (różnica sąsiednich klatek ze smugami i bez —
        // migotanie), pipeline'y synchroniczne po przełączeniach, koszt GPU wył. / wł. na zmianę na tej samej stronie
        // (`--smugiRundy N`, `--smugiTylkoKoszt 1` — bez zrzutów, `--smugiBezKosztu 1`).
        const slonce = (o) => json(`${HAK}.slonce.ustaw(${JSON.stringify(o)})`);
        const pref = `30-smugi-x${(args.query || '').match(/orbity=(\d+)/)?.[1] || 1}`;
        const POZ = ['wylaczone', 'subtelne', 'mocne'];
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${HAK}.ustaw({ pauza: true })`);
        await slonce({ wariant: 'nowe', blask: 'sredni', smugi: 'mocne' });
        const kule = await json(`${HAK}.kule()`), S = kule.find((k) => k.id === 'sun');
        const ziemiaRing = await json(`(async () => { const L = (await import('/src/3d/haloRing/haloRingLayout.js')).computeHaloRingLayout(window.planets.find((p) => p.id === 'earth')); return { inner: L.innerRadius, outer: L.outerRadius }; })()`);
        const doSlonca = (k) => { const dx = S.x - k.x, dy = -(S.y - k.y), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
        const azNa = (d) => Math.atan2(-d[0], d[1]) * 180 / Math.PI;
        const oko = (zoom) => H / (2 * zoom * Math.tan(25 * Math.PI / 180));
        const stanSlonca = () => json(`(() => { const C = ${HAK}.wnetrze.Core3D; return { ...C.slonceStats, smugi: { ...C.smugiStats }, kat: C.slonceNowe?.kat ?? 0 }; })()`);
        const wyniki = { kadry: {} };
        const z = kule.find((c) => c.id === 'earth'), d = doSlonca(z), bok = [-d[1], d[0]];
        // okręt BURTĄ do kamery (kurs prostopadły do kierunku na Słońce): sylwetka z nadbudówkami na tle tarczy
        const yaw = Math.atan2(d[1], d[0]) + Math.PI / 2;
        const odl = ziemiaRing.outer + z.atm + 6000 + 1.3 * oko(0.05);
        // `--smugiKadry a,b,…` — tylko te kadry (strojenie), `--smugiBezSerii 1` — bez serii przesuwu i obrotu
        const tylkoKadry = args.smugiKadry ? new Set(String(args.smugiKadry).split(',')) : null;
        const zestaw = async (nazwa, ustawKadr) => {
          if (tylkoKadry && !tylkoKadry.has(nazwa)) return;
          const w = {};
          for (const p of POZ) {
            await slonce({ smugi: p });
            await ustawKadr(); await czekaj(500);
            await zrzut(`${pref}-${nazwa}-${p}`);
            w[p] = await stanSlonca();
          }
          wyniki.kadry[nazwa] = w;
          const q = w.mocne;
          console.log(`smugi ${nazwa}: R ${q.R.toFixed(3)}, kąt ${(q.kat * 180 / Math.PI).toFixed(2)}°, jasne ${q.smugi.jasne.toFixed(2)}, ciemne ${q.smugi.ciemne.toFixed(2)}, kliny ${(q.smugi.kliny ?? 0).toFixed(2)}`);
        };
        // kamera za rufą: okręt w stronę Słońca od Ziemi, kurs na Słońce, cel kamery przesunięty o `bokPx` px CSS w bok
        await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${yaw})`);
        // `bokPx` / `pionPx` — przesunięcie celu kamery w px CSS (okręt jedzie w kadrze w przeciwną stronę)
        const kameraRufa = (zoom, bokPx = 0, daz = 0, pionPx = 0, kat = 89.5) => json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azNa(d) + daz).toFixed(4)}, kat: ${kat}, zoom: ${zoom}, przes: [${bok[0] * bokPx / zoom}, ${bok[1] * bokPx / zoom}, ${pionPx / zoom}] })`);
        // podgląd narzędzi (`Core3D.smugiPodglad`): 1 — R zasłonięcie źródła na promieniu (1 − N), G N, B szczeliny × 4;
        // 2 — PUSTKA sceny z alfy (biel — niebo i tarcza, czerń — coś nieprzezroczystego)
        const podglad = async (nazwa) => {
          if (tylkoKadry && !tylkoKadry.has(nazwa)) return;
          for (const t of [1, 2]) { await json(`(${HAK}.wnetrze.Core3D.smugiPodglad = ${t})`); await czekaj(200); await zrzut(`${pref}-${nazwa}-podglad${t}`); }
          await json(`(${HAK}.wnetrze.Core3D.smugiPodglad = 0)`);
        };
        // zoom, przy którym rzut okrętu (promień kuli w px) ma `ile` promieni tarczy, nie mniej niż `minPx` (mała tarcza przy
        // skali ×10 — okręt i tak duży w kadrze, nadbudówki przechodzą przez tarczę)
        const zoomDla = async (ile, minPx) => {
          let zm = 0.5, cel = minPx;
          for (let i = 0; i < 3; i++) {
            await kameraRufa(zm); await czekaj(250);
            const rg = await json(`${HAK}.rzutGracza()`), st = await stanSlonca();
            const Rpx = st.R * H / 2;
            if (!rg || !(Rpx > 0)) break;
            cel = Math.max(ile * Rpx, minPx);
            zm = Math.min(40, Math.max(0.02, zm * cel / rg.r));
          }
          return { zm, r: cel };
        };
        let zCz = 0.5, zCa = 1, rCz = 300, Rpx = 100;
        if (!args.smugiTylkoKoszt) {
          const a = await zoomDla(1.6, 250 * H / 900), b = await zoomDla(5, 600 * H / 900);
          zCz = a.zm; rCz = a.r; zCa = b.zm;
          const st0 = await stanSlonca();
          Rpx = st0.R * H / 2;
          wyniki.zoom = { czesc: zCz, cala: zCa, Rpx, rOkretu: [a.r, b.r] };
          console.log(`smugi: promień tarczy ${Rpx.toFixed(1)} px, zoom część ${zCz.toFixed(3)} (okręt ${a.r.toFixed(0)} px), cała ${zCa.toFixed(3)} (${b.r.toFixed(0)} px)`);
          // 1) część tarczy: pokład okrętu na wysokości środka tarczy — nadbudówki wchodzą w górną połowę
          // (mała tarcza — za wieżą nadbudówki; duża — jak w rundzie 1: pokład na wysokości środka tarczy)
          const malaTarcza = Rpx < 60;
          await zestaw('1-czesc', () => malaTarcza ? kameraRufa(zCz, -rCz * 0.62, 0, Rpx * 0.3 + rCz * 0.06) : kameraRufa(zCz, 0, 0, rCz * 0.05 + Rpx * 0.25));
          await podglad('1-czesc');
          // 2) cała tarcza
          await zestaw('2-cala', () => kameraRufa(zCa, 0, 0, -b.r * 0.06));
          await podglad('2-cala');
          // runda 5: tarcza GŁĘBOKO za kadłubem (środek kadłuba w pionie) — ma zostać ciemno
          await zestaw('2b-gleboko', () => kameraRufa(zCa, 0, 0, b.r * 0.01));
          await podglad('2b-gleboko');
          // 3) okręt obok tarczy
          await zestaw('3-obok', () => kameraRufa(zCz, 0, 0, Math.max(Rpx * 1.45, rCz * 0.6)));
          await podglad('3-obok');
          // 3b) CZYSTY WIDOK: nic w zasięgu poświaty (okręt mały, daleko pod Słońcem na ekranie)
          // (od rundy 6 okręt schowany: mgiełka sięga ~2 pół wysokości kadru — czysty widok = nic w jej zasięgu)
          await json(`${HAK}.pokazGracza(false)`);
          await zestaw('3-czysty', () => kameraRufa(zCz * 0.3, 0, 0, H * 0.42));
          await json(`${HAK}.pokazGracza(true)`);
          // CZYSTY WIDOK: różnica wył. / mocne (piksele różne o > 2 na kanale; ma być 0 — bez zasłon smugi nic nie zmieniają)
          if (!tylkoKadry || tylkoKadry.has('3-czysty')) {
            const a = readPng(join(out, `${pref}-3-czysty-wylaczone.png`)), b = readPng(join(out, `${pref}-3-czysty-mocne.png`));
            // środkowy pas kadru (x 25–75%, y bez 60 px góry i dołu): DOM po bokach (dziennik kokpitu, znaczniki, etykieta
            // przycisku przełączników „· Smugi wyłączone”) różni się między zrzutami niezależnie od obrazu
            let n = 0, mx = 0;
            // (od rundy 4: bez dolnych 22% — kokpit w DOM, wartość TARCZA różni się między zrzutami)
            // (górne 7% — panele DOM u góry przy 5120 × 1440)
            for (let y = Math.max(60, Math.floor(a.height * 0.07)); y < Math.floor(a.height * 0.78); y++) for (let x = Math.floor(a.width * 0.25); x < Math.floor(a.width * 0.75); x++) {
              const k = (y * a.width + x) * 4;
              const dd = Math.max(Math.abs(a.data[k] - b.data[k]), Math.abs(a.data[k + 1] - b.data[k + 1]), Math.abs(a.data[k + 2] - b.data[k + 2]));
              if (dd > 2) n++; if (dd > mx) mx = dd;
            }
            wyniki.czystyWidok = { pikseleRozne: n, maksRoznica: mx };
            console.log(`smugi czysty widok (3-czysty): pikseli różnych wył. / mocne ${n}, największa różnica ${mx}`);
          }
          // 3b') CZYSTY WIDOK Z NEPTUNA (najmniejsza tarcza ~1,7–3 px; przegląd rundy 5) — wył. / subtelne / mocne identyczne
          {
            const nep = kule.find((c) => c.id === 'neptune');
            if (nep && (!tylkoKadry || tylkoKadry.has('3-czysty-neptun'))) {
              const dn = doSlonca(nep), zn = zCz * 0.3;
              await zestaw('3-czysty-neptun', async () => {
                await json(`${HAK}.ustawGracza('neptune', ${dn[0] * (nep.R + (nep.atm || 0) + 20000)}, ${dn[1] * (nep.R + (nep.atm || 0) + 20000)}, 0, ${Math.atan2(dn[1], dn[0])})`);
                await json(`${HAK}.pokazGracza(false)`);
                await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(dn).toFixed(4)}, kat: 89.5, zoom: ${zn}, przes: [0, 0, ${H * 0.42 / zn}] })`);
              });
              await json(`${HAK}.pokazGracza(false)`);
              await slonce({ smugi: 'mocne' }); await czekaj(300);
              wyniki.stanNeptun = await json(`(async () => { const C = ${HAK}.wnetrze.Core3D; const S = C._blask?.smugi; if (!S) return null; return [...new Float32Array(await C.renderer.getArrayBufferAsync(S.bufor))].map((x) => +x.toFixed(5)); })()`);
              console.log(`smugi stan z Neptuna (mgiełka wygł., zmierz., tarcza wygł., zmierz.): ${wyniki.stanNeptun}`);
              await podglad('3-czysty-neptun');
              await json(`${HAK}.pokazGracza(true)`);
              const rozne = (pa, pb) => {
                const a = readPng(join(out, `${pref}-3-czysty-neptun-${pa}.png`)), b = readPng(join(out, `${pref}-3-czysty-neptun-${pb}.png`));
                let n = 0;
                for (let y = Math.max(60, Math.floor(a.height * 0.07)); y < Math.floor(a.height * 0.78); y++) for (let x = Math.floor(a.width * 0.25); x < Math.floor(a.width * 0.75); x++) {
                  const k = (y * a.width + x) * 4;
                  if (Math.max(Math.abs(a.data[k] - b.data[k]), Math.abs(a.data[k + 1] - b.data[k + 1]), Math.abs(a.data[k + 2] - b.data[k + 2])) > 2) n++;
                }
                return n;
              };
              wyniki.czystyNeptun = { subtelne: rozne('wylaczone', 'subtelne'), mocne: rozne('wylaczone', 'mocne'), R: wyniki.kadry['3-czysty-neptun']?.mocne?.R };
              console.log(`smugi czysty widok z Neptuna (R ${(wyniki.czystyNeptun.R * H / 2).toFixed(1)} px): różnych wył. / subtelne ${wyniki.czystyNeptun.subtelne}, wył. / mocne ${wyniki.czystyNeptun.mocne}`);
              await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${yaw})`);
            }
          }
          // 3e) RUNDA 6 — KADRY UŻYTKOWNIKA (2026-12-15: „nie ma ich, ruszę lekko kamerę i jest dużo, ale jakby w 2D”): okręt
          //     mały (~35% szerokości kadru), kamera wolna za rufą; A — Słońce całe tuż nad okrętem, B — tarcza dotyka
          //     nadbudówki. Seria PŁYNNOŚCI (`--smugiPlynnosc 1`): 16 klatek od „wyraźnie nad” do „całe za kadłubem”, w każdej
          //     suma jasności dodanej przez smugi (mocne − wyłączone, luminancja 0–255 na piksel, cały kadr). PARALAKSA
          //     (`--smugiParalaksa 1`): 8 klatek obrotu kamery wokół okrętu przy Słońcu za nadbudówką.
          if (!tylkoKadry || tylkoKadry.has('19-uzytkownik-a') || args.smugiPlynnosc || args.smugiParalaksa) {
            const mal = await zoomDla(0, W * 0.175);
            const rU = mal.r, zU = mal.zm;
            // koniec serii: tarcza i korona (do 2 R) całe za pokładem — `--smugiPlynnoscDaleko 1` — dawny koniec −0,05 r (rundy 5–6)
            const pionA = rU * 0.32 + Rpx * 2.2, pionB = rU * 0.16, pionKon = args.smugiPlynnoscDaleko ? -rU * 0.05 : pionB - Rpx * 3.2;
            const bokU = -rU * 0.35;
            await zestaw('19-uzytkownik-a', () => kameraRufa(zU, bokU, 0, pionA));
            await zestaw('19-uzytkownik-b', () => kameraRufa(zU, bokU, 0, pionB));
            await podglad('19-uzytkownik-b');
            const lum = (img) => { let t = 0; for (let k = 0; k < img.data.length; k += 4) t += 0.2126 * img.data[k] + 0.7152 * img.data[k + 1] + 0.0722 * img.data[k + 2]; return t; };
            if (args.smugiPlynnosc) {
              const sumy = [];
              for (let i = 0; i < 16; i++) {
                const pion = pionA + (pionKon - pionA) * i / 15;
                const pl = {};
                for (const p of ['wylaczone', 'mocne']) {
                  await slonce({ smugi: p }); await kameraRufa(zU, bokU, 0, pion); await czekaj(i === 0 ? 500 : 300);
                  const n = `${pref}-plynnosc-${String(i).padStart(2, '0')}-${p}`; await zrzut(n); pl[p] = readPng(join(out, `${n}.png`));
                }
                // od rundy 7: suma |mocne − wył.| luminancji na piksel (smugi i rozjaśniają — mgiełka — i ściemniają — cienie)
                let sAbs = 0;
                for (let k = 0; k < pl.mocne.data.length; k += 4) sAbs += Math.abs(0.2126 * (pl.mocne.data[k] - pl.wylaczone.data[k]) + 0.7152 * (pl.mocne.data[k + 1] - pl.wylaczone.data[k + 1]) + 0.0722 * (pl.mocne.data[k + 2] - pl.wylaczone.data[k + 2]));
                sumy.push(sAbs / (W * H));
              }
              const mx = Math.max(...sumy, 1e-9);
              let skok = 0; for (let i = 1; i < sumy.length; i++) skok = Math.max(skok, Math.abs(sumy[i] - sumy[i - 1]) / mx);
              wyniki.plynnosc = { sumy: sumy.map((v) => +v.toFixed(3)), najwiekszySkok: +skok.toFixed(3) };
              console.log(`smugi płynność (|mocne − wył.| luminancji na piksel): ${wyniki.plynnosc.sumy.join(' ')}; największy skok ${(skok * 100).toFixed(1)}% maksimum`);
              await slonce({ smugi: 'mocne' });
            }
            // DRYF (`--smugiDryf 1`, przegląd rundy 6): MAŁY okręt (≈ ½ średnicy tarczy) od środka tarczy na zewnątrz przez
            // jej brzeg, 16 klatek, ta sama miara co płynność
            if (args.smugiDryf) {
              const mly = await zoomDla(0, Rpx * 0.55);
              const sumyD = [];
              for (let i = 0; i < 16; i++) {
                const pion = Rpx * 2.4 * i / 15;
                const pl = {};
                for (const p of ['wylaczone', 'mocne']) {
                  await slonce({ smugi: p }); await kameraRufa(mly.zm, 0, 0, pion); await czekaj(i === 0 ? 500 : 300);
                  const n = `${pref}-dryf-${String(i).padStart(2, '0')}-${p}`; await zrzut(n); pl[p] = readPng(join(out, `${n}.png`));
                }
                let sAbs = 0;
                for (let k = 0; k < pl.mocne.data.length; k += 4) sAbs += Math.abs(0.2126 * (pl.mocne.data[k] - pl.wylaczone.data[k]) + 0.7152 * (pl.mocne.data[k + 1] - pl.wylaczone.data[k + 1]) + 0.0722 * (pl.mocne.data[k + 2] - pl.wylaczone.data[k + 2]));
                sumyD.push(sAbs / (W * H));
              }
              const mxD = Math.max(...sumyD, 1e-9);
              let skD = 0; for (let i = 1; i < sumyD.length; i++) skD = Math.max(skD, Math.abs(sumyD[i] - sumyD[i - 1]) / mxD);
              wyniki.dryf = { sumy: sumyD.map((v) => +v.toFixed(3)), najwiekszySkok: +skD.toFixed(3) };
              console.log(`smugi dryf małego okrętu przez brzeg tarczy (|mocne − wył.| na piksel): ${wyniki.dryf.sumy.join(' ')}; największy skok ${(skD * 100).toFixed(1)}% maksimum`);
              await slonce({ smugi: 'mocne' });
            }
            if (args.smugiParalaksa) {
              for (let i = 0; i < 8; i++) {
                await kameraRufa(zU, bokU, -6 + i * 12 / 7, pionB); await czekaj(i === 0 ? 500 : 300);
                await zrzut(`${pref}-paralaksa-${i}`);
              }
            }
          }
          // 3c) RUNDA 4 — Słońce tuż nad linią pokładu (z bliska i ze średniej odległości): dolna połowa tarczy i poświaty
          //     za kadłubem, maszty i wieże w górnej
          for (const [n, zm] of [['12-poklad-blisko', zCz], ['12-poklad-srednio', zCz * 0.4]]) {
            const r = rCz * zm / zCz;
            await zestaw(n, () => kameraRufa(zm, -r * 0.2, 0, Rpx * 0.3 + r * 0.13));
            await podglad(n);
          }
          // 3f) przegląd rundy 7: kadłub kryje ~60% tarczy, nadbudówka i maszty wystają za jej brzeg (źródło przesunięte do skrawka)
          await zestaw('20-kadlub-60', () => kameraRufa(zCz, -rCz * 0.2, 0, Rpx * 0.3 + rCz * 0.13 - Rpx * 0.95));
          await podglad('20-kadlub-60');
          // 3d) RUNDA 5 — tarcza TUŻ ZA krawędzią pokładu (schowana, blisko: wachlarz promieni wyłaniania wokół sylwetki)
          //     i Słońce w całości nad pokładem
          await zestaw('15-tuz-za-krawedzia', () => kameraRufa(zCz, -rCz * 0.2, 0, Rpx * 0.3 + rCz * 0.13 - Rpx * 1.4));
          await podglad('15-tuz-za-krawedzia');
          await zestaw('16-nad-pokladem', () => kameraRufa(zCz, -rCz * 0.2, 0, Rpx * 0.3 + rCz * 0.13 + Rpx * 1.6));
          // 4) wschód zza limbu Ziemi: gracz po stronie nocnej, tarcza wychodzi zza krawędzi (dwa kroki)
          {
            const za = ziemiaRing.outer + 9000;
            for (const [n, f] of [['4-wschod-a', 0.97], ['4-wschod-b', 1.03]]) {
              await zestaw(n, async () => {
                await json(`${HAK}.ustawGracza('earth', ${-d[0] * za + bok[0] * z.R * f}, ${-d[1] * za + bok[1] * z.R * f}, 7000, ${yaw})`);
                await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 88, zoom: 0.06, przes: [0, 0, 0] })`);
              });
            }
            await podglad('4-wschod-b');
            // WSCHÓD Z PRZECIWNEJ STRONY po zaćmieniu (`--smugiWschodPrzeciw 1`, przegląd rundy 7): Słońce schowane za Ziemią
            // przy jednym brzegu, potem skrawek przy PRZECIWNYM brzegu — 8 kolejnych klatek (początek źródła ma od razu
            // stanąć przy skrawku, bez czarnych wcięć)
            if (args.smugiWschodPrzeciw) {
              await slonce({ smugi: 'mocne' });
              await json(`${HAK}.ustawGracza('earth', ${-d[0] * za} + ${bok[0]} * ${z.R} * 0.995, ${-d[1] * za} + ${bok[1]} * ${z.R} * 0.995, 7000, ${yaw})`);
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 88, zoom: 0.06, przes: [0, 0, 0] })`);
              await czekaj(600);
              await json(`${HAK}.ustawGracza('earth', ${-d[0] * za}, ${-d[1] * za}, 7000, ${yaw})`); await czekaj(500);
              await json(`${HAK}.ustawGracza('earth', ${-d[0] * za} - ${bok[0]} * ${z.R} * 0.975, ${-d[1] * za} - ${bok[1]} * ${z.R} * 0.975, 7000, ${yaw})`);
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 88, zoom: 0.06, przes: [0, 0, 0] })`);
              for (let i = 0; i < 8; i++) { await klatki(1); await zrzut(`${pref}-wschod-przeciw-${i}`); }
            }
            // WSCHÓD — seria (`--smugiWschod 1`, przegląd rundy 6): tarcza coraz wyżej zza limbu; widoczna część z sondy
            if (args.smugiWschod) {
              const stanS = () => json(`(async () => { const C = ${HAK}.wnetrze.Core3D; const f = new Float32Array(await C.renderer.getArrayBufferAsync(C._blask.bufor)); return +f[0].toFixed(3); })()`);
              const ws = [];
              for (let k = 0; k < 10; k++) {
                const f = 0.962 + k * 0.004;
                for (const p of ['wylaczone', 'mocne']) {
                  await slonce({ smugi: p });
                  await json(`${HAK}.ustawGracza('earth', ${-d[0] * za} + ${bok[0]} * ${z.R} * ${f}, ${-d[1] * za} + ${bok[1]} * ${z.R} * ${f}, 7000, ${yaw})`);
                  await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 88, zoom: 0.06, przes: [0, 0, 0] })`);
                  await czekaj(450);
                  await zrzut(`${pref}-wschod-${k}-${p}`);
                }
                ws.push({ k, f: +f.toFixed(3), widocznosc: await stanS() });
              }
              wyniki.wschod = ws;
              console.log(`smugi wschód (k: widoczna część tarczy): ${ws.map((w) => `${w.k}:${w.widocznosc}`).join(' ')}`);
              await slonce({ smugi: 'mocne' });
            }
            await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${yaw})`);
          }
          // 5) Słońce tuż za krawędzią kadru (z lewej): obrót o pół FOV w poziomie + promień kątowy tarczy · 1,2
          {
            const kat = (await stanSlonca()).kat;
            const hfov = Math.atan(Math.tan(25 * Math.PI / 180) * W / H) * 180 / Math.PI;
            await zestaw('5-za-krawedzia', () => kameraRufa(zCz, 0, -(hfov + kat * 180 / Math.PI * 1.2)));
          }
          // 6) przez ring Ziemi (jak scena slonce, „za ringiem”)
          {
            const za = ziemiaRing.outer + 6000, b = (ziemiaRing.inner + z.R) * 0.5 + 0.5 * (ziemiaRing.inner - z.R) * 0.5;
            await zestaw('6-ring', async () => {
              await json(`${HAK}.ustawGracza('earth', ${-d[0] * za + bok[0] * b}, ${-d[1] * za + bok[1] * b}, 0, ${yaw})`);
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 89.5, zoom: 0.05, przes: [0, 0, 0] })`);
            });
            await podglad('6-ring');
            await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${yaw})`);
          }
          // 6c) przegląd rundy 4, pkt 2: pierścień Saturna (przezroczysty, pass planet) na tle poświaty — po stronie nocnej,
          //     bokiem poza kulą, tuż nad płaszczyzną pierścienia: pierścień ma zasłaniać poświatę jak w obrazie
          {
            const sat = kule.find((c) => c.id === 'saturn');
            if (sat && (!tylkoKadry || tylkoKadry.has('18-saturn'))) {
              const ds = doSlonca(sat), bs = [-ds[1], ds[0]], yawS = Math.atan2(ds[1], ds[0]) + Math.PI / 2;
              await zestaw('18-saturn', async () => {
                await json(`${HAK}.ustawGracza('saturn', ${-ds[0] * sat.R * 3 + bs[0] * sat.R * 1.25}, ${-ds[1] * sat.R * 3 + bs[1] * sat.R * 1.25}, ${sat.R * 0.06}, ${yawS})`);
                await json(`${HAK}.pokazGracza(false)`);
                await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(ds).toFixed(3)}, kat: 89.2, zoom: 0.02, przes: [0, 0, 0] })`);
              });
              await podglad('18-saturn');
              await json(`${HAK}.pokazGracza(true)`);
              await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${yaw})`);
            }
          }
          // 6b) RUNDA 2 — kadry pod małą tarczę (skala ×10 domyślna): dziobem, krawędź kadłuba z bliska (okręt na pół kadru)
          //     i z daleka (okręt mały), zza Bellatora; seria 8 klatek przesuwu okrętu w pionie przez tarczę (wyłanianie zza
          //     nadbudówki: zasłonięta część pierścienia z bufora stanu smug, różnica sąsiednich klatek)
          {
            const stanSmug = () => json(`(async () => { const C = ${HAK}.wnetrze.Core3D; const S = C._blask?.smugi; if (!S) return null; const f = new Float32Array(await C.renderer.getArrayBufferAsync(S.bufor)); return { zas: +f[0].toFixed(3), zmierzona: +f[1].toFixed(3), zasTarczy: +f[2].toFixed(3) }; })()`);
            const yawDziob = Math.atan2(-d[1], -d[0]);
            await zestaw('7-dziob', async () => {
              await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${yawDziob})`);
              await kameraRufa(zCz * 1.6, 0, 0, rCz * 1.6 * 0.2);
            });
            await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${yaw})`);
            const bl = await zoomDla(1, W * 0.25);
            await zestaw('8-krawedz-blisko', () => kameraRufa(bl.zm, bl.r * 0.92, 0, Rpx * 0.3));
            const dl = await zoomDla(3, 0);
            await zestaw('9-krawedz-daleko', () => kameraRufa(dl.zm, dl.r * 0.92, 0, Rpx * 0.3));
            // mały daleki okręt przechodzi przez poświatę (nie przez tarczę)
            await zestaw('9b-daleko-w-poswiacie', () => kameraRufa(zCz * 0.15, 0, 0, Rpx * 3.5));
            await podglad('9b-daleko-w-poswiacie');
            // zza Bellatora: gracz po przeciwnej stronie kukły niż Słońce (ukryty), cel kamery na kukle
            {
              const f = (await json(`${HAK}.stats()`)).fizyka;
              for (const [model, nr] of [['bellator', '10-bellator'], ['iron-skull', '13-ironskull']]) {
                const kb = f.kukly.find((x) => x.model === model);
                if (!kb) { console.log(`smugi: brak kukły ${model}`); continue; }
                const L = 2500;
                await json(`${HAK}.ustawGracza('-', ${kb.pozycja[0] - d[0] * L}, ${kb.pozycja[1] - d[1] * L}, ${kb.pozycja[2]}, ${yaw})`);
                await json(`${HAK}.pokazGracza(false)`);
                for (const [n, pion] of [[nr, 0.06], [`${nr}-b`, 0.0]]) {
                  await zestaw(n, () => json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(4)}, kat: 89.5, zoom: ${zCz * 2.5}, przes: [${d[0] * L}, ${d[1] * L}, ${pion * rCz / zCz}] })`));
                }
                await podglad(nr);
                // przegląd rundy 4, pkt 3: wybuch bomby (stos emiterów addytywnych) w poświacie — czy nie udaje zasłony
                if (model === 'iron-skull' && (!tylkoKadry || tylkoKadry.has('17-bomba'))) {
                  await slonce({ smugi: 'mocne' });
                  await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(4)}, kat: 89.5, zoom: ${zCz * 2.5}, przes: [${d[0] * L}, ${d[1] * L}, ${0.06 * rCz / zCz}] })`);
                  await json(`${HAK}.bomby.zrzuc('atom', { punkt: [${kb.pozycja[0]}, ${kb.pozycja[1]}, ${kb.pozycja[2]}] })`);
                  await json(`${HAK}.ustaw({ pauza: false })`);
                  for (const [ms, n] of [[1800, 'a'], [900, 'b']]) {
                    await czekaj(ms);
                    await json(`${HAK}.ustaw({ pauza: true })`); await czekaj(150);
                    await zrzut(`${pref}-17-bomba-${n}-mocne`);
                    await json(`(${HAK}.wnetrze.Core3D.smugiPodglad = 2)`); await czekaj(150); await zrzut(`${pref}-17-bomba-${n}-podglad2`);
                    await json(`(${HAK}.wnetrze.Core3D.smugiPodglad = 1)`); await czekaj(150); await zrzut(`${pref}-17-bomba-${n}-podglad1`);
                    await json(`(${HAK}.wnetrze.Core3D.smugiPodglad = 0)`);
                    await json(`${HAK}.ustaw({ pauza: false })`);
                  }
                  await json(`${HAK}.ustaw({ pauza: true })`);
                }
                await json(`${HAK}.pokazGracza(true)`);
                await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${yaw})`);
              }
            }
            // DYSZE I POCISKI na tle tarczy (znacznik tarczy w alfie: emitery addytywne są przezroczyste, nie zasłaniają
            // i nie udają tarczy): rufą do kamery z ciągiem, seria lekkiej broni w środek kadru (ku Słońcu)
            {
              const yawRufa = Math.atan2(d[1], d[0]);
              await zestaw('11-dysze-pociski', async () => {
                await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${yawRufa})`);
                await kameraRufa(zCz * 1.3, 0, 0, Rpx * 0.15);
                await json(`${HAK}.ustaw({ pauza: false, klawisze: ['KeyW'] })`);
                for (let i = 0; i < 6; i++) { await json(`${HAK}.strzalEkran('lekka', ${W / 2 + (i - 3) * 6}, ${H / 2 + 12})`); await klatki(3); }
                await czekaj(250);
                await json(`${HAK}.ustaw({ pauza: true, klawisze: [] })`);
              });
              await podglad('11-dysze-pociski');
              await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${yaw})`);
            }
            // KAMERA ZABLOKOWANA (domyślna poza gry: 40° od pionu z południa, kurs okrętu na Słońce) — Słońce leży w płaszczyźnie
            // gry w nieskończoności, więc w tej pozie jest ~25° NAD górną krawędzią kadru; kadr sprawdza, że smugi nic nie
            // robią, gdy źródło jest poza kadrem
            await zestaw('14-zablokowana', async () => {
              await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${Math.atan2(d[1], d[0])})`);
              await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`);
            });
            await json(`${HAK}.ustawGracza('earth', ${d[0] * odl}, ${d[1] * odl}, 0, ${yaw})`);
            // seria przesuwu: okręt z pokładem pod tarczą → przez tarczę → nad nią (pion celu kamery w px)
            const przesuw = { wylaczone: { rozn: [], zas: [] }, mocne: { rozn: [], zas: [] } };
            for (const p of args.smugiBezSerii ? [] : ['wylaczone', 'mocne']) {
              await slonce({ smugi: p });
              const pliki = [], zas = [];
              for (let i = 0; i < 8; i++) {
                // tarcza za nadbudówką (wieża ~0,62 r od środka okrętu), okręt zjeżdża w dół — tarcza wyłania się zza wieży
                const pion = Rpx * 0.3 + rCz * (-0.04 + i * 0.035);
                await kameraRufa(zCz, -rCz * 0.62, 0, pion); await czekaj(i === 0 ? 500 : 250);
                const n = `${pref}-przesuw-${p}-${i}`; await zrzut(n); pliki.push(n);
                zas.push((await stanSmug())?.zas ?? null);
              }
              const rozn = [];
              for (let i = 1; i < pliki.length; i++) {
                const a = readPng(join(out, `${pliki[i - 1]}.png`)), b = readPng(join(out, `${pliki[i]}.png`));
                let s = 0, n = 0;
                for (let k = 0; k < a.data.length; k += 4) { s += Math.abs(a.data[k] - b.data[k]) + Math.abs(a.data[k + 1] - b.data[k + 1]) + Math.abs(a.data[k + 2] - b.data[k + 2]); n += 3; }
                rozn.push(+(s / n).toFixed(3));
              }
              przesuw[p] = { rozn, zas };
            }
            wyniki.przesuw = przesuw;
            console.log(`smugi przesuw: zasłonięcie ${przesuw.mocne.zas.join(' → ')}; różnica klatek bez ${przesuw.wylaczone.rozn.join(' ')} | mocne ${przesuw.mocne.rozn.join(' ')}`);
            await slonce({ smugi: 'mocne' });
          }
          // 7) STABILNOŚĆ: 8 klatek przy powolnym obrocie kamery (0,03° na klatkę) — średnia różnica sąsiednich klatek
          //    (0–255 na kanał) w okolicy tarczy ze smugami mocnymi i bez; zrzuty serii mocnej
          {
            const seria = { wylaczone: [], mocne: [] };
            for (const p of args.smugiBezSerii ? [] : ['wylaczone', 'mocne']) {
              await slonce({ smugi: p });
              await kameraRufa(zCz, 0, 0, (rCz * 0.05 + Rpx * 0.25)); await czekaj(400);
              const pliki = [];
              for (let i = 0; i < 8; i++) {
                await kameraRufa(zCz, 0, i * 0.03, (rCz * 0.05 + Rpx * 0.25)); await klatki(2);
                const n = `${pref}-obrot-${p}-${i}`; await zrzut(n); pliki.push(n);
              }
              const rozn = [];
              for (let i = 1; i < pliki.length; i++) {
                const a = readPng(join(out, `${pliki[i - 1]}.png`)), b = readPng(join(out, `${pliki[i]}.png`));
                let s = 0, n = 0;
                for (let k = 0; k < a.data.length; k += 4) { s += Math.abs(a.data[k] - b.data[k]) + Math.abs(a.data[k + 1] - b.data[k + 1]) + Math.abs(a.data[k + 2] - b.data[k + 2]); n += 3; }
                rozn.push(+(s / n).toFixed(3));
              }
              seria[p] = rozn;
            }
            wyniki.obrot = seria;
            console.log(`smugi obrót (średnia różnica sąsiednich klatek): bez ${seria.wylaczone.join(' ')} | mocne ${seria.mocne.join(' ')}`);
          }
        }
        // 8) PRZEŁĄCZENIA bez kompilacji w klatce
        {
          await slonce({ smugi: 'mocne' }); await kameraRufa(zCz, 0); await czekaj(400);
          const s0 = (await json(`${HAK}.stats()`)).pipelineSync;
          const po = [];
          for (const k of [{ smugi: 'wylaczone' }, { smugi: 'subtelne' }, { smugi: 'mocne' }, { wariant: 'dawne' }, { wariant: 'nowe' }, { blask: 'mocny' }, { blask: 'sredni' }]) {
            await slonce(k); await czekaj(300); po.push({ ...k, pipelineSync: (await json(`${HAK}.stats()`)).pipelineSync - s0 });
          }
          wyniki.przelaczenia = po;
          const n = po[po.length - 1].pipelineSync;
          console.log(`smugi przełączenia: pipeline'y synchroniczne +${n}`);
          if (n > 0) { console.log(`PRZEŁĄCZENIA: ${JSON.stringify((await json(`${HAK}.stats()`)).pipelineSyncNazwy)}`); kod = 1; }
        }
        // 9) KOSZT: wyłączone / mocne na zmianę w tym samym kadrze (Słońce w kadrze z okrętem), nowe próbki zegara GPU
        if (!args.smugiBezKosztu) {
          const kwart = (a) => { const v = a.slice().sort((x, y) => x - y), q = (f) => v[Math.min(v.length - 1, Math.floor(f * v.length))]; return { med: +q(0.5).toFixed(3), q1: +q(0.25).toFixed(3), q3: +q(0.75).toFixed(3), n: v.length }; };
          const koszt = {};
          for (const [nazwa, ustaw] of [['wKadrze', () => kameraRufa(zCz, 0)], ['pozaKadrem', () => kameraRufa(zCz, 0, 180)]]) {
            await ustaw(); await czekaj(500);
            const g = { wylaczone: [], mocne: [] }, gc = { wylaczone: [], mocne: [] };
            for (let k = 0; k < (Number(args.smugiRundy) || 6); k++) for (const p of ['wylaczone', 'mocne']) {
              await slonce({ smugi: p }); await czekaj(250);
              for (let i = 0; i < 5; i++) {
                const n0 = await json(`${HAK}.wnetrze.Core3D.gpuFrameSamples`);
                const t0 = Date.now();
                while (Date.now() - t0 < 4000 && (await json(`${HAK}.wnetrze.Core3D.gpuFrameSamples`)) === n0) await klatki(2);
                const s = await json(`${HAK}.stats()`); g[p].push(s.klatka.gpuMs);
                gc[p].push(await json(`${HAK}.wnetrze.Core3D.gpuComputeMs`));
              }
            }
            koszt[nazwa] = { wylaczone: { gpu: kwart(g.wylaczone), compute: kwart(gc.wylaczone) }, mocne: { gpu: kwart(g.mocne), compute: kwart(gc.mocne) } };
            console.log(`smugi koszt ${nazwa} (GPU ms klatki, mediana [kwartyle]; compute): wył. ${koszt[nazwa].wylaczone.gpu.med} [${koszt[nazwa].wylaczone.gpu.q1}–${koszt[nazwa].wylaczone.gpu.q3}] (${koszt[nazwa].wylaczone.compute.med}), mocne ${koszt[nazwa].mocne.gpu.med} [${koszt[nazwa].mocne.gpu.q1}–${koszt[nazwa].mocne.gpu.q3}] (${koszt[nazwa].mocne.compute.med})`);
          }
          wyniki.koszt = koszt;
        }
        await slonce({ wariant: 'nowe', blask: 'sredni', smugi: 'mocne' });
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0] })`);
        await json(`${HAK}.ustaw({ pauza: false })`);
        await json(`${HAK}.reset()`); await czekaj(300);
        const st = await json(`${HAK}.stats()`);
        raport.sceny.smugi = { query: args.query || '', wyniki, pipelineSync: st.pipelineSync, bledy: st.bledy.length };
      } else if (sc === 'atmosfera') {
        // ATMOSFERA PLANET (jeden świat, JEDNA KAMERA 3D — perspektywa; decyzja użytkownika 12-13: kamera ortho znika z gry):
        // Ziemia z daleka, limb po stronie dnia, terminator na limbie i na tarczy, okręt na tle tarczy i za limbem, kamera
        // wewnątrz powłoki — każdy kadr w pozie zablokowanej (jak rzut izometryczny: z południa, 40° od pionu) i z boku
        // (wolna, azymut 90°, 75° od pionu); na końcu czas GPU klatki z powłoką i bez niej (ta sama strona i kadr, rundy na
        // zmianę, mediana).
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${HAK}.ustaw({ pauza: true })`);
        const kule = await json(`${HAK}.kule()`), Z = kule.find((k) => k.id === 'earth'), S = kule.find((k) => k.id === 'sun');
        const R = Z.R, atm = Z.atm, t = 40 * Math.PI / 180;
        // scena: x wschód, y północ, z w górę; poza izometryczna patrzy w kierunku d = (0, sin, −cos) (na północ i w dół)
        const d = [0, Math.sin(t), -Math.cos(t)];
        const sl = [S.x - Z.x, -(S.y - Z.y), 0], sll = Math.hypot(sl[0], sl[1]); sl[0] /= sll; sl[1] /= sll;
        const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return a.map((v) => v / l); };
        // limb po stronie dnia: kierunek do Słońca rzutowany na płaszczyznę sylwetki (⟂ d); terminator na limbie: d × Słońce
        const nDzien = norm([sl[0] - dot(sl, d) * d[0], sl[1] - dot(sl, d) * d[1], sl[2] - dot(sl, d) * d[2]]);
        const nTerm = norm([d[1] * sl[2] - d[2] * sl[1], d[2] * sl[0] - d[0] * sl[2], d[0] * sl[1] - d[1] * sl[0]]);
        const przy = (n, h, k = 0) => n.map((v, i) => v * (R + h) + d[i] * k);
        // punkt dnia na tarczy (między kierunkiem do Słońca a kamerą) — okręt 9000 j. przed nim wzdłuż promienia widzenia
        const nTarcza = norm([sl[0] - d[0], sl[1] - d[1], sl[2] - d[2]]);
        const P = (p) => p.map((v) => +v.toFixed(1));
        const kadry = [
          { nazwa: 'a-ziemia-z-daleka', p: [0, 0, R + 600], zoom: H / (3.0 * R) },
          { nazwa: 'b-limb-dzien', p: P(przy(nDzien, 2500)), zoom: 0.1 },
          { nazwa: 'c-terminator-limb', p: P(przy(nTerm, 2500)), zoom: 0.06 },
          { nazwa: 'd-terminator-tarcza', p: [0, 0, R + 600], zoom: 0.035 },
          { nazwa: 'e-okret-na-tarczy', p: P(przy(nTarcza, 0, -9000)), zoom: 0.16 },
          { nazwa: 'f-okret-za-limbem', p: P(przy(nDzien, Math.max(300, 0.45 * atm), 4000)), zoom: 0.16 },
          // kamera WEWNĄTRZ powłoki (okręt 400 j. nad dniem, kamera ~1 tys. j. od niego): powłoka od środka
          { nazwa: 'g-kamera-w-atmosferze', p: P(przy(nDzien, 400)), zoom: 0.9, widoki: [['nisko', 0, 70]] }
        ];
        const wyniki = [];
        for (const k of kadry) {
          await json(`${HAK}.ustawGracza('earth', ${k.p[0]}, ${k.p[1]}, ${k.p[2]}, ${Math.PI / 2})`);
          for (const [kn, az, kat] of k.widoki || [['izo', null, null], ['bok', 90, 75]]) {
            await json(`${HAK}.kamera(${JSON.stringify(az === null ? { tryb: 'zablokowana', zoom: k.zoom } : { tryb: 'wolna', az, kat, zoom: k.zoom })})`);
            await czekaj(700);
            await zrzut(`11-atmosfera-${k.nazwa}-${kn}`);
          }
          wyniki.push({ kadr: k.nazwa, gracz: k.p, zoom: k.zoom });
        }
        // czas GPU klatki (Core3D.gpuFrameMs): powłoka wł. / wył. na tej samej stronie i w tym samym kadrze, 3 rundy na
        // zmianę po ~2 s, mediana — przebiegi strony różnią się bardziej niż koszt powłoki (maszyna dzielona)
        const gpu = {};
        let tune = false;
        try { tune = await json(`(async () => { window.__atmTune = (await import('/src/3d/atmosferaPlanet.js')).ATMOSFERA_TUNE; return true; })()`); } catch { tune = false; }
        const probka = async () => { const v = []; for (let i = 0; i < 8; i++) { await czekaj(200); v.push((await json(`${HAK}.stats()`)).klatka.gpuMs); } v.sort((a, b) => a - b); return v[4]; };
        const mierz = async (n) => {
          const on = [], off = [];
          for (let r = 0; r < 3; r++) for (const wl of tune ? [true, false] : [true]) {
            if (tune) await json(`window.__atmTune.wlaczona = ${wl}`);
            await czekaj(400);
            (wl ? on : off).push(await probka());
          }
          if (tune) await json('window.__atmTune.wlaczona = true');
          const med = (a) => a.length ? +a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)].toFixed(3) : null;
          gpu[n] = { z: med(on), bez: med(off) };
        };
        const izo = (zoom) => json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom} })`);
        await json(`${HAK}.ustawGracza('earth', 0, 0, ${R + 600}, ${Math.PI / 2})`);
        await izo(0.5 * H / (2 * R)); await czekaj(800); await mierz('ziemiaPolEkranu');
        await izo(1.6 * H / (2 * R)); await czekaj(800); await mierz('ziemiaCalyEkran');
        await json(`${HAK}.ustawGracza('earth', ${wyniki[1].gracz.join(', ')}, ${Math.PI / 2})`);
        await izo(0.1); await czekaj(800); await mierz('limbDnia');
        await json(`${HAK}.ustawGracza('earth', ${6 * R}, 0, 0, ${Math.PI / 2})`);
        await izo(H / 4800); await czekaj(800); await mierz('bezPlanety');
        await json(`${HAK}.kamera({ tryb: 'zablokowana' })`);
        await json(`${HAK}.ustaw({ pauza: false })`);
        await json(`${HAK}.reset()`); await czekaj(300);
        raport.sceny.atmosfera = { R, atm, slonce: sl, nDzien, nTerm, wyniki, gpu };
        console.log(`atmosfera: GPU [ms, z powłoką / bez] ${JSON.stringify(gpu)}`);
      } else if (sc === 'dolneBaterie') {
        // Kamera pod kadłubem. Kukły używają zwykłych rozkazów workera i wspólnej partii wież.
        const w = `${HAK}.walka`, auto = await json(`${w}.auto()`);
        const wyniki = raport.sceny.dolneBaterie = {}, obrona = await json(`${w}.obrona().tryb`);
        await json(`${HAK}.reset()`); await klatki(5);
        for (const o of await json(`${w}.okrety()`)) if (!o.gracz) await json(`${w}.usunOkret(${o.id})`);
        for (const gr of [1, 2]) await json(`${w}.ustawAuto(${gr}, false)`);
        await json(`${w}.ustawObrone('wrogowie')`);
        // Do zdjęć spodu odwracamy elewację istniejącego światła w tej scenie.
        // Zwykła elewacja gry oświetla tylko pokład, także wysoko nad Słońcem.
        const lampa = "(await import('/src/data/kierunekSwiatlaSlonca.js')).SWIATLO_SLONCA";
        const elewacja = await json(`(async () => { const s = ${lampa}, e = s.elewacja; s.elewacja = -52; return e; })()`);
        await json("document.body.classList.add('bez-hud')");
        const gracz = (await json(`${w}.okrety()`)).find(o => o.gracz);
        const [x, y, z] = gracz.pozycja;
        for (const [k, szer] of Object.entries({ atlas: 2420, bellator: 960, 'iron-skull': 1010, hasta: 370, custos: 227, frachtowiec: 740 })) {
          const pd = k === 'frachtowiec', grupa = k === 'atlas' || k === 'iron-skull' ? 2 : 1;
          const id = await json(`${HAK}.ai.dodajW('${k}', {x:${x-3000}, y:${y+550}, z:${z}, kurs:0, strona:'neutralny', ai:false})`);
          await klatki(4);
          const p = (await json(`${w}.okrety()`)).find(o => o.id === id).pozycja;
          const przes = p.map((v, i) => v - gracz.pozycja[i]);
          const kadr = async (kat, az) => {
            await json(`${HAK}.kamera(${JSON.stringify({tryb: 'wolna', az, kat, przes, zoom: W/szer})})`);
            await klatki(5);
          };
          await kadr(169, 0); await zrzut(`${k}-dno`);
          const napastnik = pd && await json(`${HAK}.ai.dodajW('bellator', {x:${p[0]}, y:${p[1]-4800}, z:${p[2]-3500}, kurs:0, ai:false})`);
          // Kadr gotowy przed salwą, bo impuls Heliosa trwa tylko 90 ms.
          await kadr(pd ? 142 : 126, pd ? 166 : -12);
          const przed = await json(`${w}.stats().obraz`);
          const impuls = await json(`(async () => {
            const g = ${HAK}, w = g.walka, t = performance.now(), przed = w.stats().obraz;
            const fx = g.wnetrze.Core3D.fx;
            const bron = ${pd} && (await import('/src/3d/weapons/weaponFx.js')).WeaponFx;
            const n = bron && bron.stats.pulses;
            if (${pd}) { w.obronaOkretu(${id}, true); w.salwaOkretu(${napastnik}, ${id}); }
            else w.ogienOkretu(${id}, ${grupa}, [${p[0]+2400}, ${p[1]+900}, ${p[2]-1400}]);
            while (performance.now() - t < 18000) {
              await g.runFrames(1);
              const s = w.stats().obraz;
              if (${pd} ? s.wiazki > przed.wiazki : s.strzaly > przed.strzaly) break;
            }
            g.ustaw({pauza:true});
            // Pauza gry zatrzymuje fizykę. Efekty liczą czas klatki także w pauzie.
            // Do odczytu PNG utrzymujemy zegar efektów na klatce impulsu.
            if (bron) {
              const teraz = fx._clockMs, klatka = fx.frame;
              fx.frame = function(...args) { args[6] = teraz; return klatka.apply(this, args); };
              return bron.stats.pulses - n;
            }
          })()`);
          try { await zrzut(`${k}-ogien`); }
          finally { if (pd) await json(`delete ${HAK}.wnetrze.Core3D.fx.frame`); }
          const s = await json(`${w}.stats()`);
          wyniki[k] = { strzaly: s.obraz.strzaly - przed.strzaly, wiazki: s.obraz.wiazki - przed.wiazki, wlasne: s.fx.trafieniaWlasne, bledy: s.obraz.bledyFx };
          if (pd) wyniki[k].impulsy = impuls;
          if (s.fx.trafieniaWlasne || s.obraz.bledyFx || s.wieze3D.pominiete || !(pd ? impuls && wyniki[k].wiazki : wyniki[k].strzaly)) kod = 1;
          await json(`${HAK}.ustaw({pauza:false})`); await json(`${w}.usunOkret(${id})`);
          if (pd) await json(`${w}.usunOkret(${napastnik})`);
        }
        await json("document.body.classList.remove('bez-hud')");
        await json(`(async () => { ${lampa}.elewacja = ${elewacja}; })()`);
        await json(`${HAK}.kamera({tryb:'zablokowana',przes:[0,0,0],zoom:${H/4800}})`);
        await json(`${HAK}.reset()`);
        await json(`${w}.ustawObrone('${obrona}')`);
        for (const gr of [1, 2]) await json(`${w}.ustawAuto(${gr}, ${auto[gr]})`);
      } else if (sc === 'pirackieDziala') {
        // Salwa samego Iron Skulla na wzniesiony cel. Ten sam kadr przed obrotem i po nim.
        const w = `${HAK}.walka`, ai = `${HAK}.ai`, auto = await json(`${w}.auto()`);
        await json(`${HAK}.reset()`); await klatki(5);
        for (const o of await json(`${w}.okrety()`)) if (!o.gracz) await json(`${w}.usunOkret(${o.id})`);
        await json(`${w}.ustawAuto(1, false)`); await json(`${w}.ustawAuto(2, false)`);
        const g = (await json(`${w}.okrety()`)).find(o => o.gracz).pozycja;
        const id = await json(`${ai}.dodajW('iron-skull', {x:${g[0]+1900}, y:${g[1]+3300}, z:${g[2]-400}, kurs:0, ai:false})`);
        await klatki(5);
        const kadr = async (nazwa, az, kat, zoom) => {
          const p = (await json(`${w}.okrety()`)).find(o => o.id === id).pozycja;
          const przes = p.map((v, i) => v - g[i]);
          await json(`${HAK}.kamera(${JSON.stringify({tryb: 'wolna', az, kat, zoom, przes})})`);
          await klatki(5); await zrzut(nazwa);
        };
        await json("document.body.classList.add('bez-hud')");
        await kadr('piraci-spoczynek', 22, 46, W / 1050);
        await json(`${ai}.wlacz(${id}, true)`);
        const czekajNaSalwe = (bron, prog) => json(`(async () => {
          const g = ${HAK}, t = performance.now();
          g.ustaw({pauza:false});
          while (performance.now() - t < 18000) {
            await g.runFrames(1);
            const s = g.walka.stats();
            if (s.obraz.${bron} >= ${prog} && s.pociski > 0) { g.ustaw({pauza:true}); return g.ai.strzaly()[${id}]; }
          }
          return 0;
        })()`);
        const przed = (await json(`${w}.stats()`)).obraz;
        const lekkie = await czekajNaSalwe('kiel', przed.kiel + 6);
        await kadr('piraci-kiel', 22, 46, W / 1050);
        const strzaly = await czekajNaSalwe('rozpruwacz', przed.rozpruwacz + 2);
        await kadr('piraci-salwa', 22, 46, W / 1050);
        await kadr('piraci-gora', 0, 8, W / 1000);
        const s = await json(`${w}.stats()`);
        raport.sceny.pirackieDziala = { strzaly, ...s };
        if (!lekkie || !strzaly || s.fx.trafieniaWlasne || s.obraz.bledyFx || s.wieze3D.pominiete) kod = 1;
        await json("document.body.classList.remove('bez-hud')");
        await json(`${HAK}.kamera({tryb:'zablokowana',przes:[0,0,0],zoom:${H/4800}})`);
        await json(`${HAK}.ustaw({pauza:false})`); await json(`${HAK}.reset()`);
        for (const gr of [1, 2]) await json(`${w}.ustawAuto(${gr}, ${auto[gr]})`);
      } else if (sc === 'szkielet') {
        // Atlas i każda kukła z bliska (z góry i z boku, obie kamery): czy bryły belek przebijają poszycie (obraz = fizyka)
        await json(`${HAK}.reset()`); await czekaj(400);
        const st0 = (await json(`${HAK}.stats()`)).fizyka;
        const okr = [{ m: 'atlas', p: st0.gracz.pozycja, zoom: 0.55 }, ...st0.kukly.map((k) => ({ m: k.model, p: k.pozycja, zoom: 1.1 }))];
        const gp = st0.gracz.pozycja;
        for (const o of okr) {
          const przes = [o.p[0] - gp[0], o.p[1] - gp[1], o.p[2] - gp[2]];
          for (const [nazwa, kam] of [['gora', { tryb: 'wolna', az: 0, kat: 5, zoom: o.zoom }], ['bok', { tryb: 'wolna', az: 90, kat: 82, zoom: o.zoom }], ['40', { tryb: 'wolna', az: 0, kat: 40, zoom: o.zoom }]]) {
            await json(`${HAK}.kamera(${JSON.stringify({ ...kam, przes })})`); await czekaj(400);
            await zrzut(`10-szkielet-${o.m}-${nazwa}`);
          }
        }
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: ${(H / 4800).toFixed(4)} })`); await czekaj(200);
        raport.sceny.szkielet = { okrety: okr.map((o) => o.m), szkielet: (await json(`${HAK}.stats()`)).fizyka.szkielet, okrety3: (await json(`${HAK}.stats()`)).fizyka.okretySzkielet };
      } else if (sc === 'kokpit') {
        // KROK 4: kokpit przy starcie (kopuła z radarem, łuki SZKIELET / PŁYTY, prędkość, wysokość, linia kursu)
        await json(`${HAK}.reset()`); await czekaj(1200);
        await zrzut('11-kokpit-start');
        wycinek('11-kokpit-start', '11b-kokpit-kopula', W / 2 - 0.36 * H, H - 0.42 * H, 0.72 * H, 0.42 * H);
        raport.sceny.kokpit = await json(`${IF}.stan()`);
        if (!raport.sceny.kokpit?.kokpit?.widoczny) { console.log('KOKPIT: niewidoczny'); kod = 1; }
      } else if (sc === 'radar') {
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${IF}.zasiegRadaru(5000)`);
        await czekaj(3200);     // dwa obroty anteny (2,4 s) — ślady dojrzewają
        await zrzut('12-radar-trzy-kukly');
        wycinek('12-radar-trzy-kukly', '12b-radar-kopula', W / 2 - 0.36 * H, H - 0.42 * H, 0.72 * H, 0.42 * H);
        const st = await json(`${IF}.stan()`);
        raport.sceny.radar = st.radar;
        console.log(`radar: ${JSON.stringify(st.radar)}`);
        if (!st.radar || st.radar.slady < 3) { console.log('RADAR: mniej niż trzy ślady'); kod = 1; }
        await json(`${IF}.zasiegRadaru(20000)`);
      } else if (sc === 'skan') {
        await json(`${HAK}.reset()`); await czekaj(400);
        await json(`${HAK}.kamera({ zoom: 0.12 })`); await czekaj(500);
        await zrzut('13a-skan-przed');
        await json(`${IF}.skan()`);
        await czekaj(150);
        await json(`${HAK}.ustaw({ pauza: true })`);     // fala stoi (zegar skanu = czas fizyki)
        await czekaj(200);
        await zrzut('13b-skan-w-trakcie');
        const wTrakcie = await json(`${IF}.stan()`);
        await json(`${HAK}.ustaw({ pauza: false })`);
        await czekaj(2600);
        await zrzut('13c-skan-po');
        const po = await json(`${IF}.stan()`);
        raport.sceny.skan = { wTrakcie: wTrakcie.skaner, po: po.skaner };
        console.log(`skan: w trakcie ${wTrakcie.skaner.wykryte.length}, po ${po.skaner.wykryte.length} (${po.skaner.wykryte.map((w) => w.klucz).join(', ')})`);
        if (po.skaner.wykryte.length !== 3) { console.log('SKAN: nie wykrył trzech kukieł'); kod = 1; }
        await json(`${HAK}.kamera({ zoom: ${(H / 4800).toFixed(4)} })`);
      } else if (sc === 'namiar') {
        // cel (Bellator) 400 j. WYŻEJ niż gracz: gracz 2200 j. na południe od niego i 400 j. niżej, pauza (poza stoi)
        await json(`${HAK}.reset()`); await czekaj(400);
        const pb = await graczPrzy('bellator', -300, -1500, -400);
        await czekaj(400);
        await json(`${HAK}.ustaw({ pauza: true })`);
        await json(`${IF}.namierz('bellator')`);
        const wyniki = [];
        // celownik: bez haka kroku 3 — brak; hak zastępczy narzędzia (punkt celowania = punkt sceny 300 j. nad dziobem
        // celu) — celownik w rzucie tego punktu
        const walkaMa = await json(`!!(${HAK}.walka && ${HAK}.walka.punktCelowania)`);
        await json(`${IF}.mysz(${Math.round(W * 0.62)}, ${Math.round(H * 0.38)})`); await czekaj(150);
        const bezHaka = walkaMa ? null : (await json(`${IF}.stan()`)).nakladka.celownik;
        if (bezHaka) { console.log('CELOWNIK: rysuje się bez haka kroku 3'); kod = 1; }
        const zastepczy = !walkaMa;
        if (zastepczy) {
          await json(`(() => { const g = ${HAK}, w = g.wnetrze, b = w.fiz.okrety.find((o) => o.d.klucz === 'bellator').model.bodies[0];
            g.walka = Object.assign(g.walka || {}, { punktCelowania: () => ({ scena: [w.u.X + b.pos.x + 300, w.u.Y + b.pos.y, b.pos.z + 300] }) }); return true; })()`);
        }
        for (const [nazwa, kam] of [['zablokowana', { tryb: 'zablokowana', zoom: 0.22 }], ['wolna', { tryb: 'wolna', az: -25, kat: 62, zoom: 0.22 }]]) {
          await json(`${HAK}.kamera(${JSON.stringify(kam)})`); await czekaj(500);
          const r = await json(`${IF}.rzut('bellator')`);
          await czekaj(150);
          await zrzut(`14-namiar-cel-wyzej-${nazwa}`);
          const st = await json(`${IF}.stan()`);
          const c = st.nakladka.celPx;
          const zgodny = !!c && Math.abs(c.x - r.x) < 0.5 && Math.abs(c.y - r.y) < 0.5;
          // celownik = rzut punktu celowania kamerą tej klatki (`rzutNaEkran`)
          const rp = await json(`(() => { const p = ${HAK}.walka.punktCelowania(); const c = ${HAK}.kameraKlatki(); const v = [p.scena[0] - c.position.x, p.scena[1] - c.position.y, p.scena[2] - c.position.z];
            const g = v[0] * c.przod[0] + v[1] * c.przod[1] + v[2] * c.przod[2], t = Math.tan(c.fov * Math.PI / 360);
            return { x: c.viewW / 2 + (v[0] * c.prawo[0] + v[1] * c.prawo[1] + v[2] * c.prawo[2]) / (g * t * c.aspect) * c.viewW / 2, y: c.viewH / 2 - (v[0] * c.gora[0] + v[1] * c.gora[1] + v[2] * c.gora[2]) / (g * t) * c.viewH / 2 }; })()`);
          const cp = st.nakladka.celownikPx;
          const celownikZgodny = !!st.nakladka.celownik && !!cp && Math.abs(cp.x - rp.x) < 0.5 && Math.abs(cp.y - rp.y) < 0.5;
          if (!celownikZgodny) { console.log(`CELOWNIK ${nazwa}: ${JSON.stringify(cp)} ≠ rzut punktu ${JSON.stringify(rp)}`); kod = 1; }
          wyniki.push({ kamera: nazwa, stan: st.kamera, rzutCelu: r, znacznik: c, zgodny, celownik: cp, rzutPunktu: rp, celownikZgodny, cel: st.namiar.cel, dz: st.okrety.find((o) => o.klucz === 'bellator').z - st.gracz.z });
          if (c && !c.krawedz) wycinek(`14-namiar-cel-wyzej-${nazwa}`, `14b-namiar-${nazwa}-przy-celu`, c.x - 240, c.y - 200, 480, 400);
          if (!zgodny) { console.log(`NAMIAR ${nazwa}: znacznik ${JSON.stringify(c)} ≠ rzut celu ${JSON.stringify(r)}`); kod = 1; }
        }
        if (zastepczy) await json(`(() => { delete ${HAK}.walka.punktCelowania; return true; })()`);
        raport.sceny.namiar = { bellator: pb, wyniki, celownikBezHaka: bezHaka, hakZastepczy: zastepczy };
        console.log(`namiar: ${wyniki.map((w) => `${w.kamera}: Δz ${Math.round(w.dz)}, znacznik ${w.zgodny ? '= rzut celu' : 'ROZJAZD'}, celownik ${w.celownikZgodny ? '= rzut punktu' : 'ROZJAZD'}`).join('; ')}; bez haka kroku 3 celownik: ${bezHaka === null ? 'hak jest' : bezHaka ? 'JEST (błąd)' : 'brak'}`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
        await json(`${HAK}.ustaw({ pauza: false })`);
      } else if (sc === 'krawedz') {
        // cel poza kadrem: blisko gracza (zoom 1,2), namiar na Iron Skull (kilka km dalej) — grot celu przy krawędzi,
        // a w wolnej kamerze — cel za kamerą (grot odwrócony)
        await json(`${HAK}.reset()`); await czekaj(400);
        await json(`${IF}.namierz('iron-skull')`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 1.2 })`); await czekaj(500);
        await zrzut('15-cel-poza-kadrem-zablokowana');
        const st40 = await json(`${IF}.stan()`);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 180, kat: 70, zoom: 0.5 })`); await czekaj(600);
        await zrzut('15b-cel-poza-kadrem-wolna');
        const stW = await json(`${IF}.stan()`);
        raport.sceny.krawedz = { zablokowana: st40.nakladka, wolna: stW.nakladka, cel: st40.namiar.cel };
        if (!st40.nakladka.celPx?.krawedz || !stW.nakladka.celPx?.krawedz) { console.log(`KRAWĘDŹ: brak grota (${JSON.stringify(st40.nakladka.celPx)} / ${JSON.stringify(stW.nakladka.celPx)})`); kod = 1; }
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
        await json(`${IF}.namierz(null)`);
      } else if (sc === 'czujka') {
        // czujka niewpięta (obraz tylko pod kamerę ortho): PPM trzymany w stanie zablokowanym nic nie robi — kamera stoi
        // w pozie zablokowanej, bez błędów; moduł obrazu czujki nie jest w grafie strony (bez wpisów rozgrzewki i kroku)
        await json(`${HAK}.reset()`); await czekaj(400);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.08 })`); await czekaj(300);
        const k0 = await json(`${HAK}.kameraKlatki()`);
        await json(`${IF}.mysz(${Math.round(W * 0.5)}, ${Math.round(H * 0.15)})`);
        await json(`${IF}.ppm(true)`); await czekaj(1200);
        await zrzut('16-ppm-zablokowana');
        const k1 = await json(`${HAK}.kameraKlatki()`);
        const st = await json(`${IF}.stan()`);
        await json(`${IF}.ppm(false)`);
        const moduly = await json(`performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /czujniki3D|czujkaView|kontaktyTSL/.test(n))`);
        const kroki = await json(`(${HAK}.wnetrze.Core3D._fxSteps || ${HAK}.wnetrze.Core3D.fx?.steps || []).map((s) => s.name).filter((n) => /czujnik/.test(n))`);
        const ruch = Math.abs(k1.position.x - k0.position.x) + Math.abs(k1.position.y - k0.position.y) + Math.abs(k1.position.z - k0.position.z);
        raport.sceny.czujka = { stan: st.kamera, ruchKamery: ruch, modulyCzujki: moduly, krokiCzujki: kroki };
        console.log(`czujka (PPM, zablokowana): stan ${st.kamera}, ruch kamery ${ruch.toFixed(3)}, moduły obrazu czujki ${moduly.length}, kroki ${kroki.length}`);
        if (st.kamera !== 'zablokowana' || ruch > 1e-3 || moduly.length || kroki.length) { console.log('CZUJKA: PPM w stanie zablokowanym coś zmienia albo obraz czujki jest w grafie'); kod = 1; }
      } else if (sc === 'kokpitNaped') {
        // KROK 4 × KROK 2: kokpit w hipercruise'ie, w ładowaniu skoku i w skoku — prawdziwy napęd (adapter `stanNapedu`):
        // linia trybu, łuk prędkości z vmax trybu, kontrolka WARP, celownik zimny (broń zablokowana w rdzeniu)
        await json(`${HAK}.reset()`); await czekaj(600);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
        await json(`${IF}.mysz(${Math.round(W * 0.6)}, ${Math.round(H * 0.35)})`);
        const czekajNa = async (war, limitS = 25) => { const t0 = Date.now(); for (;;) { await klatki(3); const st = await json(`${HAK}.naped.stan()`); if (war(st)) return st; if (Date.now() - t0 > limitS * 1000) return null; await sleep(60); } };
        const wyn = {};
        // hipercruise kursem
        await json(`${HAK}.naped.hiper()`);
        const stH = await czekajNa((st) => st?.tryb === 'hiper' && st.hiper.speed > 3000);
        await czekaj(400);
        await zrzut('17a-kokpit-hipercruise');
        wycinek('17a-kokpit-hipercruise', '17b-kokpit-hipercruise-kopula', W / 2 - 0.36 * H, H - 0.42 * H, 0.72 * H, 0.42 * H);
        wyn.hiper = { naped: stH ? { tryb: stH.tryb, v: Math.round(stH.hiper.speed) } : null, interfejs: (await json(`${IF}.stan()`)).naped, tryb: (await json(`${IF}.stan()`)).pas.tryb };
        await json(`${HAK}.naped.przerwij()`);
        await czekajNa((st) => st?.tryb === 'bojowy', 30);
        await json(`${HAK}.reset()`); await czekaj(600);
        // skok kursem: ładowanie, potem skok
        await json(`${HAK}.naped.warp()`);
        const stL = await czekajNa((st) => st?.warp?.state === 'charging', 10);
        // ładowanie trwa ~0,8 s — stan interfejsu PRZED zrzutem (zrzut przy dużym oknie bywa dłuższy)
        const ifL = await json(`${IF}.stan()`);
        await zrzut('17c-kokpit-ladowanie-skoku');
        wyn.ladowanie = { naped: stL ? stL.warp.state : null, interfejs: ifL.naped, celownik: ifL.nakladka.celownik };
        const stS = await czekajNa((st) => st?.warp?.state === 'active' && st.warp.speed > 20000, 15);
        await zrzut('17d-kokpit-skok');
        wycinek('17d-kokpit-skok', '17e-kokpit-skok-kopula', W / 2 - 0.36 * H, H - 0.42 * H, 0.72 * H, 0.42 * H);
        const ifS = await json(`${IF}.stan()`);
        wyn.skok = { naped: stS ? { state: stS.warp.state, v: Math.round(stS.warp.speed) } : null, interfejs: ifS.naped, tryb: ifS.pas.tryb };
        await json(`${HAK}.naped.przerwij()`);
        await czekajNa((st) => st?.tryb === 'bojowy', 40);
        await json(`${HAK}.reset()`); await czekaj(600);
        raport.sceny.kokpitNaped = wyn;
        console.log(`kokpit + napęd: ${JSON.stringify(wyn)}`);
        const zle = [];
        if (!wyn.hiper.interfejs || wyn.hiper.interfejs.napis !== 'HIPERCRUISE' || !wyn.hiper.interfejs.zimna || !(wyn.hiper.interfejs.vMax > 700)) zle.push('hipercruise');
        if (!wyn.ladowanie.interfejs || wyn.ladowanie.interfejs.warpState !== 'charging' || !wyn.ladowanie.interfejs.zimna) zle.push('ładowanie skoku');
        if (!wyn.skok.interfejs || wyn.skok.interfejs.napis !== 'WARP' || wyn.skok.interfejs.warpState !== 'active' || !wyn.skok.interfejs.zimna) zle.push('skok');
        if (zle.length) { console.log(`KOKPIT + NAPĘD: zły stan — ${zle.join(', ')}`); kod = 1; }
      } else if (sc === 'namiarSalwa') {
        // KROK 4 × KROK 3: namiar na okręt dodany w biegu (prawdziwe F6), salwa wież w namierzony cel, sloty broni z
        // `walka.grupy()`; usunięcie namierzonego (prawdziwe F10) — namiar spada; namiar na środkowy z dwóch dodanych,
        // F10 usuwa ostatni — namiar zostaje na swoim; F9 (okręty od nowa) — namiar spada, encje nowe
        await json(`${HAK}.reset()`); await czekaj(800);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.14 })`);
        const idy = async () => (await json(`${HAK}.walka.okrety()`)).filter((o) => !o.gracz).map((o) => o.id);
        const przed = await idy();
        await klawisz('F6'); await czekaj(1200);
        const po6 = await idy();
        const nowy = po6.find((i) => !przed.includes(i));
        const wyn = { przed, po6, nowy };
        const zle = [];
        if (nowy == null) zle.push('F6 nie dodało okrętu');
        else {
          wyn.namiar = await json(`${IF}.namierz(${nowy})`);
          await json(`${HAK}.walka.celuj({ okret: ${nowy}, lokalny: [0, 0, 20] })`);
          await czekaj(2200);
          await json(`${HAK}.walka.ustaw({ grupa: 2 })`); await json(`${HAK}.walka.ogien(true)`);
          await czekaj(900);
          await zrzut('18a-namiar-salwa-bateria');
          const stO = await json(`${IF}.stan()`);
          wyn.salwa = { namiar: stO.namiar, bronie: stO.pas.bronie, celPx: stO.nakladka.celPx, celownik: stO.nakladka.celownik };
          await czekaj(900);
          await json(`${HAK}.walka.ogien(false)`);
          if (stO.namiar.id !== `okret-${nowy}`) zle.push('namiar nie na dodanym okręcie');
          if (!stO.pas.bronie[1]?.wRece) zle.push('bateria główna nie jest w ręce na taśmie');
          // F10: usunięcie namierzonego
          await klawisz('F10'); await czekaj(800);
          await zrzut('18b-po-usunieciu-namierzonego');
          const st10 = await json(`${IF}.stan()`);
          wyn.poF10 = { namiar: st10.namiar, okrety: await idy(), celPx: st10.nakladka.celPx };
          if (st10.namiar.cel) zle.push(`namiar po F10 na ${st10.namiar.id} (powinien spaść)`);
          // dwa dodane, namiar na pierwszy (środek listy), F10 usuwa drugi — namiar zostaje
          await klawisz('F6'); await czekaj(900);
          const a = (await idy()).find((i) => !wyn.poF10.okrety.includes(i));
          await klawisz('F6'); await czekaj(900);
          await json(`${IF}.namierz(${a})`);
          await klawisz('F10'); await czekaj(800);
          const stM = await json(`${IF}.stan()`);
          wyn.srodek = { namierzony: a, namiar: stM.namiar, okrety: await idy() };
          if (stM.namiar.id !== `okret-${a}` || stM.namiar.martwy) zle.push(`namiar przeskoczył po usunięciu innego (${stM.namiar.id})`);
          // F9: okręty od nowa
          await klawisz('F9'); await czekaj(1500);
          const st9 = await json(`${IF}.stan()`);
          wyn.poF9 = { namiar: st9.namiar, okrety: st9.okrety.map((o) => o.klucz) };
          await zrzut('18c-po-f9');
          if (st9.namiar.cel) zle.push('namiar po F9 (powinien spaść)');
        }
        raport.sceny.namiarSalwa = wyn;
        console.log(`namiar + salwa: ${JSON.stringify(wyn)}`);
        if (zle.length) { console.log(`NAMIAR + SALWA: ${zle.join('; ')}`); kod = 1; }
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
      } else if (sc === 'cialaNamiar') {
        // KROK 4 — NAMIERZANIE CIAŁ KURSOREM (prośba użytkownika 2026-12-14): kursor na ciele ładuje pierścień, po ~0,7 s
        // ciało = wybrany cel podróży (panel napędu), PPM klik = TRAVEL TO; PPM z przeciągnięciem — obrót, bez lotu.
        // Pozy kamery szukane po kolei, aż w kadrze będzie tarcza (rp ≥ 25 px) i kropka (rp < 10 px).
        await json(`${HAK}.reset()`); await czekaj(600);
        const pref = args.query ? `20-x${(String(args.query).match(/orbity=(\d+)/) || [])[1] || 'q'}` : '19';
        const zoom0 = (H / 4800).toFixed(4);
        const pozy = [{ tryb: 'zablokowana', zoom: +zoom0 }, { tryb: 'zablokowana', zoom: 0.03 }, { tryb: 'wolna', az: 0, kat: 80, zoom: 0.05 },
          { tryb: 'wolna', az: 90, kat: 80, zoom: 0.05 }, { tryb: 'wolna', az: 180, kat: 80, zoom: 0.05 }, { tryb: 'wolna', az: 270, kat: 80, zoom: 0.05 },
          { tryb: 'wolna', az: 45, kat: 84, zoom: 0.02 }, { tryb: 'wolna', az: 225, kat: 84, zoom: 0.02 }];
        const wKadrze = (q) => q.wKadrze && q.x > 60 && q.x < W - 380 && q.y > 60 && q.y < H - 0.3 * H;
        let tarcza = null, kropka = null, pozaT = null, pozaK = null;
        const przeglad = [];
        // kropka = PLANETA mała na ekranie (rp > 0 — kula; punkty Start / Pas nie liczą się)
        for (const p of pozy) {
          await json(`${HAK}.kamera(${JSON.stringify(p)})`); await czekaj(500);
          const rz = (await json(`${IF}.stan()`)).ciala.rzuty;
          przeglad.push({ p, wKadrze: rz.filter((r) => r.wKadrze).map((r) => `${r.id}:${r.rp}`) });
          if (!tarcza) { const q = rz.find((r) => wKadrze(r) && r.rp >= 25); if (q) { tarcza = q.id; pozaT = p; } }
          if (!kropka) { const q = rz.find((r) => wKadrze(r) && r.rp > 0 && r.rp < 10 && r.id !== tarcza); if (q) { kropka = q.id; pozaK = p; } }
          if (tarcza && kropka) break;
        }
        const wyn = { tarcza, kropka, pozaT, pozaK, przeglad };
        const zle = [];
        const naCiale = async (id) => { const r = await json(`${IF}.rzutCiala('${id}')`); await json(`${IF}.mysz(${r.x}, ${r.y})`); return r; };
        const czekajStan = async (war, limitS = 5) => { const t0 = Date.now(); for (;;) { await klatki(2); const st = await json(`${IF}.stan()`); if (war(st)) return st; if (Date.now() - t0 > limitS * 1000) return st; } };
        // 1. tarcza: ładowanie w połowie (kursor na środku), potem oznaczenie
        if (tarcza) {
          await json(`${HAK}.kamera(${JSON.stringify(pozaT)})`); await czekaj(400);
          await json(`${IF}.mysz(${Math.round(W * 0.05)}, ${Math.round(H * 0.5)})`); await czekaj(400);   // kursor z dala — ładunek 0
          // „w połowie”: na czas zrzutu ładowanie wydłużone (3 s) — odpytywanie stanu bywa wolniejsze niż 0,7 s ładowania
          // tarcza nie może być już wybranym celem (wcześniejsze sceny mogły zostawić na niej kursor) — wybór innego jak N / B
          await json(`${HAK}.naped.wybierz('${tarcza === 'mars' ? 'venus' : 'mars'}')`);
          const czasLad = (await json(`${IF}.nastawy()`)).czasLadowania;
          await json(`${IF}.nastawy({ czasLadowania: 3 })`);
          await naCiale(tarcza);
          const stP = await czekajStan((st) => st.ciala.ladowany === tarcza && st.ciala.ladunek >= 0.4, 4);
          await zrzut(`${pref}a-ladowanie-w-polowie`);
          wyn.polowa = { ladunek: stP.ciala.ladunek, ladowany: stP.ciala.ladowany };
          await json(`${IF}.nastawy({ czasLadowania: ${czasLad} })`);
          const stT = await czekajStan((st) => st.ciala.wybrany === tarcza, 3);
          await czekaj(150);
          await zrzut(`${pref}b-oznaczona-tarcza`);
          wyn.tarczaWynik = { wybrany: stT.ciala.wybrany, wybranyNapedu: await json(`${HAK}.naped.wybrany()`), px: stT.ciala.px };
          if (!(wyn.polowa.ladunek > 0.2 && wyn.polowa.ladunek < 0.95)) zle.push(`ładowanie w połowie: ${wyn.polowa.ladunek}`);
          if (wyn.tarczaWynik.wybranyNapedu !== tarcza) zle.push('tarcza nie została celem podróży');
        } else zle.push('brak tarczy w kadrze');
        // 2. kropka: oznaczenie małego ciała
        if (kropka) {
          await json(`${HAK}.kamera(${JSON.stringify(pozaK)})`); await czekaj(400);
          const r = await json(`${IF}.rzutCiala('${kropka}')`);
          await json(`${IF}.mysz(${r.x + 14}, ${r.y - 6})`);     // obok kropki, w promieniu ekranowym
          const stK = await czekajStan((st) => st.ciala.wybrany === kropka, 3);
          await czekaj(150);
          await zrzut(`${pref}c-oznaczona-kropka`);
          wyn.kropkaWynik = { wybrany: stK.ciala.wybrany, wybranyNapedu: await json(`${HAK}.naped.wybrany()`), px: stK.ciala.px, malych: stK.ciala.malych };
          if (wyn.kropkaWynik.wybranyNapedu !== kropka) zle.push('kropka nie została celem podróży');
          // 3. kursor nad kopułą kokpitu — nic się nie ładuje
          await json(`${IF}.mysz(${Math.round(W / 2)}, ${Math.round(H - 40)})`); await czekaj(300);
          wyn.nadKopula = (await json(`${IF}.stan()`)).ciala.kandydat;
          if (wyn.nadKopula) zle.push(`kursor nad kopułą ładuje ${wyn.nadKopula}`);
          // 4. cel poza kadrem: kamera odwrócona od oznaczonego — grot przy krawędzi
          const odwr = pozaK.tryb === 'wolna' ? { ...pozaK, az: (pozaK.az + 180) % 360 } : { tryb: 'wolna', az: 180, kat: 80, zoom: 0.05 };
          await json(`${HAK}.kamera(${JSON.stringify(odwr)})`); await czekaj(500);
          await zrzut(`${pref}d-cel-podrozy-poza-kadrem`);
          wyn.poza = (await json(`${IF}.stan()`)).ciala.px;
          if (!wyn.poza?.krawedz) zle.push('cel podróży poza kadrem bez grota');
          // 5. PPM z przeciągnięciem (wolna kamera) na oznaczonym — obrót, bez lotu
          await json(`${HAK}.kamera(${JSON.stringify({ ...pozaK, tryb: 'wolna', az: pozaK.az ?? 0, kat: pozaK.kat ?? 40 })})`); await czekaj(500);
          let rk = await json(`${IF}.rzutCiala('${kropka}')`);
          const lec0 = (await json(`${IF}.stan()`)).ciala.ppmLec;
          const mysz = (type, x, y, extra = {}) => cdp.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button: 'right', ...extra });
          await mysz('mouseMoved', rk.x + 10, rk.y - 4, { button: 'none' }); await czekaj(400);
          await mysz('mousePressed', rk.x + 10, rk.y - 4, { buttons: 2, clickCount: 1 });
          for (let i = 1; i <= 6; i++) { await mysz('mouseMoved', rk.x + 10 + i * 8, rk.y - 4, { buttons: 2 }); await klatki(1); }
          await mysz('mouseReleased', rk.x + 58, rk.y - 4, { buttons: 0, clickCount: 1 });
          await czekaj(300);
          const stD = await json(`${IF}.stan()`);
          wyn.przeciagniecie = { ppmLec: stD.ciala.ppmLec - lec0, podroz: !!(await json(`${HAK}.naped.stan()`))?.podroz };
          if (wyn.przeciagniecie.ppmLec || wyn.przeciagniecie.podroz) zle.push('PPM z przeciągnięciem uruchomił lot');
          // 6. PPM klik na oznaczonym — TRAVEL TO rusza (stan napędu)
          await json(`${HAK}.kamera(${JSON.stringify(pozaK)})`); await czekaj(500);
          rk = await json(`${IF}.rzutCiala('${kropka}')`);
          await mysz('mouseMoved', rk.x + 10, rk.y - 4, { button: 'none' }); await czekaj(400);
          await mysz('mousePressed', rk.x + 10, rk.y - 4, { buttons: 2, clickCount: 1 }); await klatki(2);
          await mysz('mouseReleased', rk.x + 10, rk.y - 4, { buttons: 0, clickCount: 1 });
          const t0 = Date.now(); let stN = null;
          while (Date.now() - t0 < 4000) { await klatki(3); stN = await json(`${HAK}.naped.stan()`); if (stN?.podroz) break; }
          await czekaj(300);
          await zrzut(`${pref}e-ppm-lot`);
          wyn.lot = { podroz: stN?.podroz ? { cel: stN.podroz.cel.id, etap: stN.podroz.etap } : null, ppmLec: (await json(`${IF}.stan()`)).ciala.ppmLec - lec0 };
          if (wyn.lot.podroz?.cel !== kropka) zle.push(`PPM klik nie ruszył podróży do ${kropka}: ${JSON.stringify(wyn.lot)}`);
          // PPM drugi raz w trakcie podróży — nic nie przerywa
          await mysz('mousePressed', rk.x + 10, rk.y - 4, { buttons: 2, clickCount: 1 }); await klatki(2);
          await mysz('mouseReleased', rk.x + 10, rk.y - 4, { buttons: 0, clickCount: 1 });
          await czekaj(400);
          wyn.lotPoDrugimPPM = !!(await json(`${HAK}.naped.stan()`))?.podroz;
          if (!wyn.lotPoDrugimPPM) zle.push('PPM w trakcie podróży ją przerwał');
          await json(`${HAK}.naped.przerwij()`); await czekaj(300);
        } else zle.push('brak kropki w kadrze');
        // 7. KAMERA ZABLOKOWANA: dalekie planety poza kadrem — grot przy krawędzi; kursor na grocie ładuje, PPM — lot
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom0} })`); await czekaj(500);
        const wyb0 = await json(`${HAK}.naped.wybrany()`);
        const rzZ = (await json(`${IF}.stan()`)).ciala.rzuty;
        const naGrocie = rzZ.find((r) => r.kraw && r.id !== wyb0 && r.id !== 'start' && r.kraw.x > 120 && r.kraw.x < W - 420);
        if (naGrocie) {
          await json(`${IF}.mysz(${naGrocie.kraw.x}, ${naGrocie.kraw.y})`);
          const stG = await czekajStan((st) => st.ciala.wybrany === naGrocie.id, 3);
          await czekaj(150);
          await zrzut(`${pref}f-zablokowana-grot-oznaczony`);
          const mysz2 = (type, x, y, extra = {}) => cdp.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button: 'right', ...extra });
          const lec0 = stG.ciala.ppmLec;
          await mysz2('mouseMoved', naGrocie.kraw.x, naGrocie.kraw.y, { button: 'none' }); await czekaj(300);
          await mysz2('mousePressed', naGrocie.kraw.x, naGrocie.kraw.y, { buttons: 2, clickCount: 1 }); await klatki(2);
          await mysz2('mouseReleased', naGrocie.kraw.x, naGrocie.kraw.y, { buttons: 0, clickCount: 1 });
          const t0 = Date.now(); let stN = null;
          while (Date.now() - t0 < 4000) { await klatki(3); stN = await json(`${HAK}.naped.stan()`); if (stN?.podroz) break; }
          wyn.zablokowana = { grot: naGrocie.id, wybrany: stG.ciala.wybrany, ppmLec: (await json(`${IF}.stan()`)).ciala.ppmLec - lec0, podroz: stN?.podroz?.cel?.id || null };
          if (wyn.zablokowana.wybrany !== naGrocie.id) zle.push('grot przy krawędzi nie oznaczył ciała');
          if (wyn.zablokowana.podroz !== naGrocie.id) zle.push('PPM na grocie nie ruszył podróży');
          await json(`${HAK}.naped.przerwij()`); await czekaj(300);
        } else zle.push('kamera zablokowana: brak grota ciała przy krawędzi');
        // 8. PANEL PRZEŁĄCZNIKÓW (F2, lewy dolny róg): kursor nad przyciskiem i otwartym panelem niczego nie ładuje, PPM nad
        // panelem nie wysyła lotu, panel jest w strefach przycięcia (groty i etykiety go nie zasłaniają), klik opcji
        // „Namierzanie planet: czas ładowania” zmienia nastawę od razu (prawdziwa mysz CDP — zdarzenia idą do DOM panelu)
        {
          const mL = (type, x, y, extra = {}) => cdp.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button: 'left', ...extra });
          const mP = (type, x, y, extra = {}) => cdp.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button: 'right', ...extra });
          const prost = (sel) => json(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }; })()`);
          await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom0} })`); await czekaj(400);
          const wybP = await json(`${HAK}.naped.wybrany()`);
          const przyc = await prost('#przelaczniki-przycisk');
          if (!przyc) zle.push('brak przycisku przełączników');
          else {
            // kursor nad przyciskiem (zamknięty panel) — 1,2 s
            await mL('mouseMoved', (przyc.x0 + przyc.x1) / 2, (przyc.y0 + przyc.y1) / 2, { button: 'none' });
            await czekaj(1200);
            const stB = await json(`${IF}.stan()`);
            wyn.nadPrzyciskiem = { kandydat: stB.ciala.kandydat, nadKanwa: stB.ciala.nadKanwa };
            if (stB.ciala.kandydat) zle.push(`kursor nad przyciskiem przełączników ładuje ${stB.ciala.kandydat}`);
            await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'F2', code: 'F2', windowsVirtualKeyCode: 113 });
            await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'F2', code: 'F2', windowsVirtualKeyCode: 113 });
            await czekaj(400);
            const pan = await prost('#przelaczniki-panel');
            if (!pan) zle.push('F2 nie otworzył panelu przełączników');
            else {
              const px = (pan.x0 + pan.x1) / 2, py = (pan.y0 + pan.y1) / 2;
              await mL('mouseMoved', px, py, { button: 'none' }); await czekaj(1200);
              const stO = await json(`${IF}.stan()`);
              const s5 = stO.ciala.strefy[5];
              wyn.nadPanelem = { kandydat: stO.ciala.kandydat, nadKanwa: stO.ciala.nadKanwa, strefa: s5, panel: pan };
              if (stO.ciala.kandydat) zle.push(`kursor nad panelem przełączników ładuje ${stO.ciala.kandydat}`);
              if (!(Math.abs(s5.x0 - pan.x0) < 2 && Math.abs(s5.y0 - pan.y0) < 2 && Math.abs(s5.x1 - pan.x1) < 2 && Math.abs(s5.y1 - pan.y1) < 2)) zle.push(`otwarty panel nie jest strefą przycięcia: ${JSON.stringify(s5)} ≠ ${JSON.stringify(pan)}`);
              // PPM klik nad panelem — bez lotu
              const lec0 = stO.ciala.ppmLec;
              await mP('mousePressed', px, py, { buttons: 2, clickCount: 1 }); await klatki(2);
              await mP('mouseReleased', px, py, { buttons: 0, clickCount: 1 }); await czekaj(400);
              wyn.ppmNadPanelem = { ppmLec: (await json(`${IF}.stan()`)).ciala.ppmLec - lec0, podroz: !!(await json(`${HAK}.naped.stan()`))?.podroz, wybrany: await json(`${HAK}.naped.wybrany()`) };
              if (wyn.ppmNadPanelem.ppmLec || wyn.ppmNadPanelem.podroz) zle.push('PPM nad panelem przełączników ruszył lot');
              if (wyn.ppmNadPanelem.wybrany !== wybP) zle.push('kursor nad panelem przestawił cel podróży');
              await zrzut(`${pref}g-panel-przelacznikow-otwarty`);
              // groty ciał, które wypadłyby pod panelem — przycięte (liczba do raportu)
              const rzP = (await json(`${IF}.stan()`)).ciala.rzuty;
              wyn.grotyPodPanelem = rzP.filter((r) => r.kraw && r.kraw.x >= pan.x0 && r.kraw.x <= pan.x1 && r.kraw.y >= pan.y0 && r.kraw.y <= pan.y1).map((r) => r.id);
              // klik opcji „długi 1,2 s” — nastawa od razu; powrót do zwykłego
              const op = (v) => `#przelaczniki-panel button[data-akcja="opcja"][data-id="namiarCzas"][data-wartosc="${v}"]`;
              const sr = await json(`(() => { const e = document.querySelector(${JSON.stringify(op('1.2'))}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; })()`);
              if (!sr) zle.push('panel bez przełącznika namiarCzas');
              else {
                await mL('mouseMoved', sr.x, sr.y, { button: 'none' });
                await mL('mousePressed', sr.x, sr.y, { buttons: 1, clickCount: 1 });
                await mL('mouseReleased', sr.x, sr.y, { buttons: 0, clickCount: 1 });
                await klatki(4);
                wyn.przelacznikCzas = (await json(`${IF}.nastawy()`)).czasLadowania;
                if (wyn.przelacznikCzas !== 1.2) zle.push(`klik „długi 1,2 s” nie zmienił czasu ładowania: ${wyn.przelacznikCzas}`);
              }
              wyn.przelaczniki = (await json(`${HAK}.przelaczniki.lista()`)).filter((p) => p.id.startsWith('namiar')).map((p) => `${p.id}=${p.wartosc}`);
              await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'F2', code: 'F2', windowsVirtualKeyCode: 113 });
              await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'F2', code: 'F2', windowsVirtualKeyCode: 113 });
              await czekaj(300);
            }
          }
          // 9. LPM (ogień) trzymany na ciele — ładowanie nie rusza; po puszczeniu i zejściu kursora cel bez zmian
          if (tarcza) {
            await json(`${HAK}.kamera(${JSON.stringify(pozaT)})`); await czekaj(400);
            await json(`${HAK}.naped.wybierz('${tarcza === 'mars' ? 'venus' : 'mars'}')`);
            const w0 = await json(`${HAK}.naped.wybrany()`);
            const rt = await json(`${IF}.rzutCiala('${tarcza}')`);
            await mL('mouseMoved', rt.x, rt.y, { button: 'none' });
            await mL('mousePressed', rt.x, rt.y, { buttons: 1, clickCount: 1 });
            await czekaj(1200);
            const stL = await json(`${IF}.stan()`);
            await mL('mouseReleased', rt.x, rt.y, { buttons: 0, clickCount: 1 });
            await mL('mouseMoved', Math.round(W * 0.05), Math.round(H * 0.5), { button: 'none' }); await czekaj(200);
            wyn.lpm = { kandydat: stL.ciala.kandydat, ladunek: stL.ciala.ladunek, wybrany: await json(`${HAK}.naped.wybrany()`), przed: w0 };
            if (stL.ciala.kandydat || stL.ciala.ladunek > 0.05) zle.push(`LPM na ciele ładuje: ${JSON.stringify(wyn.lpm)}`);
            if (wyn.lpm.wybrany !== w0) zle.push('ogień LPM obok planety zmienił cel podróży');
          }
        }
        raport.sceny.cialaNamiar = wyn;
        console.log(`ciała: ${JSON.stringify(wyn)}`);
        if (zle.length) { console.log(`NAMIERZANIE CIAŁ: ${zle.join('; ')}`); kod = 1; }
        await json(`${HAK}.reset()`); await czekaj(500);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom0} })`);
      } else if (sc === 'kokpitPomiar') {
        // czas klatki CPU z kokpitem i bez (te same 3 s stania przy kukłach, po kolei)
        await json(`${HAK}.reset()`); await czekaj(500);
        const mierz = async () => { const P = []; for (let i = 0; i < 12; i++) { await czekaj(250); const s = await json(`${HAK}.stats()`); const ii = await json(`${IF}.stan()`); P.push({ cpuMs: s.klatka.cpuMs, fps: s.klatka.fps, ...ii.pomiar }); } return P; };
        const sr = (P, k) => +(P.reduce((a, p) => a + (p[k] || 0), 0) / P.length).toFixed(3);
        const z = await mierz();
        await json(`${IF}.kokpit(false)`);
        const bez = await mierz();
        await json(`${IF}.kokpit(true)`);
        raport.sceny.kokpitPomiar = { z: { cpuMs: sr(z, 'cpuMs'), fps: sr(z, 'fps'), kokpitMs: sr(z, 'kokpitMs'), radarMs: sr(z, 'radarMs'), nakladkaMs: sr(z, 'nakladkaMs'), encjeMs: sr(z, 'encjeMs') },
          bez: { cpuMs: sr(bez, 'cpuMs'), fps: sr(bez, 'fps') } };
        console.log(`kokpit pomiar: ${JSON.stringify(raport.sceny.kokpitPomiar)}`);
      } else if (sc === 'perf') {
        // NAKŁADKA WYDAJNOŚCI (P): prawdziwe klawisze, sztuczny skok, pauza pod nowymi klawiszami, koszt nakładki
        const PF = `${HAK}.perf`, zle = [], wyn = {};
        await json(`${HAK}.reset()`); await czekaj(800);
        await json(`${PF}.pokaz(false)`); await json(`${PF}.wyczysc()`);
        await klawisz('KeyP'); await czekaj(1500);
        const s0 = await json(`${PF}.stan()`);
        if (!s0.widoczna) zle.push('P nie pokazało nakładki');
        wyn.start = { fps: s0.fps, medianaMs: s0.medianaMs, okresEkranuMs: s0.okresEkranuMs, skoki: s0.skokiWOknie };
        await czekaj(1500);
        await zrzut('80-perf-nakladka');
        const pr = await json(`${PF}.prostokat()`);
        if (pr) wycinek('80-perf-nakladka', '80b-perf-nakladka-wycinek', pr.x - 4, pr.y - 4, pr.w + 8, pr.h + 8);
        // sztuczny skok: ~50 ms synchronicznej pracy strony w module perf (przed krokiem)
        await json(`${PF}.wymusSkok(50)`); await czekaj(900);
        const s1 = await json(`${PF}.stan()`);
        // wymuszony skok — największy z ostatnich 2 s (po nim mogą przyjść zwykłe skoki maszyny)
        const sk = s1.skoki.filter((x) => x.sTemu < 2).sort((a, b) => b.dtMs - a.dtMs)[0];
        wyn.skok = sk ? { dtMs: sk.dtMs, przyczyna: sk.przyczyna, czesc: sk.czesc, cpuMs: sk.cpuMs, modul: sk.modul, kartaStan: sk.kartaStan, opis: sk.opis } : null;
        if (!sk || sk.dtMs < 45) zle.push(`skok 50 ms niezłapany: ${JSON.stringify(sk)}`);
        else if (sk.przyczyna !== 'CPU strony' || sk.czesc !== 'wejście i moduły przed krokiem' || sk.modul !== 'perf') zle.push(`skok źle przypisany: ${JSON.stringify(wyn.skok)}`);
        await czekaj(400);
        await zrzut('81-perf-skok');
        if (pr) { const pr2 = await json(`${PF}.prostokat()`); wycinek('81-perf-skok', '81b-perf-skok-wycinek', pr2.x - 4, pr2.y - 4, pr2.w + 8, pr2.h + 8); }
        // pauza: Pause i ` zatrzymują czas fizyki, drugie naciśnięcie wznawia; P nie pauzuje
        const czasF = async () => (await json(`${HAK}.stats()`)).fizyka.czas;
        const stoi = async () => { const a = await czasF(); await czekaj(400); return (await czasF()) === a; };
        for (const k of ['Pause', 'Backquote']) {
          await klawisz(k); await klatki(3);
          const p1 = await stoi();
          await klawisz(k); await klatki(3);
          const p2 = await stoi();
          wyn[`pauza${k}`] = { stoi: p1, poWznowieniu: p2 };
          if (!p1) zle.push(`${k} nie pauzuje`);
          if (p2) zle.push(`${k} nie wznawia`);
        }
        // koszt: CPU klatki w oknie z nakładką i bez — na przemian, po 4 rundy (headless szumi — liczy się też narzut wprost)
        const koszt = { z: [], bez: [] };
        for (let r = 0; r < 4; r++) {
          for (const wl of (r & 1) ? [false, true] : [true, false]) {
            await json(`${PF}.pokaz(${wl})`); await czekaj(5600);
            const s = await json(`${PF}.stan()`);
            (wl ? koszt.z : koszt.bez).push({ cpuSrMs: s.cpuSrMs, cpuMaksMs: s.cpuMaksMs, fpsSr: s.fpsSr, medianaMs: s.medianaMs, skoki: s.skokiWOknie });
          }
        }
        await json(`${PF}.pokaz(true)`); await czekaj(300);
        koszt.odswiezenie = await json(`${PF}.kosztOdswiezenia(30)`);
        koszt.narzut = await json(`${PF}.narzut()`);
        const sr = (L, k) => +(L.reduce((a, x) => a + x[k], 0) / L.length).toFixed(4);
        koszt.srednio = { z: { cpuSrMs: sr(koszt.z, 'cpuSrMs'), fpsSr: sr(koszt.z, 'fpsSr') }, bez: { cpuSrMs: sr(koszt.bez, 'cpuSrMs'), fpsSr: sr(koszt.bez, 'fpsSr') } };
        wyn.koszt = koszt;
        // P chowa nakładkę i NIE pauzuje (czas fizyki płynie)
        await klawisz('KeyP'); await klatki(3);
        const s2 = await json(`${PF}.stan()`);
        if (s2.widoczna) zle.push('drugie P nie schowało nakładki');
        if (await stoi()) zle.push('P zatrzymało czas (pauza?)');
        wyn.koniec = { widoczna: s2.widoczna, skokiOdStartu: s2.skokiOdStartu, progMs: s2.progMs };
        raport.sceny.perf = wyn;
        console.log(`perf: ${JSON.stringify({ start: wyn.start, skok: wyn.skok && { dtMs: wyn.skok.dtMs, przyczyna: wyn.skok.przyczyna, czesc: wyn.skok.czesc, modul: wyn.skok.modul }, pauza: [wyn.pauzaPause, wyn.pauzaBackquote], koszt: koszt.srednio, odswiezenie: koszt.odswiezenie, narzut: koszt.narzut })}`);
        if (zle.length) { console.log(`NAKŁADKA WYDAJNOŚCI: ${zle.join('; ')}`); kod = 1; }
      } else if (sc === 'niebo') {
        // NIEBO NIERUCHOME (jeden świat): kamera zablokowana z dala od ciał, gwiazdy w tych samych pikselach po locie
        // z dopalaczem i po teleporcie; w wolnej kamerze obrót o znany kąt przesuwa gwiazdy zgodnie z rzutem kamery
        await json(`${HAK}.reset()`); await czekaj(300);
        await ev(`document.body.classList.add('bez-hud')`);
        const kule = await json(`${HAK}.kule()`);
        const zoom0 = (H / 4800).toFixed(4);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom0} })`);
        const DX = -400000, DY = -250000;
        await json(`${HAK}.ustawGracza('earth', ${DX}, ${DY}, 0, ${Math.PI / 2})`);
        await json(`${HAK}.ustaw({ pauza: true, klawisze: [] })`); await czekaj(900);
        const ujecie = async (nazwa) => {
          await zrzut(nazwa);
          const cam = await json(`${HAK}.kameraKlatki()`), rg = await json(`${HAK}.rzutGracza()`), g = (await json(`${HAK}.stats()`)).gracz;
          const maski = maskiCial(cam, kule);
          if (rg) { const m = Math.max(90, 2.5 * rg.r); maski.push({ prost: true, x0: rg.cx - m, x1: rg.cx + m, y0: rg.cy - m, y1: rg.cy + m * 1.6 }); }
          const png = readPng(join(out, `${nazwa}.png`));
          return { cam, maski, g, png, gw: punktyGwiazd(png, maski) };
        };
        const A = await ujecie('11-niebo-a-przed-lotem');
        await json(`${HAK}.ustaw({ pauza: false, klawisze: ['KeyW', 'ShiftLeft'] })`);
        await sleep(4000);
        await json(`${HAK}.ustaw({ klawisze: [], pauza: true })`); await czekaj(400);
        const B = await ujecie('11-niebo-b-po-locie');
        await json(`${HAK}.ustawGracza('earth', ${DX - 1e6}, ${DY}, 0, ${Math.PI / 2})`); await czekaj(900);
        const C = await ujecie('11-niebo-c-po-teleporcie');
        const droga = (p, q) => Math.hypot(q.pozycja[0] - p.pozycja[0], q.pozycja[1] - p.pozycja[1], q.pozycja[2] - p.pozycja[2]);
        const osieKamery = (p, q) => Math.max(...[0, 1, 2].map((i) => Math.abs(p.przod[i] - q.przod[i])));
        const lot = { ...przesuniecieNieba(A.gw.punkty, B.gw.punkty), droga: Math.round(droga(A.g, B.g)), predkosc: B.g?.v ?? null, zmianaKierunkuKamery: osieKamery(A.cam, B.cam) };
        const teleport = { ...przesuniecieNieba(A.gw.punkty, C.gw.punkty), droga: Math.round(droga(A.g, C.g)), zmianaKierunkuKamery: osieKamery(A.cam, C.cam) };
        // wolna kamera: obrót o znany kąt (az +6°, potem kąt od pionu +7°) — gwiazdy tam, gdzie rzut kamery
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 20, kat: 55 })`); await czekaj(600);
        const D = await ujecie('11-niebo-d-wolna');
        await json(`${HAK}.kamera({ az: 26, kat: 55 })`); await czekaj(600);
        const E = await ujecie('11-niebo-e-wolna-az+6');
        await json(`${HAK}.kamera({ az: 26, kat: 62 })`); await czekaj(600);
        const F = await ujecie('11-niebo-f-wolna-kat+7');
        const obrot = [
          { obrot: 'az +6°', ...obrotKamery(D.gw.punkty, D.cam, E.gw.punkty, E.cam) },
          { obrot: 'kat +7°', ...obrotKamery(E.gw.punkty, E.cam, F.gw.punkty, F.cam) }
        ];
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom0} })`);
        await json(`${HAK}.ustaw({ pauza: false })`);
        await ev(`document.body.classList.remove('bez-hud')`);
        await json(`${HAK}.reset()`); await czekaj(300);
        raport.sceny.niebo = { query: args.query || '', lot, teleport, obrot, progi: { a: A.gw.prog, b: B.gw.prog, c: C.gw.prog } };
        console.log(`niebo: lot ${lot.droga} j. (v ${lot.predkosc}) → gwiazdy przesunięte o ${lot.px} px (${lot.glosy}/${lot.punktyA} par); teleport ${teleport.droga} j. → ${teleport.px} px (${teleport.glosy}/${teleport.punktyA}); obrót: ${obrot.map((o) => `${o.obrot} ruch ${o.ruchMediana} px, błąd mediana ${o.bladMediana} / p90 ${o.bladP90} px (${o.dopasowane}/${o.punkty})`).join('; ')}`);
        if (!/nieboRuch=1/.test(String(args.query || ''))) {
          const zle = lot.px > 0.5 || teleport.px > 0.5 || lot.udzial < 0.3 || teleport.udzial < 0.3 || obrot.some((o) => !(o.bladMediana <= 0.75) || o.udzial < 0.3);
          if (zle) { console.log('NIEBO: gwiazdy nie stoją albo obrót nie zgadza się z rzutem kamery'); kod = 1; }
        }
      } else if (sc === 'lot' || sc === 'pas' || sc === 'powrot') {
        // KROK 2 — LOT OD PLANETY DO PLANETY (TRAVEL TO): lot: Ziemia → Mars; pas: Mars → pas asteroid → Jowisz;
        // powrot: Jowisz → Ziemia (kukły na miejscu). Zrzuty: rozpęd / ładowanie, skok w kamerze 40° i wolnej, wyjście, przylot.
        const trasy = { lot: [['mars', 'mars']], pas: [['pas', 'pas'], ['jupiter', 'jowisz']], powrot: [['earth', 'ziemia'], ['start', 'start']] }[sc];
        const nr = { lot: '11', pas: '12', powrot: '13' }[sc];
        // lot zaczyna od startu gry (sceny wcześniej przestawiają gracza, np. „jeden świat” — nad biegun Ziemi)
        if (sc === 'lot') { await json(`${HAK}.reset()`); await czekaj(600); }
        raport.sceny[sc] = [];
        for (const [cel, nazwa] of trasy) {
          raport.sceny[sc].push(await podroz(cel, `${nr}-${nazwa}`));
          if (cel === 'pas') raport.sceny.pasWidoki = await widokiPasa(`${nr}b-pas`);
        }
        if (sc === 'powrot') {
          const st = await json(`${HAK}.stats()`);
          const kk = st.fizyka.kukly.map((k) => ({ model: k.model, pozycja: k.pozycja, dzialajacy: k.dzialajacy }));
          const gp = st.fizyka.gracz.pozycja;
          // kukły stoją przy starcie (początek fizyki): odległość od niego i od gracza po powrocie do celu „start”
          raport.sceny.powrotKukly = { kukly: kk, gracz: gp, odGracza: kk.map((k) => Math.round(Math.hypot(k.pozycja[0] - gp[0], k.pozycja[1] - gp[1]))) };
          await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.18, przes: [0, 0, 0] })`); await czekaj(800);
          await zrzut(`${nr}c-start-kukly-na-miejscu`);
          console.log(`powrót: kukły ${JSON.stringify(raport.sceny.powrotKukly.odGracza)} j. od gracza, pierwsza na ${JSON.stringify(kk[0].pozycja)}`);
          if (kk.some((k) => Math.hypot(k.pozycja[0], k.pozycja[1]) > 20000) || raport.sceny.powrotKukly.odGracza.some((d) => d > 20000)) { console.log('POWRÓT: kukły nie na miejscu'); kod = 1; }
          await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
        }
      } else if (sc === 'wenus') {
        // PODGLĄD SKALI UKŁADU (`--query orbity=N`): kadr jak zrzut użytkownika — okręt przy Wenus po stronie Ziemi, kamera
        // wolna nisko nad płaszczyzną, patrzy na Ziemię; tarcze Ziemi, Marsa i Słońca w stopniach i pikselach (od oka kamery)
        await json(`${HAK}.naped.przerwij()`);
        const kule = await json(`${HAK}.kule()`), K = (id) => kule.find((k) => k.id === id);
        const V = K('venus'), E = K('earth');
        const ex = E.x - V.x, ey = -(E.y - V.y), el = Math.hypot(ex, ey), ux = ex / el, uy = ey / el;
        const off = V.R + (V.atm || 0) + 15000;
        // okręt bokiem do kadru (dziobem w poprzek widoku): poświata dysz nie zasłania tarcz
        await json(`${HAK}.ustawGracza('venus', ${ux * off}, ${uy * off}, 0, ${Math.atan2(uy, ux) + Math.PI / 2})`);
        await czekaj(1500);
        const az = Math.atan2(-ux, uy) * 180 / Math.PI;
        await json(`${HAK}.kamera({ tryb: 'wolna', az: ${az.toFixed(3)}, kat: 86, zoom: ${(H / 4800).toFixed(4)}, przes: [0, 0, 0] })`);
        await czekaj(1200);
        await zrzut('15-wenus-ziemia-mars');
        const c = await json(`${HAK}.kameraKlatki()`), tg = Math.tan(c.fov * Math.PI / 360);
        const tarcze = {};
        for (const id of ['earth', 'mars', 'sun', 'venus']) {
          const k = K(id), X = k.x, Y = -k.y;
          const dx = X - c.position.x, dy = Y - c.position.y, dz = -c.position.z, d = Math.hypot(dx, dy, dz);
          const przed = dx * c.przod[0] + dy * c.przod[1] + dz * c.przod[2];
          const kat = 2 * Math.asin(Math.min(1, k.R / d)) * 180 / Math.PI;
          tarcze[id] = { odleglosc: Math.round(d), stopnie: +kat.toFixed(3), piksele: Math.round(H * Math.tan(kat * Math.PI / 360) / tg), przed: przed > 0,
            odOsiStopnie: +(Math.acos(Math.max(-1, Math.min(1, przed / d))) * 180 / Math.PI).toFixed(2) };
        }
        raport.sceny.wenus = { query: args.query || '', tarcze, zEarthDoMars: Math.round(Math.hypot(K('mars').x - E.x, K('mars').y - E.y)) };
        console.log(`wenus: ${JSON.stringify(tarcze)}`);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
      } else if (sc === 'napisy') {
        // UKŁAD NAPISÓW PRZY CELOWNIKU (zgłoszenie użytkownika 2026-12-14: podpis celownika broni i podpis celu rysowały się
        // jeden na drugim): bateria główna w ręku, Bellator namierzony, kursor PRAWDZIWĄ myszą (CDP — punkt celowania kroku 3
        // idzie za nią) na celu i obok celu, w kamerze zablokowanej i wolnej; cel przy krawędzi kadru; cel i Mars (wybrany cel
        // podróży) w jednej linii; cel poza zasięgiem grupy w ręku (zasięg z `walka.grupy()[].zasieg`, gdy hak go podaje). Skan X
        // przed kadrami przy celu — podpisy kontaktów też są w układzie. Liczba: prostokąty napisów nakładki z haka
        // `interfejs.napisy()` — parami bez części wspólnej (pola celownika / kokpitu / paneli między sobą się nie liczą).
        await json(`${HAK}.reset()`); await czekaj(800);
        await json(`${HAK}.walka.ustaw({ tryb: 'wieze', grupa: 2 })`);
        const mysz = (x, y) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(x), y: Math.round(y), button: 'none' });
        const zoom = +(0.14 * H / 900).toFixed(4);
        const kule = await json(`${HAK}.kule()`), Mk = kule.find((k) => k.id === 'mars');
        const azNa = (d) => Math.atan2(-d[0], d[1]) * 180 / Math.PI;
        const nakladanie = (n) => {
          const out = [];
          for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) {
            const a = n[i], b = n[j], w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
            if (/^[◎▭◇▸◆]/.test(a.txt) && /^[◎▭◇▸◆]/.test(b.txt)) continue;
            // kawałki pasa podpisu skanu („⟋”, później w liście): pas ułożony dokładnie (czworokąty) wobec wcześniejszych napisów
            if (b.txt.startsWith('⟋')) continue;
            if (w > 1 && h > 1) out.push(`${a.txt} × ${b.txt}`);
          }
          return out;
        };
        const wyn = { zoom, kadry: {} }, zle = [];
        const kadr = async (nazwa, dx, dy) => {
          await czekaj(300);
          const r = await json(`${IF}.rzut('bellator')`);
          // kursor najpierw daleko od celu (histereza wspólnego wiersza zaczyna kadr od czystego stanu)
          await mysz(Math.round(W * 0.1), Math.round(H * 0.15)); await czekaj(250);
          await mysz(r.x + dx, r.y + dy); await czekaj(700);
          await zrzut(`22-napisy-${nazwa}`);
          const st = await json(`${IF}.stan()`), n = await json(`${IF}.napisy ? ${IF}.napisy() : null`);
          const k = { rzutCelu: [Math.round(r.x), Math.round(r.y)], mysz: [Math.round(r.x + dx), Math.round(r.y + dy)], celownik: st.nakladka.celownik, celownikPx: st.nakladka.celownikPx, celPx: st.nakladka.celPx, napisy: n };
          if (n) { k.nakladania = nakladanie(n); if (k.nakladania.length) zle.push(`${nazwa}: ${k.nakladania.join('; ')}`); }
          wyn.kadry[nazwa] = k;
          return k;
        };
        await json(`${HAK}.naped.wybierz('mars')`);
        // 1–4: przy celu (gracz na południowy zachód od Bellatora, 400 j. niżej)
        await graczPrzy('bellator', -300, -1500, -400);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom} })`); await czekaj(900);
        await json(`${IF}.namierz('bellator')`);
        await json(`${IF}.skan()`); await czekaj(1500);
        await kadr('na-celu-zablokowana', 0, 0);
        await kadr('obok-celu-zablokowana', 46 * H / 900, 22 * H / 900);   // przesunięcie ze skalą kadru (cel rośnie z zoomem)
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 35, kat: 72, zoom: ${zoom}, przes: [0, 0, 0] })`); await czekaj(900);
        await kadr('na-celu-wolna', 0, 0);
        await kadr('obok-celu-wolna', -40 * H / 900, 30 * H / 900);
        // 5: cel przy prawej krawędzi kadru (kamera zablokowana)
        await graczPrzy('bellator', -(W / 2 - 90) / zoom, -600, 0);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom} })`); await czekaj(1200);
        await kadr('krawedz-zablokowana', 0, 0);
        // 6: cel i Mars w jednej linii (wolna kamera z gracza przez cel na Marsa, prawie poziomo)
        {
          const f = (await json(`${HAK}.stats()`)).fizyka, kb = f.kukly.find((x) => x.model === 'bellator').pozycja;
          const u = await json(`(() => { const u = __gra.wnetrze.u; return [u.X, u.Y]; })()`);
          const mx = Mk.x - u[0] - kb[0], my = -Mk.y - u[1] - kb[1], l = Math.hypot(mx, my) || 1, d = [mx / l, my / l];
          await json(`${HAK}.ustawGracza('-', ${kb[0] - d[0] * 1800}, ${kb[1] - d[1] * 1800}, ${kb[2]})`);
          await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azNa(d).toFixed(3)}, kat: 87, zoom: ${(0.3 * H / 900).toFixed(4)}, przes: [0, 0, 0] })`); await czekaj(1200);
          const k = await kadr('planeta-w-linii', 0, 0);
          k.mars = await json(`${IF}.rzutCiala('mars')`);
        }
        // 7: cel poza zasięgiem baterii (zasięg z haka walki; bez pola — kadr pominięty, w raporcie powód)
        {
          const gr = await json(`${HAK}.walka.grupy()`), bat = gr.find((q) => q.wRece);
          wyn.zasiegBaterii = bat && Number.isFinite(bat.zasieg) ? bat.zasieg : null;
          if (wyn.zasiegBaterii) {
            const odl = wyn.zasiegBaterii + 3500;
            await graczPrzy('bellator', 0, -odl, 0);
            await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(0.35 * H).toFixed(1)} / ${odl} })`); await czekaj(1500);
            const k = await kadr('poza-zasiegiem', 0, 0);
            const st = await json(`${IF}.stan()`);
            k.pozaZasiegiem = st.nakladka.pozaZasiegiem;
            if (!k.pozaZasiegiem) zle.push('poza-zasiegiem: celownik nie ostrzega');
          } else console.log('napisy: hak walki nie podaje zasięgu grupy — kadr „poza zasięgiem” pominięty');
        }
        await mysz(Math.round(W * 0.05), Math.round(H * 0.5));
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
        raport.sceny.napisy = wyn;
        console.log(`napisy: ${JSON.stringify(Object.fromEntries(Object.entries(wyn.kadry).map(([k, v]) => [k, { celownik: v.celownik, napisy: v.napisy ? v.napisy.map((q) => q.txt) : null, nakladania: v.nakladania }])))}`);
        if (zle.length) { console.log(`NAPISY NACHODZĄ: ${zle.join(' | ')}`); kod = 1; }
      } else if (sc === 'czytelnosc') {
        // CZYTELNOŚĆ INTERFEJSU na jasnym tle (prośba prowadzącego 2026-12-14, po nowym Słońcu z blaskiem): ten sam
        // interfejs (kokpit, dziennik, napis strefy, sloty broni, znaczniki planet, namiar ciała pod kursorem, cel podróży
        // poza kadrem, cel broni, wrogowie poza kadrem) na czterech tłach — czarne niebo (start), jasna strona Ziemi,
        // Słońce z Ziemi, Słońce z Merkurego. Nowe Słońce z mocnym blaskiem przez hak `__gra.slonce` (gałąź Słońca), gdy
        // jest; bez niego — Słońce, jakie gra ma. Zrzuty: `21-czytelnosc-<tło>.png` (rozmiar z --rozm).
        await json(`${HAK}.reset()`); await czekaj(800);
        const sl = await json(`!!(${HAK}.slonce && ${HAK}.slonce.ustaw)`);
        if (sl) await json(`${HAK}.slonce.ustaw({ wariant: 'nowe', blask: 'mocny' })`);
        const kule = await json(`${HAK}.kule()`), K = (id) => kule.find((k) => k.id === id), S = K('sun');
        const doSlonca = (k) => { const dx = S.x - k.x, dy = -(S.y - k.y), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
        const azNa = (d) => Math.atan2(-d[0], d[1]) * 180 / Math.PI;
        const oko = (zoom) => H / (2 * zoom * Math.tan(25 * Math.PI / 180));
        const czasLad = (await json(`${IF}.nastawy()`)).czasLadowania;
        await json(`${IF}.nastawy({ czasLadowania: 60 })`);   // kursor na ciele: pierścień ładowania i nazwa zostają na zrzucie
        const wpisy = async () => json(`(() => { const k = ${IF}.komunikat;
          k('Skan: 3 kontakty w promieniu 90 km', 'ok'); k('Podróż już trwa, Enter ją przerywa', 'warn'); k('Bellator dołączył do floty'); return true; })()`);
        // kursor na ciele w kadrze (pierwsze z listy; bez ciała — na środek kadru nad okrętem)
        const kursorNaCiele = async (pref) => {
          const rz = (await json(`${IF}.stan()`)).ciala.rzuty;
          const q = rz.find((r) => r.id === pref && r.wKadrze) || rz.find((r) => r.wKadrze && r.rp > 0 && r.x > 80 && r.x < W - 420 && r.y > 80 && r.y < H * 0.65);
          if (q) await json(`${IF}.mysz(${q.x}, ${q.y})`); else await json(`${IF}.mysz(${Math.round(W * 0.62)}, ${Math.round(H * 0.3)})`);
          return q ? q.id : null;
        };
        const Z = K('earth'), M = K('mercury'), dz = doSlonca(Z), dm = doSlonca(M);
        const ringZ = await json(`(async () => { const L = (await import('/src/3d/haloRing/haloRingLayout.js')).computeHaloRingLayout(window.planets.find((p) => p.id === 'earth')); return L.outerRadius; })()`);
        const odlZ = ringZ + (Z.atm || 0) + 4000 + 1.3 * oko(0.08), odlM = 1.6 * M.R + 4000 + 1.3 * oko(0.08);
        const kadry = [
          // [nazwa, ciało, dx, dy, kamera, ciało pod kursorem]
          ['czarne-niebo', null, 0, 0, { tryb: 'zablokowana', zoom: +(H / 4800).toFixed(4) }, null],
          ['ziemia-jasna', 'earth', dz[0] * odlZ, dz[1] * odlZ, { tryb: 'wolna', az: +azNa([-dz[0], -dz[1]]).toFixed(3), kat: 72, zoom: 0.08, przes: [0, 0, 0] }, 'earth'],
          ['slonce-z-ziemi', 'earth', dz[0] * odlZ, dz[1] * odlZ, { tryb: 'wolna', az: +azNa(dz).toFixed(3), kat: 89, zoom: 0.08, przes: [0, 0, 0] }, 'venus'],
          ['slonce-z-merkurego', 'mercury', dm[0] * odlM, dm[1] * odlM, { tryb: 'wolna', az: +azNa(dm).toFixed(3), kat: 89, zoom: 0.08, przes: [0, 0, 0] }, 'mercury']
        ];
        const wyn = { slonceNowe: sl, kadry: {} };
        for (const [nazwa, id, dx, dy, kam, pod] of kadry) {
          if (id) await json(`${HAK}.ustawGracza('${id}', ${dx}, ${dy}, 0, ${Math.PI / 2})`);
          else { await json(`${HAK}.reset()`); await czekaj(600); await json(`${IF}.namierz('bellator')`); await json(`${IF}.skan()`); }
          await json(`${HAK}.naped.wybierz('mars')`);
          await json(`${HAK}.kamera(${JSON.stringify(kam)})`);
          await czekaj(900);
          const cialo = await kursorNaCiele(pod);
          await wpisy();
          await czekaj(700);
          await zrzut(`21-czytelnosc-${nazwa}`);
          const st = await json(`${IF}.stan()`);
          wyn.kadry[nazwa] = { cialo, kandydat: st.ciala?.kandydat ?? null, wybrany: st.ciala?.wybrany ?? null, cel: st.namiar?.klucz ?? st.namiar?.cel ?? null };
        }
        await json(`${IF}.nastawy({ czasLadowania: ${czasLad} })`);
        await json(`${IF}.mysz(-1, -1)`);
        if (sl) await json(`${HAK}.slonce.ustaw({ wariant: 'nowe', blask: 'sredni' })`);
        raport.sceny.czytelnosc = wyn;
        console.log(`czytelnosc: ${JSON.stringify(wyn)}`);
      } else if (sc === 'przelaczniki') {
        // PRZEŁĄCZNIKI W GRZE (panel F2, `src/gra/przelaczniki/`): panel prawdziwym klawiszem, kliki prawdziwą myszą (CDP),
        // „Skala układu” ×5 → „Zastosuj” → przeładowanie, odległości celów × ~5, wybór przeżywa kolejne przeładowanie,
        // powrót do domyślnej (×10 — decyzja użytkownika 2026-12-14; przy `--query orbity=N` adres wygrywa z zapisem, więc
        // scena sprawdza wtedy tylko panel); klik w panel nie trafia do kanwy (strzał); przełącznik próbny `naZywo` działa
        // bez przeładowania. Po scenie zapisany wybór skali = domyślna (kolejne sceny bez zmian).
        const PZ = `${HAK}.przelaczniki`;
        const wyn = { etapy: [] };
        const mysz = async (x, y) => {
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
          await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
        };
        /** Środek przycisku panelu (selektor CSS) w px CSS. */
        // przewinięcie listy panelu do przycisku (panel ma przewijaną listę — przełączników jest więcej niż wejdzie)
        const srodek = (sel) => json(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; })()`);
        const klik = async (sel) => { const p = await srodek(sel); if (!p) throw new Error(`przełączniki: brak ${sel}`); await mysz(p.x, p.y); return p; };
        const odlMarsa = async () => (await json(`${HAK}.naped.cele()`)).find((c) => c.id === 'mars')?.odleglosc ?? null;
        const etap = async (nazwa) => {
          const s = await json(`${HAK}.stats()`);
          const e = { nazwa, orbity: await json(`${PZ}.wartosc('orbity')`), wybor: await json(`${PZ}.wybor('orbity')`), mars: await odlMarsa(),
            panel: await json(`${PZ}.stan()`), pipelineSync: s.pipelineSync, bledy: s.bledy.length };
          wyn.etapy.push(e);
          console.log(`przełączniki ${nazwa}: ×${e.orbity} (wybór ×${e.wybor}), Mars ${Math.round(e.mars)} j., panel ${e.panel.otwarty ? 'otwarty' : 'zamknięty'} ${e.panel.odchylenia}`);
          if (s.pipelineSync > 0 || s.bledy.length) { console.log(`PRZEŁĄCZNIKI ${nazwa}: pipeline'y sync ${s.pipelineSync}, błędy ${JSON.stringify(s.bledy.slice(0, 4))}`); kod = 1; }
          return e;
        };
        /** Klik „Zastosuj” → przeładowanie strony → gotowa gra. */
        const zastosujIPrzeladuj = async () => {
          await ev('window.__przedPrzeladowaniem = 1');
          await klik('#przelaczniki-panel button[data-akcja="zastosuj"]');
          const t0 = Date.now();
          for (;;) {
            let stara = true;
            try { stara = await ev('window.__przedPrzeladowaniem === 1', 5000); } catch { stara = true; }
            if (!stara) break;
            if (Date.now() - t0 > 30000) throw new Error('przełączniki: „Zastosuj” nie przeładował strony');
            await sleep(200);
          }
          await gotowosc(HAK);
          await czekaj(1200);
        };
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
        await czekaj(600);
        const e0 = await etap('start');
        const DOM = (await json(`${PZ}.lista()`)).find((p) => p.id === 'orbity')?.domyslna;
        if (DOM !== 10) { console.log(`PRZEŁĄCZNIKI: domyślna skala ×${DOM}, nie ×10`); kod = 1; }
        if (e0.orbity !== DOM) { console.log(`PRZEŁĄCZNIKI: start nie w domyślnej ×${DOM}`); kod = 1; }
        await zrzut('16-przelaczniki-zamkniety');
        // F2 prawdziwym klawiszem
        await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'F2', code: 'F2', windowsVirtualKeyCode: 113 });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'F2', code: 'F2', windowsVirtualKeyCode: 113 });
        await klatki(4);
        const st1 = await json(`${PZ}.stan()`);
        if (!st1.otwarty) { console.log('PRZEŁĄCZNIKI: F2 nie otworzył panelu'); kod = 1; }
        // klik w panel: licznik zdarzeń kanwy i ostatni strzał przed / po (kanwa nie może dostać kliku)
        await ev(`(() => { window.__klikiKanwy = 0; document.getElementById('gl').addEventListener('pointerdown', () => { window.__klikiKanwy++; }); return 1; })()`);
        const strzalPrzed = JSON.stringify((await json(`${HAK}.stats()`)).fizyka.ostatniStrzal);
        await klik('#przelaczniki-panel button[data-akcja="opcja"][data-wartosc="5"]');
        await klatki(6);
        const st2 = await json(`${PZ}.stan()`);
        wyn.klikKanwy = await json('window.__klikiKanwy');
        wyn.strzalPoKliku = JSON.stringify((await json(`${HAK}.stats()`)).fizyka.ostatniStrzal) !== strzalPrzed;
        if (wyn.klikKanwy !== 0 || wyn.strzalPoKliku) { console.log(`PRZEŁĄCZNIKI: klik w panel doszedł do gry (kanwa ${wyn.klikKanwy}, strzał ${wyn.strzalPoKliku})`); kod = 1; }
        if (st2.oczekujace.orbity !== 5) { console.log(`PRZEŁĄCZNIKI: wybór ×5 nie czeka na „Zastosuj” ${JSON.stringify(st2.oczekujace)}`); kod = 1; }
        if (await json(`${PZ}.wybor('orbity')`) !== DOM) { console.log('PRZEŁĄCZNIKI: klik opcji zapisał wybór przed „Zastosuj”'); kod = 1; }
        // drugi zaznaczony przełącznik `przeladuj` (próbny, narzędzie) — jedno „Zastosuj” zapisuje oba (prośba 2026-12-21)
        await json(`${PZ}.dodaj({ id: 'probaPrzeladuj', nazwa: 'Próba przeładowania (narzędzie)', opis: 'Przełącznik próbny sceny zrzutów — czeka na wspólne „Zastosuj”.', opcje: [{ wartosc: 'a', etykieta: 'A' }, { wartosc: 'b', etykieta: 'B' }], domyslna: 'a', tryb: 'przeladuj' })`);
        await klik('#przelaczniki-panel button[data-akcja="opcja"][data-id="probaPrzeladuj"][data-wartosc="b"]');
        await klatki(4);
        const st2b = await json(`${PZ}.stan()`);
        wyn.oczekujaceRazem = st2b.oczekujace;
        if (st2b.oczekujace.orbity !== 5 || st2b.oczekujace.probaPrzeladuj !== 'b') { console.log(`PRZEŁĄCZNIKI: dwa wybory nie czekają razem ${JSON.stringify(st2b.oczekujace)}`); kod = 1; }
        const przyciskiZastosuj = await json(`document.querySelectorAll('#przelaczniki-panel button[data-akcja="zastosuj"]').length`);
        if (przyciskiZastosuj !== 1) { console.log(`PRZEŁĄCZNIKI: przycisków „Zastosuj” ${przyciskiZastosuj}, ma być jeden wspólny`); kod = 1; }
        await zrzut('17-przelaczniki-wybor-x5');
        if (st2b.prostokat) {
          const a = st2b.prostokat, b = st2b.przycisk, x0 = Math.min(a.x0, b.x0), y0 = Math.min(a.y0, b.y0);
          wycinek('17-przelaczniki-wybor-x5', '17b-panel-wycinek', x0 - 6, y0 - 6, Math.max(a.x1, b.x1) - x0 + 12, Math.max(a.y1, b.y1) - y0 + 12);
        }
        await zastosujIPrzeladuj();
        const e5 = await etap('po ×5');
        if (e5.orbity !== 5) { console.log('PRZEŁĄCZNIKI: po „Zastosuj” skala nie ×5'); kod = 1; }
        // próbny przełącznik zapisany tym samym „Zastosuj” (po przeładowaniu go nie ma w rejestrze — czytamy zapis), potem sprzątamy
        const zapisPrzel = await json(`JSON.parse(localStorage.getItem('hullfall.gra.przelaczniki') || '{}')`);
        wyn.probaPoZastosuj = zapisPrzel.probaPrzeladuj ?? null;
        if (zapisPrzel.probaPrzeladuj !== 'b') { console.log(`PRZEŁĄCZNIKI: drugi wybór nie zapisany wspólnym „Zastosuj” ${JSON.stringify(zapisPrzel)}`); kod = 1; }
        await ev(`(() => { const k = 'hullfall.gra.przelaczniki', o = JSON.parse(localStorage.getItem(k) || '{}'); delete o.probaPrzeladuj; localStorage.setItem(k, JSON.stringify(o)); return 1; })()`);
        wyn.stosunekMarsa5 = +(e5.mars / e0.mars).toFixed(3);
        await zrzut('18-po-przeladowaniu-x5');
        // wybór przeżywa kolejne przeładowanie (F5 użytkownika)
        await ev('window.__przedPrzeladowaniem = 1');
        await cdp.send('Page.reload', {});
        await sleep(500);
        await gotowosc(HAK); await czekaj(1000);
        const e5b = await etap('drugie przeładowanie');
        if (e5b.orbity !== 5) { console.log('PRZEŁĄCZNIKI: wybór ×5 nie przeżył przeładowania'); kod = 1; }
        // przełącznik próbny `naZywo` (narzędzie): działa od razu, bez przeładowania
        await json(`${PZ}.dodaj({ id: 'probaNaZywo', nazwa: 'Próba (narzędzie)', opis: 'Przełącznik próbny sceny zrzutów — zmiana od razu.', opcje: [{ wartosc: 'a', etykieta: 'A' }, { wartosc: 'b', etykieta: 'B' }], domyslna: 'a', tryb: 'naZywo' })`);
        await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'F2', code: 'F2', windowsVirtualKeyCode: 113 });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'F2', code: 'F2', windowsVirtualKeyCode: 113 });
        await klatki(4);
        await ev('window.__bezPrzeladowania = 1');
        await klik('#przelaczniki-panel button[data-akcja="opcja"][data-id="probaNaZywo"][data-wartosc="b"]');
        await klatki(4);
        wyn.naZywo = { wartosc: await json(`${PZ}.wartosc('probaNaZywo')`), bezPrzeladowania: await json('window.__bezPrzeladowania === 1') };
        if (wyn.naZywo.wartosc !== 'b' || !wyn.naZywo.bezPrzeladowania) { console.log(`PRZEŁĄCZNIKI: naZywo ${JSON.stringify(wyn.naZywo)}`); kod = 1; }
        await zrzut('19-panel-x5-i-proba');
        await json(`${PZ}.ustaw('probaNaZywo', 'a')`);
        // powrót do domyślnej przez panel
        await klik(`#przelaczniki-panel button[data-akcja="opcja"][data-id="orbity"][data-wartosc="${DOM}"]`);
        await klatki(4);
        await zastosujIPrzeladuj();
        const e1 = await etap(`powrót ×${DOM}`);
        if (e1.orbity !== DOM || e1.wybor !== DOM) { console.log(`PRZEŁĄCZNIKI: powrót do ×${DOM} nie zadziałał`); kod = 1; }
        wyn.stosunekMarsaPowrot = +(e1.mars / e0.mars).toFixed(3);
        // Mars ×5 / ×DOM: odległość od startu przy Ziemi rośnie z AU (~5 / DOM, start leży przy Ziemi)
        if (Math.abs(wyn.stosunekMarsa5 * DOM / 5 - 1) > 0.15) { console.log(`PRZEŁĄCZNIKI: Mars ×5 / ×${DOM} = ${wyn.stosunekMarsa5}, oczekiwane ~${(5 / DOM).toFixed(2)}`); kod = 1; }
        raport.sceny.przelaczniki = wyn;
        console.log(`przełączniki: Mars ×5 / ×${DOM} = ${wyn.stosunekMarsa5}, po powrocie ${wyn.stosunekMarsaPowrot}`);
      } else if (sc === 'pasLinie') {
        // CZARNE PROSTE LINIE PASA (zgłoszenie 12-14): przy Marsie, przy Ziemi, w pasie i przy Jowiszu — kamera zablokowana,
        // wolna z tyłu (nisko, wzdłuż kursu) i z boku; każda poza z siatką dna objętości pasa (`AsteroidBelt:volumeFloor`)
        // i bez niej (warstwa 31 — żadna kamera) — różnica pikseli pokazuje, co rysuje ta siatka
        await json(`${HAK}.naped.przerwij()`);
        const kule = await json(`${HAK}.kule()`), K = (id) => kule.find((k) => k.id === id);
        const dno = (wl) => json(`(() => { let n = 0; __gra.wnetrze.Core3D.scene.traverse((o) => { if (o.name !== 'AsteroidBelt:volumeFloor') return; n++;
          if (o.userData.warstwaDna === undefined) o.userData.warstwaDna = o.layers.mask;
          o.layers.mask = ${wl ? 'o.userData.warstwaDna' : '1 << 31'}; }); return n; })()`);
        const szczyt = await json(`(() => { const f = __gra.wnetrze.sw?.beltWorld?.field, u = __gra.wnetrze.u; if (!f) return null;
          const q = (f.familyPeaks() || f._famPeaks || []).find((q) => f.densityAt(q.x, q.y) > 0); return q ? [q.x - u.X, -q.y - u.Y] : null; })()`);
        // przy Marsie po stronie pasa (od Słońca), kadr szeroki jak w ładowaniu skoku (zoom 0,025 — pas budzi się z kadru)
        const M = K('mars'), S0 = K('sun') || { x: 0, y: 0 }, mx = M.x - S0.x, my = -(M.y - S0.y), ml = Math.hypot(mx, my) || 1;
        const odM = M.R + (M.atm || 0) + 40000;
        let miejsca = [['mars', 'mars', mx / ml * odM, my / ml * odM, 0.025], ['ziemia', 'earth', -60000, 0, 0.12], ['jowisz', 'jupiter', -(K('jupiter').R + 12000), 0, 0.12]];
        if (szczyt) miejsca.splice(2, 0, ['pas', '-', szczyt[0], szczyt[1], 0.12]);
        if (args.pasMiejsca) miejsca = miejsca.filter((m) => String(args.pasMiejsca).split(',').includes(m[0]));
        const wyn = {};
        for (const [nazwa, id, dx, dy, zoom] of miejsca) {
          const pozy = [['zablokowana', { tryb: 'zablokowana', zoom }], ['tyl', { tryb: 'wolna', az: 0, kat: 82, zoom }], ['bok', { tryb: 'wolna', az: 90, kat: 84, zoom }]];
          await json(`${HAK}.ustawGracza('${id}', ${dx}, ${dy}, 0, ${Math.PI / 2})`);
          await czekaj(1500);
          wyn[nazwa] = {};
          for (const [poza, kam] of pozy) {
            await json(`${HAK}.kamera(${JSON.stringify(kam)})`); await czekaj(900);
            const nDna = await dno(true); await klatki(4);
            await zrzut(`17-pas-linie-${nazwa}-${poza}`);
            await dno(false); await klatki(4);
            await zrzut(`17-pas-linie-${nazwa}-${poza}-bez-dna`);
            await dno(true);
            const a = readPng(join(out, `17-pas-linie-${nazwa}-${poza}.png`)), b = readPng(join(out, `17-pas-linie-${nazwa}-${poza}-bez-dna.png`));
            let n = 0; for (let i = 0; i < a.data.length; i += 4) if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > 24) n++;
            const st = await json(`${HAK}.stats()`);
            if (args.pasSonda && nazwa === 'pas' && poza === 'tyl') {
              // sonda (`--pasSonda x0,y0,x1,y1` px kadru): chowa po kolei dzieci grupy pasa i liczy zmienione piksele w oknie
              const [x0, y0, x1, y1] = String(args.pasSonda).split(',').map(Number);
              const dzieci = await json(`(() => { const r = []; __gra.wnetrze.Core3D.scene.traverse((o) => { if (o.name === 'AsteroidBelt') o.children.forEach((c, i) => { const n = []; c.traverse((d) => { if (d.isMesh && n.length < 4) n.push(d.name || d.material?.name || '?'); }); r.push(i + ':' + (c.name || c.type) + ' [' + n.join(', ') + ']'); }); }); return r; })()`);
              const baza = readPng(join(out, `17-pas-linie-${nazwa}-${poza}.png`));
              const sonda = [];
              for (let i = 0; i < dzieci.length; i++) {
                const ukryj = (wl) => json(`(() => { __gra.wnetrze.Core3D.scene.traverse((o) => { if (o.name !== 'AsteroidBelt') return; o.children[${i}].traverse((d) => { if (d.userData.sondaMaska === undefined) d.userData.sondaMaska = d.layers.mask; d.layers.mask = ${wl} ? 1 << 31 : d.userData.sondaMaska; }); }); return true; })()`);
                await ukryj(true); await klatki(4);
                await zrzut(`17-sonda-${i}`);
                await ukryj(false);
                const c = readPng(join(out, `17-sonda-${i}.png`));
                let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = (y * W + x) * 4; if (Math.max(Math.abs(baza.data[k] - c.data[k]), Math.abs(baza.data[k + 1] - c.data[k + 1]), Math.abs(baza.data[k + 2] - c.data[k + 2])) > 24) n++; }
                sonda.push({ dziecko: dzieci[i], pikseleWOknie: n });
              }
              console.log(`pasSonda: ${JSON.stringify(sonda)}`);
              wyn.sonda = sonda;
            }
            wyn[nazwa][poza] = { siatekDna: nDna, widocznaDna: await json(`(() => { let v = null; __gra.wnetrze.Core3D.scene.traverse((o) => { if (o.name === 'AsteroidBelt:volumeFloor') v = o.visible; }); return v; })()`), pikseleRoznicy: n };
          }
          console.log(`pasLinie ${nazwa}: ${JSON.stringify(wyn[nazwa])}`);
        }
        raport.sceny.pasLinie = wyn;
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
      } else if (sc === 'cienOkretu') {
        // CZARNE PEŁZAJĄCE PLAMY NA OKRĘCIE przy skali układu ×10 (zgłoszenie 2026-12-14): okręt w pauzie przesuwany
        // o ułamki j. (`ustawGracza`), kamera wolna z rufy; odsetek pikseli prostokąta okrętu, które zmieniają się między
        // kolejnymi położeniami — z cieniem Słońca i bez (A/B w jednym przebiegu: `shadow.intensity` — uniform, bez
        // kompilacji). Miejsca: start (przy Ziemi) i Mars (miliony j. od początku fizyki). `--cienMiejsca start,mars`,
        // `--cienKroki N`, `--cienPrecyzja 0,1` (A/B odczytu cienia w jednym przebiegu — uniform `precyzja` węzła cienia Słońca),
        // `--cienZoom`, `--cienZostaw 1` (wszystkie klatki).
        await json(`${HAK}.naped.przerwij?.()`);
        const miejsca = String(args.cienMiejsca || 'start,mars').split(',');
        const kroki = Number(args.cienKroki) || 6;
        const kule = await json(`${HAK}.kule()`), M = kule.find((k) => k.id === 'mars');
        const wyn = { odbiorcy: await json(`(() => { const o = []; ${HAK}.wnetrze.Core3D.scene.traverse((m) => { if (m.isMesh && m.receiveShadow) o.push({ nazwa: m.name, material: m.material?.name || m.material?.type, widoczna: m.visible, warstwy: m.layers.mask }); }); return o; })()`) };
        console.log(`odbiorcy cienia Słońca: ${JSON.stringify(wyn.odbiorcy.map((o) => o.nazwa + ' / ' + o.material))}`);
        const precyzje = args.cienPrecyzja != null ? String(args.cienPrecyzja).split(',').map(Number) : [null];
        for (const miejsce of miejsca) {
          if (miejsce === 'start') { await json(`${HAK}.reset()`); await czekaj(800); }
          let baza;
          if (miejsce === 'start') { const p = (await json(`${HAK}.stats()`)).gracz.pozycja; baza = [p[0], p[1], p[2]]; }
          else {
            await json(`${HAK}.ustawGracza('mars', ${-(M.R + (M.atmosfera || 0) + 15000)}, 0, 0, ${Math.PI / 2})`); await czekaj(800);
            const p = (await json(`${HAK}.stats()`)).gracz.pozycja; baza = [p[0], p[1], p[2]];
          }
          await json(`${HAK}.ustaw({ pauza: true })`);
          await json(`${HAK}.kamera({ tryb: 'wolna', az: 0, kat: 58, zoom: ${Number(args.cienZoom) || 0.9}, przes: [0, 0, 0] })`);
          // rozbieg: pierwsze przestawienie po zmianie miejsca daje szum w pierwszym bloku pomiaru (obie ścieżki cienia)
          await json(`${HAK}.ustawGracza('-', ${baza[0]} - 1, ${baza[1]}, ${baza[2]}, ${Math.PI / 2})`); await klatki(20);
          const wM = {};
          for (const prec of precyzje) {
            if (prec != null) await json(`(() => { const n = ${HAK}.wnetrze.Core3D._sunShadowLight.shadow.shadowNode; if (n && n.precyzja) n.precyzja.value = ${prec}; return true; })()`);
            for (const sila of [1, 0]) {
              await json(`(() => { ${HAK}.wnetrze.Core3D._sunShadowLight.shadow.intensity = ${sila}; return true; })()`);
              let rozn = [], prost = null, poprz = null;
              for (let k = 0; k < kroki; k++) {
                await json(`${HAK}.ustawGracza('-', ${baza[0]} + ${k} * 0.37, ${baza[1]} + ${k} * 0.23, ${baza[2]}, ${Math.PI / 2})`);
                await klatki(10);
                const nz = `16-cien-${miejsce}${prec != null ? `-p${prec}` : ''}-${sila ? 'z-cieniem' : 'bez-cienia'}-${k}`;
                await zrzut(nz);
                if (!prost) prost = await json(`${HAK}.rzutGracza()`);
                const obraz = readPng(join(out, `${nz}.png`));
                if (poprz) rozn.push(roznicaPikseli(poprz, obraz, prost, 24).pikseleRoznicy);
                poprz = obraz;
                if (!args.cienZostaw && k > 1 && k < kroki - 1) rmSync(join(out, `${nz}.png`), { force: true });
              }
              const pk = roznicaPikseli(poprz, poprz, prost).pikseleProstokata;
              const klucz = `${prec != null ? `p${prec}-` : ''}${sila ? 'zCieniem' : 'bezCienia'}`;
              wM[klucz] = { pikseleZmienione: rozn, odsetekSredni: +(rozn.reduce((a, b) => a + b, 0) / Math.max(1, rozn.length) / pk * 100).toFixed(3), pikseleProstokata: pk };
              console.log(`cień okrętu ${miejsce} ${klucz}: ${JSON.stringify(wM[klucz])}`);
            }
          }
          await json(`(() => { ${HAK}.wnetrze.Core3D._sunShadowLight.shadow.intensity = 1; return true; })()`);
          wM.pozycja = (await json(`${HAK}.stats()`)).gracz.pozycja;
          wM.scena = await json(`(() => { const o = ${HAK}.wnetrze.okr3d.grupa || null; const c = ${HAK}.wnetrze.Core3D.cameraPersp.position; return { kamera: [c.x, c.y, c.z] }; })()`);
          wyn[miejsce] = wM;
          await json(`${HAK}.ustaw({ pauza: false })`);
        }
        raport.sceny.cienOkretu = wyn;
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: ${(H / 4800).toFixed(4)} })`);
      } else if (sc === 'chmury') {
        // ODBLASK CHMUR TUŻ NAD NIMI przy dużych liczbach (miejsce „do obserwacji” z docs/nowa-gra/CIEN-duze-liczby-2026-12-14.md:
        // kierunek do kamery w chmurach i powierzchni planety liczony z pozycji świata we float32 — przy ×10 krok 8 j.):
        // okręt w pauzie nad dzienną stroną Ziemi (`--chmuryWys 300,1200` j. nad R), kamera wolna z zewnątrz, nisko,
        // patrzy na planetę; okręt przestawiany o ułamki j. — odsetek pikseli CAŁEGO kadru, które się zmieniają (szum
        // odblasku skacze, zwykła paralaksa przy 0,4 j. jest pod progiem). Porównanie ×1 / ×10: `--query orbity=1`.
        await json(`${HAK}.naped.przerwij?.()`);
        const kule = await json(`${HAK}.kule()`), E = kule.find((k) => k.id === 'earth'), Sl = kule.find((k) => k.id === 'sun');
        const ddx = Sl.x - E.x, ddy = Sl.y - E.y, dd = Math.hypot(ddx, ddy), ux = ddx / dd, uy = -ddy / dd;   // scena: y = północ
        const az = Math.atan2(ux, -uy) * 180 / Math.PI;   // przód kamery (−sin az, cos az) = ku środkowi Ziemi
        const kroki = Number(args.cienKroki) || 6;
        const wyn = { R: E.R, atmosfera: E.atmosfera, az: +az.toFixed(2) };
        for (const h of String(args.chmuryWys || '300,1200').split(',').map(Number)) {
          const r = E.R + h;
          await json(`${HAK}.ustawGracza('earth', ${ux * r}, ${uy * r}, 0, ${Math.PI / 2})`); await czekaj(800);
          const p = (await json(`${HAK}.stats()`)).gracz.pozycja;
          await json(`${HAK}.ustaw({ pauza: true })`);
          await json(`${HAK}.kamera({ tryb: 'wolna', az: ${az.toFixed(3)}, kat: 80, zoom: ${Number(args.chmuryZoom) || 1.2}, przes: [0, 0, 0] })`);
          await json(`${HAK}.ustawGracza('-', ${p[0]} - 1, ${p[1]}, ${p[2]}, ${Math.PI / 2})`); await klatki(20);
          const rozn = [];
          let poprz = null;
          for (let k = 0; k < kroki; k++) {
            await json(`${HAK}.ustawGracza('-', ${p[0]} + ${k} * 0.37, ${p[1]} + ${k} * 0.23, ${p[2]}, ${Math.PI / 2})`);
            await klatki(10);
            const nz = `16-chmury-${h}-${k}`;
            await zrzut(nz);
            const obraz = readPng(join(out, `${nz}.png`));
            if (poprz) rozn.push(roznicaPikseli(poprz, obraz, { x0: 0, y0: 0, x1: W - 1, y1: H - 1 }, 24).pikseleRoznicy);
            poprz = obraz;
            if (k > 0 && k < kroki - 1) rmSync(join(out, `${nz}.png`), { force: true });
          }
          wyn[`h${h}`] = { odsetekSredni: +(rozn.reduce((a, b) => a + b, 0) / Math.max(1, rozn.length) / (W * H) * 100).toFixed(4), pikseleZmienione: rozn, pozycja: p };
          console.log(`chmury ${h} j. nad Ziemią: ${JSON.stringify(wyn[`h${h}`])}`);
          await json(`${HAK}.ustaw({ pauza: false })`);
        }
        raport.sceny.chmury = wyn;
        await json(`${HAK}.reset()`); await czekaj(600);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', przes: [0, 0, 0], zoom: ${(H / 4800).toFixed(4)} })`);
      } else if (sc === 'drganie') {
        // DRGANIE OBRAZU OKRĘTU DALEKO OD ZIEMI (dług FLOAT32): gracz przy Jowiszu w spoczynku — różnica pozycji płyt
        // obrazu (rama) między klatkami i różnica pikseli dwóch zrzutów w odstępie (kadr okrętu z bliska)
        await json(`${HAK}.naped.przerwij()`);
        const kule = await json(`${HAK}.kule()`), J = kule.find((k) => k.id === 'jupiter');
        const wyn = {};
        for (const [nazwa, id, dx, dy] of [['ziemia', 'earth', -60000, 0], ['jowisz', 'jupiter', -(J.R + 12000), 0]]) {
          await json(`${HAK}.ustawGracza('${id}', ${dx}, ${dy}, 0, ${Math.PI / 2})`);
          await czekaj(1500);
          await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 1.2 })`); await czekaj(800);
          const d = await json(`${HAK}.naped.drganie(90)`);
          await zrzut(`14-drganie-${nazwa}-a`);
          await klatki(30);
          await zrzut(`14-drganie-${nazwa}-b`);
          const a = readPng(join(out, `14-drganie-${nazwa}-a.png`)), b = readPng(join(out, `14-drganie-${nazwa}-b.png`));
          let n = 0; for (let i = 0; i < a.data.length; i += 4) if (Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])) > 24) n++;
          wyn[nazwa] = { ...d, pikseleRoznicy: n, odPoczatku: (await json(`${HAK}.stats()`)).gracz.pozycja };
          console.log(`drganie ${nazwa}: ${JSON.stringify(wyn[nazwa])}`);
        }
        raport.sceny.drganie = wyn;
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
      } else if (sc === 'pas3d') {
        const P = '20-pas3d';
        const wynik = { podroz: await podroz('pas', `${P}a`), tryby: {} };
        raport.sceny.pas3d = wynik;
        await json(`${HAK}.ustaw({ klawisze: [] })`); await czekaj(2500);
        wynik.pasAktywny = await czekajNaPasAktywny();
        const MOD = `(await import('/src/game/beltVolume.js'))`;
        const BELT = `(await import('/src/3d/asteroids/asteroidBelt.js')).getAsteroidBelt()`;
        const trybPoczatkowy = await json(`${MOD}.stanPasa.tryb`);
        const tryby = String(args.tryby || 'dywan,cienki,gruby').split(',');
        // kadr wzorcowy: kamera nisko, słońce z boku za kamerą (skały oświetlone z ukosa jak na obrazie wzorcowym)
        const s0 = await json(`${HAK}.stats()`);
        const kule = await json(`${HAK}.naped.kule()`);
        const slonce = kule.find((k) => k.id === 'sun');
        const gp = s0.gracz.pozycja;
        const azSlonca = slonce ? Math.atan2(-(slonce.x - gp[0]), slonce.y - gp[1]) * 180 / Math.PI : 0;
        const azJ = azSlonca + 180 - 55;
        wynik.kadrWzorca = { azSlonca: +azSlonca.toFixed(1), az: +azJ.toFixed(1), kule: kule.map((k) => k.id) };
        const ujecia = [
          ['1-kamera40', `{ tryb: 'zablokowana', zoom: 0.12, przes: [0, 0, 0] }`],
          ['2-wolna-ukos', `{ tryb: 'wolna', az: 30, kat: 70, zoom: 0.12, przes: [0, 0, 0] }`],
          ['3-wolna-z-boku', `{ tryb: 'wolna', az: 120, kat: 89, zoom: 0.05, przes: [0, 0, 0] }`],
          ['4-wzorzec', `{ tryb: 'wolna', az: ${azJ.toFixed(2)}, kat: 84, zoom: 0.3, przes: [0, 0, 0] }`]
        ];
        const mediana = async (n = 8) => {
          const g = [], c = [];
          for (let i = 0; i < n; i++) { await czekaj(200); const s = await json(`${HAK}.stats()`); g.push(s.klatka.gpuMs); c.push(s.klatka.cpuMs); }
          g.sort((a, b) => a - b); c.sort((a, b) => a - b);
          return { gpuMs: g[n >> 1], cpuMs: c[n >> 1] };
        };
        const statPasa = () => json(`(async () => { const b = ${BELT}; const s = b?.stats; return s ? { aktywny: s.active, skaly: s.rocks.slice(), mineraly: s.minerals, cpuMs: +s.cpuMs.toFixed(3), wczytywane: s.pending } : null; })()`);
        await json(`${HAK}.ustaw({ pauza: true })`);
        for (const tryb of tryby) {
          await ustawPas(tryb);
          const t = { ujecia: {} };
          for (const [nazwa, kam] of ujecia) {
            await json(`${HAK}.kamera(${kam})`); await czekaj(1500);
            await zrzut(`${P}b-${tryb}-${nazwa}`);
            t.ujecia[nazwa] = { ...(await mediana()), pas: await statPasa() };
          }
          wynik.tryby[tryb] = t;
          console.log(`pas3d ${tryb}: ${Object.entries(t.ujecia).map(([k, v]) => `${k} GPU ${v.gpuMs} ms, skały ${v.pas?.skaly?.join('/')}`).join('; ')}`);
        }
        // POMIAR A/B PRZEPLATANY (maszyna bywa zajęta innymi sesjami): na tej samej stronie i w tym samym kadrze tryby
        // na zmianę, 4 rundy × 5 próbek po 8 klatek na tryb — mediana i kwartyle GPU klatki oraz CPU kroku pasa
        const czekajNaPas = async () => { const t0 = Date.now(); while (Date.now() - t0 < 8000) { await klatki(4); const p = await statPasa(); if (p && p.wczytywane === 0) return; } };
        const kw = (a) => { const b = a.slice().sort((x, y) => x - y); const q = (f) => b[Math.min(b.length - 1, Math.floor(f * (b.length - 1) + 0.5))]; return { mediana: +q(0.5).toFixed(3), p25: +q(0.25).toFixed(3), p75: +q(0.75).toFixed(3), n: b.length }; };
        wynik.ab = {};
        for (const [nazwa, kam] of ujecia.slice(0, 2)) {
          await json(`${HAK}.kamera(${kam})`);
          const pr = {};
          for (const t of tryby) pr[t] = { gpu: [], cpuPasa: [] };
          for (let runda = 0; runda < 4; runda++) {
            for (const tryb of tryby) {
              await ustawPas(tryb);
              await czekajNaPas(); await czekaj(300);
              for (let i = 0; i < 5; i++) {
                await klatki(8);
                pr[tryb].gpu.push((await json(`${HAK}.stats()`)).klatka.gpuMs);
                pr[tryb].cpuPasa.push((await statPasa())?.cpuMs ?? 0);
              }
            }
          }
          wynik.ab[nazwa] = Object.fromEntries(tryby.map((t) => [t, { gpuMs: kw(pr[t].gpu), cpuPasaMs: kw(pr[t].cpuPasa) }]));
          console.log(`pas3d A/B ${nazwa}: ${tryby.map((t) => `${t} GPU ${wynik.ab[nazwa][t].gpuMs.mediana} [${wynik.ab[nazwa][t].gpuMs.p25}–${wynik.ab[nazwa][t].gpuMs.p75}] ms, CPU pasa ${wynik.ab[nazwa][t].cpuPasaMs.mediana} ms`).join('; ')}`);
        }
        await json(`${HAK}.ustaw({ pauza: false })`);
        // zestawienia obok siebie (⅓ rozmiaru, kolejność trybów z --tryby)
        for (const [nazwa] of ujecia) {
          const obrazy = tryby.map((t) => readPng(join(out, `${P}b-${t}-${nazwa}.png`)));
          const k = 3, w = Math.floor(obrazy[0].width / k), h = Math.floor(obrazy[0].height / k), Wc = w * obrazy.length + 8 * (obrazy.length - 1);
          const d = new Uint8Array(Wc * h * 4);
          obrazy.forEach((a, n) => {
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
              let r = 0, g = 0, b = 0;
              for (let yy = 0; yy < k; yy++) for (let xx = 0; xx < k; xx++) { const i = ((y * k + yy) * a.width + x * k + xx) * 4; r += a.data[i]; g += a.data[i + 1]; b += a.data[i + 2]; }
              const o = (y * Wc + n * (w + 8) + x) * 4; d[o] = r / (k * k); d[o + 1] = g / (k * k); d[o + 2] = b / (k * k); d[o + 3] = 255;
            }
          });
          const f = join(out, `${P}c-${nazwa}-obok.png`); writePng(f, { width: Wc, height: h, data: d }); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/'));
          console.log(`  zestawienie ${P}c-${nazwa}-obok.png (${tryby.join(' | ')})`);
        }
        // przelot z dopalaczem przez pole w każdym trybie pola (i w dywanie dla porównania)
        wynik.przelot = {};
        for (const tryb of tryby) {
          await ustawPas(tryb);
          await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: 0.12, przes: [0, 0, 0] })`);
          await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'ShiftLeft'] })`); await czekaj(3000);
          const pr = await mediana(6);
          await zrzut(`${P}d-${tryb}-przelot-kamera40`);
          await json(`${HAK}.kamera({ tryb: 'wolna', az: 90, kat: 80, zoom: 0.1 })`); await czekaj(1000);
          await zrzut(`${P}d-${tryb}-przelot-z-boku`);
          await json(`${HAK}.ustaw({ klawisze: ['KeyS'] })`); await czekaj(3500);
          await json(`${HAK}.ustaw({ klawisze: [] })`);
          wynik.przelot[tryb] = { ...pr, pas: await statPasa() };
        }
        await ustawPas(trybPoczatkowy);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
        wynik.pipelineSync = (await json(`${HAK}.stats()`)).pipelineSync;
        console.log(`pas3d przelot: ${JSON.stringify(wynik.przelot)}; pipeline'y sync ${wynik.pipelineSync}`);
      } else if (sc === 'pasOlbrzym') {
        // PAS 3D PRZY OLBRZYMIE (Labirynt — pierwszy olbrzym pasa): wyłączenie wokół olbrzyma w polu 3D to bryła (bez
        // „komina” skał nad i pod nim), tło poza warstwą lotu; gracz 14 tys. j. na południe od środka olbrzyma, kamera
        // z boku (89°) i 40° w każdym trybie (`--tryby`), pauza.
        const P = '21-pasOlbrzym';
        const MOD = `(await import('/src/game/beltVolume.js'))`;
        const BELT = `(await import('/src/3d/asteroids/asteroidBelt.js')).getAsteroidBelt()`;
        const tryby = String(args.tryby || 'dywan,cienki,gruby').split(',');
        const trybPoczatkowy = await json(`${MOD}.stanPasa.tryb`);
        // olbrzym w świecie gry → fizyka (u z pozy gracza: gra x = u.X + fx, y = −(u.Y + fy))
        const o = await json(`(async () => { const b = ${BELT}; const ws = b.world.giants.entries; const e = ws.find((q) => q.plan.id === '${args.olbrzym || ''}' || q.plan.label === '${args.olbrzym || ''}') || ws[0]; return { x: e.x, y: e.y, hx: e.halfX, hy: e.halfY, hz: e.plan.half[2], label: e.plan.label || e.plan.id }; })()`);
        const sg = await json(`${HAK}.stats()`);
        const gp = sg.gracz.pozycja;
        const statek = await json(`({ x: window.ship.x, y: window.ship.y })`);
        const uX = statek.x - gp[0], uY = -statek.y - gp[1];
        const fx = o.x - uX, fy = -o.y - uY;
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        await json(`${HAK}.ustawGracza('-', ${fx}, ${fy - (o.hy + 14000)}, 0, ${Math.PI / 2})`);
        await czekaj(4000);
        const pasAktywny = await czekajNaPasAktywny();
        await json(`${HAK}.ustaw({ pauza: true })`);
        const wynik = { olbrzym: o, tryby: {}, pasAktywny };
        raport.sceny.pasOlbrzym = wynik;
        for (const tryb of tryby) {
          await ustawPas(tryb);
          for (const [nazwa, kam] of [['z-boku', `{ tryb: 'wolna', az: 90, kat: 89, zoom: 0.03, przes: [0, ${o.hy + 14000}, 0] }`], ['kamera40', `{ tryb: 'zablokowana', zoom: 0.04, przes: [0, 0, 0] }`], ['plasko-dlugi-bok', `{ tryb: 'wolna', az: 0, kat: 87.5, zoom: 0.025, przes: [0, ${o.hy + 14000}, ${o.hz * 0.8}] }`]]) {
            await json(`${HAK}.kamera(${kam})`); await czekaj(2500);
            await zrzut(`${P}-${tryb}-${nazwa}`);
          }
          const g = await json(`(async () => { const s = (${BELT}).stats; return { olbrzymyGotowe: s.giantsReady, skaly: s.rocks.slice() }; })()`);
          // koszt GPU olbrzyma z boku: marsz 3D (jeden świat) i dawny marsz pionowy na zmianę (A/B `GIANT_3D.wlaczony`)
          await json(`${HAK}.kamera({ tryb: 'wolna', az: 90, kat: 89, zoom: 0.03, przes: [0, ${o.hy + 14000}, 0] })`); await czekaj(800);
          const gpuAB = { marsz3D: [], dawny: [] };
          for (let runda = 0; runda < 3; runda++) for (const [k, wl] of [['marsz3D', true], ['dawny', false]]) {
            await json(`(async () => { (await import('/src/3d/asteroids/giants.js')).GIANT_3D.wlaczony = ${wl}; return true; })()`); await czekaj(500);
            for (let i = 0; i < 4; i++) { await klatki(8); gpuAB[k].push((await json(`${HAK}.stats()`)).klatka.gpuMs); }
          }
          await json(`(async () => { (await import('/src/3d/asteroids/giants.js')).GIANT_3D.wlaczony = true; return true; })()`);
          const med = (a) => { const b = a.slice().sort((x, y) => x - y); return +b[b.length >> 1].toFixed(3); };
          g.gpuOlbrzymZBoku = { marsz3D: med(gpuAB.marsz3D), dawny: med(gpuAB.dawny) };
          wynik.tryby[tryb] = g;
          console.log(`pasOlbrzym ${tryb}: ${JSON.stringify(g)}`);
        }
        await json(`${HAK}.ustaw({ pauza: false })`);
        await ustawPas(trybPoczatkowy);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
        wynik.pipelineSync = (await json(`${HAK}.stats()`)).pipelineSync;
      } else if (sc === 'pyl') {
        const PYL = `${HAK}.pyl`;
        const Z0 = +(H / 4800).toFixed(4);
        const wyn = { pary: {}, ruch: {}, gestosci: {} };
        const poza = (a, b, wyklucz, prog = 12) => {
          let n = 0, max = 0;
          for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
            if (wyklucz && x >= wyklucz.x0 && x <= wyklucz.x1 && y >= wyklucz.y0 && y <= wyklucz.y1) continue;
            const i = (y * a.width + x) * 4;
            const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]));
            if (d > prog) n++;
            if (d > max) max = d;
          }
          return { piksele: n, najwiekszaRoznica: max };
        };
        const sklej = (nazwa, A, B) => {
          const a = readPng(join(out, `${A}.png`)), b = readPng(join(out, `${B}.png`)), odstep = 6;
          const w = a.width + odstep + b.width, d = new Uint8Array(w * a.height * 4).fill(255);
          for (let y = 0; y < a.height; y++) {
            d.set(a.data.subarray(y * a.width * 4, (y + 1) * a.width * 4), y * w * 4);
            d.set(b.data.subarray(y * b.width * 4, (y + 1) * b.width * 4), (y * w + a.width + odstep) * 4);
          }
          const f = join(out, `${nazwa}.png`); writePng(f, { width: w, height: a.height, data: d }); raport.zrzuty.push(relative(repo, f).replace(/\\/g, '/'));
        };
        const prostokatGracza = async (zapas = 1.8) => {
          const r = await json(`${HAK}.rzutGracza()`);
          return r ? { x0: r.cx - r.r * zapas, y0: r.cy - r.r * zapas, x1: r.cx + r.r * zapas, y1: r.cy + r.r * zapas } : null;
        };
        const ustawPyl = (o) => json(`${PYL}.ustaw(${JSON.stringify({ ...o, odRazu: true })})`);
        /** Ta sama klatka (pauza) z pyłem i bez: zrzuty, piksele pyłu, drobiny w kadrze; + szum (dwa zrzuty bez pyłu). */
        const para = async (nazwa) => {
          await json(`${HAK}.ustaw({ pauza: true })`); await czekaj(500);
          await ustawPyl({ wlaczony: true }); await klatki(4);
          const stan = await json(`${PYL}.stan()`), wKadrze = await json(`${PYL}.wKadrze()`), gr = (await json(`${HAK}.stats()`)).gracz;
          await zrzut(`20-pyl-${nazwa}-z`);
          await ustawPyl({ wlaczony: false }); await klatki(4);
          await zrzut(`20-pyl-${nazwa}-bez`);
          await klatki(4);
          await zrzut(`20-pyl-${nazwa}-bez2`);
          const A = readPng(join(out, `20-pyl-${nazwa}-z.png`)), B = readPng(join(out, `20-pyl-${nazwa}-bez.png`)), B2 = readPng(join(out, `20-pyl-${nazwa}-bez2.png`));
          const pyl = poza(A, B, null), szum = poza(B, B2, null);
          sklej(`20-pyl-${nazwa}-para`, `20-pyl-${nazwa}-z`, `20-pyl-${nazwa}-bez`);
          rmSync(join(out, `20-pyl-${nazwa}-bez2.png`), { force: true });
          raport.zrzuty = raport.zrzuty.filter((z) => !z.endsWith(`20-pyl-${nazwa}-bez2.png`));
          wyn.pary[nazwa] = { v: gr?.v, z: gr?.z, widocznosc: stan.widocznosc, odniesienie: Math.round(stan.odniesienie), wKadrze, pikselePylu: pyl.piksele, najjasniejszaRoznica: pyl.najwiekszaRoznica, szumBezPylu: szum.piksele };
          console.log(`pył ${nazwa}: v ${Math.round(gr?.v || 0)} j/s, drobin w kadrze ${wKadrze.liczba}, smuga śr. ${wKadrze.smugaSrednia.toFixed(1)} px (max ${wKadrze.smugaMax.toFixed(0)}), pikseli pyłu ${pyl.piksele} (szum bez pyłu ${szum.piksele}), najw. różnica ${pyl.najwiekszaRoznica}/255`);
          await ustawPyl({ wlaczony: true });
          await json(`${HAK}.ustaw({ pauza: false })`);
        };
        /**
         * Dwie klatki lotu w odstępie `ms` czasu gry: ile pikseli poza okrętem się zmieniło — z pyłem i bez. Zrzuty w pauzie
         * (pauza → zrzut → `ms` lotu → pauza → zrzut), więc odstęp nie zależy od czasu zapisu zrzutu (5120 × 1440: sekundy).
         */
        const ruch = async (nazwa, ms = 120) => {
          const w = {};
          for (const [k, wl] of [['zPylem', true], ['bezPylu', false]]) {
            await ustawPyl({ wlaczony: wl }); await klatki(6);
            await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3);
            await zrzut(`21-ruch-${nazwa}-${k}-a`);
            const r = await prostokatGracza();
            const p0 = (await json(`${HAK}.stats()`)).gracz.pozycja;
            await json(`${HAK}.ustaw({ pauza: false })`);
            await czekaj(ms);
            await json(`${HAK}.ustaw({ pauza: true })`); await klatki(3);
            const p1 = (await json(`${HAK}.stats()`)).gracz.pozycja;
            await zrzut(`21-ruch-${nazwa}-${k}-b`);
            await json(`${HAK}.ustaw({ pauza: false })`);
            w[`${k}Droga`] = Math.round(Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]));
            w.wykluczonyProstokat = r ? [Math.round(r.x1 - r.x0), Math.round(r.y1 - r.y0)] : null;
            const fa = readPng(join(out, `21-ruch-${nazwa}-${k}-a.png`)), fb = readPng(join(out, `21-ruch-${nazwa}-${k}-b.png`));
            w[k] = poza(fa, fb, r).piksele; w[`${k}Prog40`] = poza(fa, fb, r, 40).piksele;
            if (!args.pylZostaw) for (const q of ['a', 'b']) { rmSync(join(out, `21-ruch-${nazwa}-${k}-${q}.png`), { force: true }); raport.zrzuty = raport.zrzuty.filter((z) => !z.endsWith(`21-ruch-${nazwa}-${k}-${q}.png`)); }
          }
          await ustawPyl({ wlaczony: true });
          wyn.ruch[nazwa] = { ...w, v: (await json(`${HAK}.stats()`)).gracz?.v };
          console.log(`ruch ${nazwa}: pikseli zmienionych między klatkami (poza okrętem ${w.wykluczonyProstokat}) z pyłem ${w.zPylem}, bez pyłu ${w.bezPylu} (próg 40/255: ${w.zPylemProg40} / ${w.bezPyluProg40}); droga okrętu między zrzutami ${w.zPylemDroga} j.`);
        };
        const czekajNa = async (warunek, limitS = 40) => { const t0 = Date.now(); for (;;) { await klatki(4); if (await json(warunek)) return true; if (Date.now() - t0 > limitS * 1000) return false; } };
        /** Czeka, aż prędkość okrętu przestanie rosnąć (limit trybu lotu). */
        const stalaPredkosc = async (limitS = 30) => { const t0 = Date.now(); let p = -1; for (;;) { await czekaj(700); const v = (await json(`${HAK}.stats()`)).gracz.v; if (Math.abs(v - p) < 0.004 * Math.max(50, v) || Date.now() - t0 > limitS * 1000) return v; p = v; } };
        const zablokowana = (zoom = Z0) => json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${zoom}, przes: [0, 0, 0] })`);

        // z dala od ciał i pasa: 150 tys. j. od Ziemi w stronę Słońca (przy pasie i skałach bliskich Ziemi tło ma własny gaz
        // i skały — tam ruch już widać), kurs na północ (w górę kadru); HUD i panele DOM schowane na czas sceny (liczby
        // i wskaźniki zmieniają się co klatkę — zakłócałyby różnice pikseli)
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`(() => { const s = document.createElement('style'); s.id = 'pyl-bez-dom'; s.textContent = 'body > *:not(#gl) { visibility: hidden !important; }'; document.head.appendChild(s); return true; })()`);
        { const K = await json(`${HAK}.kule()`), zi = K.find((k) => k.id === 'earth'), sl = K.find((k) => k.id === 'sun') || { x: zi.x + 1, y: zi.y };
          const dx = sl.x - zi.x, dy = sl.y - zi.y, l = Math.hypot(dx, dy) || 1;
          wyn.miejsce = { odZiemi: 150000, kierunek: 'ku Słońcu', dx: +(dx / l * 150000).toFixed(1), dy: +(-dy / l * 150000).toFixed(1) };
          await json(`${HAK}.ustawGracza('earth', ${wyn.miejsce.dx}, ${wyn.miejsce.dy}, 0, ${Math.PI / 2})`); }
        await zablokowana(); await czekaj(2500);
        wyn.stanStartu = await json(`${PYL}.stan()`);
        // `--pylTylko koszt`: sam pomiar kosztu (lot z dopalaczem, 40 próbek na przemian) — dokładniejszy w 5120 × 1440
        const tylkoKoszt = args.pylTylko === 'koszt';
        if (!tylkoKoszt) {
        // 1. SPOCZYNEK
        await para('1-spoczynek-zablokowana');
        // obrót wolnej kamery przy stojącym okręcie: drobiny jadą w kadrze (paralaksa), smug nie ma
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 200, kat: 60, zoom: ${Z0}, przes: [0, 0, 0] })`); await czekaj(300);
        { let maxSmuga = 0;
          for (let i = 0; i < 12; i++) { await json(`${HAK}.kamera({ az: ${200 + (i + 1) * 9}, kat: ${60 + (i % 2) * 8}, odRazu: false })`); await klatki(3); maxSmuga = Math.max(maxSmuga, (await json(`${PYL}.wKadrze()`)).smugaMax); }
          wyn.obrotKamery = { smugaMaxPx: maxSmuga, stan: await json(`${PYL}.stan()`) };
          console.log(`obrót wolnej kamery przy stojącym okręcie: najdłuższa smuga ${maxSmuga} px`);
          if (maxSmuga > 0.01) { console.log('PYŁ: obrót kamery robi smugi'); kod = 1; } }
        await czekaj(1200);
        await ruch('spoczynek', 120);
        await para('1b-spoczynek-wolna');
        // 2. LOT BOJOWY (W — limit 643 j/s)
        await zablokowana();
        // kilkadziesiąt j/s: krótki ciąg i puszczony ster
        await json(`${HAK}.ustaw({ klawisze: ['KeyW'] })`);
        await czekajNa(`${HAK}.stats().gracz.v > 45`, 10);
        await json(`${HAK}.ustaw({ klawisze: [] })`); await czekaj(1200);
        await ruch('wolny-lot');
        await para('2a-wolny-lot');
        await json(`${HAK}.ustaw({ klawisze: ['KeyW'] })`);
        await stalaPredkosc();
        await ruch('bojowy');
        await para('2-bojowy-zablokowana');
        await zablokowana(0.6); await czekaj(500); await para('2b-bojowy-zoom-blisko');
        await zablokowana(0.05); await czekaj(500); await para('2c-bojowy-zoom-daleko');
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 235, kat: 72, zoom: ${Z0}, przes: [0, 0, 0] })`); await czekaj(900);
        await ruch('bojowy-wolna');
        await para('2d-bojowy-wolna-z-boku');
        // nad i pod płaszczyzną (R / F)
        await zablokowana();
        await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'KeyR'] })`); await czekajNa(`${HAK}.stats().gracz.z > 600`, 30);
        await para('2e-bojowy-nad-plaszczyzna');
        await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'KeyF'] })`); await czekajNa(`${HAK}.stats().gracz.z < -600`, 40);
        await para('2f-bojowy-pod-plaszczyzna');
        }
        // 3. DOPALACZ (Shift)
        await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'ShiftLeft'] })`);
        await stalaPredkosc();
        if (!tylkoKoszt) {
        await ruch('dopalacz');
        await para('3-dopalacz-zablokowana');
        for (const g of ['rzadki', 'sredni', 'gesty']) {
          await ustawPyl({ gestosc: g }); await klatki(4);
          await json(`${HAK}.ustaw({ pauza: true })`); await czekaj(300); await klatki(3);
          wyn.gestosci[g] = await json(`${PYL}.wKadrze()`);
          await zrzut(`22-pyl-dopalacz-gestosc-${g}`);
          await json(`${HAK}.ustaw({ pauza: false })`);
        }
        await ustawPyl({ gestosc: 'sredni' });
        console.log(`gęstości (drobin w kadrze): ${JSON.stringify(Object.fromEntries(Object.entries(wyn.gestosci).map(([k, v]) => [k, v.liczba])))}`);
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 235, kat: 72, zoom: ${Z0}, przes: [0, 0, 0] })`); await czekaj(900);
        await para('3b-dopalacz-wolna-z-boku');
        await zablokowana(0.6); await czekaj(400); await para('3c-dopalacz-zoom-blisko');
        }
        // koszt: czas GPU klatki i CPU kroku z pyłem i bez (na przemian, lot z dopalaczem)
        await zablokowana(); await czekaj(400);
        // sam pomiar kosztu: zaraz po starcie strona jeszcze dopieka swoje pamięci (klatki GPU po 30 ms w 5120 × 1440) —
        // czekaj na zwykłą klatkę (GPU < 8 ms albo 90 s)
        if (tylkoKoszt) { const t0 = Date.now(); for (;;) { await czekaj(2000); const g = (await json(`${HAK}.stats()`)).klatka.gpuMs; if ((g > 0 && g < 8) || Date.now() - t0 > 90000) { wyn.kosztCzekanieS = +((Date.now() - t0) / 1000).toFixed(1); break; } } }
        { const P = { z: [], bez: [] };
          for (let i = 0; i < (tylkoKoszt ? 40 : 12); i++) {
            const k = i % 2 ? 'bez' : 'z';
            await ustawPyl({ wlaczony: k === 'z', gestosc: 'gesty' }); await czekaj(700);
            const s = await json(`${HAK}.stats()`);
            P[k].push({ gpuMs: s.klatka.gpuMs, cpuMs: s.klatka.cpuMs, fps: s.klatka.fps, rysunki: s.klatka.rysunki });
          }
          const sr = (T, k) => +(T.reduce((a, p) => a + (p[k] || 0), 0) / T.length).toFixed(3);
          const mediana = (T, k) => { const v = T.map((p) => p[k] || 0).sort((a, b) => a - b); return +((v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2).toFixed(3); };
          await ustawPyl({ wlaczony: true, gestosc: 'gesty' }); await klatki(4);
          const cpuKroku = await json(`(() => { const p = ${PYL}; const n = 20000; const t0 = performance.now(); for (let i = 0; i < n; i++) p.krokTestowy(); return (performance.now() - t0) / n * 1000; })()`);
          wyn.koszt = { rozdzielczosc: [W, H], gestosc: 'gesty', instancje: (await json(`${PYL}.stan()`)).instancje,
            gpuMsZ: sr(P.z, 'gpuMs'), gpuMsBez: sr(P.bez, 'gpuMs'), gpuMsMedianaZ: mediana(P.z, 'gpuMs'), gpuMsMedianaBez: mediana(P.bez, 'gpuMs'),
            cpuKlatkiMsZ: sr(P.z, 'cpuMs'), cpuKlatkiMsBez: sr(P.bez, 'cpuMs'), cpuKrokuPyluUs: +cpuKroku.toFixed(2), rysunkiZ: P.z[0]?.rysunki, rysunkiBez: P.bez[0]?.rysunki, probki: P };
          console.log(`koszt (${W}×${H}, gęsty): GPU klatki z pyłem ${wyn.koszt.gpuMsZ} ms (mediana ${wyn.koszt.gpuMsMedianaZ}), bez ${wyn.koszt.gpuMsBez} ms (mediana ${wyn.koszt.gpuMsMedianaBez}); CPU kroku pyłu ${wyn.koszt.cpuKrokuPyluUs} µs; rysunki ${wyn.koszt.rysunkiZ} / ${wyn.koszt.rysunkiBez}`);
          await ustawPyl({ wlaczony: true, gestosc: 'sredni' }); }
        if (!tylkoKoszt) {
        // 4. HIPERCRUISE (O — dojście do zadanych 20 km/s albo dawnej prędkości maksymalnej)
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        await json(`${HAK}.ustawGracza('earth', ${wyn.miejsce.dx}, ${wyn.miejsce.dy}, 0, ${Math.PI / 2})`); await czekaj(800);
        await json(`${HAK}.naped.hiper()`);
        const hiperOk = await czekajNa(`(() => { const s = ${HAK}.naped.stan(); return s.tryb === 'hiper' && s.hiper.speed > 0.93 * (s.hiper.zadana || s.hiper.vmax || 20000); })()`, 60);
        if (!hiperOk) { console.log('PYŁ: hipercruise nie doszedł do prędkości'); kod = 1; }
        await ruch('hipercruise', 60);
        await para('4-hipercruise-zablokowana');
        await json(`${HAK}.kamera({ tryb: 'wolna', az: 235, kat: 72, zoom: ${Z0}, przes: [0, 0, 0] })`); await czekaj(900);
        await para('4b-hipercruise-wolna-z-boku');
        await zablokowana(0.6); await czekaj(400); await para('4c-hipercruise-zoom-blisko');
        await zablokowana(0.05); await czekaj(400); await para('4d-hipercruise-zoom-daleko');
        await zablokowana();
        await json(`${HAK}.naped.hiper()`);
        await czekajNa(`${HAK}.naped.stan().tryb === 'bojowy'`, 30);
        await json(`${HAK}.ustaw({ klawisze: ['KeyS'] })`); await czekajNa(`${HAK}.stats().gracz.v < 700`, 30);
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        // 5. SKOK WARP: pył gaśnie płynnie w ładowaniu, w skoku go nie ma, po wyjściu wraca
        { const przebieg = [];
          await json(`${HAK}.naped.warp()`);
          const t0 = Date.now();
          let zrobiony = false, min = 1, wSkoku = null;
          while (Date.now() - t0 < 6000) {
            await klatki(2);
            const st = await json(`${HAK}.naped.stan()`), p = await json(`${PYL}.stan()`);
            przebieg.push({ t: +((Date.now() - t0) / 1000).toFixed(2), warp: st.warp.state, v: Math.round((await json(`${HAK}.stats()`)).gracz.v), widocznosc: p.widocznosc, rysuje: p.rysuje });
            if (st.warp.state === 'charging' && p.widocznosc < 0.7 && !zrobiony) { zrobiony = true; await zrzut('23-pyl-ladowanie-skoku'); }
            if (st.warp.state === 'active') { min = Math.min(min, p.widocznosc); if (p.widocznosc === 0 && !wSkoku) { wSkoku = p; await zrzut('23b-pyl-w-skoku-zgaszony'); } }
            if (st.warp.state === 'active' && Date.now() - t0 > 3500) break;
          }
          await json(`${HAK}.naped.warp()`);
          await czekajNa(`${HAK}.naped.stan().tryb === 'bojowy' && ${HAK}.stats().gracz.v < 2500`, 40);
          await czekaj(1500);
          const po = await json(`${PYL}.stan()`);
          wyn.warp = { widocznoscWSkoku: min, rysujeWSkoku: wSkoku ? wSkoku.rysuje : null, poWyjsciu: po.widocznosc, przebieg };
          console.log(`warp: widoczność pyłu w skoku ${min} (rysuje: ${wSkoku ? wSkoku.rysuje : '—'}), po wyjściu ${po.widocznosc}; przebieg ładowania ${przebieg.filter((q) => q.warp === 'charging').map((q) => q.widocznosc.toFixed(2)).join(' ')}`);
          if (min > 0.001 || po.widocznosc < 0.99) { console.log('PYŁ: skok nie gasi pyłu albo pył nie wraca'); kod = 1; } }
        // 6. PO SKOKU — miliony j. od startu: ten sam pył (kotwica w double), lot bojowy
        await json(`${HAK}.ustaw({ klawisze: ['KeyW'] })`); await czekaj(1500); await stalaPredkosc();
        { const g = (await json(`${HAK}.stats()`)).gracz; wyn.poSkoku = { odPoczatkuFizyki: Math.round(Math.hypot(...g.pozycja)) }; console.log(`po skoku: ${wyn.poSkoku.odPoczatkuFizyki} j. od początku fizyki`); }
        await ruch('bojowy-po-skoku');
        await para('6-bojowy-po-skoku');
        }
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        const sP = await json(`${HAK}.stats()`);
        wyn.pipelineSync = sP.pipelineSync; wyn.bledy = sP.bledy.length;
        raport.sceny.pyl = wyn;
        await json(`(() => { document.getElementById('pyl-bez-dom')?.remove(); return true; })()`);
        await zablokowana();
      } else if (sc === 'kadrWalki') {
        raport.sceny[sc] = await scenaKadrWalki();
      } else if (sc === 'kadrOdwrot') {
        raport.sceny[sc] = await scenaKadrOdwrot();
      } else if (sc === 'aiOdwrot') {
        raport.sceny.aiOdwrot = await scenaOdwrot();
      } else if (sc === 'odwrotProby') {
        raport.sceny.odwrotProby = await scenaOdwrotProby();
      } else if (sc === 'tarcze') {
        raport.sceny.tarcze = await scenaTarcz();
      } else if (sc === 'aiRakietyPd') {
        raport.sceny.aiRakietyPd = await scenaAiRakietyPd();
      } else if (sc === 'laserPd') {
        raport.sceny.laserPd = await czescLaserPd();
      } else if (sc === 'obronaPunktowa') {
        raport.sceny.obronaPunktowa = await scenaObronyPunktowej();
      } else if (sc === 'tarczeDawne') {
        raport.sceny.tarczeDawne = await scenaTarczeDawne();
      } else if (sc === 'tarczeSloty') {
        raport.sceny.tarczeSloty = await scenaTarczeSloty();
      } else if (sc === 'tarczeKoszt') {
        raport.sceny.tarczeKoszt = await scenaTarczeKoszt();
      } else if (sc === 'supernova') {
        raport.sceny.supernova = await scenaSupernovy();
      } else if (sc === 'bomby') {
        raport.sceny.bomby = await scenaBomb();
      } else if (sc === 'mysliwce') {
        raport.sceny.mysliwce = await scenaMysliwcow();
      } else if (sc === 'kreski') {
        raport.sceny.kreski = await scenaKresek();
      } else if (sc === 'mysliwceMars') {
        raport.sceny.mysliwceMars = await scenaMysliwcowMarsa();
      } else if (sc === 'mysliwcePomiar') {
        raport.sceny.mysliwcePomiar = await scenaMysliwcePomiar();
      } else if (sc === 'mysliwceRozdziel') {
        raport.sceny.mysliwceRozdziel = await scenaMysliwceRozdziel();
      } else if (sc === 'zmianaOkretu') {
        const lista = await json(`${HAK}.przelaczniki.lista()`);
        console.log('F2', lista.map(p => p.id).join(', '));
        if (lista[0].id !== 'okretGracza' || lista[0].tryb !== 'naZywo' || lista.some(p => ['aiCelnosc', 'aiAgresja'].includes(p.id))) throw new Error('Zła kolejność F2');
        await json(`${HAK}.ustaw({pauza:true})`);
        await klawisz('F2'); await klatki(3);
        await zrzut('f2-okret');
        if (lista.some(p => p.id === 'podejscieC' && p.rozwijana)) {
          const dziala = await json(`(() => {
            const znajdz = () => document.querySelector('select[data-id="podejscieC"]');
            const s = znajdz(), opcja = [...s.options].find(o => !o.selected);
            if (!opcja) return false;
            s.value = opcja.value;
            s.dispatchEvent(new Event('change', {bubbles:true}));
            znajdz().scrollIntoView({block:'center'});
            return znajdz().value === opcja.value;
          })()`);
          if (!dziala) throw new Error('Brak wyboru miejsca startu przy ringu');
          await zrzut('f2-miejsce');
          await json(`${HAK}.przelaczniki.ustaw('podejscieC', ${JSON.stringify(lista.find(p => p.id === 'podejscieC').wartosc)})`);
          await json(`document.querySelector('[data-id="okretGracza"]').scrollIntoView({block:'start'})`);
        }
        const poczatek = await json('performance.timeOrigin');
        const modele = [];
        for (const { wartosc: k } of [...lista[0].opcje.slice(1), lista[0].opcje[0]]) {
          await json(`document.querySelector('[data-id="okretGracza"][data-wartosc="${k}"]').click()`);
          let gracz;
          for (let i = 0; i < 80; i++) {
            await klatki(2);
            gracz = await json(`${HAK}.ai.stan().find(o => o.gracz)`);
            if (gracz.model === k) break;
          }
          if (gracz.model !== k || poczatek !== await json('performance.timeOrigin')) throw new Error('Nieudana zmiana okrętu na ' + k);
          modele.push(k);
          await klatki(10);
          const s = await json(`${HAK}.stats()`);
          console.log('Okręt', k, s.okretyObraz[0]?.nazwa, 'pipeline', s.pipelineSync, 'błędy', s.bledy.length);
          if (k === 'olimp-mars') await zrzut('f2-olimp');
        }
        await klawisz('F2'); await klatki(4);
        await json(`${HAK}.ustaw({pauza:false})`);
        await klatki(12);
        await klawisz('F2');
        await json(`['bellator','hasta','atlas'].forEach(k => document.querySelector('[data-id="okretGracza"][data-wartosc="'+k+'"]').click())`);
        await klawisz('F2');
        await klatki(25);
        if (await json(`${HAK}.ai.stan().find(o => o.gracz).model`) !== 'atlas') throw new Error('Seria kliknięć zmieniła ostatni wybór');
        raport.sceny.zmianaOkretu = modele;
      } else if (sc === 'floty') {
        // Panel [: prawdziwe kliki, posiłki w pauzie i nowa bitwa (--naStrone 3 pokazuje obie trójki).
        const n = Number(args.naStrone || 5);
        const klik = async (sel) => {
          const p = await json(`(() => {
            const b = document.querySelector(${JSON.stringify(sel)});
            if (!b || b.disabled) return null;
            b.scrollIntoView({block:'nearest'});
            const r = b.getBoundingClientRect();
            return r.width ? { x:r.left+r.width/2, y:r.top+r.height/2 } : null;
          })()`);
          if (!p) throw new Error(`floty: brak przycisku ${sel}`);
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p });
          await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button: 'left', buttons: 1, clickCount: 1 });
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, button: 'left', buttons: 0, clickCount: 1 });
          await klatki(3);
        };
        const sprawdz = async (tn, piraci) => {
          const a = await json(`${HAK}.ai.stan()`), s = await json(`${HAK}.stats()`);
          if (a.length !== tn + piraci + 1 || s.okretyObraz.length !== a.length ||
            a.filter((o) => o.ai && o.strona === 'tn').length !== tn || a.filter((o) => o.ai && o.strona === 'piraci').length !== piraci) {
            throw new Error(`floty: oczekiwano ${tn} na ${piraci}, jest ${JSON.stringify(a)}`);
          }
        };
        await json(`${HAK}.reset()`);
        await json(`${HAK}.ustaw({pauza:true})`);
        await klawisz('BracketLeft'); await klatki(4);
        await zrzut('floty-panel');
        for (const id of ['aiCelnosc', 'aiAgresja']) {
          const poprzednia = await json(`${HAK}.przelaczniki.wartosc('${id}')`);
          const inna = await json(`document.querySelector('[data-ai="${id}"]:not([data-wartosc="${poprzednia}"])')?.dataset.wartosc`);
          await klik(`[data-ai="${id}"][data-wartosc="${inna}"]`);
          if (await json(`${HAK}.przelaczniki.wartosc('${id}')`) !== inna) throw new Error('Bitwa nie zmienia ' + id);
          await klik(`[data-ai="${id}"][data-wartosc="${poprzednia}"]`);
        }
        await klik('[data-model="frachtowiec"] .tn [data-jeden]');
        await klik('[data-model="iron-skull"] .piraci [data-jeden]');
        await sprawdz(1, 1);
        const ileWiez = () => json(`${HAK}.walka.stats().wieze3D.wieze`);
        const przedEskorta = await ileWiez();
        await klik('[data-model="custos"] .tn [data-jeden]');
        if (await ileWiez() !== przedEskorta + 4) throw new Error('floty: brakuje wież Custosa w pauzie');
        await klik('[data-model="hasta"] .piraci [data-jeden]');
        if (await ileWiez() !== przedEskorta + 12) throw new Error('floty: brakuje wież Hasty w pauzie');
        await sprawdz(2, 2);
        const stan = await json(`${HAK}.ai.stan()`), gracz = stan.find((o) => o.gracz);
        const kam = await json(`${HAK}.stats().kamera`);
        await json("document.body.classList.add('bez-hud')");
        for (const [model, strona] of [['custos', 'tn'], ['hasta', 'piraci']]) {
          const cel = stan.find((o) => o.model === model && o.strona === strona);
          if (!cel) throw new Error(`floty: brak ${model} po stronie ${strona}`);
          const przes = cel.pozycja.map((x, i) => x - gracz.pozycja[i]);
          await json(`${HAK}.kamera({ tryb:'wolna', az:70, kat:42, zoom:3, przes:[${przes}] })`);
          await klatki(6);
          await zrzut(`floty-${model}`);
        }
        await json(`${HAK}.kamera(${JSON.stringify({ ...kam, przes: kam.ofs })})`);
        await json("document.body.classList.remove('bez-hud')");
        await klik('[data-ile="3"]');
        await klik('[data-model="atlas"] .tn [data-zmien="1"]');
        await klik('[data-flota="tn"]'); await sprawdz(6, 2);
        await klik('[data-flota="piraci"]'); await sprawdz(6, 5);
        await klik('[data-perf]');
        await klik(`[data-ile="${n}"]`);
        await zrzut('floty-sklad');
        await klik('[data-bitwa]'); await sprawdz(n, n);
        if (n === 3) {
          const bitwa = await json(`${HAK}.ai.stan()`), p = bitwa.find((o) => o.gracz).pozycja;
          // Alt zachowuje przybliżenie ringu. Utrzymaj tę samą skalę kadłuba w kanale i w kosmosie.
          const skala = await json(`${HAK}.wnetrze.kam.zoom / ${HAK}.wnetrze.kam.cam.zoom`) * W / 1600;
          await json("document.body.classList.add('bez-hud')");
          for (const [model, strona, zoom] of [['pancernik-tn', 'tn', 1.4], ['niszczyciel-tn', 'tn', 2.8], ['fregata-tn', 'tn', 5],
            ['bellator', 'piraci', 1.4], ['hasta', 'piraci', 3.6], ['custos', 'piraci', 5]]) {
            const cel = bitwa.find((o) => o.ai && o.model === model && o.strona === strona);
            if (!cel) throw new Error(`floty: brak ${model} po stronie ${strona}`);
            const przes = cel.pozycja.map((x, i) => x - p[i]);
            await json(`${HAK}.kamera({ tryb:'wolna', az:62, kat:46, zoom:${zoom * skala}, przes:[${przes}] })`);
            await klatki(6);
            await zrzut(`floty-3-${model}`);
          }
          await json(`${HAK}.kamera(${JSON.stringify({ ...kam, przes: kam.ofs })})`);
          await json("document.body.classList.remove('bez-hud')");
        }
        // Ta sama pauza i to samo ustawienie okrętów. Każdy poziom musi działać też na posiłkach z panelu.
        await klawisz('F2'); await klatki(4);
        const kolizjaPaneli = await json(`(() => {
          const a = document.getElementById('przelaczniki-panel').getBoundingClientRect();
          const b = document.getElementById('perf-gry').getBoundingClientRect();
          return b.width > 0 && b.left < a.right && a.left < b.right && b.top < a.bottom && a.top < b.bottom;
        })()`);
        if (kolizjaPaneli) throw new Error('floty: nakładka wydajności zasłania panel F2');
        const wiezePrzedLod = await ileWiez();
        for (const l of [2, 1, 0.5, 0, -1]) {
          await klik(`[data-id="lodFloty"][data-wartosc="${l}"]`);
          const s = await json(`${HAK}.stats()`);
          const poziomy = s.okretyObraz.map(o => o.lod);
          if (l >= 0 && !poziomy.every(p => p === l)) throw new Error(`floty: wymuszono LOD ${l}, jest ${poziomy}`);
          if (await ileWiez() !== wiezePrzedLod) throw new Error(`floty: zmiana liczby wież przy LOD ${l}`);
          if (l < 0 && s.uwagi.some(u => /^LOD /.test(u))) throw new Error(`floty: niepełny zestaw LOD — ${s.uwagi}`);
        }
        await zrzut('floty-lod');
        await klawisz('F2'); await klatki(4);
        await json(`${HAK}.ustaw({pauza:false})`);
        const t0 = Date.now();
        // Po pierwszej sekundzie rozstawiania całe pięciosekundowe okno P ma już obejmować walkę.
        while ((await json(`${HAK}.stats().fizyka.czas`)) < 6) {
          if (Date.now() - t0 > 45000) throw new Error('floty: symulacja nie osiągnęła 6 sekund walki');
          await klatki(4);
        }
        const a = await json(`${HAK}.ai.stan()`), strzaly = await json(`${HAK}.ai.strzaly()`);
        const perf = await json(`${HAK}.perf.stan()`);
        const ogien = (s) => a.filter((o) => o.strona === s && strzaly[o.id] > 0).length;
        raport.sceny.floty = { n, swoi: ogien('tn'), wrogowie: ogien('piraci'), perf, strzaly };
        console.log(`floty: ${n} na ${n}, strzela ${ogien('tn')} swoich i ${ogien('piraci')} wrogów, krok ${perf.krokSrMs} ms`);
        if (!ogien('tn') || !ogien('piraci') || !perf.widoczna) kod = 1;
        await zrzut('floty-walka');
        await klawisz('F9'); await klatki(4);
        if ((await json(`${HAK}.ai.stan()`)).length !== 4) throw new Error('floty: F9 nie odtworzył kukieł');
        await klawisz('KeyP');
      } else if (sc === 'flotaMarsa') {
        // Panel G → „Flota Marsa” po stronie wroga, nowa bitwa 3 na 7. Każdy z trzech okrętów Marsa (pancernik, M-07,
        // M-14) z bliska w LOD 0 i z daleka w LOD 1 / 2 (wymuszenie przełącznikiem lodFloty), potem walka pod AI.
        const klik = async (sel) => {
          const p = await json(`(() => {
            const b = document.querySelector(${JSON.stringify(sel)});
            if (!b || b.disabled) return null;
            b.scrollIntoView({block:'nearest'});
            const r = b.getBoundingClientRect();
            return r.width ? { x:r.left+r.width/2, y:r.top+r.height/2 } : null;
          })()`);
          if (!p) throw new Error(`flotaMarsa: brak przycisku ${sel}`);
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p });
          await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button: 'left', buttons: 1, clickCount: 1 });
          await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, button: 'left', buttons: 0, clickCount: 1 });
          await klatki(3);
        };
        await json(`${HAK}.reset()`);
        await json(`${HAK}.ustaw({pauza:true})`);
        await klawisz('BracketLeft'); await klatki(4);
        await klik('[data-ile="3"]');
        await klik('[data-mars="piraci"]');
        await zrzut('mars-floty-panel');
        await klik('[data-bitwa]');
        const stan = await json(`${HAK}.ai.stan()`), gracz = stan.find((o) => o.gracz);
        const marsa = stan.filter((o) => o.strona === 'piraci').map((o) => o.model);
        if (marsa.length !== 7 || !['pancernik-mars', 'niszczyciel-mars', 'fregata-mars', 'supercapital-mars'].every((m) => marsa.includes(m))) {
          throw new Error(`flotaMarsa: skład wroga ${marsa}`);
        }
        const kam = await json(`${HAK}.stats().kamera`);
        const ustawLod = async (l) => { await json(`${HAK}.przelaczniki.ustaw('lodFloty', ${l})`); await klatki(4); };
        await json("document.body.classList.add('bez-hud')");
        const lodRaport = {};
        for (const [model, zoom] of [['pancernik-mars', 1.1], ['niszczyciel-mars', 2.2], ['fregata-mars', 3.2]]) {
          const cel = stan.find((o) => o.model === model && o.strona === 'piraci');
          const przes = cel.pozycja.map((x, i) => x - gracz.pozycja[i]);
          lodRaport[model] = {};
          for (const [l, z, az, kat] of [[0, zoom, 60, 48], [0, zoom * 1.4, 160, 100], [1, zoom / 6, 60, 48], [2, zoom / 14, 60, 48]]) {
            await ustawLod(l);
            await json(`${HAK}.kamera({ tryb:'wolna', az:${az}, kat:${kat}, zoom:${z}, przes:[${przes}] })`);
            await klatki(8);
            const s = await json(`${HAK}.stats()`), poziomy = s.okretyObraz.map((q) => q.lod);
            lodRaport[model][`lod${l}${kat > 90 ? 'spod' : ''}`] = poziomy;
            if (!poziomy.every((p) => p === l)) throw new Error(`flotaMarsa: ${model} wymuszony LOD ${l}, jest ${poziomy}`);
            await zrzut(`mars-${model.split('-')[0]}-lod${l}${kat > 90 ? '-spod' : ''}`);
          }
        }
        await ustawLod(-1);
        await json(`${HAK}.kamera(${JSON.stringify({ ...kam, przes: kam.ofs })})`);
        await json("document.body.classList.remove('bez-hud')");
        const uwagi = (await json(`${HAK}.stats()`)).uwagi.filter((u) => /LOD|podpis/i.test(u));
        if (uwagi.length) throw new Error(`flotaMarsa: uwagi LOD — ${uwagi}`);
        await klawisz('BracketLeft'); await klatki(4);
        await json(`${HAK}.ustaw({pauza:false})`);
        const t0 = Date.now();
        while ((await json(`${HAK}.stats().fizyka.czas`)) < 14) {
          if (Date.now() - t0 > 90000) throw new Error('flotaMarsa: symulacja nie osiągnęła 14 s walki');
          await klatki(4);
        }
        const a = await json(`${HAK}.ai.stan()`), strzaly = await json(`${HAK}.ai.strzaly()`);
        const wynik = {};
        for (const o of a.filter((q) => q.strona === 'piraci')) (wynik[o.model] ??= []).push(strzaly[o.id] || 0);
        raport.sceny.flotaMarsa = { lod: lodRaport, strzaly: wynik, wieze3D: await json(`${HAK}.walka.stats().wieze3D`) };
        console.log(`flotaMarsa: strzały ${JSON.stringify(wynik)}`);
        for (const m of ['pancernik-mars', 'niszczyciel-mars', 'fregata-mars']) if (!wynik[m]?.some((n) => n > 0)) { console.log(`flotaMarsa: ${m} nie strzela`); kod = 1; }
        await zrzut('mars-walka');
        await json(`${HAK}.ustaw({pauza:true})`);
        const st2 = await json(`${HAK}.ai.stan()`), g2 = st2.find((o) => o.gracz);
        const p2 = st2.find((o) => o.model === 'pancernik-mars');
        if (p2) {
          await json("document.body.classList.add('bez-hud')");
          await json(`${HAK}.kamera({ tryb:'wolna', az:40, kat:55, zoom:0.5, przes:[${p2.pozycja.map((x, i) => x - g2.pozycja[i])}] })`);
          await klatki(8);
          await zrzut('mars-walka-pancernik');
          await json("document.body.classList.remove('bez-hud')");
        }
        await json(`${HAK}.ustaw({pauza:false})`);
      } else if (sc === 'wiezeMarsa') {
        // Wieże na skosach burt (pancernik, M-07) pochylone jak w modelu: zbliżenia obu burt w spoczynku, potem z celem
        // z boku i z góry (AI celuje swoimi wieżami w Bellatora TN), plus okręt TN dla porównania.
        const czasFiz = () => json(`${HAK}.stats().fizyka.czas`);
        const biegnij = async (s) => {
          const t0 = await czasFiz(), w0 = Date.now();
          await json(`${HAK}.ustaw({pauza:false})`);
          while ((await czasFiz()) < t0 + s) { if (Date.now() - w0 > 60000) throw new Error('wiezeMarsa: fizyka stoi'); await klatki(4); }
          await json(`${HAK}.ustaw({pauza:true})`); await klatki(4);
        };
        const kadr = async (nazwa, cel, gracz, zoom, az, kat) => {
          await json(`${HAK}.kamera({ tryb:'wolna', az:${az}, kat:${kat}, zoom:${zoom}, przes:[${cel.map((x, i) => x - gracz[i])}] })`);
          await klatki(8);
          await zrzut(nazwa);
        };
        const wynik = {};
        for (const [model, zoom] of [['pancernik-mars', 2.2], ['niszczyciel-mars', 4.5], ['bellator', 2]]) {
          await json(`${HAK}.reset()`); await klatki(4);
          await json(`${HAK}.ustaw({pauza:true})`);
          let st = await json(`${HAK}.ai.stan()`);
          const g = st.find((o) => o.gracz).pozycja, p0 = [g[0] + 7000, g[1], g[2]];
          await json(`${HAK}.ai.dodajW(${JSON.stringify(model)}, { x:${p0[0]}, y:${p0[1]}, z:${p0[2]}, kurs:0, strona:'piraci', ai:false })`);
          await klatki(4);
          st = await json(`${HAK}.ai.stan()`);
          const ja = st.find((o) => o.model === model && !o.gracz);
          await json("document.body.classList.add('bez-hud')");
          const krotko = model.split('-')[0];
          // przód okrętu +X: kamera z południa widzi prawą burtę (P), z północy — lewą (L)
          await kadr(`wieze-${krotko}-P`, ja.pozycja, g, zoom, 0, 62);
          if (model === 'bellator') { await json("document.body.classList.remove('bez-hud')"); continue; }
          await kadr(`wieze-${krotko}-L`, ja.pozycja, g, zoom, 180, 62);
          // cel z boku: Bellator TN 2600 j. za lewą burtą, na tej samej wysokości
          await json(`${HAK}.ai.dodajW('bellator', { x:${ja.pozycja[0]}, y:${ja.pozycja[1] + 2600}, z:${ja.pozycja[2]}, kurs:0, strona:'tn', ai:false })`);
          await json(`${HAK}.ai.wlacz(${ja.id}, true)`);
          await biegnij(3);
          st = await json(`${HAK}.ai.stan()`);
          let jaT = st.find((o) => o.id === ja.id);
          await kadr(`wieze-${krotko}-cel-bok`, jaT.pozycja, g, zoom, 180, 70);
          // cel z góry: ten sam Bellator nad lewą burtą, 2400 j. wyżej
          const cel = st.find((o) => o.model === 'bellator' && o.strona === 'tn');
          await json(`${HAK}.walka.usunOkret(${cel.id})`); await klatki(2);
          await json(`${HAK}.ai.dodajW('bellator', { x:${jaT.pozycja[0]}, y:${jaT.pozycja[1] + 900}, z:${jaT.pozycja[2] + 2400}, kurs:0, strona:'tn', ai:false })`);
          await biegnij(3);
          st = await json(`${HAK}.ai.stan()`);
          jaT = st.find((o) => o.id === ja.id);
          await kadr(`wieze-${krotko}-cel-gora`, jaT.pozycja, g, zoom, 180, 78);
          wynik[model] = { strzaly: (await json(`${HAK}.ai.strzaly()`))[ja.id] || 0 };
          await json("document.body.classList.remove('bez-hud')");
        }
        await json(`${HAK}.reset()`); await json(`${HAK}.ustaw({pauza:false})`);
        raport.sceny.wiezeMarsa = wynik;
        console.log(`wiezeMarsa: ${JSON.stringify(wynik)}`);
      } else if (sc === 'aiPojedynek' || sc === 'aiOgien' || sc === 'aiTrzech' || sc === 'aiWysokosc') {
        raport.sceny[sc] = await scenaAi(sc);
      } else if (sc === 'wybuchReaktora') {
        raport.sceny.wybuchReaktora = await scenaWybuchuReaktora();
      } else if (sc === 'wnRdzen' || sc === 'wnRozpad' || sc === 'wnSilnik' || sc === 'wnWyrwa' || sc === 'wnStanowisko' || sc === 'wnKoszt' || sc === 'wnGracz') {
        raport.sceny[sc] = await scenaWnetrznosci(sc);
      } else if (sc === 'pasSlonce') {
        // PAS 3D POD NOWYM SŁOŃCEM (reguła `pas-asteroid`, „Nowa gra: pole 3D”): okręt przy szczycie pola, pauza, w każdym
        // trybie (`--tryby`, domyślnie dywan,cienki): (1) Słońce ZA kamerą — skały w pełnym świetle z wzmocnieniem opozycyjnym:
        // kolor HDR sceny (cel Core3D przed postem) — piksele ponad próg bloomu poza prostokątem okrętu (dysze, światła);
        // (2) kamera W SŁOŃCE przez pole — seria małych obrotów: widoczność z sondy blasku (duża skała na tarczy ma ją obniżyć).
        const P = '22-pasSlonce';
        const tryby = String(args.tryby || 'dywan,cienki').split(',');
        const trybPoczatkowy = await json(`(await import('/src/game/beltVolume.js')).stanPasa.tryb`);
        await json(`${HAK}.naped.przerwij()`);
        const szczyt = await json(`(() => { const f = __gra.wnetrze.sw?.beltWorld?.field, u = __gra.wnetrze.u; if (!f) return null;
          const q = (f.familyPeaks() || []).find((q) => f.densityAt(q.x, q.y) > 0); return q ? [q.x - u.X, -q.y - u.Y] : null; })()`);
        await json(`${HAK}.ustawGracza('-', ${szczyt[0]}, ${szczyt[1]}, 0, ${Math.PI / 2})`);
        await czekaj(2500);
        const pasAktywny = await czekajNaPasAktywny();
        const kule = await json(`${HAK}.kule()`), S = kule.find((k) => k.id === 'sun');
        const st0 = await json(`({ x: window.ship.x, y: window.ship.y })`);
        const azS = Math.atan2(-(S.x - st0.x), -(S.y - st0.y)) * 180 / Math.PI;
        await json(`${HAK}.ustaw({ pauza: true })`);
        const sonda = () => json(`(async () => { const C = ${HAK}.wnetrze.Core3D; const f = C._blask ? new Float32Array(await C.renderer.getArrayBufferAsync(C._blask.bufor)) : null; return f ? { widocznosc: +f[0].toFixed(4), zmierzona: f[3] } : null; })()`);
        // kolor HDR sceny: liczba pikseli z luminancją ponad próg bloomu poza środkowym prostokątem (okręt) i największa wartość
        const hdr = () => json(`(async () => { try { const C = ${HAK}.wnetrze.Core3D; const t = C.composerTarget; const w = t.width, h = t.height;
          const a = await C.renderer.readRenderTargetPixelsAsync(t, 0, 0, w, h);
          const half = (u) => { const e = (u >> 10) & 31, m = u & 1023, s = u >> 15 ? -1 : 1; return e === 0 ? s * m * 5.96e-8 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * Math.pow(2, e - 15); };
          const thr = Number(C.bloomBaseThreshold) || 0.9; const f32 = a instanceof Float32Array;
          let n = 0, mx = 0, nAll = 0; const x0 = w * 0.35, x1 = w * 0.65, y0 = h * 0.3, y1 = h * 0.7;
          for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4;
            const r = f32 ? a[i] : half(a[i]), g = f32 ? a[i + 1] : half(a[i + 1]), b = f32 ? a[i + 2] : half(a[i + 2]);
            const L = 0.2126 * r + 0.7152 * g + 0.0722 * b; if (!(L >= 0)) continue; nAll++;
            if (x > x0 && x < x1 && y > y0 && y < y1) continue; if (L > thr) n++; if (L > mx) mx = L; }
          return { prog: thr, ponadProgiem: n, probek: nAll, maks: +mx.toFixed(3), w, h }; } catch (e) { return { blad: String(e && e.message || e) }; } })()`);
        const wynik = { pasAktywny, azSlonca: +azS.toFixed(2), tryby: {} };
        raport.sceny.pasSlonce = wynik;
        for (const tryb of tryby) {
          await ustawPas(tryb); await czekaj(800); await czekajNaPasAktywny(8000);
          const t = {};
          await json(`${HAK}.kamera({ tryb: 'wolna', az: ${(azS + 180).toFixed(2)}, kat: 70, zoom: 0.12, przes: [0, 0, 0] })`); await czekaj(1500);
          await zrzut(`${P}-${tryb}-slonce-za-kamera`);
          t.zaKamera = await hdr();
          t.wSlonce = [];
          for (let k = -4; k <= 4; k++) {
            await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azS.toFixed(2)} + ${k} * 1.5, kat: 89.5, zoom: 0.05, przes: [0, 0, 0] })`); await czekaj(700);
            const s = await sonda();
            t.wSlonce.push({ obrot: k * 1.5, ...s });
            if (k === -4 || k === 0 || k === 4) await zrzut(`${P}-${tryb}-w-slonce-${k * 1.5}`);
          }
          // (3) DUŻA SKAŁA NA TARCZY (tryby pola): największa skała gry przy płaszczyźnie (|z| < 0,4 r) blisko okrętu — kamera
          // wolna, poziomo, w stronę Słońca, cel = środek skały (skała na linii oko–Słońce), potem cel przesunięty o 4 r w bok
          if (tryb !== 'dywan') {
            const sk = await json(`(async () => { const b = (await import('/src/3d/asteroids/asteroidBelt.js')).getAsteroidBelt(); const L = b.playLayer, R = b.root.position;
              const sx = window.ship.x, sy = -window.ship.y; let best = null;
              for (const o of L.octaves) for (let s = 0; s < o.count; s++) { const i = s * 20, d = o.data, r = d[i + 3], x = R.x + d[i], y = R.y + d[i + 1], z = d[i + 2];
                if (r < 300 || Math.abs(z) > 0.4 * r) continue; const dist = Math.hypot(x - sx, y - sy); if (dist > 40000) continue;
                if (!best || r > best.r) best = { r, przes: [x - sx, y - sy, z] }; }
              return best; })()`);
            if (sk) {
              const zoomSk = +(H / (2 * 6 * sk.r * Math.tan(25 * Math.PI / 180))).toFixed(5);
              const bok = [Math.cos(azS * Math.PI / 180) * 4 * sk.r, Math.sin(azS * Math.PI / 180) * 4 * sk.r];
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azS.toFixed(2)}, kat: 90, zoom: ${zoomSk}, przes: ${JSON.stringify(sk.przes)} })`); await czekaj(900);
              await zrzut(`${P}-${tryb}-skala-na-tarczy`);
              const zaSkala = await sonda();
              // ten sam kadr bez blasku (narzędzia Słońca): co jest w obrazie sceny pod postem — tarcza czy skała
              await json(`${HAK}.slonce.ustaw({ bezBlasku: true })`); await czekaj(500);
              await zrzut(`${P}-${tryb}-skala-na-tarczy-bez-blasku`);
              if (args.pasSlonceSonda) {
                // próba: (a) bez pasm tła (gruz, środek, głębia), (b) bez tarczy i korony nowego Słońca — co zasłania co
                const pokaz = (co, wl) => json(`(async () => { const b = (await import('/src/3d/asteroids/asteroidBelt.js')).getAsteroidBelt(); const C = ${HAK}.wnetrze.Core3D;
                  if ('${co}' === 'tlo') { for (let i = 1; i < b.layers.length; i++) b.layers[i].group.visible = ${wl}; return true; }
                  let n = 0; C.scene.traverse((o) => { if (/SlonceNowe/.test(o.material?.name || '')) { o.visible = ${wl}; n++; } }); return n; })()`);
                await pokaz('tlo', false); await czekaj(400); await zrzut(`${P}-${tryb}-sonda-bez-tla`); await pokaz('tlo', true);
                await pokaz('slonce', false); await czekaj(400); await zrzut(`${P}-${tryb}-sonda-bez-slonca`); await pokaz('slonce', true);
              }
              await json(`${HAK}.slonce.ustaw({ bezBlasku: false })`); await czekaj(500);
              await json(`${HAK}.kamera({ tryb: 'wolna', az: ${azS.toFixed(2)}, kat: 90, zoom: ${zoomSk}, przes: ${JSON.stringify([sk.przes[0] + bok[0], sk.przes[1] + bok[1], sk.przes[2]])} })`); await czekaj(900);
              await zrzut(`${P}-${tryb}-skala-obok`);
              const obok = await sonda();
              t.duzaSkala = { r: Math.round(sk.r), zaSkala, obok };
            }
          }
          wynik.tryby[tryb] = t;
          console.log(`pasSlonce ${tryb}: za kamerą ${JSON.stringify(t.zaKamera)}; w Słońce widoczność ${t.wSlonce.map((q) => q.widocznosc).join(' / ')}; duża skała ${JSON.stringify(t.duzaSkala || null)}`);
        }
        await json(`${HAK}.ustaw({ pauza: false })`);
        await ustawPas(trybPoczatkowy);
        await json(`${HAK}.kamera({ tryb: 'zablokowana', zoom: ${(H / 4800).toFixed(4)} })`);
        wynik.pipelineSync = (await json(`${HAK}.stats()`)).pipelineSync;
      } else if (sc === 'cienPlanety' || sc === 'kadlub' || sc === 'odbicia' || sc === 'lampyKadluba' || sc === 'pokladSlonce' || sc === 'swiatlaWlasne' || sc === 'faza' || sc === 'kierunekSlonca' || sc === 'poswiata' || sc === 'fazaPx' || sc === 'cienPlanetWyglad') {
        raport.sceny[sc] = await scenaSwiatla(sc);
      } else if (sc === 'pomiar') {
        // lot z ciągiem i w górę, potem ostrzał serią — średnie klatki strony i krok workera; TARCZE WŁĄCZONE (ustawienie
        // użytkownika — seria lekkiej broni w frachtowiec, który tarczy nie ma, idzie w płyty jak dotąd)
        await json(`${HAK}.reset()`); await czekaj(300);
        await json(`${HAK}.tarcze ? ${HAK}.tarcze.ustaw(true) : null`);
        const probki = [];
        await json(`${HAK}.ustaw({ klawisze: ['KeyW', 'KeyR'] })`);
        for (let i = 0; i < 12; i++) { await czekaj(250); const s = await json(`${HAK}.stats()`); probki.push({ fps: s.klatka.fps, cpuMs: s.klatka.cpuMs, gpuMs: s.klatka.gpuMs, krokMs: s.fizyka.krokMs, z: s.gracz?.z, v: s.gracz?.v }); }
        await json(`${HAK}.ustaw({ klawisze: [] })`);
        await zrzut('07-lot-w-gore');
        // seria lekkiej broni (Tempest) w frachtowiec, 2 s — klatka i krok przy strzałach i odłamkach
        const probkiOgnia = [];
        for (let i = 0; i < 8; i++) {
          for (let k = 0; k < 3; k++) await json(`${HAK}.strzal('lekka', { cel: 'frachtowiec', dx: ${-180} + ${i * 45 + k * 12}, dy: 0, kierunek: [0, 0.6, -0.8] })`);
          await czekaj(250);
          const s = await json(`${HAK}.stats()`);
          probkiOgnia.push({ fps: s.klatka.fps, cpuMs: s.klatka.cpuMs, gpuMs: s.klatka.gpuMs, krokMs: s.fizyka.krokMs });
        }
        await zrzut('07b-seria-w-frachtowiec');
        const sr = (P, k) => +(P.reduce((a, p) => a + (p[k] || 0), 0) / P.length).toFixed(3);
        const srednio = (P) => ({ fps: sr(P, 'fps'), cpuMs: sr(P, 'cpuMs'), gpuMs: sr(P, 'gpuMs'), krokMs: sr(P, 'krokMs') });
        raport.sceny.pomiar = { probki, probkiOgnia, srednio: srednio(probki), srednioOgien: srednio(probkiOgnia), krokMaxMs: (await json(`${HAK}.stats()`)).fizyka.krokMaxMs };
        raport.sceny.pomiar.tarcze = await json(`${HAK}.tarcze ? ${HAK}.tarcze.stan() : null`);
        console.log(`pomiar (tarcze wł.): lot ${JSON.stringify(raport.sceny.pomiar.srednio)}; ogień ${JSON.stringify(raport.sceny.pomiar.srednioOgien)}`);
        if (args.tarcze !== 'wl') await json(`${HAK}.tarcze ? ${HAK}.tarcze.ustaw(false) : null`);
      }
    }
    const sK = await json(`${HAK}.stats()`);
    raport.koniec = { pipelineSync: sK.pipelineSync, pipelineSyncNazwy: sK.pipelineSyncNazwy, bledy: sK.bledy, uwagi: sK.uwagi, klatka: sK.klatka, fizyka: { krokMs: sK.fizyka.krokMs, krokMaxMs: sK.fizyka.krokMaxMs, zdalna: sK.fizyka.zdalna } };
    // Pamięć komputera na koniec scen: strażnik celu użytkownika (najwyżej 7 GB na całą grę), żeby nowa praca nie podniosła jej po cichu.
    const pamiec = raport.pamiec = await pamiecUstalona();
    console.log(`pamięć gry: ${pamiec.ram} MB RAM (karta ${pamiec.procesy.karta?.ram}, strona ${pamiec.procesy.strona?.ram}), prywatna ${pamiec.prywatna} MB`);
    if (pamiec.ram > PROG_RAM_MB) { console.log(`PAMIĘĆ: ${pamiec.ram} MB RAM, próg ${PROG_RAM_MB} (scripts/webgpu/pamiec-procesow.mjs, docs/nowa-gra/PAMIEC-karty-2026-12-25.md)`); kod = 1; }
    if (sK.pipelineSync > 0) { console.log(`PIPELINE'Y SYNC: ${sK.pipelineSync} ${JSON.stringify(sK.pipelineSyncNazwy)}`); kod = 1; }
    if (sK.bledy.length) { console.log(`BŁĘDY STRONY: ${JSON.stringify(sK.bledy.slice(0, 8))}`); kod = 1; }
  }
  raport.bledyKonsoli = L.errors();
  if (raport.bledyKonsoli.length) { console.log(`BŁĘDY KONSOLI (${raport.bledyKonsoli.length}): ${raport.bledyKonsoli.slice(0, 8).join('\n')}`); kod = 1; }

  if (sceny.includes('demo')) {
    L.clear();
    await cdp.send('Page.navigate', { url: `${base}/dema/statki-szkielet.html?panel=0` });
    const ms = await gotowosc('window.__szkielet');
    await json('window.__szkielet.runFrames(30)');
    const s = await json('window.__szkielet.stats()');
    await zrzut('09-demo-szkieletu');
    raport.demo = { gotowoscMs: ms, bledy: s.bledy, uwagi: s.uwagi, pipelineSync: s.pipelineSync, modele: Object.keys(s.dane || {}).filter((k) => !['gracz', 'kukly'].includes(k)), watek: s.fizyka.watek, konsola: L.errors() };
    console.log(`demo: ${JSON.stringify(raport.demo)}`);
    if (s.bledy.length || s.uwagi.length || s.pipelineSync || raport.demo.modele.length !== 4 || raport.demo.konsola.length) kod = 1;
  }
} catch (e) {
  console.error(e);
  raport.wyjatek = String(e?.stack || e);
  raport.bledyKonsoli = L.errors();
  try { await zrzut('99-blad'); } catch { /* bez zrzutu */ }
  kod = 1;
} finally {
  writeFileSync(join(out, 'raport.json'), JSON.stringify(raport, null, 1));
  await chrome.close();
  await server.close();
}
console.log(`raport: ${join(out, 'raport.json')} — kod ${kod}`);
process.exit(kod);
