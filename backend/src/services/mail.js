const nodemailer = require('nodemailer');
const env = require('../config/env');
const { t } = require('../utils/i18n');

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST, port: env.SMTP_PORT, secure: env.SMTP_PORT === 465,
  auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
});

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const templates = {
  verifyEmail: (l, d) => ({
    subject: t(l, 'mail.verify.subject'),
    html: `<p>${esc(t(l, 'mail.verify.body'))}</p><p><a href="${esc(d.url)}">${esc(d.url)}</a></p>`,
  }),
  resetPassword: (l, d) => ({
    subject: t(l, 'mail.reset.subject'),
    html: `<p>${esc(t(l, 'mail.reset.body'))}</p><p><a href="${esc(d.url)}">${esc(d.url)}</a></p>`,
  }),
  notification: (l, d) => ({
    subject: t(l, 'mail.notification.subject'),
    html: `<p>${esc(d.text || '')}</p>${d.url ? `<p><a href="${esc(d.url)}">${esc(d.url)}</a></p>` : ''}`,
  }),
};

const send = ({ to, subject, html, text }) => transporter.sendMail({ from: env.MAIL_FROM, to, subject, html, text });

// Used by the worker: { template, to, data, locale }
const sendTemplate = ({ template, to, data = {}, locale = 'en' }) => {
  const build = templates[template];
  if (!build) throw new Error(`Unknown mail template: ${template}`);
  return send({ to, ...build(locale, data) });
};

// Used by modules: never sends inside the request, always queued.
const queueTemplate = (template, to, data, locale = 'en') =>
  require('../queues').enqueue('mail', 'send', { template, to, data, locale });

module.exports = { send, sendTemplate, queueTemplate, templates };
