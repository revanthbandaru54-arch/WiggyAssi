!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!ifndef BUILD_UNINSTALLER
  Var WhisperDialog
  Var RadioBase
  Var RadioSmall
  Var RadioTurbo
  Var RadioUltra
  Var RadioCloud
  Var SelectedWhisperTier

  !macro customWelcomePage
    !define MUI_WELCOMEPAGE_TITLE "WiggyAssi Studio · On-Device Multilingual AI"
    !define MUI_WELCOMEPAGE_TEXT "Welcome to the WiggyAssi Setup Wizard.$\r$\n$\r$\nThis all-in-one installer bundles:$\r$\n  • On-device Whisper Speech Recognition (English, Telugu, Hindi)$\r$\n  • Studio-grade Piper Neural Voices (HQ English, Telugu & Hindi)$\r$\n  • Built-in llama.cpp Local AI Runtime & Focus-Safe Overlay$\r$\n$\r$\nNext, you can choose your preferred Whisper speech model tier and finish inside our interactive Setup Studio."
    !insertmacro MUI_PAGE_WELCOME
  !macroend

  !macro customPageAfterChangeDir
    Page custom WhisperTierPageCreate WhisperTierPageLeave
  !macroend

  !macro customHeader
    Function WhisperTierPageCreate
      !insertmacro MUI_HEADER_TEXT "On-Device Whisper Speech Model" "Select the speech recognition tier to configure with WiggyAssi"
      nsDialogs::Create 1018
      Pop $WhisperDialog
      ${If} $WhisperDialog == error
        Abort
      ${EndIf}

      ${NSD_CreateLabel} 0 0 100% 24u "Choose your default Whisper STT tier. Studio Pro is pre-bundled offline — other tiers can be downloaded in the interactive Setup Studio immediately after install."
      Pop $0

      ${NSD_CreateRadioButton} 8u 28u 100% 18u "Studio Pro — Large v3 Turbo Q5 (547 MB · Pre-Bundled Offline · Recommended)"
      Pop $RadioTurbo

      ${NSD_CreateRadioButton} 8u 52u 100% 18u "Fast — Whisper Base (142 MB · Lightweight · Downloaded in Setup Studio)"
      Pop $RadioBase

      ${NSD_CreateRadioButton} 8u 76u 100% 18u "Balanced — Whisper Small (466 MB · Everyday Dictation · Setup Studio)"
      Pop $RadioSmall

      ${NSD_CreateRadioButton} 8u 100u 100% 18u "Ultra Max — Large v3 Full Q5 (1.08 GB · Max Indic Precision · Setup Studio)"
      Pop $RadioUltra

      ${NSD_CreateRadioButton} 8u 124u 100% 18u "Cloud STT Only — Skip local Whisper model (saves 547 MB disk space)"
      Pop $RadioCloud

      ${NSD_Check} $RadioTurbo
      nsDialogs::Show
    FunctionEnd

    Function WhisperTierPageLeave
      StrCpy $SelectedWhisperTier "large-v3-turbo-q5_0"
      ${NSD_GetState} $RadioBase $0
      ${If} $0 == ${BST_CHECKED}
        StrCpy $SelectedWhisperTier "base"
      ${EndIf}
      ${NSD_GetState} $RadioSmall $0
      ${If} $0 == ${BST_CHECKED}
        StrCpy $SelectedWhisperTier "small"
      ${EndIf}
      ${NSD_GetState} $RadioUltra $0
      ${If} $0 == ${BST_CHECKED}
        StrCpy $SelectedWhisperTier "large-v3-q5_0"
      ${EndIf}
      ${NSD_GetState} $RadioCloud $0
      ${If} $0 == ${BST_CHECKED}
        StrCpy $SelectedWhisperTier "cloud"
      ${EndIf}
    FunctionEnd
  !macroend

  !macro customInstall
    ${If} $SelectedWhisperTier == ""
      StrCpy $SelectedWhisperTier "large-v3-turbo-q5_0"
    ${EndIf}

    CreateDirectory "$INSTDIR\resources\whisper"
    FileOpen $0 "$INSTDIR\resources\whisper\installer-choice.json" w
    FileWrite $0 '{"selectedTier":"$SelectedWhisperTier","pendingWizard":true}'
    FileClose $0

    ${If} $SelectedWhisperTier == "cloud"
      Delete "$INSTDIR\resources\whisper\models\ggml-large-v3-turbo-q5_0.bin"
    ${EndIf}
  !macroend
!endif
