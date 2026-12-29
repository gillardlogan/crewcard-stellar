# CrewCard — 3-Tier Optimistic Spend Governance

**B2B contractor payouts on Stellar that don't wait on Finance — and can't drain the treasury.**

CrewCard is built for **human finance and ops teams** paying wallet-native B2B contractors, agencies, and local field suppliers. An ops or field lead signs a payout with a delegated key or a **P-256 (passkey-compatible) browser key**, verified on-chain by Stellar Protocol 30's `secp256r1_verify` host function, and binds it to a SHA-256 invoice commitment. The Soroban treasury contract routes every payout into one of three tiers:

- **Tier 1 · Instant** — small routine payouts settle immediately. Nobody has to wake Finance.
- **Tier 2 · Optimistic Veto Window** — larger payouts are escrowed on-chain for a short countdown. If Finance stays silent, anyone can claim the payout for the contractor. If something looks wrong, Finance taps **Veto** once and the payout is cancelled **before any XLM leaves the treasury**.
- **Tier 3 · Hard Block** — unapproved payees, amounts above the hard cap, exhausted period budgets, and frozen or revoked policies are rejected atomically on-chain.

![CrewCard cover](docs/img/cover.png)

- **Repository:** https://github.com/gillardlogan/crewcard-stellar
- **Live demo (GitHub Pages):** https://gillardlogan.github.io/crewcard-stellar/
- **Narrated demo video:** [`docs/crewcard-demo.mp4`](docs/crewcard-demo.mp4) · **Transcript:** [`docs/VIDEO_TRANSCRIPT.md`](docs/VIDEO_TRANSCRIPT.md)

> **Stellar Testnet only.** This is an unaudited hackathon prototype. It makes no mainnet claims.

---

## How to run

### Prerequisites

- **Rust:** pinned by `rust-toolchain.toml` (`rustc 1.100.1`, `rustfmt`, `wasm32v1-none` target) with `soroban-sdk = "30.0.0"`
- **Stellar CLI:** `30.x` (only needed if rebuilding/redeploying the WASM contract)
- **Node.js:** `24.x` (with `npm`)

### Environment variables

None required. The web app connects directly to public Stellar Testnet endpoints (`https://soroban-testnet.stellar.org` and `https://friendbot.stellar.org`) with ephemeral browser-generated Testnet accounts and browser P-256 keys. No secrets or `.env` files are needed.

### Start the demo (one command)

```bash
npm --prefix web ci && npm --prefix web run dev
```

Then open the local Vite URL printed in the terminal (default `http://localhost:5173/`). Click **Launch Live Testnet Session** to deploy a fresh CrewCard instance on Stellar Testnet, or switch to **Local Simulation (No Chain Calls)** to test offline.

### Run all tests and checks

```bash
# Contract (16 Rust tests + formatting)
cargo fmt --all -- --check
cargo test --locked

# Web app (24 unit tests + production Vite build)
npm --prefix web test
npm --prefix web run build

# Secret scan
bash scripts/secret-scan.sh
```

To build a reproducible contract WASM:

```bash
stellar contract build
sha256sum target/wasm32v1-none/release/crewcard.wasm
```

---

## The problem, and what the evidence says

Crypto-native finance and ops teams that pay contractors from a shared treasury face a trade-off:

1. **Multisig on every payout is slow.** Routine invoices sit until enough signers across time zones come online.
2. **A hot wallet for routine payouts is fast but dangerous.** One leaked key can drain it.
3. **Plain spending-limit vaults cap the damage, but every allowed payment is final.** Once a compromised or mistaken delegate pays within its limit, the money is gone.

### Evidence summary (dated, checked sources)

| Finding | Status | Source |
|---|---|---|
| Wallet and private-key compromises caused **$981.8M of losses across 142 incidents** in 2026, the #2 loss category. | Verified | [CertiK Hack3D: 2026 Report](https://www.certik.com/certik-report/hack3d/certik-hack3d-2026-report) (15 Dec 2026) |
| Crypto theft reached a record **$10B in 2026**, with 350+ incidents targeting crypto services. | Verified | [Chainalysis 2027 Crypto Crime Report](https://www.chainalysis.com/blog/2027-crypto-crime-report-stolen-funds/) (17 Dec 2026) |
| DAOs separate treasury multisigs from program-level operational spending to keep execution moving. Signer delays stall routine payments. | Verified (policy) / Inferred (frequency) | [Scroll DAO Multisig Management Policy RFC](https://forum.scroll.io/t/rfc-scroll-dao-multisig-management-policy/1396) (4 Feb 2026) |
| B2B stablecoin payments are the largest usage category, annualizing at **$36B** (Feb 2025 run rate), led by cross-border vendor and supplier settlement. | Verified | [Artemis, Castle Island & Dragonfly — *Stablecoin Payments from the Ground Up*](https://castleisland.vc/wp-content/uploads/2025/06/artemis-stablecoin-payments-from-the-ground-up-2025.pdf) (May 2025) |
| Direct stablecoin acceptance at top-50 merchants is only **4% US / 8% EU / 12% LatAm**, and crypto card spend (about $1.3B/month, 96% on Visa) already covers SaaS and retail purchases. | Verified — **why CrewCard targets wallet-to-wallet B2B payouts, not card swipes** | [Flagship Advisory Partners](https://insights.flagshipadvisorypartners.com/6-and-counting-the-state-of-stablecoin-merchant-acceptance) (20 Apr 2026); [Sumcap, State of Crypto Cards](https://www.sumcap.xyz/blog/state-of-crypto-cards) (19 Oct 2026) |

### How it differs from a plain spending-limit vault

Spending limits, allow-lists and freeze switches are common. CrewCard's difference is the **time dimension**: payouts between the instant cap and the hard cap are not final when they are requested. They sit in an on-chain escrow with a Finance veto window. That gives Finance a last chance to stop a bad payout without making signers approve every routine payment, and without leaving a hot wallet exposed. Every request, veto and claim is bound to an invoice hash and appended to a SHA-256 journal chain.

| Approach | Routine payout waits for approvers? | Can a bad payout be stopped after it is requested? | Damage if a delegate key leaks |
|---|---|---|---|
| Multisig on every payout | Yes — every payment waits for the signer threshold | Only before the threshold signs | Low, at the cost of slow ops |
| Hot wallet for routine payouts | No | No — once broadcast, it is final | Entire hot wallet balance |
| Plain spending-limit vault (incl. many agent spend guards) | No, within the limit | No — an allowed payment is final when made | Capped by the limit, but already-paid funds are gone |
| **CrewCard** | Tier 1: no. Tier 2: no approval needed, only silence during the window | **Tier 2: yes** — Finance can veto while funds are escrowed, before any XLM leaves | Capped by tier limits, and Tier 2 payouts stay vetoable during the window; Tier 3 refuses anything above the hard cap |

### Interactive verification and audit tools

- **Receipt / PO SHA-256 Anchoring.** Drop any PDF, image, JSON or text file — or pick one of three field-contractor presets (e.g. *Concrete Delivery #PO-4418*) — and the browser computes its SHA-256 locally via `crypto.subtle.digest`. That exact 32-byte digest becomes `invoice_hash` in `request_payout_passkey`, without uploading the file anywhere.
- **Try to Break CrewCard.** Five adversarial payouts, run one at a time or with **Run All 5 Attacks**: forged P-256 signature (Soroban host `secp256r1_verify` trap, `Error(Crypto, InvalidInput)`), replay of a spent nonce (`#17 InvalidNonce`), unapproved payee (`#10 PayeeNotApproved`), 250 XLM over the veto cap (`#11 ExceedsVetoCap`), and a payout while the policy is frozen (`#5 PolicyFrozen`, with real on-chain `set_frozen(true)` and `set_frozen(false)` transactions). Each card shows the observed error, whether the treasury changed, and where the refusal was evaluated. Works in Live Stellar Testnet mode (via Soroban RPC `simulateTransaction`) and, as a labelled mirror, in Local Simulation.
- **Client-side Journal Hash-Chain Verifier.** Click **Verify On-Chain Audit Hash** to pull `get_journal_head`, `get_journal_seq` and the session contract's Soroban events, recompute the exact SHA-256 hash chain in the browser, and compare it byte-for-byte with Soroban's stored `journal_head`.
- **Finance Audit Pack Export.** Download a reconciliation CSV (`crewcard-reconciliation.csv`) or a self-contained JSON proof bundle (`crewcard-audit-pack.json`) containing the contract ID, anchored receipt hashes, transaction hashes, attack results, and chain verification.

---

## Architecture

```mermaid
flowchart LR
  OPS[Ops / Field Lead<br/>P-256 Browser Key or Delegate Key] -->|request_payout_passkey<br/>+ SHA-256 invoice_hash| CC[CrewCard Soroban Contract<br/>Protocol 30 · secp256r1_verify]
  CC -- "Tier 1: amount ≤ instant_cap" --> PAY1[Instant SAC Transfer<br/>to Approved Contractor]
  CC -- "Tier 2: instant_cap < amount ≤ veto_cap" --> ESC[PendingDisbursement<br/>reserved until unlock_ledger]
  CC -- "Tier 3: > veto_cap, unapproved payee,<br/>period cap, frozen…" --> REJ[Atomic rejection<br/>typed contract error]
  ESC -- "Finance taps veto_payout<br/>before unlock_ledger" --> VETO[Cancelled · 0 XLM leaves<br/>reservation released]
  ESC -- "Window elapses with silence<br/>anyone calls claim_payout" --> PAY2[Optimistic SAC Transfer<br/>to Approved Contractor]
  CC --> JRN[SHA-256 Journal Chain<br/>every request, veto & claim]
```

### Contract tiers & rules (`contracts/crewcard/src/lib.rs`)

| Tier | Condition | On-chain outcome | Next step |
|---|---|---|---|
| **Tier 1 · Instant** | `amount ≤ instant_cap`, approved payee, within rolling period budget, policy active | SAC transfer to payee immediately; `period_spent` increases; `instant_paid` event | Done |
| **Tier 2 · Optimistic Veto Window** | `instant_cap < amount ≤ veto_cap` | Amount reserved in a `PendingDisbursement` (`unlock_ledger = now + veto_window_ledgers`); `reserved_total` and `period_spent` increase; `pending_queued` event | **Finance:** `veto_payout` while `ledger < unlock_ledger`. **Anyone:** `claim_payout` once `ledger ≥ unlock_ledger` |
| **Tier 3 · Hard Block** | `amount > veto_cap`, payee not approved, period cap exceeded, frozen, revoked, expired, `amount ≤ 0`, or available balance (held − reserved) too low | Rejected atomically with `ExceedsVetoCap` (#11), `PayeeNotApproved` (#10), `ExceedsPeriodCap` (#12), `PolicyFrozen` (#5), `PolicyRevoked` (#6), `PolicyExpired` (#7), or `InsufficientTreasury` (#13) | 0 XLM moves |

P-256 payouts verify a real `secp256r1` signature over a domain-separated payload that binds the contract, policy, payee, amount, invoice hash, note and a replay-proof nonce. The contract supports both direct P-256 (passkey-compatible) signatures and WebAuthn assertion payloads (the browser app uses direct browser P-256 keys; the WebAuthn assertion path is covered by Rust unit test `test_tier1_passkey_webauthn_full_assertion`).

---

## Live Stellar Testnet proof

Full transaction log and account addresses are in [`docs/TESTNET_EVIDENCE.md`](docs/TESTNET_EVIDENCE.md).

| Field | Value |
|---|---|
| Network | Stellar Testnet (`Test SDF Network ; September 2015`, Protocol 30) |
| Contract ID | [`CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q`](https://lab.stellar.org/r/testnet/contract/CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q) |
| WASM SHA-256 | `a26d3760442ab82e6d7a4e7fb0f44e026643f45fcd2572626b925e8cd08a3964` (30,027 bytes) |
| Native XLM SAC | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |

| # | Action | Outcome | Stellar Expert |
|---|---|---|---|
| 1 | Upload WASM | `a26d3760…8a3964` | [50b2dbe4…911190](https://stellar.expert/explorer/testnet/tx/50b2dbe4ae5ba113ad042cd00ca5f8e852338a96e199c8299a8e9204a2911190) |
| 2 | Deploy contract | `CAJCJC…ZFCZ4Q` | [42b550cc…ae5dbc](https://stellar.expert/explorer/testnet/tx/42b550cc5fc8d389ea37e4da1de49930a1a3ebb4683a9533d1d3abde46ae5dbc) |
| 3 | `init` | Finance admin + native XLM SAC | [82fd35b7…812902](https://stellar.expert/explorer/testnet/tx/82fd35b71a10dcd2989c5c22f64f1be8c432528423610a3ba3de56acff812902) |
| 4 | `deposit_treasury` | 500 XLM funded | [aef788bb…cdf647](https://stellar.expert/explorer/testnet/tx/aef788bb241f435194f4bc3478df88114ba6214a1ad69b2d5fcd674fbccdf647) |
| 5 | `issue_policy` `ops_b2b` | Instant 50 / Veto 200 / Period 500 XLM, 6-ledger window | [12a6a575…fd01fb](https://stellar.expert/explorer/testnet/tx/12a6a575b22a5d71e5135a39a52f5337cab800f9e80a5c072db9646718fd01fb) |
| 6 | `issue_policy` `field_ops` | Instant 25 / Veto 150 / Period 400 XLM, 6-ledger window | [9d8ce4b6…df935c](https://stellar.expert/explorer/testnet/tx/9d8ce4b6a1d73aaa0b811a7d3163cc298c22d35475b6ce83c8a99e9604df935c) |
| 7 | **Tier 1** instant payout | 40 XLM to contractor, settled immediately | [244217e0…8ad119](https://stellar.expert/explorer/testnet/tx/244217e0ff20fc99c925e6fff068e91ca7ed09559a9b98d592dfd88c8d8ad119) |
| 8 | **Tier 2** queue #1 | 120 XLM escrowed, unlock ledger 6,310,317 | [9b3a26c1…9b9266](https://stellar.expert/explorer/testnet/tx/9b3a26c1a6067e2eb7839e35faa8346d799587553bdc4159fe1724598c9b9266) |
| 9 | **Tier 2** queue #2 | 90 XLM escrowed, unlock ledger 6,310,318 | [1d11754c…81e474](https://stellar.expert/explorer/testnet/tx/1d11754c96b20717746065b754449d9f848134cc8a5e5ceb2fbb2e5f9581e474) |
| 10 | **Tier 2** Finance veto #2 | Cancelled at ledger 6,310,313; 0 XLM left the treasury | [c040335d…f26e84](https://stellar.expert/explorer/testnet/tx/c040335d74e289885bfb053a8414225d312d7937cacf2427a242f52c87f26e84) |
| 11 | **Tier 2** optimistic claim #1 | Contractor claimed 120 XLM at ledger 6,310,322 | [70580c28…a0b727](https://stellar.expert/explorer/testnet/tx/70580c283d8c041f8303b47370cbfeb018ffff54f34a8e952df8751c42a0b727) |

**Tier 3 hard blocks (simulation against the live contract):** unapproved payee → `Error(Contract, #10)` (`PayeeNotApproved`); 250 XLM above 200 XLM veto cap → `Error(Contract, #11)` (`ExceedsVetoCap`). Final on-chain summary: **340 XLM held**, **0 XLM reserved**, **160 XLM disbursed**, **journal #5**, head `0dddcaf696c0cb204c16d663cdf242b9fc2bca90b5bf51d9d20dd8ecc936a4f0`.

**On-chain P-256 (`secp256r1_verify`) proofs from the browser app:** **Live Stellar Testnet** mode creates ephemeral Friendbot-funded Testnet accounts and a real browser **P-256 (secp256r1)** key, then deploys a fresh CrewCard instance from the verified WASM `a26d3760…8a3964` with that P-256 public key configured on `ops_b2b` and `field_ops`. Every payout signs a real low-S P-256 signature and submits `request_payout_passkey`, verified on-chain by Soroban's `secp256r1_verify` host function:

| Browser session (headless Playwright, real Testnet) | Session contract | Tier 1 `request_payout_passkey` (40 XLM) | Tier 2 queue 90 XLM → `veto_payout` | Tier 2 queue 120 XLM → `claim_payout` |
|---|---|---|---|---|
| Desktop 1280×720 | [`CCXW…XVMN`](https://stellar.expert/explorer/testnet/contract/CCXWUQWNY5U6XNVIS2PVLLGGBJHMHUY6SALSHG77UKM6T7NGUEYAXVMN) | [`189e7fa7…8bee3b`](https://stellar.expert/explorer/testnet/tx/189e7fa7f58a43e1f481fd585d3f02d016b07e8d04d25bbbb4938cb19b8bee3b) | [`3b46a82a…46847e`](https://stellar.expert/explorer/testnet/tx/3b46a82a999f1ff95162fe8858cf9c9e504edface97bb9a39f5b43018b46847e) → [`56c12acd…f44cf`](https://stellar.expert/explorer/testnet/tx/56c12acdd9e55d15f4d48af3e37ddf14324e29e28833c197d972d7e5a71f44cf) | [`25f228f6…b6a32d`](https://stellar.expert/explorer/testnet/tx/25f228f6df496dfeedd043e92b8945d2f6f5e3da2a5a9163219a9fc93eb6a32d) → [`e2ae2643…5277cf`](https://stellar.expert/explorer/testnet/tx/e2ae2643d49e5f177293a031f1aac7f785d09c9dde35001f337b69ac8a5277cf) |
| Mobile 390×844 | [`CAJF…WSN2`](https://stellar.expert/explorer/testnet/contract/CAJF54CI4OH46XHFVLQNC4M54LI2FOUF7RPRU4PGTSJYAM7LN3YIWSN2) | [`4be2851b…a21643`](https://stellar.expert/explorer/testnet/tx/4be2851ba55cb6d8f85f04008e767238ae78dd391e7ba69ba5bc201286a21643) | `be86cc78…57810d` → [`cc313a25…db0f89`](https://stellar.expert/explorer/testnet/tx/cc313a25d791bdb16c72fc16338ecec265b29f597fc06621b9dec78663db0f89) | `8e4a2813…46c278` → [`495df6de…73a140`](https://stellar.expert/explorer/testnet/tx/495df6defbfbc9d806c0b6c6b4def91c8cf4cc8d455ea6dd4bd69e0b2673a140) |

In both runs Tier 3 presets were refused by live Soroban RPC `simulateTransaction` against the session contract with `Error(Contract, #10) PayeeNotApproved` and `#11 ExceedsVetoCap`; final session state was 340 XLM held, 160 XLM disbursed, journal #5 — with 0 console errors, 0 page errors and 0 horizontal overflow. Full list in [`docs/TESTNET_EVIDENCE.md`](docs/TESTNET_EVIDENCE.md).

---

## Demo video

![CrewCard demo preview](docs/crewcard-demo.gif)

- **Full narrated video:** [`docs/crewcard-demo.mp4`](docs/crewcard-demo.mp4) (`1280×720`, `30 fps`, `101.00s`, `6.55 MB`, mastered to `−14.0 LUFS` / `−1.0 dBTP`) — real Stellar Testnet session showing PO-4418 receipt SHA-256 anchoring, Tier 1 instant settlement (with sped-up confirmation honestly labelled), Tier 2 1-tap Finance veto, Tier 2 6-ledger veto-window countdown to unlock and auto-claim, Tier 3 hard block via Soroban RPC simulation, the 5-attack challenge (`5 / 5 blocked`), and the browser SHA-256 journal verifier with reconciliation CSV / JSON export.
- **Preview GIF:** [`docs/crewcard-demo.gif`](docs/crewcard-demo.gif) (`640×360`, `4 fps`, `5.51 MB`).
- **Timestamped transcript:** [`docs/VIDEO_TRANSCRIPT.md`](docs/VIDEO_TRANSCRIPT.md).

---

## Screenshots

| Live Stellar Testnet workspace (500 XLM initial session) | Live Stellar Testnet workspace (after payouts, 340 XLM held) |
|---|---|
| ![Live Stellar Testnet workspace — fresh 500 XLM session](docs/screenshots/desktop-hero.png) | ![Live Stellar Testnet workspace — after payouts](docs/screenshots/desktop-sandbox.png) |

| Live Stellar Testnet proof | Finance Audit Pack (reconciliation CSV & SHA-256 verifier) |
|---|---|
| ![Live Stellar Testnet proof panel](docs/screenshots/desktop-testnet.png) | ![Finance Audit Pack — SHA-256 journal verifier and reconciliation CSV](docs/screenshots/desktop-audit.png) |

| Try to Break CrewCard (5-attack challenge) | Mobile 390 px workspace |
|---|---|
| ![Try to Break CrewCard — 5 of 5 attacks blocked](docs/screenshots/desktop-attacks.png) | ![Mobile 390 px Live Stellar Testnet workspace](docs/screenshots/mobile-390.png) |

---

## Disclosures

- **Testnet only.** CrewCard runs on Stellar Testnet with throwaway Friendbot-funded identities. It is unaudited and not intended for real funds.
- **Signing scope.** CrewCard verifies **P-256 (passkey-compatible) browser-key signatures** on-chain with Soroban's `secp256r1_verify` host function. It does **not** use OS biometric WebAuthn prompts or a `__check_auth` custom smart account.
- **Live vs. simulation.** **Live Stellar Testnet** mode sends real Soroban RPC transactions from the browser (deploy, init, deposit, policies with a P-256 key, `request_payout_passkey`, `veto_payout`, `claim_payout`, `set_frozen`) and links each one to Stellar Expert. Tier 3 hard-block presets and the five adversarial attacks are evaluated by live Soroban RPC `simulateTransaction` against the session contract and are labelled that way in the UI. **Local Simulation (No Chain Calls)** is the deterministic offline TypeScript mirror, labelled as a simulation in its tab, heading, notes and journal.
- **AI assistance.** This project was designed, built, tested and documented with the help of an AI coding assistant (Grok Bot), directed and reviewed by Logan Gillard.
- **License:** Apache-2.0.
