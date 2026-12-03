/** Success or error feedback inside an account card. */
export default function Notice({ notice }) {
  if (!notice) return null;
  return <div className={`form-alert ${notice.ok ? 'success' : 'error'}`} role={notice.ok ? 'status' : 'alert'}>{notice.text}</div>;
}
