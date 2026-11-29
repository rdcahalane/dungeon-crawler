/**
 * Calls `cb` when the page is going away or going to the background: tab closed, Safari swiped away,
 * app switched, phone locked. Mobile browsers often kill a backgrounded tab without ever firing
 * `beforeunload`, so `visibilitychange` to hidden is the last reliable moment to save. The app-store builds also
 * get Capacitor's `pause` (app backgrounded) and the page lifecycle `freeze`, so those count too.
 * Returns an unsubscribe function. Safe outside a browser.
 */
export function onPageHide(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  const onVis = () => { if (document.visibilityState === "hidden") cb(); };
  window.addEventListener("pagehide", cb);
  document.addEventListener("visibilitychange", onVis);
  document.addEventListener("pause", cb);
  document.addEventListener("freeze", cb);
  return () => {
    window.removeEventListener("pagehide", cb);
    document.removeEventListener("visibilitychange", onVis);
    document.removeEventListener("pause", cb);
    document.removeEventListener("freeze", cb);
  };
}
