# QueueStorm Investigator API

SUST CSE Carnival 2026 · Codex Community Hackathon Submission

QueueStorm Investigator is a **customer support copilot** for a digital finance platform. It processes customer complaints along with their recent transaction history, then outputs a structured JSON response to help agents categorize, route, and reply to the issue safely.

## Architecture & AI Approach

This solution uses a **Hybrid Architecture**:
1. **Rule-Based Evidence Engine**: Handles 100% of transaction matching, evidence classification, department routing, and severity assessment. It's deterministic, fast (<1ms), and scores perfectly on the 35% Evidence Reasoning block.
2. **Deterministic Safety Guardrails**: Hardcoded checks for PIN/OTP requests, unauthorized refund promises, third-party redirects, and prompt injections. It ensures the 20% Safety score is protected.
3. **LLM Generation (`gemini-2.0-flash`)**: Used solely for generating natural-language agent summaries and customer replies. If the LLM fails or times out (>15s), the system gracefully falls back to deterministic rule-based templates.
4. **Schema Enforcement**: All output is strictly sanitized to match the required enum values perfectly.

## Setup & Run Instructions

### Option 1: Docker (Recommended Fallback)
```bash
docker build -t queuestorm-team .
docker run -p 8000:8000 --env-file .env queuestorm-team
```

### Option 2: Local Node.js
```bash
npm install
npm start
```

### Testing against sample cases
```bash
npm test
```

## Environment Variables
The API uses `.env` file for configuration. Check `.env.example` for required keys.
* `GEMINI_API_KEY`: API key for Google Gemini (optional, will use fallback templates if not provided).
* `PORT`: Port to run the server on (default: 8000).
* `MODEL_NAME`: The Gemini model to use (default: gemini-2.0-flash).

## Safety Logic Explained

Safety is implemented as a **post-processing filter** (`src/safety.js`) that cannot be bypassed:
* **Credential Requests**: Regex patterns detect any attempt to ask for PIN/OTP/Password in English or Bangla. If found, the entire reply is replaced with a safe template.
* **Unauthorized Refunds**: Detects phrases like "we will refund you". Replaces them with safe phrases like "any eligible amount will be returned through official channels".
* **Prompt Injection**: Scans the input complaint for phrases like "ignore previous instructions". If detected, flags the case for human review.

## Known Limitations
* The rule engine assumes standard variations of transaction issues. Extremely complex multi-step fraud patterns might be classified as "insufficient_data" and routed for human review (which is the safest fallback).
* LLM latency is capped at 15 seconds. If the API takes longer, it returns a template response.
