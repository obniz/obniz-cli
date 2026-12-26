import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import pkg from "../package.json" with { type: "json" };
import { flags } from "../src/command/define.js";
import { commands } from "../src/command/index.js";
import { buildProgram } from "../src/program.js";
import { runCli, temporaryDir } from "./support/cli.js";

describe("help and version", () => {
  test.concurrent.each([["--version"], ["-v"]])("%s", async (flag) => {
    const { code, stdout } = await runCli([flag]);
    expect([code, stdout]).toEqual([0, `version ${pkg.version}\n`]);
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
    [["os:flash", "--help"]],
    [["help", "os:flash"]],
    [["--help", "os:flash"]],
  ])("the options of a command: %j", async (args) => {
    const { code, stdout } = await runCli(args);
    expect(code).toBe(0);
    expect(stdout).toContain("-h, --hardware <name>");
    expect(stdout).toContain("--token <token>");
    expect(stdout).not.toContain("--obniz_id");
  });
});

test("every option of every command reaches the command under its own name", () => {
  const program = buildProgram();
  for (const command of commands) {
    const known = program.commands
      .find((c) => c.name() === command.name)
      ?.options.map((o) => o.attributeName());
    for (const [name, schema] of Object.entries(command.options)) {
      expect(flags.get(schema), `${command.name} ${name}`).toBeDefined();
      expect(known, command.name).toContain(name);
    }
  }
});

test("an option that is not given is not an error", () => {
  const required = commands.flatMap(({ name, options }) => {
    const { error } = z.object(options).safeParse({});
    return error?.issues.map((issue) => `${name} --${issue.path}`) ?? [];
  });
  expect(required).toEqual(["operation:info --operation"]);
});

describe("a wrong call ends with 2 and says what is wrong on stderr", () => {
  test.concurrent.each([
    [["nonsense"], "unknown command 'nonsense'"],
    [["os:flsh"], "Did you mean os:flash?"],
    [["os:list", "--nope"], "unknown option '--nope'"],
    [["os:list", "extra"], "too many arguments"],
    [["os:list", "--hardware"], "argument missing"],
    [["os:flash", "--baud", "fast"], "--baud: must be a number"],
    [["os:flash", "--config", ""], "--config: must not be empty"],
    [["os:flash", "-c", "missing.json"], "missing.json does not exist"],
    [["os:flash", "-d", "00000000"], "Invalid devicekey format"],
    [["os:flash", "--operation", "a"], "both param of operation and"],
    [["os:config"], "Nothing to configure"],
    [["os:config-via-wifi"], "--config"],
    [["os:config-via-wifi", "--duplicate", "x"], "must be true or false"],
    [["os:flash-create", "-i", "1234-5678"], "Use os:flash instead"],
    [["os:flash-create", "-d", "1&2"], "Use os:flash instead"],
    [["operation:info"], "--operation: is required"],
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
    [["os:config", "-c=missing.json"]],
    [["os:config", "--config=missing.json"]],
    [["--config", "missing.json", "os:config"]],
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
