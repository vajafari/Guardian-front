import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { TAG_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { TagError, type EntityTagValue, type EntityTagValueSave, type Tag } from '../types/tag';

const MODEL_VALIDATION = 15;
const TAG_STATUS_TAG_NOT_FOUND = 2002;
const TAG_STATUS_TAG_VALUE_IS_NOT_VALID = 2007;
const PERSON_STATUS_PERSON_NOT_FOUND = 6001;

function mapTagError(err: unknown): TagError {
  if (!(err instanceof AxiosError)) return new TagError('unknown');
  if (!err.response) return new TagError('network-error');
  if (err.response.status === 403) return new TagError('forbidden');
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(TAG_STATUS_TAG_NOT_FOUND)) return new TagError('tag-not-found');
  if (errorCodes.includes(TAG_STATUS_TAG_VALUE_IS_NOT_VALID) || errorCodes.includes(MODEL_VALIDATION)) return new TagError('value-required');
  if (errorCodes.includes(PERSON_STATUS_PERSON_NOT_FOUND)) return new TagError('not-found');
  return new TagError('unknown');
}

/** Every tag of an entity type, active or not. */
export async function getTags(entityType: number): Promise<Tag[]> {
  try {
    const { data } = await httpClient.get<Tag[]>(TAG_ENDPOINTS.getByEntityType(entityType));
    return data ?? [];
  } catch (err) {
    throw mapTagError(err);
  }
}

export async function getTagValues(entityType: number, entityId: string): Promise<EntityTagValue[]> {
  try {
    const { data } = await httpClient.get<EntityTagValue[]>(TAG_ENDPOINTS.getValues(entityType, entityId));
    return data ?? [];
  } catch (err) {
    throw mapTagError(err);
  }
}

/** Replaces all tag values of the entity with `values` (an empty list clears them). */
export async function saveTagValues(entityType: number, entityId: string, values: EntityTagValueSave[]): Promise<void> {
  try {
    await httpClient.post(TAG_ENDPOINTS.saveValues(entityType), { entityIds: [entityId], values });
  } catch (err) {
    throw mapTagError(err);
  }
}
