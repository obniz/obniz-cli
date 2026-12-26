import { CliError, ExitCode } from "../../errors.js";
import { OperationResult } from "../../libs/obnizio/operation_result.js";
import { OperationSetting } from "../../libs/obnizio/operation_setting.js";
import {
  type DeviceKey,
  execConfig,
  type NetworkConfig,
  type NetworkConfigBefore3_5_0,
} from "../../libs/os/configure/index.js";
import type { SerialPortSelect } from "../../types.js";
import {
  type OperationWork,
  PrepareConfigFromOperation,
} from "./prepare_config_from_operation.js";
import { PrepareDevicekey } from "./prepare_devicekey.js";
import { readConfigFile } from "./read_config_file.js";

interface Configuration {
  deviceConfig: DeviceKey | null;
  networkConfig: NetworkConfig | NetworkConfigBefore3_5_0 | null;
  operation: OperationWork | null;
}

/** Collects what has to be written to obnizOS after it is on the device. Null when nothing is given. */
export async function prepareConfiguration(input: {
  devicekey?: string;
  id?: string;
  obniz_id?: string;
  config?: string;
  operation?: string;
  indication?: string;
  token?: string;
}): Promise<Configuration | null> {
  if (input.config && input.operation) {
    throw new CliError(
      `You can't use both config file and operation setting at the same time.`,
      ExitCode.Usage,
    );
  }
  const file = input.config
    ? (readConfigFile(input.config) as NetworkConfig | NetworkConfigBefore3_5_0)
    : null;
  const deviceConfig = await PrepareDevicekey(input);
  const operation = await PrepareConfigFromOperation(input);
  const networkConfig = file ?? operation?.networkConfig ?? null;
  return deviceConfig || networkConfig
    ? { deviceConfig, networkConfig, operation }
    : null;
}

/** Writes the configuration, and reports the work to the operation if it is part of one. */
export async function configure(
  port: SerialPortSelect,
  { operation, ...config }: Configuration,
) {
  if (operation) {
    await OperationSetting.updateStatus(
      operation.token,
      operation.operationSettingId,
    );
  }
  const info = await execConfig(config, port, Boolean(operation));
  if (info && operation) {
    await OperationResult.createWriteSuccess(
      operation.token,
      operation.operationSettingId,
      info.obnizId,
    );
  }
}
