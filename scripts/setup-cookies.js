const CookieManager = require('../src/utils/cookieManager');
const readline = require('readline');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function question(prompt) {
    return new Promise((resolve) => {
        rl.question(prompt, resolve);
    });
}

async function setupCookies() {
    console.log('🍪 LinkedIn Cookie Setup');
    console.log('========================\n');
    
    console.log('This will help you import LinkedIn session cookies from your browser.');
    console.log('Make sure you are logged into LinkedIn in your browser first.\n');
    
    const method = await question('Choose setup method:\n1. Quick setup (enter li_at and JSESSIONID)\n2. Import from JSON file\n3. Create template file\n\nEnter choice (1-3): ');
    
    const cookieManager = new CookieManager();
    
    switch (method.trim()) {
        case '1':
            await quickSetup(cookieManager);
            break;
        case '2':
            await fileImport(cookieManager);
            break;
        case '3':
            await createTemplate(cookieManager);
            break;
        default:
            console.log('Invalid choice. Exiting.');
            break;
    }
    
    rl.close();
}

async function quickSetup(cookieManager) {
    console.log('\n📋 Quick Setup - Enter LinkedIn Cookies');
    console.log('========================================\n');
    
    console.log('How to get these values:');
    console.log('1. Open LinkedIn in your browser (make sure you\'re logged in)');
    console.log('2. Press F12 to open Developer Tools');
    console.log('3. Go to Application tab → Cookies → https://www.linkedin.com');
    console.log('4. Find and copy the values for li_at and JSESSIONID\n');
    
    const liAt = await question('Enter li_at cookie value: ');
    if (!liAt.trim()) {
        console.log('❌ li_at is required. Exiting.');
        return;
    }
    
    const jsessionId = await question('Enter JSESSIONID cookie value (optional, press Enter to skip): ');
    const liA = await question('Enter li_a cookie value (optional, press Enter to skip): ');
    
    console.log('\n🔄 Setting up cookies...');
    
    const success = await cookieManager.quickSetup(
        liAt.trim(),
        jsessionId.trim() || `ajax:${Date.now()}`,
        liA.trim() || null
    );
    
    if (success) {
        console.log('✅ Cookies imported successfully!');
        console.log('You can now start the API server with: npm start');
    } else {
        console.log('❌ Failed to import cookies. Check the logs for details.');
    }
}

async function fileImport(cookieManager) {
    console.log('\n📁 File Import');
    console.log('==============\n');
    
    const filePath = await question('Enter path to cookies JSON file: ');
    
    console.log('🔄 Importing cookies from file...');
    const success = await cookieManager.importFromFile(filePath.trim());
    
    if (success) {
        console.log('✅ Cookies imported successfully!');
    } else {
        console.log('❌ Failed to import cookies from file.');
    }
}

async function createTemplate(cookieManager) {
    console.log('\n📋 Creating Template File');
    console.log('=========================\n');
    
    const templatePath = await cookieManager.createCookieTemplate();
    
    console.log('✅ Template created successfully!');
    console.log(`📁 Location: ${templatePath}`);
    console.log('\nNext steps:');
    console.log('1. Open the template file');
    console.log('2. Replace the placeholder values with your LinkedIn cookies');
    console.log('3. Run this script again and choose option 2 to import');
}

// Run the setup
setupCookies().catch(error => {
    console.error('❌ Setup failed:', error);
    rl.close();
    process.exit(1);
});