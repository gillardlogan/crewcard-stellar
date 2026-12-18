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
