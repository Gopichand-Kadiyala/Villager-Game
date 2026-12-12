# Ripple Factor — Villager Game

A 2D social-deduction puzzle game built with **Phaser 3**, **Vite**, **Node.js + Express**, and **MongoDB** (with automatic local JSON fallback).

## Team Setup

1. Install frontend dependencies:
   ```bash
   npm install
   ```
2. Install backend dependencies:
   ```bash
   npm run install:server
   ```
3. Start the backend API server (optional MongoDB URI in `server/.env`, otherwise uses local JSON fallback):
   ```bash
   npm run server
   ```
4. Start the game frontend in a second terminal:
   ```bash
   npm run start
   ```
5. Run unit & trait checks:
   ```bash
   node --test testvillagers.js
   node testtraits.js
   ```

## Figma Assets
Keep design sources under `Figma-Design/` and export approved sprites/backgrounds into `public/assets/`.
