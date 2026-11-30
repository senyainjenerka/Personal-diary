import { useEffect, useMemo, useState } from 'react'
import { fetchMindMap, getErrorMessage } from '../api.js'

const width = 800
const height = 560

function circlePoints(count, radius) {
  return Array.from({ length: count }, (_, index) => {
    const angle = (2 * Math.PI * index) / Math.max(count, 1) - Math.PI / 2
    return {
      x: width / 2 + Math.cos(angle) * radius,
      y: height / 2 + Math.sin(angle) * radius,
    }
  })
}

function MindMap() {
  const [entries, setEntries] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    fetchMindMap().then(setEntries).catch((requestError) => setError(getErrorMessage(requestError)))
  }, [])

  const graph = useMemo(() => {
    const related = new Map()
    for (const entry of entries) {
      const keys = []
      if (entry.diary) keys.push([`diary:${entry.diary.id}`, `${entry.diary.icon} ${entry.diary.name}`, 'diary'])
      for (const tag of entry.tags) keys.push([`tag:${tag.id}`, `#${tag.name}`, 'tag'])
      if (entry.location) keys.push([`place:${entry.location}`, entry.location, 'place'])
      for (const [id, label, type] of keys) {
        if (!related.has(id)) related.set(id, { id, label, type, entryIds: [] })
        related.get(id).entryIds.push(entry.id)
      }
    }
    const metadata = [...related.values()]
    const entryPoints = circlePoints(entries.length, 235)
    const metadataPoints = circlePoints(metadata.length, 125)
    return {
      metadata: metadata.map((node, index) => ({ ...node, ...metadataPoints[index] })),
      entries: entries.map((entry, index) => ({ ...entry, ...entryPoints[index], nodeId: `entry:${entry.id}` })),
    }
  }, [entries])

  const selectedNode = [...graph.metadata, ...graph.entries].find((node) =>
    node.id === selectedId || node.nodeId === selectedId)
  const relatedEntries = selectedNode
    ? selectedNode.entryIds
      ? entries.filter((entry) => selectedNode.entryIds.includes(entry.id))
      : entries.filter((entry) => entry.id === selectedNode.id)
    : []
  const highlightedIds = new Set(relatedEntries.map((entry) => entry.id))

  if (error) return <p className="form-error" role="alert">{error}</p>
  if (!entries.length) return <p className="empty-state">Добавьте записи, чтобы увидеть связи.</p>

  return (
    <div className="mind-map">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Граф связей дневника">
        {graph.entries.flatMap((entry) => {
          const targets = graph.metadata.filter((node) => node.entryIds.includes(entry.id))
          return targets.map((target) => (
            <line
              key={`${entry.id}-${target.id}`}
              x1={entry.x}
              y1={entry.y}
              x2={target.x}
              y2={target.y}
              className={highlightedIds.has(entry.id) ? 'mind-map-line is-highlighted' : 'mind-map-line'}
            />
          ))
        })}
        {graph.metadata.map((node) => (
          <g
            className={`mind-map-node mind-map-${node.type}${selectedId === node.id ? ' is-selected' : ''}`}
            key={node.id}
            role="button"
            tabIndex="0"
            onClick={() => setSelectedId(node.id)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') setSelectedId(node.id)
            }}
          >
            <circle cx={node.x} cy={node.y} r="23" />
            <text x={node.x} y={node.y + 39}>{node.label.slice(0, 20)}</text>
            <title>{node.label}</title>
          </g>
        ))}
        {graph.entries.map((entry) => (
          <g
            className={`mind-map-node mind-map-entry${selectedId === entry.nodeId ? ' is-selected' : ''}${highlightedIds.size && highlightedIds.has(entry.id) ? ' is-related' : ''}`}
            key={entry.nodeId}
            role="button"
            tabIndex="0"
            onClick={() => setSelectedId(entry.nodeId)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') setSelectedId(entry.nodeId)
            }}
          >
            <circle cx={entry.x} cy={entry.y} r="15" />
            <text x={entry.x} y={entry.y + 31}>{entry.id}</text>
            <title>{entry.title}</title>
          </g>
        ))}
      </svg>
      {selectedNode && (
        <section className="mind-map-results" aria-live="polite">
          <h3>Записи: {selectedNode.label || selectedNode.title}</h3>
          {relatedEntries.map((entry) => (
            <article key={entry.id}>
              <time dateTime={entry.date}>{entry.date}</time>
              <strong>{entry.title}</strong>
              <p>{entry.content}</p>
            </article>
          ))}
        </section>
      )}
    </div>
  )
}

export default MindMap
