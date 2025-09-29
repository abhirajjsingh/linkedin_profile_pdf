const config = require('../utils/config');
const logger = require('../utils/logger');

const authMiddleware = (req, res, next) => {
    // Skip auth if no API key is configured
    if (!config.API_KEY) {
        return next();
    }

    const apiKey = req.headers['x-api-key'] || req.query.apiKey;
    
    if (!apiKey) {
        logger.warn(`API request without key from ${req.ip}`);
        return res.status(401).json({
            error: 'API key required',
            message: 'Please provide an API key in the X-API-Key header or apiKey query parameter'
        });
    }

    if (apiKey !== config.API_KEY) {
        logger.warn(`Invalid API key attempt from ${req.ip}: ${apiKey}`);
        return res.status(401).json({
            error: 'Invalid API key',
            message: 'The provided API key is not valid'
        });
    }

    next();
};

module.exports = authMiddleware;