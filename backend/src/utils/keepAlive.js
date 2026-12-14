const DEFAULT_INTERVAL_MS = 10 * 60 * 1000;
const MIN_INTERVAL_MS = 60 * 1000;
const REQUEST_TIMEOUT_MS = 10 * 1000;

/**
 * Normalizes a base URL or health endpoint URL to a concrete health check URL.
 * Returns null if the input cannot be parsed as an HTTP(S) URL.
 */
export const normalizeHealthUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== "string") return null;

  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }

    if (!parsed.pathname || parsed.pathname === "/") {
      parsed.pathname = "/health";
    }

    return parsed.toString();
  } catch {
    return null;
  }
};

/**
 * Resolves the target URL and interval for the keep-alive pinger from env/options.
 */
export const resolveKeepAliveConfig = ({
  port = 5000,
  intervalMs,
  env = process.env,
} = {}) => {
  const isProduction = env.NODE_ENV === "production";
  const explicitFlag = env.KEEP_ALIVE_ENABLED?.trim().toLowerCase();

  if (explicitFlag === "false") {
    return { enabled: false, reason: "disabled via KEEP_ALIVE_ENABLED=false" };
  }

  const shouldEnable = explicitFlag === "true" || isProduction;
  if (!shouldEnable) {
    return { enabled: false, reason: "non-production environment" };
  }

  const configuredUrl = env.KEEP_ALIVE_URL || env.RENDER_EXTERNAL_URL;
  let targetUrl = normalizeHealthUrl(configuredUrl);

  if (configuredUrl && !targetUrl) {
    return {
      enabled: false,
      reason: `invalid keep-alive URL configured: "${configuredUrl}"`,
      isWarning: true,
    };
  }

  if (!targetUrl) {
    if (isProduction) {
      return {
        enabled: false,
        reason: "neither KEEP_ALIVE_URL nor RENDER_EXTERNAL_URL is set in production",
        isWarning: true,
      };
    }
    targetUrl = `http://127.0.0.1:${port}/health`;
  }

  let resolvedIntervalMs = DEFAULT_INTERVAL_MS;
  if (typeof intervalMs === "number" && Number.isFinite(intervalMs) && intervalMs > 0) {
    resolvedIntervalMs = intervalMs;
  } else if (env.KEEP_ALIVE_INTERVAL_MS) {
    const parsedEnvInterval = Number(env.KEEP_ALIVE_INTERVAL_MS);
    if (Number.isFinite(parsedEnvInterval) && parsedEnvInterval > 0) {
      resolvedIntervalMs = Math.max(parsedEnvInterval, MIN_INTERVAL_MS);
    }
  }

  return {
    enabled: true,
    targetUrl,
    intervalMs: resolvedIntervalMs,
  };
};

/**
 * Executes a single GET ping to the configured health endpoint without throwing.
 */
export const pingHealthEndpoint = async (targetUrl, fetchImpl = fetch) => {
  const startedAt = Date.now();
  try {
    const response = await fetchImpl(targetUrl, {
      method: "GET",
      headers: { "User-Agent": "EduVault-KeepAlive/1.0" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const elapsedMs = Date.now() - startedAt;
    if (response.ok) {
      console.log(`[KeepAlive] Pinged ${targetUrl} -> ${response.status} (${elapsedMs}ms)`);
    } else {
      console.warn(`[KeepAlive] Ping returned non-OK status ${response.status} for ${targetUrl} (${elapsedMs}ms)`);
    }
    return { ok: response.ok, status: response.status, elapsedMs };
  } catch (err) {
    const elapsedMs = Date.now() - startedAt;
    console.warn(`[KeepAlive] Ping failed for ${targetUrl} (${elapsedMs}ms): ${err.message}`);
    return { ok: false, error: err.message, elapsedMs };
  }
};

/**
 * Starts the periodic keep-alive ping timer and returns a cleanup function.
 */
export const startKeepAlive = (options = {}) => {
  const config = resolveKeepAliveConfig(options);

  if (!config.enabled) {
    if (config.isWarning) {
      console.warn(`[KeepAlive] Skipping keep-alive: ${config.reason}`);
    }
    return () => {};
  }

  const { targetUrl, intervalMs } = config;
  const fetchImpl = options.fetchImpl || fetch;
  console.log(
    `[KeepAlive] Scheduled ping to ${targetUrl} every ${Math.round(intervalMs / 1000)}s`
  );

  const timer = setInterval(() => {
    void pingHealthEndpoint(targetUrl, fetchImpl);
  }, intervalMs);

  // Do not prevent process exit if shutdown is triggered
  if (typeof timer.unref === "function") {
    timer.unref();
  }

  return () => {
    clearInterval(timer);
    console.log("[KeepAlive] Stopped keep-alive scheduler");
  };
};
