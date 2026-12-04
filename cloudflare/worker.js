/**
 * RS MOBILE SEONI - CLOUDFLARE WORKER FOR D1 DATABASE
 * Connects Vercel static frontend and Admin Dashboard to Cloudflare D1.
 * 
 * D1 Database Binding in wrangler.toml or Cloudflare Dashboard:
 * Variable name: DB
 */

// Track per-isolate whether bill_no schema migration has been verified
let schemaChecked = false;

async function ensureLeadsSchema(db) {
    if (schemaChecked) return;
    try {
        const cols = await db.prepare('PRAGMA table_info(leads)').all();
        const hasBillNo = (cols.results || []).some(c => c.name === 'bill_no');
        if (!hasBillNo) {
            await db.prepare("ALTER TABLE leads ADD COLUMN bill_no TEXT DEFAULT ''").run();
        }
        schemaChecked = true;
    } catch (e) {
        console.warn('Schema check notice:', e);
    }
}

export default {
    async fetch(request, env, ctx) {
        // 1. Handle CORS Preflight
        const corsHeaders = {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Key',
            'Access-Control-Max-Age': '86400'
        };

        if (request.method === 'OPTIONS') {
            return new Response(null, { headers: corsHeaders });
        }

        const url = new URL(request.url);
        const path = url.pathname;

        try {
            // Helper response wrapper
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

            // Ensure D1 Binding Exists
            if (!env.DB) {
                return jsonResponse({
                    success: false,
                    error: 'Cloudflare D1 database binding "DB" is not connected to this Worker.'
                }, 500);
            }

            // ----------------------------------------------------------------
            // 1. POST /api/lead - Save a new spin lead
            // ----------------------------------------------------------------
            if (path === '/api/lead' && request.method === 'POST') {
                await ensureLeadsSchema(env.DB);
                const body = await request.json();
                const fullName = (body.fullName || '').trim();
                const mobile = (body.mobile || '').replace(/[^0-9]/g, '');
                const billNo = (body.billNo || '').trim();
                const ticketId = (body.ticketId || '').trim();
                const prizeWon = (body.prizeWon || 'Assured Gift').trim();
                const prizeTier = (body.prizeTier || 'reward').trim();
                const claimCode = (body.claimCode || 'WIN-RSM-SEONI').trim();
                const clientIp = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '';

                if (!mobile || mobile.length < 10) {
                    return jsonResponse({ success: false, error: 'Valid 10-digit mobile number is required.' }, 400);
                }

                // Check if mobile has already spun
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

                // Insert into D1
                const query = `
                    INSERT INTO leads (full_name, mobile, bill_no, ticket_id, prize_won, prize_tier, claim_code, ip_address, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+5 hours', '+30 minutes'))
                `;

                const result = await env.DB.prepare(query)
                    .bind(fullName, mobile, billNo, ticketId, prizeWon, prizeTier, claimCode, clientIp)
                    .run();

                return jsonResponse({
                    success: true,
                    leadId: result.meta?.last_row_id,
                    message: 'Spin lead recorded successfully into Cloudflare D1!'
                }, 201);
            }

            // ----------------------------------------------------------------
            // 2. GET /api/leads - Fetch all recorded leads for Admin Panel
            // ----------------------------------------------------------------
            if (path === '/api/leads' && request.method === 'GET') {
                await ensureLeadsSchema(env.DB);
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
            // 3. GET /api/stats - Aggregate stats for Admin Dashboard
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

            // 404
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
