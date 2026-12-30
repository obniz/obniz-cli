/** Prints rows in columns. Free texts belong in the last one, which needs no width. */
export function printTable(rows: string[][]) {
  // A text from obniz Cloud must not be able to control the terminal.
  const cells = rows.map((row) =>
    row.map((cell) => cell.replace(/\p{Cc}+/gu, " ")),
  );
  const widths = cells.reduce<number[]>(
    (widths, row) =>
      row.map((cell, i) => Math.max(cell.length, widths[i] ?? 0)),
    [],
  );
  for (const row of cells) {
    const line = row.map((cell, i) => cell.padEnd(widths[i])).join("  ");
    console.log(line.trimEnd());
  }
}
