// Blank cards that hold the page's shape while a request is in flight. They are hidden
// from screen readers, which hear the status message instead.

// One ruled line of placeholder text
function Bone({ width }) {
  return <span className="bone" style={{ width }} />;
}

export function BookGridSkeleton() {
  return (
    <>
      <p role="status" className="visually-hidden">
        Loading books…
      </p>
      <p aria-hidden="true">
        <Bone width="4.5rem" />
      </p>
      <ul className="grid" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <li key={index} className="card skeleton">
            <Bone width="75%" />
            <Bone width="50%" />
            <Bone width="38%" />
            <Bone width="55%" />
          </li>
        ))}
      </ul>
    </>
  );
}

export function BookDetailSkeleton() {
  return (
    <>
      <p role="status" className="visually-hidden">
        Loading book…
      </p>
      <div className="card card-large skeleton" aria-hidden="true">
        <Bone width="60%" />
        <Bone width="30%" />
        <Bone width="45%" />
        <Bone width="40%" />
        <Bone width="25%" />
        <Bone width="35%" />
      </div>
    </>
  );
}
