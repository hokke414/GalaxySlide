# `.glx` format reference

GalaxySlide presentations are saved as **`.glx`**, a UTF-8 text format designed to be readable by both people and AI agents. It looks like HTML:

```html
<!-- GalaxySlide presentation (.glx) -->
<deck version="1" width="1280" height="720" title="Hello">
  <meta author="Your name">A short description.</meta>
  <theme background="#0A0C16" surface="#141A2E" text="#F4F6FF" muted="#98A2C0"
         accent="#7C5CFF" accent-2="#22D3EE" border="#2A3150"
         font="'Inter', system-ui, sans-serif"
         heading-font="'Inter', system-ui, sans-serif"
         mono-font="'JetBrains Mono', monospace" radius="18" />
  <slide name="Title" background="$background">
    <notes>Speaker notes live here.</notes>
    <text left="88" top="120" width="900" height="140" font-size="72"
          font-weight="800" color="$text">Hello, .glx</text>
    <rect left="88" top="300" width="420" height="220" background="$surface"
          border-color="$border" border-width="1" border-radius="20" />
  </slide>
</deck>
```

The editor stores the same document as a typed in-memory model; `.glx` is the single source of truth on disk.

Agents that edit this format should follow [skills/edit-glx/SKILL.md](../skills/edit-glx/SKILL.md) and [docs/ai-editing.md](ai-editing.md). This document is the attribute and parser specification.

---

## Design rules

- **One tag per block.** Layout stays scannable in a diff.
- **CSS-like attributes.** `left`, `top`, `width`, `height`, `color`, `background`, `font-size`, `border-radius`.
- **Plain text.** No binary container. Images are data URLs inside `<data>` blocks.
- **Stable names/ids.** Add `id="intro-title"` or `name="Intro title"` when an agent or script needs to find a block reliably.
- **Theme tokens.** `$accent`, `$text`, etc. resolve against `<theme>`; literal colors also work.
- **Forward compatible.** Unknown tags are reported as warnings and skipped; unknown attributes are ignored.

Extension: `.glx` · MIME type: `text/plain` · Encoding: UTF-8 · Root element: `<deck>`.

---

## Coordinates and units

All geometry is expressed in **slide units**. The default canvas is `1280 × 720` (16:9). Coordinates are absolute and may be negative or extend outside the canvas (the slide clips overflow).

| Attribute | Meaning |
|---|---|
| `left`, `top` | Top-left position |
| `width`, `height` | Size |
| `rotate` | Clockwise degrees; `rotate="15"` or `rotate="15deg"` |
| `opacity` | `0`–`1`, or `0`–`100%` |
| `blur` | Gaussian blur in slide units / `px` |

`px` suffixes are accepted for lengths, `deg` for rotation, `%` for opacity. Unitless numbers are recommended for coordinates.

---

## Colors and theme tokens

A color value can be:

- a hex color: `#7C5CFF`
- any CSS color: `rgba(124,92,255,.5)`, `hsl(...)`, `transparent`
- a theme token: `$accent`, `$text`, `$border`, …
- a CSS gradient for `background` / `slide background`:
  `linear-gradient(135deg, #7C5CFF, #22D3EE)` or `linear-gradient(90deg, $accent, $accent2)`

Available tokens:

| Token | Theme key |
|---|---|
| `$background` | deck background |
| `$surface` | cards / code blocks |
| `$text` | primary text |
| `$muted` | secondary text |
| `$accent` | primary accent |
| `$accent2` | secondary accent |
| `$border` | borders |
| `$font` | body font family |
| `$headingFont` | heading font family |
| `$monoFont` | monospace font family |

Gradients work on CSS-rendered blocks (`rect`, `ellipse`, text boxes, slide backgrounds). SVG-rendered things (`triangle`, `line`, `arrow`) use a single color.

---

## Document structure

### `<deck>`

| Attribute | Default | Description |
|---|---|---|
| `version` | `1` | Format version |
| `width` | `1280` | Canvas width in slide units |
| `height` | `720` | Canvas height |
| `title` | `Untitled deck` | Document title |
| `author` | — | Optional author (also accepted on `<meta>`) |
| `id` | — | Optional stable document id |

Children: `<meta>`, `<theme>`, `<slide>`.

### `<meta>`

Optional document description as text content. It is exposed to agents and used when exporting.

```html
<meta author="hokke414">A presentation about GalaxySlide.</meta>
```

### `<theme>`

One per deck. Missing values fall back to the built-in Midnight theme.

| Attribute | Default |
|---|---|
| `background` | `#0A0C16` |
| `surface` | `#141A2E` |
| `text` | `#F4F6FF` |
| `muted` | `#98A2C0` |
| `accent` | `#7C5CFF` |
| `accent-2` | `#22D3EE` |
| `border` | `#2A3150` |
| `font` | `'Inter', 'Hiragino Sans', 'Noto Sans JP', system-ui, sans-serif` |
| `heading-font` | same as `font` |
| `mono-font` | `'JetBrains Mono', 'SFMono-Regular', Menlo, Consolas, monospace` |
| `radius` | `18` |

Theme changes apply to every slide that references the tokens. Literal element colors are unaffected.

### `<slide>`

| Attribute | Default | Description |
|---|---|---|
| `id` | generated | Optional stable slide id |
| `name` | — | Name shown in the slide list |
| `background` | `$background` | CSS background or gradient |
| `transition` | `fade` | `fade` or `none` |

Children:

- `<notes>` — speaker notes (not rendered on the slide)
- any number of elements (see below)

```html
<slide name="Agenda" background="linear-gradient(135deg, #0A0C16, #141A2E)">
  <notes>Introduce the four topics.</notes>
  ...
</slide>
```

---

## Common element attributes

All elements support:

| Attribute | Default | Description |
|---|---|---|
| `id` | generated | Stable id. Only custom ids are written back by the editor; add one if an agent needs a target. Do not use the reserved prefixes `el_` or `sl_`. |
| `name` | type name | Layer label. Useful in the layer panel and for AI instructions. |
| `left`, `top` | `0` | Position |
| `width`, `height` | per type | Size (minimum `1`) |
| `rotate` | `0` | Clockwise degrees |
| `opacity` | `1` | 0–1 or % |
| `blur` | — | Gaussian blur radius |
| `locked` | `false` | Prevents drag/resize in the editor |
| `hidden` | `false` | Hidden in editor, presenter and exports |

Aliases accepted by the parser for compatibility: `x`/`y`/`w`/`h`, `rotation`, `fill`, `stroke`, `stroke-width`, `radius`.

---

## `<text>`

Text is the element's **text content**. Multiline text can be written with a CDATA block; entities (`&amp;`, `&lt;`) are also supported.

```html
<text left="88" top="120" width="900" height="140"
      font-size="72" font-weight="800" color="$text"
      font-family="$headingFont" line-height="1.1"
      letter-spacing="-2" text-align="left" vertical-align="top">
  A title that wraps onto multiple lines if needed
</text>
```

```html
<text left="88" top="420" width="720" height="120" font-size="28"
      color="$muted" line-height="1.6"><![CDATA[Line one
Line two with an ampersand & and <angle brackets>]]></text>
```

| Attribute | Default | Description |
|---|---|---|
| `font-size` | `30` | Slide units |
| `font-weight` | `400` | 100–950 |
| `color` | `$text` | Text color |
| `line-height` | `1.35` | Multiplier |
| `letter-spacing` | `0` | Slide units |
| `text-align` | `left` | `left` / `center` / `right` |
| `vertical-align` | `top` | `top` / `middle` / `bottom` |
| `font-family` | `$font` | Token or CSS family |
| `font-style` | — | `italic` |
| `text-decoration` | — | `underline` |
| `background` | `transparent` | Box fill |
| `border-color` | — | Box border |
| `border-width` | `0` | Border width |
| `border-radius` | `0` | Corner radius |
| `padding` | `0` | Inner padding |

Text is clipped to its box. Resize the box or reduce `font-size` if content overflows.

---

## Shapes

Each shape is its own tag: `<rect>`, `<ellipse>`, `<triangle>`, `<line>`, `<arrow>`. A generic `<shape kind="ellipse" …>` is also accepted.

```html
<rect left="88" top="300" width="420" height="220"
      background="$surface" border-color="$border"
      border-width="1" border-radius="20" shadow="md" />

<ellipse left="900" top="100" width="260" height="260"
         background="radial-gradient(circle, $accent, transparent)" />

<triangle left="80" top="80" width="120" height="100" background="$accent" />

<line left="88" top="560" width="480" height="4" color="$accent" />

<arrow left="88" top="620" width="420" height="28" color="$accent" dash="true" />
```

| Attribute | Applies to | Default |
|---|---|---|
| `background` | rect / ellipse / triangle | `transparent` |
| `color` | line / arrow | `$accent` |
| `border-color` | rect / ellipse | — |
| `border-width` | rect / ellipse | `0` |
| `border-radius` | rect | `0` |
| `shadow` | rect / ellipse | `none` |
| `dash` | line / arrow | `false` |

- For `line` and `arrow`, `width` is the length and `height` is the thickness. Use `rotate` for diagonals.
- Arrowheads always point to the right end of the element; rotate the element to aim it.
- `triangle` currently uses a clip path and does not render borders.
- `shadow`: `sm`, `md`, `lg`, `glow`.

---

## `<image>`

Use either a `src` attribute (URL or relative path) or an embedded `<data>` block. Embedded data keeps the deck a single portable file and is what the visual editor produces.

```html
<image left="620" top="120" width="574" height="480" fit="cover"
       border-radius="28" shadow="lg" alt="Abstract artwork">
  <data mime="image/png">iVBORw0KGgoAAAANSUhEUgAA...</data>
</image>
```

```html
<image left="88" top="120" width="480" height="320" src="assets/diagram.png" />
```

| Attribute | Default | Description |
|---|---|---|
| `src` | — | URL or path. Mutually exclusive with `<data>` |
| `fit` | `cover` | `cover` or `contain` |
| `alt` | — | Accessible description |
| `background` | `transparent` | Behind transparent images |
| `border-radius` | `0` | Corner radius |
| `shadow` | `none` | `sm` / `md` / `lg` / `glow` |

`<data mime="image/png">` contains base64. Whitespace/newlines inside it are ignored. Supported: PNG, JPEG, GIF, WebP, SVG.

> For Git-friendly decks, prefer a few images and avoid multi-megabyte photos. The editor downscales pasted photos automatically.

---

## `<code>`

A syntax-highlighted code block. Put the code in CDATA; preserve indentation.

```html
<code left="88" top="240" width="1100" height="380" language="ts"
      font-size="18" line-numbers="true" background="#0D1120"
      color="#E6E9F5" border-color="$border" border-width="1"
      border-radius="16" padding="28"><![CDATA[const hello = (name: string) => {
  return `Hello, ${name}!`
}

hello("GalaxySlide")]]></code>
```

| Attribute | Default | Description |
|---|---|---|
| `language` | `text` | `ts`, `js`, `json`, `bash`, `python`, `css`, `html`, `xml`, `markdown`, `sql`, `go`, `rust`, `java`, `csharp`, `yaml`, `dockerfile`, `diff`, `text` |
| `font-size` | `18` | |
| `line-numbers` | `false` | |
| `wrap` | `false` | Soft-wrap long lines |
| `background` | `#0D1120` | |
| `color` | `#E6E9F5` | |
| `border-color` / `border-width` | `$border` / `1` | |
| `border-radius` | `16` | |
| `padding` | `28` | |
| `shadow` | `none` | |

The editor highlights code with highlight.js. PPTX export replaces highlighting with monospace text.

---

## `<icon>`

```html
<icon left="88" top="120" width="64" height="64"
      icon="rocket" color="$accent" stroke-width="1.8" />
```

| Attribute | Default | Description |
|---|---|---|
| `icon` | `sparkles` | Name from the icon set |
| `color` | `$accent` | Stroke color |
| `stroke-width` | `1.8` | |
| `background` | `transparent` | Rounded background |
| `padding` | `0` | |
| `border-radius` | `0` | |
| `shadow` | `none` | |

See [icons.md](icons.md) for all 90 names. Search from the CLI with `npm run glx -- icons rocket`.

---

## `<table>`

HTML-like rows and cells. Use `<th>` for header cells if you like; the `header` attribute is the source of truth.

```html
<table left="88" top="260" width="1104" height="330" header="true"
       font-size="21" background="transparent" color="$text"
       header-background="$surface" border-color="$border"
       border-width="1" cell-padding="18" border-radius="12" align="left">
  <tr><th>Project</th><th>Before</th><th>After</th></tr>
  <tr><td>Outline</td><td>60 min</td><td>5 min</td></tr>
  <tr><td>Design</td><td>120 min</td><td>20 min</td></tr>
</table>
```

| Attribute | Default | Description |
|---|---|---|
| `header` | `true` | Style the first row as a header |
| `font-size` | `20` | |
| `align` | `left` | Cell text alignment |
| `color` | `$text` | Body text |
| `header-color` | `$text` | Header text |
| `background` | `transparent` | Table fill |
| `header-background` | `$surface` | Header fill |
| `border-color` | `$border` | |
| `border-width` | `1` | |
| `cell-padding` | `16` | |
| `border-radius` | `12` | |

Merged cells and rich per-cell formatting are not supported. PPTX import converts merged cells to their text only.

---

## Parsing rules

- Tags are lowercase; attribute names are case-sensitive (use the names in this document).
- Comments `<!-- … -->` are ignored and are **not preserved** by `fmt`.
- CDATA is preserved exactly, and entities inside it are not decoded. Outside CDATA, entities (`&amp;`, `&#x2192;`, …) are decoded.
- Leading/trailing blank lines in text content are trimmed; internal line breaks are preserved.
- Duplicate `id` values are renamed with a warning. Missing ids are generated on load (and omitted again on save).
- Malformed XML is reported with a line number and the file is not opened in the editor.
- Unknown element tags are skipped with a warning; unknown attributes are ignored. `<script>`, `<style>` and arbitrary HTML are not interpreted — use attributes and `<theme>` instead.
- Saving from the visual editor writes a canonical form. Comments and unknown attributes are not preserved. Keep durable notes in `name`, `<notes>` or the Git commit message.
- Unknown tags inside a slide are skipped after a warning, so the content never appears. Tags directly under `<deck>` other than `<meta>`, `<theme>`, and `<slide>` are dropped with no warning.
- Unknown attributes are ignored and do not fail validation. Writing `x` or `fontSize` may parse through a compatibility alias, but the names to write are `left` and `font-size`.
- Child tags inside `<text>`, `<td>`, or `<th>` are not inline formatting. A `<text>` whose only content is child tags warns `テキスト要素に内容がありません` and becomes an empty string.
- Indentation on continuation lines is part of the text, including inside CDATA. Do not indent those lines to match the surrounding markup. Entities are not decoded inside CDATA: write a raw `&`, not `&amp;`.
- A literal `]]>` inside CDATA must be split as `]]]]><![CDATA[>`.
- Ids with the prefixes `el_` or `sl_` are treated as generated and omitted on the next save. These `name` values are also omitted: `テキスト`, `図形`, `画像`, `コード`, `アイコン`, `表`, `rect`, `ellipse`, `triangle`, `line`, `arrow`.
- `npm run glx -- info <file> --json` prints the in-memory model (`x`, `y`, `w`, `h`, `type: "shape"`). That JSON is not the file format. The parser still accepts a legacy JSON deck; agents must not write it back.
- An `opacity` greater than 1 is divided by 100, so `80` and `80%` both become `0.8`. Write a value from `0` to `1`.
- A boolean is true only for `true`, `1`, `yes`, or `on`. Table headers default to on; turn them off with `header="false"`. `<th>` does not control header styling and is written back as `<td>`.
- Element tokens are `$accent2`, `$headingFont`, and `$monoFont`. The matching theme attributes are `accent-2`, `heading-font`, and `mono-font`. `$accent-2` does not resolve.
- A color containing `url(`, `@import`, `expression(`, or `behavior:` resolves to `transparent`.
- Paint order is source order. Later elements are in front. There is no `z-index`.
- When an `<image>` has both `src` and `<data>`, the `<data>` child wins.

Use the CLI validator after manual edits:

```bash
npm run glx -- validate talk.glx
```

---

## CLI

```bash
# create
npm run glx -- new talk.glx --template stats --theme paper
npm run glx -- new demo.glx --demo

# inspect
npm run glx -- info talk.glx
npm run glx -- info talk.glx --json

# validate (exit code 1 on errors)
npm run glx -- validate talk.glx

# format (prints nothing; use --check in CI)
npm run glx -- fmt talk.glx
npm run glx -- fmt talk.glx --check

# export a standalone, offline HTML presentation
npm run glx -- html talk.glx -o talk.html

# discovery
npm run glx -- templates
npm run glx -- themes
npm run glx -- icons chart
```

`info` is designed for agents: it prints slide order, names, element counts and a notes preview without opening the GUI.

---

## Common AI edit recipes

**Change a heading** — keep geometry, change only the content:

```html
<text name="見出し" left="84" top="132" width="900" height="100" font-size="56" color="$text">
  New heading
</text>
```

**Add a slide** — copy an existing `<slide>` block, change `name`, and replace the elements. Add a unique `id` only if you need to refer to it later.

**Bulk restyle** — edit `<theme>` (all token users change) or change one element's `background`/`color`.

**Add a picture** — embed a data URL:

```html
<image left="620" top="120" width="572" height="480" fit="cover">
  <data mime="image/png">iVBORw0KGgo...</data>
</image>
```

**Add a callout** — combine a rect + text + icon, using explicit coordinates. Keep 32–88 units of outer margin.

**Make a quote** — one large text block with `font-size="54"`, `line-height="1.28"`, plus a small attribution text.

After editing, run `validate` and fix every error. A warning that an unknown tag was skipped means that content was discarded; fix it too. `fmt` rewrites the whole file and drops comments, so run it only when a canonical rewrite was requested. `fmt --check` only reports whether the file already matches that canonical form.

```bash
npm run glx -- validate talk.glx
npm run glx -- html talk.glx -o /tmp/talk.html
```

---

## AI collaboration and Git

The Windows app watches the open `.glx` file. When an external agent writes it:

- no unsaved local edits → the deck reloads automatically;
- unsaved local edits → a conflict dialog shows a line diff and lets the user reload or keep their edits.

Because `.glx` is text, `git diff` works normally. The desktop app includes a **Git差分** viewer (requires Git for Windows in `PATH`). A typical agent loop:

```text
1. Agent reads talk.glx and edits one <text> block.
2. Agent runs `npm run glx -- validate talk.glx`.
3. The open app auto-reloads (or shows a conflict guard).
4. Human reviews the diff, tweaks visually, saves.
```

---

## PPTX interoperability

- **Import**: text boxes, basic shapes, pictures, tables, connectors and speaker notes. Charts, SmartArt, animations and complex effects are skipped (a warning is shown).
- **Export**: text, basic shapes, images, tables, code (as monospace text) and speaker notes. CSS gradients are approximated with their first color; icons are rasterized. Embedded data-URL images are exported; relative image paths are skipped (the browser cannot read them).
- Fonts must be installed on the viewing machine. PowerPoint may substitute missing fonts.

---

## Versioning

`version="1"` is the current format. Parsers accept missing versions and treat them as 1. Future versions may add tags/attributes; unknown constructs are skipped with warnings so older apps fail softly rather than crashing.
