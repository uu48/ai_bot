@echo off

cd /d "%~dp0"

set "HTTP_PROXY="
set "HTTPS_PROXY="
set "ALL_PROXY="
set "NO_PROXY=127.0.0.1,localhost"

echo Start llama-server (Vulkan / AMD Radeon)...
start "LLM-Server" /min bin\llama-server.exe ^
  -m models\gemma-4-E4B-it-Q4_0.gguf ^
  --mmproj models\mmproj-BF16.gguf ^
  --jinja -ngl 99 -c 8192 -b 1024 -ub 1024 --port 8080

echo Wait loading model to Video ram (9 Sec)...
timeout /t 9 /nobreak > nul

echo Start Voice-Core...
rem start "Voice-Core" node app\server.js
start "Voice-Core" cmd /k node app\server.js

echo Open agent Web interface...
start "" chrome.exe --app=http://localhost:3000 --start-fullscreen --autoplay-policy=no-user-gesture-required

rem pause