# Pomysł: granice krajów na mapie i naklejce

Status: kroki 1–7 zaimplementowane (2026-12-16), kod w `src/features/borders/`, `map/model/styles.ts`, `map/canvas/BorderOverlay.tsx`, `map/borderMarks.ts`, `elevation-profile/canvas/overlays/borders.ts`, `map-sticker/`. Odstępstwa od pierwotnego planu:
- Poligony krajów z **Nominatim** (zapytania na żądanie, pamięć podręczna w przeglądarce) zamiast pliku `countries-10m.json` w repo. Decyzja właściciela.
- Dodany **kolor linii** (pole „Kolor linii”, domyślnie automatyczny tusz/papier; otoczka dobiera się do jasności koloru). Prośba właściciela, odwraca wcześniejsze „bez koloru linii”.
- Pole w sekcji Mapa: „Granice i parki”; szerokości linii: kraje 4 px, otoczka 9 px na karcie 1080 px.
- Nazwy, przejścia i parki rysowane na kanwie 2D nad mapą (podgląd: `BorderOverlay`, eksport: po `finishMap`), nie na Konvie. Przejścia nie są animowane w wideo.
- Naklejka: granice z kafli (te same warstwy co mapa w tle) zamiast `mesh` z topojson; na naklejce nie ma nazw krajów ani parków (decyzja właściciela, 2026-12-17): zostają linie, kolor, przejścia i przygaszanie. Stare `regionBorders` czytane jako „Kraje i regiony”, zapis nowych granic je wyłącza.
- Kształt „Kraj” naklejki bez zmian (sąsiad poniżej 5% nie wchodzi wyszarzony).
- Dostosowanie napisów (prośba właściciela, 2026-12-16):
  - nazwy krajów („Wygląd nazw”): które kraje (tylko odwiedzone / też sąsiedzi), wielkość, krój (domyślnie krój danych ze stylu karty), wersaliki lub zwykłe litery, kursywa, kolor (domyślnie jak linia), obwódka (auto/jasna/ciemna/brak);
  - parki („Wygląd parków”): obrys z pasem / linia / wypełnienie, kolor, nazwy wł./wył., a do nazw te same ustawienia co przy krajach (domyślnie krój nagłówka ze stylu, kursywa).
  - Każdą nazwę na mapie w tle można przeciągnąć (uchwyty HTML nad kartą, nie trafiają do pliku); dwuklik albo „Przywróć położenie nazw” cofa przesunięcie.
  - Zmiana nazw i ich położenia nie przebudowuje stylu mapy (`styleBorders` w kluczu stylu).

Wziął się z trasy przy granicy Gruzji i Azerbejdżanu: na stylu Satelita granicy nie widać wcale, a nazwy krajów trzeba było wpisać ręcznie jako teksty.

## Brief projektowy

**Dla kogo i po co.** Podróżnik albo sportowiec z trasą blisko granicy chce, żeby na poście było widać, gdzie kończy się jeden kraj, a zaczyna drugi. Tryb Operate: jeden przełącznik, kilka pól, zero nowej przestrzeni w interfejsie.

**Zasada nadrzędna.** Trasa i zdjęcia zostają najjaśniejsze. Granica to spokojna linia, przygaszenie to welon na tle, a nie na trasie.

### Decyzje (właściciel, 2026-12-16)

- **Dwa miejsca, jedna funkcja:** mapa w tle (`features/map`) i naklejka-mapa (`features/map-sticker`). Ta sama nazwa, kontrolki i wygląd. Ustawienia niezależne.
- **Domyślnie wyłączone.** Istniejące projekty wyglądają tak jak dziś.
- **Przygaszenie domyślnie wyłączone, włączane jednym kliknięciem „Tylko odwiedzone”** (zmiana względem pierwszej makiety, gdzie kraje bez trasy przygasały same: sama linia jest spokojniejsza, a przygaszenie to świadoma decyzja).
- **Kraj z trasą nigdy nie jest przygaszany przez „Tylko odwiedzone”.** Gdy trasa przekracza granicę, oba kraje są w pełnym kolorze. Ręcznie (chipem) można przygasić każdy.
- **Przygaszenie dotyczy tła, nigdy trasy.** Odcinek trasy w przygaszonym kraju zostaje w pełnym kolorze.
- **Kraj „odwiedzony”** = trasa spędza w nim w sumie co najmniej ok. 1 km. Krótsze wejścia (szum GPS na drodze granicznej, 200 m i powrót) się nie liczą.
- **Wspólne dla całej mapy, nie per slajd.** Panorama przez kilka slajdów ma jeden welon i jedną granicę.
- **Znacznik przejścia granicznego w zakresie**, domyślnie wyłączony.
- **Bez:** suwaka mocy przygaszenia, koloru linii do wyboru, osobnych kolorów krajów, trzeciego stanu „ukryj kraj”.

### Wygląd

| Element | Wygląd |
|---|---|
| Linia granicy | tusz `#241a26` (jak naklejki), pod nią jasna otoczka `#fbfbf8` ok. 75%; grubość skaluje się z kadrem jak trasa. Na ciemnych stylach (`tone: 'dark'`) odwrotnie: jasna linia, ciemna otoczka |
| Styl linii | Kreska (domyślny) / Kropki / Ciągła |
| Przygaszenie | welon w kolorze papieru (`#e9e4d6`), ok. 50%; na ciemnych stylach welon w kolorze tła stylu. Na naklejce kraj rysowany w odbarwionej i rozjaśnionej wersji koloru lądu jej stylu |
| Nazwy przy granicy | wersaliki z rozstrzałem, równolegle do granicy, po obu stronach, kolor jak linia z otoczką |
| Przejście graniczne | krótka kreska poprzeczna do trasy w miejscu przecięcia, z otoczką, w kolorze tuszu; wielkość od grubości trasy |

Makieta interaktywna była pokazana w rozmowie (mapa satelitarna + sekcja panelu).

### Gdzie w interfejsie

- **Trasa › Mapa, sekcja Mapa**: pole wyboru „Granice i parki” pod „Nazwy miejsc” / „Cieniowanie rzeźby”. Zawsze dostępne przy mapie w tle (parki mają sens też w jednym kraju).
- Po włączeniu, niżej, **sekcja Granice** (jak sekcja Podziałka), od ogółu do szczegółu:
  1. **Granice**: segmented Brak / Kraje / Kraje i regiony (domyślnie Kraje)
  2. **Linia**: segmented Kreska / Kropki / Ciągła (ukryta przy „Brak”)
  3. „Nazwy przy granicy”, „Przejścia graniczne” (ukryte przy „Brak”)
  4. „Parki narodowe”
  5. **Przygaś** (tylko gdy w kadrze są co najmniej 2 kraje): pierwszy chip „Tylko odwiedzone” (przełącznik, wyróżniony obramowaniem przerywanym, żeby nie wyglądał jak kraj), dalej chipy krajów w kadrze (`filter-chip`, `aria-pressed`). Kraj z trasą ma kropkę w kolorze trasy („na trasie”). Kliknięcie kraju przełącza go ręcznie. Podpowiedź kursywą: „Tylko odwiedzone przygasza kraje bez trasy. Kliknij kraj, aby zmienić.”
- Przy „Brak” i wyłączonych parkach sekcja pokazuje tylko te pola i podpowiedź, że nic nie jest rysowane; pole w sekcji Mapa zostaje włączone, dopóki użytkownik go nie wyłączy.
- **Naklejka**: linie, kolor linii, przejścia i przygaszanie; bez nazw krajów i parków. Zastępuje „Granice regionów”: „Kraje i regiony” w kształcie Region rysuje granice regionów (dane z Nominatim już są).

## Model danych

```ts
// features/borders/types.ts
export type BorderLine = 'dash' | 'dots' | 'solid'
export type BorderLevel = 'none' | 'countries' | 'regions'
export interface BorderSettings {
  shown: boolean
  level: BorderLevel
  line: BorderLine
  names: boolean
  crossings: boolean
  parks: boolean
  // „Tylko odwiedzone”: kraje bez trasy przygaszone.
  dimUnvisited: boolean
  // Wyjątki ustawione chipami, kody ISO krajów: true = przygaś, false = nie przygaszaj.
  dim: Record<string, boolean>
}
export const DEFAULT_BORDERS: BorderSettings = { shown: false, level: 'countries', line: 'dash', names: true, crossings: false, parks: false, dimUnvisited: false, dim: {} }
```

- `MapSettings.borders?: BorderSettings` i `MapStickerSettings.borders?: BorderSettings`, opcjonalne jak `scaleBar`, czytane przez `bordersOf(x) = { ...DEFAULT_BORDERS, ...x.borders }`. Bez podbijania `STORE_VERSION`.
- Stan chipa = `dimUnvisited && !odwiedzony`, chyba że `dim[kod]` to nadpisuje. Zapisujemy tylko wyjątki, więc zmiana trasy nie zostawia nieaktualnej listy. Kliknięcie „Tylko odwiedzone” czyści wyjątki (jeden przewidywalny stan po kliknięciu).
- Profil wysokości: `ProfileSettings.borders?: boolean` (domyślnie false), niezależne od mapy.
- Naklejka: `regionBorders` migrowane w odczycie na `borders.shown` (stare projekty z włączonymi granicami regionów nadal je mają).

## Dane

- **Linie na mapie w tle:** warstwa `boundary` z kafelków OpenFreeMap (`admin_level = 2`, `maritime = 0`), dodawana w `buildStyle` (`model/styles.ts`) jako dwie warstwy `line` (otoczka + linia) nad wszystkim poza etykietami. Dla stylu Satelita dokładamy źródło wektorowe OpenFreeMap (to samo, z którego korzystają style wektorowe). Wbudowaną warstwę `boundary` stylu chowamy, gdy nasze granice są włączone, żeby nie było dwóch linii.
- **Poligony krajów** (welon, chipy, reguła „odwiedzony”, przejścia, nazwy): Nominatim `reverse` z `polygon_geojson` (zoom 3, uproszczenie 0,002°), zapytania przez wspólną kolejkę `spaced()` z naklejki, do 14 na raz, pamięć podręczna w pamięci; nazwy w języku interfejsu. Bez nowego pliku w repo.
- `countries-50m.json` zostaje dla kształtu naklejki „Kraj” (wybór kształtu się nie zmienia).

## Wspólny moduł `features/borders/`

- `load.ts`: leniwe wczytanie `countries-10m.json` (wzór: `loadCountries` w `map-sticker/countries.ts`).
- `visits.ts`: `countriesOnRoute(topo, points) → { code, name, km }[]`; próg 1 km; liczy długość odcinków w każdym kraju (punkt w poligonie z bbox jak w `countryShape`).
- `inView.ts`: kraje przecinające bbox kadru (lista chipów, warunek „≥ 2 kraje”).
- `crossings.ts`: miejsca, gdzie kolejne punkty trasy zmieniają kraj, z pominięciem wejść poniżej progu; zwraca punkt i kierunek trasy.
- `labels.ts`: dla pary krajów odcinek wspólnej granicy w kadrze, punkt środkowy i kąt; nazwy po obu stronach w stałym odstępie.
- `dimmed.ts`: `dimmedCodes(settings, visits, inView)` = reguła + wyjątki.
- Nazwy krajów po polsku: z `name:pl` kafelków nie da się (poligony z Natural Earth) → `Intl.DisplayNames(locale, { type: 'region' })` z kodu ISO alfa-2. Uwaga: topojson z `world-atlas` ma tylko numeryczne kody ISO 3166 i angielską nazwę, więc potrzebna mała tabela numeryczny → alfa-2 albo plik z Natural Earth z polem `ISO_A2`.

## Rozszerzenia (zaakceptowane 2026-12-16)

### Granica na profilu wysokości

- **Wygląd:** w miejscu przejścia pionowa przerywana linia przez całą wysokość wykresu, w kolorze tekstów profilu (to treść karty, więc kolor i krój z szablonu, nie tusz mapy). Nad wykresem, w pasie etykiet, dwie małe nazwy w wersalikach z rozstrzałem: lewa wyrównana do linii z lewej, prawa z prawej (`GRUZJA ┆ AZERBEJDŻAN`).
- **Kilka przejść:** linia przy każdym; nazwy tylko tam, gdzie się mieszczą. Kolizje rozstrzyga istniejący `labelPlacer`, a przy wąskim odcinku zostaje sama linia. Nazwa kraju nie powtarza się obok siebie (tam i z powrotem = jedna nazwa w środku).
- **Obsługa:** pole „Granice krajów” w edytorze profilu, obok „Start i meta” / „Kilometry”. Pokazuje się tylko, gdy trasa w zakresie ma co najmniej jedno przejście. Niezależne od granic na mapie.
- **Kod:** nowa nakładka `canvas/overlays/borders.ts` (`band: 'above'`) w `PLACED_FIRST_TO_LAST` po `sectionNames`, a przed `peak`, żeby nazwy szczytu ustępowały granicom tylko wtedy, gdy się nie mieszczą. Odległości przejść z `crossings.ts` (ten sam próg 1 km).
- Z odcinkami trasy (podjazdy) nie koliduje: odcinki to pasma koloru, granica to linia.

### Parki narodowe i obszary chronione

- **Dane:** warstwa `park` z kafelków OpenFreeMap (`class`: `national_park`, `protected_area`, `nature_reserve`), nazwa z `name:pl`, potem `name`. Bez nowych plików.
- **Które:** tylko parki, przez które trasa przechodzi albo które dotyka (w buforze ok. 1 km). Pozostałe w kadrze nie są rysowane, żeby mapa nie zamieniła się w atlas.
- **Wygląd:** cienka ciągła linia obrysu w zieleni parku (`#3f7d3a` na jasnych stylach i satelicie, `#9fd18a` na ciemnych) z jasną otoczką jak granica, a od środka miękki pas tej samej zieleni ok. 20% (`line-offset` do środka). Obszar czyta się jako „w środku”, bez zalewania tła kolorem. Nazwa: kursywa (odróżnia przyrodę od państw w wersalikach), przy krawędzi parku najbliższej trasie, po wewnętrznej stronie.
- **Kod:** obrys jako warstwy `line` w `buildStyle` (filtr `class`), dla Satelity na dołożonym źródle wektorowym. Wybór parków na trasie i pozycja nazwy: `querySourceFeatures(source, { sourceLayer: 'park' })` po załadowaniu kafelków, potem punkt w poligonie dla próbek trasy. Nazwa rysowana na Konvie jak nazwy przy granicy.
- **Ryzyko do sprawdzenia w kroku:** poligony z kafelków są pocięte na granicach kafelków (obrys rysuje MapLibre poprawnie, ale nazwę liczymy z połączonych kawałków o tym samym `name`), a eksport (`maplibre.ts`) musi poczekać na te same kafelki przed rysowaniem nazw.

### Granice regionów na mapie w tle

- **Dane:** ta sama warstwa `boundary`, `admin_level = 4`.
- **Wygląd (hierarchia):** ten sam wzór linii co kraje, ale ok. połowa grubości, 60% krycia i cieńsza otoczka. Bez nazw przy granicy i bez przejść (zbyt dużo napisów); regiony nie biorą udziału w przygaszaniu.
- **Obsługa:** segment Granice „Kraje i regiony”. Jeden wybór zamiast osobnego pola.

### „Tylko odwiedzone”

- Jeden chip na początku rzędu Przygaś. Włączony przygasza wszystkie kraje w kadrze bez trasy (≥ 1 km), także przy trasie przez kilka krajów (Bałkany). Zmiana trasy lub zakresu przelicza wynik sama.
- Ręczne kliknięcia krajów działają na jego wierzchu; ponowne kliknięcie „Tylko odwiedzone” czyści wyjątki albo wyłącza przygaszanie.

## Kolejność wdrożenia

1. **Linie granic na mapie w tle.** `BorderSettings`, `bordersOf`, warstwy kraje + regiony w `buildStyle` (także Satelita), pole „Granice i parki” w sekcji Mapa, sekcja Granice z poziomem i stylem linii. Eksport PNG/wideo przechodzi sam, bo `maplibre.ts` renderuje ten sam styl. Sprawdzić na trasie Gruzja/Azerbejdżan, stylach Satelita, Liberty, Dark.
2. **Parki narodowe** (też bez nowych danych): obrys i pas wewnętrzny w `buildStyle`, wybór parków na trasie, nazwa na Konvie, czekanie na kafelki w eksporcie.
3. **Dane 1:10m + moduł `borders`** (po zgodzie na plik): `visits`, `inView`, `crossings`, `dimmed`; rząd Przygaś z „Tylko odwiedzone”. Welon jako warstwa `fill` (źródło GeoJSON z poligonów przygaszonych krajów) pod liniami. Trasa jest na Konvie, więc zostaje nad welonem bez dodatkowej pracy.
4. **Nazwy przy granicy i przejścia graniczne na mapie w tle.** Rysowane na Konvie nad mapą (pozycje z `labels.ts` / `crossings.ts` rzutowane jak trasa), nie jako symbole MapLibre: Satelita nie ma glifów, a styl ma być spójny z naklejką. Przejście rysowane razem z trasą, żeby animacja trasy w wideo odsłaniała je po kolei.
5. **Granica na profilu wysokości:** nakładka `borders.ts`, pole w edytorze profilu.
6. **Naklejka.** Granice wewnętrzne (`mesh` z topojson między krajami w kształcie; przycięte do kształtu w Obrysie i Oknie), wchłonięcie `regionBorders`, przygaszenie przez odbarwiony kolor lądu, nazwy i przejścia w tej samej logice co krok 4. Kształt „Kraj”: sąsiad poniżej progu 5% wchodzi wyszarzony zamiast wypadać.
7. **i18n i testy.** Klucze `map.borders.*`, `mapSticker.borders.*`, `profile.borders` w `pl.ts` i `en.ts`. Testy jednostkowe: próg 1 km (szum GPS na granicy nie liczy kraju), przejścia (trasa tam i z powrotem = 2 przejścia, wejście 200 m = 0), `dimmedCodes` z „Tylko odwiedzone” i wyjątkami, migracja `regionBorders`, nakładka profilu (nazwy nie dublują się przy tam i z powrotem), wybór parków na trasie.

## Poza zakresem / później

- Mapa w trybie Szkic: granice narysowane piórem szkicu. Osobny krok, gdy kafelkowa wersja się sprawdzi.
- Suwak mocy przygaszenia, kolor trasy zależny od kraju.
- Regiony na profilu wysokości.
- Odrzucone na razie z burzy pomysłów: stempel paszportowy przy przejściu, kilometry na kraj w statystykach i paragonie.

## Otwarte

- Działanie offline: bez Nominatim nie ma przygaszania, nazw ani przejść (linie z kafli zostają).
- Czy nazwy przy granicy mają się chować, gdy użytkownik ma już na karcie tekst z tą samą nazwą (jak „Azerbejdżan” na zrzucie). Propozycja: nie zgadywać, zostawić użytkownikowi.
