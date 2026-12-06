# Plan: nowe style mapy (vintage, blueprint, nocny, minimalny tusz)

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `fix/font-picker-groups`, `7ed858c`.

---

## 1. Cel

Do listy stylów mapy dochodzą 4 nowe style o wyraźnym charakterze, gotowe pod posty:

| Id | Wygląd |
|---|---|
| `vintage` | Papier w kolorze kości słoniowej / sepii, brązowy tusz, woda w szaro-zielonym kolorze, delikatne cieniowanie terenu, napisy szeryfowe, ziarno. |
| `blueprint` | Niebieskie tło (#1d4e89), wszystko w bieli lub błękicie cienką linią, bez wypełnień terenu, napisy w mono. |
| `night` | Granat lub czerń, drogi jako świecące linie (bursztyn), woda prawie czarna, napisy minimalne. |
| `ink` | Biel, tylko woda, główne drogi i granice czarnym tuszem, bez etykiet: minimalistyczne tło pod trasę. |

## 2. Co już istnieje

- `src/features/map/model/styles.ts`: `MAP_STYLES: MapStyleDef[]` (`positron`, `liberty`, `bright`, `dark`,
  `fiord`, `satellite`), `url` jako URL stylu OpenFreeMap albo `StyleJson`, `tone`, `credit`, `terms`, `swatch`.
- **Przemalowanie palety:** `paletteFrom(gradient, textColor)` → `MapPalette { land, water, green, road, label }`.
  Znajdź, gdzie paleta jest nakładana na warstwy stylu (prawdopodobnie `src/features/map/maplibre.ts`), bo
  to jest mechanizm, którego użyjesz.
- Cieniowanie terenu: Terrarium (`TERRARIUM`, `HILLSHADE_CREDIT` w `styles.ts`).
- Nastroje mapy: `src/features/map/model/mood.ts` (`MOODS`: krycie, winieta, sepia, ziarno, rozmycie).
  Vintage = styl + nastrój „film”, ale styl ma działać sam, bez wymuszania nastroju.
- Mapa szkicowa (`src/features/map/sketch/`) to osobny mechanizm. Nie ruszaj go.
- Panel wyboru: `src/features/map/panel/MapPage.tsx` / `MapPanel.tsx` (swatche z `swatch`).

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Źródło kafli | Te same wektory OpenFreeMap (`openmaptiles`). Brak nowych dostawców i kluczy, a credit OFM bez zmian. |
| Realizacja | Styl = **bazowy URL OFM + transformacja warstw** (funkcja `(style: StyleJson) => StyleJson`), a nie ręcznie pisany pełny JSON. Transformacja ustawia kolory i grubości po `id`/`source-layer` warstw, ukrywa zbędne warstwy (np. POI, budynki) i podmienia `text-font`. Dodaj do `MapStyleDef` opcjonalne `transform?: (s: StyleJson) => StyleJson`. |
| Fonty etykiet | Glyphy muszą istnieć na serwerze OFM. Sprawdź dostępne fontstacki w stylu bazowym (`glyphs`) i użyj tylko dostępnych (np. „Noto Sans Regular/Bold/Italic”). Etykiety szeryfowe: jeśli niedostępne, vintage używa italic. |
| Paleta użytkownika | Nowe style mają stałą paletę (charakter), więc `paletteFrom` ich nie przemalowuje. Oznacz to w `MapStyleDef` (`fixedPalette: true`) i ukryj w panelu kontrolki palety dla nich. |
| Teren | `vintage`: hillshade włączony domyślnie, w kolorach sepii. Reszta bez. |
| Tone | `vintage` / `ink`: `light`. `blueprint` / `night`: `dark` (wpływa na domyślny kolor tekstu i trasy). |

## 4. Kroki

1. Wczytaj bazowy styl OFM (`liberty` jest najbogatszy) i wypisz `id` + `type` + `source-layer` warstw.
   Zapisz listę w komentarzu w nowym pliku `src/features/map/model/styleTransforms.ts`.
2. W tym pliku: helpery `recolor(layer, paint)`, `hide(ids)`, `setFont(stack)` i 4 transformacje.
3. `styles.ts`: 4 nowe wpisy w `MAP_STYLES` (url bazowy + `transform`, `swatch`, `tone`, `credit` = OFM).
4. Tam, gdzie styl jest ładowany do MapLibre (`maplibre.ts`), zastosuj `transform` po pobraniu JSON stylu
   (`fetch` → transform → `map.setStyle(obj)`). Cache przetworzonego stylu per id.
5. Panel: nowe swatche. Przy `fixedPalette` ukryj kontrolki palety.
6. i18n: `map.styles.vintage|blueprint|night|ink` w `pl.ts` i `en.ts`.
7. Szablony stylu (`utils/templates.ts`) mogą wskazywać nowe style. Dodaj jeden szablon „Blueprint” jako
   przykład, ale tylko jeśli właściciel się zgodzi (zapytaj).

## 5. Testy
- `styleTransforms.test.ts`: na małym fikcyjnym stylu (kilka warstw) transformacja ukrywa, przemalowuje i nie
  rzuca dla brakujących warstw (OFM może zmienić style, więc kod ma być odporny).
- Ręcznie: każdy styl w 4:5 i 9:16, zoom miasta i zoom gór, eksport 2×.

## 6. Kryteria akceptacji
- 4 nowe style widoczne w panelu, każdy rozpoznawalny na miniaturze.
- Eksport = podgląd, credit mapy obecny.
- Brak sieci → ten sam fallback co dla obecnych stylów.

## Styk z innymi planami
- `PLAN-plakat-druk.md`: plakat w stylu vintage lub blueprint to naturalne połączenie, ale bez zależności w kodzie.
- Wspólne: `i18n/*.ts`.
