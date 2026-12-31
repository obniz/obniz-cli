import type { SerialPort } from "serialport";
import { CliError, ExitCode } from "../../../errors.js";
import type { SerialPortInfo } from "../../../types.js";
import { loadSerialPort } from "../../usb.js";

/**
 * A serial port in the form that browsers give to a page, because esptool-js is made for them.
 * It has only what esptool-js uses.
 */
export class WebSerialPort {
  readable: ReadableStream<Uint8Array> | null = null;
  writable: WritableStream<Uint8Array> | null = null;
  /** The port was closed from outside: somebody has pulled out the cable. */
  isLost = false;

  /** Exists from open() on. */
  private port?: SerialPort;
  private dtr = true;
  private rts = true;

  static async find(portname: string): Promise<WebSerialPort> {
    const ports = await (await loadSerialPort()).list();
    const info = ports.find(({ path }) => path === portname);
    if (!info) {
      throw new CliError(
        `The serial port ${portname} was not found.`,
        ExitCode.NotFound,
      );
    }
    return new WebSerialPort(info);
  }

  constructor(private readonly info: SerialPortInfo) {}

  /** The USB port of a chip itself needs other signals than a separate USB chip to start its bootloader. */
  getInfo() {
    return {
      usbVendorId: fromHex(this.info.vendorId),
      usbProductId: fromHex(this.info.productId),
    };
  }

  async open({ baudRate }: { baudRate: number }) {
    const SerialPort = await loadSerialPort();
    const { path } = this.info;
    const port = new SerialPort({ path, baudRate, autoOpen: false });
    await finished((done) => port.open(done));
    this.port = port;
    this.isLost = false;
    // Opening the port switches both on.
    this.dtr = true;
    this.rts = true;

    // Whoever waits for the port learns at once that it is closed.
    const closed = new Promise<never>((_, reject) => {
      port.once("close", (error?: Error | null) => {
        if (error) this.isLost = true;
        reject(error ?? new Error("The serial port is closed."));
      });
    });
    closed.catch(() => {});
    // The step that failed reports it. Without a listener it would end the program.
    port.on("error", () => {});

    this.readable = new ReadableStream({
      start(controller) {
        port.on("data", (data: Uint8Array) => controller.enqueue(data));
        closed.catch((error) => controller.error(error));
      },
      cancel() {
        port.removeAllListeners("data");
      },
    });
    this.writable = new WritableStream({
      write: (data) =>
        Promise.race([closed, finished((done) => port.write(data, done))]),
    });
  }

  /** serialport switches on what it is not told, so it always gets both. */
  async setSignals({
    dataTerminalReady: dtr = this.dtr,
    requestToSend: rts = this.rts,
  }) {
    this.dtr = dtr;
    this.rts = rts;
    await finished((done) => this.port!.set({ dtr, rts }, done));
  }

  /** Browsers do not have this. With it, esptool-js does not have to open the port again. */
  async setBaudRate(baudRate: number) {
    await finished((done) => this.port!.update({ baudRate }, done));
  }

  async close() {
    const { port } = this;
    if (port?.isOpen) await finished((done) => port.close(done));
  }
}

const fromHex = (id: string | undefined) => (id ? parseInt(id, 16) : undefined);

/** Waits for a function that calls back when it is done. */
const finished = (start: (done: (error?: Error | null) => void) => void) =>
  new Promise<void>((resolve, reject) =>
    start((error) => (error ? reject(error) : resolve())),
  );
