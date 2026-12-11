import { appUrl, button, details, emailLayout, greeting, paragraph, signOff, TONES } from './layout.js';

function submissionEmail({ subject, heading, status, tone, icon, name, message, rows = [], closing }) {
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

export const submissionApprovedEmail = ({ name, title }) => submissionEmail({
  subject: 'Heritage Repository - Submission Approved',
  heading: 'Your submission is live',
  status: 'Approved',
  tone: TONES.green,
  icon: '&#10003;',
  name,
  message: 'Congratulations! Your submission has been approved and is now live on the Heritage Repository.',
  rows: [['Submission', title]],
  closing: 'Thank you for contributing to preserving cultural heritage.',
});

export const submissionRejectedEmail = ({ name, title, reason }) => submissionEmail({
  subject: 'Heritage Repository - Submission Rejected',
  heading: 'Your submission was not approved',
  status: 'Rejected',
  tone: TONES.rust,
  icon: '&#10005;',
  name,
  message: 'Unfortunately, your submission has been rejected.',
  rows: [['Submission', title], ['Reason', reason]],
  closing: 'If you have any questions, please contact our support team.',
});

export const submissionDeletedEmail = ({ name, title, reason }) => submissionEmail({
  subject: 'Heritage Repository - Submission Deleted',
  heading: 'Your submission was removed',
  status: 'Deleted',
  tone: TONES.grey,
  icon: '&#8722;',
  name,
  message: 'Your submission has been deleted from the Heritage Repository.',
  rows: [['Submission', title], ['Previous rejection reason', reason]],
  closing: 'If you have any questions, please contact our support team.',
});
