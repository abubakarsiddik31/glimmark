; Adds Glimmark to the "Open with" list for .pdf files without taking over the default.
;
; Tauri's own `fileAssociations` setting makes the app the registered handler of the extension.
; That is more than a PDF reader should ask for, so it is not used. Instead the installer
; registers a handler class and lists it under OpenWithProgids; Windows then offers "Glimmark" in
; "Open with" and in Settings > Default apps, and whatever the reader already uses stays the default.
;
; Everything goes under SHCTX, which is HKCU for the per-user install this app uses.

!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr SHCTX "Software\Classes\Glimmark.pdf" "" "PDF document"
  WriteRegStr SHCTX "Software\Classes\Glimmark.pdf\DefaultIcon" "" "$INSTDIR\${MAINBINARYNAME}.exe,0"
  WriteRegStr SHCTX "Software\Classes\Glimmark.pdf\shell\open" "FriendlyAppName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "Software\Classes\Glimmark.pdf\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'
  WriteRegStr SHCTX "Software\Classes\.pdf\OpenWithProgids" "Glimmark.pdf" ""

  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe" "FriendlyAppName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\SupportedTypes" ".pdf" ""
  WriteRegStr SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe\shell\open\command" "" '"$INSTDIR\${MAINBINARYNAME}.exe" "%1"'

  ; Tell Explorer the associations changed.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue SHCTX "Software\Classes\.pdf\OpenWithProgids" "Glimmark.pdf"
  DeleteRegKey SHCTX "Software\Classes\Glimmark.pdf"
  DeleteRegKey SHCTX "Software\Classes\Applications\${MAINBINARYNAME}.exe"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
