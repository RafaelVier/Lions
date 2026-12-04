import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, CameraOff, QrCode } from 'lucide-react';
import { Alert, Button, Modal, TextField } from '@/components/ui';

// BarcodeDetector ainda não está nos tipos do TypeScript (existe no Chrome/Edge/Android).
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorLike;

function getDetectorConstructor(): BarcodeDetectorConstructor | null {
  const candidate = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
    .BarcodeDetector;
  return typeof candidate === 'function' ? candidate : null;
}

function cameraScanSupported(): boolean {
  return getDetectorConstructor() !== null && !!navigator.mediaDevices?.getUserMedia;
}

const SCAN_INTERVAL_MS = 300;

// RF04: lê o QR Code da etiqueta pela câmera; sem suporte, digita-se o número de patrimônio.
// Quem usa monta o componente só enquanto a leitura está aberta: ao desmontar, a câmera desliga.
export function QrScannerDialog({
  onClose,
  onDetected,
}: {
  onClose(): void;
  onDetected(code: string): void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manual, setManual] = useState('');
  const supported = cameraScanSupported();

  const releaseCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const stop = useCallback(() => {
    releaseCamera();
    setScanning(false);
  }, [releaseCamera]);

  useEffect(() => releaseCamera, [releaseCamera]);

  useEffect(() => {
    if (!scanning) return;
    const Detector = getDetectorConstructor();
    const video = videoRef.current;
    if (!Detector || !video) return;
    const detector = new Detector({ formats: ['qr_code'] });
    let cancelled = false;
    const timer = setInterval(() => {
      if (cancelled || video.readyState < 2) return;
      detector
        .detect(video)
        .then((codes) => {
          const code = codes[0]?.rawValue?.trim();
          if (code && !cancelled) {
            cancelled = true;
            stop();
            onDetected(code);
          }
        })
        .catch(() => {
          // quadro ilegível: tenta no próximo
        });
    }, SCAN_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [scanning, onDetected, stop]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setScanning(true);
    } catch {
      setCameraError('Não foi possível usar a câmera. Verifique a permissão ou digite o código.');
      stop();
    }
  };

  const submitManual = (event: FormEvent) => {
    event.preventDefault();
    const code = manual.trim();
    if (!code) return;
    setManual('');
    onDetected(code);
  };

  return (
    <Modal
      open
      title="Ler QR Code"
      description="Aponte a câmera para a etiqueta do equipamento ou digite o número de patrimônio."
      onClose={onClose}
      size="sm"
    >
      <div className="flex flex-col gap-4">
        {supported ? (
          <div className="flex flex-col gap-2">
            <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-ink/90">
              <video
                ref={videoRef}
                muted
                playsInline
                aria-label="Imagem da câmera"
                className={scanning ? 'size-full object-cover' : 'hidden'}
              />
              {!scanning && (
                <div className="flex size-full flex-col items-center justify-center gap-2 text-on-primary/80">
                  <QrCode aria-hidden="true" className="size-14" />
                  <p className="text-xs">A câmera está desligada</p>
                </div>
              )}
              {scanning && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-10 rounded-xl border-2 border-accent"
                />
              )}
            </div>
            {scanning ? (
              <Button
                variant="secondary"
                onClick={stop}
                iconLeft={<CameraOff className="size-4" />}
              >
                Desligar câmera
              </Button>
            ) : (
              <Button onClick={() => void startCamera()} iconLeft={<Camera className="size-4" />}>
                Usar câmera
              </Button>
            )}
            {cameraError && <Alert tone="warning">{cameraError}</Alert>}
          </div>
        ) : (
          <Alert tone="info">
            Este navegador não lê QR Code pela câmera. Digite o número de patrimônio impresso na
            etiqueta.
          </Alert>
        )}

        <form onSubmit={submitManual} className="flex items-end gap-2">
          <div className="flex-1">
            <TextField
              label="Número de patrimônio"
              placeholder="ex: LCM-CR-0001 ou PT-0001"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              autoComplete="off"
            />
          </div>
          <Button type="submit" disabled={!manual.trim()}>
            Buscar
          </Button>
        </form>
      </div>
    </Modal>
  );
}
