'use client'

import { useState, useEffect, use, useCallback, useRef } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

interface Person {
  id: number
  first_name: string
  last_name: string | null
  birth_name: string | null
  current_name: string | null
  gender: 'male' | 'female' | 'other' | null
  birth_year: number | null
  birth_city: string | null
  birth_country: string | null
  is_deceased: boolean | null
  death_year: number | null
  current_city: string | null
  current_country: string | null
  bio: string | null
  profile_image: string | null
  relationship_id?: number
}

interface PersonWithRelations extends Person {
  spouses: Person[]
  exSpouses: Person[]
  children: Person[]
  parents: Person[]
  generation: number
}

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export default function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const router = useRouter()
  const [person, setPerson] = useState<PersonWithRelations | null>(null)
  const [allPeople, setAllPeople] = useState<Person[]>([])
  const [formData, setFormData] = useState<Partial<Person>>({})
  const [loading, setLoading] = useState(true)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [editingRelationships, setEditingRelationships] = useState(false)
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const statusTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    fetchPerson()
    fetchAllPeople()
  }, [id])

  const fetchPerson = async () => {
    try {
      const res = await fetch(`/api/people/${id}`)
      if (res.ok) {
        const data = await res.json()
        setPerson(data)
        setFormData(data)
      }
    } catch (error) {
      console.error('Error fetching person:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchAllPeople = async () => {
    try {
      const res = await fetch('/api/people')
      if (res.ok) {
        setAllPeople(await res.json())
      }
    } catch (error) {
      console.error('Error fetching people:', error)
    }
  }

  // Auto-save with debounce
  const saveData = useCallback(async (dataToSave: Partial<Person>) => {
    setSaveStatus('saving')
    try {
      const res = await fetch(`/api/people/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dataToSave),
      })

      if (res.ok) {
        const updated = await res.json()
        setPerson(prev => prev ? { ...prev, ...updated } : null)
        setSaveStatus('saved')
        // Clear "saved" status after 2 seconds
        if (statusTimeoutRef.current) clearTimeout(statusTimeoutRef.current)
        statusTimeoutRef.current = setTimeout(() => setSaveStatus('idle'), 2000)
      } else {
        setSaveStatus('error')
      }
    } catch {
      setSaveStatus('error')
    }
  }, [id])

  // Update form data and trigger auto-save
  const updateField = useCallback((field: string, value: unknown) => {
    setFormData(prev => {
      const newData = { ...prev, [field]: value }

      // Debounce the save
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
      saveTimeoutRef.current = setTimeout(() => saveData(newData), 800)

      return newData
    })
  }, [saveData])

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
      if (statusTimeoutRef.current) clearTimeout(statusTimeoutRef.current)
    }
  }, [])

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this person? This will also remove all their relationships.')) {
      return
    }

    try {
      const res = await fetch(`/api/people/${id}`, { method: 'DELETE' })
      if (res.ok) {
        router.push('/tree')
      } else {
        alert('Failed to delete person')
      }
    } catch {
      alert('An error occurred')
    }
  }

  const addRelationship = async (otherPersonId: number, type: 'spouse' | 'ex_spouse' | 'parent_child', asParent: boolean) => {
    try {
      const res = await fetch('/api/relationships', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          person1_id: asParent ? otherPersonId : parseInt(id),
          person2_id: asParent ? parseInt(id) : otherPersonId,
          relationship_type: type,
        }),
      })
      if (res.ok) {
        await fetchPerson()
      }
    } catch {
      alert('Failed to add relationship')
    }
  }

  const removeRelationship = async (relationshipId: number) => {
    try {
      const res = await fetch(`/api/relationships?id=${relationshipId}`, { method: 'DELETE' })
      if (res.ok) {
        await fetchPerson()
      }
    } catch {
      alert('Failed to remove relationship')
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="text-stone-500 dark:text-stone-400">Loading...</div>
      </div>
    )
  }

  if (!person) {
    return (
      <div className="text-center py-12">
        <h1 className="text-2xl text-stone-600 dark:text-stone-400">Person not found</h1>
        <Link href="/tree" className="text-amber-700 dark:text-amber-500 hover:underline mt-4 inline-block">
          ← Back to Family Tree
        </Link>
      </div>
    )
  }

  const formatLocation = (city: string | null, country: string | null) => {
    if (city && country) return `${city}, ${country}`
    return city || country || null
  }

  return (
    <div className="max-w-4xl mx-auto">
      <Link href="/tree" className="text-amber-700 dark:text-amber-500 hover:underline mb-6 inline-block">
        ← Back to Family Tree
      </Link>

      <div className="bg-white dark:bg-stone-800 rounded-xl shadow-lg overflow-hidden">
        {/* Header */}
        <div className="bg-stone-800 dark:bg-stone-900 text-white p-6">
          <div className="flex justify-between items-start">
            <div className="flex items-center space-x-6">
              <div className="w-20 h-20 bg-stone-700 rounded-full flex items-center justify-center text-3xl font-serif">
                {person.profile_image ? (
                  <img
                    src={person.profile_image}
                    alt={person.first_name}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  <span className="text-amber-200">{person.first_name[0]}</span>
                )}
              </div>
              <div>
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-serif text-amber-100">
                    {person.first_name} {person.last_name}
                  </h1>
                  <span className="px-2 py-0.5 bg-amber-600/30 text-amber-200 text-xs rounded-full">
                    Gen {person.generation}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-stone-400 text-sm">
                  {person.gender && (
                    <span>{person.gender === 'male' ? '♂' : person.gender === 'female' ? '♀' : '⚧'}</span>
                  )}
                  {person.birth_name && (
                    <span>Born: {person.birth_name}</span>
                  )}
                </div>
                {person.birth_year && (
                  <p className="text-stone-400 mt-1">
                    b. {person.birth_year}
                    {person.death_year && ` — d. ${person.death_year}`}
                  </p>
                )}
                {formatLocation(person.current_city, person.current_country) && (
                  <p className="text-stone-400 text-sm mt-1">
                    📍 {formatLocation(person.current_city, person.current_country)}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center space-x-3">
              {/* Save status indicator */}
              <div className="text-sm">
                {saveStatus === 'saving' && (
                  <span className="text-amber-300 flex items-center gap-1">
                    <span className="animate-pulse">●</span> Saving...
                  </span>
                )}
                {saveStatus === 'saved' && (
                  <span className="text-green-400">✓ Saved</span>
                )}
                {saveStatus === 'error' && (
                  <span className="text-red-400">✕ Error saving</span>
                )}
              </div>
              <button
                onClick={handleDelete}
                className="px-3 py-1.5 text-sm bg-red-600/80 rounded-lg hover:bg-red-600 transition"
              >
                Delete
              </button>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-8">
          {/* Inline Editable Person Info */}
          <InlineEditForm formData={formData} updateField={updateField} />

          {/* Family Relationships */}
          <div>
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-medium text-stone-800 dark:text-stone-200">Family</h2>
              <button
                onClick={() => setEditingRelationships(!editingRelationships)}
                className="text-sm text-amber-700 dark:text-amber-500 hover:underline"
              >
                {editingRelationships ? 'Done' : 'Edit Relationships'}
              </button>
            </div>

            <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {/* Parents */}
                  <div>
                    <h3 className="text-sm font-medium text-stone-500 dark:text-stone-400 mb-2">Parents</h3>
                    {person.parents.length > 0 ? (
                      <ul className="space-y-2">
                        {person.parents.map((parent) => (
                          <li key={parent.id} className="flex items-center justify-between">
                            <Link
                              href={`/person/${parent.id}`}
                              className="text-stone-700 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-500"
                            >
                              {parent.first_name} {parent.last_name}
                            </Link>
                            {editingRelationships && (
                              <button
                                onClick={() => removeRelationship(parent.relationship_id!)}
                                className="text-red-500 text-sm hover:text-red-700"
                              >
                                ✕
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-stone-400 text-sm">None listed</p>
                    )}
                    {editingRelationships && (
                      <AddRelationshipSelect
                        people={allPeople.filter(p => p.id !== parseInt(id) && !person.parents.some(par => par.id === p.id))}
                        onAdd={(personId) => addRelationship(personId, 'parent_child', true)}
                        placeholder="Add parent..."
                      />
                    )}
                  </div>

                  {/* Spouses */}
                  <div>
                    <h3 className="text-sm font-medium text-stone-500 dark:text-stone-400 mb-2">Spouse(s)</h3>
                    {person.spouses.length > 0 ? (
                      <ul className="space-y-2">
                        {person.spouses.map((spouse) => (
                          <li key={spouse.id} className="flex items-center justify-between">
                            <Link
                              href={`/person/${spouse.id}`}
                              className="text-stone-700 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-500"
                            >
                              {spouse.first_name} {spouse.last_name}
                            </Link>
                            {editingRelationships && (
                              <button
                                onClick={() => removeRelationship(spouse.relationship_id!)}
                                className="text-red-500 text-sm hover:text-red-700"
                              >
                                ✕
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-stone-400 text-sm">None listed</p>
                    )}
                    {editingRelationships && (
                      <AddRelationshipSelect
                        people={allPeople.filter(p => p.id !== parseInt(id) && !person.spouses.some(sp => sp.id === p.id) && !person.exSpouses?.some(ex => ex.id === p.id))}
                        onAdd={(personId) => addRelationship(personId, 'spouse', false)}
                        placeholder="Add spouse..."
                      />
                    )}
                  </div>

                  {/* Ex-Spouses */}
                  <div>
                    <h3 className="text-sm font-medium text-stone-500 dark:text-stone-400 mb-2">Ex-Spouse(s)</h3>
                    {person.exSpouses && person.exSpouses.length > 0 ? (
                      <ul className="space-y-2">
                        {person.exSpouses.map((exSpouse) => (
                          <li key={exSpouse.id} className="flex items-center justify-between">
                            <Link
                              href={`/person/${exSpouse.id}`}
                              className="text-stone-700 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-500"
                            >
                              {exSpouse.first_name} {exSpouse.last_name}
                            </Link>
                            {editingRelationships && (
                              <button
                                onClick={() => removeRelationship(exSpouse.relationship_id!)}
                                className="text-red-500 text-sm hover:text-red-700"
                              >
                                ✕
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-stone-400 text-sm">None listed</p>
                    )}
                    {editingRelationships && (
                      <AddRelationshipSelect
                        people={allPeople.filter(p => p.id !== parseInt(id) && !person.spouses.some(sp => sp.id === p.id) && !person.exSpouses?.some(ex => ex.id === p.id))}
                        onAdd={(personId) => addRelationship(personId, 'ex_spouse', false)}
                        placeholder="Add ex-spouse..."
                      />
                    )}
                  </div>

                  {/* Children */}
                  <div>
                    <h3 className="text-sm font-medium text-stone-500 dark:text-stone-400 mb-2">Children</h3>
                    {person.children.length > 0 ? (
                      <ul className="space-y-2">
                        {person.children.map((child) => (
                          <li key={child.id} className="flex items-center justify-between">
                            <Link
                              href={`/person/${child.id}`}
                              className="text-stone-700 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-500"
                            >
                              {child.first_name} {child.last_name}
                            </Link>
                            {editingRelationships && (
                              <button
                                onClick={() => removeRelationship(child.relationship_id!)}
                                className="text-red-500 text-sm hover:text-red-700"
                              >
                                ✕
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-stone-400 text-sm">None listed</p>
                    )}
                    {editingRelationships && (
                      <AddRelationshipSelect
                        people={allPeople.filter(p => p.id !== parseInt(id) && !person.children.some(ch => ch.id === p.id))}
                        onAdd={(personId) => addRelationship(personId, 'parent_child', false)}
                        placeholder="Add child..."
                      />
                    )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function InlineEditForm({
  formData,
  updateField,
}: {
  formData: Partial<Person>
  updateField: (field: string, value: unknown) => void
}) {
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
    <div className="space-y-6">
      <h2 className="text-lg font-medium text-stone-800 dark:text-stone-200">Personal Information</h2>
      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">First Name</label>
          <input
            type="text"
            value={formData.first_name || ''}
            onChange={(e) => updateField('first_name', e.target.value)}
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Last Name</label>
          <input
            type="text"
            value={formData.last_name || ''}
            onChange={(e) => updateField('last_name', e.target.value)}
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Name at Birth</label>
          <input
            type="text"
            value={formData.birth_name || ''}
            onChange={(e) => updateField('birth_name', e.target.value)}
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Gender</label>
          <select
            value={formData.gender || ''}
            onChange={(e) => updateField('gender', e.target.value || null)}
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
          >
            <option value="">Not specified</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Birth Year</label>
          <input
            type="number"
            min="1800"
            max={new Date().getFullYear()}
            placeholder="e.g. 1965"
            value={formData.birth_year || ''}
            onChange={(e) => updateField('birth_year', e.target.value ? parseInt(e.target.value) : null)}
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Birth City</label>
          <input
            type="text"
            value={formData.birth_city || ''}
            onChange={(e) => updateField('birth_city', e.target.value)}
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Birth Country</label>
          <select
            value={formData.birth_country || ''}
            onChange={(e) => updateField('birth_country', e.target.value)}
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
          >
            <option value="">Select...</option>
            {countries.map(c => c === '---' ? (
              <option key="separator1" disabled>──────────</option>
            ) : (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Current City</label>
          <input
            type="text"
            value={formData.current_city || ''}
            onChange={(e) => updateField('current_city', e.target.value)}
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Current Country</label>
          <select
            value={formData.current_country || ''}
            onChange={(e) => updateField('current_country', e.target.value)}
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
          >
            <option value="">Select...</option>
            {countries.map(c => c === '---' ? (
              <option key="separator2" disabled>──────────</option>
            ) : (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center pt-6">
          <input
            type="checkbox"
            id="edit_is_deceased"
            checked={!!formData.is_deceased}
            onChange={(e) => {
              updateField('is_deceased', e.target.checked)
              if (!e.target.checked) {
                updateField('death_year', null)
              }
            }}
            className="h-4 w-4 text-amber-600 focus:ring-amber-500 border-stone-300 rounded"
          />
          <label htmlFor="edit_is_deceased" className="ml-2 text-sm font-medium text-stone-700 dark:text-stone-300">
            Deceased
          </label>
        </div>
        {formData.is_deceased && (
          <div>
            <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Death Year</label>
            <input
              type="number"
              min="1800"
              max={new Date().getFullYear()}
              placeholder="e.g. 2020"
              value={formData.death_year || ''}
              onChange={(e) => updateField('death_year', e.target.value ? parseInt(e.target.value) : null)}
              className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
            />
          </div>
        )}
      </div>
      <div>
        <label className="block text-sm font-medium text-stone-700 dark:text-stone-300 mb-1">Biography</label>
        <textarea
          rows={4}
          value={formData.bio || ''}
          onChange={(e) => updateField('bio', e.target.value)}
          className="w-full px-3 py-2 border border-stone-300 dark:border-stone-600 rounded-lg bg-white dark:bg-stone-700 text-stone-900 dark:text-stone-100"
          placeholder="Write a short biography..."
        />
      </div>
    </div>
  )
}

function AddRelationshipSelect({
  people,
  onAdd,
  placeholder,
}: {
  people: Person[]
  onAdd: (personId: number) => void
  placeholder: string
}) {
  const [value, setValue] = useState('')

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const personId = parseInt(e.target.value)
    if (personId) {
      onAdd(personId)
      setValue('')
    }
  }

  return (
    <select
      value={value}
      onChange={handleChange}
      className="mt-2 w-full px-2 py-1 text-sm border border-stone-300 dark:border-stone-600 rounded bg-white dark:bg-stone-700 text-stone-700 dark:text-stone-300"
    >
      <option value="">{placeholder}</option>
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.first_name} {p.last_name}
        </option>
      ))}
    </select>
  )
}
