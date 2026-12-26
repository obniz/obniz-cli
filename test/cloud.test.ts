import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { fakeCloud, readStorage, runCli, temporaryDir } from "./support/cli.js";
import { ApiError, TOKEN } from "./support/fake_cloud.mjs";

const env = { OBNIZ_TOKEN: TOKEN };

test("os:list shows the hardware and the versions of the default one", async () => {
  const cloud = await fakeCloud();
  const { code, stdout } = await runCli(["os:list"], { cloud });
  expect(code).toBe(0);
  expect(stdout).toBe(`
Available Hardwares on obnizCloud

  esp32w
  m5stickc

Versions for hardware=esp32w

  8.0.0-beta.1
  7.1.0
  7.0.0
`);
  expect(cloud.requests[1]).toMatchObject({
    field: "os",
    variables: { hardware: "esp32w" },
    token: null,
  });
});

test("operation:list and operation:info", async () => {
  const cloud = await fakeCloud();
  const list = await runCli(["operation:list"], { cloud, env });
  expect(list.stdout).toContain(` - first (building)\n - second (building)\n`);
  const info = await runCli(["operation:info", "-o", "first"], { cloud, env });
  expect(info.stdout).toContain(
    ` - ob-0 (Finished)\n - ob-1 (Work in progress)\n - ob-2 (Todo)\n`,
  );
});

describe("the token", () => {
  test.concurrent("--token goes before OBNIZ_TOKEN", async () => {
    const cloud = await fakeCloud();
    await runCli(["user:info"], { cloud, env });
    await runCli(["user:info", "--token", "other"], { cloud, env });
    expect(cloud.requests.map((r) => r.token)).toEqual([TOKEN, "other"]);
  });

  test.concurrent(
    "an unset variable in a script is not a missing option",
    async () => {
      const { code, stderr } = await runCli(["user:info", "--token", ""], {
        env,
      });
      expect(stderr).toContain("--token: must not be empty");
      expect(code).toBe(2);
    },
  );

  test.concurrent.each([
    ["user:info"],
    ["operation:list"],
    ["os:flash-create"],
    ["os:config", "--id", "1234-5678"],
  ])("%s without one ends with 3", async (...args) => {
    const { code, stderr } = await runCli(args);
    expect(stderr).toContain("Not signed in");
    expect(code).toBe(3);
  });
});

describe("answers of obniz Cloud that are errors", () => {
  test.concurrent.each([
    ["UNAUTHORIZED", 401, 3],
    ["BAD_TOKEN_TYPE", 200, 3],
    ["PERMISSION_DENIED", 200, 3],
    ["DEVICE_NOT_FOUND", 200, 4],
    ["SERVICE_UNAVAILABLE", 200, 1],
  ])("%s", async (name, status, expected) => {
    const user = () => new ApiError(name, `message of ${name}`, status);
    const cloud = await fakeCloud({ user });
    const { code, stderr } = await runCli(["user:info"], { cloud, env });
    expect(stderr).toContain(`message of ${name}`);
    expect(stderr).not.toContain(TOKEN);
    expect(code).toBe(expected);
  });

  test.concurrent("no answer at all", async () => {
    const { code, stderr } = await runCli(["os:list"]);
    expect(stderr).toContain("Cannot reach 127.0.0.1:9");
    expect(code).toBe(1);
  });

  test.concurrent("a page that is not from the API", async () => {
    const cloud = await fakeCloud();
    const { code, stderr } = await runCli(["os:list"], {
      cloud,
      env: { API_HOST: `${cloud.url}/nothing-here` },
    });
    expect(stderr).toContain("no usable answer (HTTP 404)");
    expect(code).toBe(1);
  });

  test.concurrent("a token without the permission for facilities", async () => {
    const token = () => ({ device: "full", facility: "none" });
    const cloud = await fakeCloud({ token });
    const { code } = await runCli(["operation:list"], { cloud, env });
    expect(code).toBe(3);
  });

  test.concurrent("an operation that does not exist", async () => {
    const cloud = await fakeCloud();
    const args = ["operation:info", "--operation", "third"];
    expect((await runCli(args, { cloud, env })).code).toBe(4);
  });
});

test("signout removes the sign-in and nothing else", async () => {
  const home = temporaryDir();
  const dir = path.join(home, "config", "obniz");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "storage.json"),
    JSON.stringify({ token: TOKEN, "recovery-device": "{}" }),
  );
  expect((await runCli(["signout"], { home })).code).toBe(0);
  expect(readStorage(home)).toEqual({ "recovery-device": "{}" });
});
