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
