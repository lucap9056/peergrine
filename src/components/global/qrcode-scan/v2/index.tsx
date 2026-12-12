import { prepareZXingModule, Scanner } from "@yudiel/react-qr-scanner";
import { BarcodeDetector } from "barcode-detector/ponyfill";
import { Camera } from "lucide-react";
import type React from "react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Err, Ok, type Result } from "resultant.js/rustify";
import zxingWasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import * as m from "#/paraglide/messages.js";
import EventDispatcher from "#/utils/event-dispatcher";

import styles from "./style.module.scss";

prepareZXingModule({ overrides: { locateFile: () => zxingWasmUrl } });

const CAMERA_CONSTRAINTS: MediaTrackConstraints = {
  facingMode: "environment",
  width: { min: 320, ideal: 1280 },
  height: { min: 240, ideal: 720 },
};

type EventDefinitions = {
  StateChanged: { detail: { id?: string } };
};

export type QRCodeScanEvent<T extends keyof EventDefinitions> =
  EventDefinitions[T];

const QRCodeScanContext = createContext<QRCodeScan | null>(null);

export const useQRCodeScan = (): QRCodeScan => {
  const context = useContext(QRCodeScanContext);
  if (!context) {
    throw new Error("useQRCodeScan 必須在 QRCodeScanProvider 內使用");
  }
  return context;
};

export default class QRCodeScan extends EventDispatcher<EventDefinitions> {
  public static readonly Provider: React.FC<{ children: React.ReactNode }> = ({
    children,
  }) => {
    const [qrcodeScan] = useState(() => new QRCodeScan());

    return (
      <QRCodeScanContext.Provider value={qrcodeScan}>
        {children}
      </QRCodeScanContext.Provider>
    );
  };

  public static readonly Component: React.FC = () => {
    const qrCodeScan = useQRCodeScan();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [currentId, setCurrentId] = useState<string>();
    const [isCameraOpen, setCameraOpen] = useState(false);
    const [scanResult, setScanResult] = useState<string>();
    const [errorMessage, setErrorMessage] = useState<string>();

    useEffect(() => {
      const stateChangedHandler = (e: QRCodeScanEvent<"StateChanged">) => {
        setCurrentId(e.detail.id);
        setCameraOpen(false);
        setScanResult(undefined);
        setErrorMessage(undefined);
      };

      qrCodeScan.on("StateChanged", stateChangedHandler);

      return () => {
        qrCodeScan.off("StateChanged", stateChangedHandler);
      };
    }, [qrCodeScan]);

    if (currentId === undefined) {
      return null;
    }

    const handleDecoded = (decodedText: string) => {
      try {
        const code = new URL(decodedText).searchParams.get("code");
        if (!code) throw new Error();

        setScanResult(code);
        setErrorMessage(undefined);
      } catch {
        setScanResult(undefined);
        setErrorMessage(m.qrcode_scan_error_invalid());
      }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;

      try {
        const detector = new BarcodeDetector({ formats: ["qr_code"] });
        const [barcode] = await detector.detect(file);

        if (barcode) {
          handleDecoded(barcode.rawValue);
        } else {
          setScanResult(undefined);
          setErrorMessage(m.qrcode_scan_error_not_found());
        }
      } catch (err) {
        setErrorMessage((err as Error).message);
      }
    };

    const handleConfirm = () => {
      if (scanResult) qrCodeScan.scanned(currentId, scanResult);
    };

    const handleCancel = () => {
      qrCodeScan.abort(currentId, new Error(m.qrcode_scan_error_cancel()));
    };

    return (
      <div className={styles.qrcodescan}>
        <div className={styles.qrcodescan_main}>
          <div className={styles.qrcodescan_scanner}>
            {isCameraOpen ? (
              <Scanner
                constraints={CAMERA_CONSTRAINTS}
                formats={["qr_code"]}
                paused={scanResult !== undefined}
                sound={false}
                onScan={([barcode]) => handleDecoded(barcode.rawValue)}
                onError={(err) => setErrorMessage(err.message)}
              />
            ) : (
              <button
                className={styles.qrcodescan_open_camera}
                onClick={() => setCameraOpen(true)}
              >
                <Camera size={48} />
                <span>{m.qrcode_scan_open_camera()}</span>
              </button>
            )}
            {scanResult && (
              <div className={styles.qrcodescan_result}>{scanResult}</div>
            )}
          </div>
          {errorMessage && (
            <div className={styles.qrcodescan_error}>{errorMessage}</div>
          )}
          <div className={styles.qrcodescan_options}>
            <button className={styles.qrcodescan_option} onClick={handleCancel}>
              {m.qrcode_scan_cancel()}
            </button>
            <button
              className={styles.qrcodescan_option}
              onClick={() => fileInputRef.current?.click()}
            >
              {m.qrcode_scan_upload()}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={handleFileChange}
            />
            {scanResult && (
              <button
                className={styles.qrcodescan_option}
                onClick={handleConfirm}
              >
                {m.qrcode_scan_confirm()}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  private requests: Map<string, (result: Result<string, Error>) => void> =
    new Map();
  private displayed = false;

  public display(id: string): Promise<Result<string, Error>> {
    return new Promise((resolve) => {
      this.requests.set(id, resolve);
      if (!this.displayed) {
        this.displayed = true;
        this.emit("StateChanged", { detail: { id } });
      }
    });
  }

  public scanned(id: string, result: string): void {
    const callback = this.requests.get(id);

    if (callback) {
      this.requests.delete(id);

      if (this.requests.size) {
        this.emit("StateChanged", {
          detail: {
            id: Array.from(this.requests.keys())[0],
          },
        });
      } else {
        this.emit("StateChanged", { detail: {} });
        this.displayed = false;
      }

      callback(Ok(result));
    }
  }

  public abort(id: string, err: Error): void {
    const callback = this.requests.get(id);

    if (callback) {
      this.requests.delete(id);

      if (this.requests.size) {
        this.emit("StateChanged", {
          detail: {
            id: Array.from(this.requests.keys())[0],
          },
        });
      } else {
        this.emit("StateChanged", { detail: {} });
        this.displayed = false;
      }

      callback(Err(err));
    }
  }
}
