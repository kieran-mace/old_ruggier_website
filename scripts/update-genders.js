const Database = require('better-sqlite3')
const path = require('path')

const db = new Database(path.join(process.cwd(), 'family.db'))

// Common name to gender mappings
const maleNames = [
  'william', 'george', 'eric', 'norman', 'mel', 'brian', 'michael', 'paul',
  'peter', 'wilfred', 'edwin', 'nicholas', 'geoff', 'luke', 'anthony',
  'andrew', 'luca', 'kieran', 'connor', 'jake', 'dylan', 'loic', 'liam',
  'matthew', 'james', 'blake', 'adam', 'daniel', 'robert'
]

const femaleNames = [
  'helene', 'helena', 'colleen', 'sylvia', 'hilda', 'marlene', 'may', 'orietta',
  'nicola', 'linda', 'jacqueline', 'michele', 'claire', 'lisa', 'micaela',
  'jane', 'romanie', 'sarah', 'natascha', 'andrea', 'olivia', 'abigail',
  'monica', 'bridget', 'shannon', 'theresa', 'melissa', 'gabrielle', 'louise',
  'juliette', 'mia'
]

// Get all people
const people = db.prepare('SELECT id, first_name, gender FROM people').all()

let updated = 0
let skipped = 0

for (const person of people) {
  const firstName = (person.first_name || '').toLowerCase().trim()

  let newGender = null
  if (maleNames.includes(firstName)) {
    newGender = 'male'
  } else if (femaleNames.includes(firstName)) {
    newGender = 'female'
  }

  if (newGender && person.gender !== newGender) {
    db.prepare('UPDATE people SET gender = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(newGender, person.id)
    console.log(`Updated ${person.first_name} (id: ${person.id}) to ${newGender}`)
    updated++
  } else if (!newGender) {
    console.log(`Skipped ${person.first_name} (id: ${person.id}) - name not recognized`)
    skipped++
  } else {
    console.log(`${person.first_name} (id: ${person.id}) already has gender: ${person.gender}`)
  }
}

console.log(`\nDone! Updated: ${updated}, Skipped: ${skipped}`)
