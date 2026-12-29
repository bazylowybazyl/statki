// ============================================================
// NOWA GRA (krok 1, 2026-12-13) — OBRAZ OKRĘTÓW NA SZKIELECIE W CORE3D.
//
// Źródło: obraz dema `dema/statki-szkielet.js` (klasa ObrazOkretu, iskry, dysze) przeniesiony na scenę i passy Core3D
// (demo zostaje przy własnym rendererze — tam ocenia użytkownik). Fizyka i lustro: `src/okrety-szkielet/`.
//
// UKŁAD: wszystko, co tu rysujemy, wisi w JEDNEJ grupie `grupa` („okręty szkieletu”), której `position` to początek
// fizyki w scenie Core3D (5–10 mln j. — `src/gra/uklad.js`). Dzieci żyją w układzie FIZYKI (X wschód, Y północ, Z w górę —
// ten sam kierunek osi co scena: X = x gry, Y = −y gry). three składa `matrixWorld` i `modelViewMatrix` w double na CPU
// (`renderer.highPrecision`), więc GPU dostaje tylko małe liczby (pułapka float32 świata — reguła `webgpu-tsl`).
//
// WARSTWA: 0 (pass gry `ortho` Core3D z zapisem głębi; w wolnej kamerze free3d — pass perspektywy). Wysokość z jest
// PRAWDZIWA: bez `modelSlabDepth`, bez z jako kolejności warstw — kamera pochylona Core3D to ścięcie rzutu ortho
// (`tiltProjection`), w którym głębia = z świata; przesłanianie wzdłuż promienia jest więc poprawne (okręt wyżej
// zasłania niższy).
//
// ŚWIATŁO: płyty — `MeshStandardNodeMaterial` oświetlany światłami sceny Core3D (słońce planet z mapą cienia, otoczenie);
// bryły belek — Lambert z kierunku DO słońca (`kierunekSlonca`, wspólny wektor — strona ustawia go co klatkę jak słońce
// planet: `planet3d.assets.js`, światło 2600 j. w bok ku Słońcu i 3000 j. w górę od środka kadru).
// Cień: płyty i części rzucają i odbierają cień słońca (pass mapy cienia Core3D, warstwa 0). Płaszczyzny-łapacze
// cienia Core3D (z = −2) gra wyłącza (`Core3D.planeShadowCatcher = false`) — w 3D z wysokością nie ma „podłogi”.
//
// Bez `window`, DOM i stanu gry: strona podaje fizykę (lustro `ScenaSzkieletu`), czas obrazu i alpha;
// widoczność belek (worker) — funkcja `liczWidocznosc(d, sz) → Promise` z powłoki.
//
// KROK 3 (2026-12-13): okręty dochodzą i znikają w biegu — obraz okrętu po `id` (`synchronizuj()` po rozkazie dodania /
// usunięcia i po resecie). GRAF RAZ NA RODZAJ: płyty — pula buforów `ZasobyPlyt` (`partia.js`), belki — materiał bazowy
// z teksturą węzłów per obiekt; okręt w biegu = lekkie kopie materiałów i zakres puli (0 nowych pipeline'ów).
// Wieże na mocowaniach (`wieze3D.js`) — części GLB wież zastąpionych modelem broni (`ukryjCzesc`) wypadają z geometrii.
// ============================================================
import * as THREE from 'three/webgpu';
import { Core3D } from '../core3d.js';
import { WARIANT_INSTANCJI } from '../rozgrzewka.js';
import { PartiePlyt, ZasobyPlyt, CIEN_LOTU } from './partia.js';
import { KadrZlomu } from './zlom.js';
import { geometriaProbna } from './odlamkiSzyb.js';
import { RenderWorld } from '../../render/renderWorld.js';
import { dlugoscNaEkranie } from './lod.js';
import { BelkiBryly, materialBelek } from './belki3D.js';
import { DyszeObraz, DyszeOkretu, wylotyModelu } from './dysze3D.js';
import { OslonySilnikow } from './rewers3D.js';
import { barwyModelu } from './brylyMechanizacji.js';
import { SilnikiGry } from './gondola/silnikiGry.js';
import { wartosciDrgan, ustawDrgania } from './drganiaTSL.js';
import { wiezeModelu } from '../../okrety-szkielet/walka/gniazda.js';
import { IskryObraz, ISKRA_FLOAT } from './iskry.js';
import { teksturaOtoczenia, teksturaOtoczeniaKosmos, OTOCZENIE_OKRETOW, OTOCZENIE_KOSMOS } from './otoczenie.js';
import { SWIATLO_KADLUBA } from './swiatloKadluba.js';
import { RanyCiecia, rozgrzejRany } from './ranyCiecia.js';
import { ZD_RZAZU } from '../../okrety-szkielet/walka/rzaz.js';
import { zarejestrujSwiatlaWlasne } from './swiatlaWlasne.js';
import { WyrwyOkretu } from './swiatloWyrw.js';
import { SwiatloWyrw } from './swiatloWyrw3D.js';
import { kwatNaMacierz, macierzNaKwat } from '../../okrety-szkielet/plyty/mocowania.js';
import { iskryStyku, iskryBelki, iskryPlyty } from '../../okrety-szkielet/obraz/iskryFizyka.js';
import { BRONIE } from '../../okrety-szkielet/plyty/bron.js';
import { prng, DT } from '../../okrety-szkielet/stale.js';
import { DYSZE_MODELI, MODELE_SZKIELETU } from '../../okrety-szkielet/modele.js';
import { LUF_NA_WIEZE } from '../../okrety-szkielet/walka/bronie.js';
import { ZD_DZIURY } from '../../okrety-szkielet/walka/lamanie.js';
import { rozstawDysz } from '../../okrety-szkielet/obraz/rozstawDysz.js';
import { oddajPartie } from '../../okrety-szkielet/obraz/glb.js';

const _rzut = new THREE.Vector3();
const _iskraRany = [0, 0, 0];
/** Iskry: budżet na krok fizyki (wspólny dla styku, zerwanych belek i płyt) — jak demo (zgłoszenie 12-09 „biała plama”). */
export const ISKRY_GRY = Object.freeze({ naKrok: 36, stykuNaKrok: 18, max: 12288 });
/** Początek pierścienia iskier za graczem (dług FLOAT32 — krok 2): przeskok, gdy gracz dalej niż `odjazd` [j.]. */
export const POCZATEK_ISKIER = Object.freeze({ odjazd: 3000 });

/** Części GLB bez obrazu (wieże zastąpione modelem broni). */
function ukryteCzesci(d) {
  const s = new Set();
  for (const w of wiezeModelu(d)) if (w.ukryjCzesc) s.add(w.o);
  return s.size ? s : null;
}

/** Obraz jednego okrętu: partia płyt (zakres puli GPU), bryły belek, interpolacja ramy M między krokami fizyki. */
export class ObrazOkretu {
  constructor(d, nazwa, zasoby, matBelekBazowy, liczWidocznosc) {
    this.nazwa = nazwa; this.d = d;
    this.drg = wartosciDrgan();
    this.partie = new PartiePlyt(zasoby, d, this.drg, ukryteCzesci(d), { naprawa: true });
    this.partie.grupa.name = `okręt szkieletu: ${nazwa}`;
    this.matBelek = matBelekBazowy;
    this._liczWidocznosc = liczWidocznosc;
    this.bryly = new Map();
    this.prev = { o: [0, 0, 0], q: new Float64Array([1, 0, 0, 0]) };
    this.cur = { o: [0, 0, 0], q: new Float64Array([1, 0, 0, 0]) };
    this.rama = { pos: [0, 0, 0], R: new Float64Array(9), sh: [0, 0, 0] };
    this.lodWiez = new Int8Array(wiezeModelu(d).length);
    this.ostatniStrzal = d.klucz === 'iron-skull' || d.klucz === 'atlas' || MODELE_SZKIELETU[d.klucz]?.mars ? new Float64Array(LUF_NA_WIEZE * this.lodWiez.length) : null;   // chwila strzału każdej lufy (odrzut)
    this.okret = null;
    this._qa = new Float64Array(4);
    this._wyslaneLot = 0;
    this._wyslijLot = (l, n, w) => { this._wyslaneLot = this.partie.wyslijLot(l, n, w); };
  }
  /** Podpięcie okrętu fizyki (lustra): stan płyt pisze od teraz do buforów GPU tego obrazu. */
  podepnij(okret) {
    this.partie.slady?.reset(); this.rany?.reset();
    this.lodWiez.fill(-1);
    this.ostatniStrzal?.fill(-1e9);
    this.okret = okret;
    this.partie.autoLod = -1;
    if (!okret) { this.partie.grupa.visible = false; return; }
    if (this.partie.slady) this.partie.slady.swiatlo = new WyrwyOkretu(okret);
    this.partie.grupa.visible = true;
    // tablice stanu płyt lustra → widoki puli GPU (migawka pisze wprost do nich)
    if (okret.stan.poza !== this.partie.poza) { this.partie.poza.set(okret.stan.poza); okret.stan.poza = this.partie.poza; }
    if (okret.stan.lot !== this.partie.lot) { this.partie.lot.set(okret.stan.lot); okret.stan.lot = this.partie.lot; }
    this.partie.wyslij(0, okret.stan.n);
    okret.stan.wezLotBrud(() => {}); this.partie.wyslijLot(null, 0, true);
    this.zapisz(); this.zapisz();
    for (const B of this.bryly.values()) B.resetWidocznosci();
    okret.brylyBrudne = true;
    const B = this.brylyDla(okret);
    for (const b of this.bryly.values()) b.siatka.visible = b === B;
    B.podepnijTeksture();
  }
  /** Rama M po kroku fizyki → para (poprzednia, bieżąca) do interpolacji. */
  zapisz() {
    const r = this.okret.model.ramaM, p = this.prev, c = this.cur;
    p.o[0] = c.o[0]; p.o[1] = c.o[1]; p.o[2] = c.o[2]; p.q.set(c.q);
    c.o[0] = r.o[0]; c.o[1] = r.o[1]; c.o[2] = r.o[2];
    macierzNaKwat(r.R, c.q, 0);
  }
  /** Rama obrazu w chwili alpha (układ fizyki), wysyłka zmienionych póz i lotu płyt; zwraca liczbę wysłanych obiektów. */
  klatka(alpha, czasObrazu) {
    const p = this.prev, c = this.cur, R = this.rama;
    for (let q = 0; q < 3; q++) R.pos[q] = p.o[q] + (c.o[q] - p.o[q]) * alpha;
    let d = 0; for (let q = 0; q < 4; q++) d += p.q[q] * c.q[q];
    const sg = d < 0 ? -1 : 1, qa = this._qa;
    for (let q = 0; q < 4; q++) qa[q] = p.q[q] + (sg * c.q[q] - p.q[q]) * alpha;
    const ql = Math.sqrt(qa[0] * qa[0] + qa[1] * qa[1] + qa[2] * qa[2] + qa[3] * qa[3]) || 1;
    for (let q = 0; q < 4; q++) qa[q] /= ql;
    kwatNaMacierz(qa, 0, R.R);
    this.partie.ustawRame(R);
    const ok = this.okret;
    this.partie.zasilanie?.ustaw(ok, this.dysze?.ciag);
    this.partie.ustawLot(czasObrazu, ok.stan.tBazy, R, ok.stan.kotwica);
    ustawDrgania(this.drg, ok.drgania, alpha);
    ok.stan.wezLotBrud(this._wyslijLot);
    const n = this.partie.wyslij(ok.stan.brudLo, ok.stan.brudHi, ok.stan.brudne) + this._wyslaneLot;
    ok.stan.wezBrud();
    this._wyslaneLot = 0;
    const B = this.brylyDla(ok);
    const ruch = ok.brylyBrudne;
    if (ok.brylyBrudne) { B.ustawWezly(ok.X, ok.czescWezla); B.aktualizujWidocznosc(ok); B.ustawStan(ok.zerw, this.rany?.belki); ok.brylyBrudne = false; }
    this.rany?.klatka(ok, ruch);
    const q = this.drg.q.value;
    const zapas = (Math.abs(q.x) + Math.abs(q.y)) * (2 / 3) + 2 * Math.abs(q.z) * this.drg.r.value;
    B.geo.boundingSphere.radius = B.promien + zapas + 1;
    this.partie.ustawKule(ok.stan.wolne, zapas);
    return n;
  }
  brylyDla(ok) {
    let B = this.bryly.get(ok.sz);
    if (!B) {
      B = new BelkiBryly(ok.sz, this.matBelek, this.drg);
      B.material.uniforms.slady = this.partie.u.slady;
      B.siatka.visible = false;
      B.siatka.castShadow = false;
      // widoczność spod płyt — w tle (worker powłoki); do wyniku wszystkie połówki
      if (this._liczWidocznosc) {
        this._liczWidocznosc(this.d, ok.sz).then((w) => {
          if (!w || w.blad) return;
          B.ustawDaneWidocznosci(w); B.sterczace = w.sterczace;
          if (this.okret) this.okret.brylyBrudne = true;
        });
      }
      this.partie.grupa.add(B.siatka);
      this.bryly.set(ok.sz, B);
    }
    return B;
  }
  /** Belki pod klapami dołączają do rysunku: przez otwarty pancerz widać szkielet. Raz na okręt (reguła tylko dokłada). */
  odslonPodKlapami(klapy) {
    const B = this.okret && this.brylyDla(this.okret);
    if (!B?.wid || B.podKlapami === B.wid) return;
    B.podKlapami = B.wid;
    for (const k of klapy) { B.wid.odpadl(k.o); for (const i of k.z) B.wid.odpadl(i); }
    B._dopisz();
  }
  /** Nowe cięcie gorącą wiązką (rekord `ZD_RZAZU` od pozycji i). */
  ciecie(D, i) {
    if (this.partie.slady && this.okret) (this.rany ||= new RanyCiecia(this.partie, this.partie.z)).rekord(this.okret, D, i);
  }
  /** Okręt usunięty: zakres puli płyt, partie belek. */
  zwolnij() {
    this.rany?.zwolnij();
    this.partie.zwolnij();
    for (const B of this.bryly.values()) B.zwolnij();
    this.bryly.clear();
    this.okret = null;
  }
}

/**
 * Wszystkie okręty sceny szkieletu w Core3D: grupa na początku fizyki, obrazy okrętów, dysze gracza, iskry.
 * opcje: { liczWidocznosc(d, sz) → Promise | null }.
 */
export class SwiatOkretow3D {
  constructor(opcje = {}) {
    this.grupa = new THREE.Group();
    this.grupa.name = 'okręty szkieletu (nowa gra)';
    this.kierunekSlonca = new THREE.Vector3(0.4, -0.3, 0.86).normalize();
    // mapa otoczenia płyt (niebo dema, obracane za słońcem) — raz, przed materiałami
    this.envMap = teksturaOtoczenia(Core3D.renderer);
    // NOWY WYGLĄD (hak światła, cień ciał, faza, światła własne, mapa „kosmos”) — tylko gra (`nowyWyglad: true` w `start.js`);
    // dema (`dema/warp-lejek`) zostają przy dawnym obrazie
    this.nowyWyglad = opcje.nowyWyglad === true;
    this.envMapNowy = this.nowyWyglad ? teksturaOtoczeniaKosmos(Core3D.renderer) : null;
    /** Obrót mapy otoczenia za Słońcem (`klatka`). Materiał spoza płyt z tą mapą: `envMapRotation = obrotOtoczenia`. */
    this.obrotOtoczenia = new THREE.Euler();
    this.liczWidocznosc = opcje.liczWidocznosc || null;
    // graf raz: pule płyt z materiałem bazowym, materiał bazowy belek (tekstura węzłów i drgania per obiekt)
    this.zasoby = new ZasobyPlyt({ envMap: this.envMap, envMapIntensity: OTOCZENIE_OKRETOW.moc, envMapNowy: this.envMapNowy, nowyWyglad: this.nowyWyglad, slonce: this.kierunekSlonca });
    this.matBelek = materialBelek(null, this.kierunekSlonca, this.zasoby.drg, { nowyWyglad: this.nowyWyglad, slady: this.zasoby.slady });
    // widoczność belek spod płyt — raz na szkielet (wynik workera wspólny dla okrętów tego modelu)
    this._widocznosc = new Map();
    /** Słuchacze przełącznika wyglądu kadłuba (wieże — `src/gra/walka/efekty.js`). */
    this.naZmianeWygladu = [];
    this.obrazy = [];                 // w kolejności `fiz.okrety` (gracz pierwszy)
    this.trybLod = -1;
    this.poId = new Map();
    this.fiz = null;
    this.dysze = new DyszeObraz(176, this);  // 84 na dysze i wieniec ciągu wstecznego gracza (superkapitał: 12 silników po 6 strug)
    this.oslony = null;
    this.oslonyModeli = new Map();
    this.dyszeGracza = null;
    /** Silniki jako mechanizmy (Aquila, Olimp); dema okrętów zostają przy dawnych. */
    this.silniki = this.nowyWyglad && opcje.gondole === true ? new SilnikiGry(this) : null;
    this.iskry = new IskryObraz({ max: ISKRY_GRY.max, ziarno: 0x1f2e3d });
    this.iskry.siatka.castShadow = false;
    this.grupa.add(...this.dysze.siatki, this.iskry.siatka);
    this._los = prng(0x15c2a);
    this._budzet = ISKRY_GRY.naKrok;
    this._emit = (x, y, z, vx, vy, vz, zycie, temp) => this._iskra(x, y, z, vx, vy, vz, zycie, temp);
    // AGENT (krok 2 — dług FLOAT32): początek pierścienia iskier (układ fizyki) — „lepki”: przeskakuje za graczem
    // dalej niż `POCZATEK_ISKIER.odjazd`, żywe iskry przesuwane o różnicę (pierścień CPU, wysyłka całości)
    this.poczIskier = [0, 0, 0];
    this.stat = { wyslane: 0, klatki: 0, oddaneMB: 0 };
    this._czekaKopie = false; this._nrKopii = 0;
    /** false — gracz (płyty, belki, dysze) niewidoczny (pomiar widoczności narzędzi: obraz z graczem i bez). */
    this.pokazGracza = true;
    this._wRozgrzewce = false;
    Core3D.scene.add(this.grupa);
    // światła własne okrętów w cieniu ciał (krok `Core3D.fx` — siatka świateł; `swiatlaWlasne.js`)
    this._krokSwiatel = this.nowyWyglad ? zarejestrujSwiatlaWlasne(this) : null;
    if (this.nowyWyglad) {
      this.swiatloWyrw = new SwiatloWyrw();
      this.swiatloWyrw.podepnij(Core3D, this);
      this.kadrZlomu = new KadrZlomu();
      Core3D.addFxStep({ name: 'widoczność złomu', order: 13, update: () => this.ustawZlom() });
    }
  }
  /** Po synchronizacji macierzy światła, przed rysowaniem mapy cienia i obrazu. */
  ustawZlom() {
    const kadr = this.kadrZlomu;
    kadr.ustaw(Core3D.getPassCamera(true), RenderWorld.viewHeight, Core3D._sunShadowLight, CIEN_LOTU.tryb.value, CIEN_LOTU.duzeOd.value);
    for (let i = 0; i < this.obrazy.length; i++) {
      const ob = this.obrazy[i], st = ob.okret.stan;
      ob.partie.zlom.aktualizuj(kadr, st.wolne, this.grupa.position, st.kotwica);
      ob.partie.szyby?.aktualizuj(kadr, st.wolne, this.grupa.position, st.kotwica);
    }
  }
  /** Początek fizyki w scenie Core3D (double). */
  ustawPoczatek(x, y, z = 0) {
    this.grupa.position.set(x, y, z);
    this.grupa.updateMatrixWorld(true);
  }
  /** Scena fizyki (lustro) — obraz na każdy okręt (po id). */
  podepnijScene(fiz) {
    this.fiz = fiz;
    this.podepnijWszystkie();
  }
  _widocznoscDla(d, sz) {
    if (!this.liczWidocznosc) return null;
    let p = this._widocznosc.get(sz);
    if (!p) { p = this.liczWidocznosc(d, sz); this._widocznosc.set(sz, p); }
    return p;
  }
  /**
   * Obrazy = okręty lustra (po id): nowy okręt — obraz (zakres puli, kopie materiałów), znikły — zwrot; okręt podmieniony
   * resetem (ten sam id, nowy obiekt) — podpięcie. Zwraca { dodane, usuniete }. Woła strona po wyniku rozkazu dodania /
   * usunięcia i po resecie.
   */
  synchronizuj() {
    const fiz = this.fiz, zywe = new Map();
    let dodane = 0, usuniete = 0;
    // Najpierw zwrot zakresów płyt. Przy wymianie całych flot obie bitwy nie muszą mieścić się w puli naraz.
    for (const ok of fiz.okrety) zywe.set(ok.id, ok.d);
    for (const [id, ob] of this.poId) {
      if (zywe.get(id) !== ob.d) { this._usunObraz(id); usuniete++; }
    }
    for (const ok of fiz.okrety) {
      let ob = this.poId.get(ok.id);
      if (!ob) {
        ob = new ObrazOkretu(ok.d, ok.d.nazwa || ok.d.klucz, this.zasoby, this.matBelek, (d, sz) => this._widocznoscDla(d, sz));
        this._wspolnyCien(ob.partie.materialy);
        this.poId.set(ok.id, ob);
        this.grupa.add(ob.partie.grupa);
        dodane++;
      }
      if (ob.okret !== ok) {
        ob.podepnij(ok);
        const rozstaw = ok === fiz.gracz ? DYSZE_MODELI[ok.d.klucz] || rozstawDysz(ok.d) : {};
        ob.dysze = this.nowyWyglad || ok === fiz.gracz ? new DyszeOkretu(ok, rozstaw, ob.partie.zasilanie) : null;
      }
    }
    this.obrazy.length = 0;
    for (const ok of fiz.okrety) this.obrazy.push(this.poId.get(ok.id));
    this.dyszeGracza = this.obrazGracza()?.dysze || null;
    if (this.oslony?.d !== fiz.gracz?.d) {
      if (this.oslony) for (const s of this.oslony.siatki) s.visible = false;
      this.oslony = this.nowyWyglad && this.dyszeGracza?.glowne.length ? this._oslonyModelu(fiz.gracz.d) : null;
    }
    this.silniki?.synchronizuj();
    this._podepnijOslony();
    return { dodane, usuniete };
  }
  /**
   * AGENT: three r183 trzyma węzły mapy cienia osobno dla każdego materiału (pułapka 19), więc kopia materiału na okręt budowała
   * shader cienia od nowa w klatce, w której okręt dochodzi (~30 ms). Kopie dostają węzły bazy: ten sam graf, ten sam program.
   */
  _wspolnyCien(materialy) {
    const r = Core3D.renderer;
    if (typeof r?._getShadowNodes !== 'function' || !(r._cacheShadowNodes instanceof WeakMap)) return;
    const baza = r._getShadowNodes(this.zasoby.materialDawny);
    for (const m of materialy) r._cacheShadowNodes.set(m, { ...baza, version: m.version });
  }
  /** Dawne klapy ciągu wstecznego tylko przy dawnych silnikach: gondola hamuje własnymi częściami. */
  _podepnijOslony() {
    const D = this.dyszeGracza;
    if (D) D.oslony = D.gondole ? null : this.oslony;
  }
  /** Bryły gondoli z workera na okręty i do rozgrzewki: po `podepnijScene`, przed `warmup.flush` i oddaniem trójkątów modeli. */
  async wczytajSilniki() {
    if (!this.silniki) return;
    for (const k of Object.keys(this.fiz.modele)) this.silniki.przygotuj(this.fiz.dane(k));
    await this.silniki.start();
    this._podepnijOslony();
  }
  /** Przełącznik F2 „Silniki Aquili i Olimpu”, na żywo. */
  ustawSilniki(nowe) { this.silniki?.wlacz(nowe); this._podepnijOslony(); }
  _oslonyModelu(d) {
    if (!this.oslonyModeli.has(d)) {
      const o = new OslonySilnikow(this, d);
      for (const s of o.siatki) s.visible = false;
      this.grupa.add(...o.siatki);
      this.oslonyModeli.set(d, o);
    }
    return this.oslonyModeli.get(d);
  }
  _usunObraz(id) { const ob = this.poId.get(id); if (!ob) return; ob.zwolnij(); this.poId.delete(id); }
  /** Po resecie sceny fizyki (nowe obiekty okrętów w lustrze): obrazy na nowe okręty, dysze gracza od nowa. */
  podepnijWszystkie() {
    this.synchronizuj();
    this.iskry.wyczysc();
  }
  /**
   * Wygląd kadłuba (przełącznik w grze „Kadłub: nowy / dawny”, na żywo): materiały płyt wszystkich okrętów (oba rozgrzane),
   * uniform `SWIATLO_KADLUBA.nowy` (płyty, belki, wieże). Okręty dodane później biorą wygląd z `zasoby.nowy`.
   */
  ustawWyglad(nowy) {
    nowy = !!nowy && this.nowyWyglad;
    this.zasoby.nowy = nowy;
    SWIATLO_KADLUBA.nowy.value = nowy ? 1 : 0;
    for (const ob of this.poId.values()) ob.partie.ustawWyglad(nowy);
    for (const f of this.naZmianeWygladu) f(nowy);
    return nowy;
  }
  obrazGracza() { return this.fiz?.gracz ? this.poId.get(this.fiz.gracz.id) || null : null; }
  obrazOkretu(ok) { return ok ? this.poId.get(ok.id) || null : null; }

  ustawLod(cam) {
    for (let i = 0; i < this.obrazy.length; i++) {
      const ob = this.obrazy[i], b = ob.d.obrys;
      // Superkapitał ma płyty i detal tyle razy większe, ile wynosi jego `oczko`, a z połowy tej różnicy korzysta wcześniejszy lżejszy poziom.
      const px = dlugoscNaEkranie(cam, this.grupa.position, ob.rama.pos, b.x1 - b.x0);
      ob.partie.ustawLod(px * 2 / (1 + (ob.d.oczko || 1)), this.trybLod);
      this.silniki?.ustawLod(ob, px, this.trybLod);
    }
  }

  _iskra(x, y, z, vx, vy, vz, zycie, temp = 4) {
    if (this._budzet <= 0) return;
    this._budzet--;
    const L = this._los;
    const P = this.poczIskier;
    this.iskry.pula.dodaj(x - P[0], y - P[1], z - P[2], vx, vy, vz, this.fiz.czas, zycie, L(), 0.7 + 0.7 * L(), temp * (0.8 + 0.45 * L()));
  }
  _snop(x, y, z, nx, ny, nz, n, v0, v1, bx, by, bz) {
    const L = this._los;
    for (let i = 0; i < n; i++) {
      let ux = L() * 2 - 1, uy = L() * 2 - 1, uz = L() * 2 - 1;
      const dd = ux * nx + uy * ny + uz * nz;
      if (dd < 0) { ux -= 2 * dd * nx; uy -= 2 * dd * ny; uz -= 2 * dd * nz; }
      const l = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1, v = v0 + (v1 - v0) * L();
      ux = ux / l * 0.6 + nx * 0.55; uy = uy / l * 0.6 + ny * 0.55; uz = uz / l * 0.6 + nz * 0.55;
      this._iskra(x, y, z, bx + ux * v, by + uy * v, bz + uz * v, 0.3 + 1.2 * L() * L());
    }
  }
  /**
   * Po każdym kroku fizyki (z migawki workera): dysze gracza (automat zaworów w kroku), iskry styku,
   * zerwanych belek i oderwanych płyt (kierunki z fizyki zdarzenia — `iskryFizyka.js`), para ram do interpolacji.
   */
  poKroku(stery = null) {
    const fiz = this.fiz;
    this._budzet = ISKRY_GRY.naKrok;
    // ster dysz z migawki kroku; stery pilota (omijają histerezę zaworu) — z rozkazu strony, nie z wejścia lustra
    if (this.dyszeGracza) this.dyszeGracza.steruj(fiz.sterDysz, DT, stery, fiz.atmosfera?.naGruncie || fiz.atmosfera?.rozbity, fiz.napedStan?.hiper);
    this.silniki?.poKroku(fiz, DT);
    const stykN = ISKRY_GRY.stykuNaKrok, L = this._los, E = this._emit;
    for (const p of fiz.pary) iskryStyku(p.styk.slady, p.styk.nSladow, stykN, L, E);
    if (fiz.taran?.aktywny) iskryStyku(fiz.cel.styk.slady, fiz.cel.styk.nSladow, stykN, L, E);
    // nowe dziury w płytach (rdzeń: `walka/lamanie.js`, ZD_DZIURY)
    const Dz = fiz.noweDziury;
    if (Dz) for (let j = 0; j < Dz.length; j += ZD_DZIURY) this.poId.get(Dz[j])?.partie.slady?.dziura(Dz[j + 1], Dz[j + 2], Dz[j + 3], Dz[j + 4], Dz[j + 5], Dz[j + 6], fiz.czas);
    // cięcia gorącą wiązką (`walka/rzaz.js`)
    const Rz = fiz.noweRzazy;
    if (Rz) for (let j = 0; j < Rz.length; j += ZD_RZAZU) this.poId.get(Rz[j])?.ciecie(Rz, j);
    fiz.okrety.forEach((ok, i) => {
      const ob = this.obrazy[i];
      if (ob?.rany && ob.okret === ok) this._iskryRany(ob.rany, ok, fiz.czas);
      if (ob && ob.okret === ok) ob.zapisz();
      if (ok.zniszczony) ob?.partie.slady?.swiatlo?.zgas(fiz.czas);
      const b = ok.model.bodies[0], v = b.vel, zr = ok.zerwane;
      for (let k = 0; k < zr.length; k += 9) iskryBelki(zr[k], zr[k + 1], zr[k + 2], zr[k + 6], zr[k + 7], zr[k + 8], zr[k + 3], zr[k + 4], zr[k + 5], 3, L, E);
      for (const z of ok.stan.zdarzenia) {
        ob?.partie.slady?.oderwanie(ok, z, fiz.czas);
        iskryPlyty(z.x, z.y, z.z, z.vx, z.vy, z.vz, v.x, v.y, v.z, b.pos.x, b.pos.y, 5, L, E);
      }
      // stłuczona szyba nie sypie iskrami — jej kawałki rysuje karta z rekordu lotu (`odlamkiSzyb.js`)
      for (const z of ok.stan.rozbicia) if (!z.szklo) this._snop(z.x, z.y, z.z, z.nx, z.ny, z.nz, 6, 25, 140, z.hx, z.hy, z.hz);
    });
  }
  /** Stopiony metal pryska ze świeżo ciętych ścian. */
  _iskryRany(rany, ok, czas) {
    const L = this._los, v = ok.model.bodies[0].vel;
    for (let k = 0; k < 14; k++) {
      if (!rany.swiezyPunkt(ok, czas, L, _iskraRany)) continue;
      this._emit(_iskraRany[0], _iskraRany[1], _iskraRany[2], v.x + (L() - 0.5) * 150, v.y + (L() - 0.5) * 150, v.z + (L() - 0.5) * 150, 0.5 + 1.3 * L(), 4);
    }
  }
  /**
   * Lepki początek pierścienia iskier: gracz dalej niż `POCZATEK_ISKIER.odjazd` od niego → przeskok i przesuw ŻYWYCH
   * (w skoku co 1–4 klatki). Wysyłka tylko slotów [0, uzyte) i tylko gdy jakaś iskra żyje (martwe się nie rysują —
   * ich dane mogą zostać względem starego początku); dawniej pełny bufor (~590 KB) przy każdym przeskoku.
   */
  _przesunIskry(p, czasObrazu) {
    const P = this.poczIskier, dx = p[0] - P[0], dy = p[1] - P[1], dz = p[2] - P[2];
    if (dx * dx + dy * dy + dz * dz <= POCZATEK_ISKIER.odjazd * POCZATEK_ISKIER.odjazd) return;
    P[0] = p[0]; P[1] = p[1]; P[2] = p[2];
    const pula = this.iskry.pula, d = pula.dane, F = ISKRA_FLOAT;
    let zywe = 0;
    for (let i = 0; i < pula.uzyte; i++) {
      const o = i * F;
      if (d[o + 3] + d[o + 7] < czasObrazu) continue;   // t0 + życie: zgasła
      d[o] -= dx; d[o + 1] -= dy; d[o + 2] -= dz; zywe++;
    }
    if (zywe > 0) pula.doUzytych = true;
    this.iskry.siatka.position.set(P[0], P[1], P[2]);
    this.iskry.siatka.updateMatrixWorld();
    this.stat.przesuwyIskier = (this.stat.przesuwyIskier || 0) + 1;
  }
  /** Snop iskier trafienia (wynik strzału fizyki: punkt `swiat`, normalna `nSw`, okręt). */
  /** `nMaks` — sufit liczby iskier snopa (broń maszyn: rakiety i torpedy ≤ 30, `src/gra/walka/efekty.js`). */
  iskryStrzalu(w, bronId, nMaks = Infinity) {
    if (!w || !w.traf) return;
    const okS = typeof w.okret === 'number' ? this.fiz.okrety[w.okret] : w.okret;
    if (!okS) return;
    const bron = BRONIE[bronId], v = okS.model.bodies[0].vel;
    let n = bron.wybuch > 0 ? 160 : bron.obrazenia > 100 ? 90 : 10;
    if (n > nMaks) n = nMaks;
    const vmax = bron.wybuch > 0 ? 420 : bron.obrazenia > 100 ? 320 : 180;
    this._budzet = Math.max(this._budzet, n);
    this._snop(w.swiat[0], w.swiat[1], w.swiat[2], w.nSw[0], w.nSw[1], w.nSw[2], n, 40, vmax, v.x, v.y, v.z);
  }
  /** Obrót łuny w mapie otoczenia po ustaleniu kierunku światła dla bieżącego kadru. */
  obrocOtoczenie() {
    const az = Math.atan2(this.kierunekSlonca.y, this.kierunekSlonca.x);
    const kz = this.kierunekSlonca.z, el = Math.asin(Math.max(-1, Math.min(1, kz)));
    // three (od r184) obraca mapę tak jak obiekt: kąty Eulera to obrót nieba, a kolejność ZYX najpierw podnosi łunę, potem kręci nią
    // w azymucie. Łuna wypieczona na elewacji e0 ląduje na e0 − y; −y = elewacja światła − 49° (łuna „kosmos” na 49° → na kierunku światła; dawna, wypieczona na 34°, zostaje
    // 15° pod nim jak dotąd).
    const pochyl = el - OTOCZENIE_KOSMOS.elOtoczenia * Math.PI / 180;
    const obrot = this.obrotOtoczenia.set(0, this.nowyWyglad ? -pochyl : 0, az, 'ZYX');
    for (let i = 0; i < this.obrazy.length; i++) { const ob = this.obrazy[i]; for (let k = 0; k < ob.partie.materialy.length; k++) ob.partie.materialy[k].envMapRotation.copy(obrot); }
  }
  /**
   * Klatka obrazu: rama każdego okrętu w chwili alpha, płyty w locie (czas obrazu), dysze,
   * iskry. W grze dopiero ta rama wyznacza cel kamery, więc obrót mapy wykonuje strona po kamerze.
   */
  klatka(alpha, czasObrazu, obrotPoKamerze = false) {
    let wyslane = 0;
    if (obrotPoKamerze !== true) this.obrocOtoczenie();
    for (let i = 0; i < this.obrazy.length; i++) { const ob = this.obrazy[i]; if (ob.okret) wyslane += ob.klatka(alpha, czasObrazu); }
    if (this.zasoby.slady) this.zasoby.slady.czas.value = czasObrazu;
    this.zasoby.koniecKlatki();
    // model, któremu worker liczył fazę krawędzi jeszcze po odsłonięciu gry
    if (this._czekaKopie && ++this._nrKopii % 60 === 0) this._oddajKopie(1);
    const og = this.obrazGracza();
    // początek pul dysz = rama gracza tej klatki; iskry — lepki początek (przesuw żywych przy odjeździe)
    if (og) { const p = og.rama.pos; this.dysze.poczatek(p[0], p[1], p[2]); this.oslony?.poczatek(p[0], p[1], p[2], this.dyszeGracza?.rewers || 0, czasObrazu); this._przesunIskry(p, czasObrazu); }
    else this.dysze.poczatek();
    if (og && og.partie.grupa.visible !== this.pokazGracza) og.partie.grupa.visible = this.pokazGracza;
    this.silniki?.klatka();
    if (this.dyszeGracza && og && this.pokazGracza) this.dysze.dodaj(this.dyszeGracza, og.rama, czasObrazu);
    // NPC na jałowym mają żar w modelu. Poza zapłonem i gaszeniem nie zajmują puli strug gracza.
    for (let i = 0; i < this.obrazy.length; i++) {
      const ob = this.obrazy[i], Z = ob.partie.zasilanie;
      if (ob !== og && Z && (Z.dym > 0 || Z.blysk > 0) && ob.partie.grupa.visible) this.dysze.dodaj(ob.dysze, ob.rama, czasObrazu);
    }
    this.dysze.koniec(); this.oslony?.koniec();
    this.iskry.aktualizuj(czasObrazu);
    this.stat.wyslane = wyslane; this.stat.klatki++;
    return wyslane;
  }
  /**
   * Prostokąt rzutu kuli gracza na ekran (px CSS okna w × h) kamerą passa gry ostatniej klatki (pochyloną albo wolną)
   * — narzędzia (`__gra.rzutGracza`, pomiar widoczności jednego świata).
   */
  rzutGracza(w, h) {
    const og = this.obrazGracza();
    if (!og) return null;
    const c = Core3D.getPassCamera(true), p = og.rama.pos, o = this.grupa.position, r = this.fiz.gracz.d.promien;
    const v = _rzut.set(o.x + p[0], o.y + p[1], o.z + p[2]).project(c);
    const cx = (v.x + 1) / 2 * w, cy = (1 - v.y) / 2 * h, glebia = v.z;
    const e = _rzut.set(o.x + p[0] + r, o.y + p[1], o.z + p[2]).project(c);
    const rp = Math.max(4, Math.abs(e.x * w / 2 - (cx / w * 2 - 1) * w / 2));
    return { cx, cy, r: rp, glebia, x0: cx - rp, y0: cy - rp, x1: cx + rp, y1: cy + rp };
  }
  /**
   * Koniec wczytywania (`start.js`, jeszcze pod kurtyną): geometrie wszystkich modeli idą na kartę, a strona oddaje ich kopie i dane
   * obrazu partii. Kto potrzebuje z nich czegoś w biegu, liczy to przed tą chwilą, jak wyloty dysz okrętów dodawanych z panelu flot.
   */
  poWczytaniu() {
    for (const k of Object.keys(this.fiz.modele)) {
      const d = this.fiz.dane(k);
      if (this.nowyWyglad) wylotyModelu(d);
      barwyModelu(d);      // klapy okrętu wybranego w F2 powstają dopiero w locie
      this.stat.oddaneMB += oddajPartie(d) / 1e6;
    }
    this._nrKopii = 0;
    this._oddajKopie(Infinity);
  }
  _oddajKopie(ile) {
    if (ile === Infinity && this.silniki) this.stat.oddaneMB += this.silniki.oddajKopie(Core3D.renderer) / 1e6;
    const w = this.zasoby.oddajKopie(Core3D.renderer, ile);
    this.stat.oddaneMB += w.bajty / 1e6;
    this._czekaKopie = w.czeka > 0;
  }
  /** Siatki do rozgrzewki (wszystkie pokazane na czas kompilacji przez rejestr). */
  siatkiRozgrzewki() {
    const out = [];
    for (const ob of this.obrazy) {
      for (const s of ob.partie.siatki) out.push(s);
      if (ob.okret) { const B = ob.brylyDla(ob.okret); B.podepnijTeksture(); B.ustawWezly(ob.okret.X); B.ustawStan(ob.okret.zerw); out.push(B.siatka); }
    }
    return out;
  }
  /** Przebieg głębi z bliska (`glebiaKadluba.js`): głębia i kadłub bez jej zapisu w obu wyglądach. Do końca tych kompilacji
   *  okręty rysują się bez przebiegu. */
  _rozgrzejGlebie() {
    const kadluby = () => this.obrazy.map((ob) => ob.partie.siatki[0]);
    const bezZapisu = (wyglad) => ({ apply: (s) => {
      const P = this.obrazy.find((ob) => ob.partie.siatki[0] === s)?.partie, m0 = s.material;
      if (!P) return null;
      s.material = P.glebia.pary.get(P[wyglad]);
      return () => { s.material = m0; };
    } });
    const zDziurami = { apply: (s) => {
      const g = this.obrazy.find((ob) => ob.partie.glebia.siatka === s)?.partie.glebia, m0 = s.material;
      if (!g) return null;
      s.material = g.zDziurami;
      return () => { s.material = m0; };
    } };
    const wpisy = [
      Core3D.warmup.add({ name: 'okręty szkieletu: sama głębia płyt', objects: () => this.obrazy.map((ob) => ob.partie.glebia.siatka), phase: 'loading' }),
      Core3D.warmup.add({ name: 'okręty szkieletu: sama głębia płyt z dziurami', objects: () => this.obrazy.map((ob) => ob.partie.glebia.siatka), phase: 'loading', variant: zDziurami }),
      Core3D.warmup.add({ name: 'okręty szkieletu: płyty po przebiegu głębi', objects: kadluby, phase: 'loading', variant: bezZapisu('mNowy') }),
      Core3D.warmup.add({ name: 'okręty szkieletu: płyty po przebiegu głębi (drugi wygląd)', objects: kadluby, phase: 'loading', variant: bezZapisu('mDawny') })
    ];
    Promise.all(wpisy.map((w) => w.promise)).then((ok) => { this.zasoby.glebiaGotowa = ok.every(Boolean); });
  }
  /** Wpisy rejestru rozgrzewki Core3D (pass gry i pass mapy cienia). Wołać po `podepnijScene`, przed `warmup.flush`. */
  zglosRozgrzewke(modeleGracza = []) {
    if (this.nowyWyglad) for (const k of modeleGracza) if (this.fiz.modele[k]) this._oslonyModelu(this.fiz.dane(k));
    // Okręty z panelu flot bez kukły startowej korzystają z tych samych materiałów i układu
    // wierzchołków. Naprawę siatki, wpis PBR i fazowanie przygotuj przed pierwszą bitwą.
    for (const k of Object.keys(this.fiz.modele)) {
      if (this.zasoby.geometrie.has(k)) continue;
      const d = this.fiz.dane(k);
      this.zasoby.geometria(d, ukryteCzesci(d), { naprawa: true });
    }
    Core3D.warmup.add({ name: 'okręty szkieletu: płyty i bryły belek', objects: () => this.siatkiRozgrzewki(), phase: 'loading' });
    // drugi wygląd kadłuba (dawny / nowy — inna mapa otoczenia, inny program): te same siatki z drugim materiałem
    const drugi = { apply: (s) => {
      const ob = this.obrazy.find((o) => o.partie.siatki.includes(s));
      if (!ob) return null;
      const m0 = s.material;
      s.material = m0 === ob.partie.mNowy ? ob.partie.mDawny : ob.partie.mNowy;
      return () => { s.material = m0; };
    } };
    if (this.nowyWyglad) Core3D.warmup.add({ name: 'okręty szkieletu: płyty (drugi wygląd kadłuba)', objects: () => this.obrazy.flatMap((ob) => ob.partie.siatki), phase: 'loading', variant: drugi });
    if (this.nowyWyglad && this.obrazy.length && modeleGracza.length) {
      // Po wymianie gracza i usunięciu kukieł znika ostatni materiał startowy. Trwała kopia
      // trzyma program płyt także w przerwie między usunięciem a pierwszym rysunkiem nowej floty.
      const P = this.obrazy[0].partie;
      const wzor = this.wzorPlyt = new THREE.Mesh(P.siatki[0].geometry, this.zasoby.material);
      wzor.material.uniforms = P.u;
      wzor.receiveShadow = true;
      Core3D.warmup.add({ name: 'okręty szkieletu: wzór płyt dla nowych okrętów', objects: [wzor], phase: 'loading' });
    }
    if (this.nowyWyglad) Core3D.warmup.add({ name: 'okręty szkieletu: ściana cięcia', objects: () => {
      const g = new THREE.BufferGeometry(), p = new Float32Array(9);
      g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p, 3)); g.setAttribute('rzaz', new THREE.BufferAttribute(new Float32Array(12), 4));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(3), 1));
      const ok = this.obrazy.find((ob) => ob.okret)?.okret;
      if (ok) rozgrzejRany(ok);
      const m = this.wzorRzazu = new THREE.Mesh(g, this.zasoby.materialRzazu);
      m.visible = false;
      this.grupa.add(m);
      return [m];
    }, phase: 'loading' });
    if (this.nowyWyglad) this._rozgrzejGlebie();
    Core3D.warmup.add({ name: 'okręty szkieletu: cień płyt', objects: () => this.obrazy.flatMap((ob) => ob.partie.siatki), phase: 'loading', shadow: true });
    const zeSzklem = [...this.zasoby.geometrie.values()].find((g) => g.szyby);
    if (zeSzklem) Core3D.warmup.add({ name: 'okręty szkieletu: szyby', objects: () => {
      const s = this.obrazy.find((o) => o.partie.szyby)?.partie.szyby.siatki[0];
      if (s) return [s];
      // żaden okręt z szybami nie stoi jeszcze w scenie (dochodzi z panelu flot): ten sam materiał na jego geometrii
      const m = new THREE.Mesh(zeSzklem.szyby.geo, this.zasoby.materialSzyb);
      m.visible = false;
      this.grupa.add(m);
      return [m];
    }, phase: 'loading' });
    if (zeSzklem) Core3D.warmup.add({ name: 'okręty szkieletu: odłamki szyb', objects: () => {
      const m = new THREE.Mesh(geometriaProbna(), this.zasoby.materialKawalkow);
      m.visible = false;
      this.grupa.add(m);
      return [m];
    }, phase: 'loading' });
    Core3D.warmup.add({ name: 'okręty szkieletu: dysze i iskry', objects: () => {
      this.dysze.doRozgrzewki();
      const siatki = [...this.dysze.siatki, this.iskry.siatka];
      for (const o of this.oslonyModeli.values()) { o.doRozgrzewki(); siatki.push(...o.siatki); }
      return siatki;
    }, phase: 'loading', variant: WARIANT_INSTANCJI });
  }
}
