// Reference-data seed. Account creation/password recovery uses seed:superadmin.
import "dotenv/config";
import mongoose from "mongoose";
import { dbConnect } from "../utils/db.js";
import User from "../models/User.js";
import { ROLES } from "../constants/roles.js";
import { seedRbac } from "../services/rbacSeed.service.js";

async function seed() {
  try {
    await dbConnect();
    const { roleIds, permissionCount, mappingsWritten } = await seedRbac();
    console.log(`Permissions seeded: ${permissionCount}`);
    console.log(`Roles seeded: ${roleIds.size}`);
    console.log(`Role-permission mappings ensured: ${mappingsWritten}`);

    // Preserve the legacy Admin bootstrap without downgrading a SuperAdmin.
    if (process.env.ADMIN_EMAIL) {
      const email = process.env.ADMIN_EMAIL.trim().toLowerCase();
      const user = await User.findOne({ email });
      if (user && String(user.role) !== String(roleIds.get(ROLES.SUPER_ADMIN))) {
        user.role = roleIds.get(ROLES.ADMIN);
        await user.save();
        console.log(`Promoted ${email} to ${ROLES.ADMIN}`);
      } else if (!user) {
        console.log("Admin account not found. Run npm run seed:superadmin to create the privileged account.");
      }
    }
  } finally {
    await mongoose.disconnect();
  }
}

seed().catch(error => {
  console.error("RBAC seed failed:", error.message);
  process.exitCode = 1;
});
