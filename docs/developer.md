# 開発者向けの説明

## 準備

Node.js 24 で開発します。動作の対象は 22.13 以降です。

```shell
git clone https://github.com/obniz/obniz-cli
cd obniz-cli
npm ci
```

| コマンド                           |                                                       |
| ---------------------------------- | ----------------------------------------------------- |
| `npm run build`                    | `dist` を作り直す                                     |
| `node dist/cli.js os list`         | ビルドしたものを動かす                                |
| `npm test`                         | ビルドしてからテストをすべて実行する                  |
| `npx vitest run test/wifi.test.ts` | テストを 1 ファイルだけ実行する（ビルドはされません） |
| `npm run lint`                     | 書式、ESLint、型を確かめる                            |
| `npm run format`                   | 書式と、ESLint で直せるものを直す                     |
| `npm run codegen`                  | obniz Cloud の API の型を作り直す                     |
| `claude --plugin-dir .`            | 手元の Skill を Claude Code で試す                    |

Codex CLI で手元の Skill を試すには、このリポジトリのルートで次を実行します。

```shell
codex plugin marketplace add .
codex plugin add obniz-cli@obniz
```

新しいセッションで `/skills` を開き、`obniz-cli:obniz` を確認します。たとえば「`$obniz-cli:obniz` ビルド済みの CLI のヘルプで、オンラインのデバイスを JSON で一覧にするコマンドを調べて。クラウドには接続しないで」と頼めば、実機やサインインなしで試せます。

## 構成

| 場所                 |                                                                   |
| -------------------- | ----------------------------------------------------------------- |
| `src/cli.ts`         | 実行の入り口。Node.js のバージョンを確かめ、終了コードを返す      |
| `src/program.ts`     | コマンドラインの解釈とヘルプ                                      |
| `src/command`        | コマンド。`defineCommand()` で定義し、`command/index.ts` に並べる |
| `src/libs/obnizio`   | obniz Cloud の API とサインイン                                   |
| `src/libs/os`        | obnizOS の書き込みと設定                                          |
| `skills/obniz`       | 共通の Skill。Codex の表示設定は `agents/openai.yaml`             |
| `.agents/plugins`    | Codex 用に `skills/.codex-plugin` の設定で `skills` だけを配る    |
| `.claude-plugin`     | Claude Code のプラグインと配布元の設定                            |
| `src/libs/generated` | `graphql` にある問い合わせから作られるファイル。直接は変えない    |
| `src/index.ts`       | このパッケージを `import` するプログラムに公開するもの            |

- コマンドの引数は zod で定義します。同じ定義が、コマンドラインと、`execute()` を呼ぶプログラムの両方で使われます。
- コマンドの名前は「名詞 動詞」です。読み取るコマンドと変更するコマンドは分けます。`formerName` は以前の書き方で、これも動きます。
- `run()` は結果を返し、`show()` がそれを標準出力に表示します。`show()` のあるコマンドには `--json` が付きます。途中経過は `getLogger()` か `startSpinner()` で標準エラー出力に出します。
- 元に戻せないことをするコマンドには `question()` を付けます。実行の前に確認し、`--yes` で省略できます。
- 引数が `deviceArgument` のコマンドは、複数のデバイスも受け付けます。`run()` と `show()` には 1 台分の処理だけを書きます。台数分の繰り返しは `src/command/common/several.ts` が行います。1 台だけを受け付けるコマンドでは `oneDeviceArgument` を使います。
- 失敗は `CliError` で投げます。終了コードも一緒に指定します（`src/errors.ts`）。
- デバイスの操作は、すべて `src/libs/obnizio/control.ts` の `control()` を通して行います。obniz.js は、閉じる直前の命令を捨て、接続できなかった理由を返さず、時間の制限なしに待つことがあるので、そこで補っています。
- `run` は終了時にデバイスをリセットし、ほかの操作は状態を残します。リセットするかどうかはデバイスごとに obniz Cloud が覚えているので、接続のたびに必ず指定します。
- コマンドを変えたら `skills/obniz/SKILL.md` も合わせます。
- Tab キーで補完する候補は、コマンドの定義から作ります（`src/command/completion.ts`）。コマンドを増やしても、直すところはありません。
- obniz.js は 5 のベータ版を使っています。ベータ版の間は動作が変わることがあるので、バージョンを固定しています。正式版が出たら `^5.0.0` にします。
- `serialport` はネイティブコードを含み、入らない環境もあるので、`src/libs/usb.ts` から必要なときだけ読み込みます。
- 書き込みには Espressif 公式の `esptool-js` を使います。ブラウザ用なので、`src/libs/os/serial/web_serial_port.ts` が `serialport` をブラウザのシリアルポートの形にして渡します。

## テスト

テストは、ビルドした CLI を子プロセスとして動かします。デバイスも obniz Cloud も要りません。

- `test/support/fake_device.mjs` は、シリアルポートにつながった ESP32 の代わりです。ブートローダーと obnizOS のコンソールのように答え、書き込まれた内容を記録します。
- `test/support/fake_cloud.mjs` は、obniz Cloud の API の代わりです。
- `test/support/online_device.mjs` は、obniz.js の接続先と、そこにつながったデバイスの代わりです。届いた命令を記録します。
- `test/support/device_lua.mjs` は、そのデバイスの Lua と、保存領域のファイルです。Lua は `wasmoon` が動かす本物の Lua 5.4 で、obnizOS の関数はテストに必要なものだけがあります。
- `test/terminal.test.ts` は端末の中で動かすために Python 3 を使います。
- PowerShell での補完のテストは、PowerShell のある環境でだけ動きます。CI では Windows と macOS で動きます。

書き込みやデバイスとのやり取りを変えたときは、実物のデバイスでも確かめてください。

## リリース

1. バージョンを上げる PR を作ります。Codex のプラグインも同じバージョンにします。違っているとテストが失敗します。

   ```shell
   npm version 1.2.3 --no-git-tag-version
   # skills/.codex-plugin/plugin.json の version も 1.2.3 にする
   ```

2. PR を `master` にマージし、`master` から npm に公開します。`dist` は公開のときに作り直されます。

   ```shell
   git switch master
   git pull
   npm ci
   npm publish
   ```

3. GitHub で `v1.2.3` の Release を作り、変更点を書きます。タグも一緒に作られます。

Skill は npm ではなく、`master` から直接配られます。公開が遅れると、まだ使えないコマンドの説明が先に利用者へ届きます。コマンドを増やしたら、早めに公開してください。

## 環境変数

| 名前                  |                                          |
| --------------------- | ---------------------------------------- |
| `API_HOST`            | GraphQL API の URL                       |
| `OBNIZIO_HOST`        | サインインに使う obniz Cloud の URL      |
| `OBNIZ_SERVER`        | デバイスの操作に使う WebSocket の URL    |
| `APP_ID`、`APP_TOKEN` | サインインに使う WebApp の ID とトークン |
