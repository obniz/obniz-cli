import { CliError, ExitCode } from "../../errors.js";
import { getClientSdk } from "../../libs/obnizio/sdk.js";
import User from "../../libs/obnizio/user.js";
import { PrepareToken } from "../common/prepare_token.js";
import { defineCommand } from "../define.js";
import { tokenOption } from "../options.js";

export const WhoAmICommand = defineCommand({
  name: "auth status",
  formerName: "user:info",
  summary: "Show who is signed in, and with which permissions",
  group: "Account:",
  options: tokenOption,
  async run(args) {
    const token = PrepareToken(args);
    const permission = (await getClientSdk(token).getTokenPermission()).token;
    if (!permission?.type) {
      throw new CliError(
        "obniz Cloud does not know this token.",
        ExitCode.Auth,
      );
    }
    const { type, ...permissions } = permission;
    // An API key may work without the permission to read the user.
    const user = permissions.user === "none" ? null : await User(token);
    return {
      user: user && { name: user.name, email: user.email },
      type,
      permissions,
    };
  },
  show({ user, type, permissions }) {
    if (user) {
      console.log(`Signin In User`);
      console.log(` name : ${user.name}`);
      console.log(` email: ${user.email}`);
    }
    console.log(`Permissions (${type})`);
    for (const [name, value] of Object.entries(permissions)) {
      console.log(` ${name}: ${value}`);
    }
  },
});

export const UserInfoCommand = (input: { token?: string } = {}) =>
  WhoAmICommand.execute(input);
