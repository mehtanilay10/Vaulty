/**
 * Server-side Broker API configuration resolved from environment variables.
 * Keeping base URLs strictly in server env prevents SSRF from user-supplied inputs.
 */

const DEFAULT_ZERODHA_API_BASE_URL = "https://api.kite.trade";
const DEFAULT_ZERODHA_LOGIN_URL = "https://kite.trade/connect/login";
const DEFAULT_UPSTOX_API_BASE_URL = "https://api.upstox.com";
const DEFAULT_UPSTOX_LOGIN_URL = "https://api.upstox.com/v2/login/authorization/dialog";

function resolveSafeBrokerUrl(envName: string, fallback: string): string {
  const raw = process.env[envName]?.trim() || fallback;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${envName} is not a valid URL.`);
  }

  const isLocalhost =
    parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "::1";
  if (parsed.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && isLocalhost)) {
    throw new Error(`${envName} must use HTTPS.`);
  }

  return raw.replace(/\/+$/, "");
}

export interface BrokerEndpointsConfig {
  zerodhaApiBaseUrl: string;
  zerodhaLoginUrl: string;
  upstoxApiBaseUrl: string;
  upstoxLoginUrl: string;
  httpProxyUrl: string | null;
}

export function getBrokerEndpointsConfig(): BrokerEndpointsConfig {
  const proxyRaw = process.env.BROKER_HTTP_PROXY_URL?.trim() || "";
  let httpProxyUrl: string | null = null;
  if (proxyRaw) {
    try {
      const parsed = new URL(proxyRaw);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        httpProxyUrl = proxyRaw;
      }
    } catch {
      throw new Error("BROKER_HTTP_PROXY_URL is not a valid URL.");
    }
  }

  return {
    zerodhaApiBaseUrl: resolveSafeBrokerUrl("ZERODHA_API_BASE_URL", DEFAULT_ZERODHA_API_BASE_URL),
    zerodhaLoginUrl: resolveSafeBrokerUrl("ZERODHA_LOGIN_URL", DEFAULT_ZERODHA_LOGIN_URL),
    upstoxApiBaseUrl: resolveSafeBrokerUrl("UPSTOX_API_BASE_URL", DEFAULT_UPSTOX_API_BASE_URL),
    upstoxLoginUrl: resolveSafeBrokerUrl("UPSTOX_LOGIN_URL", DEFAULT_UPSTOX_LOGIN_URL),
    httpProxyUrl,
  };
}
