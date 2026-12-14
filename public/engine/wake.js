// Keeps the screen on during long work; re-acquires after the tab comes back.
let lock = null, wanted = false;
async function acquire() {
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* battery saver etc. */ }
}
document.addEventListener('visibilitychange', () => { if (wanted && document.visibilityState === 'visible') acquire(); });
export async function keepAwake() { wanted = true; await acquire(); }
export async function letSleep() { wanted = false; await lock?.release().catch(() => {}); lock = null; }
