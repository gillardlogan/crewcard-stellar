import "./styles.css";
import {
  ContractError,
  DEMO_PAYEES,
  type SandboxState,
  createInitialState,
  executeClaimPayout,
  executeRequestPayout,
  executeVetoPayout,
  formatXlm,
  getAvailableBalance,
  previewTier,
  setPolicyFrozen,
  sha256Hex,
  shortAddr,
  shortHash,
  xlmToStroops,
} from "./engine";
import {
  enrollBrowserPasskey,
  hasEnrolledWebAuthn,
  signPayoutPayload,
} from "./passkey";
import {
  CONTRACT_ID,
  EXPLORER_TX_BASE,
  type LiveRpcStatus,
  STELLAR_LAB_URL,
  VERIFIED_TESTNET_SNAPSHOT,
  VERIFIED_TESTNET_TXS,
  WASM_SHA256,
  XLM_SAC_ID,
  fetchLiveTestnetStatus,
} from "./testnet";
import {
  EXPLORER_CONTRACT_BASE,
  LiveContractError,
  type LiveSession,
  type P256Key,
  computePasskeyPayloadHash,
  generateBrowserP256Key,
  probeExpectedFailure,
  sha256,
  signDigestLowS,
  verifyDigestLowS,
  arg,
  buildSignedPasskeyCall,
  hex as bytesToHex,
  invokeLive,
  latestLedger,
  launchLiveSession,
  readLiveState,
  refreshSession,
  simulateLive,
  readSummaryReadOnly,
  type SummaryView,
} from "./livechain";
import { xdr } from "@stellar/stellar-sdk";

import { type AppMode } from "./modes";
import {
  ATTACKS,
  RECEIPT_PRESETS,
  type AnchoredReceipt,
  type AttackId,
  type AttackResult,
  type ChainVerification,
  type AuditRow,
  type OnChainJournalEntry,
  attackMatched,
  buildAuditPackJson,
  buildReconciliationCsv,
  describeSorobanError,
  fetchOnChainJournal,
  flipSignatureByte,
  readJournalHead,
  sha256BytesHex,
  verifyJournalChain,
  verifySimulationChain,
} from "./audit.ts";
import { renderAttackPanel, renderAuditPanel, renderCompareStrip, renderReceiptPanel, type PanelsView } from "./panels.ts";
import { fromHex } from "./livechain";

interface ComposerForm {
  policyId: string;
  payee: string;
  amountXlm: string;
  invoiceRef: string;
  note: string;
  authMode: "passkey" | "delegate";
}

interface BannerState {
  kind: "ok" | "warn" | "err";
  title: string;
  detail: string;
  code?: string;
  txs?: { label: string; hash: string }[];
  modeTag?: string;
}

const COPY_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
const CHECK_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
const LOGO_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"></rect><line x1="2" y1="10" x2="22" y2="10"></line></svg>`;

// ===================== Receipt anchoring, adversarial challenge, audit pack =====================

let anchored: AnchoredReceipt | null = null;
let anchorNote = "";
const receiptLabels: Record<string, string> = {};
const anchoredReceipts: AnchoredReceipt[] = [];
let attackResults: Partial<Record<AttackId, AttackResult>> = {};
let attackRunning: AttackId | "all" | null = null;
let verification: ChainVerification | null = null;
let lastVerifiedEntries: OnChainJournalEntry[] = [];
let verifying = false;
let exportNote = "";
let simKey: P256Key | null = null;
const simSpentNonces: Record<string, number[]> = {};
const simSignedByNonce: Record<string, { nonce: number; sig: Uint8Array; digest: Uint8Array }> = {};

function resetUpgradeState(): void {
  attackResults = {};
  attackRunning = null;
  verification = null;
  lastVerifiedEntries = [];
  exportNote = "";
}

function panelsView(): PanelsView {
  return {
    live: isLive(),
    sessionReady: Boolean(liveSession),
    busy: liveBusy || liveLaunching || attackRunning !== null || verifying,
    anchored,
    anchorNote,
    attacks: attackResults,
    attackRunning,
    verification,
    verifying,
    exportNote,
    esc: escapeHtml,
    shortHash,
    explorerTx: (h: string) => EXPLORER_TX_BASE + h,
  };
}

function anchoredOverrideBytes(): Uint8Array | undefined {
  return anchored ? fromHex(anchored.sha256) : undefined;
}

async function anchorBytes(bytes: Uint8Array, label: string, filename: string, source: "file" | "preset"): Promise<void> {
  const digest = await sha256BytesHex(bytes);
  anchored = { label, filename, sizeBytes: bytes.length, sha256: digest, source };
  receiptLabels[digest] = label;
  if (!anchoredReceipts.some((r) => r.sha256 === digest)) anchoredReceipts.push(anchored);
  anchorNote = "";
  invoiceHashPreview = digest;
  render();
}

async function anchorPreset(id: string): Promise<void> {
  const p = RECEIPT_PRESETS.find((x) => x.id === id);
  if (!p) return;
  form.policyId = p.policyId;
  form.payee = p.payeeKind === "contractor" ? DEMO_PAYEES[0].address : DEMO_PAYEES[1].address;
  form.amountXlm = p.amountXlm;
  form.invoiceRef = p.label;
  form.note = p.note;
  await anchorBytes(new TextEncoder().encode(p.body), p.label, p.filename, "preset");
}

async function anchorFile(file: File): Promise<void> {
  const buf = new Uint8Array(await file.arrayBuffer());
  form.invoiceRef = file.name;
  await anchorBytes(buf, file.name, file.name, "file");
}

function downloadText(filename: string, text: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function xlmPlain(v: bigint): string {
  return formatXlm(v).replace(/ XLM$/, "");
}

// ---------- Live helpers ----------

async function liveTreasuryHeld(ls: LiveSession): Promise<bigint> {
  const s = await readSummaryReadOnly(ls.contractId, ls.admin.publicKey());
  return s ? s.held : (ls.state?.held ?? 0n);
}

interface LiveSigned {
  args: xdr.ScVal[];
  signature: Uint8Array;
  nonce: number;
}

async function liveSignRaw(ls: LiveSession, policyId: string, payee: string, amount: bigint, nonce: number, note: string): Promise<LiveSigned> {
  const invoiceHash = await sha256(new TextEncoder().encode("ATTACK-" + note));
  const digest = await computePasskeyPayloadHash({ contractId: ls.contractId, policyId, payee, amount, invoiceHash, nonce, note });
  const signature = signDigestLowS(ls.passkey.privateKey, digest);
  return {
    nonce,
    signature,
    args: [
      arg.symbol(policyId),
      arg.address(payee),
      arg.i128(amount),
      arg.bytes(invoiceHash),
      arg.string(note),
      arg.u64(nonce),
      arg.bytes(signature),
      arg.bytes(new Uint8Array()),
      arg.bytes(new Uint8Array()),
    ],
  };
}

function withSignature(args: xdr.ScVal[], sig: Uint8Array): xdr.ScVal[] {
  const copy = [...args];
  copy[6] = arg.bytes(sig);
  return copy;
}

async function liveSetFrozen(ls: LiveSession, pid: string, frozen: boolean): Promise<{ hash: string; ledger: number }> {
  const out = await invokeLive(ls.admin, ls.contractId, "set_frozen", [arg.symbol(pid), xdr.ScVal.scvBool(frozen)]);
  liveRecord(frozen ? "set_frozen(true)" : "set_frozen(false)", "set_frozen", out.hash, out.ledger);
  return { hash: out.hash, ledger: out.ledger };
}

/** Make sure ops_b2b has spent at least one passkey nonce so a replay is possible. */
async function liveEnsureSpentNonce(ls: LiveSession): Promise<{ nonce: number; setupTx?: string }> {
  await refreshSession(ls);
  const cur = ls.state?.policies.ops_b2b?.passkeyNonce ?? 0;
  if (cur > 0) return { nonce: cur - 1 };
  const payee = ls.contractor.publicKey();
  const signed = await liveSignRaw(ls, "ops_b2b", payee, xlmToStroops(1), 0, "replay-setup");
  const out = await invokeLive(ls.admin, ls.contractId, "request_payout_passkey", signed.args);
  liveRecord("request_payout_passkey (1 XLM, replay setup)", "request_payout_passkey", out.hash, out.ledger);
  const rv = (out.returnValue ?? {}) as Record<string, unknown>;
  await refreshSession(ls);
  liveJournalPush("InstantPaid", Number(bigOf(rv.journal_seq)), 0, "ops_b2b", payee, xlmToStroops(1), "", "Browser P-256 Key (secp256r1) · verified on-chain", out.ledger, hexOf(rv.journal_head), out.hash);
  return { nonce: 0, setupTx: out.hash };
}

async function runLiveAttack(id: AttackId): Promise<AttackResult> {
  const def = ATTACKS.find((a) => a.id === id)!;
  const ls = liveSession!;
  const X = (n: number) => xlmToStroops(n);
  await refreshSession(ls);
  const before = await liveTreasuryHeld(ls);
  const extraTxs: { label: string; hash: string }[] = [];
  let args: xdr.ScVal[];
  let detail = "";
  const nonceNow = ls.state?.policies.ops_b2b?.passkeyNonce ?? 0;
  const contractor = ls.contractor.publicKey();

  if (id === "forged") {
    const s = await liveSignRaw(ls, "ops_b2b", contractor, X(5), nonceNow, "forged-signature");
    args = withSignature(s.args, flipSignatureByte(s.signature));
    detail = "Signed a 5 XLM Tier 1 payout with the session P-256 key, flipped byte 10 of the 64-byte signature, and sent it to request_payout_passkey.";
  } else if (id === "replay") {
    const spent = await liveEnsureSpentNonce(ls);
    if (spent.setupTx) extraTxs.push({ label: "Setup: 1 XLM payout that spent nonce 0", hash: spent.setupTx });
    const s = await liveSignRaw(ls, "ops_b2b", contractor, X(5), spent.nonce, "replay");
    args = s.args;
    detail = "Re-signed a valid payout using already-spent nonce " + spent.nonce + " and sent it to request_payout_passkey." + (spent.setupTx ? " No payout had used a nonce yet, so a 1 XLM setup payout was sent first to spend nonce 0." : "");
  } else if (id === "rogue") {
    await refreshSession(ls);
    const n = ls.state?.policies.ops_b2b?.passkeyNonce ?? 0;
    const s = await liveSignRaw(ls, "ops_b2b", ls.stranger.publicKey(), X(10), n, "rogue-payee");
    args = s.args;
    detail = "Signed a 10 XLM payout to an unapproved wallet with the correct key and nonce.";
  } else if (id === "cap") {
    await refreshSession(ls);
    const n = ls.state?.policies.ops_b2b?.passkeyNonce ?? 0;
    const s = await liveSignRaw(ls, "ops_b2b", contractor, X(250), n, "over-cap");
    args = s.args;
    detail = "Signed a 250 XLM payout to the approved contractor, above the 200 XLM veto cap.";
  } else {
    const f = await liveSetFrozen(ls, "ops_b2b", true);
    extraTxs.push({ label: "set_frozen(true) tx", hash: f.hash });
    await refreshSession(ls);
    const n = ls.state?.policies.ops_b2b?.passkeyNonce ?? 0;
    const s = await liveSignRaw(ls, "ops_b2b", contractor, X(5), n, "frozen");
    args = s.args;
    detail = "Finance froze ops_b2b with a real set_frozen(true) transaction (ledger #" + f.ledger.toLocaleString() + "), then a valid 5 XLM Tier 1 payout was attempted.";
  }

  const probe = await probeExpectedFailure(ls.admin, ls.contractId, "request_payout_passkey", args);

  if (id === "frozen") {
    try {
      const u = await liveSetFrozen(ls, "ops_b2b", false);
      extraTxs.push({ label: "set_frozen(false) tx", hash: u.hash });
      detail += " ops_b2b was then unfrozen on-chain (ledger #" + u.ledger.toLocaleString() + ").";
    } catch (e) {
      detail += " Unfreeze failed: " + (e instanceof Error ? e.message.slice(0, 120) : String(e));
    }
  }

  await refreshSession(ls);
  const after = await liveTreasuryHeld(ls);
  const desc = describeSorobanError(probe.raw);
  const matched = probe.refused && attackMatched(def, probe.code, probe.raw);
  let outcome = desc.label;
  if (def.expectedCode === null && probe.code === null && probe.refused) {
    outcome = "Soroban host trap · secp256r1_verify rejected the forged signature";
  }
  if (probe.submitted && probe.txStatus) detail += " Ledger result: " + probe.txStatus + ".";
  return {
    id,
    blocked: matched && before === after,
    outcome: probe.refused ? outcome : "NOT REFUSED",
    code: probe.code,
    detail: detail + (def.expectedCode === null && probe.code === null ? " Raw RPC diagnostic: " + desc.label : ""),
    proof: probe.submitted && probe.hash ? "submitted-failed-tx" : "rpc-simulation",
    txHash: probe.submitted ? probe.hash : undefined,
    ledger: probe.ledger,
    extraTxs,
    treasuryBefore: formatXlm(before),
    treasuryAfter: formatXlm(after),
    mode: "live",
  };
}

// ---------- Simulation helpers (real P-256 in the browser, simulation policy checks) ----------

async function simEnsureKey(): Promise<P256Key> {
  if (!simKey) simKey = await generateBrowserP256Key();
  return simKey;
}

async function simDigest(policyId: string, payee: string, amount: bigint, nonce: number): Promise<Uint8Array> {
  return computePasskeyPayloadHash({ contractId: CONTRACT_ID, policyId, payee, amount, invoiceHash: new Uint8Array(32), nonce, note: "attack" });
}

async function runSimAttack(id: AttackId): Promise<AttackResult> {
  const def = ATTACKS.find((a) => a.id === id)!;
  const key = await simEnsureKey();
  const before = state.heldBalance;
  const X = (n: number) => xlmToStroops(n);
  const pol = state.policies.ops_b2b;
  let outcome = "";
  let code: number | null = null;
  let blocked = false;
  let detail = "";
  let beforeAttack = before;
  const extraTxs: { label: string; hash: string }[] = [];

  const policyCheck = async (payee: string, amount: bigint): Promise<{ refused: boolean; code: number | null; label: string }> => {
    const snap = structuredClone(state);
    try {
      await executeRequestPayout(snap, { policyId: "ops_b2b", payee, amount, invoiceRef: "ATTACK", note: "attack", authLabel: "P-256 Key (Simulation)", signaturePreview: "" });
      return { refused: false, code: null, label: "NOT REFUSED" };
    } catch (e) {
      if (e instanceof ContractError) return { refused: true, code: e.code, label: e.hostErrorLabel };
      throw e;
    }
  };

  if (id === "forged") {
    const d = await simDigest("ops_b2b", DEMO_PAYEES[0].address, X(5), pol.passkeyNonce);
    const good = signDigestLowS(key.privateKey, d);
    const bad = flipSignatureByte(good);
    const okGood = verifyDigestLowS(key.publicKeyUncompressed, d, good);
    const okBad = verifyDigestLowS(key.publicKeyUncompressed, d, bad);
    blocked = okGood && !okBad;
    outcome = "secp256r1 signature invalid after 1-byte flip (checked with the real P-256 verifier in this browser)";
    detail = "The valid signature verifies; the same signature with byte 10 flipped does not. On Stellar Testnet this check is Soroban's secp256r1_verify host function.";
  } else if (id === "replay") {
    let spent = simSpentNonces.ops_b2b ?? [];
    if (spent.length === 0 && state.policies.ops_b2b.passkeyNonce > 0) spent = [state.policies.ops_b2b.passkeyNonce - 1];
    if (spent.length === 0) {
      await executeRequestPayout(state, { policyId: "ops_b2b", payee: DEMO_PAYEES[0].address, amount: X(1), invoiceRef: "REPLAY-SETUP", note: "replay setup", authLabel: "P-256 Key (Simulation)", signaturePreview: "" });
      pol.passkeyNonce = Math.max(pol.passkeyNonce, 1);
      spent = [0];
      simSpentNonces.ops_b2b = spent;
      detail = "No nonce had been used yet, so a 1 XLM setup payout spent nonce 0 first. ";
    }
    beforeAttack = state.heldBalance;
    const stale = spent[spent.length - 1];
    const refused = stale < state.policies.ops_b2b.passkeyNonce;
    blocked = refused;
    code = refused ? 17 : null;
    outcome = refused ? "HostError: Error(Contract, #17) · InvalidNonce" : "NOT REFUSED";
    detail += "Re-using spent nonce " + stale + " while the policy nonce is " + state.policies.ops_b2b.passkeyNonce + ". The simulation mirrors the contract's nonce check.";
  } else {
    let res: { refused: boolean; code: number | null; label: string };
    if (id === "rogue") {
      res = await policyCheck(DEMO_PAYEES[2].address, X(10));
      detail = "10 XLM payout to an unapproved wallet, checked by the simulation mirror of the contract rules.";
    } else if (id === "cap") {
      res = await policyCheck(DEMO_PAYEES[0].address, X(250));
      detail = "250 XLM payout, above the 200 XLM veto cap, checked by the simulation mirror.";
    } else {
      setPolicyFrozen(state, "ops_b2b", true);
      res = await policyCheck(DEMO_PAYEES[0].address, X(5));
      setPolicyFrozen(state, "ops_b2b", false);
      detail = "ops_b2b frozen in the simulation, valid 5 XLM payout attempted, then unfrozen.";
    }
    blocked = res.refused && res.code === def.expectedCode;
    code = res.code;
    outcome = res.label;
  }
  const after = state.heldBalance;
  if (id === "replay") {
    // setup payout legitimately paid 1 XLM; compare against post-setup balance
  }
  return {
    id,
    blocked: blocked && (id === "replay" ? beforeAttack === after : before === after),
    outcome,
    code,
    detail,
    proof: "local-simulation",
    extraTxs,
    treasuryBefore: formatXlm(id === "replay" ? beforeAttack : before),
    treasuryAfter: formatXlm(after),
    mode: "simulation",
  };
}

async function runAttack(id: AttackId): Promise<void> {
  if (attackRunning) return;
  if (isLive() && liveNeedsSession()) return;
  attackRunning = id;
  if (isLive()) liveBusy = true;
  render();
  try {
    attackResults[id] = isLive() ? await runLiveAttack(id) : await runSimAttack(id);
  } catch (e) {
    const def = ATTACKS.find((a) => a.id === id)!;
    attackResults[id] = {
      id, blocked: false, outcome: "Attack run failed", code: null,
      detail: e instanceof Error ? e.message.slice(0, 240) : String(e),
      proof: isLive() ? "rpc-simulation" : "local-simulation",
      treasuryBefore: "?", treasuryAfter: "?", mode: isLive() ? "live" : "simulation",
    };
    void def;
  } finally {
    attackRunning = null;
    liveBusy = false;
    render();
  }
}

async function runAllAttacks(): Promise<void> {
  if (attackRunning) return;
  if (isLive() && liveNeedsSession()) return;
  attackRunning = "all";
  if (isLive()) liveBusy = true;
  render();
  for (const a of ATTACKS) {
    try {
      attackResults[a.id] = isLive() ? await runLiveAttack(a.id) : await runSimAttack(a.id);
    } catch (e) {
      attackResults[a.id] = {
        id: a.id, blocked: false, outcome: "Attack run failed", code: null,
        detail: e instanceof Error ? e.message.slice(0, 240) : String(e),
        proof: isLive() ? "rpc-simulation" : "local-simulation",
        treasuryBefore: "?", treasuryAfter: "?", mode: isLive() ? "live" : "simulation",
      };
    }
    render();
  }
  attackRunning = null;
  liveBusy = false;
  render();
}

// ---------- Verification ----------

async function verifyChain(): Promise<void> {
  if (verifying) return;
  if (isLive() && liveNeedsSession()) return;
  verifying = true;
  render();
  try {
    if (isLive() && liveSession) {
      const ls = liveSession;
      const head = await readJournalHead(ls.admin.publicKey(), ls.contractId);
      const entries = await fetchOnChainJournal(ls.contractId, Math.max(1, ls.deployLedger - 1), XLM_SAC_ID);
      lastVerifiedEntries = entries;
      verification = head ? await verifyJournalChain(entries, head) : null;
      if (!head) anchorNote = "";
    } else {
      verification = await verifySimulationChain(state.journal, state.journalHead, state.journalSeq);
    }
  } catch (e) {
    verification = {
      ok: false, steps: [], recomputedHead: "", recordedSeq: 0, recordedHead: "", entriesSeen: 0,
      reason: "Verification could not complete: " + (e instanceof Error ? e.message.slice(0, 200) : String(e)),
    };
  } finally {
    verifying = false;
    render();
  }
}

// ---------- Export ----------

function tierFor(action: string): string {
  return action === "InstantPaid" ? "Tier 1 · Instant" : "Tier 2 · Optimistic Veto Window";
}

function auditRows(): { rows: AuditRow[]; cid: string } {
  const rows: AuditRow[] = [];
  if (isLive() && liveSession) {
    const ls = liveSession;
    const entries = lastVerifiedEntries.length ? lastVerifiedEntries : [];
    if (entries.length) {
      for (const e of entries) {
        rows.push({
          ledger: e.ledger, contractId: ls.contractId, policy: e.policyId, payee: e.payee,
          tier: tierFor(e.action), status: e.action, amountXlm: xlmPlain(e.amount),
          receiptLabel: receiptLabels[e.invoiceHash] ?? "", receiptSha256: e.invoiceHash,
          txHash: e.txHash, explorerUrl: EXPLORER_TX_BASE + e.txHash,
        });
      }
    } else {
      for (const j of ls.journal) {
        rows.push({
          ledger: j.ledger, contractId: ls.contractId, policy: j.policyId, payee: j.payee,
          tier: tierFor(j.action), status: j.action, amountXlm: xlmPlain(j.amount),
          receiptLabel: receiptLabels[j.invoiceHash] ?? "", receiptSha256: j.invoiceHash,
          txHash: j.txHash, explorerUrl: j.txHash ? EXPLORER_TX_BASE + j.txHash : "",
        });
      }
    }
    return { rows, cid: ls.contractId };
  }
  for (const j of [...state.journal].sort((a, b) => a.seq - b.seq)) {
    rows.push({
      ledger: j.ledger, contractId: CONTRACT_ID + " (simulation)", policy: j.policyId, payee: j.payeeName,
      tier: tierFor(j.action), status: j.action, amountXlm: xlmPlain(j.amount),
      receiptLabel: receiptLabels[j.invoiceHash] ?? j.note, receiptSha256: j.invoiceHash,
      txHash: "", explorerUrl: "",
    });
  }
  return { rows, cid: CONTRACT_ID };
}

async function exportCsv(): Promise<void> {
  if (isLive() && liveSession && lastVerifiedEntries.length === 0) await verifyChain();
  const { rows } = auditRows();
  downloadText("crewcard-reconciliation.csv", buildReconciliationCsv(rows), "text/csv;charset=utf-8");
  exportNote = "Downloaded crewcard-reconciliation.csv (" + rows.length + " rows).";
  render();
}

async function exportJson(): Promise<void> {
  if (!verification) await verifyChain();
  const { rows, cid } = auditRows();
  const live = isLive() && liveSession;
  const journal = live
    ? { seq: verification?.recordedSeq ?? liveSession!.state?.journalSeq ?? 0, head: verification?.recordedHead ?? liveSession!.state?.journalHead ?? "" }
    : { seq: state.journalSeq, head: state.journalHead };
  const json = buildAuditPackJson({
    mode: live ? "live" : "simulation",
    contractId: cid,
    wasmSha256: WASM_SHA256,
    journal,
    verification,
    transactions: live ? [...liveSession!.setupTxs, ...liveSession!.actionTxs].map((t) => ({ ...t, explorer: EXPLORER_TX_BASE + t.hash })) : [],
    journalEntries: live ? (lastVerifiedEntries.length ? lastVerifiedEntries : liveSession!.journal) : state.journal,
    receipts: anchoredReceipts,
    attacks: ATTACKS.map((a) => attackResults[a.id]).filter((x): x is AttackResult => Boolean(x)),
    rows,
  });
  downloadText("crewcard-audit-pack.json", json, "application/json");
  exportNote = "Downloaded crewcard-audit-pack.json.";
  render();
}

function bindUpgradeEvents(): void {
  document.querySelectorAll<HTMLButtonElement>("[data-receipt-preset]").forEach((b) => {
    b.addEventListener("click", () => void anchorPreset(b.dataset.receiptPreset ?? ""));
  });
  const input = document.getElementById("receipt-file") as HTMLInputElement | null;
  input?.addEventListener("change", () => {
    const f = input.files?.[0];
    if (f) void anchorFile(f);
  });
  const dz = document.getElementById("receipt-dropzone");
  dz?.addEventListener("dragover", (e) => {
    e.preventDefault();
    dz.classList.add("dragover");
  });
  dz?.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz?.addEventListener("drop", (e) => {
    e.preventDefault();
    dz.classList.remove("dragover");
    const f = (e as DragEvent).dataTransfer?.files?.[0];
    if (f) void anchorFile(f);
  });
  document.getElementById("btn-clear-receipt")?.addEventListener("click", () => {
    anchored = null;
    void refreshInvoiceHash().then(() => render());
  });
  document.querySelectorAll<HTMLButtonElement>("[data-attack]").forEach((b) => {
    b.addEventListener("click", () => void runAttack(b.dataset.attack as AttackId));
  });
  document.getElementById("btn-run-all-attacks")?.addEventListener("click", () => void runAllAttacks());
  document.getElementById("btn-verify-chain")?.addEventListener("click", () => void verifyChain());
  document.getElementById("btn-export-csv")?.addEventListener("click", () => void exportCsv());
  document.getElementById("btn-export-json")?.addEventListener("click", () => void exportJson());
}

let state: SandboxState = createInitialState();
let form: ComposerForm = {
  policyId: "ops_b2b",
  payee: DEMO_PAYEES[0].address,
  amountXlm: "40",
  invoiceRef: "INV-2026-OPS-001:Design-Sprint-14",
  note: "Sprint 14 design retainer",
  authMode: "passkey",
};
let invoiceHashPreview = "";
let banner: BannerState | null = null;
let rpcStatus: LiveRpcStatus = {
  live: false,
  note: "Checking live Stellar Testnet RPC…",
};
let copiedKey: string | null = null;
let passkeyNotice = "";
let simStateRef: SandboxState | null = null;
let canonicalLive: SummaryView | null = null;
const CANONICAL_ADMIN = "GD66JWRUCUNRQTDZB3E7PFN5FQM4ETVRJIJJXUFQ3G6WJNKRJDOPNAXV";

// ---- Mode: Live Stellar Testnet (real RPC transactions) vs Local Simulation (offline TS mirror) ----
let mode: AppMode = "live";
let liveSession: LiveSession | null = null;
let liveLaunching = false;
let liveBusy = false;
let liveSteps: { text: string; hash?: string }[] = [];
let liveError = "";
let liveLedger = 0;
const liveTxBySeq: Record<number, string> = {};
const livePendingTx: Record<number, { request?: string; settle?: string; auth?: string }> = {};

function isLive(): boolean {
  return mode === "live";
}

function livePayeeFor(demoAddr: string): string {
  if (!liveSession) return demoAddr;
  if (demoAddr === DEMO_PAYEES[0].address) return liveSession.contractor.publicKey();
  if (demoAddr === DEMO_PAYEES[1].address) return liveSession.anchor.publicKey();
  return liveSession.stranger.publicKey();
}

function livePayeeName(addr: string): string {
  if (!liveSession) return shortAddr(addr);
  if (addr === liveSession.contractor.publicKey()) return DEMO_PAYEES[0].name;
  if (addr === liveSession.anchor.publicKey()) return DEMO_PAYEES[1].name;
  if (addr === liveSession.stranger.publicKey()) return DEMO_PAYEES[2].name;
  return shortAddr(addr);
}

/** Project the live on-chain session state into the shared view model used by the renderer. */
function syncLiveView(): void {
  const ls = liveSession;
  if (!ls || !ls.state) return;
  const st = ls.state;
  const base = createInitialState();
  const policies: SandboxState["policies"] = {};
  for (const [pid, p] of Object.entries(st.policies)) {
    const proto = base.policies[pid];
    policies[pid] = {
      ...(proto ?? base.policies[Object.keys(base.policies)[0]]),
      policyId: pid,
      label: p.label,
      instantCap: p.instantCap,
      vetoCap: p.vetoCap,
      periodCap: p.periodCap,
      periodSpent: p.periodSpent,
      vetoWindowLedgers: p.vetoWindowLedgers,
      passkeyNonce: p.passkeyNonce,
      approvedPayees: p.approvedPayees,
      frozen: p.frozen,
    };
  }
  state = {
    ...base,
    currentLedger: Math.max(st.ledger, liveLedger),
    heldBalance: st.held,
    reservedBalance: st.reserved,
    totalDisbursed: st.disbursed,
    journalSeq: st.journalSeq,
    journalHead: st.journalHead,
    policies,
    pending: st.pending.map((p) => ({
      disbursementId: p.disbursementId,
      policyId: p.policyId,
      payee: p.payee,
      payeeName: livePayeeName(p.payee),
      amount: p.amount,
      invoiceRef: "",
      invoiceHash: p.invoiceHash,
      note: p.note,
      authLabel: livePendingTx[p.disbursementId]?.auth ?? "Browser P-256 Key (secp256r1)",
      signaturePreview: "",
      createdLedger: p.createdLedger,
      createdPeriodStart: p.createdLedger,
      unlockLedger: p.unlockLedger,
      status: p.status,
    })),
    journal: ls.journal.map((j) => ({
      seq: j.seq,
      action: j.action,
      disbursementId: j.disbursementId,
      policyId: j.policyId,
      payee: j.payee,
      payeeName: livePayeeName(j.payee),
      amount: j.amount,
      invoiceHash: j.invoiceHash,
      note: "",
      authLabel: j.authLabel,
      ledger: j.ledger,
      prevHash: j.prevHead,
      headHash: j.headHash,
    })),
  };
}

function txLinksHtml(txs?: { label: string; hash: string }[]): string {
  if (!txs || txs.length === 0) return "";
  return `<div class="tx-links-row">${txs
    .map(
      (t) =>
        `<a class="tx-link" data-live-tx="${t.hash}" href="${EXPLORER_TX_BASE}${t.hash}" target="_blank" rel="noopener noreferrer">${escapeHtml(t.label)}: ${shortHash(t.hash)} ↗</a>`
    )
    .join("")}</div>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function refreshInvoiceHash(): Promise<void> {
  invoiceHashPreview = anchored ? anchored.sha256 : await sha256Hex(form.invoiceRef.trim() || "INV-UNTITLED");
  const el = document.getElementById("invoice-hash-preview");
  if (el) el.textContent = invoiceHashPreview;
}

function updateTierPreviewDom(): void {
  const el = document.getElementById("tier-preview-box");
  if (!el) return;
  const amt = xlmToStroops(Number(form.amountXlm));
  const preview = previewTier(state, form.policyId, isLive() && liveSession ? livePayeeFor(form.payee) : form.payee, amt);
  el.className = `tier-preview t${preview.tier}`;
  el.innerHTML = `<span>${escapeHtml(preview.reason)}</span><span class="mono">Tier ${preview.tier}</span>`;
}

function actionPill(action: string): string {
  if (action === "InstantPaid" || action === "PayoutClaimed" || action.includes("Instant") || action.includes("Claim")) {
    return `<span class="pill pill-emerald">${escapeHtml(action)}</span>`;
  }
  if (action === "PendingQueued" || action.includes("Queue")) {
    return `<span class="pill pill-amber">${escapeHtml(action)}</span>`;
  }
  if (action === "PayoutVetoed" || action.includes("Veto")) {
    return `<span class="pill pill-rose">${escapeHtml(action)}</span>`;
  }
  return `<span class="pill">${escapeHtml(action)}</span>`;
}

function renderLiveSessionPanel(): string {
  if (!liveSession) {
    return `<div class="mode-note mode-note-live" id="live-session-panel">
      <div>
        <strong>Live Stellar Testnet</strong> — one click creates ephemeral Testnet accounts (Friendbot-funded), a real browser P-256 (secp256r1) key, and deploys a fresh CrewCard instance from the verified WASM with that P-256 key configured on both policies. No wallet extension, no keys stored.
        ${liveError ? `<div class="live-error" id="live-error">${escapeHtml(liveError)}</div>` : ""}
        ${
          liveSteps.length
            ? `<ol class="live-steps" id="live-steps">${liveSteps
                .map(
                  (st) =>
                    `<li>${escapeHtml(st.text)}${st.hash ? ` · <a class="tx-link" href="${EXPLORER_TX_BASE}${st.hash}" target="_blank" rel="noopener noreferrer">${shortHash(st.hash)} ↗</a>` : ""}</li>`
                )
                .join("")}</ol>`
            : ""
        }
      </div>
      <button type="button" class="btn btn-primary" id="btn-launch-live" ${liveLaunching ? "disabled" : ""}>${liveLaunching ? "Launching Live Testnet Session…" : "Launch Live Testnet Session"}</button>
    </div>`;
  }
  const ls = liveSession;
  const ops = ls.state?.policies["ops_b2b"];
  return `<div class="mode-note mode-note-live" id="live-session-panel">
    <div class="live-session-grid">
      <div><span class="meta-label">Live Session Contract (Stellar Testnet)</span><br /><a class="tx-link mono" id="live-contract-link" href="${EXPLORER_CONTRACT_BASE}${ls.contractId}" target="_blank" rel="noopener noreferrer">${ls.contractId} ↗</a></div>
      <div><span class="meta-label">P-256 Key on Policies</span><br /><span class="mono" id="live-passkey-pk">Browser P-256 Key (secp256r1) · ${ops?.hasPasskey ? shortHash(ops.passkeyPkHex) : "not configured"}</span></div>
      <div><span class="meta-label">Session Setup Transactions</span><br />${ls.setupTxs
        .map(
          (t) =>
            `<a class="tx-link" href="${EXPLORER_TX_BASE}${t.hash}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(t.label)}">${t.step}. ${escapeHtml(t.fn)} ↗</a>`
        )
        .join(" · ")}</div>
    </div>
    ${liveBusy ? `<div class="live-busy" id="live-busy">Submitting real Stellar Testnet transaction…</div>` : ""}
  </div>`;
}

function render(): void {
  const root = document.getElementById("app");
  if (!root) return;
  if (isLive() && liveSession?.state) syncLiveView();

  const available = getAvailableBalance(state);
  const activePendingCount = state.pending.filter((p) => p.status === "Pending").length;
  const amtStroops = xlmToStroops(Number(form.amountXlm));
  const preview = previewTier(state, form.policyId, isLive() && liveSession ? livePayeeFor(form.payee) : form.payee, amtStroops);

  root.innerHTML = `
    <header class="topbar">
      <div class="container topbar-inner">
        <a class="brand" href="#">
          <span class="brand-mark">${LOGO_SVG}</span>
          <span>CrewCard</span>
        </a>
        <div class="topbar-right">
          <nav class="nav-links" aria-label="Primary">
            <a href="#rail">3-Tier Rail</a>
            <a href="#sandbox">${isLive() ? "Live Testnet Workspace" : "Simulation Sandbox"}</a>
            <a href="#journal">SHA-256 Journal</a>
            <a href="#attacks">Break CrewCard</a>
            <a href="#audit">Audit Pack</a>
            <a href="#testnet">Testnet Proof</a>
          </nav>
          <span class="pill pill-testnet"><span class="dot"></span>Stellar Testnet Only</span>
          <button type="button" class="btn btn-secondary" id="btn-reset">${isLive() ? "New Live Session" : "Reset Simulation"}</button>
        </div>
      </div>
    </header>

    <main class="container">
      <section class="hero" id="rail">
        <div class="hero-eyebrow">Protocol 30 · P-256 (Passkey-Compatible) Contractor Payouts</div>
        <h1>B2B contractor payouts that don't wait on Finance—and can't drain the treasury.</h1>
        <p class="hero-sub">
          CrewCard replaces slow 3-of-5 multisigs and risky hot wallets with <strong>3-Tier Optimistic Spend Governance</strong> on Stellar Soroban. Built for <strong>human finance &amp; ops teams</strong> paying wallet-native B2B contractors, global agencies, and field cash-out anchors—not AI-agent guardrails and not retail card swipes.
        </p>

        <div class="tier-rail">
          <article class="tier-card">
            <div class="tier-card-top">
              <span class="pill pill-emerald"><span class="dot"></span>Tier 1 · Instant</span>
              <span class="tier-range">amount ≤ instant_cap</span>
            </div>
            <h3>Zero-wait routine payouts</h3>
            <p>Ops or field lead signs with a P-256 (passkey-compatible) key and SHA-256 invoice hash, verified on-chain with secp256r1_verify. Approved contractor settles immediately without waking Finance.</p>
          </article>

          <article class="tier-card">
            <div class="tier-card-top">
              <span class="pill pill-amber"><span class="dot"></span>Tier 2 · Optimistic Veto</span>
              <span class="tier-range">instant_cap &lt; amount ≤ veto_cap</span>
            </div>
            <h3>Escrowed with 1-tap Finance Veto</h3>
            <p>Larger invoices lock in a short on-chain countdown. If Finance stays silent, the contractor auto-claims; if suspicious, 1 tap cancels before any XLM leaves.</p>
          </article>

          <article class="tier-card">
            <div class="tier-card-top">
              <span class="pill pill-rose"><span class="dot"></span>Tier 3 · Hard Block</span>
              <span class="tier-range">&gt; veto_cap or unapproved payee</span>
            </div>
            <h3>Atomic on-chain refusal</h3>
            <p>Unapproved wallets, over-cap amounts, exhausted period budgets, or frozen policies fail atomically inside Soroban with typed contract error codes.</p>
          </article>
        </div>
      </section>

      <section class="section" id="sandbox">
        <div class="section-head">
          <div>
            <h2>${isLive() ? "Interactive 3-Tier Workspace · Live Stellar Testnet" : "Interactive 3-Tier Workspace · Local Simulation (No Chain Calls)"}</h2>
            <p>${
              isLive()
                ? `Every preset below sends <strong>real Stellar Testnet transactions</strong> to a fresh CrewCard instance deployed from verified WASM <span class="mono">${shortAddr(WASM_SHA256)}</span>, signed by a real browser P-256 (secp256r1) key and verified on-chain by Soroban <span class="mono">secp256r1_verify</span>.`
                : `<strong>Local Simulation (No Chain Calls):</strong> deterministic offline TypeScript mirror of Soroban contract <span class="mono">${shortAddr(CONTRACT_ID)}</span>. Nothing here is submitted to Stellar; switch to <strong>Live Stellar Testnet</strong> for real on-chain transactions.`
            }</p>
          </div>
          <span class="pill pill-indigo mono">Journal Head #${state.journalSeq} · ${shortHash(state.journalHead)}</span>
        </div>

        <div class="mode-switch" id="mode-switch" role="tablist" aria-label="Execution mode">
          <button type="button" role="tab" class="mode-btn ${isLive() ? "active" : ""}" data-mode="live" aria-selected="${isLive()}"><span class="dot"></span>Live Stellar Testnet</button>
          <button type="button" role="tab" class="mode-btn ${!isLive() ? "active" : ""}" data-mode="simulation" aria-selected="${!isLive()}">Local Simulation (No Chain Calls)</button>
        </div>
        ${isLive() ? renderLiveSessionPanel() : `<div class="mode-note mode-note-sim" id="simulation-label"><strong>Local Simulation (No Chain Calls)</strong> — results below are computed offline in your browser and are not Stellar transactions.</div>`}

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Treasury Held${isLive() && liveSession ? " · Live Chain" : ""}</div>
            <div class="kpi-value" id="kpi-held">${formatXlm(state.heldBalance)}</div>
            <div class="kpi-sub">Total SAC balance in contract</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Escrowed (Tier 2)</div>
            <div class="kpi-value" id="kpi-reserved">${formatXlm(state.reservedBalance)}</div>
            <div class="kpi-sub">${activePendingCount} pending veto window${activePendingCount === 1 ? "" : "s"}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Available Balance</div>
            <div class="kpi-value" id="kpi-available">${formatXlm(available)}</div>
            <div class="kpi-sub">Held minus escrowed funds</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Total Disbursed</div>
            <div class="kpi-value" id="kpi-disbursed">${formatXlm(state.totalDisbursed)}</div>
            <div class="kpi-sub">Settled across Tier 1 &amp; claimed Tier 2</div>
          </div>
        </div>

        <div class="sandbox-grid">
          <div class="panel">
            <div class="panel-header">
              <h3 class="panel-title">Payout Composer</h3>
              <span class="pill">1-Click Judge Presets</span>
            </div>

            <div class="preset-bar">
              <button type="button" class="preset-btn" data-preset="t1">1. Tier 1 Instant (40 XLM)</button>
              <button type="button" class="preset-btn" data-preset="t2-claim">2. Tier 2 Queue → Claim (120 XLM)</button>
              <button type="button" class="preset-btn" data-preset="t2-veto">3. Tier 2 Queue → Veto (90 XLM)</button>
              <button type="button" class="preset-btn" data-preset="t3-payee">4. Tier 3 Unapproved (#10)</button>
              <button type="button" class="preset-btn" data-preset="t3-cap">5. Tier 3 Over Cap (#11)</button>
            </div>

            <form id="payout-form">
              <div class="field-grid">
                <div class="field">
                  <label for="inp-policy">Disbursement Policy</label>
                  <select id="inp-policy">
                    ${Object.values(state.policies)
                      .map(
                        (p) =>
                          `<option value="${p.policyId}" ${form.policyId === p.policyId ? "selected" : ""}>${p.policyId === "ops_b2b" ? "Ops · Contractors (ops_b2b)" : "Field · Relief (field_ops)"}</option>`
                      )
                      .join("")}
                  </select>
                </div>

                <div class="field">
                  <label for="inp-amount">Amount (XLM)</label>
                  <input id="inp-amount" type="number" min="0" step="1" value="${escapeHtml(form.amountXlm)}" required />
                </div>
              </div>

              <div class="field">
                <label for="inp-payee">Recipient Wallet (B2B Contractor / Field Anchor)</label>
                <select id="inp-payee">
                  ${DEMO_PAYEES.map(
                    (payee) =>
                      `<option value="${payee.address}" ${form.payee === payee.address ? "selected" : ""}>${escapeHtml(payee.name)} · ${shortAddr(isLive() && liveSession ? livePayeeFor(payee.address) : payee.address)}</option>`
                  ).join("")}
                </select>
              </div>

              <div class="field-grid">
                <div class="field">
                  <label for="inp-invoice">Invoice Reference (SHA-256)</label>
                  <input id="inp-invoice" type="text" value="${escapeHtml(form.invoiceRef)}" required />
                </div>
                <div class="field">
                  <label for="inp-note">Disbursement Memo</label>
                  <input id="inp-note" type="text" value="${escapeHtml(form.note)}" />
                </div>
              </div>

              <div class="field">
                <label>On-Chain Invoice Commitment (SHA-256)</label>
                <div class="hash-box" id="invoice-hash-preview">${escapeHtml(invoiceHashPreview || "Computing…")}</div>
              </div>

              <div class="tier-preview t${preview.tier}" id="tier-preview-box">
                <span>${escapeHtml(preview.reason)}</span>
                <span class="mono">Tier ${preview.tier}</span>
              </div>

              <div class="auth-row">
                <div class="segmented" role="group" aria-label="Authentication mode">
                  <button type="button" data-auth="passkey" class="${form.authMode === "passkey" ? "active" : ""}">${isLive() ? "Browser P-256 Key (secp256r1)" : "P-256 Key (Simulation)"}</button>
                  ${isLive() ? "" : `<button type="button" data-auth="delegate" class="${form.authMode === "delegate" ? "active" : ""}">Delegate Signer</button>`}
                </div>
                <button type="button" class="btn btn-secondary" id="btn-enroll-pk">
                  ${hasEnrolledWebAuthn() ? "Browser P-256 Key (passkey-compatible) ✓" : "Use Browser P-256 Key (passkey-compatible)"}
                </button>
              </div>
              ${passkeyNotice ? `<p class="kpi-sub" style="margin:-6px 0 12px;">${escapeHtml(passkeyNotice)}</p>` : ""}

              <button type="submit" class="btn btn-primary" id="btn-submit-payout">
                Sign &amp; Submit Payout
              </button>
            </form>

            ${
              banner
                ? `<div class="banner banner-${banner.kind}" id="sandbox-banner" role="status">
                    <strong>${escapeHtml(banner.title)}</strong><br />
                    ${escapeHtml(banner.detail)}
                    ${banner.code ? `<code class="banner-code">${escapeHtml(banner.code)}</code>` : ""}
                    ${txLinksHtml(banner.txs)}
                    <div class="banner-mode">${escapeHtml(banner.modeTag ?? (isLive() ? "Live Stellar Testnet · real on-chain transaction" : "Local Simulation (No Chain Calls)"))}</div>
                  </div>`
                : ""
            }
          </div>

          <div class="stack">
            <div class="panel">
              <div class="panel-header">
                <h3 class="panel-title">Live Veto-Window Queue</h3>
                <span class="pill mono" id="ledger-pill">Ledger #${state.currentLedger.toLocaleString()}</span>
              </div>

              <div class="ledger-bar">
                <span style="font-size:12.5px;color:var(--ink-secondary);">${isLive() ? "Real Stellar Testnet ledger from RPC getLatestLedger (~5s)" : "Local Simulation clock · auto-ticks every 5s"}</span>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${
                    isLive()
                      ? `<button type="button" class="btn btn-secondary" id="btn-refresh-live">Refresh Live Ledger</button>`
                      : `<button type="button" class="btn btn-secondary" id="btn-tick-1">+1 Ledger</button>
                  <button type="button" class="btn btn-secondary" id="btn-tick-6">Fast-Forward +6 Ledgers</button>`
                  }
                </div>
              </div>

              <div class="queue-list" id="queue-list">
                ${
                  state.pending.length === 0
                    ? `<div class="empty-state">No Tier-2 payouts queued yet. Run <strong>Preset 2</strong> or <strong>Preset 3</strong> to test the live veto countdown.</div>`
                    : state.pending
                        .map((item) => {
                          const total = Math.max(1, item.unlockLedger - item.createdLedger);
                          const elapsed = Math.max(0, Math.min(total, state.currentLedger - item.createdLedger));
                          const remaining = Math.max(0, item.unlockLedger - state.currentLedger);
                          const pct = Math.round((elapsed / total) * 100);
                          const isPending = item.status === "Pending";
                          const canVeto = isPending && remaining > 0;
                          const canClaim = isPending && remaining === 0;
                          const pillClass =
                            item.status === "Claimed"
                              ? "pill-emerald"
                              : item.status === "Vetoed"
                                ? "pill-rose"
                                : remaining === 0
                                  ? "pill-emerald"
                                  : "pill-amber";
                          const statusLabel =
                            item.status === "Pending"
                              ? remaining === 0
                                ? "Unlocked · Ready to Claim"
                                : `Veto Window · ${remaining} ledger${remaining === 1 ? "" : "s"} left`
                              : item.status;

                          return `<div class="queue-item" data-disbursement="${item.disbursementId}">
                            <div class="queue-top">
                              <strong>#${item.disbursementId} · ${formatXlm(item.amount)}</strong>
                              <span class="pill ${pillClass}">${escapeHtml(statusLabel)}</span>
                            </div>
                            <div class="queue-meta">
                              ${escapeHtml(item.payeeName)} · Policy <span class="mono">${item.policyId}</span><br />
                              Invoice <span class="mono">${shortHash(item.invoiceHash)}</span> · Unlock <span class="mono">#${item.unlockLedger.toLocaleString()}</span>
                            </div>
                            <div class="progress-track">
                              <div class="progress-fill ${item.status === "Claimed" || canClaim ? "emerald" : item.status === "Vetoed" ? "rose" : "amber"}" style="width:${item.status === "Pending" ? pct : 100}%"></div>
                            </div>
                            <div class="queue-actions">
                              <span class="mono" style="font-size:11.5px;color:var(--ink-muted);">${escapeHtml(item.authLabel)}</span>
                              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                <button type="button" class="btn btn-veto" data-veto="${item.disbursementId}" ${canVeto ? "" : "disabled"}>1-Tap Finance Veto</button>
                                <button type="button" class="btn btn-claim" data-claim="${item.disbursementId}" ${canClaim ? "" : "disabled"}>Claim Payout</button>
                              </div>
                            </div>
                          </div>`;
                        })
                        .join("")
                }
              </div>
            </div>

            <div class="panel">
              <div class="panel-header">
                <h3 class="panel-title">Policies &amp; Finance Controls</h3>
                <span class="pill">1-Tap Freeze</span>
              </div>
              <div class="queue-list">
                ${Object.values(state.policies)
                  .map((p) => {
                    const pct = Number((p.periodSpent * 100n) / (p.periodCap > 0n ? p.periodCap : 1n));
                    return `<div class="policy-item" data-policy="${p.policyId}">
                      <div class="policy-top">
                        <div>
                          <strong>${escapeHtml(p.label)}</strong>
                          <div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(p.managerName)} · <span class="mono">${p.policyId}</span></div>
                        </div>
                        <div style="display:flex;align-items:center;gap:8px;">
                          <span class="pill ${p.frozen ? "pill-rose" : "pill-emerald"}">${p.frozen ? "Frozen" : "Active"}</span>
                          <button type="button" class="btn btn-secondary" data-freeze="${p.policyId}">${p.frozen ? "Unfreeze" : "Freeze"}</button>
                        </div>
                      </div>
                      <div class="policy-caps">
                        <span>Instant ≤ ${formatXlm(p.instantCap)}</span>
                        <span>Veto ≤ ${formatXlm(p.vetoCap)}</span>
                        <span>Period ${formatXlm(p.periodSpent)} / ${formatXlm(p.periodCap)}</span>
                        <span>Window ${p.vetoWindowLedgers} ledgers</span>
                      </div>
                      <div class="progress-track">
                        <div class="progress-fill" style="width:${Math.min(100, pct)}%"></div>
                      </div>
                    </div>`;
                  })
                  .join("")}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="section" id="journal">
        <div class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">SHA-256 Disbursement Journal${isLive() ? " · Live Stellar Testnet" : " · Local Simulation (No Chain Calls)"}</h3>
              <p style="margin:3px 0 0;font-size:13px;color:var(--ink-secondary);">Every instant settlement, Tier-2 escrow, Finance veto, and optimistic claim extends the cryptographic hash chain.</p>
            </div>
            <span class="pill mono">Head: ${shortHash(state.journalHead)}</span>
          </div>
          ${
            state.journal.length === 0
              ? `<div class="empty-state">No journal events yet. Submit any Tier-1 or Tier-2 payout above to watch the SHA-256 chain extend.</div>`
              : `<div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Seq</th>
                        <th>Action</th>
                        <th>Amount</th>
                        <th>Payee &amp; Policy</th>
                        <th>Invoice SHA-256</th>
                        <th>Chain (Prev → Head)</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${state.journal
                        .map(
                          (e) => `<tr>
                            <td data-label="Seq" class="mono">#${e.seq}</td>
                            <td data-label="Action">${actionPill(e.action)}</td>
                            <td data-label="Amount" class="mono"><strong>${formatXlm(e.amount)}</strong></td>
                            <td data-label="Payee">${escapeHtml(e.payeeName)}<br /><span class="mono" style="font-size:11.5px;color:var(--ink-muted);">${e.policyId} · L${e.ledger.toLocaleString()}</span></td>
                            <td data-label="Invoice" class="mono" style="font-size:12px;">${shortHash(e.invoiceHash)}</td>
                            <td data-label="Chain" class="mono" style="font-size:11.5px;color:var(--ink-secondary);">${shortHash(e.prevHash)} → <strong>${shortHash(e.headHash)}</strong>${
                              isLive() && liveTxBySeq[e.seq]
                                ? `<br /><a class="tx-link" data-live-tx="${liveTxBySeq[e.seq]}" href="${EXPLORER_TX_BASE}${liveTxBySeq[e.seq]}" target="_blank" rel="noopener noreferrer">Live tx ${shortHash(liveTxBySeq[e.seq])} ↗</a>`
                                : isLive()
                                  ? ""
                                  : `<br /><span style="font-size:11px;color:var(--ink-muted);">Local Simulation (No Chain Calls)</span>`
                            }</td>
                          </tr>`
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>`
          }
        </div>
      </section>

      ${renderReceiptPanel(panelsView())}

      ${renderAttackPanel(panelsView())}

      ${renderAuditPanel(panelsView())}

      ${renderCompareStrip()}

      <section class="section" id="testnet">
        <div class="section-head">
          <div>
            <h2>Live Stellar Testnet Proof</h2>
            <p>Deployed Protocol 30 Soroban contract with 11 real on-chain transactions and 2 verified Tier-3 hard-block simulations.</p>
          </div>
          <span class="pill ${rpcStatus.live ? "pill-emerald" : "pill-amber"}" id="rpc-status-pill">
            <span class="dot"></span>${escapeHtml(rpcStatus.note)}
          </span>
        </div>

        <div class="panel">
          <div class="mode-note mode-note-live" id="live-rpc-reads">
            <div class="live-session-grid">
              <div>
                <span class="meta-label">Canonical Contract · Live RPC Read (get_treasury_summary)</span><br />
                ${
                  canonicalLive
                    ? `<span class="mono" id="canonical-live-summary">Held ${formatXlm(canonicalLive.held)} · Reserved ${formatXlm(canonicalLive.reserved)} · Disbursed ${formatXlm(canonicalLive.disbursed)} · Journal #${canonicalLive.journalSeq} · Head ${shortHash(canonicalLive.journalHead)}</span>`
                    : `<span class="mono">Live RPC read pending or unavailable — recorded snapshot below (${VERIFIED_TESTNET_SNAPSHOT.recordedAt})</span>`
                }
              </div>
              <div>
                <span class="meta-label">Active Browser Session Contract · Live RPC Read</span><br />
                ${
                  liveSession?.state
                    ? `<a class="tx-link mono" href="${EXPLORER_CONTRACT_BASE}${liveSession.contractId}" target="_blank" rel="noopener noreferrer">${shortAddr(liveSession.contractId)} ↗</a> · <span class="mono" id="session-live-summary">Held ${formatXlm(liveSession.state.held)} · Reserved ${formatXlm(liveSession.state.reserved)} · Disbursed ${formatXlm(liveSession.state.disbursed)} · Journal #${liveSession.state.journalSeq}</span>`
                    : `<span class="mono">No browser session yet — click “Launch Live Testnet Session” in the workspace above.</span>`
                }
              </div>
            </div>
          </div>
          <div class="meta-grid">
            <div class="meta-card">
              <div class="meta-label">Deployed Contract ID (Testnet)</div>
              <div class="meta-val-row">
                <span class="meta-val">${CONTRACT_ID}</span>
                <button type="button" class="copy-btn" data-copy="contract" data-copy-val="${CONTRACT_ID}">
                  ${copiedKey === "contract" ? CHECK_SVG + "Copied" : COPY_SVG + "Copy"}
                </button>
              </div>
              <div style="margin-top:8px;">
                <a class="tx-link" href="${STELLAR_LAB_URL}" target="_blank" rel="noopener noreferrer">Open in Stellar Lab ↗</a>
              </div>
            </div>

            <div class="meta-card">
              <div class="meta-label">Reproducible WASM SHA-256 (30,027 B)</div>
              <div class="meta-val-row">
                <span class="meta-val">${WASM_SHA256}</span>
                <button type="button" class="copy-btn" data-copy="wasm" data-copy-val="${WASM_SHA256}">
                  ${copiedKey === "wasm" ? CHECK_SVG + "Copied" : COPY_SVG + "Copy"}
                </button>
              </div>
              <div style="margin-top:8px;font-size:12px;color:var(--ink-muted);">
                Native XLM SAC: <span class="mono">${shortAddr(XLM_SAC_ID)}</span>
              </div>
            </div>
          </div>

          <div class="kpi-grid" style="margin-bottom:16px;">
            <div class="kpi-card">
              <div class="kpi-label">On-Chain Held</div>
              <div class="kpi-value">${VERIFIED_TESTNET_SNAPSHOT.heldXlm}</div>
              <div class="kpi-sub">500 − 40 − 120 XLM</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">On-Chain Disbursed</div>
              <div class="kpi-value">${VERIFIED_TESTNET_SNAPSHOT.disbursedXlm}</div>
              <div class="kpi-sub">Tier 1 (40) + Tier 2 Claim (120)</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Finance Veto Saved</div>
              <div class="kpi-value">90 XLM</div>
              <div class="kpi-sub">0 XLM left treasury</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">On-Chain Journal</div>
              <div class="kpi-value">#${VERIFIED_TESTNET_SNAPSHOT.journalSeq}</div>
              <div class="kpi-sub mono">${shortHash(VERIFIED_TESTNET_SNAPSHOT.journalHead)}</div>
            </div>
          </div>

          <div class="sim-grid">
            ${VERIFIED_TESTNET_SNAPSHOT.tier3Simulations
              .map(
                (sim) => `<div class="sim-card">
                  <strong>Tier 3 Verified Refusal · ${escapeHtml(sim.label)}</strong>
                  <code>${escapeHtml(sim.error)}</code>
                </div>`
              )
              .join("")}
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Tier</th>
                  <th>Contract Call</th>
                  <th>Verified Outcome</th>
                  <th>Stellar Expert (Testnet)</th>
                </tr>
              </thead>
              <tbody>
                ${VERIFIED_TESTNET_TXS.map(
                  (tx) => `<tr>
                    <td data-label="#" class="mono">${tx.step}</td>
                    <td data-label="Tier">${actionPill(tx.tierBadge)}</td>
                    <td data-label="Call" class="mono"><strong>${escapeHtml(tx.action)}</strong></td>
                    <td data-label="Outcome">${escapeHtml(tx.details)}</td>
                    <td data-label="Explorer">
                      <a class="tx-link" href="${EXPLORER_TX_BASE}${tx.hash}" target="_blank" rel="noopener noreferrer">
                        ${shortHash(tx.hash)} ↗
                      </a>
                    </td>
                  </tr>`
                ).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <footer class="footer">
        <span><strong>CrewCard</strong> — 3-Tier Optimistic Spend Governance on Stellar Protocol 30 (Testnet-only unaudited prototype).</span>
        <span>Apache-2.0 · Zero mainnet claims · Built for Stellar Hacks: Full Orbit.</span>
      </footer>
    </main>
  `;

  bindEvents();
  bindUpgradeEvents();
}

async function submitPayout(): Promise<void> {
  const amountStroops = xlmToStroops(Number(form.amountXlm));
  let authLabel = "Delegate Signer (Ed25519)";
  let sigPreview = "delegate-auth";

  if (form.authMode === "passkey") {
    const sig = await signPayoutPayload(
      `${CONTRACT_ID}|${form.policyId}|${form.payee}|${amountStroops.toString()}|${form.invoiceRef}`
    );
    authLabel = sig.label;
    sigPreview = sig.signatureHex.slice(0, 16);
  }

  try {
    const outcome = await executeRequestPayout(state, {
      policyId: form.policyId,
      payee: form.payee,
      amount: amountStroops,
      invoiceRef: form.invoiceRef,
      note: form.note,
      authLabel,
      signaturePreview: sigPreview,
      invoiceHashOverride: anchored?.sha256,
    });

    if (outcome.tier === 1) {
      banner = {
        kind: "ok",
        title: `Tier 1 Instant Settled · ${formatXlm(amountStroops)}`,
        detail: `Transferred immediately to ${shortAddr(form.payee)} via ${authLabel}. Journal #${outcome.journalEntry.seq} updated.`,
        code: `invoice_hash=${shortHash(outcome.journalEntry.invoiceHash)} · sig=${sigPreview}…`,
      };
    } else {
      banner = {
        kind: "warn",
        title: `Tier 2 Escrowed · Disbursement #${outcome.disbursementId} (${formatXlm(amountStroops)})`,
        detail: `Locked in 6-ledger optimistic veto window until ledger #${outcome.unlockLedger.toLocaleString()}. Finance can 1-tap Veto now, or click Fast-Forward +6 Ledgers to Claim.`,
        code: `invoice_hash=${shortHash(outcome.journalEntry.invoiceHash)} · sig=${sigPreview}…`,
      };
    }
  } catch (err) {
    if (err instanceof ContractError) {
      banner = {
        kind: "err",
        title: `Tier 3 Hard Block · Rejected On-Chain`,
        detail: err.message,
        code: err.hostErrorLabel,
      };
    } else {
      banner = {
        kind: "err",
        title: "Payout failed",
        detail: String(err),
      };
    }
  }
  render();
}

function bindEvents(): void {
  document.getElementById("btn-reset")?.addEventListener("click", () => {
    if (isLive()) {
      void liveLaunch();
      return;
    }
    state = createInitialState();
    resetUpgradeState();
    banner = {
      kind: "ok",
      title: "Sandbox reset",
      detail: "Treasury restored to 500 XLM with fresh ops_b2b and field_ops policies.",
    };
    render();
  });

  document.getElementById("inp-policy")?.addEventListener("change", (e) => {
    form.policyId = (e.target as HTMLSelectElement).value;
    updateTierPreviewDom();
  });

  document.getElementById("inp-payee")?.addEventListener("change", (e) => {
    form.payee = (e.target as HTMLSelectElement).value;
    updateTierPreviewDom();
  });

  document.getElementById("inp-amount")?.addEventListener("input", (e) => {
    form.amountXlm = (e.target as HTMLInputElement).value;
    updateTierPreviewDom();
  });

  document.getElementById("inp-invoice")?.addEventListener("input", (e) => {
    form.invoiceRef = (e.target as HTMLInputElement).value;
    if (anchored) {
      anchored = null;
      anchorNote = "Anchored receipt cleared because the invoice reference was edited.";
      render();
      return;
    }
    void refreshInvoiceHash();
  });

  document.getElementById("inp-note")?.addEventListener("input", (e) => {
    form.note = (e.target as HTMLInputElement).value;
  });

  document.querySelectorAll<HTMLButtonElement>("[data-auth]").forEach((btn) => {
    btn.addEventListener("click", () => {
      form.authMode = btn.dataset.auth === "delegate" ? "delegate" : "passkey";
      render();
    });
  });

  document.getElementById("btn-enroll-pk")?.addEventListener("click", async () => {
    const res = await enrollBrowserPasskey();
    passkeyNotice = res.message;
    render();
  });

  document.getElementById("payout-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (isLive()) void liveSubmitPayout();
    else void submitPayout();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const p = btn.dataset.preset;
      // A judge preset carries its own invoice reference, so drop any anchored receipt first.
      if (anchored) {
        anchored = null;
        anchorNote = "";
      }
      if (p === "t1") {
        form = {
          ...form,
          policyId: "ops_b2b",
          payee: DEMO_PAYEES[0].address,
          amountXlm: "40",
          invoiceRef: "INV-2026-OPS-001:Design-Sprint-14",
          note: "Sprint 14 design retainer",
        };
      } else if (p === "t2-claim") {
        form = {
          ...form,
          policyId: "ops_b2b",
          payee: DEMO_PAYEES[0].address,
          amountXlm: "120",
          invoiceRef: "INV-2026-OPS-002:Backend-Audit",
          note: "Backend audit milestone",
        };
      } else if (p === "t2-veto") {
        form = {
          ...form,
          policyId: "field_ops",
          payee: DEMO_PAYEES[1].address,
          amountXlm: "90",
          invoiceRef: "INV-2026-FLD-001:Suspicious-Duplicate",
          note: "Duplicate relief batch",
        };
      } else if (p === "t3-payee") {
        form = {
          ...form,
          policyId: "ops_b2b",
          payee: DEMO_PAYEES[2].address,
          amountXlm: "10",
          invoiceRef: "INV-2026-BLOCK-001",
          note: "Unapproved external wallet",
        };
      } else if (p === "t3-cap") {
        form = {
          ...form,
          policyId: "ops_b2b",
          payee: DEMO_PAYEES[0].address,
          amountXlm: "250",
          invoiceRef: "INV-2026-BLOCK-002",
          note: "Over 200 XLM hard veto cap",
        };
      }
      await refreshInvoiceHash();
      if (isLive()) await liveSubmitPayout();
      else await submitPayout();
    });
  });

  document.getElementById("btn-tick-1")?.addEventListener("click", () => {
    state.currentLedger += 1;
    render();
  });

  document.getElementById("btn-tick-6")?.addEventListener("click", () => {
    state.currentLedger += 6;
    render();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-veto]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.veto);
      if (isLive()) {
        await liveVeto(id);
        return;
      }
      try {
        const item = await executeVetoPayout(state, id);
        banner = {
          kind: "ok",
          title: `Finance Vetoed Disbursement #${item.disbursementId}`,
          detail: `Released ${formatXlm(item.amount)} escrow back to available treasury. 0 XLM left the contract.`,
        };
      } catch (err) {
        banner = {
          kind: "err",
          title: "Veto rejected",
          detail: err instanceof Error ? err.message : String(err),
          code: err instanceof ContractError ? err.hostErrorLabel : undefined,
        };
      }
      render();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-claim]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.claim);
      if (isLive()) {
        await liveClaim(id);
        return;
      }
      try {
        const item = await executeClaimPayout(state, id);
        banner = {
          kind: "ok",
          title: `Optimistic Claim Settled · #${item.disbursementId} (${formatXlm(item.amount)})`,
          detail: `Veto window elapsed with no Finance objection — ${formatXlm(item.amount)} transferred to ${item.payeeName}.`,
        };
      } catch (err) {
        banner = {
          kind: "err",
          title: "Claim rejected",
          detail: err instanceof Error ? err.message : String(err),
          code: err instanceof ContractError ? err.hostErrorLabel : undefined,
        };
      }
      render();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-freeze]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pid = btn.dataset.freeze!;
      if (isLive()) {
        void liveFreeze(pid);
        return;
      }
      const cur = state.policies[pid];
      if (!cur) return;
      setPolicyFrozen(state, pid, !cur.frozen);
      banner = {
        kind: cur.frozen ? "warn" : "ok",
        title: cur.frozen ? `Policy ${pid} Frozen` : `Policy ${pid} Unfrozen`,
        detail: cur.frozen
          ? "All new payout requests on this policy are now hard-blocked (#5 PolicyFrozen)."
          : "Policy is active again.",
      };
      render();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next: AppMode = btn.dataset.mode === "simulation" ? "simulation" : "live";
      if (next === mode) return;
      if (mode === "simulation") simStateRef = state;
      mode = next;
      banner = null;
      if (mode === "simulation") state = simStateRef ?? state;
      else if (!liveSession) state = createInitialState();
      render();
    });
  });

  document.getElementById("btn-launch-live")?.addEventListener("click", () => {
    void liveLaunch();
  });

  document.getElementById("btn-refresh-live")?.addEventListener("click", () => {
    void liveRefreshLedger();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.copy ?? "";
      const val = btn.dataset.copyVal ?? "";
      try {
        await navigator.clipboard.writeText(val);
      } catch {
        // Ignore clipboard denial in headless mode
      }
      copiedKey = key;
      render();
      setTimeout(() => {
        if (copiedKey === key) {
          copiedKey = null;
          render();
        }
      }, 1800);
    });
  });
}

async function boot(): Promise<void> {
  invoiceHashPreview = anchored ? anchored.sha256 : await sha256Hex(form.invoiceRef);
  render();

  const status = await fetchLiveTestnetStatus();
  rpcStatus = status;
  if (status.live && status.latestLedger && status.latestLedger > state.currentLedger) {
    state.currentLedger = status.latestLedger;
    for (const p of Object.values(state.policies)) {
      p.periodStart = status.latestLedger;
    }
  }
  canonicalLive = await readSummaryReadOnly(CONTRACT_ID, CANONICAL_ADMIN);
  render();

  // Gentle 5-second Stellar ledger clock
  setInterval(() => {
    if (isLive()) {
      if (liveSession && !liveBusy && !liveLaunching) void liveRefreshLedger();
      return;
    }
    state.currentLedger += 1;
    const pill = document.getElementById("ledger-pill");
    if (pill) pill.textContent = `Ledger #${state.currentLedger.toLocaleString()}`;
    if (state.pending.some((p) => p.status === "Pending")) {
      render();
    }
  }, 5000);
}

void boot();

// ===================== Live Stellar Testnet actions =====================

function liveRecord(label: string, fn: string, hash: string, ledger: number): void {
  if (!liveSession) return;
  liveSession.actionTxs.push({ step: liveSession.actionTxs.length + 1, label, fn, hash, ledger });
}

function liveJournalPush(
  action: "InstantPaid" | "PendingQueued" | "PayoutVetoed" | "PayoutClaimed",
  seq: number,
  disbursementId: number,
  policyId: string,
  payee: string,
  amount: bigint,
  invoiceHash: string,
  authLabel: string,
  ledger: number,
  headHash: string,
  txHash: string
): void {
  if (!liveSession) return;
  const prev = liveSession.journal.length ? liveSession.journal[liveSession.journal.length - 1].headHash : "0".repeat(64);
  liveSession.journal.push({ seq, action, disbursementId, policyId, payee, amount, invoiceHash, authLabel, ledger, headHash, prevHead: prev, txHash });
  liveTxBySeq[seq] = txHash;
}

function bigOf(v: unknown): bigint {
  return typeof v === "bigint" ? v : BigInt(String(v ?? 0));
}
function hexOf(v: unknown): string {
  if (v instanceof Uint8Array) return bytesToHex(v);
  return typeof v === "string" ? v : "";
}

async function liveLaunch(): Promise<void> {
  if (liveLaunching) return;
  liveLaunching = true;
  liveError = "";
  liveSteps = [];
  banner = null;
  liveSession = null;
  resetUpgradeState();
  for (const k of Object.keys(liveTxBySeq)) delete liveTxBySeq[Number(k)];
  for (const k of Object.keys(livePendingTx)) delete livePendingTx[Number(k)];
  render();
  try {
    const session = await launchLiveSession((step, detail, hash) => {
      liveSteps.push({ text: detail ?? step, hash });
      render();
    });
    liveSession = session;
    liveLedger = session.state?.ledger ?? 0;
    banner = {
      kind: "ok",
      title: "Live Testnet Session Ready",
      detail: `Fresh CrewCard instance ${shortAddr(session.contractId)} deployed on Stellar Testnet with a real browser P-256 (secp256r1) key on ops_b2b and field_ops. Treasury funded with 500 XLM. Run any preset to send real transactions.`,
      txs: session.setupTxs.map((t) => ({ label: t.fn, hash: t.hash })),
    };
  } catch (err) {
    liveError = err instanceof Error ? err.message : String(err);
  } finally {
    liveLaunching = false;
    render();
  }
}

function liveNeedsSession(): boolean {
  if (liveSession) return false;
  banner = {
    kind: "warn",
    title: "Launch a Live Testnet Session first",
    detail: "Click “Launch Live Testnet Session” above. It takes about 30 seconds and needs no wallet.",
  };
  render();
  return true;
}

async function liveSubmitPayout(): Promise<void> {
  if (liveNeedsSession() || !liveSession || liveBusy) return;
  const ls = liveSession;
  const amount = xlmToStroops(Number(form.amountXlm));
  const payee = livePayeeFor(form.payee);
  liveBusy = true;
  banner = { kind: "warn", title: "Signing with Browser P-256 Key (secp256r1)…", detail: "Computing the domain-separated payload and submitting request_payout_passkey to Stellar Testnet." };
  render();
  try {
    await refreshSession(ls);
    const signed = await buildSignedPasskeyCall(ls, {
      policyId: form.policyId,
      payee,
      amount,
      invoiceRef: form.invoiceRef,
      note: form.note,
      invoiceHashOverride: anchoredOverrideBytes(),
    });
    const anchoredAtSubmit = anchored;
    const out = await invokeLive(ls.admin, ls.contractId, "request_payout_passkey", signed.args);
    const rv = (out.returnValue ?? {}) as Record<string, unknown>;
    const tier = Number(rv.tier ?? 0);
    const seq = Number(bigOf(rv.journal_seq));
    const did = Number(bigOf(rv.disbursement_id));
    const head = hexOf(rv.journal_head);
    const auth = "Browser P-256 Key (secp256r1) · verified on-chain";
    liveRecord("request_payout_passkey", "request_payout_passkey", out.hash, out.ledger);
    if (tier === 1) {
      liveJournalPush("InstantPaid", seq, 0, form.policyId, payee, amount, signed.invoiceHash, auth, out.ledger, head, out.hash);
      banner = {
        kind: "ok",
        title: `Tier 1 Instant Settled On-Chain · ${formatXlm(amount)}`,
        detail: `Real request_payout_passkey transaction confirmed in ledger #${out.ledger.toLocaleString()}. The P-256 signature (low-S: ${signed.lowS ? "yes" : "no"}) was verified on-chain by Soroban secp256r1_verify. Journal #${seq}.`,
        code: `invoice_hash=${signed.invoiceHash} · payload_hash=${shortHash(signed.payloadHash)} · sig=${signed.signature.slice(0, 16)}… · nonce=${signed.nonce}`,
        txs: [{ label: "Stellar Expert tx", hash: out.hash }],
      };
      if (anchoredAtSubmit) banner.detail += ` Receipt anchored: ${anchoredAtSubmit.label} (SHA-256 committed as invoice_hash).`;
    } else {
      liveJournalPush("PendingQueued", seq, did, form.policyId, payee, amount, signed.invoiceHash, auth, out.ledger, head, out.hash);
      livePendingTx[did] = { request: out.hash, auth };
      banner = {
        kind: "warn",
        title: `Tier 2 Escrowed On-Chain · Disbursement #${did} (${formatXlm(amount)})`,
        detail: `Real request_payout_passkey transaction confirmed in ledger #${out.ledger.toLocaleString()}. Locked until ledger #${bigOf(rv.unlock_ledger).toLocaleString()} — Finance can 1-tap Veto before then; anyone can Claim after.`,
        code: `payload_hash=${shortHash(signed.payloadHash)} · sig=${signed.signature.slice(0, 16)}… · nonce=${signed.nonce}`,
        txs: [{ label: "Queue tx", hash: out.hash }],
      };
      if (anchoredAtSubmit) banner.detail += ` Receipt anchored: ${anchoredAtSubmit.label} (SHA-256 committed as invoice_hash).`;
    }
  } catch (err) {
    if (err instanceof LiveContractError && err.simulated) {
      const why =
        err.code === 10
          ? `${livePayeeName(payee)} is not on the approved payee list for ${form.policyId}.`
          : err.code === 11
            ? `${formatXlm(amount)} exceeds the hard veto cap for ${form.policyId}.`
            : "The live Testnet contract refused this request.";
      banner = {
        kind: "err",
        title: `Tier 3 Hard Block · Rejected by Live Soroban Simulation`,
        detail: `${why} Nothing was submitted; the rejection comes from Soroban RPC simulateTransaction against the live session contract.`,
        code: err.hostErrorLabel,
        modeTag: "Live Stellar Testnet · RPC simulateTransaction (contract refusal, no state change)",
      };
    } else {
      banner = { kind: "err", title: "Live Testnet request failed", detail: err instanceof Error ? err.message.slice(0, 300) : String(err) };
    }
  } finally {
    try {
      await refreshSession(ls);
    } catch {
      /* keep last known state */
    }
    liveBusy = false;
    render();
  }
}

async function liveVeto(id: number): Promise<void> {
  if (!liveSession || liveBusy) return;
  const ls = liveSession;
  liveBusy = true;
  render();
  try {
    const out = await invokeLive(ls.admin, ls.contractId, "veto_payout", [arg.u64(id)]);
    const rv = (out.returnValue ?? {}) as Record<string, unknown>;
    liveRecord("veto_payout", "veto_payout", out.hash, out.ledger);
    await refreshSession(ls);
    const seq = ls.state?.journalSeq ?? 0;
    liveJournalPush("PayoutVetoed", seq, id, String(rv.policy_id ?? ""), String(rv.payee ?? ""), bigOf(rv.amount), hexOf(rv.invoice_hash), "Finance Admin", out.ledger, ls.state?.journalHead ?? "", out.hash);
    const reqTx = livePendingTx[id]?.request;
    banner = {
      kind: "ok",
      title: `Finance Vetoed Disbursement #${id} On-Chain`,
      detail: `Real veto_payout transaction confirmed in ledger #${out.ledger.toLocaleString()}. ${formatXlm(bigOf(rv.amount))} escrow released back to available treasury — 0 XLM left the contract.`,
      txs: [...(reqTx ? [{ label: "Queue tx", hash: reqTx }] : []), { label: "Veto tx", hash: out.hash }],
    };
  } catch (err) {
    banner = {
      kind: "err",
      title: "Veto rejected on-chain",
      detail: err instanceof Error ? err.message.slice(0, 240) : String(err),
      code: err instanceof LiveContractError ? err.hostErrorLabel : undefined,
    };
  } finally {
    liveBusy = false;
    render();
  }
}

async function liveClaim(id: number): Promise<void> {
  if (!liveSession || liveBusy) return;
  const ls = liveSession;
  liveBusy = true;
  render();
  try {
    const out = await invokeLive(ls.contractor, ls.contractId, "claim_payout", [arg.u64(id)]);
    const rv = (out.returnValue ?? {}) as Record<string, unknown>;
    liveRecord("claim_payout", "claim_payout", out.hash, out.ledger);
    await refreshSession(ls);
    const seq = ls.state?.journalSeq ?? 0;
    liveJournalPush("PayoutClaimed", seq, id, String(rv.policy_id ?? ""), String(rv.payee ?? ""), bigOf(rv.amount), hexOf(rv.invoice_hash), "Permissionless Claim", out.ledger, ls.state?.journalHead ?? "", out.hash);
    const reqTx = livePendingTx[id]?.request;
    banner = {
      kind: "ok",
      title: `Optimistic Claim Settled On-Chain · #${id} (${formatXlm(bigOf(rv.amount))})`,
      detail: `Real permissionless claim_payout transaction confirmed in ledger #${out.ledger.toLocaleString()} after the veto window elapsed with no Finance objection.`,
      txs: [...(reqTx ? [{ label: "Queue tx", hash: reqTx }] : []), { label: "Claim tx", hash: out.hash }],
    };
  } catch (err) {
    banner = {
      kind: "err",
      title: "Claim rejected on-chain",
      detail: err instanceof Error ? err.message.slice(0, 240) : String(err),
      code: err instanceof LiveContractError ? err.hostErrorLabel : undefined,
    };
  } finally {
    liveBusy = false;
    render();
  }
}

async function liveFreeze(pid: string): Promise<void> {
  if (!liveSession || liveBusy) return;
  const ls = liveSession;
  const cur = ls.state?.policies[pid];
  if (!cur) return;
  const next = !cur.frozen;
  liveBusy = true;
  render();
  try {
    const out = await invokeLive(ls.admin, ls.contractId, "set_frozen", [arg.symbol(pid), xdr.ScVal.scvBool(next)]);
    liveRecord(next ? "set_frozen" : "unfreeze", "set_frozen", out.hash, out.ledger);
    banner = {
      kind: next ? "warn" : "ok",
      title: next ? `Policy ${pid} Frozen On-Chain` : `Policy ${pid} Unfrozen On-Chain`,
      detail: next
        ? "Real set_frozen transaction confirmed. New payout requests on this policy are hard-blocked (#5 PolicyFrozen)."
        : "Real set_frozen transaction confirmed. Policy is active again.",
      txs: [{ label: "set_frozen tx", hash: out.hash }],
    };
  } catch (err) {
    banner = { kind: "err", title: "Freeze transaction failed", detail: err instanceof Error ? err.message.slice(0, 240) : String(err) };
  } finally {
    try {
      await refreshSession(ls);
    } catch {
      /* ignore */
    }
    liveBusy = false;
    render();
  }
}

async function liveRefreshLedger(): Promise<void> {
  if (!liveSession) return;
  try {
    await refreshSession(liveSession);
    liveLedger = liveSession.state?.ledger ?? liveLedger;
    render();
  } catch {
    /* keep last known */
  }
}

// Exposed for the headless live-Testnet Playwright audit (read-only evidence export).
(window as unknown as { __crewcardLive?: () => unknown }).__crewcardLive = () =>
  liveSession
    ? {
        contractId: liveSession.contractId,
        passkeyPublicKey: bytesToHex(liveSession.passkey.publicKeyUncompressed),
        setupTxs: liveSession.setupTxs,
        actionTxs: liveSession.actionTxs,
        state: liveSession.state,
        attacks: attackResults,
        verification,
        anchored,
      }
    : null;

