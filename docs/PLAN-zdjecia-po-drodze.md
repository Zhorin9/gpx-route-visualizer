# Plan: zdjęcia po drodze (film)

Sugestia: Opus · medium (nowy zegar filmu, jedna warstwa rysowania, mały panel).

Dokument dla wykonawcy. Po każdym kroku `npm run typecheck`, `npm test`, `npm run lint`.
Nowa gałąź `feature/zdjecia-po-drodze` z aktualnego `origin/main`. Bez commitu ani PR, dopóki właściciel nie poprosi.

Wzorzec: `docs/podglad/zdjecia-po-drodze.png` (klatki). Ruch: `docs/podglad/zdjecia-po-drodze.html?film` przez serwer dev,
wersje A i B. Wersja C („Pół na pół”) odpadła. Mapa i zdjęcia w makiecie są narysowane na próbę.

---

## 1. Cel

Linia dojeżdża do miejsca ze zdjęciem i staje. Zdjęcie wyrasta z kropki, chwilę je widać z nazwą i kilometrem, potem maleje
do miniatury przy trasie i linia rusza dalej. Na końcu widać całą trasę ze wszystkimi zdjęciami.

## 2. Decyzje

| Temat | Decyzja |
|---|---|
| Wygląd | **Odbitka** (domyślna): całe zdjęcie w białej ramce, mapa w tle. **Cały kadr**: zdjęcie przycięte do kadru |
| Przystanki | miejsca z przypiętym zdjęciem (`Waypoint.photoId`) w widocznym zakresie trasy. Bez zdjęcia: bez postoju |
| Miniatura na końcu | istniejący znacznik miejsca, w swoim kształcie, rozmiarze, pochyleniu i położeniu. Nic nowego do ustawiania |
| Stare projekty | bez zmian: brak pola = postoje wyłączone |
| Karuzela | niedostępne w v1, tak jak kamera. Panel mówi dlaczego |
| Kolaż | sekcji nie ma, bo nie ma trasy |

## 3. Zegar: najważniejsza część

Dziś `clips` opisują czas jazdy, a `usePlayback.t` to ten sam czas. Teraz są dwa:

- **czas filmu** `T`: to, co odtwarza pasek i zapisuje eksport, razem z postojami,
- **czas jazdy** `t`: dotychczasowy, na nim działają paski osi czasu, tempo i kamera.

Nowy czysty moduł `src/features/animation/model/stops.ts`:

```ts
interface PhotoStop { waypointId: number; at: number; seconds: number }   // at: czas jazdy
photoStops(settings, waypoints, photos, headAt): PhotoStop[]
rideTime(stops, T): { t: number; stop: PhotoStop | null; dt: number }     // dt: sekundy od początku postoju
filmTime(stops, t): number                                                // odwrotność, dla osi czasu
stopSeconds(stops): number
```

- `at` to pierwsza chwila, w której czoło linii osiąga `trackPos`. Czoło nigdy się nie cofa, więc szukaj połowieniem na pasku
  trasy, przez `headFor`. Działa wtedy z każdym tempem i z podróżą, która ma własne odpoczynki.
- **Łagodne stawanie:** ostatnie i pierwsze 0,15 s jazdy przy postoju trwa dwa razy dłużej. Bez tego linia staje jak wryta.
  Gdy postoje są bliżej niż 0,3 s jazdy, skróć ten odcinek do połowy odstępu.
- Dwa miejsca w tym samym punkcie: zdjęcia po kolei, w kolejności `trackPos`, potem `id`.
- Domyślny postój: 0,5 s wejścia + 1,2 s zdjęcia + 0,5 s wyjścia. Z łagodnym stawaniem dodaje 2,5 s.
- Miejsce na samym końcu trasy: postój po narysowaniu linii, przed pauzą końcową i oddaleniem kamery.

**Kto przechodzi na czas jazdy:** `useAtPreviewTime` w `hooks.ts` i `useCameraView`. Oba dostają `t` z jednego wspólnego hooka,
nie liczą go osobno.
**Kto zostaje na czasie filmu:** `playback.ts`, `PlaybackBar`, `exportVideo.ts`, `commitState.ts`. `selectDuration` zwraca długość
filmu z postojami, więc ostrzeżenie o minucie na Instagramie zadziała samo.
`features/travel/store.ts` ustawia pasek trasy z planu podróży: to nadal czas jazdy, bez zmian.

Lista postojów zależy od trasy, zakresu, tempa i miejsc: licz ją raz przez `memoOne`, nie w każdej klatce.

## 4. Rysowanie

Nowy `src/features/animation/canvas/PhotoStopLayer.tsx`, w tej samej warstwie co `OrderedLayers`, nad nimi, pod `WrapperLayer`.
Wszystko wynika z `dt`, żadnych tweenów Konvy: podgląd, przewijanie i eksport muszą dać tę samą klatkę.

1. **Wejście:** od kropki na trasie do pozycji docelowej, `easeInOutCubic`.
2. **Zdjęcie:** powolne przybliżenie o 5% przez cały postój, wewnątrz ramki.
3. **Wyjście:** do znacznika miejsca. Położenie weź z tego samego widoku kamery i `placeLayout`, co znacznik, inaczej zdjęcie
   przeskoczy na końcu. Przy kole i kliszy w ostatnich 30% przenikaj w prawdziwy znacznik. Styl `label` nie ma zdjęcia: wróć do kropki.
4. Znacznik tego miejsca jest ukryty, dopóki zdjęcie do niego nie wróci. Kropka i nazwa pojawiają się jak dotąd.

| | Odbitka | Cały kadr |
|---|---|---|
| Rozmiar | mieści się w 76% szerokości i 56% wysokości kadru, w proporcjach zdjęcia | wypełnia kadr |
| Kadr | całe zdjęcie, bez przycinania | `photoCrop` miejsca, liczony dla proporcji kadru |
| Ramka | biała, 3,3% szerokości kadru, przechył −3° i na zmianę 3° | brak |
| Podpis | na ciemnym pasie pod odbitką | na dole zdjęcia, na przyciemnieniu |

- **Podpis:** nazwa miejsca czcionką nagłówków, pod nią „25 km trasy” czcionką tekstów, w jednostce projektu. Pusta nazwa: sam
  kilometr. Długa nazwa zmniejsza się do 48 px, potem dwa wiersze. Omija strefy Instagrama (`bottomInset`).
- Kolor pasa i liter ze stylu projektu, z kontrastem co najmniej 4,5:1.
- **Reszta projektu** (napisy, statystyki, profil, naklejki) przygasa na czas postoju i wraca. Trasa i mapa zostają.
- Zdjęcie ma ten sam filtr co reszta (`withPhotoLook`), liczony raz, a nie w każdej klatce. Przy 2× i kadrze 9:16 używaj
  pełnego obrazu, nie miniatury.

## 5. Panel

Zakładka „Animacja”, nowa sekcja **„Zdjęcia po drodze”** pod osią czasu:

- „Zatrzymuj się przy zdjęciach”: po włączeniu od razu Odbitka.
- „Wygląd”: Odbitka · Cały kadr.
- „Czas zdjęcia”: suwak 0,8–5 s, domyślnie 1,2 s.
- Lista przystanków: miniatura, nazwa, kilometr, przełącznik. Klik otwiera miejsce. Powyżej 5 lista jest zwinięta do liczby.
- Jedno zdanie: „3 postoje wydłużają film o 7,5 s, razem 16,9 s.”

Przy miejscu (`PlaceEditor`, tylko gdy ma zdjęcie, a postoje są włączone): „Postój w filmie” i własny czas, z przyciskiem powrotu
do wspólnego.

**Oś czasu:** paski zostają w czasie jazdy. Postoje to pinezki nad paskiem trasy; najechanie pokazuje nazwę i czas. Kursor stoi
na pinezce przez czas postoju. Klik w linijkę przelicza się przez `filmTime`.

**Stany:** brak miejsc ze zdjęciem („Przypnij zdjęcie do miejsca na trasie, a film się przy nim zatrzyma” i przycisk do miejsc),
animacja wyłączona (sekcja zablokowana jak pozostałe), karuzela, film ponad 60 s.

## 6. Zapis

```ts
// AnimationSettings
photoStops?: 'print' | 'full'   // brak = wyłączone
photoStopSeconds?: number       // brak = 1,2

// Waypoint
filmStop?: { off?: true; seconds?: number }
```

Zmiany wchodzą do cofania. Wyłączenie i ponowne włączenie nie kasuje czasów przy miejscach. Teksty w `pl.ts` i `en.ts`.

## 7. Eksport

- MP4, WebM, GIF, PNG: bez osobnych ścieżek, bo zmienia się tylko zegar.
- GIF: próbki palety są dziś w czterech stałych chwilach. Dodaj po jednej ze środka każdego postoju (do 6), inaczej zdjęcia
  dostaną kolory mapy.
- PNG z przezroczystością: Odbitka działa nad nagraniem, Cały kadr je zasłania. Napisz to jednym zdaniem przy wyborze.
- Podgląd klatek w oknie eksportu pokazuje co najmniej jedno zdjęcie.

## 8. Kroki

1. `stops.ts` i testy, potem dwa czasy w `hooks.ts`, `useCameraView` i `selectDuration`. Bez postojów wszystkie obecne testy
   przechodzą bez zmian, a film jest identyczny.
2. Odbitka w 9:16 z kamerą „Śledzenie”. **Pokaż właścicielowi ruch**, nie sam zrzut.
3. Cały kadr, podpisy, przygaszanie reszty, kształty znaczników.
4. Panel, miejsce, oś czasu. **Pokaż właścicielowi.**
5. Pozostałe formaty i kamery, eksport wszystkich czterech plików.

## 9. Testy

- Zegar: brak postojów daje `T = t`; `rideTime(filmTime(t)) = t`; `t` nigdy się nie cofa; suma się zgadza; postój na początku,
  na końcu, dwa w jednym punkcie, dwa bardzo blisko.
- Trzy tempa, plik bez czasu, podróż z odpoczynkami, zmieniony zakres trasy, trasa z kilku dni.
- Miejsce: usunięte zdjęcie, usunięte miejsce, wyłączony postój, poza zakresem.
- Ciągłość: ostatnia klatka wyjścia i pierwsza po niej mają zdjęcie w tym samym miejscu (do 1 px), z kamerą i bez.
- Zdjęcia poziome, pionowe i kwadratowe w 9:16, 4:5, 1:1 i 16:9. Nazwa 0, 8 i 40 znaków.
- Ręcznie: MP4 1× i 2× zgodny z podglądem, GIF, PNG nad nagraniem, 10 postojów, stary projekt bez zmian.

## 10. Poza zakresem

Karuzela, kilka zdjęć na jednym postoju, klipy wideo zamiast zdjęć, muzyka, napisy do filmu, wersja „Pół na pół”.
Osobne pomysły na później: profil rysujący się z trasą, zwolnienie na szczytach, gotowe ujęcia, ruch na slajdach z danymi.
