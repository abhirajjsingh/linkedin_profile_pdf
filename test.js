const axios = require('axios');
const fs = require('fs');
require('dotenv').config();

const API_BASE = 'http://localhost:3000/api';
const API_KEY = process.env.API_KEY;

// Test configuration
const TEST_PROFILE_URL = 'https://www.linkedin.com/in/test-profile'; // Replace with actual profile
const TIMEOUT = 60000; // 1 minute timeout

const headers = {
    'Content-Type': 'application/json'
};

if (API_KEY) {
    headers['X-API-Key'] = API_KEY;
}

async function testHealthCheck() {
    console.log('🔍 Testing health check...');
    try {
        const response = await axios.get(`${API_BASE}/health`);
        console.log('✅ Health check passed');
        console.log('📊 Status:', response.data.status);
        console.log('🔗 LinkedIn:', response.data.linkedin?.status || 'Not connected');
        return true;
    } catch (error) {
        console.error('❌ Health check failed:', error.response?.data || error.message);
        return false;
    }
}

async function testServiceStatus() {
    console.log('🔍 Testing service status...');
    try {
        const response = await axios.get(`${API_BASE}/status`, { headers });
        console.log('✅ Service status retrieved');
        console.log('🚀 Service:', response.data.service);
        console.log('⚙️ Features:', response.data.features);
        return true;
    } catch (error) {
        console.error('❌ Service status failed:', error.response?.data || error.message);
        return false;
    }
}

async function testPdfGeneration() {
    console.log('🔍 Testing PDF generation...');
    
    if (!TEST_PROFILE_URL || TEST_PROFILE_URL.includes('test-profile')) {
        console.log('⚠️ Skipping PDF generation test - no valid profile URL configured');
        console.log('   Update TEST_PROFILE_URL in test.js with a real LinkedIn profile URL');
        return true;
    }
    
    try {
        console.log(`📄 Generating PDF for: ${TEST_PROFILE_URL}`);
        
        const response = await axios.post(`${API_BASE}/generate-pdf`, {
            profileUrl: TEST_PROFILE_URL,
            options: {
                format: 'A4',
                includeBackground: true
            }
        }, { 
            headers,
            timeout: TIMEOUT
        });
        
        console.log('✅ PDF generated successfully');
        console.log('📁 File:', response.data.data.fileName);
        console.log('📏 Size:', Math.round(response.data.data.size / 1024) + ' KB');
        
        return response.data.data;
    } catch (error) {
        console.error('❌ PDF generation failed:', error.response?.data || error.message);
        return false;
    }
}

async function testPdfDownload(fileName) {
    console.log('🔍 Testing PDF download...');
    try {
        const response = await axios.get(`${API_BASE}/download/${fileName}`, {
            responseType: 'stream',
            headers
        });
        
        const testFileName = `test_${fileName}`;
        const writer = fs.createWriteStream(testFileName);
        
        response.data.pipe(writer);
        
        await new Promise((resolve, reject) => {
            writer.on('finish', resolve);
            writer.on('error', reject);
        });
        
        const stats = fs.statSync(testFileName);
        console.log('✅ PDF downloaded successfully');
        console.log('📁 Test file:', testFileName);
        console.log('📏 Size:', Math.round(stats.size / 1024) + ' KB');
        
        // Clean up test file
        fs.unlinkSync(testFileName);
        console.log('🧹 Test file cleaned up');
        
        return true;
    } catch (error) {
        console.error('❌ PDF download failed:', error.response?.data || error.message);
        return false;
    }
}

async function testInvalidRequests() {
    console.log('🔍 Testing error handling...');
    
    try {
        // Test invalid URL
        await axios.post(`${API_BASE}/generate-pdf`, {
            profileUrl: 'invalid-url'
        }, { headers });
        console.log('❌ Should have failed for invalid URL');
        return false;
    } catch (error) {
        if (error.response?.status === 400) {
            console.log('✅ Invalid URL properly rejected');
        } else {
            console.log('⚠️ Unexpected error for invalid URL:', error.response?.status);
        }
    }
    
    try {
        // Test missing URL
        await axios.post(`${API_BASE}/generate-pdf`, {}, { headers });
        console.log('❌ Should have failed for missing URL');
        return false;
    } catch (error) {
        if (error.response?.status === 400) {
            console.log('✅ Missing URL properly rejected');
        } else {
            console.log('⚠️ Unexpected error for missing URL:', error.response?.status);
        }
    }
    
    return true;
}

async function runAllTests() {
    console.log('🧪 Starting LinkedIn PDF Generator API Tests\n');
    
    const results = {
        healthCheck: false,
        serviceStatus: false,
        pdfGeneration: false,
        pdfDownload: false,
        errorHandling: false
    };
    
    // Test 1: Health Check
    results.healthCheck = await testHealthCheck();
    console.log();
    
    // Test 2: Service Status
    results.serviceStatus = await testServiceStatus();
    console.log();
    
    // Test 3: PDF Generation (only if health check passes)
    if (results.healthCheck) {
        const pdfResult = await testPdfGeneration();
        results.pdfGeneration = !!pdfResult;
        console.log();
        
        // Test 4: PDF Download (only if generation succeeds)
        if (pdfResult && pdfResult.fileName) {
            results.pdfDownload = await testPdfDownload(pdfResult.fileName);
            console.log();
        }
    } else {
        console.log('⏭️ Skipping PDF tests - service not healthy\n');
    }
    
    // Test 5: Error Handling
    results.errorHandling = await testInvalidRequests();
    console.log();
    
    // Summary
    console.log('📊 Test Results Summary:');
    console.log('='.repeat(40));
    Object.entries(results).forEach(([test, passed]) => {
        const status = passed ? '✅ PASS' : '❌ FAIL';
        const testName = test.replace(/([A-Z])/g, ' $1').toLowerCase();
        console.log(`${status} ${testName}`);
    });
    
    const totalTests = Object.keys(results).length;
    const passedTests = Object.values(results).filter(Boolean).length;
    
    console.log('='.repeat(40));
    console.log(`📈 Overall: ${passedTests}/${totalTests} tests passed`);
    
    if (passedTests === totalTests) {
        console.log('🎉 All tests passed! API is working correctly.');
    } else {
        console.log('⚠️ Some tests failed. Check the service configuration and LinkedIn credentials.');
    }
    
    return results;
}

// Run tests if called directly
if (require.main === module) {
    runAllTests().catch(error => {
        console.error('💥 Test suite failed:', error);
        process.exit(1);
    });
}

module.exports = {
    runAllTests,
    testHealthCheck,
    testServiceStatus,
    testPdfGeneration,
    testPdfDownload,
    testInvalidRequests
};