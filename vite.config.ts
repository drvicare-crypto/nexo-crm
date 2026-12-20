import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Rutas relativas: la app funciona igual en localhost y publicada en
  // GitHub Pages (que la sirve bajo /nexo-crm/, no en la raíz del dominio).
  base: './',
})
