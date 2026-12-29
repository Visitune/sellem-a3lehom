import { Check, Copy, Mail, MessageCircle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  capitalizeFirst,
  copyTextSafe,
  formatChannelLabel,
  formatFullDateFr,
  formatTimeFr,
  getLast7Days,
} from '../lib/storage';
import type { AppSettings, CheckInEntry } from '../types';
import { WeekStrip } from './WeekStrip';

interface HistoryViewProps {
  settings: AppSettings;
  history: CheckInEntry[];
  now: Date;
  onClearHistory: () => void;
  onGoHome: () => void;
}

export function HistoryView({
  settings,
  history,
  now,
  onClearHistory,
  onGoHome,
}: HistoryViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const sorted = [...history].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  const last7 = getLast7Days(sorted, now);
  const daysCheckedLast7 = last7.filter((d) => d.entry).length;

  const handleCopySummary = async () => {
    const lines = sorted.slice(0, 14).map((e) => {
      const d = new Date(e.timestamp);
      const kindLabel =
        e.kind === 'false_alert'
          ? 'Fausse alerte'
          : e.kind === 'callback'
            ? 'Demande d’appel'
            : e.kind === 'resend'
              ? 'Signe répété'
              : 'Signe quotidien';
      return `• ${capitalizeFirst(formatFullDateFr(d))} à ${formatTimeFr(d)} — ${kindLabel} (${formatChannelLabel(e.channel)})`;
    });
    const text = `Résumé Sellem a3lehom pour ${settings.personName} :\n${lines.join('\n')}`;
    const ok = await copyTextSafe(text);
    if (ok) {
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 3000);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-ink tracking-tight">
            Historique des signes
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Suivi enregistré localement sur cet appareil ·{' '}
            <span className="tabular-nums font-medium text-ink">
              {sorted.length} signe{sorted.length > 1 ? 's' : ''}
            </span>
          </p>
        </div>
        {sorted.length > 0 && (
          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-line bg-surface text-ink text-sm font-semibold hover:bg-surface-subtle transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0"
          >
            {copiedSummary ? (
              <>
                <Check className="w-4 h-4 text-sage" />
                <span>Résumé copié</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-ink-muted" />
                <span>Copier le résumé</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* 7-day strip */}
      <section className="rounded-3xl bg-surface border border-line p-6">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-ink">
            Régularité de la semaine
          </h2>
          <span className="text-xs font-medium text-ink-muted tabular-nums">
            {daysCheckedLast7} / 7 jours validés
          </span>
        </div>

        <div className="mt-4">
          <WeekStrip history={sorted} now={now} variant="label" />
        </div>
      </section>

      {/* Chronological list */}
      <section className="rounded-3xl bg-surface border border-line overflow-hidden">
        {sorted.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <h3 className="font-display text-xl font-semibold text-ink">
              Aucun signe enregistré
            </h3>
            <p className="text-sm text-ink-muted mt-2 max-w-sm mx-auto leading-relaxed">
              Dès que {settings.personName} appuiera sur le bouton « Labes, ça va », la date et
              l’heure apparaîtront ici.
            </p>
            <button
              type="button"
              onClick={onGoHome}
              className="mt-6 min-h-[48px] px-6 rounded-xl bg-sage text-white text-sm font-semibold hover:bg-sage-dark transition-colors cursor-pointer"
            >
              Aller au bouton
            </button>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {sorted.map((entry) => {
              const dt = new Date(entry.timestamp);
              const kindLabel =
                entry.kind === 'false_alert'
                  ? 'Fausse alerte levée'
                  : entry.kind === 'callback'
                    ? 'Demande d’appel'
                    : entry.kind === 'resend'
                      ? 'Signe répété du jour'
                      : 'Signe quotidien';

              return (
                <div
                  key={entry.id}
                  className="px-5 py-4 sm:px-6 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm sm:text-base font-semibold text-ink">
                        {capitalizeFirst(formatFullDateFr(dt))}
                      </span>
                      <span aria-hidden="true" className="text-ink-muted">
                        ·
                      </span>
                      <span className="text-sm font-semibold text-sage tabular-nums">
                        {formatTimeFr(dt)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-ink-muted mt-1 leading-relaxed">
                      {kindLabel}
                      {entry.note ? ` — ${entry.note}` : ''}
                    </p>
                  </div>

                  <div className="shrink-0 inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted pt-0.5">
                    {entry.channel === 'whatsapp' ? (
                      <MessageCircle className="w-3.5 h-3.5 text-whatsapp" />
                    ) : entry.channel === 'email' ? (
                      <Mail className="w-3.5 h-3.5 text-ink-muted" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-sage" />
                    )}
                    <span>{formatChannelLabel(entry.channel)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {sorted.length > 0 && (
        <div className="flex items-center justify-end">
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs font-medium text-ink-muted hover:text-alert-ink transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Effacer l’historique</span>
            </button>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl bg-alert-soft border border-alert-border px-4 py-2.5 text-xs">
              <span className="font-medium text-alert-ink">
                Tout supprimer sur cet appareil ?
              </span>
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setConfirmClear(false);
                }}
                className="font-semibold text-alert-ink underline underline-offset-2 cursor-pointer"
              >
                Confirmer
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="font-medium text-ink-muted cursor-pointer"
              >
                Annuler
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
