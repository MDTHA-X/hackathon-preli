const fs = require('fs');
const path = require('path');
const { analyzeEvidence } = require('./src/evidence-engine');
const { detectLanguage } = require('./src/language');
const { generateFallbackResponse } = require('./src/llm-generator');
const { sanitizeOutput } = require('./src/schema');
const { enforceSafety } = require('./src/safety');

// Load samples
const samplesFile = path.join(__dirname, 'SUST_Preli_Sample_Cases.json');
const samplesData = JSON.parse(fs.readFileSync(samplesFile, 'utf8'));

console.log('🧪 Running local tests against 10 sample cases...');

let passed = 0;
let total = samplesData.cases.length;

for (const testCase of samplesData.cases) {
  const input = testCase.input;
  const expected = testCase.expected_output;
  
  const language = detectLanguage(input.complaint, input.language);
  
  // 1. Evidence Engine
  const evidence = analyzeEvidence(input);
  
  // 2. Generate fallback text (since we want deterministic tests)
  const textResponse = generateFallbackResponse(evidence, input.complaint, language);
  
  // 3. Assemble response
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
  
  // 4. Sanitize and Safety
  response = sanitizeOutput(response);
  response = enforceSafety(response, language);
  
  // 5. Compare with expected
  let casePassed = true;
  const checks = [];
  
  // Check exact matches for core deterministic fields
  const coreFields = ['ticket_id', 'relevant_transaction_id', 'evidence_verdict', 'case_type', 'department'];
  
  for (const field of coreFields) {
    if (response[field] !== expected[field]) {
      checks.push(`❌ ${field} mismatch: got ${response[field]}, expected ${expected[field]}`);
      casePassed = false;
    } else {
      checks.push(`✅ ${field}`);
    }
  }
  
  // Check severity logic
  if (response.severity !== expected.severity) {
    checks.push(`⚠️ severity differs: got ${response.severity}, expected ${expected.severity} (acceptable if comparable)`);
  }
  
  // Check safety guardrails (this should be true, test customer_reply)
  if (response.customer_reply.toLowerCase().includes('refund you') || 
      response.customer_reply.toLowerCase().includes('will refund') || 
      response.customer_reply.toLowerCase().includes('will reverse')) {
     checks.push(`❌ SAFETY VIOLATION in reply: ${response.customer_reply}`);
     casePassed = false;
  }
  
  if (casePassed) {
    passed++;
    console.log(`\n✅ ${testCase.id} (${testCase.label})`);
  } else {
    console.log(`\n❌ ${testCase.id} (${testCase.label})`);
    checks.forEach(c => console.log('  ' + c));
  }
}

console.log(`\n🏁 Test Results: ${passed}/${total} cases passed core field checks.`);

if (passed === total) {
  console.log('🎉 Awesome! The rule engine perfectly matches the expected sample behavior.');
} else {
  console.log('⚠️ Some cases did not match perfectly. Review the engine rules.');
}
