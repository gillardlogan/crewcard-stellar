# CrewCard — Demo Video Transcript

- **Video:** [`docs/crewcard-demo.mp4`](./crewcard-demo.mp4) (`1280×720`, `30 fps`, H.264 + AAC `48 kHz` stereo, `83.63s`, `5,836,214 bytes` / `5.84 MB`, mastered to `−14.0 LUFS` / `−1.6 dBTP`)
- **Preview GIF:** [`docs/crewcard-demo.gif`](./crewcard-demo.gif) (`640×360`, `4 fps`, `83.75s` looping preview of the demo video, `2,242,991 bytes` / `2.24 MB`)
- **Narration:** ElevenLabs (`George`, `eleven_multilingual_v2`, 8 scene-synced beats, 1,121 characters, natural tempo).
- **Picture layout:** UI footage is captured at a `1280×644` browser viewport and composited above a solid opaque dark-slate caption bar (`y=644..719`). Burned-in captions are single-line and sit inside `y=674..694`, so they never cover the app or the closing-card text.
- **AI Assistance Disclosure:** Voiceover narration was generated with ElevenLabs TTS; the music bed and UI sound effects were synthesized for this cut. All UI interactions are real browser captures of the CrewCard web app in **Live Stellar Testnet** mode, recorded for this cut against a fresh live session contract. Payouts are signed with a browser P-256 key and verified on-chain by Soroban's secp256r1 host function (no OS biometric WebAuthn prompt is shown or claimed). The five adversarial attacks are evaluated by live Soroban RPC simulation and are labelled that way in the UI; the frozen-card attack performs a real on-chain freeze and unfreeze.

## Timestamped Narration

| Scene | Window | Chapter | Narration |
| --- | --- | --- | --- |
| 1 | `00:00.00 – 00:06.98` | **Bold hook card** — Slow 3-of-5 Multisigs vs. Risky Hot Wallets | "Paying global contractors from a company treasury is stuck between slow three-of-five multisigs and risky hot wallets." |
| 2 | `00:06.98 – 00:18.50` | **Live Stellar Testnet + Receipt / PO SHA-256 Anchoring** — PO-4418 preset, hash `73104e64…5eed72ff` | "This is CrewCard, live on Stellar Testnet. Pick purchase order PO-4418, and the browser computes its SHA-256 hash, ready to anchor as the invoice hash." |
| 3 | `00:18.50 – 00:33.37` | **Tier 1 · Instant (40 XLM)** — browser P-256 key, `secp256r1` verification, anchored `invoice_hash`, Stellar Expert tx link | "Sign and submit: the 40 XLM payout settles instantly. A browser P-256 key is verified on-chain by Soroban's secp256r1 host function, and the receipt hash is committed as the invoice hash." |
| 4 | `00:33.37 – 00:42.34` | **Tier 2 · Queue → 1-Tap Finance Veto (90 XLM)** | "A 90 XLM invoice waits in the on-chain veto window. Finance taps 1-Tap Veto, and zero XLM leaves the contract." |
| 5 | `00:42.34 – 00:50.12` | **Tier 2 · Queue → Permissionless Auto-Claim (120 XLM)** | "A legitimate 120 XLM invoice waits out its window with no veto. Then anyone can claim it, and the payout settles." |
| 6 | `00:50.12 – 01:06.54` | **Try to Break CrewCard** — Run All 5 Attacks live on Testnet | "Now the judge challenge: Try to Break CrewCard. Run all five attacks live on Testnet. A forged P-256 signature, a stale nonce, a rogue payee, an over-cap payout, and a frozen card. All five blocked. Zero XLM left the treasury." |
| 7 | `01:06.54 – 01:18.67` | **Finance Audit Pack** — Verify On-Chain Audit Hash, Xero/QuickBooks CSV and Verifiable JSON Audit Pack | "Verify On-Chain Audit Hash recomputes the journal hash chain in the browser and matches Soroban. Then export a Xero or QuickBooks CSV or a verifiable JSON audit pack." |
| 8 | `01:18.67 – 01:23.63` | **Closing card** | "CrewCard — fast for ops, safe for finance." |

## Key On-Screen Milestones Verified in Video

1. **Hook card (0:00):** Bold dark-slate card naming the pain, the three tiers, and stating CrewCard is built for human finance teams paying global B2B contractors — not another AI-agent spend guard.
2. **Receipt anchoring:** The Receipt / PO Anchoring panel shows **Live Stellar Testnet**; selecting *Concrete Delivery #PO-4418* shows **ANCHORED** with the browser-computed SHA-256 `73104e64259b47d9028f5e673be75e6d57227d2465c11067d5e388cc5eed72ff`.
3. **Tier 1 Instant (40 XLM):** The composer shows the same PO-4418 hash as the on-chain invoice commitment; banner "Tier 1 Instant Settled On-Chain · 40 XLM" in ledger `6,355,191`, noting the P-256 signature was verified on-chain by Soroban `secp256r1_verify` and the receipt anchored, with a **Stellar Expert tx** link.
4. **Tier 2 1-Tap Veto (90 XLM):** Queued `#1 · 90 XLM` in the Live Veto-Window Queue, then "Finance Vetoed Disbursement #1 On-Chain … 0 XLM left the contract" with **Queue tx** and **Veto tx** links.
5. **Tier 2 Auto-Claim (120 XLM):** Queued `#2 · 120 XLM`, then "Optimistic Claim Settled On-Chain · #2 (120 XLM)" with **Queue tx** and **Claim tx** links.
6. **Try to Break CrewCard:** "Run All 5 Attacks" runs live; all five cards show **BLOCKED**: forged P-256 signature (Soroban host trap `secp256r1_verify`), stale nonce (`Error(Contract, #17) · InvalidNonce`), rogue payee (`#10 · PayeeNotApproved`), over-cap (`#11 · ExceedsVetoCap`), frozen card (`#5 · PolicyFrozen`, freeze tx ledger `6,355,213`, unfreeze ledger `6,355,214`), each with "0 XLM left treasury"; score reaches **5 / 5 blocked**.
7. **Audit pack:** "Verify On-Chain Audit Hash" shows **CHAIN VERIFIED — LOCAL SHA-256 MATCHES SOROBAN**, `journal_seq` `#5`, matching on-chain and recomputed `journal_head` `7efa7d5c…7c77153`, and all 5 journal entries matching; the **Export Accounting CSV** and **Export Verifiable JSON Audit Pack** buttons are shown, ending with "Downloaded crewcard-audit-pack.json."
8. **Close:** Crossfade into the lifted dark-slate closing card "CrewCard · 3-Tier Optimistic Spend Governance", whose lowest text ends at `y=579`, well clear of the closing caption in the bar.
