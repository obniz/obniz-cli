export const GraphQLURL =
  process.env.API_HOST || `https://api.obniz.com/v1/graphql`;
export const ObnizIOURL =
  process.env.OBNIZIO_HOST || `https://console.obniz.com`;
/** Where obniz.js connects to a device. */
export const ObnizServerURL = process.env.OBNIZ_SERVER || `wss://obniz.io`;
