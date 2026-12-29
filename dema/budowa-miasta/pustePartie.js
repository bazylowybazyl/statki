// Budowa miasta — PUSTE PARTIE: siatki bez egzemplarzy (typy budowli, których w mieście jeszcze nie ma) kosztują tyle co rysowane, bo renderer liczy im
// wiązania i wysyła uniformy, a jest ich pół tysiąca. Chowa je maska warstw, bo `visible` prowadzą właściciele partii.
//
// WYJĄTEK `mesh.userData.trzymaGraf`: three r183 kasuje graf węzłów, gdy zniknie jego ostatni użytkownik (`NodeManager.delete`). W mapie cienia wersję
// druku mają tylko budynki, które się akurat drukują, więc po ostatnim z nich graf przepadał i następny druk składał go od nowa (90 ms w klatce).
// Pusta siatka z tą flagą zostaje na warstwach: nic nie rysuje, a graf obrazu i cienia ma przez cały czas użytkownika.

/** Funkcja do `traverseVisible`: chowa puste siatki i przywraca te, które dostały egzemplarze. */
export function maskaPustych() {
  const maski = new WeakMap();
  return (o) => {
    if (!o.isMesh || o.userData.trzymaGraf) return;
    const g = o.geometry, pusta = g.isInstancedBufferGeometry ? g.instanceCount === 0 : g.drawRange.count === 0;
    if (pusta && o.layers.mask) { maski.set(o, o.layers.mask); o.layers.mask = 0; }
    else if (!pusta && !o.layers.mask && maski.has(o)) o.layers.mask = maski.get(o);
  };
}
