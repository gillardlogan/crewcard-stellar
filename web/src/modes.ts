// Single source of truth for execution-mode labels shown in the UI.
export type AppMode = "live" | "simulation";

export const MODE_LABELS: Record<AppMode, string> = {
  live: "Live Stellar Testnet",
  simulation: "Local Simulation (No Chain Calls)",
};

export function modeLabel(mode: AppMode): string {
  return MODE_LABELS[mode];
}

/** True when a label unmistakably marks offline simulation (used by tests and UI copy checks). */
export function isUnmistakableSimulationLabel(label: string): boolean {
  return /Local Simulation/.test(label) && /No Chain Calls/.test(label);
}
