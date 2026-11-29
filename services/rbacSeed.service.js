import Role from "../models/Role.js";
import Permission from "../models/Permission.js";
import RolePermission from "../models/RolePermission.js";
import { PERMISSIONS, PERMISSION_DESCRIPTIONS } from "../constants/permissions.js";
import { ROLE_PERMISSIONS } from "../constants/roles.js";

// Both seed commands share the same canonical roles and permission grants.
export async function seedRbac() {
  const permissionIds = new Map();
  for (const name of Object.values(PERMISSIONS)) {
    const permission = await Permission.findOneAndUpdate(
      { name }, { $set: { description: PERMISSION_DESCRIPTIONS[name] || "" } },
      { new: true, upsert: true, runValidators: true },
    );
    permissionIds.set(name, permission._id);
  }

  const roleIds = new Map();
  for (const name of Object.keys(ROLE_PERMISSIONS)) {
    const role = await Role.findOneAndUpdate(
      { name }, { $setOnInsert: { name } },
      { new: true, upsert: true, runValidators: true },
    );
    roleIds.set(name, role._id);
  }

  let mappingsWritten = 0;
  for (const [roleName, permissionNames] of Object.entries(ROLE_PERMISSIONS)) {
    for (const name of permissionNames) {
      const mapping = { role: roleIds.get(roleName), permission: permissionIds.get(name) };
      await RolePermission.findOneAndUpdate(mapping, { $setOnInsert: mapping },
        { upsert: true, runValidators: true });
      mappingsWritten++;
    }
  }
  return { roleIds, permissionCount: permissionIds.size, mappingsWritten };
}
