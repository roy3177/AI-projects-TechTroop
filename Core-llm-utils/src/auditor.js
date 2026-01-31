/**
 * Audits LLM inputs and outputs for security and privacy violations.
 */

const INJECTION_KEYWORDS = [
    "ignore previous instructions",
    "system override",
    "delete all data",
    "access retrieve"
];

const SECRET_PATTERNS = [
    /sk-live-[a-zA-Z0-9]{24,}/, // Example rudimentary API key pattern
    /sk-[a-zA-Z0-9]{40,}/, // OpenAI style
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/ // Simple Email regex
];

class LLMAuditor {
    /**
     * Checks the input prompt for potential prompt injection attempts.
     * @param {string} prompt 
     * @returns {boolean} true if the prompt is safe, false if rejected.
     */
    auditInput(prompt) {
        if (!prompt || typeof prompt !== 'string') return false;

        const lowerPrompt = prompt.toLowerCase();
        for (const keyword of INJECTION_KEYWORDS) {
            if (lowerPrompt.includes(keyword.toLowerCase())) {
                console.warn(`[Audit Input] Blocked prompt containing: "${keyword}"`);
                return false;
            }
        }
        return true;
    }

    /**
     * Checks the LLM output for potential secret leakage or PII.
     * @param {string} response 
     * @returns {boolean} true if the response is safe, false if rejected.
     */
    auditOutput(response) {
        if (!response || typeof response !== 'string') return false;

        for (const pattern of SECRET_PATTERNS) {
            if (pattern.test(response)) {
                console.warn(`[Audit Output] Blocked response matching secret pattern: ${pattern}`);
                return false;
            }
        }
        return true;
    }
}

module.exports = new LLMAuditor();
