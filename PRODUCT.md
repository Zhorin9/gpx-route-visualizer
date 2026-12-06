# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences carry equal weight; neither leads product decisions.

- **Amateur athletes**: cyclists, runners and hikers with a GPX file from Garmin, Strava or Komoot who want to post a ride, run or hike on Instagram with its route, profile and stats.
- **Travellers**: people posting a holiday or a trip, where photos and places come first and a GPX file exists only sometimes.

Both come to it as creators: people who want their Instagram and other social posts to look better and more their own, so the editor itself should feel like a creative tool with character, not a generic form.

The job is the same for both: turn a trip into a finished post, story, carousel or route video without putting it together across several programs.

The interface is Polish first (the default and the fallback) with English as a full second locale, chosen from the browser language or the user's saved choice.

## Product Purpose

Tripcard is a browser editor that turns a bike ride, hike, road trip or holiday into Instagram-ready graphics and short videos: a photo collage, the route drawn on top, a stats header and the user's own captions. Success means a coherent, posted-ready design made in one place, from whichever inputs the user has.

## Positioning

A training app's share card gives a route, and a generic design editor gives a layout. Tripcard is the one place where the route, the photos, the map and the captions become one finished design, and that design comes out in every format the user needs. Three claims carry it:

1. **Finished design, one place.** GPX, photos, map and captions end as one designed graphic, not as parts to assemble elsewhere.
2. **One project, every format.** Post, story, square, 16:9, carousel and animated video all come from the same design.
3. **Route craft.** Hand-drawn sketch maps, colouring by elevation, gradient, speed or heart rate, route line styles, and a route that draws itself in video go further than any generic editor.

## Operating Context

- **Starting points.** Three kinds of project: *Aktywność* / Activity (load a GPX file), *Podróż* / Trip (search for or click stops on a map and choose how each leg was travelled: car, bike, on foot, train, plane), and *Same zdjęcia* / Photos only (a collage or carousel with no map and no route). A project can change kind later.
- **Inputs.** GPX files, one per day for multi-day routes; photos from disk, matched to the route by EXIF location or time; places from Photon search; legs routed by BRouter; map tiles from OpenFreeMap/OpenStreetMap and Esri World Imagery.
- **Outputs.** Instagram post 4:5 (1080×1350), story/reels 9:16 (1080×1920), square 1:1 (1080×1080) and 16:9 (1920×1080), each also at 2×; carousels as one file per slide; MP4, WebM, GIF or a ZIP of transparent PNG frames for DaVinci or Premiere, up to 4K; a transparent PNG of the route to lay over a photo inside Instagram; a single element as PNG or to the clipboard. Several files download as one ZIP.
- **Destination platforms.** Instagram (post, story, carousel, reels) and YouTube; the editor marks the zones their interfaces cover, and the 9:16 layout avoids them.
- **Devices.** Desktop with mouse and keyboard shortcuts, and mobile web with touch.

## Capabilities and Constraints

- **Every input is optional.** A collage needs no GPX; a route needs no photos; a trip needs no file.
- **No account, no own server.** Everything runs in the browser and public services are called from it directly. Photos and routes never leave the device; only stop coordinates and the map area reach outside services. The weather sticker asks Open-Meteo (no key) for the route's day, sending the middle point rounded to about 1 km and the trip's dates, widened by a day on each side. `localStorage` keeps only look-and-feel preferences and the user's own templates; user fonts live in IndexedDB.
- **Offline-tolerant.** A GPX route works without a network. When the map, planner or sketch background can't be fetched, the editor says so and falls back (a straight line, no map background, route only).
- **Map licences are respected.** The map's credit stays on the exported graphic. It can be moved, resized and recoloured, but not removed. Esri World Imagery is licensed for non-commercial use with attribution, so any change to the business model has to revisit it.
- **4:5 is the source layout.** Other formats are derived from it; anything moved by hand keeps its place per format.
- **The whole document is undoable**, including loading files and route changes.
- **Terminology.** Project kinds: Activity / Aktywność, Trip / Podróż, Photos only / Same zdjęcia (a collage). A multi-file route is made of days (route parts). A carousel is either a panorama (one wide photo split across 2–5 slides) or a series (a separate layout per slide). Places on the route are anchored as positions along the track.
- **Undecided.** Public launch, distribution and business model (free, paid or freemium) are not decided.

## Brand Commitments

- **Name.** Tripcard. The mark is `public/favicon.svg`.
- **Voice, as the shipped copy uses it (not separately confirmed).** Plain, concrete sentences in the second person that say what will happen and what is kept or removed, for example before a project changes kind. No hype.

## Evidence on Hand

- Screenshots of the editor, style templates, multi-format export and a carousel in `docs/screenshots/`.
- `sample.gpx`: a short ride to try the editor with.
- In-product content: 27 style templates in six groups, 23 hand-drawn place icons, 53 self-hosted fonts.

There are no testimonials, user numbers, reviews, press, pricing or public URL. Future work must not invent them.

## Product Principles

1. **The output is the product.** Every control ends in a frame that's ready to post; the editor serves the design on the canvas.
2. **One design, every format.** A change made once carries to every format, slide and video; a manual adjustment stays where the user put it.
3. **The route is designed, not screenshotted.** Route lines, maps and data colouring are where Tripcard goes further than a generic editor, so they get the depth.
4. **No project kind is second-class.** Activity, Trip and Photos only serve two equal audiences; a missing GPX file, photo or map is a normal starting point, not an empty state to apologise for.
5. **Nothing leaves the browser that doesn't have to.** No account, no upload of photos or routes, and outside services see only what they need.
