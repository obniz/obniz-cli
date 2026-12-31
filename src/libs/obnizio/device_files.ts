import type Obniz from "obniz";
import { CliError } from "../../errors.js";
import { callLua, LUA_FILE } from "./lua.js";

/**
 * The files of obnizOS itself: the saved Lua, and the values that Lua has saved with
 * storage.kvsSave().
 */
export const OS_FILES = [LUA_FILE, "KVS"];

/** A file takes whole blocks of this many bytes. */
const BLOCK = 4096;

export const spaceFor = (size: number) => Math.ceil(size / BLOCK) * BLOCK;

/** Seconds for all files together. The network of the device may be slow. */
export const TRANSFER = 600;

/** The device has names such as DATA_01.CSV, always in capital letters, and no folders. */
export const isFileName = (name: string) =>
  /^[\w!#$%&'()@^`{}~-]{1,8}(\.[\w!#$%&'()@^`{}~-]{1,3})?$/.test(name);

function storageOf(obniz: Obniz) {
  if (!obniz.storage) {
    throw new CliError(`${obniz.id} (${obniz.hw}) has no storage.`);
  }
  // By default, it gives up a file after 30 seconds.
  obniz.storage.timeout = TRANSFER * 1000;
  return obniz.storage;
}

export async function readFile(obniz: Obniz, name: string): Promise<Buffer> {
  // Before version 8, obnizOS does not find the file without a zero at the end, and does not answer.
  const end = Number.parseInt(obniz.firmware_ver ?? "") < 8 ? "\0" : "";
  return Buffer.from(await storageOf(obniz).readWait(name + end));
}

export async function saveFile(
  obniz: Obniz,
  name: string,
  content: Buffer,
): Promise<void> {
  storageOf(obniz).save(name, [...content]);
  // obniz.js does not tell when it is saved. The device reports a failure before it answers this.
  await obniz.pingWait();
}

/** The words of the device for what obniz.js only reports as a number. */
export function explainFailure(message: string): string {
  const [, number] = message.match(/moduleNo=17,.* returned=(\d+)/) ?? [];
  return (
    { "19": "Storage not mounted", "28": "Storage full" }[number] ?? message
  );
}

/** The size of every file, and of the storage: for all files together, and what is left. */
export async function listFiles(
  obniz: Obniz,
): Promise<{ sizes: Map<string, number>; total: number; free: number }> {
  const answer = await callStorage(
    obniz,
    "fileList",
    `local info, _, message = storage.info()
    if not info then error(message, 0) end
    local lines = { info.total, info.free }
    for _, file in ipairs(storage.fileList()) do
      lines[#lines + 1] = file.name .. "/" .. file.size
    end
    return table.concat(lines, "\\n")`,
  );
  const [total, free, ...lines] = answer.split("\n");
  const sizes = new Map(
    lines.map((line) => {
      const [name, size] = line.split("/");
      // It becomes the name of a file on this computer.
      if (!isFileName(name))
        throw new CliError(`Wrong name of a file: ${line}`);
      return [name, Number(size)];
    }),
  );
  return { sizes, total: Number(total), free: Number(free) };
}

export async function deleteFiles(
  obniz: Obniz,
  names: string[],
): Promise<void> {
  if (names.length === 0) return;
  await callStorage(
    obniz,
    "fileDelete",
    `for name in ("${names.join("/")}"):gmatch("[^/]+") do
      local code, message = storage.fileDelete(name)
      if code ~= 0 then error(name .. ": " .. message, 0) end
    end`,
  );
}

/** Erases all files. */
export async function formatStorage(obniz: Obniz): Promise<void> {
  await callStorage(
    obniz,
    "format",
    `local code, message = storage.format()
    if code ~= 0 then error(message, 0) end`,
  );
}

/** Runs Lua that needs this function of `storage`. */
async function callStorage(obniz: Obniz, name: string, code: string) {
  storageOf(obniz);
  const isMissing = `if not storage.${name} then return "missing" end\n`;
  const answer = await callLua(obniz, isMissing + code);
  if (answer === "missing") {
    throw new CliError(
      `${obniz.id} (${obniz.hw}) has obnizOS ${obniz.firmware_ver}. This needs 8.0 or later.`,
    );
  }
  return answer;
}
