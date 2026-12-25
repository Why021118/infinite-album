Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!define PRODUCT "无限相册"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\无限相册"
!define MUI_ICON "Local.ico"
!define MUI_UNICON "Local.ico"
!define MUI_WELCOMEPAGE_TEXT "安装前请退出无限相册。安装程序将为当前用户创建桌面和开始菜单快捷方式。$\r$\n$\r$\n升级时会保留本机图库。"
Name "无限相册"
OutFile "PhotoLocal.exe"
InstallDir "$LOCALAPPDATA\Programs\无限相册"
SetCompressor zlib
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "无限相册"
VIAddVersionKey "FileDescription" "无限相册 Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "无限相册"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Section
  SetShellVarContext current
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\无限相册"
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File /r "无限相册\*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\无限相册.lnk" "$INSTDIR\无限相册.exe"
  CreateShortcut "$DESKTOP\无限相册.lnk" "$INSTDIR\无限相册.exe"
  WriteRegStr HKCU "${REGKEY}" "DisplayName" "无限相册"
  WriteRegStr HKCU "${REGKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\无限相册.exe"
  WriteRegStr HKCU "${REGKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${REGKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${REGKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\无限相册"
  Delete "$DESKTOP\无限相册.lnk"
  Delete "$SMPROGRAMS\无限相册.lnk"
  DeleteRegKey HKCU "${REGKEY}"
  !include "cleanup.nsh"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
