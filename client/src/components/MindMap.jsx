import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchMindMap, getErrorMessage } from '../api.js'
import { getEntryDisplayTitle } from '../utils/mediaDisplay.js'

const graphWidth = 1000
const graphHeight = 620
const layerOptions = [
  ['diary', 'Дневники'],
  ['tag', 'Теги'],
  ['place', 'Места'],
  ['entry', 'Записи'],
]

function buildGraph(entries) {
  const nodesById = new Map()
  const edges = []
  const edgeKeys = new Set()

  function addNode(node) {
    if (!nodesById.has(node.id)) nodesById.set(node.id, node)
    return nodesById.get(node.id)
  }

  for (const entry of entries) {
    const entryId = `entry:${entry.id}`
    addNode({
      id: entryId,
      kind: 'entry',
      label: getEntryDisplayTitle(entry),
      entryId: entry.id,
      date: entry.date,
      content: entry.content || '',
      tags: entry.tags || [],
    })

    const relatedNodes = []
    if (entry.diary) {
      relatedNodes.push({
        id: `diary:${entry.diary.id}`,
        kind: 'diary',
        label: `${entry.diary.icon || ''} ${entry.diary.name}`.trim(),
      })
    }
    for (const tag of entry.tags || []) {
      relatedNodes.push({ id: `tag:${tag.id}`, kind: 'tag', label: `#${tag.name}` })
    }
    if (entry.location) {
      relatedNodes.push({ id: `place:${entry.location}`, kind: 'place', label: entry.location })
    }

    for (const related of relatedNodes) {
      const node = addNode({ ...related, entryIds: [] })
      if (!node.entryIds.includes(entry.id)) node.entryIds.push(entry.id)
      const edgeKey = `${entryId}|${node.id}`
      if (!edgeKeys.has(edgeKey)) {
        edgeKeys.add(edgeKey)
        edges.push({ source: entryId, target: node.id })
      }
    }
  }

  return { nodes: [...nodesById.values()], edges }
}

function layoutGraph(graph) {
  const nodes = graph.nodes.map((node, index) => ({
    ...node,
    x: 90 + ((index * 137.5) % 820),
    y: 100 + ((index * 223.7) % 450),
  }))
  const indexById = new Map(nodes.map((node, index) => [node.id, index]))
  const links = graph.edges.map((edge) => ({
    source: indexById.get(edge.source),
    target: indexById.get(edge.target),
  }))
  const velocity = nodes.map(() => ({ x: 0, y: 0 }))

  for (let step = 0; step < 200; step += 1) {
    const forces = nodes.map(() => ({ x: 0, y: 0 }))

    for (let first = 0; first < nodes.length; first += 1) {
      for (let second = first + 1; second < nodes.length; second += 1) {
        const dx = nodes[first].x - nodes[second].x
        const dy = nodes[first].y - nodes[second].y
        const distanceSquared = Math.max(dx * dx + dy * dy, 100)
        const force = 2800 / distanceSquared
        const fx = dx * force
        const fy = dy * force
        forces[first].x += fx
        forces[first].y += fy
        forces[second].x -= fx
        forces[second].y -= fy
      }
    }

    for (const link of links) {
      const source = nodes[link.source]
      const target = nodes[link.target]
      const dx = target.x - source.x
      const dy = target.y - source.y
      const distance = Math.max(Math.hypot(dx, dy), 1)
      const force = (distance - 145) * 0.0007
      forces[link.source].x += dx * force
      forces[link.source].y += dy * force
      forces[link.target].x -= dx * force
      forces[link.target].y -= dy * force
    }

    for (let index = 0; index < nodes.length; index += 1) {
      const node = nodes[index]
      const force = forces[index]
      const speed = velocity[index]
      speed.x = Math.max(-12, Math.min(12, (speed.x + force.x - (node.x - graphWidth / 2) * 0.002) * 0.82))
      speed.y = Math.max(-12, Math.min(12, (speed.y + force.y - (node.y - graphHeight / 2) * 0.002) * 0.82))
      node.x = Math.max(34, Math.min(graphWidth - 34, node.x + speed.x))
      node.y = Math.max(68, Math.min(graphHeight - 34, node.y + speed.y))
    }
  }

  return nodes
}

function getNodeTypeLabel(kind) {
  return {
    diary: 'Дневник',
    tag: 'Тег',
    place: 'Место',
    entry: 'Запись',
  }[kind]
}

function formatEntryDate(value) {
  return new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(`${String(value).slice(0, 10)}T00:00:00.000Z`))
}

function MindMap({ onOpenEntry }) {
  const [entries, setEntries] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [hoveredId, setHoveredId] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [zoom, setZoom] = useState(0.9)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [layers, setLayers] = useState({ diary: true, tag: true, place: true, entry: true })
  const [hideOrphans, setHideOrphans] = useState(false)
  const [search, setSearch] = useState('')
  const [positionState, setPositionState] = useState(null)
  const drag = useRef(null)
  const svgRef = useRef(null)

  useEffect(() => {
    let isCurrent = true
    fetchMindMap()
      .then((result) => {
        if (isCurrent) setEntries(result)
      })
      .catch((requestError) => {
        if (isCurrent) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false)
      })
    return () => { isCurrent = false }
  }, [])

  const graph = useMemo(() => buildGraph(entries), [entries])
  const laidOutNodes = useMemo(() => layoutGraph(graph), [graph])
  const nodes = positionState?.graph === graph ? positionState.nodes : laidOutNodes
  const adjacency = useMemo(() => {
    const result = new Map(graph.nodes.map((node) => [node.id, new Set()]))
    for (const edge of graph.edges) {
      result.get(edge.source)?.add(edge.target)
      result.get(edge.target)?.add(edge.source)
    }
    return result
  }, [graph])
  const degree = useMemo(() => {
    const result = new Map()
    for (const [id, linked] of adjacency) result.set(id, linked.size)
    return result
  }, [adjacency])
  const visibleNodes = nodes.filter((node) =>
    layers[node.kind] && !(hideOrphans && node.kind === 'entry' && (degree.get(node.id) || 0) === 0)
  )
  const visibleIds = new Set(visibleNodes.map((node) => node.id))
  const visibleEdges = graph.edges.filter((edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target))
  const selectedNode = nodes.find((node) => node.id === selectedId)
  const focusId = hoveredId || selectedId
  const focusedIds = new Set(focusId ? [focusId, ...(adjacency.get(focusId) || [])] : [])
  const relatedEntryNodes = selectedNode
    ? selectedNode.kind === 'entry'
      ? [selectedNode]
      : nodes.filter((node) => node.kind === 'entry' && adjacency.get(selectedNode.id)?.has(node.id))
    : []
  const topRelatedNodes = nodes
    .filter((node) => node.kind === 'tag' || node.kind === 'place')
    .sort((first, second) => (degree.get(second.id) || 0) - (degree.get(first.id) || 0))
    .slice(0, 6)

  function centerNode(node) {
    const nextZoom = 1.15
    setSelectedId(node.id)
    setZoom(nextZoom)
    setPan({
      x: graphWidth / 2 - node.x * nextZoom,
      y: graphHeight / 2 - node.y * nextZoom,
    })
  }

  function findNode() {
    const query = search.trim().toLocaleLowerCase('ru-RU')
    if (!query) return
    const match = visibleNodes.find((node) => node.label.toLocaleLowerCase('ru-RU').includes(query))
    if (match) centerNode(match)
  }

  const changeZoom = useCallback((nextZoom, point = { x: graphWidth / 2, y: graphHeight / 2 }) => {
    const boundedZoom = Math.max(0.45, Math.min(2.2, nextZoom))
    setPan((current) => ({
      x: point.x - ((point.x - current.x) / zoom) * boundedZoom,
      y: point.y - ((point.y - current.y) / zoom) * boundedZoom,
    }))
    setZoom(boundedZoom)
  }, [zoom])

  const handleWheel = useCallback((event) => {
    event.preventDefault()
    const bounds = event.currentTarget.getBoundingClientRect()
    const point = {
      x: ((event.clientX - bounds.left) / bounds.width) * graphWidth,
      y: ((event.clientY - bounds.top) / bounds.height) * graphHeight,
    }
    changeZoom(zoom + (event.deltaY < 0 ? 0.1 : -0.1), point)
  }, [changeZoom, zoom])

  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return undefined
    svg.addEventListener('wheel', handleWheel, { passive: false })
    return () => svg.removeEventListener('wheel', handleWheel)
  }, [handleWheel, isLoading])

  function startDrag(event) {
    const nodeElement = event.target.closest('[data-node-id]')
    const bounds = event.currentTarget.getBoundingClientRect()
    drag.current = {
      pointerId: event.pointerId,
      kind: nodeElement ? 'node' : 'pan',
      nodeId: nodeElement?.dataset.nodeId,
      x: event.clientX,
      y: event.clientY,
      scaleX: graphWidth / bounds.width,
      scaleY: graphHeight / bounds.height,
    }
    const captureTarget = nodeElement || event.currentTarget
    captureTarget.setPointerCapture(event.pointerId)
  }

  function moveDrag(event) {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return
    const dx = (event.clientX - drag.current.x) * drag.current.scaleX
    const dy = (event.clientY - drag.current.y) * drag.current.scaleY
    if (drag.current.kind === 'node') {
      setPositionState((current) => {
        const currentNodes = current?.graph === graph ? current.nodes : laidOutNodes
        return {
          graph,
          nodes: currentNodes.map((node) => node.id === drag.current.nodeId
            ? { ...node, x: node.x + dx / zoom, y: node.y + dy / zoom }
            : node),
        }
      })
    } else {
      setPan((current) => ({ x: current.x + dx, y: current.y + dy }))
    }
    drag.current = { ...drag.current, x: event.clientX, y: event.clientY }
  }

  function stopDrag(event) {
    if (drag.current?.pointerId === event.pointerId) drag.current = null
  }

  function clearSelection() {
    setSelectedId('')
    setHoveredId('')
  }

  if (isLoading) return <p className="loading-state" role="status">Собираю связи…</p>
  if (error) return <p className="form-error" role="alert">{error}</p>
  if (!entries.length) return <p className="empty-state">Добавьте записи, чтобы увидеть карту связей.</p>

  return (
    <div className="mind-map-layout">
      <section className="mind-map-canvas" aria-label="Граф связей">
        <div className="mind-map-overlay-tools">
          <form className="mind-map-search" onSubmit={(event) => { event.preventDefault(); findNode() }}>
            <label className="visually-hidden" htmlFor="mind-map-search">Найти узел</label>
            <input id="mind-map-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Найти дневник, тег, место…" />
            <button className="button button-secondary" type="submit">Найти</button>
          </form>
          <div className="mind-map-layers" aria-label="Слои графа">
            {layerOptions.map(([kind, label]) => (
              <label key={kind}>
                <input type="checkbox" checked={layers[kind]} onChange={(event) => setLayers((current) => ({ ...current, [kind]: event.target.checked }))} />
                <span className={`mind-map-layer-dot mind-map-node-${kind}`} />
                {label}
              </label>
            ))}
            <label className="mind-map-orphan-filter">
              <input type="checkbox" checked={hideOrphans} onChange={(event) => setHideOrphans(event.target.checked)} />
              Скрыть одиночные записи
            </label>
          </div>
        </div>

        <div className="mind-map-controls">
          <button type="button" aria-label="Увеличить" onClick={() => changeZoom(zoom + 0.15)}>+</button>
          <button type="button" aria-label="Уменьшить" onClick={() => changeZoom(zoom - 0.15)}>−</button>
          <button type="button" onClick={() => { setZoom(0.9); setPan({ x: 0, y: 0 }); clearSelection() }}>Сбросить вид</button>
        </div>

        <svg
          className="mind-map-svg"
          ref={svgRef}
          viewBox={`0 0 ${graphWidth} ${graphHeight}`}
          role="img"
          aria-label="Интерактивная карта дневника"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
          onKeyDown={(event) => {
            if (event.key === 'Escape') clearSelection()
          }}
        >
          <defs>
            <pattern id="mind-map-dots" width="22" height="22" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1" fill="#d9e3d6" />
            </pattern>
          </defs>
          <rect width={graphWidth} height={graphHeight} fill="url(#mind-map-dots)" />
          <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
            {visibleEdges.map((edge) => {
              const source = nodes.find((node) => node.id === edge.source)
              const target = nodes.find((node) => node.id === edge.target)
              const isFocused = !focusId || edge.source === focusId || edge.target === focusId
              return (
                <line
                  className={`mind-map-edge mind-map-edge-${source?.kind}`}
                  key={`${edge.source}-${edge.target}`}
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  opacity={isFocused ? 0.75 : 0.16}
                />
              )
            })}
            {visibleNodes.map((node) => {
              const radius = 7 + Math.min(13, (degree.get(node.id) || 0) * 1.6)
              const labelVisible = node.kind !== 'entry'
                ? zoom >= 0.72 || focusedIds.has(node.id)
                : zoom >= 1.15 || focusedIds.has(node.id)
              return (
                <g
                  className={`mind-map-node mind-map-node-${node.kind}${node.id === selectedId ? ' is-selected' : ''}`}
                  key={node.id}
                  data-node-id={node.id}
                  role="button"
                  tabIndex="0"
                  aria-label={`${getNodeTypeLabel(node.kind)}: ${node.label}`}
                  transform={`translate(${node.x} ${node.y})`}
                  opacity={!focusId || focusedIds.has(node.id) ? 1 : 0.16}
                  onPointerEnter={() => setHoveredId(node.id)}
                  onPointerLeave={() => setHoveredId('')}
                  onClick={() => setSelectedId((current) => current === node.id ? '' : node.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      setSelectedId((current) => current === node.id ? '' : node.id)
                    }
                  }}
                >
                  <circle r={radius} />
                  {labelVisible && (
                    <text x={radius + 7} y="4">
                      {node.kind === 'entry' && node.label.length > 18 ? `${node.label.slice(0, 18)}…` : node.label}
                    </text>
                  )}
                  <title>{node.label}</title>
                </g>
              )
            })}
          </g>
        </svg>
      </section>

      <aside className="mind-map-inspector" aria-live="polite">
        {selectedNode ? (
          <>
            <div className="mind-map-inspector-heading">
              <span className="digest-eyebrow">{getNodeTypeLabel(selectedNode.kind)}</span>
              <h3>{selectedNode.label}</h3>
              <span>{relatedEntryNodes.length} связанных записей</span>
              <button className="button button-secondary mind-map-clear-selection" type="button" onClick={clearSelection}>
                Снять выделение
              </button>
            </div>
            <div className="mind-map-inspector-entries">
              {relatedEntryNodes.length ? relatedEntryNodes.map((entry) => (
                <article className="mind-map-inspector-entry" key={entry.id}>
                  <time dateTime={entry.date}>{formatEntryDate(entry.date)}</time>
                  <strong>{entry.label}</strong>
                  {entry.tags.length > 0 && (
                    <div className="mind-map-entry-tags">
                      {entry.tags.slice(0, 4).map((tag) => <span key={tag.id}>#{tag.name}</span>)}
                    </div>
                  )}
                  {entry.content && <p>{entry.content}</p>}
                  <button className="text-button" type="button" onClick={() => onOpenEntry(entry.entryId)}>Открыть запись</button>
                </article>
              )) : <p className="mind-map-inspector-hint">У этого узла пока нет связанных записей.</p>}
            </div>
          </>
        ) : (
          <>
            <div className="mind-map-inspector-heading">
              <span className="digest-eyebrow">НАВИГАЦИЯ ПО СВЯЗЯМ</span>
              <h3>Выберите узел</h3>
              <p>Наведите курсор или выберите точку на карте. Перетаскивайте узлы и пустое поле.</p>
            </div>
            <div className="mind-map-top-links">
              <h4>Частые теги и места</h4>
              {topRelatedNodes.length ? topRelatedNodes.map((node) => (
                <button type="button" key={node.id} onClick={() => centerNode(node)}>
                  <span>{node.label}</span><small>{degree.get(node.id)} связей</small>
                </button>
              )) : <p className="mind-map-inspector-hint">Добавьте теги или места к записям, чтобы увидеть связи.</p>}
            </div>
          </>
        )}
      </aside>
    </div>
  )
}

export default MindMap
