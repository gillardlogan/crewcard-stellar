// Live Stellar Testnet client for CrewCard.
// Every call here is a REAL Soroban RPC request against https://soroban-testnet.stellar.org.
// Keys are generated fresh in browser memory for each session and never persisted or committed.

import {
  Address,
  BASE_FEE,
  Keypair,
  nativeToScVal,
  Operation,
  rpc,
  scValToNative,
  TransactionBuilder,
  xdr,
  type Transaction,
} from "@stellar/stellar-sdk";
import { p256 } from "@noble/curves/nist.js";
import { CONTRACT_ID, TESTNET_RPC_URL, WASM_SHA256, XLM_SAC_ID } from "./testnet.ts";

export const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
export const FRIENDBOT_URL = "https://friendbot.stellar.org";
export const PASSKEY_DOMAIN_TAG = "crewcard:v2:payout";
export const EXPLORER_CONTRACT_BASE = "https://stellar.expert/explorer/testnet/contract/";
export const EXPLORER_ACCOUNT_BASE = "https://stellar.expert/explorer/testnet/account/";

export const CONTRACT_ERROR_NAMES: Record<number, string> = {
  1: "AlreadyInitialized",
  2: "NotInitialized",
  3: "PolicyAlreadyExists",
  4: "PolicyNotFound",
  5: "PolicyFrozen",
  6: "PolicyRevoked",
  7: "PolicyExpired",
  8: "InvalidAmount",
  9: "InvalidPolicy",
  10: "PayeeNotApproved",
  11: "ExceedsVetoCap",
  12: "ExceedsPeriodCap",
  13: "InsufficientTreasury",
  14: "Overflow",
  15: "InvalidPasskey",
  16: "PasskeyNotConfigured",
  17: "InvalidNonce",
  18: "InvalidWebAuthnData",
  19: "DisbursementNotFound",
  20: "NotPending",
  21: "VetoWindowActive",
  22: "VetoWindowElapsed",
};

export function hex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function fromHex(h: string): Uint8Array {
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const len = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(len);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export async function sha256(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
}

// ---------- ScVal helpers (exact XDR encodings used by the contract's to_xdr calls) ----------

export function scvAddressXdr(addr: string): Uint8Array {
  return new Uint8Array(Address.fromString(addr).toScVal().toXDR());
}
export function scvSymbolXdr(sym: string): Uint8Array {
  return new Uint8Array(nativeToScVal(sym, { type: "symbol" }).toXDR());
}
export function scvStringXdr(s: string): Uint8Array {
  return new Uint8Array(nativeToScVal(s, { type: "string" }).toXDR());
}

export function i128BE(v: bigint): Uint8Array {
  if (v < -(1n << 127n) || v >= 1n << 127n) throw new Error("amount out of i128 range");
  let u = v < 0n ? (1n << 128n) + v : v;
  const out = new Uint8Array(16);
  for (let i = 15; i >= 0; i--) {
    out[i] = Number(u & 0xffn);
    u >>= 8n;
  }
  return out;
}

export function u64BE(v: bigint | number): Uint8Array {
  let u = BigInt(v);
  const out = new Uint8Array(8);
  for (let i = 7; i >= 0; i--) {
    out[i] = Number(u & 0xffn);
    u >>= 8n;
  }
  return out;
}

export interface PasskeyPayloadArgs {
  contractId: string;
  policyId: string;
  payee: string;
  amount: bigint;
  invoiceHash: Uint8Array;
  nonce: bigint | number;
  note: string;
}

/**
 * Byte-for-byte mirror of compute_passkey_payload_hash() in contracts/crewcard/src/lib.rs:
 * sha256("crewcard:v2:payout" || contract.to_xdr() || policy_id.to_xdr() || payee.to_xdr()
 *        || amount.to_be_bytes() || invoice_hash || nonce.to_be_bytes() || note.to_xdr())
 */
export async function computePasskeyPayloadHash(a: PasskeyPayloadArgs): Promise<Uint8Array> {
  const buf = concat([
    new TextEncoder().encode(PASSKEY_DOMAIN_TAG),
    scvAddressXdr(a.contractId),
    scvSymbolXdr(a.policyId),
    scvAddressXdr(a.payee),
    i128BE(a.amount),
    a.invoiceHash,
    u64BE(a.nonce),
    scvStringXdr(a.note),
  ]);
  return sha256(buf);
}

// ---------- Real P-256 (secp256r1) key handling ----------

export interface P256Key {
  kind: "browser-p256";
  privateKey: Uint8Array; // 32-byte scalar, memory only
  publicKeyUncompressed: Uint8Array; // 65 bytes, 0x04 || X || Y (contract expects BytesN<65>)
}

/** Generate a real P-256 keypair with Web Crypto, export it, and keep it only in memory. */
export async function generateBrowserP256Key(): Promise<P256Key> {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const b64u = (s: string) => {
    const b = s.replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  };
  if (!jwk.d) throw new Error("Web Crypto did not export the P-256 private scalar");
  return { kind: "browser-p256", privateKey: b64u(jwk.d), publicKeyUncompressed: raw };
}

/** Sign a 32-byte digest directly (prehash: false) and normalize to low-S, returning 64-byte r||s. */
export function signDigestLowS(privateKey: Uint8Array, digest: Uint8Array): Uint8Array {
  const sig = p256.sign(digest, privateKey, { prehash: false, lowS: true, format: "compact" });
  return sig instanceof Uint8Array ? sig : (sig as { toBytes: (f: "compact") => Uint8Array }).toBytes("compact");
}

export function verifyDigestLowS(publicKey: Uint8Array, digest: Uint8Array, sig: Uint8Array): boolean {
  return p256.verify(sig, digest, publicKey, { prehash: false, lowS: true, format: "compact" });
}

export function isLowS(sig: Uint8Array): boolean {
  const s = BigInt("0x" + hex(sig.slice(32)));
  return s <= p256.Point.Fn.ORDER / 2n;
}

// ---------- Session ----------

export interface LiveTx {
  step: number;
  label: string;
  fn: string;
  hash: string;
  ledger: number;
}

export interface LivePending {
  disbursementId: number;
  policyId: string;
  payee: string;
  amount: bigint;
  invoiceHash: string;
  note: string;
  createdLedger: number;
  unlockLedger: number;
  status: "Pending" | "Claimed" | "Vetoed";
  authLabel: string;
  requestTx?: string;
  settleTx?: string;
}

export interface LivePolicy {
  policyId: string;
  label: string;
  instantCap: bigint;
  vetoCap: bigint;
  periodCap: bigint;
  periodSpent: bigint;
  vetoWindowLedgers: number;
  passkeyNonce: number;
  hasPasskey: boolean;
  passkeyPkHex: string;
  approvedPayees: string[];
  frozen: boolean;
}

export interface LiveJournalRow {
  seq: number;
  action: "InstantPaid" | "PendingQueued" | "PayoutVetoed" | "PayoutClaimed";
  disbursementId: number;
  policyId: string;
  payee: string;
  amount: bigint;
  invoiceHash: string;
  authLabel: string;
  ledger: number;
  headHash: string;
  prevHead: string;
  txHash: string;
}

export interface LiveChainState {
  ledger: number;
  held: bigint;
  reserved: bigint;
  available: bigint;
  disbursed: bigint;
  journalSeq: number;
  journalHead: string;
  policies: Record<string, LivePolicy>;
  pending: LivePending[];
}

export interface LiveSession {
  contractId: string;
  deployLedger: number;
  admin: Keypair;
  contractor: Keypair;
  anchor: Keypair;
  stranger: Keypair;
  passkey: P256Key;
  setupTxs: LiveTx[];
  actionTxs: LiveTx[];
  journal: LiveJournalRow[];
  state: LiveChainState | null;
  wasmVerified: boolean;
}

export class LiveContractError extends Error {
  code: number | null;
  variant: string;
  simulated: boolean;
  constructor(code: number | null, raw: string, simulated: boolean) {
    super(raw);
    this.name = "LiveContractError";
    this.code = code;
    this.variant = code !== null ? CONTRACT_ERROR_NAMES[code] ?? "Unknown" : "Unknown";
    this.simulated = simulated;
  }
  get hostErrorLabel(): string {
    return this.code !== null
      ? `HostError: Error(Contract, #${this.code}) · ${this.variant}`
      : this.message.slice(0, 220);
  }
}

export function parseContractError(msg: string): number | null {
  const m = /Error\(Contract,\s*#(\d+)\)/.exec(msg);
  return m ? Number(m[1]) : null;
}

const server = new rpc.Server(TESTNET_RPC_URL);

export function getServer(): rpc.Server {
  return server;
}

export async function latestLedger(): Promise<number> {
  return (await server.getLatestLedger()).sequence;
}

async function friendbot(pub: string): Promise<void> {
  const res = await fetch(`${FRIENDBOT_URL}/?addr=${encodeURIComponent(pub)}`);
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    if (!/already|exist/i.test(txt)) throw new Error(`Friendbot funding failed (HTTP ${res.status})`);
  }
}

export interface InvokeOutcome {
  hash: string;
  ledger: number;
  returnValue: unknown;
  events: { topics: unknown[]; value: unknown }[];
}

type Op = ReturnType<typeof Operation.invokeContractFunction>;

async function buildTx(source: Keypair, op: Op): Promise<Transaction> {
  const acct = await server.getAccount(source.publicKey());
  return new TransactionBuilder(acct, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(op)
    .setTimeout(90)
    .build();
}

async function submit(source: Keypair, prepared: Transaction): Promise<InvokeOutcome> {
  prepared.sign(source);
  const sent = await server.sendTransaction(prepared);
  if (sent.status === "ERROR") {
    throw new Error(`Transaction rejected by RPC: ${JSON.stringify(sent.errorResult ?? sent)}`);
  }
  const final = await server.pollTransaction(sent.hash, { attempts: 40 });
  if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    const xr = (final as { resultXdr?: xdr.TransactionResult }).resultXdr;
    throw new Error(`Transaction ${sent.hash} failed: ${final.status} ${xr ? xr.toXDR("base64") : ""}`);
  }
  let returnValue: unknown = undefined;
  try {
    const rv = (final as { returnValue?: xdr.ScVal }).returnValue;
    if (rv) returnValue = scValToNative(rv);
  } catch {
    returnValue = undefined;
  }
  return { hash: sent.hash, ledger: final.ledger, returnValue, events: [] };
}

/** Simulate + assemble + sign + send a contract invocation signed by the ephemeral session source. */
export async function invokeLive(source: Keypair, contractId: string, fn: string, args: xdr.ScVal[]): Promise<InvokeOutcome> {
  const tx = await buildTx(source, Operation.invokeContractFunction({ contract: contractId, function: fn, args }));
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new LiveContractError(parseContractError(sim.error), sim.error, true);
  }
  const prepared = rpc.assembleTransaction(tx, sim).build();
  return submit(source, prepared);
}

export interface FailureProbe {
  refused: boolean;
  raw: string;
  code: number | null;
  submitted: boolean;
  hash?: string;
  ledger?: number;
  txStatus?: string;
}

/**
 * Adversarial probe: simulate a call that is expected to be refused. When Soroban RPC simulation
 * reports the refusal, the (failing) transaction is still signed and submitted so the refusal is
 * recorded on the Testnet ledger and can be opened on Stellar Expert. If the network refuses to
 * include it, the result falls back to the RPC simulation error (submitted = false).
 */
export async function probeExpectedFailure(source: Keypair, contractId: string, fn: string, args: xdr.ScVal[]): Promise<FailureProbe> {
  const tx = await buildTx(source, Operation.invokeContractFunction({ contract: contractId, function: fn, args }));
  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationError(sim)) {
    return { refused: false, raw: "Soroban simulation accepted this call (attack NOT blocked)", code: null, submitted: false };
  }
  const raw = sim.error;
  const code = parseContractError(raw);
  try {
    tx.sign(source);
    const sent = await server.sendTransaction(tx);
    if (sent.status === "ERROR") return { refused: true, raw, code, submitted: false };
    const final = await server.pollTransaction(sent.hash, { attempts: 30 });
    if (final.status === rpc.Api.GetTransactionStatus.NOT_FOUND) return { refused: true, raw, code, submitted: false, hash: sent.hash };
    return {
      refused: final.status !== rpc.Api.GetTransactionStatus.SUCCESS,
      raw,
      code,
      submitted: true,
      hash: sent.hash,
      ledger: final.ledger,
      txStatus: String(final.status),
    };
  } catch {
    return { refused: true, raw, code, submitted: false };
  }
}

/** Read-only simulation of a contract call (never submitted). */
export async function simulateLive(sourcePub: string, contractId: string, fn: string, args: xdr.ScVal[]): Promise<{ ok: boolean; value?: unknown; error?: string; code?: number | null }> {
  const acct = await server.getAccount(sourcePub);
  const tx = new TransactionBuilder(acct, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(Operation.invokeContractFunction({ contract: contractId, function: fn, args }))
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    return { ok: false, error: sim.error, code: parseContractError(sim.error) };
  }
  const rv = sim.result?.retval;
  return { ok: true, value: rv ? scValToNative(rv) : undefined };
}

// ScVal arg builders
export const arg = {
  address: (a: string) => Address.fromString(a).toScVal(),
  symbol: (s: string) => nativeToScVal(s, { type: "symbol" }),
  string: (s: string) => nativeToScVal(s, { type: "string" }),
  i128: (v: bigint) => nativeToScVal(v, { type: "i128" }),
  u64: (v: bigint | number) => nativeToScVal(BigInt(v), { type: "u64" }),
  u32: (v: number) => nativeToScVal(v, { type: "u32" }),
  bytes: (b: Uint8Array) => xdr.ScVal.scvBytes(b),
  void: () => xdr.ScVal.scvVoid(),
  someBytes: (b: Uint8Array) => xdr.ScVal.scvBytes(b),
  vecAddr: (xs: string[]) => xdr.ScVal.scvVec(xs.map((x) => Address.fromString(x).toScVal())),
};

export type ProgressFn = (step: string, detail?: string, hash?: string) => void;

export async function verifyWasmOnTestnet(): Promise<boolean> {
  try {
    const wasm = await server.getContractWasmByHash(WASM_SHA256, "hex");
    const digest = hex(await sha256(new Uint8Array(wasm)));
    return digest === WASM_SHA256 && wasm.length === 30027;
  } catch {
    return false;
  }
}

export async function launchLiveSession(progress: ProgressFn): Promise<LiveSession> {
  progress("keys", "Generating ephemeral Ed25519 Testnet accounts (admin, contractor, anchor, stranger) in browser memory");
  const admin = Keypair.random();
  const contractor = Keypair.random();
  const anchor = Keypair.random();
  const stranger = Keypair.random();

  progress("passkey", "Generating a real Web Crypto P-256 (secp256r1) keypair in browser memory");
  const passkey = await generateBrowserP256Key();

  progress("wasm", "Verifying the uploaded CrewCard WASM hash on Stellar Testnet");
  const wasmVerified = await verifyWasmOnTestnet();
  if (!wasmVerified) throw new Error("CrewCard WASM hash could not be verified on Stellar Testnet");

  progress("fund", "Funding ephemeral accounts via Stellar Testnet Friendbot");
  await friendbot(admin.publicKey());
  await friendbot(contractor.publicKey());
  await friendbot(anchor.publicKey());

  const setupTxs: LiveTx[] = [];
  const rec = (label: string, fn: string, o: InvokeOutcome) =>
    setupTxs.push({ step: setupTxs.length + 1, label, fn, hash: o.hash, ledger: o.ledger });

  progress("deploy", "Deploying a fresh CrewCard instance from verified WASM a26d3760…8a3964");
  const deployTx = await buildTx(
    admin,
    Operation.createCustomContract({
      address: Address.fromString(admin.publicKey()),
      wasmHash: fromHex(WASM_SHA256),
    })
  );
  const dsim = await server.simulateTransaction(deployTx);
  if (rpc.Api.isSimulationError(dsim)) throw new Error(`Deploy simulation failed: ${dsim.error}`);
  const deployed = await submit(admin, rpc.assembleTransaction(deployTx, dsim).build());
  const contractId = Address.fromScVal(deployed.returnValue instanceof Object && "toScVal" in (deployed.returnValue as object)
    ? (deployed.returnValue as Address).toScVal()
    : Address.fromString(String(deployed.returnValue)).toScVal()).toString();
  rec("Deploy fresh CrewCard instance", "createCustomContract", deployed);
  progress("deploy", `Deployed ${contractId}`, deployed.hash);

  const init = await invokeLive(admin, contractId, "init", [arg.address(admin.publicKey()), arg.address(XLM_SAC_ID)]);
  rec("init (session admin + native XLM SAC)", "init", init);
  progress("init", "Initialized treasury with session admin", init.hash);

  const dep = await invokeLive(admin, contractId, "deposit_treasury", [
    arg.address(admin.publicKey()),
    arg.address(XLM_SAC_ID),
    arg.i128(500n * 10_000_000n),
  ]);
  rec("deposit_treasury (500 XLM)", "deposit_treasury", dep);
  progress("deposit", "Deposited 500 XLM into the session treasury", dep.hash);

  const pk = arg.someBytes(passkey.publicKeyUncompressed);
  const X = 10_000_000n;
  const ops = await invokeLive(admin, contractId, "issue_policy", [
    arg.symbol("ops_b2b"),
    arg.string("Ops - Cross-Border Contractors"),
    arg.address(admin.publicKey()),
    pk,
    arg.address(XLM_SAC_ID),
    arg.i128(50n * X),
    arg.i128(200n * X),
    arg.i128(500n * X),
    arg.u32(17280),
    arg.u32(6),
    arg.vecAddr([contractor.publicKey()]),
    arg.u64(0),
  ]);
  rec("issue_policy ops_b2b (P-256 key configured)", "issue_policy", ops);
  progress("policy", "Issued ops_b2b with the browser P-256 public key", ops.hash);

  const field = await invokeLive(admin, contractId, "issue_policy", [
    arg.symbol("field_ops"),
    arg.string("Field - Relief Disbursements"),
    arg.address(admin.publicKey()),
    pk,
    arg.address(XLM_SAC_ID),
    arg.i128(25n * X),
    arg.i128(150n * X),
    arg.i128(400n * X),
    arg.u32(17280),
    arg.u32(6),
    arg.vecAddr([anchor.publicKey()]),
    arg.u64(0),
  ]);
  rec("issue_policy field_ops (P-256 key configured)", "issue_policy", field);
  progress("policy", "Issued field_ops with the browser P-256 public key", field.hash);

  const session: LiveSession = {
    contractId,
    deployLedger: deployed.ledger,
    admin,
    contractor,
    anchor,
    stranger,
    passkey,
    setupTxs,
    actionTxs: [],
    journal: [],
    state: null,
    wasmVerified,
  };
  session.state = await readLiveState(session);
  return session;
}

function big(v: unknown): bigint {
  if (typeof v === "bigint") return v;
  if (typeof v === "number") return BigInt(v);
  if (typeof v === "string") return BigInt(v);
  return 0n;
}
function num(v: unknown): number {
  return Number(big(v));
}
function bytesHex(v: unknown): string {
  if (v instanceof Uint8Array) return hex(v);
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && "data" in (v as object)) return hex(new Uint8Array((v as { data: Uint8Array }).data));
  return "";
}
function addrStr(v: unknown): string {
  if (typeof v === "string") return v;
  if (v && typeof v === "object" && "toString" in v) return String(v);
  return "";
}

export async function readLiveState(session: LiveSession, contractId = session.contractId): Promise<LiveChainState> {
  const src = session.admin.publicKey();
  const [ledger, summary, ids] = await Promise.all([
    latestLedger(),
    simulateLive(src, contractId, "get_treasury_summary", []),
    simulateLive(src, contractId, "list_policy_ids", []),
  ]);
  if (!summary.ok) throw new Error(`get_treasury_summary simulation failed: ${summary.error}`);
  const s = summary.value as Record<string, unknown>;
  const policies: Record<string, LivePolicy> = {};
  for (const pid of (ids.value as unknown[] | undefined) ?? []) {
    const p = await simulateLive(src, contractId, "get_policy", [arg.symbol(String(pid))]);
    if (!p.ok) continue;
    const pv = p.value as Record<string, unknown>;
    const pkRaw = pv.passkey_pk;
    policies[String(pid)] = {
      policyId: String(pid),
      label: String(pv.label ?? pid),
      instantCap: big(pv.instant_cap),
      vetoCap: big(pv.veto_cap),
      periodCap: big(pv.period_cap),
      periodSpent: big(pv.period_spent),
      vetoWindowLedgers: num(pv.veto_window_ledgers),
      passkeyNonce: num(pv.passkey_nonce),
      hasPasskey: pkRaw !== null && pkRaw !== undefined,
      passkeyPkHex: pkRaw ? bytesHex(pkRaw) : "",
      approvedPayees: ((pv.approved_payees as unknown[]) ?? []).map(addrStr),
      frozen: Boolean(pv.frozen),
    };
  }
  const pids = await simulateLive(src, contractId, "list_pending_ids", []);
  const pending: LivePending[] = [];
  for (const id of (pids.value as unknown[] | undefined) ?? []) {
    const p = await simulateLive(src, contractId, "get_pending", [arg.u64(big(id))]);
    if (!p.ok) continue;
    const pv = p.value as Record<string, unknown>;
    const st = pv.status;
    const statusName =
      typeof st === "number" || typeof st === "bigint"
        ? ["Pending", "Claimed", "Vetoed"][Number(st)] ?? "Pending"
        : Array.isArray(st)
          ? String(st[0])
          : typeof st === "object" && st
            ? String(Object.keys(st)[0])
            : String(st);
    pending.push({
      disbursementId: num(pv.disbursement_id),
      policyId: String(pv.policy_id),
      payee: addrStr(pv.payee),
      amount: big(pv.amount),
      invoiceHash: bytesHex(pv.invoice_hash),
      note: String(pv.note ?? ""),
      createdLedger: num(pv.created_ledger),
      unlockLedger: num(pv.unlock_ledger),
      status: (["Pending", "Claimed", "Vetoed"].includes(statusName) ? statusName : "Pending") as LivePending["status"],
      authLabel: "",
    });
  }
  return {
    ledger,
    held: big(s.held_balance),
    reserved: big(s.reserved_balance),
    available: big(s.available_balance),
    disbursed: big(s.total_disbursed),
    journalSeq: num(s.journal_seq),
    journalHead: bytesHex(s.journal_head),
    policies,
    pending,
  };
}

/** Read-only live state of the canonical Phase 1 deployment (no session keys needed). */
export async function readCanonicalSummary(): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(TESTNET_RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLatestLedger" }),
    });
    if (!res.ok) return null;
    return { ledger: ((await res.json()) as { result?: { sequence?: number } }).result?.sequence ?? null, contract: CONTRACT_ID };
  } catch {
    return null;
  }
}

export interface PasskeyRequest {
  policyId: string;
  payee: string;
  amount: bigint;
  invoiceRef: string;
  note: string;
  /** Optional exact 32-byte invoice_hash (e.g. SHA-256 of an uploaded receipt/PO file). */
  invoiceHashOverride?: Uint8Array;
}

export interface SignedPasskeyCall {
  args: xdr.ScVal[];
  payloadHash: string;
  signature: string;
  invoiceHash: string;
  nonce: number;
  lowS: boolean;
  verifiedLocally: boolean;
}

export async function buildSignedPasskeyCall(session: LiveSession, req: PasskeyRequest): Promise<SignedPasskeyCall> {
  const policy = session.state?.policies[req.policyId];
  const nonce = policy ? policy.passkeyNonce : 0;
  const invoiceHash = req.invoiceHashOverride
    ? new Uint8Array(req.invoiceHashOverride)
    : await sha256(new TextEncoder().encode(req.invoiceRef.trim() || "INV-UNTITLED"));
  const payload = await computePasskeyPayloadHash({
    contractId: session.contractId,
    policyId: req.policyId,
    payee: req.payee,
    amount: req.amount,
    invoiceHash,
    nonce,
    note: req.note,
  });
  // Cross-check our client-side domain-separated hash against the contract's own preview on Testnet.
  const preview = await simulateLive(session.admin.publicKey(), session.contractId, "preview_passkey_payload_hash", [
    arg.symbol(req.policyId),
    arg.address(req.payee),
    arg.i128(req.amount),
    arg.bytes(invoiceHash),
    arg.string(req.note),
    arg.u64(nonce),
  ]);
  if (preview.ok && preview.value) {
    const onchain = bytesHex(preview.value);
    if (onchain && onchain !== hex(payload)) {
      throw new Error(`Passkey payload hash mismatch: browser ${hex(payload)} vs contract ${onchain}`);
    }
  }
  const signature = signDigestLowS(session.passkey.privateKey, payload);
  return {
    args: [
      arg.symbol(req.policyId),
      arg.address(req.payee),
      arg.i128(req.amount),
      arg.bytes(invoiceHash),
      arg.string(req.note),
      arg.u64(nonce),
      arg.bytes(signature),
      arg.bytes(new Uint8Array()),
      arg.bytes(new Uint8Array()),
    ],
    payloadHash: hex(payload),
    signature: hex(signature),
    invoiceHash: hex(invoiceHash),
    nonce,
    lowS: isLowS(signature),
    verifiedLocally: verifyDigestLowS(session.passkey.publicKeyUncompressed, payload, signature),
  };
}

export async function refreshSession(session: LiveSession): Promise<void> {
  session.state = await readLiveState(session);
}

export interface SummaryView {
  held: bigint;
  reserved: bigint;
  available: bigint;
  disbursed: bigint;
  journalSeq: number;
  journalHead: string;
}

/**
 * Read-only Soroban RPC simulateTransaction of get_treasury_summary.
 * Uses a placeholder source account that is never charged (simulation only, nothing submitted).
 */
export async function readSummaryReadOnly(contractId: string, sourcePub: string): Promise<SummaryView | null> {
  try {
    const r = await simulateLive(sourcePub, contractId, "get_treasury_summary", []);
    if (!r.ok || !r.value) return null;
    const s = r.value as Record<string, unknown>;
    return {
      held: big(s.held_balance),
      reserved: big(s.reserved_balance),
      available: big(s.available_balance),
      disbursed: big(s.total_disbursed),
      journalSeq: num(s.journal_seq),
      journalHead: bytesHex(s.journal_head),
    };
  } catch {
    return null;
  }
}
