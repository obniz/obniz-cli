import { createHash } from "node:crypto";
import fs from "node:fs";
import type { ServerResponse } from "node:http";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  type DeviceEvent,
  fakeCloud,
  PORT,
  readStorage,
  runCli,
  startCli,
  temporaryDir,
} from "./support/cli.js";
import { ApiError, firmware, TOKEN } from "./support/fake_cloud.mjs";

// All of these run the built CLI and the real flashing library against a simulated ESP32.

const env = { OBNIZ_TOKEN: TOKEN };
const NEW = {};
const WITH_OS = { flashed: true };
const NETWORK = { net: "wirelesslan", wifi: [{ ssid: "office" }] };

const networkFile = (content: object = NETWORK) => {
  const file = path.join(temporaryDir(), "network.json");
  fs.writeFileSync(file, JSON.stringify(content));
  return file;
};

const types = (events: DeviceEvent[]) => events.map((event) => event.type);

const written = (name: string, offset: number, content = firmware(name)) => ({
  type: "write",
  name,
  offset,
  sha1: createHash("sha1").update(content).digest("hex"),
});

describe.concurrent("os:flash", () => {
  test("writes the files of obnizOS to their places", async () => {
    const cloud = await fakeCloud();
    const { code, stdout, stderr, device } = await runCli(
      ["os:flash", "-p", PORT],
      { cloud, device: NEW },
    );
    expect(code).toBe(0);
    expect(stderr).toContain("No configuration found. Finished.");
    expect(device.filter(({ type }) => type === "write")).toMatchObject([
      written("bootloader", 0x1000),
      written("app", 0x10000),
      written("partition", 0x8000),
      written("ota_data", 0xd000),
    ]);
    // Without a version, the newest one that is not a beta.
    expect(stdout).toBe(`${PORT} has obnizOS 7.1.0 for esp32w.\n`);
  });

  test("--json writes only JSON to stdout", async () => {
    const { code, stdout } = await runCli(
      ["os", "flash", "-p", PORT, "--json"],
      { cloud: await fakeCloud(), device: NEW },
    );
    expect(code).toBe(0);
    expect(JSON.parse(stdout)).toEqual({
      port: PORT,
      hardware: "esp32w",
      version: "7.1.0",
    });
  });

  test("puts the bootloader where the chip needs it", async () => {
    const { code, device } = await runCli(
      ["os:flash", "-p", PORT, "-h", "blewifi_gw2"],
      { cloud: await fakeCloud(), device: { chip: "esp32c3" } },
    );
    expect(code).toBe(0);
    expect(device).toContainEqual(
      expect.objectContaining(
        written("bootloader", 0, firmware("bootloader_c3")),
      ),
    );
  });

  test.each([
    [["os", "flash"], "esp32c3", "esp32w", "ESP32-C3"],
    [["os", "flash", "-h", "blewifi_gw2"], undefined, "blewifi_gw2", "ESP32"],
    [["os", "flash-create"], "esp32c3", "esp32w", "ESP32-C3"],
  ])(
    "%j refuses an obnizOS for another chip",
    async (command, chip, hardware, name) => {
      const cloud = await fakeCloud();
      const { code, stderr, device } = await runCli([...command, "-p", PORT], {
        cloud,
        env,
        device: { ...WITH_OS, chip },
      });
      expect(stderr).toContain(
        `error: obnizOS 7.1.0 for ${hardware} does not run on the connected chip, an ${name}. Nothing was written.`,
      );
      expect(code).toBe(2);
      expect(types(device)).not.toContain("write");
      // It goes on with what it has.
      expect(types(device).at(-1)).toBe("boot");
      expect(cloud.requests.map(({ field }) => field)).not.toContain(
        "createDevice",
      );
    },
  );

  test("writes empty OTA data if obniz Cloud has none, to the place that the version has for it", async () => {
    const { code, device } = await runCli(
      ["os:flash", "-p", PORT, "-v", "7.0.0"],
      { cloud: await fakeCloud(), device: WITH_OS },
    );
    expect(code).toBe(0);
    expect(device.filter(({ type }) => type === "write")).toMatchObject([
      written("bootloader", 0x1000),
      written("app", 0x10000),
      written("partition", 0x8000, firmware("partition_old")),
      written("ota_data", 0x2b0000, Buffer.alloc(0x2000, 0xff)),
    ]);
  });

  test("writes the device key and the network settings after it", async () => {
    const { code, device } = await runCli(
      ["os:flash", "-p=AUTO", "-d", "12345678&key", "-c", networkFile()],
      { cloud: await fakeCloud(), device: NEW },
    );
    expect(code).toBe(0);
    expect(types(device).slice(-8)).toEqual([
      "write",
      "verify",
      "open",
      "boot",
      "devicekey",
      "boot",
      "network",
      "boot",
    ]);
    expect(device).toContainEqual(
      expect.objectContaining({ devicekey: "12345678&key" }),
    );
    expect(device).toContainEqual(expect.objectContaining({ json: NETWORK }));
  });

  test("takes the device key of --id from obniz Cloud", async () => {
    const { code, device } = await runCli(
      ["os:flash", "-p", PORT, "--id", "1111-2222"],
      { cloud: await fakeCloud(), env, device: NEW },
    );
    expect(code).toBe(0);
    expect(device).toContainEqual(
      expect.objectContaining({ devicekey: "11112222&existingkey" }),
    );
  });

  test.each([
    ["7.1.0", ["app", "bootloader", "partition", "ota_data"]],
    ["7.0.0", ["app", "bootloader", "partition_old"]],
  ])("downloads version %s only once", async (version, files) => {
    const cloud = await fakeCloud();
    const home = temporaryDir();
    const args = ["os:flash", "-p", PORT, "-v", version];
    await runCli(args, { cloud, home, device: NEW });
    const { code } = await runCli(args, { cloud, home, device: NEW });
    expect(code).toBe(0);
    expect(cloud.fields().filter((f) => f.startsWith("/firmware"))).toEqual(
      files.map((name) => `/firmware/${name}`),
    );
  });

  test("writes nothing if a file cannot be downloaded", async () => {
    const cloud = await fakeCloud({
      "/firmware/partition": (_: unknown, response: ServerResponse) => {
        response.writeHead(404).end("<html>not found</html>");
      },
    });
    const { code, stderr, device } = await runCli(["os:flash", "-p", PORT], {
      cloud,
      device: NEW,
    });
    expect(stderr).toContain("Could not download obnizOS");
    expect(code).toBe(1);
    expect(device).toEqual([]);
  });

  test("ends with 1 if the device does not answer", async () => {
    const { code, stderr } = await runCli(["os:flash", "-p", PORT], {
      cloud: await fakeCloud(),
      device: { silent: true },
    });
    expect(stderr).toContain("Failed to connect with the device");
    expect(code).toBe(1);
  });

  test.each([
    ["os:flash", { unplugAt: 0x10000 }, "erase-region"],
    ["os:erase", { unplugAt: "all" }, "erase-all"],
  ])(
    "%s ends with 1 at once if the cable is pulled out",
    async (command, state, last) => {
      const { code, stderr, device } = await runCli([command, "-p", PORT], {
        cloud: await fakeCloud(),
        device: state,
      });
      const end = Date.now();
      expect(stderr).toContain("The connection to the device was lost.");
      expect(code).toBe(1);
      expect(device.at(-1)?.type).toBe(last);
      // For all of the flash, esptool-js would wait 2 minutes. A busy computer takes some seconds.
      expect(end - (device.at(-1)?.at ?? 0)).toBeLessThan(10_000);
    },
  );

  test("goes on when nobody reads the output any more", async () => {
    const cli = startCli(["os:flash", "-p", PORT], {
      cloud: await fakeCloud(),
      device: NEW,
    });
    await cli.waitFor(/Connected/);
    cli.child.stdout?.destroy();
    cli.child.stderr?.destroy();
    const { code, device } = await cli.finished;
    expect(code).toBe(0);
    expect(types(device).filter((type) => type === "write")).toHaveLength(4);
  });

  test("goes back to the first speed if the connection is too bad for more", async () => {
    const { code, device } = await runCli(["os:flash", "-p", PORT], {
      cloud: await fakeCloud(),
      device: { slow: true },
    });
    expect(code).toBe(0);
    expect(types(device).slice(0, 7)).toEqual([
      "open",
      "boot",
      "stub",
      "baud",
      "open",
      "boot",
      "stub",
    ]);
    expect(types(device).filter((type) => type === "write")).toHaveLength(4);
  });

  test("ends with 1 if the flash has something else than what was sent", async () => {
    const { code, stderr, device } = await runCli(["os:flash", "-p", PORT], {
      cloud: await fakeCloud(),
      device: { garbleAt: 0x10000 },
    });
    expect(stderr).toContain("MD5 of file does not match data in flash");
    expect(code).toBe(1);
    expect(device.at(-1)).toMatchObject({ type: "verify", offset: 0x10000 });
  });

  test("ends with 1 if the device refuses a write", async () => {
    const { code, device } = await runCli(["os:flash", "-p", PORT], {
      cloud: await fakeCloud(),
      device: { failAt: 0x10000 },
    });
    expect(code).toBe(1);
    expect(types(device).filter((type) => type === "write")).toHaveLength(1);
  });

  test.each([
    [["-h", "nothing"], "No obnizOS was found for the hardware nothing"],
    [["-v", "9.9.9"], "obnizOS 9.9.9 was not found"],
    [["-i", "0000-0000"], "device 0000-0000 was not found"],
  ])("ends with 4: %j", async (args, message) => {
    const cloud = await fakeCloud({
      ...(args[0] === "-h" ? { os: () => [] } : {}),
      devices: () => ({ edges: [] }),
    });
    const { code, stderr, device } = await runCli(
      ["os:flash", "-p", PORT, ...args],
      { cloud, env, device: NEW },
    );
    expect(stderr).toContain(message);
    expect(code).toBe(4);
    expect(device).toEqual([]);
  });
});

describe.concurrent("the serial port", () => {
  test.each([
    [NEW, [], 2, "No serial port specified"],
    [NEW, ["-p", "/dev/other"], 4, "/dev/other was not found"],
    [{ path: "/dev/x" }, ["-p", "AUTO"], 4, "None of the serial ports looks"],
    [{ unplugged: true }, ["-p", "AUTO"], 4, "No serial port was found"],
    [{ unplugged: true }, [], 4, "No serial port was found"],
  ])("%j %j ends with %i", async (device, args, expected, message) => {
    const { code, stderr } = await runCli(["os:erase", ...args], { device });
    expect(stderr).toContain(message);
    expect(code).toBe(expected);
  });

  test("os:ports lists all of them", async () => {
    const { code, stdout } = await runCli(["os:ports"], { device: NEW });
    expect(stdout).toBe(`===Founded Serial Ports===\n${PORT} (fake)\n`);
    expect(code).toBe(0);
  });

  test("os:erase erases everything", async () => {
    const { code, device } = await runCli(["os:erase", "-p", PORT], {
      device: WITH_OS,
    });
    expect(code).toBe(0);
    expect(types(device)).toContain("erase-all");
  });

  test("os:log writes what the device sends, unchanged", async () => {
    const prints = "obniz ver: 7.1.0\r\n接続しました\r\n\u001b[32mok";
    const cli = startCli(["os:log", "-p", PORT], { device: { prints } });
    await cli.waitFor(/ok$/);
    cli.child.kill("SIGINT");
    expect((await cli.finished).stdout).toBe(prints);
  });
});

describe.concurrent("os:config", () => {
  test("writes the network settings to a device that has a key", async () => {
    const { code, device } = await runCli(
      ["os:config", "-p", PORT, "--config", networkFile()],
      { device: { ...WITH_OS, devicekey: "12345678&k" } },
    );
    expect(code).toBe(0);
    expect(types(device)).toEqual(["open", "boot", "network", "boot"]);
  });

  test("leaves a device with another key as it is", async () => {
    const { code, stderr, device } = await runCli(
      ["os:config", "-p", PORT, "-d", "99999999&key"],
      { device: { ...WITH_OS, devicekey: "12345678&k" } },
    );
    expect(stderr).toContain("already configured with different device key");
    expect(code).toBe(1);
    expect(types(device)).not.toContain("devicekey");
  });

  test("works on the next indication of an operation and reports the result", async () => {
    const cloud = await fakeCloud();
    const { code, device } = await runCli(
      ["os:config", "-p", PORT, "--operation", "first", "--indication", "next"],
      { cloud, env, device: { ...WITH_OS, devicekey: "12345678&k" } },
    );
    expect(code).toBe(0);
    expect(device).toContainEqual(
      expect.objectContaining({
        json: { net: "wirelesslan", wifi: [{ ssid: "ob-1" }] },
      }),
    );
    expect(cloud.fields()).toEqual([
      "token",
      "operations",
      "operationSettings",
      "updateStatusOperationSetting",
      "createOperationResult",
    ]);
  });

  test.each([
    ["ob-0", 1, "Indication already finished"],
    ["ob-9", 4, "Indication not found"],
  ])("indication %s ends with %i", async (indication, expected, message) => {
    const { code, stderr, device } = await runCli(
      ["os:config", "--operation", "first", "--indication", indication],
      { cloud: await fakeCloud(), env, device: WITH_OS },
    );
    expect(stderr).toContain(message);
    expect(code).toBe(expected);
    expect(device).toEqual([]);
  });
});

describe.concurrent("os:flash-create", () => {
  const args = ["os:flash-create", "-p", PORT];

  test("creates the device before it writes anything", async () => {
    const cloud = await fakeCloud();
    const home = temporaryDir();
    const { code, device } = await runCli(
      [...args, "--description", "", "-r", "us", "-c", networkFile()],
      { cloud, env, home, device: NEW },
    );
    expect(code).toBe(0);
    const creation = cloud.requests.find((r) => r.field === "createDevice");
    expect(creation?.variables.createDeviceDevice).toEqual({
      description: "",
      hardware: "esp32w",
      region: "us",
    });
    const firstChange = device.find(({ type }) => type === "erase-region");
    expect(creation?.at).toBeLessThanOrEqual(firstChange?.at ?? 0);
    expect(device).toContainEqual(
      expect.objectContaining({ devicekey: "12345678&createdkey" }),
    );
    expect(device).toContainEqual(expect.objectContaining({ json: NETWORK }));
    expect(readStorage(home)).toEqual({});
  });

  test.each([
    ["SERVICE_UNAVAILABLE", 1],
    ["PERMISSION_DENIED", 3],
  ])(
    "leaves the hardware as it is if obniz Cloud refuses with %s",
    async (reason, expected) => {
      const createDevice = () => new ApiError(reason, "message of the API");
      const { code, stderr, device } = await runCli(args, {
        cloud: await fakeCloud({ createDevice }),
        env,
        device: WITH_OS,
      });
      expect(stderr).toContain("nothing was written to the hardware");
      expect(stderr).toContain("message of the API");
      expect(code).toBe(expected);
      // It has been restarted in its normal mode.
      expect(types(device)).toEqual(["open", "boot", "stub", "baud", "boot"]);
      expect(device.at(-1)).toMatchObject({ type: "boot", mode: "app" });
    },
  );

  test("does not claim that nothing was created if the answer is unusable", async () => {
    const cloud = await fakeCloud({ createDevice: () => undefined });
    const { code, stderr, device } = await runCli(args, {
      cloud,
      env,
      device: WITH_OS,
    });
    expect(stderr).toContain("a device may have been created");
    expect(code).toBe(1);
    expect(types(device)).not.toContain("erase-region");
  });

  test("finishes, and names the device, where nothing can be stored", async () => {
    const home = temporaryDir();
    // A file where the folder should be.
    fs.writeFileSync(path.join(home, "config"), "");
    const { code, stderr, device } = await runCli(args, {
      cloud: await fakeCloud(),
      env,
      home,
      device: NEW,
    });
    expect(stderr).toContain("--obniz_id 1234-5678");
    expect(code).toBe(0);
    expect(types(device)).toContain("devicekey");
  });

  test("writes nothing if the device of --obniz_id has no device key", async () => {
    const devices = () => ({
      edges: [{ node: { id: "1234-5678", description: "", devicekey: null } }],
    });
    const { code, stderr, device } = await runCli(
      [...args, "--obniz_id", "1234-5678"],
      { cloud: await fakeCloud({ devices }), env, device: WITH_OS },
    );
    expect(stderr).toContain("has no devicekey");
    expect(code).toBe(1);
    expect(device).toEqual([]);
  });

  test("creates nothing if the hardware does not answer", async () => {
    const cloud = await fakeCloud();
    const options = { cloud, env, device: { silent: true } };
    expect((await runCli(args, options)).code).toBe(1);
    expect(cloud.fields()).not.toContain("createDevice");
  });

  test.each([
    [["-c", "missing.json"], 2],
    [["--operation", "third", "--indication", "next"], 4],
    [["--bindtoken"], 2],
    [["--bindtoken", "--serial_token", "https://example.com/other"], 2],
    [["-p", "/dev/other"], 4],
  ])("creates nothing for %j", async (wrong, expected) => {
    const cloud = await fakeCloud();
    const { code, device } = await runCli([...args, ...wrong], {
      cloud,
      env,
      device: NEW,
    });
    expect(code).toBe(expected);
    expect(cloud.fields()).not.toContain("createDevice");
    expect(device).toEqual([]);
  });

  test("binds the device to the serial code of a QR code", async () => {
    const cloud = await fakeCloud();
    const url = "https://example.com/sn/code1/token1";
    const { code } = await runCli(
      [...args, "--bindtoken", "--serial_token", url],
      {
        cloud,
        env,
        device: NEW,
      },
    );
    expect(code).toBe(0);
    const creation = cloud.requests.find((r) => r.field === "createDevice");
    expect(creation?.variables.createDeviceDevice.serialdata).toBe(
      "code1/token1",
    );
  });

  test("goes on with the device of a run that failed", async () => {
    const cloud = await fakeCloud();
    const home = temporaryDir();
    const options = { cloud, env, home };

    const broken = { failAt: 0x10000 };
    expect((await runCli(args, { ...options, device: broken })).code).toBe(1);
    expect(JSON.parse(readStorage(home)["recovery-device"])).toMatchObject({
      id: "1234-5678",
      devicekey: "12345678&createdkey",
    });

    // Without a terminal nobody can be asked.
    const unsure = await runCli(args, { ...options, device: NEW });
    expect(unsure.stderr).toContain("--obniz_id 1234-5678");
    expect(unsure.stderr).toContain("--skiprecovery");
    expect([unsure.code, unsure.device]).toEqual([2, []]);

    const again = await runCli([...args, "--obniz_id", "1234-5678"], {
      ...options,
      device: NEW,
    });
    expect(again.code).toBe(0);
    expect(again.device).toContainEqual(
      expect.objectContaining({ devicekey: "12345678&existingkey" }),
    );
    expect(cloud.fields().filter((f) => f === "createDevice")).toHaveLength(1);
    expect(readStorage(home)).toEqual({});
  });
});
