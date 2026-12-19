!macro customInstall
  ; Force desktop shortcut to use the app icon (fixes default/blank icon cache cases)
  IfFileExists "$DESKTOP\${PRODUCT_FILENAME}.lnk" 0 +4
    Delete "$DESKTOP\${PRODUCT_FILENAME}.lnk"
    CreateShortCut "$DESKTOP\${PRODUCT_FILENAME}.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0
  IfFileExists "$DESKTOP\Skeld Browser.lnk" 0 +3
    Delete "$DESKTOP\Skeld Browser.lnk"
    CreateShortCut "$DESKTOP\Skeld Browser.lnk" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME}" 0
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customInstallMode
  ; no-op
!macroend
