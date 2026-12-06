# Plan: plakat do druku (A4/A3/A2, 300 DPI)

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `fix/font-picker-groups`, `7ed858c`.

---

## 1. Cel

Ten sam projekt eksportowany jako **plakat do druku**: pionowy format serii A (1 : √2), rozdzielczość do
druku 300 DPI, opcjonalny spad, plik PNG/JPG z zapisanym DPI oraz PDF. Typowe zastosowanie: trasa, profil,
statystyki i tytuł na ścianie, pamiątka z wyprawy albo prezent.

## 2. Kluczowe ustalenie: format to nowy `AspectKey`

Formaty są zdefiniowane w `src/core/formats/registry.ts` (`FORMATS: Record<AspectKey, FormatDef>`) i
`AspectKey = '9:16' | '4:5' | '1:1' | '16:9'` (`src/types.ts`). Układ elementów przelicza się między
formatami strategią (`stretchLayout` / `columnLayout` w `layouts.ts`) z formatu źródłowego `SOURCE_ASPECT = '4:5'`
(`src/utils/reflow.ts`), a ręczne przesunięcia żyją w `layoutOverrides[aspectKey]`.

**Decyzja:** nowy format `'A'` (etykieta „Plakat A”), pionowy, w pikselach ramki **1080 × 1527**
(1080·√2), `carousel: false`, `safeZone: null`, `columns: null`, `layout: stretchLayout`. Rozmiar papieru
(A4/A3/A2) i DPI wybiera się dopiero w eksporcie, jako skala.

| Papier | 300 DPI (px) | Skala względem 1080 |
|---|---|---|
| A4 | 2480 × 3508 | 2,296 |
| A3 | 3508 × 4961 | 3,248 |
| A2 | 4961 × 7016 | 4,594 |

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Karuzela | Plakat = jeden slajd (pierwszy, jak 16:9). |
| Spad | Opcja „Spad 3 mm” powiększa płótno o 3 mm z każdej strony, a tło lub mapa wychodzi na spad. Etap 1: tło i mapa po prostu rozciągnięte na spad. Linie cięcia nie są rysowane. |
| PDF | Etap 1: PNG/JPG z DPI w metadanych (PNG: chunk `pHYs`, JPG: JFIF density). Etap 2: PDF z jednym obrazem w rozmiarze papieru (mała biblioteka np. `pdf-lib`, licencja MIT, ładowana leniwie). |
| Limity przeglądarki | Safari ma limit płótna ~16,7 Mpx. A2 (34,8 Mpx) przekracza go, a A3 (17,4 Mpx) jest na granicy. Wykryj limit (próba alokacji) i: renderuj w kafelkach (stage `toCanvas` z `x/y/width/height` po pasach, sklejanie do bloba strumieniowo nie jest możliwe dla PNG). Etap 1: zablokuj niedostępne rozmiary z wyjaśnieniem. Etap 2: kafelkowanie + PDF z wieloma obrazami. |
| Mapa w wysokiej rozdzielczości | **Do zbadania w kroku 1.** Sprawdź, jak dziś eksport 2× pozyskuje mapę (`src/core/export/frameSource.ts`, `features/map/canvas/MapUnderlay.tsx`, `features/video-export/` ma eksport 4K). Jeśli mapa jest renderowana przez MapLibre w rozdzielczości podglądu i skalowana, to przy 4,6× będzie rozmyta. Wtedy trzeba renderować MapLibre offscreen z `pixelRatio` = skala (limit `maxTextureSize`) albo w kafelkach. |
| Szkicowa mapa | `features/map/sketch` rysuje na canvasie, więc sprawdź, czy przyjmuje skalę. |
| Credit mapy | Zostaje na plakacie (licencja), w rozmiarze czytelnym po druku (min. ~6 pt). |
| Typografia | Bez zmian, bo wszystko skaluje się wektorowo w Konva. Własne fonty użytkownika: sprawdź, że są załadowane przed renderem (`useFontPreload`). |

## 4. Kroki

1. **Zbadaj eksport map** (patrz decyzje) i zapisz wynik w sekcji 7 tego planu, zanim zaczniesz krok 4.
2. **Format:** `AspectKey` + `FORMATS['A']` + `FORMAT_ORDER` + i18n (`formats.poster*`). Przejdź `tsc` i popraw
   wszystkie miejsca, które wyczerpująco obsługują `AspectKey` (switch'e, rekordy, przełącznik formatów
   w `CanvasArea.tsx` / `CenterViewSwitch.tsx`, `ExportDialog.tsx`). Domyślne pozycje: `defaultTitlePlace`,
   `defaultStatsY` działają proporcjonalnie, więc tylko je zweryfikuj.
3. **Reflow:** test w `src/utils/reflow.test.ts`: projekt 4:5 → 'A' zachowuje kolejność i proporcje elementów.
4. **Eksport:** w `ExportDialog.tsx` dla formatu 'A' zamiast skali 1×/2× wybór papieru A4/A3/A2 + JPG/PNG +
   spad. Render przez `stageHandle` (`src/utils/exportImage.ts`) z `pixelRatio = skala`. Dopisz DPI do pliku
   (`src/utils/dpi.ts`: wstawianie `pHYs` do PNG i gęstości do JPG, z testem na bajtach).
5. **Mapa w wysokiej rozdzielczości** według ustaleń z kroku 1.
6. **Limity:** wykrycie maksymalnego płótna i blokada rozmiarów z komunikatem.
7. **Etap 2 (osobny PR):** PDF, kafelkowanie dla A2.

## 5. Pułapki
- `layoutOverrides` jest per format, więc nowy format startuje bez nadpisań. To dobrze, ale sprawdź UI
  „zresetuj układ”.
- Funkcje z `safeZone` (strefy Instagrama) nie dotyczą plakatu: `safeZone: null`.
- Wideo (`video-export`) dla formatu 'A' wyłącz albo ukryj.
- Wydajność podglądu: format 1080×1527 jest bliski 9:16, więc nie powinno być problemu.

## 6. Kryteria akceptacji
- Projekt z GPX → format „Plakat A” → eksport A3 300 DPI → plik 3508×4961, DPI = 300 w metadanych,
  mapa i trasa ostre przy 100% powiększenia, credit czytelny.
- Na Safari A2 jest zablokowane z wyjaśnieniem (etap 1).
- Pozostałe formaty działają bez zmian (testy `reflow`, `layouts`).

## 7. Wynik badania eksportu mapy
_(uzupełnia wykonawca w kroku 1)_

## Styk z innymi planami
- **Największy zasięg zmian ze wszystkich planów** (nowy `AspectKey` dotyka wielu plików). Rób go
  **na końcu** albo wtedy, gdy nic innego nie jest w toku, bo inaczej będą konflikty w `types.ts`,
  `ExportDialog.tsx` i rejestrze formatów.
- `PLAN-style-mapy.md`: niezależny, ale warto przetestować style na plakacie.
