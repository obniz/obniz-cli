import { z } from "zod";
import { loadSerialPort } from "../../libs/usb.js";
import { PreparePort } from "../common/prepare_port.js";
import { defineCommand, option } from "../define.js";
import { serialOptions } from "../options.js";

/** The speed at which obnizOS writes its log. */
const BAUD = 115200;

export const LogCommand = async ({ portname }: { portname: string }) => {
  const SerialPort = await loadSerialPort();
  await new Promise<void>((resolve, reject) => {
    const serialport = new SerialPort({ path: portname, baudRate: BAUD });
    serialport.on("data", (data: Buffer) => process.stdout.write(data));
    serialport.on("error", reject);
    // Nobody reads the output any more, as in "obniz os monitor | head".
    process.stdout.once("error", () => serialport.close());
    // With an error when the device has been unplugged.
    serialport.on("close", (error?: Error | null) =>
      error ? reject(error) : resolve(),
    );
  });
};

export const SerialLogCommand = defineCommand({
  name: "os monitor",
  formerName: "os:log",
  summary: "Show what a device writes to its serial port, until Ctrl+C",
  group: "obnizOS:",
  options: {
    port: serialOptions.port,
    baud: option(
      { flags: "-b, --baud <rate>", help: "has no effect here", hidden: true },
      z.unknown().optional(),
    ),
  },
  async run({ port }) {
    await LogCommand(await PreparePort({ port, baud: BAUD }));
  },
});
