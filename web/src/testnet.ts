// Live Stellar Testnet Soroban RPC read client + verified canonical deployment evidence snapshot
// from docs/TESTNET_EVIDENCE.md (zero faked transactions).

export const TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";
export const CONTRACT_ID = "CAJCJCLPVYYXS4VC34OEBPUXVTNCT773VRLSXOKNZF5LLC2WSXZFCZ4Q";
export const WASM_SHA256 = "a26d3760442ab82e6d7a4e7fb0f44e026643f45fcd2572626b925e8cd08a3964";
export const XLM_SAC_ID = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";
export const STELLAR_LAB_URL = `https://lab.stellar.org/r/testnet/contract/${CONTRACT_ID}`;
export const EXPLORER_TX_BASE = "https://stellar.expert/explorer/testnet/tx/";

export interface VerifiedTx {
  step: number;
  tierBadge: "Setup" | "Tier 1 · Instant" | "Tier 2 · Queue" | "Tier 2 · Veto" | "Tier 2 · Claim";
  action: string;
  details: string;
  hash: string;
}

export const VERIFIED_TESTNET_SNAPSHOT = {
  recordedAt: "18 Dec 2026 (NZDT)",
  heldXlm: "340 XLM",
  reservedXlm: "0 XLM",
  availableXlm: "340 XLM",
  disbursedXlm: "160 XLM",
  vetoedXlm: "90 XLM (0 XLM left treasury)",
  journalSeq: 5,
  journalHead: "0dddcaf696c0cb204c16d663cdf242b9fc2bca90b5bf51d9d20dd8ecc936a4f0",
  tier3Simulations: [
    {
      label: "Unapproved Payee (10 XLM → stranger)",
      error: "HostError: Error(Contract, #10) · PayeeNotApproved",
    },
    {
      label: "Over Hard Veto Cap (250 XLM > 200 XLM)",
      error: "HostError: Error(Contract, #11) · ExceedsVetoCap",
    },
  ],
};

export const VERIFIED_TESTNET_TXS: VerifiedTx[] = [
  {
    step: 1,
    tierBadge: "Setup",
    action: "Upload WASM",
    details: "crewcard.wasm (30,027 B, Protocol 30)",
    hash: "50b2dbe4ae5ba113ad042cd00ca5f8e852338a96e199c8299a8e9204a2911190",
  },
  {
    step: 2,
    tierBadge: "Setup",
    action: "Deploy Contract",
    details: "CAJCJC…ZFCZ4Q on Stellar Testnet",
    hash: "42b550cc5fc8d389ea37e4da1de49930a1a3ebb4683a9533d1d3abde46ae5dbc",
  },
  {
    step: 3,
    tierBadge: "Setup",
    action: "init",
    details: "Finance admin + Native XLM SAC",
    hash: "82fd35b71a10dcd2989c5c22f64f1be8c432528423610a3ba3de56acff812902",
  },
  {
    step: 4,
    tierBadge: "Setup",
    action: "deposit_treasury",
    details: "Funded company treasury with 500 XLM",
    hash: "aef788bb241f435194f4bc3478df88114ba6214a1ad69b2d5fcd674fbccdf647",
  },
  {
    step: 5,
    tierBadge: "Setup",
    action: "issue_policy (ops_b2b)",
    details: "Instant 50 · Veto 200 · Period 500 XLM · 6-ledger window",
    hash: "12a6a575b22a5d71e5135a39a52f5337cab800f9e80a5c072db9646718fd01fb",
  },
  {
    step: 6,
    tierBadge: "Setup",
    action: "issue_policy (field_ops)",
    details: "Instant 25 · Veto 150 · Period 400 XLM · 6-ledger window",
    hash: "9d8ce4b6a1d73aaa0b811a7d3163cc298c22d35475b6ce83c8a99e9604df935c",
  },
  {
    step: 7,
    tierBadge: "Tier 1 · Instant",
    action: "request_payout (40 XLM)",
    details: "ops_b2b → contractor settled immediately (journal #1)",
    hash: "244217e0ff20fc99c925e6fff068e91ca7ed09559a9b98d592dfd88c8d8ad119",
  },
  {
    step: 8,
    tierBadge: "Tier 2 · Queue",
    action: "request_payout (120 XLM)",
    details: "ops_b2b queued #1 · unlocks ledger 6,310,317 (journal #2)",
    hash: "9b3a26c1a6067e2eb7839e35faa8346d799587553bdc4159fe1724598c9b9266",
  },
  {
    step: 9,
    tierBadge: "Tier 2 · Queue",
    action: "request_payout (90 XLM)",
    details: "field_ops queued #2 · unlocks ledger 6,310,318 (journal #3)",
    hash: "1d11754c96b20717746065b754449d9f848134cc8a5e5ceb2fbb2e5f9581e474",
  },
  {
    step: 10,
    tierBadge: "Tier 2 · Veto",
    action: "veto_payout (#2 · 90 XLM)",
    details: "Finance vetoed before unlock — 0 XLM left treasury (journal #4)",
    hash: "c040335d74e289885bfb053a8414225d312d7937cacf2427a242f52c87f26e84",
  },
  {
    step: 11,
    tierBadge: "Tier 2 · Claim",
    action: "claim_payout (#1 · 120 XLM)",
    details: "Contractor permissionlessly claimed after window (journal #5)",
    hash: "70580c283d8c041f8303b47370cbfeb018ffff54f34a8e952df8751c42a0b727",
  },
];

export interface LiveRpcStatus {
  live: boolean;
  latestLedger?: number;
  protocolVersion?: number;
  note: string;
}

export async function fetchLiveTestnetStatus(): Promise<LiveRpcStatus> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(TESTNET_RPC_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getLatestLedger" }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return {
        live: false,
        note: `Verified snapshot (${VERIFIED_TESTNET_SNAPSHOT.recordedAt}) — Testnet RPC HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as {
      result?: { sequence?: number; protocolVersion?: number };
    };
    if (json.result?.sequence) {
      return {
        live: true,
        latestLedger: json.result.sequence,
        protocolVersion: json.result.protocolVersion,
        note: `Live Stellar Testnet RPC · Ledger #${json.result.sequence.toLocaleString()} (Protocol ${json.result.protocolVersion ?? 30})`,
      };
    }
    return {
      live: false,
      note: `Verified snapshot (${VERIFIED_TESTNET_SNAPSHOT.recordedAt})`,
    };
  } catch {
    return {
      live: false,
      note: `Verified snapshot (${VERIFIED_TESTNET_SNAPSHOT.recordedAt}) — offline viewer mode`,
    };
  } finally {
    clearTimeout(timer);
  }
}
