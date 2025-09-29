// Simple test script to verify the LinkedIn PDF API
const http = require('http');

function testHealthEndpoint() {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 3000,
            path: '/api/health',
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                try {
                    const result = JSON.parse(data);
                    resolve({ statusCode: res.statusCode, data: result });
                } catch (error) {
                    reject(error);
                }
            });
        });

        req.on('error', (error) => {
            reject(error);
        });

        req.end();
    });
}

function testPdfGeneration(profileUrl) {
    return new Promise((resolve, reject) => {
        const postData = JSON.stringify({
            profileUrl: profileUrl,
            options: {
                format: 'A4',
                includeBackground: true
            }
        });

        const options = {
            hostname: 'localhost',
            port: 3000,
            path: '/api/generate-pdf',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        };

        const req = http.request(options, (res) => {
            let data = '';

            res.on('data', (chunk) => {
                data += chunk;
            });

            res.on('end', () => {
                try {
                    const result = JSON.parse(data);
                    resolve({ statusCode: res.statusCode, data: result });
                } catch (error) {
                    reject(error);
                }
            });
        });

        req.on('error', (error) => {
            reject(error);
        });

        req.write(postData);
        req.end();
    });
}

async function runTests() {
    console.log('🧪 Testing LinkedIn PDF API...\n');

    try {
        // Test 1: Health Check
        console.log('1. Testing health endpoint...');
        const healthResult = await testHealthEndpoint();
        console.log(`✅ Health check: ${healthResult.statusCode}`);
        console.log(`   Status: ${healthResult.data.status}`);
        
        if (healthResult.data.linkedin) {
            console.log(`   LinkedIn: ${healthResult.data.linkedin.status}`);
            console.log(`   Logged in: ${healthResult.data.linkedin.loggedIn}`);
        }
        console.log();

        // Test 2: PDF Generation (optional - only if you provide a profile URL)
        const testProfileUrl = process.argv[2];
        if (testProfileUrl) {
            console.log('2. Testing PDF generation...');
            console.log(`   Profile: ${testProfileUrl}`);
            
            const pdfResult = await testPdfGeneration(testProfileUrl);
            console.log(`✅ PDF generation: ${pdfResult.statusCode}`);
            
            if (pdfResult.data.success) {
                console.log(`   File: ${pdfResult.data.data.fileName}`);
                console.log(`   Size: ${Math.round(pdfResult.data.data.size / 1024)} KB`);
                console.log(`   Download: http://localhost:3000${pdfResult.data.data.downloadUrl}`);
            } else {
                console.log(`   Error: ${pdfResult.data.message || 'Unknown error'}`);
            }
        } else {
            console.log('2. PDF generation test skipped (no profile URL provided)');
            console.log('   Usage: node quick-test.js "https://www.linkedin.com/in/abhirajsingh05"');
        }

        console.log('\n API is working correctly!');

    } catch (error) {
        console.error('❌ Test failed:', error.message);
        process.exit(1);
    }
}

runTests();