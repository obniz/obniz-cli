---
name: obniz
description: Use the obniz CLI to check devices in obniz Cloud, read sensors, control pins and Bluetooth LE, run JavaScript with obniz.js or Lua on a device, manage files and apps, or flash and update obnizOS. Use for devices identified by obnizID (e.g. 1234-5678) or hardware running obnizOS, including ESP32 boards.
---

# obniz

An obniz device is a microcontroller board that is connected to obniz Cloud. With the command `obniz` you control it from this computer, wherever the device is.

`obniz --help` lists all commands, and `obniz <command> --help` the options of one. Use `--json` when available. Parse stdout separately from diagnostics on stderr and check the exit code.

## Before you start

- Check `obniz --version`. When testing a build in the obniz-cli repository, use `node dist/cli.js` in place of `obniz`. If you need to install the CLI, ask before running `npm install -g obniz-cli`. Do not use `npx obniz`, which is a different package.
- For cloud access, `obniz auth status --json` shows who is signed in and their permissions. If nobody is, ask the user to run `obniz auth login`, or to set the environment variable `OBNIZ_TOKEN` to an API key. Never ask for the key itself, and never print it.
- To control a device that has an access token, the permission `device_control` must be `full`. If the sign-in does not have it, the user needs an API key that does.

## Real things move

What you do here happens in the real world, and maybe out of sight of the user.

- Before you change a pin for the first time, know what is wired to it. If the user has not said it, ask. Never try pins out to see what happens.
- For an inventory or connection question, use `obniz device list` or `obniz device get`. Only control devices the user has identified. If the user asks for code alone, leave it unexecuted.
- The pins of an obniz Board (hardware `obnizb1`, `obnizb2`) put out 5 V. For a part that takes 3.3 V, call `obniz.io0.drive("3v")` before the output, and give `pull: "3v"` for I2C. The pins of an ESP32 have 3.3 V and take no more than that.
- For motors, heaters and locks, establish a safe stopping state before starting. Use a short, bounded `obniz run` and explicitly stop the part in the code. A disconnect reset can be delayed while another client is connected.

## Run code on a device

Use `obniz run` for a sequence of steps. Review what the file does on the host and the device before running it. If it fails, check which steps took effect before retrying.

```js
// blink.mjs: an LED between io0 (+) and io1 (-)
export default async (obniz) => {
  const led = obniz.wired("LED", { anode: 0, cathode: 1 });
  for (let i = 0; i < 3; i++) {
    led.on();
    await obniz.wait(500);
    led.off();
    await obniz.wait(500);
  }
  return "done";
};
```

```shell
obniz run 1234-5678 blink.mjs
```

- The file exports one function. It gets the connected device as `obniz`, an object of [obniz.js](https://docs.obniz.com/reference/common/). Do not write `new Obniz()` or `connectWait()`.
- The code runs on this computer, and every command goes to the device through the network. It can import npm packages that are installed next to the file.
- What the function returns is printed, and `console.log()` works. With `--json`, stdout has only the returned value, as JSON.
- By default, `run` requests a reset when the last client disconnects. This affects all outputs, including those that were on before. `obniz.resetOnDisconnect(false)` in the code prevents the reset.
- It stops after 60 seconds, or what you give with `--timeout <seconds>`. Write loops that end by themselves.
- An error in the code is shown with its line. The exit code is 1.

### obniz.js in short

| What           | How                                                                                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Turn a pin on  | `obniz.io0.output(true)`                                                                                                                              |
| Read a pin     | `await obniz.io0.inputWait()` gives `true` or `false`. For a switch to GND, `obniz.io0.pull("3v")` before it                                          |
| Voltage        | `await obniz.ad0.getWait()`                                                                                                                           |
| PWM            | `const pwm = obniz.getFreePwm(); pwm.start({ io: 0 }); pwm.freq(1000); pwm.duty(50);`                                                                 |
| I2C            | `const i2c = obniz.getFreeI2C(); i2c.start({ mode: "master", sda: 0, scl: 1, clock: 100000 }); i2c.write(0x68, [0x75]); await i2c.readWait(0x68, 1);` |
| SPI            | `const spi = obniz.getFreeSpi(); spi.start({ mode: "master", clk: 0, mosi: 1, miso: 2, frequency: 1000000 }); await spi.writeWait([0x12, 0x98]);`     |
| UART           | `const uart = obniz.getFreeUart(); uart.start({ tx: 0, rx: 1, baud: 9600 }); uart.onreceive = (data, text) => console.log(text); uart.send("Hi");`    |
| Display        | `obniz.display.clear(); obniz.display.print("Hi");` in ASCII                                                                                          |
| Bluetooth LE   | `await obniz.ble.initWait(); const found = await obniz.ble.scan.startAllWait({}, { duration: 10 });`                                                  |
| Wait           | `await obniz.wait(1000)`, for 60 seconds at most                                                                                                      |
| Part by name   | `const servo = obniz.wired("ServoMotor", { signal: 0, vcc: 1, gnd: 2 }); servo.angle(90);`                                                            |
| Kind of device | `obniz.hw`                                                                                                                                            |

obniz.js knows about 200 parts by name: sensors, motors, displays. Look them up instead of guessing names, pins and methods. This finds the folder of a part:

```shell
find "$(npm root -g)/obniz-cli/node_modules/obniz/dist/src/parts" -iname "*sht3*"
```

`index.d.ts` in it lists the pins and methods, and `index.js` shows the defaults, such as the I2C address or a pull-up to 5 V. `dist/src/obniz/libs/io_peripherals` describes the pins and buses in the same way.

## Lua, which runs on the device

`obniz run` needs this computer and the network all the time. Save Lua on the device for what has to go on without them: when it is offline, within milliseconds, or as soon as it has power.

Try the code out first. `lua repl` runs what it gets on stdin and prints the result:

```shell
echo 'ad.get(1)' | obniz lua repl 1234-5678
```

- Variables and functions stay until the device restarts, so you can define something in one call and use it in the next.
- It shows what the code returns and prints. An error has the line, and the exit code is 1.
- `--timeout <seconds>` is for code that takes longer than 30 seconds.

Then write a file, and run it without saving it:

```lua
-- main.lua: turns io2 on while io1 is on
local function follow()
  io.output(2, io.input(1))
end
on_online_loop = follow
on_offline_loop = follow
```

```shell
obniz lua run 1234-5678 main.lua --duration 10
```

- This pauses the saved Lua and shows what the test prints. Give a `--duration` so it ends without Ctrl+C. Normally the device resets and restarts the saved Lua at the end. If the connection drops, the test may still be running.
- The output arrives when the file, or the function that obnizOS calls, returns. A loop of your own that does not end makes the device unreachable for about 3 minutes, until it restarts by itself.

When it does what the user wants, save it:

```shell
obniz lua write 1234-5678 main.lua
```

- It starts at once and each time the device starts, and takes the place of the Lua that is saved there. That may be the work of somebody else: ask the user first. With obnizOS 8, `obniz storage pull` copies it, as `PLUA`.
- It goes on when nobody looks. For things that move, tell the user beforehand what it does.
- obnizOS calls `on_online_loop()`, or without a connection `on_offline_loop()`, again and again, every few milliseconds. Let them end quickly, and compare `os.getTick()`, in milliseconds, instead of waiting.
- `cloud.pluginSend("text")` sends something to the program that is connected. `lua run` shows it, too.
- Lua that disconnects the device or lets it sleep can make it unreachable. Let it connect again after some time, always.
- `lua repl` and `lua run` need obnizOS 7.1, and `lua write` obnizOS 7 and a device that can save files.

The functions are different from those of obniz.js. Look them up: [io](https://docs.obniz.com/reference/common/plugin/io.md), [ad](https://docs.obniz.com/reference/common/plugin/ad.md), and all others in [the list of pages](https://docs.obniz.com/llms.txt) under `reference/common/plugin/`.

## Files on the device

Lua can save files, such as measurements. With obnizOS 8, which is in beta, these commands list and copy them:

```shell
obniz storage list 1234-5678
obniz storage pull 1234-5678 folder
obniz storage push 1234-5678 folder
```

`pull` overwrites local files of the same name. Use a fresh folder. Before pushing, check which files will change or disappear. `push` deletes files missing from the folder except the saved Lua (`PLUA`) and its values (`KVS`). A changed `PLUA` starts immediately. The device uses a single directory with 8.3 names such as `DATA_01.CSV`. `storage format` erases all files, including `PLUA` and `KVS`.

## Single commands

For a quick look or a single change:

```shell
obniz io read 1234-5678 0
obniz io write 1234-5678 0 on
obniz ad read 1234-5678 0
obniz pwm write 1234-5678 0 50 --freq 1000
obniz i2c read 1234-5678 0x68 2 --sda 0 --scl 1
obniz uart read 1234-5678 --tx 0 --rx 1 --baud 9600 --duration 5
obniz display print 1234-5678 "Hello"
obniz ble scan 1234-5678 --duration 10
```

They do not reset the device:

- A pin that you turn on stays on after the command. Turn it off when you are done.
- `io read` makes the pin an input, so an output on it ends.
- A second PWM signal needs `--unit 1`. Otherwise it takes the place of the first.
- The I2C commands use no pull-ups of the device. Most sensor boards have their own.
- For a question and its answer on a UART, use `obniz run`.

## When it does not work

| Exit code | What it means and what to do                                                                                                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1         | An error in your code, or something that the device or obniz Cloud reports. Read stderr                                                          |
| 2         | A wrong option, pin or file. The message says what is possible                                                                                   |
| 3         | Not signed in, not a device of the user, or no permission. The user has to solve that                                                            |
| 4         | There is no such device in the account. Check the obnizID with the user                                                                          |
| 5         | The device is offline. Ask the user to look at its power and network. `obniz device watch 1234-5678 --until online --timeout 100` waits for it   |
| 6         | Time is up. What the command or your code waits for has not happened, or needs a longer `--timeout`                                              |
| 7         | Another program is connected to the device, such as an app. Tell the user. Do not stop the app or change the limit of connections without asking |

## Devices and obniz Cloud

```shell
obniz device list --online --json
obniz device list --offline --status active --json
obniz device get 1234-5678 --json
```

`device list` returns an array. For one ID, `device get` returns one object. Report the requested fields, such as `id`, `description`, `hardware` and `osVersion`. Use `deviceLiveInfo.isOnline` for connectivity and `onlineAt` or `offlineAt` inside it for the time. A missing timestamp is unknown. `--offline` alone also includes inactive devices. Keep app settings, network details and webhook URLs out of routine status reports.

Most commands for a device also take several, as in `obniz device reboot 1234-5678,8765-4321`, or `-` to read them from stdin. Name each device to the user before you change several at once. With `--json`, check the array for each `id` and its `result` or `error` and `exitCode` even on a nonzero exit. Other devices may have succeeded. Do not repeat a successful change.

`device reboot` restarts a device, which interrupts what it is doing. It helps when the Lua or a part on it is stuck.

`lua write`, `storage push`, `storage format`, `device register`, `device update`, `device ota`, app changes, `api mutate` and flashing, configuring or erasing hardware make lasting changes. Run them only when requested. Without a terminal, a confirmation prompt fails with exit code 2. Use `--yes` only with the user's approval for that operation and those targets.

For `device ota`, `started: true` means the update has begun. Follow progress with `obniz device watch 1234-5678 --timeout 120 --json` (one JSON object per change). Check the resulting `osVersion` before reporting success.

For USB operations, use `obniz os ports` to identify the target and specify `--port` in noninteractive shells. If more than one device could match, ask which one to use before flashing or erasing.

`obniz api query` sends any reading GraphQL request. Do not ask for fields such as `devicekey` or `access_token`: they are secrets.
