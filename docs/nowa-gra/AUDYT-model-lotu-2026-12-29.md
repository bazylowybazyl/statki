# Audyt modelu lotu (2026-12-29)

Zgłoszenie użytkownika: „wsiadłem do veloxa — zauważyłem, jak strasznie drętwy jest model lotu. czuję to we wszystkich statkach — potrzebuję
pełny audyt modelu lotu i jego remake”.

Pomiar: `node scripts/lot-miara.mjs` (prawdziwa scena fizyki, klawisze jak u gracza, bez karty). Liczby „przed” niżej, „po” na końcu.

## Skąd bierze się drętwość

1. **Obrót jest przełącznikiem.** Velox dostaje z dysz bocznych 2194°/s², więc pełne 100°/s ma po trzech klatkach i tak samo staje.
   Nie ma chwili, w której okręt zaczyna się obracać. Krótkie stuknięcie A przestawia dziób o kilka stopni, więc nie da się nim celować.
2. **Okręt nie kładzie się w zakręt.** Przechył w zakręcie wynosi 0° u wszystkich okrętów. Model liczył pozę obrazu (`s.przechyl`), ale w kosmosie nikt jej nie czytał.
3. **Prędkość nie idzie za dziobem.** W zakręcie na pełnym ciągu okręt jedzie bokiem 42–53° i wraca do kursu od 1,2 s (Velox) do 10 s (Augusta).
   Skręt nie kosztuje prędkości (100% cały czas). Tak rusza się krążek na lodzie, nie okręt z silnikami.
4. **Ciąg działa na opak.** Obroty rdzenia dają na starcie 45% siły, a najwięcej tuż przed limitem, gdzie regulator ucina rozpęd w jednym kroku.
   Velox: 0 → 1412 m/s w 0,95 s i koniec, potem nic się już nie dzieje. Dopalacz: +1750 m/s w 0,32 s, a po puszczeniu Shift ściana.
5. **Małe okręty latały jak Atlas.** Custos, Hasta, Bellator i Stella Nova nie miały pola `lotGracza`, więc gra dawała im wiersz Atlasa:
   507 m/s i 18°/s dla fregaty o długości 160 m. Automat podróży liczył im za to drogę hamowania z właściwej klasy.
6. **Dziób, beczka i pion wspólne dla wszystkich.** 23°/s, 90°/s i 280 m/s miała i fregata, i okręt długi na 5,3 km. Velox skręcał 100°/s, a dziób podnosił 23°/s.
   Z podniesionym dziobem i ciągiem pion był obcięty do 280 m/s, więc okręt leciał bokiem do własnego dzioba.
7. **Wielkie okręty nie słuchają.** Augusta obraca się dyszami 1,1°/s² (tabela: 3,4). Po puszczeniu A płynie jeszcze 7,4 s i 29,5°.
8. **Kamera jest przyspawana.** Stoi zawsze w tym samym miejscu za rufą, bez przechyłu, bez odejścia przy ciągu. Efekt dopalacza liczyła od stałych 560–1120 m/s,
   więc Velox miał go włączony cały czas, a Shift nic nie zmieniał. Przy skręcie 100°/s kamera (sufit 75°/s) zostawała w tyle.

## Liczby przed zmianą

| | Velox | Custos | Niszczyciel TN | Pancernik TN | Atlas | Augusta |
|---|---|---|---|---|---|---|
| prędkość [m/s] | 1412 | 507 | 994 | 643 | 507 | 418 |
| 95% prędkości po [s] | 0,95 | 3,28 | 1,33 | 2,10 | 3,28 | 5,60 |
| przyspieszenie obrotu [°/s²] | 2194 | 115 | 345 | 29 | 10,4 | 1,1 |
| obrót o 90° [s] | 0,92 | 5,07 | 1,57 | 3,50 | 5,85 | 14,95 |
| zatrzymanie obrotu [s] | 0,05 | 0,17 | 0,18 | 1,05 | 1,73 | 7,40 |
| poślizg w zakręcie [°] | 53 | 42 | 49 | 44 | 42 | 34 |
| przechył w zakręcie [°] | 0 | 0 | 0 | 0 | 0 | 0 |
