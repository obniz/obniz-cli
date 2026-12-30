import { SerialGuess } from "../../libs/os/serial/guess.js";
import { describePort } from "../common/prepare_port.js";
import { defineCommand } from "../define.js";

export const SerialPortsCommand = defineCommand({
  name: "os ports",
  formerName: "os:ports",
  summary: "List the serial ports of this machine",
  group: "obnizOS:",
  options: {},
  run: async () => (await SerialGuess()).ports,
  show(ports) {
    console.log(`===Founded Serial Ports===`);
    for (const port of ports) console.log(describePort(port));
  },
});

export const PortsCommand = () => SerialPortsCommand.execute({});
