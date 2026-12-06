// Sign-in from the HitLights Command Center (Cleo).
//
// Cleo sends a signed-in person to GET /sso?token=<pass>. The pass is
//   base64url(JSON payload) + "." + base64url(HMAC-SHA256(SSO_SECRET, payload))
// with payload { v: 1, sub: email, name, tool: "ad-creative", admin, iat, exp, jti }.
// It's valid for 60 seconds and only once. The shared team password still works.
import crypto from "node:crypto";

export const SSO_TOOL = "ad-creative";

export function verifySsoPass(token, secret, tool = SSO_TOOL, nowMs = Date.now()) {
  try {
    const t = String(token || ""), i = t.indexOf(".");
    if (!secret || secret.length < 32 || i < 1 || t.length > 2000) return null;
    const payload = t.slice(0, i);
    const a = Buffer.from(crypto.createHmac("sha256", secret).update(payload).digest("base64url"));
    const b = Buffer.from(t.slice(i + 1));
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const p = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const now = Math.floor(nowMs / 1000);
    if (!p || p.v !== 1 || p.tool !== tool || typeof p.sub !== "string" || !p.sub.includes("@")) return null;
    if (typeof p.exp !== "number" || p.exp < now || p.iat > now + 5) return null;
    if (typeof p.jti !== "string" || !p.jti) return null;
    return p;
  } catch { return null; }
}

// Remembers used passes until they expire, so a pass can't be replayed.
export class UsedPasses {
  constructor(now = () => Date.now()) { this.now = now; this.seen = new Map(); }
  claim(jti, expSeconds) {
    const t = this.now();
    for (const [k, exp] of this.seen) if (exp * 1000 < t) this.seen.delete(k);
    if (this.seen.has(jti)) return false;
    this.seen.set(jti, expSeconds);
    return true;
  }
}
