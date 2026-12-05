#!/usr/bin/env node
import { CdpConnection, evaluateTarget, listTargets, sleep, waitForCdp } from "./cdp.mjs";
import { HubStudioClient } from "./hubstudio.mjs";
import { AdsPowerClient } from "./adspower.mjs";
import { parseArgs as parseFetcherArgs } from "./amex-data-fetcher.mjs";

const OVERVIEW = "https://global.americanexpress.com/overview";

function parseArgs(args) {
  const options = { config: "./amex-login.local.ini", indexes: new Set() };
  for (let i = 0; i < args.length; i += 2) {
    const [flag, value] = args.slice(i, i + 2);
    if (flag === "--profile" && /^\d{2}$/.test(value || "")) options.indexes.add(value);
    else if (flag === "--config" && value && !value.startsWith("--")) options.config = value;
    else throw new Error("ARGUMENT_INVALID");
  }
  if (!options.indexes.size) throw new Error("PROFILE_REQUIRED");
  return options;
}

async function keepOnlyOverview(port) {
  const response = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error("CDP_BROWSER_ADDRESS_UNAVAILABLE");
  const { webSocketDebuggerUrl } = await response.json();
  if (new URL(webSocketDebuggerUrl).origin !== `ws://127.0.0.1:${port}`) throw new Error("CDP_BROWSER_ADDRESS_INVALID");
  const cdp = new CdpConnection(webSocketDebuggerUrl);
  const pages = async () => (await cdp.send("Target.getTargets")).targetInfos.filter(target => target.type === "page");
  let keepId;
  try {
    await cdp.connect();
    const initial = await pages();
    keepId = initial.find(target => target.url === OVERVIEW)?.targetId;
    if (!keepId) ({ targetId: keepId } = await cdp.send("Target.createTarget", { url: OVERVIEW }));
    let current;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      current = await pages();
      const overview = (await listTargets(port)).find(target => target.id === keepId && target.url === OVERVIEW);
      if (overview && await evaluateTarget(overview, `location.href === ${JSON.stringify(OVERVIEW)} && document.readyState !== "loading"`).catch(() => false)) break;
      if (attempt === 11) throw new Error("AMEX_OVERVIEW_NOT_READY");
      await sleep(1000);
    }
    for (const target of current) {
      if (target.targetId === keepId) continue;
      const result = await cdp.send("Target.closeTarget", { targetId: target.targetId });
      if (!result.success) throw new Error("CDP_TAB_CLOSE_FAILED");
    }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const remaining = await pages();
      if (remaining.length === 1 && remaining[0].targetId === keepId && remaining[0].url === OVERVIEW) return;
      await sleep(300);
    }
    throw new Error("AMEX_OVERVIEW_TAB_COUNT_MISMATCH");
  } finally {
    cdp.close();
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const config = await parseFetcherArgs(["--config", options.config]);
  const profiles = [...options.indexes].map(index => config.profiles.find(p => String(p.index).padStart(2, "0") === index));
  if (profiles.some(profile => !profile)) throw new Error("PROFILE_NOT_FOUND");
  const Browser = config.browserProvider === "adspower" ? AdsPowerClient : HubStudioClient;
  const browser = new Browser(config.baseUrl);
  for (const profile of profiles) {
    const index = String(profile.index).padStart(2, "0");
    try {
      const { port } = await browser.attach(profile.containerCode, { onlyOpen: true });
      await waitForCdp(port, 10000);
      await keepOnlyOverview(port);
      console.log(`${index}: one Overview tab verified`);
    } catch (error) {
      console.error(`${index}: ${stableCode(error)}`);
      process.exitCode = 1;
    }
  }
}

function stableCode(error) {
  const code = error.code || error.message;
  return /^[A-Z][A-Z0-9_]+$/.test(code) ? code : "PROFILE_CLEANUP_FAILED";
}

main().catch(error => {
  console.error(stableCode(error));
  process.exitCode = 1;
});
