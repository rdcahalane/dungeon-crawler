/**
 * Calls `cb` when the page is going away or going to the background: tab closed, Safari swiped away,
 * app switched, phone locked. Mobile browsers often kill a backgrounded tab without ever firing
 * `beforeunload`, so `visibilitychange` to hidden is the last reliable moment to save.
 * Returns an unsubscribe function. Safe outside a browser.
 */
export function onPageHide(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") return () => {};
  const onVis = () => { if (document.visibilityState === "hidden") cb(); };
  window.addEventListener("pagehide", cb);
  document.addEventListener("visibilitychange", onVis);
  return () => {
    window.removeEventListener("pagehide", cb);
    document.removeEventListener("visibilitychange", onVis);
  };
}
