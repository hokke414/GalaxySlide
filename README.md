# GalaxySlide

**人とAIエージェントが、同じファイルを編集できるプレゼンツール。**

GalaxySlide は、Figmaのように操作できる視覚エディタと、AIが直接読める `.glx` テキストをひとつにした Windows デスクトップアプリです。完全オフラインで動作し、ファイルはただのテキストなので Git でもレビューできます。

> **Status:** v0.1.4 beta / Windows 10・11 (x64) / offline-first

公開サイト: [https://hokke414.github.io/GalaxySlide/](https://hokke414.github.io/GalaxySlide/)（ランディングページとドキュメント）

---

## 特長

- **視覚エディタ** — ドラッグ、リサイズ、回転、スナップ、マーキー選択、レイヤー、インライン文字編集、テーマ。
- **`.glx` = HTML風のプレーンテキスト** — 座標と見た目を CSS 風の属性で記述。AIが直接編集できる。
- **外部AIとの共同編集** — Claude Code / Codex / Cursor などがファイルを書き換えると、アプリが変更を検知して自動再読込。未保存の編集があれば差分付きの競合ガードを表示。
- **PowerPoint 入出力** — `.pptx` の読み込み（テキスト・図形・画像・表・ノート）と書き出し。
- **発表モード** — 自動フルスクリーン、別ウィンドウのスピーカーノート（セカンダリモニター対応）、プログレスバー、キーボード操作。
- **書き出し** — PDF / PNG (ZIP) / 単一HTML / `.glx` / `.pptx`。
- **Git差分ビューア** — アプリを開いたまま、エージェントの変更をテキスト差分で確認。
- **Windows統合** — `.glx` をダブルクリックで起動。二重起動時は既存ウィンドウで開きます。
- **アップデート確認** — トップバーまたはコマンドパレットから手動で最新版を確認。起動時の通信は行いません。
- **テンプレートとテーマ** — 表紙、アジェンダ、2カラム、引用、コード、数値、画像、表、クロージングと、9種の公式テーマ。

---

## ダウンロード

[最新の GitHub Release](https://github.com/hokke414/GalaxySlide/releases/latest) から Windows 用をダウンロードしてください。

- `GalaxySlide_x.x.x_x64-setup.exe` — NSIS インストーラ（WebView2 オフライン同梱、約300MB）
- `GalaxySlide-portable.zip` — ポータブル版（約4MB、WebView2 がインストール済みの環境向け）

Windows 10 では WebView2 が必要です。インストーラはオフラインで WebView2 を導入できます。ポータブル版を使う場合は、事前に Microsoft Edge WebView2 Runtime をインストールしてください。

> インストーラはコード署名を行っていないため、SmartScreen の警告が表示される場合があります。「詳細情報」→「実行」で続行できます。

---

## アップデート

インストール版は、トップバーの更新アイコン、またはコマンドパレット（`Ctrl+K`）の「アップデートを確認」から、手動で最新版を確認できます。**起動時の自動チェックやバックグラウンドの通信は行いません。**

- 自動更新に対応するのは **NSIS インストーラ版のみ** です。ポータブル版は新しい ZIP を手動で取得してください。
- 新バージョンがあればリリースノートと「ダウンロードして再起動」ボタンが表示されます。署名検証に失敗した場合はインストールされません。
- 配布側のセットアップ（署名鍵の生成、GitHub Secrets、公開鍵の差し替え、draft リリースの注意点）は [`docs/updater.md`](docs/updater.md) を参照してください。

---

## `.glx` の例

```html
<!--
  GalaxySlide presentation (.glx) — plain text, designed for humans and AI.
  Canvas coordinates are slide units. Attributes use CSS-like names.
-->
<deck version="1" width="1280" height="720" title="Hello, .glx">
  <meta author="hokke414">A tiny example deck.</meta>

  <theme background="#0A0C16" surface="#141A2E" text="#F4F6FF" muted="#98A2C0"
         accent="#7C5CFF" accent-2="#22D3EE" border="#2A3150"
         font="'Inter', 'Hiragino Sans', sans-serif"
         heading-font="'Inter', 'Hiragino Sans', sans-serif"
         mono-font="'JetBrains Mono', monospace" radius="18" />

  <slide name="Title" background="$background">
    <notes>Open with the one-line conclusion.</notes>

    <text name="見出し" left="88" top="180" width="1000" height="220"
          font-size="96" font-weight="800" color="$text"
          font-family="$headingFont" line-height="1.05">Hello, .glx</text>

    <text name="本文" left="92" top="440" width="800" height="120"
          font-size="26" color="$muted" line-height="1.6"><![CDATA[人もAIも、同じファイルを編集する。
スライドは、コードのように育てられる。]]></text>

    <rect left="88" top="600" width="64" height="4" background="$accent"
          border-radius="2" />
  </slide>
</deck>
```

- 公開サイト: [ランディングページとドキュメント](https://hokke414.github.io/GalaxySlide/)
- 形式リファレンス: [`docs/glx-format.md`](docs/glx-format.md)
- 外部AI向け編集ガイド: [`docs/ai-editing.md`](docs/ai-editing.md)
- Agent Skill: [`skills/edit-glx/SKILL.md`](skills/edit-glx/SKILL.md)
- アイコン一覧: [`docs/icons.md`](docs/icons.md)
- このリポジトリで作業するエージェント向け: [`AGENTS.md`](AGENTS.md)

---

## 開発

### Web版（ブラウザでUI確認）

```bash
npm install
npm run dev
```

`http://localhost:1420` で開きます。ブラウザでは File System Access API / ダウンロードでファイルを扱います（ファイル監視とGit差分はデスクトップ版のみ）。

### Windowsデスクトップ版（Tauri 2）

必要なもの:

- Node.js 20+
- Rust stable
- Windows: Visual Studio Build Tools（MSVC）
- WebView2（開発時は Windows 11 なら標準搭載）

```bash
npm install
npm run dev:tauri      # 開発
npm run build:win      # .exe + NSIS installer
```

出力:

- `src-tauri/target/release/*.exe`
- `src-tauri/target/release/bundle/nsis/*-setup.exe`

Linux/macOS から Windows 向けにビルドする場合は、GitHub Actions の [`.github/workflows/build-windows.yml`](.github/workflows/build-windows.yml) を使用してください。タグ `v*` を push すると draft release が作成されます。

### CLI

```bash
npm run glx -- validate talk.glx
npm run glx -- fmt talk.glx --check
npm run glx -- info talk.glx
npm run glx -- html talk.glx -o talk.html
npm run glx -- new demo.glx --demo
npm run glx -- new talk.glx --template stats --theme paper
npm run glx -- icons rocket
```

### テスト

```bash
npm test
```

`.glx` のパース／シリアライズ往復、PPTX の入出力、アプリの起動スモークテストを含みます。

---

## アーキテクチャ

```
src/
  model/        .glx の型・パーサー・シリアライザー・テーマ・テンプレート
  render/       純粋なスライドレンダラー（エディタ・サムネイル・書き出しで共通）
  store/        Zustand + immer。undo/redo、選択、スライド、ファイル状態
  lib/          保存、Tauriブリッジ、ファイル監視、PPTX、PDF/PNG/HTML書き出し
  components/   キャンバス、インスペクター、スライド一覧、発表、モーダル
src-tauri/      Rust: ネイティブファイルI/O、監視、Git差分、ダイアログ
cli/            エージェント向けCLI
docs/           フォーマット・アイコン仕様・外部AI向け編集ガイド
site/           ランディングページとドキュメントの GitHub Pages 用サイト
skills/         .glx 編集用の Agent Skill（edit-glx）
examples/       サンプル .glx
```

### なぜ HTML風テキストなのか

- 1ブロック＝1要素で、Git差分が読める。
- 座標・色・タイポグラフィがCSS名なので、AIが推測しやすい。
- バイナリコンテナを開かずに編集できる。
- 画像だけ `<data>` に base64 で埋め込み、単一ファイルで持ち運べる。

内部では型付きの `Deck` オブジェクトに変換してレンダリングします。ファイル形式とUIを分離しているため、パーサーを差し替えてもエディタは動きます。

### ファイル監視と競合ガード

1. 開いている `.glx` の親フォルダを Rust の `notify` で監視。
2. 変更を検知したら 220ms デバウンスし、`glx-file-changed` イベントを送信。
3. フロントエンドが再読込。
   - 未保存の編集なし → 自動で反映。
   - 未保存の編集あり → 行差分付きのダイアログで「外部を読み込む / 自分の編集を保持」を選択。
4. 保存時は「最後にディスクへ書いたテキスト」と比較するため、自分の保存で無限リロードしない。
5. フォーカス時と10秒ごとのポーリングでもフォールバック確認。

### オフライン性

- 実行時に外部API・CDN・フォント取得は行いません。
- 画像は data URL として `.glx` に埋め込み。
- WebView2 は NSIS のオフラインインストーラで導入可能。
- Git差分のみ、ローカルの `git` コマンドに依存します（未インストールでも他の機能は動作）。

---

## PPTX の対応範囲

| 機能 | 読み込み | 書き出し |
|---|---|---|
| テキスト | ✅ サイズ・太字・斜体・色・配置 | ✅ |
| 基本図形 | ✅ rect / roundRect / ellipse / triangle / line | ✅ |
| 画像 | ✅ PNG/JPEG/GIF/WebP/SVG | ✅（アイコンはPNG化） |
| 表 | ✅ | ✅ |
| スピーカーノート | ✅ | ✅ |
| グラデーション | ⚠️ 最初の色に近似 | ⚠️ 最初の色に近似 |
| チャート / SmartArt / アニメーション | ❌ スキップ | ❌ |

---

## 既知の制約 (v0.1)

- Windows x64 のみ（インストーラは currentUser インストール）。
- 回転した要素のリサイズはインスペクターの数値入力で行います（キャンバス上のハンドルは回転0°のみ）。
- キャンバスサイズの変更は未対応です（PPTX読み込み時は元のサイズを使用）。
- グループ化、共同編集（CRDT）、クラウド同期は未実装。
- テキストはプレーンテキスト（リッチテキストの部分装飾なし）。
- フォントは環境依存です。配布先にないフォントは代替表示されます。

---

## ロードマップ

- グループ化 / ロック階層
- 表のセル結合・列幅
- 画像のトリミング
- MCP サーバー（エージェントから直接操作）
- 複数ウィンドウ / タブ
- 自動アップデートのバックグラウンド確認（現状は手動チェックのみ）

---

## ライセンス

ライセンスは未設定です。公開・配布前に決める必要があります。
