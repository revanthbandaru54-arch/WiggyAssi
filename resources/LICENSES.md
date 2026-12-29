# Open-Source Voice & Engine Licenses

All local engines and neural voice models used by **WiggyAssi** are open-source. Downloaded binaries and model weights live in `resources/` (or the user's app-data directory when fetched on demand) and are excluded from Git via `.gitignore`.

## Local Engines

- **Piper TTS Engine** (`resources/piper/`): MIT License (`rhasspy/piper`).
- **Whisper.cpp On-Device STT** (`resources/whisper/` or app-data `whisper-runtime/`): MIT License (`ggml-org/whisper.cpp`).
- **Llama.cpp Local LLM Server** (`resources/llama/`): MIT License (`ggml-org/llama.cpp`).

## On-Demand Whisper Models (OpenAI Whisper / `ggml-org` / `ggerganov`)

- `ggml-base.bin` (`base`, Fast tier) — MIT License.
- `ggml-small.bin` (`small`, Balanced tier) — MIT License.
- `ggml-large-v3-turbo-q5_0.bin` (`large-v3-turbo-q5_0`, Studio Pro recommended tier) — MIT License.
- `ggml-large-v3-q5_0.bin` (`large-v3-q5_0`, Ultra Max tier) — MIT License.

## Neural Voice Models (`resources/voices/`)

- **Cori — High UK Female** (`en_GB-cori-high.onnx`, `en`): Public Domain (LibriVox). Default for **Nova**.
- **LJSpeech — High US Female** (`en_US-ljspeech-high.onnx`, `en`): Public Domain (LJ Speech). Default for **Aegis**.
- **Bryce — Bright US Male** (`en_US-bryce-medium.onnx`, `en`): Public Domain. Default for **Spidey** & **Spidey · Web-Drop**.
- **Norman — Deep US Male** (`en_US-norman-medium.onnx`, `en`): Public Domain (LibriVox). Default for **Dr. Doom**.
- **John — Tactical US Male** (`en_US-john-medium.onnx`, `en`): Public Domain (LibriVox). Default for **Dexter** & **J.A.R.V.I.S. Core**.
- **LJSpeech — Medium US Female** (`en_US-ljspeech-medium.onnx`, `en`): Public Domain (LibriVox).
- **Venkatesh — Native Telugu Male** (`te_IN-venkatesh-medium.onnx`, `te`): AI4Bharat IndicVoices · CC-BY-4.0 (attribution required).
- **Padmavathi — Native Telugu Female** (`te_IN-padmavathi-medium.onnx`, `te`): AI4Bharat IndicVoices · CC-BY-4.0 (attribution required).
- **Pratham — Expressive Hindi Male** (`hi_IN-pratham-medium.onnx`, `hi`): AI4Bharat IndicNLP · CC-BY-NC-SA 4.0 (personal/non-commercial).
- **Priyamvada — Native Hindi Female** (`hi_IN-priyamvada-medium.onnx`, `hi`): AI4Bharat IndicNLP · CC-BY-NC-SA 4.0 (personal/non-commercial).
- **Rohan — Native Hindi Male** (`hi_IN-rohan-medium.onnx`, `hi`): IIT Madras IndicTTS (royalty-free with copyright notice).
