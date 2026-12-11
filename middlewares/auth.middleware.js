import jwt from "jsonwebtoken";

export function requireAuth(req, res, next) {
  const authorization = req.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : null;
  if (!token) return res.status(401).json({ errors: [{ msg: "Authentication required" }] });
  if (!process.env.JWT_SECRET) {
    return res.status(500).json({ errors: [{ msg: "Server misconfiguration: JWT secret not set" }] });
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload?.user?.id) return res.status(401).json({ errors: [{ msg: "Invalid token" }] });
    req.userId = payload.user.id;
    next();
  } catch {
    return res.status(401).json({ errors: [{ msg: "Invalid or expired token" }] });
  }
}
