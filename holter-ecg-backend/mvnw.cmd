@REM ----------------------------------------------------------------------------
@REM  Maven Wrapper startup batch script for Windows
@REM ----------------------------------------------------------------------------

@echo off
setlocal

set MAVEN_PROJECTBASEDIR=%~dp0
set WRAPPER_JAR="%MAVEN_PROJECTBASEDIR%.mvn\wrapper\maven-wrapper.jar"
set WRAPPER_PROPERTIES="%MAVEN_PROJECTBASEDIR%.mvn\wrapper\maven-wrapper.properties"

@REM Determine Maven home from wrapper properties
for /f "tokens=1,* delims==" %%a in (%WRAPPER_PROPERTIES%) do (
    if "%%a"=="distributionUrl" set MVNW_DIST_URL=%%b
)

@REM Check if Maven is already downloaded
set MAVEN_HOME=%USERPROFILE%\.m2\wrapper\dists\apache-maven-3.9.6
if exist "%MAVEN_HOME%\bin\mvn.cmd" (
    "%MAVEN_HOME%\bin\mvn.cmd" %*
    goto end
)

@REM Download Maven if not present
echo Maven not found locally. Downloading Maven 3.9.6...
mkdir "%MAVEN_HOME%" 2>nul
set MVN_ZIP=%TEMP%\apache-maven-3.9.6-bin.zip

powershell -Command "& { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri '%MVNW_DIST_URL%' -OutFile '%MVN_ZIP%' -UseBasicParsing }"
if errorlevel 1 (
    echo ERROR: Failed to download Maven. Please install Maven manually.
    echo Download from: https://maven.apache.org/download.cgi
    exit /b 1
)

echo Extracting Maven...
powershell -Command "& { Expand-Archive -Path '%MVN_ZIP%' -DestinationPath '%USERPROFILE%\.m2\wrapper\dists' -Force }"
del "%MVN_ZIP%" 2>nul

@REM Run Maven
if exist "%MAVEN_HOME%\bin\mvn.cmd" (
    "%MAVEN_HOME%\bin\mvn.cmd" %*
) else (
    @REM Try to find it with the nested directory structure
    for /d %%d in ("%USERPROFILE%\.m2\wrapper\dists\apache-maven-*") do (
        if exist "%%d\bin\mvn.cmd" (
            "%%d\bin\mvn.cmd" %*
            goto end
        )
    )
    echo ERROR: Maven installation failed. Please install Maven manually.
    exit /b 1
)

:end
endlocal
