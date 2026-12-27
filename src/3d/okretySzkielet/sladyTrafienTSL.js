import { StorageBufferAttribute } from 'three/webgpu';
import { Discard, Fn, If, Loop, clamp, dot, float, int, length, max, min, mix, select, smoothstep, sqrt, storage, uniform, vec3, vec4 } from 'three/tsl';
import { zbierzZakresy, scalZakresy } from '../zakresyWysylki.js';
import { PROG_SADZY, PELNA_SADZA, KONIEC_SADZY, ZASIEG_SADZY } from './sasiedziWyrw.js';
import { DZIUR_NA_PLYTE } from '../../okrety-szkielet/plyty/dziury.js';
import { DZIURA_W_ZARZE, NA_OBIEKT, NA_PLYTE, SLAD } from './sladyTrafien.js';

const STRONA = 16 * NA_OBIEKT;
const naOkret = (pole) => uniform(0).onObjectUpdate(({ object }) => object?.material?.uniforms?.slady?.value?.[pole] || 0);

/** Poszarpanie brzegu żaru, sadzy i dziury: jeden wzór, więc dziura ma kształt żaru. */
export const skazaBrzegu = (szum, drobiny) => clamp(szum.mul(0.27).add(drobiny.mul(0.19)), -0.19, 0.19);

export class PulaSladow {
  constructor(n) {
    this.dane = new Float32Array(n * NA_OBIEKT);
    this.atr = new StorageBufferAttribute(this.dane, 4);
    this.s = storage(this.atr, 'vec4', this.dane.length / 4).toReadOnly().setName('sladyTrafien');
    this.strony = new Uint8Array(Math.ceil(this.dane.length / STRONA));
    this.lo = this.strony.length; this.hi = -1;
    this.czas = uniform(0);
    this.wl = uniform(1);
    this.od = naOkret('od');
    this.aktywny = naOkret('aktywny');
    this.belki = naOkret('belki');
    this.ile = naOkret('ileBelek');
    this.dziury = naOkret('dziury');
    this.bloki = naOkret('blokiD');
  }

  zmiana(i, n) {
    const a = Math.floor(i / STRONA), b = Math.floor((i + n - 1) / STRONA);
    this.lo = Math.min(this.lo, a); this.hi = Math.max(this.hi, b);
    this.strony.fill(1, a, b + 1);
  }

  wyslij() {
    for (let i = this.lo; i <= this.hi; i++) {
      if (!this.strony[i]) continue;
      this.strony[i] = 0;
      zbierzZakresy(this.atr, i * STRONA, Math.min(STRONA, this.dane.length - i * STRONA));
    }
    scalZakresy(this.atr, STRONA * 2);
    this.lo = this.strony.length; this.hi = -1;
  }

  // Wierzchołek przekazuje adres + 1 w wolnym kanale haszu. Zero pomija odczyty fragmentu.
  adres(czesc) {
    return Fn(() => {
      const wynik = float(0).toVar();
      If(this.wl.mul(this.aktywny).greaterThan(0), () => {
        const a = int(this.od.div(4)).add(czesc.mul(NA_PLYTE * SLAD / 4));
        wynik.assign(select(this.s.element(a).w.greaterThan(0), float(a.add(1)), 0));
      });
      return wynik;
    })();
  }

  /** Wierzchołek: adres kul z dziurami płyty + 1 (0 — cała płyta). Indeks trzyma cztery płyty w wektorze. */
  adresDziur(czesc) {
    return Fn(() => {
      const wynik = float(0).toVar();
      If(this.dziury.greaterThan(0), () => {
        const v = vec4(this.s.element(int(this.dziury.div(4)).add(czesc.div(4)))).toVar(), k = int(czesc.mod(4)).toVar();
        const nr = float(select(k.equal(0), v.x, select(k.equal(1), v.y, select(k.equal(2), v.z, v.w)))).toVar();
        If(nr.greaterThan(0), () => { wynik.assign(this.bloki.div(4).add(nr.sub(1).mul(DZIUR_NA_PLYTE)).add(1)); });
      });
      return wynik;
    })();
  }

  /** Odrzuca piksele w dziurach płyty. Zwraca 0…1: jak blisko brzegu leży piksel. `skaza` jako funkcja, bo szum liczy tylko dziurawa płyta. */
  wytnij(adres, p, skaza) {
    return Fn(() => {
      const brzeg = float(0).toVar();
      If(adres.greaterThan(0), () => {
        const a = int(adres.add(0.5)).sub(1).toVar(), sk = float(skaza()).toVar();
        for (let i = 0; i < DZIUR_NA_PLYTE; i++) {
          const s = vec4(this.s.element(a.add(i))).toVar();
          If(s.w.greaterThan(0), () => {
            const u = float(length(p.sub(s.xyz)).mul(DZIURA_W_ZARZE).div(s.w).add(sk)).toVar();
            Discard(u.lessThan(DZIURA_W_ZARZE));
            brzeg.assign(max(brzeg, smoothstep(DZIURA_W_ZARZE, DZIURA_W_ZARZE + 0.11, u).oneMinus()));
          });
        }
      });
      return brzeg;
    })();
  }

  naPlycie(adres, p, szum, drobiny, brzeg, lot, stygnie) {
    return Fn(() => {
      const rana = vec4(0).toVar();
      If(adres.greaterThan(0), () => {
        const a = int(adres).sub(1);
        const skaza = skazaBrzegu(szum, drobiny);
        const tlumienie = mix(1, stygnie.mul(0.0425), lot).toVar();
        for (let i = 0; i < NA_PLYTE; i++) this.slad(rana, a.add(i * 2), p, skaza, brzeg, tlumienie);
      });
      return rana;
    })().toVar('ranaPlyty');
  }

  naBelce(kolor, p) {
    const rana = vec4(0).toVar();
    If(this.wl.mul(this.ile).greaterThan(0), () => {
      Loop({ start: int(0), end: int(this.ile), type: 'int' }, ({ i }) => {
        this.slad(rana, int(this.belki.div(4)).add(i.mul(2)), p, float(0), float(0.55));
      });
    });
    return kolor.mul(mix(vec3(1), vec3(0.30, 0.275, 0.26), rana.w)).add(rana.rgb);
  }

  slad(rana, adres, p, skaza, brzeg, tlumienie = null) {
    const s = this.s.element(adres).toVar(), d = p.sub(s.xyz).toVar();
    const d2 = dot(d, d);
    If(d2.lessThan(s.w.mul(s.w).mul(ZASIEG_SADZY * ZASIEG_SADZY)), () => {
      const h = this.s.element(adres.add(1)).toVar();
      const odleglosc = sqrt(d2).toVar();
      const uSadzy = max(0, odleglosc.div(max(0.01, s.w)).add(skaza)).toVar();
      // Najciemniejsza plama wyznacza krycie. Nakładające się obrzeża nie czernieją.
      const szeroka = h.z.greaterThanEqual(PROG_SADZY);
      const spadek = smoothstep(select(szeroka, PELNA_SADZA, 0.16), select(szeroka, KONIEC_SADZY, 1), uSadzy);
      rana.w.assign(max(rana.w, spadek.oneMinus().mul(h.z)));
      const wiek = max(0, this.czas.sub(h.x)).toVar();
      If(wiek.lessThan(h.y), () => {
        // Seria lekkich pocisków powiększa osmalenie, żar pozostaje przy trafieniu.
        const u = select(h.y.lessThan(2), max(uSadzy, odleglosc.div(32).add(skaza)), uSadzy).toVar();
        const cieplo = wiek.div(h.y).oneMinus();
        // Znak temperatury wyróżnia wypalenie modułu. Inne ślady na tej samej
        // części nadal gasną razem z odłamkiem.
        const temperatura = h.w.abs();
        const zar = smoothstep(0.12, 0.92, u).oneMinus().mul(cieplo).mul(min(1, temperatura.mul(0.38).add(brzeg.mul(0.55))));
        const barwa = mix(vec3(0.82, 0.012, 0.002), vec3(4.6, 0.88, 0.055), smoothstep(0.3, 0.8, zar));
        const biel = smoothstep(0.02, 0.24, wiek).oneMinus().mul(smoothstep(0.06, 0.28, u).oneMinus()).mul(smoothstep(1.6, 3.2, temperatura));
        const moc = smoothstep(0, 0.44, zar);
        const jasnosc = tlumienie ? moc.mul(select(h.w.lessThan(0), 1, tlumienie)) : moc;
        // Najgorętszy ślad wygrywa, seria nie sumuje emisji.
        rana.rgb.assign(max(rana.rgb, mix(barwa, vec3(9, 7.5, 5), biel).mul(jasnosc)));
      });
    });
  }
}
