# Tripcard

A browser editor that turns a bike ride, hike, road trip or holiday into Instagram-ready graphics and short videos.
Load GPX files from Garmin, Strava or Komoot, or plan the trip from stops on a map, add your photos, and get posts,
stories, carousels and animated route videos: a photo collage, the route drawn on top, a stats header and your own
captions. Everything runs in the browser, with no account, and photos never leave your computer.

The interface is in Polish and English: it follows the browser's language, and the choice can be changed on the start
screen or under the gear. It works on a desktop, a tablet and a phone.

![Editor: a two-day route over a photo collage, with kilometre markers and a stats header](docs/screenshots/editor.jpg)

## Why

A trip write-up is usually a handful of photos and a map from a training app, and putting them together into one
coherent graphic takes several programs. Tripcard does it in one place:

- **GPX is optional.** Make a photo collage on its own and add the route when you need it, or plan the trip from
  stops on a map without any file.
- **Photos are optional.** With no photos you export a transparent PNG of the route to lay over a photo in Instagram.
- **One project, many formats.** The same design comes out as a 4:5 post, a 9:16 story, a 1:1 square and a 16:9 frame,
  as a carousel or as an animated video.

## Getting started

The start screen offers three kinds of project:

- **Activity** (*Aktywność*): load a GPX file; speed, gradient, elevation profile and stats are worked out from it.
- **Trip** (*Podróż*): pick places on a map and how you travelled between them; no file needed.
- **Photos only** (*Same zdjęcia*): a collage or carousel with no map and no route.

A loaded route opens as a finished post (a map behind it and the Paper style), which you can keep or make transparent.
A project can change kind later. `sample.gpx` in the repository is a short ride to try it with.

![Start screen: Activity, Trip and Photos only](docs/screenshots/start.jpg)

## Features

**Photos and layouts**
- Grids for 1–4 photos and their variants, plus scrapbook layouts with polaroid frames (a fan, a pile, a cascade, pinned prints and more).
- Pan and zoom a photo inside its slot, a "whole photo" mode over a blurred fill, gaps, margins and frames.
- A strip of loaded photos: click a photo or drag it onto a slot. Files can also be dropped straight from the disk.
- Photos with a location or time in their EXIF data are matched to places on the route.
- A film look for photos (grade, lifted blacks, grain) and a palette picked from your photos.

**Carousels**
- One wide photo split evenly into 2–5 slides (panorama), or a separate layout per slide (series).
- The route, captions and map stickers can run across slide borders; a series can be shown whole to place them on a
  seam. Each slide is its own file.

![A panorama carousel: one wide photo split into two slides](docs/screenshots/carousel.jpg)

**Route**
- Several GPX files as consecutive days, each with its own colour and line style.
- A natural or schematic (right-angled) line, neon, dashed, hand-drawn, outlined or as a sticker, with the rest of
  the route faded; choose the visible part and the drawing progress.
- Colour along the route by elevation, gradient, speed or heart rate, with a legend.
- Kilometre markers (every 10, 25 or 50 km) and places along the route with names, photos or one of 87 hand-drawn
  icons in 8 groups.
- An elevation profile and a stats header: distance, elevation gain, moving time, speed (per day where it applies).

**Map background**
- Map styles from OpenFreeMap (light, colourful, bold, dark, fiord) and Esri satellite imagery, with labels and
  hill shading, or recoloured from the current style.
- The map zooms and moves on the frame.
- A hand-drawn **sketch** map: coastlines, lakes, rivers, roads and towns (as little houses or dots) from
  OpenStreetMap, drawn with a trembling pen. Paper, roads and rivers, place names, the coastline and the water's
  marking (hatching, watercolour or none) can each be switched.
- **Paper mountains**: the terrain cut from sheets of card with shadows between them, lakes as cut-outs and the route as
  a twisted thread between two pins. Three sets of colours, 4 to 16 layers, optional summit names.
- Moods that fade, tint or blur the map.
- **Map stickers**: a piece of map cut around the route, to the shape of the country it crosses, or as a window, in a
  circle, rounded or stamp frame. Each sticker has its own look (journal, notes, sticker, sketch), edge, shadow, zoom
  and rotation, shows the whole route or one day, and can label towns. The map inside can be moved by mouse or finger.

**Journey planning**
- Search for places as you type (Photon) or for an exact name (Nominatim), click them on the map and reorder them.
- Travel by car, bike, on foot, by train, by ferry or by plane. A leg follows the roads (BRouter), runs straight or
  curves as an arc; flights take the great-circle arc. Cars have seven marker looks.

**Text and style**
- Captions in 48 self-hosted fonts grouped by theme, in a searchable picker; one font for everything in a click. Your
  own font file can be added too (kept in the browser).
- Text on a curve (wave, arc, bulge), outlines, hard shadows, typing animation, badges and route captions.
- 27 style templates in six groups (basic, natural, retro, dark, stickers, posters). A click previews a template
  on the frame; apply it whole or only some of its parts (fonts, route, frame, colours, layout, places, effects,
  photo look). Save your own. New texts, badges and places take the look of the chosen style.
- Backgrounds: transparent, a colour, a gradient (presets, angle, film grain, smoothing) or a map, with automatic
  text contrast. Frames around the whole design: postcard, stamp, postmark, ticket and album; a date stamp (from the
  route's time or set by hand).
- Elements and framed photos keep a layer order you can change.

![Style templates: a click previews Navy on the frame](docs/screenshots/templates.jpg)

**Animation and video**
- The route draws itself over time, with the header, places and stats coming in on a timeline you can edit.
- Pacing: constant, eased or by the recorded speed; a marker at the line's end.
- Camera: static, following, fly-over or panorama.
- Video export as MP4, WebM, GIF or a ZIP of transparent PNG frames (for DaVinci or Premiere), up to 4K, at 24, 30
  or 60 fps, with an optional postcard inset in a corner.

![The route half drawn, with the stats counting up and the timeline on the right](docs/screenshots/animation.jpg)

![Video export: format, frame rate, aspect ratio and quality](docs/screenshots/video.jpg)

**Formats and export**
- Post 4:5 (1080×1350), story/reels 9:16 (1080×1920), square 1:1 (1080×1080) and 16:9 (1920×1080), also at 2×.
- Each format has its own layout: captions and the route lay themselves out, and the story avoids Instagram's
  interface. Anything moved by hand keeps its place in that format.
- The download dialog shows the real design in every format. Several formats or slides go into one ZIP; a single
  file downloads directly. On a phone the result can go straight to the share menu.
- Any element on the frame (a text, the route, a map sticker…) downloads as its own transparent PNG or copies to the
  clipboard.

![Download: post, story and square in one ZIP](docs/screenshots/export.jpg)

**Phone and tablet**
- On a phone the panel is a bottom sheet with four tasks (Look, Texts, Photos, More), with touch-sized controls; a
  tablet gets its own layout.

<img src="docs/screenshots/phone.jpg" alt="The editor on a phone: a template preview in the bottom sheet" width="390">

## Running it

You need Node.js.

```bash
npm install
npm run dev        # development server
npm test           # tests (Vitest)
npm run typecheck
npm run lint
npm run build
```

## Stack

React 19, TypeScript, Vite, Konva (react-konva) for the scene, Zustand for state with undo and redo, MapLibre GL for
map tiles, Mediabunny and gifenc for video, i18next for the Polish and English interface, Vitest for tests. Fonts
are self-hosted (`@fontsource`) and load only when used; the map library and the video muxer load on demand too.

## Architecture

- `src/store/` — Zustand split into slices (`ui`, `media`, `route`, `routeSource`, `stats`, `elements`, `series`,
  `templates`) and `history.ts` (undo/redo of the whole document). `INITIAL_DOCUMENT` in `store/document.ts` is the
  one list of what a document is: history, the export snapshot and the template preview all take their keys from it.
- `src/store/derived.ts` — memoised calculations (projection, stats, progress split); `selectors.ts` — hooks.
- `src/features/` — self-contained features (animation, camera, data colouring, elevation profile, map, map
  sticker, stamp, stats, travel, video export). Each registers its panel sections, canvas elements and
  store slice through the registries in `src/core/`, so the app does not import them directly.
- `src/core/` — the shared engine: formats, canvas element registry, route geometry and painting, background
  kinds, the export frame source and the panel registry.
- `src/services/video-encoding/` — video encoding (WebCodecs + Mediabunny, gifenc, PNG frames), with a fake for tests.
- `src/i18n/` — interface texts: `pl.ts` is the source and the fallback, `en.ts` its translation.
- `src/utils/` — pure domain functions with `*.test.ts` tests: GPX parser, geometry, photo layouts, format reflow,
  templates, frames (`wrappers/`), export and ZIP.
- `src/components/` — the Konva scene (`CanvasStage`, `PhotoLayer`, `RouteGroup`…), `panel/` for the panel tabs,
  `fields/` and `ui/` for shared controls.

Rules:

- Place labels are anchored as a position on the track (`trackPos`), not as pixels.
- Editor-only elements are named `ui-only` and hidden when exporting.
- The 4:5 layout is the source; the other formats are derived from it and manual changes are stored per format.
- Only look-and-feel preferences, the language and your own templates are kept in `localStorage` (`partialize` +
  `version`/`migrate`); your own fonts live in IndexedDB. Photos and routes never leave the browser.
- Every interface text goes through `src/i18n/`, in both languages.

## Shortcuts

| Shortcut | Action |
| --- | --- |
| Ctrl+Z / Ctrl+Shift+Z, Ctrl+Y | undo / redo |
| Delete, Backspace | delete the selected element |
| Arrows (+Shift) | move the selected element by 1 px (10 px) |
| Ctrl+] / Ctrl+[ (+Shift) | bring the selected element forward / back (to the front / back) |
| Esc | leave a template preview / stop adding a place / finish editing the route / deselect |
| Double-click on text | edit in place (Enter for a new line, Ctrl+Enter or a click outside confirms, Esc cancels) |
| ← / → | previous / next slide in a series |
| Ctrl+D | duplicate the current slide in a series |
| Delete (no selection) | remove the current slide in a series |

## Map data

Map tiles and the sketch's features come from OpenFreeMap and OpenStreetMap, hill shading and the paper mountains' heights from the AWS Terrain Tiles,
satellite imagery from Esri World Imagery (non-commercial use with attribution), place search from Photon and
Nominatim, and routing from BRouter. The map's credit stays on the graphic, as its licence requires; it can be moved,
resized and recoloured.
