/** A message about something that went wrong or needs attention. */
export function Notice({ tone = 'bad', children, action }) {
  return (
    <div className={`notice notice-${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>
      <p>{children}</p>
      {action}
    </div>
  );
}
