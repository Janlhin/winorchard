# Windows release

The release workflow builds the NSIS installer and signed updater assets and uploads them to a draft release.
Keep the Tauri signing private key in the repository secret TAURI_SIGNING_PRIVATE_KEY and its password in
TAURI_SIGNING_PRIVATE_KEY_PASSWORD. Set the matching public key text as the repository variable
TAURI_SIGNING_PUBLIC_KEY. Use the same key for later releases so existing installations can verify them.

Keep the version in package.json, package-lock.json, src-tauri/Cargo.toml, Cargo.lock, and
src-tauri/tauri.conf.json in sync. Push a matching version tag after CI passes. Review the draft installer,
signature, and latest.json before publishing. Smoke-test updating from a prior signed release on a clean Windows VM.

Development builds leave the updater disabled. A signed release can check and download an update in Settings;
the title-bar restart button appears once the download succeeds. Tauri launches the Windows installer on restart.
