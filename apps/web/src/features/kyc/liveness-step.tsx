'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';

const UNSUPPORTED_MESSAGE =
  'Camera access is not supported in this browser. You can still continue with the liveness check.';
const DENIED_MESSAGE =
  'Camera permission was denied or unavailable. Allow camera access in your browser settings, then try again.';

interface LivenessStepProps {
  onSubmit: () => void;
  isSubmitting: boolean;
  submitError: unknown;
}

function errorMessage(error: unknown): string | null {
  if (!error) return null;
  return error instanceof Error && error.message ? error.message : 'Liveness verification failed.';
}

export function LivenessStep({ onSubmit, isSubmitting, submitError }: LivenessStepProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [captured, setCaptured] = useState(false);
  const errorMessageValue = errorMessage(submitError) ?? cameraError;

  // Free the previous preview's memory whenever it is replaced or the step unmounts.
  useEffect(() => {
    if (!capturedPreview) return;
    return () => URL.revokeObjectURL(capturedPreview);
  }, [capturedPreview]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!navigator.mediaDevices?.getUserMedia) {
      Promise.resolve().then(() => {
        if (!cancelled) {
          setCameraError(UNSUPPORTED_MESSAGE);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setCameraError(null);
        setCameraReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError(DENIED_MESSAGE);
        }
      });

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const handleTakeShot = async () => {
    if (captured) {
      onSubmit();
      return;
    }

    const video = videoRef.current;
    // The backend performs the liveness check; without a camera there is nothing to capture.
    if (!video || !cameraReady) {
      onSubmit();
      return;
    }

    const canvas = document.createElement('canvas');
    const size = Math.min(video.videoWidth || 640, video.videoHeight || 640);
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) return;

    const sx = ((video.videoWidth || size) - size) / 2;
    const sy = ((video.videoHeight || size) - size) / 2;
    context.drawImage(video, sx, sy, size, size, 0, 0, size, size);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((value) => resolve(value), 'image/jpeg', 0.9),
    );
    if (!blob) return;

    setCaptured(true);
    setCapturedPreview(URL.createObjectURL(blob));
    stopCamera();
    onSubmit();
  };

  const handleRetake = () => {
    setCaptured(false);
    setCapturedPreview(null);
    setCameraError(null);
    window.location.reload();
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-ink">
          Biometric Liveness Verification
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Ensure you are in good lighting. Look directly into the camera frame.
        </p>
      </div>

      {errorMessageValue && (
        <div
          role="alert"
          className="rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-strong"
        >
          {errorMessageValue}
        </div>
      )}

      {/* Camera preview frame matching KYC-3.png */}
      <div className="flex flex-col items-center">
        <div className="relative flex h-64 w-full items-center justify-center overflow-hidden rounded-2xl bg-surface-muted">
          <div className="relative h-52 w-52 overflow-hidden rounded-full border-4 border-success bg-ink shadow-md">
            {capturedPreview ? (
              <img
                src={capturedPreview}
                alt="Captured selfie"
                className="h-full w-full object-cover"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                aria-label="Camera preview"
                className="h-full w-full -scale-x-100 object-cover"
              />
            )}
          </div>
        </div>
        <p className="mt-3 text-xs font-medium text-ink-label">
          Position your face inside the oval
        </p>
      </div>

      <div className="space-y-2.5">
        <Button type="button" fullWidth isLoading={isSubmitting} onClick={handleTakeShot}>
          {captured ? 'Submit selfie' : 'Take shot'}
        </Button>

        <div className="flex items-center justify-center gap-4 text-xs text-ink-muted">
          {captured ? (
            <button
              type="button"
              onClick={handleRetake}
              className="font-medium text-brand hover:underline"
            >
              Retake photo
            </button>
          ) : cameraError ? (
            <button
              type="button"
              onClick={handleRetake}
              className="font-medium text-brand hover:underline"
            >
              Try camera again
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
