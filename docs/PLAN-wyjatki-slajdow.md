# Plan: wyjątki stylu na slajdach ze zdjęciami, duplikowanie tekstów i naklejek, JPG domyślnie

Dokument dla wykonawcy (innego modelu / dewelopera). Zawiera kontekst, decyzje już podjęte z właścicielem
produktu, model danych, kroki z dokładnymi plikami i liniami, pułapki, testy i kryteria akceptacji.
Pracuj krok po kroku, po każdym kroku `npm run typecheck` i `npm test`.

Numery linii odnoszą się do stanu gałęzi `readmeUpdate` (commit `f30fccc`). Mogą się przesunąć — szukaj po
podanym fragmencie kodu.

---

## 1. Problem i cel

W karuzeli typu „slajdy” (`carouselKind === 'slides'`, więcej niż jeden slajd) wszystkie slajdy ze zdjęciami
dzielą jeden obiekt `collage: CollageStyle` (`src/types.ts:528`): tło, ramkę, odstęp i margines. Nie da się
dać slajdowi 2 ciemnego tła, a slajdowi 3 jasnego, ani wyłączyć ramki tylko na jednym slajdzie.

Zakładka **Styl → Ten slajd** (`src/components/panel/SlideStylePage.tsx`) już istnieje, ale dla slajdów ze
zdjęciami i dla slajdu pierwszego pokazuje wyłącznie podpowiedź (wczesny `return` w linii ~32). Pola ma tylko
dla slajdów serii typu Profil / Podsumowanie (`slide.background`, `slide.ownLook`).

Cel:

1. Slajd ze zdjęciami może mieć **wyjątek** (nadpisanie) dla: **tła**, **ramki**, **odstępu i marginesu**.
   Brak wyjątku = slajd bierze wspólne ustawienia jak dziś.
2. **Duplikowanie** tekstów i naklejek (ikony, plakietki — to też `TextNode`) — przycisk obok kosza + Ctrl+D.
3. **Domyślny format eksportu obrazu: JPG** (PNG wymuszony tylko, gdy coś jest przezroczyste).

## 2. Decyzje podjęte (nie zmieniaj bez pytania)

| Temat | Decyzja |
|---|---|
| Model danych | Opcjonalne pole nadpisania **w obiekcie `Slide`**, NIE osobna tablica obok `slides`. Pole jedzie razem ze slajdem przy duplikowaniu / przenoszeniu / usuwaniu / `parkedSlides` / undo. Stare projekty działają bez migracji. |
| Zakres wyjątku | Tło, ramka, odstęp (`gap`), margines (`margin`). **Dopasowanie (`fit`) zostaje wspólne.** |
| Mapa w tle | Mapa (`bgKind === 'map'`) zostaje **wspólna** dla całego pasa. Wyjątek tła może być tylko: przezroczyste / kolor / gradient. Gdy wspólne tło to mapa, opcji „Przezroczyste” w wyjątku nie pokazujemy (mapa leży pod sceną i i tak by prześwitywała). |
| Kontrast tekstu | Kolor tekstu jest globalny. W etapie 1 **tylko ostrzeżenie** w panelu, gdy kontrast tekstu do tła wyjątku jest słaby. Żadnego auto‑przełączania kolorów dla wyjątku. |
| Szablony | Zastosowanie szablonu **czyści wyjątki** w częściach, które szablon ustawia (szczegóły w kroku 6). Undo przywraca. |
| Gdzie UI | W istniejącej zakładce **Styl → Ten slajd**. Zakładki Styl → Tło i Media → Odstępy zostają wspólne, dostają tylko informację „N slajdów ma własne …”. |
| Duplikat tekstu/naklejki | Kopia przesunięta o **+24 px w prawo i w dół**, na tym samym slajdzie, **od razu zaznaczona**. |
| Eksport | Domyślnie **JPG**. PNG wymuszony, gdy którykolwiek eksportowany slajd ma przezroczyste tło. |
| Panorama | `carouselKind === 'panorama'` — wyjątki nie mają zastosowania (jedno zdjęcie na cały pas). UI wyjątków ukryte, resolver ignoruje wyjątki. |

## 3. Słownik i mapa kodu

- **Pas (ribbon)** — wszystkie slajdy są rysowane na jednym płótnie Konva o szerokości `w * slides.length`;
  slajd `i` zajmuje zakres `x ∈ [i*w, (i+1)*w)`. Eksport tnie pas na pliki.
- **Slajd ze zdjęciami** — `slotCount(slide) > 0` (`src/utils/layouts.ts`). Slajdy Profil/Podsumowanie mają
  `slotCount === 0` i własny mechanizm tła (`slide.background: SlideBackground`, rysowane w `SeriesLayer` /
  `src/utils/drawSlide.ts`). **Nie mieszaj tych dwóch modeli** — `SlideBackground` (`source: 'style'|'color'|'photo'`)
  zostaje bez zmian.
- **Geometria slotów** — `computeSlots(def, W, H, gap, margin)` (`src/utils/layouts.ts:80`). Z niej korzysta
  rysowanie, trafianie kursorem, kadrowanie, toolbar slotu. Wszystkie te miejsca muszą dostać `gap/margin`
  konkretnego slajdu — inaczej klik trafi w złe zdjęcie.
- **Historia** — `commit(key, update)` (`src/store/history.ts:92`); kolejne commity z tym samym `key` w krótkim
  czasie scalają się w jeden krok cofania. Klucz musi zawierać indeks slajdu.

Miejsca czytające `collage` dla konkretnego slajdu (do przepięcia):

| Plik | Co robi | Zmiana |
|---|---|---|
| `src/components/BackgroundLayer.tsx` | tło całego pasa | tło per zakres slajdów (krok 4) |
| `src/components/PhotoLayer.tsx:217-260` | sloty + ramka (`SlotView` dostaje `collage`) | `slideCollage()` + `slideSlots()` |
| `src/components/CanvasStage.tsx:55` | `slotsBySlide` do klikania/upuszczania | `slideSlots()` |
| `src/store/selectors.ts:146-155` `useSlideSlots` | sloty slajdu dla toolbara | `slideSlots()` |
| `src/store/selectors.ts:74-78` `usePhotoBackground` → `photoCoversFrame` | czy zdjęcie zakrywa kadr | per slajd |
| `src/utils/layouts.ts:139` `photoCoversFrame` | j.w. | przyjmuje `collage`, liczy per slajd |
| `src/store/slices/mediaSlice.ts:239-250` `addCaption` | slot + ramka do podpisu | `slideCollage()` + `slideSlots()` |
| `src/store/slices/mediaSlice.ts:183-187` `setLayout` | ustawia `frame.style` wg układu | wyjątek albo wspólne (krok 5) |
| `src/components/SlotToolbar.tsx:16-17` | `fit`, `framed` | `framed` z `slideCollage()` zaznaczonego slajdu |
| `src/store/selectors.ts:99-101` `useHasBackground` | JPG/PNG, szachownica, „jest co eksportować” | rozdzielić (krok 7) |
| `src/components/panel/ExportTab.tsx:133,140,195` | format eksportu | JPG domyślnie (krok 7) |
| `src/store/slices/templatesSlice.ts` | szablony | czyszczenie wyjątków (krok 6) |

Miejsca, które **zostają globalne** (nie ruszaj): `MapUnderlay`, `features/map/*` (`bgKind === 'map'`),
`withContrast` w `mediaSlice.ts:52`, `projectLook` w `utils/series.ts:179`, `saveTemplate`, `VideoExportPanel`,
`PinnedPhoto`, `selectors.ts:37` (roughness szkicu), `modeChange.ts`.

## 4. Model danych

W `src/types.ts` obok `CollageStyle`:

```ts
// Background a photo slide can have instead of the project's; a map stays shared, so it's not an option here.
export type SlideBgKind = Exclude<BackgroundKind, 'map'>

export interface SlideBackgroundOverride {
  bgKind: SlideBgKind
  bgColor: string
  gradient: GradientStyle
}

// A photo slide's exception to the project's collage style; each part absent = the project's value.
export interface SlideCollageOverride {
  background?: SlideBackgroundOverride
  frame?: FrameStyle
  spacing?: { gap: number; margin: number }
}
```

W `interface Slide` (`src/types.ts:462`) dodaj:

```ts
  // Photo slides only: this slide's own background, frame or spacing in place of the project's.
  collageOverride?: SlideCollageOverride
```

Zasady:
- Część wyjątku istnieje albo nie (`background` / `frame` / `spacing`). Włączenie części **kopiuje bieżące
  wspólne wartości** (żeby nic nie „skoczyło”), wyłączenie usuwa część. Gdy wszystkie części znikną — usuń
  całe pole `collageOverride` (`undefined`), żeby porównania i zapis były czyste.
- `spacing` to jedna część dla `gap` i `margin` razem (jeden przełącznik w UI).
- `DocumentState` / `INITIAL_DOCUMENT` (`src/store/document.ts`) **nie wymagają zmian** — `slides` już są w
  dokumencie, więc undo, eksport i podgląd szablonu obejmą nowe pole automatycznie.

## 5. Kroki implementacji

### Krok 1 — resolvery (czyste funkcje) + testy

W `src/utils/layouts.ts` (nie w osobnym pliku — patrz pułapka z cyklem importów w kroku 2, pkt 4):

```ts
import type { CollageStyle, Slide, CarouselKind } from '../types'

// Does this slide take exceptions at all: a photo slide in a series (not a panorama).
export function takesOverride(slide: Slide | undefined, carouselKind: CarouselKind, slideCount: number): boolean

// The project's collage style with this slide's exception laid over it.
// bgKind from the exception replaces the project's, including 'map' → the exception wins only where it is set.
export function slideCollage(collage: CollageStyle, slide: Slide | undefined): CollageStyle

// Slot rectangles of a slide with its own gap/margin.
export function slideSlots(collage: CollageStyle, slide: Slide, W: number, H: number, layoutKey = slide.layoutKey): SlotRect[]

export function hasOverride(slide: Slide | undefined): boolean
```

Szczegóły:
- `slideCollage` zwraca **ten sam obiekt** `collage`, gdy slajd nie ma wyjątku (ważne dla selektorów Zustand
  i memoizacji — nie twórz nowego obiektu bez potrzeby).
- Wynik: `{ ...collage, ...(o.background ?? {}), frame: o.frame ?? collage.frame, gap: o.spacing?.gap ?? collage.gap, margin: o.spacing?.margin ?? collage.margin }`.
  `autoContrast` i `fit` zawsze z `collage`.
- `slideSlots` = `computeSlots(layoutDef(layoutKey), W, H, c.gap, c.margin)` gdzie `c = slideCollage(...)`.
  Parametr `layoutKey` jest potrzebny, bo `PhotoLayer` rysuje podgląd układu z `previewLayoutKey`.
- Panoramy resolver nie musi znać — wywołujący i tak w panoramie używa `ribbonSlot` i nie woła `slideSlots`.
  Ale UI i akcje store muszą panoramę blokować (`takesOverride`).

Testy w `src/utils/layouts.test.ts` (vitest, istniejący plik):
- bez wyjątku → `slideCollage(c, slide) === c` (identyczność referencji),
- tylko `frame` → reszta z `c`,
- `spacing` zmienia wynik `slideSlots` (np. margines 100 → pierwszy slot ma `x >= 100`),
- `background.bgKind = 'transparent'` przy `c.bgKind = 'gradient'` → wynik `transparent`.

### Krok 2 — geometria przez `slideSlots` (6 miejsc)

Zamień każde `computeSlots(..., collage.gap, collage.margin)` na `slideSlots(collage, slide, w, h[, layoutKey])`:

1. `src/components/PhotoLayer.tsx` ~242 — w pętli `slides.map((slide, slideIndex) => …)`:
   `const sc = slideCollage(collage, slide)`; `const slots = slideSlots(collage, slide, w, h, def.key ?? …)`
   (użyj klucza układu, który już jest wyliczany dla podglądu). Do `SlotView` przekaż `collage={sc}` zamiast
   `collage`. Gałąź panoramy (~217) bez zmian.
2. `src/components/CanvasStage.tsx:55` — `slides.map((slide) => (slotCount(slide) ? slideSlots(collage, slide, w, h) : []))`.
3. `src/store/selectors.ts:146` `useSlideSlots(slideIndex)` — zamiast osobnych selektorów `gap`/`margin`
   pobierz `slide` i `collage` (`useShallow` albo dwa selektory) i zwróć `slideSlots(...)`. Uwaga na stabilność:
   wynik `computeSlots` to nowa tablica przy każdym renderze — tak jest już dziś, nie pogarszaj (nie zwracaj
   tablicy z selektora Zustand bez `useShallow`, licz poza selektorem jak obecnie).
4. `src/utils/layouts.ts:139` `photoCoversFrame(slides, kind, W, H, gap, margin)` → zmień sygnaturę na
   `photoCoversFrame(slides, kind, W, H, collage)` i w `covered(slide)` licz `slideSlots(collage, slide, W, H)`.
   Popraw wywołanie w `src/store/selectors.ts:77` i ewentualne testy w `layouts.test.ts`.
   **Uwaga na cykl importów**: `photoCoversFrame` w `layouts.ts` potrzebuje `slideSlots`, a `slideSlots`
   potrzebuje `computeSlots` z `layouts.ts`. Dlatego resolvery z kroku 1 (`takesOverride`, `slideCollage`,
   `slideSlots`, `hasOverride`) umieść **bezpośrednio w `src/utils/layouts.ts`**, nie w osobnym pliku.
   Testy z kroku 1 dopisz wtedy do `src/utils/layouts.test.ts`.
5. `src/store/slices/mediaSlice.ts:242` `addCaption` — `const sc = slideCollage(s.collage, s.slides[slide])`,
   `slot = slideSlots(s.collage, s.slides[slide], w, h)[index]`, `const { frame } = sc`.
6. `src/components/LayoutCells.tsx` — miniatury w pickerze układów dostają stałe `margin={3}` z `MediaTab.tsx:82`.
   **Nie zmieniaj** (to miniatury, nie skala 1:1).

Po tym kroku aplikacja zachowuje się identycznie (nikt jeszcze nie ustawia wyjątków). Sprawdź `npm test`.

### Krok 3 — akcje w store

`src/store/types.ts` — w `MediaSlice` (tam, gdzie `updateCollage`/`updateFrame`/`updateBackground`, ~194-199):

```ts
  // A photo slide's exception: switching a part on copies the project's current values into it.
  setSlideOverride: (index: number, part: keyof SlideCollageOverride, on: boolean) => void
  updateSlideBackground: (index: number, patch: Partial<SlideBackgroundOverride> & { gradient?: Partial<GradientStyle> }) => void
  updateSlideFrame: (index: number, patch: Partial<FrameStyle>) => void
  updateSlideSpacing: (index: number, patch: Partial<{ gap: number; margin: number }>) => void
  // Copies this slide's exception (all parts, or none) to every other photo slide.
  applySlideOverrideToPhotoSlides: (from: number) => void
```

Implementacja w `src/store/slices/mediaSlice.ts` (użyj istniejącego helpera `withSlide` z tego pliku):

- Wspólny helper `patchOverride(slide, fn)` → zwraca slajd z nowym `collageOverride`, usuwa pole, gdy puste.
- `setSlideOverride(index, part, true)` kopiuje z `s.collage`:
  - `background`: `{ bgKind: s.collage.bgKind === 'map' ? 'color' : s.collage.bgKind, bgColor, gradient }`
    (z mapy startujemy od koloru `bgColor`),
  - `frame`: `{ ...s.collage.frame }`,
  - `spacing`: `{ gap: s.collage.gap, margin: s.collage.margin }`.
  `on=false` usuwa część. Klucz commitu: `slideOverride:${index}:${part}`.
- `update*`: klucze `slideBg:${index}:${Object.keys(patch).join()}`, `slideFrame:${index}:${keys}`,
  `slideSpacing:${index}:${keys}` — indeks w kluczu, żeby przeciąganie suwaka na slajdzie 2 i 3 nie zlało się w
  jeden krok undo. Jeśli część nie istnieje — no‑op (UI pokazuje pola tylko po włączeniu).
- Wszystkie akcje: no‑op gdy `!takesOverride(slide, s.carouselKind, s.slides.length)`.
- `applySlideOverrideToPhotoSlides(from)`: każdemu slajdowi `i !== from` ze `slotCount > 0` ustaw
  `collageOverride` = kopia (głęboka dla `gradient`/`frame`) źródła albo `undefined`. Klucz `slideOverride:apply`.
- Dodaj etykiety kroków do `STEP_LABELS` w `src/store/history.ts` (patrz linie 7-72): np.
  `slideOverride: 'wyjątek slajdu'`, `slideBg: 'tło slajdu'`, `slideFrame: 'ramka slajdu'`,
  `slideSpacing: 'odstępy slajdu'`, `'text:duplicate': 'duplikat tekstu'`.

Sprawdź istniejące akcje slajdów w `src/store/slices/seriesSlice.ts` i `mediaSlice.ts`:
- `duplicateSlide` (`seriesSlice.ts:51`) — upewnij się, że kopiuje `collageOverride` (jeśli robi spread
  `{...slide}` — OK; jeśli buduje slajd od zera — dopisz).
- `setSlideCount`, `setCarousel` (`mediaSlice.ts:189-220`) — nowe slajdy bez wyjątku, OK.
- `setCarouselKind('panorama')` — wyjątki zostają w danych (wrócą po powrocie do „slajdów”), resolver w
  panoramie nie jest używany. OK, nie czyść.
- `addSeriesSlide('collage')` — nowy slajd bez wyjątku.

Testy w `src/store/useAppStore.test.ts` (wzoruj się na istniejących testach tego pliku):
- włączenie `frame` kopiuje bieżącą ramkę; zmiana `updateSlideFrame(1, {enabled:false})` nie zmienia `collage.frame`,
- wyłączenie ostatniej części usuwa `collageOverride`,
- `undo` po dwóch zmianach na różnych slajdach cofa tylko ostatnią,
- `duplicateSlide` kopiuje wyjątek,
- akcje są no‑op w panoramie.

### Krok 4 — rysowanie tła per slajd (`BackgroundLayer.tsx`)

Dziś: jeden `<Rect>` na cały pas (kolor albo gradient + `Pattern` + ziarno); `return null` dla `transparent` i `map`.
Gradient biegnie przez cały pas (`gradientLine(angle, width, h)` liczone dla pełnej szerokości) — to celowa
ciągłość karuzeli i ma zostać dla slajdów bez wyjątku.

Nowa struktura:

1. Policz dla każdego slajdu, czy ma **wyjątek tła** (`takesOverride && slide.collageOverride?.background`).
2. Zgrupuj kolejne slajdy **bez** wyjątku w zakresy `[from, to)`.
3. Dla każdego zakresu bez wyjątku narysuj **istniejące wspólne tło na całą szerokość pasa** wewnątrz
   `<Group clipX={from*w} clipY={0} clipWidth={(to-from)*w} clipHeight={h}>`. Dzięki temu gradient i wzór
   zachowują ciągłość. Jeśli wspólne tło to `transparent` lub `map` — nic nie rysuj w tych zakresach (jak dziś).
   Optymalizacja: gdy nie ma żadnego wyjątku — renderuj dokładnie jak dziś (bez Group), zero regresji.
4. Dla każdego slajdu z wyjątkiem w `<Group x={i*w} clip…>`:
   - `color` → `<Rect width={w} height={h} fill={bgColor} />`,
   - `gradient` → gradient liczony dla **jednego slajdu** (`gradientLine(angle, w, h)`), `Pattern` z
     `width={w} slideWidth={w}`, ziarno jak w obecnym kodzie,
   - `transparent` → nic (prześwituje — przy mapie opcja jest niedostępna, patrz decyzje).
5. Wydziel obecny JSX gradientu do komponentu `GradientFill({ gradient, width, height, slideWidth, seed })`,
   żeby użyć go w obu miejscach.

Nie zmieniaj komentarza o mapie: mapa nadal leży pod sceną (`MapUnderlay`) i jest wspólna. Wyjątek z kolorem /
gradientem przykrywa mapę na swoim slajdzie — to jest pożądane.

Slajdy Profil/Podsumowanie rysują własne tło w `SeriesLayer` nad tą warstwą — bez zmian.

### Krok 5 — ramka per slajd

- `PhotoLayer` — po kroku 2 `SlotView` dostaje `collage={slideCollage(...)}` → ramka (`frame.enabled/color/thickness/style`)
  i `frameInsets` liczą się per slajd automatycznie. Sprawdź `SlotView` (~137-180): używa `collage.frame` i `collage.fit`.
- `SlotToolbar.tsx:17` — `framed` ma pochodzić z zaznaczonego slajdu:
  `useAppStore((s) => s.selection?.kind === 'slot' ? slideCollage(s.collage, s.slides[s.selection.slide]).frame.enabled : s.collage.frame.enabled)`.
- `mediaSlice.ts:183` `setLayout(slide, key)` — dziś ustawia **wspólne** `frame.style = frameStyleFor(key)`.
  Zmień: jeśli `s.slides[slide].collageOverride?.frame` istnieje → ustaw `style` w wyjątku tego slajdu, a
  wspólnego nie ruszaj; w przeciwnym razie jak dziś.

### Krok 6 — szablony czyszczą wyjątki

`src/store/slices/templatesSlice.ts`, funkcja `withTemplate` (~28-80). Dodaj helper
`dropOverride(slides, parts: (keyof SlideCollageOverride)[])` (usuwa wskazane części, puste pole → `undefined`).

- `parts.colors` → usuń `background` ze wszystkich slajdów,
- `parts.frame` → usuń `frame`,
- `parts.layout` → usuń `frame` (bo layout ustawia styl ramki globalnie),
- `spacing` — szablony nie ustawiają `gap/margin`, więc **nie czyść** `spacing`.
- `applyPhotoTheme` (~195) używa `recolor` → też usuń `background` z wyjątków (paleta z zdjęcia to zmiana kolorów projektu).

Zwróć `slides` w wyniku `withTemplate` (już jest w `return`, upewnij się, że to zmodyfikowana zmienna).
Podgląd szablonu (`templatePreview`) korzysta z tej samej funkcji — sprawdź, że po „Anuluj” wyjątki wracają
(podgląd nie commituje dokumentu — zweryfikuj w `templatesSlice` jak działa `endPreview`).

Test: zastosowanie szablonu z `colors` usuwa `background` z wyjątku, ale zostawia `spacing`; undo przywraca.

### Krok 7 — przezroczystość per slajd i JPG domyślnie

`src/store/selectors.ts:99` `useHasBackground` dziś znaczy „cokolwiek nieprzezroczystego jest na płótnie” i
jest używane do trzech rzeczy. **Rozdziel**:

1. Zostaw `useHasBackground()` bez zmian semantycznych, ale uwzględnij wyjątki: `true` także gdy jakiś slajd
   ma wyjątek tła `color`/`gradient`. Używane do `hasContent` w `ExportTab.tsx:146` (czy jest co eksportować).
2. Dodaj `useAllSlidesOpaque()` + czystą funkcję `slideIsOpaque(s, i)` (w `selectors.ts` albo `utils/layouts.ts`):
   slajd jest nieprzezroczysty, gdy
   - jest slajdem Profil/Podsumowanie (`slotCount === 0` w serii, `slideKind(slide) !== 'photos'`) — rysują własny papier, albo
   - jego efektywne tło (`slideCollage(...).bgKind`) to `color`/`gradient`, albo `map` i `!mapIsSeeThrough(s.map)`, albo
   - ma widoczne zdjęcie (ta sama luźna reguła co `hasVisiblePhotos` dziś, ale dla tego slajdu).
   W panoramie: jak dziś (`useHasBackground`).
   Pomijaj slajdy `skipped` (nie idą do eksportu).
3. `ExportTab.tsx`:
   - linia ~133: `useState<ExportFormat>('jpg')`,
   - linia ~140: `const format = allOpaque ? chosenFormat : 'png'`,
   - linia ~195: `disabled={!allOpaque}` i pod kontrolką, gdy `!allOpaque`, krótka podpowiedź:
     „Część slajdów ma przezroczyste tło — zapisujemy PNG.” (sprawdź, czy już nie ma podobnej i ją dostosuj).
   - Komentarz „JPG has no transparency — only makes sense over a photo.” zaktualizuj.
4. Szachownica w `CanvasStage.tsx` (`isCheckerboard = !hasBackground && …`) → `!allOpaque && …` (szachownica jest
   pod płótnem, więc nieprzezroczyste slajdy ją zasłonią, a przezroczysty ją pokaże).
5. `CanvasArea.tsx:110-130` `useFrameSummary` — opis tła; gdy jakikolwiek slajd ma wyjątek tła, dopisz
   `· N slajdów z własnym tłem`. Reszta bez zmian.

**Pułapka**: nie zastępuj `useHasBackground` przez `useAllSlidesOpaque` w `hasContent` — kolaż ze zdjęciem na
slajdzie 1 i pustym slajdem 2 przestałby być eksportowalny.

Eksport wideo (`features/video-export`) ma własny wybór formatu — **nie ruszaj**.

### Krok 8 — UI: zakładka „Ten slajd” dla slajdów ze zdjęciami

`src/components/panel/SlideStylePage.tsx`:

- Wczesny `return` (~32) zmień: jeśli slajd jest slajdem ze zdjęciami (`slotCount(slide) > 0`) i
  `carouselKind === 'slides'` → wyrenderuj nowy komponent `<PhotoSlideStyle index={index} />` (nowy plik
  `src/components/panel/PhotoSlideStyle.tsx`). Dotyczy też **slajdu pierwszego** (`index === 0`).
  Slajdy Profil/Podsumowanie → dotychczasowy UI bez zmian. Podpowiedź dla pozostałych przypadków zaktualizuj.
- Widoczność zakładki w `ControlPanel.tsx:30` (`slides.length > 1 && carouselKind === 'slides'`) zostaje.

`PhotoSlideStyle` — trzy sekcje (`Section`) + akcje. Używaj istniejących komponentów pól:
`CheckboxField`, `ColorField`, `SliderField`, `Segmented`, `Button`, `Section` (importy jak w `SlideStylePage.tsx`).
Nagłówek: `Slajd {numbers[index]} · {slideLabel(slide, index, mode)}` (jak w `SlideStylePage`).

1. **„Tło slajdu”**
   - `CheckboxField` „Własne tło (wyjątek)” → `setSlideOverride(index, 'background', on)`.
   - Wyłączone: podpowiedź „Slajd bierze tło z Styl → Tło.”
   - Włączone: `Segmented` rodzaju: Przezroczyste / Kolor / Gradient (bez „Przezroczyste”, gdy `collage.bgKind === 'map'`);
     `ColorField` dla koloru; dla gradientu: siatka gotowych gradientów (`GRADIENT_PRESETS` z `utils/gradients`,
     wzoruj się na `BackgroundTab.tsx:84-104` — najlepiej wydziel stamtąd komponent `GradientPresetGrid` i użyj
     w obu miejscach) + `ColorField` od/do + `SliderField` kąt (0-360).
   - **Ostrzeżenie kontrastu**: `contrastRatio(statsStyle.color, tło) < 3` (`contrastRatio` i `mixHex` z
     `src/utils/color.ts`; dla gradientu weź `mixHex(from, to)`) → `<p className="hint">` z ikoną `IconAlert`:
     „Tekst może być słabo czytelny na tym tle — kolory tekstu są wspólne dla projektu (Styl → Kolory).”
     Nie pokazuj, gdy slajd jest w całości zakryty zdjęciem.
2. **„Ramka”**
   - `CheckboxField` „Własna ramka (wyjątek)” → `setSlideOverride(index, 'frame', on)`.
   - Włączone: te same pola co w `MediaTab.tsx:213-227` (włączona, kolor, grubość, styl) podpięte do
     `updateSlideFrame`. Rozważ wydzielenie `FrameFields({ frame, onChange })` z `MediaTab` i użycie w obu miejscach.
3. **„Odstępy”**
   - `CheckboxField` „Własne odstępy (wyjątek)” → `setSlideOverride(index, 'spacing', on)`.
   - Włączone: `SliderField` „Przerwa” (0-60) i „Margines” (0-150) — te same zakresy i `defaultValue` co
     `MediaTab.tsx:178-195`.
4. **Akcje** (na dole, gdy slajd ma jakikolwiek wyjątek):
   - `Button` „Zastosuj do wszystkich slajdów ze zdjęciami (N)” → `applySlideOverrideToPhotoSlides(index)`.
   - `Button variant="ghost"` „Wróć do wspólnych ustawień” → wyłącza wszystkie trzy części (jeden commit —
     dodaj do store `clearSlideOverride(index)` z kluczem `slideOverride:${index}:clear`).

Informacje w zakładkach wspólnych:
- `BackgroundTab.tsx` (sekcja „Tło”, ~51) i sekcja ramki/odstępów w `MediaTab.tsx` (~172-230): jeśli N > 0
  slajdów ma odpowiednią część wyjątku, pokaż `hint`: „N slajd(y/ów) ma własne tło — zmiany tutaj ich nie
  dotyczą.” Do odmiany użyj `plural` z `src/utils/format.ts`.
- (Opcjonalnie) `SlideStrip.tsx` — mała kropka na miniaturze slajdu z wyjątkiem. Jeśli miniatury rysują tło,
  sprawdź `PhotoThumb`, czy powinny brać `slideCollage`. Nieobowiązkowe w tym etapie.

Teksty UI po polsku, w tonie istniejących podpowiedzi.

### Krok 9 — duplikowanie tekstów i naklejek

Naklejki z ikoną, plakietki i zakrzywione podpisy to `TextNode` (`src/types.ts:106`), usuwane przez `deleteText`.

Store (`src/store/types.ts:254-256` + `src/store/slices/elementsSlice.ts`):

```ts
  // A copy beside the original (+24 px), selected; a title's copy is a plain text.
  duplicateText: (id: number) => number | null
```

Implementacja (wzoruj się na `addText`, `elementsSlice.ts:19-31`):
- znajdź oryginał; brak → `null`,
- `id = nextId(s.texts)`, `x = original.x + 24`, `y = original.y + 24`; nie wychodź poza pas:
  `x ≤ w * slides.length - 60`, `y ≤ h - 20` (jak `keepInside` w `mediaSlice.ts:15`),
- `role: undefined` gdy oryginał ma `role: 'title'` (tytuł ma być jeden — sprawdź użycia `role === 'title'`),
- skopiuj **głęboko** pola obiektowe (`badge`, `icon`, `warp`, `hardShadow`, `typing`) — `structuredClone(original)` wystarczy,
- pozycje w innych formatach: jeśli w `s.sourceLayout?.texts[original.id]` albo w
  `s.layoutOverrides[aspect].texts[original.id]` są wpisy, dodaj analogiczne wpisy dla nowego `id` z
  przesunięciem +24/+24. Bez tego reflow (`src/utils/reflow.ts:34-44`) wywnioskuje pozycję sam — to też
  działa, ale kopia w innym formacie mogłaby wylądować inaczej niż oryginał.
- `commit('text:duplicate', { texts: [...], selection: { kind: 'text', id }, ...(layout) })`,
- zwróć `id`.

UI:
- Dodaj `IconCopy` w `src/components/icons.tsx` (styl jak `IconTrash`, ~144: 24×24, `stroke="currentColor"`,
  dwa nakładające się zaokrąglone prostokąty).
- `TextEditor.tsx:122` i `IconEditor.tsx:30` — obok przycisku kosza: `Button` „Duplikuj” z `icon={<IconCopy />}`,
  `title="Duplikuj (Ctrl+D)"`, `onClick={() => duplicateText(id)}`. Ułóż oba w `div.button-row` (klasa już istnieje).
- Skrót: `src/hooks/useKeyboardShortcuts.ts` — **przed** blokiem serii (~38) dodaj:
  `if (mod && key === 'd' && s.selection?.kind === 'text') { e.preventDefault(); s.duplicateText(s.selection.id); return }`.
  Handler już ignoruje zdarzenia z pól tekstowych (linia ~8) — sprawdź, że Ctrl+D w polu edycji tekstu nic nie robi.
  Ctrl+D bez zaznaczenia nadal duplikuje slajd.
- Waypointy (miejsca na trasie) **nie** dostają duplikowania.

Testy (`useAppStore.test.ts`):
- duplikat ma nowe id, +24/+24, jest zaznaczony, oryginał bez zmian,
- duplikat tytułu nie ma `role`,
- głęboka kopia: zmiana `badge` kopii nie zmienia oryginału,
- undo usuwa kopię jednym krokiem.

## 6. Kolejność i commity

Proponowane commity (każdy przechodzi `typecheck`, `lint`, `test`):

1. `Slide collage override: types and resolvers` (krok 1)
2. `Slot geometry per slide` (krok 2) — zero zmian zachowania
3. `Store actions for slide overrides` (krok 3, 5-store, 6)
4. `Per-slide background and frame rendering` (krok 4, 5-render)
5. `Export JPG by default, PNG only with transparent slides` (krok 7)
6. `This slide tab for photo slides` (krok 8)
7. `Duplicate texts and stickers` (krok 9)

Pracuj na nowej gałęzi od `main`, np. `feature/slide-overrides`. Nie commituj zmian w `.gitignore`, które są
lokalnie niezacommitowane.

## 7. Weryfikacja ręczna (dev server: `npm run dev`)

Scenariusz bazowy: Start → „Kolaż zdjęć”, wgraj 3+ zdjęcia, Media → karuzela, tryb „slajdy”, 3 slajdy.

1. Bez wyjątków: wygląd identyczny jak na `main` (gradient ciągły przez pas, ramki, odstępy).
2. Slajd 2 → Styl → Ten slajd → Własne tło → Kolor ciemny. Tylko slajd 2 zmienia tło; slajdy 1 i 3 zachowują
   ciągły gradient (na granicy 1|2 i 2|3 gradient „wchodzi” tam, gdzie powinien).
3. Pojawia się ostrzeżenie o kontraście, gdy tekst jest ciemny na ciemnym.
4. Slajd 3 → Własna ramka → wyłącz. Ramka znika tylko na slajdzie 3. Toolbar slotu na slajdzie 3 nie pokazuje
   „Podpis” z ramką (zachowanie jak przy wyłączonej ramce globalnie).
5. Slajd 1 → Własne odstępy → margines 120. Klik w zdjęcie na slajdzie 1 zaznacza właściwy slot; przeciąganie
   zdjęcia z panelu na slot trafia we właściwy; kadrowanie (przesuwanie zdjęcia w slocie) działa.
6. Ctrl+Z cofa zmiany per slajd po kolei; „Wróć do wspólnych ustawień” jednym krokiem.
7. Duplikuj slajd 2 → kopia ma ciemne tło.
8. Zastosuj szablon (Styl → Szablony) → wyjątki tła i ramki znikają, odstępy zostają; Ctrl+Z przywraca.
9. Eksport: domyślnie JPG. Ustaw wyjątek tła „Przezroczyste” na slajdzie bez zdjęcia → format przełącza się na
   PNG z podpowiedzią. Wyeksportuj i sprawdź pliki (każdy slajd z właściwym tłem).
10. Przełącz na panoramę → zakładka „Ten slajd” znika / nie pokazuje wyjątków; wygląd jak na `main`.
    Powrót do „slajdów” → wyjątki wracają.
11. Tryb mapy z tłem „Mapa”: wyjątek koloru na slajdzie przykrywa mapę tylko na tym slajdzie; opcji
    „Przezroczyste” brak.
12. Tekst: zaznacz → „Duplikuj” → kopia przesunięta i zaznaczona. Ctrl+D na zaznaczonej naklejce (ikona) →
    kopia. Ctrl+D bez zaznaczenia w serii → duplikuje slajd (bez zmian). Przełącz format 9:16 → 4:5 → kopia
    stoi obok oryginału także w nowym formacie.

## 8. Kryteria akceptacji

- [ ] `npm run typecheck`, `npm run lint`, `npm test` przechodzą; nowe testy z kroków 1, 3, 6, 9 dodane.
- [ ] Projekty bez wyjątków renderują się i eksportują identycznie jak przed zmianą.
- [ ] Tło, ramka, odstęp i margines można nadpisać per slajd ze zdjęciami w zakładce „Ten slajd”, także dla slajdu 1.
- [ ] Klikanie / przeciąganie / kadrowanie zdjęć działa poprawnie na slajdzie z własnym marginesem i odstępem.
- [ ] Undo/redo działa per slajd; szablon czyści wyjątki tła i ramki.
- [ ] Eksport domyślnie JPG; PNG wymuszony (z podpowiedzią), gdy któryś eksportowany slajd jest przezroczysty.
- [ ] Teksty i naklejki można duplikować przyciskiem i Ctrl+D.
- [ ] Panorama i slajdy Profil/Podsumowanie działają jak wcześniej.

## 9. Poza zakresem (na później)

- Wyjątek dla dopasowania zdjęcia (`fit`).
- Automatyczny kontrast tekstu per slajd (wymaga przypisania tekstów do slajdów albo użycia `ownLook.ink`).
- Mapa jako tło tylko na wybranych slajdach.
- Duplikowanie miejsc (waypointów) i elementów stałych (statystyki, profil, legenda).
- Kropka „ma wyjątek” na pasku slajdów (opcjonalna w kroku 8).
