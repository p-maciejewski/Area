import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import tailwindcss from "@tailwindcss/vite";

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    // Remove this `apply` property to enable devtools for build as well
    apply: 'serve',
  },
  server: {
    port: 4000,        // dev server port (npm run dev)
    strictPort: true,  // fail instead of silently picking another port
  },
  preview: {
    port: 4000,        // port for npm run preview (serves the built app)
  },
  plugins: [react(), tailwindcss()],
})
