import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import {
  createFixtureApp,
  publicId,
  restrictedId,
} from "./publicWebsiteFixtures.mjs";
import { parseCatalogQuery } from "../services/publicCatalog.js";

async function server(t, options) {
  const fixture = createFixtureApp(options);
  const listener = fixture.app.listen(0, "127.0.0.1");
  await once(listener, "listening");
  t.after(
    () =>
      new Promise((resolve) => {
        listener.close(resolve);
        listener.closeAllConnections();
      }),
  );
  return {
    ...fixture,
    request: (path, init) =>
      fetch(`http://127.0.0.1:${listener.address().port}/api${path}`, init),
  };
}
const contact = {
  name: "Example Visitor",
  email: "visitor@example.test",
  subject: "Access enquiry",
  message: "How can I request access to this recording?",
  website: "",
};
const post = (payload) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
});

test("pagination rejects invalid bounds and query object injection", () => {
  for (const query of [
    { page: "0" },
    { page: "2oops" },
    { limit: "101" },
    { sort: "toString" },
    { country: ["India"] },
    { tribe: { $ne: "" } },
  ])
    assert.throws(() => parseCatalogQuery(query));
});

test("legacy array and paginated response can retrieve records beyond one page", async (t) => {
  const { request } = await server(t);
  const legacy = await request("/approved?limit=2");
  assert.equal(legacy.status, 200);
  assert.equal((await legacy.json()).length, 2);
  const response = await request(
    "/approved?paged=true&page=3&limit=12&sort=oldest",
  );
  const page = await response.json();
  assert.equal(response.status, 200);
  assert.equal(page.total, 26);
  assert.equal(page.totalPages, 3);
  assert.equal(page.items.length, 2);
  assert.equal(page.page, 3);
  assert.equal(page.items[0]._id, (25).toString(16).padStart(24, "0"));
});

test("search treats regex punctuation as literal visitor text", async (t) => {
  const { request } = await server(t);
  const response = await request("/approved?paged=true&q=%5Britual%5D");
  assert.equal(response.status, 200);
  const page = await response.json();
  assert.equal(page.total, 1);
  assert.equal(page.items[0]._id, publicId);
  assert.equal((await request("/approved?q=%5B")).status, 200);
});

test("public responses exclude private consent, contributor email, and internal files", async (t) => {
  const { request } = await server(t);
  for (const path of [
    "/approved",
    `/approved/${publicId}`,
    `/approved/${restrictedId}`,
  ]) {
    const response = await request(path);
    const text = await response.text();
    assert.equal(response.status, 200);
    for (const privateValue of [
      "private@example.test",
      "private-doc.example.test",
      "private-signature",
      "private-cloudinary-id",
      "Private name",
    ])
      assert.equal(
        text.includes(privateValue),
        false,
        `${path} exposed ${privateValue}`,
      );
  }
  const restricted = await (await request(`/approved/${restrictedId}`)).json();
  assert.equal(restricted.contentUrl, undefined);
  assert.equal(restricted.translationFileUrl, undefined);
  assert.equal(restricted.consent.permissionType[0], "Research");
});

test("restricted items never expose or leak their written knowledge", async (t) => {
  const { request } = await server(t);
  for (const path of ["/approved", `/approved/${restrictedId}`]) {
    const text = await (await request(path)).text();
    for (const hidden of ["Hidden sacred", "Hidden significance", "Hidden background"])
      assert.equal(text.includes(hidden), false, `${path} exposed ${hidden}`);
  }
  const restricted = await (await request(`/approved/${restrictedId}`)).json();
  assert.equal(restricted.title, "Archive recording 2");
  // Searching for words only found in a hidden description must not reveal the item.
  const search = await (await request("/approved?paged=true&q=sacred%20knowledge")).json();
  assert.equal(search.total, 0);
  // Public descriptions stay searchable.
  const publicSearch = await (await request("/approved?paged=true&q=Community-provided")).json();
  assert.equal(publicSearch.total, 25);
});

test("missing IDs return 404 and non-public downloads cannot increment counts", async (t) => {
  const { request, records } = await server(t);
  assert.equal((await request("/approved/not-an-id")).status, 404);
  assert.equal(
    (await request("/approved/ffffffffffffffffffffffff")).status,
    404,
  );
  assert.equal(
    (await request(`/approved/${restrictedId}/download`, { method: "POST" }))
      .status,
    403,
  );
  assert.equal(records[1].downloads, 0);
  assert.equal(
    (await request(`/approved/${publicId}/download`, { method: "POST" }))
      .status,
    200,
  );
  assert.equal(records[0].downloads, 1);
  assert.equal(
    (await request(`/approved/${publicId}/view`, { method: "POST" })).status,
    200,
  );
  assert.equal(records[0].views, 1);
});

test("contact enquiries are saved and addressed to the repository, with visitor reply-to", async (t) => {
  const { request, messages, notifications } = await server(t);
  const response = await request("/contact", post(contact));
  assert.equal(response.status, 201);
  assert.ok((await response.json()).reference);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].email, contact.email);
  assert.equal(notifications[0].to, "repository@example.test");
  assert.equal(notifications[0].replyTo, contact.email);
});

test("invalid contact inputs and honeypot submissions never reach storage", async (t) => {
  const { request, messages } = await server(t);
  for (const payload of [
    { ...contact, email: "not-email" },
    { ...contact, message: "short" },
    { ...contact, name: "Visitor\r\nBcc: injected@example.test" },
    { ...contact, website: "spam.example.test" },
  ])
    assert.equal((await request("/contact", post(payload))).status, 400);
  assert.equal(messages.length, 0);
});

test("contact endpoint applies rate limits and supplies retry information", async (t) => {
  const { request, messages } = await server(t);
  for (let index = 0; index < 5; index++)
    assert.equal((await request("/contact", post(contact))).status, 201);
  const response = await request("/contact", post(contact));
  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get("retry-after")) > 0);
  assert.equal(messages.length, 5);
});

test("storage failures return 503 without claiming that an enquiry was received", async (t) => {
  const { request, messages } = await server(t, { fail: true });
  assert.equal((await request("/approved")).status, 503);
  const response = await request("/contact", post(contact));
  assert.equal(response.status, 503);
  assert.equal((await response.json()).reference, undefined);
  assert.equal(messages.length, 0);
});
