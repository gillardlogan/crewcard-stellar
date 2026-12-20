// Deterministic TypeScript mirror of contracts/crewcard/src/lib.rs (Protocol 30)
// Amounts are represented in XLM (integer/decimal up to 7 decimals; stored as stroops bigint internally).

export const STROOPS_PER_XLM = 10_000_000n;

export type ContractErrorCode =
  | 4 // PolicyNotFound
  | 5 // PolicyFrozen
  | 6 // PolicyRevoked
  | 7 // PolicyExpired
  | 8 // InvalidAmount
  | 10 // PayeeNotApproved
  | 11 // ExceedsVetoCap
  | 12 // ExceedsPeriodCap
  | 13 // InsufficientTreasury
  | 19 // DisbursementNotFound
  | 20 // NotPending
  | 21 // VetoWindowActive
  | 22; // VetoWindowElapsed

export class ContractError extends Error {
  readonly code: ContractErrorCode;
  readonly variant: string;

  constructor(code: ContractErrorCode, variant: string, plainEnglish: string) {
    super(plainEnglish);
    this.name = "ContractError";
    this.code = code;
    this.variant = variant;
  }

  get hostErrorLabel(): string {
    return `HostError: Error(Contract, #${this.code}) · ${this.variant}`;
  }
}

export interface PayeeInfo {
  id: string;
  name: string;
  role: string;
  address: string;
  approvedFor: string[];
}

export interface Policy {
  policyId: string;
  label: string;
  managerName: string;
  delegateSigner: string;
  instantCap: bigint;
  vetoCap: bigint;
  periodCap: bigint;
  periodLedgers: number;
  vetoWindowLedgers: number;
  periodStart: number;
  periodSpent: bigint;
  totalSpent: bigint;
  txCount: number;
  pendingCount: number;
  passkeyNonce: number;
  approvedPayees: string[];
  frozen: boolean;
  revoked: boolean;
}

export type DisbursementStatus = "Pending" | "Claimed" | "Vetoed";

export interface PendingDisbursement {
  disbursementId: number;
  policyId: string;
  payee: string;
  payeeName: string;
  amount: bigint;
  invoiceRef: string;
  invoiceHash: string;
  note: string;
  authLabel: string;
  signaturePreview: string;
  createdLedger: number;
  createdPeriodStart: number;
  unlockLedger: number;
  status: DisbursementStatus;
}

export type JournalAction = "InstantPaid" | "PendingQueued" | "PayoutVetoed" | "PayoutClaimed";

export interface JournalEntry {
  seq: number;
  action: JournalAction;
  disbursementId: number;
  policyId: string;
  payee: string;
  payeeName: string;
  amount: bigint;
  invoiceHash: string;
  note: string;
  authLabel: string;
  ledger: number;
  prevHash: string;
  headHash: string;
}

export interface SandboxState {
  currentLedger: number;
  heldBalance: bigint;
  reservedBalance: bigint;
  totalDisbursed: bigint;
  nextDisbursementId: number;
  journalSeq: number;
  journalHead: string;
  policies: Record<string, Policy>;
  pending: PendingDisbursement[];
  journal: JournalEntry[];
}

export interface PayoutOutcome {
  tier: 1 | 2;
  disbursementId: number;
  unlockLedger: number;
  journalEntry: JournalEntry;
}

export const DEMO_PAYEES: PayeeInfo[] = [
  {
    id: "contractor",
    name: "Kora Studio (B2B Contractor)",
    role: "Approved Design & Engineering Vendor",
    address: "GCKXCOVDJT7DKCCESCQ5FAFXFOAVHJVHCLILI3JLR3PCRWGKPLLQ7SEL",
    approvedFor: ["ops_b2b"],
  },
  {
    id: "anchor",
    name: "Andes Cash-Out Anchor",
    role: "Approved Regional Field Anchor",
    address: "GDREB7JYV3PK4ADWU2QGO2MAN6XPMEUCA65SKHR3IH6BDAQDDZ5H5IUN",
    approvedFor: ["field_ops"],
  },
  {
    id: "stranger",
    name: "Unverified External Wallet",
    role: "Not on any allow-list (Tier 3 test)",
    address: "GCH5G34R2XMFXCWHOZPXCWMSIXZXC2NHTM3N6MJYVBL26JAMNN4QELYT",
    approvedFor: [],
  },
];

export function xlmToStroops(xlm: number): bigint {
  if (!Number.isFinite(xlm) || xlm <= 0) return 0n;
  return BigInt(Math.round(xlm * 10_000_000));
}

export function formatXlm(stroops: bigint): string {
  const neg = stroops < 0n;
  const abs = neg ? -stroops : stroops;
  const whole = abs / STROOPS_PER_XLM;
  const frac = abs % STROOPS_PER_XLM;
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (frac === 0n) return `${neg ? "-" : ""}${wholeStr} XLM`;
  const fracStr = frac.toString().padStart(7, "0").replace(/0+$/, "").slice(0, 2);
  return `${neg ? "-" : ""}${wholeStr}.${fracStr} XLM`;
}

export function shortAddr(addr: string): string {
  if (addr.length <= 12) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-5)}`;
}

export function shortHash(hash: string): string {
  if (hash.length <= 16) return hash;
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}

export async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function createInitialState(): SandboxState {
  const startLedger = 6_310_325;
  return {
    currentLedger: startLedger,
    heldBalance: 500n * STROOPS_PER_XLM,
    reservedBalance: 0n,
    totalDisbursed: 0n,
    nextDisbursementId: 1,
    journalSeq: 0,
    journalHead: "0".repeat(64),
    policies: {
      ops_b2b: {
        policyId: "ops_b2b",
        label: "Ops · Cross-Border Contractors",
        managerName: "Ana (Ops Lead)",
        delegateSigner: "GBA55K4MFFJ2ORDEHJCDXRP733ZHH2CWWAQRJDVGFZNHHVAMHLMRSZ2D",
        instantCap: 50n * STROOPS_PER_XLM,
        vetoCap: 200n * STROOPS_PER_XLM,
        periodCap: 500n * STROOPS_PER_XLM,
        periodLedgers: 518_400,
        vetoWindowLedgers: 6,
        periodStart: startLedger,
        periodSpent: 0n,
        totalSpent: 0n,
        txCount: 0,
        pendingCount: 0,
        passkeyNonce: 0,
        approvedPayees: ["GCKXCOVDJT7DKCCESCQ5FAFXFOAVHJVHCLILI3JLR3PCRWGKPLLQ7SEL"],
        frozen: false,
        revoked: false,
      },
      field_ops: {
        policyId: "field_ops",
        label: "Field · Relief Disbursements",
        managerName: "Ben (Field Lead)",
        delegateSigner: "GAQJ4LHFGFKJQL4DXPNSUNA5JO2DHB7YY4WA3XGIUQPO3WBV54LNWLWA",
        instantCap: 25n * STROOPS_PER_XLM,
        vetoCap: 150n * STROOPS_PER_XLM,
        periodCap: 400n * STROOPS_PER_XLM,
        periodLedgers: 518_400,
        vetoWindowLedgers: 6,
        periodStart: startLedger,
        periodSpent: 0n,
        totalSpent: 0n,
        txCount: 0,
        pendingCount: 0,
        passkeyNonce: 0,
        approvedPayees: ["GDREB7JYV3PK4ADWU2QGO2MAN6XPMEUCA65SKHR3IH6BDAQDDZ5H5IUN"],
        frozen: false,
        revoked: false,
      },
    },
    pending: [],
    journal: [],
  };
}

export function getAvailableBalance(state: SandboxState): bigint {
  const avail = state.heldBalance - state.reservedBalance;
  return avail > 0n ? avail : 0n;
}

export function previewTier(
  state: SandboxState,
  policyId: string,
  payeeAddress: string,
  amountStroops: bigint
): { tier: 1 | 2 | 3; reason: string } {
  const policy = state.policies[policyId];
  if (!policy) return { tier: 3, reason: "Policy not found" };
  if (policy.revoked) return { tier: 3, reason: "Blocked · Policy revoked (#6)" };
  if (policy.frozen) return { tier: 3, reason: "Blocked · Policy frozen (#5)" };
  if (amountStroops <= 0n) return { tier: 3, reason: "Blocked · Amount must be > 0 (#8)" };
  if (!policy.approvedPayees.includes(payeeAddress)) {
    return { tier: 3, reason: "Tier 3 Hard Block · Payee not approved (#10)" };
  }
  if (amountStroops > policy.vetoCap) {
    return {
      tier: 3,
      reason: `Tier 3 Hard Block · Exceeds ${formatXlm(policy.vetoCap)} hard cap (#11)`,
    };
  }
  if (policy.periodSpent + amountStroops > policy.periodCap) {
    return {
      tier: 3,
      reason: `Tier 3 Hard Block · Exceeds ${formatXlm(policy.periodCap)} period cap (#12)`,
    };
  }
  if (getAvailableBalance(state) < amountStroops) {
    return { tier: 3, reason: "Tier 3 Hard Block · Insufficient available treasury (#13)" };
  }
  if (amountStroops <= policy.instantCap) {
    return {
      tier: 1,
      reason: `Tier 1 Instant · Settles immediately (≤ ${formatXlm(policy.instantCap)})`,
    };
  }
  return {
    tier: 2,
    reason: `Tier 2 Optimistic Veto · Escrows for ${policy.vetoWindowLedgers} ledgers (~30s)`,
  };
}

async function appendJournal(
  state: SandboxState,
  action: JournalAction,
  disbursementId: number,
  policyId: string,
  payee: string,
  payeeName: string,
  amount: bigint,
  invoiceHash: string,
  note: string,
  authLabel: string
): Promise<JournalEntry> {
  const prevHash = state.journalHead;
  const seq = state.journalSeq + 1;
  const preimage = [
    "crewcard:v2:journal",
    prevHash,
    String(seq),
    action,
    String(disbursementId),
    String(state.currentLedger),
    policyId,
    payee,
    amount.toString(),
    invoiceHash,
  ].join("|");
  const headHash = await sha256Hex(preimage);
  state.journalSeq = seq;
  state.journalHead = headHash;
  const entry: JournalEntry = {
    seq,
    action,
    disbursementId,
    policyId,
    payee,
    payeeName,
    amount,
    invoiceHash,
    note,
    authLabel,
    ledger: state.currentLedger,
    prevHash,
    headHash,
  };
  state.journal.unshift(entry);
  return entry;
}

export async function executeRequestPayout(
  state: SandboxState,
  params: {
    policyId: string;
    payee: string;
    amount: bigint;
    invoiceRef: string;
    note: string;
    authLabel: string;
    signaturePreview: string;
    /** Optional exact invoice_hash (hex), such as the SHA-256 of an uploaded receipt/PO. */
    invoiceHashOverride?: string;
  }
): Promise<PayoutOutcome> {
  const policy = state.policies[params.policyId];
  if (!policy) {
    throw new ContractError(4, "PolicyNotFound", "Policy does not exist on-chain.");
  }
  if (policy.revoked) {
    throw new ContractError(6, "PolicyRevoked", "Policy is permanently revoked.");
  }
  if (policy.frozen) {
    throw new ContractError(
      5,
      "PolicyFrozen",
      `Policy "${policy.label}" is frozen by Finance. Unfreeze it to resume payouts.`
    );
  }
  if (params.amount <= 0n) {
    throw new ContractError(8, "InvalidAmount", "Payout amount must be greater than 0 XLM.");
  }
  if (!policy.approvedPayees.includes(params.payee)) {
    throw new ContractError(
      10,
      "PayeeNotApproved",
      `Recipient ${shortAddr(params.payee)} is not on the approved payee allow-list for ${policy.policyId}.`
    );
  }
  if (params.amount > policy.vetoCap) {
    throw new ContractError(
      11,
      "ExceedsVetoCap",
      `Amount ${formatXlm(params.amount)} exceeds the hard veto cap of ${formatXlm(policy.vetoCap)}.`
    );
  }

  if (state.currentLedger >= policy.periodStart + policy.periodLedgers) {
    policy.periodSpent = 0n;
    policy.periodStart = state.currentLedger;
  }

  if (policy.periodSpent + params.amount > policy.periodCap) {
    throw new ContractError(
      12,
      "ExceedsPeriodCap",
      `Amount ${formatXlm(params.amount)} exceeds remaining period budget (${formatXlm(policy.periodCap - policy.periodSpent)} left).`
    );
  }

  if (getAvailableBalance(state) < params.amount) {
    throw new ContractError(
      13,
      "InsufficientTreasury",
      `Insufficient unreserved treasury balance (${formatXlm(getAvailableBalance(state))} available).`
    );
  }

  const invoiceHash = params.invoiceHashOverride || (await sha256Hex(params.invoiceRef.trim() || "INV-UNTITLED"));
  const payeeName =
    DEMO_PAYEES.find((p) => p.address === params.payee)?.name ?? shortAddr(params.payee);

  if (params.authLabel.includes("Passkey") || params.authLabel.includes("P-256")) {
    policy.passkeyNonce += 1;
  }

  // Tier 1: Instant Payout
  if (params.amount <= policy.instantCap) {
    state.heldBalance -= params.amount;
    state.totalDisbursed += params.amount;
    policy.periodSpent += params.amount;
    policy.totalSpent += params.amount;
    policy.txCount += 1;

    const journalEntry = await appendJournal(
      state,
      "InstantPaid",
      0,
      policy.policyId,
      params.payee,
      payeeName,
      params.amount,
      invoiceHash,
      params.note,
      params.authLabel
    );

    return {
      tier: 1,
      disbursementId: 0,
      unlockLedger: state.currentLedger,
      journalEntry,
    };
  }

  // Tier 2: Optimistic Veto-Window Escrow
  const disbursementId = state.nextDisbursementId++;
  const unlockLedger = state.currentLedger + policy.vetoWindowLedgers;
  state.reservedBalance += params.amount;
  policy.periodSpent += params.amount;
  policy.pendingCount += 1;

  const item: PendingDisbursement = {
    disbursementId,
    policyId: policy.policyId,
    payee: params.payee,
    payeeName,
    amount: params.amount,
    invoiceRef: params.invoiceRef,
    invoiceHash,
    note: params.note,
    authLabel: params.authLabel,
    signaturePreview: params.signaturePreview,
    createdLedger: state.currentLedger,
    createdPeriodStart: policy.periodStart,
    unlockLedger,
    status: "Pending",
  };
  state.pending.unshift(item);

  const journalEntry = await appendJournal(
    state,
    "PendingQueued",
    disbursementId,
    policy.policyId,
    params.payee,
    payeeName,
    params.amount,
    invoiceHash,
    params.note,
    params.authLabel
  );

  return {
    tier: 2,
    disbursementId,
    unlockLedger,
    journalEntry,
  };
}

export async function executeVetoPayout(
  state: SandboxState,
  disbursementId: number
): Promise<PendingDisbursement> {
  const item = state.pending.find((p) => p.disbursementId === disbursementId);
  if (!item) {
    throw new ContractError(19, "DisbursementNotFound", `Disbursement #${disbursementId} not found.`);
  }
  if (item.status !== "Pending") {
    throw new ContractError(20, "NotPending", `Disbursement #${disbursementId} is already ${item.status}.`);
  }
  if (state.currentLedger >= item.unlockLedger) {
    throw new ContractError(
      22,
      "VetoWindowElapsed",
      "The veto window has already elapsed; this disbursement can now be claimed."
    );
  }

  item.status = "Vetoed";
  state.reservedBalance -= item.amount;

  const policy = state.policies[item.policyId];
  if (policy) {
    policy.pendingCount = Math.max(0, policy.pendingCount - 1);
    if (policy.periodStart === item.createdPeriodStart) {
      policy.periodSpent = policy.periodSpent >= item.amount ? policy.periodSpent - item.amount : 0n;
    }
  }

  await appendJournal(
    state,
    "PayoutVetoed",
    item.disbursementId,
    item.policyId,
    item.payee,
    item.payeeName,
    item.amount,
    item.invoiceHash,
    `Finance vetoed #${item.disbursementId} — 0 XLM left treasury`,
    "Finance Admin"
  );

  return item;
}

export async function executeClaimPayout(
  state: SandboxState,
  disbursementId: number
): Promise<PendingDisbursement> {
  const item = state.pending.find((p) => p.disbursementId === disbursementId);
  if (!item) {
    throw new ContractError(19, "DisbursementNotFound", `Disbursement #${disbursementId} not found.`);
  }
  if (item.status !== "Pending") {
    throw new ContractError(20, "NotPending", `Disbursement #${disbursementId} is already ${item.status}.`);
  }
  if (state.currentLedger < item.unlockLedger) {
    const left = item.unlockLedger - state.currentLedger;
    throw new ContractError(
      21,
      "VetoWindowActive",
      `Veto window still open (${left} ledger${left === 1 ? "" : "s"} remaining until unlock).`,
    );
  }

  item.status = "Claimed";
  state.reservedBalance -= item.amount;
  state.heldBalance -= item.amount;
  state.totalDisbursed += item.amount;

  const policy = state.policies[item.policyId];
  if (policy) {
    policy.pendingCount = Math.max(0, policy.pendingCount - 1);
    policy.totalSpent += item.amount;
    policy.txCount += 1;
  }

  await appendJournal(
    state,
    "PayoutClaimed",
    item.disbursementId,
    item.policyId,
    item.payee,
    item.payeeName,
    item.amount,
    item.invoiceHash,
    `Optimistic claim settled #${item.disbursementId}`,
    "Permissionless Claim"
  );

  return item;
}

export function setPolicyFrozen(state: SandboxState, policyId: string, frozen: boolean): Policy {
  const policy = state.policies[policyId];
  if (!policy) {
    throw new ContractError(4, "PolicyNotFound", "Policy not found.");
  }
  if (policy.revoked) {
    throw new ContractError(6, "PolicyRevoked", "Revoked policy cannot be modified.");
  }
  policy.frozen = frozen;
  return policy;
}
