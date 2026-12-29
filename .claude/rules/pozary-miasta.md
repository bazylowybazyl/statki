---
paths:
  - "src/game/cityBuilder/pozary*.js"
  - "dema/budowa-miasta/ui/pozary*"
  - "tests/cityBuilderPozary.test.mjs"
---

# Pożary w budowie miasta

> Reguła obszaru. Zasady przekrojowe i indeks: `AGENTS.md`. Gospodarka: `gospodarka-miasta`, wozy i ruch: `agenci-miasta`.
> Zlecenie użytkownika 2026-12-28: „pozary i ogien. / potrzebe zeby dzialal straz pozarna”.

## Wspólny zapis pożaru

Jedyne źródło to `G.pozary.lista` (`pozaryMiasta.js`). Obraz, wozy i gospodarka ją czytają, zmienia ją tylko `pozaryMiasta.js`. Wpis:

| Pole | Co to |
|---|---|
| `nr` | numer pożaru, rośnie, nigdy się nie powtarza |
| `id`, `x`, `y`, `r` | budynek: id z miasta, środek [m], pół krótszego boku [m] |
| `faza` | `iskra` → `maly` → `caly` → `dogaszanie` → `slad` → (tylko ruina) `odbudowa` |
| `sila` | 0–1, ile ognia widać teraz; po dogaszeniu 0 |
| `spalone` | 0–1, ile budynku już spłonęło; tylko rośnie, w odbudowie maleje |
| `ruina` | true: został osmalony szkielet |
| `od`, `t` | początek pożaru i początek fazy [s czasu gry, `G.czas`] |
| `wozy` | ile wozów teraz gasi |
| `postep` | 0–1 odbudowy przez drukarki |

- `slad` bez ruiny: osmalony budynek w naprawie, dymi coraz słabiej. `slad` z ruiną: szkielet czeka na sprzątanie i pieniądze.
- Wpis znika, gdy budynek znów działa albo gracz go zburzył.

## Kto za co odpowiada

- `pozaryLiczby.js`: wszystkie liczby. `pozaryMiasta.js`: przebieg i jedyne miejsce, które zmienia listę. `pozaryPanel.js`: dane i zdania dla gracza,
  widok w `dema/budowa-miasta/ui/pozary.js` (wygląd wspólny z `imprezy.css`).
- GOSPODARKA czyta dwa znaczniki na rekordzie budynku, ustawiane co krok z listy: `zamkniety` (pali się albo jest w naprawie: nie działa, ludzie zostają)
  i `spalony` (ruina, zachowuje się jak `plac`: ludzie czekają i wracają). O to, czy budynek działa, pytaj tylko przez `dziala(b)`.
- WOZY daje ruch uliczny (`agenciSluzby.js`): bierze `wezwania(G)` i melduje `wozWyjechal`, `wozNaMiejscu`, `wozOdjechal`; postój kończy `mozeWracac`. Bez ruchu
  (`G.agenciCzynni` puste) wóz liczy się z czasu przejazdu po pustej drodze.
- Pożary w grze są włączone (`SA_POZARY` w `gospodarkaBudowy.js`). Gracz wyłącza je w panelu. Próba albo test, który ma mierzyć coś innego, ustawia `G.pozaryCzynne = false`.

## Zasady

- Ogień słabnie tylko od wozu, który STOI na miejscu. Dlatego o wyniku decyduje dojazd, a nie sama budowla w mieście. Nie dodawaj gaszenia „z zasięgu”.
- UCZCIWOŚĆ: ostrzeżenie przychodzi przy tylu mieszkańcach, przy ilu dom zaczyna pytać o straż (`usluga.od.straz`), a pierwszy pożar może wybuchnąć dopiero
  dobę później. Ognisk naraz jest najwyżej kilka, a z jednego spłoną najwyżej `przeskok.razem` budynki.
- ŹRÓDŁA prądu i wody mają własną instalację gaśniczą: stoją krócej niż 45 s (po 60 s zakłady zwalniają ludzi, po 90 s miasto pustoszeje) i nigdy nie są ruiną. Inaczej jeden pożar
  elektrowni zatrzymałby całe miasto. Straż oszczędza tu tylko koszt naprawy.
- Użytkownik zlecił pożary i działającą straż (cytat na górze). Reszta to propozycja sesji prowadzącej z 2026-12-28: nikt nie ginie, ostrzeżenie
  dobę wcześniej, wyłącznik „Pożary: tak / nie” dla gracza. Opisano mu ją, uwag nie zgłosił, ale wprost jej nie potwierdził. Zostaje domyślna do jego
  testu, a wszystkie trzy zasady stoją na początku `POZARY`.
- Ruina bazy robotów zabiera miejsca, więc jej roboty idą na złom. Gracz dostaje o tym zdanie.
- Stadion nie zapala się w trakcie imprezy: imprezę przerywa tylko brak prądu albo wody (decyzja użytkownika 2026-12-27).
- Odbudowa rusza, gdy gracz ma na nią pieniądze. Naprawa ocalałego budynku schodzi z konta od razu.
- Wyłącznik gracza gasi ogień w kilkanaście sekund, ale ruiny i tak się odbudowują.
- Los idzie z `los01` (numer budynku i sekunda), nigdy z `Math.random`. Budynek losuje co 10 s, więc krok w mieście 1100 budynków to ok. 0,03 ms.
- Nowa budowla: wpisz jej wagę w `POZARY.waga`. Bez wpisu nigdy się nie zapali.

## Strojenie

Tabela trzech miast z prawdziwym ruchem ulic (`node .tmp/system-rozrywki/pozar-agenci.mjs <miasto> <ludzi> <brak|jedna|pelna> 6`, średnia z 6 dób):

| Miasto | Straż | Ognisk na dobę | Stracone na dobę | Koszt na dobę |
|---|---|---|---|---|
| 5 tys. | brak / jedna / pełny zasięg | 2,0 / 2,5 / 3,0 | 5,5 / 0 / 0 | 110 / 2 / 2 tys. kr |
| 12 tys. | brak / jedna / pełny zasięg | 4,0 / 4,2 / 4,0 | 7,7 / 0,3 / 0 | 197 / 46 / 6 tys. kr |
| 20 tys. | brak / jedna / pełny zasięg | 4,2 / 3,3 / 3,3 | 8,2 / 0,3 / 0 | 210 / 31 / 5 tys. kr |

Taka ma być trudność: jedna straż ratuje prawie wszystko, ale w dużym mieście płaci się kilka razy więcej za naprawy (woda po 2–6 minutach, remiza stoi na skraju),
a pełny zasięg gasi ogień w zarodku (woda po 0,5–3 minutach). Pilnuje jej wóz, który wracając bierze następne wezwanie prosto z drogi: bez tego jedna straż
traciła w mieście 12 tys. 5,3 budynku na dobę. Próba bez ruchu ulicznego (`pozar-tabela.sh`) jest surowsza, bo tam wóz jedzie zawsze z remizy.

Miasto rosnące ze strażą (`pozar-wzrost.mjs`) ma po pięciu dobach tylu samo mieszkańców i takie samo zadowolenie z pożarami i bez nich. Sprawdzaj to po każdej
zmianie liczb. Wóz zdąża zwykle, gdy dojedzie w ok. 5 minut od wybuchu.
