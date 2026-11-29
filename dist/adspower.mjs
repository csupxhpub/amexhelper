export const ADSPOWER_BASE_URL = "http://127.0.0.1:50325";

export function browserProvider(value = "hubstudio") {
  const provider = String(value).trim().toLowerCase();
  if (provider !== "hubstudio" && provider !== "adspower") throw stableError("BROWSER_PROVIDER_INVALID");
  return provider;
}

export function adsPowerBaseUrl(baseUrl) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw stableError("ADSPOWER_BASE_URL_INVALID");
  }
  if (!["127.0.0.1", "localhost", "local.adspower.net"].includes(url.hostname)
    || !["http:", "https:"].includes(url.protocol) || url.username || url.password
    || url.pathname !== "/" || url.search || url.hash) {
    throw stableError("ADSPOWER_BASE_URL_INVALID");
  }
  return url.origin;
}

export class AdsPowerClient {
  constructor(baseUrl = ADSPOWER_BASE_URL, { apiKey = process.env.ADS_API_KEY, timeoutMs = 30000 } = {}) {
    this.baseUrl = adsPowerBaseUrl(baseUrl);
    this.apiKey = String(apiKey || "").trim();
    this.timeoutMs = timeoutMs;
  }

  async start(profileId) {
    return this.attach(profileId);
  }

  async attach(profileId, { onlyOpen = false } = {}) {
    const params = { profile_id: String(profileId) };
    const active = await this.#request("/api/v2/browser-profile/active", { query: params });
    if (active?.status === "Active") return this.#browser(profileId, active);
    if (active?.status !== "Inactive") throw stableError("ADSPOWER_PROFILE_STATUS_INVALID");
    if (onlyOpen) throw stableError("PROFILE_NOT_RUNNING");
    const opened = await this.#request("/api/v2/browser-profile/start", { body: params });
    return this.#browser(profileId, opened);
  }

  async foreground() {
    // AdsPower Local API has no foreground command.
  }

  async stop(profileId) {
    await this.#request("/api/v2/browser-profile/stop", { body: { profile_id: String(profileId) } });
  }

  async openContainers(profileIds) {
    const data = await this.#request("/api/v1/browser/local-active");
    if (!Array.isArray(data?.list)) throw stableError("ADSPOWER_PROFILE_STATUS_INVALID");
    const requested = new Set(profileIds.map(String));
    return new Set(data.list.map(item => String(item.user_id)).filter(id => requested.has(id)));
  }

  #browser(profileId, data) {
    const port = Number(data?.debug_port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw stableError("ADSPOWER_DEBUG_PORT_MISSING");
    return { port, containerCode: String(profileId) };
  }

  async #request(endpoint, { query, body } = {}) {
    const url = new URL(endpoint, this.baseUrl);
    if (query) url.search = new URLSearchParams(query).toString();
    const headers = {};
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;
    if (body) headers["Content-Type"] = "application/json";
    let response;
    try {
      response = await fetch(url, {
        method: body ? "POST" : "GET",
        headers,
        body: body ? JSON.stringify(body) : undefined,
        redirect: "error",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw stableError(error?.name === "TimeoutError" ? "ADSPOWER_TIMEOUT" : "ADSPOWER_UNAVAILABLE");
    }
    if (!response.ok) throw stableError(`ADSPOWER_HTTP_${response.status}`);
    const json = await response.json().catch(() => null);
    if (json?.code !== 0 && /^check proxy fail\.?$/i.test(String(json?.msg || "").trim())) {
      throw stableError("ADSPOWER_PROXY_CHECK_FAILED");
    }
    if (json?.code !== 0) throw stableError("ADSPOWER_API_ERROR");
    return json.data;
  }
}

function stableError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}
