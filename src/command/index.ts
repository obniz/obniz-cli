import { ApiMutateCommand, ApiQueryCommand } from "./api/request.js";
import { AppConfigCommand } from "./app/config.js";
import { AppInstallCommand } from "./app/install.js";
import { AppUninstallCommand } from "./app/uninstall.js";
import { CompletionCommand } from "./completion.js";
import { BleScanCommand } from "./control/ble.js";
import { DisplayClearCommand, DisplayPrintCommand } from "./control/display.js";
import { I2cReadCommand, I2cWriteCommand } from "./control/i2c.js";
import {
  LuaReplCommand,
  LuaRunCommand,
  LuaWriteCommand,
} from "./control/lua.js";
import {
  AdReadCommand,
  IoReadCommand,
  IoWriteCommand,
  PwmWriteCommand,
} from "./control/pins.js";
import { RunCommand } from "./control/run.js";
import {
  StorageFormatCommand,
  StorageListCommand,
  StoragePullCommand,
  StoragePushCommand,
} from "./control/storage.js";
import { UartReadCommand, UartWriteCommand } from "./control/uart.js";
import type { Command } from "./define.js";
import { DeviceGetCommand } from "./device/get.js";
import { DeviceListCommand } from "./device/list.js";
import { DeviceOtaCommand } from "./device/ota.js";
import { DeviceRebootCommand } from "./device/reboot.js";
import { DeviceRegisterCommand } from "./device/register.js";
import { DeviceUpdateCommand } from "./device/update.js";
import { DeviceWatchCommand } from "./device/watch.js";
import { OperationInfoCommand } from "./operation/info.js";
import { OperationListCommand } from "./operation/list.js";
import { ConfigCommand } from "./os/config.js";
import { ConfigViaWifiCommand } from "./os/config_via_wifi.js";
import { EraseCommand } from "./os/erase.js";
import { FlashCommand } from "./os/flash.js";
import { FlashCreateCommand } from "./os/flashcreate.js";
import { ListCommand } from "./os/list.js";
import { SerialLogCommand } from "./os/log.js";
import { SerialPortsCommand } from "./os/ports.js";
import { WhoAmICommand } from "./user/info.js";
import { SignInCommand } from "./user/login.js";
import { SignOutCommand } from "./user/logout.js";

/** All commands, in the order of the help text. */
export const commands: Command[] = [
  SignInCommand,
  SignOutCommand,
  WhoAmICommand,
  DeviceListCommand,
  DeviceGetCommand,
  DeviceWatchCommand,
  DeviceRegisterCommand,
  DeviceUpdateCommand,
  DeviceOtaCommand,
  DeviceRebootCommand,
  RunCommand,
  IoReadCommand,
  IoWriteCommand,
  AdReadCommand,
  PwmWriteCommand,
  I2cReadCommand,
  I2cWriteCommand,
  UartReadCommand,
  UartWriteCommand,
  DisplayPrintCommand,
  DisplayClearCommand,
  BleScanCommand,
  LuaRunCommand,
  LuaWriteCommand,
  LuaReplCommand,
  StorageListCommand,
  StoragePullCommand,
  StoragePushCommand,
  StorageFormatCommand,
  AppInstallCommand,
  AppConfigCommand,
  AppUninstallCommand,
  OperationListCommand,
  OperationInfoCommand,
  FlashCreateCommand,
  FlashCommand,
  ConfigCommand,
  ConfigViaWifiCommand,
  EraseCommand,
  ListCommand,
  SerialLogCommand,
  SerialPortsCommand,
  ApiQueryCommand,
  ApiMutateCommand,
  CompletionCommand,
];
