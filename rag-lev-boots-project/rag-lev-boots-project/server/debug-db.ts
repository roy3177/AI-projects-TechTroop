import sequelize from './config/database.js';
import KnowledgeBase from './models/KnowledgeBase.js';

async function debugData() {
    try {
        const count = await KnowledgeBase.count();
        console.log(`Total chunks in DB: ${count}`);

        if (count > 0) {
            const firstRow = await KnowledgeBase.findOne({
                where: sequelize.where(sequelize.col('embeddings_768'), 'IS NOT NULL')
            });

            if (firstRow) {
                console.log('✅ Found a row with embeddings.');
                console.log('Source:', (firstRow as any).source_id);
                console.log('Content preview:', (firstRow as any).chunk_content.substring(0, 100));
                console.log('Embedding length:', (firstRow as any).embeddings_768.length);
            } else {
                console.log('❌ No rows found WITH embeddings.');
            }
        }

        process.exit(0);
    } catch (err) {
        console.error('Error debugging:', err);
        process.exit(1);
    }
}

debugData();
