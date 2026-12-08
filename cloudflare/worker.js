/**
 * RS MOBILE SEONI - CLOUDFLARE WORKER FOR D1 DATABASE & STATIC ASSETS
 * Handles backend-authoritative prize selection, admin special-winner control,
 * lead recording, and static site serving.
 */

let schemaChecked = false;

const GRAND_PRIZE = {
    id: 'grand_prize',
    name: 'Grand Prize: iPhone 16 Pro Max',
    tier: 'grand'
};

// Only these prizes are eligible for random spinning; iPhone 16 Pro is strictly admin-controlled
const NON_GRAND_PRIZES = [
    { id: 'anc_headphones', name: 'Wireless ANC Studio Headphones', tier: 'premium', weight: 8 },
    { id: 'smart_watch', name: 'AMOLED Smart Fitness Watch', tier: 'special', weight: 12 },
    { id: 'bt_speaker', name: 'Portable Bluetooth Party Speaker', tier: 'special', weight: 15 },
    { id: 'power_bank', name: '20,000mAh Fast Power Bank', tier: 'reward', weight: 18 },
    { id: 'earphones', name: 'High-Bass Stereo Earphones', tier: 'reward', weight: 22 },
    { id: 'phone_cover', name: 'Premium Designer Phone Cover', tier: 'reward', weight: 24 },
    { id: 'fast_cable', name: '65W Fast Charging Braided Cable', tier: 'reward', weight: 26 }
];

const ALL_PRIZES = [GRAND_PRIZE, ...NON_GRAND_PRIZES];

function normalizeMobile(raw) {
    let digits = String(raw || '').replace(/[^0-9]/g, '');
    if (digits.length === 12 && digits.startsWith('91')) {
        digits = digits.slice(2);
    } else if (digits.length === 11 && digits.startsWith('0')) {
        digits = digits.slice(1);
    } else if (digits.length > 10) {
        digits = digits.slice(-10);
    }
    return digits;
}

function pickWeightedNonGrandPrize() {
    const totalWeight = NON_GRAND_PRIZES.reduce((sum, p) => sum + p.weight, 0);
    let r = Math.random() * totalWeight;
    for (const prize of NON_GRAND_PRIZES) {
        if (r < prize.weight) return prize;
        r -= prize.weight;
    }
    return NON_GRAND_PRIZES[0];
}

function generateClaimCode(tier) {
    const num = Math.floor(1000 + Math.random() * 9000);
    return `WIN-${num}-${String(tier || 'SEONI').toUpperCase()}`;
}

function isAuthorizedAdmin(request, env) {
    const expectedKey = String(env.ADMIN_PASSCODE || 'rsmobile@2026').trim();
    const providedKey = String(request.headers.get('X-Admin-Key') || '').trim();
    return Boolean(providedKey && providedKey === expectedKey);
}

async function ensureLeadsSchema(db) {
    if (schemaChecked) return;
    try {
        const cols = await db.prepare('PRAGMA table_info(leads)').all();
        const colNames = (cols.results || []).map(c => c.name);
        if (!colNames.includes('bill_no')) {
            await db.prepare("ALTER TABLE leads ADD COLUMN bill_no TEXT DEFAULT ''").run();
        }
        if (!colNames.includes('is_special_winner')) {
            await db.prepare('ALTER TABLE leads ADD COLUMN is_special_winner INTEGER DEFAULT 0').run();
        }

        await db.prepare(`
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
            )
        `).run();

        await db.prepare('CREATE INDEX IF NOT EXISTS idx_special_winner_active ON special_winner(is_active, mobile)').run();
        schemaChecked = true;
    } catch (e) {
        console.warn('Schema check notice:', e);
    }
}

export default {
    async fetch(request, env, ctx) {
        const corsHeaders = {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Key',
            'Access-Control-Max-Age': '86400'
        };

        if (request.method === 'OPTIONS') {
            return new Response(null, { headers: corsHeaders });
        }

        const url = new URL(request.url);
        const path = url.pathname;

        try {
            const jsonResponse = (data, status = 200) => {
                return new Response(JSON.stringify(data), {
                    status,
                    headers: {
                        'Content-Type': 'application/json',
                        ...corsHeaders
                    }
                });
            };

            // Health Check endpoint
            if (path === '/api/health' || (path === '/' && !env.ASSETS)) {
                return jsonResponse({
                    status: 'online',
                    service: 'RS Mobile Seoni Cloudflare D1 API',
                    hasDatabase: !!env.DB,
                    time: new Date().toISOString()
                });
            }

            // Serve static website & admin assets for non-API routes when ASSETS binding is present
            if (!path.startsWith('/api/') && env.ASSETS) {
                return env.ASSETS.fetch(request);
            }

            // Ensure D1 Binding Exists for API routes
            if (!env.DB) {
                return jsonResponse({
                    success: false,
                    error: 'Cloudflare D1 database binding "DB" is not connected to this Worker.'
                }, 500);
            }

            await ensureLeadsSchema(env.DB);

            // ----------------------------------------------------------------
            // ADMIN AUTH VERIFICATION: POST /api/admin/auth
            // ----------------------------------------------------------------
            if (path === '/api/admin/auth' && request.method === 'POST') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Invalid admin passcode.' }, 401);
                }
                return jsonResponse({ success: true, authenticated: true });
            }

            // ----------------------------------------------------------------
            // ADMIN: GET /api/admin/special-winner
            // Returns active configured winner + full winner record history
            // ----------------------------------------------------------------
            if (path === '/api/admin/special-winner' && request.method === 'GET') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                const current = await env.DB.prepare(`
                    SELECT id, mobile, prize_id AS prizeId, prize_name AS prizeName, status,
                           configured_at AS configuredAt, won_at AS wonAt,
                           winner_name AS winnerName, ticket_id AS ticketId, claim_code AS claimCode
                    FROM special_winner
                    WHERE is_active = 1
                    ORDER BY id DESC
                    LIMIT 1
                `).first();

                const { results: records } = await env.DB.prepare(`
                    SELECT id, mobile, prize_id AS prizeId, prize_name AS prizeName, status,
                           configured_at AS configuredAt, won_at AS wonAt,
                           winner_name AS winnerName, ticket_id AS ticketId, claim_code AS claimCode,
                           is_active AS isActive
                    FROM special_winner
                    ORDER BY id DESC
                    LIMIT 50
                `).all();

                return jsonResponse({
                    success: true,
                    current: current || null,
                    records: records || []
                });
            }

            // ----------------------------------------------------------------
            // ADMIN: POST /api/admin/special-winner
            // Save or update the designated iPhone 16 Pro winner mobile number
            // ----------------------------------------------------------------
            if (path === '/api/admin/special-winner' && request.method === 'POST') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                const body = await request.json();
                const mobile = normalizeMobile(body.mobile);
                if (!mobile || mobile.length !== 10) {
                    return jsonResponse({
                        success: false,
                        error: 'Please enter a valid 10-digit mobile number (with or without +91).'
                    }, 400);
                }

                // Mark any previously active Pending record as Replaced, and archive active Won record
                await env.DB.prepare(`
                    UPDATE special_winner
                    SET is_active = 0,
                        status = CASE WHEN status = 'Pending' THEN 'Replaced' ELSE status END
                    WHERE is_active = 1
                `).run();

                const insertRes = await env.DB.prepare(`
                    INSERT INTO special_winner (mobile, prize_id, prize_name, status, configured_at, is_active)
                    VALUES (?, 'grand_prize', 'iPhone 16 Pro', 'Pending', datetime('now', '+5 hours', '+30 minutes'), 1)
                `).bind(mobile).run();

                return jsonResponse({
                    success: true,
                    id: insertRes.meta?.last_row_id,
                    mobile: mobile,
                    message: `iPhone 16 Pro winner set to ${mobile}.`
                });
            }

            // ----------------------------------------------------------------
            // ADMIN: DELETE /api/admin/special-winner
            // Remove / reset currently active special winner
            // ----------------------------------------------------------------
            if (path === '/api/admin/special-winner' && request.method === 'DELETE') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                await env.DB.prepare(`
                    UPDATE special_winner
                    SET is_active = 0,
                        status = CASE WHEN status = 'Pending' THEN 'Removed' ELSE status END
                    WHERE is_active = 1
                `).run();

                return jsonResponse({
                    success: true,
                    message: 'Special winner configuration removed.'
                });
            }

            // ----------------------------------------------------------------
            // ADMIN: GET /api/admin/leads
            // ----------------------------------------------------------------
            if (path === '/api/admin/leads' && request.method === 'GET') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                const { results } = await env.DB.prepare(`
                    SELECT 
                        id, 
                        full_name AS fullName, 
                        mobile, 
                        bill_no AS billNo,
                        ticket_id AS ticketId, 
                        prize_won AS prizeWon, 
                        prize_tier AS prizeTier, 
                        claim_code AS claimCode, 
                        is_special_winner AS isSpecialWinner,
                        created_at AS createdAt 
                    FROM leads 
                    ORDER BY id DESC 
                    LIMIT 1000
                `).all();

                return jsonResponse({
                    success: true,
                    count: results ? results.length : 0,
                    leads: results || []
                });
            }

            // ----------------------------------------------------------------
            // PUBLIC: POST /api/spin
            // Backend-authoritative prize allocation & lead saving
            // ----------------------------------------------------------------
            if (path === '/api/spin' && request.method === 'POST') {
                const body = await request.json();
                const fullName = String(body.fullName || '').trim();
                const mobile = normalizeMobile(body.mobile);
                const billNo = String(body.billNo || '').trim();
                const ticketId = String(body.ticketId || ('RSM-' + Math.floor(100000 + Math.random() * 900000))).trim();
                const clientIp = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '';

                if (!fullName || fullName.length < 2) {
                    return jsonResponse({ success: false, error: 'Valid full name is required.' }, 400);
                }
                if (!mobile || mobile.length !== 10) {
                    return jsonResponse({ success: false, error: 'Valid 10-digit mobile number is required.' }, 400);
                }

                // 1. Check if mobile has already spun
                const existing = await env.DB.prepare(
                    'SELECT id, ticket_id, prize_won, prize_tier, claim_code FROM leads WHERE mobile = ? LIMIT 1'
                ).bind(mobile).first();

                if (existing) {
                    const matchedPrize = ALL_PRIZES.find(p => p.name === existing.prize_won) || NON_GRAND_PRIZES[0];
                    return jsonResponse({
                        success: true,
                        alreadySpun: true,
                        leadId: existing.id,
                        ticketId: existing.ticket_id,
                        prizeId: matchedPrize.id,
                        prizeWon: existing.prize_won,
                        prizeTier: existing.prize_tier,
                        claimCode: existing.claim_code,
                        message: 'Participant already has a recorded spin.'
                    });
                }

                // 2. Check if this mobile is the active admin-configured special winner
                const activeSpecial = await env.DB.prepare(`
                    SELECT id, status
                    FROM special_winner
                    WHERE is_active = 1 AND mobile = ? AND status = 'Pending'
                    ORDER BY id DESC
                    LIMIT 1
                `).bind(mobile).first();

                let selectedPrize;
                let isSpecialWinner = 0;

                if (activeSpecial) {
                    selectedPrize = GRAND_PRIZE;
                    isSpecialWinner = 1;
                } else {
                    selectedPrize = pickWeightedNonGrandPrize();
                }

                const claimCode = generateClaimCode(selectedPrize.tier);

                // 3. Save lead in D1
                const insertLead = await env.DB.prepare(`
                    INSERT INTO leads (full_name, mobile, bill_no, ticket_id, prize_won, prize_tier, claim_code, ip_address, is_special_winner, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+5 hours', '+30 minutes'))
                `).bind(
                    fullName,
                    mobile,
                    billNo,
                    ticketId,
                    selectedPrize.name,
                    selectedPrize.tier,
                    claimCode,
                    clientIp,
                    isSpecialWinner
                ).run();

                // 4. If special winner, update winner record status & winning timestamp
                if (activeSpecial) {
                    await env.DB.prepare(`
                        UPDATE special_winner
                        SET status = 'Won',
                            won_at = datetime('now', '+5 hours', '+30 minutes'),
                            winner_name = ?,
                            ticket_id = ?,
                            claim_code = ?
                        WHERE id = ?
                    `).bind(fullName, ticketId, claimCode, activeSpecial.id).run();
                }

                return jsonResponse({
                    success: true,
                    alreadySpun: false,
                    leadId: insertLead.meta?.last_row_id,
                    ticketId: ticketId,
                    prizeId: selectedPrize.id,
                    prizeWon: selectedPrize.name,
                    prizeTier: selectedPrize.tier,
                    claimCode: claimCode
                }, 201);
            }

            // ----------------------------------------------------------------
            // PUBLIC: POST /api/lead - Tamper-proof fallback lead recorder
            // ----------------------------------------------------------------
            if (path === '/api/lead' && request.method === 'POST') {
                const body = await request.json();
                const fullName = String(body.fullName || '').trim();
                const mobile = normalizeMobile(body.mobile);
                const billNo = String(body.billNo || '').trim();
                const ticketId = String(body.ticketId || '').trim();
                let prizeWon = String(body.prizeWon || 'Assured Gift').trim();
                let prizeTier = String(body.prizeTier || 'reward').trim();
                let claimCode = String(body.claimCode || 'WIN-RSM-SEONI').trim();
                const clientIp = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '';

                if (!mobile || mobile.length !== 10) {
                    return jsonResponse({ success: false, error: 'Valid 10-digit mobile number is required.' }, 400);
                }

                const existing = await env.DB.prepare('SELECT id, prize_won, claim_code FROM leads WHERE mobile = ? LIMIT 1')
                    .bind(mobile)
                    .first();

                if (existing) {
                    return jsonResponse({
                        success: true,
                        alreadySpun: true,
                        leadId: existing.id,
                        prizeWon: existing.prize_won,
                        claimCode: existing.claim_code,
                        message: 'Participant already has a recorded spin.'
                    });
                }

                // Prevent anyone from spoofing iPhone 16 Pro via direct POST /api/lead
                const activeSpecial = await env.DB.prepare(`
                    SELECT id FROM special_winner WHERE is_active = 1 AND mobile = ? AND status = 'Pending' LIMIT 1
                `).bind(mobile).first();

                let isSpecialWinner = 0;
                if (activeSpecial) {
                    prizeWon = GRAND_PRIZE.name;
                    prizeTier = GRAND_PRIZE.tier;
                    claimCode = generateClaimCode(GRAND_PRIZE.tier);
                    isSpecialWinner = 1;
                } else if (prizeWon.toLowerCase().includes('iphone') || body.prizeId === 'grand_prize') {
                    const fallbackPrize = pickWeightedNonGrandPrize();
                    prizeWon = fallbackPrize.name;
                    prizeTier = fallbackPrize.tier;
                    claimCode = generateClaimCode(fallbackPrize.tier);
                }

                const result = await env.DB.prepare(`
                    INSERT INTO leads (full_name, mobile, bill_no, ticket_id, prize_won, prize_tier, claim_code, ip_address, is_special_winner, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+5 hours', '+30 minutes'))
                `).bind(fullName, mobile, billNo, ticketId, prizeWon, prizeTier, claimCode, clientIp, isSpecialWinner).run();

                if (activeSpecial) {
                    await env.DB.prepare(`
                        UPDATE special_winner
                        SET status = 'Won',
                            won_at = datetime('now', '+5 hours', '+30 minutes'),
                            winner_name = ?,
                            ticket_id = ?,
                            claim_code = ?
                        WHERE id = ?
                    `).bind(fullName, ticketId, claimCode, activeSpecial.id).run();
                }

                return jsonResponse({
                    success: true,
                    leadId: result.meta?.last_row_id,
                    message: 'Spin lead recorded successfully into Cloudflare D1!'
                }, 201);
            }

            // ----------------------------------------------------------------
            // GET /api/leads - Fetch all recorded leads
            // ----------------------------------------------------------------
            if (path === '/api/leads' && request.method === 'GET') {
                const { results } = await env.DB.prepare(`
                    SELECT 
                        id, 
                        full_name AS fullName, 
                        mobile, 
                        bill_no AS billNo,
                        ticket_id AS ticketId, 
                        prize_won AS prizeWon, 
                        prize_tier AS prizeTier, 
                        claim_code AS claimCode, 
                        is_special_winner AS isSpecialWinner,
                        created_at AS createdAt 
                    FROM leads 
                    ORDER BY id DESC 
                    LIMIT 1000
                `).all();

                return jsonResponse({
                    success: true,
                    count: results ? results.length : 0,
                    leads: results || []
                });
            }

            // ----------------------------------------------------------------
            // GET /api/stats - Aggregate stats for Admin Dashboard
            // ----------------------------------------------------------------
            if (path === '/api/stats' && request.method === 'GET') {
                const totalRow = await env.DB.prepare('SELECT COUNT(*) AS total FROM leads').first();
                const total = totalRow ? totalRow.total : 0;

                const breakdown = await env.DB.prepare(`
                    SELECT prize_won AS prize, COUNT(*) as count 
                    FROM leads 
                    GROUP BY prize_won 
                    ORDER BY count DESC
                `).all();

                return jsonResponse({
                    success: true,
                    totalLeads: total,
                    breakdown: breakdown.results || []
                });
            }

            return jsonResponse({ success: false, error: 'Endpoint not found' }, 404);

        } catch (error) {
            return new Response(JSON.stringify({
                success: false,
                error: error.message || 'Internal Server Error'
            }), {
                status: 500,
                headers: {
                    'Content-Type': 'application/json',
                    ...corsHeaders
                }
            });
        }
    }
};
