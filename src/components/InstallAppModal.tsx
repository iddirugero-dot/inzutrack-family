import React from 'react';
import { CheckCircle2, Compass, Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface InstallAppModalProps {
  open: boolean;
  onClose: () => void;
  deferredPrompt: BeforeInstallPromptEvent | null;
  onPromptUsed: () => void;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({
  open,
  onClose,
  deferredPrompt,
  onPromptUsed,
}) => {
  if (!open) return null;

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    onPromptUsed();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-[#E7E5E0] shadow-2xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#0F5132] flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1C1917]">Install InzuTrack on Your Phone</h2>
              <p className="text-xs text-[#78716C]">Works like a native app on iPhone &amp; Android</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
            aria-label="Close install guide"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {isStandalone ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#0F5132] shrink-0 mt-0.5" />
              <div className="text-xs text-emerald-950 leading-relaxed">
                <strong>Already installed!</strong> You are viewing InzuTrack from your Home Screen. Your session stays signed in for 30 days.
              </div>
            </div>
          ) : (
            <>
              {deferredPrompt && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                  <p className="text-xs text-emerald-950">
                    Your browser supports 1-tap installation. Add InzuTrack directly to your Home Screen:
                  </p>
                  <button
                    onClick={handleInstallClick}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-semibold hover:bg-[#0B3D26] cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Install InzuTrack App
                  </button>
                </div>
              )}

              {/* iPhone / iPad Safari Instructions */}
              <div
                className={`p-4 rounded-xl border space-y-3 ${
                  isIos ? 'border-[#0F5132] bg-emerald-50/40' : 'border-[#E7E5E0] bg-[#FAF9F6]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1C1917]">iPhone &amp; iPad (Safari)</span>
                  {isIos && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#0F5132] text-white">
                      Your Device
                    </span>
                  )}
                </div>
                <ol className="space-y-2.5 text-xs text-[#57534E]">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-white border border-[#E7E5E0] flex items-center justify-center text-[11px] font-bold text-[#1C1917] shrink-0">
                      1
                    </span>
                    <span>
                      Open the link in <strong>Safari</strong> (if you tapped the link inside WhatsApp, tap the{' '}
                      <Compass className="w-3.5 h-3.5 inline text-[#0F5132]" /> Safari icon first).
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-white border border-[#E7E5E0] flex items-center justify-center text-[11px] font-bold text-[#1C1917] shrink-0">
                      2
                    </span>
                    <span>
                      Tap the <strong>Share</strong> button (<Share className="w-3.5 h-3.5 inline text-[#1D4ED8]" />) at the bottom of Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-white border border-[#E7E5E0] flex items-center justify-center text-[11px] font-bold text-[#1C1917] shrink-0">
                      3
                    </span>
                    <span>
                      Scroll down and tap <PlusSquare className="w-3.5 h-3.5 inline text-[#1C1917]" />{' '}
                      <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                    </span>
                  </li>
                </ol>
              </div>

              {/* Android Chrome Instructions */}
              {!deferredPrompt && (
                <div className="p-4 rounded-xl border border-[#E7E5E0] bg-[#FAF9F6] space-y-2">
                  <div className="text-xs font-bold text-[#1C1917]">Android (Chrome)</div>
                  <p className="text-xs text-[#57534E] leading-relaxed">
                    Tap the <strong>⋮ Menu</strong> in the top-right corner of Chrome, then tap{' '}
                    <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
