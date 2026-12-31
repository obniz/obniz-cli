import fs from "node:fs";
import path from "node:path";
import { stripVTControlCharacters } from "node:util";
import { describe, expect, test } from "vitest";
import {
  fakeCloud,
  onlineDevice,
  runCli,
  startCli,
  temporaryDir,
} from "./support/cli.js";
import { device, live, TOKEN } from "./support/fake_cloud.mjs";

// Commands with more than one device.

const [A, B, C] = ["1234-5678", "1234-5679", "8765-4321"];
const env = { OBNIZ_TOKEN: TOKEN };

type Options = Parameters<typeof runCli>[1];

const run = (command: string, options: Options = {}) =>
  runCli(command.split(" "), { env, ...options });

const sorted = (text: string) => text.trimEnd().split("\n").sort();

describe.concurrent("several devices", () => {
  test("every line says which device it is about", async () => {
    const online = await onlineDevice({
      hardware: "iekilo1",
      firmware: "8.0.0",
      files: { PLUA: "x = 1" },
    });
    const ids = `${A},${B}`;
    const pin = await run(`io read ${ids} 3`, { online });
    expect(sorted(pin.stdout)).toEqual([`${A}  on`, `${B}  on`]);
    expect([pin.stderr, pin.code]).toEqual(["", 0]);

    const write = await run(`io write ${ids} 3 on`, { online });
    expect(sorted(write.stdout)).toEqual([
      `io3 of ${A} is on.`,
      `io3 of ${B} is on.`,
    ]);

    const list = await run(`storage list ${ids}`, { online });
    expect(sorted(list.stdout)).toEqual([
      `${A}  NAME  BYTES`,
      `${A}  PLUA  5`,
      `${B}  NAME  BYTES`,
      `${B}  PLUA  5`,
    ]);
    expect(sorted(list.stderr)).toEqual([
      `${A}  573440 of 577536 bytes are free.`,
      `${B}  573440 of 577536 bytes are free.`,
    ]);
  });

  test("goes on when something fails with one of them", async () => {
    const online = await onlineDevice({ refuse: { [B]: 404 } });
    const { code, stdout, stderr } = await run(`io read ${A},${B},${C} 3`, {
      online,
    });
    expect(sorted(stdout)).toEqual([`${A}  on`, `${C}  on`]);
    expect(stderr).toContain(`error: ${B} is offline.`);
    expect(stderr).toContain(`error: 1 of 3 devices failed: ${B}\n`);
    expect(code).toBe(5);
  });

  test("ends with 1 if there are different reasons", async () => {
    const online = await onlineDevice({ refuse: { [B]: 404, [C]: 401 } });
    const { code, stderr } = await run(`io read ${A},${B},${C} 3`, { online });
    expect(stderr).toMatch(/error: 2 of 3 devices failed: \S+,\S+\n$/);
    expect(code).toBe(1);

    const online2 = await onlineDevice({ refuse: { [B]: 401, [C]: 401 } });
    const same = await run(`io read ${B},${C} 3`, { online: online2 });
    expect(same.code).toBe(3);
  });

  test("--json has them in the given order", async () => {
    const online = await onlineDevice({ refuse: { [A]: 404 } });
    const { code, stdout } = await run(`io read ${C},${A},${B} 3 --json`, {
      online,
    });
    expect(JSON.parse(stdout)).toEqual([
      { id: C, result: { id: C, pin: 3, value: true } },
      { id: A, error: expect.stringContaining("is offline"), exitCode: 5 },
      { id: B, result: { id: B, pin: 3, value: true } },
    ]);
    expect(code).toBe(5);

    const single = await run(`io read ${A}, 3 --json`, {
      online: await onlineDevice(),
    });
    expect(JSON.parse(single.stdout)).toHaveLength(1);
  });

  test("- reads them from stdin", async () => {
    const online = await onlineDevice();
    const input = `${A}\n12345679\r\n\n  ${C} ${A},${B}\n`;
    const { code, stdout } = await run("io read - 3", { online, input });
    expect(sorted(stdout)).toEqual([`${A}  on`, `${B}  on`, `${C}  on`]);
    expect(code).toBe(0);
    // Each of them once.
    expect(online.connections).toHaveLength(3);
  });

  test.each([
    ["- 3", "\n", "There is no obnizID on stdin."],
    [", 3", undefined, "There is no obnizID."],
    ["- 3", `${A} all`, "all must look like 1234-5678"],
    [`${A},1234 3`, undefined, "1234 must look like 1234-5678"],
    [`${A},${B} x`, undefined, "<pin>: must be the number of a pin"],
  ])("io read %s with %j on stdin", async (args, input, message) => {
    const online = await onlineDevice();
    const { code, stderr } = await run(`io read ${args}`, { online, input });
    expect(stderr).toBe(`error: ${message}\n`);
    expect(code).toBe(2);
    expect(online.connections).toEqual([]);
  });

  test("asks once for all of them", async () => {
    const online = await onlineDevice({
      hardware: "iekilo1",
      firmware: "8.0.0",
      files: { PLUA: "x = 1" },
    });
    const command = ["storage", "format", `${A},${B}`];
    const refused = await runCli(command, { online, env });
    expect(refused.stderr).toContain(
      `This erases all files of 2 devices (${A}, ${B}), the saved Lua too.`,
    );
    expect(refused.code).toBe(2);
    expect(online.connections).toEqual([]);
    // There is no terminal for the tests.
    if (process.platform === "win32") return;

    const { press, waitFor, finished } = startCli(command, {
      online,
      env,
      terminal: true,
    });
    await waitFor(/Continue\?/);
    press("\u001b[B\r");
    const { code, stdout } = await finished;
    expect(code).toBe(0);
    const shown = stripVTControlCharacters(stdout);
    expect(shown.match(/Continue\? .*Yes/g)).toHaveLength(1);
    expect(stdout).toContain(`The storage of ${B} is empty.`);
    expect(online.connections).toHaveLength(2);
  });

  test("only a few at the same time", async () => {
    const online = await onlineDevice();
    const ids = Array.from({ length: 12 }, (_, i) => `1234-${1000 + i}`);
    const { code, stdout } = await run(`io read ${ids.join(",")} 3`, {
      online,
    });
    expect(code).toBe(0);
    expect(sorted(stdout)).toEqual(ids.map((id) => `${id}  on`));
    expect(online.counts.atOnce).toBeLessThanOrEqual(5);
    expect(online.counts.atOnce).toBeGreaterThan(1);
  });

  test("Lua for all of them", async () => {
    const online = await onlineDevice({ firmware: "8.0.0" });
    const home = temporaryDir();
    fs.writeFileSync(path.join(home, "main.lua"), "x = 1");
    const command = `lua write ${A},${B} main.lua`;
    const { stdout, code } = await run(command, { online, home });
    expect(sorted(stdout)).toEqual([
      `main.lua is saved on ${A} and runs.`,
      `main.lua is saved on ${B} and runs.`,
    ]);
    expect(code).toBe(0);
    // A mistake in the command line is reported once, before anything else.
    const missing = await run(`lua write ${A},${B} other.lua`, { online });
    expect(missing.stderr).toBe("error: <file>: other.lua does not exist\n");
    expect(missing.code).toBe(2);
  });

  test("all devices that are online get the new obnizOS", async () => {
    const cloud = await fakeCloud({}, [
      device(A, { deviceLiveInfo: live(true) }),
      device(B, { deviceLiveInfo: live(false) }),
      device(C, { deviceLiveInfo: live(true) }),
    ]);
    const list = await run("device list --online --ids", { cloud });
    expect(list.stdout).toBe(`${A}\n${C}\n`);
    const json = await run("device list --online --ids --json", { cloud });
    expect(JSON.parse(json.stdout)).toEqual([A, C]);

    const input = list.stdout;
    const { code, stdout } = await run("device ota - --yes", { cloud, input });
    expect(sorted(stdout)).toEqual([
      expect.stringContaining(`${A} is updating from obnizOS 7.0.0 to 7.1.0.`),
      expect.stringContaining(`${C} is updating from obnizOS 7.0.0 to 7.1.0.`),
    ]);
    expect(code).toBe(0);

    const none = await run("device list --offline --ids --status inactive", {
      cloud,
    });
    expect([none.stdout, none.stderr]).toEqual(["", "No devices.\n"]);
  });

  test.each(["run", "lua run", "lua repl", "device watch", "storage pull"])(
    "%s takes one",
    async (command) => {
      const file = path.join(import.meta.dirname, "several_devices.test.ts");
      const rest = /run|pull/.test(command) ? [file] : [];
      const args = [...command.split(" "), `${A},${B}`, ...rest];
      const { code, stderr } = await runCli(args, { env });
      expect(stderr).toContain("<obnizID>: must look like 1234-5678");
      expect(code).toBe(2);
    },
  );
});
