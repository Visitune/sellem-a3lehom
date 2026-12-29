import {
  BellRing,
  Check,
  Copy,
  MessageCircle,
  Share2,
  Smartphone,
} from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { buildShareConfigUrl, copyTextSafe } from '../lib/storage';
import type { AppSettings } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface InstallViewProps {
  settings: AppSettings;
}

export function InstallView({ settings }: InstallViewProps) {
  const { isInstalled } = usePWAInstall();
  const [copiedLink, setCopiedLink] = useState(false);

  const shareUrl = buildShareConfigUrl(settings);
  const shareText = `Voici le bouton quotidien « Sellem a3lehom » déjà réglé pour ${settings.personName}. Ouvre ce lien sur son téléphone puis ajoute-le à l’écran d’accueil : ${shareUrl}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleCopyLink = async () => {
    const ok = await copyTextSafe(shareUrl);
    if (ok) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 3500);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold text-ink tracking-tight">
          Installer sur le téléphone
        </h1>
        <p className="text-sm text-ink-muted mt-1 leading-relaxed">
          Placez l’icône <span className="font-medium text-ink">Sellem</span> directement sur
          l’écran d’accueil de {settings.personName}, comme une vraie application.
        </p>
      </div>

      {/* Step 1: Share pre-configured link */}
      <section className="rounded-3xl bg-surface border border-line p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Share2 className="w-5 h-5 text-sage shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">
              1. Envoyer le lien déjà réglé
            </h2>
            <p className="text-sm text-ink-muted mt-1 leading-relaxed">
              Ce lien contient automatiquement vos réglages (prénom, heure limite, WhatsApp,
              e-mails) et active le mode ultra-simple sur le téléphone de {settings.personName}.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <a
            href={whatsappShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[50px] rounded-xl bg-whatsapp hover:bg-whatsapp-dark text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors px-4"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Envoyer le lien par WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handleCopyLink}
            className="min-h-[50px] rounded-xl border border-line bg-surface hover:bg-surface-subtle text-ink text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer px-4"
          >
            {copiedLink ? (
              <>
                <Check className="w-4 h-4 text-sage" />
                <span>Lien copié</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-ink-muted" />
                <span>Copier le lien réglé</span>
              </>
            )}
          </button>
        </div>

        <div className="rounded-2xl bg-surface-subtle p-3.5">
          <p className="text-xs text-ink-muted break-all leading-relaxed">{shareUrl}</p>
        </div>
      </section>

      {/* Step 2: Direct install */}
      <section className="rounded-3xl bg-surface border border-line p-6 space-y-5">
        <div className="flex items-start gap-3">
          <Smartphone className="w-5 h-5 text-sage shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-xl font-semibold text-ink">
              2. Ajouter sur l’écran d’accueil
            </h2>
            <p className="text-sm text-ink-muted mt-1 leading-relaxed">
              {isInstalled
                ? 'Cette application est déjà installée sur cet appareil.'
                : 'Une fois le lien ouvert sur son téléphone, suivez les étapes selon le modèle :'}
            </p>
          </div>
        </div>

        {!isInstalled && <PWAInstallButton />}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="rounded-2xl bg-surface-subtle p-5 space-y-2.5">
            <h3 className="font-semibold text-ink text-sm">
              Sur iPhone (Safari)
            </h3>
            <ol className="text-sm text-ink-muted space-y-2 leading-relaxed">
              <li>
                <span className="font-semibold text-ink">1.</span> Ouvrez le lien dans{' '}
                <span className="font-medium text-ink">Safari</span>.
              </li>
              <li>
                <span className="font-semibold text-ink">2.</span> Touchez l’icône{' '}
                <span className="font-medium text-ink">Partager</span> en bas de l’écran.
              </li>
              <li>
                <span className="font-semibold text-ink">3.</span> Choisissez{' '}
                <span className="font-medium text-ink">Sur l’écran d’accueil</span> puis{' '}
                <span className="font-medium text-ink">Ajouter</span>.
              </li>
            </ol>
          </div>

          <div className="rounded-2xl bg-surface-subtle p-5 space-y-2.5">
            <h3 className="font-semibold text-ink text-sm">
              Sur Android (Chrome)
            </h3>
            <ol className="text-sm text-ink-muted space-y-2 leading-relaxed">
              <li>
                <span className="font-semibold text-ink">1.</span> Ouvrez le lien dans{' '}
                <span className="font-medium text-ink">Chrome</span>.
              </li>
              <li>
                <span className="font-semibold text-ink">2.</span> Touchez le bouton{' '}
                <span className="font-medium text-ink">Installer</span> ou les{' '}
                <span className="font-medium text-ink">3 points</span> en haut à droite.
              </li>
              <li>
                <span className="font-semibold text-ink">3.</span> Sélectionnez{' '}
                <span className="font-medium text-ink">Ajouter à l’écran d’accueil</span>.
              </li>
            </ol>
          </div>
        </div>
      </section>

      {/* Step 3: Practical daily alarm tip */}
      <section className="rounded-3xl bg-surface border border-line p-6">
        <div className="flex items-start gap-3">
          <BellRing className="w-5 h-5 text-sage shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">
              Astuce pour ne jamais oublier
            </h2>
            <p className="text-sm text-ink-muted mt-1.5 leading-relaxed">
              Ajoutez un réveil quotidien sur le téléphone de {settings.personName} (par exemple à{' '}
              <span className="font-semibold text-ink tabular-nums">
                {settings.dailyDeadline.replace(':', 'h')}
              </span>
              ) nommé <span className="font-medium text-ink">« Sellem a3lehom »</span>, et placez
              l’icône verte sur la première page de son écran. Même téléphone verrouillé, la
              sonnerie lui rappellera d’appuyer sur le bouton.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
