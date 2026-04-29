const http = require('http');

const data = JSON.stringify({
    recordId: 14,
    patientName: "TEST PATIENT",
    duration: "24h",
    avgHr: 75,
    maxHr: 120,
    minHr: 50,
    savedStrips: []
});

const options = {
    hostname: '127.0.0.1',
    port: 8083,
    path: '/api/reports/generate',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
    }
};

const req = http.request(options, (res) => {
    console.log(`STATUS: ${res.statusCode}`);
    console.log(`HEADERS: ${JSON.stringify(res.headers)}`);
    
    let chunks = [];
    res.on('data', (chunk) => chunks.push(chunk));
    res.on('end', () => {
        const body = Buffer.concat(chunks);
        console.log(`RECEIVED BYTES: ${body.length}`);
        if (body.length > 5) {
            const signature = body.toString('utf8', 0, 5);
            console.log(`SIGNATURE: [${signature}]`);
            if (signature.startsWith('%PDF')) {
                console.log("TEST SUCCESS: VALID PDF SIGNATURE DETECTED");
            } else {
                console.log("TEST FAILURE: INVALID SIGNATURE");
                console.log("FIRST 50 BYTES (HEX):", body.toString('hex', 0, 50));
            }
        } else {
            console.log("TEST FAILURE: EMPTY RESPONSE");
        }
    });
});

req.on('error', (e) => {
    console.error(`TEST ERROR: ${e.message}`);
});

req.write(data);
req.end();
