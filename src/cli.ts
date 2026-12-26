#!/usr/bin/env node
// Imports nothing by itself, so that an old Node.js gets this message instead of a syntax error.

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(
    `obniz-cli needs Node.js 22.13 or later. This is ${process.version}. Get a newer one from https://nodejs.org/`,
  );
  process.exit(1);
}

const { main } = await import("./main.js");
const exitCode = await main(process.argv.slice(2));

// Open serial ports and prompts would keep the process alive, so end it here,
// but only after everything has been written.
await Promise.all(
  [process.stdout, process.stderr].map(
    (stream) => new Promise((resolve) => stream.write("", resolve)),
  ),
);
process.exit(exitCode);
