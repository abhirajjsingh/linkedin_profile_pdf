const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const LinkedInService = require('../services/linkedinService');
const logger = require('../utils/logger');
const config = require('../utils/config');
const FileCleanup = require('../utils/fileCleanup');
const { 
    validatePdfRequest, 
    handleValidationErrors, 
    sanitizeProfileUrl,
    securityHeaders 
} = require('../middleware/validation');
const { catchAsync, LinkedInError, ServiceUnavailableError } = require('../utils/errorHandler');

const router = express.Router();
const linkedinService = new LinkedInService();
const fileCleanup = new FileCleanup();

// Apply security headers
router.use(securityHeaders);

let isInitialized = false;
let initializationPromise = null;
let activeRequests = 0;

// Initialize LinkedIn service
const initializeService = async () => {
    if (initializationPromise) {
        return initializationPromise;
    }

    initializationPromise = (async () => {
        try {
            logger.info('Initializing LinkedIn service...');
            await linkedinService.init();
            
            // Attempt login
            const loginSuccess = await linkedinService.login(
                config.LINKEDIN_EMAIL,
                config.LINKEDIN_PASSWORD
            );

            if (!loginSuccess) {
                throw new Error('Failed to login to LinkedIn');
            }

            // Start file cleanup service
            await fileCleanup.startCleanup();

            isInitialized = true;
            logger.info('LinkedIn service initialized successfully');
        } catch (error) {
            logger.error('Failed to initialize LinkedIn service:', error);
            isInitialized = false;
            throw error;
        }
    })();

    return initializationPromise;
};

// Middleware to ensure service is initialized
const ensureInitialized = async (req, res, next) => {
    if (!isInitialized) {
        try {
            await initializeService();
        } catch (error) {
            return res.status(503).json({
                error: 'Service unavailable',
                message: 'LinkedIn service is not initialized. Please try again later.',
                details: error.message
            });
        }
    }
    next();
};

// Middleware to track active requests
const trackRequests = (req, res, next) => {
    if (activeRequests >= config.MAX_CONCURRENT_REQUESTS) {
        return res.status(503).json({
            error: 'Service busy',
            message: `Server is handling maximum concurrent requests (${config.MAX_CONCURRENT_REQUESTS}). Please try again later.`,
            activeRequests
        });
    }
    
    activeRequests++;
    req.startTime = Date.now();
    
    // Cleanup when request finishes
    const cleanup = () => {
        activeRequests--;
        const duration = Date.now() - req.startTime;
        logger.info(`Request completed in ${duration}ms. Active requests: ${activeRequests}`);
    };
    
    res.on('finish', cleanup);
    res.on('close', cleanup);
    res.on('error', cleanup);
    
    next();
};

// Generate PDF from LinkedIn profile
router.post('/generate-pdf', 
    validatePdfRequest,
    handleValidationErrors,
    sanitizeProfileUrl,
    ensureInitialized, 
    trackRequests, 
    catchAsync(async (req, res) => {
        const { profileUrl, options = {} } = req.body;
        
        try {
            logger.info(`PDF generation requested for: ${profileUrl}`);

            // Set timeout for the request
            const timeout = setTimeout(() => {
                if (!res.headersSent) {
                    res.status(408).json({
                        error: 'Request timeout',
                        message: 'PDF generation took too long. Please try again.'
                    });
                }
            }, config.REQUEST_TIMEOUT);

            try {
                // Generate PDF with options
                const pdfOptions = {
                    format: options.format || 'A4',
                    printBackground: options.includeBackground !== false,
                    margin: {
                        top: options.margin?.top || '20px',
                        right: options.margin?.right || '20px',
                        bottom: options.margin?.bottom || '20px',
                        left: options.margin?.left || '20px'
                    }
                };

                const result = await linkedinService.generateProfilePDF(profileUrl, pdfOptions);
                clearTimeout(timeout);

                // Check if response was already sent (timeout)
                if (res.headersSent) {
                    return;
                }

                logger.info(`PDF generated successfully: ${result.fileName}`);

                res.json({
                    success: true,
                    message: 'PDF generated successfully',
                    data: {
                        fileName: result.fileName,
                        size: result.size,
                        downloadUrl: `/api/download/${result.fileName}`,
                        directDownloadUrl: `/api/download/${result.fileName}?download=true`
                    }
                });

            } catch (error) {
                clearTimeout(timeout);
                throw error;
            }

        } catch (error) {
            logger.error('PDF generation failed:', error);
            
            if (res.headersSent) {
                return;
            }

            // Handle specific error types
            if (error.message.includes('Not logged in')) {
                // Try to re-login
                try {
                    await linkedinService.login(config.LINKEDIN_EMAIL, config.LINKEDIN_PASSWORD);
                    throw new ServiceUnavailableError('Please try again. The service is re-authenticating.');
                } catch (loginError) {
                    throw new ServiceUnavailableError('Unable to authenticate with LinkedIn. Please contact administrator.');
                }
            }

            throw new LinkedInError('PDF generation failed. Please try again.', error);
        }
    })
);

// Download generated PDF
router.get('/download/:fileName', async (req, res) => {
    const { fileName } = req.params;
    const download = req.query.download === 'true';
    
    try {
        // Validate filename
        if (!/^linkedin_profile_\d+\.pdf$/.test(fileName)) {
            return res.status(400).json({
                error: 'Invalid filename',
                message: 'The requested file name is not valid'
            });
        }

        const filePath = path.join(__dirname, '../../logs', fileName);
        
        // Check if file exists
        try {
            await fs.access(filePath);
        } catch (error) {
            return res.status(404).json({
                error: 'File not found',
                message: 'The requested PDF file was not found or has been deleted'
            });
        }

        // Get file stats
        const stats = await fs.stat(filePath);
        
        // Set appropriate headers
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Length', stats.size);
        
        if (download) {
            res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        } else {
            res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
        }

        // Stream the file
        const fileStream = require('fs').createReadStream(filePath);
        fileStream.pipe(res);
        
        logger.info(`File ${download ? 'downloaded' : 'served'}: ${fileName}`);

    } catch (error) {
        logger.error('File download failed:', error);
        res.status(500).json({
            error: 'Download failed',
            message: 'An error occurred while downloading the file'
        });
    }
});

// Health check endpoint
router.get('/health', async (req, res) => {
    try {
        const health = {
            status: 'healthy',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            service: {
                initialized: isInitialized,
                activeRequests: activeRequests,
                maxConcurrentRequests: config.MAX_CONCURRENT_REQUESTS
            },
            memory: process.memoryUsage(),
            environment: config.NODE_ENV
        };

        // Check LinkedIn service health
        if (isInitialized) {
            health.linkedin = {
                status: await linkedinService.isHealthy() ? 'connected' : 'disconnected',
                loggedIn: linkedinService.isLoggedIn
            };
        }

        // Get storage info
        const storageInfo = await fileCleanup.getStorageInfo();
        if (storageInfo) {
            health.storage = storageInfo;
        }

        res.json(health);
    } catch (error) {
        logger.error('Health check failed:', error);
        res.status(503).json({
            status: 'unhealthy',
            error: error.message,
            timestamp: new Date().toISOString()
        });
    }
});

// Get service status
router.get('/status', ensureInitialized, (req, res) => {
    res.json({
        service: 'LinkedIn PDF Generator API',
        version: '1.0.0',
        status: 'operational',
        initialized: isInitialized,
        activeRequests: activeRequests,
        maxConcurrentRequests: config.MAX_CONCURRENT_REQUESTS,
        rateLimiting: {
            windowMs: config.RATE_LIMIT_WINDOW_MS,
            maxRequests: config.RATE_LIMIT_MAX_REQUESTS
        },
        features: {
            authentication: !!config.API_KEY,
            fileCleanup: true,
            sessionPersistence: true
        }
    });
});

// Initialize service on startup
initializeService().catch(error => {
    logger.error('Failed to initialize service on startup:', error);
});

module.exports = router;