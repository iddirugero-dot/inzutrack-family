# InzuTrack — Family Rental Transformation Tracker

An installable **Progressive Web App (PWA)** and financial/construction tracker built for **4 siblings** transforming a family home into rental units with a shared **50,000,000 RWF** pool (12,500,000 RWF equal split by default, customizable).

Runs **100% free 24/7** on **GitHub Pages + Supabase** (and also includes a local Node.js + SQLite mode for offline/local runs).

## Key Features
- **Per-Sibling PIN Login (30-Day Session)**: Each sibling signs in with their own profile & private PIN (`1111`, `2222`, `3333`, `4444` starter PINs — change immediately in **Reports & Settings**).
- **Installable on iPhone & Android**: Full PWA support (`manifest.webmanifest`, service worker, `apple-touch-icon`, mobile bottom navigation bar, and built-in **Install on Phone** walkthrough).
- **Sibling Contributions & Share Tracking**: Log MoMo, Airtel Money, Bank Transfer, or Cash deposits with receipt photos/PDFs and `Pending` → `Verified` confirmation.
- **Construction Expenses & Purchases**: Log materials, fundi labor, equipment, permits, and transport (`quantity × unit_price`), phase, rental unit, and supplier receipts. Includes **Out-of-Pocket** expenses that automatically credit the paying sibling's share.
- **Build Plan & Milestones**: 8 construction phases with budget vs. actual spend, over-budget alerts, and interactive sibling-assigned task checklists.
- **Rental Units & ROI**: Track unit completion progress, expected monthly rent, gross annual yield, estimated payback period, and each sibling's projected monthly rental share.
- **Reports & Backups**: Print/Save-as-PDF Family Financial Statement, CSV exports, and full JSON backup/restore.

---

## Free 24/7 Deployment: GitHub Pages + Supabase ($0/month)

### 1. Create Your Supabase Database (2 minutes)
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**, paste the entire contents of `supabase/schema.sql`, and click **Run**.
   - This creates all tables, enables Row Level Security, installs the `inzutrack_*` RPC functions, seeds the 50M RWF starter template, and creates the `receipts` storage bucket.
3. Go to **Project Settings → API** and copy:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **anon / public key** (`VITE_SUPABASE_ANON_KEY`)

### 2. Push to GitHub & Enable GitHub Pages (2 minutes)
1. Create a new repository on GitHub under your account (e.g. `inzutrack-family`).
2. Push this folder to `main`:
   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/inzutrack-family.git
   git push -u origin main
   ```
3. In your GitHub repo, go to **Settings → Secrets and variables → Actions → New repository secret** and add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Go to **Settings → Pages → Source** and select **GitHub Actions**.
5. Run the **Deploy InzuTrack to GitHub Pages** workflow (or push a commit). Your live URL (`https://YOUR_USERNAME.github.io/inzutrack-family/`) will be ready in ~30 seconds!

---

## How Siblings Install on Their Phones
- **iPhone / iPad (Safari):**
  1. Open the link in **Safari** (if opened from WhatsApp, tap the Safari compass icon first).
  2. Tap the **Share** button (`↑` in a square) at the bottom.
  3. Tap **Add to Home Screen** → **Add**.
- **Android (Chrome):**
  1. Open the link in Chrome and tap **Install InzuTrack** (or **⋮ Menu → Install app / Add to Home screen**).

---

## Running Locally (SQLite Mode)
Requires **Node.js 22+** (uses built-in `node:sqlite`).

```bash
npm install
npm run build
npm start
```
Open `http://localhost:3001` (or run `npm run dev` for hot-reload development on `http://localhost:5173`).
