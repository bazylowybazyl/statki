# OTOCZENIE „AKWEDUKT” na podejściu do miasta B (przęsła 747–857): łuki, arkada, galeria. Bryły są w akwedukt_tor.py i
# akwedukt_bryly.py; tu odmiany, zamknięcie przy kotwicy i to, co świeci razem z przejazdem okrętu.
import akwedukt_tor as T
import akwedukt_prad as P


def odmiana(n): return 'rozeta' if n % 4 == 0 else 'przeslo'                 # przy km 1520 (803) stoi to samo, co w koncepcji przy km 1000: rozeta w następnym przęśle


ODMIANY = {'przeslo': T.przeslo, 'rozeta': T.przeslo_z_rozeta}


def dodatki(baza, przesla, okret): P.postaw(baza, przesla, okret, 'przeslo')


def zamkniecie(strona): return T.przyczolek() if strona == 'poczatek' else None
