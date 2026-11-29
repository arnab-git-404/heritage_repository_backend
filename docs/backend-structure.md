The backend uses a single Express application and one route registry.

```text
server.js       Connect to MongoDB, start HTTP, handle process shutdown
app.js          Configure Express, mount routes, install the final error handler
config/         Environment-based CORS and Cloudinary configuration
routes/         URL mappings, validation chains, and middleware order
controllers/    Read HTTP inputs, call services, write responses and errors
middlewares/    Authentication, permissions, ownership, uploads, rate limits, validation
services/       Business operations, persistence, provider calls, content history
models/         Mongoose schemas and model hooks
constants/      Roles and permission names
utils/          Shared database, mail, error, and profile helpers
test/, tests/   Public API, application wiring, and content history regression tests
```

All API routers are mounted in `routes/index.js`. Revision routes are mounted once
inside the submissions router. The home and health endpoints use `system.routes.js`.
Importing `app.js` creates the application without opening a port or connecting to
MongoDB; `server.js` owns startup.

The ERP uses `Authorization: Bearer <token>`, signed with `JWT_SECRET`, and expects
`{ token }` from registration, login, and token refresh. That is now the single
authentication flow. The former cookie flow registered the same URLs ahead of the
ERP routes and has been removed. Logout clears the old cookies; the client removes
its bearer token. Existing bearer tokens remain valid until their expiration.
The `/api/users` profile aliases now require the same authentication and use the
same profile services as `/api/auth`.

Use `middlewares/` for all Express middleware. The former `middleware/rbac.js`
has moved to `middlewares/rbac.middleware.js`; permission queries live in
`services/permissions.service.js`. Upload limits and Cloudinary configuration are
defined centrally, and submission/amendment file uploads share a storage service.
Expected service failures use `ServiceError`; controllers preserve endpoint-specific
response formats. The final error middleware handles forwarded errors and Multer
failures after every router.

The public archive/contact router factories still accept dependency overrides for
tests. Public URL paths, pagination, privacy filtering, contact persistence, rate
limits, and history retention behavior are retained. The legacy updates router is
structured but remains unmounted, matching its previous state. The one-off
`finalize-history.mjs` source-rewriting script was retired after its changes were
incorporated; it is not a database migration.

Run `npm test` from the backend directory. Live MongoDB, SMTP, and Cloudinary
integration checks require configured services and are separate from these tests.

API activity logging runs before request parsing for `/api` requests using only
`POST`, `PUT`, `PATCH`, or `DELETE`, including rejected bodies and unknown write
endpoints. `GET`, `HEAD`, `OPTIONS`, `TRACE`, and `CONNECT` bypass logging entirely.
The schema and method filters enforce the same four-method allowlist. Existing
records for other methods are excluded from listing, detail access, and totals,
without deleting stored history. The
`ActivityLog` model stores a generated request ID, method, pathname, action,
verified user reference (or anonymous actor), status, outcome, duration, and timestamps. Responses
include `X-Request-Id`. Successful registration, login, and refresh also associate
the resulting user with the request. Response finish/close listeners record each
request once; interrupted responses have outcome `aborted` and status `499`.

Client fields include IP address, forwarded-for chain, browser, OS, device,
origin, referrer, and user agent. `req.ip` respects `TRUST_PROXY_HOPS`; the
forwarded-for header is separately recorded as an untrusted client-supplied chain.
Browser/OS/device detection uses common user-agent patterns and returns Unknown
when it cannot identify the client. Origin/referrer URLs omit credentials,
query strings, and fragments. Keep secrets out of URL path segments as well.

Request body, query params, selected request headers, and JSON response snapshots
are captured with nested credential/token/password/cookie/signature/private-file
fields redacted. Headers use an allowlist. Each section is bounded to 16 KiB,
six levels of nesting, 50 object fields, 20 array items, and 2,000 characters per
string; `captureTruncated` identifies shortened snapshots. Binary responses,
multipart forms, raw malformed bodies, and activity-log responses are omitted.
This prevents logging file contents or recursively copying activity logs.

User names and roles are populated when viewing logs. New entries also retain
the user's ID as `actorIdentifier`, so it remains visible after account deletion.
This repository has no custom staff/student user code; the UI uses its existing
MongoDB user ID. Logs are read-only through the API, with no delete or update
endpoint and no automatic expiration policy. Existing metadata-only entries
remain readable; fields that were never captured cannot be backfilled.

The request writer is best effort and runs after the response. A database outage
or process termination can lose a log entry; write failures are reported on the
server without changing the response. No delivery queue or retry worker is added.
MongoDB indexes support timestamp, actor, method, status, and outcome queries.

`GET /api/admin/activity-logs` and `GET /api/admin/activity-logs/:id` require
`activity_log:view`. List responses exclude payloads and raw user agents; the
detail endpoint loads them on demand. Search matches endpoints, user IDs/names,
IP addresses, browsers, and operating systems. Filters include action, method,
status/outcome, user ID, and date range; the default page size is 30. The list
also returns `summary.totalLogs` across tracked write methods and success/failed/row counts
for the loaded page. Legacy entries without an action do not match action filters.

Run
`npm run seed:rbac` after deploying the permission change to grant it to the
existing Admin role. The existing seed script can also promote `ADMIN_EMAIL` as
documented in that script. The frontend page is `/admin/activity-logs`, available
in the admin sidebar. It provides summary cards, filters, bounded pagination,
refresh, client columns, and a details modal with request/response tabs. Clear
clears the search; Clear filters resets all filters. Date filters cover
whole days in the browser's local timezone, converted to explicit ISO timestamps.

The separate `admin-activity.openapi.json` describes this privileged API; the
public website specification remains public-only. Reading or refreshing the log
viewer does not create activity entries.

To create or recover the privileged account, run `npm run seed:superadmin` from
the backend directory. Configure the following in the backend `.env` first:

```dotenv
MONGODB_URI=<your MongoDB connection URI>
SUPER_ADMIN_NAME=Super Admin
SUPER_ADMIN_EMAIL=<your admin email>
SUPER_ADMIN_PASSWORD=<your plaintext password>
```

`SUPER_ADMIN_NAME` is optional. Blank `SUPER_ADMIN_EMAIL`/`SUPER_ADMIN_PASSWORD`
values fall back to the existing `ADMIN_EMAIL`/`ADMIN_PASSWORD` variables. The
password must contain at least six characters and fit bcrypt's 72-byte UTF-8
limit. The application also needs `JWT_SECRET` configured to issue login tokens.

The command seeds all canonical permissions and roles, grants every defined
permission to `SuperAdmin`, then creates the configured account or updates the
account with that normalized email. It assigns `SuperAdmin`, resets the password
using the User model's hashing hook, clears stored refresh/password-reset fields,
and ensures a profile exists without overwriting existing profile details.
Rerunning the command restores the configured password and grants without
duplicating users, roles, permissions, or mappings. No password is printed.
Use the configured credentials at `/admin/login` after running it.

Both seed commands share `services/rbacSeed.service.js`. The reference-only
`seed:rbac` command retains its optional legacy Admin promotion, but never
downgrades an existing `SuperAdmin` to `Admin`. Future permission constants are
granted on the next run of either seed command; there is no runtime RBAC bypass.

Application configuration lives in the singleton `Setting` document with
`_id: application`. `schemaVersion` describes the document format; `version`
is an optimistic edit counter. `createdAt`, `updatedAt`, and `updatedBy` record
configuration changes. Each section uses a typed subschema. SMTP is the first
section; add future sections with explicit fields/validation and section-specific
updates instead of storing unrestricted JSON. SMTP updates preserve other sections.

The Settings page at `/admin/settings` uses native form controls and its own
`Settings.css`. SMTP fields include enabled status, server/port, encryption mode,
authentication, sender/reply-to addresses, support address, and website enquiry
inbox. `GET /api/admin/settings` requires `settings:view` and returns disabled
defaults without writing when no document exists. `PATCH /api/admin/settings/smtp`
requires `settings:manage`; submit `{ version, smtp }`. Stale edits return 409.
Run `npm run seed:rbac` after deployment to add these permissions to Admin and
SuperAdmin. The application does not run that seed automatically.

Passwords are encrypted with AES-256-GCM and excluded from normal model selection.
Responses expose only `hasPassword`, never plaintext or ciphertext. A blank
password preserves the saved value; a replacement updates it. `clearPassword`
explicitly removes it, subject to enabled/authentication validation. A dedicated
`SETTINGS_ENCRYPTION_KEY` can contain 32 random bytes encoded as 64 hex characters.
If omitted, a separate encryption key is derived from `JWT_SECRET` using HKDF.
Keep the active key stable across server instances and restarts. If that key
changes, re-enter the SMTP password in Settings; it cannot be recovered from
the API. Save encryption keys securely along with database recovery procedures.

`utils/mailer.js` delegates delivery to `services/smtp.service.js`, which reads
the saved SMTP configuration for each send. Legacy `SMTP_*`, `CONTACT_EMAIL`,
and `SUPPORT_EMAIL` environment values are no longer used for email delivery.
Until SMTP is saved and enabled, application mail returns false; contact enquiries
are still persisted. Contact notification recipients use the saved enquiry inbox,
then the support email, then the sender email. Current SMTP environment values
are not automatically imported or removed from a local `.env`.

`POST /api/admin/settings/smtp/test` requires `settings:manage`, accepts `{ to }`,
uses saved settings, and is limited to five requests per user per 15 minutes.
Success means the SMTP server accepted the message, not confirmed inbox delivery.
STARTTLS is required in starttls mode; tls mode uses implicit TLS. Certificate
verification remains enabled. None mode explicitly permits a plaintext connection
for trusted networks. Transport options follow the [Nodemailer SMTP documentation](https://nodemailer.com/smtp).
The separate `admin-settings.openapi.json` describes this API.

Settings regression tests use a local in-memory database adapter and a TCP SMTP
stand-in with the actual Nodemailer client. They do not modify a live database
or send internet email. Real-provider delivery and browser interaction are
separate verification steps.
