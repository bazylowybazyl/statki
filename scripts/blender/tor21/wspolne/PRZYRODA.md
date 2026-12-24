# Przyroda tarasu — `przyroda.py`

Góry z erozją, doliny, rzeki, jeziora, lasy, parki i miasto, które im ustępuje. Działający przykład: `koncepcje/proba-przyroda/koncepcja.py`.

## Układ

- `x` — metry po łuku od początku miejsca, jak w `baza`.
- `g` — metry w poziomie od krawędzi tarasu przy kanale: 0 kanał, 8800 początek łuku ściany, ok. 11 200 pionowa ściana.
- `h` — metry nad płaską częścią tarasu.
- Maski miasta biorą `(s, t)`: `s` = `x`, `t` = rozwinięcie tarasu (0…18 432; do 8800 to samo co `g`).

Zakres x zależy od miejsca:

| Miejsce | Miasto | Krajobraz bez rampy i krawędzi |
|---|---|---|
| `koniec_a` | x < 0 | np. `Krajobraz(-24000, 1000)`, dolina od −22 000 do 0 |
| `czolo_b` | x > 0 | np. `Krajobraz(-1000, 24000)`, dolina od 0 do 22 000 |
| `centrum` | po obu stronach | np. `Krajobraz(-15000, 26000)`; rampa zajmuje x −13 835…0 w dnie kanału, tarasu nie rusza |
| `odkryty` | brak | nie stawiaj, nie ma tarasu |

## Krawędź miasta

W `koniec_a` i `czolo_b` przyroda kończy się równo w x = 0, jak kadłub miasta. `postaw` tnie tam grunt, wodę, alejki i bulwary, zamyka przekrój ścianą z warstwami gleby i skały i nie sadzi niczego, co przecina krawędź. Nic nie trzeba wołać.

- Chcesz krajobraz do samej krawędzi: doprowadź dolinę i pasmo do x = 0 (albo dalej), a mapie daj ok. 1 km zapasu za krawędzią. Dolina i góry mają wtedy na krawędzi pełną szerokość i wysokość. Zwężają się tylko te końce, które leżą w mieście.
- Rzeka, jezioro i bulwar mogą przechodzić przez x = 0. Zostaną równo ucięte.
- Chcesz przy krawędzi miasto: zacznij dolinę co najmniej 1,5 km od niej.

## Grunt pod usuniętym miastem

- Miasto znika tylko tam, gdzie stoi grunt. `postaw` mierzy to na gotowej siatce i wypisuje „miasto usunięte bez terenu: … ha”. Powyżej 1 ha przerywa budowę i podaje położenie dziury.
- Razem z budowlą znika wszystko, co stało na jej tarasach i dachu: drzewa, zieleńce, latarnie, pawilony i szkło ogrodów. Log podaje ich liczbę.
- Rzeka i jezioro niosą własny zielony brzeg: ok. 420 m od wody, staw w parku ok. 210 m. Można je więc postawić poza doliną, ale odsuną tam miasto.

## Przykład

```python
def zbuduj(miejsce, baza):
    import przyroda
    if miejsce != 'centrum': return
    k = przyroda.Krajobraz(-15000, 26000, ziarno=21, nazwa='moja')       # zakres x mapy, z zapasem 1–2 km poza doliną
    k.o['poziom'] = 18.0                                                 # poziom dna doliny nad płytą miasta
    k.dolina(-13500, 25000, g0=2750)                                     # pas zieleni od g0 do ściany
    k.klin(-3900, szer_przy_dolinie=1900, szer_przy_kanale=900)          # zieleń w poprzek pasa, do kanału
    k.gory(-13000, 20500, szczyt=3000, stopa=5350)                       # pasmo pod ścianą, stopa = g podnóża
    k.kociol(1500, promien=1000, prog=720)                               # skalny amfiteatr z wodospadem
    k.jezioro(1800, 3900, dl=5200, szer=1500, poziom=15, kat=2)
    k.rzeka([(23800, 5600), (9000, 4200), (0, 3900)], szer=(70, 170), poziom=(40, 15))   # punkty z biegiem wody
    k.park(-3900, 2150, dl=820, szer=1050)
    k.bulwar(-400, 3900, jezioro=0)                                      # miejski brzeg jeziora nr 0
    k.tarasy(5600, 8800, h0=60, h1=330)                                  # zabudowa na dolnych stokach
    k.postaw(baza)                                                       # raz na miejsce; sam usuwa miasto spod zieleni
    przyroda.zagesc(lambda s, t: k.pas_brzegu(s, t, 60, 2600) & (t > 700))
```

- `k.kociol(x, promien, prog)` szuka potoku do 3 km od podanego x, a gdy żaden nie daje zamówionego progu, do 4,5 km. Log podaje, gdzie kocioł stanął, wysokość progu i wodospadu. Próg bywa wyższy od zamówionego. „UWAGA” znaczy, że wyszedł dużo niższy albo że potoku nie ma wcale. Kamerę ustawiaj po odczytaniu logu.
- Potoki spływają z grani same. Potok, który ma do rzeki albo jeziora ponad 3,5 km, znika. Bez wody w układzie zostaje tylko potok z kotła, który ginie w żwirze pod ścianą.
- `k.polana(x, g, dl, szer)` — łąka w lesie. `k.o['lesistosc']` — ile lasu w dolinie (więcej = gęściej).
- `k.wysokosc(x, g)` i `k.lustro(x, g)` — wysokość gruntu i wody, gdy stawiasz coś własnego; punkt sceny daje `przyroda.na_scene(x, g, h)` (liczby i tablice można mieszać).
- `postaw(baza, las=True, ogrody=.35, usun=True)` — `ogrody` to udział dachów z zielenią do 1100 m od oka.
- `usun_zabudowe(maska)` — bez krajobrazu, dla własnej maski `(s, t)`. Budynek znika w całości, gdy maska zahacza o jego rzut; ulica — całymi odcinkami, razem ze światłami.
- `zagesc(maska, gestosc, wysokosc, udzial_wiez, wymiana)` — nowe wieże na działkach domów, reszta domów rośnie. `przyroda.bilans()` po `baza.zastosuj()` podaje powierzchnię usuniętą i dodaną; to samo wypisuje log „miasto ustąpiło”.

## Kadry

`widok=dolina`, `z_kanalu`, `park`, `bulwar`, `tarasy` w `render.py`. Są ustawione pod próbę, więc w innym krajobrazie dopisz własne.

Własny kadr to funkcja w `koncepcje/<nazwa>/koncepcja.py`, na poziomie modułu, obok `zbuduj`:

```python
def kadr_moj():
    import przyroda
    return przyroda.kadr((-6000, 3000, 420), (4000, 6500, 500), 50, miejsce='centrum')   # oko (x, g, h), cel, kąt widzenia
```

Potem `render.py -- koncepcja=<nazwa> widok=moj`. Miejsce kadru musi być tym, w którym `zbuduj` stawia krajobraz. Nie używaj nazw gotowych kadrów, bo wygrywa gotowy, a `postaw` zgłosi błąd. Nieznana nazwa wypisuje listę widoków razem z kadrami koncepcji.

`start`, `wylot` i pozostałe niskie widoki z kanału przyrody nie pokazują, bo zasłania ją ściana kanału. Oceniaj ją w `korona`, `dolina`, `z_kanalu` i we własnym kadrze.

## Z jakiej odległości patrzeć

- Drzewa: od 150 m. Bliżej widać płaskie, kanciaste liście.
- Szczyty: z doliny, kanału albo korony. Z kilkuset metrów wierzchołki są ścięte na płasko i ząbkowane.
- Zabudowa z `tarasy`: tylko z daleka. Domy stoją na stoku bez dróg i schodów, a pojedyncze są częściowo wkopane w zbocze.
- Przekrój na krawędzi miasta: od ok. 1 km. Bliżej widać, że warstwy skał przeskakują na łączeniach pionowych pasów.

## Zasady układania

- Grań prowadź na g ok. 8300–9300. Dalej wchodzi w cień dachu miasta.
- Zostaw rzece 700–900 m od stopy gór i 600 m od miasta. Bliżej brzeg robi się stromy.
- Klin zieleni prowadź między wielkimi budynkami przy kanale. Budynek zahaczony przez klin albo park znika w całości, a ulica całym odcinkiem, więc obok zieleni zostają puste pola płyty i ucięte ulice. Takie miejsce przykryj parkiem, przesuń klin albo nie pokazuj go z bliska.
- Zagęszczony pas wież zasłania dolinę z kanału. Zostaw w nim przerwy: `przyroda.zagesc(lambda s, t: k.pas_brzegu(s, t, 60, 2600) & (t > 700) & ((s % 2600) > 900))` albo poszerz kliny (`szer_przy_kanale` od 1500).
- Pasaż techniczny na ścianie wchodzi w góry przez portale; galerie na odcinkach częściowo zasypanych stawia `postaw`.
- Domy z `tarasy` stoją na cokołach tylko tam, gdzie grunt pod nimi różni się o mniej niż 5 m. Gdy jest ich za mało, zmniejsz `h1` albo przesuń zakres na łagodniejszy stok.
- Szczegółowość zależy od kadru: siatka gruntu ma 2 m przy oku i 32 m w dali, pojedyncze drzewa stoją do 1,5 km, dalej kępy. Sceny zapisanej z jednego kadru nie oglądaj z innego miejsca.
- Zamglenie jest w materiałach przyrody (gęstość spada z wysokością). Miasto i planeta go nie mają.

## Czas i pamięć

- Zmierzone na zajętym komputerze. Pierwsze policzenie mapy: 22–62 s. Potem mapa wraca z dysku (`.tmp/blender/tor21/przyroda/pamiec/`, ok. 85 MB na układ). Każda zmiana układu liczy ją od nowa; stare pliki można skasować.
- Budowa sceny: 30–60 s z mapą z dysku, do ok. 110 s za pierwszym razem. Render 1920 px: 6–57 s, do 4,2 GB karty. Cały obraz: 40–140 s, w tym czekanie na kartę.
- `PRZYRODA_BEZ_LASU=1` w środowisku pomija las przy próbach rzeźby.
- Zmieniasz wzory map w `przyroda.py` → podnieś `WERSJA`, inaczej wróci stara mapa.

## Haki

`baza.py` nie ma miejsca na filtr miasta, więc `przyroda` podmienia w swoim procesie `baza._zbierz` i `baza._wstaw_siatke`. Zmiana ich argumentów albo kolejności w `baza.zastosuj()` psuje usuwanie zabudowy. Stan miasta (maski, zagęszczenia) zeruje się przy każdym `baza.przygotuj`, więc kilka miejsc w jednym procesie nie miesza się ze sobą. Kadry z koncepcji znajduje `przyroda.__getattr__`, bo `render.py` szuka tylko w modułach wspólnych. Obiekty leżą w kolekcji „Przyroda”, której `kontrola.py` nie liczy do budżetów koncepcji ani nie sprawdza w skrajni.
