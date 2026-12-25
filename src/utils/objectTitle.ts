/**
 * The heading of an edit form names the object being edited: "Edit elevator - Freight elevator A".
 * `name` is the saved title of the object (not what is being typed); without one the plain heading stays.
 */
export function withObjectName(heading: string, name?: string | number | null): string {
  const text = name == null ? '' : String(name).trim();
  return text ? `${heading} - ${text}` : heading;
}
