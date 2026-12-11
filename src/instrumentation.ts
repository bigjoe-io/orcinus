/** Starts the payment watcher and the Telegram bot when the Node server boots. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.ORCINUS_RUNTIME === "off") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { startRuntime } = await import("./lib/runtime");
  startRuntime();
}
