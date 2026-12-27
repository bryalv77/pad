import { neon } from '@neondatabase/serverless'
import { drizzle, type NeonHttpDatabase } from 'drizzle-orm/neon-http'
import * as schema from './schema'

export type Database = NeonHttpDatabase<typeof schema>

export function getDb(databaseUrl: string): Database {
  const sql = neon(databaseUrl)
  return drizzle(sql, { schema })
}
