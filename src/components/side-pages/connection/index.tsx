import { QrCode } from "lucide-react";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import { match } from "resultant.js/rustify";
import { useLoader } from "#/components/global/loader";
import { useNotifications } from "#/components/global/notifications";
import { useQRCodeScan } from "#/components/global/qrcode-scan";
import SidePages, { useSidePages } from "#/components/side-pages";
import { useClient } from "#/lib/client-context";
import type {
  ConnectionCode,
  ConnectionCodeEvent,
  PeerManagerEvent,
} from "#/lib/peer-manager";
import * as m from "#/paraglide/messages.js";
import { Message } from "#/utils/message";

import styles from "./style.module.scss";

declare class QRCode {
  constructor(
    element: HTMLElement | string,
    options: {
      text: string;
      width?: number;
      height?: number;
      colorDark?: string;
      colorLight?: string;
    },
  );
}

const generateUrl = (c: string) =>
  `${location.protocol}//${location.host}${
    location.port ? `:${location.port}` : ""
  }${location.pathname}?code=${c}`;

const generateQrCode = (canvas: HTMLDivElement | null, text: string) => {
  if (canvas) {
    const render = () => {
      while (canvas.firstChild) {
        canvas.removeChild(canvas.firstChild);
      }

      if (typeof QRCode !== "undefined") {
        new QRCode(canvas, {
          text,
          width: 256,
          height: 256,
          colorDark: "#4B4237",
          colorLight: "transparent",
        });
      }
    };

    if (typeof QRCode === "undefined") {
      // Retry after a short delay if library is not yet loaded
      setTimeout(render, 500);
    } else {
      render();
    }
  }
};

const Connection: React.FC = () => {
  const { peer } = useClient();
  const sidePages = useSidePages();
  const loader = useLoader();
  const notifications = useNotifications();
  const qrcodeScanner = useQRCodeScan();
  const [code, setCode] = useState<ConnectionCode>();
  const [duration, setDuration] = useState<number>();

  const qrCodeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const connCode = peer.connectionCode;
    if (connCode) {
      setCode(connCode);
      setDuration(connCode.duration);
    }

    const connectionCodeCreatedHandler = (
      e: PeerManagerEvent<"ConnectionCodeCreated">,
    ) => {
      setCode(e.detail.code);
      setDuration(e.detail.code.duration);
    };

    peer.on("ConnectionCodeCreated", connectionCodeCreatedHandler);

    return () => {
      peer.off("ConnectionCodeCreated", connectionCodeCreatedHandler);
    };
  }, [peer]);

  useEffect(() => {
    if (code) {
      const url = generateUrl(code.code);
      generateQrCode(qrCodeRef.current, url);

      const durationUpdatedHandler = (
        e: ConnectionCodeEvent<"DurationUpdated">,
      ) => {
        setDuration(e.detail.duration);
      };

      const codeExpiredHandler = () => {
        setCode(undefined);
        setDuration(undefined);
      };

      code.on("DurationUpdated", durationUpdatedHandler);
      code.on("Expired", codeExpiredHandler);
      return () => {
        code.off("DurationUpdated", durationUpdatedHandler);
        code.off("Expired", codeExpiredHandler);
      };
    }
  }, [code]);

  const handleConnect = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    e.stopPropagation();

    const { value } = e.currentTarget;
    e.currentTarget.value = "";

    const loading = loader.append();
    const notification = notifications.append(
      new Message({
        type: Message.Type.ALERT,
        content: m.connection_notification_connecting(),
      }),
    );

    try {
      await peer.connectUsingCode(value);
      sidePages.set(SidePages.PAGE_NAMES.CHANNELS);
    } catch (err) {
      const key = (err as Error).message.replaceAll(".", "_");
      
      notifications.append(
        new Message({
          type: Message.Type.ERROR,
          content: typeof (m as any)[key] === "function" ? (m as any)[key]() : key,
        }),
      );
    } finally {
      loading.remove();
      notification.remove();
    }
  };

  const durationToDateString = (d: number): string => {
    const m = Math.floor(d / 60)
      .toString()
      .padStart(2, "0");
    const s = (d % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const handleQRCodeScan = async () => {
    const result = match(await qrcodeScanner.display("connection"), {
      Ok: (val) => val,
      Err: (err) => {
        notifications.append(
          new Message({
            type: Message.Type.ERROR,
            content: err.message,
          }),
        );
        return null;
      },
    });

    if (result === null) return;

    const loading = loader.append();

    const notification = notifications.append(
      new Message({
        type: Message.Type.ALERT,
        content: m.connection_notification_connecting(),
      }),
    );

    try {
      await peer.connectUsingCode(result);
      sidePages.set(SidePages.PAGE_NAMES.CHANNELS);
    } catch (err) {
      const key = (err as Error).message.replaceAll(".", "_");
      notifications.append(
        new Message({
          type: Message.Type.ERROR,
          content: typeof (m as any)[key] === "function" ? (m as any)[key]() : key,
        }),
      );
    } finally {
      loading.remove();
      notification.remove();
    }
  };

  const handleCreateConnectionCode = async () => {
    const loading = loader.append();
    try {
      await peer.createConnectionCode();
    } catch (err) {
      const key = (err as Error).message.replaceAll(".", "_");
      notifications.append(
        new Message({
          type: Message.Type.ERROR,
          content: typeof (m as any)[key] === "function" ? (m as any)[key]() : key,
        }),
      );
    } finally {
      loading.remove();
    }
  };

  const handleRemoveConnectionCode = async () => {
    const loading = loader.append();
    try {
      await peer.removeConnectionCode();
    } catch (err) {
      const key = (err as Error).message.replaceAll(".", "_");
      notifications.append(
        new Message({
          type: Message.Type.ERROR,
          content: typeof (m as any)[key] === "function" ? (m as any)[key]() : key,
        }),
      );
    } finally {
      loading.remove();
    }
  };

  return (
    <div className={styles.connection}>
      <div className={styles.append_user}>
        <input
          type="text"
          onKeyDown={handleConnect}
          placeholder={m.connection_code()}
        />
        <button className={styles.code_scan} onClick={handleQRCodeScan}>
          <QrCode size={20} />
          <span>{m.connection_qrcode_scan()}</span>
        </button>
      </div>

      <div className={styles.link}>
        {code ? (
          <>
            {duration && (
              <div className={styles.exp}>{durationToDateString(duration)}</div>
            )}
            <div className={styles.code}>{code.code}</div>
            <div className={styles.qrcode} ref={qrCodeRef}></div>
            <button
              className={styles.remove}
              onClick={handleRemoveConnectionCode}
            >
              {m.connection_code_remove()}
            </button>
          </>
        ) : (
          <button
            className={styles.create}
            onClick={handleCreateConnectionCode}
          >
            {m.connection_code_create()}
          </button>
        )}
      </div>
    </div>
  );
};

export default Connection;
