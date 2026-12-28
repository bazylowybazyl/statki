// NOWA GRA — MODUŁ TORU SZYBKIEGO RUCHU na ringu Terra Novy (reguła `tor-ringu`, umowa docs/nowa-gra/KONTRAKT-tor-w-grze.md).
//
// KLEJ STRONY: przełącznik F2 „Tor szybkiego ruchu” (`stanToru.js`, czyta go też moduł stoczni, bo robi przerwę w mieście) → trasa
// do rdzenia (rozkaz `tor`, `src/okrety-szkielet/naped/tor.js`) → obraz `src/3d/tor21/` (import dynamiczny: wyłączony tor nic nie
// wczytuje) → kamera (`kadrToru.js`, prowadzi ją `kadrRingu.js`) → napisy przejazdu. Na liście `MODULY_GRY` stoi PO stoczni (bierze
// z niej ring i grupę sceny), przed rozmyciem ruchu. Stan jazdy to zawsze migawka `fiz.torStan`, nic nie liczy się tu drugi raz.
//
// SIEĆ KOLEI: z rozjazdami trasa ma też szyny na lewym pokładzie miasta A, tunel pod nim i powrót do portu (`siec21.js`). Platformę wzywa się z całego kanału tam, gdzie leżą szyny, a gdzie nie
// wolno, U mówi dlaczego i jak daleko jest najbliższe miejsce. Cel jazdy wybiera się w panelu albo klawiszem E i zostaje on na następny raz.
// Hak narzędzi `window.__gra.tor`: stan(), jedz(), przerwij(), start(), zamow(), cel(id), przestaw(przęsło), trasa().
import { S_POWROTU, naObwodzie, naPowrocie, nrDrogi } from '../../game/tor21/trasa21.js';
import { START_KOLEI } from '../ringSzeroki/start.js';
import { CELE_KOLEI, CELE_Z_LADEM, celKolei } from '../../game/tor21/siec21.js';
import { utworzRozjazd } from './rozjazd.js';
import { daneToru } from '../../okrety-szkielet/naped/tor.js';
import { MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { DT } from '../../okrety-szkielet/stale.js';
import { modulStoczni } from '../stocznia/modul.js';
import { startPrzyRingu } from '../stocznia/stanStoczni.js';
import { przelaczTryb } from '../kamera.js';
import { KAMERA_TORU, kadrStartuToru, stanKadru, utworzKadrToru, zerujKadrToru } from './kadrToru.js';
import { kadlubOkretu, wybierzPlatforme } from './platforma.js';
import { PRZELACZNIK_PEDU, SILA_PEDU, krokPedu, migawkaToru, utworzPed } from './pedToru.js';
import { CELE_Z_B, czemuNie, nazwaMiejsca, opisKolei, tekstDrogi, tekstOdmowy, zaDuzyOkret, zdanie, zmianaCeluNaStacji } from './opisKolei.js';
import { utworzPanelKolei } from './panelKolei.js';
import { utworzNapisPrzejazdu } from './napisPrzejazdu.js';
import { barwyOkretu, ustawBarwy } from './wyglad.js';
import { pilnujStrefy, utworzStrefyToru } from './strefyToru.js';
import { miejsceZnacznika, naEkranie, utworzZnacznik } from './znacznik.js';
import { PODEJSCIE_TORU, PRZELACZNIK_REPUTACJI, PRZESLO_STARTU, klientKolei, opisJazdy, torWlaczony, trasaToru, zblizenieDoku } from './stanToru.js';

const DEG = Math.PI / 180, OPIS_MS = 100;
/** Opis zestawu jest potrzebny przed rozkazem trasy: z niego wynika, jak nisko leży okręt. Same siatki wczytują się po starcie. */
const opisZestawu = async (siec) => { const o = await (await fetch(new URL('../../../assets/terra-nova/tor21/tor21.json', import.meta.url))).json(); return siec ? (await import('../../3d/tor21/zestaw21.js')).zSiecia21(o) : o; };
/** Przęsło oka, od którego kanał i miasto B znowu się liczą: pięć przęseł przed nawą, przy ok. 20 km/s. */
const PRZESLO_KANALU = 968;
/** Pod miastem A [m na ringu]: miasta nie widać dopiero za oknami nawy rampy portu i jej otworem w dnie, a wraca przed portalem Bramy. */
const POD_MIASTEM_A = Object.freeze([52000, 12000]), ZA_PORTALEM = 7000;
/** [ms] tyle panel pokazuje, dlaczego platforma tu nie podjedzie, gdy gracz naciśnie U poza zasięgiem. [m] Dalej od ringu kolej nie jest niczyją sprawą. */
const ODMOWA_MS = 7000, PRZY_RINGU = 200000, SCHODZI = 9000;
/** Cel „Stacja kolei” na liście celów podróży: ten sam id, który ma w planie TRAVEL TO do miejsc w ringu. */
export const CEL_STACJI = 'ring:stacja';

export const modulToru = {
  nazwa: 'tor',
  ctx: null, trasa: null, obraz: null, kadr: null,
  /** Wybór gracza: dokąd z miasta A i którędy z miasta B. Zostaje na następne jazdy. */
  cel: CELE_KOLEI[0].id, celB: CELE_Z_B[0].id,

  async start(ctx) {
    this.ctx = ctx;
    this.trasa = this.obraz = this.kadr = this.napis = this.plyta = null;
    this.gotowe = this.zlecone = this.bryly = false; this.panel = null; this.goscie = [];
    this.ped = utworzPed(); this.pedObraz = null;
    this.napisT = -1e9; this.kursP = NaN; this.znacznik = this.odmowa = null; this.czasy = new Map(); this.wsiada = true; this.celZlecony = false; this.naTablicy = null; this.eByl = false; this.maszty = '';
    this.M = { s: 0, bok: 0, z: 0, zwrot: 1, kat: 0 }; this.Z = { jest: false, s: 0, bok: 0, z: 0, nazwa: '', odl: 0, wolno: false }; this.zE = { x: 0, y: 0, kraw: false, kat: 0 }; this.zP = {}; this.zC = { x: 0, y: 0, kraw: false, kat: 0 }; this.tekstOdl = ''; this.celStacji = this.naped = null;
    const uklad = modulStoczni.uklad, orbita = uklad?.droga?.orbita, grupa = modulStoczni.obraz?.grupa;
    if (!torWlaczony(ctx.przelaczniki) || !orbita?.przerwa || !grupa) return;
    this.rozjazdy = !!orbita.tunelA;      // rozjazdy i kolej w mieście A idą razem: `otworzPrzerwe`
    const plyta = this.plyta = wybierzPlatforme(await opisZestawu(this.rozjazdy), kadlubOkretu(ctx.fiz.gracz?.d)); ustawBarwy(barwyOkretu(MODELE_SZKIELETU[ctx.fiz.gracz?.d?.klucz]));
    const T = this.trasa = trasaToru(orbita, PRZESLO_STARTU), S = uklad.srodekRingu, p = T.poza(T.sStart, 0, 0, {});
    this.cele = T.siec?.lad ? CELE_Z_LADEM : CELE_KOLEI;
    this.srodek = S;
    this.miejsce = { x: S.x + p.x, y: S.y + p.y };
    this.rama = { x: 0, y: 0, z: 0, kurs: 0, kat: 0 };
    this.widok = { przod: null, fov: 50, aspect: 1, wiersze: 1080 };
    this.opis = {};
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
    this.czasJazdy = { A: w.czas, B: T.powrot ? T.czasPrzejazdu(1 / 60, 'prosto', S_POWROTU, 'prosto') : w.czas };
    // Kto zamawia platformę: rodzaj okrętu i reputacja u Terra Novy (dziś z przełącznika próby).
    const R = ctx.przelaczniki, d = ctx.fiz.gracz?.d, klasa = MODELE_SZKIELETU[d?.klucz]?.klasa;
    const klient = (v) => { this.klient = klientKolei(klasa, v); return this.rozkaz('gracz', this.klient); };
    this.okret = d?.nazwa ?? '';
    await klient(R.dodaj && !R.ma(PRZELACZNIK_REPUTACJI.id) ? R.dodaj({ ...PRZELACZNIK_REPUTACJI, przyZmianie: klient }) : PRZELACZNIK_REPUTACJI.domyslna);
    // Miejsce startu ustawia stocznia z listy; „Platforma” stawia okręt od razu na torze. Gra zaczęta przy innej planecie zostawia okręt tam.
    const lista = 'podejscieC';
    if (startPrzyRingu(ctx.uklad) && (!R.ma(lista) || R.wartosc(lista) === PODEJSCIE_TORU)) await this.naStart();
    else if (startPrzyRingu(ctx.uklad) && R.wartosc(lista) === 'RONDO') await this.naStart(T.siec.lad.rondo.s0);
    else if (startPrzyRingu(ctx.uklad) && R.wartosc(lista) === START_KOLEI) await this.naStart(T.siec.lad.start);

    const [{ wczytajTor21 }, { WARIANT_INSTANCJI }, { utworzPedObraz }, { SWIATLO_KADLUBA }] = await Promise.all([import('../../3d/tor21/tor21.js'), import('../../3d/rozgrzewka.js'), import('../../3d/tor21/pedObraz21.js'), import('../../3d/okretySzkielet/swiatloKadluba.js')]);
    const slonce = ctx.uklad.SUN;
    const obraz = await wczytajTor21({ trasa: T, uklad, slonce: modulStoczni.obraz.U.slonce, platforma: plyta, tarcza: { x: slonce.x, y: -slonce.y }, lewa: modulStoczni.obraz.przesla?.lewa ?? null });      // lewa strona daje szynom cień Słońca i otwiera im wykopy
    for (const m of obraz.siatki) grupa.add(m);
    grupa.updateMatrixWorld(true);
    this.obraz = obraz;
    const gotowe = () => { this.gotowe = true; };
    this.uruchomPed(utworzPedObraz({ r: orbita.r, polowa: plyta.polowa ?? 925, szer: ctx.fiz.gracz?.d.obrys?.y1 ?? 300 }), SWIATLO_KADLUBA, WARIANT_INSTANCJI);
    ctx.Core3D.warmup.add({ name: 'tor szybkiego ruchu', objects: () => obraz.siatki, ortho: false, variant: WARIANT_INSTANCJI }).promise.then(gotowe, gotowe);
    if (typeof document !== 'undefined') { this.napis = utworzNapisPrzejazdu(document); pilnujStrefy(this.strefy[0], this.napis.el); this.panel = utworzPanelKolei(document, (co, cel) => (co === 'cel' ? this.wybierzCel(cel) : this.stacja(co))); this.znacznik = utworzZnacznik(document, this.strefy[2]); if (T.siec) await this.celPodrozy(ctx); }
  },
  /**
   * „Stacja kolei” na liście celów podróży i jej punkt w świecie: miejsce wsiadania stacji PORT. TRAVEL TO do niej rdzeń na razie odmawia (`blokadaToru`, poznaje ją po `punkt.ring`).
   * AGENT, interfejs: wpis ma pole `ring: true` i niesie je też `naped.celeSwiata()`. Takiego celu nie podpisuje się w świecie ani przy krawędzi, dopóki gracz go nie wybrał, i nie łapie się go
   * kursorem: kolej ma własny znacznik (`znacznik.js`). Na mapie i na liście celów zostaje jak każdy inny.
   */
  async celPodrozy(ctx) {
    try {
      const { modulNapedu: N } = await import('../naped/modul.js'), q = this.trasa.siec.stacje[0], p = this.trasa.poza(q.s0 + q.dane.slot0, 0, 0, {}); if (!Array.isArray(N.cele) || N.cele.some((c) => c.id === CEL_STACJI)) return;
      const i = N.cele.findIndex((c) => c.id === 'start'), punkt = { x: p.x + this.srodek.x - ctx.u.X, y: p.y + this.srodek.y - ctx.u.Y, z: 0, kurs: p.kurs, ring: true };
      N.cele.splice(i < 0 ? N.cele.length : i + 1, 0, { id: CEL_STACJI, nazwa: 'Stacja kolei', rodzaj: 'punkt', ring: true, punkt }); if (N.wybor > i && i >= 0) N.wybor++; N._celeSw = null; this.naped = N; this.celStacji = punkt;
    } catch (e) { ctx.zglos?.(`tor: cel „Stacja kolei” — ${e?.message ?? e}`); }
  },

  daneTrasy(orbita, start) { return daneToru(orbita, this.srodek, this.ctx.u, start, this.plyta.nad, this.rozjazdy, { pod: this.plyta.pod, pol: this.plyta.polowa ?? 925 }, this.rozjazdy); },

  akcja(id) {
    if (id !== 'tor.zamow' || !this.trasa) return false;
    const st = this.ctx.fiz.torStan, k = st?.kolejka;
    if (k?.faza) { this.stacja('rezygnuj'); return true; }
    if (st?.trzyma) return false;
    if (!this.plyta.zaDuzy && k?.blisko && (k.wStrefie || k.rodzaj !== 'poklad')) this.stacja('zamow'); else this.odmow();
    return true;
  },
  /** U tam, gdzie platforma nie podjedzie: powód i odległość do najbliższego miejsca zostają na chwilę w panelu, także daleko od szyn. Okrętowi większemu od każdej platformy panel mówi to samo wszędzie. */
  odmow() {
    if (this.plyta.zaDuzy) { this.odmowa = { opis: zdanie('', zaDuzyOkret(this.okret)), do: null }; this.napisT = -1e9; this.ctx.komunikatWalki?.('Okręt za duży na platformę', 'poza'); return; }
    const T = this.trasa, S = T.siec, m = this.okretNaRingu(), k = this.ctx.fiz.torStan?.kolejka, daleko = Math.max(Math.abs(m.bok), Math.abs(m.z)); let N = k?.wezwanie?.najblizej ?? null, powod = k?.wezwanie?.powod ?? '';
    if (!S) return;
    if (daleko > PRZY_RINGU) N = { nazwa: 'ring Terra Novy', odleglosc: NaN, prosto: daleko };
    else if (!N) {
      const W = S.lewa.wezwanie(m.s, this.plyta.polowa ?? 925, {}), poRingu = (s) => s - m.s - T.o.obwod * Math.round((s - m.s) / T.o.obwod); powod = daleko > 1500 ? 'poza kanałem' : W.wolno ? '' : W.powod;
      N = { nazwa: W.najblizej.nazwa, odleglosc: poRingu(W.najblizej.s) }; for (const [nazwa, s] of [['Stacja przy Bramie', T.sStart], ['Stacja przy Koronie', T.sKorony]]) if (Math.abs(poRingu(s)) < Math.abs(N.odleglosc)) N = { nazwa, odleglosc: poRingu(s) };
    }
    // zaraz po oddaniu sterów rdzeń nie ma jeszcze kolejki: ostatnia platforma dopiero schodzi z szyny
    const zajeta = !k && /^Stacja przy/.test(N.nazwa) && Math.abs(N.odleglosc) < SCHODZI && daleko < 1500;
    const tekst = N.prosto ? `Szybka kolej jeździ na ringu Terra Novy, ${tekstDrogi(N.prosto)} stąd` : zajeta ? `${nazwaMiejsca(N.nazwa)} zwalnia tor. Za chwilę zamówisz platformę` : czemuNie(powod, N, m.zwrot);
    this.odmowa = { opis: zdanie('', tekst), do: null }; this.napisT = -1e9; this.ctx.komunikatWalki?.(zajeta ? 'Stacja zwalnia tor' : 'Platforma tu nie podjedzie', 'poza');
  },
  /** Przycisk panelu albo klawisz U: odmowę rdzenia pokazuje napis przy celowniku. */
  stacja(co) {
    this.odmowa = null; if (co === 'zamow') this.wsiada = true;
    return this.rozkaz(co, co === 'zamow' ? { ...this.klient, ...(this.trasa?.siec ? { cel: this.cel } : null) } : undefined).then((w) => { if (w && !w.ok) this.ctx.komunikatWalki?.(`Szybka kolej: ${tekstOdmowy(w.powod)}`, 'poza'); return w; });
  },

  /** Okręt w osiach ringu → this.M { s, bok, z, kat [rad] — dziób od kierunku ku Bramie, dodatni w stronę kosmosu, zwrot — czy patrzy ku Bramie }. Z lustra, dla napisów. */
  okretNaRingu() {
    const { ctx, M, srodek: S } = this, o = this.trasa.o, r = ctx.fiz.gracz?.model?.ramaM; if (!r) return M;
    const x = ctx.u.X + r.o[0] - S.x, y = ctx.u.Y + r.o[1] - S.y, a = Math.atan2(y, x); let s = (o.kat - a) * o.r; s -= o.obwod * Math.round(s / o.obwod);
    M.s = s; M.bok = Math.sqrt(x * x + y * y) - o.r; M.z = r.o[2]; M.kat = Math.atan2(r.R[0] * Math.cos(a) + r.R[3] * Math.sin(a), r.R[0] * Math.sin(a) - r.R[3] * Math.cos(a)); M.zwrot = Math.abs(M.kat) > Math.PI / 2 ? -1 : 1; return M;
  },

  // ── Cel jazdy ──
  /** Czy panel i E mówią teraz o wyjściach z miasta B (port albo Brama), a nie o celach z miasta A. */
  zMiastaB(st) { return st?.trzyma ? naPowrocie(st.s) : st?.kolejka?.stacja === 'B'; },
  wybierzCel(id) {
    const st = this.ctx.fiz.torStan, B = this.zMiastaB(st), lista = B ? CELE_Z_B : this.cele; if (!this.trasa?.siec || !lista.some((c) => c.id === id)) return false;
    if (B) this.celB = id; else this.cel = id;
    if (st?.trzyma) this.rozkaz('kierunek', B ? CELE_Z_B.find((c) => c.id === id).wyjscie : celKolei(id).wybor);
    this.napisT = -1e9; return true;
  },
  /** Następny cel z listy: klawisz E, dopóki stacja prowadzi okręt. */
  przelaczCel(st) { const B = this.zMiastaB(st), L = B ? CELE_Z_B : this.cele, teraz = B ? this.celB : this.cel; this.wybierzCel(L[(L.findIndex((c) => c.id === teraz) + 1) % L.length].id); },
  /** Wybór sprzed wejścia na platformę trafia do rdzenia, gdy okręt już na niej leży. Potem prowadzi rdzeń: E na platformie i na zwrotnicy zmienia tamten stan. */
  pilnujCelu(st) {
    if (!st?.trzyma) { this.wsiada = true; return; }
    if (this.trasa.odcinek(st.s).lad) return;
    const B = naPowrocie(st.s), nr = nrDrogi(st.s), teraz = B ? (st.wyjscie === 'prosto' ? 'brama' : 'port') : nr === 0 || nr === 3 || nr >= 10 ? (st.wybor === 'zjazd' ? 'PN' : st.wybor === 'lad' ? 'lad' : 'dookola') : null; if (!teraz) return;
    const chce = B ? this.celB : this.cel;
    if (!this.wsiada) { if (B) this.celB = teraz; else this.cel = teraz; return; }
    if (teraz === chce || st.v > 0) { this.wsiada = false; return; }
    if (this.celZlecony) return; this.celZlecony = true;
    const koniec = () => { this.celZlecony = false; }; this.rozkaz('kierunek', B ? CELE_Z_B.find((c) => c.id === chce).wyjscie : celKolei(chce).wybor).then((w) => { koniec(); if (w && !w.ok) this.wsiada = false; }, koniec);
  },
  /** Cele do panelu z czasem jazdy z miejsca, w którym stoi albo stanie platforma: [{ id, nazwa, czas, wybrany }]. Czas liczy się raz na miejsce. */
  celeJazdy(st) {
    const T = this.trasa, k = st?.kolejka; if (!T.siec || !k) return null;
    const B = this.zMiastaB(st), q = k.rodzaj === 'poklad' ? T.siec.stacje.find((w) => w.id === k.stacja) : null, od = st.trzyma ? st.s : k.faza ? this.odJazdy ?? S_POWROTU : B ? S_POWROTU : q ? q.s0 + k.wezwanie.najblizej.s : T.sStart, teraz = B ? this.celB : this.cel;
    if (!k.faza) this.odJazdy = od;
    return (B ? CELE_Z_B : this.cele).map((c) => {
      const klucz = `${c.id}|${Math.round(od / 1500)}`; let t = this.czasy.get(klucz); if (t === undefined) { if (this.czasy.size > 400) this.czasy.clear(); this.czasy.set(klucz, t = T.czasPrzejazdu(1 / 20, B ? 'prosto' : c.wybor, od, B ? c.wyjscie : 'port')); }
      return { id: c.id, nazwa: c.nazwa, czas: t, wybrany: c.id === teraz };
    });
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
    const lad = this.kadr.obwod.lad;
    const jest = !!st?.trzyma && P.sila > 0 && (lad || naObwodzie(st.s) || !(T.sRingu(st.s) > T.sB - 1500)) && !this.wTuneluA(st.s), q = this.osPedu ??= { x: 0, y: 0, z: 0, kurs: 0, kat: 0, przechyl: 0 };
    q.x = this.rama.x + this.srodek.x; q.y = this.rama.y + this.srodek.y; q.z = this.rama.z - this.plyta.pod; q.kurs = this.rama.kurs; q.kat = nrDrogi(st?.s ?? 0) > 0 ? this.rama.kat : 0; q.przechyl = this.rama.przechyl || 0;
    if (lad) {      // Mała platforma leży pod osią szyny w pionie okrętu.
      const pod = this.plyta.pod;
      q.x -= this.rama.gx * pod; q.y -= this.rama.gy * pod; q.z = this.rama.z - this.rama.gz * pod;
    }
    O.klatka(q, P, jest ? sila : 0, c, this.widok.wiersze, this.pedGotowy);
    // Kadłub czyta siatkę świateł zwykle tylko w cieniu planety. W pędzie próg idzie ponad pełne Słońce, żeby było na nim widać mijane lampy.
    const K = this.kadlub, wl = jest && P.ped + P.pchniecie + P.hamulec > .02;
    if (wl !== K.wl) { K.wl = wl; K.U.swiatlaOd.value = wl ? 4 : K.od; K.U.swiatlaProg.value = wl ? 8 : K.prog; }
  },

  /** Rozkaz do rdzenia. Okrętu większego od każdej platformy kolej nie bierze ani ze stacji, ani z miejsca startu „Platforma”. */
  rozkaz(nazwa, dane) { return this.plyta?.zaDuzy && (nazwa === 'zamow' || nazwa === 'start') ? Promise.resolve({ ok: false, powod: zaDuzyOkret(this.okret) }) : this.ctx.F.zdalna.rozkaz('tor', nazwa, dane); },

  /** Okręt na platformie w miejscu startu, kamera w kadrze toru od pierwszej klatki po przestawieniu. */
  naStart(s) {
    const { ctx } = this, k = ctx.kam; if (this.plyta.zaDuzy) { this.odmow(); return Promise.resolve({ ok: false, powod: zaDuzyOkret(this.okret) }); }
    przelaczTryb(k, 'zablokowana');
    k.powrotT = -1; zerujKadrToru(this.kadr);
    k.zoom = k.zoomCel = k.viewH / kadrStartuToru(this.plyta.dl);
    this.kadr.najblizej = this.najblizej;
    // `czeka`: kamera wskakuje w kadr dopiero, gdy rdzeń trzyma okręt na torze. Sama pozycja jest o klatkę wcześniej i kadr dojeżdżałby na oczach gracza.
    const p = this.trasa.poza(s ?? this.trasa.sStart, 0, 0, this.rama);
    this.miejsce.x = this.srodek.x + p.x; this.miejsce.y = this.srodek.y + p.y;
    this.miejsce.czeka = true;
    if (k.ring) { k.ring.podglad = false; k.ring.start = this.miejsce; }
    return this.rozkaz('start', s).then((w) => {
      if (!w?.ok) { this.miejsce.czeka = false; ctx.komunikatWalki?.(`Szybka kolej: ${tekstOdmowy(w?.powod ?? 'brak odpowiedzi')}`, 'poza'); return w; }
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
    if (this.ctx.fiz.torStan?.trzyma !== true || !E) return false; if (E.wTunelu) return E.s > T.sB + 1500 && E.s < PRZESLO_KANALU * T.o.krok;
    if (!E.podMiastemA) return false; const A = this.obraz.rozklad.SIEC, g = A.NAD.rura >= 0 ? A.grupy[A.NAD.rura] : null;
    return E.s > POD_MIASTEM_A[0] && E.s < T.sA - POD_MIASTEM_A[1] || g !== null && E.s > g.portal + ZA_PORTALEM;
  },
  /** Droga `s` pod miastem A: w rurze, w komorze albo na torze głównym pod kanałem. */
  wTuneluA(s) { if (!this.trasa.siec || !(nrDrogi(s) > 2)) return false; const q = this.trasa.odcinek(s); return q.wTunelu(s - q.s0); },
  /** Okręt od portalu do otworu rampy: bez pyłu kosmicznego. */
  podDachem() {
    const T = this.trasa, st = this.ctx.fiz.torStan, s = st?.trzyma ? T.sRingu(st.s) : 0;
    if (st?.trzyma && T.siec?.lad && T.odcinek(st.s).lad) return false;
    return s > T.sB - 12000 && s < T.sRampy + 8500 || !!st?.trzyma && this.wTuneluA(st.s);
  },

  jazda(nazwa) {
    if (this.zlecone) return;
    this.zlecone = true;
    const koniec = () => { this.zlecone = false; };
    this.rozkaz(nazwa).then(koniec, koniec);
  },

  przedKrokiem(ctx, t) {
    const st = this.trasa && ctx.fiz.torStan, e = !!t.wej.bokP, f = st?.kolejka?.faza;
    // Na stacji wybieramy z pełnej listy. Dopiero w drodze E obsługuje dwa wyjścia zwrotnicy.
    const nacisnieto = e && !this.eByl, naStacji = this.trasa?.siec && zmianaCeluNaStacji(f);
    this.eByl = e;
    this.rozjazd?.krok(st, t.dtGry || 0, nacisnieto && !naStacji);
    if (this.trasa?.siec) this.pilnujCelu(st);
    if (nacisnieto && naStacji) this.przelaczCel(st);
    if (this.trasa) krokPedu(this.ped, st, this.trasa, t.dtGry, ctx.kam.tryb === 'wolna');
    const drugieS = t.wej.wstecz && !this.hamowal;
    this.hamowal = !!t.wej.wstecz;
    if (!st?.trzyma || !t.dtGry) return;
    const k = st.kolejka;      // z postoju tuż przed zwrotnicą rusza dopiero, gdy iglica stoi, a w wyrzutni, gdy droga jest wolna
    if (t.wej.naprzod) { if ((st.stan === 'czeka' || st.hamuje) && !this.rozjazd?.stan.czekaj && (!k?.faza || k.droga && (k.faza === 'gotowy' || k.faza === 'stoi'))) this.jazda('jedz'); }
    else if (t.wej.wstecz && st.stan === 'jedzie' && !st.hamuje) this.jazda('przerwij');
    else if (drugieS && st.stan === 'czeka' && this.trasa.siec?.lad?.glowny === this.trasa.odcinek(st.s)) this.jazda('przerwij');
  },

  poKrokuFizyki(ctx) {
    if (!this.trasa) return;
    const st = ctx.fiz.torStan;
    stanKadru(this.kadr, st);      // z migawki po fizyce, także w pauzie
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
    this.statkiKolejki(st?.kolejka?.statki, cofnij); this.stacjePokladu(st, O);
    if (st?.trzyma) this.zaPlatforma(ctx.kam); else this.kursP = NaN;
    O.pojazdy(czas); this.rozjazd?.klatka(O); O.rozklad.LAD?.kierunek(st);
    W.przod = c.przod; W.fov = c.fov; W.aspect = c.aspect; W.wiersze = ctx.okno.H * (ctx.Core3D.pxScale || 1);
    this.klatkaPedu(ctx, t, st);
    O.pozycja(c.position, czas, this.gotowe, W);
  },

  /** Pusta platforma gracza, która podjeżdża do wyrzutni albo z niej odjeżdża: poza prosto z rdzenia, cofnięta do chwili obrazu. */
  pusta([s, y, z, kat, v], cofnij) {
    const q = this.trasa.poza(s - v * cofnij, y, 0, this.rama, true);
    q.z = z - v * Math.sin(kat) * cofnij; q.kat = kat;
    this.obraz.gracz(this.drogaObrazu(s - v * cofnij), 0, q, Math.abs(v) > 1, null, true, true);
  },
  /** Pusta platforma po puszczeniu okrętu: za Koroną zjeżdża szyną pod dno kanału, na końcu obwodu staje przed Bramą. */
  odjezdza({ s, v, uchwyt }, cofnij) {
    const q = this.trasa.pozaPustej(s -= v * cofnij, this.plyta.pod, this.rama);
    this.obraz.gracz(this.drogaObrazu(s), uchwyt, q, v > 1, v, false, true);
  },
  /** Droga platformy dla obrazu toru: obraz bez części kolei w mieście A (`rozklad.SIEC`) zna tylko trzy dawne drogi i dostaje samo miejsce na ringu. */
  drogaObrazu(s) { return nrDrogi(s) < 3 || this.obraz.rozklad.SIEC ? s : this.trasa.sRingu(s); },
  /** Winda gracza i lampy masztów na lewym pokładzie: turkus — można wezwać, bursztyn — platforma w drodze albo zajęta, zgaszone — Terra Nova odmawia. */
  stacjePokladu(st, O) {
    if (!this.trasa.siec) return; const k = st?.kolejka; O.winda?.(k?.winda ?? null);
    const m = k?.wolno === false ? 'zgaszona' : k?.rodzaj === 'poklad' && k.faza ? 'zajeta' : 'wolna'; if (m === this.maszty) return;
    const lewa = modulStoczni.obraz?.przesla?.lewa; if (lewa?.maszty) { lewa.maszty(m); this.maszty = m; }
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
    const { rama: q, srodek: S } = this, o = this.trasa.o, luk = naObwodzie(st.s), wraca = naPowrocie(st.s), nr = nrDrogi(st.s);
    const droga = this.trasa.siec?.lad && this.trasa.odcinek(st.s);
    const og = ctx.okr3d.obrazGracza();
    if (!og?.okret) return this.obraz.gracz(null);
    // na wysokości `nad` od osi toru leży początek modelu, nie środek masy, a platforma tyle od niego, ile dzieli je w zestawie
    const pos = og.rama.pos, R = og.rama.R, com = og.okret.d.com, P = this.plyta, a = com[0], b = com[1], c = com[2] + P.nad - P.pod;
    q.x = pos[0] - R[0] * a - R[1] * b - R[2] * c + ctx.u.X - S.x;
    q.y = pos[1] - R[3] * a - R[4] * b - R[5] * c + ctx.u.Y - S.y;
    q.z = pos[2] - R[6] * a - R[7] * b - R[8] * c;
    q.kurs = Math.atan2(R[3], R[0]); q.kat = Math.asin(Math.max(-1, Math.min(1, R[6]))); q.przechyl = luk || wraca || nr === 4 ? Math.atan2(R[7], R[8]) : 0;
    let s = st.s - st.v * cofnij;
    if (droga?.lad) {
      q.gx = R[2]; q.gy = R[5]; q.gz = R[8];
      // Po otwarciu uchwytów tor jeszcze unosi okręt, ale płyta już zostaje na szynie.
      if (st.stan === 'puszcza' && st.v === 0 && st.uchwyt === 0) return this.odjezdza(st, cofnij);
      // W pionie sam kurs i przechył są nieokreślone. Lewa burta wyznacza wtedy cały obrót.
      const poziom = Math.sqrt(R[0]*R[0] + R[3]*R[3]);
      q.kat = Math.atan2(R[6], poziom);
      q.przechyl = poziom > 1e-6 ? Math.atan2(R[7], R[8]) : 0;
      if (poziom <= 1e-6) q.kurs = Math.atan2(-R[1], R[4]);
      // W pierwszej klatce po zwrotnicy cofnięcie nie może zmienić numeru drogi.
      if (s < droga.s0) s = droga.s0 + (droga === this.trasa.siec.lad.glowny ? droga.dl + s - droga.s0 : 0);
    } else if (!luk) { const T = this.trasa, r0 = T.sRingu(st.s); s = (o.kat - Math.atan2(q.y, q.x)) * o.r; s += o.obwod * Math.round((r0 - s) / o.obwod); if (wraca) s = S_POWROTU + T.sKorony - s; else if (nr > 2) { const w = T.odcinek(st.s); s = w.s0 + w.zRingu(s); } }
    this.kurs = q.kurs;
    this.obraz.gracz(this.drogaObrazu(s), st.uchwyt, q, true, st.v, this.rozjazd?.priorytet(st) ?? true);
  },

  /** Wolna kamera (Alt) na platformie obraca się razem z torem: przejazd to 14° łuku, więc inaczej oko wyjechałoby bokiem przez ścianę. */
  zaPlatforma(k) {
    const d = this.kurs - this.kursP;
    this.kursP = this.kurs;
    if (k.tryb !== 'wolna' || !Number.isFinite(d) || this.kadr.obwod.lad) return;
    const o = Math.atan2(Math.sin(d), Math.cos(d)), c = Math.cos(o), s = Math.sin(o);
    if (Math.abs(o) > .1) return;      // przestawienie na start, nie jazda
    k.az += o / DEG; k.azCel += o / DEG;
    for (let i = 0; i < 2; i++) { const p = i ? k.przes : k.przesCel, x = p[0]; p[0] = x * c - p[1] * s; p[1] = x * s + p[1] * c; }
  },

  poRenderze(ctx, t) {
    if (!this.napis) return;
    const st = ctx.fiz.torStan, nowe = t.teraz - this.napisT >= OPIS_MS; this.klatkaZnacznika(st, nowe);
    if (!nowe) return;
    this.napisT = t.teraz; if (this.trasa.siec) this.okretNaRingu();
    const zas = ctx.fiz.gracz?.shipPower?.state ?? null, opis = this.opisStacji(st), Q = this.odmowa;
    if (Q) { Q.do ??= t.teraz + ODMOWA_MS; if (t.teraz > Q.do || st?.trzyma || st?.kolejka?.faza) this.odmowa = null; }
    this.panel.ustaw(this.odmowa && !opis?.przyciski.length ? this.odmowa.opis : opis);
    document.body.classList.toggle('na-torze', !!st?.trzyma);
    // na stacji mówi panel, w drodze napis przejazdu
    this.napis.ustaw(opisJazdy(this.panel.widoczny ? null : st, this.trasa, this.opis, zas, this.rozjazd.zmienny() && !(this.rozjazd.stan.widac > 0)));      // przy tablicy rozjazdu o E mówi ona
  },

  /** Znacznik stacji w świecie: miejsce z migawki, rzut kamerą tej klatki, tekst odległości co 100 ms. */
  klatkaZnacznika(st, nowe) {
    if (!this.znacznik) return;
    this.podpisCelu(); const T = this.trasa, k = st?.trzyma || this.plyta.zaDuzy ? null : st?.kolejka, z = miejsceZnacznika(k, T.siec?.stacje[0]?.dane.znak ?? NaN, this.M, T.o.obwod, this.Z); if (!T.siec || !z.jest) { this.znacznik.pokaz(null); return; }
    const p = T.poza(z.s, z.bok, 0, this.zP, true), S = this.srodek; naEkranie(this.ctx.kam.cam, S.x + p.x, S.y + p.y, z.z, this.zE);
    if (nowe || !this.tekstOdl) this.tekstOdl = tekstDrogi(z.odl);
    this.znacznik.pokaz(z, this.zE, this.tekstOdl);
  },

  /** Interfejs podpisuje w świecie każdy cel z listy podróży. „Stację kolei” pokazuje już znacznik i sama stacja, więc drugi podpis w tym samym miejscu ustępuje, chyba że gracz ją wybrał. */
  podpisCelu() {
    const S = this.strefy[3], c = this.celStacji, e = this.zC; S.x0 = S.y0 = S.x1 = S.y1 = 0; if (!c || this.naped?.cele[this.naped.wybor]?.id === CEL_STACJI) return;
    naEkranie(this.ctx.kam.cam, c.x + this.ctx.u.X, c.y + this.ctx.u.Y, 0, e); if (!e.kraw) { S.x0 = e.x - 12; S.x1 = e.x + 110; S.y0 = e.y - 12; S.y1 = e.y + 12; }
  },

  /** Co mają pokazać tablice stacji i portali: cele z czasem jazdy i kolejka. Z daleka od szyn zostaje to, co było ostatnio. */
  tablice() {
    const st = this.ctx?.fiz.torStan, k = st?.kolejka, T = this.trasa; this.naTablicy ??= { cele: [], kolejka: null };
    if (k && !st.trzyma || !this.naTablicy.cele.length && T?.siec) this.naTablicy.cele = (this.zMiastaB(st) ? null : this.celeJazdy(k ? st : { kolejka: { stacja: 'PORT', rodzaj: 'poklad', wezwanie: { najblizej: { s: T.siec.stacje[0].dane.slot0 } } } })) ?? this.naTablicy.cele;
    this.naTablicy.kolejka = k ?? null; return this.naTablicy;
  },

  /** Stacja przy rampie, do której leci okręt z zamówioną platformą → { x, y } sceny albo null. Reżyser kadru trzyma ją na oku; stacja na lewym pokładzie ma od razu własny kadr. */
  miejsceWsiadania() {
    const st = this.ctx?.fiz.torStan, k = st?.kolejka, N = k?.wezwanie?.najblizej; if (!k?.faza || st.trzyma || k.rodzaj === 'poklad' || !this.trasa) return null;
    const p = this.trasa.poza(N ? N.s : this.trasa.sStart, 0, 0, this.zP, true), w = this.zW ??= { x: 0, y: 0 }; w.x = this.srodek.x + p.x; w.y = this.srodek.y + p.y; return w;
  },

  opisStacji(st) { return opisKolei(st?.kolejka, { okret: this.okret, platforma: this.plyta.id, zaDuzy: this.plyta.zaDuzy, wojskowy: !!this.klient?.wojskowy, czasJazdy: this.czasJazdy[st?.kolejka?.stacja ?? 'A'] ?? this.czasJazdy.A, cele: this.celeJazdy(st), zwrot: this.M.zwrot }); },

  liniaHud(ctx) {
    if (!this.trasa) return '';
    const w = opisJazdy(ctx.fiz.torStan, this.trasa, {});
    return w.stan && `TOR: ${w.stan}`;
  },

  hak(ctx) {
    const m = this;
    return {
      stan: () => (m.trasa ? { ...(ctx.fiz.torStan ?? { stan: null }), zasilanie: ctx.fiz.gracz?.shipPower?.state ?? null, gotowe: m.gotowe, obraz: m.obraz && { ...m.obraz.stan }, ped: { ped: m.ped.ped, ladunek: m.ped.ladunek, pchniecie: m.ped.pchniecie, hamulec: m.ped.hamulec, fov: m.ped.kadr.fov, cofniecie: m.ped.kadr.cofniecie, migawka: ctx.rozmycieRuchu?.mnoznik ?? 1 }, odcinek: ctx.fiz.torStan ? m.trasa.przeslo(ctx.fiz.torStan.s) : null, napis: { ...m.opis } } : null),
      trasa: () => m.trasa && { sStart: m.trasa.sStart, sB: m.trasa.sB, sRampy: m.trasa.sRampy, sKorony: m.trasa.sKorony, sPustych: m.trasa.sPustych, sRozjazdu: m.trasa.obwod ? m.trasa.sRozjazdu : null, powrot: m.trasa.powrot && { s0: S_POWROTU, wMostu: m.trasa.powrot.wMostu, wPasa: m.trasa.powrot.wPasa, koniec: m.trasa.powrot.koniec }, siec: m.trasa.siec && { stacje: m.trasa.siec.stacje.map((q) => ({ id: q.id, s0: q.s0, od: q.dane.od, slot0: q.dane.slot0, slot1: q.dane.slot1, dl: q.dl })), glowny: m.trasa.siec.glowny.s0, port: { s0: m.trasa.siec.powrot.s0, dl: m.trasa.siec.powrot.dl } }, krok: m.trasa.o.krok, r: m.trasa.o.r, kat: m.trasa.o.kat, srodek: { ...m.srodek } },
      /** Trasa toru z całą siecią kolei: narzędzia pytają ją o miejsce platformy. */
      trasaCzysta: () => m.trasa,
      start: () => m.naStart(), jedz: () => m.rozkaz('jedz'), kierunek: (k) => m.rozkaz('kierunek', k), rozjazd: () => ({ ...m.rozjazd?.stan }), przerwij: () => m.rozkaz('przerwij'),
      zamow: () => m.stacja('zamow'), rezygnuj: () => m.stacja('rezygnuj'), panel: () => m.opisStacji(ctx.fiz.torStan), cel: (id) => (id === undefined ? { A: m.cel, B: m.celB } : m.wybierzCel(id)),
      odmowa: () => m.odmowa?.opis.wskazowka ?? null, znacznik: () => ({ ...m.Z, ...m.zE }), okret: () => ({ ...m.okretNaRingu() }),
      /** Okręt w kanale w drodze `s` [m od R01], z dziobem ku Bramie (`zwrot` 1) albo ku R01 (−1): wezwania z odcinków M1…M5 bez godziny lotu. */
      postaw: (s, zwrot = 1, bok = 0) => { const p = m.trasa.poza(s, bok, 0, {}, true); return ctx.F.ustawGracza(p.x + m.srodek.x - ctx.u.X, p.y + m.srodek.y - ctx.u.Y, 0, p.kurs + (zwrot < 0 ? Math.PI : 0)); },
      /** Platforma czeka w dowolnym przęśle: zrzuty na postoju, bez jazdy od początku. */
      async przestaw(n = PRZESLO_STARTU) {
        const { o } = m.trasa, p = trasaToru(o, n), w = p.poza(p.sStart, 0, 0, {});
        await m.rozkaz('trasa', null);
        await m.rozkaz('trasa', m.daneTrasy(o, n)); await m.rozkaz('gracz', m.klient);
        m.miejsce = { x: m.srodek.x + w.x, y: m.srodek.y + w.y };
        return m.naStart();
      },
      wnetrze: () => m.obraz, wnetrzePedu: () => ({ stan: m.ped, obraz: m.pedObraz })
    };
  }
};
