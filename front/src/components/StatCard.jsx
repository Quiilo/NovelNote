import Icon from './Icon'

export default function StatCard({ icon, label, value, note, tone }) {
  return (
    <article className={`stat-card stat-${tone}`}>
      <div className="stat-top"><span className="stat-icon"><Icon name={icon} size={19} /></span><span className="stat-label">{label}</span></div>
      <strong className="stat-value">{value}</strong>
      <span className="stat-note">{note}</span>
    </article>
  )
}
