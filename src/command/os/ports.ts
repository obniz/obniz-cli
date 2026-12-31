import { SerialGuess } from "../../libs/os/serial/guess.js";
import type { SerialPortInfo } from "../../types.js";
import { describePort } from "../common/prepare_port.js";
import { defineCommand } from "../define.js";

export const PortsCommand = async (): Promise<SerialPortInfo[]> => {
  const { ports } = await SerialGuess();
  console.log(`===Founded Serial Ports===`);
  for (const port of ports) console.log(describePort(port));
  return ports;
};

export const SerialPortsCommand = defineCommand({
  name: "os:ports",
  summary: "List the serial ports of this machine",
  group: "obnizOS:",
  options: {},
  run: PortsCommand,
});
