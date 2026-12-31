# obnizOS を書き込む

[English](./os.md)

obniz CLI は、ESP32 などのデバイスに、ケーブルで obnizOS を書き込んで設定します。1 台だけの作業にも、数千台の生産にも使えます。このページでは、`obniz os` で始まるコマンドを詳しく説明します。インストールの方法は [README](../README-ja.md) を参照してください。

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

- `--hardware` はハードウェアの種類です。省略すると `esp32w` になります。一覧は `obniz os list` で確認できます。つないだハードウェアのチップに合わない種類のときは、何も書き込まず、デバイスも作成しません。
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

`--config` には、Wi-Fi の SSID やパスワードなどを書いた JSON ファイルを指定します。[設定例](../example_config.json)と [obnizOS のリファレンス](https://docs.obniz.com/ja/reference/obnizos-for-esp32/settings/)を参照してください。

obnizOS 3.4.5 以前は[別の形式](./config-345andolder-ja.md)です。

## os config-via-wifi

ケーブルではなく、[このマシンの Wi-Fi](https://docs.obniz.com/ja/reference/obnizos-for-esp32/settings/setting-via-browser) を使って、同じネットワーク設定をたくさんのデバイスに送ります。

```shell
obniz os config-via-wifi --config ./wifi-config.json
```

1. コマンドを実行します。Ctrl+C を押すまで続きます。
2. 未設定のデバイスを、何台でも電源につなぎます。
3. LED がオンラインになったものから、電源を外します。

起動後にボタンを長押しすると入る設定モードのデバイスは、いったんリセットしてから設定を送ります。

![](./images/viawifi.png)

`--duplicate false` を付けると、一度送ったデバイスには送りません。ただし、送れても、オンラインになったとは限らないため、おすすめしません。
