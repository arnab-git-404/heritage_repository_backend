import assert from "node:assert/strict";
import { test } from "node:test";
import { passwordResetEmail, verificationCodeEmail } from "../utils/emails/account.js";
import { submissionApprovedEmail, submissionDeletedEmail, submissionRejectedEmail } from "../utils/emails/submission.js";
import { amendmentApprovedEmail, amendmentRejectedEmail } from "../utils/emails/amendment.js";

test("every email template renders, escapes user text and omits empty fields", () => {
  const evil = "<img src=x>";
  const values = { name: evil, title: evil, reason: evil, changes: evil, notes: evil, version: 2, currentVersion: 1 };
  const templates = [submissionApprovedEmail, submissionRejectedEmail, submissionDeletedEmail, amendmentApprovedEmail, amendmentRejectedEmail];
  for (const template of templates) {
    const mail = template(values);
    assert.ok(mail.subject && mail.text.includes(evil), template.name);
    assert.ok(mail.html.includes("&lt;img src=x&gt;") && !mail.html.includes(evil), template.name);
    const bare = template({ name: "Asha", title: "Song", changes: "Title", version: 2, currentVersion: 1 });
    assert.doesNotMatch(bare.text + bare.html, /undefined|Admin notes|>Reason</, template.name);
    assert.ok(bare.html.includes("/user/dashboard/submissions\""), template.name);
  }
  const url = "https://example.test/reset-password?token=abc";
  const reset = passwordResetEmail(url);
  assert.ok(reset.text.includes(url) && reset.html.includes(`href="${url}"`));
  assert.ok(verificationCodeEmail("123456", 10).html.includes(">123456<"));
});
