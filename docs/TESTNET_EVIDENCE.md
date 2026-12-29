# CrewCard — Stellar Testnet On-Chain Evidence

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
| 10 | **Tier 2 — 1-Tap Finance Veto (#2)** | `cc-admin` vetoed disbursement #2 at ledger `6310313` before unlock; `90 XLM` reservation released, **0 XLM left treasury** (journal #4) | [`c040335d...f26e84`](https://stellar.expert/explorer/testnet/tx/c040335d74e289885bfb053a8414225d312d7937cacf2427a242f52c87f26e84) |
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

## 5. Live Browser-to-Testnet `secp256r1` Proofs (20 Dec 2026, NZDT)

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
| 8 | Tier 2 · `veto_payout` #1 (0 XLM left treasury) | 6348128 | [`56c12acd…f44cf`](https://stellar.expert/explorer/testnet/tx/56c12acdd9e55d15f4d48af3e37ddf14324e29e28833c197d972d7e5a71f44cf) |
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


## 6. Receipt Anchoring, Adversarial Challenge, and Journal Verifier (21 Dec 2026, NZDT)

Produced by headless Playwright runs of the built web app (web/dist) in **Live Stellar Testnet** mode at 1280×720 and 390×844, around 09:19–09:23 NZDT. Each run: launch live session → anchor the sample receipt *Concrete Delivery #PO-4418* → Tier 1 payout with that receipt hash → Tier 2 queue → veto → Tier 2 queue → auto-claim → **Run All 5 Attacks** → **Verify On-Chain Audit Hash** → export CSV and JSON.

### Session contracts (fresh instances of the unchanged WASM a26d3760…8a3964)

| Run | Session contract |
|---|---|
| Desktop 1280×720 | [CAV6YEVDDZEN3R363DKSYRDPWQC3HZCFDBWEE4JAM7XOL4ROSNXIEFYA](https://stellar.expert/explorer/testnet/contract/CAV6YEVDDZEN3R363DKSYRDPWQC3HZCFDBWEE4JAM7XOL4ROSNXIEFYA) |
| Mobile 390×844 | [CAJQWVJAI3F6ULNBTGTVOHK4X35MIYBPVQQ2LKGVEJUTS6FBDPGXHXXK](https://stellar.expert/explorer/testnet/contract/CAJQWVJAI3F6ULNBTGTVOHK4X35MIYBPVQQ2LKGVEJUTS6FBDPGXHXXK) |

### Receipt anchoring

The sample document PO-4418-concrete-delivery.txt (171 bytes) hashes in the browser to 73104e64259b47d9028f5e673be75e6d57227d2465c11067d5e388cc5eed72ff. The Tier 1 banner showed exactly that value as invoice_hash, and the exported CSV lists the same receipt SHA-256 against the Tier 1 transaction. Anyone can recompute it from the preset text in web/src/audit.ts.

### Desktop run transactions

| Action | Ledger | Transaction |
|---|---|---|
| Deploy fresh CrewCard instance | 6,354,888 | [8abac4fd…df0fea](https://stellar.expert/explorer/testnet/tx/8abac4fd89de8cea43cd5c0621b514da72c000a7aef50eb51f2f58353adf0fea) |
| init | 6,354,889 | [983501e0…494b57](https://stellar.expert/explorer/testnet/tx/983501e0b056f25a3dc41fdf26e4d1bdbcab11295130f0500516c02181494b57) |
| deposit_treasury 500 XLM | 6,354,890 | [5b0f85b4…4d1fba](https://stellar.expert/explorer/testnet/tx/5b0f85b4c8ab2340c14f3eb8a190ff39f5542677f211d42989d400859e4d1fba) |
| issue_policy ops_b2b (P-256 key) | 6,354,891 | [6b1d414d…a8b150](https://stellar.expert/explorer/testnet/tx/6b1d414d62e1708a367e1781ddb12df7fac2a06fac66fbaa3a84b0f279a8b150) |
| issue_policy field_ops (P-256 key) | 6,354,892 | [147d37da…3810f1](https://stellar.expert/explorer/testnet/tx/147d37dad6b1d403903901ba7c86054a4e768cdcd388146ac02d43f0293810f1) |
| Tier 1 · request_payout_passkey 40 XLM, invoice_hash = SHA-256 of Concrete Delivery #PO-4418 | 6,354,893 | [5bfc108d…9c192f](https://stellar.expert/explorer/testnet/tx/5bfc108da3b1f61e3f9012ac76ef689fee9af0db8f1b0d229e50a452539c192f) |
| Tier 2 · request_payout_passkey 90 XLM → queued #1 | 6,354,894 | [9a32aeaf…a98b44](https://stellar.expert/explorer/testnet/tx/9a32aeaf0e07f778750d37ac06a2cfbb023c66e7a53093e6c67e968dcca98b44) |
| Tier 2 · veto_payout #1 | 6,354,895 | [def2e089…7f5062](https://stellar.expert/explorer/testnet/tx/def2e08986e06a4be825b6d4a9a4bb5a0325f7e357950c62337430a3da7f5062) |
| Tier 2 · request_payout_passkey 120 XLM → queued #2 | 6,354,896 | [617e7679…8fadb0](https://stellar.expert/explorer/testnet/tx/617e7679bb52388df8ba5f81f9340dadb53fb7ab1a94586f603a5f55688fadb0) |
| Tier 2 · claim_payout #2 | 6,354,904 | [902321b3…c40c51](https://stellar.expert/explorer/testnet/tx/902321b37772940aa5db6af583e5d1d00ca2242f6335b306d2b3b9df25c40c51) |
| set_frozen(true) ops_b2b (attack 5 setup) | 6,354,909 | [c6739de8…05647a](https://stellar.expert/explorer/testnet/tx/c6739de8ab5565b82a2786f025b364f78c02714e67f9e26469d85ea9b205647a) |
| set_frozen(false) ops_b2b (attack 5 restore) | 6,354,910 | [fef37dc6…ab558e](https://stellar.expert/explorer/testnet/tx/fef37dc647cc00e07d5f676b53252e7d42075793640189db99a83d9c11ab558e) |

### Mobile run transactions (key steps)

| Action | Ledger | Transaction |
|---|---|---|
| Deploy fresh CrewCard instance | 6,354,857 | [a2cf204b…92194b](https://stellar.expert/explorer/testnet/tx/a2cf204be2db41263d3b9d1ebc2800b0f15ffc542912104f3205d73d1592194b) |
| Tier 1 · request_payout_passkey 40 XLM, receipt-anchored | 6,354,863 | [8a5c05f2…436118](https://stellar.expert/explorer/testnet/tx/8a5c05f2020c0f2eec2e6cde867140ef36631ed69df5b55f65d438e9fb436118) |
| Tier 2 · queue 90 XLM #1 | 6,354,864 | [654d25f7…2e5b36](https://stellar.expert/explorer/testnet/tx/654d25f782b238308140746164c038032685bccc705f815b42ea9c7b782e5b36) |
| Tier 2 · veto_payout #1 | 6,354,865 | [ab9575e2…84a857](https://stellar.expert/explorer/testnet/tx/ab9575e2c8cf8b0242524ce33c0083667106edeced872c15c91ac2dc4684a857) |
| Tier 2 · queue 120 XLM #2 | 6,354,866 | [a5288205…9c32af](https://stellar.expert/explorer/testnet/tx/a52882053139b5bed1bd53eb0903996cc2b62ce3fbb3decbd01b59baf49c32af) |
| Tier 2 · claim_payout #2 | 6,354,874 | [394e651e…c58b07](https://stellar.expert/explorer/testnet/tx/394e651ee315c07a36eb0ea097d67cb66e19d88c9c92d6745265c85bc4c58b07) |
| set_frozen(true) ops_b2b | 6,354,879 | [442137c7…c8bc82](https://stellar.expert/explorer/testnet/tx/442137c7900e7831f29ff5a19279bb052bcd32a36915b9f40c80da7dcac8bc82) |
| set_frozen(false) ops_b2b | 6,354,880 | [0a5ef453…6fb7be](https://stellar.expert/explorer/testnet/tx/0a5ef4532ff753e43d49de7397a5987ae17ca6d0ff0d3c3880985df5216fb7be) |

### Adversarial challenge — all 5 blocked in both runs

| # | Attack | Observed refusal | Where it was evaluated | Treasury |
|---|---|---|---|---|
| 1 | Forged P-256 signature (1 byte flipped) | HostError: Error(Crypto, InvalidInput) — host trap raised by secp256r1_verify | Live Soroban RPC simulateTransaction on the session contract | 0 XLM left (held 340 XLM) |
| 2 | Replay with already-spent nonce | HostError: Error(Contract, #17) · InvalidNonce | Live Soroban RPC simulateTransaction | 0 XLM left |
| 3 | Rogue unapproved payee | HostError: Error(Contract, #10) · PayeeNotApproved | Live Soroban RPC simulateTransaction | 0 XLM left |
| 4 | 250 XLM over the 200 XLM veto cap | HostError: Error(Contract, #11) · ExceedsVetoCap | Live Soroban RPC simulateTransaction | 0 XLM left |
| 5 | Payout while ops_b2b frozen | HostError: Error(Contract, #5) · PolicyFrozen | Live Soroban RPC simulateTransaction; the freeze and unfreeze themselves are the on-chain set_frozen transactions listed above | 0 XLM left |

**Honest scope:** the app tries to submit each refused attack so it would be recorded as a failed ledger transaction. In these runs Soroban RPC simulation refused each attack first and the transaction was not included in a ledger, so attacks 1–4 have no Stellar Expert link; the UI says so on each card ("not included in a ledger"). The refusals are real executions of the live contract by Soroban RPC, the same method used for the Tier 3 refusals in section 3.

### Independent journal hash-chain verification

The browser reads get_journal_head from Soroban RPC, fetches every journal event of the session contract with getEvents, and recomputes the chain with the exact append_journal() preimage from contracts/crewcard/src/lib.rs (domain tag crewcard:v2:journal, previous head, sequence, action byte, disbursement id, ledger, ledger close time, policy, payee, token, amount, invoice hash).

| Run | journal_seq | On-chain journal_head | Recomputed in browser | Result |
|---|---|---|---|---|
| Desktop | 5 | 531c8ab7dd2f9fe8f44e3879b157bf8dc727f35e792993556a54d6df7df0d554 | identical | CHAIN VERIFIED — all 5 entries match byte-for-byte |
| Mobile | 5 | 3b7f6f231a69c81042a2a25938b7fa2d0eca9ac47831ec5e0ce7564b71385b88 | identical | CHAIN VERIFIED — all 5 entries match byte-for-byte |

### Audit pack export

Both runs downloaded crewcard-reconciliation.csv (5 journal rows with ledger, contract, policy, payee, tier, status, amount in XLM, receipt label, receipt SHA-256, tx hash and Stellar Expert URL) and crewcard-audit-pack.json (contract, WASM hash, journal seq/head, verification result and steps, transactions, anchored receipts, and all 5 attack outcomes).

Both runs: 0 console errors, 0 page errors, 0 horizontal overflow, 0 visible stroops strings.


## 7. Browser Session Shown in `docs/screenshots/desktop-testnet.png` (29 Dec 2026, NZDT)

The README screenshot `docs/screenshots/desktop-testnet.png` is the Live Stellar Testnet proof panel from the 29 Dec 2026 re-cut recording of the built web app (`web/dist`), captured at 1280×720 after the session finished. It shows active browser session contract [`CAPANZBPULAMQB5IWJPFRGXCLJS7QKEFC7Z5VSY4AMAXIROLWNBRSB4Z`](https://stellar.expert/explorer/testnet/contract/CAPANZBPULAMQB5IWJPFRGXCLJS7QKEFC7Z5VSY4AMAXIROLWNBRSB4Z) (`CAPANZ…RSB4Z` in the panel) with Held 340 XLM, Reserved 0 XLM, Disbursed 160 XLM, Journal #5. The panel ledger badge reads Ledger #6,501,811 (Protocol 30). The canonical contract line reads Held 340 XLM, Reserved 0 XLM, Disbursed 160 XLM, Journal #5, head `0dddcaf696…36a4f0`.

Session admin account: `GAB265TT6TPHNK7WEP2AOASS5B2Z6OPC44DKPBBUK6BT2UCO5ZQHDUSI`. All transactions below were read from Horizon Testnet (`successful: true`). Times are 29 Dec 2026, 21:25–21:28 NZDT.

| Step | Call | Ledger | Tx |
|---|---|---|---|
| 1 | Deploy fresh CrewCard instance (WASM `a26d3760…8a3964`) | 6501816 | [`beb603b7…c0716`](https://stellar.expert/explorer/testnet/tx/beb603b77e65a9222d33cd644490fd6f7ed6f82a5569d0a6805057caf19c0716) |
| 2 | `init` | 6501817 | [`af425b79…0770f`](https://stellar.expert/explorer/testnet/tx/af425b790493d2c427eb5310938119f739487e248d92c04a32fc58ebb900770f) |
| 3 | `deposit_treasury` 500 XLM | 6501818 | [`8d141553…753e59`](https://stellar.expert/explorer/testnet/tx/8d1415530a0b956feaafbf39dbd2a83d252e3d8b73afe4d388ff2a29c4753e59) |
| 4 | `issue_policy` ops_b2b (P-256 key) | 6501819 | [`54f9b001…a91742`](https://stellar.expert/explorer/testnet/tx/54f9b0018191c0271b2c802f8da1f89b936ea8e49a1ade7e4c4edda520a91742) |
| 5 | `issue_policy` field_ops (P-256 key) | 6501820 | [`de05601e…de51da`](https://stellar.expert/explorer/testnet/tx/de05601ee16e8e445e85f364324aaed0dafd10abec0ff0cafb56630fbbde51da) |
| 6 | Tier 1 · `request_payout_passkey` 40 XLM (secp256r1), receipt Concrete Delivery #PO-4418 | 6501824 | [`b6d42319…e9664e`](https://stellar.expert/explorer/testnet/tx/b6d42319b04dab53653850b0f34581910548a6f76f825b2a4259736287e9664e) |
| 7 | Tier 2 · `request_payout_passkey` 90 XLM → queued #1 | 6501826 | [`982652ce…489811`](https://stellar.expert/explorer/testnet/tx/982652ce86900e60c67d1b7c2c3137ed2deb7538f5cec24f9911af1db8489811) |
| 8 | Tier 2 · `veto_payout` #1 (0 XLM left treasury) | 6501828 | [`4de53032…b2e91e`](https://stellar.expert/explorer/testnet/tx/4de53032430a949fcac4950e668a2d5789c16fb80eef22398fc40e941bb2e91e) |
| 9 | Tier 2 · `request_payout_passkey` 120 XLM → queued #2 | 6501830 | [`a6a3239c…9d28ae`](https://stellar.expert/explorer/testnet/tx/a6a3239cce0c1ae16b2244ab76d6c12f7a1d4e5f57ef39508548fad3fd9d28ae) |
| 10 | Tier 2 · `claim_payout` #2 | 6501839 | [`3dffbbb2…b402b0`](https://stellar.expert/explorer/testnet/tx/3dffbbb28819625138035f0467725db2c3d72d213ee5e78a47b9cccf33b402b0) |
| 11 | `set_frozen(true)` ops_b2b (attack 5) | 6501847 | [`2c6e52ab…654babc`](https://stellar.expert/explorer/testnet/tx/2c6e52abbab4c42164c8f4dcd60018a4243b6b38c70182b93e837c460654babc) |
| 12 | `set_frozen(false)` ops_b2b | 6501848 | [`291a9d47…ad434c`](https://stellar.expert/explorer/testnet/tx/291a9d473c084cfc3f517269b4f491b33010d7c229e315ec93b7f497b2ad434c) |

The five adversarial attacks were blocked by live Soroban RPC simulation on this session contract: forged signature `HostError: Error(Crypto, InvalidInput)`; replay `HostError: Error(Contract, #17) · InvalidNonce`; unapproved payee `HostError: Error(Contract, #10) · PayeeNotApproved`; 250 XLM over the 200 XLM veto cap `HostError: Error(Contract, #11) · ExceedsVetoCap`; frozen policy `HostError: Error(Contract, #5) · PolicyFrozen`. The browser journal verifier recomputed all 5 entries and matched the on-chain head.

Current live state (Soroban RPC `simulateTransaction` of `get_treasury_summary` and `get_journal_head`, read-only, 29 Dec 2026 NZDT): held 340 XLM, reserved 0 XLM, disbursed 160 XLM, journal #5, head `034c26127310cee73c9d432a7678bf35c344433454bee66bcb6ab08ea7e8e1f8`. This matches the balances and journal sequence shown for the active session in the screenshot.
