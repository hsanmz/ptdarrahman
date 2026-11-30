import { defineConfig } from 'vite'
import path from 'path'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const apiProxy = {
  target: 'http://localhost:8000',
  changeOrigin: true,
  bypass: (req: any) => {
    if (req.headers?.accept?.includes('text/html')) {
      return '/index.html'
    }
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('jspdf') || id.includes('html2canvas')) {
              return 'vendor-pdf'
            }
            if (id.includes('recharts') || id.includes('d3-')) {
              return 'vendor-charts'
            }
            if (id.includes('gsap') || id.includes('lenis')) {
              return 'vendor-animation'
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
    port: 5174,
    // Gagal cepat kalau port dipakai (jangan geser diam-diam: HMR + API_BASE
    // mengasumsikan port ini).
    strictPort: true,
    proxy: {
      '/auth': apiProxy,
      '/ppdb': apiProxy,
      '/payment': apiProxy,
      '/cbt': apiProxy,
      '/selection': apiProxy,
      '/companyprofile': apiProxy,
      '/notifications': apiProxy,
      '/users': apiProxy,
      '/roles': apiProxy,
      '/settings': apiProxy,
      '/uploads': apiProxy,
    },
  },
  preview: {
    proxy: {},
  },
})
