// Capture installation events before React or the store API finishes loading.
export const pwa = { prompt: null as any, error: "", ready: false };
const changed = () => dispatchEvent(new Event("pwa-status"));
addEventListener("beforeinstallprompt", (event: Event) => {
  event.preventDefault();
  pwa.prompt = event;
  changed();
});
addEventListener("appinstalled", () => {
  pwa.prompt = null;
  changed();
});
export function registerPwa() {
  if (!window.isSecureContext || !("serviceWorker" in navigator)) {
    pwa.error =
      "Installation requires a trusted HTTPS connection or localhost.";
    changed();
    return;
  }
  const register = () =>
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        pwa.ready = true;
        changed();
      })
      .catch(() => {
        pwa.error =
          "The offline service could not start. Reload the page or try again after reconnecting.";
        changed();
      });
  if (document.readyState === "complete") void register();
  else addEventListener("load", register, { once: true });
}
