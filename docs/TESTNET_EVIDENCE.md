# CrewCard — Stellar Testnet On-Chain Evidence (Phase 1)

**Date:** 18 December 2026 (NZDT)  
**Network:** Stellar Testnet (Protocol 30 / `soroban-sdk 30.0.0`, `stellar-cli 30.0.1`, `rustc 1.100.1`)  
**Status:** Testnet-only prototype (unaudited). All keys used below are throwaway Testnet identities funded via Friendbot.

---

## 1. Contract & Build Fingerprint

| Artifact | Value |
|---|---|
| **Contract ID** | `CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q` |
| **Stellar Lab** | https://lab.stellar.org/r/testnet/contract/CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q |
| **WASM SHA-256** | `a26d3760442ab82e6d7a4e7fb0f44e026643f45fcd2572626b925e8cd08a3964` |
| **Optimized WASM Size** | `30,027 bytes` (`wasm32v1-none`, `stellar contract build`) |
| **Settlement Token (Native XLM SAC)** | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |

### Testnet Demo Public Addresses (no secret keys committed)
- **Finance Admin (`cc-admin`):** `GD66JWRUCUNRQTDZB3E7PFN5FQM4ETVRJIJJXUFQ3G6WJNKRJDOPNAXV`
- **Ops Manager (`cc-ops`):** `GBA55K4MFFJ2ORDEHJCDXRP733ZHH2CWWAQRJDVGFZNHHVAMHLMRSZ2D`
- **Field Manager (`cc-field`):** `GAQJ4LHFGFKJQL4DXPNSUNA5JO2DHB7YY4WA3XGIUQPO3WBV54LNWLWA`
- **Approved Contractor (`cc-contractor`):** `GCKXCOVDJT7DKCCESCQ5FAFXFOAVHJVHCLILI3JLR3PCRWGKPLLQ7SEL`
- **Approved Local Anchor (`cc-anchor`):** `GDREB7JYV3PK4ADWU2QGO2MAN6XPMEUCA65SKHR3IH6BDAQDDZ5H5IUN`
- **Unapproved Payee (`cc-stranger`):** `GCH5G34R2XMFXCWHOZPXCWMSIXZXC2NHTM3N6MJYVBL26JAMNN4QELYT`

---

## 2. Verified Live Testnet Transactions

| # | Action | Details | Tx Hash & Explorer Link |
|---|---|---|---|
| 1 | **Upload WASM** | `crewcard.wasm` (`a26d3760...8a3964`) | [`50b2dbe4...911190`](https://stellar.expert/explorer/testnet/tx/50b2dbe4ae5ba113ad042cd00ca5f8e852338a96e199c8299a8e9204a2911190) |
| 2 | **Deploy Contract** | `CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q` | [`42b550cc...ae5dbc`](https://stellar.expert/explorer/testnet/tx/42b550cc5fc8d389ea37e4da1de49930a1a3ebb4683a9533d1d3abde46ae5dbc) |
| 3 | **`init`** | Finance admin + Native XLM SAC | [`82fd35b7...812902`](https://stellar.expert/explorer/testnet/tx/82fd35b71a10dcd2989c5c22f64f1be8c432528423610a3ba3de56acff812902) |
| 4 | **`deposit_treasury`** | Funded treasury with `500 XLM` (`5000000000` stroops) | [`aef788bb...cdf647`](https://stellar.expert/explorer/testnet/tx/aef788bb241f435194f4bc3478df88114ba6214a1ad69b2d5fcd674fbccdf647) |
| 5 | **`issue_policy` (`ops_b2b`)** | *Ops - Cross-Border Contractors*: instant `50 XLM`, veto `200 XLM`, period `500 XLM`, window `6` ledgers (~30 s) | [`12a6a575...fd01fb`](https://stellar.expert/explorer/testnet/tx/12a6a575b22a5d71e5135a39a52f5337cab800f9e80a5c072db9646718fd01fb) |
| 6 | **`issue_policy` (`field_ops`)** | *Field - Relief Disbursements*: instant `25 XLM`, veto `150 XLM`, period `400 XLM`, window `6` ledgers (~30 s) | [`9d8ce4b6...df935c`](https://stellar.expert/explorer/testnet/tx/9d8ce4b6a1d73aaa0b811a7d3163cc298c22d35475b6ce83c8a99e9604df935c) |
| 7 | **Tier 1 — Instant Payout** | `ops_b2b` paid `40 XLM` to `cc-contractor` immediately (invoice SHA-256 `358ee005...eda645`, ledger `6310310`, journal #1) | [`244217e0...8ad119`](https://stellar.expert/explorer/testnet/tx/244217e0ff20fc99c925e6fff068e91ca7ed09559a9b98d592dfd88c8d8ad119) |
| 8 | **Tier 2 — Optimistic Queue (#1)** | `ops_b2b` queued `120 XLM` to `cc-contractor` (invoice `bd395076...781847`, created ledger `6310311`, unlock `6310317`, journal #2) | [`9b3a26c1...9b9266`](https://stellar.expert/explorer/testnet/tx/9b3a26c1a6067e2eb7839e35faa8346d799587553bdc4159fe1724598c9b9266) |
| 9 | **Tier 2 — Optimistic Queue (#2)** | `field_ops` queued `90 XLM` to `cc-anchor` (invoice `27093006...22bbbb`, created ledger `6310312`, unlock `6310318`, journal #3) | [`1d11754c...81e474`](https://stellar.expert/explorer/testnet/tx/1d11754c96b20717746065b754449d9f848134cc8a5e5ceb2fbb2e5f9581e474) |
| 10 | **Tier 2 — 1-Tap Finance Veto (#2)** | `cc-admin` vetoed disbursement #2 at ledger `6310313` before unlock; `90 XLM` reservation released, **0 stroops left treasury** (journal #4) | [`c040335d...f26e84`](https://stellar.expert/explorer/testnet/tx/c040335d74e289885bfb053a8414225d312d7937cacf2427a242f52c87f26e84) |
| 11 | **Tier 2 — Optimistic Auto-Claim (#1)** | `cc-contractor` permissionlessly claimed `120 XLM` at ledger `6310322` (after unlock `6310317`, journal #5) | [`70580c28...a0b727`](https://stellar.expert/explorer/testnet/tx/70580c283d8c041f8303b47370cbfeb018ffff54f34a8e952df8751c42a0b727) |

---

## 3. Verified Tier 3 Hard-Block On-Chain Simulations (`--send=no`)

- **Unapproved Payee (`cc-stranger`, `10 XLM`):**
  `error: transaction simulation failed: HostError: Error(Contract, #10)` (`Error::PayeeNotApproved`)
- **Exceeds Hard Veto Cap (`cc-contractor`, `250 XLM > 200 XLM`):**
  `error: transaction simulation failed: HostError: Error(Contract, #11)` (`Error::ExceedsVetoCap`)

---

## 4. Final On-Chain State (`get_treasury_summary` & `get_journal_head`)

- **Held Balance:** `340 XLM` (`3400000000` stroops = `500 - 40 - 120`; vetoed `90 XLM` never left)
- **Reserved Balance:** `0`
- **Available Balance:** `340 XLM` (`3400000000` stroops)
- **Total Disbursed:** `160 XLM` (`1600000000` stroops)
- **Active Policies:** `2` (`ops_b2b`, `field_ops`)
- **Journal Sequence:** `5`
- **Journal Head (SHA-256):** `0dddcaf696c0cb204c16d663cdf242b9fc2bca90b5bf51d9d20dd8ecc936a4f0`

---

## 5. Live Browser-to-Testnet `secp256r1` Passkey Proofs (Fix Pass A · 20 Dec 2026, NZDT)

Produced by a headless Playwright run of the built web app (`web/dist`) in **Live Stellar Testnet** mode against real Stellar Testnet RPC (`https://soroban-testnet.stellar.org`). Each session generated ephemeral Ed25519 accounts (Friendbot-funded) and a real browser Web Crypto P-256 key in memory; no keys are committed. The browser computed the domain-separated payload hash (cross-checked against the contract's `preview_passkey_payload_hash`), signed it with low-S normalization, and submitted `request_payout_passkey`. All hashes below were re-checked on Horizon Testnet as `successful: true`; decoding the Tier 1 envelope shows the invoked function is `request_payout_passkey`.

### Desktop run (1280×720) — session contract `CCXWUQWNY5U6XNVIS2PVLLGGBJHMHUY6SALSHG77UKM6T7NGUEYAXVMN`
P-256 public key on policies (uncompressed): `04f34e80b82585aae4173b2cdcb7466734259173485cd18a64dbf5710bf990f2974fe06021500e34cc497ec4df298540a08e9f0b0d857096832617d793f4658a99`

| Step | Call | Ledger | Tx |
|---|---|---|---|
| 1 | Deploy fresh instance (WASM `a26d3760…8a3964`) | 6348121 | [`ff7d1807…3bfa`](https://stellar.expert/explorer/testnet/tx/ff7d1807f9b62558c76608aeb46066e565c9ce11d8d02721e5cc934b9d623bfa) |
| 2 | `init` | 6348122 | [`ced407ac…a1b1`](https://stellar.expert/explorer/testnet/tx/ced407ac9485b5b9f01add2bf0f1c7c9a4ac4498b2af0426a3d3c71b00a9a1b1) |
| 3 | `deposit_treasury` 500 XLM | 6348123 | [`c502982b…e1ea`](https://stellar.expert/explorer/testnet/tx/c502982b36c85edea33ecafbe5eeaa30d98c47108fba6329cfdc8a4c40a1e1ea) |
| 4 | `issue_policy` ops_b2b (P-256 key) | 6348124 | [`4ab0d2e5…c48`](https://stellar.expert/explorer/testnet/tx/4ab0d2e50c7e38b26d01f72a19949284153c23aef36dbec3cc146b20b1ac8c48) |
| 5 | `issue_policy` field_ops (P-256 key) | 6348125 | [`24ac6b9f…1659`](https://stellar.expert/explorer/testnet/tx/24ac6b9f1de72cead66e7c144a7b112e5642386eb565eceb764d3ffb91521659) |
| 6 | Tier 1 · `request_payout_passkey` 40 XLM (secp256r1) | 6348126 | [`189e7fa7…8bee3b`](https://stellar.expert/explorer/testnet/tx/189e7fa7f58a43e1f481fd585d3f02d016b07e8d04d25bbbb4938cb19b8bee3b) |
| 7 | Tier 2 · `request_payout_passkey` 90 XLM → queued #1 (secp256r1) | 6348127 | [`3b46a82a…46847e`](https://stellar.expert/explorer/testnet/tx/3b46a82a999f1ff95162fe8858cf9c9e504edface97bb9a39f5b43018b46847e) |
| 8 | Tier 2 · `veto_payout` #1 (0 stroops left treasury) | 6348128 | [`56c12acd…f44cf`](https://stellar.expert/explorer/testnet/tx/56c12acdd9e55d15f4d48af3e37ddf14324e29e28833c197d972d7e5a71f44cf) |
| 9 | Tier 2 · `request_payout_passkey` 120 XLM → queued #2 (secp256r1) | 6348129 | [`25f228f6…b6a32d`](https://stellar.expert/explorer/testnet/tx/25f228f6df496dfeedd043e92b8945d2f6f5e3da2a5a9163219a9fc93eb6a32d) |
| 10 | Tier 2 · `claim_payout` #2 after unlock ledger 6348135 | 6348136 | [`e2ae2643…5277cf`](https://stellar.expert/explorer/testnet/tx/e2ae2643d49e5f177293a031f1aac7f785d09c9dde35001f337b69ac8a5277cf) |
| 11 | `set_frozen` ops_b2b | 6348138 | [`79d3ba5e…663c`](https://stellar.expert/explorer/testnet/tx/79d3ba5e841a6b1a5223eeb309f6ae55bca70264b76d6450e62a24331207663c) |

Tier 3 via live RPC `simulateTransaction`: unapproved payee → `HostError: Error(Contract, #10) · PayeeNotApproved`; 250 XLM → `HostError: Error(Contract, #11) · ExceedsVetoCap`.
Final live state (RPC read): held 340 XLM, reserved 0, disbursed 160 XLM, journal #5, #1 Vetoed, #2 Claimed.

### Mobile run (390×844) — session contract `CAJF54CI4OH46XHFVLQNC4M54LI2FOUF7RPRU4PGTSJYAM7LN3YIWSN2`

| Step | Call | Ledger | Tx |
|---|---|---|---|
| 1 | Deploy fresh instance | 6348070 | [`8055b0dd…0769`](https://stellar.expert/explorer/testnet/tx/8055b0dde7dace883cabcf8803663ca6669f0d88fb9cc072ffb73506a1420769) |
| 2 | `init` | 6348071 | [`730925fd…5207`](https://stellar.expert/explorer/testnet/tx/730925fdc683846d440434b6bc8fc5a3c95444a02127edc20e17d0562ffb5207) |
| 3 | `deposit_treasury` 500 XLM | 6348072 | [`7a6f6c09…2c71`](https://stellar.expert/explorer/testnet/tx/7a6f6c0964d35a8c626187d94dfefcfb2fcd6d1e956ca78a2d12195b574f2c71) |
| 4 | `issue_policy` ops_b2b (P-256 key) | 6348073 | [`4ef7f147…b016`](https://stellar.expert/explorer/testnet/tx/4ef7f147029177e801b4b3967749daaf874266a25ad732f81d3d5f90cb7eb016) |
| 5 | `issue_policy` field_ops (P-256 key) | 6348074 | [`561c9a66…b206`](https://stellar.expert/explorer/testnet/tx/561c9a668a1f18f6929cebd4ab57fd84bbe331daa19b7b8421385cfe4050b206) |
| 6 | Tier 1 · `request_payout_passkey` 40 XLM (secp256r1) | 6348075 | [`4be2851b…a21643`](https://stellar.expert/explorer/testnet/tx/4be2851ba55cb6d8f85f04008e767238ae78dd391e7ba69ba5bc201286a21643) |
| 7 | Tier 2 · `request_payout_passkey` 90 XLM → queued #1 (secp256r1) | 6348076 | [`be86cc78…7810d`](https://stellar.expert/explorer/testnet/tx/be86cc78aa6d0b8e590238324f80975047a474225986fe1c986fa7d51757810d) |
| 8 | Tier 2 · `veto_payout` #1 | 6348077 | [`cc313a25…db0f89`](https://stellar.expert/explorer/testnet/tx/cc313a25d791bdb16c72fc16338ecec265b29f597fc06621b9dec78663db0f89) |
| 9 | Tier 2 · `request_payout_passkey` 120 XLM → queued #2 (secp256r1) | 6348078 | [`8e4a2813…c278`](https://stellar.expert/explorer/testnet/tx/8e4a281338d8ccae331fce556de348c18a6564f28423af02717c53f95746c278) |
| 10 | Tier 2 · `claim_payout` #2 | 6348086 | [`495df6de…3a140`](https://stellar.expert/explorer/testnet/tx/495df6defbfbc9d806c0b6c6b4def91c8cf4cc8d455ea6dd4bd69e0b2673a140) |
| 11 | `set_frozen` ops_b2b | 6348089 | [`3c6d5042…dc30`](https://stellar.expert/explorer/testnet/tx/3c6d504251825ccecb3533b7e46974e2a41ffb1c0ae03d08a5592a8b331cdc30) |

Both runs: 0 console errors, 0 page errors, 0 horizontal overflow.

**Honest scope:** these are real browser-generated P-256 keys (Web Crypto), labelled `Browser P-256 Key (secp256r1)` in the UI. They are not OS/platform WebAuthn authenticator prompts; the WebAuthn assertion path remains covered by the Rust test `test_tier1_passkey_webauthn_full_assertion`.
