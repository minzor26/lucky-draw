/**
 * RS MOBILE SEONI - CLOUDFLARE WORKER FOR D1 DATABASE & STATIC ASSETS
 * Handles backend-authoritative prize selection, automatic product-to-spin sync,
 * Bill Number atomic uniqueness, automatic product image lookup/fallback,
 * atomic quantity inventory, product-wise mobile assignment, and static serving.
 */

let schemaChecked = false;

const DEFAULT_PLACEHOLDER_IMAGE = 'assets/images/prizes/prize_placeholder.svg';

const TIER_STYLING = {
    grand: { accentColor: '#FFB800', glowColor: 'rgba(255, 184, 0, 0.45)', icon: 'trophy' },
    premium: { accentColor: '#00F2FE', glowColor: 'rgba(0, 242, 254, 0.45)', icon: 'headphones' },
    special: { accentColor: '#B537F2', glowColor: 'rgba(181, 55, 242, 0.45)', icon: 'sparkle' },
    reward: { accentColor: '#00F5A0', glowColor: 'rgba(0, 245, 160, 0.45)', icon: 'gift' }
};

const EXTRA_ACCENT_PALETTE = [
    { accentColor: '#00F5A0', glowColor: 'rgba(0, 245, 160, 0.45)' },
    { accentColor: '#FFA502', glowColor: 'rgba(255, 165, 2, 0.45)' },
    { accentColor: '#FF7675', glowColor: 'rgba(255, 118, 117, 0.45)' },
    { accentColor: '#E84393', glowColor: 'rgba(232, 67, 147, 0.45)' },
    { accentColor: '#0984E3', glowColor: 'rgba(9, 132, 227, 0.45)' },
    { accentColor: '#B537F2', glowColor: 'rgba(181, 55, 242, 0.45)' }
];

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
        image_url: 'assets/images/prizes/prize_iphone_16.png',
        accent_color: '#FFB800',
        glow_color: 'rgba(255, 184, 0, 0.45)',
        icon: 'trophy',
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
        image_url: 'assets/images/prizes/prize_anc_headphones.png',
        accent_color: '#00F2FE',
        glow_color: 'rgba(0, 242, 254, 0.45)',
        icon: 'headphones',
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
        image_url: 'assets/images/prizes/prize_smart_watch.png',
        accent_color: '#B537F2',
        glow_color: 'rgba(181, 55, 242, 0.45)',
        icon: 'watch',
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
        image_url: 'assets/images/prizes/prize_bt_speaker.png',
        accent_color: '#00F5A0',
        glow_color: 'rgba(0, 245, 160, 0.45)',
        icon: 'speaker',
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
        image_url: 'assets/images/prizes/prize_power_bank.png',
        accent_color: '#FFA502',
        glow_color: 'rgba(255, 165, 2, 0.45)',
        icon: 'powerbank',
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
        image_url: 'assets/images/prizes/prize_earphones.png',
        accent_color: '#FF7675',
        glow_color: 'rgba(255, 118, 117, 0.45)',
        icon: 'earphones',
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
        image_url: 'assets/images/prizes/prize_phone_cover.png',
        accent_color: '#E84393',
        glow_color: 'rgba(232, 67, 147, 0.45)',
        icon: 'case',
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
        image_url: 'assets/images/prizes/prize_fast_cable.png',
        accent_color: '#0984E3',
        glow_color: 'rgba(9, 132, 227, 0.45)',
        icon: 'cable',
        weight: 26,
        quantity: 25,
        is_frontend_wheel: 1
    }
];

const EQUIPMENT_IMAGE_CATALOG = [
    { pattern: /\b(charger|adaptor|adapter|brick|vooc|warp|dash|supervooc|gan)\b/i, image: 'assets/images/prizes/equip_charger.jpg' },
    { pattern: /\b(neckband|collar)\b/i, image: 'assets/images/prizes/equip_neckband.jpg' },
    { pattern: /\b(earbud|earbuds|tws|airpod|airpods|airdopes|buds)\b/i, image: 'assets/images/prizes/equip_earbuds.jpg' },
    { pattern: /\b(stand|holder|mount|cradle|tripod)\b/i, image: 'assets/images/prizes/equip_stand.jpg' },
    { pattern: /\b(pendrive|pen drive|flash drive|thumb drive|otg)\b/i, image: 'assets/images/prizes/equip_pendrive.jpg' },
    { pattern: /\b(tempered|screen guard|protector|9h)\b/i, image: 'assets/images/prizes/equip_tempered_glass.jpg' },
    { pattern: /\b(iphone|smartphone|mobile phone)\b/i, image: 'assets/images/prizes/prize_iphone_16.png' },
    { pattern: /\b(headphone|headphones|headset|anc)\b/i, image: 'assets/images/prizes/prize_anc_headphones.png' },
    { pattern: /\b(smartwatch|smart watch|watch|fitness band)\b/i, image: 'assets/images/prizes/prize_smart_watch.png' },
    { pattern: /\b(speaker|soundbar|boombox|woofer)\b/i, image: 'assets/images/prizes/prize_bt_speaker.png' },
    { pattern: /\b(power bank|powerbank|battery pack)\b/i, image: 'assets/images/prizes/prize_power_bank.png' },
    { pattern: /\b(earphone|earphones|wired)\b/i, image: 'assets/images/prizes/prize_earphones.png' },
    { pattern: /\b(cover|case|bumper|pouch)\b/i, image: 'assets/images/prizes/prize_phone_cover.png' },
    { pattern: /\b(cable|cord|type-c|usb cable|lightning cable)\b/i, image: 'assets/images/prizes/prize_fast_cable.png' }
];

const IRRELEVANT_IMAGE_PATTERN = /\b(car|cars|dodge|chrysler|sedan|coupe|suv|truck|automobile|vehicle|motorsport|racing|nascar|ford|chevrolet|mustang|camaro|engine|ship|boat|sailboat|yacht|vessel|harbor|animal|rodent|bird|fish|fruit|banana|tree|flower|plant|map_of|flag_of|coat_of_arms|signature|diagram|chart|screenshot|portrait|statue|album|poster|book_cover|wrestling|boxing|building|church)\b/i;

const AMBIGUOUS_PRODUCT_WORDS = /\b(charger|adapter|adaptor|stand|holder|mouse|ring|glass|cover|case|bank|boat|apple|fan)\b/i;
const ELECTRONICS_CONTEXT_WORDS = /\b(usb|adapter|ac|power|supply|battery|charger|electronic|electronics|device|gadget|phone|smartphone|mobile|audio|wireless|bluetooth|computer|tech|cable|screen|headphone|earphone|earbud|watch|speaker|flash|drive|trimmer|keyboard|mouse)\b/i;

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

function normalizeBillNo(raw) {
    return String(raw || '')
        .trim()
        .replace(/\s+/g, ' ')
        .toUpperCase();
}

function slugifyProductKey(name) {
    const base = String(name || 'product')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 32) || 'product';
    return `${base}_${Date.now().toString(36).slice(-4)}`;
}

function getStylingForProduct(tier, seedNumber = 0) {
    if (TIER_STYLING[tier] && tier !== 'reward') {
        return TIER_STYLING[tier];
    }
    const palette = EXTRA_ACCENT_PALETTE[Math.abs(seedNumber) % EXTRA_ACCENT_PALETTE.length];
    return {
        accentColor: palette.accentColor,
        glowColor: palette.glowColor,
        icon: (TIER_STYLING[tier] && TIER_STYLING[tier].icon) || 'gift'
    };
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

function buildImageSearchQueries(productName, category) {
    const clean = String(productName || '')
        .replace(/[()[\]{}]/g, ' ')
        .replace(/\b(grand prize|assured gift|special gift|tier \d+)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    // Strip marketing specs (wattage, mAh, version numbers) to improve search accuracy
    const simplified = clean
        .replace(/\b\d+\s*(w|mah|gb|tb|mm|inch|pin|in-1)\b/gi, ' ')
        .replace(/\b(pro|max|ultra|plus|mini|mega|super|assured|special|premium|gift|original)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const queries = [];

    // Re-scope ambiguous nouns to mobile/electronics equipment BEFORE searching Wikipedia/Wikimedia
    if (/\b(charger|adaptor|adapter)\b/i.test(clean)) {
        queries.push('AC adapter USB phone charger');
        queries.push('USB-C wall power adapter');
    } else if (/\b(stand|holder)\b/i.test(clean)) {
        queries.push('mobile phone desk stand holder');
    } else if (/\bmouse\b/i.test(clean)) {
        queries.push('computer optical wireless mouse');
    } else if (/\b(tempered|screen guard|protector)\b/i.test(clean)) {
        queries.push('smartphone screen protector glass');
    } else if (/\bboat\b/i.test(clean)) {
        const noBrand = simplified.replace(/\bboat\b/gi, '').trim();
        if (noBrand) queries.push(`wireless ${noBrand} earphones`);
    } else if (/\bapple\b/i.test(clean) && !/\bapple iphone\b/i.test(clean)) {
        const noApple = simplified.replace(/\bapple\b/gi, '').trim();
        if (noApple) queries.push(`${noApple} electronics`);
    }

    if (clean && !AMBIGUOUS_PRODUCT_WORDS.test(clean)) {
        queries.push(clean);
    }

    if (simplified && simplified.toLowerCase() !== clean.toLowerCase() && !AMBIGUOUS_PRODUCT_WORDS.test(simplified)) {
        queries.push(simplified);
    }

    if (simplified) {
        queries.push(`${simplified} electronics gadget`);
    }

    if (category && simplified && !/gift/i.test(category)) {
        queries.push(`${simplified} ${category}`);
    }

    return [...new Set(queries.filter(q => q.length >= 2))];
}

function isUsableImageCandidate(url, title, mime, width, height, usedUrls, productName = '') {
    if (!url || !/^https:\/\//i.test(url)) return false;
    if (usedUrls.has(url)) return false;
    if (/\.(svg|pdf|ogv|ogg|webm|tif|tiff|gif)(\?|$)/i.test(url)) return false;
    if (mime && !/^image\/(jpeg|jpg|png|webp)$/i.test(mime)) return false;
    if (width && width < 140) return false;
    if (height && height < 140) return false;
    const text = `${title || ''} ${url}`.toLowerCase();
    if (IRRELEVANT_IMAGE_PATTERN.test(text)) return false;
    // For ambiguous product names (Charger, Boat, Ring, Stand, Mouse, etc.), require electronics/device context in the result
    if (AMBIGUOUS_PRODUCT_WORDS.test(productName || '') && !ELECTRONICS_CONTEXT_WORDS.test(text)) {
        return false;
    }
    return true;
}

async function fetchJsonWithTimeout(url, timeoutMs = 3500) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
        const res = await fetch(url, {
            method: 'GET',
            headers: {
                'Accept': 'application/json',
                'User-Agent': 'RSMobileSeoni-LuckyDraw/1.0 (https://rsmobileseoni.com)'
            },
            signal: controller ? controller.signal : undefined
        });
        if (!res.ok) return null;
        return await res.json();
    } catch (e) {
        return null;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

async function verifyImageReachable(url, timeoutMs = 2000) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
        const res = await fetch(url, {
            method: 'HEAD',
            headers: { 'User-Agent': 'RSMobileSeoni-LuckyDraw/1.0' },
            signal: controller ? controller.signal : undefined
        });
        return res.ok || res.status === 405;
    } catch (e) {
        return false;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

/**
 * Automatically assign or search for a relevant, non-duplicate equipment/product image.
 * Checks studio equipment catalog first, then strictly filtered electronics live search,
 * falling back cleanly to DEFAULT_PLACEHOLDER_IMAGE when offline or no suitable match exists.
 */
async function resolveAutoProductImage(db, name, category = '', excludeProductId = null) {
    const { results: existingRows } = await db.prepare(
        "SELECT id, image_url FROM products WHERE image_url IS NOT NULL AND image_url != ''"
    ).all();
    const usedUrls = new Set(
        (existingRows || [])
            .filter(r => excludeProductId === null || Number(r.id) !== Number(excludeProductId))
            .map(r => String(r.image_url).trim())
    );

    // 1. Check built-in high-resolution studio equipment images (never duplicate another active product)
    for (const entry of EQUIPMENT_IMAGE_CATALOG) {
        if (entry.pattern.test(String(name || '')) && !usedUrls.has(entry.image)) {
            return { imageUrl: entry.image, source: 'equipment_catalog' };
        }
    }

    const queries = buildImageSearchQueries(name, category);

    for (const q of queries) {
        // 2. Wikipedia PageImages (clean product hero images with strict relevance check)
        const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=6&prop=pageimages&piprop=thumbnail&pithumbsize=500&format=json&origin=*`;
        const wikiData = await fetchJsonWithTimeout(wikiUrl, 3200);
        if (wikiData && wikiData.query && wikiData.query.pages) {
            const pages = Object.values(wikiData.query.pages).sort((a, b) => (a.index || 99) - (b.index || 99));
            for (const page of pages) {
                const thumb = page.thumbnail;
                if (!thumb || !thumb.source) continue;
                if (isUsableImageCandidate(thumb.source, page.title, '', thumb.width, thumb.height, usedUrls, name)) {
                    if (await verifyImageReachable(thumb.source)) {
                        return { imageUrl: thumb.source, source: 'wikipedia' };
                    }
                }
            }
        }

        // 3. Wikimedia Commons bitmap file search
        const commonsUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent('filetype:bitmap ' + q)}&gsrlimit=8&prop=imageinfo&iiprop=url|mime|size&iiurlwidth=500&format=json&origin=*`;
        const commonsData = await fetchJsonWithTimeout(commonsUrl, 3200);
        if (commonsData && commonsData.query && commonsData.query.pages) {
            const pages = Object.values(commonsData.query.pages).sort((a, b) => (a.index || 99) - (b.index || 99));
            for (const page of pages) {
                const info = Array.isArray(page.imageinfo) ? page.imageinfo[0] : null;
                if (!info) continue;
                const candidate = info.thumburl || info.url;
                if (isUsableImageCandidate(candidate, page.title, info.mime, info.width, info.height, usedUrls, name)) {
                    if (await verifyImageReachable(candidate)) {
                        return { imageUrl: candidate, source: 'wikimedia' };
                    }
                }
            }
        }

        // 4. Openverse unauthenticated image API
        const openverseUrl = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&page_size=10&extension=jpg,png,webp`;
        const ovData = await fetchJsonWithTimeout(openverseUrl, 3200);
        if (ovData && Array.isArray(ovData.results)) {
            for (const item of ovData.results) {
                const candidate = item.thumbnail || item.url;
                if (isUsableImageCandidate(candidate, item.title, '', item.width, item.height, usedUrls, name)) {
                    if (await verifyImageReachable(candidate)) {
                        return { imageUrl: candidate, source: 'openverse' };
                    }
                }
            }
        }
    }

    return { imageUrl: DEFAULT_PLACEHOLDER_IMAGE, source: 'placeholder' };
}

async function ensureLeadsSchema(db) {
    if (schemaChecked) return;
    try {
        const leadCols = await db.prepare('PRAGMA table_info(leads)').all();
        const leadColNames = (leadCols.results || []).map(c => c.name);
        if (!leadColNames.includes('bill_no')) {
            await db.prepare("ALTER TABLE leads ADD COLUMN bill_no TEXT DEFAULT ''").run();
        }
        if (!leadColNames.includes('bill_no_normalized')) {
            await db.prepare("ALTER TABLE leads ADD COLUMN bill_no_normalized TEXT DEFAULT ''").run();
        }
        if (!leadColNames.includes('is_special_winner')) {
            await db.prepare('ALTER TABLE leads ADD COLUMN is_special_winner INTEGER DEFAULT 0').run();
        }
        if (!leadColNames.includes('product_id')) {
            await db.prepare('ALTER TABLE leads ADD COLUMN product_id INTEGER DEFAULT NULL').run();
        }
        if (!leadColNames.includes('product_key')) {
            await db.prepare("ALTER TABLE leads ADD COLUMN product_key TEXT DEFAULT ''").run();
        }
        if (!leadColNames.includes('assigned_bill_no')) {
            await db.prepare("ALTER TABLE leads ADD COLUMN assigned_bill_no TEXT DEFAULT ''").run();
        }
        if (!leadColNames.includes('assigned_mobile')) {
            await db.prepare("ALTER TABLE leads ADD COLUMN assigned_mobile TEXT DEFAULT ''").run();
        }
        if (!leadColNames.includes('winner_status')) {
            await db.prepare("ALTER TABLE leads ADD COLUMN winner_status TEXT DEFAULT 'Won'").run();
        }

        await db.prepare(`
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
            )
        `).run();

        const swCols = await db.prepare('PRAGMA table_info(special_winner)').all();
        const swColNames = (swCols.results || []).map(c => c.name);
        if (!swColNames.includes('bill_no')) {
            await db.prepare("ALTER TABLE special_winner ADD COLUMN bill_no TEXT DEFAULT ''").run();
        }
        if (!swColNames.includes('bill_no_normalized')) {
            await db.prepare("ALTER TABLE special_winner ADD COLUMN bill_no_normalized TEXT DEFAULT ''").run();
        }

        await db.prepare('CREATE INDEX IF NOT EXISTS idx_special_winner_active ON special_winner(is_active, mobile)').run();
        await db.prepare('CREATE INDEX IF NOT EXISTS idx_special_winner_bill_active ON special_winner(is_active, bill_no_normalized)').run();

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
            )
        `).run();

        const prodCols = await db.prepare('PRAGMA table_info(products)').all();
        const prodColNames = (prodCols.results || []).map(c => c.name);
        if (!prodColNames.includes('image_url')) {
            await db.prepare("ALTER TABLE products ADD COLUMN image_url TEXT DEFAULT ''").run();
        }
        if (!prodColNames.includes('accent_color')) {
            await db.prepare("ALTER TABLE products ADD COLUMN accent_color TEXT DEFAULT ''").run();
        }
        if (!prodColNames.includes('glow_color')) {
            await db.prepare("ALTER TABLE products ADD COLUMN glow_color TEXT DEFAULT ''").run();
        }
        if (!prodColNames.includes('icon')) {
            await db.prepare("ALTER TABLE products ADD COLUMN icon TEXT DEFAULT 'gift'").run();
        }
        if (!prodColNames.includes('assigned_bill_no')) {
            await db.prepare("ALTER TABLE products ADD COLUMN assigned_bill_no TEXT DEFAULT ''").run();
        }
        if (!prodColNames.includes('assigned_bill_no_normalized')) {
            await db.prepare("ALTER TABLE products ADD COLUMN assigned_bill_no_normalized TEXT DEFAULT ''").run();
        }

        await db.prepare('CREATE INDEX IF NOT EXISTS idx_products_assigned_bill ON products(assigned_bill_no_normalized, is_enabled, quantity)').run();
        await db.prepare('CREATE INDEX IF NOT EXISTS idx_products_assigned_mobile ON products(assigned_mobile, is_enabled, quantity)').run();

        await db.prepare(`
            CREATE TABLE IF NOT EXISTS used_bill_numbers (
                bill_no_normalized TEXT PRIMARY KEY,
                bill_no TEXT NOT NULL,
                lead_id INTEGER DEFAULT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `).run();

        await db.prepare(`
            CREATE TABLE IF NOT EXISTS app_settings (
                setting_key TEXT PRIMARY KEY,
                setting_value TEXT NOT NULL
            )
        `).run();

        // Safe migration of existing historical leads to normalized Bill Number tracking (preserves all records)
        await db.prepare(`
            UPDATE leads
            SET bill_no_normalized = UPPER(TRIM(bill_no))
            WHERE (bill_no_normalized IS NULL OR bill_no_normalized = '')
              AND bill_no IS NOT NULL
              AND TRIM(bill_no) != ''
        `).run();

        await db.prepare('CREATE INDEX IF NOT EXISTS idx_leads_mobile ON leads(mobile)').run();
        await db.prepare('CREATE INDEX IF NOT EXISTS idx_leads_bill_norm ON leads(bill_no_normalized)').run();

        await db.prepare(`
            INSERT OR IGNORE INTO used_bill_numbers (bill_no_normalized, bill_no, lead_id, created_at)
            SELECT bill_no_normalized, TRIM(bill_no), MIN(id), MIN(created_at)
            FROM leads
            WHERE bill_no_normalized IS NOT NULL AND bill_no_normalized != ''
            GROUP BY bill_no_normalized
        `).run();

        // Create partial UNIQUE index on leads if existing non-empty bill numbers have no historical duplicates
        try {
            await db.prepare(`
                CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_bill_no_unique
                ON leads(bill_no_normalized)
                WHERE bill_no_normalized IS NOT NULL AND bill_no_normalized != ''
            `).run();
        } catch (idxErr) {
            // Legacy historical duplicates stay preserved; used_bill_numbers PRIMARY KEY still blocks new duplicates atomically
            console.warn('Partial unique index notice (preserved legacy rows):', idxErr.message);
        }

        // Seed initial 8 products ONLY on initial setup (never re-add after deliberate deletions)
        const seededSetting = await db.prepare(
            "SELECT setting_value FROM app_settings WHERE setting_key = 'products_seeded' LIMIT 1"
        ).first();
        const countRow = await db.prepare('SELECT COUNT(*) AS cnt FROM products').first();
        const existingCount = countRow ? Number(countRow.cnt) : 0;

        if (!seededSetting && existingCount === 0) {
            for (const p of DEFAULT_PRODUCTS) {
                await db.prepare(`
                    INSERT OR IGNORE INTO products (
                        product_key, name, short_name, category, tier, badge, value_text, description,
                        image_url, accent_color, glow_color, icon,
                        weight, quantity, assigned_mobile, is_enabled, is_frontend_wheel, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 1, ?, datetime('now', '+5 hours', '+30 minutes'), datetime('now', '+5 hours', '+30 minutes'))
                `).bind(
                    p.product_key,
                    p.name,
                    p.short_name,
                    p.category,
                    p.tier,
                    p.badge,
                    p.value_text,
                    p.description,
                    p.image_url,
                    p.accent_color,
                    p.glow_color,
                    p.icon,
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

        if (!seededSetting) {
            await db.prepare(
                "INSERT OR IGNORE INTO app_settings (setting_key, setting_value) VALUES ('products_seeded', '1')"
            ).run();
        }

        // Backfill image_url & styling on existing products from migration without overwriting custom edits
        for (const p of DEFAULT_PRODUCTS) {
            await db.prepare(`
                UPDATE products
                SET image_url = CASE WHEN image_url IS NULL OR image_url = '' THEN ? ELSE image_url END,
                    accent_color = CASE WHEN accent_color IS NULL OR accent_color = '' THEN ? ELSE accent_color END,
                    glow_color = CASE WHEN glow_color IS NULL OR glow_color = '' THEN ? ELSE glow_color END,
                    icon = CASE WHEN icon IS NULL OR icon = '' THEN ? ELSE icon END,
                    is_frontend_wheel = 1
                WHERE product_key = ?
            `).bind(p.image_url, p.accent_color, p.glow_color, p.icon, p.product_key).run();
        }

        await db.prepare(`
            UPDATE products
            SET image_url = ?,
                is_frontend_wheel = 1
            WHERE image_url IS NULL OR image_url = ''
        `).bind(DEFAULT_PLACEHOLDER_IMAGE).run();

        // Backfill leads.product_id cleanly using matching product_key where available
        await db.prepare(`
            UPDATE leads
            SET product_id = (SELECT p.id FROM products p WHERE p.product_key = leads.product_key LIMIT 1)
            WHERE product_id IS NULL AND product_key IS NOT NULL AND product_key != ''
        `).run();

        // One-time repair for any previously fetched irrelevant/automotive external images (e.g. "Dodge Charger" on "Charger")
        const imageAudit = await db.prepare(
            "SELECT setting_value FROM app_settings WHERE setting_key = 'image_audit_v2' LIMIT 1"
        ).first();
        if (!imageAudit) {
            const { results: customRows } = await db.prepare(
                "SELECT id, product_key, name, category, image_url FROM products"
            ).all();
            for (const row of (customRows || [])) {
                const imgUrl = String(row.image_url || '');
                const isExternal = /^https?:\/\//i.test(imgUrl);
                const matchesCatalog = EQUIPMENT_IMAGE_CATALOG.some(c => c.pattern.test(String(row.name || '')));
                const looksIrrelevant = isExternal && (IRRELEVANT_IMAGE_PATTERN.test(imgUrl) || matchesCatalog);
                if (looksIrrelevant) {
                    const repaired = await resolveAutoProductImage(db, row.name, row.category || '', row.id);
                    await db.prepare(`
                        UPDATE products
                        SET image_url = ?, updated_at = datetime('now', '+5 hours', '+30 minutes')
                        WHERE id = ?
                    `).bind(repaired.imageUrl, row.id).run();
                }
            }
            await db.prepare(
                "INSERT OR IGNORE INTO app_settings (setting_key, setting_value) VALUES ('image_audit_v2', '1')"
            ).run();
        }

        schemaChecked = true;
    } catch (e) {
        console.warn('Schema check notice:', e);
    }
}

async function syncSpecialWinnerRecord(db, productKey, productName, billNo, billNoNormalized) {
    await db.prepare(`
        UPDATE special_winner
        SET is_active = 0,
            status = CASE WHEN status = 'Pending' THEN 'Removed' ELSE status END
        WHERE is_active = 1 AND prize_id = ?
    `).bind(productKey).run();

    if (billNo && billNoNormalized) {
        await db.prepare(`
            INSERT INTO special_winner (mobile, bill_no, bill_no_normalized, prize_id, prize_name, status, configured_at, is_active)
            VALUES ('', ?, ?, ?, ?, 'Pending', datetime('now', '+5 hours', '+30 minutes'), 1)
        `).bind(billNo, billNoNormalized, productKey, productName).run();
    }
}

async function checkBillNumberUsed(db, billNoNormalized) {
    const claimed = await db.prepare(
        'SELECT bill_no_normalized FROM used_bill_numbers WHERE bill_no_normalized = ? LIMIT 1'
    ).bind(billNoNormalized).first();
    if (claimed) return true;

    const existingLead = await db.prepare(
        'SELECT id FROM leads WHERE bill_no_normalized = ? OR UPPER(TRIM(bill_no)) = ? LIMIT 1'
    ).bind(billNoNormalized, billNoNormalized).first();
    return Boolean(existingLead);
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
                        'Cache-Control': 'no-store',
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
            // PUBLIC: GET /api/products (Active synchronized Spin product list)
            // Returns enabled products with auto-assigned image URL and DB ID.
            // Never exposes assigned_mobile to public clients.
            // ----------------------------------------------------------------
            if (path === '/api/products' && request.method === 'GET') {
                const { results } = await env.DB.prepare(`
                    SELECT id, product_key AS productKey, name, short_name AS shortName,
                           category, tier, badge, value_text AS valueText, description,
                           image_url AS imageUrl, accent_color AS accentColor,
                           glow_color AS glowColor, icon, weight, quantity
                    FROM products
                    WHERE is_enabled = 1
                    ORDER BY id ASC
                `).all();

                const products = (results || []).map((row, idx) => {
                    const fallbackStyle = getStylingForProduct(row.tier, row.id || idx);
                    return {
                        id: row.productKey,
                        dbId: row.id,
                        productKey: row.productKey,
                        name: row.name,
                        shortName: row.shortName,
                        category: row.category || 'Special Gift',
                        tier: row.tier || 'reward',
                        badge: row.badge || 'Assured Gift',
                        value: row.valueText || '',
                        description: row.description || `Congratulations! You have won ${row.name}!`,
                        image: row.imageUrl || DEFAULT_PLACEHOLDER_IMAGE,
                        accentColor: row.accentColor || fallbackStyle.accentColor,
                        glowColor: row.glowColor || fallbackStyle.glowColor,
                        icon: row.icon || fallbackStyle.icon,
                        isWinner: true,
                        weight: Number(row.weight) || 10,
                        inStock: Number(row.quantity) > 0,
                        congratulationText: `You have won ${row.name}!`
                    };
                });

                return jsonResponse({ success: true, products });
            }

            // ----------------------------------------------------------------
            // PUBLIC: GET or POST /api/check-bill (Validate Bill Number uniqueness)
            // ----------------------------------------------------------------
            if (path === '/api/check-bill' && (request.method === 'GET' || request.method === 'POST')) {
                let rawBill = url.searchParams.get('billNo') || '';
                if (request.method === 'POST') {
                    const body = await request.json();
                    rawBill = body.billNo || '';
                }
                const billNoNormalized = normalizeBillNo(rawBill);
                if (!billNoNormalized) {
                    return jsonResponse({
                        success: false,
                        available: false,
                        error: 'Valid Bill Number is required.'
                    }, 400);
                }

                const used = await checkBillNumberUsed(env.DB, billNoNormalized);
                if (used) {
                    return jsonResponse({
                        success: true,
                        available: false,
                        billAlreadyUsed: true,
                        message: 'This Bill Number has already been used for the Spin.'
                    });
                }

                return jsonResponse({
                    success: true,
                    available: true,
                    billAlreadyUsed: false
                });
            }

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
                    SELECT id, id AS dbId, product_key AS productKey, name, short_name AS shortName,
                           category, tier, badge, value_text AS valueText, description,
                           image_url AS imageUrl, accent_color AS accentColor,
                           glow_color AS glowColor, icon,
                           weight, quantity,
                           assigned_bill_no AS assignedBillNo,
                           assigned_mobile AS assignedMobile,
                           is_enabled AS isEnabled, is_frontend_wheel AS isFrontendWheel,
                           created_at AS createdAt, updated_at AS updatedAt
                    FROM products
                    ORDER BY id ASC
                `).all();

                return jsonResponse({
                    success: true,
                    products: results || []
                });
            }

            // ----------------------------------------------------------------
            // ADMIN: POST /api/admin/products (Add product & auto-assign image + sync to Spin)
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
                const description = String(body.description || `Congratulations! You have won ${name}!`).trim();
                const weight = Math.max(1, parseInt(body.weight, 10) || 10);
                const quantity = Math.max(0, parseInt(body.quantity, 10) || 0);
                const isEnabled = body.isEnabled === false || body.isEnabled === 0 ? 0 : 1;

                const assignedBillNo = String(body.assignedBillNo || '').trim().replace(/\s+/g, ' ');
                const assignedBillNorm = assignedBillNo ? normalizeBillNo(assignedBillNo) : '';

                if (!name || name.length < 2) {
                    return jsonResponse({ success: false, error: 'Product name must be at least 2 characters.' }, 400);
                }

                // Prevent duplicate existing product additions
                const duplicateProduct = await env.DB.prepare(
                    'SELECT id, product_key, name FROM products WHERE LOWER(TRIM(name)) = LOWER(?) LIMIT 1'
                ).bind(name).first();
                if (duplicateProduct) {
                    return jsonResponse({
                        success: false,
                        duplicateProduct: true,
                        error: `Product "${duplicateProduct.name}" already exists in Spin inventory.`
                    }, 409);
                }

                const productKey = slugifyProductKey(name);
                const countInfo = await env.DB.prepare('SELECT COUNT(*) AS cnt FROM products').first();
                const style = getStylingForProduct(tier, (countInfo ? Number(countInfo.cnt) : 0) + 1);

                // Automatic product image integration (admin does NOT need to provide image URL)
                const autoImage = body.skipAutoImageFetch
                    ? { imageUrl: DEFAULT_PLACEHOLDER_IMAGE, source: 'placeholder' }
                    : await resolveAutoProductImage(env.DB, name, category);

                const insertRes = await env.DB.prepare(`
                    INSERT INTO products (
                        product_key, name, short_name, category, tier, badge, value_text, description,
                        image_url, accent_color, glow_color, icon,
                        weight, quantity, assigned_bill_no, assigned_bill_no_normalized, assigned_mobile, is_enabled, is_frontend_wheel, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, 1, datetime('now', '+5 hours', '+30 minutes'), datetime('now', '+5 hours', '+30 minutes'))
                `).bind(
                    productKey, name, shortName, category, tier, badge, valueText, description,
                    autoImage.imageUrl, style.accentColor, style.glowColor, style.icon,
                    weight, quantity, assignedBillNo, assignedBillNorm, isEnabled
                ).run();

                const dbId = insertRes.meta?.last_row_id || null;

                if (assignedBillNo && assignedBillNorm) {
                    await syncSpecialWinnerRecord(env.DB, productKey, shortName || name, assignedBillNo, assignedBillNorm);
                }

                return jsonResponse({
                    success: true,
                    id: dbId,
                    dbId: dbId,
                    productKey,
                    imageUrl: autoImage.imageUrl,
                    imageSource: autoImage.source,
                    message: `Product "${name}" added and synchronized to Spin with auto-assigned image.`
                }, 201);
            }

            // ----------------------------------------------------------------
            // ADMIN: PUT / PATCH /api/admin/products (Update product details, quantity, mobile, status)
            // ----------------------------------------------------------------
            if ((path === '/api/admin/products' || path === '/api/admin/products/update') && (request.method === 'PUT' || request.method === 'PATCH' || (path === '/api/admin/products/update' && request.method === 'POST'))) {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                const body = await request.json();
                const productKey = String(body.productKey || '').trim();
                const productId = body.id !== undefined ? parseInt(body.id, 10) : (body.dbId !== undefined ? parseInt(body.dbId, 10) : null);
                if (!productKey && !productId) {
                    return jsonResponse({ success: false, error: 'productKey or id is required.' }, 400);
                }

                const existing = productId
                    ? await env.DB.prepare('SELECT * FROM products WHERE id = ? LIMIT 1').bind(productId).first()
                    : await env.DB.prepare('SELECT * FROM products WHERE product_key = ? LIMIT 1').bind(productKey).first();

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

                if (!name || name.length < 2) {
                    return jsonResponse({ success: false, error: 'Product name must be at least 2 characters.' }, 400);
                }

                // Prevent renaming into an existing duplicate product name
                if (name.toLowerCase() !== String(existing.name).toLowerCase()) {
                    const conflict = await env.DB.prepare(
                        'SELECT id FROM products WHERE LOWER(TRIM(name)) = LOWER(?) AND id != ? LIMIT 1'
                    ).bind(name, existing.id).first();
                    if (conflict) {
                        return jsonResponse({ success: false, error: `Product "${name}" already exists.` }, 409);
                    }
                }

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

                let assignedBillNo = existing.assigned_bill_no || '';
                let assignedBillNorm = existing.assigned_bill_no_normalized || '';
                let assignedMobile = existing.assigned_mobile || '';
                let billChanged = false;
                if (body.assignedBillNo !== undefined) {
                    const trimmedBill = String(body.assignedBillNo || '').trim().replace(/\s+/g, ' ');
                    if (!trimmedBill) {
                        billChanged = assignedBillNo !== '' || assignedMobile !== '';
                        assignedBillNo = '';
                        assignedBillNorm = '';
                        assignedMobile = '';
                    } else {
                        const norm = normalizeBillNo(trimmedBill);
                        billChanged = assignedBillNorm !== norm || assignedBillNo !== trimmedBill;
                        assignedBillNo = trimmedBill;
                        assignedBillNorm = norm;
                        assignedMobile = '';
                    }
                }

                let imageUrl = existing.image_url || DEFAULT_PLACEHOLDER_IMAGE;
                if (body.refreshImage || (name.toLowerCase() !== String(existing.name).toLowerCase() && imageUrl === DEFAULT_PLACEHOLDER_IMAGE)) {
                    const resolved = await resolveAutoProductImage(env.DB, name, category, existing.id);
                    imageUrl = resolved.imageUrl;
                }

                await env.DB.prepare(`
                    UPDATE products
                    SET name = ?, short_name = ?, category = ?, tier = ?, badge = ?, value_text = ?,
                        description = ?, image_url = ?, weight = ?, quantity = ?,
                        assigned_bill_no = ?, assigned_bill_no_normalized = ?, assigned_mobile = ?, is_enabled = ?,
                        updated_at = datetime('now', '+5 hours', '+30 minutes')
                    WHERE id = ?
                `).bind(
                    name, shortName, category, tier, badge, valueText,
                    description, imageUrl, weight, quantity,
                    assignedBillNo, assignedBillNorm, assignedMobile, isEnabled,
                    existing.id
                ).run();

                if (billChanged) {
                    await syncSpecialWinnerRecord(
                        env.DB,
                        existing.product_key,
                        existing.product_key === 'grand_prize' ? 'iPhone 16 Pro' : (shortName || name),
                        assignedBillNo,
                        assignedBillNorm
                    );
                }

                return jsonResponse({
                    success: true,
                    id: existing.id,
                    dbId: existing.id,
                    productKey: existing.product_key,
                    imageUrl,
                    quantity,
                    assignedBillNo,
                    isEnabled: Boolean(isEnabled),
                    message: 'Product configuration updated and synchronized with Spin.'
                });
            }

            // ----------------------------------------------------------------
            // ADMIN: DELETE /api/admin/products?key=... (Remove product cleanly without orphans)
            // ----------------------------------------------------------------
            if (path === '/api/admin/products' && request.method === 'DELETE') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                const keyFromQuery = url.searchParams.get('key') || '';
                const idFromQuery = url.searchParams.get('id') || '';
                let key = keyFromQuery.trim();
                let idParam = idFromQuery ? parseInt(idFromQuery, 10) : null;

                if (!key && !idParam) {
                    try {
                        const body = await request.json();
                        key = String(body.productKey || '').trim();
                        if (body.id !== undefined) idParam = parseInt(body.id, 10);
                    } catch (e) {}
                }

                if (!key && !idParam) {
                    return jsonResponse({ success: false, error: 'Product key or id is required.' }, 400);
                }

                const existing = idParam
                    ? await env.DB.prepare('SELECT id, product_key, name FROM products WHERE id = ? LIMIT 1').bind(idParam).first()
                    : await env.DB.prepare('SELECT id, product_key, name FROM products WHERE product_key = ? LIMIT 1').bind(key).first();

                if (!existing) {
                    return jsonResponse({ success: false, error: 'Product not found.' }, 404);
                }

                // Clear product_id reference in historical leads so prize history remains intact with zero orphan FKs
                await env.DB.prepare('UPDATE leads SET product_id = NULL WHERE product_id = ?').bind(existing.id).run();
                await syncSpecialWinnerRecord(env.DB, existing.product_key, '', '', '');
                await env.DB.prepare('DELETE FROM products WHERE id = ?').bind(existing.id).run();

                return jsonResponse({
                    success: true,
                    removedId: existing.id,
                    removedKey: existing.product_key,
                    message: `Product "${existing.name}" removed from inventory and Spin.`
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
                    SELECT id, bill_no AS billNo, mobile, prize_id AS prizeId, prize_name AS prizeName, status,
                           configured_at AS configuredAt, won_at AS wonAt,
                           winner_name AS winnerName, ticket_id AS ticketId, claim_code AS claimCode
                    FROM special_winner
                    WHERE is_active = 1 AND prize_id = 'grand_prize' AND bill_no_normalized != ''
                    ORDER BY id DESC
                    LIMIT 1
                `).first();

                const { results: records } = await env.DB.prepare(`
                    SELECT id, bill_no AS billNo, mobile, prize_id AS prizeId, prize_name AS prizeName, status,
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
            // ADMIN: POST /api/admin/special-winner (Configure iPhone 16 Pro winner by Bill Number)
            // ----------------------------------------------------------------
            if (path === '/api/admin/special-winner' && request.method === 'POST') {
                if (!isAuthorizedAdmin(request, env)) {
                    return jsonResponse({ success: false, error: 'Unauthorized admin access.' }, 401);
                }

                const body = await request.json();
                const billNo = String(body.billNo || '').trim().replace(/\s+/g, ' ');
                const billNoNormalized = normalizeBillNo(billNo);
                if (!billNo || !billNoNormalized) {
                    return jsonResponse({
                        success: false,
                        error: 'Please enter a valid Bill Number (e.g. RSM-1024).'
                    }, 400);
                }

                await syncSpecialWinnerRecord(env.DB, 'grand_prize', 'iPhone 16 Pro', billNo, billNoNormalized);

                await env.DB.prepare(`
                    UPDATE products
                    SET assigned_bill_no = ?,
                        assigned_bill_no_normalized = ?,
                        assigned_mobile = '',
                        updated_at = datetime('now', '+5 hours', '+30 minutes')
                    WHERE product_key = 'grand_prize'
                `).bind(billNo, billNoNormalized).run();

                return jsonResponse({
                    success: true,
                    billNo,
                    message: `iPhone 16 Pro winner set to Bill No ${billNo}.`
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
                    SET assigned_bill_no = '',
                        assigned_bill_no_normalized = '',
                        assigned_mobile = '',
                        updated_at = datetime('now', '+5 hours', '+30 minutes')
                    WHERE product_key = 'grand_prize'
                `).run();

                return jsonResponse({
                    success: true,
                    message: 'Special winner configuration removed.'
                });
            }

            // ----------------------------------------------------------------
            // ADMIN: GET /api/admin/winner-history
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
                           product_id AS productId,
                           product_key AS productKey,
                           prize_won AS productWon,
                           prize_tier AS prizeTier,
                           claim_code AS claimCode,
                           assigned_bill_no AS assignedBillNo,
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
                           bill_no AS assignedBillNo,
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
                        product_id AS productId,
                        product_key AS productKey,
                        prize_won AS prizeWon,
                        prize_tier AS prizeTier,
                        claim_code AS claimCode,
                        assigned_bill_no AS assignedBillNo,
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
            // - Uniqueness enforced atomically on Bill Number (same mobile allowed on different bills!)
            // - Backend-authoritative prize allocation + product-wise mobile matching
            // - Atomic quantity decrement + clean rollback if DB write fails
            // ----------------------------------------------------------------
            if (path === '/api/spin' && request.method === 'POST') {
                const body = await request.json();
                const fullName = String(body.fullName || '').trim();
                const mobile = normalizeMobile(body.mobile);
                const billNo = String(body.billNo || '').trim().replace(/\s+/g, ' ');
                const billNoNormalized = normalizeBillNo(billNo);
                const ticketId = String(body.ticketId || ('RSM-' + Math.floor(100000 + Math.random() * 900000))).trim();
                const clientIp = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '';

                if (!fullName || fullName.length < 2) {
                    return jsonResponse({ success: false, error: 'Valid full name is required.' }, 400);
                }
                if (!mobile || mobile.length !== 10) {
                    return jsonResponse({ success: false, error: 'Valid 10-digit mobile number is required.' }, 400);
                }
                if (!billNo || !billNoNormalized) {
                    return jsonResponse({ success: false, error: 'Valid Bill Number is required.' }, 400);
                }

                // 1. Check historical leads table first (in case legacy rows predate used_bill_numbers)
                const alreadyInLeads = await env.DB.prepare(
                    'SELECT id FROM leads WHERE bill_no_normalized = ? OR UPPER(TRIM(bill_no)) = ? LIMIT 1'
                ).bind(billNoNormalized, billNoNormalized).first();

                if (alreadyInLeads) {
                    await env.DB.prepare(`
                        INSERT OR IGNORE INTO used_bill_numbers (bill_no_normalized, bill_no, lead_id, created_at)
                        VALUES (?, ?, ?, datetime('now', '+5 hours', '+30 minutes'))
                    `).bind(billNoNormalized, billNo, alreadyInLeads.id).run();

                    return jsonResponse({
                        success: false,
                        billAlreadyUsed: true,
                        error: 'This Bill Number has already been used for the Spin.'
                    }, 409);
                }

                // 2. Atomic Bill Number lock claim (prevents simultaneous duplicate spins with same Bill No)
                const billClaim = await env.DB.prepare(`
                    INSERT INTO used_bill_numbers (bill_no_normalized, bill_no, created_at)
                    VALUES (?, ?, datetime('now', '+5 hours', '+30 minutes'))
                    ON CONFLICT(bill_no_normalized) DO NOTHING
                `).bind(billNoNormalized, billNo).run();

                if (!billClaim.meta || billClaim.meta.changes !== 1) {
                    return jsonResponse({
                        success: false,
                        billAlreadyUsed: true,
                        error: 'This Bill Number has already been used for the Spin.'
                    }, 409);
                }

                let selectedProduct = null;
                let assignedMatch = false;

                try {
                    // 3. Check product-wise assigned Bill Number (prioritize grand_prize if matched, else first assigned product in stock)
                    const { results: assignedMatches } = await env.DB.prepare(`
                        SELECT * FROM products
                        WHERE is_enabled = 1 AND quantity > 0 AND assigned_bill_no_normalized = ?
                        ORDER BY CASE WHEN product_key = 'grand_prize' THEN 0 ELSE 1 END, id ASC
                    `).bind(billNoNormalized).all();

                    if (assignedMatches && assignedMatches.length > 0) {
                        for (const candidate of assignedMatches) {
                            const dec = await env.DB.prepare(`
                                UPDATE products
                                SET quantity = quantity - 1,
                                    updated_at = datetime('now', '+5 hours', '+30 minutes')
                                WHERE id = ? AND is_enabled = 1 AND quantity > 0
                            `).bind(candidate.id).run();

                            if (dec.meta && dec.meta.changes === 1) {
                                selectedProduct = candidate;
                                assignedMatch = true;
                                break;
                            }
                        }
                    }

                    // Special winner check by Bill Number if active grand_prize row exists in special_winner
                    if (!selectedProduct) {
                        const activeSpecial = await env.DB.prepare(`
                            SELECT id FROM special_winner
                            WHERE is_active = 1 AND prize_id = 'grand_prize' AND bill_no_normalized = ? AND status = 'Pending'
                            ORDER BY id DESC LIMIT 1
                        `).bind(billNoNormalized).first();

                        if (activeSpecial) {
                            const grandProd = await env.DB.prepare(`
                                SELECT * FROM products WHERE product_key = 'grand_prize' AND is_enabled = 1 AND quantity > 0 LIMIT 1
                            `).first();
                            if (grandProd) {
                                const dec = await env.DB.prepare(`
                                    UPDATE products
                                    SET quantity = quantity - 1,
                                        updated_at = datetime('now', '+5 hours', '+30 minutes')
                                    WHERE id = ? AND is_enabled = 1 AND quantity > 0
                                `).bind(grandProd.id).run();
                                if (dec.meta && dec.meta.changes === 1) {
                                    selectedProduct = grandProd;
                                    assignedMatch = true;
                                }
                            }
                        }
                    }

                    // 4. Default weighted random selection (NEVER awards grand_prize, NEVER awards quantity=0, NEVER awards disabled)
                    if (!selectedProduct) {
                        const { results: allEnabled } = await env.DB.prepare(`
                            SELECT * FROM products
                            WHERE is_enabled = 1 AND quantity > 0 AND product_key != 'grand_prize'
                        `).all();

                        let pool = (allEnabled || []).filter(p => !p.assigned_bill_no_normalized || String(p.assigned_bill_no_normalized).trim() === '');
                        if (pool.length === 0) {
                            pool = [...(allEnabled || [])];
                        }

                        while (pool.length > 0 && !selectedProduct) {
                            const candidate = pickWeightedProduct(pool);
                            if (!candidate) break;

                            const dec = await env.DB.prepare(`
                                UPDATE products
                                SET quantity = quantity - 1,
                                    updated_at = datetime('now', '+5 hours', '+30 minutes')
                                WHERE id = ? AND is_enabled = 1 AND quantity > 0
                            `).bind(candidate.id).run();

                            if (dec.meta && dec.meta.changes === 1) {
                                selectedProduct = candidate;
                                break;
                            }
                            pool = pool.filter(p => p.id !== candidate.id);
                        }
                    }

                    if (!selectedProduct) {
                        // Release unclaimed bill lock because no prize could be awarded
                        await env.DB.prepare(
                            'DELETE FROM used_bill_numbers WHERE bill_no_normalized = ? AND lead_id IS NULL'
                        ).bind(billNoNormalized).run();

                        return jsonResponse({
                            success: false,
                            outOfStock: true,
                            error: 'All prizes are currently out of stock. Please contact the RS Mobile Seoni team.'
                        }, 409);
                    }

                    const claimCode = generateClaimCode(selectedProduct.tier);
                    const assignedBillRecorded = assignedMatch ? billNo : '';
                    const winnerStatus = assignedMatch ? 'Assigned Winner' : 'Won';
                    const isSpecialWinner = selectedProduct.product_key === 'grand_prize' ? 1 : (assignedMatch ? 1 : 0);

                    // 5. Record lead in D1
                    const insertLead = await env.DB.prepare(`
                        INSERT INTO leads (
                            full_name, mobile, bill_no, bill_no_normalized, ticket_id, product_id, product_key,
                            prize_won, prize_tier, claim_code, assigned_bill_no, assigned_mobile, winner_status, ip_address, is_special_winner, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, datetime('now', '+5 hours', '+30 minutes'))
                    `).bind(
                        fullName,
                        mobile,
                        billNo,
                        billNoNormalized,
                        ticketId,
                        selectedProduct.id,
                        selectedProduct.product_key,
                        selectedProduct.name,
                        selectedProduct.tier,
                        claimCode,
                        assignedBillRecorded,
                        winnerStatus,
                        clientIp,
                        isSpecialWinner
                    ).run();

                    const leadId = insertLead.meta?.last_row_id || null;

                    await env.DB.prepare(
                        'UPDATE used_bill_numbers SET lead_id = ? WHERE bill_no_normalized = ?'
                    ).bind(leadId, billNoNormalized).run();

                    if (assignedMatch) {
                        await env.DB.prepare(`
                            UPDATE special_winner
                            SET status = 'Won',
                                won_at = datetime('now', '+5 hours', '+30 minutes'),
                                winner_name = ?,
                                mobile = ?,
                                ticket_id = ?,
                                claim_code = ?
                            WHERE is_active = 1 AND prize_id = ? AND bill_no_normalized = ? AND status = 'Pending'
                        `).bind(fullName, mobile, ticketId, claimCode, selectedProduct.product_key, billNoNormalized).run();
                    }

                    const fallbackStyle = getStylingForProduct(selectedProduct.tier, selectedProduct.id);

                    return jsonResponse({
                        success: true,
                        alreadySpun: false,
                        leadId,
                        ticketId,
                        billNo,
                        prizeDbId: selectedProduct.id,
                        prizeId: selectedProduct.product_key,
                        prizeWon: selectedProduct.name,
                        prizeShortName: selectedProduct.short_name,
                        prizeTier: selectedProduct.tier,
                        prizeBadge: selectedProduct.badge,
                        prizeDescription: selectedProduct.description,
                        prizeValue: selectedProduct.value_text,
                        prizeImage: selectedProduct.image_url || DEFAULT_PLACEHOLDER_IMAGE,
                        prizeAccentColor: selectedProduct.accent_color || fallbackStyle.accentColor,
                        prizeGlowColor: selectedProduct.glow_color || fallbackStyle.glowColor,
                        claimCode
                    }, 201);
                } catch (spinErr) {
                    // Compensating rollback if anything threw after lock/decrement
                    if (selectedProduct && selectedProduct.id) {
                        try {
                            await env.DB.prepare('UPDATE products SET quantity = quantity + 1 WHERE id = ?')
                                .bind(selectedProduct.id).run();
                        } catch (e) {}
                    }
                    try {
                        await env.DB.prepare(
                            'DELETE FROM used_bill_numbers WHERE bill_no_normalized = ? AND lead_id IS NULL'
                        ).bind(billNoNormalized).run();
                    } catch (e) {}

                    if (/UNIQUE constraint failed/i.test(spinErr.message || '')) {
                        return jsonResponse({
                            success: false,
                            billAlreadyUsed: true,
                            error: 'This Bill Number has already been used for the Spin.'
                        }, 409);
                    }
                    throw spinErr;
                }
            }

            // ----------------------------------------------------------------
            // PUBLIC: POST /api/lead - Tamper-proof fallback lead recorder (Bill No unique)
            // ----------------------------------------------------------------
            if (path === '/api/lead' && request.method === 'POST') {
                const body = await request.json();
                const fullName = String(body.fullName || '').trim();
                const mobile = normalizeMobile(body.mobile);
                const billNo = String(body.billNo || '').trim().replace(/\s+/g, ' ');
                const billNoNormalized = normalizeBillNo(billNo);
                const ticketId = String(body.ticketId || ('RSM-' + Math.floor(100000 + Math.random() * 900000))).trim();
                const clientIp = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || '';

                if (!mobile || mobile.length !== 10) {
                    return jsonResponse({ success: false, error: 'Valid 10-digit mobile number is required.' }, 400);
                }
                if (!billNo || !billNoNormalized) {
                    return jsonResponse({ success: false, error: 'Valid Bill Number is required.' }, 400);
                }

                const existingLead = await env.DB.prepare(
                    'SELECT id FROM leads WHERE bill_no_normalized = ? OR UPPER(TRIM(bill_no)) = ? LIMIT 1'
                ).bind(billNoNormalized, billNoNormalized).first();

                if (existingLead) {
                    return jsonResponse({
                        success: false,
                        billAlreadyUsed: true,
                        error: 'This Bill Number has already been used for the Spin.'
                    }, 409);
                }

                const claim = await env.DB.prepare(`
                    INSERT INTO used_bill_numbers (bill_no_normalized, bill_no, created_at)
                    VALUES (?, ?, datetime('now', '+5 hours', '+30 minutes'))
                    ON CONFLICT(bill_no_normalized) DO NOTHING
                `).bind(billNoNormalized, billNo).run();

                if (!claim.meta || claim.meta.changes !== 1) {
                    return jsonResponse({
                        success: false,
                        billAlreadyUsed: true,
                        error: 'This Bill Number has already been used for the Spin.'
                    }, 409);
                }

                let chosen = null;
                let assignedMatch = false;

                try {
                    const assignedProd = await env.DB.prepare(`
                        SELECT * FROM products
                        WHERE is_enabled = 1 AND quantity > 0 AND assigned_bill_no_normalized = ?
                        ORDER BY CASE WHEN product_key = 'grand_prize' THEN 0 ELSE 1 END, id ASC LIMIT 1
                    `).bind(billNoNormalized).first();

                    if (assignedProd) {
                        const dec = await env.DB.prepare(`
                            UPDATE products SET quantity = quantity - 1, updated_at = datetime('now', '+5 hours', '+30 minutes')
                            WHERE id = ? AND is_enabled = 1 AND quantity > 0
                        `).bind(assignedProd.id).run();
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
                        let pool = (available || []).filter(p => !p.assigned_bill_no_normalized);
                        if (pool.length === 0) pool = [...(available || [])];

                        while (pool.length > 0 && !chosen) {
                            const cand = pickWeightedProduct(pool);
                            if (!cand) break;
                            const dec = await env.DB.prepare(`
                                UPDATE products SET quantity = quantity - 1, updated_at = datetime('now', '+5 hours', '+30 minutes')
                                WHERE id = ? AND is_enabled = 1 AND quantity > 0
                            `).bind(cand.id).run();
                            if (dec.meta && dec.meta.changes === 1) {
                                chosen = cand;
                                break;
                            }
                            pool = pool.filter(p => p.id !== cand.id);
                        }
                    }

                    if (!chosen) {
                        await env.DB.prepare(
                            'DELETE FROM used_bill_numbers WHERE bill_no_normalized = ? AND lead_id IS NULL'
                        ).bind(billNoNormalized).run();
                        return jsonResponse({ success: false, outOfStock: true, error: 'All prizes are out of stock.' }, 409);
                    }

                    const claimCode = generateClaimCode(chosen.tier);
                    const result = await env.DB.prepare(`
                        INSERT INTO leads (
                            full_name, mobile, bill_no, bill_no_normalized, ticket_id, product_id, product_key,
                            prize_won, prize_tier, claim_code, assigned_bill_no, assigned_mobile, winner_status, ip_address, is_special_winner, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, datetime('now', '+5 hours', '+30 minutes'))
                    `).bind(
                        fullName || 'Participant',
                        mobile,
                        billNo,
                        billNoNormalized,
                        ticketId,
                        chosen.id,
                        chosen.product_key,
                        chosen.name,
                        chosen.tier,
                        claimCode,
                        assignedMatch ? billNo : '',
                        assignedMatch ? 'Assigned Winner' : 'Won',
                        clientIp,
                        assignedMatch ? 1 : 0
                    ).run();

                    const leadId = result.meta?.last_row_id || null;
                    await env.DB.prepare(
                        'UPDATE used_bill_numbers SET lead_id = ? WHERE bill_no_normalized = ?'
                    ).bind(leadId, billNoNormalized).run();

                    if (assignedMatch) {
                        await env.DB.prepare(`
                            UPDATE special_winner
                            SET status = 'Won',
                                won_at = datetime('now', '+5 hours', '+30 minutes'),
                                winner_name = ?,
                                mobile = ?,
                                ticket_id = ?,
                                claim_code = ?
                            WHERE is_active = 1 AND prize_id = ? AND bill_no_normalized = ? AND status = 'Pending'
                        `).bind(fullName, mobile, ticketId, claimCode, chosen.product_key, billNoNormalized).run();
                    }

                    return jsonResponse({
                        success: true,
                        leadId,
                        message: 'Spin lead recorded successfully into Cloudflare D1!'
                    }, 201);
                } catch (leadErr) {
                    if (chosen && chosen.id) {
                        try {
                            await env.DB.prepare('UPDATE products SET quantity = quantity + 1 WHERE id = ?')
                                .bind(chosen.id).run();
                        } catch (e) {}
                    }
                    try {
                        await env.DB.prepare(
                            'DELETE FROM used_bill_numbers WHERE bill_no_normalized = ? AND lead_id IS NULL'
                        ).bind(billNoNormalized).run();
                    } catch (e) {}
                    throw leadErr;
                }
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
                        product_id AS productId,
                        product_key AS productKey,
                        prize_won AS prizeWon,
                        prize_tier AS prizeTier,
                        claim_code AS claimCode,
                        assigned_bill_no AS assignedBillNo,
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
