import { useCallback, useEffect, useRef, useState } from "react";

export interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

export type MicPermissionState = "unknown" | "granted" | "denied" | "error";

export function useAudioRecorder() {
  const [devices, setDevices] = useState<AudioDeviceOption[]>([]);
  const [permission, setPermission] = useState<MicPermissionState>("unknown");
  const [micError, setMicError] = useState<string | null>(null);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workletRef = useRef<AudioWorkletNode | null>(null);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const inputs = list
        .filter((d) => d.kind === "audioinput")
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${idx + 1}`,
        }));
      setDevices(inputs);
    } catch {
      // Ignore enumeration errors before permission is granted
    }
  }, []);

  useEffect(() => {
    refreshDevices();
  }, [refreshDevices]);

  const stopCapture = useCallback(async () => {
    if (workletRef.current) {
      try {
        workletRef.current.port.postMessage({ type: "flush" });
        workletRef.current.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      workletRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (audioCtxRef.current) {
      try {
        await audioCtxRef.current.close();
      } catch {
        // Ignore close errors
      }
      audioCtxRef.current = null;
    }

    setAnalyserNode(null);
  }, []);

  const setPaused = useCallback((paused: boolean) => {
    if (workletRef.current) {
      workletRef.current.port.postMessage({ type: "setPaused", paused });
    }
  }, []);

  const startCapture = useCallback(
    async (
      onPcmChunk: (buffer: ArrayBuffer) => void,
      deviceId?: string
    ): Promise<boolean> => {
      setMicError(null);

      if (!navigator.mediaDevices?.getUserMedia) {
        setPermission("error");
        setMicError(
          "Your browser does not support microphone capture (getUserMedia)."
        );
        return false;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: deviceId ? { exact: deviceId } : undefined,
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;
        setPermission("granted");
        await refreshDevices();

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;

        const audioCtx = new AudioCtx();
        audioCtxRef.current = audioCtx;

        if (audioCtx.state === "suspended") {
          await audioCtx.resume();
        }

        await audioCtx.audioWorklet.addModule("/audio-processor.js");

        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.78;

        const worklet = new AudioWorkletNode(audioCtx, "pcm16-processor");
        worklet.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
          if (event.data instanceof ArrayBuffer && event.data.byteLength > 0) {
            onPcmChunk(event.data);
          }
        };

        // Silent gain node keeps AudioWorklet graph active without speaker feedback
        const silentGain = audioCtx.createGain();
        silentGain.gain.value = 0;

        source.connect(analyser);
        analyser.connect(worklet);
        worklet.connect(silentGain);
        silentGain.connect(audioCtx.destination);

        workletRef.current = worklet;
        setAnalyserNode(analyser);
        return true;
      } catch (err) {
        await stopCapture();
        const domErr = err as DOMException;
        if (
          domErr?.name === "NotAllowedError" ||
          domErr?.name === "PermissionDeniedError"
        ) {
          setPermission("denied");
          setMicError(
            "Microphone access was denied. Please allow microphone permissions in your browser settings and try again."
          );
        } else if (domErr?.name === "NotFoundError") {
          setPermission("error");
          setMicError(
            "No microphone device was detected. Connect a microphone and try again."
          );
        } else {
          setPermission("error");
          setMicError(
            domErr?.message || "Failed to initialize microphone AudioWorklet."
          );
        }
        return false;
      }
    },
    [refreshDevices, stopCapture]
  );

  useEffect(() => {
    return () => {
      void stopCapture();
    };
  }, [stopCapture]);

  return {
    devices,
    permission,
    micError,
    analyserNode,
    startCapture,
    setPaused,
    stopCapture,
  };
}
