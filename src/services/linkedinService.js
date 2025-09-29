const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');
const logger = require('../utils/logger');
const config = require('../utils/config');
const SessionManager = require('../utils/sessionManager');
const CookieManager = require('../utils/cookieManager');

class LinkedInService {
    constructor() {
        this.browser = null;
        this.page = null;
        this.isLoggedIn = false;
        this.sessionManager = new SessionManager();
        this.cookieManager = new CookieManager();
        this.loginMethod = 'cookies'; // Prefer cookies over credentials
    }

    async init() {
        try {
            // Launch browser with stealth mode
            this.browser = await chromium.launch({
                headless: config.HEADLESS,
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-accelerated-2d-canvas',
                    '--no-first-run',
                    '--no-zygote',
                    '--disable-gpu',
                    '--disable-web-security',
                    '--disable-blink-features=AutomationControlled',
                    '--disable-features=VizDisplayCompositor'
                ]
            });

            const context = await this.browser.newContext({
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                viewport: { width: 1366, height: 768 },
                extraHTTPHeaders: {
                    'Accept-Language': 'en-US,en;q=0.9'
                }
            });

            this.page = await context.newPage();
            
            // Add more stealth measures
            await this.page.addInitScript(() => {
                Object.defineProperty(navigator, 'webdriver', {
                    get: () => undefined,
                });
            });

            // Load existing session if available
            await this.loadSession();
            
            logger.info('LinkedIn service initialized successfully');
        } catch (error) {
            logger.error('Failed to initialize LinkedIn service:', error);
            throw error;
        }
    }

    async loadSession() {
        try {
            const sessionData = await this.sessionManager.loadSession();
            
            if (sessionData && sessionData.cookies && sessionData.cookies.length > 0) {
                await this.page.context().addCookies(sessionData.cookies);
                logger.info('Session loaded successfully');
                
                // Verify session is still valid
                const isValid = await this.sessionManager.isSessionValid(this.page);
                
                if (isValid) {
                    this.isLoggedIn = true;
                    logger.info('Session is valid, user is logged in');
                } else {
                    logger.warn('Session expired, need to login again');
                    this.isLoggedIn = false;
                    await this.sessionManager.clearSession();
                }
            }
        } catch (error) {
            logger.warn('Failed to load session:', error.message);
            this.isLoggedIn = false;
        }
    }

    async saveSession() {
        try {
            const cookies = await this.page.context().cookies();
            await this.sessionManager.saveSession(cookies);
            logger.info('Session saved successfully');
        } catch (error) {
            logger.error('Failed to save session:', error);
        }
    }

    async login(email, password) {
        try {
            if (this.isLoggedIn) {
                logger.info('Already logged in, skipping login');
                return true;
            }

            // First try cookie-based authentication
            logger.info('Attempting cookie-based authentication first...');
            const cookieLoginSuccess = await this.loginWithCookies();
            
            if (cookieLoginSuccess) {
                logger.info('Cookie-based authentication successful');
                return true;
            }

            // If cookies fail, let's try a manual approach in visible browser
            logger.info('Cookie authentication failed. Opening LinkedIn login in visible browser...');
            logger.info('You may need to manually complete login, verification, or CAPTCHA.');
            
            return await this.manualLoginAssist(email, password);

        } catch (error) {
            logger.error('Login error:', error);
            return false;
        }
    }

    async manualLoginAssist(email, password) {
        try {
            logger.info('Opening LinkedIn login page for manual assistance...');
            
            // Navigate to LinkedIn login
            await this.page.goto('https://www.linkedin.com/login', {
                waitUntil: 'domcontentloaded',
                timeout: 30000
            });
            
            // Pre-fill the credentials to help
            try {
                await this.page.waitForSelector('input[name="session_key"]', { timeout: 10000 });
                await this.page.fill('input[name="session_key"]', email);
                await this.page.fill('input[name="session_password"]', password);
                logger.info('Credentials pre-filled. Please complete login manually in the browser window.');
            } catch (e) {
                logger.info('Could not pre-fill credentials. Please login manually in the browser window.');
            }
            
            // Wait for user to complete login manually
            logger.info('Waiting for manual login completion... (60 seconds timeout)');
            logger.info('Please complete any verification, CAPTCHA, or 2FA in the browser window.');
            
            // Wait for either success indicators or timeout
            let attempts = 0;
            const maxAttempts = 20; // 60 seconds total (3 seconds each)
            
            while (attempts < maxAttempts) {
                try {
                    // Check if we've been redirected away from login
                    const currentUrl = this.page.url();
                    
                    if (!currentUrl.includes('/login') && !currentUrl.includes('/checkpoint')) {
                        // Try to check if we're logged in
                        const isValid = await this.sessionManager.isSessionValid(this.page);
                        if (isValid) {
                            this.isLoggedIn = true;
                            await this.saveSession();
                            logger.info('Manual login successful!');
                            return true;
                        }
                    }
                    
                    await this.page.waitForTimeout(3000);
                    attempts++;
                } catch (error) {
                    logger.warn('Error during manual login check:', error.message);
                    attempts++;
                }
            }
            
            logger.warn('Manual login timeout. Please try again.');
            return false;
            
        } catch (error) {
            logger.error('Manual login assist failed:', error);
            return false;
        }
    }

    async loginWithCookies() {
        try {
            const sessionData = await this.sessionManager.loadSession();
            
            if (!sessionData || !sessionData.cookies || sessionData.cookies.length === 0) {
                logger.info('No valid session cookies found');
                return false;
            }

            logger.info(`Loading ${sessionData.cookies.length} cookies into browser context`);
            
            // Load cookies into the browser context
            await this.page.context().addCookies(sessionData.cookies);
            
            // Test if cookies work by visiting LinkedIn - be more patient
            logger.info('Testing cookies by visiting LinkedIn feed...');
            await this.page.goto('https://www.linkedin.com/feed', { 
                waitUntil: 'domcontentloaded',
                timeout: 30000 
            });
            
            // Wait a bit more for the page to fully load
            await this.page.waitForTimeout(5000);
            
            // Check if we're logged in with more lenient validation
            const isValid = await this.sessionManager.isSessionValid(this.page);
            logger.info(`Session validation result: ${isValid}`);
            
            if (isValid) {
                this.isLoggedIn = true;
                logger.info('Cookie-based login successful');
                return true;
            } else {
                logger.warn('Cookies appear to be invalid or expired');
                const currentUrl = this.page.url();
                logger.info(`Current page URL: ${currentUrl}`);
                
                // Don't clear session immediately - maybe it's just slow
                if (currentUrl.includes('/login') || currentUrl.includes('/checkpoint')) {
                    await this.sessionManager.clearSession();
                }
                return false;
            }
        } catch (error) {
            logger.error('Error during login with cookies:', error);
            return false;
        }
    }

    async restoreSession() {
        try {
            logger.info('Attempting to restore session...');
            const restored = await this.loginWithCookies();
            if (!restored) {
                logger.warn('Session restoration failed - manual intervention may be required');
            }
            return restored;
        } catch (error) {
            logger.error('Error during session restoration:', error);
            return false;
        }
    }

    async loginWithCredentials(email, password) {
        try {
            logger.info('Starting credential-based LinkedIn login process');
            
            await this.page.goto('https://www.linkedin.com/login');
            logger.info('Navigated to LinkedIn login page');
            await this.page.waitForLoadState('networkidle', { timeout: 60000 });

            // Fill in credentials
            logger.info('Filling in credentials');
            await this.page.fill('input[name="session_key"]', email);
            await this.page.fill('input[name="session_password"]', password);

            // Click sign in button
            logger.info('Clicking sign in button');
            await this.page.click('button[type="submit"]');
            await this.page.waitForLoadState('networkidle', { timeout: 60000 });

            // Wait for potential redirect
            await this.page.waitForTimeout(5000);

            // Check for challenge/verification page
            const currentUrl = this.page.url();
            logger.info(`Current URL after login: ${currentUrl}`);
            
            if (currentUrl.includes('challenge')) {
                logger.warn('LinkedIn challenge detected. Manual verification may be required.');
                // Wait longer for manual intervention if needed
                await this.page.waitForTimeout(60000);
            }

            // Verify successful login
            const isLoggedIn = await this.page.$('.global-nav__me') !== null;
            
            if (isLoggedIn) {
                this.isLoggedIn = true;
                await this.saveSession();
                logger.info('Credential-based LinkedIn login successful');
                return true;
            } else {
                logger.error('Credential-based LinkedIn login failed - login elements not found');
                
                // Check if we're on an error page
                const errorElement = await this.page.$('.form__input--error');
                if (errorElement) {
                    const errorText = await errorElement.textContent();
                    logger.error(`LinkedIn login error: ${errorText}`);
                }
                
                return false;
            }
        } catch (error) {
            logger.error('LinkedIn credential login error:', error);
            return false;
        }
    }

    async generateProfilePDF(profileUrl, pdfOptions = {}) {
        try {
            if (!this.isLoggedIn) throw new Error('Not logged in to LinkedIn');
            logger.info(`[PDF] Start for ${profileUrl}`);

            // 1. Navigate to profile (lean waits)
            await this.page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
            // Ensure top
            await this.page.evaluate(() => window.scrollTo(0, 0));

            // 2. Wait core profile anchors (name + actions region)
            const coreSelectors = [
                'h1.inline',
                '.pv-text-details__left-panel',
                'button[aria-label="More actions"], button[id*="profile-overflow-action"]'
            ];
            await Promise.race(coreSelectors.map(sel => this.page.waitForSelector(sel, { timeout: 12000 }).catch(()=>null)));
            // Small buffer
            await this.page.waitForTimeout(1200);

            // Explicit wait for action bar container (best-effort)
            await this.page.waitForSelector('.pvs-profile-actions, .pv-top-card', { timeout: 8000 }).catch(()=>null);

            // 3. Find & click More button (deterministic list)
            // Normalize URL (LinkedIn sometimes redirects missing trailing slash)
            try {
                if (!/\/in\/.+\/$/.test(profileUrl)) {
                    // If we navigated to non-trailing slash form, ensure potential redirect settled
                    await this.page.waitForTimeout(800);
                }
            } catch(_) {}

            const moreSelectors = [
                'button[aria-label="More actions"]',
                'button[aria-label="More"]',
                'button[id*="profile-overflow-action"]',
                '.artdeco-dropdown__trigger[aria-label*="More" i]',
                'div.pvs-profile-actions button[aria-label*="More" i]',
                'div.pvs-profile-actions button:has-text("More")',
                'button:has-text("More")'
            ];

            let moreBtn = null;
            const start = Date.now();
            const DEADLINE = 15000; // 15s hard limit
            let attempt = 0;

            while (!moreBtn && (Date.now() - start) < DEADLINE) {
                attempt++;
                for (const sel of moreSelectors) {
                    try {
                        const el = await this.page.$(sel);
                        if (el && await el.isVisible()) {
                            // Stabilize: ensure it stays visible for a short period (avoid ephemeral placeholders)
                            const stable = await this.page.waitForFunction(e => !!e && e.offsetParent !== null, el, { timeout: 800 }).catch(()=>null);
                            if (stable) { moreBtn = el; break; }
                        }
                    } catch(_) {}
                }

                // Fallback: generic scan of buttons if still not found every 1.5s
                if (!moreBtn && attempt % 5 === 0) {
                    try {
                        const buttons = await this.page.$$('button');
                        for (const b of buttons) {
                            try {
                                const aria = (await b.getAttribute('aria-label')) || '';
                                const txt = ((await b.textContent()) || '').trim();
                                if (/^more( actions)?$/i.test(txt) || /more actions?/i.test(aria)) { moreBtn = b; break; }
                            } catch(_) {}
                        }
                    } catch(_) {}
                }

                if (moreBtn) break;

                // Small scroll jiggle to trigger lazy hydration
                await this.page.evaluate(() => { window.scrollBy(0, 60); window.scrollBy(0, -60); });
                await this.page.waitForTimeout(250);
            }

            if (!moreBtn) {
                // Capture diagnostics before failing
                try {
                    const htmlSnippet = await this.page.evaluate(() => {
                        const region = document.querySelector('.pvs-profile-actions') || document.querySelector('.pv-top-card');
                        return region ? region.innerHTML.slice(0, 2000) : 'actions region not found';
                    });
                    logger.warn('[PDF] More button not found. Actions region snippet (trimmed): ' + htmlSnippet);
                    const candidates = await this.page.evaluate(() => Array.from(document.querySelectorAll('button'))
                        .map(b => ({ txt: (b.innerText||'').trim(), aria: b.getAttribute('aria-label')||'', visible: !!(b.offsetParent) }))
                        .filter(o => /more/i.test(o.txt) || /more/i.test(o.aria)).slice(0,10));
                    logger.warn('[PDF] Candidate buttons: ' + JSON.stringify(candidates));
                } catch(_) {}
                throw new Error('More button not found');
            }

            // Ensure element in view & click
            await moreBtn.evaluate(b => b.scrollIntoView({ block: 'center' }));
            let clicked = false;
            for (let i=0; i<3 && !clicked; i++) {
                try {
                    // Re-confirm visibility using boundingBox (some elements are technically in DOM but zero-sized until hydration finishes)
                    const box = await moreBtn.boundingBox();
                    if (!box || box.height < 5 || box.width < 20) {
                        logger.warn(`[PDF] More button attempt ${i+1}: bounding box not ready (box=${JSON.stringify(box)})`);
                        await this.page.waitForTimeout(300);
                    }
                    await moreBtn.click({ timeout: 4000 });
                    clicked = true;
                } catch (clickErr) {
                    logger.warn(`[PDF] More click attempt ${i+1} failed: ${clickErr.message}`);
                    // Re-query a fresh visible element in case of re-render
                    for (const sel of moreSelectors) {
                        const fresh = await this.page.$(sel).catch(()=>null);
                        if (fresh && await fresh.isVisible()) { moreBtn = fresh; break; }
                    }
                    await this.page.waitForTimeout(350);
                }
            }
            if (!clicked) {
                logger.warn('[PDF] Falling back to force/coordinate click strategies for More button');
                // Strategy A: direct JS click on known selectors
                const forceResult = await this.page.evaluate(() => {
                    const sel = 'button[aria-label="More actions"], button[aria-label*="More" i], button[id*="profile-overflow-action"]';
                    const c = document.querySelector(sel);
                    if (c) { c.scrollIntoView({block:'center'}); c.click(); return true; }
                    return false;
                });
                if (forceResult) {
                    clicked = true;
                } else {
                    // Strategy B: coordinate click (in case overlay intercepts normal click)
                    try {
                        const fresh = await this.page.$('button[aria-label="More actions"], button[aria-label*="More" i]');
                        if (fresh) {
                            const box = await fresh.boundingBox();
                            if (box) {
                                await this.page.mouse.move(box.x + box.width/2, box.y + box.height/2);
                                await this.page.mouse.click(box.x + box.width/2, box.y + box.height/2);
                                clicked = true;
                            }
                        }
                    } catch(coordErr) {
                        logger.warn('[PDF] Coordinate click for More failed: ' + coordErr.message);
                    }
                }
                if (!clicked) {
                    // Strategy C: keyboard navigation (Tab through focusable buttons looking for aria-label)
                    try {
                        for (let i=0;i<15 && !clicked;i++) {
                            const focused = await this.page.evaluate(() => {
                                const a = document.activeElement; return a ? { tag:a.tagName, aria:a.getAttribute('aria-label')||'', text:(a.innerText||'').trim() } : null; });
                            if (focused && (/more/i.test(focused.aria) || /^more$/i.test(focused.text))) {
                                await this.page.keyboard.press('Enter'); clicked = true; break;
                            }
                            await this.page.keyboard.press('Tab');
                            await this.page.waitForTimeout(120);
                        }
                    } catch(kbErr) {
                        logger.warn('[PDF] Keyboard fallback failed: ' + kbErr.message);
                    }
                }
                if (!clicked) throw new Error('Failed to click More button (all strategies)');
            }

            // Wait for dropdown open (prefer direct content visibility / menu presence)
            try {
                await Promise.race([
                    this.page.waitForSelector('.artdeco-dropdown__content[aria-hidden="false"]', { timeout: 4000 }),
                    this.page.waitForSelector('.artdeco-dropdown__content:not([aria-hidden="true"])', { timeout: 4000 }),
                    this.page.waitForSelector('div[role="menu"]', { timeout: 4000 })
                ]);
            } catch (_) {
                logger.warn('[PDF] Dropdown visibility race timed out; proceeding to PDF option polling anyway');
            }
            // Small grace period for animation
            await this.page.waitForTimeout(300);

            // 4. Prepare to capture native download BEFORE clicking Save to PDF
            const downloadWait = this.page.waitForEvent('download', { timeout: 15000 }).catch(()=>null);

            // 5. Locate Save to PDF option
            const pdfSelectors = [
                'div[aria-label="Save to PDF"][role="button"]',
                'div[aria-label="Save to PDF"]',
                '.artdeco-dropdown__item[aria-label="Save to PDF"]',
                '.artdeco-dropdown__item:has-text("Save to PDF")',
                'text=Save to PDF'
            ];
            let pdfEl = null;
            const pdfStart = Date.now();
            while (!pdfEl && (Date.now() - pdfStart) < 7000) { // up to 7s polling
                for (const sel of pdfSelectors) {
                    try {
                        const candidate = await this.page.$(sel);
                        if (candidate && await candidate.isVisible()) { pdfEl = candidate; break; }
                    } catch(_) {}
                }
                if (pdfEl) break;
                // Fallback scan of dropdown items each loop
                try {
                    const items = await this.page.$$('.artdeco-dropdown__content .artdeco-dropdown__item');
                    for (const it of items) {
                        const aria = await it.getAttribute('aria-label');
                        const txt = (await it.textContent() || '').trim();
                        if ((aria && /save to pdf/i.test(aria)) || /save to pdf/i.test(txt)) { pdfEl = it; break; }
                    }
                } catch(_) {}
                if (!pdfEl) await this.page.waitForTimeout(250);
            }
            if (!pdfEl) throw new Error('Save to PDF option not found');

            // Click Save to PDF (attempt native download)
            await pdfEl.evaluate(e => e.scrollIntoView({ block: 'center' }));
            await Promise.all([
                // race click + possible nav (some accounts trigger intermediate overlay)
                pdfEl.click().catch(()=>{}),
                this.page.waitForTimeout(300) // brief sync
            ]);

            // 6. Await native download
            const download = await downloadWait;
            if (download) {
                const timestamp = Date.now();
                const fileName = `linkedin_profile_${timestamp}.pdf`;
                const dest = path.join(__dirname, '../../logs', fileName);
                await download.saveAs(dest);
                const stat = await fs.stat(dest);
                logger.info(`[PDF] Native download saved ${fileName} (${stat.size} bytes)`);
                return { success: true, native: true, fileName, filePath: dest, size: stat.size };
            }

            logger.warn('[PDF] Native download not detected, using fallback capture');

            // 7. Fallback: expand sections & generate print PDF
            try {
                await this.page.evaluate(() => {
                    document.querySelectorAll('button[aria-expanded="false"], button[aria-label*="Show more" i]')
                        .forEach(b => { try { b.click(); } catch(_){} });
                });
            } catch(_) {}

            // Scroll to load lazy sections
            await this.page.evaluate(async () => {
                const step = 800; let y = 0; while (y < document.body.scrollHeight) { window.scrollTo(0, y); y += step; await new Promise(r=>setTimeout(r,120)); }
                window.scrollTo(0,0);
            });
            await this.page.waitForTimeout(500);

            const ts = Date.now();
            const fallbackName = `linkedin_profile_${ts}.pdf`;
            const fallbackPath = path.join(__dirname, '../../logs', fallbackName);
            const pdfBuffer = await this.page.pdf({
                path: fallbackPath,
                format: pdfOptions.format || 'A4',
                printBackground: true,
                margin: { top: '16px', right: '16px', bottom: '16px', left: '16px' },
                preferCSSPageSize: true
            });
            logger.info(`[PDF] Fallback PDF created ${fallbackName} (${pdfBuffer.length} bytes)`);
            return { success: true, native: false, fileName: fallbackName, filePath: fallbackPath, size: pdfBuffer.length };

        } catch (err) {
            logger.error('[PDF] Failure:', err);
            try {
                const errShot = path.join(__dirname, '../../logs', `error_pdf_${Date.now()}.png`);
                await this.page.screenshot({ path: errShot, fullPage: true });
                logger.info(`[PDF] Error screenshot: ${errShot}`);
            } catch(_) {}
            throw err;
        }
    }

    async validateProfileUrl(url) {
        try {
            const urlObj = new URL(url);
            return urlObj.hostname === 'www.linkedin.com' && 
                   urlObj.pathname.startsWith('/in/');
        } catch (error) {
            return false;
        }
    }

    async close() {
        try {
            if (this.browser) {
                await this.browser.close();
                logger.info('Browser closed successfully');
            }
        } catch (error) {
            logger.error('Error closing browser:', error);
        }
    }

    async isHealthy() {
        try {
            return this.browser && this.page && !this.browser.isConnected() === false;
        } catch (error) {
            return false;
        }
    }
}

module.exports = LinkedInService;