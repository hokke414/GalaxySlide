# .glx 要素カタログ

書くのはこの名前だけ。ここに無い属性は無視される。数値は単位なしが正。`px` `deg` `%` は読めるが、座標には付けない。

キャンバス既定は `1280` × `720`。トークンは `$background` `$surface` `$text` `$muted` `$accent` `$accent2` `$border` `$font` `$headingFont` `$monoFont`。

## 共通属性

すべての要素。

| 属性 | 既定 | 書き方 |
|---|---|---|
| `id` | 省略（生成 id は保存されない） | `intro-title`。`el_` で始めない |
| `name` | 省略 | レイヤー名。汎用名は保存時に消える |
| `left` `top` | `0` | 左上 |
| `width` `height` | 種類ごと。最小 `1` | サイズ |
| `rotate` | `0` | 時計回り度 |
| `opacity` | `1` | `0`–`1` |
| `blur` | なし | ぼかし半径。装飾用 |
| `locked` `hidden` | 偽 | 真のときだけ `="true"` |

## `<deck>`

| 属性 | 既定 |
|---|---|
| `version` | `1` |
| `width` `height` | `1280` `720`。最小 100 |
| `title` | `Untitled deck` |

子は `<meta>`、`<theme>`、`<slide>` だけ。

## `<meta>`

本文が説明。`author` は属性。説明も著者もなければ要素ごと省略できる。

## `<theme>`

1 つ、自己閉じ。未指定の項目は Midnight に戻る。要素のリテラル色はテーマを変えても変わらない。

| 属性 | 既定 |
|---|---|
| `background` | `#0A0C16` |
| `surface` | `#141A2E` |
| `text` | `#F4F6FF` |
| `muted` | `#98A2C0` |
| `accent` | `#7C5CFF` |
| `accent-2` | `#22D3EE` |
| `border` | `#2A3150` |
| `font` `heading-font` | Inter / ヒラギノ / Noto Sans JP |
| `mono-font` | JetBrains Mono |
| `radius` | `18` |

## `<slide>`

| 属性 | 既定 |
|---|---|
| `id` | 省略。`sl_` で始めない |
| `name` | スライド一覧の名前 |
| `background` | テーマ背景。単色か CSS グラデーション |
| `transition` | `fade`。もう一方は `none` だけ |

`<notes>` は発表者ノート。スライドには出ない。

## `<text>`

本文がその文字。子タグは装飾にならない。

| 属性 | 既定 |
|---|---|
| `font-size` | `30`（4–1000） |
| `font-weight` | `400`（100–950） |
| `color` | `$text` |
| `line-height` | `1.35` |
| `letter-spacing` | `0` |
| `text-align` | `left`（`center` `right`） |
| `vertical-align` | `top`（`middle` `bottom`） |
| `font-family` | `$font` |
| `font-style` | なし。付けるなら `italic` のみ |
| `text-decoration` | なし。付けるなら `underline` のみ |
| `background` | 透明 |
| `border-color` `border-width` `border-radius` `padding` | 枠と内側余白。幅の既定 `0` |

## 図形

タグは `rect` `ellipse` `triangle` `line` `arrow`。`shape kind="ellipse"` も読めるが、書かない。

| 属性 | 対象 | 既定 |
|---|---|---|
| `background` | rect / ellipse / triangle | `transparent` |
| `color` | line / arrow | `$accent` |
| `border-color` `border-width` | rect / ellipse | 枠なし |
| `border-radius` | rect | `0` |
| `shadow` | rect / ellipse | なし。`sm` `md` `lg` `glow` |
| `dash` | line / arrow | 偽のとき省略。真は `dash="true"` |

`line` / `arrow` の `width` は長さ、`height` は太さ。矢印は要素の右端を向く。`triangle` に枠は描かれない。グラデーションが効くのは rect、ellipse、テキストの背景、スライド背景。

## `<image>`

`src`（URL か相対パス）か、子の `<data mime="image/png">` に base64。両方あると `<data>` が勝つ。base64 の空白と改行は無視される。PNG / JPEG / GIF / WebP / SVG。

| 属性 | 既定 |
|---|---|
| `fit` | `cover`（もう一方は `contain`） |
| `alt` | なし |
| `background` | 透明 |
| `border-radius` | `0` |
| `shadow` | なし |

base64 を新たに作らない。

## `<code>`

コードは CDATA。インデントはコードの一部なので、見せたい空白だけを残す。

| 属性 | 既定 |
|---|---|
| `language` | `text`。下の一覧 |
| `font-size` | `18` |
| `line-numbers` `wrap` | 偽。真のとき `="true"` |
| `background` | `#0D1120` |
| `color` | `#E6E9F5` |
| `border-color` `border-width` | `$border` / `1` |
| `border-radius` `padding` | `16` / `28` |
| `shadow` | なし |

`language`: `ts` `js` `json` `bash` `python` `css` `html` `xml` `markdown` `sql` `go` `rust` `java` `csharp` `yaml` `dockerfile` `diff` `text`

一覧外はプレーンテキストとして表示される。エラーにはならない。

## `<icon>`

```html
<icon left="88" top="120" width="64" height="64"
      icon="rocket" color="$accent" stroke-width="1.8" />
```

| 属性 | 既定 |
|---|---|
| `icon` | `sparkles`。名前は [icons.md](icons.md) |
| `color` | `$accent` |
| `stroke-width` | `1.8` |
| `background` `padding` `border-radius` `shadow` | 透明 / `0` / `0` / なし |

## `<table>`

```html
<table left="88" top="260" width="1104" height="240" font-size="20"
       color="$text" header-background="$surface" border-color="$border"
       border-width="1" cell-padding="16" border-radius="12">
  <tr><td>Item</td><td>Before</td><td>After</td></tr>
  <tr><td>Time</td><td>3 h</td><td>20 min</td></tr>
</table>
```

| 属性 | 既定 |
|---|---|
| `header` | 真。消すときだけ `header="false"` |
| `font-size` | `20` |
| `align` | `left` |
| `color` `header-color` | `$text` |
| `background` | 透明 |
| `header-background` | `$surface` |
| `border-color` `border-width` | `$border` / `1` |
| `cell-padding` `border-radius` | `16` / `12` |

セルの中はプレーンテキスト。結合とセル単位の色はない。
