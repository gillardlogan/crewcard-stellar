import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ATTACKS,
  RECEIPT_PRESETS,
  attackMatched,
  buildAuditPackJson,
  buildReconciliationCsv,
  computeJournalHead,
  csvCell,
  describeSorobanError,
  eventActionFromTopic,
  flipSignatureByte,
  sha256BytesHex,
  verifyJournalChain,
  verifySimulationChain,
  type OnChainJournalEntry,
} from "../src/audit.ts";
import { formatXlm, xlmToStroops } from "../src/engine.ts";

const TOKEN = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
const PAYEE = "GDOZDCWF6TY55KAH5GF3LBJWY76KF2543HWREEA6UMYAZB22FGRVZPR6";

async function buildChain(): Promise<OnChainJournalEntry[]> {
  const base = { policyId: "ops_b2b", payee: PAYEE, token: TOKEN, timestamp: 1797800000, txHash: "ab".repeat(32) };
  const raw: Omit<OnChainJournalEntry, "headAfter">[] = [
    { ...base, seq: 1, action: "InstantPaid", disbursementId: 0, ledger: 6354813, amount: xlmToStroops(40), invoiceHash: "11".repeat(32) },
    { ...base, seq: 2, action: "PendingQueued", disbursementId: 1, ledger: 6354814, amount: xlmToStroops(90), invoiceHash: "22".repeat(32) },
    { ...base, seq: 3, action: "PayoutVetoed", disbursementId: 1, ledger: 6354815, amount: xlmToStroops(90), invoiceHash: "22".repeat(32) },
  ];
  const out: OnChainJournalEntry[] = [];
  let prev = "0".repeat(64);
  for (const r of raw) {
    const e = { ...r, headAfter: "" } as OnChainJournalEntry;
    e.headAfter = await computeJournalHead(prev, e);
    prev = e.headAfter;
    out.push(e);
  }
  return out;
}

test("receipt SHA-256 uses real Web Crypto and matches known digest of empty input", async () => {
  assert.equal(await sha256BytesHex(new Uint8Array()), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  const preset = RECEIPT_PRESETS[0];
  const h = await sha256BytesHex(new TextEncoder().encode(preset.body));
  assert.equal(h.length, 64);
  assert.equal(h, await sha256BytesHex(new TextEncoder().encode(preset.body)));
  assert.notEqual(h, await sha256BytesHex(new TextEncoder().encode(preset.body + " ")));
});

test("receipt presets cover the three field-contractor documents", () => {
  assert.deepEqual(RECEIPT_PRESETS.map((p) => p.id), ["po-4418", "inv-882", "inv-904"]);
});

test("journal chain verifier accepts an intact chain and reports the final head", async () => {
  const chain = await buildChain();
  const v = await verifyJournalChain(chain, { seq: 3, head: chain[2].headAfter });
  assert.equal(v.ok, true);
  assert.equal(v.entriesSeen, 3);
  assert.ok(v.steps.every((s) => s.match));
});

test("journal chain verifier detects a tampered amount, a tampered receipt hash, and a wrong recorded head", async () => {
  const chain = await buildChain();
  const tamperedAmount = chain.map((e, i) => (i === 1 ? { ...e, amount: e.amount + 1n } : e));
  assert.equal((await verifyJournalChain(tamperedAmount, { seq: 3, head: chain[2].headAfter })).ok, false);
  const tamperedReceipt = chain.map((e, i) => (i === 0 ? { ...e, invoiceHash: "ff".repeat(32) } : e));
  assert.equal((await verifyJournalChain(tamperedReceipt, { seq: 3, head: chain[2].headAfter })).ok, false);
  assert.equal((await verifyJournalChain(chain, { seq: 3, head: "00".repeat(32) })).ok, false);
  assert.equal((await verifyJournalChain(chain.slice(0, 2), { seq: 3, head: chain[2].headAfter })).ok, false);
});

test("journal action bytes and event topic names map to the four contract actions", () => {
  assert.equal(eventActionFromTopic("instant_paid"), "InstantPaid");
  assert.equal(eventActionFromTopic("pending_queued"), "PendingQueued");
  assert.equal(eventActionFromTopic("payout_vetoed"), "PayoutVetoed");
  assert.equal(eventActionFromTopic("payout_claimed"), "PayoutClaimed");
  assert.equal(eventActionFromTopic("policy_frozen"), null);
});

test("simulation journal verifier recomputes the pipe-joined mirror chain", async () => {
  const v = await verifySimulationChain([], "0".repeat(64), 0);
  assert.equal(v.ok, true);
});

test("adversarial attack definitions name the real contract errors", () => {
  assert.equal(ATTACKS.length, 5);
  assert.deepEqual(ATTACKS.map((a) => a.expectedCode), [null, 17, 10, 11, 5]);
  assert.match(ATTACKS[1].expected, /#17.*InvalidNonce/);
  assert.match(ATTACKS[4].expected, /#5.*PolicyFrozen/);
});

test("Soroban error decoder maps contract codes and recognises the crypto host trap", () => {
  const d = describeSorobanError("HostError: Error(Contract, #17)\n\nEvent stuff");
  assert.equal(d.code, 17);
  assert.equal(d.label, "HostError: Error(Contract, #17) · InvalidNonce");
  const forged = ATTACKS[0];
  assert.equal(attackMatched(forged, null, "HostError: Error(Crypto, InvalidInput)"), true);
  assert.equal(attackMatched(forged, 17, "Error(Contract, #17)"), false);
  assert.equal(attackMatched(ATTACKS[2], 10, "Error(Contract, #10)"), true);
  assert.equal(attackMatched(ATTACKS[2], 11, "Error(Contract, #11)"), false);
});

test("flipSignatureByte changes exactly one byte", () => {
  const sig = new Uint8Array(64).fill(7);
  const f = flipSignatureByte(sig, 10);
  assert.equal(f[10], 6);
  assert.equal(f.filter((b, i) => b !== sig[i]).length, 1);
  assert.equal(sig[10], 7);
});

test("CSV export is reconciliation CSV friendly and escapes commas and quotes", () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  const csv = buildReconciliationCsv([
    { ledger: 1, contractId: "C", policy: "ops_b2b", payee: "G", tier: "Tier 1 · Instant", status: "InstantPaid", amountXlm: "40.0000000", receiptLabel: "Concrete Delivery #PO-4418", receiptSha256: "11".repeat(32), txHash: "aa", explorerUrl: "https://stellar.expert/explorer/testnet/tx/aa" },
  ]);
  const lines = csv.trim().split("\r\n");
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith("Ledger,Contract ID,Policy,Payee,Tier,Status,Amount XLM,Receipt/PO Label,Receipt SHA-256,Tx Hash,Stellar Expert URL"));
  assert.ok(lines[1].includes("Concrete Delivery #PO-4418"));
  assert.ok(!/stroop/i.test(csv));
});

test("JSON audit pack records verification result, attacks and bigints as strings", () => {
  const json = buildAuditPackJson({
    mode: "live",
    contractId: "CABC",
    wasmSha256: "a26d",
    journal: { seq: 1, head: "ff" },
    verification: { ok: true, steps: [], recomputedHead: "ff", recordedSeq: 1, recordedHead: "ff", entriesSeen: 1, reason: "ok" },
    transactions: [{ amount: 5n }],
    journalEntries: [],
    receipts: [],
    attacks: [],
    rows: [],
    generatedAt: "2026-12-21T00:00:00Z",
  });
  const p = JSON.parse(json);
  assert.equal(p.independent_verification.result, "VERIFIED");
  assert.equal(p.network, "Stellar Testnet");
  assert.equal(p.transactions[0].amount, "5");
});

test("XLM formatting never exposes raw stroops", () => {
  assert.equal(formatXlm(0n), "0 XLM");
  assert.equal(formatXlm(xlmToStroops(90)), "90 XLM");
  assert.ok(!/stroop/i.test(formatXlm(1n)));
});
