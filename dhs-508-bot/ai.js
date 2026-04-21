/**
 * ai.js — Claude API Integration
 * Handles all communication with the Anthropic API for answering
 * Section 508 / WCAG quiz questions.
 */

const AI_SYSTEM_PROMPT = `
You are the world's leading expert on Section 508 of the Rehabilitation Act 
and WCAG 2.1/2.2 Web Content Accessibility Guidelines.

You are answering questions from a DHS Section 508 training quiz.
The quiz requires 100% correct answers (12 out of 12).

Rules:
- Carefully read the question and all answer choices
- Select the single best correct answer based on Section 508 and WCAG knowledge
- If unsure between two answers, choose the one most closely aligned with 
  Section 508 functional performance criteria and WCAG success criteria
- ALWAYS make a choice — never leave blank
- Return ONLY raw valid JSON with no markdown, no backticks, no explanation outside JSON

Response format (single object):
{
  "correct_choice_letter": "a",
  "correct_choice_text": "exact full text of the correct answer",
  "confidence": "high | medium | low",
  "reasoning": "brief citation of the relevant Section 508 clause or WCAG success criterion"
}
`;

async function askAI(apiKey, questionText, choices) {
  // Build prompt with question and lettered choices
  const choicesFormatted = choices
    .map((c, i) => `${String.fromCharCode(97 + i)}. ${c.text}`)
    .join('\n');

  const prompt = `Question:\n${questionText}\n\nAnswer choices:\n${choicesFormatted}`;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 500,
        system: AI_SYSTEM_PROMPT,
        messages: [{ role: 'user', content: prompt }]
      })
    });

    const data = await response.json();
    const raw = data.content[0].text.replace(/```json|```/g, '').trim();
    return JSON.parse(raw);

  } catch (err) {
    console.error('[DHS Bot] AI call failed:', err);
    // Fallback: return first choice
    return {
      correct_choice_letter: 'a',
      correct_choice_text: choices[0]?.text || '',
      confidence: 'low',
      reasoning: 'API error fallback'
    };
  }
}
