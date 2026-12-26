import { CliError, ExitCode } from "../../errors.js";
import User from "../../libs/obnizio/user.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand } from "../define.js";
import { tokenOption } from "../options.js";

export const UserInfoCommand = async (input: { token?: string } = {}) => {
  const token = PrepareToken(input);
  console.log(`Contacting to obniz Cloud...`);

  const user = await User(token);
  if (!user) {
    throw new CliError(
      "This sign-in or API key does not belong to a user.",
      ExitCode.Auth,
    );
  }
  console.log(`Signin In User`);
  console.log(` name : ${user.name}`);
  console.log(` email: ${user.email}`);
};

export const WhoAmICommand = defineCommand({
  name: "user:info",
  summary: "Show who is signed in",
  group: "Account:",
  options: tokenOption,
  run: UserInfoCommand,
});
