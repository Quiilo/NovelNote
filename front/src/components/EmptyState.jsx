import Icon from './Icon'

export default function EmptyState({ icon, title, message, action }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name={icon} size={23} /></span>
      <h3>{title}</h3>
      <p>{message}</p>
      {action}
    </div>
  )
}
