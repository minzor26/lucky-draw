/**
 * BILINGUAL TRANSLATION ENGINE (English <-> Hindi)
 * Preserves exact original English DOM strings and switches all UI text cleanly
 * without changing wheel layout, prize names, or product images.
 */

(function () {
    const STORAGE_KEY = 'rsm_lang';

    const HI_STRINGS = {
        // Navigation & Header
        'nav.home': 'होम',
        'nav.howItWorks': 'कैसे खेलें',
        'nav.enter': 'भाग लें',
        'nav.luckyDraw': 'लकी ड्रॉ',
        'nav.prizes': 'पुरस्कार',
        'nav.winners': 'विजेता',
        'nav.faqs': 'सवाल-जवाब',
        'header.enterNow': 'अभी भाग लें',
        'sound.on': 'साउंड चालू',
        'sound.off': 'साउंड बंद',

        // Hero Section
        'hero.badge': 'RS MOBILE SEONI विशेष अभियान • सीमित समय के लिए',
        'hero.titleHtml': 'लकी <span class="text-gradient-gold">ड्रॉ</span>',
        'hero.subtitle': 'कुछ शानदार जीतने का आपका सुनहरा मौका',
        'hero.desc': 'अभियान में शामिल हों, लकी ड्रॉ में भाग लें और अपना पुरस्कार जानें। फ्लैगशिप टेक उपहारों के साथ तुरंत और निष्पक्ष उत्सव का अनुभव करें।',
        'hero.ctaEnter': 'अभी भाग लें',
        'hero.ctaHow': 'कैसे खेलें',
        'hero.trust1': '100% मुफ्त प्रवेश',
        'hero.trust2': 'तुरंत पुरस्कार सत्यापन',
        'hero.trust3': 'आधिकारिक प्रीमियम उपहार',
        'hero.grandReward': 'भव्य पुरस्कार',
        'hero.satAudio': 'प्रीमियम ऑडियो',
        'hero.satSpecial': 'स्पेशल गिफ्ट',
        'hero.satParty': 'पार्टी ऑडियो',

        // Countdown Section
        'countdown.label': 'अभियान की अंतिम तिथि',
        'countdown.heading': 'लकी ड्रॉ समाप्त होने में',
        'countdown.liveHtml': '<span class="status-dot"></span> लाइव अभियान',
        'countdown.closedHtml': '<span class="status-dot closed"></span> अभियान समाप्त',
        'countdown.days': 'दिन',
        'countdown.hours': 'घंटे',
        'countdown.minutes': 'मिनट',
        'countdown.seconds': 'सेकंड',

        // How It Works
        'how.tag': 'भागीदारी प्रक्रिया',
        'how.title': 'यह कैसे काम करता है',
        'how.subtitle': 'आपके और शानदार पुरस्कारों के बीच तीन आसान कदम। किसी खरीदारी की आवश्यकता नहीं।',
        'how.step1Num': 'कदम 01',
        'how.step1Title': 'रजिस्टर करें',
        'how.step1Desc': 'अपना विवरण भरें और अभियान में शामिल हों। आधिकारिक लकी ड्रॉ एंट्री टिकट पाने के लिए जानकारी सत्यापित करें।',
        'how.step2Num': 'कदम 02',
        'how.step2Title': 'स्पिन करें',
        'how.step2Desc': 'लकी ड्रॉ में भाग लें। इंटरैक्टिव प्राइज़ व्हील घुमाएं और रोमांचक अनुभव का आनंद लें।',
        'how.step3Num': 'कदम 03',
        'how.step3Title': 'जीतें',
        'how.step3Desc': 'जानें कि आपने कौन सा पुरस्कार जीता है। तुरंत डिजिटल वाउचर कोड या उपहार क्लेम करें।',

        // Participation Form
        'form.badge': '⚡ तुरंत एंट्री पास',
        'form.title': 'अपनी किस्मत आज़माने के लिए तैयार हैं?',
        'form.desc': 'अपना लकी ड्रॉ स्पिन अनलॉक करने के लिए नीचे दिया गया छोटा फॉर्म भरें।',
        'form.nameLabelHtml': 'पूरा नाम <span class="required-star">*</span>',
        'form.namePlaceholder': 'जैसे: राहुल शर्मा',
        'form.mobileLabelHtml': 'मोबाइल नंबर <span class="required-star">*</span>',
        'form.mobilePlaceholder': '10-अंकों का मोबाइल नंबर',
        'form.billLabelHtml': 'बिल नंबर <span class="required-star">*</span>',
        'form.billPlaceholder': 'अपना बिल नंबर दर्ज करें (जैसे RSM-1024)',
        'form.submitBtn': 'अभी भाग लें',
        'form.verifyingPass': 'एंट्री पास सत्यापित हो रहा है...',

        // Lucky Draw Game Section
        'game.tag': 'इंटरैक्टिव व्हील',
        'game.title': 'द लकी ड्रॉ',
        'game.subtitle': 'एक सटीक डिजिटल पुरस्कार मशीन। अपनी किस्मत जानने के लिए स्पिन करें।',
        'game.verifiedEntry': '● सत्यापित एंट्री:',
        'game.statusReady': 'स्पिन के लिए तैयार',
        'game.statusVerifying': 'सत्यापित हो रहा है...',
        'game.statusSpinning': 'व्हील घूम रहा है...',
        'game.statusCompleted': 'ड्रॉ पूर्ण',
        'game.statusClosed': 'अभियान समाप्त',
        'game.drawBtnHtml': '<span>स्पिन</span><span>करें</span><span class="hub-subtext">टैप करें</span>',
        'game.doneBtnHtml': '<span>ड्रॉ</span><span>पूर्ण</span><span class="hub-subtext">समाप्त</span>',
        'game.noticeGuest': 'अपना लकी ड्रॉ अनलॉक करने के लिए ऊपर दिए गए फॉर्म में अपना विवरण दर्ज करें।',
        'game.noticeReady': 'आपकी एंट्री सत्यापित हो गई है! खेलने के लिए व्हील के बीच में "स्पिन करें" बटन दबाएं।',
        'game.noticeSpinning': 'ड्रॉ चल रहा है। शुभकामनाएं!',
        'game.noticeDone': 'बधाई हो! आपने अपना लकी ड्रॉ राउंड पूरा कर लिया है।',
        'game.noticeAlreadySpun': 'बिल नंबर {billNo} का उपयोग पहले ही स्पिन के लिए किया जा चुका है। दूसरा बिल नंबर आज़माने के लिए नीचे क्लिक करें।',

        // Prizes Section
        'prizes.tag': 'पुरस्कार संग्रह',
        'prizes.title': 'आप क्या जीत सकते हैं?',
        'prizes.subtitle': 'इस सीज़न के शानदार टेक उत्पाद और तुरंत मिलने वाले आकर्षक उपहार देखें।',
        'prizes.valueSuffix': 'कीमत',
        'prizes.verified': 'सत्यापित',

        // Highlight Section
        'highlight.vaultBadge': '100% निष्पक्ष प्रणाली',
        'highlight.vaultTitle': 'पूर्ण पारदर्शिता',
        'highlight.vaultDesc': 'प्रत्येक परिणाम सुरक्षित सर्वर सत्यापन और सटीक आवंटन नियम से तय होता है।',
        'highlight.tag': 'पारदर्शिता और विश्वास',
        'highlight.title': 'एक एंट्री। एक मौका। एक शानदार सरप्राइज।',
        'highlight.desc': 'हमारा RS Mobile Seoni लकी ड्रॉ अभियान हर सत्यापित ग्राहक को रोमांचक और निष्पक्ष अनुभव देने के लिए बनाया गया है।',
        'highlight.p1Title': 'शून्य प्रवेश शुल्क',
        'highlight.p1Text': 'भागीदारी पूरी तरह से नि:शुल्क है। किसी भुगतान विवरण की आवश्यकता नहीं है।',
        'highlight.p2Title': 'तुरंत डिजिटल सत्यापन',
        'highlight.p2Text': 'ड्रॉ पूरा होते ही आपका पुरस्कार क्लेम कोड तुरंत जारी कर दिया जाता है।',
        'highlight.p3Title': 'दुकान से तुरंत उपहार प्राप्ति',
        'highlight.p3Text': 'सभी विजेता अपने वाउचर कोड के साथ हमारे स्टोर से अपना उपहार प्राप्त कर सकते हैं।',

        // Winners Section
        'winners.tag': 'विजेताओं की सूची',
        'winners.title': 'विजेता',
        'winners.subtitle': 'उन प्रतिभागियों की लाइव सूची जिन्होंने अपनी किस्मत आज़माई और उपहार जीते।',
        'winners.wonLabel': 'जीता:',
        'winners.fallbackTitle': 'विजेताओं की घोषणा जल्द की जाएगी।',
        'winners.fallbackDesc': 'लकी ड्रॉ अभी जारी है। आगामी विजेताओं की सूची के लिए बने रहें।',

        // Terms & Conditions
        'terms.tag': 'नियम एवं शर्तें',
        'terms.title': 'नियम और शर्तें',
        'terms.subtitle': 'पात्रता, भागीदारी और पुरस्कार वितरण के आधिकारिक नियम पढ़ें।',
        'terms.t1Title': '1. पात्रता',
        'terms.t1Body': 'RS Mobile Seoni लकी ड्रॉ अभियान में भाग लेने के लिए प्रतिभागी की आयु 18 वर्ष या उससे अधिक होनी चाहिए। आयोजक संस्थान के कर्मचारी और उनके निकट संबंधी मुख्य पुरस्कारों के पात्र नहीं होंगे।',
        'terms.t2Title': '2. भाग कैसे लें',
        'terms.t2Body': 'भाग लेने के लिए, प्रतिभागियों को आधिकारिक पंजीकरण फॉर्म में अपना पूरा नाम, 10-अंकों का मोबाइल नंबर और बिल नंबर सही से भरना होगा। प्रत्येक प्रतिभागी को एक यूनिक टिकट आईडी मिलती है।',
        'terms.t3Title': '3. लकी ड्रॉ नियम',
        'terms.t3Body': 'प्रत्येक यूनिक बिल नंबर पर केवल एक ही बार पुरस्कार व्हील घुमाने की अनुमति है। एक ही मोबाइल नंबर से अलग-अलग बिल नंबरों द्वारा भाग लिया जा सकता है। किसी भी प्रकार की धोखाधड़ी या बॉट के उपयोग पर प्रविष्टि रद्द कर दी जाएगी।',
        'terms.t4Title': '4. पुरस्कार वितरण',
        'terms.t4Body': 'पुरस्कार घोषित नियमों के अनुसार वितरित किए जाते हैं। सत्यापन के बाद सभी भौतिक उपहार विजेता को प्रदान किए जाते हैं।',
        'terms.t5Title': '5. विजेता चयन',
        'terms.t5Body': 'विजेताओं का चयन हमारे सुरक्षित बैकएंड आवंटन सिस्टम द्वारा किया जाता है। व्हील रुकने पर प्रदर्शित परिणाम अंतिम और मान्य होगा।',
        'terms.t6Title': '6. पुरस्कार क्लेम करना',
        'terms.t6Body': 'विजेताओं को ड्रॉ की तारीख से 30 दिनों के भीतर अपना यूनिक क्लेम वाउचर कोड और वैध पहचान पत्र दिखाकर पुरस्कार प्राप्त करना होगा।',
        'terms.t7Title': '7. अयोग्यता',
        'terms.t7Body': 'यदि कोई प्रतिभागी गलत जानकारी देता है या नियमों का उल्लंघन करता है, तो आयोजक के पास प्रविष्टि रद्द करने का अधिकार सुरक्षित है।',
        'terms.t8Title': '8. गोपनीयता और डेटा सुरक्षा',
        'terms.t8Body': 'आपकी व्यक्तिगत जानकारी केवल अभियान संचालन और पुरस्कार वितरण के लिए उपयोग की जाती है और इसे किसी तीसरे पक्ष को नहीं बेचा जाता।',
        'terms.t9Title': '9. सामान्य शर्तें',
        'terms.t9Body': 'तकनीकी कारणों से आयोजक अभियान में संशोधन या समाप्ति का अधिकार सुरक्षित रखते हैं।',

        // FAQs
        'faq.tag': 'सवाल-जवाब',
        'faq.title': 'अक्सर पूछे जाने वाले प्रश्न',
        'faq.subtitle': 'लकी ड्रॉ अभियान से जुड़े सामान्य प्रश्नों के तुरंत उत्तर पाएं।',
        'faq.q1Title': 'कौन भाग ले सकता है?',
        'faq.q1Body': '18 वर्ष या उससे अधिक आयु का कोई भी व्यक्ति जिसके पास वैध मोबाइल नंबर और बिल नंबर है, वह भाग ले सकता है।',
        'faq.q2Title': 'लकी ड्रॉ में प्रवेश कैसे करें?',
        'faq.q2Body': '"अपनी किस्मत आज़माने के लिए तैयार हैं?" सेक्शन में जाएं, अपना पूरा नाम, मोबाइल नंबर और बिल नंबर भरें और "अभी भाग लें" पर क्लिक करें।',
        'faq.q3Title': 'विजेता का चयन कैसे होता है?',
        'faq.q3Body': 'विजेता का चयन हमारे सुरक्षित सर्वर आवंटन सिस्टम और वेटेड लॉजिक द्वारा पूरी पारदर्शिता के साथ किया जाता है।',
        'faq.q4Title': 'क्या मैं एक से अधिक बार भाग ले सकता हूँ?',
        'faq.q4Body': 'प्रत्येक यूनिक बिल नंबर पर केवल एक ही स्पिन की अनुमति है। आप एक ही मोबाइल नंबर से अलग-अलग बिल नंबरों के साथ भाग ले सकते हैं।',
        'faq.q5Title': 'मुझे कैसे पता चलेगा कि मैं जीत गया?',
        'faq.q5Body': 'व्हील रुकते ही आपकी स्क्रीन पर एनिमेटेड पॉप-अप में आपके जीते हुए पुरस्कार और क्लेम वाउचर कोड की जानकारी तुरंत दिखाई देगी।',
        'faq.q6Title': 'मैं अपना पुरस्कार कैसे प्राप्त कर सकता हूँ?',
        'faq.q6Body': 'जीत की स्क्रीन पर "पुरस्कार क्लेम करें" पर क्लिक करें और अपना वाउचर कोड कॉपी करके हमारे RS Mobile Seoni स्टोर पर दिखाएं।',
        'faq.q7Title': 'विजेताओं की घोषणा कब होगी?',
        'faq.q7Body': 'तुरंत विजेताओं को स्पिन के साथ ही सूचित कर दिया जाता है और लाइव विजेता सेक्शन भी अपडेट होता रहता है।',

        // Modals
        'modal.congrats': 'बधाई हो! 🎉',
        'modal.youWon': 'आपने जीता',
        'modal.claimCodeLabel': 'क्लेम वाउचर कोड:',
        'modal.btnClaim': 'पुरस्कार क्लेम करें',
        'modal.btnSpinAnother': '🔄 दूसरे बिल नंबर से स्पिन करें',
        'modal.nonWinTitle': 'विशेष पुरस्कार प्रविष्टि!',
        'modal.nonWinMsg': 'भाग लेने के लिए धन्यवाद! आपका टिकट ग्रैंड फिनाले रैफल में शामिल कर लिया गया है।',
        'modal.backHome': 'होम पर जाएं',
        'claim.title': 'पुरस्कार क्लेम पास',
        'claim.desc': 'अपना उपहार सत्यापित करने और प्राप्त करने के लिए यह डिजिटल वाउचर दिखाएं या सेव करें।',
        'claim.codeLabel': 'वाउचर कोड:',
        'claim.participantLabel': 'प्रतिभागी:',
        'claim.prizeLabel': 'आवंटित पुरस्कार:',
        'claim.statusVal': '● सत्यापित और आरक्षित',
        'claim.btnCopy': 'क्लेम कोड कॉपी करें',
        'claim.btnPrint': 'वाउचर प्रिंट करें',
        'claim.copied': 'क्लिपबोर्ड पर कॉपी हो गया! ✓',

        // Footer
        'footer.desc': 'RS Mobile Seoni द्वारा एक आधुनिक, इंटरैक्टिव और निष्पक्ष लकी ड्रॉ अभियान प्लेटफॉर्म। शामिल हों, खेलें और शानदार उपहार जीतें।',
        'footer.quickLinks': 'त्वरित लिंक',
        'footer.legalRules': 'नियम एवं कानून',
        'footer.contact': 'संपर्क सहायता',
        'footer.privacy': 'गोपनीयता नीति',
        'footer.adminPortal': '🔐 स्टाफ एडमिन पोर्टल',
        'footer.copyright': '© 2026 RS Mobile Seoni। सर्वाधिकार सुरक्षित।',
        'footer.mechanics': 'प्रक्रिया: प्रवेश → खेलें → जीतें',

        // Dynamic JS Alerts & Messages
        'alert.campaignClosed': 'अभियान समाप्त हो चुका है। आपकी रुचि के लिए धन्यवाद!',
        'alert.nameError': 'कृपया अपना पूरा नाम दर्ज करें (कम से कम 2 अक्षर)।',
        'alert.mobileError': 'कृपया मान्य 10-अंकों का मोबाइल नंबर दर्ज करें।',
        'alert.billError': 'कृपया अपना बिल नंबर दर्ज करें।',
        'alert.billAlreadyUsed': 'इस बिल नंबर का उपयोग पहले ही स्पिन के लिए किया जा चुका है।',
        'alert.welcomeBack': 'यह बिल नंबर ({billNo}) पहले ही स्पिन के लिए उपयोग किया जा चुका है। कृपया नया बिल नंबर दर्ज करें।',
        'alert.regSuccess': 'पंजीकरण सफल! स्वागत है, {name}। आपका टिकट #{ticket} अनलॉक हो गया है।',
        'alert.registerFirst': 'कृपया अपना लकी ड्रॉ अनलॉक करने के लिए पहले पंजीकरण फॉर्म पूरा करें!',
        'alert.alreadyUsed': 'आप पहले ही अपना लकी ड्रॉ मौका उपयोग कर चुके हैं। भाग लेने के लिए धन्यवाद!',
        'alert.readyNext': 'अगले स्पिन के लिए तैयार! नए प्रतिभागी का नाम, मोबाइल और बिल नंबर दर्ज करें।',
        'alert.campaignEndedModal': 'अभियान समाप्त हो गया है। भाग लेने के लिए धन्यवाद!',
        'alert.outOfStock': 'अभी सभी पुरस्कारों का स्टॉक समाप्त हो चुका है। कृपया RS Mobile Seoni एडमिन से संपर्क करें।',
        'winners.timeMins': 'मिनट पहले',
        'winners.timeHour': 'घंटा पहले',
        'winners.timeHours': 'घंटे पहले'
    };

    const originals = new WeakMap();
    let currentLang = localStorage.getItem(STORAGE_KEY) === 'hi' ? 'hi' : 'en';
    const listeners = [];

    function snapshotOriginal(el, attr) {
        if (!originals.has(el)) {
            originals.set(el, {});
        }
        const store = originals.get(el);
        if (attr === 'html' && store.html === undefined) {
            store.html = el.innerHTML;
        } else if (attr === 'text' && store.text === undefined) {
            store.text = el.textContent;
        } else if (attr === 'placeholder' && store.placeholder === undefined) {
            store.placeholder = el.getAttribute('placeholder') || '';
        }
        return store;
    }

    function applyDomTranslations(lang) {
        document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';

        document.querySelectorAll('[data-i18n]').forEach(el => {
            const key = el.getAttribute('data-i18n');
            const orig = snapshotOriginal(el, 'text');
            if (lang === 'hi' && HI_STRINGS[key]) {
                el.textContent = HI_STRINGS[key];
            } else {
                el.textContent = orig.text;
            }
        });

        document.querySelectorAll('[data-i18n-html]').forEach(el => {
            const key = el.getAttribute('data-i18n-html');
            const orig = snapshotOriginal(el, 'html');
            if (lang === 'hi' && HI_STRINGS[key]) {
                el.innerHTML = HI_STRINGS[key];
            } else {
                el.innerHTML = orig.html;
            }
        });

        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            const key = el.getAttribute('data-i18n-placeholder');
            const orig = snapshotOriginal(el, 'placeholder');
            if (lang === 'hi' && HI_STRINGS[key]) {
                el.setAttribute('placeholder', HI_STRINGS[key]);
            } else {
                el.setAttribute('placeholder', orig.placeholder);
            }
        });

        // Sync switcher buttons
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-lang') === lang);
        });
    }

    function formatTemplate(str, vars) {
        if (!vars) return str;
        return String(str).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : `{${k}}`));
    }

    const EN_DYNAMIC = {
        'sound.on': 'Sound On',
        'sound.off': 'Sound Off',
        'countdown.liveHtml': '<span class="status-dot"></span> LIVE CAMPAIGN',
        'countdown.closedHtml': '<span class="status-dot closed"></span> CAMPAIGN CLOSED',
        'form.submitBtn': 'PARTICIPATE NOW',
        'form.verifyingPass': 'VERIFYING ENTRY PASS...',
        'game.statusReady': 'READY TO DRAW',
        'game.statusVerifying': 'VERIFYING...',
        'game.statusSpinning': 'SPINNING...',
        'game.statusCompleted': 'DRAW COMPLETED',
        'game.statusClosed': 'CAMPAIGN CLOSED',
        'game.drawBtnHtml': '<span>DRAW</span><span>NOW</span><span class="hub-subtext">TAP TO SPIN</span>',
        'game.doneBtnHtml': '<span>DRAW</span><span>DONE</span><span class="hub-subtext">COMPLETED</span>',
        'game.noticeGuest': 'Please enter your details in the participation form above to unlock the lucky draw.',
        'game.noticeReady': 'Your entry is verified! Click "DRAW NOW" in the center of the wheel to play.',
        'game.noticeSpinning': 'The draw is in progress. Good luck!',
        'game.noticeDone': 'Congratulations! You have completed your lucky draw turn.',
        'game.noticeAlreadySpun': 'Bill Number {billNo} has already been used for the Spin. Want to try another Bill No? Click "Spin with another Bill No" below.',
        'prizes.valueSuffix': 'Value',
        'prizes.verified': 'Verified',
        'winners.wonLabel': 'Won:',
        'claim.copied': 'COPIED TO CLIPBOARD! ✓',
        'alert.campaignClosed': 'The campaign has closed. Thank you for your interest!',
        'alert.nameError': 'Please enter your full name (minimum 2 characters).',
        'alert.mobileError': 'Please enter a valid 10-digit mobile number.',
        'alert.billError': 'Please enter your Bill No.',
        'alert.billAlreadyUsed': 'This Bill Number has already been used for the Spin.',
        'alert.welcomeBack': 'This Bill Number ({billNo}) has already been used for the Spin.',
        'alert.regSuccess': 'Registration successful! Welcome, {name}. Your ticket #{ticket} has been unlocked.',
        'alert.registerFirst': 'Please complete your registration first to unlock your lucky draw entry!',
        'alert.alreadyUsed': 'You have already used your lucky draw entry. Thank you for participating!',
        'alert.readyNext': 'Ready for next spin! Enter new participant name, mobile number, and bill no.',
        'alert.campaignEndedModal': 'The campaign has ended. Thank you for your participation!',
        'alert.outOfStock': 'All prizes are currently out of stock. Please contact RS Mobile Seoni admin.'
    };

    window.I18N = {
        getLang() {
            return currentLang;
        },
        setLang(lang) {
            currentLang = lang === 'hi' ? 'hi' : 'en';
            localStorage.setItem(STORAGE_KEY, currentLang);
            applyDomTranslations(currentLang);
            listeners.forEach(fn => {
                try { fn(currentLang); } catch (e) {}
            });
        },
        onChange(fn) {
            if (typeof fn === 'function') listeners.push(fn);
        },
        t(key, vars) {
            const table = currentLang === 'hi' ? HI_STRINGS : EN_DYNAMIC;
            const raw = table[key] || EN_DYNAMIC[key] || HI_STRINGS[key] || key;
            return formatTemplate(raw, vars);
        },
        translateTime(timeStr) {
            if (currentLang !== 'hi' || !timeStr) return timeStr;
            return String(timeStr)
                .replace(/\bmins ago\b/i, HI_STRINGS['winners.timeMins'])
                .replace(/\bhour ago\b/i, HI_STRINGS['winners.timeHour'])
                .replace(/\bhours ago\b/i, HI_STRINGS['winners.timeHours']);
        },
        init() {
            applyDomTranslations(currentLang);
            document.querySelectorAll('.lang-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.setLang(btn.getAttribute('data-lang'));
                });
            });
        }
    };
})();
