/**
 * MAIN LUCKY DRAW APPLICATION CONTROLLER
 * Orchestrates participation flow, validation, wheel mechanics,
 * countdown timer, modals, accordions, and animations.
 */

document.addEventListener('DOMContentLoaded', () => {
    function tr(key, vars) {
        return window.I18N ? window.I18N.t(key, vars) : key;
    }

    if (window.I18N) {
        window.I18N.init();
    }

    const DEFAULT_PLACEHOLDER_IMAGE = (typeof CAMPAIGN_CONFIG !== 'undefined' && CAMPAIGN_CONFIG.defaultPlaceholderImage)
        || 'assets/images/prizes/prize_placeholder.svg';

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
        return String(raw || '').trim().replace(/\s+/g, ' ').toUpperCase();
    }

    // Track spins by unique Bill Number (same mobile number can participate with different Bill Numbers)
    function getSpunBills() {
        try {
            return JSON.parse(localStorage.getItem('rsm_spun_bills') || '{}');
        } catch (e) {
            return {};
        }
    }
    function markBillSpun(billNo, prize, ticketId, fullName, mobile, claimCode) {
        const key = normalizeBillNo(billNo);
        if (!key) return;
        const map = getSpunBills();
        map[key] = {
            fullName: fullName || 'Verified Participant',
            mobile: mobile || '',
            billNo: String(billNo || '').trim(),
            prize: prize,
            ticketId: ticketId,
            claimCode: claimCode || 'WIN-RSM-SEONI',
            spunAt: new Date().toISOString()
        };
        localStorage.setItem('rsm_spun_bills', JSON.stringify(map));
    }
    function hasBillSpun(billNo) {
        const key = normalizeBillNo(billNo);
        if (!key) return false;
        const map = getSpunBills();
        return !!map[key];
    }
    function getSpunBillData(billNo) {
        const key = normalizeBillNo(billNo);
        if (!key) return null;
        const map = getSpunBills();
        return map[key] || null;
    }

    // Clean up legacy mobile-lock cache so previously spun mobiles can play again with a new Bill Number
    localStorage.removeItem('aura_spun_mobiles');
    localStorage.removeItem('aura_has_spun');

    // 1. Initialize State
    const savedParticipant = JSON.parse(localStorage.getItem('aura_participant') || 'null');
    const participantSpunData = savedParticipant && savedParticipant.billNo ? getSpunBillData(savedParticipant.billNo) : null;
    const state = {
        participant: savedParticipant,
        hasSpun: !!participantSpunData,
        lastPrizeWon: participantSpunData ? participantSpunData.prize : JSON.parse(localStorage.getItem('aura_last_prize') || 'null'),
        prizes: Array.isArray(PRIZE_CONFIG) ? [...PRIZE_CONFIG] : [],
        isCampaignClosed: false,
        forcedPrizeId: null,
        serverClaimCode: null,
        alreadySavedOnServer: false,
        isRequestingSpin: false,
        lastSyncAt: 0
    };

    let resolvedApiBase = null;
    async function getApiBase() {
        if (resolvedApiBase !== null) return resolvedApiBase;
        if (typeof window.resolveLuckyDrawApiBase === 'function') {
            resolvedApiBase = await window.resolveLuckyDrawApiBase();
        } else {
            const cfg = typeof CAMPAIGN_CONFIG !== 'undefined' ? CAMPAIGN_CONFIG.apiEndpoint : '';
            resolvedApiBase = (localStorage.getItem('rsm_worker_url') || cfg || '').replace(/\/+$/, '');
        }
        return resolvedApiBase;
    }

    // 2. DOM Elements
    const elements = {
        navHeader: document.getElementById('mainHeader'),
        navToggle: document.getElementById('navToggle'),
        navMenu: document.getElementById('navMenu'),
        soundToggleBtn: document.getElementById('soundToggleBtn'),
        soundStatusText: document.getElementById('soundStatusText'),
        soundIcon: document.getElementById('soundIcon'),
        
        // Countdown
        daysEl: document.getElementById('cdDays'),
        hoursEl: document.getElementById('cdHours'),
        minutesEl: document.getElementById('cdMinutes'),
        secondsEl: document.getElementById('cdSeconds'),
        campaignStatusBadge: document.getElementById('campaignStatusBadge'),

        // Participation Form
        participationForm: document.getElementById('participationForm'),
        fullNameInput: document.getElementById('fullName'),
        mobileInput: document.getElementById('mobileNumber'),
        billNoInput: document.getElementById('billNo'),
        submitBtn: document.getElementById('submitBtn'),
        formAlert: document.getElementById('formAlert'),

        // Lucky Draw Game
        drawNowBtn: document.getElementById('drawNowBtn'),
        drawHubStatus: document.getElementById('drawHubStatus'),
        participantBadge: document.getElementById('participantBadge'),
        participantNameDisplay: document.getElementById('participantNameDisplay'),
        ticketNumberDisplay: document.getElementById('ticketNumberDisplay'),
        gameNotice: document.getElementById('gameNotice'),

        // Result Modal
        resultModal: document.getElementById('resultModal'),
        resultModalBackdrop: document.getElementById('resultModalBackdrop'),
        closeModalBtn: document.getElementById('closeModalBtn'),
        modalWinnerState: document.getElementById('modalWinnerState'),
        modalNonWinnerState: document.getElementById('modalNonWinnerState'),
        modalPrizeTitle: document.getElementById('modalPrizeTitle'),
        modalPrizeBadge: document.getElementById('modalPrizeBadge'),
        modalPrizeDesc: document.getElementById('modalPrizeDesc'),
        modalPrizeIcon: document.getElementById('modalPrizeIcon'),
        modalClaimCode: document.getElementById('modalClaimCode'),
        btnClaimPrize: document.getElementById('btnClaimPrize'),
        btnSpinAnother: document.getElementById('btnSpinAnother'),
        btnBackHome: document.getElementById('btnBackHome'),
        btnNonWinnerHome: document.getElementById('btnNonWinnerHome'),

        // Claim Voucher Dialog
        claimModal: document.getElementById('claimModal'),
        claimVoucherCode: document.getElementById('claimVoucherCode'),
        claimParticipantName: document.getElementById('claimParticipantName'),
        claimPrizeName: document.getElementById('claimPrizeName'),
        btnCopyClaimCode: document.getElementById('btnCopyClaimCode'),
        btnCloseClaimModal: document.getElementById('btnCloseClaimModal'),

        // Winners Section
        winnersGrid: document.getElementById('winnersGrid'),
        winnersFallback: document.getElementById('winnersFallback'),
        btnToggleWinnersState: document.getElementById('btnToggleWinnersState'),

        // Accordions
        faqItems: document.querySelectorAll('.faq-item'),
        termsItems: document.querySelectorAll('.terms-item'),

        // Demo Drawer
        demoDrawer: document.getElementById('demoDrawer'),
        btnToggleDemo: document.getElementById('btnToggleDemo'),
        btnCloseDemo: document.getElementById('btnCloseDemo')
    };

    // 3. Initialize Background Canvas Particles
    initBackgroundParticles();

    // 4. Initialize Sound Toggle
    updateSoundUI();
    if (elements.soundToggleBtn) {
        elements.soundToggleBtn.addEventListener('click', () => {
            const isEnabled = window.soundEngine.toggle();
            updateSoundUI();
        });
    }

    function updateSoundUI() {
        const enabled = window.soundEngine ? window.soundEngine.enabled : true;
        if (elements.soundIcon) {
            elements.soundIcon.textContent = enabled ? '🔊' : '🔇';
        }
        if (elements.soundStatusText) {
            elements.soundStatusText.textContent = enabled ? tr('sound.on') : tr('sound.off');
        }
    }

    // 5. Header Sticky Scroll & Mobile Navigation
    window.addEventListener('scroll', () => {
        if (elements.navHeader) {
            if (window.scrollY > 40) {
                elements.navHeader.classList.add('scrolled');
            } else {
                elements.navHeader.classList.remove('scrolled');
            }
        }
    });

    if (elements.navToggle && elements.navMenu) {
        elements.navToggle.addEventListener('click', () => {
            elements.navMenu.classList.toggle('active');
            elements.navToggle.classList.toggle('open');
        });

        // Close mobile menu on link click
        elements.navMenu.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                elements.navMenu.classList.remove('active');
                elements.navToggle.classList.remove('open');
            });
        });
    }

    // 6. Countdown Timer Logic
    initCountdownTimer();

    function initCountdownTimer() {
        const targetDate = new Date(CAMPAIGN_CONFIG.endDate).getTime();

        function updateClock() {
            const now = Date.now();
            const diff = targetDate - now;

            if (diff <= 0 || state.isCampaignClosed) {
                // Campaign Closed State
                if (elements.daysEl) elements.daysEl.textContent = '00';
                if (elements.hoursEl) elements.hoursEl.textContent = '00';
                if (elements.minutesEl) elements.minutesEl.textContent = '00';
                if (elements.secondsEl) elements.secondsEl.textContent = '00';

                if (elements.campaignStatusBadge) {
                    elements.campaignStatusBadge.innerHTML = tr('countdown.closedHtml');
                    elements.campaignStatusBadge.classList.add('badge-closed');
                }

                state.isCampaignClosed = true;
                disableParticipationAndDraw(tr('alert.campaignClosed'));
                return;
            }

            const days = Math.floor(diff / (1000 * 60 * 60 * 24));
            const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((diff % (1000 * 60)) / 1000);

            if (elements.daysEl) elements.daysEl.textContent = String(days).padStart(2, '0');
            if (elements.hoursEl) elements.hoursEl.textContent = String(hours).padStart(2, '0');
            if (elements.minutesEl) elements.minutesEl.textContent = String(minutes).padStart(2, '0');
            if (elements.secondsEl) elements.secondsEl.textContent = String(seconds).padStart(2, '0');
        }

        updateClock();
        setInterval(updateClock, 1000);
    }

    function disableParticipationAndDraw(reason) {
        if (elements.submitBtn) {
            elements.submitBtn.disabled = true;
            elements.submitBtn.textContent = tr('game.statusClosed');
        }
        if (elements.drawNowBtn) {
            elements.drawNowBtn.disabled = true;
            elements.drawNowBtn.classList.add('disabled-btn');
        }
        if (elements.drawHubStatus) {
            elements.drawHubStatus.textContent = tr('game.statusClosed');
        }
        if (elements.gameNotice) {
            elements.gameNotice.textContent = reason;
            elements.gameNotice.style.display = 'block';
        }
    }

    // 7. Initialize Wheel Engine
    let luckyWheel = null;
    const canvasElement = document.getElementById('luckyWheelCanvas');
    if (canvasElement) {
        luckyWheel = new LuckyWheel('luckyWheelCanvas', {
            prizes: state.prizes,
            onSpinStart: (prize) => {
                if (elements.drawNowBtn) {
                    elements.drawNowBtn.disabled = true;
                    elements.drawNowBtn.classList.add('spinning');
                }
                if (elements.drawHubStatus) {
                    elements.drawHubStatus.textContent = tr('game.statusSpinning');
                }
                if (elements.gameNotice) {
                    elements.gameNotice.textContent = tr('game.noticeSpinning');
                }
            },
            onSpinComplete: (prize) => {
                state.hasSpun = true;
                state.lastPrizeWon = prize;
                const claimCode = state.serverClaimCode || ('WIN-' + Math.floor(1000 + Math.random() * 9000) + '-' + (prize.tier || 'SEONI').toUpperCase());

                if (state.participant && state.participant.billNo) {
                    markBillSpun(
                        state.participant.billNo,
                        prize,
                        state.participant.ticketId,
                        state.participant.fullName,
                        state.participant.mobile,
                        claimCode
                    );
                    if (!state.alreadySavedOnServer) {
                        saveLeadToDatabase(state.participant, prize, claimCode);
                    }
                }
                state.serverClaimCode = null;
                state.alreadySavedOnServer = false;
                localStorage.setItem('aura_last_prize', JSON.stringify(prize));

                if (elements.drawNowBtn) {
                    elements.drawNowBtn.classList.remove('spinning');
                    elements.drawNowBtn.disabled = true;
                    elements.drawNowBtn.classList.add('disabled-btn');
                    elements.drawNowBtn.innerHTML = tr('game.doneBtnHtml');
                }
                if (elements.drawHubStatus) {
                    elements.drawHubStatus.textContent = tr('game.statusCompleted');
                }
                if (elements.gameNotice) {
                    elements.gameNotice.textContent = tr('game.noticeDone');
                }

                // Show Result Modal with Suspense
                showResultModal(prize, claimCode);
            }
        });
    }

    /**
     * Synchronize the Spin wheel & Prize catalog directly from backend D1 `/api/products`.
     * Added/edited/deleted/disabled products reflect automatically without manual intervention.
     */
    async function syncProductsFromBackend(force = false) {
        const now = Date.now();
        if (!force && now - state.lastSyncAt < 3000) {
            return state.prizes;
        }
        try {
            const apiBase = await getApiBase();
            const res = await fetch(`${apiBase}/api/products?_t=${now}`, { cache: 'no-store' });
            if (!res.ok) return state.prizes;
            const data = await res.json();
            if (data && data.success && Array.isArray(data.products) && data.products.length > 0) {
                state.lastSyncAt = now;
                state.prizes = data.products;
                if (Array.isArray(window.PRIZE_CONFIG)) {
                    window.PRIZE_CONFIG.splice(0, window.PRIZE_CONFIG.length, ...data.products);
                }
                if (luckyWheel) {
                    luckyWheel.setPrizes(state.prizes);
                }
                renderPrizesShowcase();
            }
        } catch (err) {
            console.warn('Spin product sync notice:', err);
        }
        return state.prizes;
    }

    // Initial sync on page load + live focus sync
    syncProductsFromBackend(true);
    window.addEventListener('focus', () => syncProductsFromBackend(false));
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            syncProductsFromBackend(false);
        }
    });

    // Helper to send lead to Cloudflare D1
    async function saveLeadToDatabase(participant, prize, claimCode) {
        if (!participant || !prize) return;

        const apiBase = await getApiBase();
        const payload = {
            fullName: participant.fullName,
            mobile: participant.mobile,
            billNo: participant.billNo || '',
            ticketId: participant.ticketId,
            prizeWon: prize.name || prize.shortName,
            prizeTier: prize.tier || 'reward',
            claimCode: claimCode || 'WIN-RSM-SEONI'
        };

        try {
            const endpoint = `${apiBase}/api/lead`;
            await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                keepalive: true,
                body: JSON.stringify(payload)
            });
        } catch (err) {
            console.warn('Cloudflare D1 sync notice:', err);
        }
    }

    // 8. Update Participant Display Status on Load
    updateParticipantStatusUI();

    function updateParticipantStatusUI() {
        if (state.participant) {
            if (elements.participantBadge) {
                elements.participantBadge.style.display = 'inline-flex';
            }
            if (elements.participantNameDisplay) {
                elements.participantNameDisplay.textContent = state.participant.fullName;
            }
            if (elements.ticketNumberDisplay) {
                elements.ticketNumberDisplay.textContent = '#' + state.participant.ticketId;
            }

            const billSpun = state.hasSpun || hasBillSpun(state.participant.billNo);
            state.hasSpun = billSpun;

            if (billSpun) {
                if (elements.gameNotice) {
                    elements.gameNotice.textContent = tr('game.noticeAlreadySpun', { billNo: state.participant.billNo || '-' });
                }
                if (elements.drawHubStatus) {
                    elements.drawHubStatus.textContent = tr('game.statusCompleted');
                }
                if (elements.drawNowBtn) {
                    elements.drawNowBtn.disabled = true;
                    elements.drawNowBtn.classList.add('disabled-btn');
                    elements.drawNowBtn.innerHTML = tr('game.doneBtnHtml');
                }
            } else {
                if (elements.gameNotice) {
                    elements.gameNotice.textContent = tr('game.noticeReady');
                }
                if (elements.drawHubStatus) {
                    elements.drawHubStatus.textContent = tr('game.statusReady');
                }
                if (elements.drawNowBtn) {
                    elements.drawNowBtn.disabled = false;
                    elements.drawNowBtn.classList.remove('disabled-btn', 'spinning');
                    elements.drawNowBtn.innerHTML = tr('game.drawBtnHtml');
                }
            }
        } else {
            if (elements.participantBadge) {
                elements.participantBadge.style.display = 'none';
            }
            if (elements.gameNotice) {
                elements.gameNotice.textContent = tr('game.noticeGuest');
            }
            if (elements.drawHubStatus) {
                elements.drawHubStatus.textContent = tr('game.statusReady');
            }
            if (elements.drawNowBtn) {
                elements.drawNowBtn.disabled = false;
                elements.drawNowBtn.classList.remove('disabled-btn', 'spinning');
                elements.drawNowBtn.innerHTML = tr('game.drawBtnHtml');
            }
        }
    }

    // 9. Participation Form Validation & Submission
    if (elements.participationForm) {
        elements.participationForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (window.soundEngine) window.soundEngine.playClick();

            if (state.isCampaignClosed) {
                showFormAlert(tr('alert.campaignClosed'), 'error');
                return;
            }

            // Read Inputs
            const name = elements.fullNameInput.value.trim();
            const mobile = elements.mobileInput.value.trim();
            const billNo = elements.billNoInput ? elements.billNoInput.value.trim().replace(/\s+/g, ' ') : '';

            // Reset field error styles
            clearInputErrors();

            // Validate Fields
            let hasError = false;

            // Name Validation (At least 2 letters)
            if (!name || name.length < 2) {
                setInputError(elements.fullNameInput, tr('alert.nameError'));
                hasError = true;
            }

            // Mobile Validation (10 digits, handles +91 and leading 0)
            const cleanMobile = normalizeMobile(mobile);
            if (!cleanMobile || cleanMobile.length !== 10) {
                setInputError(elements.mobileInput, tr('alert.mobileError'));
                hasError = true;
            }

            // Bill No Validation (Required)
            if (elements.billNoInput && !billNo) {
                setInputError(elements.billNoInput, tr('alert.billError'));
                hasError = true;
            }

            if (hasError) {
                return;
            }

            // Visual feedback on submit button while verifying Bill Number uniqueness & syncing products
            elements.submitBtn.disabled = true;
            elements.submitBtn.innerHTML = `<span class="spinner-inline"></span> ${tr('form.verifyingPass')}`;

            let billAlreadyUsed = hasBillSpun(billNo);
            let spunData = billAlreadyUsed ? getSpunBillData(billNo) : null;

            const apiBase = await getApiBase();
            // Refresh latest active products in background alongside Bill No check
            syncProductsFromBackend(true);

            if (!billAlreadyUsed) {
                try {
                    const checkRes = await fetch(`${apiBase}/api/check-bill?billNo=${encodeURIComponent(billNo)}`, {
                        cache: 'no-store'
                    });
                    if (checkRes.ok) {
                        const checkData = await checkRes.json();
                        if (checkData && checkData.billAlreadyUsed) {
                            billAlreadyUsed = true;
                        }
                    }
                } catch (err) {
                    console.warn('Bill check fallback notice:', err);
                }
            }

            elements.submitBtn.disabled = false;
            elements.submitBtn.textContent = tr('form.submitBtn');

            if (billAlreadyUsed) {
                setInputError(elements.billNoInput, tr('alert.billAlreadyUsed'));
                showFormAlert(tr('alert.billAlreadyUsed'), 'error');
                state.hasSpun = true;
                if (spunData && spunData.prize) {
                    state.lastPrizeWon = spunData.prize;
                }
                updateParticipantStatusUI();
                return;
            }

            // Generate Unique Participant Ticket ID for this Bill Number
            const ticketId = 'RSM-' + Math.floor(100000 + Math.random() * 900000);
            const participantData = {
                fullName: name,
                mobile: cleanMobile,
                billNo: billNo,
                ticketId: ticketId,
                registeredAt: new Date().toISOString()
            };

            // Save to State & LocalStorage
            state.participant = participantData;
            state.hasSpun = false;
            state.lastPrizeWon = null;
            localStorage.setItem('aura_participant', JSON.stringify(participantData));

            showFormAlert(tr('alert.regSuccess', { name, ticket: ticketId }), 'success');
            updateParticipantStatusUI();

            const gameSection = document.getElementById('drawGame');
            if (gameSection) {
                gameSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }

            if (window.soundEngine) {
                window.soundEngine.playWinFanfare();
            }
        });
    }

    function setInputError(inputEl, message) {
        if (!inputEl) return;
        inputEl.classList.add('error');
        const errorMsgEl = inputEl.parentElement.querySelector('.field-error');
        if (errorMsgEl) {
            errorMsgEl.textContent = message;
            errorMsgEl.style.display = 'block';
        }
    }

    function clearInputErrors() {
        document.querySelectorAll('.input-field.error').forEach(el => el.classList.remove('error'));
        document.querySelectorAll('.field-error').forEach(el => {
            el.textContent = '';
            el.style.display = 'none';
        });
        if (elements.formAlert) {
            elements.formAlert.style.display = 'none';
            elements.formAlert.className = 'form-alert';
        }
    }

    function showFormAlert(message, type = 'error') {
        if (!elements.formAlert) return;
        elements.formAlert.textContent = message;
        elements.formAlert.className = `form-alert alert-${type}`;
        elements.formAlert.style.display = 'flex';
    }

    // 10. Center DRAW NOW Button Handler
    if (elements.drawNowBtn) {
        elements.drawNowBtn.addEventListener('click', async () => {
            if (window.soundEngine) window.soundEngine.playClick();

            if (state.isCampaignClosed) {
                alert(tr('alert.campaignEndedModal'));
                return;
            }

            if (state.isRequestingSpin || (luckyWheel && luckyWheel.isSpinning)) {
                return;
            }

            // Ensure user has registered first
            if (!state.participant) {
                // Not registered yet -> alert and scroll to participation section
                const formSection = document.getElementById('participate');
                if (formSection) {
                    formSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    const card = formSection.querySelector('.form-card');
                    if (card) {
                        card.classList.add('pulse-highlight');
                        setTimeout(() => card.classList.remove('pulse-highlight'), 1800);
                    }
                    showFormAlert(tr('alert.registerFirst'), 'error');
                }
                return;
            }

            // Ensure user hasn't already spun for this Bill Number (single entry per Bill No)
            if ((state.hasSpun || hasBillSpun(state.participant.billNo)) && CAMPAIGN_CONFIG.singleEntryPerBill) {
                showFormAlert(tr('alert.billAlreadyUsed'), 'error');
                alert(tr('alert.billAlreadyUsed'));
                return;
            }

            // Resolve authoritative spin outcome from backend Cloudflare Worker
            const apiBase = await getApiBase();
            let targetPrizeId = state.forcedPrizeId || null;
            let customPrizeOverride = null;
            state.forcedPrizeId = null;
            state.serverClaimCode = null;
            state.alreadySavedOnServer = false;

            state.isRequestingSpin = true;
            elements.drawNowBtn.disabled = true;
            if (elements.drawHubStatus) {
                elements.drawHubStatus.textContent = tr('game.statusVerifying');
            }

            try {
                // Keep wheel products up-to-date right before spinning
                await syncProductsFromBackend(true);

                const res = await fetch(`${apiBase}/api/spin`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        fullName: state.participant.fullName,
                        mobile: state.participant.mobile,
                        billNo: state.participant.billNo || '',
                        ticketId: state.participant.ticketId
                    })
                });
                const data = await res.json();

                if (res.status === 409 && data && data.billAlreadyUsed) {
                    state.hasSpun = true;
                    markBillSpun(
                        state.participant.billNo,
                        state.lastPrizeWon,
                        state.participant.ticketId,
                        state.participant.fullName,
                        state.participant.mobile,
                        null
                    );
                    updateParticipantStatusUI();
                    setInputError(elements.billNoInput, tr('alert.billAlreadyUsed'));
                    showFormAlert(tr('alert.billAlreadyUsed'), 'error');
                    alert(tr('alert.billAlreadyUsed'));
                    state.isRequestingSpin = false;
                    return;
                }

                if (res.status === 409 && data && data.outOfStock) {
                    elements.drawNowBtn.disabled = false;
                    if (elements.drawHubStatus) {
                        elements.drawHubStatus.textContent = tr('game.statusReady');
                    }
                    if (elements.gameNotice) {
                        elements.gameNotice.textContent = tr('alert.outOfStock');
                    }
                    alert(tr('alert.outOfStock'));
                    state.isRequestingSpin = false;
                    return;
                }

                if (!res.ok || !data || !data.success) {
                    elements.drawNowBtn.disabled = false;
                    if (elements.drawHubStatus) {
                        elements.drawHubStatus.textContent = tr('game.statusReady');
                    }
                    const errMsg = (data && data.error) || tr('alert.billAlreadyUsed');
                    alert(errMsg);
                    state.isRequestingSpin = false;
                    return;
                }

                const matchedConfigPrize =
                    state.prizes.find(p => p.id === data.prizeId || (p.dbId !== undefined && p.dbId === data.prizeDbId)) ||
                    state.prizes.find(p => p.name === data.prizeWon);

                const customPrize = matchedConfigPrize || {
                    id: data.prizeId || 'custom_prize',
                    dbId: data.prizeDbId || null,
                    name: data.prizeWon || 'Special Reward',
                    shortName: data.prizeShortName || data.prizeWon || 'Reward',
                    tier: data.prizeTier || 'reward',
                    badge: data.prizeBadge || 'Official Gift',
                    description: data.prizeDescription || `Congratulations! You have won ${data.prizeWon}!`,
                    image: data.prizeImage || DEFAULT_PLACEHOLDER_IMAGE,
                    accentColor: data.prizeAccentColor || '#00F2FE',
                    glowColor: data.prizeGlowColor || 'rgba(0, 242, 254, 0.45)',
                    icon: 'gift',
                    isWinner: true,
                    congratulationText: `Congratulations! You have won ${data.prizeWon}!`
                };

                targetPrizeId = matchedConfigPrize ? matchedConfigPrize.id : (data.prizeId || null);
                if (!matchedConfigPrize) {
                    customPrizeOverride = customPrize;
                }
                state.serverClaimCode = data.claimCode || null;
                state.alreadySavedOnServer = true;
            } catch (err) {
                console.error('Spin backend verification error:', err);
                elements.drawNowBtn.disabled = false;
                if (elements.drawHubStatus) {
                    elements.drawHubStatus.textContent = tr('game.statusReady');
                }
                alert('Unable to reach the Lucky Draw server. Please check your connection and try again.');
                state.isRequestingSpin = false;
                return;
            } finally {
                state.isRequestingSpin = false;
            }

            // Start Wheel Spin
            if (luckyWheel) {
                luckyWheel.spin(targetPrizeId, customPrizeOverride);
            }
        });
    }

    // 11. Result Modal Presentation
    function showResultModal(prize, customClaimCode = null) {
        if (!elements.resultModal) return;

        const isWinner = prize.isWinner;

        if (isWinner) {
            // WINNER STATE
            if (elements.modalWinnerState) elements.modalWinnerState.style.display = 'block';
            if (elements.modalNonWinnerState) elements.modalNonWinnerState.style.display = 'none';

            if (elements.modalPrizeTitle) elements.modalPrizeTitle.textContent = prize.name;
            if (elements.modalPrizeBadge) {
                elements.modalPrizeBadge.textContent = prize.badge || 'Official Prize';
                elements.modalPrizeBadge.style.background = prize.glowColor || 'rgba(255, 184, 0, 0.2)';
                elements.modalPrizeBadge.style.borderColor = prize.accentColor || '#FFB800';
            }
            if (elements.modalPrizeDesc) {
                elements.modalPrizeDesc.textContent = prize.congratulationText || prize.description;
            }
            if (elements.modalPrizeIcon) {
                const prizeImgSrc = prize.image || DEFAULT_PLACEHOLDER_IMAGE;
                elements.modalPrizeIcon.innerHTML = `<img src="${prizeImgSrc}" alt="${prize.name}" onerror="this.onerror=null;this.src='${DEFAULT_PLACEHOLDER_IMAGE}';" style="width: 94px; height: 94px; object-fit: contain; padding: 8px; border-radius: 50%; background: radial-gradient(circle, #ffffff 0%, #e2e8f0 85%); filter: drop-shadow(0 8px 20px rgba(0,0,0,0.45));">`;
            }
            const claimCode = customClaimCode || ('WIN-' + Math.floor(1000 + Math.random() * 9000) + '-' + prize.tier.toUpperCase());
            if (elements.modalClaimCode) {
                elements.modalClaimCode.textContent = claimCode;
            }

            // Play celebratory audio & burst confetti
            if (window.soundEngine) {
                window.soundEngine.playWinFanfare();
            }
            if (window.confettiEngine) {
                window.confettiEngine.burst({ count: 280 });
                // Second mini burst for extra festive luxury
                setTimeout(() => {
                    window.confettiEngine.burst({ count: 180, x: window.innerWidth * 0.3 });
                }, 400);
                setTimeout(() => {
                    window.confettiEngine.burst({ count: 180, x: window.innerWidth * 0.7 });
                }, 750);
            }
        } else {
            // NON-WINNER STATE
            if (elements.modalWinnerState) elements.modalWinnerState.style.display = 'none';
            if (elements.modalNonWinnerState) elements.modalNonWinnerState.style.display = 'block';

            if (window.soundEngine) {
                window.soundEngine.playNonWinChime();
            }
        }

        // Open Modal
        elements.resultModal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeResultModal() {
        if (!elements.resultModal) return;
        elements.resultModal.classList.remove('active');
        document.body.style.overflow = '';
        if (window.confettiEngine) {
            window.confettiEngine.clear();
        }
    }

    if (elements.closeModalBtn) {
        elements.closeModalBtn.addEventListener('click', closeResultModal);
    }
    if (elements.resultModalBackdrop) {
        elements.resultModalBackdrop.addEventListener('click', closeResultModal);
    }
    if (elements.btnBackHome) {
        elements.btnBackHome.addEventListener('click', () => {
            closeResultModal();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }
    if (elements.btnSpinAnother) {
        elements.btnSpinAnother.addEventListener('click', () => {
            closeResultModal();
            // Reset active participant state so a new number can register
            state.participant = null;
            state.hasSpun = false;
            state.lastPrizeWon = null;
            state.serverClaimCode = null;
            state.alreadySavedOnServer = false;
            localStorage.removeItem('aura_participant');

            if (elements.participationForm) {
                elements.participationForm.reset();
            }
            clearInputErrors();
            updateParticipantStatusUI();

            const formSection = document.getElementById('participate');
            if (formSection) {
                formSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            if (elements.fullNameInput) {
                elements.fullNameInput.focus();
            }
            showFormAlert(tr('alert.readyNext'), 'success');
        });
    }
    if (elements.btnNonWinnerHome) {
        elements.btnNonWinnerHome.addEventListener('click', () => {
            closeResultModal();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    // 12. Claim Voucher Dialog Logic
    if (elements.btnClaimPrize) {
        elements.btnClaimPrize.addEventListener('click', () => {
            closeResultModal();
            openClaimDialog();
        });
    }

    function openClaimDialog() {
        if (!elements.claimModal) return;

        const code = (elements.modalClaimCode && elements.modalClaimCode.textContent) || 'WIN-RSM-SEONI';
        const name = (state.participant && state.participant.fullName) || 'Lucky Participant';
        const prizeName = (state.lastPrizeWon && state.lastPrizeWon.name) || 'Official Campaign Reward';

        if (elements.claimVoucherCode) elements.claimVoucherCode.textContent = code;
        if (elements.claimParticipantName) elements.claimParticipantName.textContent = name;
        if (elements.claimPrizeName) elements.claimPrizeName.textContent = prizeName;

        elements.claimModal.classList.add('active');
        document.body.style.overflow = 'hidden';

        if (window.soundEngine) window.soundEngine.playClick();
    }

    if (elements.btnCloseClaimModal) {
        elements.btnCloseClaimModal.addEventListener('click', () => {
            elements.claimModal.classList.remove('active');
            document.body.style.overflow = '';
        });
    }

    if (elements.btnCopyClaimCode) {
        elements.btnCopyClaimCode.addEventListener('click', () => {
            const code = elements.claimVoucherCode ? elements.claimVoucherCode.textContent : '';
            if (navigator.clipboard && code) {
                navigator.clipboard.writeText(code).then(() => {
                    const originalText = elements.btnCopyClaimCode.textContent;
                    elements.btnCopyClaimCode.textContent = tr('claim.copied');
                    setTimeout(() => {
                        elements.btnCopyClaimCode.textContent = originalText;
                    }, 2200);
                });
            }
        });
    }

    // 13. Populate Prizes Showcase Section
    renderPrizesShowcase();

    function renderPrizesShowcase() {
        const container = document.getElementById('prizesGrid');
        if (!container) return;

        container.innerHTML = '';
        const activePrizes = state.prizes && state.prizes.length > 0 ? state.prizes : PRIZE_CONFIG;
        activePrizes.forEach(prize => {
            const card = document.createElement('div');
            card.className = `prize-card tier-${prize.tier || 'reward'}`;

            const imgSrc = prize.image || DEFAULT_PLACEHOLDER_IMAGE;
            const visualContent = `<div class="prize-product-disc" style="width: 118px; height: 118px; border-radius: 50%; background: radial-gradient(circle, #ffffff 0%, #f1f5f9 75%, #cbd5e1 100%); border: 2px solid ${prize.accentColor || '#00F2FE'}; box-shadow: 0 0 24px ${prize.glowColor || 'rgba(0,242,254,0.45)'}; display: flex; align-items: center; justify-content: center; padding: 12px;"><img src="${imgSrc}" alt="${prize.name}" onerror="this.onerror=null;this.src='${DEFAULT_PLACEHOLDER_IMAGE}';" class="prize-card-product-img" style="width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 6px 12px rgba(0,0,0,0.3)); transition: transform 0.3s ease;"></div>`;

            card.innerHTML = `
                <div class="prize-card-badge" style="border-color:${prize.accentColor || '#00F2FE'}; color:${prize.accentColor || '#00F2FE'};">
                    ${prize.badge || prize.category || 'Official Prize'}
                </div>
                <div class="prize-visual-box" style="background: radial-gradient(circle, ${prize.glowColor || 'rgba(0,242,254,0.45)'} 0%, transparent 70%);">
                    ${visualContent}
                </div>
                <div class="prize-card-content">
                    <div class="prize-value-tag">${prize.value ? `${prize.value} ${tr('prizes.valueSuffix')}` : tr('prizes.verified')}</div>
                    <h3 class="prize-card-title">${prize.name}</h3>
                    <p class="prize-card-desc">${prize.description || ''}</p>
                </div>
                <div class="prize-card-footer">
                    <span class="prize-category-tag">${prize.category || 'Gift'}</span>
                    <span class="prize-status-indicator">
                        <span class="dot-pulse" style="background:${prize.accentColor || '#00F2FE'};"></span> ${tr('prizes.verified')}
                    </span>
                </div>
            `;
            container.appendChild(card);
        });
    }

    // 14. Render Winners Section & Live Updates
    renderWinnersShowcase();

    function renderWinnersShowcase(showFallback = false) {
        if (!elements.winnersGrid || !elements.winnersFallback) return;

        if (showFallback) {
            elements.winnersGrid.style.display = 'none';
            elements.winnersFallback.style.display = 'block';
            return;
        }

        elements.winnersGrid.style.display = 'grid';
        elements.winnersFallback.style.display = 'none';
        elements.winnersGrid.innerHTML = '';

        RECENT_WINNERS_DATA.forEach(w => {
            const wCard = document.createElement('div');
            wCard.className = `winner-card tier-${w.tier || 'special'}`;
            const timeLabel = window.I18N ? window.I18N.translateTime(w.time) : w.time;
            wCard.innerHTML = `
                <div class="winner-card-header">
                    <div class="winner-avatar">${w.name.charAt(0)}</div>
                    <div class="winner-meta">
                        <div class="winner-name">${w.name}</div>
                        <div class="winner-location">📍 ${w.city}</div>
                    </div>
                </div>
                <div class="winner-prize-banner">
                    <span class="winner-prize-label">${tr('winners.wonLabel')}</span>
                    <span class="winner-prize-name">${w.prize}</span>
                </div>
                <div class="winner-timestamp">⏱️ ${timeLabel}</div>
            `;
            elements.winnersGrid.appendChild(wCard);
        });
    }

    if (window.I18N) {
        window.I18N.onChange(() => {
            updateSoundUI();
            updateParticipantStatusUI();
            renderPrizesShowcase();
            renderWinnersShowcase();
        });
    }

    if (elements.btnToggleWinnersState) {
        let isFallback = false;
        elements.btnToggleWinnersState.addEventListener('click', () => {
            isFallback = !isFallback;
            renderWinnersShowcase(isFallback);
            elements.btnToggleWinnersState.textContent = isFallback ? 'View Sample Winner Feed' : 'Simulate Empty / Pre-Draw State';
        });
    }

    // 15. Accordions Logic (Terms & Conditions and FAQs)
    initAccordions();

    function initAccordions() {
        const allAccordionTriggers = document.querySelectorAll('.accordion-trigger');
        allAccordionTriggers.forEach(trigger => {
            trigger.addEventListener('click', () => {
                if (window.soundEngine) window.soundEngine.playClick();
                const item = trigger.closest('.accordion-item');
                const isOpen = item.classList.contains('active');

                // Optional: close other accordions in the same container
                const parentContainer = item.parentElement;
                parentContainer.querySelectorAll('.accordion-item.active').forEach(activeItem => {
                    if (activeItem !== item) {
                        activeItem.classList.remove('active');
                        const btn = activeItem.querySelector('.accordion-trigger');
                        if (btn) btn.setAttribute('aria-expanded', 'false');
                    }
                });

                if (isOpen) {
                    item.classList.remove('active');
                    trigger.setAttribute('aria-expanded', 'false');
                } else {
                    item.classList.add('active');
                    trigger.setAttribute('aria-expanded', 'true');
                }
            });
        });
    }

    // 16. Demo / Test Controls Drawer Logic
    initDemoControls();

    function initDemoControls() {
        if (!elements.btnToggleDemo || !elements.demoDrawer) return;

        elements.btnToggleDemo.addEventListener('click', () => {
            elements.demoDrawer.classList.toggle('active');
            if (window.soundEngine) window.soundEngine.playClick();
        });

        if (elements.btnCloseDemo) {
            elements.btnCloseDemo.addEventListener('click', () => {
                elements.demoDrawer.classList.remove('active');
            });
        }

        // Test buttons
        document.querySelectorAll('[data-force-prize]').forEach(btn => {
            btn.addEventListener('click', () => {
                const prizeId = btn.getAttribute('data-force-prize');
                state.forcedPrizeId = prizeId;
                state.hasSpun = false; // Allow spin
                localStorage.removeItem('aura_has_spun');
                if (state.participant && state.participant.billNo) {
                    const map = getSpunBills();
                    delete map[normalizeBillNo(state.participant.billNo)];
                    localStorage.setItem('rsm_spun_bills', JSON.stringify(map));
                }
                updateParticipantStatusUI();

                if (!state.participant) {
                    // Seed dummy participant for quick test
                    state.participant = {
                        fullName: "Tester VIP",
                        mobile: "9988776655",
                        ticketId: "DEMO-9999",
                        registeredAt: new Date().toISOString()
                    };
                    localStorage.setItem('aura_participant', JSON.stringify(state.participant));
                    updateParticipantStatusUI();
                }

                alert(`Next spin forced to: ${prizeId.toUpperCase()}. Now click DRAW NOW on the wheel!`);
                const wheelSection = document.getElementById('drawGame');
                if (wheelSection) {
                    wheelSection.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
                elements.demoDrawer.classList.remove('active');
            });
        });

        const btnTestConfetti = document.getElementById('btnTestConfetti');
        if (btnTestConfetti) {
            btnTestConfetti.addEventListener('click', () => {
                if (window.confettiEngine) {
                    window.confettiEngine.burst({ count: 250 });
                }
                if (window.soundEngine) {
                    window.soundEngine.playWinFanfare();
                }
            });
        }

        const btnResetParticipant = document.getElementById('btnResetParticipant');
        if (btnResetParticipant) {
            btnResetParticipant.addEventListener('click', () => {
                localStorage.removeItem('aura_participant');
                localStorage.removeItem('aura_has_spun');
                localStorage.removeItem('aura_last_prize');
                localStorage.removeItem('aura_spun_mobiles');
                localStorage.removeItem('rsm_spun_bills');
                state.participant = null;
                state.hasSpun = false;
                state.lastPrizeWon = null;
                state.forcedPrizeId = null;
                updateParticipantStatusUI();
                if (elements.participationForm) {
                    elements.participationForm.reset();
                }
                clearInputErrors();
                alert('All participant and spin history cleared! Wheel is 100% reset and ready.');
            });
        }

        const btnToggleCampaignClosed = document.getElementById('btnToggleCampaignClosed');
        if (btnToggleCampaignClosed) {
            btnToggleCampaignClosed.addEventListener('click', () => {
                state.isCampaignClosed = !state.isCampaignClosed;
                if (state.isCampaignClosed) {
                    disableParticipationAndDraw("Campaign closed via test controller.");
                    btnToggleCampaignClosed.textContent = "Re-Open Campaign";
                } else {
                    location.reload();
                }
            });
        }
    }

    // 17. Subtle Background Canvas Particle Simulation
    function initBackgroundParticles() {
        const bgCanvas = document.getElementById('bgParticlesCanvas');
        if (!bgCanvas) return;

        const ctx = bgCanvas.getContext('2d');
        let width, height;
        let particles = [];
        const numParticles = window.innerWidth > 768 ? 45 : 22;

        function resize() {
            width = bgCanvas.width = window.innerWidth;
            height = bgCanvas.height = window.innerHeight;
        }
        resize();
        window.addEventListener('resize', resize);

        for (let i = 0; i < numParticles; i++) {
            particles.push({
                x: Math.random() * width,
                y: Math.random() * height,
                radius: 1 + Math.random() * 2.5,
                color: Math.random() > 0.5 ? 'rgba(0, 242, 254, ' : 'rgba(255, 184, 0, ',
                alpha: 0.15 + Math.random() * 0.45,
                vx: (Math.random() - 0.5) * 0.4,
                vy: (Math.random() - 0.5) * 0.4
            });
        }

        function renderBg() {
            ctx.clearRect(0, 0, width, height);
            for (let i = 0; i < particles.length; i++) {
                const p = particles[i];
                p.x += p.vx;
                p.y += p.vy;

                if (p.x < 0) p.x = width;
                if (p.x > width) p.x = 0;
                if (p.y < 0) p.y = height;
                if (p.y > height) p.y = 0;

                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fillStyle = p.color + p.alpha + ')';
                ctx.fill();
            }
            requestAnimationFrame(renderBg);
        }
        renderBg();
    }
});
