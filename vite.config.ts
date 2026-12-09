import { setDefaultResultOrder } from 'node:dns'
import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig } from 'vite'

// Keep the localhost origin for the backend cookies and prefer its IPv4
// loopback address on systems where the IPv6 listener is unreachable.
setDefaultResultOrder('ipv4first')

// https://vite.dev/config/
export default defineConfig({
  // Serves the dev server over https so its origin (https://localhost:5173)
  // shares a scheme with the backend (https://localhost:44318) — browsers'
  // "schemeful same-site" rule otherwise treats http/https as cross-site
  // even on the same host, which breaks SameSite cookies like the
  // captcha session cookie. The generated cert is self-signed and cached
  // per-project; the browser will ask you to trust/proceed past it once.
  plugins: [react(), basicSsl()],
})
