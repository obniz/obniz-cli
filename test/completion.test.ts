import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { CLI, runCli, temporaryDir } from "./support/cli.js";

// What the Tab key offers.

const complete = async (line: string) => {
  const { code, stdout } = await runCli(["completion", "bash", line]);
  expect(code).toBe(0);
  return stdout.split("\n").slice(0, -1);
};

const names = async (line: string) =>
  (await complete(line)).map((found) => found.split("\t")[0]);

describe.concurrent("completion", () => {
  test("has every command", async () => {
    const all = await names("obniz ");
    expect(all).toEqual(
      expect.arrayContaining(["device", "run", "os", "completion"]),
    );
    expect(new Set(all).size).toBe(all.length);
    expect(await complete("obniz storage ")).toEqual([
      "list\tList the files of a device",
      "pull\tCopy all files of a device into a folder",
      "push\tMake the files of a device the same as in a folder",
      "format\tErase all files of a device",
    ]);
    // What one word of two can become.
    expect(await complete("obniz ap")).toEqual([
      "app\tinstall, config, uninstall",
      "api\tquery, mutate",
    ]);
  });

  test.each([
    ["obniz device list --o", ["--online", "--offline"]],
    ["obniz os flash --port x -c y --ver", ["--version"]],
    ["obniz device list --status ", ["active", "inactive"]],
    ["obniz device list --status in", ["inactive"]],
    ["obniz io write 1234-5678 3 ", ["on", "off"]],
    ["obniz io write --token x - 3 of", ["off"]],
    ["obniz completion ", ["bash", "zsh", "powershell"]],
    // Options that only earlier versions had are not offered.
    ["obniz os flash --obniz", []],
    // File names, which the shell knows.
    ["obniz run 1234-5678 ", []],
    ["obniz storage push 1234-5678 ", []],
    ["obniz os flash --config ", []],
    ["obniz nothing ", []],
  ])("%s", async (line, expected) => {
    expect(await names(line)).toEqual(expected);
  });

  test("has the options where no file name can come", async () => {
    const options = await names("obniz device get ");
    expect(options).toEqual(["--token", "--json", "--debug", "--help"]);
    expect(await names("obniz device get 1234-5678 ")).toEqual(options);
    expect(await names("obniz run 1234-5678 main.js ")).toContain("--timeout");
  });

  test("knows only some shells", async () => {
    const { code, stderr } = await runCli(["completion", "fish"]);
    expect(stderr).toBe(
      "error: <bash|zsh|powershell>: must be bash, zsh or powershell\n",
    );
    expect(code).toBe(2);
  });
});

/** Runs a script in a shell that finds this CLI as "obniz". */
function runIn(shell: string, args: string[], script: string) {
  const dir = temporaryDir();
  const command = `"${process.execPath}" "${CLI}"`;
  fs.writeFileSync(path.join(dir, "obniz"), `#!/bin/sh\n${command} "$@"\n`, {
    mode: 0o755,
  });
  // As npm does it. On Windows, PowerShell takes this one.
  fs.writeFileSync(
    path.join(dir, "obniz.ps1"),
    `if ($MyInvocation.ExpectingInput) { $input | & ${command} $args } else { & ${command} $args }\n`,
  );
  const { stdout, stderr } = spawnSync(shell, [...args, script], {
    encoding: "utf8",
    env: {
      ...process.env,
      NODE_USE_SYSTEM_CA: undefined,
      PATH: `${dir}${path.delimiter}${process.env.PATH}`,
    },
  });
  expect(stderr).toBe("");
  return stdout.trimEnd().split(/\r?\n/);
}

const has = (shell: string, ...args: string[]) =>
  spawnSync(shell, args).status === 0;

test.skipIf(process.platform === "win32" || !has("bash", "--version"))(
  "bash",
  () => {
    const script = `
      eval "$(obniz completion bash)"
      complete -p obniz-cli
      COMP_WORDS=(obniz storage pu) COMP_CWORD=2
      _obniz obniz pu storage
      echo "\${COMPREPLY[*]}"
      COMP_WORDS=(obniz run 1234-5678 "") COMP_CWORD=3
      _obniz obniz "" 1234-5678
      echo "\${#COMPREPLY[@]}"`;
    expect(runIn("bash", ["--norc", "-c"], script)).toEqual([
      "complete -o default -F _obniz obniz-cli",
      "pull push",
      "0",
    ]);
  },
);

test.skipIf(!has("zsh", "--version"))("zsh", () => {
  // Stand-ins for what is only there while a key is handled.
  const script = `
    compdef() { print -r -- "$*" }
    _describe() { print -rl -- "\${(@P)2}" }
    _files() { print "file names" }
    eval "$(obniz completion zsh)"
    words=(obniz storage pu) CURRENT=3 PREFIX=pu; _obniz
    words=(obniz run 1234-5678 "") CURRENT=4 PREFIX=; _obniz`;
  expect(runIn("zsh", ["-f", "-c"], script)).toEqual([
    "_obniz obniz obniz-cli",
    "pull:Copy all files of a device into a folder",
    "push:Make the files of a device the same as in a folder",
    "file names",
  ]);
});

const POWERSHELL = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command"];

const inPowerShell = test
  .skipIf(process.platform !== "win32" && !has("pwsh", "--version"))
  .each(process.platform === "win32" ? ["pwsh", "powershell"] : ["pwsh"]);

inPowerShell(
  "%s",
  (shell) => {
    const script = `
      obniz completion powershell | Out-String | Invoke-Expression
      foreach ($line in 'obniz storage pu', 'cd .; obniz os flash --ver', 'obniz io write 1234-5678 3 ') {
        foreach ($match in (TabExpansion2 $line $line.Length).CompletionMatches) {
          "$($match.CompletionText): $($match.ToolTip)"
        }
      }`;
    expect(runIn(shell, POWERSHELL, script)).toEqual([
      "pull: Copy all files of a device into a folder",
      "push: Make the files of a device the same as in a folder",
      "--version: version of obnizOS (default: the latest)",
      "on: what the pin is from now on",
      "off: what the pin is from now on",
    ]);
  },
  30_000,
);

// There, a comma makes a list of its own, which arrives with spaces.
inPowerShell(
  "%s passes several devices on",
  (shell) => {
    const script = `
      foreach ($shown in (obniz device get 1234-5678,1111 2>&1 | Out-String), ('1234-5678', '2222' | obniz device get - 2>&1 | Out-String)) {
        [regex]::Match($shown, '\\w+ must look like 1234-5678').Value
      }`;
    expect(runIn(shell, POWERSHELL, script)).toEqual([
      "1111 must look like 1234-5678",
      "2222 must look like 1234-5678",
    ]);
  },
  30_000,
);
