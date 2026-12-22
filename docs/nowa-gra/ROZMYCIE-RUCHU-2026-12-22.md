# Rozmycie ruchu: wybór metody i pomiary (2026-12-22)

Stan i zasady: reguła `rozmycie-ruchu`. Tu: dlaczego ta metoda, liczby i czego nie zmierzono.

## Wybór metody

| Droga | Za | Przeciw |
|---|---|---|
| `MotionBlur.js` + `VelocityNode` + MRT z three r183 | prędkość każdego wierzchołka | drugi załącznik koloru z MSAA 4 w każdym passie sceny (przy 5120 × 1440 to 236 MB przy RGBA16F), nowy klucz KAŻDEGO pipeline'u gry, własne wektory we wszystkich partiach i siatkach instancjonowanych; koszt płacony także w bezruchu; 16 próbek bez rozróżnienia warstw = poświata wokół okrętu |
| Głębia i macierze dwóch klatek | bez MRT | długość smugi z klatki, nie z migawki; teleport, przeskok początku buforów, zmiana kadru i pauza dają jednorazową smugę; obrót kamery myszą rozmywa obraz |
| **Głębia i prędkość gracza + pudła rzeczy ruchomych (wybrana)** | bez historii i bez MRT, zero w zwykłej walce, wynik niezależny od liczby klatek | rzecz ruchoma bez zgłoszonego pudła smuży się jak świat; cień okrętu smuży się z podłożem |

Rzeczy przy graczu (strugi, broń, iskry, tarcza) są przezroczyste i nie piszą głębi, więc filtr na gotowym obrazie rozmyłby je razem z tłem. Dlatego rozmycie stoi w środku passa gry: świat → rozmycie → przezroczyste gracza.

## Próbkowanie

Pierwsza wersja (N próbek co L / N, potem N co L / N², najbliższy piksel) kreskowała drobne światła: zaokrąglenie trafiało w jedne piksele dwa razy, w inne wcale. Obecna idzie po całych pikselach dłuższej osi, każdy trafiony raz (test `grzebień razy nakładka`), a nakładka bierze dwa piksele jednym odczytem dwuliniowym.

