import { createHash, timingSafeEqual } from "node:crypto";
import dns from "node:dns/promises";
import { isIP } from "node:net";

export function payfastConfig(schoolId) {
  const merchantId = process.env.PAYFAST_MERCHANT_ID?.trim();
  const merchantKey = process.env.PAYFAST_MERCHANT_KEY?.trim();
  const passphrase = process.env.PAYFAST_PASSPHRASE?.trim();
  const targetSchool = Number(process.env.PAYFAST_SCHOOL_ID);
  const sandbox = process.env.PAYFAST_SANDBOX !== "false";
  if (!Number.isSafeInteger(targetSchool) || targetSchool < 1 ||
      (schoolId != null && Number(schoolId) !== targetSchool) ||
      !/^\d{8}$/.test(merchantId || "") || !merchantKey || !passphrase) return null;
  try {
    const client = new URL(process.env.PUBLIC_CLIENT_URL);
    const api = new URL(process.env.PUBLIC_API_URL);
    if (api.protocol !== "https:" || api.username || api.password || api.search || api.hash ||
        client.protocol !== "https:" || client.username || client.password || client.search || client.hash ||
        [api.hostname, client.hostname].some((host) => host === "localhost" || isIP(host.replace(/^\[|\]$/g, "")))) return null;
    const host = sandbox ? "sandbox.payfast.co.za" : "www.payfast.co.za";
    const basePath = api.pathname.replace(/\/+$/, "");
    api.pathname = (basePath.endsWith("/api") ? basePath : basePath + "/api") + "/payments/webhook";
    return { merchantId, merchantKey, passphrase, targetSchool, host, sandbox, notifyUrl: api.href };
  } catch {
    return null;
  }
}

// PHP urlencode encodes spaces as "+" and escapes "*" in signed fields.
const encode = (value) => new URLSearchParams([["v", String(value)]])
  .toString().slice(2).replaceAll("*", "%2A");

export const formPairs = (pairs) =>
  [...pairs].map(([key, value]) => encode(key) + "=" + encode(value)).join("&");

export function payfastSignature(form, passphrase) {
  return createHash("md5").update(form + "&passphrase=" + encode(passphrase)).digest("hex");
}

export function hasValidSignature(form, actual, passphrase) {
  if (!/^[a-f0-9]{32}$/.test(actual || "")) return false;
  return timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(payfastSignature(form, passphrase), "hex"));
}

export async function isPayfastSource(req) {
  // Vercel overwrites its forwarding header. Direct requests use the socket.
  const reported = process.env.VERCEL === "1" ? req.get("x-vercel-forwarded-for") : req.socket.remoteAddress;
  const address = reported?.trim().replace(/^::ffff:/i, "");
  if (!address || !isIP(address)) return false;
  const sources = ["www.payfast.co.za", "sandbox.payfast.co.za", "w1w.payfast.co.za", "w2w.payfast.co.za"];
  const resolved = await Promise.allSettled(sources.map((host) => dns.lookup(host, { all: true })));
  if (resolved.every((result) => result.status === "rejected")) throw new Error("Payfast IP lookup failed.");
  return resolved.some((result) => result.status === "fulfilled" &&
    result.value.some((entry) => entry.address === address));
}

export function amountInCents(value) {
  if (!/^\d{1,7}\.\d{2}$/.test(value || "")) return null;
  const [rand, cents] = value.split(".").map(Number);
  return rand * 100 + cents;
}
