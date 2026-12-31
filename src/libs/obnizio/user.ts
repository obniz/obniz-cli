import { getClientSdk } from "./sdk.js";

export default async (token: string) => {
  const { user } = await getClientSdk(token).currentUser();
  return user;
};
