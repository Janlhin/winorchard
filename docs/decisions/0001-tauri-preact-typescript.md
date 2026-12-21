# 0001: Tauri 2 with Preact, TypeScript and Tailwind

**Decided:** 2026-12-21.

WinOrchard is a Tauri 2 app: a Rust process does the system work and a web view shows the window. The window is
Preact with TypeScript, styled with Tailwind, built by Vite. TanStack Query holds the data the window shows, and
tauri-specta generates TypeScript types for every Rust command.

**Why:** one stack shared with the maintainer's other apps, so tools, habits and code carry over; Rust for the parts
that run installers and handle elevation; a web UI that is quick to change. Types generated from Rust keep the two
halves from drifting apart.

**Given up:** a first prototype was written in WinUI 3 (C#), which gets Windows 11's look (Mica, native controls) for
free. Here that look is rebuilt with CSS tokens and may never match it exactly. Libraries from the usual stack that
WinOrchard doesn't need yet (a database, an embedded web server, sync) are left out until a feature needs them.
