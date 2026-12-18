use super::*;
use p256::ecdsa::{signature::hazmat::PrehashSigner, Signature, SigningKey};
use sha2::{Digest, Sha256};
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{Client as TokenClient, StellarAssetClient},
    vec, Address, Bytes, BytesN, Env, String, Symbol,
};

struct Setup {
    env: Env,
    contract_id: Address,
    admin: Address,
    token_id: Address,
    ops_lead: Address,
    field_lead: Address,
    contractor: Address,
    anchor: Address,
    stranger: Address,
}

fn setup() -> Setup {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|li| {
        li.sequence_number = 100;
        li.timestamp = 1_766_000_000;
    });

    let admin = Address::generate(&env);
    let token_admin = Address::generate(&env);
    let token_id = env
        .register_stellar_asset_contract_v2(token_admin)
        .address();
    let contract_id = env.register(CrewCardContract, ());

    let client = CrewCardContractClient::new(&env, &contract_id);
    client.init(&admin, &token_id);

    let sac = StellarAssetClient::new(&env, &token_id);
    sac.mint(&admin, &100_000_0000000);
    client.deposit_treasury(&admin, &token_id, &50_000_0000000);

    Setup {
        ops_lead: Address::generate(&env),
        field_lead: Address::generate(&env),
        contractor: Address::generate(&env),
        anchor: Address::generate(&env),
        stranger: Address::generate(&env),
        env,
        contract_id,
        admin,
        token_id,
    }
}

fn inv_hash(env: &Env, label: &[u8]) -> BytesN<32> {
    let d: [u8; 32] = Sha256::digest(label).into();
    BytesN::from_array(env, &d)
}

fn deterministic_p256_key(seed: u8) -> (SigningKey, [u8; 65]) {
    let mut secret = [seed; 32];
    secret[0] = 0x22;
    let sk = SigningKey::from_bytes((&secret).into()).expect("valid p256 key");
    let ep = sk.verifying_key().to_encoded_point(false);
    let mut pk = [0u8; 65];
    pk.copy_from_slice(ep.as_bytes());
    (sk, pk)
}

fn sign_prehash_low_s(sk: &SigningKey, hash32: &[u8; 32]) -> [u8; 64] {
    let sig: Signature = sk.sign_prehash(hash32).expect("p256 sign");
    let norm = sig.normalize_s().unwrap_or(sig);
    let mut out = [0u8; 64];
    out.copy_from_slice(&norm.to_bytes());
    out
}

#[test]
fn test_init_and_duplicate_init_rejected() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);

    let sum = client.get_treasury_summary();
    assert_eq!(sum.admin, s.admin);
    assert_eq!(sum.held_balance, 50_000_0000000);
    assert_eq!(sum.reserved_balance, 0);
    assert_eq!(sum.available_balance, 50_000_0000000);
    assert_eq!(sum.policy_count, 0);
    assert_eq!(sum.journal_seq, 0);

    assert_eq!(
        client.try_init(&s.admin, &s.token_id).unwrap_err().unwrap(),
        Error::AlreadyInitialized
    );
}

#[test]
fn test_issue_policy_validation_and_duplicate_rejected() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let pid = Symbol::new(&s.env, "ops_b2b");
    let payees = vec![&s.env, s.contractor.clone()];

    let p = client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops - Cross-Border Contractors"),
        &s.ops_lead,
        &None,
        &s.token_id,
        &250_0000000,
        &1_000_0000000,
        &5_000_0000000,
        &500,
        &10,
        &payees,
        &1_800_000_000,
    );
    assert_eq!(p.instant_cap, 250_0000000);
    assert_eq!(p.veto_cap, 1_000_0000000);
    assert_eq!(p.veto_window_ledgers, 10);

    // Duplicate ID
    assert_eq!(
        client
            .try_issue_policy(
                &pid,
                &String::from_str(&s.env, "Dup"),
                &s.ops_lead,
                &None,
                &s.token_id,
                &100,
                &200,
                &300,
                &10,
                &5,
                &payees,
                &0,
            )
            .unwrap_err()
            .unwrap(),
        Error::PolicyAlreadyExists
    );

    // instant_cap > veto_cap
    assert_eq!(
        client
            .try_issue_policy(
                &Symbol::new(&s.env, "bad1"),
                &String::from_str(&s.env, "Bad"),
                &s.ops_lead,
                &None,
                &s.token_id,
                &500,
                &400,
                &1_000,
                &10,
                &5,
                &payees,
                &0,
            )
            .unwrap_err()
            .unwrap(),
        Error::InvalidPolicy
    );

    // veto_window_ledgers == 0
    assert_eq!(
        client
            .try_issue_policy(
                &Symbol::new(&s.env, "bad2"),
                &String::from_str(&s.env, "Bad"),
                &s.ops_lead,
                &None,
                &s.token_id,
                &100,
                &200,
                &1_000,
                &10,
                &0,
                &payees,
                &0,
            )
            .unwrap_err()
            .unwrap(),
        Error::InvalidPolicy
    );

    // bad passkey prefix
    let bad_pk = BytesN::from_array(&s.env, &[0x03u8; 65]);
    assert_eq!(
        client
            .try_issue_policy(
                &Symbol::new(&s.env, "bad3"),
                &String::from_str(&s.env, "Bad"),
                &s.ops_lead,
                &Some(bad_pk),
                &s.token_id,
                &100,
                &200,
                &1_000,
                &10,
                &5,
                &payees,
                &0,
            )
            .unwrap_err()
            .unwrap(),
        Error::InvalidPasskey
    );
}

#[test]
fn test_tier1_instant_payout_settles_immediately() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let token = TokenClient::new(&s.env, &s.token_id);
    let pid = Symbol::new(&s.env, "ops_b2b");

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops - Contractors"),
        &s.ops_lead,
        &None,
        &s.token_id,
        &250_0000000,
        &1_000_0000000,
        &5_000_0000000,
        &500,
        &10,
        &vec![&s.env, s.contractor.clone()],
        &0,
    );

    let res = client.request_payout(
        &pid,
        &s.contractor,
        &200_0000000,
        &inv_hash(&s.env, b"INV-2026-001"),
        &String::from_str(&s.env, "Sprint 14 design retainer"),
    );

    assert_eq!(res.tier, 1);
    assert_eq!(res.disbursement_id, 0);
    assert_eq!(res.journal_seq, 1);
    assert_eq!(token.balance(&s.contractor), 200_0000000);

    let sum = client.get_treasury_summary();
    assert_eq!(sum.held_balance, 49_800_0000000);
    assert_eq!(sum.reserved_balance, 0);
    assert_eq!(sum.available_balance, 49_800_0000000);
    assert_eq!(sum.total_disbursed, 200_0000000);
}

#[test]
fn test_tier1_passkey_secp256r1_direct_and_replay_refused() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let pid = Symbol::new(&s.env, "ops_pk");
    let (sk, pk_arr) = deterministic_p256_key(0x41);

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops Passkey"),
        &s.ops_lead,
        &Some(BytesN::from_array(&s.env, &pk_arr)),
        &s.token_id,
        &250_0000000,
        &1_000_0000000,
        &5_000_0000000,
        &500,
        &10,
        &vec![&s.env, s.contractor.clone()],
        &0,
    );

    let ih = inv_hash(&s.env, b"INV-PK-1");
    let note = String::from_str(&s.env, "Contractor milestone A");
    let ph = client.preview_passkey_payload_hash(&pid, &s.contractor, &150_0000000, &ih, &note, &0);
    let sig = sign_prehash_low_s(&sk, &ph.to_array());

    let r1 = client.request_payout_passkey(
        &pid,
        &s.contractor,
        &150_0000000,
        &ih,
        &note,
        &0,
        &BytesN::from_array(&s.env, &sig),
        &Bytes::new(&s.env),
        &Bytes::new(&s.env),
    );
    assert_eq!(r1.tier, 1);
    assert_eq!(client.get_policy(&pid).passkey_nonce, 1);

    // Replay nonce 0 -> InvalidNonce
    let replay = client
        .try_request_payout_passkey(
            &pid,
            &s.contractor,
            &150_0000000,
            &ih,
            &note,
            &0,
            &BytesN::from_array(&s.env, &sig),
            &Bytes::new(&s.env),
            &Bytes::new(&s.env),
        )
        .unwrap_err()
        .unwrap();
    assert_eq!(replay, Error::InvalidNonce);
}

#[test]
fn test_tier1_passkey_webauthn_full_assertion() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let pid = Symbol::new(&s.env, "ops_wa");
    let (sk, pk_arr) = deterministic_p256_key(0x52);

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops WebAuthn"),
        &s.ops_lead,
        &Some(BytesN::from_array(&s.env, &pk_arr)),
        &s.token_id,
        &250_0000000,
        &1_000_0000000,
        &5_000_0000000,
        &500,
        &10,
        &vec![&s.env, s.contractor.clone()],
        &0,
    );

    let ih = inv_hash(&s.env, b"INV-WA-1");
    let note = String::from_str(&s.env, "WebAuthn contractor pay");
    let ph = client.preview_passkey_payload_hash(&pid, &s.contractor, &100_0000000, &ih, &note, &0);
    let b64 = base64url_encode_32(&ph.to_array());

    let mut auth_data = [0u8; 37];
    auth_data[0..32].copy_from_slice(&Sha256::digest(b"crewcard.app"));
    auth_data[32] = 0x05; // UP | UV
    auth_data[36] = 1;

    let prefix = b"{\"type\":\"webauthn.get\",\"challenge\":\"";
    let suffix = b"\",\"origin\":\"https://crewcard.app\"}";
    let mut cd = [0u8; 160];
    let n = prefix.len() + b64.len() + suffix.len();
    cd[..prefix.len()].copy_from_slice(prefix);
    cd[prefix.len()..prefix.len() + b64.len()].copy_from_slice(&b64);
    cd[prefix.len() + b64.len()..n].copy_from_slice(suffix);

    let cd_hash = Sha256::digest(&cd[..n]);
    let mut hasher = Sha256::new();
    hasher.update(auth_data);
    hasher.update(cd_hash);
    let msg_hash: [u8; 32] = hasher.finalize().into();
    let sig = sign_prehash_low_s(&sk, &msg_hash);

    let res = client.request_payout_passkey(
        &pid,
        &s.contractor,
        &100_0000000,
        &ih,
        &note,
        &0,
        &BytesN::from_array(&s.env, &sig),
        &Bytes::from_slice(&s.env, &auth_data),
        &Bytes::from_slice(&s.env, &cd[..n]),
    );
    assert_eq!(res.tier, 1);
    assert_eq!(res.amount, 100_0000000);
}

#[test]
#[should_panic]
fn test_passkey_bad_signature_aborts() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let pid = Symbol::new(&s.env, "ops_bad_sig");
    let (sk, pk_arr) = deterministic_p256_key(0x63);

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops"),
        &s.ops_lead,
        &Some(BytesN::from_array(&s.env, &pk_arr)),
        &s.token_id,
        &250_0000000,
        &1_000_0000000,
        &5_000_0000000,
        &500,
        &10,
        &vec![&s.env, s.contractor.clone()],
        &0,
    );

    let ih = inv_hash(&s.env, b"INV-BAD");
    let note = String::from_str(&s.env, "Tampered");
    let ph = client.preview_passkey_payload_hash(&pid, &s.contractor, &50_0000000, &ih, &note, &0);
    let mut sig = sign_prehash_low_s(&sk, &ph.to_array());
    sig[0] ^= 0xff;

    client.request_payout_passkey(
        &pid,
        &s.contractor,
        &50_0000000,
        &ih,
        &note,
        &0,
        &BytesN::from_array(&s.env, &sig),
        &Bytes::new(&s.env),
        &Bytes::new(&s.env),
    );
}

#[test]
fn test_tier2_optimistic_queue_early_claim_refused_and_auto_claim_succeeds() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let token = TokenClient::new(&s.env, &s.token_id);
    let pid = Symbol::new(&s.env, "ops_b2b");

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops - Contractors"),
        &s.ops_lead,
        &None,
        &s.token_id,
        &250_0000000,
        &1_000_0000000,
        &5_000_0000000,
        &500,
        &10,
        &vec![&s.env, s.contractor.clone()],
        &0,
    );

    // 600 > instant_cap(250) and <= veto_cap(1000) -> Tier 2 Pending!
    let r = client.request_payout(
        &pid,
        &s.contractor,
        &600_0000000,
        &inv_hash(&s.env, b"INV-TIER2-1"),
        &String::from_str(&s.env, "Backend audit invoice"),
    );
    assert_eq!(r.tier, 2);
    assert_eq!(r.disbursement_id, 1);
    assert_eq!(r.unlock_ledger, 110);

    // Funds have NOT left treasury yet; reserved = 600
    assert_eq!(token.balance(&s.contractor), 0);
    let sum = client.get_treasury_summary();
    assert_eq!(sum.held_balance, 50_000_0000000);
    assert_eq!(sum.reserved_balance, 600_0000000);
    assert_eq!(sum.available_balance, 49_400_0000000);
    assert_eq!(sum.pending_count, 1);

    // Early claim at ledger 109 -> VetoWindowActive
    s.env.ledger().with_mut(|li| li.sequence_number = 109);
    assert_eq!(
        client.try_claim_payout(&1).unwrap_err().unwrap(),
        Error::VetoWindowActive
    );

    // Advance to unlock_ledger 110 -> permissionless claim succeeds!
    s.env.ledger().with_mut(|li| li.sequence_number = 110);
    let claimed = client.claim_payout(&1);
    assert_eq!(claimed.status, DisbursementStatus::Claimed);
    assert_eq!(token.balance(&s.contractor), 600_0000000);

    // Second claim -> NotPending
    assert_eq!(
        client.try_claim_payout(&1).unwrap_err().unwrap(),
        Error::NotPending
    );

    // Veto after claim -> NotPending
    assert_eq!(
        client.try_veto_payout(&1).unwrap_err().unwrap(),
        Error::NotPending
    );

    let sum2 = client.get_treasury_summary();
    assert_eq!(sum2.held_balance, 49_400_0000000);
    assert_eq!(sum2.reserved_balance, 0);
    assert_eq!(sum2.available_balance, 49_400_0000000);
    assert_eq!(sum2.pending_count, 0);
    assert_eq!(sum2.total_disbursed, 600_0000000);
}

#[test]
fn test_tier2_one_tap_finance_veto_releases_reservation_and_blocks_claim() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let token = TokenClient::new(&s.env, &s.token_id);
    let pid = Symbol::new(&s.env, "field_ops");

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Field - Relief Disbursements"),
        &s.field_lead,
        &None,
        &s.token_id,
        &100_0000000,
        &800_0000000,
        &1_000_0000000,
        &500,
        &12,
        &vec![&s.env, s.anchor.clone()],
        &0,
    );

    let r = client.request_payout(
        &pid,
        &s.anchor,
        &700_0000000,
        &inv_hash(&s.env, b"INV-SUSPECT"),
        &String::from_str(&s.env, "Suspicious duplicate batch"),
    );
    assert_eq!(r.tier, 2);
    assert_eq!(r.disbursement_id, 1);
    assert_eq!(client.get_policy(&pid).period_spent, 700_0000000);

    // Finance vetoes at ledger 105 (before unlock 112)
    s.env.ledger().with_mut(|li| li.sequence_number = 105);
    let vetoed = client.veto_payout(&1);
    assert_eq!(vetoed.status, DisbursementStatus::Vetoed);

    // Zero funds left treasury; reservation released; period_spent refunded!
    assert_eq!(token.balance(&s.anchor), 0);
    let sum = client.get_treasury_summary();
    assert_eq!(sum.held_balance, 50_000_0000000);
    assert_eq!(sum.reserved_balance, 0);
    assert_eq!(sum.available_balance, 50_000_0000000);
    assert_eq!(sum.pending_count, 0);
    assert_eq!(client.get_policy(&pid).period_spent, 0);

    // Even after unlock ledger passes, vetoed payout can never be claimed
    s.env.ledger().with_mut(|li| li.sequence_number = 120);
    assert_eq!(
        client.try_claim_payout(&1).unwrap_err().unwrap(),
        Error::NotPending
    );
}

#[test]
fn test_tier2_veto_rejected_after_window_elapses() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let pid = Symbol::new(&s.env, "ops_b2b");

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops"),
        &s.ops_lead,
        &None,
        &s.token_id,
        &100_0000000,
        &500_0000000,
        &2_000_0000000,
        &500,
        &6,
        &vec![&s.env, s.contractor.clone()],
        &0,
    );

    client.request_payout(
        &pid,
        &s.contractor,
        &300_0000000,
        &inv_hash(&s.env, b"INV-LATE-VETO"),
        &String::from_str(&s.env, "Invoice"),
    );

    // At ledger 106 (== unlock_ledger), Finance can no longer veto
    s.env.ledger().with_mut(|li| li.sequence_number = 106);
    assert_eq!(
        client.try_veto_payout(&1).unwrap_err().unwrap(),
        Error::VetoWindowElapsed
    );
}

#[test]
fn test_tier3_hard_block_unapproved_payee_and_exceeds_veto_cap() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let pid = Symbol::new(&s.env, "ops_b2b");

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops"),
        &s.ops_lead,
        &None,
        &s.token_id,
        &200_0000000,
        &800_0000000,
        &3_000_0000000,
        &500,
        &10,
        &vec![&s.env, s.contractor.clone()],
        &0,
    );

    // Unapproved payee
    assert_eq!(
        client
            .try_request_payout(
                &pid,
                &s.stranger,
                &50_0000000,
                &inv_hash(&s.env, b"INV-X"),
                &String::from_str(&s.env, "Unapproved"),
            )
            .unwrap_err()
            .unwrap(),
        Error::PayeeNotApproved
    );

    // Exceeds veto_cap (801 > 800)
    assert_eq!(
        client
            .try_request_payout(
                &pid,
                &s.contractor,
                &801_0000000,
                &inv_hash(&s.env, b"INV-BIG"),
                &String::from_str(&s.env, "Over hard cap"),
            )
            .unwrap_err()
            .unwrap(),
        Error::ExceedsVetoCap
    );

    // Zero / negative amount
    assert_eq!(
        client
            .try_request_payout(
                &pid,
                &s.contractor,
                &0,
                &inv_hash(&s.env, b"INV-0"),
                &String::from_str(&s.env, "Zero"),
            )
            .unwrap_err()
            .unwrap(),
        Error::InvalidAmount
    );
}

#[test]
fn test_tier3_period_cap_counts_pending_and_resets_after_period_ledgers() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let pid = Symbol::new(&s.env, "ops_period");

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops Period"),
        &s.ops_lead,
        &None,
        &s.token_id,
        &200_0000000,
        &600_0000000,
        &700_0000000,
        &50,
        &10,
        &vec![&s.env, s.contractor.clone()],
        &0,
    );

    // Queue Tier 2 for 500 -> period_spent = 500
    client.request_payout(
        &pid,
        &s.contractor,
        &500_0000000,
        &inv_hash(&s.env, b"INV-P1"),
        &String::from_str(&s.env, "p1"),
    );

    // Next 250 exceeds period_cap 700
    assert_eq!(
        client
            .try_request_payout(
                &pid,
                &s.contractor,
                &250_0000000,
                &inv_hash(&s.env, b"INV-P2"),
                &String::from_str(&s.env, "p2"),
            )
            .unwrap_err()
            .unwrap(),
        Error::ExceedsPeriodCap
    );

    // Advance ledger by 50 -> rolling period auto-resets!
    s.env.ledger().with_mut(|li| li.sequence_number = 150);
    let r = client.request_payout(
        &pid,
        &s.contractor,
        &200_0000000,
        &inv_hash(&s.env, b"INV-P3"),
        &String::from_str(&s.env, "p3"),
    );
    assert_eq!(r.tier, 1);
    assert_eq!(r.period_spent, 200_0000000);
}

#[test]
fn test_freeze_revoke_expired_and_update_policy() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let pid = Symbol::new(&s.env, "ops_ctrl");

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops Controls"),
        &s.ops_lead,
        &None,
        &s.token_id,
        &100_0000000,
        &400_0000000,
        &1_000_0000000,
        &500,
        &10,
        &vec![&s.env, s.contractor.clone()],
        &1_766_005_000,
    );

    // Freeze -> PolicyFrozen
    client.set_frozen(&pid, &true);
    assert_eq!(
        client
            .try_request_payout(
                &pid,
                &s.contractor,
                &50_0000000,
                &inv_hash(&s.env, b"F1"),
                &String::from_str(&s.env, "frozen"),
            )
            .unwrap_err()
            .unwrap(),
        Error::PolicyFrozen
    );

    // Unfreeze + update policy to add anchor
    client.set_frozen(&pid, &false);
    client.update_policy(
        &pid,
        &150_0000000,
        &500_0000000,
        &2_000_0000000,
        &8,
        &vec![&s.env, s.contractor.clone(), s.anchor.clone()],
        &1_766_005_000,
    );
    let r = client.request_payout(
        &pid,
        &s.anchor,
        &150_0000000,
        &inv_hash(&s.env, b"U1"),
        &String::from_str(&s.env, "anchor ok"),
    );
    assert_eq!(r.tier, 1);

    // Advance past expires_at -> PolicyExpired
    s.env.ledger().with_mut(|li| li.timestamp = 1_766_005_000);
    assert_eq!(
        client
            .try_request_payout(
                &pid,
                &s.anchor,
                &10_0000000,
                &inv_hash(&s.env, b"E1"),
                &String::from_str(&s.env, "expired"),
            )
            .unwrap_err()
            .unwrap(),
        Error::PolicyExpired
    );

    // Revoke permanently -> PolicyRevoked on spend & unfreeze
    client.revoke_policy(&pid);
    assert_eq!(
        client
            .try_request_payout(
                &pid,
                &s.anchor,
                &10_0000000,
                &inv_hash(&s.env, b"R1"),
                &String::from_str(&s.env, "revoked"),
            )
            .unwrap_err()
            .unwrap(),
        Error::PolicyRevoked
    );
    assert_eq!(
        client.try_set_frozen(&pid, &false).unwrap_err().unwrap(),
        Error::PolicyRevoked
    );
}

#[test]
fn test_treasury_solvency_protects_reserved_pending_funds() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let pid = Symbol::new(&s.env, "ops_solv");

    // Withdraw 49,500 -> held = 500
    client.withdraw_treasury(&s.admin, &s.token_id, &49_500_0000000);

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops"),
        &s.ops_lead,
        &None,
        &s.token_id,
        &100_0000000,
        &400_0000000,
        &1_000_0000000,
        &500,
        &10,
        &vec![&s.env, s.contractor.clone()],
        &0,
    );

    // Queue Tier 2 for 400 -> held=500, reserved=400, available=100
    client.request_payout(
        &pid,
        &s.contractor,
        &400_0000000,
        &inv_hash(&s.env, b"S1"),
        &String::from_str(&s.env, "escrow"),
    );

    // Admin cannot withdraw > available (101 > 100)
    assert_eq!(
        client
            .try_withdraw_treasury(&s.admin, &s.token_id, &101_0000000)
            .unwrap_err()
            .unwrap(),
        Error::InsufficientTreasury
    );

    // Operator cannot request 150 (> available 100)
    assert_eq!(
        client
            .try_request_payout(
                &pid,
                &s.contractor,
                &150_0000000,
                &inv_hash(&s.env, b"S2"),
                &String::from_str(&s.env, "over avail"),
            )
            .unwrap_err()
            .unwrap(),
        Error::InsufficientTreasury
    );
}

#[test]
#[should_panic]
fn test_unauthorized_admin_call_panics_without_auth() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let token_id = env
        .register_stellar_asset_contract_v2(Address::generate(&env))
        .address();
    let cid = env.register(CrewCardContract, ());
    let client = CrewCardContractClient::new(&env, &cid);
    client.init(&admin, &token_id);
}

#[test]
#[should_panic]
fn test_unauthorized_delegate_request_panics_without_auth() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let pid = Symbol::new(&s.env, "ops_auth");
    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops"),
        &s.ops_lead,
        &None,
        &s.token_id,
        &100_0000000,
        &500_0000000,
        &1_000_0000000,
        &500,
        &10,
        &vec![&s.env, s.contractor.clone()],
        &0,
    );
    s.env.set_auths(&[]);
    client.request_payout(
        &pid,
        &s.contractor,
        &50_0000000,
        &inv_hash(&s.env, b"NOAUTH"),
        &String::from_str(&s.env, "unauth"),
    );
}

#[test]
fn test_sha256_journal_chain_deterministic_across_all_actions() {
    let s = setup();
    let client = CrewCardContractClient::new(&s.env, &s.contract_id);
    let pid = Symbol::new(&s.env, "ops_j");

    client.issue_policy(
        &pid,
        &String::from_str(&s.env, "Ops Journal"),
        &s.ops_lead,
        &None,
        &s.token_id,
        &100_0000000,
        &500_0000000,
        &3_000_0000000,
        &500,
        &5,
        &vec![&s.env, s.contractor.clone()],
        &0,
    );

    let ih1 = inv_hash(&s.env, b"J1");
    let ih2 = inv_hash(&s.env, b"J2");
    let ih3 = inv_hash(&s.env, b"J3");

    // 1. InstantPaid (action 0)
    let r1 = client.request_payout(
        &pid,
        &s.contractor,
        &80_0000000,
        &ih1,
        &String::from_str(&s.env, "j1"),
    );
    // 2. PendingQueued id=1 (action 1)
    let r2 = client.request_payout(
        &pid,
        &s.contractor,
        &200_0000000,
        &ih2,
        &String::from_str(&s.env, "j2"),
    );
    // 3. PendingQueued id=2 (action 1)
    let r3 = client.request_payout(
        &pid,
        &s.contractor,
        &300_0000000,
        &ih3,
        &String::from_str(&s.env, "j3"),
    );
    // 4. Veto id=2 (action 2)
    client.veto_payout(&2);
    // 5. Claim id=1 at ledger 105 (action 3)
    s.env.ledger().with_mut(|li| li.sequence_number = 105);
    client.claim_payout(&1);

    // Independently recompute all 5 SHA-256 steps
    let step = |prev: &[u8; 32],
                jseq: u64,
                action: u8,
                did: u64,
                lseq: u32,
                ts: u64,
                amt: i128,
                ih: &BytesN<32>|
     -> [u8; 32] {
        let mut h = Sha256::new();
        h.update(JOURNAL_DOMAIN_TAG);
        h.update(prev);
        h.update(jseq.to_be_bytes());
        h.update([action]);
        h.update(did.to_be_bytes());
        h.update(lseq.to_be_bytes());
        h.update(ts.to_be_bytes());
        let mut tmp = [0u8; 256];
        for x in [
            pid.clone().to_xdr(&s.env),
            s.contractor.clone().to_xdr(&s.env),
            s.token_id.clone().to_xdr(&s.env),
        ] {
            let len = x.len() as usize;
            x.copy_into_slice(&mut tmp[..len]);
            h.update(&tmp[..len]);
        }
        h.update(amt.to_be_bytes());
        h.update(ih.to_array());
        h.finalize().into()
    };

    let h1 = step(&[0u8; 32], 1, 0, 0, 100, 1_766_000_000, 80_0000000, &ih1);
    assert_eq!(r1.journal_head.to_array(), h1);
    let h2 = step(&h1, 2, 1, 1, 100, 1_766_000_000, 200_0000000, &ih2);
    assert_eq!(r2.journal_head.to_array(), h2);
    let h3 = step(&h2, 3, 1, 2, 100, 1_766_000_000, 300_0000000, &ih3);
    assert_eq!(r3.journal_head.to_array(), h3);
    let h4 = step(&h3, 4, 2, 2, 100, 1_766_000_000, 300_0000000, &ih3);
    let h5 = step(&h4, 5, 3, 1, 105, 1_766_000_000, 200_0000000, &ih2);

    let j = client.get_journal_head();
    assert_eq!(j.seq, 5);
    assert_eq!(j.head.to_array(), h5);
    assert_eq!(client.list_pending_ids().len(), 2);
}
