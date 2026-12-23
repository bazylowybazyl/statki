// Okręty, strugi i tarcze w chmurach olbrzyma. Materiały okrętów powstają raz na grę z widokiem powietrza pierwszej planety
// (`obiektyWChmurach`), więc gaz jest drugą gałęzią tego samego widoku: przy olbrzymie barwa i przepuszczalność przed kadłubem
// pochodzą z małej objętości liczonej tym samym marszem co chmury (`mglaOkretu` w `scena.js`). Gałąź dokłada jedną teksturę.
import { Vector3 } from 'three/webgpu';
import { Discard, If, length, mix, uniform, vec4 } from 'three/tsl';
import { swiatloWGlebi } from '../../game/olbrzymy/profil.js';
import { zm } from './pomoc.tsl.js';

/** `widok` dotychczasowa funkcja (`ustawAtmosfereOkretow`) albo null. Zwraca funkcję z dodatkową gałęzią i `ustaw` dla procesora. */
export function widokWGazie(widok, obraz) {
  const { aktywny, mglaOkretu, uniformy: u } = obraz;
  const zGory = uniform(new Vector3()), zDolu = uniform(new Vector3()), dzien = uniform(new Vector3());
  function wGazie(kolor, pozycja, addytywny, normalna, farba) {
    const d = zm('float', length(pozycja).mul(0.001)), m = zm('vec4', mglaOkretu(d));
    // Kadłub całkiem zasłonięty zostawia piksel chmur, które za nim są ostrzejsze niż ta objętość.
    If(m.a.lessThan(0.004), () => { Discard(); });
    if (addytywny) { kolor.mulAssign(m.a); return; }
    if (normalna) {
      const pion = u.widok.mul(vec4(normalna, 0)).z;
      kolor.rgb.addAssign(farba.mul(1.42).add(0.022).mul(mix(zDolu, zGory, pion.mul(0.5).add(0.5))).mul(dzien));
    }
    kolor.rgb.assign(kolor.rgb.mul(m.a).add(m.rgb));
  }
  const nowy = (baza, pozycja, addytywny, normalna = null, farba = null) => {
    const kolor = vec4(baza).toVar(), wynik = vec4(0).toVar();
    If(aktywny.greaterThan(0), () => { wGazie(kolor, pozycja, addytywny, normalna, farba); wynik.assign(kolor); })
      .Else(() => { wynik.assign(widok ? widok(kolor, pozycja, addytywny, normalna, farba) : kolor); });
    return wynik;
  };
  const s = [1, 1, 1];
  return { widok: nowy,
    /** Światło nieba na kadłubie na wysokości `h` [km] przy sinusie wysokości Słońca `sz`. Zwraca udział światła wprost ze Słońca. */
    ustaw(profil, h, sz) {
      swiatloWGlebi(profil, h, s);
      const w = Math.min(1, Math.max(0, (110 - h) / 90)), jasno = Math.min(1, Math.max(0, (sz + 0.12) / 0.4)) * w;
      zGory.value.fromArray(profil.okrety.zGory); zDolu.value.fromArray(profil.okrety.zDolu);
      dzien.value.set(s[0], s[1], s[2]).multiplyScalar(jasno);
      return s[1] * s[1];
    } };
}
