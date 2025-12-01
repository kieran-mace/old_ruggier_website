const Database = require('better-sqlite3')
const path = require('path')

const db = new Database(path.join(process.cwd(), 'family.db'))

// Get all people and relationships
const people = db.prepare('SELECT * FROM people').all()
const relationships = db.prepare('SELECT * FROM relationships').all()

// Build lookup maps
const peopleMap = new Map()
for (const p of people) {
  peopleMap.set(p.id, p)
}

// Build relationship maps
const parentsMap = new Map() // childId -> [parentIds]
const spouseMap = new Map()  // personId -> spouseId (current spouse only)
const exSpouseMap = new Map() // personId -> [exSpouseIds]

for (const rel of relationships) {
  if (rel.relationship_type === 'parent_child') {
    const parents = parentsMap.get(rel.person2_id) || []
    parents.push(rel.person1_id)
    parentsMap.set(rel.person2_id, parents)
  } else if (rel.relationship_type === 'spouse') {
    spouseMap.set(rel.person1_id, rel.person2_id)
    spouseMap.set(rel.person2_id, rel.person1_id)
  } else if (rel.relationship_type === 'ex_spouse') {
    const exes1 = exSpouseMap.get(rel.person1_id) || []
    exes1.push(rel.person2_id)
    exSpouseMap.set(rel.person1_id, exes1)

    const exes2 = exSpouseMap.get(rel.person2_id) || []
    exes2.push(rel.person1_id)
    exSpouseMap.set(rel.person2_id, exes2)
  }
}

// Helper to get father from parent list
function getFather(parentIds) {
  for (const pid of parentIds) {
    const parent = peopleMap.get(pid)
    if (parent && parent.gender === 'male') {
      return parent
    }
  }
  return null
}

// Helper to get mother from parent list
function getMother(parentIds) {
  for (const pid of parentIds) {
    const parent = peopleMap.get(pid)
    if (parent && parent.gender === 'female') {
      return parent
    }
  }
  return null
}

let updates = []

for (const person of people) {
  const parents = parentsMap.get(person.id) || []
  const father = getFather(parents)
  const mother = getMother(parents)
  const spouse = spouseMap.get(person.id) ? peopleMap.get(spouseMap.get(person.id)) : null
  const exSpouses = (exSpouseMap.get(person.id) || []).map(id => peopleMap.get(id))

  let changes = {}

  // Rule 1: Children take father's last name as birth_name
  if (father && !person.birth_name) {
    changes.birth_name = father.last_name
  }

  // For women:
  if (person.gender === 'female') {
    // If has current spouse (married), take spouse's last name as current_name
    if (spouse && spouse.gender === 'male') {
      if (!person.current_name || person.current_name !== spouse.last_name) {
        changes.current_name = spouse.last_name
      }
      // Set birth_name if not set and has father
      if (!person.birth_name && father) {
        changes.birth_name = father.last_name
      } else if (!person.birth_name && mother) {
        // Fallback to mother's birth_name or last_name
        changes.birth_name = mother.birth_name || mother.last_name
      }
    }

    // If ex-spouse only (no current spouse), use birth_name as last_name
    if (!spouse && exSpouses.length > 0) {
      // They should be using their birth name
      if (person.birth_name && person.current_name && person.current_name !== person.birth_name) {
        // Clear current_name to indicate they're back to birth name
        changes.current_name = null
      }
    }
  }

  if (Object.keys(changes).length > 0) {
    updates.push({ person, changes })
  }
}

console.log('Planned updates:')
console.log('================')

for (const { person, changes } of updates) {
  console.log(`\n${person.first_name} ${person.last_name || ''} (id: ${person.id}):`)
  for (const [key, value] of Object.entries(changes)) {
    const current = person[key]
    console.log(`  ${key}: "${current || ''}" -> "${value || ''}"`)
  }
}

console.log('\n\nApplying updates...')

for (const { person, changes } of updates) {
  const fields = Object.keys(changes)
  if (fields.length === 0) continue

  const setClause = fields.map(f => `${f} = ?`).join(', ')
  const values = fields.map(f => changes[f])

  db.prepare(`UPDATE people SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...values, person.id)
  console.log(`Updated ${person.first_name} (id: ${person.id})`)
}

console.log(`\nDone! Applied ${updates.length} updates.`)
