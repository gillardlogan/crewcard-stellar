#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, crypto::Hash, token,
    xdr::ToXdr, Address, Bytes, BytesN, Env, String, Symbol, Vec,
};

const INSTANCE_BUMP_THRESHOLD: u32 = 17_280; // ~1 day at 5s/ledger
const INSTANCE_BUMP_AMOUNT: u32 = 518_400; // ~30 days
const PERSISTENT_BUMP_THRESHOLD: u32 = 17_280;
const PERSISTENT_BUMP_AMOUNT: u32 = 518_400;

const PASSKEY_DOMAIN_TAG: &[u8] = b"crewcard:v2:payout";
const JOURNAL_DOMAIN_TAG: &[u8] = b"crewcard:v2:journal";
const WEBAUTHN_TYPE_GET: &[u8] = b"webauthn.get";

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    PolicyAlreadyExists = 3,
    PolicyNotFound = 4,
    PolicyFrozen = 5,
    PolicyRevoked = 6,
    PolicyExpired = 7,
    InvalidAmount = 8,
    InvalidPolicy = 9,
    PayeeNotApproved = 10,
    ExceedsVetoCap = 11,
    ExceedsPeriodCap = 12,
    InsufficientTreasury = 13,
    Overflow = 14,
    InvalidPasskey = 15,
    PasskeyNotConfigured = 16,
    InvalidNonce = 17,
    InvalidWebAuthnData = 18,
    DisbursementNotFound = 19,
    NotPending = 20,
    VetoWindowActive = 21,
    VetoWindowElapsed = 22,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum DisbursementStatus {
    Pending = 0,
    Claimed = 1,
    Vetoed = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Admin,
    DefaultToken,
    PolicyIds,
    Policy(Symbol),
    PendingIds,
    Pending(u64),
    NextDisbursementId,
    Reserved(Address),
    JournalHead,
    JournalSeq,
    TotalDisbursedAll,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Policy {
    pub policy_id: Symbol,
    pub label: String,
    pub delegate_signer: Address,
    pub passkey_pk: Option<BytesN<65>>,
    pub token: Address,
    pub instant_cap: i128,
    pub veto_cap: i128,
    pub period_cap: i128,
    pub period_ledgers: u32,
    pub veto_window_ledgers: u32,
    pub period_start: u32,
    pub period_spent: i128,
    pub total_spent: i128,
    pub tx_count: u32,
    pub pending_count: u32,
    pub passkey_nonce: u64,
    pub approved_payees: Vec<Address>,
    pub expires_at: u64,
    pub frozen: bool,
    pub revoked: bool,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PendingDisbursement {
    pub disbursement_id: u64,
    pub policy_id: Symbol,
    pub payee: Address,
    pub token: Address,
    pub amount: i128,
    pub invoice_hash: BytesN<32>,
    pub note: String,
    pub created_ledger: u32,
    pub created_period_start: u32,
    pub unlock_ledger: u32,
    pub status: DisbursementStatus,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayoutResult {
    /// 1 = Tier 1 Instant Paid, 2 = Tier 2 Optimistic Veto-Window Queued
    pub tier: u32,
    /// 0 for Tier 1 instant payouts; positive ID for Tier 2 pending disbursements
    pub disbursement_id: u64,
    pub unlock_ledger: u32,
    pub journal_seq: u64,
    pub journal_head: BytesN<32>,
    pub policy_id: Symbol,
    pub payee: Address,
    pub token: Address,
    pub amount: i128,
    pub period_spent: i128,
    pub period_remaining: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct JournalState {
    pub seq: u64,
    pub head: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TreasurySummary {
    pub admin: Address,
    pub default_token: Address,
    pub held_balance: i128,
    pub reserved_balance: i128,
    pub available_balance: i128,
    pub policy_count: u32,
    pub active_policy_count: u32,
    pub frozen_policy_count: u32,
    pub revoked_policy_count: u32,
    pub pending_count: u32,
    pub total_disbursed: i128,
    pub journal_seq: u64,
    pub journal_head: BytesN<32>,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PolicyIssuedEvent {
    #[topic]
    pub policy_id: Symbol,
    pub label: String,
    pub delegate_signer: Address,
    pub has_passkey: bool,
    pub token: Address,
    pub instant_cap: i128,
    pub veto_cap: i128,
    pub period_cap: i128,
    pub period_ledgers: u32,
    pub veto_window_ledgers: u32,
    pub expires_at: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PolicyUpdatedEvent {
    #[topic]
    pub policy_id: Symbol,
    pub instant_cap: i128,
    pub veto_cap: i128,
    pub period_cap: i128,
    pub veto_window_ledgers: u32,
    pub expires_at: u64,
    pub payee_count: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PolicyFrozenEvent {
    #[topic]
    pub policy_id: Symbol,
    pub frozen: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PolicyRevokedEvent {
    #[topic]
    pub policy_id: Symbol,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TreasuryDepositEvent {
    #[topic]
    pub from: Address,
    pub token: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TreasuryWithdrawEvent {
    #[topic]
    pub to: Address,
    pub token: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct InstantPaidEvent {
    #[topic]
    pub policy_id: Symbol,
    #[topic]
    pub payee: Address,
    pub journal_seq: u64,
    pub journal_head: BytesN<32>,
    pub token: Address,
    pub amount: i128,
    pub invoice_hash: BytesN<32>,
    pub note: String,
    pub auth_mode: Symbol,
    pub ledger: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PendingQueuedEvent {
    #[topic]
    pub policy_id: Symbol,
    #[topic]
    pub payee: Address,
    pub disbursement_id: u64,
    pub journal_seq: u64,
    pub journal_head: BytesN<32>,
    pub token: Address,
    pub amount: i128,
    pub invoice_hash: BytesN<32>,
    pub note: String,
    pub auth_mode: Symbol,
    pub created_ledger: u32,
    pub unlock_ledger: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayoutVetoedEvent {
    #[topic]
    pub policy_id: Symbol,
    #[topic]
    pub disbursement_id: u64,
    pub payee: Address,
    pub amount: i128,
    pub invoice_hash: BytesN<32>,
    pub journal_seq: u64,
    pub journal_head: BytesN<32>,
    pub ledger: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayoutClaimedEvent {
    #[topic]
    pub policy_id: Symbol,
    #[topic]
    pub disbursement_id: u64,
    pub payee: Address,
    pub token: Address,
    pub amount: i128,
    pub invoice_hash: BytesN<32>,
    pub journal_seq: u64,
    pub journal_head: BytesN<32>,
    pub ledger: u32,
}

#[contract]
pub struct CrewCardContract;

#[contractimpl]
impl CrewCardContract {
    /// Initialize the company treasury contract with a finance admin and default SAC token.
    pub fn init(env: Env, admin: Address, default_token: Address) -> Result<(), Error> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(Error::AlreadyInitialized);
        }
        admin.require_auth();

        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage()
            .instance()
            .set(&DataKey::DefaultToken, &default_token);
        env.storage()
            .instance()
            .set(&DataKey::PolicyIds, &Vec::<Symbol>::new(&env));
        env.storage()
            .instance()
            .set(&DataKey::PendingIds, &Vec::<u64>::new(&env));
        env.storage()
            .instance()
            .set(&DataKey::NextDisbursementId, &1u64);
        env.storage()
            .instance()
            .set(&DataKey::JournalHead, &BytesN::from_array(&env, &[0u8; 32]));
        env.storage().instance().set(&DataKey::JournalSeq, &0u64);
        env.storage()
            .instance()
            .set(&DataKey::TotalDisbursedAll, &0i128);
        bump_instance(&env);
        Ok(())
    }

    /// Deposit SAC tokens into the treasury.
    pub fn deposit_treasury(
        env: Env,
        from: Address,
        token: Address,
        amount: i128,
    ) -> Result<i128, Error> {
        require_admin(&env)?;
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        from.require_auth();

        let token_client = token::Client::new(&env, &token);
        let contract_addr = env.current_contract_address();
        token_client.transfer(&from, &contract_addr, &amount);
        bump_instance(&env);

        TreasuryDepositEvent {
            from,
            token: token.clone(),
            amount,
        }
        .publish(&env);

        Ok(token_client.balance(&contract_addr))
    }

    /// Withdraw unreserved SAC tokens from the treasury (finance admin only).
    /// Funds currently escrowed for pending Tier-2 disbursements cannot be withdrawn.
    pub fn withdraw_treasury(
        env: Env,
        to: Address,
        token: Address,
        amount: i128,
    ) -> Result<i128, Error> {
        let admin = require_admin(&env)?;
        admin.require_auth();
        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }

        let token_client = token::Client::new(&env, &token);
        let contract_addr = env.current_contract_address();
        let held = token_client.balance(&contract_addr);
        let reserved = get_reserved(&env, &token);
        let available = held.saturating_sub(reserved);
        if available < amount {
            return Err(Error::InsufficientTreasury);
        }

        token_client.transfer(&contract_addr, &to, &amount);
        bump_instance(&env);

        TreasuryWithdrawEvent {
            to,
            token: token.clone(),
            amount,
        }
        .publish(&env);

        Ok(token_client.balance(&contract_addr))
    }

    /// Issue a 3-tier Optimistic Spend Governance policy to an ops or field manager.
    #[allow(clippy::too_many_arguments)]
    pub fn issue_policy(
        env: Env,
        policy_id: Symbol,
        label: String,
        delegate_signer: Address,
        passkey_pk: Option<BytesN<65>>,
        token: Address,
        instant_cap: i128,
        veto_cap: i128,
        period_cap: i128,
        period_ledgers: u32,
        veto_window_ledgers: u32,
        approved_payees: Vec<Address>,
        expires_at: u64,
    ) -> Result<Policy, Error> {
        let admin = require_admin(&env)?;
        admin.require_auth();

        if env
            .storage()
            .persistent()
            .has(&DataKey::Policy(policy_id.clone()))
        {
            return Err(Error::PolicyAlreadyExists);
        }

        validate_policy(
            &env,
            instant_cap,
            veto_cap,
            period_cap,
            period_ledgers,
            veto_window_ledgers,
            &approved_payees,
            expires_at,
        )?;

        if let Some(ref pk) = passkey_pk {
            validate_p256_uncompressed(pk)?;
        }

        let policy = Policy {
            policy_id: policy_id.clone(),
            label: label.clone(),
            delegate_signer: delegate_signer.clone(),
            passkey_pk: passkey_pk.clone(),
            token: token.clone(),
            instant_cap,
            veto_cap,
            period_cap,
            period_ledgers,
            veto_window_ledgers,
            period_start: env.ledger().sequence(),
            period_spent: 0,
            total_spent: 0,
            tx_count: 0,
            pending_count: 0,
            passkey_nonce: 0,
            approved_payees,
            expires_at,
            frozen: false,
            revoked: false,
        };

        save_policy(&env, &policy);

        let mut ids: Vec<Symbol> = env
            .storage()
            .instance()
            .get(&DataKey::PolicyIds)
            .unwrap_or_else(|| Vec::new(&env));
        ids.push_back(policy_id.clone());
        env.storage().instance().set(&DataKey::PolicyIds, &ids);
        bump_instance(&env);

        PolicyIssuedEvent {
            policy_id,
            label,
            delegate_signer,
            has_passkey: passkey_pk.is_some(),
            token,
            instant_cap,
            veto_cap,
            period_cap,
            period_ledgers,
            veto_window_ledgers,
            expires_at,
        }
        .publish(&env);

        Ok(policy)
    }

    /// Update caps, veto window, approved payees, or expiry on an active/frozen policy (admin only).
    #[allow(clippy::too_many_arguments)]
    pub fn update_policy(
        env: Env,
        policy_id: Symbol,
        instant_cap: i128,
        veto_cap: i128,
        period_cap: i128,
        veto_window_ledgers: u32,
        approved_payees: Vec<Address>,
        expires_at: u64,
    ) -> Result<Policy, Error> {
        let admin = require_admin(&env)?;
        admin.require_auth();

        let mut policy = load_policy(&env, &policy_id)?;
        if policy.revoked {
            return Err(Error::PolicyRevoked);
        }

        validate_policy(
            &env,
            instant_cap,
            veto_cap,
            period_cap,
            policy.period_ledgers,
            veto_window_ledgers,
            &approved_payees,
            expires_at,
        )?;

        let payee_count = approved_payees.len();
        policy.instant_cap = instant_cap;
        policy.veto_cap = veto_cap;
        policy.period_cap = period_cap;
        policy.veto_window_ledgers = veto_window_ledgers;
        policy.approved_payees = approved_payees;
        policy.expires_at = expires_at;
        save_policy(&env, &policy);
        bump_instance(&env);

        PolicyUpdatedEvent {
            policy_id,
            instant_cap,
            veto_cap,
            period_cap,
            veto_window_ledgers,
            expires_at,
            payee_count,
        }
        .publish(&env);

        Ok(policy)
    }

    /// One-tap freeze or unfreeze a policy (finance admin only).
    pub fn set_frozen(env: Env, policy_id: Symbol, frozen: bool) -> Result<Policy, Error> {
        let admin = require_admin(&env)?;
        admin.require_auth();

        let mut policy = load_policy(&env, &policy_id)?;
        if policy.revoked {
            return Err(Error::PolicyRevoked);
        }

        policy.frozen = frozen;
        save_policy(&env, &policy);
        bump_instance(&env);

        PolicyFrozenEvent { policy_id, frozen }.publish(&env);
        Ok(policy)
    }

    /// Permanently revoke a policy (finance admin only). Cannot be undone.
    pub fn revoke_policy(env: Env, policy_id: Symbol) -> Result<Policy, Error> {
        let admin = require_admin(&env)?;
        admin.require_auth();

        let mut policy = load_policy(&env, &policy_id)?;
        policy.revoked = true;
        policy.frozen = true;
        save_policy(&env, &policy);
        bump_instance(&env);

        PolicyRevokedEvent { policy_id }.publish(&env);
        Ok(policy)
    }

    /// Request a 3-tier policy-enforced disbursement signed by the delegate Stellar signer.
    pub fn request_payout(
        env: Env,
        policy_id: Symbol,
        payee: Address,
        amount: i128,
        invoice_hash: BytesN<32>,
        note: String,
    ) -> Result<PayoutResult, Error> {
        let mut policy = load_policy(&env, &policy_id)?;
        policy.delegate_signer.require_auth();

        let result = execute_payout(
            &env,
            &mut policy,
            payee,
            amount,
            invoice_hash,
            note,
            Symbol::new(&env, "delegate"),
        )?;
        save_policy(&env, &policy);
        Ok(result)
    }

    /// Request a 3-tier disbursement authenticated by a P-256 (secp256r1) passkey signature.
    ///
    /// Supports both full WebAuthn assertions (non-empty authenticator_data and client_data_json)
    /// and direct P-256 signatures over the domain-separated payload hash (both empty).
    #[allow(clippy::too_many_arguments)]
    pub fn request_payout_passkey(
        env: Env,
        policy_id: Symbol,
        payee: Address,
        amount: i128,
        invoice_hash: BytesN<32>,
        note: String,
        nonce: u64,
        signature: BytesN<64>,
        authenticator_data: Bytes,
        client_data_json: Bytes,
    ) -> Result<PayoutResult, Error> {
        let mut policy = load_policy(&env, &policy_id)?;
        let pk = policy
            .passkey_pk
            .clone()
            .ok_or(Error::PasskeyNotConfigured)?;

        if nonce != policy.passkey_nonce {
            return Err(Error::InvalidNonce);
        }

        let payload_hash = compute_passkey_payload_hash(
            &env,
            &policy_id,
            &payee,
            amount,
            &invoice_hash,
            &note,
            nonce,
        );

        let verify_hash: Hash<32> = if authenticator_data.is_empty() && client_data_json.is_empty()
        {
            payload_hash
        } else {
            verify_webauthn_binding(&env, &payload_hash, &authenticator_data, &client_data_json)?
        };

        // Host-level secp256r1 verification (aborts tx if signature is invalid).
        env.crypto().secp256r1_verify(&pk, &verify_hash, &signature);

        policy.passkey_nonce = policy.passkey_nonce.checked_add(1).ok_or(Error::Overflow)?;

        let result = execute_payout(
            &env,
            &mut policy,
            payee,
            amount,
            invoice_hash,
            note,
            Symbol::new(&env, "passkey"),
        )?;
        save_policy(&env, &policy);
        Ok(result)
    }

    /// Preview the exact 32-byte domain-separated hash signed by a passkey for a payout request.
    pub fn preview_passkey_payload_hash(
        env: Env,
        policy_id: Symbol,
        payee: Address,
        amount: i128,
        invoice_hash: BytesN<32>,
        note: String,
        nonce: u64,
    ) -> BytesN<32> {
        compute_passkey_payload_hash(
            &env,
            &policy_id,
            &payee,
            amount,
            &invoice_hash,
            &note,
            nonce,
        )
        .into()
    }

    /// One-tap Finance veto of a queued Tier-2 disbursement before its veto window elapses.
    /// Releases reserved funds and refunds period spend if still in the same period. Zero funds leave treasury.
    pub fn veto_payout(env: Env, disbursement_id: u64) -> Result<PendingDisbursement, Error> {
        let admin = require_admin(&env)?;
        admin.require_auth();

        let mut pending = load_pending(&env, disbursement_id)?;
        if pending.status != DisbursementStatus::Pending {
            return Err(Error::NotPending);
        }

        let seq = env.ledger().sequence();
        if seq >= pending.unlock_ledger {
            return Err(Error::VetoWindowElapsed);
        }

        pending.status = DisbursementStatus::Vetoed;
        save_pending(&env, &pending);

        sub_reserved(&env, &pending.token, pending.amount)?;

        let mut policy = load_policy(&env, &pending.policy_id)?;
        policy.pending_count = policy.pending_count.saturating_sub(1);
        if policy.period_start == pending.created_period_start {
            policy.period_spent = policy.period_spent.saturating_sub(pending.amount);
        }
        save_policy(&env, &policy);

        let (journal_seq, journal_head) = append_journal(
            &env,
            2u8, // action: Vetoed
            disbursement_id,
            &pending.policy_id,
            &pending.payee,
            &pending.token,
            pending.amount,
            &pending.invoice_hash,
        )?;
        bump_instance(&env);

        PayoutVetoedEvent {
            policy_id: pending.policy_id.clone(),
            disbursement_id,
            payee: pending.payee.clone(),
            amount: pending.amount,
            invoice_hash: pending.invoice_hash.clone(),
            journal_seq,
            journal_head,
            ledger: seq,
        }
        .publish(&env);

        Ok(pending)
    }

    /// Permissionless optimistic auto-claim once a Tier-2 disbursement's veto window has elapsed.
    pub fn claim_payout(env: Env, disbursement_id: u64) -> Result<PendingDisbursement, Error> {
        let mut pending = load_pending(&env, disbursement_id)?;
        if pending.status != DisbursementStatus::Pending {
            return Err(Error::NotPending);
        }

        let seq = env.ledger().sequence();
        if seq < pending.unlock_ledger {
            return Err(Error::VetoWindowActive);
        }

        pending.status = DisbursementStatus::Claimed;
        save_pending(&env, &pending);

        sub_reserved(&env, &pending.token, pending.amount)?;

        let token_client = token::Client::new(&env, &pending.token);
        token_client.transfer(
            &env.current_contract_address(),
            &pending.payee,
            &pending.amount,
        );

        let mut policy = load_policy(&env, &pending.policy_id)?;
        policy.pending_count = policy.pending_count.saturating_sub(1);
        policy.total_spent = policy
            .total_spent
            .checked_add(pending.amount)
            .ok_or(Error::Overflow)?;
        policy.tx_count = policy.tx_count.checked_add(1).ok_or(Error::Overflow)?;
        save_policy(&env, &policy);

        add_total_disbursed(&env, pending.amount)?;

        let (journal_seq, journal_head) = append_journal(
            &env,
            3u8, // action: Claimed
            disbursement_id,
            &pending.policy_id,
            &pending.payee,
            &pending.token,
            pending.amount,
            &pending.invoice_hash,
        )?;
        bump_instance(&env);

        PayoutClaimedEvent {
            policy_id: pending.policy_id.clone(),
            disbursement_id,
            payee: pending.payee.clone(),
            token: pending.token.clone(),
            amount: pending.amount,
            invoice_hash: pending.invoice_hash.clone(),
            journal_seq,
            journal_head,
            ledger: seq,
        }
        .publish(&env);

        Ok(pending)
    }

    /// Read a single policy's configuration and current spend counters.
    pub fn get_policy(env: Env, policy_id: Symbol) -> Result<Policy, Error> {
        load_policy(&env, &policy_id)
    }

    /// List all issued policy IDs.
    pub fn list_policy_ids(env: Env) -> Vec<Symbol> {
        env.storage()
            .instance()
            .get(&DataKey::PolicyIds)
            .unwrap_or_else(|| Vec::new(&env))
    }

    /// Read a Tier-2 disbursement record by ID.
    pub fn get_pending(env: Env, disbursement_id: u64) -> Result<PendingDisbursement, Error> {
        load_pending(&env, disbursement_id)
    }

    /// List all Tier-2 disbursement IDs (pending, claimed, and vetoed history).
    pub fn list_pending_ids(env: Env) -> Vec<u64> {
        env.storage()
            .instance()
            .get(&DataKey::PendingIds)
            .unwrap_or_else(|| Vec::new(&env))
    }

    /// Return treasury held, reserved, and available balances, policy counts, pending count, and journal head.
    pub fn get_treasury_summary(env: Env) -> Result<TreasurySummary, Error> {
        let admin = require_admin(&env)?;
        let default_token: Address = env
            .storage()
            .instance()
            .get(&DataKey::DefaultToken)
            .ok_or(Error::NotInitialized)?;

        let policy_ids: Vec<Symbol> = env
            .storage()
            .instance()
            .get(&DataKey::PolicyIds)
            .unwrap_or_else(|| Vec::new(&env));

        let mut active_policy_count = 0u32;
        let mut frozen_policy_count = 0u32;
        let mut revoked_policy_count = 0u32;
        let mut pending_count = 0u32;

        for id in policy_ids.iter() {
            if let Some(p) = env
                .storage()
                .persistent()
                .get::<DataKey, Policy>(&DataKey::Policy(id))
            {
                pending_count = pending_count.saturating_add(p.pending_count);
                if p.revoked {
                    revoked_policy_count += 1;
                } else if p.frozen {
                    frozen_policy_count += 1;
                } else {
                    active_policy_count += 1;
                }
            }
        }

        let token_client = token::Client::new(&env, &default_token);
        let held_balance = token_client.balance(&env.current_contract_address());
        let reserved_balance = get_reserved(&env, &default_token);
        let available_balance = held_balance.saturating_sub(reserved_balance);
        let total_disbursed: i128 = env
            .storage()
            .instance()
            .get(&DataKey::TotalDisbursedAll)
            .unwrap_or(0);
        let journal = Self::get_journal_head(env.clone());

        Ok(TreasurySummary {
            admin,
            default_token,
            held_balance,
            reserved_balance,
            available_balance,
            policy_count: policy_ids.len(),
            active_policy_count,
            frozen_policy_count,
            revoked_policy_count,
            pending_count,
            total_disbursed,
            journal_seq: journal.seq,
            journal_head: journal.head,
        })
    }

    /// Return the current SHA-256 disbursement journal sequence number and head hash.
    pub fn get_journal_head(env: Env) -> JournalState {
        let seq: u64 = env
            .storage()
            .instance()
            .get(&DataKey::JournalSeq)
            .unwrap_or(0);
        let head: BytesN<32> = env
            .storage()
            .instance()
            .get(&DataKey::JournalHead)
            .unwrap_or_else(|| BytesN::from_array(&env, &[0u8; 32]));
        JournalState { seq, head }
    }
}

fn require_admin(env: &Env) -> Result<Address, Error> {
    env.storage()
        .instance()
        .get(&DataKey::Admin)
        .ok_or(Error::NotInitialized)
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_BUMP_THRESHOLD, INSTANCE_BUMP_AMOUNT);
}

fn load_policy(env: &Env, policy_id: &Symbol) -> Result<Policy, Error> {
    let key = DataKey::Policy(policy_id.clone());
    let policy: Policy = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::PolicyNotFound)?;
    env.storage()
        .persistent()
        .extend_ttl(&key, PERSISTENT_BUMP_THRESHOLD, PERSISTENT_BUMP_AMOUNT);
    Ok(policy)
}

fn save_policy(env: &Env, policy: &Policy) {
    let key = DataKey::Policy(policy.policy_id.clone());
    env.storage().persistent().set(&key, policy);
    env.storage()
        .persistent()
        .extend_ttl(&key, PERSISTENT_BUMP_THRESHOLD, PERSISTENT_BUMP_AMOUNT);
}

fn load_pending(env: &Env, disbursement_id: u64) -> Result<PendingDisbursement, Error> {
    let key = DataKey::Pending(disbursement_id);
    let pending: PendingDisbursement = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::DisbursementNotFound)?;
    env.storage()
        .persistent()
        .extend_ttl(&key, PERSISTENT_BUMP_THRESHOLD, PERSISTENT_BUMP_AMOUNT);
    Ok(pending)
}

fn save_pending(env: &Env, pending: &PendingDisbursement) {
    let key = DataKey::Pending(pending.disbursement_id);
    env.storage().persistent().set(&key, pending);
    env.storage()
        .persistent()
        .extend_ttl(&key, PERSISTENT_BUMP_THRESHOLD, PERSISTENT_BUMP_AMOUNT);
}

fn get_reserved(env: &Env, token: &Address) -> i128 {
    env.storage()
        .instance()
        .get(&DataKey::Reserved(token.clone()))
        .unwrap_or(0)
}

fn add_reserved(env: &Env, token: &Address, amount: i128) -> Result<(), Error> {
    let cur = get_reserved(env, token);
    let next = cur.checked_add(amount).ok_or(Error::Overflow)?;
    env.storage()
        .instance()
        .set(&DataKey::Reserved(token.clone()), &next);
    Ok(())
}

fn sub_reserved(env: &Env, token: &Address, amount: i128) -> Result<(), Error> {
    let cur = get_reserved(env, token);
    let next = cur.checked_sub(amount).ok_or(Error::Overflow)?;
    env.storage()
        .instance()
        .set(&DataKey::Reserved(token.clone()), &next);
    Ok(())
}

fn add_total_disbursed(env: &Env, amount: i128) -> Result<(), Error> {
    let cur: i128 = env
        .storage()
        .instance()
        .get(&DataKey::TotalDisbursedAll)
        .unwrap_or(0);
    let next = cur.checked_add(amount).ok_or(Error::Overflow)?;
    env.storage()
        .instance()
        .set(&DataKey::TotalDisbursedAll, &next);
    Ok(())
}

#[allow(clippy::too_many_arguments)]
fn validate_policy(
    env: &Env,
    instant_cap: i128,
    veto_cap: i128,
    period_cap: i128,
    period_ledgers: u32,
    veto_window_ledgers: u32,
    approved_payees: &Vec<Address>,
    expires_at: u64,
) -> Result<(), Error> {
    if instant_cap <= 0
        || veto_cap <= 0
        || period_cap <= 0
        || instant_cap > veto_cap
        || veto_cap > period_cap
        || period_ledgers == 0
        || veto_window_ledgers == 0
    {
        return Err(Error::InvalidPolicy);
    }
    if approved_payees.is_empty() {
        return Err(Error::InvalidPolicy);
    }
    if expires_at > 0 && expires_at <= env.ledger().timestamp() {
        return Err(Error::InvalidPolicy);
    }
    Ok(())
}

fn validate_p256_uncompressed(pk: &BytesN<65>) -> Result<(), Error> {
    if pk.to_array()[0] != 0x04 {
        return Err(Error::InvalidPasskey);
    }
    Ok(())
}

fn execute_payout(
    env: &Env,
    policy: &mut Policy,
    payee: Address,
    amount: i128,
    invoice_hash: BytesN<32>,
    note: String,
    auth_mode: Symbol,
) -> Result<PayoutResult, Error> {
    // --- Tier 3 Hard-Block Checks ---
    if policy.revoked {
        return Err(Error::PolicyRevoked);
    }
    if policy.frozen {
        return Err(Error::PolicyFrozen);
    }

    let now_ts = env.ledger().timestamp();
    if policy.expires_at > 0 && now_ts >= policy.expires_at {
        return Err(Error::PolicyExpired);
    }

    if amount <= 0 {
        return Err(Error::InvalidAmount);
    }

    let mut payee_ok = false;
    for allowed in policy.approved_payees.iter() {
        if allowed == payee {
            payee_ok = true;
            break;
        }
    }
    if !payee_ok {
        return Err(Error::PayeeNotApproved);
    }

    if amount > policy.veto_cap {
        return Err(Error::ExceedsVetoCap);
    }

    let seq = env.ledger().sequence();
    if seq >= policy.period_start.saturating_add(policy.period_ledgers) {
        policy.period_spent = 0;
        policy.period_start = seq;
    }

    let new_period_spent = policy
        .period_spent
        .checked_add(amount)
        .ok_or(Error::Overflow)?;
    if new_period_spent > policy.period_cap {
        return Err(Error::ExceedsPeriodCap);
    }

    // Solvency check against available (held - reserved) treasury balance
    let token_client = token::Client::new(env, &policy.token);
    let contract_addr = env.current_contract_address();
    let held = token_client.balance(&contract_addr);
    let reserved = get_reserved(env, &policy.token);
    let available = held.saturating_sub(reserved);
    if available < amount {
        return Err(Error::InsufficientTreasury);
    }

    // --- Tier 1: Instant Payout (amount <= instant_cap) ---
    if amount <= policy.instant_cap {
        token_client.transfer(&contract_addr, &payee, &amount);

        policy.period_spent = new_period_spent;
        policy.total_spent = policy
            .total_spent
            .checked_add(amount)
            .ok_or(Error::Overflow)?;
        policy.tx_count = policy.tx_count.checked_add(1).ok_or(Error::Overflow)?;
        add_total_disbursed(env, amount)?;

        let (journal_seq, journal_head) = append_journal(
            env,
            0u8, // action: InstantPaid
            0u64,
            &policy.policy_id,
            &payee,
            &policy.token,
            amount,
            &invoice_hash,
        )?;
        bump_instance(env);

        InstantPaidEvent {
            policy_id: policy.policy_id.clone(),
            payee: payee.clone(),
            journal_seq,
            journal_head: journal_head.clone(),
            token: policy.token.clone(),
            amount,
            invoice_hash,
            note,
            auth_mode,
            ledger: seq,
        }
        .publish(env);

        return Ok(PayoutResult {
            tier: 1,
            disbursement_id: 0,
            unlock_ledger: seq,
            journal_seq,
            journal_head,
            policy_id: policy.policy_id.clone(),
            payee,
            token: policy.token.clone(),
            amount,
            period_spent: policy.period_spent,
            period_remaining: policy.period_cap - policy.period_spent,
        });
    }

    // --- Tier 2: Optimistic Veto-Window Queue (instant_cap < amount <= veto_cap) ---
    let disbursement_id: u64 = env
        .storage()
        .instance()
        .get(&DataKey::NextDisbursementId)
        .unwrap_or(1);
    let next_id = disbursement_id.checked_add(1).ok_or(Error::Overflow)?;
    env.storage()
        .instance()
        .set(&DataKey::NextDisbursementId, &next_id);

    let unlock_ledger = seq
        .checked_add(policy.veto_window_ledgers)
        .ok_or(Error::Overflow)?;

    let pending = PendingDisbursement {
        disbursement_id,
        policy_id: policy.policy_id.clone(),
        payee: payee.clone(),
        token: policy.token.clone(),
        amount,
        invoice_hash: invoice_hash.clone(),
        note: note.clone(),
        created_ledger: seq,
        created_period_start: policy.period_start,
        unlock_ledger,
        status: DisbursementStatus::Pending,
    };
    save_pending(env, &pending);

    let mut pending_ids: Vec<u64> = env
        .storage()
        .instance()
        .get(&DataKey::PendingIds)
        .unwrap_or_else(|| Vec::new(env));
    pending_ids.push_back(disbursement_id);
    env.storage()
        .instance()
        .set(&DataKey::PendingIds, &pending_ids);

    add_reserved(env, &policy.token, amount)?;
    policy.period_spent = new_period_spent;
    policy.pending_count = policy.pending_count.checked_add(1).ok_or(Error::Overflow)?;

    let (journal_seq, journal_head) = append_journal(
        env,
        1u8, // action: PendingQueued
        disbursement_id,
        &policy.policy_id,
        &payee,
        &policy.token,
        amount,
        &invoice_hash,
    )?;
    bump_instance(env);

    PendingQueuedEvent {
        policy_id: policy.policy_id.clone(),
        payee: payee.clone(),
        disbursement_id,
        journal_seq,
        journal_head: journal_head.clone(),
        token: policy.token.clone(),
        amount,
        invoice_hash,
        note,
        auth_mode,
        created_ledger: seq,
        unlock_ledger,
    }
    .publish(env);

    Ok(PayoutResult {
        tier: 2,
        disbursement_id,
        unlock_ledger,
        journal_seq,
        journal_head,
        policy_id: policy.policy_id.clone(),
        payee,
        token: policy.token.clone(),
        amount,
        period_spent: policy.period_spent,
        period_remaining: policy.period_cap - policy.period_spent,
    })
}

#[allow(clippy::too_many_arguments)]
fn append_journal(
    env: &Env,
    action_byte: u8,
    disbursement_id: u64,
    policy_id: &Symbol,
    payee: &Address,
    token: &Address,
    amount: i128,
    invoice_hash: &BytesN<32>,
) -> Result<(u64, BytesN<32>), Error> {
    let prev_seq: u64 = env
        .storage()
        .instance()
        .get(&DataKey::JournalSeq)
        .unwrap_or(0);
    let prev_head: BytesN<32> = env
        .storage()
        .instance()
        .get(&DataKey::JournalHead)
        .unwrap_or_else(|| BytesN::from_array(env, &[0u8; 32]));

    let new_seq = prev_seq.checked_add(1).ok_or(Error::Overflow)?;
    let ledger_seq = env.ledger().sequence();
    let timestamp = env.ledger().timestamp();

    let mut buf = Bytes::from_slice(env, JOURNAL_DOMAIN_TAG);
    buf.append(&Bytes::from_slice(env, &prev_head.to_array()));
    buf.append(&Bytes::from_slice(env, &new_seq.to_be_bytes()));
    buf.append(&Bytes::from_slice(env, &[action_byte]));
    buf.append(&Bytes::from_slice(env, &disbursement_id.to_be_bytes()));
    buf.append(&Bytes::from_slice(env, &ledger_seq.to_be_bytes()));
    buf.append(&Bytes::from_slice(env, &timestamp.to_be_bytes()));
    buf.append(&policy_id.clone().to_xdr(env));
    buf.append(&payee.clone().to_xdr(env));
    buf.append(&token.clone().to_xdr(env));
    buf.append(&Bytes::from_slice(env, &amount.to_be_bytes()));
    buf.append(&Bytes::from_slice(env, &invoice_hash.to_array()));

    let new_head: BytesN<32> = env.crypto().sha256(&buf).into();
    env.storage().instance().set(&DataKey::JournalSeq, &new_seq);
    env.storage()
        .instance()
        .set(&DataKey::JournalHead, &new_head);
    Ok((new_seq, new_head))
}

fn compute_passkey_payload_hash(
    env: &Env,
    policy_id: &Symbol,
    payee: &Address,
    amount: i128,
    invoice_hash: &BytesN<32>,
    note: &String,
    nonce: u64,
) -> Hash<32> {
    let mut buf = Bytes::from_slice(env, PASSKEY_DOMAIN_TAG);
    buf.append(&env.current_contract_address().to_xdr(env));
    buf.append(&policy_id.clone().to_xdr(env));
    buf.append(&payee.clone().to_xdr(env));
    buf.append(&Bytes::from_slice(env, &amount.to_be_bytes()));
    buf.append(&Bytes::from_slice(env, &invoice_hash.to_array()));
    buf.append(&Bytes::from_slice(env, &nonce.to_be_bytes()));
    buf.append(&note.clone().to_xdr(env));
    env.crypto().sha256(&buf)
}

fn verify_webauthn_binding(
    env: &Env,
    payload_hash: &Hash<32>,
    authenticator_data: &Bytes,
    client_data_json: &Bytes,
) -> Result<Hash<32>, Error> {
    if authenticator_data.len() < 37 || client_data_json.is_empty() {
        return Err(Error::InvalidWebAuthnData);
    }

    let flags = authenticator_data
        .get(32)
        .ok_or(Error::InvalidWebAuthnData)?;
    if (flags & 0x01) == 0 {
        return Err(Error::InvalidWebAuthnData);
    }

    let challenge_b64 = base64url_encode_32(&payload_hash.to_array());
    if !bytes_contains(client_data_json, WEBAUTHN_TYPE_GET)
        || !bytes_contains(client_data_json, &challenge_b64)
    {
        return Err(Error::InvalidWebAuthnData);
    }

    let client_data_hash: BytesN<32> = env.crypto().sha256(client_data_json).into();
    let mut signed_msg = authenticator_data.clone();
    signed_msg.append(&Bytes::from_slice(env, &client_data_hash.to_array()));
    Ok(env.crypto().sha256(&signed_msg))
}

fn base64url_encode_32(input: &[u8; 32]) -> [u8; 43] {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = [0u8; 43];
    let mut i = 0usize;
    let mut o = 0usize;
    while i < 30 {
        let b0 = input[i] as u32;
        let b1 = input[i + 1] as u32;
        let b2 = input[i + 2] as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out[o] = TABLE[((n >> 18) & 0x3f) as usize];
        out[o + 1] = TABLE[((n >> 12) & 0x3f) as usize];
        out[o + 2] = TABLE[((n >> 6) & 0x3f) as usize];
        out[o + 3] = TABLE[(n & 0x3f) as usize];
        i += 3;
        o += 4;
    }
    let b0 = input[30] as u32;
    let b1 = input[31] as u32;
    let n = (b0 << 10) | (b1 << 2);
    out[40] = TABLE[((n >> 12) & 0x3f) as usize];
    out[41] = TABLE[((n >> 6) & 0x3f) as usize];
    out[42] = TABLE[(n & 0x3f) as usize];
    out
}

fn bytes_contains(haystack: &Bytes, needle: &[u8]) -> bool {
    let h_len = haystack.len() as usize;
    let n_len = needle.len();
    if n_len == 0 || n_len > h_len {
        return false;
    }
    let mut start = 0usize;
    while start + n_len <= h_len {
        let mut matched = true;
        let mut j = 0usize;
        while j < n_len {
            if haystack.get((start + j) as u32) != Some(needle[j]) {
                matched = false;
                break;
            }
            j += 1;
        }
        if matched {
            return true;
        }
        start += 1;
    }
    false
}

#[cfg(test)]
mod test;
