import type { ESPLoader } from "@9wick/adafruit-webserial-esptool";
import { CliError, ExitCode } from "../../../errors.js";
import type { SerialPortSelect } from "../../../types.js";
import type { Logger } from "../../logger/index.js";
import { loadEsptool, loadWebSerial } from "../../usb.js";

interface Connection {
  /** The flashing program that runs on the chip. */
  stub: Awaited<ReturnType<ESPLoader["runStub"]>>;
  chip: ESPLoader;
  /** Waits for a step of the flashing program, but fails at once when the connection is lost. */
  unlessLost<Result>(step: Promise<Result>): Promise<Result>;
}

/** Restarts the chip in its bootloader, runs the flashing program on it, and disconnects afterwards. */
export async function withBootloader<Result>(
  port: SerialPortSelect,
  logger: Pick<Logger, "log" | "debug" | "error">,
  work: (connection: Connection) => Promise<Result>,
): Promise<Result> {
  const { ESP_ROM_BAUD, ESPLoader } = await loadEsptool();
  const device = await (await loadWebSerial()).findPort(port.portname);
  if (!device) {
    throw new CliError(
      `The serial port ${port.portname} was not found.`,
      ExitCode.NotFound,
    );
  }

  // When the cable is pulled out, the library waits for an answer until its timeout, which can
  // be minutes, and then forever for the end of the connection.
  let isOpen = false;
  device.addEventListener("open", () => (isOpen = true));
  device.addEventListener("close", () => (isOpen = false));

  await device.open({
    baudRate: ESP_ROM_BAUD,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
  });
  const chip = new ESPLoader(device, logger);
  try {
    await chip.initialize();
    const stub = await chip.runStub();
    // Closes the port and opens it again.
    await stub.setBaudrate(port.baud);

    const lost = new Promise<never>((_, reject) => {
      const error = new CliError("The connection to the device was lost.");
      device.addEventListener("close", () => reject(error));
    });
    lost.catch(() => {});
    return await work({
      stub,
      chip,
      unlessLost: (step) => Promise.race([lost, step]),
    });
  } finally {
    logger.debug("Disconnecting");
    if (isOpen) await chip.disconnect();
    await device.close();
    logger.debug("Disconnected");
  }
}
