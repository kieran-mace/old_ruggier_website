/**
 * Migration script to import data from the old Ruggier family website
 * Run with: npm run migrate
 */

import Database from 'better-sqlite3'
import * as fs from 'fs'
import * as path from 'path'

const db = new Database(path.join(process.cwd(), 'family.db'))

// Initialize schema if needed
db.exec(`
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

  CREATE TABLE IF NOT EXISTS relationships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    person1_id INTEGER NOT NULL,
    person2_id INTEGER NOT NULL,
    relationship_type TEXT NOT NULL,
    start_date TEXT,
    end_date TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (person1_id) REFERENCES people(id),
    FOREIGN KEY (person2_id) REFERENCES people(id)
  );

  CREATE TABLE IF NOT EXISTS stories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    author TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`)

// Family tree structure extracted from the image map
// Format: { name, file, parents?, spouse? }
const familyData = [
  // Generation 1: William and Helene (grandparents)
  { firstName: 'William', lastName: 'Ruggier', file: 'williamandhelene.htm', isCouple: true, spouseFirst: 'Helene', spouseLast: 'Ansara' },

  // Generation 2: Their children
  { firstName: 'George', lastName: 'Ruggier', file: 'georgeandcolleen.htm', isCouple: true, spouseFirst: 'Colleen', spouseLast: null, parents: ['William Ruggier'] },
  { firstName: 'Eric', lastName: 'Ruggier', file: 'ericandsylvia.htm', isCouple: true, spouseFirst: 'Sylvia', spouseLast: null, parents: ['William Ruggier'] },
  { firstName: 'Hilda', lastName: 'Ruggier', file: 'hildaandnorman.htm', isCouple: true, spouseFirst: 'Norman', spouseLast: null, parents: ['William Ruggier'] },
  { firstName: 'Marlene', lastName: 'Ruggier', file: 'marleneandmel.htm', isCouple: true, spouseFirst: 'Mel', spouseLast: null, parents: ['William Ruggier'] },
  { firstName: 'May', lastName: 'Ruggier', file: 'mayandbrian.htm', isCouple: true, spouseFirst: 'Brian', spouseLast: null, parents: ['William Ruggier'] },
  { firstName: 'Michael', lastName: 'Ruggier', file: 'michaelandorietta.htm', isCouple: true, spouseFirst: 'Orietta', spouseLast: null, parents: ['William Ruggier'] },
  { firstName: 'Paul', lastName: 'Ruggier', file: 'paulandnicola.htm', isCouple: true, spouseFirst: 'Nicola', spouseLast: null, parents: ['William Ruggier'] },

  // Generation 3: George's line
  { firstName: 'Linda', lastName: 'Ruggier', file: 'lindaandpeter.htm', isCouple: true, spouseFirst: 'Peter', spouseLast: null, parents: ['George Ruggier', 'Colleen'] },
  { firstName: 'William Jr', lastName: 'Ruggier', file: 'williamandjacqueline.htm', isCouple: true, spouseFirst: 'Jacqueline', spouseLast: null, parents: ['George Ruggier', 'Colleen'] },
  { firstName: 'Wilfred', lastName: 'Ruggier', file: 'wilfred.htm', parents: ['George Ruggier', 'Colleen'] },
  { firstName: 'Edwin', lastName: 'Ruggier', file: 'edwin.htm', parents: ['George Ruggier', 'Colleen'] },

  // Eric's line
  { firstName: 'Michele', lastName: 'Ruggier', file: 'micheleandnicholas.htm', isCouple: true, spouseFirst: 'Nicholas', spouseLast: null, parents: ['Eric Ruggier', 'Sylvia'] },
  { firstName: 'Claire', lastName: 'Ruggier', file: 'claireandgeoff.htm', isCouple: true, spouseFirst: 'Geoff', spouseLast: null, parents: ['Eric Ruggier', 'Sylvia'] },

  // Hilda's line
  { firstName: 'Luke Sr', lastName: null, file: 'lukeand.htm', parents: ['Hilda Ruggier', 'Norman'] },
  { firstName: 'Lisa', lastName: null, file: 'lisaandpaul.htm', isCouple: true, spouseFirst: 'Paul', spouseLast: null, parents: ['Hilda Ruggier', 'Norman'] },

  // Marlene's line
  { firstName: 'Micaela', lastName: null, file: 'micaelaandgeoff.htm', isCouple: true, spouseFirst: 'Geoff', spouseLast: null, parents: ['Marlene Ruggier', 'Mel'] },

  // May's line
  { firstName: 'Anthony', lastName: null, file: 'anthonyandjane.htm', isCouple: true, spouseFirst: 'Jane', spouseLast: null, parents: ['May Ruggier', 'Brian'] },

  // Romanie's line (part of William Ruggier line)
  { firstName: 'Romanie', lastName: 'Ruggier', file: 'romanieandwilliam.htm', isCouple: true, spouseFirst: 'William', spouseLast: null, parents: ['William Ruggier'] },

  // Generation 4: Great-grandchildren
  // Linda's children
  { firstName: 'Andrew', lastName: null, file: 'andrew.htm', parents: ['Linda Ruggier', 'Peter'] },
  { firstName: 'Sarah', lastName: 'Sparks', file: 'sarahsparks.htm', parents: ['Linda Ruggier', 'Peter'] },

  // William Jr's children
  { firstName: 'Luca', lastName: 'Ruggier', file: 'luca.htm', parents: ['William Jr Ruggier', 'Jacqueline'] },

  // Michele's children
  { firstName: 'Kieran', lastName: null, file: 'kieran.htm', parents: ['Michele Ruggier', 'Nicholas'] },
  { firstName: 'Connor', lastName: null, file: 'connor.htm', parents: ['Michele Ruggier', 'Nicholas'] },

  // Claire's children
  { firstName: 'Natascha', lastName: null, file: 'natascha.htm', parents: ['Claire Ruggier', 'Geoff'] },

  // Michael's children
  { firstName: 'Andrea', lastName: 'Ruggier', file: 'andrearuggier.htm', parents: ['Michael Ruggier', 'Orietta'] },
  { firstName: 'Olivia', lastName: 'Ruggier', file: 'oliviaruggier.htm', parents: ['Michael Ruggier', 'Orietta'] },

  // Paul's children
  { firstName: 'Jake', lastName: 'Ruggier', file: 'jake.htm', parents: ['Paul Ruggier', 'Nicola'] },
  { firstName: 'Dylan', lastName: 'Ruggier', file: 'dylan.htm', parents: ['Paul Ruggier', 'Nicola'] },
  { firstName: 'Abigail', lastName: 'Ruggier', file: 'abigail.htm', parents: ['Paul Ruggier', 'Nicola'] },

  // Romanie's children
  { firstName: 'Loic', lastName: null, file: 'loic.htm', parents: ['Romanie Ruggier', 'William'] },
  { firstName: 'Luke', lastName: null, file: 'luke.htm', parents: ['Romanie Ruggier', 'William'] },
  { firstName: 'Liam', lastName: 'Clavaux', file: 'liamclavaux.htm', parents: ['Romanie Ruggier', 'William'] },

  // Luke Sr's children
  { firstName: 'Liam', lastName: null, file: 'liam.htm', parents: ['Luke Sr'] },
  { firstName: 'Matthew', lastName: null, file: 'matthew.htm', parents: ['Luke Sr'] },
  { firstName: 'Monica', lastName: 'Minnitt', file: 'monicaminnitt.htm', parents: ['Luke Sr'] },
  { firstName: 'Bridget', lastName: null, file: 'bridget.htm', parents: ['Luke Sr'] },

  // Lisa's children
  { firstName: 'James', lastName: null, file: 'james.htm', parents: ['Lisa', 'Paul'] },
  { firstName: 'Blake', lastName: 'Taylor', file: 'blaketaylor.htm', parents: ['Lisa', 'Paul'] },

  // Micaela's children
  { firstName: 'Adam', lastName: null, file: 'adam.htm', parents: ['Micaela', 'Geoff'] },
  { firstName: 'Daniel', lastName: null, file: 'daniel.htm', parents: ['Micaela', 'Geoff'] },

  // Anthony's children
  { firstName: 'Shannon', lastName: null, file: 'shannon.htm', parents: ['Anthony', 'Jane'] },
  { firstName: 'Robert', lastName: null, file: 'robert.htm', parents: ['Anthony', 'Jane'] },
  { firstName: 'Theresa', lastName: null, file: 'theresa.htm', parents: ['Anthony', 'Jane'] },

  // More descendants
  { firstName: 'Melissa', lastName: null, file: 'melissa.htm' },
  { firstName: 'Gabrielle', lastName: null, file: 'gabrielle.htm' },
  { firstName: 'Louise', lastName: null, file: 'louise.htm' },
  { firstName: 'Juliette', lastName: null, file: 'juliette.htm' },
  { firstName: 'Mia', lastName: 'Bolton', file: 'miabolton.htm' },
]

// Helper to extract text from HTML
function extractTextFromHtml(html: string): string {
  // Remove scripts and styles
  let text = html.replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
  text = text.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
  // Remove HTML tags
  text = text.replace(/<[^>]+>/g, ' ')
  // Decode HTML entities
  text = text.replace(/&nbsp;/g, ' ')
  text = text.replace(/&amp;/g, '&')
  text = text.replace(/&lt;/g, '<')
  text = text.replace(/&gt;/g, '>')
  text = text.replace(/&quot;/g, '"')
  text = text.replace(/&#39;/g, "'")
  text = text.replace(/&[a-z]+;/gi, ' ')
  // Clean up whitespace
  text = text.replace(/\s+/g, ' ').trim()
  return text
}

// Helper to extract bio content from HTML
function extractBio(html: string): string | null {
  // Try to find content in div.content or main body
  const contentMatch = html.match(/<div[^>]*class="content"[^>]*>([\s\S]*?)<\/div>/i)
  if (contentMatch) {
    return extractTextFromHtml(contentMatch[1])
  }

  // Try to find paragraphs after the H1
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  if (bodyMatch) {
    const body = bodyMatch[1]
    // Remove navigation
    const cleanBody = body.replace(/<p[^>]*align="center"[^>]*>[\s\S]*?About[\s\S]*?<\/p>/gi, '')
    const text = extractTextFromHtml(cleanBody)
    // Only return if there's substantial content
    if (text.length > 50) {
      return text.substring(0, 2000) // Limit bio length
    }
  }

  return null
}

async function migrate() {
  console.log('Starting migration...')

  const oldSitePath = path.join(process.cwd(), '..')
  const peopleMap = new Map<string, number>() // name -> id

  // First pass: Create all people
  console.log('\nCreating people...')

  for (const person of familyData) {
    const filePath = path.join(oldSitePath, person.file)
    let bio: string | null = null

    // Try to read and extract bio from file
    if (fs.existsSync(filePath)) {
      try {
        const html = fs.readFileSync(filePath, 'utf-8')
        bio = extractBio(html)
      } catch (e) {
        console.log(`  Could not read ${person.file}`)
      }
    }

    // Insert main person
    const stmt = db.prepare(`
      INSERT INTO people (first_name, last_name, bio)
      VALUES (?, ?, ?)
    `)
    const result = stmt.run(person.firstName, person.lastName || null, bio)
    const personId = result.lastInsertRowid as number

    const fullName = `${person.firstName}${person.lastName ? ' ' + person.lastName : ''}`
    peopleMap.set(fullName, personId)
    console.log(`  Created: ${fullName} (ID: ${personId})`)

    // If this is a couple, also create the spouse
    if (person.isCouple && person.spouseFirst) {
      const spouseStmt = db.prepare(`
        INSERT INTO people (first_name, last_name, bio)
        VALUES (?, ?, ?)
      `)
      const spouseResult = spouseStmt.run(person.spouseFirst, person.spouseLast || null, bio)
      const spouseId = spouseResult.lastInsertRowid as number

      const spouseName = `${person.spouseFirst}${person.spouseLast ? ' ' + person.spouseLast : ''}`
      peopleMap.set(spouseName, spouseId)
      console.log(`  Created: ${spouseName} (ID: ${spouseId})`)

      // Create spouse relationship
      db.prepare(`
        INSERT INTO relationships (person1_id, person2_id, relationship_type)
        VALUES (?, ?, 'spouse')
      `).run(personId, spouseId)
      console.log(`    Linked as spouses`)
    }
  }

  // Second pass: Create parent-child relationships
  console.log('\nCreating relationships...')

  for (const person of familyData) {
    if (!person.parents) continue

    const fullName = `${person.firstName}${person.lastName ? ' ' + person.lastName : ''}`
    const personId = peopleMap.get(fullName)

    if (!personId) {
      console.log(`  Warning: Could not find ${fullName}`)
      continue
    }

    for (const parentName of person.parents) {
      const parentId = peopleMap.get(parentName)
      if (parentId) {
        db.prepare(`
          INSERT INTO relationships (person1_id, person2_id, relationship_type)
          VALUES (?, ?, 'parent_child')
        `).run(parentId, personId)
        console.log(`  ${parentName} -> ${fullName}`)
      } else {
        console.log(`  Warning: Could not find parent ${parentName} for ${fullName}`)
      }
    }
  }

  // Import the main history story
  console.log('\nImporting history...')
  const historyPath = path.join(oldSitePath, 'history.htm')
  if (fs.existsSync(historyPath)) {
    const html = fs.readFileSync(historyPath, 'utf-8')
    const content = extractBio(html)
    if (content) {
      db.prepare(`
        INSERT INTO stories (title, content, author)
        VALUES (?, ?, ?)
      `).run('History of the Ruggier Family', content, null)
      console.log('  Imported main history')
    }
  }

  console.log('\n✅ Migration complete!')
  console.log(`   ${peopleMap.size} people created`)

  // Show summary
  const peopleCount = db.prepare('SELECT COUNT(*) as count FROM people').get() as { count: number }
  const relCount = db.prepare('SELECT COUNT(*) as count FROM relationships').get() as { count: number }
  const storyCount = db.prepare('SELECT COUNT(*) as count FROM stories').get() as { count: number }

  console.log(`\nDatabase summary:`)
  console.log(`   People: ${peopleCount.count}`)
  console.log(`   Relationships: ${relCount.count}`)
  console.log(`   Stories: ${storyCount.count}`)
}

migrate().catch(console.error)
