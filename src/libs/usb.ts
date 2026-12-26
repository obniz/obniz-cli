import { CliError } from "../errors.js";

// The packages for USB contain native code and are optional, so that the CLI also installs where
// there is no USB, such as in a container. Only the commands that need them load them, from here.

export async function loadSerialPort() {
  const { SerialPort } = await load(() => import("serialport"));
  return SerialPort;
}

export async function loadWebSerial() {
  const { serial } = await load(
    () => import("@9wick/node-web-serial-ponyfill"),
  );
  // It opens a prompt on stdin as soon as it is loaded, and Ctrl+C would only close that prompt.
  // Give the terminal back.
  process.stdin.setRawMode?.(false);
  process.stdin.pause();
  return serial;
}

export async function loadEsptool() {
  // The browser build of the same version. The other one imports JSON files in a way that
  // Node.js 22 and later refuse.
  return await load(
    () => import("@9wick/adafruit-webserial-esptool/dist/web/index.js"),
  );
}

async function load<Module>(importer: () => Promise<Module>): Promise<Module> {
  try {
    return await importer();
  } catch (cause) {
    throw new CliError(
      "The packages for USB are not installed or do not support this machine. Try: npm install -g obniz-cli --include=optional",
      undefined,
      { cause },
    );
  }
}
