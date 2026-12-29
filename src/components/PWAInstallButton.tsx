import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  onOpenGuide?: () => void;
}

export function PWAInstallButton({ compact = false, onOpenGuide }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-sage text-white font-semibold hover:bg-sage-dark active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
          compact ? 'px-3.5 py-2 text-xs min-h-[40px]' : 'px-5 py-3.5 text-sm min-h-[48px] w-full'
        }`}
      >
        <Download className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        <span>Installer sur ce téléphone</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => (onOpenGuide ? onOpenGuide() : setShowIOSGuide(true))}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface text-ink font-semibold hover:bg-surface-subtle active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            compact ? 'px-3.5 py-2 text-xs min-h-[40px]' : 'px-5 py-3.5 text-sm min-h-[48px] w-full'
          }`}
        >
          <Share className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          <span>Ajouter à l’écran d’accueil</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/45 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-3xl bg-surface border border-line p-6">
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-display text-xl font-semibold text-ink">
                  Ajouter sur l’iPhone
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Fermer"
                  className="min-h-[40px] min-w-[40px] -mr-2 -mt-2 inline-flex items-center justify-center rounded-xl text-ink-muted hover:bg-surface-subtle cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm text-ink-muted leading-relaxed">
                <li>
                  <span className="font-semibold text-ink">1.</span> Ouvrez cette page dans{' '}
                  <span className="font-semibold text-ink">Safari</span>.
                </li>
                <li>
                  <span className="font-semibold text-ink">2.</span> Appuyez sur le bouton{' '}
                  <span className="font-semibold text-ink">Partager</span> (carré avec une flèche vers le haut).
                </li>
                <li>
                  <span className="font-semibold text-ink">3.</span> Choisissez{' '}
                  <span className="font-semibold text-ink">Sur l’écran d’accueil</span>, puis appuyez sur{' '}
                  <span className="font-semibold text-ink">Ajouter</span>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full min-h-[48px] rounded-xl bg-sage text-white text-sm font-semibold hover:bg-sage-dark transition-colors cursor-pointer"
              >
                J’ai compris
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
