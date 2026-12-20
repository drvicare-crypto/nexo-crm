import type {
  ConversationStatus,
  Priority,
} from '../types/models';

const STATUS_LABELS: Record<ConversationStatus, string> = {
  abierta: 'Abierta',
  pendiente: 'Pendiente',
  resuelta: 'Resuelta',
};

export function StatusBadge({ status }: { status: ConversationStatus }) {
  return <span className={`badge badge-status-${status}`}>{STATUS_LABELS[status]}</span>;
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const labels: Record<Priority, string> = {
    alta: 'Alta',
    media: 'Media',
    baja: 'Baja',
  };
  return (
    <span className={`badge badge-priority-${priority}`}>
      Prioridad {labels[priority]}
    </span>
  );
}

export function ChannelBadge({ channel }: { channel: string }) {
  return <span className="badge badge-channel">{channel}</span>;
}
