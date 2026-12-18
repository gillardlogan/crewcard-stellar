import test from "node:test";
import assert from "node:assert/strict";
import {
  ContractError,
  DEMO_PAYEES,
  createInitialState,
  executeClaimPayout,
  executeRequestPayout,
  executeVetoPayout,
  getAvailableBalance,
  setPolicyFrozen,
  xlmToStroops,
} from "../src/engine.ts";

const contractor = DEMO_PAYEES[0].address;
const anchor = DEMO_PAYEES[1].address;
const stranger = DEMO_PAYEES[2].address;

test("Tier 1 instant payout settles immediately and appends journal", async () => {
  const s = createInitialState();
  const out = await executeRequestPayout(s, {
    policyId: "ops_b2b",
    payee: contractor,
    amount: xlmToStroops(40),
    invoiceRef: "INV-2026-001",
    note: "Sprint 14",
    authLabel: "Passkey P-256",
    signaturePreview: "abcd1234",
  });
  assert.equal(out.tier, 1);
  assert.equal(s.heldBalance, xlmToStroops(460));
  assert.equal(s.reservedBalance, 0n);
  assert.equal(s.totalDisbursed, xlmToStroops(40));
  assert.equal(s.journalSeq, 1);
  assert.equal(s.journal[0].prevHash, "0".repeat(64));
  assert.equal(s.journal[0].headHash.length, 64);
});

test("Tier 2 optimistic queue blocks early claim and settles after window", async () => {
  const s = createInitialState();
  const out = await executeRequestPayout(s, {
    policyId: "ops_b2b",
    payee: contractor,
    amount: xlmToStroops(120),
    invoiceRef: "INV-2026-002",
    note: "Audit",
    authLabel: "Passkey P-256",
    signaturePreview: "beef",
  });
  assert.equal(out.tier, 2);
  assert.equal(out.disbursementId, 1);
  assert.equal(s.reservedBalance, xlmToStroops(120));
  assert.equal(getAvailableBalance(s), xlmToStroops(380));

  await assert.rejects(
    () => executeClaimPayout(s, 1),
    (err: unknown) => err instanceof ContractError && err.code === 21
  );

  s.currentLedger = out.unlockLedger;
  const claimed = await executeClaimPayout(s, 1);
  assert.equal(claimed.status, "Claimed");
  assert.equal(s.reservedBalance, 0n);
  assert.equal(s.heldBalance, xlmToStroops(380));
  assert.equal(s.totalDisbursed, xlmToStroops(120));
});

test("Tier 2 1-tap Finance veto releases reservation and refunds period spend", async () => {
  const s = createInitialState();
  const out = await executeRequestPayout(s, {
    policyId: "field_ops",
    payee: anchor,
    amount: xlmToStroops(90),
    invoiceRef: "INV-DUP",
    note: "Duplicate batch",
    authLabel: "Delegate Signer",
    signaturePreview: "cafe",
  });
  assert.equal(out.tier, 2);
  assert.equal(s.policies.field_ops.periodSpent, xlmToStroops(90));

  const vetoed = await executeVetoPayout(s, out.disbursementId);
  assert.equal(vetoed.status, "Vetoed");
  assert.equal(s.heldBalance, xlmToStroops(500));
  assert.equal(s.reservedBalance, 0n);
  assert.equal(s.policies.field_ops.periodSpent, 0n);

  s.currentLedger = out.unlockLedger + 5;
  await assert.rejects(
    () => executeClaimPayout(s, out.disbursementId),
    (err: unknown) => err instanceof ContractError && err.code === 20
  );
});

test("Tier 3 hard blocks enforce PayeeNotApproved #10, ExceedsVetoCap #11, and PolicyFrozen #5", async () => {
  const s = createInitialState();
  await assert.rejects(
    () =>
      executeRequestPayout(s, {
        policyId: "ops_b2b",
        payee: stranger,
        amount: xlmToStroops(10),
        invoiceRef: "INV-BAD",
        note: "Unapproved",
        authLabel: "Passkey P-256",
        signaturePreview: "00",
      }),
    (err: unknown) => err instanceof ContractError && err.code === 10
  );

  await assert.rejects(
    () =>
      executeRequestPayout(s, {
        policyId: "ops_b2b",
        payee: contractor,
        amount: xlmToStroops(250),
        invoiceRef: "INV-OVER",
        note: "Too big",
        authLabel: "Passkey P-256",
        signaturePreview: "00",
      }),
    (err: unknown) => err instanceof ContractError && err.code === 11
  );

  setPolicyFrozen(s, "ops_b2b", true);
  await assert.rejects(
    () =>
      executeRequestPayout(s, {
        policyId: "ops_b2b",
        payee: contractor,
        amount: xlmToStroops(20),
        invoiceRef: "INV-FRZ",
        note: "Frozen",
        authLabel: "Passkey P-256",
        signaturePreview: "00",
      }),
    (err: unknown) => err instanceof ContractError && err.code === 5
  );
});
