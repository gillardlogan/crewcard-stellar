# CrewCard — Demo Video Transcript

- **Video:** [`docs/crewcard-demo.mp4`](./crewcard-demo.mp4) (`1280×720`, `30 fps`, H.264 + AAC `48 kHz` stereo, `73.03s`, `7.52 MB`, mastered to `−14.0 LUFS` / `−2.1 dBTP`)
- **Preview GIF:** [`docs/crewcard-demo.gif`](./crewcard-demo.gif) (`640×360`, `6 fps`, `36.67s` looping highlight reel of the v2 video, `2.05 MB`)
- **Narration:** ElevenLabs (`George`, `eleven_multilingual_v2`, 7 scene-synced beats, natural tempo). `Lowell` was not available in the voice library, so the warm natural male voice `George` was used instead.
- **Picture layout:** UI footage is captured at a `1280×644` browser viewport and composited above a dedicated `76px` caption bar (`y=644..719`), so burned-in captions never cover the app.
- **AI Assistance Disclosure:** Voiceover narration was generated with ElevenLabs TTS; the music bed and UI sound effects were synthesized for this cut. All UI interactions are real browser captures of the CrewCard web app in **Live Stellar Testnet** mode. The on-screen session contract is `CDSK6ZFZD3FXZ56HZOYO6AWNJG63JQ6OLRJVFHSE5JMYMVV7KQRXRJLO`; the Live Stellar Testnet Proof panel also shows the canonical deployment `CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q`. Payouts are signed with a browser P-256 key and verified on-chain by Soroban's secp256r1 host function (no OS biometric WebAuthn prompt is shown or claimed).

## Timestamped Narration

| Scene | Window | Chapter | Narration |
| --- | --- | --- | --- |
| 1 | `00:00.00 – 00:07.15` | **Bold hook card** — Slow 3-of-5 Multisigs vs. Risky Hot Wallets | "Paying global contractors from a company treasury is stuck between slow three-of-five multisigs and risky hot wallets." |
| 2 | `00:07.15 – 00:21.70` | **3-tier policy rail & Live Stellar Testnet workspace** | "CrewCard fixes that for human finance teams paying global B2B contractors. It is not another AI-agent spend guard. One policy, three tiers: Instant, an optimistic veto window, and a hard block." |
| 3 | `00:21.70 – 00:39.32` | **Tier 1 · Instant (40 XLM)** — `request_payout_passkey`, Stellar Expert tx link | "This is the real Live Stellar Testnet mode. A 40 XLM payout is signed with a browser P-256 key and verified on-chain by Soroban's secp256r1 host function. The confirmed transaction links straight to Stellar Expert." |
| 4 | `00:39.32 – 00:48.41` | **Tier 2 · Queue → 1-Tap Finance Veto (90 XLM)** | "A 90 XLM invoice is held in the on-chain veto window. Finance taps 1-Tap Veto, and not a single unit leaves the treasury." |
| 5 | `00:48.41 – 00:57.92` | **Tier 2 · Queue → Permissionless Auto-Claim (120 XLM)** | "For a legitimate 120 XLM invoice, the window closes after six live ledgers with no veto. Anyone can then claim the payout." |
| 6 | `00:57.92 – 01:04.39` | **Tier 3 · Hard Block (#10 PayeeNotApproved, #11 ExceedsVetoCap)** | "An unapproved vendor or an amount above the cap is refused by the live contract through Soroban simulation." |
| 7 | `01:04.39 – 01:13.03` | **Live Stellar Testnet Proof & closing card** | "Every action leaves a real, verifiable Testnet transaction. CrewCard — fast for ops, safe for finance." |

## Key On-Screen Milestones Verified in Video

1. **Hook card (0:00):** Bold dark-slate card is visible from frame 0, naming the pain and the three tiers, and stating CrewCard is built for human finance teams paying global B2B contractors — not another AI-agent spend guard.
2. **Live mode:** The workspace toggle shows **Live Stellar Testnet** selected, with the session contract ID and setup transactions.
3. **Tier 1 Instant (40 XLM):** Banner "Tier 1 Instant Settled On-Chain · 40 XLM" with ledger `6,348,382` and a **Stellar Expert tx** link.
4. **Tier 2 1-Tap Veto (90 XLM):** The queued `#1 · 90 XLM` card is shown in the Live Veto-Window Queue, then the banner "Finance Vetoed Disbursement #1 On-Chain" with Queue tx and Veto tx links; escrow released back to available treasury.
5. **Tier 2 Auto-Claim (120 XLM):** Queued `#2 · 120 XLM`, then "Optimistic Claim Settled On-Chain · #2 (120 XLM)" with Queue tx and Claim tx links after the live ledger window elapsed with no veto.
6. **Tier 3 Hard Block:** "Rejected by Live Soroban Simulation" for `HostError: Error(Contract, #10) · PayeeNotApproved` and `HostError: Error(Contract, #11) · ExceedsVetoCap`.
7. **Proof & close:** Live Stellar Testnet Proof panel, then the dark-slate closing card "CrewCard · 3-Tier Optimistic Spend Governance / Built on Stellar Protocol 30 · Live Testnet secp256r1 Verified / Instant · Optimistic Veto · Hard Block" for the final ~5.5s.
