import { getDefaultStorage } from "../../libs/storage.js";
import { defineCommand } from "../define.js";

export const LogoutCommand = async () => {
  getDefaultStorage().set("token", null);
  console.log(`Signed out`);
};

export const SignOutCommand = defineCommand({
  name: "signout",
  summary: "Sign out",
  group: "Account:",
  options: {},
  run: LogoutCommand,
});
