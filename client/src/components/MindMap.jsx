import { useEffect, useMemo, useRef, useState } from 'react'
import { fetchMindMap, getErrorMessage } from '../api.js'
import { getEntryDisplayTitle } from '../utils/mediaDisplay.js'

const width = 1220
const columnDefinitions = [
  { type: 'diary', title: 'Дневники', x: 310 },
  { type: 'tag', title: 'Теги', x: 555 },
  { type: 'place', title: 'Места', x: 800 },
]

function distributeNodes(nodes, x, height, kind) {
  const top = 88
  const bottom = height - 70
  const step = nodes.length > 1 ? (bottom - top) / (nodes.length - 1) : 0
  return nodes.map((node, index) => ({
    ...node,
    kind,
    x,
    y: nodes.length === 1 ? height / 2 : top + index * step,
  }))
}

function MindMap() {
  const [entries, setEntries] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const dragging = useRef(null)

  useEffect(() => {
    let isCurrent = true
    fetchMindMap()
      .then((result) => {
        if (isCurrent) setEntries(result.map((entry) => ({
          ...entry,
          title: entry.title || entry.displayTitle || getEntryDisplayTitle(entry),
        })))
      })
      .catch((requestError) => {
        if (isCurrent) setError(getErrorMessage(requestError))
      })
      .finally(() => {
        if (isCurrent) setIsLoading(false)
      })
    return () => { isCurrent = false }
  }, [])

  const graph = useMemo(() => {
    const related = new Map()
    for (const entry of entries) {
      const links = []
      if (entry.diary) links.push([`diary:${entry.diary.id}`, `${entry.diary.icon} ${entry.diary.name}`, 'diary'])
      for (const tag of entry.tags) links.push([`tag:${tag.id}`, `#${tag.name}`, 'tag'])
      if (entry.location) links.push([`place:${entry.location}`, entry.location, 'place'])
      for (const [id, label, type] of links) {
        if (!related.has(id)) related.set(id, { id, label, type, entryIds: [] })
        related.get(id).entryIds.push(entry.id)
      }
    }

    const groups = columnDefinitions.map((definition) => ({
      ...definition,
      nodes: [...related.values()].filter((node) => node.type === definition.type),
    }))
    const rowCount = Math.max(entries.length, ...groups.map((group) => group.nodes.length), 1)
    const height = Math.max(460, rowCount * 76 + 120)
    const positionedGroups = groups.map((group, index) => ({
      ...group,
      hub: { x: 175, y: height * ((index + 1) / (groups.length + 1)) },
      nodes: distributeNodes(group.nodes, group.x, height, 'metadata'),
    }))
    const positionedEntries = distributeNodes(entries, 1080, height, 'entry').map((entry) => ({
      ...entry,
      id: `entry:${entry.id}`,
      entryIds: [entry.id],
    }))

    return { height, groups: positionedGroups, entries: positionedEntries }
  }, [entries])

  const allNodes = [...graph.groups.flatMap((group) => group.nodes), ...graph.entries]
  const entryNodesById = new Map(graph.entries.map((entry) => [entry.entryIds[0], entry]))
  const selectedNode = allNodes.find((node) => node.id === selectedId)
  const relatedEntries = selectedNode
    ? entries.filter((entry) => selectedNode.entryIds.includes(entry.id))
    : []
  const highlightedIds = new Set(relatedEntries.map((entry) => entry.id))

  function selectNode(id) {
    setSelectedId((previousId) => previousId === id ? '' : id)
  }

  function handleNodeKeyDown(event, id) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      selectNode(id)
    }
  }

  function startPan(event) {
    if (event.target.closest('[role="button"]')) return
    dragging.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function movePan(event) {
    if (!dragging.current || dragging.current.pointerId !== event.pointerId) return
    const bounds = event.currentTarget.getBoundingClientRect()
    setPan((current) => ({
      x: current.x + (event.clientX - dragging.current.x) * width / bounds.width,
      y: current.y + (event.clientY - dragging.current.y) * graph.height / bounds.height,
    }))
    dragging.current = { ...dragging.current, x: event.clientX, y: event.clientY }
  }

  function stopPan(event) {
    if (dragging.current?.pointerId === event.pointerId) dragging.current = null
  }

  if (isLoading) return <p className="loading-state" role="status">Собираю связи…</p>
  if (error) return <p className="form-error" role="alert">{error}</p>
  if (!entries.length) return <p className="empty-state">Добавьте записи, чтобы увидеть карту связей.</p>

  return (
    <div className="mind-map-shell">
      <div className="mind-map-toolbar">
        <div>
          <span className="digest-eyebrow">ТВОИ ИСТОРИИ И ИХ СВЯЗИ</span>
          <p>Выбери узел, чтобы увидеть записи, или перетаскивай карту.</p>
        </div>
        <div className="mind-map-legend" aria-label="Обозначения">
          {columnDefinitions.map((column) => <span className={`legend-${column.type}`} key={column.type}>{column.title}</span>)}
          <span className="legend-entry">Записи</span>
        </div>
      </div>
      <div className="mind-map-controls" aria-label="Управление картой">
        <button className="button button-secondary" type="button" onClick={() => setZoom((value) => Math.min(2, value + 0.2))} aria-label="Увеличить карту">+</button>
        <button className="button button-secondary" type="button" onClick={() => setZoom((value) => Math.max(0.6, value - 0.2))} aria-label="Уменьшить карту">−</button>
        <button className="button button-secondary" type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }) }}>Сбросить</button>
      </div>
      <div className="mind-map-viewport">
        <svg
          className="mind-map-svg"
          viewBox={`0 0 ${width} ${graph.height}`}
          role="group"
          aria-label="Карта связей дневника"
          onPointerDown={startPan}
          onPointerMove={movePan}
          onPointerUp={stopPan}
          onPointerCancel={stopPan}
        >
          <defs>
            <linearGradient id="mind-map-background" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0%" stopColor="#fbfcf8" />
              <stop offset="100%" stopColor="#f3f6ef" />
            </linearGradient>
            <filter id="mind-map-shadow" x="-20%" y="-30%" width="140%" height="160%">
              <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#294735" floodOpacity=".12" />
            </filter>
          </defs>
          <rect x="0" y="0" width={width} height={graph.height} rx="22" fill="url(#mind-map-background)" />
          <g transform={`translate(${pan.x} ${pan.y}) translate(${width / 2} ${graph.height / 2}) scale(${zoom}) translate(${-width / 2} ${-graph.height / 2})`}>
          {columnDefinitions.map((column) => (
            <text className="mind-map-column-title" key={column.type} x={column.x} y="40">{column.title}</text>
          ))}
          <text className="mind-map-column-title" x="1080" y="40">Истории</text>

          {graph.groups.map((group) => (
            <line
              className="mind-map-root-line"
              key={`root-${group.type}`}
              x1="111"
              y1={graph.height / 2}
              x2={group.hub.x}
              y2={group.hub.y}
            />
          ))}
          {graph.groups.flatMap((group) => group.nodes.map((node) => (
            <line
              className={`mind-map-branch-line mind-map-link-${node.type}${highlightedIds.size && node.entryIds.some((id) => highlightedIds.has(id)) ? ' is-highlighted' : ''}`}
              key={`branch-${node.id}`}
              x1={group.hub.x + 14}
              y1={group.hub.y}
              x2={node.x - 92}
              y2={node.y}
            />
          )))}
          {graph.groups.flatMap((group) => group.nodes.flatMap((node) =>
            node.entryIds.map((entryId) => {
              const entry = entryNodesById.get(entryId)
              if (!entry) return null
              const isHighlighted = highlightedIds.has(entryId)
              return (
                <line
                  className={`mind-map-entry-line mind-map-link-${node.type}${isHighlighted ? ' is-highlighted' : ''}`}
                  key={`${node.id}-${entryId}`}
                  x1={node.x + 92}
                  y1={node.y}
                  x2={entry.x - 112}
                  y2={entry.y}
                />
              )
            })
          ))}

          <g className="mind-map-root">
            <circle cx="76" cy={graph.height / 2} r="37" />
            <text x="76" y={graph.height / 2 - 3}>✦</text>
            <text className="mind-map-root-label" x="76" y={graph.height / 2 + 57}>Мой дневник</text>
          </g>
          {graph.groups.map((group) => (
            <g className={`mind-map-hub mind-map-hub-${group.type}`} key={`hub-${group.type}`}>
              <circle cx={group.hub.x} cy={group.hub.y} r="14" />
              <text x={group.hub.x} y={group.hub.y + 4}>{group.nodes.length}</text>
            </g>
          ))}
          {graph.groups.flatMap((group) => group.nodes.map((node) => (
            <g
              className={`mind-map-card mind-map-card-${node.type}${selectedId === node.id ? ' is-selected' : ''}${node.entryIds.some((id) => highlightedIds.has(id)) ? ' is-related' : ''}`}
              key={node.id}
              role="button"
              tabIndex="0"
              aria-label={`${node.label}, ${node.entryIds.length} записей`}
              onClick={() => selectNode(node.id)}
              onKeyDown={(event) => handleNodeKeyDown(event, node.id)}
            >
              <rect x={node.x - 91} y={node.y - 23} width="182" height="46" rx="14" />
              <circle className="mind-map-card-dot" cx={node.x - 72} cy={node.y} r="5" />
              <text x={node.x - 58} y={node.y + 4}>{node.label.slice(0, 20)}</text>
              <title>{node.label}: {node.entryIds.length} записей</title>
            </g>
          )))}
          {graph.entries.map((entry) => (
            <g
              className={`mind-map-entry-card${selectedId === entry.id ? ' is-selected' : ''}${highlightedIds.has(entry.entryIds[0]) ? ' is-related' : ''}`}
              key={entry.id}
              role="button"
              tabIndex="0"
              aria-label={`Запись ${entry.title}`}
              onClick={() => selectNode(entry.id)}
              onKeyDown={(event) => handleNodeKeyDown(event, entry.id)}
            >
              <rect x={entry.x - 107} y={entry.y - 25} width="214" height="50" rx="15" />
              <text className="mind-map-entry-date" x={entry.x - 91} y={entry.y - 5}>{entry.date}</text>
              <text className="mind-map-entry-title" x={entry.x - 91} y={entry.y + 13}>{entry.title.slice(0, 22)}</text>
              <title>{entry.title}</title>
            </g>
          ))}
          </g>
        </svg>
      </div>
      {selectedNode && (
        <section className="mind-map-results" aria-live="polite">
          <div className="mind-map-results-heading">
            <div><span className="digest-eyebrow">СВЯЗАННЫЕ МОМЕНТЫ</span><h3>{selectedNode.label || selectedNode.title}</h3></div>
            <button className="text-button" type="button" onClick={() => setSelectedId('')}>Сбросить выбор</button>
          </div>
          <div className="mind-map-result-grid">
            {relatedEntries.map((entry) => (
              <article key={entry.id}>
                <time dateTime={entry.date}>{entry.date}</time>
                <strong>{entry.title}</strong>
                {entry.content && <p>{entry.content}</p>}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

export default MindMap
