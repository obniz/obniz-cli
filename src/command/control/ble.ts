import { CliError } from "../../errors.js";
import { printTable } from "../common/table.js";
import { defineCommand, option } from "../define.js";
import { deviceArgument, tokenOption } from "../options.js";
import { GROUP, number, useDevice } from "./use_device.js";

export const BleScanCommand = defineCommand({
  name: "ble scan",
  summary: "List the Bluetooth LE devices around a device",
  group: GROUP,
  options: {
    ...deviceArgument,
    duration: option(
      {
        flags: "--duration <seconds>",
        help: "how long to listen (default: 10)",
      },
      number().positive().default(10),
    ),
    ...tokenOption,
  },
  async run({ duration, ...args }) {
    return await useDevice({ ...args, seconds: duration }, async (obniz) => {
      if (!obniz.ble) {
        throw new CliError(`${obniz.id} (${obniz.hw}) has no Bluetooth LE.`);
      }
      // The Bluetooth of obnizOS 8 needs obniz.js 5.
      if (Number.parseInt(obniz.firmware_ver ?? "") >= 8) {
        throw new CliError(
          `${obniz.id} has obnizOS ${obniz.firmware_ver}. ble scan works with obnizOS 3 to 7.`,
        );
      }
      await obniz.ble.initWait();
      const found = await obniz.ble.scan.startAllWait(
        {},
        {
          duration,
          waitBothAdvertisementAndScanResponse: false,
        },
      );
      return found.map((peripheral) => ({
        address: peripheral.address,
        addressType: peripheral.address_type,
        rssi: peripheral.rssi,
        // obniz.js takes each byte for a letter.
        name:
          peripheral.localName &&
          Buffer.from(peripheral.localName, "latin1").toString(),
        services: peripheral.advertisementServiceUuids(),
        iBeacon: peripheral.iBeacon,
        advertisement: hex(peripheral.adv_data),
        scanResponse: hex(peripheral.scan_resp),
      }));
    });
  },
  show(found) {
    if (found.length === 0) return console.error("Nothing was found.");
    printTable([
      ["ADDRESS", "RSSI", "NAME"],
      ...found.map(({ address, rssi, name }) => [
        address,
        `${rssi}`,
        name ?? "",
      ]),
    ]);
  },
});

const hex = (bytes: number[] | null) =>
  bytes && Buffer.from(bytes).toString("hex");
