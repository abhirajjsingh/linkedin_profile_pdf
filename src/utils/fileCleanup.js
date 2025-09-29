const fs = require('fs').promises;
const path = require('path');
const logger = require('./logger');
const config = require('./config');

class FileCleanup {
    constructor() {
        this.logsDir = path.join(__dirname, '../../logs');
        this.cleanupInterval = null;
    }

    async startCleanup() {
        // Run cleanup immediately
        await this.cleanupOldFiles();
        
        // Schedule periodic cleanup
        const intervalMs = config.CLEANUP_INTERVAL_HOURS * 60 * 60 * 1000;
        this.cleanupInterval = setInterval(() => {
            this.cleanupOldFiles().catch(error => {
                logger.error('Scheduled cleanup failed:', error);
            });
        }, intervalMs);
        
        logger.info(`File cleanup scheduled every ${config.CLEANUP_INTERVAL_HOURS} hours`);
    }

    async cleanupOldFiles() {
        try {
            const files = await fs.readdir(this.logsDir);
            const maxAgeMs = config.MAX_FILE_AGE_HOURS * 60 * 60 * 1000;
            const now = Date.now();
            let deletedCount = 0;
            let totalSize = 0;

            for (const file of files) {
                // Only clean up PDF files, not log files
                if (!file.endsWith('.pdf')) {
                    continue;
                }

                const filePath = path.join(this.logsDir, file);
                
                try {
                    const stats = await fs.stat(filePath);
                    const fileAge = now - stats.mtime.getTime();

                    if (fileAge > maxAgeMs) {
                        await fs.unlink(filePath);
                        deletedCount++;
                        totalSize += stats.size;
                        logger.info(`Deleted old PDF file: ${file} (${this.formatBytes(stats.size)})`);
                    }
                } catch (error) {
                    logger.warn(`Failed to process file ${file}:`, error.message);
                }
            }

            if (deletedCount > 0) {
                logger.info(`Cleanup completed: ${deletedCount} files deleted, ${this.formatBytes(totalSize)} freed`);
            }
        } catch (error) {
            logger.error('File cleanup failed:', error);
        }
    }

    formatBytes(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    async getStorageInfo() {
        try {
            const files = await fs.readdir(this.logsDir);
            let totalSize = 0;
            let pdfCount = 0;

            for (const file of files) {
                const filePath = path.join(this.logsDir, file);
                const stats = await fs.stat(filePath);
                totalSize += stats.size;

                if (file.endsWith('.pdf')) {
                    pdfCount++;
                }
            }

            return {
                totalFiles: files.length,
                pdfFiles: pdfCount,
                totalSize: this.formatBytes(totalSize),
                totalSizeBytes: totalSize
            };
        } catch (error) {
            logger.error('Failed to get storage info:', error);
            return null;
        }
    }

    stopCleanup() {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
            this.cleanupInterval = null;
            logger.info('File cleanup stopped');
        }
    }
}

module.exports = FileCleanup;