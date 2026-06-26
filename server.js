// ─────────────────────────────────────────────────────────────
// server.js — QueueStorm Investigator API
// SUST CSE Carnival 2026 · Codex Community Hackathon
// ─────────────────────────────────────────────────────────────

// Load environment variables from .env file
try {
  const fs = require('fs');
  const path = require('path');
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf-8');
    for (const line of envContent.split('\n')) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          const value = trimmed.slice(eqIdx + 1).trim();
          if (!process.env[key]) {
            process.env[key] = value;
          }
        }
      }
    }
  }
} catch (e) {
  // .env is optional; continue without it
}

const express = require('express');
const { validateRequest, sanitizeOutput } = require('./src/schema');
const { detectLanguage } = require('./src/language');
const { enforceSafety } = require('./src/safety');
const { analyzeEvidence } = require('./src/evidence-engine');
const { initLLM, generateWithLLM } = require('./src/llm-generator');

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 8000;

// ── Middleware ──
app.use(express.json({ limit: '1mb' }));

// Handle malformed JSON
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Invalid JSON in request body.' });
  }
  next(err);
});

// ── GET /health ──
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// ── POST /analyze-ticket ──
app.post('/analyze-ticket', async (req, res) => {
  const startTime = Date.now();

  try {
    // 1. Validate input
    const validation = validateRequest(req.body);
    if (!validation.valid) {
      return res.status(validation.code).json({ error: validation.error });
    }

    const input = req.body;
    const language = detectLanguage(input.complaint, input.language);

    // 2. Evidence reasoning (deterministic, <1ms)
    const evidence = analyzeEvidence(input);

    // 3. Generate text (LLM with fallback, <15s)
    const textResponse = await generateWithLLM(evidence, input.complaint, language);

    // 4. Build final response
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

    // 5. Sanitize output (ensure valid enums/types)
    response = sanitizeOutput(response);

    // 6. Enforce safety (LAST step, non-overrideable)
    response = enforceSafety(response, language);

    const elapsed = Date.now() - startTime;
    console.log(`[${response.ticket_id}] ${response.case_type} | ${response.evidence_verdict} | ${elapsed}ms`);

    return res.status(200).json(response);

  } catch (err) {
    console.error('[ERROR]', err.message);
    // Never expose stack traces or secrets
    return res.status(500).json({
      error: 'Internal server error. The request could not be processed.'
    });
  }
});

// ── 404 handler ──
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found.` });
});

// ── Global error handler ──
app.use((err, req, res, next) => {
  console.error('[UNHANDLED]', err.message);
  res.status(500).json({
    error: 'Internal server error. The request could not be processed.'
  });
});

// ── Start server ──
async function start() {
  // Initialize LLM (non-blocking — service works without it)
  initLLM();

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n🚀 QueueStorm Investigator running on http://0.0.0.0:${PORT}`);
    console.log(`   GET  /health         → Health check`);
    console.log(`   POST /analyze-ticket → Ticket analysis\n`);
  });
}

start();
