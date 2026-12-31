import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import * as library from "../src/index.js";
import { getCacheDir } from "../src/libs/app_data_dir.js";
import { temporaryDir } from "./support/cli.js";

// What programs use that import this package.

let dir: string;
beforeEach(() => {
  dir = temporaryDir();
  library.setAppDataDir(dir);
});
afterEach(() => vi.restoreAllMocks());

describe("the storage", () => {
  const storage = library.getDefaultStorage();
  const file = () => path.join(dir, "storage.json");

  test("keeps values in the folder of the program", () => {
    expect(storage.get("token")).toBeUndefined();
    storage.set("token", "a");
    storage.set("other", "b");
    expect(storage.get("token")).toBe("a");
    storage.set("token", null);
    expect(JSON.parse(fs.readFileSync(file(), "utf8"))).toEqual({ other: "b" });
    expect(fs.readdirSync(dir)).toEqual(["storage.json"]);
    expect(getCacheDir()).toBe(path.join(dir, "temp"));
  });

  test.each(["", "{", "null"])(
    "starts again after a broken file: %j",
    (text) => {
      fs.writeFileSync(file(), text);
      expect(storage.get("token")).toBeUndefined();
      storage.set("token", "a");
      expect(storage.get("token")).toBe("a");
    },
  );
});

describe("execute()", () => {
  test("ignores values that are not set, and names it does not know", async () => {
    const input = { id: null, devicekey: "", config: undefined, other: 1 };
    await expect(library.ConfigCommand.execute(input)).rejects.toMatchObject({
      message: expect.stringContaining("Nothing to configure"),
      exitCode: 2,
    });
  });

  test("accepts the short names of the options", async () => {
    const args: library.ConfigCommandArgs = { c: "missing.json" };
    await expect(library.ConfigCommand.execute(args)).rejects.toThrow(
      "missing.json does not exist",
    );
    await expect(
      library.FlashCreateCommand.execute({ d: "1&2" }),
    ).rejects.toThrow("Use 'os flash' instead");
  });

  test("accepts the values of duplicate that earlier versions accepted", async () => {
    const execute = (duplicate: unknown) =>
      library.ConfigViaWifiCommand.execute({
        config: "missing.json",
        duplicate,
      });
    for (const value of [true, false, "true", "false", undefined]) {
      await expect(execute(value)).rejects.toThrow("missing.json");
    }
    await expect(execute("sometimes")).rejects.toThrow("--duplicate");
  });

  test("gives control back when the signal is aborted", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const file = path.join(dir, "network.json");
    fs.writeFileSync(file, "{}");
    const signal = AbortSignal.abort();
    await library.ConfigViaWifiCommand.execute({ config: file }, signal);
    expect(log).toHaveBeenCalledWith("Aborted.");
  });
});
