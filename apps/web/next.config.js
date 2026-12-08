/** Keep concurrent development and verification servers from sharing build artifacts. */
module.exports = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  turbopack: {
    rules: { '*.css': { loaders: ['@tailwindcss/turbopack'] } },
  },
};
