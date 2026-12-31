declare module "node-wifi" {
  const wifi: {
    init(options: { iface: string | null }): void;
    scan(
      callback: (error: Error | null, networks: { ssid: string }[]) => void,
    ): void;
    connect(access: { ssid: string }): Promise<void>;
  };
  export default wifi;
}
