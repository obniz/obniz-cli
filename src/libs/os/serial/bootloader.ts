import type { ESPLoader } from "@9wick/adafruit-webserial-esptool";
import { CliError, ExitCode } from "../../../errors.js";
import type { SerialPortSelect } from "../../../types.js";
import type { Logger } from "../../logger/index.js";
import { loadEsptool, loadWebSerial } from "../../usb.js";

type Stub = Awaited<ReturnType<ESPLoader["runStub"]>>;

/** Restarts the chip in its bootloader, runs the flashing program on it, and disconnects afterwards. */
export async function withBootloader<Result>(
  port: SerialPortSelect,
  logger: Pick<Logger, "log" | "debug" | "error">,
  work: (stub: Stub, chip: ESPLoader) => Promise<Result>,
): Promise<Result> {
  const { ESP_ROM_BAUD, ESPLoader } = await loadEsptool();
  const device = await (await loadWebSerial()).findPort(port.portname);
  if (!device) {
    throw new CliError(
      `The serial port ${port.portname} was not found.`,
      ExitCode.NotFound,
    );
  }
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
    await stub.setBaudrate(port.baud);
    return await work(stub, chip);
  } finally {
    logger.debug("Disconnecting");
    await chip.disconnect();
    await device.close();
    logger.debug("Disconnected");
  }
}
