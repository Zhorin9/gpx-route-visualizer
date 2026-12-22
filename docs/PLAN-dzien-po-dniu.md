# Plan: podsumowanie wyjazdu „Dzień po dniu”

Sugestia: Opus · medium (jeden nowy styl istniejącego slajdu, układ tekstu i 8 zestawów kolorów).

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Nowa gałąź `feature/dzien-po-dniu` z aktualnego `main`. Bez commitu ani PR, dopóki właściciel nie poprosi.

Wzorzec slajdu: `docs/podglad/dzien-po-dniu.png`. Wzorzec panelu: `docs/podglad/dni-panel.png` (źródło
`dni-panel.html`, na prawdziwych stylach aplikacji). Źródło slajdu: `docs/podglad/dzien-po-dniu.html` (przez serwer dev). Dane i krajobrazy
w makiecie są wymyślone, w aplikacji są tam zdjęcia użytkownika. Punktem wyjścia był plakat zawodów pokazany przez
właściciela: bierzemy układ listy, bez jego logo, nazw i kolorów jeden do jednego.

---

## 1. Cel

Jeden slajd, który zamyka karuzelę: cały wyjazd jako lista pasków, po jednym na dzień. Czyta się od lewej: data, nazwa dnia,
liczby, zdjęcie. Kto nie przewinął reszty, i tak wie, co się działo.

## 2. Miejsce w aplikacji

Slajd `summary` ma `SummaryStyle = 'figures' | 'receipt' | 'hero'`. Dochodzi czwarty: **`'days'`, „Dzień po dniu”**, obok
„Liczby”, „Paragon” i „Wielka liczba” w `ThisSlideSection.tsx`. Nie powstaje nowy rodzaj slajdu.

Rysowanie w nowym `src/utils/daysPoster.ts`, wołane z `drawSummary` w `drawSlide.ts`, tak jak `drawHero`. Podgląd,
miniatura i eksport korzystają wtedy z jednego kodu.

## 3. Układ

1. **Tytuł** na całą szerokość, zawsze dopasowany do 1 wiersza. Za nim te same litery samym konturem, powtórzone w górę
   tyle razy, ile jest miejsca (0–4). Długi tytuł jest niższy, więc dostaje więcej ech i nie zostaje pustka.
2. **Skośny pas** przez cały kadr: rok i suma („5 dni · 87 km · ↑ 3 340 m”). To jedyny ukośny blok.
3. **Wiersze:** blok daty · nazwa i liczby · zdjęcie ścięte po skosie.
4. **Profil dnia w tle wiersza**, w cichym kolorze. Wszystkie dni w jednej skali, więc widać, który bolał najbardziej.
   To nasz znak rozpoznawczy: wynika z trasy i nie ma go w gotowych szablonach.

Najmniejszy tekst: 26 px przy kadrze 1080. Gdy liczby i miejsca nie mieszczą się obok zdjęcia, znikają miejsca. Liczby
nigdy nie są ucinane. Za długa nazwa dnia najpierw się zmniejsza (do 36 px), potem dostaje wielokropek.

| Dni | Zachowanie |
|---|---|
| 1 | Wierszami są miejsca na trasie: godzina, nazwa, zdjęcie. Bez miejsc: podpowiedź, co dodać, zamiast pustego slajdu |
| 2–3 | Wyższe wiersze, większe zdjęcia |
| 4–7 | Układ z makiety |
| 8 i więcej | Pierwsze 7 na tym slajdzie, przycisk „Dodaj slajd z resztą dni” |

9:16: wiersze omijają strefy Instagrama. 1:1: bez ech, tytuł i pas niższe. 16:9: tytuł i pas po lewej, wiersze po prawej.

## 4. Treść: z GPX, ale wszystko do zmiany

Zasada dla każdego pola: **aplikacja wypełnia, użytkownik może nadpisać, a powrót jest jednym kliknięciem.** Przy polu
z wartością automatyczną stoi jej źródło („z GPX”, „ze zdjęć”, „z projektu”). Po zmianie w tym miejscu jest przycisk
z dawną wartością: „Przywróć: 9,4 km” (istniejąca klasa `field-reset`). Późniejsza zmiana GPX odświeża tylko pola nieruszone.

| Pole | Domyślnie | Ręcznie |
|---|---|---|
| Tytuł | tytuł projektu | dowolny tekst |
| Rok na pasku | z dat dni | dowolny tekst, np. „Lato 2026” |
| Suma na pasku | suma widocznych dni, po poprawkach | wynika z dni |
| Data dnia | GPX, bez niego daty zdjęć | wybór daty |
| Nazwa dnia | nazwa pliku lub części trasy | dowolny tekst |
| Skąd, dokąd | miejsca użytkownika najbliżej początku i końca dnia, inaczej puste | dowolny tekst |
| Dystans, w górę | z GPX | liczba; puste pole ukrywa ją na slajdzie |
| Zdjęcie | pierwsze z tego dnia (czas EXIF), inaczej kształt trasy | dowolne z puli albo kształt trasy; kadr przesuwany na slajdzie |

**Daty**
- „Pierwszy dzień” przesuwa cały wyjazd o tę samą liczbę dni. Data wpisana przy konkretnym dniu zostaje.
- Przesunięcie dat nie zmienia dopasowania zdjęć: liczy się prawdziwa data z GPX.
- Zapis daty: `12 CZE`, `PT 12` albo `DZIEŃ 1`. Bez żadnej daty zostaje tylko `DZIEŃ 1`.
- Kolejność wierszy wynika z dat. Dni bez dat są w kolejności dodania.
- Dwa dni z tą samą datą są dozwolone (rano rower, po południu pieszo).

**Dni bez trasy.** „Dodaj dzień bez trasy” tworzy dzień odpoczynku albo dojazdu, z następną wolną datą. Taki dzień nie ma
liczb ani profilu, dopóki użytkownik ich nie wpisze.

**Projekt bez GPX.** Slajd działa w całości ręcznie. Dziś `addSeriesSlide('summary')` bez trasy zaczyna od wielkiej liczby,
a `drawSummary` rysuje komunikat o braku trasy: dla stylu `days` ten komunikat nie obowiązuje.

**Skąd dni:** `selectRouteDays` (osobne pliki), a przy jednym pliku `trackDays` (podział po dacie).

Zapis: jedno opcjonalne pole slajdu `days`, w którym są tylko poprawki użytkownika:

```ts
interface DaysPoster {
  title?: string
  band?: string
  dateFormat?: 'date' | 'weekday' | 'number'
  firstDate?: string           // RRRR-MM-DD
  hide?: ('profile' | 'places' | 'gain')[]
  edits?: Record<string, DayEdit>   // klucz dnia, nie numer wiersza
  extra?: ExtraDay[]                // dni bez trasy
}
```

Klucz dnia to id części trasy, a przy jednym pliku prawdziwa data z GPX. Dzięki temu dodanie pliku nie przenosi nazwy na
inny dzień. Daty zapisuj jako sam dzień, bez godziny i strefy, inaczej przeskoczą o dobę.

## 5. Kolorystyki

Każda to siedem ról: tło, tekst na tle, echo, papier wiersza, tusz, blok daty, akcent. Profil liczony jest z papieru i tuszu.

| Zestaw | Tło | Papier | Blok daty | Akcent |
|---|---|---|---|---|
| Cegła | `#9a3a2d` | `#f7f2ea` | `#511827` | `#8d1f33` |
| Las | `#24513d` | `#f1eedb` | `#10291f` | `#2c6a4b` |
| Morze | `#1f6f9c` | `#f3f8f9` | `#0d3350` | `#d2452f` |
| Słońce | `#f4b81d` | `#fffaf0` | `#1c1814` | `#c43a16` |
| Noc | `#11131d` | `#232739` | `#ff7a3a` | `#ff9258` |
| Malina | `#f0a9b8` | `#fff6f4` | `#5a1741` | `#b3224f` |
| **Ze stylu** | z szablonu projektu | | | |
| **Ze zdjęć** | z `photoPalette` i `photoTheme` | | | |

Pozostałe kolory są w makiecie.

### Powiązanie ze stylem projektu

Trzy niezależne warstwy: **układ** (kompozycja i materiał), **kolory**, **czcionki**. Układ wybiera slajd. Kolory i czcionki
domyślnie daje styl projektu, więc zmiana stylu w zakładce „Styl” zmienia też ten slajd.

- **Własne kolory to istniejący wyjątek slajdu** (`Slide.ownLook`, „Ten slajd ma własny styl”). Zestawy Cegła, Las i inne
  zapisują się właśnie tam. Nie powstaje drugi, równoległy mechanizm. „Ze stylu” usuwa wyjątek.
- `SlideLook` ma papier, tusz, akcent i czcionkę. Dochodzi opcjonalne `preset`, żeby gotowy zestaw miał dobrane ręcznie
  pozostałe role. Ręczna zmiana koloru kasuje `preset`.
- **„Wersja oryginalna”:** jednym kliknięciem kolory i czcionki, z którymi układ był projektowany.
- **„Użyj tych kolorów w całym projekcie”:** w drugą stronę, ze slajdu do stylu. Osobne kliknięcie, da się cofnąć.

**Role z koloru stylu** (funkcja `rolesOf(look, gradient)`, wzór w `docs/podglad/podsumowania-style.html`): tło = gradient stylu;
papier wiersza = tło rozjaśnione o 60% albo, na ciemnym tle, z domieszką 13% tuszu; blok daty = kolor trasy; profil = papier
z 16% bloku daty. Każdy tekst przechodzi przez poprawkę, która przesuwa kolor tylko tyle, ile trzeba do 4,5:1.

Sprawdzone na 28 wbudowanych stylach: 22 są czytelne od razu. Poprawki wymaga 6: `pocztowka`, `zachod`, `naklejka`, `retro70`,
`dokument`, `gravel`. Powód: tekst liczony był do środka gradientu, a stoi przy jego końcu, albo leży na profilu.
Licz kontrast do koloru **w miejscu tekstu**, a pod liczbami do koloru profilu.

**Czcionki ze stylu** potrzebują zabezpieczeń:
- Pismo odręczne w małym tekście jest nieczytelne (`retro70` z Caveat). Poniżej 36 px użyj czcionki liczb.
- Szeryfowe cyfry o różnej wysokości (Cormorant Garamond) wyglądają w dacie na małe. Data używa wtedy czcionki liczb.
- Rozmiar wyrównuj do wysokości liter, a nie do samej liczby pikseli.

**Ile styl może zmienić w układzie:** w paskach, słupkach, grzbietach i szlaku wszystko. W okładce czcionki i akcent, bo tłem
jest zdjęcie. W pieczątkach kolor okładki, papieru i tuszu, a litery pieczątek zostają. W tablicy odcień tła i akcent (rozdział 5a).

## 5a. Tablica i Pieczątki

Dwa kolejne układy tych samych danych. Wzorce: `docs/podglad/podsumowania.png` (oryginalne kolory) i
`docs/podglad/tablica-pieczatki-style.png` (pięć stylów projektu). Do `DaysPoster` dochodzi `layout?: 'bars' | 'board' | 'stamps'`,
brak = `'bars'`, oraz w `DayEdit` pola `short?`, `stamp?` i `stampText?`. Zmiana układu niczego nie kasuje.

### Tablica (`board`)

- Płytki z czcionką Barlow Condensed, zawsze ta sama. Kolumny: dzień, kierunek, km, m w górę. Na dole suma.
- **Kierunek to krótka nazwa, do 8 znaków.** Domyślnie miejsce końcowe dnia, bez niego pierwsze słowo nazwy dnia dłuższe niż
  3 litery. Dłuższa: najpierw węższe płytki (do 12 znaków), potem ucięcie. Pełna nazwa dnia stoi pod spodem.
- Tytuł: do 10 znaków jeden rząd, dłuższy dzielony na wyrazach na dwa rzędy, dalej mniejsze płytki.
- Nie ma zdjęć ani profilu. W panelu przy tym układzie pola zdjęcia i kadru znikają.
- **Zawsze ciemna.** Tło to najciemniejszy kolor stylu, dodatkowo przyciemniony. Akcent to kolor trasy, a gdy ma do płytki
  mniej niż 3:1 albo zlewa się z resztą liter, żółty `#ffcf33`.
- Dni: 1–7. Przy 6 i 7 znika podpis pod płytkami, jeśli wiersz ma mniej niż 130 px.

### Pieczątki (`stamps`)

- Siatka 2 × 3: pieczątka na dzień, odręczne liczby w rogu, ostatnie pole to „Razem” z jednym własnym zdaniem (puste = brak).
- **Kształt dobiera się sam, a użytkownik może go zmienić:** trójkąt = dzień z najwyższym punktem wyjazdu, owal = nazwa z wodą
  (jezioro, zalew, morze, rzeka) albo miejsce z taką ikoną, prostokąt = dzień najkrótszy lub bez trasy, reszta na zmianę koło
  i sześciokąt. Dwa takie same kształty nie stoją obok siebie, chyba że użytkownik tak wybrał.
- **Tekst pieczątki** to krótka nazwa, do 18 znaków. Koło pisze po łuku, pozostałe w 1–2 rzędach. Każdy kształt ma pole, w które
  tekst się dopasowuje; poniżej 24 px kształt zmienia się na prostokąt.
- Wysokość szczytu w trójkącie tylko wtedy, gdy trasa ma wysokości. To najwyższy punkt trasy z dnia, nie wysokość z mapy.
- Obrót do 9° i ubytki tuszu liczone z ziarna dnia: ta sama pieczątka w podglądzie, miniaturze i eksporcie.
- Ubytki przez maskę na osobnym płótnie (`destination-out`), liczoną raz i zapamiętaną. Filtry SVG z makiety nie przechodzą do Konvy.
  Nazwa i data muszą zostać czytelne: ubytki w literach o połowę słabsze niż w ramce.
- **Strony zawsze jasne**, bo tusz na ciemnym papierze nie wygląda jak tusz. Ciemny styl barwi okładkę. Pięć tuszów wynika
  z koloru trasy (obrót barwy o 0, −32, ciemny, 150, 38 stopni), każdy z kontrastem co najmniej 5:1 do strony.
- Dni: 2–5 na sześciu polach, 6–7 na siatce 2 × 4. Puste pola zostają puste, jak w prawdziwej książeczce.
- Pieczątki są wymyślone. Nie używamy znaków PTTK, parków ani schronisk.

## 6. Zakładka „Dni”

**Kiedy jest widoczna:** tylko gdy wybrany jest slajd podsumowania w stylu „Dzień po dniu”. Na dalszych slajdach serii zakładka
„Trasa” i tak znika (`hidesRouteTab`), więc „Dni” zajmują jej miejsce: jest nadal pięć zakładek.

- Wejście na ten slajd otwiera „Dni”. Wyjście przywraca zakładkę otwartą wcześniej, a gdy jej nie ma, pierwszą dostępną.
- Jeżeli użytkownik sam przełączył się na tym slajdzie na inną zakładkę, powrót na slajd tego nie nadpisuje.
- Zaznaczony element trasy przywraca „Trasę”: wtedy zakładek jest sześć. Sprawdź, czy podpisy się mieszczą.
- Wybór rodzaju podsumowania (liczby, paragon, wielka liczba, dni) zostaje w „Zdjęciach”, w „Ten slajd”. Pod nim, przy
  stylu „Dzień po dniu”, jest przycisk „Ustaw dni” zamiast powtórzonych pól.
- Telefon (`PhonePanel`): ta sama zakładka, bez osobnego projektu.

**Podstrona „Lista”:** nagłówek z liczbą dni i sumą, wiersze (data w kolorach zestawu, nazwa, liczby, zdjęcie, oko),
„Dodaj dzień”, sekcja „Daty”. Bez GPX także „Ułóż dni z dat zdjęć”: po jednym dniu na każdą datę ze zdjęć.

**Jeden dzień:** klik w wiersz otwiera go na całą zakładkę, jak napis w „Tekstach” (`FocusBar`). U góry prawdziwy wiersz ze slajdu,
który zmienia się w trakcie pisania. Strzałki „Dzień 3 z 5” pozwalają opisać dni po kolei bez wracania do listy.
Dzień z trasą można ukryć, dodany ręcznie także usunąć.

**Podstrona „Wygląd”:** układ (gdy będzie więcej niż jeden), kolory (8 miniatur, pierwsza „Ze stylu”), czcionki („Ze stylu” albo
„Z układu”), tytuł, tekst na pasku, co pokazywać w wierszu.

**Na slajdzie:** klik w wiersz otwiera ten dzień w zakładce, klik w tytuł lub pasek otwiera jego pole w „Wyglądzie”.
Przeciągnięcie zdjęcia w wierszu zmienia kadr.

**Stany do zaprojektowania:** brak dni (jedno zdanie i dwa przyciski: „Dodaj dzień”, „Ułóż dni z dat zdjęć”), dzień bez nazwy,
niepoprawna liczba, ponad 7 dni (które trafiają na drugi slajd), ukryty dzień (wyszarzony, z przekreślonym okiem).

Wszystkie zmiany wchodzą do cofania; pisanie w jednym polu to jeden krok. Teksty w `pl.ts` i `en.ts`.

## 7. Kroki

1. Dane: `dayRows(track, photos, waypoints, days)`, czysta funkcja łącząca GPX z poprawkami, i testy.
2. Rysowanie 4:5 z zestawem Cegła, porównanie z makietą.
3. Pozostałe formaty i liczby dni.
4. Kolorystyki, w tym „Ze stylu” i „Ze zdjęć”.
5. Zakładka „Dni”: lista, jeden dzień, wygląd; potem klikanie na slajdzie i slajd z resztą dni.
6. Tablica: płytki, krótkie nazwy, kolory. Pokaż właścicielowi.
7. Pieczątki: najpierw pięć kształtów z krótką i długą nazwą, potem tusz, potem siatka. Pokaż właścicielowi po kształtach.
8. Szablon opowieści „Wyjazd” kończy się tym slajdem, gdy trasa ma co najmniej 2 dni. Istniejące projekty bez zmian.

## 8. Testy

- Dane: dni z plików i z dat, brak dat, brak wysokości, brak zdjęć, poprawki po dodaniu i usunięciu pliku.
- Daty: przesunięcie pierwszego dnia, dzień z własną datą, przełom miesiąca i roku, zmiana czasu, przywracanie wartości.
- Zakładka: pojawia się i znika ze slajdem, poprzednia zakładka wraca, brak GPX, cofanie.
- Układ: 1, 3, 5, 7 i 12 dni; tytuł 3-literowy i 30-literowy; nic nie nachodzi na zdjęcie w żadnym formacie.
- Kontrast 4,5:1 dla sześciu gotowych zestawów i wszystkich 28 stylów, liczony w miejscu tekstu.
- Zmiana stylu projektu zmienia slajd „Ze stylu”, a nie rusza slajdu z wyjątkiem.
- Tablica i Pieczątki: nazwy 3, 8, 18 i 30 znaków, polskie litery, 1, 5 i 7 dni, przełączanie układów bez utraty wpisów.
- Ręcznie: 4:5 i 9:16, eksport 1× i 2× zgodny z podglądem, stary projekt otwiera się bez zmian.

## 9. Poza zakresem

Podsumowanie roku, kalendarz przyszłych wyjazdów, animacja wierszy, wykorzystanie tytułu z echem na innych slajdach
(to materiał na osobne „kompozycje posta”).
