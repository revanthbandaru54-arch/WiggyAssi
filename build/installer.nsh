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
    !define MUI_WELCOMEPAGE_TEXT "Welcome to the WiggyAssi Setup Wizard.$\r$\n$\r$\nThis lightweight installer sets up:$\r$\n  • On-device Whisper Speech Recognition (downloaded on demand in your chosen tier)$\r$\n  • Studio-grade Piper Neural Voices (HQ English, Telugu & Hindi)$\r$\n  • Built-in llama.cpp Local AI Runtime & Focus-Safe Overlay$\r$\n$\r$\nNext, pick which Whisper speech model tier to download from the internet inside our interactive Setup Studio."
    !insertmacro MUI_PAGE_WELCOME
  !macroend

  !macro customPageAfterChangeDir
    Page custom WhisperTierPageCreate WhisperTierPageLeave
  !macroend

  !macro customHeader
    Function WhisperTierPageCreate
      !insertmacro MUI_HEADER_TEXT "On-Device Whisper Speech Model" "Select which Whisper speech tier to download from the internet"
      nsDialogs::Create 1018
      Pop $WhisperDialog
      ${If} $WhisperDialog == error
        Abort
      ${EndIf}

      ${NSD_CreateLabel} 0 0 100% 24u "Whisper files are NOT bundled in this installer to keep it fast and lightweight. Your chosen Whisper engine and model tier will download from the internet inside Setup Studio after installation."
      Pop $0

      ${NSD_CreateRadioButton} 8u 28u 100% 18u "Studio Pro — Large v3 Turbo Q5 (547 MB · Recommended · Downloads in Setup Studio)"
      Pop $RadioTurbo

      ${NSD_CreateRadioButton} 8u 52u 100% 18u "Fast — Whisper Base (142 MB · Lightweight · Downloads in Setup Studio)"
      Pop $RadioBase

      ${NSD_CreateRadioButton} 8u 76u 100% 18u "Balanced — Whisper Small (466 MB · Everyday Dictation · Downloads in Setup Studio)"
      Pop $RadioSmall

      ${NSD_CreateRadioButton} 8u 100u 100% 18u "Ultra Max — Large v3 Full Q5 (1.08 GB · Max Indic Precision · Downloads in Setup Studio)"
      Pop $RadioUltra

      ${NSD_CreateRadioButton} 8u 124u 100% 18u "Cloud STT Only — Skip Local Whisper (0 MB download)"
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

    CreateDirectory "$APPDATA\wiggyassi"
    FileOpen $0 "$APPDATA\wiggyassi\installer-choice.json" w
    FileWrite $0 '{"selectedTier":"$SelectedWhisperTier","pendingWizard":true}'
    FileClose $0
  !macroend
!endif
