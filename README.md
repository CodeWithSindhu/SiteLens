# SiteLens 🔍

SiteLens is a production-grade Chrome Extension designed for web developers, UI/UX designers, and security researchers. It allows you to inspect, analyze, and reverse-engineer any website's technology stack, typography, color palettes, layout structures, and security headers in real-time.

---

## 🚀 Features

- **Tech Stack Detector**: Instant detection of CMS, frameworks, libraries, analytics, and hosting providers (powered by a local rule detection engine).
- **Live CSS Inspector**: Point-and-click tool to analyze any page element's computed typography, size, spacing, colors, and margins.
- **Design Tokens Exporter**: Extract CSS variables and custom properties, and download them as a Tailwind CSS configuration.
- **SEO & Metadata Auditor**: Detailed breakdown of document structure (H1-H6 tags), OpenGraph cards, Twitter cards, and image assets.
- **Security Checkup**: Real-time audit of HTTPS status, SSL handshake parameters, and active HTTP security headers (like CSP, HSTS, and X-Frame-Options).
- **Responsive Panels**: Modern, glassmorphic dark-mode dashboard available as a side panel or popup.

---

## 🛠️ Tech Stack

- **Core Framework**: [React 18](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/)
- **Build Tooling**: [Vite](https://vitejs.dev/)
- **Styles & Layout**: [Tailwind CSS](https://tailwindcss.com/)
- **Icons**: [Lucide React](https://lucide.dev/)
- **Extension Spec**: Chrome Extension Manifest V3

---

## 📦 Setup & Installation

### Prerequisites

Make sure you have [Node.js](https://nodejs.org/) (v18+ recommended) installed.

### 1. Clone the Repository
```bash
git clone https://github.com/CodeWithSindhu/sitelens.git
cd sitelens
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Build the Extension
To compile the TypeScript source files and pack the assets for Chrome:
```bash
npm run build
```
This will compile the extension and generate a production-ready bundle in the `dist/` directory.

### 4. Load into Google Chrome
1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** (toggle in the top-right corner).
3. Click on **Load unpacked** (top-left button).
4. Select the `dist/` folder inside your project directory.

---

## 👨‍💻 Development Scripts

- **`npm run dev`**: Runs Vite build in watch mode (`vite build --watch`) for real-time rebuilds during extension development.
- **`npm run build`**: Runs TypeScript validation (`tsc`) and compiles all bundles (popup, sidepanel, background worker, and content/injected scripts) into the `dist/` output.
- **`npm run lint`**: Inspects files using ESLint rules.

---

## 📄 License

This project is private and proprietary. All rights reserved.
