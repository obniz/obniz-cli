# obniz-cli

[日本語はこちら](./README-ja.md)

obniz-cli is the command line tool of obniz. It writes obnizOS to devices such as the ESP32 and sets up their network, for one device as well as for thousands of them. It also works with the devices on obniz Cloud: list them, see whether they are online, change their settings, update them, install apps, and control them with JavaScript.

About obniz: https://obniz.com/

This creates a device on obniz Cloud, writes obnizOS and its device key to the connected hardware, and configures the Wi-Fi:

```shell
obniz os flash-create -p AUTO --config ./wifi-config.json
```

This lists the devices of your account that are offline:

```shell
obniz device list --offline
```

This runs your JavaScript with a device, and prints the result:

```shell
obniz run 1234-5678 ./measure.mjs
```

## Install

You need [Node.js](https://nodejs.org/) 22.13 or later, on macOS, Windows or Linux.

```shell
npm install -g obniz-cli
```

The command is `obniz`. `obniz-cli` is another name for it. To run it without installing it, use `npx obniz-cli`: `npx obniz` is something else, the JavaScript library [obniz.js](https://github.com/obniz/obniz).

It also installs where there is no USB, such as in a container. Only the commands that use a serial port need the packages for USB.

## Usage

`obniz --help` lists the commands, and `obniz <command> --help` the options of a command.

| Command              |                                                             |
| -------------------- | ----------------------------------------------------------- |
| **Account**          |                                                             |
| `auth login`         | Sign in to obniz Cloud with the browser                     |
| `auth logout`        | Sign out                                                    |
| `auth status`        | Show who is signed in, and with which permissions           |
| **Devices**          |                                                             |
| `device list`        | List your devices                                           |
| `device get`         | Show a device: connection, settings, metadata               |
| `device watch`       | Show when a device goes online or offline                   |
| `device register`    | Make a device yours with the QR code on it                  |
| `device update`      | Change the settings of a device                             |
| `device ota`         | Update obnizOS of an online device through the network      |
| **Device control**   |                                                             |
| `run`                | Run a JavaScript file that controls a device                |
| `io read`            | Show whether a pin is on or off                             |
| `io write`           | Turn a pin on or off                                        |
| `ad read`            | Show the voltage of a pin                                   |
| `pwm write`          | Put a PWM signal on a pin                                   |
| `i2c read`           | Read bytes from a part on the I2C bus                       |
| `i2c write`          | Write bytes to a part on the I2C bus                        |
| `uart read`          | Show what arrives on a UART                                 |
| `uart write`         | Send a text on a UART                                       |
| `display print`      | Show a text on the display                                  |
| `display clear`      | Clear the display                                           |
| `ble scan`           | List the Bluetooth LE devices around a device               |
| **Apps**             |                                                             |
| `app install`        | Install an app on a device                                  |
| `app config`         | Change the settings of the app on a device                  |
| `app uninstall`      | Uninstall the app from a device                             |
| **Operations**       |                                                             |
| `operation list`     | List your operations                                        |
| `operation show`     | List the indications of an operation and how far they are   |
| **obnizOS**          |                                                             |
| `os flash-create`    | Create a device on obniz Cloud, write obnizOS, configure it |
| `os flash`           | Write obnizOS to a device, and configure it                 |
| `os config`          | Configure a device that already has obnizOS                 |
| `os config-via-wifi` | Send network settings to new devices nearby over Wi-Fi      |
| `os erase`           | Erase everything on a device                                |
| `os list`            | List the kinds of hardware and the versions of obnizOS      |
| `os monitor`         | Show what a device writes to its serial port, until Ctrl+C  |
| `os ports`           | List the serial ports of this machine                       |
| **Everything else**  |                                                             |
| `api query`          | Send a GraphQL query, which only reads                      |
| `api mutate`         | Send a GraphQL mutation, which changes something            |

The names of earlier versions, such as `os:flash`, [still work](#names-in-earlier-versions).

## Signing in

The commands that use your account on obniz Cloud need a sign-in or an API key.

```shell
obniz auth login
```

This opens a page of obniz Cloud. When you have approved it, obniz-cli shows your mail address. `obniz auth status` shows it again later.

If the page does not open by itself, open the address on the screen. `--no-browser` only shows the address. The browser has to run on the same machine.

The sign-in is kept in `~/.config/obniz/storage.json`, on Windows in `%APPDATA%\obniz\storage.json`. `obniz auth logout` removes it.

### API key

With an API key you need no sign-in. Create one in the developer console of obniz Cloud, and give it with the environment variable `OBNIZ_TOKEN` or with `--token`.

```shell
export OBNIZ_TOKEN="your API key"
obniz device list
```

If there are several, `--token` goes before `OBNIZ_TOKEN`, and `OBNIZ_TOKEN` before the sign-in.

## Devices on obniz Cloud

`device list` shows all of them, the newest first. `--online`, `--offline`, `--status`, `--hardware` and `--serial-code` choose some of them.

```shell
obniz device list
```

```
ID         STATE    HARDWARE  OBNIZOS  DESCRIPTION
1234-5678  online   esp32w    7.1.0    living room
2345-6789  offline  m5stickc  7.0.0    garage
```

`device get` shows one device, and `device watch` its connection now and each time it changes, until Ctrl+C.

```shell
obniz device get 1234-5678
obniz device watch 1234-5678
```

A script can wait until a device is online:

```shell
obniz device watch 1234-5678 --until online --timeout 60
```

To make a device yours, give the content of the QR code on it:

```shell
obniz device register https://obniz.com/sn/...
```

`device update` changes the settings that you give. All others stay as they are.

```shell
obniz device update 1234-5678 --description "living room" --metadata floor=2
```

`device ota` updates obnizOS through the network, to the latest version or to the one that you give with `--version`. The device must be online, and restarts.

```shell
obniz device ota 1234-5678
```

### Apps

```shell
obniz app install 1234-5678 wa_MTIz --set interval=60
obniz app config 1234-5678 --set interval=30
obniz app uninstall 1234-5678
```

`wa_MTIz` is the ID of the app, which its page on obniz Cloud shows. `app config` changes the settings that you give. All others stay as they are.

### Everything else: the API

`api` sends any request to the [GraphQL API of obniz Cloud](https://docs.obniz.com/reference/cloud/cloudapi), with your sign-in or API key, and prints the answer.

```shell
obniz api query '{ user { name plan } }'
obniz api query @request.graphql --variables '{"id": "1234-5678"}'
```

`api query` refuses a request that changes something. `api mutate` is for those, and does not ask before it does something.

## Device control

`run` runs a JavaScript file that controls a device with [obniz.js](https://docs.obniz.com/reference/sdk/), which is included. The code runs on your machine. The device can be anywhere, as long as it is online.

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

The file exports a function, which gets the connected device. What the function returns is printed. When it has finished, the device is reset, which turns all outputs off. `obniz.resetOnDisconnect(false)` in the code leaves them as they are.

It stops after 60 seconds, or after the time that you give with `--timeout`. Code that never waits for anything cannot be stopped like that, only with Ctrl+C.

For single steps, there are commands that need no file:

```shell
obniz io write 1234-5678 0 on
obniz ad read 1234-5678 1
obniz i2c read 1234-5678 0x68 2 --sda 4 --scl 5
obniz ble scan 1234-5678
```

They leave the device as it is then. A pin that you turn on stays on after the command.

If the device has an access token, you need the permission `device_control`, which `obniz auth status` shows. The sign-in does not have it yet, so use an [API key](#api-key) that does.

By default, only one program at a time can be connected to a device. While an app uses it, these commands end with exit code 7. "API Max Concurrent" in the settings of the device on obniz Cloud allows more.

Bluetooth LE works with obnizOS 3 to 7, not yet with obnizOS 8, which is in beta.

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

- `--hardware` is the kind of hardware, `esp32w` by default. `obniz os list` shows all of them.
- `--version` is the version of obnizOS, by default the latest one. `obniz os list --hardware m5stickc` shows all of them.
- `--config` also sets up the network. See [Network settings](#network-settings).

The device is created when the connection to the hardware works, and before anything is written. If obniz Cloud does not create it, the hardware stays as it is.

If something fails after that, the next run asks whether to go on with the device that has already been created. To answer without being asked, use `--obniz_id <obnizID>` for that device or `--skiprecovery` for a new one.

### Operations (business plan)

If you have created a facility and an operation on obniz Cloud, obniz-cli can take the network settings from there and report the result. With an API key, the people who do the work do not need your account.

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

obniz-cli then waits for the content of the QR code, for example from a barcode reader. `--serial_token` gives it on the command line.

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

`--config` takes a JSON file with the network settings, such as the SSID and the password of the Wi-Fi. See [the example](./example_config.json) and the [reference of obnizOS](https://docs.obniz.com/reference/obnizos-for-esp32/settings/).

obnizOS 3.4.5 and older uses [another format](./docs/config-345andolder.md).

## os config-via-wifi

Sends the same network settings to many devices, with [the Wi-Fi of your machine](https://docs.obniz.com/reference/obnizos-for-esp32/settings/setting-via-browser) instead of a cable.

```shell
obniz os config-via-wifi --config ./wifi-config.json
```

1. Start the command. It goes on until Ctrl+C.
2. Connect the new devices to power, as many as you like.
3. Disconnect those whose LED shows that they are online.

A device in setting mode, which it enters if you hold its button after the start, is reset first and gets the settings after that.

![](./docs/images/viawifi.png)

`--duplicate false` sends nothing to a device that already got the settings. But the settings may have been sent and the device still not be online, so better leave it out.

## In scripts

Results go to stdout. Everything else, such as progress and error messages, goes to stderr. With `--json`, the result is JSON:

```shell
obniz device list --offline --json | jq -r '.[].id'
```

obniz-cli asks questions only in a terminal. Elsewhere it stops and says which option is missing. `os erase`, `device ota` and `app uninstall` ask before they start. `--yes` answers that.

| Exit code | Meaning                         |
| --------- | ------------------------------- |
| 0         | success                         |
| 1         | something went wrong            |
| 2         | wrong option or missing value   |
| 3         | not signed in, or no permission |
| 4         | not found                       |
| 5         | the device is offline           |
| 6         | time is up                      |
| 7         | the device is in use            |
| 130       | canceled with Ctrl+C            |

### With coding agents

With `obniz run`, a coding agent can write code, try it on the real device, look at the result and correct it. A Skill tells Claude Code how to work with a device:

```shell
claude plugin marketplace add obniz/obniz-cli
claude plugin install obniz-cli@obniz
```

For other agents, copy [its folder](./skills/obniz) to the place where they look for Skills.

Reading and changing are different commands, so you can let an agent use the ones that read, and decide each time about those that move something real. In Claude Code, these permission rules do that:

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

`api query` only reads too, but it can also show secrets, such as device keys.

## Names in earlier versions

These still work, and so does the command `obniz-cli`.

| Earlier                                      | Now                         |
| -------------------------------------------- | --------------------------- |
| `signin`, `signout`                          | `auth login`, `auth logout` |
| `user:info`                                  | `auth status`               |
| `os:log`                                     | `os monitor`                |
| `operation:info --operation <name>`          | `operation show <name>`     |
| `os:flash`, `operation:list`, and all others | `os flash`, …               |

`os:erase` does not ask, as before.

## Development

See [docs/developer.md](./docs/developer.md) (in Japanese).
