import { CliError, ExitCode } from "../../errors.js";
import Device from "../../libs/obnizio/device.js";
import type { DeviceKey } from "../../libs/os/configure/index.js";
import { PrepareToken } from "./prepare_token.js";

/** The device key that is given, or the one of the given obnizID. Null when none is given. */
export const PrepareDevicekey = async (input: {
  devicekey?: string;
  id?: string;
  obniz_id?: string;
  token?: string;
}): Promise<DeviceKey | null> => {
  if (input.devicekey) {
    const parts = input.devicekey.split("&");
    if (parts.length !== 2) {
      throw new CliError(
        `Invalid devicekey format. It looks like "00000000&abcdefg" and needs the quotes.`,
        ExitCode.Usage,
      );
    }
    return { obnizId: parts[0], devicekey: input.devicekey };
  }

  const obnizId = input.id || input.obniz_id;
  if (!obnizId) return null;

  const token = PrepareToken(input);
  if (!(await Device.checkReadPermission(token))) {
    throw new CliError(
      `Your sign-in or API key does not have the permission to read devices.`,
      ExitCode.Auth,
    );
  }
  const device = await findDevice(token, obnizId);
  if (!device.devicekey) {
    throw new CliError(`device ${obnizId} has no devicekey.`);
  }
  return { obnizId, devicekey: device.devicekey };
};

export const findDevice = async (token: string, obnizId: string) => {
  const device = await Device.get(token, obnizId);
  if (!device) {
    throw new CliError(
      `device ${obnizId} was not found in your devices.`,
      ExitCode.NotFound,
    );
  }
  return device;
};
