import type Obniz from "obniz";
import { defineCommand, option } from "../define.js";
import { deviceArgument, tokenOption } from "../options.js";
import { checkPins, GROUP, number, pin, useDevice } from "./use_device.js";

const i2cOptions = {
  sda: option({ flags: "--sda <pin>", help: "pin of SDA (required)" }, pin()),
  scl: option({ flags: "--scl <pin>", help: "pin of SCL (required)" }, pin()),
  clock: option(
    { flags: "--clock <hertz>", help: "speed of the bus (default: 100000)" },
    number().int().min(1).max(1_000_000).default(100_000),
  ),
  ...tokenOption,
};

const addressArgument = {
  address: option(
    { flags: "<address>", help: "address of the part, such as 0x68" },
    number().int().min(0).max(0x7f),
  ),
};

function start(
  obniz: Obniz,
  { sda, scl, clock }: { sda: number; scl: number; clock: number },
) {
  checkPins(obniz, [sda, scl]);
  const i2c = obniz.getFreeI2C();
  i2c.start({ mode: "master", sda, scl, clock });
  return i2c;
}

const hex = (byte: number) => `0x${byte.toString(16).padStart(2, "0")}`;

export const I2cReadCommand = defineCommand({
  name: "i2c read",
  summary: "Read bytes from a part on the I2C bus",
  group: GROUP,
  options: {
    ...deviceArgument,
    ...addressArgument,
    length: option(
      { flags: "<length>", help: "how many bytes" },
      number().int().min(1).max(1024),
    ),
    ...i2cOptions,
  },
  async run({ address, length, sda, scl, clock, ...args }) {
    const data = await useDevice(
      args,
      async (obniz) =>
        await start(obniz, { sda, scl, clock }).readWait(address, length),
    );
    return { id: args.id, address, data };
  },
  show: ({ data }) => console.log(data.map(hex).join(" ")),
});

export const I2cWriteCommand = defineCommand({
  name: "i2c write",
  summary: "Write bytes to a part on the I2C bus",
  group: GROUP,
  options: {
    ...deviceArgument,
    ...addressArgument,
    data: option(
      { flags: "<bytes...>", help: "the bytes, such as 0x6b 0" },
      number().int().min(0).max(0xff).array().max(1024),
    ),
    ...i2cOptions,
  },
  async run({ address, data, sda, scl, clock, ...args }) {
    await useDevice(args, async (obniz) =>
      start(obniz, { sda, scl, clock }).write(address, data),
    );
    return { id: args.id, address, data };
  },
  show: ({ address, data }) =>
    console.log(`Wrote ${data.map(hex).join(" ")} to ${hex(address)}.`),
});
