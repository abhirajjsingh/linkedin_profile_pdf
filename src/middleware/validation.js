const { body, validationResult } = require('express-validator');
const logger = require('../utils/logger');

// Validation rules for PDF generation request
const validatePdfRequest = [
    body('profileUrl')
        .notEmpty()
        .withMessage('Profile URL is required')
        .isURL()
        .withMessage('Profile URL must be a valid URL')
        .matches(/^https:\/\/(www\.)?linkedin\.com\/in\/[\w-]+\/?$/)
        .withMessage('Profile URL must be a valid LinkedIn profile URL (e.g., https://www.linkedin.com/in/username)'),
    
    // Optional parameters
    body('options.format')
        .optional()
        .isIn(['A4', 'Letter', 'A3'])
        .withMessage('Format must be one of: A4, Letter, A3'),
    
    body('options.includeBackground')
        .optional()
        .isBoolean()
        .withMessage('includeBackground must be a boolean'),
    
    body('options.margin')
        .optional()
        .isObject()
        .withMessage('margin must be an object'),
    
    body('options.margin.top')
        .optional()
        .matches(/^\d+(px|mm|cm|in)$/)
        .withMessage('margin.top must be a valid CSS measurement (e.g., 20px, 2cm)'),
    
    body('options.margin.right')
        .optional()
        .matches(/^\d+(px|mm|cm|in)$/)
        .withMessage('margin.right must be a valid CSS measurement (e.g., 20px, 2cm)'),
    
    body('options.margin.bottom')
        .optional()
        .matches(/^\d+(px|mm|cm|in)$/)
        .withMessage('margin.bottom must be a valid CSS measurement (e.g., 20px, 2cm)'),
    
    body('options.margin.left')
        .optional()
        .matches(/^\d+(px|mm|cm|in)$/)
        .withMessage('margin.left must be a valid CSS measurement (e.g., 20px, 2cm)')
];

// Middleware to handle validation errors
const handleValidationErrors = (req, res, next) => {
    const errors = validationResult(req);
    
    if (!errors.isEmpty()) {
        const formattedErrors = errors.array().map(error => ({
            field: error.param,
            message: error.msg,
            value: error.value
        }));
        
        logger.warn(`Validation failed for ${req.method} ${req.path}:`, formattedErrors);
        
        return res.status(400).json({
            error: 'Validation failed',
            message: 'The request contains invalid data',
            details: formattedErrors
        });
    }
    
    next();
};

// Sanitize and normalize profile URL
const sanitizeProfileUrl = (req, res, next) => {
    if (req.body.profileUrl) {
        let url = req.body.profileUrl.trim();
        
        // Remove tracking parameters
        url = url.split('?')[0];
        
        // Ensure https
        if (!url.startsWith('https://')) {
            if (url.startsWith('http://')) {
                url = url.replace('http://', 'https://');
            } else if (!url.startsWith('//')) {
                url = 'https://' + url;
            }
        }
        
        // Ensure www
        if (!url.includes('www.linkedin.com')) {
            url = url.replace('linkedin.com', 'www.linkedin.com');
        }
        
        // Remove trailing slash for consistency
        url = url.replace(/\/$/, '');
        
        req.body.profileUrl = url;
        logger.debug(`Sanitized URL: ${url}`);
    }
    
    next();
};

// Rate limiting bypass for specific conditions
const rateLimitBypass = (req, res, next) => {
    // Skip rate limiting for health checks
    if (req.path === '/health') {
        req.skipRateLimit = true;
    }
    
    next();
};

// Request size limiter
const limitRequestSize = (maxSize = '10mb') => {
    return (req, res, next) => {
        const contentLength = req.headers['content-length'];
        
        if (contentLength) {
            const sizeInBytes = parseInt(contentLength);
            const maxSizeInBytes = parseSize(maxSize);
            
            if (sizeInBytes > maxSizeInBytes) {
                logger.warn(`Request too large: ${sizeInBytes} bytes (max: ${maxSizeInBytes})`);
                return res.status(413).json({
                    error: 'Request too large',
                    message: `Request size exceeds maximum allowed size of ${maxSize}`,
                    received: `${Math.round(sizeInBytes / 1024)}KB`,
                    maximum: maxSize
                });
            }
        }
        
        next();
    };
};

// Helper function to parse size strings
const parseSize = (sizeStr) => {
    const units = {
        'b': 1,
        'kb': 1024,
        'mb': 1024 * 1024,
        'gb': 1024 * 1024 * 1024
    };
    
    const match = sizeStr.toLowerCase().match(/^(\d+(?:\.\d+)?)\s*([kmg]?b)$/);
    if (!match) return 0;
    
    const [, size, unit] = match;
    return parseFloat(size) * units[unit];
};

// Security headers middleware
const securityHeaders = (req, res, next) => {
    // Prevent clickjacking
    res.setHeader('X-Frame-Options', 'DENY');
    
    // Prevent MIME type sniffing
    res.setHeader('X-Content-Type-Options', 'nosniff');
    
    // Enable XSS protection
    res.setHeader('X-XSS-Protection', '1; mode=block');
    
    // Referrer policy
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    
    next();
};

module.exports = {
    validatePdfRequest,
    handleValidationErrors,
    sanitizeProfileUrl,
    rateLimitBypass,
    limitRequestSize,
    securityHeaders
};