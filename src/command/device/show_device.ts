import type { DeviceInfo } from "../../libs/obnizio/device.js";
import { printTable } from "../common/table.js";

/** "online", "offline", or that the device is switched off on obniz Cloud. */
export const stateOf = ({ status, deviceLiveInfo }: DeviceInfo) => {
  if (status !== "active") return status;
  return deviceLiveInfo?.isOnline ? "online" : "offline";
};

/** In the time zone of the user: 2026-01-31 12:34:56 */
export const formatTime = (iso: string) =>
  new Date(iso).toLocaleString("sv-SE");

export function showDevice(device: DeviceInfo) {
  const { deviceLiveInfo: live, pingInterval } = device;
  const since = live?.isOnline ? live.onlineAt : (live?.offlineAt ?? null);
  const network = live?.connectedNetwork;
  const signal = network?.wifi ?? network?.wifimesh ?? network?.cellular;
  printTable([
    ["obnizID", device.id],
    ["Description", device.description],
    [
      "Connection",
      `${stateOf(device)}${since ? ` since ${formatTime(since)}` : ""}`,
    ],
    ...(network
      ? [
          [
            "Network",
            [
              network.net,
              network.wifi?.ssid,
              signal?.rssi && `${signal.rssi} dBm`,
              network.local_ip,
            ]
              .filter(Boolean)
              .join(", "),
          ],
        ]
      : []),
    ...(live?.otaProgress != null ? [["Update", `${live.otaProgress} %`]] : []),
    ["Hardware", device.hardware],
    ["obnizOS", device.osVersion],
    ["Region", device.region],
    ["Serial code", device.serialCode ?? "none"],
    [
      "Registered",
      device.registeredAt ? formatTime(device.registeredAt) : "no",
    ],
    ["Online check", pingInterval ? `every ${pingInterval} min` : "auto"],
    ["Webhook URL", device.webhookUrl ?? "none"],
    ["Metadata", JSON.stringify(device.metadata)],
    ["App settings", JSON.stringify(device.configs)],
  ]);
}
