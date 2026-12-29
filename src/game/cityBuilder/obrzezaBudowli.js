// City builder — OBRZEŻA BUDOWLI: grunt między budowlą osobną a strefą, w którą wjechała. Czysty JS, bez three i DOM.
//
// Budowla zdejmuje całe komórki strefy (`ZAPAS_KOMOREK`), a jej działka rzadko trafia w podział ulicy na kolumny, więc obok zostawały pasy
// gołej ziemi do 13 m. Obrzeże to zdjęte POMALOWANE komórki bez działek: dostaje sam grunt swojej strefy, bez domów. Komórki niemalowane
// zostają naturą. To pochodna stanu (`miasto.komorki`), więc cofnięcie i buldożer działają same, a zapis jej nie zna.
import { BUDOWLE } from './budowleBudowy.js';
import { typKomorki } from './komorkiBudowy.js';
import { prostokat, roznica, suma, wielokat } from '../cityPlan/ksztalty.js';

/** Obrzeża miasta jako strefy gruntu: [{ klucz, typ, poziom: 1, ksztalt, front }]. Ten sam stan daje te same klucze. */
export function obrzezaBudowli(miasto) {
  const budowle = miasto.stan.budowle || [], grupy = new Map();
  if (!budowle.length || !miasto.komorki) return [];
  for (const S of miasto.komorki.strony) S.geo.kol.forEach((K, c) => K.zdjete?.forEach(([j, P, id]) => {
    const typ = typKomorki(S, c, j), b = typ && budowle.find((q) => q.id === id);
    if (!b) return;
    const kl = `${b.id}|${typ}`;
    if (!grupy.has(kl)) grupy.set(kl, { b, typ, pola: [] });
    grupy.get(kl).pola.push(P);
  }));
  const dzialki = budowle.filter((b) => BUDOWLE[b.rodzaj]).map((b) => prostokat(b.x, b.y, b.obrot, BUDOWLE[b.rodzaj].dl, BUDOWLE[b.rodzaj].gl));
  return [...grupy].map(([kl, { b, typ, pola }]) => {
    const ksztalt = roznica(pola.length > 1 ? suma(...pola.map(wielokat)) : wielokat(pola[0]), ...dzialki.filter((d) => Math.abs(d.x - b.x) < 400 && Math.abs(d.y - b.y) < 400));
    return { klucz: `obrzeze|${kl}|${b.rodzaj}|${podpis(pola)}|${podpis(budowle.map((q) => [[q.x, q.y]]))}`, typ, poziom: 1, ksztalt, front: ksztalt };
  });
}
function podpis(pola) { let h = 17; for (const P of pola) for (const [x, y] of P) h = (Math.imul(Math.imul(h, 31) + Math.round(x * 100), 31) + Math.round(y * 100)) | 0; return `${pola.length}/${h >>> 0}`; }
