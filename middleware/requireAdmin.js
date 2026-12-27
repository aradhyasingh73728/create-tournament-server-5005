import jwt from "jsonwebtoken";

function getAdminJwtSecret() {
  return (
    process.env.ADMIN_JWT_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    ""
  );
}

function getAdminAuthUrl() {
  const raw = process.env.ADMIN_AUTH_URL?.trim() || "";
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return "";
    }
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

export async function requireAdmin(req, res, next) {
  try {
    const authHeader = String(req.headers.authorization || "");
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        error: "Admin authorization token required.",
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        success: false,
        error: "Admin authorization token missing.",
      });
    }

    const jwtSecret = getAdminJwtSecret();
    if (jwtSecret) {
      try {
        const decoded = jwt.verify(token, jwtSecret, {
          algorithms: ["HS256"],
        });

        if (decoded?.role !== "admin") {
          return res.status(403).json({
            success: false,
            error: "Admin access required.",
          });
        }

        req.admin = {
          ...decoded,
          id: decoded.id || decoded.sub || "admin",
        };
        return next();
      } catch (error) {
        console.error("ADMIN JWT VERIFICATION FAILED:", {
          name: error.name,
          message: error.message,
        });
        return res.status(401).json({
          success: false,
          error: "Invalid or expired admin token.",
        });
      }
    }

    const adminAuthUrl = getAdminAuthUrl();
    if (adminAuthUrl) {
      const verifyRes = await fetch(`${adminAuthUrl}/admin/verify`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15000),
      });

      if (!verifyRes.ok) {
        return res.status(401).json({
          success: false,
          error: "Invalid or expired admin token.",
        });
      }

      const verifyData = await verifyRes.json().catch(() => ({}));
      if (!verifyData?.success) {
        return res.status(403).json({
          success: false,
          error: "Admin access denied.",
        });
      }

      req.admin = verifyData.admin || { id: verifyData.adminId || "admin" };
      return next();
    }

    return res.status(503).json({
      success: false,
      error:
        "Admin authentication is not configured. Set ADMIN_JWT_SECRET (or ADMIN_AUTH_URL).",
    });
  } catch (err) {
    console.error("ADMIN VERIFY ERROR:", err?.message || err);
    return res.status(503).json({
      success: false,
      error: "Admin authentication service unavailable.",
    });
  }
}
