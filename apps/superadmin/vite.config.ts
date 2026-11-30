import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

const apiProxy = {
  target: 'http://localhost:8000',
  changeOrigin: true,
  bypass: (req: any) => {
    // Kalau browser meminta dokumen HTML (navigasi SPA / refresh rute), jangan diproxy ke API!
    if (req.headers?.accept?.includes('text/html')) {
      return '/index.html'
    }
  },
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('recharts') || id.includes('d3-')) {
              return 'vendor-charts'
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons'
            }
            if (
              id.includes('react') ||
              id.includes('react-dom') ||
              id.includes('react-router') ||
              id.includes('@tanstack')
            ) {
              return 'vendor-core'
            }
            if (id.includes('@radix-ui')) {
              return 'vendor-ui'
            }
            return 'vendor-libs'
          }
        },
      },
    },
  },
  server: {
    port: 5173,
    // Gagal cepat kalau port dipakai (jangan geser diam-diam: HMR + API_BASE
    // mengasumsikan port ini).
    strictPort: true,
    proxy: {
      '/auth': apiProxy,
      '/companyprofile': apiProxy,
      '/users': apiProxy,
      '/roles': apiProxy,
      '/modules': apiProxy,
      '/superadmin': apiProxy,
      '/ppdb': apiProxy,
      '/notifications': apiProxy,
      '/whatsapp': apiProxy,
      '/settings': apiProxy,
    },
  },
  preview: {
    // WAJIB: `preview.proxy` default-nya mewarisi `server.proxy`. Tanpa override
    // ini, `vite preview` (dipakai di container frontend) ikut mem-proxy path
    // SPA seperti `/whatsapp`, `/users`, `/roles` ke `http://localhost:8000`
    // yang tidak ada di dalam container -> respons 502 Bad Gateway setiap kali
    // halaman tersebut dibuka langsung / di-refresh. API di produksi memang
    // dipanggil cross-origin lewat VITE_API_URL, jadi preview tidak perlu proxy.
    proxy: {},
  },
})
