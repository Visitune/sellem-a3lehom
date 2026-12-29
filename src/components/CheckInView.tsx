import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  Download,
  Mail,
  MessageCircle,
  Phone,
  RotateCcw,
} from 'lucide-react';
import { useRef, useState } from 'react';
import {
  buildAlertMessage,
  buildCheckInMessage,
  buildMailtoUrl,
  buildWhatsAppUrl,
  capitalizeFirst,
  copyTextSafe,
  formatFullDateFr,
  formatTimeFr,
  getLast7Days,
  MOOD_PRESETS,
} from '../lib/storage';
import type {
  AppSettings,
  CheckInEntry,
  CheckInStatusInfo,
  DeliveryChannel,
} from '../types';
import { EmojiPicker } from './EmojiPicker';
import { PWAInstallButton } from './PWAInstallButton';
import { WeekStrip } from './WeekStrip';

interface CheckInViewProps {
  settings: AppSettings;
  status: CheckInStatusInfo;
  history: CheckInEntry[];
  now: Date;
  onCheckIn: (channel: DeliveryChannel, note: string, isCallback?: boolean) => CheckInEntry;
  onMarkChannel: (entryId: string, channel: DeliveryChannel) => void;
  onOpenInstall: () => void;
  onOpenSettings: () => void;
}

export function CheckInView({
  settings,
  status,
  history,
  now,
  onCheckIn,
  onMarkChannel,
  onOpenInstall,
  onOpenSettings,
}: CheckInViewProps) {
  const [selectedPresetId, setSelectedPresetId] = useState<string>('fine');
  const [selectedEmojis, setSelectedEmojis] = useState<string[]>(['😊']);
  const [justCheckedIn, setJustCheckedIn] = useState(false);
  const [showSendAgain, setShowSendAgain] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState<'message' | 'group' | null>(null);
  const autoWhatsAppLinkRef = useRef<HTMLAnchorElement | null>(null);

  const toggleEmoji = (emoji: string) => {
    setSelectedEmojis((prev) =>
      prev.includes(emoji) ? prev.filter((e) => e !== emoji) : [...prev, emoji]
    );
  };

  const selectedPreset =
    MOOD_PRESETS.find((p) => p.id === selectedPresetId) ?? MOOD_PRESETS[0];

  const activeEntry = status.todayCheckIn;
  const isConfirmed = status.checkedInToday && !showSendAgain;
  const isOverdue = status.state === 'overdue';
  const isSoon = status.state === 'soon';

  const currentTimestamp = activeEntry ? new Date(activeEntry.timestamp) : now;
  const currentKind =
    activeEntry?.kind ??
    (isOverdue ? 'false_alert' : selectedPreset.isCallback ? 'callback' : 'daily');
  const currentNote = activeEntry && !showSendAgain ? activeEntry.note : selectedPreset.message;

  const previewMessage = buildCheckInMessage(
    settings,
    currentTimestamp,
    currentKind,
    currentNote,
    selectedEmojis
  );

  const emailSubject =
    currentKind === 'false_alert'
      ? `Fausse alerte — ${settings.personName} va bien`
      : currentKind === 'callback'
        ? `${settings.personName} — demande d’appel`
        : `Signe quotidien — ${settings.personName} va bien`;

  const whatsAppInfo = buildWhatsAppUrl(settings, previewMessage);
  const mailtoUrl = buildMailtoUrl(settings, emailSubject, previewMessage);
  const alertMessage = buildAlertMessage(settings, status);
  const alertMailto = buildMailtoUrl(
    settings,
    `Alerte Sellem a3lehom — ${settings.personName} n’a pas fait signe`,
    alertMessage
  );

  const last7Days = getLast7Days(history, now);
  const fullDate = capitalizeFirst(formatFullDateFr(now));

  const triggerWhatsApp = async (entryId?: string, messageOverride?: string) => {
    const msg = messageOverride ?? previewMessage;
    const info = buildWhatsAppUrl(settings, msg);
    if (info.needsPaste) {
      await copyTextSafe(msg);
      setCopiedNotice('group');
      window.setTimeout(() => setCopiedNotice(null), 5000);
    }
    if (entryId) onMarkChannel(entryId, 'whatsapp');
    if (autoWhatsAppLinkRef.current) {
      autoWhatsAppLinkRef.current.href = info.url;
      autoWhatsAppLinkRef.current.click();
    }
  };

  const handlePrimaryPress = async () => {
    if (isConfirmed) {
      await triggerWhatsApp(activeEntry?.id);
      return;
    }

    const entry = onCheckIn('local', selectedPreset.message, selectedPreset.isCallback);
    setJustCheckedIn(true);
    setShowSendAgain(false);
    window.setTimeout(() => setJustCheckedIn(false), 700);

    if (settings.autoOpenWhatsApp) {
      const msg = buildCheckInMessage(
        settings,
        new Date(entry.timestamp),
        entry.kind,
        entry.note,
        selectedEmojis
      );
      await triggerWhatsApp(entry.id, msg);
    }
  };

  const handleCopyMessage = async () => {
    const ok = await copyTextSafe(previewMessage);
    if (ok) {
      setCopiedNotice('message');
      window.setTimeout(() => setCopiedNotice(null), 3000);
    }
  };

  const handleEmailClick = () => {
    if (activeEntry) {
      onMarkChannel(activeEntry.id, 'email');
    }
    window.location.href = mailtoUrl;
  };

  const hasRecipients =
    settings.familyEmails.trim().includes('@') ||
    (settings.whatsappMode === 'group' && !!settings.whatsappGroupUrl.trim()) ||
    (settings.whatsappMode === 'contact' && !!settings.whatsappPhone.trim());

  const sealOuterRingColor = isConfirmed
    ? 'border-sage/30'
    : isOverdue
      ? 'border-alert-ink/40 animate-ring-breathe'
      : isSoon
        ? 'border-amber-ink/35 animate-ring-breathe'
        : 'border-sage/25';

  const sealButtonClasses = isConfirmed
    ? 'bg-sage-soft border-2 border-sage text-sage hover:bg-[#E1EFE7]'
    : isOverdue
      ? 'bg-alert-ink border-2 border-alert-ink text-white hover:bg-[#7F1D1D] shadow-lg shadow-alert-ink/20'
      : isSoon
        ? 'bg-amber-ink border-2 border-amber-ink text-white hover:bg-[#7C3A05] shadow-lg shadow-amber-ink/20'
        : 'bg-sage border-2 border-sage text-white hover:bg-sage-dark shadow-lg shadow-sage/20';

  return (
    <div className={settings.simpleMode ? 'max-w-lg mx-auto' : 'max-w-5xl mx-auto'}>
      <a
        ref={autoWhatsAppLinkRef}
        href={whatsAppInfo.url}
        target="_blank"
        rel="noopener noreferrer"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
      >
        Ouvrir WhatsApp
      </a>
      <div
        className={
          settings.simpleMode
            ? 'flex flex-col items-stretch'
            : 'grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start'
        }
      >
        {/* Main Focal Column: Greeting + Tactile Check-in Seal + Send Actions */}
        <section
          className={`${
            settings.simpleMode ? 'w-full' : 'lg:col-span-7'
          } rounded-3xl bg-surface border border-line px-6 py-8 sm:px-10 sm:py-10 flex flex-col items-center text-center`}
        >
          {/* Quiet unboxed date & greeting */}
          <p className="text-sm text-ink-muted font-medium">{fullDate}</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-ink tracking-tight mt-1 text-balance">
            {settings.greetingLabel} {settings.personName}
          </h1>

          {/* Explicit status headline — never hue-only */}
          <div
            className={`mt-4 w-full max-w-md rounded-2xl px-4 py-3 text-sm leading-snug ${
              isConfirmed
                ? 'bg-sage-soft text-sage border border-sage-border'
                : isOverdue
                  ? 'bg-alert-soft text-alert-ink border border-alert-border'
                  : isSoon
                    ? 'bg-amber-soft text-amber-ink border border-amber-border'
                    : 'bg-surface-subtle text-ink-muted'
            }`}
          >
            <div className="flex items-center justify-center gap-2 font-semibold">
              {isConfirmed ? (
                <Check className="w-4 h-4 shrink-0" />
              ) : isOverdue ? (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              ) : (
                <Clock className="w-4 h-4 shrink-0" />
              )}
              <span>{status.label}</span>
            </div>
            <p className="mt-0.5 text-xs sm:text-sm opacity-90 tabular-nums">
              {status.detail}
            </p>
          </div>

          {/* Giant Tactile Stamp / Seal Button (inspired by faissigne.fr) */}
          <div className="relative my-8 sm:my-10 flex items-center justify-center">
            <div
              aria-hidden="true"
              className={`absolute w-[256px] h-[256px] sm:w-[292px] sm:h-[292px] rounded-full border-2 border-dashed pointer-events-none ${sealOuterRingColor}`}
            />
            <button
              type="button"
              onClick={handlePrimaryPress}
              aria-label={
                isConfirmed
                  ? 'Signe enregistré aujourd’hui, appuyer pour envoyer sur WhatsApp'
                  : 'Appuyer pour faire signe et indiquer que tout va bien'
              }
              className={`relative w-[224px] h-[224px] sm:w-[258px] sm:h-[258px] rounded-full flex flex-col items-center justify-center px-6 select-none cursor-pointer transition-all duration-150 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sage/35 ${sealButtonClasses} ${
                justCheckedIn ? 'animate-seal-settle' : ''
              }`}
            >
              {/* Inner hairline postal seal ring */}
              <span
                aria-hidden="true"
                className={`absolute inset-3 rounded-full border pointer-events-none ${
                  isConfirmed ? 'border-sage/30' : 'border-white/30'
                }`}
              />

              {isConfirmed ? (
                <>
                  <Check className="w-12 h-12 sm:w-14 sm:h-14 stroke-[2.6]" />
                  <span className="font-display text-2xl sm:text-[26px] font-semibold leading-tight mt-2">
                    C’est noté !
                  </span>
                  <span className="text-sm font-semibold tabular-nums mt-1 opacity-85">
                    {activeEntry
                      ? `à ${formatTimeFr(new Date(activeEntry.timestamp))}`
                      : `à ${formatTimeFr(currentTimestamp)}`}
                  </span>
                  <span className="text-xs font-medium mt-3 underline underline-offset-4 opacity-80">
                    Envoyer sur WhatsApp
                  </span>
                </>
              ) : isOverdue ? (
                <>
                  <span className="text-sm font-semibold tracking-wide opacity-90">
                    Rappel
                  </span>
                  <span className="font-display text-[30px] sm:text-[34px] font-semibold leading-[1.08] mt-1">
                    Labes / Ça va
                  </span>
                  <span className="text-xs sm:text-sm font-medium mt-3 opacity-90">
                    Appuyez ici pour rassurer
                  </span>
                </>
              ) : (
                <>
                  <span className="font-display text-[32px] sm:text-[36px] font-semibold leading-[1.06]">
                    Labes, ça va
                  </span>
                  <span className="text-sm font-medium mt-3 opacity-90">
                    Appuyez une fois
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Pre-send quick message + emoji choice when not yet confirmed */}
          {!isConfirmed ? (
            <div className="w-full max-w-md space-y-4">
              <div className="text-left">
                <p className="text-xs font-medium text-ink-muted mb-2 text-center">
                  Message joint (facultatif)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {MOOD_PRESETS.map((preset) => {
                    const active = selectedPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setSelectedPresetId(preset.id)}
                        className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                          active
                            ? 'bg-ink text-white'
                            : 'bg-surface-subtle text-ink hover:bg-line/70'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-ink-muted mb-2 text-center">
                  Ajouter des emojis (facultatif)
                </p>
                <EmojiPicker selected={selectedEmojis} onToggle={toggleEmoji} />
              </div>

              {!settings.simpleMode && (
                <p className="text-xs text-ink-muted leading-relaxed">
                  Un appui enregistre le signe du jour et prépare l’envoi vers{' '}
                  <span className="font-medium text-ink">WhatsApp</span> ou par{' '}
                  <span className="font-medium text-ink">e-mail</span>.
                </p>
              )}
            </div>
          ) : (
            /* Post check-in Dispatch Hub */
            <div className="w-full max-w-md space-y-3 text-left">
              <div className="rounded-2xl bg-surface-subtle p-4 text-sm text-ink leading-relaxed">
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <span className="text-xs font-semibold text-ink-muted">
                    Message prêt à envoyer
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage hover:text-sage-dark cursor-pointer min-h-[32px] px-1"
                  >
                    {copiedNotice === 'message' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Copié</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copier</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-ink">{previewMessage}</p>
              </div>

              {/* Emoji toggle bar right above WhatsApp/Email buttons */}
              <div className="py-0.5">
                <EmojiPicker selected={selectedEmojis} onToggle={toggleEmoji} />
              </div>

              {copiedNotice === 'group' && (
                <p className="text-xs font-semibold text-sage text-center bg-sage-soft border border-sage-border rounded-xl px-3 py-2">
                  Message copié : collez-le simplement dans le groupe WhatsApp et appuyez sur Envoyer.
                </p>
              )}

              <button
                type="button"
                onClick={() => triggerWhatsApp(activeEntry?.id)}
                className="w-full min-h-[56px] rounded-2xl bg-whatsapp hover:bg-whatsapp-dark text-white text-base font-semibold inline-flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] cursor-pointer"
              >
                <MessageCircle className="w-5 h-5" />
                <span>
                  {whatsAppInfo.needsPaste
                    ? 'Copier et ouvrir le groupe WhatsApp'
                    : 'Envoyer sur WhatsApp'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleEmailClick}
                className="w-full min-h-[52px] rounded-2xl border border-line bg-surface hover:bg-surface-subtle text-ink text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2.5 transition-all active:scale-[0.98] cursor-pointer"
              >
                <Mail className="w-5 h-5 text-ink-muted" />
                <span>Envoyer par e-mail à la famille</span>
              </button>

              {settings.emergencyPhone.trim() && (
                <a
                  href={`tel:${settings.emergencyPhone.replace(/\s+/g, '')}`}
                  className="w-full min-h-[48px] rounded-2xl bg-surface-subtle hover:bg-line/70 text-ink text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Phone className="w-4 h-4 text-sage" />
                  <span>Appeler un proche</span>
                </a>
              )}

              <div className="pt-2 flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setShowSendAgain(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer min-h-[36px] px-2"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Refaire un signe ou changer le message</span>
                </button>
              </div>
            </div>
          )}

          {/* Simple Mode footer call link */}
          {settings.simpleMode && !isConfirmed && settings.emergencyPhone.trim() && (
            <div className="mt-6 w-full max-w-md pt-5 border-t border-line">
              <a
                href={`tel:${settings.emergencyPhone.replace(/\s+/g, '')}`}
                className="w-full min-h-[48px] rounded-2xl bg-surface-subtle hover:bg-line/70 text-ink text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Phone className="w-4 h-4 text-sage" />
                <span>Appeler un proche</span>
              </a>
            </div>
          )}
        </section>

        {/* Secondary Contextual Column (hidden in ultra-simple father mode) */}
        {!settings.simpleMode && (
          <aside className="lg:col-span-5 space-y-5">
            {/* 7-day consistency & summary */}
            <div className="rounded-3xl bg-surface border border-line p-6">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Les 7 derniers jours
                </h2>
                <span className="text-xs text-ink-muted tabular-nums">
                  {last7Days.filter((d) => d.entry).length} / 7 jours
                </span>
              </div>

              <div className="mt-4">
                <WeekStrip history={history} now={now} compact />
              </div>

              <div className="mt-5 pt-4 border-t border-line space-y-2 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-ink-muted">Règle active</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {settings.scheduleMode === 'daily'
                      ? `Chaque jour avant ${settings.dailyDeadline.replace(':', 'h')}`
                      : `Toutes les ${settings.delayHours} h`}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-ink-muted">Envoi WhatsApp</span>
                  <span className="font-semibold text-ink">
                    {settings.whatsappMode === 'group'
                      ? 'Groupe configuré'
                      : settings.whatsappMode === 'contact'
                        ? 'Contact direct'
                        : 'Choix du groupe'}
                  </span>
                </div>
              </div>

              {isOverdue && (
                <a
                  href={alertMailto}
                  className="mt-5 w-full min-h-[46px] rounded-xl bg-alert-soft border border-alert-border text-alert-ink text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#FDDCDC] transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  <span>Prévenir la famille du retard</span>
                </a>
              )}
            </div>

            {/* Install on phone & setup shortcut */}
            <div className="rounded-3xl bg-surface border border-line p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-ink">
                  À installer sur son téléphone
                </h2>
                <p className="text-sm text-ink-muted mt-1 leading-relaxed">
                  Ajoutez l’icône <span className="font-medium text-ink">Sellem</span> sur
                  l’écran d’accueil de {settings.personName} pour qu’il y accède en un seul geste.
                </p>
              </div>

              <div className="space-y-2.5">
                <PWAInstallButton onOpenGuide={onOpenInstall} />
                <button
                  type="button"
                  onClick={onOpenInstall}
                  className="w-full min-h-[46px] rounded-xl border border-line bg-surface hover:bg-surface-subtle text-ink text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-ink-muted" />
                  <span>Guide d’installation et lien à envoyer</span>
                </button>
              </div>

              {!hasRecipients && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="w-full text-left text-xs text-amber-ink bg-amber-soft border border-amber-border rounded-xl px-3.5 py-2.5 hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Pensez à ajouter le lien du groupe WhatsApp ou les e-mails de la famille dans{' '}
                  <span className="font-semibold underline underline-offset-2">Réglages</span>.
                </button>
              )}
            </div>

            {/* Honest safety note inspired by faissigne.fr */}
            <p className="px-2 text-xs text-ink-muted leading-relaxed">
              Sellem a3lehom maintient un lien quotidien rassurant avec les proches mais ne
              remplace pas un service d’urgence. En Tunisie, en cas de danger immédiat, appelez
              le{' '}
              <a href="tel:190" className="font-semibold text-ink underline underline-offset-2">
                190
              </a>{' '}
              (SAMU), le{' '}
              <a href="tel:198" className="font-semibold text-ink underline underline-offset-2">
                198
              </a>{' '}
              ou le{' '}
              <a href="tel:112" className="font-semibold text-ink underline underline-offset-2">
                112
              </a>
              .
            </p>
          </aside>
        )}
      </div>
    </div>
  );
}
