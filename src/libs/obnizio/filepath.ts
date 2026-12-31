import path from "node:path";
import { getCacheDir } from "../app_data_dir.js";

const suffix = {
  bootloader: "__bootloader.bin",
  partition: "__partition.bin",
  ota_data: "__ota_data_initial.bin",
  app: ".bin",
};

export default (hardware: string, version: string, type: keyof typeof suffix) =>
  path.join(getCacheDir(), `obnizos__${hardware}__${version}${suffix[type]}`);
