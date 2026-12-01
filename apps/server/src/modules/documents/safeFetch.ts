/**
 * Fetches a public web page for import, safely.
 *
 * Letting users make the server fetch any URL is a classic SSRF risk: someone
 * could point it at `http://localhost:5432`, the cloud metadata endpoint
 * (`169.254.169.254`) or internal services. This module only fetches
 * http(s) URLs whose hostname resolves exclusively to public IP addresses,
 * re-checks every redirect, and caps time and response size.
 *
 * Remaining risk: DNS could change between the check and the request (DNS
 * rebinding). For a hardened deployment, also block private ranges at the
 * network level (e.g. VPC egress rules).
 */
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { badRequest } from "../../lib/errors.js";

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;
const MAX_BYTES = 2 * 1024 * 1024;

const privateRanges = new BlockList();
// IPv4
privateRanges.addSubnet("0.0.0.0", 8, "ipv4");
privateRanges.addSubnet("10.0.0.0", 8, "ipv4");
privateRanges.addSubnet("100.64.0.0", 10, "ipv4");
privateRanges.addSubnet("127.0.0.0", 8, "ipv4");
privateRanges.addSubnet("169.254.0.0", 16, "ipv4");
privateRanges.addSubnet("172.16.0.0", 12, "ipv4");
privateRanges.addSubnet("192.0.0.0", 24, "ipv4");
privateRanges.addSubnet("192.168.0.0", 16, "ipv4");
privateRanges.addSubnet("198.18.0.0", 15, "ipv4");
privateRanges.addSubnet("224.0.0.0", 3, "ipv4");
// IPv6
privateRanges.addAddress("::", "ipv6");
privateRanges.addAddress("::1", "ipv6");
privateRanges.addSubnet("fc00::", 7, "ipv6");
privateRanges.addSubnet("fe80::", 10, "ipv6");
privateRanges.addSubnet("ff00::", 8, "ipv6");
// Note: don't add the IPv4-mapped range (::ffff:0:0/96) here. Node's BlockList
// also applies it to plain IPv4 addresses, which would block every public site.
// Mapped addresses are unwrapped and checked as IPv4 below instead.

export function isPrivateAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped?.[1]) return isPrivateAddress(mapped[1]);

  const family = isIP(address);
  if (family === 0) return true;
  return privateRanges.check(address, family === 4 ? "ipv4" : "ipv6");
}

async function assertPublicUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw badRequest("Enter a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:")
    throw badRequest("Only http and https URLs are allowed");
  if (url.username || url.password) throw badRequest("URLs with credentials are not allowed");

  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  try {
    addresses = isIP(hostname) ? [hostname] : (await lookup(hostname, { all: true })).map((a) => a.address);
  } catch {
    throw badRequest(`Could not find the website "${url.hostname}"`);
  }
  if (addresses.length === 0 || addresses.some(isPrivateAddress)) {
    throw badRequest("That address is not a public website");
  }
  return url;
}

export interface FetchedPage {
  url: string;
  html: string;
}

export async function fetchPublicPage(rawUrl: string): Promise<FetchedPage> {
  let url = await assertPublicUrl(rawUrl);

  for (let redirects = 0; ; redirects++) {
    let response: Response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { "User-Agent": "SupportBot-Importer/1.0", Accept: "text/html,text/plain" },
      });
    } catch {
      throw badRequest("Could not load that page. Check the URL and try again.");
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || redirects >= MAX_REDIRECTS) throw badRequest("Too many redirects");
      url = await assertPublicUrl(new URL(location, url).toString());
      continue;
    }

    if (!response.ok) throw badRequest(`The page returned HTTP ${response.status}`);
    const contentType = response.headers.get("content-type") ?? "";
    if (!/text\/html|text\/plain|application\/xhtml/.test(contentType)) {
      throw badRequest("That URL is not a web page");
    }
    return { url: url.toString(), html: await readLimited(response) };
  }
}

async function readLimited(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw badRequest("That page is too large to import (limit 2 MB)");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}
