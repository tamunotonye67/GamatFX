import crypto from "node:crypto";

/**
 * Vercel Serverless Function: Start Direct Google OAuth Flow
 * Redirects users to Google with a canonical redirect_uri on gamatfxacademy.com
 * (preventing redirect_uri_mismatch on www./jobs. subdomains) and seals state + nonce
 * in an AES-256-GCM authenticated token alongside cross-subdomain cookies so strict
 * mobile browsers/ITP never fail with "Invalid OAuth session state" or missing nonce.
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

function sealState(payload, secret) {
  const key = crypto.createHash("sha256").update(`gamat-oauth-v2:${secret}`).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");

  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, message: "Method not allowed" });
  }

  const clientId = (process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();

  if (!clientId || !clientSecret) {
    return res.status(200).json({
      ok: false,
      configured: false,
      hasClientId: Boolean(clientId),
      hasClientSecret: Boolean(clientSecret),
      message: "Direct Google OAuth environment variables are not configured.",
    });
  }

  const requestOrigin = getRequestOrigin(req);
  const redirectUri = getCanonicalRedirectUri(requestOrigin);
  const nextRoute = sanitizeNextRoute(req.query?.next);

  const sid = crypto.randomBytes(16).toString("hex");
  const rawNonce = crypto.randomBytes(24).toString("hex");
  const hashedNonce = crypto.createHash("sha256").update(rawNonce).digest("hex");

  const state = sealState(
    {
      sid,
      n: rawNonce,
      ro: requestOrigin,
      nx: nextRoute,
      exp: Date.now() + 10 * 60 * 1000, // 10 minutes
    },
    clientSecret
  );

  const isHttps = requestOrigin.startsWith("https://");
  const domainFlag = isGamatOrigin(requestOrigin) ? "; Domain=.gamatfxacademy.com" : "";
  const cookieFlags = `Path=/${domainFlag}; HttpOnly; SameSite=Lax; Max-Age=600${isHttps ? "; Secure" : ""}`;
  res.setHeader("Set-Cookie", [
    `gamat_oauth_state=${sid}; ${cookieFlags}`,
    `gamat_oauth_nonce=${rawNonce}; ${cookieFlags}`,
  ]);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce: hashedNonce,
    prompt: "select_account",
  });

  const url = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;

  if (req.query?.mode === "url") {
    return res.status(200).json({ ok: true, url });
  }

  return res.redirect(302, url);
}
