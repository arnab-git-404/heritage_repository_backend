import "dotenv/config";
import mongoose from "mongoose";
import { seedSuperAdmin, superAdminConfig } from "../services/superAdminSeed.service.js";

async function run() {
  // Validate credentials before connecting or writing any records.
  const config = superAdminConfig();
  if (!process.env.MONGODB_URI) throw new Error("Set MONGODB_URI before running the seeder.");
  try {
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    const result = await seedSuperAdmin(config);
    console.log(`Super-admin account ${result.created ? "created" : "updated"}: ${result.email}`);
    console.log(`Role: ${result.role}; permissions granted: ${result.permissionCount}`);
    console.log("Sign in at /admin/login using the configured email and password.");
  } finally {
    await mongoose.disconnect();
  }
}

run().catch(error => {
  console.error("Super-admin seed failed:", error.message);
  process.exitCode = 1;
});
