-- ============================================================================
-- RS MOBILE SEONI - CLOUDFLARE D1 DATABASE SCHEMA
-- Table 1: leads             - Stores every spin participant, bill no, mobile, and prize.
-- Table 2: special_winner    - Stores admin-configured assigned winner history.
-- Table 3: products          - Stores product inventory, images, quantities, & assigned mobiles.
-- Table 4: used_bill_numbers - Enforces atomic Bill Number uniqueness across spins.
-- Table 5: app_settings      - Tracks safe one-time seed/migration flags.
-- ============================================================================

CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    mobile TEXT NOT NULL,
    bill_no TEXT DEFAULT '',
    bill_no_normalized TEXT DEFAULT '',
    ticket_id TEXT NOT NULL,
    product_id INTEGER DEFAULT NULL,
    product_key TEXT DEFAULT '',
    prize_won TEXT NOT NULL,
    prize_tier TEXT DEFAULT 'reward',
    claim_code TEXT NOT NULL,
    assigned_bill_no TEXT DEFAULT '',
    assigned_mobile TEXT DEFAULT '',
    winner_status TEXT DEFAULT 'Won',
    ip_address TEXT,
    is_special_winner INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS special_winner (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mobile TEXT NOT NULL DEFAULT '',
    bill_no TEXT DEFAULT '',
    bill_no_normalized TEXT DEFAULT '',
    prize_id TEXT NOT NULL DEFAULT 'grand_prize',
    prize_name TEXT NOT NULL DEFAULT 'iPhone 16 Pro',
    status TEXT NOT NULL DEFAULT 'Pending',
    configured_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    won_at DATETIME,
    winner_name TEXT DEFAULT '',
    ticket_id TEXT DEFAULT '',
    claim_code TEXT DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_key TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    short_name TEXT NOT NULL,
    category TEXT DEFAULT 'Daily Reward',
    tier TEXT DEFAULT 'reward',
    badge TEXT DEFAULT 'Assured Gift',
    value_text TEXT DEFAULT '',
    description TEXT DEFAULT '',
    image_url TEXT DEFAULT '',
    accent_color TEXT DEFAULT '',
    glow_color TEXT DEFAULT '',
    icon TEXT DEFAULT 'gift',
    weight INTEGER NOT NULL DEFAULT 10,
    quantity INTEGER NOT NULL DEFAULT 10,
    assigned_bill_no TEXT DEFAULT '',
    assigned_bill_no_normalized TEXT DEFAULT '',
    assigned_mobile TEXT DEFAULT '',
    is_enabled INTEGER NOT NULL DEFAULT 1,
    is_frontend_wheel INTEGER NOT NULL DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS used_bill_numbers (
    bill_no_normalized TEXT PRIMARY KEY,
    bill_no TEXT NOT NULL,
    lead_id INTEGER DEFAULT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_settings (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL
);

-- Non-unique index on mobile (allows same mobile to spin with different Bill Numbers)
CREATE INDEX IF NOT EXISTS idx_leads_mobile ON leads(mobile);

-- Fast lookup by Bill Number
CREATE INDEX IF NOT EXISTS idx_leads_bill_norm ON leads(bill_no_normalized);

-- Database-level uniqueness for non-empty normalized Bill Numbers
CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_bill_no_unique
    ON leads(bill_no_normalized)
    WHERE bill_no_normalized IS NOT NULL AND bill_no_normalized != '';

-- Index for searching by ticket ID
CREATE INDEX IF NOT EXISTS idx_leads_ticket ON leads(ticket_id);

-- Index for fast active special winner check
CREATE INDEX IF NOT EXISTS idx_special_winner_active ON special_winner(is_active, mobile);
CREATE INDEX IF NOT EXISTS idx_special_winner_bill_active ON special_winner(is_active, bill_no_normalized);

-- Index for product lookups by assigned bill no / mobile and stock
CREATE INDEX IF NOT EXISTS idx_products_assigned_bill ON products(assigned_bill_no_normalized, is_enabled, quantity);
CREATE INDEX IF NOT EXISTS idx_products_assigned_mobile ON products(assigned_mobile, is_enabled, quantity);
