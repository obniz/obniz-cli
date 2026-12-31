# obniz-cli

[English](./README.md)

obniz-cli は obniz のコマンドラインツールです。ESP32 などのデバイスへの obnizOS の書き込みと、Wi-Fi などのネットワーク設定を行います。1 台だけの設定から、数千台をまとめて生産する場合まで使えます。デバイスの一覧、接続状況の確認、設定の変更、OS の更新、アプリのインストールなど、obniz Cloud の操作もできます。JavaScript でデバイスを動かすこともできます。

obniz について: https://obniz.com/

次の例では、obniz Cloud にデバイスを作成し、つないだハードウェアに obnizOS とデバイスキーを書き込み、`wifi-config.json` の Wi-Fi 設定まで済ませます。

```shell
obniz os flash-create -p AUTO --config ./wifi-config.json
```

次の例では、アカウントのデバイスのうち、オフラインのものを一覧にします。

```shell
obniz device list --offline
```

次の例では、手元の JavaScript でデバイスを動かし、結果を表示します。

```shell
obniz run 1234-5678 ./measure.mjs
```

## インストール

[Node.js](https://nodejs.org/) 22.13 以降が必要です。macOS、Windows、Linux で使えます。

```shell
npm install -g obniz-cli
```

コマンド名は `obniz` です。`obniz-cli` でも同じように動きます。インストールせずに使うときは `npx obniz-cli` とします。`npx obniz` は JavaScript ライブラリの [obniz.js](https://github.com/obniz/obniz) を指すため、このツールは動きません。

コンテナなど、USB のない環境にもインストールできます。USB 用のパッケージが必要なのは、シリアルポートを使うコマンドだけです。

## 使い方

`obniz --help` でコマンドの一覧、`obniz <コマンド> --help` でそのコマンドのオプションが表示されます。

| コマンド             |                                                                  |
| -------------------- | ---------------------------------------------------------------- |
| **アカウント**       |                                                                  |
| `auth login`         | ブラウザで obniz Cloud にサインインする                          |
| `auth logout`        | サインアウトする                                                 |
| `auth status`        | サインイン中のユーザーと権限を表示する                           |
| **デバイス**         |                                                                  |
| `device list`        | デバイスの一覧を表示する                                         |
| `device get`         | 1 台の接続状況、設定、メタデータを表示する                       |
| `device watch`       | オンラインやオフラインになったことを表示する                     |
| `device register`    | デバイスの QR コードを使って、自分のデバイスとして登録する       |
| `device update`      | デバイスの設定を変える                                           |
| `device ota`         | オンラインのデバイスの obnizOS を、ネットワーク経由で更新する    |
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

`os:flash` など、以前の書き方も[そのまま使えます](#以前の書き方)。

## サインイン

obniz Cloud のアカウントを使うコマンドには、サインインか API キーが必要です。

```shell
obniz auth login
```

obniz Cloud のページが開くので、承認してください。承認が終わると、メールアドレスが表示されます。あとから確かめるには `obniz auth status` を使います。

ページが自動で開かないときは、画面に表示されたアドレスを開いてください。`--no-browser` を付けると、アドレスの表示だけを行います。ブラウザは同じマシンで動かす必要があります。

サインインの情報は `~/.config/obniz/storage.json`（Windows では `%APPDATA%\obniz\storage.json`）に保存されます。`obniz auth logout` で消えます。

### API キー

API キーがあれば、サインインは要りません。obniz Cloud の開発者コンソールで発行し、環境変数 `OBNIZ_TOKEN` か `--token` で渡します。

```shell
export OBNIZ_TOKEN="発行した API キー"
obniz device list
```

複数あるときは、`--token`、`OBNIZ_TOKEN`、サインインの順に優先されます。

## obniz Cloud のデバイス

`device list` は、すべてのデバイスを新しい順に表示します。`--online`、`--offline`、`--status`、`--hardware`、`--serial-code` で絞り込めます。

```shell
obniz device list
```

```
ID         STATE    HARDWARE  OBNIZOS  DESCRIPTION
1234-5678  online   esp32w    7.1.0    living room
2345-6789  offline  m5stickc  7.0.0    garage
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

### アプリ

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

## デバイスの操作

`run` は、デバイスを動かす JavaScript ファイルを実行します。[obniz.js](https://docs.obniz.com/reference/sdk/) を使いますが、別にインストールする必要はありません。コードは手元のマシンで動きます。デバイスは、オンラインであればどこにあってもかまいません。

```js
// measure.mjs
export default async (obniz) => {
  obniz.io0.output(true);
  await obniz.wait(1000);
  return await obniz.ad1.getWait();
};
```

```shell
obniz run 1234-5678 ./measure.mjs
```

ファイルでは関数を 1 つ `export` します。関数には、接続済みのデバイスが渡されます。関数が返した値は表示されます。関数が終わるとデバイスはリセットされ、出力はすべてオフになります。コードの中で `obniz.resetOnDisconnect(false)` を呼ぶと、そのまま残ります。

60 秒たつと止まります。`--timeout` で変えられます。何も待たずに動き続けるコードは時間では止まらないので、Ctrl+C で止めてください。

1 つの操作だけなら、ファイルなしでできます。

```shell
obniz io write 1234-5678 0 on
obniz ad read 1234-5678 1
obniz i2c read 1234-5678 0x68 2 --sda 4 --scl 5
obniz ble scan 1234-5678
```

これらのコマンドは、デバイスをそのままの状態で残します。オンにしたピンは、コマンドが終わってもオンのままです。

アクセストークンのあるデバイスを操作するには、`device_control` の権限が必要です。権限は `obniz auth status` で確かめられます。サインインにはまだこの権限がないので、権限のある [API キー](#api-キー)を使ってください。

1 台のデバイスに同時に接続できるプログラムは、初期設定では 1 つだけです。アプリなどが使っている間は、終了コード 7 で終わります。obniz Cloud のデバイスの設定にある「API最大同時接続数」で増やせます。

Bluetooth LE を使えるのは obnizOS 3 から 7 までです。ベータ版の obnizOS 8 では、まだ使えません。

## シリアルポート

デバイスをマシンにつなぎます。使えるポートは `os ports` で確認できます。

```shell
obniz os ports
```

ポートは `-p` で指定します。`AUTO` にすると、デバイスらしいポートを自動で選びます。`-p` を付けないと、一覧から選ぶ画面になります。

```shell
obniz os flash -p /dev/tty.usbserial-0001
obniz os flash -p AUTO
obniz os flash
```

うまくいかないときは `--debug` を付けると、デバイスから届いた内容など、詳しい情報が表示されます。デバイスキーや Wi-Fi のパスワードが含まれることがあるので、そのまま公開しないでください。

## os flash-create

obniz Cloud にデバイスを作成し、つないだハードウェアに obnizOS と、作成したデバイスのデバイスキーを書き込みます。デバイスは、サインイン中のアカウントか、API キーのアカウントのものになります。

```shell
obniz os flash-create -p AUTO --hardware m5stickc --description "obniz for my home"
```

```
Serial Port: decided /dev/tty.usbserial-0001 baudrate 1500000
obnizOS: decided hardware=m5stickc version=7.1.0
Flashing obnizOS :  Connected.
✔ obnizCloud: created device on obnizCloud obnizID=1234-5678 description=obniz for my home region=jp
Flashing obnizOS :  bootloader writing...
Flashing obnizOS :  app writing...
Flashing obnizOS :  partition writing...
Flashing obnizOS :  ota_data writing...
Flashing obnizOS :  Flashed
✔ Configure: Success
1234-5678 is on /dev/tty.usbserial-0001 with obnizOS 7.1.0 for m5stickc.
```

- `--hardware` はハードウェアの種類です。省略すると `esp32w` になります。一覧は `obniz os list` で確認できます。
- `--version` は obnizOS のバージョンです。省略すると最新版になります。一覧は `obniz os list --hardware m5stickc` のように確認できます。
- `--config` を付けると、ネットワークの設定も行います。[ネットワーク設定](#ネットワーク設定)を参照してください。

デバイスは、ハードウェアとの接続を確かめたあと、書き込みを始める前に作成されます。obniz Cloud で作成できなかったときは、何も書き込まずに終わります。

作成したあとで失敗したときは、次に実行したときに、作成済みのデバイスを使うかどうかを聞かれます。あらかじめ指定する場合は、そのデバイスを使うなら `--obniz_id <obnizID>`、新しく作成するなら `--skiprecovery` を付けます。

### オペレーション（ビジネスプラン）

obniz Cloud で施設とオペレーションを作成しておくと、そこからネットワーク設定を読み込み、結果を報告できます。API キーを使えば、作業する人にアカウントを渡さずに済みます。

`--operation` にオペレーション名、`--indication` に指示 ID を指定します。どちらも `obniz operation list` と `obniz operation show <オペレーション名>` で確認できます。

```shell
obniz os flash-create --operation obnizBuilding --indication ob-0
```

続けて何台も作業するときは `next` を指定します。まだ終わっていない指示が、順に選ばれます。

```shell
obniz os flash-create --operation obnizBuilding --indication next
```

### シリアルコード（パートナー専用）

obniz のパートナーは、作成するデバイスをシリアルコードと紐付けられます。

```shell
obniz os flash-create -p AUTO --hardware m5stickc --bindtoken
```

QR コードの内容を待つ画面になるので、バーコードリーダーなどで読み取ってください。`--serial_token` で直接渡すこともできます。

## os flash

obnizOS だけを書き込みます。

```shell
obniz os flash -p AUTO
```

obnizID を指定すると、デバイスの設定も行います。デバイスキーは obniz Cloud から取得します。

```shell
obniz os flash -p AUTO --id 0000-0000 --config ./wifi-config.json
```

デバイスキーを直接指定することもできます。引用符で囲んでください。

```shell
obniz os flash -p AUTO --devicekey "デバイスキー" --config ./wifi-config.json
```

すでに obnizOS が入っているデバイスには、`os config` で同じ設定ができます。

## ネットワーク設定

`--config` には、Wi-Fi の SSID やパスワードなどを書いた JSON ファイルを指定します。[設定例](./example_config.json)と [obnizOS のリファレンス](https://docs.obniz.com/ja/reference/obnizos-for-esp32/settings/)を参照してください。

obnizOS 3.4.5 以前は[別の形式](./docs/config-345andolder.md)です。

## os config-via-wifi

ケーブルではなく、[このマシンの Wi-Fi](https://docs.obniz.com/ja/reference/obnizos-for-esp32/settings/setting-via-browser) を使って、同じネットワーク設定をたくさんのデバイスに送ります。

```shell
obniz os config-via-wifi --config ./wifi-config.json
```

1. コマンドを実行します。Ctrl+C を押すまで続きます。
2. 未設定のデバイスを、何台でも電源につなぎます。
3. LED がオンラインになったものから、電源を外します。

起動後にボタンを長押しすると入る設定モードのデバイスは、いったんリセットしてから設定を送ります。

![](./docs/images/viawifi.png)

`--duplicate false` を付けると、一度送ったデバイスには送りません。ただし、送れても、オンラインになったとは限らないため、おすすめしません。

## スクリプトから使う

結果は標準出力に、途中経過やエラーメッセージなど、それ以外はすべて標準エラー出力に出ます。`--json` を付けると、結果が JSON になります。

```shell
obniz device list --offline --json | jq -r '.[].id'
```

obniz-cli が質問するのは、端末で実行したときだけです。それ以外では、足りないオプションを表示して終わります。`os erase`、`device ota`、`app uninstall` は、始める前に確認します。`--yes` を付けると確認しません。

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

### コーディングエージェントから使う

`obniz run` があれば、エージェントはコードを書き、実機で動かし、結果を見て直せます。Claude Code には、デバイスの扱い方を伝える Skill を用意しています。

```shell
claude plugin marketplace add obniz/obniz-cli
claude plugin install obniz-cli@obniz
```

ほかのエージェントでは、[Skill のフォルダー](./skills/obniz)を、そのエージェントが Skill を読む場所にコピーしてください。

読み取るコマンドと変更するコマンドが分かれているので、読み取りだけを許可し、実物が動く操作は毎回確認する、という使い方ができます。Claude Code では、次の許可ルールでそうなります。

```json
{
  "permissions": {
    "allow": [
      "Bash(obniz device list *)",
      "Bash(obniz device get *)",
      "Bash(obniz device watch *)",
      "Bash(obniz operation list *)",
      "Bash(obniz operation show *)"
    ],
    "ask": [
      "Bash(obniz run *)",
      "Bash(obniz io *)",
      "Bash(obniz pwm *)",
      "Bash(obniz i2c *)",
      "Bash(obniz uart *)",
      "Bash(obniz display *)"
    ]
  }
}
```

`api query` も読み取りだけですが、デバイスキーなどの秘密の値も表示できます。

## 以前の書き方

次の書き方と、`obniz-cli` というコマンド名は、今も使えます。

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
