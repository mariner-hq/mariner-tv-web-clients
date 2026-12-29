import { Icon } from '../Icon.tsx'

interface Props {
  icon: 'play' | 'pause' | 'rewind' | 'forward' | 'next' | 'stop'
  label: string
  action: () => void
}

export function Transport({ icon, label, action }: Props) {
  return <button class="transport" aria-label={label} onClick={action}>
    <Icon name={icon} />
    {(icon === 'rewind' || icon === 'forward') && <b aria-hidden="true">10</b>}
    <span>{label}</span>
  </button>
}
