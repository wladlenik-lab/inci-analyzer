#!/bin/bash
# Setup script for GitHub and Render secrets
# This script helps configure all necessary secrets for production deployment

echo "🔐 INCI Analyzer Secrets Setup Guide"
echo "====================================="
echo ""

# Check if gh CLI is installed
if ! command -v gh &> /dev/null; then
    echo "⚠️  GitHub CLI (gh) not found. Install from: https://cli.github.com/"
    echo ""
fi

echo "Step 1: GitHub Secrets (for CI/CD)"
echo "------------------------------------"
echo "Set these secrets in your GitHub repository:"
echo "Settings > Secrets and variables > Actions > New repository secret"
echo ""

echo "Required secrets:"
echo ""
echo "  1. RENDER_BACKEND_DEPLOY_HOOK"
echo "     Get from: Render Dashboard > Your Backend Service > Settings > Deploy Hook"
echo ""
echo "  2. RENDER_FRONTEND_DEPLOY_HOOK"
echo "     Get from: Render Dashboard > Your Frontend Service > Settings > Deploy Hook"
echo ""
echo "  3. BACKEND_URL"
echo "     Example: https://inci-analyzer-backend.onrender.com"
echo ""
echo "  4. DATABASE_URL"
echo "     Get from: Render Dashboard > Your Database > Info > External Connection String"
echo ""
echo "  5. TELEGRAM_BOT_TOKEN (optional - for alerts)"
echo "     Create bot: Message @BotFather on Telegram, create new bot, copy token"
echo ""
echo "  6. TELEGRAM_CHAT_ID (optional - for alerts)"
echo "     Get your ID: Message @userinfobot on Telegram"
echo ""

if command -v gh &> /dev/null; then
    read -p "Do you want to set these secrets now? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo ""
        read -p "Enter RENDER_BACKEND_DEPLOY_HOOK: " backend_hook
        gh secret set RENDER_BACKEND_DEPLOY_HOOK -b"$backend_hook"
        
        read -p "Enter RENDER_FRONTEND_DEPLOY_HOOK: " frontend_hook
        gh secret set RENDER_FRONTEND_DEPLOY_HOOK -b"$frontend_hook"
        
        read -p "Enter BACKEND_URL: " backend_url
        gh secret set BACKEND_URL -b"$backend_url"
        
        read -p "Enter DATABASE_URL: " db_url
        gh secret set DATABASE_URL -b"$db_url"
        
        read -p "Enter TELEGRAM_BOT_TOKEN (or press Enter to skip): " tg_token
        if [ -n "$tg_token" ]; then
            gh secret set TELEGRAM_BOT_TOKEN -b"$tg_token"
            
            read -p "Enter TELEGRAM_CHAT_ID: " tg_chat
            gh secret set TELEGRAM_CHAT_ID -b"$tg_chat"
        fi
        
        echo ""
        echo "✅ Secrets set successfully!"
    fi
fi

echo ""
echo "Step 2: Render.com Environment Variables"
echo "------------------------------------------"
echo "Set these in your Render Dashboard:"
echo ""
echo "Backend Service (inci-analyzer-backend):"
echo "  - GROQ_API_KEYS_STR: your_groq_api_keys_comma_separated"
echo "  - GEMINI_API_KEY: (optional) your_gemini_key"
echo ""
echo "Note: JWT_SECRET_KEY, DATA_HASH_SALT, ADMIN_API_KEY are auto-generated"
echo ""

if command -v render &> /dev/null; then
    echo "You have Render CLI installed. Use: render env set <key>=<value>"
fi

echo ""
echo "Step 3: Telegram Bot Setup (for alerts)"
echo "-----------------------------------------"
echo "1. Message @BotFather on Telegram"
echo "2. Send /newbot command"
echo "3. Follow instructions to create bot"
echo "4. Copy the token (format: 123456789:ABCdefGHIjklMNOpqrsTUVwxyz)"
echo "5. Message @userinfobot to get your chat ID"
echo "6. Start a conversation with your new bot (send /start)"
echo ""
echo "✨ Setup Complete!"
echo "=================="
echo "Your application is ready for production deployment!"
echo ""
echo "Next steps:"
echo "1. Push code to GitHub main branch"
echo "2. CI/CD will trigger and deploy to Render"
echo "3. Health checks will run every 5 minutes"
echo "4. Backups will run daily at 2 AM UTC"
