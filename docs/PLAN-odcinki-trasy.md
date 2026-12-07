# Plan: odcinki i podjazdy na trasie

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `feature/podzialka-mapy`, `10a00e9`.

---

## 1. Cel

Użytkownik wyróżnia fragment trasy, np. podjazd na przełęcz, odcinek szutrowy albo dzień 2. Odcinek ma:

- **własny wygląd** na mapie nad zwykłą linią trasy: kolor, poświatę, grubszą linię albo barwy według stromizny;
- **etykietę** przy odcinku w jednym z trzech wariantów, np. „Passo Giau · 9,9 km · 922 m · 9,3%”;
- **wyróżnienie na profilu wysokości** na karcie: zakres podświetlony tą samą barwą.

Podpowiedzi: wykryte automatycznie podjazdy z kategorią i nazwą odczytaną z OSM. Jeden klik dodaje odcinek.

Tryb powierzchni: Operate. Wygląd należy do świata „arkusza mapy” (`DESIGN.md`, `.impeccable/surfaces/src-app-tsx.md`),
więc nie tworzymy nowego języka wizualnego. Wyrazistość niesie przekrój trasy i etykiety na karcie.

## 2. Co już istnieje

- **Wykrywanie podjazdów:** `detectClimbs()` w `src/features/elevation-profile/model/climbs.ts` zwraca
  `Climb { startIdx, endIdx, gainM, lengthKm, avgGrade }`. Używaj tego, nie pisz nowego.
- `Slide.climb` w slajdzie Profil rysuje najstromszy podjazd (`drawProfile` w `src/utils/drawSlide.ts`).
- Rysowanie nad trasą: `addRouteDecoration()` w `src/core/route/providers.ts`. Komponent dostaje `geometry`
  i rysuje w grupie trasy. To właściwe miejsce na odcinki.
- `provideRouteColoring()` jest **jednym** hookiem, który zajmuje już `data-color`. **Nie używaj go** do
  odcinków, bo nadpisałoby to kolorowanie danymi.
- Profil wysokości na karcie: `src/features/elevation-profile/canvas/` (`overlays/`, `chartPainters.ts`, `scene.ts`).
- **Pasek profilu pod arkuszem:** `ElevationStrip` w `src/components/SheetFrame.tsx`. Ma 44 px
  (`SHEET_STRIP_HEIGHT`, viewport płótna rezerwuje na niego miejsce), jest `aria-hidden`, nie przyjmuje kliknięć
  i nie trafia do eksportu. Na nim powstaje przekrój (§ 4).
- Etykiety z linią odniesienia: `src/components/place/leader/`, `LeaderLine.tsx`, `WaypointLabel.tsx`.
- Zakres trasy (przycięcie): `src/hooks/useRouteRange.ts`. Indeksy odcinków odnoszą się do pełnego śladu,
  a przy przyciętym zakresie odcinek poza nim jest ukryty lub przycięty.
- **Zapytania do OSM:** Photon i Nominatim w `src/features/travel/providers/geocoding.ts`,
  Nominatim reverse w `src/features/map-sticker/region/nominatim.ts` (limit 1 zapytanie/s). Photon posłużył też do nazw szczytów (§ 6).
- **Kolizja nazw:** `RouteSegment` istnieje już w `src/core/route/geometry.ts` (kreska rysowanej linii).
  Model odcinka nazywa się **`TrackSection`**.

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Model | `TrackSection = { id: number; startIdx: number; endIdx: number; name: string; nameSource: 'osm' \| 'user' \| 'auto'; osm?: { kind: 'pass' \| 'saddle' \| 'peak' \| 'hut' \| 'viewpoint' }; color: string; style: 'color' \| 'glow' \| 'thick' \| 'grade'; label: boolean; labelVariant: 'plate' \| 'legend' \| 'minimal'; labelFields: ('distance' \| 'gain' \| 'grade' \| 'category' \| 'summit' \| 'time' \| 'vam')[]; labelOffset?: { dx, dy } }`. Lista w dokumencie projektu (z undo), maks. 6. |
| Indeksy | Na pełnym, nieprzyciętym śladzie (jak `Climb`). Przy zmianie pliku GPX odcinki są czyszczone. |
| Wiele dni | Ślad wielodniowy jest sklejony z przerwami (`breaks` w `seriesRoute`). Odcinek nie przechodzi przez przerwę: przytnij przy tworzeniu, a uchwyt na przekroju zatrzymuje się na przerwie. |
| Liczby | Długość, przewyższenie i nachylenie zawsze z GPX (`segmentStats`, liczone jak w `climbs.ts`). Gdy punkty mają czas (`time`): czas pokonania odcinka i VAM (m/h, tempo wznoszenia), czyli wynik sportowy porównywalny między rowerem, biegiem i trekkingiem. Bez czasu (np. trasa zaplanowana) te pola są ukryte, nie szacowane. Z OSM tylko nazwa; wysokość szczytu to najwyższy punkt GPX. |
| Charakter | Sportowy dla każdej aktywności: rower, bieg, trekking, spacer po górach. Kategorie i VAM pokazywane zawsze, bez przełączania po rodzaju aktywności. |
| Tworzenie | (a) lista wykrytych podjazdów z „+”, (b) zaznaczenie zakresu na przekroju pod arkuszem. Oba w wersji 1. Suwak km w panelu odpada. |
| Kategoria | Czysta funkcja `climbCategory(climb)` w `climbs.ts`: wynik = długość (m) × nachylenie (%); kat. 4 ≥ 8 000, kat. 3 ≥ 16 000, kat. 2 ≥ 32 000, kat. 1 ≥ 64 000, HC ≥ 80 000; poniżej bez kategorii. Ta sama skala dla wszystkich aktywności (krótkie, strome podejścia piesze też dostają kategorię). Testy, w tym podejście trekkingowe (np. 3 km, 500 m). |
| Skala stromizny | Hipsometryczna, 5 przedziałów: 0–3, 3–6, 6–9, 9–12, 12%+ (zieleń → żółć → pomarańcz → brąz → ciemny brąz). Jedna stała w `features/sections/`, używana w mini-profilach, na przekroju, w stylu `grade` i w odznace kategorii. Nie używa czerwieni trasy (`#c8352b`). |
| Rysowanie na mapie | Dekoracja trasy: ścieżka odcinka nad linią trasy z tą samą grubością + `style`. Animacja rysowania trasy (`useRouteHead`): odcinek pojawia się tylko do głowy. |
| Etykieta | Etykieta trasy (`addRouteLabels`, jak etykiety punktów): rysowana nad trasą, poza grupą dekoracji. Domyślnie odsunięta od środka trasy na zewnątrz i trzymana w kadrze; przeciągnięcie zapisuje `labelOffset`. Linia odniesienia prowadzi do szczytu odcinka. Trzy warianty (§ 5). |
| Profil na karcie | Nakładka w `elevation-profile/canvas/overlays/`: wypełnienie zakresu kolorem odcinka (alfa ~0.35) + nazwa nad nim. Styl `grade` barwi tam linię profilu skalą stromizny. |
| Paleta odcinków | Domyślne kolory dla stylu `color`, kolejno: woda `#1d6fa5`, fiolet, grafit, zieleń reliefu (ciemna), brąz poziomic `#9a5b2e`, turkus. Dobierane tak, by odróżniały się od bieżącego koloru trasy (pomijaj kolor zbyt bliski trasie). |
| Nazwy z OSM | Photon reverse (komoot), po jednym zapytaniu na szczyt, kolejno, dopiero po otwarciu strony Odcinki (§ 6). |

## 4. Przekrój trasy (pod arkuszem)

Główne miejsce zaznaczania. Klasyczny przekrój terenu z arkusza topograficznego.

- Gdy sekcja Odcinki jest otwarta, pasek `sheet-strip` rozwija się z 44 px do ~140 px i staje się narzędziem.
  Viewport płótna rezerwuje wtedy większą wysokość (dziś `SHEET_STRIP_HEIGHT`), przejście wysokości ~200 ms,
  bez animacji przy `prefers-reduced-motion`. Po zamknięciu sekcji wraca do 44 px i do roli dekoracji.
- Interaktywna wersja to osobny komponent (`SectionProfile`), nie `ElevationStrip`: dekoracja zostaje `aria-hidden`.
- Zawartość: linia profilu z wypełnieniem, poziome linie co ~100 m, skala km pod spodem, zakres wysokości w rogu.
  Wykryte podjazdy jako pasma; dodane odcinki w swoim kolorze (styl `grade` w skali stromizny) z nazwą nad pasmem.
  Przerwy dni jako przerywana pionowa linia z podpisem.
- Zaznaczanie: przeciągnięcie po pustym miejscu tworzy zakres; dwa uchwyty (pole chwytu min. 44 px) w kolorze wody
  `#1d6fa5` (kolor zaznaczenia w DESIGN.md). Przyciąganie do początku i szczytu wykrytych podjazdów, zatrzymanie na
  przerwie dnia. Nad zakresem na żywo: „km 6,2–9,8 · 3,6 km · 328 m · 9,1%”, obok przycisk „Dodaj odcinek”.
- Ten sam zakres na żywo podświetla się na mapie na karcie (podgląd, nie zapis do dokumentu).
- Kliknięcie dodanego odcinka zaznacza go w panelu; uchwyty pozwalają poprawić jego zakres (zmiana z undo).
- Głowa animacji (`sheet-strip-head`) zostaje.
- Klawiatura: przekrój jest fokusowalny; strzałki przesuwają aktywny uchwyt o ~0,1 km, Shift+strzałka o 1 km,
  Tab przełącza uchwyty, Enter dodaje odcinek. Uchwyty mają `role="slider"` z `aria-valuetext` w km.
- Responsywność: przekrój zawsze zajmuje pełną szerokość obszaru płótna, więc zwęża się razem z nim na tablecie.
  Etykiety km rzedną przy wąskim pasku. Układ telefonu odłożony (jak w całym edytorze).
- Nie trafia do eksportu.

## 5. Panel i etykiety

**Panel** (zakładka Trasa, `registerPanelSection({ tab: 'route', … })`, własna strona „Odcinki”). Wiersze z liniami
podziału, narożniki 2 px, bez zaokrąglonych kart i poświat w interfejsie, nic czerwonego poza Pobierz.

- Nad listą: dodane odcinki. Każdy wiersz rozwija się w ustawienia: kolor, styl (`kolor`, `poświata`, `grubsza`,
  `nachylenie`), wariant etykiety, pola etykiety, usuń.
- Pod spodem: wykryte podjazdy (progi z `ClimbThresholds`). Wiersz: mini-profil barwiony stromizną, odznaka
  kategorii (HC/1–4, kolor ze skali stromizny), nazwa, liczby w cyfrach tabelarycznych (km · m · %; przy śladzie
  z czasem także czas i VAM, np. „42:10 · 820 m/h”), przycisk „+”.
  Najechanie lub fokus podświetla podjazd na mapie i na przekroju.
- Nazwa to zwykłe pole tekstowe w wierszu (§ 6).

**Etykieta na karcie**, trzy warianty:

- `plate`, **Tabliczka przełęczy:** biała tablica z ramką, nazwa zwężonymi wersalikami, duża wysokość szczytu
  (najwyższy punkt z GPX), liczby pod spodem, krótki słupek jako linia odniesienia.
- `legend`, **Legenda mapy:** pasek w kolorze odcinka, nazwa i liczby w jednym rzędzie, opcjonalnie kategoria.
- `minimal`: kropka w kolorze odcinka, nazwa i jedna liczba.

Etykieta dopasowuje układ do formatu: w 9:16 węższa i wyższa (liczby w kolumnie), w 1:1, 4:5 i 16:9 liczby w rzędzie.
Krój i kolory etykiety biorą się ze stylu karty, nie z interfejsu edytora.

## 6. Nazwy z OSM

- Szukamy wokół szczytu podjazdu (`endIdx`; dla zakresu z przekroju: najwyższy punkt) w promieniu ~300 m.
  Kolejność: `mountain_pass=yes` → `natural=saddle` → `natural=peak` → `tourism=alpine_hut` / `viewpoint`.
  Przy remisie wygrywa bliższy.
- Nazwa w języku interfejsu (`lang` en/de/fr/it, dla polskiego `default`, czyli nazwa lokalna). Wysokości z OSM
  nie bierzemy (Photon jej nie podaje).
- Photon reverse (`photon.komoot.io/reverse`, filtry `osm_tag`, promień 0,3 km), po jednym zapytaniu na szczyt,
  kolejno, dopiero po otwarciu strony Odcinki, nigdy przy wczytaniu GPX. Wyniki w pamięci sesji po współrzędnych
  zaokrąglonych do ~100 m. Błąd sieci kończy się cicho nazwą zastępczą.
  Moduł `src/features/sections/providers/summits.ts` z parserem jako czystą funkcją (testy).
  Zmiana względem pierwszej wersji planu: Overpass i jego lustra zwracały 502 / błędy bazy, a Photon aplikacja
  już używa, więc nie dochodzi nowy host.
- Stany pola nazwy: w trakcie „Szukam nazwy…” (placeholder, liczby już są); znaleziono, wtedy nazwa + etykieta
  źródła „OSM · przełęcz” / „OSM · szczyt”; nie znaleziono lub brak sieci, wtedy nazwa zastępcza „Podjazd 2 · km 6,2”
  (`nameSource: 'auto'`), bez komunikatu o błędzie.
- Kilku kandydatów: pole nazwy pokazuje listę z odległością („Passo Giau · 40 m”, „Monte Cernera · 1,2 km”).
- Nazwa wpisana ręcznie (`nameSource: 'user'`) nigdy nie jest nadpisywana. Przycisk „↺ z mapy” przywraca nazwę z OSM.
- Atrybucja: „Nazwy © OpenStreetMap” w stopce sekcji.

## 7. Kroki

1. `src/features/sections/model.ts`: typy, `segmentStats(points, sec)`, `clipToRange`, `clipToBreaks`,
   skala stromizny. `climbCategory()` w `climbs.ts`. Testy.
2. Store: slice albo pole w istniejącym (szukaj, gdzie żyją rzeczy trasy, np. `routeSlice.ts`). Akcje
   `addSection`, `updateSection`, `removeSection`. Undo. Stan UI (podgląd zakresu, aktywny odcinek) poza undo.
3. `SectionDecoration.tsx` + `addRouteDecoration(SectionDecoration)` w `registerSections()`. Punkty ekranowe
   z `geometry` (API `RouteGeometry` w `src/core/route/geometry.ts`). Styl `grade` rysowany kawałkami ze skali.
4. Etykieta jako etykieta trasy (`addRouteLabels` w `core/route/providers.ts`, rysowana w `RouteGroup`), trzy warianty.
5. Nakładka na profilu karty (`overlays/`), włączana, gdy istnieją odcinki.
6. Przekrój: `SectionProfile` pod arkuszem, rezerwacja wysokości w viewporcie, przeciąganie, przyciąganie, klawiatura.
7. Panel: strona „Odcinki” w zakładce Trasa, lista odcinków i podjazdów z mini-profilami i kategoriami.
8. Nazwy z OSM: `summits.ts` (Photon), pamięć podręczna, stany pola nazwy.
9. i18n `sections.*` (PL i EN). Wpis w `src/features/register.ts`.
10. Eksport: dekoracje i elementy idą przez Konva, więc sprawdź PNG 2× i przezroczysty PNG samej trasy
    (jeśli trasa z odcinkami ma być w przezroczystym PNG, odcinki też). Przekrój nie trafia do eksportu.

## 8. Pułapki
- Wygładzanie (`src/core/data/smoothing.ts`) i uproszczenie ścieżki: odcinek musi trafić idealnie w linię
  trasy. Licz go z tej samej geometrii, a nie z surowych punktów.
- Szkicowa mapa i trasa schematyczna (`utils/schematicRoute.ts`, `RouteStyle.shape`): ścieżka jest tam
  przetworzona. Odcinek musi korzystać z tego samego przetworzenia albo dla `shape !== normal` być
  wyłączony z komunikatem. Wybierz pierwszą opcję, jeśli `RouteGeometry` daje indeks → pozycja.
- Kolorowanie danymi (`data-color`) aktywne: odcinek w stylu `color` przykryje gradient. To zamierzone, ale
  pokaż podpowiedź.
- Przekrój a pasek profilu: `ElevationStrip` jest dekoracją bez kliknięć; nie dokładaj mu interakcji, tylko
  podmieniaj go na `SectionProfile`, gdy sekcja jest otwarta. Sprawdź, że przyciski zoomu mapy (`.map-zoom`)
  nie nachodzą na wyższy pasek.
- Usługi OSM bywają wolne i mają limity: zapytania kolejno, pamięć podręczna, brak ponowień w pętli.
- Przekrój zajmuje slot `sheetTool` (`src/components/sheetTool.ts`): gdy strona Odcinki jest otwarta, zastępuje
  `ElevationStrip`, a viewport rezerwuje jego wysokość (`useSheetStripHeight`).

## 9. Kryteria akceptacji
- `sample.gpx` → otwarcie sekcji → przekrój rośnie, wykryte podjazdy na liście z kategorią i nazwą (OSM lub
  zastępczą) → „+” → kolor na mapie, etykieta z poprawnymi liczbami (zgodnymi z `detectClimbs`), podświetlenie
  na profilu karty i na przekroju.
- Zakres zaznaczony na przekroju myszą i klawiaturą daje odcinek; uchwyty przyciągają się i zatrzymują na przerwie dnia.
- Ręcznie wpisana nazwa przetrwa ponowne otwarcie sekcji. Brak sieci nie blokuje niczego.
- Trzy warianty etykiety czytelne w 9:16, 1:1 i 16:9.
- Ślad z czasem pokazuje czas i VAM odcinka; ślad bez czasu ich nie pokazuje (bez zer i kresek).
- Zmiana zakresu trasy ukrywa lub przycina odcinek. Undo/redo działa.
- Animacja trasy w wideo nie psuje się (odcinek rośnie razem z głową).
- Przekrój i panel działają przy szerokości okna tabletu (1024 px).

## Styk z innymi planami
Niezależny. Wspólne: `register.ts`, `i18n/*.ts`, `SheetFrame.tsx` (pasek profilu; plan podziałki mapy
`docs/PLAN-podzialka-mapy.md` też dotyka arkusza). Nie dotyka `provideRouteColoring`.
