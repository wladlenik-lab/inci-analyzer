$baseUrl = "https://aruqajvwpilrwnhihpgh.supabase.co"
$anonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFydXFhanZ3cGlscnduaGlocGdoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEwODk1NzgsImV4cCI6MjA5NjY2NTU3OH0.b7BKs0ht7GTxptYne0vPZlKi_BonE43l-18MGyvCtzc"

Write-Host "Checking Supabase..." -ForegroundColor Cyan

$headers = @{
    "apikey" = $anonKey
    "Authorization" = "Bearer $anonKey"
}

try {
    $response = Invoke-RestMethod -Uri "$baseUrl/rest/v1/" -Method GET -Headers $headers
    Write-Host "REST API: OK" -ForegroundColor Green
} catch {
    Write-Host "REST API: FAILED" -ForegroundColor Red
    Write-Host $_.Exception.Message
}

$tables = @("user_profiles", "shared_analysis", "progress_entries", "payments")
foreach ($table in $tables) {
    try {
        $response = Invoke-RestMethod -Uri "$baseUrl/rest/v1/$table?limit=0" -Method GET -Headers $headers
        Write-Host "Table $table : OK" -ForegroundColor Green
    } catch {
        Write-Host "Table $table : FAILED" -ForegroundColor Red
    }
}

Write-Host "Done" -ForegroundColor Cyan
