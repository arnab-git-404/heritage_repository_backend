// Shared design for every email. Email clients ignore external stylesheets and web fonts,
// so layout is tables with inline styles. Colours match the web app's light theme.
// The helpers here escape their text; `content` and `note` are already-built HTML.
import { escapeHtml } from '../sanitize.js';

const SERIF = "font-family:Georgia,'Times New Roman',serif;";
const SANS = "font-family:'Segoe UI',Arial,Helvetica,sans-serif;";

// color: accents on white. light: the same accent on the dark header.
export const TONES = {
  rust: { color: '#9f2b23', light: '#f0968a', background: '#fbf4f2' },
  green: { color: '#2f6b3f', light: '#93d1a3', background: '#f0f7f2' },
  grey: { color: '#6b625b', light: '#c9c0b6', background: '#f7f5f1' },
};

export const appUrl = (path) =>
  `${(process.env.ERP_URL || process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/$/, '')}${path}`;

// Diamond weave drawn with table cells, so it shows even when a client blocks images.
const weave = () => {
  const rows = [0, 1, 2, 3, 4].map((row) => {
    const cells = Array.from({ length: 33 }, (_, i) => {
      const distance = Math.abs((i % 4) - 2) + Math.abs(row - 2);
      const color = distance <= 1 ? '#9f2b23' : distance === 2 ? '#c98a3d' : '#1d1916';
      return `<td height="3" bgcolor="${color}" style="font-size:0;line-height:0;">&nbsp;</td>`;
    }).join('');
    return `<tr>${cells}</tr>`;
  }).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;">${rows}</table>`;
};

export const greeting = (name) =>
  `<p style="margin:0 0 14px;${SERIF}font-size:20px;color:#1d1916;">Dear ${escapeHtml(name)},</p>`;

export const paragraph = (text) =>
  `<p style="margin:0 0 20px;font-size:15px;line-height:1.75;color:#4a433e;">${escapeHtml(text)}</p>`;

// rows: [label, value] pairs; empty values are left out.
export const details = (rows, tone) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 26px;border:1px solid #e4ddd4;border-radius:12px;background-color:${tone.background};">
${rows.filter(([, value]) => value).map(([label, value], index) => `<tr><td style="padding:16px 22px;word-break:break-word;${index ? 'border-top:1px solid #e4ddd4;' : ''}">
<p style="margin:0 0 5px;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:${tone.color};">${escapeHtml(label)}</p>
<p style="margin:0;font-size:16px;line-height:1.6;white-space:pre-line;color:#1d1916;">${escapeHtml(value)}</p>
</td></tr>`).join('\n')}
</table>`;

export const button = (label, url) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:6px auto 26px;"><tr>
<td align="center" bgcolor="#9f2b23" style="border-radius:40px;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:15px 36px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;">${escapeHtml(label)} &#8594;</a></td>
</tr></table>`;

export const note = (title, text) =>
  `<p style="margin:0;padding:15px 20px;border-radius:10px;background-color:#f8f6f2;font-size:13px;line-height:1.65;color:#5e5650;"><strong style="color:#1d1916;">${escapeHtml(title)}</strong> ${escapeHtml(text)}</p>`;

export const signOff = () =>
  `<p style="margin:8px 0 0;padding-top:22px;border-top:1px solid #e4ddd4;font-size:14px;line-height:1.7;color:#5e5650;">Best regards,<br><strong style="color:#1d1916;">Heritage Repository Team</strong></p>`;

// icon: a fixed HTML character reference, never user text.
export function emailLayout({
  subject, preheader, icon, eyebrow, heading, tone = TONES.rust, content, note: noteHtml = '',
  reason = 'You received this email because of activity on your Heritage Repository account.',
}) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(subject)}</title>
  <style>
    @media (max-width:480px) {
      .pad { padding-left:22px !important; padding-right:22px !important; }
      .title { font-size:26px !important; }
      .code { font-size:32px !important; letter-spacing:6px !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#e9e3da;color:#1d1916;${SANS}">
  <div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#e9e3da">
    <tr>
      <td align="center" style="padding:32px 12px 40px;">
        <p style="margin:0 0 20px;${SERIF}font-size:22px;color:#1d1916;">Heritage <em style="color:#9f2b23;">Repository</em></p>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 12px 32px rgba(29,25,22,0.12);">
          <tr>
            <td bgcolor="#1d1916">${weave()}</td>
          </tr>
          <tr>
            <td class="pad" align="center" bgcolor="#1d1916" style="padding:38px 40px 40px;">
              <table role="presentation" cellpadding="0" cellspacing="0"><tr>
                <td align="center" valign="middle" width="68" height="68" bgcolor="${tone.color}" style="border-radius:34px;border:2px solid ${tone.light};font-size:30px;line-height:68px;color:#ffffff;">${icon}</td>
              </tr></table>
              <p style="margin:22px 0 10px;font-size:11px;font-weight:bold;letter-spacing:4px;text-transform:uppercase;color:${tone.light};">${escapeHtml(eyebrow)}</p>
              <h1 class="title" style="margin:0;${SERIF}font-size:32px;line-height:1.25;font-weight:normal;color:#f8f6f2;">${escapeHtml(heading)}</h1>
            </td>
          </tr>
          <tr>
            <td class="pad" style="padding:36px 40px;">
              ${content}
            </td>
          </tr>${noteHtml && `
          <tr>
            <td class="pad" style="padding:0 40px 36px;">${noteHtml}</td>
          </tr>`}
          <tr>
            <td class="pad" align="center" bgcolor="#f8f6f2" style="padding:26px 40px;border-top:1px solid #e4ddd4;">
              <p style="margin:0 0 10px;${SERIF}font-style:italic;font-size:15px;line-height:1.6;color:#1d1916;">Recordings, stories and objects, shared with your community's consent.</p>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#6b625b;">${escapeHtml(reason)}</p>
            </td>
          </tr>
        </table>
        <p style="margin:18px 0 0;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#6b625b;">Consent-based digital archive</p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
