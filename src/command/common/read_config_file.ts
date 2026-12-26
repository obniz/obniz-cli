import fs from "node:fs";
import path from "node:path";
import { CliError, ExitCode } from "../../errors.js";

export const readConfigFile = (file: string): object => {
  const filepath = path.resolve(file);
  let text: string;
  try {
    text = fs.readFileSync(filepath, "utf8");
  } catch (cause) {
    const missing = (cause as NodeJS.ErrnoException).code === "ENOENT";
    throw new CliError(
      `config file ${filepath} ${missing ? "does not exist" : "cannot be read"}`,
      ExitCode.Usage,
      { cause },
    );
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (cause) {
    throw new CliError(
      `config file ${filepath} is not valid JSON: ${(cause as Error).message}`,
      ExitCode.Usage,
      { cause },
    );
  }
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw new CliError(
      `config file ${filepath} does not contain a JSON object`,
      ExitCode.Usage,
    );
  }
  return json;
};
