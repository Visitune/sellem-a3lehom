import { CalendarDays, Download, HeartHandshake, Settings, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckInView } from './components/CheckInView';
import { HistoryView } from './components/HistoryView';
import { InstallView } from './components/InstallView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  applyConfigFromUrl,
  computeStatus,
  getDateKey,
  loadHistory,
  loadSettings,
  playConfirmationChime,
  saveHistory,
  saveSettings,
} from './lib/storage';
import { retryPendingSync, syncCheckin } from './lib/remote';
import type { AppSettings, AppTab, CheckInEntry, DeliveryChannel } from './types';

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [history, setHistory] = useState<CheckInEntry[]>(() => loadHistory());
  const [tab, setTab] = useState<AppTab>('home');
  const [now, setNow] = useState<Date>(() => new Date());
  const [configAppliedBanner, setConfigAppliedBanner] = useState(false);
  const notifiedDateRef = useRef<string | null>(null);
  const historyRef = useRef<CheckInEntry[]>(history);
  historyRef.current = history;
  const isOnline = useOnlineStatus();

  // Apply shared family configuration if opened via ?cfg=... link
  useEffect(() => {
    const imported = applyConfigFromUrl();
    if (imported) {
      setSettings(imported);
      setConfigAppliedBanner(true);
      const timer = window.setTimeout(() => setConfigAppliedBanner(false), 6000);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, []);

  // Keep clock fresh every 30s for deadline countdown
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Retry a sync that failed while offline, on load and whenever we are back
  // online.
  useEffect(() => {
    if (!settings.alertEnabled || !settings.apiSecret.trim()) return;
    void retryPendingSync(settings, historyRef.current);
    const onOnline = () => {
      void retryPendingSync(settings, historyRef.current);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [settings.alertEnabled, settings.apiSecret]);

  const status = useMemo(
    () => computeStatus(settings, history, now),
    [settings, history, now]
  );

  // Trigger gentle browser reminder once per day when overdue & enabled
  useEffect(() => {
    if (!settings.reminderEnabled || status.state !== 'overdue') return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const todayKey = getDateKey(now);
    if (notifiedDateRef.current === todayKey) return;
    notifiedDateRef.current = todayKey;

    const options = {
      body: `Pensez à appuyer sur le bouton « Labes / Ça va » pour rassurer la famille.`,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
    };

    const notify = async () => {
      try {
        // Installed PWAs on Android can only show notifications through the
        // service worker; the plain constructor throws there and would be
        // swallowed silently.
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.ready;
          await reg.showNotification('Sellem a3lehom — Petit rappel', options);
          return;
        }
      } catch {
        // Fall through to the page-level constructor below
      }
      try {
        new Notification('Sellem a3lehom — Petit rappel', options);
      } catch {
        // Ignore environments where direct Notification constructor is unavailable
      }
    };

    void notify();
  }, [settings.reminderEnabled, status.state, now]);

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
    // Push the new schedule/recipients so the cron uses fresh values.
    void syncCheckin(next, history);
  };

  const handleCheckIn = (
    channel: DeliveryChannel,
    note: string,
    isCallback?: boolean
  ): CheckInEntry => {
    const timestampDate = new Date();
    // A second press on the same day is a resend, never a fresh "daily" sign:
    // keeps history semantics and the 7-day strip honest.
    const alreadyToday = status.todayCheckIn !== null;
    const kind = isCallback
      ? 'callback'
      : alreadyToday
        ? 'resend'
        : status.state === 'overdue'
          ? 'false_alert'
          : 'daily';

    const entry: CheckInEntry = {
      id: `${timestampDate.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: timestampDate.toISOString(),
      dateKey: getDateKey(timestampDate),
      kind,
      channel,
      note,
    };

    const nextHistory = [entry, ...history];
    setHistory(nextHistory);
    saveHistory(nextHistory);
    setNow(timestampDate);

    // Best-effort server sync so the cron can alert the family (never blocks).
    void syncCheckin(settings, nextHistory);

    if (settings.soundEnabled) {
      playConfirmationChime();
    }
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(40);
      } catch {
        // Ignore vibrate errors
      }
    }

    return entry;
  };

  const handleMarkChannel = (entryId: string, channel: DeliveryChannel) => {
    const nextHistory = history.map((entry) =>
      entry.id === entryId ? { ...entry, channel } : entry
    );
    setHistory(nextHistory);
    saveHistory(nextHistory);
  };

  const handleClearHistory = () => {
    setHistory([]);
    saveHistory([]);
  };

  const showNavChrome = !(settings.simpleMode && tab === 'home');

  const navItems: Array<{ id: AppTab; label: string; icon: typeof HeartHandshake }> = [
    { id: 'home', label: 'Signe', icon: HeartHandshake },
    { id: 'history', label: 'Historique', icon: CalendarDays },
    { id: 'install', label: 'Installer', icon: Download },
    { id: 'settings', label: 'Réglages', icon: Settings },
  ];

  return (
    <div className="min-h-svh flex flex-col bg-canvas text-ink">
      {/* Top Bar (3-zone contract on desktop, ultra-compact on mobile) */}
      <header className="sticky top-0 z-30 h-14 bg-canvas/92 backdrop-blur-md border-b border-line/80 px-4 sm:px-6 lg:px-8">
        <div className="h-full max-w-5xl mx-auto flex items-center justify-between gap-6">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setTab('home')}
            className="font-display text-xl font-semibold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sellem a3lehom
          </button>

          {/* Zone 2: Clean desktop text navigation links */}
          {showNavChrome && (
            <nav
              aria-label="Navigation principale"
              className="hidden md:flex items-center gap-7 text-sm font-medium"
            >
              {navItems.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`whitespace-nowrap shrink-0 py-1 cursor-pointer transition-colors border-b-2 ${
                      active
                        ? 'text-ink border-sage font-semibold'
                        : 'text-ink-muted border-transparent hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Zone 3: Single primary action or discreet family settings link in simple mode */}
          <div className="flex items-center gap-2 shrink-0">
            {settings.simpleMode && tab === 'home' ? (
              <button
                type="button"
                onClick={() => setTab('settings')}
                className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Famille
              </button>
            ) : (
              <div className="hidden sm:block">
                <PWAInstallButton compact onOpenGuide={() => setTab('install')} />
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 ${
          showNavChrome ? 'pb-24 md:pb-12' : 'pb-10'
        }`}
      >
        {configAppliedBanner && (
          <div className="max-w-lg mx-auto mb-5 rounded-2xl bg-sage-soft border border-sage-border px-4 py-3 text-sm font-medium text-sage text-center">
            Réglages familiaux chargés pour {settings.personName}.
          </div>
        )}

        {tab === 'home' && (
          <CheckInView
            settings={settings}
            status={status}
            history={history}
            now={now}
            onCheckIn={handleCheckIn}
            onMarkChannel={handleMarkChannel}
            onOpenInstall={() => setTab('install')}
            onOpenSettings={() => setTab('settings')}
          />
        )}

        {tab === 'history' && (
          <HistoryView
            settings={settings}
            history={history}
            now={now}
            onClearHistory={handleClearHistory}
            onGoHome={() => setTab('home')}
          />
        )}

        {tab === 'install' && <InstallView settings={settings} />}

        {tab === 'settings' && (
          <SettingsView settings={settings} onSave={handleSaveSettings} />
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (hidden in ultra-simple father mode) */}
      {showNavChrome && (
        <nav
          aria-label="Navigation mobile"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-t border-line pb-safe"
        >
          <div className="grid grid-cols-4 h-16">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] cursor-pointer transition-colors ${
                    active ? 'text-sage' : 'text-ink-muted'
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                  <span className="text-[11px] font-medium whitespace-nowrap">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Offline indicator */}
      {!isOnline && (
        <div className="fixed bottom-20 md:bottom-5 left-4 z-50 inline-flex items-center gap-2 rounded-xl bg-amber-ink text-white px-3.5 py-2 text-xs font-semibold shadow-md">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Hors ligne — vos signes restent enregistrés</span>
        </div>
      )}
    </div>
  );
}
