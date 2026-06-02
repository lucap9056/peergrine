import { Html5QrcodeScanner, Html5QrcodeScanType } from "html5-qrcode";
import type React from "react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Err, Ok, type Result } from "resultant.js/rustify";
import * as m from "#/paraglide/messages.js";
import EventDispatcher from "#/utils/event-dispatcher";

import styles from "./style.module.scss";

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
    const scannerRef = useRef<HTMLDivElement>(null);
    const [scanResult, setScanResult] = useState<string>();
    const [isDisplay, setDisplay] = useState(false);
    const [currentId, setCurrentId] = useState<string>();

    const SCANNER_ID = "qrcode-scanner";

    useEffect(() => {
      const stateChangedHandler = (e: QRCodeScanEvent<"StateChanged">) => {
        const { id } = e.detail;

        setDisplay(id !== undefined);
        setCurrentId(id);
        setScanResult(undefined);
      };

      qrCodeScan.on("StateChanged", stateChangedHandler);

      return () => {
        qrCodeScan.off("StateChanged", stateChangedHandler);
      };
    }, [qrCodeScan]);

    useEffect(() => {
      if (currentId && isDisplay && scannerRef.current) {
        const scanner = new Html5QrcodeScanner(
          SCANNER_ID,
          {
            fps: 10,
            qrbox: { width: 200, height: 200 },
            rememberLastUsedCamera: true,
            supportedScanTypes: [
              Html5QrcodeScanType.SCAN_TYPE_CAMERA,
              Html5QrcodeScanType.SCAN_TYPE_FILE,
            ],
          },
          false,
        );

        scanner.render(
          (decodedText) => {
            try {
              const url = new URL(decodedText);
              const code = url.searchParams.get("code");
              if (code) {
                setScanResult(code);
              } else {
                throw new Error(m.qrcode_scan_error_not_found());
              }
            } catch (err) {
              qrCodeScan.abort(currentId, new Error(String(err)));
            }
          },
          (err) => {
            console.log(err);
            // Non-critical errors during scanning are ignored
          },
        );

        return () => {
          scanner.clear();
        };
      }
    }, [isDisplay, currentId, qrCodeScan]);

    const handleConfirm = () => {
      if (!currentId || !scanResult) return;

      qrCodeScan.scanned(currentId, scanResult);
    };

    const handleCancel = () => {
      if (!currentId) return;
      const message = new Error(m.qrcode_scan_error_cancel());
      qrCodeScan.abort(currentId, message);
    };

    if (!isDisplay) {
      return null;
    }

    return (
      <div className={styles.qrcodescan}>
        <div className={styles.qrcodescan_main}>
          <div
            className={styles.qrcodescan_scanner}
            id={SCANNER_ID}
            ref={scannerRef}
          ></div>
          {scanResult && (
            <div className={styles.qrcodescan_result}>{scanResult}</div>
          )}
          <div className={styles.qrcodescan_options}>
            <button className={styles.qrcodescan_option} onClick={handleCancel}>
              {m.qrcode_scan_cancel()}
            </button>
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
