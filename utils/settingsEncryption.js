import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import ServiceError from "./ServiceError.js";

function encryptionKey() {
  const key = process.env.SETTINGS_ENCRYPTION_KEY;
  if (key) {
    if (!/^[a-f\d]{64}$/i.test(key)) throw new ServiceError(503, { errors: [{ msg: "Settings encryption is not configured correctly." }] });
    return Buffer.from(key, "hex");
  }
  if (!process.env.JWT_SECRET) throw new ServiceError(503, { errors: [{ msg: "Configure a settings encryption key before storing SMTP credentials." }] });
  return Buffer.from(hkdfSync("sha256", process.env.JWT_SECRET, "heritage-settings", "smtp-password-v1", 32));
}

export function encryptSettingSecret(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from("heritage-settings:smtp:v1"));
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("hex"), cipher.getAuthTag().toString("hex"), ciphertext.toString("hex")].join(":");
}

export function decryptSettingSecret(value) {
  try {
    const [version, iv, tag, ciphertext, extra] = value.split(":");
    if (version !== "v1" || !/^[a-f\d]{24}$/i.test(iv) || !/^[a-f\d]{32}$/i.test(tag) || !/^(?:[a-f\d]{2})+$/i.test(ciphertext) || extra !== undefined) throw new Error("Invalid ciphertext");
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "hex"));
    decipher.setAAD(Buffer.from("heritage-settings:smtp:v1"));
    decipher.setAuthTag(Buffer.from(tag, "hex"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "hex")), decipher.final()]).toString("utf8");
  } catch {
    throw new ServiceError(503, { errors: [{ msg: "The saved SMTP password could not be read. Re-enter it in Settings and save again." }] });
  }
}
