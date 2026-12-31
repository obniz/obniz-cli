import type Obniz from "obniz";
import { CliError, ExitCode } from "../../errors.js";
import { wait } from "../wait.js";

/** The saved Lua, as a file in the storage of the device. */
export const LUA_FILE = "PLUA";

/**
 * Runs Lua on the device and returns its result, a text. It has the same global variables as the Lua
 * that is saved there.
 */
export async function callLua(
  obniz: Obniz,
  code: string,
  seconds = 30,
): Promise<string> {
  if (!canCall(obniz)) {
    throw new CliError(
      `${obniz.id} (${obniz.hw}) has obnizOS ${obniz.firmware_ver}. This needs 7.1 or later.`,
    );
  }
  try {
    return await obniz.plugin!.callWait(code, seconds * 1000);
  } catch (error) {
    if (!/timed out$/.test((error as Error).message)) throw error;
    throw new CliError(
      `${obniz.id} has not finished within ${seconds} seconds. It may still be at work.`,
      ExitCode.Timeout,
    );
  }
}

const canCall = ({ plugin, firmware_ver }: Obniz) =>
  plugin && Number.parseFloat(firmware_ver ?? "") >= 7.1;

/**
 * Stops what the Lua on the device does by itself. Otherwise its errors would look like those of the
 * Lua that takes its place, and its on_upstream() can hold back what the device answers.
 */
export async function stopLua(obniz: Obniz): Promise<void> {
  // Older versions do not send these errors.
  if (!canCall(obniz)) return;
  // It is replaced anyway, for example when it has no memory left for this.
  await callLua(obniz, "on_online_loop, on_upstream = nil").catch(() => {});
}

/** Starts the saved Lua again, and fails when it does not run. `file` is where it comes from. */
export async function startLua(
  obniz: Obniz,
  file: string,
  fail: (error: Error) => void,
): Promise<void> {
  const failed = ({ message }: { message: string }) => {
    const text = message
      .replace(/^Error: /, "")
      // plugin:3: ..., and before obnizOS 8 [string "first line of the code"]:3: ...
      .replace(/^(plugin|\[string ".*?"\]):/, `${file}:`);
    fail(new CliError(`${file} is saved, but it does not run. ${text}`));
  };
  // Until obnizOS 7.0 the device only says that there is an error, and not which.
  obniz.onerror = (_, error) => failed(error);
  if (obniz.plugin) obniz.plugin.onError = failed;
  obniz.plugin?.reloadLua();
  await obniz.pingWait();
  // on_online_loop() and the like are called only now.
  await wait(1000);
}

interface Evaluation {
  /** The code goes on in the next line. */
  isIncomplete: boolean;
  /** What print() and os.log() have written. */
  printed: string;
  /** The values as text. */
  result: string;
  error: string;
}

/** Runs one input of the interactive mode, in the way of the interpreter "lua". */
export async function evaluate(
  obniz: Obniz,
  code: string,
  seconds: number,
): Promise<Evaluation> {
  const answer = await callLua(
    obniz,
    `local code = ${quote(code)}\n${EVALUATE}`,
    seconds,
  );
  const [kind, printed, text] = answer.split("\0");
  return {
    isIncomplete: kind === "more",
    printed,
    result: kind === "result" ? text : "",
    error: kind === "result" ? "" : text,
  };
}

/** As a text in Lua code. */
function quote(text: string): string {
  let level = "";
  while (text.includes(`]${level}`)) level += "=";
  return `[${level}[\n${text}]${level}]`;
}

/**
 * Runs `code` and returns three texts: whether it worked, what it has printed, and its values. The
 * device itself would only return a text or a number, and print to its serial port.
 */
const EVALUATE = String.raw`
local run, mistake = load("return " .. code, "=stdin")
if not run then run, mistake = load(code, "=stdin") end
if not run then
  return (mistake:find("<eof>$") and "more" or "error") .. "\0\0" .. mistake
end

local function quote(text)
  local special = utf8.len(text) and '[%c"\\]' or '[%c"\\\128-\255]'
  return '"' .. text:gsub(special, function(c)
    return c == "\n" and "\\n" or c:find("%p") and "\\" .. c or ("\\x%02X"):format(c:byte())
  end) .. '"'
end

-- Large tables would not fit into the memory.
local left, open = 200, {}
local function show(value, indent)
  left = left - 1
  if type(value) == "string" then return quote(value) end
  if type(value) ~= "table" then return tostring(value) end
  if open[value] or #indent == 8 then return "{...}" end
  open[value] = true
  local list, named, inner = {}, {}, indent .. "  "
  for i, item in ipairs(value) do
    if left <= 0 then break end
    list[i] = show(item, inner)
  end
  for key, item in pairs(value) do
    if left <= 0 then break end
    if not (math.type(key) == "integer" and key > 0 and key <= #value) then
      local isName = type(key) == "string" and key:find("^[%a_][%w_]*$")
      key = isName and key or "[" .. show(key, inner) .. "]"
      named[#named + 1] = key .. " = " .. show(item, inner)
    end
  end
  table.sort(named)
  table.move(named, 1, #named, #list + 1, list)
  if left <= 0 then list[#list + 1] = "..." end
  open[value] = nil
  if #list == 0 then return "{}" end
  local line = "{ " .. table.concat(list, ", ") .. " }"
  if #indent + #line < 80 and not line:find("\n") then return line end
  return "{\n" .. inner .. table.concat(list, ",\n" .. inner) .. "\n" .. indent .. "}"
end

local function text(value)
  if type(value) ~= "string" then return tostring(value) end
  local isText = utf8.len(value) and not value:gsub("[\r\n\t]", ""):find("%c")
  return isText and value or quote(value)
end

local lines = {}
local function also(original)
  return function(...)
    local ok, mistake = pcall(original, ...)
    if not ok then error(mistake, 2) end
    local line = table.pack(...)
    for i = 1, line.n do line[i] = text(line[i]) end
    if #lines == 500 then lines[501] = "..." end
    if #lines < 500 then lines[#lines + 1] = table.concat(line, "\t") end
  end
end
local print_, log_ = print, os.log
local printAlso, logAlso = also(print_), also(log_)
print, os.log = printAlso, logAlso
local values = table.pack(pcall(run))
if print == printAlso then print = print_ end
if os.log == logAlso then os.log = log_ end

for i = 2, values.n do
  local value = values[i]
  values[i] = type(value) == "table" and show(value, "") or text(value)
end
return (values[1] and "result" or "error") .. "\0" .. table.concat(lines, "\n")
  .. "\0" .. table.concat(values, "\t", 2, values.n)
`;
