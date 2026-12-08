// Compiled entry point for hosts that start the app with require()
// (e.g. Hostinger's lsnode/Passenger runner). IMPORTANT: no top-level await —
// require() cannot load ESM graphs that use it.
process.env.NODE_ENV = process.env.NODE_ENV || 'production';
// dist-server/app.js is produced by the build (bundled server.ts); it does not
// exist at typecheck time, hence the suppression.
// @ts-expect-error - resolved at build/runtime, not at typecheck time
import('./app.js').catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
