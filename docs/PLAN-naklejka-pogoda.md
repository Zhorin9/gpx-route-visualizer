# Plan: naklejka z pogodą z dnia trasy

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `fix/font-picker-groups`, `7ed858c`.

---

## 1. Cel

Nowy element na grafice, **naklejka pogody**:

- `☀ 24°C · wiatr 30 km/h w twarz`
- `🌧 11°C · 6 mm deszczu`
- wariant opisowy: `Pogoda: idealna. Wiatr: przeciwny. Nastrój: bojowy.`

Dane z **Open-Meteo** (darmowe, bez klucza) dla miejsca i czasu trasy. Wiatr policzony **względem kierunku
jazdy** (w twarz, w plecy, z boku), bo to najlepszy materiał na podpis.

## 2. Co już istnieje (wzorce)

- Element na płótnie: `registerCanvasElement` (`src/core/canvas/registry.ts`). Najprostszy wzór to
  `src/features/stamp/` (index, model, Node, Fields), a bogatszy `src/features/chat-sticker/`.
- Czas startu z GPX: `selectStartTime` w `src/features/stamp/model.ts`.
- Ikony pogody: kategoria `weather` w `src/components/place/icons.ts` (`sun`, `cloud`, `rain`, `storm`, `wind`, …).
  Rysowanie ikon: `src/components/place/IconSvg.tsx` / `IconGlyph.tsx`.
- Kolor naklejki: `useStickerColor` (`src/store/selectors.ts`), jak w `StampNode`.
- Komunikaty sieciowe i fallback offline: sprawdź, jak robi to `map-sticker/region` (pobieranie z OSM).

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Źródło | `https://archive-api.open-meteo.com/v1/archive` dla dat starszych niż ~5 dni, a dla nowszych `https://api.open-meteo.com/v1/forecast` z `past_days`. Parametry godzinowe: `temperature_2m, precipitation, weather_code, wind_speed_10m, wind_direction_10m, wind_gusts_10m`. `timezone=auto`. |
| Prywatność | Wysyłane są tylko współrzędne zaokrąglone do 2 miejsc (~1 km) i data. Dopisz Open-Meteo do listy usług zewnętrznych w `PRODUCT.md` (sekcja „No account, no own server”) i w notce o danych, jeśli taka jest w UI. |
| Miejsce i czas | Aktywność: punkt środkowy trasy i godziny od startu do końca (średnia temperatura, max wiatru, suma opadów). Podróż: pierwszy przystanek i data z planera, jeśli jest. Same zdjęcia: EXIF pierwszego zdjęcia z `geo`. Bez danych → tryb ręczny. |
| Wiatr względny | Dla każdej godziny bierz kierunek jazdy z odcinka trasy przejechanego w tej godzinie (wzory w `src/core/route/geometry.ts` / `utils/geometry.ts`). Kąt między kierunkiem jazdy a kierunkiem, *z którego* wieje: ≤45° → „w twarz”, ≥135° → „w plecy”, pomiędzy → „z boku”. Wynik ważony czasem. Czysta funkcja z testem. |
| Edycja | Każde pole da się nadpisać ręcznie (temperatura, opis, wiatr). Offline i przy błędzie API naklejka działa od razu w trybie ręcznym. |
| Warianty | `chip` (ikona + liczby w jednej linii), `card` (mała karta: ikona, temp, wiatr, opady), `note` (zdanie opisowe z i18n, losowane z kilku wariantów zależnie od warunków). |
| Jednostki | Szanuj ustawienia jednostek (`src/core/units.ts`): °C/°F, km/h/mph. |
| Cache | W pamięci, klucz: zaokrąglone współrzędne + zakres dat. Bez `localStorage`. |

## 4. Kroki

1. `src/features/weather/api.ts`: budowanie URL, `fetch` z `AbortController` i timeoutem, parsowanie do
   `HourlyWeather[]`. Test z zapisaną odpowiedzią JSON (fixture).
2. `src/features/weather/model.ts`: `summarize(hours, route)` → `{ tempC, windKmh, gustKmh, windRel, precipMm, code }`,
   mapowanie `weather_code` (WMO) → ikona + opis, `windRelative()`. Testy.
3. Store: stan naklejki (wariant, nadpisania ręczne, widoczność) w stylu `stamp` (`s.stamp`, `setStamp`).
   Sprawdź, gdzie stamp trzyma stan (`src/store/slices/elementsSlice.ts`?), i zrób to samo.
   Wynik z sieci **poza** historią undo.
4. `WeatherNode.tsx`: rendering Konva wewnątrz `DraggableElement`, ikona z `IconSvg`, czcionka z
   `statsStyle.fontFamily` (jak `StampNode`). Domyślne miejsce: pod nagłówkiem statystyk, z dala od stempla
   i poza `safeZone`.
5. `WeatherFields.tsx`: wariant, pola ręczne, „Odśwież z Open-Meteo”, status (ładowanie / offline / błąd).
6. `index.tsx` z `registerWeather()` (order w okolicy stempla, czyli 80–85) + wpis w `src/features/register.ts`.
7. i18n `weather.*`: opisy kodów WMO (pogrupowane, ok. 10 kategorii), zdania wariantu `note`, etykiety wiatru.

## 5. Pułapki
- GPX bez czasów: brak godzin → tylko data z nazwy lub metadanych, ewentualnie tryb ręczny. Nie zgaduj.
- Strefa czasowa: czasy GPX są w UTC, a Open-Meteo z `timezone=auto` zwraca czas lokalny. Porównuj w UTC
  (`timeformat=unixtime`).
- Trasa wielodniowa: weź pierwszy dzień albo daj wybór dnia (etap 2).

## 6. Kryteria akceptacji
- `sample.gpx` → naklejka pokazuje realną pogodę z dnia trasy, a wiatr względny zgadza się z ręcznym
  sprawdzeniem na 1 godzinie.
- Bez sieci → naklejka w trybie ręcznym, bez wyjątku w konsoli.
- Eksport = podgląd.

## Styk z innymi planami
- `PLAN-paragon.md` może pokazać linię pogody. Wystaw z `model.ts` selektor `useWeatherSummary()`.
- Wspólne pliki: `register.ts`, `i18n/*.ts`, `PRODUCT.md`.
