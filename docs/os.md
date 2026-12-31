# Write obnizOS

[日本語はこちら](./os-ja.md)

With a cable, obniz CLI writes obnizOS to devices such as the ESP32 and sets them up, one device as well as thousands of them. This page has the details of the commands that start with `obniz os`. [The README](../README.md) shows how to install obniz CLI.

## Serial port

Connect the device to your machine. `os ports` lists the ports.

```shell
obniz os ports
```

Choose one with `-p`. `AUTO` takes the one that looks most like a device. Without `-p`, you choose from a list.

```shell
obniz os flash -p /dev/tty.usbserial-0001
obniz os flash -p AUTO
obniz os flash
```

If something does not work, `--debug` shows details, such as everything that the device sends. This can include the device key and the Wi-Fi password, so do not publish it as it is.

## os flash-create

Creates a device on obniz Cloud, writes obnizOS to the connected hardware, and writes the device key of the new device to it. The device belongs to the account of the sign-in or of the API key.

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

- `--hardware` is the kind of hardware, `esp32w` by default. `obniz os list` shows all of them. If its obnizOS is made for another chip than the connected one, nothing is written, and no device is created.
- `--version` is the version of obnizOS, by default the latest one. `obniz os list --hardware m5stickc` shows all of them.
- `--config` also sets up the network. See [Network settings](#network-settings).

The device is created when the connection to the hardware works, and before anything is written. If obniz Cloud does not create it, the hardware stays as it is.

If something fails after that, the next run asks whether to go on with the device that has already been created. To answer without being asked, use `--obniz_id <obnizID>` for that device or `--skiprecovery` for a new one.

### Operations (business plan)

If you have created a facility and an operation on obniz Cloud, obniz CLI can take the network settings from there and report the result. With an API key, the people who do the work do not need your account.

`--operation` is the name of the operation, and `--indication` the ID of the indication. `obniz operation list` and `obniz operation show <name>` show them.

```shell
obniz os flash-create --operation obnizBuilding --indication ob-0
```

To work on one device after another, use `next`. It takes the next indication that is not finished.

```shell
obniz os flash-create --operation obnizBuilding --indication next
```

### Serial codes (for partners)

Partners of obniz can bind the new device to a serial code.

```shell
obniz os flash-create -p AUTO --hardware m5stickc --bindtoken
```

obniz CLI then waits for the content of the QR code, for example from a barcode reader. `--serial_token` gives it on the command line.

## os flash

Writes only obnizOS.

```shell
obniz os flash -p AUTO
```

To set up the device too, give its obnizID. The device key is taken from obniz Cloud.

```shell
obniz os flash -p AUTO --id 0000-0000 --config ./wifi-config.json
```

Or give the device key itself. It needs the quotes.

```shell
obniz os flash -p AUTO --devicekey "your device key" --config ./wifi-config.json
```

`os config` does the same with a device that already has obnizOS.

## Network settings

`--config` takes a JSON file with the network settings, such as the SSID and the password of the Wi-Fi. See [the example](../example_config.json) and the [reference of obnizOS](https://docs.obniz.com/reference/obnizos-for-esp32/settings/).

obnizOS 3.4.5 and older uses [another format](./config-345andolder.md).

## os config-via-wifi

Sends the same network settings to many devices, with [the Wi-Fi of your machine](https://docs.obniz.com/reference/obnizos-for-esp32/settings/setting-via-browser) instead of a cable.

```shell
obniz os config-via-wifi --config ./wifi-config.json
```

1. Start the command. It goes on until Ctrl+C.
2. Connect the new devices to power, as many as you like.
3. Disconnect those whose LED shows that they are online.

A device in setting mode, which it enters if you hold its button after the start, is reset first and gets the settings after that.

![](./images/viawifi.png)

`--duplicate false` sends nothing to a device that already got the settings. But the settings may have been sent and the device still not be online, so better leave it out.
