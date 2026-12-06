# Plan: redesign interfejsu — kierunek „Mapa topograficzna”

Status: etapy 0–6 zrobione na gałęzi `feature/redesign-mapa` (2026-12-05), czekają na przegląd.
Makiety: kanwa „TripCard — propozycja redesignu”, strona **Kierunek** (edytor docelowy, start, pobieranie). Stare warianty są na stronie **Archiwum**.
Kontrakt kierunku (dla agentów Impeccable): `.impeccable/surfaces/src-app-tsx.md`.

## Cel

Interfejs edytora dla osób kreatywnych, które chcą lepszych postów na Instagram i inne sieci. Wygląd ma mieć charakter (nie generyczny SaaS / Canva), ale **nie może przyćmiewać projektu** użytkownika i **zachowuje dotychczasowe rozmieszczenie**: slajdy z boku, szablony w panelu Styl, formaty nad kanwą. Najpierw komputer i tablet; telefon później.

## Świat wizualny (skrót)

- **Paleta z rolami** (wartości z tablicy „Mapa topograficzna — odważniej”): zieleń lasu #1f3a2b (obudowa: górny pasek, kolumna slajdów, pasek zakładek), zieleń rzeźby #e3ebdb (pasek narzędzi kanwy), papier mapy #f4f1e6 / #fbfbf8 (tło kanwy, panel), teren mapy #d9e5c9, woda #c4def0, błękit wody #1d6fa5 (zaznaczenie, fokus, linki), czerwień trasy #c8352b (jedna główna akcja: Pobierz), brąz poziomic #9a5b2e (linie pomocnicze), tusz #1c1e1c.
- **Krój:** Archivo ze zmienną szerokością. Szeroko rozstrzelone wersaliki na etykiety, wąski gruby (62%, 800) na duże tytuły, kursywa na podpowiedzi. Liczby tabularne.
- **Kształty:** rogi 2 px, cienkie linie; cień tylko dla rzeczy pływających (pasek elementu, okna, karta na mapie).
- **Wyróżnik:** kanwa jako arkusz mapy: czarno-biała obwódka (6 px), strzałka północy, kartusz „ARKUSZ 4:5 · 1080×1350 · szablon”, profil wysokości na dolnej krawędzi i przygaszona mapa okolicy trasy pod kartą.
- **Treść użytkownika** (szablony, kroje i kolory na karcie) nie podlega tym zasadom. Cormorant i Lora zostają w aplikacji jako kroje do kart, znikają tylko z interfejsu.

## Etapy (każdy osobny PR)

### 0. Przygotowanie — drobne
- Bieżące zmiany w `src/features/map-sticker/*`, `src/i18n/*`, `package.json` zamknąć osobnym commitem lub PR-em, zanim ruszy redesign.
- Gałąź `feature/redesign-mapa`.

### 1. Tokeny, paleta, kroje — średnie
- `src/index.css`: nowe wartości palety i tokenów semantycznych (nazwy tokenów zostają, zmieniają się wartości; tam, gdzie brakuje roli, np. `--shell`, `--on-shell`, `--route`, `--water`, dodać nowe tokeny).
- Kroje: `@fontsource-variable/archivo` (oś `wdth`; obecny `@fontsource/archivo` ma tylko statyczne odmiany). W `src/main.tsx` import Archivo dla interfejsu; Cormorant i Lora zostają importowane jako kroje treści.
- Zamiana `font-family` interfejsu na Archivo we wszystkich arkuszach `src/**/*.css`, rogi na 2 px.
- `src/theme.test.ts`: dopasować do nowych tokenów (zasada semantycznych tokenów zostaje).
- Kontrast: sprawdzić tekst na zieleni lasu i na zieleni rzeźby (min. 4.5:1).

### 2. Obudowa edytora — średnie
- `TopBar`: zieleń lasu, wąski tytuł projektu, znacznik rodzaju projektu, czerwone POBIERZ.
- `SlideStrip`: ciemna kolumna, miniatury z obrysem w kolorze wody dla aktywnego slajdu.
- Panel (`components/panel/*`, `Tabs`): ciemny pasek zakładek, duży wąski nagłówek sekcji (np. STYL), podzakładki i filtry w nowym stylu, siatka szablonów 3 kolumny.
- Pasek nad kanwą: Jeden obraz / Karuzela, Edytuj trasę, formaty jako przyciski 4:5 · 9:16 · 1:1 · 16:9 (zamiast listy rozwijanej).

### 3. Ramka arkusza — średnie
- Obwódka mapy wokół obszaru kanwy (SVG, nie `repeating-linear-gradient`).
- Kartusz z formatem, rozmiarem i nazwą szablonu; strzałka północy.
- Pływający pasek elementu (`ElementToolbar`) w zieleni lasu.
- Profil wysokości na dolnej krawędzi ramki, z danych `features/elevation-profile`; znacznik pozycji połączony z podglądem animacji. Ukryty, gdy brak wysokości w pliku albo brak trasy.

### 4. Mapa pod podglądem — trudne
- Osobna, nieinteraktywna mapa okolicy trasy za kartą (MapLibre z `features/map`, ten sam dostawca kafelków), dopasowana do zasięgu trasy.
- Ustawienie **Mapa w tle: wył. / przygaszona / pełna** (domyślnie przygaszona) w pasku nad kanwą; zapamiętywane jak inne preferencje wyglądu.
- Wył. automatycznie: projekt „Same zdjęcia”, brak trasy, brak sieci (spokojne tło papieru, bez komunikatu o błędzie).
- Wydajność: jedna instancja, renderowanie tylko przy zmianie trasy lub rozmiaru, bez animacji kamery.
- Mapa w tle nie trafia do eksportu.

### 5. Pozostałe ekrany — średnie
- Ekran startowy: trzy równorzędne kolumny (Aktywność, Podróż, Same zdjęcia) z przykładowymi kartami podpisanymi jako przykłady, mapa w tle, wąskie tytuły.
- Pobieranie: arkusze formatów w skali na mapie, pola wyboru, rodzaj pliku, rozdzielczość, jedno POBIERZ N PLIKÓW.
- Okna i menu (ustawienia, menu projektu, zmiana rodzaju), komunikaty, stany puste i błędów (np. `GpxErrorCard`).
- Makiety gotowe na stronie Kierunek: „Zakładki panelu”, „Okna, menu, komunikaty, błędy”, start i pobieranie w kalibracji edytora docelowego.
- Przycisk niszczący (np. „Tak, usuń trasę…”) ma czerwony obrys bez wypełnienia. Wypełniona czerwień zostaje tylko dla Pobierz.

### 6. Domknięcie — drobne
- Przegląd końcowy Impeccable (zrzuty desktop i tablet), poprawki z przeglądu.
- Nowy `DESIGN.md` w miejsce „Cartographer's Desk” (z gotowego kodu, nie z planu).
- `PRODUCT.md`: odbiorcy, czyli osoby kreatywne poprawiające posty (po potwierdzeniu brzmienia).

## Odłożone pomysły
- Podziałka mapy jako ustawienie na karcie: `docs/PLAN-podzialka-mapy.md`.
- Duża taca szablonów pod kanwą (zabiera miejsce; szablony zostają w panelu).
- Układ na telefon.

## Ryzyka
- Ciemna obudowa obok jasnych i ciemnych szablonów: sprawdzić, czy nie zaburza oceny kolorów; w razie potrzeby rozjaśnić kolumnę slajdów.
- Archivo z osią szerokości zwiększa rozmiar pobieranych fontów; ładować tylko potrzebne zakresy znaków (łaciński, łaciński rozszerzony).
- Mapa pod podglądem to dodatkowe zapytania o kafelki; tryb „wył.” musi być naprawdę darmowy.
