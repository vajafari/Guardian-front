export type UploadErrorCode = 'invalid-type' | 'too-large' | 'network-error' | 'unknown';

export class UploadError extends Error {
  code: UploadErrorCode;

  constructor(code: UploadErrorCode) {
    super(code);
    this.code = code;
    this.name = 'UploadError';
  }
}
