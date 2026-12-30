import { chalkStderr as chalk } from "chalk";
import { DefaultParams } from "../../defaults.js";
import { CliError, ExitCode } from "../../errors.js";
import { getLogger } from "../../libs/logger/index.js";
import { SerialGuess } from "../../libs/os/serial/guess.js";
import type { SerialPortInfo, SerialPortSelect } from "../../types.js";
import { canAsk, select } from "./prompt.js";

export const PreparePort = async (input: {
  port?: string;
  baud?: number;
}): Promise<SerialPortSelect> => {
  const portname = await choosePort(input.port);
  const baud = input.baud ?? DefaultParams.BAUD;
  getLogger().log(
    `Serial Port: decided ${chalk.green(portname)} baudrate ${baud}`,
  );
  return { portname, baud };
};

async function choosePort(wanted: string | undefined): Promise<string> {
  const { portname: guessed, ports } = await SerialGuess();
  if (ports.length === 0) {
    throw new CliError(
      "No serial port was found. Connect the device, and check the cable and the driver.",
      ExitCode.NotFound,
    );
  }

  let problem: string;
  let exitCode: ExitCode = ExitCode.NotFound;
  if (!wanted) {
    problem = `No serial port specified.`;
    exitCode = ExitCode.Usage;
  } else if (wanted === "AUTO") {
    if (guessed) return guessed;
    problem = `None of the serial ports looks like an obniz device.`;
  } else {
    if (ports.some((port) => port.path === wanted)) return wanted;
    problem = `The serial port ${wanted} was not found.`;
  }

  if (!canAsk()) {
    const list = ports.map((port) => `\n  ${describePort(port)}`).join("");
    throw new CliError(
      `${problem} Choose one with --port, or AUTO to find one:${list}`,
      exitCode,
    );
  }
  getLogger().log(chalk.yellow(problem));
  return await select({
    message: "Serial Ports available on your machine",
    choices: ports.map((port) => ({
      name: describePort(port),
      value: port.path,
    })),
    default: guessed,
  });
}

export const describePort = ({ path, manufacturer }: SerialPortInfo) =>
  manufacturer ? `${path} (${manufacturer})` : path;
