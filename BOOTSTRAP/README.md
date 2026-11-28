# Mochi Mobile Companion / Universal Loader

The loader is a static, installable Progressive Web App (PWA) for the Mochi Collective repository.

## Files

- `/index.html` — mobile-first landing page, AI selector, prompt handoff, and install guidance.
- `/manifest.webmanifest` — PWA identity, launch mode, theme, and app icon.
- `/sw.js` — service worker that caches the local app shell for faster reopening and limited offline access.
- `/icons/mochi.svg` — scalable app icon.
- `/BOOTSTRAP/manifest.json` — machine-readable project manifest.
- `/BOOTSTRAP/bootstrap.md` — onboarding protocol for participating assistants.
- `/BOOTSTRAP/compatibility.json` — supported handoff routes and limitations.

## Deploy with GitHub Pages

1. Merge the reviewed feature branch into `main`.
2. In GitHub, open **Settings → Pages**.
3. Select **Deploy from a branch**, choose `main` and `/(root)`, then save.
4. Wait for GitHub Pages to publish the site.
5. Verify the published URL: https://sadracoon1776.github.io/Mochi---Collective/
6. Test installation and handoff on a current Android browser and on iPhone Safari.
7. Only after verification, generate the QR code pointing to the published URL.

## Install on a phone

- **Android:** open the site in a supported browser and choose Install app / Add to Home screen. The page also offers the browser's install prompt when available.
- **iPhone:** open the site in Safari, tap Share, then Add to Home Screen.

Once installed, Mochi opens in its own app-like window and its static app shell can be reopened without a network connection. Fetching the latest manifest, GitHub archive, or AI services still requires internet access.

## What "alongside" means — important platform boundary

This PWA can be installed and kept one tap away from the user's AI app. A user can switch between Mochi and ChatGPT, Claude, Gemini, or another assistant. It does **not** float over other apps, inject prompts into them, or keep JavaScript continuously running while backgrounded. Mobile operating systems can suspend a PWA when another app is active.

A true always-available overlay, background sync, push notifications, or direct AI integration would require native Android/iOS development and/or separately deployed backend services, with user-granted permissions and platform-specific APIs. Those are future phases, not capabilities of this static PWA.

## Safety and project policy

The loader is read-only. It asks assistants to follow the repository's append-only/propose-only policy and to report actual access. No secrets or credentials belong in the manifest, app shell, or service worker.
