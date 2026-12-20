import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { p256 } from "@noble/curves/nist.js";
import {
  CONTRACT_ERROR_NAMES,
  PASSKEY_DOMAIN_TAG,
  computePasskeyPayloadHash,
  fromHex,
  generateBrowserP256Key,
  hex,
  i128BE,
  isLowS,
  parseContractError,
  scvAddressXdr,
  scvStringXdr,
  scvSymbolXdr,
  signDigestLowS,
  u64BE,
  verifyDigestLowS,
} from "../src/livechain.ts";
import { MODE_LABELS, isUnmistakableSimulationLabel } from "../src/modes.ts";
import {
  ContractError,
  DEMO_PAYEES,
  createInitialState,
  executeClaimPayout,
  executeRequestPayout,
  executeVetoPayout,
  previewTier,
  xlmToStroops,
} from "../src/engine.ts";

const CONTRACT = "CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q";
const PAYEE = DEMO_PAYEES[0].address;

test("domain tag matches contracts/crewcard/src/lib.rs PASSKEY_DOMAIN_TAG", () => {
  const lib = readFileSync(new URL("../../contracts/crewcard/src/lib.rs", import.meta.url), "utf8");
  const m = /PASSKEY_DOMAIN_TAG: &\[u8\] = b"([^"]+)"/.exec(lib);
  assert.ok(m, "domain tag constant found in lib.rs");
  assert.equal(m![1], PASSKEY_DOMAIN_TAG);
});

test("ScVal XDR encodings match Soroban to_xdr layout", () => {
  // ScVal::Address(ScAddress::Contract) = 18, 1, 32-byte id
  const c = scvAddressXdr(CONTRACT);
  assert.equal(c.length, 40);
  assert.deepEqual(Array.from(c.slice(0, 8)), [0, 0, 0, 18, 0, 0, 0, 1]);
  // ScVal::Address(ScAddress::Account) = 18, 0, 0 (PublicKeyType ed25519), 32-byte key
  const a = scvAddressXdr(PAYEE);
  assert.equal(a.length, 44);
  assert.deepEqual(Array.from(a.slice(0, 12)), [0, 0, 0, 18, 0, 0, 0, 0, 0, 0, 0, 0]);
  // ScVal::Symbol "ops_b2b" padded to 4-byte boundary
  assert.equal(hex(scvSymbolXdr("ops_b2b")), "0000000f000000076f70735f62326200");
  // ScVal::String "abc"
  assert.equal(hex(scvStringXdr("abc")), "0000000e0000000361626300");
  // i128 big-endian two's complement, u64 big-endian
  assert.equal(hex(i128BE(400000000n)), "00000000000000000000000017d78400");
  assert.equal(hex(i128BE(-1n)), "f".repeat(32));
  assert.equal(hex(u64BE(1)), "0000000000000001");
});

test("passkey payload hash is deterministic, 32 bytes, and domain-separated", async () => {
  const invoiceHash = new Uint8Array(32).fill(7);
  const base = { contractId: CONTRACT, policyId: "ops_b2b", payee: PAYEE, amount: 400000000n, invoiceHash, nonce: 0, note: "Sprint 14" };
  const h1 = await computePasskeyPayloadHash(base);
  const h2 = await computePasskeyPayloadHash({ ...base });
  assert.equal(h1.length, 32);
  assert.equal(hex(h1), hex(h2));
  const variants = [
    { ...base, nonce: 1 },
    { ...base, amount: 400000001n },
    { ...base, policyId: "field_ops" },
    { ...base, note: "Sprint 15" },
    { ...base, contractId: "CCTWEEKSKLEMQ4YH57HIE3WAYW2TXVSZ6YLWGLODNLNKLCUIMAOKWTUM" },
    { ...base, payee: DEMO_PAYEES[1].address },
    { ...base, invoiceHash: new Uint8Array(32).fill(8) },
  ];
  for (const v of variants) {
    assert.notEqual(hex(await computePasskeyPayloadHash(v)), hex(h1));
  }
});

test("browser P-256 key is a real uncompressed secp256r1 point and signs low-S", async () => {
  const key = await generateBrowserP256Key();
  assert.equal(key.publicKeyUncompressed.length, 65);
  assert.equal(key.publicKeyUncompressed[0], 0x04); // contract validate_p256_uncompressed requires 0x04
  const digest = await computePasskeyPayloadHash({
    contractId: CONTRACT,
    policyId: "ops_b2b",
    payee: PAYEE,
    amount: 400000000n,
    invoiceHash: new Uint8Array(32).fill(1),
    nonce: 0,
    note: "n",
  });
  let sawHighSCandidate = false;
  for (let i = 0; i < 24; i++) {
    const d = new Uint8Array(digest);
    d[0] = i;
    const sig = signDigestLowS(key.privateKey, d);
    assert.equal(sig.length, 64);
    assert.ok(isLowS(sig), "signature must be low-S normalized");
    assert.ok(verifyDigestLowS(key.publicKeyUncompressed, d, sig));
    // The malleable high-S twin (n - s) must be rejected by low-S verification
    const s = BigInt("0x" + hex(sig.slice(32)));
    const high = p256.Point.Fn.ORDER - s;
    const twin = fromHex(hex(sig.slice(0, 32)) + high.toString(16).padStart(64, "0"));
    assert.equal(isLowS(twin), false);
    sawHighSCandidate = true;
    assert.equal(verifyDigestLowS(key.publicKeyUncompressed, d, twin), false);
    // Tampering with the digest invalidates the signature
    const bad = new Uint8Array(d);
    bad[31] ^= 1;
    assert.equal(verifyDigestLowS(key.publicKeyUncompressed, bad, sig), false);
  }
  assert.ok(sawHighSCandidate);
});

test("contract error parsing maps live Soroban HostError codes to variant names", () => {
  assert.equal(parseContractError("HostError: Error(Contract, #10)\n\nEvent log"), 10);
  assert.equal(parseContractError("HostError: Error(Contract, #11)"), 11);
  assert.equal(parseContractError("something else"), null);
  assert.equal(CONTRACT_ERROR_NAMES[10], "PayeeNotApproved");
  assert.equal(CONTRACT_ERROR_NAMES[11], "ExceedsVetoCap");
  assert.equal(CONTRACT_ERROR_NAMES[5], "PolicyFrozen");
  assert.equal(CONTRACT_ERROR_NAMES[21], "VetoWindowActive");
});

test("mode labels distinguish Live Stellar Testnet from Local Simulation (No Chain Calls)", () => {
  assert.equal(MODE_LABELS.live, "Live Stellar Testnet");
  assert.ok(isUnmistakableSimulationLabel(MODE_LABELS.simulation));
  assert.equal(isUnmistakableSimulationLabel(MODE_LABELS.live), false);
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  assert.ok(main.includes('from "./modes"'), "main.ts uses the shared mode labels");
  assert.ok(main.includes("Local Simulation (No Chain Calls)"));
});

test("3-tier routing preview: Tier 1 <= instant cap, Tier 2 within veto cap, Tier 3 above cap or unapproved", () => {
  const s = createInitialState();
  assert.equal(previewTier(s, "ops_b2b", DEMO_PAYEES[0].address, xlmToStroops(40)).tier, 1);
  assert.equal(previewTier(s, "ops_b2b", DEMO_PAYEES[0].address, xlmToStroops(120)).tier, 2);
  assert.equal(previewTier(s, "ops_b2b", DEMO_PAYEES[0].address, xlmToStroops(250)).tier, 3);
  assert.equal(previewTier(s, "ops_b2b", DEMO_PAYEES[2].address, xlmToStroops(10)).tier, 3);
});

test("journal hash chain links every transition and veto leaves treasury whole", async () => {
  const s = createInitialState();
  const req = (policyId: string, payee: string, xlm: number, ref: string) =>
    executeRequestPayout(s, { policyId, payee, amount: xlmToStroops(xlm), invoiceRef: ref, note: ref, authLabel: "t", signaturePreview: "" });
  await req("ops_b2b", DEMO_PAYEES[0].address, 40, "A");
  const q1 = await req("field_ops", DEMO_PAYEES[1].address, 90, "B");
  await executeVetoPayout(s, q1.disbursementId);
  const q2 = await req("ops_b2b", DEMO_PAYEES[0].address, 120, "C");
  s.currentLedger = q2.unlockLedger;
  await executeClaimPayout(s, q2.disbursementId);
  const chrono = [...s.journal].sort((a, b) => a.seq - b.seq);
  assert.deepEqual(chrono.map((e) => e.action), ["InstantPaid", "PendingQueued", "PayoutVetoed", "PendingQueued", "PayoutClaimed"]);
  assert.equal(chrono[0].prevHash, "0".repeat(64));
  for (let i = 1; i < chrono.length; i++) assert.equal(chrono[i].prevHash, chrono[i - 1].headHash);
  assert.equal(s.journalHead, s.journal[0].headHash); // newest first
  assert.equal(s.heldBalance, xlmToStroops(340));
  assert.equal(s.totalDisbursed, xlmToStroops(160));
  assert.equal(s.reservedBalance, 0n);
  await assert.rejects(() => executeVetoPayout(s, q2.disbursementId), (e: unknown) => e instanceof ContractError && e.code === 20);
});
