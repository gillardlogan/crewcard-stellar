# DoraHacks BUIDL form copy — CrewCard

## Title
CrewCard — 3-Tier Optimistic Spend Governance

## One-line tagline
B2B contractor payouts on Stellar that don't wait on Finance, and can't drain the treasury.

## Track / Hackathon
Stellar Hacks: Full Orbit

## Problem
Crypto-native companies, DAOs and field teams that pay wallet-native contractors and local cash-out anchors face a bad choice. A multisig on every payout is slow, because routine invoices wait for signers across time zones. A hot wallet for routine payouts is fast but risky: wallet and private-key compromises caused $981.8M of losses across 142 incidents in 2026 ([CertiK Hack3D: 2026 Report](https://www.certik.com/certik-report/hack3d/certik-hack3d-2026-report)). Plain spending-limit vaults cap the damage, but every payment they allow is final the moment it is made. B2B stablecoin payments are already large, annualizing at $36B ([Artemis, Castle Island & Dragonfly, May 2025](https://castleisland.vc/wp-content/uploads/2025/06/artemis-stablecoin-payments-from-the-ground-up-2025.pdf)).

CrewCard deliberately does **not** target SaaS or retail card spending. Only 4–12% of top merchants accept stablecoins directly, and Visa-backed stablecoin cards already cover that use.

## Solution
CrewCard is a Soroban treasury contract with three tiers, using P-256 (passkey-compatible) signatures verified on-chain with `secp256r1_verify`:
1. **Tier 1 · Instant:** payouts up to the instant cap, signed by a delegated key or a P-256 (passkey-compatible) key and bound to a SHA-256 invoice hash, settle immediately.
2. **Tier 2 · Optimistic Veto Window:** payouts between the instant cap and the hard cap are escrowed on-chain for a short countdown. They become claimable if Finance stays silent, and Finance can cancel them with one tap before any funds leave.
3. **Tier 3 · Hard Block:** unapproved payees, amounts over the hard cap, exhausted period budgets, and frozen or revoked policies are rejected atomically with typed errors.

Every request, veto and claim is appended to a SHA-256 disbursement journal chain.

## What judges can try in the live demo
- **Anchor a receipt:** drop a file or pick *Concrete Delivery #PO-4418*; its browser-computed SHA-256 becomes the on-chain `invoice_hash` (sample hash `73104e64…5eed72ff`, seen in Tier 1 tx [`5bfc108d…3c192f`](https://stellar.expert/explorer/testnet/tx/5bfc108da3b1f61e3f9012ac76ef689fee9af0db8f1b0d229e50a452539c192f)).
- **Try to Break CrewCard:** five attacks against the live session contract, all refused with 0 XLM leaving the treasury: forged P-256 signature (`secp256r1_verify` host trap), replayed nonce (`#17 InvalidNonce`), unapproved payee (`#10`), over veto cap (`#11`), frozen policy (`#5`, with on-chain freeze [`c6739de8…05647a`](https://stellar.expert/explorer/testnet/tx/c6739de8ab5565b82a2786f025b364f78c02714e67f9e26469d85ea9b205647a) and unfreeze [`fef37dc6…ab558e`](https://stellar.expert/explorer/testnet/tx/fef37dc647cc00e07d5f676b53252e7d42075793640189db99a83d9c11ab558e)). The attack refusals are evaluated by live Soroban RPC simulation and are labelled that way in the UI.
- **Verify the audit chain:** the browser recomputes the SHA-256 journal chain from contract events and matches Soroban's `journal_head` byte-for-byte (verified live in the demo video: `437b5b40…de5c7635`, journal #5).
- **Export the Finance audit pack:** `crewcard-reconciliation.csv` (reconciliation CSV) and `crewcard-audit-pack.json`.

## How CrewCard differs
| | Multisig on every payout | AI-agent spend guards | CrewCard |
|---|---|---|---|
| Who it is for | Treasury signers | Autonomous agents | Human finance and ops teams paying B2B contractors and field suppliers |
| Routine payouts | Wait for the signer threshold | Pay within limits | Tier 1 settles instantly |
| Stopping a bad payout after request | Only before signing | An allowed payment is final | Tier 2 optimistic veto window before any XLM leaves |
| Audit | Signer records | Varies | Receipt SHA-256 anchored on-chain, independently recomputed journal chain, CSV / JSON audit pack |

## Why Stellar Protocol 30
- Protocol 30 Soroban provides host-level `secp256r1_verify`, so P-256 (passkey-compatible) signatures can be verified on-chain.
- Stellar Asset Contract transfers settle in seconds for a fraction of a cent, which suits frequent cross-border contractor payouts.
- Low, predictable fees make a short veto window practical.

## Live Testnet proof
- Contract: `CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q` — https://lab.stellar.org/r/testnet/contract/CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q
- WASM SHA-256: `a26d3760442ab82e6d7a4e7fb0f44e026643f45fcd2572626b925e8cd08a3964`
- Tier 1 instant payout (40 XLM): https://stellar.expert/explorer/testnet/tx/244217e0ff20fc99c925e6fff068e91ca7ed09559a9b98d592dfd88c8d8ad119
- Tier 2 queued (120 XLM): https://stellar.expert/explorer/testnet/tx/9b3a26c1a6067e2eb7839e35faa8346d799587553bdc4159fe1724598c9b9266
- Tier 2 optimistic claim (120 XLM): https://stellar.expert/explorer/testnet/tx/70580c283d8c041f8303b47370cbfeb018ffff54f34a8e952df8751c42a0b727
- Tier 2 queued (90 XLM): https://stellar.expert/explorer/testnet/tx/1d11754c96b20717746065b754449d9f848134cc8a5e5ceb2fbb2e5f9581e474
- Tier 2 Finance veto (90 XLM, 0 XLM left): https://stellar.expert/explorer/testnet/tx/c040335d74e289885bfb053a8414225d312d7937cacf2427a242f52c87f26e84
- Tier 3 refusals (simulation): `#10 PayeeNotApproved`, `#11 ExceedsVetoCap`
- 16/16 Rust contract tests and 24/24 web tests pass.

## Links
- **GitHub repo:** https://github.com/gillardlogan/crewcard-stellar
- **Live demo:** https://gillardlogan.github.io/crewcard-stellar/
- **Demo video:** https://github.com/gillardlogan/crewcard-stellar/blob/main/docs/crewcard-demo.mp4 (`102.80s`, `1280×720`, `3,979,818 bytes` / `3.98 MB`, narrated, showing receipt SHA-256 anchoring, Tier 1 instant settlement, Tier 2 veto and countdown-to-claim, Tier 3 RPC refusal, the 5-attack judge challenge, and the journal hash-chain verifier — preview GIF `docs/crewcard-demo.gif` (`640×360`, `4 fps`, `1,841,966 bytes` / `1.84 MB`), timestamped transcript `docs/VIDEO_TRANSCRIPT.md`)
- **Cover image:** `docs/img/cover.png` (1280×640)

## Disclosure
- **Testnet only:** unaudited hackathon prototype on Stellar Testnet. No mainnet claims.
- **On-chain P-256 signatures:** the web app's **Live Stellar Testnet** mode deploys a fresh CrewCard instance from the browser with a real browser P-256 (`secp256r1`) key on both policies and submits real `request_payout_passkey` transactions verified on-chain by `secp256r1_verify` — e.g. Tier 1 40 XLM [`189e7fa7…8bee3b`](https://stellar.expert/explorer/testnet/tx/189e7fa7f58a43e1f481fd585d3f02d016b07e8d04d25bbbb4938cb19b8bee3b) on session contract `CCXWUQWNY5U6XNVIS2PVLLGGBJHMHUY6SALSHG77UKM6T7NGUEYAXVMN` (desktop run), and [`4be2851b…a21643`](https://stellar.expert/explorer/testnet/tx/4be2851ba55cb6d8f85f04008e767238ae78dd391e7ba69ba5bc201286a21643) (mobile run). The canonical deployment was exercised with delegated Ed25519 keys. This uses browser P-256 (passkey-compatible) keys, not OS biometric WebAuthn prompts or a `__check_auth` custom account.
- **AI assistance:** built with the help of an AI coding assistant (Grok Bot), directed and reviewed by Logan Gillard.
