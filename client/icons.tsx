export function Icons() {
  return (
    <svg
      width="0"
      height="0"
      style={{ position: 'absolute' }}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <symbol id="replay" viewBox="0 0 24 24">
          <path d="M3 10a9 9 0 1 1 2 8M3 4v6h6" />
          <path d="M12 8v5l3 1.5" />
        </symbol>
        <symbol id="play" viewBox="0 0 24 24">
          <path fill="currentColor" stroke="none" d="M6 4q0-2 2-1l13 8q1.5 1 0 2L8 21q-2 1-2-1z" />
        </symbol>
        <symbol id="spark" viewBox="0 0 24 24">
          <path d="M10 3c1.4 6.7 3.2 8.6 9 10-5.8 1.1-7.5 3-9 9-1.2-6-3-7.8-8-9C7 11.5 8.8 9.7 10 3zM19 2v6M16 5h6" />
        </symbol>
        <symbol id="list" viewBox="0 0 24 24">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M3 9h18M9 10v9M3 14h18" />
        </symbol>
        <symbol id="clock" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l4 2" />
        </symbol>
        <symbol id="next" viewBox="0 0 24 24">
          <path d="M4 12h16m-6-6 6 6-6 6" />
        </symbol>
        <symbol id="info" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 7.5v.5" />
        </symbol>
        <symbol id="predict" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="12" cy="12" r="1" />
        </symbol>
        <symbol id="chat" viewBox="0 0 24 24">
          <path d="M4 5q0-2 2-2h12q3 0 3 3v9q0 2-3 2h-8l-6 4zM8 8h9m-9 4h5" />
        </symbol>
        <symbol id="signal" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <path d="M7.5 7.5a6.5 6.5 0 0 0 0 9m9-9a6.5 6.5 0 0 1 0 9M4.5 4.5a10.6 10.6 0 0 0 0 15m15-15a10.6 10.6 0 0 1 0 15" />
        </symbol>
        <symbol id="close" viewBox="0 0 24 24">
          <path d="m6 6 12 12M6 18 18 6" />
        </symbol>
      </defs>
    </svg>
  )
}
export function Team({ kites }: { kites: boolean }) {
  return kites ? (
    <svg className="kite" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M20 1 4 5l-2 11 12 2z" />
      <path fill="#063e34" d="M4 5 14 17l2-6zM2 16 20 1 9 13z" />
      <path d="M4 15Q0 22 10 22" stroke="currentColor" strokeWidth="2" fill="none" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 16" aria-hidden="true">
      <path
        d="M0 8Q7-5 17 4 12 2 11 7T20 10Q15 16 8 12T0 12M0 14Q5 12 10 14T20 13"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  )
}
