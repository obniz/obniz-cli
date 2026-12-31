import { CliError } from "../../errors.js";
import type { DeviceCreateInput } from "../generated/client.js";
import { getClientSdk } from "./sdk.js";

export default class Device {
  public static async create(
    token?: string,
    options: Partial<DeviceCreateInput> = {},
  ) {
    const { createDevice } = await getClientSdk(token).createDevice({
      createDeviceDevice: {
        description: options.description || "",
        hardware: options.hardware || "esp32w",
        region: options.region || "jp",
        ...(options.serialdata ? { serialdata: options.serialdata } : {}),
      },
    });
    if (!createDevice) throw new CliError("obniz Cloud returned no device.");
    return createDevice;
  }

  public static async checkReadPermission(token: string) {
    return ["read", "full"].includes(await this.permission(token));
  }

  public static async checkCreatePermission(token: string) {
    return (await this.permission(token)) === "full";
  }

  public static async get(token: string, id: string) {
    const { devices } = await getClientSdk(token).getDeviceById({
      deviceId: id,
    });
    return devices?.edges[0]?.node ?? null;
  }

  private static async permission(token: string) {
    const permission = await getClientSdk(token).getTokenPermission();
    return permission.token?.device ?? "none";
  }
}
