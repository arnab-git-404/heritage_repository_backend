import User from "../models/User.js";
import UserDetails from "../models/UserDetails.js";
import { ROLES } from "../constants/roles.js";
import { seedRbac } from "./rbacSeed.service.js";

export function superAdminConfig(env = process.env) {
  const name = (env.SUPER_ADMIN_NAME || "Super Admin").trim();
  const email = (env.SUPER_ADMIN_EMAIL || env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = env.SUPER_ADMIN_PASSWORD || env.ADMIN_PASSWORD || "";
  if (!email || !password) throw new Error("Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD (or ADMIN_EMAIL and ADMIN_PASSWORD).");
  if (!name || name.length > 50) throw new Error("SUPER_ADMIN_NAME must contain 1 to 50 characters.");
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("The configured super-admin email is invalid.");
  if (password.trim().length === 0 || password.length < 6 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("The super-admin password must contain at least 6 characters and at most 72 UTF-8 bytes.");
  }
  return { name, email, password };
}

export async function seedSuperAdmin({ name, email, password }) {
  const { roleIds, permissionCount } = await seedRbac();
  let user = await User.findOne({ email }).select("+password +refreshToken +resetPasswordToken +resetPasswordExpires");
  const created = !user;
  if (!user) user = new User({ name, email });
  user.name = name;
  user.role = roleIds.get(ROLES.SUPER_ADMIN);
  // Use save() so the User model hashes the supplied plaintext exactly once.
  user.password = password;
  user.markModified("password");
  user.refreshToken = undefined;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  await user.save();

  // Preserve existing profile details and repair a missing profile on a rerun.
  await UserDetails.findOneAndUpdate(
    { user: user._id }, { $setOnInsert: { user: user._id } },
    { upsert: true, new: true, runValidators: true },
  );
  return { created, email: user.email, role: ROLES.SUPER_ADMIN, permissionCount };
}
