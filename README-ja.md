# obniz CLI

[English](./README.md)

obniz CLI は、手元の端末、スクリプト、AI エージェントから、実物のデバイスを動かすコマンドラインツールです。

obnizOS の入ったデバイス（ESP32、obniz Board、ゲートウェイなど）は、[obniz](https://obniz.com/ja/) でインターネットにつながります。`obniz` コマンドは、どこにあるデバイスにも届きます。

```shell
obniz device list --online               # オンラインのデバイスを一覧にする
obniz ad read 1234-5678 0                # ピン 0 の電圧を読む
obniz run 1234-5678 measure.mjs          # 手元の JavaScript でデバイスを動かす
obniz lua run 1234-5678 main.lua         # 書いた Lua をデバイスの中で試す
obniz lua write 1234-5678 main.lua       # デバイスだけで動くプログラムを入れる
obniz storage push 1234-5678 files       # デバイスにファイルをコピーする
obniz device ota 1234-5678,8765-4321     # 2 台の obnizOS を更新する
```

- [デバイスを操作する](#デバイスを操作する): ピンの操作、センサーの読み取り、Bluetooth 機器の検出、自分のコードの実行、Lua とファイルの書き込み
- [デバイスを管理する](#デバイスを管理する): 一覧、接続の監視、設定の変更、obnizOS の更新、アプリのインストール。1 台でも、まとめてでも
- [obnizOS を書き込む](#obnizos-を書き込む): ケーブルでつないだデバイスの準備。1 台から数千台まで
- [AI エージェントから使う](#ai-エージェントから使う): エージェントが書いたコードを、実物のデバイスで試す
- [スクリプトから使う](#スクリプトから使う): JSON と終了コード
- [コマンドの一覧](#コマンドの一覧)

手順ごとの説明は、[ドキュメント](https://docs.obniz.com/ja/developer/cli/)にあります。

## 始め方

[Node.js](https://nodejs.org/) 22.13 以降が必要です。macOS、Windows、Linux で使えます。

```shell
npm install -g obniz-cli
```

次に、obniz Cloud にサインインします。ブラウザが開きます。

```shell
obniz auth login
```

これで、自分のデバイスが表示されます。

```shell
obniz device list
```

```
ID         STATE    HARDWARE  OBNIZOS  DESCRIPTION
1234-5678  online   esp32w    7.1.0    living room
2345-6789  offline  m5stickc  7.0.0    garage
```

`obniz --help` でコマンドの一覧、`obniz <コマンド> --help` でそのコマンドのオプションが表示されます。Tab キーで補完することもできます。zsh では、次の行を `~/.zshrc` の最後に加えてください。bash と PowerShell での書き方は `obniz completion --help` で確認できます。

```shell
eval "$(obniz completion zsh)"
```

パッケージの名前は `obniz-cli`、コマンドの名前は `obniz` です。インストールせずに使うときは `npx obniz-cli` とします。`npx obniz` は JavaScript ライブラリの [obniz.js](https://github.com/obniz/obniz) を指すため、このツールは動きません。パッケージは、コンテナのように USB のない環境にもインストールできます。

## AI エージェントから使う

OpenAI Codex や Claude Code のようにコマンドを実行できるエージェントは、デバイスも操作できます。コードを書き、実物のデバイスで動かし、結果を読んで直します。たとえば、次のように頼みます。

> obniz のデバイス 1234-5678 の io0 に SHT31 の SDA、io1 に SCL をつないである。今の温度を教えて。

> 1234-5678 に、io1 がオンの間だけ io2 をオンにする Lua を書いて。ネットワークがなくても動くように。

> オフラインのデバイスはどれ？ いつからオフライン？

Codex と Claude Code には共通の [Skill](./skills/obniz/SKILL.md) を用意しています。コマンドの使い方と、実物を動かすときの注意をエージェントに伝えます。先にエージェントがコマンドを実行する環境で[インストールとサインイン](#始め方)を済ませてください。

**OpenAI Codex**

Codex CLI でプラグインを追加します。

```shell
codex plugin marketplace add obniz/obniz-cli
codex plugin add obniz-cli@obniz
```

新しいセッションで `/skills` を開き、`obniz-cli:obniz` を選べます。まずはデバイスの状態を変えずに、接続状況を確認してみましょう。

> $obniz-cli:obniz オンラインのデバイスの ID、ハードウェア、obnizOS のバージョンを一覧にして。

プロジェクト内だけで使う場合は、プラグインの代わりに [`skills/obniz`](./skills/obniz) をプロジェクトの `.agents/skills/obniz` にコピーします。この場合は `$obniz` で呼び出せます。

**Claude Code**

```shell
claude plugin marketplace add obniz/obniz-cli
claude plugin install obniz-cli@obniz
```

読み取るコマンドと変更するコマンドは分かれています。そのため、読み取りだけを許可し、実物が動く操作は毎回確認する、という使い方ができます。Claude Code では、次の許可ルールでそうなります。

```json
{
  "permissions": {
    "allow": [
      "Bash(obniz device list *)",
      "Bash(obniz device get *)",
      "Bash(obniz device watch *)",
      "Bash(obniz operation list *)",
      "Bash(obniz operation show *)",
      "Bash(obniz ad read *)",
      "Bash(obniz ble scan *)"
    ],
    "ask": [
      "Bash(obniz run *)",
      "Bash(obniz io *)",
      "Bash(obniz pwm *)",
      "Bash(obniz i2c *)",
      "Bash(obniz uart *)",
      "Bash(obniz display *)",
      "Bash(obniz lua *)",
      "Bash(obniz storage *)"
    ]
  }
}
```

`api query` も読み取りだけですが、デバイスキーなどの秘密の値も表示できます。

**ほかのエージェント**

ほかのエージェントでは、[Skill のフォルダー](./skills/obniz)を、そのエージェントが Skill を読む場所にコピーしてください。Skill がなくても、`obniz --help` を読めば使えます。

チャットアプリの AI のように、コマンドを実行できない場合は、[obniz MCP Server](https://docs.obniz.com/ja/developer/mcp-server/) を使ってください。

## デバイスを操作する

### JavaScript を実行する

`run` は、デバイスを動かす JavaScript ファイルを実行します。[obniz.js](https://docs.obniz.com/ja/reference/common/) を使いますが、別にインストールする必要はありません。コードは手元のマシンで動きます。

```js
// measure.mjs
export default async (obniz) => {
  obniz.io0.output(true);
  await obniz.wait(1000);
  return await obniz.ad1.getWait();
};
```

```shell
obniz run 1234-5678 measure.mjs
```

ファイルでは関数を 1 つ `export` します。関数には、接続済みのデバイスが渡されます。関数が返した値は表示されます。関数が終わるとデバイスはリセットされ、出力はすべてオフになります。コードの中で `obniz.resetOnDisconnect(false)` を呼ぶと、そのまま残ります。

60 秒たつと止まります。`--timeout` で変えられます。何も待たずに動き続けるコードは時間では止まらないので、Ctrl+C で止めてください。

### 1 つの操作だけを行う

1 つの操作だけなら、ファイルなしでできます。

```shell
obniz io write 1234-5678 0 on
obniz pwm write 1234-5678 1 50 --freq 1000
obniz i2c read 1234-5678 0x68 2 --sda 4 --scl 5
obniz display print 1234-5678 "Hello"
obniz ble scan 1234-5678
```

これらのコマンドは、デバイスをそのままの状態で残します。オンにしたピンは、コマンドが終わってもオンのままです。

### Lua を動かす

`run` では手元のマシンが処理を行うので、1 つ 1 つの操作がネットワークを通ります。[Lua](https://docs.obniz.com/ja/reference/common/plugin/) はデバイスの中で動きます。ネットワークが切れていても動き続けます。

`lua repl` は、試しながら書くときに使います。入力した内容は、すぐにデバイスで実行されます。

```
$ obniz lua repl 1234-5678
Connected to 1234-5678 (iekilo1, obnizOS 8.0.0). Ctrl+D ends it.
> ad.get(1)
1.65
> function double(n)
>> return n * 2
>> end
> double(21)
42
> storage.info()
{ free = 569344, total = 577536, used = 8192 }
```

`lua run` は、ファイルを保存せずにデバイスで実行し、出力を表示します。Ctrl+C を押すまで続きます。

```lua
-- main.lua: io1 がオンの間、io2 をオンにする
local function follow()
  io.output(2, io.input(1))
end
on_online_loop = follow
on_offline_loop = follow
```

```shell
obniz lua run 1234-5678 main.lua
```

Lua でエラーが起きたときも終わり、原因の行が表示されます。

```
error: main.lua:4: ')' expected (to close '(' at line 3) near 'end'
```

終わるとデバイスはリセットされ、すべての出力が止まります。そして、保存してある Lua がまた動き始めます。Lua の出力が届くのは、Lua の処理に切れ目があるときだけです。自分でループを書かずに、この例のように `on_online_loop()` を使ってください。

`lua write` は、ファイルをデバイスに保存して動かします。その後は、電源が入るたびに動きます。

```shell
obniz lua write 1234-5678 main.lua
```

`lua repl` と `lua run` には obnizOS 7.1 以降が必要です。`lua write` には、obnizOS 7 以降と、[ファイルを保存できるデバイス](https://docs.obniz.com/ja/reference/common/plugin/storage)が必要です。

### ファイルをコピーする

Lua からは、デバイスに保存したファイルも読み書きできます。次のコマンドで、ファイルの一覧を表示したり、手元との間でコピーしたりできます。

```shell
obniz storage list 1234-5678
obniz storage pull 1234-5678 backup
obniz storage push 1234-5678 files
```

`pull` は、デバイスのすべてのファイルをフォルダーにコピーします。`push` は、デバイスのファイルをフォルダーの中身と同じにします。新しいファイルと内容の違うファイルを書き込み、フォルダーにないファイルを消します。保存した Lua（`PLUA`）と、Lua が保存した値（`KVS`）だけは、フォルダーになくても残します。

デバイスの中では、フォルダーを使えません。ファイル名は `DATA_01.CSV` のように、8 文字までの名前と 3 文字までの拡張子で、すべて大文字になります。

`storage format` は、保存した Lua も含めて、すべてのファイルを消します。

```shell
obniz storage format 1234-5678
```

これらのコマンドには、ベータ版の obnizOS 8.0 と、[ファイルを保存できるデバイス](https://docs.obniz.com/ja/reference/common/plugin/storage)が必要です。

### 操作できないとき

アクセストークンのあるデバイスを操作するには、`device_control` の権限が必要です。権限は `obniz auth status` で確かめられます。サインインにはまだこの権限がないので、権限のある [API キー](#api-キー)を使ってください。

1 台のデバイスに同時に接続できるプログラムは、初期設定では 1 つだけです。アプリなどが使っている間は、終了コード 7 で終わります。obniz Cloud のデバイスの設定にある「API最大同時接続数」で増やせます。

## デバイスを管理する

`device list` は、すべてのデバイスを新しい順に表示します。`--online`、`--offline`、`--status`、`--hardware`、`--serial-code` で絞り込めます。

```shell
obniz device list --offline --hardware esp32w
```

`device get` は 1 台の詳細を表示します。`device watch` は、今の接続状況を表示し、その後は変わるたびに表示します。Ctrl+C を押すまで続きます。

```shell
obniz device get 1234-5678
obniz device watch 1234-5678
```

スクリプトの中で、オンラインになるまで待つこともできます。

```shell
obniz device watch 1234-5678 --until online --timeout 60
```

デバイスを自分のものとして登録するには、デバイスに付いている QR コードの内容を渡します。

```shell
obniz device register https://obniz.com/sn/...
```

`device update` は、指定した設定だけを変えます。ほかの設定はそのまま残ります。

```shell
obniz device update 1234-5678 --description "living room" --metadata floor=2
```

`device ota` は、ネットワーク経由で obnizOS を更新します。`--version` を付けないと最新版になります。デバイスはオンラインである必要があり、更新のときに再起動します。

```shell
obniz device ota 1234-5678
```

`device reboot` は、オンラインのデバイスを再起動し、つながり直すまで待ちます。

```shell
obniz device reboot 1234-5678
```

### 複数のデバイスをまとめて操作する

デバイスを操作するコマンドのほとんどは、コンマで区切って複数のデバイスを指定できます。

```shell
obniz device reboot 1234-5678,8765-4321
```

`-` を指定すると、標準入力から読み取ります。次の例は、オンラインのすべてのデバイスの obnizOS を更新します。

```shell
obniz device list --online --ids | obniz device ota - --yes
```

出力の各行には、どのデバイスのものかが表示されます。途中で失敗したデバイスがあっても、残りのデバイスの処理は続きます。失敗したデバイスは、最後の行にまとめて表示されます。`run`、`lua run`、`lua repl`、`device watch`、`storage pull` で指定できるのは 1 台だけです。

### アプリ

`app` は、デバイスへのアプリのインストール、設定の変更、アンインストールを行います。

```shell
obniz app install 1234-5678 wa_MTIz --set interval=60
obniz app config 1234-5678 --set interval=30
obniz app uninstall 1234-5678
```

`wa_MTIz` はアプリの ID で、obniz Cloud のアプリのページで確認できます。`app config` は、指定した設定だけを変えます。ほかの設定はそのまま残ります。

### そのほかの操作: API

`api` は、[obniz Cloud の GraphQL API](https://docs.obniz.com/ja/reference/cloud/cloudapi) に好きな問い合わせを送り、返ってきた内容を表示します。サインインや API キーは、ほかのコマンドと同じものを使います。

```shell
obniz api query '{ user { name plan } }'
obniz api query @request.graphql --variables '{"id": "1234-5678"}'
```

`api query` は、何かを変える問い合わせを受け付けません。変更には `api mutate` を使います。確認はせず、すぐに実行します。

## obnizOS を書き込む

ボードをマシンにつなぎます。次のコマンドは、obnizOS と、obniz Cloud にあるデバイスの設定を書き込みます。

```shell
obniz os flash -p AUTO --hardware esp32w --id 1234-5678 --config wifi.json
```

`-p AUTO` は、デバイスらしいポートを自動で選びます。すべてのポートは `obniz os ports` で、obnizOS のあるハードウェアは `obniz os list` で確認できます。つないだボードのチップに合わない種類を選んだときは、何も書き込まずに終わります。`wifi.json` の書き方は[設定例](./example_config.json)を参照してください。

生産に使うコマンドもあります。`os flash-create` は、obniz Cloud にデバイスを作成し、オペレーションから設定を読み込みます。`os config-via-wifi` は、ネットワーク設定をたくさんのデバイスに送ります。詳しくは「[obnizOS を書き込む](./docs/os-ja.md)」を参照してください。

## スクリプトから使う

結果は標準出力に出ます。途中経過やエラーメッセージは標準エラー出力に出ます。`--json` を付けると、結果が JSON になります。

```shell
obniz device list --offline --json | jq -r '.[] | .id + " " + .description'
```

複数のデバイスを指定したときは、デバイスごとの `id` と `result` の一覧になります。失敗したデバイスには、`result` の代わりに `error` と `exitCode` が入ります。

obniz CLI が質問するのは、端末で実行したときだけです。それ以外では、足りないオプションを表示して終わります。消去や再起動を行うコマンドは、始める前に確認します。`--yes` を付けると確認しません。

| 終了コード | 意味                             |
| ---------- | -------------------------------- |
| 0          | 成功                             |
| 1          | 失敗                             |
| 2          | オプションの誤り、または値の不足 |
| 3          | サインインしていない、権限がない |
| 4          | 見つからない                     |
| 5          | デバイスがオフライン             |
| 6          | 時間切れ                         |
| 7          | デバイスが使用中                 |
| 130        | Ctrl+C で中止した                |

### API キー

API キーがあれば、サインインは要りません。obniz Cloud の開発者コンソールで発行し、環境変数 `OBNIZ_TOKEN` か `--token` で渡します。

```shell
export OBNIZ_TOKEN="発行した API キー"
obniz device list
```

複数あるときは、`--token`、`OBNIZ_TOKEN`、サインインの順に優先されます。

### サインイン

`obniz auth login` を実行すると、obniz Cloud のページが開くので、承認してください。承認が終わると、メールアドレスが表示されます。あとから確かめるには `obniz auth status` を使います。

ページが自動で開かないときは、画面に表示されたアドレスを開いてください。`--no-browser` を付けると、アドレスの表示だけを行います。ブラウザは同じマシンで動かす必要があります。

サインインの情報は `~/.config/obniz/storage.json`（Windows では `%APPDATA%\obniz\storage.json`）に保存されます。`obniz auth logout` で消えます。

## コマンドの一覧

| コマンド             |                                                                  |
| -------------------- | ---------------------------------------------------------------- |
| **デバイスの操作**   |                                                                  |
| `run`                | デバイスを動かす JavaScript ファイルを実行する                   |
| `io read`            | ピンがオンかオフかを表示する                                     |
| `io write`           | ピンをオンまたはオフにする                                       |
| `ad read`            | ピンの電圧を表示する                                             |
| `pwm write`          | ピンに PWM 信号を出す                                            |
| `i2c read`           | I2C につながった部品から読み取る                                 |
| `i2c write`          | I2C につながった部品に書き込む                                   |
| `uart read`          | UART に届いた内容を表示する                                      |
| `uart write`         | UART に文字列を送る                                              |
| `display print`      | ディスプレイに文字を表示する                                     |
| `display clear`      | ディスプレイを消す                                               |
| `ble scan`           | デバイスの周りにある Bluetooth LE 機器の一覧を表示する           |
| `lua run`            | Lua のファイルを、保存せずにデバイスで実行する                   |
| `lua write`          | Lua のファイルをデバイスに保存し、動かす                         |
| `lua repl`           | デバイスで Lua を 1 行ずつ実行する                               |
| `storage list`       | デバイスのファイルの一覧を表示する                               |
| `storage pull`       | デバイスのすべてのファイルをフォルダーにコピーする               |
| `storage push`       | デバイスのファイルを、フォルダーの中身と同じにする               |
| `storage format`     | デバイスのファイルをすべて消す                                   |
| **デバイス**         |                                                                  |
| `device list`        | デバイスの一覧を表示する                                         |
| `device get`         | 1 台の接続状況、設定、メタデータを表示する                       |
| `device watch`       | オンラインやオフラインになったことを表示する                     |
| `device register`    | デバイスの QR コードを使って、自分のデバイスとして登録する       |
| `device update`      | デバイスの設定を変える                                           |
| `device ota`         | オンラインのデバイスの obnizOS を、ネットワーク経由で更新する    |
| `device reboot`      | オンラインのデバイスを再起動し、つながり直すまで待つ             |
| **アプリ**           |                                                                  |
| `app install`        | デバイスにアプリをインストールする                               |
| `app config`         | デバイスに入っているアプリの設定を変える                         |
| `app uninstall`      | デバイスからアプリをアンインストールする                         |
| **オペレーション**   |                                                                  |
| `operation list`     | オペレーションの一覧を表示する                                   |
| `operation show`     | オペレーションの指示の一覧と、その進み具合を表示する             |
| **obnizOS**          |                                                                  |
| `os flash-create`    | obniz Cloud にデバイスを作成し、obnizOS を書き込んで設定する     |
| `os flash`           | obnizOS を書き込んで設定する                                     |
| `os config`          | obnizOS が入っているデバイスを設定する                           |
| `os config-via-wifi` | 近くにある未設定のデバイスへ、Wi-Fi 経由でネットワーク設定を送る |
| `os erase`           | デバイスの中身をすべて消す                                       |
| `os list`            | 対応ハードウェアと obnizOS のバージョンの一覧を表示する          |
| `os monitor`         | デバイスがシリアルポートに出す内容を、Ctrl+C を押すまで表示する  |
| `os ports`           | このマシンのシリアルポートの一覧を表示する                       |
| **そのほかすべて**   |                                                                  |
| `api query`          | GraphQL のクエリを送る（読み取りだけ）                           |
| `api mutate`         | GraphQL のミューテーションを送る（変更する）                     |
| **アカウント**       |                                                                  |
| `auth login`         | ブラウザで obniz Cloud にサインインする                          |
| `auth logout`        | サインアウトする                                                 |
| `auth status`        | サインイン中のユーザーと権限を表示する                           |
| **シェル**           |                                                                  |
| `completion`         | Tab キーでコマンドを補完するためのスクリプトを表示する           |

`os:flash` のような以前の名前も[使えます](#以前の書き方)。

## 以前の書き方

次の書き方と、`obniz-cli` というコマンド名は、今も使えます。0.14 以前から更新するときに確かめることは、[1.0.0 のリリースノート](https://github.com/obniz/obniz-cli/releases/tag/v1.0.0)にあります。

| 以前                                            | 今                                  |
| ----------------------------------------------- | ----------------------------------- |
| `signin`、`signout`                             | `auth login`、`auth logout`         |
| `user:info`                                     | `auth status`                       |
| `os:log`                                        | `os monitor`                        |
| `operation:info --operation <オペレーション名>` | `operation show <オペレーション名>` |
| `os:flash`、`operation:list` など、ほかすべて   | `os flash` など                     |

`os:erase` は、これまでどおり確認せずに消します。

## 開発

[docs/developer.md](./docs/developer.md) を参照してください。
