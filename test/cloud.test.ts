import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  fakeCloud,
  PORT,
  readStorage,
  runCli,
  temporaryDir,
} from "./support/cli.js";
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

test("os:list with a hardware shows only the versions for it", async () => {
  const cloud = await fakeCloud();
  const { stdout } = await runCli(["os:list", "-h", "m5stickc"], { cloud });
  expect(stdout).toBe(`
Versions for hardware=m5stickc

  8.0.0-beta.1
  7.1.0
  7.0.0
`);
  expect(cloud.requests).toMatchObject([
    { field: "os", variables: { hardware: "m5stickc" } },
  ]);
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

describe.concurrent("--json writes only JSON to stdout", () => {
  const run = async (command: string) => {
    const options = { cloud: await fakeCloud(), env, device: {} };
    const { code, stdout } = await runCli(command.split(" "), options);
    expect(code).toBe(0);
    return { stdout, json: JSON.parse(stdout) };
  };

  test("os list", async () => {
    expect((await run("os list --json")).json).toEqual({
      hardwares: ["esp32w", "m5stickc"],
      hardware: "esp32w",
      versions: ["8.0.0-beta.1", "7.1.0", "7.0.0"],
    });
  });

  test("os ports", async () => {
    const { json } = await run("os ports --json");
    expect(json).toMatchObject([{ path: PORT, manufacturer: "fake" }]);
  });

  test("auth status", async () => {
    expect((await run("auth status --json")).json).toEqual({
      user: { name: "Test User", email: "t@example.com" },
      type: "api_key",
      permissions: {
        device: "full",
        device_control: "full",
        event: "full",
        facility: "full",
        user: "read",
      },
    });
  });

  test("operation list", async () => {
    const { json, stdout } = await run("operation list --json");
    expect(json).toMatchObject([
      { id: "operation_1", name: "first", facilityName: "building" },
      { id: "operation_2", name: "second", facilityName: "building" },
    ]);
    expect(stdout).not.toContain("secret");
  });

  test("operation show, without the network settings", async () => {
    const { json, stdout } = await run("operation show first --json");
    expect(json).toMatchObject({
      name: "first",
      indications: [
        {
          indicationId: "ob-0",
          status: "Finished",
          appConfigs: {},
          operationResult: { obnizId: "0012-3456" },
        },
        { indicationId: "ob-1", status: "Work in progress" },
        { indicationId: "ob-2", status: "Todo" },
      ],
    });
    expect(stdout).not.toMatch(/ssid|networkConfigs/);
  });
});

describe.concurrent("api", () => {
  const query = "query ($id: String) { devices(id: $id) { totalCount } }";
  const answer = { data: { devices: { totalCount: 1 } } };

  test("query sends a text with variables, and shows the answer", async () => {
    const cloud = await fakeCloud();
    const variables = { id: "1234-5678" };
    const { code, stdout } = await runCli(
      ["api", "query", query, "--variables", JSON.stringify(variables)],
      { cloud, env },
    );
    expect(JSON.parse(stdout)).toEqual(answer);
    expect(code).toBe(0);
    expect(cloud.requests).toMatchObject([{ variables, token: TOKEN }]);
  });

  test("both can come from files and stdin", async () => {
    const home = temporaryDir();
    fs.writeFileSync(path.join(home, "query.graphql"), query);
    fs.writeFileSync(path.join(home, "all.json"), '{"id":"1234-5678"}');
    const options = { cloud: await fakeCloud(), env, home };
    for (const { document, input } of [
      { document: "@query.graphql" },
      { document: "-", input: query },
    ]) {
      const args = ["api", "query", document, "--variables", "@all.json"];
      const { stdout } = await runCli(args, { ...options, input });
      expect(JSON.parse(stdout)).toEqual(answer);
    }
  });

  test("works without a sign-in where obniz Cloud allows it", async () => {
    const cloud = await fakeCloud();
    const args = ["api", "query", "{ hardwares { hardware } }"];
    const { code, stdout } = await runCli(args, { cloud });
    expect(JSON.parse(stdout).data.hardwares).toHaveLength(2);
    expect(code).toBe(0);
    expect(cloud.requests).toMatchObject([{ token: null }]);
  });

  const mutation = `mutation { otaDevice(device: { id: "1234-5678" }) { id } }`;

  test("only mutate sends a mutation", async () => {
    const cloud = await fakeCloud();
    for (const text of [mutation, `query { user { id } }\n#\n${mutation}`]) {
      const refused = await runCli(["api", "query", text], { cloud, env });
      expect(refused.stderr).toContain("Use 'obniz api mutate'");
      expect([refused.code, refused.stdout]).toEqual([2, ""]);
    }
    expect(cloud.requests).toEqual([]);

    const { stdout } = await runCli(["api", "mutate", mutation], {
      cloud,
      env,
    });
    expect(JSON.parse(stdout)).toEqual({
      data: { otaDevice: { id: "1234-5678" } },
    });
  });

  test("an error is in the answer and in the exit code", async () => {
    const devices = () => new ApiError("PERMISSION_DENIED", "not for you");
    const { code, stdout, stderr } = await runCli(["api", "query", query], {
      cloud: await fakeCloud({ devices }),
      env,
    });
    expect(JSON.parse(stdout)).toMatchObject({
      data: { devices: null },
      errors: [{ message: "not for you" }],
    });
    expect(stderr).toContain("not for you");
    expect(code).toBe(3);
  });
});

test("auth status says so if obniz Cloud does not know the token", async () => {
  const token = () => ({ type: "", user: "none" });
  const cloud = await fakeCloud({ token });
  const { code, stderr } = await runCli(["auth", "status"], { cloud, env });
  expect(stderr).toContain("does not know this token");
  expect(code).toBe(3);
});

describe("the token", () => {
  test.concurrent("--token goes before OBNIZ_TOKEN", async () => {
    const cloud = await fakeCloud();
    await runCli(["user:info"], { cloud, env });
    await runCli(["user:info", "--token", "other"], { cloud, env });
    const tokens = new Set(cloud.requests.map((r) => r.token));
    expect([...tokens]).toEqual([TOKEN, "other"]);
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
    const args = ["os", "config", "--operation", "first", "--indication"];
    const { code } = await runCli([...args, "next"], { cloud, env });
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
