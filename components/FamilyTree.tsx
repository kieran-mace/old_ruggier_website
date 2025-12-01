'use client'

import { useEffect, useRef, useState } from 'react'
import * as d3 from 'd3'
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

interface TreeNode {
  id: number
  name: string
  person: Person
  children?: TreeNode[]
  spouses?: Person[]
  x?: number
  y?: number
}

interface Props {
  people: Person[]
  relationships: Relationship[]
}

export default function FamilyTree({ people, relationships }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null)
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 })

  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: Math.max(600, window.innerHeight - 300)
        })
      }
    }

    updateDimensions()
    window.addEventListener('resize', updateDimensions)
    return () => window.removeEventListener('resize', updateDimensions)
  }, [])

  useEffect(() => {
    if (!svgRef.current || people.length === 0) return

    // Clear previous
    d3.select(svgRef.current).selectAll('*').remove()

    const svg = d3.select(svgRef.current)
    const { width, height } = dimensions

    // Create a map of people by ID
    const peopleMap = new Map(people.map(p => [p.id, p]))

    // Build parent-child relationships
    const parentChildRels = relationships.filter(r => r.relationship_type === 'parent_child')
    const spouseRels = relationships.filter(r => r.relationship_type === 'spouse' || r.relationship_type === 'ex_spouse')

    // Find children for each person
    const childrenMap = new Map<number, number[]>()
    const parentsMap = new Map<number, number[]>()

    for (const rel of parentChildRels) {
      if (!childrenMap.has(rel.person1_id)) {
        childrenMap.set(rel.person1_id, [])
      }
      childrenMap.get(rel.person1_id)!.push(rel.person2_id)

      if (!parentsMap.has(rel.person2_id)) {
        parentsMap.set(rel.person2_id, [])
      }
      parentsMap.get(rel.person2_id)!.push(rel.person1_id)
    }

    // Find spouses
    const spousesMap = new Map<number, number[]>()
    for (const rel of spouseRels) {
      if (!spousesMap.has(rel.person1_id)) {
        spousesMap.set(rel.person1_id, [])
      }
      spousesMap.get(rel.person1_id)!.push(rel.person2_id)

      if (!spousesMap.has(rel.person2_id)) {
        spousesMap.set(rel.person2_id, [])
      }
      spousesMap.get(rel.person2_id)!.push(rel.person1_id)
    }

    // Find root nodes (people with no parents)
    const rootIds = people
      .filter(p => !parentsMap.has(p.id) || parentsMap.get(p.id)!.length === 0)
      .map(p => p.id)

    // Track who is included as a spouse (to avoid duplicates)
    // A person is a spouse-only if they have no parents but their spouse does
    const includedAsSpouse = new Set<number>()

    for (const [personId, spouseIds] of spousesMap.entries()) {
      const hasParents = parentsMap.has(personId) && parentsMap.get(personId)!.length > 0

      for (const spouseId of spouseIds) {
        const spouseHasParents = parentsMap.has(spouseId) && parentsMap.get(spouseId)!.length > 0

        // If this person has no parents but their spouse does, this person should be shown as spouse
        if (!hasParents && spouseHasParents) {
          includedAsSpouse.add(personId)
        }
      }
    }

    // Handle founding couple case: when two roots are spouses of each other,
    // mark one as spouse-only (prefer keeping female as tree root since children go under mother)
    for (const rootId of rootIds) {
      if (includedAsSpouse.has(rootId)) continue

      const spouseIds = spousesMap.get(rootId) || []
      for (const spouseId of spouseIds) {
        // If spouse is also a root and not already marked
        if (rootIds.includes(spouseId) && !includedAsSpouse.has(spouseId) && !includedAsSpouse.has(rootId)) {
          const person = peopleMap.get(rootId)
          const spouse = peopleMap.get(spouseId)

          // Mark the male as spouse-only (keep female as root since children go under mother)
          if (person?.gender === 'male' && spouse?.gender === 'female') {
            includedAsSpouse.add(rootId)
          } else if (person?.gender === 'female' && spouse?.gender === 'male') {
            includedAsSpouse.add(spouseId)
          } else {
            // If genders are same or unknown, mark the one with higher ID
            includedAsSpouse.add(Math.max(rootId, spouseId))
          }
        }
      }
    }

    // For each child, determine the "primary" parent (prefer mother, but must be in main tree)
    // This parent will have the child in their tree; the other parent shows as spouse
    const primaryParentMap = new Map<number, number>() // childId -> primaryParentId

    for (const [childId, parentIds] of parentsMap.entries()) {
      if (parentIds.length === 0) continue

      // Filter out parents who are "spouse only" - their children should go to their spouse
      let eligibleParents = parentIds.filter(pid => !includedAsSpouse.has(pid))

      // If all parents are spouse-only, try to find a spouse of any parent who is in the main tree
      if (eligibleParents.length === 0) {
        for (const parentId of parentIds) {
          const parentSpouses = spousesMap.get(parentId) || []
          for (const spouseId of parentSpouses) {
            if (!includedAsSpouse.has(spouseId)) {
              eligibleParents.push(spouseId)
            }
          }
        }
      }

      // If still no eligible parents, fall back to original parents
      if (eligibleParents.length === 0) {
        eligibleParents = parentIds
      }

      // Find the mother (female parent) if available among eligible parents
      let primaryParent = eligibleParents[0]
      for (const parentId of eligibleParents) {
        const parent = peopleMap.get(parentId)
        if (parent?.gender === 'female') {
          primaryParent = parentId
          break
        }
      }
      primaryParentMap.set(childId, primaryParent)
    }

    // Build a map of who should have children in their tree
    // Only the primary parent gets the children
    const primaryChildrenMap = new Map<number, number[]>()
    for (const [childId, primaryParentId] of primaryParentMap.entries()) {
      const children = primaryChildrenMap.get(primaryParentId) || []
      children.push(childId)
      primaryChildrenMap.set(primaryParentId, children)
    }

    // Build tree structure
    const visited = new Set<number>()

    function buildTree(personId: number): TreeNode | null {
      if (visited.has(personId)) return null
      visited.add(personId)

      const person = peopleMap.get(personId)
      if (!person) return null

      // Use primaryChildrenMap - only include children where this person is the primary parent
      const childIds = primaryChildrenMap.get(personId) || []
      const children: TreeNode[] = []

      const uniqueChildIds = [...new Set(childIds)]
      for (const childId of uniqueChildIds) {
        const childNode = buildTree(childId)
        if (childNode) {
          children.push(childNode)
        }
      }

      const spouseIds = spousesMap.get(personId) || []
      const spouses = spouseIds.map(id => peopleMap.get(id)).filter(Boolean) as Person[]

      return {
        id: personId,
        name: `${person.first_name} ${person.last_name || ''}`.trim(),
        person,
        children: children.length > 0 ? children : undefined,
        spouses: spouses.length > 0 ? spouses : undefined
      }
    }

    // Build forest from roots, excluding people who should only appear as spouses
    const trees: TreeNode[] = []
    for (const rootId of rootIds) {
      // Skip if this person should only appear as a spouse
      if (includedAsSpouse.has(rootId)) continue

      const tree = buildTree(rootId)
      if (tree) {
        trees.push(tree)
      }
    }

    // Add orphaned people (but not those already visited or included as spouses)
    for (const person of people) {
      if (!visited.has(person.id) && !includedAsSpouse.has(person.id)) {
        visited.add(person.id)
        trees.push({
          id: person.id,
          name: `${person.first_name} ${person.last_name || ''}`.trim(),
          person,
          children: undefined,
          spouses: spousesMap.get(person.id)?.map(id => peopleMap.get(id)).filter(Boolean) as Person[] | undefined
        })
      }
    }

    // Virtual root
    const virtualRoot: TreeNode = {
      id: -1,
      name: '',
      person: {} as Person,
      children: trees
    }

    // Create hierarchy
    const root = d3.hierarchy(virtualRoot)

    // HORIZONTAL tree layout (left to right)
    const treeLayout = d3.tree<TreeNode>()
      .nodeSize([100, 220]) // [vertical spacing, horizontal spacing]
      .separation((a, b) => {
        const aSpouses = a.data.spouses?.length || 0
        const bSpouses = b.data.spouses?.length || 0
        return 1.2 + (aSpouses + bSpouses) * 0.4
      })

    treeLayout(root)

    // Swap x and y for horizontal layout
    root.descendants().forEach(d => {
      const temp = d.x
      d.x = d.y ?? 0
      d.y = temp ?? 0
    })

    // Calculate bounds
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    root.descendants().forEach(d => {
      if (d.data.id !== -1) {
        minX = Math.min(minX, d.x!)
        maxX = Math.max(maxX, d.x!)
        minY = Math.min(minY, d.y!)
        maxY = Math.max(maxY, d.y!)
      }
    })

    const treeWidth = maxX - minX + 400
    const treeHeight = maxY - minY + 200

    // Zoom behavior
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 3])
      .on('zoom', (event) => {
        g.attr('transform', event.transform)
      })

    svg.call(zoom)

    // Initial transform - more zoomed in
    const initialScale = Math.min(width / treeWidth, height / treeHeight, 1) * 1.5
    const initialX = 80
    const initialY = height / 2 - (minY + maxY) / 2 * initialScale

    const g = svg.append('g')
      .attr('transform', `translate(${initialX},${initialY}) scale(${initialScale})`)

    // Draw horizontal links
    const links = root.links().filter(d => d.source.data.id !== -1)

    g.selectAll('.link')
      .data(links)
      .enter()
      .append('path')
      .attr('class', 'link')
      .attr('fill', 'none')
      .attr('stroke', '#a8a29e')
      .attr('stroke-width', 2)
      .attr('d', d => {
        const sx = d.source.x ?? 0
        const sy = d.source.y ?? 0
        const tx = d.target.x ?? 0
        const ty = d.target.y ?? 0
        // Horizontal bezier curve
        return `M${sx + 80},${sy}
                C${(sx + tx) / 2 + 40},${sy}
                 ${(sx + tx) / 2 + 40},${ty}
                 ${tx - 80},${ty}`
      })

    // Draw nodes
    const nodes = root.descendants().filter(d => d.data.id !== -1)

    const nodeGroup = g.selectAll('.node')
      .data(nodes)
      .enter()
      .append('g')
      .attr('class', 'node')
      .attr('transform', d => `translate(${d.x},${d.y})`)
      .style('cursor', 'pointer')
      .on('click', (_, d) => {
        setSelectedPerson(d.data.person)
      })

    // Node card background
    nodeGroup.append('rect')
      .attr('x', -80)
      .attr('y', -32)
      .attr('width', 160)
      .attr('height', 64)
      .attr('rx', 10)
      .attr('fill', '#fafaf9')
      .attr('stroke', '#d6d3d1')
      .attr('stroke-width', 2)

    // Profile circle background (gender-colored)
    nodeGroup.append('circle')
      .attr('cx', -50)
      .attr('cy', 0)
      .attr('r', 22)
      .attr('fill', d => {
        const gender = d.data.person.gender
        if (gender === 'male') return '#dbeafe'  // blue-100
        if (gender === 'female') return '#fce7f3' // pink-100
        return '#f5f5f4' // neutral
      })
      .attr('stroke', d => {
        const gender = d.data.person.gender
        if (gender === 'male') return '#3b82f6'  // blue-500
        if (gender === 'female') return '#ec4899' // pink-500
        return '#a8a29e' // neutral
      })
      .attr('stroke-width', 1.5)

    // Profile initial
    nodeGroup.append('text')
      .attr('x', -50)
      .attr('y', 6)
      .attr('text-anchor', 'middle')
      .attr('font-size', '16px')
      .attr('font-weight', '500')
      .attr('fill', d => {
        const gender = d.data.person.gender
        if (gender === 'male') return '#1e40af'  // blue-800
        if (gender === 'female') return '#9d174d' // pink-800
        return '#57534e'
      })
      .text(d => d.data.person.first_name[0])

    // Generation badge
    nodeGroup.append('rect')
      .attr('x', 50)
      .attr('y', -32)
      .attr('width', 28)
      .attr('height', 16)
      .attr('rx', 8)
      .attr('fill', '#d97706')
      .attr('opacity', d => d.data.person.generation ? 1 : 0)

    nodeGroup.append('text')
      .attr('x', 64)
      .attr('y', -20)
      .attr('text-anchor', 'middle')
      .attr('font-size', '9px')
      .attr('font-weight', '600')
      .attr('fill', 'white')
      .text(d => d.data.person.generation ? `G${d.data.person.generation}` : '')

    // First name
    nodeGroup.append('text')
      .attr('x', -18)
      .attr('y', -6)
      .attr('font-size', '13px')
      .attr('font-weight', '600')
      .attr('fill', '#1c1917')
      .text(d => d.data.person.first_name)

    // Last name
    nodeGroup.append('text')
      .attr('x', -18)
      .attr('y', 10)
      .attr('font-size', '12px')
      .attr('fill', '#57534e')
      .text(d => d.data.person.last_name || '')

    // Birth year
    nodeGroup.append('text')
      .attr('x', -18)
      .attr('y', 24)
      .attr('font-size', '10px')
      .attr('fill', '#a8a29e')
      .text(d => {
        if (d.data.person.birth_year) {
          return `b. ${d.data.person.birth_year}`
        }
        return ''
      })

    // Draw spouse/partner connections (below the main person)
    nodes.forEach(node => {
      if (node.data.spouses && node.data.spouses.length > 0) {
        node.data.spouses.forEach((spouse, i) => {
          const spouseX = node.x!
          const spouseY = node.y! + 90 + i * 80

          // Marriage/partner connection line (solid vertical line)
          g.append('path')
            .attr('d', `M${node.x},${node.y! + 32} L${node.x},${spouseY - 32}`)
            .attr('stroke', '#a8a29e')
            .attr('stroke-width', 2)

          // Spouse node
          const spouseGroup = g.append('g')
            .attr('transform', `translate(${spouseX},${spouseY})`)
            .style('cursor', 'pointer')
            .on('click', () => setSelectedPerson(spouse))

          spouseGroup.append('rect')
            .attr('x', -80)
            .attr('y', -32)
            .attr('width', 160)
            .attr('height', 64)
            .attr('rx', 10)
            .attr('fill', '#fafaf9')
            .attr('stroke', '#d6d3d1')
            .attr('stroke-width', 2)

          // Gender-colored circle for spouse
          const spouseGender = spouse.gender
          spouseGroup.append('circle')
            .attr('cx', -50)
            .attr('cy', 0)
            .attr('r', 22)
            .attr('fill', spouseGender === 'male' ? '#dbeafe' : spouseGender === 'female' ? '#fce7f3' : '#f5f5f4')
            .attr('stroke', spouseGender === 'male' ? '#3b82f6' : spouseGender === 'female' ? '#ec4899' : '#a8a29e')
            .attr('stroke-width', 1.5)

          spouseGroup.append('text')
            .attr('x', -50)
            .attr('y', 6)
            .attr('text-anchor', 'middle')
            .attr('font-size', '16px')
            .attr('font-weight', '500')
            .attr('fill', spouseGender === 'male' ? '#1e40af' : spouseGender === 'female' ? '#9d174d' : '#57534e')
            .text(spouse.first_name[0])

          // Generation badge for spouse
          if (spouse.generation) {
            spouseGroup.append('rect')
              .attr('x', 50)
              .attr('y', -32)
              .attr('width', 28)
              .attr('height', 16)
              .attr('rx', 8)
              .attr('fill', '#d97706')

            spouseGroup.append('text')
              .attr('x', 64)
              .attr('y', -20)
              .attr('text-anchor', 'middle')
              .attr('font-size', '9px')
              .attr('font-weight', '600')
              .attr('fill', 'white')
              .text(`G${spouse.generation}`)
          }

          spouseGroup.append('text')
            .attr('x', -18)
            .attr('y', -6)
            .attr('font-size', '13px')
            .attr('font-weight', '600')
            .attr('fill', '#1c1917')
            .text(spouse.first_name)

          spouseGroup.append('text')
            .attr('x', -18)
            .attr('y', 10)
            .attr('font-size', '12px')
            .attr('fill', '#57534e')
            .text(spouse.last_name || '')
        })
      }
    })

  }, [people, relationships, dimensions])

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="mb-4 text-sm text-stone-500 dark:text-stone-400">
        Drag to pan, scroll to zoom. Click on a person to view details.
      </div>
      <svg
        ref={svgRef}
        width={dimensions.width}
        height={dimensions.height}
        className="border border-stone-200 dark:border-stone-700 rounded-xl bg-white dark:bg-stone-800"
      />

      {/* Person Quick View Modal */}
      {selectedPerson && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-stone-800 rounded-xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="text-xl font-semibold text-stone-800 dark:text-stone-100">
                  {selectedPerson.first_name} {selectedPerson.last_name}
                </h2>
                {selectedPerson.birth_year && (
                  <p className="text-sm text-stone-500 dark:text-stone-400">
                    b. {selectedPerson.birth_year}
                    {selectedPerson.death_year && ` — d. ${selectedPerson.death_year}`}
                  </p>
                )}
              </div>
              <button
                onClick={() => setSelectedPerson(null)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 text-xl"
              >
                ✕
              </button>
            </div>
            <div className="flex space-x-3">
              <Link
                href={`/person/${selectedPerson.id}`}
                className="flex-1 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2.5 rounded-lg text-center font-medium transition"
              >
                View Profile
              </Link>
              <button
                onClick={() => setSelectedPerson(null)}
                className="px-4 py-2.5 border border-stone-300 dark:border-stone-600 rounded-lg hover:bg-stone-50 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
