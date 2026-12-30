import fs from "node:fs/promises";
import { chalkStderr as chalk } from "chalk";
import type { ObnizOsSelect, SerialPortSelect } from "../../types.js";
import { DebugLogger } from "../logger/debugLogger.js";
import { getLogger } from "../logger/index.js";
import OS from "../obnizio/os.js";
import { wait } from "../wait.js";
import { withBootloader } from "./serial/bootloader.js";

export const FlashSteps = [
  { name: "DOWNLOAD_FILES", raito: 10 },
  { name: "CONNECT", raito: 10 },
  { name: "PREPARE_FLASH", raito: 10 },
  { name: "FLASH_BOOTLOADER", raito: 10 },
  { name: "FLASH_APP", raito: 100 },
  { name: "FLASH_PARTITION", raito: 10 },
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
  const partitions = [
    {
      name: "bootloader",
      offset: os.hardware === "esp32c3" ? 0x0000 : 0x1000,
      bin: await readBinary(files.bootloader_path),
      step: "FLASH_BOOTLOADER",
    },
    {
      name: "app",
      offset: 0x10000,
      bin: await readBinary(files.app_path),
      step: "FLASH_APP",
    },
    {
      name: "partition",
      offset: 0x8000,
      bin: await readBinary(files.partition_path),
      step: "FLASH_PARTITION",
    },
  ] as const;
  report("DOWNLOAD_FILES", 100);

  report("CONNECT", 0);
  stepLogger.updateStatus(`Opening Serial Port ${chalk.green(port.portname)}`);
  try {
    const debugLogger = new DebugLogger(logger);
    await withBootloader(port, debugLogger, async (connection) => {
      const { stub, chip, unlessLost } = connection;
      report("CONNECT", 100);
      stepLogger.updateStatus(`Connected.`);
      logger.debug(
        `MAC Address: ${Buffer.from(chip.macAddr()).toString("hex")}`,
      );

      report("PREPARE_FLASH", 0);
      try {
        await beforeWrite?.();
      } catch (error) {
        await stub.hardReset().catch(() => {});
        throw error;
      }
      report("PREPARE_FLASH", 100);

      for (const { name, offset, bin, step } of partitions) {
        stepLogger.updateStatus(`${name} writing...`);
        const update = (bytesWritten: number, totalBytes: number) => {
          const percentage = (bytesWritten / totalBytes) * 100;
          report(step, percentage);
          stepLogger.updateStatus(
            `${name} writing... ${Math.floor(percentage)}%`,
          );
        };
        await unlessLost(stub.flashData(bin, update, offset, true));
        await wait(100);
      }
    });
  } catch (error) {
    stepLogger.failed(`Fail`);
    throw error;
  }
  report("AFTER_FLASH", 100);
  stepLogger.finish("Flashed");
}

async function readBinary(file: string): Promise<ArrayBuffer> {
  return new Uint8Array(await fs.readFile(file)).buffer;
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
