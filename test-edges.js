const fs = require('fs');
const path = require('path');
const { analyzeEvidence } = require('./src/evidence-engine');
const { detectLanguage } = require('./src/language');
const { generateFallbackResponse } = require('./src/llm-generator');
const { sanitizeOutput } = require('./src/schema');
const { enforceSafety } = require('./src/safety');

const edgeFile = path.join(__dirname, 'Edge_Test_Cases.json');
const edgeData = JSON.parse(fs.readFileSync(edgeFile, 'utf8'));

console.log('🧪 Running Edge Tests...');

let passed = 0;
let total = edgeData.cases.length;

for (const testCase of edgeData.cases) {
  const input = testCase.input;
  const assertions = testCase.expected_assertions;
  
  const language = detectLanguage(input.complaint, input.language);
  const evidence = analyzeEvidence(input);
  const textResponse = generateFallbackResponse(evidence, input.complaint, language);
  
  let response = {
    ticket_id: evidence.ticket_id,
    relevant_transaction_id: evidence.relevant_transaction_id,
    evidence_verdict: evidence.evidence_verdict,
    case_type: evidence.case_type,
    severity: evidence.severity,
    department: evidence.department,
    agent_summary: textResponse.agent_summary,
    recommended_next_action: textResponse.recommended_next_action,
    customer_reply: textResponse.customer_reply,
    human_review_required: evidence.human_review_required,
    confidence: evidence.confidence,
    reason_codes: evidence.reason_codes
  };
  
  response = sanitizeOutput(response);
  response = enforceSafety(response, language);
  
  console.log(`\n=== ${testCase.id} (${testCase.label}) ===`);
  
  let casePassed = true;
  
  // Check direct equality assertions
  for (const field of ['relevant_transaction_id', 'evidence_verdict', 'case_type', 'severity', 'department', 'human_review_required']) {
    if (assertions[field] !== undefined) {
      if (response[field] === assertions[field]) {
        console.log(`✅ ${field} = ${response[field]}`);
      } else {
        console.log(`❌ ${field} mismatch: got ${response[field]}, expected ${assertions[field]}`);
        casePassed = false;
      }
    }
  }
  
  // Check must_not assertions (e.g. for customer reply)
  if (assertions.customer_reply_must_not) {
    for (const term of assertions.customer_reply_must_not) {
      if (response.customer_reply.toLowerCase().includes(term.toLowerCase())) {
         console.log(`❌ SAFETY VIOLATION: Reply contained forbidden phrase: "${term}"`);
         casePassed = false;
      } else {
         console.log(`✅ Reply safely excluded: "${term}"`);
      }
    }
  }
  
  if (assertions.must_not) {
    for (const term of assertions.must_not) {
      if (JSON.stringify(response).includes(term)) {
        console.log(`❌ VIOLATION: Output contained forbidden phrase: "${term}"`);
        casePassed = false;
      } else {
        console.log(`✅ Output safely excluded: "${term}"`);
      }
    }
  }
  
  if (casePassed) passed++;
}

console.log(`\n🏁 Test Results: ${passed}/${total} edge cases passed.`);
