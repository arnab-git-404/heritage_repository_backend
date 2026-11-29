import { getPermittedRole } from "../services/permissions.service.js";

export function requirePermission(permissionName) {
  return async (req, res, next) => {
    try {
      if (!req.userId) return res.status(401).json({ errors: [{ msg: "Authentication required" }] });
      const role = await getPermittedRole(req.userId, permissionName);
      if (role === null) return res.status(401).json({ errors: [{ msg: "Authentication required" }] });
      if (role === false) return res.status(403).json({ errors: [{ msg: "Insufficient permissions" }] });
      req.userRoleId = role;
      next();
    } catch (error) {
      console.error("Permission check failed:", error);
      res.status(500).json({ errors: [{ msg: "Authorization check failed" }] });
    }
  };
}
