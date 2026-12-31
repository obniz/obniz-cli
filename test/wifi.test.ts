import { beforeEach, expect, test, vi } from "vitest";
import WiFi from "../src/libs/os/wifi/index.js";

// The Wi-Fi of this machine and the settings page of the devices are simulated.

const air = vi.hoisted(() => ({
  /** Our address in the network of a device. */
  address: "",
  /** What each scan finds, one after another. */
  scans: [] as string[][],
  connected: [] as string[],
  /** Runs when there is nothing left to find. */
  end: () => {},
}));

vi.mock("node:os", async (original) => {
  const os = await original<typeof import("node:os")>();
  const networkInterfaces = () => ({
    wlan0: [{ family: "IPv4", internal: false, address: air.address }],
  });
  return { ...os, platform: () => "linux", networkInterfaces };
});

vi.mock("node-wifi", () => ({
  default: {
    init: () => {},
    scan: (callback: (error: null, networks: { ssid: string }[]) => void) => {
      const found = air.scans.shift();
      if (!found) air.end();
      callback(
        null,
        (found ?? []).map((ssid) => ({ ssid })),
      );
    },
    connect: async ({ ssid }: { ssid: string }) => {
      air.connected.push(ssid);
    },
  },
}));

let sent: { url: string; method: string; body: unknown }[];
let output: string[];

beforeEach(() => {
  sent = [];
  output = [];
  air.connected = [];
  vi.spyOn(console, "error").mockImplementation((text) => output.push(text));
});

const answerWith = (answer: (path: string, method: string) => Response) =>
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    sent.push({ url, method, body: init?.body });
    return answer(new URL(url).pathname, method);
  });

const run = async (config: object, duplicate: boolean, scans: string[][]) => {
  const controller = new AbortController();
  air.scans = scans;
  air.end = () => controller.abort();
  await new WiFi().setNetwork(config, duplicate, controller.signal);
};

test("sends the settings to every device that it finds", async () => {
  air.address = "192.168.254.2";
  answerWith((path) => {
    if (path === "/setting") throw new TypeError("The device has restarted");
    return new Response("{}", { status: path === "/api/setting" ? 201 : 200 });
  });
  const config = { net: "wirelesslan", wifi: [{ ssid: "office" }] };
  await run(config, false, [
    ["obniz-11111111", "neighbour", "obniz-22222222"],
    [],
    ["obniz-11111111"],
  ]);

  // The first one only once, because of duplicate = false.
  expect(air.connected).toEqual(["obniz-11111111", "obniz-22222222"]);
  const one = [
    ["POST", "http://192.168.254.1/api/login"],
    ["POST", "http://192.168.254.1/api/setting"],
    ["POST", "http://192.168.254.1/setting"],
  ];
  expect(sent.map(({ method, url }) => [method, url])).toEqual([
    ...one,
    ...one,
  ]);
  expect(JSON.parse(String(sent[1].body))).toEqual(config);
  expect(output.join("\n")).toContain(
    "Configuration Saved and Device Rebooted obniz-22222222",
  );
});

test("sends nothing more after it has been aborted", async () => {
  air.address = "192.168.254.2";
  const controller = new AbortController();
  answerWith((path) => {
    // While the first device answers.
    if (path === "/api/login") controller.abort();
    return new Response("{}");
  });
  air.scans = [["obniz-11111111", "obniz-22222222"]];
  await new WiFi().setNetwork({}, true, controller.signal);
  expect(air.connected).toEqual(["obniz-11111111"]);
  expect(sent.map(({ url }) => url)).toEqual([
    "http://192.168.254.1/api/login",
  ]);
});

test("fills in the form of obnizOS before 3.5.0", async () => {
  air.address = "192.168.0.2";
  answerWith((_, method) => new Response(method === "GET" ? "<form>" : ""));
  const settings = { ssid: "office", password: "pw", dhcp: true };
  await run({ networks: [{ type: "wifi", settings }] }, true, [
    ["obniz-33333333"],
  ]);

  expect(sent.map(({ method, url }) => [method, url])).toEqual([
    ["GET", "http://192.168.0.1/"],
    ["POST", "http://192.168.0.1/"],
  ]);
  const form = Object.fromEntries(sent[1].body as URLSearchParams);
  expect(form).toMatchObject({ ssid: "other", input_ssid: "office", pw: "pw" });
  expect(output.join("\n")).toContain("Configuration sent obniz-33333333");
});
