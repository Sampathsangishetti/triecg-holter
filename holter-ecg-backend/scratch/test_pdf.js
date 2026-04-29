const http = require('http');
const fs = require('fs');

const reportData = {
    userId: 1,
    recordId: 14,
    patientName: "Test Patient",
    patientDob: "1990-01-01",
    age: "34",
    gender: "Male",
    phoneNumber: "1234567890",
    deviceNumber: "DEV-1002",
    recordDurationSeconds: 60,
    heartRate: 72,
    minHeartRate: 60,
    maxHeartRate: 100,
    prInterval: 160,
    qrsDuration: 85,
    qtcInterval: 410,
    totalQrsComplexes: 72,
    rhythmClassification: "Normal Sinus Rhythm",
    conclusion: "Normal trace.",
    physicianComment: "No issues.",
    atrialFibrillationDetected: false,
    savedStrips: [],
    hrTrendImageBase64: "",
    afibTrendImageBase64: ""
};

const postData = JSON.stringify(reportData);

const options = {
    hostname: 'localhost',
    port: 9000, // Gateway
    path: '/api/reports/generate',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData)
    }
};

console.log("Sending test request to gateway...");

const req = http.request(options, (res) => {
    console.log(`STATUS: ${res.statusCode}`);
    console.log(`HEADERS: ${JSON.stringify(res.headers)}`);
    
    if (res.statusCode !== 200) {
        let errorData = '';
        res.on('data', (chunk) => { errorData += chunk; });
        res.on('end', () => {
            console.error(`Error Response: ${errorData}`);
            process.exit(1);
        });
        return;
    }

    const fileStream = fs.createWriteStream('test_report.pdf');
    res.pipe(fileStream);

    fileStream.on('finish', () => {
        fileStream.close();
        console.log('PDF saved to test_report.pdf');
        
        // Verify if it's a valid PDF (check magic numbers)
        const buffer = fs.readFileSync('test_report.pdf');
        if (buffer.length > 4 && buffer.toString('utf8', 0, 4) === '%PDF') {
            console.log('SUCCESS: Valid PDF header found!');
        } else {
            console.error('FAILURE: Invalid PDF header. Content:');
            console.error(buffer.toString('utf8', 0, 100));
        }
        process.exit(0);
    });
});

req.on('error', (e) => {
    console.error(`Problem with request: ${e.message}`);
    process.exit(1);
});

req.write(postData);
req.end();
