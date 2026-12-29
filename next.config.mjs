/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  distDir: process.env.NEXT_DIST || ".next", // lets two test copies run from one folder
  serverExternalPackages: ["mammoth", "word-extractor", "unpdf"],
  // A candidate who edits their own link into a staff screen lands back on their own page.
  async redirects() {
    return [{ source: "/s/:code(T[A-Z2-7]{20})/:page(employer|review|centre|present)", destination: "/me/:code", permanent: false }, { source: "/s/:code(T[A-Z2-7]{20})", destination: "/me/:code", permanent: false }];
  },
  // The portal and a candidate's own page must never load inside another site. The careers page is meant to.
  async headers() {
    return [
      ...["/app", "/talent", "/me/:code"].map((source) => ({ source, headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }, { key: "Referrer-Policy", value: "same-origin" }] })),
      { source: "/careers/:slug", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors *" }] },
    ];
  },
};
export default nextConfig;
