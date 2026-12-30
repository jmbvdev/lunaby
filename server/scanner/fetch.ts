import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

export function target(input: unknown): URL {
  if (
    typeof input !== "string" ||
    input.length > 512 ||
    !/^https:\/\//i.test(input) ||
    /[\s\\?#@]/.test(input)
  )
    throw Error("Invalid URL");
  const url = new URL(input);
  const host = url.hostname;
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    isIP(host) ||
    !/^([a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}$/.test(host) ||
    /\.(local|localhost|internal|home|lan|arpa|invalid|test|onion)$/.test(host)
  )
    throw Error("Public HTTPS only");
  return url;
}

export function pin(addresses: string[]) {
  if (
    !addresses.length ||
    addresses.some(
      (ip) => isIP(ip) !== 4 || ipaddr.parse(ip).range() !== "unicast" || ip === "168.63.129.16",
    )
  )
    throw Error("Non-public address");
  return addresses[0];
}

// Do not follow redirects or resolve the hostname a second time. TLS still checks the hostname.
export async function fetchPage(input: string, signal?: AbortSignal) {
  const url = target(input);
  let timer: NodeJS.Timeout | undefined;
  const records = await Promise.race([
    lookup(url.hostname, { all: true, family: 4 }),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Error("DNS timeout")), 3000);
    }),
  ]).finally(() => clearTimeout(timer));
  const address = pin(records.map((r) => r.address));
  return new Promise<string>((resolve, reject) => {
    const request = get(
      url,
      {
        agent: false,
        family: 4,
        lookup: (_host, _options, done) => done(null, address, 4),
        signal: signal
          ? AbortSignal.any([signal, AbortSignal.timeout(6000)])
          : AbortSignal.timeout(6000),
        headers: {
          "user-agent": "Lunaby/0.1 (authorized accessibility review)",
          accept: "text/html",
          "accept-encoding": "identity",
        },
      },
      (response) => {
        const fail = () => {
          response.destroy();
          reject(Error("Unsupported page"));
        };
        response.on("error", reject);
        if (
          response.statusCode !== 200 ||
          !/^text\/html(?:;|$)/i.test(response.headers["content-type"] ?? "") ||
          !["identity", undefined].includes(response.headers["content-encoding"])
        )
          return fail();
        const chunks: Buffer[] = [];
        let bytes = 0;
        response.on("data", (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > 384 * 1024) return fail();
          chunks.push(chunk);
        });
        response.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      },
    );
    request.on("error", reject);
  });
}
