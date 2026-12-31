# obniz CLI

[日本語はこちら](./README-ja.md)

Work with real devices from your terminal, your scripts and your AI agent.

Devices with obnizOS, such as an ESP32, an obniz Board or a gateway, are connected to the internet with [obniz](https://obniz.com/). The command `obniz` reaches them, wherever they are:

```shell
obniz device list --online               # which devices are online?
obniz ad read 1234-5678 0                # what is the voltage on pin 0?
obniz run 1234-5678 measure.mjs          # run your JavaScript with a device
obniz lua run 1234-5678 main.lua         # try your Lua on the device itself
obniz lua write 1234-5678 main.lua       # let a device work by itself
obniz storage push 1234-5678 files       # copy files to a device
obniz device ota 1234-5678,8765-4321     # update obnizOS on two devices
```

- [Control devices](#control-devices): switch pins, read sensors, find Bluetooth devices, run your code, put Lua and files on a device
- [Manage devices](#manage-devices): list them, wait until one is online, change settings, update obnizOS, install apps, on one device or many
- [Write obnizOS](#write-obnizos): prepare one device or thousands of them, with a cable
- [Use it with AI agents](#use-it-with-ai-agents): let an agent try its code on the real device
- [Use it in scripts](#use-it-in-scripts): JSON and exit codes
- [All commands](#all-commands)

Step by step instructions are in the [documentation](https://docs.obniz.com/developer/cli/).

## Get started

You need [Node.js](https://nodejs.org/) 22.13 or later, on macOS, Windows or Linux.

```shell
npm install -g obniz-cli
```

Then sign in to obniz Cloud. This opens the browser.

```shell
obniz auth login
```

Now you see your devices:

```shell
obniz device list
```

```
ID         STATE    HARDWARE  OBNIZOS  DESCRIPTION
1234-5678  online   esp32w    7.1.0    living room
2345-6789  offline  m5stickc  7.0.0    garage
```

`obniz --help` lists all commands, and `obniz <command> --help` the options of a command. The Tab key can complete them. For zsh, add this line to the end of `~/.zshrc`. `obniz completion --help` shows the one for bash and PowerShell.

```shell
eval "$(obniz completion zsh)"
```

The package is `obniz-cli`, and the command is `obniz`. To run it without installing it, use `npx obniz-cli`: `npx obniz` is something else, the JavaScript library [obniz.js](https://github.com/obniz/obniz). The package also installs where there is no USB, such as in a container.

## Use it with AI agents

An agent that can run commands, such as OpenAI Codex or Claude Code, can also work with your devices. It writes code, tries it on the real device, reads the result and corrects it. For example, tell it:

> There is an SHT31 on my obniz device 1234-5678, with SDA on io0 and SCL on io1. What is the temperature?

> Write Lua for 1234-5678 that turns io2 on while io1 is on. It has to work without a network too.

> Which of my devices are offline, and since when?

Codex and Claude Code share a [skill](./skills/obniz/SKILL.md) that explains the commands and what to watch out for when controlling real hardware. First, [install the CLI and sign in](#get-started) where the agent runs commands.

**OpenAI Codex**

Add the plugin with Codex CLI.

```shell
codex plugin marketplace add obniz/obniz-cli
codex plugin add obniz-cli@obniz
```

In a new session, open `/skills` and select `obniz-cli:obniz`. Try a first request that leaves the devices as they are.

> $obniz-cli:obniz List my online devices with their IDs, hardware and obnizOS versions.

To use the skill in just one project, skip the plugin and copy [`skills/obniz`](./skills/obniz) to `.agents/skills/obniz` in that project. Invoke it with `$obniz`.

**Claude Code**

```shell
claude plugin marketplace add obniz/obniz-cli
claude plugin install obniz-cli@obniz
```

Reading and changing are different commands, so you can let an agent use the ones that read, and decide each time about those that move something real. In Claude Code, these permission rules do that:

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

`api query` only reads too, but it can also show secrets, such as device keys.

**Other agents**

For other agents, copy [the skill folder](./skills/obniz) to the place where they look for skills. An agent without it can still use `obniz --help`.

An AI that cannot run commands, such as one in a chat app, can use the [obniz MCP Server](https://docs.obniz.com/developer/mcp-server/) instead.

## Control devices

### Run your JavaScript

`run` runs a file that controls a device with [obniz.js](https://docs.obniz.com/reference/common/), which is included. The code runs on your machine.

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

The file exports a function, which gets the connected device. What the function returns is printed. When it has finished, the device is reset, which turns all outputs off. `obniz.resetOnDisconnect(false)` in the code leaves them as they are.

It stops after 60 seconds, or after the time that you give with `--timeout`. Code that never waits for anything cannot be stopped like that, only with Ctrl+C.

### Do one thing

For single steps, there are commands that need no file:

```shell
obniz io write 1234-5678 0 on
obniz pwm write 1234-5678 1 50 --freq 1000
obniz i2c read 1234-5678 0x68 2 --sda 4 --scl 5
obniz display print 1234-5678 "Hello"
obniz ble scan 1234-5678
```

They leave the device as it is then. A pin that you turn on stays on after the command.

### Put Lua on the device

With `run`, your machine does the work, and every step goes through the network. [Lua](https://docs.obniz.com/reference/common/plugin/) runs on the device itself, also when it is offline.

`lua repl` is for trying things out. What you type runs on the device at once:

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

`lua run` runs a file on the device without saving it, and shows what it prints, until you press Ctrl+C:

```lua
-- main.lua: io2 is on while io1 is on
local function follow()
  io.output(2, io.input(1))
end
on_online_loop = follow
on_offline_loop = follow
```

```shell
obniz lua run 1234-5678 main.lua
```

An error in the Lua also ends it, and you see the line of your file:

```
error: main.lua:4: ')' expected (to close '(' at line 3) near 'end'
```

In the end the device is reset, which turns all outputs off, and the Lua that is saved there starts again. The device sends what your Lua prints only when your Lua lets it. So use `on_online_loop()`, as here, instead of a loop of your own.

`lua write` saves the file on the device and starts it. From then on, it runs whenever the device is on.

```shell
obniz lua write 1234-5678 main.lua
```

`lua repl` and `lua run` need obnizOS 7.1 or later. `lua write` needs obnizOS 7 or later, and a device that [can save files](https://docs.obniz.com/reference/common/plugin/storage).

### Copy files

Lua can also read and write files on the device. These commands list and copy them:

```shell
obniz storage list 1234-5678
obniz storage pull 1234-5678 backup
obniz storage push 1234-5678 files
```

`pull` copies all files of the device into a folder. `push` makes the files of the device the same as in the folder: it writes those that are new or different, and deletes the others. Only the saved Lua (`PLUA`) and its values (`KVS`) stay when they are not in the folder.

The device has no folders, and names such as `DATA_01.CSV`: 8 characters, a dot and 3 characters at most, always in capital letters.

`storage format` erases all of them, the saved Lua too:

```shell
obniz storage format 1234-5678
```

This needs obnizOS 8.0, which is in beta, and a device that [can save files](https://docs.obniz.com/reference/common/plugin/storage).

### When a device cannot be controlled

If the device has an access token, you need the permission `device_control`, which `obniz auth status` shows. The sign-in does not have it yet, so use an [API key](#api-key) that does.

By default, only one program at a time can be connected to a device. While an app uses it, these commands end with exit code 7. "API Max Concurrent" in the settings of the device on obniz Cloud allows more.

## Manage devices

`device list` shows all of them, the newest first. `--online`, `--offline`, `--status`, `--hardware` and `--serial-code` choose some of them.

```shell
obniz device list --offline --hardware esp32w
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

`device reboot` restarts a device that is online, and waits until it is back.

```shell
obniz device reboot 1234-5678
```

### Several devices at once

Most commands for a device also take several, with commas between them:

```shell
obniz device reboot 1234-5678,8765-4321
```

`-` reads them from stdin. This updates obnizOS on all devices that are online:

```shell
obniz device list --online --ids | obniz device ota - --yes
```

Each line of the output says which device it is about. When something fails with one device, the others go on, and the last line lists those that have failed. Only `run`, `lua run`, `lua repl`, `device watch` and `storage pull` take a single device.

### Apps

`app` installs an app on a device, changes its settings and uninstalls it.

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

## Write obnizOS

Connect a board to your machine. This writes obnizOS and the settings of a device that is on obniz Cloud:

```shell
obniz os flash -p AUTO --hardware esp32w --id 1234-5678 --config wifi.json
```

`-p AUTO` takes the port that looks most like a device, and `obniz os ports` lists all of them. `obniz os list` shows for which hardware there is obnizOS. If the one that you choose is made for another chip, nothing is written. The [example](./example_config.json) shows what is in `wifi.json`.

There is more for production: `os flash-create` creates the device on obniz Cloud and takes the settings from an operation, and `os config-via-wifi` sends the network settings to many devices at once. [Write obnizOS](./docs/os.md) explains all of it.

## Use it in scripts

Results go to stdout. Everything else, such as progress and error messages, goes to stderr. With `--json`, the result is JSON:

```shell
obniz device list --offline --json | jq -r '.[] | .id + " " + .description'
```

With several devices, it is a list with an `id` and a `result` for each of them, or an `error` and an `exitCode`.

obniz CLI asks questions only in a terminal. Elsewhere it stops and says which option is missing. The commands that delete or restart something ask before they start. `--yes` answers that.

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

### API key

With an API key you need no sign-in. Create one in the developer console of obniz Cloud, and give it with the environment variable `OBNIZ_TOKEN` or with `--token`.

```shell
export OBNIZ_TOKEN="your API key"
obniz device list
```

If there are several, `--token` goes before `OBNIZ_TOKEN`, and `OBNIZ_TOKEN` before the sign-in.

### Sign-in

`obniz auth login` opens a page of obniz Cloud. When you have approved it, obniz CLI shows your mail address. `obniz auth status` shows it again later.

If the page does not open by itself, open the address on the screen. `--no-browser` only shows the address. The browser has to run on the same machine.

The sign-in is kept in `~/.config/obniz/storage.json`, on Windows in `%APPDATA%\obniz\storage.json`. `obniz auth logout` removes it.

## All commands

| Command              |                                                             |
| -------------------- | ----------------------------------------------------------- |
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
| `lua run`            | Run a Lua file on a device without saving it                |
| `lua write`          | Save a Lua file on a device and start it                    |
| `lua repl`           | Run Lua on a device, line by line                           |
| `storage list`       | List the files of a device                                  |
| `storage pull`       | Copy all files of a device into a folder                    |
| `storage push`       | Make the files of a device the same as in a folder          |
| `storage format`     | Erase all files of a device                                 |
| **Devices**          |                                                             |
| `device list`        | List your devices                                           |
| `device get`         | Show a device: connection, settings, metadata               |
| `device watch`       | Show when a device goes online or offline                   |
| `device register`    | Make a device yours with the QR code on it                  |
| `device update`      | Change the settings of a device                             |
| `device ota`         | Update obnizOS of an online device through the network      |
| `device reboot`      | Restart an online device, and wait until it is back         |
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
| **Account**          |                                                             |
| `auth login`         | Sign in to obniz Cloud with the browser                     |
| `auth logout`        | Sign out                                                    |
| `auth status`        | Show who is signed in, and with which permissions           |
| **Shell**            |                                                             |
| `completion`         | Print a script that lets the Tab key complete commands      |

The names of earlier versions, such as `os:flash`, [still work](#names-in-earlier-versions).

## Names in earlier versions

These still work, and so does the command `obniz-cli`. The [release notes of 1.0.0](https://github.com/obniz/obniz-cli/releases/tag/v1.0.0) say what else to check when you update from 0.14 or earlier.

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
