# 外部AI向け `.glx` 編集ガイド

GalaxySlide のスライドは `.glx` という UTF-8 テキストです。視覚エディタと、Claude Code / Codex / Cursor などの外部AIが、同じファイルを編集します。この文書はそのときの契約です。

| 文書 | 役割 |
|---|---|
| [skills/edit-glx/SKILL.md](../skills/edit-glx/SKILL.md) | エージェントが手を動かす手順。ツールのスキルとしてインストールする正本 |
| [docs/glx-format.md](glx-format.md) | 属性・パース・CLI の仕様 |
| [docs/icons.md](icons.md) | `<icon>` の名前 |
| この文書 | スキルの入れ方と、編集が黙って失敗する理由 |

属性名の完全な表は仕様にあります。手順のチェックリストはスキルにあります。両方を読まずにタグや属性を発明しないでください。

## スキルを読み込ませる

正本はリポジトリの [`skills/edit-glx/`](../skills/edit-glx/SKILL.md) です。`SKILL.md` と `references/` をセットで置きます。このリポジトリでは、次のパスが同じディレクトリへのシンボリックリンクです。リンクを使えない環境では `skills/edit-glx` をコピーします。

| ツール | パス |
|---|---|
| Cursor | `.cursor/skills/edit-glx` |
| Claude Code | `.claude/skills/edit-glx` |
| Codex など Agent Skills 対応 | `.agents/skills/edit-glx` |

別のリポジトリにある `.glx` を編集させるときは、`skills/edit-glx` をそのツールのスキルディレクトリへコピーします。スキルをインストールできないエージェントには、編集前にこの文書と [glx-format.md](glx-format.md) を読ませます。デッキ側の `AGENTS.md` に次の一文を置くと、リポジトリを開いたエージェントが同じ契約に従います。

```markdown
.glx を編集する前に edit-glx スキルに従う。スキルが無いときは GalaxySlide の docs/ai-editing.md と docs/glx-format.md を読んでから、マークアップだけを編集する。
```

## ファイルの正体

`.glx` はデータです。ブラウザで開く HTML ではなく、JSON でもありません。

```html
<deck version="1" width="1280" height="720" title="Hello">
  <meta author="Your name">One-line description.</meta>
  <theme background="#0A0C16" surface="#141A2E" text="#F4F6FF" muted="#98A2C0"
         accent="#7C5CFF" accent-2="#22D3EE" border="#2A3150"
         font="'Inter', 'Hiragino Sans', sans-serif"
         heading-font="'Inter', 'Hiragino Sans', sans-serif"
         mono-font="'JetBrains Mono', monospace" radius="18" />
  <slide name="Title" background="$background">
    <notes>ここはスライドに出ません。</notes>
    <text left="88" top="200" width="900" height="120" font-size="64"
          font-weight="700" color="$text">Hello</text>
  </slide>
</deck>
```

CLI の `info --json` は、エディタがメモリに持つモデルを表示します。キーは `x` や `type: "shape"` であり、ファイルの形ではありません。パーサーは過去の JSON も読みますが、書き戻すと手編集の形が失われます。書くのはマークアップだけです。

## 黙って消えるもの

バリデーションが成功しても、画面に出ない編集があります。

- **未知のタグ**は描画されません。スライド内なら警告のあと破棄されます。`<deck>` 直下の `meta` / `theme` / `slide` 以外は警告も出ません。`div` や `ul` や `<br>` で組まないでください。
- **未知の属性**は無視されます。`fontSize` や `x` は互換のために読める場合がありますが、書く名前は `font-size` と `left` です。仕様に無い名前は、エラーにならずに捨てられます。
- **テキストの中の子タグ**は装飾になりません。太字やリンクは、要素を分けて表現します。
- **CDATA の行頭スペース**は文字として残ります。続きの行を親要素のインデントに合わせないでください。CDATA の中に `&amp;` と書くと、アンパサンド 1 文字にはならず、その 5 文字がそのまま残ります。記号そのものを書きます。
- **コメント**はアプリの保存と `fmt` で消えます。残したい説明は `<notes>` か `name` に書きます。
- **`el_` / `sl_` で始まる id** と、汎用の `name`（`テキスト` `図形` `画像` `コード` `アイコン` `表` `rect` `ellipse` `triangle` `line` `arrow`）は、次の保存で省略されます。
- **`opacity="80"`** は 0.8 になります。不透明度は `0` から `1` で書きます。
- **トークンの綴り**は要素側が `$accent2` `$headingFont` `$monoFont`、テーマ属性側が `accent-2` `heading-font` `mono-font` です。ハイフン付きの `$accent-2` は色になりません。
- **`url(` や `expression(` を含む色**は透明に置き換わります。`.glx` から外部リソースは読みません。
- **相対パスの画像**はローカルプレビューでは出ますが、PPTX 書き出しではスキップされます。base64 をエージェントが新規に作らないでください。

真偽値が真になるのは `true` `1` `yes` `on` だけです。表の見出しは既定で付きます。外すときだけ `header="false"` と書きます。`<th>` では切り替わりません。

## 編集の範囲

1. ファイル全体を読んでから、頼まれたブロックだけを変えます。
2. 文言の変更では、テキスト以外の属性を維持します。
3. 頼まれなければ、スライドや要素を削除せず、`<theme>` と `<deck>` の `width` / `height` も変えません。
4. 色は `$text` や `$accent` を優先します。
5. 既定キャンバスは 1280×720 です。本文は 88 単位の余白の内側に置きます。負の座標は、ぼかした装飾だけに使います。
6. 重なりはソース順です。後の要素が手前です。
7. 文字はボックスで切れます。長くした文は、ボックスか字サイズを合わせます。
8. 終了前に `npm run glx -- validate <file>.glx` を実行し、エラーと未知タグの警告を解消します。

`fmt` は正規化であり、整形の依頼がない限り実行しません。`fmt --check` の不一致は、手編集がアプリの保存形と違うという情報です。

アプリが開いているファイルは監視されています。未保存の編集がなければ再読込され、あれば行差分の競合ダイアログが出ます。書きかけの内容をディスクに残さないでください。

## 最小の例

箇条書きは 1 つの `<text>` です。

```html
<text left="88" top="300" width="640" height="160" font-size="24"
      color="$text" line-height="1.7"><![CDATA[・最初の項目
・2番目の項目]]></text>
```

カードを 2 枚置くときは、左を `left="88"` `width="520"`、右を `left="672"` `width="520"` にします。矩形を先に、その上の文字を後に書きます。

新しいスライドは既存の `<slide>` をコピーし、`name` を変え、`id` は写しません。アイコンを置く前に [icons.md](icons.md) で名前を確認します。
