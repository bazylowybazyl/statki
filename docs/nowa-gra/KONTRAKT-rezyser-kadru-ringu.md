# Reżyser kadru w ringu Terra Novy — umowa (2026-12-24)

Zlecenie użytkownika (2026-12-24): „jesli to wszystko wepniesz do gry i bedzie juz gotowe to bedziesz mial 2 nastepne zadania:
1. rezyser kadru w ringu 2. kolizje w ringu oraz kolizje z ruchem”. Ten plik dotyczy punktu 1.

## Co jest dzisiaj

`kadrRingu.js` rozpoznaje miejsce (kanał, brama G, dworzec R01, hala C, doki), a `stepCameraRigRing` stawia oko nisko za rufą. Kamera
patrzy zawsze wzdłuż dziobu i nie wie, co jest wokół: mija Koronę, dworzec, lagunę i Koło tak samo jak goły kanał, a w walce w kanale
nie szuka przeciwnika. Tor (`kadrToru.js`, `kadrObwodu.js`), dok (`stanDoku.js`) i Zapadlisko (`miastoB/kadr.js`) mają własne kadry
i one zostają.

## Co ma robić reżyser

Prowadzi kadr jak operator, który zna miejsce i pilota: gracz nadal leci i celuje, a kamera sama pokazuje mu to, co ważne.

1. PODSTAWA to dzisiejsze ujęcie za rufą. Reżyser dokłada do niego poprawki, nie zastępuje go.
2. KU WIDOKOWI: przy ciekawym miejscu kadr obraca się w jego stronę (najwyżej 25° od kursu), oko podnosi się ponad krawędź kanału, żeby
   miasto było widać zza ściany, a okręt schodzi na przeciwną trzecią część kadru. Droga przed dziobem zostaje w kadrze zawsze.
3. WJAZD przez bramę G: niżej i bliżej przed bramą, żeby urosła; po wlocie odjazd i wzniesienie z obrotem w stronę, w którą pilot
   będzie skręcał. Podobnie otwarcie widoku przy wyjeździe z tunelu i przy pierwszym widoku laguny.
4. KULMINACJA: przy przelocie pod Bramą, Koroną, Kołem i dworcem oko schodzi, żeby było czuć skalę.
5. POSTÓJ: gdy okręt stoi kilka sekund i gracz nic nie robi, bardzo wolny dryf po miejscu. Pierwszy ruch gracza go kończy bez szarpnięcia.
6. WALKA W RINGU: kadr obejmuje przeciwnika (cele z `kadr/modul.js: zbierzCeleKadru`) w granicach prześwitu, a kurs zostaje widoczny.
7. TOR I DOK: ich ujęcia zostają; reżyser może dołożyć krótkie spojrzenie w bok (Klif, laguna, dworzec) tam, gdzie oko ma miejsce.
8. CEL gracza (namiar T, cel TRAVEL TO, zamówiony dok, zwrotnica) waży więcej niż ładny widok.

## Czego nie wolno

- CELOWANIE: kursor wskazuje punkt świata przez kamerę. Gdy gracz strzela albo prowadzi cel, kadr się nie obraca sam (obrót ucieka spod
  kursora). Sterowanie A/D/W/S jest względem okrętu, więc umiarkowany obrót kadru mu nie szkodzi, ale kurs musi być czytelny.
- WŁADZA GRACZA: kółko ustawia odległość i reżyser ją szanuje; Alt daje kamerę wolną; ręczny ruch wygrywa zawsze i na kilka sekund.
- NIEPOKÓJ: obrót najwyżej 12°/s i bez szarpnięć (ogranicz też przyspieszenie), brak huśtania między dwoma miejscami (histereza, najkrótszy
  czas ujęcia ok. 4 s), nic nie skacze przy starcie, F9, zmianie okrętu, zmianie trybu ani w pauzie. Wynik ma nie zależeć od FPS.
- OKO W MURZE: oko i bliska płaszczyzna rzutu nigdy nie wchodzą w ścianę, strop, budynek ani pod grunt. Prześwit bierze się z planu
  (`dzielnice21.js`, `bramy21.js`, `orbita21.js`), a w mieście rozrywki z `bryly.bin`. Powstaje wspólne pole brył ringu (umowa kolizji,
  `odstep(luk, bok, z)`), więc trzymaj pytanie o prześwit w jednej funkcji, którą da się podmienić.
- OFFSETY KAMERY tylko przez rig (`src/game/cameraRig.js`). Moduły czyste, bez three i DOM, bez alokacji w klatce.
- POZA RINGIEM nic się nie zmienia. Tryby F2 „przekrój z góry” i „wolna” działają jak dotąd.

## W grze

Przełącznik F2 (tymczasowy, na żywo): „Reżyser kadru w ringu”: filmowy (domyślny) / spokojny (połowa wychyleń, bez dryfu na postoju) /
wyłączony (dzisiejsza kamera, wynik bit w bit jak przedtem). Zmiana na żywo bez skoku.

Koszt: poniżej 0,1 ms procesora na klatkę, zero alokacji.
