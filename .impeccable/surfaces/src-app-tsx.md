---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/components/StartScreen.tsx","src/components/ExportDialog.tsx"]
---

## Scope

The editor shell and start screen (Operate mode): top bar, format index, canvas area, settings panel, export sheet. Users' designs on the canvas are content and stay outside this world. Desktop and tablet first; the phone layout is deferred by the owner (2026-12-05).

## Audience and job

Creative people improving their Instagram and social posts (owner, 2026-12-05), drawn from amateur athletes and travellers, turn a ride or trip into a finished post, story, carousel or video in one place. Avoid: a generic SaaS / Canva look.

## Direction contract

THESIS: The canvas is a map sheet. The editor refuses the white rounded-card SaaS editor and the dark pro studio; it frames every design as a printed topographic sheet with its coordinates, scale and sheet index.

OWN-WORLD: Full map palette with roles: forest green #1f3a2b owns the shell (top bar, template tray, floating toolbar), relief green #e3ebdb the sheet index, map paper #f4f1e6 under the canvas, water blue #1d6fa5 for selection, focus and links, route red #c8352b for the one primary action, contour brown #9a5b2e for relief lines. Archivo across its width axis: expanded caps for labels, condensed 800 for big sheet titles, italic for hints; tabular figures. 2px corners; the user's card floats with a lifted shadow like a print laid on the map.

STORY: The visitor sees their design at large scale, knows its exact export size, sees that one change reaches every format, and finds each element in the legend.

FIRST VIEWPORT: Forest shell (#1f3a2b; palette from the "odważniej" board: relief #d9e5c9, water #c4def0, contours ~.38) for the top bar (wide-tracked TRIPCARD, condensed SAMPLE RIDE, kind tag, undo/redo/settings, red POBIERZ) and the slide strip on the left as today (92px, thumbnails, add slide). Canvas toolbar on relief green: Jeden obraz / Karuzela, Edytuj trasę, format chips 4:5 9:16 1:1 16:9. Canvas: the route's own map at full strength (forest, contours, water, the route in red with white casing and km markers) inside a black-and-white map neatline, north arrow top-left, sheet cartouche top-right (ARKUSZ, size, template); the design floats on it, tilted 1°, under a dark floating toolbar; an elevation profile with the playhead runs along the bottom edge. Right 340px panel as today: dark tab bar, huge condensed STYL, subtabs, filter chips, 3-column live template grid.

FORM: Map sheet (topographic print), position 1 of 7 on the grounded list, chosen by the owner over the rolled "Trail waymarking" direction. seed:f44f3f6a19701b0a

SIGNATURE: the user's design laid as a print on the map of the place it came from; the sheet index and cartouche keep every format in view.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Owner rule: keep incumbent placement (slides on the side, templates in the Styl panel) and save space; the bottom template tray is a parked idea.
- Map scale bar as a card setting: docs/PLAN-podzialka-mapy.md.

- Whether graticule labels show the real route's coordinates or stay decorative.
- Carousel slides inside the sheet index.
- Phone layout (deferred).
