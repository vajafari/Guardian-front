import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HiOutlineCamera, HiOutlineUser } from 'react-icons/hi';
import type { BlobUrl } from '../hooks/useBlobUrl';
import { NativeSelect } from './NativeSelect';
import { Button, FormItem, Spinner } from './ui';

/** The picture is cut out of the middle of the camera's frame, upright like a face, and made no larger than this. */
const PHOTO_WIDTH = 480;
const PHOTO_HEIGHT = 640;
const PHOTO_JPEG_QUALITY = 0.92;

type WebcamError = 'not-supported' | 'not-allowed' | 'not-found' | 'busy' | 'stopped' | 'failed';

const errorOf = (err: unknown): WebcamError => {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'not-allowed';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'not-found';
  return name === 'NotReadableError' || name === 'AbortError' ? 'busy' : 'failed';
};

const stopStream = (stream: MediaStream | null) => stream?.getTracks().forEach((track) => track.stop());

/**
 * A photo of somebody's face that is taken here with the camera of this device; a file cannot be chosen. The camera is on only between «turn on» and the photo.
 * The form keeps the photo and hands back what to show: the one just taken or the saved one.
 * A browser gives the camera only to a page opened with https, or from this computer itself (localhost).
 */
export function WebcamPhotoField({ photo, alt, onCapture }: {
  photo: BlobUrl;
  alt: string;
  onCapture: (photo: Blob) => void;
}) {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement>(null);
  /** The latest wish for the camera: one that is answered after the field has gone, or after another camera was chosen, is turned off again. */
  const requestRef = useRef(0);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState('');
  const [error, setError] = useState<WebcamError | null>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      // The field is often at the lower edge of a form that scrolls.
      videoRef.current.scrollIntoView({ block: 'nearest' });
    }
    const track = stream?.getVideoTracks()[0];
    // The camera was unplugged, or the user took the permission back.
    const handleEnded = () => {
      setStream(null);
      setError('stopped');
    };
    track?.addEventListener('ended', handleEnded);
    return () => {
      track?.removeEventListener('ended', handleEnded);
      stopStream(stream);
    };
  }, [stream]);

  useEffect(() => () => {
    requestRef.current += 1;
  }, []);

  const start = async (wantedCameraId: string) => {
    requestRef.current += 1;
    const request = requestRef.current;
    setError(null);
    setIsPlaying(false);
    // Some devices do not open a second camera while the first one is on.
    stopStream(stream);
    setStream(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('not-supported');
      return;
    }
    setIsStarting(true);
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        // On a phone or a tablet the staff points the camera on its back at the guest.
        video: { ...(wantedCameraId ? { deviceId: { exact: wantedCameraId } } : { facingMode: 'environment' }), width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      // The browser names the cameras only after the permission.
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (requestRef.current !== request) {
        stopStream(nextStream);
        return;
      }
      setCameras(devices.filter(({ kind }) => kind === 'videoinput'));
      setCameraId(nextStream.getVideoTracks()[0].getSettings().deviceId ?? '');
      setStream(nextStream);
    } catch (err) {
      if (requestRef.current === request) setError(errorOf(err));
    } finally {
      if (requestRef.current === request) setIsStarting(false);
    }
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video) return;
    // The same part of the frame as the preview shows (`object-cover`).
    const scale = Math.min(video.videoWidth / PHOTO_WIDTH, video.videoHeight / PHOTO_HEIGHT);
    const [width, height] = [PHOTO_WIDTH * scale, PHOTO_HEIGHT * scale];
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(Math.min(width, PHOTO_WIDTH));
    canvas.height = Math.round(Math.min(height, PHOTO_HEIGHT));
    canvas.getContext('2d')?.drawImage(video, (video.videoWidth - width) / 2, (video.videoHeight - height) / 2, width, height, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) {
        setError('failed');
        return;
      }
      setStream(null);
      onCapture(blob);
    }, 'image/jpeg', PHOTO_JPEG_QUALITY);
  };

  return (
    <div className="flex min-w-0 flex-wrap items-start gap-4 @sm:col-span-2">
      <div className="relative flex aspect-[3/4] w-48 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-gray-50 dark:border-gray-600 dark:bg-gray-700">
        {stream ? (
          <>
            <video ref={videoRef} autoPlay playsInline muted aria-label={t('webcam.preview')} className="size-full object-cover" onPlaying={() => setIsPlaying(true)} />
            <div aria-hidden className="pointer-events-none absolute inset-x-[16%] inset-y-[14%] rounded-[50%] border-2 border-dashed border-white/80" />
          </>
        ) : isStarting || photo.status === 'loading' ? <Spinner size={24} />
          : photo.url ? <img src={photo.url} alt={alt} className="size-full object-cover" />
            // The icon set hides its icons from a screen reader; this one is the only sign that there is no photo.
            : <HiOutlineUser className="text-5xl text-gray-300 dark:text-gray-500" aria-hidden={false} aria-label={t('webcam.noPhoto')} role="img" />}
      </div>
      <div className="flex min-w-0 flex-1 basis-48 flex-col items-start gap-3">
        {stream ? <Button type="button" variant="solid" size="sm" icon={<HiOutlineCamera />} disabled={!isPlaying} onClick={capture}>{t('webcam.capture')}</Button>
          : (
            <Button type="button" size="sm" icon={<HiOutlineCamera />} disabled={isStarting} onClick={() => start(cameraId)}>
              {t(photo.url ? 'webcam.retake' : 'webcam.turnOn')}
            </Button>
          )}
        {stream && cameras.length > 1 && (
          <FormItem label={t('webcam.camera')} htmlFor="webcamCamera" className="mb-0 w-full max-w-xs">
            <NativeSelect id="webcamCamera" value={cameraId} onChange={(event) => start(event.target.value)}>
              {cameras.map(({ deviceId, label }, index) => <option key={deviceId} value={deviceId}>{label || t('webcam.cameraNumber', { number: index + 1 })}</option>)}
            </NativeSelect>
          </FormItem>
        )}
        {stream && <p className="text-xs text-gray-500 dark:text-gray-400">{t('webcam.hint')}</p>}
        {photo.status === 'failed' && !stream && <p role="alert" className="text-xs text-error">{t('webcam.errors.load-failed')}</p>}
        {error && <p role="alert" className="text-xs text-error">{t(`webcam.errors.${error}`)}</p>}
      </div>
    </div>
  );
}
