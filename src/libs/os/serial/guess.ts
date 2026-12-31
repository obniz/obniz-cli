import { CliError } from "../../../errors.js";
import type { SerialPortInfo } from "../../../types.js";
import { loadSerialPort } from "../../usb.js";

/** Lists the serial ports and guesses which one is an obniz device. */
export const SerialGuess = async () => {
  const SerialPort = await loadSerialPort();
  let ports: SerialPortInfo[];
  try {
    ports = await SerialPort.list();
  } catch (cause) {
    // In a container, for example, where udevadm is missing.
    throw new CliError(
      `The serial ports of this machine cannot be listed: ${(cause as Error).message}`,
      undefined,
      { cause },
    );
  }
  return { portname: ports.find(looksLikeDevice)?.path, ports };
};

const looksLikeDevice = ({ path, manufacturer }: SerialPortInfo) =>
  manufacturer?.includes("M5STACK") ||
  ["tty.SLAB", "ttyUSB", "usbserial"].some((name) => path.includes(name));
