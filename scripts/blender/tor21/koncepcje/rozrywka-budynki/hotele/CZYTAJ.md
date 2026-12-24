# Hotele i wille miasta rozrywki

Styl i umowa modułu: `docs/nowa-gra/STYL-miasto-rozrywki.md`. Studio: `../wspolne_studio.py`. Obrazy: `.tmp/blender/tor21/rozrywka-budynki/<budynek>/`.

| Plik | Budynek | Rodzaj | Teren | Parametry `zbuduj` |
|---|---|---|---|---|
| `hotel_perla.py` | Hotel „Perła” (wzorzec głównego architekta) | jedyny | taras, dol | `wysokosc`, `korzen`, `ekran` |
| `hotel_zagiel.py` | Hotel „Grot i Fok”, ikona nad laguną: nocą świecą krawędzie żagli, półki i co trzecia warstwa pokoi; z tyłu szczeliny okien i atrium; bom pod fokiem | jedyny | woda (wysepka z plażą), taras (sam cokół) | `wysokosc` |
| `hotel_kaskada.py` | Hotel „Kaskada”: wodospad ze strug (`H.kurtyna`), wnęki-ogrody w muszlach (`NISZE`), okap muszli 96 m | jedyny | stok (tarasy cofają się o 14 m na warstwę; z tyłu przypory, ogrody i most od miasta — `tyl_na_stoku` zakłada stok 25° od 40 m za licem), taras i brzeg (o 7 m) | `wysokosc`, `cofniecie` |
| `fala.py` | Apartamentowiec „Fala”: dwie płetwy pokazują skręt, korona z turkusową poświatą; odmiany różnią się skrętem i poziomem ogrodów | powtarzalny, 4 odmiany | taras | `odmiana` 0–3, `wysokosc` |
| `willa_lisc.py` | Willa „Liść”: jeden liść / dwa rozchylone / liść zwinięty, mosiężny nerw z żyłkami, własny ogród | powtarzalny, 3 odmiany × lustro | brzeg (pomost i jacht), taras | `odmiana` 0–2, `lustro`, `pomost`, `ogrod` |
| `krople.py` | Domki na wodzie „Krople”: dach ze strzechy z jasnym czubkiem, poświata w wodzie, latarnie | powtarzalny moduł, 2 łuki | woda | `odmiana` 0–1, `do_brzegu` (długość pomostu do lądu) |

- `hotele_wspolne.py`: oszczędna warstwa (okap o zmiennym wysięgu, posadzka w profilu), ścianki tarasów po 4 trójkąty, wanna, życie tarasu, `kurtyna` (wodospad ze strug z pianą), `pas_na_platku` (atrium na płatku), barwy strzechy i piany.
- `hotele_zestaw.py`: scena do obrazów, nie budynek. `p.co=grupa` stawia cały zespół nad laguną (kadr z 6 km), `p.co=arkusze` wszystkie odmiany powtarzalnych; polecenia są na początku pliku. `arkusz_odmian.py` składa arkusz odmian (zwykły Python z Pillow).
- Każdy moduł ma `geometria(...)`, która tylko dopisuje do bufora (do stawiania wielu sztuk w `N.obrot_z`), i `zbuduj(...)`, która zamyka części.
- Lico to +Y. Wille i domki obraca się licem do wody (`postaw` w `hotele_zestaw.py` pokazuje, jak przenieść także lampy).

```sh
B="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"; S=scripts/blender/tor21/koncepcje/rozrywka-budynki/wspolne_studio.py
"$B" -b --factory-startup --python-exit-code 1 --python $S -- budynek=hotel_zagiel kadr=1km,tyl pora=dzien,noc
"$B" -b --factory-startup --python-exit-code 1 --python $S -- budynek=hotel_kaskada teren=taras kadr=1km pora=dzien
"$B" -b --factory-startup --python-exit-code 1 --python $S -- budynek=fala p.odmiana=3 pomiar=1
```

Kadry zbliżeń „Grota i Foka”: `"moj=blisko:-780,1560,430:-30,0,480:50;wyspa:-430,640,160:-70,110,95:50"`.
