require('dotenv').config();

const config = {
    // Server configuration
    PORT: process.env.PORT || 3000,
    NODE_ENV: process.env.NODE_ENV || 'development',
    
    // LinkedIn credentials
    LINKEDIN_EMAIL: process.env.LINKEDIN_EMAIL,
    LINKEDIN_PASSWORD: process.env.LINKEDIN_PASSWORD,
    
    // Browser settings
    HEADLESS: process.env.HEADLESS !== 'false', // Default to true, set to 'false' to see browser
    
    // API settings
    MAX_CONCURRENT_REQUESTS: parseInt(process.env.MAX_CONCURRENT_REQUESTS) || 3,
    REQUEST_TIMEOUT: parseInt(process.env.REQUEST_TIMEOUT) || 300000, // 5 minutes
    
    // File settings
    MAX_FILE_AGE_HOURS: parseInt(process.env.MAX_FILE_AGE_HOURS) || 24,
    CLEANUP_INTERVAL_HOURS: parseInt(process.env.CLEANUP_INTERVAL_HOURS) || 6,
    
    // Rate limiting
    RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 900000, // 15 minutes
    RATE_LIMIT_MAX_REQUESTS: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 10,
    
    // Security
    API_KEY: process.env.API_KEY,
    
    // Logging
    LOG_LEVEL: process.env.LOG_LEVEL || 'info'
};

// Validation
const requiredEnvVars = ['LINKEDIN_EMAIL', 'LINKEDIN_PASSWORD'];
const missingVars = requiredEnvVars.filter(varName => !config[varName]);

if (missingVars.length > 0) {
    console.error('Missing required environment variables:', missingVars.join(', '));
    if (process.env.NODE_ENV !== 'test') {
        process.exit(1);
    }
}

module.exports = config;