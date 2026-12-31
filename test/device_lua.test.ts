import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  onlineDevice as anyDevice,
  runCli,
  startCli,
  temporaryDir,
} from "./support/cli.js";
import { TOKEN } from "./support/fake_cloud.mjs";

// The Lua and the storage of a simulated device that is online.

type Online = Awaited<ReturnType<typeof anyDevice>>;
type Options = NonNullable<Parameters<typeof anyDevice>[0]>;

const ID = "1234-5678";
const env = { OBNIZ_TOKEN: TOKEN };
const FIRMWARE = "8.0.0-beta.9";

const onlineDevice = async (options: Options = {}) =>
  await anyDevice({ hardware: "iekilo1", firmware: FIRMWARE, ...options });

/** A folder with these files. */
function folderWith(files: Record<string, string | Buffer>) {
  const home = temporaryDir();
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(home, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return home;
}

const read = (home: string, folder: string) =>
  Object.fromEntries(
    fs
      .readdirSync(path.join(home, folder))
      .map((name) => [name, fs.readFileSync(path.join(home, folder, name))]),
  );

describe.concurrent("lua repl with a pipe", () => {
  const repl = async (input: string, options: Options = {}) => {
    const online = await onlineDevice(options);
    const { code, stdout, stderr } = await runCli(["lua", "repl", ID], {
      online,
      env,
      input,
    });
    return { code, stdout, stderr, online };
  };

  test.each([
    ["1 + 1", "2\n"],
    ["return 1, nil, true, 'text'", "1\tnil\ttrue\ttext\n"],
    ["x = 5", ""],
    ["x = 5\nprint(x, {} ~= nil)\nreturn x + 1", "5\ttrue\n6\n"],
    ["os.log('a') os.log(1.5)", "a\n1.5\n"],
    ["'日本\\n語'", "日本\n語\n"],
    ["{}", "{}\n"],
    [
      "{ 1, 'a\"\\\\', { x = {} }, b = '日本\\n', [7] = true, ['a b'] = 1.5 }",
      '{ 1, "a\\"\\\\", { x = {} }, ["a b"] = 1.5, [7] = true, b = "日本\\n" }\n',
    ],
    // Such as an answer from a sensor.
    ["'\\0\\255a'", '"\\x00\\xFFa"\n'],
    ["print('\\27[31m')", '"\\x1B[31m"\n'],
    ["storage.fileList()", '{ { name = "A.TXT", size = 3 } }\n'],
    ["cloud.pluginSend('hello')", "hello\n0\n"],
  ])("%j", async (input, output) => {
    const { code, stdout, stderr } = await repl(input, {
      files: { "A.TXT": "abc" },
    });
    expect([stdout, stderr, code]).toEqual([output, "", 0]);
  });

  test("a large table is shown in lines, and not completely", async () => {
    const { stdout } = await repl(
      `local list = {}
      for i = 1, 100000 do list[i] = { "item " .. i } end
      return list`,
    );
    const lines = stdout.split("\n");
    expect(lines.slice(0, 3)).toEqual([
      "{",
      '  { "item 1" },',
      '  { "item 2" },',
    ]);
    expect(lines.slice(-3)).toEqual(["  ...", "}", ""]);
    expect(lines.length).toBeLessThan(205);
  });

  test("tables in tables", async () => {
    const inItself = await repl("a = { 1 }\na.a, a.b = a, a\nreturn a");
    expect(inItself.stdout).toBe("{ 1, a = {...}, b = {...} }\n");
    const deep = await repl("{ { { { { 1 } } } } }");
    expect(deep.stdout).toBe("{ { { { {...} } } } }\n");
  });

  test("not everything is kept that is printed", async () => {
    const { stdout } = await repl("for i = 1, 100000 do print(i) end");
    expect(stdout.split("\n").slice(-3)).toEqual(["500", "...", ""]);
  });

  test.each([
    ["x = = 1", "stdin:1: unexpected symbol near '='"],
    ["for i = 1, 3 do", "stdin:1: 'end' expected near <eof>"],
    ["\n\nnothing()", "stdin:3: attempt to call a nil value"],
    // On a real device, an error that is no text ends in a restart.
    ["error({ code = 5 })", "{ code = 5 }"],
    ["x = 1\nos.log(nil)", "stdin:2: string expected"],
  ])("%j is an error", async (input, message) => {
    const { code, stdout, stderr } = await repl(input);
    expect(stderr).toContain(`error: ${message}`);
    expect([stdout, code]).toEqual(["", 1]);
  });

  test("what was printed before an error is shown", async () => {
    const { stdout, stderr } = await repl("print(1)\nerror('no', 0)");
    expect([stdout, stderr]).toEqual(["1\n", "error: no\n"]);
  });

  test("the functions of the device are as before", async () => {
    const online = await onlineDevice();
    const run = async (input: string) =>
      (await runCli(["lua", "repl", ID], { online, env, input })).stdout;
    await run("first, log = print, os.log error()");
    expect(await run("first ~= print, log ~= os.log")).toBe("true\ttrue\n");
    await run("function print() end own = print");
    expect(await run("own == nil")).toBe("false\n");
  });

  test("any code arrives as it is", async () => {
    const { stdout } = await repl("return [[a]] .. [==[]]b]=]]==] .. '\\\\'");
    expect(stdout).toBe("a]]b]=]\\\n");
  });

  test("without code", async () => {
    const { online, ...result } = await repl("\n");
    expect(result).toMatchObject({ code: 2, stdout: "" });
    expect(result.stderr).toContain("There is no Lua on stdin.");
    expect(online.connections).toEqual([]);
  });

  test("an old obnizOS", async () => {
    const { code, stderr } = await repl("1", { firmware: "7.0.0" });
    expect(stderr).toBe(
      `error: ${ID} (iekilo1) has obnizOS 7.0.0. This needs 7.1 or later.\n`,
    );
    expect(code).toBe(1);
  });

  test("no result in time", async () => {
    const online = await onlineDevice({
      answers: { "Plugin CallRequest": () => undefined },
    });
    const { code, stderr } = await runCli(
      ["lua", "repl", ID, "--timeout", "0.5"],
      { online, env, input: "os.wait(1000)" },
    );
    expect(stderr).toContain(`${ID} has not finished within 0.5 seconds.`);
    expect(code).toBe(6);
  });
});

describe.concurrent("lua run", () => {
  const SAVED = `starts = (starts or 0) + 1
    function on_online_loop() loops = (loops or 0) + 1 end
    function on_command() end`;

  const start = async (
    code: string,
    { args = [], ...options }: Options & { args?: string[] } = {},
    terminal = false,
  ) => {
    const online = await onlineDevice({ files: { PLUA: SAVED }, ...options });
    const home = folderWith({ "src/main.lua": code });
    const command = ["lua", "run", ID, path.join("src", "main.lua"), ...args];
    return { ...startCli(command, { online, env, home, terminal }), online };
  };
  const run = async (code: string, options?: Options & { args?: string[] }) => {
    const args = ["--duration", "1"];
    const { finished, online } = await start(code, { args, ...options });
    return { ...(await finished), online };
  };
  /** The value of this Lua after everything. */
  const ask = async (online: Online, input: string) =>
    (await runCli(["lua", "repl", ID], { online, env, input })).stdout;
  const names = (online: Online) =>
    online.connections[0].received.map(([name]) => name);

  test("shows what the file and its loop print", async () => {
    const { child, waitFor, finished, online } = await start(`
      print("start", loops > 0, on_command)
      count = 0
      function on_online_loop()
        count = count + 1
        if count == 5 then os.log("日本語") end
        if count == 30 then print(count) cloud.pluginSend("sent") end
        if count > 30 then print("more") end
      end
      loops = nil
      return count, { 1 }`);
    await waitFor(/^more$/m);
    child.stdout?.destroy();
    const { code, stdout, stderr } = await finished;
    expect(stdout).toMatch(
      /^start\ttrue\tnil\n0\t{ 1 }\n(日本語\nsent\n30|sent\n日本語\n30)\n(more\n)+$/,
    );
    expect(stderr).toBe(
      `${path.join("src", "main.lua")} runs on ${ID} (iekilo1, obnizOS 8.0.0-beta.9). Ctrl+C ends it.\n`,
    );
    expect(code).toBe(0);
    // Everything is turned off before and after it, and nothing of it is left.
    const received = names(online);
    expect(received.slice(0, 3)).toEqual([
      "Plugin CallRequest",
      "System Reset",
      "Plugin Exec",
    ]);
    expect(received.slice(-2)).toEqual(["System Reset", "Plugin Directive"]);
    expect(await ask(online, "count, starts, loops > 0")).toBe(
      "nil\t1\ttrue\n",
    );
    expect(online.storage.get("PLUA")?.toString()).toBe(SAVED);
  });

  test.each([
    ["x = 1\ny = = 2", "", "main.lua:2: unexpected symbol near '='"],
    ["print(1)\nnothing()", "1\n", "main.lua:2: attempt to call a nil value"],
    ["error({ code = 5 })", "", "{ code = 5 }"],
    [
      "print(1)\nfunction on_online_loop()\n  nothing.here = 1\nend",
      "1\n",
      "main.lua:3: attempt to index a nil value (global 'nothing')",
    ],
  ])("%j ends with an error", async (lua, output, message) => {
    const { code, stdout, stderr, online } = await run(lua, { args: [] });
    expect(stderr.split("\n").slice(1)).toEqual([
      expect.stringContaining(`error: ${message}`),
      "",
    ]);
    expect([stdout, code]).toEqual([output, 1]);
    expect(await ask(online, "starts")).toBe("1\n");
  });

  test("can use what the saved Lua uses", async () => {
    const code = "return ble.scanStart(print), net.udp.open(5000)";
    const { stdout, online } = await run(code, {
      files: { PLUA: `scan, port = ${code.slice(7)}` },
    });
    expect(stdout).toBe("0\t0\n");
    expect(await ask(online, "scan, port")).toBe("0\t0\n");
  });

  test("a loop that prints all the time", async () => {
    const { child, waitFor, finished } = await start(`
      function on_online_loop() for i = 1, 1000 do print(i) end end`);
    await waitFor(/\n499\n500\n\.\.\.\n1\n2\n/);
    child.stdout?.destroy();
    const { stdout } = await finished;
    expect(stdout).toContain("\n499\n500\n...\n1\n2\n");
    expect(stdout.length).toBeLessThan(10000);

    const long = await run(`print(("x"):rep(9000)) print("next") print("no")`);
    expect(long.stdout).toBe(`${"x".repeat(9000)}\n...\n`);
  });

  test.skipIf(process.platform === "win32")("Ctrl+C", async () => {
    const lua = "function on_online_loop() print('loop') end";
    const { press, waitFor, finished, online } = await start(lua, {}, true);
    await waitFor(/loop/);
    press("\u0003");
    const { code, stdout } = await finished;
    expect(stdout).toContain("Canceled.");
    expect(code).toBe(130);
    expect(await ask(online, "starts")).toBe("1\n");
  });

  test.skipIf(process.platform === "win32")("a signal", async () => {
    const lua = "function on_online_loop() print('loop') end";
    const { child, waitFor, finished, online } = await start(lua);
    await waitFor(/loop/);
    child.kill("SIGTERM");
    expect((await finished).code).toBe(130);
    expect(await ask(online, "starts")).toBe("1\n");
  });

  test("nobody reads the output any more", async () => {
    const lua = "function on_online_loop() print('loop') end";
    const { child, waitFor, finished, online } = await start(lua);
    await waitFor(/loop/);
    child.stdout?.destroy();
    expect((await finished).code).toBe(0);
    expect(await ask(online, "starts")).toBe("1\n");
  });

  test("Lua that does not return", async () => {
    let isBusy = false;
    const answer = (result: object) => (isBusy ? undefined : result);
    const online = {
      args: ["--duration", "3.5"],
      answers: {
        "Plugin Exec": () => {
          isBusy = true;
        },
        "Plugin CallRequest": (payload: number[]) => {
          const id = Buffer.from(payload).readUInt32BE(0);
          return answer({ plugin: { call_response: { id, status: 0 } } });
        },
        "System PingPong": () => undefined,
      },
    };
    const { code, stderr } = await run("while true do end", online);
    expect(stderr).toContain(`main.lua holds up ${ID}, so what it prints`);
    expect(stderr).toContain(`error: main.lua still holds up ${ID}.`);
    expect(code).toBe(6);
  });

  test("asks for nothing more when the saved Lua runs again", async () => {
    let isFirst = true;
    const { code, online } = await run("x = 1", {
      answers: {
        // It takes a while until the device answers again.
        "System PingPong": (payload, { received }) => {
          if (isFirst && received.at(-1)?.[0] === "Plugin Directive") {
            isFirst = false;
            return undefined;
          }
          return { system: { pong: { key: payload.slice(8) } } };
        },
      },
    });
    expect(names(online).slice(-2)).toEqual([
      "System Reset",
      "Plugin Directive",
    ]);
    expect([code, isFirst]).toEqual([0, false]);
  });

  test("the connection is lost", async () => {
    const { finished, waitFor, online } = await start("print(1)");
    await waitFor(/1\n/);
    online.connections[0].client.terminate();
    const { code, stderr } = await finished;
    expect(stderr).toContain(
      `The connection to ${ID} was lost. ${path.join("src", "main.lua")} may go on there. To end it: obniz device reboot ${ID}\n`,
    );
    expect(code).toBe(5);
  });

  test("an old obnizOS", async () => {
    const { code, stderr, online } = await run("1", { firmware: "7.0.0" });
    expect(stderr).toContain("has obnizOS 7.0.0. This needs 7.1 or later.\n");
    expect(code).toBe(1);
    expect(names(online)).toEqual([]);
  });
});

describe.concurrent("lua write", () => {
  const write = async (code: string | Buffer, options: Options = {}) => {
    const online = await onlineDevice(options);
    const home = folderWith({ "src/main.lua": code });
    const command = ["lua", "write", ID, path.join("src", "main.lua")];
    const result = await runCli(command, { online, env, home });
    return { ...result, online };
  };
  const FILE = path.join("src", "main.lua");

  test("saves the file and starts it", async () => {
    const code = "-- 日本語\ncount = (count or 0) + 1\n";
    const { stdout, stderr, code: exit, online } = await write(code);
    expect([stdout, stderr, exit]).toEqual([
      `${FILE} is saved on ${ID} and runs.\n`,
      "",
      0,
    ]);
    expect(online.storage.get("PLUA")?.toString()).toBe(code);
    // It has been started once, and nothing is left of the one before.
    const input = "return count";
    const count = await runCli(["lua", "repl", ID], { online, env, input });
    expect(count.stdout).toBe("1\n");
    expect(online.connections[0].resets).toBe(false);
  });

  test.each(["7.0.0", "7.1.0"])("with obnizOS %s", async (firmware) => {
    const { stdout, stderr, online } = await write("x = 1", { firmware });
    expect(stderr).toBe("");
    expect(stdout).toBe(`${FILE} is saved on ${ID} and runs.\n`);
    expect(online.storage.get("PLUA")?.toString()).toBe("x = 1");
  });

  test("takes the place of the one before", async () => {
    const files = { PLUA: "old = true", "DATA.TXT": "stays" };
    const { online } = await write("new = true", { files });
    const input = "return old, new";
    const names = await runCli(["lua", "repl", ID], { online, env, input });
    expect(names.stdout).toBe("nil\ttrue\n");
    expect([...online.storage.keys()].sort()).toEqual(["DATA.TXT", "PLUA"]);
  });

  test.each([
    ["\nx = = 1", "main.lua:2: unexpected symbol near '='"],
    ["\n\nnothing()", "main.lua:3: attempt to call a nil value"],
  ])("%j does not run", async (code, message) => {
    const { stdout, stderr, code: exit } = await write(code);
    expect(stderr).toContain(
      `error: main.lua is saved, but it does not run. ${message}`,
    );
    expect([stdout, exit]).toEqual(["", 1]);
  });

  test("an error in a function that obnizOS calls later", async () => {
    const { code, stderr } = await write(
      "\nfunction on_online_loop()\n  nothing.here = 1\nend",
    );
    expect(stderr).toBe(
      "error: main.lua is saved, but it does not run. main.lua:3: attempt to index a nil value (global 'nothing')\n",
    );
    expect(code).toBe(1);
  });

  test.each([
    ["whose loop fails", "function on_online_loop() nothing.here = 1 end"],
    ["that holds back answers", "function on_upstream() return 0 end"],
  ])("takes the place of Lua %s", async (_, PLUA) => {
    const code = "count = 0\nfunction on_online_loop() count = count + 1 end";
    const { online, ...result } = await write(code, { files: { PLUA } });
    expect(result).toMatchObject({ code: 0, stderr: "" });
    const input = "return count > 5";
    const { stdout } = await runCli(["lua", "repl", ID], {
      online,
      env,
      input,
    });
    expect(stdout).toBe("true\n");
  });

  test("--json", async () => {
    const online = await onlineDevice();
    const home = folderWith({ "main.lua": "x = 1" });
    const command = ["lua", "write", ID, "main.lua", "--json"];
    const { stdout } = await runCli(command, { online, env, home });
    expect(JSON.parse(stdout)).toEqual({ id: ID, file: "main.lua", size: 5 });
  });

  test("the storage is full, or there is none", async () => {
    const large = Buffer.alloc(9000, "-");
    const full = await write(large, { space: 8192 });
    expect(full.stderr).toBe("error: Storage full\n");
    expect(full.code).toBe(1);

    // obnizOS 7 does not report it.
    const silent = await write(large, {
      firmware: "7.1.0",
      answers: {
        "Storage Save": () => undefined,
        "Storage Read": () => ({ storage: { read: [0x2d] } }),
      },
    });
    expect(silent.stderr).toBe(
      `error: ${ID} has not saved ${FILE} completely. Its storage may be full.\n`,
    );
    expect(silent.code).toBe(1);

    const none = await write("x = 1", { hardware: "encored" });
    expect(none.stderr).toBe(`error: ${ID} (encored) has no storage.\n`);
    expect(none.code).toBe(1);
  });

  test("a file that does not exist", async () => {
    const online = await onlineDevice();
    const command = ["lua", "write", ID, "missing.lua"];
    const { code, stderr } = await runCli(command, { online, env });
    expect(stderr).toBe("error: <file>: missing.lua does not exist\n");
    expect(code).toBe(2);
    expect(online.connections).toEqual([]);
  });
});

describe.concurrent("the files of a device", () => {
  const FILES = {
    PLUA: "x = 1",
    KVS: "LTS1",
    "DATA.TXT": "日本",
    "ALL.BIN": Array.from({ length: 256 }, (_, i) => i),
  };

  test("storage list", async () => {
    const online = await onlineDevice({ files: FILES, space: 40960 });
    const list = async (...args: string[]) =>
      await runCli(["storage", "list", ID, ...args], { online, env });
    const { code, stdout, stderr } = await list();
    expect([stdout, stderr, code]).toEqual([
      "NAME      BYTES\nPLUA      5\nKVS       4\nDATA.TXT  6\nALL.BIN   256\n",
      "24576 of 40960 bytes are free.\n",
      0,
    ]);
    const json = JSON.parse((await list("--json")).stdout);
    expect(json).toMatchObject({ id: ID, total: 40960, free: 24576 });
    expect(json.files[2]).toEqual({ name: "DATA.TXT", size: 6 });
  });

  test("storage pull copies all of them", async () => {
    const online = await onlineDevice({ files: FILES });
    const home = folderWith({
      "copy/data.txt": "old",
      "copy/other.txt": "stays",
    });
    const command = ["storage", "pull", ID, "copy"];
    const { code, stdout, stderr } = await runCli(command, {
      online,
      env,
      home,
    });
    expect([stdout, stderr, code]).toEqual([
      "NAME      BYTES\nPLUA      5\nKVS       4\nDATA.TXT  6\nALL.BIN   256\n",
      "",
      0,
    ]);
    const files = read(home, "copy");
    // The name in the folder stays as it is.
    expect(Object.keys(files).sort()).toEqual([
      "ALL.BIN",
      "KVS",
      "PLUA",
      "data.txt",
      "other.txt",
    ]);
    expect(files["data.txt"].toString()).toBe("日本");
    expect([...files["ALL.BIN"]]).toEqual(FILES["ALL.BIN"]);
    expect(online.storage.size).toBe(4);
  });

  test("storage pull makes the folder", async () => {
    const online = await onlineDevice({ files: { "A.TXT": "a", "B.TXT": "" } });
    const home = temporaryDir();
    const command = ["storage", "pull", ID, "a/b", "--json"];
    const { stdout } = await runCli(command, { online, env, home });
    expect(JSON.parse(stdout)).toEqual({
      id: ID,
      folder: "a/b",
      files: [
        { name: "A.TXT", size: 1 },
        { name: "B.TXT", size: 0 },
      ],
    });
    expect(Object.keys(read(home, "a/b"))).toEqual(["A.TXT", "B.TXT"]);

    const empty = await runCli(command.slice(0, -1), {
      online: await onlineDevice(),
      env,
      home,
    });
    expect([empty.stdout, empty.stderr]).toEqual(["", `${ID} has no files.\n`]);
  });

  test("a device cannot write anywhere else on this computer", async () => {
    const online = await onlineDevice({ files: { "../../A.TXT": "bad" } });
    const home = folderWith({ "a/b/c.txt": "" });
    const command = ["storage", "pull", ID, "a/b"];
    const { code, stderr } = await runCli(command, { online, env, home });
    expect(stderr).toContain("Wrong name of a file");
    expect(code).toBe(1);
    expect(fs.readdirSync(home)).toEqual(["a"]);
  });

  const push = async (
    files: Record<string, string | Buffer>,
    options: Options = {},
    ...args: string[]
  ) => {
    const online = await onlineDevice(options);
    const home = folderWith(
      Object.fromEntries(
        Object.entries(files).map(([name, content]) => [
          `new/${name}`,
          content,
        ]),
      ),
    );
    const command = ["storage", "push", ID, "new", "--yes", ...args];
    return { ...(await runCli(command, { online, env, home })), online };
  };
  const saved = (online: Online) =>
    online.connections.flatMap(({ received }) =>
      received
        .filter(([name]) => name === "Storage Save")
        .map(([, length, ...rest]) =>
          Buffer.from(rest.slice(0, length)).toString(),
        ),
    );

  test("storage push makes them the same as in the folder", async () => {
    const { stdout, stderr, code, online } = await push(
      {
        "data.txt": "日本",
        "All.bin": Buffer.alloc(256),
        "new.csv": "1,2",
        ".DS_Store": "?",
      },
      { files: { ...FILES, "OLD.TXT": "", "OLDER.TXT": "1" } },
    );
    expect([stdout, stderr, code]).toEqual([
      `written    ALL.BIN
written    NEW.CSV
deleted    OLD.TXT
deleted    OLDER.TXT
unchanged  DATA.TXT
kept       PLUA
kept       KVS
`,
      "",
      0,
    ]);
    expect(Object.fromEntries(online.storage)).toEqual({
      PLUA: Buffer.from("x = 1"),
      KVS: Buffer.from("LTS1"),
      "DATA.TXT": Buffer.from("日本"),
      "ALL.BIN": Buffer.alloc(256),
      "NEW.CSV": Buffer.from("1,2"),
    });
    // The flash memory wears out, so nothing is written again that is there.
    expect(saved(online)).toEqual(["ALL.BIN", "NEW.CSV"]);
    const names = online.connections[0].received.map(([name]) => name);
    expect(names).not.toContain("Plugin Directive");
  });

  test("storage push starts a new Lua", async () => {
    const files = { plua: "started = 1", kvs: "LTS1" };
    const { stdout, online } = await push(files, { files: { PLUA: "x = 1" } });
    expect(stdout).toBe("written  KVS\nwritten  PLUA\n");
    const input = "return started";
    const lua = await runCli(["lua", "repl", ID], { online, env, input });
    expect(lua.stdout).toBe("1\n");

    const loop = "function on_online_loop() nothing.here = 1 end";
    const repaired = await push(files, { files: { PLUA: loop } });
    expect(repaired).toMatchObject({ code: 0, stderr: "" });

    const broken = await push({ PLUA: "x = = 1" });
    expect(broken.stderr).toBe(
      "error: PLUA is saved, but it does not run. PLUA:1: unexpected symbol near '='\n",
    );
    expect(broken.code).toBe(1);
  });

  test("storage push --json, with an empty folder", async () => {
    const online = await onlineDevice({ files: { "A.TXT": "a" } });
    const home = temporaryDir();
    fs.mkdirSync(path.join(home, "empty"));
    const command = ["storage", "push", ID, "empty", "--yes", "--json"];
    const { stdout } = await runCli(command, { online, env, home });
    expect(JSON.parse(stdout)).toEqual({
      id: ID,
      folder: "empty",
      written: [],
      deleted: ["A.TXT"],
      unchanged: [],
      kept: [],
    });
    expect(online.storage.size).toBe(0);
  });

  test.each<[string, Record<string, string>, string]>([
    ["a folder", { "a/b.txt": "" }, "The device has no folders."],
    ["a long name", { "history01.csv": "" }, "names such as DATA_01.CSV"],
    ["a long ending", { "a.json": "" }, "names such as DATA_01.CSV"],
    ["a space", { "a b.txt": "" }, "names such as DATA_01.CSV"],
    ["other letters", { "日本.txt": "" }, "names such as DATA_01.CSV"],
  ])("storage push refuses %s", async (_, files, message) => {
    const { code, stderr, online } = await push({ "ok.txt": "", ...files });
    expect(stderr).toContain(message);
    expect(code).toBe(2);
    expect(online.connections).toEqual([]);
  });

  test("storage push refuses more than there is space for", async () => {
    const files = { "A.TXT": "old", KVS: "LTS1" };
    const large = { "a.txt": "new", "b.txt": Buffer.alloc(4097) };
    const { code, stderr, online } = await push(large, { files, space: 12288 });
    expect(stderr).toBe(
      `error: The files need 16384 bytes, and the storage of ${ID} has only 12288.\n`,
    );
    expect(code).toBe(1);
    expect(online.storage.get("A.TXT")?.toString()).toBe("old");
  });

  test("storage push makes space first", async () => {
    const small = "1";
    const large = Buffer.alloc(8192);
    const { code, stdout } = await push(
      { "A.BIN": large, "B.BIN": small },
      { files: { "A.BIN": small, "B.BIN": [...large] }, space: 12288 },
    );
    expect([stdout, code]).toEqual(["written  A.BIN\nwritten  B.BIN\n", 0]);
  });

  test("storage push without a folder", async () => {
    const online = await onlineDevice();
    const command = ["storage", "push", ID, "missing", "--yes"];
    const { code, stderr } = await runCli(command, { online, env });
    expect(stderr).toBe("error: There is no folder missing.\n");
    expect(code).toBe(2);
  });

  test("storage format erases everything", async () => {
    const online = await onlineDevice({ files: FILES });
    const command = ["storage", "format", ID];
    const asked = await runCli(command, { online, env });
    expect(asked.stderr).toContain("Nobody can answer here: add --yes");
    expect(asked.code).toBe(2);
    expect(online.storage.size).toBe(4);

    const { code, stdout } = await runCli([...command, "--yes"], {
      online,
      env,
    });
    expect([stdout, code]).toEqual([`The storage of ${ID} is empty.\n`, 0]);
    expect(online.storage.size).toBe(0);
  });

  test.each(["list", "pull x", "push . --yes", "format --yes"])(
    "storage %s with a device that cannot do it",
    async (args) => {
      const [verb, ...rest] = args.split(" ");
      const command = ["storage", verb, ID, ...rest];
      const run = async (options: Options) =>
        await runCli(command, { online: await onlineDevice(options), env });

      const old = await run({ firmware: "7.1.0" });
      expect(old.stderr).toBe(
        `error: ${ID} (iekilo1) has obnizOS 7.1.0. This needs 8.0 or later.\n`,
      );
      expect(old.code).toBe(1);

      const none = await run({ hardware: "encored" });
      expect(none.stderr).toBe(`error: ${ID} (encored) has no storage.\n`);
      expect(none.code).toBe(1);

      // Such as an ESP32 that has never been updated over the network.
      const unused = await run({ space: 0 });
      expect(unused.stderr).toBe("error: Storage not mounted\n");
      expect(unused.code).toBe(1);
    },
  );
});
