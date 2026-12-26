import type { Command } from "./define.js";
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
  FlashCreateCommand,
  FlashCommand,
  ConfigCommand,
  ConfigViaWifiCommand,
  EraseCommand,
  ListCommand,
  SerialLogCommand,
  SerialPortsCommand,
  OperationListCommand,
  OperationInfoCommand,
];
