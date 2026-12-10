import { appUrl, button, details, emailLayout, greeting, paragraph, signOff, TONES } from './layout.js';

function amendmentEmail({ subject, heading, status, tone, icon, name, message, rows, closing }) {
  const extra = rows.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join('\n');
  const url = appUrl('/user/dashboard/submissions');
  return {
    subject,
    text: [`Dear ${name},`, message, extra, closing, `View your submissions: ${url}`, 'Best regards,\nHeritage Repository Team'].filter(Boolean).join('\n\n'),
    html: emailLayout({
      subject,
      preheader: message,
      icon,
      eyebrow: status,
      heading,
      tone,
      content: [greeting(name), paragraph(message), details(rows, tone), paragraph(closing), button('View my submissions', url), signOff()].join('\n'),
    }),
  };
}

export const amendmentApprovedEmail = ({ name, version, changes, notes }) => amendmentEmail({
  subject: `Amendment Approved - v${version}`,
  heading: 'Your changes are live',
  status: `Version ${version}`,
  tone: TONES.green,
  icon: '&#10003;',
  name,
  message: `Your amendment request has been approved and is now live as Version ${version}.`,
  rows: [['Changes', changes], ['Admin notes', notes]],
  closing: 'Your content is now updated with the new changes.',
});

export const amendmentRejectedEmail = ({ name, version, currentVersion, changes, notes }) => amendmentEmail({
  subject: 'Amendment Rejected',
  heading: 'Your changes were not approved',
  status: 'Not approved',
  tone: TONES.rust,
  icon: '&#10005;',
  name,
  message: `Unfortunately, your amendment request for Version ${version} was not approved. Your content remains at Version ${currentVersion}.`,
  rows: [['Your proposed changes', changes], ['Reason', notes]],
  closing: 'You can submit a new amendment request with the necessary corrections.',
});
