# Plan: kształt „Region” dla naklejki z mapą (obszary z OpenStreetMap)

Dokument dla wykonawcy (innego modelu / dewelopera). Zawiera kontekst, decyzje, algorytm, model danych, kroki
z plikami, pułapki, testy i kryteria akceptacji. Po każdym kroku `npm run typecheck` i `npm test`.

Stan kodu: gałąź `feature/scrapbook-layouts` (commit `813b688`). Numery linii mogą się przesunąć — szukaj po
podanym fragmencie.

---

## 1. Problem i cel

Naklejka z mapą (`src/features/map-sticker/`) ma kształty: `country` (obrys kraju), `hull` (okolica trasy),
`window` (okno), `auto` (≥150 km → kraj, inaczej okolica). W panelu jest wyłączona opcja „Region · później”
(`MapStickerFields.tsx` ~l. 90, klucz i18n `mapSticker.shapes.regionLater`).

Kraj jest za duży dla większości tras, okolica trasy za mała, żeby „powiedzieć, gdzie to było”. Cel: kształt
**Region** = obrys obszaru *dopasowanego wielkością do trasy*: miasto/gmina dla spaceru po Palmie, wyspa dla
objazdu Majorki, powiat albo województwo dla wycieczki w Tatry, kilka województw scalonych dla przejazdu przez
granicę.

## 2. Decyzje podjęte

| Temat | Decyzja |
|---|---|
| Skąd obszary | **Online z OpenStreetMap**, w chwili wybrania kształtu „Region”. Żadnych plików z granicami w repozytorium, żadnych list krajów. Aplikacja i tak wymaga sieci (kafelki mapy). |
| Hierarchia | Bierzemy **wszystko, co OSM zwraca dla punktów trasy**: `boundary=administrative` (każdy `admin_level` poza 2) i `place=island/islet/archipelago`. Nie zakładamy, który `admin_level` „jest regionem” w danym kraju. |
| Wybór poziomu | Automatycznie: najmniejszy obszar (lub kilka obszarów jednego poziomu), w którym mieści się ≥90% długości trasy, nie mniejszy niż trasa z zapasem. Użytkownik może wybrać inny poziom z listy nazw. |
| Trwałość | Pobrany i uproszczony obrys **zapisujemy w naklejce**. Ponowne otwarcie, cofanie i eksport nie odpytują sieci; obrys nie zmienia się sam, gdy OSM się zmieni. |
| Kraj | Kształt „Kraj” bez zmian (`countries-50m.json`). Ewentualne przejście kraju na OSM — osobny temat. |
| `auto` | Bez zmian (nie ruszamy istniejących naklejek). |
| Błąd / brak sieci | Kształt „Kraj” jeśli jest wynik, inaczej „Okolica trasy”; w panelu komunikat i „Spróbuj ponownie”. |
| Granice wewnętrzne | Opcja „Granice regionów”, domyślnie wyłączona — przerywana linia między scalonymi obszarami. |
| Licencja | Dane OSM (ODbL). Aplikacja już podaje „dane © OpenStreetMap” (`features/map/model/styles.ts:24`) — sprawdzić, że ten podpis jest widoczny także, gdy naklejka używa regionu. |

## 3. Usługi

Wszystkie publiczne, bez klucza. Adresy w jednej stałej w `src/features/map-sticker/area/endpoints.ts`
(lista z kolejnością zapasową), żeby dało się je podmienić bez szukania po kodzie.

1. **Overpass API** (`https://overpass-api.de/api/interpreter`, zapas: `https://overpass.private.coffee/api/interpreter`)
   — jakie obszary zawierają dane punkty (`is_in`). Bez geometrii, więc odpowiedź jest mała.
2. **Nominatim `lookup`** (`https://nominatim.openstreetmap.org/lookup`) — obrys wybranych obszarów jako
   GeoJSON, **upraszczany po stronie serwera** (`polygon_geojson=1&polygon_threshold=…`). Do 50 obiektów
   w jednym zapytaniu (`osm_ids=R123,W456`). Aplikacja już używa Nominatim w
   `src/features/travel/providers/geocoding.ts`.

Zasady użycia: Nominatim max 1 zapytanie/s (nasze zapytania idą po kolei z odstępem ≥1 s), Overpass —
przy `429`/`504` przejść na następny adres, potem błąd. Każde zapytanie z `AbortSignal` (zmiana trasy /
zamknięcie panelu przerywa).

Prywatność: do usług trafia ~24 punktów trasy, tylko gdy użytkownik wybierze „Region”. Tak samo działa już
wyszukiwarka miejsc.

## 4. Algorytm

### 4.1 Próbki trasy
`sampledByDistance(route, n)`: skumulowany dystans haversine, `n` punktów równo po długości (interpolacja
liniowa). Dzięki temu udział obszaru = udział **kilometrów**, nie punktów GPX (postój nie przeważa, szybki
przejazd autem nie znika). Krawędzie: 1 punkt → ten punkt; 0 km → pierwszy punkt; pusta trasa → `[]`.

- Do Overpass: `n = 24` (szybko, mało danych).
- Do dokładnego liczenia udziałów po pobraniu obrysów: `n = 400`.

### 4.2 Kandydaci (Overpass)
Jedno zapytanie dla wszystkich 24 punktów. Żeby wiedzieć, który obszar zawiera który punkt, po każdym punkcie
wypisujemy znacznik (`make`), bo wynik JSON to jedna płaska lista:

```
[out:json][timeout:25];
is_in(39.57,2.65)->.a;
( area.a["boundary"="administrative"]["admin_level"]["admin_level"!="2"];
  area.a["place"~"^(island|islet|archipelago)$"]; );
out tags;
make sample i=0; out;
is_in(39.61,2.71)->.a;
...
```

Parser (`area/overpass.ts`) idzie po liście `elements` i przypisuje obszary do punktu aż do znacznika
`sample`. Id obszaru → obiekt OSM: `id − 3600000000` = relacja (`R…`), `id − 2400000000` = droga (`W…`).

**Poziom** obszaru = `admin:<admin_level>` albo `place:<island|islet|archipelago>`. Wynik:
`Map<level, Map<osmId, { name, names (name:pl, name:en…), samples: Set<number> }>>`.

### 4.3 Wybór poziomu
Dla każdego poziomu:
- `S` = obszary tego poziomu z ≥5% próbek (dla 24 próbek: ≥2),
- **pokrycie** = odsetek próbek leżących w którymkolwiek obszarze z `S`,
- poziom jest **ważny**, gdy pokrycie ≥90% i `|S| ≤ 4`.

Rozmiar poziomu: drugie zapytanie Nominatim `lookup` **bez** geometrii dla wszystkich obszarów ze wszystkich
`S` (pole `boundingbox`) → suma pól bboxów `S`.

Auto = ważny poziom o **najmniejszym** rozmiarze, ale nie mniejszym niż `MIN_ROOM × pole bboxa trasy`
(start `MIN_ROOM = 3`), żeby trasa nie wypełniała obrysu po brzegi. Brak ważnego poziomu → fallback (§2).

To jedyne „ustawienia” w kodzie: 5%, 90%, 4, `MIN_ROOM`. Stałe na górze `area/choose.ts` z komentarzem.

Przykłady oczekiwane (do testów na nagranych odpowiedziach, §7):
- spacer po Palmie → gmina Palma (`admin:8`),
- objazd Majorki → wyspa Majorka (`place:island`), nie Baleary,
- prom Barcelona → Palma → brak ważnej wyspy i gminy; ważne `admin:4` (Katalonia + Baleary, 2 obszary),
- wycieczka w Tatry → powiat tatrzański albo Małopolska — zależnie od `MIN_ROOM`; użytkownik może przełączyć.

### 4.4 Obrys
1. Nominatim `lookup` z `polygon_geojson=1`, `polygon_threshold = clamp(diagonal_bbox_deg / 1500, 0.0003, 0.02)`
   dla obszarów wybranego poziomu.
2. GeoJSON → topologia (`topojson-server`, nowa zależność, mała) → `merge` (jeden obrys) i `mesh`
   z filtrem `a !== b` (granice wewnętrzne między wybranymi obszarami) z `topojson-client`.
3. Udziały liczone ponownie na 400 próbkach (`sampledByDistance`) tą samą funkcją co kraj (refaktor
   `countryShape` → `areaShape`, §6 krok 2). Obszar z <5% po dokładnym liczeniu odpada.
4. Pierścienie: te z trasą + sąsiednie nachodzące na bbox trasy (jak dziś dla kraju); dla poziomu `place:*`
   tylko te z trasą.
5. Limit rozmiaru: ≤ 4000 punktów łącznie; powyżej — uprościć Douglasem‑Peuckerem. W kodzie są dwie prywatne
   implementacje (`features/map/sketch/shape.ts:44`, `utils/schematicRoute.ts:29`) — wyciągnąć jedną do
   `src/utils/simplify.ts` i użyć w obu miejscach + tutaj, zamiast trzeciej kopii.

## 5. Model danych

`src/features/map-sticker/model.ts`:

```ts
export type MapStickerShape = 'auto' | 'country' | 'region' | 'hull' | 'window'

interface MapStickerSettings {
  // …
  // Który poziom obszaru: 'auto' albo klucz poziomu z OSM, np. 'admin:4', 'place:island'.
  areaLevel: string
  // Przerywana linia między scalonymi obszarami.
  regionBorders: boolean
}

// Pobrany obrys; poza ustawieniami wyglądu, żeby szablony go nie kopiowały.
export interface StickerArea {
  key: string            // `${lo}-${hi}-${areaLevel}` — dla jakiego fragmentu trasy i poziomu
  level: string          // faktycznie użyty poziom (przy 'auto' — wybrany)
  levels: { level: string; label: string }[]  // do listy w panelu
  names: string[]
  osmIds: string[]
  rings: LonLat[][]
  borders: LonLat[][]
}

export interface MapSticker extends MapStickerSettings {
  id: number
  areas?: StickerArea[]  // max ~10 (wszystkie dni + cała trasa), najstarsze wypadają
}
// DEFAULT_MAP_STICKER: areaLevel: 'auto', regionBorders: false
```

- `areas` **nie** jest w `MapStickerSettings` → nie trafia do `MapStickerLookFields`, do szablonów
  (`templatesSlice.ts:122 stickersInStyle` robi `{ ...sticker, ...look }` — `areas` zostaje) ani do
  `DEFAULT_MAP_STICKER_LOOK` (`utils/templates.ts:6`).
- Duplikowanie naklejki kopiuje `areas` (tak ma być).
- Stare projekty: brak pól → `?? DEFAULT_MAP_STICKER.…`, bez migracji.
- Zakres dnia (`scope`) zmienia `lo/hi` → inny `key` → osobny wpis w `areas` (eksport „każdy dzień osobno”
  potrzebuje wszystkich, §6 krok 5).

## 6. Kroki

### Kod do odzysku z poprzedniego podejścia

Wcześniejsza próba (pliki `public/data/regions/*.json` z Natural Earth) jest odłożona w `git stash`
o opisie „region: static data/regions attempt (old plan)” (`git stash list`, podgląd:
`git stash show -p --include-untracked stash@{N}`). **Nie aplikować całości** — wziąć tylko:

- `sampledByDistance` + `haversineKm` z `countries.ts` i ich testy z `regions.test.ts`
  (`describe('sampledByDistance')`) → krok 1,
- `innerBorders` w `layout.ts` (wejście, rzutowanie, pole wyniku) i zmianę nazwy `countryRings` → `areaRings`
  (z `layout.test.ts`) → krok 4,
- rysowanie przerywanej granicy w `MapStickerNode.tsx` (Konva `Line` z `dash`) → krok 4,
- `merge` + `mesh` z filtrem wybranych obszarów z `regionShapeIn` (`regions.ts`) → `build.ts`,
- klucze i18n `shapes.region`, `regionBorders` → krok 6.

Odrzucić: `scripts/build-regions.mjs`, `mapshaper`, `loadRegions`, `regionPart` i wykrywanie wyspy
„nie największy ląd” (`onIsland`) — zastępuje je `place=island` z OSM. Po przeniesieniu: `git stash drop stash@{N}`.

### Krok 1 — wspólne narzędzia
- `src/utils/simplify.ts` (wyciągnięty Douglas‑Peucker), podmienić dwa istniejące użycia; testy istniejące
  muszą przejść.
- `sampledByDistance` (np. `src/features/map-sticker/area/sampling.ts`) + testy.
- `countries.ts`: wydzielić `areaShape(features, samples, opts)` z `countryShape`; `countryShape` zostaje
  cienką nakładką na `sampled()` (stare wyniki bez zmian — `countries.test.ts` przechodzi bez edycji).

### Krok 2 — klient OSM (`src/features/map-sticker/area/`)
- `endpoints.ts` — adresy, kolejność zapasowa.
- `overpass.ts` — budowa zapytania (§4.2), wysyłka z przełączaniem adresów, parser ze znacznikami.
- `nominatim.ts` — `lookup` bez geometrii (bboxy) i z geometrią; kolejka z odstępem ≥1 s; `accept-language`
  z języka interfejsu (nazwy do listy).
- `choose.ts` — wybór poziomu (§4.3), czysta funkcja.
- `build.ts` — GeoJSON → `StickerArea` (§4.4), czysta funkcja.
- `resolveArea(points, lo, hi, areaLevel, signal): Promise<StickerArea>` — skleja powyższe.

### Krok 3 — stan i hook
- Akcja w `elementsSlice.ts`: `setStickerArea(id, area)` — dopisuje/zastępuje wpis po `key`, przycina do 10.
  **Nie jako krok historii** (to cache, nie edycja użytkownika) — sprawdzić, jak `commit` odróżnia zmiany
  bez historii, i użyć tego samego mechanizmu.
- `useCountryRings.ts` → `useAreaRings(sticker, points, lo, hi, shape)`:
  - `country` → jak dziś,
  - `region` → wpis z `sticker.areas` o pasującym `key`; brak → `resolveArea` → `setStickerArea`.
  - zwraca `{ rings, borders, status: 'ready' | 'loading' | 'error', area }`.
  - wyścig: flaga `live` + `AbortController` jak dziś; zmiana `areaLevel` nie może pokazać starego wyniku.

### Krok 4 — layout i węzeł
- `layout.ts`: `countryRings` → `areaRings` (zmiana nazwy) + `innerBorders: LonLat[][] | null` → wyjście
  `innerBorders: number[][]` rzutowane tym samym `fit`; w `window` przycięte do pudełka. Nie wpływają na
  dopasowanie.
- `MapStickerNode.tsx` ~l. 63–74: nowy hook dla `country` i `region`. Gdy `regionBorders` → Konva `Line`
  dla każdej granicy: kolor konturu wyglądu (`STICKER_INK` / `palette.label`), ok. połowa grubości konturu
  (minimum dla wyglądów z `contourShare: 0`), `dash` proporcjonalny do `W`, `lineCap: 'round'`, nad lądem,
  pod trasą.
- Podczas `loading`: pokazać okolicę trasy (bez migania pustką), po `ready` podmienić.

### Krok 5 — eksport
Eksport (`components/ExportDialog.tsx`, `utils/exportImage.ts`) musi przed renderem mieć obrysy dla każdego
eksportowanego zakresu (cała trasa i każdy dzień przy eksporcie „dni osobno”). Dodać `ensureStickerAreas()`
wołane i oczekiwane przed eksportem — tam, gdzie eksport już czeka na kafelki mapy. Przy błędzie: eksport
idzie z fallbackiem + ostrzeżenie w oknie eksportu.

### Krok 6 — panel
`MapStickerFields.tsx`:
- opcja `{ value: 'region', label: t('mapSticker.shapes.region') }` aktywna, usunąć filtr `v !== 'region'`;
- pod spodem (jak „Ramka” dla `window`) lista **„Obszar”**: „Auto (Majorka)” + poziomy z `area.levels`
  opisane nazwami, np. „Palma · Majorka · Baleary · Hiszpania” — użytkownik wybiera po nazwie, nie po numerze
  poziomu. Kolejność: od najmniejszego.
- przełącznik **„Granice regionów”** — gdy wybrany poziom ma ≥2 obszary;
- stan `loading` (spinner przy liście), `error` (komunikat + „Spróbuj ponownie”);
- i18n (`pl.ts`, `en.ts`): `shapes.region`, usunąć `regionLater`, `area`, `areaAuto`, `regionBorders`,
  `areaLoading`, `areaError`, `areaRetry`. Słowa „wyspa”/„archipelag” do opisów poziomów `place:*`.

## 7. Testy (bez sieci)

Nagrać raz prawdziwe odpowiedzi Overpass i Nominatim dla 4 tras (Palma spacer, objazd Majorki, prom
Barcelona–Palma, Tatry) i zapisać jako **fixtures testowe** (`area/__fixtures__/`). To dane do testów, nie
dane aplikacji.

- `sampling.test.ts`: postój 300 punktów + długi odcinek 10 punktów → próbki równo po długości; 1 punkt;
  0 km; pusta trasa.
- `overpass.test.ts`: budowa zapytania (24 punkty, znaczniki), parser przypisuje obszary do właściwych
  próbek, przeliczanie id obszaru na `R…`/`W…`, przełączenie adresu po `429`.
- `choose.test.ts`: przykłady z §4.3 na fixtures; poziom bez pokrycia 90% odpada; >4 obszary odpada;
  `MIN_ROOM` odrzuca obszar ciaśniejszy niż trasa; brak ważnego poziomu → `null`.
- `build.test.ts`: dwa sąsiednie obszary → jeden obrys + jedna linia granicy wspólnej (bez wybrzeża i bez
  granic z obszarami spoza wyboru); limit 4000 punktów; `place:island` → tylko pierścień z trasą.
- `countries.test.ts`, `layout.test.ts`, testy szkicu i trasy schematycznej (po wyciągnięciu `simplify`) —
  bez zmian w oczekiwaniach.
- Test magazynu: `setStickerArea` nie tworzy kroku historii; szablon nie kasuje `areas`; duplikat je kopiuje.

## 8. Pułapki

- Overpass bywa wolny (kilka sekund) i przeciążony — timeout 25 s, przełączanie adresów, jasny stan
  `loading` w panelu.
- `is_in` zwraca też obszary, w których punkt leży „technicznie” (np. wody terytorialne w granicy gminy) —
  trasa wzdłuż wybrzeża jest OK; trasa po morzu (prom) daje próbki bez wyspy → pokrycie wyspy <90% → wyspa
  nie wygrywa, to zamierzone.
- Granice administracyjne części krajów obejmują morze (np. gminy nadmorskie) — obrys może mieć „prostą” linię
  w morzu. Sprawdzić na fixtures; jeśli razi, przyciąć do lądu to osobne zadanie.
- Duże obszary (`admin:4` w Rosji, USA) — `polygon_threshold` rośnie z rozmiarem, limit 4000 punktów.
- Brak `name` w obszarze → pominąć w liście, ale liczyć w pokryciu.
- `areas` w dokumencie zwiększa rozmiar zapisu i historii — limit 10 wpisów i 4000 punktów na wpis.

## 9. Kryteria akceptacji

1. Objazd Majorki, kształt „Region”, Auto → gładki obrys samej Majorki. Lista „Obszar” pokazuje m.in.
   Majorkę i Baleary; wybór Balearów → wszystkie wyspy archipelagu w obrysie.
2. Spacer po Palmie → Auto wybiera obszar miasta/gminy, nie całą wyspę.
3. Trasa przez granicę dwóch województw (mniej więcej po równo) → oba w jednym obrysie; „Granice regionów”
   → przerywana linia tylko na granicy między nimi.
4. Trasa z długim postojem w Krakowie i szybkim przejazdem przez Śląsk (≥5% km) → Śląsk w obrysie.
5. Po pobraniu: odświeżenie strony bez sieci → naklejka ma ten sam obrys (z dokumentu).
6. Błąd usług → naklejka pokazuje kraj albo okolicę trasy, panel pokazuje komunikat i „Spróbuj ponownie”,
   konsola bez nieobsłużonych błędów.
7. Eksport „każdy dzień osobno” → każdy plik z obrysem dla swojego dnia.
8. Stare projekty otwierają się bez zmian wyglądu; szablony nie kopiują obrysów.
9. W repozytorium nie ma plików z granicami regionów ani list krajów.
10. `npm run typecheck`, `npm test`, `npm run lint` — zielone.
