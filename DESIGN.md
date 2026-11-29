---
name: Tripcard
description: A browser editor that turns rides and trips into Instagram graphics and route videos.
colors:
  compass-brass: "#b68235"
  compass-brass-deep: "#7d5411"
  compass-brass-darker: "#5a3b0a"
  compass-brass-ink: "#3a270d"
  compass-brass-wash: "#fff3e4"
  chart-paper: "#f3f2f2"
  chart-paper-shade: "#eae9e9"
  drafting-ink: "#201f1d"
  drafting-ink-muted: "color-mix(in srgb, #201f1d 70%, transparent)"
  hairline: "color-mix(in srgb, #201f1d 16%, transparent)"
  hairline-strong: "color-mix(in srgb, #201f1d 35%, transparent)"
  graphite: "#2d2b2b"
  rust-red: "#a33a2c"
  on-brass: "#ffffff"
typography:
  display:
    fontFamily: "'Cormorant Garamond', Georgia, serif"
    fontSize: "34px"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.015em"
  headline:
    fontFamily: "'Cormorant Garamond', Georgia, serif"
    fontSize: "24px"
    fontWeight: 600
    lineHeight: 1.12
    letterSpacing: "-0.015em"
  title:
    fontFamily: "'Cormorant Garamond', Georgia, serif"
    fontSize: "18px"
    fontWeight: 400
  button:
    fontFamily: "'Cormorant Garamond', Georgia, serif"
    fontSize: "15px"
    fontWeight: 600
  label:
    fontFamily: "'Cormorant Garamond', Georgia, serif"
    fontSize: "13px"
    fontWeight: 600
    letterSpacing: "0.08em"
  body:
    fontFamily: "'Lora', Georgia, serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: "'Lora', Georgia, serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  caption:
    fontFamily: "'Lora', Georgia, serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
  kicker:
    fontFamily: "'Lora', Georgia, serif"
    fontSize: "12px"
    fontWeight: 400
    letterSpacing: "0.08em"
rounded:
  sm: "4px"
  lg: "7px"
  pill: "999px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "12px"
  space-4: "16px"
  space-5: "20px"
components:
  button-primary:
    backgroundColor: "{colors.compass-brass-deep}"
    textColor: "{colors.on-brass}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.compass-brass-darker}"
  button-primary-active:
    backgroundColor: "{colors.compass-brass-ink}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.drafting-ink}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
    height: "36px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.compass-brass-deep}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.rust-red}"
    typography: "{typography.button}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
  button-pressed:
    backgroundColor: "{colors.compass-brass-wash}"
    textColor: "{colors.compass-brass-ink}"
  input-text:
    backgroundColor: "transparent"
    textColor: "{colors.drafting-ink}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.sm}"
    padding: "8px 10px"
  tab:
    textColor: "{colors.drafting-ink}"
    typography: "{typography.caption}"
    padding: "10px 4px"
  tab-active:
    textColor: "{colors.compass-brass-deep}"
  subtab:
    textColor: "{colors.drafting-ink-muted}"
    typography: "{typography.caption}"
    rounded: "{rounded.pill}"
    padding: "5px 10px"
  subtab-active:
    textColor: "{colors.drafting-ink}"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.drafting-ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
  panel:
    backgroundColor: "{colors.chart-paper}"
    rounded: "{rounded.lg}"
    width: "380px"
  dialog:
    backgroundColor: "{colors.chart-paper}"
    rounded: "0px"
    padding: "24px"
    width: "520px"
  mode-card:
    backgroundColor: "{colors.chart-paper}"
    rounded: "{rounded.lg}"
    padding: "32px"
  contact-sheet:
    backgroundColor: "{colors.graphite}"
    padding: "20px"
---

# Design System: Tripcard

## Overview

**Creative North Star: "The Cartographer's Desk"**

The editor is a map-maker's table. Chart paper is the ground, drafting ink is the type, and compass brass is the one instrument on the desk: it draws the lines that say what is active, where focus is and where a photo will land. Everything sits flat on the paper and is separated by fine hairlines, the way a drafted sheet is ruled; only tools picked up off the desk (menus, dialogs, floating toolbars, toasts) cast a shadow.

The mood is calm and bookish, warm and analog. Type is serif throughout: Cormorant Garamond for headings, section labels and buttons, Lora for everything read or typed. Colour is paper greys and brass; there is no gloss, no gradient and no second accent in the chrome. Controls are refined and restrained: outlines, underlines and thin rings carry state, and one filled brass button marks the main action of a view.

This document covers the editor's own interface. The graphics people make with it (their fonts, templates, frames, route colours and map styles) are content, chosen per design, and follow none of these rules. The editor changes material only where it shows a finished design as an object: the export contact sheet lays every format on dark graphite to be judged like prints, and the preview in the trip map's corner sits on a dark mount.

**Key Characteristics:**
- Chart-paper ground (#f3f2f2), drafting-ink text (#201f1d), one brass accent.
- Brass is drawn as a line (underline, inset outline, ring, dashed drop zone), rarely as a fill.
- Serif everywhere: Cormorant Garamond to name things, Lora to read them.
- Flat surfaces divided by 1px hairlines; shadow only for floating layers.
- Small radii (4px controls, 7px work surfaces); floating sheets are square.
- Compact desktop panel (11 to 13px controls); larger type in the phone sheet.

## Colors

A warm, near-monochrome desk of paper greys and ink with a single brass instrument.

### Primary
- **Compass Brass** (#b68235): the line colour. Active tab underline (2px), active segment and drop-target outlines, slider fill and thumb ring, toggle knob, focus ring, the line art on the start screen, the caret in text fields. Not a text colour.
- **Compass Brass Deep** (#7d5411): brass that has to be read. Fill of the primary button, text of ghost buttons, active tabs, kickers and info icons.
- **Compass Brass Darker** (#5a3b0a): primary button hover; text on brass-tinted drop zones and layout tags.
- **Compass Brass Ink** (#3a270d): text on Compass Brass Wash; primary button press.
- **Compass Brass Wash** (#fff3e4): the fill of a pressed or selected item (pressed buttons, active list items and chips, the chosen layout thumbnail, the active slide label).

### Neutral
- **Chart Paper** (#f3f2f2): the ground of the page, the panel, dialogs, menus and cards.
- **Chart Paper Shade** (#eae9e9): one step down, for the canvas area behind the design, toasts and stat readout cells.
- **Drafting Ink** (#201f1d): all body text and icons.
- **Drafting Ink Muted** (ink at 70%): field labels, hints, captions, secondary metadata.
- **Hairline** (ink at 16%): every border and divider.
- **Hairline Strong** (ink at 35%): hovered field borders, slider track, toggle outline, colour swatch edge.
- **Graphite** (#2d2b2b): the export contact sheet, where finished designs are laid out to choose from. The small design preview in the corner of the trip map uses a lighter dark grey mount (`--neutral-deep`, #605d5d).
- **Rust Red** (#a33a2c): destructive buttons, delete icons, error text and error borders. Its soft form is Rust Red at 10%.

### Named Rules
**The Semantic Token Rule.** Component stylesheets use only the semantic tokens in `src/index.css` (`--accent`, `--accent-text`, `--border`, `--surface` and so on), never a palette step (`--color-accent-300`) or a literal colour. `src/theme.test.ts` enforces it, so a dark theme can later redefine the tokens alone.

**The Line-Not-Letter Rule.** Compass Brass (#b68235) draws lines; it is never used for text, which it can't carry at 13px on Chart Paper (about 3:1). Brass text uses Compass Brass Deep (#7d5411) or darker.

**The One Instrument Rule.** Brass is the only accent in the chrome. Other hues appear only where they carry a meaning of their own: Rust Red for destruction and errors, and the per-track colours of the animation timeline.

## Typography

**Display Font:** Cormorant Garamond (with Georgia, serif)
**Body Font:** Lora (with Georgia, serif)

**Character:** A literary pairing: a high-contrast Garamond names things and gives buttons the weight of a printed title; Lora, sturdier at small sizes, carries labels, hints and every value the user types.

### Hierarchy
- **Display** (600, 34px, 1.12, -0.015em): the Tripcard title on the start screen.
- **Headline** (600, 24px, 1.12, -0.015em): dialog titles; mode-card titles (26px) and status-card titles (22px) sit on either side of it.
- **Title** (400, 18px): the project name in the top bar.
- **Button** (600, 15px; 14px in small buttons): every button label, in Cormorant Garamond.
- **Label** (600, 13px, 0.08em, uppercase): panel section headings such as TRASY, set in Cormorant Garamond.
- **Body** (400, 14px, 1.5): running text, dialog copy, mode-card descriptions (line-height 1.55, `text-wrap: pretty`).
- **Body Small** (400, 13px, 1.5): field labels, inputs, selects, segments, list items.
- **Caption** (400, 12px): tab labels, subtabs, chips. Hints use it in italic and Drafting Ink Muted.
- **Kicker** (400, 12px, 0.08em, uppercase): small brass headers above a title (mode cards) and settings labels (muted, 0.1em).

### Named Rules
**The Name-and-Read Rule.** Cormorant Garamond names things (headings, section labels, buttons); Lora is for everything read or typed. Don't set a paragraph or an input in Cormorant Garamond.

**The Tabular Figures Rule.** Numbers that change or line up (slider values, stat readouts, zoom percent, hex codes, range labels) use `font-variant-numeric: tabular-nums`.

## Layout

The editor is one screen: a top bar, then the canvas and the settings panel side by side. The top bar (12px by 20px padding, a hairline beneath) holds the project name on the left and undo, redo, settings and the primary Download button on the right. Below it, the work area has 20px of padding and a 20px gap between the canvas area, which takes the remaining width, and a fixed 380px panel on the right (340px between 700px and 1023px wide).

The panel opens with a bar of five equal icon-and-caption tabs, then scrolls. Inside it, content runs at 16px top and 20px side padding, sections are separated by a hairline rule with 16px above, and controls within a section stack with a 12px gap. Subtabs (pills) sit above the sections they filter.

The spacing scale is 4, 8, 12, 16 and 20px (`--space-1` to `--space-5`); dialogs use 24px padding and start-screen cards 32px. The start screen is a centred column up to 1240px wide with three equal mode cards and a 20px gap, collapsing to one column under 900px.

On phones (640px and narrower) the panel becomes a bottom sheet with half and full heights over its own tab bar, its type steps up (12, 14 and 15px), and the canvas toolbar scrolls sideways with 36px touch targets. In portrait between 641px and 699px the canvas sits above the panel at 55% of the viewport height. Short landscape screens (520px tall or less) tighten the bars and narrow the panel. Safe-area insets are respected.

## Elevation & Depth

The system is flat. Surfaces sit on the paper and are told apart by hairlines and by the one-step tone shift between Chart Paper and Chart Paper Shade. Shadows exist only for layers lifted above the work: `md` (0 3px 10px, ink at 16%) for floating toolbars, toasts and status cards over the canvas; `lg` (0 12px 32px, ink at 22%) for dialogs, menus and popovers. `sm` (0 1px 2px, ink at 14%) seats small depicted objects, such as framed photo cells in layout thumbnails.

### Shadow Vocabulary
- **Seated** (`box-shadow: 0 1px 2px color-mix(in srgb, #2d2b2b 14%, transparent)`): small depicted objects only.
- **Floating** (`box-shadow: 0 3px 10px color-mix(in srgb, #2d2b2b 16%, transparent)`): toolbars over the canvas, toasts, status cards over the canvas.
- **Lifted** (`box-shadow: 0 12px 32px color-mix(in srgb, #2d2b2b 22%, transparent)`): dialogs, the project and settings menus, the colour popover.

### Named Rules
**The Flat Desk Rule.** Resting surfaces never cast a shadow; hairlines separate them. A shadow means the layer floats above the work and will go away.

## Shapes

Corners are small and practical. Controls (buttons, fields, segments, chips, list items, toolbars) use 4px. The two large work surfaces, the canvas area and the panel, and the start-screen cards use 7px. Floating sheets (dialogs, the project and settings menus) are square-cornered, like loose sheets of paper. Full pills are kept for subtabs and the colour picker's hue strip; the toggle track is a 20px-tall capsule, and slider thumbs are circles.

Lines are the main form language: 1px hairlines for borders and dividers, a 2px brass underline for the active tab, a 1px inset brass outline for the active segment, a 2px dashed brass border for drop targets and carousel seams, a dashed hairline around empty states. Icons and line art are drawn with round-capped strokes (1.5px icons, 2px start-screen art) rather than fills.

## Components

### Buttons
Restrained: outlines by default, one brass fill per view.
- **Shape:** gently squared corners (4px); medium 36px tall with 8px by 14px padding, small 30px tall with 5px by 10px; icon buttons 30px square.
- **Primary:** Compass Brass Deep fill (#7d5411), white Cormorant Garamond 600 label. Used once per view for the main action (Download, Download PNG, the mode-card actions).
- **Hover / Focus:** primary darkens to #5a3b0a, then #3a270d on press; secondary and ghost gain a 7% ink or 10% brass tint. Keyboard focus draws a 2px Compass Brass outline 2px out; mouse clicks don't. Transitions run 0.15s ease.
- **Secondary:** transparent with a hairline border and ink label.
- **Ghost:** borderless, Compass Brass Deep label.
- **Danger:** transparent, Rust Red label and a half-strength Rust Red border.
- **Pressed (toggle buttons):** Compass Brass Wash fill, brass border, Compass Brass Ink label.
- **Disabled:** 45% opacity, not-allowed cursor.

### Segmented control
- **Style:** a hairline-bordered strip (4px corners) of equal cells divided by hairlines; 13px labels, 7px by 8px padding.
- **State:** hover tints 7% ink; the active cell gets a 1px inset brass outline and Compass Brass Deep text. Wrapping variant lays cells in a three-column grid where each cell draws its own edge.

### Tabs and subtabs
- **Panel tabs:** five equal cells, icon above a 12px caption; hover tints 6% ink; the active tab turns Compass Brass Deep with a 2px brass underline over the bar's hairline.
- **Subtabs:** muted 12px pills without borders; the active one turns ink on a 9% ink tint. When a tab has more than four pages, split between its own and those added by features (Trasa: Linia, Efekty, Zakres, Na trasie, Dane, then Mapa and Plan podróży), the two groups sit in two rows, the group holding the default page first; otherwise one wrapping row. On phones it is always one sideways-scrolling row. The Kadr / Mapa view switch reuses the underline treatment.

### Inputs / Fields
- **Style:** transparent background, hairline border, 4px corners, 8px by 10px padding, 13px Lora, brass caret. Labels sit 6px above in Drafting Ink Muted.
- **Focus:** the border turns Compass Brass; hover strengthens it to Hairline Strong.
- **Sliders:** a 3px track filled brass to the value over Hairline Strong, a 14px Chart Paper thumb with a 1.5px brass ring, and an editable tabular value with its unit.
- **Toggles:** a 36 by 20px capsule outlined in Hairline Strong with a grey knob; on, the outline and knob turn brass and the knob slides 16px.
- **Colour:** a 42 by 34px swatch beside an uppercase tabular hex field; the picker opens in a square-shadowed popover.
- **Error / Disabled:** errors in 12px Rust Red; disabled fields and locked groups drop to 45% opacity.

### Lists and chips
- **Item lists and chips:** hairline-bordered rows or tags (4px corners, 12 to 13px text); the active item takes the Pressed treatment.
- **Element rows:** a 16px icon, a truncating label, muted metadata, and a delete button that shows a Rust Red tint on hover or focus.

### Dialogs, menus and toasts
- **Dialog:** a square Chart Paper sheet up to 520px wide, hairline border, Lifted shadow, 24px padding, a 24px Cormorant Garamond title and right-aligned actions, over a 35% graphite backdrop.
- **Menus:** square sheets with the Lifted shadow; rows are divided by hairlines and hover with a paper tint and a 2px brass bar on the left edge.
- **Toast:** a Chart Paper Shade bar with the Floating shadow and an underlined brass link for its action. On wide screens it sits at the right end of the canvas toolbar, off the design, and drops 8px into place; on narrow screens it is centred near the canvas bottom, rises 8px into place, and wraps within the canvas width. Keyboard shortcuts in it are hidden on touch screens.

### Status card
Empty and error states: a centred column inside a dashed hairline border (solid for errors), a 32px stroked icon in brass (Rust Red for errors), a 22px Cormorant Garamond title and a muted line of text no wider than 260px. Over the canvas it gets a Chart Paper fill and the Floating shadow.

### Mode card (signature)
The three starting points on the start screen. A Chart Paper card (7px corners, hairline border, 32px padding) with a brass kicker, a 26px Cormorant Garamond title, a paragraph, a line drawing in 2px round-capped Compass Brass (a route, dotted stops, collage frames) and a primary action with a muted note beside it. Dragging a file over a card outlines it in brass.

### Export contact sheet (signature)
The Download dialog shows the design in every format on a Graphite sheet, each frame on the transparency checkerboard with its format name and size in Chart Paper type beneath. The chosen frames carry a brass check. It is the one dark surface in the editor, so the finished designs read like prints laid out for selection.

## Do's and Don'ts

### Do:
- **Do** use only the semantic tokens from `src/index.css` in component stylesheets (The Semantic Token Rule).
- **Do** show state with a brass line: a 2px underline for the active tab, a 1px inset outline for the active segment, a 2px outline 2px out for keyboard focus.
- **Do** keep a single filled Compass Brass Deep (#7d5411) button per view, for its main action.
- **Do** set headings, section labels and buttons in Cormorant Garamond 600, and everything read or typed in Lora.
- **Do** separate panel sections with a hairline rule and an uppercase 13px Cormorant Garamond label (0.08em tracking).
- **Do** use tabular figures for values that change or line up.
- **Do** give touch targets at least 36px on coarse pointers and in the phone canvas toolbar.
- **Do** honour `prefers-reduced-motion`; motion stays at 0.15 to 0.24s.

### Don't:
- **Don't** set text in Compass Brass (#b68235); brass text uses #7d5411 or darker (The Line-Not-Letter Rule).
- **Don't** write a literal colour or a palette step (`--color-*`) in a component stylesheet.
- **Don't** put a shadow on a resting surface; use a hairline (The Flat Desk Rule).
- **Don't** round floating sheets; dialogs and menus are square.
- **Don't** add a second accent hue for interface states; only Rust Red and the timeline track colours carry their own meaning.
- **Don't** apply these rules to the user's designs on the canvas; templates, fonts and frames there are content.
