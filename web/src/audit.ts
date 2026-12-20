// CrewCard audit module: receipt/PO SHA-256 anchoring, independent journal hash-chain
// verification (byte-exact mirror of append_journal() in contracts/crewcard/src/lib.rs),
// adversarial attack-vector definitions, and Finance audit-pack (CSV / JSON) export.
// Pure TypeScript + Web Crypto; no DOM access, so it is unit-testable under node.

import {
  hex,
  fromHex,
  sha256,
  scvAddressXdr,
  scvSymbolXdr,
  i128BE,
  u64BE,
  getServer,
  simulateLive,
  parseContractError,
  CONTRACT_ERROR_NAMES,
} from "./livechain.ts";
import { scValToNative } from "@stellar/stellar-sdk";

export const JOURNAL_DOMAIN_TAG = "crewcard:v2:journal";

export const JOURNAL_ACTION_BYTE = {
  InstantPaid: 0,
  PendingQueued: 1,
  PayoutVetoed: 2,
  PayoutClaimed: 3,
} as const;
export type JournalActionName = keyof typeof JOURNAL_ACTION_BYTE;

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export function u32BE(v: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setUint32(0, v >>> 0, false);
  return out;
}

// ---------------- Receipt / PO SHA-256 anchoring ----------------

/** Real SHA-256 over the exact bytes of a receipt / PO file (Web Crypto). */
export async function sha256BytesHex(bytes: Uint8Array | ArrayBuffer): Promise<string> {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return hex(await sha256(u8));
}

export interface ReceiptPreset {
  id: string;
  label: string;
  filename: string;
  policyId: string;
  payeeKind: "contractor" | "anchor";
  amountXlm: string;
  note: string;
  body: string;
}

/** Deterministic sample documents (plain text) so the preset hashes are reproducible by anyone. */
export const RECEIPT_PRESETS: ReceiptPreset[] = [
  {
    id: "po-4418",
    label: "Concrete Delivery #PO-4418",
    filename: "PO-4418-concrete-delivery.txt",
    policyId: "ops_b2b",
    payeeKind: "contractor",
    amountXlm: "40",
    note: "Concrete delivery PO-4418",
    body: "PURCHASE ORDER PO-4418\nSupplier: Kora Studio (B2B Contractor)\nItem: Ready-mix concrete delivery, 12 m3\nSite: Field depot B\nAmount due: 40 XLM\nStatus: Delivered and signed\n",
  },
  {
    id: "inv-882",
    label: "Crane Hire #INV-882",
    filename: "INV-882-crane-hire.txt",
    policyId: "ops_b2b",
    payeeKind: "contractor",
    amountXlm: "120",
    note: "Crane hire INV-882",
    body: "INVOICE INV-882\nSupplier: Kora Studio (B2B Contractor)\nItem: Mobile crane hire, 3 days\nAmount due: 120 XLM\nStatus: Completed\n",
  },
  {
    id: "inv-904",
    label: "Emergency Diesel #INV-904",
    filename: "INV-904-emergency-diesel.txt",
    policyId: "field_ops",
    payeeKind: "anchor",
    amountXlm: "90",
    note: "Emergency diesel INV-904",
    body: "INVOICE INV-904\nSupplier: Andes Cash-Out Anchor\nItem: Emergency diesel, field generators\nAmount due: 90 XLM\nStatus: Supplied\n",
  },
];

export interface AnchoredReceipt {
  label: string;
  filename: string;
  sizeBytes: number;
  sha256: string;
  source: "file" | "preset";
}

// ---------------- On-chain journal hash chain ----------------

export interface OnChainJournalEntry {
  seq: number;
  action: JournalActionName;
  disbursementId: number;
  ledger: number;
  timestamp: number;
  policyId: string;
  payee: string;
  token: string;
  amount: bigint;
  invoiceHash: string;
  headAfter: string;
  txHash: string;
}

export interface JournalStepCheck {
  seq: number;
  action: string;
  expectedHead: string;
  recordedHead: string;
  match: boolean;
  txHash: string;
}

/**
 * Byte-for-byte mirror of append_journal() in contracts/crewcard/src/lib.rs:
 * sha256("crewcard:v2:journal" || prev_head || new_seq(u64) || action(u8) || disbursement_id(u64)
 *        || ledger_seq(u32) || timestamp(u64) || policy_id.to_xdr() || payee.to_xdr()
 *        || token.to_xdr() || amount(i128) || invoice_hash)
 */
export async function computeJournalHead(prevHead: string, e: OnChainJournalEntry): Promise<string> {
  const buf = concat([
    new TextEncoder().encode(JOURNAL_DOMAIN_TAG),
    fromHex(prevHead),
    u64BE(e.seq),
    new Uint8Array([JOURNAL_ACTION_BYTE[e.action]]),
    u64BE(e.disbursementId),
    u32BE(e.ledger),
    u64BE(e.timestamp),
    scvSymbolXdr(e.policyId),
    scvAddressXdr(e.payee),
    scvAddressXdr(e.token),
    i128BE(e.amount),
    fromHex(e.invoiceHash),
  ]);
  return hex(await sha256(buf));
}

export interface ChainVerification {
  ok: boolean;
  steps: JournalStepCheck[];
  recomputedHead: string;
  recordedSeq: number;
  recordedHead: string;
  entriesSeen: number;
  reason: string;
}

/** Recompute the chain from the zero head and compare every step + the final head with the recorded head. */
export async function verifyJournalChain(
  entries: OnChainJournalEntry[],
  recorded: { seq: number; head: string }
): Promise<ChainVerification> {
  const sorted = [...entries].sort((a, b) => a.seq - b.seq);
  let prev = "0".repeat(64);
  const steps: JournalStepCheck[] = [];
  let contiguous = true;
  for (let i = 0; i < sorted.length; i++) {
    const e = sorted[i];
    if (e.seq !== i + 1) contiguous = false;
    const expectedHead = await computeJournalHead(prev, e);
    steps.push({ seq: e.seq, action: e.action, expectedHead, recordedHead: e.headAfter, match: expectedHead === e.headAfter, txHash: e.txHash });
    prev = expectedHead;
  }
  const seqMatch = sorted.length === recorded.seq;
  const headMatch = prev === recorded.head;
  const allSteps = steps.every((s) => s.match);
  const ok = contiguous && seqMatch && headMatch && allSteps;
  let reason: string;
  if (!contiguous) reason = "Journal sequence has gaps.";
  else if (!seqMatch) reason = "Recomputed " + sorted.length + " entries but the recorded journal_seq is " + recorded.seq + ".";
  else if (!allSteps) reason = "At least one intermediate journal head differs.";
  else if (!headMatch) reason = "Final recomputed head differs from the recorded journal_head.";
  else reason = sorted.length === 0 ? "Empty journal: head is the zero hash on both sides." : "All " + sorted.length + " journal entries recomputed byte-for-byte.";
  return { ok, steps, recomputedHead: prev, recordedSeq: recorded.seq, recordedHead: recorded.head, entriesSeen: sorted.length, reason };
}

function asHex(v: unknown): string {
  if (v instanceof Uint8Array) return hex(v);
  return typeof v === "string" ? v : "";
}
function asBig(v: unknown): bigint {
  if (typeof v === "bigint") return v;
  if (typeof v === "number" || typeof v === "string") return BigInt(v);
  return 0n;
}
function asAddr(v: unknown): string {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && "toString" in v) return String(v);
  return "";
}
function snake(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

const EVENT_ACTION: Record<string, JournalActionName> = {
  instant_paid: "InstantPaid",
  instant_paid_event: "InstantPaid",
  pending_queued: "PendingQueued",
  pending_queued_event: "PendingQueued",
  payout_vetoed: "PayoutVetoed",
  payout_vetoed_event: "PayoutVetoed",
  payout_claimed: "PayoutClaimed",
  payout_claimed_event: "PayoutClaimed",
};

export function eventActionFromTopic(topic0: unknown): JournalActionName | null {
  const s = typeof topic0 === "string" ? topic0 : topic0 && typeof topic0 === "object" ? String(topic0) : "";
  return EVENT_ACTION[s] ?? EVENT_ACTION[snake(s)] ?? null;
}

/**
 * Read every CrewCard journal event for a contract from Soroban RPC getEvents.
 * ledgerClosedAt is the ledger close time, which is what env.ledger().timestamp() returns.
 * tokenFallback fills the token for events that do not carry it.
 */
export async function fetchOnChainJournal(contractId: string, startLedger: number, tokenFallback: string): Promise<OnChainJournalEntry[]> {
  const server = getServer();
  const out: OnChainJournalEntry[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    const res = cursor
      ? await server.getEvents({ filters: [{ type: "contract", contractIds: [contractId] }], cursor, limit: 200 })
      : await server.getEvents({ startLedger, filters: [{ type: "contract", contractIds: [contractId] }], limit: 200 });
    for (const ev of res.events) {
      const topics = ev.topic.map((t) => scValToNative(t));
      const action = eventActionFromTopic(topics[0]);
      if (!action) continue;
      const val = scValToNative(ev.value) as Record<string, unknown>;
      const policyId = String(topics[1] ?? "");
      const payee = action === "InstantPaid" || action === "PendingQueued" ? asAddr(topics[2]) : asAddr(val.payee);
      const disbursementId = action === "InstantPaid" ? 0 : Number(asBig(action === "PendingQueued" ? val.disbursement_id : topics[2]));
      const token = val.token ? asAddr(val.token) : tokenFallback;
      out.push({
        seq: Number(asBig(val.journal_seq)),
        action,
        disbursementId,
        ledger: ev.ledger,
        timestamp: Math.floor(Date.parse(ev.ledgerClosedAt) / 1000),
        policyId,
        payee,
        token,
        amount: asBig(val.amount),
        invoiceHash: asHex(val.invoice_hash),
        headAfter: asHex(val.journal_head),
        txHash: ev.txHash,
      });
    }
    if (res.events.length < 200 || !res.cursor) break;
    cursor = res.cursor;
  }
  return out.sort((a, b) => a.seq - b.seq);
}

/** Live read of get_journal_head (seq, head) via read-only Soroban RPC simulation. */
export async function readJournalHead(sourcePub: string, contractId: string): Promise<{ seq: number; head: string } | null> {
  const r = await simulateLive(sourcePub, contractId, "get_journal_head", []);
  if (!r.ok || !r.value) return null;
  const v = r.value as Record<string, unknown>;
  return { seq: Number(asBig(v.seq)), head: asHex(v.head) };
}

// ---------------- Local Simulation chain (the TS mirror hashes a pipe-joined preimage) ----------------

export interface SimJournalEntry {
  seq: number;
  action: string;
  disbursementId: number;
  policyId: string;
  payee: string;
  amount: bigint;
  invoiceHash: string;
  ledger: number;
  prevHash: string;
  headHash: string;
}

export async function verifySimulationChain(entries: SimJournalEntry[], head: string, seq: number): Promise<ChainVerification> {
  const sorted = [...entries].sort((a, b) => a.seq - b.seq);
  let prev = "0".repeat(64);
  const steps: JournalStepCheck[] = [];
  for (const e of sorted) {
    const preimage = ["crewcard:v2:journal", prev, String(e.seq), e.action, String(e.disbursementId), String(e.ledger), e.policyId, e.payee, e.amount.toString(), e.invoiceHash].join("|");
    const expectedHead = hex(await sha256(new TextEncoder().encode(preimage)));
    steps.push({ seq: e.seq, action: e.action, expectedHead, recordedHead: e.headHash, match: expectedHead === e.headHash && e.prevHash === prev, txHash: "" });
    prev = expectedHead;
  }
  const ok = steps.every((s) => s.match) && prev === head && sorted.length === seq;
  return {
    ok,
    steps,
    recomputedHead: prev,
    recordedSeq: seq,
    recordedHead: head,
    entriesSeen: sorted.length,
    reason: ok ? "All " + sorted.length + " simulation journal entries recomputed." : "Simulation journal mismatch.",
  };
}

// ---------------- Adversarial attack vectors ----------------

export type AttackId = "forged" | "replay" | "rogue" | "cap" | "frozen";

export interface AttackDef {
  id: AttackId;
  n: number;
  title: string;
  vector: string;
  expected: string;
  expectedCode: number | null; // null = host-level trap (no contract error code)
  explain: string;
}

export const ATTACKS: AttackDef[] = [
  {
    id: "forged",
    n: 1,
    title: "Forged P-256 Signature",
    vector: "Flip 1 byte of a valid secp256r1 signature on a Tier 1 payout",
    expected: "Soroban host trap in secp256r1_verify",
    expectedCode: null,
    explain: "The contract hands the signature to Soroban's secp256r1_verify host function, which aborts the whole transaction when the signature does not match the policy's P-256 public key.",
  },
  {
    id: "replay",
    n: 2,
    title: "Replay Attack (Stale Nonce)",
    vector: "Re-submit a correctly signed payout with an already-spent nonce",
    expected: "Error(Contract, #17) · InvalidNonce",
    expectedCode: 17,
    explain: "Each policy stores a passkey_nonce that increases after every accepted payout. A captured signed request carries its old nonce, so the contract rejects it before any funds move.",
  },
  {
    id: "rogue",
    n: 3,
    title: "Rogue Unapproved Payee",
    vector: "Valid signature, but the recipient is not on the policy allow-list",
    expected: "Error(Contract, #10) · PayeeNotApproved",
    expectedCode: 10,
    explain: "Even a correctly signed request can only pay wallets Finance approved for that policy.",
  },
  {
    id: "cap",
    n: 4,
    title: "Cap / Split-Spend Bypass",
    vector: "Valid signature for 250 XLM, above the 200 XLM ops_b2b veto cap",
    expected: "Error(Contract, #11) · ExceedsVetoCap",
    expectedCode: 11,
    explain: "Amounts above the hard cap are refused atomically. The rolling period budget (#12 ExceedsPeriodCap) separately blocks splitting a large spend into many smaller payouts.",
  },
  {
    id: "frozen",
    n: 5,
    title: "Frozen-Card Spend",
    vector: "Finance freezes ops_b2b on-chain, then a valid Tier 1 payout is attempted",
    expected: "Error(Contract, #5) · PolicyFrozen",
    expectedCode: 5,
    explain: "A frozen policy refuses every payout. Afterwards Finance unfreezes it on-chain so the session stays usable.",
  },
];

export interface AttackResult {
  id: AttackId;
  blocked: boolean;
  outcome: string;
  code: number | null;
  detail: string;
  proof: "submitted-failed-tx" | "rpc-simulation" | "local-simulation";
  txHash?: string;
  ledger?: number;
  extraTxs?: { label: string; hash: string }[];
  treasuryBefore: string;
  treasuryAfter: string;
  mode: "live" | "simulation";
}

export function describeSorobanError(raw: string): { code: number | null; label: string } {
  const code = parseContractError(raw);
  if (code !== null) return { code, label: "HostError: Error(Contract, #" + code + ") · " + (CONTRACT_ERROR_NAMES[code] ?? "Unknown") };
  return { code: null, label: raw.replace(/\s+/g, " ").slice(0, 220) };
}

/** True when the observed failure is the one this attack is supposed to trigger. */
export function attackMatched(def: AttackDef, code: number | null, raw: string): boolean {
  if (def.expectedCode !== null) return code === def.expectedCode;
  return code === null && /crypto|secp256r1|signature|UnreachableCodeReached|InvalidAction/i.test(raw);
}

export function flipSignatureByte(sig: Uint8Array, index = 10): Uint8Array {
  const out = new Uint8Array(sig);
  out[index] ^= 0x01;
  return out;
}

// ---------------- Finance audit pack export ----------------

export interface AuditRow {
  ledger: number | string;
  contractId: string;
  policy: string;
  payee: string;
  tier: string;
  status: string;
  amountXlm: string;
  receiptLabel: string;
  receiptSha256: string;
  txHash: string;
  explorerUrl: string;
}

export const CSV_HEADER = [
  "Ledger",
  "Contract ID",
  "Policy",
  "Payee",
  "Tier",
  "Status",
  "Amount XLM",
  "Receipt/PO Label",
  "Receipt SHA-256",
  "Tx Hash",
  "Stellar Expert URL",
];

export function csvCell(v: string | number): string {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function buildReconciliationCsv(rows: AuditRow[]): string {
  const lines = [CSV_HEADER.map(csvCell).join(",")];
  for (const r of rows) {
    lines.push([r.ledger, r.contractId, r.policy, r.payee, r.tier, r.status, r.amountXlm, r.receiptLabel, r.receiptSha256, r.txHash, r.explorerUrl].map(csvCell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}

export interface AuditPackInput {
  mode: "live" | "simulation";
  contractId: string;
  wasmSha256: string;
  journal: { seq: number; head: string };
  verification: ChainVerification | null;
  transactions: unknown[];
  journalEntries: unknown[];
  receipts: AnchoredReceipt[];
  attacks: AttackResult[];
  rows: AuditRow[];
  generatedAt?: string;
}

export function buildAuditPackJson(i: AuditPackInput): string {
  const pack = {
    product: "CrewCard — 3-Tier Optimistic Spend Governance",
    format: "crewcard-audit-pack/v1",
    generated_at: i.generatedAt ?? new Date().toISOString(),
    network: i.mode === "live" ? "Stellar Testnet" : "Local Simulation (No Chain Calls)",
    contract_id: i.contractId,
    wasm_sha256: i.wasmSha256,
    journal_seq: i.journal.seq,
    journal_head: i.journal.head,
    independent_verification: i.verification
      ? {
          result: i.verification.ok ? "VERIFIED" : "MISMATCH",
          recomputed_head: i.verification.recomputedHead,
          recorded_head: i.verification.recordedHead,
          entries: i.verification.entriesSeen,
          reason: i.verification.reason,
          steps: i.verification.steps,
        }
      : { result: "NOT RUN" },
    anchored_receipts: i.receipts,
    transactions: i.transactions,
    journal_entries: i.journalEntries,
    adversarial_attacks: i.attacks,
    reconciliation_rows: i.rows,
    note: "Stellar Testnet only. Amounts are in XLM. Receipt SHA-256 values are the invoice_hash committed on-chain.",
  };
  return JSON.stringify(pack, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2);
}
