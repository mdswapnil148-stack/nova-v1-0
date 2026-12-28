$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$voice = Join-Path $root 'voice'
New-Item -ItemType Directory -Force -Path $voice | Out-Null
$python = Join-Path $voice 'python'
$exe = Join-Path $python 'python.exe'
if (!(Test-Path $exe)) {
  $archive = Join-Path $voice 'python-embed.zip'
  Invoke-WebRequest -UseBasicParsing 'https://www.python.org/ftp/python/3.12.10/python-3.12.10-embed-amd64.zip' -OutFile $archive
  Expand-Archive -LiteralPath $archive -DestinationPath $python
  Add-Content (Join-Path $python 'python312._pth') 'import site'
  $bootstrap = Join-Path $voice 'get-pip.py'
  Invoke-WebRequest -UseBasicParsing 'https://bootstrap.pypa.io/get-pip.py' -OutFile $bootstrap
  & $exe $bootstrap --no-warn-script-location
  if ($LASTEXITCODE -ne 0) { throw 'pip setup failed' }
}
& $exe -m pip install 'piper-tts==1.9.2' 'msvc-runtime==14.51.36231' --no-warn-script-location
if ($LASTEXITCODE -ne 0) { throw 'Piper setup failed' }
$base = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_GB/northern_english_male/medium'
foreach ($file in @('en_GB-northern_english_male-medium.onnx','en_GB-northern_english_male-medium.onnx.json','MODEL_CARD')) {
  Invoke-WebRequest -UseBasicParsing "$base/$file" -OutFile (Join-Path $voice $file)
}
$hash = (Get-FileHash (Join-Path $voice 'en_GB-northern_english_male-medium.onnx') -Algorithm SHA256).Hash
if ($hash -ne '41199D55776C142C151E018CF77BEA80CA5F01B7B834F81CD781DF5B751BF2FB') { throw 'Voice model hash mismatch' }
Write-Output 'NOVA voice setup complete.'
