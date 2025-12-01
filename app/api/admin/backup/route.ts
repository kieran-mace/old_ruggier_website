import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'

export async function GET() {
  const dbPath = process.env.DATABASE_PATH || path.join(process.cwd(), 'family.db')
  
  if (!fs.existsSync(dbPath)) {
    return NextResponse.json({ error: 'Database not found' }, { status: 404 })
  }

  const fileBuffer = fs.readFileSync(dbPath)
  const timestamp = new Date().toISOString().split('T')[0]
  
  return new NextResponse(fileBuffer, {
    headers: {
      'Content-Type': 'application/x-sqlite3',
      'Content-Disposition': `attachment; filename="family-backup-${timestamp}.db"`,
    },
  })
}
