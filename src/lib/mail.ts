import nodemailer from 'nodemailer';
import { q } from './db';

export const mailReady = () => Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

export async function queueMail(analystId: number, to: string, subject: string, body: string) {
  await q('insert into outbox (analyst_id, to_email, subject, body) values ($1,$2,$3,$4)', [analystId, to, subject, body]);
}

export async function flushOutbox() {
  if (!mailReady()) return;
  const rows = await q(
    `update outbox set status = 'sending', attempts = attempts + 1, touched_at = now()
     where id in (
       select id from outbox
       where attempts < 3 and (status in ('queued','failed') or (status = 'sending' and touched_at < now() - interval '10 minutes'))
       order by id limit 40 for update skip locked)
     returning *`,
  );
  if (!rows.length) return;
  const t = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: Number(process.env.SMTP_PORT || 465),
    secure: (process.env.SMTP_PORT || '465') === '465',
    auth: { user: process.env.SMTP_USER, pass: (process.env.SMTP_PASS || '').replace(/\s/g, '') },
    connectionTimeout: 8000,
  });
  for (const m of rows) {
    try {
      await t.sendMail({ from: `CallLedger <${process.env.SMTP_USER}>`, to: m.to_email, subject: m.subject, text: m.body });
      await q(`update outbox set status = 'sent', error = null, touched_at = now() where id = $1`, [m.id]);
    } catch (e) {
      await q(`update outbox set status = 'failed', error = $2, touched_at = now() where id = $1`, [m.id, String(e).slice(0, 300)]);
    }
  }
}
