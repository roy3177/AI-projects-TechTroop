/**
 * Parses a response string from an LLM to extract valid JSON.
 * It looks for the first '{' or '[' and the last '}' or ']' and attempts to parse the content between them.
 * 
 * @param {string} responseString - The raw string response from the LLM.
 * @returns {Object|Array} - The parsed JSON object or array.
 * @throws {Error} - If no valid JSON can be found or parsed.
 */
function parseLLMResponse(responseString) {
    if (!responseString || typeof responseString !== 'string') {
        throw new Error("Invalid input: responseString must be a non-empty string.");
    }

    // Find the first occurrence of '{' or '['
    const firstOpenBrace = responseString.indexOf('{');
    const firstOpenBracket = responseString.indexOf('[');

    let startIndices = [];
    if (firstOpenBrace !== -1) startIndices.push({ index: firstOpenBrace, type: 'object' });
    if (firstOpenBracket !== -1) startIndices.push({ index: firstOpenBracket, type: 'array' });

    if (startIndices.length === 0) {
        throw new Error("No JSON object or array found in response.");
    }

    // Sort to find the very first one
    startIndices.sort((a, b) => a.index - b.index);
    const startObj = startIndices[0];
    const startIndex = startObj.index;
    const expectedEndChar = startObj.type === 'object' ? '}' : ']';

    // Find the last occurrence of the corresponding closing character
    const endIndex = responseString.lastIndexOf(expectedEndChar);

    if (endIndex === -1 || endIndex < startIndex) {
        throw new Error(`No matching closing '${expectedEndChar}' found.`);
    }

    // Extract the substring
    const jsonString = responseString.substring(startIndex, endIndex + 1);

    try {
        return JSON.parse(jsonString);
    } catch (error) {
        throw new Error(`Failed to parse extracted JSON: ${error.message}`);
    }
}

module.exports = {
    parseLLMResponse
};
