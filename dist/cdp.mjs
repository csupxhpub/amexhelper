export class CdpConnection {
  constructor(url, timeoutMs = 10000) {
    this.url = url;
    this.timeoutMs = timeoutMs;
    this.socket = null;
    this.nextId = 1;
    this.pending = new Map();
  }

  async connect() {
    await new Promise((resolve, reject) => {
      const socket = new WebSocket(this.url);
      const timer = setTimeout(() => reject(stableError("CDP_CONNECT_TIMEOUT")), this.timeoutMs);
      this.socket = socket;
      socket.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      });
      socket.addEventListener("error", () => {
        clearTimeout(timer);
        reject(stableError("CDP_CONNECT_FAILED"));
      });
      socket.addEventListener("message", (event) => this.#onMessage(String(event.data)));
      socket.addEventListener("close", () => this.#rejectPending("CDP_CLOSED"));
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(stableError("CDP_COMMAND_TIMEOUT"));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    this.socket?.close();
  }

  #onMessage(raw) {
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (!message.id) return;
    const pending = this.pending.get(message.id);
    if (!pending) return;
    this.pending.delete(message.id);
    clearTimeout(pending.timer);
    if (message.error) pending.reject(stableError("CDP_COMMAND_FAILED"));
    else pending.resolve(message.result || {});
  }

  #rejectPending(code) {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.reject(stableError(code));
    }
    this.pending.clear();
  }
}

export async function waitForCdp(port, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`, {
        signal: AbortSignal.timeout(2000),
      });
      if (response.ok) return await response.json();
    } catch {
      // 浏览器启动期间连接失败是预期状态。
    }
    await sleep(500);
  }
  throw stableError("CDP_UNAVAILABLE");
}

export function isSecureAmexUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /(^|\.)americanexpress\.com$/i.test(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export async function ensureAmexTarget(port, loginUrl, { origin } = {}) {
  const targets = await listTargets(port);
  const exists = targets.some(target => target.type === "page" && isSecureAmexUrl(target.url)
    && (!origin || new URL(target.url).origin === origin));
  if (exists) return;

  const response = await fetch(
    `http://127.0.0.1:${port}/json/new?${encodeURIComponent(loginUrl)}`,
    { method: "PUT", signal: AbortSignal.timeout(5000) },
  ).catch(() => null);
  if (!response?.ok) throw stableError("AMEX_TARGET_CREATE_FAILED");
  await sleep(1000);
}

export async function listTargets(port) {
  const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  if (!response?.ok) throw stableError("CDP_TARGET_LIST_FAILED");
  const targets = await response.json();
  return targets.filter((target) => ["page", "iframe"].includes(target.type) && target.webSocketDebuggerUrl);
}

export async function evaluateTarget(target, expression) {
  const cdp = new CdpConnection(target.webSocketDebuggerUrl);
  await cdp.connect();
  try {
    await cdp.send("Runtime.enable");
    await cdp.send("Page.enable").catch(() => null);
    const result = await cdp.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    return result.result?.value;
  } finally {
    cdp.close();
  }
}

export async function dispatchClick(target, point) {
  const cdp = new CdpConnection(target.webSocketDebuggerUrl);
  await cdp.connect();
  try {
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: point.x,
      y: point.y,
      button: "left",
      clickCount: 1,
    });
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: point.x,
      y: point.y,
      button: "left",
      clickCount: 1,
    });
  } finally {
    cdp.close();
  }
}

export async function reloadTarget(target) {
  const cdp = new CdpConnection(target.webSocketDebuggerUrl);
  await cdp.connect();
  try {
    await cdp.send("Page.enable");
    await cdp.send("Page.reload", { ignoreCache: false });
  } finally {
    cdp.close();
  }
}

export async function getAmexCookies(port) {
  const targets = await listTargets(port);
  const pages = targets.filter((item) => item.type === "page");
  const target = pages.find((item) => isSecureAmexUrl(item.url)) || pages[0];
  if (!target) return [];
  const cdp = new CdpConnection(target.webSocketDebuggerUrl);
  await cdp.connect();
  try {
    await cdp.send("Network.enable").catch(() => null);
    const result = await cdp.send("Storage.getCookies").catch(() => cdp.send("Network.getAllCookies"));
    return result.cookies || [];
  } finally {
    cdp.close();
  }
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function stableError(code) {
  const error = new Error(code);
  error.code = code;
  return error;
}
