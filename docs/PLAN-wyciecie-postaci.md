# Plan: wycięcie postaci ze zdjęcia (tekst za postacią, wyjście poza ramkę)

> **Status: wycofane.** Zrobione w PR #53 (`5723b91`), potem usunięte na gałęzi `feature/usun-wyciecie`:
> mała szansa na częste użycie nie uzasadniała kosztów — nagłówków COOP/COEP na całej aplikacji (blokują popupy
> z `window.opener` i osadzenia z ciasteczkami), przypiętego `onnxruntime-web` i ~15 MB WebAssembly w buildzie
> (wersja asyncify przekraczała limit 25 MiB Cloudflare Pages). Do odtworzenia z historii git, gdyby wróciło.

Dokument dla wykonawcy (innego modelu / dewelopera). Kontekst, decyzje, model danych, kroki z plikami,
pułapki, testy i kryteria akceptacji. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.

Stan odniesienia: gałąź `fix/font-picker-groups`, commit `7ed858c`. Numery linii mogą się przesunąć —
szukaj po nazwach.

---

## 1. Cel

Na zdjęciu w slocie użytkownik klika **„Wytnij postać”**. W przeglądarce, bez wysyłania zdjęcia, powstaje
maska pierwszego planu (osoba, rower, pies, szczyt). Z maski korzystają dwa efekty:

1. **Tekst za postacią.** Wycięta postać leży na osobnej warstwie *nad* tytułem lub innym tekstem, a samo
   zdjęcie leży pod nim. Efekt: wielki napis „DOLOMITY” za głową, przed niebem.
2. **Wyjście poza ramkę.** Wycięcie nie jest przycinane do slotu, tylko do granic samego zdjęcia, więc to,
   co kadr slotu ucina (głowa, koło roweru), wystaje poza ramkę, np. poza polaroid.

## 2. Decyzje (nie zmieniaj bez pytania właściciela)

| Temat | Decyzja |
|---|---|
| Prywatność | Inferencja wyłącznie lokalnie (WASM / WebGPU w Web Workerze). Zdjęcie nie opuszcza urządzenia. Z sieci pobierany jest tylko model, raz, przy pierwszym użyciu. |
| Biblioteka | **NIE** `@imgly/background-removal` (AGPL-3.0). Kandydaci: `@huggingface/transformers` + model z licencją MIT/Apache (np. BiRefNet-lite, ISNet / MODNet) albo MediaPipe Image Segmenter (Apache-2.0, ale głównie osoby). Krok 0 to spike, który wybiera model: jakość na zdjęciach outdoor (osoba z rowerem, osoba na szczycie), rozmiar < ~50 MB, czas < ~5 s na laptopie. Wynik spike'u wpisz do sekcji 8 tego planu. |
| Gdzie maska żyje | Na **zdjęciu** (`photoId`), nie na slocie. To samo zdjęcie w dwóch slotach ma jedną maskę. Maska nie trafia do szablonów ani `localStorage` (tak jak zdjęcia). |
| Warstwa | Nowy klucz warstwy `cutout:{slide}:{slot}` w porządku warstw (`src/core/canvas/layers.ts`). Domyślnie wstawiany **na samą górę nad tekstami** tego slajdu, żeby efekt „tekst za postacią” działał od razu. Użytkownik przestawia go istniejącymi przyciskami warstw. |
| Wyjście poza ramkę | Przełącznik per slot `cutoutBleed: boolean` (domyślnie wyłączony). Wyłączony: wycięcie przycięte do slotu (tylko efekt 1). Włączony: przycięte do granic obrazu po transformacji slotu (efekt 2). |
| Poprawki maski | Etap 1: brak pędzla. Etap 2 (osobny PR): pędzel „usuń / przywróć” i suwak wygładzenia krawędzi. |
| Eksport | Eksport idzie przez Konva stage (`src/utils/exportImage.ts`, `stageHandle`), więc warstwa w Konva wystarcza. Slajdy danych rysowane na canvasie (`drawSlide.ts`) nie mają zdjęć w slotach, więc nie są objęte. |

## 3. Model danych

- `src/types.ts`, `SlotAssignment`: dodaj `cutout?: boolean` (warstwa włączona) i `cutoutBleed?: boolean`.
  Brak pola oznacza wyłączone, więc stare projekty działają bez migracji.
- Maski: nowy stan *poza historią undo* (to wynik obliczeń, nie edycja), np. w `src/store/slices/mediaSlice.ts`:
  `cutoutMasks: Map<number, CutoutMask>` oraz `cutoutStatus: Map<number, 'running' | 'error'>`.
  `CutoutMask = { canvas: HTMLCanvasElement }`, z alfą w rozdzielczości `Photo.image`. Usunięcie zdjęcia
  czyści maskę.
- Gotowy obraz wycięcia (zdjęcie × maska, z `photoLook`) trzymaj w memo (patrz `utils/memo.ts`) z kluczem
  `photoId + look`, żeby nie liczyć go co klatkę.

## 4. Kroki

### Krok 0: spike modelu (osobny commit, potem usuń zbędne)
- `src/features/cutout/worker.ts` jako Web Worker (`new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })`).
  Wejście: `ImageBitmap` przeskalowany do wejścia modelu. Wyjście: maska `Uint8ClampedArray` + wymiary.
- Porównaj 2–3 modele na 5 zdjęciach z `public/` lub własnych. Zapisz wynik w sekcji 8.

### Krok 1: feature `cutout`
- Folder `src/features/cutout/`: `index.ts` (`registerCutout()`), `worker.ts`, `runCutout.ts` (kolejka:
  jedno zdjęcie naraz, anulowanie), `mask.ts` (skalowanie maski do `Photo.image`, wygładzenie krawędzi
  1–2 px, `destination-in`).
- Dopisz `registerCutout()` w `src/features/register.ts`.
- Model ładowany leniwie (dynamic `import()`), dopiero po pierwszym kliknięciu. Bez sieci pokaż komunikat
  w tym samym stylu co inne błędy sieci (toast), a nie wyjątek.

### Krok 2: warstwa na płótnie
- `src/core/canvas/layers.ts`: `cutoutLayer(slide, index)` oraz rozpoznawanie klucza w `layerKeyOf`, jeśli
  zaznaczanie wycięcia ma zaznaczać slot.
- `src/hooks/useLayerOrder.ts`: dodaj klucze wycięć do domyślnych warstw (tylko sloty z `cutout: true`),
  domyślnie na koniec listy tego slajdu.
- `src/components/OrderedLayers.tsx`: w `LayerNode` obsłuż `kind === 'cutout'` i renderuj nowy
  `CutoutNode`.
- `CutoutNode` (w `src/features/cutout/CutoutNode.tsx`): ta sama geometria co `PhotoImage` w
  `src/components/PhotoLayer.tsx` (zoom, offset, fit, ramka slotu). Wydziel wspólne liczenie prostokąta
  obrazu do funkcji, zamiast kopiować. Clip do slotu albo do prostokąta obrazu zależnie od `cutoutBleed`.
  `listening={false}`: kliknięcie ma przejść do slotu pod spodem.
- Przy `cutoutBleed` w polaroidzie lub ramce wycięcie musi leżeć nad ramką: sprawdź kolejność rysowania
  ramki w `SlotView`.

### Krok 3: panel
- W edytorze slotu (`src/components/SlotToolbar.tsx` i/lub `src/components/panel/MediaTab.tsx`):
  przycisk **„Wytnij postać”** z postępem, a po zakończeniu przełączniki „Postać przed tekstem”
  (= `cutout`) i „Wyjdź poza ramkę” (= `cutoutBleed`) oraz „Usuń wycięcie”.
- Teksty do `src/i18n/pl.ts` i `en.ts` w nowej przestrzeni `cutout.*`.
- Podpowiedź pod przyciskiem: „Działa na Twoim urządzeniu. Za pierwszym razem pobiera model (~NN MB).”

### Krok 4: interakcje z resztą
- Szablony (`src/utils/templates.ts`, `templatesSlice.ts`): nie zapisują ani nie czyszczą `cutout*`.
- Zmiana zdjęcia w slocie (`photoId`): wyłącz `cutout` i `cutoutBleed`, chyba że nowe zdjęcie ma maskę.
- Duplikowanie i przenoszenie slajdu: pola jadą razem z `SlotAssignment` i nie wymagają zmian. Sprawdź
  w teście, że klucz warstwy przenosi się razem ze slajdem (indeks slajdu w kluczu!). Zobacz, jak to robią
  `slotLayer` i `framedPhotoLayers`.

## 5. Pułapki
- Rozmiar: `Photo.image` bywa duży. Maskę licz na wersji przeskalowanej, a do pełnej rozdzielczości skaluj
  z wygładzeniem.
- Pamięć: przy 20 slajdach nie trzymaj 20 pełnych kopii. Licz wycięcie leniwie, tylko dla slotów z
  `cutout: true`.
- `photoLook` (filmowy wygląd) musi działać identycznie na zdjęciu i wycięciu, inaczej widać szew.
  Najpierw `withPhotoLook`, potem maska.
- WebGPU może być niedostępne. Fallback na WASM, a czas pokaż w postępie.

## 6. Testy (vitest)
- `mask.test.ts`: skalowanie maski i wygładzenie (czyste funkcje na małych tablicach).
- `layers.test.ts`: domyślna pozycja `cutout:*` w `orderedLayers` i zachowanie przy przenoszeniu slajdu.
- Bez testów modelu (to e2e). Ręcznie: 3 zdjęcia, eksport PNG 2×, porównanie z podglądem.

## 7. Kryteria akceptacji
- Zdjęcie osoby → „Wytnij postać” → tytuł przesunięty za głowę wygląda w eksporcie tak samo jak w podglądzie.
- Polaroid z przybliżonym zdjęciem i „Wyjdź poza ramkę” → głowa wystaje nad ramkę.
- Bez sieci przy pierwszym użyciu → czytelny komunikat, edytor działa dalej.
- Żadne żądanie sieciowe nie zawiera danych zdjęcia (sprawdź w zakładce Network).

## 8. Wynik spike'u

Decyzja właściciela: wycinamy osoby, z wyborem poziomu od najmniejszego pobrania. Oba poziomy to ten sam model
na CPU (WASM), więc działa w każdej przeglądarce. Do pobrania doliczyć raz silnik ONNX z naszego bundla
(~27 MB, ~7 MB po kompresji).

| Poziom | Model | Licencja | Pierwsze pobranie | Czas (model w cache) |
|---|---|---|---|---|
| Szybko (domyślny) | `Xenova/modnet`, uint8 | Apache-2.0 | ~14 MB | ~0,9 s |
| Dokładniej | `Xenova/modnet`, fp32 | Apache-2.0 | ~33 MB | ~0,9 s |

Czasy: laptop dewelopera, 12 wątków, Chrome, strona z izolacją cross-origin (COOP/COEP), wejście 512×864.
Bez izolacji WASM liczy na jednym wątku: 1,7 s i 2,2 s.

Odrzucone:
- `onnx-community/BiRefNet_lite-ONNX` (MIT, 114 MB, fp16 tylko na WebGPU): na laptopie dewelopera nie działa
  (shader potrzebuje 17 buforów, limit GPU 16), a waży za dużo na podróż.
- `onnx-community/ISNet-ONNX`: licencja AGPL-3.0.

Izolacja cross-origin: `public/_headers` (Cloudflare Pages) i wtyczka w `vite.config.ts` (dev i preview),
z `Cross-Origin-Embedder-Policy: credentialless`, żeby kafelki mapy, satelita, wyszukiwarka i pogoda
z innych hostów dalej się ładowały. Sprawdzone ręcznie: mapa, satelita, wyszukiwanie miejsca.

Jakość na zdjęciach z osobami: do sprawdzenia na prawdziwych zdjęciach (repozytorium nie ma zdjęć z osobami).

## Styk z innymi planami
Brak wspólnych plików logiki. Konflikty możliwe tylko przy dopisywaniu w `register.ts` i `i18n/*.ts`.
