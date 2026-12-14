import pkg from '../../package.json'

/**
 * The app version, read from `package.json` at build time.
 *
 * Keep `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`
 * in sync; this module is the single place the UI/CLI read it from.
 */
export const APP_VERSION: string = pkg.version
