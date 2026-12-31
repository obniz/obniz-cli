import { z } from "zod";
import { defineCommand, option } from "../define.js";
import { deviceArgument, tokenOption } from "../options.js";
import { checkPins, GROUP, number, pin, useDevice } from "./use_device.js";

const pinArgument = {
  pin: option(
    { flags: "<pin>", help: "number of the pin, such as 0 for io0" },
    pin(),
  ),
};

export const IoReadCommand = defineCommand({
  name: "io read",
  summary: "Show whether a pin is on or off",
  description:
    "Shows whether a pin is on or off. The pin becomes an input, so an output on it ends.",
  group: GROUP,
  options: { ...deviceArgument, ...pinArgument, ...tokenOption },
  async run({ pin, ...args }) {
    const value = await useDevice(args, async (obniz) => {
      checkPins(obniz, [pin]);
      return await obniz.getIO(pin).inputWait();
    });
    return { id: args.id, pin, value };
  },
  show: ({ value }) => console.log(value ? "on" : "off"),
});

export const IoWriteCommand = defineCommand({
  name: "io write",
  summary: "Turn a pin on or off",
  description: "Turns a pin on or off. It stays like that after the command.",
  group: GROUP,
  options: {
    ...deviceArgument,
    ...pinArgument,
    value: option(
      { flags: "<on|off>", help: "what the pin is from now on" },
      z
        .enum(["on", "off"], { error: "must be on or off" })
        .transform((value) => value === "on"),
    ),
    ...tokenOption,
  },
  async run({ pin, value, ...args }) {
    await useDevice(args, async (obniz) => {
      checkPins(obniz, [pin]);
      obniz.getIO(pin).output(value);
    });
    return { id: args.id, pin, value };
  },
  show: ({ id, pin, value }) =>
    console.log(`io${pin} of ${id} is ${value ? "on" : "off"}.`),
});

export const AdReadCommand = defineCommand({
  name: "ad read",
  summary: "Show the voltage of a pin",
  group: GROUP,
  options: { ...deviceArgument, ...pinArgument, ...tokenOption },
  async run({ pin, ...args }) {
    const voltage = await useDevice(args, async (obniz) => {
      checkPins(obniz, [pin], "ad");
      return await obniz.getAD(pin).getWait();
    });
    return { id: args.id, pin, voltage };
  },
  show: ({ voltage }) => console.log(`${voltage} V`),
});

export const PwmWriteCommand = defineCommand({
  name: "pwm write",
  summary: "Put a PWM signal on a pin",
  description:
    "Puts a PWM signal on a pin, for example to dim an LED or to move a servo motor. It goes on after the command.",
  group: GROUP,
  options: {
    ...deviceArgument,
    ...pinArgument,
    duty: option(
      { flags: "<duty>", help: "how much of the time it is on, in percent" },
      number().min(0).max(100),
    ),
    freq: option(
      { flags: "--freq <hertz>", help: "frequency (default: 1000)" },
      number().int().min(1).max(80_000_000).default(1000),
    ),
    unit: option(
      {
        flags: "--unit <number>",
        help: "PWM unit to use. Each one drives one pin, so another pin needs another one (default: 0)",
      },
      number().int().min(0).default(0),
    ),
    ...tokenOption,
  },
  async run({ pin, duty, freq, unit, ...args }) {
    await useDevice(args, async (obniz) => {
      checkPins(obniz, [pin]);
      checkPins(obniz, [unit], "pwm");
      const pwm = obniz[`pwm${unit}` as "pwm0"]!;
      pwm.start({ io: pin });
      pwm.freq(freq);
      pwm.duty(duty);
    });
    return { id: args.id, pin, duty, freq, unit };
  },
  show: ({ id, pin, duty, freq }) =>
    console.log(`io${pin} of ${id} is on for ${duty} % at ${freq} Hz.`),
});
