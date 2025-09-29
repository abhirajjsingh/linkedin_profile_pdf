const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const config = require('./src/utils/config');
const logger = require('./src/utils/logger');
const authMiddleware = require('./src/middleware/auth');
const createRateLimiter = require('./src/middleware/rateLimiter');
const apiRoutes = require('./src/routes/api');
const { 
    globalErrorHandler, 
    handleUncaughtException, 
    handleUnhandledRejection 
} = require('./src/utils/errorHandler');

const app = express();

// Security middleware
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// CORS configuration
app.use(cors({
    origin: config.NODE_ENV === 'production' 
        ? ['https://your-frontend-domain.com'] // Configure your frontend domains
        : true,
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
    credentials: true
}));

// Compression middleware
app.use(compression());

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Logging middleware
app.use((req, res, next) => {
    const start = Date.now();
    const originalSend = res.send;
    
    res.send = function(data) {
        const duration = Date.now() - start;
        logger.info(`${req.method} ${req.path} - ${res.statusCode} - ${duration}ms - ${req.ip}`);
        return originalSend.call(this, data);
    };
    
    next();
});

// Rate limiting
app.use(createRateLimiter());

// Authentication middleware
app.use('/api', authMiddleware);

// Routes
app.use('/api', apiRoutes);

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        service: 'LinkedIn PDF Generator API',
        version: '1.0.0',
        status: 'operational',
        endpoints: {
            health: 'GET /api/health',
            status: 'GET /api/status',
            generatePdf: 'POST /api/generate-pdf',
            download: 'GET /api/download/:fileName'
        },
        documentation: 'See README.md for API usage instructions',
        authentication: config.API_KEY ? 'API Key required' : 'No authentication required'
    });
});

// 404 handler
app.use('*', (req, res) => {
    res.status(404).json({
        error: 'Not found',
        message: 'The requested endpoint does not exist',
        availableEndpoints: [
            'GET /',
            'GET /api/health',
            'GET /api/status',
            'POST /api/generate-pdf',
            'GET /api/download/:fileName'
        ]
    });
});

// Global error handler
app.use(globalErrorHandler);

// Handle uncaught exceptions
handleUncaughtException();

// Graceful shutdown
const gracefulShutdown = () => {
    logger.info('Received shutdown signal, closing server gracefully...');
    
    server.close(() => {
        logger.info('HTTP server closed');
        process.exit(0);
    });
    
    // Force exit after 30 seconds
    setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
    }, 30000);
};

// Handle shutdown signals
process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

// Start server
const PORT = config.PORT;
const server = app.listen(PORT, () => {
    logger.info(`LinkedIn PDF Generator API started on port ${PORT}`);
    logger.info(`Environment: ${config.NODE_ENV}`);
    logger.info(`Health check: http://localhost:${PORT}/api/health`);
    
    if (config.API_KEY) {
        logger.info('API authentication is enabled');
    } else {
        logger.warn('API authentication is disabled');
    }
});

// Handle unhandled rejections
handleUnhandledRejection(server);

module.exports = app;