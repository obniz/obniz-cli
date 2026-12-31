import type Obniz from "obniz";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../logger/index.js";
import { wait } from "../wait.js";

/** The saved Lua, as a file in the storage of the device. */
export const LUA_FILE = "PLUA";

/**
 * Runs Lua on the device and returns its result, a text. It has the same global variables as the Lua
 * that is saved there. With 0 seconds, there is no limit.
 */
export async function callLua(
  obniz: Obniz,
  code: string,
  seconds = 30,
): Promise<string> {
  checkVersion(obniz);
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

function checkVersion(obniz: Obniz) {
  if (canCall(obniz)) return;
  throw new CliError(
    `${obniz.id} (${obniz.hw}) has obnizOS ${obniz.firmware_ver}. This needs 7.1 or later.`,
  );
}

/**
 * Takes away all functions that obnizOS calls, and what the next Lua could not use otherwise: it could
 * not scan while this one does, and obnizOS closes no connection when it starts another Lua.
 */
const STOP = `on_command, on_event, on_low_memory, on_offline_loop, on_online_loop = nil
on_self_check, on_upstream = nil
if ble then ble.off() end
for id = 0, net and 7 or -1 do net.tcp.close(id) net.udp.close(id) end`;

/**
 * Stops what the Lua on the device does by itself. Otherwise its errors would look like those of the
 * Lua that takes its place, and its on_upstream() can hold back what the device answers.
 */
export async function stopLua(obniz: Obniz): Promise<void> {
  // Older versions do not send these errors.
  if (!canCall(obniz)) return;
  // It is replaced anyway, for example when it has no memory left for this.
  await callLua(obniz, STOP).catch(() => {});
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

interface Listener {
  /** What the Lua sends with cloud.pluginSend(). */
  onData(text: string): void;
  onError(message: string): void;
}

/** Tells what the Lua on the device sends by itself. */
export function listen(obniz: Obniz, { onData, onError }: Listener): void {
  obniz.onerror = (_, { message }) => onError(message.replace(/^Error: /, ""));
  if (!obniz.plugin) return;
  obniz.plugin.onError = ({ message }) => onError(message);
  obniz.plugin.onreceive = (data, text) =>
    onData(text ?? Buffer.from(data).toString("hex"));
}

/** Milliseconds between two looks at what has been printed. More of it does not make more traffic. */
const INTERVAL = 500;

/** After so many milliseconds without an answer, the Lua is holding up the device. */
const BUSY = 3000;

/**
 * Runs a file without saving it, until `end` settles or something goes wrong. The saved Lua is
 * stopped meanwhile. Before and after that, everything is turned off that Lua has turned on.
 */
export async function runLua(
  obniz: Obniz,
  file: string,
  code: string,
  { show, end }: { show: (text: string) => void; end: Promise<unknown> },
): Promise<void> {
  checkVersion(obniz);
  const plugin = obniz.plugin!;
  await stopLua(obniz);
  const failed = Promise.withResolvers<never>();
  listen(obniz, {
    onData: show,
    onError: (message) => failed.reject(new CliError(message)),
  });
  obniz.reset();
  // Not with callWait(). There, the file could wait for something that it cannot wait for when it is
  // saved.
  plugin.execLua(
    `local code, name = ${quote(code)}, ${quote(`=${file}`)}\n${RUN}`,
  );

  const showPrinted = async () => {
    const lines = await callLua(obniz, "return obniz_cli_printed()", 0);
    if (lines) show(lines.slice(0, -1));
  };
  let isOver = false;
  const follow = async () => {
    const hint = setTimeout(() => {
      getLogger().log(
        `${file} holds up ${obniz.id}, so what it prints arrives only when it returns. To do something again and again, use on_online_loop() instead of an own loop.`,
      );
    }, BUSY);
    while (!isOver) {
      await showPrinted();
      clearTimeout(hint);
      await wait(INTERVAL);
    }
  };
  const restore = async () => {
    isOver = true;
    plugin.execLua(STOP);
    const isFree = () => false;
    const isBusy = await Promise.race([
      showPrinted().then(isFree, isFree),
      wait(BUSY).then(() => true),
    ]);
    obniz.reset();
    plugin.reloadLua();
    // Closing the connection drops what has not been sent yet.
    await Promise.race([obniz.pingWait(), wait(isBusy ? 500 : BUSY)]);
    if (!isBusy) return;
    throw new CliError(
      `${file} still holds up ${obniz.id}. When it returns, the saved Lua starts again. If it never does, obnizOS restarts the device after about 3 minutes.`,
      ExitCode.Timeout,
    );
  };
  await Promise.race([end, failed.promise, follow()]).finally(restore);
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
 * Values as text, and what is printed. The device itself would only return a text or a number, and
 * print to its serial port.
 */
const SHOW = String.raw`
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

-- The values of a call, without its first one.
local function result(values)
  for i = 2, values.n do
    local value = values[i]
    values[i] = type(value) == "table" and show(value, "") or text(value)
  end
  return table.concat(values, "\t", 2, values.n)
end

local lines, size = {}, 0
local function add(line)
  if not size then return end
  if #lines == 500 or size > 8000 then line, size = "...", nil else size = size + #line end
  lines[#lines + 1] = line
end
local function also(original)
  return function(...)
    local ok, mistake = pcall(original, ...)
    if not ok then error(mistake, 2) end
    local line = table.pack(...)
    for i = 1, line.n do line[i] = text(line[i]) end
    add(table.concat(line, "\t"))
  end
end
local function printed()
  local all = #lines > 0 and table.concat(lines, "\n") .. "\n" or ""
  lines, size = {}, 0
  return all
end
`;

/** Runs `code` and returns three texts: whether it worked, what it has printed, and its values. */
const EVALUATE = String.raw`
local run, mistake = load("return " .. code, "=stdin")
if not run then run, mistake = load(code, "=stdin") end
if not run then
  return (mistake:find("<eof>$") and "more" or "error") .. "\0\0" .. mistake
end
${SHOW}
local print_, log_ = print, os.log
local printAlso, logAlso = also(print_), also(log_)
print, os.log = printAlso, logAlso
local values = table.pack(pcall(run))
if print == printAlso then print = print_ end
if os.log == logAlso then os.log = log_ end
return (values[1] and "result" or "error") .. "\0" .. printed() .. "\0" .. result(values)
`;

/** Runs `code`, and leaves a function that returns what has been printed since the last time. */
const RUN = String.raw`
${SHOW}
obniz_cli_printed = printed
print, os.log = also(print), also(os.log)
local run, mistake = load(code, name)
if not run then error(mistake, 0) end
local values = table.pack(pcall(run))
if not values[1] then error(result(values), 0) end
if values.n > 1 then add(result(values)) end
`;
