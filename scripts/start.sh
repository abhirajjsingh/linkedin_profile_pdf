#!/bin/bash

echo "Starting LinkedIn PDF Generator API..."

# Check if .env file exists
if [ ! -f .env ]; then
    echo "Creating .env file from .env.example..."
    cp .env.example .env
    echo "Please edit .env file with your LinkedIn credentials before starting the server."
    exit 1
fi

# Install Playwright browsers if needed
echo "Installing Playwright browsers..."
npx playwright install chromium

# Start the server
echo "Starting server..."
node app.js