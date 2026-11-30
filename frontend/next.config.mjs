import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // This folder is the app root (there is another lockfile one level up)
  turbopack: { root: fileURLToPath(new URL('.', import.meta.url)) },
  // Open the dev server from other devices on the same network (http://<this PC's IP>:10300).
  // Development only; private-network addresses (each * is one part of the IP).
  allowedDevOrigins: ['172.24.16.1', '192.168.*.*', '10.*.*.*', '172.*.*.*'],
  reactStrictMode: true,
  // Hide the Next.js "N" badge shown in the corner during `next dev`
  devIndicators: false,
  output: 'export',        // emit a static ./out folder (like Vite's dist) for Netlify drag-and-drop
  images: { unoptimized: true },
  // Type errors fail the build. Check locally with: npx tsc --noEmit
  typescript: { ignoreBuildErrors: false },
};
export default nextConfig;
