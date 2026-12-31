import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import {
  deleteFiles,
  formatStorage,
  isFileName,
  listFiles,
  OS_FILES,
  readFile,
  saveFile,
  spaceFor,
  TRANSFER,
} from "../../libs/obnizio/device_files.js";
import { LUA_FILE, startLua, stopLua } from "../../libs/obnizio/lua.js";
import { printTable } from "../common/table.js";
import { defineCommand, option } from "../define.js";
import { deviceArgument, oneDeviceArgument, tokenOption } from "../options.js";
import { GROUP, useDevice } from "./use_device.js";

export const StorageListCommand = defineCommand({
  name: "storage list",
  summary: "List the files of a device",
  description: `Lists the files in the storage of a device. PLUA is the Lua that is saved there, and KVS has the values that it has saved with storage.kvsSave().`,
  group: GROUP,
  options: { ...deviceArgument, ...tokenOption },
  async run(args) {
    const { sizes, total, free } = await useDevice(args, listFiles);
    const files = [...sizes].map(([name, size]) => ({ name, size }));
    return { id: args.id, files, total, free };
  },
  show({ files, total, free }) {
    showFiles(files);
    console.error(`${free} of ${total} bytes are free.`);
  },
});

const showFiles = (files: { name: string; size: number }[]) =>
  printTable([
    ["NAME", "BYTES"],
    ...files.map(({ name, size }) => [name, `${size}`]),
  ]);

export const StoragePullCommand = defineCommand({
  name: "storage pull",
  summary: "Copy all files of a device into a folder",
  description: `Copies all files from the storage of a device into a folder. PLUA is the Lua that is saved there, and KVS has the values that it has saved with storage.kvsSave().`,
  group: GROUP,
  options: {
    ...oneDeviceArgument,
    folder: option(
      {
        flags: "<folder>",
        help: "where to put them. Files with the same name are overwritten",
      },
      z.string(),
    ),
    ...tokenOption,
  },
  async run({ folder, ...args }) {
    const files = await useDevice(
      { ...args, seconds: TRANSFER },
      async (obniz) => {
        const { sizes } = await listFiles(obniz);
        const contents = new Map<string, Buffer>();
        for (const name of sizes.keys()) {
          contents.set(name, await readFile(obniz, name));
        }
        return contents;
      },
    );
    fs.mkdirSync(folder, { recursive: true });
    // data.csv in the folder is DATA.CSV on the device.
    const present = new Map(
      fs.readdirSync(folder).map((name) => [name.toUpperCase(), name]),
    );
    for (const [name, content] of files) {
      fs.writeFileSync(path.join(folder, present.get(name) ?? name), content);
    }
    return {
      id: args.id,
      folder,
      files: [...files].map(([name, { length }]) => ({ name, size: length })),
    };
  },
  show({ id, files }) {
    if (files.length === 0) return console.error(`${id} has no files.`);
    showFiles(files);
  },
});

export const StoragePushCommand = defineCommand({
  name: "storage push",
  summary: "Make the files of a device the same as in a folder",
  description: `Makes the files in the storage of a device the same as in a folder: it writes those that are new or different, and deletes those that are not in the folder. Only PLUA, the saved Lua, and KVS, its values, stay when the folder does not have them. A new PLUA is started.

The device has no folders, and names such as DATA_01.CSV: 8 characters, a dot and 3 characters at most, and no difference between small and capital letters.`,
  group: GROUP,
  options: {
    ...deviceArgument,
    folder: option(
      {
        flags: "<folder>",
        help: "the files. Those with a dot at the start are left out",
      },
      z.string(),
    ),
    ...tokenOption,
  },
  question: ({ id, folder }) =>
    `This makes the files of ${id} the same as in ${folder}. Other files on the device are deleted. Continue?`,
  async run({ folder, ...args }) {
    const wanted = readFolder(folder);
    return await useDevice(
      { ...args, seconds: TRANSFER },
      async (obniz, fail) => {
        const { sizes, total } = await listFiles(obniz);
        const others = [...sizes.keys()].filter((name) => !wanted.has(name));
        const kept = others.filter((name) => OS_FILES.includes(name));
        const deleted = others.filter((name) => !kept.includes(name));

        const needed = [
          ...[...wanted.values()].map(({ length }) => length),
          ...kept.map((name) => sizes.get(name)!),
        ].reduce((sum, size) => sum + spaceFor(size), 0);
        if (needed > total) {
          throw new CliError(
            `The files need ${needed} bytes, and the storage of ${obniz.id} has only ${total}.`,
          );
        }

        await deleteFiles(obniz, deleted);
        const written: string[] = [];
        const unchanged: string[] = [];
        // Those that become smaller are first: they make space for the others.
        const growth = ([name, { length }]: [string, Buffer]) =>
          spaceFor(length) - spaceFor(sizes.get(name) ?? 0);
        for (const [name, content] of [...wanted].sort(
          (a, b) => growth(a) - growth(b),
        )) {
          const isSame =
            sizes.get(name) === content.length &&
            content.equals(await readFile(obniz, name));
          (isSame ? unchanged : written).push(name);
          if (isSame) continue;
          if (name === LUA_FILE) await stopLua(obniz);
          await saveFile(obniz, name, content);
        }
        if (written.includes(LUA_FILE)) await startLua(obniz, LUA_FILE, fail);
        return {
          id: args.id,
          folder,
          written: written.sort(),
          deleted,
          unchanged: unchanged.sort(),
          kept,
        };
      },
    );
  },
  show({ id, written, deleted, unchanged, kept }) {
    const rows = Object.entries({ written, deleted, unchanged, kept }).flatMap(
      ([what, names]) => names.map((name) => [what, name]),
    );
    if (rows.length === 0) return console.error(`${id} has no files.`);
    printTable(rows);
  },
});

/** The files under the names that they have on the device. */
function readFolder(folder: string): Map<string, Buffer> {
  if (!fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
    throw new CliError(`There is no folder ${folder}.`, ExitCode.Usage);
  }
  const files = new Map<string, Buffer>();
  for (const name of fs.readdirSync(folder)) {
    if (name.startsWith(".")) continue;
    const file = path.join(folder, name);
    const problem = fs.statSync(file).isDirectory()
      ? "The device has no folders."
      : !isFileName(name)
        ? "The device only takes names such as DATA_01.CSV: 8 characters, a dot and 3 characters at most."
        : files.has(name.toUpperCase())
          ? "The device makes no difference between small and capital letters, so there is another file with this name."
          : undefined;
    if (problem) throw new CliError(`${file}: ${problem}`, ExitCode.Usage);
    files.set(name.toUpperCase(), fs.readFileSync(file));
  }
  return files;
}

export const StorageFormatCommand = defineCommand({
  name: "storage format",
  summary: "Erase all files of a device",
  description: `Erases the storage of a device: all files, the saved Lua and its values. The Lua that is running goes on until the device restarts. The settings of the device, such as its network, stay.`,
  group: GROUP,
  options: { ...deviceArgument, ...tokenOption },
  question: ({ id }) =>
    `This erases all files of ${id}, the saved Lua too. Continue?`,
  async run(args) {
    await useDevice(args, formatStorage);
    return { id: args.id };
  },
  show: ({ id }) => console.log(`The storage of ${id} is empty.`),
});
