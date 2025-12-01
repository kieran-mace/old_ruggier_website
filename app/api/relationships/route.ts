import { NextRequest, NextResponse } from 'next/server'
import { relationshipsDb, peopleDb } from '@/lib/db'

export async function GET() {
  try {
    const relationships = await peopleDb.getAllRelationships()
    return NextResponse.json(relationships)
  } catch {
    return NextResponse.json({ error: 'Failed to fetch relationships' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const data = await request.json()

    if (!data.person1_id || !data.person2_id || !data.relationship_type) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 })
    }

    const id = await relationshipsDb.create({
      person1_id: data.person1_id,
      person2_id: data.person2_id,
      relationship_type: data.relationship_type,
      start_date: data.start_date || null,
      end_date: data.end_date || null,
    })

    return NextResponse.json({ id }, { status: 201 })
  } catch {
    return NextResponse.json({ error: 'Failed to create relationship' }, { status: 500 })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json({ error: 'Relationship ID required' }, { status: 400 })
    }

    await relationshipsDb.delete(parseInt(id))
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete relationship' }, { status: 500 })
  }
}
