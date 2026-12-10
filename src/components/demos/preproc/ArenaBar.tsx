/** A small horizontal bar for arena cards. */
export default function ArenaBar(props: { value: number; max: number; color: string }) {
  const w = Math.max(0, Math.min(1, props.value / (props.max || 1)));
  return (
    <div style={{ height: 8, background: 'var(--border)', borderRadius: 4, overflow: 'hidden', margin: '2px 0 8px' }}>
      <div style={{ width: `${100 * w}%`, height: '100%', background: props.color }} />
    </div>
  );
}
