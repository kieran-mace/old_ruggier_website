import { NextRequest, NextResponse } from 'next/server'
import { settingsDb } from '@/lib/db'

export async function GET() {
  try {
    const content = await settingsDb.get('wiki_content')
    return NextResponse.json({ content: content || null })
  } catch {
    return NextResponse.json({ error: 'Failed to fetch wiki' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { content } = await request.json()
    await settingsDb.set('wiki_content', content)
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to save wiki' }, { status: 500 })
  }
}
