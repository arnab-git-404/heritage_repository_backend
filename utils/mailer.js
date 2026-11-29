import { sendMail } from "../services/smtp.service.js";
import { getSmtpConfiguration } from "../services/settings.service.js";
export { sendMail };
export { createTransport } from "../services/smtp.service.js";

// Email template for approved submission
export function getApprovalEmailTemplate(
  userName,
  submissionTitle,
  submissionId,
  smtpSettings = {}
) {
  const appUrl = process.env.ERP_URL || process.env.FRONTEND_URL || "http://localhost:5173";
  const supportEmail =
    smtpSettings.supportEmail || smtpSettings.fromEmail || "support@example.com";

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Submission Approved</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f4f4f4;">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f4f4f4;">
    <tr>
      <td style="padding: 20px 0;">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="600" style="margin: 0 auto; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 20px; text-align: center; background-color: #4CAF50; border-radius: 8px 8px 0 0;">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: bold;">
                Submission Approved!
              </h1>
            </td>
          </tr>
          
          <!-- Body -->
          <tr>
            <td style="padding: 40px;">
              <p style="margin: 0 0 20px; color: #333333; font-size: 16px; line-height: 1.6;">
                Hello ${userName},
              </p>
              
              <p style="margin: 0 0 20px; color: #333333; font-size: 16px; line-height: 1.6;">
                Great news! Your submission has been reviewed and approved by our team.
              </p>
              
              <div style="background-color: #f8f9fa; border-left: 4px solid #4CAF50; padding: 16px; margin: 20px 0; border-radius: 4px;">
                <p style="margin: 0 0 8px; color: #666666; font-size: 14px; font-weight: bold;">
                  Submission Title:
                </p>
                <p style="margin: 0; color: #333333; font-size: 16px; font-weight: 600;">
                  ${submissionTitle}
                </p>
              </div>
              
              <p style="margin: 0 0 20px; color: #333333; font-size: 16px; line-height: 1.6;">
                Your cultural content is now live and accessible to the community. Thank you for contributing to preserving and sharing cultural heritage.
              </p>
              
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin: 30px 0;">
                <tr>
                  <td style="border-radius: 4px; background-color: #4CAF50;">
                    <a href="${appUrl}/user/dashboard/profile" target="_blank" style="display: inline-block; padding: 14px 32px; color: #ffffff; text-decoration: none; font-size: 16px; font-weight: bold;">
                      View Your Submissions
                    </a>
                  </td>
                </tr>
              </table>
              
              <p style="margin: 0 0 10px; color: #666666; font-size: 14px; line-height: 1.6;">
                If you have any questions, please contact us at:
              </p>
              <p style="margin: 0; color: #4CAF50; font-size: 14px;">
                <a href="mailto:${supportEmail}" style="color: #4CAF50; text-decoration: none;">
                  ${supportEmail}
                </a>
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 30px 40px; background-color: #f8f9fa; border-radius: 0 0 8px 8px; text-align: center;">
              <p style="margin: 0 0 10px; color: #666666; font-size: 14px;">
                This email was sent to you because your submission was processed.
              </p>
              <p style="margin: 0; color: #999999; font-size: 12px;">
                © ${new Date().getFullYear()} Cultural Heritage Platform. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  const text = `
Hello ${userName},

Great news! Your submission has been reviewed and approved by our team.

Submission Title: ${submissionTitle}

Your cultural content is now live and accessible to the community. Thank you for contributing to preserving and sharing cultural heritage.

View your submissions: ${appUrl}/submissions

If you have any questions, please contact us at: ${supportEmail}

© ${new Date().getFullYear()} Cultural Heritage Platform. All rights reserved.
  `;

  return { html, text };
}

// Email template for rejected submission
export function getRejectionEmailTemplate(userName, submissionTitle, reason, smtpSettings = {}) {
  const appUrl = process.env.ERP_URL || process.env.FRONTEND_URL || "http://localhost:5173";
  const supportEmail =
    smtpSettings.supportEmail || smtpSettings.fromEmail || "support@example.com";

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Submission Update</title>
</head>
<body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f4f4f4;">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #f4f4f4;">
    <tr>
      <td style="padding: 20px 0;">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="600" style="margin: 0 auto; background-color: #ffffff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
          <!-- Header -->
          <tr>
            <td style="padding: 40px 40px 20px; text-align: center; background-color: #FF9800; border-radius: 8px 8px 0 0;">
              <h1 style="margin: 0; color: #ffffff; font-size: 28px; font-weight: bold;">
                Submission Update
              </h1>
            </td>
          </tr>
          
          <!-- Body -->
          <tr>
            <td style="padding: 40px;">
              <p style="margin: 0 0 20px; color: #333333; font-size: 16px; line-height: 1.6;">
                Hello ${userName},
              </p>
              
              <p style="margin: 0 0 20px; color: #333333; font-size: 16px; line-height: 1.6;">
                Thank you for your submission to our cultural heritage platform. After careful review, we are unable to approve your submission at this time.
              </p>
              
              <div style="background-color: #f8f9fa; border-left: 4px solid #FF9800; padding: 16px; margin: 20px 0; border-radius: 4px;">
                <p style="margin: 0 0 8px; color: #666666; font-size: 14px; font-weight: bold;">
                  Submission Title:
                </p>
                <p style="margin: 0 0 16px; color: #333333; font-size: 16px; font-weight: 600;">
                  ${submissionTitle}
                </p>
                
                ${
                  reason
                    ? `
                <p style="margin: 0 0 8px; color: #666666; font-size: 14px; font-weight: bold;">
                  Reason:
                </p>
                <p style="margin: 0; color: #333333; font-size: 15px; line-height: 1.6;">
                  ${reason}
                </p>
                `
                    : ""
                }
              </div>
              
              <p style="margin: 0 0 20px; color: #333333; font-size: 16px; line-height: 1.6;">
                We encourage you to review our submission guidelines and consider resubmitting with the necessary adjustments. Our goal is to maintain high-quality cultural content that accurately represents and respects the communities involved.
              </p>
              
              <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin: 30px 0;">
                <tr>
                  <td style="border-radius: 4px; background-color: #FF9800;">
                    <a href="${appUrl}/user/dashboard/profile" target="_blank" style="display: inline-block; padding: 14px 32px; color: #ffffff; text-decoration: none; font-size: 16px; font-weight: bold;">
                      Submit Again
                    </a>
                  </td>
                </tr>
              </table>
              
              <p style="margin: 0 0 10px; color: #666666; font-size: 14px; line-height: 1.6;">
                If you have any questions or need clarification, please don't hesitate to contact us:
              </p>
              <p style="margin: 0; color: #FF9800; font-size: 14px;">
                <a href="mailto:${supportEmail}" style="color: #FF9800; text-decoration: none;">
                  ${supportEmail}
                </a>
              </p>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 30px 40px; background-color: #f8f9fa; border-radius: 0 0 8px 8px; text-align: center;">
              <p style="margin: 0 0 10px; color: #666666; font-size: 14px;">
                This email was sent to you because your submission was processed.
              </p>
              <p style="margin: 0; color: #999999; font-size: 12px;">
                © ${new Date().getFullYear()} Cultural Heritage Platform. All rights reserved.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  const text = `
Hello ${userName},

Thank you for your submission to our cultural heritage platform. After careful review, we are unable to approve your submission at this time.

Submission Title: ${submissionTitle}

${reason ? `Reason: ${reason}` : ""}

We encourage you to review our submission guidelines and consider resubmitting with the necessary adjustments. Our goal is to maintain high-quality cultural content that accurately represents and respects the communities involved.

Submit again: ${appUrl}/submit

If you have any questions or need clarification, please contact us at: ${supportEmail}

© ${new Date().getFullYear()} Cultural Heritage Platform. All rights reserved.
  `;

  return { html, text };
}

// Helper function to send approval email
export async function sendApprovalEmail(
  userEmail,
  userName,
  submissionTitle,
  submissionId
) {
  const smtpSettings = await getSmtpConfiguration();
  if (!smtpSettings) return false;
  const { html, text } = getApprovalEmailTemplate(userName, submissionTitle, submissionId, smtpSettings);
  const appName = "Heritage Repository"

  return await sendMail({
    to: userEmail,
    subject: `${appName} - Submission Approved: ${submissionTitle}`,
    html,
    text,
  });
}

// Helper function to send rejection email
export async function sendRejectionEmail(
  userEmail,
  userName,
  submissionTitle,
  reason
) {
  const smtpSettings = await getSmtpConfiguration();
  if (!smtpSettings) return false;
  const { html, text } = getRejectionEmailTemplate(userName, submissionTitle, reason, smtpSettings);
  const appName = "Heritage Repository";

  return await sendMail({
    to: userEmail,
    subject: `${appName} - Submission Update: ${submissionTitle}`,
    html,
    text,
  });
}
