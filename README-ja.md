# obniz-cli

[English](./README.md)

obniz-cli は、ESP32 などのデバイスへの obnizOS の書き込み、obniz Cloud でのデバイスの作成、Wi-Fi などのネットワーク設定を行うコマンドラインツールです。1 台だけの設定から、数千台をまとめて生産する場合まで使えます。

obniz について: https://obniz.com/

次の例では、obniz Cloud にデバイスを作成し、つないだハードウェアに obnizOS とデバイスキーを書き込み、`wifi-config.json` の Wi-Fi 設定まで済ませます。

```shell
obniz-cli os:flash-create -p AUTO --config ./wifi-config.json
```

## インストール

[Node.js](https://nodejs.org/) 22.13 以降が必要です。macOS、Windows、Linux で使えます。

```shell
npm install -g obniz-cli
```

コンテナなど、USB のない環境にもインストールできます。USB 用のパッケージが必要なのは、シリアルポートを使うコマンドだけです。

## 使い方

`obniz-cli --help` でコマンドの一覧、`obniz-cli <コマンド> --help` でそのコマンドのオプションが表示されます。

| コマンド             |                                                                  |
| -------------------- | ---------------------------------------------------------------- |
| `signin`             | ブラウザで obniz Cloud にサインインする                          |
| `signout`            | サインアウトする                                                 |
| `user:info`          | サインイン中のユーザーを表示する                                 |
| `os:flash-create`    | obniz Cloud にデバイスを作成し、obnizOS を書き込んで設定する     |
| `os:flash`           | obnizOS を書き込んで設定する                                     |
| `os:config`          | obnizOS が入っているデバイスを設定する                           |
| `os:config-via-wifi` | 近くにある未設定のデバイスへ、Wi-Fi 経由でネットワーク設定を送る |
| `os:erase`           | デバイスの中身をすべて消す                                       |
| `os:list`            | 対応ハードウェアと obnizOS のバージョンの一覧を表示する          |
| `os:log`             | デバイスがシリアルポートに出す内容を、Ctrl+C を押すまで表示する  |
| `os:ports`           | このマシンのシリアルポートの一覧を表示する                       |
| `operation:list`     | オペレーションの一覧を表示する                                   |
| `operation:info`     | オペレーションの指示の一覧を表示する                             |

## サインイン

obniz Cloud のアカウントを使うコマンドには、サインインか API キーが必要です。

```shell
obniz-cli signin
```

obniz Cloud のページが開くので、承認してください。承認が終わると、メールアドレスが表示されます。あとから確かめるには `obniz-cli user:info` を使います。

ページが自動で開かないときは、画面に表示されたアドレスを開いてください。`--no-browser` を付けると、アドレスの表示だけを行います。ブラウザは同じマシンで動かす必要があります。

サインインの情報は `~/.config/obniz/storage.json`（Windows では `%APPDATA%\obniz\storage.json`）に保存されます。`obniz-cli signout` で消えます。

### API キー

API キーがあれば、サインインは要りません。obniz Cloud の開発者コンソールで発行し、環境変数 `OBNIZ_TOKEN` か `--token` で渡します。

```shell
export OBNIZ_TOKEN="発行した API キー"
obniz-cli os:flash-create -p AUTO
```

複数あるときは、`--token`、`OBNIZ_TOKEN`、サインインの順に優先されます。

## シリアルポート

デバイスをマシンにつなぎます。使えるポートは `os:ports` で確認できます。

```shell
obniz-cli os:ports
```

ポートは `-p` で指定します。`AUTO` にすると、デバイスらしいポートを自動で選びます。`-p` を付けないと、一覧から選ぶ画面になります。

```shell
obniz-cli os:flash -p /dev/tty.usbserial-0001
obniz-cli os:flash -p AUTO
obniz-cli os:flash
```

うまくいかないときは `--debug` を付けると、デバイスから届いた内容など、詳しい情報が表示されます。デバイスキーや Wi-Fi のパスワードが含まれることがあるので、そのまま公開しないでください。

## os:flash-create

obniz Cloud にデバイスを作成し、つないだハードウェアに obnizOS と、作成したデバイスのデバイスキーを書き込みます。デバイスは、サインイン中のアカウントか、API キーのアカウントのものになります。

```shell
obniz-cli os:flash-create -p AUTO --hardware m5stickc --description "obniz for my home"
```

```
Serial Port: decided /dev/tty.usbserial-0001 baudrate 1500000
obnizOS: decided hardware=m5stickc version=7.1.0
Flashing obnizOS :  Connected.
✔ obnizCloud: created device on obnizCloud obnizID=1234-5678 description=obniz for my home region=jp
Flashing obnizOS :  bootloader writing...
Flashing obnizOS :  app writing...
Flashing obnizOS :  partition writing...
Flashing obnizOS :  Flashed
✔ Configure: Success
```

- `--hardware` はハードウェアの種類です。省略すると `esp32w` になります。一覧は `obniz-cli os:list` で確認できます。
- `--version` は obnizOS のバージョンです。省略すると最新版になります。一覧は `obniz-cli os:list --hardware m5stickc` のように確認できます。
- `--config` を付けると、ネットワークの設定も行います。[ネットワーク設定](#ネットワーク設定)を参照してください。

デバイスは、ハードウェアとの接続を確かめたあと、書き込みを始める前に作成されます。obniz Cloud で作成できなかったときは、何も書き込まずに終わります。

作成したあとで失敗したときは、次に実行したときに、作成済みのデバイスを使うかどうかを聞かれます。あらかじめ指定する場合は、そのデバイスを使うなら `--obniz_id <obnizID>`、新しく作成するなら `--skiprecovery` を付けます。

### オペレーション（ビジネスプラン）

obniz Cloud で施設とオペレーションを作成しておくと、そこからネットワーク設定を読み込み、結果を報告できます。API キーを使えば、作業する人にアカウントを渡さずに済みます。

`--operation` にオペレーション名、`--indication` に指示 ID を指定します。

```shell
obniz-cli os:flash-create --operation obnizBuilding --indication ob-0
```

続けて何台も作業するときは `next` を指定します。まだ終わっていない指示が、順に選ばれます。

```shell
obniz-cli os:flash-create --operation obnizBuilding --indication next
```

### シリアルコード（パートナー専用）

obniz のパートナーは、作成するデバイスをシリアルコードと紐付けられます。

```shell
obniz-cli os:flash-create -p AUTO --hardware m5stickc --bindtoken
```

QR コードの内容を待つ画面になるので、バーコードリーダーなどで読み取ってください。`--serial_token` で直接渡すこともできます。

## os:flash

obnizOS だけを書き込みます。

```shell
obniz-cli os:flash -p AUTO
```

obnizID を指定すると、デバイスの設定も行います。デバイスキーは obniz Cloud から取得します。

```shell
obniz-cli os:flash -p AUTO --id 0000-0000 --config ./wifi-config.json
```

デバイスキーを直接指定することもできます。引用符で囲んでください。

```shell
obniz-cli os:flash -p AUTO --devicekey "デバイスキー" --config ./wifi-config.json
```

すでに obnizOS が入っているデバイスには、`os:config` で同じ設定ができます。

## ネットワーク設定

`--config` には、Wi-Fi の SSID やパスワードなどを書いた JSON ファイルを指定します。[設定例](./example_config.json)と [obnizOS のリファレンス](https://docs.obniz.com/ja/reference/obnizos-for-esp32/settings/)を参照してください。

obnizOS 3.4.5 以前は[別の形式](./docs/config-345andolder.md)です。

## os:config-via-wifi

ケーブルではなく、[このマシンの Wi-Fi](https://docs.obniz.com/ja/reference/obnizos-for-esp32/settings/setting-via-browser) を使って、同じネットワーク設定をたくさんのデバイスに送ります。

```shell
obniz-cli os:config-via-wifi --config ./wifi-config.json
```

1. コマンドを実行します。Ctrl+C を押すまで続きます。
2. 未設定のデバイスを、何台でも電源につなぎます。
3. LED がオンラインになったものから、電源を外します。

起動後にボタンを長押しすると入る設定モードのデバイスは、いったんリセットしてから設定を送ります。

![](./docs/images/viawifi.png)

`--duplicate false` を付けると、一度送ったデバイスには送りません。ただし、送れても、オンラインになったとは限らないため、おすすめしません。

## スクリプトから使う

obniz-cli が質問するのは、端末で実行したときだけです。それ以外では、足りないオプションを表示して終わります。

| 終了コード | 意味                             |
| ---------- | -------------------------------- |
| 0          | 成功                             |
| 1          | 失敗                             |
| 2          | オプションの誤り、または値の不足 |
| 3          | サインインしていない、権限がない |
| 4          | 見つからない                     |
| 130        | Ctrl+C で中止した                |

エラーメッセージは標準エラー出力に出ます。

## 開発

[docs/developer.md](./docs/developer.md) を参照してください。
