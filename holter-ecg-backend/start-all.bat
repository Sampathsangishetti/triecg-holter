@echo off
echo Starting Holter ECG Backend Microservices...

:: Start Eureka first
echo Starting Eureka Server...
start "Eureka Server" cmd /k "mvn spring-boot:run -pl eureka-server"

:: Wait a little bit for Eureka to come up before starting the other services
echo Waiting 10 seconds for Eureka to start...
timeout /t 10 /nobreak

echo Starting API Gateway...
start "API Gateway" cmd /k "mvn spring-boot:run -pl api-gateway"

echo Starting User Service...
start "User Service" cmd /k "mvn spring-boot:run -pl user-service"

echo Starting ECG Service...
start "ECG Service" cmd /k "mvn spring-boot:run -pl ecg-service"

echo Starting Report Service...
start "Report Service" cmd /k "mvn spring-boot:run -pl report-service"

echo.
echo All background services are starting in separate windows!
pause
