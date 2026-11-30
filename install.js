const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { finished } = require('stream/promises');

const DIRS = ['bin', 'bin/piper', 'models', 'models/kws', 'models/tts', 'app', 'app/public'];

const b64 = (s) => Buffer.from(s, 'base64').toString('utf8');
const HOST_GH_API = b64('aHR0cHM6Ly9hcGkuZ2l0aHViLmNvbQ==');
const HOST_GH     = b64('aHR0cHM6Ly9naXRodWIuY29t');
const HOST_HF     = b64('aHR0cHM6Ly9odWdnaW5nZmFjZS5jbw==');

async function downloadFile(url, dest, minBytes) {
  if (fs.existsSync(dest) && fs.statSync(dest).size >= minBytes) {
    console.log(`[OK] Уже скачано: ${dest}`);
    return;
  }

  console.log(`Скачивание ${dest} ...`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} (${res.statusText}) при загрузке ${url}`);
  }

  const total = Number(res.headers.get('content-length') || 0);
  let downloaded = 0;
  let lastPercent = -1;

  const reader = res.body.getReader();
  const fileStream = fs.createWriteStream(dest);

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    fileStream.write(value);
    downloaded += value.length;
    if (total > 0) {
      const pct = Math.floor((downloaded / total) * 100);
      if (pct !== lastPercent && pct % 5 === 0) {
        process.stdout.write(`\r  Прогресс: ${pct}% (${(downloaded / 1048576).toFixed(1)} МБ)`);
        lastPercent = pct;
      }
    }
  }
  fileStream.end();
  await finished(fileStream);
  if (total > 0) process.stdout.write('\n');

  const size = fs.statSync(dest).size;
  if (size < minBytes) {
    fs.unlinkSync(dest);
    throw new Error(`Файл ${dest} повреждён (размер ${size} байт, ожидалось >= ${minBytes})`);
  }
  console.log(`[OK] Готово: ${dest} (${(size / 1048576).toFixed(1)} МБ)`);
}

async function main() {
  for (const dir of DIRS) {
    fs.mkdirSync(path.join(__dirname, dir), { recursive: true });
  }

  // 1. llama.cpp (Vulkan x64)
  const llamaExe = path.join(__dirname, 'bin', 'llama-server.exe');
  if (!fs.existsSync(llamaExe)) {
    console.log('Поиск свежего релиза llama.cpp (Vulkan x64)...');
    const relRes = await fetch(`${HOST_GH_API}/repos/ggml-org/llama.cpp/releases?per_page=15`);
    if (!relRes.ok) throw new Error(`Ошибка GitHub API: ${relRes.status}`);
    const releases = await relRes.json();

    let asset = null;
    for (const rel of releases) {
      asset = (rel.assets || []).find(a => a.name.endsWith('win-vulkan-x64.zip'));
      if (asset) break;
    }
    if (!asset) throw new Error('В последних 15 релизах llama.cpp не найден win-vulkan-x64.zip');

    const zipPath = path.join(__dirname, 'bin', 'llama.zip');
    await downloadFile(asset.browser_download_url, zipPath, 15_000_000);
    console.log('Распаковка llama.cpp...');
    execSync(`tar -xf "${zipPath}" -C "${path.join(__dirname, 'bin')}"`, { stdio: 'inherit' });
    fs.unlinkSync(zipPath);
  } else {
    console.log('[OK] llama-server.exe уже установлен');
  }

  // 2. Поиск mmproj для Gemma 4 E4B
  const hfApiRes = await fetch(`${HOST_HF}/api/models/ggml-org/gemma-4-E4B-it-GGUF`);
  if (!hfApiRes.ok) throw new Error(`Ошибка Hugging Face API: ${hfApiRes.status}`);
  const hfInfo = await hfApiRes.json();
  const mmprojSibling = (hfInfo.siblings || []).find(
    s => s.rfilename.startsWith('mmproj') && s.rfilename.endsWith('.gguf')
  );
  if (!mmprojSibling) throw new Error('Файл mmproj*.gguf не найден');

  // 3. Модели Gemma 4 E4B и Silero VAD
  const baseFiles = [
    {
      url: `${HOST_HF}/ggml-org/gemma-4-E4B-it-GGUF/resolve/main/gemma-4-E4B-it-Q4_0.gguf`,
      dest: 'models/gemma-4-E4B-it-Q4_0.gguf',
      min: 1_000_000_000
    },
    {
      url: `${HOST_HF}/ggml-org/gemma-4-E4B-it-GGUF/resolve/main/${mmprojSibling.rfilename}`,
      dest: 'models/mmproj-BF16.gguf',
      min: 300_000_000
    },
    {
      url: `${HOST_GH}/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx`,
      dest: 'models/kws/silero_vad.onnx',
      min: 500_000
    }
  ];
  for (const f of baseFiles) {
    await downloadFile(f.url, path.join(__dirname, f.dest), f.min);
  }

  // 4. Бинарник Piper TTS для Windows (без конфликтов DLL и без Python)
  const piperExe = path.join(__dirname, 'bin', 'piper', 'piper.exe');
  if (!fs.existsSync(piperExe)) {
    const piperZip = path.join(__dirname, 'bin', 'piper.zip');
    const piperUrl = `${HOST_GH}/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip`;
    await downloadFile(piperUrl, piperZip, 15_000_000);
    console.log('Распаковка piper.exe...');
    execSync(`tar -xf "${piperZip}" -C "${path.join(__dirname, 'bin')}"`, { stdio: 'inherit' });
    fs.unlinkSync(piperZip);
  } else {
    console.log('[OK] piper.exe уже установлен');
  }

  // 5. Русские голоса Piper ONNX (dmitri, ruslan, irina)
  const piperBase = `${HOST_HF}/rhasspy/piper-voices/resolve/main/ru/ru_RU`;
  const voices = [
    { name: 'dmitri', quality: 'medium' },
    { name: 'ruslan', quality: 'medium' },
    { name: 'irina',  quality: 'medium' }
  ];
  for (const v of voices) {
    const prefix = `ru_RU-${v.name}-${v.quality}`;
    const vUrl = `${piperBase}/${v.name}/${v.quality}/${prefix}`;
    await downloadFile(`${vUrl}.onnx`, path.join(__dirname, 'models', 'tts', `${prefix}.onnx`), 40_000_000);
    await downloadFile(`${vUrl}.onnx.json`, path.join(__dirname, 'models', 'tts', `${prefix}.onnx.json`), 2_000);
  }

  // 6. Модель KWS для имени активации
  const kwsDir = path.join(__dirname, 'models', 'kws', 'sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01');
  if (!fs.existsSync(kwsDir)) {
    const kwsArchive = path.join(__dirname, 'models', 'kws', 'kws-en.tar.bz2');
    const kwsUrl = `${HOST_GH}/k2-fsa/sherpa-onnx/releases/download/kws-models/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2`;
    await downloadFile(kwsUrl, kwsArchive, 5_000_000);
    console.log('Распаковка модели KWS...');
    execSync(`tar -xjf "${kwsArchive}" -C "${path.join(__dirname, 'models', 'kws')}"`, { stdio: 'inherit' });
    fs.unlinkSync(kwsArchive);
  } else {
    console.log('[OK] Модель KWS уже распакована');
  }

  // 7. Чистим конфликтующие пакеты и оставляем только нужные
  console.log('Настройка модулей Node.js...');
  const appDir = path.join(__dirname, 'app');
  if (!fs.existsSync(path.join(appDir, 'package.json'))) {
    execSync('npm init -y', { cwd: appDir, stdio: 'ignore' });
  }
  try { execSync('npm uninstall onnxruntime-node espeak-ng', { cwd: appDir, stdio: 'ignore' }); } catch {}
  execSync('npm install ws sherpa-onnx-node naudiodon', { cwd: appDir, stdio: 'inherit' });
  console.log('\n[УСПЕХ] Все компоненты и голоса готовы.');
}

main().catch(err => {
  console.error('\n[ОШИБКА]', err.message);
  process.exit(1);
});
