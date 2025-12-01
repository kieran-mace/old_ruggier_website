'use client'

import { useState, useEffect } from 'react'
import FamilyTree from '@/components/FamilyTree'
import FamilyTreeForceD3 from '@/components/FamilyTreeForceD3'
import Link from 'next/link'

interface Person {
  id: number
  first_name: string
  last_name: string | null
  gender: 'male' | 'female' | 'other' | null
  birth_year: number | null
  death_year: number | null
  is_deceased: boolean | null
  profile_image: string | null
  generation?: number
}

interface Relationship {
  id: number
  person1_id: number
  person2_id: number
  relationship_type: 'spouse' | 'ex_spouse' | 'parent_child'
}

type ViewType = 'graph' | 'hierarchy' | 'list'

export default function FamilyTreePage() {
  const [people, setPeople] = useState<Person[]>([])
  const [relationships, setRelationships] = useState<Relationship[]>([])
  const [view, setView] = useState<ViewType>('graph')
  const [showAddModal, setShowAddModal] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    try {
      const [peopleRes, relsRes] = await Promise.all([
        fetch('/api/people'),
        fetch('/api/relationships')
      ])
      const peopleData = await peopleRes.json()
      const relsData = await relsRes.json()
      setPeople(peopleData)
      setRelationships(relsData)
    } catch (error) {
      console.error('Error fetching data:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="text-stone-500 dark:text-stone-400">Loading family tree...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <h1 className="text-3xl font-serif text-stone-800 dark:text-stone-100">Family Tree</h1>
        <div className="flex items-center gap-4">
          <div className="flex bg-stone-200 dark:bg-stone-700 rounded-lg p-1 flex-wrap">
            <button
              onClick={() => setView('graph')}
              className={`px-3 py-2 rounded-md transition text-sm ${
                view === 'graph' ? 'bg-white dark:bg-stone-600 shadow text-amber-700 dark:text-amber-400' : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              Graph
            </button>
            <button
              onClick={() => setView('hierarchy')}
              className={`px-3 py-2 rounded-md transition text-sm ${
                view === 'hierarchy' ? 'bg-white dark:bg-stone-600 shadow text-amber-700 dark:text-amber-400' : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              Hierarchy
            </button>
            <button
              onClick={() => setView('list')}
              className={`px-3 py-2 rounded-md transition text-sm ${
                view === 'list' ? 'bg-white dark:bg-stone-600 shadow text-amber-700 dark:text-amber-400' : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              List
            </button>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="bg-amber-600 text-white px-4 py-2 rounded-lg hover:bg-amber-700 transition"
          >
            + Add Person
          </button>
        </div>
      </div>

      {people.length === 0 ? (
        <div className="text-center py-12 bg-white dark:bg-stone-800 rounded-lg shadow">
          <p className="text-stone-600 dark:text-stone-400 mb-4">No family members yet. Add your first family member to get started!</p>
          <button
            onClick={() => setShowAddModal(true)}
            className="bg-amber-600 text-white px-6 py-2 rounded-lg hover:bg-amber-700 transition"
          >
            Add First Family Member
          </button>
        </div>
      ) : view === 'graph' ? (
        <FamilyTreeForceD3 people={people} relationships={relationships} />
      ) : view === 'hierarchy' ? (
        <FamilyTree people={people} relationships={relationships} />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {people.map((person) => (
            <Link
              key={person.id}
              href={`/person/${person.id}`}
              className="bg-white dark:bg-stone-800 p-4 rounded-lg shadow hover:shadow-md transition"
            >
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 bg-stone-200 dark:bg-stone-700 rounded-full flex items-center justify-center text-lg text-stone-600 dark:text-stone-300">
                  {person.profile_image ? (
                    <img
                      src={person.profile_image}
                      alt={person.first_name}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    person.first_name[0]
                  )}
                </div>
                <div>
                  <h3 className="font-medium text-stone-800 dark:text-stone-100">
                    {person.first_name} {person.last_name}
                  </h3>
                  {person.birth_year && (
                    <p className="text-sm text-stone-500 dark:text-stone-400">
                      b. {person.birth_year}
                      {person.death_year && ` — d. ${person.death_year}`}
                    </p>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Add Person Modal */}
      {showAddModal && (
        <AddPersonModal
          people={people}
          onClose={() => setShowAddModal(false)}
          onSuccess={() => {
            setShowAddModal(false)
            fetchData()
          }}
        />
      )}
    </div>
  )
}

function AddPersonModal({
  people,
  onClose,
  onSuccess,
}: {
  people: Person[]
  onClose: () => void
  onSuccess: () => void
}) {
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    birth_name: '',
    current_name: '',
    gender: '' as '' | 'male' | 'female' | 'other',
    birth_year: '' as string | number,
    birth_city: '',
    birth_country: '',
    is_deceased: false,
    death_year: '' as string | number,
    current_city: '',
    current_country: '',
    bio: '',
    parents: [] as number[],
    spouse: null as number | null,
  })
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    try {
      const res = await fetch('/api/people', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      })

      if (res.ok) {
        onSuccess()
      } else {
        alert('Failed to add person')
      }
    } catch {
      alert('An error occurred')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-stone-800 rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit} className="p-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-serif text-stone-800 dark:text-stone-100">Add Family Member</h2>
            <button type="button" onClick={onClose} className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200">
              ✕
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                First Name *
              </label>
              <input
                type="text"
                required
                value={formData.first_name}
                onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                Last Name
              </label>
              <input
                type="text"
                value={formData.last_name}
                onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                Name at Birth
              </label>
              <input
                type="text"
                placeholder="If different from current name"
                value={formData.birth_name}
                onChange={(e) => setFormData({ ...formData, birth_name: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                Gender
              </label>
              <select
                value={formData.gender}
                onChange={(e) => setFormData({ ...formData, gender: e.target.value as '' | 'male' | 'female' | 'other' })}
                className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              >
                <option value="">Not specified</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                Birth Year
              </label>
              <input
                type="number"
                min="1800"
                max={new Date().getFullYear()}
                placeholder="e.g. 1965"
                value={formData.birth_year}
                onChange={(e) => setFormData({ ...formData, birth_year: e.target.value ? parseInt(e.target.value) : '' })}
                className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                Birth City
              </label>
              <input
                type="text"
                value={formData.birth_city}
                onChange={(e) => setFormData({ ...formData, birth_city: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                Birth Country
              </label>
              <CountrySelect
                value={formData.birth_country}
                onChange={(value) => setFormData({ ...formData, birth_country: value })}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                Current City
              </label>
              <input
                type="text"
                value={formData.current_city}
                onChange={(e) => setFormData({ ...formData, current_city: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                Current Country
              </label>
              <CountrySelect
                value={formData.current_country}
                onChange={(value) => setFormData({ ...formData, current_country: value })}
              />
            </div>

            <div className="flex items-center">
              <input
                type="checkbox"
                id="is_deceased"
                checked={formData.is_deceased}
                onChange={(e) => setFormData({ ...formData, is_deceased: e.target.checked, death_year: e.target.checked ? formData.death_year : '' })}
                className="h-4 w-4 text-amber-600 focus:ring-amber-500 border-stone-300 rounded"
              />
              <label htmlFor="is_deceased" className="ml-2 text-sm font-medium text-stone-700 dark:text-stone-300">
                Deceased
              </label>
            </div>

            {formData.is_deceased && (
              <div>
                <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                  Death Year
                </label>
                <input
                  type="number"
                  min="1800"
                  max={new Date().getFullYear()}
                  placeholder="e.g. 2020"
                  value={formData.death_year}
                  onChange={(e) => setFormData({ ...formData, death_year: e.target.value ? parseInt(e.target.value) : '' })}
                  className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                />
              </div>
            )}

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                Parents
              </label>
              <select
                multiple
                value={formData.parents.map(String)}
                onChange={(e) => {
                  const selected = Array.from(e.target.selectedOptions, (opt) => parseInt(opt.value))
                  setFormData({ ...formData, parents: selected })
                }}
                className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent h-32"
              >
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.first_name} {p.last_name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">Hold Ctrl/Cmd to select multiple</p>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                Spouse
              </label>
              <select
                value={formData.spouse || ''}
                onChange={(e) => setFormData({ ...formData, spouse: e.target.value ? parseInt(e.target.value) : null })}
                className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              >
                <option value="">None</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.first_name} {p.last_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">
                Biography
              </label>
              <textarea
                rows={4}
                value={formData.bio}
                onChange={(e) => setFormData({ ...formData, bio: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                placeholder="Write something about this person..."
              />
            </div>
          </div>

          <div className="mt-6 flex justify-end space-x-4">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-stone-300 dark:border-stone-600 rounded-lg hover:bg-stone-50 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bg-amber-600 text-white px-4 py-2 rounded-lg hover:bg-amber-700 transition disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Add Person'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// Country select component with all countries
function CountrySelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  // Priority countries at top, then rest alphabetically
  const priorityCountries = [
    'Malta', 'United Kingdom', 'South Africa', 'France', 'Australia', 'United States'
  ]
  const otherCountries = [
    'Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola', 'Antigua and Barbuda',
    'Argentina', 'Armenia', 'Austria', 'Azerbaijan', 'Bahamas', 'Bahrain', 'Bangladesh',
    'Barbados', 'Belarus', 'Belgium', 'Belize', 'Benin', 'Bhutan', 'Bolivia',
    'Bosnia and Herzegovina', 'Botswana', 'Brazil', 'Brunei', 'Bulgaria', 'Burkina Faso',
    'Burundi', 'Cambodia', 'Cameroon', 'Canada', 'Cape Verde', 'Central African Republic',
    'Chad', 'Chile', 'China', 'Colombia', 'Comoros', 'Congo', 'Costa Rica', 'Croatia',
    'Cuba', 'Cyprus', 'Czech Republic', 'Denmark', 'Djibouti', 'Dominica',
    'Dominican Republic', 'East Timor', 'Ecuador', 'Egypt', 'El Salvador',
    'Equatorial Guinea', 'Eritrea', 'Estonia', 'Eswatini', 'Ethiopia', 'Fiji', 'Finland',
    'Gabon', 'Gambia', 'Georgia', 'Germany', 'Ghana', 'Greece', 'Grenada', 'Guatemala',
    'Guinea', 'Guinea-Bissau', 'Guyana', 'Haiti', 'Honduras', 'Hungary', 'Iceland',
    'India', 'Indonesia', 'Iran', 'Iraq', 'Ireland', 'Israel', 'Italy', 'Ivory Coast',
    'Jamaica', 'Japan', 'Jordan', 'Kazakhstan', 'Kenya', 'Kiribati', 'Kuwait',
    'Kyrgyzstan', 'Laos', 'Latvia', 'Lebanon', 'Lesotho', 'Liberia', 'Libya',
    'Liechtenstein', 'Lithuania', 'Luxembourg', 'Madagascar', 'Malawi', 'Malaysia',
    'Maldives', 'Mali', 'Marshall Islands', 'Mauritania', 'Mauritius', 'Mexico',
    'Micronesia', 'Moldova', 'Monaco', 'Mongolia', 'Montenegro', 'Morocco', 'Mozambique',
    'Myanmar', 'Namibia', 'Nauru', 'Nepal', 'Netherlands', 'New Zealand', 'Nicaragua',
    'Niger', 'Nigeria', 'North Korea', 'North Macedonia', 'Norway', 'Oman', 'Pakistan',
    'Palau', 'Palestine', 'Panama', 'Papua New Guinea', 'Paraguay', 'Peru', 'Philippines',
    'Poland', 'Portugal', 'Qatar', 'Romania', 'Russia', 'Rwanda', 'Saint Kitts and Nevis',
    'Saint Lucia', 'Saint Vincent and the Grenadines', 'Samoa', 'San Marino',
    'Sao Tome and Principe', 'Saudi Arabia', 'Senegal', 'Serbia', 'Seychelles',
    'Sierra Leone', 'Singapore', 'Slovakia', 'Slovenia', 'Solomon Islands', 'Somalia',
    'South Korea', 'South Sudan', 'Spain', 'Sri Lanka', 'Sudan', 'Suriname', 'Sweden',
    'Switzerland', 'Syria', 'Taiwan', 'Tajikistan', 'Tanzania', 'Thailand', 'Togo',
    'Tonga', 'Trinidad and Tobago', 'Tunisia', 'Turkey', 'Turkmenistan', 'Tuvalu',
    'Uganda', 'Ukraine', 'United Arab Emirates', 'Uruguay', 'Uzbekistan', 'Vanuatu',
    'Vatican City', 'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe'
  ]
  const countries = [...priorityCountries, '---', ...otherCountries]

  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100 focus:ring-2 focus:ring-amber-500 focus:border-transparent"
    >
      <option value="">Select country...</option>
      {countries.map((country) => (
        country === '---' ? (
          <option key="separator" disabled>──────────</option>
        ) : (
          <option key={country} value={country}>
            {country}
          </option>
        )
      ))}
    </select>
  )
}
