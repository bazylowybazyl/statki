// Daleka tarcza planety z reguł. Gdy piksel ma kilka kilometrów, brzeg morza czy metropolia mieszczą się w ułamku piksela: widać schodki, a w ruchu migocą.
// Reguły liczą się wtedy w czterech punktach piksela, a wynik się uśrednia. Tarcza jest już mała, więc kosztuje to mniej niż jeden kadr z ringu.
// AGENT: niższy próg kosztuje: przy 4 km na piksel tarcza zajmuje pół ekranu i cztery punkty dokładały 2,6 ms. Bliżej wygładza filtr pomiaru (`teren.js`).
const OD = 12000, DO = 24000;             // [m gruntu na piksel]: między nimi punkty rozchodzą się od środka, więc nic nie przeskakuje
const PUNKTY = [[-0.125, -0.375], [0.375, -0.125], [0.125, 0.375], [-0.375, 0.125]];

/** Barwa z cieniem gór. `ile` — jego siła (`D.ileCienia`): blisko gruntu gaśnie, bo cień rzuca już teren. */
export const zCieniem = (w, ile = 1) => w.cien ? w.barwa.mul(w.cien.mul(ile).oneMinus()) : w.barwa;

/** `dx`, `dy` — przesunięcie punktu kuli o piksel w prawo i w dół (jednostkowe wektory kuli). Zwraca średnie { barwa, woda, nachylenie, noc }.
 * `widac` 0…1 — ile gruntu widać przez chmury: pod pełną chmurą nie liczy się wcale. */
export function gruntPiksela(T, { grunt, noc, dane }, dir, dx, dy, piksel, widac = null) {
  const { Loop, If, float, int, normalize, smoothstep, step, vec2, vec3 } = T;
  const daleko = smoothstep(OD, DO, piksel).toVar(), ile = widac ? step(OD, piksel).mul(3).add(1).mul(step(0.012, widac)).toVar() : step(OD, piksel).mul(3).add(1).toVar(), waga = float(1).div(widac ? T.max(ile, 1) : ile).toVar();
  const barwa = vec3(0).toVar(), swiatla = vec3(0).toVar(), woda = float(0).toVar(), nachylenie = vec2(0).toVar(), p = daleko.mul(-0.5).add(1).mul(piksel).toVar();
  Loop({ start: int(0), end: int(ile), type: 'int', condition: '<' }, ({ i }) => {
    const nr = float(i).toVar(), o = vec2(0).toVar();
    PUNKTY.forEach((q, k) => { If(nr.greaterThan(k - 0.5), () => { o.assign(vec2(...q)); }); });
    const w = grunt(normalize(dir.add(dx.mul(o.x.mul(daleko))).add(dy.mul(o.y.mul(daleko)))).toVar(), p);
    barwa.addAssign(zCieniem(w, dane?.ileCienia).mul(waga)); woda.addAssign(w.woda.mul(waga)); nachylenie.addAssign(w.nachylenie.mul(waga));
    if (noc) swiatla.addAssign(noc(w).mul(waga));
  });
  return { barwa, woda, nachylenie, noc: swiatla };
}
