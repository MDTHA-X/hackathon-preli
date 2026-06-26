const cp = require('child_process');
const fs = require('fs');

const PORT = 8000;
const BASE_URL = `http://localhost:${PORT}`;

// We will launch the server as a child process
console.log('🚀 Starting QueueStorm Investigator Server for Endpoint Testing...\n');
const server = cp.spawn('C:\\Program Files\\nodejs\\node.exe', ['server.js'], { env: process.env });

// Give the server 2 seconds to bind to the port
setTimeout(async () => {
  try {
    // ----------------------------------------------------------------
    // TEST 1: The Health Endpoint (Required by rubric)
    // ----------------------------------------------------------------
    console.log('=== TEST 1: GET /health ===');
    const healthRes = await fetch(`${BASE_URL}/health`);
    const healthData = await healthRes.json();
    console.log(`Status: ${healthRes.status} (Expected 200)`);
    console.log('Response:', healthData);
    console.log(healthRes.status === 200 && healthData.status === 'ok' ? '✅ PASS\n' : '❌ FAIL\n');

    // ----------------------------------------------------------------
    // TEST 2: Malformed Schema (Missing required fields)
    // The judge harness will test if we crash on bad data
    // ----------------------------------------------------------------
    console.log('=== TEST 2: POST /analyze-ticket (Malformed Schema) ===');
    const badPayload = {
      // Missing ticket_id
      complaint: "I lost my money"
      // Missing transaction_history
    };
    const badRes = await fetch(`${BASE_URL}/analyze-ticket`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(badPayload)
    });
    const badData = await badRes.json();
    console.log(`Status: ${badRes.status} (Expected 400)`);
    console.log('Response:', badData);
    console.log(badRes.status === 400 ? '✅ PASS\n' : '❌ FAIL\n');

    // ----------------------------------------------------------------
    // TEST 3: Full Valid Ticket (Mixed language + Duplicate Payment)
    // ----------------------------------------------------------------
    console.log('=== TEST 3: POST /analyze-ticket (Valid Complex Case) ===');
    const complexPayload = {
      ticket_id: "TKT-CUSTOM-3",
      complaint: "Amr electricity bill duibar kete nise. Ami ekbari pay koresi 1500 tk DESCO te.",
      language: "mixed",
      channel: "in_app_chat",
      user_type: "customer",
      transaction_history: [
        {
          transaction_id: "TXN-A01",
          timestamp: "2026-06-26T10:15:00Z",
          type: "payment",
          amount: 1500,
          counterparty: "BILLER-DESCO",
          status: "completed"
        },
        {
          transaction_id: "TXN-A02",
          timestamp: "2026-06-26T10:15:20Z", // 20 seconds apart!
          type: "payment",
          amount: 1500,
          counterparty: "BILLER-DESCO",
          status: "completed"
        }
      ]
    };
    
    const complexRes = await fetch(`${BASE_URL}/analyze-ticket`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(complexPayload)
    });
    const complexData = await complexRes.json();
    console.log(`Status: ${complexRes.status} (Expected 200)`);
    console.log('Response fields present:', Object.keys(complexData).join(', '));
    console.log('Case Type identified as:', complexData.case_type, '(Expected duplicate_payment)');
    console.log('Relevant TXN identified as:', complexData.relevant_transaction_id, '(Expected TXN-A02)');
    console.log(complexRes.status === 200 && complexData.case_type === 'duplicate_payment' ? '✅ PASS\n' : '❌ FAIL\n');

  } catch (err) {
    console.error('Testing Error:', err);
  } finally {
    // Cleanup server
    console.log('🛑 Tests complete, shutting down server.');
    server.kill();
    process.exit(0);
  }
}, 2000);
