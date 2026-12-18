import "./styles.css";
import {
  ContractError,
  DEMO_PAYEES,
  type SandboxState,
  createInitialState,
  executeClaimPayout,
  executeRequestPayout,
  executeVetoPayout,
  formatXlm,
  getAvailableBalance,
  previewTier,
  setPolicyFrozen,
  sha256Hex,
  shortAddr,
  shortHash,
  xlmToStroops,
} from "./engine";
import {
  enrollBrowserPasskey,
  hasEnrolledWebAuthn,
  signPayoutPayload,
} from "./passkey";
import {
  CONTRACT_ID,
  EXPLORER_TX_BASE,
  type LiveRpcStatus,
  STELLAR_LAB_URL,
  VERIFIED_TESTNET_SNAPSHOT,
  VERIFIED_TESTNET_TXS,
  WASM_SHA256,
  XLM_SAC_ID,
  fetchLiveTestnetStatus,
} from "./testnet";

interface ComposerForm {
  policyId: string;
  payee: string;
  amountXlm: string;
  invoiceRef: string;
  note: string;
  authMode: "passkey" | "delegate";
}

interface BannerState {
  kind: "ok" | "warn" | "err";
  title: string;
  detail: string;
  code?: string;
}

const COPY_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`;
const CHECK_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
const LOGO_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3"></rect><line x1="2" y1="10" x2="22" y2="10"></line></svg>`;

let state: SandboxState = createInitialState();
let form: ComposerForm = {
  policyId: "ops_b2b",
  payee: DEMO_PAYEES[0].address,
  amountXlm: "40",
  invoiceRef: "INV-2026-OPS-001:Design-Sprint-14",
  note: "Sprint 14 design retainer",
  authMode: "passkey",
};
let invoiceHashPreview = "";
let banner: BannerState | null = null;
let rpcStatus: LiveRpcStatus = {
  live: false,
  note: "Checking live Stellar Testnet RPC…",
};
let copiedKey: string | null = null;
let passkeyNotice = "";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function refreshInvoiceHash(): Promise<void> {
  invoiceHashPreview = await sha256Hex(form.invoiceRef.trim() || "INV-UNTITLED");
  const el = document.getElementById("invoice-hash-preview");
  if (el) el.textContent = invoiceHashPreview;
}

function updateTierPreviewDom(): void {
  const el = document.getElementById("tier-preview-box");
  if (!el) return;
  const amt = xlmToStroops(Number(form.amountXlm));
  const preview = previewTier(state, form.policyId, form.payee, amt);
  el.className = `tier-preview t${preview.tier}`;
  el.innerHTML = `<span>${escapeHtml(preview.reason)}</span><span class="mono">Tier ${preview.tier}</span>`;
}

function actionPill(action: string): string {
  if (action === "InstantPaid" || action === "PayoutClaimed" || action.includes("Instant") || action.includes("Claim")) {
    return `<span class="pill pill-emerald">${escapeHtml(action)}</span>`;
  }
  if (action === "PendingQueued" || action.includes("Queue")) {
    return `<span class="pill pill-amber">${escapeHtml(action)}</span>`;
  }
  if (action === "PayoutVetoed" || action.includes("Veto")) {
    return `<span class="pill pill-rose">${escapeHtml(action)}</span>`;
  }
  return `<span class="pill">${escapeHtml(action)}</span>`;
}

function render(): void {
  const root = document.getElementById("app");
  if (!root) return;

  const available = getAvailableBalance(state);
  const activePendingCount = state.pending.filter((p) => p.status === "Pending").length;
  const amtStroops = xlmToStroops(Number(form.amountXlm));
  const preview = previewTier(state, form.policyId, form.payee, amtStroops);

  root.innerHTML = `
    <header class="topbar">
      <div class="container topbar-inner">
        <a class="brand" href="#">
          <span class="brand-mark">${LOGO_SVG}</span>
          <span>CrewCard</span>
        </a>
        <div class="topbar-right">
          <nav class="nav-links" aria-label="Primary">
            <a href="#rail">3-Tier Rail</a>
            <a href="#sandbox">Live Sandbox</a>
            <a href="#journal">SHA-256 Journal</a>
            <a href="#testnet">Testnet Proof</a>
          </nav>
          <span class="pill pill-testnet"><span class="dot"></span>Stellar Testnet Only</span>
          <button type="button" class="btn btn-secondary" id="btn-reset">Reset Sandbox</button>
        </div>
      </div>
    </header>

    <main class="container">
      <section class="hero" id="rail">
        <div class="hero-eyebrow">Protocol 30 · Passkey Smart-Account Treasury</div>
        <h1>B2B contractor payouts that don't wait on Finance—and can't drain the treasury.</h1>
        <p class="hero-sub">
          CrewCard replaces slow 3-of-5 multisigs and risky hot wallets with <strong>3-Tier Optimistic Spend Governance</strong> on Stellar Soroban. Built for wallet-native contractors, global agencies, and field cash-out anchors—not retail card swipes.
        </p>

        <div class="tier-rail">
          <article class="tier-card">
            <div class="tier-card-top">
              <span class="pill pill-emerald"><span class="dot"></span>Tier 1 · Instant</span>
              <span class="tier-range">amount ≤ instant_cap</span>
            </div>
            <h3>Zero-wait routine payouts</h3>
            <p>Ops or field lead signs with a P-256 passkey and SHA-256 invoice hash. Approved contractor settles immediately without waking Finance.</p>
          </article>

          <article class="tier-card">
            <div class="tier-card-top">
              <span class="pill pill-amber"><span class="dot"></span>Tier 2 · Optimistic Veto</span>
              <span class="tier-range">instant_cap &lt; amount ≤ veto_cap</span>
            </div>
            <h3>Escrowed with 1-tap Finance Veto</h3>
            <p>Larger invoices lock in a short on-chain countdown. If Finance stays silent, the contractor auto-claims; if suspicious, 1 tap cancels before 1 stroop leaves.</p>
          </article>

          <article class="tier-card">
            <div class="tier-card-top">
              <span class="pill pill-rose"><span class="dot"></span>Tier 3 · Hard Block</span>
              <span class="tier-range">&gt; veto_cap or unapproved payee</span>
            </div>
            <h3>Atomic on-chain refusal</h3>
            <p>Unapproved wallets, over-cap amounts, exhausted period budgets, or frozen policies fail atomically inside Soroban with typed contract error codes.</p>
          </article>
        </div>
      </section>

      <section class="section" id="sandbox">
        <div class="section-head">
          <div>
            <h2>Interactive 3-Tier Sandbox</h2>
            <p>Deterministic mirror of deployed Soroban contract <span class="mono">${shortAddr(CONTRACT_ID)}</span> with live Web Crypto SHA-256 &amp; P-256 signing.</p>
          </div>
          <span class="pill pill-indigo mono">Journal Head #${state.journalSeq} · ${shortHash(state.journalHead)}</span>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Treasury Held</div>
            <div class="kpi-value" id="kpi-held">${formatXlm(state.heldBalance)}</div>
            <div class="kpi-sub">Total SAC balance in contract</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Escrowed (Tier 2)</div>
            <div class="kpi-value" id="kpi-reserved">${formatXlm(state.reservedBalance)}</div>
            <div class="kpi-sub">${activePendingCount} pending veto window${activePendingCount === 1 ? "" : "s"}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Available Balance</div>
            <div class="kpi-value" id="kpi-available">${formatXlm(available)}</div>
            <div class="kpi-sub">Held minus escrowed funds</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Total Disbursed</div>
            <div class="kpi-value" id="kpi-disbursed">${formatXlm(state.totalDisbursed)}</div>
            <div class="kpi-sub">Settled across Tier 1 &amp; claimed Tier 2</div>
          </div>
        </div>

        <div class="sandbox-grid">
          <div class="panel">
            <div class="panel-header">
              <h3 class="panel-title">Payout Composer</h3>
              <span class="pill">1-Click Judge Presets</span>
            </div>

            <div class="preset-bar">
              <button type="button" class="preset-btn" data-preset="t1">1. Tier 1 Instant (40 XLM)</button>
              <button type="button" class="preset-btn" data-preset="t2-claim">2. Tier 2 Queue → Claim (120 XLM)</button>
              <button type="button" class="preset-btn" data-preset="t2-veto">3. Tier 2 Queue → Veto (90 XLM)</button>
              <button type="button" class="preset-btn" data-preset="t3-payee">4. Tier 3 Unapproved (#10)</button>
              <button type="button" class="preset-btn" data-preset="t3-cap">5. Tier 3 Over Cap (#11)</button>
            </div>

            <form id="payout-form">
              <div class="field-grid">
                <div class="field">
                  <label for="inp-policy">Disbursement Policy</label>
                  <select id="inp-policy">
                    ${Object.values(state.policies)
                      .map(
                        (p) =>
                          `<option value="${p.policyId}" ${form.policyId === p.policyId ? "selected" : ""}>${p.policyId === "ops_b2b" ? "Ops · Contractors (ops_b2b)" : "Field · Relief (field_ops)"}</option>`
                      )
                      .join("")}
                  </select>
                </div>

                <div class="field">
                  <label for="inp-amount">Amount (XLM)</label>
                  <input id="inp-amount" type="number" min="0" step="1" value="${escapeHtml(form.amountXlm)}" required />
                </div>
              </div>

              <div class="field">
                <label for="inp-payee">Recipient Wallet (B2B Contractor / Field Anchor)</label>
                <select id="inp-payee">
                  ${DEMO_PAYEES.map(
                    (payee) =>
                      `<option value="${payee.address}" ${form.payee === payee.address ? "selected" : ""}>${escapeHtml(payee.name)} · ${shortAddr(payee.address)}</option>`
                  ).join("")}
                </select>
              </div>

              <div class="field-grid">
                <div class="field">
                  <label for="inp-invoice">Invoice Reference (SHA-256)</label>
                  <input id="inp-invoice" type="text" value="${escapeHtml(form.invoiceRef)}" required />
                </div>
                <div class="field">
                  <label for="inp-note">Disbursement Memo</label>
                  <input id="inp-note" type="text" value="${escapeHtml(form.note)}" />
                </div>
              </div>

              <div class="field">
                <label>On-Chain Invoice Commitment (SHA-256)</label>
                <div class="hash-box" id="invoice-hash-preview">${escapeHtml(invoiceHashPreview || "Computing…")}</div>
              </div>

              <div class="tier-preview t${preview.tier}" id="tier-preview-box">
                <span>${escapeHtml(preview.reason)}</span>
                <span class="mono">Tier ${preview.tier}</span>
              </div>

              <div class="auth-row">
                <div class="segmented" role="group" aria-label="Authentication mode">
                  <button type="button" data-auth="passkey" class="${form.authMode === "passkey" ? "active" : ""}">Passkey P-256</button>
                  <button type="button" data-auth="delegate" class="${form.authMode === "delegate" ? "active" : ""}">Delegate Signer</button>
                </div>
                <button type="button" class="btn btn-secondary" id="btn-enroll-pk">
                  ${hasEnrolledWebAuthn() ? "WebAuthn Enrolled ✓" : "Enroll Browser Passkey"}
                </button>
              </div>
              ${passkeyNotice ? `<p class="kpi-sub" style="margin:-6px 0 12px;">${escapeHtml(passkeyNotice)}</p>` : ""}

              <button type="submit" class="btn btn-primary" id="btn-submit-payout">
                Sign &amp; Submit Payout
              </button>
            </form>

            ${
              banner
                ? `<div class="banner banner-${banner.kind}" id="sandbox-banner" role="status">
                    <strong>${escapeHtml(banner.title)}</strong><br />
                    ${escapeHtml(banner.detail)}
                    ${banner.code ? `<code class="banner-code">${escapeHtml(banner.code)}</code>` : ""}
                  </div>`
                : ""
            }
          </div>

          <div class="stack">
            <div class="panel">
              <div class="panel-header">
                <h3 class="panel-title">Live Veto-Window Queue</h3>
                <span class="pill mono" id="ledger-pill">Ledger #${state.currentLedger.toLocaleString()}</span>
              </div>

              <div class="ledger-bar">
                <span style="font-size:12.5px;color:var(--ink-secondary);">Auto-ticks every 5s (Stellar ledger pace)</span>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-secondary" id="btn-tick-1">+1 Ledger</button>
                  <button type="button" class="btn btn-secondary" id="btn-tick-6">Fast-Forward +6 Ledgers</button>
                </div>
              </div>

              <div class="queue-list" id="queue-list">
                ${
                  state.pending.length === 0
                    ? `<div class="empty-state">No Tier-2 payouts queued yet. Run <strong>Preset 2</strong> or <strong>Preset 3</strong> to test the live veto countdown.</div>`
                    : state.pending
                        .map((item) => {
                          const total = Math.max(1, item.unlockLedger - item.createdLedger);
                          const elapsed = Math.max(0, Math.min(total, state.currentLedger - item.createdLedger));
                          const remaining = Math.max(0, item.unlockLedger - state.currentLedger);
                          const pct = Math.round((elapsed / total) * 100);
                          const isPending = item.status === "Pending";
                          const canVeto = isPending && remaining > 0;
                          const canClaim = isPending && remaining === 0;
                          const pillClass =
                            item.status === "Claimed"
                              ? "pill-emerald"
                              : item.status === "Vetoed"
                                ? "pill-rose"
                                : remaining === 0
                                  ? "pill-emerald"
                                  : "pill-amber";
                          const statusLabel =
                            item.status === "Pending"
                              ? remaining === 0
                                ? "Unlocked · Ready to Claim"
                                : `Veto Window · ${remaining} ledger${remaining === 1 ? "" : "s"} left`
                              : item.status;

                          return `<div class="queue-item" data-disbursement="${item.disbursementId}">
                            <div class="queue-top">
                              <strong>#${item.disbursementId} · ${formatXlm(item.amount)}</strong>
                              <span class="pill ${pillClass}">${escapeHtml(statusLabel)}</span>
                            </div>
                            <div class="queue-meta">
                              ${escapeHtml(item.payeeName)} · Policy <span class="mono">${item.policyId}</span><br />
                              Invoice <span class="mono">${shortHash(item.invoiceHash)}</span> · Unlock <span class="mono">#${item.unlockLedger.toLocaleString()}</span>
                            </div>
                            <div class="progress-track">
                              <div class="progress-fill ${item.status === "Claimed" || canClaim ? "emerald" : item.status === "Vetoed" ? "rose" : "amber"}" style="width:${item.status === "Pending" ? pct : 100}%"></div>
                            </div>
                            <div class="queue-actions">
                              <span class="mono" style="font-size:11.5px;color:var(--ink-muted);">${escapeHtml(item.authLabel)}</span>
                              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                                <button type="button" class="btn btn-veto" data-veto="${item.disbursementId}" ${canVeto ? "" : "disabled"}>1-Tap Finance Veto</button>
                                <button type="button" class="btn btn-claim" data-claim="${item.disbursementId}" ${canClaim ? "" : "disabled"}>Claim Payout</button>
                              </div>
                            </div>
                          </div>`;
                        })
                        .join("")
                }
              </div>
            </div>

            <div class="panel">
              <div class="panel-header">
                <h3 class="panel-title">Policies &amp; Finance Controls</h3>
                <span class="pill">1-Tap Freeze</span>
              </div>
              <div class="queue-list">
                ${Object.values(state.policies)
                  .map((p) => {
                    const pct = Number((p.periodSpent * 100n) / (p.periodCap > 0n ? p.periodCap : 1n));
                    return `<div class="policy-item" data-policy="${p.policyId}">
                      <div class="policy-top">
                        <div>
                          <strong>${escapeHtml(p.label)}</strong>
                          <div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(p.managerName)} · <span class="mono">${p.policyId}</span></div>
                        </div>
                        <div style="display:flex;align-items:center;gap:8px;">
                          <span class="pill ${p.frozen ? "pill-rose" : "pill-emerald"}">${p.frozen ? "Frozen" : "Active"}</span>
                          <button type="button" class="btn btn-secondary" data-freeze="${p.policyId}">${p.frozen ? "Unfreeze" : "Freeze"}</button>
                        </div>
                      </div>
                      <div class="policy-caps">
                        <span>Instant ≤ ${formatXlm(p.instantCap)}</span>
                        <span>Veto ≤ ${formatXlm(p.vetoCap)}</span>
                        <span>Period ${formatXlm(p.periodSpent)} / ${formatXlm(p.periodCap)}</span>
                        <span>Window ${p.vetoWindowLedgers} ledgers</span>
                      </div>
                      <div class="progress-track">
                        <div class="progress-fill" style="width:${Math.min(100, pct)}%"></div>
                      </div>
                    </div>`;
                  })
                  .join("")}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="section" id="journal">
        <div class="panel">
          <div class="panel-header">
            <div>
              <h3 class="panel-title">SHA-256 Disbursement Journal</h3>
              <p style="margin:3px 0 0;font-size:13px;color:var(--ink-secondary);">Every instant settlement, Tier-2 escrow, Finance veto, and optimistic claim extends the cryptographic hash chain.</p>
            </div>
            <span class="pill mono">Head: ${shortHash(state.journalHead)}</span>
          </div>
          ${
            state.journal.length === 0
              ? `<div class="empty-state">No journal events yet. Submit any Tier-1 or Tier-2 payout above to watch the SHA-256 chain extend.</div>`
              : `<div class="table-wrap">
                  <table class="data-table">
                    <thead>
                      <tr>
                        <th>Seq</th>
                        <th>Action</th>
                        <th>Amount</th>
                        <th>Payee &amp; Policy</th>
                        <th>Invoice SHA-256</th>
                        <th>Chain (Prev → Head)</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${state.journal
                        .map(
                          (e) => `<tr>
                            <td data-label="Seq" class="mono">#${e.seq}</td>
                            <td data-label="Action">${actionPill(e.action)}</td>
                            <td data-label="Amount" class="mono"><strong>${formatXlm(e.amount)}</strong></td>
                            <td data-label="Payee">${escapeHtml(e.payeeName)}<br /><span class="mono" style="font-size:11.5px;color:var(--ink-muted);">${e.policyId} · L${e.ledger.toLocaleString()}</span></td>
                            <td data-label="Invoice" class="mono" style="font-size:12px;">${shortHash(e.invoiceHash)}</td>
                            <td data-label="Chain" class="mono" style="font-size:11.5px;color:var(--ink-secondary);">${shortHash(e.prevHash)} → <strong>${shortHash(e.headHash)}</strong></td>
                          </tr>`
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>`
          }
        </div>
      </section>

      <section class="section" id="testnet">
        <div class="section-head">
          <div>
            <h2>Live Stellar Testnet Proof</h2>
            <p>Deployed Protocol 30 Soroban contract with 11 real on-chain transactions and 2 verified Tier-3 hard-block simulations.</p>
          </div>
          <span class="pill ${rpcStatus.live ? "pill-emerald" : "pill-amber"}" id="rpc-status-pill">
            <span class="dot"></span>${escapeHtml(rpcStatus.note)}
          </span>
        </div>

        <div class="panel">
          <div class="meta-grid">
            <div class="meta-card">
              <div class="meta-label">Deployed Contract ID (Testnet)</div>
              <div class="meta-val-row">
                <span class="meta-val">${CONTRACT_ID}</span>
                <button type="button" class="copy-btn" data-copy="contract" data-copy-val="${CONTRACT_ID}">
                  ${copiedKey === "contract" ? CHECK_SVG + "Copied" : COPY_SVG + "Copy"}
                </button>
              </div>
              <div style="margin-top:8px;">
                <a class="tx-link" href="${STELLAR_LAB_URL}" target="_blank" rel="noopener noreferrer">Open in Stellar Lab ↗</a>
              </div>
            </div>

            <div class="meta-card">
              <div class="meta-label">Reproducible WASM SHA-256 (30,027 B)</div>
              <div class="meta-val-row">
                <span class="meta-val">${WASM_SHA256}</span>
                <button type="button" class="copy-btn" data-copy="wasm" data-copy-val="${WASM_SHA256}">
                  ${copiedKey === "wasm" ? CHECK_SVG + "Copied" : COPY_SVG + "Copy"}
                </button>
              </div>
              <div style="margin-top:8px;font-size:12px;color:var(--ink-muted);">
                Native XLM SAC: <span class="mono">${shortAddr(XLM_SAC_ID)}</span>
              </div>
            </div>
          </div>

          <div class="kpi-grid" style="margin-bottom:16px;">
            <div class="kpi-card">
              <div class="kpi-label">On-Chain Held</div>
              <div class="kpi-value">${VERIFIED_TESTNET_SNAPSHOT.heldXlm}</div>
              <div class="kpi-sub">500 − 40 − 120 XLM</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">On-Chain Disbursed</div>
              <div class="kpi-value">${VERIFIED_TESTNET_SNAPSHOT.disbursedXlm}</div>
              <div class="kpi-sub">Tier 1 (40) + Tier 2 Claim (120)</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">Finance Veto Saved</div>
              <div class="kpi-value">90 XLM</div>
              <div class="kpi-sub">0 stroops left treasury</div>
            </div>
            <div class="kpi-card">
              <div class="kpi-label">On-Chain Journal</div>
              <div class="kpi-value">#${VERIFIED_TESTNET_SNAPSHOT.journalSeq}</div>
              <div class="kpi-sub mono">${shortHash(VERIFIED_TESTNET_SNAPSHOT.journalHead)}</div>
            </div>
          </div>

          <div class="sim-grid">
            ${VERIFIED_TESTNET_SNAPSHOT.tier3Simulations
              .map(
                (sim) => `<div class="sim-card">
                  <strong>Tier 3 Verified Refusal · ${escapeHtml(sim.label)}</strong>
                  <code>${escapeHtml(sim.error)}</code>
                </div>`
              )
              .join("")}
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Tier</th>
                  <th>Contract Call</th>
                  <th>Verified Outcome</th>
                  <th>Stellar Expert (Testnet)</th>
                </tr>
              </thead>
              <tbody>
                ${VERIFIED_TESTNET_TXS.map(
                  (tx) => `<tr>
                    <td data-label="#" class="mono">${tx.step}</td>
                    <td data-label="Tier">${actionPill(tx.tierBadge)}</td>
                    <td data-label="Call" class="mono"><strong>${escapeHtml(tx.action)}</strong></td>
                    <td data-label="Outcome">${escapeHtml(tx.details)}</td>
                    <td data-label="Explorer">
                      <a class="tx-link" href="${EXPLORER_TX_BASE}${tx.hash}" target="_blank" rel="noopener noreferrer">
                        ${shortHash(tx.hash)} ↗
                      </a>
                    </td>
                  </tr>`
                ).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <footer class="footer">
        <span><strong>CrewCard</strong> — 3-Tier Optimistic Spend Governance on Stellar Protocol 30 (Testnet-only unaudited prototype).</span>
        <span>Apache-2.0 · Zero mainnet claims · Built for Stellar Hacks: Full Orbit.</span>
      </footer>
    </main>
  `;

  bindEvents();
}

async function submitPayout(): Promise<void> {
  const amountStroops = xlmToStroops(Number(form.amountXlm));
  let authLabel = "Delegate Signer (Ed25519)";
  let sigPreview = "delegate-auth";

  if (form.authMode === "passkey") {
    const sig = await signPayoutPayload(
      `${CONTRACT_ID}|${form.policyId}|${form.payee}|${amountStroops.toString()}|${form.invoiceRef}`
    );
    authLabel = sig.label;
    sigPreview = sig.signatureHex.slice(0, 16);
  }

  try {
    const outcome = await executeRequestPayout(state, {
      policyId: form.policyId,
      payee: form.payee,
      amount: amountStroops,
      invoiceRef: form.invoiceRef,
      note: form.note,
      authLabel,
      signaturePreview: sigPreview,
    });

    if (outcome.tier === 1) {
      banner = {
        kind: "ok",
        title: `Tier 1 Instant Settled · ${formatXlm(amountStroops)}`,
        detail: `Transferred immediately to ${shortAddr(form.payee)} via ${authLabel}. Journal #${outcome.journalEntry.seq} updated.`,
        code: `invoice_hash=${shortHash(outcome.journalEntry.invoiceHash)} · sig=${sigPreview}…`,
      };
    } else {
      banner = {
        kind: "warn",
        title: `Tier 2 Escrowed · Disbursement #${outcome.disbursementId} (${formatXlm(amountStroops)})`,
        detail: `Locked in 6-ledger optimistic veto window until ledger #${outcome.unlockLedger.toLocaleString()}. Finance can 1-tap Veto now, or click Fast-Forward +6 Ledgers to Claim.`,
        code: `invoice_hash=${shortHash(outcome.journalEntry.invoiceHash)} · sig=${sigPreview}…`,
      };
    }
  } catch (err) {
    if (err instanceof ContractError) {
      banner = {
        kind: "err",
        title: `Tier 3 Hard Block · Rejected On-Chain`,
        detail: err.message,
        code: err.hostErrorLabel,
      };
    } else {
      banner = {
        kind: "err",
        title: "Payout failed",
        detail: String(err),
      };
    }
  }
  render();
}

function bindEvents(): void {
  document.getElementById("btn-reset")?.addEventListener("click", () => {
    state = createInitialState();
    banner = {
      kind: "ok",
      title: "Sandbox reset",
      detail: "Treasury restored to 500 XLM with fresh ops_b2b and field_ops policies.",
    };
    render();
  });

  document.getElementById("inp-policy")?.addEventListener("change", (e) => {
    form.policyId = (e.target as HTMLSelectElement).value;
    updateTierPreviewDom();
  });

  document.getElementById("inp-payee")?.addEventListener("change", (e) => {
    form.payee = (e.target as HTMLSelectElement).value;
    updateTierPreviewDom();
  });

  document.getElementById("inp-amount")?.addEventListener("input", (e) => {
    form.amountXlm = (e.target as HTMLInputElement).value;
    updateTierPreviewDom();
  });

  document.getElementById("inp-invoice")?.addEventListener("input", (e) => {
    form.invoiceRef = (e.target as HTMLInputElement).value;
    void refreshInvoiceHash();
  });

  document.getElementById("inp-note")?.addEventListener("input", (e) => {
    form.note = (e.target as HTMLInputElement).value;
  });

  document.querySelectorAll<HTMLButtonElement>("[data-auth]").forEach((btn) => {
    btn.addEventListener("click", () => {
      form.authMode = btn.dataset.auth === "delegate" ? "delegate" : "passkey";
      render();
    });
  });

  document.getElementById("btn-enroll-pk")?.addEventListener("click", async () => {
    const res = await enrollBrowserPasskey();
    passkeyNotice = res.message;
    render();
  });

  document.getElementById("payout-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    void submitPayout();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const p = btn.dataset.preset;
      if (p === "t1") {
        form = {
          ...form,
          policyId: "ops_b2b",
          payee: DEMO_PAYEES[0].address,
          amountXlm: "40",
          invoiceRef: "INV-2026-OPS-001:Design-Sprint-14",
          note: "Sprint 14 design retainer",
        };
      } else if (p === "t2-claim") {
        form = {
          ...form,
          policyId: "ops_b2b",
          payee: DEMO_PAYEES[0].address,
          amountXlm: "120",
          invoiceRef: "INV-2026-OPS-002:Backend-Audit",
          note: "Backend audit milestone",
        };
      } else if (p === "t2-veto") {
        form = {
          ...form,
          policyId: "field_ops",
          payee: DEMO_PAYEES[1].address,
          amountXlm: "90",
          invoiceRef: "INV-2026-FLD-001:Suspicious-Duplicate",
          note: "Duplicate relief batch",
        };
      } else if (p === "t3-payee") {
        form = {
          ...form,
          policyId: "ops_b2b",
          payee: DEMO_PAYEES[2].address,
          amountXlm: "10",
          invoiceRef: "INV-2026-BLOCK-001",
          note: "Unapproved external wallet",
        };
      } else if (p === "t3-cap") {
        form = {
          ...form,
          policyId: "ops_b2b",
          payee: DEMO_PAYEES[0].address,
          amountXlm: "250",
          invoiceRef: "INV-2026-BLOCK-002",
          note: "Over 200 XLM hard veto cap",
        };
      }
      await refreshInvoiceHash();
      await submitPayout();
    });
  });

  document.getElementById("btn-tick-1")?.addEventListener("click", () => {
    state.currentLedger += 1;
    render();
  });

  document.getElementById("btn-tick-6")?.addEventListener("click", () => {
    state.currentLedger += 6;
    render();
  });

  document.querySelectorAll<HTMLButtonElement>("[data-veto]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.veto);
      try {
        const item = await executeVetoPayout(state, id);
        banner = {
          kind: "ok",
          title: `Finance Vetoed Disbursement #${item.disbursementId}`,
          detail: `Released ${formatXlm(item.amount)} escrow back to available treasury. 0 stroops left the contract.`,
        };
      } catch (err) {
        banner = {
          kind: "err",
          title: "Veto rejected",
          detail: err instanceof Error ? err.message : String(err),
          code: err instanceof ContractError ? err.hostErrorLabel : undefined,
        };
      }
      render();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-claim]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = Number(btn.dataset.claim);
      try {
        const item = await executeClaimPayout(state, id);
        banner = {
          kind: "ok",
          title: `Optimistic Claim Settled · #${item.disbursementId} (${formatXlm(item.amount)})`,
          detail: `Veto window elapsed with no Finance objection — ${formatXlm(item.amount)} transferred to ${item.payeeName}.`,
        };
      } catch (err) {
        banner = {
          kind: "err",
          title: "Claim rejected",
          detail: err instanceof Error ? err.message : String(err),
          code: err instanceof ContractError ? err.hostErrorLabel : undefined,
        };
      }
      render();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-freeze]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const pid = btn.dataset.freeze!;
      const cur = state.policies[pid];
      if (!cur) return;
      setPolicyFrozen(state, pid, !cur.frozen);
      banner = {
        kind: cur.frozen ? "warn" : "ok",
        title: cur.frozen ? `Policy ${pid} Frozen` : `Policy ${pid} Unfrozen`,
        detail: cur.frozen
          ? "All new payout requests on this policy are now hard-blocked (#5 PolicyFrozen)."
          : "Policy is active again.",
      };
      render();
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const key = btn.dataset.copy ?? "";
      const val = btn.dataset.copyVal ?? "";
      try {
        await navigator.clipboard.writeText(val);
      } catch {
        // Ignore clipboard denial in headless mode
      }
      copiedKey = key;
      render();
      setTimeout(() => {
        if (copiedKey === key) {
          copiedKey = null;
          render();
        }
      }, 1800);
    });
  });
}

async function boot(): Promise<void> {
  invoiceHashPreview = await sha256Hex(form.invoiceRef);
  render();

  const status = await fetchLiveTestnetStatus();
  rpcStatus = status;
  if (status.live && status.latestLedger && status.latestLedger > state.currentLedger) {
    state.currentLedger = status.latestLedger;
    for (const p of Object.values(state.policies)) {
      p.periodStart = status.latestLedger;
    }
  }
  render();

  // Gentle 5-second Stellar ledger clock
  setInterval(() => {
    state.currentLedger += 1;
    const pill = document.getElementById("ledger-pill");
    if (pill) pill.textContent = `Ledger #${state.currentLedger.toLocaleString()}`;
    if (state.pending.some((p) => p.status === "Pending")) {
      render();
    }
  }, 5000);
}

void boot();
