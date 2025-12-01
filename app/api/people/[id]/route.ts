import { NextRequest, NextResponse } from 'next/server'
import { peopleDb, calculateGenerations } from '@/lib/db'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const person = await peopleDb.getById(parseInt(id))

    if (!person) {
      return NextResponse.json({ error: 'Person not found' }, { status: 404 })
    }

    // Get relationships
    const spouses = await peopleDb.getSpouses(person.id)
    const exSpouses = await peopleDb.getExSpouses(person.id)
    const children = await peopleDb.getChildren(person.id)
    const parents = await peopleDb.getParents(person.id)

    // Get generation
    const generations = await calculateGenerations()
    const generation = generations.get(person.id) || 1

    return NextResponse.json({
      ...person,
      spouses,
      exSpouses,
      children,
      parents,
      generation,
    })
  } catch {
    return NextResponse.json({ error: 'Failed to fetch person' }, { status: 500 })
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const data = await request.json()

    const person = await peopleDb.getById(parseInt(id))
    if (!person) {
      return NextResponse.json({ error: 'Person not found' }, { status: 404 })
    }

    await peopleDb.update(parseInt(id), {
      first_name: data.first_name,
      last_name: data.last_name,
      birth_name: data.birth_name,
      current_name: data.current_name,
      gender: data.gender,
      birth_year: data.birth_year,
      birth_city: data.birth_city,
      birth_country: data.birth_country,
      is_deceased: data.is_deceased,
      death_year: data.death_year,
      current_city: data.current_city,
      current_country: data.current_country,
      bio: data.bio,
      profile_image: data.profile_image,
    })

    const updated = await peopleDb.getById(parseInt(id))
    return NextResponse.json(updated)
  } catch {
    return NextResponse.json({ error: 'Failed to update person' }, { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const person = await peopleDb.getById(parseInt(id))

    if (!person) {
      return NextResponse.json({ error: 'Person not found' }, { status: 404 })
    }

    await peopleDb.delete(parseInt(id))
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: 'Failed to delete person' }, { status: 500 })
  }
}
