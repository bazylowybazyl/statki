// ============================================================
// NOWA GRA — MODUŁ STOCZNI RINGU Z KLOCKÓW (próba układu stoczni orbitalnej przy ringu Ziemi, 2026-12-14). Kontrakt haków:
// `src/gra/moduly.js`.
//
// KLEJ STRONY: przełącznik w grze „Stocznia ringu — klocki (próba układu)” (`stanStoczni.js`, `przeladuj`, domyślnie
// C, tunel R01; opcje A / A2 / B / C — warianty układu, `wariantStoczni`). Wyłączony — moduł nic nie buduje i nie wczytuje obrazu (gra jak bez niego). Włączony — przy starcie:
// okręty na starcie z lustra fizyki (gracz i kukły — łuk zaczyna się za nimi) → czysty układ
// `src/game/ringStocznia/ukladStoczni.js` → obraz `src/3d/ringStocznia/klockiStoczni3D.js` (import dynamiczny; wpis
// rozgrzewki przed `Core3D.warmup.flush`). Ściany ringu Terra Novy w fizyce: moduł `src/gra/kolizje/`; makiety A, A2 i B nie mają kolizji.
// Hak narzędzi `window.__gra.stocznia`: stan() — łuk, wymiary, punkty (wloty, doki, wąwóz), liczby obrazu; pokaz(wl).
// ============================================================
import { lukBramy21, najblizszaBrama21, sektorBramy21, sygnalWlotu21 } from '../../game/ringStocznia/bramy21.js';
import { PODEJSCIE_C, PRZELACZNIK_GLEBI_STOCZNI, podejsciaOrbity, startPrzyRingu, wejscieStoczni, wyborStoczni } from './stanStoczni.js';
import { przelaczTryb, zoomStartu } from '../kamera.js';
import { KADR_RINGU, prowadzonePodejscie, utworzKadrRingu } from './kadrRingu.js';
import { zerujRezysera } from './rezyserRingu.js';
import { PRZELACZNIK_ODBIC_RINGU, PRZELACZNIK_SWIATLA_RINGU } from './swiatloRingu.js';
import { PRZELACZNIK_CIENI_SLONCA } from './cienieSlonca.js';
import { klatkaPolaRingu, startPolaRingu } from '../swiatlo/poleRingu.js';
import { KASKADY } from '../../game/slonce/kaskady.js';
import { START_KOLEI, miejscaLadu, miejsceLotu, startLotu } from '../ringSzeroki/start.js';
import { PODEJSCIE_TORU, otworzPrzerwe, zPodejsciemToru } from '../tor/stanToru.js';
import { miastoWlaczone, otworzMiasto, wczytajDaneMiasta, zPodejsciamiMiasta } from '../miastoB/stanMiasta.js';
import { zDworcami } from '../dworzec/stanDworca.js';
import { ukladStoczni } from '../../game/ringStocznia/ukladStoczni.js';
import { rozwiniecie21 } from '../../game/ringStocznia/dzielnice21.js';
import { przesuniecieSwiatla } from '../../data/kierunekSwiatlaSlonca.js';
import { DT } from '../../okrety-szkielet/stale.js';

// Zakres widoku w jednostkach świata, niezależny od rozdzielczości ekranu.
const KADR_BRAMY = { obrot: 0, kat: 81, wysokosc: 5250, nad: 0 };
const KADR_PORTU = { obrot: 0, kat: 82, wysokosc: 6150, nad: 315 };
const KADRY_STOCZNI = {
  C01: KADR_PORTU, C02: KADR_PORTU,
  CIEN: { obrot: -4, kat: 78, wysokosc: 3250, nad: 310 },
  R01: { obrot: 0, kat: 81, wysokosc: 4580, nad: 310 },
  D01: { obrot: 13, kat: 81, wysokosc: 1960, nad: 135 },
  KANAL: { obrot: 6, kat: 79, wysokosc: 4130, nad: 264 },
  NABRZEZE: { obrot: -65, kat: 69, wysokosc: 1880, nad: -10 },
  TUNEL: { obrot: 0, kat: 81, wysokosc: 2800, nad: 186 },
  BRAMA: { obrot: 0, kat: 83, wysokosc: 3910, nad: 358 },
  SLUZA: { obrot: 0, kat: 84, wysokosc: 2600, nad: 258 },
  WLOTNOC: { obrot: 0, kat: 84, wysokosc: 3120, nad: 235 },
  REDA: { obrot: 36, kat: 75, wysokosc: 8670, nad: 273, wzdluz: 3490 },
  TRANSFER: { obrot: 43, kat: 84, wysokosc: 4630, nad: 410, bok: 450, wzdluz: 1770 },
  ORBITA: { obrot: -57, kat: 64, wysokosc: 37400, nad: -12500, bok: -15300, wzdluz: 12700 },
  MAGISTRALA: { obrot: 0, kat: 83, wysokosc: 2630, nad: 208 },
  DZIELNICA: { obrot: -40, kat: 88, wysokosc: 10200, nad: 2040, bok: -1000, wzdluz: 920 },
  OGRODY: { obrot: -41, kat: 88, wysokosc: 452, nad: -371, bok: -1492, wzdluz: 372, naStanowisko: true },
  PANORAMA: { obrot: -32, kat: 74, wysokosc: 7670, nad: 215, bok: -1420, wzdluz: 1240 },
  KORONA: { obrot: 30, kat: 78, wysokosc: 4900, nad: 150, bok: 380, wzdluz: 390, naStanowisko: true },
  BULWAR: { obrot: -30, kat: 77, wysokosc: 814, nad: -612, bok: -218, wzdluz: 674, naStanowisko: true },
  DWORZEC: { obrot: -24, kat: 81, wysokosc: 204, nad: -1057, bok: -62, wzdluz: 142, naStanowisko: true },
  ALEJA: { obrot: -34, kat: 86, wysokosc: 54, nad: -1094, bok: 11, wzdluz: 65, naStanowisko: true },
  WIECZOR: { obrot: -49, kat: 87, wysokosc: 338, nad: -375, bok: -1380, wzdluz: 326, naStanowisko: true },
  DEPTAK: { obrot: -54, kat: 88, wysokosc: 126, nad: -415, bok: -1321, wzdluz: 176, naStanowisko: true },
  CENTRUM: { obrot: -24, kat: 75, wysokosc: 1280, nad: -899, bok: -110, wzdluz: 690, naStanowisko: true },
  AUTOSTRADA: { obrot: -15, kat: 76, wysokosc: 278, nad: -1068, bok: 0, wzdluz: 11, naStanowisko: true },
  ULICE: { obrot: -38, kat: 62, wysokosc: 1710, nad: -870, bok: -1650, wzdluz: 1260, naStanowisko: true },
  NOC: { obrot: -1, kat: 82, wysokosc: 2570, nad: 147 },
  STANOWISKO: { obrot: 73, kat: 84, wysokosc: 2130, nad: 150, bok: 3184, wzdluz: 0, naStanowisko: true },
  LOGGIA: { obrot: -21, kat: 81, wysokosc: 206, nad: -612, bok: 264, wzdluz: 163, naStanowisko: true },
  // z tunelem pod miastem A okręt czeka 310 m niżej (`ukladStoczni.js`), bo w dawnym miejscu wisi szyna rampy portu; oko zostaje przy suwnicy
  PRZELADUNEK: { obrot: -59, kat: 87, wysokosc: 515, nad: -2, nadZTunelem: 308, bok: -1360, wzdluz: -33, naStanowisko: true },
  MIASTO: { obrot: -18, kat: 67, wysokosc: 10200, nad: 0 },
  AURELIA: { obrot: -56, kat: 78, wysokosc: 4750, nad: 920 }
};

function gladko(t) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

// Wlot od kosmosu kończy się zakrętem pod kątem prostym. Przy zwykłej
// kamerze wolnej pilot traci wtedy widok kanału, a długa orbita oka
// wchodzi w sąsiedni dok. Zmieniamy wyłącznie parametry tej samej kamery.
// Po pierwszym ruchu myszą, kółkiem lub Alt oddajemy ją aż do F9.
function kadrujWlot(w,k,r,u) {
  if(k.tryb!=='wolna' || k.azCel!==w.az || k.katCel!==w.kat ||
    k.zoomCel!==w.zoom || k.przesCel[0]!==0 || k.przesCel[1]!==0 || k.przesCel[2]!==w.nad) return false;
  if(!r) return true;
  const R=r.R;
  // F9 i przełączenie bramy idą przez kolejkę workera. Pomijamy
  // klatki z poprzednią pozą, aż Atlas trafi na wybrane podejście.
  if(!w.gotowe) {
    if(Math.abs(u.X+r.pos[0]-w.p.x)>600 || Math.abs(u.Y+r.pos[1]-w.p.y)>600) return true;
    w.gotowe=true;
  }
  const kurs=Math.atan2(R[3],R[0]);
  const da=kurs-w.kurs;
  w.kurs=kurs;
  // Zachowanie ciągłości przy -π / +π. Obrót w obie strony ma tę samą
  // obwiednię. Po minięciu portalu zostaje szeroki widok wzdłuż kanału.
  w.az+=Math.atan2(Math.sin(da),Math.cos(da))*180/Math.PI;
  const kat=Math.abs(w.az-w.start);
  const a=gladko(kat/34), b=gladko((kat-55)/32);
  const wys=w.widok.wysokosc*(1-a)+1660*a+574*b;
  w.nad=w.widok.nad*(1-a)+138*a+13*b;
  w.kat=w.widok.kat*(1-a)+86.6*a+.75*b;
  w.zoom=k.viewH/wys;
  k.az=k.azCel=w.az;
  k.kat=k.katCel=w.kat;
  k.przes[2]=k.przesCel[2]=w.nad;
  k.zoom=k.zoomCel=w.zoom;
  return true;
}

// Ta sama para reflektorów pokładowych co w stoczni. We wnętrzu
// przejście światła między łukami odpowiada ich rozstawowi z Blendera.
const OPRAWY_G=[1830,3400,5620,7900,10120,12200,14300];
function oswietlWlot(u,d,kamera,x,y,z,przesla,predkosc) {
  const sygnal=przesla?.prog, stan=przesla?.stan.prog;
  sygnal?.(0,0,0);
  const orb=u?.droga?.orbita;
  if(!orb || Math.abs(z)>2030) return false;
  const dx=x-u.srodekRingu.x,dy=y-u.srodekRingu.y;
  const s=(orb.kat-Math.atan2(dy,dx))*orb.r;
  const i=najblizszaBrama21(orb,s), luk=lukBramy21(orb,i);
  if(Math.abs(s-luk)>2640) return false;
  const m=u.droga.montaz, k=sektorBramy21(orb,i);
  if(!m.obecny(m.adres(k+1,m.pola.zaklad))) return false;
  const a=orb.kat-luk/orb.r, c=Math.cos(a), b=Math.sin(a);
  const od=dx*c+dy*b-orb.r;
  if(sygnal && predkosc) {
    const v=-predkosc.x*c-predkosc.y*b;
    sygnal(b,-c,sygnalWlotu21(od,dx*b-dy*c,z,v,stan));
  }
  if(od<390 || od>16800) return false;
  let j=0;
  while(j<OPRAWY_G.length-2 && od>OPRAWY_G[j+1]) j++;
  const delta=OPRAWY_G[j+1]-OPRAWY_G[j];
  const f=gladko((od-OPRAWY_G[j])/delta);
  const h=orb.r+OPRAWY_G[j]+delta*f;
  const moc=gladko((2640-Math.abs(s-luk))/820)*gladko((2030-Math.abs(z))/1230)*
    gladko((od-390)/1400)*gladko((16800-od)/2000)*(2.37-3.68*f*(1-f));
  d.ustaw(kamera,u.srodekRingu.x+h*c,u.srodekRingu.y+h*b,1510,b*892,-c*892,moc);
  return true;
}

// R01, wymiary z r01-suwnice.py. Dziewięć par żeber zastępujemy dwiema
// lampami. Środek światła przechodzi płynnie między sąsiednimi żebrami,
// pod suwnicą przesuwa się ku reflektorom na spodzie belki poprzecznej.
function oswietlPochylnie(dok, kamera, x, y, z) {
  const { p, c, s, ustaw } = dok;
  const dx = x - p.x, dy = y - p.y, u = dx * c + dy * s, v = dy * c - dx * s;
  // Pod dzielnicą światła na obu burtach Atlasa podążają za rytmem
  // dziewięciu kasetonów sklepienia. Korzystają z tej samej pary źródeł co dok.
  if (u > 7300 && u < 15800 && v < -850 && Math.abs(z) < 1980) {
    const r = dok.r, b = v + 2060 + r;
    const luk = Math.atan2(u, b) * r;
    const odl = Math.abs(Math.sqrt(u * u + b * b) - r);
    if (odl < 1730 && luk > 8950 && luk < 14950) {
      const krok = Math.max(0, Math.min(8, (luk - 10190) / 440));
      const i = Math.floor(krok), t = krok - i;
      const a = (10190 + (i + gladko(t)) * 440) / r;
      const vx = -Math.sin(p.kurs - a), vy = Math.cos(p.kurs - a);
      const moc = gladko((1730 - odl) / 530) * gladko((3000 - Math.abs(luk - 11950)) / 930)
        * gladko((1980 - Math.abs(z)) / 700) * (2.1 - .58 * Math.sin(t * Math.PI) ** 2);
      return ustaw(kamera, p.x + (r + 2060) * s + r * vx, p.y - (r + 2060) * c + r * vy,
        1506, vx * 510, vy * 510, moc);
    }
  }
  const os = u > 0 ? 3110 : -3110, bok = Math.abs(u - os);
  if (bok >= 1450 || v <= -1100 || v >= 11700 || Math.abs(z) >= 1280) return ustaw();
  const oko = kamera.matrixWorld.elements;
  const ex = x - oko[12], ey = y - oko[13], ez = z - oko[14];
  const odOka = Math.sqrt(ex * ex + ey * ey + ez * ez);
  if (odOka >= 15000) return ustaw();
  const zasieg = gladko((1450 - bok) / 420) * gladko((1280 - Math.abs(z)) / 500)
    * gladko((v + 1100) / 1500) * gladko((11700 - v) / 1940) * gladko((15000 - odOka) / 6000);
  const krok = Math.max(0, Math.min(8, (v - 400) / 1170));
  const i = Math.floor(krok), t = krok - i;
  const zebro = 400 + (i + gladko(t)) * 1170;
  const belka = os > 0 ? 3810 : 6640, pod = gladko(1 - Math.abs(v - belka) / 1050);
  const a = zebro + (belka - zebro) * pod;
  const rozstaw = 1220 - 480 * pod, h = 370 + 835 * pod;
  const miedzy = 4 * t * (1 - t);
  // `mnoznik` podnosi dok okrętu (`src/gra/dok/modul.js`): nad okrętem w uchwytach stacja zapala reflektory stanowiska
  const moc = zasieg * (1.85 - 0.6 * miedzy * miedzy + 0.6 * pod) * (dok.mnoznik ?? 1);
  ustaw(kamera, p.x + os * c - a * s, p.y + os * s + a * c, h, rozstaw * c, rozstaw * s, moc);
}

// BUDŻET PORCJI PRZEBUDOWY MIASTA (ring Planety 21, `metropolia21.js: przebudowa`). Przebudowa list rusza na początku
// klatki (`poKamerze`), a po niej klatka ma jeszcze resztę gry i rysunek — porcje dostają tylko to, co zostaje do
// taktu: takt − czas od znacznika rAF − ruch uliczny tej klatki − reszta klatki (średnia + 1,5 odchylenia) − zapas.
// Granice: nie mniej niż 5% taktu (spóźniona klatka też posuwa przebudowę — 0,2 ms przy 240 Hz kończy ją w ~25
// klatkach), nie więcej niż ćwierć taktu i 3 ms. Sztywny budżet 0,6 ms przepychał za takt 240 Hz co trzecią klatkę
// z porcją (pomiar 2026-12-21: zwykła klatka to 2–4 ms z 4,17 ms).
const WIDOK_CIENI = { przod: [0, 0, -1], piksel: 0, wolno: true };
const WIDOK_PORTU = { oko: { x: 0, y: 0, z: 0 }, przod: [0, 0, -1] };
const BUDZET_MIASTA = { ms: 0, ciagle: false, teraz: () => performance.now() };
const ZAPAS_KLATKI = 0.5, BUDZET_MAX = 3;
export function budzetPorcji(K, odRaf) {
  const zapas = K.takt - odRaf - K.ruch - (K.reszta + 1.5 * K.odchylenie) - ZAPAS_KLATKI;
  return Math.max(.05 * K.takt, Math.min(BUDZET_MAX, .25 * K.takt, zapas));
}

export const modulStoczni = {
  nazwa: 'stocznia',
  // Pomiary klatki do budżetu porcji [ms]: takt (najkrótszy odstęp klatek, wolno rośnie), ruch (wywołanie pozycji
  // ringu bez przebudowy w toku), reszta klatki po nim do końca rysunku i jej odchylenie.
  klatka: { takt: 16.7, ruch: 1, reszta: 2, odchylenie: .5, koniec: 0, wToku: false },
  wlaczona: false,
  wariant: null,
  uklad: null,
  obraz: null,
  odbicia: null,
  cienie: null,
  port: null,
  dok: null,
  lotBrama: null,

  async start(ctx) {
    this.dok?.ustaw();
    this.port?.dispose();
    this.dok = this.odbicia = this.cienie = this.port = null;
    this.klatkaWolna = null;
    this.nrKlatki = 0;
    this.lotBrama = null;
    const R = ctx.przelaczniki;
    if (!R || typeof R.dodaj !== 'function') return;
    this.wariant = wyborStoczni(R, ctx.uklad);
    this.wlaczona = !!this.wariant;
    if (!this.wlaczona) return;
    // okręty na starcie (scena = początek fizyki + fizyka); gracz pierwszy
    const omin = [];
    const fiz = ctx.fiz, u = ctx.u;
    for (const ok of [fiz?.gracz, ...(fiz?.kukly || [])]) {
      const b = ok?.model?.bodies?.[0];
      if (!b) continue;
      omin.push({ x: u.X + b.pos.x, y: u.Y + b.pos.y, r: ok.d?.promien || 1000 });
    }
    const we = wejscieStoczni(ctx.uklad, omin, this.wariant);
    if (!we) { ctx.zglos?.('stocznia: brak ringu Ziemi'); return; }
    otworzPrzerwe(R, we);     // tor szybkiego ruchu (F2): przerwa w mieście przed budową kadłuba i miasta
    await this.miastoRozrywki(ctx, R, we);
    this.uklad = ukladStoczni(we);
    if (!this.uklad.n) { ctx.zglos?.('stocznia: brak wolnego łuku przy starcie'); return; }
    const { KlockiStoczni3D } = await import('../../3d/ringStocznia/klockiStoczni3D.js');
    if (this.wariant === 'C') {
      // Siatka świateł gry PRZED materiałami ringu (biorą ją przy tworzeniu).
      const { ustawSiatkeRingu, SWIATLO_RINGU } = await import('../../3d/ringStocznia/swiatloRingu.js');
      ustawSiatkeRingu(ctx.Core3D.fx?.grid);
      const ustaw = (v) => { SWIATLO_RINGU.moc.value = SWIATLO_RINGU.lampy.value = v === 'nowe' ? 1 : 0; };
      ustaw(R.dodaj({ ...PRZELACZNIK_SWIATLA_RINGU, przyZmianie: ustaw }));
    }
    let porty = [];
    if (this.wariant === 'C') {
      const { wczytajPortyC } = await import('../../3d/ringStocznia/portyC.js');
      try { porty = await wczytajPortyC(this.uklad.punkty.porty); }
      catch (e) { ctx.zglos?.('stocznia: ' + e.message); }
    }
    this.obraz = new KlockiStoczni3D(this.uklad, { kierunekSlonca: ctx.okr3d?.kierunekSlonca || null, porty });
    if (this.uklad.droga?.orbita) {
      const { wczytajPrzesla21 } = await import('../../3d/ringStocznia/przesla21.js');
      const ustawMape = await this.dodajCienie(ctx);   // przed materiałami miasta: biorą mapę przy tworzeniu
      this.uklad.alfaSlonca = this.cienie?.alfa;      // tarcza Słońca z tego miejsca: miękkość cieni lewej strony ringu
      try { this.obraz.przesla = await wczytajPrzesla21(this.uklad, this.obraz.U.slonce); }
      catch (e) { ctx.zglos?.('przęsła Planety 21: ' + e.message); }
      ustawMape(R);
      await this.dodajOdbicia(R);
      await startPolaRingu(ctx, this.uklad, this.obraz.przesla?.miasto?.zabudowa?.mapa);      // lampy ringu na kadłubach okrętów
    }
    if (!this.obraz.dodaj()) { ctx.zglos?.('stocznia: obraz nie wstał (Core3D bez sceny)'); return; }
    if (this.cienie?.rzucajace) ctx.Core3D.addFxStep(this.cienie.krok);   // po kroku odbić: `wolno` pyta, czy ten już pracował
    if (this.wariant === 'C' && this.uklad.droga?.orbita) await this.dodajCienPortu(ctx);
    if (this.wariant === 'C') {
      const { ustawSwiatloKanalu } = await import('../../3d/swiatloKanalu.js');
      this.kanal = ustawSwiatloKanalu;
      const glebia = this.obraz.glebia, szybsze = (v) => { glebia.wlaczona = v === 'nowe'; };
      if (glebia?.pary.length) szybsze(R.dodaj({ ...PRZELACZNIK_GLEBI_STOCZNI, przyZmianie: szybsze }));
      const p = porty.find(port => port.p.id === 'R01')?.p;
      if (p) {
        const { ustawSwiatloDoku } = await import('../../3d/okretySzkielet/swiatloKadluba.js');
        this.dok = { p, c: Math.cos(p.kurs), s: Math.sin(p.kurs), ustaw: ustawSwiatloDoku,
          kierunek: this.obraz.U.slonce.value.clone(), przesuniecie: [0, 0, 0],
          r: this.uklad.rim + this.uklad.droga.przekroj.os,
          model: this.obraz.grupa.getObjectByName('RingStocznia:R01') };
        this.cienPortu(ctx);
      }
      const { lista, kadry } = zDworcami(zPodejsciamiMiasta(zPodejsciemToru(this.uklad.droga.orbita ? podejsciaOrbity(ctx.uklad) : PODEJSCIE_C, this.uklad), this.uklad), this.uklad, R);
      this.kadryDworcow = kadry;
      R.dodaj({ ...miejscaLadu(lista, this.uklad), przyZmianie: () => this.podejscie(ctx) });
      const tryb = R.dodaj({ ...KADR_RINGU, przyZmianie: v => {
        this.lotBrama = null;
        ctx.kam.ring.tryb = v;
        ctx.kam.ring.podglad = false;
        przelaczTryb(ctx.kam, v === 'ujecia' ? 'wolna' : 'zablokowana');
      } });
      ctx.kam.ring = utworzKadrRingu(this.uklad, tryb);
      if (startPrzyRingu(ctx.uklad)) await this.podejscie(ctx);
    }
    // W tle reszty ładowania: karta liczy, gdy strona buduje materiały. Kurtyna czeka na koniec (`warmup.flush`).
    ctx.Core3D.warmup?.track(this.wypieczOdbicia(ctx).then(() => this.wypieczCienie(ctx)));
  },

  // Palma Nova (F2 „Miasto rozrywki”): ujście w kadłubie i lista tego, co z dawnego miasta znika. Bez danych ring zostaje dawny.
  async miastoRozrywki(ctx, R, we) {
    if (!we.orbita || !miastoWlaczone(R)) return;
    try { otworzMiasto(R, we, await wczytajDaneMiasta()); } catch (e) { ctx.zglos?.('miasto rozrywki: ' + e.message); }
  },

  // Cienie Słońca na mieście (`cienSlonca21.js`). Zwraca krok drugi, po wczytaniu miasta: budynki, które rzucają cień, i przełącznik F2.
  async dodajCienie(ctx) {
    const { alfaSlonca, cienSlonca21, ustawMapeSlonca } = await import('../../3d/ringStocznia/cienSlonca21.js'), o = this.uklad.droga.orbita, c = this.uklad.srodekRingu;
    // Tarcza Słońca ma stąd 6,7° promienia i cień wieżowca rozpływał się po kilkuset metrach. Miasto bierze tę samą ostrzejszą tarczę co port.
    const C = this.cienie = cienSlonca21({ orbita: o, alfa: Math.min(KASKADY.ALFA, alfaSlonca(ctx.uklad.SUN, c.x + o.r * Math.cos(o.kat), c.y + o.r * Math.sin(o.kat))) });
    ustawMapeSlonca(C.mapa);
    return (R) => {
      const miasto = this.obraz.przesla?.miasto;
      if (!miasto) { C.dispose(); this.cienie = null; return; }
      C.ustawMiasto({ ...miasto.zabudowa, siatki: this.obraz.przesla.siatki });
      // Kawałek mapy nie idzie w klatce z porcją list miasta ani z kolumną światła odbitego.
      const okno = miasto.odbicia.okno;
      // Pytają o to dwie mapy (miasto i port), a odpowiedź liczy się raz na klatkę: drugie pytanie nie widziałoby już zmiany.
      let a = 0, b = 0, nr = -1, wolna = true;
      this.klatkaWolna = () => {
        if (nr !== this.nrKlatki) { nr = this.nrKlatki; wolna = okno.A === a && okno.B === b && !miasto.wToku(); a = okno.A; b = okno.B; }
        return wolna;
      };
      const ustaw = (v) => C.ustawNowe(v === 'nowe');
      ustaw(R.dodaj({ ...PRZELACZNIK_CIENI_SLONCA, przyZmianie: ustaw }));
    };
  },
  // Pod kurtyną, po odbiciach: pipeline'y i całe okna wokół miejsca startu. Błąd zostawia miasto przy dawnym cieniu.
  async wypieczCienie(ctx) {
    const C = this.cienie, p = this.uklad.punkty.podejscia?.[ctx.przelaczniki.wartosc(PODEJSCIE_C.id)];
    if (!C?.rzucajace) return;
    try {
      const m = p ?? this.uklad.punkty.start, c = this.uklad.srodekRingu, sun = ctx.uklad.SUN, [x, y, z] = przesuniecieSwiatla(sun.x - m.x, -sun.y - m.y);
      C.ustawOko(m.x - c.x, m.y - c.y, m.z ?? 0, { x, y, z });
      await C.wypiecz(ctx.Core3D.renderer);
    } catch (e) { ctx.zglos?.('cienie Słońca ringu: ' + e.message); }
  },

  // Cienie i światło pośrednie portu (`cienPortu21.js`): bramy, przęsła, doki, kanał i kadłub ringu zasłaniają Słońce sobie i okrętom.
  // Materiały czytają kaskady od importu, tu dochodzi treść. Rzucających zbiera pierwsza klatka (pod kurtyną): stoją już wszystkie moduły
  // ringu, a pula przęseł jest przy okręcie.
  async dodajCienPortu(ctx) {
    const { cienPortu21, rzucajacyPortu } = await import('../../3d/ringStocznia/cienPortu21.js'), C3 = ctx.Core3D;
    const P = this.port = cienPortu21({ uklad: this.uklad, cienGry: () => C3.cienSlonca() });
    P.kola = new Float64Array(32); P.odl = new Float64Array(8); P.pierwsza = true;
    P.zbierz = () => {
      const siatki = [];
      this.obraz.grupa.traverse((m) => { if (m.isMesh) siatki.push(m); });
      P.ustawRzucajace(rzucajacyPortu(siatki), this.obraz.przesla?.stan ?? null);
    };
    let kawalkow = 0;
    // Porcja portu nie idzie w klatce z kawałkiem mapy miasta, światłem odbitym ani listami miasta.
    P.wolno = () => { const n = this.cienie?.mapa.licz.kawalki ?? 0, praca = n !== kawalkow; kawalkow = n; return !praca && (this.klatkaWolna?.() ?? true); };
    C3.addFxStep(P.krok);
  },
  /** Oko, Słońce i okręty tej klatki dla cieni portu. */
  okoPortu(ctx, widok) {
    const P = this.port, C3 = ctx.Core3D, O = ctx.okr3d;
    if (!widok) return P.ustawOko();
    const e = C3.cameraPersp.matrixWorld.elements, W = WIDOK_PORTU, k = P.kola, odl = P.odl, u = O.grupa.position;
    W.oko.x = e[12]; W.oko.y = e[13]; W.oko.z = e[14]; W.przod[0] = -e[8]; W.przod[1] = -e[9]; W.przod[2] = -e[10];
    P.ustawOko(W.oko, W.przod, ctx.kam?.cam?.odleglosc ?? 0, O.kierunekSlonca, 2 / (C3.cameraPersp.projectionMatrix.elements[5] * Math.max(1, C3.height)), P.wolno);
    // Osiem okrętów najbliższych oka: wstawianie do krótkiej listy, bez alokacji.
    let n = 0;
    for (let i = 0; i < O.obrazy.length; i++) {
      const ob = O.obrazy[i], p = ob.rama.pos, x = u.x + p[0], y = u.y + p[1], z = u.z + p[2], dx = x - e[12], dy = y - e[13], dz = z - e[14], d = dx * dx + dy * dy + dz * dz;
      if (n === 8 && d >= odl[7]) continue;
      let j = n < 8 ? n++ : 7;
      for (; j > 0 && odl[j - 1] > d; j--) { odl[j] = odl[j - 1]; for (let q = 0; q < 4; q++) k[4 * j + q] = k[4 * j - 4 + q]; }
      odl[j] = d; k[4 * j] = x; k[4 * j + 1] = y; k[4 * j + 2] = z; k[4 * j + 3] = ob.d.promien || 1000;
    }
    P.ustawOkretyCienia(k, n);
  },
  /** Pod kurtyną, po pierwszej klatce: pipeline'y i cztery poziomy naraz. Błąd zostawia ring bez cieni portu. */
  async wypieczPort(ctx) {
    try { this.port.zbierz(); await this.port.wypiecz(ctx.Core3D.renderer); } catch (e) { ctx.zglos?.('cienie portu ringu: ' + (e?.message ?? e)); }
  },

  // Światło odbite miasta (`odbiciaRingu.js`): odbicia powstają razem z miastem, tu tylko przełącznik i miejsce oka. Bramka
  // `gi` otwiera się dopiero po wypieku: puste tekstury znaczą „nie widać nieba” i miasto stałoby w czerni.
  async dodajOdbicia(R) {
    const odbicia = this.obraz.przesla?.miasto.odbicia;
    if (!odbicia) return;
    const [{ GI }, { ustawPlanOka }, { SLONCE_TARASU }] = await Promise.all([import('../../3d/ringStocznia/odbiciaRingu.js'), import('../../3d/ringStocznia/miejscePlanu.js'), import('../../3d/ringStocznia/cienTarasu21.js')]);
    const o = this.odbicia = { swiatlo: odbicia, ustawPlanOka, slonceTarasu: SLONCE_TARASU.value, u: rozwiniecie21(this.uklad.droga.orbita), gotowe: false, nowe: true, brama() { GI.gi.value = o.gotowe && o.nowe ? 1 : 0; } };
    const ustaw = (v) => { o.nowe = v === 'nowe'; o.brama(); };
    ustaw(R.dodaj({ ...PRZELACZNIK_ODBIC_RINGU, przyZmianie: ustaw }));
  },

  // Pod kurtyną, po wyborze podejścia: kamera nie ma jeszcze pozy, a okno odbicia Słońca sięga 9 km w obie strony, więc
  // wystarczy miejsce okrętu na starcie.
  async wypieczOdbicia(ctx) {
    const o = this.odbicia;
    if (!o) return;
    const p = this.uklad.punkty.podejscia?.[ctx.przelaczniki.wartosc(PODEJSCIE_C.id)];
    if (p) {
      const c = this.uklad.srodekRingu, sun = ctx.uklad.SUN, [x, y, z] = przesuniecieSwiatla(sun.x - p.x, -sun.y - p.y);
      o.swiatlo.ustawOko(p.x - c.x, p.y - c.y, p.z, { x, y, z });
    }
    // Rozgrzewka połyka błędy śledzonej pracy, więc zgłasza je moduł. Miasto zostaje wtedy przy dawnym świetle.
    try { await o.swiatlo.wypiecz(ctx.Core3D.renderer); } catch (e) { ctx.zglos?.('światło odbite ringu: ' + e.message); return; }
    o.gotowe = true;
    o.brama();
  },

  // Oko względem środka ringu w double, z kamery i ze Słońca tej klatki.
  okoOdbic(ctx, widok) {
    const { swiatlo, ustawPlanOka, slonceTarasu, u } = this.odbicia;
    if (!widok) { this.cienie?.ustawOko(); return swiatlo.ustawOko(); }
    const e = ctx.Core3D.cameraPersp.matrixWorld.elements, c = this.uklad.srodekRingu, x = e[12] - c.x, y = e[13] - c.y;
    swiatlo.ustawOko(x, y, e[14], ctx.okr3d.kierunekSlonca);
    ustawPlanOka(x, y, e[14], this.uklad.droga.orbita, u);
    slonceTarasu.copy(ctx.okr3d.kierunekSlonca);
    if (!this.cienie) return;
    const W = WIDOK_CIENI, C3 = ctx.Core3D;
    W.przod[0] = -e[8]; W.przod[1] = -e[9]; W.przod[2] = -e[10]; W.piksel = 2 / (C3.cameraPersp.projectionMatrix.elements[5] * Math.max(1, C3.height)); W.wolno = this.klatkaWolna;
    this.cienie.ustawOko(x, y, e[14], ctx.okr3d.kierunekSlonca, W);
  },

  /** `odNowa` — okręty powstają właśnie od nowa (F9). */
  podejscie(ctx, odNowa = false) {
    this.dok?.ustaw();
    this.obraz?.przesla?.restart();
    const wybrane = ctx.przelaczniki.wartosc(PODEJSCIE_C.id);
    const p = this.uklad.punkty.podejscia[wybrane];
    const k = ctx.kam;
    this.lotBrama = null;
    if (k.ring) { const rez = k.ring.rezyser ?? null; k.ring = utworzKadrRingu(this.uklad, k.ring.tryb); k.ring.rezyser = rez; zerujRezysera(rez); }
    if (wybrane === 'RONDO') return ctx.tor?.naStart(ctx.tor.trasa.siec.lad.rondo.s0);
    if (wybrane === START_KOLEI) return ctx.tor?.naStart(ctx.tor.trasa.siec.lad.start);
    if (miejsceLotu(wybrane)) {
      przelaczTryb(k, 'zablokowana');
      k.powrotT = -1;
      k.zoom = k.zoomCel = zoomStartu(k);
      return startLotu(ctx, this.uklad, wybrane, odNowa);
    }
    if (wybrane === PODEJSCIE_TORU) return ctx.tor?.naStart();     // moduł toru; przy starcie gry stawia okręt sam, gdy ma już trasę
    if (prowadzonePodejscie(k.ring, wybrane)) {
      przelaczTryb(k, 'zablokowana');
      k.powrotT = -1;
      k.zoom = k.zoomCel = zoomStartu(k);
      k.ring.start = p;
      return ctx.F.ustawGracza(p.x - ctx.u.X, p.y - ctx.u.Y, p.z, p.kurs);
    }
    // Swobodne ujęcia pokazowe zachowują własne kadry i prowadzenie wlotu G.
    przelaczTryb(k, 'wolna');
    const widok = KADRY_STOCZNI[wybrane] || this.kadryDworcow?.[wybrane] || KADR_BRAMY;
    k.az = k.azCel = Math.atan2(-Math.cos(p.kurs), Math.sin(p.kurs)) * 180 / Math.PI + widok.obrot;
    k.kat = k.katCel = widok.kat;
    k.zoom = k.zoomCel = k.viewH / widok.wysokosc;
    for (const przes of [k.przes, k.przesCel, k.ofs]) {
      const com = widok.naStanowisko ? ctx.fiz?.gracz?.d?.com : null;
      const a = (widok.wzdluz ?? 0) - (com?.[0] ?? 0), b = (widok.bok ?? 0) - (com?.[1] ?? 0);
      przes[0] = a * Math.cos(p.kurs) - b * Math.sin(p.kurs);
      przes[1] = a * Math.sin(p.kurs) + b * Math.cos(p.kurs);
      przes[2] = (this.uklad.droga?.orbita?.tunelA ? widok.nadZTunelem ?? widok.nad : widok.nad) - (com?.[2] ?? 0);
    }
    this.lotBrama = wybrane==='BRAMA' || wybrane==='SLUZA' || wybrane==='WLOTNOC'
      ? { p, widok, gotowe:false, kurs:p.kurs, start:k.az, az:k.az, kat:k.kat, nad:widok.nad, zoom:k.zoom }
      : null;
    if (k.ring) k.ring.podglad = k.ring.tryb === 'auto' && Math.abs(p.z) < 2250;
    return ctx.F.ustawGracza(p.x - ctx.u.X, p.y - ctx.u.Y, p.z, p.kurs);
  },

  akcja(id, ctx) {
    if (id !== 'scena.reset' || !this.uklad?.punkty.start || !startPrzyRingu(ctx.uklad)) return false;
    // Oba rozkazy w jednej kolejce workera. Nie zmieniamy pozy w lustrze fizyki.
    ctx.F.reset();
    this.podejscie(ctx, true);
    return true;
  },

  przedKrokiem(ctx, t) {
    // Po starcie np. na poziomie ulicy najpierw oglądamy detal. Pilot, który już
    // ruszył kamerą, zachowuje własne ujęcie również po włączeniu ciągu.
    const k = ctx.kam;
    if (k?.ring?.podglad && t?.dtGry && (t.wej?.naprzod || t.wej?.wstecz)) {
      przelaczTryb(k, 'zablokowana');
      k.zoomCel = zoomStartu(k);
    }
    if(this.lotBrama && !kadrujWlot(this.lotBrama,ctx.kam,ctx.okr3d.obrazGracza()?.rama,ctx.u))
      this.lotBrama=null;
  },

  poKamerze(ctx, t) {
    if (this.wariant !== 'C' || !this.obraz) return;
    const r = ctx.okr3d.obrazGracza()?.rama, p = r?.pos;
    if (!p) { this.obraz.U.atlas.value.z = 1e6; return; }
    const K = this.klatka, a = performance.now();
    if (t.dtK > 0) K.takt = Math.min(t.dtK * 1000, K.takt + .02);
    BUDZET_MIASTA.ms = budzetPorcji(K, a - t.teraz);
    BUDZET_MIASTA.ciagle = !!ctx.tor?.szybko();
    this.obraz.podMiastem = !!ctx.tor?.podMiastem();
    // Czas gry z chwili obrazu: statki na parkingach lewej strony, w kanale i przy bramach (te same wzory co w rdzeniu, `src/okrety-szkielet/ruchRingu/`).
    const cofnij = (1 - (t.alpha ?? 1)) * DT, Z = this.obraz.przesla?.tabor?.zegar;
    if (Number.isFinite(ctx.fiz?.czas)) { this.obraz.czasGry = ctx.fiz.czas - cofnij; if (Z) { Z.cofnij = cofnij; Z.czas = this.obraz.czasGry; } }
    this.obraz.przekroj(ctx.u.X + p[0], ctx.u.Y + p[1], p[2], t.cam.position.z, r.R, t.cam, BUDZET_MIASTA);
    const b = performance.now(), tok = !!this.obraz.przesla?.miasto.wToku();
    if (!tok && !K.wToku) K.ruch += (b - a - K.ruch) * .1;
    K.wToku = tok;
    K.koniec = b;
  },

  poRenderze(ctx) {
    if (this.port?.pierwsza) { this.port.pierwsza = false; ctx.Core3D.warmup?.track(this.wypieczPort(ctx)); }
    const K = this.klatka;
    if (!K.koniec) return;
    const reszta = performance.now() - K.koniec;
    K.koniec = 0;
    K.odchylenie += (Math.abs(reszta - K.reszta) - K.odchylenie) * .1;
    K.reszta += (reszta - K.reszta) * .1;
  },

  // Słońce widziane z nieruchomego portu. Ruch kamery nie zmienia rzutu
  // i nie wymaga ponownego wypiekania cienia architektury.
  cienPortu(ctx) {
    const d = this.dok, sun = ctx.uklad?.SUN;
    if (!d?.kierunek || !sun) return;
    // R01 stoi przy Ziemi. Zmiana elewacji na kadłubie nad Merkurym lub Luną nie obraca Słońca w tym porcie.
    const v = przesuniecieSwiatla(sun.x - d.p.x, -sun.y - d.p.y, d.przesuniecie, 0);
    d.kierunek.set(v[0], v[1], v[2]).normalize();
    d.model?.material?.aktualizujCienTN?.(d.kierunek);
  },

  przedRenderem(ctx) {
    const widok = this.wlaczona && this.wariant === 'C' && this.obraz?.grupa?.visible;
    this.nrKlatki++;
    this.kanal?.(widok ? ctx.Core3D.cameraPersp : null, this.uklad);
    if (this.odbicia) this.okoOdbic(ctx, widok);
    if (this.port) this.okoPortu(ctx, widok);
    const d = this.dok, p = ctx.okr3d.obrazGracza()?.rama.pos;
    klatkaPolaRingu(widok ? ctx.Core3D.cameraPersp : null, p ? d?.mnoznik : 1, p ? ctx.u.X + p[0] : 0, p ? ctx.u.Y + p[1] : 0, p ? p[2] : 0);
    if (!d) return;
    if (!widok) return d.ustaw();
    if(d.model?.visible) this.cienPortu(ctx);
    if (!p) return d.ustaw();
    if(oswietlWlot(this.uklad,d,ctx.Core3D.cameraPersp,ctx.u.X+p[0],ctx.u.Y+p[1],p[2],
      this.obraz.przesla,ctx.fiz?.gracz?.model?.bodies?.[0]?.vel)) return;
    if(!d.model?.visible) return d.ustaw();
    oswietlPochylnie(d, ctx.Core3D.cameraPersp, ctx.u.X + p[0], ctx.u.Y + p[1], p[2]);
  },

  hak() {
    const m = this;
    return {
      stan: () => {
        const u = m.uklad;
        return {
          wlaczona: m.wlaczona, wariant: m.wariant, n: u ? u.n : 0, luk: u ? u.luk : null, okno: u ? u.okno : null, wymiary: u ? u.wymiary : null,
          przekroj: u ? u.przekroj : null, punkty: u ? u.punkty : null, komorki: u ? u.komorki : null,
          poczatek: u ? u.poczatek : null, srodekRingu: u ? u.srodekRingu : null, rim: u ? u.rim : null,
          orbita: u?.droga?.orbita ?? null,
          obraz: m.obraz ? { ...m.obraz.stats } : null
        };
      },
      pokaz(wl = true, ktora = null) {
        if (!wl && !ktora) m.dok?.ustaw();
        return m.obraz ? m.obraz.pokaz(wl, ktora) : false;
      },
      /** Narzędzia pomiaru: przebudowa list miasta ringu 21 w porcjach (domyślnie) albo naraz. */
      porcje(wl = true) {
        if (m.obraz) m.obraz.porcjeMiasta = !!wl;
        return !!m.obraz?.porcjeMiasta;
      },
      /** Narzędzia: cienie Słońca (`cienSlonca21.js`; `scripts/webgpu/ring21-cienie.mjs`). */
      cienie: () => m.cienie,
      /** Narzędzia: cienie portu (`cienPortu21.js`): kaskady, rzucający, liczby. */
      port: () => m.port,
      /** Narzędzia: miasto ringu 21 (`metropolia21.js` — `stan`, `lod.wymus`, `lod.oko`, `lod.progi`). */
      miasto: () => m.obraz?.przesla?.miasto ?? null,
      /** Narzędzia i obraz toru: lewa strona ringu (`src/3d/lewa21/lewaStrona.js` — `stan`, `kolej(true)`, `cien`). */
      lewa: () => m.obraz?.przesla?.lewa ?? null
    };
  }
};
