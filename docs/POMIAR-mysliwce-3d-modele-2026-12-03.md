# Pomiar: modele myśliwców i bombowców TN z Blendera w obrazie 3D myśliwców (2026-12-03)

Reguła `mysliwce`, „Obraz 3D”, MODELE Z BLENDERA. Konwersja `node scripts/mysliwce-glb-gry.mjs`, dane `assets/fighters3d/`.

## Konwersja (eksport Blendera z 2026-12-02)

| Rodzaj | Maszyna | Trójkąty eksportu | Po orientacji i widoczności | W grze (z 20 na stożek dyszy) | Plik | Promień (rola) | Na ekranie przy promieniu roli |
|---|---|---|---|---|---|---|---|
| `fighter` | myśliwiec A | 12 206 | 15 979 widocznych | 2 660 | 74 KiB | 11,39 (12) | 25,3 × 14,4 j. (sprite 25,3 × 22,8) |
| `interceptor` | myśliwiec B | 15 456 | 19 819 | 3 101 | 84 KiB | 12,96 (12) | 27,9 × 16,6 (sprite 27,9 × 17,7) |
| `bomber` | bombowiec B | 27 111 | 33 134 | 4 688 | 133 KiB | 15,31 (16) | 44,0 × 39,4 (sprite 32,1 × 44,0) |
| `torpedo` | bombowiec A | 21 207 | 24 583 | 4 161 | 114 KiB | 12,99 (15) | 41,8 × 28,3 (sprite 41,8 × 27,0) |

„Widoczne” bywa więcej niż w eksporcie: ściany brył otwartych dostają kopię tyłem (materiały eksportu są dwustronne). Bryły
zastępcze: 300–800 trójkątów. Błąd odchudzenia (meshoptimizer, bezwzględny): 0,41–0,67 j. — rury i skrzynki w rowach
zostają, drobne nity i krawędzie płyt się upraszczają.

## Koszt GPU (A/B: modele ↔ bryły zastępcze `?mysliwceGlb=0`)

`node scripts/webgpu/mysliwce-obraz-gra.mjs --etapy koszt [--query mysliwceGlb=0]` — 112 maszyn czterech rodzajów z modelem
w kracie (świat stoi), mediana `Core3D.gpuFrameMs` z 40 próbek z maszynami i bez nich (te same klatki sceny), 1600 × 900,
tryb `off`, dwa przebiegi na wariant, na przemian.

| Kadr (wysokość) | Modele: koszt maszyn [ms GPU / klatkę] | Bryły zastępcze |
|---|---|---|
| 9000 j. (daleko, próg 4 px) | 0,053 / 0,052 | 0,003 / 0,002 |
| 3000 j. (zoom bojowy) | 0,054 / 0,053 | 0,002 / 0,002 |
| 900 j. (blisko) | 0,072 / 0,069 | 0,004 / 0,004 |

Wniosek: 112 maszyn z modelami kosztuje ~0,05–0,07 ms GPU na klatkę (bryły ~0,003 ms) — koszt wierzchołków (~1,2 mln na
klatkę), mało zależny od zoomu; poziomy szczegółów nie są potrzebne. Rysunków tyle samo (partia na rodzaj), pipeline ten sam,
0 pipeline'ów synchronicznych (strona i worker), 0 błędów.
