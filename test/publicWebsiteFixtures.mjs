import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApprovedRouter } from "../routes/approved.routes.js";
import { createContactRouter } from "../routes/contact.routes.js";

export const publicId = "000000000000000000000001";
export const restrictedId = "000000000000000000000002";

export function makeRecords() {
  return Array.from({ length: 26 }, (_, index) => ({
    _id: (index + 1).toString(16).padStart(24, "0"),
    title:
      index === 0
        ? "Community [ritual] recording"
        : `Archive recording ${index + 1}`,
    description:
      index === 1
        ? "Hidden sacred knowledge text"
        : "Community-provided context for a cultural recording.",
    ...(index === 1 && {
      culturalSignificance: "Hidden significance text",
      backgroundInfo: "Hidden background text",
    }),
    country: "India",
    stateRegion: "Nagaland",
    tribe: "Example community",
    culturalDomain: "Folk Song",
    language: "Example language",
    keywords: ["oral history"],
    contentFileType: "audio",
    contentUrl: "https://media.example.test/recording.mp3",
    translationFileUrl: "https://media.example.test/translation.pdf",
    accessTier: index === 1 ? "Restricted" : "Public",
    userId: { name: "Example contributor", email: "private@example.test" },
    consent: {
      consentType: "Written",
      permissionType: ["Research"],
      duration: "5 years",
      fileUrl: "https://private-doc.example.test/consent.pdf",
      consentNames: "Private name",
      digitalSignature: "private-signature",
    },
    verificationDocUrl: "https://private-doc.example.test/verification.pdf",
    contentCloudinaryId: "private-cloudinary-id",
    approvedAt: `2026-11-${String(index + 1).padStart(2, "0")}T00:00:00.000Z`,
    views: index,
    downloads: 0,
  }));
}

// In-memory repository used by tests; HTTP handlers and validation are the real
// production implementation. This does not claim MongoDB or SMTP integration.
export function fixtureModel(records) {
  function matches(item, query) {
    return Object.entries(query).every(([key, value]) =>
      key === "$or"
        ? value.some((condition) => matches(item, condition))
        : value instanceof RegExp
          ? value.test(String(item[key]))
          : item[key] === value,
    );
  }
  const chain = (items, single = false) => ({
    populate() {
      return this;
    },
    sort(options) {
      items.sort((a, b) => {
        for (const [field, direction] of Object.entries(options)) {
          if (a[field] !== b[field])
            return (a[field] > b[field] ? 1 : -1) * direction;
        }
        return 0;
      });
      return this;
    },
    skip(count) {
      items = items.slice(count);
      return this;
    },
    limit(count) {
      items = items.slice(0, count);
      return this;
    },
    async lean() {
      return single ? items[0] || null : items;
    },
  });
  return {
    find: (query) => chain(records.filter((item) => matches(item, query))),
    findById: (id) =>
      chain(
        records.filter((item) => item._id === id),
        true,
      ),
    countDocuments: async (query) =>
      records.filter((item) => matches(item, query)).length,
    exists: async (query) => records.some((item) => matches(item, query)),
    async findOneAndUpdate(query, update) {
      const item = records.find((candidate) => matches(candidate, query));
      if (!item) return null;
      for (const [key, amount] of Object.entries(update.$inc))
        item[key] = (item[key] || 0) + amount;
      return item;
    },
  };
}

export function createFixtureApp({ fail = false } = {}) {
  const app = express();
  const records = makeRecords();
  const messages = [];
  const notifications = [];
  const connect = async () => {
    if (fail) throw new Error("Test storage unavailable");
  };
  app.use(express.json());
  app.use(
    "/api/approved",
    createApprovedRouter({ model: fixtureModel(records), connect }),
  );
  app.use(
    "/api/contact",
    createContactRouter({
      connect,
      model: {
        async create(fields) {
          const message = { ...fields, _id: String(messages.length + 1) };
          messages.push(message);
          return message;
        },
      },
      notify: async (notification) => {
        notifications.push(notification);
        return false;
      },
      recipient: () => "repository@example.test",
    }),
  );
  return { app, records, messages, notifications };
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  const { app } = createFixtureApp();
  app.listen(5101, "127.0.0.1", () =>
    console.log(
      "Public website fixture API: http://127.0.0.1:5101 (in-memory data, no email delivery)",
    ),
  );
}
