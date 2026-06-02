English | [繁體中文](README.zh-TW.md)
<div align="center">
	<img src="./src/routes/favicon.ico" width="128" height="128" alt="Peergrine Logo">
	<h1>Peergrine</h1>
	<p><strong>Instant, secure, and ephemeral communication between any two devices</strong></p>
</div>

---

## Overview

Peergrine is a modern P2P instant messaging and file transfer application built with a focus on absolute privacy and simplicity. It eliminates the friction of traditional messaging by removing the need for accounts, contacts, or long-term data retention.

## Core Philosophy

### Disposable and Anonymous
Your identity should not be a burden. In Peergrine, secure communication is as simple as opening a web page.

*   **Instant Identity**: Every visit generates a brand-new, unique identity. No registration or login required.
*   **Zero-Friction Connection**: Connect instantly via QR codes or pairing codes. No personal information exchange needed.
*   **Isolated Storage**: Each session is logically separated. Once the browser tab is closed, the session and its data become unreachable.
*   **Absolute Privacy**: True end-to-end encryption (AES-GCM) ensures only participants can access the content.

---

## Key Features

### Seamless Interaction
*   **Instant Setup**: Open and start; zero configuration or onboarding.
*   **Cross-Device Pairing**: Connect via simple alphanumeric codes or camera scanning.

### Secure Communication
*   **End-to-End Encryption**: Military-grade encryption for every message and file.
*   **P2P File Transfers**: Send files directly between devices with full progress tracking.

### Digital Minimalism
*   **No Trace**: No logs, no metadata retention, and no footprints left on the server.
*   **Ephemeral Design**: Built for interactions that exist only as long as you need them.

---

## Technical Architecture

### Technology Stack
*   **Frontend**: React 19, TanStack Start (Router), Tailwind CSS
*   **Real-time**: PeerJS (WebRTC), Nitro (Signaling Server)
*   **Infrastructure**: Redis (Signaling relay and session management)
*   **Development**: Bun, Biome, TypeScript

---

### Installation
Ensure you have **Bun** installed, then run:
```bash
bun install
```

### Local Development
Start the development environment:
```bash
bun dev
```
The application will be available at `http://localhost:3000`.
