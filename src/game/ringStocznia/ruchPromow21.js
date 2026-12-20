// Kursy zmianowe Terra Novy. Dwa lokalne pasy promów po stronie miasta
// i dwa przy dokach. Pary na innych wysokościach niż frachtowce. Dla
// obserwatora dostępne jest zawsze to samo okno wokół kilometrażu s.
// Rozstaw dzieli cały obwód, więc zawinięcie kąta nie zmienia fazy.
export function planPromow21(o) {
  function linia(bok,z,v,rozstaw,klucz) {
    const n=Math.round(o.obwod/rozstaw);
    return {bok,z,v,n,krok:o.obwod/n,klucz};
  }
  return [
    linia(-902,-794,-221,468,483),linia(902,-794,192,476,5655),
    linia(-503,-1225,-318,615,711),linia(503,-1225,296,582,929)
  ];
}

// Deterministyczne zespoły i luki między nimi. Odstęp nie spada
// poniżej 42% kroku nawet gdy kolejny numer to ponownie zero.
export function kilometrPromu21(linia,i,czas) {
  const nr=i-linia.n*Math.floor(i/linia.n);
  const a=Math.imul(nr^linia.klucz,0x7feb352d);
  const los=(Math.imul(a^(a>>>13),0x6bb9837b)>>>0)/4294967296;
  return (i+los*.58)*linia.krok+linia.v*czas;
}
