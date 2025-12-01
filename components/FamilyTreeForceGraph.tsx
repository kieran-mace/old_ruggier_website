'use client'

import { useRef, useState, useCallback, useEffect, useMemo } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import * as d3 from 'd3'

// Dynamic import to avoid SSR issues - use 2D-only package
const ForceGraph2D = dynamic(() => import('react-force-graph-2d'), {
  ssr: false,
  loading: () => <div className="h-[600px] flex items-center justify-center bg-stone-900 rounded-xl">Loading graph...</div>
})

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

interface GraphNode {
  id: number
  name: string
  person: Person
  val: number
}

interface GraphLink {
  source: number
  target: number
  type: 'spouse' | 'ex_spouse' | 'parent_child'
}

interface Props {
  people: Person[]
  relationships: Relationship[]
}

// Radial distance per generation (pixels from center)
const RADIUS_PER_GENERATION = 200

export default function FamilyTreeForceGraph({ people, relationships }: Props) {
  const graphRef = useRef<any>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null)
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 })

  // Find max generation for legend
  const maxGeneration = useMemo(() => {
    return Math.max(...people.map(p => p.generation || 1), 1)
  }, [people])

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

  // Apply radial force based on generation
  useEffect(() => {
    if (!graphRef.current) return

    const fg = graphRef.current

    // Custom radial force that pulls nodes toward a radius based on generation
    // G1 = center (radius 0), G2 = 1 * RADIUS, G3 = 2 * RADIUS, etc.
    const radialForce = d3.forceRadial<any>(
      (node: any) => {
        const gen = node.person?.generation || 1
        return (gen - 1) * RADIUS_PER_GENERATION
      },
      0, // center x
      0  // center y
    ).strength(0.6)

    fg.d3Force('radial', radialForce)

    // Remove center force so radial can work
    fg.d3Force('center', null)

    // Stronger charge to separate clusters
    fg.d3Force('charge', d3.forceManyBody().strength(-300).distanceMax(400))

    // Stronger collision to prevent overlap
    fg.d3Force('collision', d3.forceCollide().radius(55).strength(0.8))

    // Adjust link force for better clustering
    fg.d3Force('link')
      ?.distance((link: any) => {
        if (link.type === 'spouse' || link.type === 'ex_spouse') return 80
        return 120
      })
      ?.strength((link: any) => {
        if (link.type === 'spouse') return 1.0
        if (link.type === 'ex_spouse') return 0.5
        return 0.4
      })

    // Reheat simulation
    fg.d3ReheatSimulation()
  }, [graphRef.current, people])

  // Staged loading state
  const [activeMaxGen, setActiveMaxGen] = useState(2)

  // Track node positions across generations
  const nodePositions = useRef(new Map<number, { x: number; y: number }>())

  // Reset and start staged loading when people change
  useEffect(() => {
    // Clear cached positions when data changes
    nodePositions.current.clear()
    setActiveMaxGen(2)
    const timer = setInterval(() => {
      setActiveMaxGen(prev => {
        if (prev >= maxGeneration) {
          clearInterval(timer)
          return prev
        }
        return prev + 1
      })
    }, 1500)
    return () => clearInterval(timer)
  }, [people, maxGeneration])

  // Build parent-child map for positioning children near parents
  const childToParents = useMemo(() => {
    const map = new Map<number, number[]>()
    for (const rel of relationships) {
      if (rel.relationship_type === 'parent_child') {
        // person1 is parent, person2 is child
        const parents = map.get(rel.person2_id) || []
        parents.push(rel.person1_id)
        map.set(rel.person2_id, parents)
      }
    }
    return map
  }, [relationships])

  // Build graph data with staged generations
  const graphData = useMemo(() => {
    // First, position all people by generation, using parent positions
    const positionedPeople = people
      .filter(p => (p.generation || 1) <= activeMaxGen)
      .sort((a, b) => (a.generation || 1) - (b.generation || 1))

    const activeNodes = positionedPeople.map(p => {
      const gen = p.generation || 1
      const radius = (gen - 1) * RADIUS_PER_GENERATION

      // Check if we already have a position for this node
      if (nodePositions.current.has(p.id)) {
        const pos = nodePositions.current.get(p.id)!
        return {
          id: p.id,
          name: `${p.first_name} ${p.last_name || ''}`.trim(),
          person: p,
          val: 1,
          x: pos.x,
          y: pos.y
        }
      }

      // Find parent positions
      const parentIds = childToParents.get(p.id) || []
      const parentPositions = parentIds
        .map(id => nodePositions.current.get(id))
        .filter(Boolean) as { x: number; y: number }[]

      let x: number, y: number

      if (parentPositions.length > 0) {
        // Position at same angle as parents but on correct ring
        const avgX = parentPositions.reduce((sum, p) => sum + p.x, 0) / parentPositions.length
        const avgY = parentPositions.reduce((sum, p) => sum + p.y, 0) / parentPositions.length
        const angle = Math.atan2(avgY, avgX) + (Math.random() - 0.5) * 0.3
        x = Math.cos(angle) * radius
        y = Math.sin(angle) * radius
      } else if (gen === 1) {
        // G1 nodes near center
        const angle = Math.random() * 2 * Math.PI
        x = Math.cos(angle) * 20
        y = Math.sin(angle) * 20
      } else {
        // Fallback: spread around ring
        const angle = Math.random() * 2 * Math.PI
        x = Math.cos(angle) * radius
        y = Math.sin(angle) * radius
      }

      // Store position for children to use
      nodePositions.current.set(p.id, { x, y })

      return {
        id: p.id,
        name: `${p.first_name} ${p.last_name || ''}`.trim(),
        person: p,
        val: 1,
        x,
        y
      }
    }) as GraphNode[]

    const activeNodeIds = new Set(activeNodes.map(n => n.id))

    const activeLinks = relationships
      .filter(r => activeNodeIds.has(r.person1_id) && activeNodeIds.has(r.person2_id))
      .map(r => ({
        source: r.person1_id,
        target: r.person2_id,
        type: r.relationship_type
      })) as GraphLink[]

    return { nodes: activeNodes, links: activeLinks }
  }, [people, relationships, activeMaxGen, childToParents])

  const handleNodeClick = useCallback((node: any) => {
    setSelectedPerson(node.person)
  }, [])

  const nodeCanvasObject = useCallback((node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
    const person = node.person as Person
    const label = person.first_name
    const fontSize = 12 / globalScale
    const radius = 16

    // Background circle with gender color
    ctx.beginPath()
    ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI)
    if (person.gender === 'male') {
      ctx.fillStyle = '#dbeafe'
      ctx.strokeStyle = '#3b82f6'
    } else if (person.gender === 'female') {
      ctx.fillStyle = '#fce7f3'
      ctx.strokeStyle = '#ec4899'
    } else {
      ctx.fillStyle = '#f5f5f4'
      ctx.strokeStyle = '#a8a29e'
    }
    ctx.lineWidth = 2 / globalScale
    ctx.fill()
    ctx.stroke()

    // Initial letter
    ctx.font = `bold ${fontSize * 1.2}px Sans-Serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (person.gender === 'male') {
      ctx.fillStyle = '#1e40af'
    } else if (person.gender === 'female') {
      ctx.fillStyle = '#9d174d'
    } else {
      ctx.fillStyle = '#57534e'
    }
    ctx.fillText(person.first_name[0], node.x, node.y)

    // Name label below
    ctx.font = `${fontSize}px Sans-Serif`
    ctx.fillStyle = '#fafaf9'
    ctx.fillText(label, node.x, node.y + radius + fontSize)

    // Last name
    if (person.last_name) {
      ctx.font = `${fontSize * 0.8}px Sans-Serif`
      ctx.fillStyle = '#a8a29e'
      ctx.fillText(person.last_name, node.x, node.y + radius + fontSize * 2)
    }

    // Generation badge
    if (person.generation) {
      const badgeX = node.x + radius * 0.7
      const badgeY = node.y - radius * 0.7
      const badgeRadius = 8 / globalScale

      ctx.beginPath()
      ctx.arc(badgeX, badgeY, badgeRadius, 0, 2 * Math.PI)
      ctx.fillStyle = '#d97706'
      ctx.fill()

      ctx.font = `bold ${6 / globalScale}px Sans-Serif`
      ctx.fillStyle = 'white'
      ctx.fillText(`G${person.generation}`, badgeX, badgeY)
    }
  }, [])

  const linkColor = useCallback((link: any) => {
    if (link.type === 'spouse') return '#ec4899'
    if (link.type === 'ex_spouse') return '#f97316'
    return '#6b7280'
  }, [])

  const linkWidth = useCallback((link: any) => {
    return link.type === 'parent_child' ? 1.5 : 2.5
  }, [])

  const linkDirectionalParticles = useCallback((link: any) => {
    return link.type === 'parent_child' ? 2 : 0
  }, [])

  // Draw generation rings as background
  const drawGenerationRings = useCallback((ctx: CanvasRenderingContext2D, globalScale: number) => {
    const ringColors = [
      'rgba(217, 119, 6, 0.15)',   // G1 - amber
      'rgba(234, 179, 8, 0.12)',   // G2 - yellow
      'rgba(132, 204, 22, 0.10)', // G3 - lime
      'rgba(34, 197, 94, 0.08)',   // G4 - green
      'rgba(20, 184, 166, 0.06)', // G5 - teal
      'rgba(59, 130, 246, 0.05)', // G6+ - blue
    ]

    // Draw rings from outer to inner so inner rings are on top
    for (let gen = maxGeneration; gen >= 1; gen--) {
      const radius = (gen - 1) * RADIUS_PER_GENERATION + RADIUS_PER_GENERATION / 2

      ctx.beginPath()
      ctx.arc(0, 0, radius, 0, 2 * Math.PI)
      ctx.fillStyle = ringColors[Math.min(gen - 1, ringColors.length - 1)]
      ctx.fill()

      // Draw ring border
      ctx.beginPath()
      ctx.arc(0, 0, (gen - 1) * RADIUS_PER_GENERATION, 0, 2 * Math.PI)
      ctx.strokeStyle = 'rgba(168, 162, 158, 0.3)'
      ctx.lineWidth = 1 / globalScale
      ctx.stroke()

      // Label for generation
      if (gen <= 6) {
        const labelRadius = (gen - 1) * RADIUS_PER_GENERATION + 15
        ctx.font = `bold ${10 / globalScale}px Sans-Serif`
        ctx.fillStyle = 'rgba(168, 162, 158, 0.6)'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(`G${gen}`, labelRadius, 0)
      }
    }
  }, [maxGeneration])

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="mb-4 flex items-center gap-4 text-sm text-stone-500 dark:text-stone-400">
        <span>Drag nodes to rearrange. Scroll to zoom. Click to select.</span>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1">
            <span className="w-4 h-0.5 bg-gray-500"></span> Parent-Child
          </span>
          <span className="flex items-center gap-1">
            <span className="w-4 h-0.5 bg-pink-500"></span> Spouse
          </span>
          <span className="flex items-center gap-1">
            <span className="w-4 h-0.5 bg-orange-500"></span> Ex-Spouse
          </span>
        </div>
      </div>
      <div className="border border-stone-200 dark:border-stone-700 rounded-xl overflow-hidden bg-stone-900">
        <ForceGraph2D
          ref={graphRef}
          graphData={graphData}
          width={dimensions.width}
          height={dimensions.height}
          nodeCanvasObject={nodeCanvasObject}
          nodePointerAreaPaint={(node: any, color, ctx) => {
            ctx.beginPath()
            ctx.arc(node.x, node.y, 20, 0, 2 * Math.PI)
            ctx.fillStyle = color
            ctx.fill()
          }}
          onNodeClick={handleNodeClick}
          linkColor={linkColor}
          linkWidth={linkWidth}
          linkDirectionalParticles={linkDirectionalParticles}
          linkDirectionalParticleSpeed={0.005}
          linkLineDash={(link: any) => link.type === 'ex_spouse' ? [5, 5] : []}
          d3AlphaDecay={0.02}
          d3VelocityDecay={0.3}
          cooldownTicks={200}
          backgroundColor="#1c1917"
          enableNodeDrag={true}
          enableZoomInteraction={true}
          enablePanInteraction={true}
          onRenderFramePre={drawGenerationRings}
        />
      </div>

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
