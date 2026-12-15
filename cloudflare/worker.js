/**
 * RS MOBILE SEONI - CLOUDFLARE WORKER FOR D1 DATABASE & STATIC ASSETS
 * Handles backend-authoritative prize selection, atomic quantity inventory,
 * product-wise mobile assignment, admin management, winner history, and static serving.
 */

let schemaChecked = false;

const DEFAULT_PRODUCTS = [
    {
        product_key: 'grand_prize',
        name: 'Grand Prize: iPhone 16 Pro Max',
        short_name: 'iPhone 16 Pro',
        category: 'Grand Prize',
        tier: 'grand',
        badge: 'Tier 1 • Ultimate',
        value_text: '₹1,44,900',
        description: 'Titanium aerospace chassis, 48MP Fusion camera system, A18 Pro Bionic processor, and Super Retina XDR OLED display.',
        weight: 3,
        quantity: 1,
        is_frontend_wheel: 1
    },
    {
        product_key: 'anc_headphones',
        name: 'Wireless ANC Studio Headphones',
        short_name: 'ANC Headphones',
        category: 'Premium Gift',
        tier: 'premium',
        badge: 'Tier 2 • Hi-Fi',
        value_text: '₹9,999',
        description: 'Studio-tuned active noise cancellation wireless headphones with spatial audio, memory foam earcups, and 60-hour battery life.',
        weight: 8,
        quantity: 5,
        is_frontend_wheel: 1
    },
    {
        product_key: 'smart_watch',
        name: 'AMOLED Smart Fitness Watch',
        short_name: 'Smart Watch',
        category: 'Special Gift',
        tier: 'special',
        badge: 'Tier 3 • Lifestyle',
        value_text: '₹4,999',
        description: 'Ultra HD AMOLED curved display, Bluetooth calling, continuous heart rate & SpO2 health tracking, and 12-day battery life.',
        weight: 12,
        quantity: 5,
        is_frontend_wheel: 1
    },
    {
        product_key: 'bt_speaker',
        name: 'Portable Bluetooth Party Speaker',
        short_name: 'BT Speaker',
        category: 'Special Gift',
        tier: 'special',
        badge: 'Audio Gear',
        value_text: '₹2,999',
        description: 'Deep punchy 360° stereo bass sound, IPX7 waterproof body, ambient RGB beat lighting, and 14-hour continuous playtime.',
        weight: 15,
        quantity: 10,
        is_frontend_wheel: 1
    },
    {
        product_key: 'power_bank',
        name: '20,000mAh Fast Power Bank',
        short_name: 'Power Bank',
        category: 'Daily Reward',
        tier: 'reward',
        badge: 'Power Gear',
        value_text: '₹1,999',
        description: 'High-capacity 22.5W dual-port Quick Charge power bank with digital LED battery percentage display and multi-device protection.',
        weight: 18,
        quantity: 10,
        is_frontend_wheel: 1
    },
    {
        product_key: 'earphones',
        name: 'High-Bass Stereo Earphones',
        short_name: 'Stereo Earphones',
        category: 'Daily Reward',
        tier: 'reward',
        badge: 'Assured Gift',
        value_text: '₹699',
        description: 'High-definition sound with rich deep bass response, gold-plated audio jack, inline HD microphone, and tangle-resistant braided cord.',
        weight: 22,
        quantity: 20,
        is_frontend_wheel: 1
    },
    {
        product_key: 'phone_cover',
        name: 'Premium Designer Phone Cover',
        short_name: 'Phone Cover',
        category: 'Daily Reward',
        tier: 'reward',
        badge: 'Assured Gift',
        value_text: '₹499',
        description: 'Custom shock-absorbing dual-layer bumper case with elevated camera lens bezel, metallic buttons, and anti-yellowing matte texture.',
        weight: 24,
        quantity: 25,
        is_frontend_wheel: 1
    },
    {
        product_key: 'fast_cable',
        name: '65W Fast Charging Braided Cable',
        short_name: 'Fast Cable',
        category: 'Daily Reward',
        tier: 'reward',
        badge: 'Assured Gift',
        value_text: '₹349',
        description: 'Heavy-duty 65W fast-charging Type-C braided cable engineered with Kevlar-reinforced wiring and premium zinc alloy connectors.',
        weight: 26,
        quantity: 25,
        is_frontend_wheel: 1
    }
];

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

function slugifyProductKey(name) {
    const base = String(name || 'product')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32) || 'product';
    return `${base}_${Date.now().toString(36).slice(-4)}`;
}

function pickWeightedProduct(candidates) {
    if (!candidates || candidates.length === 0) return null;
    const totalWeight = candidates.reduce((sum, p) => sum + Math.max(1, Number(p.weight) || 10), 0);
    let r = Math.random() * totalWeight;
    for (const product of candidates) {
        const w = Math.max(1, Number(product.weight) || 10);
        if (r < w) return product;
        r -= w;
    }
    return candidates[0];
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
        if (!colNames.includes('product_key')) {
            await db.prepare("ALTER TABLE leads ADD COLUMN product_key TEXT DEFAULT ''").run();
        }
        if (!colNames.includes('assigned_mobile')) {
            await db.prepare("ALTER TABLE leads ADD COLUMN assigned_mobile TEXT DEFAULT ''").run();
        }
        if (!colNames.includes('winner_status')) {
            await db.prepare("ALTER TABLE leads ADD COLUMN winner_status TEXT DEFAULT 'Won'").run();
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

        await db.prepare(`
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
                weight INTEGER NOT NULL DEFAULT 10,
                quantity INTEGER NOT NULL DEFAULT 10,
                assigned_mobile TEXT DEFAULT '',
                is_enabled INTEGER NOT NULL DEFAULT 1,
                is_frontend_wheel INTEGER NOT NULL DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `).run();

        await db.prepare('CREATE INDEX IF NOT EXISTS idx_products_assigned_mobile ON products(assigned_mobile, is_enabled, quantity)').run();

        // Seed existing 8 products ONLY when products table is completely empty
        const countRow = await db.prepare('SELECT COUNT(*) AS cnt FROM products').first();
        if (!countRow || Number(countRow.cnt) === 0) {
            for (const p of DEFAULT_PRODUCTS) {
                await db.prepare(`
                    INSERT OR IGNORE INTO products (
                        product_key, name, short_name, category, tier, badge, value_text, description, weight, quantity, assigned_mobile, is_enabled, is_frontend_wheel, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 1, ?, datetime('now', '+5 hours', '+30 minutes'), datetime('now', '+5 hours', '+30 minutes'))
                `).bind(
                    p.product_key,
                    p.name,
                    p.short_name,
                    p.category,
                    p.tier,
                    p.badge,
                    p.value_text,
                    p.description,
                    p.weight,
                    p.quantity,
                    p.is_frontend_wheel
                ).run();
            }

            // Preserve any existing active iPhone 16 Pro special winner configuration
            const existingSpecial = await db.prepare(`
                SELECT mobile FROM special_winner
                WHERE is_active = 1 AND status = 'Pending'
                ORDER BY id DESC LIMIT 1
            `).first();
            if (existingSpecial && existingSpecial.mobile) {
                await db.prepare(`
                    UPDATE products
                    SET assigned_mobile = ?, updated_at = datetime('now', '+5 hours', '+30 minutes')
                    WHERE product_key = 'grand_prize'
                `).bind(existingSpecial.mobile).run();
            }
        }

        schemaChecked = true;
    } catch (e) {
        console.warn('Schema check notice:', e);
    }
}

async function syncSpecialWinnerRecord(db, productKey, productName, mobile) {
    // Archive/replace previous active assignment for this specific productKey
    await db.prepare(`
        UPDATE special_winner
        SET is_active = 0,
            status = CASE WHEN status = 'Pending' THEN 'Replaced' ELSE status END
        WHERE is_active = 1 AND prize_id = ?
    `).bind(productKey).run();

    if (mobile) {
        await db.prepare(`
            INSERT INTO special_winner (mobile, prize_id, prize_name, status, configured_at, is_active)
            VALUES (?, ?, ?, 'Pending', datetime('now', '+5 hours', '+30 minutes'), 1)
        `).bind(mobile, productKey, productName).run();
    }
}

export default {
    async fetch(request, env, ctx) {
        const corsHeaders = {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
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
            // ADMIN: GET /api/admin/products
            // ----------------------------------------------------------------
            if (path === '/api/admin/products' && request.method === 'GET') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                const { results } = await env.DB.prepare(`
                    SELECT id, product_key AS productKey, name, short_name AS shortName,
                           category, tier, badge, value_text AS valueText, description,
                           weight, quantity, assigned_mobile AS assignedMobile,
                           is_enabled AS isEnabled, is_frontend_wheel AS isFrontendWheel,
                           created_at AS createdAt, updated_at AS updatedAt
                    FROM products
                    ORDER BY is_frontend_wheel DESC, id ASC
                `).all();

                return jsonResponse({
                    success: true,
                    products: results || []
                });
            }

            // ----------------------------------------------------------------
            // ADMIN: POST /api/admin/products (Add new backend product)
            // ----------------------------------------------------------------
            if (path === '/api/admin/products' && request.method === 'POST') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                const body = await request.json();
                const name = String(body.name || '').trim();
                const shortName = String(body.shortName || name.slice(0, 18)).trim();
                const category = String(body.category || 'Special Gift').trim();
                const tier = String(body.tier || 'reward').trim().toLowerCase();
                const badge = String(body.badge || 'Assured Gift').trim();
                const valueText = String(body.valueText || '').trim();
                const description = String(body.description || '').trim();
                const weight = Math.max(1, parseInt(body.weight, 10) || 10);
                const quantity = Math.max(0, parseInt(body.quantity, 10) || 0);
                const isEnabled = body.isEnabled === false || body.isEnabled === 0 ? 0 : 1;

                let assignedMobile = '';
                if (body.assignedMobile && String(body.assignedMobile).trim()) {
                    assignedMobile = normalizeMobile(body.assignedMobile);
                    if (assignedMobile.length !== 10) {
                        return jsonResponse({ success: false, error: 'Assigned mobile number must be 10 digits.' }, 400);
                    }
                }

                if (!name || name.length < 2) {
                    return jsonResponse({ success: false, error: 'Product name must be at least 2 characters.' }, 400);
                }

                const productKey = slugifyProductKey(name);

                await env.DB.prepare(`
                    INSERT INTO products (
                        product_key, name, short_name, category, tier, badge, value_text, description,
                        weight, quantity, assigned_mobile, is_enabled, is_frontend_wheel, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, datetime('now', '+5 hours', '+30 minutes'), datetime('now', '+5 hours', '+30 minutes'))
                `).bind(
                    productKey, name, shortName, category, tier, badge, valueText, description,
                    weight, quantity, assignedMobile, isEnabled
                ).run();

                if (assignedMobile) {
                    await syncSpecialWinnerRecord(env.DB, productKey, shortName || name, assignedMobile);
                }

                return jsonResponse({
                    success: true,
                    productKey,
                    message: `Product "${name}" added to backend inventory.`
                }, 201);
            }

            // ----------------------------------------------------------------
            // ADMIN: PUT / PATCH /api/admin/products (Update product details, quantity, assigned mobile, enabled)
            // ----------------------------------------------------------------
            if ((path === '/api/admin/products' || path === '/api/admin/products/update') && (request.method === 'PUT' || request.method === 'PATCH' || (path === '/api/admin/products/update' && request.method === 'POST'))) {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                const body = await request.json();
                const productKey = String(body.productKey || '').trim();
                if (!productKey) {
                    return jsonResponse({ success: false, error: 'productKey is required.' }, 400);
                }

                const existing = await env.DB.prepare('SELECT * FROM products WHERE product_key = ? LIMIT 1').bind(productKey).first();
                if (!existing) {
                    return jsonResponse({ success: false, error: 'Product not found.' }, 404);
                }

                const name = body.name !== undefined ? String(body.name).trim() : existing.name;
                const shortName = body.shortName !== undefined ? String(body.shortName).trim() : existing.short_name;
                const category = body.category !== undefined ? String(body.category).trim() : existing.category;
                const tier = body.tier !== undefined ? String(body.tier).trim().toLowerCase() : existing.tier;
                const badge = body.badge !== undefined ? String(body.badge).trim() : existing.badge;
                const valueText = body.valueText !== undefined ? String(body.valueText).trim() : existing.value_text;
                const description = body.description !== undefined ? String(body.description).trim() : existing.description;
                const weight = body.weight !== undefined ? Math.max(1, parseInt(body.weight, 10) || 10) : existing.weight;
                const isEnabled = body.isEnabled !== undefined ? (body.isEnabled ? 1 : 0) : existing.is_enabled;

                let quantity = existing.quantity;
                if (body.quantityDelta !== undefined) {
                    quantity = Math.max(0, Number(existing.quantity) + (parseInt(body.quantityDelta, 10) || 0));
                } else if (body.quantity !== undefined) {
                    const parsedQ = parseInt(body.quantity, 10);
                    if (isNaN(parsedQ) || parsedQ < 0) {
                        return jsonResponse({ success: false, error: 'Quantity cannot be negative.' }, 400);
                    }
                    quantity = parsedQ;
                }

                let assignedMobile = existing.assigned_mobile || '';
                let mobileChanged = false;
                if (body.assignedMobile !== undefined) {
                    const trimmed = String(body.assignedMobile || '').trim();
                    if (!trimmed) {
                        mobileChanged = assignedMobile !== '';
                        assignedMobile = '';
                    } else {
                        const normalized = normalizeMobile(trimmed);
                        if (normalized.length !== 10) {
                            return jsonResponse({ success: false, error: 'Assigned mobile number must be 10 digits.' }, 400);
                        }
                        mobileChanged = assignedMobile !== normalized;
                        assignedMobile = normalized;
                    }
                }

                if (!name || name.length < 2) {
                    return jsonResponse({ success: false, error: 'Product name must be at least 2 characters.' }, 400);
                }

                await env.DB.prepare(`
                    UPDATE products
                    SET name = ?, short_name = ?, category = ?, tier = ?, badge = ?, value_text = ?,
                        description = ?, weight = ?, quantity = ?, assigned_mobile = ?, is_enabled = ?,
                        updated_at = datetime('now', '+5 hours', '+30 minutes')
                    WHERE product_key = ?
                `).bind(
                    name, shortName, category, tier, badge, valueText,
                    description, weight, quantity, assignedMobile, isEnabled,
                    productKey
                ).run();

                if (mobileChanged) {
                    await syncSpecialWinnerRecord(env.DB, productKey, productKey === 'grand_prize' ? 'iPhone 16 Pro' : (shortName || name), assignedMobile);
                }

                return jsonResponse({
                    success: true,
                    productKey,
                    quantity,
                    assignedMobile,
                    isEnabled: Boolean(isEnabled),
                    message: 'Product configuration updated.'
                });
            }

            // ----------------------------------------------------------------
            // ADMIN: DELETE /api/admin/products?key=... (Remove backend product)
            // ----------------------------------------------------------------
            if (path === '/api/admin/products' && request.method === 'DELETE') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                const keyFromQuery = url.searchParams.get('key') || '';
                let key = keyFromQuery.trim();
                if (!key) {
                    try {
                        const body = await request.json();
                        key = String(body.productKey || '').trim();
                    } catch (e) {}
                }

                if (!key) {
                    return jsonResponse({ success: false, error: 'Product key is required.' }, 400);
                }

                await env.DB.prepare('DELETE FROM products WHERE product_key = ?').bind(key).run();
                await syncSpecialWinnerRecord(env.DB, key, '', '');

                return jsonResponse({
                    success: true,
                    message: 'Product removed from backend configuration.'
                });
            }

            // ----------------------------------------------------------------
            // ADMIN: GET /api/admin/special-winner (iPhone 16 Pro config + records)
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
                    WHERE is_active = 1 AND prize_id = 'grand_prize'
                    ORDER BY id DESC
                    LIMIT 1
                `).first();

                const { results: records } = await env.DB.prepare(`
                    SELECT id, mobile, prize_id AS prizeId, prize_name AS prizeName, status,
                           configured_at AS configuredAt, won_at AS wonAt,
                           winner_name AS winnerName, ticket_id AS ticketId, claim_code AS claimCode,
                           is_active AS isActive
                    FROM special_winner
                    WHERE prize_id = 'grand_prize'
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

                await syncSpecialWinnerRecord(env.DB, 'grand_prize', 'iPhone 16 Pro', mobile);

                // Keep grand_prize product assigned_mobile in sync
                await env.DB.prepare(`
                    UPDATE products
                    SET assigned_mobile = ?, updated_at = datetime('now', '+5 hours', '+30 minutes')
                    WHERE product_key = 'grand_prize'
                `).bind(mobile).run();

                return jsonResponse({
                    success: true,
                    mobile: mobile,
                    message: `iPhone 16 Pro winner set to ${mobile}.`
                });
            }

            // ----------------------------------------------------------------
            // ADMIN: DELETE /api/admin/special-winner
            // ----------------------------------------------------------------
            if (path === '/api/admin/special-winner' && request.method === 'DELETE') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                await env.DB.prepare(`
                    UPDATE special_winner
                    SET is_active = 0,
                        status = CASE WHEN status = 'Pending' THEN 'Removed' ELSE status END
                    WHERE is_active = 1 AND prize_id = 'grand_prize'
                `).run();

                await env.DB.prepare(`
                    UPDATE products
                    SET assigned_mobile = '', updated_at = datetime('now', '+5 hours', '+30 minutes')
                    WHERE product_key = 'grand_prize'
                `).run();

                return jsonResponse({
                    success: true,
                    message: 'Special winner configuration removed.'
                });
            }

            // ----------------------------------------------------------------
            // ADMIN: GET /api/admin/winner-history
            // Unified Winner History across all products & previous records
            // ----------------------------------------------------------------
            if (path === '/api/admin/winner-history' && request.method === 'GET') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                const { results: wonHistory } = await env.DB.prepare(`
                    SELECT id,
                           full_name AS winnerName,
                           mobile AS winnerMobile,
                           bill_no AS billNo,
                           ticket_id AS ticketId,
                           product_key AS productKey,
                           prize_won AS productWon,
                           prize_tier AS prizeTier,
                           claim_code AS claimCode,
                           assigned_mobile AS assignedMobile,
                           CASE
                               WHEN winner_status IS NOT NULL AND winner_status != '' THEN winner_status
                               WHEN is_special_winner = 1 THEN 'Assigned Winner'
                               ELSE 'Won'
                           END AS winnerStatus,
                           created_at AS wonAt
                    FROM leads
                    ORDER BY id DESC
                    LIMIT 500
                `).all();

                const { results: assignmentRecords } = await env.DB.prepare(`
                    SELECT id,
                           mobile AS assignedMobile,
                           prize_id AS productKey,
                           prize_name AS productWon,
                           status,
                           configured_at AS configuredAt,
                           won_at AS wonAt,
                           winner_name AS winnerName,
                           ticket_id AS ticketId,
                           claim_code AS claimCode,
                           is_active AS isActive
                    FROM special_winner
                    ORDER BY id DESC
                    LIMIT 200
                `).all();

                return jsonResponse({
                    success: true,
                    history: wonHistory || [],
                    assignments: assignmentRecords || []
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
                        product_key AS productKey,
                        prize_won AS prizeWon, 
                        prize_tier AS prizeTier, 
                        claim_code AS claimCode, 
                        assigned_mobile AS assignedMobile,
                        winner_status AS winnerStatus,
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
            // Backend-authoritative prize allocation + product-wise mobile matching
            // + atomic quantity decrement (prevents negative stock & double claims)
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

                // 1. Check if mobile has already spun (single entry rule)
                const existing = await env.DB.prepare(
                    'SELECT id, ticket_id, product_key, prize_won, prize_tier, claim_code FROM leads WHERE mobile = ? LIMIT 1'
                ).bind(mobile).first();

                if (existing) {
                    const fallbackMatch = DEFAULT_PRODUCTS.find(p => p.name === existing.prize_won);
                    return jsonResponse({
                        success: true,
                        alreadySpun: true,
                        leadId: existing.id,
                        ticketId: existing.ticket_id,
                        prizeId: existing.product_key || (fallbackMatch ? fallbackMatch.product_key : 'anc_headphones'),
                        prizeWon: existing.prize_won,
                        prizeTier: existing.prize_tier,
                        claimCode: existing.claim_code,
                        message: 'Participant already has a recorded spin.'
                    });
                }

                let selectedProduct = null;
                let assignedMatch = false;

                // 2. Check product-wise assigned mobile number (prioritize grand_prize if matched, else first assigned product in stock)
                const { results: assignedMatches } = await env.DB.prepare(`
                    SELECT * FROM products
                    WHERE is_enabled = 1 AND quantity > 0 AND assigned_mobile = ?
                    ORDER BY CASE WHEN product_key = 'grand_prize' THEN 0 ELSE 1 END, id ASC
                `).bind(mobile).all();

                if (assignedMatches && assignedMatches.length > 0) {
                    for (const candidate of assignedMatches) {
                        const dec = await env.DB.prepare(`
                            UPDATE products
                            SET quantity = quantity - 1,
                                updated_at = datetime('now', '+5 hours', '+30 minutes')
                            WHERE product_key = ? AND is_enabled = 1 AND quantity > 0
                        `).bind(candidate.product_key).run();

                        if (dec.meta && dec.meta.changes === 1) {
                            selectedProduct = candidate;
                            assignedMatch = true;
                            break;
                        }
                    }
                }

                // Legacy compatibility check: if special_winner had an active grand_prize row not synced yet
                if (!selectedProduct) {
                    const activeSpecial = await env.DB.prepare(`
                        SELECT id FROM special_winner
                        WHERE is_active = 1 AND prize_id = 'grand_prize' AND mobile = ? AND status = 'Pending'
                        ORDER BY id DESC LIMIT 1
                    `).bind(mobile).first();

                    if (activeSpecial) {
                        const grandProd = await env.DB.prepare(`
                            SELECT * FROM products WHERE product_key = 'grand_prize' AND is_enabled = 1 AND quantity > 0 LIMIT 1
                        `).first();
                        if (grandProd) {
                            const dec = await env.DB.prepare(`
                                UPDATE products
                                SET quantity = quantity - 1,
                                    updated_at = datetime('now', '+5 hours', '+30 minutes')
                                WHERE product_key = 'grand_prize' AND is_enabled = 1 AND quantity > 0
                            `).run();
                            if (dec.meta && dec.meta.changes === 1) {
                                selectedProduct = grandProd;
                                assignedMatch = true;
                            }
                        }
                    }
                }

                // 3. Default weighted random selection (NEVER awards grand_prize, NEVER awards quantity=0, NEVER awards disabled)
                if (!selectedProduct) {
                    const { results: allEnabled } = await env.DB.prepare(`
                        SELECT * FROM products
                        WHERE is_enabled = 1 AND quantity > 0 AND product_key != 'grand_prize'
                    `).all();

                    // Prefer products with no specific assigned mobile reserved; fallback to any in-stock non-grand if needed
                    let pool = (allEnabled || []).filter(p => !p.assigned_mobile || String(p.assigned_mobile).trim() === '');
                    if (pool.length === 0) {
                        pool = [...(allEnabled || [])];
                    }

                    while (pool.length > 0 && !selectedProduct) {
                        const candidate = pickWeightedProduct(pool);
                        if (!candidate) break;

                        // Atomic conditional decrement ensures concurrent spins cannot claim last unit twice
                        const dec = await env.DB.prepare(`
                            UPDATE products
                            SET quantity = quantity - 1,
                                updated_at = datetime('now', '+5 hours', '+30 minutes')
                            WHERE product_key = ? AND is_enabled = 1 AND quantity > 0
                        `).bind(candidate.product_key).run();

                        if (dec.meta && dec.meta.changes === 1) {
                            selectedProduct = candidate;
                            break;
                        }
                        // Another concurrent spin took the last unit of candidate; remove & retry
                        pool = pool.filter(p => p.product_key !== candidate.product_key);
                    }
                }

                if (!selectedProduct) {
                    return jsonResponse({
                        success: false,
                        outOfStock: true,
                        error: 'All prizes are currently out of stock. Please contact the RS Mobile Seoni team.'
                    }, 409);
                }

                const claimCode = generateClaimCode(selectedProduct.tier);
                const assignedMobileRecorded = assignedMatch ? mobile : '';
                const winnerStatus = assignedMatch ? 'Assigned Winner' : 'Won';
                const isSpecialWinner = selectedProduct.product_key === 'grand_prize' ? 1 : (assignedMatch ? 1 : 0);

                // 4. Record lead in D1
                const insertLead = await env.DB.prepare(`
                    INSERT INTO leads (
                        full_name, mobile, bill_no, ticket_id, product_key, prize_won, prize_tier,
                        claim_code, assigned_mobile, winner_status, ip_address, is_special_winner, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+5 hours', '+30 minutes'))
                `).bind(
                    fullName,
                    mobile,
                    billNo,
                    ticketId,
                    selectedProduct.product_key,
                    selectedProduct.name,
                    selectedProduct.tier,
                    claimCode,
                    assignedMobileRecorded,
                    winnerStatus,
                    clientIp,
                    isSpecialWinner
                ).run();

                // 5. Update special_winner record if this product had an active Pending assignment for this mobile
                if (assignedMatch) {
                    await env.DB.prepare(`
                        UPDATE special_winner
                        SET status = 'Won',
                            won_at = datetime('now', '+5 hours', '+30 minutes'),
                            winner_name = ?,
                            ticket_id = ?,
                            claim_code = ?
                        WHERE is_active = 1 AND prize_id = ? AND mobile = ? AND status = 'Pending'
                    `).bind(fullName, ticketId, claimCode, selectedProduct.product_key, mobile).run();
                }

                return jsonResponse({
                    success: true,
                    alreadySpun: false,
                    leadId: insertLead.meta?.last_row_id,
                    ticketId: ticketId,
                    prizeId: selectedProduct.product_key,
                    prizeWon: selectedProduct.name,
                    prizeShortName: selectedProduct.short_name,
                    prizeTier: selectedProduct.tier,
                    prizeBadge: selectedProduct.badge,
                    prizeDescription: selectedProduct.description,
                    prizeValue: selectedProduct.value_text,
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

                // Always validate against backend inventory & assignment
                let chosen = null;
                let assignedMatch = false;

                const assignedProd = await env.DB.prepare(`
                    SELECT * FROM products
                    WHERE is_enabled = 1 AND quantity > 0 AND assigned_mobile = ?
                    ORDER BY CASE WHEN product_key = 'grand_prize' THEN 0 ELSE 1 END, id ASC LIMIT 1
                `).bind(mobile).first();

                if (assignedProd) {
                    const dec = await env.DB.prepare(`
                        UPDATE products SET quantity = quantity - 1, updated_at = datetime('now', '+5 hours', '+30 minutes')
                        WHERE product_key = ? AND is_enabled = 1 AND quantity > 0
                    `).bind(assignedProd.product_key).run();
                    if (dec.meta && dec.meta.changes === 1) {
                        chosen = assignedProd;
                        assignedMatch = true;
                    }
                }

                if (!chosen) {
                    const { results: available } = await env.DB.prepare(`
                        SELECT * FROM products
                        WHERE is_enabled = 1 AND quantity > 0 AND product_key != 'grand_prize'
                    `).all();
                    let pool = (available || []).filter(p => !p.assigned_mobile);
                    if (pool.length === 0) pool = [...(available || [])];

                    while (pool.length > 0 && !chosen) {
                        const cand = pickWeightedProduct(pool);
                        if (!cand) break;
                        const dec = await env.DB.prepare(`
                            UPDATE products SET quantity = quantity - 1, updated_at = datetime('now', '+5 hours', '+30 minutes')
                            WHERE product_key = ? AND is_enabled = 1 AND quantity > 0
                        `).bind(cand.product_key).run();
                        if (dec.meta && dec.meta.changes === 1) {
                            chosen = cand;
                            break;
                        }
                        pool = pool.filter(p => p.product_key !== cand.product_key);
                    }
                }

                if (!chosen) {
                    return jsonResponse({ success: false, outOfStock: true, error: 'All prizes are out of stock.' }, 409);
                }

                const claimCode = generateClaimCode(chosen.tier);
                const result = await env.DB.prepare(`
                    INSERT INTO leads (
                        full_name, mobile, bill_no, ticket_id, product_key, prize_won, prize_tier,
                        claim_code, assigned_mobile, winner_status, ip_address, is_special_winner, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', '+5 hours', '+30 minutes'))
                `).bind(
                    fullName,
                    mobile,
                    billNo,
                    ticketId,
                    chosen.product_key,
                    chosen.name,
                    chosen.tier,
                    claimCode,
                    assignedMatch ? mobile : '',
                    assignedMatch ? 'Assigned Winner' : 'Won',
                    clientIp,
                    assignedMatch ? 1 : 0
                ).run();

                if (assignedMatch) {
                    await env.DB.prepare(`
                        UPDATE special_winner
                        SET status = 'Won',
                            won_at = datetime('now', '+5 hours', '+30 minutes'),
                            winner_name = ?,
                            ticket_id = ?,
                            claim_code = ?
                        WHERE is_active = 1 AND prize_id = ? AND mobile = ? AND status = 'Pending'
                    `).bind(fullName, ticketId, claimCode, chosen.product_key, mobile).run();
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
                        product_key AS productKey,
                        prize_won AS prizeWon, 
                        prize_tier AS prizeTier, 
                        claim_code AS claimCode, 
                        assigned_mobile AS assignedMobile,
                        winner_status AS winnerStatus,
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

                const stockRow = await env.DB.prepare('SELECT COALESCE(SUM(quantity), 0) AS totalStock FROM products WHERE is_enabled = 1').first();
                const totalStock = stockRow ? stockRow.totalStock : 0;

                const breakdown = await env.DB.prepare(`
                    SELECT prize_won AS prize, COUNT(*) as count 
                    FROM leads 
                    GROUP BY prize_won 
                    ORDER BY count DESC
                `).all();

                return jsonResponse({
                    success: true,
                    totalLeads: total,
                    totalStock: totalStock,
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
