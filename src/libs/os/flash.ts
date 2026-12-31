import fs from "node:fs/promises";
import { chalkStderr as chalk } from "chalk";
import type { ObnizOsSelect, SerialPortSelect } from "../../types.js";
import { getLogger } from "../logger/index.js";
import OS from "../obnizio/os.js";
import { withBootloader } from "./serial/bootloader.js";

export const FlashSteps = [
  { name: "DOWNLOAD_FILES", raito: 10 },
  { name: "CONNECT", raito: 10 },
  { name: "PREPARE_FLASH", raito: 10 },
  { name: "FLASH_BOOTLOADER", raito: 10 },
  { name: "FLASH_APP", raito: 100 },
  { name: "FLASH_PARTITION", raito: 10 },
  { name: "FLASH_OTA_DATA", raito: 10 },
  { name: "AFTER_FLASH", raito: 10 },
] as const satisfies { name: string; raito: number }[];

export type FlashStepName = (typeof FlashSteps)[number]["name"];
const totalRaito = FlashSteps.reduce((acc, cur) => acc + cur.raito, 0);

interface FlashOptions {
  /** API key or sign-in for a version that is not public. */
  token?: string;
  /**
   * Runs when the connection to the chip works and nothing has been written yet. If it fails,
   * the chip is started again with what was on it.
   */
  beforeWrite?: () => Promise<void>;
}

export async function flash(
  port: SerialPortSelect,
  os: ObnizOsSelect,
  proceed?: (args: {
    percentage: number;
    step: FlashStepName;
    stepPercentage: number;
  }) => void,
  { token, beforeWrite }: FlashOptions = {},
) {
  const logger = getLogger();
  const stepLogger = logger.step("Flashing obnizOS");
  const report = (step: FlashStepName, percentage: number) =>
    proceed?.(calcProceed(step, percentage));

  report("DOWNLOAD_FILES", 0);
  stepLogger.updateStatus(
    `preparing file for hardware=${chalk.green(os.hardware)} version=${chalk.green(os.version)}`,
  );
  const files = await OS.prepareLocalFile(os, token);
  const bootloader = await fs.readFile(files.bootloader_path);
  const app = await fs.readFile(files.app_path);
  const partition = await fs.readFile(files.partition_path);
  const otaData = await fs.readFile(files.ota_data_path);
  report("DOWNLOAD_FILES", 100);

  report("CONNECT", 0);
  stepLogger.updateStatus(`Opening Serial Port ${chalk.green(port.portname)}`);
  try {
    await withBootloader(port, async (loader) => {
      report("CONNECT", 100);
      stepLogger.updateStatus(`Connected.`);

      report("PREPARE_FLASH", 0);
      try {
        await beforeWrite?.();
      } catch (error) {
        await loader.after("hard_reset").catch(() => {});
        throw error;
      }
      report("PREPARE_FLASH", 100);

      const partitions: {
        name: string;
        address: number;
        data: Buffer;
        step: FlashStepName;
      }[] = [
        {
          name: "bootloader",
          address: loader.chip.BOOTLOADER_FLASH_OFFSET,
          data: bootloader,
          step: "FLASH_BOOTLOADER",
        },
        { name: "app", address: 0x10000, data: app, step: "FLASH_APP" },
        {
          name: "partition",
          address: 0x8000,
          data: partition,
          step: "FLASH_PARTITION",
        },
      ];
      const otaDataAddress = findOtaData(partition);
      if (otaDataAddress) {
        partitions.push({
          name: "ota_data",
          address: otaDataAddress,
          data: otaData,
          step: "FLASH_OTA_DATA",
        });
      }
      await loader.writeFlash({
        fileArray: partitions,
        flashMode: "keep",
        flashFreq: "keep",
        flashSize: "keep",
        eraseAll: false,
        compress: true,
        reportProgress(index, written, total) {
          const { name, step } = partitions[index];
          const percentage = (written / total) * 100;
          report(step, percentage);
          stepLogger.updateStatus(
            `${name} writing... ${Math.floor(percentage)}%`,
          );
        },
      });
    });
  } catch (error) {
    stepLogger.failed(`Fail`);
    throw error;
  }
  report("AFTER_FLASH", 100);
  stepLogger.finish("Flashed");
}

/**
 * Where the OTA data goes. It says which of the versions on a device starts, so without it a
 * device would keep starting the version that it got through the network before.
 * The place differs: some versions of obnizOS keep their settings where most have the OTA data.
 */
function findOtaData(partitionTable: Buffer) {
  // 32 bytes for each partition: 0xaa 0x50, type, subtype, address, size, name
  for (let i = 0; partitionTable.readUInt16LE(i) === 0x50aa; i += 32) {
    const [type, subtype] = partitionTable.subarray(i + 2);
    if (type === 1 && subtype === 0) return partitionTable.readUInt32LE(i + 4);
  }
}

function calcProceed(stepName: FlashStepName, percentage: number) {
  const stepIndex = FlashSteps.findIndex((s) => s.name === stepName);
  const step = FlashSteps[stepIndex];
  const current = FlashSteps.slice(0, stepIndex).reduce(
    (acc, cur) => acc + cur.raito,
    0,
  );
  return {
    percentage: (current + (percentage / 100) * step.raito) / totalRaito,
    step: stepName,
    stepPercentage: percentage,
  };
}
