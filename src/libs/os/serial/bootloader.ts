import type { ESPLoader } from "esptool-js";
import { CliError } from "../../../errors.js";
import type { SerialPortSelect } from "../../../types.js";
import { getLogger } from "../../logger/index.js";
import { WebSerialPort } from "./web_serial_port.js";

/** Restarts the chip in its bootloader, runs the flashing program on it, and disconnects afterwards. */
export async function withBootloader<Result>(
  { portname, baud }: SerialPortSelect,
  work: (loader: ESPLoader) => Promise<Result>,
): Promise<Result> {
  // The package is called @espressif/esptool-js now, but that one cannot be installed:
  // https://github.com/espressif/esptool-js/issues/292
  const { ESPLoader, Transport } = await import("esptool-js");
  const device = await WebSerialPort.find(portname);

  // Both write to stdout if they are not told otherwise.
  const debug = (message: string) => getLogger().debug(message);
  const transport = new Transport(device);
  transport.trace = debug;
  const terminal = { clean() {}, write: debug, writeLine: debug };
  const loader = new ESPLoader({ transport, baudrate: baud, terminal });

  try {
    await loader.main();
    const result = await work(loader);
    await transport.disconnect();
    return result;
  } catch (cause) {
    if (!device.isLost || cause instanceof CliError) throw cause;
    throw new CliError("The connection to the device was lost.", undefined, {
      cause,
    });
  } finally {
    await device.close();
  }
}
