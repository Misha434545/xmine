@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Deploying XmIne site via Netlify CLI (no AI agent runs)...
npx --yes netlify-cli deploy --dir=. --prod
pause
