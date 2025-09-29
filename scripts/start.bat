@echo off
echo Starting LinkedIn PDF Generator API...

REM Check if .env file exists
if not exist .env (
    echo Creating .env file from .env.example...
    copy .env.example .env
    echo Please edit .env file with your LinkedIn credentials before starting the server.
    pause
    exit /b 1
)

REM Install Playwright browsers if needed
echo Installing Playwright browsers...
npx playwright install chromium

REM Start the server
echo Starting server...
node app.js