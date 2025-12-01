import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'

// Use DATABASE_PATH env var for production (Render persistent disk)
// Falls back to local family.db for development
const dbPath = process.env.DATABASE_PATH || path.join(process.cwd(), 'family.db')

// Ensure directory exists for production
const dbDir = path.dirname(dbPath)
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true })
}

const db = new Database(dbPath)

// Initialize the database schema
db.exec(`
  -- People table: core person information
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
  );

  -- Add new columns if they don't exist (for migration)
  -- birth_name = name at birth, current_name = current name
  -- Structured location fields

  -- Relationships table: connects people
  CREATE TABLE IF NOT EXISTS relationships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    person1_id INTEGER NOT NULL,
    person2_id INTEGER NOT NULL,
    relationship_type TEXT NOT NULL, -- 'spouse', 'parent_child'
    start_date TEXT,
    end_date TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (person1_id) REFERENCES people(id) ON DELETE CASCADE,
    FOREIGN KEY (person2_id) REFERENCES people(id) ON DELETE CASCADE
  );

  -- Site settings (for password, wiki content, etc.)
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`)

// Add new columns for enhanced person data (SQLite migration)
const columns = db.prepare("PRAGMA table_info(people)").all() as { name: string }[]
const columnNames = columns.map(c => c.name)

const newColumns = [
  { name: 'birth_name', type: 'TEXT' },      // Name at birth
  { name: 'current_name', type: 'TEXT' },    // Current name
  { name: 'birth_city', type: 'TEXT' },
  { name: 'birth_country', type: 'TEXT' },
  { name: 'current_city', type: 'TEXT' },
  { name: 'current_country', type: 'TEXT' },
  { name: 'gender', type: 'TEXT' },          // 'male', 'female', 'other', or null
  { name: 'birth_year', type: 'INTEGER' },   // Just the year
  { name: 'death_year', type: 'INTEGER' },   // Just the year
  { name: 'is_deceased', type: 'INTEGER' },  // 0 or 1 (boolean)
]

for (const col of newColumns) {
  if (!columnNames.includes(col.name)) {
    db.exec(`ALTER TABLE people ADD COLUMN ${col.name} ${col.type}`)
  }
}

export default db

// Helper types
export interface Person {
  id: number
  first_name: string
  last_name: string | null
  maiden_name: string | null        // Legacy, maps to birth_name
  birth_name: string | null         // Name at birth
  current_name: string | null       // Current name (if different)
  gender: 'male' | 'female' | 'other' | null
  birth_date: string | null         // Legacy field (full date)
  birth_year: number | null         // Just the year
  birth_city: string | null
  birth_country: string | null
  birth_place: string | null        // Legacy field
  death_date: string | null         // Legacy field (full date)
  death_year: number | null         // Just the year
  death_place: string | null
  is_deceased: boolean | null       // Whether person has passed away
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

// Database operations
export const peopleDb = {
  getAll: () => db.prepare('SELECT * FROM people ORDER BY first_name, last_name').all() as Person[],

  getById: (id: number) => db.prepare('SELECT * FROM people WHERE id = ?').get(id) as Person | undefined,

  create: (person: Partial<Omit<Person, 'id' | 'created_at' | 'updated_at'>>) => {
    const stmt = db.prepare(`
      INSERT INTO people (first_name, last_name, birth_name, current_name, gender, birth_year, birth_city, birth_country, is_deceased, death_year, current_city, current_country, bio, profile_image)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const result = stmt.run(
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
    )
    return result.lastInsertRowid as number
  },

  update: (id: number, person: Partial<Omit<Person, 'id' | 'created_at' | 'updated_at'>>) => {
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
    const values = fields.map(f => person[f as keyof typeof person])

    db.prepare(`UPDATE people SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...values, id)
  },

  delete: (id: number) => {
    // Delete relationships first
    db.prepare('DELETE FROM relationships WHERE person1_id = ? OR person2_id = ?').run(id, id)
    db.prepare('DELETE FROM people WHERE id = ?').run(id)
  },

  getSpouses: (personId: number) => {
    return db.prepare(`
      SELECT p.*, r.id as relationship_id, r.relationship_type FROM people p
      JOIN relationships r ON (r.person1_id = p.id OR r.person2_id = p.id)
      WHERE r.relationship_type = 'spouse'
        AND (r.person1_id = ? OR r.person2_id = ?)
        AND p.id != ?
    `).all(personId, personId, personId) as (Person & { relationship_id: number; relationship_type: string })[]
  },

  getExSpouses: (personId: number) => {
    return db.prepare(`
      SELECT p.*, r.id as relationship_id, r.relationship_type FROM people p
      JOIN relationships r ON (r.person1_id = p.id OR r.person2_id = p.id)
      WHERE r.relationship_type = 'ex_spouse'
        AND (r.person1_id = ? OR r.person2_id = ?)
        AND p.id != ?
    `).all(personId, personId, personId) as (Person & { relationship_id: number; relationship_type: string })[]
  },

  getChildren: (personId: number) => {
    return db.prepare(`
      SELECT p.*, r.id as relationship_id FROM people p
      JOIN relationships r ON r.person2_id = p.id
      WHERE r.relationship_type = 'parent_child'
        AND r.person1_id = ?
    `).all(personId) as (Person & { relationship_id: number })[]
  },

  getParents: (personId: number) => {
    return db.prepare(`
      SELECT p.*, r.id as relationship_id FROM people p
      JOIN relationships r ON r.person1_id = p.id
      WHERE r.relationship_type = 'parent_child'
        AND r.person2_id = ?
    `).all(personId) as (Person & { relationship_id: number })[]
  },

  // Get all relationships for tree visualization
  getAllRelationships: () => {
    return db.prepare('SELECT * FROM relationships').all() as Relationship[]
  },
}

export const relationshipsDb = {
  create: (rel: Omit<Relationship, 'id'>) => {
    // Check if relationship already exists
    const existing = db.prepare(`
      SELECT id FROM relationships
      WHERE relationship_type = ?
      AND ((person1_id = ? AND person2_id = ?) OR (person1_id = ? AND person2_id = ?))
    `).get(rel.relationship_type, rel.person1_id, rel.person2_id, rel.person2_id, rel.person1_id)

    if (existing) return (existing as { id: number }).id

    const stmt = db.prepare(`
      INSERT INTO relationships (person1_id, person2_id, relationship_type, start_date, end_date)
      VALUES (?, ?, ?, ?, ?)
    `)
    return stmt.run(rel.person1_id, rel.person2_id, rel.relationship_type, rel.start_date || null, rel.end_date || null).lastInsertRowid as number
  },

  delete: (id: number) => db.prepare('DELETE FROM relationships WHERE id = ?').run(id),

  deleteByPersons: (person1Id: number, person2Id: number, type: string) => {
    db.prepare(`
      DELETE FROM relationships
      WHERE relationship_type = ?
      AND ((person1_id = ? AND person2_id = ?) OR (person1_id = ? AND person2_id = ?))
    `).run(type, person1Id, person2Id, person2Id, person1Id)
  },

  getByPerson: (personId: number) => {
    return db.prepare(`
      SELECT * FROM relationships
      WHERE person1_id = ? OR person2_id = ?
    `).all(personId, personId) as Relationship[]
  },
}

// Calculate generation for a person
// Generation 1 = William Ruggier and Helena Ansara (founding ancestors)
// Descendants get generation = parent's generation + 1
// Spouses/ex-spouses who marry in get the same generation as their partner
export function calculateGenerations(): Map<number, number> {
  const people = peopleDb.getAll()
  const relationships = peopleDb.getAllRelationships()

  // Build relationship maps
  const childrenMap = new Map<number, number[]>() // parentId -> childIds[]
  const spousesMap = new Map<number, number[]>() // personId -> spouseIds[] (current and ex)

  for (const rel of relationships) {
    if (rel.relationship_type === 'parent_child') {
      const children = childrenMap.get(rel.person1_id) || []
      children.push(rel.person2_id)
      childrenMap.set(rel.person1_id, children)
    } else if (rel.relationship_type === 'spouse' || rel.relationship_type === 'ex_spouse') {
      // Bidirectional spouse mapping
      const spouses1 = spousesMap.get(rel.person1_id) || []
      spouses1.push(rel.person2_id)
      spousesMap.set(rel.person1_id, spouses1)

      const spouses2 = spousesMap.get(rel.person2_id) || []
      spouses2.push(rel.person1_id)
      spousesMap.set(rel.person2_id, spouses2)
    }
  }

  // Find William Ruggier and Helena Ansara (founding ancestors)
  const founders = people.filter(p =>
    (p.first_name?.toLowerCase() === 'william' && p.last_name?.toLowerCase() === 'ruggier') ||
    (p.first_name?.toLowerCase() === 'helena' && p.last_name?.toLowerCase() === 'ansara')
  )

  const generations = new Map<number, number>()

  // Start from founders as Generation 1
  // If founders not found, fall back to people with no parents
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

  // BFS from roots to assign generations to descendants
  const queue: { id: number; gen: number }[] = roots.map(p => ({ id: p.id, gen: 1 }))

  while (queue.length > 0) {
    const { id, gen } = queue.shift()!

    if (!generations.has(id) || generations.get(id)! > gen) {
      generations.set(id, gen)

      // Process children (next generation)
      const children = childrenMap.get(id) || []
      for (const childId of children) {
        queue.push({ id: childId, gen: gen + 1 })
      }
    }
  }

  // Propagate generations to spouses/ex-spouses who married into the family
  // Keep iterating until no changes (handles chains of relationships)
  let changed = true
  while (changed) {
    changed = false
    for (const person of people) {
      if (!generations.has(person.id)) {
        // Check if any spouse has a generation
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

  // Handle anyone still not connected (set to generation 1 as fallback)
  for (const person of people) {
    if (!generations.has(person.id)) {
      generations.set(person.id, 1)
    }
  }

  return generations
}

export const settingsDb = {
  get: (key: string) => {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined
    return row?.value
  },

  set: (key: string, value: string) => {
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value)
  },
}
