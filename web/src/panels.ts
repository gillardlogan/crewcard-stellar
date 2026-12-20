// Rendering for the Win-Upgrade panels: comparison strip, receipt/PO anchoring,
// "Try to Break CrewCard" adversarial challenge, and the Finance audit pack.
import { ATTACKS, RECEIPT_PRESETS, type AnchoredReceipt, type AttackId, type AttackResult, type ChainVerification } from "./audit.ts";

type Esc = (s: string) => string;

export interface PanelsView {
  live: boolean;
  sessionReady: boolean;
  busy: boolean;
  anchored: AnchoredReceipt | null;
  anchorNote: string;
  attacks: Partial<Record<AttackId, AttackResult>>;
  attackRunning: AttackId | "all" | null;
  verification: ChainVerification | null;
  verifying: boolean;
  exportNote: string;
  esc: Esc;
  shortHash: (h: string) => string;
  explorerTx: (h: string) => string;
}

function modeTag(live: boolean): string {
  return live ? "Live Stellar Testnet" : "Local Simulation (No Chain Calls)";
}

export function renderCompareStrip(): string {
  return [
    '<section class="section" id="compare">',
    '  <div class="section-head"><div>',
    '    <h2>Where CrewCard sits</h2>',
    '    <p>Built for human finance and ops teams paying B2B contractors and field suppliers. A different job from AI-agent spend guards and from signing every payout with a multisig.</p>',
    '  </div></div>',
    '  <div class="compare-grid">',
    '    <article class="compare-card"><span class="compare-kicker">Slow path</span><h3>3-of-5 multisig on every payout</h3><p>Routine invoices wait until enough signers across time zones come online.</p></article>',
    '    <article class="compare-card"><span class="compare-kicker">Crowded lane</span><h3>AI-agent spend guards</h3><p>Policy vaults that limit what an autonomous agent may spend. A payment they allow is final once made.</p></article>',
    '    <article class="compare-card compare-card-us"><span class="compare-kicker">CrewCard</span><h3>Human B2B field disbursement</h3><ul>',
    '      <li>3-tier routing: instant, optimistic veto window, hard block</li>',
    '      <li>Finance can cancel a Tier 2 payout before any XLM leaves</li>',
    '      <li>Browser P-256 key verified on-chain, no seed phrase to type</li>',
    '      <li>Receipt SHA-256 anchored on-chain, plus an audit pack for accounting</li>',
    '    </ul></article>',
    '  </div>',
    '</section>',
  ].join("\n");
}

export function renderReceiptPanel(v: PanelsView): string {
  const a = v.anchored;
  const presets = RECEIPT_PRESETS.map(
    (p) => '<button type="button" class="preset-btn" data-receipt-preset="' + p.id + '">' + v.esc(p.label) + ' · ' + p.amountXlm + ' XLM</button>'
  ).join("");
  return [
    '<section class="section" id="receipts">',
    '  <div class="section-head"><div>',
    '    <h2>Receipt / PO Anchoring</h2>',
    '    <p>Drop any receipt or purchase order. The browser computes its SHA-256 locally, and that exact 32-byte hash becomes the <span class="mono">invoice_hash</span> of the next payout. The file itself never leaves your browser.</p>',
    '  </div><span class="pill ' + (v.live ? "pill-emerald" : "pill-amber") + '"><span class="dot"></span>' + modeTag(v.live) + '</span></div>',
    '  <div class="panel receipt-panel">',
    '    <div class="receipt-grid">',
    '      <label class="dropzone" id="receipt-dropzone" for="receipt-file">',
    '        <strong>Drop a receipt / PO file here</strong>',
    '        <span>or click to choose a PDF, image, JSON or text file</span>',
    '        <input id="receipt-file" type="file" hidden />',
    '      </label>',
    '      <div>',
    '        <span class="meta-label">Field-contractor PO presets (sample documents)</span>',
    '        <div class="preset-row">' + presets + '</div>',
    a
      ? '        <button type="button" class="btn btn-secondary btn-sm" id="btn-clear-receipt" style="margin-top:10px;">Clear anchored receipt</button>'
      : "",
    '      </div>',
    '    </div>',
    a
      ? '    <div class="anchor-result" id="anchor-result"><div class="anchor-head"><span class="badge badge-ok">ANCHORED</span><strong>' + v.esc(a.label) + '</strong><span class="muted">' + v.esc(a.filename) + ' · ' + a.sizeBytes.toLocaleString() + ' bytes · ' + (a.source === "file" ? "your file" : "sample preset") + '</span></div>' +
        '<div class="hash-box mono" id="anchored-hash">' + a.sha256 + '</div>' +
        '<p class="muted" style="margin:6px 0 0;">SHA-256 computed in this browser with crypto.subtle.digest. The next payout' + (v.live ? " submits this hash as invoice_hash in request_payout_passkey." : " records this hash as invoice_hash in the simulation journal.") + '</p></div>'
      : '    <div class="anchor-result anchor-empty" id="anchor-result"><span class="muted">No receipt anchored. Payouts currently commit SHA-256 of the invoice reference text.</span></div>',
    v.anchorNote ? '    <p class="muted" id="anchor-note">' + v.esc(v.anchorNote) + '</p>' : "",
    '  </div>',
    '</section>',
  ].join("\n");
}

export function renderAttackPanel(v: PanelsView): string {
  const done = ATTACKS.filter((a) => v.attacks[a.id]?.blocked).length;
  const cards = ATTACKS.map((a) => {
    const r = v.attacks[a.id];
    const running = v.attackRunning === a.id || v.attackRunning === "all";
    let body = '<p class="attack-wait muted">Not run yet</p>';
    if (r) {
      const links: string[] = [];
      if (r.txHash) links.push('<a href="' + v.explorerTx(r.txHash) + '" target="_blank" rel="noopener">Failed tx on Stellar Expert ↗</a>');
      for (const t of r.extraTxs ?? []) links.push('<a href="' + v.explorerTx(t.hash) + '" target="_blank" rel="noopener">' + v.esc(t.label) + ' ↗</a>');
      const proofLabel =
        r.proof === "submitted-failed-tx"
          ? "Recorded on the Testnet ledger as a failed transaction"
          : r.proof === "rpc-simulation"
            ? "Live Soroban RPC simulateTransaction against the session contract (not included in a ledger)"
            : "Local Simulation (No Chain Calls)";
      body = [
        '<div class="attack-outcome"><span class="badge ' + (r.blocked ? "badge-blocked" : "badge-bad") + '">' + (r.blocked ? "BLOCKED" : "NOT BLOCKED") + '</span><code class="attack-code">' + v.esc(r.outcome) + '</code></div>',
        '<div class="attack-zero">' + (r.treasuryBefore === r.treasuryAfter ? "0 XLM left treasury" : "Treasury changed: " + v.esc(r.treasuryBefore) + " → " + v.esc(r.treasuryAfter)) + ' <span class="muted">(held ' + v.esc(r.treasuryAfter) + ')</span></div>',
        '<p class="attack-detail">' + v.esc(r.detail) + '</p>',
        '<p class="attack-proof muted">' + proofLabel + '</p>',
        links.length ? '<div class="attack-links">' + links.join(" · ") + '</div>' : "",
      ].join("");
    } else if (running && v.attackRunning) {
      body = '<p class="attack-wait">Running…</p>';
    }
    return [
      '<article class="attack-card' + (r ? (r.blocked ? " is-blocked" : " is-bad") : "") + '" id="attack-' + a.id + '">',
      '  <div class="attack-top"><span class="attack-n">' + a.n + '</span><h3>' + v.esc(a.title) + '</h3></div>',
      '  <p class="attack-vector">' + v.esc(a.vector) + '</p>',
      '  <p class="attack-expected muted">Expected: <span class="mono">' + v.esc(a.expected) + '</span></p>',
      '  <div class="attack-body">' + body + '</div>',
      '  <p class="attack-explain muted">' + v.esc(a.explain) + '</p>',
      '  <button type="button" class="btn btn-secondary btn-sm" data-attack="' + a.id + '"' + (v.busy ? " disabled" : "") + '>Run attack ' + a.n + '</button>',
      '</article>',
    ].join("\n");
  }).join("\n");
  return [
    '<section class="section" id="attacks">',
    '  <div class="section-head"><div>',
    '    <h2>Try to Break CrewCard</h2>',
    '    <p>Five adversarial payout attempts against the ' + (v.live ? "live session contract on Stellar Testnet" : "local simulation mirror") + '. Each one should be refused before any XLM leaves the treasury.</p>',
    '  </div><div class="attack-actions"><span class="pill ' + (done === 5 ? "pill-emerald" : "pill-amber") + '" id="attack-score"><span class="dot"></span>' + done + ' / 5 blocked</span>',
    '  <button type="button" class="btn btn-primary btn-sm" id="btn-run-all-attacks"' + (v.busy ? " disabled" : "") + '>Run All 5 Attacks</button></div></div>',
    v.live && !v.sessionReady ? '  <div class="mode-note mode-note-live">Launch a Live Testnet Session in the workspace above first. The attacks then run against that session contract.</div>' : "",
    '  <div class="attack-grid">',
    cards,
    '  </div>',
    '</section>',
  ].join("\n");
}

export function renderAuditPanel(v: PanelsView): string {
  const ver = v.verification;
  let badge = '<span class="badge badge-idle" id="verify-badge">NOT VERIFIED YET</span>';
  let detail = '<p class="muted">Reads ' + (v.live ? "the live journal_head and journal_seq from Soroban, pulls every journal event for the session contract, and" : "takes the simulation journal and") + ' recomputes the SHA-256 hash chain in your browser.</p>';
  if (v.verifying) badge = '<span class="badge badge-idle" id="verify-badge">VERIFYING…</span>';
  else if (ver) {
    badge = ver.ok
      ? '<span class="badge badge-ok" id="verify-badge">' + (v.live ? "CHAIN VERIFIED — LOCAL SHA-256 MATCHES SOROBAN" : "CHAIN VERIFIED — LOCAL SIMULATION JOURNAL") + '</span>'
      : '<span class="badge badge-bad" id="verify-badge">CHAIN MISMATCH</span>';
    const rows = ver.steps
      .map((s) => '<tr><td>#' + s.seq + '</td><td>' + v.esc(s.action) + '</td><td class="mono">' + v.shortHash(s.expectedHead) + '</td><td class="mono">' + v.shortHash(s.recordedHead) + '</td><td>' + (s.match ? "✓" : "✗") + '</td></tr>')
      .join("");
    detail = [
      '<div class="verify-grid">',
      '  <div><span class="meta-label">' + (v.live ? "Soroban journal_seq" : "Simulation journal_seq") + '</span><div class="mono big">#' + ver.recordedSeq + '</div></div>',
      '  <div><span class="meta-label">Entries recomputed</span><div class="mono big">' + ver.entriesSeen + '</div></div>',
      '</div>',
      '<span class="meta-label">' + (v.live ? "On-chain journal_head (get_journal_head)" : "Simulation journal head") + '</span><div class="hash-box mono" id="verify-onchain-head">' + ver.recordedHead + '</div>',
      '<span class="meta-label">Recomputed in this browser</span><div class="hash-box mono" id="verify-local-head">' + ver.recomputedHead + '</div>',
      '<p class="muted">' + v.esc(ver.reason) + '</p>',
      rows ? '<div class="table-wrap"><table class="data-table verify-table"><thead><tr><th>Seq</th><th>Action</th><th>Recomputed head</th><th>' + (v.live ? "Event head on Soroban" : "Recorded head") + '</th><th>Match</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : "",
    ].join("\n");
  }
  return [
    '<section class="section" id="audit">',
    '  <div class="section-head"><div>',
    '    <h2>Finance Audit Pack</h2>',
    '    <p>Independently verify the disbursement hash chain, then export a reconciliation CSV for Xero / QuickBooks and a verifiable JSON proof bundle.</p>',
    '  </div><span class="pill ' + (v.live ? "pill-emerald" : "pill-amber") + '"><span class="dot"></span>' + modeTag(v.live) + '</span></div>',
    '  <div class="panel audit-panel">',
    '    <div class="audit-verify-head"><button type="button" class="btn btn-primary btn-sm" id="btn-verify-chain"' + (v.busy ? " disabled" : "") + '>Verify On-Chain Audit Hash</button>' + badge + '</div>',
    '    <div id="verify-detail">' + detail + '</div>',
    '    <div class="audit-export">',
    '      <button type="button" class="btn btn-secondary btn-sm" id="btn-export-csv"' + (v.busy ? " disabled" : "") + '>Export Accounting CSV</button>',
    '      <button type="button" class="btn btn-secondary btn-sm" id="btn-export-json"' + (v.busy ? " disabled" : "") + '>Export Verifiable JSON Audit Pack</button>',
    '      <span class="muted" id="export-note">' + v.esc(v.exportNote || "crewcard-reconciliation.csv · crewcard-audit-pack.json") + '</span>',
    '    </div>',
    '  </div>',
    '</section>',
  ].join("\n");
}
