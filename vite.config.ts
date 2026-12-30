import { existsSync, readFileSync } from 'node:fs'
import { setDefaultResultOrder } from 'node:dns'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig, loadEnv } from 'vite'

// Keep the localhost origin for the backend cookies and prefer its IPv4
// loopback address on systems where the IPv6 listener is unreachable.
setDefaultResultOrder('ipv4first')

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Serves the dev server over https so its origin (https://localhost:5173)
  // shares a scheme with the backend (https://localhost:44318) — browsers'
  // "schemeful same-site" rule otherwise treats http/https as cross-site
  // even on the same host, which breaks SameSite cookies like the
  // captcha session cookie.
  //
  // With DEV_SSL_PFX (+ DEV_SSL_PFX_PASSWORD) in .env the server uses that
  // certificate — the ASP.NET Core dev certificate, already trusted by the
  // machine (`dotnet dev-certs https --trust`), so the browser shows no
  // certificate warning. Without it the generated self-signed certificate
  // is used and the browser asks you to trust/proceed past it once.
  const env = loadEnv(mode, process.cwd(), '')
  const pfx = env.DEV_SSL_PFX
  const trustedCertificate = pfx && existsSync(pfx)
    ? { pfx: readFileSync(pfx), passphrase: env.DEV_SSL_PFX_PASSWORD }
    : null

  return {
    plugins: trustedCertificate ? [react()] : [react(), basicSsl()],
    server: {
      ...(trustedCertificate && { https: trustedCertificate }),
      // The page follows every change of the code by itself. Without this
      // option the watcher ignores a change that comes less than 50 ms after
      // the previous change of the same file, and the server then goes on
      // with the old code until it is started again.
      watch: { awaitWriteFinish: { stabilityThreshold: 60, pollInterval: 20 } },
    },
  }
})
