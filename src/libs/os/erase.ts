import type { SerialPortSelect } from "../../types.js";
import { getLogger } from "../logger/index.js";
import { withBootloader } from "./serial/bootloader.js";

export const erase = async (port: SerialPortSelect) => {
  await withBootloader(port, (loader) => loader.eraseFlash());
  getLogger().log("Finished erasing");
};
