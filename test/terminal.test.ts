import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  fakeCloud,
  onlineDevice,
  PORT,
  readStorage,
  startCli,
  storageFile,
  temporaryDir,
} from "./support/cli.js";
import { TOKEN } from "./support/fake_cloud.mjs";

const CTRL_C = "\u0003";
const CTRL_D = "\u0004";
const DOWN = "\u001b[B";
const ENTER = "\r";

const terminal = true;
const env = { OBNIZ_TOKEN: TOKEN };

// Python opens the terminal, and it can do so only on macOS and Linux.
describe
  .skipIf(process.platform === "win32")
  .concurrent("in a terminal", () => {
    test("the serial port is chosen from a list", async () => {
      const cli = startCli(["os:erase"], {
        terminal,
        device: { flashed: true },
      });
      await cli.waitFor(/Serial Ports available.*fake/s);
      cli.press(ENTER);
      const { code, device } = await cli.finished;
      expect(code).toBe(0);
      expect(device.at(-1)?.type).toBe("erase-all");
    });

    test.each([
      ["Yes", `${DOWN}${ENTER}`, 0, 1],
      ["No, which is the default", ENTER, 130, 0],
    ])("os erase asks first, answer: %s", async (_, keys, expected, erased) => {
      const cli = startCli(["os", "erase", "-p", PORT], {
        terminal,
        device: { flashed: true },
      });
      await cli.waitFor(/Erase everything.*No.*Yes/s);
      cli.press(keys);
      const { code, device } = await cli.finished;
      expect(code).toBe(expected);
      const erase = device.filter(({ type }) => type === "erase-all");
      expect(erase).toHaveLength(erased);
    });

    test("Ctrl+C at a question ends with 130", async () => {
      const cli = startCli(["os:erase"], {
        terminal,
        device: { flashed: true },
      });
      await cli.waitFor(/Serial Ports available.*fake/s);
      cli.press(CTRL_C);
      const { code, device } = await cli.finished;
      expect([code, device]).toEqual([130, []]);
    });

    test.each([
      ["os:log", { prints: "started" }, /started/],
      ["os:erase", { silent: true }, /Erasing/],
      ["os:config -d 12345678&k", { flashed: true }, /Setting Devicekey/],
    ])("Ctrl+C stops %s at once", async (command, device, shown) => {
      const args = [...command.split(" "), "-p", PORT];
      const cli = startCli(args, { terminal, device });
      await cli.waitFor(shown);
      await new Promise((resolve) => setTimeout(resolve, 200));
      cli.press(CTRL_C);
      const pressed = Date.now();
      expect((await cli.finished).code).toBe(130);
      expect(Date.now() - pressed).toBeLessThan(1500);
    });

    describe("os:flash-create after a run that failed", () => {
      async function start() {
        const cloud = await fakeCloud();
        const home = temporaryDir();
        const failed = {
          id: "9999-9999",
          devicekey: "99999999&k",
          description: "",
        };
        fs.mkdirSync(path.dirname(storageFile(home)), { recursive: true });
        fs.writeFileSync(
          storageFile(home),
          JSON.stringify({ "recovery-device": JSON.stringify(failed) }),
        );
        const args = ["os:flash-create", "-p", PORT];
        const cli = startCli(args, { terminal, cloud, home, env, device: {} });
        await cli.waitFor(/recovery device 9999-9999.*Discard/s);
        return { cloud, home, cli };
      }

      test("uses that device by default", async () => {
        const { cloud, home, cli } = await start();
        cli.press(ENTER);
        const { code, device } = await cli.finished;
        expect(code).toBe(0);
        expect(cloud.fields()).not.toContain("createDevice");
        expect(device).toContainEqual(
          expect.objectContaining({ devicekey: "99999999&k" }),
        );
        expect(readStorage(home)).toEqual({});
      });

      test("creates another one if the user says so", async () => {
        const { cloud, cli } = await start();
        cli.press(DOWN);
        await cli.waitFor(/❯ No\. Discard/);
        cli.press(ENTER);
        const { code, device } = await cli.finished;
        expect(code).toBe(0);
        expect(cloud.fields()).toContain("createDevice");
        expect(device).toContainEqual(
          expect.objectContaining({ devicekey: "12345678&createdkey" }),
        );
      });
    });

    test("the QR code is read from the keyboard", async () => {
      const cloud = await fakeCloud();
      const args = ["os:flash-create", "-p", PORT, "--bindtoken"];
      const cli = startCli(args, { terminal, cloud, env, device: {} });
      await cli.waitFor(/Scan QR Code/);
      cli.press(`https://example.com/sn/code1/token1${ENTER}`);
      expect((await cli.finished).code).toBe(0);
      const creation = cloud.requests.find((r) => r.field === "createDevice");
      expect(creation?.variables.createDeviceDevice.serialdata).toBe(
        "code1/token1",
      );
    });

    describe("lua repl", () => {
      const start = async (
        answers: NonNullable<
          Parameters<typeof onlineDevice>[0]
        >["answers"] = {},
      ) => {
        const online = await onlineDevice({
          hardware: "encored",
          firmware: "8.0.0-beta.9",
          answers,
        });
        const args = ["lua", "repl", "1234-5678"];
        const cli = startCli(args, { terminal, env, online });
        await cli.waitFor(/Connected to 1234-5678 \(encored.*> /s);
        return { cli, online };
      };

      test("runs one input after the other, until Ctrl+D", async () => {
        const { cli, online } = await start();
        // All at once, as if it had been pasted.
        cli.press("count = 2\r\rcount * 21\r");
        await cli.waitFor(/42\r\n/);
        cli.press("for i = 7, 8 do\r");
        await cli.waitFor(/>> /);
        cli.press("print(i, count) end\r");
        await cli.waitFor(/7\t2\r\n8\t2\r\n/);
        cli.press("x = = 1\r");
        await cli.waitFor(/error: stdin:1: unexpected symbol near '='/);
        cli.press("count .. 'nd'\r");
        await cli.waitFor(/2nd\r\n/);
        cli.press(CTRL_D);
        const { code } = await cli.finished;
        expect(code).toBe(0);
        expect(online.connections).toHaveLength(1);
      });

      test("what the device sends appears above the input", async () => {
        const { cli, online } = await start();
        cli.press("'typ");
        await cli.waitFor(/'typ/);
        const [{ client }] = online.connections;
        const message = { plugin: { receive: [...Buffer.from("hello")] } };
        client.send(JSON.stringify([message]));
        const error = { plugin: { error: { message: "loop failed" } } };
        client.send(JSON.stringify([error, error, error]));
        await cli.waitFor(/hello\r\n.*> 'typ.*error: loop failed.*> 'typ/s);
        cli.press("ed'\r");
        await cli.waitFor(/typed\r\n/);
        cli.press(CTRL_D);
        const { code, stdout } = await cli.finished;
        expect(stdout.match(/loop failed/g)).toHaveLength(1);
        expect(code).toBe(0);
      });

      test("Ctrl+C ends it, also while the device is at work", async () => {
        const { cli } = await start({ "Plugin CallRequest": () => undefined });
        cli.press("os.wait(10000)\r");
        await cli.waitFor(/10000\)\r+\n/);
        const pressed = Date.now();
        cli.press(CTRL_C);
        const { code } = await cli.finished;
        expect(code).toBe(130);
        expect(Date.now() - pressed).toBeLessThan(3500);
      });

      test("ends when the connection is lost", async () => {
        const { cli } = await start({
          "Plugin CallRequest": (_, { client }) => client.close(1000),
        });
        cli.press("os.reboot()\r");
        const { code, stdout } = await cli.finished;
        expect(stdout).toContain("The connection to 1234-5678 was lost.");
        expect(code).toBe(5);
      });
    });
  });
