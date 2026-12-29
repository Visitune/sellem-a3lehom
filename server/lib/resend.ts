import type { AlertEmail } from './alertLogic.js';

/**
 * Send an alert e-mail through the Resend HTTP API (no SDK needed).
 * Requires RESEND_API_KEY; ALERT_FROM must be a verified sender.
 */
export async function sendAlertEmail(
  to: string[],
  email: AlertEmail
): Promise<{ ok: boolean; error?: string }> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { ok: false, error: 'RESEND_API_KEY is not set' };
  if (to.length === 0) return { ok: false, error: 'no recipients' };

  const from =
    process.env.ALERT_FROM ?? 'Sellem a3lehom <onboarding@resend.dev>';

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to,
        subject: email.subject,
        text: email.text,
      }),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      return { ok: false, error: `Resend ${res.status}: ${detail.slice(0, 300)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
