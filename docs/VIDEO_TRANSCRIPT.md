# CrewCard — Demo Video Transcript

- **Video:** [`docs/crewcard-demo.mp4`](./crewcard-demo.mp4) (`1280×720`, `30 fps`, H.264 + AAC `48 kHz` stereo, `75.10s`, normalized to `−14.19 LUFS` / `−1.62 dBTP`)
- **Preview GIF:** [`docs/crewcard-demo.gif`](./crewcard-demo.gif) (`640px` wide looping highlight reel)
- **Narration:** ElevenLabs (`George`, `eleven_multilingual_v2`, 7 scene-synced beats)
- **AI Assistance Disclosure:** Voiceover narration was generated with ElevenLabs TTS; all UI interactions in the video are live browser captures of the CrewCard web application (`web/dist`), and all Testnet evidence references live Stellar Testnet contract `CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q`.

## Timestamped Narration

| Scene | Window | Chapter | Narration |
| --- | --- | --- | --- |
| 1 | `00:00.00 – 00:06.92` | **Animated Intro Card & Plain-English Hook** | "Paying global contractors from a company treasury is stuck between slow three-of-five multisigs and risky hot wallets." |
| 2 | `00:06.92 – 00:21.19` | **Editorial Hero & 3-Tier Policy Rail** | "Meet CrewCard: three-tier optimistic spend governance on Stellar Protocol 30. Finance sets one policy per team: instant payouts below a threshold, an on-chain veto window for medium invoices, and a hard block above the cap." |
| 3 | `00:21.19 – 00:34.51` | **Tier 1 · Instant Contractor Payout (40 XLM)** | "Watch Tier 1 in action. An ops lead triggers a forty XLM contractor payout with a SHA-256 invoice hash and passkey signature. It settles atomically, updating the treasury balance and audit journal." |
| 4 | `00:34.51 – 00:48.04` | **Tier 2 · Optimistic Veto Window — 1-Tap Finance Veto (90 XLM)** | "Now a ninety XLM invoice crosses into Tier 2. Instead of leaving the vault, it escrows in the live veto-window queue. Finance spots an error and hits one-tap veto: zero stroops ever leave the treasury." |
| 5 | `00:48.04 – 00:58.95` | **Tier 2 · Optimistic Veto Window — Permissionless Auto-Claim (120 XLM)** | "For a legitimate one-hundred-twenty XLM invoice, once the six-ledger window clears without a veto, anyone can execute a permissionless claim, with no second round of multisig signatures." |
| 6 | `00:58.95 – 01:05.55` | **Tier 3 · Atomic On-Chain Hard Block (#10 PayeeNotApproved)** | "Try paying an unapproved vendor or exceeding the hard cap, and Soroban refuses the transaction atomically on-chain." |
| 7 | `01:05.55 – 01:15.10` | **Live Stellar Testnet Proof & Closing Card** | "CrewCard is live on Stellar Testnet with eleven verified transactions and sixteen passing Rust tests. Fast for ops, safe for finance." |

## Key On-Screen Milestones Verified in Video

1. **Tier 1 Instant Settlement:** Preset `1. Tier 1 Instant (40 XLM)` computes a live SHA-256 `invoice_hash`, signs via P-256, settles immediately (`500 XLM → 460 XLM`), and appends **Journal Head #1**.
2. **Tier 2 · 1-Tap Finance Veto:** Preset `3. Tier 2 Queue → Veto (90 XLM)` escrows `#1 · 90 XLM` in the Live Veto-Window Queue; clicking **1-Tap Finance Veto** triggers the rose veto bar and returns funds to available treasury (**0 stroops leave the vault**, **Journal Head #3**).
3. **Tier 2 · Permissionless Auto-Claim:** Preset `2. Tier 2 Queue → Claim (120 XLM)` escrows `#2 · 120 XLM`; clicking **Fast-Forward +6 Ledgers** unlocks the window and **Claim Payout** settles permissionlessly to **340 XLM held / 160 XLM disbursed** (**Journal Head #5** — matching the live Stellar Testnet state 1-to-1).
4. **Tier 3 · Atomic Hard Block:** Preset `4. Tier 3 Unapproved (#10)` demonstrates Soroban's atomic rejection (`HostError: Error(Contract, #10) · PayeeNotApproved`).
5. **Live Stellar Testnet Proof:** Displays deployed contract `CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q`, 11 verified Testnet transactions, and `16/16` passing Rust tests.
