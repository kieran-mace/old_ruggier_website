'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import ReactMarkdown from 'react-markdown'

const DEFAULT_WIKI_CONTENT = `# Welcome to the Ruggier Family

This is our private family website — a place to explore our heritage, connect with relatives across the globe, and preserve our shared history for generations to come.

## Our Story

The Ruggier family traces its roots to **Malta**, where we've been since at least 1814, when Carmela Ruggier passed away. But our history may stretch back even further — to 1097, when the mysterious **Conte Ruggier the Norman** came to Malta as a defender of Christianity.

Over the centuries, we've become a traveling and seafaring bunch. Our family tree includes:

- **Guze Ruggier** (b. 1830, Cospicua) — a seaman who heroically saved lives during the Royal Charter shipwreck of 1859, mentioned in Charles Dickens' *The Uncommercial Traveller*
- **Adolfo Ruggiere** — captain of a Maltese ship wrecked off Sicily in 1900
- The **Ansara line** (Grandmother Helene's side) — traced back to 1600 in Jerusalem

Today, Ruggiers can be found in Malta, the UK, France, Canada, Mexico, South Africa, Australia, and beyond.

## Using This Site

- **[Family Tree](/tree)** — Explore our family connections in an interactive tree or list view
- **Click any person** to see their profile, story, and family relationships
- **Anyone can edit** — Update information, add stories, or correct details

---

*"Wouldn't it be wonderful to trace our heritage from 1097 right through to today? Let's work on it!"*
`

export default function HomePage() {
  const [content, setContent] = useState(DEFAULT_WIKI_CONTENT)
  const [editing, setEditing] = useState(false)
  const [editContent, setEditContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [stats, setStats] = useState({ people: 0, relationships: 0 })

  useEffect(() => {
    fetchContent()
    fetchStats()
  }, [])

  const fetchContent = async () => {
    try {
      const res = await fetch('/api/wiki')
      if (res.ok) {
        const data = await res.json()
        if (data.content) {
          setContent(data.content)
        }
      }
    } catch (error) {
      console.error('Error fetching wiki content:', error)
    }
  }

  const fetchStats = async () => {
    try {
      const [peopleRes, relsRes] = await Promise.all([
        fetch('/api/people'),
        fetch('/api/relationships')
      ])
      const people = await peopleRes.json()
      const rels = await relsRes.json()
      setStats({ people: people.length, relationships: rels.length })
    } catch (error) {
      console.error('Error fetching stats:', error)
    }
  }

  const handleEdit = () => {
    setEditContent(content)
    setEditing(true)
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await fetch('/api/wiki', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: editContent }),
      })
      if (res.ok) {
        setContent(editContent)
        setEditing(false)
      }
    } catch {
      alert('Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Stats bar */}
      <div className="flex flex-wrap gap-4 mb-8">
        <Link
          href="/tree"
          className="flex-1 min-w-[140px] bg-white dark:bg-stone-800 rounded-xl p-4 shadow-sm hover:shadow-md transition"
        >
          <div className="text-3xl font-bold text-amber-600 dark:text-amber-500">{stats.people}</div>
          <div className="text-sm text-stone-500 dark:text-stone-400">Family Members</div>
        </Link>
        <div className="flex-1 min-w-[140px] bg-white dark:bg-stone-800 rounded-xl p-4 shadow-sm">
          <div className="text-3xl font-bold text-amber-600 dark:text-amber-500">{stats.relationships}</div>
          <div className="text-sm text-stone-500 dark:text-stone-400">Connections</div>
        </div>
        <Link
          href="/tree"
          className="flex-1 min-w-[140px] bg-amber-600 dark:bg-amber-700 text-white rounded-xl p-4 shadow-sm hover:shadow-md transition flex items-center justify-center"
        >
          <span className="font-medium">View Family Tree →</span>
        </Link>
      </div>

      {/* Wiki content */}
      <div className="bg-white dark:bg-stone-800 rounded-xl shadow-sm overflow-hidden">
        <div className="flex justify-between items-center px-6 py-4 border-b border-stone-200 dark:border-stone-700">
          <h2 className="font-medium text-stone-800 dark:text-stone-200">Family Wiki</h2>
          {!editing && (
            <button
              onClick={handleEdit}
              className="text-sm text-amber-700 dark:text-amber-500 hover:underline"
            >
              Edit Page
            </button>
          )}
        </div>

        <div className="p-6">
          {editing ? (
            <div className="space-y-4">
              <div className="text-sm text-stone-500 dark:text-stone-400 mb-2">
                Use Markdown formatting. Preview will appear when you save.
              </div>
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                className="w-full h-96 px-4 py-3 font-mono text-sm border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
              <div className="flex justify-end space-x-3">
                <button
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 border border-stone-300 dark:border-stone-600 rounded-lg hover:bg-stone-50 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          ) : (
            <div className="prose dark:prose-invert prose-stone prose-headings:text-stone-800 dark:prose-headings:text-stone-100 prose-a:text-amber-700 dark:prose-a:text-amber-500 prose-strong:text-stone-800 dark:prose-strong:text-stone-200 max-w-none">
              <ReactMarkdown>{content}</ReactMarkdown>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
