@echo off
rem Starts the database and the backend for a phone that is connected with adb. Close the window to stop the backend.
cd /d "%~dp0backend"
set "PG=C:\Program Files\PostgreSQL\18\bin"
rem A fresh start, also when the database got stuck the last time. It repairs itself from its log, so nothing is lost.
"%PG%\pg_ctl.exe" -D ..\.database -o "-p 55432 -c listen_addresses=127.0.0.1" -l ..\.database\log.txt -m immediate -w restart
"%PG%\psql.exe" -h 127.0.0.1 -p 55432 -U done -d postgres -tAc "select 1 from pg_database where datname='done_dev'" | findstr 1 >nul || "%PG%\createdb.exe" -h 127.0.0.1 -p 55432 -U done done_dev
.venv\Scripts\python -m alembic upgrade head
rem The way from the phone is lost whenever the phone reconnects, so it is made again every 5 seconds.
set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
start "" /b cmd /c "for /l %%i in (0,0,1) do @("%ADB%" reverse tcp:8010 tcp:8010 & ping -n 6 127.0.0.1) >nul 2>&1"
.venv\Scripts\python -m uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8010
