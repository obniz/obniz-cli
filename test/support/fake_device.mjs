// A simulated ESP32 or ESP32-C3 on a simulated USB serial port.
//
// Load it into the CLI with `node --import test/support/fake_device.mjs dist/cli.js ...`.
// It replaces only the lowest layer (the serial binding), so the flashing library, the
// serial wrapper and the CLI itself run unchanged. It answers like the ROM bootloader,
// the flashing stub and the obnizOS serial console, and writes everything that happens
// to the file named by FAKE_DEVICE_LOG, one JSON object per line.
//
// FAKE_DEVICE is a JSON object that sets the start state:
//   path       port name, default /dev/ttyUSB-fake
//   flashed    obnizOS is already on the device
//   devicekey  key that is already stored on the device
//   silent     the device never answers (not in boot mode, wrong cable ...)
//   failAt     flash offset whose write is answered with an error
//   garbleAt   flash offset where something else arrives in the flash than what was sent
//   slow       the connection works only at the speed that it starts with
//   chip       "esp32c3": an ESP32-C3 on its own USB port. Otherwise an ESP32 behind a USB chip
//   unplugAt   flash offset, or "all" for os:erase: the cable is pulled out while this is erased
//   prints     text that obnizOS writes as soon as the port is open
//   unplugged  no serial port at all

import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { createRequire } from "node:module";
import { inflateSync } from "node:zlib";

const require = createRequire(process.argv[1]);
const { SerialPort, SerialPortMock } = require("serialport");
const MockBinding = SerialPortMock.binding;

const start = JSON.parse(process.env.FAKE_DEVICE || "{}");
const path = start.path || "/dev/ttyUSB-fake";

const log = (type, detail = {}) =>
  appendFileSync(
    process.env.FAKE_DEVICE_LOG,
    `${JSON.stringify({ at: Date.now(), type, ...detail })}\n`,
  );
const sha1 = (data) => createHash("sha1").update(data).digest("hex");

const isC3 = start.chip === "esp32c3";
const PARTITIONS = {
  [isC3 ? 0 : 0x1000]: "bootloader",
  0x8000: "partition",
  0xd000: "ota_data",
  0x10000: "app",
  0x2b0000: "ota_data",
};
const ROM_BAUD = 115200;
const SPI_CMD = isC3 ? 0x60002000 : 0x3ff42000;
const SPI_W0 = SPI_CMD + (isC3 ? 0x58 : 0x80);
const registers = new Map([
  [0x40001000, isC3 ? 0x6921506f : 0x00f01d83], // tells what chip it is
  [0x3ff5a004, 0xc4123456], // MAC address
  [0x3ff5a008, 0x0000240a],
]);

const chip = {
  mode: start.prints ? "app" : "off", // off, rom, stub, app
  baud: ROM_BAUD,
  portBaud: ROM_BAUD, // the speed at the other end of the cable
  signals: { dtr: false, rts: false },
  port: null, // the open port, if any
  unplug: null, // pulls the cable out
  slip: null, // packet being received
  escaped: false,
  region: null, // flash region being written
  flash: new Set(start.flashed ? ["bootloader", "app", "partition"] : []),
  written: new Map(), // the data at each offset
  devicekey: start.devicekey || null,
  console: "",
  input: "",
};

// ---------- wires ----------

function send(data) {
  const port = chip.port;
  if (port?.isOpen && !start.silent) port.emitData(Buffer.from(data));
}

function receive(data) {
  // A wrong speed reaches a real chip as noise.
  if (start.silent || chip.portBaud !== chip.baud) return;
  if (start.slow && chip.baud !== ROM_BAUD) return;
  if (chip.mode === "app") return consoleInput(data.toString("utf8"));
  if (chip.mode === "off") return;
  for (const byte of data) {
    if (byte === 0xc0) {
      if (chip.slip?.length) command(Buffer.from(chip.slip));
      chip.slip = [];
    } else if (chip.slip) {
      if (chip.escaped) {
        chip.slip.push(byte === 0xdc ? 0xc0 : 0xdb);
        chip.escaped = false;
      } else if (byte === 0xdb) chip.escaped = true;
      else chip.slip.push(byte);
    }
  }
}

// RTS holds the chip in reset, DTR selects the bootloader when the reset ends.
function setSignals(next) {
  const before = chip.signals;
  const now = { dtr: Boolean(next.dtr), rts: Boolean(next.rts) };
  chip.signals = now;
  if (isC3) setOwnUsbSignals(before, now);
  else if (before.rts && !now.rts) boot(now.dtr ? "rom" : "app");
}

// On the USB port of the chip itself, RTS without DTR is the reset, and DTR without RTS selects
// the bootloader for the next one.
function setOwnUsbSignals(before, now) {
  const isReset = ({ dtr, rts }) => rts && !dtr;
  if (!now.rts) chip.bootloaderNext = now.dtr;
  if (isReset(now) && !isReset(before)) {
    boot(chip.bootloaderNext ? "rom" : "app");
  }
}

function boot(mode) {
  chip.mode = mode;
  chip.baud = ROM_BAUD;
  chip.slip = null;
  log("boot", { mode });
  if (mode === "app") setTimeout(consoleBanner, 30);
}

// ---------- bootloader and flashing stub ----------

function packet(op, value, data) {
  const head = Buffer.alloc(8);
  head[0] = 1;
  head[1] = op;
  head.writeUInt16LE(data.length, 2);
  head.writeUInt32LE(value >>> 0, 4);
  return slipEncode(Buffer.concat([head, Buffer.from(data)]));
}

function slipEncode(data) {
  const out = [0xc0];
  for (const byte of data) {
    if (byte === 0xc0) out.push(0xdb, 0xdc);
    else if (byte === 0xdb) out.push(0xdb, 0xdd);
    else out.push(byte);
  }
  out.push(0xc0);
  return Buffer.from(out);
}

function command(request) {
  const op = request[1];
  const checksum = request.readUInt32LE(4);
  const body = request.subarray(8);
  const word = (i) => body.readUInt32LE(i * 4);
  const ok = () => (chip.mode === "stub" ? [0, 0] : [0, 0, 0, 0]);
  const reply = (value = 0, status = ok()) => send(packet(op, value, status));

  const payload = () => {
    const data = body.subarray(16, 16 + word(0));
    const sum = data.reduce((acc, byte) => acc ^ byte, 0xef);
    if (sum !== checksum) log("bad-checksum", { op });
    return data;
  };

  switch (op) {
    case 0x08: // SYNC: the ROM answers eight times, and never with 0 as the stub does
      for (let i = 0; i < 8; i++) reply(0x20120707);
      return;
    case 0x14: {
      // GET_SECURITY_INFO, which has the number of the chip. The ESP32 does not know it.
      if (!isC3) return send(packet(0, 0, [1, 0x05]));
      const info = Buffer.alloc(20);
      info.writeUInt32LE(5, 12);
      return reply(0, [...info, ...ok()]);
    }
    case 0x0a: // READ_REG
      return reply(registers.get(word(0)) ?? 0);
    case 0x09: // WRITE_REG
      registers.set(word(0), word(1));
      if (word(0) === SPI_CMD) {
        registers.set(SPI_CMD, 0);
        registers.set(SPI_W0, 0x00164020); // 4 MB flash
      }
      return reply();
    case 0x05: // MEM_BEGIN
      chip.ram = { offset: word(3), data: [] };
      return reply();
    case 0x07: // MEM_DATA
      chip.ram.data.push(Buffer.from(payload()));
      return reply();
    case 0x06: // MEM_END: run the stub that was sent
      log("stub", { sha1: sha1(Buffer.concat(chip.ram.data)) });
      reply();
      chip.mode = "stub";
      return send(slipEncode(Buffer.from("OHAI")));
    case 0x0f: // CHANGE_BAUDRATE
      reply();
      chip.baud = word(0);
      return log("baud", { baud: chip.baud });
    case 0x10: // FLASH_DEFL_BEGIN: erases the region
      chip.region = { offset: word(3), size: word(0), data: [] };
      log("erase-region", { offset: word(3), size: word(0) });
      return start.unplugAt === word(3) ? chip.unplug() : reply();
    case 0x11: // FLASH_DEFL_DATA
      if (start.failAt === chip.region.offset) return reply(0, [1, 0x06]);
      chip.region.data.push(Buffer.from(payload()));
      return reply();
    case 0x02: // FLASH_BEGIN with size 0 ends the region
      return reply();
    case 0x12: {
      // FLASH_DEFL_END
      const data = inflateSync(Buffer.concat(chip.region.data));
      const { offset, size } = chip.region;
      if (start.garbleAt === offset) data[0] ^= 1;
      chip.written.set(offset, data);
      const name = PARTITIONS[offset];
      chip.flash.add(name);
      log("write", { name, offset, size, sha1: sha1(data) });
      return reply();
    }
    case 0x13: {
      // SPI_FLASH_MD5
      const data = chip.written.get(word(0)).subarray(0, word(1));
      const md5 = createHash("md5").update(data).digest();
      log("verify", { offset: word(0), size: word(1) });
      return reply(0, [...md5, ...ok()]);
    }
    case 0xd0: // ERASE_FLASH
      chip.flash.clear();
      chip.devicekey = null;
      log("erase-all");
      return start.unplugAt === "all" ? chip.unplug() : reply();
    default:
      log("unknown-command", { op });
      return reply(0, [1, 0x05]);
  }
}

// ---------- obnizOS serial console ----------

function print(text) {
  send(text.replaceAll("\n", "\r\n"));
}

// Byte by byte, so that characters of more than one byte arrive in pieces.
function printSlowly(data) {
  for (const byte of data) send([byte]);
}

function consoleBanner() {
  if (chip.mode !== "app" || chip.flash.size < 3) return;
  chip.input = "";
  chip.console = chip.devicekey ? "running" : "devicekey";
  print("\nobniz ver: 7.1.0\n");
  if (chip.devicekey) print(`obniz id: ${chip.devicekey.split("&")[0]}\n`);
  else print("DeviceKey >> ");
}

function consoleInput(text) {
  chip.input += text;
  if (chip.console === "devicekey") {
    if (!chip.input.includes("\n")) return;
    const line = chip.input.trim();
    chip.input = "";
    if (!line.includes("&")) return print("DeviceKey >> ");
    chip.devicekey = line;
    log("devicekey", { devicekey: line });
    print(`\nobniz id: ${line.split("&")[0]}\n`);
    chip.console = "running";
  } else if (chip.console === "running") {
    if (!chip.input.includes("menu")) return;
    chip.input = "";
    chip.console = "menu";
    print("\n--- menu ---\nInput number >>");
  } else if (chip.console === "menu") {
    if (!chip.input.includes("2")) return;
    chip.input = "";
    chip.console = "json";
    print("\nNetwork Setting JSON\nInput text >>");
  } else if (chip.console === "json") {
    if (!chip.input.trim() || !chip.input.endsWith("\n")) return;
    log("network", { json: JSON.parse(chip.input) });
    chip.input = "";
    print("\nRebooting\n");
    boot("app");
  }
}

// ---------- plug it in ----------

if (!start.unplugged) {
  MockBinding.createPort(path, {
    manufacturer: "fake",
    ...(isC3 ? { vendorId: "303a", productId: "1001" } : {}),
  });
}
const binding = SerialPort.binding;
binding.list = SerialPort.list = () => MockBinding.list();
binding.open = async (options) => {
  const port = await MockBinding.open(options);
  chip.port = port;
  chip.portBaud = options.baudRate;
  log("open", { baud: options.baudRate });

  // An open port keeps the program running.
  const alive = setInterval(() => {}, 1000);
  const { close, read } = port;
  port.close = async () => {
    clearInterval(alive);
    await close.call(port);
  };

  // A pulled cable ends the pending read, and everything after it fails.
  let gone = null;
  const pulled = new Promise((_, reject) => {
    chip.unplug = () => {
      gone = Object.assign(new Error("Device lost"), { disconnected: true });
      reject(gone);
    };
  });
  pulled.catch(() => {});
  const whilePlugged = (work) => async (value) => {
    if (gone) throw gone;
    work(value);
  };
  port.read = (...args) => Promise.race([pulled, read.apply(port, args)]);
  port.write = whilePlugged((data) => receive(Buffer.from(data)));
  port.set = whilePlugged(setSignals);
  port.update = whilePlugged(({ baudRate }) => (chip.portBaud = baudRate));
  if (start.prints) setTimeout(printSlowly, 50, Buffer.from(start.prints));
  return port;
};
