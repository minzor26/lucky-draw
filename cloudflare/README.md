# Cloudflare D1 + Worker Setup Guide for RS Mobile Seoni

Follow these 4 simple steps to connect your Lucky Draw website to Cloudflare D1:

---

### Step 1: Create a D1 Database in Cloudflare
1. Log in to your [Cloudflare Dashboard](https://dash.cloudflare.com/).
2. In the left sidebar, click **Storage & Databases** → **D1 SQL Database**.
3. Click **Create Database** → Name it: `rs_mobile_draw`.
4. Click **Create**.
5. Click on the newly created `rs_mobile_draw` database → Go to the **Console** tab.
6. Paste the contents of `schema.sql` and click **Execute**:
   ```sql
   CREATE TABLE IF NOT EXISTS leads (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       full_name TEXT NOT NULL,
       mobile TEXT NOT NULL,
       ticket_id TEXT NOT NULL,
       prize_won TEXT NOT NULL,
       prize_tier TEXT DEFAULT 'reward',
       claim_code TEXT NOT NULL,
       ip_address TEXT,
       created_at DATETIME DEFAULT CURRENT_TIMESTAMP
   );
   ```

---

### Step 2: Create the Cloudflare Worker API
1. In the left sidebar of Cloudflare, click **Compute (Workers)** → **Workers & Pages**.
2. Click **Create application** → **Create Worker**.
3. Name it: `rs-mobile-leads`.
4. Click **Deploy**.
5. Click **Edit code**.
6. Replace all the default code with the contents of `cloudflare/worker.js`.
7. Click **Deploy**.

---

### Step 3: Bind the D1 Database to the Worker
1. In your Worker's page (`rs-mobile-leads`), click on the **Settings** tab.
2. Under **Bindings**, click **Add** → select **D1 database binding**.
3. Set **Variable name** to: `DB` *(Must be uppercase `DB`)*.
4. Set **D1 database** to: `rs_mobile_draw`.
5. Click **Deploy / Save**.

---

### Step 4: Connect with your Website & Admin Panel
1. Copy your Worker URL (e.g. `https://rs-mobile-leads.yourname.workers.dev`).
2. Open your Admin Panel at `https://your-domain.vercel.app/admin`.
3. Click **⚙️ API Settings** in the top bar.
4. Paste your Worker URL and click **Save & Connect**.
5. Done! Now every spin on the wheel will be instantly saved into Cloudflare D1, and all leads will appear live in the Admin Panel!
