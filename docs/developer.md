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

## 構成

| 場所                 |                                                                   |
| -------------------- | ----------------------------------------------------------------- |
| `src/cli.ts`         | 実行の入り口。Node.js のバージョンを確かめ、終了コードを返す      |
| `src/program.ts`     | コマンドラインの解釈とヘルプ                                      |
| `src/command`        | コマンド。`defineCommand()` で定義し、`command/index.ts` に並べる |
| `src/libs/obnizio`   | obniz Cloud の API とサインイン                                   |
| `src/libs/os`        | obnizOS の書き込みと設定                                          |
| `src/libs/generated` | `graphql` にある問い合わせから作られるファイル。直接は変えない    |
| `src/index.ts`       | このパッケージを `import` するプログラムに公開するもの            |

- コマンドの引数は zod で定義します。同じ定義が、コマンドラインと、`execute()` を呼ぶプログラムの両方で使われます。
- コマンドの名前は「名詞 動詞」です。読み取るコマンドと変更するコマンドは分けます。`formerName` は以前の書き方で、これも動きます。
- `run()` は結果を返し、`show()` がそれを標準出力に表示します。`show()` のあるコマンドには `--json` が付きます。途中経過は `getLogger()` か `startSpinner()` で標準エラー出力に出します。
- 元に戻せないことをするコマンドには `question()` を付けます。実行の前に確認し、`--yes` で省略できます。
- 失敗は `CliError` で投げます。終了コードも一緒に指定します（`src/errors.ts`）。
- USB 用のパッケージはネイティブコードを含み、入らない環境もあるので、`src/libs/usb.ts` から必要なときだけ読み込みます。

## テスト

テストは、ビルドした CLI を子プロセスとして動かします。デバイスも obniz Cloud も要りません。

- `test/support/fake_device.mjs` は、シリアルポートにつながった ESP32 の代わりです。ブートローダーと obnizOS のコンソールのように答え、書き込まれた内容を記録します。
- `test/support/fake_cloud.mjs` は、obniz Cloud の API の代わりです。
- `test/terminal.test.ts` は端末の中で動かすために Python 3 を使います。

書き込みやデバイスとのやり取りを変えたときは、実物のデバイスでも確かめてください。

## 環境変数

| 名前                  |                                          |
| --------------------- | ---------------------------------------- |
| `API_HOST`            | GraphQL API の URL                       |
| `OBNIZIO_HOST`        | サインインに使う obniz Cloud の URL      |
| `APP_ID`、`APP_TOKEN` | サインインに使う WebApp の ID とトークン |
