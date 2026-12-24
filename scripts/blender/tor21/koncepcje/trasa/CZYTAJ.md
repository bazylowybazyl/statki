# Trasa wybrana: jeden tor, zmienne otoczenie

Decyzja użytkownika (2026-12-22): szyny i platformy ze „Struny” na całej długości, a otoczenie zmienia się odcinkami. Odcinki, kilometry i zasady: `docs/nowa-gra/KONTRAKT-tor-ringu-planety21.md`, „Wybrana trasa”. Polecenia, kadry, warsztat, szkło i kontrola: `scripts/blender/tor21/wspolne/CZYTAJ.md`.

**Otoczenie ma wyglądać tak, jak użytkownik je widział** w obrazach `.tmp/blender/tor21/<grzbiet|akcelerator|akwedukt|struna>/`. Przenosisz je z `koncepcje/<nazwa>/` i dopasowujesz do kling, nie projektujesz od nowa i nie usuwasz charakterystycznych form. Kod kopiujesz do swoich plików. Cztery koncepcje wyjściowe zostają nietknięte i nie wolno z nich importować.

## Kto co pisze

| Moduł | Przęsła | Jego pliki | Kadry do oceny |
|---|---|---|---|
| `o_grzbiet.py` | 160–238 | `o_grzbiet_narz.py` (narzędzia), `o_grzbiet_podstawa.py`, `o_grzbiet_miasto.py`, `o_grzbiet_przystan.py` | `tor_grzbiet`, `bok_grzbiet`, `przejscie_miasto` |
| `o_akcelerator.py` | 398–508 | `o_akcelerator_bryly.py` (narzędzia), `o_akcelerator_tor.py`, `o_akcelerator_zaklady.py`, `o_akcelerator_para.py`, `o_akcelerator_powloka.py` | `tor_fabryka`, `bok_fabryka`, `przejscie_fabryka`, `przejscie_pustka` |
| `o_akwedukt.py` | 747–857 | `akwedukt_bryly.py` (narzędzia, też dla tunelu), `akwedukt_tor.py`, `akwedukt_prad.py` | `tor_akwedukt`, `bok_akwedukt`, `przejscie_akwedukt` |
| `t_struna.py` (z przejściem 972) | 858–972 | `struna_muszla.py`, `struna_studnia.py`, `struna_brama.py` | `tunel_szybki`, `tunel_brama`, `tunel_studnia` |
| `t_akwedukt.py` (z rampą) | 973 i dalej | `akwedukt_nawa.py`, a z odkrytego toru `akwedukt_bryly.py`, `akwedukt_tor.py`, `akwedukt_prad.py` | `tunel`, `rampa` |
| `kotwice.py` | 239, 397, 509, 746 | `struna_kotwica.py` (wspólny szkielet), `struna_kotwica_miasto.py`, `struna_kotwica_fabryka.py`, `struna_bryly.py` (warsztat ścian, też dla `struna_brama.py`) | cztery kadry `przejscie_*` |
| `o_struna.py` (wzór modułu) | 240–396, 510–745 | | `tor`, `tor_bok` |
| `zejscie.py` (wyrzutnia i zejście z miasta A, z własnymi szynami) | 158–191 | `zejscie_plan.py`, `zejscie_estakada.py`, `zejscie_miasto.py`, `zejscie_wyrzutnia.py` | `wyjazd`, `zejscie` |
| `czolo_brama.py` (czoło miasta B, odmiana „Brama”) | krawędź miasta, ok. 857 | `czolo_brama_*.py`, wymiary w `czolo_brama_wymiary.py` | z `czolo=brama`: `czolo`, `czolo_blisko`, `wlot`, `czolo_orbita` |
| `czolo_klif.py` (czoło miasta B, odmiana „Klif”) | krawędź miasta, ok. 857 | `czolo_klif_*.py`, wymiary w `czolo_klif_wymiary.py` | z `czolo=klif`: `czolo`, `czolo_blisko`, `wlot`, `czolo_orbita` |
| `powrot.py` (nowe pasy od planety: szyny i to, co je niesie) | 160–857 | `powrot_narz.py`, `powrot_akwedukt.py`, `powrot_fabryka.py`, `powrot_grzbiet.py`, `powrot_kotwica.py`, `powrot_portal.py` | `przekroj`, `rozjazd` z `obwod=1` |
| `wiraz.py` (wygina przęsła wzdłuż drogi), `wiraz_bryly.py` (konstrukcja łuku, słup zjazdu, bramownice) | obwód od przęsła 800 | droga: `obwod.py`, lustro `src/game/tor21/obwod21.js` | `wiraz u=<km>` z `obwod=1` |
| `lacznice_bryly.py` (dworce i dźwigar małych rozjazdów) | 217, 452, 575 ± 23 | droga: `lacznice.py`, lustro `src/game/tor21/lacznice21.js` | widoki toru z `obwod=1` |

Wiersze `zejscie.py`, `czolo_brama.py` i `czolo_klif.py` to nie otoczenia: `koncepcja.py` woła ich `zbuduj(baza)` raz na miejsce (`koniec_a`, `czolo_b`), a nie raz na przęsło.

Jeden wykonawca bierze cały wiersz (albo kilka) i pisze tylko w plikach tego wiersza. Kotwice najlepiej dać komuś, kto widzi już oba sąsiednie otoczenia.

Wspólne pliki rdzenia zmienia tylko sesja prowadząca: `koncepcja.py`, `odcinki.py`, `szyny.py`, `fala.py`, `platformy.py`, `siatki.py`, `barwy.py`. Brakuje Ci czegoś w rdzeniu? Napisz to w wyniku, nie obchodź i nie poprawiaj sam.

## Umowa z modułem otoczenia

`koncepcja.py` stawia szyny, falę światła, platformy i ruch. Dla każdego przęsła pyta moduł, który za nie odpowiada (`odcinki.modul(n)`), i wczytuje go dopiero wtedy, gdy to przęsło jest w miejscu.

```python
# o_przyklad.py
import siatki as R                                   # albo własne narzędzia, albo sam warsztat
import szyny                                         # KOTWY, BRYLA, SZCZELINY, BUDZET

def odmiana(n):                                      # numer przęsła → klucz odmiany; None = tu nic nie stoi
    return 'wieza' if n % 7 == 3 else 'zwykle'

def zwykle():                                        # bez argumentów → część albo lista części
    …
    return R.czesc('Przykład · przęsło', 'przeslo')

def wieza():
    …
    return R.czesc('Przykład · wieża', 'wyroznione')

ODMIANY = {'zwykle': zwykle, 'wieza': wieza}         # budowane są tylko odmiany, które stoją w miejscu

# Trzy funkcje nieobowiązkowe:
def zamkniecie(strona): …                            # 'poczatek' (X = −946) albo 'koniec' (X = +946) → część zamykająca przekrój przy kotwicy
def lampy(baza, przesla, okret): …                   # przesla = [(n, x), …] tego modułu, okret = x Atlasa albo None
def dodatki(baza, przesla, okret): …                 # wszystko spoza siatki przęseł: wycięcia w mieście, rampa, rzeczy pojedyncze
```

- **Osie przęsła**: X od −946 do 946 w kierunku lotu, Y od planety, Z od osi lotu (na odkrytym torze i w tunelu −3600). Część wstawia `koncepcja.py`, sam jej nie stawiaj.
- **Rodzaj** jest obowiązkowy: `przeslo`, `wyroznione` na torze odkrytym, `tunel` w tunelu, `rampa` od przęsła 997. Na tych przęsłach (997 i dalej) część stoi prosto na Z = −3600, a nie na osi rampy.
- **Bez miejsc**: nie pytaj, w którym miejscu jesteś. Odmiana zależy tylko od numeru przęsła, więc otoczenie wygląda tak samo w każdym kadrze i w grze. Numery środków kadrów: km 405 → 214, km 858 → 453, km 1000 → 528, km 1520 → 803, km 1834 → 969, kadr `tunel` → 994. Kolejność dobierz tak, żeby przy środku kadru stało to samo, co użytkownik widział przy km 1000 (528).
- **Barwy** zakładaj na poziomie modułu (`w.nowy_kolor`). Moduły z tego katalogu są wczytywane od nowa w każdym miejscu, więc nie trzymaj stanu między miejscami.
- **Lampy** tylko do ok. 16 km od okrętu, dalej wystarcza emisja.
- Moduł nie importuje modułów innych wykonawców. Wyjątek: kotwice korzystają z `o_struna` (niżej).

Brak pliku daje uwagę w konsoli, w json obrazu, na planszy i ostrzeżenie kontroli, a na przęsłach stoją same szyny. Błąd w module zachowuje się tak samo, tylko w kontroli jest błędem. Kadr, który modułu nie używa, nie zauważa niczego.

## Jak otoczenie niesie szyny

`szyny.KOTWY` to punkty, w których wsporniki łapią klingi. Każdy ma `y`, `z` na poszyciu, `normalna` na zewnątrz w płaszczyźnie (y, z), `kat` (kierunek wspornika „Struny” w stopniach od +Y ku +Z, dobry punkt wyjścia) i `szer` (miejsce na stopę). X jest dowolne.

| Kotwa | y, z | Do czego |
|---|---|---|
| `brzuch_planeta` | −70, −696 | wspornik pasa wewnętrznego |
| `brzuch_srodek` | 180, −792 | filar, wręga, łuk od dołu |
| `brzuch_kosmos` | 330, −840 | ciężki wspornik szyny oporowej: tędy płynie siła odśrodkowa |
| `wewn_spod` | −1556, −360 | jedyne podparcie pasa od planety, smukłe |
| `zewn_spod`, `oporowa_spod` | 1610, −379 i 1890, −432 | podparcie pasa zewnętrznego i szyny oporowej |
| `oporowa_lico` | 1970, −262…−350 | belka albo ściana oparta o szynę od kosmosu |
| `oporowa_gora` | 1905, −112 | liny i cięgna od góry |
| `posadzka` | 0, −690 | w tunelu klinga główna leży na posadzce |

- Wspornik wchodzi w klingę 6–20 m, żeby nie było szczeliny, i nie wychodzi z niej górą.
- `szyny.BRYLA` podaje dokładne przekroje (listy punktów y, z) trzech kling i klingi głównej w tunelu.
- Nad wierzchem kling nie może być niczego: `koncepcja.py` sprawdza to przy każdej odmianie i zgłasza błąd „wchodzi w szyny”. Skrajnie pasów liczy kontrola.
- `szyny.SZCZELINY` (Y −1420…−470 i 540…1405) to prześwity na planetę i kosmos. Stoją w nich tylko wsporniki, najwyżej co 473 m. Ciągła zieleń, rura albo rozdzielnia między pasami zamyka prześwit, więc zostaje na zewnątrz szyny oporowej. Jeśli użytkownik widział coś ciągłego w prześwicie, zostaw to wąskie i odsunięte od kling, tak żeby po obu stronach było widać niebo.
- Otoczenie nie ma własnych szyn, cewek, świateł jazdy ani platform. Kable i uzwojenia jako wystrój Akceleratora zostają, ale nie leżą na klingach.

## Budżet trójkątów na przęśle

| | Razem | Szyny | Otoczenie |
|---|---|---|---|
| Przęsło zwykłe | 60 000 | 14 000 | 46 000 |
| Przęsło wyróżnione | 90 000 | 14 000 | 76 000 |
| Segment tunelu | 40 000 | 7 500 | 32 500 |
| Rampa, 13,8 km | 250 000 | 60 000 | 190 000 |

Kontrola liczy razem szyny i otoczenie z tego samego przęsła. Kotwica to przęsło wyróżnione.

## Granice odcinków

- Kotwica zajmuje skrajne przęsło Struny. Sąsiad niczego nie dorabia, tylko domyka swój przekrój: `zamkniecie('koniec')` stawia się na ostatnim przęśle przed kotwicą (238, 508), `zamkniecie('poczatek')` na pierwszym za nią (398, 747, 973). `odcinki.sasiad_kotwicy(n)` mówi, czy to takie przęsło, gdy potrzebna jest osobna odmiana zamiast samego zamknięcia.
- `kotwice.odmiana(n)` dostaje numer 239, 397, 509 albo 746. Od strony Struny kotwica kończy się na X = ±946 dokładnie przekrojem cięciwy i nic więcej: `o_struna.cieciwa(od, do, siodlo=False)` rysuje właściwy odcinek, `o_struna.CIECIWA` to jej (y, z) na styku. Drugi koniec jest dowolny.
- 972 należy do `t_struna.py`: osobna odmiana, która zaczyna się przekrojem muszli, a kończy przed nawą Akweduktu.
- Kontrola wie o tym wszystkim: szyny porównuje na każdej granicy, otoczenie tylko z tym samym otoczeniem, a części kotwic i zamknięć mogą mieć różne końce.
- Kontrola składa też każde przęsło w całość (szyny i otoczenie) i zgłasza jako błąd: klingę, w którą otoczenie nigdzie nie wchodzi, oraz dziurę w posadzce tunelu. Części „Ekran …” muszą mieć UV z kontraktu i jeden arkusz bez szyby.

## Zwrot ścian

Gra rysuje jedną stronę ściany, Blender obie, więc na obrazie z Blendera tego błędu nie widać. Bryła ma patrzeć na zewnątrz, a powierzchnia otwarta (strop, podłoga, gzyms, okno malowane) ku widzowi.

- Kontrola ma dwa sprawdziany. „Zwróconych tyłem na zewnątrz” znajduje wywrócone bryły zamknięte. „Promieni kamery trafia w tylną stronę ściany” strzela z prawdziwych miejsc kamery gry, z osi pasów i dookoła okrętu, więc znajduje także pojedyncze arkusze i otwarte końce. Działa dla każdej nowej części bez żadnych wpisów.
- `promienie=3` ogląda każdy zestaw przęsła z trzech miejsc zamiast z jednego (przed oddaniem swojej części), `promienie=kadry` liczy same nazwane kadry, `promienie=0` pomija sprawdzian. W `kontrola.json`, w polu `tylem`, przy każdym miejscu są granice w układzie przęsła, normalna, barwa i `podglad`: gotowe parametry `widok=zblizenie`, które pokazują to miejsce.
- Szyby (`w.szyba` i pokrewne, kody 0,471–0,474) gra rysuje z obu stron, więc promień przez nie przechodzi. Zwykłe okna `w.glazing` mają jedną stronę.
- Same ustawiają zwrot: `siatki.toczenie`, `siatki.rura`, `siatki.loft`, `siatki.pudlo`, bryły w `o_akcelerator_bryly.py` i `akwedukt_bryly.przemiec`. Ręcznie: `siatki.siec` i `siatki.zaslepka` mają `odwroc`, `struna_bryly.Lico` patrzy tam, gdzie jego `w`.
- Skrzynka przy ścianie nie ma tyłu, bo zwykle go nie widać. Gdy wystaje poza ścianę albo wisi przed szczeliną, dodaj go: `Lico.kostka(…, tyl=True)`, `akwedukt_bryly.pudlo(…, konce=True, tyl=True)`.
- Najczęstsze braki: spód listwy, belki i daszka widziany z platformy, koniec toczenia bez punktu na osi, plecy żebra ponad krawędzią dachu, półka na zwężeniu słupa, wstęga światła widoczna także od tyłu (podwój sam pasek).
- Przecięcia widoczne na stykach przęseł i pojedyncze promienie na krawędziach sprawdzian pomija; ostrzega od trzech promieni na część.

## Zieleń

Drzewa, krzewy i pnącza sadzi `zielen.py`: `drzewa(x, y, z, r, h, mieszanka)`, `zwisy(łamana, z, długości)`. Każde wywołanie zostawia znacznik miejsca, a korony z brył dodane w `with zielen.bryly():` widać w podglądzie i w grze z daleka. Z bliska gra stawia w miejscach znaczników obrazki gatunków z `scripts/blender/tor21/drzewa/`. Funkcje `drzewa`, `gaj` i `szpaler` z `o_grzbiet_narz.py`, `struna_bryly.drzewa` i `akwedukt_tor.aleja` robią to same.

## Szyny i rampa

- Rampa stoi w dwóch miejscach: w `centrum` i, widziana z daleka, w `tunel_b`, gdzie zamyka koniec prostej nawy. Dlatego `baza.X_RAMPY` i `baza.otwor_rampy()` liczą się w układzie bieżącego miejsca, a o tym, czy rampa stoi, decyduje numer przęsła (997), nie nazwa miejsca.
- `szyny.przeslo()` na odkrytym torze i `szyny.tunel()` pod miastem mają ten sam wierzch, różni je tylko brzuch klingi głównej. Kontrola tego pilnuje.
- Od przęsła 997 pasy boczne biegną prosto (`szyny.boczne()`), a klinga główna wspina się osią rampy. Sztywne odcinki rozchodzą się tam na stykach, bo szyna leży 466 m pod osią. Prostą część wygina `siatki.po_osi(część, [x, …])` → (jedna siatka, x), którą stawiasz w `dodatki`: `baza.postaw(o, [(x, 0, 0)])`. Punkty co 473 m daje `szyny.x_rampy(baza)`.
- Wspólne dla Struny są `siatki.py` i `barwy.py`. Bufor warsztatu (`w.block`, `w.beam`…) i bufor `siatki` trafiają do jednej części w `R.czesc`.

## Fala światła

Świecą nieruchome cewki toru, a jasność każdej zależy tylko od odległości od platformy: `fala.jasnosc(dx, połowa długości, rodzaj)`. W zwykłym kadrze każda cewka ma jedną jasność i stoi w podziałce szyn. W kadrze `ped=1` cewki zlewają się w gładką smugę. W grze ma to być ten sam wzór w shaderze szyn: maska cewki × jasność od odległości, a przy dużej prędkości maska uśredniona wzdłuż toru.

## Próby

```sh
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; W=scripts/blender/tor21/wspolne
"$B" -b --factory-startup --python-exit-code 1 --python $W/render.py -- koncepcja=trasa widok=tor_akwedukt szer=960 probki=32 limit=15 moduly=o_akwedukt ruch=0
"$B" -b --factory-startup --python-exit-code 1 --python $W/render.py -- koncepcja=trasa widok=zblizenie nazwa=wspornik m=podejscie oko=-900,-300,-200 cel=0,1200,-700 fov=45 moduly=o_akwedukt
"$B" -b --factory-startup --python-exit-code 1 --python $W/kontrola.py -- koncepcja=trasa moduly=o_akwedukt,o_struna
```

- Zbliżenia platformy Atlasa: `widok=zblizenie nazwa=plaszczka m=odkryty oko=1709.9,937.6,-329 cel=1193.6,632,-330.5 fov=14.14` i `nazwa=plaszczka_rufa m=odkryty oko=-1055.2,-804.8,105.8 cel=-565.3,-522.4,-94.6 fov=21.95`. Parametry każdego obrazu są też w polu `polecenie` jego pliku json.
- `moduly=` buduje tylko wymienione otoczenia, `ruch=0` pomija statki i małe platformy. Obrazy końcowe i ostatnia kontrola idą bez obu.
- Rób próby we własnym katalogu, żeby nie nadpisywać cudzych: `TOR21_WYNIKI=.tmp/blender/tor21/trasa-<otoczenie>`. Gotowe obrazy trafiają do `.tmp/blender/tor21/trasa/`.
- Każdy kadr obejrzyj też z `ped=1`: poprzeczki gęstsze niż co 500 m zlewają się w dywan i zamykają prześwity.
- `python odcinki.py` wypisuje tabelę odcinków i sprawdza ją z kontraktem.

## Eksport do gry

`eksport_gry.py` (polecenie w nagłówku) buduje każdą odmianę raz, a `scripts/tor21-gry.mjs` robi z niej poziomy szczegółów i pliki gry.

- Najpierw obok: `… eksport_gry.py -- gra=0`, potem `TOR21_ZESTAW=.tmp/tor21/<katalog> node scripts/tor21-gry.mjs` i testy `tor21Zestaw` i `tor21Obraz`. Do `assets/terra-nova/tor21/` podmieniaj całość naraz, gdy nikt nie uruchamia gry.
- Czoła miast opisuje tabela `CZOLA` w `eksport_gry.py`: „Brama” stoi na krawędzi A (przęsło 160, odbita w X), „Klif” na B (858). Moduł czoła daje funkcję `zbuduj(baza)`, która woła `baza.postaw`; eksport dzieli wynik na cztery części według Y, ekrany („Ekran …” z UV) i mgłę (`PARA_CZOLA`) wyjmuje osobno, a części podglądowe (`BEZ_CZOLA`) pomija. Po zmianie: `eksport_gry.py -- tylko=klif` albo `tylko=brama`.
- „Brama” ma dwa przekroje miasta w `czolo_brama_wymiary.py` (`NA_A`): na krawędzi A dochodzą wrota w środkowym portalu, przyczółek Grzbietu i jarzma pod klingą. Do obrazów w Blenderze wybiera je miejsce „koniec_a”.
- Światło zakamarków czół wypieka `scripts/tor21-gry.mjs` (`wypiek`): zacienienie w barwie, łuna lamp w osobnym kanale. Woda kaskad ma własny kod 0,88 i w grze płynie.
- Zejście (przęsła 160–191): z bliska każde przęsło składa się z kilku części (dno, cokół, miasto na tarasie, dodatki, sierpy albo widełki), a uproszczone poziomy całego przęsła wozi jego konstrukcja (`calosc`). Przęsło 160 jest docięte do kamienia Bramy (`w_bramie`), a zamiast portalu wylotu z `zejscie_wyrzutnia.py` stoi Brama.
- Zwoje miedzi (kod 0,17, barwa miedzi) zostają na średnim poziomie osobnymi opaskami i mają podwójną wagę: po nich poznaje się jarzma fabryki.
- W tunelu daleki poziom ma tylko ściany zwrócone do wnętrza. Zamknięta skorupa świeciła z zewnątrz dachem, a od środka była za ciemna.
- Poręcze przy szczelinach szyn są w `szyny.py` jednostronne. Drugą stronę długich listew dodaje eksport (`dwustronne_porecze`), dlatego kontrola dalej zgłasza je jako „Trasa · szyny”, y −176…184, z −468.

## Czego jeszcze nie ma

Miasto B jako miasto rozrywki: Klif jest w grze w postaci z koncepcji, przebudowa pod rozrywkę przyjdzie tym samym poleceniem eksportu.
