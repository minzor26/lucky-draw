-- ============================================================================
-- RS MOBILE SEONI - CLOUDFLARE D1 DATABASE SCHEMA
-- Table: leads
-- Stores every spin participant, their mobile number, ticket, and won prize.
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
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Index for fast lookup by mobile number (checks for duplicate spins)
CREATE INDEX IF NOT EXISTS idx_leads_mobile ON leads(mobile);

-- Index for searching by ticket ID
CREATE INDEX IF NOT EXISTS idx_leads_ticket ON leads(ticket_id);
