const fs = require('fs').promises;
const path = require('path');
const logger = require('./logger');

class CookieManager {
    constructor() {
        this.sessionFile = path.join(__dirname, '../../sessions/linkedin_session.json');
    }

    /**
     * Import cookies from browser export
     * You can get cookies from browser dev tools or browser extensions
     */
    async importCookiesFromBrowser(cookiesData) {
        try {
            let cookies;
            
            // Handle different cookie formats
            if (typeof cookiesData === 'string') {
                // Try to parse as JSON first
                try {
                    cookies = JSON.parse(cookiesData);
                } catch (e) {
                    // If not JSON, try to parse as Netscape format or other formats
                    cookies = this.parseNetscapeCookies(cookiesData);
                }
            } else if (Array.isArray(cookiesData)) {
                cookies = cookiesData;
            } else {
                throw new Error('Invalid cookie data format');
            }

            // Convert to Playwright format if needed
            const playwrightCookies = this.convertToPlaywrightFormat(cookies);
            
            // Save cookies
            const sessionData = {
                cookies: playwrightCookies,
                timestamp: Date.now(),
                source: 'browser_import',
                userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
            };

            await fs.writeFile(this.sessionFile, JSON.stringify(sessionData, null, 2));
            logger.info('Cookies imported successfully from browser');
            
            return true;
        } catch (error) {
            logger.error('Failed to import cookies:', error);
            return false;
        }
    }

    /**
     * Convert browser cookies to Playwright format
     */
    convertToPlaywrightFormat(cookies) {
        return cookies.map(cookie => {
            // Handle different cookie formats
            if (cookie.name && cookie.value) {
                return {
                    name: cookie.name,
                    value: cookie.value,
                    domain: cookie.domain || '.linkedin.com',
                    path: cookie.path || '/',
                    expires: cookie.expires || cookie.expirationDate || -1,
                    httpOnly: cookie.httpOnly || false,
                    secure: cookie.secure || false,
                    sameSite: cookie.sameSite || 'Lax'
                };
            }
            return cookie;
        }).filter(cookie => cookie.name && cookie.value);
    }

    /**
     * Parse Netscape cookie format (used by some browser extensions)
     */
    parseNetscapeCookies(cookieString) {
        const cookies = [];
        const lines = cookieString.split('\n');
        
        for (const line of lines) {
            if (line.startsWith('#') || !line.trim()) continue;
            
            const parts = line.split('\t');
            if (parts.length >= 7) {
                cookies.push({
                    name: parts[5],
                    value: parts[6],
                    domain: parts[0],
                    path: parts[2],
                    secure: parts[3] === 'TRUE',
                    expires: parseInt(parts[4]) > 0 ? parseInt(parts[4]) * 1000 : -1,
                    httpOnly: false
                });
            }
        }
        
        return cookies;
    }

    /**
     * Import cookies from a JSON file
     */
    async importFromFile(filePath) {
        try {
            const data = await fs.readFile(filePath, 'utf-8');
            return await this.importCookiesFromBrowser(data);
        } catch (error) {
            logger.error('Failed to import cookies from file:', error);
            return false;
        }
    }

    /**
     * Create a simple cookie input interface for manual entry
     */
    async createCookieTemplate() {
        const template = {
            instructions: "Replace the values below with your LinkedIn cookies",
            howToGetCookies: [
                "1. Open LinkedIn in your browser and log in",
                "2. Open Developer Tools (F12)",
                "3. Go to Application/Storage tab → Cookies → https://www.linkedin.com",
                "4. Copy the important cookies (li_at, JSESSIONID, li_a, etc.)",
                "5. Fill in the template below"
            ],
            cookies: [
                {
                    name: "li_at",
                    value: "YOUR_LI_AT_VALUE_HERE",
                    domain: ".linkedin.com",
                    path: "/",
                    secure: true,
                    httpOnly: true
                },
                {
                    name: "JSESSIONID", 
                    value: "YOUR_JSESSIONID_VALUE_HERE",
                    domain: ".linkedin.com",
                    path: "/",
                    secure: true,
                    httpOnly: false
                },
                {
                    name: "li_a",
                    value: "YOUR_LI_A_VALUE_HERE", 
                    domain: ".linkedin.com",
                    path: "/",
                    secure: true,
                    httpOnly: true
                }
            ]
        };

        const templatePath = path.join(__dirname, '../../sessions/cookie_template.json');
        await fs.writeFile(templatePath, JSON.stringify(template, null, 2));
        logger.info(`Cookie template created at: ${templatePath}`);
        
        return templatePath;
    }

    /**
     * Quick setup with the most important LinkedIn cookies
     */
    async quickSetup(liAt, jsessionId, liA = null) {
        const cookies = [
            {
                name: 'li_at',
                value: liAt,
                domain: '.linkedin.com',
                path: '/',
                secure: true,
                httpOnly: true,
                sameSite: 'None'
            },
            {
                name: 'JSESSIONID',
                value: jsessionId,
                domain: '.linkedin.com', 
                path: '/',
                secure: true,
                httpOnly: false,
                sameSite: 'None'
            }
        ];

        if (liA) {
            cookies.push({
                name: 'li_a',
                value: liA,
                domain: '.linkedin.com',
                path: '/',
                secure: true, 
                httpOnly: true,
                sameSite: 'None'
            });
        }

        return await this.importCookiesFromBrowser(cookies);
    }
}

module.exports = CookieManager;