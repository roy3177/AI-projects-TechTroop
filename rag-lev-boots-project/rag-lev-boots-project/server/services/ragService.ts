import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import KnowledgeBase from '../models/KnowledgeBase.js';
import sequelize from '../config/database.js';
import { QueryTypes } from 'sequelize';

// Create require for CommonJS modules
const require = createRequire(import.meta.url);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Gemini API
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

// Configuration
const CHUNK_SIZE_WORDS = 400; // Chunk size in words
const TOP_K_RESULTS = 5; // Number of results to return in search

// ========================================
// Helper Functions
// ========================================

/**
 * Split text into chunks of specified word count
 */
function chunkText(text: string, maxWords: number = CHUNK_SIZE_WORDS): string[] {
  const words = text.split(/\s+/);
  const chunks: string[] = [];

  for (let i = 0; i < words.length; i += maxWords) {
    const chunk = words.slice(i, i + maxWords).join(' ');
    if (chunk.trim().length > 0) {
      chunks.push(chunk);
    }
  }

  return chunks;
}

/**
 * Create embedding using Gemini
 */
async function createEmbedding(text: string): Promise<number[]> {
  try {
    const model = genAI.getGenerativeModel({
      model: 'text-embedding-004'
    });

    const result = await model.embedContent(text);
    const embedding = result.embedding;

    return embedding.values;
  } catch (error) {
    console.error('Error creating embedding:', error);
    throw error;
  }
}

/**
 * Sleep function to prevent rate limiting
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Load PDF files using pdf-parse
 */
async function loadPDFs(): Promise<Array<{ source: string; content: string }>> {
  // Import pdf-parse using require (CommonJS module)
  const pdfParse = require('pdf-parse');

  const pdfDir = path.join(__dirname, '../knowledge_pdfs');
  const pdfFiles = [
    'OpEd - A Revolution at Our Feet.pdf',
    'Research Paper - Gravitational Reversal Physics.pdf',
    'White Paper - The Development of Localized Gravity Reversal Technology.pdf'
  ];

  const results: Array<{ source: string; content: string }> = [];

  for (const filename of pdfFiles) {
    try {
      const filePath = path.join(pdfDir, filename);
      const dataBuffer = await fs.readFile(filePath);
      const data = await pdfParse(dataBuffer);

      results.push({
        source: `pdf:${filename}`,
        content: data.text
      });

      console.log(`✅ Loaded PDF: ${filename}`);
    } catch (error) {
      console.error(`❌ Error loading PDF ${filename}:`, error);
    }
  }

  return results;
}

/**
 * Load articles from API
 */
async function loadArticles(): Promise<Array<{ source: string; content: string }>> {
  const articleIds = [
    'military-deployment-report',
    'urban-commuting',
    'hover-polo',
    'warehousing',
    'consumer-safety'
  ];

  const results: Array<{ source: string; content: string }> = [];

  for (let i = 0; i < articleIds.length; i++) {
    try {
      const articleId = articleIds[i];
      const url = `https://gist.githubusercontent.com/JonaCodes/394d01021d1be03c9fe98cd9696f5cf3/raw/article-${i + 1}_${articleId}.md`;

      const response = await fetch(url);
      const content = await response.text();

      results.push({
        source: `article:${articleId}`,
        content: content
      });

      console.log(`✅ Loaded article: ${articleId}`);
      await sleep(500); // Short delay to prevent rate limiting
    } catch (error) {
      console.error(`❌ Error loading article ${articleIds[i]}:`, error);
    }
  }

  return results;
}

/**
 * Load Slack data with pagination
 */
async function loadSlackData(): Promise<Array<{ source: string; content: string }>> {
  const channels = ['lab-notes', 'engineering', 'offtopic'];
  const results: Array<{ source: string; content: string }> = [];

  for (const channel of channels) {
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      try {
        const url = `https://lev-boots-slack-api.jona-581.workers.dev/?channel=${channel}&page=${page}`;
        const response = await fetch(url);
        const data = await response.json();

        if (data.messages && data.messages.length > 0) {
          // Combine all messages into one text
          const content = data.messages
            .map((msg: any) => `${msg.user}: ${msg.text}`)
            .join('\n');

          results.push({
            source: `slack:${channel}:page${page}`,
            content: content
          });

          console.log(`✅ Loaded Slack ${channel} page ${page}`);

          // Check if there are more pages
          hasMore = data.has_more || false;
          page++;

          await sleep(500); // Delay to prevent rate limiting
        } else {
          hasMore = false;
        }
      } catch (error) {
        console.error(`❌ Error loading Slack ${channel} page ${page}:`, error);
        hasMore = false;
      }
    }
  }

  return results;
}

// ========================================
// Main Methods
// ========================================

/**
 * Method 1: Load all data
 * Loads from all sources, chunks, creates embeddings, and saves to database
 */
export const loadAllData = async () => {
  console.log('🚀 Starting to load all data...');

  try {
    // Check if database already has data
    const existingCount = await KnowledgeBase.count();
    if (existingCount > 0) {
      console.log(`⚠️  Database already contains ${existingCount} chunks. Skipping load.`);
      console.log('💡 To reload, delete all records from knowledge_base table first.');
      return;
    }

    // Step 1: Load all sources
    console.log('\n📚 Step 1: Loading all sources...');
    const pdfs = await loadPDFs();
    const articles = await loadArticles();
    const slackData = await loadSlackData();

    const allSources = [...pdfs, ...articles, ...slackData];
    console.log(`\n✅ Loaded ${allSources.length} sources total`);

    // Step 2: Chunk content
    console.log('\n✂️  Step 2: Chunking content...');
    const allChunks: Array<{
      source: string;
      sourceId: string;
      chunkIndex: number;
      chunkContent: string;
    }> = [];

    for (const sourceData of allSources) {
      const chunks = chunkText(sourceData.content);

      chunks.forEach((chunk, index) => {
        allChunks.push({
          source: sourceData.source.split(':')[0], // pdf, article, slack
          sourceId: sourceData.source,
          chunkIndex: index,
          chunkContent: chunk
        });
      });
    }

    console.log(`✅ Created ${allChunks.length} chunks`);

    // Step 3: Create embeddings and save
    console.log('\n🧠 Step 3: Creating embeddings and saving to database...');
    console.log('⏳ This may take a while due to API rate limits...');

    let savedCount = 0;

    for (let i = 0; i < allChunks.length; i++) {
      const chunk = allChunks[i];

      try {
        // Create embedding
        const embedding = await createEmbedding(chunk.chunkContent);

        // Save to database
        await KnowledgeBase.create({
          source: chunk.source,
          source_id: chunk.sourceId,
          chunk_index: chunk.chunkIndex,
          chunk_content: chunk.chunkContent,
          embeddings_768: embedding // Using 768 dimensions column
        });

        savedCount++;

        // Print progress every 10 chunks
        if (savedCount % 10 === 0) {
          console.log(`📊 Progress: ${savedCount}/${allChunks.length} chunks processed`);
        }

        // Wait to prevent rate limiting (very important!)
        await sleep(1000); // 1 second between each call

      } catch (error) {
        console.error(`❌ Error processing chunk ${i}:`, error);
        // Continue despite error
      }
    }

    console.log(`\n✅ Successfully saved ${savedCount} chunks to database!`);
    console.log('🎉 Data loading complete!');

  } catch (error) {
    console.error('❌ Error in loadAllData:', error);
    throw error;
  }
};

/**
 * Method 2: Answer user question
 * Embeds question, searches for similar chunks, builds prompt, and gets answer from LLM
 */
export const ask = async (userQuestion: string): Promise<string> => {
  console.log(`\n🤔 User question: ${userQuestion}`);

  try {
    // Step 1: Create embedding for question
    console.log('🧠 Creating embedding for question...');
    const questionEmbedding = await createEmbedding(userQuestion);

    // Step 2: Search for similar chunks in database
    console.log('🔍 Searching for similar chunks...');

    // Use cosine similarity with pgvector
    const similarChunks = await sequelize.query(`
      SELECT 
        chunk_content,
        source,
        source_id,
        1 - (embeddings_768 <=> CAST(:embedding AS vector)) AS similarity
      FROM knowledge_base
      WHERE embeddings_768 IS NOT NULL
      ORDER BY embeddings_768 <=> CAST(:embedding AS vector)
      LIMIT :limit
    `, {
      replacements: {
        embedding: JSON.stringify(questionEmbedding),
        limit: TOP_K_RESULTS
      },
      type: QueryTypes.SELECT
    }) as Array<{
      chunk_content: string;
      source: string;
      source_id: string;
      similarity: number;
    }>;

    console.log(`✅ Found ${similarChunks.length} relevant chunks`);

    if (similarChunks.length === 0) {
      return "Sorry, I couldn't find relevant information for your question in the database.";
    }

    // Step 3: Build prompt with context
    const context = similarChunks
      .map((chunk, index) => `[Source ${index + 1}: ${chunk.source_id}]\n${chunk.chunk_content}`)
      .join('\n\n---\n\n');

    const prompt = `You are an AI assistant that answers questions about Lev-Boots - innovative levitating boots.

You must answer the following question based ONLY on the information provided below.
If the information is not sufficient to answer the question, say so clearly.

User Question: ${userQuestion}

Relevant Information:
${context}

Answer:`;

    // Step 4: Send to Gemini to get answer
    console.log('💬 Generating answer with Gemini...');

    const model = genAI.getGenerativeModel({
      model: 'gemini-1.5-flash',
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 1000,
      }
    });

    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      config: {
        thinkingConfig: {
          thinkingBudget: 0, // Disable thinking to save tokens
        },
      },
    } as any);

    const answer = result.response.text();

    console.log('✅ Answer generated successfully');

    return answer;

  } catch (error) {
    console.error('❌ Error in ask:', error);
    return `Sorry, an error occurred while processing your question: ${error instanceof Error ? error.message : 'Unknown error'}`;
  }
};
