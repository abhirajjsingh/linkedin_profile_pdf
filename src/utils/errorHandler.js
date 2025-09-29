const logger = require('../utils/logger');
const config = require('../utils/config');

class AppError extends Error {
    constructor(message, statusCode, isOperational = true) {
        super(message);
        this.statusCode = statusCode;
        this.isOperational = isOperational;
        this.timestamp = new Date().toISOString();
        
        Error.captureStackTrace(this, this.constructor);
    }
}

class ValidationError extends AppError {
    constructor(message, details = []) {
        super(message, 400);
        this.details = details;
        this.type = 'validation_error';
    }
}

class AuthenticationError extends AppError {
    constructor(message = 'Authentication failed') {
        super(message, 401);
        this.type = 'authentication_error';
    }
}

class RateLimitError extends AppError {
    constructor(message = 'Rate limit exceeded', retryAfter = null) {
        super(message, 429);
        this.retryAfter = retryAfter;
        this.type = 'rate_limit_error';
    }
}

class ServiceUnavailableError extends AppError {
    constructor(message = 'Service temporarily unavailable') {
        super(message, 503);
        this.type = 'service_unavailable_error';
    }
}

class LinkedInError extends AppError {
    constructor(message, originalError = null) {
        super(message, 500);
        this.originalError = originalError;
        this.type = 'linkedin_error';
    }
}

const handleCastErrorDB = (err) => {
    const message = `Invalid ${err.path}: ${err.value}`;
    return new AppError(message, 400);
};

const handleDuplicateFieldsDB = (err) => {
    const value = err.errmsg.match(/(["'])(\\?.)*?\1/)[0];
    const message = `Duplicate field value: ${value}. Please use another value!`;
    return new AppError(message, 400);
};

const handleValidationErrorDB = (err) => {
    const errors = Object.values(err.errors).map(el => el.message);
    const message = `Invalid input data. ${errors.join('. ')}`;
    return new AppError(message, 400);
};

const handleJWTError = () =>
    new AppError('Invalid token. Please log in again!', 401);

const handleJWTExpiredError = () =>
    new AppError('Your token has expired! Please log in again.', 401);

const sendErrorDev = (err, res) => {
    res.status(err.statusCode).json({
        status: 'error',
        error: err,
        message: err.message,
        stack: err.stack,
        timestamp: err.timestamp || new Date().toISOString()
    });
};

const sendErrorProd = (err, res) => {
    // Operational, trusted error: send message to client
    if (err.isOperational) {
        const response = {
            status: 'error',
            message: err.message,
            timestamp: err.timestamp || new Date().toISOString()
        };
        
        // Add specific error type information
        if (err.type) {
            response.type = err.type;
        }
        
        // Add retry information for rate limit errors
        if (err.retryAfter) {
            response.retryAfter = err.retryAfter;
        }
        
        // Add validation details
        if (err.details) {
            response.details = err.details;
        }
        
        res.status(err.statusCode).json(response);
    } else {
        // Programming or other unknown error: don't leak error details
        logger.error('Unknown error:', err);
        
        res.status(500).json({
            status: 'error',
            message: 'Something went wrong!',
            timestamp: new Date().toISOString()
        });
    }
};

const globalErrorHandler = (err, req, res, next) => {
    err.statusCode = err.statusCode || 500;
    err.status = err.status || 'error';
    
    // Log the error
    logger.error(`Error ${err.statusCode}: ${err.message}`, {
        url: req.originalUrl,
        method: req.method,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        stack: err.stack
    });
    
    if (config.NODE_ENV === 'development') {
        sendErrorDev(err, res);
    } else {
        let error = { ...err };
        error.message = err.message;
        
        // Handle specific error types
        if (error.name === 'CastError') error = handleCastErrorDB(error);
        if (error.code === 11000) error = handleDuplicateFieldsDB(error);
        if (error.name === 'ValidationError') error = handleValidationErrorDB(error);
        if (error.name === 'JsonWebTokenError') error = handleJWTError();
        if (error.name === 'TokenExpiredError') error = handleJWTExpiredError();
        
        sendErrorProd(error, res);
    }
};

const catchAsync = (fn) => {
    return (req, res, next) => {
        fn(req, res, next).catch(next);
    };
};

const handleUncaughtException = () => {
    process.on('uncaughtException', (err) => {
        logger.error('UNCAUGHT EXCEPTION! 💥 Shutting down...');
        logger.error(err.name, err.message);
        process.exit(1);
    });
};

const handleUnhandledRejection = (server) => {
    process.on('unhandledRejection', (err) => {
        logger.error('UNHANDLED REJECTION! 💥 Shutting down...');
        logger.error(err.name, err.message);
        
        server.close(() => {
            process.exit(1);
        });
    });
};

module.exports = {
    AppError,
    ValidationError,
    AuthenticationError,
    RateLimitError,
    ServiceUnavailableError,
    LinkedInError,
    globalErrorHandler,
    catchAsync,
    handleUncaughtException,
    handleUnhandledRejection
};