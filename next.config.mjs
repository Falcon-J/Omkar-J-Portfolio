/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig = {
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  // The pages from the previous design. The home page replaced them, so old links land on the matching section.
  async redirects() {
    const to = { about: "learn", skills: "projects", projects: "projects", experience: "work", contact: "contact" };
    return [
      ...Object.entries(to).map(([page, section]) => ({ source: `/${page}`, destination: `/#${section}`, permanent: false })),
      ...["/blog", "/blog/meet-your-digital-pet-born-with-rl"].map((source) => ({ source, destination: "https://medium.com/@omkarjawalikar04/meet-your-digital-pet-born-with-rl-d4bb419ee4ef", permanent: false })), // the one article the old blog listed
    ];
  },
  async rewrites() {
    return { beforeFiles: [{ source: "/", destination: "/stella/index.html" }, { source: "/me", destination: "/me/index.html" }, { source: "/system", destination: "/system/index.html" }, { source: "/analytics", destination: "/system/index.html" }, { source: "/system-design", destination: "/system-design/index.html" }] };
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/me/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/me", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default nextConfig;
