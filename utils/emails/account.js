import { button, emailLayout, note, paragraph, TONES } from './layout.js';
import { escapeHtml } from '../sanitize.js';

export function verificationCodeEmail(code, validMinutes) {
  const subject = 'Your Heritage Repository verification code';
  return {
    subject,
    text: `Your verification code is ${code}.

Enter it on the sign-up page to create your Heritage Repository account. It is valid for ${validMinutes} minutes.

Do not share this code with anyone. If you did not request it, you can ignore this email.`,
    html: emailLayout({
      subject,
      preheader: `Your code is valid for ${validMinutes} minutes.`,
      icon: '&#9993;&#65038;',
      eyebrow: 'One last step',
      heading: 'Confirm your email',
      reason: 'You received this email because this address was entered on our sign-up page.',
      content: `${paragraph('You are one step away from joining the archive. Enter this code on the sign-up page to create your account.')}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td align="center" bgcolor="${TONES.rust.background}" style="padding:24px 12px 26px;border:2px dashed ${TONES.rust.color};border-radius:12px;">
<p style="margin:0 0 8px;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${TONES.rust.color};">Verification code</p>
<p class="code" style="margin:0;font-family:'Courier New',Courier,monospace;font-size:40px;font-weight:bold;letter-spacing:10px;padding-left:10px;white-space:nowrap;">${code}</p>
</td></tr></table>
<p style="margin:20px 0 0;text-align:center;font-size:14px;color:#5e5650;">This code expires in <strong style="color:#1d1916;">${validMinutes} minutes</strong>.</p>`,
      note: note('Keep it private.', 'Never share this code with anyone. If you did not request it, you can safely ignore this email.'),
    }),
  };
}

export function passwordResetEmail(resetUrl, validFor = '1 hour') {
  const subject = 'Reset your password';
  return {
    subject,
    text: `We received a request to reset your Heritage Repository password.

Open this link to choose a new one (valid for ${validFor}): ${resetUrl}

If you did not request this, you can ignore this email. Your password will not change.`,
    html: emailLayout({
      subject,
      preheader: `Your reset link is valid for ${validFor}.`,
      icon: '&#8635;',
      eyebrow: 'Account security',
      heading: 'Reset your password',
      content: `${paragraph('We received a request to reset your password. Use the button below to choose a new one.')}
${button('Choose a new password', resetUrl)}
${paragraph(`This link expires in ${validFor}.`)}
<p style="margin:0;text-align:center;font-size:12px;line-height:1.6;color:#6b625b;word-break:break-all;">Button not working? Copy this link into your browser:<br><a href="${escapeHtml(resetUrl)}" style="color:${TONES.rust.color};">${escapeHtml(resetUrl)}</a></p>`,
      note: note("Didn't ask for this?", 'You can safely ignore this email. Your password will not change.'),
    }),
  };
}
