/**
 * FUTURISTIC INTERACTIVE PRIZE WHEEL ENGINE
 * Completely original circular canvas-driven prize mechanism.
 * Features realistic rotational physics, dynamic lighting, peg deflection,
 * and audio tick synchronization.
 */

class LuckyWheel {
    constructor(canvasId, options = {}) {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) return;
        this.ctx = this.canvas.getContext('2d');
        
        this.prizes = Array.isArray(options.prizes) && options.prizes.length > 0 ? options.prizes : PRIZE_CONFIG;
        this.numSegments = Math.max(1, this.prizes.length);
        this.segmentAngle = (Math.PI * 2) / this.numSegments;

        this.currentAngle = 0; // In radians
        this.isSpinning = false;
        this.spinDuration = 4200; // ms (approx 4.2 seconds for perfect suspense)
        this.startTime = null;
        this.startAngle = 0;
        this.targetAngle = 0;
        this.selectedPrize = null;

        // Peg collision detection for audio & pointer bounce
        this.lastPegIndex = -1;
        this.pointerBounce = 0; // Deflection in radians

        this.onSpinStart = options.onSpinStart || (() => {});
        this.onSpinComplete = options.onSpinComplete || (() => {});

        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.initCanvasSize();

        // Preload prize actual product images with placeholder fallback
        this.prizeImages = {};
        this.preloadPrizeImages();

        window.addEventListener('resize', () => {
            this.initCanvasSize();
            this.draw();
        });

        // Initial draw
        this.draw();
    }

    initCanvasSize() {
        const rect = this.canvas.getBoundingClientRect();
        const maxMobile = Math.max(260, Math.min(window.innerWidth - 32, 420));
        const size = Math.min(rect.width || 560, window.innerWidth > 768 ? 560 : maxMobile);
        this.canvas.width = size * this.dpr;
        this.canvas.height = size * this.dpr;
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.scale(this.dpr, this.dpr);
        this.radius = size / 2;
        this.centerX = size / 2;
        this.centerY = size / 2;
    }

    /**
     * Weighted random selection based on PRIZE_CONFIG weights.
     * Grand Prize (iPhone 16 Pro) can only be awarded via server-side forcedPrizeId.
     */
    selectRandomPrize(forcedPrizeId = null) {
        if (forcedPrizeId) {
            const forced = this.prizes.find(p => p.id === forcedPrizeId);
            if (forced) return forced;
        }

        const eligiblePrizes = this.prizes.filter(p => p.id !== 'grand_prize');
        const pool = eligiblePrizes.length > 0 ? eligiblePrizes : this.prizes;
        const totalWeight = pool.reduce((sum, p) => sum + (p.weight || 10), 0);
        let randomNum = Math.random() * totalWeight;

        for (let i = 0; i < pool.length; i++) {
            if (randomNum < pool[i].weight) {
                return pool[i];
            }
            randomNum -= pool[i].weight;
        }
        return pool[0];
    }

    preloadPrizeImages() {
        const placeholder = (typeof CAMPAIGN_CONFIG !== 'undefined' && CAMPAIGN_CONFIG.defaultPlaceholderImage)
            || 'assets/images/prizes/prize_placeholder.svg';

        this.prizes.forEach(prize => {
            const imgSrc = prize.image || placeholder;
            const existing = this.prizeImages[prize.id];
            if (existing && existing.getAttribute('data-orig-src') === imgSrc) {
                return;
            }
            const img = new Image();
            img.setAttribute('data-orig-src', imgSrc);
            img.onload = () => {
                this.draw();
            };
            img.onerror = () => {
                if (!img._fallbackApplied) {
                    img._fallbackApplied = true;
                    img.src = placeholder;
                }
            };
            img.src = imgSrc;
            this.prizeImages[prize.id] = img;
        });
    }

    /**
     * Synchronize the Spin wheel slices dynamically when backend products change.
     */
    setPrizes(prizes) {
        if (!Array.isArray(prizes) || prizes.length === 0) return;
        this.prizes = prizes;
        this.numSegments = Math.max(1, this.prizes.length);
        this.segmentAngle = (Math.PI * 2) / this.numSegments;
        this.preloadPrizeImages();
        if (!this.isSpinning) {
            this.draw();
        }
    }

    /**
     * Trigger spin toward chosen prize.
     * Matches by product_key (id) or database id (dbId).
     */
    spin(forcedPrizeId = null, customPrizeOverride = null) {
        if (this.isSpinning) return;

        this.isSpinning = true;
        let winningIndex = forcedPrizeId
            ? this.prizes.findIndex(p => p.id === forcedPrizeId || (p.dbId !== undefined && String(p.dbId) === String(forcedPrizeId)))
            : -1;

        if (winningIndex !== -1) {
            this.selectedPrize = this.prizes[winningIndex];
        } else if (customPrizeOverride) {
            const tierMatchIndex = this.prizes.findIndex(p => p.id !== 'grand_prize' && p.tier === customPrizeOverride.tier);
            winningIndex = tierMatchIndex !== -1 ? tierMatchIndex : this.prizes.findIndex(p => p.id !== 'grand_prize');
            if (winningIndex < 0) winningIndex = 0;
            this.selectedPrize = customPrizeOverride;
        } else {
            this.selectedPrize = this.selectRandomPrize(null);
            winningIndex = this.prizes.findIndex(p => p.id === this.selectedPrize.id);
        }

        if (window.soundEngine) {
            window.soundEngine.startSpinHum();
        }
        this.onSpinStart(this.selectedPrize);

        // Indicator is at top (270 degrees or -PI/2 radians).
        // Each segment index i spans from [i * segmentAngle, (i + 1) * segmentAngle].
        // To land at index i, pointer (-PI/2) must point to center of segment i:
        // Angle at pointer = -PI/2.
        // We want: (wheelAngle + segmentCenter) % 2PI = 3PI/2.
        // Add random jitter within 70% of segment width to avoid landing on lines.
        const segmentCenter = (winningIndex + 0.5) * this.segmentAngle;
        const jitter = (Math.random() - 0.5) * (this.segmentAngle * 0.65);
        const desiredFinalAngle = (3 * Math.PI / 2) - segmentCenter + jitter;

        // Ensure 5 to 7 full revolutions for exciting suspense
        const fullSpins = 5 + Math.floor(Math.random() * 2);
        const currentMod = this.currentAngle % (Math.PI * 2);
        let angleDelta = (desiredFinalAngle - currentMod);
        while (angleDelta < 0) {
            angleDelta += Math.PI * 2;
        }

        this.startAngle = this.currentAngle;
        this.targetAngle = this.currentAngle + (fullSpins * Math.PI * 2) + angleDelta;
        this.startTime = performance.now();

        this.animate(this.startTime);
    }

    /**
     * Easing function: Custom cubic-bezier acceleration & long suspenseful deceleration
     */
    easeOutCubicSuspense(t) {
        // t from 0 to 1
        // Smooth start, long gradual deceleration curve for dramatic suspense
        return 1 - Math.pow(1 - t, 3.8);
    }

    animate(now) {
        const elapsed = now - this.startTime;
        const progress = Math.min(elapsed / this.spinDuration, 1);
        const easedProgress = this.easeOutCubicSuspense(progress);

        this.currentAngle = this.startAngle + (this.targetAngle - this.startAngle) * easedProgress;

        // Peg hit detection for tick sound
        // Pegs are at segment boundaries
        const totalPegs = this.numSegments * 2; // 2 pegs per segment for rich tactile ticks
        const pegStep = (Math.PI * 2) / totalPegs;
        const normalizedAngle = (this.currentAngle + Math.PI / 2) % (Math.PI * 2);
        const currentPeg = Math.floor(normalizedAngle / pegStep);

        if (currentPeg !== this.lastPegIndex) {
            this.lastPegIndex = currentPeg;
            // Velocity ratio for tick pitch/volume
            const speedRatio = Math.max(0.1, 1 - progress);
            if (window.soundEngine) {
                window.soundEngine.playWheelTick(speedRatio);
            }
            // Pointer vibration bounce
            this.pointerBounce = 0.22 * speedRatio;
        }

        // Pointer bounce decays smoothly
        this.pointerBounce *= 0.82;

        this.draw();

        if (progress < 1) {
            requestAnimationFrame((time) => this.animate(time));
        } else {
            this.isSpinning = false;
            this.currentAngle = this.targetAngle;
            if (window.soundEngine) {
                window.soundEngine.stopSpinHum();
            }
            this.draw();
            setTimeout(() => {
                this.onSpinComplete(this.selectedPrize);
            }, 350);
        }
    }

    draw() {
        if (!this.ctx) return;
        const ctx = this.ctx;
        const cx = this.centerX;
        const cy = this.centerY;
        const r = this.radius - 14;

        ctx.clearRect(0, 0, cx * 2, cy * 2);

        ctx.save();
        ctx.translate(cx, cy);

        // 1. Ambient Outer Glow Ring
        const ambientGlow = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r + 12);
        ambientGlow.addColorStop(0, 'rgba(0, 242, 254, 0)');
        ambientGlow.addColorStop(0.85, 'rgba(121, 40, 202, 0.15)');
        ambientGlow.addColorStop(1, 'rgba(255, 184, 0, 0.2)');
        ctx.fillStyle = ambientGlow;
        ctx.beginPath();
        ctx.arc(0, 0, r + 12, 0, Math.PI * 2);
        ctx.fill();

        // 2. Outer Rim Chassis
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fillStyle = '#0B0F19';
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#1F293D';
        ctx.stroke();

        // 3. Draw Rotated Wheel Body
        ctx.save();
        ctx.rotate(this.currentAngle);

        const scaleRatio = r / 266;
        const innerRadius = Math.round(74 * scaleRatio); // Scaled center hub radius

        for (let i = 0; i < this.numSegments; i++) {
            const startAng = i * this.segmentAngle;
            const endAng = startAng + this.segmentAngle;
            const prize = this.prizes[i];

            // Segment Wedge
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, r - 4, startAng, endAng);
            ctx.closePath();

            // Distinct luxury gradients per tier
            const segGrad = ctx.createRadialGradient(0, 0, innerRadius, 0, 0, r);
            if (prize.tier === 'grand') {
                segGrad.addColorStop(0, '#2D1B00');
                segGrad.addColorStop(0.5, '#482B00');
                segGrad.addColorStop(1, '#784600');
            } else if (prize.tier === 'premium') {
                segGrad.addColorStop(0, '#001D2E');
                segGrad.addColorStop(0.6, '#00334E');
                segGrad.addColorStop(1, '#00547A');
            } else if (prize.tier === 'special') {
                segGrad.addColorStop(0, '#1E0B36');
                segGrad.addColorStop(0.6, '#2E1153');
                segGrad.addColorStop(1, '#4A1580');
            } else if (prize.tier === 'surprise') {
                segGrad.addColorStop(0, '#052319');
                segGrad.addColorStop(0.6, '#0A3B2B');
                segGrad.addColorStop(1, '#0F573E');
            } else if (prize.tier === 'reward') {
                segGrad.addColorStop(0, '#261217');
                segGrad.addColorStop(0.6, '#3D1B24');
                segGrad.addColorStop(1, '#5C2234');
            } else {
                segGrad.addColorStop(0, '#131822');
                segGrad.addColorStop(0.7, '#1C2333');
                segGrad.addColorStop(1, '#273145');
            }
            ctx.fillStyle = segGrad;
            ctx.fill();

            // Segment Border Divider
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
            ctx.stroke();

            // Outer Arc Glowing Accent Line
            ctx.beginPath();
            ctx.arc(0, 0, r - 6, startAng, endAng);
            ctx.lineWidth = 4;
            ctx.strokeStyle = prize.accentColor || '#00F2FE';
            ctx.stroke();

            // Segment Content (Stacked Tangentially: Title at outer rim, Bright Product Showcase in center)
            ctx.save();
            ctx.rotate(startAng + this.segmentAngle / 2);
            ctx.rotate(Math.PI / 2); // -Y points radially outward; 12 o'clock slice is completely upright

            const titleFontPx = Math.max(9, Math.round(12.5 * scaleRatio));
            const badgeFontPx = Math.max(7, Math.round(9.5 * scaleRatio));
            const titleY = -(r - Math.round(28 * scaleRatio));
            const badgeY = -(r - Math.round(43 * scaleRatio));
            const maxTextWidth = Math.abs(titleY) * 0.72;

            // Prize Name (Outer Arc - upright & never obscured)
            ctx.fillStyle = '#FFFFFF';
            ctx.font = `800 ${titleFontPx}px "Plus Jakarta Sans", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
            ctx.shadowBlur = 4;

            const label = prize.shortName || prize.name;
            ctx.fillText(label, 0, titleY, maxTextWidth);

            // Prize Category / Tier Badge
            ctx.font = `700 ${badgeFontPx}px "Plus Jakarta Sans", sans-serif`;
            ctx.fillStyle = prize.accentColor || '#FFE57F';
            const badgeLabel = prize.badge ? prize.badge.split('•')[0].trim() : '';
            if (badgeLabel) {
                ctx.fillText(badgeLabel, 0, badgeY, maxTextWidth * 0.9);
            }

            // Product Showcase Circle & Crisp Studio Product Image
            const imgDist = Math.round(r * 0.54);
            const halfChord = this.numSegments > 1
                ? imgDist * Math.sin(this.segmentAngle / 2) * 0.78
                : r * 0.32;
            const discRadius = Math.max(15, Math.min(Math.round(37 * scaleRatio), Math.floor(halfChord)));
            const imgSize = Math.round(discRadius * 1.56);
            const prizeImg = this.prizeImages && this.prizeImages[prize.id];

            ctx.save();
            ctx.translate(0, -imgDist);

            // Outer Neon Rim Glow around Showcase Disc
            ctx.shadowColor = prize.accentColor || 'rgba(0, 242, 254, 0.6)';
            ctx.shadowBlur = Math.round(10 * scaleRatio);

            // Bright Pearl Spotlight Disc so dark electronics pop with high contrast
            const discGrad = ctx.createRadialGradient(0, -discRadius * 0.2, discRadius * 0.1, 0, 0, discRadius);
            discGrad.addColorStop(0, '#FFFFFF');
            discGrad.addColorStop(0.75, '#F1F5F9');
            discGrad.addColorStop(1, '#CBD5E1');
            ctx.beginPath();
            ctx.arc(0, 0, discRadius, 0, Math.PI * 2);
            ctx.fillStyle = discGrad;
            ctx.fill();

            ctx.lineWidth = Math.max(1.5, 2.2 * scaleRatio);
            ctx.strokeStyle = prize.accentColor || '#00F2FE';
            ctx.stroke();

            // Draw Product inside circular clip (no overflow)
            ctx.shadowBlur = 0;
            ctx.beginPath();
            ctx.arc(0, 0, discRadius - 2, 0, Math.PI * 2);
            ctx.clip();

            if (prizeImg && prizeImg.complete && prizeImg.naturalWidth > 0) {
                ctx.drawImage(prizeImg, -imgSize / 2, -imgSize / 2, imgSize, imgSize);
            } else {
                ctx.font = `${Math.round(22 * scaleRatio)}px sans-serif`;
                ctx.fillStyle = '#0F172A';
                const iconGlyph = this.getGlyphForIcon(prize.icon);
                ctx.fillText(iconGlyph, 0, 2);
            }

            ctx.restore();
            ctx.restore();
        }

        // 4. Perimeter Chrome Pegs / Nodes
        const numPegs = this.numSegments * 2;
        const pegRadius = r - 10;
        for (let p = 0; p < numPegs; p++) {
            const pegAngle = p * ((Math.PI * 2) / numPegs);
            const px = Math.cos(pegAngle) * pegRadius;
            const py = Math.sin(pegAngle) * pegRadius;

            // Outer peg glow
            ctx.beginPath();
            ctx.arc(px, py, 3.5, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.shadowColor = '#00F2FE';
            ctx.shadowBlur = 6;
            ctx.fill();

            // Inner metallic core
            ctx.beginPath();
            ctx.arc(px, py, 1.8, 0, Math.PI * 2);
            ctx.fillStyle = '#0A0F1D';
            ctx.shadowBlur = 0;
            ctx.fill();
        }

        ctx.restore(); // Restore wheel rotation

        // 5. Center Hub Bezel
        ctx.beginPath();
        ctx.arc(0, 0, innerRadius, 0, Math.PI * 2);
        const hubGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, innerRadius);
        hubGrad.addColorStop(0, '#1A2338');
        hubGrad.addColorStop(0.7, '#0C111E');
        hubGrad.addColorStop(1, '#05070D');
        ctx.fillStyle = hubGrad;
        ctx.fill();
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#2A3650';
        ctx.stroke();

        // 6. Center Hub Decorative Ring
        ctx.beginPath();
        ctx.arc(0, 0, innerRadius - 8, 0, Math.PI * 2);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(0, 242, 254, 0.4)';
        ctx.stroke();

        // 7. Top Fixed Indicator Pointer (with realistic spring deflection)
        this.drawPointer(ctx, 0, -r + 2, this.pointerBounce);

        ctx.restore(); // Restore center translate
    }

    drawPointer(ctx, x, y, bounce) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(bounce); // Spring recoil

        // Pointer Shadow
        ctx.shadowColor = 'rgba(0, 242, 254, 0.9)';
        ctx.shadowBlur = 12;

        // Aerodynamic pointer shape
        ctx.beginPath();
        ctx.moveTo(-16, -18);
        ctx.lineTo(16, -18);
        ctx.lineTo(11, 2);
        ctx.lineTo(0, 26); // Needle tip points into wheel
        ctx.lineTo(-11, 2);
        ctx.closePath();

        const pGrad = ctx.createLinearGradient(-16, -18, 16, 26);
        pGrad.addColorStop(0, '#FFE259');
        pGrad.addColorStop(0.4, '#FFA751');
        pGrad.addColorStop(1, '#FF3E6C');
        ctx.fillStyle = pGrad;
        ctx.fill();

        ctx.lineWidth = 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        // Inner glowing gem
        ctx.beginPath();
        ctx.arc(0, -6, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.shadowColor = '#FFFFFF';
        ctx.shadowBlur = 10;
        ctx.fill();

        ctx.restore();
    }

    getGlyphForIcon(iconType) {
        switch (iconType) {
            case 'trophy': return '🏆';
            case 'headphones': return '🎧';
            case 'watch': return '⌚';
            case 'gift': return '🎁';
            case 'tag': return '🎟️';
            case 'speaker': return '🔊';
            case 'powerbank': return '🔋';
            case 'earphones': return '🎵';
            case 'case': return '📱';
            case 'cable': return '🔌';
            case 'sparkle': return '✨';
            default: return '💎';
        }
    }
}

window.LuckyWheel = LuckyWheel;
