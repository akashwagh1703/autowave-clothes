import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const path = (value) => fileURLToPath(new URL(value, import.meta.url))

// portal-ui is the design kit shared by the admin and vendor portals. It has no
// packages of its own, so its imports are resolved from this portal.
const shared = ['react', 'react-dom', 'react-router-dom', 'axios', 'lucide-react', '@mui/material', '@emotion/react', '@emotion/styled']

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@ui': path('../portal-ui') }, dedupe: shared },
  server: { port: 5173, strictPort: true, fs: { allow: [path('.'), path('../portal-ui')] } },
})
