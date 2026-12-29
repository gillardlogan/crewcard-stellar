# CrewCard — Demo Video Transcript

- **Video:** [`docs/crewcard-demo.mp4`](./crewcard-demo.mp4) (`1280×720`, `30 fps`, H.264 + AAC `48 kHz` stereo, `100.90s`, `4,857,408 bytes` / `4.86 MB`, mastered to `−14.15 LUFS` / `−1.35 dBTP`)
- **Preview GIF:** [`docs/crewcard-demo.gif`](./crewcard-demo.gif) (`640×360`, `4 fps`, `100.75s` looping preview of the demo video, `1,367,435 bytes` / `1.37 MB`)
- **Narration:** ElevenLabs (`George`, `eleven_multilingual_v2`, 9 scene-synced beats, 1,277 characters, natural tempo).
- **Picture layout:** UI footage is captured at `1280×644` and composited above an opaque dark-slate caption bar (`y=644..719`). Burned-in captions are single-line inside `y=668..696` (≥24 px clearance from the top of the caption bar), present on every beat with no empty caption bands.
- **AI Assistance Disclosure:** Voiceover narration was generated with ElevenLabs TTS. All UI frames are real browser captures of the CrewCard web app in **Live Stellar Testnet** mode against fresh live session contract `CA7M6LDYE7UXMDGPETQDEIBHGHMWZI5GUISKQA33ZIH6NO53EXL6TGHE`. Payouts are signed with a browser P-256 (passkey-compatible) key and verified on-chain by Soroban's `secp256r1_verify` host function (no OS biometric WebAuthn prompt or `__check_auth` custom account is claimed). The Tier 3 hard-block preset and the five adversarial attacks are evaluated by live Soroban RPC `simulateTransaction` and are labelled that way in the UI and narration; the frozen-card attack executes real on-chain `set_frozen(true)` and `set_frozen(false)` transactions. Sped-up Testnet waits are labelled on screen.

## Timestamped Narration

| Scene | Window | Chapter | Narration |
| --- | --- | --- | --- |
| 1 | `00:00.00 – 00:07.67` | **Hook card** — Slow 3-of-5 Multisigs vs. Risky Hot Wallets | "Paying global contractors from a company treasury is stuck between slow three-of-five multisigs and risky hot wallets." |
| 2 | `00:07.67 – 00:19.15` | **Live Stellar Testnet + Receipt / PO SHA-256 Anchoring** — PO-4418 preset, hash `73104e64…5eed72ff` | "This is CrewCard, live on Stellar Testnet. Pick purchase order PO-4418, and the browser computes its SHA-256 hash to anchor on-chain." |
| 3 | `00:19.15 – 00:35.41` | **Tier 1 · Instant (40 XLM)** — sped-up confirmation badge, `secp256r1_verify`, anchored PO-4418 hash | "Sign and submit forty XLM. Once the Testnet transaction confirms, the P-256 signature is verified on-chain by secp256r1_verify, and the payout settles with zero Finance delay." |
| 4 | `00:35.41 – 00:44.72` | **Tier 2 · Queue → 1-Tap Finance Veto (90 XLM)** | "A ninety XLM invoice enters the on-chain veto window. Finance taps Veto once, and zero XLM leaves the treasury." |
| 5 | `00:44.72 – 00:55.55` | **Tier 2 · 6-Ledger Countdown → Auto-Claim (120 XLM)** — 6× sped up real Testnet ledger ticks to unlock, then claim | "A legitimate one hundred twenty XLM invoice counts down its six-ledger veto window with no objection. Once unlocked, anyone can claim it, and the payout settles." |
| 6 | `00:55.55 – 01:05.12` | **Tier 3 · Hard Block** — live Soroban RPC simulation refusal `#10 PayeeNotApproved` | "Try paying an unapproved wallet: Soroban RPC simulation refuses it atomically with contract error ten, Payee Not Approved." |
| 7 | `01:05.12 – 01:22.22` | **Try to Break CrewCard** — all 5 attack cards readable, counter hits `5 / 5 blocked` | "Now the five-attack challenge against our live session contract, checked via Soroban RPC simulation: forged signature, replayed nonce, rogue payee, over cap, and frozen card. Counter hits five of five blocked — zero XLM left the treasury." |
| 8 | `01:22.22 – 01:37.17` | **Finance Audit Pack** — Verify On-Chain Audit Hash, reconciliation CSV & JSON audit pack | "Verify On-Chain Audit Hash recomputes the SHA-256 journal chain in the browser and matches Soroban byte-for-byte. Then export a reconciliation CSV or verifiable JSON audit pack." |
| 9 | `01:37.17 – 01:40.90` | **Closing card** | "CrewCard — fast for ops, safe for finance." |

## Key On-Screen Milestones Verified in Video

1. **Hook card (0:00):** Dark-slate card framing the multisig vs. hot-wallet trade-off, the three tiers, and P-256 signatures verified on-chain via `secp256r1_verify`.
2. **Receipt anchoring (0:07):** Live Stellar Testnet session contract `CA7M6LDYE7UXMDGPETQDEIBHGHMWZI5GUISKQA33ZIH6NO53EXL6TGHE` (500 XLM held); selecting *Concrete Delivery #PO-4418* displays **ANCHORED** with browser-computed SHA-256 `73104e64259b47d9028f5e673be75e6d57227d2465c11067d5e388cc5eed72ff`.
3. **Tier 1 Instant (0:19):** Brief Testnet confirmation wait labelled `4x sped up · Testnet confirmation`, followed by green banner "Tier 1 Instant Settled On-Chain · 40 XLM" in ledger `6,499,493` (tx `73affa5081…7dec02`) confirming on-chain `secp256r1_verify` and anchored PO-4418 hash.
4. **Tier 2 1-Tap Veto (0:35):** Queued `#1 · 90 XLM` (`Veto Window · 6 ledgers left`), then Finance vetoed on-chain in ledger `6,499,495` (Queue tx `5a93cb96e3…6d5a0f`, Veto tx `b417a98b11…4c527e`; 0 XLM left the contract).
5. **Tier 2 Countdown → Auto-Claim (0:44):** Queued `#2 · 120 XLM` counts down ledger-by-ledger (labelled `6x sped up · real Testnet ledgers`) to `Unlocked · Ready to Claim`, then permissionlessly claimed in ledger `6,499,503` (Queue tx `664e85c828…c4c12c`, Claim tx `8f6703f9f7…87ffd8`).
6. **Tier 3 Hard Block (0:55):** Unapproved payee attempt refused by live Soroban RPC `simulateTransaction` with `HostError: Error(Contract, #10) · PayeeNotApproved` (0 XLM moved, labelled as RPC simulation).
7. **Try to Break CrewCard (1:05):** Readable views of all five attack cards (forged P-256 sig, replayed nonce `#17`, rogue payee `#10`, over veto cap `#11`, frozen card `#5` with real on-chain `set_frozen(true)` / `set_frozen(false)` txs), ending on the `5 / 5 blocked` counter.
8. **Finance Audit Pack (1:22):** **CHAIN VERIFIED — LOCAL SHA-256 MATCHES SOROBAN**, `journal_seq` `#5`, matching on-chain and browser-recomputed `journal_head` `437b5b40934d0b76e70c03edab0712548957328aa37d975d9a8a7b13de5c7635`, followed by **Export Accounting CSV** (reconciliation CSV) and **Export Verifiable JSON Audit Pack**.
9. **Closing card (1:37):** Dark-slate closing card "CrewCard · 3-Tier Optimistic Spend Governance" above the closing caption bar.
