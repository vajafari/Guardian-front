/** EntityTypeEnumeration of the entities that take tags; only the person does for now. */
export const TAG_ENTITY_PERSON = 1;

/** TagTypeEnumeration: 0 text box, 1 combo box, 2 check box, 3 radio buttons; labels in persons.tags.types.<value>. */
export type TagType = 0 | 1 | 2 | 3;

/** A tag definition (Tag/GetByEntityType). */
export interface Tag {
  id: string;
  tagNumber: number;
  title: string;
  isActive: boolean;
  tagType: TagType;
  entityType: number;
  /** Choices of a combo box / radio tag, one per line or comma separated (see tagChoices). */
  tagValues: string | null;
}

/** A tag's value on one entity (Tag/GetTagValuesByEntityIdAndType). */
export interface EntityTagValue {
  id: string;
  entityId: string;
  entityType: number;
  tagId: string;
  tagValue: string;
}

/** One value of Tag/SaveTagValue: a new value carries the empty GUID. */
export interface EntityTagValueSave {
  id: string;
  entityId: string;
  tagId: string;
  tagValue: string;
}

export type TagErrorCode = 'tag-not-found' | 'value-required' | 'not-found' | 'forbidden' | 'network-error' | 'unknown';

export class TagError extends Error {
  code: TagErrorCode;

  constructor(code: TagErrorCode) {
    super(code);
    this.code = code;
    this.name = 'TagError';
  }
}
