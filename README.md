# obniz-cli

[日本語はこちら](./README-ja.md)

obniz-cli writes obnizOS to devices such as the ESP32, creates devices on obniz Cloud and sets up their network. It is made for one device as well as for thousands of them.

About obniz: https://obniz.com/

This creates a device on obniz Cloud, writes obnizOS and its device key to the connected hardware, and configures the Wi-Fi:

```shell
obniz-cli os:flash-create -p AUTO --config ./wifi-config.json
```

## Install

You need [Node.js](https://nodejs.org/) 22.13 or later, on macOS, Windows or Linux.

```shell
npm install -g obniz-cli
```

It also installs where there is no USB, such as in a container. Only the commands that use a serial port need the packages for USB.

## Usage

`obniz-cli --help` lists the commands, and `obniz-cli <command> --help` the options of a command.

| Command              |                                                             |
| -------------------- | ----------------------------------------------------------- |
| `signin`             | Sign in to obniz Cloud with the browser                     |
| `signout`            | Sign out                                                    |
| `user:info`          | Show who is signed in                                       |
| `os:flash-create`    | Create a device on obniz Cloud, write obnizOS, configure it |
| `os:flash`           | Write obnizOS to a device, and configure it                 |
| `os:config`          | Configure a device that already has obnizOS                 |
| `os:config-via-wifi` | Send network settings to new devices nearby over Wi-Fi      |
| `os:erase`           | Erase everything on a device                                |
| `os:list`            | List the kinds of hardware and the versions of obnizOS      |
| `os:log`             | Show what a device writes to its serial port, until Ctrl+C  |
| `os:ports`           | List the serial ports of this machine                       |
| `operation:list`     | List your operations                                        |
| `operation:info`     | List the indications of an operation                        |

## Signing in

The commands that use your account on obniz Cloud need a sign-in or an API key.

```shell
obniz-cli signin
```

This opens a page of obniz Cloud. When you have approved it, obniz-cli shows your mail address. `obniz-cli user:info` shows it again later.

If the page does not open by itself, open the address on the screen. `--no-browser` only shows the address. The browser has to run on the same machine.

The sign-in is kept in `~/.config/obniz/storage.json`, on Windows in `%APPDATA%\obniz\storage.json`. `obniz-cli signout` removes it.

### API key

With an API key you need no sign-in. Create one in the developer console of obniz Cloud, and give it with the environment variable `OBNIZ_TOKEN` or with `--token`.

```shell
export OBNIZ_TOKEN="your API key"
obniz-cli os:flash-create -p AUTO
```

If there are several, `--token` goes before `OBNIZ_TOKEN`, and `OBNIZ_TOKEN` before the sign-in.

## Serial port

Connect the device to your machine. `os:ports` lists the ports.

```shell
obniz-cli os:ports
```

Choose one with `-p`. `AUTO` takes the one that looks most like a device. Without `-p`, you choose from a list.

```shell
obniz-cli os:flash -p /dev/tty.usbserial-0001
obniz-cli os:flash -p AUTO
obniz-cli os:flash
```

If something does not work, `--debug` shows details, such as everything that the device sends. This can include the device key and the Wi-Fi password, so do not publish it as it is.

## os:flash-create

Creates a device on obniz Cloud, writes obnizOS to the connected hardware, and writes the device key of the new device to it. The device belongs to the account of the sign-in or of the API key.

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

- `--hardware` is the kind of hardware, `esp32w` by default. `obniz-cli os:list` shows all of them.
- `--version` is the version of obnizOS, by default the latest one. `obniz-cli os:list --hardware m5stickc` shows all of them.
- `--config` also sets up the network. See [Network settings](#network-settings).

The device is created when the connection to the hardware works, and before anything is written. If obniz Cloud does not create it, the hardware stays as it is.

If something fails after that, the next run asks whether to go on with the device that has already been created. To answer without being asked, use `--obniz_id <obnizID>` for that device or `--skiprecovery` for a new one.

### Operations (business plan)

If you have created a facility and an operation on obniz Cloud, obniz-cli can take the network settings from there and report the result. With an API key, the people who do the work do not need your account.

`--operation` is the name of the operation, and `--indication` the ID of the indication.

```shell
obniz-cli os:flash-create --operation obnizBuilding --indication ob-0
```

To work on one device after another, use `next`. It takes the next indication that is not finished.

```shell
obniz-cli os:flash-create --operation obnizBuilding --indication next
```

### Serial codes (for partners)

Partners of obniz can bind the new device to a serial code.

```shell
obniz-cli os:flash-create -p AUTO --hardware m5stickc --bindtoken
```

obniz-cli then waits for the content of the QR code, for example from a barcode reader. `--serial_token` gives it on the command line.

## os:flash

Writes only obnizOS.

```shell
obniz-cli os:flash -p AUTO
```

To set up the device too, give its obnizID. The device key is taken from obniz Cloud.

```shell
obniz-cli os:flash -p AUTO --id 0000-0000 --config ./wifi-config.json
```

Or give the device key itself. It needs the quotes.

```shell
obniz-cli os:flash -p AUTO --devicekey "your device key" --config ./wifi-config.json
```

`os:config` does the same with a device that already has obnizOS.

## Network settings

`--config` takes a JSON file with the network settings, such as the SSID and the password of the Wi-Fi. See [the example](./example_config.json) and the [reference of obnizOS](https://docs.obniz.com/reference/obnizos-for-esp32/settings/).

obnizOS 3.4.5 and older uses [another format](./docs/config-345andolder.md).

## os:config-via-wifi

Sends the same network settings to many devices, with [the Wi-Fi of your machine](https://docs.obniz.com/reference/obnizos-for-esp32/settings/setting-via-browser) instead of a cable.

```shell
obniz-cli os:config-via-wifi --config ./wifi-config.json
```

1. Start the command. It goes on until Ctrl+C.
2. Connect the new devices to power, as many as you like.
3. Disconnect those whose LED shows that they are online.

A device in setting mode, which it enters if you hold its button after the start, is reset first and gets the settings after that.

![](./docs/images/viawifi.png)

`--duplicate false` sends nothing to a device that already got the settings. But the settings may have been sent and the device still not be online, so better leave it out.

## In scripts

obniz-cli asks questions only in a terminal. Elsewhere it stops and says which option is missing.

| Exit code | Meaning                         |
| --------- | ------------------------------- |
| 0         | success                         |
| 1         | something went wrong            |
| 2         | wrong option or missing value   |
| 3         | not signed in, or no permission |
| 4         | not found                       |
| 130       | canceled with Ctrl+C            |

Error messages go to stderr.

## Development

See [docs/developer.md](./docs/developer.md) (in Japanese).
