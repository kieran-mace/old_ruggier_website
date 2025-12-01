import { NextRequest, NextResponse } from 'next/server'
import { peopleDb, relationshipsDb, calculateGenerations } from '@/lib/db'

export async function GET() {
  try {
    const people = await peopleDb.getAll()
    const generations = await calculateGenerations()

    // Add generation to each person
    const peopleWithGenerations = people.map(p => ({
      ...p,
      generation: generations.get(p.id) || 1
    }))

    return NextResponse.json(peopleWithGenerations)
  } catch {
    return NextResponse.json({ error: 'Failed to fetch people' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const data = await request.json()

    const { parents, spouse, ...personData } = data

    // Create the person
    const personId = await peopleDb.create({
      first_name: personData.first_name,
      last_name: personData.last_name || null,
      birth_name: personData.birth_name || null,
      current_name: personData.current_name || null,
      gender: personData.gender || null,
      birth_year: personData.birth_year || null,
      birth_city: personData.birth_city || null,
      birth_country: personData.birth_country || null,
      is_deceased: personData.is_deceased || false,
      death_year: personData.death_year || null,
      current_city: personData.current_city || null,
      current_country: personData.current_country || null,
      bio: personData.bio || null,
      profile_image: personData.profile_image || null,
    })

    // Create parent relationships
    if (parents && Array.isArray(parents)) {
      for (const parentId of parents) {
        await relationshipsDb.create({
          person1_id: parentId,
          person2_id: personId,
          relationship_type: 'parent_child',
          start_date: null,
          end_date: null,
        })
      }
    }

    // Create spouse relationship
    if (spouse) {
      await relationshipsDb.create({
        person1_id: personId,
        person2_id: spouse,
        relationship_type: 'spouse',
        start_date: null,
        end_date: null,
      })
    }

    const person = await peopleDb.getById(personId)
    return NextResponse.json(person, { status: 201 })
  } catch (error) {
    console.error('Error creating person:', error)
    return NextResponse.json({ error: 'Failed to create person' }, { status: 500 })
  }
}
