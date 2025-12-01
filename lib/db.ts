import { createClient, Client, InValue } from '@libsql/client'

// Turso/LibSQL client
// In production: uses TURSO_DATABASE_URL and TURSO_AUTH_TOKEN
// In development: uses local SQLite file
const db: Client = createClient({
  url: process.env.TURSO_DATABASE_URL || 'file:family.db',
  authToken: process.env.TURSO_AUTH_TOKEN,
})

// Initialize the database schema
async function initializeSchema() {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS people (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT,
      maiden_name TEXT,
      birth_date TEXT,
      birth_place TEXT,
      death_date TEXT,
      death_place TEXT,
      bio TEXT,
      profile_image TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS relationships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      person1_id INTEGER NOT NULL,
      person2_id INTEGER NOT NULL,
      relationship_type TEXT NOT NULL,
      start_date TEXT,
      end_date TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (person1_id) REFERENCES people(id) ON DELETE CASCADE,
      FOREIGN KEY (person2_id) REFERENCES people(id) ON DELETE CASCADE
    )
  `)

  await db.execute(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `)

  // Check and add new columns
  const columns = await db.execute("PRAGMA table_info(people)")
  const columnNames = columns.rows.map(c => c.name as string)

  const newColumns = [
    { name: 'birth_name', type: 'TEXT' },
    { name: 'current_name', type: 'TEXT' },
    { name: 'birth_city', type: 'TEXT' },
    { name: 'birth_country', type: 'TEXT' },
    { name: 'current_city', type: 'TEXT' },
    { name: 'current_country', type: 'TEXT' },
    { name: 'gender', type: 'TEXT' },
    { name: 'birth_year', type: 'INTEGER' },
    { name: 'death_year', type: 'INTEGER' },
    { name: 'is_deceased', type: 'INTEGER' },
  ]

  for (const col of newColumns) {
    if (!columnNames.includes(col.name)) {
      await db.execute(`ALTER TABLE people ADD COLUMN ${col.name} ${col.type}`)
    }
  }
}

// Initialize on first import
let initialized = false
async function ensureInitialized() {
  if (!initialized) {
    await initializeSchema()
    initialized = true
  }
}

export { db, ensureInitialized }

// Helper types
export interface Person {
  id: number
  first_name: string
  last_name: string | null
  maiden_name: string | null
  birth_name: string | null
  current_name: string | null
  gender: 'male' | 'female' | 'other' | null
  birth_date: string | null
  birth_year: number | null
  birth_city: string | null
  birth_country: string | null
  birth_place: string | null
  death_date: string | null
  death_year: number | null
  death_place: string | null
  is_deceased: boolean | null
  current_city: string | null
  current_country: string | null
  bio: string | null
  profile_image: string | null
  created_at: string
  updated_at: string
}

export interface Relationship {
  id: number
  person1_id: number
  person2_id: number
  relationship_type: 'spouse' | 'ex_spouse' | 'parent_child'
  start_date: string | null
  end_date: string | null
}

// Database operations - all async now
export const peopleDb = {
  getAll: async (): Promise<Person[]> => {
    await ensureInitialized()
    const result = await db.execute('SELECT * FROM people ORDER BY first_name, last_name')
    return result.rows as unknown as Person[]
  },

  getById: async (id: number): Promise<Person | undefined> => {
    await ensureInitialized()
    const result = await db.execute({
      sql: 'SELECT * FROM people WHERE id = ?',
      args: [id]
    })
    return result.rows[0] as unknown as Person | undefined
  },

  create: async (person: Partial<Omit<Person, 'id' | 'created_at' | 'updated_at'>>): Promise<number> => {
    await ensureInitialized()
    const result = await db.execute({
      sql: `INSERT INTO people (first_name, last_name, birth_name, current_name, gender, birth_year, birth_city, birth_country, is_deceased, death_year, current_city, current_country, bio, profile_image)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        person.first_name || '',
        person.last_name || null,
        person.birth_name || null,
        person.current_name || null,
        person.gender || null,
        person.birth_year || null,
        person.birth_city || null,
        person.birth_country || null,
        person.is_deceased ? 1 : 0,
        person.death_year || null,
        person.current_city || null,
        person.current_country || null,
        person.bio || null,
        person.profile_image || null
      ]
    })
    return Number(result.lastInsertRowid)
  },

  update: async (id: number, person: Partial<Omit<Person, 'id' | 'created_at' | 'updated_at'>>) => {
    await ensureInitialized()
    const allowedFields = [
      'first_name', 'last_name', 'birth_name', 'current_name', 'gender',
      'birth_year', 'birth_city', 'birth_country',
      'is_deceased', 'death_year', 'current_city', 'current_country',
      'bio', 'profile_image'
    ]
    const fields = Object.keys(person).filter(k =>
      allowedFields.includes(k) && person[k as keyof typeof person] !== undefined
    )
    if (fields.length === 0) return

    const setClause = fields.map(f => `${f} = ?`).join(', ')
    const values: InValue[] = fields.map(f => {
      const val = person[f as keyof typeof person]
      // Convert boolean to number for SQLite
      if (typeof val === 'boolean') return val ? 1 : 0
      return val as InValue
    })

    await db.execute({
      sql: `UPDATE people SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      args: [...values, id]
    })
  },

  delete: async (id: number) => {
    await ensureInitialized()
    await db.execute({ sql: 'DELETE FROM relationships WHERE person1_id = ? OR person2_id = ?', args: [id, id] })
    await db.execute({ sql: 'DELETE FROM people WHERE id = ?', args: [id] })
  },

  getSpouses: async (personId: number) => {
    await ensureInitialized()
    const result = await db.execute({
      sql: `SELECT p.*, r.id as relationship_id, r.relationship_type FROM people p
            JOIN relationships r ON (r.person1_id = p.id OR r.person2_id = p.id)
            WHERE r.relationship_type = 'spouse'
              AND (r.person1_id = ? OR r.person2_id = ?)
              AND p.id != ?`,
      args: [personId, personId, personId]
    })
    return result.rows as unknown as (Person & { relationship_id: number; relationship_type: string })[]
  },

  getExSpouses: async (personId: number) => {
    await ensureInitialized()
    const result = await db.execute({
      sql: `SELECT p.*, r.id as relationship_id, r.relationship_type FROM people p
            JOIN relationships r ON (r.person1_id = p.id OR r.person2_id = p.id)
            WHERE r.relationship_type = 'ex_spouse'
              AND (r.person1_id = ? OR r.person2_id = ?)
              AND p.id != ?`,
      args: [personId, personId, personId]
    })
    return result.rows as unknown as (Person & { relationship_id: number; relationship_type: string })[]
  },

  getChildren: async (personId: number) => {
    await ensureInitialized()
    const result = await db.execute({
      sql: `SELECT p.*, r.id as relationship_id FROM people p
            JOIN relationships r ON r.person2_id = p.id
            WHERE r.relationship_type = 'parent_child'
              AND r.person1_id = ?`,
      args: [personId]
    })
    return result.rows as unknown as (Person & { relationship_id: number })[]
  },

  getParents: async (personId: number) => {
    await ensureInitialized()
    const result = await db.execute({
      sql: `SELECT p.*, r.id as relationship_id FROM people p
            JOIN relationships r ON r.person1_id = p.id
            WHERE r.relationship_type = 'parent_child'
              AND r.person2_id = ?`,
      args: [personId]
    })
    return result.rows as unknown as (Person & { relationship_id: number })[]
  },

  getAllRelationships: async (): Promise<Relationship[]> => {
    await ensureInitialized()
    const result = await db.execute('SELECT * FROM relationships')
    return result.rows as unknown as Relationship[]
  },
}

export const relationshipsDb = {
  create: async (rel: Omit<Relationship, 'id'>): Promise<number> => {
    await ensureInitialized()
    // Check if relationship already exists
    const existing = await db.execute({
      sql: `SELECT id FROM relationships
            WHERE relationship_type = ?
            AND ((person1_id = ? AND person2_id = ?) OR (person1_id = ? AND person2_id = ?))`,
      args: [rel.relationship_type, rel.person1_id, rel.person2_id, rel.person2_id, rel.person1_id]
    })

    if (existing.rows.length > 0) return existing.rows[0].id as number

    const result = await db.execute({
      sql: `INSERT INTO relationships (person1_id, person2_id, relationship_type, start_date, end_date)
            VALUES (?, ?, ?, ?, ?)`,
      args: [rel.person1_id, rel.person2_id, rel.relationship_type, rel.start_date || null, rel.end_date || null]
    })
    return Number(result.lastInsertRowid)
  },

  delete: async (id: number) => {
    await ensureInitialized()
    await db.execute({ sql: 'DELETE FROM relationships WHERE id = ?', args: [id] })
  },

  deleteByPersons: async (person1Id: number, person2Id: number, type: string) => {
    await ensureInitialized()
    await db.execute({
      sql: `DELETE FROM relationships
            WHERE relationship_type = ?
            AND ((person1_id = ? AND person2_id = ?) OR (person1_id = ? AND person2_id = ?))`,
      args: [type, person1Id, person2Id, person2Id, person1Id]
    })
  },

  getByPerson: async (personId: number): Promise<Relationship[]> => {
    await ensureInitialized()
    const result = await db.execute({
      sql: `SELECT * FROM relationships WHERE person1_id = ? OR person2_id = ?`,
      args: [personId, personId]
    })
    return result.rows as unknown as Relationship[]
  },
}

// Calculate generation for a person
export async function calculateGenerations(): Promise<Map<number, number>> {
  const people = await peopleDb.getAll()
  const relationships = await peopleDb.getAllRelationships()

  const childrenMap = new Map<number, number[]>()
  const spousesMap = new Map<number, number[]>()

  for (const rel of relationships) {
    if (rel.relationship_type === 'parent_child') {
      const children = childrenMap.get(rel.person1_id) || []
      children.push(rel.person2_id)
      childrenMap.set(rel.person1_id, children)
    } else if (rel.relationship_type === 'spouse' || rel.relationship_type === 'ex_spouse') {
      const spouses1 = spousesMap.get(rel.person1_id) || []
      spouses1.push(rel.person2_id)
      spousesMap.set(rel.person1_id, spouses1)

      const spouses2 = spousesMap.get(rel.person2_id) || []
      spouses2.push(rel.person1_id)
      spousesMap.set(rel.person2_id, spouses2)
    }
  }

  const founders = people.filter(p =>
    (p.first_name?.toLowerCase() === 'william' && p.last_name?.toLowerCase() === 'ruggier') ||
    (p.first_name?.toLowerCase() === 'helena' && p.last_name?.toLowerCase() === 'ansara')
  )

  const generations = new Map<number, number>()

  const parentsMap = new Map<number, number[]>()
  for (const rel of relationships) {
    if (rel.relationship_type === 'parent_child') {
      const parents = parentsMap.get(rel.person2_id) || []
      parents.push(rel.person1_id)
      parentsMap.set(rel.person2_id, parents)
    }
  }

  const roots = founders.length > 0
    ? founders
    : people.filter(p => !parentsMap.has(p.id) || parentsMap.get(p.id)!.length === 0)

  const queue: { id: number; gen: number }[] = roots.map(p => ({ id: p.id, gen: 1 }))

  while (queue.length > 0) {
    const { id, gen } = queue.shift()!

    if (!generations.has(id) || generations.get(id)! > gen) {
      generations.set(id, gen)

      const children = childrenMap.get(id) || []
      for (const childId of children) {
        queue.push({ id: childId, gen: gen + 1 })
      }
    }
  }

  let changed = true
  while (changed) {
    changed = false
    for (const person of people) {
      if (!generations.has(person.id)) {
        const spouses = spousesMap.get(person.id) || []
        for (const spouseId of spouses) {
          if (generations.has(spouseId)) {
            generations.set(person.id, generations.get(spouseId)!)
            changed = true
            break
          }
        }
      }
    }
  }

  for (const person of people) {
    if (!generations.has(person.id)) {
      generations.set(person.id, 1)
    }
  }

  return generations
}

export const settingsDb = {
  get: async (key: string): Promise<string | undefined> => {
    await ensureInitialized()
    const result = await db.execute({
      sql: 'SELECT value FROM settings WHERE key = ?',
      args: [key]
    })
    return result.rows[0]?.value as string | undefined
  },

  set: async (key: string, value: string) => {
    await ensureInitialized()
    await db.execute({
      sql: 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
      args: [key, value]
    })
  },
}
