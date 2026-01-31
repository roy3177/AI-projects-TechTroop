import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';
import { promisify } from 'util';
import { exec } from 'child_process';

dotenv.config();

const execPromise = promisify(exec);

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL environment variable is required');
}

const sequelize = new Sequelize(databaseUrl, {
  dialect: 'postgres',
  logging: false,
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false // Supabase uses self-signed certificates
    },
    // Force IPv4 to avoid IPv6 timeout issues
    host: 'db.azfvctqtqjgjvysiijod.supabase.co',
    connectTimeout: 60000, // 60 seconds
  },
  pool: {
    max: 5,
    min: 0,
    acquire: 60000,
    idle: 10000
  }
});

const runMigrations = async (): Promise<void> => {
  try {
    const { stdout } = await execPromise('npm run migrate');
    console.log(`Migration output: ${stdout}`);
  } catch (error) {
    console.error(`Error running migrations: ${(error as Error).message}`);
    throw error;
  }
};

export const initializeDB = async (): Promise<void> => {
  try {
    console.log('Attempting to connect to database...');
    await sequelize.authenticate();
    console.log('✅ Database connection established successfully.');

    console.log('Running migrations...');
    await runMigrations();
    console.log('✅ Migrations completed successfully.');
  } catch (error) {
    console.error('❌ Failed to connect to database:', error instanceof Error ? error.message : error);
    console.log('⚠️  Server will continue but database operations may fail.');
    console.log('💡 Please check your DATABASE_URL and ensure your database is running.');
    // Don't throw - allow server to start even if DB is unavailable
  }
};

export default sequelize;
