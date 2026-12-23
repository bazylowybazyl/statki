// NOWA GRA — MODUŁ TORU SZYBKIEGO RUCHU na ringu Terra Novy (reguła `tor-ringu`, umowa docs/nowa-gra/KONTRAKT-tor-w-grze.md).
//
// KLEJ STRONY: przełącznik F2 „Tor szybkiego ruchu” (`stanToru.js`, czyta go też moduł stoczni, bo robi przerwę w mieście) → trasa
// do rdzenia (rozkaz `tor`, `src/okrety-szkielet/naped/tor.js`) → obraz `src/3d/tor21/` (import dynamiczny: wyłączony tor nic nie
// wczytuje) → kamera (`kadrToru.js`, prowadzi ją `kadrRingu.js`) → napisy przejazdu. Na liście `MODULY_GRY` stoi PO stoczni (bierze
// z niej ring i grupę sceny), przed rozmyciem ruchu. Stan jazdy to zawsze migawka `fiz.torStan`, nic nie liczy się tu drugi raz.
// Hak narzędzi `window.__gra.tor`: stan(), jedz(), przerwij(), start(), przestaw(przęsło), trasa().
import { naObwodzie, utworzTrase21 } from '../../game/tor21/trasa21.js';
import { rozjazdyWlaczone, utworzRozjazd } from './rozjazd.js';
import { daneToru } from '../../okrety-szkielet/naped/tor.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { modulStoczni } from '../stocznia/modul.js';
import { przelaczTryb } from '../kamera.js';
import { zerujKadrObwodu } from './kadrObwodu.js';
import { kadrStartuToru, utworzKadrToru } from './kadrToru.js';
import { kadlubOkretu, wybierzPlatforme } from './platforma.js';
import { PRZELACZNIK_PEDU, SILA_PEDU, krokPedu, migawkaToru, utworzPed } from './pedToru.js';
import { PODEJSCIE_TORU, PRZESLO_STARTU, opisJazdy, torWlaczony } from './stanToru.js';

const DEG = Math.PI / 180, OPIS_MS = 100;
/** Żar dzwonów głównych na platformie: silniki okrętu nie pracują, ale mają świecić jak na obrazach koncepcji, bez długiej strugi. */
const ZAR_NA_TORZE = .55;
/** Opis zestawu jest potrzebny przed rozkazem trasy: z niego wynika, jak nisko leży okręt. Same siatki wczytują się po starcie. */
const opisZestawu = async () => (await fetch(new URL('../../../assets/terra-nova/tor21/tor21.json', import.meta.url))).json();
/** Przęsło oka, od którego kanał i miasto B znowu się liczą: pięć przęseł przed nawą, przy ok. 20 km/s. */
const PRZESLO_KANALU = 968;
/** Nastawy połysku kadłuba (`SWIATLO_KADLUBA`), które słabną na przechylonym torze, i o ile przy 90°. */
const POLYSK = [['envOdb', .72], ['sufitPolysku', .74], ['sufitKrawedzi', .6]];

function napisy(doc) {
  const el = doc.createElement('div');
  el.id = 'tor-napis';
  const o = '0 0 3px #000,0 1px 2px #000,1px 0 2px #000,-1px 0 2px #000,0 -1px 2px #000,0 0 10px #000a';
  el.innerHTML = `<style>#tor-napis{position:fixed;left:50%;top:22px;transform:translateX(-50%);z-index:20;pointer-events:none;text-align:center;white-space:pre;color:#eef4f7;text-shadow:${o};font:500 clamp(15px,1.75vh,26px) ui-sans-serif,"Segoe UI",sans-serif;letter-spacing:.04em}#tor-napis small{display:block;margin-top:5px;font-size:.72em;color:#b9d7de}#tor-napis:empty,body.bez-hud #tor-napis{display:none}</style><span></span><small></small>`;
  doc.body.appendChild(el);
  return { stan: el.querySelector('span'), klawisze: el.querySelector('small') };
}

export const modulToru = {
  nazwa: 'tor',
  ctx: null, trasa: null, obraz: null, kadr: null,

  async start(ctx) {
    this.ctx = ctx;
    this.trasa = this.obraz = this.kadr = this.napis = this.plyta = null;
    this.gotowe = this.zlecone = this.bryly = false;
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
    this.kadr.ped = this.ped;
    const silaPedu = (v) => { this.ped.sila = SILA_PEDU[v] ?? 1; }, Pr = ctx.przelaczniki;
    if (Pr?.dodaj && !Pr.ma?.(PRZELACZNIK_PEDU.id)) silaPedu(Pr.dodaj({ ...PRZELACZNIK_PEDU, przyZmianie: silaPedu }));
    ctx.tor = this;

    const w = await this.rozkaz('trasa', daneToru(orbita, S, ctx.u, PRZESLO_STARTU, plyta.nad, rozjazdy));
    this.rozjazd = utworzRozjazd(ctx.przelaczniki, T, (k) => this.rozkaz('kierunek', k), (v) => this.rozkaz('priorytet', v));
    if (!w?.ok) { ctx.zglos?.(`tor: ${w?.powod ?? 'rdzeń nie przyjął trasy'}`); ctx.tor = null; return; }
    // Włączony tor zaczyna na platformie. Lista „miejsce startu” zostaje i przestawia okręt od razu.
    const R = ctx.przelaczniki, lista = 'podejscieC';
    if (R.ma(lista) && !R.nadpisana(lista) && R.wartosc(lista) !== PODEJSCIE_TORU) R.ustaw(lista, PODEJSCIE_TORU);
    else if (!R.ma(lista) || R.wartosc(lista) === PODEJSCIE_TORU) await this.naStart();

    const [{ wczytajTor21 }, { WARIANT_INSTANCJI }, { utworzPedObraz }, { SWIATLO_KADLUBA }] = await Promise.all([import('../../3d/tor21/tor21.js'), import('../../3d/rozgrzewka.js'), import('../../3d/tor21/pedObraz21.js'), import('../../3d/okretySzkielet/swiatloKadluba.js')]);
    const slonce = ctx.uklad.SUN;
    const obraz = await wczytajTor21({ trasa: utworzTrase21(orbita, { rozjazdy }), uklad, slonce: modulStoczni.obraz.U.slonce, platforma: plyta, tarcza: { x: slonce.x, y: -slonce.y } });
    for (const m of obraz.siatki) grupa.add(m);
    grupa.updateMatrixWorld(true);
    this.obraz = obraz;
    const gotowe = () => { this.gotowe = true; };
    this.uruchomPed(utworzPedObraz({ r: orbita.r, polowa: plyta.polowa ?? 925, szer: ctx.fiz.gracz?.d.obrys?.y1 ?? 300 }), SWIATLO_KADLUBA, WARIANT_INSTANCJI);
    ctx.Core3D.warmup.add({ name: 'tor szybkiego ruchu', objects: () => obraz.siatki, ortho: false, variant: WARIANT_INSTANCJI }).promise.then(gotowe, gotowe);
    if (typeof document !== 'undefined') this.napis = napisy(document);
  },

  /** Smugi, iskry, fala refrakcji i światła pędu. Grupa stoi obok ringu, nie w nim: rzeczy ringu rozmywa post. */
  uruchomPed(O, kadlub, wariant) {
    const { ctx } = this, C = ctx.Core3D;
    C.scene.add(O.grupa);
    this.pedObraz = O; this.pedGotowy = false;
    this.kadlub = { U: kadlub, od: kadlub.swiatlaOd.value, prog: kadlub.swiatlaProg.value, wl: false, polozony: false, polysk: [0, 0, 0] };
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
    const jest = !!st?.trzyma && P.sila > 0 && (naObwodzie(st.s) || !(st.s > T.sB - 1500)), q = this.osPedu ??= { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 };
    q.x = this.rama.x + this.srodek.x; q.y = this.rama.y + this.srodek.y; q.z = this.rama.z - this.plyta.pod; q.kurs = this.rama.kurs; q.kat = naObwodzie(st?.s) ? this.rama.kat : 0; q.przechyl = this.rama.przechyl || 0;
    O.klatka(q, P, jest ? sila : 0, c, this.widok.wiersze, this.pedGotowy);
    // Kadłub czyta siatkę świateł zwykle tylko w cieniu planety. W pędzie próg idzie ponad pełne Słońce, żeby było na nim widać mijane lampy.
    // Na burcie pokład patrzy prosto w Słońce i odbija je w kamerę na biało, więc z przechyłem słabną odbicia otoczenia i sufit połysku.
    const Kb = this.kadlub, polozony = naObwodzie(st?.s) ? Math.abs(Math.sin(this.rama.przechyl || 0)) : 0;
    const lezy = polozony > .02;
    if (lezy || Kb.polozony) for (let i = 0; i < POLYSK.length; i++) { const w = Kb.U[POLYSK[i][0]]; if (lezy && !Kb.polozony) Kb.polysk[i] = w.value; w.value = lezy ? Kb.polysk[i] * (1 - POLYSK[i][1] * polozony) : Kb.polysk[i]; }
    Kb.polozony = lezy;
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
    const T = this.trasa, st = this.ctx.fiz.torStan;
    return !!st?.trzyma && st.s > T.sB - 12000 && st.s < T.sRampy + 8500;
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
    if (t.wej.naprzod) { if ((st.stan === 'czeka' || st.hamuje) && !this.rozjazd?.stan.czekaj) this.jazda('jedz'); }      // z postoju tuż przed zwrotnicą rusza dopiero, gdy iglica stoi
    else if (t.wej.wstecz && st.stan === 'jedzie' && !st.hamuje) this.jazda('przerwij');
  },

  poKrokuFizyki(ctx) {
    if (!this.trasa) return;
    const st = ctx.fiz.torStan, d = ctx.okr3d.dyszeGracza;
    this.kadr.trzyma = !!st?.trzyma; this.kadr.uchwyt = st?.uchwyt ?? 1; this.kadr.droga = st?.trzyma ? st.s : NaN;      // z migawki po fizyce, także w pauzie
    if (st?.trzyma) this.miejsce.czeka = false;
    // przy kopie dzwony rozżarzają się do pełna i w biegu świecą mocniej niż na postoju
    const P = this.ped, zar = Math.min(1, ZAR_NA_TORZE + P.sila * (.2 * P.ped + .45 * P.pchniecie));
    if (st?.trzyma && d && d.ciag < zar) d.ciag = zar;
  },

  poKamerze(ctx, t) {
    const O = this.obraz;
    if (!O) return;
    const st = ctx.fiz.torStan, c = t.cam, W = this.widok, cofnij = (1 - t.alpha) * DT, czas = ctx.fiz.czas - cofnij;
    if (!this.bryly && ctx.rozmycieRuchu) {
      this.bryly = true;
      ctx.rozmycieRuchu.bryly.add((R) => O.bryly(R, ctx.fiz.torStan?.v ?? 0));
    }
    if (st?.stan) this.platforma(ctx, st, cofnij); else O.gracz(null);
    if (st?.trzyma) this.zaPlatforma(ctx.kam); else this.kursP = NaN;
    O.pojazdy(czas); this.rozjazd?.klatka(O);
    W.przod = c.przod; W.fov = c.fov; W.aspect = c.aspect; W.wiersze = ctx.okno.H * (ctx.Core3D.pxScale || 1);
    this.klatkaPedu(ctx, t, st);
    O.pozycja(c.position, czas, this.gotowe, W);
  },

  /** Platforma w ramie okrętu z tej klatki obrazu. Pusta, po puszczeniu, stoi na trasie i schodzi pod dno kanału. */
  platforma(ctx, st, cofnij) {
    const { rama: q, trasa: T, srodek: S } = this, o = T.o;
    let s = st.s - st.v * cofnij;
    if (st.trzyma) {
      const og = ctx.okr3d.obrazGracza();
      if (!og?.okret) return this.obraz.gracz(null);
      // na wysokości `nad` od osi toru leży początek modelu, nie środek masy, a platforma tyle od niego, ile dzieli je w zestawie
      const pos = og.rama.pos, R = og.rama.R, com = og.okret.d.com, P = this.plyta, a = com[0], b = com[1], c = com[2] + P.nad - P.pod;
      q.x = pos[0] - R[0] * a - R[1] * b - R[2] * c + ctx.u.X - S.x;
      q.y = pos[1] - R[3] * a - R[4] * b - R[5] * c + ctx.u.Y - S.y;
      q.z = pos[2] - R[6] * a - R[7] * b - R[8] * c;
      q.kurs = Math.atan2(R[3], R[0]); q.kat = Math.asin(Math.max(-1, Math.min(1, R[6]))); q.przechyl = naObwodzie(st.s) ? Math.atan2(R[7], R[8]) : 0;
      if (!naObwodzie(st.s)) s = (o.kat - Math.atan2(q.y, q.x)) * o.r;
      if (!naObwodzie(st.s)) s += o.obwod * Math.round((st.s - s) / o.obwod);
      this.kurs = q.kurs;
    } else {
      const od = Math.max(0, Math.sqrt(st.zjazd) - cofnij * Math.sqrt(170));      // zjazd = 340 t² / 2, krok wstecz do chwili obrazu
      T.poza(s, 0, this.plyta.pod - od * od, q);
    }
    this.obraz.gracz(s, st.uchwyt, q, st.trzyma, st.v, this.rozjazd?.priorytet(st) ?? true);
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
    const w = opisJazdy(ctx.fiz.torStan, this.trasa, this.opis), N = this.napis;
    if (N.stan.textContent !== w.stan) N.stan.textContent = w.stan;
    if (N.klawisze.textContent !== w.klawisze) N.klawisze.textContent = w.klawisze;
  },

  liniaHud(ctx) {
    if (!this.trasa) return '';
    const w = opisJazdy(ctx.fiz.torStan, this.trasa, { stan: '', klawisze: '' });
    return w.stan && `TOR: ${w.stan}`;
  },

  hak(ctx) {
    const m = this;
    return {
      stan: () => (m.trasa ? { ...(ctx.fiz.torStan ?? { stan: null }), gotowe: m.gotowe, obraz: m.obraz && { ...m.obraz.stan }, ped: { ped: m.ped.ped, ladunek: m.ped.ladunek, pchniecie: m.ped.pchniecie, hamulec: m.ped.hamulec, fov: m.ped.kadr.fov, cofniecie: m.ped.kadr.cofniecie, migawka: ctx.rozmycieRuchu?.mnoznik ?? 1 }, odcinek: ctx.fiz.torStan ? m.trasa.przeslo(ctx.fiz.torStan.s) : null, napis: { ...m.opis } } : null),
      trasa: () => m.trasa && { sStart: m.trasa.sStart, sB: m.trasa.sB, sRampy: m.trasa.sRampy, sKorony: m.trasa.sKorony, sRozjazdu: m.trasa.obwod ? m.trasa.sRozjazdu : null, krok: m.trasa.o.krok, r: m.trasa.o.r, kat: m.trasa.o.kat, srodek: { ...m.srodek } },
      start: () => m.naStart(), jedz: () => m.rozkaz('jedz'), kierunek: (k) => m.rozkaz('kierunek', k), rozjazd: () => ({ ...m.rozjazd?.stan }), przerwij: () => m.rozkaz('przerwij'),
      /** Platforma czeka w dowolnym przęśle: zrzuty na postoju, bez jazdy od początku. */
      async przestaw(n = PRZESLO_STARTU) {
        const { o } = m.trasa, p = utworzTrase21(o, { start: n, rozjazdy: m.rozjazdy }), w = p.poza(p.sStart, 0, 0, {});
        await m.rozkaz('trasa', null);
        await m.rozkaz('trasa', daneToru(o, m.srodek, ctx.u, n, m.plyta.nad, m.rozjazdy)); m.rozjazd?.nowaTrasa();
        m.miejsce = { x: m.srodek.x + w.x, y: m.srodek.y + w.y };
        return m.naStart();
      },
      wnetrze: () => m.obraz, wnetrzePedu: () => ({ stan: m.ped, obraz: m.pedObraz })
    };
  }
};
