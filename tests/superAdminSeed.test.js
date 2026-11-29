import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

mongoose.set("autoCreate", false);
mongoose.set("autoIndex", false);
mongoose.set("bufferCommands", false);

const { default: User } = await import("../models/User.js");
const { default: UserDetails } = await import("../models/UserDetails.js");
const { default: Role } = await import("../models/Role.js");
const { default: Permission } = await import("../models/Permission.js");
const { default: RolePermission } = await import("../models/RolePermission.js");
const { ROLES } = await import("../constants/roles.js");
const { PERMISSIONS } = await import("../constants/permissions.js");
const { seedSuperAdmin, superAdminConfig } = await import("../services/superAdminSeed.service.js");

test("super-admin configuration uses explicit credentials or the existing ADMIN variables", () => {
  const config = superAdminConfig({ SUPER_ADMIN_EMAIL: " OWNER@EXAMPLE.TEST ", SUPER_ADMIN_PASSWORD: "Example!123" });
  assert.equal(config.email, "owner@example.test");
  assert.equal(config.name, "Super Admin");
  assert.equal(superAdminConfig({ ADMIN_EMAIL: "admin@example.test", ADMIN_PASSWORD: "Example!123" }).email, "admin@example.test");
  assert.equal(superAdminConfig({ ADMIN_EMAIL: "legacy@example.test", ADMIN_PASSWORD: "Legacy!123", SUPER_ADMIN_EMAIL: "owner@example.test", SUPER_ADMIN_PASSWORD: "Current!123" }).password, "Current!123");
  for (const env of [{}, { SUPER_ADMIN_EMAIL: "invalid", SUPER_ADMIN_PASSWORD: "Example!123" },
    { SUPER_ADMIN_EMAIL: "owner@example.test", SUPER_ADMIN_PASSWORD: "short" },
    { SUPER_ADMIN_EMAIL: "owner@example.test", SUPER_ADMIN_PASSWORD: "x".repeat(73) }]) {
    assert.throws(() => superAdminConfig(env));
  }
});

test("seeding creates all grants, hashes the password, and reruns recover the same account without duplicates", async t => {
  const permissions = new Map();
  const roles = new Map();
  const mappings = new Map();
  const profiles = new Map();
  let storedUser;
  let inserts = 0;

  // Local collection adapters exercise the actual User validation/password save hook.
  // No CLI seed is imported, and no live database is connected or modified.
  for (const [Model, records] of [[Permission, permissions], [Role, roles]]) {
    t.mock.method(Model, "findOneAndUpdate", async (filter, change) => {
      const doc = records.get(filter.name) || { _id: new mongoose.Types.ObjectId(), name: filter.name };
      Object.assign(doc, change.$set || {});
      records.set(filter.name, doc);
      return doc;
    });
  }
  t.mock.method(RolePermission, "findOneAndUpdate", async filter => {
    mappings.set(`${filter.role}:${filter.permission}`, filter);
    return filter;
  });
  t.mock.method(UserDetails, "findOneAndUpdate", async (filter, change) => {
    const key = String(filter.user);
    if (!profiles.has(key)) profiles.set(key, { ...change.$setOnInsert });
    return profiles.get(key);
  });
  t.mock.method(User, "findOne", filter => ({ select: async () => storedUser?.email === filter.email ? User.hydrate(storedUser) : null }));
  t.mock.method(User.collection, "insertOne", async doc => {
    inserts++;
    storedUser = { ...doc };
    return { acknowledged: true, insertedId: doc._id };
  });
  t.mock.method(User.collection, "updateOne", async (filter, changes) => {
    assert.equal(String(filter._id), String(storedUser._id));
    Object.assign(storedUser, changes.$set || {});
    for (const key of Object.keys(changes.$unset || {})) delete storedUser[key];
    return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
  });

  const env = { SUPER_ADMIN_NAME: "Owner", SUPER_ADMIN_EMAIL: "owner@example.test", SUPER_ADMIN_PASSWORD: "Example!123" };
  const first = await seedSuperAdmin(superAdminConfig(env));
  assert.equal(first.created, true);
  assert.equal(first.role, ROLES.SUPER_ADMIN);
  assert.equal(String(storedUser.role), String(roles.get(ROLES.SUPER_ADMIN)._id));
  assert.notEqual(storedUser.password, env.SUPER_ADMIN_PASSWORD);
  assert.equal(await bcrypt.compare(env.SUPER_ADMIN_PASSWORD, storedUser.password), true);
  assert.equal(permissions.size, Object.keys(PERMISSIONS).length);
  for (const permission of permissions.values()) assert.ok(mappings.has(`${storedUser.role}:${permission._id}`));
  const originalId = String(storedUser._id);
  const mappingCount = mappings.size;
  profiles.get(originalId).bio = "Preserved profile";
  storedUser.resetPasswordToken = "outdated-reset";
  storedUser.refreshToken = "outdated-refresh";
  storedUser.role = roles.get(ROLES.VIEWER)._id;
  // Also recover a legacy account whose password was incorrectly stored as plaintext.
  storedUser.password = "Replacement!456";

  const second = await seedSuperAdmin(superAdminConfig({ ...env, SUPER_ADMIN_PASSWORD: "Replacement!456" }));
  assert.equal(second.created, false);
  assert.equal(String(storedUser._id), originalId);
  assert.equal(inserts, 1);
  assert.equal(mappings.size, mappingCount);
  assert.equal(profiles.size, 1);
  assert.equal(profiles.get(originalId).bio, "Preserved profile");
  assert.equal(storedUser.resetPasswordToken, undefined);
  assert.equal(storedUser.refreshToken, undefined);
  assert.equal(await bcrypt.compare("Replacement!456", storedUser.password), true);
  assert.equal(await bcrypt.compare("Example!123", storedUser.password), false);
  assert.equal(String(storedUser.role), String(roles.get(ROLES.SUPER_ADMIN)._id));
});
