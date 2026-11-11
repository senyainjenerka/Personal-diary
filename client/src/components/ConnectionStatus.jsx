function ConnectionStatus({ status, activeSessions, notifications }) {
  const labels = {
    connected: 'Connected',
    reconnecting: 'Reconnecting',
    disconnected: 'Disconnected',
  }

  return (
    <div className="realtime-panel">
      <p className={`connection-status connection-${status}`} role="status">
        <span className="connection-indicator" aria-hidden="true" />
        {labels[status]} · активных сессий: {activeSessions}
      </p>
      <div className="realtime-notifications" aria-live="polite">
        {notifications.map(({ id, message }) => (
          <p className="realtime-toast" key={id}>{message}</p>
        ))}
      </div>
    </div>
  )
}

export default ConnectionStatus
