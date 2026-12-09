import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// host: true để mở bản demo trên điện thoại cùng mạng LAN khi presale.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: true },
});
