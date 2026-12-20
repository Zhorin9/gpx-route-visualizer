# Plan: napis wypełniony zdjęciem

Sugestia: Opus · medium (jasny zakres; jedyne ryzyko to tekst na krzywej).

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Stan odniesienia: `main`, `f0790fe`. Nowa gałąź `feature/napis-ze-zdjeciem`. Bez commitu ani PR, dopóki właściciel nie poprosi.

---

## 1. Cel

Dowolny tekst na grafice (najczęściej nagłówek: „TATRY”, „ISLANDIA”) może być wypełniony **zdjęciem** zamiast koloru:
przez litery widać fotografię. Klasyczny wygląd pocztówki „Pozdrowienia z…”, tylko z własnym zdjęciem.

Bez ML i bez nowych zależności: Konva umie wypełnić `Text` wzorem z obrazka (`fillPatternImage`).

## 2. Co już istnieje (użyj tego)

- `TextNode` w `src/types.ts` (ok. linii 107): kontur (`outlineEnabled`), twardy cień (`hardShadow`), krzywa (`warp`), naklejka (`badge`).
- Rysowanie w `src/components/EditableText.tsx`: kontur i twardy cień to osobne kopie `Text` **pod** głównym napisem
  (linie ok. 137–165). Główny napis ma `fill={color}` (ok. linii 162–165). Tekst na krzywej idzie przez `WarpedText.tsx`.
- Zdjęcia: `Photo.image` to `HTMLCanvasElement` (do 4096 px, `MAX_SIDE` w `src/utils/image.ts`), czyli gotowe źródło wzoru.
- Wybór zdjęcia: `src/components/PhotoPicker.tsx`.
- Eksport idzie ze sceny Konvy (`src/core/export/frameSource.ts`, `stageHandle`), więc plik = podgląd.
- Przykład wzoru na scenie: `fillPatternImage` w `src/components/BackgroundLayer.tsx:70`.

## 3. Decyzje

| Temat | Decyzja |
|---|---|
| Model | `TextNode.photoFill?: { photoId: number; zoom: number; x: number; y: number }`. `x`, `y` to punkt zdjęcia (0–1) w środku napisu; `zoom` ≥ 1 (1 = zdjęcie pokrywa ramkę napisu). Brak pola = kolor jak dziś. |
| Dopasowanie | Zdjęcie **pokrywa** prostokąt napisu (jak `crop: 'fill'`), skalowane względem szerokości i wysokości tekstu, nie całego slajdu. Zmiana rozmiaru czcionki nie przesuwa kadru. |
| Kontur i cień | Zostają i działają jak dziś (rysują się pod spodem). Przy włączeniu zdjęcia **proponuj** kontur, jeśli jest wyłączony: podpowiedź „Kontur pomaga, gdy zdjęcie jest jasne jak tło”. Nic nie włączaj samoczynnie. |
| Kolor | `color` zostaje w węźle: to kolor zapasowy, gdy zdjęcia nie ma (usunięte z projektu). |
| Zdjęcie brakujące | `missing` (sama miniatura po wczytaniu projektu): wypełnij miniaturą, bez ostrzeżenia na grafice. Zdjęcie usunięte z puli: wróć do koloru, a `photoFill` zostaw (może wrócić). |
| Tekst na krzywej | W v1. `WarpedText.tsx` to jeden `Shape` rysujący litery na canvasie 2D: jeden `CanvasPattern` na zdjęcie (`useMemo`), dla każdej litery `pattern.setTransform` z odwrotnością jej transformacji, żeby zdjęcie szło ciągle przez napis. Wyłącz tylko, jeśli w przeglądarce wyjdzie nierówno. |
| Kadrowanie | **Ramka na miniaturze** w panelu (zatwierdzone 2026-12-20): przeciągasz ramkę, reszta zdjęcia przyciemniona, napis zmienia się na żywo. Bez suwaków „Kadr poziomo / pionowo” i bez Alt + przeciąganie na grafice. |
| Domyślne zdjęcie | Pierwsze zdjęcie z puli, które nie jest tłem slajdu, na którym stoi napis; gdy innego nie ma — to samo. Domyślny kadr: `x` 0.5, `y` 0.6 (struktura zwykle poniżej połowy kadru), `zoom` 1. |
| Cienkie litery | Podpowiedź „Pogrub napis” przy cienkiej czcionce lub małym rozmiarze. Nic nie zmieniaj samoczynnie. |
| Motyw naklejki | Zdjęcie wygrywa z kolorem z `useStickerColor` (wybrane świadomie). |
| Mieszanie z tłem | Tło slajdu (zdjęcie, mapa, kolor) i zdjęcie w napisie są niezależne; może to być też to samo zdjęcie w innym kadrze. |
| Naklejka (`badge`) | Działa bez zmian: kształt pod spodem, napis ze zdjęciem na nim. |
| Wideo | `typing` działa sam (to ten sam `Text`). Nic nie zmieniaj w animacji. |

## 4. Kroki

1. **Typy:** `photoFill` w `TextNode` (`src/types.ts`) z komentarzem w stylu pliku. Sprawdź, czy zapis projektu
   (`src/features/session/`) serializuje `TextNode` w całości; jeśli tak, nic więcej. Sprawdź, czy usunięcie zdjęcia
   z puli czyści inne odwołania do `photoId` (sloty) — `photoFill` ma zostać, nie wolno go kasować.
2. **Geometria (czysta funkcja):** nowy `src/utils/photoFill.ts`:
   `photoFillPattern(box: {w,h}, img: {w,h}, fill) → { scaleX, scaleY, offsetX, offsetY }` dla
   `fillPatternScale` / `fillPatternOffset` Konvy. Skala = `max(box.w/img.w, box.h/img.h) * zoom`; przesunięcie tak,
   by punkt `(x, y)` zdjęcia trafił w środek pudełka, z dociśnięciem do krawędzi (bez pustych pasów).
3. **Rysowanie:** w `EditableText.tsx` główny `Text`: gdy `photoFill` i zdjęcie jest — `fillPatternImage`,
   `fillPatternRepeat="no-repeat"`, parametry z kroku 2; pudełko z wymiarów zmierzonych węzła (`shapeRef`, już jest).
   Pozostałe kopie (kontur, cień) bez zmian. Dla `WarpedText.tsx`: wzór `CanvasPattern` w ostatnim przebiegu `paint`,
   z `setTransform` odwracającym `translate/rotate/scale` litery (patrz Decyzje). Sprawdź wizualnie na łuku i fali.
4. **Panel:** `src/components/panel/TextEditor.tsx`: segment „Wypełnienie: Kolor / Zdjęcie”. Dla „Zdjęcie”: miniatura
   wybranego zdjęcia z **ramką kadru** (przeciąganie myszą i palcem, pointer events; poza ramką przyciemnienie),
   przycisk „Zmień” (PhotoPicker), suwak „Przybliżenie” (1–3), podpowiedzi o konturze i pogrubieniu.
   Domyślne zdjęcie i kadr wg Decyzji; bez zdjęć w projekcie segment nieaktywny z podpowiedzią „Dodaj zdjęcia w Media”.
   Zmiany jako jeden krok cofania na przeciągnięcie ramki lub suwaka (wzorzec `commit` w sklepie).
   Rozmiar ramki = pudełko napisu / skala wzoru (funkcja z kroku 2, odwrotnie); ramka dociśnięta do krawędzi zdjęcia.
5. *(Usunięte: przeciąganie kadru na grafice zastępuje ramka na miniaturze.)*
6. **i18n:** klucze `textEditor.fill*` w `pl.ts` i `en.ts`.
7. **Szablon tekstu (później, nie w v1):** jeśli `src/utils/templates.ts` ma gotowe rodzaje tekstu („Text Kinds and Templates”
   w grafie), dodaj „Napis ze zdjęciem”: nagłówek, wersaliki, duży, `photoFill` z pierwszym zdjęciem, twardy cień.

## 5. Testy

- `photoFill.test.ts`: pokrycie przy różnych proporcjach, punkt `(x,y)` w środku, dociśnięcie przy krawędziach, `zoom`.
- Test sklepu: usunięcie zdjęcia nie kasuje `photoFill`; rysowanie wraca do `color`.

## 6. Kryteria akceptacji

- Nagłówek „TATRY” ze zdjęciem gór, 4:5 → eksport PNG wygląda jak podgląd, zdjęcie ostre przy 2×.
- Zmiana formatu na 9:16 i 1:1: kadr w literach się nie rozjeżdża.
- Kontur i twardy cień nadal działają z wypełnieniem zdjęciem.
- Zapis i wczytanie projektu zachowuje wypełnienie.

## Styk z innymi planami

- `PLAN-liczba-bohater.md`: liczba rysowana jest na canvasie slajdu danych, nie jako `TextNode`, więc v1 jej nie obejmuje.
  Jeśli właściciel będzie chciał „liczby ze zdjęciem”, użyj funkcji z kroku 2 jako `createPattern` w 2D.
