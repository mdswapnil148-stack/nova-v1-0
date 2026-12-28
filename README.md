# NOVA v1.0 — Personal Intelligent Assistant

Local Windows desktop-style assistant with a browser workspace. Node.js 22.13+ runs the app and SQLite. A portable Python runtime is used for Piper speech only. No paid API is required.

## Start

On Windows x64, first run `powershell -File setup-voice.ps1` from this folder to download the voice and portable runtime. Then run `node server.mjs` and open http://127.0.0.1:5190. Stop with Ctrl+C.

Turn **Voice: on** in Assistant to hear replies. **Speak** uses the browser's speech recognition, which may require microphone permission and an online browser speech service. The bundled voice output runs locally.

## Features

- Offline command replies, with optional locally installed Ollama models selected in Settings.
- Windows quick actions for Notepad, Calculator and Explorer.
- File search within the configured folder, up to four levels and 5,000 entries. Open a result explicitly.
- SQLite conversation history, saved memory notes and reminders.
- CPU, RAM and free-space display. Reminders appear while the workspace is open.
- Web search opens a Google results tab.

The default command mode is rule based. Open-ended AI requires a separately installed and running Ollama model. Browser speech recognition availability depends on the browser.

## Voice attribution

NOVA uses Piper's `en_GB-northern_english_male-medium` voice. It is a general British English voice and is not a reproduction of the fictional JARVIS voice.

- Model and dataset credit: [Piper voice model card](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_GB/northern_english_male/medium/MODEL_CARD)
- Dataset: [OpenSLR 83](https://www.openslr.org/83/), CC BY-SA 4.0 as listed on the model card.
- Piper runtime: [OHF-Voice Piper](https://github.com/OHF-Voice/piper1-gpl), version 1.9.2.
- Voice model SHA-256: `41199d55776c142c151e018cf77bea80ca5f01b7b834f81cd781df5b751bf2fb`.

The setup script downloads the model and portable Python packages into `voice/`. Local workspace data is in `data/nova.sqlite`. Both directories are excluded from Git.
