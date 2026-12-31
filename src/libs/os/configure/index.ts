import { chalkStderr as chalk } from "chalk";
import semver from "semver";
import type { SerialPortSelect } from "../../../types.js";
import { getLogger } from "../../logger/index.js";
import { type Spinner, startSpinner } from "../../spinner.js";
import { ObnizOsInteractiveSerial } from "../serial/interactive_serial.js";

export type NetworkType =
  "wirelesslan" | "wifimesh" | "wiredlan" | "cellularmodule";

export interface NetworkConfig {
  net: NetworkType;
  wifi?: unknown;
  wifimesh?: unknown;
  ether?: unknown;
  cellular?: unknown;
  passkey?: string;
  wifi_channel?: string;
}

export interface NetworkConfigBefore3_5_0 {
  networks: Array<{
    type: "wifi" | "ethernet" | "cellular";
    settings: NetworkSettingsBefore3_5_0;
  }>;
}

export interface NetworkSettingsBefore3_5_0 {
  ssid?: string;
  password?: string;
  meshid?: string;

  hidden?: boolean;
  dhcp?: boolean;
  static_ip?: string;
  subnetmask?: string;
  default_gateway?: string;
  dns?: string;
  proxy?: boolean;
  proxy_address?: string;
  proxy_port?: number;
}

export interface DeviceKey {
  obnizId: string;
  devicekey: string;
}

/** Writes the device key and the network settings through the serial console of obnizOS. */
export const execConfig = async (
  {
    deviceConfig,
    networkConfig,
  }: {
    deviceConfig: DeviceKey | null;
    networkConfig: NetworkConfig | NetworkConfigBefore3_5_0 | null;
  },
  port: SerialPortSelect,
  usingOperation: boolean,
): Promise<{ obnizId: string; version: string } | null> => {
  const logger = getLogger();
  let spinner = startSpinner(
    `Configure: Opening Serial Port ${chalk.green(port.portname)}`,
  );
  const interactiveSerial = new ObnizOsInteractiveSerial({
    portname: port.portname,
    stdout: (text) => logger.debug(text),
    progress: (text, { keep } = {}) => {
      logger.debug(text);
      if (keep) {
        spinner.text = text;
      } else {
        spinner.succeed();
        spinner = startSpinner(`Configure: ${text}`);
      }
    },
  });

  let info = null;
  try {
    await interactiveSerial.open();

    // config devicekey
    if (deviceConfig) {
      await interactiveSerial.setDeviceKey(deviceConfig.devicekey);
    }

    // config network
    if (networkConfig) {
      // detect Target obnizOS
      info = await interactiveSerial.detectedObnizOSVersion();
      spinner.succeed(
        `Configure: Detect Target obnizOS. version=${chalk.green(info.version)} ${chalk.green(info.obnizId)}`,
      );

      if (semver.satisfies(info.version, ">=3.5.0")) {
        await execNetworkConfigUpper3_5_0(
          networkConfig as NetworkConfig,
          interactiveSerial,
        );
      } else {
        if (usingOperation) {
          throw new Error(`Cannot use operation on obnizOS ver < 3.5.0`);
        }
        await execNetworkConfigUnder3_5_0(
          networkConfig as NetworkConfigBefore3_5_0,
          interactiveSerial,
          spinner,
        );
      }
    }
  } catch (e) {
    logger.error(interactiveSerial.totalReceived);
    spinner.fail(`Configure: Failed ${e}`);
    throw e;
  } finally {
    await interactiveSerial.close();
  }

  spinner.succeed(`Configure: Success`);
  return info;
};

async function execNetworkConfigUpper3_5_0(
  networkConfig: NetworkConfig,
  interactiveSerial: ObnizOsInteractiveSerial,
) {
  if ("networks" in networkConfig) {
    throw new Error(
      `You can't use older version of network configuration json file.`,
    );
  }
  // menu mode and json flashing enabled device.
  await interactiveSerial.setAllFromMenu(networkConfig);
}

async function execNetworkConfigUnder3_5_0(
  networkConfig: NetworkConfigBefore3_5_0,
  interactiveSerial: ObnizOsInteractiveSerial,
  spinner: Spinner,
) {
  if (!("networks" in networkConfig)) {
    throw new Error(
      `please provide "networks". see more detail at example json file`,
    );
  }

  // virtual UI.
  const networks = networkConfig.networks;
  if (!Array.isArray(networks)) {
    throw new Error(`"networks" must be an array`);
  }
  if (networks.length !== 1) {
    throw new Error(`"networks" must have single object in array.`);
  }
  const network = networks[0];
  const type = network.type;
  const settings = network.settings;
  await interactiveSerial.setNetworkType(type);
  if (type === "wifi") {
    await interactiveSerial.setWiFi(settings);
  } else {
    spinner.fail(`Configure: Not Supported Network Type ${type}`);
    throw new Error(
      `obniz-cli not supporting settings for ${type} right now. wait for future release`,
    );
  }
}
