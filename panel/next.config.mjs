/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // la librería de Firestore no se empaqueta: al empaquetarla se rompen sus tipos internos (errores toProto3JSON)
  serverExternalPackages: ["@google-cloud/firestore", "nodemailer"],
};
export default nextConfig;
