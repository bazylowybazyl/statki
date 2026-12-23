// Uran: spokojne niebo w czterech piętrach. Najwyżej cienkie białe pasma metanu, pod nimi miękka turkusowa pokrywa z prześwitami,
// przez które widać ciemniejsze piętro siarkowodoru, a jeszcze niżej ciemne zarysy ostatniego. Metan w gazie zjada czerwień,
// więc z głębokością robi się coraz ciemniej i bardziej turkusowo.
export const PROFIL_URANA = {
  id: 'uranus', przeplyw: 'uran',
  // Luminancja mapy: pasy 0,31–0,38, czapa do 0,5, białe chmury powyżej 0,7. Zakres wysokości jest celowo mały i szeroki w jasności:
  // przy 13 km między 0,32 a 0,48 samo ziarno mapy wychodziło na wierzchu jako drobne zmarszczki, najmocniej przy białych smugach.
  // Falowanie progu krycia (0,14) otwiera prześwity płatami, a nie tam, gdzie mapa jest ciemna, więc z orbity barwa się zgadza.
  // Pokrywa cieńsza niż 8 km miała w dolinach kłębów miejsca trafiane przez promień co drugi raz: ciemne kreski przy prześwitach.
  pokrywa: { jasnosc: [0.30, 0.72], wierzch: [-4, 4], grubosc: [8, 10], gestosc: 0.17, krycie: [0.27, 0.44, 0.14], kleby: [3.1, 1.2],
    spokoj: 0.6, rzednie: 1, skale: [200, 34], warp: [14, 2.5] },
  pietra: [{ wierzch: -34, spod: -48, faluje: 9, krycie: 0.86, gestosc: 0.3, barwa: [0.10, 0.36, 0.42], zMapy: 0.6, skala: 220 },
    { wierzch: -86, spod: -108, faluje: 14, krycie: 0.88, gestosc: 0.35, barwa: [0.05, 0.27, 0.32], zMapy: 0.1, skala: 260 }],
  // Krycie z `uranus_hf_chmury.jpg`. Piętro jest grube i rzadkie: cieńsze niż 4 km marsz z dużej wysokości przeskakuje i widać łuki.
  // Krycie powyżej 1 przeciemnia cień tych chmur na pokrywie.
  wysokie: { wierzch: 32, spod: 24, krycie: 0.95, klebiaste: 1, gestosc: 0.11, barwa: [0.86, 0.95, 0.97] },
  wiry: { kopula: -4, kolnierz: 2 },
  // Skala gazu większa niż prawdziwa (28 km), bo przy prawdziwej poniżej drugiego piętra widać było samą mgłę.
  gaz: { skala: 48, rozpraszanie: [0.0004, 0.0010, 0.0013], pochlanianie: [0.0042, 0.0009, 0.0006], barwa: [0.55, 0.95, 1],
    mgla: { od: 8, do: 40, gestosc: 0.0004, barwa: [0.7, 0.94, 1] } },
  swiatlo: { niebo: [0.1, 0.17, 0.2], wglab: [17, 58, 60], podPokrywa: 0.62 },
  okrety: { zGory: [0.5, 0.72, 0.78], zDolu: [0.2, 0.4, 0.48] }
};
