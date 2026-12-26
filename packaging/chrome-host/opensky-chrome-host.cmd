@echo off
rem Chrome starts this for the Opensky page reader extension. It runs Opensky's
rem own Node (inside Opensky.exe) with the small relay next to this file.
set ELECTRON_RUN_AS_NODE=1
"%~dp0..\..\Opensky.exe" "%~dp0host.js" %*
