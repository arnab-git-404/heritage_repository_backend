const metadataFields = [
  "_id",
  "submissionId",
  "title",
  "country",
  "stateRegion",
  "tribe",
  "clan",
  "village",
  "culturalDomain",
  "keywords",
  "language",
  "dateOfRecording",
  "contentFileType",
  "accessTier",
  "contentWarnings",
  "warningOtherText",
  "views",
  "downloads",
  "approvedAt",
  "createdAt",
];

export function isPublicContent(content) {
  return String(content.accessTier).toLowerCase() === "public";
}

// Written knowledge is shared only for public items; restricted and sacred items
// expose catalogue metadata (title, community, domain) so visitors can request access.
const publicOnlyFields = [
  "description",
  "culturalSignificance",
  "backgroundInfo",
  "contentUrl",
  "translationFileUrl",
];

// Public archive responses never contain consent documents, signatures, email
// addresses, verification files, or internal Cloudinary identifiers.
export function publicContent(content) {
  const result = Object.fromEntries(
    metadataFields
      .filter((key) => content[key] !== undefined)
      .map((key) => [key, content[key]]),
  );
  result.userId = content.userId?.name
    ? { name: content.userId.name }
    : undefined;
  result.keywords = content.keywords || [];
  result.contentWarnings = content.contentWarnings || [];
  result.consent = {
    consentType: content.consent?.consentType,
    permissionType: content.consent?.permissionType || [],
    duration: content.consent?.duration,
  };
  if (isPublicContent(content))
    for (const key of publicOnlyFields)
      if (content[key] !== undefined) result[key] = content[key];
  return result;
}

export function parseCatalogQuery(input) {
  const value = (key, fallback = "") => {
    if (input[key] === undefined) return fallback;
    if (typeof input[key] !== "string" || input[key].length > 200)
      throw new Error(`Invalid ${key}`);
    return input[key].trim();
  };
  const integer = (key, fallback, max) => {
    const raw = value(key, String(fallback));
    const number = Number(raw);
    if (
      !/^\d+$/.test(raw) ||
      !Number.isSafeInteger(number) ||
      number < 1 ||
      number > max
    )
      throw new Error(`Invalid ${key}`);
    return number;
  };
  const literal = (text) =>
    new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const query = {};
  for (const [parameter, field] of [
    ["country", "country"],
    ["state", "stateRegion"],
    ["culturalDomain", "culturalDomain"],
    ["accessTier", "accessTier"],
  ]) {
    const text = value(parameter);
    if (text) query[field] = text;
  }
  for (const field of ["tribe", "village"]) {
    const text = value(field);
    if (text) query[field] = literal(text);
  }
  const search = value("q");
  if (search)
    query.$or = [
      ...["title", "keywords", "tribe"].map((field) => ({ [field]: literal(search) })),
      // Matching hidden descriptions would reveal what a restricted item says.
      { description: literal(search), accessTier: /^public$/i },
    ];
  const sortKey = value("sort", "latest");
  const sorts = {
    latest: { approvedAt: -1, _id: -1 },
    oldest: { approvedAt: 1, _id: 1 },
    views: { views: -1, _id: -1 },
  };
  if (!Object.hasOwn(sorts, sortKey)) throw new Error("Invalid sort");
  const paged = value("paged", "false");
  if (!["true", "false"].includes(paged)) throw new Error("Invalid paged");
  return {
    query,
    sort: sorts[sortKey],
    page: integer("page", 1, 1000000),
    limit: integer("limit", 50, 100),
    paged: paged === "true",
  };
}
