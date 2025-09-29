const fs = require('fs').promises;
const path = require('path');
const logger = require('./logger');

class SessionManager {
    constructor() {
        this.sessionDir = path.join(__dirname, '../../sessions');
        this.sessionFile = path.join(this.sessionDir, 'linkedin_session.json');
        this.lockFile = path.join(this.sessionDir, 'session.lock');
    }

    async ensureSessionDir() {
        try {
            await fs.access(this.sessionDir);
        } catch (error) {
            await fs.mkdir(this.sessionDir, { recursive: true });
        }
    }

    async acquireLock() {
        let attempts = 0;
        const maxAttempts = 30; // 30 seconds timeout
        
        while (attempts < maxAttempts) {
            try {
                await fs.writeFile(this.lockFile, process.pid.toString(), { flag: 'wx' });
                return true;
            } catch (error) {
                if (error.code === 'EEXIST') {
                    // Lock file exists, check if process is still running
                    try {
                        const pidStr = await fs.readFile(this.lockFile, 'utf-8');
                        const pid = parseInt(pidStr);
                        
                        // Try to check if process is still running
                        try {
                            process.kill(pid, 0);
                            // Process is running, wait
                            await new Promise(resolve => setTimeout(resolve, 1000));
                            attempts++;
                        } catch (killError) {
                            // Process not running, remove stale lock
                            await fs.unlink(this.lockFile);
                        }
                    } catch (readError) {
                        // Can't read lock file, assume stale
                        await fs.unlink(this.lockFile);
                    }
                } else {
                    throw error;
                }
            }
        }
        
        throw new Error('Failed to acquire session lock after 30 seconds');
    }

    async releaseLock() {
        try {
            await fs.unlink(this.lockFile);
        } catch (error) {
            logger.warn('Failed to release session lock:', error.message);
        }
    }

    async saveSession(cookies) {
        await this.ensureSessionDir();
        await this.acquireLock();
        
        try {
            const sessionData = {
                cookies,
                timestamp: Date.now(),
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            };
            
            await fs.writeFile(this.sessionFile, JSON.stringify(sessionData, null, 2));
            logger.info('Session saved successfully');
        } finally {
            await this.releaseLock();
        }
    }

    async loadSession() {
        await this.ensureSessionDir();
        
        try {
            const sessionData = await fs.readFile(this.sessionFile, 'utf-8');
            const parsed = JSON.parse(sessionData);
            
            // Check if session is not too old (24 hours)
            const maxAge = 24 * 60 * 60 * 1000; // 24 hours in milliseconds
            if (Date.now() - parsed.timestamp > maxAge) {
                logger.warn('Session is too old, will need to re-authenticate');
                return null;
            }
            
            return parsed;
        } catch (error) {
            if (error.code === 'ENOENT') {
                logger.info('No existing session found');
            } else {
                logger.warn('Failed to load session:', error.message);
            }
            return null;
        }
    }

    async clearSession() {
        try {
            await fs.unlink(this.sessionFile);
            logger.info('Session cleared successfully');
        } catch (error) {
            if (error.code !== 'ENOENT') {
                logger.warn('Failed to clear session:', error.message);
            }
        }
    }

    async isSessionValid(page) {
        try {
            // Try a simple check first - just see if we can access LinkedIn
            await page.goto('https://www.linkedin.com/feed', { 
                waitUntil: 'domcontentloaded',
                timeout: 15000 
            });
            
            // Wait a moment for the page to load
            await page.waitForTimeout(3000);
            
            // Check multiple indicators that we're logged in
            const indicators = await page.evaluate(() => {
                const checks = {
                    hasGlobalNav: !!document.querySelector('.global-nav'),
                    hasProfileLink: !!document.querySelector('a[href*="/in/"]'),
                    hasMe: !!document.querySelector('.global-nav__me'),
                    notOnLoginPage: !document.querySelector('input[name="session_key"]'),
                    currentUrl: window.location.href
                };
                return checks;
            });
            
            // If we're redirected to login page, definitely not logged in
            if (indicators.currentUrl.includes('/login') || 
                indicators.currentUrl.includes('/checkpoint')) {
                return false;
            }
            
            // If we have at least 2 positive indicators, consider it valid
            const positiveIndicators = [
                indicators.hasGlobalNav,
                indicators.hasProfileLink, 
                indicators.hasMe,
                indicators.notOnLoginPage
            ].filter(Boolean).length;
            
            return positiveIndicators >= 2;
            
        } catch (error) {
            console.log('Session validation error (might be okay):', error.message);
            
            // If there's an error but we're not on login page, assume it's valid
            try {
                const url = page.url();
                return !url.includes('/login') && !url.includes('/checkpoint');
            } catch (e) {
                return false;
            }
        }
    }
}

module.exports = SessionManager;