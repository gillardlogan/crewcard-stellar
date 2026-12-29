#!/usr/bin/env node
// Verify every on-chain evidence value published in this repository.
//
// Scans README.md, docs/*.md, web/index.html and web/src/* for:
//   - Stellar transaction hashes (64 hex) and truncated hash labels (abc123…def456)
//   - Stellar StrKey addresses (C… contracts, G… accounts), including malformed look-alikes
// and checks them against Stellar Testnet:
//   - StrKey: length, base32 alphabet and CRC16 checksum (@stellar/stellar-sdk StrKey)
//   - tx hash: Horizon /transactions/<hash> == 200; on 404 also Soroban RPC getTransaction
//     and the stellar.expert API before declaring it missing; the tx must be successful
//   - contract: Soroban RPC getLedgerEntries (contract instance); fallback stellar.expert
//   - truncated labels inside link text must match the link target; unlinked truncated
//     labels must resolve to exactly one full value published elsewhere in the repo
//   - 64-hex values that are not transactions (WASM SHA-256, journal heads, receipt SHA-256)
//     are classified by surrounding text and checked against the built WASM, or against an
//     on-chain get_journal_head read (Soroban RPC simulateTransaction) of documented contracts
//
// Usage: node scripts/verify-evidence.mjs      (exit 0 = no FAIL/UNRESOLVED, 1 = otherwise)
// Needs: (cd web && npm ci) for @stellar/stellar-sdk. Network: horizon-testnet, soroban-testnet, api.stellar.expert.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "web", "package.json"));
const { StrKey, xdr, Address, Contract, TransactionBuilder, Account, Networks, BASE_FEE, rpc, scValToNative } =
  require("@stellar/stellar-sdk");

const HORIZON = "https://horizon-testnet.stellar.org";
const RPC_URL = "https://soroban-testnet.stellar.org";
const EXPERT = "https://api.stellar.expert/explorer/testnet";
const server = new rpc.Server(RPC_URL);

function filesToScan() {
  const out = ["README.md"];
  for (const f of fs.readdirSync(path.join(ROOT, "docs")).sort()) if (f.endsWith(".md")) out.push("docs/" + f);
  if (fs.existsSync(path.join(ROOT, "web", "index.html"))) out.push("web/index.html");
  const srcDir = path.join(ROOT, "web", "src");
  if (fs.existsSync(srcDir)) for (const f of fs.readdirSync(srcDir).sort()) if (/\.(ts|html|css)$/.test(f)) out.push("web/src/" + f);
  return out.filter((f) => fs.existsSync(path.join(ROOT, f)));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getStatus(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { accept: "application/json" } });
      if (r.status === 429 || r.status >= 500) { await sleep(1500 * (i + 1)); continue; }
      let body = null;
      try { body = await r.json(); } catch {}
      return { status: r.status, body };
    } catch { await sleep(1500 * (i + 1)); }
  }
  return { status: 0, body: null };
}
async function rpcCall(method, params) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(RPC_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
      const j = await r.json();
      if (j.error) return { error: j.error };
      return j.result;
    } catch { await sleep(1500 * (i + 1)); }
  }
  return { error: "network" };
}

const HEX64 = /(?<![0-9a-fA-F])[0-9a-f]{64}(?![0-9a-fA-F])/g;
const TRUNC = /(?<![0-9a-zA-Z])([0-9a-f]{4,})(?:…|\.\.\.)([0-9a-f]{3,})(?![0-9a-zA-Z])/g;
const STRKEY_ANY = /(?<![A-Z0-9])[CG][A-Z0-9]{40,80}(?![A-Z0-9])/g;
const FULL_CONTRACT = /(?<![A-Z0-9])C[A-Z2-7]{55}(?![A-Z0-9])/g;
const LINK = /\[([^\]]*)\]\(([^)\s]+)\)/g;
const TX_URL = /(?:explorer\/testnet\/tx\/|transactions\/)([0-9a-fA-F]+)/;
const CONTRACT_URL = /contract\/([A-Z0-9]+)/;

const files = filesToScan();
const lines = {};
for (const f of files) lines[f] = fs.readFileSync(path.join(ROOT, f), "utf8").split("\n");

const fullHex = new Map();
const fullStr = new Set();
for (const f of files) {
  lines[f].forEach((text, i) => {
    for (const m of text.matchAll(HEX64)) {
      if (!fullHex.has(m[0])) fullHex.set(m[0], []);
      fullHex.get(m[0]).push({ file: f, line: i + 1, context: text, isTxUrl: new RegExp("(tx/|transactions/)" + m[0]).test(text) });
    }
    for (const m of text.matchAll(STRKEY_ANY)) fullStr.add(m[0]);
  });
}

// link-text checks
const linkChecks = [];
for (const f of files) {
  lines[f].forEach((text, i) => {
    for (const m of text.matchAll(LINK)) {
      const label = m[1].replace(/`/g, "").trim();
      const url = m[2];
      const tx = url.match(TX_URL);
      const ct = url.match(CONTRACT_URL);
      const target = tx ? tx[1] : ct ? ct[1] : null;
      if (!target) continue;
      const t = label.match(/^([0-9a-zA-Z]{4,})(?:…|\.\.\.)([0-9a-zA-Z]{3,})$/);
      if (t) {
        const ok = target.toLowerCase().startsWith(t[1].toLowerCase()) && target.toLowerCase().endsWith(t[2].toLowerCase());
        linkChecks.push({ file: f, line: i + 1, label, target, ok, why: ok ? "label matches link target" : "label does NOT match link target" });
      } else if (/^[0-9a-f]{64}$/.test(label) || /^[CG][A-Z0-9]{55}$/.test(label)) {
        const ok = label === target;
        linkChecks.push({ file: f, line: i + 1, label, target, ok, why: ok ? "label equals link target" : "label differs from link target" });
      }
    }
  });
}

function tableHeader(file, line) {
  const arr = lines[file];
  if (!/^\s*\|/.test(arr[line - 1])) return "";
  for (let i = line - 2; i >= 0; i--) {
    if (!/^\s*\|/.test(arr[i])) break;
    if (/^\s*\|[\s:|-]+\|\s*$/.test(arr[i]) && i > 0) return arr[i - 1];
  }
  return "";
}
function classify(occ) {
  if (occ.some((o) => o.isTxUrl)) return "tx";
  const ctx = occ.map((o) => o.context + "\n" + tableHeader(o.file, o.line)).join("\n");
  if (/wasm/i.test(ctx)) return "wasm";
  if (/journal[_ ]head|head `/i.test(ctx)) return "journal";
  if (/receipt|invoice|sha-?256/i.test(ctx)) return "sha256";
  if (occ.some((o) => /\btx\b|(?<!simulate)transaction/i.test(o.context))) return "tx";
  return "unknown64";
}

async function journalHead(contractId) {
  const src = StrKey.encodeEd25519PublicKey(crypto.randomBytes(32));
  const tx = new TransactionBuilder(new Account(src, "0"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(new Contract(contractId).call("get_journal_head")).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (!sim.result) return null;
  const n = scValToNative(sim.result.retval);
  const head = n.head instanceof Uint8Array ? Buffer.from(n.head).toString("hex") : String(n.head);
  return { head, seq: String(n.seq) };
}

async function contractExists(id) {
  try {
    const key = xdr.LedgerKey.contractData(new xdr.LedgerKeyContractData({
      contract: Address.fromString(id).toScAddress(),
      key: xdr.ScVal.scvLedgerKeyContractInstance(),
      durability: xdr.ContractDataDurability.persistent,
    }));
    const le = await server.getLedgerEntries(key);
    if (le.entries.length > 0) return { ok: true, via: "rpc getLedgerEntries" };
  } catch {}
  const ex = await getStatus(`${EXPERT}/contract/${id}`);
  if (ex.status === 200) return { ok: true, via: "stellar.expert" };
  return { ok: false, via: `rpc: no instance; stellar.expert HTTP ${ex.status}` };
}

async function txExists(h) {
  const hz = await getStatus(`${HORIZON}/transactions/${h}`);
  if (hz.status === 200) return { ok: hz.body?.successful !== false, via: `horizon 200 ledger ${hz.body?.ledger}${hz.body?.successful === false ? " FAILED TX" : ""}` };
  const rp = await rpcCall("getTransaction", { hash: h });
  if (rp && rp.status && rp.status !== "NOT_FOUND") return { ok: rp.status === "SUCCESS", via: `horizon ${hz.status}; rpc ${rp.status} ledger ${rp.ledger}` };
  const ex = await getStatus(`${EXPERT}/tx/${h}`);
  if (ex.status === 200 && ex.body?.hash === h) return { ok: true, via: `horizon ${hz.status}; rpc NOT_FOUND; stellar.expert 200 ledger ${ex.body?.ledger}` };
  return { ok: false, via: `horizon ${hz.status}; rpc ${rp?.status ?? "error"}; stellar.expert ${ex.status}` };
}

const rows = [];
const add = (status, kind, value, where, detail) => rows.push({ status, kind, value, where, detail });

// ---- StrKeys (contracts and accounts), including malformed look-alikes ----
const strLoc = new Map();
const noteStr = (id, loc) => { if (!strLoc.has(id)) strLoc.set(id, []); strLoc.get(id).push(loc); };
for (const f of files) lines[f].forEach((text, i) => {
  for (const m of text.matchAll(STRKEY_ANY)) noteStr(m[0], `${f}:${i + 1}`);
  for (const m of text.matchAll(/contract\/([A-Z0-9]+)/g)) if (m[1].length !== 56) noteStr(m[1], `${f}:${i + 1}`);
});
for (const [id, locs] of [...strLoc].sort()) {
  const where = [...new Set(locs)].join(", ");
  const kind = id[0] === "C" ? "contract" : "account";
  if (id.length !== 56) { add("FAIL", kind, id, where, `malformed StrKey: length ${id.length} (expected 56)`); continue; }
  const bad = [...id].filter((c) => !/[A-Z2-7]/.test(c));
  const valid = id[0] === "C" ? StrKey.isValidContract(id) : StrKey.isValidEd25519PublicKey(id);
  if (!valid) { add("FAIL", kind, id, where, `StrKey checksum/alphabet invalid${bad.length ? ` (illegal chars: ${[...new Set(bad)].join("")})` : ""}`); continue; }
  if (id[0] === "C") {
    const r = await contractExists(id);
    add(r.ok ? "PASS" : "FAIL", kind, id, where, `checksum ok; ${r.ok ? "exists (" + r.via + ")" : r.via}`);
  } else {
    const hz = await getStatus(`${HORIZON}/accounts/${id}`);
    add("PASS", kind, id, where, `checksum ok; horizon account ${hz.status === 200 ? "exists" : "HTTP " + hz.status + " (informational)"}`);
  }
}

// ---- 64-hex values ----
let wasmHashLocal = null;
for (const p of [process.env.CREWCARD_WASM, "target/wasm32v1-none/release/crewcard.wasm", "contracts/target/wasm32v1-none/release/crewcard.wasm"].filter(Boolean)) {
  const fp = path.resolve(ROOT, p);
  if (fs.existsSync(fp)) { wasmHashLocal = crypto.createHash("sha256").update(fs.readFileSync(fp)).digest("hex"); break; }
}
const documentedContracts = [...fullStr].filter((c) => c.length === 56 && c[0] === "C" && StrKey.isValidContract(c));
const journalCache = new Map();
for (const [h, occ] of [...fullHex].sort()) {
  const where = [...new Set(occ.map((o) => `${o.file}:${o.line}`))].join(", ");
  const kind = classify(occ);
  if (kind === "tx") {
    const r = await txExists(h);
    add(r.ok ? "PASS" : "FAIL", "tx", h, where, r.via);
  } else if (kind === "wasm") {
    if (wasmHashLocal) add(wasmHashLocal === h ? "PASS" : "FAIL", "wasm sha256", h, where, `built WASM sha256 ${wasmHashLocal}`);
    else add("INFO", "wasm sha256", h, where, "built WASM not found locally (run `stellar contract build` to compare)");
  } else if (kind === "journal") {
    let matched = null, tried = 0;
    for (const c of documentedContracts) {
      if (!journalCache.has(c)) { try { journalCache.set(c, await journalHead(c)); } catch { journalCache.set(c, null); } }
      const j = journalCache.get(c);
      if (!j) continue;
      tried++;
      if (j.head === h) { matched = { c, seq: j.seq }; break; }
    }
    add(matched ? "PASS" : "FAIL", "journal head", h, where, matched ? `equals on-chain get_journal_head of ${matched.c} (seq ${matched.seq})` : `no documented contract has this journal head (tried ${tried})`);
  } else if (kind === "sha256") {
    add("INFO", "sha256 (off-chain)", h, where, "content hash, not a transaction; not checked on-chain");
  } else {
    const r = await txExists(h);
    add(r.ok ? "PASS" : "FAIL", "unclassified 64hex", h, where, `not labelled; tx lookup: ${r.via}`);
  }
}

// ---- malformed tx hashes in URLs ----
for (const f of files) lines[f].forEach((text, i) => {
  for (const m of text.matchAll(/(?:explorer\/testnet\/tx\/|transactions\/)([0-9a-fA-F]+)/g)) {
    if (m[1].length !== 64) add("FAIL", "tx", m[1], `${f}:${i + 1}`, `tx hash in URL is ${m[1].length} hex chars, not 64`);
  }
});

// ---- link labels ----
for (const c of linkChecks) add(c.ok ? "PASS" : "FAIL", "link label", c.label, `${c.file}:${c.line}`, `${c.why} -> ${c.target}`);

// ---- on-chain 32-byte values (tx hashes, invoice hashes, journal heads) of every documented contract ----
// Used only to resolve truncated labels whose full value is not published in the repo.
const chainHex = new Map();
const noteChain = (h, src) => { if (h && /^[0-9a-f]{64}$/.test(h) && !chainHex.has(h)) chainHex.set(h, src); };
const toHex = (v) => (v instanceof Uint8Array ? Buffer.from(v).toString("hex") : null);
function collectScVals(v, src) {
  if (v instanceof Uint8Array) { noteChain(toHex(v), src); return; }
  if (Array.isArray(v)) { for (const x of v) collectScVals(x, src); return; }
  if (v && typeof v === "object") { for (const k of Object.keys(v)) collectScVals(v[k], src); }
}
async function expertJson(url) { const r = await getStatus(url); return r.status === 200 ? r.body : null; }
for (const c of documentedContracts) {
  // contract events: RPC getEvents (recent ledgers only), plus stellar.expert (full history)
  try {
    const latest = await server.getLatestLedger();
    const health = await rpcCall("getHealth", {});
    const oldest = Number(health?.oldestLedger ?? latest.sequence - 100000);
    for (let st = Math.max(oldest + 1, latest.sequence - 120960); st < latest.sequence; st += 9000) {
      try {
        const res = await server.getEvents({ startLedger: st, endLedger: Math.min(st + 9000, latest.sequence + 1), filters: [{ type: "contract", contractIds: [c] }], limit: 1000 });
        for (const e of res.events) { noteChain(e.txHash, `event tx on ${c}`); collectScVals(scValToNative(e.value), `event data on ${c}`); }
      } catch {}
    }
  } catch {}
  const ev = await expertJson(`${EXPERT}/contract/${c}/events?order=asc&limit=200`);
  for (const e of ev?._embedded?.records ?? []) {
    try { collectScVals(scValToNative(xdr.ScVal.fromXDR(e.bodyXdr, "base64")), `event data on ${c} (stellar.expert)`); } catch {}
  }
  // current journal head
  if (!journalCache.has(c)) { try { journalCache.set(c, await journalHead(c)); } catch { journalCache.set(c, null); } }
  const j = journalCache.get(c);
  if (j) noteChain(j.head, `get_journal_head of ${c}`);
  // invocations: transactions of the contract creator account, decoded for invoked contract + args
  const info = await expertJson(`${EXPERT}/contract/${c}`);
  if (info?.creator) {
    let url = `${HORIZON}/accounts/${info.creator}/transactions?limit=200&order=asc`;
    for (let page = 0; url && page < 10; page++) {
      const d = await getStatus(url);
      const recs = d.body?._embedded?.records ?? [];
      for (const t of recs) {
        try {
          const env = xdr.TransactionEnvelope.fromXDR(t.envelope_xdr, "base64");
          const tx = env.v1 ? env.v1.tx : env.value.tx;
          for (const op of tx.operations) {
            const hf = op.body.invokeHostFunctionOp?.hostFunction;
            if (hf?.type !== "hostFunctionTypeInvokeContract") continue;
            const ic = hf.invokeContract;
            if (Address.fromScAddress(ic.contractAddress).toString() !== c) continue;
            noteChain(t.hash, `tx invoking ${ic.functionName.toString()} on ${c}, ledger ${t.ledger}`);
            for (const a of ic.args) collectScVals(scValToNative(a), `arg of ${ic.functionName.toString()} tx ${t.hash}`);
          }
        } catch {}
      }
      url = recs.length === 200 ? d.body?._links?.next?.href : null;
    }
  }
}
// canonical deployment transactions listed in the repo are also on-chain tx hashes already verified above

// ---- unlinked truncated labels ----
const truncSeen = new Set();
for (const f of files) lines[f].forEach((text, i) => {
  const stripped = text.replace(LINK, (all, label, url) => (TX_URL.test(url) || CONTRACT_URL.test(url) ? "" : all));
  for (const m of stripped.matchAll(TRUNC)) {
    const key = `${f}:${i + 1}:${m[0]}`;
    if (truncSeen.has(key)) continue;
    truncSeen.add(key);
    const hexMatches = [...fullHex.keys()].filter((h) => h.startsWith(m[1]) && h.endsWith(m[2]));
    if (hexMatches.length === 1) add("PASS", "truncated", m[0], `${f}:${i + 1}`, `resolves to published full value ${hexMatches[0]}`);
    else if (hexMatches.length > 1) add("FAIL", "truncated", m[0], `${f}:${i + 1}`, `ambiguous: ${hexMatches.join(", ")}`);
    else {
      const onchain = [...chainHex.keys()].filter((h) => h.startsWith(m[1]) && h.endsWith(m[2]));
      if (onchain.length === 1) add("PASS", "truncated", m[0], `${f}:${i + 1}`, `resolves to on-chain value ${onchain[0]} (${chainHex.get(onchain[0])})`);
      else add("UNRESOLVED", "truncated", m[0], `${f}:${i + 1}`, `no full value published in repo or found on-chain for documented contracts (${onchain.length} on-chain matches)`);
    }
  }
  for (const m of stripped.matchAll(/(?<![A-Z0-9])(C[A-Z2-7]{3,})(?:…|\.\.\.)([A-Z2-7]{3,})(?![A-Z0-9])/g)) {
    const key = `${f}:${i + 1}:${m[0]}`;
    if (truncSeen.has(key)) continue;
    truncSeen.add(key);
    const matches = [...fullStr].filter((s) => s.length === 56 && s.startsWith(m[1]) && s.endsWith(m[2]));
    add(matches.length === 1 ? "PASS" : "UNRESOLVED", "truncated id", m[0], `${f}:${i + 1}`, matches.length === 1 ? `resolves to ${matches[0]}` : `${matches.length} matching full IDs in repo`);
  }
});

const w = (s, n) => String(s).padEnd(n);
console.log(`CrewCard evidence verification — ${new Date().toISOString()} — files: ${files.join(", ")}`);
console.log([w("STATUS", 11), w("KIND", 20), w("VALUE", 66), w("LOCATION", 44), "DETAIL"].join(" "));
for (const r of rows) console.log([w(r.status, 11), w(r.kind, 20), w(r.value, 66), w(r.where.length > 44 ? r.where.slice(0, 41) + "..." : r.where, 44), r.detail].join(" "));
const cnt = (s) => rows.filter((r) => r.status === s).length;
console.log(`\nTOTAL ${rows.length} checks: ${cnt("PASS")} PASS, ${cnt("FAIL")} FAIL, ${cnt("UNRESOLVED")} UNRESOLVED, ${cnt("INFO")} INFO`);
process.exit(cnt("FAIL") || cnt("UNRESOLVED") ? 1 : 0);
