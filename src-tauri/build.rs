//! Runs before the app compiles: Tauri embeds the icon and version details in the .exe here.
fn main() {
    // Cargo does not notice a new icon by itself and would keep embedding the old one.
    println!("cargo:rerun-if-changed=icons");
    tauri_build::build()
}
