# DoraHacks BUIDL form copy — CrewCard

> Draft for Logan's review. Nothing has been submitted. Repo and demo links are placeholders until Logan approves publishing to GitHub.

## Title
CrewCard — 3-Tier Optimistic Spend Governance

## One-line tagline
B2B contractor payouts on Stellar that don't wait on Finance, and can't drain the treasury.

## Track / Hackathon
Stellar Hacks: Full Orbit

## Problem
Crypto-native companies, DAOs and field teams that pay wallet-native contractors and local cash-out anchors face a bad choice. A multisig on every payout is slow, because routine invoices wait for signers across time zones. A hot wallet for routine payouts is fast but risky: wallet and private-key compromises caused $981.8M of losses across 142 incidents in 2026 (CertiK Hack3D 2026). Plain spending-limit vaults cap the damage, but every payment they allow is final the moment it is made. B2B stablecoin payments are already large, at $36B+ annualized (Artemis, 2025).

CrewCard deliberately does **not** target SaaS or retail card spending. Only 4–12% of top merchants accept stablecoins directly, and Visa-backed stablecoin cards already cover that use.

## Solution
CrewCard is a Soroban treasury contract with three tiers:
1. **Tier 1 · Instant:** payouts up to the instant cap, signed by a delegated key or a secp256r1 passkey and bound to a SHA-256 invoice hash, settle immediately.
2. **Tier 2 · Optimistic Veto Window:** payouts between the instant cap and the hard cap are escrowed on-chain for a short countdown. They become claimable if Finance stays silent, and Finance can cancel them with one tap before any funds leave.
3. **Tier 3 · Hard Block:** unapproved payees, amounts over the hard cap, exhausted period budgets, and frozen or revoked policies are rejected atomically with typed errors.

Every request, veto and claim is appended to a SHA-256 disbursement journal chain.

## Why Stellar Protocol 30
- Protocol 30 Soroban provides host-level `secp256r1_verify`, so passkey (P-256/WebAuthn) signatures can be verified on-chain.
- Stellar Asset Contract transfers settle in seconds for a fraction of a cent, which suits frequent cross-border contractor payouts.
- Low, predictable fees make a short veto window practical.

## Live Testnet proof
- Contract: `CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q` — https://lab.stellar.org/r/testnet/contract/CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q
- WASM SHA-256: `a26d3760442ab82e6d7a4e7fb0f44e026643f45fcd2572626b925e8cd08a3964`
- Tier 1 instant payout (40 XLM): https://stellar.expert/explorer/testnet/tx/244217e0ff20fc99c925e6fff068e91ca7ed09559a9b98d592dfd88c8d8ad119
- Tier 2 queued (120 XLM): https://stellar.expert/explorer/testnet/tx/9b3a26c1a6067e2eb7839e35faa8346d799587553bdc4159fe1724598c9b9266
- Tier 2 optimistic claim (120 XLM): https://stellar.expert/explorer/testnet/tx/70580c283d8c041f8303b47370cbfeb018ffff54f34a8e952df8751c42a0b727
- Tier 2 queued (90 XLM): https://stellar.expert/explorer/testnet/tx/1d11754c96b20717746065b754449d9f848134cc8a5e5ceb2fbb2e5f9581e474
- Tier 2 Finance veto (90 XLM, 0 stroops left): https://stellar.expert/explorer/testnet/tx/c040335d74e289885bfb053a8414225d312d7937cacf2427a242f52c87f26e84
- Tier 3 refusals (simulation): `#10 PayeeNotApproved`, `#11 ExceedsVetoCap`
- 16/16 Rust contract tests and 4/4 web engine tests pass.

## Links
- **GitHub repo:** `[PENDING — awaiting Logan's approval to publish]`
- **Live demo:** `[PENDING — awaiting Logan's approval to publish / enable GitHub Pages]`
- **Demo video:** `docs/crewcard-demo.mp4` (73s, `1280×720`, narrated — preview GIF `docs/crewcard-demo.gif`, timestamped transcript `docs/VIDEO_TRANSCRIPT.md`; public URL pending Logan's publish approval)
- **Cover image:** `docs/img/cover.png` (1280×640)

## Disclosure
- **Testnet only:** unaudited hackathon prototype on Stellar Testnet. No mainnet claims.
- **Passkeys (verified live on-chain):** the web app's **Live Stellar Testnet** mode deploys a fresh CrewCard instance from the browser with a real browser P-256 (secp256r1) key on both policies and submits real `request_payout_passkey` transactions verified on-chain by `secp256r1_verify` — e.g. Tier 1 40 XLM [`189e7fa7…8bee3b`](https://stellar.expert/explorer/testnet/tx/189e7fa7f58a43e1f481fd585d3f02d016b07e8d04d25bbbb4938cb19b8bee3b) on session contract `CCXWUQWNY5U6XNVIS2PVLLGGBJHMHUY6SALSHG77UKM6T7NGUEYAXVMN` (desktop run), and [`4be2851b…a21643`](https://stellar.expert/explorer/testnet/tx/4be2851ba55cb6d8f85f04008e767238ae78dd391e7ba69ba5bc201286a21643) (mobile run). The Phase 1 canonical deployment was exercised with delegated Ed25519 keys. Browser P-256 keys, not OS WebAuthn prompts.
- **AI assistance:** built with the help of an AI coding assistant (Grok Bot), directed and reviewed by Logan Gillard.
