// ============================================================
// ŚWIATŁA OKRĘTÓW — OBRAZ. Z listy rekordów lamp (`styk.js`) powstaje: plama na powierzchniach (`maski.js` w siatce świateł gry),
// mapa cienia (`cienieBryl.js`), snop (`snopy.js`), soczewka (`soczewki.js`) i obudowa (`oprawy3D.js`). Jeden rekord zasila wszystkie
// drogi, więc kąt, barwa i migotanie zawsze się zgadzają.
//
// KLATKA (woła `index.js`):
//   faza `lights` (po wypełnieniu rekordów)  `swiatla(ctx)` — kafle cienia, wiersze masek, światła do `ctx.grid`, obudowy,
//   faza `update`, przed dymem i gazem        `mapy(ctx)` — jeden przebieg map cienia,
//   po świecie i tarczach, przed FG           krok `Core3D.addPoSwiecie` — głębia, stożki, nakładka z soczewkami.
//
// Cele rysowania mają 1 × 1 do pierwszego użycia. Bez `window`, DOM i stanu gry: wszystko, co z gry, jest w `wej` i w rekordach.
// ============================================================
import * as THREE from 'three/webgpu';
import { Core3D } from '../core3d.js';
import { MODEL_LIGHT_OWNER, OMNI } from '../fx/lightGrid.js';
import { WARIANT_INSTANCJI, compileAsyncNaCelu } from '../rozgrzewka.js';
import { KAFLE, CienieBryl } from './cienieBryl.js';
import { MASEK, NR_MASKI, maskiSiatki } from './maski.js';
import { Oprawy3D } from './oprawy3D.js';
import { SUFIT_PROZNI, Snopy } from './snopy.js';
import { OBWODKA, Soczewki } from './soczewki.js';
import { KROK_REKORDU, MAX_REKORDOW, POLE, RODZAJ } from './styk.js';

/** Światło w dymie i pyle (siatka) i rozbłysk lampy w ośrodku pasa: pełne dla reflektorów, lampki kadłuba tylko barwią dym przy sobie. */
const ROZPRASZANIE = 0.5, ROZBLYSK = 1, ROZPRASZANIE_LAMPEK = 0.3;
/** Oś bardziej stroma albo wiązka szersza: siatka gubi wtedy komórki wycinka (`lightGrid.build`), więc światło idzie dookólne, a stożek robi maska. */
const STROMO = 0.9, SZEROKO = 0.6;

export class ObrazSwiatel {
  /** `swiat` — `SwiatOkretow3D`, `rekordy` — `RekordySwiatel`, `wej` — `utworzWejscie()`. */
  constructor(swiat, rekordy, wej) {
    this.swiat = swiat; this.rekordy = rekordy; this.wej = wej;
    this.stat = { plamy: 0, snopy: 0, mapy: 0, rzucajacy: 0, soczewki: 0, obudowy: 0, kafle: 0 };
    /** Mnożniki dróg (strojenie z konsoli), sufit jasności wszystkich snopów razem i jednego snopu w próżni. */
    this.strojenie = { plama: 1, snopy: 1, sufitSnopow: 0.8, sufitProzni: SUFIT_PROZNI, soczewki: 1, blask: OBWODKA.sila, cienie: true, obudowy: true };
    this._maskaR = new Int16Array(MAX_REKORDOW).fill(-1);
    this._P = { ox: 0, oy: 0, moc: 1 };
    this._PS = { maska: this._maskaR, gracz: null, obrazy: null, wej, moc: 1, czas: 0 };
    this._barwa = new THREE.Color();
    this._gotowe = false;
    this._pasuje = false;     // rekordy tej klatki są policzone (krok po świecie nie rysuje starych)
    this._poSwiecie = (kamera) => this._rysuj(kamera);
  }

  /** Raz, przed pierwszą budową materiałów czytających siatkę. false — brak karty albo siatki świateł. */
  start() {
    if (this._gotowe) return true;
    const grid = Core3D.fx?.grid, cel = Core3D.composerTarget;
    if (!Core3D.isInitialized || !Core3D.renderer || !grid || !cel?.depthTexture || !this.swiat?.zasoby) return false;
    this.maski = maskiSiatki(grid);
    this.cienie = new CienieBryl(this.maski);
    this.cienie.przygotuj(this.swiat.zasoby);
    this.snopy = new Snopy(this.maski, cel.depthTexture);
    this.soczewki = new Soczewki(this.snopy);
    this.oprawy = new Oprawy3D(this.swiat, Core3D.scene);
    // nakładka i soczewki: jeden `render()` do celu sceny
    this.nakladki = new THREE.Scene();
    this.nakladki.name = 'światła okrętów: nakładki';
    this.nakladki.add(this.snopy.nakladka, this.soczewki.siatka);
    this._rozgrzej();
    Core3D.addPoSwiecie(this._poSwiecie);
    this._gotowe = true;
    return true;
  }

  /** Wszystkie potoki pod kurtyną, każdy w swojej scenie i na swoim celu (inna scena albo cel to inny klucz). */
  _rozgrzej() {
    Core3D.warmup.add({ name: 'światła okrętów: obudowy', objects: () => this.oprawy.siatki, phase: 'loading', ortho: false, variant: WARIANT_INSTANCJI });
    Core3D.warmup.run('światła okrętów: cienie, snopy, soczewki', () => {
      const r = Core3D.renderer, S = this.snopy, kam = Core3D.cameraPersp, atrapa = this.cienie.atrapa(), przed = r.getRenderTarget(), maska = kam.layers.mask;
      // three liczy węzły kompilacji pod numerem następnego renderu; przed pierwszym renderem karty ten numer by się powtórzył (pułapka 45)
      if (r.info.calls === 0) r.info.calls = 1;
      // głębia sceny musi już wiedzieć, ile ma próbek: od tego zależy rodzaj tekstury w shaderze
      r.initRenderTarget(Core3D.composerTarget);
      const wroc = [S.stozki, S.nakladka, this.soczewki.siatka].map((s) => { const n = s.geometry.instanceCount, v = s.visible; s.geometry.instanceCount = 2; s.visible = true; return () => { s.geometry.instanceCount = n; s.visible = v; }; });
      this.cienie.scena.add(atrapa);
      const czeka = [];
      try {
        kam.layers.set(0);
        for (const [cel, scena, kamera] of [[this.maski.atlas, this.cienie.scena, this.cienie.kamera], [S.glebia, S.quadGlebi, S.quadGlebi.camera], [S.cel, S.scena, kam], [Core3D.composerTarget, this.nakladki, kam]]) {
          r.setRenderTarget(cel);
          czeka.push(compileAsyncNaCelu(r, scena, kamera));
        }
      } finally {
        r.setRenderTarget(przed);
        kam.layers.mask = maska;
        this.cienie.scena.remove(atrapa);
        for (const f of wroc) f();
      }
      return Promise.all(czeka);
    });
  }

  /** Faza `lights`: rekordy klatki są wypełnione. */
  swiatla(ctx) {
    if (!this._gotowe) return;
    const L = this.rekordy, D = L.dane, W = this.wej, T = this.strojenie, st = this.stat, grid = ctx.grid, obrazy = this.swiat.obrazy, gracz = this.swiat.obrazGracza(), K = this._maskaR, P = this._P;
    // w gęstym pyle pasa asteroid gracz ma parę reflektorów pasa ze snopem liczonym przez pył: druga by się dublowała
    const swoje = 1 - Math.min(1, Math.max(0, W.pas));
    if (swoje < 1 && gracz !== null) for (let i = 0; i < L.n; i++) { const o = i * KROK_REKORDU; if (D[o + POLE.RODZAJ] === RODZAJ.REFLEKTOR && D[o + POLE.OKRET] >= 0 && obrazy[D[o + POLE.OKRET]] === gracz) { D[o + POLE.I] *= swoje; D[o + POLE.J] *= swoje; } }
    this.cienie.przydziel(L, obrazy, gracz, T.cienie ? W.jakosc : 0, W.pudla);
    this.maski.zacznij();
    P.ox = grid.originX; P.oy = grid.originY; P.moc = T.plama;
    let plamy = 0;
    for (let i = 0; i < L.n; i++) {
      const o = i * KROK_REKORDU, I = D[o + POLE.I] * T.plama, kafel = this.cienie.kafel[i], lampka = D[o + POLE.RODZAJ] === RODZAJ.PODSWIETLENIE || D[o + POLE.RODZAJ] === RODZAJ.NAWIGACYJNA;
      K[i] = -1;
      let wSiatce = -1;
      if (I > 0 && this.maski.n < MASEK) {
        const tb = D[o + POLE.TB], tg = D[o + POLE.TG], t = Math.max(tb, tg), dookola = !(t > 0) || t > SZEROKO || Math.abs(D[o + POLE.AZ]) > STROMO;
        const nr = tb > 0 && tg > 0 ? NR_MASKI + this.maski.n : 0, pol = dookola ? 0 : Math.atan(t);     // pół wiązki [rad]
        wSiatce = grid.add(D[o + POLE.X] - P.ox, D[o + POLE.Y] - P.oy, D[o + POLE.Z], D[o + POLE.R], D[o + POLE.CR] * I, D[o + POLE.CG] * I, D[o + POLE.CB] * I, lampka ? ROZPRASZANIE_LAMPEK : ROZPRASZANIE,
          D[o + POLE.AX], D[o + POLE.AY], D[o + POLE.AZ], dookola ? OMNI : Math.cos(1.06 * pol), dookola ? 0 : Math.cos(pol), lampka ? 0 : ROZBLYSK, nr, MODEL_LIGHT_OWNER);
        if (wSiatce >= 0) plamy++;
        if (!nr) continue;     // lampa bez wiązki (nawigacyjna): samo światło dookoła
      }
      if (wSiatce >= 0 || (kafel >= 0 && D[o + POLE.J] > 0)) K[i] = this.maski.zapisz(D, o, P, KAFLE, kafel, this.cienie.zaslona, i);
    }
    this.maski.koniec();
    const g = gracz ? gracz.partie.grupa.matrixWorld.elements : null, e = Core3D.getPassCamera(true).matrixWorld.elements;
    st.obudowy = T.obudowy ? this.oprawy.ustaw(L, obrazy, g ? g[12] : e[12], g ? g[13] : e[13], g ? g[14] : e[14]) : (this.oprawy.zgas(), 0);
    st.plamy = plamy; st.mapy = this.cienie.nKafli; st.rzucajacy = this.cienie.nPar;
    this._PS.gracz = gracz; this._PS.obrazy = obrazy;
    this._pasuje = true;
  }

  /** Faza `update`, przed krokami, które czytają siatkę w kernelach. */
  mapy(ctx) { if (this._gotowe && this._pasuje) this.cienie.rysuj(ctx.renderer); }

  /** Po świecie i tarczach: głębia → stożki → nakładka i soczewki. `kamera` — kamera tego renderu. */
  _rysuj(kamera) {
    const st = this.stat, T = this.strojenie, r = Core3D.renderer, cel = Core3D.composerTarget;
    st.snopy = 0; st.soczewki = 0; st.kafle = 0;
    if (!this._pasuje || !this.wej.wl || kamera.isPerspectiveCamera !== true || !this.rekordy.n) return;
    const W = cel.width, H = cel.height, P = this._PS;
    P.czas = Core3D.frameNowMs() * 0.001;
    P.moc = T.snopy; this.snopy.U.sufit.value = T.sufitSnopow; this.snopy.U.sufitProzni.value = T.sufitProzni * Math.max(1, T.snopy * this.wej.snopy);
    let n = 0;
    if (T.snopy > 0) n = this.snopy.przygotuj(this.rekordy, P, kamera, W, H); else { this.snopy.przygotuj(this.rekordy, P, kamera, W, H); this.snopy.zgas(); }
    P.moc = T.soczewki; this.soczewki.U.sila.value = T.blask;
    const s = this.soczewki.przygotuj(this.rekordy, P, kamera, W, H);
    st.snopy = n; st.soczewki = s; st.kafle = n ? this.snopy.kafle.ile : 0;
    if (!n && !s) return;
    const alfa = r.getClearAlpha(), barwa = r.getClearColor(this._barwa);
    try {
      kamera.layers.set(0);
      this.snopy.rysuj(r, kamera, W, H);
      r.setRenderTarget(cel);
      r.render(this.nakladki, kamera);
    } finally { r.setClearColor(barwa, alfa); }
  }

  /** Światła zgaszone: nic w siatce, żadnej mapy, żadnego rysunku. */
  zgas() {
    this._pasuje = false;
    if (!this._gotowe) return;
    this.maski.zacznij(); this.cienie.zgas(); this.oprawy.zgas();
    for (const k in this.stat) this.stat[k] = 0;
  }

  /** Bajty tekstur i buforów modułu. */
  pamiec() { return this._gotowe ? this.maski.pamiec() + this.cienie.pamiec() + this.snopy.pamiec() + this.soczewki.pamiec() + this.oprawy.pamiec() : 0; }
}
