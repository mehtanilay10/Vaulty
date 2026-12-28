import { afterEach, describe, expect, it } from "vitest";

import { getBrokerEndpointsConfig } from "./config";

describe("broker endpoints config", () => {
  const prevZerodhaApi = process.env.ZERODHA_API_BASE_URL;
  const prevUpstoxApi = process.env.UPSTOX_API_BASE_URL;
  const prevNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (prevZerodhaApi !== undefined) process.env.ZERODHA_API_BASE_URL = prevZerodhaApi;
    else delete process.env.ZERODHA_API_BASE_URL;
    if (prevUpstoxApi !== undefined) process.env.UPSTOX_API_BASE_URL = prevUpstoxApi;
    else delete process.env.UPSTOX_API_BASE_URL;
    (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
  });

  it("returns default official HTTPS URLs when env vars are unset", () => {
    delete process.env.ZERODHA_API_BASE_URL;
    delete process.env.UPSTOX_API_BASE_URL;
    const cfg = getBrokerEndpointsConfig();
    expect(cfg.zerodhaApiBaseUrl).toBe("https://api.kite.trade");
    expect(cfg.zerodhaLoginUrl).toBe("https://kite.trade/connect/login");
    expect(cfg.upstoxApiBaseUrl).toBe("https://api.upstox.com");
  });

  it("strips trailing slashes from configured URLs", () => {
    process.env.ZERODHA_API_BASE_URL = "https://sandbox-kite.example.com///";
    const cfg = getBrokerEndpointsConfig();
    expect(cfg.zerodhaApiBaseUrl).toBe("https://sandbox-kite.example.com");
  });

  it("rejects insecure HTTP URLs in production", () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    process.env.UPSTOX_API_BASE_URL = "http://api.upstox.com";
    expect(() => getBrokerEndpointsConfig()).toThrow("HTTPS");
  });
});
