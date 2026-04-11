const { resolve } = require('node:path');
const { defineConfig } = require('vite');

module.exports = defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        homepage: resolve(__dirname, 'homepage.html'),
        signup: resolve(__dirname, 'signup.html'),
        about: resolve(__dirname, 'AboutUs.html'),
        contact: resolve(__dirname, 'ContactUs.html'),
        boysPg: resolve(__dirname, 'BoysPG.html'),
        girlsPg: resolve(__dirname, 'GirlsPG.html'),
        ownerDashboard: resolve(__dirname, 'owner-dashboard.html'),
        studentDashboard: resolve(__dirname, 'student-dashboard.html')
      }
    }
  }
});
