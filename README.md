# LinkedIn Profile PDF Generator API

A production-ready Node.js API that automates LinkedIn profile PDF generation using Playwright. This service simulates human interaction with LinkedIn to generate high-quality PDF downloads of LinkedIn profiles.

## 🚀 Features

- **Automated PDF Generation**: Converts LinkedIn profiles to PDF using browser automation
- **Session Management**: Persistent login sessions to avoid repeated authentication
- **Rate Limiting**: Built-in protection against excessive requests
- **File Management**: Automatic cleanup of old PDF files
- **Robust Error Handling**: Comprehensive error management and recovery
- **Health Monitoring**: Real-time service status and health checks
- **Security**: Optional API key authentication and security headers
- **Production Ready**: Proper logging, validation, and graceful shutdown

## 📋 Prerequisites

- Node.js 16+ and npm
- A LinkedIn account with valid credentials
- Chrome/Chromium browser (automatically installed via Playwright)

## 🛠 Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd linkedin_profile
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Install Playwright browsers**
   ```bash
   npx playwright install chromium
   ```

4. **Configure environment variables**
   ```bash
   # Copy the example environment file
   cp .env.example .env
   
   # Edit .env with your LinkedIn credentials
   # REQUIRED: LINKEDIN_EMAIL and LINKEDIN_PASSWORD
   ```

5. **Start the server**
   ```bash
   npm start
   # or
   node app.js
   # or on Windows
   scripts\start.bat
   ```

## ⚙️ Configuration

### Environment Variables

Create a `.env` file with the following variables:

```env
# LinkedIn Credentials (REQUIRED)
LINKEDIN_EMAIL=your.email@example.com
LINKEDIN_PASSWORD=your-secure-password

# Server Configuration
PORT=3000
NODE_ENV=development

# API Security (Optional)
API_KEY=your-secure-api-key

# Browser Settings
HEADLESS=true

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000    # 15 minutes
RATE_LIMIT_MAX_REQUESTS=10     # Max 10 requests per window

# Request Handling
MAX_CONCURRENT_REQUESTS=3      # Max 3 concurrent PDF generations
REQUEST_TIMEOUT=300000         # 5 minutes timeout

# File Management
MAX_FILE_AGE_HOURS=24         # Delete PDFs after 24 hours
CLEANUP_INTERVAL_HOURS=6      # Run cleanup every 6 hours

# Logging
LOG_LEVEL=info
```

### Security Configuration

- **API_KEY**: If set, all API requests must include this key in the `X-API-Key` header
- **HEADLESS**: Set to `false` for debugging (shows browser window)
- **RATE_LIMIT_***: Configure rate limiting to prevent abuse

## 📚 API Documentation

### Base URL
```
http://localhost:3000/api
```

### Authentication
If `API_KEY` is configured, include it in requests:
```bash
# Header method (recommended)
X-API-Key: your-api-key

# Query parameter method
?apiKey=your-api-key
```

### Endpoints

#### 1. Generate PDF
**POST** `/api/generate-pdf`

Generate a PDF from a LinkedIn profile URL.

**Request Body:**
```json
{
  "profileUrl": "https://www.linkedin.com/in/username",
  "options": {
    "format": "A4",              // Optional: A4, Letter, A3
    "includeBackground": true,   // Optional: Include background graphics
    "margin": {                  // Optional: PDF margins
      "top": "20px",
      "right": "20px", 
      "bottom": "20px",
      "left": "20px"
    }
  }
}
```

**Response:**
```json
{
  "success": true,
  "message": "PDF generated successfully",
  "data": {
    "fileName": "linkedin_profile_1640995200000.pdf",
    "size": 245760,
    "downloadUrl": "/api/download/linkedin_profile_1640995200000.pdf",
    "directDownloadUrl": "/api/download/linkedin_profile_1640995200000.pdf?download=true"
  }
}
```

#### 2. Download PDF
**GET** `/api/download/:fileName`

Download a generated PDF file.

**Query Parameters:**
- `download=true`: Force download instead of inline display

**Example:**
```bash
GET /api/download/linkedin_profile_1640995200000.pdf?download=true
```

#### 3. Health Check
**GET** `/api/health`

Get service health status and metrics.

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2023-12-31T23:59:59.999Z",
  "uptime": 3600,
  "service": {
    "initialized": true,
    "activeRequests": 1,
    "maxConcurrentRequests": 3
  },
  "linkedin": {
    "status": "connected",
    "loggedIn": true
  },
  "memory": {
    "rss": 67108864,
    "heapTotal": 29360128,
    "heapUsed": 20971520
  },
  "storage": {
    "totalFiles": 5,
    "pdfFiles": 3,
    "totalSize": "1.2 MB"
  }
}
```

#### 4. Service Status
**GET** `/api/status`

Get detailed service information and configuration.

## 🔧 Usage Examples

### cURL Examples

```bash
# Generate PDF (no authentication)
curl -X POST http://localhost:3000/api/generate-pdf \
  -H "Content-Type: application/json" \
  -d '{"profileUrl": "https://www.linkedin.com/in/username"}'

# Generate PDF (with authentication)
curl -X POST http://localhost:3000/api/generate-pdf \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -d '{"profileUrl": "https://www.linkedin.com/in/username"}'

# Download PDF
curl -O http://localhost:3000/api/download/linkedin_profile_1640995200000.pdf

# Health check
curl http://localhost:3000/api/health
```

### JavaScript/Node.js Example

```javascript
const axios = require('axios');

async function generateLinkedInPDF(profileUrl) {
  try {
    // Generate PDF
    const response = await axios.post('http://localhost:3000/api/generate-pdf', {
      profileUrl: profileUrl,
      options: {
        format: 'A4',
        includeBackground: true
      }
    }, {
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': 'your-api-key' // If authentication is enabled
      }
    });

    const { fileName, downloadUrl } = response.data.data;
    console.log(`PDF generated: ${fileName}`);
    
    // Download the PDF
    const pdfResponse = await axios.get(`http://localhost:3000${downloadUrl}`, {
      responseType: 'stream'
    });
    
    // Save to file
    const fs = require('fs');
    pdfResponse.data.pipe(fs.createWriteStream(fileName));
    
    return fileName;
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
    throw error;
  }
}

// Usage
generateLinkedInPDF('https://www.linkedin.com/in/username')
  .then(fileName => console.log(`PDF saved as: ${fileName}`))
  .catch(error => console.error('Failed:', error.message));
```

### Python Example

```python
import requests
import json

def generate_linkedin_pdf(profile_url, api_key=None):
    url = "http://localhost:3000/api/generate-pdf"
    
    headers = {
        "Content-Type": "application/json"
    }
    
    if api_key:
        headers["X-API-Key"] = api_key
    
    payload = {
        "profileUrl": profile_url,
        "options": {
            "format": "A4",
            "includeBackground": True
        }
    }
    
    try:
        response = requests.post(url, headers=headers, json=payload)
        response.raise_for_status()
        
        data = response.json()
        print(f"PDF generated: {data['data']['fileName']}")
        
        # Download the PDF
        download_url = f"http://localhost:3000{data['data']['downloadUrl']}"
        pdf_response = requests.get(download_url)
        pdf_response.raise_for_status()
        
        # Save to file
        with open(data['data']['fileName'], 'wb') as f:
            f.write(pdf_response.content)
            
        return data['data']['fileName']
        
    except requests.exceptions.RequestException as e:
        print(f"Error: {e}")
        if e.response:
            print(f"Response: {e.response.text}")
        raise

# Usage
try:
    filename = generate_linkedin_pdf("https://www.linkedin.com/in/username")
    print(f"PDF saved as: {filename}")
except Exception as e:
    print(f"Failed: {e}")
```

## 🚦 Error Handling

The API returns structured error responses:

```json
{
  "error": "Error Type",
  "message": "Human readable error message",
  "timestamp": "2023-12-31T23:59:59.999Z",
  "details": [...] // Additional error details (development only)
}
```

### Common Error Codes

- **400 Bad Request**: Invalid profile URL or request parameters
- **401 Unauthorized**: Missing or invalid API key
- **408 Request Timeout**: PDF generation took too long
- **429 Too Many Requests**: Rate limit exceeded
- **500 Internal Server Error**: Server or LinkedIn service error
- **503 Service Unavailable**: Service not initialized or LinkedIn authentication failed

## 📊 Monitoring and Logging

### Log Files
- `logs/combined.log`: All application logs
- `logs/error.log`: Error logs only
- `logs/exceptions.log`: Uncaught exceptions

### Health Monitoring
Monitor the service using the health endpoint:
```bash
curl http://localhost:3000/api/health
```

### Metrics
The health endpoint provides:
- Service uptime and status
- Active request count
- Memory usage
- LinkedIn connection status
- Storage information

## 🔧 Development

### Running in Development Mode
```bash
# Enable browser visibility for debugging
echo "HEADLESS=false" >> .env

# Start with detailed logging
LOG_LEVEL=debug npm start
```

### Testing
```bash
# Manual testing
npm run test

# Check specific profile
curl -X POST http://localhost:3000/api/generate-pdf \
  -H "Content-Type: application/json" \
  -d '{"profileUrl": "https://www.linkedin.com/in/test-profile"}'
```

## 🚀 Production Deployment

### Security Checklist
- [ ] Set strong `API_KEY` in production
- [ ] Use HTTPS (configure reverse proxy)
- [ ] Set `NODE_ENV=production`
- [ ] Enable `HEADLESS=true`
- [ ] Configure appropriate rate limits
- [ ] Set up log rotation
- [ ] Monitor disk space (PDF storage)

### Process Management
Use PM2 for production:
```bash
npm install -g pm2
pm2 start app.js --name linkedin-pdf-api
pm2 startup
pm2 save
```

### Nginx Configuration
```nginx
server {
    listen 80;
    server_name your-domain.com;
    
    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 300s;
    }
}
```

## ⚠️ Important Notes

### LinkedIn Terms of Service
- This tool is for personal use and legitimate business purposes
- Respect LinkedIn's rate limits and terms of service
- Do not use for scraping or mass data collection
- Consider LinkedIn's official APIs for production applications

### Rate Limiting
- Default: 10 requests per 15 minutes per IP
- Max 3 concurrent PDF generations
- Files auto-delete after 24 hours

### Browser Resources
- Each PDF generation uses ~100-200MB RAM
- Chromium processes are automatically cleaned up
- Consider server resources when scaling

## 🐛 Troubleshooting

### Common Issues

1. **LinkedIn Login Fails**
   - Check credentials in `.env` file
   - LinkedIn may require manual verification
   - Try running with `HEADLESS=false` to see browser

2. **PDF Generation Timeout**
   - Increase `REQUEST_TIMEOUT` value
   - Check network connectivity
   - Verify profile URL is accessible

3. **File Not Found Errors**
   - Check file cleanup settings
   - Verify disk space availability
   - Check file permissions

4. **Rate Limiting Issues**
   - Adjust rate limit settings
   - Implement request queuing
   - Consider multiple LinkedIn accounts

### Debug Mode
```bash
# Enable debug logging and visible browser
NODE_ENV=development HEADLESS=false LOG_LEVEL=debug node app.js
```

## 📝 License

This project is for educational and personal use. Please respect LinkedIn's Terms of Service.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

---

**Note**: This tool automates browser interactions with LinkedIn. Use responsibly and in accordance with LinkedIn's Terms of Service.