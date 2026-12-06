# One-time Windows virtual camera without running OBS UI.
# Option A (simplest): install OBS Studio — driver is included.
# Option B: download obs-virtualcam release zip and:
#   regsvr32 /n /i:1 "path\to\obs-virtualsource.dll"
Write-Host "Install Python 3, then:"
Write-Host "  pip install pyvirtualcam numpy"
Write-Host "Install OBS Studio (or register obs-virtualsource.dll) so 'OBS Virtual Camera' appears."
Write-Host "You do NOT need to open OBS while using reengn."
