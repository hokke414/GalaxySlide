# アプリ内アップデート（Tauri updater）

GalaxySlide は Tauri 公式の [updater プラグイン](https://v2.tauri.app/plugin/updater/) を使い、インストール版（NSIS Setup.exe）をアプリ内から更新できます。

- アップデートの確認は **ユーザーが「アップデートを確認」を押したときだけ** 行います（起動時の自動チェックなし・オフライン優先）。
- 確認できる場所: トップバーの更新アイコン、コマンドパレット（`Ctrl+K` →「アップデートを確認」）。
- ポータブル版（`GalaxySlide-portable.zip`）は **自動更新の対象外** です。新しい ZIP を手動で取得してください。

## 1. 署名鍵を生成する

アップデートの改ざんを防ぐため、Tauri は専用の署名鍵を要求します。**初回に一度だけ**、安全なマシンで生成してください。

```bash
npx tauri signer generate -w ~/.tauri/galaxyslide.key
```

- `~/.tauri/galaxyslide.key` — 秘密鍵。**絶対にコミットしない・共有しない。**
- `~/.tauri/galaxyslide.key.pub` — 公開鍵。`tauri.conf.json` に貼り付けます。
- パスワードの入力を求められます。空でも構いませんが、その場合は GitHub Secrets の `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` も空にします。

> 鍵を紛失すると、既存ユーザーへ新しいアップデートを配信できなくなります。秘密鍵とパスワードは安全な場所（パスワードマネージャー等）に保管してください。

## 2. GitHub Secrets を登録する

リポジトリの **Settings → Secrets and variables → Actions** に以下を追加します。

| Secret 名 | 値 |
|---|---|
| `TAURI_SIGNING_PRIVATE_KEY` | 秘密鍵ファイルの中身（`~/.tauri/galaxyslide.key` の全文） |
| `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | 鍵生成時に設定したパスワード（未設定なら空文字） |

`.github/workflows/build-windows.yml` の「Build .exe + installer」ステップがこれらを `tauri build` に渡します。`bundle.createUpdaterArtifacts: true` により、ビルド時に `*-setup.exe.sig` が生成されます。

> Secrets が未設定だと `.sig` が生成されず、ワークフローは「Updater signature not found」で失敗します。これは意図的な安全装置です（署名なしのリリースを配信しない）。

## 3. `tauri.conf.json` の公開鍵を差し替える

`src-tauri/tauri.conf.json` の `plugins.updater.pubkey` には、`~/.tauri/galaxyslide.key.pub` の中身を **base64 エンコードした文字列** を設定します（このリポジトリでは v0.1.2 時点で設定済みです。鍵を新規作成・ローテーションした場合のみ差し替えてください）。

```bash
# .pub の内容を改行なしの base64 にする（Linux / WSL）
base64 -w0 ~/.tauri/galaxyslide.key.pub
```

```powershell
# Windows PowerShell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\.tauri\galaxyslide.key.pub"))
```

```json
{
  "plugins": {
    "updater": {
      "endpoints": [
        "https://github.com/hokke414/GalaxySlide/releases/latest/download/latest.json"
      ],
      "pubkey": "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IC4uLgpSVy4uLgo=",
      "windows": {
        "installMode": "passive"
      }
    }
  }
}
```

- `pubkey` が空のままのビルドでは、アップデート確認は「このビルドではアップデートが設定されていません」というエラーになります。アプリ自体は通常どおり動作します。
- `endpoints` は公開リリースの `latest.json` を指します。リポジトリが private の間は取得できません。

## 4. リリースする

1. `package.json` / `src-tauri/tauri.conf.json` / `src-tauri/Cargo.toml` のバージョンを上げる。
2. タグを push する（例: `v0.2.0`）。
3. GitHub Actions が Windows ビルド・署名・`latest.json` 生成を行い、draft リリースを作成する。
4. draft を **公開（Publish release）** する。

`latest.json` はワークフローの PowerShell ステップが生成します。

```json
{
  "version": "0.2.0",
  "notes": "GalaxySlide 0.2.0",
  "pub_date": "2026-12-11T00:00:00Z",
  "platforms": {
    "windows-x86_64": {
      "signature": "<*-setup.exe.sig の中身>",
      "url": "https://github.com/hokke414/GalaxySlide/releases/download/v0.2.0/GalaxySlide_0.2.0_x64-setup.exe"
    }
  }
}
```

### 注意: draft のままでは更新できない

アップデートのエンドポイントは `releases/latest/download/latest.json` です。GitHub の `latest` は **公開済みの最新リリース** を指すため、リリースが draft の間は 404 になり、アプリ側は「アップデートを確認できません」と表示します。必ず Publish してください。

### アセット名と URL の一致

GitHub はアップロード時にアセット名の一部の文字（スペースなど）を置換することがあります。ワークフローでは NSIS インストーラを `dist-win/` へコピーする際にスペースをドットへ置換し、`latest.json` の `url` とリリースアセット名を一致させています。インストーラ名を手動で変更する場合は、`url` のファイル名も同じにしてください。

## 5. 動作確認

- インストール版で「アップデートを確認」→ 新バージョンがあればリリースノートと「ダウンロードして再起動」が表示されます。
- 署名が一致しない場合は「署名を検証できませんでした」と表示され、インストールは中止されます。
- オフライン時は「オフラインのようです」と表示されます。編集機能は影響を受けません。

## トラブルシューティング

| 症状 | 確認すること |
|---|---|
| 「アップデートが設定されていません」 | `plugins.updater.pubkey` が空。手順 3 で差し替える。 |
| 「署名を検証できませんでした」 | `pubkey` と署名鍵のペアが一致しているか。Secrets の鍵を替えた場合は再ビルドが必要。 |
| 常に「最新版です」 | リリースが draft のまま／`latest.json` の `version` がアプリのバージョン以下／タグを push していない。 |
| 404 / オフライン扱い | リポジトリが private、または `releases/latest/download/latest.json` が存在しない。 |
| CI が「Updater signature not found」で失敗 | `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` が未設定。 |
