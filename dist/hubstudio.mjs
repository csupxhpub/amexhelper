export class HubStudioClient {
  constructor(baseUrl, timeoutMs = 30000) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.timeoutMs = timeoutMs;
  }

  async start(containerCode, loginUrl) {
    const response = await this.#post("/api/v1/browser/start", {
      containerCode: String(containerCode),
      isWebDriverReadOnlyMode: false,
      containerTabs: [loginUrl],
      cdpHide: false,
      shouldCloseTabsOnOpen: false,
    });
    const port = Number(response.data?.debuggingPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw stableError("HUBSTUDIO_DEBUG_PORT_MISSING");
    return { port, containerCode: String(containerCode) };
  }

  async attach(containerCode, { onlyOpen = false } = {}) {
    if (onlyOpen && !(await this.openContainers([containerCode])).has(String(containerCode))) {
      throw stableError("PROFILE_NOT_RUNNING");
    }
    const response = await this.#post("/api/v1/browser/start", {
      containerCode: String(containerCode),
      isWebDriverReadOnlyMode: false,
      cdpHide: false,
      shouldCloseTabsOnOpen: false,
    });
    const port = Number(response.data?.debuggingPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw stableError("HUBSTUDIO_DEBUG_PORT_MISSING");
    return { port, containerCode: String(containerCode) };
  }

  async openContainers(containerCodes) {
    const response = await this.#post("/api/v1/browser/all-browser-status", {
      containerCode: containerCodes.map(String),
    });
    return new Set((response.data?.containers || []).map((item) => String(item.containerCode)));
  }

  async foreground(containerCode) {
    await this.#post("/api/v1/browser/foreground", { containerCode: String(containerCode) });
  }

  async stop(containerCode) {
    await this.#post(`/api/v1/browser/stop?containerCode=${encodeURIComponent(containerCode)}`, {
      containerCode: String(containerCode),
    });
  }

  async #post(endpoint, body) {
    let response;
    try {
      response = await fetch(`${this.baseUrl}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      throw stableError(error?.name === "TimeoutError" ? "HUBSTUDIO_TIMEOUT" : "HUBSTUDIO_UNAVAILABLE");
    }
    const json = await response.json().catch(() => null);
    if (!response.ok) throw stableError("HUBSTUDIO_HTTP_ERROR");
    if (!json || (typeof json.code === "number" && json.code !== 0)) throw stableError("HUBSTUDIO_API_ERROR");
    return json;
  }
}

function stableError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}
