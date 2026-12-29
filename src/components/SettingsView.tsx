import { Bell, Check, Save } from 'lucide-react';
import { useState } from 'react';
import type { AppSettings, ScheduleMode, WhatsAppMode } from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  onSave: (next: AppSettings) => void;
}

const DELAY_OPTIONS = [12, 24, 36, 48, 72, 168];

export function SettingsView({ settings, onSave }: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [notifStatus, setNotifStatus] = useState<string | null>(null);

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setSavedNotice(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      personName: draft.personName.trim() || 'el 7ajj',
      greetingLabel: draft.greetingLabel.trim() || 'Aslema',
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 3000);
  };

  const handleToggleReminder = async () => {
    if (!draft.reminderEnabled) {
      if (typeof Notification === 'undefined') {
        setNotifStatus('Les notifications ne sont pas prises en charge sur ce navigateur.');
        return;
      }
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        update('reminderEnabled', true);
        setNotifStatus('Rappels activés sur cet appareil.');
      } else {
        update('reminderEnabled', false);
        setNotifStatus('Autorisez les notifications dans les réglages du téléphone.');
      }
    } else {
      update('reminderEnabled', false);
      setNotifStatus('Rappels désactivés.');
    }
  };

  const whatsappModes: Array<{ id: WhatsAppMode; label: string }> = [
    { id: 'picker', label: 'Choisir le groupe' },
    { id: 'group', label: 'Lien du groupe' },
    { id: 'contact', label: 'Numéro direct' },
  ];

  const scheduleModes: Array<{ id: ScheduleMode; label: string }> = [
    { id: 'daily', label: 'Heure fixe chaque jour' },
    { id: 'delay', label: 'Délai libre (heures)' },
  ];

  return (
    <form onSubmit={handleSave} className="max-w-3xl mx-auto space-y-6 pb-8">
      <div>
        <h1 className="font-display text-3xl font-semibold text-ink tracking-tight">
          Réglages famille
        </h1>
        <p className="text-sm text-ink-muted mt-1 leading-relaxed">
          Configurez le prénom, l’heure limite et l’envoi WhatsApp ou e-mail avant de partager le
          lien sur le téléphone de {draft.personName || 'votre père'}.
        </p>
      </div>

      {/* Identity */}
      <section className="rounded-3xl bg-surface border border-line p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-ink">
          Personne concernée
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink-muted">Prénom ou surnom</span>
            <input
              type="text"
              value={draft.personName}
              onChange={(e) => update('personName', e.target.value)}
              placeholder="el 7ajj"
              className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink focus:outline-none focus:border-sage"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink-muted">Mot d’accueil</span>
            <input
              type="text"
              value={draft.greetingLabel}
              onChange={(e) => update('greetingLabel', e.target.value)}
              placeholder="Aslema"
              className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink focus:outline-none focus:border-sage"
            />
          </label>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-ink-muted">
            Téléphone d’un proche pour le bouton « Appeler » (facultatif)
          </span>
          <input
            type="tel"
            value={draft.emergencyPhone}
            onChange={(e) => update('emergencyPhone', e.target.value)}
            placeholder="+216 20 123 456"
            className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink focus:outline-none focus:border-sage tabular-nums"
          />
        </label>
      </section>

      {/* Schedule */}
      <section className="rounded-3xl bg-surface border border-line p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-ink">
          Règle du signe quotidien
        </h2>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-surface-subtle">
          {scheduleModes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => update('scheduleMode', m.id)}
              className={`min-h-[42px] px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                draft.scheduleMode === m.id
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {draft.scheduleMode === 'daily' ? (
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink-muted">
              Heure limite chaque jour
            </span>
            <input
              type="time"
              value={draft.dailyDeadline}
              onChange={(e) => update('dailyDeadline', e.target.value)}
              className="w-full sm:w-48 min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm font-semibold text-ink tabular-nums focus:outline-none focus:border-sage"
            />
          </label>
        ) : (
          <div className="space-y-2">
            <span className="text-xs font-semibold text-ink-muted block">
              Délai maximum entre deux signes
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {DELAY_OPTIONS.map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => update('delayHours', hrs)}
                  className={`min-h-[44px] rounded-xl text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                    draft.delayHours === hrs
                      ? 'bg-ink text-white'
                      : 'bg-surface-subtle text-ink hover:bg-line/70'
                  }`}
                >
                  {hrs >= 48 ? `${hrs / 24} j` : `${hrs} h`}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* WhatsApp & Email */}
      <section className="rounded-3xl bg-surface border border-line p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-ink">
          Envoi WhatsApp &amp; e-mail
        </h2>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-surface-subtle">
          {whatsappModes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => update('whatsappMode', m.id)}
              className={`min-h-[42px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap truncate ${
                draft.whatsappMode === m.id
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {draft.whatsappMode === 'picker' && (
          <div className="rounded-2xl bg-surface-subtle p-4 text-xs text-ink-muted leading-relaxed space-y-1.5">
            <p className="font-semibold text-ink">Le plus simple (recommandé)</p>
            <p>
              Aucun lien à configurer : quand {draft.personName || 'el 7ajj'} appuie, WhatsApp s’ouvre
              avec le message déjà écrit. Il choisit le groupe familial puis touche la flèche verte
              Envoyer.
            </p>
          </div>
        )}

        {draft.whatsappMode === 'group' && (
          <div className="space-y-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-ink-muted">
                Lien d’invitation du groupe WhatsApp
              </span>
              <input
                type="url"
                value={draft.whatsappGroupUrl}
                onChange={(e) => update('whatsappGroupUrl', e.target.value)}
                placeholder="https://chat.whatsapp.com/..."
                className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink focus:outline-none focus:border-sage"
              />
            </label>
            <div className="rounded-2xl bg-surface-subtle p-4 text-xs text-ink-muted leading-relaxed space-y-1.5">
              <p className="font-semibold text-ink">Comment obtenir ce lien ?</p>
              <p>
                Dans WhatsApp, ouvrez le groupe → touchez le <span className="font-medium text-ink">nom du groupe</span> en haut →{' '}
                <span className="font-medium text-ink">Inviter via un lien</span> →{' '}
                <span className="font-medium text-ink">Copier le lien</span>, puis collez-le ici.
              </p>
              <p>
                À l’utilisation, le message est copié automatiquement et le groupe s’ouvre : il
                suffit de <span className="font-medium text-ink">coller et envoyer</span>.
              </p>
            </div>
          </div>
        )}

        {draft.whatsappMode === 'contact' && (
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-ink-muted">
              Numéro WhatsApp d’un proche (Tunisie : 8 chiffres ou +216…)
            </span>
            <input
              type="tel"
              value={draft.whatsappPhone}
              onChange={(e) => update('whatsappPhone', e.target.value)}
              placeholder="+216 20 123 456"
              className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink tabular-nums focus:outline-none focus:border-sage"
            />
          </label>
        )}

        <label className="flex items-start justify-between gap-4 pt-2 border-t border-line cursor-pointer">
          <div>
            <span className="text-sm font-semibold text-ink block">
              Ouvrir WhatsApp dès l’appui sur le bouton
            </span>
            <span className="text-xs text-ink-muted leading-relaxed">
              Un seul geste valide le signe et prépare directement le message dans WhatsApp.
            </span>
          </div>
          <input
            type="checkbox"
            checked={draft.autoOpenWhatsApp}
            onChange={(e) => update('autoOpenWhatsApp', e.target.checked)}
            className="mt-1 w-5 h-5 accent-sage cursor-pointer shrink-0"
          />
        </label>

        <label className="block space-y-1.5 pt-2 border-t border-line">
          <span className="text-xs font-semibold text-ink-muted">
            Adresses e-mail de la famille (séparées par des virgules)
          </span>
          <input
            type="text"
            value={draft.familyEmails}
            onChange={(e) => update('familyEmails', e.target.value)}
            placeholder="marie@exemple.fr, paul@exemple.fr"
            className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink focus:outline-none focus:border-sage"
          />
        </label>
      </section>

      {/* Automatic e-mail alert */}
      <section className="rounded-3xl bg-surface border border-line p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-ink">
          Alerte automatique à la famille
        </h2>

        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div>
            <span className="text-sm font-semibold text-ink block">
              Prévenir par e-mail si le signe manque
            </span>
            <span className="text-xs text-ink-muted leading-relaxed">
              Si {draft.personName || 'el 7ajj'} n’a pas fait signe à l’heure limite, la famille
              reçoit automatiquement un e-mail. Nécessite le déploiement du serveur d’alerte
              (Vercel + Resend).
            </span>
          </div>
          <input
            type="checkbox"
            checked={draft.alertEnabled}
            onChange={(e) => update('alertEnabled', e.target.checked)}
            className="mt-1 w-5 h-5 accent-sage cursor-pointer shrink-0"
          />
        </label>

        {draft.alertEnabled && (
          <label className="block space-y-1.5 pt-3 border-t border-line">
            <span className="text-xs font-semibold text-ink-muted">
              Clé d’API partagée (variable CHECKIN_SECRET du serveur)
            </span>
            <input
              type="text"
              value={draft.apiSecret}
              onChange={(e) => update('apiSecret', e.target.value)}
              placeholder="mot de passe long et aléatoire"
              autoComplete="off"
              className="w-full min-h-[46px] rounded-xl border border-line bg-canvas px-3.5 text-sm text-ink font-mono focus:outline-none focus:border-sage"
            />
            <span className="text-xs text-ink-muted leading-relaxed">
              Même valeur que celle définie dans les variables d’environnement Vercel, pour que
              le téléphone puisse transmettre le dernier signe.
            </span>
          </label>
        )}
      </section>

      {/* Comfort & Simplicity */}
      <section className="rounded-3xl bg-surface border border-line p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-ink">
          Confort &amp; simplicité
        </h2>

        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div>
            <span className="text-sm font-semibold text-ink block">
              Mode ultra-simple (téléphone de {draft.personName || 'el 7ajj'})
            </span>
            <span className="text-xs text-ink-muted leading-relaxed">
              Masque les onglets pour ne laisser que le grand bouton « Labes, ça va » à l’écran. Un
              discret bouton « Famille » permet toujours d’accéder aux réglages.
            </span>
          </div>
          <input
            type="checkbox"
            checked={draft.simpleMode}
            onChange={(e) => update('simpleMode', e.target.checked)}
            className="mt-1 w-5 h-5 accent-sage cursor-pointer shrink-0"
          />
        </label>

        <label className="flex items-start justify-between gap-4 pt-3 border-t border-line cursor-pointer">
          <div>
            <span className="text-sm font-semibold text-ink block">
              Carillon doux à l’appui
            </span>
            <span className="text-xs text-ink-muted leading-relaxed">
              Joue une petite note rassurante lorsque le signe est enregistré.
            </span>
          </div>
          <input
            type="checkbox"
            checked={draft.soundEnabled}
            onChange={(e) => update('soundEnabled', e.target.checked)}
            className="mt-1 w-5 h-5 accent-sage cursor-pointer shrink-0"
          />
        </label>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-line">
          <div>
            <span className="text-sm font-semibold text-ink block">
              Rappels dans le navigateur
            </span>
            <span className="text-xs text-ink-muted leading-relaxed">
              {notifStatus ??
                'Envoie une alerte sur cet appareil si l’heure limite est dépassée.'}
            </span>
          </div>
          <button
            type="button"
            onClick={handleToggleReminder}
            className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap ${
              draft.reminderEnabled
                ? 'bg-sage-soft border border-sage-border text-sage'
                : 'border border-line bg-surface text-ink hover:bg-surface-subtle'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{draft.reminderEnabled ? 'Activé' : 'Activer'}</span>
          </button>
        </div>
      </section>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
        {savedNotice && (
          <span className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-sage">
            <Check className="w-4 h-4" />
            <span>Réglages enregistrés</span>
          </span>
        )}
        <button
          type="submit"
          className="min-h-[52px] px-7 rounded-2xl bg-sage hover:bg-sage-dark text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>Enregistrer les réglages</span>
        </button>
      </div>
    </form>
  );
}
