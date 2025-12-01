'use client'

import { useEffect, useRef, useState, useMemo } from 'react'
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

interface Node extends d3.SimulationNodeDatum {
  id: number
  person: Person
}

interface Edge extends d3.SimulationLinkDatum<Node> {
  type: 'spouse' | 'ex_spouse' | 'parent_child'
}

interface Props {
  people: Person[]
  relationships: Relationship[]
}

// Radial distance per generation (pixels from center)
const RADIUS_PER_GENERATION = 200

export default function FamilyTreeForceD3({ people, relationships }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null)
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 })

  // Find max generation for rings
  const maxGeneration = useMemo(() => {
    return Math.max(...people.map(p => p.generation || 1), 1)
  }, [people])

  // User-controlled visible generation (default to G5 or max if less)
  const [visibleMaxGen, setVisibleMaxGen] = useState(Math.min(5, maxGeneration))

  // Update default when maxGeneration changes
  useEffect(() => {
    setVisibleMaxGen(Math.min(5, maxGeneration))
  }, [maxGeneration])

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

    // Build parent-child map for positioning children near parents
    const childToParents = new Map<number, number[]>()
    for (const rel of relationships) {
      if (rel.relationship_type === 'parent_child') {
        const parents = childToParents.get(rel.person2_id) || []
        parents.push(rel.person1_id)
        childToParents.set(rel.person2_id, parents)
      }
    }

    // Create all nodes first to build positions
    const allNodes: Node[] = people.map(p => ({
      id: p.id,
      person: p
    }))

    const nodeMap = new Map(allNodes.map(n => [n.id, n]))

    // Group nodes by generation
    const nodesByGen = new Map<number, Node[]>()
    for (const node of allNodes) {
      const gen = node.person.generation || 1
      if (!nodesByGen.has(gen)) nodesByGen.set(gen, [])
      nodesByGen.get(gen)!.push(node)
    }

    // Initialize positions for G1 at center
    nodesByGen.get(1)?.forEach((node, i, arr) => {
      const angle = (2 * Math.PI * i) / arr.length
      node.x = Math.cos(angle) * 20
      node.y = Math.sin(angle) * 20
    })

    // Initialize G2 near parents
    nodesByGen.get(2)?.forEach((node, i, arr) => {
      const parentIds = childToParents.get(node.id) || []
      const parents = parentIds.map(id => nodeMap.get(id)).filter(Boolean)

      if (parents.length > 0) {
        const avgX = parents.reduce((sum, p) => sum + (p!.x || 0), 0) / parents.length
        const avgY = parents.reduce((sum, p) => sum + (p!.y || 0), 0) / parents.length
        const angle = Math.atan2(avgY, avgX) + (Math.random() - 0.5) * 0.5
        const radius = RADIUS_PER_GENERATION
        node.x = Math.cos(angle) * radius
        node.y = Math.sin(angle) * radius
      } else {
        const angle = (2 * Math.PI * i) / arr.length
        const radius = RADIUS_PER_GENERATION
        node.x = Math.cos(angle) * radius
        node.y = Math.sin(angle) * radius
      }
    })

    // Initialize positions for each subsequent generation near their parents
    for (let gen = 3; gen <= maxGeneration; gen++) {
      const genNodes = nodesByGen.get(gen) || []
      genNodes.forEach((node, i, arr) => {
        const parentIds = childToParents.get(node.id) || []
        const parents = parentIds.map(id => nodeMap.get(id)).filter(Boolean)
        const radius = (gen - 1) * RADIUS_PER_GENERATION

        if (parents.length > 0) {
          const avgX = parents.reduce((sum, p) => sum + (p!.x || 0), 0) / parents.length
          const avgY = parents.reduce((sum, p) => sum + (p!.y || 0), 0) / parents.length
          const angle = Math.atan2(avgY, avgX) + (Math.random() - 0.5) * 0.3
          node.x = Math.cos(angle) * radius
          node.y = Math.sin(angle) * radius
        } else {
          const angle = (2 * Math.PI * i) / arr.length + (gen * 0.3)
          node.x = Math.cos(angle) * radius
          node.y = Math.sin(angle) * radius
        }
      })
    }

    // Filter to visible generations
    const nodes = allNodes.filter(n => (n.person.generation || 1) <= visibleMaxGen)
    const visibleNodeIds = new Set(nodes.map(n => n.id))

    // Create edges for visible nodes only
    const edges: Edge[] = relationships
      .filter(r => visibleNodeIds.has(r.person1_id) && visibleNodeIds.has(r.person2_id))
      .map(r => ({
        source: nodeMap.get(r.person1_id)!,
        target: nodeMap.get(r.person2_id)!,
        type: r.relationship_type
      }))
      .filter(e => e.source && e.target)

    // Zoom behavior
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.2, 4])
      .on('zoom', (event) => {
        g.attr('transform', event.transform)
      })

    svg.call(zoom)

    const g = svg.append('g')

    // Initial center
    svg.call(zoom.transform, d3.zoomIdentity.translate(width / 2, height / 2).scale(0.7))

    // Draw generation rings (background) - only up to visible
    const ringColors = [
      'rgba(217, 119, 6, 0.15)',   // G1 - amber
      'rgba(234, 179, 8, 0.12)',   // G2 - yellow
      'rgba(132, 204, 22, 0.10)', // G3 - lime
      'rgba(34, 197, 94, 0.08)',   // G4 - green
      'rgba(20, 184, 166, 0.06)', // G5 - teal
      'rgba(59, 130, 246, 0.05)', // G6+ - blue
    ]

    const ringsGroup = g.append('g').attr('class', 'generation-rings')

    // Draw rings from outer to inner (only visible generations)
    for (let gen = visibleMaxGen; gen >= 1; gen--) {
      const radius = (gen - 1) * RADIUS_PER_GENERATION + RADIUS_PER_GENERATION / 2

      ringsGroup.append('circle')
        .attr('cx', 0)
        .attr('cy', 0)
        .attr('r', radius)
        .attr('fill', ringColors[Math.min(gen - 1, ringColors.length - 1)])
        .attr('stroke', 'none')

      ringsGroup.append('circle')
        .attr('cx', 0)
        .attr('cy', 0)
        .attr('r', (gen - 1) * RADIUS_PER_GENERATION)
        .attr('fill', 'none')
        .attr('stroke', 'rgba(168, 162, 158, 0.3)')
        .attr('stroke-width', 1)

      if (gen <= 6) {
        const labelRadius = (gen - 1) * RADIUS_PER_GENERATION + 15
        ringsGroup.append('text')
          .attr('x', labelRadius)
          .attr('y', 4)
          .attr('text-anchor', 'middle')
          .attr('font-size', '10px')
          .attr('font-weight', 'bold')
          .attr('fill', 'rgba(168, 162, 158, 0.6)')
          .text(`G${gen}`)
      }
    }

    // Create force simulation
    const simulation = d3.forceSimulation(nodes)
      .force('link', d3.forceLink<Node, Edge>(edges)
        .id(d => d.id)
        .distance(d => {
          if (d.type === 'spouse' || d.type === 'ex_spouse') return 80
          return 120
        })
        .strength(d => {
          if (d.type === 'spouse') return 1.0
          if (d.type === 'ex_spouse') return 0.5
          return 0.4
        })
      )
      .force('charge', d3.forceManyBody()
        .strength(-300)
        .distanceMax(400)
      )
      .force('radial', d3.forceRadial<Node>(
        d => (d.person.generation || 1) - 1,
        0,
        0
      ).radius(d => ((d.person.generation || 1) - 1) * RADIUS_PER_GENERATION).strength(0.6))
      .force('collision', d3.forceCollide().radius(55).strength(0.8))

    // Drag functions
    function dragstarted(event: d3.D3DragEvent<SVGGElement, Node, Node>, d: Node) {
      if (!event.active) simulation.alphaTarget(0.3).restart()
      d.fx = d.x
      d.fy = d.y
    }
    function dragged(event: d3.D3DragEvent<SVGGElement, Node, Node>, d: Node) {
      d.fx = event.x
      d.fy = event.y
    }
    function dragended(event: d3.D3DragEvent<SVGGElement, Node, Node>, d: Node) {
      if (!event.active) simulation.alphaTarget(0)
      d.fx = null
      d.fy = null
    }

    // Create link and node containers
    const linkGroup = g.append('g').attr('class', 'links')
    const nodeGroup = g.append('g').attr('class', 'nodes')

    // Draw edges
    linkGroup
      .selectAll('line')
      .data(edges)
      .enter()
      .append('line')
      .attr('stroke', d => {
        if (d.type === 'spouse') return '#ec4899'
        if (d.type === 'ex_spouse') return '#f97316'
        return '#a8a29e'
      })
      .attr('stroke-width', d => d.type === 'parent_child' ? 2 : 3)
      .attr('stroke-dasharray', d => d.type === 'ex_spouse' ? '5,5' : 'none')
      .attr('opacity', 0.7)

    // Draw nodes
    const node = nodeGroup
      .selectAll('g')
      .data(nodes, (d: any) => d.id)
      .enter()
      .append('g')
      .style('cursor', 'pointer')
      .call(d3.drag<SVGGElement, Node>()
        .on('start', dragstarted)
        .on('drag', dragged)
        .on('end', dragended)
      )
      .on('click', (_, d) => setSelectedPerson(d.person))

    node.append('circle')
      .attr('r', 32)
      .attr('fill', d => {
        if (d.person.gender === 'male') return '#dbeafe'
        if (d.person.gender === 'female') return '#fce7f3'
        return '#f5f5f4'
      })
      .attr('stroke', d => {
        if (d.person.gender === 'male') return '#3b82f6'
        if (d.person.gender === 'female') return '#ec4899'
        return '#a8a29e'
      })
      .attr('stroke-width', 2)

    node.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '0.35em')
      .attr('font-size', d => {
        const len = d.person.first_name.length
        if (len <= 4) return '12px'
        if (len <= 6) return '10px'
        if (len <= 8) return '9px'
        return '8px'
      })
      .attr('font-weight', '600')
      .attr('fill', d => {
        if (d.person.gender === 'male') return '#1e40af'
        if (d.person.gender === 'female') return '#9d174d'
        return '#57534e'
      })
      .text(d => d.person.first_name)

    node.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '52px')
      .attr('font-size', '10px')
      .attr('fill', '#fafaf9')
      .text(d => d.person.last_name || '')

    node.append('circle')
      .attr('cx', 24)
      .attr('cy', -24)
      .attr('r', 10)
      .attr('fill', '#d97706')
      .attr('opacity', d => d.person.generation ? 1 : 0)

    node.append('text')
      .attr('x', 24)
      .attr('y', -20)
      .attr('text-anchor', 'middle')
      .attr('font-size', '8px')
      .attr('font-weight', '600')
      .attr('fill', 'white')
      .text(d => d.person.generation ? `G${d.person.generation}` : '')

    // Update positions on tick
    simulation.on('tick', () => {
      linkGroup.selectAll<SVGLineElement, Edge>('line')
        .attr('x1', d => (d.source as Node).x!)
        .attr('y1', d => (d.source as Node).y!)
        .attr('x2', d => (d.target as Node).x!)
        .attr('y2', d => (d.target as Node).y!)

      nodeGroup.selectAll<SVGGElement, Node>('g')
        .attr('transform', d => `translate(${d.x},${d.y})`)
    })

    return () => {
      simulation.stop()
    }
  }, [people, relationships, dimensions, maxGeneration, visibleMaxGen])

  // Count people per generation for display
  const genCounts = useMemo(() => {
    const counts: Record<number, number> = {}
    for (const p of people) {
      const gen = p.generation || 1
      counts[gen] = (counts[gen] || 0) + 1
    }
    return counts
  }, [people])

  const visibleCount = useMemo(() => {
    return people.filter(p => (p.generation || 1) <= visibleMaxGen).length
  }, [people, visibleMaxGen])

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Controls */}
      <div className="mb-4 space-y-3">
        {/* Generation Slider */}
        <div className="flex items-center gap-4 p-3 bg-stone-800 rounded-lg">
          <label className="text-sm font-medium text-stone-300 whitespace-nowrap">
            Show Generations:
          </label>
          <div className="flex items-center gap-2 flex-1">
            <span className="text-xs text-stone-500">G1</span>
            <input
              type="range"
              min={1}
              max={maxGeneration}
              value={visibleMaxGen}
              onChange={(e) => setVisibleMaxGen(Number(e.target.value))}
              className="flex-1 h-2 bg-stone-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
            <span className="text-xs text-stone-500">G{maxGeneration}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-amber-500">G1-G{visibleMaxGen}</span>
            <span className="text-xs text-stone-400">({visibleCount} people)</span>
          </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 text-sm text-stone-500 dark:text-stone-400">
          <span>Drag nodes to rearrange. Scroll to zoom.</span>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <span className="w-4 h-0.5 bg-stone-400"></span> Parent-Child
            </span>
            <span className="flex items-center gap-1">
              <span className="w-4 h-0.5 bg-pink-500"></span> Spouse
            </span>
            <span className="flex items-center gap-1">
              <span className="w-4 h-0.5 bg-orange-500" style={{ borderBottom: '2px dashed' }}></span> Ex-Spouse
            </span>
          </div>
        </div>
      </div>

      <svg
        ref={svgRef}
        width={dimensions.width}
        height={dimensions.height}
        className="border border-stone-200 dark:border-stone-700 rounded-xl bg-stone-900"
      />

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
