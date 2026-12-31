import { CliError } from "../errors.js";

/**
 * serialport contains native code and is optional, so that the CLI also installs where there is
 * no USB, such as in a container. Only the commands that need it load it, from here.
 */
export async function loadSerialPort() {
  try {
    const { SerialPort } = await import("serialport");
    return SerialPort;
  } catch (cause) {
    throw new CliError(
      "The packages for USB are not installed or do not support this machine. Try: npm install -g obniz-cli --include=optional",
      undefined,
      { cause },
    );
  }
}
