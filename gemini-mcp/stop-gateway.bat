@echo off
tailscale funnel --https=10000 off
for /f "tokens=5" %%p in ('netstat -ano ^| findstr "127.0.0.1:8010" ^| findstr LISTENING') do taskkill /PID %%p /F
echo Gateway stopped, Funnel 10000 off.
