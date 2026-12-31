import { CliError, ExitCode } from "../../errors.js";
import { findToken } from "../../libs/obnizio/sdk.js";

export const PrepareToken = (input: { token?: string }): string => {
  const token = findToken(input.token);
  if (!token) {
    throw new CliError(
      "Not signed in. Run 'obniz-cli signin', or give an API key with OBNIZ_TOKEN or --token.",
      ExitCode.Auth,
    );
  }
  return token;
};
