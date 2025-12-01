'use client'

import { useState } from 'react'
import Link from 'next/link'

export default function AdminPage() {
  const [downloading, setDownloading] = useState(false)

  const handleBackup = async () => {
    setDownloading(true)
    try {
      const response = await fetch('/api/admin/backup')
      if (response.ok) {
        const blob = await response.blob()
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `family-backup-${new Date().toISOString().split('T')[0]}.json`
        document.body.appendChild(a)
        a.click()
        window.URL.revokeObjectURL(url)
        a.remove()
      } else {
        alert('Failed to download backup')
      }
    } catch (error) {
      console.error('Backup error:', error)
      alert('Error downloading backup')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-serif text-stone-800 dark:text-stone-100">Admin</h1>
        <Link href="/" className="text-amber-600 hover:text-amber-700">
          Back to Home
        </Link>
      </div>

      <div className="bg-white dark:bg-stone-800 rounded-xl p-6 shadow-lg">
        <h2 className="text-xl font-semibold text-stone-800 dark:text-stone-100 mb-4">
          Database Backup
        </h2>
        <p className="text-stone-600 dark:text-stone-400 mb-4">
          Download a copy of the family database. Keep this safe - it contains all your family data.
        </p>
        <button
          onClick={handleBackup}
          disabled={downloading}
          className="bg-amber-600 hover:bg-amber-700 text-white px-6 py-3 rounded-lg font-medium transition disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {downloading ? 'Downloading...' : 'Download Database Backup'}
        </button>
      </div>

      <div className="bg-stone-100 dark:bg-stone-900 rounded-xl p-6">
        <h3 className="text-lg font-medium text-stone-700 dark:text-stone-300 mb-2">
          Quick Links
        </h3>
        <div className="space-y-2">
          <Link href="/tree" className="block text-amber-600 hover:text-amber-700">
            Family Tree
          </Link>
          <Link href="/people" className="block text-amber-600 hover:text-amber-700">
            All People
          </Link>
        </div>
      </div>
    </div>
  )
}
