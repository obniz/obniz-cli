import { describe, expect, test } from "vitest";
import { fakeCloud, runCli, startCli } from "./support/cli.js";
import { ApiError, device, live, page, TOKEN } from "./support/fake_cloud.mjs";

// "obniz device ..." and "obniz app ..." against a simulated obniz Cloud.

// The times in the output are in the time zone of the user.
const env = { OBNIZ_TOKEN: TOKEN, TZ: "UTC" };
const ID = "1234-5678";

const run = async (
  command: string,
  cloud: Awaited<ReturnType<typeof fakeCloud>>,
  ...rest: string[]
) => await runCli([...command.split(" "), ...rest], { cloud, env });

const variables = (
  { requests }: Awaited<ReturnType<typeof fakeCloud>>,
  field: string,
) => requests.filter((r) => r.field === field).map((r) => r.variables);

describe.concurrent("device list", () => {
  const devices = () => [
    device("0000-0001", {
      description: "on the\u001b[31m roof",
      deviceLiveInfo: live(true),
    }),
    device("0000-0002", {
      description: "",
      hardware: "m5stickc",
      osVersion: "10.0.0",
      deviceLiveInfo: live(false),
    }),
    device("0000-0003", { status: "inactive" }),
  ];

  test("shows one line for each device", async () => {
    const cloud = await fakeCloud({}, devices());
    const { code, stdout } = await run("device list", cloud);
    expect(stdout).toBe(
      [
        "ID         STATE     HARDWARE  OBNIZOS  DESCRIPTION",
        "0000-0001  online    esp32w    7.0.0    on the [31m roof",
        "0000-0002  offline   m5stickc  10.0.0",
        "0000-0003  inactive  esp32w    7.0.0    existing",
        "",
      ].join("\n"),
    );
    expect(code).toBe(0);
  });

  test("--json has everything except the secrets", async () => {
    const cloud = await fakeCloud({}, [
      device("0000-0001", {
        deviceLiveInfo: live(true),
        metadata: '{"place":"roof"}',
        serialCode: { serialCode: "abc" },
      }),
    ]);
    const { stdout } = await run("device list", cloud, "--json");
    expect(JSON.parse(stdout)).toEqual([
      expect.objectContaining({
        id: "0000-0001",
        metadata: { place: "roof" },
        configs: {},
        serialCode: "abc",
        createdAt: "2026-01-01T00:00:00.000Z",
        deviceLiveInfo: expect.objectContaining({
          isOnline: true,
          onlineAt: "2026-01-02T03:04:05.000Z",
        }),
      }),
    ]);
    expect(stdout).not.toMatch(/secret|existingkey/);
  });

  test.each([
    [["--online"], ["0000-0001"]],
    [["--offline"], ["0000-0002", "0000-0003"]],
    // obniz Cloud itself looks only at the first condition.
    [["--hardware", "esp32w", "--status", "active"], ["0000-0001"]],
    [
      ["--limit", "2"],
      ["0000-0001", "0000-0002"],
    ],
    [["--serial-code", "abc"], []],
  ])("%j", async (options, expected) => {
    const cloud = await fakeCloud({}, devices());
    const { stdout } = await run("device list", cloud, "--json", ...options);
    const ids = JSON.parse(stdout).map(({ id }: { id: string }) => id);
    expect(ids).toEqual(expected);
  });

  const many = Array.from({ length: 120 }, (_, i) =>
    device(`0000-${1000 + i}`),
  );

  test("reads all pages, but not more than needed", async () => {
    const cloud = await fakeCloud({}, many);
    const all = await run("device list", cloud, "--json");
    expect(JSON.parse(all.stdout)).toHaveLength(120);
    expect(all.stderr).toBe("");
    await run("device list", cloud, "--limit", "50");
    const sort = "created_at";
    expect(variables(cloud, "devices")).toEqual([
      { sort, skip: 0 },
      { sort, skip: 50 },
      { sort, skip: 100 },
      { sort, skip: 0 },
    ]);
  });

  test("finds the devices that obniz Cloud leaves out between two pages", async () => {
    const all = many.slice(0, 100);
    const cloud = await fakeCloud({
      devices: ({ skip, sort }: { skip: number; sort: string }) => {
        const answer = page(all, 50, skip);
        // The second page starts with two devices of the first one.
        const mixedUp = sort === "created_at" && skip > 0;
        return mixedUp ? { ...answer, edges: page(all, 50, 48).edges } : answer;
      },
    });
    const { code, stdout } = await run("device list", cloud, "--json");
    const ids = JSON.parse(stdout).map(({ id }: { id: string }) => id);
    expect(ids.sort()).toEqual(all.map(({ id }) => id));
    expect(code).toBe(0);
  });

  test("an account without devices", async () => {
    const cloud = await fakeCloud({}, []);
    const { code, stdout, stderr } = await run("device list", cloud);
    expect([code, stdout, stderr]).toEqual([0, "", "No devices.\n"]);
  });
});

describe.concurrent("device get", () => {
  test("shows the device", async () => {
    const cloud = await fakeCloud({}, [
      device(ID, {
        deviceLiveInfo: live(true, {
          connectedNetwork: {
            net: "wirelesslan",
            local_ip: "192.0.2.1",
            wifi: { ssid: "office", rssi: -60 },
          },
        }),
        metadata: '{"description":"existing","place":"roof"}',
        pingInterval: 10,
      }),
    ]);
    // The ID also works without the hyphen.
    const { code, stdout } = await run("device get 12345678", cloud);
    expect(stdout).toBe(`\
obnizID       1234-5678
Description   existing
Connection    online since 2026-01-02 03:04:05
Network       wirelesslan, office, -60 dBm, 192.0.2.1
Hardware      esp32w
obnizOS       7.0.0
Region        jp
Serial code   none
Registered    no
Online check  every 10 min
Webhook URL   none
Metadata      {"description":"existing","place":"roof"}
App settings  {}
`);
    expect(code).toBe(0);
  });

  test("ends with 4 for a device of someone else", async () => {
    const { code, stdout, stderr } = await run(
      "device get 9999-9999 --json",
      await fakeCloud(),
    );
    expect(stderr).toContain("9999-9999 was not found in your devices");
    expect([code, stdout]).toEqual([4, ""]);
  });

  test("never takes another device for the wanted one", async () => {
    // What the real one does with an ID that it cannot read.
    const devices = () => page([device("1111-2222")]);
    const { code } = await run(
      `device get ${ID}`,
      await fakeCloud({ devices }),
    );
    expect(code).toBe(4);
  });
});

describe.concurrent("device watch", () => {
  /** Answers with one state after the other, and stays at the last one. */
  const cloudWith = (...states: (object | ApiError)[]) => {
    const devices = () => {
      const state = states.length > 1 ? states.shift() : states[0];
      return state instanceof ApiError
        ? state
        : page([device(ID, { deviceLiveInfo: state })]);
    };
    return fakeCloud({ devices });
  };
  const command = `device watch ${ID} --interval 1`;
  const problem = new ApiError("SERVICE_UNAVAILABLE", "try again");

  test("writes each change until the device is online", async () => {
    const off = live(false);
    const cloud = await cloudWith(off, off, problem, live(true));
    const { code, stdout, stderr } = await run(
      `${command} --json --until online`,
      cloud,
    );
    const lines = stdout.trim().split("\n");
    expect(lines.map((line) => JSON.parse(line))).toEqual([
      {
        time: expect.stringMatching(/^2\d{3}-.*Z$/),
        id: ID,
        isOnline: false,
        onlineAt: "2026-01-02T03:04:05.000Z",
        offlineAt: "2026-01-01T23:59:59.000Z",
        otaProgress: null,
        osVersion: "7.0.0",
      },
      expect.objectContaining({ isOnline: true }),
    ]);
    // A failure in between is not the end.
    expect(stderr).toContain("try again");
    expect(code).toBe(0);
  });

  test("shows how far an update is", async () => {
    const cloud = await cloudWith(live(true, { otaProgress: 40 }));
    const { code, stdout } = await run(`${command} --timeout 1`, cloud);
    expect(stdout).toMatch(
      /^[\d-]+ [\d:]+ {2}online since 2026-01-02 03:04:05 {2}obnizOS 7\.0\.0 {2}updating 40 %\n$/,
    );
    expect(code).toBe(0);
  });

  test.each([
    ["--until online --timeout 1", live(false), 6, "did not go online"],
    ["", problem, 1, "try again"],
    ["", new ApiError("UNAUTHORIZED", "who are you"), 3, "who are you"],
  ])("ends: %s", async (options, state, expected, message) => {
    const args = `${command} ${options}`.trim();
    const { code, stderr } = await run(args, await cloudWith(state));
    expect(stderr).toContain(message);
    expect(code).toBe(expected);
  });

  test("ends when nobody reads the output any more", async () => {
    let isOnline = false;
    const devices = () => {
      isOnline = !isOnline;
      return page([device(ID, { deviceLiveInfo: live(isOnline) })]);
    };
    const cloud = await fakeCloud({ devices });
    const cli = startCli(command.split(" "), { cloud, env });
    await cli.waitFor(/online/);
    cli.child.stdout?.destroy();
    expect((await cli.finished).code).toBe(0);
  });
});

describe.concurrent("device register", () => {
  const url = "https://obniz.com/sn/serial1/token1";

  test("shows the device as it is after that", async () => {
    const cloud = await fakeCloud();
    const { code, stdout } = await run("device register --json", cloud, url);
    expect(JSON.parse(stdout)).toMatchObject({
      id: "3333-4444",
      serialCode: "serial1",
      registeredAt: "2026-01-02T03:04:05.000Z",
    });
    expect(code).toBe(0);
    expect(variables(cloud, "registrateDevice")).toEqual([{ url }]);
  });

  test("asks for nothing where nobody can answer", async () => {
    const cloud = await fakeCloud();
    const { code, stderr } = await run("device register", cloud);
    expect(stderr).toContain("Give the content of the QR code");
    expect(code).toBe(2);
    expect(cloud.requests).toEqual([]);
  });
});

describe.concurrent("device update", () => {
  const start = () =>
    fakeCloud({}, [
      device(ID, {
        metadata: '{"description":"existing","floor":"1","place":"roof"}',
        webhookUrl: "https://example.com/",
      }),
    ]);

  test("keeps the metadata that is not mentioned", async () => {
    const cloud = await start();
    const { code, stdout } = await run(
      `device update ${ID} --json --metadata floor=2=b --metadata room= --remove-metadata place --description`,
      cloud,
      "new text",
    );
    expect(JSON.parse(stdout)).toMatchObject({
      description: "new text",
      metadata: { description: "new text", floor: "2=b", room: "" },
      webhookUrl: "https://example.com/",
    });
    expect(code).toBe(0);
  });

  test("sends only what is given", async () => {
    const cloud = await start();
    const { code } = await run(
      `device update ${ID} --status inactive --webhook-url none --ping-interval auto --offline-detect-duration 0`,
      cloud,
    );
    expect(code).toBe(0);
    expect(cloud.fields()).toEqual(["updateDevice"]);
    expect(variables(cloud, "updateDevice")).toEqual([
      {
        device: {
          id: ID,
          status: "inactive",
          webhookUrl: null,
          pingInterval: null,
          offlineDetectDuration: 0,
        },
      },
    ]);
  });

  test("changes nothing if the device is not found", async () => {
    const cloud = await start();
    const args = "device update 9999-9999 --metadata a=b";
    expect((await run(args, cloud)).code).toBe(4);
    expect(cloud.fields()).not.toContain("updateDevice");
  });
});

describe.concurrent("device ota", () => {
  test.each([
    ["", "7.0.0", "7.1.0"],
    ["--version 6.0.0", "7.0.0", "6.0.0"],
    ["", "7.1.0", null],
    // Without a version, never back to an older one.
    ["", "8.0.0", null],
    ["--version 7.0.0", "7.0.0", null],
  ])("%s from %s to %s", async (options, osVersion, version) => {
    const cloud = await fakeCloud({}, [device(ID, { osVersion })]);
    const args = `device ota ${ID} --yes --json ${options}`.trim();
    const { code, stdout } = await run(args, cloud);
    expect(JSON.parse(stdout)).toEqual({
      id: ID,
      from: osVersion,
      to: version ?? osVersion,
      started: version !== null,
    });
    expect(variables(cloud, "otaDevice")).toEqual(
      version ? [{ id: ID, version }] : [],
    );
    expect(code).toBe(0);
  });

  test("ends with 5 if the device is offline", async () => {
    const otaDevice = () => new ApiError("OBNIZ_OFFLINE", "not connected");
    const cloud = await fakeCloud({ otaDevice });
    const { code, stderr } = await run(`device ota ${ID} --yes`, cloud);
    expect(stderr).toContain("not connected");
    expect(code).toBe(5);
  });

  test("changes nothing without --yes", async () => {
    const cloud = await fakeCloud();
    expect((await run(`device ota ${ID}`, cloud)).code).toBe(2);
    expect(cloud.requests).toEqual([]);
  });
});

describe.concurrent("app", () => {
  test("install, config and uninstall", async () => {
    const cloud = await fakeCloud();
    const settings = async (command: string) => {
      const { code, stdout } = await run(`${command} --json`, cloud);
      expect(code).toBe(0);
      return JSON.parse(stdout).configs;
    };
    const install = `app install ${ID} wa_MTIz --set interval=5 --set place=a=b`;
    expect(await settings(install)).toEqual({ interval: "5", place: "a=b" });
    expect(variables(cloud, "installApp")).toEqual([
      {
        id: ID,
        app: "wa_MTIz",
        config: [
          { key: "interval", value: "5" },
          { key: "place", value: "a=b" },
        ],
      },
    ]);

    const change = `app config ${ID} --set interval=6 --unset place`;
    expect(await settings(change)).toEqual({ interval: "6" });
    // What is not mentioned stays.
    const add = `app config ${ID} --set place=here`;
    expect(await settings(add)).toEqual({ interval: "6", place: "here" });

    const { stdout } = await run(`app uninstall ${ID} --yes`, cloud);
    expect(stdout).toBe(`${ID} has no app any more.\n`);
    expect(await settings(`device get ${ID}`)).toEqual({});
  });

  test("ends with 1 if obniz Cloud leaves out a setting", async () => {
    const { code, stdout, stderr } = await run(
      `app install ${ID} wa_MTIz --set interval=5 --set intervall=5`,
      await fakeCloud(),
    );
    expect(stderr).toContain("left out these settings: intervall.");
    expect([code, stdout]).toEqual([1, ""]);
  });

  test("says what to do if the app needs an approval first", async () => {
    const installApp = () => new ApiError("OAUTH_UNAUTHORIZED", "no approval");
    const cloud = await fakeCloud({ installApp });
    const { code, stderr } = await run(`app install ${ID} wa_MTIz`, cloud);
    expect(stderr).toContain(`Install it once in the browser: ${cloud.url}`);
    expect(code).toBe(3);
  });
});
