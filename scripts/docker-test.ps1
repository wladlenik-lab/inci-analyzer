# =============================================================================
# Docker Test Script для INCI Analyzer
# 
# Этот скрипт:
# 1. Собирает все Docker образы
# 2. Запускает контейнеры через docker-compose
# 3. Ждёт готовности сервисов
# 4. Запускает Playwright тесты
# 5. Выводит отчёт о результатах
# =============================================================================

param(
    [switch]$Build,
    [switch]$SkipTests,
    [switch]$KeepRunning
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot

Write-Host "╔════════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║       INCI Analyzer - Docker Test Environment                  ║" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

# ─────────────────────────────────────────────────────────────────────────────
# Step 1: Build Docker Images
# ─────────────────────────────────────────────────────────────────────────────
if ($Build) {
    Write-Host "🔨 Building Docker images..." -ForegroundColor Yellow
    docker compose build --no-cache
    if ($LASTEXITCODE -ne 0) {
        Write-Error "❌ Docker build failed!"
        exit 1
    }
    Write-Host "✅ Docker images built successfully" -ForegroundColor Green
} else {
    Write-Host "🔨 Building Docker images (if needed)..." -ForegroundColor Yellow
    docker compose build
    if ($LASTEXITCODE -ne 0) {
        Write-Error "❌ Docker build failed!"
        exit 1
    }
    Write-Host "✅ Docker images ready" -ForegroundColor Green
}

# ─────────────────────────────────────────────────────────────────────────────
# Step 2: Start Containers
# ─────────────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "🚀 Starting Docker containers..." -ForegroundColor Yellow
docker compose up -d
if ($LASTEXITCODE -ne 0) {
    Write-Error "❌ Failed to start containers!"
    exit 1
}
Write-Host "✅ Containers started" -ForegroundColor Green

# ─────────────────────────────────────────────────────────────────────────────
# Step 3: Wait for Services
# ─────────────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "⏳ Waiting for services to be ready..." -ForegroundColor Yellow

$maxAttempts = 30
$attempt = 0
$servicesReady = $false

while (-not $servicesReady -and $attempt -lt $maxAttempts) {
    Start-Sleep -Seconds 2
    $attempt++
    
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:8000/health" -UseBasicParsing -TimeoutSec 5 -ErrorAction SilentlyContinue
        if ($response.StatusCode -eq 200) {
            $servicesReady = $true
            Write-Host "✅ Backend is ready!" -ForegroundColor Green
        }
    } catch {
        Write-Host "   Attempt $attempt/$maxAttempts - Backend not ready yet..." -ForegroundColor Gray
    }
}

if (-not $servicesReady) {
    Write-Error "❌ Services failed to start within timeout!"
    docker compose logs backend
    exit 1
}

# ─────────────────────────────────────────────────────────────────────────────
# Step 4: Check Endpoints
# ─────────────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "🔍 Checking endpoints..." -ForegroundColor Yellow

$endpoints = @(
    @{ Name = "Backend Health"; Url = "http://localhost:8000/health" },
    @{ Name = "Nginx (PWA)"; Url = "http://localhost" },
    @{ Name = "Admin Panel"; Url = "http://localhost:5174" }
)

foreach ($endpoint in $endpoints) {
    try {
        $response = Invoke-WebRequest -Uri $endpoint.Url -UseBasicParsing -TimeoutSec 10
        Write-Host "✅ $($endpoint.Name): $($response.StatusCode)" -ForegroundColor Green
    } catch {
        Write-Host "⚠️  $($endpoint.Name): Failed - $($_.Exception.Message)" -ForegroundColor Yellow
    }
}

# ─────────────────────────────────────────────────────────────────────────────
# Step 5: Run Playwright Tests (if not skipped)
# ─────────────────────────────────────────────────────────────────────────────
if (-not $SkipTests) {
    Write-Host ""
    Write-Host "🧪 Running Playwright tests..." -ForegroundColor Yellow
    
    # Update playwright config for Docker environment
    $env:PLAYWRIGHT_BASE_URL = "http://localhost"
    
    Set-Location $ProjectRoot
    npx playwright test --reporter=list
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "✅ All tests passed!" -ForegroundColor Green
    } else {
        Write-Host ""
        Write-Host "❌ Some tests failed!" -ForegroundColor Red
    }
    
    # Reset environment
    Remove-Item Env:\PLAYWRIGHT_BASE_URL -ErrorAction SilentlyContinue
}

# ─────────────────────────────────────────────────────────────────────────────
# Step 6: Show Logs and Status
# ─────────────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "📊 Docker container status:" -ForegroundColor Cyan
docker compose ps

Write-Host ""
Write-Host "📝 Recent logs (last 20 lines):" -ForegroundColor Cyan
docker compose logs --tail=20

# ─────────────────────────────────────────────────────────────────────────────
# Step 7: Cleanup (unless KeepRunning)
# ─────────────────────────────────────────────────────────────────────────────
if (-not $KeepRunning) {
    Write-Host ""
    Write-Host "🧹 Stopping containers..." -ForegroundColor Yellow
    docker compose down
    Write-Host "✅ Containers stopped" -ForegroundColor Green
} else {
    Write-Host ""
    Write-Host "🟢 Containers are still running. Access points:" -ForegroundColor Green
    Write-Host "   - PWA:        http://localhost" -ForegroundColor Cyan
    Write-Host "   - Backend API: http://localhost:8000" -ForegroundColor Cyan
    Write-Host "   - Admin Panel: http://localhost:5174 (localhost only)" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "   To stop: docker compose down" -ForegroundColor Gray
}

Write-Host ""
Write-Host "╔════════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║                     Test Complete!                             ║" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
