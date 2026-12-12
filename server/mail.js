// SunNext Gen store - email: alerts to the owner and password-reset links.
// Sends through Gmail (or any SMTP server) when SMTP_USER and SMTP_PASS are set.
// For Gmail, SMTP_PASS must be a 16-letter App Password from the Google account's
// security settings, never the normal Gmail password.
//   SMTP_HOST (default smtp.gmail.com)  SMTP_PORT (default 465)
//   SMTP_USER  SMTP_PASS  MAIL_FROM (default SMTP_USER)  ALERT_TO (default ADMIN_EMAIL)
'use strict';
const C = require('../shared/commerce.js');

function createMailer(env = process.env) {
  let transport = null;
  if (env.SMTP_USER && env.SMTP_PASS) {
    try {
      transport = require('nodemailer').createTransport({
        host: env.SMTP_HOST || 'smtp.gmail.com', port: +(env.SMTP_PORT || 465), secure: +(env.SMTP_PORT || 465) === 465,
        auth: { user: env.SMTP_USER, pass: env.SMTP_PASS }
      });
    } catch { console.warn('nodemailer is not installed: run npm install to send email'); }
  }
  const from = env.MAIL_FROM || env.SMTP_USER;
  return {
    configured: !!transport,
    async send({ to, subject, text }) {
      if (!to) return;
      if (!transport) { console.log(`[mail not configured] to ${to}: ${subject}`); return; }
      try { await transport.sendMail({ from: `SunNext Gen store <${from}>`, to, subject, text }); }
      catch (e) { console.error('Email failed:', e.message); }
    }
  };
}

/** Turns store events into emails. */
function notifier(mailer, { alertTo: to, baseUrl }) {
  let alertTo;
  const lines = o => o.items.map(i => `  ${i.qty} x ${i.name} (${i.sku})  ${C.inr(i.amount)}`).join('\n');
  return (type, d) => {
    alertTo = typeof to === 'function' ? to() : to;
    const msg = {
      order: () => ({ to: alertTo, subject: `New order ${d.no}: ${C.inr(d.total)}`,
        text: `${d.customer.name}, ${d.customer.city} (${d.customer.state}), ${d.customer.phone}\n\n${lines(d)}\n\nTotal ${C.inr(d.total)} (${d.payMode === 'partial-cod' ? 'partial COD, ' + C.inr(d.payNow) + ' advance' : 'prepaid'})\n\nOpen: ${baseUrl}/admin.html` }),
      lead: () => ({ to: alertTo, subject: `New ${d.kind} enquiry from ${d.name}`,
        text: `${d.name}, ${d.phone}${d.city ? ', ' + d.city : ''}${d.pin ? ', PIN ' + d.pin : ''}\n${d.billBand ? 'Bill: ' + d.billBand + '\n' : ''}${d.items.length ? 'Items: ' + d.items.map(i => i.qty + ' x ' + i.sku).join(', ') + '\n' : ''}${d.message}\n\nOpen: ${baseUrl}/admin.html` }),
      dealer: () => ({ to: alertTo, subject: `Partner application: ${d.company}`,
        text: `${d.name}, ${d.company}, ${d.city} (${d.state}), ${d.phone}\n${d.kwPerMonth} kW a month\n\nApprove in: ${baseUrl}/admin.html` }),
      reset: () => ({ to: d.email, subject: 'Reset your SunNext Gen back-office password',
        text: `Open this link within one hour to choose a new password:\n\n${baseUrl}/admin.html?reset=${d.token}\n\nIf you did not ask for this, ignore this email; your password stays the same.` })
    }[type];
    if (msg) mailer.send(msg());
  };
}

module.exports = { createMailer, notifier };
