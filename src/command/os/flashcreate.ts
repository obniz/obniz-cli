import { chalkStderr as chalk } from "chalk";
import { z } from "zod";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../../libs/logger/index.js";
import Device from "../../libs/obnizio/device.js";
import { ApiError } from "../../libs/obnizio/request.js";
import { flash } from "../../libs/os/flash.js";
import { startSpinner } from "../../libs/spinner.js";
import { getDefaultStorage } from "../../libs/storage.js";
import { configure, prepareConfiguration } from "../common/configuration.js";
import { PrepareOs } from "../common/prepare_os.js";
import { PreparePort } from "../common/prepare_port.js";
import { PrepareToken } from "../common/prepare_token.js";
import { canAsk, input, select } from "../common/prompt.js";
import { type CommandArgs, defineCommand, option } from "../define.js";
import {
  networkOptions,
  obnizId,
  osOptions,
  serialOptions,
  tokenOption,
} from "../options.js";

/** The device whose "os flash-create" did not finish. */
const RECOVERY = "recovery-device";

const NEW_DEVICE = "New device:";

const notHere = (flags: string) =>
  option(
    { flags, help: "", hidden: true },
    z
      .undefined({
        error: "'os flash-create' makes a new device. Use 'os flash' instead",
      })
      .optional(),
  );

export const FlashCreateCommand = defineCommand({
  name: "os flash-create",
  formerName: "os:flash-create",
  summary: "Create a device on obniz Cloud, write obnizOS and configure it",
  description:
    "Creates a device on obniz Cloud, writes obnizOS to the connected hardware and configures it.\nThe device is created before anything is written: if obniz Cloud refuses, the hardware stays as it is.",
  group: "obnizOS:",
  options: {
    ...serialOptions,
    ...osOptions,
    region: option(
      {
        flags: "-r, --region <region>",
        help: "region of the new device (default: jp)",
        group: NEW_DEVICE,
      },
      z.string().default("jp"),
    ),
    description: option(
      {
        flags: "--description <text>",
        help: "description of the new device",
        group: NEW_DEVICE,
        emptyAllowed: true,
      },
      z.string().default(""),
    ),
    bindtoken: option(
      {
        flags: "--bindtoken",
        help: "bind the device to a serial code (for partners). Asks for the QR code",
        group: NEW_DEVICE,
      },
      z.boolean().default(false),
    ),
    serial_token: option(
      {
        flags: "--serial_token <url>",
        help: "content of the QR code, instead of asking for it",
        group: NEW_DEVICE,
      },
      z.string().optional(),
    ),
    obniz_id: option(
      {
        flags: "--obniz_id <obnizID>",
        help: "use this device instead of creating one, to finish a run that failed",
        group: NEW_DEVICE,
      },
      obnizId().optional(),
    ),
    skiprecovery: option(
      {
        flags: "--skiprecovery",
        help: "always create a device, even if the last run failed after creating one",
        group: NEW_DEVICE,
      },
      z.boolean().default(false),
    ),
    ...networkOptions,
    ...tokenOption,
    id: notHere("-i, --id <obnizID>"),
    devicekey: notHere("-d, --devicekey <key>"),
  },
  async run(args) {
    const token = PrepareToken(args);
    const { config, operation, indication } = args;
    const network = { config, operation, indication, token };

    // Find mistakes before anything is created or written.
    await prepareConfiguration(network);
    let device: StoredDevice | null = null;
    if (args.obniz_id) {
      device = await Device.get(token, args.obniz_id);
      checkDevicekey(device);
    }
    const port = await PreparePort(args);
    if (!device && !args.skiprecovery) device = await askForRecovery();
    const serialdata =
      args.bindtoken && !device
        ? await askForSerialCode(args.serial_token)
        : undefined;
    const os = await PrepareOs(args);

    if (device) {
      getLogger().log(
        `obnizCloud: using existing device obnizID=${chalk.green(device.id)} description=${chalk.green(device.description)}`,
      );
    }
    const beforeWrite = async () => {
      device ??= await createDevice(token, {
        region: args.region,
        description: args.description,
        hardware: os.hardware,
        serialdata,
      });
      checkDevicekey(device);
    };
    await flash(port, os, undefined, { token, beforeWrite });

    // Read again: with "--indication next", another machine may have taken the indication while
    // this one was writing.
    const devicekey = device?.devicekey ?? undefined;
    const configuration = await prepareConfiguration({ ...network, devicekey });
    if (configuration) await configure(port, configuration);
    // Where nothing can be stored, there is also nothing to remove.
    const storage = getDefaultStorage();
    if (storage.get(RECOVERY)) storage.set(RECOVERY, null);
    return { id: device?.id, port: port.portname, ...os };
  },
  show({ id, port, hardware, version }) {
    console.log(`${id} is on ${port} with obnizOS ${version} for ${hardware}.`);
  },
});

export type FlashCreateCommandArgs = CommandArgs<typeof FlashCreateCommand>;

type CreateInput = NonNullable<Parameters<typeof Device.create>[1]>;

async function createDevice(token: string, options: CreateInput) {
  const spinner = startSpinner("obnizCloud: creating device on obnizCloud...");
  let device: Awaited<ReturnType<typeof Device.create>>;
  try {
    device = await Device.create(token, options);
  } catch (error) {
    spinner.fail("obnizCloud: creating the device failed");
    const { message, exitCode } = error as CliError;
    // Without an answer, the request may still have arrived.
    const result =
      error instanceof ApiError
        ? "No device was created, so nothing was written to the hardware."
        : "Nothing was written to the hardware, but a device may have been created. Look at your devices on obniz Cloud before you try again.";
    throw new CliError(`${result} ${message}`, exitCode, { cause: error });
  }
  spinner.succeed(
    `obnizCloud: created device on obnizCloud obnizID=${chalk.green(device.id)} description=${chalk.green(device.description)} region=${chalk.green(device.region)}`,
  );
  try {
    getDefaultStorage().set(RECOVERY, JSON.stringify(device));
  } catch (error) {
    getLogger().error(
      `The new device cannot be remembered for the next run: ${(error as Error).message}\nIf this run fails, go on with --obniz_id ${device.id}.`,
    );
  }
  return device;
}

function checkDevicekey({ id, devicekey }: StoredDevice) {
  if (!devicekey) throw new CliError(`device ${id} has no devicekey.`);
}

type StoredDevice = Pick<
  Awaited<ReturnType<typeof Device.create>>,
  "id" | "description" | "devicekey"
>;

async function askForRecovery(): Promise<StoredDevice | null> {
  const stored = getDefaultStorage().get(RECOVERY);
  if (!stored) return null;
  const device: StoredDevice = JSON.parse(stored);
  if (!canAsk()) {
    throw new CliError(
      `The last run created the device ${device.id} but did not finish. Use it with --obniz_id ${device.id}, or create another one with --skiprecovery.`,
      ExitCode.Usage,
    );
  }
  const use = await select({
    message: `Would you like to use recovery device ${device.id} [ ${device.description} ] rather than create one more device? It was failed one last time.`,
    choices: [
      { name: `Yes. I'm going to use recovery.`, value: true },
      {
        name: `No. Discard it and create new obnizID on obnizCloud`,
        value: false,
      },
    ],
    default: true,
  });
  if (use) return device;
  getDefaultStorage().set(RECOVERY, null);
  return null;
}

/** Reads the serial code of the hardware from its QR code: https://.../sn/<code>/<token> */
async function askForSerialCode(given?: string): Promise<string> {
  if (!given && !canAsk()) {
    throw new CliError(
      "Give the content of the QR code with --serial_token.",
      ExitCode.Usage,
    );
  }
  const text = given || (await input(`Scan QR Code. Waiting...`));
  const parts = URL.canParse(text) ? new URL(text).pathname.split("/") : [];
  if (parts.length !== 4 || parts[1] !== "sn") {
    throw new CliError(`Invalid SerialCode`, ExitCode.Usage);
  }
  const [, , serialcode, token] = parts;
  getLogger().log(`Serial: SerialCode=${chalk.green(serialcode)}`);
  return `${serialcode}/${token}`;
}
