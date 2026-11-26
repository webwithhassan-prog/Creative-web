"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** "Install app" button: one tap on Android/desktop Chrome, instructions on iPhone. */
export function InstallAppButton() {
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [installed, setInstalled] = useState(true);
  const [showIosHelp, setShowIosHelp] = useState(false);

  useEffect(() => {
    // Browser-only checks; run after mount so server and client markup match.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInstalled(isStandalone());
    setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPromptEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!promptEvent && !isIos)) return null;

  return (
    <div className="px-4 pb-3">
      <button
        type="button"
        onClick={async () => {
          if (promptEvent) {
            await promptEvent.prompt();
            const { outcome } = await promptEvent.userChoice;
            if (outcome === "accepted") setInstalled(true);
            setPromptEvent(null);
          } else {
            setShowIosHelp((v) => !v);
          }
        }}
        className="flex h-9 w-full items-center justify-center gap-2 rounded-sm border border-gold/60 text-sm font-semibold text-gold-bright transition hover:bg-gold/10"
      >
        <Download size={15} /> Install app on this device
      </button>
      {showIosHelp && (
        <div className="relative mt-2 rounded-sm bg-paper/10 p-3 pr-8 text-xs leading-relaxed text-paper/80">
          <button
            type="button"
            onClick={() => setShowIosHelp(false)}
            aria-label="Close"
            className="absolute right-1.5 top-1.5 p-1 text-paper/60 hover:text-paper"
          >
            <X size={14} />
          </button>
          In Safari, tap <Share size={12} className="inline align-[-1px]" /> <b>Share</b>, then{" "}
          <b>Add to Home Screen</b>. The app then opens with one tap, full screen.
        </div>
      )}
    </div>
  );
}
