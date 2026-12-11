import User from "../models/User.js";
import Permission from "../models/Permission.js";
import RolePermission from "../models/RolePermission.js";

export async function roleHasPermission(roleId, permissionName) {
  if (!roleId) return false;
  const permission = await Permission.findOne({ name: permissionName }).select('_id');
  if (!permission) return false;
  const mapping = await RolePermission.exists({ role: roleId, permission: permission._id });
  return !!mapping;
}


export async function getPermittedRole(userId, permissionName) {
  const user = await User.findById(userId).select('role');
  if (!user) return null;
  return await roleHasPermission(user.role, permissionName) ? user.role : false;
}
