/** Says plainly that what you see is sample content, while the database isn't set up. Remove with src/lib/demo.ts. */
export function DemoNote() {
  return (
    <p className="notice" role="note">
      <span>
        <strong>Sample projects.</strong> So you can try every screen, these come from the designs and you see them as Ben.
        Changes aren’t saved yet: your own projects arrive with the database.
      </span>
    </p>
  );
}
