# Check Supabase setup
$baseUrl = "https://aruqajvwpilrwnhihpgh.supabase.co"
$anonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFydXFhanZ3cGlscnduaGlocGdoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEwODk1NzgsImV4cCI6MjA5NjY2NTU3OH0.b7BKs0ht7GTxptYne0vPZlKi_BonE43l-18MGyvCtzc"
$serviceKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFydXFhanZ3cGlscnduaGlocGdoIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MTA4OTU3OCwiZXhwIjoyMDk2NjY1NTc4fQ.HkzhpzLhuvXgfMI70Ge8zrnXOeEG1XCDpJ1o0oGud9Q"

Write-Host "=== Checking Supabase Setup ===" -ForegroundColor Cyan

# Check REST API
try {
    $headers = @{
        "apikey" = $anonKey
        "Authorization" = "Bearer $anonKey"
    }
    $response = Invoke-RestMethod -Uri "$baseUrl/rest/v1/" -Method GET -Headers $headers
    Write-Host "✓ REST API is working" -ForegroundColor Green
} catch {
    Write-Host " REST API failed: $_" -ForegroundColor Red
}

# Check tables
try {
    $tables = @("user_profiles", "shared_analysis", "progress_entries", "payments")
    foreach ($table in $tables) {
        $response = Invoke-RestMethod -Uri "$baseUrl/rest/v1/$table?limit=0" -Method GET -Headers $headers
        Write-Host "✓ Table $table exists" -ForegroundColor Green
    }
} catch {
    Write-Host "✗ Tables check failed: $_" -ForegroundColor Red
}

# Check Edge Functions
Write-Host "`n=== Edge Functions ===" -ForegroundColor Cyan
try {
    $headers = @{
        "Authorization" = "Bearer $serviceKey"
    }
    $response = Invoke-RestMethod -Uri "$baseUrl/functions/v1" -Method GET -Headers $headers
    Write-Host "Functions deployed:" -ForegroundColor Green
    $response | ForEach-Object { Write-Host "  - $($_.name)" }
} catch {
    Write-Host "✗ Functions check failed: $_" -ForegroundColor Red
}

Write-Host "`n=== Summary ===" -ForegroundColor Cyan
Write-Host "Project: aruqajvwpilrwnhihpgh"
Write-Host "URL: $baseUrl"
Write-Host "Status: Active"
