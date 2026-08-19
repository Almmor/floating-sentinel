Set WshShell = CreateObject("WScript.Shell")
WshShell.Run """%~dp0API Monitor.exe""", 1, False
Set WshShell = Nothing
