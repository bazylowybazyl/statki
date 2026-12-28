import { Matrix3, Matrix4, Vector3, Vector4 } from 'three/webgpu';
import { If, clamp, dot, max, uniform, vec3, vec4 } from 'three/tsl';
import { WIATR_MS } from '../../../dema/planeta-seamless/pedChmur.js';
import { torAtlasa } from './sladAtlasa.js';
import { BOK, DOL, KAFEL } from './poleSladu.js';
import { transport3D } from './transport3D.js';
import { oplywKadluba } from './oplywKadluba.js';

/** `d` — model okrętu gracza: jego bryła i klapy rozpychają chmurę. */
export function wirChmur(k, transformacja, d) {
  const tor = torAtlasa();
  const oplyw = d?.mapa && oplywKadluba(d);
  const doKadluba = new Matrix3(), wiatrP0 = new Vector3();
  const E = uniform(new Vector3()), N = uniform(new Vector3()), Z = uniform(new Vector3());
  const poczatek = uniform(new Vector3()), srodek = uniform(new Vector3()), r2 = uniform(-1);
  const rozmiar = uniform(new Vector3());
  const kadlub = uniform(new Vector4(0,0,0,0));
  const { pole, odczyt, przygotuj, jadra } = transport3D(E,N,Z);
  const w = new Vector3(...WIATR_MS), wiatr = new Vector3(), grunt = new Vector3(), baza = new Vector3();
  const lokalnie = new Matrix4(), poprzednia = new Matrix4(), macierz = new Matrix4(), poza = new Matrix4();
  const przes = uniform(new Vector3()), pozycja = new Vector3();
  let poczatekWiatru = 0, czas = -Infinity, ostatniWypiek = -Infinity;
  let popraw = false, zasieg = -1;

  // Maszyna, siatka i historia są wyrażone w jednym układzie planety.
  // Duży początek świata odejmujemy w double, zanim dane trafią do GPU.
  function nowaBaza(pogoda) {
    poprzednia.makeBasis(E.value,N.value,Z.value).setPosition(baza);
    Z.value.setFromMatrixPosition(macierz).normalize();
    E.value.set(Z.value.z,0,-Z.value.x);
    if (E.value.lengthSq() < 1e-12) E.value.set(1,0,0);
    E.value.normalize();
    N.value.crossVectors(Z.value,E.value);
    wiatr.copy(w).addScaledVector(Z.value,-w.dot(Z.value));
    grunt.copy(Z.value).multiplyScalar(k.R);
    baza.copy(grunt);
    poczatekWiatru = pogoda;
    lokalnie.makeBasis(E.value,N.value,Z.value).setPosition(baza).invert();
    if (tor.liczba) tor.zmienBaze(poprzednia.premultiply(lokalnie).elements);
    ostatniWypiek = -Infinity;
  }

  function wyczysc() {
    kadlub.value.w = 0;
    tor.wyczysc();
    pole.wyczysc();
    oplyw?.ustaw(null);
    r2.value = zasieg = -1;
    czas = ostatniWypiek = -Infinity;
    popraw = false;
  }

  function ustaw(s, gracz, u, t, pogoda, widac = true, wZasiegu = true) {
    popraw = false;
    if (t < czas-0.1) wyczysc();
    const lot = s && s.h >= 320 && s.h <= 13300 && !s.naGruncie && !s.rozbity && !!gracz;
    if (!lot && !tor.liczba) { r2.value = -1; return; }
    // Po oddaleniu zachowujemy historię w metrach, tylko jej odczyt na
    // karcie jest wstrzymany. Powrót w pauzie również odtwarza pole.
    if (t > czas || (wZasiegu && ostatniWypiek === -Infinity)) {
      czas = t;
      baza.copy(grunt).addScaledVector(wiatr,pogoda-poczatekWiatru);
      if (lot) {
        macierz.copy(gracz.partie.grupa.matrix);
        macierz.elements[12] += u.X-k.x;
        macierz.elements[13] += u.Y+k.y;
        macierz.premultiply(transformacja);
        // Przy długim locie przenosimy wszystkie żywe przekroje do nowej
        // płaszczyzny stycznej. Skok ani biegun nie łączą końców na skróty.
        if (!tor.liczba || pozycja.setFromMatrixPosition(macierz).distanceToSquared(baza) > 72000**2) nowaBaza(pogoda);
        lokalnie.makeBasis(E.value,N.value,Z.value).setPosition(baza).invert();
        poza.multiplyMatrices(lokalnie,macierz);
      }
      tor.aktualizuj(t, lot ? poza.elements : null, gracz?.d.obrys, s, gracz?.dysze);
      if (!tor.liczba) { wyczysc(); return; }
      if (!wZasiegu) {
        kadlub.value.w = 0;
        oplyw?.ustaw(null);
        ostatniWypiek = -Infinity;
        r2.value = zasieg = -1;
        return;
      }
      if (oplyw && lot && tor.leci) {
        oplyw.zmienOkret(gracz.d);
        doKadluba.setFromMatrix4(macierz).transpose();
        wiatrP0.copy(wiatr).applyMatrix3(doKadluba);
        oplyw.ustaw(s,poza,t,wiatrP0,gracz.dysze,!tor.odKonca(0).laczy);
      } else oplyw?.ustaw(null);
      // Przy odlocie impulsy liczymy z wieku. Nawet pominięcie wielu
      // klatek nie wstrzymuje zarastania ani dryfu względem terenu.
      const wiek = t-tor.odKonca(0).t;
      if (t-ostatniWypiek >= (tor.leci ? 1/90 : wiek < 3 ? 1/30 : 1/12)) {
        ostatniWypiek = t;
        if (pole.zbierz(tor,t,poza.elements,gracz?.dysze)) {
          przygotuj(t-poczatekWiatru);
          popraw = true;
          for (let i=0; i<3; i++) {
            rozmiar.value.setComponent(i,(pole.max[i]-pole.min[i])*KAFEL/2000);
            przes.value.setComponent(i,((pole.max[i]+pole.min[i])*0.5-(i===2 ? DOL : BOK/2))*KAFEL/1000);
          }
          zasieg = rozmiar.value.lengthSq();
        } else zasieg = -1;
      }
    }
    poczatek.value.copy(baza).multiplyScalar(0.001);
    srodek.value.copy(poczatek.value).addScaledVector(E.value,przes.value.x)
      .addScaledVector(N.value,przes.value.y).addScaledVector(Z.value,przes.value.z);
    r2.value = widac ? zasieg : -1;
    // Blisko poruszającego się poszycia gęstość zmienia się na
    // kilkudziesięciu metrach. Po odlocie wał rozszerza się i wygładza.
    const m = macierz.elements;
    kadlub.value.set(m[12]*0.001,m[13]*0.001,m[14]*0.001,
      r2.value > 0 ? Math.max(0, 1 - (t-tor.odKonca(0).t) / 2.5) : 0);
  }

  const krok = {
    name: 'Atlas — kilwater w chmurach',
    warm({ renderer }) { oplyw?.warm(renderer); renderer.compute(jadra); },
    update({ renderer }) {
      const liczono = oplyw?.update(renderer);
      if (!popraw) return liczono;
      popraw = false;
      renderer.compute(jadra);
      return true;
    }
  };

  function obejmuje(km) {
    const d = km.sub(srodek);
    return dot(d,d).lessThan(r2);
  }

  function przeplyw(km) {
    const wynik = vec4(km,1).toVar();
    If(obejmuje(km), () => {
      const d = km.sub(poczatek).toVar();
      const p = vec3(dot(d,E),dot(d,N),dot(d,Z)).toVar();
      If(p.sub(przes).abs().lessThan(rozmiar).all(), () => {
        if (oplyw) {
          // Złożenie odwrotnych odwzorowań. Najpierw cofamy lokalny
          // opływ, następnie rozepchnięcie przez cały tor przelotu.
          const f = oplyw.gaz(p);
          const z = E.mul(f.x).add(N.mul(f.y)).add(Z.mul(f.z));
          wynik.assign(vec4(km.add(z),f.w.oneMinus()));
          odczyt(p.add(f.xyz).toVar(),wynik);
        } else odczyt(p,wynik);
      });
    });
    return wynik;
  }

  function przecina(a,b) {
    const d = b.sub(a);
    const t = clamp(dot(srodek.sub(a),d).div(max(1e-8,dot(d,d))),0,1);
    return obejmuje(a.add(d.mul(t)));
  }

  return { ustaw, wyczysc, krok, tor, pole, przeplyw, przecina, obejmuje, oknoOplywu: kadlub,
    aktywny: () => r2.greaterThan(0), pionowyZasieg: 1.65, siatkaSwiatla: true,
    gestosc: (km, baza, odczyt, ruch) => baza.mul(ruch.w) };
}
