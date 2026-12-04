import Icon from './Icon'

export default function Toast({ toast, onClose }) {
  return (
    <div className={`toast toast-${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'} aria-live={toast.kind === 'error' ? 'assertive' : 'polite'}>
      <span className="toast-icon"><Icon name={toast.kind === 'error' ? 'close' : 'check'} size={17} /></span>
      <span>{toast.text}</span>
      <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={onClose}><Icon name="close" size={16} /></button>
    </div>
  )
}
