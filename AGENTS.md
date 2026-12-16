# AGENTS.md — GalaxySlide

## タスク開始時の必須手順（Notion）

作業を始める前に、Notion MCP で次のプロジェクトページを取得し、最新のルール・設計判断・変更履歴を確認すること。

- https://app.notion.com/p/438f1a2ccda58096b2c8c4988c9e9bf9
- Notion ページ ID: `438f1a2ccda58096b2c8c4988c9e9bf9`

このページがプロジェクトの正となる情報源であり、AGENTS.md 相当の情報も集約されている。作業で生じた変更（変更内容・関連ファイル・判断理由・検証結果・残課題）は、完了時に同じ Notion ページの「変更履歴」へ追記すること。恒久的なルールや仕様の変更はページ本文にも反映する。Notion の内容とリポジトリ内の記述が食い違う場合は、作業前にユーザーへ確認する。

## コミット・プッシュルール

### コミット

変更は小さく論理的な単位で細かくコミットすること。

- 形式: `<type>: <要約>`
- GitHub 推奨（Conventional Commits）の接頭辞を付ける
- 接頭辞の例: `feat:` / `fix:` / `docs:` / `style:` / `refactor:` / `perf:` / `test:` / `build:` / `ci:` / `chore:` / `revert:`
- ユーザーの無関係な未コミット変更を混ぜないこと（対象ファイルを明示して `git add` する）。

### プッシュ

`git push` は細かいコミットごとではなく、1つのタスク・機能実装・修正のまとまりが完了したタイミングで行うこと。

- 例: 「全画面の表記修正」と「テーマのバリエーション追加」なら、それぞれ細かくコミットしたうえで、タスクごとに1回ずつ（計2回）プッシュする。

## T3 Code `delegate_task` ルール

T3 Code で `delegate_task` を使う場合、役割ごとに次のモデルを使うこと。

- **コードレビュー:** Gemini Hydrogen High
- **実装全般:** Opencode Go DeepSeek V4.1 Flash 1214

---

# GalaxySlide デッキ編集ルール

You are working on a **GalaxySlide** presentation. The file extension is `.glx`. It is a UTF-8, HTML-like text format — **not JSON**. Read `docs/glx-format.md` for the full reference.

## Golden rules

1. **Read the whole `.glx` file before editing.** Preserve unrelated blocks byte-for-byte where possible.
2. **Edit the text markup directly.** Do not introduce a parallel JSON/code representation.
3. **Keep the document structure**: one `<deck>` root → one `<theme>` → one or more `<slide>` → elements.
4. **Use existing tags only**: `<text>`, `<rect>`, `<ellipse>`, `<triangle>`, `<line>`, `<arrow>`, `<image>`, `<data>`, `<code>`, `<icon>`, `<table>`, `<tr>`, `<td>`, `<notes>`.
5. **Do not rename attributes.** Use the CSS-like names: `left`, `top`, `width`, `height`, `color`, `background`, `font-size`, `border-radius`, `line-height`, `text-align`, `vertical-align`, `letter-spacing`, `font-weight`, `opacity`, `rotate`.
6. **Keep geometry sane.** The canvas is `width` × `height` on `<deck>` (default 1280×720). Keep content within the margins (typically 88 units). Negative coordinates are allowed for decorative glow shapes.
7. **Text content must be escaped** (`&amp;`, `&lt;`) or wrapped in `<![CDATA[ … ]]>`. CDATA is preferred for multiline text and code.
8. **Validate before finishing**:
   ```bash
   npm run glx -- validate <file>.glx
   ```
   Fix every error. Warnings are acceptable but inspect them.
9. **Do not run `fmt` unless asked.** It rewrites the whole file and removes comments. Use `fmt --check` only as a formatting diagnostic.
10. **Do not change the theme unless the task asks for a restyle.** Prefer `$text`, `$muted`, `$accent`, `$accent2`, `$surface`, `$border` tokens over hard-coded colors.

## Quick format

```html
<!-- optional comments are ignored by the parser -->
<deck version="1" width="1280" height="720" title="My talk">
  <meta author="Your name">One-line description.</meta>

  <theme background="#0A0C16" surface="#141A2E" text="#F4F6FF" muted="#98A2C0"
         accent="#7C5CFF" accent-2="#22D3EE" border="#2A3150"
         font="'Inter', 'Hiragino Sans', sans-serif"
         heading-font="'Inter', 'Hiragino Sans', sans-serif"
         mono-font="'JetBrains Mono', monospace" radius="18" />

  <slide name="Title" background="$background">
    <notes>What the presenter says.</notes>
    <text left="88" top="200" width="900" height="160" font-size="72"
          font-weight="800" color="$text" font-family="$headingFont">Hello</text>
    <rect left="88" top="400" width="420" height="220" background="$surface"
          border-color="$border" border-width="1" border-radius="20" />
  </slide>
</deck>
```

## Recipes

### Change copy

Find the block by `name` or by its current text. Change the text content only; keep all geometry/style attributes.

```html
<text name="見出し" left="84" top="132" width="900" height="100"
      font-size="56" font-weight="700" color="$text">新しい見出し</text>
```

### Add a bullet / paragraph

Use one text element per block. `\n` (or a CDATA block) creates line breaks. Bullets are just text characters (`・`, `–`, etc.); there is no list widget.

```html
<text left="88" top="300" width="640" height="220" font-size="24"
      color="$text" line-height="1.7"><![CDATA[・First point
・Second point
・Third point]]></text>
```

### Add a new slide

Copy an existing `<slide> … </slide>` block. Change `name`, remove/replace its elements, and optionally set `id="my-slide"` for stable references. Example:

```html
<slide name="New section" background="$background">
  <text left="88" top="120" width="900" height="120" font-size="64"
        font-weight="700" color="$text">Section title</text>
</slide>
```

### Add a picture

The visual editor stores images as base64 inside `<data>`. For an agent, avoid inventing base64; prefer asking the user for a data URL or use an existing one from the file. Relative `src` paths are allowed for local development.

```html
<image left="620" top="120" width="572" height="480" fit="cover"
       border-radius="28" shadow="lg">
  <data mime="image/png">iVBORw0KGgoAAAANSUhEUg...</data>
</image>
```

### Add code

```html
<code left="88" top="240" width="1100" height="380" language="ts"
      font-size="18" line-numbers="true" background="#0D1120" color="#E6E9F5"
      border-color="$border" border-width="1" border-radius="16" padding="28"><![CDATA[const x = 1
console.log(x)]]></code>
```

### Add a table

```html
<table left="88" top="260" width="1104" height="330" font-size="20"
       header-background="$surface" border-color="$border" border-width="1"
       cell-padding="16" border-radius="12">
  <tr><td>Item</td><td>Before</td><td>After</td></tr>
  <tr><td>Time</td><td>3 h</td><td>20 min</td></tr>
</table>
```

### Find slide order / size

```bash
npm run glx -- info talk.glx
npm run glx -- info talk.glx --json
```

## Validation and preview

```bash
npm run glx -- validate talk.glx
npm run glx -- html talk.glx -o /tmp/preview.html
```

`validate` exits non-zero on errors and reports line numbers. `html` writes a self-contained presentation you can open in a browser for a visual check.

## Working with the open desktop app

- The app watches the currently opened `.glx` file.
- If the user has **no unsaved edits**, external writes are reloaded automatically.
- If the user **has unsaved edits**, the app shows a conflict dialog with a line diff.
- Keep writes atomic where possible (write, then replace) and let the watcher debounce.

## Safety

- Never delete slides/elements unless explicitly asked.
- Never change canvas size or theme tokens as a side effect of a copy edit.
- Don't add scripts, styles, or unsupported HTML. `.glx` is a data format, not executable HTML.
- Comments are for humans only; the visual editor does not preserve them when it saves. Put durable context in `<notes>` or `name`.
- Don't paste secrets or large arbitrary binaries into a deck.
- If a change requires a new element type, stop and ask; the format is intentionally small.
