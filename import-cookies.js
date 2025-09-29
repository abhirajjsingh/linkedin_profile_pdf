// Better cookie extraction script
// This will help you get cookies in the exact format we need

console.log(`
🍪 LinkedIn Cookie Extraction Guide
===================================

Follow these steps to get your LinkedIn cookies:

1. Open LinkedIn in your browser and make sure you're logged in
2. Press F12 to open Developer Tools
3. Go to the Console tab
4. Copy and paste this JavaScript code and press Enter:

----- COPY THE CODE BELOW -----

// Get all LinkedIn cookies
const cookies = document.cookie.split(';').reduce((acc, cookie) => {
  const [name, value] = cookie.trim().split('=');
  if (name && value && (
    name === 'li_at' || 
    name === 'JSESSIONID' || 
    name === 'li_a' || 
    name === 'bcookie' ||
    name === 'bscookie' ||
    name === 'lang' ||
    name === 'liap' ||
    name === 'lissc'
  )) {
    acc.push({
      name: name,
      value: value,
      domain: '.linkedin.com',
      path: '/',
      secure: true,
      httpOnly: name === 'li_at' || name === 'li_a',
      sameSite: 'None'
    });
  }
  return acc;
}, []);

console.log('LinkedIn Cookies:');
console.log(JSON.stringify(cookies, null, 2));
console.log('\\n--- Copy the JSON output above ---');

----- END OF CODE -----

5. Copy the JSON output that appears
6. Save it to a file called 'cookies.json' in this project folder
7. Run: node import-cookies.js

This method will get all the necessary cookies for LinkedIn authentication.
`);

// Function to import from a JSON file
const CookieManager = require('./src/utils/cookieManager');
const fs = require('fs').promises;
const path = require('path');

async function importFromFile() {
    const cookiesFile = path.join(__dirname, 'cookies.json');
    
    try {
        console.log('📁 Looking for cookies.json file...');
        
        const cookieData = await fs.readFile(cookiesFile, 'utf-8');
        const cookies = JSON.parse(cookieData);
        
        console.log(`✅ Found ${cookies.length} cookies in file`);
        
        const cookieManager = new CookieManager();
        const success = await cookieManager.importCookiesFromBrowser(cookies);
        
        if (success) {
            console.log('✅ Cookies imported successfully!');
            console.log('🚀 You can now run: npm start');
            
            // Clean up the cookies file for security
            await fs.unlink(cookiesFile);
            console.log('🧹 cookies.json file deleted for security');
        } else {
            console.log('❌ Failed to import cookies');
        }
        
    } catch (error) {
        if (error.code === 'ENOENT') {
            console.log('📋 No cookies.json file found. Please follow the instructions above first.');
        } else {
            console.error('❌ Error importing cookies:', error.message);
        }
    }
}

// Check if cookies.json exists and import it
importFromFile();