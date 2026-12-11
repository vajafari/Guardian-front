import { AxiosError } from 'axios';
import { httpClient } from './httpClient';
import { UPLOAD_ENDPOINTS } from './config';
import { extractErrorCodes } from './errorCodes';
import { UploadError } from '../types/upload';

const UPLOADED_EXTENSION_FILE_IS_NOT_VALID = 12;
const UPLOADED_FILE_MAX_SIZE_EXCEEDED = 13;

function mapUploadError(err: unknown): UploadError {
  if (!(err instanceof AxiosError)) return new UploadError('unknown');
  if (!err.response) return new UploadError('network-error');
  const errorCodes = extractErrorCodes(err.response.data);
  if (errorCodes.includes(UPLOADED_EXTENSION_FILE_IS_NOT_VALID)) return new UploadError('invalid-type');
  if (errorCodes.includes(UPLOADED_FILE_MAX_SIZE_EXCEEDED)) return new UploadError('too-large');
  return new UploadError('unknown');
}

/**
 * Uploads an image (png, jpg, jpeg, gif; at most 2 MB) to the backend's temp folder and returns its temp path, which a later
 * save takes over (e.g. Person/Update with ImagePath and IsImageChanged). The backend only reads the file name from the path.
 */
export async function uploadImage(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  try {
    const { data } = await httpClient.post<string>(UPLOAD_ENDPOINTS.image, form);
    return data;
  } catch (err) {
    throw mapUploadError(err);
  }
}
