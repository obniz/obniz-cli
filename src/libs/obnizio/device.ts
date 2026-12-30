import { CliError, ExitCode } from "../../errors.js";
import type {
  DeviceCreateInput,
  DeviceDetailsFragment,
  DeviceUpdateInput,
  GetDevicesQuery,
  GetDevicesQueryVariables,
} from "../generated/client.js";
import { getClientSdk } from "./sdk.js";

export type DeviceInfo = ReturnType<typeof toInfo>;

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

  /** The device with its device key. */
  public static async get(token: string, id: string) {
    const answer = await getClientSdk(token).getDeviceById({ deviceId: id });
    return pick(answer, id);
  }

  /** Everything about the device that is not a secret. */
  public static async info(token: string, id: string) {
    return toInfo(pick(await getClientSdk(token).getDevice({ id }), id));
  }

  /** The part that changes when the device goes online or offline, or is updated. */
  public static async connection(token: string, id: string) {
    const answer = await getClientSdk(token).getDeviceConnection({ id });
    const { osVersion, deviceLiveInfo } = pick(answer, id);
    return {
      isOnline: deviceLiveInfo?.isOnline ?? false,
      onlineAt: toIso(deviceLiveInfo?.onlineAt),
      offlineAt: toIso(deviceLiveInfo?.offlineAt),
      otaProgress: deviceLiveInfo?.otaProgress ?? null,
      osVersion,
    };
  }

  /** All devices, the newest first. They are read while the caller goes through them. */
  public static async *list(
    token: string,
    conditions: Omit<GetDevicesQueryVariables, "sort" | "skip">,
  ) {
    const seen = new Set<string>();
    // Between two pages, obniz Cloud can leave out devices that have the same creation time as
    // others. That cannot happen in the order of the IDs, which finds the ones that are missing.
    for (const sort of ["created_at", "id"]) {
      let page: GetDevicesQuery["devices"];
      let skip = 0;
      do {
        const query = { ...conditions, sort, skip };
        page = (await getClientSdk(token).getDevices(query)).devices;
        for (const edge of page?.edges ?? []) {
          if (!edge?.node || seen.has(edge.node.id)) continue;
          seen.add(edge.node.id);
          yield toInfo(edge.node);
        }
        skip += page?.edges.length ?? 0;
      } while (page?.edges.length && page.pageInfo.hasNextPage);
      if (seen.size >= (page?.totalCount ?? 0)) return;
    }
  }

  public static async update(token: string, input: DeviceUpdateInput) {
    const answer = await getClientSdk(token).updateDevice({ device: input });
    return toInfo(answer.updateDevice);
  }

  public static async installApp(
    token: string,
    id: string,
    app: string,
    configs: Record<string, string>,
  ) {
    const config = toList(configs);
    const answer = await getClientSdk(token).installApp({ id, app, config });
    return toInfo(answer.installApp);
  }

  /** Replaces all settings of the installed app. */
  public static async configureApp(
    token: string,
    id: string,
    configs: Record<string, string>,
  ) {
    const config = toList(configs);
    const answer = await getClientSdk(token).configureApp({ id, config });
    return toInfo(answer.updateDeviceSettingsForInstalledApp);
  }

  private static async permission(token: string) {
    const permission = await getClientSdk(token).getTokenPermission();
    return permission.token?.device ?? "none";
  }
}

/** When obniz Cloud cannot read an ID, it answers with other devices. */
function pick<Node extends { id: string }>(
  answer: { devices: { edges: ({ node: Node | null } | null)[] } | null },
  id: string,
): Node {
  const found = answer.devices?.edges.find((edge) => edge?.node?.id === id);
  if (!found?.node) {
    throw new CliError(
      `device ${id} was not found in your devices.`,
      ExitCode.NotFound,
    );
  }
  return found.node;
}

/** The fields of the API, with the ones that hold JSON or a time in a usable form. */
function toInfo(details: DeviceDetailsFragment | null) {
  if (!details) throw new CliError("obniz Cloud returned no device.");
  const { deviceLiveInfo, ...device } = details;
  return {
    ...device,
    serialCode: device.serialCode?.serialCode ?? null,
    metadata: (JSON.parse(device.metadata) ?? {}) as Record<string, string>,
    configs: readConfigs(device.configs),
    createdAt: toIso(device.createdAt),
    registeredAt: toIso(device.registeredAt),
    deviceLiveInfo: deviceLiveInfo && {
      ...deviceLiveInfo,
      onlineAt: toIso(deviceLiveInfo.onlineAt),
      offlineAt: toIso(deviceLiveInfo.offlineAt),
    },
  };
}

/** The settings of the installed app. Everything that is not a text is left over from old versions. */
function readConfigs(json: string): Record<string, string> {
  return Object.fromEntries(
    Object.entries(JSON.parse(json) ?? {}).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

const toList = (configs: Record<string, string>) =>
  Object.entries(configs).map(([key, value]) => ({ key, value }));

const toIso = (time: string | number | null | undefined) =>
  time == null ? null : new Date(time).toISOString();
