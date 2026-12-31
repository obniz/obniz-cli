// The Lua and the storage of the simulated device. The Lua is a real one, of the same version as on a
// device. The functions of obnizOS are those that the tests need, and they answer like the real ones.

import { LuaFactory } from "wasmoon";

const BLOCK = 4096;

const FUNCTIONS = String.raw`
local js = js
_G.js = nil
local function fromHex(hex)
  return (hex:gsub("..", function(c) return string.char(tonumber(c, 16)) end))
end
local function toHex(text)
  return (text:gsub(".", function(c) return ("%02x"):format(c:byte()) end))
end

function print() end
os = {
  log = function(text)
    if type(text) ~= "string" and type(text) ~= "number" then error("string expected", 0) end
  end,
  getVersion = js.version,
}
cloud = { pluginSend = function(text) js.send(toHex(text)) return 0 end }

-- Only one scan at a time, and one socket for a port.
local isScanning, port = false, nil
ble = {
  off = function() isScanning = false return 0 end,
  scanStart = function()
    if isScanning then return 15 end
    isScanning = true
    return 0
  end,
}
net = {
  tcp = { close = function() end },
  udp = {
    open = function(number)
      if port == number then return nil, "bind failed" end
      port = number
      return 0
    end,
    close = function(id) if id == 0 then port = nil end end,
  },
}

local messages = { [2] = "File not found", [19] = "Storage not mounted" }
local function done(code) return code, messages[code] end
local function failed(code) return nil, code, messages[code] end
storage = {}
if js.version():find("^8") then
  function storage.info()
    if not js.isMounted then return failed(19) end
    return { total = js.space, used = js.space - js.free(), free = js.free() }
  end
  function storage.fileList()
    if not js.isMounted then return failed(19) end
    local list = {}
    for name, size in js.list():gmatch("(%S+) (%d+)") do
      list[#list + 1] = { name = name, size = math.tointeger(size) }
    end
    return list
  end
  function storage.fileDelete(name) return done(js.delete(name)) end
  function storage.format() return done(js.format()) end
end

-- It tells whether it worked, and what the device sends then: a text or a number, or nothing.
function call(hex, name)
  local run, message = load(fromHex(hex), name)
  if not run then return false, toHex(message) end
  local ok, result = pcall(run)
  local isText = type(result) == "string" or type(result) == "number"
  return ok, isText and toHex(tostring(result)) or ""
end

function mayLeave() return not on_upstream or on_upstream(0, 0, "") ~= 0 end
`;

/** What a device answers to a command that has failed. */
const failure = (module, func, code) => ({
  debug: {
    error: {
      message: `obnizOS recieved wscommand(moduleNo=${module}, funcNo=${func}) but it encountered an error(err0=0, returned=${code}).`,
    },
  },
});

/**
 * @param {object} options
 * @param {string} options.firmware
 * @param {Record<string, string | number[]>} options.files Names in capital letters.
 * @param {number} options.space Bytes that there are for all files together. None without a storage.
 */
export async function createDeviceLua({ firmware, files, space }) {
  const storage = new Map(
    Object.entries(files).map(([name, content]) => [
      name,
      Buffer.from(content),
    ]),
  );
  const free = () =>
    [...storage.values()].reduce(
      (sum, { length }) => sum - Math.ceil(length / BLOCK) * BLOCK,
      space,
    );

  // obnizOS has one Lua that goes on until the saved one is loaded again.
  const factory = new LuaFactory();
  let messages = [];
  const js = {
    version: () => firmware,
    isMounted: space > 0,
    space,
    free,
    list: () =>
      [...storage].map(([name, { length }]) => `${name} ${length}`).join("\n"),
    delete: (name) => {
      if (!space) return 19;
      return storage.delete(name.toUpperCase()) ? 0 : 2;
    },
    format: () => {
      if (!space) return 19;
      storage.clear();
      return 0;
    },
    send: (hex) => {
      messages.push({ plugin: { receive: [...Buffer.from(hex, "hex")] } });
    },
  };
  const prepare = async () => {
    const engine = await factory.createEngine();
    engine.global.set("js", js);
    engine.doStringSync(FUNCTIONS);
    return engine;
  };
  // A new one is ready before it is needed: the answers cannot wait.
  let [lua, next] = await Promise.all([prepare(), prepare()]);

  /** Runs code and returns what the device sends meanwhile. */
  const run = (code, name, answer) => {
    messages = [];
    const [isOk, result] = lua.global.call("call", code.toString("hex"), name);
    const last = answer(isOk, Buffer.from(result, "hex").toString());
    return [...messages, ...last];
  };

  /** `func` is the number of the command that has run the code. */
  const sendError = (func) => (isOk, message) =>
    isOk
      ? []
      : [
          { plugin: { error: { message } } },
          ...(func ? [failure(20, func, 1)] : []),
        ];

  /** Runs the saved Lua. */
  const start = () => {
    const code = storage.get("PLUA");
    return code ? run(code, "=plugin", sendError(4)) : [];
  };
  start();

  return {
    storage,
    /** What obnizOS does all the time while it is online. Returns what the device sends then. */
    loop: () =>
      run(
        Buffer.from("if on_online_loop then on_online_loop() end"),
        "=loop",
        sendError(),
      ),
    /** Whether the Lua lets the device send its next message. */
    mayLeave: () => lua.global.call("mayLeave")[0],
    answers: {
      "Storage Save": ([length, ...payload]) => {
        const name = Buffer.from(payload.slice(0, length)).toString();
        const content = Buffer.from(payload.slice(length));
        storage.set(name.toUpperCase(), content);
        if (free() >= 0) return;
        storage.set(name.toUpperCase(), content.subarray(0, 0));
        return failure(17, 0, space ? 28 : 19);
      },
      "Storage Read": ([, ...bytes]) => {
        const name = Buffer.from(bytes).toString().toUpperCase();
        // Before version 8, obnizOS needs a zero at the end, and does not answer when it finds no file.
        const isOld = Number.parseInt(firmware) < 8;
        const content = storage.get(isOld ? name.replace(/\0$/, "") : name);
        if (content && isOld === name.endsWith("\0")) {
          return { storage: { read: [...content] } };
        }
        return isOld ? undefined : failure(17, 1, space ? 2 : 19);
      },
      "Plugin CallRequest": (payload) => {
        const bytes = Buffer.from(payload);
        return run(bytes.subarray(4), "callWait", (isOk, result) => [
          {
            plugin: {
              call_response: {
                id: bytes.readUInt32BE(0),
                status: isOk ? 0 : 1,
                result,
              },
            },
          },
        ]);
      },
      "Plugin Exec": (payload) => run(Buffer.from(payload), "e", sendError(3)),
      "Plugin Directive": () => {
        lua = next;
        void prepare().then((engine) => (next = engine));
        return start();
      },
    },
  };
}
