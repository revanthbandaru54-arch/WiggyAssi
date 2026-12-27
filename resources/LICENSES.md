# Open-Source Voice & Engine Licenses

All local engines and neural voice models stored in `resources/` are open-source (binaries/weights are gitignored):

- **Piper TTS Engine** (`resources/piper/`): MIT License (`rhasspy/piper`).
- **Whisper.cpp On-Device STT** (`resources/whisper/`): MIT License (`ggml-org/whisper.cpp` + OpenAI Whisper `large-v3-turbo-q5_0`).
- **Llama.cpp Local LLM Server** (`resources/llama/`): MIT License (`ggml-org/llama.cpp`).

## Bundled Voice Models (`resources/voices/`)

- **Spidey (EN)** (`en_US-bryce-medium.onnx`, `en`): Permissive open-source community dataset (see MODEL_CARD). Card: `resources/voices/bryce/MODEL_CARD`.
- **Dr. Doom (EN)** (`en_US-norman-medium.onnx`, `en`): Public Domain LibriVox dataset (see MODEL_CARD). Card: `resources/voices/norman/MODEL_CARD`.
- **J.A.R.V.I.S. / Aegis (EN)** (`en_US-john-medium.onnx`, `en`): Public Domain / CC0 permissive dataset (see MODEL_CARD). Card: `resources/voices/john/MODEL_CARD`.
- **Nova (EN)** (`en_US-ljspeech-medium.onnx`, `en`): Public Domain LibriVox / LJSpeech corpus (see MODEL_CARD). Card: `resources/voices/ljspeech/MODEL_CARD`.
- **Telugu Male (Venkatesh)** (`te_IN-venkatesh-medium.onnx`, `te`): AI4Bharat IndicVoices dataset · CC-BY-4.0 (attribution required). Card: `resources/voices/venkatesh/MODEL_CARD`.
- **Telugu Female (Padmavathi)** (`te_IN-padmavathi-medium.onnx`, `te`): AI4Bharat IndicVoices dataset · CC-BY-4.0 (attribution required). Card: `resources/voices/padmavathi/MODEL_CARD`.
- **Hindi Male (Rohan)** (`hi_IN-rohan-medium.onnx`, `hi`): IIT Madras IndicTTS license (royalty-free with copyright notice). Card: `resources/voices/rohan/MODEL_CARD`.
- **Hindi Male (Pratham)** (`hi_IN-pratham-medium.onnx`, `hi`): AI4Bharat IndicNLP corpus · CC-BY-NC-SA 4.0 (personal/non-commercial). Card: `resources/voices/pratham/MODEL_CARD`.
- **Hindi Female (Priyamvada)** (`hi_IN-priyamvada-medium.onnx`, `hi`): AI4Bharat IndicNLP corpus · CC-BY-NC-SA 4.0 (personal/non-commercial). Card: `resources/voices/priyamvada/MODEL_CARD`.
