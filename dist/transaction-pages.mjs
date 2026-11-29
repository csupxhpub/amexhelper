export async function readTransactionPages(firstOffset, readPage) {
  const limit = 100;
  const transactions = [];
  let total = null;
  for (let page = 0; page < 1000; page += 1) {
    const offset = firstOffset + transactions.length;
    const { rows, count } = await readPage(limit, offset);
    if (!Array.isArray(rows)) throw new Error("Transaction page is missing its rows");
    if (count != null) {
      const reported = typeof count === "string" && /^\d+$/.test(count) ? Number(count) : count;
      if (!Number.isSafeInteger(reported) || reported < 0) throw new Error("Invalid transaction page total");
      if (total !== null && reported !== total) throw new Error("Transaction page total changed during export");
      total = reported;
    }
    transactions.push(...rows);
    if (total !== null) {
      if (transactions.length === total) return transactions;
      if (!rows.length || transactions.length > total) throw new Error("Transaction pages do not match the reported total");
    } else if (rows.length < limit) {
      return transactions;
    }
  }
  throw new Error("Transaction pagination exceeded its page limit");
}

export function accountActivityPage(response) {
  const data = response?.activityData;
  if (!data || typeof data !== "object") throw new Error("Account activity response is missing activity data");
  const count = data.totalTransactionCount;
  const groups = data.data ?? (count === 0 || count === "0" ? [] : null);
  if (!Array.isArray(groups) || groups.some(group => !Array.isArray(group?.transactions))) {
    throw new Error("Account activity response is missing transaction groups");
  }
  return { rows: groups.flatMap(group => group.transactions), count };
}

export const MONTHLY_SPEND_COLUMNS = Array.from({ length: 12 }, (_, i) => `${i + 1}_spend`);

export function monthlySpendByPostingDate(transactions, year, yearSpend, transactionDate, transactionIdentity) {
  const cents = MONTHLY_SPEND_COLUMNS.map(() => 0);
  const seen = new Set();
  for (const transaction of transactions) {
    if (String(transaction.status).toLowerCase() !== "posted" || String(transaction.type).toUpperCase() !== "DEBIT") continue;
    const date = transactionDate(transaction);
    if (!date) throw new Error("Posted debit has no transaction date");
    if (!date.startsWith(`${year}-`)) continue;
    const month = Number(date.slice(5, 7));
    const { amount, currency } = transaction.transactionAmount || {};
    const value = spendCents(amount);
    if (!Number.isInteger(month) || month < 1 || month > 12 || value === null || currency !== "USD") {
      throw new Error("Posted debit has an invalid month or USD amount");
    }
    const identity = transactionIdentity(transaction);
    if (seen.has(identity)) continue;
    seen.add(identity);
    cents[month - 1] += value;
  }
  if (cents.reduce((sum, value) => sum + value, 0) !== spendCents(yearSpend)) {
    throw new Error("Monthly spend does not reconcile with yr spend");
  }
  return Object.fromEntries(MONTHLY_SPEND_COLUMNS.map((column, i) => [column, (cents[i] / 100).toFixed(2)]));
}

export function summarizeMonthlySpend(rows) {
  return Object.fromEntries(MONTHLY_SPEND_COLUMNS.map(column => {
    const cents = rows.map(row => spendCents(row[column]));
    const total = cents.includes(null) ? "" : (cents.reduce((sum, value) => sum + value, 0) / 100).toFixed(2);
    return [column, total];
  }));
}

function spendCents(value) {
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(String(value ?? ""))) return null;
  const cents = Math.round(Number(value) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function validateVirtualCardHistoryResponse(response) {
  const hasErrors = Array.isArray(response?.errors) ? response.errors.length > 0 : Boolean(response?.errors);
  if (!response || typeof response !== "object" || response.code || response.error || hasErrors) {
    throw new Error("Virtual card history returned an invalid response");
  }
  const hasTotal = response.totalTransactions != null;
  const total = hasTotal ? Number(response.totalTransactions) : null;
  if (hasTotal && (!Number.isInteger(total) || total < 0)) throw new Error("Invalid virtual card history total");
  const transactions = response.settledTransactions?.transactions;
  if (transactions == null && (!hasTotal || total === 0)) {
    return { ...response, settledTransactions: { transactions: [] } };
  }
  if (!Array.isArray(transactions)) throw new Error("Virtual card history response is missing settledTransactions.transactions");
  return response;
}

export function virtualCardHistoryPage(response) {
  const checked = validateVirtualCardHistoryResponse(response);
  return { rows: checked.settledTransactions.transactions, count: checked.totalTransactions };
}

export function virtualCardHistoryIdentity(card, record) {
  const token = String(record?.encrypted_virtual_card_number || "");
  const alias = String(record?.accounting_fields?.accounting_field_7 || "").normalize("NFKC").trim();
  const candidate = String(record?.virtual_card_last_five || "").trim();
  const ending = /^\d{5}$/.test(candidate) ? candidate : "";
  if (!token) return { error: "missing virtual card token" };
  return {
    token,
    ending,
    label: alias ? `${card}_${alias}` : ending ? `${card}_virtual_${ending}` : "",
    warning: alias ? "" : ending ? "missing virtual card alias; using card ending" : "missing virtual card alias and usable ending",
  };
}

export const VIRTUAL_TRANSACTION_HEADERS = [
  "master card", "virtual card", "virtual card ending", "charge date", "post date",
  "merchant", "amount", "currency", "type", "settlement type",
];

export function virtualCardSettlementRows(masterCard, settlements = []) {
  return settlements.map(settlement => {
    const money = settlement.transactionAmount;
    return {
      "master card": masterCard,
      "virtual card": settlement.virtualCard ?? "",
      "virtual card ending": settlement.virtualCardEnding ?? "",
      "charge date": settlement.transactionDate ?? "",
      "post date": settlement.transactionPostDate ?? "",
      merchant: settlement.merchantName ?? "",
      amount: typeof money === "object" ? money?.amount ?? money?.value ?? "" : money ?? "",
      currency: money?.currency ?? "",
      type: settlement.transactionChargeType ?? "",
      "settlement type": settlement.transactionType ?? "",
    };
  }).sort((a, b) => String(a["post date"] || a["charge date"]).localeCompare(String(b["post date"] || b["charge date"]))
    || a["virtual card"].localeCompare(b["virtual card"])
    || String(a["charge date"]).localeCompare(String(b["charge date"]))
    || String(a.merchant).localeCompare(String(b.merchant)));
}
