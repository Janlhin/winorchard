; WinOrchard's additions to Tauri's installer (tauri.conf.json: installerHooks): the last page lets people choose the
; Start menu entry as well as the desktop shortcut, and an install over an existing one starts from what they chose
; before. `/S /NS` installs silently without either (docs/RELEASING.md).

!macro NSIS_HOOK_PREINSTALL
  ; Nobody is asked when it runs silently: leave the shortcuts as they are, so a deleted one stays away.
  ${If} ${Silent}
  ${OrIf} $PassiveMode = 1
    Push $0
    ReadRegStr $0 SHCTX "${UNINSTKEY}" "DisplayVersion"
    ${If} $0 != ""
      StrCpy $NoShortcutMode 1
    ${EndIf}
    Pop $0
  ${EndIf}
!macroend

; Tauri inserts this right before the last page, so the page's settings can still be changed.
!macro NSIS_HOOK_PREFINISHPAGE
  ; The page declares this one itself, but only after the functions below; its guard keeps it from doing so twice.
  !define MUI_FINISHPAGE_SHOWREADME_VARIABLES
  Var mui.FinishPage.ShowReadme
  Var StartMenuCheckbox
  Var WantsDesktop
  Var WantsStartMenu

  !define MUI_CUSTOMFUNCTION_GUIINIT ReadEarlierChoice
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW ShowShortcutChoices
  !define MUI_PAGE_CUSTOMFUNCTION_LEAVE ApplyShortcutChoices

  ; Runs before the first page: a later one may uninstall the old version, shortcuts included.
  Function ReadEarlierChoice
    StrCpy $WantsDesktop ${BST_CHECKED}
    StrCpy $WantsStartMenu ${BST_CHECKED}
    Push $0
    ReadRegStr $0 SHCTX "${UNINSTKEY}" "DisplayVersion"
    ${If} $0 != ""
      ${IfNot} ${FileExists} "$DESKTOP\${PRODUCTNAME}.lnk"
        StrCpy $WantsDesktop ${BST_UNCHECKED}
      ${EndIf}
      ${IfNot} ${FileExists} "$SMPROGRAMS\${PRODUCTNAME}.lnk"
        StrCpy $WantsStartMenu ${BST_UNCHECKED}
      ${EndIf}
    ${EndIf}
    ${If} $NoShortcutMode = 1
      StrCpy $WantsDesktop ${BST_UNCHECKED}
      StrCpy $WantsStartMenu ${BST_UNCHECKED}
    ${EndIf}
    Pop $0
  FunctionEnd

  Function ShowShortcutChoices
    SendMessage $mui.FinishPage.ShowReadme ${BM_SETCHECK} $WantsDesktop 0
    ; Below the page's own two checkboxes, in the same look.
    ${NSD_CreateCheckbox} 120u 130u 195u 10u "Create Start menu shortcut"
    Pop $StartMenuCheckbox
    SetCtlColors $StartMenuCheckbox "${MUI_TEXTCOLOR}" "${MUI_BGCOLOR}"
    SendMessage $StartMenuCheckbox ${BM_SETCHECK} $WantsStartMenu 0
  FunctionEnd

  ; The page itself creates the desktop shortcut when that box is checked, after this.
  Function ApplyShortcutChoices
    ; `/NS` means hands off: neither add nor remove.
    ${If} $NoShortcutMode = 1
      Return
    ${EndIf}
    SendMessage $mui.FinishPage.ShowReadme ${BM_GETCHECK} 0 0 $WantsDesktop
    ${If} $WantsDesktop <> ${BST_CHECKED}
      Delete "$DESKTOP\${PRODUCTNAME}.lnk"
    ${EndIf}
    ; The Start menu entry is already there: installing adds it.
    SendMessage $StartMenuCheckbox ${BM_GETCHECK} 0 0 $WantsStartMenu
    ${If} $WantsStartMenu <> ${BST_CHECKED}
      Delete "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    ${EndIf}
  FunctionEnd
!macroend
