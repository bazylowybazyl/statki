// ============================================================
// NOWA GRA — HOLOGRAM NAMIERZONEGO CELU (użytkownik 2026-12-27: „namierz statek z T, statek się pojawia w UI, mogę wybrać, co fokusują
// bronie, albo klikać LPM, strzelić tam, żeby celować w konkretną rzecz”). Bez ramki, z prawej nad pasem walki. Obraz: `src/3d/hologram/`
// (renderer Core3D, po poście), znaki części i obrys pola: kanwa nakładki. Okręt widać od strony gracza, trochę z góry.
//
// MYSZ (woła moduł walki, `src/gra/walka/modul.js`): krótki klik w część — automat i rakiety biją w nią, aż padnie (drugi klik zdejmuje),
// w goły kadłub — w ten punkt, obok okrętu — zdejmuje. Przytrzymany lewy przycisk strzela bronią w ręce dokładnie tam, gdzie kursor (`cel`).
// Nad hologramem menu kategorii i typów broni (`menuCelu.js`): kropki i chwyt myszą tylko z wybranej kategorii.
// Prawy przycisk (moduł interfejsu) obraca hologram dookoła i w pionie, żeby dosięgnąć części po drugiej stronie. Sam klik prawym oddaje widok od
// strony gracza, nowy cel też. Hologram nie kręci się sam: części uciekałyby spod kursora.
// Superbronie (`superbronie.js`) biorą ten sam punkt, Gungnir jeszcze linię cięcia przeciągniętą po hologramie (`linia`).
//
// RYTM: bryła modelu powstaje w osobnym wątku, gdy okręt pojawia się w świecie (`bryly.js`), materiały pod kurtyną; T niczego nie buduje.
// Rysunek okrętu 30 razy na sekundę, kwad z ostatnim obrazem i znaki w każdej klatce.
// ============================================================
import { Vector3 } from 'three/webgpu';
import { Core3D } from '../../3d/core3d.js';
import { wyslijZgloszenia } from '../../3d/zbieraczZgloszen.js';
import { HologramOkretu } from '../../3d/hologram/hologram.js';
import { BrylyHologramow } from '../../3d/hologram/bryly.js';
import { OBJ_MAT } from '../../3d/okretySzkielet/partia.js';
import { ksztaltTarczy } from '../../okrety-szkielet/tarcze/ksztalt.js';
import { wnetrznosciModelu } from '../../okrety-szkielet/wnetrznosci/dane.js';
import { celKursora } from '../../okrety-szkielet/walka/celowanie.js';
import { ZD_ROZDZIAL, ZD_TARCZA, ZD_TRAF, ZD_ZESTRZELENIE } from '../../okrety-szkielet/walka/walka.js';
import { prng } from '../../okrety-szkielet/stale.js';
import { OBW, STRONA, TARCZA_ZNAKU, ZLOTO } from './barwy.js';
import { BARWY_CZESCI, CZESC, CzesciCelu, indeksCzesci, kierunekWidoku, kierunekZLinii, obrocWidok, obrysPunktow, punktyPola, stopienCzesci } from './czesciCelu.js';
import { MenuCelu, wskaz } from './menuCelu.js';
import { luk, odcinek, tekst } from './rysik.js';
import { procentTekst } from './stanPasa.js';

/** Miejsce hologramu z projektu [jednostki pasa]: środek od środka ekranu, dół nad dolną krawędzią, wymiary. Gracz może go przestawić (`ukladGracza.js`). */
export const MIEJSCE_CELU = Object.freeze({ x: 670, dol: 232, w: 540, h: 262 });
const RYTM = 1 / 30;
/** [s] zniszczony okręt zostaje jeszcze chwilę na hologramie (rozpada się na oczach gracza) i gaśnie; wskazać już nic nie można. */
const WRAK = 3.2, WRAK_GASNIE = 0.8;
/** [s] oddany widok wraca pełnym tempem, choć kursor stoi jeszcze nad hologramem. */
const WRACA = 1.3;
/** [jednostki] promień chwytu części myszą; [px] najkrótsza linia cięcia Gungnira i najdłuższe drgnięcie, które jest jeszcze klikiem prawym. */
const CHWYT = 15, LINIA_PX = 12, KLIK_PX = 5;
/** W ilu miejscach linia cięcia sprawdza, czy leży na kadłubie. */
const PROB_LINII = 16;
const GORA = new Vector3(0, 0, 1), RAMKA = Object.freeze({ R: Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1]) });
/** Krycie znaku broni: stracona, zasłonięta, widoczna. */
const KRYCIE = Object.freeze([0.5, 0.34, 1]);

export class HologramCelu {
  /** ctx — kontekst gry, grodzie — wariant LOD Bellatora z grodziami. */
  constructor(ctx, grodzie = false) {
    this.ctx = ctx;
    this.holo = null; this.widok = null; this.ok = null; this.cz = null; this.model = '';
    /** Miejsce na ekranie [px CSS] razem z menu; puste — hologramu nie ma. Strefa interfejsu: napisy, ostrza i kadr bitwy ją omijają. */
    this.strefa = { x0: 0, y0: 0, x1: 0, y1: 0, cicha: true };
    /** Sam okręt, bez menu nad nim. */
    this.pole = { x0: 0, y0: 0, x1: 0, y1: 0 }; this.menu = new MenuCelu();
    this.nad = false; this.czesc = -1; this.jestPunkt = false; this.punkt = [0, 0, 0];
    /** Wskazana część: rodzaj i numer z `CZESC`, p — punkt kadłuba w ramie M celu, typ ≥ 0 — gracz wybrał z menu cały typ. Pilnuje jej moduł walki. */
    this.skup = { jest: false, rodzaj: 0, nr: 0, typ: -1, p: [0, 0, 0] };
    this.znaki = { linia: false, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, cel: false, c: [0, 0, 0], celOk: false, os: false, o: [0, 0, 0] };
    this.czas = 0; this._doRysunku = 0; this._moc = 0; this._przerwa = false; this._zd = null; this._id = -1; this._wrak = 0;
    this._kat = { az: 0, el: 0.6, dol: false, jest: false, reczny: false };
    /** Obracanie prawym przyciskiem w toku: { x, y (ostatni kursor), droga [px] } albo null. */
    this.obrot = null; this._wraca = 0; this._zaw = -1;
    this._kier = [0, 0, 1]; this._v = new Vector3(); this._gracz = [0, 0, 0];
    this._z = { kadlub: 1, kadlubDuch: 1, kadlubTraf: 0, tarcza: 1, tarczaDuch: 1, tarczaTraf: 0 };
    this._pole = null; this._polePx = new Float32Array(0); this._obrys = new Float32Array(2000); this._nObrysu = 0; this._blyski = Array.from({ length: 6 }, () => ({ x: 0, y: 0, t: -9 })); this._nrB = 0;
    this._px = new Float32Array(0); this._e = { x: 0, y: 0 }; this._o = [0, 0, 0]; this._d = [0, 0, 0]; this._opis = ''; this._kreski = [0, 0];
    this._atrapa = { id: 0, d: null, model: { ramaM: RAMKA, doRamy: (x, y, z, out) => { out[0] = x; out[1] = y; out[2] = z; } } }; this._okrety = [this._atrapa];
    this._la = [0, 0, 0]; this._lb = [0, 0, 0];
    this._rzut = (x, y, z, out) => this.holo.naEkran(this.widok, x, y, z, out);
    this._wKadlubie = (o) => this.holo._wKadlubie(this.ok, o);
    this.bryly = new BrylyHologramow({ objMat: OBJ_MAT, adres: (k, l) => new URL(`../../../assets/lod3d/${k === 'bellator' && grodzie ? 'bellator-grodzie' : k}-lod${l}.bin`, import.meta.url).href,
      blad: (t) => ctx.S.uwagi.push(`hologram celu — ${t}`) });
    this.stat = { ms: 0, blad: '' };
  }

  /** Materiały na pustej bryle; kompilacja w pierwszej klatce, pod kurtyną. */
  zbuduj() {
    const { modele } = this.ctx.fiz; let n = 0;
    for (const k in modele) n = Math.max(n, modele[k].M.n);
    this.holo = new HologramOkretu({ renderer: Core3D.renderer, pojemnosc: n, los: prng(0x401068) });
    this.widok = this.holo.dodajWidok({ nazwa: 'cel', fov: 14, margines: 0.12, okret: true });
    this.przygotuj();
  }

  /** Bryły modeli, których okręty są w świecie (start, dodanie okrętu, bitwa testowa). */
  przygotuj() { const { fiz } = this.ctx; for (const ok of fiz.okrety) if (ok !== fiz.gracz) this.bryly.zamow(ok.d); }

  zgas(powod) { this.holo = null; this.stat.blad = powod; this._pusto(); this.ctx.zglos?.(`interfejs: hologram celu — ${powod}`); }
  _pusto() { const s = this.strefa; this.obrot = null; s.x0 = s.y0 = s.x1 = s.y1 = 0; this.nad = false; this.menu.co = ''; this.czesc = -1; this.jestPunkt = false; }
  get widac() { return this.strefa.x1 > this.strefa.x0; }

  /** Kursor na zakładce, kaflu albo między nimi: zwykła strzałka zamiast celownika, klik nie strzela. */
  get nadMenu() { return this.nad && this.menu.co !== ''; }

  // ------------------------------------------------------------------------------------------------------ mysz (moduł walki i superbronie)
  /** Kursor nad hologramem: sprawdza też, co pod nim jest. */
  nadHologramem(x, y) {
    const s = this.pole, m = this.menu;
    this.nad = this.widac && !this._wrak && (!!this.obrot || (x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1)); m.co = '';
    if (this.widac && !this._wrak && !this.obrot && y < s.y0) this.nad = m.pod((x - this.strefa.x0) / this.s, (y - this.strefa.y0) / this.s);
    // w trakcie obracania kursor niczego nie wskazuje, a broń trzyma ostatni punkt
    if (!this.nad || this.obrot || m.co) { this.czesc = -1; this.jestPunkt = false; return this.nad; }
    this.czesc = this.cz.pod(x, y, this._px, CHWYT * this.s, m.kat, m.zawezenie(this.cz, this.skup));
    this.jestPunkt = this._naKadlubie(x, y, this.punkt);
    return true;
  }
  zacznijObrot(x, y) { this.obrot = { x, y, droga: 0 }; }
  /** Kilka pierwszych pikseli to jeszcze klik. */
  obracaj(x, y) {
    const O = this.obrot, dx = x - O.x, dy = y - O.y;
    O.droga += Math.abs(dx) + Math.abs(dy); O.x = x; O.y = y;
    if (O.droga > KLIK_PX) { obrocWidok(this._kat, dx / this.s, dy / this.s); this._doRysunku = 0; }
  }
  /** Koniec obracania; true — to był sam klik. */
  skonczObrot() { const klik = !!this.obrot && this.obrot.droga <= KLIK_PX; this.obrot = null; return klik; }
  /** Widok wraca płynnie na stronę gracza. */
  oddajWidok() { this._kat.reczny = false; this._wraca = WRACA; }

  /** Punkt kadłuba pod kursorem (rama M celu). */
  _naKadlubie(x, y, out) {
    this.holo.promien(this.widok, x, y, this._o, this._d); this._atrapa.d = this.ok.d;
    const { _o: o, _d: d } = this, t = celKursora(this._okrety, o[0], o[1], o[2], d[0], d[1], d[2]);
    if (!t) return false;
    out[0] = t.lokalny[0]; out[1] = t.lokalny[1]; out[2] = t.lokalny[2]; return true;
  }
  /** Cel rozkazów z miejsca pod kursorem: { okret, lokalny } albo null (kursor obok okrętu). Część wygrywa z kadłubem pod nią. */
  cel(out) {
    if (!this.nad || (this.czesc < 0 && !this.jestPunkt)) return null;
    const p = this.cz.C.p, i = this.czesc * 3;
    out.okret = this.ok.id;
    for (let q = 0; q < 3; q++) out.lokalny[q] = i >= 0 ? p[i + q] : this.punkt[q];
    return out;
  }
  /** Klik w menu → komunikat albo ''. */
  klikMenu() { return this.menu.klik(this.cz, this.skup, this._gracz); }
  /** Wskazana część padła → komunikat; z wybranym typem ogień idzie w następną sztukę. */
  kolejna() { return this.cz && !this._wrak ? this.menu.kolejna(this.cz, this.skup, this._gracz) : ''; }
  /** Krótki klik w (x, y): wskazanie części albo punktu kadłuba, ponowny klik w to samo i klik obok — zdjęcie. → nazwa wskazanej części, '' — zdjęte. */
  klik(x, y) {
    const S = this.skup, i = this.czesc, C = this.cz?.C, zTypu = S.typ >= 0; S.typ = -1;
    if (i < 0 && !this.jestPunkt) { S.jest = false; return ''; }
    if (i < 0 && S.jest && S.rodzaj === CZESC.PUNKT) {
      const q = this.holo.naEkran(this.widok, S.p[0], S.p[1], S.p[2], this._e), r = CHWYT * this.s;
      if ((q.x - x) ** 2 + (q.y - y) ** 2 < r * r) { S.jest = false; return ''; }
    }
    // klik w sztukę, w którą idzie ogień w cały typ, zostawia ją samą; drugi zdejmuje
    if (i >= 0 && S.jest && !zTypu && S.rodzaj === C.rodzaj[i] && S.nr === C.nr[i]) { S.jest = false; return ''; }
    if (i >= 0) { wskaz(this.cz, S, i, -1); return this.cz.nazwa[i]; }
    S.jest = true; S.rodzaj = CZESC.PUNKT; S.nr = 0; for (let q = 0; q < 3; q++) S.p[q] = this.punkt[q];
    return 'Kadłub';
  }
  /**
   * Linia cięcia przeciągnięta po hologramie od (x0, y0) do (x, y) [px]: kierunek w ramie M → `out`, środek → `sr`. Końce mogą leżeć obok okrętu,
   * liczy się odcinek, który przechodzi przez kadłub. Kierunek jest taki, żeby cięcie na hologramie leżało wzdłuż linii (`kierunekZLinii`),
   * a gdy hologram jest obrócony w poprzek strzału, biorą go dwa punkty kadłuba. false — linia za krótka albo mija okręt.
   */
  linia(x0, y0, x, y, out, sr) {
    const dx = x - x0, dy = y - y0, { _la: A, _lb: B } = this;
    if (dx * dx + dy * dy < LINIA_PX * LINIA_PX) return false;
    let od = -1, doK = -1;
    for (let i = 0; i <= PROB_LINII; i++) if (this._naKadlubie(x0 + dx * i / PROB_LINII, y0 + dy * i / PROB_LINII, sr)) { const P = od < 0 ? A : B; if (od < 0) od = i; doK = i; for (let q = 0; q < 3; q++) P[q] = sr[q]; }
    if (od < 0) return false;
    const s = (od + doK) / 2 / PROB_LINII;
    if (doK === od || !this._naKadlubie(x0 + dx * s, y0 + dy * s, sr)) for (let q = 0; q < 3; q++) sr[q] = doK === od ? A[q] : (A[q] + B[q]) / 2;
    if (kierunekZLinii(sr, this._gracz, this._rzut, dx, dy, out)) return true;
    const ex = B[0] - A[0], ey = B[1] - A[1], ez = B[2] - A[2], l = Math.sqrt(ex * ex + ey * ey + ez * ez);
    if (doK === od || !(l > 1)) return false;
    out[0] = ex / l; out[1] = ey / l; out[2] = ez / l; return true;
  }

  // ------------------------------------------------------------------------------------------------------ klatka
  /** Po `Core3D.render()`. o: { cel (encja namiaru), dt, dtK, uklad (`UkladGracza`), W, H, widac, strefy, mysz { x, y, nad } }. */
  klatka(o) {
    const h = this.holo;
    if (!h) return;
    const t0 = performance.now(), { ctx } = this, wrak = !!o.cel?.isWreck;
    this._wrak = wrak && o.cel._ok === this.ok ? this._wrak + o.dt : 0;
    const ok = o.cel && !o.cel.dead && (!wrak || (o.cel._ok === this.ok && this._wrak < WRAK)) ? o.cel._ok : null;
    if (!this._rozgrzewka) this._rozgrzewka = Core3D.warmup.run('hologram celu', () => h.rozgrzej()).then(() => { this.bryly.naRaty = true; }, (e) => this.zgas(`rozgrzewka — ${e?.stack || e}`));
    this.czas += o.dt;
    // rdzeń dosyła uszkodzenia okrętu z hologramu; po resecie to samo id ma nowy okręt, więc prośba idzie od nowa
    const id = ok ? ok.id : -1;
    if (id !== this._id || (ok && ok !== this._prosba)) { this._id = id; this._prosba = ok; ctx.F.podglad(id); }
    if (ok !== this.ok) { this.ok = null; this._pusto(); this._moc = 0; if (ok) this._bierz(ok); }
    if (!this.ok || !o.widac || !this._uloz(o)) { this._pusto(); this._moc = 0; this._doRysunku = 0; this.widok.wl = false; this._przerwa = true; return; }
    // po przerwie (H, ekran, wezwania) to, co w tym czasie odpadło, znika bez odlotów
    if (this._przerwa) { this._przerwa = false; h.przywiaz(this.ok); }
    this._zdarzenia();
    this._moc = Math.min(1, this._moc + o.dtK * 5);
    this._doRysunku -= o.dtK;
    const nowy = this._doRysunku <= 0;
    if (nowy) this._rysunek(o);
    if (wrak) this._moc = Math.min(this._moc, (WRAK - this._wrak) / WRAK_GASNIE);
    this.widok.wl = true; this.widok.moc = this._moc;
    h.rysuj(nowy);
    wyslijZgloszenia();
    if (wrak) this.skup.jest = false;
    if (o.mysz.nad) this.nadHologramem(o.mysz.x, o.mysz.y); else this.nad = false;
    this.stat.ms += (performance.now() - t0 - this.stat.ms) * 0.05;
  }

  /** Nowy cel: bryła modelu na hologram. Jeszcze niepoliczona — następna próba w kolejnej klatce. */
  _bierz(ok) {
    const { d, sz } = ok, bryla = this.bryly.bryla(d.klucz), K = bryla && ksztaltTarczy(d);
    if (bryla === undefined) this.bryly.zamow(d, true);
    if (!K || !this.holo.gotowy) return;
    this.ok = ok; this.model = d.klucz;
    this._pole = punktyPola(K); this._polePx = new Float32Array(this._pole.length / 3 * 2);
    this.holo.ustawModel({ d, sz, P0: ok.model.P0, K, wn: wnetrznosciModelu(d, sz, ok.model.P0), bryla, kadr: this._pole });
    this.holo.przywiaz(ok);
    this.cz = new CzesciCelu(ok); this._px = new Float32Array(this.cz.C.n * 2); this.cz.odswiez(this._wKadlubie, this._gracz); this.menu.ustaw(this.cz);
    this._kat.jest = this._kat.reczny = false; this._doRysunku = 0; this._zd = ctxZd(this.ctx); this._uk = null; this.skup.jest = false; this.skup.typ = -1;
    for (const b of this._blyski) b.t = -9;
  }

  /** Miejsce na ekranie; inny panel w tym miejscu (skan planety, dok, kolej) odsuwa hologram w lewo, chyba że gracz sam wybrał mu miejsce. false — nie ma gdzie. */
  _uloz({ uklad: U, W, H, strefy }) {
    const N = U.miejsca.cel, s = this.s = N.s, M = MIEJSCE_CELU, w = M.w * s, h = M.h * s, hm = this.menu.h * s, S = this.strefa, Q = this.pole, y0 = N.gora ? N.y0 + hm : Math.max(hm, N.y - M.dol * s - h), radar = U.miejsca.radar.wlasne ? -1 : 3;
    let x0 = N.x + (M.x - M.w / 2) * s;
    if (!N.wlasne) for (let i = 2; i < strefy.length; i++) { const q = strefy[i]; if (q !== S && i !== radar && q.x1 > q.x0 && q.y1 > y0 - hm && q.y0 < y0 + h && q.x1 > x0 && q.x0 < x0 + w) x0 = Math.min(x0, q.x0 - w - 8 * s); }
    if (!N.wlasne && x0 < W * 0.3) return false;
    S.x0 = Q.x0 = x0; Q.y0 = y0; S.y0 = y0 - hm; S.x1 = Q.x1 = x0 + w; S.y1 = Q.y1 = y0 + h;
    const pr = Core3D.renderer.getPixelRatio(), klucz = `${x0 | 0},${y0 | 0},${w | 0},${W},${H},${pr}`;
    if (klucz !== this._uk) { this._uk = klucz; this.holo.ustawProstokat(this.widok, x0, y0, w, h, W, H); this._doRysunku = 0; }
    return true;
  }

  _rysunek(o) {
    this._doRysunku = Math.max(-RYTM, this._doRysunku) + RYTM;
    const { ok, holo, widok, cz } = this, g = this.ctx.fiz.gracz, z = this._z, e = o.cel, c = this.holo.K.c;
    if (g) { const b = g.model.bodies[0].pos; ok.model.doRamy(b.x, b.y, b.z, this._gracz); }
    // pod kursorem hologram prawie staje, żeby małą część dało się trafić
    const k = kierunekWidoku(this._kat, this._gracz[0] - c[0], this._gracz[1] - c[1], this._gracz[2] - c[2], Math.max(RYTM, o.dtK), this.nad && this._wraca <= 0 ? 0.12 : 1, this._kier);
    this._wraca -= Math.max(RYTM, o.dtK);
    holo.ustawKamere(widok, this._v.set(k[0], k[1], k[2]), GORA);
    z.kadlub = z.kadlubDuch = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
    z.tarcza = z.tarczaDuch = e.tarczaMax > 0 ? e.tarcza / e.tarczaMax : 0;
    holo.klatka(this.czas, z);
    cz.odswiez(this._wKadlubie, this._gracz); this.menu.krok(cz, this.skup, this._gracz, Math.max(RYTM, o.dtK));
    const C = cz.C, P = this._px, q = this._e;
    for (let i = 0; i < C.n; i++) { holo.naEkran(widok, C.p[i * 3], C.p[i * 3 + 1], C.p[i * 3 + 2], q); P[i * 2] = q.x; P[i * 2 + 1] = q.y; }
    if (e.tarczaMax > 0) {
      const S = this._pole, T = this._polePx, n = S.length / 3;
      for (let i = 0; i < n; i++) { holo.naEkran(widok, S[i * 3], S[i * 3 + 1], S[i * 3 + 2], q); T[i * 2] = q.x; T[i * 2 + 1] = q.y; }
      this._nObrysu = obrysPunktow(T, n, this._obrys);
    } else this._nObrysu = 0;
  }

  /** Trafienia celu z pakietu walki: rozbłysk płyt i pola w tym miejscu. */
  _zdarzenia() {
    const zd = ctxZd(this.ctx), { ok, holo } = this;
    if (!zd || zd === this._zd) return;
    this._zd = zd;
    for (let i = 0; i < zd.nTarcz; i++) {
      const Z = zd.tarcze, o = i * ZD_TARCZA; if (Z[o] !== ok.id) continue;
      const b = this._blyski[this._nrB++ % this._blyski.length], q = holo.naEkran(this.widok, Z[o + 1], Z[o + 2], Z[o + 3], this._e);
      b.x = q.x; b.y = q.y; b.t = this.czas;
    }
    for (let i = 0; i < zd.nTrafien; i++) {
      const Z = zd.trafienia, o = i * ZD_TRAF, rodzaj = Z[o + 12];
      if (Z[o + 10] !== ok.id || rodzaj === ZD_ZESTRZELENIE || rodzaj === ZD_ROZDZIAL) continue;
      ok.model.doRamy(Z[o], Z[o + 1], Z[o + 2], this._o);
      holo.trafienieKadluba(this._o[0], this._o[1], this._o[2], 60 * (ok.d.oczko || 1));
    }
  }

  // ------------------------------------------------------------------------------------------------------ znaki na kanwie nakładki
  rysuj(g, cel) {
    if (!this.widac || !this.ok || !this.cz) return;
    const { cz, s, strefa: S, skup } = this, C = cz.C, P = this._px;
    g.save(); g.globalAlpha = this._moc;
    this._tarcza(g, cel);
    this._zaw = this.menu.zawezenie(cz, skup); this._bronie(g);
    g.globalAlpha = this._moc;
    if (!this._wrak) { g.save(); g.translate(S.x0, S.y0); g.scale(s, s); this.menu.rysuj(g, cz, skup); g.restore(); }
    if (this._zaw >= 0 && !cz.waga[cz.typy[this._zaw].L[0]]) this._bezKropek(g, this._zaw);
    // wskazana część: złote łuki jak przy namierzonym okręcie w świecie
    if (skup.jest) {
      const i = skup.rodzaj === CZESC.PUNKT ? -1 : indeksCzesci(C, skup.rodzaj, skup.nr), q = this._e;
      if (i >= 0) { q.x = P[i * 2]; q.y = P[i * 2 + 1]; } else this.holo.naEkran(this.widok, skup.p[0], skup.p[1], skup.p[2], q);
      for (let k = 0; k < 4; k++) luk(g, q.x, q.y, 12 * s, 12 * s, k * Math.PI / 2 + 0.35, (k + 1) * Math.PI / 2 - 0.35, s, ZLOTO, 2.2, 1.5);
    }
    if (this.nad && this.czesc >= 0) luk(g, P[this.czesc * 2], P[this.czesc * 2 + 1], 8.5 * s, 8.5 * s, 0, 7, s, '#fff', 1.6, 1.5);
    this._superbron(g);
    const t = this._napis(cel);
    if (t) tekst(g, t, (S.x0 + S.x1) / 2, Math.min(S.y1 - 4 * s, (this._nObrysu ? this._obrys[1] : S.y1) + 24 * s), 17 * s, this.nad && this.czesc >= 0 ? '#fff' : skup.jest ? ZLOTO : BARWY_CZESCI[0], 600, 'center', 2.6 * s, 6 * s);
    g.restore();
  }

  /** Silniki i reaktor nie mają kropek, więc ich kafel zaznacza sztuki kółkami. */
  _bezKropek(g, t) { const { cz, s } = this, P = this._px; for (const i of cz.typy[t].L) if (cz.zyje[i]) luk(g, P[i * 2], P[i * 2 + 1], 7 * s, 7 * s, 0, 7, s, '#fff', 1.4, 1.2); }

  /** Pod kursorem część i ile jej zostało, bez niego wskazana część, a bez niej nazwa okrętu. Napis powstaje przy zmianie. */
  _napis(cel) {
    const { cz, skup } = this, C = cz.C, i = this.nad && this.czesc >= 0 ? this.czesc : skup.jest && skup.rodzaj !== CZESC.PUNKT ? indeksCzesci(C, skup.rodzaj, skup.nr) : -1;
    const k = i >= 0 ? i * 1000 + Math.round(cz.stan[i] * 100) : skup.jest ? -1 : -2;
    if (k !== this._kOpisu || cel !== this._celOpisu) { this._kOpisu = k; this._celOpisu = cel; this._opis = i >= 0 ? `${cz.nazwa[i]}, ${procentTekst(cz.stan[i])}` : k === -1 ? 'Kadłub' : cel?.nazwa || ''; }
    return this._opis;
  }

  /**
   * Znaki broni: im cięższa, tym większy. Barwa — ile jej zostało, zasłonięta własnym kadłubem celu — przygaszona, stracona — ciemna kropka.
   * Kropki jednego rodzaju idą jedną ścieżką, bo Olimp ma ponad dwieście luf.
   */
  _bronie(g) {
    for (let grupa = 0; grupa < 3; grupa++) {
      g.globalAlpha = this._moc * KRYCIE[grupa];
      this._kropki(g, grupa, -1, OBW);
      if (grupa) for (let b = 0; b < 3; b++) this._kropki(g, grupa, b, BARWY_CZESCI[b]);
    }
  }
  /** grupa: 0 — stracone, 1 — zasłonięte, 2 — widoczne; barwa: −1 — obwódka wszystkich, 0…2 — cała, ranna, ciężko ranna. */
  _kropki(g, grupa, barwa, kolor) {
    const { cz, s } = this, P = this._px; let sa = false;
    for (let i = 0; i < cz.C.n; i++) {
      const w = cz.waga[i], v = cz.stan[i];
      if (!w || cz.kat[i] !== this.menu.kat || (this._zaw >= 0 && cz.typ[i] !== this._zaw) || (cz.zyje[i] ? cz.zaslania[i] ? 1 : 2 : 0) !== grupa || (barwa >= 0 && stopienCzesci(v) !== barwa)) continue;
      const r = ((w === 3 ? 4.6 : w === 2 ? 3.5 : 2.1) + (barwa < 0 ? 1.5 : 0)) * s, x = P[i * 2], y = P[i * 2 + 1];
      if (!sa) { sa = true; g.beginPath(); }
      g.moveTo(x + r, y); g.arc(x, y, r, 0, 7);
    }
    if (sa) { g.fillStyle = kolor; g.fill(); }
  }

  /** Pole siłowe: obrys, który od dołu w obie strony pokazuje, ile go zostało (jak obwódka znaku w świecie). Dopóki stoi, części są za nim. */
  _tarcza(g, cel) {
    const n = this._nObrysu, O = this._obrys, { s } = this; if (n < 3 || !cel) return;
    const hp = cel.tarczaMax > 0 ? Math.max(0, Math.min(1, cel.tarcza / cel.tarczaMax)) : 0;
    const L = sciezkaObrysu(g, O, n);
    g.lineJoin = 'round'; g.lineCap = 'butt';
    g.lineWidth = 4.4 * s; g.strokeStyle = 'rgba(8,2,4,.6)'; g.stroke(); g.lineWidth = 1.2 * s; g.strokeStyle = 'rgba(85,191,255,.28)'; g.stroke();
    if (hp > 0.004) {
      if (hp < 0.999) { this._kreski[0] = hp * L; this._kreski[1] = L - hp * L; g.setLineDash(this._kreski); g.lineDashOffset = hp * L / 2; }
      g.lineWidth = 2.6 * s; g.strokeStyle = TARCZA_ZNAKU; g.stroke(); g.setLineDash(BEZ_KRESEK);
    }
    for (const b of this._blyski) {
      const a = 1 - (this.czas - b.t) / 0.45; if (!(a > 0 && a <= 1)) continue;
      g.save(); g.beginPath(); g.arc(b.x, b.y, 46 * s, 0, 7); g.clip(); g.globalAlpha = this._moc * a; g.lineWidth = 3.6 * s; g.strokeStyle = '#fff';
      sciezkaObrysu(g, O, n); g.stroke(); g.restore();
    }
  }

  /** Superbroń: linia cięcia Gungnira, wybrany punkt i miejsce, w które patrzy dziób (działa osiowe Marsa). Wypełnia `superbronie.js`. */
  _superbron(g) {
    const Z = this.znaki, { s, widok, holo } = this;
    if (Z.linia) {
      const a = holo.naEkran(widok, Z.ax, Z.ay, Z.az, this._e), x = a.x, y = a.y, b = holo.naEkran(widok, Z.bx, Z.by, Z.bz, this._e);
      odcinek(g, x, y, b.x, b.y, s, '#74ffc4', 2.4, 1.6);
      const k = Math.atan2(b.y - y, b.x - x); g.beginPath(); g.moveTo(b.x, b.y); for (const d of [2.6, -2.6]) g.lineTo(b.x + 11 * s * Math.cos(k + d), b.y + 11 * s * Math.sin(k + d)); g.closePath(); g.fillStyle = '#74ffc4'; g.fill();
    }
    if (Z.os) { const q = holo.naEkran(widok, Z.o[0], Z.o[1], Z.o[2], this._e), r = 7 * s; odcinek(g, q.x - r, q.y, q.x + r, q.y, s, STRONA.wrog, 1.8, 1.5); odcinek(g, q.x, q.y - r, q.x, q.y + r, s, STRONA.wrog, 1.8, 1.5); }
    if (Z.cel) { const q = holo.naEkran(widok, Z.c[0], Z.c[1], Z.c[2], this._e); luk(g, q.x, q.y, 9 * s, 9 * s, 0, 7, s, Z.celOk ? '#52ff9a' : '#93a7b2', 2, 1.6); }
  }

  /** Narysowana linia cięcia na ekranie [x0, y0, x1, y1] (narzędzia). */
  _liniaPx() { const Z = this.znaki, a = this._rzut(Z.ax, Z.ay, Z.az, { x: 0, y: 0 }), b = this._rzut(Z.bx, Z.by, Z.bz, { x: 0, y: 0 }); return [a.x, a.y, b.x, b.y].map((v) => +v.toFixed(1)); }

  /** Menu dla narzędzi: kategoria, kolejność i środki kafli [px]. */
  _stanMenu() {
    const { menu: m, cz, s, strefa: S } = this, znajdz = (co, nr) => { const c = m.co, n = m.nr; let w = null; for (let y = 4; y < m.h && !w; y += 8) for (let x = 6; x < 540; x += 8) if (m.pod(x, y) && m.co === co && (nr < 0 || m.nr === nr)) { w = [S.x0 + (x + 12) * s, S.y0 + (y + 8) * s]; break; } m.co = c; m.nr = n; return w; };
    return { kat: m.kat, porzadek: m.porzadek, h: m.h, zakladki: [0, 1, 2, 3].map((i) => znajdz('kat', i)), kolejnosc: znajdz('porzadek', -1), kafle: m.kolej.map((t) => { const T = cz.typy[t]; return { t, nazwa: T.nazwa, ile: T.L.length, zywe: T.zywe, odsloniete: T.odsloniete, stan: +T.stan.toFixed(2), xy: znajdz('typ', t) }; }) };
  }

  /** Stan dla narzędzi. */
  stan() {
    const { cz, skup } = this;
    return { widac: this.widac, model: this.widac ? this.model : null, gotowy: !!this.holo?.gotowy, bryly: { ...this.bryly.stat.ms }, brylyMB: +(this.bryly.stat.bajty / 1e6).toFixed(1), ms: +this.stat.ms.toFixed(3), blad: this.stat.blad,
      linia: this.widac && this.znaki.linia ? this._liniaPx() : null, strefa: { ...this.pole }, menu: this.widac && cz ? this._stanMenu() : null, kat: [+this._kat.az.toFixed(3), +this._kat.el.toFixed(3), this._kat.reczny], nad: this.nad, czesc: this.czesc, skup: skup.jest ? { typ: skup.typ, rodzaj: skup.rodzaj, nr: skup.nr } : null, napis: this._opis, trojkatow: this.holo?.nTrojkatow || 0,
      czesci: this.widac && cz ? Array.from({ length: cz.C.n }, (_, i) => ({ i, nazwa: cz.nazwa[i], rodzaj: cz.C.rodzaj[i], nr: cz.C.nr[i], zyje: !!cz.zyje[i], zaslania: !!cz.zaslania[i], stan: +cz.stan[i].toFixed(2), x: +this._px[i * 2].toFixed(1), y: +this._px[i * 2 + 1].toFixed(1) })) : [] };
  }
}

const BEZ_KRESEK = [];
/** Gładka zamknięta ścieżka przez środki boków obrysu (wierzchołki tylko naciągają łuk). → długość, liczona z krótkich cięciw łuków. */
function sciezkaObrysu(g, O, n) {
  let x = (O[0] + O[n * 2 - 2]) / 2, y = (O[1] + O[n * 2 - 1]) / 2, L = 0;
  g.beginPath(); g.moveTo(x, y);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, cx = O[i * 2], cy = O[i * 2 + 1], ex = (cx + O[j * 2]) / 2, ey = (cy + O[j * 2 + 1]) / 2;
    g.quadraticCurveTo(cx, cy, ex, ey);
    for (let k = 1, px = x, py = y; k <= 4; k++) { const t = k / 4, u = 1 - t, qx = u * u * x + 2 * u * t * cx + t * t * ex, qy = u * u * y + 2 * u * t * cy + t * t * ey; L += Math.sqrt((qx - px) ** 2 + (qy - py) ** 2); px = qx; py = qy; }
    x = ex; y = ey;
  }
  g.closePath(); return L;
}
const ctxZd = (ctx) => ctx.fiz.walka?.zd || null;
