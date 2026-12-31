import type { SerialPortSelect } from "../../types.js";
import { getLogger } from "../logger/index.js";
import { withBootloader } from "./serial/bootloader.js";

export const erase = async (port: SerialPortSelect) => {
  const logger = getLogger();
  await withBootloader(port, logger, ({ stub, unlessLost }) =>
    unlessLost(stub.eraseFlash()),
  );
  logger.log("Finished erasing");
};
