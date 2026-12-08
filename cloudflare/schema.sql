-- ============================================================================
-- RS MOBILE SEONI - CLOUDFLARE D1 DATABASE SCHEMA
-- Table 1: leads - Stores every spin participant, bill no, mobile, and prize.
-- Table 2: special_winner - Stores admin-configured iPhone 16 Pro winner.
-- ============================================================================

CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    mobile TEXT NOT NULL,
    bill_no TEXT DEFAULT '',
    ticket_id TEXT NOT NULL,
    prize_won TEXT NOT NULL,
    prize_tier TEXT DEFAULT 'reward',
    claim_code TEXT NOT NULL,
    ip_address TEXT,
    is_special_winner INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS special_winner (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mobile TEXT NOT NULL,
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

-- Index for fast lookup by mobile number (checks for duplicate spins)
CREATE INDEX IF NOT EXISTS idx_leads_mobile ON leads(mobile);

-- Index for searching by ticket ID
CREATE INDEX IF NOT EXISTS idx_leads_ticket ON leads(ticket_id);

-- Index for fast active special winner check
CREATE INDEX IF NOT EXISTS idx_special_winner_active ON special_winner(is_active, mobile);
