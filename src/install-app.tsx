import { pwa } from "./pwa";
import { useEffect, useState } from "react";
import { Modal } from "./ui";
export function InstallApp() {
  const [prompt, setPrompt] = useState<any>(pwa.prompt),
    [help, setHelp] = useState(false),
    [installed, setInstalled] = useState(false);
  const [status, setStatus] = useState(pwa.error);
  const [offlineReady, setOfflineReady] = useState(pwa.ready);
  useEffect(() => {
    setInstalled(
      matchMedia("(display-mode: standalone)").matches ||
        !!(navigator as any).standalone,
    );
    const ready = () => {
      setPrompt(pwa.prompt);
      setStatus(pwa.error);
      setOfflineReady(pwa.ready);
    };
    const done = () => {
      setInstalled(true);
      setPrompt(null);
    };
    addEventListener("pwa-status", ready);
    addEventListener("appinstalled", done);
    return () => {
      removeEventListener("pwa-status", ready);
      removeEventListener("appinstalled", done);
    };
  }, []);
  if (installed) return null;
  return (
    <>
      <button
        onClick={async () => {
          if (prompt) {
            await prompt.prompt();
            await prompt.userChoice;
            setPrompt(null);
          } else setHelp(true);
        }}
      >
        Install Shift.Store app
      </button>
      {help && (
        <Modal title="Install Shift.Store" onClose={() => setHelp(false)}>
          <div className="modal-body">
            {status && <p role="status">{status}</p>}
            {offlineReady && (
              <p>
                Offline fallback is ready on this device. Your account and
                payment details are not saved offline.
              </p>
            )}
            <p>Open this store in your device’s browser:</p>
            <ul>
              <li>Chrome or Edge: use the browser menu → Install app.</li>
              <li>iPhone or iPad Safari: Share → Add to Home Screen.</li>
            </ul>
            <p>
              Installation needs HTTPS (or localhost during development). Some
              in-app browsers do not support installation. Orders and payments
              need an internet connection.
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}
