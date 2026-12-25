// NOWA GRA — MODUŁ TORU SZYBKIEGO RUCHU na ringu Terra Novy (reguła `tor-ringu`, umowa docs/nowa-gra/KONTRAKT-tor-w-grze.md).
//
// KLEJ STRONY: przełącznik F2 „Tor szybkiego ruchu” (`stanToru.js`, czyta go też moduł stoczni, bo robi przerwę w mieście) → trasa
// do rdzenia (rozkaz `tor`, `src/okrety-szkielet/naped/tor.js`) → obraz `src/3d/tor21/` (import dynamiczny: wyłączony tor nic nie
// wczytuje) → kamera (`kadrToru.js`, prowadzi ją `kadrRingu.js`) → napisy przejazdu. Na liście `MODULY_GRY` stoi PO stoczni (bierze
// z niej ring i grupę sceny), przed rozmyciem ruchu. Stan jazdy to zawsze migawka `fiz.torStan`, nic nie liczy się tu drugi raz.
// Hak narzędzi `window.__gra.tor`: stan(), jedz(), przerwij(), start(), przestaw(przęsło), trasa().
import { S_POWROTU, naObwodzie, naPowrocie, utworzTrase21 } from '../../game/tor21/trasa21.js';
import { rozjazdyWlaczone, utworzRozjazd } from './rozjazd.js';
import { daneToru } from '../../okrety-szkielet/naped/tor.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { modulStoczni } from '../stocznia/modul.js';
import { startPrzyRingu } from '../stocznia/stanStoczni.js';
import { przelaczTryb } from '../kamera.js';
import { zerujKadrObwodu } from './kadrObwodu.js';
import { KAMERA_TORU, kadrStartuToru, utworzKadrToru } from './kadrToru.js';
import { kadlubOkretu, wybierzPlatforme } from './platforma.js';
import { PRZELACZNIK_PEDU, SILA_PEDU, krokPedu, migawkaToru, utworzPed } from './pedToru.js';
import { opisKolei } from './opisKolei.js';
import { utworzPanelKolei } from './panelKolei.js';
import { pilnujStrefy, utworzStrefyToru } from './strefyToru.js';
import { PODEJSCIE_TORU, PRZELACZNIK_REPUTACJI, PRZESLO_STARTU, klientKolei, opisJazdy, torWlaczony, zblizenieDoku } from './stanToru.js';

const DEG = Math.PI / 180, OPIS_MS = 100;
/** Opis zestawu jest potrzebny przed rozkazem trasy: z niego wynika, jak nisko leży okręt. Same siatki wczytują się po starcie. */
const opisZestawu = async () => (await fetch(new URL('../../../assets/terra-nova/tor21/tor21.json', import.meta.url))).json();
/** Przęsło oka, od którego kanał i miasto B znowu się liczą: pięć przęseł przed nawą, przy ok. 20 km/s. */
const PRZESLO_KANALU = 968;

/** Napis przejazdu. Na platformie okręt nigdzie sam nie poleci, więc lista „CELE PODRÓŻY” znika i odsłania drogę (`body.na-torze`). */
function napisy(doc) {
  const el = doc.createElement('div');
  el.id = 'tor-napis';
  const o = '0 0 3px #000,0 1px 2px #000,1px 0 2px #000,-1px 0 2px #000,0 -1px 2px #000,0 0 10px #000a';
  el.innerHTML = `<style>#tor-napis{position:fixed;left:50%;top:22px;transform:translateX(-50%);z-index:20;pointer-events:none;text-align:center;white-space:pre;color:#eef4f7;text-shadow:${o};font:500 clamp(15px,1.75vh,26px) ui-sans-serif,"Segoe UI",sans-serif;letter-spacing:.04em}#tor-napis small{display:block;margin-top:5px;font-size:.72em;color:#b9d7de}#tor-napis:empty,body.bez-hud #tor-napis,body.na-torze #naped-panel{display:none}</style><span></span><small></small>`;
  doc.body.appendChild(el);
  return { el, stan: el.querySelector('span'), klawisze: el.querySelector('small') };
}

export const modulToru = {
  nazwa: 'tor',
  ctx: null, trasa: null, obraz: null, kadr: null,

  async start(ctx) {
    this.ctx = ctx;
    this.trasa = this.obraz = this.kadr = this.napis = this.plyta = null;
    this.gotowe = this.zlecone = this.bryly = false; this.panel = null; this.goscie = [];
    this.ped = utworzPed(); this.pedObraz = null;
    this.napisT = -1e9; this.kursP = NaN;
    const uklad = modulStoczni.uklad, orbita = uklad?.droga?.orbita, grupa = modulStoczni.obraz?.grupa;
    if (!torWlaczony(ctx.przelaczniki) || !orbita?.przerwa || !grupa) return;
    const plyta = this.plyta = wybierzPlatforme(await opisZestawu(), kadlubOkretu(ctx.fiz.gracz?.d));
    const rozjazdy = this.rozjazdy = rozjazdyWlaczone(ctx.przelaczniki);
    const T = this.trasa = utworzTrase21(orbita, { start: PRZESLO_STARTU, rozjazdy }), S = uklad.srodekRingu, p = T.poza(T.sStart, 0, 0, {});
    this.srodek = S;
    this.miejsce = { x: S.x + p.x, y: S.y + p.y };
    this.rama = { x: 0, y: 0, z: 0, kurs: 0, kat: 0 };
    this.widok = { przod: null, fov: 50, aspect: 1, wiersze: 1080 };
    this.opis = { stan: '', klawisze: '' };
    this.kadr = uklad.kadrToru = utworzKadrToru(T, plyta);
    if (ctx.kam.ring) ctx.kam.ring.tor = this.kadr;
    this.strefy = utworzStrefyToru();
    this.kadr.ped = this.ped; this.najblizej = this.kadr.najblizej;
    const silaPedu = (v) => { this.ped.sila = SILA_PEDU[v] ?? 1; }, Pr = ctx.przelaczniki;
    if (Pr?.dodaj && !Pr.ma?.(PRZELACZNIK_PEDU.id)) silaPedu(Pr.dodaj({ ...PRZELACZNIK_PEDU, przyZmianie: silaPedu }));
    ctx.tor = this;

    const w = await this.rozkaz('trasa', this.daneTrasy(orbita, PRZESLO_STARTU));
    this.rozjazd = utworzRozjazd(T, (k) => this.rozkaz('kierunek', k), this.strefy[1]);
    if (!w?.ok) { ctx.zglos?.(`tor: ${w?.powod ?? 'rdzeń nie przyjął trasy'}`); ctx.tor = null; return; }
    this.czasJazdy = { A: w.czas, petla: T.obwod ? T.czasPrzejazdu(1 / 60, 'prosto') : w.czas, B: T.powrot ? T.czasPrzejazdu(1 / 60, 'prosto', S_POWROTU) : w.czas };
    // Kto zamawia platformę: rodzaj okrętu i reputacja u Terra Novy (dziś z przełącznika próby).
    const R = ctx.przelaczniki, d = ctx.fiz.gracz?.d, klasa = MODELE_SZKIELETU[d?.klucz]?.klasa;
    const klient = (v) => { this.klient = klientKolei(klasa, v); return this.rozkaz('gracz', this.klient); };
    this.okret = d?.nazwa ?? '';
    await klient(R.dodaj && !R.ma(PRZELACZNIK_REPUTACJI.id) ? R.dodaj({ ...PRZELACZNIK_REPUTACJI, przyZmianie: klient }) : PRZELACZNIK_REPUTACJI.domyslna);
    // Miejsce startu ustawia stocznia z listy; „Platforma” stawia okręt od razu na torze. Gra zaczęta przy innej planecie zostawia okręt tam.
    const lista = 'podejscieC';
    if (startPrzyRingu(ctx.uklad) && (!R.ma(lista) || R.wartosc(lista) === PODEJSCIE_TORU)) await this.naStart();

    const [{ wczytajTor21 }, { WARIANT_INSTANCJI }, { utworzPedObraz }, { SWIATLO_KADLUBA }] = await Promise.all([import('../../3d/tor21/tor21.js'), import('../../3d/rozgrzewka.js'), import('../../3d/tor21/pedObraz21.js'), import('../../3d/okretySzkielet/swiatloKadluba.js')]);
    const slonce = ctx.uklad.SUN;
    const obraz = await wczytajTor21({ trasa: utworzTrase21(orbita, { rozjazdy }), uklad, slonce: modulStoczni.obraz.U.slonce, platforma: plyta, tarcza: { x: slonce.x, y: -slonce.y } });
    for (const m of obraz.siatki) grupa.add(m);
    grupa.updateMatrixWorld(true);
    this.obraz = obraz;
    const gotowe = () => { this.gotowe = true; };
    this.uruchomPed(utworzPedObraz({ r: orbita.r, polowa: plyta.polowa ?? 925, szer: ctx.fiz.gracz?.d.obrys?.y1 ?? 300 }), SWIATLO_KADLUBA, WARIANT_INSTANCJI);
    ctx.Core3D.warmup.add({ name: 'tor szybkiego ruchu', objects: () => obraz.siatki, ortho: false, variant: WARIANT_INSTANCJI }).promise.then(gotowe, gotowe);
    if (typeof document !== 'undefined') { this.napis = napisy(document); pilnujStrefy(this.strefy[0], this.napis.el); this.panel = utworzPanelKolei(document, (co) => this.stacja(co)); }
  },

  daneTrasy(orbita, start) { return daneToru(orbita, this.srodek, this.ctx.u, start, this.plyta.nad, this.rozjazdy, { pod: this.plyta.pod, pol: this.plyta.polowa ?? 925 }); },

  akcja(id) {
    if (id !== 'tor.zamow' || !this.trasa) return false;
    const k = this.ctx.fiz.torStan?.kolejka;
    if (!k || !(k.blisko || k.faza)) return false;
    this.stacja(k.faza ? 'rezygnuj' : 'zamow');
    return true;
  },
  /** Przycisk panelu albo klawisz U: odmowę rdzenia pokazuje napis przy celowniku. */
  stacja(co) {
    const dane = co === 'zamow' ? this.klient : co === 'kierunek' ? (this.ctx.fiz.torStan?.wybor === 'zjazd' ? 'prosto' : 'zjazd') : undefined;
    return this.rozkaz(co, dane).then((w) => { if (w && !w.ok) this.ctx.komunikatWalki?.(`KOLEJ RINGU: ${String(w.powod).toUpperCase()}`, 'poza'); return w; });
  },

  /** Smugi, iskry, fala refrakcji i światła pędu. Grupa stoi obok ringu, nie w nim: rzeczy ringu rozmywa post. */
  uruchomPed(O, kadlub, wariant) {
    const { ctx } = this, C = ctx.Core3D;
    C.scene.add(O.grupa);
    this.pedObraz = O; this.pedGotowy = false;
    this.kadlub = { U: kadlub, od: kadlub.swiatlaOd.value, prog: kadlub.swiatlaProg.value, wl: false };
    C.addFxStep({ name: 'pęd na torze', lights: (f) => { if (this.pedGotowy && ctx.fiz.torStan?.trzyma) O.swiatla(f.grid); }, update: () => { if (O.czynny) C.setDistortLayerActive(true); } });
    const w = [C.warmup.add({ name: 'pęd na torze: smugi', objects: () => [O.siatka], ortho: false, variant: wariant }).promise, C.warmup.add({ name: 'pęd na torze: fala (DIST)', objects: () => [O.fale.siatki[0]], ortho: false }).promise];
    const gotowe = () => { this.pedGotowy = true; };
    Promise.all(w).then(gotowe, gotowe);
  },

  /** Obraz pędu na tę klatkę. `q` — rama platformy względem środka ringu. */
  klatkaPedu(ctx, t, st) {
    const O = this.pedObraz, P = this.ped, T = this.trasa, c = t.cam;
    // Mały okręt ma oko tuż nad szynami: to samo światło zalewałoby pół kadru.
    const sila = P.sila * (.4 + .6 * Math.min(1, (this.plyta.polowa ?? 925) / 925));
    this.obraz.ped(P, sila);
    const R = ctx.rozmycieRuchu, v = st?.trzyma ? st.v : 0;
    if (R) R.mnoznik = migawkaToru(v, this.obraz.stan.klatka ?? 1 / 60, T.o.krok, v / 120 * R.sila, P.ped * P.sila);
    if (!O) return;
    const jest = !!st?.trzyma && P.sila > 0 && (naObwodzie(st.s) || !(T.sRingu(st.s) > T.sB - 1500)), q = this.osPedu ??= { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 };
    q.x = this.rama.x + this.srodek.x; q.y = this.rama.y + this.srodek.y; q.z = this.rama.z - this.plyta.pod; q.kurs = this.rama.kurs; q.kat = naObwodzie(st?.s) || naPowrocie(st?.s) ? this.rama.kat : 0; q.przechyl = this.rama.przechyl || 0;
    O.klatka(q, P, jest ? sila : 0, c, this.widok.wiersze, this.pedGotowy);
    // Kadłub czyta siatkę świateł zwykle tylko w cieniu planety. W pędzie próg idzie ponad pełne Słońce, żeby było na nim widać mijane lampy.
    const K = this.kadlub, wl = jest && P.ped + P.pchniecie + P.hamulec > .02;
    if (wl !== K.wl) { K.wl = wl; K.U.swiatlaOd.value = wl ? 4 : K.od; K.U.swiatlaProg.value = wl ? 8 : K.prog; }
  },

  rozkaz(nazwa, dane) { return this.ctx.F.zdalna.rozkaz('tor', nazwa, dane); },

  /** Okręt na platformie w miejscu startu, kamera w kadrze toru od pierwszej klatki po przestawieniu. */
  naStart() {
    const { ctx } = this, k = ctx.kam;
    przelaczTryb(k, 'zablokowana');
    k.powrotT = -1; zerujKadrObwodu(this.kadr.obwod);
    k.zoom = k.zoomCel = k.viewH / kadrStartuToru(this.plyta.dl);
    this.kadr.najblizej = this.najblizej;
    // `czeka`: kamera wskakuje w kadr dopiero, gdy rdzeń trzyma okręt na torze. Sama pozycja jest o klatkę wcześniej i kadr dojeżdżałby na oczach gracza.
    this.miejsce.czeka = true;
    if (k.ring) { k.ring.podglad = false; k.ring.start = this.miejsce; }
    return this.rozkaz('start').then((w) => {
      if (!w?.ok) { this.miejsce.czeka = false; ctx.komunikatWalki?.(`TOR: ${String(w?.powod ?? 'brak odpowiedzi').toUpperCase()}`, 'poza'); return w; }
      // skok pozy: obraz bez interpolacji ze starego miejsca
      const o = ctx.okr3d.obrazGracza();
      if (o) { o.zapisz(); o.zapisz(); }
      return w;
    });
  },

  /**
   * Dla miasta ringu (`modulStoczni.poKamerze`): jego listy powstają porcjami, gdy platforma jedzie, także wolno: przy starcie z wyrzutni
   * i na rampie okręt mija kanał w dwie sekundy i naraz szłyby co kilka klatek. Trwa, dopóki rdzeń zdaje platformę (4 s po puszczeniu).
   * Na postoju i po F9 lista idzie naraz: oko jest wtedy nagle gdzie indziej.
   */
  szybko() {
    const st = this.ctx.fiz.torStan;
    return !!st?.stan && st.v > 0;
  },
  /** Oko w szybkim tunelu: miasta i kanału stamtąd nie widać. Wracają, zanim nawa otworzy się studniami na kanał. */
  podMiastem() {
    const T = this.trasa, E = this.obraz?.rozklad.oko;
    return !!E?.wTunelu && this.ctx.fiz.torStan?.trzyma === true && E.s > T.sB + 1500 && E.s < PRZESLO_KANALU * T.o.krok;
  },
  /** Okręt od portalu do otworu rampy: bez pyłu kosmicznego. */
  podDachem() {
    const T = this.trasa, st = this.ctx.fiz.torStan, s = st?.trzyma ? T.sRingu(st.s) : 0;
    return s > T.sB - 12000 && s < T.sRampy + 8500;
  },

  jazda(nazwa) {
    if (this.zlecone) return;
    this.zlecone = true;
    const koniec = () => { this.zlecone = false; };
    this.rozkaz(nazwa).then(koniec, koniec);
  },

  przedKrokiem(ctx, t) {
    const st = this.trasa && ctx.fiz.torStan;
    this.rozjazd?.krok(st, t.dtGry || 0, !!t.wej.bokP);
    if (this.trasa) krokPedu(this.ped, st, this.trasa, t.dtGry, ctx.kam.tryb === 'wolna');
    if (!st?.trzyma || !t.dtGry) return;
    const k = st.kolejka;      // z postoju tuż przed zwrotnicą rusza dopiero, gdy iglica stoi, a w wyrzutni, gdy droga jest wolna
    if (t.wej.naprzod) { if ((st.stan === 'czeka' || st.hamuje) && !this.rozjazd?.stan.czekaj && (!k?.faza || k.droga && (k.faza === 'gotowy' || k.faza === 'stoi'))) this.jazda('jedz'); }
    else if (t.wej.wstecz && st.stan === 'jedzie' && !st.hamuje) this.jazda('przerwij');
  },

  poKrokuFizyki(ctx) {
    if (!this.trasa) return;
    const st = ctx.fiz.torStan;
    this.kadr.trzyma = !!st?.trzyma; this.kadr.uchwyt = st?.uchwyt ?? 1; this.kadr.droga = st?.trzyma ? st.s : NaN;      // z migawki po fizyce, także w pauzie
    if (!this.miejsce.czeka) zblizenieDoku(this.kadr, this.najblizej, KAMERA_TORU.najblizej, DT);
    if (st?.trzyma) this.miejsce.czeka = false;
  },

  poKamerze(ctx, t) {
    const O = this.obraz;
    if (!O) return;
    const st = ctx.fiz.torStan, c = t.cam, W = this.widok, cofnij = (1 - t.alpha) * DT, czas = ctx.fiz.czas - cofnij;
    if (!this.bryly && ctx.rozmycieRuchu) {
      this.bryly = true;
      ctx.rozmycieRuchu.bryly.add((R) => O.bryly(R, ctx.fiz.torStan?.pusta?.v ?? ctx.fiz.torStan?.v ?? 0));
    }
    if (st?.trzyma) this.platforma(ctx, st, cofnij); else if (st?.pusta) this.odjezdza(st.pusta, cofnij); else if (st?.kolejka?.plyta) this.pusta(st.kolejka.plyta, cofnij); else O.gracz(null);
    this.statkiKolejki(st?.kolejka?.statki, cofnij);
    if (st?.trzyma) this.zaPlatforma(ctx.kam); else this.kursP = NaN;
    O.pojazdy(czas); this.rozjazd?.klatka(O);
    W.przod = c.przod; W.fov = c.fov; W.aspect = c.aspect; W.wiersze = ctx.okno.H * (ctx.Core3D.pxScale || 1);
    this.klatkaPedu(ctx, t, st);
    O.pozycja(c.position, czas, this.gotowe, W);
  },

  /** Pusta platforma gracza, która podjeżdża do wyrzutni albo z niej odjeżdża: poza prosto z rdzenia, cofnięta do chwili obrazu. */
  pusta([s, y, z, kat, v], cofnij) {
    const q = this.trasa.poza(s - v * cofnij, y, 0, this.rama, true);
    q.z = z - v * Math.sin(kat) * cofnij; q.kat = kat;
    this.obraz.gracz(s - v * cofnij, 0, q, Math.abs(v) > 1, null, true, true);
  },
  /** Pusta platforma po puszczeniu okrętu: za Koroną zjeżdża szyną pod dno kanału, na końcu obwodu staje przed Bramą. */
  odjezdza({ s, v, uchwyt }, cofnij) {
    const q = this.trasa.pozaPustej(s -= v * cofnij, this.plyta.pod, this.rama);
    this.obraz.gracz(s, uchwyt, q, v > 1, v, false, true);
  },
  /** Statki kolejki na pasie głównym jako goście rozkładu toru: droga i pochylenie w osiach ringu, `zwrot` −1 na stacji w mieście B. */
  statkiKolejki(lista, cofnij) {
    const G = this.obraz.rozklad.goscie, n = lista?.length ?? 0;
    G.length = n;
    for (let i = 0; i < n; i++) {
      const [rodzaj, s, y, z, kat, v] = lista[i], g = G[i] = this.goscie[i] ??= { rodzaj: '', s: 0, y: 0, z: 0, kat: 0, v: 0, zwrot: 1, swieci: false, pusta: false }, zw = naPowrocie(s) ? -1 : 1;
      g.pusta = rodzaj === 'pusta'; g.rodzaj = g.pusta ? this.plyta.id.slice(10) : rodzaj; g.zwrot = zw; g.s = this.trasa.sRingu(s - v * cofnij); g.y = y; g.z = z - v * Math.sin(kat) * cofnij; g.kat = zw * kat; g.v = v; g.swieci = Math.abs(v) > 1;
    }
  },

  /** Platforma w ramie okrętu z tej klatki obrazu. */
  platforma(ctx, st, cofnij) {
    const { rama: q, srodek: S } = this, o = this.trasa.o, luk = naObwodzie(st.s), wraca = naPowrocie(st.s);
    const og = ctx.okr3d.obrazGracza();
    if (!og?.okret) return this.obraz.gracz(null);
    // na wysokości `nad` od osi toru leży początek modelu, nie środek masy, a platforma tyle od niego, ile dzieli je w zestawie
    const pos = og.rama.pos, R = og.rama.R, com = og.okret.d.com, P = this.plyta, a = com[0], b = com[1], c = com[2] + P.nad - P.pod;
    q.x = pos[0] - R[0] * a - R[1] * b - R[2] * c + ctx.u.X - S.x;
    q.y = pos[1] - R[3] * a - R[4] * b - R[5] * c + ctx.u.Y - S.y;
    q.z = pos[2] - R[6] * a - R[7] * b - R[8] * c;
    q.kurs = Math.atan2(R[3], R[0]); q.kat = Math.asin(Math.max(-1, Math.min(1, R[6]))); q.przechyl = luk || wraca ? Math.atan2(R[7], R[8]) : 0;
    let s = st.s - st.v * cofnij;
    if (!luk) { const T = this.trasa, r0 = T.sRingu(st.s); s = (o.kat - Math.atan2(q.y, q.x)) * o.r; s += o.obwod * Math.round((r0 - s) / o.obwod); if (wraca) s = S_POWROTU + T.sKorony - s; }
    this.kurs = q.kurs;
    this.obraz.gracz(s, st.uchwyt, q, true, st.v, this.rozjazd?.priorytet(st) ?? true);
  },

  /** Wolna kamera (Alt) na platformie obraca się razem z torem: przejazd to 14° łuku, więc inaczej oko wyjechałoby bokiem przez ścianę. */
  zaPlatforma(k) {
    const d = this.kurs - this.kursP;
    this.kursP = this.kurs;
    if (k.tryb !== 'wolna' || !Number.isFinite(d)) return;
    const o = Math.atan2(Math.sin(d), Math.cos(d)), c = Math.cos(o), s = Math.sin(o);
    if (Math.abs(o) > .1) return;      // przestawienie na start, nie jazda
    k.az += o / DEG; k.azCel += o / DEG;
    for (let i = 0; i < 2; i++) { const p = i ? k.przes : k.przesCel, x = p[0]; p[0] = x * c - p[1] * s; p[1] = x * s + p[1] * c; }
  },

  poRenderze(ctx, t) {
    if (!this.napis || t.teraz - this.napisT < OPIS_MS) return;
    this.napisT = t.teraz;
    const st = ctx.fiz.torStan, zas = ctx.fiz.gracz?.shipPower?.state ?? null;
    this.panel.ustaw(this.opisStacji(st));
    document.body.classList.toggle('na-torze', !!st?.trzyma);
    // na stacji mówi panel, w drodze napis przejazdu
    const w = opisJazdy(this.panel.widoczny ? null : st, this.trasa, this.opis, zas, this.rozjazd.zmienny()), N = this.napis;
    if (N.stan.textContent !== w.stan) N.stan.textContent = w.stan;
    if (N.klawisze.textContent !== w.klawisze) N.klawisze.textContent = w.klawisze;
  },

  opisStacji(st) {
    const k = st?.kolejka, wybor = this.trasa?.obwod && k?.stacja !== 'B' ? (st?.trzyma ? st.wybor : 'zjazd') : null;      // z Palma Nova jest jedna droga
    return opisKolei(k, { okret: this.okret, platforma: this.plyta.id, wojskowy: !!this.klient?.wojskowy, czasJazdy: this.czasJazdy[wybor === 'prosto' ? 'petla' : k?.stacja ?? 'A'], wybor });
  },

  liniaHud(ctx) {
    if (!this.trasa) return '';
    const w = opisJazdy(ctx.fiz.torStan, this.trasa, { stan: '', klawisze: '' });
    return w.stan && `TOR: ${w.stan}`;
  },

  hak(ctx) {
    const m = this;
    return {
      stan: () => (m.trasa ? { ...(ctx.fiz.torStan ?? { stan: null }), zasilanie: ctx.fiz.gracz?.shipPower?.state ?? null, gotowe: m.gotowe, obraz: m.obraz && { ...m.obraz.stan }, ped: { ped: m.ped.ped, ladunek: m.ped.ladunek, pchniecie: m.ped.pchniecie, hamulec: m.ped.hamulec, fov: m.ped.kadr.fov, cofniecie: m.ped.kadr.cofniecie, migawka: ctx.rozmycieRuchu?.mnoznik ?? 1 }, odcinek: ctx.fiz.torStan ? m.trasa.przeslo(ctx.fiz.torStan.s) : null, napis: { ...m.opis } } : null),
      trasa: () => m.trasa && { sStart: m.trasa.sStart, sB: m.trasa.sB, sRampy: m.trasa.sRampy, sKorony: m.trasa.sKorony, sPustych: m.trasa.sPustych, sRozjazdu: m.trasa.obwod ? m.trasa.sRozjazdu : null, powrot: m.trasa.powrot && { s0: S_POWROTU, wMostu: m.trasa.powrot.wMostu, wPasa: m.trasa.powrot.wPasa, koniec: m.trasa.powrot.koniec }, krok: m.trasa.o.krok, r: m.trasa.o.r, kat: m.trasa.o.kat, srodek: { ...m.srodek } },
      start: () => m.naStart(), jedz: () => m.rozkaz('jedz'), kierunek: (k) => m.rozkaz('kierunek', k), rozjazd: () => ({ ...m.rozjazd?.stan }), przerwij: () => m.rozkaz('przerwij'),
      zamow: () => m.stacja('zamow'), rezygnuj: () => m.stacja('rezygnuj'), panel: () => m.opisStacji(ctx.fiz.torStan),
      /** Platforma czeka w dowolnym przęśle: zrzuty na postoju, bez jazdy od początku. */
      async przestaw(n = PRZESLO_STARTU) {
        const { o } = m.trasa, p = utworzTrase21(o, { start: n, rozjazdy: m.rozjazdy }), w = p.poza(p.sStart, 0, 0, {});
        await m.rozkaz('trasa', null);
        await m.rozkaz('trasa', m.daneTrasy(o, n)); await m.rozkaz('gracz', m.klient);
        m.miejsce = { x: m.srodek.x + w.x, y: m.srodek.y + w.y };
        return m.naStart();
      },
      wnetrze: () => m.obraz, wnetrzePedu: () => ({ stan: m.ped, obraz: m.pedObraz })
    };
  }
};
