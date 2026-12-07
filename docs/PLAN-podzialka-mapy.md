# Pomysł: podziałka mapy jako ustawienie

Status: zaimplementowane (2026-12-07), kod w `src/features/map/scaleBar/`. Odstępstwo: elementy na karcie nie mają uchwytów skalowania, więc „Największa długość” i „Wielkość” to suwaki w sekcji Podziałka (Trasa › Mapa). Cień domyślnie włączony, w tonie przeciwnym do koloru podziałki. Jednostki zmienia się w ustawieniach na górnym pasku (bez linku, bo menu nie da się otworzyć ze store).

Pierwotnie: zaprojektowane (2026-12-07). Wziął się z redesignu edytora w kierunku „Mapa topograficzna”, gdzie podziałka siedzi w rogu kanwy jako element interfejsu.

Makieta: `.impeccable/mocks/podzialka-mapy.html` (warianty na kartach, dobór liczby, panel, stan bez mapy).

## Co

Podziałka (np. `0 — 1 — 2 km`) jako opcjonalny element **na karcie użytkownika**, włączany ustawieniem, nie tylko jako ozdoba edytora.

## Brief projektowy

**Dla kogo i po co.** Twórca posta z trasą na mapie chce pokazać, jak duży był teren: „to wszystko w 2 km”. Tryb Operate: przełącznik i kilka pól, zero nowej przestrzeni w interfejsie.

**Zasada nadrzędna.** Podziałka to treść karty, nie świat edytora. Kolor bierze z koloru tekstów (`statsStyle.color`), krój z fontu danych szablonu. Leśna zieleń, czerwień trasy i błękit wody edytora nie trafiają na kartę (DESIGN.md: „Don't bring the map world into the user's card”).

### Decyzje (właściciel, 2026-12-07)

- **Tylko z mapą w tle** (`collage.bgKind === 'map'`, kafelki albo szkic). Gładkie tło, nawet „contours”/„grid” w Topo/Blueprint, to dekoracja, więc podziałki nie ma.
- **Nie trafia do wideo.** Tylko obrazy: post, karuzela, w przyszłości plakat. W edytorze elementu etykieta „Tylko obrazy” i jedno zdanie wyjaśnienia.
- **Domyślnie wyłączona wszędzie.** Szablon ustala tylko wariant, nigdy nie włącza podziałki.

### Warianty

| Wariant | Wygląd | Domyślny w szablonach |
|---|---|---|
| **Odcinek** (domyślny) | jedna klamra `└──┘` i jedna liczba pod spodem, „1 km” | wszystkie poza poniższymi |
| **Szachownica** | 4 pola na przemian pełne/puste, opis `0 · 1 · 2 km` | Topo, Atlas |
| **Kreski** | linia z kreskami co ćwiartkę, opis `0 · 2,5 · 5 km` | Blueprint, Minimal, Neon |

Wariant „1 cm = 500 m” z pomysłu odpada: na ekranie telefonu centymetr nic nie znaczy. Wraca jako dopisek „1 : 50 000” dopiero przy plakacie do druku (`docs/PLAN-plakat-druk.md`), gdzie skala jest fizyczna.

### Gdzie w interfejsie

- **Trasa › Mapa, sekcja Mapa**: pole wyboru „Podziałka” pod „Nazwy miejsc” / „Cieniowanie rzeźby”, z podpowiedzią „Rozmiar, wariant i kolor zmienisz po kliknięciu podziałki na grafice”.
- **Bez mapy w tle**: pole wyszarzone, pod nim „Podziałka potrzebuje mapy w tle, bo tylko tam skala coś znaczy.” i link „Włącz mapę w tle” (`showMapBackground`).
- **Element karty**: rejestrowany jak „Źródło mapy” (`registerCanvasElement`, `tab: 'route'`, `subTab: 'map'`, `useIsAvailable`: mapa w tle i podziałka włączona). Pojawia się na liście „Elementy na grafice”.
- **Edytor elementu** (po kliknięciu na karcie): Wariant (segmented: Szachownica / Kreski / Odcinek), Kolor (domyślnie „jak teksty”), „Cień pod podziałką” (kiedy domyślnie włączony: patrz Otwarte), wiersz stanu „Teraz: 1 km”, jednostki z ustawień z linkiem „zmień w ustawieniach”.

### Jak powstaje liczba

- Szerokość ramki elementu to **maksymalna** długość kreski. Skalowanie elementu zmienia tę szerokość; wysokość (krój) skaluje się proporcjonalnie jak przy innych elementach.
- Metry na piksel karty: `2πR · cos(φ) / (fit.scale · |transform.scaleX|)` w rzucie Merkatora (`model/placement.ts`), φ to szerokość geograficzna środka podziałki (`lngLatAt`).
- Wartość: największa z 1 · 2 · 5 × 10ⁿ, która się mieści, więc kreska ma od 1/2 do całej szerokości ramki. Lewy brzeg kreski stoi w miejscu, gdy liczba przeskakuje.
- Jednostki z `statsContent.units`: poniżej 1 km metry (50, 100, 200, 500 m); w milach 0,1 / 0,2 / 0,5 mi, poniżej 0,1 mi stopy (500, 1000 ft). Liczby w formacie lokalnym (`formatNumber`).
- Przeliczana przy zmianie kadru (przesunięcie/zoom/obrót trasy), formatu i przesunięciu elementu. Obrót mapy nie zmienia kierunku kreski: w Merkatorze skala lokalnie nie zależy od kierunku.

### Stany i krawędzie

- **Jeden element na format**, jak źródło mapy: pozycja i rozmiar w `layoutOverrides` osobno dla 4:5, 9:16, 1:1, 16:9. Domyślnie lewy dolny róg w strefie bezpiecznej, naprzeciw źródła mapy.
- **Karuzela**: jeden element na całym pasie, liczony dla slajdu, na którym stoi.
- **Duży obszar** (skala w kadrze różni się o ponad 10% między górą a dołem slajdu): w edytorze elementu wskazówka „Na tak dużym obszarze skala jest dokładna tylko na wysokości podziałki.”
- **Mapa wyłączona później**: element znika z karty i z listy, ustawienie zostaje i wraca z mapą.
- **Szkic bez papieru** (przezroczysta mapa) i mapa, która się nie wczytała: podziałka zostaje, bo skala jest znana z dopasowania trasy, nie z kafelków.
- **Eksport wideo**: podziałka pominięta w klatkach.
- i18n: wszystkie teksty w `pl.ts` i `en.ts`.

## Otwarte (drobne, decyduje wykonawca)

- Cień pod podziałką: zawsze włączony domyślnie czy tylko gdy kolor tekstu ma słaby kontrast z mapą pod elementem.
- Grubość kreski: stała względem wysokości elementu (proponowane 1/12 wysokości), bez osobnego suwaka.
