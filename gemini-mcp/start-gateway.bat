@echo off
cd /d D:\AI\gemini-mcp-gateway
set ISSUER=https://desktop-rd7d8l3.tail02efcc.ts.net:10000
set GATEWAY_PORT=8010
start "gemini-mcp-gateway" /min node gateway.js
timeout /t 2 /nobreak >nul
tailscale funnel --bg --https=10000 8010
tailscale funnel status
