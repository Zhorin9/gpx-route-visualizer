# Plan: każdy slajd jako osobna scena

**Stan 2026-12-23: wszystkie etapy zrobione** (wyniki w punkcie 7). Stan odniesienia: `408667f`. Gałąź: `feature/rdzen-plansze`.
Aplikacja ma działać i wyglądać tak samo. Obowiązuje zasada z `REFAKTOR.md`: bez szkieletów na zapas.

## 1. Wynik próby

Próba na prawdziwej mapie MapLibre (styl `liberty`, nazwy włączone) i na karcie RTX 4070 SUPER, okno 2560×1440.

| Pytanie | Wynik |
|---|---|
| Czy mapa rysowana osobno dla każdego slajdu skleja się na granicy? | Tak. 5 i 20 slajdów, pięć powiększeń: 0 różnych pikseli względem mapy rysowanej w całości. Przy 2× i obrocie 17°: najwyżej 5 pikseli na slajd z 5,8 mln. |
| Ile trwa mapa jednego slajdu w pliku? | Zwykle 7–20 ms, gdy kafle są już pobrane (pojedynczo do 98 ms); 35–280 ms za pierwszym razem. |
| Co z mapą na żywo w edytorze? | Dziś przy 20 slajdach przeglądarka ścina ją do 4096×256 px zamiast 17280 px szerokości, więc jest rozmyta. W oknie jednego slajdu ma pełną ostrość. |
| Jaki jest koszt? | Pierwsze wejście na slajd dociąga kafle: 55–132 ms. Powrót: 7–14 ms. Dziś przejście nie ładuje niczego. |
| Czy szerokość płótna jest przyczyną zacięć? | Tak. Ta sama scena, 20 slajdów, zmienione tylko płótno (18560 → 928 px): zdjęcie 1632 → 7 ms na klatkę, tekst 99 → 7 ms. |

Kontrola próby: przesunięcie obrazu o 1 px daje ponad 21 tys. różnych pikseli, więc porównanie wykrywa różnice.

## 2. Model

- `Slide` dostaje stałe `id`.
- Tekst, strzałka, rysunek markerem, naklejka czatu, karta pokładowa i pozycja elementu (`placements`) dostają `slide` (id slajdu), a współrzędne liczą się od rogu tego slajdu.
- Listy elementów zostają płaskie, tak jak teraz. Cofanie, zaznaczanie i edycja po `id` nie zmieniają się.
- Element puszczony poza krawędzią przechodzi na sąsiedni slajd. Rozstrzyga ten sam punkt co dziś (`floor(x / w)`).
- Rozmiar kadru jest czytany w jednym miejscu, więc model nie blokuje mieszania formatów. Nic więcej pod to nie powstaje.

**Różnica względem pierwotnej propozycji.** `panorama` i `ribbon` nie są jedną planszą na kilka kadrów. W każdym rodzaju karuzeli slajd ma własne elementy, a wspólne są tylko warstwy tła (mapa, trasa, gradient, zdjęcie panoramy), rysowane z przesunięciem. Dzięki temu zmiana rodzaju karuzeli niczego nie przelicza i nie ma dwóch sposobów trzymania elementów.

## 3. Rysowanie

Jeden komponent sceny: zakres kadrów `od–do` i skala. Płótno ma rozmiar tego zakresu.

- Element slajdu `j` stoi w `j · w + x`, a całe płótno jest przesunięte o `od` slajdów. Przesunięcie jest w jednym miejscu (`CanvasStage`). Na sąsiednim slajdzie rysuje się ten sam element, z tym samym wzorem, więc jest ciągły.
- Edytor pokazuje jeden kadr albo całą karuzelę, eksport i film zawsze jeden kadr.
- Tło wspólne dla serii (gradient, wzór, ziarno) zachowuje dzisiejszą fazę, bo zależy od liczby slajdów.
- Miniatury w pasku slajdów zostają uproszczone (bez tekstów), bo tak wyglądają teraz. Podglądy w oknie eksportu i w filmie przechodzą na nowe rysowanie.

## 4. Etapy

Po każdym etapie aplikacja działa, a zastąpiony kod znika. Etapy 3–5 powstały razem: wąskie płótno wymaga nowego eksportu i filmu.

| # | Etap | Główne pliki | Co znika |
|---|---|---|---|
| 1 | Zależności | `store/selectors.ts`, `store/slices/*`, `core/canvas/DraggableElement.tsx`, `utils/{series,reflow,templates,drawSlide}.ts`, `components/place/placeLayout.ts`, `features/elevation-profile/canvas/chart.ts` | obie pętle importów (`store` i profil wysokości); importy z `features` i `components` |
| 2 | Model | `types.ts`, `store/slices/{media,series,elements,templates}Slice.ts`, `utils/reflow.ts`, `features/session/*` | `followSlides`, `asTexts`, `markersAsTexts`, `chatsAsTexts`, `migrateV0`, `migrateV2` i dalsze |
| 3 | Scena i edytor | `CanvasStage`, `CanvasArea`, `BackgroundLayer`, `PhotoLayer`, `SeriesLayer`, `SlideBox`, `features/map/canvas/*`, `features/{marker,scenery}/*` | szerokie płótno, przesuwanie sceny w CSS, szukanie slajdu z pozycji `x` |
| 4 | Eksport | `core/export/frameSource.ts`, `utils/export*.ts`, `hooks/useFormatProofs.ts`, `features/map/index.tsx` | `cropSlide`, `ribbonToFiles`, rysowanie mapy pasami |
| 5 | Film | `features/video-export/exportVideo.ts`, `features/animation/canvas/*` | wycinanie slajdu z klatki całej karuzeli |
| 6 | Typy i sprzątanie | `types.ts` i miejsca użycia `Slide` | jeden typ z ok. 30 opcjonalnymi polami; zamiast niego osobny typ na zdjęcia, profil i podsumowanie |

### Etap 1 dokładniej

**Zrobiony 2026-12-23.** Pętle w działaniu: 0. Importy z `store`/`core`/`utils` do funkcji i komponentów: tylko w trzech plikach składających. Czyste modele są w `core/model`, nagłówek statystyk w `core/stats`. Pilnują tego `src/core/boundary.test.ts` i `import/no-cycle`.

Stan z `408667f` (bez testów, bez importów samych typów):

| Co | Dziś | Po etapie 1 |
|---|---|---|
| Pętle importów | 2, razem 25 plików | 0 |
| Importy ze `store`, `core` i `utils` do `features` i `components` | 58 | tylko w trzech plikach składających stan |

- **Pętla `store` (12 plików):** `uiSlice` bierze `sceneryHidesRoute` z `selectors`, a `elementsSlice` bierze wygląd punktów z `components/place/placeLayout`, które ciągnie za sobą komponenty znaczników. Czyste funkcje przechodzą niżej, komponenty zostają na miejscu.
- **Pętla profilu wysokości (13 plików):** nakładki wykresu biorą z `chart.ts` jedną funkcję `chartBottom`. Wystarczy przenieść ją do osobnego miejsca.
- **Granica:** `store/useAppStore.ts`, `store/types.ts` i `store/document.ts` składają stan z części poszczególnych funkcji i to one mogą importować z `features`. Reszta `store`, `core` i `utils` nie może. Pilnuje tego test z tą krótką listą wyjątków.
- **Pilnowanie pętli:** reguła `import/no-cycle` w oxlint, który projekt już ma. Sprawdzona: wskazuje te same 25 plików, trwa poniżej sekundy.

**Zostaje bez zmian:**
- Jeden stan na projekt, zaznaczenie i cofanie (niżej). Importuje go 200 plików i tak zostanie.
- Pętle samych typów, np. `store/types.ts` ↔ części stanu w `features`. Nie istnieją w działającym kodzie.
- Cztery pary funkcji zależne od siebie nawzajem: `borders` ↔ `map-sticker`, `borders` ↔ `map`, `boarding` ↔ `travel`, `data-color` ↔ `elevation-profile`. Nie tworzą pętli plików i nie należą do rdzenia. Do zrobienia osobno, po rdzeniu.

### Podział `useAppStore`

Dziś: 93 pola i 181 akcji.

| Część | Pola | Co z nią |
|---|---|---|
| Projekt (to, co cofa Ctrl+Z) | 44 | zostaje |
| Stan ekranu: zakładka, zaznaczenie, aktywny slajd, komunikaty | 21 | zostaje; 17 ze 130 kroków cofania zmienia w jednym zapisie także zaznaczenie, zakładkę, aktywny slajd lub zdjęcia |
| Preferencje: szablony własne, ulubione i ostatnie, tło podglądu, bezpieczne strefy itp. | 9 | **osobny mały stan z własnym zapisem (etap 2)**; żaden krok cofania ich nie zmienia |
| Planer podróży w trakcie edycji | 9 | zostaje; poza rdzeniem |
| Zdjęcia, ślady, historia i reszta | 10 | zostaje |

- **Etap 1:** z `elementsSlice` (58 akcji, 531 linii) 28 akcji przechodzi do swoich funkcji: strzałka, marker, czat, karta pokładowa, naklejka mapy, pogoda. Tak samo mają już animacja, kamera i mapa (`features/*/store.ts`), więc to nie jest nowy wzorzec. Znikają przy tym importy z tych funkcji do `store`.
- **Etap 2:** preferencje wychodzą razem z wyrzuceniem starych migracji, bo zapis i tak się wtedy zmienia.
- Podział nie przyspieszy aplikacji: jedna zmiana stanu kosztuje dziś 0,2 ms, tyle samo przy 5 i 20 slajdach.

**Stare zapisy (etap 2).** Rośnie `STORE_VERSION` i `PROJECT_VERSION`. Starszy zapis roboczy daje czysty start, a starszy projekt z listy lub z pliku pokazuje komunikat zamiast błędu.

## 5. Ryzyka

| Ryzyko | Jak ograniczone |
|---|---|
| Rozmycie mapy (nastrój „depth”) potrzebuje pikseli zza krawędzi | Mapa slajdu rysowana z zapasem zależnym od siły rozmycia i przycinana |
| Nazwy krajów i parków są układane względem całego widoku | Układ liczony dalej dla całej karuzeli, rysowany z przesunięciem |
| Cień lub obrócone zdjęcie sąsiada wystaje na slajd | Scena rysuje też sąsiadów zachodzących na kadr |
| Eksport zdąży przed narysowaniem ukrytej sceny | Ten sam mechanizm oczekiwania na zatwierdzenie, którego używa animacja (`commitState.ts`) |
| Krótkie doczytanie mapy przy pierwszym wejściu na slajd | Przyjęte (ok. 0,1 s) w zamian za ostrą mapę |

## 6. Sprawdzanie

- **Obrazy wzorcowe z `408667f`**, 10 scen: panorama, wstążka z gradientem, mapą i szkicem, seria, seria z mapą, opakowanie, znaczek, jeden slajd, kolaż. Teksty, strzałki i marker przechodzą przez granice. Są slajdy w plikach, klatki filmu i widok edytora.
- Powtórny zapis starej wersji dla pięciu scen dał 0 różnic na 143 obrazach, więc każda różnica po zmianie jest prawdziwa.
- **Po każdym etapie:** porównanie ze wzorcami, testy, typy, lint i build.
- **Po etapie 3 i na końcu:** prawdziwe przeciąganie tekstu i zdjęcia przy 5 i 20 slajdach oraz przejście przez zmianę kolejności, dodawanie, usuwanie, cofanie, przyciąganie, marker i naklejki.
- Nowe testy jednostkowe: przejście elementu na sąsiedni slajd, zmiana kolejności i usunięcie slajdu, stary zapis, zakaz importów.

## 7. Wynik

| Co | Przed (`408667f`) | Po |
|---|---|---|
| Płótno w edytorze przy 20 slajdach | 18560 px | 928 px, tyle samo co przy 5 |
| Przeciąganie zdjęcia przy 20 slajdach | 1632 ms na klatkę | 7 ms |
| Przeciąganie tekstu przy 20 slajdach | 99 ms na klatkę | 7 ms |
| Przeciąganie zdjęcia przy 10 slajdach, ekran 2× | 1466 ms na klatkę | 7 ms |
| Pamięć płótna przy 5 / 20 slajdach | 123 / 493 MB | 25 / 25 MB |
| Eksport 5 / 20 obrazów | 0,27 / 2,7 s | 0,34 / 0,9 s |
| Film MP4 z 5 slajdów (po 8 s) | 4,7 s | 5,4 s |
| Film MP4 z 20 slajdów | błąd kodowania | 18 s |
| Eksport i film | cała karuzela, potem wycinanie slajdów | slajd po slajdzie |

- **Obrazy:** 226 porównanych ze wzorcami. 39 identycznych; w 187 różni się wygładzanie krawędzi, najwyżej 0,24% pikseli i niewidocznie.
- **Typy:** `Slide` to `PhotoSlide`, `ProfileSlide` albo `SummarySlide`. Slajd bez `kind` jest zwykłym slajdem ze zdjęciem.
- **Sprzątanie po etapie 6:** 254 linie mniej (martwy kod i powtórki). Bez testów kodu jest teraz o 46 linii mniej niż w `408667f`. Zachowanie bez zmian.
- **Testy:** 819 zamiast 1151. 129 zbędnych usuniętych, powtórki złączone w pętle. `npm test` bierze tylko `src`.
- **Style:** `App.css` ma 1140 linii zamiast 3404. Reszta leży przy komponentach (10 nowych plików, reszta w istniejących). Wygląd bez zmian.

**Zmiany w zachowaniu:**
- Ręcznie ustawione statystyki, profil i pogoda idą za swoim slajdem przy zmianie kolejności, a po usunięciu slajdu wracają na domyślne miejsce.
- Karty pokładowe i naklejki mapy znikają razem ze slajdem.
- W 16:9 naklejki i strzałki z innych slajdów są ukryte. Teksty nadal trafiają do bocznej kolumny.
- Ostatnio użyty wygląd resetuje się raz. Własne szablony i preferencje zostają.
- Stare projekty z listy lub z pliku pokazują komunikat, że pochodzą ze starszej wersji.
- Film karuzeli zapisuje pliki po kolei, a nie wszystkie naraz.
- W serii zniknęła przerywana linia (1 px) na krawędzi slajdu w edytorze.

**Świadomie zostaje:** gradient, wzór i sceneria karuzeli są układane na całej jej szerokości, żeby przechodziły przez slajdy.
