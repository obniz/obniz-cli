import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import pkg from "../package.json" with { type: "json" };
import codexPlugin from "../skills/.codex-plugin/plugin.json" with { type: "json" };
import { flags, isArgument } from "../src/command/define.js";
import { commands } from "../src/command/index.js";
import { buildProgram } from "../src/program.js";
import { runCli, temporaryDir } from "./support/cli.js";

describe("help and version", () => {
  test.concurrent.each([["--version"], ["-v"]])("%s", async (flag) => {
    const { code, stdout } = await runCli([flag]);
    expect([code, stdout]).toEqual([0, `version ${pkg.version}\n`]);
  });

  test("the plugin for Codex has the same version", () => {
    expect(codexPlugin.version).toBe(pkg.version);
  });

  test.concurrent.each([[[]], [["--help"]], [["-h"]], [["help"]]])(
    "the list of commands: %j",
    async (args) => {
      const { code, stdout } = await runCli(args);
      expect(code).toBe(0);
      for (const { name } of commands) expect(stdout).toContain(`  ${name}`);
    },
  );

  test.concurrent.each([
    [["os", "flash", "--help"]],
    [["help", "os", "flash"]],
    [["--help", "os", "flash"]],
  ])("the options of a command: %j", async (args) => {
    const { code, stdout } = await runCli(args);
    expect(code).toBe(0);
    expect(stdout).toContain("-h, --hardware <name>");
    expect(stdout).toContain("--token <token>");
    expect(stdout).not.toContain("--obniz_id");
  });

  test.concurrent.each([[["run", "--help"]], [["help", "run"]]])(
    "a command with one word: %j",
    async (args) => {
      const { code, stdout } = await runCli(args);
      expect(stdout).toContain("Usage: obniz run [options] <obnizID> <file>");
      expect(code).toBe(0);
    },
  );

  test.concurrent.each([
    [["device", "--help"], 0],
    [["device"], 2],
  ])("the commands for one thing: %j", async (args, expected) => {
    const { code, stdout, stderr } = await runCli(args);
    expect(stdout + stderr).toContain("  device list ");
    expect(stdout + stderr).not.toContain("  os flash ");
    expect(code).toBe(expected);
  });
});

test("every option of every command reaches the command under its own name", () => {
  const program = buildProgram();
  for (const { name, options } of commands) {
    const known = name
      .split(" ")
      .reduce((parent, word) => {
        const found = parent.commands.find((c) => c.name() === word);
        if (!found) throw new Error(`There is no ${name}`);
        return found;
      }, program)
      .options.map((o) => o.attributeName());
    for (const [key, schema] of Object.entries(options)) {
      const flag = flags.get(schema);
      if (!flag) throw new Error(`${key} of ${name} has no flag`);
      if (!isArgument(flag)) expect(known, name).toContain(key);
    }
  }
});

test("the help says of every option that it is required", () => {
  for (const { name, options } of commands) {
    const { error } = z.object(options).safeParse({});
    for (const { path } of error?.issues ?? []) {
      const flag = flags.get(options[String(path[0])]);
      if (flag && isArgument(flag)) expect(flag.flags, name).toMatch(/^</);
      else expect(flag?.help, name).toContain("(required)");
    }
  }
});

describe("a wrong call ends with 2 and says what is wrong on stderr", () => {
  test.concurrent.each([
    [["nonsense"], "unknown command 'nonsense'"],
    [["devise", "list"], "Did you mean device?"],
    [["os", "flsh"], "Did you mean flash?"],
    [["os", "list", "--nope"], "unknown option '--nope'"],
    [["os", "list", "extra"], "too many arguments"],
    [["os", "list", "--hardware"], "argument missing"],
    [["device", "get"], "missing required argument 'obnizID'"],
    [["device", "get", "1234-56789"], "<obnizID>: must look like 1234-5678"],
    [["device", "get", ""], "<obnizID>: must not be empty"],
    [["device", "list", "--online", "--offline"], "not both"],
    [["device", "update", "1234-5678"], "Nothing to change"],
    [["device", "update", "1234-5678", "--ping-interval", "99"], "1 to 30"],
    [["device", "update", "1234-5678", "--metadata", "a"], "like key=value"],
    [["device", "ota", "1234-5678"], "add --yes to do it"],
    [["app", "config", "1234-5678"], "Nothing to change"],
    [["app", "uninstall", "1234-5678"], "add --yes to do it"],
    [["run", "1234-5678"], "missing required argument 'file'"],
    [["run", "1234-5678", "a.mjs", "--timeout", "0"], "--timeout: "],
    [["io", "write", "1234-5678", "0", "1"], "<on|off>: must be on or off"],
    [["io", "read", "1234-5678", "io0"], "<pin>: must be the number of a pin"],
    [["pwm", "write", "1234-5678", "0", "101"], "<duty>: "],
    [["i2c", "read", "1234-5678", "0x80", "1"], "<address>: "],
    [["i2c", "read", "1234-5678", "0x68", "1"], "--sda: must be the number"],
    [["i2c", "write", "1234-5678", "0x68", "256"], "<bytes...>: "],
    [["display", "print", "1234-5678", "あ"], "<text>: must be ASCII"],
    [["api", "query", "@missing.graphql"], "missing.graphql cannot be read"],
    [["api", "query", "{ user { id } }", "--variables", "{"], "not valid JSON"],
    [["operation", "show"], "Give the name of the operation"],
    [["os", "erase", "-p", "AUTO"], "add --yes to do it"],
    [["os:flash", "--baud", "fast"], "--baud: must be a number"],
    [["os:flash", "--config", ""], "--config: must not be empty"],
    [["os:flash", "-c", "missing.json"], "missing.json does not exist"],
    [["os:flash", "-d", "00000000"], "Invalid devicekey format"],
    [["os:flash", "--operation", "a"], "both param of operation and"],
    [["os:config"], "Nothing to configure"],
    [["os:config-via-wifi"], "--config"],
    [["os:config-via-wifi", "--duplicate", "x"], "must be true or false"],
    [["os:flash", "--id", "abc"], "--id: must look like 1234-5678"],
    [["os:flash-create", "-i", "1234-5678"], "Use 'os flash' instead"],
    [["os:flash-create", "-d", "1&2"], "Use 'os flash' instead"],
  ])("%j", async (args, message) => {
    const { code, stdout, stderr } = await runCli(args);
    expect(stderr).toContain(message);
    expect([code, stdout]).toEqual([2, ""]);
  });

  test.concurrent.each([
    ["{", "not valid JSON"],
    ["null", "does not contain a JSON object"],
    ["[]", "does not contain a JSON object"],
  ])("a config file with %s", async (content, message) => {
    const file = path.join(temporaryDir(), "wifi.json");
    fs.writeFileSync(file, content);
    const { code, stderr } = await runCli(["os:config", "-c", file]);
    expect(stderr).toContain(message);
    expect(code).toBe(2);
  });
});

describe("spellings of earlier versions", () => {
  test.concurrent.each([
    ["signin", "auth login"],
    ["signout", "auth logout"],
    ["user:info", "auth status"],
    ["os:flash-create", "os flash-create"],
    ["os:flash", "os flash"],
    ["os:config", "os config"],
    ["os:config-via-wifi", "os config-via-wifi"],
    ["os:erase", "os erase"],
    ["os:list", "os list"],
    ["os:log", "os monitor"],
    ["os:ports", "os ports"],
    ["operation:list", "operation list"],
    ["operation:info", "operation show"],
  ])("%s is %s", async (former, name) => {
    const { code, stdout } = await runCli([former, "--help"]);
    expect(stdout).toContain(`Usage: obniz ${name} [options]`);
    expect(code).toBe(0);
  });

  test.concurrent.each([
    [["os:config", "-c=missing.json"]],
    [["os:config", "--config=missing.json"]],
    [["--config", "missing.json", "os:config"]],
    [["--config", "missing.json", "os", "config"]],
    [["os:config", "--debugserial", "-c", "missing.json"]],
  ])("%j", async (args) => {
    const { code, stderr } = await runCli(args);
    expect(stderr).toContain("missing.json does not exist");
    expect(code).toBe(2);
  });
});

test("--debug adds where the error comes from", async () => {
  const args = ["os:config", "-c", "missing.json"];
  expect((await runCli(args)).stderr).not.toContain("    at ");
  expect((await runCli([...args, "--debug"])).stderr).toContain("    at ");
});
