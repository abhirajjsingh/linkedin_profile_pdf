const rateLimit = require('express-rate-limit');
const config = require('../utils/config');
const logger = require('../utils/logger');

const createRateLimiter = () => {
    return rateLimit({
        windowMs: config.RATE_LIMIT_WINDOW_MS,
        max: config.RATE_LIMIT_MAX_REQUESTS,
        message: {
            error: 'Too many requests',
            message: `Too many requests from this IP, please try again later. Limit: ${config.RATE_LIMIT_MAX_REQUESTS} requests per ${Math.floor(config.RATE_LIMIT_WINDOW_MS / 60000)} minutes.`,
            retryAfter: Math.ceil(config.RATE_LIMIT_WINDOW_MS / 1000)
        },
        standardHeaders: true,
        legacyHeaders: false,
        handler: (req, res) => {
            logger.warn(`Rate limit exceeded for IP: ${req.ip}`);
            res.status(429).json({
                error: 'Too many requests',
                message: `Too many requests from this IP, please try again later. Limit: ${config.RATE_LIMIT_MAX_REQUESTS} requests per ${Math.floor(config.RATE_LIMIT_WINDOW_MS / 60000)} minutes.`,
                retryAfter: Math.ceil(config.RATE_LIMIT_WINDOW_MS / 1000)
            });
        },
        skip: (req) => {
            // Skip rate limiting for health checks
            return req.path === '/health';
        }
    });
};

module.exports = createRateLimiter;