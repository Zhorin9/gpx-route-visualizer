---
name: Tripcard
description: A browser editor that turns rides and trips into Instagram graphics and route videos.
colors:
  forest: "#1f3a2b"
  forest-raised: "#2f4a3a"
  on-forest: "#f4f1e6"
  on-forest-muted: "#c9d8bd"
  forest-line: "color-mix(in srgb, #f4f1e6 22%, transparent)"
  relief: "#e3ebdb"
  relief-line: "#b9c7ad"
  relief-control-line: "#9fb092"
  map-paper: "#f4f1e6"
  map-paper-light: "#fbfbf8"
  map-paper-shade: "#ece7da"
  terrain: "#d9e5c9"
  water: "#c4def0"
  water-blue: "#1d6fa5"
  water-blue-deep: "#0f4f7a"
  water-blue-wash: "#e8f1f8"
  water-on-forest: "#7fb8e0"
  route-red: "#c8352b"
  route-red-deep: "#a82a21"
  contour-brown: "#9a5b2e"
  ink: "#1c1e1c"
  ink-muted: "#4f5a4b"
  hairline: "color-mix(in srgb, #1c1e1c 16%, transparent)"
  danger: "#b3261e"
typography:
  sheet-title:
    fontFamily: "'Archivo Variable', Archivo, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 800
    fontStretch: "62%"
    lineHeight: 0.85
    textTransform: "uppercase"
  display:
    fontFamily: "'Archivo Variable', Archivo, system-ui, sans-serif"
    fontSize: "clamp(48px, 7vw, 84px)"
    fontWeight: 800
    fontStretch: "62%"
    lineHeight: 0.9
    textTransform: "uppercase"
  project-name:
    fontFamily: "'Archivo Variable', Archivo, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 800
    fontStretch: "62%"
    textTransform: "uppercase"
  dialog-title:
    fontFamily: "'Archivo Variable', Archivo, system-ui, sans-serif"
    fontSize: "36px"
    fontWeight: 800
    fontStretch: "62%"
    textTransform: "uppercase"
  wordmark:
    fontFamily: "'Archivo Variable', Archivo, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 800
    fontStretch: "125%"
    letterSpacing: "0.24em"
    textTransform: "uppercase"
  label:
    fontFamily: "'Archivo Variable', Archivo, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    fontStretch: "112%"
    letterSpacing: "0.14em"
    textTransform: "uppercase"
  button:
    fontFamily: "'Archivo Variable', Archivo, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 600
  body:
    fontFamily: "'Archivo Variable', Archivo, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    fontVariantNumeric: "tabular-nums"
  caption:
    fontFamily: "'Archivo Variable', Archivo, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: "2px"
  lg: "2px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "20px"
components:
  top-bar:
    backgroundColor: "{colors.forest}"
    textColor: "{colors.on-forest}"
    padding: "8px 18px"
  button-download:
    backgroundColor: "{colors.route-red}"
    textColor: "#ffffff"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    height: "36px"
  button-download-hover:
    backgroundColor: "{colors.route-red-deep}"
  button-primary:
    backgroundColor: "{colors.forest}"
    textColor: "{colors.on-forest}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.forest-raised}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.water-blue-deep}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.danger}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
  button-pressed:
    backgroundColor: "{colors.water-blue-wash}"
    textColor: "{colors.water-blue-deep}"
  segment-active:
    backgroundColor: "{colors.forest}"
    textColor: "{colors.on-forest}"
  format-chip-active:
    backgroundColor: "{colors.water-blue}"
    textColor: "#ffffff"
  tab:
    backgroundColor: "{colors.forest}"
    textColor: "{colors.on-forest-muted}"
  tab-active:
    backgroundColor: "{colors.map-paper-light}"
    textColor: "{colors.ink}"
  canvas-toolbar:
    backgroundColor: "{colors.relief}"
    borderColor: "{colors.relief-line}"
  panel:
    backgroundColor: "{colors.map-paper-light}"
    rounded: "0px"
    width: "360px"
  slide-rail:
    backgroundColor: "{colors.forest}"
    textColor: "{colors.on-forest}"
  element-toolbar:
    backgroundColor: "{colors.forest}"
    textColor: "{colors.on-forest}"
  dialog:
    backgroundColor: "{colors.map-paper}"
    rounded: "0px"
    padding: "24px"
    width: "520px"
  dialog-title-band:
    backgroundColor: "{colors.forest}"
    textColor: "{colors.on-forest}"
    typography: "{typography.dialog-title}"
  toast:
    backgroundColor: "{colors.relief}"
    borderColor: "{colors.relief-line}"
  mode-card:
    backgroundColor: "{colors.map-paper-light}"
    borderColor: "{colors.ink}"
    padding: "28px"
  contact-sheet:
    backgroundColor: "{colors.terrain}"
    padding: "20px"
---

# Design System: Tripcard

## Overview

**Topographic map sheet.** The editor is dressed as a printed map: a deep forest shell (top bar, slide rail, tab bar, floating tools), map paper for the work surfaces, relief green for the canvas toolbar, water blue for what is selected, route red for the one main action, and contour brown for guides. The preview sits on a map sheet: a cartouche naming the sheet, a north arrow, the route's elevation along the bottom edge and, by default, a dimmed map of the route's area under the card.

The audience is creative people improving their social posts, so the interface has character, but **it never outshines the post**: the card is the brightest, sharpest thing on screen; the map behind it is dimmed by default and can be turned off.

The layout is the familiar one: project and Download on top, slides on the side, the canvas with formats above it, settings in the panel with templates under Styl. The world changes the look, not where things are.

Design for desktop and tablet first. A phone keeps the bare card: no sheet frame, no map behind.

## Colors

### Roles

- **Forest `#1f3a2b`** is the shell: top bar, slide rail, tab bar, the element toolbar over the card, dialog title bands, the start screen's header. Text on it is map paper `#f4f1e6`, secondary text `#c9d8bd`, focus `#7fb8e0`.
- **Map paper `#f4f1e6` / `#fbfbf8`** is the ground of the canvas and the panel.
- **Relief green `#e3ebdb`** is the canvas toolbar and toasts, lined in `#b9c7ad`.
- **Water blue `#1d6fa5`** marks selection and focus: the active format, pressed chips, links (`#0f4f7a` for text).
- **Route red `#c8352b`** is the one main action, Download, and the animation playhead. Nothing else is filled red.
- **Contour brown `#9a5b2e`** draws guides: the elevation strip, map contours.
- **Terrain `#d9e5c9` and water `#c4def0`** colour the drawn maps (start screen, download sheet, map behind).
- **Danger `#b3261e`** marks loss: outlined, never filled.

### Named Rules

- **No striped neatline.** The black-and-white map border was tried and dropped: frames and windows stay plain.
- **One red.** Filled route red is reserved for Download (and its counterparts inside the download dialog). A destructive confirmation is an outlined red button.
- **Semantic tokens only.** Stylesheets use the semantic tokens of `src/index.css` (`--shell`, `--route`, `--accent`…), never palette steps or literal colours; `theme.test.ts` enforces it.
- **The user's card is not themed.** Templates, card typefaces and card colours belong to the user's design; none of these rules apply inside the card.

## Typography

**Archivo** (variable, with its width axis) is the interface type. Card typefaces (Cormorant Garamond, Lora and the template fonts) stay as content fonts only.

### Hierarchy

- **Sheet titles** (the open tab's name, dialog titles, start columns): weight 800 at width 62%, uppercase, tight leading.
- **Labels** (section headers, settings labels, the cartouche): 12px, weight 700, width 112%, tracked 0.14em, uppercase.
- **Wordmark**: 15px, weight 800, width 125%, tracked 0.24em.
- **Body**: 14px regular, tabular numbers throughout; hints may be italic.
- Nothing in the interface goes below 12px.

### Named Rules

- **No kicker above a heading.** A label never sits as its own line over a title; the title carries the name.

## Layout

Top bar (forest) → canvas toolbar (relief: frame mode, edit route, map behind, format chips 4:5 · 9:16 · 1:1 · 16:9) → canvas, with the slide rail on its side and the 360px panel on the right. The work area has no gaps or rounded cards around it: regions meet edge to edge to give the post the room.

## Elevation & Depth

Flat regions; shadow only for things that float: the card on its sheet, the element toolbar, menus, dialogs, toasts, start cards.

## Shapes

2px corners everywhere in the interface. Circles only where the object is round (toggles, the north arrow's dot, stops).

## Components

### Sheet frame (signature)
`SheetFrame`: cartouche "ARKUSZ 9:16 · 1080×1920 · template" top-left, north arrow top-right, elevation strip (`features/elevation-profile` data) along the bottom with a red tick following the animation preview. Decoration only: `aria-hidden`, no pointer events, not exported.

### Map behind (signature)
`SheetMap`: a still MapLibre map in the interface's map colours, route in red, fitted so the line runs on from under the card. **Mapa w tle: Wył. / Przygaszona / Pełna** (dimmed by default, opacity 0.6), in the canvas toolbar and Settings, remembered with the preferences. Off for collages, without a route, on phones and when the map cannot load. Never exported.

### Buttons
Primary is forest; Download is route red with tracked capitals; secondary is outlined ink; ghost is water-blue text; danger is outlined red.

### Segmented control and tabs
The active segment fills forest. Panel tabs sit on a forest bar; the open tab turns map paper and its name repeats below as a condensed sheet title.

### Dialogs, menus and toasts
Dialogs open under a forest title band. Menus are paper sheets with a shadow. Toasts sit on relief green; an error toast has a red edge.

### Status card
Condensed uppercase title; the file-error card has a 1.5px red border and a forest button to pick another file.

### Start screen
Forest header with the question in display type; three equal columns (Aktywność, Podróż, Same zdjęcia) on a drawn map, each with a slightly tilted example post (stamped "Przykłady"), a condensed name, a short description and a forest button. Dragging a file over a column turns it into a dashed water-blue drop zone; the canvas uses the same drop zone.

### Download
Formats shown at scale on a terrain-green sheet; one red Download button.

## Do's and Don'ts

### Do:
- Keep the post the brightest thing on screen; dim or drop decoration before it competes.
- Keep placement: slides on the side, templates in Styl, formats above the canvas.
- Use condensed capitals for names of places in the interface (sheets, dialogs, columns) and tracked capitals for labels.

### Don't:
- Don't fill anything red except Download.
- Don't add new big regions (a template tray under the canvas is a parked idea, see `docs/PLAN-redesign-mapa.md`).
- Don't bring the map world into the user's card.
