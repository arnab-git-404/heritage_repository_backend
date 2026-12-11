import nodemailer from "nodemailer";
import { getSmtpConfiguration, validEmail } from "./settings.service.js";
import ServiceError from "../utils/ServiceError.js";

export function createTransport(config) {
  if (!config?.enabled) return null;
  return nodemailer.createTransport({
    host: config.host, port: config.port, secure: config.security === "tls",
    requireTLS: config.security === "starttls", ignoreTLS: config.security === "none",
    auth: config.authEnabled ? { user: config.username, pass: config.password } : undefined,
    tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
    disableFileAccess: true, disableUrlAccess: true, logger: false, debug: false,
  });
}

async function deliver(config, message) {
  const transport = createTransport(config);
  try {
    const result = await transport.sendMail({ ...message,
      from: { name: config.fromName, address: config.fromEmail },
      replyTo: message.replyTo || config.replyTo || undefined,
    });
    if (!result.accepted?.length) throw new Error("No recipients accepted");
    return true;
  } finally { transport.close(); }
}

export async function sendMail({ to, subject, html, text, replyTo }) {
  try {
    const config = await getSmtpConfiguration();
    if (!config) return false;
    return await deliver(config, { to, subject, html, text, replyTo });
  } catch (error) {
    console.error("Email sending failed:", error.code || error.name);
    return false;
  }
}

export async function testSmtp(to) {
  if (!validEmail(to)) throw new ServiceError(400, { errors: [{ msg: "Enter a valid test recipient email address." }] });
  const config = await getSmtpConfiguration();
  if (!config) throw new ServiceError(400, { errors: [{ msg: "Enable and save SMTP before sending a test email." }] });
  try {
    await deliver(config, { to, subject: "SMTP configuration test", text: "This test email was sent using your saved Heritage Repository SMTP settings." });
    return { message: "The SMTP server accepted the test email. Check the recipient inbox." };
  } catch (error) {
    const message = error.code === "EAUTH" ? "SMTP authentication failed. Check the saved username and password."
      : "The SMTP test failed. Check the host, port, encryption, sender, and server access.";
    throw new ServiceError(502, { errors: [{ msg: message }] });
  }
}
