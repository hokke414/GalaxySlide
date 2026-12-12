---
name: edit-glx
description: >-
  Edits GalaxySlide .glx decks as HTML-like text, preserving unrelated markup
  and writing only the supported tags and CSS-like attributes. Use when
  creating or changing a .glx file, a GalaxySlide deck, or slide markup, or
  when the user mentions .glx, GalaxySlide, スライド, or デッキ.
---

# .glx を編集する

`.glx` は GalaxySlide のプレゼンファイル。UTF-8 の HTML 風テキストであり、JSON でも、実行される HTML でもない。中身は `<deck>` の座標と見た目だけ。

属性の一覧は [references/elements.md](references/elements.md)。アイコン名は [references/icons.md](references/icons.md)。このリポジトリで作業しているときは、同じ仕様の詳説が `docs/glx-format.md` と `docs/icons.md` にある。

## 手順

1. 対象ファイルを**全体**読む。頼まれていないスライド、要素、`<theme>`、キャンバスサイズは残す。
2. 要素を足す前に [references/elements.md](references/elements.md) でタグと属性名を確認する。記憶で属性を作らない。
3. 既存ブロックの文言だけ変えるときは、テキスト内容だけを変え、`left` などの属性は維持する。
4. ファイルを書き終えたら検証する。エラーはゼロにする。未知タグの警告も直す。
5. `fmt` はユーザーに頼まれたときだけ実行する。ファイル全体を正規化し、コメントを消す。

GalaxySlide の CLI があるとき:

```bash
npm run glx -- info path/to/file.glx
npm run glx -- validate path/to/file.glx
```

`validate` がエラーのファイルはアプリで開かない。CLI が無いときは、下のチェックリストで確認する。

`info --json` はメモリ上のモデル（`x` / `y` / `w` / `h`、`type: "shape"`）を出す**読み取り専用**のビューである。これを `.glx` に書き戻さない。パーサーは古い JSON も受け付けるが、エージェントが書いてよい形式はマークアップだけ。

アプリがファイルを開いているとき、未保存の編集がなければ再読込される。書き込みはファイル全体を一度に置き換える。途中までの内容を監視に見せない。

## 許されるタグ

`deck` `meta` `theme` `slide` `notes` `text` `rect` `ellipse` `triangle` `line` `arrow` `image` `data` `code` `icon` `table` `tr` `td` `th`

これ以外は描画されない。`div` `p` `h1` `ul` `li` `span` `br` `b` `strong` `script` `style` `group` や Markdown を書かない。

- スライドの中の未知タグは警告のあと**破棄**される。その警告はエラーとして直す。
- `<deck>` 直下で `meta` / `theme` / `slide` 以外は、警告もなく消える。
- 未知の属性は無視される。バリデーションは通るが、画面は変わらない。属性名は大文字小文字を区別する。タグは小文字で書く。
- エイリアス `x` `y` `w` `h` `rotation` `fill` `stroke` `fontSize` `align` は読めるが、書かない。正本は `left` `top` `width` `height` `rotate` `background` `border-color` `font-size` `text-align`。

構造はいつもこうする。

```html
<deck version="1" width="1280" height="720" title="Title">
  <meta author="Name">One-line description.</meta>
  <theme background="#0A0C16" surface="#141A2E" text="#F4F6FF" muted="#98A2C0"
         accent="#7C5CFF" accent-2="#22D3EE" border="#2A3150"
         font="'Inter', 'Hiragino Sans', sans-serif"
         heading-font="'Inter', 'Hiragino Sans', sans-serif"
         mono-font="'JetBrains Mono', monospace" radius="18" />
  <slide name="Title" background="$background">
    <notes>Speaker notes. Not drawn on the slide.</notes>
    <text left="88" top="200" width="900" height="120" font-size="64"
          font-weight="700" color="$text" font-family="$headingFont">Title</text>
  </slide>
</deck>
```

`<theme>` は 1 つ。スライドは 1 枚以上。空の要素（図形、アイコン、`<theme>`、データのない画像）は `/>` で閉じる。`text` `code` `notes` `meta` `table` `slide` `deck` と、`<data>` を持つ `image` は終了タグが要る。

## テキスト

1 要素につき 1 スタイル。部分的な太字やリンクはできない。改行は実改行であり、`<br>` ではない。

`&` と `<` をタグの外のテキストに生で書かない。複数行、`&`、`<`、行頭・行末の空白があるときは CDATA にする。CDATA の中では `&amp;` と書かず、文字そのものを書く。`]]>` が本文に含まれるときは `]]]]><![CDATA[>` と分割する。

CDATA の行頭スペースは本文に残る。続きの行を XML のインデントに合わせない。

```html
<text left="88" top="300" width="640" height="160" font-size="24"
      color="$text" line-height="1.7"><![CDATA[・最初の項目
・2番目の項目
・3番目の項目]]></text>
```

文字はボックスで切れる。はみ出すときは `height` を足すか `font-size` を下げる。目安は、行の高さ ≧ `font-size` × `line-height`、和文の幅 ≧ `font-size` × その行の文字数。

## 座標

既定キャンバスは **1280×720**。ファイルの `width` / `height` が違えばそちらに従い、頼まれなければ変えない。

本文は左右 **88**、下端はおよそ **640** までに置く。コンテンツ幅の目安は **1104**。負の座標は、ぼかした装飾の楕円だけに使う。はみ出した部分はスライドで切れる。

重なり順はソース順。後に書いた要素が上になる。`z-index` はない。カードの上に文字を置くときは、`rect` のあとに `text` を書く。

色はリテラルよりトークンを使う。要素に書く名前と、`<theme>` の属性名は違う。

| 要素に書く | `<theme>` の属性 |
|---|---|
| `$background` `$surface` `$text` `$muted` `$accent` `$border` | 同名 |
| `$accent2` | `accent-2` |
| `$font` `$headingFont` `$monoFont` | `font` `heading-font` `mono-font` |

`$accent-2` や `$heading-font` は解決されない。`url(` `@import` `expression(` `behavior:` を含む色は透明になる。

`opacity` は `0` から `1` で書く。`1` より大きい値は 100 で割られる（`80` も `80%` も `0.8`）。

## 足すとき

新しい `id` は `intro-title` のような安定した名前にする。`el_` と `sl_` で始めない。その接頭辞は保存時に消える。既存の `id` は変えない。複製したスライドからは `id` を外す。重複すると警告が出て、読み込み時に別の id へ置き換わる。

`name` はレイヤー名になる。次の汎用名は保存時に消えるので、残したいラベルには使わない。`テキスト` `図形` `画像` `コード` `アイコン` `表` `rect` `ellipse` `triangle` `line` `arrow`。

コメントは人間向けで、アプリの保存と `fmt` では残らない。残す説明は `<notes>` か `name` に書く。

画像の base64 を作らない。既存の `<data>` を使うか、ユーザーにファイルを尋ね、相対 `src` を書く。`<data>` と `src` を両方書くと `<data>` が勝つ。PPTX 書き出しは相対パスの画像をスキップする。

アイコンは [references/icons.md](references/icons.md) にある名前だけ。未知の名前は `sparkles` になる。

`line` と `arrow` は `width` が長さ、`height` が太さ。色は `color`。矢印は右を向くので、向きは `rotate` で変える。`triangle` `line` `arrow` にグラデーションと枠は付かない。

表の見出しは `header` 属性で決まる。既定は見出しあり。消すときは `header="false"`。`<th>` はセルとして読まれるが、保存すると `<td>` になる。セル結合とセルごとの装飾はない。

真偽値で真になるのは `true` `1` `yes` `on` だけ。`locked` と `hidden` は頼まれたときだけ付ける。

## レシピ

文言の差し替え。属性はそのまま。

```html
<text name="見出し" left="84" top="132" width="900" height="100"
      font-size="56" font-weight="700" color="$text">新しい見出し</text>
```

箇条書きは 1 つの `<text>`。リスト用タグはない。

2 カラムのカードは、左 `left="88"` `width="520"`、右 `left="672"` `width="520"`、カードの上端 `top="268"`。中の文字はカードより 40 内側。

スライドを足すときは、隣の `<slide>` をコピーして `name` を変え、要素を入れ替える。`id` はコピーしない。

## 終了チェック

- ルートは `<deck>` が 1 つで、その後ろに文字がない
- 使ったタグと属性が [references/elements.md](references/elements.md) にある
- 頼んでいないスライド・要素・テーマ・キャンバスを変えていない
- `&` と `<` が CDATA か実体参照になっている。CDATA の続き行にインデントがない
- 文字ボックスが文を収めている
- 新しい id が `el_` / `sl_` で始まらず、ファイル内で重複していない
- `npm run glx -- validate <file>` がエラーなし。未知要素の警告が残っていない

`fmt --check` の差分は、手編集が正規形でないことを示すだけであり、失敗ではない。頼まれなければ `fmt` で埋め戻さない。
