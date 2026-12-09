import crypto from "node:crypto";

/**
 * Vercel Serverless Function: Direct Google OAuth Callback
 * Exchanges Google's authorization code for an ID token on gamatfxacademy.com
 * and hands the ID token + nonce to the frontend to sign into Supabase via signInWithIdToken.
 */

const CANONICAL_ORIGIN = "https://gamatfxacademy.com";

function getRequestOrigin(req) {
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "gamatfxacademy.com")
    .split(",")[0]
    .trim();
  return `${proto}://${host}`;
}

function isGamatOrigin(origin) {
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === "gamatfxacademy.com" || host.endsWith(".gamatfxacademy.com");
  } catch {
    return false;
  }
}

function getCanonicalRedirectUri(origin) {
  const envRedirect = (process.env.GOOGLE_REDIRECT_URI || "").trim();
  if (envRedirect) return envRedirect;
  if (isGamatOrigin(origin)) {
    return `${CANONICAL_ORIGIN}/api/auth/google-callback`;
  }
  return `${origin}/api/auth/google-callback`;
}

function sanitizeNextRoute(raw) {
  if (!raw || typeof raw !== "string") return "/dashboard";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/dashboard";
  if (trimmed.startsWith("/login") || trimmed.startsWith("/signup")) return "/dashboard";
  return trimmed.slice(0, 200);
}

function parseCookies(cookieHeader) {
  const out = {};
  String(cookieHeader || "")
    .split(";")
    .forEach((part) => {
      const idx = part.indexOf("=");
      if (idx > 0) {
        const k = part.slice(0, idx).trim();
        const v = part.slice(idx + 1).trim();
        try {
          out[k] = decodeURIComponent(v);
        } catch {
          out[k] = v;
        }
      }
    });
  return out;
}

function unsealState(token, secret) {
  try {
    const raw = Buffer.from(String(token), "base64url");
    if (raw.length < 29) return null;
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const encrypted = raw.subarray(28);
    const key = crypto.createHash("sha256").update(`gamat-oauth-v2:${secret}`).digest();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(decrypted);
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");

  const requestOrigin = getRequestOrigin(req);
  const isHttps = requestOrigin.startsWith("https://");
  const clearHostFlags = `Path=/; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? "; Secure" : ""}`;
  const clearCookies = [
    `gamat_oauth_state=; ${clearHostFlags}`,
    `gamat_oauth_nonce=; ${clearHostFlags}`,
  ];
  if (isGamatOrigin(requestOrigin)) {
    const clearDomainFlags = `Path=/; Domain=.gamatfxacademy.com; HttpOnly; SameSite=Lax; Max-Age=0${isHttps ? "; Secure" : ""}`;
    clearCookies.push(
      `gamat_oauth_state=; ${clearDomainFlags}`,
      `gamat_oauth_nonce=; ${clearDomainFlags}`
    );
  }
  res.setHeader("Set-Cookie", clearCookies);

  let targetOrigin = requestOrigin;
  const failRedirect = (msg) =>
    res.redirect(302, `${targetOrigin}/#/login?oauth_error=${encodeURIComponent(msg)}`);

  try {
    const { code, state, error, error_description } = req.query || {};
    if (error) {
      const detail = error_description ? `${String(error)}: ${String(error_description)}` : String(error);
      return failRedirect(`Google sign-in was cancelled or failed (${detail}).`);
    }

    const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || "").trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
    if (!clientId || !clientSecret) {
      return failRedirect("Google OAuth is not configured on the server.");
    }

    if (!state) {
      return failRedirect("Missing OAuth session state. Please try signing in again.");
    }

    const cookies = parseCookies(req.headers.cookie);
    const sealed = unsealState(String(state), clientSecret);
    let resolvedNonce = cookies.gamat_oauth_nonce || "";
    let nextRoute = "/dashboard";

    if (sealed) {
      // If the browser returned the state cookie, ensure it matches the sealed session ID.
      // If strict browser/ITP/WebView stripped the cookie across the Google redirect hop,
      // the authenticated AES-256-GCM token + 10-minute expiry still verifies authenticity.
      if (cookies.gamat_oauth_state && sealed.sid && cookies.gamat_oauth_state !== sealed.sid) {
        return failRedirect("OAuth session state mismatch. Please try signing in again.");
      }
      if (!resolvedNonce && typeof sealed.n === "string") {
        resolvedNonce = sealed.n;
      }
      if (typeof sealed.ro === "string" && (sealed.ro === requestOrigin || (isGamatOrigin(sealed.ro) && isGamatOrigin(requestOrigin)))) {
        targetOrigin = sealed.ro;
      }
      nextRoute = sanitizeNextRoute(sealed.nx);
    } else if (!cookies.gamat_oauth_state || cookies.gamat_oauth_state !== String(state)) {
      // Backward-compatible fallback for any in-flight legacy cookie state
      return failRedirect("Invalid or expired OAuth session state. Please try signing in again.");
    }

    if (!code) {
      return failRedirect("Missing authorization code from Google.");
    }

    const redirectUri = getCanonicalRedirectUri(requestOrigin);
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }).toString(),
    });

    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.id_token) {
      return failRedirect(tokenData.error_description || tokenData.error || "Failed to exchange Google token.");
    }

    const nonceParam = resolvedNonce
      ? `&google_nonce=${encodeURIComponent(resolvedNonce)}`
      : "";
    const sep = nextRoute.includes("?") ? "&" : "?";

    return res.redirect(
      302,
      `${targetOrigin}/#${nextRoute}${sep}google_id_token=${encodeURIComponent(tokenData.id_token)}${nonceParam}`
    );
  } catch (err) {
    return failRedirect(err?.message || "Unexpected error during Google sign-in.");
  }
}
