import { NextResponse } from 'next/server'
import { peopleDb } from '@/lib/db'

export async function GET() {
  try {
    // For Turso, we export data as JSON instead of downloading the DB file
    const people = await peopleDb.getAll()
    const relationships = await peopleDb.getAllRelationships()

    const backup = {
      exportedAt: new Date().toISOString(),
      people,
      relationships,
    }

    const jsonString = JSON.stringify(backup, null, 2)
    const timestamp = new Date().toISOString().split('T')[0]

    return new NextResponse(jsonString, {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="family-backup-${timestamp}.json"`,
      },
    })
  } catch (error) {
    console.error('Backup error:', error)
    return NextResponse.json({ error: 'Failed to create backup' }, { status: 500 })
  }
}
