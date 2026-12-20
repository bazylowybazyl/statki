// Wspólny rzut ciśnienia w tunelach Cytadeli i Atlasa. W polu MAC
// prędkości zajmują dodatnie ściany komórki, ciśnienie jej środek.
import { clamp, cross, float, length, max, mix, textureStore, vec3, vec4 } from 'three/tsl';

// Wirowość w centrum komórki. Korekta w kierunku rosnącej siły wiru
// ogranicza dyfuzję numeryczną przy adwekcji prędkości.
export function wirowosc({ kernel, indeks, pobierz, sasiedzi, predkosc, wir }) {
  const rotacja = kernel('Rotacja', () => {
    const id = indeks();
    const plus = sasiedzi(predkosc, id, 1), minus = sasiedzi(predkosc, id, -1);
    const [x,y,z] = plus.map((v, i) => v.xyz.sub(minus[i].xyz));
    const w = vec3(y.z.sub(z.y), z.x.sub(x.z), x.y.sub(y.x)).mul(0.5).toVar();
    textureStore(wir, id, vec4(w, length(w)));
  });
  function utrzymaj(id) {
    const omega = pobierz(wir, id);
    const plus = sasiedzi(wir, id, 1), minus = sasiedzi(wir, id, -1);
    const grad = vec3(...plus.map((u, j) => u.w.sub(minus[j].w))).toVar();
    return cross(grad.div(max(length(grad), 0.0001)), omega.xyz);
  }
  return { rotacja, utrzymaj };
}

export const przecieki = (v, minus) => v.x.sub(minus[0].x).add(v.y.sub(minus[1].y)).add(v.z.sub(minus[2].z));

export function rzutCisnienia({ rozmiar, iteracje, kernel, indeks, pobierz, sasiedzi, robocza, a, b, zapisz }) {
  if (iteracje % 2 !== 1) throw Error('Ostatni wynik ciśnienia musi trafić do pola B');
  // Ściana ma zerową przepuszczalność, gdy styka się z bryłą z którejkolwiek strony.
  const przepuszczalnosc = (s, sasiednie, kanal) =>
    vec3(...sasiednie.map(q => max(s, q[kanal]).oneMinus())).toVar();
  const rozbieznosc = kernel('Dywergencja', () => {
    const id = indeks(), v = pobierz(robocza, id);
    const plus = sasiedzi(robocza, id, 1), minus = sasiedzi(robocza, id, -1);
    const otwarte = przepuszczalnosc(v.w, plus, 'w');
    const div = przecieki(v.xyz.mul(otwarte), minus);
    const q = pobierz(b, id).x.mul(0.82);
    textureStore(a, id, vec4(q.mul(v.w.oneMinus()), div.mul(v.w.oneMinus()), v.w, 0));
  });
  const jacobi = (src, dst, nazwa) => kernel(nazwa, () => {
    const id = indeks(), q = pobierz(src, id);
    const suma = float(0).toVar();
    for (const znak of [1, -1]) {
      const s = sasiedzi(src, id, znak);
      for (let i = 0; i < 3; i++) {
        const poza = znak > 0 ? id[i].equal(rozmiar[i] - 1) : id[i].equal(0);
        // Neumann na kadłubie, ciśnienie otoczenia na otwartych końcach.
        suma.addAssign(poza.select(0, mix(s[i].x, q.x, s[i].z)));
      }
    }
    // Ważony Jacobi tłumi naprzemienną składową między sąsiadami.
    // Bez tłumienia wracała w następnym kroku z pamięcią ciśnienia.
    const wynik = mix(q.x, suma.sub(q.y).mul(1 / 6), 0.8).mul(q.z.oneMinus());
    textureStore(dst, id, vec4(wynik, q.yzw));
  });
  const ab = jacobi(a, b, 'CisnienieAB'), ba = jacobi(b, a, 'CisnienieBA');
  const projekcja = kernel('Projekcja', () => {
    const id = indeks(), v = pobierz(robocza, id), q = pobierz(b, id);
    const plus = sasiedzi(b, id, 1);
    const otwarte = przepuszczalnosc(v.w, plus, 'z');
    const dp = vec3(...plus.map((u, j) => id[j].equal(rozmiar[j] - 1).select(0, u.x))).sub(q.x);
    const po = clamp(v.xyz.sub(dp), -3, 3).mul(otwarte).toVar();
    zapisz(id, po, v.w);
  });
  const wynik = [rozbieznosc];
  for (let i=0; i<iteracje; i++) wynik.push(i % 2 ? ba : ab);
  wynik.push(projekcja);
  return wynik;
}
